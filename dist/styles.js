'use strict';
const styleSeeds=[
 ['商务静物','商务经营','以手机和压纹名片为主体，深色胡桃木桌面、黄铜笔、柔和窗光，主体置于右下方，左上大面积暗色留白。真实商业摄影，避免文字、号码和品牌标志。',['#142034','#84684a','#f0c688']],
 ['节庆来电','节日营销','朱红漆面上的一部手机，背景有虚化的暖金灯笼和窗花影子，右侧构图，顶部与左侧留白。画面干净，不生成可读文字。',['#8a1123','#ef6534','#ffda83']],
 ['数字雕塑','数字文化','纸白背景，层叠的半透明亚克力圆环与手机组成静物，浅紫和淡蓝折射光，前景清晰，柔和自然阴影，顶部留出标题区，不出现文字。',['#ccd8ff','#8082ee','#fcf5ff']],
 ['日常礼赠','礼赠需求','浅米色棉麻桌布，细丝带、礼品盒与手机放在窗边，构图简洁，暖调自然光，画面右下角聚焦，左侧留出贴字位置，不出现商标。',['#fee6d3','#d18580','#fff7d9']]
].map(([name,usage,prompt,colors],i)=>({id:'G'+i,kind:'gen',name,usage,prompt,colors}));
const lettering=[
 ['黑金商务','#111a27','#ffd99b','#fff7eb','left','lines'],
 ['朱红贺岁','#b61e2e','#ffdc88','#fff4de','center','sun'],
 ['极简留白','#f4f2ee','#172036','#5a657f','left','frame'],
 ['靛蓝几何','#2735a4','#d6fc8d','#ffffff','left','blocks'],
 ['薄荷画报','#cff0da','#004e44','#165c52','center','frame'],
 ['桃色信笺','#fce5e6','#ad204a','#772544','center','lines']
].map(([name,bg,ink,sub,align,pattern],i)=>({id:'T'+i,kind:'text',name,bg,ink,sub,align,pattern,size:100}));
function presets(kind){
 const customs=prod.db.designs||[];
 const defaults=kind==='text'?lettering:styleSeeds;
 return [...customs.filter(x=>x.kind===kind&&!defaults.some(t=>t.id===x.id)),...defaults.map(d=>customs.find(x=>x.id===d.id)||d)];
}
const findStyle=id=>presets(id?.startsWith('T')?'text':'gen').find(x=>x.id===id);
const artExample=(layout,big='8888',line='藏在手机号里的好彩头')=>({layout,big,line});
function paintPoster(w,canvas=document.createElement('canvas')){
 const t=w.layout,c=canvas.getContext('2d');
 canvas.width=1500;canvas.height=825;
 c.save();c.scale(2.5,2.5);c.fillStyle=t.bg;c.fillRect(0,0,600,330);
 c.strokeStyle=t.ink;c.fillStyle=t.ink;c.globalAlpha=.35;
 if(t.pattern==='lines'){
  for(let k=0;k<28;k++){c.beginPath();c.ellipse(532,182,90+k*4,210,k*.055,0,Math.PI*2);c.stroke()}
 }else if(t.pattern==='sun'){
  for(let k=0;k<2;k++)for(let i=0;i<26;i++){c.beginPath();c.arc(k?578:22,k?310:20,20+i*6,0,Math.PI*2);c.stroke()}
 }else if(t.pattern==='frame'){
  c.strokeRect(18,18,564,294);c.fillRect(436,44,116,3);c.fillRect(436,51,116,1);
 }else if(t.pattern==='blocks'){
  c.translate(515,166);c.rotate(.65);for(let k=0;k<9;k++){c.strokeRect(-75+k*9,-75+k*9,150,150)}
 }
 c.restore();c.save();c.scale(2.5,2.5);c.textAlign=t.align;
 const x=t.align==='left'?44:300;
 function label(str,size,y,color,weight,width){
  let px=size;const f=()=>weight+' '+px+'px Arial,"Microsoft YaHei","PingFang SC",sans-serif';
  c.font=f();while(c.measureText(str).width>width&&px>12){px-=1;c.font=f()}
  c.fillStyle=color;c.fillText(str,x,y,width);
 }
 label('美号网   /   MEIHAO',15,56,t.sub,600,455);
 label(w.big,Math.min(118,t.size),182,t.ink,800,t.align==='left'?438:490);
 label(w.line,32,242,t.sub,650,480);
 c.fillStyle=t.ink;c.fillRect(t.align==='left'?44:272,275,56,4);
 c.restore();return canvas;
}
function canvasMarkup(w){
 return '<img class="print" alt="'+esc(w.line)+'" src="'+paintPoster(w).toDataURL('image/png')+'">';
}
function downloadCover(w){
 if(!w.layout)return saveFile(cover(w),'image/svg+xml','封面-'+w.id+'.svg');
 paintPoster(w).toBlob(blob=>{if(blob)saveFile(blob,'image/png','贴字封面-'+w.id+'.png')},'image/png');
}
function stylePage(){
 const isText=view==='textStyles',kind=isText?'text':'gen';
 const name=navNames[view];
 const editor=admin?button('styleNew',icon('plus')+'新增风格','btn primary',kind):'';
 $('stage').innerHTML=subhead(name,editor,isText?'使用 Canvas 直接排版，预览并导出 PNG，无需调用生图模型。':'管理画面提示词，创作时可带入并复制。色板展示配色方向，未连接生图模型。')+
 '<div class="style-grid">'+presets(kind).map(t=>{
  const sample=isText?canvasMarkup(artExample(t)):('<div class="swatches">'+t.colors.map(cl=>'<span style="background:'+cl+'">'+cl.toUpperCase()+'</span>').join('')+'</div>');
  return '<article class="panel preset">'+button('styleTry',sample,'tryArt',t.id,'试用'+t.name)+'<div class="section"><div class="line"><h3>'+esc(t.name)+'</h3><span class="spacer"></span>'+(admin?button('styleEdit',icon('pen',16)+'编辑','link',t.id):'')+'</div><p>'+esc(isText?(t.align==='left'?'左对齐':'居中')+' · 主字 '+t.size+' px · 1500 × 825':t.usage)+'</p><div class="line">'+button('styleTry',isText?'试贴文字':'查看提示词','take',t.id)+button('styleUse','用于创作','link',t.id)+'</div></div></article>';
 }).join('')+'</div>';
}
const textFields=(b='8888',l='藏在手机号里的好彩头')=>'<div class="fields">'+field('封面主字','demoBig',b,8)+field('封面副题','demoLine',l,12)+'</div>';
function livePoster(){
 const t=$('designForm')?readDesign():findStyle($('styleTest')?.dataset.style);
 if(!t||t.kind!=='text')return;
 paintPoster(artExample(t,val('demoBig'),val('demoLine')),$('livePoster'));
}
function readDesign(){
 const f=$('designForm'),id=f.dataset.style,kind=f.dataset.kind,name=val('designName');
 if(kind==='gen')return {id,kind,name,prompt:val('genPrompt'),usage:val('usage'),colors:[val('a1'),val('a2'),val('a3')]};
 return {id,kind,name,bg:val('a1'),ink:val('a2'),sub:val('a3'),align:val('align'),size:+val('fontSize'),pattern:val('pattern')};
}
function editStyle(kind,id){
 const t=findStyle(id)||{...(kind==='text'?lettering[0]:styleSeeds[0]),id:(kind==='text'?'T':'G')+Date.now(),name:'',prompt:'',usage:''};
 const isText=t.kind==='text',cl=isText?[t.bg,t.ink,t.sub]:t.colors;
 const opts='<div class="line colorRow">'+(isText?['背景','主字','副题']:['主色','辅色','点缀色']).map((name,i)=>'<label>'+name+'<input type="color" id="a'+(i+1)+'" value="'+cl[i]+'"></label>').join('')+'</div>';
 dialog((id?'编辑':'新增')+(isText?'贴字':'生图')+'风格','<form id="designForm" data-style="'+t.id+'" data-kind="'+t.kind+'">'+field('风格名称','designName',t.name,24)+opts+(isText?
 '<div class="fields">'+select('align','对齐',[['left','左对齐'],['center','居中']],t.align,false)+select('pattern','背景装饰',[['lines','流线'],['sun','圆环'],['frame','描边'],['blocks','几何'],['plain','纯色']],t.pattern,false)+'</div><label>主字字号<input type="range" min="42" max="118" id="fontSize" value="'+t.size+'"></label>'+textFields()+'<canvas id="livePoster"></canvas>':
 field('适用场景','usage',t.usage,60)+area('画面提示词','genPrompt',t.prompt,2000))+'<button class="btn primary">保存风格</button></form>',true);
 if(isText)livePoster();
}
function tryStyle(id){
 const t=findStyle(id);
 if(t.kind==='gen'){
  dialog(t.name,'<p>'+esc(t.prompt)+'</p><div class="buttons">'+button('briefCopy','复制提示词','btn',id)+button('styleUse','用于创作','btn primary',id)+'</div>');return;
 }
 dialog('试贴文字 · '+t.name,'<div id="styleTest" data-style="'+id+'">'+textFields()+'<canvas id="livePoster"></canvas><div class="buttons">'+button('png',icon('download')+'导出 PNG','btn primary',id)+button('styleUse','用于创作','btn',id)+'</div></div>');
 livePoster();
}
let activePreset=null,originalLayout=null,originalBrief=null;
function draftStyles(seed,i){
 originalLayout=seed?.layout;originalBrief=seed?.brief;
 const l=activePreset?.kind==='text'?activePreset:originalLayout;
 const b=activePreset?.kind==='gen'?activePreset:originalBrief;
 const lkey=l===originalLayout&&l?'original':l?.id||'';
 const bkey=b===originalBrief&&b?'original':b?.id||'';
 const options=kind=>presets(kind).map(t=>[t.id,t.name]);
 return '<div class="styleControls"><label>贴字风格'+select('layoutChoice','内置插画封面',[...(originalLayout?[['original',originalLayout.name+' · 已保存']]:[]),...options('text')],lkey)+'</label><label id="themeBox">插画配色'+select('theme','封面风格',palettes.map((p,k)=>[k,p[4]]),seed?.theme??0,false)+'</label><label>生图风格'+select('briefChoice','不附加生图提示词',[...(originalBrief?[['original',originalBrief.name+' · 已保存']]:[]),...options('gen')],bkey)+'</label></div><div id="briefPreview"></div>';
}
function chosenLayout(){return val('layoutChoice')==='original'?originalLayout:findStyle(val('layoutChoice'))||null}
function chosenBrief(){return val('briefChoice')==='original'?originalBrief:findStyle(val('briefChoice'))||null}
function renderDraftProof(){
 const layout=chosenLayout(),brief=chosenBrief();
 $('themeBox').hidden=!!layout;
 $('proof').innerHTML=cover({id:'proof',big:val('big')||'美号网',line:val('line')||'手机靓号',theme:+val('theme'),layout});
 $('briefPreview').innerHTML=brief?'<details><summary>查看生图提示词</summary><p>'+esc(brief.prompt)+'</p>'+button('briefCopy','复制提示词','btn','current')+'</details>':'';
}
document.addEventListener('input',()=>{if($('livePoster'))livePoster()});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const {action:a,arg:v}=b.dataset;
 try{
 switch(a){
 case 'styleEdit':if(admin)editStyle(findStyle(v).kind,v);break;
 case 'styleNew':if(admin)editStyle(v);break;
 case 'styleTry':tryStyle(v);break;
 case 'styleUse':{
  const style=findStyle(v),big=val('demoBig'),line=val('demoLine');
  go('imageNew');activePreset=style;
  const chip=document.createElement('div');chip.className='hint brandhint';chip.textContent='已选'+(style.kind==='text'?'贴字':'生图')+'风格 · '+style.name+'，请选择标题';
  $('picks').before(chip);if(big&&line)activePreset={...style,trial:{big,line}};picks();
  break;
 }
 case 'png':if(!val('demoBig')||!val('demoLine'))throw Error('请填写主字和副题');downloadCover({id:v,...artExample(findStyle(v),val('demoBig'),val('demoLine'))});break;
 case 'briefCopy':{
  const p=v==='current'?chosenBrief():findStyle(v);
  try{await navigator.clipboard.writeText(p.prompt);b.textContent='已复制'}catch{const range=document.createRange();range.selectNodeContents(b.closest('details,.body').querySelector('p'));getSelection().removeAllRanges();getSelection().addRange(range);b.textContent='已选中，请手动复制'}break;
 }
 }
 }catch(err){errorMessage(err)}
});
modal.addEventListener('submit',e=>{
 if(!admin||e.target.id!=='designForm')return;
 e.preventDefault();
 try{
 const t=readDesign();if(!t.name||(t.kind==='gen'&&(!t.usage||!t.prompt)))throw Error('请补齐风格信息');
 prod.transact(d=>{d.designs=[t,...(d.designs||[]).filter(x=>x.id!==t.id)]});
 modal.close();render();notify('已保存风格');
 }catch(err){errorMessage(err)}
});
