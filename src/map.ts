import { Rng } from './rng.ts'
import { plan, HALF, INCLINE, VERGE, type Branch, type Network, type Street } from './streets.ts'
import type { Ground } from './ground.ts'
import { behind, buildable, passing } from './line.ts'
import { SEEN, extent as whole, yard, yardOf, type Rays } from './yard.ts'

export const BLOCK = 100
/** a land tile is this many times BLOCK wide */
export const TILE = 6
/** nobody builds on slopes above this */
export const STEEP = .3
/** a tunnel is worth looking at where a hill rises this many metres above the straight line */
const RIDGE = 30
/** depths tried for a plot, in metres, the deepest that fits wins */
const DEPTHS = [42, 36, 30, 24, 18]
/** the same for plots that end at water or a steep slope, whose two sides may differ in depth */
const SKEWED = [42, 36, 30, 24, 18, 12].flatMap((a, _, all) => all.filter(b => a + b >= 34 && Math.max(a, b) <= 2 * Math.min(a, b)).map(b => [a, b])).sort((p, q) => q[0] + q[1] - p[0] - p[1])
/** metres between a plot and the water */
const BANK = 4
/** stretches of a plot's front that are looked at one by one */
const ACROSS = 6

/** how far a large plot may lie behind a bend of its street, tried in this order, and metres between it and the water */
const RECESS = [1, 7, 15], SHORE = 8
/** proportions tried for a large plot: depth to width */
const SHAPES = [.7, 1, 1.4, .5]
/** ground too steep for a large plot, on average */
const TILTED = .11
/** Of land that is dry and not steep, about this share ends up as plots; the rest are streets, and corners nobody can use. Measured on cities grown until nothing was left. */
const NET = .5
/** metres of ground behind a plot from which it is worth giving back as open land */
const WILD = 35
const FINE = 11
/** side of the squares in which open land is counted, in metres */
export const WIDE = 100
/** metres between two points at which free land is probed */
const PROBE = 15

/** things by place */
class Cells {
  w: number; c: number; list: number[][]
  constructor(size: number, c: number) { this.c = c; this.w = Math.ceil(size / c) + 3; this.list = Array.from({ length: this.w ** 2 }, () => []) }
  at(v: number) { return Math.min(this.w - 1, Math.max(0, v / this.c + 1 | 0)) }
  add(x: number, y: number, k: number) { const l = this.list[this.at(y) * this.w + this.at(x)]; if (l[l.length - 1] !== k) l.push(k) }
  /** all things in the cells of a box, and those next to them */
  *within(x0: number, y0: number, x1: number, y1: number) {
    const { w } = this
    for (let b = Math.max(0, this.at(y0) - 1); b <= Math.min(w - 1, this.at(y1) + 1); b++) for (let a = Math.max(0, this.at(x0) - 1); a <= Math.min(w - 1, this.at(x1) + 1); a++) yield* this.list[b * w + a]
  }
  drop(x0: number, y0: number, x1: number, y1: number, k: number) {
    const { w } = this
    for (let b = Math.max(0, this.at(y0) - 1); b <= Math.min(w - 1, this.at(y1) + 1); b++) for (let a = Math.max(0, this.at(x0) - 1); a <= Math.min(w - 1, this.at(x1) + 1); a++) { const l = this.list[b * w + a], i = l.indexOf(k); if (i >= 0) l.splice(i, 1) }
  }
  *around(x: number, y: number, reach = 1) {
    const i = this.at(x), j = this.at(y), { w } = this
    for (let b = Math.max(0, j - reach); b <= Math.min(w - 1, j + reach); b++) for (let a = Math.max(0, i - reach); a <= Math.min(w - 1, i + reach); a++) yield* this.list[b * w + a]
  }
}

export interface Lot { q: number[]; x: number; y: number; area: number; s: number; /** 0 to 1 along its street */ near: number; site?: boolean; slope?: number; /** the ordinary plots there */ under?: number[] }

/** Do two shapes of four corners overlap, or come nearer to each other than `gap`? The second starts at `o` in its list. */
const overlap = (a: ArrayLike<number>, b: ArrayLike<number>, o = 0, gap = 0) => {
  // most pairs are far apart
  if (Math.min(a[0], a[2], a[4], a[6]) - gap >= Math.max(b[o], b[o + 2], b[o + 4], b[o + 6]) || Math.max(a[0], a[2], a[4], a[6]) + gap <= Math.min(b[o], b[o + 2], b[o + 4], b[o + 6])) return false
  if (Math.min(a[1], a[3], a[5], a[7]) - gap >= Math.max(b[o + 1], b[o + 3], b[o + 5], b[o + 7]) || Math.max(a[1], a[3], a[5], a[7]) + gap <= Math.min(b[o + 1], b[o + 3], b[o + 5], b[o + 7])) return false
  for (let side = 0; side < 2; side++) {
    const p = side ? b : a, s = side ? o : 0
    for (let k = 0; k < 8; k += 2) {
      const n = (k + 2) % 8, ex = p[s + n] - p[s + k], ey = p[s + n + 1] - p[s + k + 1], l = Math.sqrt(ex * ex + ey * ey)
      if (l < .01) continue
      let lo = 1e9, hi = -1e9, lo2 = 1e9, hi2 = -1e9
      for (let i = 0; i < 8; i += 2) {
        const d = (a[i] * ey - a[i + 1] * ex) / l, e = (b[o + i] * ey - b[o + i + 1] * ex) / l
        if (d < lo) lo = d; if (d > hi) hi = d; if (e < lo2) lo2 = e; if (e > hi2) hi2 = e
      }
      if (hi + gap <= lo2 || hi2 + gap <= lo) return false
    }
  }
  return true
}

