"""Optional real CLI transport test. HTTP Responses fixture on loopback, no live model or login."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools import a01_codex as codex
from tools.a01_titles import TitleTools, parse
from tools.a01_workspace import release

TITLES = dict(zip('ABCD', ['离线甲手机靓号标题','离线乙，手机靓号标题','离线丙手机号怎么选？','离线丁，手机号怎么选？']))
EXAMPLES = dict(zip('ABCD', ['本地甲优秀样本','本地乙，优秀样本','本地丙样本吗？','本地丁，样本吗？']))


def cases(title):
    return [('read_workspace', {'document': 'skill'}), ('read_workspace', {'document': 'examples'}),
         ('find_similar', {'titles': [title]}), ('submit_titles', {'titles': [title]})]


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.path != '/v1/responses' or self.headers.get('Authorization'):
            self.send_error(403)
            return
        incoming = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        actions = cases(self.server.title) if self.server.title else []
        step = len(self.server.requests)
        self.server.requests.append(incoming)
        if step > len(actions):
            self.send_error(400)
            return
        rid = 'resp_' + str(step)
        def event(kind, **kw):
            value = json.dumps(dict(type=kind, **kw), ensure_ascii=False)
            return f'event: {kind}\ndata: {value}\n\n'
        raw = event('response.created', response={'id': rid, 'status': 'in_progress'})
        if step < len(actions):
            name, arguments = actions[step]
            item = dict(id='fc_'+str(step), type='function_call', name=name, call_id='test_'+str(step),
                        arguments=json.dumps(arguments, ensure_ascii=False), status='completed')
        else:
            item = dict(id='msg_done', type='message', role='assistant', status='completed',
                        content=[dict(type='output_text', text='已提交', annotations=[])])
        raw += event('response.output_item.added', output_index=0, item=item)
        raw += event('response.output_item.done', output_index=0, item=item)
        usage = dict(input_tokens=120, output_tokens=20, total_tokens=140,
                     input_tokens_details={'cached_tokens': 50}, output_tokens_details={'reasoning_tokens': 0})
        raw += event('response.completed', response=dict(id=rid, status='completed', output=[item], usage=usage))
        buf = raw.encode('utf8')
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Content-Length', str(len(buf)))
        self.end_headers()
        self.wfile.write(buf)


def run_form(fmt):
    title = TITLES[fmt]
    events = []
    def event(kind, message, **meta):
        events.append((kind, message, meta))
    with tempfile.TemporaryDirectory() as w, ThreadingHTTPServer(('127.0.0.1', 0), Fixture) as server:
        server.requests = []
        server.title = title
        threading.Thread(target=server.serve_forever, daemon=True).start()
        root = Path(w)
        env = {k: v for k, v in os.environ.items() if k.upper() in
               ['SYSTEMROOT','PATH','PATHEXT','TEMP','TMP','WINDIR','COMSPEC','SYSTEMDRIVE','NUMBER_OF_PROCESSORS']}
        env.update(CODEX_HOME=w, HOME=w, USERPROFILE=w, APPDATA=w, LOCALAPPDATA=w)
        command, version = codex.cli_settings(codex.executable())
        base = f'http://127.0.0.1:{server.server_port}/v1'
        command += codex.settings(['model_provider="a01_test"',
            'model_providers.a01_test={name="A01 local",base_url="'+base+'",wire_api="responses",requires_openai_auth=false,supports_websockets=false,request_max_retries=0,stream_max_retries=0}',
            'model="gpt-5.5"','model_reasoning_effort="medium"'])
        path = root / '隔离运行'
        parsed = parse(dict(code='X01', fmt=fmt, count=1, guide='', examples={'SS':[EXAMPLES[fmt]], 'S':[]},
                            versions=release()['versions'], history=[EXAMPLES[fmt]], blocked=['不应外泄的旧稿']))
        tools = TitleTools(parsed, path, event)
        stop = threading.Event()
        with codex.Client(command, path, time.monotonic()+35, stop, env) as client:
            disabled = codex.disabled_skills(client.skills())
        try:
            with codex.Client(command+disabled, path, time.monotonic()+45, stop, env) as client:
                engine = client.start(tools.role)
                assert engine['provider'] == 'a01_test'
                client.run(tools, event)
            if fmt == 'A':
                server.title = None
                batch_requests, server.requests = server.requests, []
                with codex.Client(command+disabled, path, time.monotonic()+45, stop, env) as single:
                    assert single.start('只返回正文',engine['model'],text_only=True)==engine
                    assert single.run(None,event,prompt='单次生成离线测试')=='已提交'
                assert len(server.requests)==1
                assert not any(t.get('name') in {k for k,_ in cases(title)} for t in server.requests[0]['tools'])
                server.requests = batch_requests
                print('PASS · single text generation, same local provider, no title tools')
        finally:
            server.shutdown()
            if server.requests:
                first = server.requests[0]
                available = [t.get('name', t['type']) for t in first['tools']]
                print('CLI', version, 'requests',len(server.requests),'tools',available,'event types',[e[0] for e in events])
        assert tools.accepted == [title] and len(server.requests)==5
        # CLI advertises planning, user questions and an empty skill catalogue.
        # The app accepts only item/tool/call for the three registered tools.
        assert {k for k,_ in cases(title)} == set(available) - {'update_plan', 'skills', 'request_user_input'}, available
        assert any(e[0]=='usage' for e in events)
        text = json.dumps(server.requests, ensure_ascii=False)
        assert EXAMPLES[fmt] in text and '不应外泄的旧稿' not in text
        assert all(t not in text for f,t in EXAMPLES.items() if f!=fmt)
        assert '指定句式：'+fmt in text
        assert '美号网的需求营销研究员' in text and '需求判断和标题创作方法' in text
        return client.thread


def test():
    with ThreadPoolExecutor(max_workers=2) as pool:
        threads = list(pool.map(run_form, 'ABCD'))
    assert len(set(threads)) == 4 and all(threads)
    print('PASS · 4 unique ABCD CLI threads, isolated examples, title submission and token usage')


if __name__ == '__main__':
    test()
