import { useEffect, useState, useRef } from 'react'
import { Play, Square, Plus, Clock3, SlidersHorizontal, RefreshCw, LoaderCircle } from 'lucide-react'
import {
  useKinds,
  defaultWebSearch,
  webLabels,
  type Detail,
  type Original,
  type Task,
  type TaskRequest,
  type Run,
  type EventLine,
} from '../../shared/schema'
import { defaultAudience, goalFor, beijingDate, daysSince } from '../../shared/roleTasks'
import {
  useApp,
  request,
  Title,
  Tag,
  Empty,
  DataList,
  Field,
  CheckBox,
  Creative,
  RuntimeFields,
  Budget,
  Export,
  live,
  num,
  money,
  duration,
  date,
} from './ui'
export function Debug() {
  const { data, go, id } = useApp()
  const selected = id ? data.runs.find((r) => r.id === id) : data.runs.find(live) || data.runs[0]
  const target = selected?.id
  const [d, set] = useState<Detail>()
  const [lost, lose] = useState(false)
  const [, clock] = useState(0)
  const log = useRef<HTMLDivElement>(null)
  const { refresh } = useApp()
  useEffect(() => {
    if (!target) return
    let stop = false,
      es: EventSource | undefined,
      index = 0
    async function load() {
      const n = ++index
      try {
        const res = await request<Detail>('runs/' + target)
        if (!stop && n === index) {
          set(res)
          lose(false)
        }
        return res
      } catch {
        if (!stop) lose(true)
      }
    }
    load().then((initial) => {
      if (!initial || !live(initial.run) || stop) return
      es = new EventSource('/api/runs/' + target + '/events?after=' + (initial.events.at(-1)?.seq || 0))
      es.onmessage = (e) => {
        const event: EventLine = JSON.parse(e.data)
        set((old) =>
          old && !old.events.some((x) => x.seq === event.seq)
            ? { ...old, events: [...old.events, event] }
            : old,
        )
        if (
          [
            'draft.saved',
            'creative.saved',
            'harness.started',
            'usage.updated',
            'validation.failed',
            'tool.finished',
          ].includes(event.type)
        ) {
          void load()
          if (event.type === 'creative.saved') void refresh()
        }
      }
      es.onopen = () => lose(false)
      es.onerror = () => lose(true)
      es.addEventListener('end', () => {
        es?.close()
        void load()
        void refresh()
      })
    })
    const t = setInterval(() => {
      if (live(selected)) clock((v) => v + 1)
    }, 1000)
    return () => {
      stop = true
      es?.close()
      clearInterval(t)
    }
  }, [target, selected?.status])
  useEffect(() => {
    if (live(d?.run) && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [d?.events.length])
  const run = d?.run || selected
  const running = live(run)
  const [busy, wait] = useState(false)
  const { update } = useApp()
  async function act(path: string, input: Task | {} = {}) {
    if (busy) return
    wait(true)
    const r: Run = await update(path, input)
    if (r) {
      if (path.endsWith('cancel')) set(await request<Detail>('runs/' + r.id))
      else go(2, r.id)
    }
    wait(false)
  }
  const agent =
    data.roles.find((r) => r.config.id === (id.startsWith('A') ? id : 'A01'))?.config || data.roles[0]?.config
  return (
    <>
      <Title
        name="运行调试"
        subtitle={run ? '查看任务过程与已保存成果' : '选择数字员工，确认任务内容和本次运行权限'}
      >
        {run && (
          <>
            <Export id={run.id} />
            <button className="primary" onClick={() => go(2, 'new')}>
              <Plus />
              新建任务
            </button>
          </>
        )}
      </Title>
      {!run ? (
        agent ? (
          <Config initial={agent.id} submit={(t) => act('runs', t)} busy={busy} />
        ) : (
          <Empty>没有已注册的岗位</Empty>
        )
      ) : (
        <div className="debug">
          <section className="panel">
            <div className="head">
              <h2>任务配置</h2>
              <SlidersHorizontal />
            </div>
            <div className="pad stack">
              <div className="row between">
                <b>{run.config.name}</b>
                <span className="label">{run.agent_id}</span>
              </div>
              <p className="body">{run.input.goal}</p>
              <DataList
                items={{
                  数量上限: run.input.count + ' 条',
                  ...(run.input.reuse && {
                    原作版本: run.input.reuse.creativeId + ' · v' + run.input.reuse.version,
                    实际使用: run.input.reuse.date + ' · ' + run.input.reuse.kind,
                    使用凭据: run.input.reuse.evidence,
                  }),
                  目标客户: run.input.audience || '自主判断',
                  营销目的: run.input.purpose || '自主判断',
                  创意方向: run.input.direction || '自主判断',
                  临时要求: run.input.extra,
                  联网权限: webLabels[run.input.web],
                  历史创意: run.input.history ? '允许' : '禁止',
                  测试参考: run.input.sample ? '开启' : '关闭',
                  商品查询: run.input.products ? '请求开启（未接入）' : '关闭',
                  人工反馈: run.input.feedback ? '请求开启（未接入）' : '关闭',
                  企业资料: 'v' + run.profile,
                  运行引擎: run.version,
                  供应商: run.provider,
                  运行模型: run.model,
                  推理强度: run.config.runtime.reasoningEffort || '跟随引擎',
                  任务超时: run.config.runtime.timeoutSeconds + ' 秒',
                  金额上限: run.config.runtime.maxCostCny ?? '未设置',
                }}
              />
              {!running && (
                <>
                  {run.agent_id === 'A09' && !run.input.reuse ? (
                    <button className="primary" onClick={() => go(2, 'A09')}>
                      选择原作再运行
                    </button>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => act('runs/' + run.id + '/retry')}
                    >
                      <RefreshCw />
                      重新运行
                    </button>
                  )}
                  {['Partial', 'Interrupted', 'Failed', 'Timeout', 'Cancelled', 'BudgetStopped'].includes(
                    run.status,
                  ) && (
                    <button disabled={busy} onClick={() => act('runs/' + run.id + '/resume')}>
                      继续未完成部分
                    </button>
                  )}
                  <small>沿用任务要求和当前岗位设置，创建新运行。调用可能产生费用。</small>
                </>
              )}
            </div>
          </section>
          <section className="panel process">
            <div className="head">
              <h2>运行过程</h2>
              <Tag value={run.status} />
            </div>
            <div className="pad summary">
              <div className="row between">
                <span className="row">
                  <Clock3 />
                  {duration(run)}
                </span>
                <small>模型费用 {money(run.usage.modelCost)}</small>
              </div>
              <details>
                <summary>
                  累计输入 {num(run.usage.inputTokens)} · 输出 {num(run.usage.outputTokens)} tokens
                </summary>
                <DataList
                  items={{
                    推理用量: num(run.usage.reasoningOutputTokens),
                    缓存输入: num(run.usage.cachedInputTokens),
                    未缓存输入: num(d?.metrics.uncachedInput),
                    每条平均输入: run.amount ? num(d?.metrics.inputPerEntry) : '尚无入库成果',
                    最近输入增量: num(run.usage.lastInputDelta),
                    峰值输入增量: num(run.usage.peakInputDelta),
                    上下文容量: num(run.usage.modelContextWindow),
                    输出上限: '由引擎管理',
                    工具费用: money(run.usage.toolCost),
                    订阅额度: run.usage.quota ?? '未知',
                    任务编号: run.task_id,
                    运行编号: run.id,
                    工作目录: run.workdir,
                  }}
                />
                <small>
                  每条平均输入按本次入库数量计算。输入增量取两次用量更新之间的差值，首次从零起算，无法据此判断单次请求大小。
                </small>
              </details>
              {d && (
                <details>
                  <summary>
                    业务工具 {num(d.metrics.calls)} 次 ·{' '}
                    {d.metrics.responseBytes == null
                      ? '返回大小未知'
                      : '返回 ' + num(d.metrics.responseBytes) + ' 字节'}
                  </summary>
                  <DataList
                    items={{
                      历史返回条数: num(d.metrics.historyRows),
                      空检索次数: num(d.metrics.emptySearches),
                    }}
                  />
                  <small>
                    按工具返回的 JSON 统计，含重复命中，空检索只计成功调用。旧记录未采集的数据标为未知。
                  </small>
                </details>
              )}
            </div>
            {run.status === 'Pending' && (
              <p className="queue-note">
                已加入队列，当前最多同时运行 {data.concurrency} 个任务。有空位时按创建顺序启动。
              </p>
            )}
            {lost && <p className="alert">事件流连接中断，正在重连</p>}
            {running && (
              <div className="stop">
                <button className="danger" disabled={busy} onClick={() => act('runs/' + run.id + '/cancel')}>
                  <Square />
                  取消任务
                </button>
              </div>
            )}
            {run.reason && <p className="alert">{run.reason}</p>}
            <div className="timeline" ref={log}>
              {d?.events.map((e) => (
                <div
                  className={
                    'event ' +
                    (e.type.includes('failed')
                      ? 'error'
                      : e.type === 'creative.saved' || e.type === 'task.completed'
                        ? 'saved'
                        : '')
                  }
                  key={e.seq}
                  title={e.type}
                >
                  <i />
                  <time>{date(e.time, true)}</time>
                  <span>{e.message}</span>
                </div>
              ))}
              {running && (
                <small className="row">
                  <LoaderCircle className="spin" />
                  正在执行
                </small>
              )}
            </div>
            {!!d?.files.length && (
              <details className="pad">
                <summary>本次装载的文件（{d.files.length}）</summary>
                <pre>{d.files.join('\n')}</pre>
              </details>
            )}
          </section>
          <section className="panel">
            <div className="head">
              <h2>成果预览</h2>
              <span className="label">{run?.amount || 0} 条</span>
            </div>
            <div className="results">
              {d?.creatives.length ? (
                d.creatives.map((c) => <Creative key={c.id} c={c} />)
              ) : (
                <Empty>
                  {run?.status === 'NoResult'
                    ? run.reason ||
                      d?.events.findLast((e) => e.type === 'agent.message')?.message ||
                      '本次没有合适的创意'
                    : '创意通过校验后将逐条显示'}
                </Empty>
              )}
              {d?.drafts
                .filter((x) => x.error)
                .map((x) => (
                  <details className="pad" key={x.id}>
                    <summary>校验未通过的草稿 · {date(x.created, true)}</summary>
                    <p className="alert">{x.error}</p>
                    <pre>{JSON.stringify(JSON.parse(x.payload), null, 2)}</pre>
                  </details>
                ))}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
function Config({ initial, submit, busy }: { initial: string; submit: (t: Task) => void; busy: boolean }) {
  const { data } = useApp()
  const byId = (agentId: string) => data.roles.find((r) => r.config.id === agentId)!
  const [draft, set] = useState<TaskRequest>({
    agentId: initial,
    goal: goalFor(initial),
    count: 3,
    audience: defaultAudience,
    purpose: '',
    direction: '',
    extra: '',
    products: false,
    history: true,
    feedback: false,
    sample: false,
    runtime: byId(initial).config.runtime,
  })
  const role = byId(draft.agentId)
  const [originals, setOriginals] = useState<Original[]>([])
  const [sourceError, sourceFail] = useState('')
  const canReuse =
    draft.agentId === 'A09' &&
    draft.history &&
    role?.config.capabilities.creativeAccess === 'read' &&
    ['get_creative', 'get_used_creatives'].every((k) => role.config.tools.includes(k))
  useEffect(() => {
    if (!canReuse) return
    let closed = false
    sourceFail('')
    request<Original[]>('creatives/originals')
      .then((rows) => {
        if (!closed) setOriginals(rows)
      })
      .catch((e) => {
        if (!closed) sourceFail(e.message)
      })
    return () => {
      closed = true
    }
  }, [canReuse, data.creativeCount])
  const change = (patch: Partial<TaskRequest>) => set({ ...draft, ...patch })
  if (!role) return <Empty>岗位已移除</Empty>
  const defaultWeb = defaultWebSearch(role.config, data.engine)
  const canSearch = defaultWeb !== 'disabled'
  const t: Task = { ...draft, web: canSearch ? (draft.web ?? defaultWeb) : 'disabled' }
  const active = data.runs.filter(live)
  const waiting = active.filter((r) => r.status === 'Pending').length
  const selectedSource = t.reuse && originals.find((c) => c.id === t.reuse?.creativeId)
  const cooldown = t.reuse?.date ? (role.config.cooldownDays ?? 21) - daysSince(t.reuse.date) : 0
  return (
    <form
      className="task-form"
      onSubmit={(e) => {
        e.preventDefault()
        submit(t)
      }}
    >
      <section className="panel pad stack">
        <div className="head">
          <h2>任务配置</h2>
          <span className="label">{t.agentId}</span>
        </div>
        <Field name="数字员工">
          <select
            value={t.agentId}
            onChange={(e) =>
              change({
                agentId: e.target.value,
                runtime: byId(e.target.value).config.runtime,
                web: undefined,
                goal: t.goal === goalFor(t.agentId) ? goalFor(e.target.value) : t.goal,
                reuse: undefined,
                sample: false,
              })
            }
          >
            {data.roles.map((r) => (
              <option
                value={r.config.id}
                key={r.dir}
                disabled={r.config.implementationStatus === 'skeleton' || !r.config.enabled || !!r.error}
              >
                {r.config.id} · {r.config.name}
                {r.config.implementationStatus === 'skeleton' ? '（待开发）' : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field name="任务要求">
          <textarea
            rows={6}
            required
            maxLength={5000}
            value={t.goal}
            onChange={(e) => change({ goal: e.target.value })}
          />
        </Field>
        <small>成稿保存在创意库。「复制文案」只复制标题和正文，营销策划与制作建议可单独展开。</small>
        {t.agentId === 'A09' && (
          <div className="stack role-input">
            <Field name="已实际使用的原作">
              <select
                value={t.reuse?.creativeId || ''}
                disabled={!canReuse}
                onChange={(e) => {
                  const source = originals.find((c) => c.id === e.target.value)
                  change({
                    reuse: source
                      ? {
                          creativeId: source.id,
                          version: source.version,
                          kind: '图文制作',
                          date: '',
                          evidence: '',
                        }
                      : undefined,
                  })
                }}
              >
                <option value="">未指定原作</option>
                {canReuse &&
                  originals.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} · v{c.version}
                    </option>
                  ))}
              </select>
            </Field>
            {canReuse && sourceError && <small role="alert">{sourceError}</small>}
            {!canReuse ? (
              <small>请选择读取历史创意，并在岗位配置中开放创意详情和使用记录。</small>
            ) : !t.reuse ? (
              <small>只有入库或采纳记录还不够。未选原作时会返回零条，不调用模型。</small>
            ) : (
              <>
                <p className="sub">
                  {selectedSource?.title} · v{t.reuse.version}
                </p>
                <Field name="使用方式">
                  <select
                    value={t.reuse.kind}
                    onChange={(e) =>
                      change({ reuse: { ...t.reuse!, kind: e.target.value as (typeof useKinds)[number] } })
                    }
                  >
                    {useKinds.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </Field>
                <Field name="最近使用日期（北京时间）">
                  <input
                    type="date"
                    required
                    min={selectedSource && beijingDate(Date.parse(selectedSource.created))}
                    max={beijingDate()}
                    value={t.reuse.date}
                    onChange={(e) => change({ reuse: { ...t.reuse!, date: e.target.value } })}
                  />
                </Field>
                {cooldown > 0 && (
                  <small>距建议间隔还差 {cooldown} 天。如需提前再开发，请在任务要求里说明理由。</small>
                )}
                <Field name="实际使用凭据">
                  <textarea
                    rows={3}
                    required
                    value={t.reuse.evidence}
                    maxLength={500}
                    placeholder="请填作品编号、制作记录或发布出处，勿含客户隐私。"
                    onChange={(e) => change({ reuse: { ...t.reuse!, evidence: e.target.value } })}
                  />
                </Field>
                <small>请确认原作允许复用。凭据随本次任务保存，未接入外部发布平台。</small>
              </>
            )}
          </div>
        )}
        {(t.agentId === 'A05' || t.agentId === 'A06') && (
          <div className="stack role-input">
            <small>
              {t.agentId === 'A06'
                ? '北京时间备稿范围为 ' +
                  beijingDate(Date.now(), 1) +
                  ' 至 ' +
                  beijingDate(Date.now(), Math.min(7, role.config.lookaheadDays ?? 7)) +
                  '，节日当天仅复核。'
                : '热点需要可查阅的原文和最新进展。'}
              {t.web === 'disabled'
                ? '当前禁止联网，请在任务要求里补充' +
                  (t.agentId === 'A06' ? '节点、日期及依据。' : '原文、出处和日期。') +
                  '缺少依据时可能返回零条。'
                : '已允许本次任务联网核实来源。'}
            </small>
            {t.web === 'disabled' && canSearch && (
              <button type="button" onClick={() => change({ web: 'live' })}>
                本次允许实时搜索
              </button>
            )}
          </div>
        )}
        <Field name="目标客户">
          <input
            value={t.audience}
            placeholder="自主判断"
            onChange={(e) => change({ audience: e.target.value })}
          />
        </Field>
        <details>
          <summary>营销目的、方向与临时要求</summary>
          <div className="stack">
            {(['purpose', 'direction', 'extra'] as const).map((k, i) => (
              <Field key={k} name={['营销目的', '创意方向', '临时要求'][i]}>
                <textarea
                  rows={2}
                  placeholder="自主判断"
                  maxLength={600}
                  value={t[k]}
                  onChange={(e) => change({ [k]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </details>
      </section>
      <section className="panel pad stack">
        <div className="head">
          <h2>运行设置</h2>
          <SlidersHorizontal />
        </div>
        <RuntimeFields runtime={t.runtime!} set={(runtime) => change({ runtime })} />

        <div className="pair">
          <Field name="生产数量">
            <input
              required
              type="number"
              min="1"
              max="20"
              value={t.count || ''}
              onChange={(e) => change({ count: +e.target.value })}
            />
          </Field>
          <Field name="联网策略">
            <select value={t.web} onChange={(e) => change({ web: e.target.value as Task['web'] })}>
              {Object.entries(webLabels).map(([value, label]) => (
                <option key={value} value={value} disabled={!canSearch && value !== 'disabled'}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <details>
          <summary>资料权限与运行预算</summary>
          <div className="stack">
            <CheckBox
              name="读取历史创意"
              value={t.history}
              change={(history) =>
                change({ history, sample: t.sample && history, reuse: history ? t.reuse : undefined })
              }
            />
            <CheckBox
              name="附带测试参考（不计入创意库）"
              value={t.sample}
              disabled={!t.history || t.agentId === 'A09'}
              change={(sample) => change({ sample })}
            />
            <CheckBox
              name="查询商品（未接入）"
              value={t.products}
              disabled
              change={(products) => change({ products })}
            />
            <CheckBox
              name="人工反馈（未接入）"
              value={t.feedback}
              disabled
              change={(feedback) => change({ feedback })}
            />
            <Budget r={t.runtime!} set={(runtime) => change({ runtime })} />
          </div>
        </details>
        <div className="queue-note">
          <b>同时运行上限 {data.concurrency} 个</b>
          <p>
            {active.length - waiting} 个执行中 · {waiting} 个排队中
          </p>
          {active.length >= data.concurrency && <p>新任务将按顺序排队，有空位时自动开始。</p>}
        </div>
        <small>
          {t.agentId === 'A09' && !t.reuse
            ? '未指定原作，仅执行本地检查'
            : data.engine.provider + ' · ' + data.engine.auth + ' · 本次执行可能产生费用'}
        </small>
        <button
          className="primary"
          disabled={
            busy ||
            !role.config.enabled ||
            role.config.implementationStatus === 'skeleton' ||
            !!role.error ||
            !data.engine.available
          }
        >
          <Play />
          开始运行
        </button>
      </section>
    </form>
  )
}
