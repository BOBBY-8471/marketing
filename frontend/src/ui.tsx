import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  X,
  Check,
  Copy,
  Download,
  Inbox,
  ChevronRight,
  ArrowUpRight,
  MessageCircleMore,
  Shapes,
  BookOpen,
  Palette,
  Flame,
  CalendarDays,
  Hash,
  BriefcaseBusiness,
  Recycle,
  type LucideIcon,
} from 'lucide-react'
import {
  active,
  labels,
  efforts,
  type Agent,
  type Entry,
  type Run,
  type Snapshot,
  type CreativePreview,
} from '../../shared/schema'
export const pages = ['工作概览', '数字员工', '运行调试', '创意库', '运行记录', '工作空间', '系统设置']
export type AppState = {
  data: Snapshot
  go: (page: number, id?: string) => void
  id: string
  open: (node: ReactNode) => void
  update: (p: string, d?: unknown, method?: string, msg?: string) => Promise<any>
  toast: (s: string) => void
  refresh: () => Promise<void>
}
export const AppContext = createContext<AppState>(null!)
export const useApp = () => useContext(AppContext)
export async function request<T = any>(path: string, data?: unknown, method?: string): Promise<T> {
  const res = await fetch('/api/' + path, {
    method: method || (data === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', 'X-Meihao': 'workspace' },
    body: data !== undefined ? JSON.stringify(data) : undefined,
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error || '请求失败')
  return result
}
export const date = (v?: string | null, timeOnly = false) =>
  !v
    ? '—'
    : new Date(v).toLocaleString('zh-CN', {
        ...(timeOnly ? {} : { month: '2-digit', day: '2-digit' }),
        hour: '2-digit',
        minute: '2-digit',
        second: timeOnly ? '2-digit' : undefined,
        hour12: false,
      })
export const duration = (r: Run) => {
  if (!r.started) return '—'
  const t = Math.max(
    0,
    Math.round(((r.ended ? Date.parse(r.ended) : Date.now()) - Date.parse(r.started)) / 1000),
  )
  return t >= 60 ? Math.floor(t / 60) + ' 分 ' + (t % 60) + ' 秒' : t + ' 秒'
}
export const num = (n?: number | null) => (n == null ? '未知' : n.toLocaleString('zh-CN'))
export const live = (r?: Run) => !!r && active.includes(r.status)
export const money = (n?: number | null) => (n == null ? '未知' : '¥' + n)
export const icons: LucideIcon[] = [
  MessageCircleMore,
  Shapes,
  BookOpen,
  Palette,
  Flame,
  CalendarDays,
  Hash,
  BriefcaseBusiness,
  Recycle,
]
export function RoleIcon({ id }: { id: string }) {
  const i = Number(id.slice(1)) - 1,
    Icon = icons[i] || Shapes
  return (
    <span className={'tile hue' + (i % 5)}>
      <Icon size={21} />
    </span>
  )
}
export function Tag({ value }: { value: string }) {
  const tone = ['可运行', '已就绪', 'Completed', '已接入', '已启用', '已入库'].includes(value)
    ? 'ok'
    : ['运行中', ...active].includes(value)
      ? 'live'
      : ['Failed', '配置异常', '引擎不可用', '运行失败', 'Timeout'].includes(value)
        ? 'bad'
        : ['Partial', 'BudgetStopped', 'Interrupted'].includes(value)
          ? 'warn'
          : ''
  return (
    <span className={'tag ' + tone}>
      <i />
      {labels[value] || value}
    </span>
  )
}
export function Modal({
  title,
  children,
  wide = false,
}: {
  title: string
  children: ReactNode
  wide?: boolean
}) {
  const { open } = useApp()
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') open(null)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) open(null)
      }}
    >
      <section className={'modal ' + (wide ? 'wide' : '')} role="dialog" aria-label={title} aria-modal="true">
        <div className="row between">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={() => open(null)}>
            <X />
          </button>
        </div>
        <div className="scroll">{children}</div>
      </section>
    </div>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={30} />
      {children}
    </div>
  )
}
export function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{name}</span>
      {children}
    </label>
  )
}
export function CheckBox({
  name,
  value,
  change,
  disabled = false,
}: {
  name: string
  value: boolean
  change: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={value} disabled={disabled} onChange={(e) => change(e.target.checked)} />
      {name}
    </label>
  )
}
export function Tabs({
  items,
  value,
  onChange,
}: {
  items: string[]
  value: number
  onChange: (i: number) => void
}) {
  return (
    <div className="tabs">
      {items.map((x, i) => (
        <button key={x} className={value === i ? 'chosen' : ''} onClick={() => onChange(i)}>
          {x}
        </button>
      ))}
    </div>
  )
}
export function DataList({ items }: { items: Record<string, unknown> }) {
  return (
    <dl>
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{(Array.isArray(v) ? v.join('、') : String(v ?? '')) || '无'}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Title({
  name,
  subtitle,
  children,
}: {
  name: string
  subtitle?: string
  children?: ReactNode
}) {
  return (
    <div className="row between title">
      <div>
        <h1>{name}</h1>
        {subtitle && <p className="sub">{subtitle}</p>}
      </div>
      <div className="row">{children}</div>
    </div>
  )
}
export function Export({ id }: { id: string }) {
  return (
    <a className="button" href={'/api/runs/' + id + '/export'} download>
      <Download />
      导出报告
    </a>
  )
}
export function download(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export function Creative({ c }: { c: Entry }) {
  const { toast, go } = useApp()
  const [copied, set] = useState(false)
  return (
    <article className="creative">
      <div className="row between">
        <span className="label">{c.creativeType}</span>
        <small>{date(c.created)}</small>
      </div>
      <h3>{c.title}</h3>
      <p className="body">{c.body}</p>
      <details>
        <summary>营销策划与制作建议</summary>
        <DataList
          items={{
            目标客户: c.audience,
            营销目的: c.marketingPurpose,
            创意机制: c.mechanism,
            核心构思: c.brief.concept,
            策划与制作: c.brief.plan,
            读者反应: c.brief.action,
            商品依赖: c.productDependency,
            [c.logic ? '选号需求与跟进' : '商品匹配']: c.brief.match,
          }}
        />
      </details>
      <details>
        <summary>自检与来源</summary>
        <DataList
          items={{
            创作来源: c.sourceType,
            创作假设: c.brief.assumption,
            ...(c.logic && {
              消费动机: c.logic.motive,
              核心取舍: c.logic.conflict,
              转折或发现: c.logic.turningPoint,
              最终启发: c.logic.outcome,
              ...(c.logic.prop && { 表现道具: c.logic.prop }),
            }),
            实质差异: c.brief.difference,
            亮点: c.selfReview.strengths,
            局限: c.selfReview.weaknesses,
            风险: c.selfReview.risks,
            资料来源: c.sourceRefs,
            商品引用: c.productRefs,
            原始创意: c.parentCreativeIds,
            数字员工: c.agentId,
            创意编号: c.id,
            创意版本: c.version,
          }}
        />
        <button className="link" onClick={() => go(2, c.run_id)}>
          查看本次运行 <ArrowUpRight />
        </button>
      </details>
      <div className="row between">
        <Tag value="已入库" />
        <div className="row">
          <button
            className="link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(c.title + '\n\n' + c.body)
                set(true)
                setTimeout(() => set(false), 1500)
              } catch {
                toast('剪贴板不可用，请选中正文复制')
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? '已复制' : '复制文案'}
          </button>
          <button
            aria-label="导出这条创意"
            title="导出这条创意"
            className="icon"
            onClick={() => download(c.title, c)}
          >
            <Download />
          </button>
        </div>
      </div>
    </article>
  )
}
function CreativeDetails({ id }: { id: string }) {
  const [item, set] = useState<Entry>()
  const [error, fail] = useState('')
  useEffect(() => {
    let closed = false
    request<Entry>('creatives/' + encodeURIComponent(id))
      .then((c) => {
        if (!closed) set(c)
      })
      .catch((e) => {
        if (!closed) fail(e.message)
      })
    return () => {
      closed = true
    }
  }, [id])
  return item ? <Creative c={item} /> : <Empty>{error || '正在读取创意…'}</Empty>
}
export function CreativeRow({ c }: { c: CreativePreview }) {
  const { open } = useApp()
  return (
    <button
      className="entry"
      onClick={() =>
        open(
          <Modal title="创意详情">
            <CreativeDetails id={c.id} />
          </Modal>,
        )
      }
    >
      <div className="row">
        <span className="label">{c.creativeType}</span>
        <small>{c.agentId}</small>
        <small>{date(c.created)}</small>
      </div>
      <h3>{c.title}</h3>
      <p>{c.body}</p>
      <ChevronRight />
    </button>
  )
}
export function RuntimeFields({
  runtime: r,
  set,
  details = false,
}: {
  runtime: Agent['runtime']
  set: (r: Agent['runtime']) => void
  details?: boolean
}) {
  const {
    data: { engine: e },
  } = useApp()
  const options = e.models.find((m) => m.id === (r.model || e.model))?.efforts || efforts
  return (
    <>
      <div className="pair">
        <Field name="运行引擎">
          <select
            value={r.harness}
            onChange={(ev) => set({ ...r, harness: ev.target.value as 'codex' | 'dsh' })}
          >
            <option value="codex">Codex CLI</option>
            <option value="dsh" disabled>
              DSH（预留）
            </option>
          </select>
        </Field>
        <Field name="推理强度">
          <select
            value={r.reasoningEffort ?? ''}
            onChange={(ev) => set({ ...r, reasoningEffort: (ev.target.value as any) || null })}
          >
            <option value="">跟随引擎</option>
            {options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field name="模型">
        <select
          value={r.model || ''}
          onChange={(ev) => set({ ...r, model: ev.target.value || null, reasoningEffort: null })}
        >
          <option value="">默认 · {e.model || '跟随本机'}</option>
          {e.models.map((x) => (
            <option key={x.id}>{x.id}</option>
          ))}
        </select>
      </Field>
      {details && <Budget r={r} set={set} />}
    </>
  )
}
export function Budget({ r, set }: { r: Agent['runtime']; set: (r: Agent['runtime']) => void }) {
  return (
    <>
      <div className="pair">
        <Field name="超时（秒）">
          <input
            type="number"
            min={10}
            max={7200}
            value={r.timeoutSeconds || ''}
            onChange={(e) => set({ ...r, timeoutSeconds: +e.target.value })}
          />
        </Field>
        <Field name="预算上限（元）">
          <input
            type="number"
            placeholder="未设置"
            min=".01"
            step=".01"
            value={r.maxCostCny ?? ''}
            onChange={(e) => set({ ...r, maxCostCny: +e.target.value || null })}
          />
        </Field>
      </div>
      <small>本机连接无法实时核价。设置金额上限将阻止付费调用。输出上限由引擎管理。</small>
    </>
  )
}
