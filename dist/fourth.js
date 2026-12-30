'use strict';
const dayViews=['control','timeline','leads','publishing','videoPosts','schedule','executions'];
Object.assign(navNames,{timeline:'任务排期',videoPosts:'视频发布',archive:'优质素材',leads:'今日新增素材',publishing:'图文发布',schedule:'任务排期',executions:'任务排期'});
Object.assign(symbols,{timeline:'cal',videoPosts:'film',archive:'star',leads:'spark',publishing:'photo',schedule:'cal'});
const shClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
const hhmm=t=>shClock.format(new Date(t));
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
const pad2=n=>String(n).padStart(2,'0');
const dayLabel=()=>new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long',timeZone:'Asia/Shanghai'}).format(new Date())+' · 北京时间';
const weekday=day=>new Date(day+'T00:00:00Z').getUTCDay();

// B01 uses Beijing civil dates, including the seven days before the holiday.
// Dates from 香港天文台 公曆與農曆日期對照表 (UTC+8), one row per Gregorian year.
// https://www.hko.gov.hk/tc/gts/time/calendar/text/files/T2027c.txt (replace the year).
const holidayCalendar=(()=>{
 const movable=['除夕','春节','迎财神','中秋节','重阳节','元宵节','二月二龙抬头','七夕节','立春','春分','小满','秋分','冬至'];
 const almanac={
  2023:'0121 0122 0126 0929 1023 0205 0221 0822 0204 0321 0521 0923 1222',
  2024:'0209 0210 0214 0917 1011 0224 0311 0810 0204 0320 0520 0922 1221',
  2025:'0128 0129 0202 1006 1029 0212 0301 0829 0203 0320 0521 0923 1221',
  2026:'0216 0217 0221 0925 1018 0303 0320 0819 0204 0320 0521 0923 1222',
  2027:'0205 0206 0210 0915 1008 0220 0309 0808 0204 0321 0521 0923 1222',
  2028:'0125 0126 0130 1003 1026 0209 0226 0826 0204 0320 0520 0922 1221',
  2029:'0212 0213 0217 0922 1016 0227 0316 0816 0203 0320 0521 0923 1221',
  2030:'0202 0203 0207 0912 1005 0217 0305 0805 0204 0320 0521 0923 1222',
  2031:'0122 0123 0127 1001 1024 0206 0222 0824 0204 0321 0521 0923 1222',
  2032:'0210 0211 0215 0919 1012 0225 0313 0812 0204 0320 0520 0922 1221',
  2033:'0130 0131 0204 0908 1001 0214 0302 0801 0203 0320 0521 0923 1221',
  2034:'0218 0219 0223 0927 1020 0305 0321 0820 0204 0320 0521 0923 1222',
  2035:'0207 0208 0212 0916 1009 0222 0311 0810 0204 0321 0521 0923 1222',
  2036:'0127 0128 0201 1004 1027 0211 0228 0828 0204 0320 0520 0922 1221',
  2037:'0214 0215 0219 0924 1017 0301 0318 0817 0203 0320 0521 0923 1221',
  2038:'0203 0204 0208 0913 1007 0218 0307 0807 0204 0320 0521 0923 1222',
  2039:'0123 0124 0128 1002 1026 0207 0224 0826 0204 0321 0521 0923 1222',
  2040:'0211 0212 0216 0920 1014 0226 0314 0814 0204 0320 0520 0922 1221',
  2041:'0131 0201 0205 0910 1003 0215 0303 0803 0203 0320 0520 0922 1221',
 };
 const fixed={'元旦':'0101','妇女节':'0308','世界电信和信息社会日':'0517','情人节':'0214','平安夜':'1224','圣诞节':'1225',
  '518':'0518','520':'0520','6月6日':'0606','8月8日':'0808','9月9日':'0909','10月10日':'1010','双十一':'1111'};
 const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 const distance=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000;
 const cache=new Map();
 function year(y){
  if(cache.has(y))return cache.get(y);
  const nth=(month,dow,n)=>month+pad2(1+(dow-weekday(y+'-'+month+'-01')+7)%7+7*(n-1));
  const dates={...fixed,'母亲节':nth('05',0,2),'父亲节':nth('06',0,3),'感恩节':nth('11',4,4)};
  almanac[y]?.split(' ').forEach((md,i)=>dates[movable[i]]=md);
  const result=[];
  const seen=new Set();
  for(const record of catalog.items){
   if(!record.id.startsWith('R02-B01.')||seen.has(record.sub))continue;
   const sub=record.sub,md=dates[sub];
   if(!md)continue; // Never substitute a different year's lunar or solar term dates.
   seen.add(sub);
   const day=y+'-'+md.slice(0,2)+'-'+md.slice(2);
   const code=record.id.split('-')[1];
   result.push({sub,code,day,start:shift(day,-7),key:'A06-'+y+'-'+code});
  }
  result.sort((a,b)=>a.day.localeCompare(b.day));
  cache.set(y,result);
  return result;
 }
 function around(day){
  const y=Number(day.slice(0,4));
  return [...year(y-1),...year(y),...year(y+1)];
 }
 const active=day=>around(day).filter(h=>h.start<=day&&day<=h.day);
 const pending=(db,day)=>active(day).filter(h=>!db.sessions.some(s=>s.holiday?.key===h.key));
 function create(){
  let created=0;
  store.sync();
  prod.transact((db,time)=>{
   const today=store.today(time);
   // Recheck the latest stored sessions inside the same write, even after a late wake-up.
   const items=pending(db,today).map(h=>{
    const guide='为'+h.sub+'补库。北京时间营销窗口为 '+h.start+' 00:00 至 '+h.day+' 24:00，节日当天是 '+h.day+'。'+
     '围绕不同创意选合适的句式。在导读中写明适合的发布阶段，在切入点写明内容做法。当天用语只用于当天稿，数字和谜底须核对。';
    const s=makeSession(agent('A06'),h.sub,3,'ABCD',guide);
    s.checks.unshift('节日自动补库 · '+h.start+' 00:00 至 '+h.day+' 24:00（北京）');
    return {...s,id:'S-'+h.key,holiday:h,time,by:'节日营销',planId:h.key,planDay:h.start,plannedAt:'00:00',
     trigger:'窗口自动',status:'待生成'};
   });
   db.sessions.unshift(...items);
   created=items.length;
  });
  return created;
 }
 return {year,around,active,pending,create,shift,distance,covered:y=>!!almanac[y]};
})();

