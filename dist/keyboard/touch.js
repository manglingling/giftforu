export function touchControls(ready, activate, jump) {
  const byId = (id) => document.getElementById(id)
  const pad = byId('pad'),
    base = byId('joystick'),
    thumb = byId('thumb'),
    hop = byId('hop')
  const axes = { x: 0, y: 0 }
  let steerId = null,
    jumpId = null,
    x = 0,
    y = 0,
    r = 0
  const releaseStick = () => {
    steerId = null
    axes.x = axes.y = 0
    thumb.style.transform = ''
    base.classList.remove('active')
  }
  const releaseJump = () => {
    jumpId = null
    hop.classList.remove('active')
  }
  function steer(e) {
    if (e.pointerId !== steerId) return
    const dx = (e.clientX - x) / r,
      dy = (y - e.clientY) / r
    const length = Math.hypot(dx, dy),
      scale = Math.max(1, length)
    thumb.style.transform = 'translate3d(' + (dx * r) / scale + 'px,' + (-dy * r) / scale + 'px,0)'

    const strength = Math.min(1, Math.max(0, (length - 0.13) / 0.82))
    const u = dx / Math.max(0.001, length),
      v = dy / Math.max(0.001, length)
    axes.x = strength * Math.sign(u) * Math.max(0, (Math.abs(u) - 0.168) / 0.832)
    axes.y = strength * (Math.abs(v) < 0.125 ? 0 : Math.abs(u) < 0.168 ? Math.sign(v) : v)
  }
  pad.onpointerdown = (e) => {
    if (!ready() || e.button !== 0) return
    e.preventDefault()
    const rect = base.getBoundingClientRect()
    if (e.clientX < innerWidth * 0.52 && steerId === null) {
      activate()
      x = rect.left + 0.5 * rect.width
      y = rect.top + 0.5 * rect.height
      r = 0.298 * rect.width
      steerId = e.pointerId
      base.classList.add('active')
      pad.setPointerCapture(steerId)
      steer(e)
    } else if (e.clientX >= innerWidth * 0.52 && jumpId === null) {
      jumpId = e.pointerId
      hop.classList.add('active')
      pad.setPointerCapture(jumpId)
      jump()
    }
  }
  pad.onpointermove = steer
  function release(e) {
    if (e.pointerId === steerId) releaseStick()
    if (e.pointerId === jumpId) releaseJump()
  }
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = release
  hop.onclick = (e) => {
    if (!e.detail && ready()) jump()
  }
  pad.oncontextmenu = (e) => e.preventDefault()
  const reset = () => {
    releaseStick()
    releaseJump()
  }
  window.addEventListener('orientationchange', reset)
  window.matchMedia('(orientation: portrait)').addEventListener?.('change', reset)
  window.addEventListener('blur', reset)
  return { axes, reset }
}
