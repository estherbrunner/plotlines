import { Rng, hash, unit } from './rng.ts'
import { key, noise, fbm, ridged, clamp, lerp, smoothstep } from './noise.ts'
import { Climate, type Band } from './climate.ts'

export type Coast = 'none' | 'north' | 'east' | 'south' | 'west'
export interface Setup {
  seed: number
  /** 0: a plain with low swells, 1: alpine; elevation differences grow with its square */
  relief: number
  /** one of CLIMATES, shifted by `warmer` °C and with `wetter` times the precipitation */
  climate: string; warmer: number; wetter: number
  coast: Coast
  /** grid points per side; one less than a multiple of 64 plus one, e.g. 1025 */
  cells: number
}
export const defaultSetup = (): Setup => ({ seed: 1, relief: .4, climate: 'oceanic', warmer: 0, wetter: 1, coast: 'none', cells: 1025 })

/** metres per side: the whole world, the region in its middle the city may grow to (66 blocks of 90 m), and the nine land tiles it starts on */
export const WORLD = 12800, CITY = 5940, START = 1620
export const SEC_YEAR = 31557600
/** rivers start where this much water flows, m³/s */
export const QMIN = .15
export const riverWidth = (q: number) => clamp(5 * Math.sqrt(q), 2, 400)
const riverDepth = (q: number) => clamp(.3 * q ** .4, .4, 8)

export const BIOME = { SEA: 0, LAKE: 1, SALT: 2, ICE: 3, ROCK: 4, SAND: 5, TUNDRA: 6, DESERT: 7, STEPPE: 8, SCRUB: 9, SAVANNA: 10, MEADOW: 11, BROADLEAF: 12, MIXED: 13, CONIFER: 14, RAINFOREST: 15, MARSH: 16, RIVER: 17 } as const
export const BIOMES = ['Sea', 'Lake', 'Salt flat', 'Snow and ice', 'Bare rock', 'Beach', 'Alpine meadow', 'Desert', 'Steppe', 'Scrub', 'Savanna', 'Meadow', 'Broadleaf forest', 'Mixed forest', 'Conifer forest', 'Rainforest', 'Marsh', 'River']
/** conifer, broadleaf, umbrella-shaped savanna tree, shrub */
export const SPECIES = 4

export interface Lake { cells: number[]; level: number; inflow: number; closed: boolean }
export interface Land {
  setup: Setup; n: number; cell: number; climate: Climate
  height: Float32Array
  /** water surface where there is water, NaN elsewhere */
  level: Float32Array
  /** 0 dry, 1 sea, 2 lake, 3 river */
  water: Uint8Array
  /** mean flow, m³/s */
  flow: Float32Array
  biome: Uint8Array; trees: Float32Array; species: Uint8Array
  /** 1 where the sea meets steep ground, within a few cells of the water's edge on both sides: no beach there */
  bold: Uint8Array
  lakes: Lake[]
  /** x, z, water surface, width; from the source down */
  rivers: Float32Array[]
  river: { q: number; width: number; monthly: number[]; inflow: number; catchment: number; x: number; z: number } | null
  stats: { floor: number; low: number; top: number; cityRelief: number; buildable: number; forest: number; sea: number; lakes: number; lakeArea: number; ms: number }
}

/** where a large river enters the map, and the land it drains beyond it, km² */
interface Inlet { c: number; i: number; j: number; catchment: number; band: Band }

const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1]

class Heap {
  k: Float64Array; v: Int32Array; size = 0
  constructor(n: number) { this.k = new Float64Array(n); this.v = new Int32Array(n) }
  push(v: number, k: number) {
    let i = this.size++
    while (i > 0) { const p = i - 1 >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p }
    this.k[i] = k; this.v[i] = v
  }
  pop() {
    const top = this.v[0], k = this.k[--this.size], v = this.v[this.size]
    let i = 0
    for (;;) {
      let c = 2 * i + 1; if (c >= this.size) break
      if (c + 1 < this.size && this.k[c + 1] < this.k[c]) c++
      if (this.k[c] >= k) break
      this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c
    }
    this.k[i] = k; this.v[i] = v
    return top
  }
}

/** Priority flood from the outlets: every cell learns where its water goes next, and hollows fill up to where they spill over. Cells come out ordered from the outlets upstream. */
export const route = (h: Float32Array, n: number, outlet: Uint8Array, eps = 0) => {
  const N = n * n, fill = new Float32Array(N), recv = new Int32Array(N).fill(-1), order = new Int32Array(N), seen = new Uint8Array(N)
  const heap = new Heap(N), fifo = new Int32Array(N)
  let qh = 0, qt = 0, k = 0
  for (let c = 0; c < N; c++) if (outlet[c]) { seen[c] = 1; fill[c] = h[c]; heap.push(c, h[c]) }
  while (qh < qt || heap.size) {
    const c = qh < qt ? fifo[qh++] : heap.pop()
    order[k++] = c
    const i = c % n, j = c / n | 0
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d], b = j + DJ[d]
      if (a < 0 || b < 0 || a >= n || b >= n) continue
      const m = b * n + a
      if (seen[m]) continue
      seen[m] = 1; recv[m] = c
      if (h[m] <= fill[c] + eps) { fill[m] = fill[c] + eps; fifo[qt++] = m } else { fill[m] = h[m]; heap.push(m, h[m]) }
    }
  }
  return { fill, recv, order }
}

/** cells upstream of each cell, including itself */
const accumulate = (order: Int32Array, recv: Int32Array) => {
  const a = new Float32Array(order.length).fill(1)
  for (let k = order.length - 1; k >= 0; k--) { const c = order[k]; if (recv[c] >= 0) a[recv[c]] += a[c] }
  return a
}

