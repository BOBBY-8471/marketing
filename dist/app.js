'use strict';
const $ = id => document.getElementById(id);
const store=WorkspaceStore;
const categories=['需求营销','话题营销','数字文化','故事营销','靓号知识','节日营销','年度节点','商品营销'];
const colors=['#6754e9','#4185e8','#119b89','#dc8325','#62738b','#e25983','#3977d9','#9160d8'];
const formats={A:'单句陈述',B:'带逗号陈述',C:'单句疑问',D:'带逗号疑问',S:'完整故事'};

const empty=()=>({text:'',cat:'',sub:'',fmt:'',rating:'',status:''});
let q=empty(), page=1, limit=10, cards=false, selected=new Set(), filtered=[], visible=[], timer;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp=time=>new Date(time).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}).slice(0,-3);
function button(action,html,cls='',arg='',tip=''){
 return `<button type="button" class="${cls}" data-action="${action}" data-arg="${esc(arg)}" ${tip?'title="'+esc(tip)+'" aria-label="'+esc(tip)+'"':''}>${html}</button>`;
}
function select(id,label,options,value,blank=true){
 return `<label class="select"><select aria-label="${label}" id="${id}">${blank?'<option value="">'+label+'</option>':''}${options.map(x=>{
  let [v,t]=Array.isArray(x)?x:[x,x];
  return `<option value="${esc(v)}" ${v==value?'selected':''}>${esc(t||'无二级分类')}</option>`;
 }).join('')}</select>${icon('down',15)}</label>`;
}
function notify(msg){
 $('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),2400);
}
function change(patch={},reset=false){
 q={...(reset?empty():q),...patch};page=1;selected.clear();render();
}
const sublist=cat=>cat?catalog.cats[cat]:categories.flatMap(c=>catalog.cats[c]).filter(Boolean);
const formatOptions=()=>Object.entries(formats).map(([v,t])=>[v,v==='S'?t:v+' · '+t]);
function renderLibrary(){
 const rows=materialRows();
 renderFilters(rows);
 showRows();
}
function tag(item){
 const c=colors[categories.indexOf(item.cat)];
 return `<span class="tag" style="--color:${c}">${esc(item.cat)}</span>`;
}
const fmt=i=>`<span class="format"><em>${i.fmt}</em>${formats[i.fmt]}</span>`;
function check(i){return `<input type="checkbox" aria-label="选择${esc(i.title)}" data-id="${i.id}" ${selected.has(i.id)?'checked':''}>`;}
function actions(i){
 let control=i.owner?button('detail',esc(i.owner),'owner',i.id,i.owner+' 已领取 · '+stamp(i.time)):i.rating==='退回'?button('detail','已退回','rejected',i.id):creationLink(i.id,'','创作','take');
 return '<div class="actions">'+control+button('copy',icon('copy',17),'plain',i.id,'复制标题')+'</div>';
}
function showRows(){
 filtered=store.filter(materialRows(),q);
 if(view==='library'&&q.cat==='年度节点'&&q.annualGroup){
  const subs=annualCalendar.subs(q.annualGroup);
  filtered=filtered.filter(i=>subs.includes(i.sub));
 }
 const live=liveMaterialSubs();
 const priority=i=>live.includes(i.sub)&&!['差','退回'].includes(i.rating)?live.indexOf(i.sub):live.length;
 if(live.length)filtered.sort((a,b)=>priority(a)-priority(b));
 if(q.status==='今日领取'||q.status==='我的领取'||q.status==='已领取')filtered.sort((a,b)=>b.time.localeCompare(a.time));
 if($('matches'))$('matches').textContent=filtered.length+' 条';
 const count=filtered.length, pages=Math.max(1,Math.ceil(count/limit));
 page=Math.min(page,pages);
 visible=filtered.slice((page-1)*limit,page*limit);
 const title=i=>button('detail',(priority(i)<live.length?'<span class="holidayPin">置顶</span>':'')+esc(i.title),'title',i.id);
 const selectAll='<input type="checkbox" id="all" aria-label="选择本页">';
 $('list').innerHTML=count?(cards?`<div class="cardlist">${visible.map(i=>`<article><div>${check(i)}${tag(i)}${esc(i.sub)}<span class="spacer"></span>${gradeChip(i)}</div>${title(i)}<div>${fmt(i)}<span class="spacer"></span>${actions(i)}</div></article>`).join('')}</div>`:
 `<table><thead><tr><th>${selectAll}</th><th>营销标题</th><th>一级分类</th><th>二级分类</th><th>表达形式</th><th>评级</th><th>操作</th></tr></thead><tbody>${visible.map(i=>`<tr class="${selected.has(i.id)?'checked':''}"><td>${check(i)}</td><td>${title(i)}</td><td>${tag(i)}</td><td>${esc(i.sub||'—')}</td><td>${fmt(i)}</td><td>${gradeChip(i)}</td><td>${actions(i)}</td></tr>`).join('')}</tbody></table>`):
 `<div class="empty">${icon('folder',42)}<h3>${view==='archive'&&!materialRows().length?'暂无优质素材，评为 SS 或 S 后会自动收录':q.cat&&!store.rows().some(i=>i.cat===q.cat)?'该分类暂未导入样本':'暂无符合条件的素材'}</h3>${button('go','查看全部素材','btn','library')}${admin&&view!=='archive'?button('new','新增素材','btn primary'):''}</div>`;
 const start=Math.max(1,Math.min(page-2,pages-4));
 const nums=[...new Set([1,...Array.from({length:Math.min(5,pages)},(_,k)=>start+k),pages])];
 $('pager').innerHTML=`<span>共 ${count} 条</span>${select('limit','每页条数',[10,20,50,100].map(n=>[n,n+' 条 / 页']),limit,false)}<div class="spacer"></div><div class="pages">`+button('page',icon('left',16),'page',Math.max(1,page-1),'上一页')+nums.map((n,k)=>(n>nums[k-1]+1?'…':'')+button('page',n,'page '+(page===n?'current':''),n)).join('')+button('page',icon('right',16),'page',Math.min(pages,page+1),'下一页')+'</div>';
 batch();
}
function batch(){
 if($('all')){
  const count=visible.filter(i=>selected.has(i.id)).length;
  $('all').checked=count===visible.length;
  $('all').indeterminate=count>0&&count<visible.length;
 }
 $('batch').innerHTML=selected.size?`已选 ${selected.size} 条<div class="spacer"></div>`+(admin?button('batchRate','批量评级','take'):'')+button('export','导出所选')+button('clear','取消选择'):'';
}
const modal=$('modal');
function dialog(title,body,drawer=false){
 modal.className=drawer?'drawer':'';
 modal.innerHTML=`<div class="dialoghead"><h2>${title}</h2>${button('close',icon('x',20),'plain','','关闭')}</div><div class="body">${body}</div>`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function add(){
 const cat=q.cat||categories.find(c=>q.sub&&catalog.cats[c].includes(q.sub))||categories[0];
 dialog('新增素材',`<form id="add"><label>营销标题<textarea id="text" required maxlength="200" placeholder="输入一条手机靓号营销标题"></textarea></label>
 <div class="fields">${select('newCat','一级分类',categories,cat,false)}<span id="subcategory"></span></div><div id="style"></div>
 <label id="bodylabel"><span>内容导读</span><textarea id="intro" maxlength="10000"></textarea></label><label>营销切入点<textarea id="angle" maxlength="1500"></textarea></label><button class="btn primary">加入素材库</button></form>`);
 newFields();
}
function newFields(){
 const cat=$('newCat').value,story=cat==='故事营销';
 $('subcategory').innerHTML=story?'':select('newSub','二级分类',sublist(cat),q.sub,false);
 $('style').innerHTML=story?'完整故事':select('newFmt','表达形式',formatOptions().slice(0,4),q.fmt,false);
 $('bodylabel').firstChild.textContent=story?'故事正文':'素材正文（可选）';
 $('intro').required=story;
}
function saveFile(content,type,name){
 const url=URL.createObjectURL(new Blob([content],{type})); const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function exportCsv(){
 const rows=selected.size?filtered.filter(i=>selected.has(i.id)):filtered;
 if(!rows.length)return notify('没有可导出的素材');
 const quote=x=>'"'+String(x??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
 const lines=[['编号','营销标题','一级分类','二级分类','形式','评价','理由','领取人','领取时间','导读','营销切入点','素材正文','来源','节点','注意事项','开篇示范'],...rows.map(i=>[i.id,i.title,i.cat,i.sub,formats[i.fmt],gradeOf(i),i.reason,i.owner,i.time&&stamp(i.time),i.intro,i.angle,materialBody(i),i.links?.map(a=>a[1]).join(' '),i.window,i.fact||i.avoid,i.opening])];
 saveFile('\uFEFF'+lines.map(l=>l.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8','美号网-素材-'+store.today()+'.csv');
}
function write(action,ids,payload,msg){
 store.update(action,ids,payload);
 if(modal.open)modal.close();
 selected.clear();if(view==='editor'&&action==='name')chromeUI();else render();notify(msg);
}
function errorMessage(e){
 const message=e.name==='QuotaExceededError'?'浏览器存储已满，本次更改未保存':e.message;
 if(!modal.open)return notify(message);
 modal.querySelector('.error')?.remove();
 const err=document.createElement('p');err.className='error';err.textContent=message;
 (modal.querySelector('form')||modal.querySelector('.body'))?.prepend(err);err.scrollIntoView({block:'nearest'});
}
async function copyTitle(i,b){
 try{await navigator.clipboard.writeText(i.title)}
 catch{
  const node=document.createElement('textarea');node.value=i.title;(modal.open?modal:document.body).append(node);node.select();
  const ok=document.execCommand('copy');node.remove();
  if(!ok) return dialog('请手动复制','<textarea readonly>'+esc(i.title)+'</textarea>');
 }
 b.innerHTML=icon('tick',17);setTimeout(()=>{if(b.isConnected)b.innerHTML=icon('copy',17)+(b.dataset.action==='copyPrompt'?'复制提示词':modal.contains(b)?'复制标题':'')},1200);
 if(!modal.open)notify('已复制标题');
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const {action:a,arg:v}=b.dataset;
 if(a!=='menu'&&a!=='group')document.body.classList.remove('open');
 const row=()=>store.rows().find(i=>i.id===v);
 try{
 switch(a){
 case 'menu':document.body.classList.toggle(matchMedia('(max-width: 1000px)').matches?'open':'fold');break;

 case 'reset':go(view==='archive'?'archive':'library');break;
 case 'layout':cards=v==='cards';render();break;
 case 'page':page=+v;showRows();$('toolbar').scrollIntoView({block:'nearest'});break;
 case 'close':modal.close();break;
 case 'clear':selected.clear();showRows();break;
 case 'detail':detail(v);break;
 case 'copy':await copyTitle(row(),b);break;
 case 'release':write('release',[v],null,'已归还素材');break;
 case 'new':add();break;
 case 'export':exportCsv();break;
 case 'user':dialog('切换本地操作人',`<form id="rename"><label>显示名称<input required maxlength="12" id="nickname" value="${esc(store.data.name)}"></label><p>新操作将使用这个名字。切回原名可查看和归还之前领取的作品。此功能仅模拟员工切换。</p><button class="btn primary">保存</button></form>`);break;
 }
 }catch(err){errorMessage(err)}
});
document.addEventListener('input',e=>{
 if(e.target.id==='search'){q.text=e.target.value;page=1;selected.clear();showRows()}
});
document.addEventListener('change',e=>{
 const el=e.target,{id,value}=el;
 if(id==='newCat')newFields();
 if(id==='limit'){limit=+value;page=1;showRows()}
 if(id==='all'||el.matches('input[type=checkbox][data-id]')){
  for(const key of id==='all'?visible.map(i=>i.id):[el.dataset.id])el.checked?selected.add(key):selected.delete(key);
  showRows();
 }
 if(id==='rating')change({rating:value});
});
modal.addEventListener('submit',e=>{
 e.preventDefault();
 const value=id=>$(id)?.value.trim()||'';
 try{
 switch(e.target.id){
 case 'rename':if(!value('nickname'))throw Error('请输入名称');write('name',[],value('nickname'),'已切换操作人');break;
 case 'add':{
  const cat=value('newCat'),story=cat==='故事营销';
  if(!value('text')||(story&&!value('intro')))throw Error('请补齐标题和故事正文');
  write('add',[],{cat,sub:value('newSub'),fmt:value('newFmt')||'S',title:value('text'),[story?'story':'body']:value('intro'),angle:value('angle')},'已加入素材库');
  if(view==='leads')go('leads');else go('library',cat);break;
 }
 }
 }catch(err){errorMessage(err)}
});
modal.addEventListener('click',e=>{
 const r=modal.getBoundingClientRect();
 if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close();
});
