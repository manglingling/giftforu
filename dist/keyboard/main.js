import { tick } from './controls.js'
import { load } from './load.js'
import { touchControls } from './touch.js'
import { names, starts, stageSize, clamp, ahead } from './course.js'
import { game, initial, gain, level, trailColors } from './simulation.js'
import { sound } from './audio.js'

const $ = (id) => document.getElementById(id)
const session = window.frameElement?.giftRun
const u = { ...initial(), race: false, limit: session?.layout.limit ?? 100 }
u.revives = session?.layout.revives ?? u.revives
const held = new Set()
let render, sim, p, recenter = true, noticeUntil = 0, popUntil = 0, popStamp = -1
let frozen = false, jump = false, settling = false
const music = sound(u)
const timeText = (n) => n.toFixed(2) + ' s'
function message(str, duration = 1.2) {
  label('notice', str)
  noticeUntil = (sim?.time || 0) + duration
}
function fx(name, val) {
  if (name === 'reset') {
    recenter = true
    popUntil = 0
    return
  }
  music.event(name, val, p.key)
  const t = sim.time
  const burst = (color, n, power = 1) => render.burst(p.x, p.y + 0.26, -p.s, color, n, power)
  switch (name) {
    case 'sweet':
      burst(0xffce55, u.less ? 2 : 10, 0.72)
      break
    case 'thud':
    case 'land':
      if (!u.less) burst(0xffe788, 13, 0.79)
      break
    case 'level':
      if (t > noticeUntil - 0.3 && !sim.training) message('等级 ' + val, 0.83)
      if (!u.less) burst(0xffefa9, 16)
      break
    case 'trail':
      render.burst(p.x, p.y + 0.267, -p.s, trailColors[u.trail], 1 + u.trail, 0.48)
      break
    case 'step':
      if ((t > popStamp + 0.58 || val > gain(u)) && !u.less) {
        popStamp = t
        popUntil = t + 0.49
        $('pop').textContent = '+' + val
      }
      break
    case 'win':
      message('通过第 ' + (val.i + 1) + ' 关  ·  ' + timeText(val.runTime), 1.6)
      if (!u.less) {
        burst(0xffa842, 56, 2)
        burst(0xff6f83, 27, 2.5)
      }
      break
    case 'gameover':
    case 'complete':
      queueMicrotask(settle)
      break
    case 'lose':
      message(u.revives ? '即将复活 · 复活后剩余 ' + (u.revives - 1) + ' 次' : '没有复活机会了，正在结算', p.crash.duration - 0.08)
      if (!u.less && !p.crash.drop) burst(0xffb043, 26, 1.43)
      break
  }
}
function clearInput() {
  held.clear()
  jump = false
  touch.reset()
}
function startJump() {
  if (sim && !frozen) {
    music.wake()
    jump = true
  }
}
const touch = touchControls(() => !!sim && !frozen, () => music.wake(), startJump)
const controls = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'])
window.addEventListener('keydown', e => {
  if (!sim || frozen || e.ctrlKey || e.altKey || e.metaKey || !controls.has(e.code)) return
  e.preventDefault()
  if (e.repeat) return
  music.wake()
  if (e.code === 'Space') jump = true
  held.add(e.code)
})
window.addEventListener('keyup', e => held.delete(e.code))
window.addEventListener('blur', clearInput)
document.addEventListener('visibilitychange', () => {
  clearInput()
  if (document.hidden) void flush()
})
function label(id, value) {
  const node = $(id)
  if (node.textContent !== String(value)) node.textContent = value
}
function hud() {
  const t = sim.time,
    [l, xp] = level(u)
  label('speed', u.speed)
  label('record', session.preview ? '管理员试玩' :
    '最高 ' + session.best + '  ·  本局星砂 +' + Math.max(0, u.speed - session.best))
  label('level', '等级 ' + l)
  $('exp').style.width = xp * 100 + '%'
  label('stage', '第 ' + (p.stage + 1) + ' 关')
  label('name', names[p.stage])
  label('revives', u.revives)
  $('done').style.width = clamp(((p.s - starts[p.stage]) / stageSize[p.stage]) * 100, 0, 100) + '%'
  const progress = Math.round(parseFloat($('done').style.width))
  if (+$('road').getAttribute('aria-valuenow') !== progress)
    $('road').setAttribute('aria-valuenow', progress)
  const frame = u.less
    ? 16
    : !p.ground
      ? 22 + (p.vy < 0 ? 1 : 0)
      : Math.hypot(p.vx, p.vs) < 0.15
        ? 16
        : Math.floor((p.strides % 2) * 8)
  $('mini').style.backgroundPosition = ((frame % 8) * 100) / 7 + '% ' + Math.floor(frame / 8) * 50 + '%'
  $('hint').classList.toggle('hide', !p.fresh)
  const gap = ahead(p)
  const cue =
    gap &&
    !p.loss &&
    p.ground &&
    p.vs > 0 &&
    gap.lip >= p.s &&
    gap.lip - p.s < Math.min(0.53 * p.vs, Math.max(1.42, 0.71 * p.vs - (gap.end - gap.lip) - 0.22))
  $('hop').classList.toggle('cue', !!cue)
  if (cue) message('跳跃', 0.09)
  else if (p.chase > 0 && !p.loss && p.s - starts[p.stage] - p.chase < 7)
    message('快跑，风暴来了！', 0.1)
  $('notice').style.opacity = t < noticeUntil ? 1 : 0
  $('fade').style.opacity =
    p.crash && u.revives && !u.less ? clamp((p.crash.age - p.crash.duration + 0.21) * 5.4, 0, 1) : 0
  $('pop').style.opacity = t < popUntil ? 1 : 0
  if (t < popUntil)
    $('pop').style.transform = 'translateY(' + Math.round((popUntil - t) * 72 - 36) + 'px)'
}

