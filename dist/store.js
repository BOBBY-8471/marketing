// Local prototype. Each operation is independent of DOM rendering.
// J02.02 kept its IDs. Resolve earlier local additions and plans without rewriting saved history.
const materialSub=(cat,sub)=>cat==='数字文化'&&sub==='方言与跨语言联想'?'方言与地域联想':sub;
const WorkspaceStore = (() => {
  const key = 'meihao.workspace.4.5.v1';
  const blank = () => ({version:1, name:'运营员', added:[], marks:{}, events:[]});
  let data = blank(), issue = '';
  try {
    const saved = localStorage.getItem(key);
    if (saved) data = JSON.parse(saved);
    localStorage.setItem(key, JSON.stringify(data));
  } catch { issue = '当前浏览器无法持久保存数据'; }
  const rows = () => [...data.added, ...catalog.items].map(row => ({...row, ...data.marks[row.id],sub:materialSub(row.cat,row.sub)}));
  const persist = next => {
    if (!issue) localStorage.setItem(key, JSON.stringify(next));
    data = next;
  };
  function sync(){
    if(issue)return;
    const latest=localStorage.getItem(key);
    if(latest)data=JSON.parse(latest);
  }
  function update(action, ids=[], payload='') {
    sync();
    const d = JSON.parse(JSON.stringify(data));
    const time = new Date().toISOString();
    if (action === 'name') {
      d.name = payload;
    } else if (action === 'add') {
      if (rows().some(i=>i.title.replace(/\s/g,'')===payload.title.replace(/\s/g,''))) throw Error('库中已有相同标题');
      d.added.unshift({...payload, id:'M-'+Date.now(), created:time, author:d.name});
    } else {
      for (const id of ids) {
        const m = d.marks[id] ||= {};
        if (action === 'body') { m.body=payload.body; m.bodyUpdated=time; } else if (action === 'claim') {
          if (m.owner || m.rating==='退回') throw Error('只有待领取且未退回的素材可以领取');
          m.owner=d.name; m.time=time;
        } else if (action === 'release') {
          if (m.owner!==d.name) throw Error('请由原领取人退回公共库');
          delete m.owner; delete m.time;
        } else if (action === 'rate') {
          if (payload.rating==='退回' && m.owner) throw Error('请先归还已领取的素材');
          Object.assign(m,payload,{reviewer:d.name, reviewed:time});
        } else throw Error('未知操作');
        d.events.unshift({id,action,by:d.name,time,...(action==='rate'?payload:{})});
      }
    }
    persist(d);
  }
  const today = (stamp=Date.now()) => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(stamp));
  function filter(rows,q){
    const keyword=q.text.trim().toLowerCase();
    const day=today();
    return rows.filter(i=>
      (!keyword || [i.title,i.id,i.owner,i.sub,i.cat,i.group].join(' ').toLowerCase().includes(keyword)) &&
      (!q.cat || i.cat===q.cat) && (!q.sub || i.sub===q.sub) &&
      (!q.fmt || i.fmt===q.fmt) && (!q.rating || (i.rating||'未评价')===q.rating || (q.rating==='S'&&i.rating==='优质')) &&
      (!q.status || (q.status==='待领取' ? !i.owner && i.rating!=='退回' : q.status==='已领取' ? i.owner :
        q.status==='我的领取' ? i.owner===data.name : i.time && today(i.time)===day))
    );
  }
  return {sync, rows, update, filter, today, key, get data(){return data}, get issue(){return issue}};
})();
