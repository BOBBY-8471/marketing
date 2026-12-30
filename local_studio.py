"""Optional, single-user, loopback-only Codex adapter. No external dependencies."""
import json
import secrets
import subprocess
import tempfile
import threading
import webbrowser
import sys
import socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlsplit
from tools.a01_service import Service
from tools.a01_codex import HIDDEN, clean_error, executable
from tools.cli_auth import CliAuth

ROOT = Path(__file__).resolve().parent / 'dist'
HOST = '127.0.0.1:8450'
ORIGIN = 'http://' + HOST
TOKEN = secrets.token_hex(32)
VERSION = 'meihao-cli-auth-v1'
LOCK = threading.Lock()
A01 = Service(LOCK)
AUTH = CliAuth(A01)
CLI_ROUTES = {'/cli/status', '/cli/login', '/cli/cancel'}
A01_ROUTES = {'/a01/check', '/a01/start', '/a01/status', '/a01/cancel'}
FILES = {('/'+p.name):p for p in ROOT.iterdir() if p.suffix in {'.html','.js','.css'}}
REVIEW = ROOT.parent / 'workspace' / 'agents' / 'A01' / '待确认.html'
if REVIEW.is_file():
    FILES['/a01-review.html'] = REVIEW
CONTENT_TYPES = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript'}


def generate(prompt):
    try:
        exe = executable()
    except RuntimeError as exc:
        raise ValueError('未找到 Codex CLI，请在本机安装后到左下角「本机 CLI 认证」登录。') from exc
    with tempfile.TemporaryDirectory(prefix='meihao-') as folder:
        output = Path(folder) / 'result.txt'
        command = [exe, 'exec', '--ephemeral', '--skip-git-repo-check',
                   '--sandbox', 'read-only', '--ignore-user-config',
                   '-c', 'features.shell_tool=false', '-c', 'web_search="disabled"',
                   '--output-last-message', str(output), '-']
        request = '这是纯文本撰稿任务。禁止使用工具、命令、外部服务或文件。仅返回约定的 JSON。\n'+prompt
        # All user-provided text goes through stdin, never command arguments.
        result = subprocess.run(command,cwd=folder,input=request.encode('utf-8'),
                                stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                                timeout=240,check=False,shell=False,creationflags=HIDDEN)
        if result.returncode or not output.exists():
            raise ValueError('Codex 未返回结果。请检查本机登录、额度及 CLI 是否支持 --ignore-user-config。可改用手动回填。')
        if output.stat().st_size>500000:
            raise ValueError('输出过长，请缩小单次任务。')
        return output.read_text(encoding='utf-8').strip()


class Handler(BaseHTTPRequestHandler):
    def reply(self,status,body,mime='application/json'):
        if not isinstance(body,bytes):
            body=json.dumps(body,ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host')!=HOST:
            return self.reply(403,{'error':'仅限本地'})
        route=urlsplit(self.path).path
        if route=='/studio-version':
            return self.reply(200,{'version':VERSION})
        path=FILES.get('/index.html' if route=='/' else route)
        if not path:
            return self.reply(404,{})
        content=path.read_bytes()
        if path.name=='index.html':
            tag=f'<meta name="meihao-run" content="{TOKEN}"><meta name="meihao-cli-auth" content="1">'
            content=content.replace(b'</head>',tag.encode()+b'</head>')
        self.reply(200,content,CONTENT_TYPES[path.suffix])

    def do_POST(self):
        if (self.path not in A01_ROUTES | CLI_ROUTES | {'/generate'} or self.headers.get('Host')!=HOST
                or self.headers.get('Origin')!=ORIGIN
                or self.headers.get('Content-Type')!='application/json'
                or not secrets.compare_digest(self.headers.get('X-Meihao-Run','').encode(),TOKEN.encode())):
            return self.reply(403,{'error':'请从本机工作台刷新后再试'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=(16000000 if self.path=='/a01/start' else 180000):
                return self.reply(413,{'error':'请减少上下文长度'})
            body=json.loads(self.rfile.read(n))
            if not isinstance(body,dict):
                raise ValueError('参数格式错误')
            if self.path=='/generate' and (not isinstance(body.get('prompt'),str) or not body['prompt'].strip()):
                return self.reply(400,{'error':'提示词为空'})
        except (ValueError,UnicodeError):
            return self.reply(400,{'error':'请求格式有误'})
        if self.path in CLI_ROUTES:
            if body:
                return self.reply(400,{'error':'认证接口不接收参数或凭据'})
            try:
                response=AUTH.dispatch(self.path)
            except BlockingIOError:
                return self.reply(409,{'error':'正在运行任务或检测连接，请稍后再登录'})
            except Exception:
                return self.reply(500,{'error':'无法读取 Codex CLI 登录状态，请检查本机安装及配置'})
            return self.reply(200,response)
        if self.path in A01_ROUTES:
            try:
                response=A01.dispatch(self.path,body)
            except (ValueError,RuntimeError,TimeoutError) as exc:
                return self.reply(422,{'error':clean_error(exc)})
            except (OSError,KeyError,TypeError,subprocess.SubprocessError):
                return self.reply(500,{'error':'本机 CLI 通信或运行记录读写失败，请检查安装和目录权限'})
            return self.reply(200,response)
        if not LOCK.acquire(blocking=False):
            return self.reply(409,{'error':'已有任务执行中，请稍后重试'})
        try:
            result=generate(body['prompt'])
        except subprocess.TimeoutExpired:
            return self.reply(504,{'error':'本机会话超过 4 分钟，未自动重试'})
        except (OSError,UnicodeError):
            return self.reply(500,{'error':'本机无法启动 CLI 或读取结果'})
        except ValueError as exc:
            return self.reply(422,{'error':str(exc)})
        finally:
            LOCK.release()
        self.reply(200,{'output':result})


class StudioServer(ThreadingHTTPServer):
    # HTTPServer enables SO_REUSEADDR by default. Windows then permits two
    # workers to bind the same port, each with its own session token.
    allow_reuse_address = False
    allow_reuse_port = False

    def server_bind(self):
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()


def main():
    link=ORIGIN+'/#/admin/agents'
    try:
        server=StudioServer(('127.0.0.1',8450),Handler)
    except OSError:
        check=HTTPConnection('127.0.0.1',8450,timeout=2)
        try:
            check.request('GET','/studio-version')
            if json.loads(check.getresponse().read(250)).get('version')!=VERSION:
                raise ValueError
        except Exception:
            raise SystemExit('请先关闭旧版本机工作台的服务窗口，再重新双击启动。若仍报错，请检查 8450 端口。')
        finally:
            check.close()
        if '--no-browser' not in sys.argv:
            webbrowser.open(link)
        return
    with server:
        print(link,flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open(link)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__=='__main__':
    main()