/** Rivers cut down in proportion to the root of their catchment: valleys branch and every slope drains. Solved implicitly from the outlets up. */
const incise = (h: Float32Array, n: number, cell: number, outlet: Uint8Array, rounds: number, K: number) => {
  for (let it = 0; it < rounds; it++) {
    const { recv, order } = route(h, n, outlet), acc = accumulate(order, recv)
    for (let k = 0; k < order.length; k++) {
      const c = order[k], r = recv[c]
      if (r < 0 || h[c] <= h[r]) continue
      const dd = Math.abs(c - r), f = K * Math.sqrt(acc[c]) * cell / (dd === 1 || dd === n ? cell : cell * Math.SQRT2)
      h[c] = (h[c] + f * h[r]) / (1 + f)
    }
  }
}

/** Raindrops run downhill, pick up soil where they speed up and drop it where they slow: gullies, fans and smooth foot slopes. */
const rain = (h: Float32Array, n: number, drops: number, r: Rng, unit: number) => {
  const R = 2, off: number[] = [], w: number[] = []
  for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const d = Math.sqrt(a * a + b * b); if (d < R) { off.push(b * n + a); w.push(R - d) } }
  const ws = w.reduce((s, x) => s + x, 0); for (let k = 0; k < w.length; k++) w[k] /= ws
  const INERTIA = .05, CAP = 4, MINCAP = .01, DEPOSIT = .3, ERODE = .3, EVAP = .015, GRAVITY = 4, LIFE = 48, s = 1 / unit
  const lo = R + 1, hi = n - R - 2
  for (let k = 0; k < drops; k++) {
    let x = lo + r.next() * (hi - lo), y = lo + r.next() * (hi - lo), dx = 0, dy = 0, speed = 1, water = 1, sed = 0
    for (let life = 0; life < LIFE; life++) {
      const i = x | 0, j = y | 0, u = x - i, v = y - j, c = j * n + i
      const a = h[c] * s, b = h[c + 1] * s, cc = h[c + n] * s, d = h[c + n + 1] * s
      const height = a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + d * u * v
      if (height < 0) { const t = sed * unit; h[c] += t * (1 - u) * (1 - v); h[c + 1] += t * u * (1 - v); h[c + n] += t * (1 - u) * v; h[c + n + 1] += t * u * v; break }
      const gx = (b - a) * (1 - v) + (d - cc) * v, gy = (cc - a) * (1 - u) + (d - b) * u
      dx = dx * INERTIA - gx * (1 - INERTIA); dy = dy * INERTIA - gy * (1 - INERTIA)
      const len = Math.sqrt(dx * dx + dy * dy)
      if (len < 1e-9) break
      dx /= len; dy /= len; x += dx; y += dy
      if (x < lo || y < lo || x >= hi || y >= hi) break
      const i2 = x | 0, j2 = y | 0, u2 = x - i2, v2 = y - j2, c2 = j2 * n + i2
      const nh = (h[c2] * (1 - u2) * (1 - v2) + h[c2 + 1] * u2 * (1 - v2) + h[c2 + n] * (1 - u2) * v2 + h[c2 + n + 1] * u2 * v2) * s
      const dh = nh - height, cap = Math.max(-dh * speed * water * CAP, MINCAP)
      if (sed > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * DEPOSIT, t = amt * unit
        sed -= amt
        h[c] += t * (1 - u) * (1 - v); h[c + 1] += t * u * (1 - v); h[c + n] += t * (1 - u) * v; h[c + n + 1] += t * u * v
      } else {
        const amt = Math.min((cap - sed) * ERODE, -dh)
        for (let q = 0; q < off.length; q++) h[c + off[q]] -= amt * w[q] * unit
        sed += amt
      }
      speed = Math.sqrt(Math.max(0, speed * speed - dh * GRAVITY)); water *= 1 - EVAP
    }
  }
}

/** distance in cells to the nearest marked cell, up to `max` */
export const near = (n: number, mark: (c: number) => boolean, max: number) => {
  const N = n * n, d = new Uint8Array(N).fill(255), q = new Int32Array(N)
  let qh = 0, qt = 0
  for (let c = 0; c < N; c++) if (mark(c)) { d[c] = 0; q[qt++] = c }
  while (qh < qt) {
    const c = q[qh++], i = c % n, j = c / n | 0
    if (d[c] >= max) continue
    for (let k = 0; k < 4; k++) {
      const a = i + DI[k], b = j + DJ[k]
      if (a < 0 || b < 0 || a >= n || b >= n) continue
      const m = b * n + a
      if (d[m] === 255) { d[m] = d[c] + 1; q[qt++] = m }
    }
  }
  return d
}

/** a side valley: where it meets the main one along it, on which side, how much of its angle it gains upstream per metre, how deep it is cut, and its bends */
interface Side { at: number; side: 1 | -1; back: number; sin: number; deep: number; key: number; /** brings a second large river from beyond the map */ large: boolean }

