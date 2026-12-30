"""Optional browser e2e. All HTTP handled by an offline fixture, no real model calls."""
import sys
import tempfile
import threading
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from a01_workspace_test import MockAdapter, Service

ROOT = Path(__file__).resolve().parents[1]
URL = 'http://127.0.0.1:8450/'


def test():
    with tempfile.TemporaryDirectory() as root, sync_playwright() as pw:
        gate = threading.Event()
        class PausingMock(MockAdapter):
            @staticmethod
            def execute(tools, *args):
                assert gate.wait(20)
                if tools.task['补充要求']=='离线通跑':
                    tool_call = tools.invoke
                    def run_unique(name, data):
                        if 'titles' in data:
                            data = {'titles':['通跑'+t for t in data['titles']]}
                        return tool_call(name, data)
                    tools.invoke = run_unique
                MockAdapter.execute(tools, *args)

        service = Service(threading.Lock(), Path(root), PausingMock)
        starts = []
        auth = {'state':'idle', 'version':'offline', 'account':None}
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1400, 'height': 920})
        errors = []
        def mock(route):
            request = route.request
            path = urlsplit(request.url).path
            if not request.url.startswith(URL):
                route.abort()
            elif request.method == 'POST':
                assert request.headers['x-meihao-run']=='fixture'
                try:
                    if path in ('/cli/status','/cli/login','/cli/cancel'):
                        assert request.post_data_json == {}
                        if path == '/cli/login':
                            auth['state'] = 'pending'
                        if path == '/cli/cancel':
                            auth['state'] = 'idle'
                        data = auth
                    else:
                        data = service.dispatch(path,request.post_data_json)
                    if path == '/a01/start':
                        starts.append(data)
                    route.fulfill(json=data)
                except ValueError as e:
                    route.fulfill(status=422,json={'error':str(e)})
            else:
                f = ROOT/'dist'/(path.strip('/') or 'index.html')
                if not f.is_file():
                    route.fulfill(status=404)
                elif f.name=='index.html':
                    route.fulfill(content_type='text/html; charset=utf-8',
                         body=f.read_text(encoding='utf8').replace('</head>','<meta name="meihao-run" content="fixture"><meta name="meihao-cli-auth" content="1"></head>'))
                else:
                    route.fulfill(path=f)
        page.route('**/*', mock)
        page.set_default_timeout(5000)
        page.on('pageerror',lambda err: errors.append(str(err)))
        def click(action, arg=None):
            sel='[data-action="'+action+'"]'+('' if not arg else '[data-arg="'+arg+'"]')
            page.locator(sel).first.click()
        def snap(name):
            if '--images' in sys.argv:
                page.screenshot(path=str(Path(tempfile.gettempdir()) / ('a01-v45-review-'+name+'.png')))
        try:
            page.goto(URL+'#/admin/agents')
            page.locator('#cliIndicator').get_by_text('OpenAI 未登录').wait_for()
            click('cliOpen')
            click('cliLogin')
            page.locator('#cliDialog').get_by_text('等待授权').wait_for()
            page.reload()
            page.locator('#cliIndicator').get_by_text('等待授权').wait_for()
            click('cliOpen')
            click('cliCancel')
            page.locator('#cliDialog').get_by_role('button',name='登录 ChatGPT',exact=True).wait_for()
            click('cliLogin')
            page.locator('#cliDialog').get_by_text('等待授权').wait_for()
            auth.update(state='idle',account={'type':'chatgpt','label':'ChatGPT · a***@e***'})
            page.locator('#cliDialog').get_by_text('ChatGPT 已登录').wait_for()
            page.locator('#cliDialog .cliModel').wait_for()
            assert not starts
            snap('cli')
            click('cliClose')
            page.set_viewport_size({'width':1250,'height':560})
            footer=page.locator('.cliFooter').bounding_box()
            assert abs(footer['y']+footer['height']-560)<2
            click('group','风格中心')
            assert page.locator('.cliFooter').bounding_box()==footer
            snap('cli-small')
            page.set_viewport_size({'width':390,'height':740})
            page.locator('#top [data-action=menu]').click()
            click('cliOpen')
            page.locator('#cliDialog .cliModel').wait_for()
            assert page.locator('#cliDialog').evaluate('e=>e.scrollWidth<=e.clientWidth')
            snap('cli-mobile')
            click('cliClose')
            page.set_viewport_size({'width':1400,'height':920})
            click('setup','A01')
            assert page.locator('#rounds').input_value()=='1'
            assert page.locator('#expression').input_value()=='ABCD'
            assert '4 个独立会话' in page.locator('#demandEstimate').inner_text()
            assert not page.locator('#useBad').count()
            page.select_option('#scope','*')
            assert '36 个独立会话' in page.locator('#demandEstimate').inner_text()
            page.select_option('#rounds','2')
            assert '72 个独立会话' in page.locator('#demandEstimate').inner_text()
            page.select_option('#rounds','1')
            page.select_option('#scope','商务经营')
            snap('new')
            page.locator('#runForm button.primary').click()
            assert page.locator('#batchRows .batchRow').count()==4
            assert page.locator('#a01Mode').input_value()==''
            assert len(starts)==0
            click('a01Check')
            page.select_option('#a01Mode','cli')
            snap('debug')
            click('a01Start')
            page.locator('#batchProgress').get_by_text('运行中',exact=True).wait_for()
            page.wait_for_function("document.getElementById('batchProgress').innerText.includes('排队 2')",timeout=10000)
            page.reload()
            page.locator('#stage').get_by_text('查看批次').first.click()
            gate.set()
            assert len(starts)==1
            page.locator('#batchProgress').get_by_text('已产出 4 / 4 条').wait_for()
            assert '1,800 Token' in page.locator('#batchProgress').inner_text()
            snap('batch')
            page.locator('#batchRows button').first.click()
            page.locator('button[data-action=approve]').wait_for()
            click('a01Log')
            page.locator('#a01Progress').get_by_text('4 次工具调用',exact=False).wait_for()
            assert '450' in page.locator('#a01Progress').inner_text()
            snap('submitted')
            click('close')
            click('go','leads')
            assert '模拟手机靓号新标题' in page.locator('#stage').inner_text()
            assert '待审核' not in page.locator('#stage').inner_text()
            candidate=page.locator('#dayList .dailyRow').filter(has_text='模拟手机靓号新标题')
            assert candidate.locator('.leadActions button').all_inner_texts()==['入库','不入库','详情']
            snap('leads')
            candidate.get_by_role('button',name='详情',exact=True).click()
            assert '模拟手机靓号新标题' in page.locator('#demandDetail').inner_text()
            click('close')
            candidate.get_by_role('button',name='入库',exact=True).click()
            assert not page.locator('#modal').is_visible()
            assert '已入库' in candidate.inner_text()
            assert page.locator('#dayList .leadActions').count()==3
            snap('admitted')
            click('go','library')
            page.get_by_text('模拟手机靓号新标题',exact=True).first.click()
            click('setRank','SS')
            click('close')
            click('go','agents')
            for code in ('X01','X02'):
                click('demandOpen','X01')
                if code != 'X01':
                    click('demandOpen',code)
                click('demandRun',code)
                page.locator('#runForm button.primary').click()
                page.locator('#batchRows button').first.click()
                page.locator('#demandDetail summary').first.click()
                assert ('模拟手机靓号新标题' in page.locator('#demandDetail').inner_text()) == (code=='X01')
                assert '内容导读' not in page.locator('#demandDetail').text_content()
                click('close')
                click('go','agents')
            page.goto(URL+'#/admin/schedule')
            click('planEdit')
            page.select_option('#planAgentId','A02')
            assert page.locator('#planCount').count()==1
            page.select_option('#planAgentId','A01')
            page.select_option('#planSub','*')
            page.select_option('#planTrigger','auto')
            page.fill('#planTime','00:00')
            page.fill('#planGuide','离线通跑')
            snap('schedule')
            page.locator('#planForm button.primary').click()
            page.locator('#stage').get_by_text('查看批次').first.click()
            assert page.locator('#batchRows .batchRow').count()==36
            assert page.locator('#batchProgress').inner_text().find('已产出 0 / 36')>=0
            click('close')
            page.reload()
            assert page.locator('#stage .planLine').count()==1
            click('planEdit')
            page.select_option('#planSub','身份表达')
            page.select_option('#expression','D')
            page.select_option('#planTrigger','generate')
            page.fill('#planTime','00:00')
            page.fill('#planGuide','认证时保留表单')
            page.locator('#planEngine [data-action=cliOpen]').click()
            page.locator('#cliDialog .cliModel').wait_for()
            click('cliClose')
            assert page.locator('#planGuide').input_value()=='认证时保留表单'
            assert page.locator('#planMode').input_value()==''
            assert not page.locator('#planAuthorize').is_checked()
            click('planDetect')
            page.select_option('#planMode','cli')
            page.locator('#planForm button.primary').click()
            assert page.locator('#planForm').count()==1
            page.locator('#planAuthorize').check()
            snap('authorize')
            page.locator('#planForm button.primary').click()
            page.get_by_text('已产出 1 / 1',exact=False).first.wait_for(timeout=10000)
            assert len(list(Path(root).glob('*/workspace')))==5
            page.reload()
            assert len(list(Path(root).glob('*/workspace')))==5
            assert len(starts)==2
            page.locator('.planLine').filter(has_text='全部九类').get_by_text('查看批次').click()
            click('a01Check')
            page.select_option('#a01Mode','cli')
            click('a01Start')
            page.locator('#batchProgress').get_by_text('已产出 36 / 36 条').wait_for(timeout=30000)
            assert len(starts)==3 and starts[-1]['count']==36
            assert '16,200 Token' in page.locator('#batchProgress').inner_text()
            snap('full')
            click('close')
            click('go','executions')
            assert page.locator('.planLine').count()==2
            click('go','leads')
            assert page.locator('#dayList .dailyRow').count()==41
            assert page.locator('#dayList .dailyRow').filter(has_text='通跑').count()==36
            page.fill('#term','通跑')
            reject = page.locator('#dayList .dailyRow').first
            title = reject.locator('.title').inner_text()
            reject.get_by_role('button', name='不入库',exact=True).click()
            assert not page.locator('#modal').is_visible()
            assert page.locator('#term').input_value()=='通跑'
            assert page.locator('#dayList .dailyRow').count()==35
            page.reload()
            assert page.locator('#dayList .dailyRow').count()==40
            assert page.locator('#dayList').get_by_text(title,exact=True).count()==0
            assert page.locator('#dayList .leadActions').count()==39
            assert not errors, errors
            print('PASS · browser batch 4+1+36, reload, approval, SS, schedule, 41 results, 2 planned batches')
        finally:
            if errors:
                print(errors)
            snap('last')
            gate.set()
            browser.close()


if __name__ == '__main__':
    test()
