import { firstTask } from './schema'

const directions: Record<string, string> = {
  A02: '让读者看一眼就能玩。用示意手机尾号做找不同、排列偏好或记忆挑战，给一个简单动作。题面不泄底，答案、核对结果和揭晓方式留给制作人员，偏好题不判对错。',
  A03: '从第一张名片、熟客回拨、个人升级或礼赠等细节，写一个有动作、有变化的手机号小故事。虚构情节在正文中标明，授权素材不补写动机或成交。',
  A04: '用示意手机尾号展示数字美感。可以重排同一串数字的分组，也可以并排比较两组尾号。交代第一眼与第二眼的发现、制作时锁定的原串和强调位次。核对前导零和连续段，不能跨掩码推断。',
  A05: '先找近期公开事件，核对原文、日期和后续进展。禁网时只用提供的资料。找到与买家选号有关的新发现后再针对性查重，正文写出对买家的实际启发。策划留出处、阶段和复查条件。证据不足时零提交。',
  A06: '按北京时间的备稿窗口，为未来七天内的节日、节气、地方节庆或特殊日期写稿。核实年份、地区、日期和来源，写清这个时点如何影响选号或联系。策划注明何时用、何时撤。当天只复核旧稿，缺乏依据或自然关联时跳过。',
  A07: '选一组示意手机尾号，写出一种读法、排列规律或有依据的文化用法，落到买家愿意选它的个人理由。区分事实和联想，不凭谐音推断价格或运势。',
  A08: '从门店扩张、品牌物料、个人与业务联系分开或老号升级等具体经营需求切入，帮经营者判断怎样选手机靓号。策划中写明使用人、接听与回拨安排、改号代价和一句跟进建议，不许诺业绩。',
  A09: '先用 get_used_creatives 核实本次登记的一条原作、版本和使用凭据。改变读者的动作或最终发现，完整写出没看过原作也能读懂的新稿。策划保留原作 ID、冷却提醒、新增价值与观察指标。无合格原作或只改标题时零提交。',
}
export function goalFor(id: string) {
  const direction = directions[id]
  return direction
    ? direction +
        ' 交付可直接给消费者看的营销文案。标题点明手机号、手机尾号或靓号，正文独立成篇，策划与制作建议另写。阅读企业资料和本岗技能，按授权查重，每条自检后单独提交。'
    : firstTask
}
const day = 86_400_000
const beijing = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
export function beijingDate(instant: number | Date = Date.now(), offset = 0) {
  return beijing.format(+instant + offset * day)
}
export function daysSince(date: string, today = beijingDate()) {
  return (Date.parse(today) - Date.parse(date)) / day
}
