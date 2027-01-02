import { Rng } from './rng.ts'
import { plan, DRIVE, HALF, INCLINE, VERGE, type Branch, type Network, type Street } from './streets.ts'
import type { Ground } from './ground.ts'
import { apart, APART, buildable, passing, standing, tooNear } from './line.ts'
import type { Footprint } from './footprint.ts'
import { area as extentOf, corners, hollow, join, outline, useful, STEPPED, facing, inside, LAND, LANE, settle, SIDE, MAIN, plain, simple, split, pt, tidy, touch, type Opening, type Piece, type Point } from './blocks.ts'
import { beside, border, box, clash, convex, covers, cuts, even, face, forget, hidden, leftovers, lot, messy, minus, near, needed, odd, over, proper, reach, road, shaven, stretch, united } from './parcels.ts'

export const BLOCK = 100
/** a land tile is this many times BLOCK wide */
export const TILE = 6
/** nobody builds on slopes above this */
export const STEEP = .3
/** a tunnel is worth looking at where a hill rises this many metres above the straight line */
const RIDGE = 30
/** depths tried where a plot ends at water or a steep slope, the deepest that fits wins */
const DEPTHS = [30, 24, 18]
/** m² of the smallest plot, and share of the first buyers who want a large one */
const SMALL = 250, LARGE = .03, /** share of strips whose buyers all go further back than usual where there is open land */ DEEP = .3, /** metres to the neighbours behind others */ COURT = 6
/** metres between a plot and the water: room for a path along it */
const BANK = 8
/** metres from the street to a remote site behind the plots there */
const BEHIND = [40, 65, 100]
/** m² of plots a side street has to open so that room is kept for it */
const OPENS = 1500
/** how far a large plot may lie behind a bend of its street, tried in this order, and metres between it and the water */
const RECESS = [1, 7, 15], SHORE = 8
/** Long parks beside water: metres between it and them, the same from the sea, where a beach is wide; metres from the land side to the water side at least and at most; length at least and at most; length of one plot; and how near the street has to be. */
const STROLL = { gap: 2, beach: 26, thin: 6, wide: 27, short: 100, long: 480, step: 8, piece: 4, near: 16, /** the line it is laid out along lies so much further from the water: right beside a creek nothing tells which way the bank goes */ off: 6 }
/** proportions tried for a large plot: depth to width */
const SHAPES = [.7, 1, 1.4, .5]
/** ground too steep for a large plot, on average */
const TILTED = .11
/** Of land that is dry and not steep, about this share ends up as plots; the rest are streets, and corners nobody can use. Measured on cities grown until nothing was left. */
const NET = .5
const FINE = 11
/** side of the squares in which open land is counted, in metres */
export const WIDE = 100
/** metres between two points at which free land is probed */
const PROBE = 15
/** m² beside a new street that somebody can build on, in one piece: less is not worth a street */
export const ENOUGH = 700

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

