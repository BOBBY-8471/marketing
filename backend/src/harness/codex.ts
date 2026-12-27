import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync } from 'node:fs'
import { join, resolve, isAbsolute } from 'node:path'
import { mask } from '../database/db'
import type { EngineInfo, Meter, Run } from '../../../shared/schema'

export interface Prepared {
  run: Run
  instructions: string
  prompt: string
  specs: object[]
  invoke: (name: string, args: unknown) => { success: boolean; data: unknown }
  event: (type: string, message: string) => void
  usage: (value: Meter) => void
}
export interface Harness {
  inspect(): Promise<EngineInfo>
  execute(job: Prepared, signal: AbortSignal): Promise<void>
}
export const unavailable = (issue: string): EngineInfo => ({
  available: false,
  path: '',
  version: '',
  auth: '未知',
  provider: '',
  model: '',
  effort: '',
  models: [],
  features: [],
  issue,
})
export const dsh: Harness = {
  async inspect() {
    return unavailable('DSH 预留，尚未接入')
  },
  async execute() {
    throw Error('DSH 尚未接入')
  },
}
function executable() {
  if (process.env.CODEX_BIN) {
    const p = process.env.CODEX_BIN
    if (!isAbsolute(p) || !existsSync(p) || !/[\\/]codex(?:\.exe)?$/i.test(p))
      throw Error('CODEX_BIN 需为本机 Codex 可执行文件绝对路径')
    return p
  }
  if (process.platform !== 'win32') return 'codex'
  const vendor = join(
    process.env.APPDATA || '',
    'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc',
  )
  const found = [
    join(vendor, 'bin/codex.exe'),
    join(vendor, 'codex/codex.exe'),
    ...(process.env.PATH || '')
      .split(';')
      .filter(isAbsolute)
      .map((p) => join(p, 'codex.exe')),
  ].find((p) => isAbsolute(p) && existsSync(p))
  if (!found) throw Error('未找到 codex.exe，请检查安装或指定 CODEX_BIN')
  return found
}
export function cleanError(e: unknown) {
  const s = e instanceof Error ? e.message : String(e)
  return mask(s)
    .replace(/https?:\/\/[^\s]+/gi, '[服务地址]')
    .replace(/(api[ _-]?key|authorization|token|password)\s*[:=]\s*\S+/gi, '[已脱敏]')
    .slice(0, 320)
}
const disabled = [
  'shell_tool',
  'apps',
  'plugins',
  'multi_agent',
  'multi_agent_v2',
  'browser_use',
  'computer_use',
  'hooks',
  'image_generation',
  'code_mode',
  'unbounded_connection_retries',
  'request_permissions_tool',
  'view_image',
  'memories',
  'js_repl',
  'skill_mcp_dependency_install',
  'unified_exec',
  'apply_patch_freeform',
]
class Client {
  child: ChildProcessWithoutNullStreams
  seq = 0
  pending = new Map<number, { resolve: (value: any) => void; reject: (e: Error) => void }>()
  disconnected: (e: Error) => void = () => {}
  notify: (method: string, params: any) => void = () => {}
  call?: Prepared['invoke']
  thread = ''
  turn = ''
  constructor(
    public bin: string,
    public cwd: string,
    web = false,
  ) {
    const args = [
      'app-server',
      '--stdio',
      ...disabled.flatMap((k) => ['--disable', k]),
      '--enable',
      'skip_host_skill_discovery',
      '-c',
      'mcp_servers={}',
      '-c',
      'mcp_servers.node_repl.enabled=false',
      '-c',
      'project_doc_max_bytes=0',
      '-c',
      'web_search="' + (web ? 'live' : 'disabled') + '"',
      '-c',
      'sandbox_mode="read-only"',
      '-c',
      'approval_policy="never"',
    ]
    this.child = spawn(bin, args, { cwd, windowsHide: true, shell: false, stdio: 'pipe' })
    this.child.stderr.resume()
    const fail = (e: Error) => {
      for (const p of this.pending.values()) p.reject(e)
      this.pending.clear()
      this.disconnected(e)
    }
    this.child.on('error', fail)
    this.child.stdin.on('error', fail)
    this.child.on('close', (code) => fail(Error('Codex CLI 进程已退出，退出码 ' + code)))
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      try {
        const { id, method, result, error, params } = JSON.parse(line)
        if (method && id != null) {
          if (
            method === 'item/tool/call' &&
            this.call &&
            this.thread &&
            params.threadId === this.thread &&
            !params.namespace
          ) {
            const out = this.call(params.tool, params.arguments)
            this.send({
              id,
              result: {
                success: out.success,
                contentItems: [{ type: 'inputText', text: JSON.stringify(out.data) }],
              },
            })
          } else this.send({ id, error: { code: -32601, message: '此工作空间未授权该操作' } })
        } else if (method) {
          this.notify(method, params)
        } else if (id != null) {
          const p = this.pending.get(id)
          this.pending.delete(id)
          if (error) p?.reject(Error(cleanError(error.message)))
          else p?.resolve(result)
        }
      } catch (e) {
        fail(Error(cleanError(e)))
      }
    })
  }
  send(packet: object) {
    if (this.child.stdin.writable) this.child.stdin.write(JSON.stringify(packet) + '\n')
  }
  request(method: string, params: object): Promise<any> {
    if (!this.child.stdin.writable) return Promise.reject(Error('引擎连接已关闭'))
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.send({ id, method, params })
    })
  }
  async init() {
    await this.request('initialize', {
      clientInfo: { name: 'meihao_creative', version: '0.1.0' },
      capabilities: { experimentalApi: true },
    })
    this.send({ method: 'initialized', params: {} })
  }
  async start(job?: Prepared) {
    const r = await this.request('thread/start', {
      cwd: this.cwd,
      runtimeWorkspaceRoots: [this.cwd],
      ephemeral: true,
      approvalPolicy: 'never',
      sandbox: 'read-only',
      environments: [],
      allowProviderModelFallback: false,
      ...(job
        ? {
            model: job.run.model,
            modelProvider: job.run.provider,
            developerInstructions: job.instructions,
            dynamicTools: job.specs,
          }
        : {}),
    })
    if (
      r.sandbox?.type !== 'readOnly' ||
      r.approvalPolicy !== 'never' ||
      resolve(r.cwd) !== resolve(this.cwd) ||
      r.runtimeWorkspaceRoots?.some((dir: string) => resolve(dir) !== resolve(this.cwd)) ||
      r.instructionSources?.length
    )
      throw Error('引擎未满足工作空间隔离条件，已阻止请求')
    if (job && (job.run.provider !== r.modelProvider || job.run.model !== r.model))
      throw Error('模型或供应商发生变化，已停止运行')
    const mcp = await this.request('mcpServerStatus/list', {
      threadId: r.thread.id,
      detail: 'toolsAndAuthOnly',
    })
    if (
      mcp.nextCursor ||
      mcp.data.some((server: any) => server.runtimeStatus !== 'disabled' || Object.keys(server.tools).length)
    )
      throw Error('当前 CLI 会话存在额外的外部工具连接，已阻止业务请求')
    this.thread = r.thread.id
    return r
  }
  stop() {
    if (this.turn)
      this.send({
        id: ++this.seq,
        method: 'turn/interrupt',
        params: { threadId: this.thread, turnId: this.turn },
      })
    this.child.stdin.end()
    if (this.child.exitCode === null)
      setTimeout(() => {
        if (this.child.exitCode === null) this.child.kill()
      }, 350).unref()
  }
}
export class Codex implements Harness {
  constructor(public directory: string) {}
  async inspect() {
    const info = unavailable('')
    let client: Client | undefined
    const limit = setTimeout(() => client?.stop(), 15000)
    try {
      info.path = executable()
      const check = (...args: string[]) => {
        const p = spawnSync(info.path, args, {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 5000,
          cwd: this.directory,
        })
        return { ok: p.status === 0, txt: (p.stdout || '') + (p.stderr || '') }
      }
      const ver = check('--version')
      info.version = ver.txt.trim().match(/codex-cli [\w.-]+/)?.[0] || ''
      const login = check('login', 'status')
      info.auth = !login.ok
        ? '未登录'
        : /API key/i.test(login.txt)
          ? 'API 密钥'
          : /ChatGPT/i.test(login.txt)
            ? 'ChatGPT 订阅'
            : '已配置'
      if (!ver.ok || !check('app-server', '--help').txt.includes('--stdio'))
        throw Error('当前 CLI 不支持 app-server --stdio')
      client = new Client(info.path, this.directory)
      await client.init()
      const [s, catalog] = await Promise.all([client.start(), client.request('model/list', {})])
      info.model = s.model
      info.provider = s.modelProvider
      info.effort = s.reasoningEffort || ''
      info.models = catalog.data.map((m: any) => ({
        id: m.model,
        efforts: m.supportedReasoningEfforts.map((e: any) => e.reasoningEffort),
      }))
      info.features = ['只读会话', '结构化工具', '事件流', '中断', '独立进程']
      if (check('--help').txt.includes('--search')) info.features.push('联网搜索')
      if (!login.ok) throw Error('本机 CLI 尚未登录，请在本机完成 codex login 后重新检测')
      info.available = true
    } catch (e) {
      info.issue = cleanError(e)
    } finally {
      clearTimeout(limit)
      client?.stop()
    }
    return info
  }
  async checkIsolation() {
    const client = new Client(executable(), this.directory)
    const timer = setTimeout(() => client.stop(), 15000)
    try {
      await client.init()
      const thread = await client.start()
      return {
        pid: client.child.pid,
        cwd: thread.cwd,
        roots: thread.runtimeWorkspaceRoots,
        mode: thread.sandbox.type,
        externalInstructions: thread.instructionSources.length,
      }
    } finally {
      clearTimeout(timer)
      client.stop()
    }
  }
  async execute(job: Prepared, signal: AbortSignal) {
    signal.throwIfAborted()
    const { run, event } = job
    const client = new Client(executable(), run.workdir, run.input.web !== 'disabled')
    const stop = () => client.stop()
    signal.addEventListener('abort', stop, { once: true })
    try {
      await client.init()
      const s = await client.start(job)
      signal.throwIfAborted()
      event('harness.started', 'Codex CLI · ' + s.model + ' · 只读会话已建立')
      event('workspace.checked', '已核验工作目录、只读权限、外部工具和指令来源')
      client.call = job.invoke
      let finish: () => void, fail: (e: Error) => void
      const completion = new Promise<void>((ok, bad) => {
        finish = ok
        fail = bad
      })
      client.disconnected = (e) => fail(e)
      client.notify = (method, p) => {
        if (signal.aborted || (p?.threadId && p.threadId !== client.thread)) return
        if (method === 'turn/started') client.turn = p.turn.id
        if (method === 'thread/tokenUsage/updated')
          job.usage({ ...p.tokenUsage.total, modelContextWindow: p.tokenUsage.modelContextWindow })
        if (method === 'item/started' && p.item.type === 'webSearch')
          event('research.started', '发起外部检索')
        if (method === 'item/completed') {
          const i = p.item
          if (i.type === 'webSearch')
            event(
              i.action?.url ? 'source.read' : 'research.finished',
              i.action?.url || i.query || '搜索调用结束',
            )
          if (i.type === 'agentMessage' && i.text) event('agent.message', i.text.slice(0, 800))
          if (['commandExecution', 'fileChange', 'mcpToolCall', 'collabToolCall'].includes(i.type))
            fail(Error('出现未授权的引擎操作，已中止'))
        }
        if (method === 'error' && p.willRetry)
          fail(Error('请求出现错误，已停止以避免重复计费。' + cleanError(p.error?.message)))
        if (method === 'turn/completed') {
          client.turn = ''
          if (p.turn.status === 'completed') finish()
          else fail(Error(cleanError(p.turn.error?.message || '引擎中断')))
        }
      }
      const turn = client.request('turn/start', {
        threadId: client.thread,
        environments: [],
        input: [{ type: 'text', text: job.prompt, text_elements: [] }],
        ...(run.config.runtime.reasoningEffort ? { effort: run.config.runtime.reasoningEffort } : {}),
      })
      await Promise.all([turn, completion])
    } finally {
      signal.removeEventListener('abort', stop)
      if (!signal.aborted) stop()
    }
  }
}
