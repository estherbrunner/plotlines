import { Rng } from './rng.ts'
import { clamp, key, noise, smoothstep } from './noise.ts'
import type { Ground } from './ground.ts'

/** Main streets enclose blocks: the largest there should be at the centre and at the edge of the region, in m² */
const BLOCKS = [7e4, 42e4]
/** a block smaller than this part of the largest there, or thinner than this, where a circle is 1, joins the one next to it, as long as both together are no larger than this many times the largest */
const SLIVER = [.22, .4, 1.25]
/** steepest street, in metres of rise per metre */
export const INCLINE = .1
/** half the width of a side street and of a main street, with pavements */
export const HALF = [5, 8]
/** between the edge of a street and the plots along it */
export const VERGE = 1.5
/** how wide the drive is to a large plot that lies behind others */
export const DRIVE = 9
/** how often the city can widen a street, and by how many metres to each side */
/** metres within which a road to a neighbour joins one that is there already */
const MERGES = 42
export const WIDENINGS = 3, LANE = 1.5
/** Metres from the middle of a street to the plots after so many widenings. The third one of a main street makes room for a bus lane. */
export const broad = (major: number, times: number) => HALF[major] + (major && times > 2 ? 6 : LANE * times)
/** How far from the middle of a street buildings have to keep at least, once it was widened so many times: a main street with a bus lane keeps room for one more lane each way. What stands already may stay. */
export const LATER = 17, lineOf = (major: number, times: number) => major && times > 2 ? LATER : broad(major, times)
/** so many widenings help cars; on a main street the third is for buses */
export const FOR_CARS = [3, 2]
/** usual distance between two junctions */
const STEP = 104
/** ring roads lead around the centre at these distances, in metres; arterial roads run out from the first, about this far apart from each other, as an angle */
const RINGS = [430, 1150, 2250], APART = 1.15
/** a road beside water is this much more welcome than elsewhere, between so many metres from it */
const RIVERSIDE = [.6, 35, 95]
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
const BEYOND = 3070

/** A small street the city could lay from a junction: its middle line, and where it leads: to a junction, to the point `hit` of another street, or to where nothing is yet. */
export interface Branch { from: number; path: number[]; end: number; hit: Hit | null; z: number; len: number }
export interface Street {
  a: number; b: number
  /** its middle line from a to b: x, y, x, y… */
  path: number[]
  len: number; major: boolean
  /** part of the road to a neighbouring city */
  trunk: boolean
  /** a ring road or an arterial road: it runs through without a break */
  lead: boolean
  /** metres over water, 0 for an ordinary street */
  span: number
}
export interface Hit { s: number; k: number; x: number; y: number }
export interface Network {
  x: number[]; y: number[]; z: number[]; streets: Street[]
  /** where the city was founded, and the junctions where the roads to its neighbours leave its region: north, east, south, west */
  centre: number; exits: number[]
  /** those roads beyond the region: x, y, z, x, y, z… */
  roads: number[][]
  /** what else has to be saved with a city: the streets at each junction, and streets and junctions by place */
  at: number[][]; cells: number[][]; junctions: number[][]
  /** Small streets that could be laid from junction n right now, at most one per free side. `blocked`: is something in the way of this line? */
  branches(n: number, blocked: (path: number[]) => boolean): Branch[]
  /** Lays one of them. Returns the street, and the one it cut in two with the new part of that, or -1. */
  add(b: Branch): { street: number; cut: number; tail: number }
  /** street s is given up; its number stays taken */
  forget(s: number): void
}

/**
 * The skeleton of a city: the four roads to its neighbours, along the easiest way through the land, and main streets that enclose blocks. They follow
 * the slope where it is steep, cross it only as steeply as allowed, and run straight where the land is flat. Nothing here is built yet. What the
 * blocks are filled with is up to the city: small streets branch off where and when somebody needs them.
 */
