"""Browser sign-in delegated to the native Codex CLI. No credential file access."""
from contextlib import contextmanager
from pathlib import Path
import tempfile
import threading
import time
from urllib.parse import urlsplit
import webbrowser

from . import a01_codex as codex


@contextmanager
def openai_client(exe, cancel):
    args, version = codex.cli_settings(exe)
    # The user's default provider may use its own credentials. Never change it.
    args += codex.settings(['model_provider="openai"'])
    with tempfile.TemporaryDirectory(prefix='meihao-auth-') as root:
        with codex.Client(args, Path(root), time.monotonic() + 15, cancel) as client:
            yield client, version


def browser_login(cancel):
    with openai_client(codex.executable(), cancel) as (client, _):
        result = client.ask('account/login/start', {'type': 'chatgpt'})
        login_id = result['loginId']
        try:
            url = result['authUrl']
            target = urlsplit(url)
            if (cancel.is_set() or result['type'] != 'chatgpt' or target.scheme != 'https'
                    or target.netloc != 'auth.openai.com' or not webbrowser.open(url)):
                raise RuntimeError('无法打开登录页')
            client.deadline = time.monotonic() + 300
            while True:
                event = client.receive()
                params = event.get('params') or {}
                if event.get('method') == 'account/login/completed' and params.get('loginId') == login_id:
                    return bool(params.get('success'))
        except Exception:
            try:
                client.send({'id': 9998, 'method': 'account/login/cancel', 'params': {'loginId': login_id}})
            except OSError:
                pass
            raise


class CliAuth:
    def __init__(self, service):
        self.service = service
        self.cancel = None
        self.state = 'idle'

    def dispatch(self, path):
        # Serialize credential changes with detection, batches and single runs.
        with self.service.guard:
            if path == '/cli/cancel' and self.cancel:
                self.cancel.set()
                self.state = 'cancelling'
            if self.cancel:
                return {'state': self.state}
            if path == '/cli/login':
                if not self.service.lock.acquire(blocking=False):
                    raise BlockingIOError('正在运行任务或检测连接，请稍后再登录')
                self.service.inspected = None
                self.cancel = threading.Event()
                self.state = 'pending'
                try:
                    threading.Thread(target=self._login, daemon=True).start()
                except BaseException:
                    self.cancel = None
                    self.state = 'failed'
                    self.service.lock.release()
                    raise
                return {'state': self.state}

        try:
            exe = codex.executable()
        except RuntimeError:
            return {'state': 'missing'}
        with openai_client(exe, threading.Event()) as (client, version):
            auth = client.ask('account/read', {'refreshToken': False})
            account = codex.account_summary(auth.get('account'))
        with self.service.guard:
            if self.cancel:
                return {'state': self.state}
            reply = {'state': self.state, 'account': account, 'version': version}
            self.state = 'idle'
            cached = self.service.inspected
            if cached and cached[0].get('account') == account and cached[0]['version'] == version:
                reply['options'] = cached[0]['options']
            return reply

    def _login(self):
        state = 'failed'
        try:
            if browser_login(self.cancel):
                state = 'idle'
        except TimeoutError:
            state = 'timeout'
        except Exception:
            # Login errors can include the OAuth URL. Expose only fixed states.
            pass
        finally:
            with self.service.guard:
                self.state = 'idle' if self.cancel.is_set() else state
                self.cancel = None
                self.service.lock.release()
