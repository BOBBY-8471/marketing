'use strict';
const prod=studio(), val=id=>$(id)?.value.trim()||'';
let admin=false,view='desk',filter='全部',term='',category='',chosenSource='';
const nameOf=()=>store.data.name;
const isToday=t=>!!t&&store.today(t)===store.today();
const work=id=>prod.db.works.find(w=>w.id===id);
const source=id=>store.data.added.find(i=>i.id===id)||catalog.items.find(i=>i.id===id);
const isReturned=id=>store.data.marks[id]?.rating==='退回';
const navNames={desk:'运营工作台',image:'图文领取',video:'视频领取',mine:'我的领取',create:'创作中心',draft:'我的草稿',knowledge:'企业知识',library:'素材库',control:'管理总览',agents:'Agent 管理',runs:'Agent 会话记录',audit:'领取记录',review:'素材审核',inventory:'商品库'};
const symbols={desk:'grid',image:'photo',video:'film',mine:'box',create:'spark',draft:'pen',knowledge:'book',control:'grid',agents:'bot',runs:'clock',audit:'list',review:'tick',inventory:'box'};
navNames.cli='本机 CLI 认证';
const blankBox=(desc,action='')=>'<div class="empty">'+icon('folder',38)+'<h3>'+desc+'</h3>'+action+'</div>';
const subhead=(title,buttons='',hint='')=>'<div class="pagehead"><div><h1>'+esc(title)+'</h1>'+(hint?'<div class="subtitle">'+esc(hint)+'</div>':'')+'</div><div class="buttons">'+buttons+'</div></div>';
const field=(label,id,value='',max=150)=>`<label>${label}<input id="${id}" required maxlength="${max}" value="${esc(value)}"></label>`;
const area=(label,id,value='',max=12000)=>`<label>${label}<textarea required id="${id}" maxlength="${max}">${esc(value)}</textarea></label>`;
function go(where,cat='',tab='全部',today=false,replace=false){
 if(modal.open)modal.close();
 document.title='美号网 · V4.5 工作台第四版';
 activePreset=null;view=where;openFor(view);term='';category='';filter=tab;
 if(['library','review','archive'].includes(view)){
  q={...empty(),cat,rating:view==='review'?'未评价':''};page=1;selected.clear();
 }
 const hash='#/'+(admin?'admin':'operator')+'/'+view+(cat?'/'+encodeURIComponent(cat):'');
 if(location.hash!==hash)history[replace?'replaceState':'pushState']({},'',hash);
 render();window.scrollTo(0,0);
}
function route(){
 const [,r,p,c]=location.hash.split('?')[0].split('/');
 admin=r==='admin';
 if(p==='editor'){
  if(modal.open)modal.close();
  view='editor';filter='全部';term='';activePreset=null;expanded='';
  render();return;
 }
 const allowed=[...extraViews,'library','knowledge','create','draft',...(admin?['control','timeline','archive','leads','publishing','videoPosts','schedule','executions','agents','runs','audit','review','inventory','cli']:['desk','mine','image','video'])];
 if(admin&&p==='pool')return go('imageShelf','','全部',false,true);
 const cat=categories.find(t=>encodeURIComponent(t)===c)||'';
 go(allowed.includes(p)?p:admin?'control':'desk',cat,'全部',false,true);
}
let plannerStarted=false;
function startStudio(){
 window.addEventListener('popstate',route);
 window.addEventListener('storage',syncTabs);
 window.addEventListener('storage',syncCli);
 route();if(store.issue||prod.issue)notify('当前为临时模式，关闭后可能丢失更改');
}
function chromeUI(){
 const user=nameOf(),ws=prod.db.works;
 const count={image:ws.filter(w=>w.type==='图文'&&w.state==='待领取').length,video:ws.filter(w=>w.type==='视频脚本'&&w.state==='待领取').length,mine:ws.filter(w=>w.owner===user&&w.state==='待发布').length,draft:ws.filter(w=>w.creator===user&&w.state==='草稿').length};
 const currentNav=['schedule','executions'].includes(view)?'timeline':view==='review'?'library':view;
 const nav=k=>button('go',icon(symbols[k],19)+navNames[k]+(count[k]!==undefined?'<small>'+count[k]+'</small>':''),'nav '+(currentNav===k?'active':''),k);
 const sidebarScroll=$('side').querySelector('nav')?.scrollTop||0;
 $('side').innerHTML=sidebar(nav)+(admin?cliFooter():'');
 $('side').querySelector('nav').scrollTop=sidebarScroll;
 if(admin)mountCli();
 $('top').innerHTML=button('menu',icon('panel',20),'plain','','切换侧栏')+`<span class="crumb">AI 营销工作台</span>${icon('right',14)}<b>${navNames[view]}</b><div class="spacer"></div>
 <div class="roles">${button('role',icon('person',16)+'运营端',admin?'':'on','op')}${button('role',icon('settings',16)+'管理端',admin?'on':'','admin')}</div>
 <span class="mode"><i class="dot"></i>${prod.issue||store.issue?'临时模式':'本地试用'}</span>`+button('user','<span class="avatar">'+esc(Array.from(user)[0])+'</span><span>'+esc(user)+'</span>'+icon('down',15),'user');
}
function render(){
 chromeUI();
 const lib=['library','review','archive'].includes(view);
 $('library').hidden=!lib;$('stage').hidden=lib;
 if(view==='cli')return cliPage();
 if(!plannerStarted){
  plannerStarted=true;
  queueMicrotask(()=>{startPlanner();resumeDemand()});
 }
 if(lib){$('stage').innerHTML='';renderLibrary();return}
 if(view==='editor')return editorPage();
 if(extraViews.includes(view))return extraPage();
 if(['desk','image','video','mine','draft'].includes(view))return worksPage();
 if(view==='create')return createPage();
 if(view==='knowledge')return docsPage();
 adminPage();
}
const pill=(t,cls='')=>`<span class="pill ${cls}">${esc(t)}</span>`;
const findInput=placeholder=>`<label class="search worksearch">${icon('search',17)}<input type="search" placeholder="${placeholder}" id="term" aria-label="${placeholder}" value="${esc(term)}"></label>`;
function worksPage(){
 const list=prod.db.works,user=nameOf(),mine=list.filter(w=>w.owner===user),available=list.filter(w=>w.state==='待领取');
 const number=t=>available.filter(w=>w.type===t).length;
 const hour=Number(new Date().toLocaleString('en-GB',{hour:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}));
 const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'long'}).format(new Date());
 const hero=`<div class="heroRow"><section class="welcome"><div><span class="date">${icon('cal',16)} ${date}</span><h1>${hour<6?'夜深了':hour<12?'上午好':hour<18?'下午好':'晚上好'}，${esc(user)}</h1>
 <div class="buttons">${button('go',icon('photo')+'图文领取 <b>'+number('图文')+'</b>','btn primary','image')}${button('go',icon('film')+'视频领取 <b>'+number('视频脚本')+'</b>','btn light','video')}</div></div>${mascot}</section>
 <section class="progress panel"><div class="line"><h2>我的工作</h2>${button('go','查看全部'+icon('right',15),'link','mine')}</div><div class="totals">${[['今日领取',mine.filter(w=>isToday(w.taken)).length],['待发布',mine.filter(w=>w.state==='待发布').length],['已发布',mine.filter(w=>w.state==='已发布').length]].map(([t,v])=>button('mine','<strong>'+v+'</strong>'+t,'',t)).join('')}</div></section></div>`;
 const tabs=view==='mine'?['全部','今日领取','待发布','已发布']:['image','video'].includes(view)?['全部','待领取','已领取']:['全部','图文','视频脚本'];
 const head=({'desk':'公共作品库','mine':'我的领取','draft':'我的草稿'})[view]||navNames[view];
 $('stage').innerHTML=(view==='desk'?hero:'')+subhead(head,button('go',icon('plus')+'新建创作','btn primary','create'),view==='video'?'领取口播文案与分镜脚本，供制作团队拍摄。':view==='image'?'领取封面和完整文案，可下载后排版发布。':'')+
 `<div class="bar"><div class="tabs">${tabs.map(t=>button('tab',t,filter===t?'chosen':'',t)).join('')}</div><div class="spacer"></div>${select('workCat','全部分类',categories,category)}${findInput('搜索作品或领取人')}</div><div id="works"></div>`;
 gallery();
}
function shelfVisible(w,shelf,isAdmin){
 return w.type===mediaOf(shelf)&&(isAdmin||!['草稿','已撤回'].includes(w.state));
}
function gallery(){
 const data=prod.db.works.filter(w=>{
  if(view.endsWith('Shelf')&&!shelfVisible(w,view,admin))return false;
  if(view==='desk'&&w.state!=='待领取')return false;
  if(view==='mine'&&w.owner!==nameOf())return false;
  if(view==='draft'&&(w.creator!==nameOf()||w.state!=='草稿'))return false;
  if(['image','video'].includes(view)&&(w.type!==(view==='image'?'图文':'视频脚本')||['已撤回','草稿'].includes(w.state)))return false;
  if(filter==='今日领取'?!isToday(w.taken):filter==='已领取'?!w.owner:filter!=='全部'&&filter!==w.type&&filter!==w.state)return false;
  const s=source(w.source);
  return (!category||category===s?.cat)&&[w.title,w.owner,w.id,s?.cat,s?.sub,w.platform].join(' ').toLowerCase().includes(term.toLowerCase());
 });
 if(view==='mine')data.sort((a,b)=>b.taken.localeCompare(a.taken));
 $('works').innerHTML=data.length?'<div class="gallery">'+data.map(w=>{
  const s=source(w.source), vid=w.type==='视频脚本';
  return `<article class="workcard">${button('work',cover(w)+'<span class="medium">'+icon(vid?'film':'photo',14)+(w.platform?esc(w.platform):w.type)+'</span>','poster',w.id,'预览'+w.title)}
  <div class="info">${button('work',esc(w.title),'title',w.id)}
  <div class="source">${esc(s?.cat)}<span>·</span>${esc(s?.sub||'完整故事')}${w.demo?'<small>样稿</small>':''}</div>
  <div class="foot">${w.owner?'<span>'+esc(w.owner)+' · '+w.state+'</span>':button('work',icon('book',15)+'查看详情','link',w.id)}
  ${!admin&&w.state==='待领取'?button('take','领取','take',w.id):button('work',w.state==='草稿'?'编辑':w.owner?'查看':w.state,'take',w.id)}</div></div></article>`;
 }).join('')+'</div>':blankBox('还没有符合条件的作品',button('go','返回工作台','btn',admin?'control':'desk'));
}
function workDetail(id){
 const w=work(id),s=source(w.source);
 if(w.state==='草稿')return openCreation(w.source,w.type,{draft:id});
 const actions=[];
 if(!admin&&w.state==='待领取')actions.push(button('take','领取'+w.type,'btn primary',id));
 if(w.owner===nameOf()&&w.state==='待发布'&&!admin)actions.push(button('publish','登记发布','btn primary',id),button('return','归还','btn',id));
 if(admin&&['待领取','已撤回'].includes(w.state))actions.push(button('withdraw',w.state==='待领取'?'撤回':'重新入库','btn',id));
 dialog((w.platform?esc(w.platform):w.type)+'详情',`<div class="preview">${cover(w)}</div><h2>${esc(w.title)}</h2><div class="dim">${esc(s?.cat)} · ${esc(s?.sub||'完整故事')} · ${w.demo?'试用样稿':'人工编辑'} · ${w.state}</div>
 ${w.owner?'<p>'+esc(w.owner)+' 领取于 '+stamp(w.taken)+(w.published?'<br>已登记发布 · '+esc(w.channel)+' · '+stamp(w.published):'')+'</p>':''}
 <div class="buttons">${actions.join('')}${button('download',icon('download',16)+'下载文稿','btn',id)}${button('art','下载封面','btn',id)}</div>
 ${w.brief?'<details><summary>生图提示词 · '+esc(w.brief.name)+'</summary><p>'+esc(w.brief.prompt)+'</p></details>':''}<h4>${w.type==='图文'?'图文正文':'分镜与口播'}</h4><p>${esc(w.body)}</p>
 ${button('detail','来源素材 · '+esc(w.source),'link',w.source)}
 ${prod.db.log.filter(l=>l.id===id).map(l=>'<p class="dim">'+stamp(l.time)+'　'+esc(l.by)+' · '+esc(l.action)+'</p>').join('')}`,true);
}
function createPage(){
 $('stage').innerHTML=subhead('创作中心',button('go','我的草稿','btn','draft'))+
 '<div class="panel section"><div class="line"><h2>从素材库选择标题</h2>'+findInput('搜索标题或分类')+'</div><div id="picks"></div></div>';picks();
}
function picks(){
 const results=store.rows().filter(i=>i.rating!=='退回'&&[i.title,i.sub,i.id,i.cat].join(' ').toLowerCase().includes(term.toLowerCase())).sort((a,b)=>Number(isTop(b))-Number(isTop(a))).slice(0,16);
 $('picks').innerHTML=results.map(i=>`<div class="row">${tag(i)}${button('detail',esc(i.title),'title',i.id)}${creationLink(i.id,mediaOf(view),'创作','take')}</div>`).join('')||blankBox('未找到标题');
}
function proof(){
 renderDraftProof();
}
function saveDraft(form,send){
 const payload=draftPayload();
 if(!platforms[payload.type]?.includes(payload.platform))throw Error('请选择创作平台');
 if(!payload.title||(send&&!payload.body)||!payload.big||!payload.line)throw Error('请完善作品信息');
 if(!source(chosenSource)||isReturned(chosenSource))throw Error('请检查素材状态');
 if(send&&payload.type==='视频脚本'&&!/(镜头|分镜|口播|\d+\s*秒)/.test(payload.body))throw Error('请填写包含镜头或口播的脚本');
 const id=form.dataset.id||'W'+Date.now(),by=nameOf();
 prod.transact((d,time)=>{
  let w=d.works.find(w=>w.id===id);
  if(form.dataset.id&&(!w||w.updated!==editorSeed.seed.updated))throw Error('这份草稿已在其他页面更新，请保留当前文字后重新打开');
  if(w&&(w.state!=='草稿'||(w.creator!==by&&!admin)))throw Error('草稿状态发生变化');
  if(!w){w={id,source:chosenSource,creator:by};d.works.unshift(w)}
  Object.assign(w,payload,{updated:time,state:send?'待领取':'草稿'});
  d.log.unshift({id,time,by,snapshot:{...payload,source:chosenSource},action:send?'加入公共库':'保存草稿',type:w.type,title:w.title});
 });
 go(send?(admin?(payload.type==='图文'?'imageShelf':'videoShelf'):'desk'):payload.type==='图文'?'imageRecent':'videoRecent');notify(send?'已加入公共作品库':'已保存草稿');
}
function docsPage(){
 $('stage').innerHTML=subhead('企业知识',admin?button('docEdit',icon('plus')+'新增知识','btn primary'):'',admin?'启用后用于新会话。A01 第三版不读取企业知识库。历史快照不变。':'查阅业务口径、创作规范和交付标准。')+'<div class="panel section">'+findInput('搜索企业知识')+'<div id="docs"></div></div>';showDocs();
}
function showDocs(){
 $('docs').innerHTML=prod.db.docs.filter(d=>(d.active||admin)&&[d.title,d.cat,d.body].join(' ').includes(term)).map(d=>`<div class="doc"><div class="line">${pill(d.cat)}<strong>${esc(d.title)}</strong><span class="dim">v${d.rev}</span><span class="spacer"></span>${admin?button('toggleDoc',d.active?'停用':'启用','link',d.id)+button('docEdit',icon('pen',16)+'编辑','take',d.id):''}</div><p>${esc(d.body)}</p></div>`).join('')||blankBox('暂时没有相关条目');
}
function docEdit(id){
 const d=prod.db.docs.find(d=>d.id===id);
 dialog('企业知识编辑',`<form id="knowledgeForm" data-id="${id}">${field('标题','docTitle',d?.title,60)}${field('类别','docCat',d?.cat,20)}${area('知识正文','docBody',d?.body,3500)}<button class="btn primary">保存知识</button></form>`);
}
function transition(id,act,payload){
 prod.transition(id,act,nameOf(),admin,payload);modal.close();render();notify(act+'成功 · '+nameOf());
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const {action:a,arg:v}=b.dataset;
 try{switch(a){
 case 'go':go(v);break;
 case 'role':{const current=view;admin=v==='admin';go(['library','textStyles','genStyles','knowledge'].includes(current)?current:admin?'control':'desk',current==='library'?q.cat:'');break;}


 case 'mine':go('mine','',v);break;
 case 'tab':filter=v;worksPage();break;
 case 'work':workDetail(v);break;
 case 'take':transition(v,'领取');break;
 case 'return':transition(v,'归还');break;
 case 'withdraw':transition(v,work(v).state==='已撤回'?'重新入库':'撤回');break;
 case 'publish':dialog('登记发布',`<form id="postForm" data-id="${v}"><p>请在实际发布后填写。本操作只更新工作台记录。</p>${field('发布平台或作品链接','channel',work(v).platform||'',500)}<button class="btn primary">确认登记</button></form>`);break;
 case 'download':{const w=work(v);saveFile('# '+w.title+'\n\n'+w.body+'\n','text/markdown;charset=utf-8',w.type+'-'+v+'.md');break}
 case 'art':downloadCover(work(v));break;

 case 'docEdit':if(admin)docEdit(v);break;
 case 'toggleDoc':if(admin){prod.transact(d=>{const item=d.docs.find(i=>i.id===v);item.active=!item.active;item.rev++});render()}break;
 case 'batchRate':if(admin)batchGrades();break;
 default:if(admin)agentAction(a,v,b);
 }}catch(err){errorMessage(err)}
});
document.addEventListener('input',e=>{
 const id=e.target.id;
 if(id==='term'){term=e.target.value;if($('works'))gallery();else if($('docs'))showDocs();else if($('picks'))picks();else if($('inventoryRows'))inventoryRows();else if($('recentList'))showRecent()}
 if(['big','line','theme','layoutChoice','briefChoice','workTitle'].includes(id)&&$('proof'))proof();
});
document.addEventListener('change',e=>{
 if(['stockLevel','stockStatus','stockOrder'].includes(e.target.id))inventoryRows();
 if(e.target.id==='workCat'){category=e.target.value;gallery()}
 if(['layoutChoice','briefChoice','theme'].includes(e.target.id)&&$('proof'))proof();
 if(e.target.id==='kind'&&$('bodyText'))$('bodyText').placeholder=e.target.value==='视频脚本'?'按秒数填写镜头、画面与口播':'请输入作品正文';
});
modal.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target,id=f.dataset.id;
 try{switch(f.id){

 case 'postForm':if(!val('channel'))throw Error('请填写发布渠道');transition(id,'登记发布',{channel:val('channel')});break;
 case 'knowledgeForm':if(admin){
  const title=val('docTitle'),cat=val('docCat'),body=val('docBody');if(!title||!body||!cat)throw Error('请输入完整内容');
  prod.transact((d,time)=>{let doc=d.docs.find(x=>x.id===id);if(!doc){doc={id:'K'+Date.now(),active:true,rev:0};d.docs.unshift(doc)}Object.assign(doc,{title,cat,body,rev:doc.rev+1,time,by:nameOf()})});
  modal.close();render();notify('知识已保存');
 }break;
 default:if(admin)agentSubmit(f,id,e.submitter);
 }}catch(err){errorMessage(err)}
});
