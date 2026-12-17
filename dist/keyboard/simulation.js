import {
  starts,
  stageSize,
  terrain,
  hazards,
  sweets,
  animateHazards,
  at,
  clamp,
  ahead,
} from './course.js'
export const initial = () => ({
  speed: 0,
  wins: 0,
  stage: 0,
  unlocked: 0,
  step: 0,
  trail: 0,
  aura: 0,
  rebirth: 0,
  best: [],
  ghosts: [],
  race: true,
  sound: true,
  effects: true,
  music: 55,
  keys: 32,
  less: !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  limit: 100,
  revives: 3,
  exhausted: false,
  auto: false,
  times: 0,
})
export const trailColors = [0xffc35e, 0xff6392, 0x71ffdb, 0xddacff]
export const gain = (u) => (u.step + 1) * (u.rebirth + 1) * (1 + u.trail + u.aura)
export function level(u) {
  let x = u.speed,
    i = 1
  while (i < 100 && x >= i * 5 + 10) {
    x -= i * 5 + 10
    i++
  }
  return [i, i === 100 ? 1 : x / (i * 5 + 10)]
}
export function maximum(u) {
  let [l, f] = level(u)
  return Math.min(9.8, 3.95 + 0.53 * (l - 1 + f) + Math.sqrt(u.speed) * 0.053)
}
export function game(u, notify = () => {}) {
  let p = {},
    lastKey = null,
    buffer = 0,
    coyote = 0,
    furthest = starts[u.stage],
    t = 0,
    training = false,
    fallDelay = 0,
    runTime = 0,
    started = false,
    trail = 0
  let recording = []

  function sample() {
    if (!started || runTime > 120 || p.loss) return
    if (recording.length / 3 <= runTime * 16)
      recording.push(
        Math.round(p.x * 100),
        Math.round(p.y * 100),
        Math.round((p.s - starts[p.stage]) * 100),
      )
  }
  function rival() {
    const track = u.ghosts[p.stage],
      f = runTime * 16
    if (!u.race || !track || !started || f >= track.length / 3 - 1 || training || p.loss) return
    const a = Math.floor(f),
      b = a * 3
    const read = (i) => (track[b + i] + (track[b + 3 + i] - track[b + i]) * (f - a)) * 0.01
    return {
      x: read(0),
      y: read(1),
      s: starts[p.stage] + read(2),
      vs: (track[b + 5] - track[b + 2]) * 0.16,
      vx: (track[b + 3] - track[b]) * 0.16,
      ground: read(1) < 0.08,
    }
  }
  function reset(i = u.stage, reviving = false) {
    recording = []
    i = clamp(i, 0, 14)
    Object.assign(p, {
      x: 0,
      y: 0,
      s: starts[i],
      vx: 0,
      vy: 0,
      vs: 0,
      stage: i,
      ground: true,
      fresh: true,
      loss: '',
      chase: 0,
      cleared: false,
      struck: null,
      key: null,
      belt: 0,
      strides: 0,
      phaseLen: 0.72,
      landed: -5,
      crash: null,
      contact: null,
      carry: 0,
      openS: null,
      openX: null,
    })
    if (!reviving) for (const b of sweets) if (b.i === i) b.taken = false
    for (let r = starts[i] - 2; r < starts[i + 1]; r++)
      for (let k of terrain[r]?.keys || []) {
        k.hit = -10
      }
    training = false
    u.stage = i
    lastKey = null
    buffer = 0
    coyote = 0.11
    trail = 0
    runTime = 0
    started = false
    fallDelay = 0
    notify('reset', i)
  }
  reset()
  function jump() {
    buffer = 0.196
  }
  function earn(n) {
    const old = level(u)[0]
    u.speed += n
    notify('step', n)
    const now = level(u)[0]
    if (now !== old) notify('level', now)
  }
  function plant(dist, speed, key, impact = false) {
    if (!speed && !impact) return
    p.phaseLen = 0.48 + 0.106 * speed
    let was = Math.floor(p.strides)
    if (impact) {
      p.strides = was + 1
      p.landed = t
    } else p.strides += dist / p.phaseLen
    if (p.strides >= was + 1) {
      p.contact = key
      if (key) {
        key.touchX = p.x - key.x
        if (impact || t - key.hit > 0.083) key.hit = t
      }
      notify(impact ? 'land' : 'foot', key)
    }
  }
  function lose(why, obstacle) {
    if (p.loss) return
    p.loss = why
    const drop = why === 'Missed the keys',
      targetS = p.openS ?? Math.round(p.s),
      row = terrain[targetS]
    const dir = Math.sign(p.x - (obstacle?.cx ?? 0)) || Math.sign(p.vx) || 1
    const side = drop && row && !row.skip && Math.abs((p.openX ?? p.x) - row.mid) > row.half + 0.49
    fallDelay = drop ? 1.28 : 1.34
    const s0 = p.s
    const kick = obstacle?.type === 'roll' ? 0.71 : 0.33
    const floor = at(p.x + kick * dir, s0 - 1.21)
    p.crash = {
      drop,
      side,
      targetS,
      targetX: row?.split ? row.mid : (p.openX ?? p.x),
      age: 0,
      duration: fallDelay,
      x: p.x,
      s: p.s,
      y: p.y,
      dir,
      back: floor ? 1.21 : 0.46,
      kick: floor ? kick : 0,
      forward: clamp(p.vs * 0.084, -0.28, 0.28),
      tilt: Math.atan2(-p.vx, p.vs),
      speed: Math.abs(p.vy),
      bounced: false,
    }
    p.key = null
    p.contact = null
    p.vs = p.vx = 0
    p.ground = false
    notify('lose', why)
  }
  function win() {
    const i = p.stage
    let reward = (Math.floor(i / 5) + 1) * (1 + (i % 5))
    const best = u.best[i]
    if (!best || runTime < best) {
      u.best[i] = runTime
      u.ghosts[i] = runTime <= 120 ? recording : null
    }
    recording = []
    u.wins += reward
    const report = { i, reward, runTime, record: !!best && best > runTime }
    if (i === 14) {
      u.times++
      u.stage = 14
      reset(14)
      notify('complete', report)
      return
    }
    u.stage = p.stage = i + 1
    u.unlocked = Math.max(i + 1, u.unlocked)
    p.chase = 0
    p.cleared = false
    p.struck = null
    runTime = 0
    started = true
    for (const b of sweets) if (b.i === i + 1) b.taken = false
    for (let r = starts[i + 1]; r < starts[i + 2]; r++)
      for (let k of terrain[r].keys) {
        k.hit = -10
      }
    notify('win', report)
  }
  function train(yes) {
    p.belt = 0
    training = yes
    p.fresh = !yes
    p.vx = 0
    p.vs = 0
  }
  function step(dt, input) {
    if (u.exhausted || u.times) return
    t += dt
    animateHazards(t)
    if (p.loss) {
      const c = p.crash
      const a = (c.age += dt)
      if (c.drop) {
        p.y = c.y - Math.min(1.64, c.speed * 0.19) * a - 6.5 * a * a
        p.x =
          c.x +
          (c.side ? c.dir * 1.25 * (1 - Math.exp(-3 * a)) : (c.targetX - c.x) * (1 - Math.exp(-14 * a)))
        p.s = c.s + (c.side ? c.forward * a : (c.targetS - c.s) * (1 - Math.exp(-14 * a)))
      } else {
        const f = clamp((a - 0.046) / 0.6, 0, 1)
        p.s = c.s - c.back * (1 - (1 - f) ** 2)
        p.x = c.x + c.kick * (1 - (1 - f) ** 2)
        p.y = c.y * (1 - f) + 3.18 * f * (1 - f)
        if (f === 1) {
          if (!c.bounced) {
            c.bounced = true
            const landing = at(p.x, p.s)
            if (landing) landing.hit = t
            notify('thud')
          }
          const rebound = clamp((a - 0.646) / 0.245, 0, 1)
          p.y = 0.544 * rebound * (1 - rebound)
        }
      }
      fallDelay -= dt
      if (fallDelay <= 0) {
        if (u.revives > 0) {
          u.revives--
          reset(u.stage, true)
        } else {
          u.exhausted = true
          notify('gameover')
        }
      }
      return
    }
    const k = starts[p.stage],
      length = stageSize[p.stage],
      rels = p.s - k
    const sx = +input.right - +input.left,
      sw = +input.up - +input.down
    const v = ((maximum(u) * u.limit) / 100) * (input.slow ? 0.48 : 1)
    if (training) {
      p.vs = v
      plant(v * dt, v, at(0, k))
      p.belt += dt * v
      return
    }
    if (sw || sx || buffer > 0) {
      p.fresh = false
      started = true
    }
    if (started) runTime += dt
    sample()
    const z = u.auto && started ? (input.down ? 0 : 1) : sw
    const mag = Math.max(Math.hypot(sx, z), 1)
    const approach = (x, w) => x + clamp(w - x, -dt * 58, dt * 58)
    p.vx = approach(p.vx, (v * sx) / mag)
    p.vs = approach(p.vs, (v * z) / mag)
    if (p.ground) coyote = 0.18
    else coyote -= dt
    if (buffer > 0 && coyote > 0) {
      if (p.y < 0) {
        p.y = 0
        p.openS = p.openX = null
      }
      const gap = ahead(p)

      if (gap && gap.lip - p.s < 1.52 && p.vs > 0) p.carry = clamp((gap.end - p.s + 0.21) / 0.7, 0, 5.3)
      p.vy = 8.14
      p.ground = false
      coyote = buffer = 0
      notify('jump')
    }
    buffer -= dt
    if (!p.ground && p.carry && z > 0) p.vs = Math.max(p.vs, p.carry)
    p.s += p.vs * dt
    p.x += p.vx * dt
    if (p.s < k - 0.35) {
      p.s = k - 0.35
      p.vs = 0
    }
    let key = at(p.x, p.s)
    let prevY = p.y
    p.vy -= dt * 21.5
    p.y += dt * p.vy
    const land = key && p.vy <= 0 && p.y <= 0.001 && prevY >= -0.035
    if (
      !key &&
      p.vs > 0 &&
      p.vy < -5 &&
      prevY >= -0.035 &&
      p.y < 0.001 &&
      terrain[Math.round(p.s)]?.skip
    ) {
      const landing = at(p.x, p.s + 0.235)
      if (landing) {
        p.s = landing.s - 0.491
        key = landing
      }
    }
    if (!key && p.y < 0.02 && prevY >= -0.04 && p.openS === null) {
      p.openS = Math.round(p.s)
      p.openX = p.x
    }
    if (land) {
      p.carry = 0
      p.openS = p.openX = null
      const impact = !p.ground
      p.y = p.vy = 0
      p.ground = true
      p.key = key
      const distance = Math.hypot(p.vx, p.vs) * dt
      if (key !== lastKey || impact) {
        if (!p.fresh) {
          key.hit = t
          key.touchX = p.x - key.x
        }
        lastKey = key
      }
      plant(distance, distance / dt, key, impact)
    } else {
      p.ground = false
      p.key = null
      lastKey = null
    }
    if (p.y < -0.235 && coyote <= 0) {
      lose('Missed the keys')
      return
    }
    // Course coordinates are continuous across arches. Footsteps, landings and
    // retries must never pay for the same stretch of keyboard twice.
    const advancing = p.vs > 0 && p.s > furthest && p.y >= 0
    if (advancing) {
      const steps = Math.floor(p.s / 0.68) - Math.floor(furthest / 0.68)
      furthest = p.s
      if (steps > 0) earn(steps * gain(u))
    }
    if (p.s >= k + length - 0.05 && p.y >= -0.01 && Math.abs(p.x) < 3.57) {
      win()
      return
    }
    if (p.s > k + length + 0.02) {
      lose('Aim for the arch')
      return
    }
    for (const h of hazards) {
      if (h.i !== p.stage || Math.abs(p.s - h.s) > 1.1) continue
      const dx = Math.abs(p.x - h.cx),
        ds = Math.abs(p.s - h.s)
      if (h.type === 'roll') {
        const r = Math.hypot(dx, ds, Math.max(0, p.y + 0.13 - 0.65))
        if (r < 0.838) {
          lose('Peppermint collision', h)
          return
        }
      } else if (ds < 0.548 && dx < h.n * 0.5 + 0.135 && p.y < h.h + h.y - 0.022 && p.y + 1.14 > h.y) {
        lose(
          {
            strike: 'Jump or dodge the strike',
            spindle: 'Jump over the roll',
            rotor: 'Dodge the wheels',
          }[h.type] || (h.h > 1 ? 'Dodge the chocolate' : 'Jump over the chocolate'),
          h,
        )
        return
      }
    }
    if (advancing) for (const b of sweets) {
      if (
        b.i === p.stage &&
        !b.taken &&
        Math.abs(p.s - b.s) < 0.44 &&
        Math.abs(p.x - b.x) < 0.555 &&
        p.y < 0.95
      ) {
        b.taken = true
        earn(gain(u) * 3)
        notify('sweet', b)
      }
    }
    if (!u.less && (p.vs > 1.8 || Math.abs(p.vx) > 1.8)) {
      trail -= dt
      if (trail <= 0) {
        trail = 0.06
        notify('trail')
      }
    }
    if (p.stage % 5 === 4 && started) {
      const mark = length - (p.s - k)
      if (mark < 6.8 && !p.cleared) {
        p.cleared = true
        notify('defeat')
      }
      for (const h of hazards) {
        if (
          h.i === p.stage &&
          h.type === 'strike' &&
          p.s > h.s - 1.15 &&
          p.s < h.s &&
          p.struck !== h.s
        ) {
          p.struck = h.s
          notify('strike', h.cx - p.x)
        }
      }
      p.chase = Math.max(0, (runTime - 2.4) * (2.52 + p.stage * 0.134))
      if (p.chase > 0 && p.chase >= rels + 0.1) lose('The storm caught up')
    }
  }
  // Only simulation state crosses a save boundary. Meshes and key references are local.
  function snapshot() {
    const { key, contact, ...player } = p
    return {
      player, speed: u.speed, wins: u.wins, times: u.times,
      revives: u.revives, exhausted: u.exhausted, furthest,
      buffer, coyote, t, fallDelay, runTime, started, trail,
      taken: sweets.filter(b => b.i === p.stage && b.taken).map(b => sweets.indexOf(b)),
    }
  }
  function restore(saved) {
    if (!saved) return
    Object.assign(p, saved.player)
    Object.assign(u, { stage: p.stage, speed: saved.speed, wins: saved.wins, times: saved.times })
    u.revives = saved.revives ?? u.revives
    u.exhausted = saved.exhausted ?? false
    furthest = saved.furthest ?? Math.max(starts[p.stage], p.s)
    ;({ buffer, coyote, t, fallDelay, runTime, started, trail } = saved)
    for (const index of saved.taken) sweets[index].taken = true
    if (p.ground) lastKey = p.key = at(p.x, p.s)
    animateHazards(t)
  }
  function advance(seconds, input) {
    const count = Math.max(1, Math.ceil(seconds * 120))
    for (let j = 0; j < count; j++) step(seconds / count, input)
  }
  return {
    p,
    snapshot,
    restore,
    rival,
    advance,
    reset,
    jump,
    train,
    get ended() {
      return Boolean(u.times || u.exhausted)
    },
    get time() {
      return t
    },
    get timer() {
      return runTime
    },
    get training() {
      return training
    },
  }
}
