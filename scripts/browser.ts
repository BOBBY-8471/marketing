import { chromium } from 'playwright'
import { goalFor, beijingDate } from '../shared/roleTasks'
import { mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const browser = await chromium.launch({ headless: true })
const base = process.env.APP_URL || 'http://127.0.0.1:4317'
const dir = '.local/ui'
mkdirSync(dir, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1450, height: 980 }, locale: 'zh-CN' })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(base)
  await page.getByRole('heading', { name: '工作概览' }).waitFor()
  const shot = async (name: string) => {
    await page.screenshot({ path: dir + '/' + name + '.png', fullPage: true })
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      name + ' horizontal overflow',
    )
  }
  await shot('home')
  for (const [n, title] of ['数字员工', '运行调试', '创意库', '运行记录', '工作空间', '系统设置'].entries()) {
    await page.locator('aside').getByTitle(title, { exact: true }).click()
    await page.getByRole('heading', { name: title, exact: true }).waitFor()
    if (n === 0) {
      await page.getByRole('button', { name: '配置', exact: true }).first().click()
      await page.getByText('保存配置').waitFor()
      const dialog = page.getByRole('dialog')
      await dialog.getByText(/让双方都愿意开口 · meihao-topic/).waitFor()
      await dialog.getByText('独立工作空间').click()
      await dialog.getByText('专属 · 让双方都愿意开口').click()
      await dialog.locator('.guide').filter({ hasText: '谁先知道新号' }).waitFor()
      await shot('agent-skill')
      await page.keyboard.press('Escape')
    }
    if (n === 1 && (await page.locator('.timeline').count())) {
      await page.locator('.event').first().waitFor()
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('导出报告').click()])
      assert(file.suggestedFilename().endsWith('.json'))
    }
    if (n === 2 && (await page.locator('.entry').count())) {
      await page.locator('.entry').first().click()
      await page.getByText('复制文案').waitFor()
      await page.keyboard.press('Escape')
    }
    if (n === 4) {
      await page.getByText('技能 Skills').click()
      assert.equal(await page.locator('.skill-card').count(), 10)
      const filter = page.getByLabel('按技能归属筛选')
      for (const [owner, skill] of [
        ['common', 'creative-review'],
        ['A06', 'meihao-festival'],
        ['A09', 'meihao-reuse'],
      ]) {
        await filter.selectOption(owner)
        assert.equal(await page.locator('.skill-card').count(), 1)
        await page.getByText('预览 SKILL.md').click()
        await page.locator('.skill-card .guide').waitFor()
        const source = page.getByText('查看源文件 · ' + skill)
        await source.click()
        await page
          .locator('.skill-card pre')
          .filter({ hasText: 'name: ' + skill })
          .waitFor()
        await source.click()
        if (owner === 'A06') await shot('festival-skill')
      }
      await page.getByText('工具 Tools').click()
      await page.getByText('提交创意', { exact: true }).waitFor()
      await page.getByText('企业资料', { exact: true }).first().click()
    }
    await shot('page' + n)
  }
  for (let n = 1; n <= 9; n++) {
    const id = 'A0' + n
    await page.locator('aside').getByTitle('数字员工').click()
    const card = page.locator('.agent').filter({ has: page.getByText(id, { exact: true }) })
    assert.equal(await card.getByText('允许实时搜索', { exact: true }).count(), 1, id)
    const launch = card.getByRole('button', { name: '立即运行' })
    await launch.waitFor()
    assert(await launch.isEnabled(), id)
    await launch.click()
    const form = page.locator('form')
    await form.getByLabel('数字员工').waitFor()
    assert.equal(await form.getByLabel('数字员工').inputValue(), id)
    assert.equal(await form.getByLabel('任务要求').inputValue(), goalFor(id))
    assert(await form.getByRole('button', { name: '开始运行' }).isEnabled(), id)
    const web = form.getByLabel('联网策略')
    assert.equal(await web.inputValue(), 'live', id)
    await web.selectOption('disabled')
    assert.equal(await web.inputValue(), 'disabled', id)
    if (n === 5 || n === 6) {
      await form.getByText('本次允许实时搜索').click()
      assert.equal(await web.inputValue(), 'live')
      if (n === 6) await shot('calendar-config')
      await web.selectOption('disabled')
      await form.getByLabel('数字员工').selectOption('A07')
      assert.equal(await web.inputValue(), 'live')
      assert.equal(await form.getByLabel('任务要求').inputValue(), goalFor('A07'))
    } else await web.selectOption('live')
    if (n === 9) {
      await form.getByText('未指定原作，仅执行本地检查').waitFor()
      const originals = form.getByLabel('已实际使用的原作')
      if ((await originals.locator('option').count()) > 1) {
        await originals.selectOption({ index: 1 })
        await form.getByLabel('最近使用日期').fill(beijingDate())
        await form.getByRole('textbox', { name: '实际使用凭据', exact: true }).fill('仅测试前端表单，不提交')
        await form.getByText(/距建议间隔还差/).waitFor()
        await shot('reuse-config')
        await form.getByLabel('数字员工').selectOption('A02')
        assert.equal(await form.getByRole('textbox', { name: '实际使用凭据', exact: true }).count(), 0)
      }
    }
  }
  await page.locator('aside').getByTitle('工作概览').click()
  await page.getByRole('button', { name: '新建任务' }).click()
  await page.getByRole('button', { name: '开始运行' }).waitFor()
  assert.equal(await page.getByLabel('联网策略').inputValue(), 'live')
  await shot('new')
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 860 })
    for (const name of [
      'home',
      'agents',
      'debug/new',
      'debug/A06',
      'debug/A09',
      'debug',
      'library',
      'history',
      'workspace',
      'workspace/skills',
      'settings',
    ]) {
      await page.goto(base + '/#' + name)
      await page.waitForFunction(() =>
        document.title.startsWith(document.querySelector('main h1')?.textContent || '!'),
      )
      await page.waitForTimeout(120)
      if (name === 'workspace/skills') {
        await page.getByLabel('按技能归属筛选').selectOption('A02')
        await page.getByText('预览 SKILL.md').click()
        await page.locator('.guide').filter({ hasText: '068868' }).waitFor()
      }
      await shot(width + '-' + name.replace('/', '-'))
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'Browser checks passed · 9 role launch forms, role defaults, search consent, reuse, preview, export, 3 viewports',
  )
} finally {
  await browser.close()
}
