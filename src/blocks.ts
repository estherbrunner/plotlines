/**
 * Divides blocks into plots in the order in which people buy (T120). Nothing is laid out in advance: every buyer takes a piece of what is left
 * of a block, and whatever nobody else could use goes with it. Used by the city (`map.ts`) and the test page `plots.html`.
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

const mm = (v: number) => Math.round(v * 1000) / 1000
export const pt = (x: number, y: number): Point => [mm(x), mm(y)]
/** a number for each place, to the millimetre */
const key = (p: Point) => Math.round(p[0] * 1000) * 1e8 + Math.round(p[1] * 1000)
export const dist = (a: Point, b: Point) => { const x = a[0] - b[0], y = a[1] - b[1]; return Math.sqrt(x * x + y * y) }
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
  const from = new Map<number, Side[]>(), out: Piece[] = [], used = new Set<Side>()
  for (const s of sides) { const k = key(s.a), l = from.get(k); if (l) l.push(s); else from.set(k, [s]) }
  for (const first of sides) {
    if (used.has(first)) continue
    const at: Point[] = [], by: number[] = []
    let s: Side | undefined = first
    while (s && !used.has(s)) {
      used.add(s); at.push(s.a); by.push(s.by)
      const all: Side[] = from.get(key(s.b)) ?? [], a: Point = s.a, b: Point = s.b
      if (all.length < 2) { s = all[0]; continue }
      const next: Side[] = all.filter(x => !used.has(x))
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
export const tidy = (p: Piece): Piece => {
  let { at, by } = p
  for (let again = true; again && at.length > 3;) {
    again = false
    for (let k = 0; k < at.length; k++) {
      const h = (k + at.length - 1) % at.length, a = at[h], b = at[k], c = at[(k + 1) % at.length], l = dist(a, c), ab = dist(a, b), bc = dist(b, c)
      // there and back again: nothing lies between
      if (ab > .02 && bc > .02 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0 && Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / Math.max(ab, bc) < .03) { const more = ab > bc ? by[h] : by[k]; by = by.map((x, i) => i === h ? more : x).filter((_, i) => i !== k); at = at.filter((_, i) => i !== k); again = true; break }
      if (bc < .02 || by[h] === by[k] && l > 0 && Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l < .02 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0) { at = at.filter((_, i) => i !== k); by = by.filter((_, i) => i !== k); again = true; break }
    }
  }
  return { at, by }
}
/** cuts along the line through `o` with normal `n`: what lies in its direction, and the rest */
export const split = (p: Piece, o: Point, n: Point): [Piece[], Piece[]] => {
  const all = area(p)
  let first: [Piece[], Piece[]] | undefined
  // a cut that runs almost along a side can go wrong: then a few centimetres beside it
  for (const d of [0, .05, -.05, .12, -.12]) { const s = halves(p, d ? [o[0] + n[0] * d, o[1] + n[1] * d] : o, n); if (Math.abs(sum(s[0]) + sum(s[1]) - all) < 1) return s; first ??= s }
  return first!
}
const sum = (list: Piece[]) => { let a = 0; for (const p of list) a += area(p); return a }
const halves = (p: Piece, o: Point, n: Point): [Piece[], Piece[]] => {
  const off = (q: Point) => { const d = (q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1]; return Math.abs(d) < .02 ? 0 : d }, N = p.at.length, over: Side[] = [], under: Side[] = [], on = new Map<number, Point>(), along: [number, number][] = []
  for (let k = 0; k < N; k++) {
    const a = p.at[k], b = p.at[(k + 1) % N], by = p.by[k], da = off(a), db = off(b)
    if (!da) on.set(key(a), a)
    if (!da && !db) { ((a[1] - b[1]) * n[0] + (b[0] - a[0]) * n[1] > 0 ? over : under).push({ a, b, by }); along.push([key(a), key(b)]) }
    else if (da * db < 0) { const t = da / (da - db), c = pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); on.set(key(c), c); (da > 0 ? over : under).push({ a, b: c, by }); (da > 0 ? under : over).push({ a: c, b, by }) }
    else (da + db > 0 ? over : under).push({ a, b, by })
  }
  // the land lies to the left of a side
  const t = (q: Point) => q[0] * n[1] - q[1] * n[0], list = [...on.values()].sort((a, b) => t(a) - t(b))
  for (let k = 0; k + 1 < list.length; k++) { const a = list[k], b = list[k + 1]; const x = key(a), y = key(b); if (along.some(([c, d]) => c === x && d === y || c === y && d === x) || !inside(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue; over.push({ a, b, by: LAND }); under.push({ a: b, b: a, by: LAND }) }
  return [trace(over), trace(under)]
}
/** Pieces that lie next to each other as one, or as several where they do not touch. Where they lie around something else, they stay apart: a piece of land has no holes. No land gets lost. */
export const join = (pieces: Piece[]): Piece[] => {
  if (pieces.length < 2) return pieces
  const all = merge(pieces)
  if (Math.abs(sum(all) - sum(pieces)) < 2) return all
  const out: Piece[] = []
  for (const p of pieces) { const k = out.findIndex(q => { const m = merge([q, p]); return m.length === 1 && Math.abs(area(m[0]) - area(q) - area(p)) < 1 }); if (k < 0) out.push(p); else out[k] = merge([out[k], p])[0] }
  return out
}
const merge = (pieces: Piece[]): Piece[] => {
  const corners = pieces.flatMap(p => p.at), sides = new Map<number, Side[]>()
  for (const p of pieces) for (let k = 0; k < p.at.length; k++) {
    const a = p.at[k], b = p.at[(k + 1) % p.at.length], l = dist(a, b), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, cuts: { c: Point; t: number }[] = []
    for (const c of corners) { const x = c[0] - a[0], y = c[1] - a[1], o = x * uy - y * ux; if (o > .03 || o < -.03) continue; const t = x * ux + y * uy; if (t > .02 && t < l - .02) cuts.push({ c, t }) }
    const all = cuts.length ? [a, ...cuts.sort((x, y) => x.t - y.t).map(x => x.c), b] : [a, b]
    for (let i = 0; i + 1 < all.length; i++) { const s = { a: all[i], b: all[i + 1], by: p.by[k] }, x = key(s.a), y = key(s.b); if (x === y) continue; const back = sides.get(y), twin = back ? back.findIndex(o => key(o.b) === x) : -1; if (twin >= 0) back!.splice(twin, 1); else { const l = sides.get(x); if (l) { if (!l.some(o => key(o.b) === y)) l.push(s) } else sides.set(x, [s]) } }
  }
  return trace([...sides.values()].flat())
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
export interface Front { k: number; n: number; long: number }
export const fronts = (p: Piece): Front[] => {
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
export const along = (p: Piece, f: Front, d: number): Point => {
  const N = p.at.length
  for (let i = 0; i < f.n; i++) { const a = p.at[(f.k + i) % N], b = p.at[(f.k + i + 1) % N], l = dist(a, b); if (d <= l + 1e-6 || i === f.n - 1) { const t = Math.min(1, d / l); return t > 1 - 1e-6 ? b : pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) } d -= l }
  return p.at[f.k]
}
const box = (a: Point, b: Point, deep: number, from = 0): Point[] => { const l = dist(a, b) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; return [[a[0] + nx * from, a[1] + ny * from], [b[0] + nx * from, b[1] + ny * from], [b[0] + nx * deep, b[1] + ny * deep], [a[0] + nx * deep, a[1] + ny * deep]] }
/** is there room for a house at one of its streets? */
export const homely = (p: Piece) => fronts(p).some(f => { for (let d = 0; d + HOUSE.wide <= f.long + .1; d += 2) if (within(p, box(along(p, f, d), along(p, f, Math.min(f.long, d + HOUSE.wide)), HOUSE.deep, .8))) return true; return false })
/** corners sharper than this are left to nobody, and buyers like all of theirs between the other two; degrees */
const SHARP = 30, FROM = 75, TO = 105
/** land that is left over is nowhere narrower than this, so that somebody can build on it; only room for a lane may be kept free, metres */
const NECK = 20, SPARED = [LANE_WIDE - .2, LANE_WIDE + .4]
/** the angle inside at a corner, degrees */
export const angle = ({ at }: Piece, k: number) => { const N = at.length, a = at[(k + N - 1) % N], b = at[k], c = at[(k + 1) % N], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; return 180 - Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180 / Math.PI }
/** is it a corner between streets only, which no buyer can change? */
export const given = ({ by }: Piece, k: number) => by[k] !== LAND && by[(k + by.length - 1) % by.length] !== LAND
/** corners, without those where only the street bends a little */
export const corners = (p: Piece) => { let n = 0; for (let k = 0; k < p.at.length; k++) if (!given(p, k) || Math.abs(angle(p, k) - 180) > 23) n++; return n }
/** corners buyers do not like */
export const skewed = (p: Piece) => { let n = 0; for (let k = 0; k < p.at.length; k++) if (!given(p, k)) { const a = angle(p, k); if (a < FROM - .5 || a > TO + .5) n++ } return n }
export const sharp = (p: Piece) => { let n = 0; for (let k = 0; k < p.at.length; k++) if (!given(p, k) && angle(p, k) < SHARP) n++; return n }
/** places narrower than `least` */
export const necks = (p: Piece, least = LANE_WIDE - .1) => narrow(p, least)[0]
/** how many places are narrower than `least`, without those just as wide as a lane; and how many of those */
const narrow = (p: Piece, least = NECK): [number, number] => {
  const { at } = p, N = at.length
  let n = 0, spared = 0
  for (let k = 0; k < N; k++) {
    const v = at[k], free = given(p, k), h = (k + N - 1) % N, reflex = angle(p, k) > 185
    for (let j = 0; j < N; j++) {
      if (j === k || j === h || free && p.by[j] !== LAND) continue
      const a = at[j], b = at[(j + 1) % N], L = dist(a, b); if (!L) continue
      const t = ((v[0] - a[0]) * (b[0] - a[0]) + (v[1] - a[1]) * (b[1] - a[1])) / L
      let q: Point
      if (t > .05 && t < L - .05) q = [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]
      else if (reflex && t <= .05 && j > k && j !== (k + 1) % N && angle(p, j) > 185) q = a
      else continue
      const d = dist(v, q)
      // where two plots meet in a point, nothing is left between them
      if (d < .3) n++
      else if (d < least && inside(p, (v[0] + q[0]) / 2, (v[1] + q[1]) / 2)) { if (d > SPARED[0] && d < SPARED[1]) spared++; else n++ }
    }
  }
  return [n, spared]
}

/** A strip as wide as a lane, that starts at the end of a front and follows the plot next door: its side there from `a` in direction `d`, the other one from `b`. */
interface Strip { a: Point; b: Point; d: Point; /** from a across to b */ m: Point; far: number; gain: number }
const strips = (p: Piece, any = false): Strip[] => {
  const N = p.at.length, out: Strip[] = []
  const add = (a: Point, d: Point, m: Point, u: Point) => {
    const w = LANE_WIDE / (m[0] * u[0] + m[1] * u[1]), b = pt(a[0] + u[0] * w, a[1] + u[1] * w), at = (o: Point, y: number): Point => [o[0] + d[0] * y, o[1] + d[1] * y]
    let far = 0, gain = 0
    while (far < LONGEST && within(p, [at(a, .8), at(b, .8), at(b, far + 5), at(a, far + 5)])) far += 5
    if (far < 20) return
    // what matters is how much land it reaches beyond the first row
    for (let y = 6; y < far; y += 12) for (const s of [-1, 1]) for (let x = 9; x < 45; x += 11) { const c = s > 0 ? b : a; if (!inside(p, c[0] + d[0] * y + m[0] * s * x, c[1] + d[1] * y + m[1] * s * x)) break; gain++ }
    if (gain > 4) out.push({ a, b, d, m, far, gain })
  }
  for (const f of fronts(p)) {
    if (f.long < LANE_WIDE - .05) continue
    const prev = (f.k + N - 1) % N, next = (f.k + f.n) % N
    for (const end of [false, true]) {
      const e = end ? next : prev, o = end ? p.at[next] : p.at[f.k]
      if (p.by[e] !== LAND) continue
      const s = p.at[e], t = p.at[(e + 1) % N], L = dist(s, t) || 1, d: Point = end ? [(t[0] - s[0]) / L, (t[1] - s[1]) / L] : [(s[0] - t[0]) / L, (s[1] - t[1]) / L], m: Point = end ? [-d[1], d[0]] : [d[1], -d[0]]
      const q = along(p, f, end ? f.long - LANE_WIDE : LANE_WIDE), l = dist(o, q) || 1, u: Point = [(q[0] - o[0]) / l, (q[1] - o[1]) / l]
      if (m[0] * u[0] + m[1] * u[1] < .8 || L < 8) continue
      const left = f.long - LANE_WIDE; if (left > .6 && left < HOUSE.wide) continue
      add(o, d, m, u); if (any && out.length) return out
    }
    // where nobody has built yet there is nothing to follow
    if (p.by[prev] !== LAND && p.by[next] !== LAND && f.long > LANE_WIDE + 2 * HOUSE.wide) for (const x of [.5, .35, .65]) {
      const y = f.long * x - LANE_WIDE / 2, a = along(p, f, y), b = along(p, f, y + LANE_WIDE), l = dist(a, b) || 1, u: Point = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
      if (y < HOUSE.wide || y + LANE_WIDE > f.long - HOUSE.wide) continue
      add(a, [-u[1], u[0]], u, u); if (any && out.length) return out
    }
  }
  return out.sort((a, b) => b.gain - a.gain)
}
/** does it reach further back than the plots at its streets will? */
export const reaches = (p: Piece) => { let front = 0; for (const f of fronts(p)) front += f.long; return area(p) > INNER && area(p) > front * 38 }
/** land that somebody can still use: a house fits at its street, and if there is much behind, a lane can lead in */
export const useful = (p: Piece) => reaches(p) ? strips(p, true).length > 0 : homely(p)
/** 1 for a square, more for what is long, thin or jagged */
export const jagged = (p: Piece) => { let l = 0; for (let k = 0; k < p.at.length; k++) l += dist(p.at[k], p.at[(k + 1) % p.at.length]); return l / 4 / Math.sqrt(area(p)) }
/** nothing got lost or counted twice */
const sound = (whole: Piece, parts: Piece[]) => Math.abs(parts.reduce((a, q) => a - area(q), area(whole))) < 1 && parts.every(simple)

export interface Wish { wide: number; deep: number; kind: string }
export interface Sale { plot: Piece; /** m² it got beyond its wish */ extra: number; rest: Piece[]; score: number }
/** the share of the ground a plot lacks to have no corner that points inwards: above STEPPED it looks like an L */
export const hollow = (p: Piece) => {
  const list = p.at.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: Point[]) => { const out: Point[] = []; for (const c of l) { while (out.length > 1) { const a = out[out.length - 2], b = out[out.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; out.pop() } out.push(c) } out.pop(); return out }
  return 1 - area(p) / (area({ at: [...half(list), ...half(list.reverse())], by: [] }) || 1)
}
export const STEPPED = .06
/** how much each corner beyond four puts a buyer off, on their own plot and on the land they leave */
const ODD = .4, LEFT = .1
/** how much a buyer likes a plot; 0 would be perfect */
const liking = (plot: Piece, wish: Wish) => { const m = wish.wide * wish.deep, a = area(plot); return -.32 * skewed(plot) - ODD * Math.max(0, corners(plot) - 4) - 3 * Math.max(0, hollow(plot) - .02) - .5 * Math.abs(a - m) / m - .8 * (jagged(plot) - 1) - 1.5 * sharp(plot) - .5 * Math.min(2, necks(plot)) }
type Line = { o: Point; n: Point }
/** The best plot for a buyer in a piece of land: at the end of a front, or a lane's width away from it. Its sides meet corners and edges that are there, or stand at right angles. Nothing if every cut would leave land that is of no use. */
export const sell = (p: Piece, wish: Wish, next: () => number = () => .5): Sale | undefined => {
  const N = p.at.length, tries: { plot: Piece; others: Piece[]; hope: number }[] = [], was = narrow(p)
  for (const f of fronts(p)) if (f.long >= HOUSE.wide) for (const end of [false, true]) for (const skip of [0, LANE_WIDE]) {
    const room = f.long - skip; if (room < HOUSE.wide || skip && !reaches(p)) continue
    const at = (d: number) => along(p, f, end ? f.long - d : d), o = at(skip), s = end ? -1 : 1
    const far = at(Math.min(f.long, skip + wish.wide)), l = dist(o, far) || 1, u: Point = [(far[0] - o[0]) / l, (far[1] - o[1]) / l], n: Point = [-u[1] * s, u[0] * s]
    const seen = p.at.map((c, k) => ({ c, k, x: (c[0] - o[0]) * u[0] + (c[1] - o[1]) * u[1], y: (c[0] - o[0]) * n[0] + (c[1] - o[1]) * n[1] })).filter(c => c.x > -8 && c.x < wish.wide * 2.2 && c.y > -8 && c.y < wish.deep * 2.2)
    // the near side: the plot next door, the other street, or a right angle
    const e = end ? (f.k + f.n) % N : (f.k + N - 1) % N, near: Line[] = []
    let lean: Point = n
    if (!skip && p.by[e] === LAND) { const a = p.at[e], b = p.at[(e + 1) % N], x = dist(a, b) || 1, m: Point = [-(b[1] - a[1]) / x, (b[0] - a[0]) / x]; if (m[0] * u[0] + m[1] * u[1] > .5) { near.push({ o, n: m }); lean = [-m[1] * s, m[0] * s]; if (lean[0] * n[0] + lean[1] * n[1] < 0) lean = [-lean[0], -lean[1]] } else near.push({ o, n: u }) }
    else if (skip && p.by[e] === LAND) { const a = p.at[e], b = p.at[(e + 1) % N], x = dist(a, b) || 1, m: Point = [-(b[1] - a[1]) / x, (b[0] - a[0]) / x]; if (m[0] * u[0] + m[1] * u[1] > .8) { near.push({ o: [p.at[end ? e : f.k][0] + m[0] * LANE_WIDE, p.at[end ? e : f.k][1] + m[1] * LANE_WIDE], n: m }); lean = [-m[1] * s, m[0] * s] } else continue }
    else if (skip) continue
    // the far side
    const sides: (Line | undefined)[] = [], side = (d: number, dir: Point) => { const c = dir[0] * n[0] + dir[1] * n[1]; if (d >= HOUSE.wide && d <= room - HOUSE.wide * .7 && c > .96) sides.push({ o: at(skip + d), n: [-dir[1] * s, dir[0] * s] }) }
    const wides = new Set<number>([wish.wide]); let run = 0
    for (let i = 0; i < f.n; i++) { run += dist(p.at[(f.k + i) % N], p.at[(f.k + i + 1) % N]); const d = (end ? f.long - run : run) - skip; if (d > wish.wide * .65 && d < wish.wide * 1.5) wides.add(d) }
    for (const c of seen) if (c.y > HOUSE.deep * .8 && c.x > wish.wide * .65 && c.x < wish.wide * 1.5) wides.add(c.x)
    for (const d of wides) { side(d, n); if (lean !== n) side(d, lean); const q = at(skip + d); for (const { c, y } of seen) if (y > HOUSE.deep * .8) { const L = dist(q, c); side(d, [(c[0] - q[0]) / L, (c[1] - q[1]) / L]) } }
    if (room < wish.wide * 1.7) sides.push(undefined)
    for (const far of sides) {
      const others: Piece[] = [], home = (list: Piece[], by: Point) => list.find(q => inside(q, by[0], by[1]))
      const m0 = at(skip + Math.min(room, HOUSE.wide) / 2), by: Point = [m0[0] + n[0] * 1.2, m0[1] + n[1] * 1.2]
      const cut = (q: Piece, l: Line, others: Piece[]) => { const [over, under] = split(q, l.o, l.n), mine = home(over, by); others.push(...under, ...over.filter(x => x !== mine)); return mine }
      let all: Piece | undefined = p
      for (const l of [...near, ...far ? [far] : p.by[end ? (f.k + N - 1) % N : (f.k + f.n) % N] === LAND ? [{ o: at(f.long), n: (() => { const k = end ? (f.k + N - 1) % N : (f.k + f.n) % N, a = p.at[k], b = p.at[(k + 1) % N], x = dist(a, b) || 1, m: Point = [-(b[1] - a[1]) / x, (b[0] - a[0]) / x]; return m[0] * u[0] + m[1] * u[1] < -.5 ? m : [-u[0], -u[1]] as Point })() }] : []]) if (all) all = cut(all, l, others)
      if (!all) continue
      // the back: parallel to the street, at right angles to a side, or along what is there; or all the way
      const backs: (Line | undefined)[] = [undefined], back = (q: Point, dir: Point) => { const c = dir[0] * u[0] + dir[1] * u[1]; if (Math.abs(c) < .96) return; const w: Point = c < 0 ? [-dir[0], -dir[1]] : dir; backs.push({ o: q, n: [w[1] * s, -w[0] * s] }) }
      const flank: Point[] = [n, lean, ...far ? [[far.n[1] * s, -far.n[0] * s] as Point] : []], square: Point[] = flank.map(d => [d[1], -d[0]])
      const deep = pt(o[0] + n[0] * wish.deep, o[1] + n[1] * wish.deep); for (const d of square) back(deep, d)
      const marks = seen.filter(c => c.y >= HOUSE.deep && c.y > wish.deep * .65 && c.y < wish.deep * 1.5 && c.x < (far ? dist(o, far.o) : room) + 8)
      for (const c of marks) { for (const d of square) back(c.c, d); for (const q of [p.at[(c.k + 1) % N], p.at[(c.k + N - 1) % N], ...marks.map(m => m.c)]) { const L = dist(q, c.c); if (L > 3) back(c.c, [(q[0] - c.c[0]) / L, (q[1] - c.c[1]) / L]) } }
      const done = new Set<string>()
      for (const b of backs) {
        const more = others.slice(), plot = b ? cut(all, b, more) : all
        if (!plot) continue
        const id = `${plot.at.length} ${area(plot).toFixed(1)}`; if (done.has(id)) continue; done.add(id)
        const chance = next() * .12
        if (area(plot) < wish.wide * wish.deep * 1.9 + 200) tries.push({ plot, others: more, hope: liking(plot, wish) + chance })
      }
    }
  }
  tries.sort((a, b) => b.hope - a.hope)
  let best: Sale | undefined
  for (const { plot: first, others, hope } of tries.slice(0, 160)) {
    if (best && hope <= best.score) break
    let plot = first, fine = true
    const rest: Piece[] = [], bits = join(others)
    for (const q of bits) {
      const [tight, spared] = narrow(q)
      if (!sharp(q) && useful(q) && tight <= was[0] && (spared <= was[1] || openUp(q))) { rest.push(q); continue }
      // nobody else could use it, so it goes with the plot
      const one = area(q) < wish.wide * wish.deep * .9 + 200 ? join([plot, q]) : []
      if (one.length !== 1) { fine = false; break }
      plot = one[0]
    }
    if (!fine || area(plot) > Math.max(wish.wide * wish.deep * 1.9, wish.wide * wish.deep + 500)) continue
    const score = (plot === first ? hope : liking(plot, wish)) - .1 * (rest.reduce((a, q) => a + skewed(q), 0) - skewed(p)) - LEFT * (rest.reduce((a, q) => a + corners(q), 0) - corners(p))
    if ((!best || score > best.score) && score > -2.2 && sound(p, [plot, ...rest])) best = { plot, extra: area(plot) - wish.wide * wish.deep, rest, score }
  }
  return best
}
/** marks the sides of a piece of land that lie at a lane */
export const facing = (q: Piece, way: Piece) => {
  const on = (q: Point) => way.at.some((c, k) => { const e = way.at[(k + 1) % way.at.length], L = dist(c, e) || 1, t = ((q[0] - c[0]) * (e[0] - c[0]) + (q[1] - c[1]) * (e[1] - c[1])) / L; return t > -.05 && t < L + .05 && Math.abs((q[0] - c[0]) * (e[1] - c[1]) - (q[1] - c[1]) * (e[0] - c[0])) / L < .05 }), at: Point[] = [], by: number[] = []
  // corners of the lane on a side part what faces the lane from what does not
  q.at.forEach((c, k) => { const e = q.at[(k + 1) % q.at.length], L = dist(c, e) || 1, cuts = q.by[k] !== LAND ? [] : way.at.map(w => ({ w, t: ((w[0] - c[0]) * (e[0] - c[0]) + (w[1] - c[1]) * (e[1] - c[1])) / L, o: Math.abs((w[0] - c[0]) * (e[1] - c[1]) - (w[1] - c[1]) * (e[0] - c[0])) / L })).filter(w => w.o < .05 && w.t > .05 && w.t < L - .05).sort((a, b) => a.t - b.t).map(w => w.w); for (const x of [c, ...cuts]) { at.push(x); by.push(q.by[k]) } })
  q.at = at; q.by = by.map((x, k) => { const c = at[k], e = at[(k + 1) % at.length]; return x === LAND && on([(c[0] + e[0]) / 2, (c[1] + e[1]) / 2]) ? LANE : x })
  return q
}
/** a lane, the corners `a` and `b` of its mouth and its direction, and the land beside it */
export interface Opening { lane: Piece; rest: Piece[]; a: Point; b: Point; d: Point }
/** Opens the land inside a block with a dead-end lane along a plot that is there. It can go on later, from its end or its side. */
export const openUp = (p: Piece): Opening | undefined => {
  const wasNecks = narrow(p)[0], wasSharp = sharp(p)
  let best: Opening | undefined, top = -Infinity
  for (const { a, b, d, m, far, gain } of strips(p).slice(0, 6)) {
    // to the end, or with room for a plot there, or as far as the plots beside it
    const ends = new Set<number>([Infinity]); if (far - 22 >= 20) ends.add(far - 22)
    for (const c of p.at) { const y = (c[0] - a[0]) * d[0] + (c[1] - a[1]) * d[1]; if (y >= 20 && y < far - 12) ends.add(y) }
    for (const go of ends) {
      const others: Piece[] = [], home = (list: Piece[]) => list.find(q => inside(q, (a[0] + b[0]) / 2 + d[0] * 2.5, (a[1] + b[1]) / 2 + d[1] * 2.5))
      let lane: Piece | undefined = p
      for (const [o, n] of [[a, m], [b, [-m[0], -m[1]]], ...go < Infinity ? [[[a[0] + d[0] * go, a[1] + d[1] * go], [-d[0], -d[1]]]] : []] as [Point, Point][]) { const [over, under]: [Piece[], Piece[]] = split(lane, o, n); lane = home(over); others.push(...under, ...over.filter(x => x !== lane)); if (!lane) break }
      if (!lane || area(lane) > (LONGEST + 20) * LANE_WIDE) continue
      const rest = join(others)
      for (const q of rest) facing(q, lane)
      if (!rest.length || !rest.every(q => q.by.some(x => x !== LAND) && (homely(q) || useful(q)) && sharp(q) <= wasSharp && narrow(q)[0] <= wasNecks) || !sound(p, [lane, ...rest])) continue
      const score = gain * (go === Infinity ? 1 : go / far) - rest.reduce((s, q) => s + skewed(q) * 1.5 + (reaches(q) ? 4 : 0), 0) - skewed(lane)
      if (score > top) { top = score; best = { lane, rest, a, b, d } }
    }
  }
  return best
}

// ---------- blocks ----------
export interface Way { path: Point[]; a: number; b: number; major: boolean }
/** without points that hardly matter */
export const plain = (q: Point[], most: number): Point[] => {
  if (q.length < 3) return q
  const a = q[0], b = q[q.length - 1], l = dist(a, b) || 1
  let k = 0, far = 0
  for (let i = 1; i < q.length - 1; i++) { const d = Math.abs((q[i][0] - a[0]) * (b[1] - a[1]) - (q[i][1] - a[1]) * (b[0] - a[0])) / l; if (d > far) { far = d; k = i } }
  return far < most ? [a, b] : [...plain(q.slice(0, k + 1), most), ...plain(q.slice(k), most).slice(1)]
}
/** An outline from lines that follow each other: each goes on until it meets the next. `open`: the last does not meet the first. */
export const outline = (lines: { a: Point; b: Point; by: number }[], open = false): Piece => {
  const at: Point[] = [], by: number[] = []
  lines.forEach((s, i) => {
    if (open && !i) { at.push(pt(s.a[0], s.a[1])); by.push(s.by); return }
    const r = lines[(i + lines.length - 1) % lines.length], ux = r.b[0] - r.a[0], uy = r.b[1] - r.a[1], vx = s.b[0] - s.a[0], vy = s.b[1] - s.a[1], det = ux * vy - uy * vx, c = Math.hypot(ux, uy) * Math.hypot(vx, vy)
    if (Math.abs(det) < .05 * c) { if (ux * vx + uy * vy > 0) at.push(pt((r.b[0] + s.a[0]) / 2, (r.b[1] + s.a[1]) / 2)); else { at.push(pt(r.b[0], r.b[1])); by.push(s.by); at.push(pt(s.a[0], s.a[1])) } by.push(s.by); return }
    const t = ((s.a[0] - r.a[0]) * vy - (s.a[1] - r.a[1]) * vx) / det; at.push(pt(r.a[0] + ux * t, r.a[1] + uy * t)); by.push(s.by)
  })
  return { at, by }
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
    const p = tidy(outline(lines))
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

/** Sells the land of a city, buyer by buyer, until nobody finds a place any more. */
export type Event = { plot: Piece; kind: string; extra: number } | { lane: Piece }
/** do two pieces share a stretch of border? */
export const touch = (p: Piece, q: Piece) => p.at.some((a, k) => { const b = p.at[(k + 1) % p.at.length], L = dist(a, b); return L > .5 && q.at.some((c, i) => { const e = q.at[(i + 1) % q.at.length], t = (x: Point) => ((x[0] - a[0]) * (b[0] - a[0]) + (x[1] - a[1]) * (b[1] - a[1])) / L, o = (x: Point) => Math.abs((x[0] - a[0]) * (b[1] - a[1]) - (x[1] - a[1]) * (b[0] - a[0])) / L; return o(c) < .05 && o(e) < .05 && Math.min(L, Math.max(t(c), t(e))) - Math.max(0, Math.min(t(c), t(e))) > .5 }) })
/** The part of a lane beyond the last lane that leaves it, if nobody needs it: a plot beside it buys it. Gives the shorter lane, and which plots become what: the buyer's, and those that no longer face the lane there. */
export const trim = (l: Opening, lanes: Opening[], plots: Piece[]): { lane: Piece; now: Map<number, Piece> } | undefined => {
  const y = (q: Point) => (q[0] - l.a[0]) * l.d[0] + (q[1] - l.a[1]) * l.d[1]
  let last = 0
  for (const o of lanes) if (o !== l && touch(o.lane, l.lane) && Math.min(y(o.a), y(o.b)) > 1) last = Math.max(last, y(o.a), y(o.b))
  if (!last || Math.max(...l.lane.at.map(y)) - last < 1) return
  const [over, under] = split(l.lane, [l.a[0] + l.d[0] * last, l.a[1] + l.d[1] * last], l.d)
  if (over.length !== 1 || under.length !== 1) return
  const [stub] = over, next = plots.map((p, k) => ({ p, k })).filter(({ p }) => touch(p, stub))
  // everybody beside it needs another way out
  const others = [...lanes.filter(o => o !== l).map(o => o.lane), under[0]]
  if (!next.every(({ p }) => p.by.some(x => x === SIDE || x === MAIN) || others.some(o => touch(p, o)))) return
  const facing = (p: Piece): Piece => ({ at: p.at, by: p.by.map((x, i) => x === SIDE || x === MAIN ? x : others.some(o => touch({ at: [p.at[i], p.at[(i + 1) % p.at.length]], by: [] }, o)) ? LANE : LAND) })
  let best: { plot: number; now: Piece } | undefined, top = -Infinity
  for (const { p, k } of next) {
    const [one, ...more] = join([p, { at: stub.at, by: stub.by.map(() => LAND) }]); if (!one || more.length || !simple(one)) continue
    const now = facing(one)
    const s = -skewed(now) - .5 * corners(now) - 2 * narrow(now, LANE_WIDE - .1)[0] - 3 * sharp(now) + skewed(p) + .5 * corners(p)
    if (s > top) { top = s; best = { plot: k, now } }
  }
  return best && { lane: under[0], now: new Map([...next.map(({ p, k }): [number, Piece] => [k, facing(p)]), [best.plot, best.now]]) }
}
/** how far back the last buyer at a street has to take what nobody else wants, metres */
const LAST = 55
/** The part of leftover land behind one of its fronts, between the sides there, not deeper than `LAST`; and the rest. Nothing if the land is a sensible plot as it is. */
export const trunk = (p: Piece): { plot: Piece; rest: Piece[] } | undefined => {
  const N = p.at.length, whole = { hollow: hollow(p), corners: corners(p) }
  let best: { plot: Piece; rest: Piece[] } | undefined, top = -Infinity, deepest = Infinity
  for (const f of fronts(p)) {
    if (f.long < HOUSE.wide) continue
    const e = (f.k + f.n) % N, a = p.at[f.k], b = p.at[e], l = dist(a, b) || 1, u: Point = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: Point = [-u[1], u[0]], deep = Math.max(...p.at.map(c => (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]))
    deepest = Math.min(deepest, deep)
    // along the plots next door if they stand about square to the street
    const on = (c: Point, d: Point): Point => { const m = dist(c, d) || 1, v: Point = [(d[0] - c[0]) / m, (d[1] - c[1]) / m]; return v[0] * n[0] + v[1] * n[1] > .94 ? v : n }
    const va = on(a, p.at[(f.k + N - 1) % N]), vb = on(b, p.at[(e + 1) % N]), by: Point = [(a[0] + b[0]) / 2 + n[0] * 1.5, (a[1] + b[1]) / 2 + n[1] * 1.5]
    for (const far of [LAST, 40, 30]) {
      const rest: Piece[] = []; let plot: Piece | undefined = p
      for (const [o, d] of [[a, [-va[1], va[0]]], [b, [-vb[1], vb[0]]], ...deep > far + 4 ? [[pt(a[0] + n[0] * far, a[1] + n[1] * far), n]] : []] as [Point, Point][]) { if (!plot) break; const parts: Piece[] = split(plot, o, d).flat(); plot = parts.find(q => inside(q, by[0], by[1])); rest.push(...parts.filter(q => q !== plot)) }
      if (!plot || !homely(plot) || !simple(plot)) continue
      const score = Math.min(1, area(plot) / 1500) - 6 * hollow(plot) - .3 * Math.max(0, corners(plot) - 4) - 2 * sharp(plot) + (p.by[f.k] === LANE ? -.5 : 0)
      if (score > top) { top = score; best = { plot, rest: join(rest) } }
    }
  }
  return best && (whole.hollow > .12 || whole.corners > 6 || deepest > LAST + 15) && area(best.plot) < area(p) * .97 ? best : undefined
}
export const settle = (land: Piece[], next: () => number, large = .04): { events: Event[]; left: Piece[]; ways: Opening[] } => {
  let open = land.slice()
  const events: Event[] = [], ways: Opening[] = []
  const wish = (): Wish => { const r = next(), x = next(), y = next(); return r < large ? { kind: 'large', wide: 50 + 45 * x, deep: 50 + 35 * y } : r < .55 ? { kind: 'house', wide: 16 + 9 * x, deep: 24 + 12 * y } : { kind: 'block', wide: 24 + 24 * x, deep: 30 + 14 * y } }
  // a lane is only worth it if somebody would buy a part of the land at it; otherwise one buyer takes all of it
  const plain: Wish[] = [{ kind: 'block', wide: 26, deep: 32 }, { kind: 'house', wide: 18, deep: 26 }, { kind: 'house', wide: HOUSE.wide, deep: HOUSE.deep }]
  const serves = (rest: Piece[]) => rest.filter(q => q.by.includes(LANE)).length > 1 || rest.some(q => q.by.includes(LANE) && plain.some(w => sell(q, w)?.plot.by.includes(LANE)))
  const take = (p: Piece, s: Sale, kind: string) => { events.push({ plot: s.plot, kind, extra: s.extra }); open = open.flatMap(q => q === p ? s.rest : [q]) }
  for (let tired = 0; open.length;) {
    const w = wish()
    let best: { s: Sale; p: Piece } | undefined
    for (let k = 0; k < Math.min(2, open.length); k++) { const p = open[next() * open.length | 0], s = sell(p, w, next); if (s && (!best || s.score > best.s.score)) best = { s, p } }
    // at first buyers are choosy, later they take what there is
    if (best && best.s.score > -.7 - tired * .12) { take(best.p, best.s, w.kind); tired = 0; continue }
    if (++tired < 8) continue
    // where nobody finds a place at the streets, the city opens the land behind
    tired = 0
    let opened = false
    for (const p of open) { const o = reaches(p) ? openUp(p) : undefined; if (o && serves(o.rest)) { events.push({ lane: o.lane }); ways.push(o); open = open.flatMap(q => q === p ? o.rest : [q]); opened = true } }
    if (opened) continue
    for (const p of open) {
      let sold = false
      for (const w of plain) { const s = area(p) > 700 ? sell(p, w, next) : undefined; if (s) { take(p, s, w.kind); sold = true; break } }
      // what cannot be split any more has one buyer, who pays for all of it
      if (sold) continue
      // of land that goes far back or round corners the last buyer takes what lies behind the street; neighbours take the rest in time
      const part = trunk(p), { plot, rest } = part ?? { plot: p, rest: [] }, m = area(plot); take(p, { plot, extra: 0, rest: rest.filter(q => useful(q) && q.by.some(k => k !== LAND)), score: 0 }, m > 2500 ? 'large' : m > 700 ? 'block' : 'house')
    }
  }
  for (const l of ways) {
    const sold = events.flatMap(e => 'plot' in e ? [e] : []), t = trim(l, ways, sold.map(e => e.plot)); if (!t) continue
    for (const e of events) if ('lane' in e && e.lane === l.lane) e.lane = t.lane
    l.lane = t.lane; for (const [k, now] of t.now) sold[k].plot = now
  }
  return { events, left: open, ways }
}
