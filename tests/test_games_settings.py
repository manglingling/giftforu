from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from gifts_server import Bazaar, Invalid


class GamesSettingsTest(unittest.TestCase):
    def test_switch_defaults_off_and_is_isolated_from_other_workspaces(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work:
            path = Path(work) / 'first.sqlite3'
            first = Bazaar(path, web)
            second = Bazaar(Path(work) / 'second.sqlite3', web)
            with first.transaction() as c:
                c.execute('DROP TABLE workspace_settings')
            first = Bazaar(path, web)
            with first.transaction() as c:
                before = first.board(c)
                self.assertFalse(before['games_enabled'])
                first.admin(c, 'games', {'games_enabled': 1})
                after = first.board(c)
                self.assertTrue(after['games_enabled'])
                self.assertEqual(after['revision'], before['revision'])
                self.assertEqual(after['serial'], before['serial'] + 1)
                self.assertEqual(after['markets'], before['markets'])
                first.admin(c, 'games', {'games_enabled': 1})
                self.assertEqual(first.board(c)['serial'], after['serial'])
                with self.assertRaises(Invalid):
                    first.admin(c, 'games', {'games_enabled': 2})
            first = Bazaar(path, web)
            with closing(first.connect()) as c, closing(second.connect()) as other:
                self.assertTrue(first.public(c)['board']['games_enabled'])
                self.assertFalse(second.public(other)['board']['games_enabled'])
            with first.transaction() as c:
                first.admin(c, 'games', {'games_enabled': 0})
                self.assertFalse(first.board(c)['games_enabled'])
