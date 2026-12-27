import { Rng } from './rng.ts'
import { clamp, key, noise, smoothstep } from './noise.ts'
import type { Ground } from './ground.ts'

/** Main streets enclose blocks. Larger ones than this get another main street through them; a main street that ends in the middle of a smaller one, down to the second size, leads on to the other side. In m² */
const BLOCKS = [36e4, 12e4]
/** a block smaller than this, in m², or thinner than this, where a circle is 1, joins the one next to it, as long as both together are no larger than the last figure */
const SLIVER = [9e4, .42, 46e4]
/** steepest street, in metres of rise per metre */
export const INCLINE = .1
/** half the width of a side street and of a main street, with pavements */
export const HALF = [5, 8]
/** between the edge of a street and the plots along it */
export const VERGE = 1.5
/** how often the city can widen a street, and by how many metres to each side */
export const WIDENINGS = 3, LANE = 1.5
/** usual distance between two junctions, and from one main street to the next */
const STEP = 104, MAIN_EVERY = 5
/** main streets lead around the centre at these distances, in metres */
const RINGS = [950, 2000]
/** how far a dead end may be from the street it is linked to, in metres */
const LINK = 220
/** how far a street may cut into the ground or stand above it, in metres */
const CUT = 4
/** what a metre of tunnel to a neighbouring city counts, in metres of easy road */
const TUNNEL = 4
/** a road to a neighbour that would lie deeper than this in the ground already within the region goes into a tunnel there */
const DEEP = 12
/** two roads out of town that come this near each other are one until they part */
const BESIDE = 60
/** longest bridge of a main street, in metres */
const SPAN = 360
/** what planners reckon for a bridge, in metres of ordinary street: its two ends, and every metre of water */
const ABUTMENTS = 150, DECK = 25
/** how far the roads out of town run beyond the city's region, in metres; the world ends there */
const BEYOND = 3100

/** Large sites that the plan keeps free of streets, largest first: how many blocks along a main street, how deep, how far apart from each other and how far from the centre at least, and the steepest ground on average */
const SITES = [
  { blocks: 3, deep: 200, apart: 1900, out: 1000, steep: .08 },
  { blocks: 2, deep: 135, apart: 1000, out: 450, steep: .1 },
  { blocks: 1, deep: 95, apart: 560, out: 150, steep: .12 },
]
/** how far a site may lie behind a bend of its street, and metres between it and the water */
const RECESS = 16, SHORE = 8

/** four corners, the first two at the street, and the middle of that front on the street itself */
export interface Place { q: number[]; x: number; y: number; area: number; front: [number, number]; slope: number }
export interface Street {
  a: number; b: number
  /** its middle line from a to b: x, y, x, y… */
  path: number[]
  len: number; major: boolean
  /** part of the road to a neighbouring city */
  trunk: boolean
  /** metres over water, 0 for an ordinary street */
  span: number
}
interface Hit { s: number; k: number; x: number; y: number }
export interface Network {
  x: number[]; y: number[]; z: number[]; streets: Street[]
  /** where the city was founded, and the junctions where the roads to its neighbours leave its region: north, east, south, west */
  centre: number; exits: number[]
  /** those roads beyond the region: x, y, z, x, y, z… */
  roads: number[][]
  /** large pieces of land no street leads through, for public buildings */
  sites: Place[]
}

/**
 * All streets the city could ever build. The four roads to its neighbours come first, along the easiest way through the land. From there streets
 * branch off: along the slope where it is steep, across it only as steeply as allowed, straight where the land is flat. Nothing here is built yet.
 */
