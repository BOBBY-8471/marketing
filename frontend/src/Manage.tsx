import { useState, useEffect } from 'react'
import {
  Play,
  Settings2,
  FolderOpen,
  History,
  RefreshCw,
  BookOpen,
  ArrowRight,
  Save,
  Database,
  FileText,
  ChevronRight,
  Cpu,
  HardDrive,
  Power,
} from 'lucide-react'
import { webLabels, type Role, type Agent, type Skill } from '../../shared/schema'
import {
  useApp,
  request,
  Title,
  Tag,
  Field,
  CheckBox,
  RuntimeFields,
  DataList,
  RoleIcon,
  Tabs,
  Modal,
  Empty,
  date,
} from './ui'
export function Agents() {
  const { data, open, go, update, id } = useApp()
  function show(r: Role, tab: number) {
    open(<RoleDialog agentId={r.config.id} initial={tab} />)
  }
  useEffect(() => {
    const role = data.roles.find((r) => r.config.id === id)
    if (role) show(role, 0)
  }, [id])
  return (
    <>
      <Title name="数字员工" subtitle={data.roles.length + ' 个独立岗位，按各自的工作说明和权限运行'}>
        <button onClick={() => update('reload', {}, 'POST', '已重新扫描岗位和技能')}>
          <RefreshCw />
          重新扫描
        </button>
      </Title>
      <div className="grid">
        {data.roles.map((r) => {
          const a = r.config
          return (
            <section className="panel agent pad stack" key={r.dir}>
              <div className="row between">
                <div className="row">
                  <RoleIcon id={a.id} />
                  <div>
                    <h3>{a.name}</h3>
                    <small>{a.id}</small>
                  </div>
                </div>
                <Tag value={r.status} />
              </div>
              <p className="sub">{r.error || a.description}</p>
              <div className="facts">
                <small>引擎与模型</small>
                <b>
                  {a.runtime.harness === 'codex' ? 'Codex CLI' : 'DSH'} ·{' '}
                  {a.runtime.model || data.engine.model || '默认'}
                </b>
                <small>推理强度</small>
                <b>{a.runtime.reasoningEffort || '跟随引擎'}</b>
                <small>联网权限</small>
                <b>{webLabels[a.capabilities.webSearch]}</b>
                <small>工作空间</small>
                <button className="link" onClick={() => show(r, 1)}>
                  {r.skillCount} 项技能 · {r.toolCount} 个工具
                </button>
                <small>历史记录</small>
                <button className="link" onClick={() => go(4, a.id)}>
                  {r.tasks} 个任务 · {r.total} 条创意
                </button>
                <small>最近运行</small>
                <b>{date(r.last)}</b>
              </div>
              <div className="row actions">
                <button
                  className="primary"
                  disabled={
                    !a.enabled || a.implementationStatus === 'skeleton' || !!r.error || !data.engine.available
                  }
                  onClick={() => go(2, a.id)}
                >
                  <Play />
                  立即运行
                </button>
                <button onClick={() => show(r, 2)}>
                  <Settings2 />
                  配置
                </button>
                <button className="icon" title="岗位说明" aria-label="岗位说明" onClick={() => show(r, 0)}>
                  <BookOpen />
                </button>
                <button
                  className={'icon ' + (a.enabled ? 'enabled' : '')}
                  title={a.enabled ? '停用' : '启用'}
                  aria-label={a.enabled ? '停用' : '启用'}
                  onClick={() =>
                    update(
                      'agents/' + a.id,
                      { ...a, enabled: !a.enabled },
                      'PUT',
                      a.enabled ? '已停用' : '已启用',
                    )
                  }
                >
                  <Power />
                </button>
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}
const skillTitle = (s: Skill) => s.content.match(/^#\s+(.+)$/m)?.[1].trim() || s.name
function Guide({ text }: { text: string }) {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim()
  return (
    <div className="guide">
      {body.split(/\r?\n/).map((line, i) => {
        if (!line.trim()) return null
        if (line.startsWith('# ')) return <h3 key={i}>{line.slice(2)}</h3>
        if (line.startsWith('## ')) return <h4 key={i}>{line.slice(3)}</h4>
        if (line.startsWith('**') && line.endsWith('**')) return <strong key={i}>{line.slice(2, -2)}</strong>
        return <p key={i}>{line.replace(/^- /, '• ')}</p>
      })}
    </div>
  )
}
function SkillPreview({ skill, label }: { skill: Skill; label: string }) {
  return (
    <details className="skill-preview">
      <summary>{label}</summary>
      <Guide text={skill.content} />
      <details>
        <summary>查看源文件 · {skill.name}</summary>
        <pre className="markdown">{skill.content}</pre>
      </details>
    </details>
  )
}
function RoleDialog({ agentId, initial }: { agentId: string; initial: number }) {
  const { data, open, update, go } = useApp()
  const r = data.roles.find((r) => r.config.id === agentId)!
  const [tab, choose] = useState(initial)
  const [a, set] = useState(r.config)
  const options = data.skills.filter((s) => s.owner === 'common' || s.owner === agentId)
  const assigned = options.filter((s) =>
    a.skills[s.owner === 'common' ? 'shared' : 'specialized'].includes(s.name),
  )
  function change(patch: Partial<Agent>) {
    set({ ...a, ...patch })
  }
  function grant(list: string[], k: string, v: boolean) {
    return v ? [...list, k] : list.filter((x) => x !== k)
  }
  return (
    <Modal title={agentId + ' · ' + r.config.name} wide>
      <Tabs items={['岗位说明', '独立工作空间', '编辑配置']} value={tab} onChange={choose} />
      {tab === 0 ? (
        <>
          <Guide text={r.role} />
          <DataList
            items={{
              开发阶段: a.implementationStatus === 'skeleton' ? '待开发' : '试运行',
              岗位版本: a.version,
              上次执行: date(r.last),
            }}
          />
          <button onClick={() => go(4, a.id)}>
            <History />
            运行记录
          </button>
        </>
      ) : tab === 1 ? (
        <div className="stack">
          <DataList
            items={{
              模板目录: 'workspace/agents/' + r.dir,
              企业知识: Object.keys(data.company.docs),
              专属资料: r.files,
              业务工具: data.tools
                .filter((t) => a.tools.includes(t.id))
                .map((t) => t.name + (t.available ? '' : '（未接入）')),
            }}
          />
          <div>
            <h3>已授权技能</h3>
            {assigned.map((s) => (
              <SkillPreview
                key={s.id}
                skill={s}
                label={
                  (s.owner === 'common' ? '公共' : '专属') +
                  ' · ' +
                  skillTitle(s) +
                  (s.error ? '（配置异常）' : s.enabled ? '' : '（已停用）')
                }
              />
            ))}
            {!assigned.length && <small>未授权技能</small>}
            {r.error && <p>{r.error}</p>}
          </div>
          <h3>历史工作目录</h3>
          {data.runs
            .filter((x) => x.agent_id === a.id)
            .map((x) => (
              <button key={x.id} className="runpath" onClick={() => go(2, x.id)}>
                {x.workdir}
                <ChevronRight />
              </button>
            ))}
          {!r.last && <small>暂无运行目录</small>}
        </div>
      ) : (
        <div className="stack">
          <CheckBox name="启用此岗位" value={a.enabled} change={(enabled) => change({ enabled })} />
          <Field name="岗位名称">
            <input value={a.name} onChange={(e) => change({ name: e.target.value })} />
          </Field>
          <Field name="岗位简介">
            <textarea value={a.description} onChange={(e) => change({ description: e.target.value })} />
          </Field>
          <RuntimeFields runtime={a.runtime} set={(runtime) => change({ runtime })} details />
          <Field name="联网权限">
            <select
              value={a.capabilities.webSearch}
              onChange={(e) =>
                change({
                  capabilities: { ...a.capabilities, webSearch: e.target.value as keyof typeof webLabels },
                })
              }
            >
              {Object.entries(webLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <CheckBox
            name="装载本岗位历史记忆"
            value={a.capabilities.memory}
            change={(memory) => change({ capabilities: { ...a.capabilities, memory } })}
          />
          <Field name="补充指令">
            <textarea
              rows={3}
              value={a.instructions}
              onChange={(e) => change({ instructions: e.target.value })}
            />
          </Field>
          <h3>授权技能</h3>
          {options.map((s) => {
            const k = s.owner === 'common' ? 'shared' : 'specialized'
            return (
              <CheckBox
                key={s.id}
                name={skillTitle(s) + ' · ' + s.name + (s.enabled ? '' : '（已全局停用）')}
                value={a.skills[k].includes(s.name)}
                change={(v) => change({ skills: { ...a.skills, [k]: grant(a.skills[k], s.name, v) } })}
              />
            )
          })}
          <h3>业务工具</h3>
          <div className="pair">
            {data.tools.map((t) => (
              <CheckBox
                key={t.id}
                name={t.name + (t.available ? '' : '（预留）')}
                value={a.tools.includes(t.id)}
                change={(v) => change({ tools: grant(a.tools, t.id, v) })}
              />
            ))}
          </div>
          {a.version !== r.config.version && (
            <p role="alert">岗位版本已更新，请重新打开配置，核对最新的技能授权。</p>
          )}
          <button
            className="primary"
            disabled={a.version !== r.config.version}
            onClick={async () => {
              if (await update('agents/' + a.id, a, 'PUT', '配置已保存，下次运行生效')) open(null)
            }}
          >
            <Save />
            保存配置
          </button>
        </div>
      )}
    </Modal>
  )
}
const docs: Record<string, string> = {
  'company-profile.md': '企业基本情况',
  'business-model.md': '经营模式',
  'customer-profile.md': '目标客户',
  'product-knowledge.md': '商品基础知识',
  'marketing-principles.md': '营销原则',
  'brand-boundaries.md': '品牌边界',
}
function Company() {
  const { data, update, toast } = useApp()
  const [f, select] = useState('company-profile.md')
  const [current, set] = useState(data.company)
  const [base, remember] = useState(data.company.version)
  const changed = JSON.stringify(data.company.docs) !== JSON.stringify(current.docs)
  const old = current.version !== base
  async function load(v: number) {
    if (changed && !old && !window.confirm('切换版本将丢弃当前未保存的修改，继续吗？')) return
    try {
      set(await request('company/' + v))
      remember(data.company.version)
    } catch (e) {
      toast((e as Error).message)
    }
  }
  async function commit() {
    const next = await update('company', { docs: current.docs, base }, 'PUT', '已生成新的企业资料版本')
    if (next) {
      set(next)
      remember(next.version)
    }
  }
  return (
    <section className="panel split">
      <div className="chooser">
        <h3>企业资料</h3>
        {Object.keys(docs).map((k) => (
          <button className={f === k ? 'chosen' : ''} key={k} onClick={() => select(k)}>
            <FileText />
            {docs[k]}
          </button>
        ))}
      </div>
      <div className="pad stack">
        <div className="row between">
          <h2>{docs[f]}</h2>
          <select
            aria-label="资料版本"
            className="auto"
            value={current.version}
            onChange={(e) => load(+e.target.value)}
          >
            {data.versions.map((v) => (
              <option key={v.version} value={v.version}>
                v{v.version} · {date(v.created)}
                {v.version === data.company.version ? '（当前）' : ''}
              </option>
            ))}
          </select>
        </div>
        <small>
          {f} · {old ? '旧版只读，恢复后将另存新版本' : '所有章节一并保存，已启动的任务沿用原始版本'}
        </small>
        <textarea
          aria-label={docs[f]}
          className="doc"
          rows={13}
          value={current.docs[f] || ''}
          readOnly={old}
          onChange={(e) => set({ ...current, docs: { ...current.docs, [f]: e.target.value } })}
        />
        <small>仅填写脱敏业务资料。请勿录入真实联系方式、内部成本或认证信息。</small>
        <div className="row">
          <button className="primary" disabled={!old && !changed} onClick={commit}>
            <Save />
            {old ? '恢复为新版本' : '保存新版本'}
          </button>
          {(old || changed) && <button onClick={() => load(data.company.version)}>返回当前版本</button>}
        </div>
      </div>
    </section>
  )
}
export function Workspace() {
  const { data, id, open, update, go } = useApp()
  const [tab, choose] = useState(id === 'tools' ? 2 : id === 'skills' ? 1 : 0)
  const [owner, setOwner] = useState('')
  const visibleSkills = data.skills.filter((s) => !owner || s.owner === owner)
  const ownerNames = new Map(
    data.roles.map((r) => [r.config.id, r.config.id + ' · ' + r.config.name.replace(/ Agent$/, '')]),
  )
  return (
    <>
      <Title name="工作空间" subtitle="管理公共业务资料和每个数字员工的工作资源">
        <button onClick={() => update('reload', {}, 'POST', '已重新扫描')}>
          <RefreshCw />
          重新扫描
        </button>
      </Title>
      <Tabs items={['企业资料', '技能 Skills', '工具 Tools', '员工工作空间']} value={tab} onChange={choose} />
      {tab === 0 ? (
        <Company />
      ) : tab === 1 ? (
        <div className="stack">
          <div className="row between skill-head">
            <select
              className="auto"
              aria-label="按技能归属筛选"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            >
              <option value="">全部技能</option>
              <option value="common">公共技能</option>
              {Array.from(ownerNames, ([k, name]) => (
                <option value={k} key={k}>
                  {name}
                </option>
              ))}
            </select>
            <small>共 {visibleSkills.length} 项技能</small>
          </div>
          {visibleSkills.map((s) => (
            <section className="panel pad stack skill-card" key={s.id}>
              <div className="row between skill-head">
                <div>
                  <div className="row skill-head">
                    <h3>{skillTitle(s)}</h3>
                    <span className="label">
                      {s.owner === 'common' ? '公共技能' : ownerNames.get(s.owner) || s.owner}
                    </span>
                    <Tag value={s.error ? '配置异常' : s.enabled ? '已启用' : '已停用'} />
                  </div>
                  <small>
                    {s.name} · v{s.version || '未知'}
                  </small>
                </div>
                <button
                  disabled={!!s.error}
                  onClick={() => update('skills/' + s.id, { enabled: !s.enabled }, 'PUT', '技能状态已更新')}
                >
                  {s.enabled ? '停用' : '启用'}
                </button>
              </div>
              <p>{s.error || s.description}</p>
              <SkillPreview skill={s} label="预览 SKILL.md" />
              <small>版本记录　{s.versions.join('　/　')}</small>
            </section>
          ))}
          {!visibleSkills.length && <Empty>该范围暂无技能</Empty>}
        </div>
      ) : tab === 2 ? (
        <div className="panel tablewrap">
          <table>
            <thead>
              <tr>
                {['业务工具', '所属模块', '状态', '权限', '调用', '操作'].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.tools.map((t) => {
                const calls = data.calls.filter((c) => c.tool === t.id)
                return (
                  <tr key={t.id}>
                    <td>
                      <b>{t.name}</b>
                      <small>{t.id}</small>
                    </td>
                    <td>{t.module}</td>
                    <td>
                      <Tag value={t.available ? '已接入' : '未接入'} />
                    </td>
                    <td>{t.access === 'write' ? '提交' : '只读'}</td>
                    <td>{calls.length}</td>
                    <td>
                      <button
                        className="link"
                        onClick={() =>
                          open(
                            <Modal title={t.name} wide>
                              <DataList
                                items={{
                                  标识: t.id,
                                  功能: t.description,
                                  授权岗位: t.roles,
                                  超时: t.timeout + ' ms',
                                }}
                              />
                              <details>
                                <summary>输入与输出格式</summary>
                                <pre>{JSON.stringify({ input: t.input, output: t.output }, null, 2)}</pre>
                              </details>
                              <h3>近期调用</h3>
                              {calls.map((c, i) => (
                                <button className="runpath" key={i} onClick={() => go(2, c.run_id)}>
                                  {date(c.created)} · {c.duration} ms · {c.success ? '成功' : c.error}
                                  <ChevronRight />
                                </button>
                              ))}
                              {!calls.length && <Empty>没有调用记录</Empty>}
                            </Modal>,
                          )
                        }
                      >
                        详情 <ChevronRight />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <small className="pad">调用统计取最近 200 次工具记录。</small>
        </div>
      ) : (
        <div className="grid">
          {data.roles.map((r) => (
            <button
              key={r.dir}
              className="panel rolepath"
              onClick={() => open(<RoleDialog agentId={r.config.id} initial={1} />)}
            >
              <FolderOpen />
              <div>
                <b>{r.config.name}</b>
                <small>{r.dir}</small>
              </div>
              <ChevronRight />
            </button>
          ))}
        </div>
      )}
    </>
  )
}
export function Settings() {
  const { data, update, toast, go } = useApp(),
    e = data.engine
  const [n, set] = useState(data.concurrency),
    [busy, spin] = useState(false)
  return (
    <>
      <Title name="系统设置" subtitle="仅适用于本机营销创意部" />
      <div className="settings">
        <section className="panel pad stack">
          <div className="row between">
            <h2 className="row">
              <Cpu />
              运行引擎
            </h2>
            <Tag value={e.available ? '已就绪' : '引擎不可用'} />
          </div>
          <DataList
            items={{
              主引擎: e.version,
              连接方式: e.auth,
              模型供应商: e.provider,
              默认模型: e.model,
              默认推理: e.effort || '由引擎决定',
              能力: e.features,
              安装路径: e.path,
              备用引擎: 'DSH · 预留，未接入',
            }}
          />
          <details>
            <summary>本机模型目录</summary>
            {e.models.map((m) => (
              <p key={m.id}>
                {m.id} · {m.efforts.join(' / ')}
              </p>
            ))}
            <small>目录仅反映 CLI 声明的能力，实际权限由当前连接决定。</small>
          </details>
          <p className="sub">沿用现有 CLI 登录。可在数字员工中单独设置模型。模型或供应商不匹配时停止运行。</p>
          <div className="row">
            <button
              disabled={busy}
              onClick={async () => {
                spin(true)
                await update('inspect', {}, 'POST', '检测完成')
                spin(false)
              }}
            >
              <RefreshCw className={busy ? 'spin' : ''} />
              重新检测
            </button>
            <button className="link" onClick={() => go(1)}>
              岗位设置
              <ArrowRight />
            </button>
          </div>
        </section>
        <div className="stack">
          <section className="panel pad stack">
            <h2>并发与预算</h2>
            <Field name="最大并发任务数">
              <select value={n} onChange={(ev) => set(+ev.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </Field>
            <p className="sub">每个运行使用独立进程。自动付费与定时执行均已关闭。未知费用不会按零计算。</p>
            <div>
              <button
                className="primary"
                disabled={n === data.concurrency}
                onClick={() => update('settings', { concurrency: n }, 'PUT', '并发设置已保存')}
              >
                保存设置
              </button>
            </div>
          </section>
          <section className="panel pad stack">
            <h2 className="row">
              <Database />
              数据备份
            </h2>
            <p className="sub">将企业资料版本、任务、运行事件、工具记录和创意库备份为本地 SQLite 文件。</p>
            <div>
              <button
                onClick={async () => {
                  const res = await update('backup')
                  if (res) toast('已备份至 ' + res.target)
                }}
              >
                <HardDrive />
                创建本地备份
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
