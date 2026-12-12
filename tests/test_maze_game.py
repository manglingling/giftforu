from collections import deque
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from gifts_server import BEIJING_TIME, Bazaar, Invalid, digest
from maze_game import (
    DEFAULT_REGION_SIZE, DIRECTIONS, MAX_REGION_SIZE, MIN_CROSSINGS, MIN_REGION_SIZE, MIN_SOLUTION,
    generate_maze, region_of, valid_solution,
)


def shortest_route(challenge):
    start, end, size = (challenge[key] for key in ('start_cell', 'exit_cell', 'size'))
    queue = deque([(start, '')])
    seen = {start}
    while queue:
        cell, route = queue.popleft()
        if cell == end:
            return route
        for key, (dx, dy, flag, _) in DIRECTIONS.items():
            neighbor = cell + dx + dy * size
            if int(challenge['passages'][cell], 16) & flag and neighbor not in seen:
                seen.add(neighbor)
                queue.append((neighbor, route + key))
    raise AssertionError('Unreachable exit')


class MazeGameTest(unittest.TestCase):
    def test_generated_mazes_have_distinct_long_solutions(self):
        boards = set()
        for span in [DEFAULT_REGION_SIZE] * 8 + [MIN_REGION_SIZE, 16, MAX_REGION_SIZE]:
            size, start, end, passages = generate_maze(span)
            self.assertEqual(size, 2 * span)
            self.assertEqual(sum(int(mask, 16).bit_count() for mask in passages), 2 * (size * size - 1))
            challenge = {'size': size, 'start_cell': start, 'exit_cell': end, 'passages': passages}
            solution = shortest_route(challenge)
            self.assertGreaterEqual(len(solution), MIN_SOLUTION * span ** 2 // DEFAULT_REGION_SIZE ** 2)
            self.assertTrue(valid_solution(challenge, solution))
            self.assertFalse(valid_solution(challenge, solution[:-1]))
            cell = start
            zones = [region_of(cell, size)]
            for move in solution:
                dx, dy, _, _ = DIRECTIONS[move]
                cell += dx + size * dy
                zone = region_of(cell, size)
                if zone != zones[-1]:
                    zones.append(zone)
            self.assertEqual(set(zones), {0, 1, 2, 3})
            self.assertGreaterEqual(len(zones)-1, MIN_CROSSINGS)
            self.assertNotIn(passages, boards)
            boards.add(passages)

    def test_payout_is_per_player_once_per_maze_and_uses_the_starting_reward(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work:
            app = Bazaar(Path(work) / 'maze.sqlite3', web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                with self.assertRaises(Invalid):
                    app.start_maze(c, player, {})
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'maze', 'maze_reward': 35})
                challenge = app.start_maze(c, player, {})
                self.assertEqual(app.start_maze(c, player, {})['id'], challenge['id'])
                route = shortest_route(challenge)
                with self.assertRaises(Invalid) as bad_route:
                    app.finish_maze(c, player, {'id': challenge['id'], 'moves': route[:-1]})
                self.assertEqual(bad_route.exception.code, 'errMazePath')
                app.admin(c, 'games', {'games_enabled': 0, 'maze_reward': 70})
                with self.assertRaises(Invalid):
                    app.finish_maze(c, player, {'id': challenge['id'], 'moves': route})
                app.admin(c, 'games', {'games_enabled': 1})
                stars = app.state(c, player)['wallet']['stars']
                self.assertEqual(app.finish_maze(c, player, {'id': challenge['id'], 'moves': route}),
                                 {'reward': 35, 'stars': stars + 35})
                self.assertEqual(app.finish_maze(c, player, {'id': challenge['id'], 'moves': route})['stars'], stars + 35)
                fresh = app.start_maze(c, player, {'replace': challenge['id']})
                self.assertNotEqual(fresh['passages'], challenge['passages'])
                self.assertEqual(fresh['reward'], 70)
                self.assertEqual(app.start_maze(c, player, {'replace': challenge['id']})['id'], fresh['id'])
                app.reset_player(c, {'confirm': '重置', 'mode': 'keep'})
                self.assertIsNone(app.current_maze(c, player))

    def test_daily_limit_counts_new_rounds_and_prevents_abandoning_in_progress(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work, patch('gifts_server.datetime') as clock:
            app = Bazaar(Path(work) / 'maze.sqlite3', web)
            clock.now.return_value = datetime(2026, 12, 3, 23, 59, tzinfo=BEIJING_TIME)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'maze', 'maze_daily_limit': 1})
                first = app.start_maze(c, player, {})
                self.assertEqual(app.start_maze(c, player, {'replace': first['id']})['id'], first['id'])
                self.assertEqual(app.maze_usage(c, player), {'day': '2026-12-03', 'used': 1, 'limit': 1})
                app.finish_maze(c, player, {'id': first['id'], 'moves': shortest_route(first)})
                with self.assertRaises(Invalid) as blocked:
                    app.start_maze(c, player, {'replace': first['id']})
                self.assertEqual(blocked.exception.code, 'errMazeLimit')
                self.assertEqual(app.current_maze(c, player)['id'], first['id'])
                clock.now.return_value = datetime(2026, 12, 4, tzinfo=BEIJING_TIME)
                self.assertEqual(app.maze_usage(c, player)['used'], 0)
                second = app.start_maze(c, player, {'replace': first['id']})
                self.assertNotEqual(second['passages'], first['passages'])
                self.assertEqual(app.start_maze(c, player, {'replace': first['id']})['id'], second['id'])
                self.assertEqual(app.maze_usage(c, player)['used'], 1)

    def test_start_before_midnight_and_finish_after_midnight_charge_the_start_day(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work, patch('gifts_server.datetime') as clock:
            app = Bazaar(Path(work) / 'maze.sqlite3', web)
            before = datetime(2026, 12, 3, 23, 59, 59, tzinfo=BEIJING_TIME)
            after = datetime(2026, 12, 4, 0, 0, 1, tzinfo=BEIJING_TIME)
            clock.now.return_value = before
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'maze', 'maze_daily_limit': 1,
                                       'maze_reward': 42})
            def generate_across_midnight(region_size):
                clock.now.return_value = after
                return generate_maze(region_size)
            with app.transaction() as c, patch('gifts_server.generate_maze', side_effect=generate_across_midnight):
                first = app.start_maze(c, player, {})
                self.assertEqual(first['started_day'], '2026-12-03')
                self.assertEqual(app.maze_usage(c, player), {'day': '2026-12-04', 'used': 0, 'limit': 1})
            # Reopen the workspace database before resuming and claiming across midnight.
            app = Bazaar(app.db, web)
            with app.transaction() as c:
                self.assertEqual(app.start_maze(c, player, {'replace': first['id']}), first)
                claim = {'id': first['id'], 'moves': shortest_route(first)}
                stars = app.state(c, player)['wallet']['stars']
                self.assertEqual(app.finish_maze(c, player, claim), {'reward': 42, 'stars': stars + 42})
                self.assertEqual(app.finish_maze(c, player, claim)['stars'], stars + 42)
                self.assertEqual(app.maze_usage(c, player)['used'], 0)
                second = app.start_maze(c, player, {'replace': first['id']})
                self.assertEqual(second['started_day'], '2026-12-04')
                with self.assertRaises(Invalid) as stale:
                    app.finish_maze(c, player, claim)
                self.assertEqual(stale.exception.code, 'errMazeReplaced')
                daily = dict(c.execute('SELECT day,started FROM maze_daily_usage WHERE player=?', (player,)).fetchall())
                self.assertEqual(daily, {'2026-12-03': 1, '2026-12-04': 1})

    def test_preview_completion_and_reset_only_affect_the_admin_session(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work:
            app = Bazaar(Path(work) / 'maze.sqlite3', web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                app.set_admin(c, {'username': 'admin', 'password': 'test-admin-password'})
                player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                token, _ = app.authenticate(c, {'username': 'admin', 'password': 'test-admin-password'},
                                            'admin', 'admin_account', 'admin_sessions')
                session = digest(token)
                state = app.state(c, player)
                self.assertFalse(app.game_settings(c)['enabled'])
                preview = app.start_maze_preview(c, session, {})
                route = shortest_route(preview)
                self.assertEqual(app.finish_maze_preview(c, session, {'id': preview['id'], 'moves': route}), {'reward': 0})
                self.assertEqual(app.current_maze_preview(c, session)['completed'], 1)
                newer = app.start_maze_preview(c, session, {'replace': preview['id']})
                self.assertNotEqual(newer['passages'], preview['passages'])
                self.assertIsNone(app.current_maze(c, player))
                self.assertEqual(app.maze_usage(c, player)['used'], 0)
                self.assertEqual(app.state(c, player), state)
                c.execute('DELETE FROM admin_sessions WHERE secret=?', (session,))
                self.assertIsNone(app.current_maze_preview(c, session))

    def test_region_setting_only_changes_new_rounds_in_the_same_workspace(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work:
            first = Bazaar(Path(work) / 'first.sqlite3', web)
            other = Bazaar(Path(work) / 'other.sqlite3', web)
            with first.transaction() as c:
                first.set_account(c, {'username': 'hero', 'password': 'test-password'})
                first.set_admin(c, {'username': 'admin', 'password': 'test-admin-password'})
                player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                token, _ = first.authenticate(c, {'username': 'admin', 'password': 'test-admin-password'},
                                              'admin', 'admin_account', 'admin_sessions')
                session = digest(token)
                first.admin(c, 'games', {'games_enabled': 1, 'game_type': 'maze'})
                existing = first.start_maze(c, player, {})
                preview = first.start_maze_preview(c, session, {})
                self.assertEqual(existing['size'], 2 * DEFAULT_REGION_SIZE)
                self.assertEqual(preview['size'], existing['size'])
                for invalid in (MIN_REGION_SIZE - 1, MAX_REGION_SIZE + 1, 12.5, '12', True):
                    with self.assertRaises(Invalid):
                        first.admin(c, 'games', {'games_enabled': 1, 'maze_region_size': invalid})
                self.assertEqual(first.admin(c, 'list', {})['maze_region_size'], DEFAULT_REGION_SIZE)
                first.admin(c, 'games', {'games_enabled': 1, 'maze_region_size': MIN_REGION_SIZE})
                first.admin(c, 'games', {'games_enabled': 1, 'maze_reward': 70})
            first = Bazaar(first.db, web)
            with first.transaction() as c, other.transaction() as untouched:
                self.assertEqual(other.game_settings(untouched)['region_size'], DEFAULT_REGION_SIZE)
                self.assertEqual(first.game_settings(c)['region_size'], MIN_REGION_SIZE)
                self.assertEqual(first.start_maze(c, player, {'replace': existing['id']}), existing)
                self.assertEqual(first.start_maze_preview(c, session, {}), preview)
                test_round = first.start_maze_preview(c, session, {'replace': preview['id']})
                self.assertEqual(test_round['size'], 2 * MIN_REGION_SIZE)
                first.finish_maze(c, player, {'id': existing['id'], 'moves': shortest_route(existing)})
                new_round = first.start_maze(c, player, {'replace': existing['id']})
                self.assertEqual(new_round['size'], test_round['size'])
                self.assertLess(len(shortest_route(new_round)), MIN_SOLUTION)
                self.assertEqual(len(new_round['passages']), new_round['size'] ** 2)
                self.assertEqual(first.maze_usage(c, player)['used'], 2)

    def test_admin_ends_only_the_requested_active_round_and_refunds_once(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work:
            app = Bazaar(Path(work) / 'maze.sqlite3', web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                app.set_admin(c, {'username': 'admin', 'password': 'test-admin-password'})
                player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'maze', 'maze_daily_limit': 1,
                                       'maze_region_size': MIN_REGION_SIZE})
                first = app.start_maze(c, player, {})
                self.assertEqual(app.admin(c, 'list', {})['maze_active']['id'], first['id'])
                stars = app.state(c, player)['wallet']['stars']
                result = app.admin(c, 'maze-end', {'id': first['id']})
                self.assertEqual(result, {'refunded_day': first['started_day']})
                self.assertIsNone(app.admin(c, 'list', {})['maze_active'])
                self.assertEqual(app.maze_usage(c, player)['used'], 0)
                self.assertEqual(app.state(c, player)['wallet']['stars'], stars)
                self.assertEqual(app.current_maze(c, player)['skipped'], 1)
                with self.assertRaises(Invalid) as skipped:
                    app.finish_maze(c, player, {'id': first['id'], 'moves': shortest_route(first)})
                self.assertEqual(skipped.exception.code, 'errMazeSkipped')
                with self.assertRaises(Invalid):
                    app.admin(c, 'maze-end', {'id': first['id']})
                second = app.start_maze(c, player, {'replace': first['id']})
                self.assertNotEqual(second['passages'], first['passages'])
                self.assertEqual(second['skipped'], 0)
                self.assertEqual(app.maze_usage(c, player)['used'], 1)
                with self.assertRaises(Invalid):
                    app.admin(c, 'maze-end', {'id': first['id']})
                self.assertEqual(app.current_maze(c, player), second)
                app.finish_maze(c, player, {'id': second['id'], 'moves': shortest_route(second)})
                with self.assertRaises(Invalid):
                    app.admin(c, 'maze-end', {'id': second['id']})
                self.assertEqual(app.maze_usage(c, player)['used'], 1)

    def test_admin_refunds_the_original_day_even_after_midnight(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as work, patch('gifts_server.datetime') as clock:
            app = Bazaar(Path(work) / 'maze.sqlite3', web)
            clock.now.return_value = datetime(2026, 12, 3, 23, 59, tzinfo=BEIJING_TIME)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                player = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'maze', 'maze_daily_limit': 2,
                                       'maze_region_size': MIN_REGION_SIZE})
                first = app.start_maze(c, player, {})
                app.finish_maze(c, player, {'id': first['id'], 'moves': shortest_route(first)})
                second = app.start_maze(c, player, {'replace': first['id']})
                self.assertEqual(app.maze_usage(c, player)['used'], 2)
                clock.now.return_value = datetime(2026, 12, 4, 0, 1, tzinfo=BEIJING_TIME)
                app.admin(c, 'games', {'games_enabled': 0})
                self.assertEqual(app.admin(c, 'maze-end', {'id': second['id']}), {'refunded_day': '2026-12-03'})
                self.assertEqual(dict(c.execute('SELECT day,started FROM maze_daily_usage WHERE player=?', (player,))),
                                 {'2026-12-03': 1})
                app.admin(c, 'games', {'games_enabled': 1})
                third = app.start_maze(c, player, {'replace': second['id']})
                self.assertEqual(third['started_day'], '2026-12-04')
                # Legacy rounds can be skipped, with no date inferred for the refund.
                c.execute('UPDATE maze_runs SET started_day=NULL WHERE player=?', (player,))
                self.assertEqual(app.admin(c, 'maze-end', {'id': third['id']}), {'refunded_day': None})
                self.assertEqual(app.maze_usage(c, player)['used'], 1)