// B02 is a display/selection aid. Its estimated windows never enter the job queue.
const annualCalendar=(()=>{
 const {shift,covered}=holidayCalendar;
 function season(y){
  if(!covered(y))return null;
  const spring=holidayCalendar.year(y).find(h=>h.sub==='春节')?.day;
  if(!spring)return null;
  // Inclusive 30-day periods: prize purchasing first, then spending through Lantern Festival.
  const groups=[['企业年会',-45],['年终奖金',-15]].map(([name,offset])=>({
   name,start:shift(spring,offset),end:shift(spring,offset+29)
  }));
  return {year:y,spring,groups};
 }
 function current(day){
  const y=Number(day.slice(0,4)),s=season(y);
  if(s&&day<=s.groups[1].end)return s;
  const next=season(y+1);
  if(s)return next;
  return next&&day>=next.groups[0].start?next:null;
 }
 function subs(name){
  return [...new Set(catalog.items.filter(i=>i.cat==='年度节点'&&i.group===name).map(i=>i.sub))];
 }
 function active(day){
  const group=current(day)?.groups.find(g=>g.start<=day&&day<=g.end);
  return group?subs(group.name):[];
 }
 return {season,current,subs,active};
})();

const plans=()=>prod.db.plans||[];
const findPlan=id=>plans().find(p=>p.id===id);
function applies(p,day){
 return p.date<=day&&(p.repeat==='每天'||(p.repeat==='工作日'?weekday(day)%6!==0:p.date===day));
}
const hasRun=(db,p,day)=>db.sessions.find(s=>s.planId===p.id&&s.planDay===day);
function due(db,day,time){
 return (db.plans||[]).filter(p=>p.enabled&&p.auto&&applies(p,day)&&p.at<=time&&!hasRun(db,p,day));
}
function launchPlan(id,automatic=false){
 let created;
 prod.transact((d,iso)=>{
  const day=store.today(iso),p=d.plans?.find(p=>p.id===id);
  if(!p?.enabled||!applies(p,day)||hasRun(d,p,day)||automatic&&(!p.auto||hhmm(iso)<p.at))return;
  if(titleEnabled(p.agent)){
   created=demandCreate(d,iso,demandPlan(p),{by:automatic?'自动调度':nameOf(),planId:p.id,planDay:day,plannedAt:p.at,trigger:automatic?'自动':'手动'});
   return;
  }
  created=makeSession(agent(p.agent),p.sub,p.count,p.fmt,p.guide);
  Object.assign(created,{id:'S'+Date.now()+'-'+id,time:iso,by:automatic?'自动调度':nameOf(),planId:p.id,planDay:day,plannedAt:p.at,trigger:automatic?'自动':'手动'});
  d.sessions.unshift(created);
 });
 return created;
}
function sessionState(s){
 return running.has(s.id)?'运行中':s.status;
}
function eventsFor(day,now){
 const items=sessionGroups(prod.db.sessions).filter(s=>store.today(s.time)===day).map(s=>({
  agent:s.agent,sub:s.sub,at:hhmm(s.time),status:sessionState(s),sid:s.id,planned:s.plannedAt
 }));
 for(const p of plans()){
  if(p.enabled&&applies(p,day)&&!hasRun(prod.db,p,day))
   items.push({agent:p.agent,sub:scopeName(p.sub,p.agent),at:p.at,status:p.at<=now?'待触发':'待运行',pid:p.id});
 }
 return items.sort((x,y)=>x.at.localeCompare(y.at));
}
const exampleTimes=[['08:30','14:00','19:00'],['09:00','16:30'],['10:30','20:30'],['11:15'],['13:30','18:30'],['09:30','15:30','21:00'],['11:45','17:45']];
function sampleEvents(now){
 return profiles.flatMap((a,i)=>exampleTimes[i].map((at,j)=>({
  agent:a.id,at,sub:sublist(a.cat)[j]||'',status:at<=now?'已完成':'待运行',sample:true
 })));
}
function dailyData(day,media='图文'){
 const onDay=t=>!!t&&store.today(t)===day;
 const added=store.data.added,known=new Set(added.map(i=>i.agentKey).filter(Boolean));
 const leads=added.filter(i=>onDay(i.created)).map(i=>{
  const sid=i.agentKey?.split('-').slice(0,-1).join('-'),s=sid&&run(sid);
  return {item:i.id,title:i.title,cat:i.cat,sub:i.sub,fmt:s?.batchId?i.fmt:'',status:'已入库',time:i.created,by:i.agentKey?(s?.agent||'Agent')+' · '+i.author:i.author,from:i.agentKey?'Agent':'人工',sid};
 });
 for(const s of prod.db.sessions){
  const time=s.timeCompleted||s.time;
  if(onDay(time))s.results.forEach((r,i)=>{
   if(r.status==='待审核'&&!known.has(s.id+'-'+i))
    leads.push({sid:s.id,index:i,title:r.title,cat:s.cat,sub:s.sub,fmt:s.batchId?r.fmt:'',status:'待审核',time,by:s.agent,from:'Agent'});
  });
 }
 const posts=[];
 for(const w of prod.db.works){
  if(w.type!==media)continue;
  if(w.state==='已发布'&&onDay(w.published))posts.push({w,time:w.published,status:'已发布'});
  if(w.state==='待发布'&&w.taken)posts.push({w,time:w.taken,status:onDay(w.taken)?'待发布':'往日待发布'});
 }
 const newest=(a,b)=>b.time.localeCompare(a.time);
 return {leads:leads.sort(newest),posts:posts.sort(newest)};
}
const countStatus=(xs,s)=>xs.filter(x=>x.status===s).length;
let folded=false,exampleMode=null;
const trackColors=['#a897ff','#72b6ff','#54dbbc','#ffac76','#8bd5f6','#f796b6','#f5cc77'];
function scheduleChart(){
 const now=hhmm(Date.now()),actual=eventsFor(store.today(),now);
 const example=exampleMode??(!plans().length&&!actual.length);
 const items=example?sampleEvents(now):actual;
 const start=Math.min(8,Math.floor(Math.min(mins(now),...items.map(x=>mins(x.at)))/120)*2);
 const pct=at=>(mins(at)-start*60)/((24-start)*60)*100;
 const tickCount=(24-start)/2;
 const ticks=Array.from({length:tickCount+1},(_,i)=>'<span>'+pad2((start+i*2)%24)+':00</span>').join('');
 const done=countStatus(items,'已完成'),active=countStatus(items,'运行中');
 const pending=countStatus(items,'待运行')+countStatus(items,'待触发');
 const other=items.length-done-active-pending;
 const summary='<div class="tally"><span>运行中 '+active+'</span><span>已完成 '+done+'</span><span>待触发 '+pending+'</span>'+(other?'<span>待处理 '+other+'</span>':'')+'</div>';
 const rows=profiles.map((a,i)=>{
  const list=items.filter(x=>x.agent===a.id),ends=[];
  const pins=list.map(x=>{
   const finished=x.status==='已完成',pending=!!x.pid||x.status==='待运行',live=x.status==='运行中';
   const desc=(x.sample?'示例 · ':'')+a.id+' '+(x.sub||a.cat)+' · '+x.at+' '+x.status+(x.planned?' · 计划 '+x.planned:'');
   const left=pct(x.at),center=Math.max(6,Math.min(94,left));
   let lane=ends.findIndex(end=>center>=end);if(lane<0)lane=ends.length;
   ends[lane]=center+13;
   const cls=finished?'done':live?'live':pending?(x.status==='待触发'?'late':'due'):'needs';
   const label=finished?icon('tick',13)+x.at:pending?icon('clock',12)+x.at:'<time>'+x.at+'</time>'+esc(x.status);
   return button(x.sample?'exampleInfo':x.sid?'session':'go',label,'pin '+cls,x.sample?x.agent+'|'+x.at:x.sid||'schedule',desc)
    .replace('<button','<button style="left:clamp(40px,'+left+'%,100% - 40px);top:'+(lane*35+17)+'px"');
  }).join('');
  const hint=list.length?list.length+' 项 · 完成 '+countStatus(list,'已完成'):'未排期';
  return '<div class="track" style="--agent:'+trackColors[i]+'"><div class="agentLabel"><b>'+a.cat+'</b><small>'+a.id+'　'+hint+'</small></div><div class="rail" style="height:'+Math.max(64,ends.length*35+28)+'px">'+pins+'</div></div>';
 }).join('');
 return '<div class="timeline"><div class="tlTop"><div><h2>今日任务排期 '+(example?'<small>示例排期</small>':'')+'</h2><div>'+dayLabel()+'</div></div>'+summary+
  '<div class="tlButtons">'+button('exampleToggle',example?'查看实际':'查看示例','',example?'real':'demo')+button('foldChart',(folded?'展开':'收起')+icon('down',14),folded?'':'up')+'</div></div>'+
  (folded?'':'<div class="chartScroll"><div class="timeGrid" style="--step:'+100/tickCount+'%;--now:'+pct(now)+'%;min-width:'+(155+tickCount*85)+'px"><div class="track axis"><div>Agent / 时间</div><div>'+ticks+'</div></div>'+rows+'<div class="nowRange"><div><b>'+now+'</b></div></div></div></div>'+
  '<div class="tlFoot"><span>'+(example?'示例仅展示排期效果，未创建任务。':items.length?'点击任务查看会话或调度详情。':'今天暂无任务，可在调度管理中新建调度。')+'</span></div>')+'</div>';
}

