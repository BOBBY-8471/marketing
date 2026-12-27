import { DatabaseSync } from 'node:sqlite'
import {
  mkdirSync,
  writeFileSync,
  renameSync,
  readFileSync,
  readdirSync,
  lstatSync,
  existsSync,
} from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { pageSize, type Run, type Entry, type CreativePage, type Original } from '../../../shared/schema'
import { migrateHistory } from './history'
import { migrateLogic } from './logic'
export const now = () => new Date().toISOString()
export const uid = (kind: string) => kind + '_' + randomUUID()
export const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12)
export const json = JSON.stringify
export const read = (path: string) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
export function save(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true })
  const tmp = path + '.' + randomUUID() + '.tmp'
  writeFileSync(tmp, content)
  renameSync(tmp, path)
}
export function files(base: string, ext = /\.(md|txt|json|csv)$/i): string[] {
  if (!existsSync(base) || lstatSync(base).isSymbolicLink()) return []
  return readdirSync(base, { withFileTypes: true })
    .filter((x) => !x.name.startsWith('.') && !x.isSymbolicLink())
    .flatMap((x) =>
      x.isDirectory()
        ? files(join(base, x.name), ext).map((p) => x.name + '/' + p)
        : ext.test(x.name)
          ? [x.name]
          : [],
    )
}
export const mask = (s: string) =>
  s.replace(
    /(?:sk-[\w-]{6,}|Bearer\s+\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?<!\d)1[3-9](?:[ -]?\d){9}(?!\d)|(?:底价|结算价|回收成本|利润)\s*[约为是：:￥¥\s]*[\d.,万千百元]+)/gi,
    '[已脱敏]',
  )
export function safe(s: string) {
  if (mask(s) !== s || /(?:底价|结算价|回收成本|利润|密钥)\s*[:：=]/.test(s))
    throw Error('请先移除完整手机号、联系方式、密钥或内部经营数据')
}
const migrations = [
  `
CREATE TABLE company_profiles(version INTEGER PRIMARY KEY,created TEXT,docs TEXT);
CREATE TABLE agents(id TEXT PRIMARY KEY,config TEXT,updated TEXT);
CREATE TABLE skills(id TEXT PRIMARY KEY,enabled INTEGER DEFAULT 1);
CREATE TABLE skill_versions(skill_id TEXT,digest TEXT,version TEXT,created TEXT,content TEXT,PRIMARY KEY(skill_id,digest));
CREATE TABLE agent_skills(agent_id TEXT,skill_id TEXT,PRIMARY KEY(agent_id,skill_id));
CREATE TABLE tools(id TEXT PRIMARY KEY,definition TEXT);
CREATE TABLE agent_tools(agent_id TEXT,tool_id TEXT,PRIMARY KEY(agent_id,tool_id));
CREATE TABLE harness_configs(id TEXT PRIMARY KEY,info TEXT);
CREATE TABLE tasks(id TEXT PRIMARY KEY,department TEXT DEFAULT 'creative',space TEXT DEFAULT 'local',agent_id TEXT,created TEXT,input TEXT);
CREATE TABLE task_runs(id TEXT PRIMARY KEY,task_id TEXT REFERENCES tasks(id),previous TEXT,status TEXT,reason TEXT,created TEXT,started TEXT,ended TEXT,profile INTEGER REFERENCES company_profiles(version),config TEXT,usage TEXT DEFAULT '{}',provider TEXT,model TEXT,workdir TEXT,version TEXT);
CREATE TABLE task_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,run_id TEXT REFERENCES task_runs(id),time TEXT,type TEXT,message TEXT);
CREATE INDEX event_run ON task_events(run_id,seq);
CREATE TABLE tool_calls(id TEXT PRIMARY KEY,run_id TEXT REFERENCES task_runs(id),tool TEXT,created TEXT,success INTEGER,duration INTEGER,error TEXT);
CREATE TABLE creative_drafts(id TEXT PRIMARY KEY,run_id TEXT REFERENCES task_runs(id),created TEXT,payload TEXT,error TEXT);
CREATE TABLE creatives(id TEXT PRIMARY KEY,run_id TEXT REFERENCES task_runs(id),draft_id TEXT UNIQUE REFERENCES creative_drafts(id),created TEXT,payload TEXT,title_key TEXT UNIQUE,body_key TEXT UNIQUE);
CREATE INDEX creative_run ON creatives(run_id);
CREATE TABLE creative_versions(creative_id TEXT REFERENCES creatives(id),version INTEGER,payload TEXT,created TEXT,PRIMARY KEY(creative_id,version));
CREATE TABLE feedback(id TEXT PRIMARY KEY,creative_id TEXT REFERENCES creatives(id),body TEXT,created TEXT);
CREATE TABLE memory_entries(id TEXT PRIMARY KEY,agent_id TEXT,body TEXT,source TEXT,created TEXT);
CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
INSERT INTO settings VALUES('concurrency','1');
`,
  `ALTER TABLE task_runs ADD COLUMN input_snapshot TEXT;`,
  `ALTER TABLE tool_calls ADD COLUMN response_bytes INTEGER;
   ALTER TABLE tool_calls ADD COLUMN history_rows INTEGER;
   CREATE INDEX tool_call_run ON tool_calls(run_id);`,
  migrateHistory,
  migrateLogic,
]
const currentVersion = `(SELECT max(v.version) FROM creative_versions v
  WHERE v.creative_id=c.id AND v.payload=c.payload) AS version`
