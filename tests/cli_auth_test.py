"""Offline tests. No browser, actual sign-in or model calls."""
from contextlib import nullcontext
from http.client import HTTPConnection
import json
import threading
import unittest
from unittest.mock import Mock, patch

import local_studio as app
from tools import cli_auth as auth
from tools import a01_codex as codex


class CliAuthTest(unittest.TestCase):
    def setUp(self):
        self.service = app.Service(threading.Lock())
        self.flow = auth.CliAuth(self.service)
        self.cli = Mock()
        self.session = nullcontext((self.cli, 'fixture'))
        for target, value in [('tools.a01_codex.executable', 'fixture'),
                              ('tools.cli_auth.openai_client', self.session)]:
            stub = patch(target, return_value=value)
            stub.start()
            self.addCleanup(stub.stop)

    def test_allowlist_status_and_cached_models(self):
        self.cli.ask.return_value = {'account': {'type':'chatgpt', 'email':'alice@example.org',
                                                 'tokens':'sensitive'}, 'private':'sensitive'}
        status = self.flow.dispatch('/cli/status')
        self.cli.ask.assert_called_once_with('account/read', {'refreshToken':False})
        self.assertEqual(status, {'state':'idle', 'version':'fixture',
                                  'account':{'type':'chatgpt', 'label':'ChatGPT · a***@e***'}})
        self.service.inspected = ({**status, 'options':{'cli':{}}}, ['private-arguments'])
        self.assertEqual(self.flow.dispatch('/cli/status'), {**status, 'options':{'cli':{}}})
        self.cli.ask.return_value = {'account':{'type':'apiKey','apiKey':'sensitive'}}
        status = self.flow.dispatch('/cli/status')
        self.assertEqual(status['account'], {'type':'apiKey','label':'API Key'})
        self.assertNotIn('options',status)
        self.cli.ask.return_value = {'account':None}
        self.assertIsNone(self.flow.dispatch('/cli/status')['account'])
        with patch.object(codex,'executable',side_effect=RuntimeError):
            self.assertEqual(self.flow.dispatch('/cli/status'),{'state':'missing'})

    @patch('tools.cli_auth.webbrowser.open', return_value=True)
    def test_login_uses_official_browser_and_matching_completion(self, browser):
        result = {'type':'chatgpt','authUrl':'https://auth.openai.com/oauth/authorize?state=test','loginId':'one'}
        self.cli.ask.return_value = result
        self.cli.receive.side_effect = [
            {'method':'account/login/completed','params':{'loginId':'other','success':False}},
            {'method':'account/login/completed','params':{'loginId':'one','success':True}}]
        self.assertTrue(auth.browser_login(threading.Event()))
        self.cli.ask.assert_called_once_with('account/login/start',{'type':'chatgpt'})
        browser.assert_called_once_with(result['authUrl'])
        self.cli.ask.return_value = {**result,'authUrl':'https://auth.openai.com.invalid/'}
        with self.assertRaises(RuntimeError):
            auth.browser_login(threading.Event())
        self.assertEqual(browser.call_count, 1)
        self.assertEqual(self.cli.send.call_args.args[0]['method'],'account/login/cancel')

    def test_single_login_cancel_and_exclusive_runs(self):
        with self.service.lock, self.assertRaises(BlockingIOError):
            self.flow.dispatch('/cli/login')
        self.service.inspected = ('old',[])
        with patch.object(auth, 'browser_login',side_effect=lambda cancel:cancel.wait(3)) as login:
            for path in ('/cli/login','/cli/status','/cli/login'):
                self.assertEqual(self.flow.dispatch(path), {'state':'pending'})
            self.assertIsNone(self.service.inspected)
            with self.assertRaises(ValueError):
                self.service.dispatch('/a01/check',{})
            self.assertEqual(self.flow.dispatch('/cli/cancel'),{'state':'cancelling'})
            self.assertTrue(self.service.lock.acquire(timeout=2))
            self.service.lock.release()
            login.assert_called_once()
            self.assertEqual(self.flow.state,'idle')

    def test_timeout_and_private_error(self):
        for exc, state in [(TimeoutError(),'timeout'),(RuntimeError('private-login-data'),'failed')]:
            with patch.object(auth, 'browser_login',side_effect=exc):
                self.flow.dispatch('/cli/login')
                self.assertTrue(self.service.lock.acquire(timeout=2))
                self.service.lock.release()
                self.cli.ask.return_value = {'account':None}
                self.assertEqual(self.flow.dispatch('/cli/status'), {'state':state,'version':'fixture','account':None})

    def test_http_origin_token_and_body(self):
        with app.StudioServer(('127.0.0.1',0),app.Handler) as server:
            host = '127.0.0.1:'+str(server.server_port)
            headers = {'Origin':'http://'+host, 'Content-Type':'application/json','X-Meihao-Run':app.TOKEN}
            def post(path, body, changes):
                conn = HTTPConnection(host,timeout=3)
                try:
                    conn.request('POST',path,body=json.dumps(body),headers={**headers,**changes})
                    response = conn.getresponse()
                    response.read()
                    return response.status
                finally:
                    conn.close()
            with patch.multiple(app,HOST=host,ORIGIN='http://'+host,AUTH=self.flow), \
                    patch.object(self.flow,'dispatch',return_value={'state':'idle'}) as dispatch:
                threading.Thread(target=server.serve_forever,daemon=True).start()
                try:
                    self.assertEqual(post('/cli/login',{}, {'Origin':'https://example.org'}),403)
                    self.assertEqual(post('/cli/login',{}, {'X-Meihao-Run':'invalid'}),403)
                    self.assertEqual(post('/cli/login',{'apiKey':'dummy'},{}),400)
                    self.assertEqual(post('/cli/status',{},{}),200)
                    dispatch.assert_called_once_with('/cli/status')
                finally:
                    server.shutdown()


if __name__ == '__main__':
    unittest.main()