const dayLink=(to,title)=>button('go',title+icon('right',15),'link',to);
const stateBadge=status=>pill(status,['已入库','已发布','已完成'].includes(status)?'dayGood':'dayWait');
function shelfLink(){
 const key=view==='videoPosts'?'videoShelf':'imageShelf';
 return button('go',navNames[key],'btn',key);
}
function scheduledRuns(sessions){
 return (sessions.some(s=>s.batchId)?sessionGroups(sessions):sessions).filter(s=>s.planId).sort((a,b)=>b.time.localeCompare(a.time));
}
function executionHistory(){
 const rows=scheduledRuns(prod.db.sessions);
 return '<section class="panel section"><div class="line"><h2>调度执行记录</h2>'+dayLink('runs','全部 Agent 会话')+'</div>'+
  (rows.map(s=>{
   const approved=s.results.filter(r=>r.status==='已入库').length;
   const info=[s.planDay||store.today(s.time),'计划 '+s.plannedAt,'触发 '+hhmm(s.time),s.trigger+' · '+s.by];
   return '<div class="row planLine"><div class="grow"><strong>'+esc(s.agent+' '+s.cat+(s.sub?' · '+s.sub:''))+'</strong><div class="subtitle">'+info.map(esc).join(' · ')+'</div></div>'+
    '<span class="subtitle">候选 '+s.results.length+(s.items?' / '+s.count:'')+' · 入库 '+approved+'</span>'+pill(sessionState(s))+rowActions(s.items?'查看批次':'查看会话',s.id)+'</div>';
  }).join('')||blankBox('暂无调度执行记录',button('go','调度管理','btn','schedule')))+'</section>';
}
function renderToday(){
 const stage=$('stage');
 if(['timeline','schedule','executions'].includes(view)){
  const tabs=[['timeline','今日排期'],['schedule','调度管理'],['executions','执行历史']];
  const controls=tabs.map(([key,label])=>button('go',label,key===view?'chosen':'',key).replace('<button','<button aria-pressed="'+(view===key)+'"')).join('');
  stage.innerHTML=subhead('任务排期',button('planEdit',icon('plus')+'新建调度','btn primary'))+
   '<div class="tabs planNav" role="group" aria-label="任务排期视图">'+controls+'</div>'+
   (view==='timeline'?'<section id="todayChart">'+scheduleChart()+'</section>':view==='schedule'?plannerPage():executionHistory());
  return;
 }
 const media=view==='videoPosts'?'视频':'图文';
 const {leads,posts}=dailyData(store.today(),media==='视频'?'视频脚本':'图文');
 const todayPosts=posts.filter(x=>x.status!=='往日待发布');
 if(view==='control'){
  const videos=dailyData(store.today(),'视频脚本').posts.filter(x=>x.status!=='往日待发布');
  const metric=(label,n,to,tab,ic,cls)=>button('dayJump','<span>'+label+'</span><strong>'+n+'</strong>'+icon(ic,22),'stat panel '+cls,to+'|'+tab);
  const preview=(title,dest,rows,empty)=>'<section class="panel section"><div class="line"><h2>'+title+'</h2>'+dayLink(dest,'查看全部')+'</div>'+
   (rows.slice(0,4).map(x=>'<div class="row"><div class="grow">'+button(x.w?'work':x.item?'detail':'session',esc(x.title||x.w?.title),'title',x.w?.id||x.item||x.sid)+'<div class="subtitle">'+hhmm(x.time)+' · '+esc(x.w?.owner||x.by)+'</div></div>'+stateBadge(x.status)+'</div>').join('')||'<p class="subtitle">'+empty+'</p>')+'</section>';
  stage.innerHTML=subhead('管理总览',button('go',icon('cal')+'任务排期','btn','timeline')+button('go',icon('clock')+'Agent 会话记录','btn','runs'))+
   '<div class="stats dayStats sixStats">'+metric('今日新增素材',leads.length,'leads','全部','spark','')+metric('其中待审核',countStatus(leads,'待审核'),'leads','待审核','list','orange')+
   metric('今日待发布图文',countStatus(posts,'待发布'),'publishing','待发布','photo','blue')+metric('今日已发布图文',countStatus(posts,'已发布'),'publishing','已发布','tick','green')+
   metric('今日待发布视频',countStatus(videos,'待发布'),'videoPosts','待发布','film','blue')+metric('今日已发布视频',countStatus(videos,'已发布'),'videoPosts','已发布','tick','green')+'</div>'+
   '<div class="dayPair dayTriplet">'+preview('今日新增素材','leads',leads,'今天还没有新线索。')+preview('图文发布','publishing',todayPosts,'今天还没有图文领取或发布登记。')+preview('视频发布','videoPosts',videos,'今天还没有视频领取或发布登记。')+'</div>'+
   '<section class="panel section"><div class="line"><h2>最近会话</h2>'+dayLink('runs','全部记录')+'</div>'+
   (sessionGroups(prod.db.sessions).slice(0,3).map(s=>'<div class="row"><div class="grow"><strong>'+esc(s.agent+' · '+(s.sub||s.cat))+'</strong><div class="subtitle">'+stamp(s.time)+' · '+esc(s.by)+'</div></div>'+pill(sessionState(s))+rowActions(s.items?'查看批次':'查看会话',s.id)+'</div>').join('')||'<p class="subtitle">还没有会话。可在 Agent 管理中新建会话，或在任务排期中安排调度。</p>')+'</section>'+
   '<div class="stats resourceStats">'+stat('Agent 管理',profiles.length,'agents')+stat('待评价素材',store.rows().filter(i=>!i.rating||i.rating==='未评价').length,'review','blue')+metric('图文待领取',prod.db.works.filter(i=>i.type==='图文'&&i.state==='待领取').length,'imageShelf','待领取','photo','green')+metric('视频待领取',prod.db.works.filter(i=>i.type==='视频脚本'&&i.state==='待领取').length,'videoShelf','待领取','film','green')+stat('启用知识',prod.db.docs.filter(d=>d.active).length,'knowledge','orange')+'</div>';
  return;
 }
 const isLead=view==='leads',rows=isLead?leads:posts;
 const groups=isLead?['全部','待审核','已入库']:['全部','待发布','已发布','往日待发布'];
 const tabs=groups.map(t=>{
  const n=t==='全部'?(isLead?leads:todayPosts).length:countStatus(rows,t);
  return button('dayFilter',(t==='全部'?'今日全部':t==='待审核'?'未处理':t)+' '+n,filter===t?'chosen':'',t);
 }).join('');
 const action=isLead?button('new',icon('plus')+'新增素材','btn primary'):shelfLink();
 const note=isLead?'入库后可在「营销素材」中使用。选择「不入库」后，标题仅保留在来源会话中。':'待发布按今天领取且尚未发布统计，已发布按今天的发布登记统计。仅显示'+media+'。';
 stage.innerHTML=subhead(navNames[view],action,dayLabel())+'<section class="panel section"><div class="line dailyBar"><div class="tabs">'+tabs+'</div>'+
  findInput(isLead?'搜索标题、分类或来源':'搜索'+media+'、领取人或平台')+'</div><div class="dayNote">'+note+'</div><div id="dayList"></div></section>';
 showDailyRows(rows);
}
function leadActions(x){
 if(x.item)return stateBadge(x.status)+button('detail','详情','take',x.item);
 const key=x.sid+'|'+x.index;
 return '<div class="leadActions">'+button('leadAccept','入库','take leadAccept',key)+
  button('leadSkip','不入库','take leadSkip',key)+button('session','详情','take',x.sid)+'</div>';
}
function showDailyRows(rows){
 const isLead=view==='leads';
 const selectedRows=rows.filter(x=>(filter==='全部'?x.status!=='往日待发布':filter===x.status)&&
  [x.title,x.by,x.cat,x.sub,x.from,x.w?.owner,x.w?.title,x.w?.platform,x.w?.channel].join(' ').toLowerCase().includes(term.toLowerCase().trim()));
 $('dayList').innerHTML=selectedRows.map(x=>{
  const w=x.w;
  const info=isLead?[hhmm(x.time),x.cat,x.sub,x.fmt?formName(x.fmt):'',x.from,x.by]:[w.demo?'样稿':'',w.owner,w.platform,w.published?'登记于 '+hhmm(w.published):'领取于 '+stamp(w.taken),w.channel];
  const dest=isLead?(x.item?'detail':'session'):'work',id=w?.id||x.item||x.sid;
  const sourceLink=x.item&&x.sid&&run(x.sid)?' · '+button('session','来源会话','link',x.sid):'';
  return '<div class="row dailyRow">'+(w?'<div class="dayCover">'+cover(w)+'</div>':'')+
   '<div class="grow">'+button(dest,esc(w?.title||x.title),'title',id)+'<div class="subtitle">'+info.filter(Boolean).map(esc).join(' · ')+sourceLink+'</div></div>'+
   (isLead?leadActions(x):stateBadge(x.status)+button(dest,'查看详情','take',id))+'</div>';
 }).join('')||blankBox(term?'没有匹配的记录':filter==='全部'?(isLead?'今天还没有新增线索':'今天还没有'+(view==='videoPosts'?'视频':'图文')+'领取或发布登记'):filter==='待审核'?'今天的候选素材已全部处理':'暂无'+filter+'记录',
  isLead?button('go','查看会话记录','btn','runs'):shelfLink());
}
function plannerPage(){
 const day=store.today(),now=hhmm(Date.now());
 const list=plans().slice().sort((a,b)=>a.at.localeCompare(b.at));
 const rows=list.map(p=>{
  const first=hasRun(prod.db,p,day),s=first?.batchId?getBatch(first.batchId):first,active=applies(p,day),expired=p.repeat==='仅一次'&&p.date<day;
  const state=!p.enabled?'已暂停':s?sessionState(s):expired?'已过期':!active?'未到日期':p.at<=now?'待触发':'待运行';
  return '<div class="row planLine"><div class="planTime"><b>'+p.at+'</b><small>'+p.repeat+'</small></div><div class="grow"><strong>'+p.agent+' · '+agent(p.agent).cat+'　'+esc(scopeName(p.sub,p.agent))+'</strong>'+
   '<div class="subtitle">'+p.date+(p.repeat==='仅一次'?'':' 起')+' · '+(p.execution?'自动生成 · '+esc(p.execution.engine.model):p.auto?'自动创建会话':'手动触发')+' · '+esc(planSummary(p))+(s?.items?' · 已产出 '+s.results.length+' / '+s.count:'')+'</div></div>'+pill(state)+
   '<div class="planButtons">'+(s?rowActions(s.items?'查看批次':'查看会话',s.id):active&&p.enabled?button('planRun','立即触发','take',p.id):'')+
   button('planEdit','编辑','link',p.id)+button('planSwitch',p.enabled?'暂停':'启用','link',p.id)+button('planRemove','删除','link',p.id)+'</div></div>';
 }).join('');
 return '<section class="panel section"><div class="line"><h2>Agent 调度</h2><span class="subtitle">'+dayLabel()+'</span></div><div class="dayNote">自动触发需要打开工作台，当天错过的任务会补建。只有单独授权的标题批次计划会自动调用选定模型。</div>'+
 (rows||blankBox('还没有任务计划',button('planEdit','创建第一条调度','btn','')))+'</section>'+
 '<section class="panel section"><div class="line"><h2>按 Agent 快速排期</h2></div><div class="quickPlans">'+profiles.map((a,i)=>button('planAgent','<span style="color:'+colors[i]+'">'+icon(catIcons[i],18)+'</span>'+a.cat+icon('plus',14),'btn',a.id)).join('')+'</div></section>';
}
function demandPlan(p){
 return demandOptions({...p,fmt:p.fmt||'ABCD',rounds:p.rounds||1,concurrency:p.concurrency||2});
}
function planSummary(p){
 if(!titleEnabled(p.agent))return p.count+' 条';
 const opt=demandPlan(p);
 return (p.rounds?'':'旧计划按一轮预览 · ')+opt.fmt+' · '+opt.rounds+' 轮 · '+opt.count+' 条 · 并发上限 '+opt.concurrency;
}
function planScope(id,sub){
 if(titleEnabled(id))return demandScope('planSub',sub,id);
 const a=agent(id);
 return id==='A04'?'<span>完整故事</span>':select('planSub','二级分类',sublist(a.cat),materialSub(a.cat,sub),false);
}
function planAmount(p){
 if(titleEnabled(p.agent))return '';
 return '<div><div class="planLabel">每次条数</div>'+select('planCount','每次条数',[1,2,3,4,6,8,10,12].map(n=>[n,n+' 条']),p.count,false)+'</div>';
}
function planTriggerField(p){
 const choices=[['manual','手动触发'],['auto',titleEnabled(p.agent)?'到点创建批次，手动生成':'到点自动创建会话']];
 if(titleEnabled(p.agent)&&viaLocal)choices.push(['generate','到点自动生成（需授权）']);
 return select('planTrigger','触发方式',choices,p.auto?(p.execution&&viaLocal?'generate':'auto'):'manual',false);
}
function planEngineControls(){
 if(val('planTrigger')!=='generate')return '';
 return '<div id="planConsent">'+cliSummary()+(activeCli()?
  '<div class="hint"><label><input type="checkbox" id="planAuthorize"> 允许此计划到点使用上述模型自动生成并消耗额度。后续更换默认连接不会更改此计划。当天已过点会立即执行。</label></div>':'')+'</div>';
}
function planDialog(id='',seed='A01',at='09:00'){
 const p=findPlan(id)||{agent:seed,at,date:store.today(),repeat:'每天',count:seed==='A04'?1:3};
 const pick=(label,html)=>'<div><div class="planLabel">'+label+'</div>'+html+'</div>';
 dialog(id?'编辑调度':'新建调度','<form id="planForm" data-id="'+esc(id)+'">'+
  '<div class="fields">'+pick('Agent',select('planAgentId','Agent',profiles.map(a=>[a.id,a.id+' '+a.cat]),p.agent,false))+pick('任务方向','<div id="planScope">'+planScope(p.agent,p.sub)+'</div>')+'</div>'+
  '<div id="planExtra">'+(titleEnabled(p.agent)?demandFields(p):'')+'</div>'+
  '<div class="fields">'+pick('开始日期','<input aria-label="开始日期" id="planDate" type="date" required value="'+p.date+'">')+pick('北京时间','<input aria-label="北京时间" id="planTime" type="time" required value="'+p.at+'">')+'</div>'+
  '<div class="fields">'+pick('重复',select('planRepeat','重复',['仅一次','每天',['工作日','工作日（周一至周五）']],p.repeat,false))+
  pick('触发方式','<div id="planTriggerWrap">'+planTriggerField(p)+'</div>')+'</div>'+
  '<div id="planAmount">'+planAmount(p)+'</div><div id="planEngine"></div>'+
  '<label><span id="planGuideLabel">'+(p.agent==='A04'?'故事原文与出处':'补充要求（选填）')+'</span><textarea id="planGuide" maxlength="8000">'+esc(p.guide)+'</textarea></label>'+
  '<div class="dayNote">每条计划每天最多触发一次。自动模式需打开工作台，错过时间仅补当天。手动触发仅创建任务。'+(id?'编辑保留启停状态和已有记录。':'')+'</div>'+
  '<button class="btn primary">保存调度</button></form>');
 $('planEngine').innerHTML=planEngineControls();
}
function savePlan(id){
 const plan={agent:val('planAgentId'),sub:val('planSub'),date:val('planDate'),at:val('planTime'),repeat:val('planRepeat'),count:Number(val('planCount')),guide:val('planGuide'),auto:val('planTrigger')!=='manual',fmt:'',execution:null};
 if(titleEnabled(plan.agent)){
  Object.assign(plan,readDemandOptions());
  if(val('planTrigger')==='generate'){
   const {mode,engine}=activeCli()||{};
   if(!viaLocal||!engine||!$('planAuthorize')?.checked)throw Error('请设置默认连接并确认本计划的自动生成授权');
   if(prod.issue||store.issue)throw Error('临时存储模式无法启用自动生成');
   plan.execution={mode,engine,versions:titleWorkspaces[plan.agent].release.versions};
  }
 }
 if(plan.agent==='A04'&&!plan.guide)throw Error('请提供故事原文和出处');
 if(plan.repeat==='仅一次'&&plan.date<store.today())throw Error('请将单次任务设在今天或之后');
 prod.transact(d=>{
  d.plans||=[];
  if(id)Object.assign(d.plans.find(p=>p.id===id),plan);
  else d.plans.push({...plan,id:'P'+Date.now(),enabled:true});
 });
 modal.close();exampleMode=false;if(view==='executions')go('schedule');else render();notify('已保存调度');checkPlans();
}

