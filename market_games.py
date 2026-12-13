"""Generate and validate market games."""

from random import Random
from secrets import randbits


DIRECTIONS = ((0, -1, 1, 4), (1, 0, 2, 8), (0, 1, 4, 1), (-1, 0, 8, 2))
TRACKS = (3, 5, 6, 9, 10, 12)
MARKET_DIFFICULTY = {
    'rails': {
        'board_size': {'label': '棋盘边长（格）', 'default': 5, 'min': 4, 'max': 6},
        'signal_count': {'label': '必经信标数', 'default': 3, 'min': 1, 'max': 4},
    },
    'kitchen': {
        'order_count': {'label': '订单道数', 'default': 5, 'min': 2, 'max': 8},
        'heat_window': {'label': '末道火候区间宽度（%）', 'default': 19, 'min': 10, 'max': 50},
    },
    'echo': {
        'round_count': {'label': '回声轮数', 'default': 5, 'min': 1, 'max': 10},
        'memory_length': {'label': '最长记忆长度', 'default': 7, 'min': 1, 'max': 14},
    },
    'candy': {
        'box_size': {'label': '盒子边长（格）', 'default': 5, 'min': 4, 'max': 6},
    },
    'sort': {
        'material_count': {'label': '回收物类别数', 'default': 5, 'min': 3, 'max': 7},
    },
    'skies': {
        'pace': {'label': '起步间隔（毫秒）', 'default': 680, 'min': 450, 'max': 950},
    },
}


def neighbors(cell, size):
    x, y = cell % size, cell // size
    for dx, dy, bit, reverse in DIRECTIONS:
        if 0 <= x + dx < size and 0 <= y + dy < size:
            yield cell + dx + size * dy, bit, reverse


def turn_track(mask):
    return (mask << 1 & 15) | (mask >> 3)


def rail_route(rng, size, start, exit_cell):
    stack = [(start, [start])]
    seen = {start}
    while stack:
        cell, path = stack.pop()
        if cell == exit_cell:
            return path
        edges = list(neighbors(cell, size))
        rng.shuffle(edges)
        for adjacent, _, _ in edges:
            if adjacent not in seen:
                seen.add(adjacent)
                stack.append((adjacent, path + [adjacent]))