/** Shapes the land: a main valley through the middle with side valleys that point downstream, hills or mountains between them, and the sea in a bay at one edge if wanted. Inland, a second large river joins near the middle. */
const shape = (s: Setup, n: number, cell: number, climate: Climate) => {
  const r = s.relief, A = 12 + 2400 * r * r, g = new Rng(s.seed, 41, 0, 0)
  const toSea: Record<Coast, [number, number]> = { none: [0, 0], north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }
  const coast = s.coast !== 'none', angle = g.next() * 2 * Math.PI
  // downstream along the valley; across it
  const dx = coast ? toSea[s.coast][0] : Math.cos(angle), dz = coast ? toSea[s.coast][1] : Math.sin(angle)
  const k = (p: number) => key(s.seed, p)
  const kM = k(1), kM2 = k(2), kF = k(3), kW1 = k(4), kW2 = k(5), kH = k(6), kR = k(7), kL = k(8), kC = k(9), kC2 = k(10), kS = k(11), kE = k(12), kB = k(13)
  const meander = (along: number) => 900 * noise(kM, along / 3800, .5) + 250 * noise(kM2, along / 1300, .5)
  const wander = (g.next() - .5) * 1200, shore = 1900 + g.next() * 900, grade = .0015 + .003 * r
  const floor0 = coast ? 3 + grade * shore : 220 + g.next() * 380
  const half = 450 + 900 * (1 - r) + g.next() * 300, rise = 1400 + 2600 * r
  const plain = 250 + 1300 * (1 - r), mountains = smoothstep(.35, .85, r)
  // inland rivers are large enough for a town to have grown where two of them meet
  const catchment = coast ? 150 * 30 ** g.next() : 400 * 10 ** g.next(), catchmentRise = 200 + 900 * r
  const sides: Side[] = [], meet = (g.next() - .5) * 500
  const valley = (at: number, side: 1 | -1, large: boolean) => { const t = (large ? 50 + 20 * g.next() : 36 + 40 * g.next()) * Math.PI / 180; sides.push({ at, side, back: 1 / Math.tan(t), sin: Math.sin(t), deep: large ? 1 : (.55 + .45 * g.next()) * (.4 + .6 * smoothstep(.1, .6, r)), key: k(30 + sides.length), large }) }
  const to = coast ? shore - 900 : WORLD * .7, first: 1 | -1 = g.next() < .5 ? 1 : -1
  if (!coast) valley(meet, first, true)
  for (const side of [1, -1] as const) for (let a = to - g.next() * 1800; a > -WORLD * .75; a -= 2200 + g.next() * 2800) if (coast || side !== first || Math.abs(a - meet) > 1900) valley(a, side, false)
  // the main valley, or inland the place where the rivers meet, passes near the middle
  const shift = coast ? wander : wander * .4 - meander(meet), ox = -dz * shift - (coast ? 0 : meet * dx), oz = dx * shift - (coast ? 0 : meet * dz)
  /** where a side valley runs, `t` metres to the side of the main one */
  const course = (v: Side, t: number) => v.at - t * v.back + smoothstep(200, 1500, t) * (420 * noise(v.key, t / 2600, .5) + 130 * noise(v.key + 1, t / 800, .5))
  // a large river has built land out into the sea
  const q = Math.max(0, climate.band(floor0 + catchmentRise).R) * catchment * 1e6 / 1000 / SEC_YEAR
  const lobe = coast ? clamp(75 * Math.sqrt(q), 0, 850) * smoothstep(8, 30, q) : 0, mouth = meander(shore)
  // headlands to both sides of the bay
  const heads = [900 + 1100 * g.next(), 900 + 1100 * g.next()], bay = 600 + 500 * g.next()
  const h = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -WORLD / 2 + i * cell, z = -WORLD / 2 + j * cell
    const along = (x - ox) * dx + (z - oz) * dz, straight = -(x - ox) * dz + (z - oz) * dx, across = straight - meander(along), t = Math.abs(across)
    // side valleys cut the hills down, less and less towards their heads
    let cut = 1, second = Infinity
    const bent = along + 520 * fbm(kB, x / 2400, z / 2400, 3)
    for (const v of sides) {
      if (across * v.side <= 0) continue
      const off = Math.abs((v.large ? along : bent) - course(v, t)) * v.sin
      if (v.large) { second = off; continue }
      if (off > 1500) continue
      const w = lerp(1300 - 450 * r, 600, smoothstep(0, 6000, t)), floor = 1 - v.deep * (1 - smoothstep(1200, 6500, t) * .75) * .93
      cut = Math.min(cut, lerp(floor, 1, smoothstep(w * .12, w, off)))
    }
    const wx = x + 700 * fbm(kW1, x / 3500, z / 3500, 3), wz = z + 700 * fbm(kW2, x / 3500 + 5.2, z / 3500 + 1.3, 3)
    const hill = clamp(.5 + .55 * fbm(kH, wx / 4200, wz / 4200, 8), 0, 1.2)
    const crest = ridged(kR, wx / 5200, wz / 5200, 7)
    const mass = .6 + .45 * fbm(kL, x / 9000, z / 9000, 2)
    const side = smoothstep(half * .35, half + rise, t) * (second < half + rise ? smoothstep(half * .25, (half + rise) * .7, second) : 1)
    // near the middle both large rivers keep to a shallow trough, or they would run side by side over the flat ground instead of meeting there
    const bed = coast ? 0 : (1 - smoothstep(60, 480, Math.min(second, t))) * (1 - smoothstep(2600, 4200, Math.hypot(along - meet, across)))
    let y = floor0 - grade * along + (2 + A * .012) * lerp(.35, 1, side) * (1 - .9 * bed) * fbm(kF, x / 1500, z / 1500, 4) - 5 * bed, up = 1.5 * A * lerp(hill, crest, mountains) * mass * side * cut
    if (coast) {
      const sx = dx, sz = dz, par = -x * sz + z * sx, b = straight - mouth, a = Math.abs(b)
      const head = heads[b < 0 ? 0 : 1] * smoothstep(bay, bay + 2900, a) * (1 - .3 * smoothstep(4000, 6400, a))
      const d = x * sx + z * sz - shore - head - lobe * Math.exp(-((b / (lobe * .9 + 300)) ** 2)) - 260 * fbm(kC, par / 2600, .3, 4) - 110 * fbm(kC2, par / 500, .7, 3)
      // mountains come down to the sea over kilometres, here further inland, there nearer to it
      const foot = (800 + 3000 * r) * clamp(.8 + .8 * noise(kE, par / 2300, .4), .4, 1.4)
      up *= lerp(.015, 1, smoothstep(0, 1, -d / foot) ** 1.15)
      if (d < 0) y = 1.2 + (y + up - 1.2) * smoothstep(0, plain, -d)
      else y = lerp(1.2, -1.5 - Math.min(55, d * .018) + 1.5 * noise(kS, x / 700, z / 700), smoothstep(0, 80, d))
    } else y += up
    h[j * n + i] = y
  }
  /** where a valley enters the map from upstream */
  const enter = (place: (step: number) => [number, number]): [number, number] => {
    let e: [number, number] = [0, 0]
    for (let k = 0; k < WORLD * 1.5; k += cell) { const [a, m] = place(k), x = ox + a * dx - m * dz, z = oz + a * dz + m * dx; if (Math.abs(x) > WORLD / 2 || Math.abs(z) > WORLD / 2) break; e = [x, z] }
    return e
  }
  const entries = [{ at: enter(k => [-k, meander(-k)]), catchment }]
  const large = sides.find(v => v.large)
  if (large) entries.push({ at: enter(t => { const a = course(large, t); return [a, meander(a) + large.side * t] }), catchment: catchment * (.4 + .5 * g.next()) })
  return { h, A, entries, catchmentRise, lobe, sea: [dx, dz] as const }
}

