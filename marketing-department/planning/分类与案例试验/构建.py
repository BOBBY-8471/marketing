"""从只读原稿和编辑稿构建离线评审页。Python 3.10+，无第三方依赖。"""
import csv, json, re, collections, hashlib
from pathlib import Path
base = Path(__file__).resolve().parent
src = base.parents[1] / '营销创意部'
def rows(file):
    with file.open(encoding='utf-8-sig',newline='') as f:
        yield from csv.DictReader(f)
def lines(file):
    for s in (base/file).read_text('utf-8').splitlines():
        if s.strip() and not s.startswith('#'):
            yield s
cats={}
rules={}
for line in lines('分类.txt'):
    k,name,goal,guide,*terms=line.split('|',4)
    cats[k]=dict(name=name,goal=goal,guide=guide,focus=True)
    if terms: rules[k]=re.compile(terms[0])
assert len(cats)==36
a02=src/'A02-节日与年度节点/2027'
for n in rows(a02/'2027年营销节点清单.csv'):
    k='A02-'+n['节点ID']
    cat=cats.setdefault(k,dict(name=n['营销节点'],goal='找出这个时点独有的选购、配号或升级理由',guide=n['选题依据与取舍'],focus=False))
    assert cat['name']==n['营销节点']
    cat['dates']=n['节点开始']+' 至 '+n['节点结束']
raw={}
def add(id,title,f,cat=None):
    a=id[:3]
    assert id not in raw
    if cat:
        matches=[cat]
    else:
        hits={k:len(set(r.findall(title) if not r.groups else [m[0] for m in r.finditer(title)])) for k,r in rules.items() if k.startswith(a)}
        # 号段、地域、日期等专门线索优先于泛词，保留其他可能归属。
        priority={'A01':'06 07 10 03 02 11 01 05 09 12 04 08','A03':'03 04 06 05 08 09 12 02 11 01 10 07'}
        order=[a+'-'+i for i in priority[a].split()]
        matches=sorted([k for k in order if hits[k]],key=lambda k:order.index(k)-min(3,hits[k])*2)
    raw[id]=dict(id=id,title=title,cat=matches[0] if matches else a+'-00',also=matches[1:],src=f.name)
for a in ['A01','A03']:
    cats[a+'-00']=dict(name='待归类',goal='',guide='线索不足，保留原句供人工判断。',focus=False)
f,=(src/'A01-话题与互动').glob('*汇总*.csv')
for t in rows(f): add('A01-'+t['统一编号'],t['标题'],f)
for a,d in [('A02',a02),('A03',src/'A03-数字文化与审美')]:
    for f in sorted(d.glob('第*csv')):
        for t in rows(f):
            key=a+'-'+str(int(f.name[1:4]))+'-'+(t.get('序号') or t['编号'])
            cat='A02-'+t['节点ID'] if a=='A02' else None
            if cat: assert cats[cat]['name']==t['营销节点']
            add(key,t.get('标题') or t['营销标题'],f,cat)
assert collections.Counter(i[:3] for i in raw)==dict(A01=2000,A02=1500,A03=1000)
counts=collections.Counter(x['cat'] for x in raw.values())
print('原稿',len(raw),'标题原文去重',len(set(x['title'] for x in raw.values())),'有稿节点',sum(k.startswith('A02') for k in counts))
print(' '.join(k+' '+cats[k]['name']+' '+str(counts[k]) for k in cats if not k.startswith('A02')))
if not (base/'成品候选.txt').exists(): raise SystemExit()

pool=[]
for line in lines('成品候选.txt'):
    k,t,body,why,ref=line.split('|')
    assert k in cats and len(body)>40
    origin=raw.get(ref)
    if ref and not origin: assert ref=='用户方向'
    kind='新拟' if not ref else '据用户方向拟写' if not origin else '原题配导读' if origin['title']==t else '改题配导读'
    pool.append(dict(cat=k,title=t,body=body,why=why,ref=ref,kind=kind))
for line in lines('初选.txt'):
    k,*ids=line.split()
    for rid in ids:
        ref=k[:3]+'-'+rid
        if k.startswith('A02'): assert raw[ref]['cat']==k
        pool.append(dict(cat=k,title=raw[ref]['title'],body='',why='',ref=ref,kind='历史原题'))
assert len(pool)==360 and len(set(x['title'] for x in pool))==360
used=set()
for x in pool:
    r=x['ref']
    x['id']='P'+hashlib.sha256(json.dumps(x,sort_keys=True).encode()).hexdigest()[:16]
    if r in raw:
        assert r not in used,r
        used.add(r)
        original=raw[r]
        if x['cat'][:3]==r[:3] and not r.startswith('A02'):
            original['also']=[c for c in [original['cat']]+original['also'] if c!=x['cat'] and not c.endswith('00')]
            original['cat']=x['cat']
            original['picked']=True
for k,c in cats.items():
    group=[x for x in pool if x['cat']==k]
    if c['focus']: assert len(group)==10 and sum(bool(x['body']) for x in group) in (1,5), k
    c['count']=sum(x['cat']==k for x in raw.values())
bad=[]
for line in lines('改写.txt'):
    k,b,why,i=line.split('|')
    good=[x for x in pool if x['cat']==k][int(i)-1]
    bad.append(dict(cat=k,before=b,why=why,after=good['title']))
assert len(bad)==9 and sum(bool(x['body']) for x in pool)==48
data=dict(cats=cats,pool=pool,raw=list(raw.values()),bad=bad)
for a in ['A01','A02','A03']:
    print(a,'原稿',sum(c['count'] for k,c in cats.items() if k.startswith(a)),'待归类',cats.get(a+'-00',{}).get('count',0))
def save(name,s):
    (base/name).write_text(s,encoding='utf-8')
md=['# 美号网 · 36 个方向与 48 篇成品候选','',
    '内部评审稿。下列标题、导读均待人工评审，未核实的场景按情境演绎处理。短数字仅展示结构，预算为假设。另有 312 条原题在[离线评审页](评审台.html)。','']
for k,c in cats.items():
    if not c['focus']: continue
    md.extend([f"## {k}　{c['name']}",'',f"**营销目的**　{c['goal']}",'',f"**创作指引**　{c['guide']}",''])
    for x in pool:
        if k==x['cat'] and x['body']:
            md.extend(['### '+x['title'],'',x['body'],'',f"**可借鉴之处**　{x['why']}　·　{x['kind']} {x['ref']}",''])
    edits=[e for e in bad if e['cat']==k]
    if edits:
        md.extend(['**改稿练习**　反例均为构造。','','| 反例 | 改写理由 | 改后 |','|---|---|---|'])
        md.extend(f"| {z['before']} | {z['why']} | {z['after']} |" for z in edits)
        md.append('')
save('分类与成品示范.md','\n'.join(md))
template=base/'页面模板.htm'
if template.exists():
    html=template.read_text('utf8')
    assert html.count('/*DATA*/')==1
    save('评审台.html',html.replace('/*DATA*/',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')))

