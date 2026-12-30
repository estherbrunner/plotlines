/** Gardens and yards reach beyond the four corners of a plot, up to the street and halfway to the nearest neighbour, so that no strips and wedges are left between them. The building goes by the four corners alone. */

/** how far a yard reaches beyond its plot at most, in metres, and how far on either side something has to come: otherwise the land stays open */
export const REACH = 20, SEEN = 32
/** metres between two places on an edge, and degrees between two directions at a corner, from which is looked how far the yard reaches */
const STEP = 6, FAN = Math.PI / 9

/** x, y, X, Y, side: a line from the edge of a plot out to the border of its yard; all of them once around the plot */
export type Rays = Float32Array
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
/** metres from a point to a shape without dents, 0 inside */
const to = (q: ArrayLike<number>, x: number, y: number) => {
  let best = Infinity, left = 0, right = 0
  for (let k = 0; k < q.length; k += 2) {
    const n = (k + 2) % q.length, dx = q[n] - q[k], dy = q[n + 1] - q[k + 1], px = x - q[k], py = y - q[k + 1], c = dx * py - dy * px, t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1))), d = (dx * t - px) ** 2 + (dy * t - py) ** 2
    if (c > 0) left++; else right++
    if (d < best) best = d
  }
  return left && right ? Math.sqrt(best) : 0
}

/** a circle around a shape: things farther from each other than their circles need no closer look */
const circle = (q: ArrayLike<number>) => { const x = (q[0] + q[4]) / 2, y = (q[1] + q[5]) / 2; let r = 0; for (let k = 0; k < 8; k += 2) r = Math.max(r, Math.hypot(q[k] - x, q[k + 1] - y)); return { q, x, y, r } }

interface Ray { x: number; y: number; X: number; Y: number; side: number }
const pack = (rays: Ray[]): Rays => Float32Array.from(rays.flatMap(r => [r.x, r.y, r.X, r.Y, r.side]))
const unpack = (rays: Rays, dx = 0, dy = 0): Ray[] => Array.from({ length: rays.length / 5 }, (_, i) => ({ x: rays[i * 5] + dx, y: rays[i * 5 + 1] + dy, X: rays[i * 5 + 2] + dx, Y: rays[i * 5 + 3] + dy, side: rays[i * 5 + 4] }))
/** leaves out what lies in line with its neighbours, within `off` metres */
const thin = (rays: Ray[], off: number) => {
  const line = (a: Ray, b: Ray, c: Ray) => { const x = c.X - a.X, y = c.Y - a.Y, l = Math.hypot(x, y); return l < .01 ? Math.hypot(b.X - a.X, b.Y - a.Y) < off / 3 : Math.abs((b.X - a.X) * y - (b.Y - a.Y) * x) / l < off && (b.X - a.X) * x + (b.Y - a.Y) * y > -.01 }
  const flat = (a: Ray, b: Ray, c: Ray) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) < .01 && (Math.hypot(a.x - b.x, a.y - b.y) > .01) === (Math.hypot(c.x - b.x, c.y - b.y) > .01)
  const kept: Ray[] = [], gone: Ray[] = []
  // what was left out before has to lie near the new line too
  rays.forEach((b, i) => { const a = kept.at(-1), c = rays[(i + 1) % rays.length]; if (a && a.side === b.side && b.side === c.side && flat(a, b, c) && [...gone, b].every(g => line(a, g, c))) { gone.push(b); return } kept.push(b); gone.length = 0 })
  return kept
}
/** the same border with fewer bends, for what is seen from afar */
export const rough = (rays: Rays) => pack(thin(unpack(rays), 1.2))

