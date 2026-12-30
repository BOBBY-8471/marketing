from http.client import HTTPConnection
from unittest.mock import patch
import local_studio as app
import json
from pathlib import Path
import tempfile
import threading
import time
import unittest

from a01_workspace_test import ENGINE, MockAdapter, request
from tools.a01_service import Service
from tools.a01_titles import TitleTools, parse
from tools.a01_workspace import CODES


def batch(codes=('X01',), forms='ABCD', limit=2):
    tasks = [dict(id='S12345678901-'+code+fmt, round=1, code=code, fmt=fmt, count=1, examples={'SS': [], 'S': []})
             for code in codes for fmt in forms]
    return dict(id='S12345678901-batch', jobs=tasks, mode='cli', engine=ENGINE, guide='',
                groups={code+fmt: [] for code in codes for fmt in forms}, concurrency=limit,
                versions=request()['versions'], blocked=[])


class BatchTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        self.service = Service(threading.Lock(), self.path, MockAdapter)
        self.send = self.service.dispatch
        self.assertEqual(self.send('/a01/check', {})['batchVersion'], 1)

    def finish(self, data):
        for _ in range(1000):
            r = self.send('/a01/status', data)
            if r['state'] == 'finished':
                return r['items']
            time.sleep(.02)
        self.fail('batch timeout')

    def test_loopback_handler(self):
        with app.StudioServer(('127.0.0.1', 0), app.Handler) as server:
            host = '127.0.0.1:' + str(server.server_port)
            headers = {'Origin':'http://'+host, 'Content-Type':'application/json', 'X-Meihao-Run':app.TOKEN}
            def post(path, data):
                conn = HTTPConnection(host, timeout=10)
                try:
                    conn.request('POST','/a01/'+path,body=json.dumps(data),headers=headers)
                    response = conn.getresponse()
                    self.assertEqual(response.status,200)
                    return json.loads(response.read())
                finally:
                    conn.close()
            with patch.multiple(app, HOST=host, ORIGIN='http://'+host, A01=self.service):
                threading.Thread(target=server.serve_forever, daemon=True).start()
                try:
                    self.assertEqual(post('check',{})['batchVersion'],1)
                    data = batch()
                    self.assertEqual(post('start',data)['count'],4)
                    self.finish(data)
                    report = post('status',{'id':data['id']})
                    self.assertEqual(len(report['items']),4)
                    self.assertTrue(all(x['state']=='done' for x in report['items']))
                finally:
                    server.shutdown()

    def test_full_matrix(self):
        data = batch(CODES, limit=4)
        data['groups']['X01A'] = ['商务经营优秀样本']
        data['jobs'][0]['examples']['SS'].append('商务经营优秀样本')
        self.assertEqual(self.send('/a01/start', data)['count'], 36)
        items = self.finish(data)
        self.assertEqual(len({x['threadId'] for x in items}), 36)
        self.assertEqual(len({x['runId'] for x in items}), 36)
        self.assertEqual(sum(x['usage']['totalTokens'] for x in items), 36*450)
        self.assertTrue(all(x['state']=='done' and len(x['titles'])==1 for x in items))
        for item in items:
            w = self.path/item['id']/'workspace'
            task = json.loads((w/'task/request.json').read_bytes())
            self.assertEqual((task['分类'], task['句式'], task['数量']), (CODES[item['code']], item['fmt'], 1))
            cases = (w/'references/excellent-examples.md').read_text(encoding='utf-8')
            self.assertEqual('商务经营优秀样本' in cases, item['code']+item['fmt']=='X01A')
            self.assertNotIn('events', item)
            self.assertEqual(len(self.send('/a01/status', item)['events']), 6)
        with self.assertRaises(ValueError):
            self.send('/a01/start', data)
        fresh = Service(threading.Lock(), self.path, MockAdapter)
        self.assertEqual(fresh.dispatch('/a01/status', data)['items'], items)

    def test_validate_before_any_launch(self):
        for changes in [dict(count=2), dict(fmt='ABCD'), dict(round=0), dict(id='S12345678901-X01A'),
                        dict(examples={'SS':['其他分类标题'], 'S':[]})]:
            data = batch()
            data['jobs'][-1].update(changes)
            with self.assertRaises(ValueError):
                self.send('/a01/start', data)
        with self.assertRaises(ValueError):
            self.send('/a01/start', batch(limit=5))
        self.assertFalse(list(self.path.iterdir()))

    def test_format_repair_and_visibility(self):
        for fmt, title in zip('ABCD', ['手机号码甲', '手机，乙', '手机丙？', '手机，丁?']):
            r = {**request(), 'fmt':fmt, 'examples':{'SS':[],'S':[]}}
            t = TitleTools(parse(r), self.path/fmt, lambda *args, **kw: None)
            self.assertIn('指定句式：'+fmt, t.prompt)
            for doc in ('examples','skill'):
                t.invoke('read_workspace', {'document':doc})
            bad = {'titles':['问题？放中间']}
            t.invoke('find_similar',bad)
            self.assertFalse(t.invoke('submit_titles',bad)[0])
            old = t.invoke('find_similar',{'titles':r['history']})[1]['matches']
            self.assertTrue(all(x['duplicate'] and not x['similar'] for x in old))
            t.invoke('find_similar',{'titles':[title]})
            self.assertTrue(t.invoke('submit_titles',{'titles':[title]})[0])

    def test_cancel_and_restart(self):
        started = threading.Event()
        class Waiting(MockAdapter):
            @staticmethod
            def execute(tools, workspace, engine, command, mode, cancel, event):
                started.set()
                cancel.wait(4)
                raise RuntimeError('停止')
        self.service.adapter = Waiting
        data = batch(limit=1)
        self.send('/a01/start',data)
        self.assertTrue(started.wait(3))
        fresh = Service(threading.Lock(), self.path, MockAdapter)
        self.assertTrue(all(x['state']=='failed' for x in fresh.dispatch('/a01/status',data)['items']))
        self.assertEqual([x['state'] for x in self.send('/a01/status',data)['items']], ['running']+['queued']*3)
        self.assertTrue(self.send('/a01/cancel',data)['requested'])
        self.assertTrue(all(x['state']=='cancelled' for x in self.finish(data)))
        self.assertEqual(len(list(self.path.glob('*/workspace'))), 1)

    def test_racing_duplicate_and_partial_failure(self):
        barrier = threading.Barrier(2, timeout=4)
        class Race(MockAdapter):
            @staticmethod
            def execute(tools, workspace, engine, command, mode, cancel, event):
                for doc in ('examples','skill'):
                    tools.invoke('read_workspace', {'document':doc})
                title = '相同标题' if tools.task['句式']=='A' else '相同，标题'
                args = {'titles':[title]}
                assert not tools.invoke('find_similar',args)[1]['matches']
                barrier.wait()
                if not tools.invoke('submit_titles',args)[0]:
                    raise RuntimeError('重复已拦截')
        self.service.adapter = Race
        data = batch(forms='AB')
        self.send('/a01/start', data)
        items = self.finish(data)
        self.assertEqual(sorted(x['state'] for x in items),['done','failed'])
        self.assertEqual(sum(len(x['titles']) for x in items),1)
