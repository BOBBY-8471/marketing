import { z } from 'zod'
import { creative, creativeLogic, type Agent, type Task } from '../../../shared/schema'
const id = z.string().min(1).max(120)
const keyword = z.string().max(120)
const query = z.strictObject({ keyword, limit: z.number().int().min(1).max(20).optional() })
const historyQuery = z.strictObject({
  keyword: keyword.default(''),
  limit: z.number().int().min(1).max(5).optional(),
})
const candidate = z.string().trim().min(2).max(3400)
const similarityQuery = z
  .strictObject({
    text: candidate.optional(),
    texts: z.array(candidate).min(1).max(5).optional(),
    candidates: z
      .array(z.strictObject({ text: candidate, logic: creativeLogic }))
      .min(1)
      .max(5)
      .optional(),
  })
  .refine(
    (x) => [x.text, x.texts, x.candidates].filter(Boolean).length === 1,
    '请传入 text、texts 或 candidates 其中之一',
  )
const section = z.string().trim().min(1).max(80)
const profileQuery = z
  .strictObject({
    section: z.string().trim().max(80).optional(),
    sections: z.array(section).min(1).max(6).optional(),
  })
  .refine((x) => x.section === undefined || !x.sections, 'section 与 sections 请择一传入')
const detail = z.strictObject({ id })
const data = z.record(z.string(), z.unknown())
const rows = z.array(data)
const define = (
  name: string,
  description: string,
  module: string,
  input: z.ZodType,
  output: z.ZodType,
  available = false,
  access = 'read',
) => ({ name, description, module, input, output, available, access, timeout: 5000 })
export const tools: Record<string, ReturnType<typeof define>> = {
  get_company_profile: define(
    '企业资料',
    '按需从本轮企业资料快照读取。sections 一次传 1 至 6 个文件名，不带 knowledge/。也可用 section 单查，空请求才读全部。',
    '企业',
    profileQuery,
    data,
    true,
  ),
  read_workspace: define(
    '工作资料',
    '读取本轮资料清单中的技能、知识或参考文件。岗位说明已提供。path 必须与清单一致。',
    '工作空间',
    z.strictObject({ path: z.string().min(1).max(300) }),
    z.strictObject({ content: z.string() }),
    true,
  ),
  search_creatives: define(
    '历史创意检索',
    '仅查本岗位摘要，keyword 为空时取最近记录，limit 为 1 至 5，默认 5。启动时已给近期摘要，按需补查。',
    '创意库',
    historyQuery,
    rows,
    true,
  ),
  get_creative: define('创意详情', '通过创意 ID 获取详情。', '创意库', detail, data, true),
  find_similar_creatives: define(
    '相似创意',
    '跨岗查重。优先用 candidates 传 1 至 5 个候选的简短文案 text 和创意逻辑 logic。支持 text 单查或 texts 批量查文字。每项最多 3 条摘要，candidate 从 1 起。逻辑线索请自行判断，未命中不代表首创。',
    '创意库',
    similarityQuery,
    rows,
    true,
  ),
  get_used_creatives: define(
    '使用记录',
    '查询本次任务人工登记的原作版本与使用凭据，keyword 留空查全部。未独立核实外部作品。',
    '创意库',
    query,
    rows,
    true,
  ),
  get_feedback: define('人工反馈', '查看创意的授权评价。', '创意库', detail, rows),
  search_products: define('商品查询', '按特征检索可展示商品。', '商品部', query, rows),
  get_product_features: define('号码特征', '读取指定商品的结构和地域。', '商品部', detail, data),
  search_demands: define('需求查询', '查询市场部已确认的需求。', '市场需求部', query, rows),
  get_calendar_events: define(
    '节日节气',
    '检索未来一至七天的节日、节气与地域节点。',
    '日历',
    z.strictObject({ days: z.number().int().min(1).max(7) }),
    rows,
  ),
  submit_creative: define(
    '提交创意',
    '逐条提交完整创意对象。无外部网页时 sourceRefs 填 []。成功即入库，无需再次提交。失败时按字段提示修正。',
    '创意库',
    creative,
    z.strictObject({ id, accepted: z.literal(true) }),
    true,
    'write',
  ),
}
export function schema(s: z.ZodType) {
  const { $schema, ...rest } = z.toJSONSchema(s, { target: 'draft-7' })
  return rest
}
export function describe(id: string) {
  const t = tools[id]
  return { ...t, id, input: schema(t.input), output: schema(t.output) }
}
export function grants(a: Agent, t: Task) {
  return a.tools.filter(
    (k) =>
      tools[k]?.available &&
      (!['get_creative', 'find_similar_creatives', 'search_creatives', 'get_used_creatives'].includes(k) ||
        (t.history && a.capabilities.creativeAccess === 'read')) &&
      (k !== 'get_used_creatives' || a.id === 'A09') &&
      (k !== 'get_feedback' || t.feedback) &&
      (tools[k].module !== '商品部' || (t.products && a.capabilities.productAccess === 'read')) &&
      (tools[k].module !== '市场需求部' || a.capabilities.demandAccess === 'read'),
  )
}
