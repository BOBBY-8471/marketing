// The original title library is read only. These deliverables have separate lifecycles.
const samples=[
 ['J02.01-A2','图文','520','最短的情书','一条短信写了又删，最后只剩下三个数字。\n\n520 是一句说出口有点害羞的话。放在手机号的末尾，它也可以是一件很日常的小事。订花时要报，取件时要念，偶尔让对方帮你留电话，也会听见那句熟悉的谐音。\n\n如果要给两个人挑一对手机尾号，你会选同样的 520，还是一个 520、一个 1314？'],
 ['X02-D3','视频脚本','9999','九哥的名片','00–05 秒｜镜头推近一张空白名片，手写下“九哥”。\n口播：大家叫了你十年九哥，有没有想过，让手机号也叫这个名字？\n\n05–16 秒｜名片上依次露出 09、99、9999 三种尾号，其他数字打码。\n口播：有人喜欢一个 9，自己知道就好。有人喜欢四个 9，报完号码，对方立刻能把称呼和人对上。\n\n16–25 秒｜镜头回到名片，画面只留称呼与尾号。\n口播：换成你的外号，最适合哪段数字？'],
 ['J02.05-A1','图文','42.195','跑进手机号的马拉松','跑过全马的人看到 42195，可能会下意识给它点上一个小数点。\n\n42.195 公里，从起跑线到终点拱门。完赛奖牌放在家里，号码簿里的这五位数字却能天天见到。有人用第一次完赛的日期留念，也有人只想记住那段咬牙跑完的距离。\n\n你的手机尾号里，会藏一段只有跑友才懂的经历吗？'],
 ['R02-B01.02.01-C3','视频脚本','0101','新年换新号','00–06 秒｜手机收到一条陌生号码发来的新年问候。\n口播：新年换了手机号，第一条消息只写新年快乐，老客户猜得出你是谁吗？\n\n06–18 秒｜打出称呼和上次合作的小细节。\n口播：先报名字，再说一件你们都记得的事。比如，陈姐，我是去年给您做门头的小林，这是我新的工作手机号。\n\n18–30 秒｜旧微信对话中发送新名片。\n口播：用平常联系的渠道再发一次名片，让对方确认后再保存。'],
 ['J02.07-A1','视频脚本','12344321','原路返回','00–04 秒｜纸上画四级台阶，写下 1234。\n口播：猜猜后面四位是什么？\n\n04–14 秒｜沿中线翻开纸张，露出 4321。\n口播：它顺着数到了四，又沿着原路走了回来。中间两个四，像两扇对开的门。\n\n14–20 秒｜从左右两边同时亮起数字。\n口播：你喜欢这种对称，还是一路往上数？'],
 ['X01-B1','图文','10万份','包装上的手机号','包装盒马上付印，最后一个还没敲定的地方，竟然是联系电话。\n\n客户收下一盒茶，喝完想补货，拿起盒子就能找到茶庄。朋友收到礼物想订同款，盒子上的号码也跟着去了另一座城。\n\n如果准备把同一个手机号印在十万个包装盒上，你会先看好不好记，还是先确认三年以后依然有人接？'],
 ['J02.05-A3','视频脚本','147','球迷的满分暗号','00–05 秒｜台球桌上三颗球依次滚入镜头，画面浮出 147。\n口播：有个手机尾号，球迷一眼就能认出来。\n\n05–18 秒｜用简笔动画展示红球与黑球的组合，再出现六颗彩球。\n口播：常规情况下，十五次红球配黑球拿到一百二十分，再依次清掉彩球得到二十七分，合起来就是一四七。\n\n18–24 秒｜号码末三位定格。\n口播：你会把喜欢的运动藏进手机号吗？'],
 ['J02.09-A1','图文','0229','四年一遇的生日','打开日历，有些年份二月的最后一天是 28 号，有些年份会多出一格。\n\n对 2 月 29 日出生的人来说，这一格是自己的生日。把 0229 留在手机号里，就算这一年的日历翻不到那一页，报号码时也能念到它。\n\n如果用四位数字纪念一天，你会选择哪一天？']
];
const starterDocs=[
 ['品牌定位与客户画像','企业介绍','美号网聚焦中高端手机靓号，主要服务企业经营者、创业者、已有靓号的升级用户、资深爱好者和礼赠客户。\n优先写清楚客户在什么场合使用号码、为什么愿意为它投入预算。'],
 ['对外标题与内容规范','创作规范','标题独立出现时，应能看出是手机号码业务。优先自然使用手机号、手机靓号或手机号码。避免连续使用疑问句。不得把假设情境写成真实交易或客户原话。'],
 ['选题分类与去重规则','创作规范','需求营销关注为什么购买，话题营销讨论消费选择，数字文化解释数字给人的联想。相同场景仅替换数字或人物，视作重复。完整故事保留出处和事实说明。'],
 ['商品与价格核对','业务规则','描述具体商品前核对可售状态、归属地、运营商、实际售价和连号等级。未经核实不得许诺收益、升值或成交。示意数字只展示片段。'],
 ['图文与视频交付标准','创作规范','图文交付标题、正文和封面。视频交付口播、分镜和时间段，成片由制作团队完成。领取后记录负责人，实际在外部平台发布后再登记。']
];
function initProduction(){
 return {works:samples.map(([source,type,big,line,body],idx)=>({
   id:'DEMO-'+(idx+1),source,type,big,line,body,theme:idx,state:'待领取',demo:true,
   title:catalog.items.find(i=>i.id===source).title
 })),docs:starterDocs.map(([title,cat,body],idx)=>({id:'K0'+(idx+1),title,cat,body,active:true,rev:1})),sessions:[],log:[]};
}
const studio=()=>{
 const key='meihao.workspace.4.5.production.r2';
 let db=initProduction(),issue='';
 try{const saved=localStorage.getItem(key);if(saved)db=JSON.parse(saved);else localStorage.setItem(key,JSON.stringify(db))}
 catch{issue='临时模式，关闭页面可能丢失记录'}
 function transact(fn){
  let next=JSON.parse(JSON.stringify(db));
  if(!issue){
   const latest=localStorage.getItem(key);
   if(latest)next=JSON.parse(latest);
  }
  const now=new Date().toISOString();
  fn(next,now);
  if(!issue)localStorage.setItem(key,JSON.stringify(next));
  db=next;
 }
 function transition(id,action,by,admin=false,patch={}){
  transact((d,time)=>{
   const w=d.works.find(x=>x.id===id);
   const allowed={
    '领取':['待领取','待发布'],'归还':['待发布','待领取'],'登记发布':['待发布','已发布'],
    '撤回':['待领取','已撤回'],'重新入库':['已撤回','待领取'],'加入公共库':['草稿','待领取'],
    '保存草稿':['草稿','草稿']
   }[action];
   if(!w||!allowed||w.state!==allowed[0])throw Error('作品状态已变化，请刷新后再试');
   if(['撤回','重新入库'].includes(action)&&!admin)throw Error('请切换至管理端');
   if(['归还','登记发布'].includes(action)&&w.owner!==by)throw Error('仅领取人可以操作');
   if(w.state==='草稿'&&w.creator!==by&&!admin)throw Error('仅创建人可以操作');
   if(action==='领取')Object.assign(w,{owner:by,taken:time});
   if(action==='归还'){delete w.owner;delete w.taken}
   if(action==='登记发布'){w.published=time;w.channel=patch.channel}
   if(w.state==='草稿'){
     if(!patch.title?.trim()||!patch.body?.trim())throw Error('请填写完整内容');
     Object.assign(w,{body:patch.body,title:patch.title,big:patch.big||'美号网',line:patch.line||'手机靓号',theme:patch.theme});
   }
   w.state=allowed[1];w.updated=time;
   d.log.unshift({id,action,by,time,title:w.title,type:w.type});
  });
 }
 function sync(){
  if(issue)return;
  const latest=localStorage.getItem(key);
  if(latest)db=JSON.parse(latest);
 }
 return {get db(){return db},key,issue,transact,transition,sync};
};
