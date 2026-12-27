import { firstTask } from './schema'

export const defaultAudience = '企业经营者、创业者、高端个人买家及已有靓号的升级客'
const directions: Record<string, string> = {
  A02: '让潜在买家通过有趣的互动，体验手机靓号的吸引力，表达自己的偏好。',
  A03: '自主发现中高端手机靓号消费中的人物动机和故事机会，让读者理解一个选择为何发生。',
  A04: '用一眼可见的差别，让买家欣赏手机靓号的组合品质，发现自己喜欢的风格。',
  A05: '从近期可核实的新进展中发现手机靓号买家当下关心的问题，写出有时效的消费启发。缺乏依据就跳过。',
  A06: '在本轮北京时间备稿窗口内，找出节庆或特殊节点带来的手机靓号需求。日期或关联不可靠就跳过。',
  A07: '探究数字文化与审美怎样影响人们挑选和欣赏手机靓号，分清可核实的用法与个人喜好。',
  A08: '面向经营者和高端客户，讲透为什么值得为某种手机靓号投入或升级，让读者能说出自己的选号需求。',
  A09: '从本次登记的一条已使用原作出发，发掘新的手机靓号消费诉求或选择角度。无合格凭据或实质变化就跳过。',
}
export function goalFor(id: string) {
  const direction = directions[id]
  return direction ? direction + '交付可直接发布的营销文案，标题、正文与内部策划分开。' : firstTask
}
const day = 86_400_000
const beijing = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
export function beijingDate(instant: number | Date = Date.now(), offset = 0) {
  return beijing.format(+instant + offset * day)
}
export function daysSince(date: string, today = beijingDate()) {
  return (Date.parse(today) - Date.parse(date)) / day
}
