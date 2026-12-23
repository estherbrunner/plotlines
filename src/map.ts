import { Rng } from './rng.ts'
import type { Ground } from './ground.ts'

export const BLOCK = 90
/** blocks per side of a land tile */
export const TILE = 6
/** nobody builds on slopes above this */
export const STEEP = .3
/** a tunnel is worth looking at where a hill rises this many metres above the straight line */
const RIDGE = 30
/** longest bridge of a main street, in blocks */
const SPAN = 4

export interface CityMap {
  side: number; nodes: number; nx: Float32Array; ny: Float32Array
  /** links */
  links: number; from: Int32Array; to: Int32Array; len: Float32Array; major: Uint8Array
  /** incoming links per node, CSR */
  inStart: Int32Array; inLink: Int32Array
  /** plots: 4 corners each */
  plots: number; poly: Float32Array; area: Float32Array; pnode: Int32Array
  /** one direction of the street each plot faces, or -1 where no street runs there */
  plink: Int32Array
  /** land tiles per side, and the tile of each plot */
  tiles: number; ptile: Int32Array
  size: number
  /** metres above the sea, per node and plot; rise per metre, per plot; share under trees, per node and plot; all 0 on flat land */
  nz: Float32Array; nwoods: Float32Array; pz: Float32Array; slope: Float32Array; woods: Float32Array
  /** 1 where a street crosses water */
  bridge: Uint8Array
  /** bridges and tunnels the city can build, and which one each street belongs to, or -1 */
  crossings: Crossing[]; crossing: Int32Array
  /** the piece of dry land each crossing of streets lies on; water separates them */
  bank: Int32Array
  /** 0 to 1, per crossing of streets: how much there is to see from there, above the surroundings or near water */
  view: Float32Array
}
/** `ends` are the junctions it connects on dry ground, `span` its metres over water or under the hill */
export interface Crossing { tunnel: boolean; links: number[]; ends: [number, number]; span: number; major: boolean }

