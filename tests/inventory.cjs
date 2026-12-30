const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const storage=new Map();
const ctx=vm.createContext({
 localStorage:{getItem:key=>storage.get(key),setItem:(key,data)=>storage.set(key,data)},
 location:{protocol:'file:'}
});
const run=src=>vm.runInContext(src,ctx);
for(const file of ['catalog','production','agents'])run(fs.readFileSync(__dirname+'/../dist/'+file+'.js','utf8'));
const {studio,stockImport,importTime,restoreStockNumbers}=run('({studio,stockImport,importTime,restoreStockNumbers})');
const prod=studio();
const rows=prod.db.stock;
assert.equal(rows.length,204);
assert.equal(new Set(rows.map(x=>x.id)).size,204);
assert.equal(new Set(rows.map(x=>x.tail)).size,197);
assert.equal(importTime(stockImport.importedAt),'2026-12-31 01:17:08');
assert(rows.every((x,i)=>x.sourceRow===i+3&&x.batchId===stockImport.id&&
 x.importedAt===stockImport.importedAt&&/^\d{8}$/.test(x.tail)&&
 x.status==='在库'&&x.carrier==='待核实'&&x.city&&x.plan!=null&&x.price>0));
assert.deepEqual(rows.reduce((counts,{level})=>{
 counts[level]=(counts[level]||0)+1;
 return counts;
},{}),{'8A':6,'7A':11,'6A':38,'5A':77,'4A':28,'个性号':44});
assert(rows.some(x=>x.tail==='00000000'));
assert.equal(rows.filter(x=>x.plan===0).length,4);
assert(!/\d{11}|结算价|底价|公司名下资产/.test(JSON.stringify(rows)));

// 本机完整号码与 Git 中的公开样本分开。用合成号段覆盖无本机存档的测试环境。
const byRow={};
const tails=new Map();
for(const x of rows){
 const n=tails.get(x.tail)||0;
 byRow[x.sourceRow]=String(130+n)+x.tail;
 tails.set(x.tail,n+1);
}
const numbers={id:stockImport.id,byRow};
assert.throws(()=>restoreStockNumbers(rows,{...numbers,id:'unknown'}),/批次/);
assert.throws(()=>restoreStockNumbers(rows,{...numbers,byRow:{...byRow,206:'invalid'}}),/206/);
assert(rows.every(x=>!x.phone));

// 旧版浏览器保留手工商品、会话和作品，即便与导入商品同尾号。
const legacy=JSON.parse(storage.get(prod.key));
const manual={id:'P1704000000000',tail:rows[0].tail,price:100,city:'测试',status:'已售'};
legacy.stock=[manual,{...manual,id:'unknown',status:'在售'},{...rows[0],status:'待核实'}];
legacy.sessions.push({id:'session'});
storage.set(prod.key,JSON.stringify(legacy));
const upgraded=studio();
assert.equal(upgraded.db.stock.length,206);
assert.equal(upgraded.db.stock[0].importedAt,new Date(1704000000000).toISOString());
assert.equal(importTime(upgraded.db.stock[1].importedAt),'未记录');
assert.deepEqual(Array.from(upgraded.db.stock.slice(0,3),x=>x.status),['售出','在库','在库']);
assert.equal(upgraded.db.sessions[0].id,'session');
assert.equal(upgraded.db.works.length,legacy.works.length);
upgraded.transact(d=>restoreStockNumbers(d.stock,numbers));
assert(!upgraded.db.stock[0].phone&&!upgraded.db.stock[1].phone);
assert.equal(new Set(upgraded.db.stock.slice(2).map(x=>x.phone)).size,204);
assert.equal(upgraded.db.stock[4].phone,byRow[5]);
assert.equal(upgraded.db.stock[5].phone,byRow[6]);
upgraded.transact(d=>{
 d.stock[3].phone='189'+d.stock[3].tail;
 restoreStockNumbers(d.stock,numbers);
});
assert.equal(upgraded.db.stock[3].phone,'189'+rows[1].tail);
upgraded.transact(d=>Object.assign(d.stock[2],{price:500,status:'下架'}));
const again=studio();
assert.equal(again.db.stock.length,206);
assert.equal(again.db.stock[2].price,500);
assert.equal(again.db.stock[2].phone,byRow[3]);
assert.equal(again.db.stock[2].importedAt,stockImport.importedAt);
upgraded.sync();
assert.equal(upgraded.db.stock[2].status,'下架');
// 列表只允许在库、售出；相同片段的两条商品互不影响。
ctx.prod=upgraded;
run('inventoryRows=()=>{}');
const setSaleStatus=run('setSaleStatus');
assert.deepEqual(Array.from(run('stockStatuses')),['在库','售出','下架']);
assert.throws(()=>setSaleStatus(rows[0].id,'在库'),/下架/);
assert.throws(()=>setSaleStatus(rows[1].id,'下架'),/在库或售出/);
assert.equal(rows[2].tail,rows[3].tail);
setSaleStatus(rows[2].id,'售出');
const saved=studio().db.stock;
assert.equal(saved[4].status,'售出');
assert.equal(saved[5].status,'在库');
assert.equal(saved[4].importedAt,stockImport.importedAt);
setSaleStatus(rows[2].id,'在库');
assert.equal(studio().db.stock[4].status,'在库');
console.log('PASS — full inventory numbers, migration, status switches and preserved import times');
