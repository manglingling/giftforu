from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from gifts_server import Bazaar, Invalid


class PrizeRequestsTest(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.web = Path(__file__).resolve().parents[1] / 'dist'
        self.app, self.player = self.workspace('first')

    def workspace(self, name):
        app = Bazaar(self.root / (name + '.sqlite3'), self.web)
        with app.transaction() as c:
            app.set_account(c, {'username': 'test-player', 'password': 'temporary-password'})
            player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
        return app, player

    def test_reviews_are_visible_to_player_without_game_changes(self):
        with self.app.transaction() as c:
            before = self.app.state(c, self.player)
            for status in ('approved', 'rejected'):
                proposal = self.app.submit_prize_request(c, self.player, {'market': 'candy', 'name': status})
                current = self.app.prize_requests(c, self.player)[0]
                self.assertEqual(current['status'], 'pending')
                self.app.review_prize_request(c, {'id': proposal['id'], 'status': status, 'reply': 'Test reply'})
                reviewed = self.app.prize_requests(c, self.player)[0]
                self.assertEqual((reviewed['status'], reviewed['reply']), (status, 'Test reply'))
                with self.assertRaises(Invalid) as duplicate:
                    self.app.review_prize_request(c, {'id': proposal['id'], 'status': 'approved'})
                self.assertEqual(duplicate.exception.status, 409)
            self.assertEqual(self.app.state(c, self.player), before)
            self.assertNotIn('prize_requests', self.app.public(c))

    def test_workspace_isolation_and_reset(self):
        other, other_player = self.workspace('second')
        with self.app.transaction() as c:
            proposal = self.app.submit_prize_request(c, self.player, {'market': 'astral', 'name': 'Example'})
        with other.transaction() as c:
            self.assertEqual(other.prize_requests(c, other_player), [])
            with self.assertRaises(Invalid) as isolated:
                other.review_prize_request(c, {'id': proposal['id'], 'status': 'approved'})
            self.assertEqual(isolated.exception.status, 409)
        with self.app.transaction() as c:
            self.assertEqual(self.app.prize_requests(c, self.player)[0]['status'], 'pending')
            self.app.reset_player(c, {'confirm': '重置', 'mode': 'keep'})
            self.assertEqual(self.app.prize_requests(c, self.player), [])