export const makeMap = (seed: number, side: number, ground?: Ground): CityMap => {
  const r = new Rng(seed, 1, 0, 0)
  const S = side + 1, N = S * S, T = Math.ceil(side / TILE)
  const nx = new Float32Array(N), ny = new Float32Array(N)
  const p1 = r.next() * 6, p2 = r.next() * 6, size = side * BLOCK
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = j * S + i, u = i * BLOCK, v = j * BLOCK
    nx[k] = u + 38 * Math.sin(v / 310 + p1) + (r.next() - .5) * 34
    ny[k] = v + 38 * Math.sin(u / 270 + p2) + (r.next() - .5) * 34
  }
  const from: number[] = [], to: number[] = [], len: number[] = [], major: number[] = []
  // main streets follow the borders of land tiles
  const isMajor = (i: number) => i % TILE === 0
  const link = (a: number, b: number, m: boolean) => {
    const l = Math.hypot(nx[a] - nx[b], ny[a] - ny[b])
    from.push(a, b); to.push(b, a); len.push(l, l); major.push(+m, +m)
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = j * S + i
    if (i < side && (isMajor(j) || j === 0 || j === side || r.next() > .08)) link(k, k + 1, isMajor(j))
    if (j < side && (isMajor(i) || i === 0 || i === side || r.next() > .08)) link(k, k + S, isMajor(i))
  }
  // a crossing that lost all four streets gets one back
  const met = new Set(from)
  for (let k = 0; k < N; k++) if (!met.has(k)) link(k, k + 1, false)
  if (ground) bridges(ground, N, nx, ny, from, to, len, major)
  const surface = from.length
  if (ground) tunnels(ground, side, nx, ny, (a, b) => link(a, b, true))
  const L = from.length
  const inStart = new Int32Array(N + 1), inLink = new Int32Array(L)
  for (let e = 0; e < L; e++) inStart[to[e] + 1]++
  for (let i = 0; i < N; i++) inStart[i + 1] += inStart[i]
  const c = inStart.slice()
  for (let e = 0; e < L; e++) inLink[c[to[e]]++] = e

  const poly: number[] = [], pnode: number[] = [], ptile: number[] = [], area: number[] = [], plink: number[] = [], pz: number[] = [], slope: number[] = [], woods: number[] = []
  const street = new Map(from.slice(0, surface).map((a, e) => [a * N + to[e], e]))
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const a = j * S + i, q = [a, a + 1, a + S + 1, a + S]
    const cx = q.reduce((s, k) => s + nx[k], 0) / 4, cy = q.reduce((s, k) => s + ny[k], 0) / 4
    const corner = q.map(k => {
      const d = Math.hypot(nx[k] - cx, ny[k] - cy), f = 1 - 7 / d
      return [cx + (nx[k] - cx) * f, cy + (ny[k] - cy) * f]
    })
    const turn = r.next() < .5 ? 0 : 1
    const [A, B, C, D] = turn ? [corner[1], corner[2], corner[3], corner[0]] : corner
    const at = (u: number, v: number) => [0, 1].map(m =>
      (A[m] * (1 - u) + B[m] * u) * (1 - v) + (D[m] * (1 - u) + C[m] * u) * v)
    const [na, nb, nc, nd] = turn ? [q[1], q[2], q[3], q[0]] : q
    // two rows back to back, each cut into 3 to 5 plots of uneven width
    const split = .42 + r.next() * .16
    for (let row = 0; row < 2; row++) {
      const n = 3 + r.int(3), w = Array.from({ length: n }, () => .7 + r.next() * .6)
      const sum = w.reduce((s, x) => s + x, 0)
      let u = 0
      for (const x of w) {
        const u2 = u + x / sum, v1 = row ? split : 0, v2 = row ? 1 : split
        const P = [at(u, v1), at(u2, v1), at(u2, v2), at(u, v2)]
        let s = 0
        for (let k = 0; k < 4; k++) { const m = P[(k + 1) % 4]; s += P[k][0] * m[1] - m[0] * P[k][1] }
        poly.push(...P.flat()); area.push(Math.abs(s) / 2)
        const mid = [0, 1].map(m => (P[0][m] + P[1][m] + P[2][m] + P[3][m]) / 4)
        const wet = ground && [mid, ...P].filter(([x, y]) => ground.depth(x, y) > 0).length
        const pitch = ground ? ground.slope(mid[0], mid[1]) : 0
        if (wet! > 1 || pitch > STEEP) { poly.length -= 8; area.length--; u = u2; continue }
        pz.push(ground?.height(mid[0], mid[1]) ?? 0); slope.push(pitch); woods.push(ground?.woods(mid[0], mid[1]) ?? 0)
        const mx = (P[0][0] + P[2][0]) / 2, my = (P[0][1] + P[2][1]) / 2
        let best = q[0], bd = 1e9
        for (const k of q) { const d = Math.hypot(nx[k] - mx, ny[k] - my); if (d < bd) { bd = d; best = k } }
        plink.push(street.get(row ? nd * N + nc : na * N + nb) ?? -1)
        pnode.push(best); ptile.push((j / TILE | 0) * T + (i / TILE | 0)); u = u2
      }
    }
  }
  const wet = Uint8Array.from(from, (a, e) => +(e < surface && !!ground && crosses(ground, nx[a], ny[a], nx[to[e]], ny[to[e]])))
  return {
    side, nodes: N, nx, ny, links: L, from: Int32Array.from(from), to: Int32Array.from(to), len: Float32Array.from(len),
    major: Uint8Array.from(major), inStart, inLink, plots: area.length, poly: Float32Array.from(poly),
    area: Float32Array.from(area), pnode: Int32Array.from(pnode), plink: Int32Array.from(plink), size, tiles: T, ptile: Int32Array.from(ptile),
    nz: Float32Array.from(nx, (x, k) => ground?.height(x, ny[k]) ?? 0), pz: Float32Array.from(pz), slope: Float32Array.from(slope), woods: Float32Array.from(woods),
    nwoods: Float32Array.from(nx, (x, k) => ground && !ground.depth(x, ny[k]) ? ground.woods(x, ny[k]) : 0),
    bridge: wet, ...spans(ground, nx, ny, from, to, len, major, wet, surface), view: Float32Array.from(nx, (x, k) => ground ? outlook(ground, x, ny[k]) : 0),
  }
}

