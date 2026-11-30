/**
 * Neovide-style cursor smear. Each corner of the block glides to its new spot on its own clock:
 * corners facing the direction of travel arrive fast, trailing corners take longer, so the block
 * stretches into a short trail and snaps back into a cell. Same idea and defaults as Neovide's
 * `cursor_animation_length` (0.15s) and `cursor_trail_size` (0.8).
 */

export interface Point {
  x: number
  y: number
}
export interface Box {
  left: number
  top: number
  width: number
  height: number
}

export const ANIMATION_MS = 150
export const TRAIL = 0.8

const corners = (b: Box): Point[] => [
  { x: b.left, y: b.top },
  { x: b.left + b.width, y: b.top },
  { x: b.left + b.width, y: b.top + b.height },
  { x: b.left, y: b.top + b.height },
]

interface CornerTween {
  from: Point
  to: Point
  duration: number
}

const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Plans one move: per-corner durations from how much each corner faces the direction of travel. */
export function planSmear(from: Point[], to: Box, animationMs = ANIMATION_MS, trail = TRAIL): CornerTween[] {
  const target = corners(to)
  const center = { x: to.left + to.width / 2, y: to.top + to.height / 2 }
  const fromCenter = from.reduce((a, p) => ({ x: a.x + p.x / 4, y: a.y + p.y / 4 }), { x: 0, y: 0 })
  const dx = center.x - fromCenter.x
  const dy = center.y - fromCenter.y
  const len = Math.hypot(dx, dy) || 1
  return target.map((t, i) => {
    const rx = t.x - center.x
    const ry = t.y - center.y
    const rlen = Math.hypot(rx, ry) || 1
    // +1 when the corner points where we are going, -1 when it points back
    const facing = (rx * dx + ry * dy) / (rlen * len)
    const duration = animationMs * (1 - trail * ((facing + 1) / 2))
    return { from: from[i], to: t, duration: Math.max(duration, 1) }
  })
}

/** Corner positions `elapsed` ms into a move. */
export function smearAt(plan: CornerTween[], elapsed: number): { points: Point[]; done: boolean } {
  let done = true
  const points = plan.map(({ from, to, duration }) => {
    const t = Math.min(1, elapsed / duration)
    if (t < 1) done = false
    const k = easeOut(t)
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
  })
  return { points, done }
}

export const boxCorners = corners
