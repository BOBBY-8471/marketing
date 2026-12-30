import unittest
import sys
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import local_studio as app

class AdapterTest(unittest.TestCase):
    def test_exclusive_binding(self):
        with app.StudioServer(('127.0.0.1', 0), app.Handler) as server:
            with self.assertRaises(OSError):
                with app.StudioServer(server.server_address, app.Handler):
                    pass

    @patch('tools.a01_codex.Client')
    def test_text_uses_checked_connection(self, client):
        for mode, provider in [('cli','future-relay'),('openai','openai')]:
            engine=dict(provider=provider,model='fixture',effort='high')
            cli=client.return_value.__enter__.return_value
            cli.ask.return_value={'requiresOpenaiAuth':mode=='openai',
                                  'account':{'type':'chatgpt'} if mode=='openai' else None}
            cli.start.return_value=engine.copy()
            if mode=='openai':
                engine['authType']='chatgpt'
            cli.run.return_value='[{"fmt":"A"}]'
            with patch.object(app.A01,'inspected',({'options':{mode:engine}},['local-codex'])):
                data=dict(prompt='测试任务',mode=mode,engine=engine)
                self.assertEqual(app.generate(data),'[{"fmt":"A"}]')
                args=client.call_args.args[0]
                self.assertNotIn('测试任务',args)
                self.assertEqual('model_provider="openai"' in args,mode=='openai')
                self.assertTrue(cli.start.call_args.kwargs['text_only'])
                self.assertEqual(cli.run.call_args.kwargs['prompt'],'测试任务')
                with self.assertRaisesRegex(ValueError,'已变更'):
                    app.generate({**data,'engine':dict(engine,model='other')})
                cli.start.return_value=dict(engine,provider='changed')
                with self.assertRaisesRegex(RuntimeError,'连接已变化'):
                    app.generate(data)
                cli.run.assert_called_once()
                cli.reset_mock()

    def test_missing(self):
        with patch.object(app.A01,'inspected',None),self.assertRaisesRegex(ValueError,'设置默认连接'):
            app.generate({'prompt':'测试任务'})
if __name__=='__main__':
    unittest.main()
