"""A01 stdio transport for Codex CLI. No authentication file access."""
import json
import os
from pathlib import Path
import queue
import re
import shutil
import subprocess
import tempfile
import threading
import time

from .a01_titles import TOOLS
from .a01_workspace import TITLE_PROFILES

FLAGS = ('shell_tool apps plugins multi_agent multi_agent_v2 browser_use computer_use hooks '
         'image_generation code_mode request_permissions_tool memories skill_mcp_dependency_install '
         'unified_exec unbounded_connection_retries view_image default_mode_request_user_input').split()
HIDDEN = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
STOP = '本轮已取消'


def executable():
    if os.name == 'nt':
        vendor = Path(os.environ.get('APPDATA', '')) / 'npm/node_modules/@openai/codex/node_modules/@openai'
        candidates = list(vendor.glob('codex-win32-*/vendor/*/*/codex.exe'))
        if candidates:
            return str(candidates[0])
    path = shutil.which('codex.exe' if os.name == 'nt' else 'codex')
    if not path:
        raise RuntimeError('未找到 Codex CLI 原生程序')
    return path


def clean_error(message):
    text = str(message).splitlines()[0][:450] if message else 'Codex CLI 未完成请求'
    text = re.sub(r'https?://\S+|[A-Za-z0-9_./+=-]{38,}', '[已省略]', text)
    return re.sub(r'(?i)(bearer|token|api[ _-]?key|authorization|password)\s*[:= ]\s*\S+', '[已隐去]', text)[:240]


def settings(opts):
    return [s for option in opts for s in ('-c', option)]


def cli_settings(exe):
    def run(*a):
        result = subprocess.run([exe, *a], timeout=12, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                creationflags=HIDDEN, text=True, encoding='utf8', errors='replace')
        if result.returncode:
            raise RuntimeError('无法读取 CLI 版本或功能列表')
        return result.stdout
    features = {s.split()[0] for s in run('features', 'list').splitlines() if s.strip()}
    if 'shell_tool' not in features:
        raise RuntimeError('当前 CLI 无法确认命令工具已关闭')
    args = [exe, 'app-server', '--stdio']
    for name in FLAGS:
        if name in features:
            args.extend(['--disable', name])
    if 'skip_host_skill_discovery' in features:
        args.extend(['--enable', 'skip_host_skill_discovery'])
    args += settings(['mcp_servers={}', 'mcp_servers.node_repl={enabled=false,command="disabled"}',
                      'mcp_servers.chatcut_desktop={enabled=false,command="disabled"}', 'project_doc_max_bytes=0',
                      'web_search="disabled"', 'sandbox_mode="read-only"', 'approval_policy="never"',
                      'analytics.enabled=false'])
    return args, run('--version').strip()


