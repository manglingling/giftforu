from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from heapq import heappop, heappush
from itertools import count
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from gifts_server import BEIJING_TIME, GAME_REWARDS, Bazaar, Invalid, digest
from market_games import MARKET_DIFFICULTY, MARKET_GAMES, TRACKS, generate_market_game, neighbors, turn_piece, valid_market_solution


def connect_rails(layout):
    start, exit_cell, size = (layout[key] for key in ('start', 'exit', 'size'))
    signals = frozenset(layout['signals'])
    tiles = layout['tiles'].copy()

    def accepts(cell, mask):
        return mask in TRACKS and (tiles[cell] in (5, 10)) == (mask in (5, 10))

    def follow(cell, incoming, seen, path):
        if cell == exit_cell and signals <= seen and accepts(cell, incoming | 2):
            return {**path, cell: incoming | 2}
        for adjacent, outgoing, reverse in neighbors(cell, size):
            if outgoing == incoming or adjacent in seen or not accepts(cell, incoming | outgoing):
                continue
            solved = follow(adjacent, reverse, seen | {adjacent}, {**path, cell: incoming | outgoing})
            if solved:
                return solved
        return None

    solved = follow(start, 8, {start}, {})
    for cell, mask in solved.items():
        tiles[cell] = mask
    return tiles


def pack_candy(layout):
    size = layout['size']
    free = frozenset(range(size ** 2)) - set(layout['blocked'])
    placements = {cell: [] for cell in free}
    for index, shape in enumerate(layout['pieces']):
        for turns in range(4):
            for y in range(size - max(dy for _, dy in shape)):
                for x in range(size - max(dx for dx, _ in shape)):
                    cells = frozenset((y + dy) * size + x + dx for dx, dy in shape)
                    if cells <= free:
                        for cell in cells:
                            placements[cell].append((index, cells, [x, y, turns]))
            shape = turn_piece(shape)

    def place(empty, used):
        if not empty:
            return {}
        options = min(
            ([move for move in placements[cell] if move[0] not in used and move[1] <= empty]
             for cell in empty), key=len)
        for index, cells, position in options:
            answer = place(empty - cells, used | {index})
            if answer is not None:
                return {**answer, index: position}
        return None

    solved = place(free, set())
    return [solved[index] for index in range(len(layout['pieces']))]


def sort_recycling(layout):
    capacity = layout['capacity']
    initial = tuple(tuple(items) for items in layout['bins'])
    serial = count()
    queue = [(0, next(serial), initial, ())]
    seen = {}
    while queue:
        _, _, bins, path = heappop(queue)
        state = tuple(sorted(bins))
        if seen.get(state, len(path) + 1) <= len(path):
            continue
        seen[state] = len(path)
        if all(not source or len(source) == capacity and len(set(source)) == 1 for source in bins):
            return [list(move) for move in path]
        for i, source in enumerate(bins):
            if not source:
                continue
            kind = source[-1]
            same = next((k for k, item in enumerate(reversed(source)) if item != kind), len(source))
            destinations = set()
            for j, target in enumerate(bins):
                if (i == j or len(target) == capacity or target in destinations or
                        (target and target[-1] != kind) or (not target and same == len(source))):
                    continue
                destinations.add(target)
                moved = min(same, capacity - len(target))
                updated = list(bins)
                updated[i] = source[:-moved]
                updated[j] = target + source[-moved:]
                groups = sum(sum(a != b for a, b in zip(items, items[1:])) + bool(items) for items in updated)
                heappush(queue, (len(path) + groups, next(serial), tuple(updated), path + ((i, j),)))
    raise AssertionError('Unsolvable sorting board')


