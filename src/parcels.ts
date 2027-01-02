/** The land of a city between its streets: which blocks there are, what of them is still for sale, and where a building fits on a plot (T120). The rules by which people buy are in `blocks.ts`. */
import { angle, area, corners, dist, facing, fronts, given, hollow, homely, inside, jagged, join, LAND, LANE, MAIN, necks, outline, plain, pt, SIDE, sharp, simple, skewed, split, STEPPED, tidy, touch, useful, type Front, type Opening, type Piece, type Point } from './blocks.ts'

/** a stretch of street with the land it needs, and a little more at its ends */
export const stretch = (P: ArrayLike<number>, i: number, half: number, more0 = 0, more1 = 0): Piece => { const dx = P[i + 2] - P[i], dy = P[i + 3] - P[i + 1], l = Math.hypot(dx, dy) || 1, u = dx / l, v = dy / l, at = (d: number, o: number): Point => [P[i] + u * d - v * o, P[i + 1] + v * d + u * o]; return { at: [at(-more0, -half), at(l + more1, -half), at(l + more1, half), at(-more0, half)], by: [0, 0, 0, 0] } }
/** what is asked of a map here: its streets, each stored twice, once per direction, and their middle lines */
export interface Net { from: ArrayLike<number>; to: ArrayLike<number>; major: ArrayLike<number>; path: ArrayLike<number>; pathAt: ArrayLike<number>; pathTo: ArrayLike<number>; inStart: ArrayLike<number>; inLink: ArrayLike<number> }
/** m² of the largest block that is sold all the way through; where there is more land behind the streets, only a strip of BAND metres along them is */
const WHOLE = 40000, BAND = 36
/** m² of a block that is large enough for a side street through it, with plots on both sides */
const ROOM = 10000
/** metres of street between the middle and the land, by link */
export type Edge = (e: number) => number