export const plan = (seed: number, size: number, ground?: Ground, /** width of a land tile: no site lies on two of them */ tile = 0): Network => {
  const r = new Rng(seed, 1, 0, 0), nk = key(seed, 91)
  const G = 30, F = Math.ceil(size / G) + 1
  const raw = (x: number, y: number) => ground ? ground.height(x, y) : 0
  const wet = (x: number, y: number) => !!ground && (x < 0 || y < 0 || x > size || y > size ? ground.lake(x, y) : ground.shore(x, y) < 5)
  // only a road to a neighbouring city may cross the shore
  const tidal = (x: number, y: number) => !!ground && ground.tidal(x, y)
  // the lie of the land without its bumps
  let calm = new Float32Array(F * F)
  for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) calm[j * F + i] = raw(i * G, j * G)
  const blur = (a: Float32Array) => a.map((_, k) => {
    const i = k % F, j = k / F | 0
    let s = 0, n = 0
    for (let q = Math.max(0, j - 1); q <= Math.min(F - 1, j + 1); q++) for (let p = Math.max(0, i - 1); p <= Math.min(F - 1, i + 1); p++) { s += a[q * F + p]; n++ }
    return s / n
  })
  const bed = calm = blur(calm), wide = blur(blur(bed))
  const mix = (a: Float32Array, x: number, y: number) => {
    const u = clamp(x / G, 0, F - 1.001), v = clamp(y / G, 0, F - 1.001), i = u | 0, j = v | 0, s = u - i, t = v - j, c = j * F + i
    return (a[c] * (1 - s) + a[c + 1] * s) * (1 - t) + (a[c + F] * (1 - s) + a[c + F + 1] * s) * t
  }
  const rise = (x: number, y: number) => [(mix(wide, x + 25, y) - mix(wide, x - 25, y)) / 50, (mix(wide, x, y + 25) - mix(wide, x, y - 25)) / 50]

  const x: number[] = [], y: number[] = [], z: number[] = [], streets: Street[] = [], at: number[][] = []
  // which streets pass through each cell of 60 m
  const C = 60, W = Math.ceil(size / C) + 2, cells: number[][] = Array.from({ length: W * W }, () => []), junctions: number[][] = Array.from({ length: W * W }, () => [])
  const cell = (px: number, py: number) => clamp(py / C + 1 | 0, 0, W - 1) * W + clamp(px / C + 1 | 0, 0, W - 1)
  const around = (px: number, py: number, list: number[][], reach = 1) => {
    const c = cell(px, py), i = c % W, j = c / W | 0, out = new Set<number>()
    for (let b = Math.max(0, j - reach); b <= Math.min(W - 1, j + reach); b++) for (let a = Math.max(0, i - reach); a <= Math.min(W - 1, i + reach); a++) for (const k of list[b * W + a]) out.add(k)
    return out
  }
  const junction = (px: number, py: number, pz: number) => { x.push(px); y.push(py); z.push(pz); at.push([]); junctions[cell(px, py)].push(x.length - 1); return x.length - 1 }
  const index = (s: number, path: number[]) => { for (let k = 0; k + 3 < path.length; k += 2) for (const [px, py] of [[path[k], path[k + 1]], [(path[k] + path[k + 2]) / 2, (path[k + 1] + path[k + 3]) / 2], [path[k + 2], path[k + 3]]]) { const c = cells[cell(px, py)]; if (!c.includes(s)) c.push(s) } }
  const lay = (a: number, b: number, path: number[], major: boolean, trunk = false, span = 0) => {
    streets.push({ a, b, path, len: length(path), major, trunk, span }); at[a].push(streets.length - 1); at[b].push(streets.length - 1); index(streets.length - 1, path)
    return streets.length - 1
  }
  /** a new junction in the middle of a street, near point k of its path */
  const split = (s: number, k: number, px: number, py: number) => {
    const o = streets[s], head = [...o.path.slice(0, k * 2 + 2), px, py], tail = [px, py, ...o.path.slice(k * 2 + 2)], t = length(head) / (length(head) + length(tail))
    const n = junction(px, py, z[o.a] + (z[o.b] - z[o.a]) * t), end = o.b
    at[end] = at[end].filter(q => q !== s)
    o.b = n; o.path = head; o.len = length(head); at[n].push(s)
    lay(n, end, tail, o.major, o.trunk)
    return n
  }
  /** nearest point of a street: distance, point of its path before it, place */
  const nearest = (s: number, px: number, py: number) => {
    const p = streets[s].path
    let d = 1e9, k = 0, qx = 0, qy = 0
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], t = clamp(((px - p[i]) * dx + (py - p[i + 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), ax = p[i] + dx * t, ay = p[i + 1] + dy * t, e = Math.hypot(px - ax, py - ay)
      if (e < d) { d = e; k = i / 2; qx = ax; qy = ay }
    }
    return { d, k, x: qx, y: qy }
  }

  /** a main road along a line, with junctions, up to `goal`; from junction `start`, or from the edge of the region. Returns the heights of its junctions, or null if it would be too steep. */
  const road = (inner: [number, number][], start: number, goal: number, trunk: boolean): number[] | null => {
    // junctions about every STEP metres, and on both banks of any water
    const stops = [0], bridge = new Set<number>()
    let since = 0, shore = -1
    for (let k = 1; k < inner.length; k++) {
      since += Math.hypot(inner[k][0] - inner[k - 1][0], inner[k][1] - inner[k - 1][1])
      const w = wet(...inner[k]), was = wet(...inner[k - 1])
      if (w && !was && shore < 0 && k > 1) { shore = k - 1; if (stops[stops.length - 1] !== shore) { if (since < 45 && stops.length > 1 && !bridge.has(stops.length - 1)) stops.pop(); stops.push(shore) } }
      if (shore >= 0) { if (!w && !wet(...inner[Math.min(inner.length - 1, k + 2)])) { bridge.add(stops.length); stops.push(k); shore = -1; since = 0 } continue }
      if (since >= STEP && inner.length - k > 5) { stops.push(k); since = 0 }
    }
    if (stops[stops.length - 1] !== inner.length - 1) stops.push(inner.length - 1)
    const s = [0]; for (let k = 1; k < inner.length; k++) s.push(s[k - 1] + Math.hypot(inner[k][0] - inner[k - 1][0], inner[k][1] - inner[k - 1][1]))
    const total = s[s.length - 1], G = INCLINE * .97
    if (start >= 0 && Math.abs(z[start] - z[goal]) > G * total) return null
    const hs = stops.map(k => { const g = z[goal], c = G * (total - s[k]), h = clamp(mix(bed, ...inner[k]), g - c, g + c); return start < 0 ? h : clamp(h, z[start] - G * s[k], z[start] + G * s[k]) }); hs[hs.length - 1] = z[goal]
    const level = steady(stops.map(k => s[k]), hs)
    if (start >= 0 && stops.some((k, q) => !bridge.has(q) && !bridge.has(q + 1) && Math.abs(level[q] - mix(bed, ...inner[k])) > CUT)) return null
    let prev = start
    stops.forEach((k, q) => {
      const n = q === stops.length - 1 ? goal : !q && start >= 0 ? start : junction(inner[k][0], inner[k][1], level[q])
      if (q) {
        const path = inner.slice(stops[q - 1], k + 1)
        let span = 0
        if (bridge.has(q)) for (let i = 1; i < path.length; i++) if (wet(...path[i]) || wet(...path[i - 1])) span += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
        lay(prev, n, path.flat(), true, trunk, bridge.has(q) ? Math.max(20, span) : 0)
      } else if (trunk) exits.push(n)
      prev = n
    })
    return level
  }

  /** the parts of a grid of n by n cells of Q metres that lie so far out on the water that no bridge gets there */
  const open = (water: Uint8Array, n: number, Q: number) => {
    let far = water
    for (let d = Q; d < SPAN / 3; d += Q) far = far.map((w, c) => w && far[c - 1] !== 0 && far[c + 1] !== 0 && far[c - n] !== 0 && far[c + n] !== 0 ? 1 : 0)
    return far
  }

  // the rivers, piece by piece, in cells of 60 m
  const brooks = new Map<number, number[]>(), pieces: [number, number, number, number, number][] = [], brook = (px: number, py: number) => Math.floor(px / C + 1000) * 4096 + Math.floor(py / C + 1000)
  for (const p of ground?.rivers ?? []) for (let k = 0; k + 5 < p.length; k += 3) {
    const q: typeof pieces[number] = [p[k], p[k + 1], p[k + 3], p[k + 4], p[k + 2]]
    for (const c of new Set([brook(q[0], q[1]), brook(q[2], q[3]), brook(q[0], q[3]), brook(q[2], q[1])])) { const l = brooks.get(c); if (l) l.push(pieces.length); else brooks.set(c, [pieces.length]) }
    pieces.push(q)
  }
  /** what the bridges cost on the way from one place to another */
  const fords = (x0: number, y0: number, x1: number, y1: number) => {
    let sum = 0, met: Set<number> | undefined
    for (let i = Math.floor(Math.min(x0, x1) / C); i <= Math.floor(Math.max(x0, x1) / C); i++) for (let j = Math.floor(Math.min(y0, y1) / C); j <= Math.floor(Math.max(y0, y1) / C); j++) for (const k of brooks.get((i + 1000) * 4096 + j + 1000) ?? []) {
      if (met?.has(k)) continue
      const [ax, ay, bx, by, w] = pieces[k], a = (x1 - x0) * (ay - y0) - (y1 - y0) * (ax - x0) > 0, b = (x1 - x0) * (by - y0) - (y1 - y0) * (bx - x0) > 0
      if (a === b || (bx - ax) * (y0 - ay) - (by - ay) * (x0 - ax) > 0 === (bx - ax) * (y1 - ay) - (by - ay) * (x1 - ax) > 0) continue
      (met ??= new Set()).add(k); sum += ABUTMENTS + DECK * w
    }
    return sum
  }
  /** Outside the city's region a road only has to get through. Inside, its bridges tie the banks together: fewer of them, and cities stayed a tenth to a fifth smaller. */
  const beyond = (px: number, py: number) => px < 0 || py < 0 || px > size || py > size
  /** on a river or right beside it, where a road would need a dam */
  const damp = (px: number, py: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of brooks.get(brook(px + i * C, py + j * C)) ?? []) { const [ax, ay, bx, by, w] = pieces[k]; if (Math.hypot((ax + bx) / 2 - px, (ay + by) / 2 - py) < w / 2 + 25) return true }
    return false
  }

  // ---------- where the city starts, and the roads to its neighbours ----------
  const mid = size / 2
  let cx = mid, cy = mid
  if (ground) {
    let best = 1e9
    for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) {
      const px = mid + i * 40, py = mid + j * 40
      if (wet(px, py) || tidal(px, py)) continue
      let steep = 0, water = 0
      for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, d = k % 2 ? 160 : 380, [gx, gy] = rise(px + d * Math.cos(a), py + d * Math.sin(a)); steep += Math.hypot(gx, gy) / 16; water += +wet(px + d * Math.cos(a), py + d * Math.sin(a)) / 16 }
      const bad = steep * 10 + water * 1.5 + Math.hypot(i, j) * .03
      if (bad < best) { best = bad; cx = px; cy = py }
    }
  }
  let centre = junction(cx, cy, mix(bed, cx, cy))
  const roads: number[][] = [], exits: number[] = []
  {
    const Q = 40, B = ground ? BEYOND : 0, n = Math.floor((size + 2 * B) / Q) + 1, px = (c: number) => cx + (c % n - ox) * Q, py = (c: number) => cy + ((c / n | 0) - oy) * Q
    const ox = Math.round((cx + B) / Q), oy = Math.round((cy + B) / Q)
    const h = new Float32Array(n * n), water = new Uint8Array(n * n), slow = new Float32Array(n * n)
    for (let c = 0; c < n * n; c++) {
      const a = px(c), b = py(c)
      h[c] = (raw(a, b) * 2 + raw(a + 25, b) + raw(a - 25, b) + raw(a, b + 25) + raw(a, b - 25)) / 6; water[c] = +wet(a, b); slow[c] = 1 + .5 * noise(nk, a / 700, b / 700)
    }
    for (let c = 0; c < n * n; c++) { const i = c % n, j = c / n | 0; if (i && j && i < n - 1 && j < n - 1) { slow[c] += 4 * Math.hypot(h[c + 1] - h[c - 1], h[c + n] - h[c - n]) / (2 * Q); if (water[c + 1] || water[c - 1] || water[c + n] || water[c - n] || beyond(px(c), py(c)) && damp(px(c), py(c))) slow[c] += 2.5; if (tidal(px(c), py(c))) slow[c] += 2.5 } }
    // around a lake rather than through it
    const lake = open(water, n, Q)
    const cost = new Float64Array(n * n).fill(1e18), back = new Int32Array(n * n).fill(-1), heap = new Heap()
    const ways = [[1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2], [2, -1], [1, -2]].flatMap(([i, j]) => [[i, j], [-i, -j]])
    const first = oy * n + ox
    cost[first] = 0; heap.push(0, first)
    while (heap.size) {
      const [d, c] = heap.pop()
      if (d > cost[c]) continue
      const i = c % n, j = c / n | 0
      for (const [di, dj] of ways) {
        const a = i + di, b = j + dj
        if (a < 0 || b < 0 || a >= n || b >= n) continue
        const k = b * n + a, len = Math.hypot(di, dj) * Q, g = Math.abs(h[k] - h[c]) / len
        let w = d + len * (slow[k] + (g / .05) ** 2 + Math.max(0, g - INCLINE) * 150 + (water[k] || water[c] ? 9 : 0) + (lake[k] ? 300 : 0))
        if (w < cost[k] && (!beyond(px(c), py(c)) && !beyond(px(k), py(k)) || (w += fords(px(c), py(c), px(k), py(k))) < cost[k])) { cost[k] = w; back[k] = c; heap.push(w, k) }
      }
    }
    /** Through steep land beyond the region: from the edge of the region to the given edge of the world, rather longer than steeper, with hairpin bends. The search knows which way it is heading, so that a bend costs something. With `bore` it ends at the foot of a steep slope, where a tunnel leads on to the neighbour. From its far end inwards; null if there is no way. */
    const pass = (from: [number, number], goal: number, bore: boolean): [number, number][] | null => {
      const D = ways.map(([i, j]) => [i, j, Math.atan2(j, i)]).sort((a, b) => a[2] - b[2]), K = D.length, bounds = [from[1], size - from[0], size - from[1], from[0]], side = bounds.indexOf(Math.min(...bounds))
      const cost = new Float64Array(n * n * K).fill(1e18), back = new Int32Array(n * n * K).fill(-1), heap = new Heap()
      const start = (Math.round((from[1] - cy) / Q) + oy + [-1, 0, 1, 0][side]) * n + Math.round((from[0] - cx) / Q) + ox + [0, 1, 0, -1][side]
      for (let a = 0; a < K; a++) if (D[a][0] * [0, 1, 0, -1][side] + D[a][1] * [-1, 0, 1, 0][side] > 0) { cost[start * K + a] = 0; heap.push(0, start * K + a) }
      const [ox1, oy1] = [[0, -1], [1, 0], [0, 1], [-1, 0]][goal], trace = (v: number) => { const line: [number, number][] = []; for (let u = v; u >= 0; u = back[u]) line.push([px(u / K | 0), py(u / K | 0)]); line.push(from); return line }
      let mouth = -1, least = 1e18
      while (heap.size) {
        const [d, v] = heap.pop()
        if (d >= least) break
        if (d > cost[v]) continue
        const c = v / K | 0, a = v % K, i = c % n, j = c / n | 0
        if ([!j, i === n - 1, j === n - 1, !i][goal]) {
          if (bore || water[c]) continue
          return trace(v)
        }
        if (bore && c !== start) {
          // straight into the hill, more or less towards the neighbour, and not out again on the other side of a mere ridge
          const e = Math.hypot(D[a][0], D[a][1]), dx = D[a][0] / e, dy = D[a][1] / e, x0 = px(c), y0 = py(c), cover = (m: number) => raw(x0 + dx * m, y0 + dy * m) - h[c]
          if (dx * ox1 + dy * oy1 > .5 && cover(50) > 10 && cover(100) > 25 && cover(200) > 45 && [300, 450, 600, 800].every(m => cover(m) > 45)) {
            const w = d + TUNNEL * [y0 + B, size + B - x0, size + B - y0, x0 + B][goal]
            // at the edge of the world nobody knows what comes next
            if (Math.min(x0, y0, size - x0, size - y0) > 900 - B && w < least) { least = w; mouth = v }
          }
        }
        for (let t = -4; t <= 4; t++) {
          const b = (a + t + K) % K, [di, dj] = D[b], p = i + di, q = j + dj
          if (p < 0 || q < 0 || p >= n || q >= n) continue
          const k = q * n + p
          if (lake[k] || !beyond(px(k), py(k))) continue
          const len = Math.hypot(di, dj) * Q, g = Math.abs(h[k] - h[c]) / len, u = k * K + b
          // the land on the other sides belongs to the ways to other neighbours
          const ax = px(k) - mid, ay = py(k) - mid, astray = ax * ox1 + ay * oy1 < Math.abs(ax * oy1 + ay * ox1) ? 2 : 0
          let w = d + len * (slow[k] + astray + (g / .05) ** 2 + Math.max(0, g - INCLINE * .9) * 1500 + (water[k] || water[c] ? 9 : 0)) + 6 * t * t
          if (w < cost[u] && (w += fords(px(c), py(c), px(k), py(k))) < cost[u]) { cost[u] = w; back[u] = v; heap.push(w, u) }
        }
      }
      return mouth < 0 ? null : trace(mouth)
    }
    const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([sx, sy]) => {
      let end = -1, best = 1e18
      for (let t = 0; t < n; t++) {
        const c = sx ? t * n + (sx > 0 ? n - 1 : 0) : (sy > 0 ? n - 1 : 0) * n + t, w = cost[c] + (water[c] ? 4000 : 0) + Math.abs(t - (sx ? oy : ox)) * Q * .7
        if (w < best) { best = w; end = c }
      }
      // across the sea there is no road
      if (water[end]) return []
      // nor across a lake that leaves no way around
      for (let c = end; c >= 0; c = back[c]) if (lake[c]) return []
      let line: [number, number][] = []
      for (let c = end; c >= 0; c = back[c]) line.push([px(c), py(c)])
      for (let k = 0; k < 4; k++) line = line.map((p, i) => i && i < line.length - 1 ? [(line[i - 1][0] + p[0] * 2 + line[i + 1][0]) / 4, (line[i - 1][1] + p[1] * 2 + line[i + 1][1]) / 4] : p)
      return fine(line, 12)
    })
    /** the point of a road, from the edge inwards, where it had better come out of a tunnel; 0 if it can do without */
    const foot = (line: [number, number][], end: number) => {
      const N = line.length, left = new Array<number>(N).fill(0), own = line.map(p => raw(...p))
      for (let k = N - 2; k >= 0; k--) left[k] = left[k + 1] + Math.hypot(line[k][0] - line[k + 1][0], line[k][1] - line[k + 1][1])
      // how far the ground lies above the road, or below it, if it starts at point k
      const over = (k: number) => { const lv = steady(left.slice(k).map(d => left[k] - d), own.slice(k).map((g, q) => { const c = INCLINE * .97 * left[k + q]; return clamp(g, end - c, end + c) })); return lv.map((h, q) => own[k + q] - h) }
      // only if it is in the mountain, or high above the ground, when it leaves the region
      if (over(0).slice(0, 20).every(d => Math.abs(d) < DEEP)) return 0
      for (let k = 5; left[k] > 500; k += 2) if (own[k - 5] - own[k] > 5 && over(k).every(d => Math.abs(d) < DEEP / 2)) return k
      return 0
    }
    for (const [goalSide, line] of sides.entries()) if (line.length) {
      // from the edge of the world towards the middle, until it meets the city or a road that is there already
      const inside = (p: [number, number]) => p[0] >= 0 && p[1] >= 0 && p[0] <= size && p[1] <= size
      let i = line.findIndex((p, k) => inside(p) && line.slice(k).every(inside))
      if (i < 0) i = 0
      const outer = line.slice(0, i + 1), inner: [number, number][] = []
      let goal = centre
      for (; i < line.length; i++) {
        const [a, b] = line[i], near = [...around(a, b, cells)].map(s => ({ s, ...nearest(s, a, b) })).filter(q => q.d < 14 && !streets[q.s].span).sort((p, q) => p.d - q.d)[0]
        if (near && inner.length > 8) {
          const o = streets[near.s], q = [o.a, o.b].find(k => Math.hypot(x[k] - near.x, y[k] - near.y) < 30)
          goal = q ?? split(near.s, near.k, near.x, near.y)
          break
        }
        inner.push([a, b])
      }
      while (inner.length > 2 && Math.hypot(inner[inner.length - 1][0] - x[goal], inner[inner.length - 1][1] - y[goal]) < 20) inner.pop()
      inner.push([x[goal], y[goal]])
      // where the last stretch would lie deep in a mountain, the road goes into a tunnel at its foot
      const bored = foot(inner, z[goal])
      if (bored) inner.splice(0, bored)
      const level = road(inner, -1, goal, true)
      if (bored) { roads.push([inner[0][0], inner[0][1], level![0], inner[1][0], inner[1][1], level![0]]); continue }
      // on beyond the region, at the same easy incline
      if (outer.length > 1) {
        const graded = (far: [number, number][], e = level![0]) => {
          const d = [0]
          for (let k = 1; k < far.length; k++) d.push(d[k - 1] + Math.hypot(far[k][0] - far[k - 1][0], far[k][1] - far[k - 1][1]))
          const end = d[d.length - 1], ground = far.map(p => raw(...p)), lv = steady(d, ground.map((g, k) => clamp(g, e - INCLINE * (end - d[k]), e + INCLINE * (end - d[k]))))
          // metres dug and heaped up along the way, where that is more than a few
          let dug = 0
          for (let k = 1; k < far.length; k++) dug += (d[k] - d[k - 1]) * Math.max(0, Math.abs(lv[k] - ground[k]) - CUT)
          return { line: far.flatMap((p, k) => [p[0], p[1], lv[k]]), dug }
        }
        let best = graded(outer)
        // a way through the valleys that leaves on another side than the neighbour lies would mislead: rather a tunnel straight to them
        const [ex, ey] = outer[outer.length - 1], exit = [ey, size - ex, size - ey, ex], astray = exit[goalSide] > 60 && best.dug <= 500
        for (const [bore, most] of [[false, 500], [true, astray ? -1 : 2500]] as const) if (best.dug > most) {
          let turn = pass(outer[outer.length - 1], goalSide, bore)
          if (turn) {
            for (let k = 0; k < 2; k++) turn = turn.map((p, i) => i && i < turn!.length - 1 ? [(turn![i - 1][0] + p[0] * 2 + turn![i + 1][0]) / 4, (turn![i - 1][1] + p[1] * 2 + turn![i + 1][1]) / 4] : p)
            const other = graded(fine(turn, 12))
            if (other.dug < best.dug || bore && other.dug < 100) best = other
          }
        }
        // together with an earlier road as long as they go the same way
        const [nx, ny] = outer[outer.length - 1]
        for (const o of roads) if (o.length > 6 && Math.hypot(o[o.length - 3] - nx, o[o.length - 2] - ny) < 30) {
          const L = best.line, N = L.length / 3, M = o.length / 3
          let k = 0, at = -1
          for (; k < N && at < 0; k++) { let d = BESIDE; for (let q = 0; q < M; q++) { const w = Math.hypot(o[q * 3] - L[k * 3], o[q * 3 + 1] - L[k * 3 + 1]); if (w < d) { d = w; at = q } } }
          // they part at an acute angle
          if (at < 0 || k < 10) continue
          at = Math.min(M - 1, at + 8)
          const free: [number, number][] = Array.from({ length: k }, (_, q) => [L[q * 3], L[q * 3 + 1]])
          free.push([o[at * 3], o[at * 3 + 1]])
          best = graded(fine(free, 12), o[at * 3 + 2])
          break
        }
        roads.push(best.line)
      }
    }
  }

  // ---------- main streets around the centre, from one of those roads to the next ----------
  for (const R of RINGS) {
    const Q = 30, half = Math.ceil(R * 1.5 / Q), n = half * 2 + 1, px = (c: number) => cx + (c % n - half) * Q, py = (c: number) => cy + ((c / n | 0) - half) * Q
    // where it meets the roads out of town: the junction nearest to that distance
    const reach = new Map<number, number>()
    for (const first of exits) {
      let c = first, best = -1, off = R * .25
      const seen = new Set<number>()
      while (c !== centre && !seen.has(c)) {
        seen.add(c)
        const d = Math.abs(Math.hypot(x[c] - cx, y[c] - cy) - R)
        if (d < off && at[c].length < 4 && !at[c].some(s => streets[s].span)) { off = d; best = c }
        const next = at[c].map(s => streets[s]).find(s => s.a === c)
        if (!next) break
        c = next.b
      }
      if (best >= 0) reach.set(best, Math.atan2(y[best] - cy, x[best] - cx))
    }
    const stops = [...reach].sort((a, b) => a[1] - b[1])
    if (stops.length < 2) continue
    const h = new Float32Array(n * n), slow = new Float32Array(n * n), water = new Uint8Array(n * n)
    for (let c = 0; c < n * n; c++) {
      const a = px(c), b = py(c), d = Math.hypot(a - cx, b - cy) / R - 1
      h[c] = mix(bed, a, b); water[c] = +wet(a, b)
      const [gx, gy] = rise(a, b)
      slow[c] = a < 60 || b < 60 || a > size - 60 || b > size - 60 || tidal(a, b) ? 1e6 : 1 + 25 * d * d + 6 * Math.hypot(gx, gy) + (water[c] ? 9 : 0)
      for (const s of around(a, b, cells)) if (nearest(s, a, b).d < 90) { slow[c] += 6; break }
    }
    open(water, n, Q).forEach((far, c) => { if (far) slow[c] = 1e6 })
    const ways = [[1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2], [2, -1], [1, -2]].flatMap(([i, j]) => [[i, j], [-i, -j]]), spot = (k: number) => clamp(Math.round((y[k] - cy) / Q) + half, 0, n - 1) * n + clamp(Math.round((x[k] - cx) / Q) + half, 0, n - 1)
    stops.forEach(([from, a0], q) => {
      const [to, a1] = stops[(q + 1) % stops.length], turnBy = (a1 - a0 + 2 * Math.PI) % (2 * Math.PI)
      // where the sea or a mountain leaves no way around, the ring stays open
      if (turnBy < .5 || turnBy > 4 || at[from].length > 3 || at[to].length > 3) return
      const cost = new Float64Array(n * n).fill(1e18), back = new Int32Array(n * n).fill(-1), heap = new Heap(), first = spot(from), last = spot(to)
      cost[first] = 0; heap.push(0, first)
      while (heap.size) {
        const [d, c] = heap.pop()
        if (c === last) break
        if (d > cost[c]) continue
        for (const [di, dj] of ways) {
          const i = c % n + di, j = (c / n | 0) + dj
          if (i < 0 || j < 0 || i >= n || j >= n) continue
          const k = j * n + i
          // only through the sector between the two roads
          if (k !== last) { const u = (Math.atan2(py(k) - cy, px(k) - cx) - a0 + 2 * Math.PI) % (2 * Math.PI); if (u > turnBy + .15 && u < 2 * Math.PI - .15) continue }
          const len = Math.hypot(di, dj) * Q, g = Math.abs(h[k] - h[c]) / len, w = d + len * (slow[k] + (g / .05) ** 2 + Math.max(0, g - INCLINE) * 150)
          if (w < cost[k]) { cost[k] = w; back[k] = c; heap.push(w, k) }
        }
      }
      if (cost[last] > 1e6) return
      let line: [number, number][] = []
      for (let c = last; c >= 0; c = back[c]) line.unshift([px(c), py(c)])
      line[0] = [x[from], y[from]]; line[line.length - 1] = [x[to], y[to]]
      for (let k = 0; k < 6; k++) line = line.map((p, i) => i && i < line.length - 1 ? [(line[i - 1][0] + p[0] * 2 + line[i + 1][0]) / 4, (line[i - 1][1] + p[1] * 2 + line[i + 1][1]) / 4] : p)
      line = fine(line, 12)
      if (line.length > 2 && Math.hypot(line[line.length - 2][0] - x[to], line[line.length - 2][1] - y[to]) < 6) line.splice(line.length - 2, 1)
      // it may touch other streets at its two ends only, and cross no water wider than a bridge
      let over = 0
      for (let k = 1; k < line.length; k++) {
        const a = line[k - 1], b = line[k]
        over = wet(...b) ? over + 12 : 0
        if (over > SPAN || tidal(...b)) return
        if (k > 1 && k < line.length - 1) for (const s of around(...b, cells)) if (meets(...a, ...b, streets[s].path)) return
      }
      road(line, from, to, false)
    })
  }

  // ---------- which way streets run ----------
  const cos4 = new Float32Array(F * F), sin4 = new Float32Array(F * F)
  const lines = streets.flatMap(s => { const out: number[][] = []; for (let k = 0; k + 3 < s.path.length; k += 4) out.push([s.path[k], s.path[k + 1], Math.atan2(s.path[k + 3] - s.path[k + 1], s.path[k + 2] - s.path[k])]); return out })
  for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
    const px = i * G, py = j * G
    let c = 0, s = 0, d = 1e9, a = 0
    for (const l of lines) { const e = Math.abs(l[0] - px) + Math.abs(l[1] - py); if (e < d) { d = e; a = l[2] } }
    const put = (angle: number, w: number) => { c += w * Math.cos(4 * angle); s += w * Math.sin(4 * angle) }
    put(a, Math.exp(-d / 320)); put(noise(nk + 1, px / 1500, py / 1500) * 2.4, .16)
    const [gx, gy] = rise(px, py), g = Math.hypot(gx, gy)
    if (g > .01) put(Math.atan2(gx, -gy), 2.5 * smoothstep(.025, .09, g))
    cos4[j * F + i] = c; sin4[j * F + i] = s
  }
  const c4 = blur(cos4), s4 = blur(sin4)
  /** the direction a street takes here, the nearest possible to the one it comes from; null where every way is too steep */
  const turn = (px: number, py: number, h: number): number => {
    const a = Math.atan2(mix(s4, px, py), mix(c4, px, py)) / 4, [gx, gy] = rise(px, py), g = Math.hypot(gx, gy), limit = INCLINE * .85
    let best = h, off = 9
    const contour = Math.atan2(gx, -gy), slant = g > limit ? Math.asin(limit / g) : 0
    for (let k = 0; k < 4; k++) {
      let q = a + k * Math.PI / 2
      // too steep: as near to it as the incline allows
      if (g > limit) { const u = bend(q, contour), v = Math.abs(u) > Math.PI / 2 ? contour + Math.PI : contour, w = bend(q, v); if (Math.abs(w) > slant) q = v + Math.sign(w) * slant }
      const d = Math.abs(bend(q, h))
      if (d < off) { off = d; best = q }
    }
    return best
  }

  // ---------- growing ----------
  /** tries to lay a street from a junction; returns the junction it reaches, or -1 */
  const grow = (from: number, heading: number, major: boolean): number => {
    if (at[from].length >= 4) return -1
    const D = 11.5, reach = STEP * (.86 + .3 * r.next())
    let h = turn(x[from], y[from], heading), px = x[from], py = y[from], len = 0, end = -1, span = 0
    const apart = (n: number, angle: number, skip = -1) => at[n].every(s => s === skip || Math.abs(bend(leaves(streets[s], n), angle)) > .85)
    if (Math.abs(bend(h, heading)) > .9 || !apart(from, h)) return -1
    const path = [px, py], own = new Set(at[from])
    let hit: Hit | null = null
    while (len < reach) {
      const want = turn(px + D / 2 * Math.cos(h), py + D / 2 * Math.sin(h), h)
      h += clamp(bend(want, h), -.17, .17)
      const qx = px + D * Math.cos(h), qy = py + D * Math.sin(h)
      if (qx < 0 || qy < 0 || qx > size || qy > size) break
      if (tidal(qx, qy)) break
      if (wet(qx, qy)) {
        if (!major || len > 50) break
        // a bridge, straight across
        if (len > 0) { if (len < 25) return -1; break }
        let d = D
        while (d < SPAN && wet(px + d * Math.cos(h), py + d * Math.sin(h))) d += 6
        if (d >= SPAN || [20, 45, 70].some(k => wet(px + (d + k) * Math.cos(h), py + (d + k) * Math.sin(h)))) return -1
        span = Math.max(20, d - 6); d += 8
        for (let k = 15; k < d; k += 15) path.push(px + k * Math.cos(h), py + k * Math.sin(h))
        px += d * Math.cos(h); py += d * Math.sin(h); path.push(px, py); len = d
        if (tidal(px, py)) return -1
        break
      }
      for (const s of around(qx, qy, cells)) if (!own.has(s) || len > 45) {
        const c = meets(px, py, qx, qy, streets[s].path)
        if (c) { hit = { s, ...c }; break }
      }
      if (hit) { path.push(hit.x, hit.y); len += Math.hypot(hit.x - px, hit.y - py); px = hit.x; py = hit.y; break }
      px = qx; py = qy; len += D; path.push(px, py)
    }
    if (len < 24) return -1
    if (px < 0 || py < 0 || px > size || py > size) return -1
    // join what is close by rather than stop just short of it
    let close = 42
    for (const n of around(px, py, junctions)) if (n !== from) { const d = Math.hypot(x[n] - px, y[n] - py); if (d < close) { close = d; end = n } }
    if (end < 0) {
      if (!hit) for (const s of around(px, py, cells)) if (!own.has(s) && !streets[s].span) { const q = nearest(s, px, py); if (q.d < 38 && (!hit || q.d < Math.hypot(hit.x - px, hit.y - py))) hit = { s, k: q.k, x: q.x, y: q.y } }
      if (hit && streets[hit.s].span) return -1
    }
    const gx = end >= 0 ? x[end] : hit ? hit.x : px, gy = end >= 0 ? y[end] : hit ? hit.y : py
    if (end >= 0 && at[end].length >= 4) return -1
    // drawn over to its end without a kink
    const M = path.length / 2 - 1, sx = gx - path[M * 2], sy = gy - path[M * 2 + 1]
    for (let k = 1; k <= M; k++) { const t = (k / M) ** 1.5; path[k * 2] += sx * t; path[k * 2 + 1] += sy * t }
    const L = length(path), joins = end >= 0 || !!hit
    if (L < (joins ? 26 : 42)) return -1
    const inward = Math.atan2(path[M * 2 - 1] - gy, path[M * 2 - 2] - gx), out0 = Math.atan2(path[3] - path[1], path[2] - path[0])
    if (!apart(from, out0) || end >= 0 && (!apart(end, inward) || at[end].some(s => streets[s].a === from || streets[s].b === from))) return -1
    if (hit && end < 0) { const p = streets[hit.s].path, a = Math.atan2(p[hit.k * 2 + 3] - p[hit.k * 2 + 1], p[hit.k * 2 + 2] - p[hit.k * 2]); if (Math.abs(bend(a, inward)) < .85 || Math.abs(bend(a + Math.PI, inward)) < .85) return -1 }
    return build(from, path, end, hit, major, span, h)
  }
  /** lays a street along a path that leads to junction `end`, to the point `hit` of another street, or to a new junction, if the land and the streets nearby allow it */
  const build = (from: number, path: number[], end: number, hit: Hit | null, major: boolean, span: number, h: number, gap = 52): number => {
    const M = path.length / 2 - 1, gx = path[M * 2], gy = path[M * 2 + 1], L = length(path), own = new Set(at[from])
    // the incline: steady from end to end, within the limit, and never far from the ground
    const za = z[from], reachable = INCLINE * L * .98
    let zb: number
    if (end >= 0) zb = z[end]
    else if (hit) { const o = streets[hit.s], t = length([...o.path.slice(0, hit.k * 2 + 2), hit.x, hit.y]) / o.len; zb = z[o.a] + (z[o.b] - z[o.a]) * t }
    else { const g = mix(bed, gx, gy); zb = clamp(g, za - reachable, za + reachable); if (Math.abs(zb - g) > CUT * .7) return -1 }
    if (Math.abs(zb - za) > reachable) return -1
    if (!span) {
      let d = 0
      for (let k = 1; k < M; k++) {
        d += Math.hypot(path[k * 2] - path[k * 2 - 2], path[k * 2 + 1] - path[k * 2 - 1])
        if (Math.abs(za + (zb - za) * d / L - raw(path[k * 2], path[k * 2 + 1])) > CUT || wet(path[k * 2], path[k * 2 + 1]) || tidal(path[k * 2], path[k * 2 + 1])) return -1
      }
    }
    if (sites.length) for (let k = 1; k <= M; k++) if (onSite(path[k * 2], path[k * 2 + 1]) || onSite((path[k * 2] + path[k * 2 - 2]) / 2, (path[k * 2 + 1] + path[k * 2 - 1]) / 2)) return -1
    // main streets keep their distance
    if (major) for (const s of around(gx, gy, cells, 4)) if (streets[s].major && !own.has(s) && !(end >= 0 && at[end].includes(s)) && hit?.s !== s) { const q = nearest(s, gx, gy); if (q.d < 150 && Math.abs(Math.sin(bend(Math.atan2(streets[s].path[3] - streets[s].path[1], streets[s].path[2] - streets[s].path[0]), h))) < .5) return -1 }
    // not side by side with another street, and across none
    const others = new Set(end >= 0 ? at[end] : hit ? [hit.s] : [])
    for (let k = 1; k <= M; k++) for (const s of around(path[k * 2], path[k * 2 + 1], cells)) {
      const mine = own.has(s), theirs = others.has(s)
      if (!mine && !theirs) { if (k < M && nearest(s, path[k * 2], path[k * 2 + 1]).d < gap && !(near(streets[s], from) && k < 4) || meets(path[k * 2 - 2], path[k * 2 - 1], path[k * 2], path[k * 2 + 1], streets[s].path)) return -1 }
      else if ((mine && k > 1 || theirs && k < M) && !(mine && theirs) && meets(path[k * 2 - 2], path[k * 2 - 1], path[k * 2], path[k * 2 + 1], streets[s].path)) return -1
    }
    const to = end >= 0 ? end : hit ? split(hit.s, hit.k, hit.x, hit.y) : junction(gx, gy, zb)
    lay(from, to, path, major, false, span)
    return end >= 0 || hit ? -2 - to : to
  }
  const near = (s: Street, n: number) => at[n].some(q => streets[q] === s)

  // ---------- the skeleton ----------
  /** Makes main streets meet, so that the land between them falls into blocks: whole, dry, and small enough to be filled one after the other. */
  const knit = () => {
    const Q = 20, n = Math.ceil(size / Q), mid = (c: number): [number, number] => [(c % n + .5) * Q, ((c / n | 0) + .5) * Q], at20 = (px: number, py: number) => clamp(py / Q | 0, 0, n - 1) * n + clamp(px / Q | 0, 0, n - 1)
    const water = new Uint8Array(n * n), h = new Float32Array(n * n), done = new Set<number>(), gone = new Set<number>()
    for (let c = 0; c < n * n; c++) { const [px, py] = mid(c); water[c] = +(wet(px, py) || tidal(px, py)); h[c] = mix(bed, px, py) }
    const mains = (k: number) => at[k].filter(s => streets[s].major), loose = (k: number) => mains(k).length === 1 && !exits.includes(k)
    const drop = (s: number) => {
      const o = streets[s]; o.major = false; gone.add(s)
      for (const k of [o.a, o.b]) at[k] = at[k].filter(q => q !== s)
      for (let c = 0; c < cells.length; c++) if (cells[c].includes(s)) cells[c] = cells[c].filter(q => q !== s)
    }
    /** the main streets as they run from one crossing to the next */
    const chains = () => {
      const seen = new Set<number>(), out: { line: number[]; ends: number[]; len: number; fixed: boolean }[] = []
      for (let s = 0; s < streets.length; s++) if (streets[s].major && !seen.has(s)) {
        const line = [s], ends: number[] = []; seen.add(s)
        for (const end of [streets[s].a, streets[s].b]) {
          let k = end, last = s
          while (mains(k).length === 2 && !exits.includes(k)) { const q = mains(k).find(q => q !== last)!; if (seen.has(q)) break; seen.add(q); line.push(q); last = q; k = streets[q].a === k ? streets[q].b : streets[q].a }
          ends.push(k)
        }
        out.push({ line, ends, len: line.reduce((sum, q) => sum + streets[q].len, 0), fixed: line.some(q => streets[q].trunk || streets[q].span > 0) })
      }
      return out
    }
    /** a main street between two junctions, only through the given block; false if the land does not allow it */
    const join = (from: number, to: number, block: Int32Array, id: number) => {
      const cost = new Map<number, number>(), back = new Map<number, number>(), heap = new Heap(), first = at20(x[from], y[from]), last = at20(x[to], y[to])
      const close = (c: number) => { const [px, py] = mid(c); return Math.min(Math.hypot(px - x[from], py - y[from]), Math.hypot(px - x[to], py - y[to])) < 45 }
      cost.set(first, 0); heap.push(0, first)
      while (heap.size) {
        const [d, c] = heap.pop()
        if (c === last) break
        if (d > cost.get(c)!) continue
        for (const [di, dj] of WAYS) {
          const i = c % n + di, j = (c / n | 0) + dj, k = j * n + i
          if (i < 1 || j < 1 || i >= n - 1 || j >= n - 1 || block[k] !== id && (water[k] || !close(k))) continue
          const len = Math.hypot(di, dj) * Q, g = Math.abs(h[k] - h[c]) / len
          // rather through the middle of the block than along its edge
          let rim = 0
          for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (block[clamp(j + b, 0, n - 1) * n + clamp(i + a, 0, n - 1)] !== id) rim += .4
          const w = d + len * (1 + rim + (g / .05) ** 2 + Math.max(0, g - INCLINE) * 150)
          if (w < (cost.get(k) ?? 1e18)) { cost.set(k, w); back.set(k, c); heap.push(w, k) }
        }
      }
      if (!cost.has(last)) return false
      let line: [number, number][] = []
      for (let c: number | undefined = last; c !== undefined; c = back.get(c)) line.unshift(mid(c))
      line[0] = [x[from], y[from]]; line[line.length - 1] = [x[to], y[to]]
      for (let k = 0; k < 8; k++) line = line.map((p, i) => i && i < line.length - 1 ? [(line[i - 1][0] + p[0] * 2 + line[i + 1][0]) / 4, (line[i - 1][1] + p[1] * 2 + line[i + 1][1]) / 4] : p)
      line = fine(line, 12)
      if (line.length > 2 && Math.hypot(line[line.length - 2][0] - x[to], line[line.length - 2][1] - y[to]) < 6) line.splice(line.length - 2, 1)
      if (line.length < 6 || Math.hypot(x[from] - x[to], y[from] - y[to]) * 1.6 < length(line.flat())) return false
      // it leaves and arrives at an angle, and touches nothing on the way
      const L = line.length - 1, out = Math.atan2(line[2][1] - line[0][1], line[2][0] - line[0][0]), inward = Math.atan2(line[L - 2][1] - line[L][1], line[L - 2][0] - line[L][0])
      if (at[from].some(s => Math.abs(bend(leaves(streets[s], from), out)) < .8) || at[to].some(s => Math.abs(bend(leaves(streets[s], to), inward)) < .8)) return false
      for (let k = 1; k <= L; k++) { const [px, py] = line[k]; if (wet(px, py)) return false; for (const s of around(px, py, cells)) if (k > 1 && k < L && (meets(...line[k - 1], px, py, streets[s].path) || !at[from].includes(s) && !at[to].includes(s) && nearest(s, px, py).d < 45)) return false }
      return !!road(line, from, to, false)
    }
    /** the blocks as they are now */
    const parts = () => {
      const block = new Int32Array(n * n).fill(-1), lists: number[][] = []
      for (const s of streets) if (s.major) for (let k = 0; k + 3 < s.path.length; k += 2) for (let t = 0; t < 1; t += .5) block[at20(s.path[k] + (s.path[k + 2] - s.path[k]) * t, s.path[k + 1] + (s.path[k + 3] - s.path[k + 1]) * t)] = -2
      for (let c = 0; c < n * n; c++) if (block[c] === -1 && !water[c]) {
        const list = [c]; block[c] = lists.length
        for (const q of list) { const i = q % n; for (const k of [i ? q - 1 : -1, i < n - 1 ? q + 1 : -1, q - n, q + n]) if (k >= 0 && k < n * n && block[k] === -1 && !water[k]) { block[k] = lists.length; list.push(k) } }
        lists.push(list)
      }
      return { block, lists }
    }
    const fill = () => { for (let round = 0; round < 400; round++) {
      const { block, lists } = parts()
      // around each: the junctions where another main street could begin
      const rim: Set<number>[] = lists.map(() => new Set())
      for (let k = 0; k < x.length; k++) if (mains(k).length && at[k].length < 4 && !at[k].some(s => streets[s].span)) { const c = at20(x[k], y[k]); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const b = block[c + j * n + i]; if (b >= 0) rim[b].add(k) } }
      const next = lists.map((list, id) => ({ list, id })).filter(({ list, id }) => !done.has(list[0]) && (list.length * Q * Q > BLOCKS[0] || list.length * Q * Q > BLOCKS[1] && [...rim[id]].some(loose))).sort((a, b) => b.list.length - a.list.length)[0]
      if (!next) break
      const { list, id } = next, big = list.length * Q * Q > BLOCKS[0], some = list.filter((_, k) => k % Math.ceil(list.length / 400) === 0).map(mid), ends = [...rim[id]], pairs: { a: number; b: number; score: number }[] = []
      for (const a of ends) for (const b of ends) if (a < b && (big || loose(a) || loose(b))) {
        const dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy)
        if (d < 200 || d > 1500) continue
        let within = 0
        for (let k = 1; k < 10; k++) within += +(block[at20(x[a] + dx * k / 10, y[a] + dy * k / 10)] === id)
        if (within < 7) continue
        const left = some.filter(([px, py]) => (px - x[a]) * dy - (py - y[a]) * dx > 0).length / some.length, even = Math.min(left, 1 - left)
        if (even > .15) pairs.push({ a, b, score: even / (d + 300) * (loose(a) ? 1.5 : 1) * (loose(b) ? 1.5 : 1) })
      }
      pairs.sort((p, q) => q.score - p.score)
      if (!pairs.slice(0, 25).some(({ a, b }) => join(a, b, block, id))) done.add(list[0])
    }
    // what still ends nowhere is no main street
    for (let again = true; again;) { again = false; for (let k = 0; k < x.length; k++) if (loose(k) && k !== centre) { const s = streets[mains(k)[0]]; if (!s.span && !s.trunk) { drop(streets.indexOf(s)); again = true } } } }
    // slivers join a neighbour: the main street between them goes
    const kept = new Set<number>()
    const merge = () => { for (let round = 0; round < 400; round++) {
      const { block, lists } = parts(), rim = lists.map(() => 0), walls = chains().map(w => {
        // what lies to its left and right, by majority
        const sides = [new Map<number, number>(), new Map<number, number>()]
        for (const q of w.line) { const p = streets[q].path; for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], d = Math.hypot(dx, dy) || 1; for (const side of [0, 1]) { const o = side ? 32 : -32, c = at20(p[k] - dy / d * o, p[k + 1] + dx / d * o), id = block[c]; if (id >= 0) sides[side].set(id, (sides[side].get(id) ?? 0) + d) } } }
        const [a, b] = sides.map(m => [...m].sort((p, q) => q[1] - p[1])[0]?.[0] ?? -1)
        if (a >= 0) rim[a] += w.len
        if (b >= 0 && b !== a) rim[b] += w.len
        return { ...w, a, b }
      })
      const area = lists.map(l => l.length * Q * Q), compact = (a: number, p: number) => 4 * Math.PI * a / Math.max(1, p * p)
      const bad = area.map((_, id) => id).filter(id => area[id] > 0 && rim[id] && !kept.has(lists[id][0]) && (area[id] < SLIVER[0] || compact(area[id], rim[id]) < SLIVER[1])).sort((a, b) => area[a] - area[b])
      if (!bad.length) break
      const id = bad[0], best = walls.filter(w => !w.fixed && w.a >= 0 && w.b >= 0 && w.a !== w.b && (w.a === id || w.b === id) && area[w.a] + area[w.b] <= SLIVER[2])
        .map(w => ({ w, good: compact(area[w.a] + area[w.b], rim[w.a] + rim[w.b] - 2 * w.len) })).sort((p, q) => q.good - p.good)[0]
      if (best && (area[id] < SLIVER[0] || best.good > compact(area[id], rim[id]))) best.w.line.forEach(drop)
      else kept.add(lists[id][0])
    } }
    // a main street that zigzags from one crossing to the next takes a better way, if there is one
    const ease = () => {
      for (const { line, ends: [a, b], len, fixed } of chains().sort((p, q) => q.len - p.len)) {
        if (fixed || a === b || len < 1.12 * Math.hypot(x[a] - x[b], y[a] - y[b]) && !line.some(s => [streets[s].a, streets[s].b].some(k => { const [p, q] = mains(k); return mains(k).length === 2 && Math.abs(bend(leaves(streets[p], k), leaves(streets[q], k))) < 2.3 }))) continue
        const old = line.map(s => streets[s]), p = old[old.length >> 1].path, m = (p.length >> 2) * 2
        line.forEach(drop)
        const { block } = parts(), id = block[at20(p[m], p[m + 1])]
        if (id < 0 || !join(a, b, block, id)) for (const o of old) lay(o.a, o.b, o.path, true)
      }
    }
    fill(); merge(); ease(); done.clear(); fill(); kept.clear(); merge(); ease()
    // main streets nobody can reach go
    const reach = new Set([centre, ...exits])
    for (const k of reach) for (const s of at[k]) { reach.add(streets[s].a); reach.add(streets[s].b) }
    streets.forEach((o, s) => { if (!gone.has(s) && !reach.has(o.a)) drop(s) })
    // only what is left counts: streets and junctions get new numbers
    const left = streets.filter((_, s) => !gone.has(s)), was = at.map((list, k) => list.length || k === centre ? k : -1).filter(k => k >= 0), now = new Map(was.map((k, i) => [k, i]))
    for (const list of [x, y, z]) { const v = was.map(k => list[k]); list.length = 0; list.push(...v) }
    for (const list of [...cells, ...junctions, at, streets] as unknown[][]) list.length = 0
    was.forEach((_, i) => { at.push([]); junctions[cell(x[i], y[i])].push(i) })
    for (const o of left) lay(now.get(o.a)!, now.get(o.b)!, o.path, o.major, o.trunk, o.span)
    exits.forEach((k, i) => { exits[i] = now.get(k)! }); centre = now.get(centre)!
  }

  // ---------- large sites ----------
  const sites: Place[] = []
  /** on a site, or so near to one that a side street would not fit in between */
  const onSite = (px: number, py: number) => sites.some(s => Math.abs(px - s.x) < 300 && Math.abs(py - s.y) < 300 && inside(s.q, px, py, HALF[0] + VERGE))
  /** Chooses them along the main streets while there is nothing else yet: from one junction to another, so that side streets lead past both ends. */
  const reserve = () => {
    const mains = streets.map((_, s) => s).filter(s => streets[s].major && !streets[s].span)
    for (const { blocks, deep, apart, out, steep } of SITES) {
      const found: (Place & { score: number })[] = []
      for (const s of mains) for (const way of [0, 1]) {
        // on along the main street, from junction to junction
        const o = streets[s]
        let n = way ? o.a : o.b, last = s
        const line = way ? turned(o.path) : o.path.slice()
        for (let k = 1; k < blocks && line; k++) {
          const back = leaves(streets[last], n), next = at[n].filter(q => q !== last && streets[q].major && !streets[q].span && Math.abs(bend(leaves(streets[q], n), back)) > 2.6)[0]
          if (next === undefined) { line.length = 0; break }
          const p = streets[next]
          line.push(...(p.a === n ? p.path : turned(p.path)).slice(2)); n = p.a === n ? p.b : p.a; last = next
        }
        const L = line.length
        if (!L) continue
        const wide = Math.hypot(line[L - 2] - line[0], line[L - 1] - line[1]), ux = (line[L - 2] - line[0]) / wide, uy = (line[L - 1] - line[1]) / wide, gap = HALF[0] + VERGE + 2
        // both ways along the street, so this is one side of it at a time
        const vx = -uy, vy = ux, off = line.filter((_, k) => k % 2 === 0).map((px, k) => (px - line[0]) * vx + (line[k * 2 + 1] - line[1]) * vy), edge = Math.max(...off) + HALF[1] + VERGE
        if (wide < 70 || edge - Math.min(...off) > HALF[1] + VERGE + RECESS) continue
        const put = (a: number, b: number) => [line[0] + ux * a + vx * b, line[1] + uy * a + vy * b], q = [...put(gap, edge), ...put(wide - gap, edge), ...put(wide - gap, edge + deep), ...put(gap, edge + deep)], [mx, my] = put(wide / 2, edge + deep / 2), d = Math.hypot(mx - cx, my - cy)
        if (d < out || Math.min(...q) < 10 || Math.max(...q) > size - 10) continue
        const lot = (px: number, py: number) => (py / tile | 0) * 1000 + (px / tile | 0), front = put(wide / 2, off[off.length >> 1])
        if ([0, 2, 4, 6].some(k => lot(q[k], q[k + 1]) !== lot(front[0], front[1]))) continue
        if (streets.some(t => Math.abs(t.path[0] - mx) < 700 && Math.abs(t.path[1] - my) < 700 && t.path.some((px, k) => k % 2 === 0 && inside(q, px, t.path[k + 1], HALF[+t.major] + VERGE - .5)))) continue
        let slope = 0, count = 0, dry = true
        if (ground) for (let a = gap; a <= wide - gap && dry; a += 15) for (let b = edge; b <= edge + deep; b += 15) { const [px, py] = put(a, b), g = ground.slope(px, py); slope += g; count++; if (ground.shore(px, py) < SHORE || ground.tidal(px, py) || g > .3) { dry = false; break } }
        slope /= count || 1
        if (dry && slope < steep) found.push({ q, x: mx, y: my, area: (wide - 2 * gap) * deep, front: [front[0], front[1]], slope, score: d + slope * 6000 + 500 * noise(nk + 2, mx / 300, my / 300) })
      }
      for (const { score: _, ...f } of found.sort((a, b) => a.score - b.score)) if (sites.every(s => Math.hypot(s.x - f.x, s.y - f.y) > Math.max(320, apart * Math.min(1, f.area / s.area + .35)) )) sites.push(f)
    }
  }

  const heap = new Heap(), jobs: { n: number; h: number; run: number }[] = [], far = (n: number) => Math.hypot(x[n] - cx, y[n] - cy)
  const queue = (n: number, h: number, run = 0) => { jobs.push({ n, h, run }); heap.push(far(n) + r.next() * 180, jobs.length - 1) }
  // main streets first
  { const seen = new Map<number, number>([[centre, 0]]), todo = [centre]; for (const n of todo) for (const s of at[n]) { const m = streets[s].a === n ? streets[s].b : streets[s].a; if (!seen.has(m)) { seen.set(m, seen.get(n)! + 1); todo.push(m) } }
    for (const [n, k] of seen) if (k && k % MAIN_EVERY === 0) { const h = leaves(streets[at[n][0]], n); queue(n, h + Math.PI / 2); queue(n, h - Math.PI / 2) } }
  while (heap.size) {
    const { n, h, run } = jobs[heap.pop()[1]], m = grow(n, h, true)
    if (m < 0) continue
    const s = streets[at[m][at[m].length - 1]], on = leaves(s, m) + Math.PI
    queue(m, on, run + 1)
    if ((run + 1) % MAIN_EVERY === 0) { queue(m, on + Math.PI / 2); queue(m, on - Math.PI / 2) }
  }
  knit()
  if (tile) reserve()
  // then side streets, from every junction to every side that is still free; the second time without leaving any out
  for (const chance of [.62, 1]) {
    jobs.length = 0
    for (let n = 0; n < x.length; n++) { const h = at[n].length ? leaves(streets[at[n][0]], n) : 0; for (const d of [1, 2, 3]) if (r.next() < chance || d === 2) queue(n, h + d * Math.PI / 2) }
    while (heap.size) {
      const { n, h } = jobs[heap.pop()[1]], got = grow(n, h, false), m = got < -1 ? -2 - got : got
      if (m < 0) continue
      const s = streets[at[m][at[m].length - 1]], on = got < -1 ? leaves(streets[at[m][0]], m) : leaves(s, m) + Math.PI
      queue(m, on)
      for (const d of [-1, 1]) if (r.next() < chance) queue(m, on + d * Math.PI / 2)
    }
  }

  // Dead ends go on to a street nearby where the land allows it. What is left are streets that end at a slope, at water or at the edge.
  for (let round = 0; round < 2; round++) for (let n = 0; n < x.length; n++) if (at[n].length === 1 && !exits.includes(n)) {
    const back = leaves(streets[at[n][0]], n), on = back + Math.PI, ways: { d: number; end: number; hit: Hit | null; gx: number; gy: number }[] = []
    const add = (gx: number, gy: number, end: number, hit: Hit | null) => { const d = Math.hypot(gx - x[n], gy - y[n]), off = Math.abs(bend(Math.atan2(gy - y[n], gx - x[n]), on)); if (d > 26 && d < LINK && off < 2) ways.push({ d: d * (1 + .3 * off), end, hit, gx, gy }) }
    for (const k of around(x[n], y[n], junctions, 4)) if (k !== n && at[k].length < 4) add(x[k], y[k], k, null)
    for (const s of around(x[n], y[n], cells, 4)) if (!at[n].includes(s) && !streets[s].span) { const q = nearest(s, x[n], y[n]), o = streets[s]; if (Math.hypot(q.x - x[o.a], q.y - y[o.a]) > 30 && Math.hypot(q.x - x[o.b], q.y - y[o.b]) > 30) add(q.x, q.y, -1, { s, k: q.k, x: q.x, y: q.y }) }
    ways.sort((a, b) => a.d - b.d)
    search: for (const w of ways) for (const bow of [0, .12, -.12, .25, -.25]) {
      const dx = w.gx - x[n], dy = w.gy - y[n], M = Math.max(2, Math.round(Math.hypot(dx, dy) / 11.5)), path: number[] = []
      for (let k = 0; k <= M; k++) { const t = k / M, b = bow * 4 * t * (1 - t); path.push(x[n] + dx * t - dy * b, y[n] + dy * t + dx * b) }
      path[M * 2] = w.gx; path[M * 2 + 1] = w.gy
      const out = Math.atan2(path[3] - path[1], path[2] - path[0]), inward = Math.atan2(path[M * 2 - 1] - w.gy, path[M * 2 - 2] - w.gx)
      if (Math.abs(bend(out, back)) < 1) continue
      if (w.end >= 0 && at[w.end].some(s => Math.abs(bend(leaves(streets[s], w.end), inward)) < .85 || streets[s].a === n || streets[s].b === n)) continue
      if (w.hit) { const p = streets[w.hit.s].path, k = w.hit.k * 2, a = Math.atan2(p[k + 3] - p[k + 1], p[k + 2] - p[k]); if (Math.abs(bend(a, inward)) < .85 || Math.abs(bend(a + Math.PI, inward)) < .85) continue }
      if (build(n, path, w.end, w.hit, false, 0, out, 34) !== -1) break search
    }
  }

  // the incline evens out from street to street, as far as cutting and filling allows
  for (let round = 0; round < 25; round++) for (let n = 0; n < x.length; n++) {
    if (at[n].some(s => streets[s].span)) continue
    let lo = -1e9, hi = 1e9, sum = 0, w = 0
    for (const s of at[n]) { const o = streets[s], q = z[o.a === n ? o.b : o.a]; lo = Math.max(lo, q - INCLINE * o.len); hi = Math.min(hi, q + INCLINE * o.len); sum += q / o.len; w += 1 / o.len }
    if (!w || lo > hi) continue
    const g = mix(bed, x[n], y[n]), aim = .6 * sum / w + .4 * g
    z[n] = clamp(clamp(aim, Math.min(z[n], g - 2.5), Math.max(z[n], g + 2.5)), lo, hi)
  }
  return { x, y, z, streets, centre, exits, roads, sites }
}

