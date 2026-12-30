"""Verify A02 isolation and the shared v3 workspace writer without running a model."""
import hashlib
import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from tools import a01_workspace as stage
from tools.a01_service import Service


class TopicWorkspaceTests(unittest.TestCase):
    def test_topic_scope(self):
        a, b = stage.A01, stage.A02
        self.assertNotEqual(a.home, b.home)
        self.assertNotEqual(a.runs, b.runs)
        self.assertNotEqual(a.skill, b.skill)
        self.assertTrue(set(a.codes).isdisjoint(b.codes))
        config = stage.settings(b)
        self.assertEqual(len(config['categories']), 7)
        self.assertNotIn('购买目的', config['categories'].values())
        self.assertEqual(config['examples'], stage.settings(a)['examples'])
        with self.assertRaises(ValueError):
            stage.release(a.home, profile=b)

    def test_reject_wrong_profile_before_start(self):
        with tempfile.TemporaryDirectory() as root:
            service = Service(threading.Lock(), Path(root), adapter=None)
            a, b = (stage.release(profile=p)['versions'] for p in (stage.A01, stage.A02))
            for path, code, versions, reason in [
                    ('/a02/start', 'X01', a, '分类'), ('/a01/start', 'H01', b, '分类'),
                    ('/a02/start', 'H01', a, '版本'), ('/a01/start', 'X01', b, '版本')]:
                with self.subTest(path=path, code=code), self.assertRaisesRegex(ValueError, reason):
                    service.dispatch(path, dict(id='S12345678901-test', code=code, count=1,
                                                fmt='A', versions=versions))
            self.assertFalse(list(Path(root).iterdir()))
            self.assertFalse(service.lock.locked())

    def test_isolated_files(self):
        profile = stage.A02
        config = stage.settings(profile)
        with tempfile.TemporaryDirectory() as root, patch.object(stage, 'ROOT', Path(root)):
            home = profile.home
            skill = home / profile.skill
            skill.parent.mkdir(parents=True)
            role = home / 'AGENTS.md'
            role.write_text('测试岗位', encoding='utf8')
            skill.write_text('测试技能', encoding='utf8')
            (home / 'review').mkdir()
            (home / 'review/AGENTS.draft.md').write_text('未确认草稿', encoding='utf8')
            manifest = home / 'config.json'
            config['confirmed'] = {}
            manifest.write_text(stage.dump(config), encoding='utf8')
            with self.assertRaisesRegex(ValueError, '尚未全部确认'):
                stage.release(profile=profile)
            config['confirmed'] = {key: hashlib.sha256(file.read_bytes()).hexdigest()
                                   for key, file in [('AGENTS', role), ('SKILL', skill)]}
            manifest.write_text(stage.dump(config), encoding='utf8')
            bundle = stage.release(profile=profile)
            for code, name in profile.codes.items():
                for fmt in stage.FORMS:
                    task = {'分类': name, '句式': fmt, '数量': 1, '补充要求': ''}
                    examples = {'SS': [], 'S': []}
                    target = profile.runs / (code + fmt) / 'workspace'
                    files = stage.prepare(bundle, task, examples, target, profile=profile)
                    self.assertEqual(set(files), {'AGENTS.md', '.agents/' + profile.skill,
                                                  'references/excellent-examples.md', 'task/request.json'})
                    self.assertEqual(json.loads(files['task/request.json']), task)
                    self.assertNotIn('未确认草稿', ''.join(files.values()))
                    self.assertNotIn('需求营销', ''.join(files.values()))
            with self.assertRaises(ValueError):
                stage.prepare(bundle, {**task, '分类': '商务经营'}, examples, home/'invalid', profile=profile)
            role.write_text('变更后的测试岗位', encoding='utf8')
            with self.assertRaisesRegex(ValueError, '与确认版本不符'):
                stage.prepare(bundle, task, examples, home/'invalid', profile=profile)
            self.assertFalse((home/'invalid').exists())
