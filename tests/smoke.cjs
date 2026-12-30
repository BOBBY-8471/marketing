const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const values = new Map();
function open(){
  const ctx=vm.createContext({localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}});
  for(const f of ['catalog','store'])vm.runInContext(fs.readFileSync(__dirname+'/../dist/'+f+'.js','utf8'),ctx);
  return vm.runInContext('WorkspaceStore',ctx);
}
const s=open(),items=s.rows(),first=items[0].id,second=items[1].id;
const find=(q)=>s.filter(s.rows(),{text:'',...q});
assert.equal(items.length,738);
assert.equal(new Set(items.map(i=>i.id)).size,items.length);
assert.equal(new Set(items.map(i=>i.title)).size,items.length);
const topic='话题营销';
const topicNames=['同价取舍','追加预算','号码升级','社交印象','跨品类消费','旧号去留','归属地偏好'];
assert.equal(find({cat:topic}).length,84);
assert.equal(find({cat:topic,rating:'未评价'}).length,84);
for(const [index,sub] of topicNames.entries()){
  for(const fmt of 'ABCD'){
    const rows=find({cat:topic,sub,fmt});
    assert.equal(rows.length,3);
    rows.forEach((row,n)=>assert.equal(row.id,`H0${index+1}-${fmt}${n+1}`));
  }
}
assert.equal(find({cat:'需求营销',sub:'商务经营',fmt:'B'}).length,3);
assert.equal(find({cat:'需求营销'}).filter(r=>r.intro&&r.angle).length,9);
assert.equal(find({fmt:'S'}).filter(r=>r.story&&r.links.length&&r.fact).length,6);
assert.equal(find({cat:'数字文化'}).length,108);
assert.equal(find({cat:'节日营销'}).length+find({cat:'年度节点'}).length,432);
assert.equal(find({rating:'优质'}).length,0);
assert.equal(s.today('2026-12-30T16:00:01Z'),'2026-12-31');
s.update('rate',[first],{rating:'优质',reason:'经营场景鲜明'});
s.update('claim',[first]);
assert.equal(open().rows()[0].rating,'优质');
assert.equal(find({status:'今日领取'}).length,1);
assert.throws(()=>s.update('claim',[second,first]));
assert.equal(find({status:'已领取'}).length,1);
s.update('name',[],'乙');
assert.equal(find({status:'我的领取'}).length,0);
assert.throws(()=>s.update('release',[first]));
s.update('name',[],'运营员');
s.update('release',[first]);
s.update('rate',[first],{rating:'退回',reason:'场景重复'});
assert.throws(()=>s.update('claim',[first]));
assert.equal(find({status:'待领取'}).length,items.length-1);
assert.throws(()=>s.update('add',[],{title:items[1].title}));
s.update('add',[],{title:'样例手机号码标题',cat:'话题营销',sub:'同价取舍',fmt:'A'});
assert.equal(open().rows().length,items.length+1);
console.log('PASS — catalog, filters, feedback, claims, local persistence');
