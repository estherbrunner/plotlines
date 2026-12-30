/**
 * Divides blocks into plots in the order in which people buy (T120). Nothing is laid out in advance: every buyer takes a piece of what is left
 * of a block, and whatever nobody else could use goes with it. So far only for the test page `plots.html`.
 */
export type Point = readonly [x: number, y: number]
/** what lies beyond a side of a piece of land */
export const LAND = 0, SIDE = 1, MAIN = 2, LANE = 3
/** A piece of land: corners counter-clockwise (y pointing up), and what lies beyond the side from each corner to the next. */
export interface Piece { at: Point[]; by: number[] }
/** metres: the narrowest and shallowest plot a house can stand on, and the width of a lane into a block, as of a side street that was never widened */
export const HOUSE = { wide: 14, deep: 18 }, LANE_WIDE = 10
/** m² of land inside a block for which a lane is worth it, and the longest lane */
const INNER = 900, LONGEST = 110
/** a front may turn this much and still be one, as cosine */
const STRAIGHT = Math.cos(22 * Math.PI / 180)
/** metres a buyer gives or takes so that the borders of plots meet in one corner instead of making a step: in depth, along the street, and at the back of a side */
const ALIKE = 9, NUDGE = 3, LEAN = 3.5

const mm = (v: number) => Math.round(v * 1000) / 1000
const pt = (x: number, y: number): Point => [mm(x), mm(y)]
const key = (p: Point) => `${p[0]},${p[1]}`
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** m², above zero for corners in the right order */
export const area = ({ at }: Piece) => { let a = 0; for (let k = 0; k < at.length; k++) { const p = at[k], q = at[(k + 1) % at.length]; a += p[0] * q[1] - q[0] * p[1] } return a / 2 }
export const inside = ({ at }: Piece, x: number, y: number) => {
  let hit = false
  for (let k = 0, j = at.length - 1; k < at.length; j = k++) if (at[k][1] > y !== at[j][1] > y && x < (at[j][0] - at[k][0]) * (y - at[k][1]) / (at[j][1] - at[k][1]) + at[k][0]) hit = !hit
  return hit
}
interface Side { a: Point; b: Point; by: number }
/** closed outlines from sides that each have their land on the left */
const trace = (sides: Side[]): Piece[] => {
  const from = new Map<string, Side[]>(), out: Piece[] = [], used = new Set<Side>()
  for (const s of sides) { const k = key(s.a), l = from.get(k); if (l) l.push(s); else from.set(k, [s]) }
  for (const first of sides) {
    if (used.has(first)) continue
    const at: Point[] = [], by: number[] = []
    let s: Side | undefined = first
    while (s && !used.has(s)) {
      used.add(s); at.push(s.a); by.push(s.by)
      const next: Side[] = (from.get(key(s.b)) ?? []).filter(x => !used.has(x)), a: Point = s.a, b: Point = s.b
      // where two pieces touch in a corner, each keeps to itself
      const turn = (x: Side): number => { const ux = b[0] - a[0], uy = b[1] - a[1], vx = x.b[0] - x.a[0], vy = x.b[1] - x.a[1]; return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) }
      s = next.length < 2 ? next[0] : next.reduce((m, x) => turn(x) > turn(m) ? x : m)
    }
    const p = tidy({ at, by })
    if (p.at.length > 2 && area(p) > .5) out.push(p)
  }
  return out
}
/** without corners that are none */
const tidy = (p: Piece): Piece => {
  let { at, by } = p
  for (let again = true; again && at.length > 3;) {
    again = false
    for (let k = 0; k < at.length; k++) {
      const h = (k + at.length - 1) % at.length, a = at[h], b = at[k], c = at[(k + 1) % at.length], l = dist(a, c)
      if (dist(b, c) < .02 || by[h] === by[k] && l > 0 && Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l < .02 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0) { at = at.filter((_, i) => i !== k); by = by.filter((_, i) => i !== k); again = true; break }
    }
  }
  return { at, by }
}
/** cuts along the line through `o` with normal `n`: what lies in its direction, and the rest */
export const split = (p: Piece, o: Point, n: Point): [Piece[], Piece[]] => {
  const off = (q: Point) => { const d = (q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1]; return Math.abs(d) < .02 ? 0 : d }, N = p.at.length, over: Side[] = [], under: Side[] = [], on = new Map<string, Point>(), along = new Set<string>()
  for (let k = 0; k < N; k++) {
    const a = p.at[k], b = p.at[(k + 1) % N], by = p.by[k], da = off(a), db = off(b)
    if (!da) on.set(key(a), a)
    if (!da && !db) { ((a[1] - b[1]) * n[0] + (b[0] - a[0]) * n[1] > 0 ? over : under).push({ a, b, by }); along.add([key(a), key(b)].sort().join(' ')) }
    else if (da * db < 0) { const t = da / (da - db), c = pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); on.set(key(c), c); (da > 0 ? over : under).push({ a, b: c, by }); (da > 0 ? under : over).push({ a: c, b, by }) }
    else (da + db > 0 ? over : under).push({ a, b, by })
  }
  // the land lies to the left of a side
  const t = (q: Point) => q[0] * n[1] - q[1] * n[0], list = [...on.values()].sort((a, b) => t(a) - t(b))
  for (let k = 0; k + 1 < list.length; k++) { const a = list[k], b = list[k + 1]; if (along.has([key(a), key(b)].sort().join(' ')) || !inside(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue; over.push({ a, b, by: LAND }); under.push({ a: b, b: a, by: LAND }) }
  return [trace(over), trace(under)]
}
/** pieces that lie next to each other as one, or as several where they do not touch */
export const join = (pieces: Piece[]): Piece[] => {
  if (pieces.length < 2) return pieces
  const corners = pieces.flatMap(p => p.at), sides = new Map<string, Side>()
  for (const p of pieces) for (let k = 0; k < p.at.length; k++) {
    const a = p.at[k], b = p.at[(k + 1) % p.at.length], l = dist(a, b), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l
    const cuts = corners.map(c => ({ c, t: (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, o: Math.abs((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) })).filter(x => x.o < .03 && x.t > .02 && x.t < l - .02).sort((x, y) => x.t - y.t).map(x => x.c), all = [a, ...cuts, b]
    for (let i = 0; i + 1 < all.length; i++) { const s = { a: all[i], b: all[i + 1], by: p.by[k] }, x = key(s.a), y = key(s.b); if (x === y) continue; if (sides.has(`${y} ${x}`)) sides.delete(`${y} ${x}`); else sides.set(`${x} ${y}`, s) }
  }
  return trace([...sides.values()])
}
/** does a convex shape lie within a piece of land? */
const within = (p: Piece, q: Point[]) => {
  const cx = q.reduce((s, c) => s + c[0], 0) / q.length, cy = q.reduce((s, c) => s + c[1], 0) / q.length
  if (!inside(p, cx, cy)) return false
  // a little smaller, so that it may touch the border
  const r = q.map(([x, y]): Point => { const l = Math.hypot(cx - x, cy - y) || 1; return [x + (cx - x) / l * .15, y + (cy - y) / l * .15] })
  const side = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let k = 0; k < p.at.length; k++) { const a = p.at[k], b = p.at[(k + 1) % p.at.length]; for (let i = 0; i < r.length; i++) { const c = r[i], d = r[(i + 1) % r.length]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false } }
  return true
}

/** a stretch of border along streets that hardly turns; `k` is its first side, `n` how many it has */
interface Front { k: number; n: number; long: number }
const fronts = (p: Piece): Front[] => {
  const N = p.at.length, dir = (k: number) => { const a = p.at[k % N], b = p.at[(k + 1) % N], l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l] }, out: Front[] = []
  const goesOn = (k: number, first: number) => { const h = (k + N - 1) % N, a = dir(h), b = dir(k), f = dir(first); return p.by[h] !== LAND && p.by[k % N] !== LAND && (p.by[h] === p.by[k % N]) && a[0] * b[0] + a[1] * b[1] > STRAIGHT && f[0] * b[0] + f[1] * b[1] > STRAIGHT }
  let start = 0
  for (let k = 0; k < N; k++) if (!goesOn(k, (k + N - 1) % N)) { start = k; break }
  for (let i = 0; i < N;) {
    const k = (start + i) % N
    if (p.by[k] === LAND) { i++; continue }
    let n = 1, long = dir(k)[2]
    while (i + n < N && goesOn((k + n) % N, k)) { long += dir(k + n)[2]; n++ }
    out.push({ k, n, long }); i += n
  }
  return out
}
/** the point so many metres along a front, from its first corner */
const along = (p: Piece, f: Front, d: number): Point => {
  const N = p.at.length
  for (let i = 0; i < f.n; i++) { const a = p.at[(f.k + i) % N], b = p.at[(f.k + i + 1) % N], l = dist(a, b); if (d <= l + 1e-6 || i === f.n - 1) { const t = Math.min(1, d / l); return t > 1 - 1e-6 ? b : pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) } d -= l }
  return p.at[f.k]
}
const box = (a: Point, b: Point, deep: number, from = 0): Point[] => { const l = dist(a, b) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; return [[a[0] + nx * from, a[1] + ny * from], [b[0] + nx * from, b[1] + ny * from], [b[0] + nx * deep, b[1] + ny * deep], [a[0] + nx * deep, a[1] + ny * deep]] }
/** is there room for a house at one of its streets? */
export const homely = (p: Piece) => fronts(p).some(f => { for (let d = 0; d + HOUSE.wide <= f.long + .1; d += 2) if (within(p, box(along(p, f, d), along(p, f, Math.min(f.long, d + HOUSE.wide)), HOUSE.deep, .8))) return true; return false })
/** where a lane could lead into it: the two corners of its mouth, and how far it can go */
const mouth = (p: Piece, any = false): { a: Point; b: Point; far: number } | undefined => {
  let best: { a: Point; b: Point; far: number } | undefined, top = 0
  for (const f of fronts(p)) for (const ds = [f.long - LANE_WIDE], step = 4; ds.length;) {
    const d = ds.pop()!; if (d < -.05) break
    // no strip beside it that is too narrow for a house
    if (d === f.long - LANE_WIDE) { if (d > 1) ds.push(0); for (let x = HOUSE.wide; x < d - HOUSE.wide; x += step) ds.push(x) }
    const a = along(p, f, Math.max(0, d)), b = along(p, f, Math.min(f.long, Math.max(0, d) + LANE_WIDE))
    let far = 0
    while (far < LONGEST && within(p, box(a, b, far + 5, .8))) far += 5
    if (far < 25) continue
    // what matters is how much land it reaches beyond the first row
    let gain = 0
    const l = dist(a, b), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2
    for (let y = 8; y < far; y += 12) for (const s of [-1, 1]) for (let x = 9; x < 45; x += 11) { if (!inside(p, cx + ux * s * x - uy * y, cy + uy * s * x + ux * y)) break; gain++ }
    if (any && gain > 4) return { a, b, far }
    if (gain > top) { top = gain; best = { a, b, far } }
  }
  return best
}
/** does it reach further back than the plots at its streets will? */
const reaches = (p: Piece) => { let front = 0; for (const f of fronts(p)) front += f.long; return area(p) > INNER && area(p) > front * 38 }
/** land that somebody can still use: a house fits at its street, and if there is much behind, a lane can lead in */
export const useful = (p: Piece) => reaches(p) ? !!mouth(p, true) : homely(p)
/** 1 for a square, more for what is long, thin or jagged */
export const jagged = (p: Piece) => { let l = 0; for (let k = 0; k < p.at.length; k++) l += dist(p.at[k], p.at[(k + 1) % p.at.length]); return l / 4 / Math.sqrt(area(p)) }
/** nothing got lost or counted twice */
const sound = (whole: Piece, parts: Piece[]) => Math.abs(parts.reduce((a, q) => a - area(q), area(whole))) < 1 && parts.every(simple)

