import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Store, save, read, json, files } from '../backend/src/database/db'
import { duplicate, key, searchHistory, similarHistory, similarity } from '../backend/src/database/history'
import { Manager } from '../backend/src/runtime/manager'
import { unavailable, type Harness, type Prepared } from '../backend/src/harness/codex'
import { active, creative, type Task } from '../shared/schema'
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
  logic: {
    motive: '换一个长期使用的靓号',
    conflict: '新号码与老号码熟悉感的取舍',
    turningPoint: '重新审视选第一个号码的理由',
    outcome: '确认值得保留的特点',
  },
  brief: {
    concept: '选择',
    plan: '计划',
    action: '参与',
    assumption: '假设',
    match: '原来的号码有哪些地方是你还想保留的？',
    difference: '新场景',
  },
  productDependency: '无需商品',
  productRefs: [],
  sourceRefs: [],
  parentCreativeIds: [],
  selfReview: { strengths: ['有取舍'], weaknesses: [], risks: [] },
}
const next = {
  ...draft,
  logic: { ...draft.logic, outcome: '辨认出最喜欢的重复结构' },
  title: '选手机靓号，什么节奏读得更顺？',
  body: '回文和重复两种风格，你会怎么选？',
}
test('标题可以陈述、提问或写手机尾号，只有四连号或裸尾号不通过', () => {
  for (const title of [
    '手机号的四连号，读起来有节奏',
    '换了手机靓号，旧名片还能用多久？',
    '手机尾号只差一位',
    '手机的尾号也能这样分组',
    '靓号升级前先看看通话记录',
  ])
    assert(creative.safeParse({ ...draft, title }).success, title)
  for (const title of ['有了四连号，为什么还想换五连号？', '四连号', '这个尾号值得换吗', '好看的数字'])
    assert(!creative.safeParse({ ...draft, title, body: '正文写了手机号也不够' }).success, title)
})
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
  assert.equal(review.version, '1.3.1')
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

