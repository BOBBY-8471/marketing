import type { Creative, CreativeLogic } from '../../../shared/schema'
import type { Store } from './db'
import { indexLogic, logicHits } from './logic'
import { key, pairs } from './historyText'
export { key } from './historyText'

export function similarity(a: string, b: string) {
  const x = pairs(a),
    y = pairs(b)
  return (2 * [...x].filter((v) => y.has(v)).length) / Math.max(1, x.size + y.size)
}

type Source = Pick<Creative, 'title' | 'body' | 'mechanism'>
export type Sample = Source & { id: string; sourceType: string }
const fields = ['title', 'body', 'mechanism'] as const

// Store each distinct pair once per field. The posting list supports both suggestions and
// the original Dice cutoff, without scanning all bodies or applying a candidate limit first.
export function migrateHistory(db: Store) {
  db.db.exec(`
    CREATE TABLE creative_search(
      seq INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE REFERENCES creatives(id) ON DELETE CASCADE,
      agent_id TEXT NOT NULL, creative_type TEXT NOT NULL, mechanism TEXT NOT NULL,
      title_size INTEGER NOT NULL, body_size INTEGER NOT NULL, mechanism_size INTEGER NOT NULL
    );
    CREATE INDEX creative_agent_recent ON creative_search(agent_id, seq DESC);
    CREATE TABLE creative_pairs(
      gram TEXT NOT NULL, field INTEGER NOT NULL, seq INTEGER NOT NULL REFERENCES creative_search(seq) ON DELETE CASCADE,
      PRIMARY KEY(gram,field,seq)
    ) WITHOUT ROWID;
  `)
  for (const row of db.db.prepare('SELECT id,payload FROM creatives ORDER BY rowid').iterate())
    indexText(db, String(row.id), JSON.parse(String(row.payload)))
}

// Called in the same transaction as the version and the current creative.
export function indexCreative(db: Store, id: string, c: Creative) {
  indexLogic(db, indexText(db, id, c), c)
}

function indexText(db: Store, id: string, c: Creative) {
  const sets = fields.map((f) => [...pairs(c[f])])
  const { lastInsertRowid } = db.exec(
    `INSERT INTO creative_search(id,agent_id,creative_type,mechanism,title_size,body_size,mechanism_size)
     VALUES(?,?,?,?,?,?,?)`,
    id,
    c.agentId,
    c.creativeType,
    c.mechanism,
    ...sets.map((s) => s.length),
  )
  db.exec(
    `INSERT INTO creative_pairs(gram,field,seq)
     SELECT p.value,f.key,? FROM json_each(?) f, json_each(f.value) p`,
    lastInsertRowid,
    JSON.stringify(sets),
  )
  return lastInsertRowid
}

type Summary = { id: string; agentId: string; creativeType: string; mechanism: string }
const summaryColumns = 's.id,s.agent_id AS agentId,s.creative_type AS creativeType,s.mechanism'
function shorten(value: string, n: number) {
  const text = value.replace(/[\s\p{Cc}]+/gu, ' ').trim()
  const chars = [...text]
  return chars.length <= n ? text : chars.slice(0, n - 1).join('') + '…'
}
function compact<T extends Summary>(row: T) {
  return { ...row, creativeType: shorten(row.creativeType, 16), mechanism: shorten(row.mechanism, 56) }
}
function sampleRow(s: Sample) {
  return { id: s.id, agentId: 'sample', creativeType: s.sourceType, mechanism: s.mechanism }
}