export interface Wish { wide: number; deep: number; kind: string }
export interface Sale { plot: Piece; /** m² it got beyond its wish, because nobody else could use them */ extra: number; rest: Piece[] }
/** Cuts a plot from a piece of land, at the start or the end of one of its fronts, `skip` metres from there. Nothing if what is left would be out of reach. */
export const sell = (p: Piece, f: Front, end: boolean, wish: Wish, skip = 0): Sale | undefined => {
  const N = p.at.length, left = f.long - skip - wish.wide, wide = left < HOUSE.wide ? f.long - skip : wish.wide
  if (wide < HOUSE.wide) return
  // better at a corner that is there anyway
  let free = end ? f.long - skip - wide : skip + wide
  if (free > .05 && free < f.long - .05) { let d = 0, near = NUDGE; const want = free; for (let i = 0; i < f.n; i++) { d += dist(p.at[(f.k + i) % N], p.at[(f.k + i + 1) % N]); const w = end ? f.long - skip - d : d - skip; if (Math.abs(d - want) < near && w >= HOUSE.wide) { near = Math.abs(d - want); free = d } } }
  const from = end ? free : skip, to = end ? f.long - skip : free, a = along(p, f, from), b = along(p, f, to), l = dist(a, b), u: Point = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Point = [-u[1], u[0]]
  const mid: Point = along(p, f, (from + to) / 2), home = (list: Piece[]) => list.find(q => inside(q, mid[0] + n[0] * 1.2, mid[1] + n[1] * 1.2))
  const others: Piece[] = [], cut = (q: Piece, o: Point, m: Point) => { const [over, under] = split(q, o, m), mine = home(over); others.push(...under, ...over.filter(x => x !== mine)); return mine }
  // At the end of a front the side of the plot next door goes on; along another street the plot reaches up to it. Elsewhere a right angle.
  const flank = (o: Point, atEnd: boolean, prev: number, way: 1 | -1): Point | undefined => {
    if (!atEnd) {
      // a right angle, or nearly, if that meets a corner at the back
      let best: Point = [u[0] * way, u[1] * way], near = LEAN
      for (const c of p.at) { const x = (c[0] - o[0]) * u[0] + (c[1] - o[1]) * u[1], y = (c[0] - o[0]) * n[0] + (c[1] - o[1]) * n[1]; if (y > HOUSE.deep * .8 && y < wish.deep * 1.4 && Math.abs(x) < near) { near = Math.abs(x); const L = Math.hypot(x, y); best = [y / L * way * u[0] - x / L * way * n[0], y / L * way * u[1] - x / L * way * n[1]] } }
      return best
    }
    if (p.by[prev] !== LAND) return
    const c = p.at[prev], d = p.at[(prev + 1) % N], x = dist(c, d) || 1, m: Point = [-(d[1] - c[1]) / x, (d[0] - c[0]) / x]
    return m[0] * u[0] * way + m[1] * u[1] * way > .5 ? m : [u[0] * way, u[1] * way]
  }
  let all: Piece | undefined = p
  const first = flank(a, from < .05, (f.k + N - 1) % N, 1), last = flank(b, to > f.long - .05, (f.k + f.n) % N, -1)
  if (first) all = cut(all, a, first)
  if (all && last) all = cut(all, b, last)
  if (!all) return
  // as deep as next door, if that is nearly what they want
  let deep = wish.deep, back: Point = [-n[0], -n[1]]
  const ends: [number, number][] = []
  for (const x0 of [0, l]) { let y0 = 0; for (const c of p.at) { const x = (c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1], y = (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]; if (Math.abs(x - x0) < 5 && y >= HOUSE.deep && Math.abs(y - wish.deep) < Math.min(ALIKE, y0 ? Math.abs(y0 - wish.deep) : ALIKE)) { y0 = y; ends[x0 ? 1 : 0] = [x, y] } } }
  const [e0, e1] = ends
  let from0: Point = [a[0] + n[0] * deep, a[1] + n[1] * deep]
  if (e0 || e1) {
    const e = e0 && (!e1 || Math.abs(e0[1] - wish.deep) <= Math.abs(e1[1] - wish.deep)) ? e0 : e1
    deep = e[1]; from0 = pt(a[0] + u[0] * e[0] + n[0] * e[1], a[1] + u[1] * e[0] + n[1] * e[1])
    // from one neighbour's corner to the other's, if that is nearly parallel to the street
    if (e0 && e1 && Math.abs(e1[1] - e0[1]) < .14 * l) { const L = Math.hypot(e1[0] - e0[0], e1[1] - e0[1]), x = (e1[0] - e0[0]) / L, y = (e1[1] - e0[1]) / L; back = [y * u[0] - x * n[0], y * u[1] - x * n[1]] }
  }
  const plot0 = cut(all, from0, back)
  if (!plot0) return
  let plot: Piece = plot0
  const rest: Piece[] = [], asked = wish.wide * wish.deep
  for (const q of join(others)) {
    if (useful(q)) { rest.push(q); continue }
    // nobody else could use it, so it goes with the plot
    const one = join([plot, q])
    if (one.length !== 1) return
    plot = one[0]
  }
  // too dear with all of that: they look elsewhere
  if (area(plot) > Math.max(asked * 1.8, asked + 500)) return
  if (jagged(plot) > 1.75 || !sound(p, [plot, ...rest])) return
  return { plot, extra: area(plot) - wish.wide * wish.deep, rest }
}
/** Opens the land inside a block with a dead-end lane, where no house has room at the streets there are. */
export const openUp = (p: Piece): { lane: Piece; rest: Piece[] } | undefined => {
  const m = mouth(p)
  if (!m) return
  const { a, b } = m, l = dist(a, b), u: Point = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Point = [-u[1], u[0]]
  // not to the very end, if a plot has room there
  const far = m.far > 60 ? m.far - 22 : m.far, others: Piece[] = [], home = (list: Piece[]) => list.find(q => inside(q, (a[0] + b[0]) / 2 + n[0] * 1.5, (a[1] + b[1]) / 2 + n[1] * 1.5))
  let lane: Piece | undefined = p
  for (const [o, d] of [[a, u], [b, [-u[0], -u[1]]], [[a[0] + n[0] * far, a[1] + n[1] * far], [-n[0], -n[1]]]] as [Point, Point][]) { const [over, under]: [Piece[], Piece[]] = split(lane, o, d); lane = home(over); others.push(...under, ...over.filter(x => x !== lane)); if (!lane) return }
  // wedges beside it belong to it
  const rest: Piece[] = []
  for (const q of join(others)) { const one: Piece[] = area(q) < 250 && !homely(q) ? join([lane, q]) : []; if (one.length === 1) lane = one[0]; else rest.push(q) }
  const way = lane, on = (q: Point) => way.at.some((c, k) => { const e = way.at[(k + 1) % way.at.length], L = dist(c, e) || 1, t = ((q[0] - c[0]) * (e[0] - c[0]) + (q[1] - c[1]) * (e[1] - c[1])) / L; return t > -.05 && t < L + .05 && Math.abs((q[0] - c[0]) * (e[1] - c[1]) - (q[1] - c[1]) * (e[0] - c[0])) / L < .05 })
  for (const q of rest) q.by = q.by.map((by, k) => { const c = q.at[k], e = q.at[(k + 1) % q.at.length]; return by === LAND && on([(c[0] + e[0]) / 2, (c[1] + e[1]) / 2]) ? LANE : by })
  return rest.some(homely) && rest.every(q => q.by.some(by => by !== LAND)) && sound(p, [lane, ...rest]) ? { lane, rest } : undefined
}
/** every place where a plot could start in a piece of land */
export const offers = (p: Piece) => fronts(p).filter(f => f.long >= HOUSE.wide).flatMap(f => [{ f, end: false }, { f, end: true }])

