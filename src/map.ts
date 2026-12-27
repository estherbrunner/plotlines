import { Rng } from './rng.ts'
import { plan, HALF, INCLINE, VERGE, type Place, type Street } from './streets.ts'
import type { Ground } from './ground.ts'

export const BLOCK = 99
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

/** Everything that could ever be built: all streets the land allows, and the plots on both sides of each. The simulation decides what is. */
export interface CityMap {
  side: number; size: number
  /** junctions: place, height of the street there in metres above the sea */
  nodes: number; nx: Float32Array; ny: Float32Array; nz: Float32Array
  /** streets, each stored twice, once per direction: e and e ^ 1 */
  links: number; from: Int32Array; to: Int32Array; len: Float32Array; major: Uint8Array
  /** part of a road to a neighbouring city; they are there from the start */
  trunk: Uint8Array
  /** middle line of street e / 2, from its `from` to its `to`: points pathAt[e / 2] to pathAt[e / 2 + 1] of x, y */
  path: Float32Array; pathAt: Int32Array
  /** incoming links per node, CSR */
  inStart: Int32Array; inLink: Int32Array
  /** plots: 4 corners each, the first two at the street */
  plots: number; poly: Float32Array; area: Float32Array; /** nearest junction */ pnode: Int32Array; /** the street it faces */ plink: Int32Array
  /** 1: a large plot the street plan set aside, meant for a public building */
  site: Uint8Array
  /** plots along street e / 2: from plotAt[e / 2] up to plotAt[e / 2 + 1] */
  plotAt: Int32Array
  /** plots that touch, with no street between them, CSR */
  besideAt: Int32Array; beside: Int32Array
  /** land tiles per side, and the tile of each plot and of each street; a plot belongs to the tile of its street */
  /** the tile of each plot's middle, of its four corners, and of each junction */
  tiles: number; ptile: Int32Array; corners: Int32Array; ntile: Int32Array; ltile: Int32Array
  /** height and rise per metre, per plot; share under trees, per plot and node; all 0 on flat land */
  pz: Float32Array; slope: Float32Array; woods: Float32Array; nwoods: Float32Array
  /** nearest junction to each point of a grid of side + 1 by side + 1 points */
  grid: Int32Array
  /** bridges and tunnels the city can build, and which one each street belongs to, or -1 */
  crossings: Crossing[]; crossing: Int32Array
  /** the piece of dry land each junction lies on; water separates them */
  bank: Int32Array
  /** 0 to 1, per junction: how much there is to see from there, above the surroundings or near water */
  view: Float32Array
  /** where the city was founded; where the roads to its neighbours leave the region, and how they go on from there: x, y, height… */
  centre: number; exits: number[]; roads: number[][]
}
/** `ends` are the junctions it connects, `span` its metres over water or under the hill */
export interface Crossing { tunnel: boolean; links: number[]; ends: [number, number]; span: number; major: boolean }

