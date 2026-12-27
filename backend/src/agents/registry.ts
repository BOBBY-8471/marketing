import { join } from 'node:path'
import { readdirSync, existsSync, lstatSync } from 'node:fs'
import { Store, read, files, save, json, hash, now, safe } from '../database/db'
import { agent, active, type Agent, type Skill, type EngineInfo } from '../../../shared/schema'
import { describe, tools } from '../tools/catalog'
function dirs(dir: string) {
  return existsSync(dir) && !lstatSync(dir).isSymbolicLink()
    ? readdirSync(dir, { withFileTypes: true })
        .filter((x) => x.isDirectory() && !x.isSymbolicLink())
        .map((x) => x.name)
    : []
}
export const sources = (dir: string) =>
  ['knowledge', 'references', 'examples', 'templates', 'policies'].flatMap((p) =>
    files(join(dir, p)).map((f) => p + '/' + f),
  )
export interface Registered {
  config: Agent
  dir: string
  role: string
  error: string
  files: string[]
}
type LocalSkill = Skill & { folder: string }
export class Registry {
  entries: Registered[] = []
  errors: string[] = []
  skills: LocalSkill[] = []
  common: string
  base: string
  constructor(public db: Store) {
    this.common = join(db.root, 'workspace/common')
    this.base = join(db.root, 'workspace/agents')
    this.scan()
  }
  scan() {
    const { db } = this
    this.errors = []
    this.entries = []
    this.skills = []
    this.discover('common', this.common)
    for (const dir of dirs(this.base)) {
      const path = join(this.base, dir)
      try {
        const cfg = join(path, 'agent.json')
        if (lstatSync(cfg).isSymbolicLink()) throw Error('配置不能使用符号链接')
        const raw = read(cfg)
        safe(raw)
        const a = agent.parse(JSON.parse(raw))
        if (!dir.startsWith(a.id + '-')) throw Error('目录前缀与编号不符')
        const doc = join(path, 'AGENTS.md')
        const role = existsSync(doc) && !lstatSync(doc).isSymbolicLink() ? read(doc).trim() : ''
        safe(role)
        this.entries.push({ config: a, dir, role, files: sources(path), error: '' })
        this.discover(a.id, path)
      } catch (e) {
        this.errors.push(
          dir + ' · 配置异常 ' + (e instanceof Error ? e.message.slice(0, 220) : '请检查 agent.json'),
        )
      }
    }
    db.tx(() => {
      for (const k of Object.keys(tools))
        db.exec('INSERT OR REPLACE INTO tools VALUES(?,?)', k, json(describe(k)))
      for (const s of this.skills) {
        if (this.skills.filter((x) => x.name === s.name).length > 1) s.error = '同名技能冲突'
        if (s.error) this.errors.push(s.id + ' · ' + s.error)
      }
      for (const item of this.entries) {
        const a = item.config
        const issues: string[] = []
        if (!item.role) issues.push('岗位说明缺失')
        if (this.entries.filter((x) => x.config.id === a.id).length > 1) issues.push('岗位编号重复')
        db.exec('INSERT OR REPLACE INTO agents VALUES(?,?,?)', a.id, json(a), now())
        db.exec('DELETE FROM agent_tools WHERE agent_id=?', a.id)
        db.exec('DELETE FROM agent_skills WHERE agent_id=?', a.id)
        for (const name of a.tools) {
          if (!Object.hasOwn(tools, name)) issues.push('工具未注册 ' + name)
          else db.exec('INSERT OR IGNORE INTO agent_tools VALUES(?,?)', a.id, name)
        }
        if (!a.tools.includes('submit_creative')) issues.push('缺少提交权限')
        for (const [owner, names] of [
          ['common', a.skills.shared],
          [a.id, a.skills.specialized],
        ] as const) {
          for (const name of names) {
            const s = this.skills.find((x) => x.name === name && x.owner === owner)
            if (!s || s.error) issues.push(name + ' ' + (s?.error || '技能缺失'))
            else db.exec('INSERT OR IGNORE INTO agent_skills VALUES(?,?)', a.id, s.id)
          }
        }
        item.error = issues.join('，')
        if (item.error) this.errors.push(item.dir + ' · ' + item.error)
      }
    })
  }
  discover(owner: string, path: string) {
    for (const dir of dirs(join(path, 'skills'))) {
      const folder = join(path, 'skills', dir),
        id = owner + '-' + dir
      const s: LocalSkill = {
        owner,
        id,
        folder,
        name: dir,
        description: '',
        version: '',
        content: '',
        error: '',
        enabled: true,
        versions: [],
      }
      try {
        const file = join(folder, 'SKILL.md')
        if (lstatSync(file).isSymbolicLink()) throw Error()
        const text = read(file)
        safe(text)
        const header = text.match(/^---\r?\n([\s\S]+?)\r?\n---\s*\n[\s\S]*\S/)?.[1] || ''
        const get = (k: string) =>
          header
            .match(new RegExp('^' + k + ':[ \\t]*(.+)$', 'm'))?.[1]
            .trim()
            .replace(/^['"]|['"]$/g, '') || ''
        if (!/^[a-z0-9-]+$/.test(dir) || get('name') !== dir || !get('description')) throw Error()
        s.description = get('description')
        s.version = get('version') || hash(text)
        s.content = text
        this.db.exec('INSERT OR IGNORE INTO skills(id) VALUES(?)', id)
        this.db.exec(
          'INSERT OR IGNORE INTO skill_versions VALUES(?,?,?,?,?)',
          id,
          hash(text),
          s.version,
          now(),
          text,
        )
        s.versions = this.db
          .all('SELECT version,digest FROM skill_versions WHERE skill_id=? ORDER BY rowid DESC', id)
          .map((x) => x.version + ' · ' + x.digest)
        s.enabled = !!this.db.get('SELECT enabled FROM skills WHERE id=?', id).enabled
      } catch {
        s.error = '缺少合规的 SKILL.md，请检查名称、描述、正文和敏感内容'
      }
      this.skills.push(s)
    }
  }
  selected(a: Agent) {
    return this.skills.filter(
      (s) =>
        !s.error &&
        s.enabled &&
        (s.owner === 'common'
          ? a.skills.shared.includes(s.name)
          : s.owner === a.id && a.skills.specialized.includes(s.name)),
    )
  }
  get(id: string) {
    const a = this.entries.find((r) => r.config.id === id)
    if (!a) throw Error('岗位不存在')
    return a
  }
  edit(id: string, value: unknown) {
    const role = this.get(id),
      a = agent.parse(value)
    if (a.id !== id || a.implementationStatus !== role.config.implementationStatus)
      throw Error('编号及开发阶段仅供查看')
    safe(json(a))
    if (a.tools.some((k) => !Object.hasOwn(tools, k))) throw Error('未知工具')
    save(join(this.base, role.dir, 'agent.json'), JSON.stringify(a, null, 2) + '\n')
    this.scan()
  }
  toggle(id: string, enabled: boolean) {
    if (!this.skills.some((s) => s.id === id && !s.error)) throw Error('技能不可用')
    this.db.exec('UPDATE skills SET enabled=? WHERE id=?', Number(enabled), id)
    this.scan()
  }
  list(info: EngineInfo) {
    const runs = this.db.runs()
    return this.entries.map((r) => {
      const a = r.config,
        history = runs.filter((x) => x.agent_id === a.id),
        last = history[0]
      const status = r.error
        ? '配置异常'
        : history.some((x) => active.includes(x.status))
          ? '运行中'
          : !a.enabled
            ? '已停用'
            : a.implementationStatus === 'skeleton'
              ? '待开发'
              : !info.available || a.runtime.harness !== 'codex'
                ? '引擎不可用'
                : last?.status === 'Failed'
                  ? '运行失败'
                  : '可运行'
      return {
        ...r,
        status,
        skillCount: this.selected(a).length,
        toolCount: a.tools.filter((k) => tools[k]?.available).length,
        tasks: new Set(history.map((h) => h.task_id)).size,
        total: history.reduce((n, h) => n + h.amount, 0),
        last: last?.created || '',
      }
    })
  }
  catalog() {
    return Object.keys(tools).map((id) => ({
      ...describe(id),
      roles: this.entries.filter((e) => e.config.tools.includes(id)).map((e) => e.config.id),
    }))
  }
}