def solve_market_game(kind, layout):
    if kind == 'rails':
        return connect_rails(layout)
    if kind == 'kitchen':
        return [order['period'] * (order['low'] + order['high']) // 4000 for order in layout['orders']]
    if kind == 'echo':
        return [stage['notes'][::-1] if stage.get('reverse') else stage['notes'] for stage in layout['stages']]
    if kind == 'candy':
        return pack_candy(layout)
    return sort_recycling(layout)


class MarketGamesTest(unittest.TestCase):
    def test_admin_reset_skies_best_only_affects_confirmed_record(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp:
            app = Bazaar(Path(temp) / 'a.db', web)
            other = Bazaar(Path(temp) / 'b.db', web)
            for group in (app, other):
                with group.transaction() as c:
                    group.set_account(c, {'username': 'player', 'password': 'test-player'})
                    player = c.execute('SELECT player FROM main_account').fetchone()[0]
                    group.admin(c, 'games', {'game_type': 'skies', 'games_enabled': 1})
                    settings = group.game_settings(c, 'skies')
                    run = group.start_market_game(c, player, 'skies', {}, settings)
                    with patch('gifts_server.time.time', return_value=run['layout']['started_ms']/1000 + 10):
                        group.finish_market_game(c, player, 'skies', {'id': run['id'],
                            'solution': {'start': 0, 'commands': [[120, 0, 100, 0]]}})
            with app.transaction() as c:
                player = c.execute('SELECT player FROM main_account').fetchone()[0]
                settings = app.game_settings(c, 'skies')
                prior = app.current_market_game(c, player, 'skies')
                echo = app.start_market_game(c, player, 'echo', {}, app.game_settings(c, 'echo'))
                active = app.start_market_game(c, player, 'skies', {'replace': prior['id']}, settings)
                body = {'id': active['id'], 'best_score': 18}
                with patch('gifts_server.time.time', return_value=active['layout']['started_ms']/1000 + 10):
                    app.checkpoint_skies(c, player, {'id': active['id'],
                        'solution': {'start': 0, 'commands': [[60, 0, 100, 0]]}}, False)
                saved = app.current_market_game(c, player, 'skies')
                wallet = app.state(c, player)['wallet']
                usage = app.game_usage(c, player, settings)
                for stale in ({**body, 'id': prior['id']}, {**body, 'best_score': 8}, {}):
                    with self.assertRaises(Invalid):
                        app.admin(c, 'reset-skies-best', stale)
                self.assertEqual(app.admin(c, 'reset-skies-best', body), {'best_score': 0})
                with self.assertRaises(Invalid):
                    app.admin(c, 'reset-skies-best', body)
                self.assertEqual(app.current_market_game(c, player, 'skies'), {**saved, 'best_score': 0})
                self.assertEqual(app.current_market_game(c, player, 'echo'), echo)
                self.assertEqual(app.state(c, player)['wallet'], wallet)
                self.assertEqual(app.game_usage(c, player, settings), usage)
                result = app.finish_market_game(c, player, 'skies', {'id': active['id'],
                    'solution': {'start': 60, 'commands': []}})
                self.assertEqual((result['best_score'], result['stars']), (8, wallet['stars'] + 8))
            with other.transaction() as c:
                player = c.execute('SELECT player FROM main_account').fetchone()[0]
                self.assertEqual(other.current_market_game(c, player, 'skies')['best_score'], 18)

    def test_skies_scores_only_new_forward_distance(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp:
            app = Bazaar(Path(temp) / 'a.db', web)
            layout = dict(limit=100, revives=3, ticks=0, started_ms=0)

            def play(*commands):
                app.replay_skies(layout, {'start': layout['ticks'], 'commands': list(commands)})
                return layout['state']

            sideways = [[20, 100, 0, 0], [40, -100, 0, 0], [20, 100, 0, 0]]
            jump = [[1, 0, 0, 1], [59, 0, 0, 0]]
            idle = play(*(sideways * 3 + jump * 3))
            self.assertEqual((idle['speed'], idle['revives'], idle['furthest']), (0, 3, 0))
            forward = play([90, 0, 100, 0], [15, 0, 0, 0])
            self.assertGreater(forward['speed'], 0)
            retrace = play([65, 0, -100, 0], [45, 0, 100, 0], *jump)
            self.assertEqual(retrace['speed'], forward['speed'])
            self.assertEqual(retrace['furthest'], forward['furthest'])
            self.assertGreater(play([70, 0, 100, 0])['speed'], forward['speed'])

    def test_skies_revives_and_frontier_survive_replay_and_terminal_inputs(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp:
            app = Bazaar(Path(temp) / 'a.db', web)
            layout = dict(limit=100, revives=1, ticks=0, started_ms=0)

            def run(frames):
                app.replay_skies(layout, {'start': layout['ticks'], 'commands': [[frames, 0, 100, 0]],
                                          'revives': 500, 'score': 99999})
                return layout['state']

            crash = run(240)
            self.assertTrue(crash['player']['loss'])
            self.assertTrue(crash['taken'])
            second = run(200)
            self.assertEqual(second['revives'], 0)
            self.assertFalse(second['exhausted'])
            self.assertEqual(second['taken'], crash['taken'])
            self.assertEqual(second['furthest'], crash['furthest'])
            self.assertEqual(second['speed'], crash['speed'])
            ended = run(200)
            self.assertTrue(ended['exhausted'])
            self.assertEqual(ended['speed'], crash['speed'])
            self.assertEqual(run(300), ended)

    def test_skies_admin_revives_apply_next_round_and_zero_disables_revival(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp:
            app = Bazaar(Path(temp) / 'a.db', web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'runner', 'password': 'test-player'})
                player = c.execute('SELECT player FROM main_account').fetchone()[0]
                app.admin(c, 'games', {'game_type': 'skies', 'games_enabled': 1})
                old = app.start_market_game(c, player, 'skies', {}, app.game_settings(c, 'skies'))
                self.assertEqual(old['layout']['revives'], 3)
                rules = [{'game': k, 'reward': v, 'enabled': 1, 'daily_limit': 0,
                          'difficulty': {'revives': 0} if k == 'skies' else {}} for k, v in GAME_REWARDS.items()]
                app.save_game_rules(c, {'games_enabled': 1, 'game_rules': rules})
                self.assertEqual(app.current_market_game(c, player, 'skies')['layout']['revives'], 3)
                with self.assertRaises(Invalid):
                    app.difficulty_override('skies', {}, {'revives': 11})
                with patch('gifts_server.time.time', return_value=old['layout']['started_ms']/1000 + 20):
                    app.checkpoint_skies(c, player, {'id': old['id'], 'solution': {
                        'start': 0, 'commands': [[490, 100, 0, 0]]}}, False)
                    state = app.current_market_game(c, player, 'skies')['layout']['state']
                    self.assertEqual((state['speed'], state['revives'], state['exhausted']), (0, 0, False))
                    app.finish_market_game(c, player, 'skies', {'id': old['id'], 'solution': {
                        'start': 490, 'commands': [[200, 100, 0, 0]]}})
                new = app.start_market_game(c, player, 'skies', {'replace': old['id']}, app.game_settings(c, 'skies'))
                self.assertEqual(new['layout']['revives'], 0)
                with patch('gifts_server.time.time', return_value=new['layout']['started_ms']/1000 + 5):
                    app.checkpoint_skies(c, player, {'id': new['id'], 'solution': {
                        'start': 0, 'commands': [[180, -100, 0, 0]]}}, False)
                    self.assertTrue(app.current_market_game(c, player, 'skies')['layout']['state']['exhausted'])

    def test_keyboard_course_checkpoints_are_isolated_and_replayable(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp:
            app = Bazaar(Path(temp) / 'a.db', web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'runner', 'password': 'test-player'})
                app.admin(c, 'games', {'game_type': 'skies', 'games_enabled': 1})
                player = c.execute('SELECT player FROM main_account').fetchone()[0]
                run = app.start_market_game(c, player, 'skies', {}, app.game_settings(c, 'skies'))
                batch = {'id': run['id'], 'solution': {'start': 0, 'commands': [[60, 0, 100, 0]]}}
                original = app.state(c, player)['wallet']['stars']
                with patch('gifts_server.time.time', return_value=run['layout']['started_ms']/1000 + 5):
                    for _ in range(2):
                        self.assertEqual(app.checkpoint_skies(c, player, batch, False), {'ticks': 60})
                    self.assertEqual(app.state(c, player)['wallet']['stars'], original)
                    for invalid in ([[60, 0, 0, 0]], [[60, 0, 400, 0]], [[True, 1, 1, 0]], [[5000, 1, 1, 0]]):
                        with self.assertRaises(Invalid):
                            app.checkpoint_skies(c, player, {'id': run['id'],
                                'solution': {'start': 0, 'commands': invalid}}, False)
            app = Bazaar(app.db, web)
            with app.transaction() as c, patch('gifts_server.time.time', return_value=run['layout']['started_ms']/1000 + 5):
                resumed = app.current_market_game(c, player, 'skies')
                self.assertEqual(resumed['layout']['state']['speed'], 8)
                batch['solution']['start'] = 60
                app.checkpoint_skies(c, player, batch, False)
                result = app.finish_market_game(c, player, 'skies', {'id': run['id'],
                    'solution': {'start': 120, 'commands': []}, 'score': 123456})
                self.assertEqual((result['score'], result['stars']), (18, original + 18))
                with self.assertRaises(Invalid):
                    app.checkpoint_skies(c, player, batch, False)

    def test_skies_midnight_concurrent_finish_and_workspace_isolation(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp, patch('gifts_server.datetime') as clock:
            clock.now.return_value = datetime(2026, 12, 12, 23, 59, 58, tzinfo=BEIJING_TIME)
            app = Bazaar(Path(temp) / 'a.db', web)
            other = Bazaar(Path(temp) / 'b.db', web)
            for group in (app, other):
                with group.transaction() as c:
                    group.set_account(c, {'username': 'test', 'password': 'test-player'})
                    group.admin(c, 'games', {'games_enabled': 1, 'game_type': 'skies', 'maze_daily_limit': 1})
            with app.transaction() as c:
                player = c.execute('SELECT player FROM main_account').fetchone()[0]
                previous = app.state(c, player)['wallet']['stars']
                run = app.start_market_game(c, player, 'skies', {}, app.game_settings(c, 'skies'))
                trace = {'start': 0, 'commands': [[60, 0, 100, 0]]}
            clock.now.return_value = datetime(2026, 12, 13, 0, 0, 6, tzinfo=BEIJING_TIME)

            def finish():
                with app.transaction() as c:
                    return app.finish_market_game(c, player, 'skies', {'id': run['id'], 'solution': trace})

            with patch('gifts_server.time.time', return_value=run['layout']['started_ms']/1000 + 8):
                with ThreadPoolExecutor(max_workers=2) as pool:
                    results = [pool.submit(finish) for _ in range(2)]
                    self.assertEqual([f.result()['stars'] for f in results], [previous + 8] * 2)
            with app.transaction() as c:
                settings = app.game_settings(c, 'skies')
                self.assertEqual(app.game_usage(c, player, settings)['used'], 0)
                next_run = app.start_market_game(c, player, 'skies', {'replace': run['id']}, settings)
                self.assertEqual(next_run['best_score'], 8)
                self.assertEqual(next_run['started_day'], '2026-12-13')
                self.assertEqual(run['started_day'], '2026-12-12')
            with other.transaction() as c:
                other_player = c.execute('SELECT player FROM main_account').fetchone()[0]
                self.assertIsNone(other.current_market_game(c, other_player, 'skies'))
                self.assertEqual(other.state(c, other_player)['wallet']['stars'], previous)

    def test_skies_awards_only_personal_best_increases_and_retries_once(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp:
            path = Path(temp) / 'first.sqlite3'
            app = Bazaar(path, web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-player'})
                hero = c.execute('SELECT player FROM main_account').fetchone()[0]
                app.set_admin(c, {'username': 'admin', 'password': 'test-admin'})
                token, _ = app.authenticate(c, {'username': 'admin', 'password': 'test-admin'},
                                            'admin', 'admin_account', 'admin_sessions')
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'echo'})
                c.execute("DELETE FROM game_rules WHERE game='skies'")
                initial = app.state(c, hero)['wallet']['stars']

            for frames, expected, best in [(60, 8, 8), (30, 0, 8), (60, 0, 8), (120, 10, 18)]:
                app = Bazaar(path, web)
                with app.transaction() as c:
                    settings = app.game_settings(c, 'skies')
                    self.assertTrue(settings['enabled'])
                    old = app.current_market_game(c, hero, 'skies')
                    challenge = app.start_market_game(c, hero, 'skies', {'replace': old['id']} if old else {}, settings)
                    trace = {'start': 0, 'commands': [[frames, 0, 100, 0]]}
                    answer = {'id': challenge['id'], 'solution': trace, 'score': 999999}
                    with self.assertRaises(Invalid):
                        app.finish_market_game(c, hero, 'skies', answer)
                    with patch('gifts_server.time.time', return_value=challenge['layout']['started_ms']/1000 + 10):
                        result = app.finish_market_game(c, hero, 'skies', answer)
                        self.assertEqual(app.finish_market_game(c, hero, 'skies', answer), result)
                    self.assertEqual((result['reward'], result['best_score'], result['stars']),
                                     (expected, best, initial + best))
            with app.transaction() as c:
                self.assertEqual(c.execute("SELECT count(*) FROM player_activity WHERE kind='game_finish'").fetchone()[0], 4)
                admin = digest(token)
                preview = app.start_market_game(c, admin, 'skies', {}, preview=True)
                proof = {'start': 0, 'commands': [[240, 0, 100, 0]]}
                with patch('gifts_server.time.time', return_value=preview['layout']['started_ms']/1000 + 2000):
                    result = app.finish_market_game(c, admin, 'skies', {'id': preview['id'], 'solution': proof}, preview=True)
                self.assertEqual(result['reward'], 0)
                self.assertEqual(app.state(c, hero)['wallet']['stars'], initial + 18)
                self.assertEqual(app.current_market_game(c, hero, 'skies')['best_score'], 18)
                app.reset_player(c, {'mode': 'keep', 'confirm': '重置'})
                self.assertIsNone(app.current_market_game(c, hero, 'skies'))

    def test_generators_produce_solvable_distinct_challenges_and_screen_answers(self):
        for kind, (generate, _) in MARKET_GAMES.items():
            with self.subTest(kind=kind):
                difficulty = {key: field['default'] for key, field in MARKET_DIFFICULTY[kind].items()}
                layouts = [generate(Random(seed), **difficulty) for seed in range(8)]
                self.assertEqual(len({repr(layout) for layout in layouts}), len(layouts))
                for layout in layouts:
                    answer = solve_market_game(kind, layout)
                    self.assertTrue(valid_market_solution(kind, layout, answer))
                    for invalid in (True, {'completed': 1}, answer[:-1], [False, *answer[1:]]):
                        self.assertFalse(valid_market_solution(kind, layout, invalid))

    def test_generators_apply_difficulty_and_remain_solvable(self):
        for size in (4, 6):
            rails = generate_market_game('rails', {'board_size': size, 'signal_count': 4})
            self.assertEqual((rails['size'], len(rails['signals'])), (size, 4))
            self.assertTrue(valid_market_solution('rails', rails, solve_market_game('rails', rails)))
            candy = generate_market_game('candy', {'box_size': size})
            self.assertEqual(candy['size'], size)
            self.assertTrue(valid_market_solution('candy', candy, solve_market_game('candy', candy)))
        for materials in (3, 7):
            layout = generate_market_game('sort', {'material_count': materials})
            self.assertEqual(len(layout['bins']), materials + 2)
            self.assertEqual(len({item for items in layout['bins'] for item in items}), materials)
            self.assertTrue(valid_market_solution('sort', layout, solve_market_game('sort', layout)))
        echo = generate_market_game('echo', {'round_count': 3, 'memory_length': 10})
        self.assertEqual([len(stage['notes']) for stage in echo['stages']], [8, 9, 10])
        kitchen = generate_market_game('kitchen', {'order_count': 8, 'heat_window': 15})
        self.assertEqual(len(kitchen['orders']), 8)
        self.assertEqual(kitchen['orders'][-1]['high'] - kitchen['orders'][-1]['low'], 150)
        self.assertTrue(valid_market_solution('kitchen', kitchen, solve_market_game('kitchen', kitchen)))

    def test_echo_checks_playback_order_and_preserves_existing_rounds(self):
        new = generate_market_game('echo', {'round_count': 5, 'memory_length': 6})
        self.assertTrue(all('reverse' not in stage for stage in new['stages']))
        self.assertTrue(valid_market_solution('echo', new, [stage['notes'] for stage in new['stages']]))
        legacy = {'stages': [{'notes': [0, 1, 2], 'reverse': True}, {'notes': [0, 3], 'reverse': False}]}
        self.assertTrue(valid_market_solution('echo', legacy, [[2, 1, 0], [0, 3]]))
        self.assertFalse(valid_market_solution('echo', legacy, [[0, 1, 2], [0, 3]]))

    def test_difficulty_preview_and_save_do_not_change_inflight_games(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp:
            app = Bazaar(Path(temp) / 'first.sqlite3', web)
            other = Bazaar(Path(temp) / 'other.sqlite3', web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                app.set_admin(c, {'username': 'admin', 'password': 'test-admin-password'})
                hero = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                token, _ = app.authenticate(c, {'username': 'admin', 'password': 'test-admin-password'},
                                             'admin', 'admin_account', 'admin_sessions')
                session = digest(token)
                rules = [{'game': kind, 'enabled': int(kind in ('echo', 'maze')), 'daily_limit': 2,
                          'reward': GAME_REWARDS[kind]} for kind in GAME_REWARDS]
                app.admin(c, 'games', {'games_enabled': 1, 'maze_region_size': 5, 'game_rules': rules})
                before = app.start_market_game(c, hero, 'echo', {'difficulty': {'round_count': 2}}, app.game_settings(c, 'echo'))
                maze = app.start_maze(c, hero, {})
                self.assertEqual(len(before['layout']['stages']), 5)
                self.assertEqual(maze['size'], 10)
                existing = app.start_market_game(c, session, 'echo', {}, preview=True)
                tuned = {'round_count': 2, 'memory_length': 4}
                draft = app.start_market_game(c, session, 'echo', {'replace': existing['id'], 'difficulty': tuned}, preview=True)
                self.assertEqual(draft['preview_difficulty'], tuned)
                self.assertEqual([len(stage['notes']) for stage in draft['layout']['stages']], [3, 4])
                self.assertEqual(app.game_difficulty(c, 'echo'), {'round_count': 5, 'memory_length': 7})
                draft_maze = app.start_maze_preview(c, session, {'difficulty': {'region_size': 7}})
                self.assertEqual(draft_maze['size'], 14)
                self.assertEqual(app.game_difficulty(c, 'maze')['region_size'], 5)
                self.assertEqual(app.game_usage(c, hero, app.game_settings(c, 'echo'))['used'], 1)
                with self.assertRaises(Invalid):
                    app.start_market_game(c, session, 'kitchen', {'difficulty': {'heat_window': 0}}, preview=True)

                rules[0]['difficulty'] = {'region_size': 7}
                echo_rule = next(rule for rule in rules if rule['game'] == 'echo')
                echo_rule['difficulty'] = {'round_count': 2, 'memory_length': True}
                with self.assertRaises(Invalid):
                    app.admin(c, 'games', {'games_enabled': 1, 'game_rules': rules})
                self.assertEqual(app.game_difficulty(c, 'maze')['region_size'], 5)
                echo_rule['difficulty'] = tuned
                app.admin(c, 'games', {'games_enabled': 1, 'game_rules': rules})
                self.assertEqual(app.start_maze(c, hero, {'replace': maze['id']}), maze)
                self.assertEqual(app.start_market_game(c, hero, 'echo', {'replace': before['id']},
                                                       app.game_settings(c, 'echo')), before)
                app.finish_market_game(c, hero, 'echo', {'id': before['id'],
                    'solution': solve_market_game('echo', before['layout'])})
            app = Bazaar(app.db, web)
            with app.transaction() as c, other.transaction() as separate:
                settings = app.game_settings(c, 'echo')
                fresh = app.start_market_game(c, hero, 'echo', {'replace': before['id']}, settings)
                self.assertEqual([len(stage['notes']) for stage in fresh['layout']['stages']], [3, 4])
                app.end_maze(c, {'id': maze['id']})
                self.assertEqual(app.start_maze(c, hero, {'replace': maze['id']})['size'], 14)
                self.assertEqual(other.game_difficulty(separate, 'echo'), {'round_count': 5, 'memory_length': 7})

    def test_quota_day_saved_reward_editor_switch_preview_and_reset(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp, patch('gifts_server.datetime') as clock:
            first = Bazaar(Path(temp) / 'first.sqlite3', web)
            other = Bazaar(Path(temp) / 'other.sqlite3', web)
            clock.now.return_value = datetime(2026, 12, 3, 23, 59, tzinfo=BEIJING_TIME)
            with first.transaction() as c, other.transaction() as separate:
                first.set_account(c, {'username': 'hero', 'password': 'test-password'})
                first.set_admin(c, {'username': 'admin', 'password': 'test-admin-password'})
                hero = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                token, _ = first.authenticate(c, {'username': 'admin', 'password': 'test-admin-password'},
                                              'admin', 'admin_account', 'admin_sessions')
                session = digest(token)
                stars = first.state(c, hero)['wallet']['stars']
                preview = first.start_market_game(c, session, 'rails', {}, preview=True)
                self.assertEqual(first.finish_market_game(c, session, 'rails', {'id': preview['id'],
                    'solution': solve_market_game('rails', preview['layout'])}, preview=True), {'reward': 0})
                self.assertEqual(first.maze_usage(c, hero)['used'], 0)
                self.assertEqual(first.state(c, hero)['wallet']['stars'], stars)

                order = ('kitchen', 'maze', *(kind for kind in GAME_REWARDS if kind not in ('kitchen', 'maze')))
                rules = [{'game': kind, 'enabled': int(kind in ('kitchen', 'maze')), 'daily_limit': 1,
                          'reward': {'kitchen': 40, 'maze': 90}.get(kind, GAME_REWARDS[kind])} for kind in order]
                first.admin(c, 'games', {'games_enabled': 1, 'game_rules': rules, 'maze_region_size': 5})
                self.assertEqual(other.game_settings(separate)['type'], 'none')
                settings = first.game_settings(c, 'kitchen')
                active = first.start_market_game(c, hero, 'kitchen', {}, settings)
                self.assertEqual(active['started_day'], '2026-12-03')
                self.assertEqual(first.start_market_game(c, hero, 'kitchen', {}, settings), active)
                self.assertEqual(first.admin(c, 'list', {})['market_games_active'][0]['id'], active['id'])
                maze = first.start_maze(c, hero, {})
                self.assertEqual(maze['reward'], 90)
                cards = first.game_catalog(c, settings['day'], hero)
                self.assertEqual([card['game'] for card in cards], ['kitchen', 'maze'])
                self.assertTrue(all(card['used'] == 1 and card['done'] == 0 and card['active'] for card in cards))
                with self.assertRaises(Invalid):
                    first.admin(c, 'games', {'games_enabled': 1, 'game_rules': [rules[0]] * len(rules)})
                self.assertEqual(first.game_catalog(c, settings['day'], hero), cards)

                clock.now.return_value = datetime(2026, 12, 4, 0, 1, tzinfo=BEIJING_TIME)
                rules[0]['reward'] = 70
                first.admin(c, 'games', {'games_enabled': 1, 'game_rules': rules})
                settings = first.game_settings(c, 'kitchen')
                self.assertEqual(first.start_market_game(c, hero, 'kitchen', {}, settings), active)
                with self.assertRaises(Invalid):
                    first.finish_market_game(c, hero, 'kitchen', {'id': active['id'], 'solution': False})
                answer = {'id': active['id'], 'solution': solve_market_game('kitchen', active['layout'])}
                for _ in range(2):
                    self.assertEqual(first.finish_market_game(c, hero, 'kitchen', answer),
                                     {'reward': 40, 'stars': stars + 40})
                self.assertEqual(first.game_usage(c, hero, settings)['used'], 0)
                self.assertEqual(first.game_catalog(c, '2026-12-03', hero)[0]['done'], 1)
                self.assertEqual(first.end_maze(c, {'id': maze['id']}), {'refunded_day': '2026-12-03'})
                fresh = first.start_market_game(c, hero, 'kitchen', {'replace': active['id']}, settings)
                self.assertNotEqual(fresh['id'], active['id'])
                self.assertEqual(fresh['reward'], 70)
                with self.assertRaises(Invalid):
                    first.admin(c, 'game-end', {'game': 'kitchen', 'id': active['id']})
                ended = first.admin(c, 'game-end', {'game': 'kitchen', 'id': fresh['id']})
                self.assertEqual(ended, {'refunded_day': '2026-12-04'})
                self.assertEqual(first.game_usage(c, hero, settings)['used'], 0)
                with self.assertRaises(Invalid):
                    first.finish_market_game(c, hero, 'kitchen', {'id': fresh['id'],
                        'solution': solve_market_game('kitchen', fresh['layout'])})
                first.reset_player(c, {'confirm': '重置', 'mode': 'keep'})
                self.assertIsNone(first.current_market_game(c, hero, 'kitchen'))
                self.assertIsNone(first.current_maze(c, hero))
                self.assertEqual(first.game_settings(c)['type'], 'kitchen')
                self.assertEqual(first.current_market_game(c, session, 'rails', preview=True)['id'], preview['id'])

    def test_migration_preserves_previous_open_game_and_inflight_quota(self):
        web = Path(__file__).resolve().parents[1] / 'dist'
        with TemporaryDirectory() as temp, patch('gifts_server.datetime') as clock:
            clock.now.return_value = datetime(2026, 12, 3, 22, 0, tzinfo=BEIJING_TIME)
            path = Path(temp) / 'previous.sqlite3'
            app = Bazaar(path, web)
            with app.transaction() as c:
                app.set_account(c, {'username': 'hero', 'password': 'test-password'})
                hero = c.execute('SELECT player FROM main_account WHERE slot=1').fetchone()[0]
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'maze', 'maze_region_size': 5})
                maze = app.start_maze(c, hero, {})
                app.admin(c, 'games', {'games_enabled': 1, 'game_type': 'kitchen', 'maze_reward': 88, 'maze_daily_limit': 2})
                c.execute('INSERT INTO maze_daily_usage VALUES (?,?,2)', (hero, '2026-12-04'))
                c.execute('DROP TABLE game_daily_usage')
                c.execute('DROP TABLE game_rules')

            clock.now.return_value = datetime(2026, 12, 4, 1, 0, tzinfo=BEIJING_TIME)
            for _ in range(2):
                app = Bazaar(path, web)
                with app.transaction() as c:
                    settings = app.game_settings(c)
                    self.assertEqual((settings['type'], settings['reward'], settings['daily_limit']), ('kitchen', 88, 2))
                    card, = app.game_catalog(c, settings['day'], hero)
                    self.assertEqual((card['game'], card['used'], card['done']), ('kitchen', 2, 2))
                    self.assertEqual(app.current_maze(c, hero), maze)
                    with self.assertRaises(Invalid) as capped:
                        app.start_market_game(c, hero, 'kitchen', {}, settings)
                    self.assertEqual(capped.exception.code, 'errGameLimit')
            with app.transaction() as c:
                self.assertEqual(app.end_maze(c, {'id': maze['id']}), {'refunded_day': '2026-12-03'})
                self.assertEqual(app.game_usage(c, hero, app.game_settings(c, 'kitchen'))['used'], 2)
