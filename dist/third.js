'use strict';
Object.assign(strokes,{
 target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l6-6M17 7V4l4-2v4z',
 chat:'M4 17a9 8 0 1 1 4 2l-5 2z M7 10h10M7 14h6',
 hash:'M10 3L6 21M18 3l-4 18M4 8h17M3 16h17',
 bulb:'M8 17h8q0-2 2-4a7.4 7.4 0 1 0-12 0q2 2 2 4M9 21h6M12 16v-6',
 gift:'M4 10v11h16V10M2 7h20v4H2zM12 21V7Q3 8 6 3q3-3 6 4 3-7 6-4 3 5-6 4',
 cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10M8 5l9 5',
 palette:'M21 12Q22 4 13 3a9 9 0 0 0-1 18q3 0 2-3t3-3q4 0 4-3M7 12h.3M10 8h.3M15 8h.3M17.5 11h.3',
 text:'M4 7V4h16v3M12 4v16M8 20h8',
});
const extraViews=['imageNew','imageRecent','imageShelf','videoNew','videoRecent','videoShelf','genStyles','textStyles'];
Object.assign(navNames,{library:'营销素材',imageNew:'图文创作',imageRecent:'图文中心 / 最近',imageShelf:'图文作品库',videoNew:'视频创作',videoRecent:'视频中心 / 最近',videoShelf:'视频脚本库',genStyles:'生图风格库',textStyles:'贴字风格库'});
Object.assign(symbols,{library:'stack',inventory:'cube'});
const modules=[
 ['图文中心','photo',['imageNew','imageRecent','imageShelf']],
 ['视频中心','film',['videoNew','videoRecent','videoShelf']],
 ['风格中心','palette',['genStyles','textStyles']],
];
let expanded='';
function openFor(pageName){
 expanded=modules.find(m=>m[2].includes(pageName))?.[0]||'';
}
function sidebar(nav){
 const section=([label,ic,keys])=>{
  const opened=expanded===label, here=keys.includes(view);
  return '<div class="navgroup">'+button('group',icon(ic,19)+label+'<span class="spacer"></span>'+icon(opened?'down':'right',15),'nav '+(here?'parent':''),label).replace('<button','<button aria-expanded="'+opened+'"')+
   (opened?'<div class="tree">'+keys.map(k=>button('go',k.endsWith('Recent')?'最近':navNames[k],'nav '+(view===k?'active':''),k)).join('')+'</div>':'')+'</div>';
 };
 const adminMenu='<p>工作台</p>'+['control','timeline','runs','leads','publishing','videoPosts'].map(nav).join('')+
  '<p>内容生产</p>'+nav('library')+nav('inventory')+section(modules[0])+section(modules[1])+
  '<p>内容资源</p>'+nav('archive')+section(modules[2])+nav('knowledge')+
  '<p>企业管理</p>'+nav('agents')+nav('audit');
 const operatorMenu='<p>工作空间</p>'+['desk','image','video','mine'].map(nav).join('')+
  '<p>自主创作</p>'+nav('library')+modules.slice(0,3).map(section).join('')+nav('draft')+'<p>企业资料</p>'+nav('knowledge');
 return '<div class="brand">'+brand+'美号网<span>V4.5</span></div><nav>'+(admin?adminMenu:operatorMenu)+'</nav>';
}
const catIcons=['target','chat','hash','book','bulb','gift','cal','cube'];
function filterBtn(action,label,value,current,cls='chip',extra=''){
 const active=value===current;
 return button(action,label,cls+(active?' picked':''),value).replace('<button','<button aria-pressed="'+active+'" '+extra);
}
// Browsing changes only the visible date range. The scheduler always uses store.today().
let holidayFocus='';
const holidayMD=day=>Number(day.slice(5,7))+'月'+Number(day.slice(8))+'日';
function holidayStrip(rows){
 const {around,shift,distance,covered}=holidayCalendar;
 const today=store.today(),base=holidayFocus||today,events=around(base);
 const from=shift(base,-8),to=shift(base,12);
 const previous=events.filter(h=>h.day<base).at(-1),next=events.find(h=>h.day>base);
 const shown=events.filter(h=>h.start<=to&&h.day>=from);
 const current=holidayCalendar.active(today);
 const nextWindow=events.find(h=>h.start>today);
 const overview=base!==today?'<span>浏览日期不触发任务</span>':current.length?
  '<strong>'+current.length+' 个节日营销中</strong>':
  nextWindow?button('holidayFocus','下个窗口 · '+esc(nextWindow.sub)+' '+holidayMD(nextWindow.start)+' 开启 '+icon('right',14),'link',nextWindow.day):'';
 const label=day=>day.slice(0,4)+'年'+holidayMD(day);
 const jump=(item,dir)=>item?button('holidayFocus',icon(dir,17),'holidayArrow',item.day,
  (dir==='left'?'上一节日':'下一节日')+' · '+item.sub+' '+label(item.day)):'';
 const header='<div class="holidayHead"><h2>'+icon('cal',20)+'节日时间轴</h2>'+
  '<span>北京时间 · 节前 7 天 00:00 至节日当天 24:00</span>'+overview+'<div class="spacer"></div>'+
  '<div class="holidayNav">'+jump(previous,'left')+'<b>'+label(base)+'</b>'+jump(next,'right')+
  button('holidayFocus','今天','holidayToday','','回到今天')+'</div></div>';
 const axis=Array.from({length:21},(_,i)=>{
  const day=shift(from,i),wd=weekday(day),isToday=day===today;
  const date=(day.endsWith('01')||!i)?Number(day.slice(5,7))+'/'+Number(day.slice(8)):Number(day.slice(8));
  return '<div class="holidayTick'+(isToday?' now':wd%6===0?' weekend':'')+'" title="'+label(day)+'">'+
   '<small>'+(isToday?'今天':'日一二三四五六'[wd])+'</small><b>'+date+'</b></div>';
 }).join('');
 const cursor=distance(from,today);
 const ticks='<div class="holidayDates">'+axis+'</div>';
 const body=shown.map(h=>{
  const live=h.start<=today&&today<=h.day,past=h.day<today;
  const status=past?'已结束':live?(today===h.day?'今日截止':'距节日 '+distance(today,h.day)+' 天'):holidayMD(h.start)+' 开启';
  const cls=live?'active':past?'past':'upcoming';
  const start=Math.max(0,distance(from,h.start)),end=Math.min(21,distance(from,h.day)+1);
  const session=admin&&prod.db.sessions.find(s=>s.holiday?.key===h.key);
  const title=h.sub+' · '+h.start+' 00:00 至 '+h.day+' 24:00';
  const count=rows.filter(r=>r.sub===h.sub&&r.cat==='节日营销').length;
  const task=session?button('session','补库任务 '+icon('right',14),'holidayTask',session.id,'A06 · '+sessionState(session)):'';
  const picked=q.sub===h.sub;
  const name='<span>'+esc(h.sub)+'</span><small>'+count+' 条</small>';
  const segment='<span class="holidayBand" style="grid-column:'+(start+1)+' / '+(end+1)+'">'+
   (end-start>=5?'<span>'+h.start.slice(5).replace('-','/')+' – '+h.day.slice(5).replace('-','/')+'</span>':'')+
   (h.day<=to?'<i></i>':'')+'</span>';
  return '<div class="holidayRow '+cls+(picked?' selected':'')+'">'+
   button('holidayPick',name,'holidayName',h.sub,title)+
   button('holidayPick',segment,'holidayTrack',h.sub,title)+
   '<div class="holidayState"><span>'+status+'</span>'+task+'</div></div>';
 }).join('');
 const now=cursor>=0&&cursor<21?'<div class="holidayCursor" style="--now-col:'+cursor+'"></div>':'';
 const empty=!shown.length?'<div class="holidayQuiet">这段时间没有营销窗口</div>':'';
 const note=!covered(base.slice(0,4))?'<div class="holidayQuiet">本年农历和节气日期待核实，仅展示公历和按星期确定的节日。</div>':'';
 return '<section class="holidayStrip panel" aria-label="节日时间轴">'+header+
  '<div class="holidayScroll"><div class="holidayChart"><div class="holidayRow holidayAxis"><span>节日 / 素材</span>'+ticks+
  '<span>营销进度</span></div>'+now+body+'</div></div>'+empty+note+'</section>';
}
function liveMaterialSubs(){
 if(view!=='library')return [];
 if(q.cat==='年度节点')return annualCalendar.active(store.today());
 if(q.cat==='节日营销')return holidayCalendar.active(store.today()).map(h=>h.sub);
 return [];
}
function annualStrip(rows){
 const today=store.today(),current=annualCalendar.current(today);
 const season=q.annualYear?annualCalendar.season(q.annualYear):current;
 if(!season)return '<section class="holidayStrip panel">年度节点时间轴 · 春节日期待核实，暂不估算营销窗口。</section>';
 const {year,spring,groups}=season,{distance,shift}=holidayCalendar;
 const from=groups[0].start,dayIndex=distance(from,today);
 const md=d=>d.slice(5).replace('-','/');
 const live=groups.find(g=>g.start<=today&&today<=g.end);
 const summary=year!==current?.year?'<span>预览中 · 置顶仍按今天计算</span>':live?'<strong>'+live.name+'营销中</strong>':
  '<span>下个窗口 · '+holidayMD(from)+' 开启</span>';
 const nav=(y,dir,label)=>annualCalendar.season(y)?button('annualFocus',icon(dir,17),'holidayArrow',String(y),label):'';
 const head='<div class="holidayHead"><h2>'+icon('cal',20)+'年度节点时间轴</h2>'+
  '<span>北京时间 · 按春节估算，每组 30 天</span>'+summary+'<div class="spacer"></div>'+
  '<div class="holidayNav">'+nav(year-1,'left','上一年度')+'<b>'+year+' 年春节 · '+md(spring)+'</b>'+
  nav(year+1,'right','下一年度')+button('annualFocus','今天','holidayToday','','回到当前年度')+'</div></div>';
 // One grid unit is one civil day. Mark every fifth day and keep the real day marker independent of the view.
 const ticks=Array.from({length:12},(_,n)=>{
  const day=shift(from,5*n);
  return '<span class="annualTick'+(day===spring?' spring':'')+'" title="'+day+'">'+(day===spring?'春节':md(day))+'</span>';
 }).join('');
 const mark=live?'<span class="annualNow">今天 '+md(today)+'</span>':'';
 const body=groups.map(g=>{
  const subs=annualCalendar.subs(g.name);
  const count=rows.filter(i=>i.cat==='年度节点'&&subs.includes(i.sub)).length;
  const status=live===g?(today===g.end?'今日截止':'距截止 '+distance(today,g.end)+' 天'):g.end<today?'已结束':holidayMD(g.start)+' 开启';
  const cls=live===g?'active':g.end<today?'past':'upcoming';
  const picked=q.annualGroup===g.name||subs.includes(q.sub);
  const title=g.name+' · '+g.start+' 至 '+g.end+' · '+subs.join('、');
  const name='<span>'+g.name+'</span><small>'+count+' 条</small>';
  const bar='<span class="holidayBand" style="grid-column:'+(distance(from,g.start)+1)+' / span 30">'+md(g.start)+' – '+md(g.end)+'<i></i></span>';
  return '<div class="holidayRow '+cls+(picked?' selected':'')+'">'+
   button('annualPick',name,'holidayName',g.name,title)+button('annualPick',bar,'holidayTrack',g.name,title)+
   '<div class="holidayState"><span>'+status+'</span></div></div>';
 }).join('');
 return '<section class="holidayStrip annualStrip panel" aria-label="年度节点时间轴">'+head+
  '<div class="holidayChart annualChart'+(live?' inSeason':'')+'" style="--today:'+((dayIndex+.5)/60*100)+'%">'+
  '<div class="holidayRow holidayAxis"><span>年度节点 / 素材</span><div class="annualDates">'+ticks+mark+
  '</div><span>营销进度</span></div>'+body+'</div></section>';
}
function refreshHolidayLibrary(midnight){
 if(midnight){page=1;selected.clear()}
 const search=$('search'),focused=search&&document.activeElement===search;
 const pos=focused&&[search.selectionStart,search.selectionEnd];
 renderLibrary();
 if(pos){$('search').focus({preventScroll:true});$('search').setSelectionRange(...pos)}
}
function holidaySelect(sub){
 const today=store.today(),events=holidayCalendar.around(today).filter(h=>h.sub===sub);
 const chosen=events.find(h=>h.day>=today);
 holidayFocus=chosen&&chosen.start>today?chosen.day:'';
 change({sub});
}
function renderFilters(rows){
 const story=q.cat==='故事营销',count=cat=>rows.filter(r=>r.cat===cat).length;
 const archive=view==='archive';
 const a=!archive&&admin&&profiles.find(x=>x.cat===q.cat);
 $('heading').innerHTML='<h1>'+(archive?'优质素材':'营销素材')+'</h1><span class="total" id="matches"></span><div class="spacer"></div>'+
 (a?button('setup',icon('bot')+(a.id==='A07'?'A07 手动补库':'Agent 补库'),'btn',a.id):'')+button('export',icon('download',17)+'导出','btn')+(archive?button('go','营销素材','btn','library'):admin?button('new',icon('plus',18)+'新增素材','btn primary'):'');
 const primary=categories.map((cat,k)=>filterBtn('primaryCat','<i>'+icon(catIcons[k],21)+'</i><span>'+cat+'</span><small>'+count(cat)+'</small>',cat,q.cat,'category','style="--tone:'+colors[k]+'"')).join('');
 const holiday=view==='library'&&q.cat==='节日营销';
 const annual=view==='library'&&q.cat==='年度节点';
 if(!holiday)holidayFocus='';
 const active=liveMaterialSubs();
 const selectedSub=annual&&q.annualGroup||q.sub;
 const secondaries=q.cat&&!story?'<div class="subrow" role="group" aria-label="二级分类"><span>二级分类</span><div class="chips">'+
 ['',...sublist(q.cat)].map(sub=>filterBtn('subCat',sub||'全部',sub,selectedSub,active.includes(sub)?'chip holidayLit':'chip')).join('')+'</div></div>':'';
 const timeline=holiday?holidayStrip(rows):annual?annualStrip(rows):'';
 $('metrics').innerHTML=(archive?'<p class="archiveNote">自动收录 SS 和 S 级素材，评级调整后同步更新。</p>':'')+'<div class="catpanel panel"><div class="catgrid" role="group" aria-label="一级分类">'+primary+'</div>'+secondaries+'</div>'+timeline;
 const fmtKeys=story?['S']:q.cat?['','A','B','C','D']:['','A','B','C','D','S'];
 const types=fmtKeys.map(f=>filterBtn('formCat',f==='S'?'完整故事':f?'<b>'+f+'</b><span>'+formats[f]+'</span>':'全部',f,story?'S':q.fmt,'fmtbtn')).join('');
 $('toolbar').innerHTML='<div class="formatbar" role="group" aria-label="表达形式"><span>表达形式</span>'+types+'</div><div class="searchline"><label class="search">'+icon('search',18)+'<input type="search" aria-label="搜索素材" placeholder="搜索营销标题、编号或分类" id="search" value="'+esc(q.text)+'"></label><div class="spacer"></div>'+
  gradeFilters(archive)+button('reset',icon('rotate',16)+'重置','resettext','','重置筛选')+
  '<div class="switch">'+button('layout',icon('list',18),!cards?'on':'','list','列表视图')+button('layout',icon('grid',17),cards?'on':'','cards','卡片视图')+'</div></div>';
}
function mediaOf(pageName){return /^image/.test(pageName)?'图文':/^video/.test(pageName)?'视频脚本':''}
function extraPage(){
 if(view.endsWith('Styles'))return stylePage();
 const type=mediaOf(view),prefix=type==='图文'?'image':'video';
 if(view.endsWith('Recent')){
  $('stage').innerHTML=subhead(navNames[view],button('go',icon('plus')+navNames[prefix+'New'],'btn primary',prefix+'New'),'按最后保存时间排序，打开草稿继续创作，或从已有作品创建副本。')+
   '<section class="panel section">'+findInput('搜索会话标题或创作人')+'<div id="recentList"></div></section>';
  return showRecent();
 }
 if(view.endsWith('New')){
  $('stage').innerHTML=subhead(navNames[view],button('go',icon('clock')+'最近','btn',prefix+'Recent'))+
   '<section class="panel section"><div class="line"><h2>选择一条营销素材</h2>'+findInput('按标题、分类或编号搜索')+'</div><div id="picks"></div>'+button('go','浏览全部营销素材','btn','library')+'</section>';picks();return;
 }
 $('stage').innerHTML=subhead(navNames[view],button('go',icon('plus')+navNames[prefix+'New'],'btn primary',prefix+'New'))+
 '<div class="bar"><div class="tabs">'+(admin?['全部','待领取','待发布','已发布','已撤回','草稿']:['全部','待领取','待发布','已发布']).map(t=>button('shelfTab',t,filter===t?'chosen':'',t)).join('')+'</div><div class="spacer"></div>'+(admin?select('workCat','全部分类',categories,category):'')+findInput('搜索作品、平台或领取人')+'</div><div id="works"></div>';
 gallery();
}
function recentData(db,type,user,isAdmin){
 const match=w=>w.type===type&&!w.demo&&(isAdmin||w.creator===user);
 return db.works.filter(match).map(w=>({...w,edits:db.log.filter(x=>x.id===w.id&&['保存草稿','加入公共库'].includes(x.action))})).filter(w=>w.edits.length||w.creator).sort((a,b)=>(b.edits[0]?.time||b.updated||'').localeCompare(a.edits[0]?.time||a.updated||''));
}
function showRecent(){
 const list=recentData(prod.db,mediaOf(view),nameOf(),admin).filter(w=>[w.title,w.creator].join(' ').includes(term));
 $('recentList').innerHTML=list.map(w=>'<div class="row"><div class="mini">'+cover(w)+'</div><div class="grow">'+button('historyView',esc(w.title),'title',w.id)+'<div class="subtitle">'+(w.platform?esc(w.platform)+' · ':'')+esc(w.creator)+' · '+stamp(w.edits[0]?.time||w.updated)+' · '+w.edits.length+' 条记录</div></div>'+pill(w.state)+button('historyView','历史','link',w.id)+button('work',w.state==='草稿'?'继续编辑':'查看作品','take',w.id)+'</div>').join('')||blankBox(term?'没有匹配的会话':'保存第一份草稿后，会话会出现在这里',button('go','开始创作','btn primary',view.replace('Recent','New')));
}
function historyView(id){
 const w=work(id);
 const entries=prod.db.log.map((x,idx)=>({...x,idx})).filter(x=>x.id===id&&['保存草稿','加入公共库'].includes(x.action));
 dialog('创作会话', '<h2>'+esc(w.title)+'</h2><div class="dim">'+(w.platform?esc(w.platform)+' · ':'')+w.type+' · '+esc(w.creator)+'</div>'+button('work',w.state==='草稿'?'继续编辑':'查看作品','btn primary',id)+entries.map(x=>'<section class="doc"><strong>'+esc(x.action)+'</strong> · '+stamp(x.time)+(x.snapshot?'<p>'+esc(x.snapshot.body||'正文待写')+'</p>'+creationLink(x.snapshot.source,x.snapshot.type,'以此版本新建','btn',{version:x.time,work:x.id}):'<p>旧版仅记录保存时间。</p>')+'</section>').join(''),true);
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const {action:a,arg:v}=b.dataset;
 try{
 switch(a){
 case 'group':expanded=expanded===v?'':v;chromeUI();break;
 case 'primaryCat':{
  const cat=q.cat===v?'':v;
  const hash='#/'+(admin?'admin':'operator')+'/'+(view==='archive'?'archive':'library')+(cat?'/'+encodeURIComponent(cat):'');
  history.replaceState({},'',hash);if(view!=='archive')view='library';
  change({cat,sub:'',fmt:'',annualGroup:'',annualYear:0});break;
 }
 case 'subCat':if(view==='library'&&q.cat==='节日营销')holidaySelect(v);else change({sub:v,annualGroup:''});break;
 case 'annualFocus':q.annualYear=Number(v);b.closest('.annualStrip').outerHTML=annualStrip(materialRows());break;
 case 'annualPick':change({annualGroup:q.annualGroup===v?'':v,sub:''});break;
 case 'holidayFocus':holidayFocus=v;b.closest('.holidayStrip').outerHTML=holidayStrip(materialRows());break;
 case 'holidayPick':change({sub:q.sub===v?'':v});break;
 case 'formCat':if(q.cat!=='故事营销')change({fmt:v});break;
 case 'shelfTab':filter=v;extraPage();break;
 case 'historyView':historyView(v);break;

 }
 }catch(err){errorMessage(err)}
});
