import { z } from 'zod'

export const firstTask =
  '面向中高端手机靓号买家，写可直接给消费者看的营销文案。从已有靓号升级、长期使用、数字审美等动机中自主选题。可以写观察、观点或有价值的分歧，不必出选择题。标题点明手机号、手机尾号或靓号，只讲一个重点。正文给出具体发现或建议，策划另写购买动机、营销目的和制作建议。无需真实在售商品，不虚构成交或客户经历。阅读企业资料和本岗技能，按授权查重，每条自检后单独提交。'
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
// Only reject explicit production labels and unfinished placeholders. Keep prose and short games free-form.
function readyToCopy(value: string) {
  return (
    !/^[ \t]*(?:[-*#>]+\s*)?(?:内部策划|营销目的|制作建议|制作说明|图文方向|视频方向|销售切入点|自检结果|brief\.plan)\**[ \t]*[:：]/im.test(
      value,
    ) && !/(?:\[|【|\{)\s*(?:待填写|待补充|此处插入|请填写|请替换)[^\]\n】}]{0,30}[\]】}]/.test(value)
  )
}
const copyIssue = '请补全给消费者看的营销文案，去掉占位符，将内部策划和制作说明移到 brief'
export const creative = z.strictObject({
  title: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(
      /手机号|靓号|手机的?(?:尾号|号码|[二三四五六七八九十2-9]?连号)/,
      '请在标题点明手机号、手机尾号或靓号，例如“手机号的四连号”，不能只写“四连号”',
    )
    .refine(readyToCopy, copyIssue)
    .describe('直接给买家看的营销标题，点明手机号、手机尾号或靓号'),
  body: z
    .string()
    .trim()
    .min(1)
    .max(3000)
    .refine(readyToCopy, copyIssue)
    .describe('完整的对外营销正文，和标题一起复制即可阅读。制作说明另填 brief.plan'),
  agentId: agent.shape.id,
  sourceType: short,
  creativeType: short,
  audience: list.min(1),
  marketingPurpose: list.min(1),
  mechanism: mid,
  brief: z.strictObject({
    concept: mid,
    plan: mid.describe('给制作人员的呈现顺序、核对结果和必须保留的细节'),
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
  lastInputDelta?: number
  peakInputDelta?: number
  modelContextWindow?: number
  modelCost?: number
  toolCost?: number
  quota?: number
}
export type EventLine = { seq: number; run_id: string; time: string; type: string; message: string }
export type Entry = Creative & { id: string; run_id: string; created: string; version: number }
export type CreativePreview = Pick<Entry, 'id' | 'agentId' | 'title' | 'body' | 'creativeType' | 'created'>
export type Original = Pick<Entry, 'id' | 'title' | 'version' | 'created'>
export const pageSize = 20
export type CreativePage = { items: CreativePreview[]; total: number }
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
  metrics: RunMetrics
  events: EventLine[]
  creatives: Entry[]
  drafts: { id: string; error: string; payload: string; created: string }[]
  files: string[]
}
export interface RunMetrics {
  calls: number
  responseBytes: number | null
  historyRows: number | null
  emptySearches: number | null
  uncachedInput: number | null
  inputPerEntry: number | null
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
  creatives: CreativePreview[]
  creativeCount: number
  company: { version: number; docs: Record<string, string> }
  versions: { version: number; created: string }[]
  calls: { run_id: string; tool: string; created: string; success: number; duration: number; error: string }[]
  concurrency: number
  errors: string[]
}