test('九岗按业务目标自主选题，技能教授方法，验收材料不作为示范', async () => {
  const { db, m } = await setup()
  try {
    for (const [agentId, name] of Object.entries(specialty)) {
      const role = m.registry.get(agentId)
      const skill = m.registry.selected(role.config).find((s) => s.name === name)!
      assert.match(goalFor(agentId), /营销文案/, agentId)
      assert.equal(role.config.version, '0.4.0')
      assert.equal(skill.version, ['A01', 'A08'].includes(agentId) ? '1.3.1' : '1.3.0')
      assert(goalFor(agentId).length < 110)
      assert.doesNotMatch(goalFor(agentId), /名片|包装|键盘|回拨|找不同|听写|分组/)
      assert.match(skill.content, /^## /m)
      assert.doesNotMatch(skill.content, /^\*\*.+\*\*$|正面示例|离线示例|27188888|66688888/m)
      assert.match(read(join(db.root, 'workspace/agents', role.dir, 'tests/acceptance.md')), /岗位验收/)
    }
    assert.match(
      m.registry.selected(m.registry.get('A01').config).find((s) => s.name === 'creative-review')!.content,
      /普通手机号/,
    )
    assert(!creative.safeParse({ ...draft, logic: undefined }).success)
    assert(!creative.safeParse({ ...draft, logic: { ...draft.logic, conflict: '——' } }).success)
    assert(!creative.safeParse({ ...draft, brief: { ...draft.brief, match: ' ' } }).success)
  } finally {
    db.close()
  }
})

test('明显的制作标签和未填占位符退回草稿，正文正常谈及制作和短题面仍可入库', async () => {
  const { db, m, end } = await setup(async (job) => {
    for (const invalid of [
      { title: '挑手机尾号【待填写标题】' },
      { body: '看这组示意尾号。\n制作建议：放大最后两位' },
      { body: '**营销目的**: 激发兴趣' },
      { body: '新稿试读。\n销售跟进：询问预算' },
      { body: '新稿试读。\nlogic.outcome: 对应取舍' },
      { body: '你喜欢这组尾号吗？[此处插入示意号码]' },
    ]) {
      const result = job.invoke('submit_creative', { ...draft, ...invalid })
      assert.equal(result.success, false)
      assert.match(json(result.data), /补全给消费者看的营销文案/)
    }
    const brief = { ...draft.brief, plan: '制作建议：先出示意尾号，再框出最后两位。' }
    for (const [title, body] of [
      ['制作名片时，手机尾号怎么排？', '把示意尾号放进名片样稿，拿远一点看看。'],
      ['找找手机尾号里多出的数字', '示意尾号 6688 和 66888，哪组多了一个 8？'],
    ])
      assert(
        job.invoke('submit_creative', {
          ...draft,
          title,
          body,
          brief,
          logic: { ...draft.logic, outcome: title },
        }).success,
      )
  })
  try {
    const done = await end(m.create(base).id)
    assert.equal(done.run.status, 'Completed', done.run.reason ?? '')
    assert.equal(done.creatives.length, 2)
    assert.equal(done.drafts.filter((d) => d.error.includes('补全给消费者看的营销文案')).length, 6)
  } finally {
    db.close()
  }
})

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
    assert.match(job.instructions, /完整的营销文案/)
    assert.match(job.instructions, /只复制 title 和 body/)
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
      logic: { ...draft.logic, outcome: '模拟判断' + agentId },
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
      job.invoke('get_company_profile', { sections: ['company-profile.md', 'customer-profile.md'] }),
      job.invoke('get_company_profile', { sections: ['customer-profile.md', '__proto__'] }),
      job.invoke('get_company_profile', {
        sections: ['customer-profile.md'],
        section: 'customer-profile.md',
      }),
      job.invoke('get_company_profile', { section: 'company-profile.md' }),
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
    [false, false, false, true, true, true, false, false, true],
  )
  assert.equal(calls[4].data.version, 1)
  assert.equal(Object.keys(calls[4].data.docs).length, 6)
  assert.equal(calls[5].data.version, 1)
  assert.deepEqual(calls[5].data.docs, {
    'company-profile.md': docs['company-profile.md'],
    'customer-profile.md': docs['customer-profile.md'],
  })
  assert.deepEqual(calls[8].data.docs, { 'company-profile.md': docs['company-profile.md'] })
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
test('本岗摘要、跨岗批量比对、按 ID 读取和禁止历史时的全局查重', async () => {
  const original = {
    ...draft,
    agentId: 'A08',
    title: '印包装前先选好手机尾号',
    body: '新店的包装明天就要付印。请先拿一张纸样，确认老客户回拨的时候由哪家分店负责接听，再决定把哪个联系方式印到箱子上。',
    mechanism: '从包装重印的时点看长期回拨成本',
    logic: { ...draft.logic, outcome: '确认长期回拨问题' },
  }
  let originalId = ''
  const { m, db, end } = await setup(async (j) => {
    const context = JSON.parse(j.prompt.slice(j.prompt.indexOf('{')))
    assert(!context.documents.includes('AGENTS.md'))
    assert(!context.documents.includes('memory/notes.json'))
    assert(!j.invoke('read_workspace', { path: 'AGENTS.md' }).success)
    assert.equal(read(join(j.run.workdir, 'AGENTS.md')), j.instructions)
    if (j.run.agent_id === 'A08') {
      const accepted = j.invoke('submit_creative', original)
      assert(accepted.success, json(accepted.data))
      originalId = (accepted.data as { id: string }).id
      return
    }
    if (!j.run.input.history) {
      assert(!('recentCreatives' in context))
      assert(!j.invoke('search_creatives', { keyword: '' }).success)
      assert(!j.invoke('find_similar_creatives', { text: original.body }).success)
      assert(!j.invoke('get_creative', { id: originalId }).success)
      const denied = j.invoke('submit_creative', { ...draft, body: original.body + '。' })
      assert(!denied.success)
      assert(!json(denied.data).includes(original.title))
      return
    }
    if (j.run.previous) {
      assert.equal(context.recentCreatives.length, 1)
      assert.equal(context.historyScope, '同任务最近入库')
      assert(!j.prompt.includes(draft.title))
      assert(!j.prompt.includes(draft.body))
      assert(!('previousTitles' in context))
      return
    }
    assert.deepEqual(context.recentCreatives, [])
    assert.deepEqual(j.invoke('search_creatives', { keyword: '包装' }).data, [])
    assert(!j.invoke('search_creatives', { keyword: '', agentId: 'A08' }).success)
    const batch = j.invoke('find_similar_creatives', {
      texts: ['陌生星球', original.mechanism, original.title],
    })
    assert(batch.success)
    const hits = batch.data as any[]
    assert.deepEqual(
      hits.map((h) => [h.id, h.candidate, h.matchedOn, h.score]),
      [
        [originalId, 2, 'mechanism', 1],
        [originalId, 3, 'title', 1],
      ],
    )
    assert(hits.every((h) => h.agentId === 'A08' && !('title' in h || 'body' in h)))
    assert(!j.invoke('find_similar_creatives', { text: '测试', texts: ['测试'] }).success)
    assert(!j.invoke('find_similar_creatives', { texts: Array(6).fill('测试') }).success)
    assert.deepEqual(j.invoke('find_similar_creatives', { text: '陌生星球' }).data, [])
    assert.equal((j.invoke('get_creative', { id: originalId }).data as any).body, original.body)
    for (const conflict of [
      { title: original.title + '！' },
      { body: original.body },
      { body: original.body + '再确认' },
    ]) {
      const result = j.invoke('submit_creative', { ...draft, ...conflict })
      assert(!result.success)
      assert.match(json(result.data), /重复/)
    }
    assert(j.invoke('submit_creative', { ...draft, mechanism: original.mechanism }).success)
    const own = j.invoke('search_creatives', { keyword: '最早' })
    assert(own.success)
    assert.equal((own.data as any[]).length, 1)
    assert.deepEqual(Object.keys((own.data as any[])[0]).sort(), [
      'agentId',
      'creativeType',
      'id',
      'mechanism',
    ])
  })
  try {
    const first = await end(m.create({ ...base, agentId: 'A08' }).id)
    assert.equal(first.run.status, 'Completed', first.run.reason ?? '')
    const next = await end(m.create(base).id)
    assert.equal(next.run.status, 'Completed', next.run.reason ?? '')
    assert.equal(next.drafts.filter((d) => d.error).length, 3)
    const resumed = await end(m.repeat(next.run.id, true).id)
    assert.equal(resumed.run.status, 'NoResult', resumed.run.reason ?? '')
    const blocked = await end(m.create({ ...base, history: false }).id)
    assert.match(blocked.drafts[0].error, /重复/)
    assert.equal(blocked.run.reason, '草稿未通过校验，请查看字段提示')
    assert.equal(db.get('SELECT count(*) n FROM creative_search').n, 2)
  } finally {
    db.close()
  }
})
test('跨岗逻辑检索忽略道具，不拒绝只共享动机的作品，未授权时不回显历史', async () => {
  const logic = {
    motive: '更换长期使用的号码',
    conflict: '偏爱新号码又担心失去熟客',
    turningPoint: '客人凭旧物找到联系方式',
    outcome: '决定保留原号',
    prop: '缝了旧电话的外套',
  }
  let originalId = ''
  const { db, m, end } = await setup(async (job) => {
    const agentId = job.run.agent_id
    if (agentId === 'A03') {
      const saved = job.invoke('submit_creative', { ...draft, agentId, logic })
      assert(saved.success, json(saved.data))
      originalId = (saved.data as { id: string }).id
      return
    }
    const c = { ...next, agentId, logic: { ...logic, prop: '修理记录', outcome: '决定保留原号！' } }
    const query = { candidates: [{ text: '另一种靓号', logic: c.logic }] }
    if (!job.run.input.history) {
      assert(!job.invoke('find_similar_creatives', query).success)
      const rejection = job.invoke('submit_creative', c)
      assert(!rejection.success)
      assert(!json(rejection.data).includes(originalId))
      assert(!json(rejection.data).includes(logic.prop))
      return
    }
    const changed = {
      ...c.logic,
      conflict: '审美偏好与预算',
      turningPoint: '对比尾部之外的整组结构',
      outcome: '锁定一组前后呼应的备选',
    }
    const batch = job.invoke('find_similar_creatives', {
      candidates: [
        { text: '其他灵感', logic: changed },
        ...query.candidates,
        { text: '使用另一种呈现', logic: { ...c.logic, conflict: '犹豫要不要花钱' } },
      ],
    })
    assert(batch.success, json(batch.data))
    const hits = batch.data as any[]
    assert.deepEqual(
      hits.map((h) => [h.candidate, h.id, h.matchedOn]),
      [
        [2, originalId, 'logic'],
        [3, originalId, 'logic'],
      ],
    )
    assert.equal(hits[0].matchedAxes.length, 4)
    assert.equal(hits[1].matchedAxes.length, 3)
    assert(!json(hits).includes(logic.prop))
    assert(!job.invoke('find_similar_creatives', { ...query, text: '冲突参数' }).success)
    assert(!job.invoke('find_similar_creatives', { candidates: Array(6).fill(query.candidates[0]) }).success)
    assert(!job.invoke('submit_creative', c).success)
    assert(job.invoke('submit_creative', { ...c, logic: changed }).success)
  })
  try {
    for (const [agentId, history] of [
      ['A03', true],
      ['A01', false],
      ['A08', true],
    ] as const) {
      const result = await end(m.create({ ...base, agentId, history, count: 1 }).id)
      assert.equal(result.run.status, history ? 'Completed' : 'Failed', result.run.reason ?? '')
      if (agentId !== 'A03') assert.match(result.drafts.find((d) => d.error)!.error, /logic.*重复/)
    }
    assert.equal(db.get('SELECT count(*) n FROM creative_logic').n, 2)
    assert.deepEqual(db.entry(originalId)?.logic, logic)
  } finally {
    db.close()
  }
})

