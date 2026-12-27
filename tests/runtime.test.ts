import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Store, save, read, json, files } from '../backend/src/database/db'
import { Manager } from '../backend/src/runtime/manager'
import { unavailable, type Harness, type Prepared } from '../backend/src/harness/codex'
import { active, type Task } from '../shared/schema'
import { beijingDate, goalFor } from '../shared/roleTasks'
import { api } from '../backend/src/api/app'
import { DatabaseSync } from 'node:sqlite'
const base = { agentId: 'A01', goal: '测试工作空间', count: 2 }
const draft = {
  title: '你喜欢哪一种手机号？',
  body: '假如重新选择，你会保留最早的号码吗？',
  agentId: 'A01',
  sourceType: '自主构思',
  creativeType: '话题',
  audience: ['终端消费者'],
  marketingPurpose: ['需求'],
  mechanism: '比较选择',
  brief: {
    concept: '选择',
    plan: '计划',
    action: '参与',
    assumption: '假设',
    match: '',
    difference: '新场景',
  },
  productDependency: '无需商品',
  productRefs: [],
  sourceRefs: [],
  parentCreativeIds: [],
  selfReview: { strengths: ['有取舍'], weaknesses: [], risks: [] },
}
const next = { ...draft, title: '选手机靓号，什么节奏读得更顺？', body: '回文和重复两种风格，你会怎么选？' }
const until = async (fn: () => boolean) => {
  for (let i = 0; i < 150; i++) {
    if (fn()) return
    await delay(10)
  }
  throw Error('等待状态超时')
}
const waiting = async (_: Prepared, s: AbortSignal) =>
  new Promise<void>((res) => s.addEventListener('abort', () => res(), { once: true }))
async function setup(execute: Harness['execute'] = async () => {}) {
  mkdirSync('.local/checks', { recursive: true })
  const root = mkdtempSync(resolve('.local/checks/unit-'))
  for (const dir of ['workspace', 'fixtures'])
    for (const f of files(dir)) save(join(root, dir, f), read(join(dir, f)))
  save(join(root, 'AGENTS.md'), '开发指令，不应出现在业务工作区')
  const db = new Store(root)
  const h: Harness = {
    execute,
    inspect: async () => ({
      ...unavailable(''),
      provider: 'local-test',
      model: 'controlled',
      available: true,
    }),
  }
  const m = new Manager(db, h)
  await m.inspect()
  const end = async (id: string) => {
    await until(() => !active.includes(db.run(id).status) && !m.running.has(id))
    return m.detail(id)
  }
  return { db, root, h, m, end }
}
test('动态岗位、技能冲突、缺失和停用，配置不影响其他岗位', async () => {
  const { m, db, root } = await setup()
  assert.equal(m.snapshot().roles.length, 9)
  const review = m.registry.skills.find((s) => s.id === 'common-creative-review')!
  assert.equal(review.version, '1.1.0')
  assert.equal(m.snapshot().tools.filter((t) => t.available).length, 7)
  assert.equal(m.snapshot().roles.filter((r) => r.status === '可运行').length, 9)
  const a = m.registry.get('A01').config
  const dir = join(root, 'workspace/agents/A10-sample')
  save(
    join(dir, 'agent.json'),
    json({ ...a, id: 'A10', implementationStatus: 'skeleton', skills: { ...a.skills, specialized: [] } }),
  )
  save(join(dir, 'AGENTS.md'), '扩展验证')
  m.registry.scan()
  assert.equal(m.snapshot().roles.length, 10)
  assert.throws(() => m.create({ ...base, agentId: 'A10' }), /未开放/)
  m.registry.toggle('common-creative-review', false)
  assert.deepEqual(
    m.registry.selected(a).map((s) => s.name),
    ['meihao-topic'],
  )
  m.registry.edit('A02', { ...m.registry.get('A02').config, enabled: false })
  assert.equal(m.registry.get('A01').config.enabled, true)
  save(join(dir, 'skills/creative-review/SKILL.md'), review.content)
  m.registry.scan()
  assert(m.registry.errors.some((s) => s.includes('冲突')))
  save(join(dir, 'agent.json'), '{invalid}')
  m.registry.scan()
  assert(m.registry.errors.some((s) => s.includes('配置异常')))
  m.registry.edit('A01', { ...a, skills: { shared: ['missing'], specialized: [] } })
  assert.throws(() => m.create(base), /缺失/)
  db.close()
})
const specialty = {
  A01: 'meihao-topic',
  A02: 'meihao-interaction',
  A03: 'meihao-story',
  A04: 'meihao-visual',
  A05: 'meihao-trend',
  A06: 'meihao-festival',
  A07: 'meihao-culture',
  A08: 'meihao-business',
  A09: 'meihao-reuse',
}
const skillPath = (name: string) => '.agents/skills/' + name + '/SKILL.md'

