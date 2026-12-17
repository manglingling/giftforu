export const names = [
  '开心果松林', '可可栈道', '威化弯道', '糖果冲刺', '黄铜猫头鹰',
  '花灯湾', '发条阁楼', '打字机大厅', '黑加仑钟声', '风暴渡口',
  '薄荷山口', '冰淇淋漂流', '云端钢索', '水晶长廊', '极光之巅',
]
export const stageSize = [36, 44, 48, 48, 58, 50, 54, 54, 56, 64, 55, 60, 60, 66, 76]
export const starts = [0]
stageSize.forEach((n) => starts.push(starts.at(-1) + n))
export const clamp = (x, l, h) => Math.max(l, Math.min(h, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const noise = (n) => {
  let a = Math.sin(n * 623.711 + 6172.94) * 11612.723
  return a - Math.floor(a)
}
const between = (v, a, b) => v >= a && v <= b
const oneOf = (v, ...xs) => xs.includes(v)
const colors = [
  ['f8f0cd', '94bf89', '276344', '114739', 'e2e7bc', 'aed5a3', 'cee39d'],
  ['ffe1ae', 'f3ad58', 'dd7a37', '582d22', 'fedd8d', '85d6c7', 'f5c47d'],
  ['e3f8fc', 'b6caff', '98aaf4', '66447f', 'd9e6ff', '90e3e4', 'c8bafd'],
]
const legends = ['zxcvbnm', 'asdfghj', 'qwertyu', '1234567', 'nm,./←→', 'ghjkl;↵', 'tyuiop↵', '4567890']
export const symbols = 'abcdefghijklmnopqrstuvwxyz1234567890,./;↑←→↵✦⌘◇♡⌥↹↓⏎'
export const terrain = []
export const hazards = [],
  sweets = []
const add = (type, i, k, x, attr = {}) => hazards.push({ type, i, s: starts[i] + k, x, ...attr })
for (let i = 0; i < names.length; i++) {
  const l = stageSize[i],
    offset = starts[i],
    w = Math.floor(i / 5)

  for (let k = i === 0 ? -5 : 0; k < l; k++) {
    const s = k + offset,
      t = k / l,
      end = k >= l - 2 || k < 3,
      envelope = Math.min(1, k / 8, (l - k) / 7)
    let half = end ? 4 : 3,
      mid = 0,
      skip = false,
      split = false,
      pad = false
    if (k >= 3 && !end)
      switch (i) {
        case 0:
          half = k < 10 ? 4 : 3
          break
        case 1:
          half = k < 17 ? 5 : k < 32 ? 4 : 3
          skip = k === 20 || k === 33
          break
        case 2:
          mid = Math.round(Math.sin(t * Math.PI * 3) * 2.85 * envelope)
          half = 2
          break
        case 3:
          split = between(k, 13, 21) || between(k, 30, 34)
          break
        case 4:
          skip = oneOf(k, 15, 33, 44)
          break
        case 5:
          half = between(k, 18, 34) ? 2 : 3
          skip = oneOf(k, 22, 23, 38)
          break
        case 6:
          half = 2
          mid = between(k, 11, 18) ? -2 : between(k, 20, 29) ? 1 : between(k, 31, 39) ? -1 : 0
          skip = oneOf(k, 19, 30, 40)
          break
        case 7:
          half = 3
          mid = Math.round(Math.sin(4 * Math.PI * t) * 2.3 * envelope)
          break
        case 8:
          split = between(k, 21, 29) || between(k, 38, 44)
          skip = oneOf(k, 14, 15)
          break
        case 9:
          skip = oneOf(k, 19, 36, 37, 54)
          half = between(k, 25, 46) ? 2 : 3
          break
        case 10:
          skip = oneOf(k, 13, 14, 28, 29, 40, 41)
          break
        case 11:
          half = 2
          mid = Math.round(Math.sin(3 * Math.PI * t) * 3.1 * envelope)
          skip = oneOf(k, 20, 33, 48)
          break
        case 12:
          half = between(k, 13, 42) ? 1 : 2
          mid = between(k, 16, 21) ? 1 : between(k, 27, 33) ? -1 : 0
          skip = oneOf(k, 23, 38, 47, 48)
          break
        case 13:
          split = between(k, 11, 22) || between(k, 36, 47)
          skip = k === 31 || k === 52
          break
        case 14:
          half = between(k, 42, 54) ? 2 : 3
          skip = oneOf(k, 18, 19, 37, 38, 60, 61)
          break
      }
    pad = k === 0 && i > 0
    const row = (terrain[s] = {
      s,
      i,
      mid,
      half,
      keys: [],
      skip,
      pad,
      split,
      lamps: !skip && k > 3 && k < l - 3 && (k % 8 === 4 || k === l - 5),
    })
    if (skip) continue
    const letters = legends[(s + 16) % 8]
    for (let a = -half; a <= half; a++) {
      if (split && a === 0) continue
      let mod = Math.abs(a) === half,
        glyph = letters[(a + 10) % 7] || '↵'
      if (mod)
        glyph =
          a < 0
            ? ['↑', '⇧', '↹', '⌘', '←', '⌥', '↑', '♡'][(s + 16) % 8]
            : ['↵', '↵', '→', '♡', '→', '✦', '↵', '↓'][(s + 16) % 8]
      if (glyph === '⇧') glyph = '↑'
      const space = i !== 7 && i !== 11 && (s + 8) % 8 === 6 && half >= 3 && !split && !pad
      if (space && Math.abs(a) === 1) continue
      let wide = space && a === 0 ? 3 : 1
      if (wide === 3) glyph = '✦'
      let color = 0
      let seed = noise(s * 31 + a)
      if (i % 5 === 1) color = mod ? 1 : seed < 0.54 ? 3 : seed < 0.72 ? 1 : 0
      else if (i % 5 === 2) color = mod ? 3 : Math.abs(a) % 2 ? 5 : 0
      else if (i % 5 === 3) color = mod ? 2 : s % 2 ? 0 : 4
      else if (i % 5 === 4) color = mod ? 3 : seed < 0.24 ? 1 : 0
      else color = mod ? (s % 3 === 0 ? 3 : 2) : seed < 0.25 ? 1 : seed < 0.39 ? 4 : seed < 0.46 ? 6 : 0
      if (half >= 3 && !mod && i % 5 === 0 && Math.abs(a) === half - 1) color = seed < 0.35 ? 3 : 1
      if (wide === 3) color = 2
      if (pad) glyph = '✦'
      row.keys.push({
        x: mid + a,
        s,
        width: wide,
        letter: symbols.indexOf(glyph),
        hex: pad ? 'ffbd4f' : colors[w][color],
        dark: !pad && (color === 3 || (w === 0 && color === 2)),
        hit: -10,
      })
    }
    if (k >= 4 && k < l - 3 && (k - 4) % 3 === 0) {
      let x = mid
      if (split) x = 2
      if (i === 0) x = k < 10 ? 0 : k < 14 ? -1 : k <= 22 ? -2 : k < 26 ? -1 : 0
      if (i === 1 && k < 19) x = 2
      if (i === 2) x = mid
      if (i % 5 === 3 && !split) x = 1
      sweets.push({ x, s, i, taken: false })
    }
  }
}

const wall = (i, k, x, n, h = 1.8) => add('wall', i, k, x, { n, h })
const roll = (i, k, x, range, pace) => add('roll', i, k, x, { range, pace })
const slide = (i, k, range, pace) => add('slide', i, k, 0, { range, pace, n: 3, h: 1.8 })
const drop = (i, k, x) => add('drop', i, k, x, { h: 2.7, n: 2 })
wall(0, 17, 0, 1, 0.9)
wall(0, 17, 1.5, 2)
wall(0, 28, -2.5, 2, 0.9)
roll(1, 11, -0.5, 2.4, 1.85)
wall(1, 27, 1.5, 4)
wall(2, 12, 3, 2)
wall(2, 26, -2.5, 2, 0.9)
wall(2, 38, 1, 2)
roll(3, 10, 0, 2.5, 2)
slide(3, 26, 2.6, 1.7)
roll(3, 40, 0, 2.4, 2.45)
wall(4, 9, 1.5, 4)
wall(4, 24, -1.5, 4)
roll(4, 39, 0, 2.6, 2.5)
wall(4, 50, 0, 5, 0.9)
for (let i = 5; i <= 14; i++) {
  switch (i) {
    case 5:
      drop(i, 11, 0)
      roll(i, 30, 0, 2, 2)
      wall(i, 44, 1, 3)
      break
    case 6:
      wall(i, 14, -3, 2)
      drop(i, 24, 1.5)
      wall(i, 36, 0.5, 2)
      roll(i, 46, 0, 2, 2.25)
      break
    case 7:
      wall(i, 12, 2, 1, 0.9)
      wall(i, 20, -3, 2)
      wall(i, 33, 3, 2)
      slide(i, 46, 2.4, 2.3)
      break
    case 8:
      slide(i, 9, 2.8, 1.7)
      drop(i, 25, 1.5)
      slide(i, 34, 2.8, 2.1)
      roll(i, 48, 0, 2.6, 2)
      break
    case 9:
      wall(i, 11, -1, 5)
      roll(i, 26, 0, 2, 2.3)
      wall(i, 44, 0.5, 4, 0.9)
      drop(i, 50, -1)
      break
    case 10:
      roll(i, 8, 0, 2.3, 2.2)
      roll(i, 21, -0.5, 2.3, 2.5)
      wall(i, 35, 1, 5)
      slide(i, 48, 2.65, 2)
      break
    case 11:
      wall(i, 12, 2, 3)
      drop(i, 25, -2)
      roll(i, 40, 0, 2, 1.92)
      wall(i, 54, 2, 3, 0.9)
      break
    case 12:
      roll(i, 9, 0, 2, 2.45)
      wall(i, 18, 1, 3, 0.9)
      wall(i, 30, -1, 3, 0.9)
      drop(i, 44, 0)
      slide(i, 53, 2.7, 2)
      break
    case 13:
      wall(i, 16, -2, 3)
      roll(i, 26, 0, 2.5, 2.5)
      wall(i, 41, 2, 3)
      wall(i, 47, -2, 3, 0.9)
      slide(i, 59, 2.6, 2.32)
      break
    case 14:
      slide(i, 11, 2.8, 2.1)
      drop(i, 25, -1)
      wall(i, 32, 1.5, 4)
      roll(i, 46, 0, 1.9, 2.35)
      wall(i, 54, -0.5, 4, 0.9)
      slide(i, 68, 2.6, 2.5)
      break
  }
}

for (const [i, strikes] of [
  [
    4,
    [
      [11, 1],
      [19, 1.5],
      [28, -1],
      [37, -1],
      [48, -1],
    ],
  ],
  [
    9,
    [
      [13, -1],
      [21, 2],
      [31, -2],
      [41, 2],
      [50, -1],
      [58, -1],
    ],
  ],
  [
    14,
    [
      [9, -1],
      [16, -2],
      [23, 0],
      [34, 1],
      [40, 1],
      [49, -1],
      [58, -1],
      [68, -1],
    ],
  ],
]) {
  for (const [k, x] of strikes) add('strike', i, k, x, { n: 2, h: 0.73 })
}
for (const h of hazards) {
  if (h.i >= 5 && h.type === 'wall' && h.h < 1) h.type = 'spindle'
  if (h.i >= 6 && (h.type === 'slide' || h.type === 'wall') && h.h > 1) h.type = 'rotor'
}
for (const coin of sweets)
  if (hazards.some((h) => h.s === coin.s && h.type === 'wall' && Math.abs(h.x - coin.x) < h.n * 0.5))
    coin.x = terrain[coin.s].mid + hSign(coin.s) * Math.min(terrain[coin.s].half, 2)
function hSign(s) {
  return hazards.find((h) => h.s === s).x > terrain[s].mid ? -1 : 1
}
for (const h of hazards) {
  h.cx = h.x
  h.y = 0
}
export function animateHazards(time) {
  for (const h of hazards) {
    if (h.range) h.cx = h.x + Math.sin(time * h.pace + h.s * 0.61) * h.range
    if (h.type === 'drop') h.y = clamp((Math.sin(time * 2.32 + h.s * 0.842) + 0.1) * 7.5, 0, 4)
  }
}
export function at(x, s) {
  const row = terrain[Math.round(s)]
  if (!row || row.skip) return null
  for (const key of row.keys) if (Math.abs(key.x - x) <= key.width * 0.5) return key
  return null
}

for (let i = 0; i < 6; i++) {
  const s = starts.at(-1) + i
  terrain[s] = {
    ...terrain[starts[1]],
    i: 14,
    s,
    keys: terrain[starts[1]].keys.map((k) => ({ ...k, s })),
  }
}

const gaps = []
for (const row of terrain) {
  if (!row.skip || terrain[row.s - 1].skip) continue
  let end = row.s + 1
  while (terrain[end].skip) end++
  const start = terrain[row.s - 1],
    destination = terrain[end]
  const gap = { lip: row.s - 0.5, end: end - 0.5, stage: row.i }
  start.takeoff = destination.landing = gap
  gaps.push(gap)
}
export function ahead(p) {
  if (p.belt) return
  return gaps.find((g) => g.stage === p.stage && g.end > p.s - 0.6 && g.lip < p.s + 14)
}
