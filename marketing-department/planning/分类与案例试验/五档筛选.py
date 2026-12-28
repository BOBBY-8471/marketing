"""按现有版候选顺序校准，原稿用 ID 定位。独立生成，不修改评审台。"""
from pathlib import Path
import json, re, collections, hashlib
base=Path(__file__).resolve().parent
def read(f):return (base/f).read_text(encoding='utf-8-sig')
d=json.loads(read('评审台.html').split('const D=')[1].split(';\nconst $=')[0])
review=json.loads(read('首批26条评审.json'))
p=d['pool']
assert len(p)==360 and len(review['reviews'])==26 and not review['additions']
assert hashlib.sha256(' '.join(x['id'] for x in p).encode()).hexdigest()=='2c09723922539a69a96b68f5d17671edc5c28cc5e54430d4680f627165bfc502','候选有更新，请重新核对初评对应的标题'
raw={x['id']:x for x in d['raw']}
cats=d['cats']
# 原稿按可读性、选购动机和号码特征初分。SS/S 只通过下方逐题复选进入。
def coarse(t):
    if re.search('验证码|外卖|取件|催收|诈骗|骚扰|打错电话|表情包|小票|段子|收银台|取餐|喊错|闹钟|抽奖|接龙|忘了.*号|起个外号|数错|快递员',t):return 'C'
    strong=bool(re.search('靓号|手机尾号|手机号|手机号码|商务号',t))
    motive=bool(re.search('想要|想找|想挑|想收|愿意|预算|追求|多付|加价|多花|换成|选|挑|升级|收藏|只认|配|再添|留给|赠|值不值|送|等了|心动|找一|惦记|有多难|最喜欢|讲究|看中|偏爱|区别|差价|爱好者|坚持',t))
    detail=bool(re.search('整串|号段|[四五六七八]连|顺子|成套|归属地|同尾号|连号|前[三五六七]|中间四位|车牌|[0-9]{3,}|万[元块]?|创业|合伙人|董事长|创始人|企业|新公司|名片|老号|接班|周年',t))
    if not strong or len(t)>42:return 'C'
    if motive and detail and len(t)<=32:return 'A'
    if not motive and not detail and re.search('尴尬|好笑|猜猜|笑|打错|想起|聊天|接电话|打电话|报错|接通|来电|通讯录|群里|备注|一听|听到|拨通|忘记|挂断|喊|认出|找零|留言|打来|电话簿|接起|错过来电',t):return 'C'
    return 'B'
grades={x['title']:coarse(x['title']) for x in raw.values()}
# 360 条按原题文意复分，已评审者在归档中保留人工判断。
def ids(s):return set(map(int,s.split()))
A=ids('0 1 2 3 5 6 7 8 10 14 21 22 23 24 27 30 32 33 36 41 45 63 64 67 68 69 70 74 75 76 81 82 84 86 89 90 91 95 96 97 98 100 101 104 107 109 111 112 113 114 115 122 123 124 129 131 132 133 138 142 144 151 161 164 165 166 169 171 173 174 175 176 178 179 180 181 182 183 186 188 189 190 192 193 195 196 197 199 201 204 205 208 209 210 211 212 213 214 215 218 221 222 225 226 227 230 231 233 236 237 238 239 240 241 244 247 248 249 250 251 253 254 263 264 268 270 273 274 276 279 280 289 290 293 294 298 299 300 302 303 304 305 309 311 312 314 317 318 322 323 325 326 327 331 333 337 338 339 341 344 348 356 358')
C=ids('53 54 55 58 59 61 62 72 78 80 85 94 105 106 119 120 121 125 126 128 130 135 136 140 143 145 146 148 153 158 159 160 203 216 220 228 232 234 245 257 266 281 291 297 301 306 316 342 351 352 353')
assert not (A&C)
for i,x in enumerate(p):
    grades[x['title']]='A' if i in A else 'C' if i in C else 'B'
alreadySS=ids('15 16 50 60 152')
alreadyS=ids('48 49 52 56 154 155')
for i in alreadySS|alreadyS|{156,157}:
    assert review['reviews'][p[i]['id']]['state']=='title'
    grades[p[i]['title']]='SS' if i in alreadySS else 'S' if i in alreadyS else 'A'
