'use strict';
navNames.editor='创作中心';
const ranks=['SS','S','A','B','差'];
const gradeOf=i=>i.rating==='优质'?'S':i.rating||'未评价';
const isTop=i=>['SS','S'].includes(gradeOf(i));
const materialBody=i=>i.body??i.story??'';
const readMaterial=id=>store.rows().find(i=>i.id===id);
const platforms={'图文':['小红书图文','闲鱼图文','抖音图文'],'视频脚本':['小红书视频','抖音视频','视频号视频']};
function materialRows(){
 const items=store.rows();
 return view==='archive'?items.filter(isTop).sort((a,b)=>ranks.indexOf(gradeOf(a))-ranks.indexOf(gradeOf(b))||(b.reviewed||'').localeCompare(a.reviewed||'')):items;
}
function gradeFilters(archive){
 return '<div class="gradeFilters" role="group" aria-label="按评级筛选">'+['',...(archive?ranks.slice(0,2):[...ranks,'未评价','退回'])].map(g=>filterBtn('gradeFilter',g||'全部评级',g,q.rating)).join('')+'</div>';
}
function gradeChip(i){
 const g=gradeOf(i);
 return button('detail',esc(g),'gradeChip score'+g,i.id,'查看素材 · '+g);
}
function gradeBox(i){
 const g=gradeOf(i);
 return `<div class="gradeBox" data-source="${esc(i.id)}"><strong>内容评级</strong>
 <div class="rankChoices" role="group" aria-label="内容评级">${ranks.map(r=>filterBtn('setRank',r,r,g,'rank score'+r)).join('')}</div>
 ${ranks.includes(g)?button('setRank','清除','link','未评价'):pill(g)}
 ${g==='差'?`<form class="badReason" data-id="${esc(i.id)}"><label>反例说明（选填）<textarea maxlength="500" placeholder="具体哪里有问题？">${esc(i.reason)}</textarea></label>
 <div class="line"><small>仅供人工复核，A01 不读取差评。</small><span class="spacer"></span><button class="btn">保存说明</button></div></form>`:''}</div>`;
}
function materialHeader(i,drawer=false){
 const body=materialBody(i);
 return `<div class="sourceHead"><div class="meta">${tag(i)} ${esc(i.sub)} ${fmt(i)}<span class="spacer"></span><span>${esc(i.id)}</span></div>
 <h2>${esc(i.title)}</h2><div class="bodyHeader"><strong>素材正文</strong><span class="spacer"></span>
 ${drawer&&admin?button('bodyEdit',body?'编辑正文':'补充正文','link',i.id):''}</div>
 <div class="sourceBody ${body?'':'noBody'}">${esc(body||'暂无正文')}</div>
 ${drawer&&admin?`<form id="bodyEditForm" hidden data-id="${esc(i.id)}"><textarea aria-label="素材正文" maxlength="20000" placeholder="粘贴已有正文">${esc(body)}</textarea><div class="buttons">${button('bodyCancel','取消','btn')}<button class="btn primary">保存正文</button></div></form>`:''}
 ${gradeBox(i)}</div>`;
}
function creationUrl(src,type,extra={}){
 const query=new URLSearchParams({source:src,media:type,...extra});
 if(activePreset&&!extra.draft&&!extra.version){
  query.set('style',activePreset.id);
  if(activePreset.trial){query.set('main',activePreset.trial.big);query.set('sub',activePreset.trial.line)}
 }
 return '#/'+(admin?'admin':'operator')+'/editor?'+query;
}
function creationLink(id,type,label,cls,extra={}){
 return `<a class="newTab ${cls}" target="_blank" rel="noopener" href="${esc(creationUrl(id,type,extra))}" title="在新标签页打开">${label}</a>`;
}
function openCreation(src,type,extra){
 window.open(creationUrl(src,type,extra),'_blank','noopener');
}
function mediaButtons(i,chosen=null){
 return '<div class="createTypes">'+Object.keys(platforms).map(t=>{
  const video=t==='视频脚本',label=icon(video?'film':'photo',24)+(video?'视频创作':'图文创作');
  return chosen===null?creationLink(i.id,t,label,'createType '+(video?'videoType':'imageType')):filterBtn('mediaSelect',label,t,chosen,'createType');
 }).join('')+'</div>';
}
function detail(id){
 const i=readMaterial(id);
 if(!i)throw Error('未找到该素材');
 const history=store.data.events.filter(e=>e.id===id);
 const block=(label,text)=>text?'<h4>'+esc(label)+'</h4><p>'+esc(text)+'</p>':'';
 const returned=i.rating==='退回';
 const refs=block('内容导读',i.intro)+block('营销切入点',i.angle)+block('节点参考 · '+(i.group||''),i.window)+block('开篇示范',i.opening)+block('注意事项',i.avoid||i.fact)+
  (!i.author?block('分类理解',catalog.notes[i.sub]):'')+(i.links?'<h4>原稿参考来源</h4>'+i.links.filter(x=>/^https?:\/\//.test(x[1])).map(([name,url])=>`<p><a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(name)}</a></p>`).join(''):'');
 dialog('素材详情',`<div id="materialDetail" data-id="${esc(id)}">${materialHeader(i,true)}
 ${returned?'<div class="notice">已退回 · '+esc(i.reason)+'，请先复核。</div>':mediaButtons(i)}
 <div class="sourceTools">${button('copy',icon('copy',16)+'复制标题','link',id)}
 ${i.owner===nameOf()?button('release','归还素材','link',id):esc(i.owner||'')}
 <div class="spacer"></div>${admin&&!returned&&!i.owner?button('showReturn','退回素材','link'):''}</div>
 ${admin?`<form id="returnForm" data-id="${esc(id)}" hidden>${area('退回理由','returnWhy','',500)}<button class="btn">确认退回</button></form>`:''}
 ${refs?'<section class="refBlock">'+refs+'</section>':''}
 ${history.length?'<details><summary>操作记录 · '+history.length+'</summary>'+history.map(e=>'<p class="dim">'+stamp(e.time)+' · '+esc(e.by)+' · '+esc(({claim:'领取',release:'归还',body:'更新正文'})[e.action]||e.rating)+' '+esc(e.reason)+'</p>').join('')+'</details>':''}</div>`,true);
 modal.classList.add('materialDrawer');
}
function batchGrades(){
 dialog('批量评级','<p>为选中的 '+selected.size+' 条素材设置评级</p><div class="rankChoices">'+ranks.map(r=>button('rateMany',r,'rank',r)).join('')+'</div>');
}
function updateGrade(id,g){
 const i=readMaterial(id);if(!i||![...ranks,'未评价'].includes(g))return;
 if(!admin&&isReturned(id))throw Error('请由管理员复核');
 if(gradeOf(i)===g)return;
 store.update('rate',[id],{rating:g,reason:''});
 if(view!=='editor'){selected.clear();render()}
 if(i.rating==='退回'&&modal.open)detail(id);
 else refreshGrade(id);
 notify(g==='未评价'?'已清除评级':'已评为 '+g);
}
function refreshGrade(id){
 const i=readMaterial(id);
 for(const box of document.querySelectorAll('.gradeBox'))if(box.dataset.source===id)box.outerHTML=gradeBox(i);
}
function syncTabs(e){
 if(e.key!==store.key&&e.key!==prod.key)return;
 if(e.key===store.key)store.sync();else prod.sync();
 if(view==='editor'){
  if(chosenSource&&e.key===store.key){
   const i=readMaterial(chosenSource);
   if(!i)return;
   const box=$('sourceSummary');
   if(box)box.innerHTML=materialHeader(i);
  }
 }else if(!modal.open||$('materialDetail')){
  render();
  if($('materialDetail')&&e.key===store.key){
   const id=$('materialDetail').dataset.id;
   if($('bodyEditForm')&&!$('bodyEditForm').hidden||$('returnForm')&&!$('returnForm').hidden)refreshGrade(id);
   else detail(id);
  }
 }
}

let draftCache={},editorSeed=null;
function editorPage(){
 const params=new URLSearchParams(location.hash.split('?')[1]||'');
 const draft=params.get('draft'),version=params.get('version');
 const w=draft&&work(draft);
 const old=version&&prod.db.log.find(l=>l.id===params.get('work')&&l.time===version)?.snapshot;
 const i=readMaterial(params.get('source'));
 const fail=()=>{$('stage').innerHTML=blankBox('无法打开该素材或草稿，请检查素材状态和操作人',button('go','营销素材','btn','library'))};
 if(!i||isReturned(i.id)||draft&&(!w||w.source!==i.id||w.state!=='草稿'||!admin&&w.creator!==nameOf())||version&&(!old||old.source!==i.id))return fail();
 chosenSource=i.id;
 const style=findStyle(params.get('style'));
 if(style)activePreset={...style,trial:{big:params.get('main')||'',line:params.get('sub')||''}};
 const seed=w||old||{};
 const type=seed.type||params.get('media')||'';
 if(type&&!Object.hasOwn(platforms,type))return fail();
 editorSeed={i,draft,seed};
 draftCache={};
 if(seed.type)draftCache[seed.type]=seed;
 document.title=(type==='图文'?'图文创作':type==='视频脚本'?'视频创作':'创作中心')+' · '+i.title;
 $('stage').innerHTML=`<div class="editorPage">${subhead(draft?'编辑草稿':'创作中心',button('go','营销素材','btn','library'))}
 <section class="panel section" id="sourceSummary">${materialHeader(i)}</section>
 <div id="mediaSwitch"></div><div id="editArea"></div></div>`;
 selectMedia(type);
}
function selectMedia(type){
 const {i,draft,seed}=editorSeed;
 if(draft&&type!==seed.type)return;
 if($('draftForm')){
  const prev=val('kind');
  if(prev===type)return;
  draftCache[prev]=draftPayload();
 }
 $('mediaSwitch').innerHTML=draft?'':mediaButtons(i,type);
 if(!type){$('editArea').innerHTML='';return}
 const params=new URLSearchParams(location.hash.split('?')[1]);
 params.set('media',type);
 history.replaceState({},'',location.hash.split('?')[0]+'?'+params);
 const video=type==='视频脚本';
 const content=draftCache[type]||{};
 const title=content.title??i.title;
 const body=content.body??(video?'':materialBody(i));
 const platform=platforms[type].includes(content.platform)?content.platform:platforms[type][0];
 document.title=(video?'视频创作':'图文创作')+' · '+i.title;
 $('editArea').innerHTML=`<form id="draftForm" novalidate data-id="${esc(draft)}">
 <input type="hidden" id="kind" value="${type}"><input type="hidden" id="platform" value="${platform}">
 <section class="panel section platformPanel"><h2>发布平台</h2><div id="platformPicks" class="tabs"></div></section>
 <div class="editorGrid"><section class="panel section copyPanel"><h2>${video?'视频脚本':'图文内容'}</h2>
 ${field('作品标题','workTitle',title,200)}
 ${area(video?'分镜与口播':'图文正文','bodyText',body,20000)}
 ${i.angle?'<details><summary>营销切入点</summary><p>'+esc(i.angle)+'</p></details>':''}
 <div class="buttons"><button class="btn" value="save">保存草稿</button><button class="btn primary" value="send">加入公共库</button></div>
 </section><section class="panel section artPanel"><h2>封面预览</h2><div id="proof" class="preview"></div>
 <div class="fields">${field('封面主字','big',content.big||activePreset?.trial?.big||i.title.match(/\d{2,8}/)?.[0]||'美号网',8)}${field('封面副题','line',content.line||activePreset?.trial?.line||i.sub||i.cat,12)}</div>
 ${draftStyles(content,i)}</section></div></form>`;
 showPlatforms(platform);proof();
}
function showPlatforms(platform){
 const type=val('kind');
 if(!platforms[type]?.includes(platform))return;
 $('platform').value=platform;
 $('platformPicks').innerHTML=platforms[type].map(p=>button('pickPlatform',p,platform===p?'chosen':'',p).replace('<button','<button aria-pressed="'+(platform===p)+'"')).join('');
 $('bodyText').placeholder=type==='图文'?'输入'+platform+'正文':'输入'+platform+'的镜头、分镜或口播文案';
}
function draftPayload(){
 return {title:val('workTitle'),body:val('bodyText'),big:val('big'),line:val('line'),theme:+val('theme'),type:val('kind'),platform:val('platform'),layout:chosenLayout(),brief:chosenBrief()};
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el)return;
 const {action,arg}=el.dataset;
 try{
  switch(action){
   case 'setRank':updateGrade(el.closest('.gradeBox').dataset.source,arg);break;
   case 'rateMany':if(admin)write('rate',[...selected],{rating:arg,reason:''},'批量评级已保存');break;
   case 'gradeFilter':change({rating:arg});break;
   case 'showReturn':$('returnForm').hidden=false;$('returnWhy').focus();break;
   case 'bodyEdit':$('bodyEditForm').hidden=false;$('bodyEditForm').querySelector('textarea').focus();break;
   case 'bodyCancel':$('bodyEditForm').hidden=true;break;
   case 'mediaSelect':selectMedia(arg);break;
   case 'pickPlatform':showPlatforms(arg);break;
  }
 }catch(err){errorMessage(err)}
});
document.addEventListener('submit',e=>{
 const f=e.target;
 if(f.matches('form.badReason')){
  e.preventDefault();
  try{
   store.sync();
   if(readMaterial(f.dataset.id)?.rating!=='差')throw Error('评级已改变，请刷新后重试');
   const reason=f.querySelector('textarea').value.trim();
   store.update('rate',[f.dataset.id],{rating:'差',reason});
   if(view!=='editor')render();
   refreshGrade(f.dataset.id);
   notify('反例说明已保存');
  }catch(err){errorMessage(err)}
  return;
 }
 if(!['draftForm','bodyEditForm','returnForm'].includes(f.id))return;
 e.preventDefault();
 try{
  if(f.id==='draftForm'){saveDraft(f,e.submitter?.value==='send');return}
  if(!admin)return;
  if(f.id==='returnForm'){
   if(!val('returnWhy'))throw Error('请填写退回理由');
   write('rate',[f.dataset.id],{rating:'退回',reason:val('returnWhy')},'已退回素材');
  }else{
   const body=f.querySelector('textarea').value.trim();
   if(!body)throw Error('请填写正文');
   store.update('body',[f.dataset.id],{body});render();detail(f.dataset.id);
  }
 }catch(err){errorMessage(err)}
});