export const makeMap = (seed: number, side: number, ground?: Ground, sites = true): CityMap => {
  const size = side * BLOCK, net = plan(seed, size, ground, sites ? TILE * BLOCK : 0), N = net.x.length, T = Math.ceil(side / TILE), wide = TILE * BLOCK
  const nx = Float32Array.from(net.x), ny = Float32Array.from(net.y), nz = Float32Array.from(net.z)
  const streets = net.streets.slice(), surface = streets.length
  if (ground) streets.push(...tunnels(ground, net.x, net.y, net.z, streets))
  const S = streets.length, L = S * 2
  const from = new Int32Array(L), to = new Int32Array(L), len = new Float32Array(L), major = new Uint8Array(L), trunk = new Uint8Array(L), crossing = new Int32Array(L).fill(-1), ltile = new Int32Array(L)
  const crossings: Crossing[] = [], pathAt = new Int32Array(S + 1), path: number[] = []
  const t = (v: number) => Math.min(T - 1, Math.max(0, v / wide | 0))
  streets.forEach((s, k) => {
    const e = k * 2, m = (s.path.length >> 2) * 2
    from[e] = to[e + 1] = s.a; to[e] = from[e + 1] = s.b
    len[e] = len[e + 1] = s.len; major[e] = major[e + 1] = +s.major; trunk[e] = trunk[e + 1] = +s.trunk
    ltile[e] = ltile[e + 1] = t((s.path[m + 1] + s.path[Math.max(1, m - 1)]) / 2) * T + t((s.path[m] + s.path[Math.max(0, m - 2)]) / 2)
    for (const v of s.path) path.push(v)
    pathAt[k + 1] = path.length / 2
    if (s.span) { crossing[e] = crossing[e + 1] = crossings.length; crossings.push({ tunnel: k >= surface, links: [e], ends: [s.a, s.b], span: s.span, major: s.major }) }
  })
  const inStart = new Int32Array(N + 1), inLink = new Int32Array(L)
  for (let e = 0; e < L; e++) inStart[to[e] + 1]++
  for (let i = 0; i < N; i++) inStart[i + 1] += inStart[i]
  const c = inStart.slice()
  for (let e = 0; e < L; e++) inLink[c[to[e]]++] = e

  const root = Int32Array.from(nx, (_, k) => k), find = (k: number) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k }
  for (const s of streets) if (!s.span) root[find(s.a)] = find(s.b)

  const { lots, plotAt } = parcels(seed, size, streets, surface, net.sites, ground), P = lots.length
  const plots = {
    poly: Float32Array.from(lots.flatMap(l => l.q)), area: Float32Array.from(lots, l => l.area), plink: Int32Array.from(lots, l => l.s * 2), ptile: Int32Array.from(lots, l => t(l.y) * T + t(l.x)), corners: Int32Array.from(lots.flatMap(l => [0, 2, 4, 6].map(k => t(l.q[k + 1]) * T + t(l.q[k])))), ntile: Int32Array.from(nx, (x, k) => t(ny[k]) * T + t(x)),
    pnode: Int32Array.from(lots, l => l.near < .5 ? streets[l.s].a : streets[l.s].b),
    pz: Float32Array.from(lots, l => ground?.height(l.x, l.y) ?? 0), slope: Float32Array.from(lots, l => l.site ? l.slope! : ground?.slope(l.x, l.y) ?? 0), site: Uint8Array.from(lots, l => +!!l.site), woods: Float32Array.from(lots, l => ground?.woods(l.x, l.y) ?? 0),
  }
  const grid = new Int32Array((side + 1) ** 2), hash = new Cells(size, 180)
  for (let k = 0; k < N; k++) hash.add(nx[k], ny[k], k)
  for (let j = 0; j <= side; j++) for (let i = 0; i <= side; i++) {
    let best = -1, d = 1e18
    for (let reach = 1; best < 0; reach += 2) for (const k of hash.around(i * BLOCK, j * BLOCK, reach)) { const q = (nx[k] - i * BLOCK) ** 2 + (ny[k] - j * BLOCK) ** 2; if (q < d) { d = q; best = k } }
    grid[j * (side + 1) + i] = best
  }
  return {
    side, size, nodes: N, nx, ny, nz, links: L, from, to, len, major, trunk, path: Float32Array.from(path), pathAt, inStart, inLink, plots: P, ...plots, plotAt, ...touching(size, lots), tiles: T, ltile, grid,
    nwoods: Float32Array.from(nx, (x, k) => ground?.shore(x, ny[k]) ? ground.woods(x, ny[k]) : 0),
    crossings, crossing, bank: Int32Array.from(nx, (_, k) => find(k)), view: Float32Array.from(nx, (x, k) => ground ? outlook(ground, x, ny[k]) : 0),
    centre: net.centre, exits: net.exits, roads: net.roads,
  }
}

