import unittest
import sys
from types import SimpleNamespace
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

    @patch('local_studio.executable',return_value='codex')
    @patch('local_studio.subprocess.run')
    def test_result(self,run,which):
        def fake_call(args,**kwargs):
            self.assertNotIn('测试任务',args)
            self.assertIn('测试任务',kwargs['input'].decode())
            self.assertEqual(args[args.index('--sandbox')+1],'read-only')
            self.assertFalse(kwargs['shell'])
            Path(args[args.index('--output-last-message')+1]).write_text('[{"fmt":"A"}]',encoding='utf-8')
            return SimpleNamespace(returncode=0)
        run.side_effect=fake_call
        self.assertEqual(app.generate('测试任务'),'[{"fmt":"A"}]')
    @patch('local_studio.executable',side_effect=RuntimeError('未找到'))
    def test_missing(self,which):
        with self.assertRaisesRegex(ValueError,'未找到'):
            app.generate('空')
if __name__=='__main__':
    unittest.main()