// Start only freshly due batches whose specific model the user approved.
// A refresh never replays a previous /start, even after an interrupted response.
let planQueue=Promise.resolve();
function enqueuePlan(first,plan){
 const id=first.batchId,auth=plan.execution;
 planQueue=planQueue.then(async()=>{
  try{
   if(!viaLocal||prod.issue||store.issue)throw Error('请从本机工作台手动启动');
   const current=()=>{
    prod.sync();
    const p=findPlan(plan.id),g=getBatch(id);
    if(!p?.enabled||!p.auto||!p.execution||JSON.stringify(p)!==JSON.stringify(plan)||store.today()!==first.planDay)
     throw Error('调度已变更或已跨日');
    if(!g||g.waiting.length!==g.count)return false;
    return true;
   };
   if(!current())return;
   while(running.size){
    await new Promise(resolve=>setTimeout(resolve,2000));
    if(!current())return;
   }
   const info=await checkDemandEngine(),e=info.options[auth.mode];
   if(!e||['model','effort','provider'].some(k=>e[k]!==auth.engine[k])||
      (auth.engine.authType&&auth.engine.authType!==e.authType)||
      ['AGENTS','SKILL'].some(k=>auth.versions?.[k]!==titleWorkspaces[plan.agent].release.versions[k]))throw Error('模型或岗位技能已变更');
   if(!current())return;
   await startDemandBatch(id,auth.mode,e);
  }catch(err){
   prod.transact(d=>{
    const s=d.sessions.find(x=>x.batchId===id&&x.batch);
    if(s&&s.status!=='运行中')s.batch.error='自动生成未启动，请手动检查。'+err.message;
   });
   demandPaint(id);notify('请在 '+plan.agent+' 批次中查看自动生成状态');
  }
 });
}