/** things by place */
class Cells {
  w: number; c: number; list: number[][]
  constructor(size: number, c: number) { this.c = c; this.w = Math.ceil(size / c) + 3; this.list = Array.from({ length: this.w ** 2 }, () => []) }
  at(v: number) { return Math.min(this.w - 1, Math.max(0, v / this.c + 1 | 0)) }
  add(x: number, y: number, k: number) { const l = this.list[this.at(y) * this.w + this.at(x)]; if (l[l.length - 1] !== k) l.push(k) }
  *around(x: number, y: number, reach = 1) {
    const i = this.at(x), j = this.at(y), { w } = this
    for (let b = Math.max(0, j - reach); b <= Math.min(w - 1, j + reach); b++) for (let a = Math.max(0, i - reach); a <= Math.min(w - 1, i + reach); a++) yield* this.list[b * w + a]
  }
}

interface Lot { q: number[]; x: number; y: number; area: number; s: number; /** 0 to 1 along its street */ near: number; site?: boolean; slope?: number }

/** do two convex shapes overlap, or come nearer to each other than `gap`? */
const overlap = (a: number[], b: number[], gap = 0) => {
  for (const [p, q] of [[a, b], [b, a]]) for (let k = 0; k < p.length; k += 2) {
    const n = (k + 2) % p.length, ex = p[n] - p[k], ey = p[n + 1] - p[k + 1], l = Math.hypot(ex, ey)
    if (l < .01) continue
    let lo = 1e9, hi = -1e9, lo2 = 1e9, hi2 = -1e9
    for (let i = 0; i < p.length; i += 2) { const d = (p[i] * ey - p[i + 1] * ex) / l; lo = Math.min(lo, d); hi = Math.max(hi, d) }
    for (let i = 0; i < q.length; i += 2) { const d = (q[i] * ey - q[i + 1] * ex) / l; lo2 = Math.min(lo2, d); hi2 = Math.max(hi2, d) }
    if (hi + gap <= lo2 || hi2 + gap <= lo) return false
  }
  return true
}