# 入选排序、原题及推荐依据。数字为评审台内部索引，其他为原稿编号。
shortlist="""SS A03-4-96 A01-03 买得起更长的连号却还看四连，读者会想知道哪一处细节值得破例。
SS A01-387 A01-08 遮住连号再看，给了读者一个马上能用的整串审美标准。
SS 20 - 用一个8换指定号段，取舍清楚，懂号与初次选号的人都能回答。
SS A02-2-2 - 分红到账先问那串号还在不在，一句话带出购买时机和惦记已久的对象。
SS 17 - 两种六位尾号一眼就能比较，给已有六连的客户一个不同的升级理由。
SS 207 - 接班人想留住父亲的后六位，父子配号的需求具体，也能延续商务识别。
SS A02-4-247 A01-02 先固定最显眼的五连8，差价的讨论自然落在另外六位上。
SS 66 - 直接邀请已经拥有好号的人描述下一串，回答可以成为具体选号需求。
SS A03-4-30 A01-01 拿掉价格差别，能看出客户看重连号长度还是自己的偏好。
SS 255 - 礼物对象已经有六连，送礼人得从更懂对方的角度挑号。
S 93 - 同一尾号只换号段，读者能直接说出最想询价的开头。
S 19 - 挑了多久比价格更愿意分享，给低调的爱好者留出表达空间。
S A01-118 A01-12 两位合伙人面对公司和个人用号分配，各有理由。
S 102 - 让七连号和本地归属地真正发生取舍。
S A03-2-77 - 把喜欢139的理由从前三位延伸到整串，能据此提出明确需求。
S 162 - 追加预算有具体原因，符合已有明确选号偏好的客户。
S 29 - 只换送礼人的号码就能配对，照顾了另一半舍不得老号的顾虑。
S 296 - 车主可以照着自己的三块车牌排出一组独特尾号。
S 313 - 同样是八个8，改动分组就能引出整串审美的区别。
S A02-4-47 - 两个合伙人分别经营品牌，统一和独立都有商业理由。
S A03-2-193 - 有具体的收藏目标，从已有尾号自然延伸到下一串。
S 200 - 八位数字同时放下领证日和四连8，两种偏好一眼可见。
S A03-3-160 - 超预算的理由是刚好遇见孩子生日，读者能理解非它不可的心情。
S 127 - 把一串数字放进十年后的名片，提醒长期使用者检验自己是否真喜欢。
S A02-2-28 - 两笔相同的五万元串起创业与奖励自己的时刻。
S 340 - 两个号段和两组尾号交叉呼应，商务配号有可照着看的实物结构。
S 252 - 公司首次盈利给两位搭档共同的奖励，时机和成套理由都清楚。
S A03-4-44 A01-02 为多一个8愿意追加多少预算，适合已有四连号的人参与。
S A02-6-439 A01-12 从一家店扩到十家，成套选号的需求随经营规模自然出现。
S A03-2-181 A03-10 只差第三位，喜欢两个经典号段的客户能一眼想象成套效果。"""
items=[];additions=[]
for line in shortlist.splitlines():
    grade,index,target,why=line.split(' ',3)
    if index.isdigit(): x=p[int(index)].copy()
    else:
        y=raw[index]
        k=y['cat'] if target=='-' else target
        assert cats[k]['focus']
        x=dict(id='U'+k+'_'+index,ref=index,cat=k,title=y['title'],kind='追加候选',body='',why='')
        additions.append(x.copy())
    assert x['id'] not in review['reviews']
    grades[x['title']]=grade
    items.append(dict(x,grade=grade,pick=why,category=cats[x['cat']]['name']))
assert len(items)==len(set(x['title'] for x in items))==30
assert len(set(x['title'] for x in items)&set(x['title'] for x in p if x['id'] in review['reviews']))==0
assert not any(grades[x['title']] in ['S','SS'] and review['reviews'].get(x['id'],{}).get('state')=='reject' for x in p)
assert len(grades)==4541
print('原稿',collections.Counter(grades[x['title']] for x in raw.values()),'首轮',collections.Counter(grades[x['title']] for x in p),'合并',collections.Counter(grades.values()))
print('精选',len(items),'扩选',len(additions))
def dump(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
archive={x['title']:dict(title=x['title'],grade=grades[x['title']],raw=x['id'],method='规则初分') for x in raw.values()}
for x in p:
    t=x['title']
    archive.setdefault(t,dict(title=t,grade=grades[t])).update(candidate=x['id'],method='候选复分',review=review['reviews'].get(x['id'],{}).get('state','pending'))
for x in items:archive[x['title']].update(method='重点复选',reason=x['pick'],candidate=x['id'])
(base/'五档归档.json').write_text(dump(list(archive.values())),encoding='utf8')
md=['# 美号网 · SS 与 S 待看标题','','已评 26 条均已排除。等级为 AI 初评，金额为假设，情境及数字仅作创意示意。','']
for g in ['SS','S']:
    xs=[x for x in items if x['grade']==g]
    md+=[f'## {g}　{len(xs)} 条','']+[str(i)+'. '+x['title'] for i,x in enumerate(xs,1)]+['']
(base/'精选标题.md').write_text('\n'.join(md),encoding='utf8')
if (base/'快审模板.htm').exists():
    data=dict(items=items,additions=additions,base=review['reviews'])
    (base/'精选快审.html').write_text(read('快审模板.htm').replace('/*JSON*/',dump(data).replace('</','<\\/')),encoding='utf8')

