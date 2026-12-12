from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from gifts_server import Bazaar, Invalid


class AdminItemHistoryTest(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        web = Path(__file__).resolve().parents[1] / 'dist'
        self.app = Bazaar(Path(work.name) / 'test.sqlite3', web)
        with self.app.transaction() as c:
            self.app.set_account(c, {'username': 'main', 'password': 'test-password'})
            self.player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]

    def award(self, c, gift, source='draw', player=None):
        prize = c.execute('SELECT * FROM gifts WHERE id=?', (gift,)).fetchone()
        return self.app.award(c, player or self.player, prize, source)['id']

    def test_filters_read_award_snapshots_and_actual_amounts(self):
        with self.app.transaction() as c:
            draw = self.award(c, 'astral-dust')
            exchange = self.award(c, 'astral-dust', 'exchange')
            pending = self.award(c, 'kitchen-croissant')
            self.app.change_item(c, self.player, 'recycle', {'item': draw})
            self.app.change_item(c, self.player, 'ship', {'item': pending, 'recipient': 'Test recipient',
                                                           'phone': '0000', 'address': 'Test address'})
            before = self.app.state(c, self.player)
            c.execute("UPDATE gifts SET name='Updated' WHERE id='astral-dust'")
            result = self.app.admin_item_history(c, {'page': 1, 'market': 'astral', 'source': 'draw',
                                                     'status': 'recycled', 'query': '碎片'})
            self.assertEqual(result['count'], 1)
            item = result['items'][0]
            self.assertEqual((item['id'], item['name']), (draw, '星辉碎片'))
            self.assertEqual((item['recycle_stars'], item['recycle_gold']), (100, 60))
            scoped = self.app.admin_item_history(c, {'page': 1, 'source': 'exchange'})['items']
            self.assertEqual([item['id'] for item in scoped], [exchange])
            self.assertGreater(scoped[0]['exchange_stars'], 0)
            delivery = self.app.admin_item_history(c, {'page': 1, 'status': 'pending'})['items'][0]
            self.assertEqual(delivery['id'], pending)
            self.assertTrue({'phone', 'address', 'recipient'}.isdisjoint(delivery))
            self.assertEqual(self.app.state(c, self.player)['wallet'], before['wallet'])

    def test_pagination_excludes_any_other_player(self):
        with self.app.transaction() as c:
            c.execute("INSERT INTO players VALUES ('former','former-secret','Old account',0,0)")
            self.award(c, 'astral-shard', player='former')
            awarded = [self.award(c, 'astral-dust') for _ in range(25)]
            first = self.app.admin_item_history(c, {'page': 1})
            second = self.app.admin_item_history(c, {'page': 3})
            self.assertEqual((first['count'], first['pages'], len(first['items'])), (25, 2, 24))
            self.assertEqual((second['page'], [item['id'] for item in second['items']]), (2, awarded[:1]))
            with self.assertRaises(Invalid):
                self.app.admin_item_history(c, {'page': 1, 'status': 'unknown'})

    def test_beijing_day_boundary_groups_ten_draws_and_filters_original_award_time(self):
        with self.app.transaction() as c:
            before = self.award(c, 'astral-dust')
            self.app.admin(c, 'odds', {'market': 'astral', 'C': 10000, 'B': 0, 'A': 0, 'S': 0})
            plans = self.app.draw(c, self.player, {'market': 'astral', 'count': 10})['plans']
            self.assertEqual(len(plans), 10)
            exchanged = self.award(c, 'kitchen-cookie', 'exchange')
            c.execute("UPDATE items SET created='2026-12-02 16:00:00'")
            c.execute("UPDATE items SET created='2026-12-02 15:59:59' WHERE id=?", (before,))
            self.app.change_item(c, self.player, 'recycle', {'item': before})
            history = self.app.admin_item_history(c, {'page': 1, 'from_date': '2026-12-03', 'to_date': '2026-12-03',
                                                      'daily_end': '2026-12-03', 'source': 'draw'})
            self.assertEqual(history['count'], 10)
            self.assertNotIn(exchanged, [item['id'] for item in history['items']])
            totals = {row['day']: row['count'] for row in history['daily_draws']}
            self.assertEqual(len(totals), 7)
            self.assertEqual((totals['2026-12-01'], totals['2026-12-02'], totals['2026-12-03']), (0, 1, 10))
            recycled = self.app.admin_item_history(c, {'page': 1, 'to_date': '2026-12-02', 'status': 'recycled'})
            self.assertEqual([item['id'] for item in recycled['items']], [before])
            self.assertNotEqual(recycled['items'][0]['created'], recycled['items'][0]['changed'])
            for filters in ({'from_date': '2026-02-30'}, {'from_date': '2026-12-04', 'to_date': '2026-12-03'}):
                with self.assertRaises(Invalid):
                    self.app.admin_item_history(c, {'page': 1, **filters})

    def test_current_pity_uses_own_progress_and_latest_rules(self):
        with self.app.transaction() as c:
            self.app.admin(c, 'pity', {'market': 'kitchen', 'grade': 'A', 'limit': 19, 'price': 160})
            c.execute('INSERT INTO progress VALUES (?,?,?,?,?)', (self.player, 'kitchen', 30, 0, 12))
            c.execute("INSERT INTO players VALUES ('former','former-secret','Old account',0,0)")
            c.execute("INSERT INTO progress VALUES ('former','kitchen',99,0,18)")
            pity = {row['market']: row for row in self.app.admin_item_history(c, {'page': 1})['pity_progress']}
            self.assertEqual(len(pity), 5)
            self.assertEqual(pity['kitchen'], {'market': 'kitchen', 'grade': 'A', 'goal': 19, 'progress': 12, 'total': 30})
            self.assertEqual((pity['astral']['progress'], pity['astral']['total']), (0, 0))