/** the middle line of a street in its direction, without points that hardly matter */
const line = (m: Net, e: number): Point[] => { const q: Point[] = []; for (let i = m.pathAt[e >> 1]; i < m.pathTo[e >> 1]; i++) q.push([m.path[i * 2], m.path[i * 2 + 1]]); const p = plain(q, .5); return e & 1 ? p.reverse() : p }
/** the land street e takes, `half` metres on each side of its middle, as the land beside it is drawn */
export const road = (m: Net, e: number, half: number): Piece[] => { const q = line(m, e & ~1); return q.slice(1).map((b, i) => stretch([...q[i], ...b], 0, half, 3, 3)) }
const sides = (q: Point[], w: number, by: number) => q.slice(1).map((b, i) => { const a = q[i], l = dist(a, b) || 1, x = -(b[1] - a[1]) / l * w, y = (b[0] - a[0]) / l * w; return { a: [a[0] + x, a[1] + y] as Point, b: [b[0] + x, b[1] + y] as Point, by } })
/** the street that comes next with the land on the left: the first to the left of the way back */
const next = (m: Net, e: number, built: (e: number) => boolean) => {
  const n = m.to[e], lead = (k: number) => { const q = line(m, k); return Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) }, back = lead(e ^ 1)
  let best = e ^ 1, low = 9
  for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const k = m.inLink[j] ^ 1; if (k === (e ^ 1) || !built(k)) continue; const t = ((back - lead(k)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI; if (t < low) { low = t; best = k } }
  return best
}
/** the first or second half of a line */
const half = (q: Point[], second: boolean): Point[] => {
  const all = q.slice(1).reduce((s, b, i) => s + dist(q[i], b), 0)
  let d = 0
  for (let i = 1; i < q.length; i++) { const l = dist(q[i - 1], q[i]); if (d + l >= all / 2) { const t = (all / 2 - d) / l, c = pt(q[i - 1][0] + (q[i][0] - q[i - 1][0]) * t, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * t); return second ? [c, ...q.slice(i).filter(x => dist(x, c) > .1)] : [...q.slice(0, i).filter(x => dist(x, c) > .1), c] } d += l }
  return q
}
/** the strip of land along the streets around a junction, from the middle of one to the middle of the next */
const band = (m: Net, e: number, f: number, edge: Edge): Piece[] => {
  const kind = (k: number) => m.major[k] ? MAIN : SIDE, a = half(line(m, e), true), b = half(line(m, f), false)
  if (a.length < 2 || b.length < 2) return []
  const row = (deep: number) => { const l = [...sides(a, edge(e) + deep, kind(e)), ...sides(b, edge(f) + deep, kind(f))], o = outline(l, true); return { at: [...o.at, pt(...l[l.length - 1].b as [number, number])], by: o.by } }
  const F = row(0), B = row(BAND), p = tidy({ at: [...F.at, ...B.at.reverse()], by: [...F.by, LAND, ...B.at.map(() => LAND)] })
  if (p.at.length > 2 && area(p) > 200 && simple(p) && area(p) < 3 * BAND * (long(a) + long(b) + 2 * BAND)) return [p]
  // where that makes no sensible shape, each street on its own
  const own = ([[a, e], [b, f]] as [Point[], number][]).map(([q, k]) => { const F = outline(sides(q, edge(k), kind(k)), true), B = outline(sides(q, edge(k) + BAND, 0), true), end = (deep: number) => { const l = sides(q, edge(k) + deep, 0); return pt(...l[l.length - 1].b as [number, number]) }; return tidy({ at: [...F.at, end(0), end(BAND), ...B.at.reverse()], by: [...F.by, LAND, LAND, ...B.at.map(() => LAND)] }) }).filter(p => p.at.length > 2 && area(p) > 200 && simple(p))
  return own.length < 2 ? own : [own[0], ...minus(own[1], own[0])]
}
const long = (q: Point[]) => q.slice(1).reduce((s, b, i) => s + dist(q[i], b), 0)
/** The land beside street e, on its left: all of a block, or strips where it is open or very large. `done`: what was offered already, by the street that leads on around the block. `cut`: could a side street still lead through a block with these streets around it? Then only strips are sold until it is there. */
export const beside = (m: Net, e: number, built: (e: number) => boolean, edge: Edge, done = new Set<number>(), cut?: (way: number[], land: Piece) => boolean): { land: Piece[]; whole: boolean } => {
  const way = [e]
  for (let k = next(m, e, built); k !== e && way.length < 80; k = next(m, k, built)) way.push(k)
  if (way.length < 80) {
    const p = tidy(outline(way.flatMap(k => sides(line(m, k), edge(k), m.major[k] ? MAIN : SIDE))))
    if (p.at.length > 2) { const a = area(p); if (a > 0 && a < WHOLE && simple(p) && !(a > ROOM && cut?.(way, p))) { const was = done.has(e); for (const k of way) done.add(k); return { land: a > 200 && !was ? [p] : [], whole: true } } }
  }
  let prev = way.length < 80 ? way[way.length - 1] : -1
  if (prev < 0) for (let j = m.inStart[m.from[e]]; j < m.inStart[m.from[e] + 1]; j++) { const k = m.inLink[j]; if (built(k) && next(m, k, built) === e) prev = k }
  const land: Piece[] = []
  for (const [x, y] of [[prev, e], [e, next(m, e, built)]]) { if (x < 0 || done.has(y)) continue; done.add(y); let add = band(m, x, y, edge); for (const l of land.slice()) add = add.flatMap(p => minus(p, l)); land.push(...add) }
  return { land, whole: false }
}