/** the sea: below sea level and connected to the open edge */
const seaOf = (h: Float32Array, n: number, coast: Coast) => {
  const N = n * n, water = new Uint8Array(N), q: number[] = []
  if (coast === 'none') return water
  for (let c = 0; c < N; c++) { const i = c % n, j = c / n | 0; if ((i === 0 || j === 0 || i === n - 1 || j === n - 1) && h[c] < 0) { water[c] = 1; q.push(c) } }
  while (q.length) {
    const c = q.pop()!, i = c % n, j = c / n | 0
    for (let d = 0; d < 4; d++) { const a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= n || b >= n) continue; const m = b * n + a; if (!water[m] && h[m] < 0) { water[m] = 1; q.push(m) } }
  }
  return water
}

/** Hollows too small or shallow for a lake fill up with sediment, sloping gently towards where they drain. Large deep ones stay for lakes. */
const settle = (h: Float32Array, n: number, outlet: Uint8Array, cells = 1000, deep = 6) => {
  const N = n * n, { fill } = route(h, n, outlet, .002), mark = new Int8Array(N)
  for (let c0 = 0; c0 < N; c0++) {
    if (mark[c0] || fill[c0] - h[c0] < .3) continue
    const comp = [c0]; mark[c0] = 1
    let d = 0
    for (let q = 0; q < comp.length; q++) {
      const c = comp[q], i = c % n, j = c / n | 0; d = Math.max(d, fill[c] - h[c])
      for (let k = 0; k < 8; k++) { const a = i + DI[k], b = j + DJ[k]; if (a < 0 || b < 0 || a >= n || b >= n) continue; const m = b * n + a; if (!mark[m] && fill[m] - h[m] >= .3) { mark[m] = 1; comp.push(m) } }
    }
    if (comp.length >= cells && d >= deep) for (const c of comp) mark[c] = 2
  }
  for (let c = 0; c < N; c++) if (mark[c] !== 2 && fill[c] > h[c]) h[c] = fill[c]
}

