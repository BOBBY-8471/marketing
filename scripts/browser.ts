import { chromium } from 'playwright'
import { defaultAudience, goalFor, beijingDate } from '../shared/roleTasks'
import { pageSize } from '../shared/schema'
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
  const { creativeCount, creatives } = await (await page.request.get(base + '/api/state')).json()
  assert.equal(creatives.length, Math.min(creativeCount, 3))
  assert(creatives.every((c: object) => !('brief' in c)))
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
      await dialog.getByText(/写出值得讨论的消费观点 · meihao-topic/).waitFor()
      await dialog.getByText('独立工作空间').click()
      await dialog.getByText('专属 · 写出值得讨论的消费观点').click()
      await dialog.locator('.guide').filter({ hasText: '找出买家真正犹豫的地方' }).waitFor()
      await shot('agent-skill')
      await page.keyboard.press('Escape')
    }
    if (n === 1 && (await page.locator('.timeline').count())) {
      await page.locator('.event').first().waitFor()
      await page.getByText(/累计输入 .* · 输出/).click()
      await page.getByText('未缓存输入', { exact: true }).waitFor()
      await page.getByText(/业务工具 .* 次 · 返回/).click()
      await page.getByText('空检索次数', { exact: true }).waitFor()
      await shot('run-metrics')
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('导出报告').click()])
      assert(file.suggestedFilename().endsWith('.json'))
    }
    if (n === 2 && creativeCount) {
      const filter = page.getByLabel('筛选数字员工')
      assert.equal(await filter.locator('option').count(), 10)
      await page.locator('.entry').first().waitFor()
      assert.equal(await page.locator('.entry').count(), Math.min(creativeCount, pageSize))
      if (creativeCount > pageSize) {
        await page.getByRole('button', { name: '下一页' }).click()
        await page.getByText(/第 2 \/ /).waitFor()
        assert.equal(await page.locator('.entry').count(), Math.min(pageSize, creativeCount - pageSize))
      }
      await filter.selectOption(creatives[0].agentId)
      await page.getByText(/匹配 \d+ 条/).waitFor()
      await page.locator('.entry').first().waitFor()
      assert(
        (await page.locator('.entry .row').allTextContents()).every((x) => x.includes(creatives[0].agentId)),
      )
      const [exported] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: '导出创意', exact: true }).click(),
      ])
      assert(exported.suggestedFilename().endsWith('.json'))
      await filter.selectOption('')
      await page.locator('.entry').first().click()
      await page.getByText('复制文案').waitFor()
      assert.equal(await page.locator('.creative details[open]').count(), 0)
      await page.getByText('营销策划与制作建议').click()
      await page.getByText('策划与制作', { exact: true }).waitFor()
      assert.equal(await page.locator('.creative details[open]').count(), 1)
      // Capture the exact payload without touching the user's clipboard.
      await page.evaluate(() => {
        let text = ''
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            async writeText(value: string) {
              text = value
            },
            async readText() {
              return text
            },
          },
        })
      })
      const headline = await page.locator('.creative h3').textContent()
      const body = await page.locator('.creative .body').textContent()
      await page.getByRole('button', { name: '复制文案' }).click()
      await page.getByText('已复制', { exact: true }).waitFor()
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), headline + '\n\n' + body)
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
    await form.getByText(/只复制标题和正文/).waitFor()
    assert.equal(await form.getByLabel('目标客户').inputValue(), defaultAudience, id)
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
      if (creativeCount)
        await page.waitForFunction(
          (n) => document.querySelectorAll('.role-input select:first-of-type option').length >= n + 1,
          creativeCount,
        )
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
        await page.locator('.guide').filter({ hasText: '先决定玩完能发现什么' }).waitFor()
      }
      await shot(width + '-' + name.replace('/', '-'))
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'Browser checks passed · 9 role launch forms, consent, reuse, paginated library, article details, metrics, export, 3 viewports',
  )
} finally {
  await browser.close()
}