/** without dents */
export const convex = (p: Piece): Piece[] => {
  if (p.at.length < 4) return [p]
  for (let k = 0; k < p.at.length; k++) {
    if (angle(p, k) < 181) continue
    const a = p.at[k], b = p.at[(k + 1) % p.at.length], l = dist(a, b) || 1, [over, under] = split(p, a, [-(b[1] - a[1]) / l, (b[0] - a[0]) / l])
    const parts = [...over, ...under]
    if (parts.length > 1 && parts.length < 12) return parts.flatMap(convex)
  }
  return [p]
}
/** What is left of land `p` without `q`. What `q` has at a street reaches `over` metres further, so that no slivers stay in front of it. */
export const minus = (p: Piece, q: Piece, over = 0): Piece[] => {
  if (!near(p, q, over)) return [p]
  let left = [p]
  for (const c of convex(q)) {
    const out: Piece[] = []
    let rest = left
    c.at.forEach((a, k) => {
      const b = c.at[(k + 1) % c.at.length], l = dist(a, b); if (l < .05) return
      const n: Point = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], d = c.by[k] === SIDE || c.by[k] === MAIN ? over : 0, o: Point = [a[0] - n[0] * d, a[1] - n[1] * d]
      rest = rest.flatMap(r => { const [inner, outer] = split(r, o, n); out.push(...outer); return inner })
    })
    if (!rest.length) continue
    left = join(out)
  }
  return left.filter(r => area(r) > 1)
}
export const box = (p: Piece) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p.at) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y } return [a, b, c, d] }
export const near = (p: Piece, q: Piece, gap = 0) => { const a = box(p), b = box(q); return a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap }
/** Do two plots share more than a few m² of land? Both ways round, as cutting along sides that nearly meet may miss it one way. */
export const clash = (p: Piece, q: Piece) => near(p, q) && [[p, q], [q, p]].some(([a, b]) => minus(a, b).reduce((l, x) => l - area(x), area(a)) > 5)
/** does a shape without dents, given by its corners x, y, overlap this land? */
export const covers = (p: Piece, q: ArrayLike<number>) => {
  const N = q.length / 2, at = (k: number): Point => [q[k % N * 2], q[k % N * 2 + 1]]
  let x = 0, y = 0; for (let k = 0; k < N; k++) { x += q[k * 2] / N; y += q[k * 2 + 1] / N }
  if (inside(p, x, y)) return true
  // its corners, a little way in: where sides lie on each other, nothing else would tell
  for (let k = 0; k < N; k++) if (inside(p, q[k * 2] * .95 + x * .05, q[k * 2 + 1] * .95 + y * .05)) return true
  const side = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), s = Array.from({ length: N }, (_, k) => side(at(k), at(k + 1), [x, y]) > 0 ? 1 : -1)
  // a corner of the land well within the shape, or borders that cross
  for (const c of p.at) if (s.every((t, k) => side(at(k), at(k + 1), c) * t > .1 * dist(at(k), at(k + 1)))) return true
  for (let i = 0; i < p.at.length; i++) { const a = p.at[i], b = p.at[(i + 1) % p.at.length], l = dist(a, b); for (let k = 0; k < N; k++) { const c = at(k), d = at(k + 1), m = dist(c, d), e = side(a, b, c) / l, f = side(a, b, d) / l, g = side(c, d, a) / m, h = side(c, d, b) / m; if (e * f < 0 && g * h < 0 && Math.min(Math.abs(e), Math.abs(f)) > .1 && Math.min(Math.abs(g), Math.abs(h)) > .1) return true } }
  return false
}

