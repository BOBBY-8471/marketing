import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  LayoutDashboard,
  UsersRound,
  SquareTerminal,
  Lightbulb,
  History,
  FolderOpen,
  Settings2,
  PanelLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  ArrowRight,
  CalendarDays,
  Activity,
  CheckCheck,
  Search,
  Download,
  TriangleAlert,
  Cpu,
} from 'lucide-react'
import { type Snapshot, labels, pageSize, type CreativePage } from '../../shared/schema'
import {
  AppContext,
  request,
  pages,
  Title,
  RoleIcon,
  Tag,
  useApp,
  Empty,
  CreativeRow,
  Export,
  money,
  date,
  num,
  duration,
  live,
} from './ui'
import { Debug } from './Debug'
import { Agents, Settings, Workspace } from './Manage'
import './style.css'
const nav = [LayoutDashboard, UsersRound, SquareTerminal, Lightbulb, History, FolderOpen, Settings2]
const routes = ['home', 'agents', 'debug', 'library', 'history', 'workspace', 'settings']
function locationState() {
  const [page, id] = location.hash.slice(1).split('/')
  return { page: Math.max(0, routes.indexOf(page)), id: id || '' }
}
function App() {
  const [{ page, id }, route] = useState(locationState)
  const [compact, setCompact] = useState(window.innerWidth <= 820)
  const [data, set] = useState<Snapshot>()
  const [modal, open] = useState<ReactNode>(null)
  const [message, toast] = useState('')
  const [down, offline] = useState(false)
  const [loading, spin] = useState(false)
  const serial = useRef(0)
  useEffect(() => {
    const mq = window.matchMedia('(max-width:820px)')
    const onChange = () => setCompact(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  async function refresh() {
    const index = ++serial.current
    try {
      const s = await request<Snapshot>('state')
      if (index === serial.current) {
        set(s)
        offline(false)
      }
    } catch {
      offline(true)
    }
  }
  async function update(p: string, d: unknown = {}, method = 'POST', msg = '') {
    try {
      const val = await request(p, d, method)
      await refresh()
      if (msg) toast(msg)
      return val
    } catch (e) {
      toast((e as Error).message)
      return null
    }
  }
  function go(n: number, key = '') {
    open(null)
    if (innerWidth <= 820) setCompact(true)
    location.hash = routes[n] + (key ? '/' + key : '')
    route(locationState())
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const change = () => {
      route(locationState())
      open(null)
    }
    window.addEventListener('hashchange', change)
    void refresh()
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    const timer = setInterval(
      refresh,
      !data || data.engine.issue === '检测中' || data.runs.some(live) ? 2400 : 15000,
    )
    return () => clearInterval(timer)
  }, [data])
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => toast(''), 4500)
      return () => clearTimeout(timer)
    }
  }, [message])
  useEffect(() => {
    document.title = pages[page] + ' · 美号网创意部'
  }, [page])
  if (!data)
    return (
      <div className="boot">
        <img src="/logo.svg" />
        {down ? '无法连接本地服务，请检查启动窗口' : '正在读取工作空间…'}
        <button onClick={refresh}>重新连接</button>
      </div>
    )
  const { engine: e } = data
  return (
    <AppContext.Provider value={{ data, go, id, open, update, toast, refresh }}>
      <div className={'shell ' + (compact ? 'compact' : '')}>
        {!compact && <div className="shade" onClick={() => setCompact(true)} />}
        <aside>
          <div className="brand">
            <img src="/logo.svg" alt="" />
            <strong>美号网</strong>
            <span>V4.0</span>
          </div>
          <div className="navarea">
            {nav.map((Icon, i) => (
              <div key={i}>
                {[0, 3, 5].includes(i) && (
                  <div className="group">{i === 0 ? '工作台' : i === 3 ? '创意管理' : '配置管理'}</div>
                )}
                <button className={page === i ? 'selected' : ''} onClick={() => go(i)} title={pages[i]}>
                  <Icon />
                  <span>{pages[i]}</span>
                  {i === 2 && data.runs.some(live) && <i className="pulse" />}
                </button>
              </div>
            ))}
          </div>
          <button className="enginebox" onClick={() => go(6)} title="引擎状态">
            <div className="row">
              <Cpu />
              <b>Codex CLI</b>
              <i className={e.available ? 'pulse' : ''} />
            </div>
            <small>{e.available ? '引擎已就绪' : e.issue === '检测中' ? '正在检测' : '引擎不可用'}</small>
          </button>
        </aside>
        <div className="frame">
          <header>
            <div className="row">
              <button aria-label="切换导航" className="icon" onClick={() => setCompact(!compact)}>
                <PanelLeft />
              </button>
              <span className="crumb">营销创意部</span>
              <ChevronRight className="crumb" />
              <b>{pages[page]}</b>
            </div>
            <div className="row">
              <span className="online">
                <i className={down ? '' : 'pulse'} />
                {down ? '连接中断' : '本地服务正常'}
              </span>
              <button
                aria-label="刷新工作台"
                title="刷新工作台"
                className={'icon ' + (loading ? 'spin' : '')}
                onClick={async () => {
                  spin(true)
                  await refresh()
                  setTimeout(() => spin(false), 500)
                }}
              >
                <RefreshCw />
              </button>
              <span className="divider" />
              <button className="avatar" title="本地工作空间" onClick={() => go(5)}>
                美
              </button>
            </div>
          </header>
          <main>
            {down && <div className="alert">与本地服务的连接已中断，当前显示上次读取的数据。</div>}
            {data.errors.map((x) => (
              <p key={x} className="alert">
                {x}
              </p>
            ))}
            {!e.available && e.issue !== '检测中' && (
              <div className="alert row">
                <TriangleAlert />
                {e.issue}
                <button onClick={() => go(6)}>检查连接</button>
              </div>
            )}
            {
              [
                <Home />,
                <Agents />,
                <Debug key={id} />,
                <Library />,
                <HistoryPage key={id} />,
                <Workspace key={id} />,
                <Settings />,
              ][page]
            }
          </main>
        </div>
      </div>
      {modal}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </AppContext.Provider>
  )
}
function Home() {
  const {
    data: { runs, roles, creatives, creativeCount },
    go,
  } = useApp()
  const online = roles.filter((r) => ['可运行', '运行中', '运行失败'].includes(r.status))
  const metrics = [
    { text: '数字员工', value: roles.length, note: online.length + ' 位已接入', icon: UsersRound, to: 1 },
    {
      text: '运行任务',
      value: runs.length,
      note: runs.filter(live).length + ' 个进行中',
      icon: Activity,
      to: 4,
    },
    { text: '入库创意', value: creativeCount, note: '累计成果', icon: Lightbulb, to: 3 },
    {
      text: '已完成运行',
      value: runs.filter((r) => ['Completed', 'NoResult'].includes(r.status)).length,
      note: '',
      icon: CheckCheck,
      to: 4,
    },
  ]
  return (
    <>
      <Title name="工作概览">
        <span className="day">
          <CalendarDays />
          {new Date().toLocaleDateString('zh-CN', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            weekday: 'long',
          })}
        </span>
      </Title>
      <section className="hero">
        <div>
          <h2>今天想策划什么话题？</h2>
          <p>让话题营销 Agent 围绕手机靓号，探索新的创意角度。</p>
          <div className="row">
            <button className="primary" onClick={() => go(2, 'new')}>
              <Plus />
              新建任务
            </button>
            <button className="plain" onClick={() => go(1)}>
              查看数字员工
              <ArrowRight />
            </button>
          </div>
        </div>
      </section>
      <div className="metrics">
        {metrics.map(({ text, value, note, icon: Icon, to }, i) => (
          <button key={text} className="panel metric" onClick={() => go(to)}>
            <span className={'tile hue' + [0, 1, 3, 2][i]}>
              <Icon />
            </span>
            <div>
              <span>{text}</span>
              <div className="row">
                <strong>{value}</strong>
                <small>{note}</small>
              </div>
            </div>
          </button>
        ))}
      </div>
      <div className="overview">
        <section className="panel">
          <div className="head">
            <h2>最新创意</h2>
            <button className="link" onClick={() => go(3)}>
              查看全部
              <ArrowRight />
            </button>
          </div>
          {creatives.length ? (
            creatives.map((c) => <CreativeRow key={c.id} c={c} />)
          ) : (
            <Empty>提交后的创意会出现在这里</Empty>
          )}
        </section>
        <section className="panel">
          <div className="head">
            <h2>最近运行</h2>
            <button className="link" onClick={() => go(4)}>
              运行记录
              <ArrowRight />
            </button>
          </div>
          {runs.length ? (
            runs.slice(0, 4).map((r) => (
              <button key={r.id} className="recent" onClick={() => go(2, r.id)}>
                <div className="row between">
                  <div className="row">
                    <RoleIcon id={r.agent_id} />
                    <div>
                      <b>{r.config.name}</b>
                      <small>{date(r.created)}</small>
                    </div>
                  </div>
                  <Tag value={r.status} />
                </div>
                <p>{r.input.goal}</p>
                <div className="row between">
                  <small>
                    {duration(r)} · {r.amount} 条入库
                  </small>
                  <span className="link">
                    查看过程
                    <ChevronRight />
                  </span>
                </div>
              </button>
            ))
          ) : (
            <Empty>暂时没有运行记录</Empty>
          )}
          {!runs.slice(1).length && (
            <div className="guide">
              <b>可用数字员工</b>
              {online.length ? (
                online.map((r) => (
                  <button key={r.dir} className="row between" onClick={() => go(1, r.config.id)}>
                    <span className="row">
                      <RoleIcon id={r.config.id} />
                      {r.config.name}
                    </span>
                    <ChevronRight />
                  </button>
                ))
              ) : (
                <small>暂无可用岗位</small>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
function Library() {
  const { data, go } = useApp()
  const [q, search] = useState('')
  const [who, filter] = useState('')
  const [page, select] = useState(1)
  const [response, set] = useState<{ path: string; data: CreativePage }>()
  const [error, fail] = useState('')
  const params = new URLSearchParams({ ...(who && { agentId: who }), ...(q && { q }) }).toString()
  const path = 'creatives?page=' + page + '&' + params
  const result = response?.path === path ? response.data : undefined
  const delay = q ? 180 : 0
  useEffect(() => {
    let closed = false
    set(undefined)
    fail('')
    const timer = setTimeout(() => {
      request<CreativePage>(path)
        .then((data) => {
          if (!closed) set({ path, data })
        })
        .catch((e) => {
          if (!closed) fail(e.message)
        })
    }, delay)
    return () => {
      closed = true
      clearTimeout(timer)
    }
  }, [path, delay, data.creativeCount])
  const pages = Math.ceil((result?.total || 0) / pageSize)
  function turn(n: number) {
    select(n)
    window.scrollTo(0, 0)
  }
  return (
    <>
      <Title
        name="创意库"
        subtitle={
          (params && result ? '匹配 ' + result.total + ' 条 · ' : '') + '总库 ' + data.creativeCount + ' 条'
        }
      >
        <button
          disabled={!result?.total}
          onClick={() => {
            const link = document.createElement('a')
            link.href = '/api/creatives/export?' + params
            link.download = '美号网创意库.json'
            link.click()
          }}
          title="导出符合当前筛选条件的所有创意"
        >
          <Download />
          导出创意
        </button>
        <button className="primary" onClick={() => go(2, 'new')}>
          <Plus />
          新建任务
        </button>
      </Title>
      <div className="row filters">
        <label className="search">
          <Search />
          <input
            placeholder="搜索标题、正文或类型"
            maxLength={3000}
            value={q}
            onChange={(e) => {
              search(e.target.value)
              select(1)
            }}
          />
        </label>
        <select
          aria-label="筛选数字员工"
          value={who}
          onChange={(e) => {
            filter(e.target.value)
            select(1)
          }}
        >
          <option value="">总库 · 全部岗位</option>
          {data.roles.map((r) => (
            <option key={r.dir} value={r.config.id}>
              {r.config.id} · {r.config.name}（{r.total}）
            </option>
          ))}
        </select>
      </div>
      <section className="panel">
        {result?.items.length ? (
          result.items.map((c) => <CreativeRow key={c.id} c={c} />)
        ) : (
          <Empty>{error || (result ? '暂无匹配创意' : '正在读取创意…')}</Empty>
        )}
        {pages > 1 && (
          <div className="row between pad">
            <button disabled={page === 1} onClick={() => turn(page - 1)}>
              上一页
            </button>
            <small>
              第 {page} / {pages} 页
            </small>
            <button disabled={page >= pages} onClick={() => turn(page + 1)}>
              下一页
            </button>
          </div>
        )}
      </section>
    </>
  )
}
function HistoryPage() {
  const { data, go, id } = useApp()
  const [who, filter] = useState(id)
  const [status, choose] = useState('')
  const runs = data.runs.filter((r) => (!who || r.agent_id === who) && (!status || r.status === status))
  return (
    <>
      <Title name="运行记录" subtitle="查看每一次执行的输入、过程与实际用量">
        <button className="primary" onClick={() => go(2, 'new')}>
          <Plus />
          新建任务
        </button>
      </Title>
      <div className="row filters">
        <select aria-label="筛选员工" value={who} onChange={(e) => filter(e.target.value)}>
          <option value="">全部员工</option>
          {Array.from(
            new Set([...data.roles.map((r) => r.config.id), ...data.runs.map((r) => r.agent_id)]),
          ).map((x) => (
            <option value={x} key={x}>
              {x} {data.roles.find((r) => r.config.id === x)?.config.name}
            </option>
          ))}
        </select>
        <select aria-label="运行状态" value={status} onChange={(e) => choose(e.target.value)}>
          <option value="">全部状态</option>
          {Object.entries(labels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className="panel tablewrap">
        {runs.length ? (
          <table>
            <thead>
              <tr>
                {[
                  '数字员工 / 时间',
                  '运行状态',
                  '成果',
                  '耗时',
                  '输入 / 输出 tokens',
                  '模型费用',
                  '操作',
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.config.name}</b>
                    <small>{date(r.created)}</small>
                  </td>
                  <td>
                    <Tag value={r.status} />
                  </td>
                  <td>{r.amount} 条</td>
                  <td>{duration(r)}</td>
                  <td>
                    {num(r.usage.inputTokens)} / {num(r.usage.outputTokens)}
                  </td>
                  <td>{money(r.usage.modelCost)}</td>
                  <td>
                    <div className="row">
                      <button className="link" onClick={() => go(2, r.id)}>
                        详情
                      </button>
                      <Export id={r.id} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>没有符合条件的运行记录</Empty>
        )}
      </div>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