/** `ends` are the junctions it connects, `span` its metres over water or under the hill */
export interface Crossing { tunnel: boolean; links: number[]; ends: [number, number]; span: number; major: boolean }
/** what changed on the map since somebody last asked */
export interface Changes { plots: Set<number>; streets: Set<number>; nodes: number }

/**
 * The land with the skeleton of main streets, and the small streets and plots added to it so far. There is room for more in every table: `links` and
 * `plots` count what is there, `nodes` is the room for junctions, of which `placed` are there.
 */
export class CityMap {
  side: number; size: number
  /** junctions: place, height of the street there in metres above the sea */
  nodes: number; placed: number; nx: Float32Array; ny: Float32Array; nz: Float32Array
  /** streets, each stored twice, once per direction: e and e ^ 1 */
  links = 0; from: Int32Array; to: Int32Array; len: Float32Array; major: Uint8Array
  /** part of a road to a neighbouring city; they are there from the start */
  trunk: Uint8Array
  /** middle line of street e / 2, from its `from` to its `to`: points pathAt[e / 2] up to pathTo[e / 2] of x, y */
  path: Float32Array; pathAt: Int32Array; pathTo: Int32Array; private points = 0
  /** incoming links per node, CSR */
  inStart: Int32Array; inLink: Int32Array
  /** plots: 4 corners each, the first two at the street; an area of 0 means that there is none any more */
  plots = 0; poly: Float32Array; area: Float32Array; /** nearest junction */ pnode: Int32Array; /** the street it faces */ plink: Int32Array
  /** 1: a large plot laid out for one building */
  site: Uint8Array
  /** per street e / 2: the plots along it, or none if they are not laid out yet */
  along: (number[] | undefined)[]
  /** per plot: those that touch it, with no street between them */
  beside: number[][]
  /** per junction: its plots */
  nodePlots: number[][]
  /** plots merged into another: which one, or -1; the plot next door along the same street, on either side */
  into: Int32Array; after: Int32Array; before: Int32Array
  /** per large plot: the ordinary ones it would replace */
  under = new Map<number, number[]>()
  /** land tiles per side; the tile of each plot's middle, of its four corners, of each junction and of each street */
  tiles: number; ptile: Int32Array; corners: Int32Array; ntile: Int32Array; ltile: Int32Array
  /** m² of plots each tile may hold in the end, and m² laid out so far */
  yields: Float64Array; laid: Float64Array
  /** land by squares of WIDE metres, `squares` of them per side: m² that could be plots, and share of it under trees by nature */
  squares: number; dry: Float32Array; wild: Float32Array
  /** height and rise per metre, per plot; share under trees, per plot and node; all 0 on flat land */
  pz: Float32Array; slope: Float32Array; woods: Float32Array; nwoods: Float32Array
  /** nearest junction to each point of a grid of side + 1 by side + 1 points */
  grid: Int32Array
  /** bridges and tunnels the city can build, and which one each street belongs to, or -1 */
  crossings: Crossing[] = []; crossing: Int32Array
  /** the piece of dry land each junction lies on; water separates them */
  bank: Int32Array
  /** 0 to 1, per junction: how much there is to see from there, above the surroundings or near water */
  view: Float32Array
  /** where the city was founded; where the roads to its neighbours leave the region, and how they go on from there: x, y, height… */
  centre: number; exits: number[]; roads: number[][]
  /** counts every change */
  version = 0; changes: Changes = { plots: new Set(), streets: new Set(), nodes: 0 }

  private seed: number; readonly ground: Ground; private net: Network
  /** strips of land under the streets and the plots, by place */
  private ways: Cells; private taken: Cells; private strips: number[][] = []; private free: number[] = []