/** metres of a street a building needs in front of it to face it, and a plot to be more than land behind others */
const FACE = 12, REACH = 8
/** The front a building faces: at a main street rather than a side street, and there rather than at a lane. */
export const face = (p: Piece): Front | undefined => {
  const list = fronts(p), long = (kind: number) => list.filter(f => p.by[f.k] === kind).reduce<Front | undefined>((a, b) => a && a.long >= b.long ? a : b, undefined), main = long(MAIN), side = long(SIDE), lane = long(LANE)
  for (const f of [main, side, lane]) if (f && f.long >= FACE) return f
  for (const f of [main, side]) if (f && f.long >= REACH) return f
  return list.reduce<Front | undefined>((a, b) => a && a.long >= b.long ? a : b, undefined)
}
/** m behind the front of a plot from which on its building is behind others, with a drive of its own to the street */
const RECESSED = 12
/** how far behind the front of the plot the ground for its building begins, and that front */
export const recess = (p: Piece): { by: number; a: Point; b: Point } | undefined => {
  const f = face(p), q = f && lot(p); if (!f || !q) return
  const a = p.at[f.k], b = p.at[(f.k + f.n) % p.at.length], l = dist(a, b) || 1
  return { by: ((q[0] - a[0]) * -(b[1] - a[1]) + (q[1] - a[1]) * (b[0] - a[0])) / l, a, b }
}
let known = new WeakMap<Piece, boolean>()
/** a saved city was put into the plots of a new one: what was known about those is wrong now */
export const forget = () => { known = new WeakMap() }
/** Is it land behind others, that is reached by a lane only, or by a drive of its own? */
export const hidden = (p: Piece) => {
  let is = known.get(p)
  if (is === undefined) known.set(p, is = p.by.includes(LANE) && !fronts(p).some(f => p.by[f.k] !== LANE && f.long >= REACH) || (recess(p)?.by ?? 0) > RECESSED)
  return is
}
/** The drive of a plot whose building stands behind others, from the street to it. */
export const driveway = (p: Piece): Piece | undefined => {
  const r = hidden(p) && recess(p); if (!r || r.by <= RECESSED) return
  const { a, b, by } = r, l = dist(a, b) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Point = [-u[1], u[0]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w = Math.min(l, 10) / 2
  // it runs along the sides of the strip that leads to the building, which may leave the street at an angle
  const f = face(p)!, N = p.at.length, lean = (k: number, step: number) => { const c = p.at[k % N], d = p.at[(k + step + N) % N], y = (d[0] - c[0]) * n[0] + (d[1] - c[1]) * n[1]; return y > 5 ? [((d[0] - c[0]) * u[0] + (d[1] - c[1]) * u[1]) / y] : [] }
  const leans = [...lean(f.k, -1), ...lean(f.k + f.n, 1)].filter(x => Math.abs(x) < 1.2), t = leans.reduce((s, x) => s + x, 0) / (leans.length || 1)
  const at = (x: number, y: number) => pt(m[0] + u[0] * (x + t * y) + n[0] * y, m[1] + u[1] * (x + t * y) + n[1] * y), wide: Piece = { at: [at(-w, 0), at(w, 0), at(w, by), at(-w, by)], by: [LAND, LAND, LAND, LAND] }
  // all that lies in front of the building, if that is hardly more
  const all = split(p, at(0, by), [-n[0], -n[1]])[0].find(x => touch(x, { at: [a, b], by: [] }))
  // never across a neighbour's land
  const own = () => minus(wide, p).reduce((left, out) => left.flatMap(x => minus(x, out)), [wide]).find(x => touch(x, { at: [a, b], by: [] })) ?? wide, q = all && area(all) < area(wide) * 1.3 ? all : own()
  // it begins at the paving of the street
  return { at: q.at.map(c => { const y = (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]; return y < .5 ? pt(c[0] - (n[0] + u[0] * t) * 4, c[1] - (n[1] + u[1] * t) * 4) : c }), by: q.by }
}

/** The four corners between which a building fits, the first two at the front of the plot: the plot itself if it has no more, else the best rectangle square to the street. */
export const lot = (p: Piece): number[] | undefined => {
  const f = face(p), N = p.at.length
  if (!f || f.long < 6) return
  const a = p.at[f.k], b = p.at[(f.k + f.n) % N], wide = dist(a, b) || 1, u: Point = [(b[0] - a[0]) / wide, (b[1] - a[1]) / wide], n: Point = [-u[1], u[0]]
  const rest: Point[] = []
  for (let i = f.k + f.n + 1; i < f.k + N; i++) { const k = i % N; if (!given(p, k) && Math.abs(angle(p, k) - 180) > 3 || Math.abs(angle(p, k) - 180) > 23) rest.push(p.at[k]) }
  if (rest.length === 2) {
    const q: Piece = { at: [a, b, rest[0], rest[1]], by: [1, 0, 0, 0] }
    if (simple(q) && q.at.every((_, k) => angle(q, k) > 40 && angle(q, k) < 140) && area(q) > .88 * area(p) && area(q) < 1.02 * area(p)) return q.at.flat()
  }
  // how far back one gets at each place along the street
  const X = p.at.map(c => (c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1]), Y = p.at.map(c => (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]), x0 = Math.min(...X), x1 = Math.max(...X), S = Math.max(24, Math.min(60, Math.ceil((x1 - x0) / 2))), step = (x1 - x0) / S
  const from: number[] = [], to: number[] = []
  for (let i = 0; i <= S; i++) {
    const x = Math.min(x1 - .05, Math.max(x0 + .05, x0 + i * step)), hits: number[] = []
    for (let k = 0; k < N; k++) { const j = (k + 1) % N; if (X[k] > x !== X[j] > x) hits.push(Y[k] + (Y[j] - Y[k]) * (x - X[k]) / (X[j] - X[k])) }
    hits.sort((a, b) => a - b)
    // the deepest stretch there
    let k = 0; for (let j = 2; j + 1 < hits.length; j += 2) if (hits[j + 1] - hits[j] > (hits[k + 1] - hits[k]) * 1.5) k = j
    if (hits.length < 2) { from.push(1e9); to.push(-1e9) } else { from.push(hits[k]); to.push(hits[k + 1]) }
  }
  let best = 0, q: number[] | undefined
  for (let i = 0; i < S; i++) { let lo = -1e9, hi = 1e9; for (let j = i; j <= S; j++) { lo = Math.max(lo, from[j]); hi = Math.min(hi, to[j]); if (hi - lo < 6) break; const w = (j - i) * step, d = hi - lo, s = w * d * Math.min(1, w / 16) * Math.min(1, d / 16) * (lo > 12 ? .25 : lo > 5 ? .7 : 1); if (j > i && s > best) { best = s; const at = (x: number, y: number) => [a[0] + u[0] * x + n[0] * y, a[1] + u[1] * x + n[1] * y], l = Math.max(x0, x0 + i * step), r = Math.min(x1, x0 + j * step); q = [...at(l, lo), ...at(r, lo), ...at(r, hi), ...at(l, hi)] } } }
  return best > 60 ? q : undefined
}
/** the border of a plot as x, y, side for each corner; side: 0 street or lane, 1 to 3 the others, as seen from its building, 4 a neighbour in front of it */
export const border = (p: Piece, q: ArrayLike<number>): Float32Array => {
  const wide = Math.hypot(q[2] - q[0], q[3] - q[1]) || 1, u = [(q[2] - q[0]) / wide, (q[3] - q[1]) / wide], back = (q[4] - q[0]) * -u[1] + (q[5] - q[1]) * u[0] > 0 ? 1 : -1
  return Float32Array.from(p.at.flatMap((a, k) => {
    const b = p.at[(k + 1) % p.at.length], l = dist(a, b) || 1, x = (b[1] - a[1]) / l, y = -(b[0] - a[0]) / l, along = x * u[0] + y * u[1], out = (x * -u[1] + y * u[0]) * back
    return [a[0], a[1], p.by[k] !== LAND && out < .7 ? 0 : Math.abs(along) > Math.abs(out) ? along > 0 ? 1 : 3 : out > 0 ? 2 : 4]
  }))
}

/** a plot made of several, if they make one sensible plot */
export const united = (list: Piece[]): Piece | undefined => { const [p, ...more] = join(list); return p && !more.length && proper(p) && hollow(p) <= Math.max(.2, ...list.map(hollow)) ? p : undefined }
/** could one plan a building on such a plot? */
export const proper = (p: Piece) => simple(p) && !sharp(p) && necks(p, 12) === 0 && jagged(p) < 1.45 && corners(p) <= 8
/** how odd a plot is, 0 for four corners near right angles */
export const odd = (p: Piece) => skewed(p) + Math.max(0, corners(p) - 4) + (jagged(p) - 1) * 4
/** how badly a plot is shaped: odd, with steps, strips and points; 0 for four corners near right angles. Nobody's plot may get worse in a deal that is meant to tidy up. */
export const messy = (p: Piece) => odd(p) + 8 * Math.max(0, hollow(p) - .02) + 1.5 * sharp(p) + Math.min(2, necks(p, THIN))
/** Straight cuts that could make a plot simpler: along its own sides where they meet a corner that points inwards, and along or square to its front at any corner. */
export const cuts = (p: Piece): { o: Point; n: Point }[] => {
  const N = p.at.length, out: { o: Point; n: Point }[] = [], f = face(p), add = (o: Point, x: number, y: number) => { const l = Math.hypot(x, y); if (l > .1 && !out.some(c => Math.abs(c.n[0] * y / l - c.n[1] * x / l) > .999 && Math.abs((o[0] - c.o[0]) * c.n[0] + (o[1] - c.o[1]) * c.n[1]) < .3)) out.push({ o, n: [-y / l, x / l] }) }
  const a = f && p.at[f.k], b = f && p.at[(f.k + f.n) % N]
  for (let k = 0; k < N; k++) {
    const c = p.at[k], h = p.at[(k + N - 1) % N], j = p.at[(k + 1) % N]
    if (angle(p, k) > 190) { add(c, c[0] - h[0], c[1] - h[1]); add(c, j[0] - c[0], j[1] - c[1]) }
    if (a && b && Math.abs(angle(p, k) - 180) > 12) { add(c, b[0] - a[0], b[1] - a[1]); add(c, a[1] - b[1], b[0] - a[0]) }
  }
  return out
}
/** corners so sharp that nothing fits there, degrees */
const SPIKE = 14
/** a plot has no strips narrower than this beside or in front of another, metres */
const THIN = 6
const spikes = (p: Piece) => { let n = 0; for (let k = 0; k < p.at.length; k++) if (angle(p, k) < SPIKE) n++; return n }
/** does another corner lie between a corner and its neighbours? */
const holds = ({ at }: Piece, k: number) => { const N = at.length, h = (k + N - 1) % N, j = (k + 1) % N, t = { at: [at[h], at[k], at[j]], by: [] }; return at.some((c, i) => i !== h && i !== k && i !== j && inside(t, c[0], c[1])) }
/** without its spikes, which are left to nobody */
export const shaven = (p: Piece): Piece => { let q = p; for (let k = 0; k < q.at.length && q.at.length > 3;) if (angle(q, k) < SPIKE && !holds(q, k)) { const by = q.by.slice(); by[(k + by.length - 1) % by.length] = LAND; q = { at: q.at.filter((_, i) => i !== k), by: by.filter((_, i) => i !== k) }; k = 0 } else k++; return simple(q) && area(q) <= area(p) ? q : p }
/** without the steps of a few centimetres that stay along a street when it is cut out of a plot piece by piece */
export const even = (p: Piece): Piece => {
  let q = p
  for (let k = 0; k < q.at.length && q.at.length > 5;) {
    const N = q.at.length, h = (k + N - 1) % N, j = (k + 1) % N, a = q.at[k], b = q.at[j]
    if (q.by[h] === LAND || q.by[k] === LAND || q.by[j] === LAND || Math.hypot(a[0] - b[0], a[1] - b[1]) > .3 || Math.abs(angle(q, k) + angle(q, j) - 360) > 25) { k++; continue }
    const at = q.at.slice(); at[j] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    q = { at: at.filter((_, i) => i !== k), by: q.by.filter((_, i) => i !== k) }; k = 0
  }
  return q === p || simple(q) ? q : p
}
/** Land left over between plots that are sold: what nobody could use goes to the neighbour it suits best. `grow`: by number, what those plots become. */
export const leftovers = (land: Piece[], plots: Map<number, Piece>): { land: Piece[]; grow: Map<number, Piece> } => {
  const grow = new Map<number, Piece>(), out: Piece[] = []
  for (const q of land) {
    // a strip narrower than a step is nothing to sell
    if (area(q) / (jagged(q) * Math.sqrt(area(q)) * 2) < .7) continue
    if (useful(q)) { out.push(q); continue }
    let best: Piece | undefined, who = -1, low = Infinity
    for (const [p, was] of plots) { const a = grow.get(p) ?? was; if (!near(a, q, .1) || !touch(a, q)) continue; const [one, ...more] = join([a, q]); if (!one || more.length || !simple(one) || spikes(one) > spikes(a) || necks(one, THIN) > necks(a, THIN) || hollow(one) > Math.max(.12, hollow(a)) || corners(one) > Math.max(8, corners(a))) continue; const x = odd(one) - odd(a) + 10 * (hollow(one) - hollow(a)) + area(q) / area(a); if (x < low) { low = x; best = one; who = p } }
    if (best) grow.set(who, best)
  }
  return { land: out, grow }
}
/** how far back an owner may have to buy land that nobody else can use; where there is more between two rows of plots, each row gets half */
const BACK = 30
/** What plot p becomes with the land behind or beside it that is too narrow for a plot of its own, up to those opposite. Its sides go straight on. `free`: what is left of a piece once plots, streets, lanes and strips kept for streets are taken out. `any`: also land that would do for a plot of its own, as whoever builds may want it. */
export const reach = (p: Piece, free: (q: Piece) => Piece[], any = false): Piece | undefined => {
  const N = p.at.length, turn = (k: number) => Math.abs(angle(p, k) - 180) > 25
  let best: Piece | undefined, low = Infinity
  for (let k = 0; k < N; k++) {
    // a side or the back, with slight bends, as a whole
    if (p.by[k] !== LAND) continue
    for (let n = 1; n < N - 1 && (n === 1 || p.by[(k + n - 1) % N] === LAND && !turn((k + n - 1) % N)); n++) {
      const line = Array.from({ length: n + 1 }, (_, i) => p.at[(k + i) % N]), c = line[0], d = line[n], l = dist(c, d); if (l < 8) continue
      const out: Point = [(d[1] - c[1]) / l, -(d[0] - c[0]) / l], off = (e: Point) => (e[0] - c[0]) * out[0] + (e[1] - c[1]) * out[1], deep = (x: Piece) => Math.max(...x.at.map(off)), along = (x: Piece) => line.some((a, i) => i < n && touch({ at: [a, line[i + 1]], by: [] }, x))
      const on = (from: Point, at: Point): Point => { const m = dist(from, at) || 1, v: Point = [(at[0] - from[0]) / m, (at[1] - from[1]) / m], x = v[0] * out[0] + v[1] * out[1]; return x > .9 ? [v[0] / x, v[1] / x] : out }
      const v = on(p.at[(k + N - 1) % N], c), w = on(p.at[(k + n + 1) % N], d), far = 2 * BACK + 1, band: Piece = { at: [...line.slice().reverse(), pt(c[0] + v[0] * far, c[1] + v[1] * far), pt(d[0] + w[0] * far, d[1] + w[1] * far)], by: Array.from({ length: n + 3 }, () => LAND) }
      if (!simple(band)) continue
      const gap = free(band).filter(along).sort((a, b) => area(b) - area(a))[0]; if (!gap || area(gap) < 15) continue
      const all = deep(gap), low0 = Math.min(0, ...line.map(off)); if (all > 2 * BACK && !any || !any && homely(gap)) continue
      for (const t of all > BACK ? [.5, .35, .2] : [1, .8, .6, .4, .2]) {
        const y = low0 + (all - low0) * t, part = t < 1 ? split(gap, pt(c[0] + out[0] * y, c[1] + out[1] * y), [-out[0], -out[1]])[0].filter(along).sort((a, b) => area(b) - area(a))[0] : gap
        if (!part || area(part) < 15) continue
        const [to, ...more] = join([p, part]); if (!to || more.length || !simple(to) || !lot(to) || spikes(to) > spikes(p) || necks(to, THIN) > necks(p, THIN) || hollow(to) > Math.max(STEPPED, hollow(p)) || corners(to) > Math.max(6, corners(p))) continue
        const x = odd(to) - odd(p) + 10 * (hollow(to) - hollow(p)) - area(part) / area(p); if (x < low) { low = x; best = to }
        break
      }
    }
  }
  return best
}
/** lanes some of these plots cannot do without, and those they lead to */
export const needed = (lanes: Opening[], plots: Iterable<Piece>): Set<Opening> => {
  const out = new Set<Opening>(), add = (o: Opening) => { if (out.has(o)) return; out.add(o); const mouth = { at: [o.a, o.b], by: [] }; for (const l of lanes) if (l !== o && touch(mouth, l.lane)) add(l) }
  for (const p of plots) if (p.by.includes(LANE) && !fronts(p).some(f => p.by[f.k] !== LANE && f.long >= REACH)) for (const o of lanes) if (near(p, o.lane, .1) && touch(p, o.lane)) add(o)
  return out
}
/** What plot p becomes if it reaches over a street or lane that is no more, to the line `far` on the other side: its own sides go straight on, so that it keeps its corners. `on`: which of its sides lie there. */
export const over = (p: Piece, on: boolean[], far: Point[]): Piece | undefined => {
  const N = p.at.length, i = on.findIndex((x, k) => x && !on[(k + N - 1) % N]); if (i < 0) return
  let n = 1; while (n < N && on[(i + n) % N]) n++
  if (on.filter(Boolean).length !== n || n >= N - 1) return
  const j = (i + n) % N, a = p.at[i], b = p.at[j], L = far.length - 1
  // the line goes on beyond its ends
  const ends = [[far[0], far[1]], [far[L], far[L - 1]]].map(([c, d]) => { const l = dist(c, d) || 1; return pt(c[0] + (c[0] - d[0]) / l * 40, c[1] + (c[1] - d[1]) / l * 40) }), line = [ends[0], ...far, ends[1]]
  const hit = (c: Point, from: Point, to: Point) => {
    // straight on along its side, or square to the street if that would lead astray
    const l = dist(from, c) || 1, w = dist(c, to) || 1, u = [(to[0] - c[0]) / w, (to[1] - c[1]) / w]
    let v = [(c[0] - from[0]) / l, (c[1] - from[1]) / l], along = true
    if (Math.abs(v[0] * u[0] + v[1] * u[1]) > .6) { const s = c === a ? 1 : -1; v = [u[1] * s, -u[0] * s]; along = false }
    let best: { at: Point; k: number; t: number; along: boolean } | undefined
    for (let k = 0; k + 1 < line.length; k++) { const c1 = line[k], ex = line[k + 1][0] - c1[0], ey = line[k + 1][1] - c1[1], D = v[0] * ey - v[1] * ex; if (Math.abs(D) < 1e-6) continue; const t = ((c1[0] - c[0]) * ey - (c1[1] - c[1]) * ex) / D, s = ((c1[0] - c[0]) * v[1] - (c1[1] - c[1]) * v[0]) / D; if (t > 1 && t < 45 && s >= 0 && s <= 1 && (!best || t < best.t)) best = { at: pt(c[0] + v[0] * t, c[1] + v[1] * t), k: k + s, t, along } }
    return best
  }
  const h = (i + N - 1) % N, A = hit(a, p.at[h], p.at[(i + 1) % N]), B = hit(b, p.at[(j + 1) % N], p.at[(j + N - 1) % N]); if (!A || !B) return
  const mid = line.map((c, k) => ({ c, k })).filter(({ k }) => k > Math.min(A.k, B.k) + .01 && k < Math.max(A.k, B.k) - .01).map(({ c }) => c); if (A.k > B.k) mid.reverse()
  const at: Point[] = [a, A.at, ...mid, B.at], by = [A.along ? p.by[h] : LAND, LAND, ...mid.map(() => LAND), B.along ? p.by[j] : LAND]
  for (let k = j; k !== i; k = (k + 1) % N) { at.push(p.at[k]); by.push(p.by[k]) }
  const q = tidy({ at, by })
  return simple(q) && area(q) > area(p) + 20 && spikes(q) <= spikes(p) && hollow(q) <= Math.max(STEPPED, hollow(p) + .01) ? q : undefined
}
export { facing }
