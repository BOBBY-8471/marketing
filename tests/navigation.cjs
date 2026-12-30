const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const hook={addEventListener(){}};
const cx=vm.createContext({
 document:hook,modal:hook,strokes:{},studio:()=>({}),brand:'',
 button:(a,text)=>'<button>'+text+'</button>',icon:()=>'',location:{protocol:'file:'}
});
const run=src=>vm.runInContext(src,cx);
for(const name of ['studio','third','fourth'])run(fs.readFileSync(__dirname+'/../dist/'+name+'.js','utf8'));
const menu=admin=>run('admin='+admin+';sidebar(k=>"<button>"+navNames[k]+"</button>")');
const html=menu(true);
assert.deepEqual([...html.matchAll(/<p>(.*?)<\/p>/g)].map(m=>m[1]),['工作台','内容生产','内容资源','企业管理']);
assert.deepEqual([...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map(m=>m[1].split('<')[0]),[
 '管理总览','任务排期','Agent 会话记录','今日新增素材','图文发布','视频发布',
 '营销素材','商品库','图文中心','视频中心','优质素材','风格中心','企业知识','Agent 管理','领取记录']);
assert.equal((html.match(/aria-expanded/g)||[]).length,3);
assert.doesNotMatch(html+menu(false),/使用帮助|数据管理|Agent 中心|运营管理|作品管理/);
const {shelfVisible,scheduledRuns}=run('({shelfVisible,scheduledRuns})');
for(const state of ['草稿','已撤回','待领取']){
 const work={type:'图文',state};
 assert(shelfVisible(work,'imageShelf',true));
 assert.equal(shelfVisible(work,'imageShelf',false),state==='待领取');
 assert(!shelfVisible(work,'videoShelf',true));
}
const records=scheduledRuns([{time:'2026-12-29',planId:'a'},{time:'2026-12-30'},{time:'2026-12-31',planId:'b'}]);
assert.deepEqual(records.map(x=>x.planId),['b','a']);
console.log('PASS — navigation order, retired entries, shelf permissions and schedule history');