type LibraryFilter = { agentId?: string; q?: string }
function libraryQuery({ agentId, q }: LibraryFilter) {
  const where: string[] = []
  const args: string[] = []
  if (agentId) {
    where.push('s.agent_id=?')
    args.push(agentId)
  }
  if (q) {
    where.push(
      `(instr(json_extract(c.payload,'$.title'),?) OR instr(json_extract(c.payload,'$.body'),?) OR instr(s.creative_type,?))`,
    )
    args.push(q, q, q)
  }
  const from =
    'FROM creative_search s JOIN creatives c ON c.id=s.id' +
    (where.length ? ' WHERE ' + where.join(' AND ') : '')
  return { from, args }
}
export class Store {
  db: DatabaseSync
  home: string
  constructor(
    public root = resolve('.'),
    home = join(root, '.local'),
  ) {
    this.home = home
    for (const sub of ['data', 'runs', 'memory', 'exports', 'logs', 'probe'])
      mkdirSync(join(home, sub), { recursive: true })
    this.db = new DatabaseSync(join(home, 'data/creative.sqlite'))
    this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;')
    const v = this.get('PRAGMA user_version').user_version
    if (v > migrations.length) throw Error('数据库版本比程序新')
    migrations.forEach((migration, i) => {
      if (i < v) return
      this.tx(() => {
        if (typeof migration === 'string') this.db.exec(migration)
        else migration(this)
        this.db.exec('PRAGMA user_version=' + (i + 1))
      })
    })
    if (!this.get('SELECT version FROM company_profiles LIMIT 1')) {
      const dir = join(root, 'workspace/common/company')
      const docs = Object.fromEntries(files(dir, /\.md$/).map((k) => [k, read(join(dir, k))]))
      if (Object.keys(docs).length !== 6) throw Error('缺少企业初始资料')
      this.profileSave(docs, 0)
    }
  }
  get(sql: string, ...args: any[]): any {
    return this.db.prepare(sql).get(...args)
  }
  all(sql: string, ...args: any[]): any[] {
    return this.db.prepare(sql).all(...args)
  }
  exec(sql: string, ...args: any[]) {
    return this.db.prepare(sql).run(...args)
  }
  tx<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      this.db.exec('COMMIT')
      return value
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  profile(version?: number) {
    const row =
      version === undefined
        ? this.get('SELECT * FROM company_profiles ORDER BY version DESC LIMIT 1')
        : this.get('SELECT * FROM company_profiles WHERE version=?', version)
    if (!row) throw Error('企业版本不存在')
    return { ...row, docs: JSON.parse(row.docs) as Record<string, string> }
  }
  profileSave(docs: Record<string, string>, base: number) {
    const prev = this.get('SELECT * FROM company_profiles ORDER BY version DESC LIMIT 1')
    if ((prev?.version ?? 0) !== base) throw Error('资料版本已变化，请刷新再修改')
    if (prev && json(Object.keys(JSON.parse(prev.docs)).sort()) !== json(Object.keys(docs).sort()))
      throw Error('资料清单不匹配')
    for (const s of Object.values(docs)) {
      if (typeof s !== 'string' || !s.trim() || s.length > 15000) throw Error('资料须为 1 至 15000 字')
      safe(s)
    }
    this.exec('INSERT INTO company_profiles VALUES(?,?,?)', base + 1, now(), json(docs))
    return this.profile()
  }
  runs(id?: string): Run[] {
    return this.all(
      `SELECT r.*,t.agent_id,t.input,(SELECT COUNT(*) FROM creatives WHERE run_id=r.id) amount FROM task_runs r JOIN tasks t ON t.id=r.task_id ${id ? 'WHERE r.id=?' : ''} ORDER BY r.rowid DESC`,
      ...(id ? [id] : []),
    ).map(({ input_snapshot, ...x }) => ({
      ...x,
      input: JSON.parse(input_snapshot || x.input),
      config: JSON.parse(x.config),
      usage: JSON.parse(x.usage),
    }))
  }
  run(id: string) {
    const r = this.runs(id)[0]
    if (!r) throw Error('没有这次运行')
    return r
  }
  entries(run?: string): Entry[] {
    return this.readEntries(
      'FROM creatives c ' + (run === undefined ? '' : 'WHERE c.run_id=? ') + 'ORDER BY c.rowid DESC',
      run === undefined ? [] : [run],
    )
  }
  entry(id: string): Entry | undefined {
    return this.readEntries('FROM creatives c WHERE c.id=?', [id])[0]
  }
  private readEntries(query: string, args: string[]): Entry[] {
    return this.all(`SELECT c.id,c.run_id,c.created,c.payload,${currentVersion} ${query}`, ...args).map(
      (x) => ({
        ...JSON.parse(x.payload),
        id: x.id,
        run_id: x.run_id,
        created: x.created,
        version: x.version,
      }),
    )
  }
  library(filter: LibraryFilter, page = 1, limit = pageSize): CreativePage {
    const { from, args } = libraryQuery(filter)
    const total = filter.q
      ? this.get('SELECT count(*) n ' + from, ...args).n
      : this.get(
          'SELECT count(*) n FROM creative_search' + (filter.agentId ? ' WHERE agent_id=?' : ''),
          ...args,
        ).n
    const items = this.all(
      `SELECT c.id,c.created,s.agent_id AS agentId,s.creative_type AS creativeType,
       json_extract(c.payload,'$.title') AS title,substr(json_extract(c.payload,'$.body'),1,140) AS body
       ${from} ORDER BY s.seq DESC LIMIT ? OFFSET ?`,
      ...args,
      limit,
      (page - 1) * limit,
    )
    return { total, items }
  }
  exportLibrary(filter: LibraryFilter) {
    const { from, args } = libraryQuery(filter)
    return this.readEntries(from + ' ORDER BY s.seq DESC', args)
  }
  originals(): Original[] {
    return this.all(
      `SELECT c.id,c.created,json_extract(c.payload,'$.title') AS title,${currentVersion}
       FROM creatives c ORDER BY c.rowid DESC`,
    ).filter((x) => x.version)
  }
  get concurrency() {
    return Number(this.get("SELECT value FROM settings WHERE key='concurrency'").value)
  }
  private ownsRuntime = false
  claimRuntime() {
    this.tx(() => {
      const pid = Number(this.get("SELECT value FROM settings WHERE key='runtimeOwner'")?.value)
      if (pid) {
        let alive = true
        try {
          process.kill(pid, 0)
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === 'ESRCH') alive = false
        }
        if (alive) throw Error('此数据库已有运行服务，请使用已打开的工作台')
      }
      this.exec("INSERT OR REPLACE INTO settings VALUES('runtimeOwner',?)", String(process.pid))
      this.ownsRuntime = true
    })
  }
  close() {
    if (this.ownsRuntime)
      this.exec("DELETE FROM settings WHERE key='runtimeOwner' AND value=?", String(process.pid))
    this.db.close()
  }
}
