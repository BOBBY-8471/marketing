"""Local A01 tracking. One /start authorizes one fixed set of independent threads."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import json
import re
import threading
import time
import uuid

from . import a01_codex as codex
from .a01_workspace import RUNS, dump
from .a01_titles import BatchIndex, TitleTools, clean_titles, parse


def now():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds')


def identifier(body):
    value = body.get('id') if isinstance(body, dict) else None
    if not isinstance(value, str) or not re.fullmatch(r'S[0-9]{10,17}-[A-Za-z0-9_-]{1,80}', value):
        raise ValueError('会话编号无效，请新建 A01 会话')
    return value


def unpack(data):
    """Validate the entire batch before reserving a workspace or calling the CLI."""
    if 'jobs' not in data:
        return [(data, parse(data))], 1, None
    jobs, limit = data['jobs'], data.get('concurrency')
    groups = data.get('groups')
    if (not isinstance(jobs, list) or not 1 <= len(jobs) <= 180 or not isinstance(groups, dict)
            or type(limit) is not int or not 1 <= limit <= 4):
        raise ValueError('请检查批次任务与并发数')
    ids = {identifier(data).lower()}
    slots = set()
    parsed = []
    for job in jobs:
        sid = identifier(job).lower()
        code, fmt, turn = job.get('code'), job.get('fmt'), job.get('round')
        if not isinstance(code, str) or not isinstance(fmt, str) or type(turn) is not int or not 1 <= turn <= 5:
            raise ValueError('批次中存在无效分类、句式或轮次')
        slot = (code, fmt, turn)
        if sid in ids or slot in slots:
            raise ValueError('批次中存在重复会话或任务')
        ids.add(sid)
        slots.add(slot)
        item = parse(dict(code=code, fmt=fmt, count=job.get('count'), guide=data.get('guide', ''),
                          versions=data.get('versions'), examples=job.get('examples'),
                          history=groups.get(code + fmt), blocked=[]))
        parsed.append((job, item))
    index = BatchIndex(clean_titles(data.get('blocked'), 100000))
    return parsed, limit, index


class Service:
    def __init__(self, lock, root=RUNS, adapter=codex):
        self.lock = lock
        self.guard = threading.RLock()
        self.root = Path(root)
        self.adapter = adapter
        self.inspected = None
        self.active = {}

    def dispatch(self, route, data):
        if route == '/a01/check':
            if not self.lock.acquire(blocking=False):
                raise ValueError('已有任务正在运行或检测')
            try:
                self.inspected = None
                info, args = self.adapter.inspect_cli()
                self.inspected = (info, args)
                return {**info, 'batchVersion': 1}
            finally:
                self.lock.release()
        sid = identifier(data)
        with self.guard:
            if route == '/a01/status':
                manifest = self.root / sid / 'batch.json'
                if not manifest.is_file():
                    return self.status(sid)
                ids = json.loads(manifest.read_bytes())
                items = [self.status(child, compact=True) for child in ids]
                return {'id': sid, 'items': items, 'state': 'running' if sid in self.active else 'finished'}
            if route == '/a01/cancel':
                if sid in self.active:
                    self.active[sid].set()
                return {'requested': sid in self.active}
            if route != '/a01/start':
                raise ValueError('未识别的运行操作')
            if (self.root / sid).exists():
                raise ValueError('该会话已经启动过，请从运行记录查看，未重复调用')
            mode = data.get('mode')
            if not self.inspected or mode not in ('cli', 'openai'):
                raise ValueError('请先检测本机 CLI 并选择连接')
            info, command = self.inspected
            engine = info['options'].get(mode)
            if not engine or data.get('engine') != engine:
                raise ValueError('连接或模型已变更，请重新检测')
            parsed, limit, index = unpack(data)
            if any((self.root / job['id']).exists() for job, _ in parsed):
                raise ValueError('包含已启动过的会话，未重复调用')
            if not self.lock.acquire(blocking=False):
                raise ValueError('已有任务正在运行或检测')
            try:
                batch = 'jobs' in data
                cancel = self.active[sid] = threading.Event()
                tasks = []
                for job, item in parsed:
                    folder = self.root / job['id']
                    folder.mkdir(parents=True)
                    report = dict(id=job['id'], runId=uuid.uuid4().hex, code=job['code'], fmt=job['fmt'],
                                  engine=engine, version=info['version'], versions=item[0]['versions'],
                                  state='queued' if batch else 'running', events=[], usage=None, titles=[])
                    if batch:
                        report.update(batchId=sid, round=job['round'])
                    self.save(folder, report)
                    tasks.append((item, folder, report))
                if batch:
                    parent = self.root / sid
                    parent.mkdir()
                    (parent / 'batch.json').write_text(dump([job['id'] for job, _ in parsed]), encoding='utf-8')
                threading.Thread(target=self.run_group,
                                 args=(sid, tasks, limit, command, mode, cancel, index), daemon=True).start()
                return {'id': sid, 'count': len(tasks), 'runId': tasks[0][2]['runId']}
            except BaseException:
                self.active.pop(sid, None)
                self.lock.release()
                raise

    def status(self, sid, compact=False):
        file = self.root / sid / 'report.json'
        if not file.is_file():
            raise ValueError('未找到本次运行记录')
        report = json.loads(file.read_bytes())
        if report['state'] in ('running', 'queued') and report.get('batchId', sid) not in self.active:
            report.update(state='failed', error='本机服务已重启，本轮已中断，未自动补发')
        if compact:
            report.pop('events', None)
            report.pop('versions', None)
        return report

    def save(self, folder, report):
        with self.guard:
            tmp = folder / 'report.tmp'
            tmp.write_text(dump(report), encoding='utf-8')
            tmp.replace(folder / 'report.json')

    def run_group(self, sid, tasks, limit, command, mode, cancel, index):
        try:
            with ThreadPoolExecutor(max_workers=limit, thread_name_prefix='A01') as pool:
                futures = [pool.submit(self.work, *task, command, mode, cancel, index) for task in tasks]
                for future in futures:
                    future.result()
        finally:
            with self.guard:
                self.active.pop(sid, None)
                self.lock.release()

    def work(self, parsed, folder, report, command, mode, cancel, index):
        start = time.monotonic()
        def event(kind, message, **attrs):
            if kind == 'usage':
                report['usage'] = attrs['usage']
            else:
                report['events'].append(dict(time=now(), kind=kind, message=message, **attrs))
            if attrs.get('submitted'):
                report['titles'] = attrs['submitted']
            if 'threadId' in attrs:
                report['threadId'] = attrs['threadId']
            report['elapsed'] = round(time.monotonic() - start, 1)
            self.save(folder, report)
        try:
            if cancel.is_set():
                raise RuntimeError('已取消排队，未调用模型')
            report.update(state='running', started=now())
            tools = TitleTools(parsed, folder / 'workspace', event, index)
            event('workspace', '已准备本轮独立资料')
            if cancel.is_set():
                raise RuntimeError('已取消，未调用模型')
            self.adapter.execute(tools, folder / 'workspace', report['engine'], command, mode, cancel, event)
            if not tools.accepted:
                raise RuntimeError('未收到符合要求的标题')
            report.update(state='done', titles=tools.accepted)
        except Exception as exc:
            report.update(state='cancelled' if cancel.is_set() else 'failed', error=codex.clean_error(exc))
        finally:
            report.update(completed=now(), elapsed=round(time.monotonic() - start, 1))
            self.save(folder, report)
