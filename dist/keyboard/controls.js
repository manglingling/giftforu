// Replay the same fixed steps in the browser and the server's score verifier.
export function tick(sim, x, y, flags) {
  if (flags & 1) sim.jump()
  sim.advance(1 / 60, {
    right: Math.max(0, x / 100), left: Math.max(0, -x / 100),
    up: Math.max(0, y / 100), down: Math.max(0, -y / 100),
    slow: Boolean(flags & 2),
  })
}
