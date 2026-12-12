from http.client import HTTPConnection
from http.cookies import SimpleCookie
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

from gifts_server import Handler, WorkspaceDirectory


class PlayerSessionTest(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        web = Path(__file__).resolve().parents[1] / 'dist'
        directory = WorkspaceDirectory(Path(work.name) / 'test.sqlite3', web)
        with directory.transaction() as c:
            for key in ('a', 'b'):
                directory.create_workspace(c, {'label': key, 'links': [key, key + '-alias'],
                    'admin_username': 'admin', 'admin_password': 'test-admin-' + key,
                    'hero_username': 'hero', 'hero_password': 'test-player-' + key})
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        server.directory, server.serve_web, server.web = directory, False, str(web)
        self.port = server.server_port
        thread = Thread(target=server.serve_forever, kwargs={'poll_interval': .05}, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join, 3)
        self.addCleanup(server.shutdown)

    def request(self, route, workspace='a', data=None, cookie='', headers=None):
        connection = HTTPConnection('127.0.0.1', self.port, timeout=5)
        try:
            body = json.dumps(data) if data is not None else None
            fields = {'Content-Type': 'application/json', 'Cookie': cookie, **(headers or {})}
            connection.request('POST' if body is not None else 'GET', f'/api/{route}?js={workspace}', body, fields)
            response = connection.getresponse()
            return response.status, json.load(response), response.getheader('Set-Cookie')
        finally:
            connection.close()

    def login(self, workspace):
        status, result, header = self.request('login', workspace, {'username': 'hero', 'password': 'test-player-' + workspace})
        self.assertEqual(status, 200)
        parsed = SimpleCookie(header)
        cookie, = parsed.values()
        self.assertTrue(cookie['httponly'] and cookie['secure'])
        self.assertEqual((cookie['samesite'], cookie['path']), ('Strict', '/api'))
        return result['token'], cookie.OutputString().split(';', 1)[0]

    def test_restore_logout_and_alias_isolation(self):
        first, cookie_a = self.login('a')
        _, cookie_b = self.login('b')
        self.assertNotEqual(cookie_a.split('=', 1)[0], cookie_b.split('=', 1)[0])
        status, profile, _ = self.request('player-session', 'a-alias', cookie=cookie_a)
        self.assertEqual(status, 200)
        self.assertTrue(profile['state']['wallet'])
        self.assertEqual(self.request('player-session', 'b', cookie=cookie_a)[1], {'state': None})
        self.assertEqual(self.request('state', 'a', headers={'Authorization': 'Bearer ' + first})[0], 200)
        self.assertEqual(self.request('logout', data={}, cookie=cookie_a, headers={'Sec-Fetch-Site': 'cross-site'})[0], 403)
        status, _, expired = self.request('logout', data={}, cookie=cookie_a+'; '+cookie_b)
        self.assertEqual(status, 200)
        self.assertIn('Max-Age=0', expired)
        self.assertEqual(self.request('player-session', cookie=cookie_a)[1], {'state': None})
        self.assertEqual(self.request('state', headers={'Authorization': 'Bearer ' + first})[0], 401)
        self.assertTrue(self.request('player-session', 'b', cookie=cookie_b)[1]['state'])