const length = (p: number[]) => { let s = 0; for (let k = 0; k + 3 < p.length; k += 2) s += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); return s }
const turned = (p: number[]) => { const out: number[] = []; for (let k = p.length - 2; k >= 0; k -= 2) out.push(p[k], p[k + 1]); return out }
/** within `gap` metres of a rectangle, or in it */
const inside = (q: number[], px: number, py: number, gap: number) => {
  const wide = Math.hypot(q[2] - q[0], q[3] - q[1]), deep = Math.hypot(q[6] - q[0], q[7] - q[1]), a = ((px - q[0]) * (q[2] - q[0]) + (py - q[1]) * (q[3] - q[1])) / wide, b = ((px - q[0]) * (q[6] - q[0]) + (py - q[1]) * (q[7] - q[1])) / deep
  return a > -gap && a < wide + gap && b > -gap && b < deep + gap
}
/** the angle from b to a, between -π and π */
const bend = (a: number, b: number) => { const d = (a - b) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d }
/** the direction in which a street leaves junction n */
const leaves = (s: Street, n: number) => { const p = s.path, L = p.length; return s.a === n ? Math.atan2(p[3] - p[1], p[2] - p[0]) : Math.atan2(p[L - 3] - p[L - 1], p[L - 4] - p[L - 2]) }
/** where a stretch crosses a path */
const meets = (x0: number, y0: number, x1: number, y1: number, p: number[]) => {
  const dx = x1 - x0, dy = y1 - y0
  for (let k = 0; k + 3 < p.length; k += 2) {
    const ex = p[k + 2] - p[k], ey = p[k + 3] - p[k + 1], c = dx * ey - dy * ex
    if (Math.abs(c) < 1e-9) continue
    const t = ((p[k] - x0) * ey - (p[k + 1] - y0) * ex) / c, u = ((p[k] - x0) * dy - (p[k + 1] - y0) * dx) / c
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { k: k / 2, x: x0 + dx * t, y: y0 + dy * t }
  }
  return null
}
const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2], [2, -1], [1, -2]].flatMap(([i, j]) => [[i, j], [-i, -j]])
/** heights along a road that never rise or fall faster than allowed, as near to the given ones as that lets them be */
const steady = (s: number[], h: number[]) => {
  const g = INCLINE * .97, up = h.slice(), low = h.slice(), n = h.length
  for (let k = 1; k < n; k++) { const d = g * (s[k] - s[k - 1]); up[k] = Math.min(up[k], up[k - 1] + d); low[k] = Math.max(low[k], low[k - 1] - d) }
  for (let k = n - 2; k >= 0; k--) { const d = g * (s[k + 1] - s[k]); up[k] = Math.min(up[k], up[k + 1] + d); low[k] = Math.max(low[k], low[k + 1] - d) }
  return up.map((u, k) => (u + low[k]) / 2)
}
/** the same line with a point every d metres */
const fine = (line: [number, number][], d: number) => {
  const out: [number, number][] = [line[0]]
  let left = d
  for (let k = 1; k < line.length; k++) {
    const [x0, y0] = line[k - 1], [x1, y1] = line[k], len = Math.hypot(x1 - x0, y1 - y0)
    let t = left
    for (; t < len; t += d) out.push([x0 + (x1 - x0) * t / len, y0 + (y1 - y0) * t / len])
    left = t - len
  }
  out.push(line[line.length - 1])
  return out
}

/** smallest key first */
class Heap {
  k: number[] = []; v: number[] = []
  get size() { return this.k.length }
  push(key: number, value: number) {
    const { k, v } = this
    let i = k.length
    k.push(key); v.push(value)
    while (i) { const p = i - 1 >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p }
    k[i] = key; v[i] = value
  }
  pop(): [number, number] {
    const { k, v } = this, key = k[0], value = v[0], a = k.pop()!, b = v.pop()!, n = k.length
    if (n) {
      let i = 0
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= a) break; k[i] = k[c]; v[i] = v[c]; i = c }
      k[i] = a; v[i] = b
    }
    return [key, value]
  }
}
