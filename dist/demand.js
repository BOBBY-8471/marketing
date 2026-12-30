'use strict';
// V3 workspaces share sampling and form rules, never business text or example pools.
const titleWorkspaces={
 A01:{id:'A01',cat:'需求营销',book:demandBook,codeKey:'需求编号',release:a01Release,focus:'消费需求'},
 A02:{id:'A02',cat:'话题营销',book:a02Book,codeKey:'话题编号',release:a02Release,focus:'值得消费者讨论的话题'},
 A03:{id:'A03',cat:'数字文化',book:catalog.cats['数字文化'].map((name,i)=>({code:'J02.'+String(i+1).padStart(2,'0'),name})),codeKey:'数字文化编号'}
};
function titleScope(code){
 for(const space of Object.values(titleWorkspaces)){
  const category=space.book.find(x=>x.code===code);
  if(category)return {space,category};
 }
 throw Error('未知标题分类');
}
const titleEnabled=id=>!!titleWorkspaces[id]?.release;
const isTitles=s=>titleEnabled(s?.agent)&&s.context?.业务版本===s.agent+'.3';
const titleCode=s=>s.context[titleWorkspaces[s.agent].codeKey];
const versionKey=id=>id.toLowerCase()+'Versions';
const demandGrade=r=>r.rating==='优质'?'S':r.rating;
const demandKey=t=>normalizeTitle(t.normalize('NFKC')).replace(/[\p{C}]/gu,'');
function demandPool(code,rows,fmt){
 const {space,category}=titleScope(code);
 if(!/^[A-D]$/.test(fmt))throw Error('请选择一种句式');
 const groups={SS:[],S:[]},seen=new Set();
 const scoped=rows.filter(r=>r.cat===space.cat&&r.sub===category.name&&r.fmt===fmt&&matchesDemandForm(r.title,fmt));
 for(const grade of ['SS','S'])for(const r of scoped){
  if(demandGrade(r)!==grade||(code==='J02.02'&&dialectIssue(r.title)))continue;
  const k=demandKey(r.title);
  if(!k||seen.has(k))continue;
  seen.add(k);
  groups[grade].push({id:r.id,rating:grade,title:r.title});
 }
 return groups;
}
function demandCases(code,rows,fmt,random=Math.random){
 const pool=demandPool(code,rows,fmt),items=[];
 for(const g of ['SS','S']){
  const group=pool[g],n=Math.min(group.length,a01Release.examples[g]);
  for(let i=0;i<n;i++){
   const j=i+Math.floor(random()*(group.length-i));
   [group[i],group[j]]=[group[j],group[i]];
   items.push(group[i]);
  }
 }
 return items;
}
function exampleTitles(s){
 const out={SS:[],S:[]};
 for(const r of s.context.优质样本)out[r.rating].push(r.title);
 return out;
}
const formName=fmt=>fmt==='ABCD'?'ABCD 各一条':fmt+' '+a01Release.forms[fmt].split('，')[0];
const scopeName=(sub,id='A01')=>sub==='*'?(titleWorkspaces[id]?.book.length===7?'全部七类':'全部九类'):sub;
const demandId=tag=>'S'+Date.now()+'-'+tag+'-'+Math.random().toString(36).slice(2,12);
function matchesDemandForm(title,fmt){
 return inferFormat(title)===fmt&&(/[?？]/.test(title)==='CD'.includes(fmt));
}
function demandOptions({agent='A01',sub,fmt='ABCD',rounds=1,concurrency=2,guide=''}){
 if(!titleEnabled(agent))throw Error('该岗位尚未启用独立批次');
 const cats=titleWorkspaces[agent].book.filter(x=>sub==='*'||x.name===sub);
 if(!cats.length||!['ABCD','A','B','C','D'].includes(fmt))throw Error('请核对分类和句式');
 if(!Number.isInteger(rounds)||rounds<1||rounds>5||!Number.isInteger(concurrency)||concurrency<1||concurrency>4)throw Error('请核对轮数与并发数');
 const count=cats.length*fmt.length*rounds;
 return {agent,sub,fmt,rounds,concurrency:Math.min(count,concurrency),guide,count};
}
function demandSession(sub,count,fmt,guide='',rows,space=titleWorkspaces.A01){
 const c=space.book.find(v=>v.name===sub);
 if(!c||count!==1||!(/^[A-D]$/.test(fmt)))throw Error('每个会话只接受一个分类、一种句式和一条标题');
 if(!rows){store.sync();rows=store.rows()}
 const context={业务版本:space.id+'.3',[space.codeKey]:c.code,分类:sub,优质样本:demandCases(c.code,rows,fmt)};
 if(c.code==='J02.02')guide=[catalog.notes[sub],guide].filter(Boolean).join('\n');
 return {id:demandId(c.code+fmt),agent:space.id,cat:space.cat,time:new Date().toISOString(),by:nameOf(),
  sub,count,format:fmt,guide,config:{rev:3},context,status:space.release?'待运行':'仅预览',results:[]};
}
function titleRound(space,rows,sub='*',formats='ABCD'){
 const categories=space.book.filter(c=>sub==='*'||c.name===sub);
 if(!categories.length||!['ABCD','A','B','C','D'].includes(formats))throw Error('请核对分类和句式');
 return categories.flatMap(c=>Array.from(formats,fmt=>demandSession(c.name,1,fmt,'',rows,space)));
}
// Store the approved text once per release. A batch owns the guide and model choice.
function demandCreate(db,time,options,origin={}){
 const plan=demandOptions(options),batchId=origin.planId?'S'+origin.planDay.replaceAll('-','')+'00-'+origin.planId+'-batch':demandId('batch'),items=[];
 store.sync();
 const space=titleWorkspaces[plan.agent],release=space.release;
 const rows=store.rows(),version=Object.values(release.versions).join('.');
 const snapshots=db[versionKey(space.id)]||={};
 snapshots[version]||={...release.approved,forms:release.forms,manifest:release.versions};
 for(let round=1;round<=plan.rounds;round++)for(const s of titleRound(space,rows,plan.sub,plan.fmt)){
  if(origin.planId)s.id=batchId+'-'+round+'-'+titleCode(s)+s.format;
  items.push({...s,...origin,batchId,time,round});
 }
 items[0].batch={...plan,version};
 db.sessions.unshift(...items);
 return items[0];
}
function demandGroup(items){
 const first=items[0],opt=first.batch,results=items.flatMap(s=>s.results);
 const waiting=items.filter(s=>!s.report&&!s.results.length&&s.status!=='运行中');
 const live=items.some(s=>s.status==='运行中'),errors=items.filter(s=>s.report&&!s.results.length).length;
 const status=live?'运行中':waiting.length?'待运行':errors?(errors===items.length?(items.every(s=>s.status==='已取消')?'已取消':'执行失败'):'部分完成'):
   results.some(x=>x.status==='待审核')?'待审核':'已完成';
 return {...first,id:first.batchId,sub:scopeName(opt.sub,first.agent)+' · '+opt.fmt+' · '+opt.rounds+' 轮',items,results,waiting,errors,status,count:items.length};
}
function sessionGroups(list){
 const groups=new Map(),out=[];
 for(const s of list){
  if(!s.batchId){out.push(s);continue}
  if(!groups.has(s.batchId)){const items=[];groups.set(s.batchId,items);out.push(items)}
  groups.get(s.batchId).push(s);
 }
 return out.map(x=>Array.isArray(x)?demandGroup(x):x);
}
function getBatch(id){
 const items=prod.db.sessions.filter(s=>s.batchId===id);
 return items.length?demandGroup(items):null;
}
function demandSnapshot(s){
 if(s.prompt)return {prompt:s.prompt,task:s.task,mission:s.config.mission,skill:s.config.skill};
 if(!isTitles(s))throw Error('仅可查看已确认的岗位和技能');
 const opt=s.batchId?getBatch(s.batchId).batch:null;
 const space=titleWorkspaces[s.agent],release=space.release;
 const v=opt?prod.db[versionKey(s.agent)][opt.version]:{...release.approved,forms:release.forms};
 const guide=opt?.guide||s.guide;
 const task='本次任务\n'+space.cat.replace(/营销$/,'')+'分类：'+s.sub+'\n指定句式：'+s.format+' '+v.forms[s.format]+'\n创作数量：1 条\n请阅读本次工作空间中的创作技能和优秀案例，自主研究当前分类下的'+space.focus+'，创作具有营销价值的手机靓号营销标题。完成查重后提交。'+(guide?'\n本次补充要求：'+guide:'');
 const prompt=[v.AGENTS,v.SKILL,'优秀案例（仅供参考）\n'+JSON.stringify(exampleTitles(s)),task,'只返回一个 JSON 对象，titles 为仅含一条标题的字符串数组。'].join('\n\n');
 return {prompt,task,mission:v.AGENTS,skill:v.SKILL,guide};
}
function demandBatchPayload(group){
 const space=titleWorkspaces[group.agent];
 if(!group.items.every(s=>isTitles(s)&&s.agent===group.agent&&s.cat===space.cat&&space.book.some(c=>c.code===titleCode(s)&&c.name===s.sub)))throw Error('批次与运行岗位不符');
 const opt=group.batch,ver=prod.db[versionKey(group.agent)]?.[opt.version];
 if(!group.waiting.length||group.status==='运行中'||group.items.some(s=>s.report))throw Error('该批次已处理，请查看进度');
 if(['AGENTS','SKILL'].some(k=>ver?.manifest[k]!==space.release.versions[k]))throw Error('配置已更新，请新建批次');
 const rows=store.rows(),groups={},pools={};
 const jobs=group.waiting.map(s=>{
  const code=titleCode(s),fmt=s.format,slot=code+fmt;
  if(!pools[slot]){
   const {SS,S}=demandPool(code,rows,fmt);
   pools[slot]=[...SS,...S];
   groups[slot]=pools[slot].map(r=>r.title);
  }
  for(const item of s.context.优质样本)if(!pools[slot].some(r=>r.id===item.id&&r.title===item.title&&r.rating===item.rating))
   throw Error(slot+' 抽中的案例已变更，请重新建立批次');
  return {id:s.id,code,fmt,count:1,round:s.round,examples:exampleTitles(s)};
 });
 const {history,blocked}=demandIndex(group);
 return {id:group.id,versions:ver.manifest,guide:opt.guide,jobs,groups,blocked:[...history,...blocked],concurrency:opt.concurrency};
}
function demandIndex(s){
 const history=[],blocked=[];
 for(const r of store.rows()){
  const visible=r.cat===s.cat&&r.sub===s.sub&&!['差','退回'].includes(r.rating);
  (visible?history:blocked).push(r.title);
 }
 for(const other of prod.db.sessions){
  if(other.id===s.id)continue;
  for(const r of other.results||[])if(r.status==='待审核')blocked.push(r.title);
 }
 return {history,blocked};
}
function inferFormat(t){
 const comma=/[,，]/.test(t),question=/[?？][”’」』"')）\s]*$/.test(t);
 return question?(comma?'D':'C'):(comma?'B':'A');
}
// Also available for manual imports and already-submitted candidates. A live
// review hint must not rewrite a frozen report or expose other categories.
function relatedTitle(s,title,rows){
 const t=demandKey(title),letters=new Set(t);
 const pairs=k=>{const chars=Array.from(k);return new Set(chars.slice(1).map((ch,i)=>chars[i]+ch))};
 const overlap=(a,b)=>[...a].filter(v=>b.has(v)).length;
 const parts=pairs(t);
 let best='',score=0;
 for(const r of rows){
  if(r.cat!==s.cat||r.sub!==s.sub||['退回','差'].includes(r.rating))continue;
  const k=demandKey(r.title);
  if(!k||k===t||Math.min(t.length,k.length)<.35*Math.max(t.length,k.length))continue;
  const other=new Set(k),similarity=overlap(letters,other)/Math.sqrt(letters.size*other.size);
  if(similarity>=.43&&similarity>score&&overlap(parts,pairs(k))>=4){score=similarity;best=r.title}
 }
 return best?'同类旧题「'+best+'」有相似表达，请比较'+(s.agent==='A02'?'讨论内容':'购买理由')+'。':'';
}
function validateTitles(s,raw,index=demandIndex(s)){
 let data;
 try{data=JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''))}catch{throw Error('请检查 JSON 格式')}
 if(!data||Object.keys(data).length!==1||!Array.isArray(data.titles)||data.titles.length!==s.count)
  throw Error('只需提交 titles 数组，包含 '+s.count+' 条标题');
 const {history,blocked}=index;
 const used=new Set([...history,...blocked].map(demandKey));
 const patterns=new Map(history.map(t=>[numberPattern(t),t]));
 return data.titles.map((value,k)=>{
  const title=typeof value==='string'?value.trim():'';
  if(!title||title.length>200||/[\r\n]/.test(title)||!demandKey(title))throw Error('第 '+(k+1)+' 条需为一行有效标题，限 200 字');
  const n=demandKey(title);
  if(used.has(n))throw Error('第 '+(k+1)+' 条与历史、待审核或本批标题重复');
  if(s.format&&!matchesDemandForm(title,s.format))throw Error('需要 '+s.format+' '+a01Release.forms[s.format]);
  used.add(n);
  const result={title,fmt:inferFormat(title),status:'待审核'};
  const p=numberPattern(title);
  if(p.includes('#')&&patterns.has(p))result.warning='与「'+patterns.get(p)+'」仅数字等细节不同，请复核'+(s.agent==='A02'?'讨论内容':'购买理由')+'。';
  patterns.set(p,title);
  return result;
 });
}
function demandScope(id,sub,agent='A01'){
 const {book}=titleWorkspaces[agent];
 return select(id,'二级分类',[['*',scopeName('*',agent)+' · 通跑'],...book.map(x=>[x.name,x.code+' '+x.name])],sub||book[0].name,false);
}
function demandFields(p){
 const field=(label,html)=>'<div><div class="planLabel">'+label+'</div>'+html+'</div>';
 return '<div class="fields">'+
  field('句式',select('expression','句式',['ABCD','A','B','C','D'].map(f=>[f,formName(f)]),p.fmt||'ABCD',false))+
  field('轮数',select('rounds','轮数',[1,2,3,4,5].map(n=>[n,n+' 轮']),p.rounds||1,false))+
  field('并发上限',select('concurrency','并发上限',[1,2,3,4].map(n=>[n,n+' 个']),p.concurrency||2,false))+
  '</div><div class="hint" id="demandEstimate" aria-live="polite">'+demandEstimate(p)+'</div>';
}
function demandEstimate(p){
 const {book}=titleWorkspaces[p.agent||'A01'];
 const opt=demandOptions({...p,sub:p.sub||book[0].name,fmt:p.fmt||'ABCD'});
 return (opt.sub==='*'?book.length:1)+' 类 × '+opt.fmt.length+' 种句式 × '+opt.rounds+' 轮，共 <b>'+opt.count+' 个独立会话，'+opt.count+' 条标题</b>。每个会话只抽取同分类、同句式的 SS 和 S 各最多 20 条，不足不补。';
}
function readDemandOptions(){
 const plan=!!$('planForm');
 return demandOptions({agent:plan?val('planAgentId'):$('runForm').dataset.id,sub:val(plan?'planSub':'scope'),fmt:val('expression'),rounds:Number(val('rounds')),concurrency:Number(val('concurrency')),guide:val(plan?'planGuide':'guide')});
}
function demandSetup(chosen,fmt='ABCD',guide='',agent='A01'){
 const {book,cat}=titleWorkspaces[agent];
 const sub=chosen||(q.cat===cat?q.sub:'')||book[0].name;
 dialog('新建批次 · '+agent+' '+cat,'<form id="runForm" data-id="'+agent+'">'+
  '<div><div class="planLabel">二级分类</div>'+demandScope('scope',sub,agent)+'</div>'+demandFields({agent,sub,fmt,concurrency:fmt==='ABCD'?2:1})+
  '<label>本次补充要求（选填）<textarea id="guide" maxlength="8000" placeholder="只对本批次有效">'+esc(guide)+'</textarea></label>'+
  '<div class="dim">预览不会调用模型。确认运行后，每条标题使用独立的 Codex 会话。</div>'+
  '<button class="btn primary">创建并预览批次</button></form>');
}
function demandReviewLink(){
 const url=viaLocal?'/a01-review.html':location.protocol==='file:'?'../workspace/agents/A01/待确认.html':'';
 return url?'<a class="link" href="'+url+'" target="_blank" rel="noopener">查看第三版说明 ↗</a>':'';
}
function demandConfig(id='A01'){
 const {book,release}=titleWorkspaces[id],d=release.approved;
 dialog(id+' · 第三版配置'+(id==='A02'?'（试用）':''),'<div class="demand"><p>只交付营销标题 · 独立会话 · 三个业务工具</p>'+
  '<details open><summary>AGENTS.md　岗位职责</summary><pre>'+esc(d.AGENTS)+'</pre></details>'+
  '<details><summary>SKILL.md　创作技能</summary><pre>'+esc(d.SKILL)+'</pre></details>'+
  '<p>每个独立会话分别随机读取同分类、同句式的 SS、S 各最多 20 条。企业知识、预置研究方向、其他分类和评价意见均不进入上下文。</p>'+
  button('demandOpen','查看分类与案例','btn',book[0].code)+(id==='A01'?'　'+demandReviewLink():'')+'</div>',true);
}
function demandPanel(key){
 const {space,category:x}=titleScope(key);
 store.sync();
 const rows=store.rows();
 const tabs=space.book.map(t=>button('demandOpen',t.code+' '+t.name,t===x?'btn primary':'btn',t.code)).join('');
 if(!space.release){
  const preview=titleRound(space,rows,x.name);
  const samples=preview.map(s=>{
   const examples=exampleTitles(s);
   const titles=['SS','S'].flatMap(g=>examples[g].map(t=>'<p>'+g+'　'+esc(t)+'</p>')).join('');
   return '<details><summary>'+formName(s.format)+'　SS '+examples.SS.length+' 条　S '+examples.S.length+' 条</summary>'+
    '<p>本次任务　'+esc(s.sub)+' · '+s.format+' · 1 条营销标题</p>'+
    (titles||'<p>暂无同分类、同句式的优质案例，本次不带入示例。</p>')+'</details>';
  }).join('');
  dialog(space.id+' · '+space.cat+' · 上下文预览','<div class="demand"><div class="dTabs">'+tabs+'</div>'+
   '<h3>'+key+'　'+esc(x.name)+'</h3><p>每种句式独立抽取 SS、S 各最多 20 条。展开可核对本次抽中的标题。</p>'+
   (preview[0].guide?'<p class="hint">'+esc(preview[0].guide)+'</p>':'')+
   samples+'<p class="dim">岗位与技能待确认。预览不保存会话，不调用模型。</p><div class="buttons">'+
   button('demandOpen','重新抽取','btn',key)+button('titleLibrary','查看本类素材','btn primary',key)+'</div></div>',true);
  return;
 }
 const list=Array.from('ABCD',fmt=>{
  const pool=demandPool(key,rows,fmt);
  return '<details><summary>'+formName(fmt)+'　SS '+pool.SS.length+' 条　S '+pool.S.length+' 条</summary>'+
   (['SS','S'].flatMap(g=>pool[g].map(r=>'<p>'+g+'　'+esc(r.title)+'</p>')).join('')||'<p>暂无该句式的优质案例。</p>')+'</details>';
 }).join('');
 dialog(space.id+' · 分类与案例','<div class="demand"><div class="dTabs">'+tabs+'</div>'+
  '<h3>'+key+'　'+x.name+'</h3>'+list+'<p>每个会话仅从对应句式随机抽取 SS、S 各最多 20 条。没有案例时也可以运行。</p>'+
  '<div class="buttons">'+button('titleLibrary','查看本类素材','btn',key)+button('demandRun','新建本类批次','btn primary',key)+'</div></div>',true);
}
const demandLive=new Map(),demandPolling=new Set();
function reportView(report){
 if(!report)return '';
 const e=report.engine,u=report.usage,events=report.events||[];
 const number=k=>u?.[k]==null?'—':Number(u[k]).toLocaleString('zh-CN');
 return '<section class="a01Report"><b>'+esc(e.provider)+' / '+esc(e.model)+' · '+esc(e.effort)+'</b>'+
  '<p class="dim">'+esc(report.version)+' · '+(report.elapsed??0)+' 秒 · '+(report.events?events.filter(r=>r.tool).length+' 次工具调用':'独立会话')+'</p>'+
  '<div class="a01Meter">'+[['输入','inputTokens'],['其中缓存','cachedInputTokens'],['输出','outputTokens'],['总 Token','totalTokens']].map(([t,k])=>'<div>'+t+'<strong>'+number(k)+'</strong></div>').join('')+'</div>'+
  (report.events?'<details><summary>查看运行记录 · '+events.length+' 项</summary><p>Run　'+esc(report.runId)+'<br>Thread　'+esc(report.threadId||'—')+'</p>'+
  events.map(r=>'<p>'+esc(stamp(r.time))+'　'+esc(r.message)+'</p>'+(r.matches?.length?'<pre>'+esc(JSON.stringify({候选:r.candidates,命中:r.matches},null,2))+'</pre>':'')).join('')+'</details>':'<p>Thread　'+esc(report.threadId||'—')+'</p>'+button('a01Log','加载完整运行记录','link',report.id))+'</section>';
}
function batchServiceNotice(agent){
 // An older running server can serve the updated scripts but only handles A01.
 if(!viaLocal||agent==='A01')return '';
 const agents=document.querySelector('meta[name="meihao-title-agents"]')?.content.split(' ')||[];
 return agents.includes(agent)?'':'当前服务尚未加载 '+agent+'。请关闭旧服务窗口，重新双击「启动本机工作台.cmd」并刷新页面。已有标题仍可审核。';
}
function batchControls(g){
 const id=g.id;
 if(g.status==='运行中')return '<div class="buttons">'+button('a01Cancel','停止整批','btn',id)+button('a01Resume','刷新进度','link',id)+'</div>';
 if(!g.waiting.length)return g.errors?'<p class="hint">未产出的会话可在详情里单独重建，不会重跑已完成的标题。</p>':'';
 if(!viaLocal)return '<p class="hint">双击「启动本机工作台.cmd」后可运行 Codex CLI。当前可逐条手动回填。</p>';
 const notice=batchServiceNotice(g.agent);
 if(notice)return '<p class="hint">'+esc(notice)+'</p>';
 return cliSummary()+(activeCli()?'<p class="hint">将向上述模型发送岗位、技能、任务和案例。最多启动 '+g.waiting.length+' 个独立会话，可能消耗额度。</p>'+
  button('a01Start','生成 '+g.waiting.length+' 条标题','btn primary',id):'');
}
function batchProgress(g){
 const reports=g.items.map(s=>demandLive.get(s.id)||s.report).filter(Boolean);
 const total=reports.reduce((n,r)=>n+(r.usage?.totalTokens||0),0);
 const live=reports.filter(r=>r.state==='running').length;
 const queued=reports.filter(r=>r.state==='queued').length;
 return '<div class="line">'+pill(g.status)+'<b>已产出 '+g.results.length+' / '+g.count+' 条</b><span class="spacer"></span>并发上限 '+g.batch.concurrency+'</div>'+
  '<progress value="'+g.results.length+'" max="'+g.count+'"></progress><small>'+
  (g.status==='运行中'?'运行 '+live+'　排队 '+queued+'　':'')+'待审核 '+g.results.filter(r=>r.status==='待审核').length+'　已入库 '+g.results.filter(r=>r.status==='已入库').length+
  (g.errors?'　未产出 '+g.errors:'')+(total?'　'+total.toLocaleString('zh-CN')+' Token':'')+'</small>';
}
function batchRows(g){
 return g.items.map(s=>{
  const counts=exampleTitles(s),live=demandLive.get(s.id);
  const status=live?.state==='queued'?'排队中':s.status;
  return '<div class="batchRow"><div class="grow"><strong>'+titleCode(s)+' '+esc(s.sub)+' · '+formName(s.format)+'</strong>'+
   '<small>第 '+s.round+' 轮　SS '+counts.SS.length+'　S '+counts.S.length+'</small>'+
   (s.results[0]?'<div>'+esc(s.results[0].title)+'</div>':s.failure?'<span class="error">'+esc(s.failure)+'</span>':'')+
   '</div>'+pill(status)+button('session','详情','take',s.id)+'</div>';
 }).join('');
}
function batchDetail(g){
 dialog(g.agent+' · '+esc(g.sub),'<div class="demand batchView" id="demandDetail" data-id="'+esc(g.id)+'">'+
  '<div id="batchProgress">'+batchProgress(g)+'</div>'+
  '<p class="dim">'+stamp(g.time)+' · '+esc(g.by)+(g.planId?' · 计划 '+g.plannedAt:'')+'</p>'+
  (g.batch.guide?'<p>'+esc(g.batch.guide)+'</p>':'')+(g.batch.error?'<p class="error">'+esc(g.batch.error)+'</p>':'')+
  '<div id="batchControls">'+batchControls(g)+'</div><div id="batchRows">'+batchRows(g)+'</div></div>',true);
}
function demandDetail(s){
 const snap=demandSnapshot(s),list=exampleTitles(s),id=s.id,busy=running.has(id)||s.status==='运行中',r=demandLive.get(id)||s.report;
 const rows=s.results.length?store.rows():[];
 const cards=s.results.map((t,i)=>{
  const warning=t.warning||(t.status==='待审核'&&relatedTitle(s,t.title,rows));
  return '<article><small>第 '+(i+1)+' 条 · '+esc(t.fmt)+'</small><b>'+esc(t.title)+'</b>'+
   (warning?'<p class="a01Similar">'+esc(warning)+'</p>':'')+(t.status==='待审核'?button('approve','通过入库','btn primary',id+'|'+i)+' '+button('decline','退回','btn',id+'|'+i):pill(t.status)+' '+esc(t.reason||''))+'</article>';
 }).join('');
 dialog(s.agent+' · '+esc(s.sub),`<div class="demand" id="demandDetail" data-id="${esc(id)}">
 ${s.batchId?button('session','‹ 返回批次','link',s.batchId):''}
 <div class="line">${pill(busy?'运行中':s.status)} <strong>${s.count} 条营销标题 ${s.format?'· '+formName(s.format):''}</strong><span class="spacer"></span><small>${esc(titleCode(s))} · V3</small></div>
 <p class="dim">${stamp(s.time)} · ${esc(s.by)} · ${esc(id)}</p>
 ${(snap.guide||s.guide)?'<p>'+esc(snap.guide||s.guide)+'</p>':''}
 <details><summary>本轮案例　SS ${list.SS.length} 条　S ${list.S.length} 条</summary>
 ${s.context.优质样本.map(t=>'<p>'+esc(t.rating)+'　'+esc(t.title)+'</p>').join('')||'<p>暂无已评级案例，本次从空案例开始。</p>'}</details>
 <details><summary>岗位、技能与任务快照</summary><pre>${esc([snap.mission,snap.skill,snap.task].join('\n'))}</pre>
 <div class="buttons">${button('prompt','导出任务','btn',id)}${button('copyPrompt','复制提示词','btn',id)}</div></details>
 ${s.failure?'<p class="error">'+esc(s.failure)+'</p>':''}
 <div id="a01Progress">${reportView(r)}</div>
 ${busy?'<div class="buttons">'+button('a01Resume','刷新进度','link',s.batchId||id)+'</div>':
 cards||(s.report&&s.batchId?button('demandAgain','单独重建 '+s.format+' 句式','btn primary',s.id):s.batchId?button('session','进入批次运行','btn primary',s.batchId):button('demandRun','新建同类批次','btn',titleCode(s)))+'<details><summary>手动回填标题</summary><p>提交一个包含 '+s.count+' 条标题的 JSON 对象，格式为 {"titles":["营销标题"]}。</p><form id="responseForm" data-id="'+esc(id)+'">'+area('JSON','raw',s.invalidRaw||'',30000)+'<button class="btn primary">校验并送审</button></form></details>'}
 </div>`,true);
}
function commitDemand(id,raw){
 store.sync();prod.sync();
 const s=run(id);
 if(!s||s.results.length)return;
 const results=validateTitles(s,raw);
 prod.transact((d,time)=>{
  const x=d.sessions.find(v=>v.id===id);
  if(x.results.length)return;
  if(x.status==='运行中')throw Error('CLI 运行中，请稍后再试');
  Object.assign(x,{raw,results,status:'待审核',timeCompleted:time,invalidRaw:'',failure:''});

 });
}
function fillDemand(id,raw){
 if(running.has(id))throw Error('CLI 运行中，请稍后再试');
 commitDemand(id,raw);
 render();sessionDetail(id);
}
function demandPost(path,payload){
 if(path==='check')return localPost('/a01/check',payload);
 const s=prod.db.sessions.find(item=>item.id===payload.id||item.batchId===payload.id);
 if(!isTitles(s))throw Error('找不到对应的标题会话');
 return localPost('/'+s.agent.toLowerCase()+'/'+path,payload);
}
async function localPost(path,payload={}){
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Meihao-Run':viaLocal},body:JSON.stringify(payload)});
 const result=await response.json();
 if(!response.ok)throw Object.assign(Error(result.error||'本机服务无法完成请求'),{http:response.status});
 return result;
}
const viewingDemand=id=>admin&&modal.open&&$('demandDetail')?.dataset.id===id;
function demandPaint(id){
 if(!admin)return;
 if(view==='runs'||dayViews.includes(view))render();
 if(viewingDemand(id))sessionDetail(id);
}
async function demandAction(action,id,b){
 if(!admin||!viaLocal||b?.disabled)return;
 b.disabled=true;
 const label=b.textContent;
 try{
  if(action==='a01Start'){
   const connection=activeCli();
   if(!connection)throw Error('请在「本机 CLI 认证」设置默认连接');
   await startDemandBatch(id,connection.mode,connection.engine);
  }else if(action==='a01Cancel'){
   await demandPost('cancel',{id});notify('已请求停止，已提交的标题会保留');
  }else if(action==='a01Resume')pollDemand(id);
  else if(action==='a01Log'){
   const r=await demandPost('status',{id});
   if(viewingDemand(id)&&r.id===id)$('a01Progress').innerHTML=reportView(r);
  }
 }catch(err){if(viewingDemand(id))errorMessage(err);else notify(err.message)}
 finally{if(b.isConnected){b.disabled=false;b.textContent=label}}
}
async function startDemandBatch(id,mode,engine){
 if(running.has(id))return;
 store.sync();prod.sync();
 const group=getBatch(id),notice=batchServiceNotice(group.agent);
 if(notice)throw Error(notice);
 const payload={...demandBatchPayload(group),mode,engine};
 const ids=new Set(payload.jobs.map(j=>j.id));
 prod.transact(d=>{
  delete d.sessions.find(s=>s.batchId===id&&s.batch).batch.error;
  for(const s of d.sessions)if(ids.has(s.id)){
   if(s.results.length||s.report||s.status==='运行中')throw Error('会话已处理');
   s.status='运行中';s.failure='';
  }
 });
 running.add(id);demandPaint(id);
 try{
  await demandPost('start',payload);
 }catch(err){
  // A lost acknowledgement must never trigger a second model call.
  try{await demandPost('status',{id})}
  catch(statusErr){
   running.delete(id);
   if([403,404,422].includes(statusErr.http))resetDemandStart(id,err.message);
   demandPaint(id);
   throw err;
  }
 }
 return pollDemand(id);
}
function resetDemandStart(id,message){
 prod.transact(d=>{
  for(const s of d.sessions)if(s.batchId===id&&s.status==='运行中')Object.assign(s,{status:'未启动',failure:message});
 });
}
function applyReports(id,reports){
 const ids=new Map(reports.map(r=>[r.id,r]));
 store.sync();prod.sync();
 const group=getBatch(id),members=group?group.items:[run(id)];
 if(!members.some(s=>s.status==='运行中'&&ids.has(s.id)))return false;
 const rows=store.rows();
 const blocked=rows.map(r=>r.title);
 for(const s of prod.db.sessions)for(const r of s.results)if(r.status==='待审核')blocked.push(r.title);
 prod.transact((d,time)=>{
  for(const x of d.sessions){
   const r=ids.get(x.id);
   if(!r||x.status!=='运行中'||x.results.length)continue;
   if((r.agent&&r.agent!==x.agent)||titleCode(x)!==r.code||group&&(x.batchId!==id||r.batchId!==id||x.format!==r.fmt||x.round!==r.round))throw Error('运行记录与当前会话不一致');
   const raw=r.titles.length?JSON.stringify({titles:r.titles}):'';
   // The full event trace is on disk. Keep a compact receipt in the browser.
   x.report=r;
   if(raw)try{
    const history=rows.filter(t=>t.cat===x.cat&&t.sub===x.sub&&!['差','退回'].includes(t.rating)).map(t=>t.title);
    x.results=validateTitles(x,raw,{history,blocked});
    blocked.push(...r.titles);
    Object.assign(x,{status:'待审核',timeCompleted:r.completed||time,failure:r.error?'已保留成功提交的标题。'+r.error:''});
    continue;
   }catch(err){x.failure=err.message}
   x.status=raw?'待修正':r.state==='cancelled'?'已取消':'执行失败';
   x.failure||=r.error||'未收到标题';
   if(raw)x.invalidRaw=raw;
  }
 });
 return true;
}
function paintDemandPoll(id,changed,finished){
 if(!admin)return;
 if((changed||finished)&&(view==='runs'||dayViews.includes(view)))render();
 const shown=modal.open&&$('demandDetail')?.dataset.id;
 if(!shown)return;
 if(shown===id&&$('batchProgress')&&!finished){
  const g=getBatch(id);
  $('batchProgress').innerHTML=batchProgress(g);
  $('batchRows').innerHTML=batchRows(g);
 }else if(shown===id||run(shown)?.batchId===id){
  const s=run(shown),r=demandLive.get(shown);
  if(r&&$('a01Progress'))$('a01Progress').innerHTML=reportView(r);
  else if(!s||s.report&&$('a01Progress')&&!$('responseForm')&&!$('demandDetail').querySelector('article')){
   const scroll=modal.scrollTop;sessionDetail(shown);modal.scrollTop=scroll;
  }
 }
}
async function pollDemand(id){
 if(demandPolling.has(id))return;
 demandPolling.add(id);running.add(id);
 try{
  for(;;){
   const r=await demandPost('status',{id});
   if(r.id!==id)throw Error('批次编号不一致');
   const reports=r.items||[r],done=[];
   const expected=getBatch(id)?.items.filter(s=>s.status==='运行中')||[];
   if(expected.some(s=>!reports.some(t=>t.id===s.id)))throw Error('批次记录不完整');
   for(const x of reports){
    if(['running','queued'].includes(x.state))demandLive.set(x.id,x);
    else{done.push(x);demandLive.delete(x.id)}
   }
   const finished=r.state!=='running';
   const changed=done.length&&applyReports(id,done);
   if(finished)running.delete(id);
   paintDemandPoll(id,changed,finished);
   if(finished){
    if(!viewingDemand(id)){const n=getBatch(id)?.results.length??run(id)?.results.length??0;notify((getBatch(id)||run(id)).agent+' 运行结束，已产出 '+n+' 条标题')}
    break;
   }
   await new Promise(resolve=>setTimeout(resolve,1400));
  }
 }catch(err){
  if(err.http===422&&getBatch(id)&&err.message.includes('未找到')){
   resetDemandStart(id,err.message);running.delete(id);demandPaint(id);
  }
  const msg=err.name==='QuotaExceededError'?'浏览器空间不足，报告保存在本机，请勿重复启动。':'进度读取失败，未重新调用模型。'+err.message;
  if(viewingDemand(id))errorMessage(Error(msg));else notify(msg);
 }finally{running.delete(id);demandPolling.delete(id)}
}
function resumeDemand(){
 if(viaLocal)for(const s of prod.db.sessions)if(isTitles(s)&&s.status==='运行中')pollDemand(s.batchId||s.id);
}