/** `plots` and `ways`: what lies around plot q, other plots and stretches of street, four corners each; `shut`: water, or too steep */
export const yardOf = (q: ArrayLike<number>, plots: ArrayLike<number>[], ways: ArrayLike<number>[], shut: (x: number, y: number) => boolean): Rays => {
  const s = turning(q), beside = plots.map(circle), ahead = ways.map(circle)
  /** how far one gets from a point at the edge of the plot until something else is as near, or a street begins; 0 if nothing comes */
  const reach = (x: number, y: number, dx: number, dy: number) => {
    // what is nearer to a place on the line than the plot itself lies within a circle around its far end
    const P = beside.filter(o => Math.hypot(o.x - x - dx * SEEN, o.y - y - dy * SEEN) - o.r < SEEN + .1)
    const W = ahead.filter(o => { const a = o.x - x, b = o.y - y, t = Math.max(0, Math.min(SEEN, a * dx + b * dy)); return Math.hypot(a - dx * t, b - dy * t) - o.r < .1 })
    /** how far one may go on from there at least */
    const left = (t: number) => {
      const X = x + dx * t, Y = y + dy * t
      let step = SEEN
      for (const o of P) { const far = Math.hypot(o.x - X, o.y - Y) - o.r; if ((far - t) / 2 < step) step = Math.min(step, (to(o.q, X, Y) - t) / 2) }
      for (const o of W) if (Math.hypot(o.x - X, o.y - Y) - o.r < step) step = Math.min(step, to(o.q, X, Y))
      return step
    }
    let t = 0, end = false
    while (!end && t <= SEEN) {
      const step = left(t)
      if (step < .005) end = true
      else if (step > .5) t += step
      // along a neighbour the steps would get ever smaller
      else if (left(t + .5) < .005) { let a = t, b = t + .5; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (left(m) < .005) b = m; else a = m } t = a; end = true } else t += .5
    }
    if (!end) return 0
    t = Math.min(t, REACH)
    for (let d = 1; d < t; d += 2.5) if (shut(x + dx * d, y + dy * d)) return 0
    return t < .05 ? 0 : t
  }
  const rays: Ray[] = [], face = (k: number) => { const a = k * 2, b = (a + 2) % 8, x = q[b] - q[a], y = q[b + 1] - q[a + 1], l = Math.hypot(x, y) || 1; return [y / l * s, -x / l * s, l] }
  const cast = (x: number, y: number, dx: number, dy: number, side: number): Ray => { const t = reach(x, y, dx, dy); return { x, y, X: x + dx * t, Y: y + dy * t, side } }
  /** looks again in between wherever the border bends */
  const row = (n: number, at: (t: number) => Ray, whole: boolean) => {
    const add = (a: Ray, b: Ray, from: number, till: number, deep: number) => {
      const t = (from + till) / 2, m = deep ? at(t) : undefined, x = b.X - a.X, y = b.Y - a.Y, l = Math.hypot(x, y)
      if (m && (l < .01 ? Math.hypot(m.X - a.X, m.Y - a.Y) : Math.abs((m.X - a.X) * y - (m.Y - a.Y) * x) / l) > .25) { add(a, m, from, t, deep - 1); rays.push(m); add(m, b, t, till, deep - 1) }
    }
    let a = at(0); if (whole) rays.push(a)
    for (let i = 1; i <= n; i++) { const b = at(i / n); add(a, b, (i - 1) / n, i / n, 3); if (whole || i < n) rays.push(b); a = b }
  }
  for (let k = 0; k < 4; k++) {
    const a = k * 2, b = (a + 2) % 8, [nx, ny, l] = face(k), n = Math.max(1, Math.ceil(l / STEP)), [mx, my] = face((k + 1) % 4)
    row(n, t => cast(q[a] + (q[b] - q[a]) * t, q[a + 1] + (q[b + 1] - q[a + 1]) * t, nx, ny, k), true)
    // around the corner, half of the way for each side
    const angle = Math.atan2(nx * my - ny * mx, nx * mx + ny * my), m = Math.max(1, Math.round(Math.abs(angle) / FAN))
    row(m, t => { const c = Math.cos(angle * t), w = Math.sin(angle * t); return cast(q[b], q[b + 1], nx * c - ny * w, nx * w + ny * c, t <= .5 ? k : (k + 1) % 4) }, false)
  }
  return pack(thin(rays, .15))
}
/** the corners of the border */
export const round = (rays: Rays) => { const out = new Float32Array(rays.length / 5 * 2); for (let k = 0; k * 5 < rays.length; k++) { out[k * 2] = rays[k * 5 + 2]; out[k * 2 + 1] = rays[k * 5 + 3] } return out }
/** the yard within these lines, moved by dx, dy */
export const yard = (plot: ArrayLike<number>, rays?: Rays, dx = 0, dy = 0): Yard => {
  const q = Array.from(plot, (v, i) => v + (i % 2 ? dy : dx)), out: Yard = { pieces: [q], edges: [] }
  if (!rays?.length) return bare(q)
  const kept = unpack(rays, dx, dy)
  kept.forEach((a, i) => {
    const b = kept[(i + 1) % kept.length], shape: number[] = []
    for (const [x, y] of [[a.x, a.y], [b.x, b.y], [b.X, b.Y], [a.X, a.Y]]) if (!shape.length || Math.hypot(x - shape.at(-2)!, y - shape.at(-1)!) > .01 && Math.hypot(x - shape[0], y - shape[1]) > .01) shape.push(x, y)
    if (shape.length > 4 && size(shape) > .02) out.pieces.push(shape)
    if (Math.hypot(b.X - a.X, b.Y - a.Y) > .02) out.edges.push([a.X, a.Y, b.X, b.Y, b.side])
  })
  // no holes between stretches that were left out as too short
  out.edges.forEach((e, i) => { const n = out.edges[(i + 1) % out.edges.length]; e[2] = n[0]; e[3] = n[1] })
  return out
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
