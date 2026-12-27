import type { Creative, CreativeLogic } from '../../../shared/schema'
import type { Store } from './db'
import { key, pairs } from './historyText'

const axes = ['motive', 'conflict', 'turningPoint', 'outcome'] as const
const labels = ['动机', '取舍', '转折', '结论']
type Indexed = Pick<Creative, 'title' | 'body' | 'mechanism'> & Partial<Pick<Creative, 'logic' | 'brief'>>

// These coarse signals only suggest comparisons, including for older articles without logic.
// Do not infer buyer facts, use character/prop names, or reject a submission based on these.
const signals: [string, RegExp][] = [
  ['换号', /换.{0,8}(号码|手机号|靓号|新号)|换号|停用.{0,4}号|停旧号|停号|弃用|更换联系方式/],
  [
    '保留原号',
    /不换了|不换号|留号|留.{0,3}(旧|老|原)号|保留.{0,3}号码|继续.{0,5}(这个号|旧号|老号|原号)|还打这个号|(?:划掉|取消|放弃).{0,12}停.{0,3}号|停.{0,3}号.{0,6}划掉/,
  ],
  [
    '旧物留号',
    /旧物|旧.{0,5}(标签|卡片|标牌|物件|名片|布标|单据)|号(?:码)?.{0,6}(缝在|缝进|刻在)|[里内]面[贴印]着|留在.{0,5}上的(?:电话|号)/,
  ],
  [
    '客户来电',
    /熟客|老客|老顾客|回拨|客户.{0,6}(联系|电话|来电|找)|(?:电话|手机).{0,4}(打来|响)|接到.{0,6}(电话|来电)/,
  ],
  ['多店', /分店|多店|多家店|分号|连锁|两家.{0,3}(店|餐厅|门市)|两店/],
  [
    '相同尾段',
    /同尾|(?:尾号|尾数)(?:都|要|也)?(?:相同|一样|相似|相近)|同样.{0,7}(结尾|收尾|尾号)|一样.{0,4}(尾号|收尾)|(?:都|同)用.{0,5}收尾/,
  ],
  ['混淆', /分不清|认错|拨错|混淆|区分|打错|哪家店|搞错|叫错/],
  ['家庭记忆', /全家|家里|小时候|一家人|家人|母女|父女|父子|母子/],
  ['旧号码', /座机|固定电话|固话|老尾号|旧尾号|老号码|用惯了/],
  ['纪念', /生日|纪念|周年|年份|日期|月日|年月/],
  ['日常时刻', /每天|每晚|天天|固定时间|几点钟|时刻|视频通话/],
  ['升级', /升级|原有靓号|已有.{0,5}(靓号|连号)|连号.{0,5}(更长|加一|多一)/],
  ['整体排列', /整(体|组|段|串|号)|前段|前面.{0,5}(搭配|组合|排列|数字)|前后呼应|完整性/],
  ['个人形象', /个人品牌|个人形象|商务形象|代表自己|个人风格|辨识度|张扬/],
  ['投入取舍', /预算|差价|多花|加价|多付|溢价|多掏|投入|贵一点/],
  ['持续费用', /月租|月费|最低消费|低消|套餐|合约期/],
  ['听辨', /报号|听写|复述|念.{0,4}遍|读.{0,4}遍|听错|听岔|念错|听清/],
  ['数字节奏', /节拍|节奏|停顿|拍子|停一拍|分组/],
  ['送礼', /送给|送礼|礼赠|收礼|礼物|送.{0,4}靓号/],
  ['成对选择', /一对(?!照|比|应)|两组配|情侣号|成对|配对|一人一组|一人.{0,3}(一个|挑个)|配两个/],
  ['共同选号', /两个人|两人|两位使用者|双方|我俩|你俩|合伙人|一人.{0,3}(一个|挑个)/],
  ['偏爱同款', /都.{0,3}(想要|喜欢|看中|中意|偏爱)|只选中同一|都只有.{0,8}(一[组个串]|\d)|同时看上/],
  ['分配取舍', /谁用哪|谁拿|相让|让一[让步]|让给|分配|都满意|都乐意|将就|分给谁/],
  [
    '保留个人标记',
    /各自.{0,7}(保留|熟悉|用惯|老号)|两段.{0,5}(尾号|旧号)|原样保留|各用[过惯]|双方.{0,5}来历/,
  ],
]

function fingerprint(logic: CreativeLogic) {
  return JSON.stringify(axes.map((axis) => key(logic[axis])))
}

function terms(text: string, logic?: CreativeLogic) {
  const phrases = axes.map((axis) => logic?.[axis] ?? '')
  const joined = [text, ...phrases].join('\n')
  const groups = phrases.map((s) => [...pairs(s)])
  groups.push(signals.filter(([, re]) => re.test(joined)).map(([name]) => name))
  return groups
}

