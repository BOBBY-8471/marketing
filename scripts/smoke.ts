import { Store } from '../backend/src/database/db'
import { Manager } from '../backend/src/runtime/manager'
import { active, firstTask } from '../shared/schema'
import { defaultAudience } from '../shared/roleTasks'
import { setTimeout as delay } from 'node:timers/promises'
const db = new Store(),
  app = new Manager(db)
try {
  await app.inspect()
  const run = app.create({
    agentId: 'A01',
    goal: firstTask,
    audience: defaultAudience,
    count: 3,
    history: true,
    sample: true,
    web: 'disabled',
    extra:
      '本轮为系统验收，请通过 read_workspace 阅读 creative-review 技能正文，使用 get_company_profile 与 search_creatives 查看企业资料及测试参考。自主决定具体创作方法。',
  })
  app.bus.on(run.id, (e) => console.log(e.type, e.message))
  console.log(run.id)
  while (active.includes(db.run(run.id).status)) await delay(500)
  const d = app.detail(run.id)
  console.log(
    d.run.status,
    d.creatives.map((c) => c.title),
  )
  if (!d.creatives.length) process.exitCode = 1
} finally {
  db.close()
}