// ---------- blocks ----------
export interface Way { path: Point[]; a: number; b: number; major: boolean }
/** without points that hardly matter */
const plain = (q: Point[], most: number): Point[] => {
  if (q.length < 3) return q
  const a = q[0], b = q[q.length - 1], l = dist(a, b) || 1
  let k = 0, far = 0
  for (let i = 1; i < q.length - 1; i++) { const d = Math.abs((q[i][0] - a[0]) * (b[1] - a[1]) - (q[i][1] - a[1]) * (b[0] - a[0])) / l; if (d > far) { far = d; k = i } }
  return far < most ? [a, b] : [...plain(q.slice(0, k + 1), most), ...plain(q.slice(k), most).slice(1)]
}
/** The land between streets, up to `edge(major)` metres from their middle. Only blocks with streets all around. */
export const blocks = (ways: Way[], edge: (major: boolean) => number): Piece[] => {
  const half: { q: Point[]; to: number; major: boolean; id: number; back: boolean }[] = [], leaves = new Map<number, number[]>()
  ways.forEach((w, id) => { const q = plain(w.path, .8); for (const back of [false, true]) { const from = back ? w.b : w.a, k = half.length; half.push({ q: back ? q.slice().reverse() : q, to: back ? w.a : w.b, major: w.major, id, back }); const l = leaves.get(from); if (l) l.push(k); else leaves.set(from, [k]) } })
  const angle = (k: number) => { const { q } = half[k]; return Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) }
  for (const l of leaves.values()) l.sort((a, b) => angle(a) - angle(b))
  const seen = new Set<number>(), out: Piece[] = []
  for (let first = 0; first < half.length; first++) {
    if (seen.has(first)) continue
    const lines: { a: Point; b: Point; by: number }[] = []
    for (let k = first; !seen.has(k);) {
      seen.add(k)
      const { q, to, major, id, back } = half[k], w = edge(major)
      for (let i = 0; i + 1 < q.length; i++) { const l = dist(q[i], q[i + 1]) || 1, x = -(q[i + 1][1] - q[i][1]) / l * w, y = (q[i + 1][0] - q[i][0]) / l * w; lines.push({ a: [q[i][0] + x, q[i][1] + y], b: [q[i + 1][0] + x, q[i + 1][1] + y], by: major ? MAIN : SIDE }) }
      // the next street to the left: the land stays on the left
      const l = leaves.get(to)!, me = l.findIndex(j => half[j].id === id && half[j].back !== back); k = l[(me + l.length - 1) % l.length]
    }
    const at: Point[] = [], by: number[] = []
    lines.forEach((s, i) => {
      const r = lines[(i + lines.length - 1) % lines.length], ux = r.b[0] - r.a[0], uy = r.b[1] - r.a[1], vx = s.b[0] - s.a[0], vy = s.b[1] - s.a[1], det = ux * vy - uy * vx, c = Math.hypot(ux, uy) * Math.hypot(vx, vy)
      if (Math.abs(det) < .05 * c) { if (ux * vx + uy * vy > 0) at.push(pt((r.b[0] + s.a[0]) / 2, (r.b[1] + s.a[1]) / 2)); else { at.push(pt(...r.b as [number, number])); by.push(s.by); at.push(pt(...s.a as [number, number])) } by.push(s.by); return }
      const t = ((s.a[0] - r.a[0]) * vy - (s.a[1] - r.a[1]) * vx) / det; at.push(pt(r.a[0] + ux * t, r.a[1] + uy * t)); by.push(s.by)
    })
    const p = tidy({ at, by })
    if (p.at.length > 2 && area(p) > 300 && simple(p)) out.push(p)
  }
  return out
}
/** no side crosses another */
export const simple = ({ at }: Piece) => {
  const N = at.length, side = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) { if (!i && j === N - 1) continue; const a = at[i], b = at[i + 1], c = at[j], d = at[(j + 1) % N]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false }
  return true
}

