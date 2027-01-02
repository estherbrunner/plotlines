import { WORLD, cellAt, defaultSetup, makeLand, type Land } from './terrain.ts'
import { clamp } from './noise.ts'

/** What the simulation knows about the land. Coordinates are the city's: metres from the corner of its region, y to the south. */
export interface Ground {
  height(x: number, y: number): number
  /** metres to the nearest water as it is drawn, 0 on water, at most 60 */
  shore(x: number, y: number): number
  /** a lake or the sea, anywhere in the world: also beyond the city's region, where `shore` knows nothing */
  lake(x: number, y: number): boolean
  /** water that does not flow, unless the place is dry or at a river; a lake without an outflow is salty */
  still(x: number, y: number): 'sea' | 'lake' | 'salt' | undefined
  /** the middle lines of all rivers in the world, from the source down: x, y, width, x, y, width… */
  rivers: Float32Array[]
  /** the shore within reach of the tide, which stays free of streets and buildings: 60 m from the sea, 15 m where the ground rises steeply */
  tidal(x: number, y: number): boolean
  /** rise per metre, averaged over about a building plot */
  slope(x: number, y: number): number
  /** share of the ground under trees */
  woods(x: number, y: number): number
}

/** The land as the city sees it; `size` is the width of the city's region, which lies in the middle of the world. */
export const groundOf = (l: Land, size: number): Ground => {
  const { n, cell, height, trees, bold } = l, shift = (WORLD - size) / 2
  const at = (x: number, y: number) => {
    const u = clamp((x + shift) / cell, 0, n - 1.001), v = clamp((y + shift) / cell, 0, n - 1.001)
    return [u | 0, v | 0, u % 1, v % 1]
  }
  const mix = (a: Float32Array, x: number, y: number) => {
    const [i, j, s, t] = at(x, y), c = j * n + i
    return (a[c] * (1 - s) + a[c + 1] * s) * (1 - t) + (a[c + n] * (1 - s) + a[c + n + 1] * s) * t
  }
  const height_ = (x: number, y: number) => mix(height, x, y), D = 15
  const W = Math.ceil(size / FINE), near = shores(l, W, shift, height_), coast = l.water.includes(1) ? seaside(l, W, shift, height_) : undefined
  const cell_ = (x: number, y: number) => clamp(y / FINE | 0, 0, W - 1) * W + clamp(x / FINE | 0, 0, W - 1)
  const salty = new Set(l.lakes.filter(k => k.closed).flatMap(k => k.cells))
  return {
    height: height_,
    still: (x, y) => { const k = cellAt(x + shift - WORLD / 2, y + shift - WORLD / 2, n, cell), w = l.water[k]; return (w === 1 || w === 2) && height_(x, y) < l.level[k] ? w === 1 ? 'sea' : salty.has(k) ? 'salt' : 'lake' : undefined },
    shore: (x, y) => near[cell_(x, y)] / 4,
    lake: (x, y) => { const k = cellAt(x + shift - WORLD / 2, y + shift - WORLD / 2, n, cell), w = l.water[k]; return (w === 1 || w === 2) && height_(x, y) < l.level[k] },
    rivers: l.rivers.map(p => p.filter((_, k) => k % 4 !== 2).map((v, k) => k % 3 < 2 ? v + WORLD / 2 - shift : v)),
    tidal: (x, y) => !!coast && coast[cell_(x, y)] < (bold[cellAt(x + shift - WORLD / 2, y + shift - WORLD / 2, n, cell)] ? STEEP : FLAT),
    slope: (x, y) => Math.hypot(height_(x + D, y) - height_(x - D, y), height_(x, y + D) - height_(x, y - D)) / (2 * D),
    woods: (x, y) => clamp(mix(trees, x, y), 0, 1),
  }
}

/** land for measurements where the terrain should matter little: gentle hills, no sea */
export const gentle = (seed: number, size: number) => groundOf(makeLand({ ...defaultSetup(), seed, relief: .2 }), size)

/** metres from the sea that stay free, on flat and on steep shores */
const FLAT = 60, STEEP = 15
/** width of a cell when looking for the water's edge, in metres */
const FINE = 3

/** For every fine cell of the region, the distance to rivers, lakes and the sea in quarter metres. The land's own grid is too coarse: a brook runs through between its points. */
const shores = ({ n, cell, water, level, rivers }: Land, W: number, shift: number, height: (x: number, y: number) => number) => {
  const d = new Uint8Array(W * W).fill(240)
  // lakes and the sea reach as far as their level lies above the ground
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + .5) * FINE, y = (j + .5) * FINE, c = ((y + shift) / cell | 0) * n + ((x + shift) / cell | 0)
    let top = -Infinity
    for (const k of [c, c + 1, c + n, c + n + 1]) if (water[k] === 1 || water[k] === 2) top = Math.max(top, level[k])
    if (top > -Infinity && height(x, y) < top) d[j * W + i] = 0
  }
  const corner = WORLD / 2 - shift
  for (const p of rivers) for (let k = 0; k + 7 < p.length; k += 4) {
    const ax = p[k] + corner, ay = p[k + 1] + corner, bx = p[k + 4] + corner, by = p[k + 5] + corner, steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 2) || 1
    for (let q = 0; q <= steps; q++) {
      const t = q / steps, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, w = Math.max(4, p[k + 3] + (p[k + 7] - p[k + 3]) * t) / 2, R = Math.ceil(w / FINE), ci = Math.floor(x / FINE), cj = Math.floor(y / FINE)
      for (let j = Math.max(0, cj - R); j <= Math.min(W - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(W - 1, ci + R); i++) if (i === ci && j === cj || Math.hypot((i + .5) * FINE - x, (j + .5) * FINE - y) <= w) d[j * W + i] = 0
    }
  }
  return widen(d, W, FINE * 4)
}

/** the distance to the sea alone, in metres */
const seaside = ({ n, cell, water, level }: Land, W: number, shift: number, height: (x: number, y: number) => number) => {
  const d = new Uint8Array(W * W).fill(240)
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + .5) * FINE, y = (j + .5) * FINE, c = ((y + shift) / cell | 0) * n + ((x + shift) / cell | 0)
    for (const k of [c, c + 1, c + n, c + n + 1]) if (water[k] === 1 && height(x, y) < level[k]) d[j * W + i] = 0
  }
  return widen(d, W, FINE)
}

/** fills in the distance to the nearest cell that is 0; `side` is the width of a cell in the unit of the distances */
const widen = (d: Uint8Array, W: number, side: number) => {
  const across = Math.round(side * Math.SQRT2), spread = (c: number, i: number, back: number) => {
    let m = Math.min(d[c], d[c - back * W] + side)
    if (i > 0) m = Math.min(m, d[c - back * W - 1] + across, back > 0 ? d[c - 1] + side : 255)
    if (i < W - 1) m = Math.min(m, d[c - back * W + 1] + across, back < 0 ? d[c + 1] + side : 255)
    d[c] = m
  }
  for (let j = 1; j < W; j++) for (let i = 0; i < W; i++) spread(j * W + i, i, 1)
  for (let j = W - 2; j >= 0; j--) for (let i = W - 1; i >= 0; i--) spread(j * W + i, i, -1)
  return d
}