test('九岗按正式模板独立运行，各自读取授权技能并提交，验收题与其他岗位隔离', async () => {
  const bodies = [
    '如果只能保留一个手机号，你最不想错过谁的电话？',
    '试着记下这组示意尾号，转过身写一次，能写对吗？',
    '假想父亲找出一本泛黄的电话簿，指着旧店的号码笑了。',
    '从左到右看这段示意数字，分组后你发现了什么？',
    '测试公告里竞价已结束，却没有写付款进展，你能判断后续吗？',
    '假如节前要给长辈打电话，换过号的你会先发消息吗？',
    '这段示意尾号正读反读都一样，读成日期会让你想到什么？',
    '下周新店开门，门头应该留个人号，还是团队轮值接听的电话？',
    '翻一翻通讯录，试着给三个不同的人设计换号通知。',
  ]
  let reuse: Task['reuse']
  const { m, db, end } = await setup(async (job) => {
    const own = specialty[job.run.agent_id as keyof typeof specialty]
    const names = ['creative-review', own]
    const context = JSON.parse(job.prompt.slice(job.prompt.indexOf('{')))
    assert.equal(job.run.input.web, 'live')
    assert.equal(context.input.web, 'live')
    assert.match(job.instructions, /原生网页搜索 web_search/)
    assert.match(job.prompt, /本次已授权实时联网搜索/)
    if (job.run.agent_id === 'A05') assert.match(job.prompt, /主动查阅原文/)
    if (job.run.agent_id === 'A06') assert.match(job.prompt, /主动查阅权威来源/)
    assert.deepEqual(context.skills.map((s: { name: string }) => s.name).sort(), [...names].sort())
    assert.equal(job.instructions.split('# 美号网营销创意部').length, 2)
    assert(job.instructions.includes('# ' + job.run.agent_id + '｜'))
    assert(!job.prompt.includes('acceptance.md'))
    for (const name of ['creative-review', ...Object.values(specialty)]) {
      const path = skillPath(name)
      const result = job.invoke('read_workspace', { path })
      assert.equal(result.success, names.includes(name), path)
      assert.equal(existsSync(join(job.run.workdir, path)), result.success, path)
      if (result.success) {
        const { content } = result.data as { content: string }
        assert.equal(content, read(join(job.run.workdir, path)))
        assert(content.includes('name: ' + name + '\n') || content.includes('name: ' + name + '\r\n'))
        assert(!content.includes('## 验收题'))
      }
    }
    const agentId = job.run.agent_id
    assert.equal(job.run.input.goal, goalFor(agentId))
    assert.deepEqual(job.invoke('search_creatives', { keyword: '验收题' }).data, [])
    if (job.run.agent_id === 'A06') {
      assert.equal(job.run.config.lookaheadDays, 7)
      assert(!job.invoke('get_calendar_events', { days: 7 }).success)
      assert.equal(context.preparationWindow.from, beijingDate(Date.parse(job.run.started!), 1))
      assert.equal(context.preparationWindow.through, beijingDate(Date.parse(job.run.started!), 7))
    }
    if (job.run.agent_id === 'A09') {
      assert.equal(job.run.config.cooldownDays, 21)
      const record = job.invoke('get_used_creatives', { keyword: '' })
      assert(record.success)
      const [used] = record.data as { creativeId: string; version: number; cooldownRemaining: number }[]
      assert.equal(used.creativeId, reuse?.creativeId)
      assert.equal(used.version, 1)
      assert.equal(used.cooldownRemaining, 21)
      assert(!job.invoke('submit_creative', { ...next, agentId }).success)
    } else {
      assert(!job.invoke('get_used_creatives', { keyword: '' }).success)
    }
    const entry = {
      ...draft,
      agentId,
      title: '手机号测试稿 ' + agentId,
      body: bodies[Number(agentId.slice(1)) - 1],
      sourceRefs: ['https://example.org/' + agentId],
      parentCreativeIds: reuse ? [reuse.creativeId] : [],
    }
    const result = job.invoke('submit_creative', entry)
    assert(result.success, json(result.data))
  })
  try {
    assert.deepEqual(m.registry.errors, [])
    m.engine.features = ['联网搜索']
    assert.equal(m.registry.skills.length, 10)
    for (const [agentId, name] of Object.entries(specialty)) {
      const { config } = m.registry.get(agentId)
      assert.equal(config.capabilities.webSearch, 'live', agentId)
      assert.deepEqual(config.skills, { shared: ['creative-review'], specialized: [name] })
      assert.notEqual(config.implementationStatus, 'skeleton')
      if (agentId === 'A09') {
        const original = db.entries().find((c) => c.agentId === 'A01')!
        reuse = {
          creativeId: original.id,
          version: original.version,
          kind: '图文制作',
          evidence: '独立测试库模拟制作单',
          date: beijingDate(),
        }
      }
      const d = await end(m.create({ ...base, agentId, goal: goalFor(agentId), count: 1, reuse }).id)
      assert.equal(d.run.status, 'Completed', agentId + ' ' + d.run.reason)
      assert.equal(d.creatives[0].agentId, agentId)
      assert.deepEqual(d.creatives[0].sourceRefs, ['https://example.org/' + agentId])
      assert.deepEqual(d.creatives[0].parentCreativeIds, reuse ? [reuse.creativeId] : [])
      assert.equal(d.events.filter((e) => e.type === 'skill.loaded').length, 2)
    }
    assert.equal(db.entries().length, 9)
    assert.equal(new Set(db.runs().map((r) => r.workdir)).size, 9)
  } finally {
    db.close()
  }
})
test('联网策略按岗位和引擎解析，单次禁网及重跑保留原权限', async () => {
  const { db, m, end } = await setup(async (job) => {
    if (job.run.input.web === 'disabled') {
      assert.match(job.prompt, /本次禁止联网/)
      assert.doesNotMatch(job.instructions, /web_search/)
      const rejected = job.invoke('submit_creative', { ...draft, sourceRefs: ['https://example.org/'] })
      assert.equal(rejected.success, false)
      assert.match(json(rejected.data), /未授权外部研究/)
    } else {
      assert.equal(job.run.input.web, 'auto')
      assert.match(job.prompt, /本次已授权联网，可自主判断/)
      assert.match(job.instructions, /原生网页搜索 web_search/)
    }
  })
  try {
    const a = structuredClone(m.registry.get('A01').config)
    assert.throws(() => m.create({ ...base, web: 'live' }), /引擎不支持联网搜索/)
    const checkOffline = async (id: string) => {
      const d = await end(id)
      assert.equal(d.run.input.web, 'disabled')
      assert.equal(d.creatives.length, 0)
      assert.match(d.drafts[0].error, /未授权外部研究/)
      assert.match(d.run.reason!, /草稿未通过校验/)
    }
    await checkOffline(m.create(base).id)
    m.engine.features = ['联网搜索']
    const offline = m.create({ ...base, web: 'disabled' })
    await checkOffline(offline.id)
    await checkOffline(m.repeat(offline.id, false).id)
    const auto = await end(m.create({ ...base, web: 'auto', agentId: 'A05' }).id)
    assert.equal(auto.run.status, 'NoResult')
    assert.equal(auto.run.input.web, 'auto')
    a.capabilities.webSearch = 'auto'
    m.registry.edit(a.id, a)
    const inherited = await end(m.create(base).id)
    assert.equal(inherited.run.status, 'NoResult')
    assert.equal(inherited.run.input.web, 'auto')
    a.capabilities.webSearch = 'disabled'
    m.registry.edit(a.id, a)
    for (const web of ['auto', 'live']) assert.throws(() => m.create({ ...base, web }), /岗位未获联网权限/)
    await checkOffline(m.create(base).id)
  } finally {
    db.close()
  }
})
test('A09 无使用凭据时本地返回零条，错误版本、未来日期和无历史权限不可冒用', async () => {
  let requests = 0
  const { m, db, end } = await setup(async (job) => {
    requests++
    job.invoke('submit_creative', draft)
  })
  try {
    const original = (await end(m.create(base).id)).creatives[0]
    const input = { ...base, agentId: 'A09' }
    const noSource = await end(m.create(input).id)
    assert.equal(noSource.run.status, 'NoResult')
    assert.match(noSource.run.reason!, /未登记/)
    assert.equal(noSource.run.amount, 0)
    const reuse = {
      creativeId: original.id,
      version: 1,
      kind: '已发布',
      evidence: '模拟发布编号',
      date: beijingDate(),
    }
    assert.throws(() => m.create({ ...input, reuse: { ...reuse, version: 2 } }), /原作版本/)
    assert.throws(
      () => m.create({ ...input, reuse: { ...reuse, date: beijingDate(Date.now(), 1) } }),
      /使用日期/,
    )
    assert.throws(() => m.create({ ...input, reuse: { ...reuse, kind: '已采纳' } }))
    assert.throws(() => m.create({ ...input, reuse: { ...reuse, evidence: '   ' } }))
    assert.throws(() => m.create({ ...input, reuse, history: false }), /权限/)
    assert.throws(() => m.create({ ...base, reuse }), /权限/)
    assert.equal(requests, 1)
    assert.equal(db.entries().length, 1)
    assert.equal(beijingDate(Date.parse('2026-12-31T16:00:00Z')), '2027-01-01')
  } finally {
    db.close()
  }
})
test('停用和取消授权只改变新任务的技能清单，原运行快照保留', async () => {
  const { m, db, end } = await setup()
  try {
    const run = async () => {
      const d = await end(m.create(base).id)
      assert.equal(d.run.status, 'NoResult')
      return d.run.workdir
    }
    const first = await run()
    const topic = skillPath('meihao-topic')
    m.registry.toggle('A01-meihao-topic', false)
    const second = await run()
    assert(!existsSync(join(second, topic)))
    assert(!read(join(second, 'task/context.md')).includes('meihao-topic'))
    assert(existsSync(join(second, skillPath('creative-review'))))
    assert.equal(m.registry.selected(m.registry.get('A02').config).length, 2)
    m.registry.toggle('A01-meihao-topic', true)
    const a = m.registry.get('A01').config
    m.registry.edit(a.id, { ...a, skills: { ...a.skills, specialized: [] } })
    assert(!existsSync(join(await run(), topic)))
    assert(existsSync(join(first, topic)))
  } finally {
    db.close()
  }
})
test('企业资料版本冻结、并发修改拒绝、敏感数据拦截、隔离和权限', async () => {
  const calls: any[] = []
  const { db, m, end } = await setup(async (job) => {
    calls.push(
      job.invoke('read_workspace', { path: '../AGENTS.md' }),
      job.invoke('search_creatives', { keyword: '' }),
      job.invoke('search_products', { keyword: '' }),
      job.invoke('read_workspace', { path: '.agents/skills/creative-review/SKILL.md' }),
      job.invoke('get_company_profile', {}),
    )
  })
  const docs = db.profile().docs
  const r = m.create({ ...base, history: false })
  db.profileSave({ ...docs, 'company-profile.md': '修订版本' }, 1)
  assert.throws(() => db.profileSave(docs, 1), /版本/)
  assert.throws(() => db.profileSave({ ...docs, 'business-model.md': '底价：9000' }, 2), /移除/)
  assert.throws(() => m.create({ ...base, goal: '请使用 13800000000' }), /移除/)
  assert.throws(() => m.create({ ...base, web: 'live' }), /联网/)
  const d = await end(r.id)
  assert.equal(d.run.status, 'NoResult')
  assert(!read(join(r.workdir, 'AGENTS.md')).includes('开发指令'))
  assert(!existsSync(join(r.workdir, 'backend')))
  assert.deepEqual(
    calls.map((x) => x.success),
    [false, false, false, true, true],
  )
  assert.equal(calls[4].data.version, 1)
  assert.equal(db.profileSave(docs, 2).version, 3)
  assert.equal(db.profile().docs['business-model.md'], docs['business-model.md'])
  db.close()
})
test('逐条提交、字段校验、隐私脱敏、查重、运行失败保留成果和手动续做', async () => {
  let i = 0
  const results: any[] = []
  const { db, m, end } = await setup(async (j) => {
    if (i++ === 0) {
      results.push(j.invoke('search_creatives', { keyword: '' }))
      for (const c of [
        { ...draft, title: '号'.repeat(100) },
        { ...draft, body: '联系 13800000000' },
        { ...draft, productRefs: ['p1'] },
        { ...draft, body: '现货在售' },
        { ...draft, body: '五万元换号吗？' },
        draft,
        draft,
      ])
        results.push(j.invoke('submit_creative', c))
      throw Error('测试中断')
    }
    results.push(j.invoke('submit_creative', next))
  })
  const r = m.create({ ...base, sample: true }),
    d = await end(r.id)
  assert.equal(results[0].data.length, 1)
  assert.deepEqual(
    results.slice(1).map((x) => x.success),
    [false, false, false, false, false, true, false],
  )
  assert.equal(d.run.status, 'Partial')
  assert.equal(d.creatives.length, 1)
  assert.equal(d.drafts.length, 7)
  assert(!json(d.drafts).includes('13800000000'))
  assert(d.drafts.some((x) => x.error.includes('title')))
  assert.equal(JSON.parse(read(join(r.workdir, 'outputs/result.json'))).length, 1)
  const r2 = m.repeat(r.id, true)
  assert.notEqual(r.id, r2.id)
  assert.equal(r.task_id, r2.task_id)
  assert.equal(r2.input.count, 1)
  assert.throws(() => m.repeat(r.id, true), /运行进行中/)
  assert.equal((await end(r2.id)).run.status, 'Completed')
  assert.equal(db.entries().length, 2)
  assert.throws(() => m.repeat(r2.id, true), /达到目标/)
  db.close()
})
test('预算保护及模型、供应商、权限边界', async () => {
  let calls = 0
  const { db, m, end } = await setup(async () => {
    calls++
  })
  const runtime = m.registry.get('A01').config.runtime
  const d = await end(m.create({ ...base, runtime: { ...runtime, maxCostCny: 20 } }).id)
  assert.equal(d.run.status, 'BudgetStopped')
  assert.equal(calls, 0)
  assert.throws(() => m.create({ ...base, runtime: { ...runtime, model: 'other' } }), /模型/)
  assert.throws(() => m.create({ ...base, runtime: { ...runtime, harness: 'dsh' } }), /DSH/)
  m.engine.provider = 'changed'
  assert.throws(() => m.repeat(d.run.id, false), /供应商/)
  m.engine.available = false
  m.engine.issue = '不可用'
  assert.throws(() => m.create(base), /不可用/)
  db.close()
})
test('排队、分开运行和取消，不影响其他任务', async () => {
  const { db, m, end } = await setup(waiting)
  const a = m.create(base),
    b = m.create(base),
    c = m.create(base)
  await until(() => db.run(a.id).status === 'Running')
  assert.equal(db.run(b.id).status, 'Pending')
  m.cancel(c.id)
  db.exec("UPDATE settings SET value='2' WHERE key='concurrency'")
  m.pump()
  assert.equal(m.running.size, 2)
  assert.notEqual(a.workdir, b.workdir)
  m.cancel(a.id)
  assert.equal((await end(a.id)).run.status, 'Cancelled')
  assert.equal(db.run(b.id).status, 'Running')
  m.cancel(b.id, 'Timeout')
  assert.equal((await end(b.id)).run.status, 'Timeout')
  assert.equal(db.run(c.id).status, 'Cancelled')
  db.close()
})
test('单服务保护、迁移、意外退出恢复与历史保留', async () => {
  const { db, m, h, root, end } = await setup()
  assert.throws(() => new Manager(db, h), /已有运行服务/)
  const r = m.create(base)
  await end(r.id)
  db.exec("UPDATE task_runs SET status='Running',ended=NULL")
  db.close()
  save(join(root, 'workspace/agents/A01-topic/agent.json'), '{}')
  const other = new Store(root)
  const next = new Manager(other, h)
  assert.equal(next.detail(r.id).run.status, 'Interrupted')
  assert.equal(next.snapshot().runs.length, 1)
  assert.equal(other.get('PRAGMA user_version').user_version, 2)
  other.close()
})
test('HTTP 安全边界、SSE 事件续传、历史导出与备份', async () => {
  const { db, m, end } = await setup()
  const app = api(m)
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>((ok) => server.once('listening', ok))
  try {
    const origin = 'http://127.0.0.1:' + (server.address() as any).port + '/api/'
    const headers = { 'x-meihao': 'workspace', 'Content-Type': 'application/json' }
    assert.equal((await fetch(origin + 'state', { headers: { Origin: 'https://example.com' } })).status, 403)
    assert.equal((await fetch(origin + 'runs', { method: 'POST' })).status, 403)
    const r = await (await fetch(origin + 'runs', { method: 'POST', headers, body: json(base) })).json()
    const d = await end(r.id)
    const events = await (await fetch(origin + 'runs/' + r.id + '/events?after=' + d.events[0].seq)).text()
    assert(!events.includes('task.created'))
    assert(events.includes('task.completed'))
    assert.equal((await (await fetch(origin + 'runs/' + r.id + '/export')).json()).run.id, r.id)
    const b = await (await fetch(origin + 'backup', { method: 'POST', headers })).json()
    const copy = new DatabaseSync(b.target, { readOnly: true })
    assert.equal(copy.prepare('SELECT id FROM task_runs').get()?.id, r.id)
    copy.close()
  } finally {
    server.close()
    db.close()
  }
})
