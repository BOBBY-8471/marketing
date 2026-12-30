const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({document:{addEventListener(){}},modal:{addEventListener(){}},strokes:{},navNames:{},symbols:{}});
for(const f of ['catalog','third','styles'])vm.runInContext(fs.readFileSync(__dirname+'/../dist/'+f+'.js','utf8'),ctx);
let {catalog,catIcons,lettering,styleSeeds,recentData}=vm.runInContext('({catalog,catIcons,lettering,styleSeeds,recentData})',ctx);
assert.equal(catIcons.length,8);
assert.equal(Object.keys(catalog.cats).length,8);
assert.equal(catalog.cats['需求营销'].length,9);
assert.equal(catalog.cats['故事营销'].filter(Boolean).length,0);
assert.equal(catalog.items.filter(i=>i.sub==='商务经营'&&i.fmt==='B').length,3);
assert.equal(lettering.length,6);
assert.equal(styleSeeds.length,4);
let db={works:[{id:'a',type:'图文',creator:'甲'},{id:'b',type:'图文',creator:'乙'},{id:'c',type:'图文',demo:true},{id:'d',type:'视频脚本',creator:'甲'}],
 log:[{action:'保存草稿',time:'2026-12-30',id:'b'},{action:'加入公共库',time:'2026-12-29',id:'a'}]};
assert.equal(recentData(db,'图文','甲',false).length,1);
assert.equal(recentData(db,'图文','甲',true)[0].id,'b');
assert.equal(recentData(db,'视频脚本','甲',false)[0].id,'d');
console.log('PASS — categories, templates, creator visibility and recent ordering');