class Client:
    def __init__(self, command, cwd, deadline, cancel, env=None):
        self.command, self.cwd = command, str(cwd.resolve())
        self.deadline, self.cancel = deadline, cancel
        self.env = env
        self.seq = 0
        self.events = queue.Queue()
        self.thread = None
        self.turn = None

    def __enter__(self):
        self.child = subprocess.Popen(self.command, cwd=self.cwd, env=self.env, shell=False,
                                      creationflags=HIDDEN, stdin=subprocess.PIPE,
                                      stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        def consume():
            try:
                for line in self.child.stdout:
                    self.events.put(json.loads(line))
            except (ValueError, OSError):
                pass
            finally:
                self.events.put(None)
        threading.Thread(target=consume, daemon=True).start()
        try:
            self.ask('initialize', {'clientInfo': {'name': 'meihao_a01', 'version': '3.0.0'},
                                    'capabilities': {'experimentalApi': True}})
            self.send({'method': 'initialized', 'params': {}})
        except BaseException:
            self.close()
            raise
        return self

    def send(self, packet):
        self.child.stdin.write((json.dumps(packet, ensure_ascii=False) + '\n').encode('utf8'))
        self.child.stdin.flush()

    def close(self):
        try:
            if self.turn and self.child.poll() is None:
                self.send({'id': 9999, 'method': 'turn/interrupt',
                           'params': {'threadId': self.thread, 'turnId': self.turn}})
            self.child.stdin.close()
        except (ValueError, OSError):
            pass
        try:
            self.child.wait(2)
        except subprocess.TimeoutExpired:
            self.child.kill()
            self.child.wait()
        self.child.stdout.close()

    def __exit__(self, *args):
        self.close()

    def receive(self):
        while not self.cancel.is_set():
            if time.monotonic() > self.deadline:
                raise TimeoutError('本轮超时，未自动重试')
            try:
                packet = self.events.get(timeout=.25)
            except queue.Empty:
                continue
            if not isinstance(packet, dict):
                raise RuntimeError('Codex CLI 已退出或通信中断，请检查本机配置')
            return packet
        raise RuntimeError(STOP)

    def ask(self, method, params, callback=None):
        self.seq += 1
        self.send({'id': self.seq, 'method': method, 'params': params})
        while True:
            packet = self.receive()
            if packet.get('method'):
                if callback:
                    callback(packet)
                elif packet.get('id') is not None:
                    raise RuntimeError('初始化期间出现额外请求，已停止')
            elif packet.get('id') == self.seq:
                if packet.get('error'):
                    raise RuntimeError(clean_error(packet['error'].get('message')))
                return packet['result']

    def skills(self):
        result = self.ask('skills/list', {'cwds': [self.cwd], 'forceReload': True})['data']
        if len(result) != 1 or result[0].get('errors'):
            raise RuntimeError('无法核对 CLI 技能列表')
        return sorted({v['name'] for v in result[0]['skills'] if v['enabled']})

    def start(self, role, model=None, *, text_only=False):
        if self.skills():
            raise RuntimeError('发现未隔离的外部技能，请重新检测 CLI')
        params = dict(cwd=self.cwd, runtimeWorkspaceRoots=[self.cwd], ephemeral=True,
                      approvalPolicy='never', sandbox='read-only', selectedCapabilityRoots=[],
                      environments=[], baseInstructions=role, allowProviderModelFallback=False,
                      developerInstructions='禁止使用任何工具，仅返回约定的 JSON。' if text_only else '只使用本次提供的三个业务工具。',
                      dynamicTools=[] if text_only else TOOLS)
        if model:
            params['model'] = model
        result = self.ask('thread/start', params)
        self.thread = result['thread']['id']
        policy = result['sandbox']
        roots = result.get('runtimeWorkspaceRoots') or []
        if (policy.get('type') != 'readOnly' or policy.get('networkAccess') or
                result.get('approvalPolicy') != 'never' or result.get('instructionSources')
                or any(Path(p).resolve() != Path(self.cwd) for p in [result['cwd'], *roots])):
            raise RuntimeError('CLI 未能确认只读工作空间和指令来源')
        mcp = self.ask('mcpServerStatus/list', {'threadId': self.thread, 'detail': 'toolsAndAuthOnly'})
        if mcp.get('nextCursor') or any(x.get('tools') or x.get('resources') or x.get('resourceTemplates')
                                        or x.get('runtimeStatus') not in (None, 'disabled')
                                        for x in mcp['data']):
            raise RuntimeError('CLI 检测到其他 MCP 工具，已停止')
        return dict(provider=result['modelProvider'], model=result['model'],
                    effort=result.get('reasoningEffort') or '默认')

    def run(self, tools, event, *, prompt=None):
        calls = {}
        finished = False
        answer = []

        def handle(packet):
            nonlocal finished
            method, p = packet.get('method'), packet.get('params') or {}
            if p.get('threadId') and p['threadId'] != self.thread:
                raise RuntimeError('会话标识不一致')
            if packet.get('id') is not None:
                if (tools is None or method != 'item/tool/call' or p.get('namespace') or p.get('threadId') != self.thread
                        or (self.turn and p.get('turnId') != self.turn)):
                    raise RuntimeError('拒绝了本轮未授权的工具或权限请求')
                cid = p['callId']
                if cid not in calls:
                    ok, data = tools.invoke(p['tool'], p['arguments'])
                    calls[cid] = dict(success=ok, contentItems=[
                        {'type': 'inputText', 'text': json.dumps(data, ensure_ascii=False)}])
                self.send({'id': packet['id'], 'result': calls[cid]})
            elif method == 'turn/started':
                self.turn = p['turn']['id']
            elif method == 'thread/tokenUsage/updated':
                usage = p['tokenUsage']
                event('usage', '更新累计用量', usage={k: usage['total'].get(k) for k in
                      ('inputTokens', 'cachedInputTokens', 'outputTokens', 'reasoningOutputTokens', 'totalTokens')})
            elif method == 'error':
                raise RuntimeError(clean_error(p.get('error', {}).get('message')))
            elif tools is None and method == 'item/completed' and p['item']['type'] == 'agentMessage':
                answer.append(p['item']['text'])
            elif method in ('item/started', 'item/completed') and p['item']['type'] in (
                    'commandExecution', 'fileChange', 'mcpToolCall', 'collabToolCall',
                    'webSearch', 'imageGeneration', 'imageView'):
                raise RuntimeError('检测到非业务工具，已停止本轮')
            elif method == 'turn/completed':
                self.turn = None
                if p['turn']['status'] != 'completed':
                    raise RuntimeError(clean_error((p['turn'].get('error') or {}).get('message')))
                finished = True

        response = self.ask('turn/start', {'threadId': self.thread, 'environments': [],
                            'input': [{'type': 'text', 'text': tools.prompt if tools else prompt, 'text_elements': []}]}, handle)
        if not finished:
            self.turn = response['turn']['id']
        while not finished:
            handle(self.receive())
        if tools is None:
            if not answer or not answer[-1].strip():
                raise RuntimeError('Codex 没有返回正文')
            if len(answer[-1].encode('utf8')) > 500000:
                raise RuntimeError('输出过长，请缩小单次任务')
            return answer[-1].strip()
        if not tools.accepted:
            raise RuntimeError('模型未通过 submit_titles 提交合格标题，请查看工具记录')


def disabled_skills(names):
    # Older CLIs do not implement skip_host_skill_discovery. No user files are changed.
    if not names:
        return []
    return settings(['skills.config=[' + ','.join(
        '{name=' + json.dumps(name, ensure_ascii=False) + ',enabled=false}' for name in names) + ']'])


def account_summary(account):
    """Only pass a display label to the workbench. Never forward the RPC payload."""
    if not account:
        return None
    if account.get('type') == 'chatgpt':
        email = account.get('email') or ''
        name, _, domain = email.partition('@')
        masked = name[:1] + '***@' + domain[:1] + '***' if name and domain else ''
        return {'type': 'chatgpt', 'label': 'ChatGPT' + (' · ' + masked if masked else '')}
    if account.get('type') == 'apiKey':
        return {'type': 'apiKey', 'label': 'API Key'}
    return {'type': 'other', 'label': 'CLI 凭据'}


def inspect_cli():
    args, version = cli_settings(executable())
    deadline = time.monotonic() + 100
    cancel = threading.Event()
    with tempfile.TemporaryDirectory(prefix='meihao-inspect-') as w:
        root = Path(w)
        (root / '.git').mkdir()
        with Client(args, root, deadline, cancel) as probe:
            disabled = disabled_skills(probe.skills() + [Path(p.skill).parent.name for p in TITLE_PROFILES])
        options, summary = {}, None
        for mode in ['cli', 'openai']:
            try:
                cmd = args + disabled
                if mode == 'openai':
                    cmd += settings(['model_provider="openai"'])
                with Client(cmd, root, deadline, cancel) as cli:
                    model = None
                    auth = cli.ask('account/read', {'refreshToken': False})
                    if auth.get('requiresOpenaiAuth') or mode == 'openai':
                        summary = account_summary(auth.get('account'))
                        if not summary:
                            continue
                    if mode == 'openai':
                        models = cli.ask('model/list', {'limit': 100})['data']
                        model = next((m['id'] for m in models if m.get('isDefault')), None)
                        if not model:
                            continue
                    engine = cli.start('仅核对工作空间，不发起模型推理。', model)
                    if auth.get('requiresOpenaiAuth') or mode == 'openai':
                        engine['authType'] = summary['type']
                    if mode == 'openai' and (engine['provider'] != 'openai' or engine['model'] != model):
                        continue
                    if engine not in options.values():
                        options[mode] = engine
            except RuntimeError:
                if mode == 'cli':
                    raise
        return {'version': version, 'options': options, 'account': summary}, args + disabled


def execute(tools, workspace, engine, command, mode, cancel, event, *, prompt=None):
    cmd = command + (settings(['model_provider="openai"']) if mode == 'openai' else [])
    text_only = tools is None
    with Client(cmd, workspace, time.monotonic() + (240 if text_only else 600), cancel) as cli:
        auth = cli.ask('account/read', {'refreshToken': False})
        needs_account = mode == 'openai' or auth.get('requiresOpenaiAuth')
        if needs_account and not auth.get('account'):
            raise RuntimeError('请在左下角「本机 CLI 认证」登录后重新检测')
        role = '这是纯文本撰稿任务。禁止使用工具、命令、外部服务或文件。仅返回约定的 JSON。' if text_only else tools.role
        actual = cli.start(role, engine['model'], text_only=text_only)
        if needs_account:
            actual['authType'] = account_summary(auth['account'])['type']
        if actual != engine:
            raise RuntimeError('模型或连接已变化，未发起推理。请重新检测')
        event('thread', '独立只读会话已建立', threadId=cli.thread, **actual)
        return cli.run(tools, event, prompt=prompt)