def rails_board(rng, board_size, signal_count):
    size = board_size
    route = []
    for _ in range(128):
        origin, destination = rng.sample(range(size), 2)
        candidate = rail_route(rng, size, origin * size, destination * size + size - 1)
        if len(candidate) > len(route):
            route = candidate
        if len(route) >= size ** 2 // 2 + 1:
            break
    if len(route) < signal_count + 2:
        route = rail_route(rng, size, 0, size ** 2 - 1)
    start, exit_cell = route[0], route[-1]
    tiles = [rng.choice(TRACKS) for _ in range(size ** 2)]
    for cell in route:
        tiles[cell] = 0
    tiles[start], tiles[exit_cell] = 8, 2
    for cell, next_cell in zip(route, route[1:]):
        bit, reverse = next((bit, reverse) for adjacent, bit, reverse in neighbors(cell, size) if adjacent == next_cell)
        tiles[cell] |= bit
        tiles[next_cell] |= reverse
    signals = [route[len(route) * i // (signal_count + 1)] for i in range(1, signal_count + 1)]
    while True:
        scrambled = []
        for mask in tiles:
            for _ in range(rng.randrange(4)):
                mask = turn_track(mask)
            scrambled.append(mask)
        layout = {'size': size, 'start': start, 'exit': exit_cell, 'signals': signals, 'tiles': scrambled}
        if not rails_solved(layout, scrambled):
            return layout


def rails_solved(layout, answer):
    if not isinstance(answer, list) or len(answer) != len(layout['tiles']):
        return False
    for before, after in zip(layout['tiles'], answer):
        if type(after) is not int or after not in TRACKS or (before in (5, 10)) != (after in (5, 10)):
            return False
    cell, incoming = layout['start'], 8
    reached = set()
    while cell not in reached and answer[cell] & incoming:
        reached.add(cell)
        outgoing = answer[cell] ^ incoming
        if cell == layout['exit'] and outgoing == 2:
            return set(layout['signals']).issubset(reached)
        for adjacent, bit, reverse in neighbors(cell, layout['size']):
            if outgoing == bit:
                cell, incoming = adjacent, reverse
                break
        else:
            return False
    return False


def kitchen_board(rng, order_count, heat_window):
    ingredients = rng.sample(range(8), order_count)
    orders = []
    for i, ingredient in enumerate(ingredients):
        # Earlier dishes have a wider window. The final one uses the configured percentage.
        speed_step = i * 1040 // (order_count - 1)
        width = heat_window * 10 + (order_count - 1 - i) * 92 // (order_count - 1)
        lower = rng.randrange(145, 900 - width)
        orders.append({'ingredient': ingredient, 'period': 3000 - speed_step + rng.randrange(-100, 101),
                       'low': lower, 'high': lower + width})
    return {'orders': orders}


def kitchen_solved(layout, answer):
    orders = layout['orders']
    if not isinstance(answer, list) or len(answer) != len(orders):
        return False
    for order, phase in zip(orders, answer):
        period = order['period']
        if type(phase) is not int or not 0 <= phase < period:
            return False
        heat = 2000 * min(phase, period - phase) // period
        if not order['low'] <= heat <= order['high']:
            return False
    return True


def echo_board(rng, round_count, memory_length):
    stages = []
    for stage in range(round_count):
        length = max(1, memory_length - round_count + stage + 1)
        notes = [rng.randrange(4)]
        for _ in range(length - 1):
            notes.append(rng.choice([bell for bell in range(4) if bell != notes[-1]]))
        stages.append({'notes': notes})
    return {'stages': stages}


def echo_solved(layout, answer):
    stages = layout['stages']
    return isinstance(answer, list) and len(answer) == len(stages) and all(
        isinstance(notes, list) and all(type(note) is int for note in notes)
        and notes == (stage['notes'][::-1] if stage.get('reverse') else stage['notes'])
        for notes, stage in zip(answer, stages))


def normalize(points):
    left, top = min(x for x, _ in points), min(y for _, y in points)
    return [[x - left, y - top] for x, y in points]


def turn_piece(points):
    return normalize([(-y, x) for x, y in points])


def candy_board(rng, box_size):
    size = box_size
    corners = (0, size - 1, size * (size - 1), size ** 2 - 1)
    while True:
        blocked = rng.sample(corners, 2)
        free = set(range(size ** 2)) - set(blocked)
        pieces = []
        while free:
            first = rng.choice(sorted(free))
            free.remove(first)
            group = [first]
            for _ in range(rng.randint(2, 4)):
                frontier = sorted({adjacent for cell in group for adjacent, _, _ in neighbors(cell, size) if adjacent in free})
                if not frontier:
                    break
                cell = rng.choice(frontier)
                group.append(cell)
                free.remove(cell)
            pieces.append(group)
        if size <= len(pieces) <= 2 * size - 2 and sum(len(piece) == 1 for piece in pieces) <= 1:
            break
    rng.shuffle(pieces)
    shapes = [normalize([(cell % size, cell // size) for cell in piece]) for piece in pieces]
    for i, shape in enumerate(shapes):
        for _ in range(rng.randrange(4)):
            shape = turn_piece(shape)
        shapes[i] = shape
    return {'size': size, 'blocked': blocked, 'pieces': shapes}


def candy_solved(layout, answer):
    if not isinstance(answer, list) or len(answer) != len(layout['pieces']):
        return False
    size = layout['size']
    filled = set(layout['blocked'])
    for shape, placement in zip(layout['pieces'], answer):
        if not isinstance(placement, list) or len(placement) != 3 or any(type(n) is not int for n in placement):
            return False
        x, y, turns = placement
        if not (0 <= x < size and 0 <= y < size and 0 <= turns < 4):
            return False
        for _ in range(turns):
            shape = turn_piece(shape)
        for dx, dy in shape:
            px, py = x + dx, y + dy
            if px >= size or py >= size or py * size + px in filled:
                return False
            filled.add(py * size + px)
    return len(filled) == size ** 2


def top_count(bin_items):
    return next((i for i, item in enumerate(reversed(bin_items)) if item != bin_items[-1]), len(bin_items))


def sorted_bins(bins, capacity):
    return all(not items or len(items) == capacity and len(set(items)) == 1 for items in bins)


def reverse_sort_moves(bins, capacity):
    for i, source in enumerate(bins):
        if not source:
            continue
        same = top_count(source)
        for j, target in enumerate(bins):
            if i == j:
                continue
            for count in range(1, min(same, capacity - len(target)) + 1):
                # A forward pour must move exactly this many back into the original bin.
                if count == same < len(source):
                    continue
                if target and target[-1] == source[-1] and len(source) != capacity:
                    continue
                updated = list(bins)
                updated[i] = source[:-count]
                updated[j] = target + source[-count:]
                yield tuple(updated)


def sort_board(rng, material_count):
    capacity = 4
    while True:
        bins = tuple((kind,) * capacity for kind in range(material_count)) + ((), ())
        seen = {bins}
        for _ in range(material_count * 7 - 3):
            choices = [state for state in reverse_sort_moves(bins, capacity) if state not in seen]
            if not choices:
                break
            bins = rng.choice(choices)
            seen.add(bins)
        if sum(len(set(items)) > 1 for items in bins) >= material_count - 1:
            bins = list(bins)
            rng.shuffle(bins)
            return {'capacity': capacity, 'bins': [list(items) for items in bins]}


def sort_solved(layout, answer):
    if not isinstance(answer, list) or len(answer) > 250:
        return False
    bins = [items.copy() for items in layout['bins']]
    capacity = layout['capacity']
    for move in answer:
        if not isinstance(move, list) or len(move) != 2 or any(type(n) is not int or not 0 <= n < len(bins) for n in move):
            return False
        i, j = move
        source, target = bins[i], bins[j]
        if i == j or not source or len(target) == capacity or target and target[-1] != source[-1]:
            return False
        count = min(top_count(source), capacity - len(target))
        target.extend(source[-count:])
        del source[-count:]
    return sorted_bins(bins, capacity)


def skies_board(rng, pace):
    # One token per lane: key, star, barrier, gap. Leave a landing after each hazard.
    rows = []
    for index in range(1, 1201):
        row = ['.', '.', '.']
        if index % 2 == 0 and index >= 6:
            if index == 8 or (index > 12 and rng.random() < .17):
                rows.append('---')
                continue
            row[rng.randrange(3)] = 'X'
            if index > 20 and rng.random() < .32:
                row[rng.choice([0, 2])] = 'X'
        if index % 3 == 1 or index == 2:
            row[rng.choice([i for i, tile in enumerate(row) if tile == '.'])] = '*'
        rows.append(''.join(row))
    return {'rows': rows, 'pace': pace}


def skies_score(layout, trace):
    """Replay sampled lane/jump inputs up to the first collision or the finish."""
    rows = layout['rows']
    if not isinstance(trace, list) or not 1 <= len(trace) <= len(rows):
        return None
    score, airborne = 0, False
    for index, action in enumerate(trace):
        if type(action) is not int or not 0 <= action < 6:
            return None
        jump = action >= 3
        if airborne and jump:
            return None
        airborne = jump
        tile = rows[index][action % 3]
        if tile in 'X-' and not jump:
            return score if index == len(trace) - 1 else None
        score += 5 if tile == '*' else 1
    return score if len(trace) == len(rows) else None


def skies_solved(layout, trace):
    return skies_score(layout, trace) is not None


MARKET_GAMES = {
    'rails': (rails_board, rails_solved),
    'kitchen': (kitchen_board, kitchen_solved),
    'echo': (echo_board, echo_solved),
    'candy': (candy_board, candy_solved),
    'sort': (sort_board, sort_solved),
    'skies': (skies_board, skies_solved),
}


def generate_market_game(kind, difficulty=None):
    options = {name: field['default'] for name, field in MARKET_DIFFICULTY[kind].items()}
    options.update(difficulty or {})
    return MARKET_GAMES[kind][0](Random(randbits(128)), **options)


def valid_market_solution(kind, layout, solution):
    return MARKET_GAMES[kind][1](layout, solution)