test('工具统计按本次运行计算，区分缓存、用量区间、空检索、错误和历史缺失', async () => {
  let bytes = 0
  const { m, db, end } = await setup(async (j) => {
    j.usage({ inputTokens: 90, cachedInputTokens: 30 })
    j.usage({ inputTokens: 230, cachedInputTokens: 80 })
    j.usage({ inputTokens: 240, cachedInputTokens: 90, outputTokens: 25 })
    const results = [
      j.invoke('search_creatives', {}),
      j.invoke('get_creative', { id: 'missing' }),
      j.invoke('submit_creative', draft),
      j.invoke('submit_creative', next),
      j.invoke('search_creatives', { keyword: '' }),
    ]
    bytes = results.reduce((n, r) => n + Buffer.byteLength(json(r.data)), 0)
  })
  try {
    const d = await end(m.create(base).id)
    assert.equal(d.run.status, 'Completed')
    assert.deepEqual(d.metrics, {
      calls: 5,
      responseBytes: bytes,
      historyRows: 2,
      emptySearches: 1,
      uncachedInput: 150,
      inputPerEntry: 120,
    })
    assert.equal(d.run.usage.lastInputDelta, 10)
    assert.equal(d.run.usage.peakInputDelta, 140)
    db.exec('UPDATE tool_calls SET response_bytes=NULL,history_rows=NULL WHERE run_id=?', d.run.id)
    const old = m.detail(d.run.id).metrics
    assert.equal(old.responseBytes, null)
    assert.equal(old.historyRows, null)
    assert.equal(old.emptySearches, null)
  } finally {
    db.close()
  }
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
  assert.equal(other.get('PRAGMA user_version').user_version, 5)
  other.close()
})
test('旧库迁移为原作回填索引，双字相似度保持 0.86 分界，摘要有界', () => {
  mkdirSync('.local/checks', { recursive: true })
  const home = mkdtempSync(resolve('.local/checks/migrate-'))
  mkdirSync(join(home, 'data'))
  const old = new DatabaseSync(join(home, 'data/creative.sqlite'))
  old.exec(`CREATE TABLE company_profiles(version INTEGER PRIMARY KEY,created TEXT,docs TEXT);
    CREATE TABLE tool_calls(id TEXT PRIMARY KEY,run_id TEXT,tool TEXT,created TEXT,success INTEGER,duration INTEGER,error TEXT);
    CREATE TABLE creatives(id TEXT PRIMARY KEY,run_id TEXT,draft_id TEXT UNIQUE,created TEXT,payload TEXT,title_key TEXT UNIQUE,body_key TEXT UNIQUE);
    CREATE TABLE creative_versions(creative_id TEXT,version INTEGER,payload TEXT,created TEXT,PRIMARY KEY(creative_id,version));
    PRAGMA user_version=2;`)
  const glyphs = (start: number, len: number) =>
    Array.from({ length: len }, (_, i) => String.fromCodePoint(start + i)).join('')
  const body = glyphs(0x4e00, 51)
  const original = {
    ...draft,
    logic: undefined,
    body,
    creativeType: '类型'.repeat(80),
    mechanism: '机制'.repeat(400),
  }
  for (let i = 0; i < 7; i++) {
    const item = i ? { ...original, title: '手机尾号' + i, body: glyphs(0x5000 + i * 100, 51) } : original
    old
      .prepare('INSERT INTO creatives(id,payload,title_key,body_key) VALUES(?,?,?,?)')
      .run('old' + i, json(item), key(item.title), key(item.body))
    old
      .prepare('INSERT INTO creative_versions(creative_id,version,payload) VALUES(?,?,?)')
      .run('old' + i, 1, json(item))
  }
  const suit = {
    ...original,
    agentId: 'A03',
    title: '老周准备停用的手机号，还缝在十年前的西装里',
    body: '老客户从旧衣里翻到那串电话，裁缝划掉了月底停旧号的计划。',
    mechanism: '熟客翻出留在衣物上的联系方式。',
  }
  old
    .prepare('INSERT INTO creatives(id,payload,title_key,body_key) VALUES(?,?,?,?)')
    .run('suit', json(suit), key(suit.title), key(suit.body))
  const pair = {
    ...original,
    agentId: 'A02',
    title: '挑一对手机尾号时两个人都喜欢同一串',
    body: '别急着分给谁，先各自写下愿意使用的那一个，看能不能找到双方都满意的组合。',
    mechanism: '把偏好分开比较',
  }
  old
    .prepare('INSERT INTO creatives(id,payload,title_key,body_key) VALUES(?,?,?,?)')
    .run('pair', json(pair), key(pair.title), key(pair.body))
  old.close()
  const db = new Store(resolve('.'), home)
  try {
    const recent = searchHistory(db, 'A01')
    assert.deepEqual(
      recent.map((s) => s.id),
      ['old6', 'old5', 'old4', 'old3', 'old2'],
    )
    assert(Buffer.byteLength(json(recent)) <= 2048)
    assert.equal(db.entry('old0')?.version, 1)
    assert.equal(db.entry('old0')?.body, body)
    assert.equal(db.get('SELECT count(*) n FROM creative_versions').n, 7)
    assert.equal(db.get('SELECT count(*) n FROM creative_logic').n, 9)
    assert.equal(db.entry('suit')?.logic, undefined)
    const piano = '藏在琴凳里的手机号，他不换了。调律师正要换号，一位新琴主打来电话，琴凳里面贴着调音卡。'
    assert([suit.title, suit.body, suit.mechanism].every((t) => similarity(t, piano) < 0.22))
    const hits = similarHistory(db, piano)
    assert.equal(hits[0].id, 'suit')
    assert.equal(hits[0].matchedOn, 'signals')
    const partner = '合伙人配两个号码，都偏爱相同的数字，谁也不愿对方将就。'
    assert.equal(similarHistory(db, partner)[0].id, 'pair')
    assert(!similarHistory(db, '合伙人一起给工作室选一个号码').some((hit) => hit.id === 'pair'))
    assert.deepEqual(similarHistory(db, '现在打算换号'), [])
    for (const common of [42, 43, 44]) {
      const changed = body.slice(0, common + 1) + glyphs(0x6000, 50 - common)
      const score = similarity(body, changed)
      assert.equal(score, common / 50)
      assert.equal(similarHistory(db, changed)[0].score, score)
      assert.equal(duplicate(db, { ...draft, title: '新手机号', body: changed }, []), score >= 0.86)
    }
  } finally {
    db.close()
  }
})
test('人工创意库按岗分页，完整导出与原作选择均不受首页三条预览限制', async () => {
  let i = 0
  const { m, db, end } = await setup(async (j) => {
    for (let n = 0; n < j.run.input.count; n++) {
      const c = {
        ...draft,
        agentId: j.run.agent_id,
        title: '手机号测试' + i,
        logic: { ...draft.logic, outcome: '合成判断' + i },
        body: String.fromCodePoint(0x4e00 + i).repeat(160) + '可检索的末段',
      }
      i++
      const result = j.invoke('submit_creative', c)
      assert(result.success, json(result.data))
    }
  })
  const server = api(m).listen(0, '127.0.0.1')
  await new Promise<void>((ok) => server.once('listening', ok))
  try {
    for (const agentId of ['A01', 'A08']) {
      const d = await end(m.create({ ...base, agentId, count: 12 }).id)
      assert.equal(d.run.amount, 12, d.run.reason ?? '')
    }
    const origin = 'http://127.0.0.1:' + (server.address() as any).port + '/api/'
    const get = async (path: string) => (await fetch(origin + path)).json()
    const state = await get('state')
    assert.equal(state.creativeCount, 24)
    assert.equal(state.creatives.length, 3)
    const last = await get('creatives?page=2')
    assert.equal(last.items.length, 4)
    assert.equal(last.items[3].title, '手机号测试0')
    assert.equal(last.items[3].body.length, 140)
    assert(!('brief' in last.items[3]))
    const item = await get('creatives/' + last.items[3].id)
    assert.equal(item.version, 1)
    assert(item.body.endsWith('可检索的末段'))
    assert.equal((await get('creatives?agentId=A01&q=可检索的末段')).total, 12)
    assert.equal((await get('creatives?q=匹配不到')).total, 0)
    assert.equal((await get('creatives/originals')).length, 24)
    assert.deepEqual(await get('creatives/export'), db.entries())
    assert.deepEqual(
      await get('creatives/export?agentId=A01'),
      db.entries().filter((c) => c.agentId === 'A01'),
    )
    assert.equal((await fetch(origin + 'creatives?page=0')).status, 400)
  } finally {
    server.close()
    db.close()
  }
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