export const plan = (seed: number, size: number, ground: Ground): Network => {
  const r = new Rng(seed, 1, 0, 0), nk = key(seed, 91)
  const G = 30, F = Math.ceil(size / G) + 1
  const raw = (x: number, y: number) => ground.height(x, y)
  const wet = (x: number, y: number) => x < 0 || y < 0 || x > size || y > size ? ground.lake(x, y) : ground.shore(x, y) < 5
  // only a road to a neighbouring city may cross the shore
  const tidal = (x: number, y: number) => ground.tidal(x, y)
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
  const lay = (a: number, b: number, path: number[], major: boolean, trunk = false, span = 0, lead = trunk) => {
    streets.push({ a, b, path, len: length(path), major, trunk, span, lead }); at[a].push(streets.length - 1); at[b].push(streets.length - 1); index(streets.length - 1, path)
    return streets.length - 1
  }
  /** a new junction in the middle of a street, near point k of its path */
  const split = (s: number, k: number, px: number, py: number) => {
    const o = streets[s], head = [...o.path.slice(0, k * 2 + 2), px, py], tail = [px, py, ...o.path.slice(k * 2 + 2)], t = length(head) / (length(head) + length(tail))
    const n = junction(px, py, z[o.a] + (z[o.b] - z[o.a]) * t), end = o.b
    at[end] = at[end].filter(q => q !== s)
    o.b = n; o.path = head; o.len = length(head); at[n].push(s)
    lay(n, end, tail, o.major, o.trunk, 0, o.lead)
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
  const road = (inner: [number, number][], start: number, goal: number, trunk: boolean, lead = trunk): number[] | null => {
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
    const along = stops.map(k => s[k]), own = stops.map(k => mix(bed, ...inner[k]))
    let level = steady(along, hs)
    // one steady incline from hill to dale rather than up and down with every dip, as far as cutting and filling allows
    for (let round = 0; round < 200; round++) for (let q = 1; q + 1 < level.length; q++) { const t = (along[q] - along[q - 1]) / (along[q + 1] - along[q - 1] || 1), on = bridge.has(q) || bridge.has(q + 1); level[q] = clamp(level[q - 1] * (1 - t) + level[q + 1] * t, own[q] - (on ? .5 : CUT * .8), own[q] + CUT * .8) }
    level = steady(along, level)
    if (start >= 0 && stops.some((k, q) => !bridge.has(q) && !bridge.has(q + 1) && Math.abs(level[q] - mix(bed, ...inner[k])) > CUT)) return null
    let prev = start
    stops.forEach((k, q) => {
      const n = q === stops.length - 1 ? goal : !q && start >= 0 ? start : junction(inner[k][0], inner[k][1], level[q])
      if (q) {
        const path = inner.slice(stops[q - 1], k + 1)
        let span = 0
        if (bridge.has(q)) for (let i = 1; i < path.length; i++) if (wet(...path[i]) || wet(...path[i - 1])) span += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
        lay(prev, n, path.flat(), true, trunk, bridge.has(q) ? Math.max(20, span) : 0, lead)
      } else if (trunk) exits.push(n)
      prev = n
    })
    return level
  }

  /** a road drawn in smooth curves through a row of points, rather than from one to the next; the ends stay */
  const smooth = (line: [number, number][], rounds: number) => {
    line = fine(line, 30)
    for (let k = 0; k < rounds; k++) line = line.map((p, i) => i && i < line.length - 1 ? [(line[i - 1][0] + p[0] * 2 + line[i + 1][0]) / 4, (line[i - 1][1] + p[1] * 2 + line[i + 1][1]) / 4] : p)
    line = fine(line, 12)
    const [gx, gy] = line[line.length - 1]
    if (line.length > 2 && Math.hypot(line[line.length - 2][0] - gx, line[line.length - 2][1] - gy) < 6) line.splice(line.length - 2, 1)
    return line
  }
  /** what a road costs here for the water nearby: it follows a bank where there is one */
  const bankside = (px: number, py: number) => { const d = ground.shore(px, py); return d > RIVERSIDE[1] && d < RIVERSIDE[2] ? RIVERSIDE[0] : 1 }

  /** the parts of a grid of n by n cells of Q metres that lie so far out on the water that no bridge gets there */
  const open = (water: Uint8Array, n: number, Q: number) => {
    let far = water
    for (let d = Q; d < SPAN / 3; d += Q) far = far.map((w, c) => w && far[c - 1] !== 0 && far[c + 1] !== 0 && far[c - n] !== 0 && far[c + n] !== 0 ? 1 : 0)
    return far
  }

  // the rivers, piece by piece, in cells of 60 m
  const brooks = new Map<number, number[]>(), pieces: [number, number, number, number, number][] = [], brook = (px: number, py: number) => Math.floor(px / C + 1000) * 4096 + Math.floor(py / C + 1000)
  for (const p of ground.rivers) for (let k = 0; k + 5 < p.length; k += 3) {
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
  {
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
    const Q = 40, B = BEYOND, n = Math.floor((size + 2 * B) / Q) + 1, px = (c: number) => cx + (c % n - ox) * Q, py = (c: number) => cy + ((c / n | 0) - oy) * Q
    const ox = Math.round((cx + B) / Q), oy = Math.round((cy + B) / Q)
    const h = new Float32Array(n * n), water = new Uint8Array(n * n), slow = new Float32Array(n * n)
    for (let c = 0; c < n * n; c++) {
      const a = px(c), b = py(c)
      h[c] = (raw(a, b) * 2 + raw(a + 25, b) + raw(a - 25, b) + raw(a, b + 25) + raw(a, b - 25)) / 6; water[c] = +wet(a, b); slow[c] = 1 + .5 * noise(nk, a / 700, b / 700)
    }
    for (let c = 0; c < n * n; c++) { const i = c % n, j = c / n | 0; if (i && j && i < n - 1 && j < n - 1) { slow[c] += 4 * Math.hypot(h[c + 1] - h[c - 1], h[c + n] - h[c - n]) / (2 * Q); if (water[c + 1] || water[c - 1] || water[c + n] || water[c - n] || beyond(px(c), py(c)) && damp(px(c), py(c))) slow[c] += 2.5; if (tidal(px(c), py(c))) slow[c] += 2.5; if (!beyond(px(c), py(c))) slow[c] *= bankside(px(c), py(c)) } }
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
        const [a, b] = line[i], beside = (a: number, b: number) => [...around(a, b, cells)].map(s => ({ s, ...nearest(s, a, b) })).filter(q => q.d < MERGES && !streets[q.s].span).sort((p, q) => p.d - q.d)[0]
        // two roads side by side are one: it joins a little further on, at a shallow angle, and not in the water
        const met = beside(a, b), ahead = met && line[Math.min(line.length - 1, i + 5)], near = met && (met.d >= 14 && !line.slice(i, i + 6).some(p => wet(...p)) && beside(ahead![0], ahead![1]) || (met.d < 14 ? met : undefined))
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

  // ---------- ring roads around the centre, from one of those roads to the next ----------
  /** per ring, its junctions */
  const rings: Set<number>[] = []
  for (const R of RINGS) {
    const ring = new Set<number>(); rings.push(ring)
    const Q = 30, half = Math.ceil(R * 1.5 / Q), n = half * 2 + 1, px = (c: number) => cx + (c % n - half) * Q, py = (c: number) => cy + ((c / n | 0) - half) * Q
    // where it meets the roads out of town: the junction nearest to that distance
    const reach = new Map<number, number>()
    for (const first of exits) {
      let c = first, best = -1, off = Math.max(130, R * .25)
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
      slow[c] = a < 60 || b < 60 || a > size - 60 || b > size - 60 || tidal(a, b) ? 1e6 : (1 + 20 * d * d + 6 * Math.hypot(gx, gy) + (water[c] ? 9 : 0)) * bankside(a, b)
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
      // it may touch other streets at its two ends only, and cross no water wider than a bridge
      const clear = (line: [number, number][]) => {
        let over = 0
        for (let k = 1; k < line.length; k++) {
          const a = line[k - 1], b = line[k]
          over = wet(...b) ? over + 12 : 0
          if (over > SPAN || tidal(...b)) return false
          if (k > 1 && k < line.length - 1) for (const s of around(...b, cells)) if (meets(...a, ...b, streets[s].path)) return false
        }
        return true
      }
      for (const rounds of [40, 16, 5]) {
        const way = smooth(line, rounds), N = x.length
        if (!clear(way) || !road(way, from, to, false, true)) continue
        ring.add(from); ring.add(to); for (let k = N; k < x.length; k++) ring.add(k)
        break
      }
    })
  }

  // ---------- growing ----------
  const plans: Branch[] = []
  /** tries to lay a street from a junction; returns the junction it reaches, or -1 */
  const grow = (from: number, heading: number, major: boolean, reach = STEP * (.86 + .3 * r.next()), blocked?: (path: number[]) => boolean): number => {
    if (at[from].length >= 4) return -1
    const D = 11.5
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
    return build(from, path, end, hit, major, span, h, 52, blocked)
  }
  /** lays a street along a path that leads to junction `end`, to the point `hit` of another street, or to a new junction, if the land and the streets nearby allow it */
  const build = (from: number, path: number[], end: number, hit: Hit | null, major: boolean, span: number, h: number, gap = 52, blocked?: (path: number[]) => boolean): number => {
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
    // main streets keep their distance
    if (major) for (const s of around(gx, gy, cells, 4)) if (streets[s].major && !own.has(s) && !(end >= 0 && at[end].includes(s)) && hit?.s !== s) { const q = nearest(s, gx, gy); if (q.d < 150 && Math.abs(Math.sin(bend(Math.atan2(streets[s].path[3] - streets[s].path[1], streets[s].path[2] - streets[s].path[0]), h))) < .5) return -1 }
    // not side by side with another street, and across none
    const others = new Set(end >= 0 ? at[end] : hit ? [hit.s] : [])
    for (let k = 1; k <= M; k++) for (const s of around(path[k * 2], path[k * 2 + 1], cells)) {
      const mine = own.has(s), theirs = others.has(s)
      if (!mine && !theirs) { if (k < M && nearest(s, path[k * 2], path[k * 2 + 1]).d < gap && !(near(streets[s], from) && k < 4) || meets(path[k * 2 - 2], path[k * 2 - 1], path[k * 2], path[k * 2 + 1], streets[s].path)) return -1 }
      else if ((mine && k > 1 || theirs && k < M) && !(mine && theirs) && meets(path[k * 2 - 2], path[k * 2 - 1], path[k * 2], path[k * 2 + 1], streets[s].path)) return -1
    }
    // only a plan so far
    if (blocked) { if (blocked(path)) return -1; plans.push({ from, path, end, hit: end >= 0 ? null : hit, z: zb, len: L }); return 0 }
    const to = end >= 0 ? end : hit ? split(hit.s, hit.k, hit.x, hit.y) : junction(gx, gy, zb)
    lay(from, to, path, major, false, span)
    return end >= 0 || hit ? -2 - to : to
  }
  const near = (s: Street, n: number) => at[n].some(q => streets[q] === s)

  // ---------- arterial roads and blocks ----------
  /** Makes main streets meet, so that the land between them falls into blocks: whole, dry, and small enough to be filled one after the other. */
  const knit = () => {
    /** the largest a block should be here */
    const most = (px: number, py: number) => BLOCKS[0] + (BLOCKS[1] - BLOCKS[0]) * smoothstep(300, 3000, Math.hypot(px - cx, py - cy))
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
        out.push({ line, ends, len: line.reduce((sum, q) => sum + streets[q].len, 0), fixed: line.some(q => streets[q].lead || streets[q].span > 0) })
      }
      return out
    }
    const cost = new Float64Array(n * n), back = new Int32Array(n * n), slow = new Float32Array(n * n)
    for (let c = 0; c < n * n; c++) { const [px, py] = mid(c), [gx, gy] = rise(px, py); slow[c] = bankside(px, py) + 3 * Math.hypot(gx, gy) }
    const lake = open(water, n, Q)
    /** The easiest way from a junction to the first cell that `ends` it, through cells that are `free`. `more`: what else a cell costs */
    const route = (from: number, ends: (c: number) => boolean, free: (c: number) => boolean, more: (c: number) => number) => {
      const heap = new Heap(), first = at20(x[from], y[from])
      cost.fill(1e18); back.fill(-1); cost[first] = 0; heap.push(0, first)
      while (heap.size) {
        const [d, c] = heap.pop()
        if (c !== first && ends(c)) { const line: [number, number][] = []; for (let k = c; k >= 0; k = back[k]) line.unshift(mid(k)); line[0] = [x[from], y[from]]; return line }
        if (d > cost[c]) continue
        for (const [di, dj] of WAYS) {
          const i = c % n + di, j = (c / n | 0) + dj, k = j * n + i
          if (i < 1 || j < 1 || i >= n - 1 || j >= n - 1 || !free(k)) continue
          const len = Math.hypot(di, dj) * Q, g = Math.abs(h[k] - h[c]) / len, w = d + len * (slow[k] + more(k) + (water[k] ? 9 : 0) + (g / .05) ** 2 + Math.max(0, g - INCLINE) * 150)
          if (w < cost[k]) { cost[k] = w; back[k] = c; heap.push(w, k) }
        }
      }
    }
    /** paves it, if the land allows it: in wide curves, or else tighter ones. `to` is -1 at the edge of the region. */
    const pave = (way: [number, number][], from: number, to: number, lead: boolean, detour: number) => {
      if (to >= 0) way[way.length - 1] = [x[to], y[to]]
      const [gx, gy] = way[way.length - 1]
      for (const rounds of [40, 16, 6]) {
        const line = smooth(way, rounds), L = line.length - 1
        if (L < 5 || Math.hypot(x[from] - gx, y[from] - gy) * detour < length(line.flat())) return false
        // it leaves and arrives at an angle, and touches nothing on the way
        const out = Math.atan2(line[2][1] - line[0][1], line[2][0] - line[0][0]), inward = Math.atan2(line[L - 2][1] - line[L][1], line[L - 2][0] - line[L][0])
        if (at[from].some(s => Math.abs(bend(leaves(streets[s], from), out)) < .8) || to >= 0 && at[to].some(s => Math.abs(bend(leaves(streets[s], to), inward)) < .8)) continue
        let over = 0
        const bad = line.some(([px, py], k) => {
          if (!k) return false
          over = wet(px, py) ? over + 12 : 0
          if (over && !lead || over > SPAN || tidal(px, py)) return true
          for (const s of around(px, py, cells)) if (k > 1 && k < L && (meets(...line[k - 1], px, py, streets[s].path) || !at[from].includes(s) && !(to >= 0 && at[to].includes(s)) && nearest(s, px, py).d < 45)) return true
          return false
        })
        if (bad) continue
        const goal = to >= 0 ? to : junction(gx, gy, mix(bed, gx, gy))
        if (road(line, from, goal, false, lead)) return true
      }
      return false
    }
    /** a main street between two junctions, only through the given block; false if the land does not allow it */
    const join = (from: number, to: number, block: Int32Array, id: number) => {
      if (at[from].length > 3 || at[to].length > 3) return false
      const last = at20(x[to], y[to]), close = (c: number) => { const [px, py] = mid(c); return Math.min(Math.hypot(px - x[from], py - y[from]), Math.hypot(px - x[to], py - y[to])) < 45 }
      // rather through the middle of the block than along its edge
      const edge = (k: number) => block[k] !== id && block[k] !== -1 ? .4 : 0, rim = (c: number) => { const i = c % n, j = c / n | 0; return edge(j * n + Math.min(n - 1, i + 3)) + edge(j * n + Math.max(0, i - 3)) + edge(Math.min(n - 1, j + 3) * n + i) + edge(Math.max(0, j - 3) * n + i) }
      const way = route(from, c => c === last, c => block[c] === id || !water[c] && close(c), rim)
      return !!way && pave(way, from, to, false, 1.5)
    }
    /** Arterial roads: out from the first ring, across the others, to the edge of the region, in the widest gaps between those there are. */
    const radiate = () => {
      const turnOf = (k: number) => Math.atan2(y[k] - cy, x[k] - cx), taken: number[] = []
      // which way the roads to the neighbours leave, on the whole: they wind
      for (const s of at[centre]) if (streets[s].trunk) { const first = leaves(streets[s], centre); let k = centre, last = s, sum = 0, w = 0; for (;;) { const o = streets[last]; k = o.a === k ? o.b : o.a; const d = Math.hypot(x[k] - cx, y[k] - cy); if (d > RINGS[0] * .7) { sum += bend(turnOf(k), first); w++ } const on = at[k].filter(q => q !== last && streets[q].trunk).sort((p, q) => Math.abs(bend(leaves(streets[p], k), leaves(o, k) + Math.PI)) - Math.abs(bend(leaves(streets[q], k), leaves(o, k) + Math.PI)))[0]; if (on === undefined || d > RINGS[2]) break; last = on } taken.push(bend(first + (w ? sum / w : 0), 0)) }
      for (let round = 0; round < 12 && taken.length; round++) {
        taken.sort((a, b) => a - b)
        let gap = 0, dir = 0
        taken.forEach((a, k) => { const g = k + 1 < taken.length ? taken[k + 1] - a : taken[0] + 2 * Math.PI - a; if (g > gap) { gap = g; dir = a + g / 2 } })
        if (gap < APART) break
        dir = bend(dir, 0); taken.push(dir)
        // from ring to ring, always where the last piece arrived
        let from = -1
        for (let q = 0; q <= rings.length; q++) {
          const near = (list: Iterable<number>, by: number, ways: number) => [...list].filter(k => at[k].length <= ways && !at[k].some(s => streets[s].span) && Math.abs(bend(turnOf(k), dir)) < by).sort((a, b) => Math.abs(bend(turnOf(a), dir)) - Math.abs(bend(turnOf(b), dir)))
          const starts = from >= 0 ? [from] : q ? near(rings[q - 1], .3, 3).slice(0, 3) : []
          if (!starts.length) continue
          const block = parts().block, astray = (c: number) => { const [px, py] = mid(c); return 2.5 * Math.min(1, Math.abs(bend(Math.atan2(py - cy, px - cx), dir))) ** 2 * 4 }
          let got = -1
          search: for (const a of starts) for (const b of q < rings.length ? near(rings[q], .35, 2).slice(0, 5) : [-1]) {
            const last = b < 0 ? -1 : at20(x[b], y[b]), close = (c: number) => { const [px, py] = mid(c); return Math.min(Math.hypot(px - x[a], py - y[a]), b < 0 ? 1e9 : Math.hypot(px - x[b], py - y[b])) < 45 }
            const way = route(a, c => b < 0 ? Math.min(c % n, c / n | 0, n - 1 - c % n, n - 1 - (c / n | 0)) <= 1 : c === last, c => !lake[c] && (block[c] !== -2 || close(c)), astray), N = x.length
            if (way && pave(way, a, b, true, 1.45)) { got = b < 0 ? N : b; break search }
          }
          from = got
        }
      }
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
    const middle = (list: number[]): [number, number] => { let a = 0, b = 0; for (const c of list) { a += c % n; b += c / n | 0 } return [(a / list.length + .5) * Q, (b / list.length + .5) * Q] }
    /** cuts blocks that are too large in two, the largest first for where it lies, best where a street on the other side goes on */
    const fill = () => { for (let round = 0; round < 400; round++) {
      const { block, lists } = parts()
      // around each: the junctions where another main street could begin
      const rim: Set<number>[] = lists.map(() => new Set())
      for (let k = 0; k < x.length; k++) if (mains(k).length && at[k].length < 4 && !at[k].some(s => streets[s].span)) { const c = at20(x[k], y[k]); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const b = block[c + j * n + i]; if (b >= 0) rim[b].add(k) } }
      const large = lists.map((list, id) => ({ list, id, top: most(...middle(list)) })).filter(({ list, top }) => !done.has(list[0]) && list.length * Q * Q > top).sort((a, b) => b.list.length / b.top - a.list.length / a.top)
      if (!large.length) break
      for (const { list, id, top } of large) {
      const some = list.filter((_, k) => k % Math.ceil(list.length / 400) === 0).map(mid), ends = [...rim[id]], goesOn = (k: number, dx: number, dy: number) => { const a = Math.atan2(dy, dx), off = at[k].map(s => Math.abs(bend(leaves(streets[s], k), a))); return Math.min(...off) < .9 ? .3 : off.length === 3 && Math.max(...off) > 2.7 ? 1.4 : 1 }, pairs: { a: number; b: number; score: number }[] = []
      for (const a of ends) for (const b of ends) if (a < b) {
        const dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy)
        if (d < 150 || d > 3200) continue
        let within = 0
        for (let k = 1; k < 10; k++) within += +(block[at20(x[a] + dx * k / 10, y[a] + dy * k / 10)] === id)
        if (within < 7) continue
        const left = some.filter(([px, py]) => (px - x[a]) * dy - (py - y[a]) * dx > 0).length / some.length, even = Math.min(left, 1 - left)
        // no thin strips either
        if (even > .15 && even * list.length * Q * Q / d > .3 * Math.sqrt(top)) pairs.push({ a, b, score: even / (d + 200) * goesOn(a, dx, dy) * goesOn(b, -dx, -dy) })
      }
      pairs.sort((p, q) => q.score - p.score)
      if (!pairs.slice(0, 25).some(({ a, b }) => join(a, b, block, id))) done.add(list[0])
      }
    }
    // what still ends nowhere is no main street
    for (let again = true; again;) { again = false; for (let k = 0; k < x.length; k++) if (loose(k) && k !== centre) { const s = streets[mains(k)[0]]; if (!s.span && !s.lead) { drop(streets.indexOf(s)); again = true } } } }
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
      const area = lists.map(l => l.length * Q * Q), top = lists.map(l => most(...middle(l))), compact = (a: number, p: number) => 4 * Math.PI * a / Math.max(1, p * p)
      const bad = area.map((_, id) => id).filter(id => area[id] > 0 && rim[id] && !kept.has(lists[id][0]) && (area[id] < SLIVER[0] * top[id] || compact(area[id], rim[id]) < SLIVER[1])).sort((a, b) => area[a] - area[b])
      if (!bad.length) break
      const id = bad[0], best = walls.filter(w => !w.fixed && w.a >= 0 && w.b >= 0 && w.a !== w.b && (w.a === id || w.b === id) && area[w.a] + area[w.b] <= SLIVER[2] * top[id])
        .map(w => ({ w, good: compact(area[w.a] + area[w.b], rim[w.a] + rim[w.b] - 2 * w.len) })).sort((p, q) => q.good - p.good)[0]
      if (best && (area[id] < SLIVER[0] * top[id] || best.good > compact(area[id], rim[id]))) best.w.line.forEach(drop)
      else kept.add(lists[id][0])
    } }
    /** bridges from bank to bank where two main streets come near each other, denser in the centre */
    const span = () => {
      const near: { a: number; b: number; d: number }[] = [], ends = x.map((_, k) => k).filter(k => at[k].length && at[k].length < 4 && !at[k].some(s => streets[s].span) && ground.shore(x[k], y[k]) < SPAN)
      for (const a of ends) for (const b of ends) if (a < b) {
        const dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy)
        if (d < 40 || d > SPAN) continue
        let over = 0
        for (let k = 1; k < 20; k++) over += +wet(x[a] + dx * k / 20, y[a] + dy * k / 20)
        if (over && over < 17) near.push({ a, b, d: d + over / 20 * d })
      }
      const there = streets.filter((o, s) => o.span && !gone.has(s)).map(o => [(x[o.a] + x[o.b]) / 2, (y[o.a] + y[o.b]) / 2])
      for (const { a, b } of near.sort((p, q) => p.d - q.d)) {
        const mx = (x[a] + x[b]) / 2, my = (y[a] + y[b]) / 2
        if (there.some(([p, q]) => Math.hypot(p - mx, q - my) < 1.1 * Math.sqrt(most(mx, my)) + 60)) continue
        const line = fine([[x[a], y[a]], [x[b], y[b]]], 12), L = line.length - 1, out = Math.atan2(y[b] - y[a], x[b] - x[a])
        if (at[a].some(s => Math.abs(bend(leaves(streets[s], a), out)) < .7) || at[b].some(s => Math.abs(bend(leaves(streets[s], b), out + Math.PI)) < .7) || line.some((p, k) => k > 1 && k < L && [...around(...p, cells)].some(s => meets(...line[k - 1], ...p, streets[s].path)))) continue
        if (road(line, a, b, false)) there.push([mx, my])
      }
    }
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
    radiate(); fill(); merge(); ease(); done.clear(); fill(); kept.clear(); merge(); span()
    // main streets nobody can reach go
    const reach = new Set([centre, ...exits])
    for (const k of reach) for (const s of at[k]) { reach.add(streets[s].a); reach.add(streets[s].b) }
    streets.forEach((o, s) => { if (!gone.has(s) && !reach.has(o.a)) drop(s) })
    // only what is left counts: streets and junctions get new numbers
    const left = streets.filter((_, s) => !gone.has(s)), was = at.map((list, k) => list.length || k === centre ? k : -1).filter(k => k >= 0), now = new Map(was.map((k, i) => [k, i]))
    for (const list of [x, y, z]) { const v = was.map(k => list[k]); list.length = 0; list.push(...v) }
    for (const list of [...cells, ...junctions, at, streets] as unknown[][]) list.length = 0
    was.forEach((_, i) => { at.push([]); junctions[cell(x[i], y[i])].push(i) })
    for (const o of left) lay(now.get(o.a)!, now.get(o.b)!, o.path, o.major, o.trunk, o.span, o.lead)
    exits.forEach((k, i) => { exits[i] = now.get(k)! }); centre = now.get(centre)!
  }

  knit()

  // ---------- which way streets run ----------
  const cos4 = new Float32Array(F * F), sin4 = new Float32Array(F * F)
  const lines = new Float32Array(streets.flatMap(s => { const out: number[][] = []; for (let k = 0; k + 3 < s.path.length; k += 4) out.push([s.path[k], s.path[k + 1], Math.atan2(s.path[k + 3] - s.path[k + 1], s.path[k + 2] - s.path[k])]); return out.flat() }))
  for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
    const px = i * G, py = j * G
    let c = 0, s = 0, d = 1e9, a = 0
    for (let l = 0; l < lines.length; l += 3) { const e = Math.abs(lines[l] - px) + Math.abs(lines[l + 1] - py); if (e < d) { d = e; a = lines[l + 2] } }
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


  // the incline evens out from street to street, as far as cutting and filling allows
  for (let round = 0; round < 25; round++) for (let n = 0; n < x.length; n++) {
    if (at[n].some(s => streets[s].span)) continue
    let lo = -1e9, hi = 1e9, sum = 0, w = 0
    for (const s of at[n]) { const o = streets[s], q = z[o.a === n ? o.b : o.a]; lo = Math.max(lo, q - INCLINE * o.len); hi = Math.min(hi, q + INCLINE * o.len); sum += q / o.len; w += 1 / o.len }
    if (!w || lo > hi) continue
    const g = mix(bed, x[n], y[n]), aim = .85 * sum / w + .15 * g
    z[n] = clamp(clamp(aim, Math.min(z[n], g - 3), Math.max(z[n], g + 3)), lo, hi)
  }
  /** a dead end goes on to a street nearby where the land allows it */
  const link = (n: number, blocked: (path: number[]) => boolean) => {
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
      if (build(n, path, w.end, w.hit, false, 0, out, 34, blocked) !== -1) break search
    }
  }
  const branches = (n: number, blocked: (path: number[]) => boolean) => {
    plans.length = 0
    if (at[n].length === 1 && !exits.includes(n)) link(n, blocked)
    if (plans.length || at[n].length > 3) return plans.slice()
    const ways: number[] = [], ends = at[n].map(s => leaves(streets[s], n))
    for (const h of ends) for (const d of [Math.PI, Math.PI / 2, -Math.PI / 2]) if (ends.every(e => Math.abs(bend(e, h + d)) > .85) && ways.every(e => Math.abs(bend(e, h + d)) > .6)) ways.push(h + d)
    ways.forEach((h, k) => grow(n, h, false, STEP * (1 + .3 * noise(nk + 3 + k, x[n] / 50, y[n] / 50)), blocked))
    return plans.slice()
  }
  const add = ({ from, path, end, hit, z: h }: Branch) => {
    const S = streets.length, to = end >= 0 ? end : hit ? split(hit.s, hit.k, hit.x, hit.y) : junction(path[path.length - 2], path[path.length - 1], h)
    return { street: lay(from, to, path, false), cut: hit ? hit.s : -1, tail: hit ? S : -1 }
  }
  const forget = (s: number) => {
    for (const n of [streets[s].a, streets[s].b]) { at[n] = at[n].filter(q => q !== s); if (!at[n].length) { const c = junctions[cell(x[n], y[n])], i = c.indexOf(n); if (i >= 0) c.splice(i, 1) } }
    for (const c of cells) { const i = c.indexOf(s); if (i >= 0) c.splice(i, 1) }
  }

  return { x, y, z, streets, centre, exits, roads, at, cells, junctions, branches, add, forget }
}

const length = (p: number[]) => { let s = 0; for (let k = 0; k + 3 < p.length; k += 2) s += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); return s }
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
