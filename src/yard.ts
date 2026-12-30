/** The land that belongs to a plot, for the views. A building goes by four corners that lie within it; the rest is garden or yard. */
import { convex, minus } from './parcels.ts'
import { LAND, type Piece } from './blocks.ts'

/** the border of a plot: x, y, side for each corner, and the side from there to the next */
export type Border = Float32Array
/** The ground of a plot with its yard, in shapes without dents, the plot itself first; and the border around it in stretches x0, y0, x1, y1, side (0: the street, 1 to 3 the others), and 1 where the park goes on beyond. */
export interface Yard { pieces: number[][]; edges: number[][] }

/** the plot alone */
export const bare = (q: ArrayLike<number>): Yard => ({ pieces: [Array.from(q)], edges: [0, 1, 2, 3].map(k => [q[k * 2], q[k * 2 + 1], q[(k * 2 + 2) % 8], q[(k * 2 + 3) % 8], k]) })

/** 1 or -1: which way round the corners run */
export const turning = (q: ArrayLike<number>) => { let a = 0; for (let k = 0; k < q.length; k += 2) { const n = (k + 2) % q.length; a += q[k] * q[n + 1] - q[n] * q[k + 1] } return a < 0 ? -1 : 1 }
/** m² within the corners */
export const size = (q: ArrayLike<number>) => { let a = 0; for (let k = 0; k < q.length; k += 2) { const n = (k + 2) % q.length; a += q[k] * q[n + 1] - q[n] * q[k + 1] } return Math.abs(a) / 2 }
/** is a point within a shape without dents? */
export const within = (q: ArrayLike<number>, x: number, y: number) => {
  let s = 0
  for (let k = 0; k < q.length; k += 2) { const n = (k + 2) % q.length, c = (q[n] - q[k]) * (y - q[k + 1]) - (q[n + 1] - q[k + 1]) * (x - q[k]); if (c > 1e-9) { if (s < 0) return false; s = 1 } else if (c < -1e-9) { if (s > 0) return false; s = -1 } }
  return true
}
/** the same border with fewer bends, for what is seen from afar */
export const rough = (b: Border): Border => {
  const n = b.length / 3, keep: number[] = []
  for (let k = 0; k < n; k++) { const h = keep.length ? keep[keep.length - 1] : n - 1, j = (k + 1) % n, x = b[j * 3] - b[h * 3], y = b[j * 3 + 1] - b[h * 3 + 1], l = Math.hypot(x, y) || 1; if (b[h * 3 + 2] !== b[k * 3 + 2] || Math.abs((b[k * 3] - b[h * 3]) * y - (b[k * 3 + 1] - b[h * 3 + 1]) * x) / l > .5) keep.push(k) }
  return keep.length < 3 ? b : Float32Array.from(keep.flatMap(k => [b[k * 3], b[k * 3 + 1], b[k * 3 + 2]]))
}
/** the corners of the border */
export const round = (b: Border) => { const out = new Float32Array(b.length / 3 * 2); for (let k = 0; k * 3 < b.length; k++) { out[k * 2] = b[k * 3]; out[k * 2 + 1] = b[k * 3 + 1] } return out }
/** the land within this border, moved by dx, dy: first what lies between the four corners of `plot`, then the rest */
export const yard = (plot: ArrayLike<number>, border?: Border, dx = 0, dy = 0): Yard => {
  const q = Array.from(plot, (v, i) => v + (i % 2 ? dy : dx))
  if (!border?.length) return bare(q)
  const n = border.length / 3, piece = (c: ArrayLike<number>, step: number): Piece => { const at = Array.from({ length: c.length / step }, (_, k) => [c[k * step], c[k * step + 1]] as const); let a = 0; at.forEach((p, k) => { const o = at[(k + 1) % at.length]; a += p[0] * o[1] - o[0] * p[1] }); if (a < 0) at.reverse(); return { at, by: at.map(() => LAND) } }
  const rest = minus(piece(border, 3), piece(plot, 2)).flatMap(convex).map(p => p.at.flatMap(([x, y]) => [x + dx, y + dy])).filter(p => size(p) > .5)
  return { pieces: [q, ...rest], edges: Array.from({ length: n }, (_, k) => { const j = (k + 1) % n; return [border[k * 3] + dx, border[k * 3 + 1] + dy, border[j * 3] + dx, border[j * 3 + 1] + dy, border[k * 3 + 2]] }) }
}
/** The part of a yard between two lines across, for a section of a long building: `at` measures along the street. */
export const slab = (y: Yard, at: (x: number, y: number) => number, lo: number, hi: number, left: number, right: number): Yard => {
  const cut = (p: number[], keep: (v: number) => number) => {
    const out: number[] = []
    for (let k = 0; k < p.length; k += 2) { const n = (k + 2) % p.length, s = keep(at(p[k], p[k + 1])), t = keep(at(p[n], p[n + 1])); if (s >= 0) out.push(p[k], p[k + 1]); if (s * t < -1e-12) { const f = s / (s - t); out.push(p[k] + (p[n] - p[k]) * f, p[k + 1] + (p[n + 1] - p[k + 1]) * f) } }
    return out
  }
  const out: Yard = { pieces: y.pieces.map(p => cut(cut(p, v => v - lo), v => hi - v)).filter(p => p.length > 4 && size(p) > .02), edges: [] }, ends: [number, number, number][][] = [[], []]
  for (const [a, b, c, d, side] of y.edges) {
    const s = at(a, b), t = at(c, d), on = (v: number) => (v - s) / (t - s), [f, g] = Math.abs(t - s) < 1e-9 ? s >= lo && s <= hi ? [0, 1] : [1, 0] : [Math.max(0, Math.min(on(lo), on(hi))), Math.min(1, Math.max(on(lo), on(hi)))]
    if (g > f) out.edges.push([a + (c - a) * f, b + (d - b) * f, a + (c - a) * g, b + (d - b) * g, side])
    ;[lo, hi].forEach((v, k) => { if (s < v !== t < v) { const h = on(v); ends[k].push([a + (c - a) * h, b + (d - b) * h, 0]) } })
  }
  // where it was cut, the next section begins
  ends.forEach((e, k) => { if (e.length < 2) return; const [x, y] = e[0], far = e.reduce((p, q) => Math.hypot(q[0] - x, q[1] - y) > Math.hypot(p[0] - x, p[1] - y) ? q : p); e.forEach(q => { q[2] = (q[0] - x) * (far[0] - x) + (q[1] - y) * (far[1] - y) }); e.sort((p, q) => p[2] - q[2]); for (let i = 0; i + 1 < e.length; i += 2) out.edges.push([e[i][0], e[i][1], e[i + 1][0], e[i + 1][1], k ? right : left]) })
  return out
}
/** m² of a plot with its yard */
export const extent = (y: Yard) => y.pieces.reduce((s, p) => s + size(p), 0)
