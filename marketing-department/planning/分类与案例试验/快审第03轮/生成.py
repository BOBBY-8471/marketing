from pathlib import Path
import json
here=Path(__file__).resolve().parent
base=here.parent
def read(file):return file.read_text('utf-8-sig')
def dump(o):return json.dumps(o,ensure_ascii=False,indent=2)
def loadhtml(f):return json.JSONDecoder().raw_decode(read(base/f).split('const D=')[1])[0]
def save(f,s): (here/f).write_text(s,encoding='utf8')
d=loadhtml('评审台.html')
q=loadhtml('快审第02轮/第02轮精选快审.html')
old=json.loads(read(here/'前两轮合并86条.json'))
reviews=old['reviews']
assert len(reviews)==86 and all(reviews[i]==r for i,r in q['base'].items())
assert old['additions']==q['additions']
previous={x['id']:x for x in d['pool']+old['additions']}
prior=[previous[i] for i in reviews]
approved=[x for x in prior if reviews[x['id']]['state']=='title']
assert len(approved)==57 and sum(r['state']=='reject' for r in reviews.values())==29
assert {x['id'] for x in q['items']}==set(reviews)-set(q['base'])
for g,n in [('SS',8),('S',12)]:assert sum(reviews[x['id']]['state']=='title' for x in q['items'] if x['grade']==g)==n
bank=[]
for x in approved:
    k=x['cat']
    c=d['cats'][k]
    bank.append(dict(id=x['id'],agent=k[:3],category=k,direction=c['name'],purpose=c['goal'],guide=c['guide'],source=x['ref'],kind=x['kind'],review='title',title=x['title'],note=reviews[x['id']]['note']))
save('已认可标题57条.json',dump(bank))
md=['# 美号网 · 57 条人工认可标题','','保留原题和原评语。标题获认可，导读未评。带评语的条目建议先看批注再引用。','']
for a in ['A01','A02','A03']:
    xs=[x for x in bank if x['agent']==a]
    md.extend(['## '+a+'　'+str(len(xs))+' 条',''])
    for no,x in enumerate(xs,1):
        md.append(str(no)+'. '+x['title']+('　**评语**　'+x['note'] if x['note'] else ''))
    md.append('')
save('已认可标题57条.md','\n'.join(md))
raw={x['id']:x for x in d['raw']}
pool={x['title']:x for x in d['pool']}
items=[];adds=old['additions'].copy()
for line in read(here/'复选.txt').splitlines():
    if not line.strip() or line.startswith('#'):continue
    ref,k,new,reason=line.split('|')
    assert ref in raw and d['cats'][k]['focus'] and ref not in {x['ref'] for x in prior+items},ref
    t=new or raw[ref]['title']
    assert t not in {x['title'] for x in prior+items}
    x=pool.get(t)
    if not x or x['cat']!=k:
        x=dict(id='U'+k+'_'+ref,ref=ref,cat=k,title=t,kind='追加候选',body='',why='')
        adds.append(x)
    assert x['id'] not in reviews
    items.append(dict(x,grade='SS' if len(items)<10 else 'S',category=d['cats'][k]['name'],pick=reason))
assert len({x['title'] for x in approved})==57
assert len(items)==30 and len(set(x['id'] for x in adds))==len(adds)
template=read(base/'快审模板.htm').replace('精选快审','精选快审 · 第 03 轮').replace('26 条','86 条').replace('美号网-精选评审记录.json','美号网-第03轮合并评审记录.json').replace('mh-shortlist-','mh-round03-')
template=template.replace('按推荐顺序排列。','已排除前 86 条，部分历史标题已改写。')
save('第03轮精选快审.html',template.replace('/*JSON*/',dump(dict(items=items,additions=adds,base=reviews)).replace('</','<\\/')))
save('第03轮精选标题.md','# 第 03 轮 · 30 条新题\n\n'+'\n\n'.join('## '+g+'\n\n'+'\n'.join(str(i)+'. '+x['title'] for i,x in enumerate([a for a in items if a['grade']==g],1)) for g in ['SS','S']))
print('已认可',len(approved),'本轮',len(items),'追加',len(adds)-len(old['additions']))