  constructor(seed: number, side: number, ground: Ground) {
    const size = side * BLOCK, net = this.net = plan(seed, size, ground), T = Math.ceil(side / TILE)
    this.seed = seed; this.side = side; this.size = size; this.ground = ground; this.tiles = T; this.centre = net.centre; this.exits = net.exits; this.roads = net.roads
    const surface = net.streets.length
    net.streets.push(...tunnels(ground, net.x, net.y, net.z, net.streets))
    this.yields = new Float64Array(T * T); this.laid = new Float64Array(T * T)
    // what the land allows, cell by cell
    const F = this.fine = Math.ceil(size / FINE), taboo = this.taboo = new Uint8Array(F * F)
    const A = this.squares = Math.ceil(size / WIDE); this.dry = new Float32Array(A * A); this.wild = Float32Array.from(this.dry, (_, c) => ground.woods((c % A + .5) * WIDE, ((c / A | 0) + .5) * WIDE))
    let dry = 0
    for (let c = 0; c < F * F; c++) {
      const x = (c % F + .5) * FINE, y = ((c / F | 0) + .5) * FINE
      if (ground.shore(x, y) < SHORE || ground.tidal(x, y) || ground.slope(x, y) > STEEP * .85) taboo[c] = 1; else { this.yields[this.tileAt(x, y)] += FINE * FINE * NET; this.dry[(y / WIDE | 0) * A + (x / WIDE | 0)] += FINE * FINE * NET; dry += FINE * FINE }
    }
    // enough for the densest city that fits
    const N = this.nodes = net.x.length + Math.ceil(dry / 32000) + 50, S = net.streets.length + Math.ceil(dry / 16000) + 100, B = Math.ceil(dry / 1250) + 2000, L = S * 2
    this.nx = new Float32Array(N); this.ny = new Float32Array(N); this.nz = new Float32Array(N); this.ntile = new Int32Array(N); this.bank = new Int32Array(N); this.view = new Float32Array(N); this.nwoods = new Float32Array(N)
    this.from = new Int32Array(L); this.to = new Int32Array(L); this.len = new Float32Array(L).fill(1); this.major = new Uint8Array(L); this.trunk = new Uint8Array(L); this.crossing = new Int32Array(L).fill(-1); this.ltile = new Int32Array(L)
    this.pathAt = new Int32Array(S); this.pathTo = new Int32Array(S); this.path = new Float32Array((net.streets.reduce((s, o) => s + o.path.length, 0) + Math.ceil(dry / 16000) * 30 + 2000) * 2); this.along = new Array(S)
    this.inStart = new Int32Array(N + 1); this.inLink = new Int32Array(L)
    this.poly = new Float32Array(B * 8); this.area = new Float32Array(B); this.pnode = new Int32Array(B); this.plink = new Int32Array(B); this.site = new Uint8Array(B); this.ptile = new Int32Array(B); this.corners = new Int32Array(B * 4)
    this.pz = new Float32Array(B); this.slope = new Float32Array(B); this.woods = new Float32Array(B); this.into = new Int32Array(B).fill(-1); this.after = new Int32Array(B).fill(-1); this.before = new Int32Array(B).fill(-1)
    this.beside = Array.from({ length: B }, () => []); this.nodePlots = Array.from({ length: N }, () => [])
    this.ways = new Cells(size, 60); this.taken = new Cells(size, 60)
    this.placed = 0
    const root = Int32Array.from(net.x, (_, k) => k), find = (k: number) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k }
    for (const s of net.streets) if (!s.span) root[find(s.a)] = find(s.b)
    for (let k = 0; k < net.x.length; k++) this.mark(k, find(k))
    net.streets.forEach((s, k) => {
      this.pave(k)
      if (s.span) { this.crossing[k * 2] = this.crossing[k * 2 + 1] = this.crossings.length; this.crossings.push({ tunnel: k >= surface, links: [k * 2], ends: [s.a, s.b], span: s.span, major: s.major }) }
    })
    this.knot()
    this.grid = new Int32Array((side + 1) ** 2).fill(-1); this.reach = new Float32Array((side + 1) ** 2).fill(1e18)
    for (let k = 0; k < this.placed; k++) this.near(k, 1e9)
  }

  /** half the width of a street today, pavements included; the city says how often it was widened */
  half = (e: number) => HALF[this.major[e]]
  private passing = passing(this, e => this.crossing[e] >= 0 && this.crossings[this.crossing[e]].tunnel)
  /** share of a plot at street e behind the building lines of all streets that pass */
  room(q: ArrayLike<number>, e: number) { return extent(buildable(this, this.passing(q), e, q, this.half)) / (extent(q) || 1) }
  /** yards of the plots that have one, beyond their four corners */
  yards = new Map<number, Rays>()
  /** yards that are new or changed since the views were told */
  fenced = new Set<number>()
  /** plots around which something has changed, so that their yards have to be measured anew */
  stale = new Set<number>()
  /** something changes at plot p: it concerns the neighbours too */
  stir(p: number) { this.stale.add(p); for (const k of this.plotsAt(this.around(p))) this.stale.add(k) }
  /** the same along street s */
  private pass(s: number) { const { path: q } = this, R = SEEN + 20; for (let i = this.pathAt[s] * 2; i + 2 < this.pathTo[s] * 2; i += 2) { const x0 = Math.min(q[i], q[i + 2]) - R, x1 = Math.max(q[i], q[i + 2]) + R, y0 = Math.min(q[i + 1], q[i + 3]) - R, y1 = Math.max(q[i + 1], q[i + 3]) + R; for (const p of this.plotsAt([x0, y0, x1, y0, x1, y1, x0, y1])) this.stale.add(p) } }
  private around(p: number) { const q = this.corner(p), R = SEEN * 2, xs = [0, 2, 4, 6].map(k => q[k]), ys = [1, 3, 5, 7].map(k => q[k]), x0 = Math.min(...xs) - R, x1 = Math.max(...xs) + R, y0 = Math.min(...ys) - R, y1 = Math.max(...ys) + R; return [x0, y0, x1, y0, x1, y1, x0, y1] }
  /** Measures the yard of a plot. The verge belongs to the city, even if the neighbours look after it. */
  survey(p: number): Rays {
    const q = this.corner(p), { ground } = this, box = this.around(p), ways: number[][] = []
    for (const e of this.passing(box)) { const w = Math.max(HALF[this.major[e]] + VERGE, this.half(e)); for (let i = this.pathAt[e >> 1] * 2; i + 2 < this.pathTo[e >> 1] * 2; i += 2) { const s = strip(this.path, i, w); if (overlap(box, s)) ways.push(s) } }
    return yardOf(q, [...this.plotsAt(box)].filter(k => k !== p).map(k => this.corner(k)), ways, (x, y) => ground.shore(x, y) < BANK || ground.tidal(x, y) || ground.slope(x, y) > STEEP)
  }
  /** Gives a plot its yard as things are now, or takes it away. Returns how many m² it has beyond the plot itself. */
  fence(p: number, wanted = true) {
    const had = this.yards.get(p), now = wanted ? this.survey(p) : undefined
    if (now) this.yards.set(p, now); else this.yards.delete(p)
    if (had?.length !== now?.length || had?.some((v, i) => v !== now![i])) this.fenced.add(p)
    return now ? Math.max(0, whole(yard(this.corner(p), now)) - this.area[p]) : 0
  }
  /** the plots that reach nearer to the middle of street e than `half` metres, and what would be left of them */
  margin(e: number, half: number) {
    const hit = new Set<number>(), out: { p: number; q: number[]; lost: number }[] = []
    if (half <= HALF[this.major[e]] + VERGE) return out
    for (let i = this.pathAt[e >> 1] * 2; i + 2 < this.pathTo[e >> 1] * 2; i += 2) for (const p of this.plotsAt(strip(this.path.subarray(i, i + 4), 0, half))) hit.add(p)
    for (const p of hit) { const q = this.corner(p), to = behind(this, e, q, half), lost = this.area[p] - extent(to); if (to !== q && lost > .5) out.push({ p, q: to, lost }) }
    return out
  }
  /** a street was widened: these plots give up their margins, and nothing new is laid out in its way */
  cede(e: number, margins: { p: number; q: number[] }[]) {
    for (const { p, q } of margins) { this.lift(p); this.redraw(p, q) }
    const s = this.path, w = this.half(e) - .2
    this.pass(e >> 1)
    for (let i = this.pathAt[e >> 1] * 2; i + 2 < this.pathTo[e >> 1] * 2; i += 2) { this.strips.push(strip(s, i, w)); this.ways.add((s[i] + s[i + 2]) / 2, (s[i + 1] + s[i + 3]) / 2, this.strips.length - 1) }
  }

  private at = (v: number) => Math.min(this.tiles - 1, Math.max(0, v / (TILE * BLOCK) | 0))
  tileAt(x: number, y: number) { return this.at(y) * this.tiles + this.at(x) }

  // ---------- junctions and streets ----------
  private mark(k: number, bank: number) {
    const { net, ground } = this, x = net.x[k], y = net.y[k]
    this.nx[k] = x; this.ny[k] = y; this.nz[k] = net.z[k]; this.ntile[k] = this.tileAt(x, y); this.bank[k] = bank; this.placed = k + 1
    this.nwoods[k] = ground.shore(x, y) ? ground.woods(x, y) : 0; this.view[k] = outlook(ground, x, y)
  }
  /** squared distance from each point of the grid to its junction */
  private reach: Float32Array
  /** points of the grid within some metres that this junction is nearest to */
  private near(k: number, most: number) {
    const { side, nx, ny } = this, a = (v: number, d: number) => Math.min(side, Math.max(0, Math.round(v / BLOCK + d))), r = Math.min(side, most / BLOCK)
    for (let j = a(ny[k], -r); j <= a(ny[k], r); j++) for (let i = a(nx[k], -r); i <= a(nx[k], r); i++) { const c = j * (side + 1) + i, d = (nx[k] - i * BLOCK) ** 2 + (ny[k] - j * BLOCK) ** 2; if (d < this.reach[c]) { this.reach[c] = d; this.grid[c] = k } }
  }
  /** enters street k of the plan, or what is left of it, into the tables */
  private pave(k: number) {
    const s = this.net.streets[k], e = k * 2, m = (s.path.length >> 2) * 2, { path: p } = s, w = HALF[+s.major] + 1
    this.links = Math.max(this.links, e + 2)
    this.from[e] = this.to[e + 1] = s.a; this.to[e] = this.from[e + 1] = s.b
    this.len[e] = this.len[e + 1] = s.len; this.major[e] = this.major[e + 1] = +s.major; this.trunk[e] = this.trunk[e + 1] = +s.trunk
    this.ltile[e] = this.ltile[e + 1] = this.tileAt((p[m] + p[Math.max(0, m - 2)]) / 2, (p[m + 1] + p[Math.max(1, m - 1)]) / 2)
    this.path.set(p, this.points * 2); this.pathAt[k] = this.points; this.points += p.length / 2; this.pathTo[k] = this.points
    this.changes.streets.add(k); this.pass(k)
    // a tunnel leaves the land above it alone
    if (s.span && p.length === 6) return
    for (let i = 0; i + 3 < p.length; i += 2) { const x = (p[i] + p[i + 2]) / 2, y = (p[i + 1] + p[i + 3]) / 2; this.strips.push(strip(p, i, w)); this.ways.add(x, y, this.strips.length - 1); if (Math.min(x, y) > 0 && Math.max(x, y) < this.size) this.taboo[this.spot(x, y)] = 1 }
  }
  /** which links lead into each junction */
  private knot() {
    const { inStart, inLink, links: L, to, nodes: N } = this
    inStart.fill(0)
    for (let e = 0; e < L; e++) inStart[to[e] + 1]++
    for (let i = 0; i < N; i++) inStart[i + 1] += inStart[i]
    const c = inStart.slice()
    for (let e = 0; e < L; e++) inLink[c[to[e]]++] = e
    this.version++
  }
  /** can another street be added? */
  get roomy() { return this.placed + 2 < this.nodes && this.links + 4 < this.from.length && this.points + 200 < this.path.length / 2 && this.plots + 80 < this.area.length }
  /** Small streets that could branch off at junction n. `fixed`: plots that have to stay, because they are built on or meant for something. `gone`: the empty plots each would replace. */
  branches(n: number, fixed: (p: number) => boolean): (Branch & { gone: number[] })[] {
    if (!this.roomy) return []
    return this.net.branches(n, path => { const q = this.across(path); return !q || q.some(fixed) || this.outside(path) }).map(b => ({ ...b, gone: this.across(b.path)! }))
  }
  private outside(path: number[]) { return path.some(v => v < 0 || v > this.size) }
  /** plots a street along this line would run over */
  private across(path: number[]) {
    const out = new Set<number>()
    for (let i = 0; i + 3 < path.length; i += 2) { const q = strip(path, i, HALF[0] + .5); for (const p of this.plotsAt(q)) out.add(p) }
    return [...out]
  }
  /** plots that overlap a convex shape */
  plotsAt(q: number[], gap = 0) {
    const out = new Set<number>(), x0 = Math.min(q[0], q[2], q[4], q[6]), x1 = Math.max(q[0], q[2], q[4], q[6]), y0 = Math.min(q[1], q[3], q[5], q[7]), y1 = Math.max(q[1], q[3], q[5], q[7])
    for (const k of this.taken.within(x0, y0, x1, y1)) { const p = this.into[k] < 0 ? k : this.into[k]; if (!out.has(p) && this.area[p] && overlap(q, this.poly, p * 8, gap)) out.add(p) }
    return out
  }
  corner(p: number) { return Array.from(this.poly.subarray(p * 8, p * 8 + 8)) }
  /** Lays a small street; what it runs over has to be gone. Returns its link, and if it cut another street in two the links of both parts and the junction between them. */
  lay(b: Branch): { e: number; cut?: { e: number; tail: number; node: number } } {
    const { net } = this, before = this.placed, { street, cut, tail } = net.add(b), S = this.links / 2
    for (let k = before; k < net.x.length; k++) { this.mark(k, this.bank[b.from]); this.near(k, 400) }
    this.changes.nodes = this.placed
    if (cut >= 0) {
      const old = this.along[cut]
      this.pave(cut); this.pave(tail)
      if (old) {
        const far = (q: number, s: number) => { const p = net.streets[s].path, x = (this.poly[q * 8] + this.poly[q * 8 + 2]) / 2, y = (this.poly[q * 8 + 1] + this.poly[q * 8 + 3]) / 2; let d = 1e9; for (let k = 0; k < p.length; k += 2) d = Math.min(d, Math.hypot(p[k] - x, p[k + 1] - y)); return d }
        this.along[cut] = old.filter(q => far(q, cut) <= far(q, tail)); this.along[tail] = old.filter(q => !this.along[cut]!.includes(q))
        for (const q of this.along[tail]!) { this.plink[q] = tail * 2; this.changes.plots.add(q) }
      }
    }
    if (street >= S) this.pave(street)
    this.knot()
    return { e: street * 2, cut: cut >= 0 ? { e: cut * 2, tail: tail * 2, node: net.streets[cut].b } : undefined }
  }

  // ---------- plots ----------
  /** 1 in each cell of FINE metres that is water, steep, or street */
  private taboo: Uint8Array; private fine: number
  private spot(x: number, y: number) { return (y / FINE | 0) * this.fine + (x / FINE | 0) }
  private isFree(x: number, y: number, r = 8) {
    const { size } = this
    if (Math.min(x, y) < 10 || Math.max(x, y) > size - 10 || this.taboo[this.spot(x, y)]) return false
    const q = [x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r]
    for (const k of this.ways.within(x - r, y - r, x + r, y + r)) if (overlap(q, this.strips[k])) return false
    return !this.plotsAt(q).size
  }
  /** about how many m² of plots a street along this line would open */
  promise(path: ArrayLike<number>, major = false) {
    let d = PROBE / 2, sum = 0
    for (let k = 0; k + 3 < path.length; k += 2) {
      const dx = path[k + 2] - path[k], dy = path[k + 3] - path[k + 1], l = Math.hypot(dx, dy) || 1
      for (; d < l; d += PROBE) for (const side of [1, -1]) for (const out of [18, 34]) { const o = (out + HALF[+major]) * side; if (this.isFree(path[k] + dx * d / l - dy / l * o, path[k + 1] + dy * d / l + dx / l * o, 5)) sum += PROBE * 18 }
      d -= l
    }
    return sum * .85
  }
  /** the same for street e */
  opens(e: number) { return this.promise(this.path.subarray(this.pathAt[e >> 1] * 2, this.pathTo[e >> 1] * 2), !!this.major[e]) }
  /** is there open land beside this junction, on ground the city owns? */
  open(n: number, own: (tile: number) => number) {
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .3, x = this.nx[n] + 95 * Math.cos(a), y = this.ny[n] + 95 * Math.sin(a); if (own(this.tileAt(x, y)) && this.isFree(x, y, 25)) return true }
    return false
  }
  private enter(l: Lot) {
    const p = this.free.pop() ?? this.plots++, { ground } = this, { a, b } = this.net.streets[l.s]
    this.poly.set(l.q, p * 8); this.area[p] = l.area; this.plink[p] = l.s * 2; this.pnode[p] = l.near < .5 ? a : b; this.site[p] = +!!l.site
    this.ptile[p] = this.tileAt(l.x, l.y); for (let k = 0; k < 4; k++) this.corners[p * 4 + k] = this.tileAt(l.q[k * 2], l.q[k * 2 + 1])
    this.pz[p] = ground.height(l.x, l.y); this.slope[p] = l.slope ?? ground.slope(l.x, l.y); this.woods[p] = ground.woods(l.x, l.y)
    this.into[p] = this.after[p] = this.before[p] = -1
    ;(this.along[l.s] ??= []).push(p); this.nodePlots[this.pnode[p]].push(p); this.changes.plots.add(p); this.stir(p)
    return p
  }
  /** Cuts plots along both sides of a street, wherever no other street, plot, water or steep slope is in the way. Returns the new ones. */
  cut(e: number): number[] {
    const { size, ground, strips, ways } = this, s = e >> 1, { path: p, len, major } = this.net.streets[s], at = [0], fresh: number[] = [], r = new Rng(this.seed, 7, s, this.along[s]?.length ?? 0)
    this.along[s] ??= []
    if (this.crossing[e] >= 0 || this.plots + 80 > this.area.length) return fresh
    for (let k = 2; k < p.length; k += 2) at.push(at[at.length - 1] + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]))
    /** a point d metres along the street and `out` metres to its side */
    const place = (d: number, out: number) => {
      let k = 1
      while (k < at.length - 1 && at[k] < d) k++
      // the side turns gradually from one stretch to the next
      const way = (i: number) => { const a = Math.max(0, i - 1), b = Math.min(at.length - 1, i + 1), x = p[b * 2] - p[a * 2], y = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(x, y) || 1; return [-y / l, x / l] }
      const t = (d - at[k - 1]) / (at[k] - at[k - 1] || 1), [ax, ay] = way(k - 1), [bx, by] = way(k)
      return [p[k * 2 - 2] * (1 - t) + p[k * 2] * t + (ax * (1 - t) + bx * t) * out, p[k * 2 - 1] * (1 - t) + p[k * 2 + 1] * t + (ay * (1 - t) + by * t) * out]
    }
    for (const side of [1, -1]) {
      const edge = Math.max(HALF[+major] + VERGE, this.half(e))
      let last = -1, lastEnd = -1
      for (let d = 7; d < len - 18;) {
        const w = Math.min(15 + r.next() * 13, len - 6 - d)
        const lot = (first: number, last: number): Lot | undefined => {
          const q = [...place(d + .6, edge * side), ...place(d + w - .6, edge * side), ...place(d + w - .6, (edge + last) * side), ...place(d + .6, (edge + first) * side)]
          const x = (q[0] + q[2] + q[4] + q[6]) / 4, y = (q[1] + q[3] + q[5] + q[7]) / 4
          if (Math.min(x, y) < 5 || Math.max(x, y) > size - 5) return
          // on the inside of a bend the back gets narrow
          if (Math.hypot(q[4] - q[6], q[5] - q[7]) < 6 || Math.hypot(q[4] - q[6], q[5] - q[7]) > w * 2.2) return
          for (const k of ways.around(x, y)) if (Math.hypot((strips[k][0] + strips[k][4]) / 2 - x, (strips[k][1] + strips[k][5]) / 2 - y) < 46 && overlap(q, strips[k])) return
          if (this.plotsAt(q).size) return
          // the four sides turn the same way all around: no dents, and none cross
          let left = 0
          for (let k = 0; k < 8; k += 2) left += +((q[(k + 2) % 8] - q[k]) * (q[(k + 5) % 8] - q[(k + 3) % 8]) > (q[(k + 3) % 8] - q[k + 1]) * (q[(k + 4) % 8] - q[(k + 2) % 8]))
          if (left % 4) return
          return { q, x, y, area: extent(q), s, near: (d + w / 2) / len }
        }
        let fits: Lot | undefined
        for (const deep of DEPTHS) if (fits = lot(deep, deep)) break
        if (fits) {
          // how far back the ground can be used, measured at several places along the front
          const ends = Array.from({ length: ACROSS + 1 }, (_, k) => {
            let deep = 0
            for (; deep <= DEPTHS[0]; deep += 3) { const [x, y] = place(d + .6 + (w - 1.2) * k / ACROSS, (edge + deep) * side); if (ground.shore(x, y) < BANK || ground.tidal(x, y) || ground.slope(x, y) > STEEP) break }
            return deep - 3
          })
          if (ends.some(e => e < DEPTHS[0])) {
            fits = undefined
            for (const [a, b] of SKEWED) if (ends.every((e, k) => a + (b - a) * k / ACROSS <= e) && (fits = lot(a, b))) break
          }
        }
        if (fits) {
          const k = this.enter(fits)
          this.taken.add(fits.x, fits.y, k); fresh.push(k)
          // next door along the street, so that both could become one
          if (last >= 0 && lastEnd === d) { this.after[last] = k; this.before[k] = last }
          last = k; d += w; lastEnd = d
        } else d += 5
      }
    }
    for (const k of fresh) { this.laid[this.ptile[k]] += this.area[k]; for (const q of this.plotsAt(this.corner(k), 5)) if (q !== k && !this.site[q]) { if (!this.beside[k].includes(q)) this.beside[k].push(q); if (!this.beside[q].includes(k)) this.beside[q].push(k) } }
    if (fresh.length) this.version++
    return fresh
  }
  /** Large plots of about so many m² that could be laid out along street e, for one building. They may take the place of ordinary plots, but not of `fixed` ones, and lie on tiles that `own` allows. */
  sites(e: number, area: number, fixed: (p: number) => boolean, own: (tile: number) => number): Lot[] {
    const s = e >> 1, { path: p, major } = this.net.streets[s], L = p.length, { ground } = this, found: Lot[] = []
    if (this.crossing[e] >= 0 || this.plots + 40 > this.area.length) return found
    const m = (L >> 2) * 2, ax = p[Math.max(0, m - 4)], ay = p[Math.max(0, m - 4) + 1], bx = p[Math.min(L - 2, m + 4)], by = p[Math.min(L - 2, m + 4) + 1], l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l
    for (const side of [1, -1]) {
      const vx = -uy * side, vy = ux * side
      search: for (const part of [1, .75]) for (const shape of SHAPES) for (const back of RECESS) for (const slide of [0, .3, -.3]) {
        const deep = Math.sqrt(area * part * shape), wide = area * part / deep, edge = Math.max(HALF[+major] + VERGE, this.half(e)) + back
        const put = (a: number, b: number) => [p[m] + ux * (a + slide * wide) + vx * b, p[m + 1] + uy * (a + slide * wide) + vy * b], q = [...put(-wide / 2, edge), ...put(wide / 2, edge), ...put(wide / 2, edge + deep), ...put(-wide / 2, edge + deep)], [x, y] = put(0, edge + deep / 2)
        if (Math.min(...q) < 10 || Math.max(...q) > this.size - 10 || [0, 2, 4, 6].some(k => !own(this.tileAt(q[k], q[k + 1])))) continue
        let bad = false
        for (let a = -wide / 2 + 5; a < wide / 2 && !bad; a += 11) for (let b = edge + 5; b < edge + deep; b += 11) { const [gx, gy] = put(a, b); if (this.taboo[this.spot(gx, gy)]) { bad = true; break } }
        if (bad) continue
        const x0 = Math.min(q[0], q[2], q[4], q[6]), x1 = Math.max(q[0], q[2], q[4], q[6]), y0 = Math.min(q[1], q[3], q[5], q[7]), y1 = Math.max(q[1], q[3], q[5], q[7])
        for (const k of this.ways.within(x0, y0, x1, y1)) if (overlap(q, this.strips[k])) { bad = true; break }
        if (bad) continue
        const under = [...this.plotsAt(q)]
        if (under.some(fixed)) continue
        let slope = 0, n = 0
        for (let a = -wide / 2; a <= wide / 2 && !bad; a += 15) for (let b = edge; b <= edge + deep; b += 15) { const [gx, gy] = put(a, b), g = ground.slope(gx, gy); slope += g; n++; if (g > STEEP || ground.shore(gx, gy) < SHORE || ground.tidal(gx, gy)) { bad = true; break } }
        if (bad || slope / (n || 1) > TILTED) continue
        // from the left to the right, seen from the street
        found.push({ q: side > 0 ? q : [q[2], q[3], q[0], q[1], q[6], q[7], q[4], q[5]], x, y, area: wide * deep, s, near: .5 + slide, site: true, slope: slope / (n || 1), under })
        break search
      }
    }
    return found
  }
  /** The outline `q` of a plot, reaching further back into open land, or none if something is in the way there. */
  deeper(q: ArrayLike<number>, deep: number, own: (tile: number) => number): number[] | undefined {
    const back = (a: number, b: number) => { const x = q[b] - q[a], y = q[b + 1] - q[a + 1], l = Math.hypot(x, y) || 1, d = Math.max(l, deep) / l; return [q[a] + x * d, q[a + 1] + y * d] }, c = back(2, 4), d = back(0, 6), more = [q[6], q[7], q[4], q[5], ...c, ...d]
    // straight sides that spread would make a fan, or meet
    const wide = Math.hypot(q[2] - q[0], q[3] - q[1]), end = Math.hypot(c[0] - d[0], c[1] - d[1])
    if (end < wide * .7 || end > wide * 1.35 || [0, 2, 4, 6].some(k => Math.min(more[k], more[k + 1]) < 10 || Math.max(more[k], more[k + 1]) > this.size - 10 || !own(this.tileAt(more[k], more[k + 1])))) return
    for (let i = 0; i <= 8; i++) for (let j = 1; j <= 8; j++) { const a = i / 8, b = j / 8, at = (o: number) => (more[o] * (1 - a) + more[2 + o] * a) * (1 - b) + (more[6 + o] * (1 - a) + more[4 + o] * a) * b; if (this.taboo[this.spot(at(0), at(1))]) return }
    // a metre off the plot itself
    const gap = more.slice(); for (const [k, m] of [[0, 6], [2, 4]]) for (const o of [0, 1]) gap[k + o] += (more[m + o] - more[k + o]) * .05
    for (const k of this.ways.within(Math.min(gap[0], gap[2], gap[4], gap[6]), Math.min(gap[1], gap[3], gap[5], gap[7]), Math.max(gap[0], gap[2], gap[4], gap[6]), Math.max(gap[1], gap[3], gap[5], gap[7]))) if (overlap(gap, this.strips[k])) return
    return this.plotsAt(gap).size ? undefined : [q[0], q[1], q[2], q[3], ...c, ...d]
  }
  /** gives plot p a new outline */
  redraw(p: number, q: number[]) {
    const a = extent(q)
    this.stir(p); this.poly.set(q, p * 8); this.laid[this.ptile[p]] += a - this.area[p]; this.area[p] = a
    this.spread(p); for (let k = 0; k < 4; k++) this.corners[p * 4 + k] = this.tileAt(q[k * 2], q[k * 2 + 1])
    this.changes.plots.add(p); this.version++; this.stir(p)
  }
  /** how far back a plot reaches on average, in metres */
  depth(p: number) { const q = this.poly, o = p * 8; return (Math.hypot(q[o + 6] - q[o], q[o + 7] - q[o + 1]) + Math.hypot(q[o + 4] - q[o + 2], q[o + 5] - q[o + 3])) / 2 }
  /** Cuts off what lies more than `deep` metres from the street, if plots along another street can take its place, or if there is open land behind, where a street may come one day; else everything stays. Returns the new plots. */
  halve(p: number, deep: number, laid: (e: number) => boolean): { done: boolean; fresh: number[] } {
    const q = this.corner(p), point = (a: number, b: number) => { const l = Math.hypot(q[b] - q[a], q[b + 1] - q[a + 1]) || 1, t = Math.min(1, deep / l); return [q[a] + (q[b] - q[a]) * t, q[a + 1] + (q[b + 1] - q[a + 1]) * t] }
    const c = point(2, 4), d = point(0, 6), rest = [...d, ...c, q[4], q[5], q[6], q[7]], own = this.plink[p] >> 1, fresh: number[] = [], shape = (to: number[]) => { this.lift(p); this.redraw(p, to) }
    shape([q[0], q[1], q[2], q[3], ...c, ...d])
    for (let s = 0; s < this.links / 2; s++) if (s !== own && this.along[s] && laid(s * 2) && this.passes(s, rest)) fresh.push(...this.cut(s * 2))
    const x = (q[4] + q[6]) / 2, y = (q[5] + q[7]) / 2, dx = x - (c[0] + d[0]) / 2, dy = y - (c[1] + d[1]) / 2, l = Math.hypot(dx, dy) || 1
    const done = fresh.some(k => overlap(rest, this.poly, k * 8)) || l > WILD && this.isFree(x + dx / l * 25, y + dy / l * 25, 12)
    if (!done) shape(q); else for (const k of this.beside[p].slice()) if (!overlap(this.corner(p), this.poly, k * 8, 5)) for (const [a, b] of [[p, k], [k, p]]) { const l = this.beside[a], i = l.indexOf(b); if (i >= 0) l.splice(i, 1) }
    return { done, fresh }
  }
  /** does street s run so close to the far side of this ground that a plot along it could reach in? */
  private passes(s: number, rest: number[]) {
    const { path: w } = this, most = DEPTHS[0] + HALF[+!!this.major[s * 2]] + VERGE
    for (let i = this.pathAt[s] * 2; i + 3 < this.pathTo[s] * 2; i += 2) for (const [x, y] of [[rest[4], rest[5]], [rest[6], rest[7]], [(rest[4] + rest[6]) / 2, (rest[5] + rest[7]) / 2]]) {
      const dx = w[i + 2] - w[i], dy = w[i + 3] - w[i + 1], t = Math.max(0, Math.min(1, ((x - w[i]) * dx + (y - w[i + 1]) * dy) / (dx * dx + dy * dy || 1)))
      if (Math.hypot(w[i] + dx * t - x, w[i + 1] + dy * t - y) < most) return true
    }
    return false
  }
  private lift(p: number) { const q = this.corner(p); this.taken.drop(Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]), Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7]), p) }
  /** enters all the ground a plot covers */
  private spread(p: number) {
    const q = this.corner(p), n = Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 40), m = Math.ceil(Math.hypot(q[6] - q[0], q[7] - q[1]) / 40)
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = i / n, b = j / m; this.taken.add((q[0] * (1 - a) + q[2] * a) * (1 - b) + (q[6] * (1 - a) + q[4] * a) * b, (q[1] * (1 - a) + q[3] * a) * (1 - b) + (q[7] * (1 - a) + q[5] * a) * b, p) }
  }
  /** Lays out a large plot. The ordinary ones there stay until somebody clears them, but nothing new comes in between. */
  settle(l: Lot) {
    const p = this.enter(l)
    this.spread(p)
    this.laid[this.ptile[p]] += l.area; this.under.set(p, l.under!); this.version++
    return p
  }
  /** a plot is given up: its land is open again */
  remove(p: number) {
    const s = this.plink[p] >> 1, n = this.nodePlots[this.pnode[p]], cut = (list: number[], x: number) => { const k = list.indexOf(x); if (k >= 0) list.splice(k, 1) }
    cut(this.along[s]!, p); cut(n, p)
    for (const k of this.beside[p]) cut(this.beside[k], p)
    if (this.after[p] >= 0) this.before[this.after[p]] = -1
    if (this.before[p] >= 0) this.after[this.before[p]] = -1
    this.stir(p); this.stale.delete(p); this.fence(p, false); this.lift(p)
    this.laid[this.ptile[p]] -= this.area[p]
    this.beside[p] = []; this.after[p] = this.before[p] = -1; this.area[p] = 0; this.site[p] = 0; this.poly.fill(0, p * 8, p * 8 + 8); this.under.delete(p); this.free.push(p); this.changes.plots.add(p); this.version++
  }
}
/** m² within four corners */
export const extent = (q: ArrayLike<number>) => { let a = 0; for (let k = 0; k < 8; k += 2) a += q[k] * q[(k + 3) % 8] - q[(k + 2) % 8] * q[k + 1]; return Math.abs(a) / 2 }
/** the ground under one stretch of a street */
const strip = (p: ArrayLike<number>, k: number, w: number) => { const dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], l = Math.hypot(dx, dy) || 1, ox = -dy / l * w, oy = dx / l * w; return [p[k] + ox, p[k + 1] + oy, p[k + 2] + ox, p[k + 3] + oy, p[k + 2] - ox, p[k + 3] - oy, p[k] - ox, p[k + 1] - oy] }

