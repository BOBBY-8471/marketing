// Explicit paid integration check, never invoked by npm test.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import express from 'express'
import { Store, save, files, read } from '../backend/src/database/db'
import { Manager } from '../backend/src/runtime/manager'
import { api } from '../backend/src/api/app'
import { active } from '../shared/schema'
mkdirSync('.local/checks', { recursive: true })
const root = mkdtempSync(resolve('.local/checks/live-'))
for (const f of files('workspace')) save(join(root, 'workspace', f), read(join('workspace', f)))
const db = new Store(root),
  m = new Manager(db)
await m.inspect()
assert(m.engine.available, m.engine.issue)
const app = api(m)
app.use(express.static(resolve('dist')))
const server = app.listen(0, '127.0.0.1')
await new Promise<void>((ok) => server.once('listening', ok))
const base = 'http://127.0.0.1:' + (server.address() as any).port
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
  page.setDefaultTimeout(20000)
  await page.goto(base + '/#workspace')
  const edit = page.locator('textarea.doc')
  const original = await edit.inputValue()
  await edit.fill(original + '\n测试版本')
  await page.getByText('保存新版本').click()
  await page.getByText('已生成新的企业资料版本').waitFor()
  await page.getByLabel('资料版本').selectOption('1')
  await page.getByText('恢复为新版本').click()
  await page.waitForFunction(() => document.querySelector<HTMLSelectElement>('select.auto')?.value === '3')
  assert.deepEqual(db.profile(1).docs, db.profile(3).docs)
  console.log('company restore ok')
  await page.goto(base + '/#debug/new')
  await page.getByLabel('联网策略').selectOption('disabled')
  await page
    .getByLabel('任务要求')
    .fill(
      '这次只验证功能。先调用 get_company_profile 了解企业定位，再查询历史创意。只用一句话报告是否有历史参考，不提交创意，不联网。',
    )
  const stream = page.waitForResponse((r) => r.url().includes('/events?after=') && r.status() === 200)
  await page.getByText('开始运行').click()
  await stream
  await page.getByText(/只读会话已建立/).waitFor()
  const existing = db.runs()[0]
  assert.equal(existing.status, 'Running')
  await page.getByText('取消任务').click()
  await page.locator('.tag', { hasText: '已取消' }).waitFor()
  assert.equal(db.run(existing.id).status, 'Cancelled')
  console.log('SSE and UI cancellation verified')
  const a = structuredClone(m.registry.get('A01').config)
  a.capabilities.webSearch = 'live'
  a.runtime.reasoningEffort = 'low'
  a.runtime.timeoutSeconds = 100
  m.registry.edit(a.id, a)
  const next = m.create({
    agentId: 'A01',
    goal: '这是一个独立的公开资料搜索能力验证。请使用原生网页搜索，仅搜索“香港天文台 二十四节气”，核实该机构是否提供节气资料。不要将任何企业、客户或工作区信息放入检索词。只回复一个来源网页和一句话，不提交创意。无法调用时如实说明。',
    count: 1,
    history: false,
    web: 'live',
  })
  assert.notEqual(existing.workdir, next.workdir)
  while (active.includes(db.run(next.id).status)) await delay(500)
  const d = m.detail(next.id)
  console.log(d.events.map((e) => [e.type, e.message]))
  assert.equal(d.run.config.runtime.reasoningEffort, 'low')
  save(join(root, 'validation.json'), JSON.stringify({ first: m.detail(existing.id), second: d }, null, 2))
  console.log('checks saved', root)
  if (!d.events.some((e) => e.type === 'research.finished')) process.exitCode = 1
} finally {
  await browser.close()
  m.shutdown()
  server.close()
  await delay(500)
  db.close()
}