const crosses = (g: Ground, x: number, y: number, x2: number, y2: number) => {
  for (let k = 0; k <= 8; k++) if (g.depth(x + (x2 - x) * k / 8, y + (y2 - y) * k / 8) > 0) return true
  return false
}

/** Leaves out streets that would run through water, except short bridges of main streets and whatever it takes to reach every part of a land tile. */
const bridges = (g: Ground, N: number, nx: Float32Array, ny: Float32Array, from: number[], to: number[], len: number[], major: number[]) => {
  const E = from.length / 2, wet = Array.from({ length: E }, (_, k) => crosses(g, nx[from[k * 2]], ny[from[k * 2]], nx[to[k * 2]], ny[to[k * 2]]))
  const keep = wet.map(w => !w), S = Math.sqrt(N), lines = new Map<string, number[]>()
  for (let k = 0; k < E; k++) if (major[k * 2]) {
    const a = from[k * 2], across = to[k * 2] === a + 1, name = across ? `y${a / S | 0}` : `x${a % S}`
    lines.set(name, [...lines.get(name) ?? [], k])
  }
  for (const line of lines.values()) for (let i = 0; i < line.length; i++) {
    let j = i
    while (j < line.length && wet[line[j]]) j++
    if (j > i && j - i <= SPAN && i > 0 && j < line.length) for (let q = i; q < j; q++) keep[line[q]] = true
    i = j
  }
  // every land tile holds together by itself, so the city can grow over any of them; bridges nobody uses are never drawn
  const T = Math.ceil((S - 1) / TILE), inside: number[][] = Array.from({ length: T * T }, () => []), root = new Int32Array(N)
  const find = (k: number) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k }
  for (let k = 0; k < E; k++) {
    const a = from[k * 2], b = to[k * 2], i = a % S, j = a / S | 0, i2 = b % S, j2 = b / S | 0
    for (let y = Math.max(0, Math.ceil(j2 / TILE) - 1); y <= Math.min(T - 1, j / TILE | 0); y++) for (let x = Math.max(0, Math.ceil(i2 / TILE) - 1); x <= Math.min(T - 1, i / TILE | 0); x++) inside[y * T + x].push(k)
  }
  for (const own of inside) {
    for (const k of own) { root[from[k * 2]] = from[k * 2]; root[to[k * 2]] = to[k * 2] }
    for (const k of own) if (keep[k]) root[find(from[k * 2])] = find(to[k * 2])
    for (const k of own.filter(k => !keep[k]).sort((a, b) => major[b * 2] - major[a * 2] || a - b)) {
      const a = find(from[k * 2]), b = find(to[k * 2])
      if (a !== b) { root[a] = b; keep[k] = true }
    }
  }
  for (const a of [from, to, len, major]) { const kept = a.filter((_, e) => keep[e >> 1]); a.length = 0; for (const x of kept) a.push(x) }
}

