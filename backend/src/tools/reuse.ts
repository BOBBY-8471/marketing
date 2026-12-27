import type { Agent, Task } from '../../../shared/schema'
import { beijingDate, daysSince } from '../../../shared/roleTasks'
import type { Store } from '../database/db'
import { grants } from './catalog'

// A manual record belongs to its task. A saved draft alone never qualifies.
export function usedCreative(db: Store, a: Agent, t: Task) {
  const record = t.reuse
  if (!record) return
  const allowed = grants(a, t)
  if (a.id !== 'A09' || !allowed.includes('get_creative') || !allowed.includes('get_used_creatives'))
    throw Error('再开发需要 A09 的历史创意和使用记录读取权限')
  const source = db.get(
    `SELECT c.created, v.payload FROM creatives c
     JOIN creative_versions v ON c.id=v.creative_id
     WHERE c.id=? AND v.version=? AND c.payload=v.payload`,
    record.creativeId,
    record.version,
  )
  if (!source) throw Error('找不到对应的原作版本，请重新选择')
  const elapsed = daysSince(record.date)
  if (elapsed < 0 || record.date < beijingDate(Date.parse(source.created)))
    throw Error('使用日期应在原作入库日至今天之间（北京时间）')
  const original = JSON.parse(source.payload)
  return {
    ...record,
    title: original.title,
    body: original.body,
    mechanism: original.mechanism,
    source: '本次任务人工登记',
    daysSinceUse: elapsed,
    cooldownRemaining: Math.max(0, (a.cooldownDays ?? 21) - elapsed),
  }
}