/** straight ways under a hill between two main streets that are far apart by road */
const tunnels = (g: Ground, x: number[], y: number[], z: number[], streets: Street[]) => {
  const at: number[][] = x.map(() => []), out: Street[] = []
  streets.forEach((s, k) => { at[s.a].push(k); at[s.b].push(k) })
  const main = x.map((_, n) => n).filter(n => at[n].some(s => streets[s].major) && at[n].length < 4), found: { a: number; b: number; len: number; rise: number }[] = []
  for (const a of main) for (const b of main) {
    const len = Math.hypot(x[b] - x[a], y[b] - y[a])
    if (a >= b || len < 300 || len > 1200 || Math.abs(z[a] - z[b]) / len > INCLINE * .7) continue
    let rise = 0, low = 0
    for (let k = 1; k < 20 && low > -12; k++) { const t = k / 20, h = g.height(x[a] + (x[b] - x[a]) * t, y[a] + (y[b] - y[a]) * t) - z[a] - (z[b] - z[a]) * t; rise = Math.max(rise, h); low = Math.min(low, h) }
    if (rise > RIDGE && low > -12) found.push({ a, b, len, rise })
  }
  found.sort((p, q) => p.len - q.len)
  const taken: number[] = [], apart = (n: number) => taken.every(k => Math.hypot(x[k] - x[n], y[k] - y[n]) > 450)
  for (const { a, b, len } of found) {
    if (out.length > 24) break
    if (!apart(a) || !apart(b)) continue
    // how far is it by road? Looks no further than would make a tunnel worthwhile
    const best = new Map([[a, 0]]), todo = [a]
    let near = false
    for (const n of todo) for (const s of at[n]) {
      const m = streets[s].a === n ? streets[s].b : streets[s].a, d = best.get(n)! + streets[s].len
      if (d > len * 2.2 || d >= (best.get(m) ?? 1e9)) continue
      if (m === b) near = true
      best.set(m, d); todo.push(m)
    }
    if (near) continue
    taken.push(a, b)
    out.push({ a, b, path: [x[a], y[a], (x[a] + x[b]) / 2, (y[a] + y[b]) / 2, x[b], y[b]], len, major: true, trunk: false, lead: false, span: len })
  }
  return out
}

const outlook = (g: Ground, x: number, y: number) => {
  let sum = 0, water = 0
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, r = k % 2 ? 300 : 650; sum += g.height(x + r * Math.cos(a), y + r * Math.sin(a)); water = Math.max(water, +!g.shore(x + 130 * Math.cos(a), y + 130 * Math.sin(a))) }
  return Math.min(1, Math.max(0, Math.min(1, (g.height(x, y) - sum / 12) / 40)) + water * .6)
}