/** Makes the land for a city: terrain, sea, lakes, rivers and vegetation, the same every time for the same setup. */
export const makeLand = (s: Setup, progress: (what: string) => void = () => {}): Land => {
  const t0 = performance.now(), n = s.cells, N = n * n, cell = WORLD / (n - 1), area = cell * cell
  const climate = new Climate(s.climate, s.warmer, s.wetter), ref = climate.band(0)
  progress('Raising hills')
  const { h, A, entries, catchmentRise, lobe, sea: seaward } = shape(s, n, cell, climate)
  // the large rivers enter at the edge; water elsewhere may leave over any edge, or into the sea
  const inlets: Inlet[] = entries.map(({ at, catchment }) => {
    const c = cellAt(at[0], at[1], n, cell)
    let i = c % n, j = c / n | 0
    if (Math.min(i, n - 1 - i) < Math.min(j, n - 1 - j)) i = i < n / 2 ? 0 : n - 1; else j = j < n / 2 ? 0 : n - 1
    return { c: j * n + i, i, j, catchment, band: climate.band(0) }
  })
  const outlets = (water: Uint8Array) => {
    const o = new Uint8Array(N)
    for (let c = 0; c < N; c++) {
      const i = c % n, j = c / n | 0
      if (water[c] === 1 || (i === 0 || j === 0 || i === n - 1 || j === n - 1) && inlets.every(e => Math.hypot(i - e.i, j - e.j) * cell > 1500)) o[c] = 1
    }
    return o
  }
  let outlet = outlets(seaOf(h, n, s.coast))
  progress('Cutting valleys')
  incise(h, n, cell, outlet, 3, .0035)
  settle(h, n, outlet)
  progress('Washing slopes down')
  rain(h, n, Math.round(N * .35 * clamp(ref.P / 800, .3, 1.5)), new Rng(s.seed, 42, 0, 0), 3 + A / 4)

  progress('Finding where water goes')
  const water = seaOf(h, n, s.coast)
  outlet = outlets(water)
  const { fill, recv, order } = route(h, n, outlet)

  // hollows deep and large enough hold lakes; shallow ones are filled with sediment
  const lakeOf = new Int32Array(N).fill(-1), lakes: Lake[] = []
  for (let c0 = 0; c0 < N; c0++) {
    if (lakeOf[c0] !== -1 || fill[c0] - h[c0] < .3 || water[c0]) continue
    const cells = [c0]; lakeOf[c0] = -2
    let deep = 0
    for (let q = 0; q < cells.length; q++) {
      const c = cells[q], i = c % n, j = c / n | 0; deep = Math.max(deep, fill[c] - h[c])
      for (let d = 0; d < 8; d++) { const a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= n || b >= n) continue; const m = b * n + a; if (lakeOf[m] === -1 && fill[m] - h[m] >= .3 && fill[m] === fill[c]) { lakeOf[m] = -2; cells.push(m) } }
    }
    if (cells.length >= 40 && deep >= 2) { for (const c of cells) lakeOf[c] = lakes.length; lakes.push({ cells, level: fill[c0], inflow: 0, closed: false }) }
    else for (const c of cells) lakeOf[c] = -3
  }
  for (let c = 0; c < N; c++) { if (lakeOf[c] === -3) lakeOf[c] = -1; if (lakeOf[c] < 0 && !water[c] && fill[c] > h[c]) h[c] = fill[c] }

  progress('Letting it rain')
  // runoff from land; open water gains rain and loses what evaporates
  const flow = new Float32Array(N), toQ = area / 1000 / SEC_YEAR
  for (let c = 0; c < N; c++) { if (water[c] === 1) continue; const b = climate.band(fill[c]); flow[c] = (lakeOf[c] >= 0 ? b.P - b.PET : b.R) * toQ }
  // the large rivers bring water from catchments beyond the map, where they enter it
  for (const e of inlets) { e.band = climate.band(h[e.c] + catchmentRise); flow[e.c] += Math.max(0, e.band.R) * e.catchment * 1e6 / 1000 / SEC_YEAR }
  // a lake passes on what is left after evaporation; one that loses more than it gets has no outflow
  for (let k = N - 1; k >= 0; k--) {
    const c = order[k], r = recv[c], l = lakeOf[c]
    if (l >= 0 && (r < 0 || lakeOf[r] !== l)) { lakes[l].inflow += flow[c]; if (flow[c] <= 0) flow[c] = 0 }
    if (r >= 0) flow[r] += flow[c]
  }
  // a closed lake shrinks until evaporation matches what flows in
  for (const lake of lakes) {
    lake.closed = lake.inflow <= 0
    if (!lake.closed) { for (const c of lake.cells) water[c] = 2; continue }
    const b = climate.band(lake.level), loss = (b.PET - b.P) * toQ
    let gain = 0
    for (const c of lake.cells) for (let d = 0; d < 8; d++) {
      const i = c % n + DI[d], j = (c / n | 0) + DJ[d]; if (i < 0 || j < 0 || i >= n || j >= n) continue
      const m = j * n + i; if (lakeOf[m] < 0 && recv[m] === c) gain += Math.max(0, flow[m])
    }
    const keep = loss > 0 ? Math.floor(gain / loss) : lake.cells.length
    const sorted = lake.cells.slice().sort((a, b) => h[a] - h[b] || a - b)
    lake.cells = sorted.slice(0, keep)
    if (keep >= 20) { lake.level = h[sorted[keep - 1]]; for (const c of lake.cells) water[c] = 2 } else lake.cells = []
    for (const c of sorted.slice(keep)) lakeOf[c] = -4
  }

  progress('Tracing rivers')
  const rivers = traceRivers(n, cell, recv, order, flow, lakeOf, water, fill, lakes)
  if (lobe) delta(rivers, n, cell, h, water, flow, lobe, seaward, new Rng(s.seed, 43, 0, 0))
  const level = new Float32Array(N).fill(NaN)
  for (let c = 0; c < N; c++) if (water[c] === 1) level[c] = 0; else if (water[c] === 2) level[c] = lakes[lakeOf[c]].level
  carve(h, n, cell, rivers, level, water)

  progress('Growing forests')
  const bold = boldness(n, h, water)
  const { biome, trees, species } = vegetate(s, n, cell, h, climate, water, level, lakeOf, order, recv, bold)

  // the main river: the largest flow in the starting area, or near it
  let best = -1
  for (let c = 0; c < N; c++) if (water[c] === 3 && Math.abs(-WORLD / 2 + (c % n) * cell) < START && Math.abs(-WORLD / 2 + (c / n | 0) * cell) < START && (best < 0 || flow[c] > flow[best])) best = c
  if (best < 0) for (let c = 0; c < N; c++) if (water[c] === 3 && Math.abs(-WORLD / 2 + (c % n) * cell) < CITY / 2 && Math.abs(-WORLD / 2 + (c / n | 0) * cell) < CITY / 2 && (best < 0 || flow[c] > flow[best])) best = c
  const river = best < 0 ? null : regime(best, n, cell, recv, h, climate, flow[best], inlets)

  const stats = summary(n, cell, h, water, trees, lakes)
  return { setup: s, n, cell, climate, height: h, level, water, flow, biome, trees, species, bold, lakes: lakes.filter(l => l.cells.length), rivers, river, stats: { ...stats, ms: performance.now() - t0 } }
}

export const cellAt = (x: number, z: number, n: number, cell: number) =>
  clamp(Math.round((z + WORLD / 2) / cell), 0, n - 1) * n + clamp(Math.round((x + WORLD / 2) / cell), 0, n - 1)