/** Sells the land of a city, buyer by buyer, until nobody finds a place any more. `centre`: where most want to be. */
export type Event = { plot: Piece; kind: string; extra: number } | { lane: Piece }
export const settle = (land: Piece[], next: () => number, centre: Point, large = .04): { events: Event[]; left: Piece[] } => {
  let open = land.slice()
  const events: Event[] = [], reach = Math.max(1, ...land.map(p => dist(p.at[0], centre)))
  const wish = (): Wish => { const r = next(), x = next(), y = next(); return r < large ? { kind: 'large', wide: 50 + 45 * x, deep: 50 + 35 * y } : r < .55 ? { kind: 'house', wide: 16 + 9 * x, deep: 24 + 12 * y } : { kind: 'block', wide: 24 + 24 * x, deep: 30 + 14 * y } }
  for (let tired = 0; tired < 120 && open.length;) {
    const w = wish()
    let best: { s: Sale; p: Piece } | undefined, top = -Infinity
    // looks at every place in a few blocks
    for (let k = 0; k < 3; k++) {
      const p = open[next() * open.length | 0]
      for (const { f, end } of offers(p)) {
        const s = sell(p, f, end, w) ?? sell(p, f, end, w, LANE_WIDE)
        if (!s) continue
        const score = next() * .3 - dist(p.at[0], centre) / reach - Math.abs(s.extra) / (w.wide * w.deep) * .8 - s.plot.at.length * .03 - (jagged(s.plot) - 1) * 1.5 - s.rest.reduce((a, q) => a + (jagged(q) - 1) * .3, 0)
        if (score > top) { top = score; best = { s, p } }
      }
    }
    if (best) { const { s, p } = best; events.push({ plot: s.plot, kind: w.kind, extra: s.extra }); open = open.flatMap(q => q === p ? s.rest : [q]); tired = 0; continue }
    tired++
    if (tired % 40 === 0) {
      // where nobody finds a place at the streets, the city opens the land behind
      for (const p of open) { const o = reaches(p) || tired >= 80 ? openUp(p) : undefined; if (o) { events.push({ lane: o.lane }); open = open.flatMap(q => q === p ? o.rest : [q]); tired = 0 } }
      // and the last ones take what there is
      if (tired >= 80) for (const p of open) {
        let s: Sale | undefined
        for (const wish of [{ kind: 'block', wide: 26, deep: 32 }, { kind: 'house', wide: 18, deep: 26 }, { kind: 'house', wide: HOUSE.wide, deep: HOUSE.deep }]) for (const { f, end } of offers(p)) if (!s) { s = sell(p, f, end, wish); if (s) events.push({ plot: s.plot, kind: wish.kind, extra: s.extra }) }
        // what cannot be split any more has one buyer, who pays for all of it
        if (!s && fronts(p).length) { const m = area(p); s = { plot: p, extra: 0, rest: [] }; events.push({ plot: p, kind: m > 2500 ? 'large' : m > 700 ? 'block' : 'house', extra: 0 }) }
        if (s) { const { rest } = s; open = open.flatMap(q => q === p ? rest : [q]); tired = 0 }
      }
    }
  }
  return { events, left: open }
}
