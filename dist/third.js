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
function renderFilters(rows){
 const story=q.cat==='故事营销',count=cat=>rows.filter(r=>r.cat===cat).length;
 const archive=view==='archive';
 const a=!archive&&admin&&profiles.find(x=>x.cat===q.cat);
 $('heading').innerHTML='<h1>'+(archive?'优质素材':'营销素材')+'</h1><span class="total" id="matches"></span><div class="spacer"></div>'+
 (a?button('setup',icon('bot')+'Agent 补库','btn',a.id):'')+button('export',icon('download',17)+'导出','btn')+(archive?button('go','营销素材','btn','library'):admin?button('new',icon('plus',18)+'新增素材','btn primary'):'');
 const primary=categories.map((cat,k)=>filterBtn('primaryCat','<i>'+icon(catIcons[k],21)+'</i><span>'+cat+'</span><small>'+count(cat)+'</small>',cat,q.cat,'category','style="--tone:'+colors[k]+'"')).join('');
 const secondaries=q.cat&&!story?'<div class="subrow" role="group" aria-label="二级分类"><span>二级分类</span><div class="chips">'+
 ['',...sublist(q.cat)].map(sub=>filterBtn('subCat',sub||'全部',sub,q.sub)).join('')+'</div></div>':'';
 $('metrics').innerHTML=(archive?'<p class="archiveNote">自动收录 SS 和 S 级素材，评级调整后同步更新。</p>':'')+'<div class="catpanel panel"><div class="catgrid" role="group" aria-label="一级分类">'+primary+'</div>'+secondaries+'</div>';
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
  change({cat,sub:'',fmt:''});break;
 }
 case 'subCat':change({sub:v});break;
 case 'formCat':if(q.cat!=='故事营销')change({fmt:v});break;
 case 'shelfTab':filter=v;extraPage();break;
 case 'historyView':historyView(v);break;

 }
 }catch(err){errorMessage(err)}
});
