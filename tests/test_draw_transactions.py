from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from gifts_server import Bazaar, Invalid


class DrawTransactionsTest(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        web = Path(__file__).resolve().parents[1] / 'dist'
        self.app = Bazaar(Path(work.name) / 'test.sqlite3', web)
        self.market = 'astral'
        with self.app.transaction() as c:
            self.app.set_account(c, {'username': 'test-player', 'password': 'temporary-password'})
            self.player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
            self.app.admin(c, 'pity', {'market': self.market, 'grade': 'S', 'limit': 20, 'price': 200})

    def snapshot(self):
        with self.app.transaction() as c:
            return self.app.state(c, self.player)

    def draw(self, count, cost):
        with self.app.transaction() as c:
            return self.app.draw(c, self.player, {'market': self.market, 'count': count, 'cost': cost,
                                                 'record_movement': True})

    def test_stale_price_for_one_or_ten_rolls_does_not_change_state(self):
        before = self.snapshot()
        for count in (1, 10):
            with self.subTest(count=count):
                with self.assertRaises(Invalid) as raised:
                    self.draw(count, 160 * count)
                self.assertEqual(raised.exception.code, 'errDrawPriceChanged')
                self.assertEqual(self.snapshot(), before)

    def test_partially_available_ten_roll_batch_rolls_back(self):
        with self.app.transaction() as c:
            c.execute('UPDATE gifts SET stock=0 WHERE market=?', (self.market,))
            c.execute("UPDATE gifts SET stock=1 WHERE id='astral-dust'")
        before = self.snapshot()
        with self.assertRaises(Invalid) as raised:
            self.draw(10, 2000)
        self.assertEqual(raised.exception.code, 'errNoDraw')
        self.assertEqual(self.snapshot(), before)

    def test_ten_rolls_count_individually_and_resume_from_published_step(self):
        with self.app.transaction() as c:
            self.app.admin(c, 'odds', {'market': self.market, 'C': 10000, 'B': 0, 'A': 0, 'S': 0})
        result = self.draw(10, 2000)
        state = self.snapshot()
        self.assertEqual(len(result['plans']), 10)
        self.assertEqual(state['progress'][self.market]['pity'], 10)
        motion = state['motions'][self.market]
        with self.app.transaction() as c:
            board = self.app.board_step(c, self.player, {'market': self.market, 'run': result['run'], 'step': 1})
        self.assertEqual(board['markets'][self.market]['position'], motion['route'][0])
        resumed = self.snapshot()['motions'][self.market]
        self.assertEqual(resumed['step'], 1)
        self.assertEqual(resumed['route'], motion['route'])