/** Follows every river from its mouth upstream. The larger branch carries on, each smaller one starts its own line; lakes interrupt them. */
const traceRivers = (n: number, cell: number, recv: Int32Array, order: Int32Array, flow: Float32Array, lakeOf: Int32Array, water: Uint8Array, fill: Float32Array, lakes: Lake[]) => {
  const N = n * n, start = new Int32Array(N + 1), donors = new Int32Array(N)
  for (let c = 0; c < N; c++) if (recv[c] >= 0) start[recv[c] + 1]++
  for (let c = 0; c < N; c++) start[c + 1] += start[c]
  const put = start.slice()
  for (const c of order) if (recv[c] >= 0) donors[put[recv[c]]++] = c
  const lines: number[][] = [], stack: [number, number][] = []
  const inLake = (c: number) => lakeOf[c] >= 0 || lakeOf[c] === -4
  for (let c = 0; c < N; c++) {
    if (flow[c] < QMIN || water[c] || inLake(c)) continue
    const r = recv[c]
    if (r < 0) { lines.push([]); stack.push([c, lines.length - 1]) }
    else if (water[r] === 1) { lines.push([r]); stack.push([c, lines.length - 1]) }
  }
  for (const l of lakes) if (l.closed && l.cells.length) stack.push([l.cells[0], -1])
  // closed lakes that dried out entirely: start at their lowest cell
  for (let c = 0; c < N; c++) if (lakeOf[c] === -4 && (recv[c] < 0 || lakeOf[recv[c]] !== -4)) stack.push([c, -1])
  const seen = new Uint8Array(N)
  while (stack.length) {
    const [c, line] = stack.pop()!
    if (seen[c]) continue
    seen[c] = 1
    const up: number[] = []
    for (let k = start[c]; k < start[c + 1]; k++) { const d = donors[k]; if (inLake(d) || flow[d] >= QMIN) up.push(d) }
    if (inLake(c)) {
      for (const d of up) if (inLake(d)) stack.push([d, -1]); else { lines.push([c]); stack.push([d, lines.length - 1]) }
      continue
    }
    lines[line].push(c)
    if (!inLake(c) && water[c] === 0) water[c] = 3
    up.sort((a, b) => flow[b] - flow[a] || a - b)
    up.forEach((d, k) => {
      if (inLake(d)) { if (k === 0) { lines[line].push(d); stack.push([d, -1]) } else { lines.push([c, d]); stack.push([d, -1]) } }
      else if (k === 0) stack.push([d, line])
      else { lines.push([c]); stack.push([d, lines.length - 1]) }
    })
  }
  return lines.filter(l => l.length > 2).map(l => {
    l.reverse()
    let pts = l.map(c => {
      const surface = lakeOf[c] >= 0 && lakes[lakeOf[c]].cells.length ? lakes[lakeOf[c]].level : fill[c]
      return [-WORLD / 2 + (c % n) * cell, -WORLD / 2 + (c / n | 0) * cell, surface, riverWidth(Math.max(QMIN, flow[c]))]
    })
    // water never runs uphill
    for (let k = 1; k < pts.length; k++) pts[k][2] = Math.min(pts[k][2], pts[k - 1][2])
    for (let it = 0; it < 2; it++) {
      const out = [pts[0]]
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1]
        out.push(a.map((v, q) => v * .75 + b[q] * .25), a.map((v, q) => v * .25 + b[q] * .75))
      }
      out.push(pts[pts.length - 1]); pts = out
    }
    return Float32Array.from(pts.flat())
  })
}

/** The largest river splits into arms on the land it has built out into the sea. */
const delta = (rivers: Float32Array[], n: number, cell: number, h: Float32Array, water: Uint8Array, flow: Float32Array, lobe: number, sea: readonly [number, number], r: Rng) => {
  const at = (x: number, z: number) => cellAt(x, z, n, cell), mouths = rivers.filter(p => water[at(p[p.length - 4], p[p.length - 3])] === 1)
  if (!mouths.length) return
  const main = mouths.reduce((a, b) => b[b.length - 1] > a[a.length - 1] ? b : a), wide = main[main.length - 1]
  if (wide < 12) return
  // where it splits
  let k = main.length - 4, way = 0
  while (k > 8 && way < lobe * 1.5 + 250) { way += Math.hypot(main[k] - main[k - 4], main[k + 1] - main[k - 3]); k -= 4 }
  const x0 = main[k], z0 = main[k + 1], top = main[k + 2], heading = Math.atan2(sea[1], sea[0]), arms = wide > 30 ? [-1, 1, r.next() < .5 ? -.45 : .45] : [-1, 1]
  let left = 1
  for (const arm of arms) {
    const fan = arm * (.75 + .3 * r.next()), bends = r.next() * 6, share = (Math.abs(arm) < 1 ? .15 : .22) + .08 * r.next(), w = riverWidth(share * (wide / 5) ** 2), pts: number[] = [x0, z0, top, w]
    let x = x0, z = z0, surface = top, done = false
    for (let d = cell; d < lobe * 5 + 1500 && !done; d += cell) {
      // away from the main arm at first, then towards the sea
      const a = heading + fan * (1 - .75 * smoothstep(lobe * .5, lobe * 2 + 500, d)) + .35 * Math.sin(bends + d / 210)
      x += cell * Math.cos(a); z += cell * Math.sin(a)
      if (Math.max(Math.abs(x), Math.abs(z)) > WORLD / 2 - cell) break
      const c = at(x, z)
      if (water[c] === 2 || h[c] > top + 5) break
      surface = Math.min(surface, Math.max(.05, h[c] - .3)); pts.push(x, z, surface, w)
      done = water[c] === 1
    }
    // an arm that does not get to the sea is none
    if (!done) continue
    left -= share
    for (let q = 0; q < pts.length; q += 4) { const c = at(pts[q], pts[q + 1]); if (!water[c]) { water[c] = 3; flow[c] = Math.max(flow[c], share * (wide / 5) ** 2) } }
    rivers.push(Float32Array.from(pts))
  }
  for (; k < main.length; k += 4) main[k + 3] = riverWidth(left * (main[k + 3] / 5) ** 2)
}

