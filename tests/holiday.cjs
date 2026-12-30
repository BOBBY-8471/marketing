// Run against ephemeral storage with a fixed clock, independent of the host timezone.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const storage=new Map(),hook={addEventListener(){}};
let now;
function at(t){now=Date.parse(t+'+08:00')}
class TestDate extends Date{
 constructor(...args){super(...(args.length?args:[now]))}
 static now(){return now}
}
function open(){
 const context=vm.createContext({Date:TestDate,location:{protocol:'file:'},document:hook,modal:hook,navNames:{},symbols:{},
  localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
 const code=s=>vm.runInContext(s,context);
 for(const f of ['catalog','store','production','a01-data','agents','demand','fourth'])
  code(fs.readFileSync(__dirname+'/../dist/'+f+'.js','utf8'));
 return code('const store=WorkspaceStore,prod=studio(),nameOf=()=>"测试";({store,prod,calendar:holidayCalendar,scheduledRuns,eventsFor})');
}
at('2026-12-24T23:59:59.999');
const a=open(),stale=open(),c=a.calendar;
for(let year=2023;year<=2041;year++){
 const events=c.year(year);
 assert.equal(events.length,29);
 assert.equal(new Set(events.map(h=>h.code)).size,29);
 for(const h of events){
  const on=day=>c.active(day).some(e=>e.key===h.key);
  assert.equal(c.distance(h.start,h.day),7);
  assert(!on(c.shift(h.start,-1)));
  assert(on(h.start)&&on(h.day));
  assert(!on(c.shift(h.day,1)));
 }
}
const match=(sub,y=2027)=>c.year(y).find(h=>h.sub===sub);
assert.equal(match('元旦').start,'2026-12-25');
assert.equal(match('除夕').day,'2027-02-05');
assert.equal(match('二月二龙抬头').day,'2027-03-09');
assert.equal(match('母亲节').day,'2027-05-09');
assert.equal(match('父亲节').day,'2027-06-20');
assert.equal(match('感恩节').day,'2027-11-25');
assert.equal(match('小满').day,'2027-05-21');
assert.equal(match('小满',2028).day,'2028-05-20');
assert.equal(match('520').day,'2027-05-20');
assert(!match('春节',2042));
assert.equal(c.active('2027-08-08').map(h=>h.sub).sort().join(','),'8月8日,七夕节');
assert.equal(c.create(),2); // Christmas Eve and Christmas
assert.equal(stale.calendar.create(),0);
assert(!a.prod.db.sessions.some(s=>s.sub==='元旦'));
a.store.update('add',[],{cat:'节日营销',sub:'元旦',title:'新增稿',angle:'不应充当节日定义'});
at('2026-12-25T00:00:00');
assert.equal(c.create(),1);
const session=a.prod.db.sessions[0];
assert.equal(session.agent,'A06');
assert.equal(session.sub,'元旦');
assert.equal(session.count,3);
assert.equal(session.format,'ABCD');
assert.equal(session.planDay,'2026-12-25');
assert.equal(session.status,'待生成');
assert.match(session.prompt,/2027-01-01 24:00/);
assert(!session.prompt.includes('不应充当节日定义'));
assert(session.context.节日资料.审核提醒);
assert.equal(a.eventsFor('2026-12-25','00:00')[0].sid,session.id);
assert.equal(a.scheduledRuns(a.prod.db.sessions).length,3);
at('2027-01-01T23:59:59.999');
assert.equal(open().calendar.create(),0);
assert.equal(c.active(a.store.today()).length,1);
at('2027-01-02T00:00:00');
assert.equal(c.active(a.store.today()).length,0);
assert.equal(c.create(),0);
assert.equal(a.prod.db.sessions.length,3);
at('2027-05-16T12:00:00');
assert.equal(c.create(),4);
assert.equal(c.create(),0);
at('2027-08-08T23:30:00');
assert.equal(c.create(),2);
at('2027-12-31T11:00:00');
assert.equal(c.create(),1);
assert.equal(a.prod.db.sessions.filter(s=>s.sub==='元旦').length,2);
assert.equal(a.prod.db.sessions.length,10);
assert.equal(new Set(a.prod.db.sessions.map(s=>s.id)).size,10);
console.log('PASS B01 · 551 windows, cross-year start, late opening, overlapping dates and once-only A06 tasks');