export function indexLogic(db: Store, seq: number | bigint, c: Indexed) {
  // Never fold difference, self-review, or the identified prop into the comparison.
  const text = [c.title, c.body, c.mechanism, c.brief?.concept, c.brief?.action].join('\n')
  const groups = terms(text, c.logic)
  db.exec(
    'INSERT INTO creative_logic(seq,signature,sizes,summary) VALUES(?,?,?,?)',
    seq,
    c.logic ? fingerprint(c.logic) : null,
    JSON.stringify(groups.map((g) => g.length)),
    c.logic ? JSON.stringify(axes.map((axis) => c.logic![axis])) : null,
  )
  db.exec(
    `INSERT INTO creative_logic_terms(axis,term,seq)
    SELECT a.key,t.value,? FROM json_each(?) a,json_each(a.value) t`,
    seq,
    JSON.stringify(groups),
  )
}

export function migrateLogic(db: Store) {
  db.db.exec(`
    CREATE TABLE creative_logic(
      seq INTEGER PRIMARY KEY REFERENCES creative_search(seq) ON DELETE CASCADE,
      signature TEXT, sizes TEXT NOT NULL, summary TEXT
    );
    CREATE INDEX creative_logic_signature ON creative_logic(signature) WHERE signature IS NOT NULL;
    CREATE TABLE creative_logic_terms(
      axis INTEGER NOT NULL, term TEXT NOT NULL, seq INTEGER NOT NULL REFERENCES creative_logic(seq) ON DELETE CASCADE,
      PRIMARY KEY(axis,term,seq)
    ) WITHOUT ROWID;
  `)
  for (const row of db.db
    .prepare('SELECT s.seq,c.payload FROM creative_search s JOIN creatives c ON s.id=c.id')
    .iterate())
    indexLogic(db, Number(row.seq), JSON.parse(String(row.payload)))
}

export function sameLogic(db: Store, logic: CreativeLogic) {
  return !!db.get('SELECT seq FROM creative_logic WHERE signature=? LIMIT 1', fingerprint(logic))
}

type LogicHit = {
  id: string
  agentId: string
  creativeType: string
  mechanism: string
  matchedOn: 'logic' | 'signals'
  matchedAxes: string[]
  score: number
  logic?: string[]
}

export function logicHits(db: Store, text: string, logic?: CreativeLogic): LogicHit[] {
  const groups = terms(text, logic)
  if (!logic && groups[4].length < 3) return []
  // Compare like axes. A lone shared motivation or a common prop must not be enough.
  // Concept signals are a separate fallback for legacy rows, never a source of hard rejections.
  const rows = db.all(
    `
    WITH overlaps AS (
      SELECT p.seq, p.axis, count(*) n, json_group_array(p.term) FILTER (WHERE p.axis=4) common
      FROM json_each(?) a CROSS JOIN json_each(a.value) t
      CROSS JOIN creative_logic_terms p ON p.axis=a.key AND p.term=t.value
      GROUP BY p.seq,p.axis
    ), scores AS (
      SELECT o.*,2.0*o.n / (json_extract(?, '$[' || o.axis || ']') +
        json_extract(l.sizes, '$[' || o.axis || ']')) dice
      FROM overlaps o JOIN creative_logic l ON l.seq=o.seq
    ), matches AS (
      SELECT seq,group_concat(axis) axes,sum(dice)/4 score,NULL common FROM scores
      WHERE axis<4 AND dice>=0.45 GROUP BY seq
      HAVING count(*)>=3 OR (count(*)=2 AND min(dice)>=0.72 AND max(axis)>=2)
      UNION ALL
      SELECT seq,NULL,dice,common FROM scores WHERE axis=4 AND n>=3 AND dice>=0.45
    )
    SELECT s.id,s.agent_id agentId,s.creative_type creativeType,s.mechanism,m.axes,m.common,m.score,l.summary
    FROM matches m JOIN creative_search s ON s.seq=m.seq JOIN creative_logic l ON l.seq=m.seq
    ORDER BY m.axes IS NOT NULL DESC,m.score DESC,m.seq DESC LIMIT 6`,
    JSON.stringify(groups),
    JSON.stringify(groups.map((g) => g.length)),
  )
  return rows.map(({ axes, common, summary, ...row }) => ({
    ...row,
    matchedOn: axes ? 'logic' : 'signals',
    matchedAxes: axes ? axes.split(',').map((n: string) => labels[Number(n)]) : JSON.parse(common),
    ...(summary && { logic: JSON.parse(summary) }),
  }))
}