/** Rivers dig a bed below their surface; banks next to them come down to a little above it. */
const carve = (h: Float32Array, n: number, cell: number, rivers: Float32Array[], level: Float32Array, water: Uint8Array) => {
  for (const p of rivers) for (let k = 0; k < p.length; k += 4) {
    const x = p[k], z = p[k + 1], surface = p[k + 2], w = p[k + 3], rw = Math.max(w / 2, cell * .6), depth = riverDepth((w / 5) ** 2)
    const reach = rw + 2.5 * cell, i0 = Math.round((x + WORLD / 2) / cell), j0 = Math.round((z + WORLD / 2) / cell), R = Math.ceil(reach / cell)
    for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
      if (i < 0 || j < 0 || i >= n || j >= n) continue
      const c = j * n + i
      if (water[c] === 1 || water[c] === 2) continue
      const d = Math.hypot(-WORLD / 2 + i * cell - x, -WORLD / 2 + j * cell - z)
      if (d > reach) continue
      const target = d < rw ? surface - .3 - depth * (1 - .6 * (d / rw) ** 2) : surface + .3 + (d - rw) * .35
      if (h[c] > target) h[c] = target
      if (d < rw && (Number.isNaN(level[c]) || level[c] < surface)) level[c] = surface
    }
  }
}

/** how far from the sea sand lies on a flat shore, in cells; a shore is steep if the ground this near to the sea rises by more than STEEPLY metres */
const BEACH = 4, STEEPLY = 6
const boldness = (n: number, h: Float32Array, water: Uint8Array) => {
  const sea = near(n, c => water[c] === 1, BEACH + 1), land = near(n, c => water[c] !== 1, BEACH + 1), out = new Uint8Array(n * n), R = BEACH
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = j * n + i
    if ((water[c] === 1 ? land : sea)[c] > BEACH + 1) continue
    let top = 0
    for (let b = Math.max(0, j - R); b <= Math.min(n - 1, j + R); b++) for (let a = Math.max(0, i - R); a <= Math.min(n - 1, i + R); a++) { const m = b * n + a; if (sea[m] <= BEACH && (a - i) ** 2 + (b - j) ** 2 <= R * R) top = Math.max(top, h[m]) }
    if (top > STEEPLY) out[c] = 1
  }
  return out
}

/** Plants grow where the climate at that height, the slope and the water nearby let them. */
const vegetate = (s: Setup, n: number, cell: number, h: Float32Array, climate: Climate, water: Uint8Array, level: Float32Array, lakeOf: Int32Array, order: Int32Array, recv: Int32Array, bold: Uint8Array) => {
  const N = n * n, biome = new Uint8Array(N), trees = new Float32Array(N), species = new Uint8Array(N)
  const acc = accumulate(order, recv)
  const sea = near(n, c => water[c] === 1, 6), wet = near(n, c => water[c] >= 2, 6)
  const kO = key(s.seed, 20), kO2 = key(s.seed, 21), dry = new Map<Band, boolean>()
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = j * n + i
    if (water[c] === 1) { biome[c] = BIOME.SEA; continue }
    if (water[c] === 2) { biome[c] = BIOME.LAKE; continue }
    const slope = slopeAt(h, n, cell, i, j), b = climate.band(h[c]), ai = b.P / Math.max(1, b.PET)
    const x = -WORLD / 2 + i * cell, z = -WORLD / 2 + j * cell
    const twi = Math.log(acc[c]) - Math.log(Math.max(slope, .002))
    let drySummer = dry.get(b)
    if (drySummer === undefined) { let k = 0; for (let m = 0; m < 12; m++) if (b.p[m] < b.pet[m] * .35) k++; drySummer = b.cold > 0 && k >= 3; dry.set(b, drySummer) }
    const open = fbm(kO, x / 1100, z / 1100, 4) + .3 * noise(kO2, x / 260, z / 260)
    const patch = smoothstep(-.65, -.15, open)
    const byWater = wet[c] <= 2 && slope < .25
    let bio: number, d = 0, sp = 1
    if (lakeOf[c] === -4) { bio = ai < .6 ? BIOME.SALT : BIOME.MARSH; d = ai < .6 ? 0 : .1; sp = 3 }
    else if (water[c] === 3) bio = BIOME.RIVER
    else if (b.warm < 1.5) bio = slope > 1.1 ? BIOME.ROCK : BIOME.ICE
    else if (sea[c] <= BEACH && !bold[c]) bio = BIOME.SAND
    else if (slope > 1.05) bio = BIOME.ROCK
    else if (b.warm < 10) { bio = slope > .75 ? BIOME.ROCK : BIOME.TUNDRA; d = .04 * patch; sp = 3 }
    else if (twi > 12 && slope < .02 && ai > .8 && wet[c] <= 4) { bio = BIOME.MARSH; d = .12 * patch; sp = 3 }
    else if (ai < .1) { bio = slope > .35 ? BIOME.ROCK : BIOME.DESERT; if (byWater) { d = .45; sp = b.cold > 10 ? 2 : 1 } }
    else if (ai < .32) { bio = BIOME.STEPPE; d = byWater ? .6 : .02; sp = byWater ? (b.cold > 15 ? 2 : 1) : 3 }
    else if (b.cold >= 17) {
      // in the tropics the length of the dry season decides, as Thornthwaite underrates evaporation there
      let dry = 0; for (let m = 0; m < 12; m++) if (b.p[m] < 60) dry++
      if (dry <= 2) { bio = BIOME.RAINFOREST; d = .95 * (.6 + .4 * patch) }
      else if (dry <= 4) { bio = BIOME.BROADLEAF; d = .8 * patch }
      else if (dry <= 8) { bio = BIOME.SAVANNA; d = byWater ? .65 : .14 * patch; sp = byWater ? 1 : 2 }
      else { bio = BIOME.STEPPE; d = byWater ? .5 : .03; sp = 2 }
    } else if (drySummer && ai < 1) { bio = BIOME.SCRUB; d = byWater ? .6 : .35 * patch; sp = unit(c, s.seed, 3, 0) < .4 ? 1 : 3 }
    else if (ai < .6) { bio = BIOME.STEPPE; d = byWater ? .6 : .2 * patch; sp = 1 }
    else {
      // conifers take over where summers are short or winters hard, gradually
      const pine = Math.max(1 - smoothstep(12.5, 17, b.warm + .8 * noise(kO2, x / 1500, z / 1500)), 1 - smoothstep(-14, -4, b.cold))
      bio = pine > .75 ? BIOME.CONIFER : pine > .25 ? BIOME.MIXED : BIOME.BROADLEAF
      d = .9 * patch * smoothstep(10, 12.5, b.warm)
      sp = unit(c, s.seed, 3, 0) < pine ? 0 : 1
      if (d < .25) bio = BIOME.MEADOW
    }
    d *= 1 - smoothstep(.7, 1.05, slope)
    // nothing grows in water or in the surf
    if (!Number.isNaN(level[c]) || sea[c] <= 1) d = 0
    biome[c] = bio; trees[c] = d; species[c] = sp
  }
  return { biome, trees, species }
}

