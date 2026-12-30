const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=file=>fs.readFileSync(__dirname+'/../'+file,'utf8');
const config=JSON.parse(read('workspace/agents/A03/config.json'));
const memory=new Map();
let panel;
const ctx=vm.createContext({
 localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},
 location:{protocol:'file:'},esc:String,dialog:(title,html)=>{panel={title,html}},button:(a,t)=>t
});
const code=src=>vm.runInContext(src,ctx);
for(const f of ['catalog','store','production','a01-data','agents','demand'])code(read('dist/'+f+'.js'));
code('const prod=studio(),store=WorkspaceStore,nameOf=()=>"测试"');
const {store,prod,titleWorkspaces,titleRound,demandSnapshot,agentAction,agent,makeSession,validateOutput}=
 code('({store,prod,titleWorkspaces,titleRound,demandSnapshot,agentAction,agent,makeSession,validateOutput})');
const culture=titleWorkspaces.A03, dialect=config.categories['J02.02'];
assert.deepEqual(Object.fromEntries(culture.book.map(x=>[x.code,x.name])),config.categories);
const rows=store.rows().filter(r=>r.cat===culture.cat);
assert.equal(rows.length,108);
const round=titleRound(culture,rows);
assert.equal(round.length,36);
assert.equal(new Set(round.map(x=>x.id)).size,36);
assert.equal(new Set(round.map(x=>x.context.数字文化编号+x.format)).size,36);
for(const s of round){
 const id=s.context.数字文化编号;
 assert.equal(s.agent,'A03');
 assert.equal(s.count,1);
 assert.equal(s.status,'仅预览');
 assert.equal(s.guide,config.requirements[id]||'');
 assert.equal(s.context.优质样本.length,0);
 assert.equal(rows.filter(r=>r.sub===s.sub&&r.fmt===s.format&&r.id.startsWith(id+'-')).length,3);
 assert.throws(()=>demandSnapshot(s),/已确认/);
}
const old='方言与跨语言联想';
const ids=rows.filter(i=>i.sub===dialect).map(i=>i.id);
store.update('rate',ids,{rating:'SS'});
const samples=titleRound(culture,store.rows(),dialect);
assert.equal(samples.length,4);
const picks=samples.flatMap(s=>s.context.优质样本.map(x=>x.id));
assert.equal(picks.join(','),'J02.02-A1,J02.02-B1,J02.02-C2');
const before=JSON.stringify(prod.db);
agentAction('demandOpen','J02.02');
assert.match(panel.title,/A03/);
assert.equal((panel.html.match(/<details>/g)||[]).length,4);
assert.match(panel.html,/中国境内/);
assert.doesNotMatch(panel.html,/日语|泰语|英语|日本客户/);
assert.equal(JSON.stringify(prod.db),before);
const legacy=makeSession(agent('A03'),old,1,'A','');
assert.equal(legacy.sub,dialect);
assert.equal(legacy.context.历史标题.length,3);
assert.equal(legacy.context.优质样本.length,3);
assert.doesNotMatch(legacy.prompt,/日语|泰语|英语|日本客户/);
const check=(title,session=legacy,intro='核对当地的读法')=>validateOutput(session,JSON.stringify([{title,fmt:'A',intro,angle:'选号'}]));
for(const title of ['广州人用粤语念手机尾号28听着有好意头','潮汕话里哪组手机尾号念得最顺','泉州人报手机尾号时爱用闽南语','手机尾号66用武汉话报起来真顺口'])
 assert.equal(check(title).length,1);
for(const lang of ['日语','韩文','泰语','英语','法语','にほん','한국어','ไทย','大阪话'])
 assert.throws(()=>check('在广州用粤语和'+lang+'念手机尾号28'),/境内/);
assert.throws(()=>check('广州人用粤语念手机尾号28听着有好意头',legacy,'与日文比较'),/境内/);
assert.throws(()=>check('我就喜欢用家乡话念手机尾号88'),/地域/);
assert.throws(()=>check('用方言念手机尾号88真好听'),/地域/);
assert.throws(()=>check('手机尾号用你老家的话念念看'),/地域/);
assert.equal(check('手机尾号2470藏着一支镜头',makeSession(agent('A03'),'兴趣与经典符号',1,'A','')).length,1);
store.update('add',[],{title:'潮州话读手机尾号66',cat:'数字文化',sub:old,fmt:'A'});
assert.equal(store.rows()[0].sub,dialect);
console.log('PASS A03 · 9 × 4 independent previews, domestic dialect scope and historical sample retention');
