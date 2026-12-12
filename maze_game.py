"""Build and verify a perfect maze using a four-bit passage mask per cell."""

from random import Random
from secrets import randbits


DEFAULT_REGION_SIZE = 31
MIN_REGION_SIZE = 5
MAX_REGION_SIZE = 41
MIN_SOLUTION = 360
MIN_CROSSINGS = 5
DIRECTIONS = {'N': (0, -1, 1, 4), 'E': (1, 0, 2, 8),
              'S': (0, 1, 4, 1), 'W': (-1, 0, 8, 2)}


def region_of(cell, size):
    half = size // 2
    return (cell // size // half) * 2 + cell % size // half


def region_edges(rng, size, left, top):
    span = size // 2
    start = (top + rng.randrange(span)) * size + left + rng.randrange(span)
    visited = {start}
    stack = [start]
    edges = []
    while stack:
        cell = stack[-1]
        x, y = cell % size, cell // size
        options = []
        for dx, dy, forward, reverse in DIRECTIONS.values():
            nx, ny = x + dx, y + dy
            neighbor = ny * size + nx
            if left <= nx < left + span and top <= ny < top + span and neighbor not in visited:
                options.append((cell, neighbor, forward, reverse))
        if not options:
            stack.pop()
            continue
        edge = rng.choice(options)
        edges.append(edge)
        visited.add(edge[1])
        stack.append(edge[1])
    return edges


def join_regions(rng, size):
    span = size // 2
    bridges, interior = [], []
    for offset in (0, span):
        for i in rng.sample(range(offset, offset + span), 5):
            left = i * size + span - 1
            bridges.append((left, left + 1, 2, 8))
        for i in rng.sample(range(offset, offset + span), 5):
            top = (span - 1) * size + i
            bridges.append((top, top + size, 4, 1))
    for left in (0, span):
        for top in (0, span):
            interior.extend(region_edges(rng, size, left, top))
    rng.shuffle(bridges)
    rng.shuffle(interior)
    parents = list(range(size * size))
    gates = [0] * (size * size)

    def root(cell):
        while parents[cell] != cell:
            parents[cell] = parents[parents[cell]]
            cell = parents[cell]
        return cell

    # Keep cross-region connections first, then prune loops from the interior tracks.
    for a, b, forward, reverse in bridges + interior:
        ra, rb = root(a), root(b)
        if ra != rb:
            parents[ra] = rb
            gates[a] |= forward
            gates[b] |= reverse
    return gates


def generate_maze(region_size=DEFAULT_REGION_SIZE):
    if type(region_size) is not int or not MIN_REGION_SIZE <= region_size <= MAX_REGION_SIZE:
        raise ValueError('Unsupported maze region size')
    rng = Random(randbits(128))
    size = 2 * region_size
    total = size * size
    # Keep the same solution-length floor per unit area as the default board.
    min_solution = MIN_SOLUTION * region_size ** 2 // DEFAULT_REGION_SIZE ** 2
    regions = [region_of(cell, size) for cell in range(total)]
    boundary = [i for i in range(total) if i % size in (0, size - 1) or i // size in (0, size - 1)]
    offsets = [(dx + size * dy, flag) for dx, dy, flag, _ in DIRECTIONS.values()]
    while True:
        gates = join_regions(rng, size)
        start = rng.choice((0, size - 1, total - size, total - 1))
        distance = [-1] * total
        coverage = [0] * total
        crossings = [0] * total
        distance[start] = 0
        coverage[start] = 1 << regions[start]
        stack = [start]
        while stack:
            cell = stack.pop()
            for shift, flag in offsets:
                neighbor = cell + shift
                if gates[cell] & flag and distance[neighbor] < 0:
                    distance[neighbor] = distance[cell] + 1
                    coverage[neighbor] = coverage[cell] | (1 << regions[neighbor])
                    crossings[neighbor] = crossings[cell] + int(regions[cell] != regions[neighbor])
                    stack.append(neighbor)
        exits = [cell for cell in boundary if coverage[cell] == 15 and crossings[cell] >= MIN_CROSSINGS
                 and distance[cell] >= min_solution]
        if exits:
            exit_cell = max(exits, key=distance.__getitem__)
            return size, start, exit_cell, ''.join(format(mask, 'x') for mask in gates)


def valid_solution(challenge, moves):
    size = challenge['size']
    cell = challenge['start_cell']
    seen = {cell}
    for move in moves:
        direction = DIRECTIONS.get(move)
        if not direction:
            return False
        dx, dy, flag, _ = direction
        if not int(challenge['passages'][cell], 16) & flag:
            return False
        cell += dx + dy * size
        if cell in seen:
            return False
        seen.add(cell)
    return cell == challenge['exit_cell']