let commands = [], pending = null, sending = null, queued = 0
let start = session?.layout.ticks ?? 0
function remember() {
  session.save({ start, pending, commands })
}
function restoreInputs() {
  const old = session.saved
  if (!old || !Array.isArray(old.commands)) return
  if (old.start === start) pending = old.pending
  else if (old.start + (old.pending?.count ?? 0) !== start) return
  commands = old.commands
  for (const [count, x, y, flags] of [...(pending?.commands ?? []), ...commands]) {
    if (!Number.isInteger(count) || count < 1 || count > 1200) throw Error('Invalid save')
    for (let i = 0; i < count && !sim.ended; i++) tick(sim, x, y, flags)
  }
  queued = commands.reduce((n, command) => n + command[0], 0)
}
function flush() {
  if (sending) return sending
  if (!pending && !queued) return Promise.resolve(true)
  if (!pending) {
    pending = { start, commands, count: queued }
    commands = []
    queued = 0
    remember()
  }
  sending = session.checkpoint(pending).then(result => {
    start = result.ticks
    pending = null
    remember()
    return true
  }).catch(error => {
    if (error.code === 'errGameReplaced' || error.code === 'errGameSkipped') {
      window.parent.location.reload()
    }
    if (settling || queued >= 1200) {
      frozen = true
      $('settle').textContent = '重试结算'
      $('record').textContent = error.message
    }
    return false
  }).finally(() => { sending = null })
  return sending
}
async function settle() {
  if (settling || !sim) return
  settling = frozen = true
  clearInput()
  $('settle').textContent = '结算中'
  while (pending || queued) {
    if (!await flush()) { settling = false; return }
  }
  session.finish({ start, commands: [] })
}
$('settle').onclick = settle
window.addEventListener('pagehide', () => { if (sim) remember() })

