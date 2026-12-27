import { z } from 'zod'

export const firstTask =
  '请先了解企业经营背景、目标客户和营销规范，查询历史创意，避免重复。围绕手机靓号自主构思，选择实质不同的切入方向。标题要能看出与手机号有关，正文可直接给消费者阅读。策划、假设和玩法单独保存。无需真实在售商品，不虚构成交或客户经历。每完成一条就自检并提交，宁缺毋滥。'
export const labels: Record<string, string> = {
  Pending: '等待执行',
  Preparing: '准备中',
  Running: '运行中',
  Completed: '已完成',
  Partial: '部分完成',
  NoResult: '无合适创意',
  Failed: '运行失败',
  Cancelled: '已取消',
  Timeout: '已超时',
  BudgetStopped: '预算停止',
  Interrupted: '意外中断',
}
export const active = ['Pending', 'Preparing', 'Running']
export const efforts = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] as const
export const engine = z.enum(['codex', 'dsh'])
const choice = z
  .string()
  .regex(/^[A-Za-z0-9._:/-]{1,100}$/)
  .nullable()
export const runtime = z.strictObject({
  harness: engine,
  model: choice,
  reasoningEffort: z.enum(efforts).nullable(),
  timeoutSeconds: z.number().int().min(10).max(7200),
  maxOutputTokens: z.null(),
  maxCostCny: z.number().positive().max(1e6).nullable(),
})
const web = z.enum(['disabled', 'auto', 'live'])
const permission = z.enum(['none', 'read'])
const names = z
  .array(z.string().regex(/^[a-z0-9_-]+$/))
  .max(80)
  .refine((xs) => new Set(xs).size === xs.length, '清单内有重名项')
const short = z.string().trim().min(1).max(160)
export const agent = z.strictObject({
  id: z.string().regex(/^A\d{2,4}$/),
  name: short,
  department: z.literal('creative'),
  description: z.string().trim().min(1).max(600),
  version: short,
  enabled: z.boolean(),
  implementationStatus: z.enum(['pilot', 'skeleton', 'ready']),
  runtime,
  capabilities: z.strictObject({
    webSearch: web,
    browser: z.literal(false),
    memory: z.boolean(),
    productAccess: permission,
    demandAccess: permission,
    creativeAccess: permission,
  }),
  skills: z.strictObject({ shared: names, specialized: names }),
  tools: names,
  schedule: z.strictObject({ enabled: z.literal(false), timezone: z.literal('Asia/Shanghai') }),
  instructions: z.string().max(2400).default(''),
  lookaheadDays: z.number().int().min(1).max(60).optional(),
  cooldownDays: z.number().int().min(0).max(365).optional(),
})
const optionalText = z.string().trim().max(600).default('')
export const useKinds = ['图文制作', '脚本制作', '实际使用', '已发布'] as const
const useRecord = z.strictObject({
  creativeId: z.string().trim().min(1).max(120),
  version: z.number().int().positive(),
  kind: z.enum(useKinds),
  date: z.iso.date(),
  evidence: z.string().trim().min(1, '请填写实际使用凭据').max(500),
})
export const task = z.strictObject({
  agentId: agent.shape.id,
  goal: z.string().trim().min(1).max(5000),
  count: z.number().int().min(1).max(20).default(3),
  audience: optionalText,
  purpose: optionalText,
  direction: optionalText,
  extra: optionalText,
  web,
  history: z.boolean().default(true),
  products: z.boolean().default(false),
  feedback: z.boolean().default(false),
  sample: z.boolean().default(false),
  reuse: useRecord.optional(),
  runtime: runtime.optional(),
})
// Only new requests may omit the search policy. Every stored task has a resolved value.
export const taskRequest = task.partial({ web: true })
const mid = z.string().trim().min(1).max(800)
const list = z.array(short).max(12)
export const creative = z.strictObject({
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(3000),
  agentId: agent.shape.id,
  sourceType: short,
  creativeType: short,
  audience: list.min(1),
  marketingPurpose: list.min(1),
  mechanism: mid,
  brief: z.strictObject({
    concept: mid,
    plan: mid,
    action: mid,
    assumption: z.string().max(800),
    match: z.string().max(800),
    difference: mid,
  }),
  productDependency: z.literal('无需商品'),
  productRefs: z.array(short).max(0),
  sourceRefs: z.array(z.string().url().max(900)).max(10),
  parentCreativeIds: list,
  selfReview: z.strictObject({ strengths: list.min(1), weaknesses: list, risks: list }),
})
export type Agent = z.infer<typeof agent>
export type Task = z.infer<typeof task>
export type TaskRequest = z.infer<typeof taskRequest>
export const webLabels = { disabled: '禁止联网', auto: '自主判断', live: '允许实时搜索' }
export function defaultWebSearch(a: Agent, engine: EngineInfo): Task['web'] {
  return engine.features.includes('联网搜索') ? a.capabilities.webSearch : 'disabled'
}
export type Creative = z.infer<typeof creative>
export interface EngineInfo {
  available: boolean
  path: string
  version: string
  auth: string
  provider: string
  model: string
  effort: string
  models: { id: string; efforts: string[] }[]
  features: string[]
  issue: string
}
export type Meter = {
  inputTokens?: number
  outputTokens?: number
  reasoningOutputTokens?: number
  cachedInputTokens?: number
  modelContextWindow?: number
  modelCost?: number
  toolCost?: number
  quota?: number
}
export type EventLine = { seq: number; run_id: string; time: string; type: string; message: string }
export type Entry = Creative & { id: string; run_id: string; created: string; version: number }
export interface Run {
  id: string
  task_id: string
  agent_id: string
  status: string
  reason: string | null
  created: string
  started: string | null
  ended: string | null
  profile: number
  amount: number
  input: Task
  usage: Meter
  config: Agent
  provider: string
  model: string
  previous: string | null
  workdir: string
  version: string
}
export interface Detail {
  run: Run
  events: EventLine[]
  creatives: Entry[]
  drafts: { id: string; error: string; payload: string; created: string }[]
  files: string[]
}
export type Role = {
  config: Agent
  error: string
  dir: string
  role: string
  files: string[]
  skillCount: number
  toolCount: number
  status: string
  tasks: number
  total: number
  last: string
}
export type Skill = {
  id: string
  name: string
  owner: string
  description: string
  version: string
  content: string
  error: string
  enabled: boolean
  versions: string[]
}
export type Tool = {
  id: string
  name: string
  description: string
  module: string
  available: boolean
  access: string
  timeout: number
  roles: string[]
  input: unknown
  output: unknown
}
export type Snapshot = {
  roles: Role[]
  skills: Skill[]
  tools: Tool[]
  engine: EngineInfo
  runs: Run[]
  creatives: Entry[]
  company: { version: number; docs: Record<string, string> }
  versions: { version: number; created: string }[]
  calls: { run_id: string; tool: string; created: string; success: number; duration: number; error: string }[]
  concurrency: number
  errors: string[]
}
