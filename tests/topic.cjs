const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8');
const config=JSON.parse(read('workspace/agents/A02/config.json'));
const memory=new Map();
let panel;
const ctx=vm.createContext({
 localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},
 location:{protocol:'file:'},esc:String,dialog:(title,html)=>{panel={title,html}},button:(a,t)=>t
});
const code=src=>vm.runInContext(src,ctx);
for(const f of ['catalog','store','production','a01-data','agents','demand'])code(read('dist/'+f+'.js'));
code('const prod=studio(),store=WorkspaceStore,nameOf=()=>"测试"');
const {store,prod,titleWorkspaces,titleRound,demandCases,demandSnapshot,exampleTitles,agentAction,a01Release}=
 code('({store,prod,titleWorkspaces,titleRound,demandCases,demandSnapshot,exampleTitles,agentAction,a01Release})');
const topic=titleWorkspaces.A02;
assert.deepEqual(Object.fromEntries(topic.book.map(x=>[x.code,x.name])),config.categories);
assert.equal(JSON.stringify(a01Release.examples),JSON.stringify(config.examples));
const rows=store.rows();
const original=titleRound(topic,rows);
assert.equal(original.length,28);
assert.equal(new Set(original.map(x=>x.id)).size,28);
assert.equal(new Set(original.map(x=>x.context.话题编号+x.format)).size,28);
for(const item of original){
 assert.equal(item.agent,'A02');
 assert.equal(item.context.业务版本,'A02.3');
 assert.equal(item.sub,config.categories[item.context.话题编号]);
 assert.equal(item.count,1);
 assert.equal(item.context.优质样本.length,0);
 assert.deepEqual(Object.keys(item.context).sort(),['业务版本','话题编号','分类','优质样本'].sort());
 const snap=demandSnapshot(item);
 assert.match(snap.task,/话题分类/);
 assert(!snap.prompt.includes('需求分类'));
 assert.equal(snap.mission,read('workspace/agents/A02/AGENTS.md').replaceAll('\r\n','\n'));
 assert.equal(snap.skill,read('workspace/agents/A02/skills/topic-marketing/SKILL.md').replaceAll('\r\n','\n'));
}
assert.throws(()=>titleRound(topic,rows,'商务经营'));
assert.throws(()=>titleRound(titleWorkspaces.A01,rows,'同价取舍'));
assert.throws(()=>titleRound(topic,rows,'购买目的'));
assert.throws(()=>titleRound(topic,rows,'*','AB'));
for(const [id,rating] of [['H01-B1','SS'],['H01-B2','S'],['H01-B3','差'],['H02-B3','SS'],['H01-A2','优质'],['X01-B1','SS']])
 store.update('rate',[id],{rating,reason:'审核意见不要进入会话'});
const run=()=>titleRound(topic,store.rows(),'同价取舍','B')[0];
const selected=run(),cases=exampleTitles(selected);
const title=id=>rows.find(r=>r.id===id).title;
assert.equal(cases.SS.join(),title('H01-B1'));
assert.equal(cases.S.join(),title('H01-B2'));
assert.equal(JSON.stringify(selected).includes('审核意见'),false);
assert.equal(titleRound(topic,store.rows(),'同价取舍','A')[0].context.优质样本[0].rating,'S');
const before=JSON.stringify(prod.db);
agentAction('demandOpen','H01');
assert.match(panel.title,/A02/);
assert.equal((panel.html.match(/<details>/g)||[]).length,4);
assert(panel.html.includes(title('H01-B1')));
for(const id of ['H01-B3','H02-B3','H01-D1','X01-B1'])assert(!panel.html.includes(title(id)));
assert.equal(JSON.stringify(prod.db),before);
store.update('rate',['H01-B1'],{rating:'A'});
assert.equal(run().context.优质样本.length,1);
assert.equal(selected.context.优质样本.length,2);
const pool=Array.from({length:60},(_,i)=>({id:'T'+i,title:'自选手机号'+i,cat:topic.cat,sub:'同价取舍',fmt:'A',rating:i<30?'SS':'S'}));
pool.unshift({...pool[0],title:'句式，不一致'},{...pool[0],cat:'需求营销',title:'跨岗位'},
 {...pool[0],title:'自选手机号 30！'});
const sample=demandCases('H01',pool,'A',()=>0);
assert.equal(sample.length,40);
assert.equal(sample.filter(x=>x.rating==='SS').length,20);
assert.equal(new Set(sample.map(x=>x.title.replace(/\s|！/g,''))).size,40);
assert(sample.every(x=>x.title.startsWith('自选手机号')));
assert.notEqual(sample[0].title,demandCases('H01',pool,'A',()=>.9)[0].title);
assert.equal(demandCases('H01',pool.filter(x=>x.rating==='S'),'A').length,20);

const {demandCreate,getBatch,demandBatchPayload}=code('({demandCreate,getBatch,demandBatchPayload})');
function batch(agent,sub,fmt){
 let first;
 prod.transact((db,t)=>{first=demandCreate(db,t,{agent,sub,fmt})});
 return getBatch(first.batchId);
}
const other=batch('A01','商务经营','B'),all=batch('A02','*','ABCD');
assert.equal(all.count,28);
assert.equal(batch('A02','同价取舍','ABCD').count,4);
assert.equal(batch('A02','同价取舍','D').count,1);
const payload=demandBatchPayload(all);
assert.deepEqual({...payload.versions},config.confirmed);
assert.equal(payload.jobs.length,28);
assert.equal(new Set(payload.jobs.map(j=>j.code+j.fmt)).size,28);
assert(payload.jobs.every(j=>config.categories[j.code]&&j.count===1&&j.round===1));
assert.deepEqual([...payload.groups.H01B],[title('H01-B2')]);
assert(!('X01B' in payload.groups));
assert.match(demandSnapshot(all.items[0]).mission,/话题营销研究员/);
assert.match(demandSnapshot(other.items[0]).mission,/需求营销研究员/);
assert.throws(()=>demandBatchPayload({...all,items:[...all.items,...other.items]}),/批次与运行岗位不符/);
store.update('rate',['H01-B2'],{rating:'A'});
assert.throws(()=>demandBatchPayload(all),/案例已变更/);
assert.equal(demandBatchPayload(other).jobs[0].code,'X01');
console.log('PASS · A02 7 × ABCD, 28/4/1 batches, isolated versions and frozen examples');