/** Cuts plots along both sides of every street, wherever no other street, plot, water or steep slope is in the way. */
const parcels = (seed: number, size: number, streets: Street[], surface: number, sites: Place[], ground?: Ground) => {
  const r = new Rng(seed, 7, 0, 0), ways = new Cells(size, 60), taken = new Cells(size, 60), strips: number[][] = [], done: Lot[] = []
  for (let s = 0; s < surface; s++) {
    const p = streets[s].path, w = HALF[+streets[s].major] + 1
    for (let k = 0; k + 3 < p.length; k += 2) {
      const dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], l = Math.hypot(dx, dy) || 1, ox = -dy / l * w, oy = dx / l * w
      strips.push([p[k] + ox, p[k + 1] + oy, p[k + 2] + ox, p[k + 3] + oy, p[k + 2] - ox, p[k + 3] - oy, p[k] - ox, p[k + 1] - oy])
      ways.add((p[k] + p[k + 2]) / 2, (p[k + 1] + p[k + 3]) / 2, strips.length - 1)
    }
  }
  const kept = sites.map(p => ({ ...p, reach: Math.hypot(p.q[4] - p.q[0], p.q[5] - p.q[1]) / 2 + 40 }))
  const order = Array.from({ length: surface }, (_, s) => s).filter(s => !streets[s].span).sort((a, b) => +streets[b].major - +streets[a].major || a - b), own: Lot[][] = Array.from({ length: streets.length }, () => [])
  for (const s of order) {
    const { path: p, len, major } = streets[s], at = [0]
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
      const edge = HALF[+major] + VERGE
      for (let d = 7; d < len - 18;) {
        const w = Math.min(15 + r.next() * 13, len - 6 - d)
        const lot = (first: number, last: number): Lot | undefined => {
          const q = [...place(d + .6, edge * side), ...place(d + w - .6, edge * side), ...place(d + w - .6, (edge + last) * side), ...place(d + .6, (edge + first) * side)]
          const x = (q[0] + q[2] + q[4] + q[6]) / 4, y = (q[1] + q[3] + q[5] + q[7]) / 4
          if (Math.min(x, y) < 5 || Math.max(x, y) > size - 5) return
          // on the inside of a bend the back gets narrow
          if (Math.hypot(q[4] - q[6], q[5] - q[7]) < 6 || Math.hypot(q[4] - q[6], q[5] - q[7]) > w * 2.2) return
          for (const k of ways.around(x, y)) if (Math.hypot((strips[k][0] + strips[k][4]) / 2 - x, (strips[k][1] + strips[k][5]) / 2 - y) < 46 && overlap(q, strips[k])) return
          for (const k of taken.around(x, y)) if (Math.hypot(done[k].x - x, done[k].y - y) < 54 && overlap(q, done[k].q)) return
          for (const k of kept) if (Math.hypot(k.x - x, k.y - y) < k.reach && overlap(q, k.q)) return
          // the four sides turn the same way all around: no dents, and none cross
          let left = 0
          for (let k = 0; k < 8; k += 2) left += +((q[(k + 2) % 8] - q[k]) * (q[(k + 5) % 8] - q[(k + 3) % 8]) > (q[(k + 3) % 8] - q[k + 1]) * (q[(k + 4) % 8] - q[(k + 2) % 8]))
          if (left % 4) return
          let a = 0
          for (let k = 0; k < 8; k += 2) a += q[k] * q[(k + 3) % 8] - q[(k + 2) % 8] * q[k + 1]
          return { q, x, y, area: Math.abs(a) / 2, s, near: (d + w / 2) / len }
        }
        let fits: Lot | undefined
        for (const deep of DEPTHS) if (fits = lot(deep, deep)) break
        if (fits && ground) {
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
        if (fits) { own[s].push(fits); done.push(fits); taken.add(fits.x, fits.y, done.length - 1); d += w } else d += 5
      }
    }
  }
  // each site belongs to the street in front of it
  for (const { q, x, y, area, slope, front: [fx, fy] } of sites) {
    let s = -1, best = 1e9, near = 0
    streets.slice(0, surface).forEach((o, i) => { if (o.span) return; let d = 0; for (let k = 0; k + 3 < o.path.length; k += 2) { const e = Math.hypot((o.path[k] + o.path[k + 2]) / 2 - fx, (o.path[k + 1] + o.path[k + 3]) / 2 - fy), l = Math.hypot(o.path[k + 2] - o.path[k], o.path[k + 3] - o.path[k + 1]); if (e < best) { best = e; s = i; near = (d + l / 2) / o.len } d += l } })
    own[s].push({ q, x, y, area, s, near, site: true, slope })
  }
  const plotAt = new Int32Array(streets.length + 1)
  own.forEach((l, s) => { plotAt[s + 1] = plotAt[s] + l.length })
  return { lots: own.flat(), plotAt }
}

const touching = (size: number, lots: Lot[]) => {
  const cells = new Cells(size, 60), besideAt = new Int32Array(lots.length + 1), beside: number[] = []
  lots.forEach((l, p) => cells.add(l.x, l.y, p))
  lots.forEach((l, p) => {
    for (const q of cells.around(l.x, l.y)) if (q !== p && Math.hypot(l.x - lots[q].x, l.y - lots[q].y) < 62 && overlap(l.q, lots[q].q, 5)) beside.push(q)
    besideAt[p + 1] = beside.length
  })
  return { besideAt, beside: Int32Array.from(beside) }
}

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
    out.push({ a, b, path: [x[a], y[a], (x[a] + x[b]) / 2, (y[a] + y[b]) / 2, x[b], y[b]], len, major: true, trunk: false, span: len })
  }
  return out
}

const outlook = (g: Ground, x: number, y: number) => {
  let sum = 0, water = 0
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, r = k % 2 ? 300 : 650; sum += g.height(x + r * Math.cos(a), y + r * Math.sin(a)); water = Math.max(water, +!g.shore(x + 130 * Math.cos(a), y + 130 * Math.sin(a))) }
  return Math.min(1, Math.max(0, Math.min(1, (g.height(x, y) - sum / 12) / 40)) + water * .6)
}
