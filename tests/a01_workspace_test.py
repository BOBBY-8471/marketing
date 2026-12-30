import json
import tempfile
import threading
import time
import unittest
from pathlib import Path

from tools import a01_workspace as stage
from tools.a01_service import Service
from tools.a01_titles import TitleTools, parse, similarity, key

ENGINE = dict(model='fixture', provider='local', effort='test')


def request():
    return dict(code='X01', id='S12345678901-X01-test', count=1, fmt='A', guide='仅本轮可见',
                versions=stage.release()['versions'], examples={'SS': ['本类优质标题'], 'S': []},
                history=['本类优质标题', '门店留了一个尾号1234的手机号'],
                blocked=['其他分类的标题', '历史差评素材'], mode='cli', engine=ENGINE)


class MockAdapter:
    @staticmethod
    def inspect_cli():
        return {'version':'offline', 'options':{'cli':ENGINE}}, []

    @staticmethod
    def execute(tools, workspace, engine, command, mode, cancel, event):
        event('thread','离线测试',threadId=workspace.parent.name)
        for doc in ('skill','examples'):
            assert tools.invoke('read_workspace', {'document':doc})[0]
        fmt=tools.task['句式']
        title={'A':'模拟手机靓号新标题','B':'模拟手机号，留个纪念','C':'哪一个模拟手机号？','D':'模拟手机靓号，怎么选？'}[fmt]
        if tools.task['分类']!='商务经营':
            title=tools.task['分类']+title
        args={'titles':[title]}
        assert tools.invoke('find_similar', args)[0]
        assert tools.invoke('submit_titles', args)[0]
        event('usage','test',usage={'totalTokens':300})
        event('usage','test',usage={'totalTokens':450})


class A01WorkspaceTests(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.path=Path(t.name)
        self.service=Service(threading.Lock(), self.path, MockAdapter)

    def test_files(self):
        stage.build(check=True)
        for code,name in stage.CODES.items():
            req=request()
            req.update(code=code,examples={'SS':[],'S':[]},history=[])
            tools=TitleTools(parse(req),self.path/code,lambda *a,**k:None)
            docs=[p for p in (self.path/code).rglob('*') if p.is_file()]
            self.assertEqual(len(docs),4)
            content=''.join(stage.read(p) for p in docs)
            self.assertIn(name,tools.prompt)
            self.assertNotIn('分类理解',content)
            self.assertNotIn('营销切入点',content)
            self.assertNotIn('其他分类的标题',content)
            self.assertNotIn('退回',content)
            self.assertNotIn('本类优质标题',content)
        with self.assertRaises(ValueError):
            parse({**request(),'versions':{}})
        with self.assertRaises(ValueError):
            parse({**request(),'code':'../X02'})
        with self.assertRaises(ValueError):
            parse({**request(),'examples':{'SS':['重复']*21,'S':[]}})

    def test_tools(self):
        self.assertGreaterEqual(similarity(key('烘焙店更换订货手机号留住几年前的老顾客'),
                                           key('几年前的老顾客，换了手机号怎么找回烘焙店')), .56)
        tools=TitleTools(parse(request()),self.path/'a',lambda *a,**k:None)
        args={'titles':['新题']}
        self.assertFalse(tools.invoke('submit_titles',args)[0])
        self.assertFalse(tools.invoke('read_workspace',{'document':'../outside'})[0])
        with self.assertRaises(RuntimeError):
            tools.invoke('unregistered',{})
        for doc in ('skill','examples'):
            self.assertTrue(tools.invoke('read_workspace',{'document':doc})[0])
        self.assertFalse(tools.invoke('submit_titles',args)[0])
        hit=tools.invoke('find_similar',{'titles':['其他分类的标题','门店留了一个尾号2222的手机号']})[1]
        self.assertNotIn('其他分类的标题',json.dumps(hit,ensure_ascii=False))
        self.assertTrue(hit['matches'][0]['duplicate'])
        self.assertNotIn('1234',json.dumps(hit,ensure_ascii=False))
        self.assertFalse(tools.invoke('submit_titles',{'titles':['其他分类的标题']})[0])
        self.assertTrue(tools.invoke('find_similar',args)[0])
        self.assertTrue(tools.invoke('submit_titles',args)[0])
        self.assertFalse(tools.invoke('submit_titles',args)[0])

    def test_job_and_restart(self):
        r=request()
        send=self.service.dispatch
        with self.assertRaises(ValueError):
            send('/a01/start',r)
        send('/a01/check',{})
        with self.assertRaises(ValueError):
            send('/a01/start',{**r,'engine':{'model':'switched'}})
        send('/a01/start',r)
        for _ in range(250):
            report=send('/a01/status',r)
            if report['state']!='running':
                break
            time.sleep(.02)
        self.assertEqual(report['state'],'done')
        self.assertEqual(report['usage']['totalTokens'],450)
        self.assertEqual(report['titles'],['模拟手机靓号新标题'])
        self.assertEqual(len([e for e in report['events'] if 'tool' in e]),4)
        fresh=Service(threading.Lock(), self.path, MockAdapter)
        self.assertEqual(fresh.dispatch('/a01/status',r),report)
        with self.assertRaises(ValueError):
            fresh.dispatch('/a01/start',r)
        with self.assertRaises(ValueError):
            send('/a01/status',{'id':'../x'})


if __name__ == '__main__':
    unittest.main()