document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b||!admin)return;
 const {action,arg:id}=b.dataset;
 try{
  switch(action){
   case 'dayJump':{const [dest,tab]=id.split('|');go(dest,'',tab);break}
   case 'dayFilter':filter=id;renderToday();break;
   case 'leadAccept':case 'leadSkip':{
    if(view!=='leads')break;
    const [sid,index]=id.split('|'),accept=action==='leadAccept';
    reviewCandidate(sid,index,accept);
    renderToday();notify(accept?'已入库':'未入库，已保留在来源会话中');break;
   }
   case 'exampleToggle':exampleMode=id==='demo';renderToday();break;
   case 'foldChart':folded=!folded;renderToday();break;
   case 'exampleInfo':{
    const [aid,at]=id.split('|');
    dialog('示例任务','<h3>'+aid+' · '+agent(aid).cat+' · '+at+'</h3><p>仅供查看排期效果，没有执行或消耗模型额度。</p>'+button('examplePlan','前往调度管理','btn primary',id));break;
   }
   case 'examplePlan':go('schedule');planDialog('',...id.split('|'));break;
   case 'planAgent':planDialog('',id);break;
   case 'planEdit':planDialog(id);break;
   case 'planSwitch':prod.transact(d=>{const p=d.plans.find(p=>p.id===id);p.enabled=!p.enabled});renderToday();checkPlans();break;
   case 'planRemove':dialog('删除调度','<p>删除后不再触发这条计划，已创建的会话会保留。</p>'+button('planDelete','确认删除','btn primary',id));break;
   case 'planDelete':prod.transact(d=>{d.plans=d.plans.filter(p=>p.id!==id)});modal.close();renderToday();break;
   case 'planRun':{
    const s=launchPlan(id);renderToday();
    if(s)sessionDetail(s.batchId||s.id);else notify('该任务今天已触发或已失效');
    break;
   }
  }
 }catch(err){errorMessage(err)}
});
document.addEventListener('input',e=>{
 if(e.target.id==='term'&&$('dayList')&&['leads','publishing','videoPosts'].includes(view)){
  const {leads,posts}=dailyData(store.today(),view==='videoPosts'?'视频脚本':'图文');showDailyRows(view==='leads'?leads:posts);
 }
});
modal.addEventListener('change',e=>{
 const id=e.target.id;
 if(id==='planAgentId'){
  const agent=e.target.value,p={agent,count:agent==='A04'?1:3};
  $('planScope').innerHTML=planScope(agent,'');
  $('planGuideLabel').textContent=agent==='A04'?'故事原文与出处':'补充要求（选填）';
  $('planExtra').innerHTML=titleEnabled(agent)?demandFields(p):'';
  $('planAmount').innerHTML=planAmount(p);
  $('planTriggerWrap').innerHTML=planTriggerField(p);
 }
 if(id==='planAgentId'||id==='planTrigger')$('planEngine').innerHTML=planEngineControls();
 if($('demandEstimate')&&['scope','planSub','expression','rounds','concurrency'].includes(id))$('demandEstimate').innerHTML=demandEstimate(readDemandOptions());
 if($('planAuthorize')){
  if(id!=='planAuthorize')$('planAuthorize').checked=false;
  else if(e.target.checked)modal.querySelector('.error')?.remove();
 }
});
modal.addEventListener('submit',e=>{
 if(admin&&e.target.id==='planForm'){
  e.preventDefault();try{savePlan(e.target.dataset.id)}catch(err){errorMessage(err)}
 }
});
let lastMinute='',lastDay='';
function checkPlans(exclusive=false){
 try{
  const t=Date.now(),day=store.today(t),now=hhmm(t);
  const dueNow=due(prod.db,day,now);
  const holidayDue=holidayCalendar.pending(prod.db,day).length;
  if((dueNow.length||holidayDue)&&exclusive!==true&&globalThis.navigator?.locks){
   // Serialize same-origin tabs while checking and committing the day's slots.
   navigator.locks.request('meihao-v45-daily',()=>{prod.sync();checkPlans(true)}).catch(()=>notify('调度检查失败，请刷新工作台'));
   return;
  }
  let created=0;
  for(const p of dueNow){
   const first=launchPlan(p.id,true);
   if(!first)continue;
   created++;
   const saved=findPlan(p.id);
   if(first.batchId&&saved.execution)enqueuePlan(first,saved);
  }
  const holidayCount=holidayDue?holidayCalendar.create():0;
  created+=holidayCount;
  if(created){
   exampleMode=false;
   notify(holidayCount===created?'已创建 '+holidayCount+' 项 A06 节日补库任务，待确认生成':'已自动创建 '+created+' 项任务');
   if(view==='runs'&&admin)adminPage();
  }
  const midnight=!!lastDay&&day!==lastDay;
  if(view==='library'&&((q.cat==='节日营销'&&(holidayCount||midnight))||(q.cat==='年度节点'&&midnight)))refreshHolidayLibrary(midnight);
  if(admin&&dayViews.includes(view)){
   if(created||lastDay&&day!==lastDay||view==='schedule'&&lastMinute!==now)renderToday();
   else if(view==='timeline'&&lastMinute!==now){
    const old=document.querySelector('.chartScroll')?.scrollLeft||0;
    $('todayChart').innerHTML=scheduleChart();
    const sc=document.querySelector('.chartScroll');if(sc)sc.scrollLeft=old;
   }
  }
  lastMinute=now;lastDay=day;
 }catch(err){notify('排期检查失败，请检查浏览器存储。')}
}
function startPlanner(){
 checkPlans();setInterval(checkPlans,15000);
 // Wake at the actual Beijing boundary as well as on the normal polling cycle.
 function nextMidnight(){
  const now=Date.now(),tomorrow=holidayCalendar.shift(store.today(now),1);
  setTimeout(()=>{checkPlans();nextMidnight()},Date.parse(tomorrow+'T00:00:00+08:00')-now);
 }
 nextMidnight();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkPlans()});
}
