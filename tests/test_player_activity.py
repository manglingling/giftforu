from datetime import datetime
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from gifts_server import BEIJING_TIME, Bazaar, Invalid, digest


WEB = Path(__file__).resolve().parents[1] / 'dist'


class PlayerActivityTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / 'test.sqlite3'
        self.app = Bazaar(self.path, WEB)
        with self.app.transaction() as c:
            self.app.set_account(c, {'username': 'hero', 'password': 'player-password'})
            self.app.set_admin(c, {'username': 'admin', 'password': 'admin-password'})
            self.player = c.execute('SELECT player FROM main_account').fetchone()[0]

    def test_game_activity_counts_each_round_once_on_its_start_day(self):
        before = datetime(2026, 12, 3, 23, 59, tzinfo=BEIJING_TIME)
        after = datetime(2026, 12, 4, 0, 1, tzinfo=BEIJING_TIME)
        app = self.app
        with patch('gifts_server.datetime', wraps=datetime) as clock, app.transaction() as c:
            clock.now.side_effect = lambda zone: before.astimezone(zone)
            app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'echo', 'maze_reward': 19})
            first = app.start_market_game(c, self.player, 'echo', {}, app.game_settings(c, 'echo'))
            self.assertEqual(app.start_market_game(c, self.player, 'echo', {}, app.game_settings(c, 'echo')), first)
            admin, _ = app.authenticate(c, {'username': 'admin', 'password': 'admin-password'},
                                        'admin', 'admin_account', 'admin_sessions')
            app.start_market_game(c, digest(admin), 'echo', {}, preview=True)
            original_wallet = app.state(c, self.player)['wallet']['stars']
            clock.now.side_effect = lambda zone: after.astimezone(zone)
            answer = {'id': first['id'], 'solution': [stage['notes'] for stage in first['layout']['stages']]}
            for _ in range(2):
                self.assertEqual(app.finish_market_game(c, self.player, 'echo', answer)['stars'], original_wallet + 19)
            fresh = app.start_market_game(c, self.player, 'echo', {'replace': first['id']}, app.game_settings(c, 'echo'))
            self.assertEqual(app.end_market_game(c, {'game': 'echo', 'id': fresh['id']})['refunded_day'], '2026-12-04')
            with self.assertRaises(Invalid):
                app.end_market_game(c, {'game': 'echo', 'id': fresh['id']})

            data = {'from_date': '2026-12-03', 'to_date': '2026-12-04', 'game': 'echo'}
            result = app.admin_player_activity(c, data)
            self.assertEqual(result['games'], [
                {'game': 'echo', 'started': 2, 'finished': 1, 'ended': 1, 'counted': 1, 'stars': 19}])
            self.assertEqual([(row['day'], row['started'], row['finished'], row['counted']) for row in result['days']],
                             [('2026-12-04', 1, 0, 0), ('2026-12-03', 1, 1, 1)])
            self.assertEqual([row['kind'] for row in result['events']], ['game_end','game_start','game_finish','game_start'])
            same_day = app.admin_player_activity(c, {**data, 'from_date': '2026-12-04', 'kind': 'game_finish'})
            self.assertEqual(same_day['games'][0]['finished'], 0)
            self.assertEqual(same_day['events'][0]['started_day'], '2026-12-03')
            self.assertEqual(same_day['events'][0]['created'], '2026-12-03 16:01:00')
            self.assertEqual(next(rule for rule in app.admin(c, 'list', {})['game_rules'] if rule['game'] == 'echo')['started_today'], 1)
            app.reset_player(c, {'confirm': '重置', 'mode': 'keep'})
            self.assertEqual(app.admin_player_activity(c, data)['count'], 0)
            self.assertFalse(app.admin_player_activity(c, data)['days'])

    def test_batch_recycling_and_shipping_log_quantities_without_delivery_details(self):
        app = self.app
        with app.transaction() as c:
            rolls = app.draw(c, self.player, {'market': 'astral', 'count': 10})['plans']
            ids = [plan['roll']['id'] for plan in rolls]
            app.batch_items(c, self.player, {'action': 'recycle', 'ids': ids[:2]})
            address = {'recipient': 'private recipient', 'phone': '000000000', 'address': 'private address'}
            app.change_item(c, self.player, 'ship', {'item': ids[2], **address})
            app.change_item(c, self.player, 'cancel', {'item': ids[2]})
            app.submit_prize_request(c, self.player, {'market': 'astral', 'name': '想要糖果'})
            events = app.admin_player_activity(c, {})['events']
            by_kind = {row['kind']: row for row in events}
            self.assertEqual(by_kind['draw']['quantity'], 10)
            self.assertEqual(len(by_kind['draw']['gifts']), 10)
            self.assertEqual(by_kind['draw']['stars'], -1600)
            self.assertEqual(by_kind['recycle']['quantity'], 2)
            self.assertEqual(by_kind['recycle']['stars'], 200)
            self.assertEqual(by_kind['recycle']['gold'], 120)
            self.assertNotIn('private', json.dumps(events))
            self.assertEqual(app.admin_player_activity(c, {'query': '糖果', 'market': 'astral'})['count'], 1)
        with self.assertRaises(Invalid), app.transaction() as c:
            app.batch_items(c, self.player, {'action': 'recycle', 'ids': [ids[3], 'missing']})
        with app.transaction() as c:
            self.assertEqual(app.admin_player_activity(c, {'kind': 'recycle'})['count'], 1)
            self.assertEqual(c.execute('SELECT status FROM items WHERE id=?', (ids[3],)).fetchone()[0], 'held')

    def test_existing_records_migrate_once_with_existing_game_counts(self):
        app = self.app
        with app.transaction() as c:
            app.draw(c, self.player, {'market': 'astral', 'count': 1})
            c.execute("UPDATE items SET created='2026-12-02 17:10:00' WHERE player=?", (self.player,))
            c.execute("INSERT INTO game_daily_usage VALUES (?,'2026-12-03','maze',2)", (self.player,))
            c.execute("INSERT INTO maze_daily_usage VALUES (?,'2026-12-03',3)", (self.player,))
            c.execute('DELETE FROM player_activity')
            c.execute('UPDATE workspace_settings SET activity_since=NULL')
        for _ in range(2):
            app = Bazaar(self.path, WEB)
            with app.transaction() as c:
                result = app.admin_player_activity(c, {'from_date': '2026-12-03', 'to_date': '2026-12-03'})
                observed = {row['game']: row['started'] for row in result['games']}
                self.assertEqual((observed['maze'], observed['legacy']), (2, 1))
                self.assertEqual(result['count'], 1)
                self.assertEqual(result['events'][0]['kind'], 'draw')
                self.assertIsNone(result['events'][0]['stars'])
        other = Bazaar(self.path.with_name('separate.sqlite3'), WEB)
        with other.transaction() as c:
            self.assertEqual(other.admin_player_activity(c, {})['count'], 0)
