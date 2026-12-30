import { HALF, VERGE } from './streets.ts'
import { FRONT } from './footprint.ts'

/** nobody builds nearer to the middle of a side street or a main street, so that both can be widened later */
export const LINE = [8, 13]

/** what is asked of a map here: its streets, each stored twice, and their middle lines */
export interface Ways { links: number; major: ArrayLike<number>; path: ArrayLike<number>; pathAt: ArrayLike<number>; pathTo: ArrayLike<number> }

/** Metres from a point to the middle of street e. Infinity beyond its ends, where another street goes on. */
const beside = (m: Ways, e: number, x: number, y: number) => {
  const a = m.pathAt[e >> 1] * 2, b = m.pathTo[e >> 1] * 2 - 2, w = m.path
  let best = 1e18, out = false
  for (let i = a; i < b; i += 2) {
    const dx = w[i + 2] - w[i], dy = w[i + 3] - w[i + 1], t = ((x - w[i]) * dx + (y - w[i + 1]) * dy) / (dx * dx + dy * dy || 1), s = Math.max(0, Math.min(1, t)), d = (w[i] + dx * s - x) ** 2 + (w[i + 1] + dy * s - y) ** 2
    if (d < best) { best = d; out = i === a && t < 0 || i + 2 >= b && t > 1 }
  }
  return out ? Infinity : Math.sqrt(best)
}

/** The outline of a plot without what lies less than `need` metres from the middle of street e: the side that faces the street moves back between its neighbours. The same outline if nothing has to go, or if hardly anything would be left. */
export const behind = (m: Ways, e: number, q: number[], need: number): number[] => {
  const far = [0, 2, 4, 6].map(k => beside(m, e, q[k], q[k + 1]))
  if (Math.min(...far) >= need) return q
  let side = 0, near = Infinity
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4, d = Math.min(far[k], 99) + Math.min(far[n], 99) + Math.min(99, beside(m, e, (q[k * 2] + q[n * 2]) / 2, (q[k * 2 + 1] + q[n * 2 + 1]) / 2)); if (d < near) { near = d; side = k } }
  const out = q.slice()
  for (const [c, to] of [[side, (side + 3) % 4], [(side + 1) % 4, (side + 2) % 4]]) {
    if (far[c] >= need) continue
    const at = (t: number) => [q[c * 2] + (q[to * 2] - q[c * 2]) * t, q[c * 2 + 1] + (q[to * 2 + 1] - q[c * 2 + 1]) * t], clear = (t: number) => { const [x, y] = at(t); return beside(m, e, x, y) >= need }
    let lo = 0, hi = .6
    if (!clear(hi)) return q
    for (let k = 0; k < 12; k++) { const t = (lo + hi) / 2; if (clear(t)) hi = t; else lo = t }
    [out[c * 2], out[c * 2 + 1]] = at(hi)
  }
  return out
}

/** which streets pass near a plot; tunnels do not count */
export const passing = (m: Ways, tunnel: (e: number) => boolean) => {
  const C = 40, R = 14
  let cells = new Map<number, number[]>(), known = -1
  return (q: ArrayLike<number>) => {
    if (known !== m.links) {
      known = m.links; cells = new Map()
      for (let e = 0; e < m.links; e += 2) if (!tunnel(e)) for (let i = m.pathAt[e >> 1] * 2; i + 2 < m.pathTo[e >> 1] * 2; i += 2) {
        const span = (o: number) => { const a = m.path[i + o], b = m.path[i + 2 + o]; return [Math.floor((Math.min(a, b) - R) / C), Math.floor((Math.max(a, b) + R) / C)] }, [x0, x1] = span(0), [y0, y1] = span(1)
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = y * 4096 + x, l = cells.get(c); if (!l) cells.set(c, [e]); else if (l[l.length - 1] !== e) l.push(e) }
      }
    }
    const out = new Set<number>(), span = (o: number) => { const v = [q[o], q[o + 2], q[o + 4], q[o + 6]]; return [Math.floor(Math.min(...v) / C), Math.floor(Math.max(...v) / C)] }, [x0, x1] = span(0), [y0, y1] = span(1)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (const e of cells.get(y * 4096 + x) ?? []) out.add(e)
    return out
  }
}

/** Where one may build on a plot at street `own`: behind the line of every street that passes, and behind the street itself where it is wider. `half`: half the width of a street today. */
export const buildable = (m: Ways, near: Iterable<number>, own: number, plot: ArrayLike<number>, half: (e: number) => number) => {
  let q = Array.from(plot)
  for (const e of new Set([own & ~1, ...near])) q = behind(m, e, q, Math.max(LINE[m.major[e]], half(e)))
  // the front of a wide plot is straight, but its street may bend towards it
  const need = Math.max(LINE[m.major[own]], half(own)), wide = Math.hypot(q[2] - q[0], q[3] - q[1])
  for (let k = 0; k < 3 && wide > 30; k++) {
    let short = 0
    for (let t = .1; t < .95; t += .1) short = Math.max(short, need - beside(m, own, q[0] + (q[2] - q[0]) * t, q[1] + (q[3] - q[1]) * t))
    if (short < .05) break
    for (const [c, to] of [[0, 6], [2, 4]]) { const x = q[to] - q[c], y = q[to + 1] - q[c + 1], t = Math.min(.3, short / (Math.hypot(x, y) || 1)); q[c] += x * t; q[c + 1] += y * t }
  }
  return q
}

/** how far a building stands behind the front of its plot if there is room enough: always at the same distance from the street, however much land the street has taken since */
export const yard = (m: Ways, own: number, q: ArrayLike<number>) => {
  const d = beside(m, own, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2)
  return d === Infinity ? FRONT : Math.max(0, Math.min(FRONT, HALF[m.major[own]] + VERGE + FRONT - d))
}