export function searchHistory(db: Store, agentId: string, keyword = '', limit = 5, samples: Sample[] = []) {
  const term = key(keyword)
  if (keyword.trim() && !term) return []
  const rows: Summary[] = db.all(
    `SELECT ${summaryColumns} FROM creative_search s
     ${term ? 'JOIN creatives c ON c.id=s.id' : ''}
     WHERE s.agent_id=? ${term ? 'AND (instr(c.title_key,?) OR instr(c.body_key,?) OR instr(s.mechanism,?) OR instr(s.creative_type,?))' : ''}
     ORDER BY s.seq DESC LIMIT ?`,
    agentId,
    ...(term ? [term, term, keyword.trim(), keyword.trim()] : []),
    limit,
  )
  const refs = samples.filter((s) => key(s.title + s.body + s.mechanism).includes(term)).map(sampleRow)
  return [...refs, ...rows].slice(0, limit).map(compact)
}

export function taskHistory(db: Store, taskId: string, agentId: string) {
  return db
    .all(
      `SELECT ${summaryColumns} FROM task_runs r
     JOIN creatives c ON c.run_id=r.id JOIN creative_search s ON s.id=c.id
     WHERE r.task_id=? AND s.agent_id=? ORDER BY s.seq DESC LIMIT 5`,
      taskId,
      agentId,
    )
    .map(compact)
}

// Match on individual fields so a short mechanism isn't drowned out by a long body.
export function similarHistory(db: Store, text: string, samples: Sample[] = [], logic?: CreativeLogic) {
  const grams = [...pairs(text)]
  const rows: (Summary & { field: number; score: number })[] = db.all(
    `WITH overlap AS (
       SELECT p.seq,p.field,count(*) hits
       FROM json_each(?) q CROSS JOIN creative_pairs p ON p.gram=q.value
       GROUP BY p.seq,p.field
     ), scores AS (
       SELECT o.seq,o.field,2.0*o.hits / (? + CASE o.field
         WHEN 0 THEN s.title_size WHEN 1 THEN s.body_size ELSE s.mechanism_size END) score
       FROM overlap o JOIN creative_search s ON s.seq=o.seq
     ), best AS (
       SELECT *,row_number() OVER (PARTITION BY seq ORDER BY score DESC,field DESC) rank
       FROM scores WHERE score>=0.22
     )
     SELECT ${summaryColumns},b.field,b.score FROM best b JOIN creative_search s ON s.seq=b.seq
     WHERE b.rank=1 ORDER BY b.score DESC,b.seq DESC LIMIT 3`,
    JSON.stringify(grams),
    grams.length,
  )
  for (const s of samples) {
    const scores = fields.map((f) => similarity(text, s[f]))
    const score = Math.max(...scores)
    if (score >= 0.22) rows.push({ ...sampleRow(s), field: scores.indexOf(score), score })
  }
  const wording = rows
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ field, score, ...row }) => ({
      ...compact(row),
      matchedOn: fields[field],
      score: Number(score.toFixed(3)),
    }))
  const structural = logicHits(db, text, logic).map(({ logic, score, ...row }) => ({
    ...compact(row),
    ...(logic && { logic: logic.map((s) => shorten(s, 24)) }),
    score: Number(score.toFixed(3)),
  }))
  // Keep verbatim hits, then make room for a different story told with different words.
  const ranked = [...wording.filter((r) => r.score === 1), ...structural, ...wording]
  return ranked.filter((r, i) => ranked.findIndex((x) => x.id === r.id) === i).slice(0, 3)
}

export function duplicate(db: Store, c: Source, samples: Sample[]) {
  const title = key(c.title),
    body = key(c.body)
  if (db.get('SELECT id FROM creatives WHERE title_key=? OR body_key=? LIMIT 1', title, body)) return true
  if (
    samples.some((s) => key(s.title) === title || key(s.body) === body || similarity(s.body, c.body) >= 0.86)
  )
    return true
  const grams = [...pairs(c.body)]
  return !!db.get(
    `SELECT p.seq FROM json_each(?) q CROSS JOIN creative_pairs p ON p.gram=q.value AND p.field=1
     JOIN creative_search s ON s.seq=p.seq
     GROUP BY p.seq HAVING 2.0*count(*) / (? + s.body_size) >= 0.86 LIMIT 1`,
    JSON.stringify(grams),
    grams.length,
  )
}
