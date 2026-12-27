import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { appendFileSync } from 'node:fs'
import { Store, uid, now, mask, safe, json, files } from '../database/db'
import { Registry } from '../agents/registry'
import { Codex, unavailable, cleanError, type Harness } from '../harness/codex'
import { prepare } from '../workspace/prepare'
import { usedCreative } from '../tools/reuse'
import { gateway, syncOutputs } from '../tools/gateway'
import {
  taskRequest,
  defaultWebSearch,
  type Task,
  active,
  labels,
  type Run,
  type EngineInfo,
  type Snapshot,
  type Detail,
  type RunMetrics,
} from '../../../shared/schema'
export class Manager {
  registry: Registry
  engine: EngineInfo = unavailable('检测中')
  harness: Harness
  bus = new EventEmitter()
  running = new Map<string, AbortController>()
  stopped = false
  constructor(
    public db: Store,
    harness?: Harness,
  ) {
    db.claimRuntime()
    this.registry = new Registry(db)
    this.harness = harness || new Codex(join(db.home, 'probe'))
    this.bus.setMaxListeners(0)
    for (const r of db.runs().filter((r) => active.includes(r.status)))
      this.finish(r.id, 'Interrupted', '服务在上次运行期间退出，需人工确认后继续')
  }
  async inspect() {
    this.engine = await this.harness.inspect()
    this.db.exec("INSERT OR REPLACE INTO harness_configs VALUES('codex',?)", json(this.engine))
    return this.engine
  }
  emit(id: string, type: string, message: string) {
    const time = now(),
      txt = mask(message).slice(0, 1600)
    const seq = Number(
      this.db.exec('INSERT INTO task_events(run_id,time,type,message) VALUES(?,?,?,?)', id, time, type, txt)
        .lastInsertRowid,
    )
    const item = { seq, time, run_id: id, type, message: txt }
    try {
      appendFileSync(join(this.db.home, 'logs', id + '.jsonl'), json(item) + '\n')
    } catch {
      /* SQLite is authoritative. */
    }
    this.bus.emit(id, item)
  }
  finish(id: string, status: string, reason: string = '') {
    const r = this.db.run(id)
    if (!active.includes(r.status)) return
    const cause = status
    if (r.amount && status !== 'Completed') status = 'Partial'
    if (!r.amount && status === 'Completed') status = 'NoResult'
    this.db.exec(
      'UPDATE task_runs SET status=?,reason=?,ended=? WHERE id=?',
      status,
      reason || null,
      now(),
      id,
    )
    this.emit(
      id,
      cause === 'Cancelled'
        ? 'task.cancelled'
        : ['Completed', 'NoResult'].includes(status)
          ? 'task.completed'
          : 'task.failed',
      labels[status] + ' · 已保存 ' + r.amount + ' 条' + (reason ? ' · ' + reason : ''),
    )
  }
  create(input: unknown, previous?: Run, resume = false) {
    if (this.stopped) throw Error('服务正在关闭')
    const request = taskRequest.parse(input)
    safe(json(request))
    const role = this.registry.get(request.agentId)
    const a = structuredClone(role.config)
    const t: Task = {
      ...request,
      web: request.web ?? previous?.input.web ?? defaultWebSearch(a, this.engine),
    }
    if (previous && (previous.agent_id !== a.id || active.includes(previous.status)))
      throw Error('请先结束原运行')
    if (role.error || !a.enabled || a.implementationStatus === 'skeleton')
      throw Error(role.error || '此岗位尚未开放运行')
    if (t.reuse) usedCreative(this.db, a, t)
    if (t.runtime) a.runtime = t.runtime
    if (a.runtime.harness !== 'codex') throw Error('DSH 尚未接入')
    const eng = this.engine
    if (!eng.available) throw Error(eng.issue)
    if (t.web !== 'disabled' && a.capabilities.webSearch === 'disabled') throw Error('该岗位未获联网权限')
    if (t.web !== 'disabled' && !eng.features.includes('联网搜索')) throw Error('当前引擎不支持联网搜索')
    if (t.sample && !t.history) throw Error('开启测试参考需要历史查询权限')
    const model = a.runtime.model || eng.model
    const m = eng.models.find((x) => x.id === model)
    if (model !== eng.model && !m) throw Error('当前 CLI 目录没有该模型')
    if (a.runtime.reasoningEffort && m && !m.efforts.includes(a.runtime.reasoningEffort))
      throw Error('该模型不支持所选推理强度')
    const id = uid('run'),
      taskId = previous?.task_id || uid('task'),
      created = now()
    const workdir = join(this.db.home, 'runs', id)
    const count =
      resume && previous
        ? this.db.get(
            'SELECT COUNT(*) n FROM creatives c JOIN task_runs r ON c.run_id=r.id WHERE r.task_id=?',
            taskId,
          ).n
        : 0
    if (count >= t.count) throw Error('已有成果已达到目标，无需恢复')
    this.db.tx(() => {
      if (!previous)
        this.db.exec(
          'INSERT INTO tasks(id,agent_id,created,input) VALUES(?,?,?,?)',
          taskId,
          a.id,
          created,
          json(t),
        )
      this.db.exec(
        'INSERT INTO task_runs(id,task_id,previous,status,created,profile,config,provider,model,workdir,version) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        id,
        taskId,
        previous?.id || null,
        'Pending',
        created,
        this.db.profile().version,
        json(a),
        eng.provider,
        model,
        workdir,
        eng.version,
      )
      this.db.exec(
        'UPDATE task_runs SET input_snapshot=? WHERE id=?',
        json({ ...t, count: t.count - count, runtime: a.runtime }),
        id,
      )
    })
    this.emit(
      id,
      'task.created',
      resume ? '恢复任务，保留 ' + count + ' 条已有成果' : '创建' + a.name + '任务',
    )
    queueMicrotask(() => this.pump())
    return this.db.run(id)
  }
  repeat(id: string, resume: boolean) {
    const prev = this.db.run(id)
    if (this.engine.provider !== prev.provider) throw Error('供应商已变化，请在调试页确认后新建任务')
    if (
      this.db.get(
        "SELECT id FROM task_runs WHERE task_id=? AND status IN ('Pending','Preparing','Running')",
        prev.task_id,
      )
    )
      throw Error('同一任务已有运行进行中')
    const original = JSON.parse(this.db.get('SELECT input FROM tasks WHERE id=?', prev.task_id).input)
    const settings = this.registry.get(prev.agent_id).config.runtime
    if (prev.config.runtime.maxCostCny !== null && settings.maxCostCny === null)
      throw Error('原运行设有金额上限，请在新建任务中确认预算')
    return this.create({ ...original, runtime: undefined }, prev, resume)
  }
  pump() {
    if (this.stopped) return
    while (this.running.size < this.db.concurrency) {
      const next = this.db.get("SELECT id FROM task_runs WHERE status='Pending' ORDER BY rowid LIMIT 1")
      if (!next) break
      const ctrl = new AbortController()
      this.running.set(next.id, ctrl)
      this.db.exec("UPDATE task_runs SET status='Preparing',started=? WHERE id=?", now(), next.id)
      void this.execute(next.id, ctrl).finally(() => {
        this.running.delete(next.id)
        this.pump()
      })
    }
  }
  async execute(id: string, controller: AbortController) {
    const r = this.db.run(id),
      event = (type: string, message: string) => this.emit(id, type, message)
    const { signal } = controller
    const timer = setTimeout(() => controller.abort('Timeout'), r.config.runtime.timeoutSeconds * 1000)
    try {
      if (r.config.runtime.maxCostCny !== null) {
        this.finish(id, 'BudgetStopped', '当前连接无法核实人民币用量，预算保护已阻止模型调用')
        return
      }
      const current = this.registry.get(r.agent_id)
      if (
        !current.config.enabled ||
        current.error ||
        json(current.config) !== json({ ...r.config, runtime: current.config.runtime })
      )
        throw Error('岗位或授权在排队期间发生变化，请核对配置后重新执行')
      const w = prepare(this.registry, r)
      event(
        'workspace.prepared',
        '独立空间已准备 · 企业资料 v' + r.profile + ' · ' + w.allowed.length + ' 个工具',
      )
      syncOutputs(this.db, r)
      this.db.exec("UPDATE task_runs SET status='Running' WHERE id=?", id)
      if (r.agent_id === 'A09' && !r.input.reuse) {
        this.finish(
          id,
          'NoResult',
          '本次未登记已使用的原作，未调用模型。新建 A09 任务时请选择原作并填写制作、使用或发布凭据。',
        )
        return
      }
      const invoke = gateway(this.db, r, w, event)
      let previousInput = 0
      let peakInputDelta: number | undefined
      await this.harness.execute(
        {
          run: r,
          event,
          instructions: w.instructions,
          prompt: w.prompt,
          specs: w.specs,
          invoke: (k, p) =>
            signal.aborted ? { success: false, data: { error: '任务已停止' } } : invoke(k, p),
          usage: (meter) => {
            // The CLI supplies cumulative totals. An update need not correspond to one request.
            const total = meter.inputTokens
            const lastInputDelta = total != null && total >= previousInput ? total - previousInput : undefined
            if (total != null) previousInput = total
            if (lastInputDelta != null) peakInputDelta = Math.max(peakInputDelta ?? 0, lastInputDelta)
            this.db.exec(
              'UPDATE task_runs SET usage=? WHERE id=?',
              json({ ...meter, lastInputDelta, peakInputDelta }),
              id,
            )
            event(
              'usage.updated',
              '输入 ' +
                (meter.inputTokens ?? '未知') +
                ' · 输出 ' +
                (meter.outputTokens ?? '未知') +
                ' tokens' +
                (lastInputDelta == null ? '' : ' · 本区间新增输入 ' + lastInputDelta),
            )
          },
        },
        signal,
      )
      signal.throwIfAborted()
      const saved = this.db.run(id).amount
      const invalid = this.db.get("SELECT COUNT(*) n FROM creative_drafts WHERE run_id=? AND error<>''", id).n
      if (invalid && !saved) this.finish(id, 'Failed', '草稿未通过校验，请查看字段提示')
      else this.finish(id, 'Completed')
    } catch (e) {
      const status = signal.aborted ? signal.reason : 'Failed'
      this.finish(id, status, signal.aborted ? labels[status] : cleanError(e))
    } finally {
      clearTimeout(timer)
    }
  }
  cancel(id: string, reason = 'Cancelled') {
    const r = this.db.run(id)
    if (!active.includes(r.status)) throw Error('任务已经结束')
    this.running.get(id)?.abort(reason)
    this.finish(id, reason, labels[reason])
  }
  private metrics(run: Run): RunMetrics {
    const { inputTokens, cachedInputTokens } = run.usage
    const stats = this.db.get(
      `SELECT count(*) calls,
          CASE WHEN count(*)=count(response_bytes) THEN coalesce(sum(response_bytes),0) END responseBytes,
          CASE WHEN count(*)=count(response_bytes) THEN coalesce(sum(history_rows),0) END historyRows,
          CASE WHEN count(*)=count(response_bytes) THEN count(*) FILTER (WHERE history_rows=0) END emptySearches
        FROM tool_calls WHERE run_id=?`,
      run.id,
    )
    return {
      ...stats,
      uncachedInput:
        inputTokens != null && cachedInputTokens != null && inputTokens >= cachedInputTokens
          ? inputTokens - cachedInputTokens
          : null,
      inputPerEntry: inputTokens != null && run.amount ? Math.round(inputTokens / run.amount) : null,
    }
  }
  detail(id: string): Detail {
    const run = this.db.run(id)
    return {
      run,
      metrics: this.metrics(run),
      events: this.db.all('SELECT * FROM task_events WHERE run_id=? ORDER BY seq', id),
      drafts: this.db.all('SELECT * FROM creative_drafts WHERE run_id=? ORDER BY rowid DESC', id),
      creatives: this.db.entries(id),
      files: files(run.workdir).concat(files(join(run.workdir, '.agents')).map((f) => '.agents/' + f)),
    }
  }
  snapshot(): Snapshot {
    const { db, registry } = this
    const recent = db.library({}, 1, 3)
    return {
      roles: registry.list(this.engine),
      errors: registry.errors,
      engine: this.engine,
      runs: db.runs(),
      company: db.profile(),
      versions: db.all('SELECT version,created FROM company_profiles ORDER BY version DESC'),
      skills: registry.skills.map(({ folder, ...s }) => s),
      tools: registry.catalog(),
      calls: db.all('SELECT * FROM tool_calls ORDER BY rowid DESC LIMIT 200'),
      creatives: recent.items,
      creativeCount: recent.total,
      concurrency: db.concurrency,
    }
  }
  shutdown() {
    this.stopped = true
    for (const r of this.db.runs().filter((x) => active.includes(x.status))) this.cancel(r.id, 'Interrupted')
  }
}
