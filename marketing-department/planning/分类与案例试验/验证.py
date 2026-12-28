"""在临时浏览器上下文中验证评审与取样。需要 Playwright 和 Chromium。"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,json
with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
    b=pw.chromium.launch()
    ctx=b.new_context(viewport={'width':1360,'height':920})
    p=ctx.new_page()
    p.set_default_timeout(3500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda dialog:dialog.accept())
    p.goto(Path(__file__).with_name('评审台.html').resolve().as_uri())
    def click(a,i=0):
        p.locator('[data-action="'+a+'"]').nth(i).click()
    def tab(v):
        p.locator('[data-action="tab"][data-id="'+v+'"]').click()
    def download(el):
        with p.expect_download() as f:p.click('#'+el)
        path=Path(d)/(el+'.json')
        f.value.save_as(path)
        return path
    assert not errors,errors
    assert p.locator('article').count()==10
    p.screenshot(path=str(Path(tempfile.gettempdir())/'mh-review-test.png'))
    tab('same')
    assert p.locator('article').count()==3
    assert all('0520' in x for x in p.locator('article h3').all_inner_texts())
    tab('edit')
    assert p.locator('.pair').count()==3
    tab('task')
    preview=lambda:p.input_value('#preview')
    assert '参考案例　0 条' in preview()
    p.select_option('#mode','demo')
    assert '参考案例　3 条' in preview() and '试读' in preview()
    p.select_option('#size','5')
    old=preview()
    p.click('#spin')
    assert '参考案例　5 条' in preview() and old!=preview()
    tab('pool')
    t=p.locator('h3').first.inner_text()
    body=p.locator('article .body').first.inner_text()
    p.locator('[data-memo]').first.fill('测试 < > "')
    click('title')
    click('full',1)
    click('reject',2)
    tab('task')
    assert '参考案例　0 条' in preview()
    tab('pool')
    click('title',4)
    tab('task')
    assert '参考案例　3 条' in preview() and t in preview() and body not in preview() and preview().count('导读　')==1
    f=download('save')
    bank=json.loads(download('bank').read_text('utf8'))
    assert len(bank)==3 and sum('body' in x for x in bank)==1 and not errors
    p.reload()
    assert '已认可标题 3 / 360' in p.inner_text('#agents')
    click('pending')
    p.set_input_files('#upload',str(f))
    p.wait_for_function("document.querySelector('#agents').textContent.includes('3 / 360')")
    assert p.locator('[data-memo]').first.input_value()=='测试 < > "'
    click('agent',1)
    tab('task')
    assert '参考案例　0 条' in preview()
    tab('raw')
    p.select_option('#range','all')
    p.fill('#search','0520')
    assert p.locator('article').count()>0
    p.fill('#search','A02-3-116')
    click('find')
    assert 'A03-06' in p.inner_text('#intro')
    tab('raw')
    click('add')
    p.select_option('#dest','A03-06')
    p.fill('#newTitle','追加的手机尾号测试稿')
    p.fill('#newBody','临时导读')
    p.click('dialog button.main')
    assert p.locator('article').count()==11
    click('full',5)
    p.reload()
    click('agent',2)
    assert '追加的手机尾号测试稿' in p.locator('article').last.inner_text()
    assert '整篇通过' in p.locator('article').last.inner_text()
    click('revise',-1)
    p.fill('#newBody','改过的导读')
    p.click('dialog button.main')
    assert '待评审' in p.locator('article').last.inner_text()
    p.evaluate("localStorage.clear()")
    p.reload()
    for n in range(3):
        click('agent',n)
        for j in range(12):
            click('cat',j)
            assert p.locator('article').count()==10
            tab('task')
            p.select_option('#mode','demo')
            assert '营销目的' in preview() and '参考案例　3 条' in preview()
    p.set_viewport_size({'width':390,'height':825})
    click('agent',0)
    assert p.evaluate('document.body.scrollWidth<=window.innerWidth')
    assert not errors,errors
    print('通过：36 类候选 / 隔离取样 / 试读轮换 / 评审与恢复 / 导出 / 跨岗追溯 / 窄屏')
    b.close()