function step() {
  const pressed = (key, arrow) => held.has(key) || held.has(arrow)
  const x = Math.round(100 * ((pressed('KeyD', 'ArrowRight') || Math.max(0, touch.axes.x)) -
    (pressed('KeyA', 'ArrowLeft') || Math.max(0, -touch.axes.x))))
  const y = Math.round(100 * ((pressed('KeyW', 'ArrowUp') || Math.max(0, touch.axes.y)) -
    (pressed('KeyS', 'ArrowDown') || Math.max(0, -touch.axes.y))))
  if (p.fresh && !x && !y && !jump) return
  const flags = Number(jump) + (pressed('ShiftLeft', 'ShiftRight') ? 2 : 0)
  jump = false
  const last = commands.at(-1)
  if (last && last[1] === x && last[2] === y && last[3] === flags) last[0]++
  else commands.push([1, x, y, flags])
  const wasFalling = Boolean(p.loss)
  tick(sim, x, y, flags)
  queued++
  if (wasFalling !== Boolean(p.loss)) {
    // Save the collision as well as the respawn, even if another batch is in flight.
    remember()
    if (sending) void sending.then(ok => { if (ok) void flush() })
    else void flush()
  } else {
    if (queued % 60 === 0) remember()
    if (queued % 300 === 0) void flush()
  }
}

let loadFailed = false
function showProgress(percent, status) {
  if (loadFailed) return
  label('load-status', status)
  const value = String(Math.floor(percent))
  if ($('load-track').getAttribute('aria-valuenow') === value) return
  $('load-track').setAttribute('aria-valuenow', value)
  label('load-percent', value + '%')
  $('load-fill').style.width = value + '%'
}
function ready() {
  showProgress(100, '赛道已就绪')
  requestAnimationFrame(() => { $('loading').hidden = true })
}
async function main() {
  if (!session) throw Error('请从集市小游戏列表进入。')
  // Weight the two streamed packs and completed textures separately from GPU setup.
  const parts = { mesh: 0, pcm: 0, maps: 0 }
  function progress(key, ratio) {
    parts[key] = ratio
    showProgress(2 + parts.mesh * 42 + parts.pcm * 16 + parts.maps * 28,
      parts.mesh < 1 || parts.pcm < 1 ? '正在加载模型和音效…' : '正在准备场景纹理…')
  }
  showProgress(2, '正在加载模型和音效…')
  const [, scene] = await Promise.all([
    load(progress),
    import('./view.js').then(async module => ({
      view: module.view, maps: await module.loadMaps(ratio => progress('maps', ratio)),
    })),
    document.fonts.load('600 110px Dm'), document.fonts.load('550 30px Fraunces'),
  ])
  showProgress(90, '正在构建云端赛道…')
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  render = scene.view(scene.maps)
  showProgress(96, '正在绘制首帧…')
  sim = game(u, fx)
  sim.restore(session.layout.state)
  p = sim.p
  restoreInputs()
  if (sim.ended) {
    ready()
    hud()
    void settle()
    return
  }
  window.focus()
  let last = performance.now(), accumulator = 0, firstFrame = true
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.15)
    last = now
    music.update(p, frozen || document.hidden)
    if (!frozen && !document.hidden) {
      accumulator += dt
      while (accumulator >= 1 / 60 && queued < 1200 && !sim.ended) {
        step()
        accumulator -= 1 / 60
      }
      if (queued >= 1200) {
        accumulator = 0
        void flush()
      }
      try {
        render.draw(p, sim.time, dt, u, recenter, sim.rival())
      } catch (error) {
        if (!firstFrame) throw error
        return loadingError(error)
      }
      if (firstFrame) {
        firstFrame = false
        ready()
      }
      recenter = false
      hud()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
function loadingError(error) {
  loadFailed = true
  console.error(error)
  const loading = $('loading')
  $('load-status').textContent = !session ? error.message : /WebGL/i.test(error.message)
    ? '请使用已启用硬件加速、支持 WebGL 2 的浏览器。' : '赛道载入失败，请重试。'
  const retry = loading.querySelector('button')
  retry.hidden = false
  retry.onclick = () => window.parent.location.reload()
}
main().catch(loadingError)