export interface Lot { q: number[]; x: number; y: number; area: number; s: number; /** 0 to 1 along its street */ near: number; site?: boolean; /** of its street, 1 or -1 */ side?: number; slope?: number; /** the ordinary plots there */ under?: number[]; shape: Piece }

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
/** m² up to which a lane may become part of the only plot it serves */
const STUB = 320
export interface Changes { plots: Set<number>; streets: Set<number>; nodes: number; lanes?: boolean }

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
  /** Plots: the 4 corners between which a building fits, the first two at the street; an area of 0 means that there is none any more. The land that belongs to it is in `shapes`. */
  plots = 0; poly: Float32Array; area: Float32Array; /** nearest junction */ pnode: Int32Array; /** the street it faces */ plink: Int32Array
  /** 1: a large plot laid out for one building */
  site: Uint8Array
  /** per street e / 2: the plots along it, or none if they are not laid out yet */
  along: (number[] | undefined)[]
  /** per plot: those that touch it, with no street between them */
  beside: number[][]
  /** per junction: its plots */
  nodePlots: number[][]
  /** plots merged into another: which one, or -1 */
  into: Int32Array
  /** the land of each plot, and dead-end lanes into the blocks */
  shapes: (Piece | undefined)[] = []; lanes: Opening[] = []
  /** Strips of land the city keeps for side streets to come, by the junction each starts from, and m² of such land it has sold again since somebody asked. */
  planned = new Map<number, Piece[]>(); freed = 0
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
    this.pz = new Float32Array(B); this.slope = new Float32Array(B); this.woods = new Float32Array(B); this.into = new Int32Array(B).fill(-1)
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
  /** how far from its middle new buildings have to keep today, where that is more than `LINE` */
  line = (e: number) => this.half(e)
  /** side streets that were given up, by link */
  closed = new Set<number>()
  private passing = passing(this, e => this.crossing[e] >= 0 && this.crossings[this.crossing[e]].tunnel, this.closed)
  /** share of a plot at street e behind the building lines of all streets that pass */
  room(q: ArrayLike<number>, e: number) { return extent(buildable(this, this.passing(q), e, q, this.line)) / (extent(q) || 1) }
  /** the borders of the plots, for the views: x, y, side for each corner */
  yards = new Map<number, Float32Array>()
  /** plots whose border is new or changed since the views were told */
  fenced = new Set<number>()
  /** m² on which one may build at plot p, or on one like it, behind the building lines of all streets that pass and away from the neighbours; `land`: what belongs to it */
  /** metres a building keeps from the neighbours' land: 3, and up to 6 behind others, where its front looks onto their gardens, if the plot is large enough */
  clear(s?: Piece) { return s && hidden(s) ? Math.min(COURT, Math.max(APART, Math.sqrt(extentOf(s)) / 7)) : APART }
  space4(p: number, q: ArrayLike<number> = this.corner(p), land = this.shapes[p]!) {
    const near = this.passing(q), free = buildable(this, near, this.plink[p], q, this.line)
    // where the building line has moved, a plot may be too shallow: nobody builds there until a neighbour buys it
    for (const e of near) if (this.line(e) > this.half(e) && tooNear(this, e, free, this.line(e))) return 0
    const to = apart(free, neighbours(land), this.clear(land))
    return to ? extent(to) : 0
  }
  /** has plot p room for a building behind a line that has moved? */
  deep(p: number) { return this.line(this.plink[p]) <= this.half(this.plink[p]) || this.space4(p) > 60 }
  /** the plots that reach nearer to the middle of street e than `far` metres */
  along4(e: number, far: number) { const out = new Set<number>(), b = this.pathTo[e >> 1] * 2; for (let i = this.pathAt[e >> 1] * 2; i + 2 < b; i += 2) for (const p of this.plotsAt(stretch(this.path, i, far, 2, 2).at.flat())) out.add(p); return out }
  /** metres from the middle of a street to the land that is sold beside it */
  edge = (e: number) => Math.max(HALF[this.major[e]] + VERGE, this.half(e))
  /** the plots that reach nearer to the middle of street e than `half` metres, and what would be left of them */
  margin(e: number, half: number) {
    const hit = new Set<number>(), out: { p: number; to: Piece; lost: number }[] = [], ways: Piece[] = [], P = this.path, a = this.pathAt[e >> 1] * 2, b = this.pathTo[e >> 1] * 2
    if (half <= HALF[this.major[e]] + VERGE) return out
    // a little longer than each stretch, so that nothing stays in the bends; not beyond the ends, where other streets begin
    for (let i = a; i + 2 < b; i += 2) { const w = stretch(P, i, half, i > a ? 2 : 0, i + 4 < b ? 2 : 0); ways.push(w); for (const p of this.plotsAt(w.at.flat())) hit.add(p) }
    for (const p of hit) {
      let left = [this.shapes[p]!]
      for (const w of ways) left = left.flatMap(x => minus(x, w))
      const to = left.reduce<Piece | undefined>((m, x) => !m || extentOf(x) > extentOf(m) ? x : m, undefined)
      if (!to || extentOf(to) < this.area[p] * .5 || !lot(this.front(to, e))) continue
      const lost = this.area[p] - extentOf(to); if (lost > .5) out.push({ p, to: this.front(to, e), lost })
    }
    return out
  }
  /** marks what faces street e after it has cut something off */
  private front(q: Piece, e: number): Piece { return { at: q.at, by: q.by.map((x, k) => { if (x !== LAND) return x; const a = q.at[k], b = q.at[(k + 1) % q.at.length]; return this.off(e, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < this.edge(e) + 1.5 ? this.major[e] ? MAIN : SIDE : x }) } }
  /** metres from a place to the middle of street e */
  private off(e: number, x: number, y: number) { const w = this.path; let best = 1e9; for (let i = this.pathAt[e >> 1] * 2; i + 2 < this.pathTo[e >> 1] * 2; i += 2) { const dx = w[i + 2] - w[i], dy = w[i + 3] - w[i + 1], t = Math.max(0, Math.min(1, ((x - w[i]) * dx + (y - w[i + 1]) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(w[i] + dx * t - x, w[i + 1] + dy * t - y)) } return best }
  /** a street was widened: these plots give up their margins, and nothing new is laid out in its way */
  cede(e: number, margins: { p: number; to: Piece }[]) {
    for (const { p, to } of margins) this.redraw(p, to)
    const s = this.path, w = this.half(e) - .2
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
    this.changes.streets.add(k)
    // a tunnel leaves the land above it alone
    if (s.span && p.length === 6) return
    for (let i = 0; i + 3 < p.length; i += 2) { const x = (p[i] + p[i + 2]) / 2, y = (p[i + 1] + p[i + 3]) / 2; this.strips.push(strip(p, i, w)); this.ways.add(x, y, this.strips.length - 1); if (Math.min(x, y) > 0 && Math.max(x, y) < this.size) this.taboo[this.spot(x, y)] = 1 }
  }
  /** which links lead into each junction */
  private knot() {
    const { inStart, inLink, links: L, to, nodes: N } = this
    inStart.fill(0)
    for (let e = 0; e < L; e++) if (!this.closed.has(e & ~1)) inStart[to[e] + 1]++
    for (let i = 0; i < N; i++) inStart[i + 1] += inStart[i]
    const c = inStart.slice()
    for (let e = 0; e < L; e++) if (!this.closed.has(e & ~1)) inLink[c[to[e]]++] = e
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
  plotsAt(q: number[]) {
    const out = new Set<number>(), seen = new Set<number>(), x0 = Math.min(q[0], q[2], q[4], q[6]), x1 = Math.max(q[0], q[2], q[4], q[6]), y0 = Math.min(q[1], q[3], q[5], q[7]), y1 = Math.max(q[1], q[3], q[5], q[7])
    for (const p of this.taken.within(x0, y0, x1, y1)) { if (seen.has(p)) continue; seen.add(p); const s = this.shapes[p]; if (!s) continue; const b = box(s); if (b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0 && covers(s, q)) out.add(p) }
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
  /** About how many m² a street along this line would open that can be sold in pieces of at least `least` m². Land behind something that is in the way does not count, nor does what streets there are reach already: plots lie there. */
  promise(path: ArrayLike<number>, major = false, least = ENOUGH) {
    let d = PROBE / 2, sum = 0
    const runs = [0, 0], end = (k: number) => { if (runs[k] >= least) sum += runs[k]; runs[k] = 0 }
    for (let k = 0; k + 3 < path.length; k += 2) {
      const dx = path[k + 2] - path[k], dy = path[k + 3] - path[k + 1], l = Math.hypot(dx, dy) || 1
      for (; d < l; d += PROBE) for (const i of [0, 1]) {
        let deep = 0
        for (const out of [18, 34]) { const o = (out + HALF[+major]) * (i ? -1 : 1); if (!this.isFree(path[k] + dx * d / l - dy / l * o, path[k + 1] + dy * d / l + dx / l * o, 5)) break; deep += 18 }
        if (deep) runs[i] += PROBE * deep; else end(i)
      }
      d -= l
    }
    end(0); end(1)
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
    this.area[p] = l.area; this.plink[p] = l.s * 2; this.pnode[p] = l.near < .5 ? a : b; this.site[p] = +!!l.site
    this.ptile[p] = this.tileAt(l.x, l.y); this.into[p] = -1
    this.pz[p] = ground.height(l.x, l.y); this.slope[p] = l.slope ?? ground.slope(l.x, l.y); this.woods[p] = ground.woods(l.x, l.y)
    this.shape(p, l.shape, l.q)
    ;(this.along[l.s] ??= []).push(p); this.nodePlots[this.pnode[p]].push(p)
    return p
  }
  /** the land of plot p, and where on it a building fits */
  private shape(p: number, to: Piece, q: ArrayLike<number> = lot(to) ?? this.corner(p)) {
    to = even(to); this.lift(p); this.shapes[p] = to; this.poly.set(q, p * 8); for (let k = 0; k < 4; k++) this.corners[p * 4 + k] = this.tileAt(q[k * 2], q[k * 2 + 1])
    const [x0, y0, x1, y1] = box(to), n = Math.ceil((x1 - x0) / 40), m = Math.ceil((y1 - y0) / 40)
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) this.taken.add(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / m, p)
    this.yards.set(p, border(to, q)); this.fenced.add(p); this.changes.plots.add(p); this.version++
    // who lives next door
    for (const k of this.beside[p]) { const l = this.beside[k], i = l.indexOf(p); if (i >= 0) l.splice(i, 1) }
    this.beside[p] = []
    if (this.site[p]) return
    for (const k of new Set(this.taken.within(x0, y0, x1, y1))) { const s = this.shapes[k]; if (k === p || !s || this.site[k]) continue; const b = box(s); if (b[0] < x1 + .1 && b[2] > x0 - .1 && b[1] < y1 + .1 && b[3] > y0 - .1 && touch(to, s)) { this.beside[p].push(k); this.beside[k].push(p) } }
  }
  /** can one build at this place? */
  private firm(x: number, y: number) { const { ground, size } = this; return Math.min(x, y) > 10 && Math.max(x, y) < size - 10 && ground.shore(x, y) >= BANK && !ground.tidal(x, y) && ground.slope(x, y) <= STEEP }
  /** share of a piece of land that is under water or too steep */
  private damp(p: Piece) { const [x0, y0, x1, y1] = box(p); let n = 0, all = 0; for (let x = x0 + 3; x < x1; x += 6) for (let y = y0 + 3; y < y1; y += 6) if (inside(p, x, y)) { all++; if (!this.firm(x, y)) n++ } return n / Math.max(1, all) }
  /** the part of a plot that is dry and not too steep, if there is enough of it at the street */
  private solid(p: Piece): Piece | undefined {
    const bad = (p: Piece) => this.damp(p) > .06
    if (!bad(p)) return p
    const q = lot(p); if (!q) return
    const l = Math.hypot(q[2] - q[0], q[3] - q[1]) || 1, u = [(q[2] - q[0]) / l, (q[3] - q[1]) / l], s = (q[4] - q[0]) * -u[1] + (q[5] - q[1]) * u[0] > 0 ? 1 : -1, n = [-u[1] * s, u[0] * s], m = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]
    for (const d of DEPTHS) { const part = split(p, [m[0] + n[0] * d, m[1] + n[1] * d], [-n[0], -n[1]])[0].find(x => inside(x, m[0] + n[0] * 3, m[1] + n[1] * 3)); if (part && extentOf(part) > SMALL && extentOf(part) < extentOf(p) - 20 && !bad(part)) return part }
  }
  /** the street a plot faces, and how far along it from 0 to 1 */
  private faces(p: Piece, q: ArrayLike<number>, streets: Iterable<number>): { s: number; near: number } | undefined {
    let x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2, best = 1e9, s = -1
    let long = 0
    const f = face(p)
    if (f) for (let i = 0; i < f.n; i++) { const k = (f.k + i) % p.at.length, a = p.at[k], b = p.at[(k + 1) % p.at.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if ((p.by[k] === SIDE || p.by[k] === MAIN) && l > long) { long = l; x = (a[0] + b[0]) / 2; y = (a[1] + b[1]) / 2 } }
    // at a lane it is the street the lane comes from
    if (!long) { let o = this.lanes.find(o => touch(p, o.lane)); for (let k = 0; o && k < 9; k++) { x = (o.a[0] + o.b[0]) / 2; y = (o.a[1] + o.b[1]) / 2; const at: Piece = { at: [o.a, o.b], by: [] }; o = this.lanes.find(l => l !== o && touch(at, l.lane)) } }
    for (const e of streets) { const d = this.off(e, x, y) - this.edge(e); if (d < best) { best = d; s = e >> 1 } }
    if (s < 0) return
    const w = this.path, a = this.pathAt[s] * 2, b = this.pathTo[s] * 2 - 2, da = Math.hypot(w[a] - x, w[a + 1] - y), db = Math.hypot(w[b] - x, w[b + 1] - y)
    return { s, near: da / (da + db || 1) }
  }
  /** Divides what is not sold yet of the land on both sides of street e, by the rules in `blocks.ts`. `fixed`: plots that stay as they are. Returns the plots given up, the new ones, and those that get what nobody else could use. */
  divide(e: number, fixed: (p: number) => boolean, built: (e: number) => boolean, drop: (p: number) => void, done?: Set<number>): { gone: number[]; fresh: number[]; grown: { p: number; more: number }[]; again: number[] } {
    const tried = new Set<number>(), again: number[] = [], gone: number[] = [], fresh: number[] = [], grown: { p: number; more: number }[] = []
    this.along[e >> 1] ??= []
    if (this.crossing[e] >= 0) return { gone, fresh, grown, again }
    const open = (k: number) => built(k) && this.crossing[k] < 0
    // a regular side street through a large block comes before lanes into it
    const cut = (way: number[], land: Piece) => way.some(k => this.branches(this.from[k], fixed).some(b => { const i = (b.path.length >> 2) * 2; return inside(land, b.path[i], b.path[i + 1]) && this.promise(b.path) > 0 }))
    for (const side of [e & ~1, e | 1]) { const { land: lands, whole } = beside(this, side, open, this.edge, done, cut); for (const land of lands) {
      if (this.plots + 120 > this.area.length) break
      const [x0, y0, x1, y1] = box(land), around = new Set<number>(), old: number[] = [], stay = new Map<number, Piece>()
      for (const p of this.taken.within(x0, y0, x1, y1)) if (this.shapes[p] && !around.has(p)) { const s = this.shapes[p]!, b = box(s); if (b[0] > x1 || b[2] < x0 || b[1] > y1 || b[3] < y0) continue; around.add(p); if (!fixed(p) && this.within(s, land)) old.push(p); else stay.set(p, s) }
      for (const p of old) { drop(p); this.remove(p); gone.push(p) }
      // lanes nobody uses go too
      const mine = this.lanes.filter(o => { const c = o.lane.at.reduce((s, q) => [s[0] + q[0] / o.lane.at.length, s[1] + q[1] / o.lane.at.length], [0, 0]); return inside(land, c[0], c[1]) }), keep = needed(mine, stay.values())
      if (keep.size < mine.length) this.lanes = this.lanes.filter(o => !mine.includes(o) || keep.has(o))
      let left = [land]
      // main streets that are still to come keep their land; a strip along one street may reach another
      const all = [...this.passing([x0, y0, x1, y0, x1, y1, x0, y1])], near = all.filter(k => this.crossing[k] < 0 && built(k))
      for (const k of all) if (!whole || !built(k)) for (const w of road(this, k, this.edge(k) - (built(k) ? .6 : 0))) { const [a, b, c, d] = box(w); if (a < x1 && c > x0 && b < y1 && d > y0) left = left.flatMap(x => minus(x, w)) }
      if (!whole) left = left.filter(x => x.by.some(k => k !== LAND)).map(x => near.reduce((q, k) => this.front(q, k), x))
      for (const s of stay.values()) left = left.flatMap(x => minus(x, s, 2))
      // planners keep the way free for the next side streets
      if (!whole) for (const n of new Set(near.flatMap(k => [this.from[k], this.to[k]]))) {
        if (this.nx[n] < x0 - 15 || this.nx[n] > x1 + 15 || this.ny[n] < y0 - 15 || this.ny[n] > y1 + 15) continue
        if (this.planned.has(n)) continue
        const [b] = this.branches(n, fixed).map(b => ({ b, worth: this.promise(b.path) * (b.end >= 0 || b.hit ? 1.5 : 1) })).filter(x => x.worth > OPENS).sort((a, b) => b.worth - a.worth)
        if (!b) continue
        const strip: Piece[] = []
        for (let i = 0, line = plain(Array.from({ length: b.b.path.length / 2 }, (_, k) => [b.b.path[k * 2], b.b.path[k * 2 + 1]] as const), .8).flat(); i + 3 < line.length; i += 2) strip.push(stretch(line, i, HALF[0] + VERGE, i ? 1 : 0, 1))
        this.planned.set(n, strip); this.changes.lanes = true
        // plots there that nobody has bought are divided anew, also at the street it leads to
        for (const p of this.across(b.b.path)) { again.push(this.plink[p]); drop(p); this.remove(p); gone.push(p); stay.delete(p) }
      }
      for (const [n, strip] of this.planned) {
        // where no side street fits any more, the city sells the land it kept for one
        if (whole && strip.some(w => inside(land, ...middle(w)))) { this.release(n); continue }
        for (const w of strip) left = left.flatMap(x => minus(x, w))
      }
      for (const o of this.lanes) left = left.flatMap(x => { const parts = minus(x, o.lane); for (const y of parts) if (touch(y, o.lane)) facing(y, o.lane); return parts })
      const { land: rest, grow } = leftovers(left, new Map([...stay].filter(([p]) => !this.site[p] || this.under.get(p)?.length === 0)))
      for (const [p, to] of grow) { const more = extentOf(to) - this.area[p]; if (more > 1 && !this.hits(to, p) && this.damp(to) <= Math.max(.06, this.damp(stay.get(p)!))) { this.redraw(p, to); grown.push({ p, more }) } }
      const r = new Rng(this.seed, 120, side, this.version), { events, ways } = settle(rest.flatMap(q => this.shed(shaven(q))), () => r.next(), LARGE)
      this.lanes.push(...ways); if (ways.length || keep.size < mine.length) this.changes.lanes = true
      for (const v of events) {
        if (!('plot' in v)) continue
        const shape = this.solid(v.plot), q = shape && extentOf(shape) > SMALL ? lot(shape) : undefined, at = q && this.faces(shape!, q, near)
        if (!shape || !q || !at || this.hits(shape)) continue
        fresh.push(this.enter({ q, x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4, area: extentOf(shape), s: at.s, near: at.near, shape }))
      }
      // Where there is open land behind the strip, buyers go as deep as they like.
      const back = new Rng(this.seed, 121, side, 0).next()
      if (!whole) for (const p of fresh) if (this.area[p] && !tried.has(p)) {
        tried.add(p)
        // neighbours go equally far, so that nobody's land has a step
        const x = r.next(), y = r.next(); if (x > LARGE && back > DEEP || this.depth(p) < 30) continue
        const to = this.deeper(this.shapes[p]!, [p], x < LARGE ? 60 + 40 * y : 44 + 16 * back / DEEP, () => 1)
        if (to) { this.shape(p, to); this.area[p] = extentOf(to) }
      }
    } }
    for (const k of fresh) this.laid[this.ptile[k]] += this.area[k]
    return { gone, fresh: fresh.filter(p => this.area[p]), grown, again }
  }
  /** What plot p becomes if its owner has to take the land up to the next plots, where there is too little for another plot. */
  gap(p: number, any = false): Piece | undefined {
    const s = this.shapes[p]; if (!s || this.site[p]) return
    const to = reach(s, q => this.nobodys(q, p), any)
    return to && !this.hits(to, p) && this.damp(to) <= Math.max(.06, this.damp(s)) ? to : undefined
  }
  /** what of this land belongs to nobody: no plot but `mine`, no street, no lane and no strip kept for a street */
  private nobodys(q: Piece, mine = -1): Piece[] {
      const [x0, y0, x1, y1] = box(q); let left = [q]
      if (Math.min(x0, y0) < 10 || Math.max(x1, y1) > this.size - 10) return []
      for (const k of new Set(this.taken.within(x0, y0, x1, y1))) if (k !== mine && this.shapes[k]) left = left.flatMap(x => minus(x, this.shapes[k]!))
      for (const k of this.passing([x0, y0, x1, y0, x1, y1, x0, y1])) for (const w of road(this, k, this.edge(k))) left = left.flatMap(x => minus(x, w))
      for (const strip of this.planned.values()) for (const w of strip) left = left.flatMap(x => minus(x, w))
      for (const o of this.lanes) left = left.flatMap(x => minus(x, o.lane))
      return left
  }
  /** Land of nobody between plot p and those around it, closed in and too narrow for a plot of its own. */
  nooks({ s }: Holding): Piece[] {
    const [x0, y0, x1, y1] = box(s), d = 45, a: Point[] = [[x0 - d, y0 - d], [x1 + d, y0 - d], [x1 + d, y1 + d], [x0 - d, y1 + d]]
    return this.nobodys({ at: a, by: [LAND, LAND, LAND, LAND] }).filter(q => { if (extentOf(q) < 8 || extentOf(q) > 2500 || !touch(s, q)) return false; const b = box(q); return b[0] > x0 - d + .5 && b[1] > y0 - d + .5 && b[2] < x1 + d - .5 && b[3] < y1 + d - .5 && (!useful(q) || extentOf(q) < 600) })
  }
  /** the plots around land of nobody */
  around(nooks: Piece[], plots: number[]) { return [...new Set(nooks.flatMap(q => [...this.taken.within(...box(q) as [number, number, number, number])]))].filter(k => !plots.includes(k) && this.shapes[k] && nooks.some(q => touch(this.shapes[k]!, q))) }
  /** these plots with all or some of the land of nobody beside it, if that does less harm to its shape than leaving it there */
  filled({ plots, s }: Holding, nooks: Piece[]): Piece | undefined {
    let now = s, done = false; const one = plots.length < 2; const was = hidden(now), g = face(now); if (!g) return
    for (const q of [...nooks, ...nooks.filter(q => q.at.length > 4).flatMap(convex)]) { if (now !== s && !touch(now, q)) continue; const all = join([now, q]), [u] = all, f = u && face(u); if (all.length !== 1 || !simple(u) || !f || u.by[f.k] !== now.by[g.k] || one && !lot(u) || hidden(u) !== was || messy(u) - messy(now) > idle(q) || corners(u) > Math.max(7, corners(now)) || this.hits(u, plots)) continue; now = u; done = true }
    return done ? now : undefined
  }
  /** Two neighbours draw a new, straight border between them, and share the land of nobody that lies there. */
  adjust(one: Holding, other: Holding, nooks: Piece[]): { p: Map<number, Piece>; k: Map<number, Piece>; gain: number } | undefined {
    const { plots: ps, s: P, held: at } = one, { plots: ks, s: K, held: to } = other
    const all = [...ps, ...ks], own = nooks.filter(q => touch(P, q) || touch(K, q)), f = face(P), g = face(K); if (!f || !g) return
    const bp = at?.at, bk = to?.at
    const mid = (q: Piece): Point => [q.at.reduce((a, c) => a + c[0], 0) / q.at.length, q.at.reduce((a, c) => a + c[1], 0) / q.at.length], cp = mid(at ? { at: at.at, by: [] } : P), ck = mid(to ? { at: to.at, by: [] } : K)
    let best: { p: Map<number, Piece>; k: Map<number, Piece>; gain: number } | undefined
    // all of it, or only parts that lie between the two
    const parts = own.filter(q => q.at.length > 4).flatMap(convex).filter(q => touch(P, q) && touch(K, q))
    for (const more of own.length ? parts.length ? [own, parts, []] : [own, []] : [[]]) {
      const both = join([P, K, ...more]), [U] = both; if (both.length !== 1 || !simple(U) || Math.abs(extentOf(U) - [P, K, ...more].reduce((a, q) => a + extentOf(q), 0)) > 2) continue
      const was = messy(P) + messy(K) + more.reduce((a, q) => a + idle(q) * (more === parts ? .6 : 1), 0), lines: { o: Point; n: Point }[] = cuts(U), dirs: Point[] = []
      const dir = (a: Point, b: Point) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 5) return; const n: Point = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; for (const m of [n, [-n[1], n[0]] as Point]) if (!dirs.some(d => Math.abs(d[0] * m[1] - d[1] * m[0]) < .05)) dirs.push(m) }
      for (const q of [P, K]) q.at.forEach((c, i) => dir(c, q.at[(i + 1) % q.at.length]))
      // where the border is now, and half way between the two buildings
      const spots = [...P.at.filter(c => K.at.some(d => Math.hypot(c[0] - d[0], c[1] - d[1]) < 1.5)), ...U.at], over = (b: Point[] | undefined, c: readonly number[], n: Point) => (b ?? [c as unknown as Point]).map(x => x[0] * n[0] + x[1] * n[1])
      for (const n of dirs) {
        for (const o of spots) lines.push({ o, n })
        const a = over(bp, cp, n), b = over(bk, ck, n), lo = Math.max(...a) < Math.min(...b) ? [Math.max(...a), Math.min(...b)] : [Math.max(...b), Math.min(...a)]; if (lo[1] > lo[0]) { const t = (lo[0] + lo[1]) / 2; lines.push({ o: [n[0] * t, n[1] * t], n }) }
      }
      const fits = (q: Piece, old: Piece, single: boolean, held: Held | undefined, o: Point, n: Point, was: { k: number; long: number }) => {
        const b = held?.at
        if (extentOf(q) < SMALL || extentOf(q) < extentOf(old) * .7 || !simple(q)) return false
        if (b?.some(c => (c[0] - o[0]) * n[0] + (c[1] - o[1]) * n[1] < held!.keep) || b?.some((c, i) => { const d = across(b, i), t = held!.keep ? .015 : .05; return !inside(q, c[0] * (1 - t) + d[0] * t, c[1] * (1 - t) + d[1] * t) })) return false
        const f = face(q); return !!f && q.by[f.k] === old.by[was.k] && f.long >= Math.min(14, was.long) && (!single || !!lot(q)) && hidden(q) === hidden(old) && corners(q) <= Math.max(6, corners(old))
      }
      for (const { o, n } of lines) {
        const side = (c: readonly number[]) => (c[0] - o[0]) * n[0] + (c[1] - o[1]) * n[1], a = side(cp), b = side(ck); if (a * b >= 0) continue
        const m: Point = a > 0 ? n : [-n[0], -n[1]], [x, y] = split(U, o, m); if (x.length !== 1 || y.length !== 1) continue
        const gain = was - messy(x[0]) - messy(y[0]); if (gain <= (best?.gain ?? .5)) continue
        if (fits(x[0], P, ps.length < 2, at, o, m, f) && fits(y[0], K, ks.length < 2, to, o, [-m[0], -m[1]], g) && !this.hits(x[0], all) && !this.hits(y[0], all)) { const p = this.shared(one, x[0]), k = p && this.shared(other, y[0]); if (k) best = { p, k, gain } }
      }
    }
    return best
  }
  /** the plots along street e */
  facing4(e: number) {
    const out: number[] = [], P = this.path
    for (let i = this.pathAt[e >> 1] * 2; i + 2 < this.pathTo[e >> 1] * 2; i += 2) for (const p of this.plotsAt(stretch(P, i, this.edge(e) + 1).at.flat())) if (!out.includes(p)) out.push(p)
    return out
  }
  /** the sides of a piece of land by what is there once street e, or a lane, is gone */
  private without(s: Piece, streets: number[], lanes: Opening[]): Piece {
    return { at: s.at, by: s.by.map((x, k) => { if (x === LAND) return x; const a = s.at[k], b = s.at[(k + 1) % s.at.length]; if (x === LANE) return lanes.some(o => touch({ at: [a, b], by: [] }, o.lane)) ? x : LAND; const at = streets.find(e => this.off(e, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < this.edge(e) + 1.6); return at === undefined ? LAND : this.major[at] ? MAIN : SIDE }) }
  }
  /** What becomes of the plots if side street e is given up, by number; nothing if one of them has no other street, if a building faces it, or if nobody can take the land. `takes`: may this plot grow? `faces`: does its building face the street where it stands now? */
  vacate(e: number, built: (e: number) => boolean, takes: (p: number) => boolean, faces: (p: number) => boolean): Map<number, Piece> | undefined {
    const P = this.path, a = this.pathAt[e >> 1] * 2, b = this.pathTo[e >> 1] * 2, w = this.edge(e) + 1, x: number[] = [], y: number[] = []
    for (let i = a; i < b; i += 2) { x.push(P[i]); y.push(P[i + 1]) }
    const area4 = [Math.min(...x) - w, Math.min(...y) - w, Math.max(...x) + w, Math.max(...y) + w], near = [...this.passing([area4[0], area4[1], area4[2], area4[1], area4[2], area4[3], area4[0], area4[3]])].filter(k => k !== e && this.crossing[k] < 0)
    if (this.lanes.some(o => this.off(e, (o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2) < w)) return
    const plots = this.facing4(e), streets = near.filter(built)
    for (const p of plots) { const s = this.without(this.shapes[p]!, streets, this.lanes), f = face(s); if (this.site[p] || !f || s.by[f.k] === LANE || f.long < 10 || this.plink[p] === e && faces(p)) return }
    const line: Point[] = []; for (let i = a; i < b; i += 2) line.push([P[i], P[i + 1]])
    const mid = plain(line, .5), beside = (s: number): Point[] => { const o = this.edge(e) * s, l = mid.slice(1).map((c, i) => { const q = mid[i], d = Math.hypot(c[0] - q[0], c[1] - q[1]) || 1, x = -(c[1] - q[1]) / d * o, y = (c[0] - q[0]) / d * o; return { a: [q[0] + x, q[1] + y] as Point, b: [c[0] + x, c[1] + y] as Point, by: 0 } }), t = outline(l, true); return [...t.at, l[l.length - 1].b] }
    const side = (p: number) => { const [cx, cy] = middle(this.shapes[p]!); let best = 1e9, s = 0; for (let i = a; i + 2 < b; i += 2) { const dx = P[i + 2] - P[i], dy = P[i + 3] - P[i + 1], t = Math.max(0, Math.min(1, ((cx - P[i]) * dx + (cy - P[i + 1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(P[i] + dx * t - cx, P[i + 1] + dy * t - cy); if (d < best) { best = d; s = Math.sign(dx * (cy - P[i + 1]) - dy * (cx - P[i])) } } return s }
    // between the streets at its ends
    let long = 0; for (let k = 1; k < mid.length; k++) long += Math.hypot(mid[k][0] - mid[k - 1][0], mid[k][1] - mid[k - 1][1])
    for (const n of [this.from[e], this.to[e]]) { const at = streets.filter(k => this.from[k] === n || this.to[k] === n); if (at.length) long -= Math.max(...at.map(this.edge)) }
    const now = this.share(plots, long * 2 * this.edge(e), [1, -1].map(s => ({ far: beside(-s), mine: (p: number) => side(p) === s })), (c, d) => this.off(e, (c[0] + d[0]) / 2, (c[1] + d[1]) / 2) < this.edge(e) + 1.6, takes, streets, this.lanes)
    // every plot that belonged to this street has to find another one
    if (!now || (this.along[e >> 1] ?? []).some(p => this.shapes[p] && !now.has(p))) return
    for (const [p, to] of now) if (this.plink[p] === e) { const [x0, y0, x1, y1] = box(to), f = face(to), q = lot(to), at = f && to.by[f.k] !== LANE && q && this.faces(to, q, [...this.passing([x0, y0, x1, y0, x1, y1, x0, y1])].filter(k => k !== e)); if (!at || !built(at.s * 2)) return }
    return now
  }
  /** Which plots take the land, `all` m² of it, where a street or lane was: those along the side of it where that gives the better plots, each as far as the line `far` on the other side. */
  private share(plots: number[], all: number, sides: { far: Point[]; mine: (p: number) => boolean }[], there: (a: Point, b: Point) => boolean, takes: (p: number) => boolean, streets: number[], lanes: Opening[]): Map<number, Piece> | undefined {
    const was = new Map(plots.map(p => [p, this.without(this.shapes[p]!, streets, lanes)] as const))
    let best: Map<number, Piece> | undefined, low = Infinity
    for (const { far, mine } of sides) {
      const grow = new Map<number, Piece>()
      let got = 0, worse = 0
      for (const p of plots) {
        const s = was.get(p)!, N = s.at.length; if (!mine(p) || !takes(p)) continue
        const to = over(s, s.at.map((c, k) => there(c, s.at[(k + 1) % N])), far); if (!to || !lot(to) || this.hits(to, p) || [...grow.values()].some(q => clash(q, to))) continue
        grow.set(p, streets.reduce((q, k) => this.front(q, k), to)); got += extentOf(to) - extentOf(s); worse += odd(to) - odd(s) + 10 * (hollow(to) - hollow(s))
      }
      if (got < all * .85 || worse >= low) continue
      low = worse; best = new Map([...was, ...grow])
    }
    return best
  }
  /** Side street e is no more: nobody plans with it, and its land belongs to the plots in `now`. Returns the junctions where no street is left. */
  close(e: number, now: Map<number, Piece>): number[] {
    const P = this.path, s = e >> 1
    this.closed.add(e); this.net.forget(s)
    for (let i = this.pathAt[s] * 2; i + 2 < this.pathTo[s] * 2; i += 2) {
      const x = (P[i] + P[i + 2]) / 2, y = (P[i + 1] + P[i + 3]) / 2
      for (const k of this.ways.within(x, y, x, y)) { const q = this.strips[k]; if (Math.hypot((q[0] + q[2] + q[4] + q[6]) / 4 - x, (q[1] + q[3] + q[5] + q[7]) / 4 - y) < .3) this.strips[k] = [-9e5, -9e5, -9e5 + 1, -9e5, -9e5 + 1, -9e5 + 1, -9e5, -9e5 + 1] }
      if (Math.min(x, y) > 0 && Math.max(x, y) < this.size) this.taboo[this.spot(x, y)] = 0
    }
    this.knot()
    for (const [p, to] of now) this.redraw(p, to)
    this.along[s] = undefined
    const dead = [this.from[e], this.to[e]].filter(n => this.inStart[n + 1] === this.inStart[n])
    for (const n of dead) for (const p of [...this.nodePlots[n]]) { const k = this.plink[p], q = this.corner(p), x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2, [a, b] = [this.from[k], this.to[k]]; this.settleAt(p, Math.hypot(this.nx[a] - x, this.ny[a] - y) < Math.hypot(this.nx[b] - x, this.ny[b] - y) ? a : b) }
    for (const n of dead) if (this.planned.has(n)) this.release(n)
    this.changes.streets.add(s); this.changes.lanes = true
    return dead
  }
  /** plot p belongs to another junction */
  private settleAt(p: number, n: number) { const l = this.nodePlots[this.pnode[p]], i = l.indexOf(p); if (i >= 0) l.splice(i, 1); this.pnode[p] = n; this.nodePlots[n].push(p) }
  /** What becomes of the plots beside lane k if it is given up; nothing if somebody needs it, or if nobody can take the land. */
  spareLane(o: Opening, built: (e: number) => boolean, takes: (p: number) => boolean): Map<number, Piece> | undefined {
    const [x0, y0, x1, y1] = box(o.lane), plots = [...new Set(this.taken.within(x0, y0, x1, y1))].filter(p => this.shapes[p] && near(this.shapes[p]!, o.lane, .1) && touch(this.shapes[p]!, o.lane)), rest = this.lanes.filter(l => l !== o)
    // another lane begins here, or land at it is still for sale
    if (!plots.length || rest.some(l => touch({ at: [l.a, l.b], by: [] }, o.lane))) return
    if (o.lane.at.some((a, k) => { const b = o.lane.at[(k + 1) % o.lane.at.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 6; d < l; d += 12) { const x = a[0] + (b[0] - a[0]) * d / l + (b[1] - a[1]) / l * 6, y = a[1] + (b[1] - a[1]) * d / l - (b[0] - a[0]) / l * 6; if (this.isFree(x, y, 5)) return true } return false })) return
    const streets = [...this.passing([x0, y0, x1, y0, x1, y1, x0, y1])].filter(e => this.crossing[e] < 0 && built(e))
    for (const p of plots) { const f = face(this.without(this.shapes[p]!, streets, rest)); if (!f || this.without(this.shapes[p]!, streets, rest).by[f.k] === LANE || f.long < 10) return }
    // its sides run from its mouth along its direction
    const y = o.lane.at.map(c => (c[0] - o.a[0]) * o.d[0] + (c[1] - o.a[1]) * o.d[1]), deep = Math.max(...y), first = Math.min(0, ...y), edge = (c: Point): Point[] => [[c[0] + o.d[0] * first, c[1] + o.d[1] * first], [c[0] + o.d[0] * deep, c[1] + o.d[1] * deep]]
    const mx = (o.a[0] + o.b[0]) / 2, my = (o.a[1] + o.b[1]) / 2, left = (x: number, y: number) => (x - mx) * -o.d[1] + (y - my) * o.d[0] > 0, a = left(...o.a) ? o.a : o.b, b = a === o.a ? o.b : o.a
    return this.share(plots, extentOf(o.lane), [{ far: edge(b), mine: p => left(...middle(this.shapes[p]!)) }, { far: edge(a), mine: p => !left(...middle(this.shapes[p]!)) }], (c, d) => touch({ at: [c, d], by: [] }, o.lane), takes, streets, rest)
  }
  /** What is left of a lane once side streets run across it: each part begins at the street it meets. Nothing if none does. */
  cropLane(o: Opening, built: (e: number) => boolean): Opening[] | undefined {
    const [x0, y0, x1, y1] = box(o.lane), mouth: Piece = { at: [o.a, o.b], by: [] }
    let left = [o.lane]; const over: number[] = []
    for (const e of this.passing([x0, y0, x1, y0, x1, y1, x0, y1])) if (this.crossing[e] < 0 && built(e)) {
      const was = left; for (const w of road(this, e, this.edge(e))) left = left.flatMap(x => minus(x, w))
      if (was.reduce((n, x) => n + extentOf(x), 0) - left.reduce((n, x) => n + extentOf(x), 0) > 20) over.push(e); else left = was
    }
    if (!over.length) return
    return left.filter(x => extentOf(x) > 20).flatMap((lane): Opening[] => {
      if (touch(mouth, lane)) return [{ ...o, lane }]
      const [mx, my] = middle(lane); let best: Opening | undefined, low = 2
      lane.at.forEach((a, k) => {
        const b = lane.at[(k + 1) % lane.at.length], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 4) return
        const way = (mx - x) * o.d[0] + (my - y) * o.d[1] < 0 ? -1 : 1
        for (const e of over) { const off = Math.abs(this.off(e, x, y) - this.edge(e)); if (off < low) { low = off; best = { lane, rest: [], a, b, d: [o.d[0] * way, o.d[1] * way] } } }
      })
      return best ? [best] : []
    })
  }
  /** A short lane that serves one plot only belongs to that plot, which faces the street then. */
  ownLane(o: Opening, built: (e: number) => boolean, takes: (p: number) => boolean): Map<number, Piece> | undefined {
    if (extentOf(o.lane) > STUB || this.lanes.some(l => l !== o && touch(l.lane, o.lane))) return
    const [x0, y0, x1, y1] = box(o.lane), plots = [...new Set(this.taken.within(x0, y0, x1, y1))].filter(p => this.shapes[p] && near(this.shapes[p]!, o.lane, .1) && touch(this.shapes[p]!, o.lane)), need = plots.filter(p => { const f = face(this.shapes[p]!); return !f || this.shapes[p]!.by[f.k] === LANE })
    if (need.length !== 1 || !takes(need[0]) || this.site[need[0]]) return
    const streets = [...this.passing([x0, y0, x1, y0, x1, y1, x0, y1])].filter(e => this.crossing[e] < 0 && built(e)), lane = streets.reduce((q, e) => this.front(q, e), { at: o.lane.at, by: o.lane.at.map(() => LAND) } as Piece)
    const to = united([this.without(this.shapes[need[0]]!, streets, this.lanes.filter(l => l !== o)), lane]), f = to && face(to)
    return to && f && lot(to) && to.by[f.k] !== LANE && f.long >= 8 && hollow(to) < .2 ? new Map([[need[0], to]]) : undefined
  }
  dropLane(o: Opening, now: Map<number, Piece>) { this.lanes = this.lanes.filter(l => l !== o); this.changes.lanes = true; for (const [p, to] of now) this.redraw(p, to) }
  /** The city gives up the side street planned at junction n; `keep`: land of the strip it still needs. */
  release(n: number, keep?: Piece) { for (const w of this.planned.get(n) ?? []) this.freed += keep ? minus(w, keep).reduce((a, x) => a + extentOf(x), 0) : extentOf(w); this.planned.delete(n); this.changes.lanes = true }
  /** the side streets planned across this land, and m² of it the city has kept for them */
  reserved(s: Piece) { const at: number[] = []; let own = 0; for (const [n, strip] of this.planned) { let a = 0; for (const w of strip) if (near(w, s)) a += extentOf(w) - minus(w, s).reduce((a, x) => a + extentOf(x), 0); if (a > 5) { at.push(n); own += a } } return { at, own } }
  /** does this land overlap a plot, other than p? */
  private hits(s: Piece, p: number | number[] = -1) { const own = typeof p === 'number' ? [p] : p, [x0, y0, x1, y1] = box(s); return [...new Set(this.taken.within(x0, y0, x1, y1))].some(k => !own.includes(k) && !this.site[k] && this.shapes[k] && clash(s, this.shapes[k]!)) }
  /** does a plot lie on this land, all of it? */
  private within(s: Piece, land: Piece) { let x = 0, y = 0; for (const c of s.at) { x += c[0] / s.at.length; y += c[1] / s.at.length } return s.at.every(c => inside(land, c[0] * .95 + x * .05, c[1] * .95 + y * .05)) }
  /** land that is nearly all water or steep is not offered at all */
  private shed(q: Piece) { const [x0, y0, x1, y1] = box(q); let n = 0, all = 0; for (let x = x0 + 5; x < x1; x += 10) for (let y = y0 + 5; y < y1; y += 10) if (inside(q, x, y)) { all++; if (this.firm(x, y)) n++ } return n > all * .15 ? [q] : [] }
  /** Large plots of about so many m² that could be laid out along street e, for one building. They may take the place of ordinary plots, but not of `fixed` ones, and lie on tiles that `own` allows. `remote`: behind the plots at the street, with a drive of their own. */
  sites(e: number, area: number, fixed: (p: number) => boolean, own: (tile: number) => number, remote = false): Lot[] {
    const s = e >> 1, { path: p, major } = this.net.streets[s], L = p.length, { ground } = this, found: Lot[] = []
    if (this.crossing[e] >= 0 || this.plots + 40 > this.area.length) return found
    for (const m of remote ? [(L >> 2) * 2, (L >> 3) * 2, (L * 3 >> 3) * 2] : [(L >> 2) * 2]) {
    const ax = p[Math.max(0, m - 4)], ay = p[Math.max(0, m - 4) + 1], bx = p[Math.min(L - 2, m + 4)], by = p[Math.min(L - 2, m + 4) + 1], l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l
    for (const side of [1, -1]) {
      const vx = -uy * side, vy = ux * side
      if (found.some(l => l.side === side)) continue
      search: for (const part of remote ? [1, .75, .56] : [1, .75]) for (const shape of SHAPES) for (const back of remote ? BEHIND : RECESS) for (const slide of [0, .3, -.3]) {
        const deep = Math.sqrt(area * part * shape), wide = area * part / deep, edge = Math.max(HALF[+major] + VERGE, this.half(e)) + back
        const put = (a: number, b: number) => [p[m] + ux * (a + slide * wide) + vx * b, p[m + 1] + uy * (a + slide * wide) + vy * b], q = [...put(-wide / 2, edge), ...put(wide / 2, edge), ...put(wide / 2, edge + deep), ...put(-wide / 2, edge + deep)], [x, y] = put(0, edge + deep / 2)
        if (Math.min(...q) < 10 || Math.max(...q) > this.size - 10 || [0, 2, 4, 6].some(k => !own(this.tileAt(q[k], q[k + 1])))) continue
        let bad = false
        for (let a = -wide / 2 + 5; a < wide / 2 && !bad; a += 11) for (let b = edge + 5; b < edge + deep; b += 11) { const [gx, gy] = put(a, b); if (this.taboo[this.spot(gx, gy)]) { bad = true; break } }
        if (bad) continue
        const x0 = Math.min(q[0], q[2], q[4], q[6]), x1 = Math.max(q[0], q[2], q[4], q[6]), y0 = Math.min(q[1], q[3], q[5], q[7]), y1 = Math.max(q[1], q[3], q[5], q[7])
        for (const k of this.ways.within(x0, y0, x1, y1)) if (overlap(q, this.strips[k])) { bad = true; break }
        if (bad) continue
        const near = Math.max(HALF[+major] + VERGE, this.half(e)) + RECESS[0], drive = remote ? [[-DRIVE / 2, near], [DRIVE / 2, near], [DRIVE / 2, edge], [-DRIVE / 2, edge]].map(([a, b]) => [p[m] + ux * a + vx * b, p[m + 1] + uy * a + vy * b]) : [], way = drive.flat()
        if (remote && (Array.from({ length: Math.ceil((edge - near) / 4) + 1 }, (_, k) => put(-slide * wide, Math.min(edge, near + k * 4))).some(([x, y]) => !own(this.tileAt(x, y)) || !this.firm(x, y)) || [...this.ways.within(Math.min(...drive.map(c => c[0])), Math.min(...drive.map(c => c[1])), Math.max(...drive.map(c => c[0])), Math.max(...drive.map(c => c[1])))].some(k => overlap(way, this.strips[k])))) continue
        const under = [...new Set([...this.plotsAt(q), ...remote ? this.plotsAt(way) : []])]
        if (under.some(fixed)) continue
        let slope = 0, n = 0
        for (let a = -wide / 2; a <= wide / 2 && !bad; a += 15) for (let b = edge; b <= edge + deep; b += 15) { const [gx, gy] = put(a, b), g = ground.slope(gx, gy); slope += g; n++; if (g > STEEP || ground.shore(gx, gy) < SHORE || ground.tidal(gx, gy)) { bad = true; break } }
        if (bad || slope / (n || 1) > TILTED) continue
        // from the left to the right, seen from the street
        const quad = side > 0 ? q : [q[2], q[3], q[0], q[1], q[6], q[7], q[4], q[5]], [c0, c1, c2, c3] = [0, 2, 4, 6].map(k => pt(quad[k], quad[k + 1])), [d0, d1, d2, d3] = (side > 0 ? drive : [drive[1], drive[0], drive[3], drive[2]]).map(c => c && pt(c[0], c[1])), kind = major ? MAIN : SIDE
        found.push({ side, q: quad, x, y, area: wide * deep, s, near: remote ? .5 : .5 + slide, site: true, slope: slope / (n || 1), under, shape: remote ? { at: [d0, d1, d2, c1, c2, c3, c0, d3], by: [kind, 0, 0, 0, 0, 0, 0, 0] } : { at: [c0, c1, c2, c3], by: [kind, 0, 0, 0] } })
        break search
      }
    } }
    return found
  }
  /** Land for long parks along the water: plots side by side on ground nobody owns, each with the water behind it, and a street that `built` allows at one of them at least. */
  banks(own: (tile: number) => number, built: (e: number) => boolean): Lot[][] {
    const { ground, size } = this, S = STROLL, found: Lot[][] = [], seen = new Set<number>(), cell = (x: number, y: number) => (y / 16 | 0) * 4096 + (x / 16 | 0)
    const free = (x: number, y: number) => {
      if (Math.min(x, y) < 12 || Math.max(x, y) > size - 12 || !own(this.tileAt(x, y)) || ground.shore(x, y) < 1 || ground.slope(x, y) > STEEP) return false
      const q = [x - 2, y - 2, x + 2, y - 2, x + 2, y + 2, x - 2, y + 2]
      for (const k of this.ways.within(x, y, x, y)) if (overlap(q, this.strips[k])) return false
      for (const k of this.taken.within(x, y, x, y)) if (this.shapes[k] && inside(this.shapes[k]!, x, y)) return false
      return !this.lanes.some(o => inside(o.lane, x, y))
    }
    // away from the water, over some metres so that small bends do not count
    const away = (x: number, y: number): Point | undefined => { const d = 6, a = ground.shore(x + d, y) - ground.shore(x - d, y), b = ground.shore(x, y + d) - ground.shore(x, y - d), l = Math.hypot(a, b); return l > 2 ? pt(a / l, b / l) : undefined }
    const beach = (x: number, y: number) => ground.tidal(x, y), from = (x: number, y: number) => (beach(x, y) ? S.beach : S.gap) + S.off
    type Stop = { x: number; y: number; n: Point; /** metres from the line it is traced along to both sides, as far as the land is free */ low: number; deep: number }
    const trace = (x: number, y: number, way: number, sea: boolean) => {
      const out: Stop[] = [], gap = (sea ? S.beach : S.gap) + S.off
      let was: Point | undefined
      for (let k = 0; k < 400; k++) {
        const g = away(x, y); if (!g || was && g[0] * was[0] + g[1] * was[1] < .5 || beach(x, y) !== sea) break
        const u = was ? pt(g[0] + was[0], g[1] + was[1]) : g, l = Math.hypot(u[0], u[1]), v = pt(u[0] / l, u[1] / l)
        let deep = free(x, y) ? 0 : -9, low = 0; while (deep >= 0 && deep < S.wide - S.off && free(x + v[0] * (deep + 2), y + v[1] * (deep + 2))) deep += 2; while (low > -S.off && free(x + v[0] * (low - 1), y + v[1] * (low - 1))) low--
        if (deep - low < S.thin || k && seen.has(cell(x, y)) && !out.slice(-4).some(c => cell(c.x, c.y) === cell(x, y))) break
        out.push({ x, y, n: v, low, deep }); seen.add(cell(x, y)); was = v
        x += -v[1] * way * S.step; y += v[0] * way * S.step
        const b = away(x, y); if (!b) break
        const o = Math.max(-6, Math.min(6, gap - ground.shore(x, y))); x += b[0] * o; y += b[1] * o
      }
      return out
    }
    for (let t = 0; t < this.tiles ** 2; t++) if (own(t)) for (let y = (t / this.tiles | 0) * BLOCK * TILE + 6; y < ((t / this.tiles | 0) + 1) * BLOCK * TILE; y += 12) for (let x = t % this.tiles * BLOCK * TILE + 6; x < (t % this.tiles + 1) * BLOCK * TILE; x += 12) {
      if (x > size - 12 || y > size - 12 || ground.shore(x, y) >= 60 || Math.abs(ground.shore(x, y) - from(x, y)) > 6 || seen.has(cell(x, y)) || !free(x, y)) continue
      const sea = beach(x, y), line = [...trace(x, y, -1, sea).slice(1).reverse(), ...trace(x, y, 1, sea)], N = line.length
      seen.add(cell(x, y))
      if (N * S.step < S.short) continue
      const put = (c: Stop, d: number) => pt(c.x + c.n[0] * d, c.y + c.n[1] * d), at: number[] = []
      for (let k = 0; k < N; k += S.piece) at.push(k)
      if (N - 1 - at[at.length - 1] > 2) at.push(N - 1)
      // as wide as the narrowest place around each corner allows, and further from the water where the bank bends
      const deep = at.map(k => Math.min(...line.slice(Math.max(0, k - 2), k + 3).map(c => c.deep)) - .5), near = at.map(k => line[k].low)
      const plot = (i: number): Piece => { const a = line[at[i]], b = line[at[i + 1]], c = [put(a, deep[i]), put(b, deep[i + 1]), put(b, near[i + 1]), put(a, near[i])], q: Piece = { at: c, by: [LAND, LAND, LAND, LAND] }; if (extentOf(q) < 0) q.at = [c[1], c[0], c[3], c[2]]; return q }
      const good = (q: Piece) => { const [x0, y0, x1, y1] = box(q); return convex(q).length === 1 && extentOf(q) > 120 && !this.wet(q) && ![...this.ways.within(x0, y0, x1, y1)].some(i => overlap(q.at.flat(), this.strips[i])) && ![...new Set(this.taken.within(x0, y0, x1, y1))].some(i => this.shapes[i] && clash(q, this.shapes[i]!)) && !this.lanes.some(o => clash(q, o.lane)) }
      for (let round = 0; round < 4; round++) for (let i = 0; i + 1 < at.length; i++) { const q = plot(i); if (good(q)) continue; const wet = this.wet(q); for (const k of [i, i + 1]) { const w = deep[k] - near[k] - S.thin + 1; if (w > 0) if (wet) near[k] += Math.min(2, w); else deep[k] -= Math.min(2, w) } }
      const runs: Piece[][] = [[]]
      for (let i = 0; i + 1 < at.length; i++) { const q = plot(i); if (good(q)) runs[runs.length - 1].push(q); else runs.push([]) }
      const many = Math.round(S.long / S.step / S.piece)
      for (const run of runs) for (let i = 0; i < run.length; i += many) {
        const some = run.slice(i, run.length - i < many * 1.5 ? run.length : i + many); if (some.length < run.length - i) { /* more follow */ } else i = run.length
        if (some.length < 3) continue
        // the street it is reached from
        let way = -1, d = S.near
        const [x0, y0, x1, y1] = some.map(box).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])])
        for (const e of this.passing([x0 - 30, y0 - 30, x1 + 30, y0 - 30, x1 + 30, y1 + 30, x0 - 30, y1 + 30])) if (built(e)) for (const q of some) for (let k = 0; k < 4; k++) { const a = q.at[k], b = q.at[(k + 1) % 4]; for (const t of [0, .25, .5, .75]) { const l = this.off(e, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) - this.edge(e); if (l < d) { d = l; way = e } } }
        // beside a bridge: the street that leads there
        if (way >= 0 && this.crossing[way] >= 0) { const c = some[some.length >> 1].at[0], far = (n: number) => Math.hypot(this.nx[n] - c[0], this.ny[n] - c[1]), n = far(this.from[way]) < far(this.to[way]) ? this.from[way] : this.to[way]; way = -1; for (let j = this.inStart[n]; j < this.inStart[n + 1]; j++) { const e = this.inLink[j] & ~1; if (built(e) && this.crossing[e] < 0) way = e } }
        if (way < 0) continue
        found.push(some.map(shape => { const q = shape.at.flat(), x = (q[0] + q[2] + q[4] + q[6]) / 4, y = (q[1] + q[3] + q[5] + q[7]) / 4; return { q, x, y, area: extentOf(shape), s: way >> 1, near: .5, site: true, slope: ground.slope(x, y), under: [], shape } }))
      }
    }
    return found
  }
  private wet(p: Piece) { const [x0, y0, x1, y1] = box(p); for (let x = x0; x <= x1; x += 4) for (let y = y0; y <= y1; y += 4) if (inside(p, x, y) && this.ground.shore(x, y) < .5) return true; return false }
  /** does a large plot lie behind others, with a drive to the street? */
  remote(p: number) { return this.site[p] > 0 && this.shapes[p]!.at.length > 6 }
  /** Is plot p behind others, reached by a lane only? Homes, offices, workshops and small factories may be there, but nothing the public has to find. */
  rear(p: number) { const s = this.shapes[p]; return !!s && !this.site[p] && hidden(s) }
  /** is plot p at a side street that leads nowhere? Guests would not find a hotel there */
  aside(p: number) { const e = this.plink[p]; return !this.major[e] && [this.from[e], this.to[e]].some(n => this.inStart[n + 1] - this.inStart[n] === 1) }
  /** The land `s` of the plots `mine`, reaching up to `deep` metres back from its street into open land, or none if anything is in the way there: water, slopes, streets, lanes, other plots, or strips kept for side streets. */
  deeper(s: Piece, mine: number[], deep: number, own: (tile: number) => number): Piece | undefined {
    const f = face(s), N = s.at.length; if (!f) return
    const a = s.at[f.k], g = (f.k + f.n) % N, b = s.at[g], wide = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / wide, (b[0] - a[0]) / wide], y = (c: Point) => (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]
    // Both sides go on straight from where they end; the back between them may have steps.
    const side = (k: number, step: number) => {
      let to = k, u = n
      for (let i = 0; i < N; i++) { const p = s.at[to], q = s.at[(to + step + N) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, v = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; if (v[0] * n[0] + v[1] * n[1] < .9) break; if (l > 10) u = v; to = (to + step + N) % N }
      const p = s.at[to], more = (deep - y(p)) / (u[0] * n[0] + u[1] * n[1])
      return { to, end: pt(p[0] + u[0] * more, p[1] + u[1] * more) }
    }, { to: c, end: c2 } = side(g, 1), { to: d, end: d2 } = side(f.k, -1)
    if (c === d) return
    for (let k = c; ; k = (k + 1) % N) { if (y(s.at[k]) > deep - 8) return; if (k === d) break }
    // sides that spread would make a fan, or meet
    const end = Math.hypot(c2[0] - d2[0], c2[1] - d2[1]); if (end < wide * .7 || end > wide * 1.35) return
    const back: Point[] = [], rest: number[] = []
    for (let k = d; k !== c; k = (k + N - 1) % N) back.push(s.at[k])
    for (let k = d; k !== c; k = (k + 1) % N) rest.push(k)
    const behind: Piece = { at: [s.at[c], c2, d2, ...back], by: [] }, all = tidy({ at: [...rest.map(k => s.at[k]), s.at[c], c2, d2], by: [...rest.map(k => s.by[k]), LAND, LAND, LAND] })
    behind.by = behind.at.map(() => LAND)
    if (extentOf(behind) < 200 || !simple(behind) || !proper(all) || hollow(all) > Math.max(STEPPED, hollow(s))) return
    const [x0, y0, x1, y1] = box(behind)
    if (Math.min(x0, y0) < 10 || Math.max(x1, y1) > this.size - 10 || [c2, d2].some(c => !own(this.tileAt(c[0], c[1]))) || this.damp(behind) > .06) return
    for (const k of this.ways.within(x0, y0, x1, y1)) if (covers(behind, this.strips[k])) return
    for (const k of new Set(this.taken.within(x0, y0, x1, y1))) if (!mine.includes(k) && this.shapes[k] && clash(behind, this.shapes[k]!)) return
    if (this.lanes.some(o => clash(behind, o.lane)) || this.reserved(behind).own) return
    return all
  }
  /** The same land with a straight back: open land fills the steps where plots of unequal depth were joined. */
  squared(s: Piece, mine: number[], own: (tile: number) => number): Piece | undefined {
    const f = face(s); if (!f) return
    const a = s.at[f.k], b = s.at[(f.k + f.n) % s.at.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return this.deeper(s, mine, Math.max(...s.at.map(c => ((c[1] - a[1]) * (b[0] - a[0]) - (c[0] - a[0]) * (b[1] - a[1])) / l)) + 8.5, own)
  }
  /** where the building on plot p stands, which covers `share` of its land */
  body(p: number, share: number, line = this.line): Footprint {
    const q = this.corner(p), b = this.yards.get(p)!, n = b.length / 3
    return standing(this, this.passing(q), this.plink[p], q, Math.min(.8, share * this.area[p] / (extent(q) || 1)), line, Array.from({ length: n }, (_, k) => k).filter(k => b[k * 3 + 2]).map(k => { const j = (k + 1) % n; return [b[k * 3], b[k * 3 + 1], b[j * 3], b[j * 3 + 1]] }), this.site[p] ? APART : this.clear(this.shapes[p]))
  }
  /** Land that plot p could do without beside its building or behind it, with what is left of it then. `most`: share the building may cover; `hall`: lorries have to get past it. */
  spare(p: number, at: Footprint, most: number, hall: boolean): { rest: Piece; part: Piece; back: boolean }[] {
    const s = this.shapes[p]!, out: { rest: Piece; part: Piece; back: boolean }[] = [], a = Math.hypot(...at.u), d = Math.hypot(...at.w), was = hidden(s), beside = hall ? 9 : this.clear(s)
    for (const [v, l, keep, back] of [[at.u, a, beside, false], [[-at.u[0], -at.u[1]], a, beside, false], [at.w, d, 10, true]] as const) {
      const n: Point = [v[0] / l, v[1] / l], [over, under] = split(s, pt(at.x + n[0] * (l + keep), at.y + n[1] * (l + keep)), n)
      if (over.length !== 1 || under.length !== 1) continue
      const [part] = over, [rest] = under, left = extentOf(rest)
      if (extentOf(part) < SMALL || !proper(rest) || !lot(rest) || hidden(rest) !== was || 4 * a * d > left * most) continue
      // it goes on facing the same street
      const f = face(rest), g = face(s)
      if (f && g && rest.by[f.k] === s.by[g.k]) out.push({ rest, part, back })
    }
    return out
  }
  /** What each of these plots becomes if all of them together become `to`: each keeps what it has of that, and the rest goes to the one it suits best. Undefined if a building would lose its ground or a plot falls apart. */
  shared({ plots, s: was, held }: Holding, to: Piece): Map<number, Piece> | undefined {
    if (plots.length < 2) return new Map([[plots[0], to]])
    const now = new Map<number, Piece>(); let left: Piece[] = []
    for (const p of plots) {
      const s = this.shapes[p]!, lost = minus(s, to).filter(q => extentOf(q) > .5)
      const [most, ...rest] = lost.length ? lost.reduce((a, q) => a.flatMap(x => minus(x, q)), [s]).sort((a, b) => extentOf(b) - extentOf(a)) : [s]
      if (!most) return
      now.set(p, most); left.push(...rest)
    }
    left.push(...minus(to, was))
    for (let more = true; more && left.length;) {
      more = false
      left = left.filter(q => {
        if (extentOf(q) < .5) return false
        let who = -1, low = Infinity, best: Piece | undefined
        for (const [p, s] of now) { if (!touch(s, q)) continue; const [u, ...others] = join([s, q]); if (!u || others.length || !simple(u)) continue; const x = messy(u) - messy(s); if (x < low) { low = x; who = p; best = u } }
        if (best) { now.set(who, best); more = true }
        return !best
      })
    }
    let all = 0
    for (const [p, q] of now) {
      const s = this.shapes[p]!; all += extentOf(q)
      if (q === s) { now.delete(p); continue }
      const b = held?.by.get(p); if (!simple(q) || extentOf(q) < (b ? extentOf(s) * .6 : SMALL) || b && face(s) && !face(q)) return
      // what stands on it stays, or there has to be room for something
      if (b ? b.some((c, i) => { const d = across(b, i); return !inside(q, c[0] * .95 + d[0] * .05, c[1] * .95 + d[1] * .05) }) : !lot(q) || messy(q) > Math.max(3, messy(s) + .5)) return
    }
    return left.length || Math.abs(all - extentOf(to)) > 2 || !now.size ? undefined : now
  }
  /** plots of one owner that lie next to each other, as one piece of land; undefined if they do not make one */
  whole(plots: number[]) { const all = join(plots.map(p => this.shapes[p]!)); return all.length === 1 && simple(all[0]) ? all[0] : undefined }
  /** What these plots become if the worst of their odd parts is cut off, and what that is. `wanted`: would somebody have these parts? */
  simpler({ plots, s, held: at }: Holding, wanted: (parts: Piece[]) => boolean): { rest: Piece; parts: Piece[] } | undefined {
    const was = hidden(s), g = face(s), all = extentOf(s), keep = at?.keep ?? 0, now = messy(s); if (!g) return
    const body = at?.at
    let best = .35, found: { rest: Piece; parts: Piece[] } | undefined
    for (const { o, n } of cuts(s)) for (const m of [n, [-n[0], -n[1]] as Point]) {
        if (body?.some(c => (c[0] - o[0]) * m[0] + (c[1] - o[1]) * m[1] > -keep)) continue
        const [over, under] = split(s, o, m); if (under.length !== 1 || !over.length) continue
        const [q] = under, a = extentOf(q), f = face(q)
        if (a < Math.max(SMALL, all * .7) || !f || q.by[f.k] !== s.by[g.k] || f.long < Math.min(14, g.long) || plots.length < 2 && !lot(q) || hidden(q) !== was) continue
        const gain = now - messy(q) - 1.2 * (1 - a / all); if (gain > best && wanted(over) && (plots.length < 2 || this.shared({ plots, s, held: at }, q))) { best = gain; found = { rest: q, parts: over } }
      }
    return found
  }
  /** can this land be a plot of its own? */
  alone(s: Piece) { const q = lot(s); return !!q && proper(s) && odd(s) < 1.5 && Math.hypot(q[2] - q[0], q[3] - q[1]) > 14 && s.by.some(k => k !== LAND) && !this.passed(s) }
  /** does a large site laid out for a public building lie here? */
  private passed(s: Piece) { const [x0, y0, x1, y1] = box(s); return [...new Set(this.taken.within(x0, y0, x1, y1))].some(k => this.site[k] && this.shapes[k] && clash(s, this.shapes[k]!)) }
  /** a new plot on land that plot p gave away */
  found(s: Piece): number | undefined {
    const q = lot(s), [x0, y0, x1, y1] = box(s), at = q && this.faces(s, q, [...this.passing([x0, y0, x1, y0, x1, y1, x0, y1])].filter(e => this.crossing[e] < 0 && this.along[e >> 1]))
    if (!q || !at || this.plots + 40 > this.area.length) return
    const p = this.enter({ q, x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4, area: extentOf(s), s: at.s, near: at.near, shape: s })
    this.laid[this.ptile[p]] += this.area[p]
    return p
  }
  /** does open land go on behind this piece, seen from (x, y)? */
  goesOn(s: Piece, x: number, y: number) {
    const [mx, my] = middle(s), l = Math.hypot(mx - x, my - y) || 1, u = (mx - x) / l, v = (my - y) / l
    let d = 0; while (d < 150 && inside(s, mx + u * d, my + v * d)) d += 2
    const at = [mx + u * (d + 14), my + v * (d + 14)]
    return this.isFree(at[0], at[1], 10) && !this.plotsAt([at[0] - 10, at[1] - 10, at[0] + 10, at[1] - 10, at[0] + 10, at[1] + 10, at[0] - 10, at[1] + 10]).size && !this.passed(s)
  }
  /** what plot k would be with this land, if that makes one sensible plot */
  united(k: number, s: Piece) { return united([this.shapes[k]!, s]) }
  /** two pieces of land as one, if they make one */
  joined(s: Piece, q: Piece) { if (!touch(s, q)) return; const [u, ...more] = join([s, q]); return u && !more.length && simple(u) ? u : undefined }
  /** after a saved city was loaded: borders anew, as it may be from a time when they told less */
  rim() { forget(); this.shapes.forEach((s, p) => { if (s) { s = this.shapes[p] = even(s); this.yards.set(p, border(s, this.corner(p))); this.fenced.add(p) } }) }
  /** gives plot p other land; `stay`: what is built fills its four corners and does not move */
  redraw(p: number, to: Piece, stay = false) {
    const a = extentOf(to)
    this.laid[this.ptile[p]] += a - this.area[p]; this.area[p] = a
    if (stay) this.shape(p, to, this.corner(p)); else this.shape(p, to)
    // it may face another street now
    const q = this.corner(p), [x0, y0, x1, y1] = box(to), f = face(to)
    if (this.site[p] || !f || to.by[f.k] === LANE) return
    const at = this.faces(to, q, this.passing([x0, y0, x1, y0, x1, y1, x0, y1])), was = this.plink[p] >> 1
    if (at && at.s !== was) { const l = this.along[was], i = l?.indexOf(p) ?? -1; if (i >= 0) l!.splice(i, 1); (this.along[at.s] ??= []).push(p); this.plink[p] = at.s * 2 }
  }
  /** how far back a plot reaches on average, in metres */
  depth(p: number) { const q = this.poly, o = p * 8; return (Math.hypot(q[o + 6] - q[o], q[o + 7] - q[o + 1]) + Math.hypot(q[o + 4] - q[o + 2], q[o + 5] - q[o + 3])) / 2 }
  private lift(p: number) { const s = this.shapes[p]; if (s) this.taken.drop(...box(s) as [number, number, number, number], p) }
  /** Lays out a large plot. The ordinary ones there stay until somebody clears them, but nothing new comes in between. */
  settle(l: Lot) {
    const p = this.enter(l)
    this.laid[this.ptile[p]] += l.area; this.under.set(p, l.under!); this.version++
    return p
  }
  /** A plot is given up: its land is open again, or part of plot `into`. */
  remove(p: number, into = -1) {
    const s = this.plink[p] >> 1, n = this.nodePlots[this.pnode[p]], cut = (list: number[], x: number) => { const k = list.indexOf(x); if (k >= 0) list.splice(k, 1) }
    if (into < 0) { cut(this.along[s]!, p); cut(n, p) }
    for (const k of this.beside[p]) cut(this.beside[k], p)
    this.lift(p); this.shapes[p] = undefined; this.yards.delete(p); this.fenced.add(p)
    this.laid[this.ptile[p]] -= this.area[p]
    this.beside[p] = []; this.area[p] = 0; this.site[p] = 0; this.poly.fill(0, p * 8, p * 8 + 8); this.under.delete(p); this.into[p] = into; if (into < 0) this.free.push(p); this.changes.plots.add(p); this.version++
  }
  /** m² of all plots */
  get offered() { let a = 0; for (let p = 0; p < this.plots; p++) a += this.area[p]; return a }
  /** what plots would be together, if that makes sense */
  together(list: number[]) { return united(list.map(p => this.shapes[p]!)) }
}
/** what has to stay when borders change: four corners in turn for each building or plot, also by plot, and how far a new border keeps from them */
export interface Held { at: Point[]; by: Map<number, Point[]>; keep: number }
/** plots next to each other that belong together, as one piece of land */
export interface Holding { plots: number[]; s: Piece; held?: Held }
/** the corner across from the i-th, where every four make up one body */
const across = (b: Point[], i: number) => b[(i & ~3) + (i + 2 & 3)]
/** how much harm a piece of land does that belongs to nobody, as a plot's shape is judged */
const idle = (q: Piece) => 1.5 + extentOf(q) / 150
/** the borders of a plot with other land, not with streets and lanes */
const neighbours = (p: Piece) => p.at.flatMap((a, k) => { const b = p.at[(k + 1) % p.at.length]; return p.by[k] === LAND ? [[...a, ...b]] : [] })
/** the middle of a strip */
const middle = ({ at }: Piece): [number, number] => [at.reduce((s, c) => s + c[0], 0) / at.length, at.reduce((s, c) => s + c[1], 0) / at.length]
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
