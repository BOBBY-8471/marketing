"""Optional browser e2e. All HTTP handled by an offline fixture, no real model calls."""
import json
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
            def inspect_cli():
                options = {'cli':dict(model='test-relay',provider=relay[0],effort='high')}
                if auth['account']:
                    options['openai']=dict(model='test-subscription',provider='openai',effort='high',authType='chatgpt')
                return {**auth,'options':options}, []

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
        modes = []
        singles = []
        relay = ['zhijing']
        title_agents = 'A01 A02'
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
                    if path == '/generate':
                        _,_,mode,engine=service.connection(request.post_data_json)
                        singles.append((mode,engine['provider']))
                        data={'output':json.dumps([dict(title='离线单次会话标题',fmt='A',intro='测试导读',angle='测试角度')])}
                    elif path in ('/cli/status','/cli/login','/cli/cancel'):
                        assert request.post_data_json == {}
                        if path == '/cli/login':
                            auth['state'] = 'pending'
                            service.inspected = None
                        if path == '/cli/cancel':
                            auth['state'] = 'idle'
                        data = dict(auth)
                        if service.inspected:
                            data['options']=service.inspected[0]['options']
                    else:
                        data = service.dispatch(path,request.post_data_json)
                    if path in ('/a01/start','/a02/start'):
                        starts.append(data)
                        modes.append(request.post_data_json['mode'])
                    route.fulfill(json=data)
                except ValueError as e:
                    route.fulfill(status=422,json={'error':str(e)})
            else:
                f = ROOT/'dist'/(path.strip('/') or 'index.html')
                if not f.is_file():
                    route.fulfill(status=404)
                elif f.name=='index.html':
                    route.fulfill(content_type='text/html; charset=utf-8',
                         body=f.read_text(encoding='utf8').replace('</head>',
                              '<meta name="meihao-run" content="fixture"><meta name="meihao-cli-auth" content="1">'
                              '<meta name="meihao-cli-text" content="1">'
                              f'<meta name="meihao-title-agents" content="{title_agents}"></head>'))
                else:
                    route.fulfill(path=f)
        page.context.route('**/*', mock)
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
            page.locator('#cliIndicator').get_by_text('未设置连接').wait_for()
            with page.context.expect_page() as new_tab:
                click('cliOpen')
            settings = new_tab.value
            settings.on('pageerror',lambda err:errors.append(str(err)))
            settings.set_default_timeout(6000)
            settings.wait_for_url(URL+'#/admin/cli')
            assert page.url==URL+'#/admin/agents'
            def choose(mode):
                settings.locator('input[name=cliMode][value="'+mode+'"]').check()
                settings.locator('[data-action=cliSave]').click()
                settings.get_by_text('当前默认',exact=True).wait_for()
            settings.locator('[data-action=cliLogin]').click()
            settings.locator('#cliIndicator').get_by_text('等待授权').wait_for()
            settings.reload()
            settings.locator('[data-action=cliCancel]').click()
            settings.locator('[data-action=cliLogin]').click()
            settings.locator('#cliIndicator').get_by_text('等待授权').wait_for()
            auth.update(state='idle',account={'type':'chatgpt','label':'ChatGPT · a***@e***'})
            choose('openai')
            page.locator('#cliIndicator').get_by_text('OpenAI 订阅').wait_for()
            assert not starts
            if '--images' in sys.argv:
                settings.screenshot(path=str(Path(tempfile.gettempdir())/'a01-v45-review-cli.png'))
            settings.reload()
            settings.locator('input[value=openai]:checked').wait_for()
            settings.set_viewport_size({'width':390,'height':740})
            assert settings.locator('#cliBody').evaluate('e=>e.scrollWidth<=e.clientWidth')
            settings.close()
            page.set_viewport_size({'width':1250,'height':560})
            footer=page.locator('.cliFooter').bounding_box()
            assert abs(footer['y']+footer['height']-560)<2
            click('group','风格中心')
            assert page.locator('.cliFooter').bounding_box()==footer
            snap('cli-small')
            page.reload()
            page.locator('#cliIndicator').get_by_text('OpenAI 订阅').wait_for(state='attached')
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
            assert 'OpenAI 订阅' in page.locator('#batchControls').inner_text()
            assert page.locator('#a01Mode,[data-action=a01Check]').count()==0
            assert len(starts)==0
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
            page.select_option('#planAgentId','A05')
            assert page.locator('#planCount').count()==1
            page.select_option('#planAgentId','A02')
            assert page.locator('#planCount').count()==0
            assert page.locator('#planSub').input_value()=='同价取舍'
            page.select_option('#planSub','*')
            assert '28 个独立会话' in page.locator('#demandEstimate').inner_text()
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
            with page.context.expect_page() as new_tab:
                page.locator('#planEngine [data-action=cliOpen]').click()
            settings=new_tab.value
            choose('cli')
            page.locator('#planEngine').get_by_text('zhijing / test-relay').wait_for()
            settings.close()
            assert page.locator('#planGuide').input_value()=='认证时保留表单'
            assert not page.locator('#planAuthorize').is_checked()
            assert not page.locator('#planMode').count()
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
            click('a01Start')
            page.locator('#batchProgress').get_by_text('已产出 36 / 36 条').wait_for(timeout=30000)
            assert len(starts)==3 and starts[-1]['count']==36
            assert '16,200 Token' in page.locator('#batchProgress').inner_text()
            snap('full')
            click('close')
            click('go','executions')
            # A06 window tasks also appear here, depending on the Beijing date.
            assert page.locator('.planLine').filter(has_text='A01 需求营销').count()==2
            assert page.locator('.planLine').filter(has_not_text='A06 节日营销').count()==2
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
            click('go','agents')
            title_agents = 'A01'
            page.reload()
            click('setup','A02')
            assert page.locator('#scope').input_value()=='同价取舍'
            assert page.locator('#scope option').count()==8
            page.locator('#runForm button.primary').click()
            assert page.locator('#batchRows .batchRow').count()==4
            assert len(starts)==3
            assert '尚未加载 A02' in page.locator('#batchControls').inner_text()
            assert not page.locator('[data-action=a01Start]').count()
            title_agents = 'A01 A02'
            page.reload()
            page.locator('#stage').get_by_text('查看批次').first.click()
            click('a01Start')
            page.locator('#batchProgress').get_by_text('已产出 4 / 4 条').wait_for(timeout=15000)
            assert len(starts)==4 and starts[-1]['count']==4
            assert len(list((Path(root)/'a02').glob('*/workspace')))==4
            page.reload()
            page.locator('#stage').get_by_text('查看批次').first.click()
            page.locator('#batchRows button').first.click()
            assert '话题营销研究员' in page.locator('#demandDetail').text_content()
            assert '需求营销研究员' not in page.locator('#demandDetail').text_content()
            click('a01Log')
            page.locator('#a01Progress').get_by_text('4 次工具调用',exact=False).wait_for()
            click('close')
            click('go','leads')
            assert page.locator('#dayList .dailyRow').filter(has_text='话题营销 · 同价取舍').count()==4
            assert modes==['openai','cli','cli','cli'], modes
            service.inspected=None
            page.reload()
            page.locator('#cliIndicator').get_by_text('zhijing').wait_for()
            click('go','agents')
            click('setup','A05')
            page.select_option('#amount','1')
            page.select_option('#expression','A')
            page.locator('#runForm button.primary').click()
            assert 'zhijing / test-relay' in page.locator('#singleCli').inner_text()
            click('localRun')
            page.locator('#modal').get_by_text('离线单次会话标题',exact=True).wait_for()
            assert singles==[('cli','zhijing')]
            relay[0]='another-relay'
            service.inspected=None
            page.reload()
            page.locator('#cliIndicator').get_by_text('连接已变化').wait_for()
            assert len(starts)==4
            assert not errors, errors
            print('PASS · CLI tabs, subscription and relay, A01 4+1+36, A02 4, single A05, reload, review, SS, schedule')
        finally:
            if errors:
                print(errors)
            snap('last')
            gate.set()
            browser.close()


if __name__ == '__main__':
    test()