/** straight ways under a hill, along main streets, from one main crossing to the next or the one after */
const tunnels = (g: Ground, side: number, nx: Float32Array, ny: Float32Array, dig: (a: number, b: number) => void) => {
  const S = side + 1
  for (let j = 0; j < S; j += TILE) for (let i = 0; i < S; i += TILE) for (const [di, dj] of [[1, 0], [0, 1]]) for (const n of [1, 2]) {
    const i2 = i + di * TILE * n, j2 = j + dj * TILE * n
    if (i2 >= S || j2 >= S) continue
    const a = j * S + i, b = j2 * S + i2, ha = g.height(nx[a], ny[a]), hb = g.height(nx[b], ny[b]), len = Math.hypot(nx[b] - nx[a], ny[b] - ny[a])
    if (g.depth(nx[a], ny[a]) || g.depth(nx[b], ny[b]) || Math.abs(ha - hb) / len > .07) continue
    let rise = 0, low = 0
    for (let k = 1; k < 24; k++) { const t = k / 24, h = g.height(nx[a] + (nx[b] - nx[a]) * t, ny[a] + (ny[b] - ny[a]) * t) - ha - (hb - ha) * t; rise = Math.max(rise, h); low = Math.min(low, h) }
    if (rise > RIDGE && low > -12) { dig(a, b); break }
  }
}

/** Streets over the same water form one bridge; every tunnel stands for itself. */
const spans = (g: Ground | undefined, nx: Float32Array, ny: Float32Array, from: number[], to: number[], len: number[], major: number[], wet: Uint8Array, surface: number) => {
  const N = nx.length, crossing = new Int32Array(from.length).fill(-1), crossings: Crossing[] = [], root = Int32Array.from(nx, (_, k) => k)
  const find = (k: number) => { while (root[k] !== k) k = root[k] = root[root[k]]; return k }
  for (let e = 0; e < surface; e += 2) if (!wet[e]) root[find(from[e])] = find(to[e])
  const bank = Int32Array.from(nx, (_, k) => find(k))
  if (!g) return { crossings, crossing, bank }
  const under = Uint8Array.from(nx, (x, k) => +(g.depth(x, ny[k]) > 0)), at: number[][] = Array.from({ length: N }, () => [])
  for (let e = 0; e < surface; e += 2) if (wet[e]) { at[from[e]].push(e); at[to[e]].push(e) }
  for (let e0 = 0; e0 < surface; e0 += 2) if (wet[e0] && crossing[e0] < 0) {
    const links = [e0]
    crossing[e0] = crossings.length
    for (const e of links) for (const k of [from[e], to[e]]) if (under[k]) for (const q of at[k]) if (crossing[q] < 0) { crossing[q] = crossings.length; links.push(q) }
    const shore = links.flatMap(e => [from[e], to[e]]).filter(k => !under[k])
    let ends: [number, number] = [from[e0], to[e0]], far = -1
    for (const a of shore) for (const b of shore) { const d = Math.hypot(nx[a] - nx[b], ny[a] - ny[b]) + (bank[a] !== bank[b] ? 1e5 : 0); if (a < b && d > far) { far = d; ends = [a, b] } }
    let span = 0
    for (const e of links) for (let k = 0; k < 16; k++) if (g.depth(nx[from[e]] + (nx[to[e]] - nx[from[e]]) * (k + .5) / 16, ny[from[e]] + (ny[to[e]] - ny[from[e]]) * (k + .5) / 16) > 0) span += len[e] / 16
    crossings.push({ tunnel: false, links, ends, span: Math.max(20, span), major: links.some(e => major[e] > 0) })
  }
  for (let e = surface; e < from.length; e += 2) { crossing[e] = crossings.length; crossings.push({ tunnel: true, links: [e], ends: [from[e], to[e]], span: len[e], major: true }) }
  for (let e = 0; e < from.length; e += 2) crossing[e + 1] = crossing[e]
  return { crossings, crossing, bank }
}

const outlook = (g: Ground, x: number, y: number) => {
  let sum = 0, water = 0
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, r = k % 2 ? 300 : 650; sum += g.height(x + r * Math.cos(a), y + r * Math.sin(a)); water = Math.max(water, +(g.depth(x + 130 * Math.cos(a), y + 130 * Math.sin(a)) > 0)) }
  return Math.min(1, Math.max(0, Math.min(1, (g.height(x, y) - sum / 12) / 40)) + water * .6)
}