export const slopeAt = (h: Float32Array, n: number, cell: number, i: number, j: number) => {
  const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(n - 1, j + 1)
  const gx = (h[j * n + b] - h[j * n + a]) / ((b - a) * cell), gz = (h[d * n + i] - h[c * n + i]) / ((d - c) * cell)
  return Math.sqrt(gx * gx + gz * gz)
}

/** flow of the main river through the year, from the heights of its catchment */
const regime = (c0: number, n: number, cell: number, recv: Int32Array, h: Float32Array, climate: Climate, q: number, inlets: Inlet[]) => {
  const N = n * n, start = new Int32Array(N + 1), donors = new Int32Array(N)
  for (let c = 0; c < N; c++) if (recv[c] >= 0) start[recv[c] + 1]++
  for (let c = 0; c < N; c++) start[c + 1] += start[c]
  const put = start.slice()
  for (let c = 0; c < N; c++) if (recv[c] >= 0) donors[put[recv[c]]++] = c
  const monthly = new Array(12).fill(0), q2 = [c0], perMonth = cell * cell / 1000 / (SEC_YEAR / 12)
  let outside = 0
  for (let k = 0; k < q2.length; k++) {
    const c = q2[k], b = climate.band(h[c])
    for (const e of inlets) if (e.c === c && e.band.R > 0) { outside += e.catchment; for (let m = 0; m < 12; m++) monthly[m] += e.band.runoff[m] * e.catchment * 1e6 / 1000 / (SEC_YEAR / 12) }
    for (let m = 0; m < 12; m++) monthly[m] += b.runoff[m] * perMonth
    for (let d = start[c]; d < start[c + 1]; d++) q2.push(donors[d])
  }
  // scaled to the yearly mean found by routing, which also counts lakes
  const mean = monthly.reduce((s, x) => s + x, 0) / 12
  return { q, width: riverWidth(q), monthly: monthly.map(x => mean > 0 ? x * q / mean : 0), inflow: outside, catchment: q2.length * cell * cell / 1e6 + outside, x: -WORLD / 2 + (c0 % n) * cell, z: -WORLD / 2 + (c0 / n | 0) * cell }
}

const summary = (n: number, cell: number, h: Float32Array, water: Uint8Array, trees: Float32Array, lakes: Lake[]) => {
  const floor: number[] = []
  let low = Infinity, top = -Infinity, cLow = Infinity, cTop = -Infinity, land = 0, cityLand = 0, flat = 0, forest = 0, sea = 0
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = j * n + i, x = -WORLD / 2 + i * cell, z = -WORLD / 2 + j * cell
    if (water[c] === 1) { sea++; continue }
    land++; if (trees[c] > .4) forest++
    low = Math.min(low, h[c]); top = Math.max(top, h[c])
    if (Math.abs(x) < CITY / 2 && Math.abs(z) < CITY / 2) {
      cLow = Math.min(cLow, h[c]); cTop = Math.max(cTop, h[c]); cityLand++
      if (!water[c] && slopeAt(h, n, cell, i, j) < .12) flat++
    }
    if (Math.abs(x) < START / 2 && Math.abs(z) < START / 2 && !water[c]) floor.push(h[c])
  }
  floor.sort((a, b) => a - b)
  const N = n * n, lakeCells = lakes.reduce((s, l) => s + l.cells.length, 0)
  return { floor: floor[floor.length >> 1] ?? 0, low, top, cityRelief: cTop - cLow, buildable: flat / Math.max(1, cityLand), forest: forest / Math.max(1, land), sea: sea / N, lakes: lakes.filter(l => l.cells.length).length, lakeArea: lakeCells * cell * cell / 1e6 }
}

/** same setup, same land: a hash of every height to the centimetre */
export const fingerprint = (l: Land) => {
  let x = 0
  for (let c = 0; c < l.height.length; c += 7) x = hash(x, c, Math.round(l.height[c] * 100) | 0, l.biome[c])
  return x.toString(16)
}
