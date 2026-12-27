import { firstTask } from './schema'

const directions: Record<string, string> = {
  A02: '设计单屏就能玩的手机号互动题。可用示意尾号做找不同、分组或记忆挑战。正文不泄露答案，在策划中写清玩法、逐位核对结果和揭晓方式。',
  A03: '围绕报号、回拨、礼赠或换号，写有具体人物和动作的手机号小故事。没有授权案例时，正文明确写成假设，别虚构真实客户或成交。',
  A04: '用示意手机号尾号做视觉发现。展示同一串数字的两种读法，写清读者先看到什么、再发现什么。核对位次、前导零和连续段，不能跨掩码推断。',
  A05: '从近期有新进展的公开事件中，找出与选手机号直接相关的话题。获准联网时查原文和后续进展，否则只用提供的资料。写明出处、日期和已知阶段。证据不足就说明原因，不编造热点。',
  A06: '按北京时间，为未来七天的节日、二十四节气、地方节庆或特殊日期准备手机号创意。查明节点日期和适用地区，写清建议使用时段。当天仅复核旧稿。缺少日期依据或没有自然关联时说明原因。',
  A07: '从示意手机号尾号出发，解释一种数字规律、个人记忆或有依据的文化用法。区分能验证的事实和个人联想。不凭谐音推断价格或运势。',
  A08: '围绕开店、印包装、换名片或团队分工，写一个经营者今天就要做的手机号选择。讲清谁选号、谁接听、谁会回拨，以及改号的代价，不许诺业绩。',
  A09: '先用 get_used_creatives 查询本次提供的使用记录，再核对原作版本和内容。只对有实际使用凭据的原作做再开发。保留原作 ID，改变读者的动作或最终发现。说明冷却期、新增价值与观察指标。无合格原作时零提交。',
}
export function goalFor(id: string) {
  const direction = directions[id]
  return direction
    ? direction +
        ' 阅读企业资料和本岗技能，按授权查重。标题点明手机号或靓号，正文直接给读者看。每条自检后单独提交。'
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
