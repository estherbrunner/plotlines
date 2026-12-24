import { LANE, VERGE, WIDENINGS } from './streets.ts'

/** from the front of a plot to its building: a street widened as often as possible still leaves a pavement's width */
export const FRONT = LANE * WIDENINGS - VERGE + 1.5
/** to the plot's other sides */
const GAP = .6

/** middle of a building, half its width along the street and half its depth, as vectors */
export interface Footprint { x: number; y: number; u: [number, number]; w: [number, number] }

/**
 * A rectangle square to the street, FRONT metres behind the front of its plot, that covers `share` of it, or as much as fits.
 * `q` holds the plot's corners x, y: two at the street, then the two at the back.
 */
export const footprint = (q: ArrayLike<number>, share: number): Footprint => {
  const ex = q[2] - q[0], ey = q[3] - q[1], wide = Math.hypot(ex, ey) || 1, ux = ex / wide, uy = ey / wide
  // the back lies to one side of the street or the other
  const turn = (q[4] + q[6] - q[0] - q[2]) * -uy + (q[5] + q[7] - q[1] - q[3]) * ux < 0 ? -1 : 1, nx = -uy * turn, ny = ux * turn
  const a = [0, 2, 4, 6].map(k => (q[k] - q[0]) * ux + (q[k + 1] - q[1]) * uy), d = [0, 2, 4, 6].map(k => (q[k] - q[0]) * nx + (q[k + 1] - q[1]) * ny)
  /** from where to where the plot reaches along the street, `y` metres behind it */
  const slice = (y: number) => {
    let lo = 1e9, hi = -1e9
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; if (y < Math.min(d[k], d[n]) || y > Math.max(d[k], d[n]) || d[k] === d[n]) continue; const x = a[k] + (a[n] - a[k]) * (y - d[k]) / (d[n] - d[k]); lo = Math.min(lo, x); hi = Math.max(hi, x) }
    return [lo, hi]
  }
  let area = 0
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; area += (a[k] * d[n] - a[n] * d[k]) / 2 }
  area = Math.abs(area) * share
  // as deep as it would be in the shape of its plot, and otherwise the depth that comes closest to the area
  const usual = Math.sqrt(share) * (d[2] + d[3]) / 2, back = Math.max(d[2], d[3]) - GAP - FRONT, [l0, r0] = slice(FRONT)
  let best = { score: -1e9, x: (l0 + r0) / 2, wide: 2, deep: 2 }
  for (let deep = 3; deep <= back; deep += .5) {
    // a plot has no hollows, so what holds the four corners holds the whole building
    const [l1, r1] = slice(FRONT + deep + GAP), left = Math.max(l0, l1) + GAP, right = Math.min(r0, r1) - GAP
    if (right - left < 3) continue
    const w = Math.min(right - left, area / deep), score = w * deep - Math.abs(deep - usual) * area * .004
    if (score > best.score) best = { score, x: (left + right) / 2, wide: w, deep }
  }
  const y = FRONT + best.deep / 2
  return { x: q[0] + ux * best.x + nx * y, y: q[1] + uy * best.x + ny * y, u: [ux * best.wide / 2, uy * best.wide / 2], w: [nx * best.deep / 2, ny * best.deep / 2] }
}
