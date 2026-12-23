import { WORLD, type Land } from './terrain.ts'
import { clamp } from './noise.ts'

/** What the simulation knows about the land. Coordinates are the city's: metres from the corner of its region, y to the south. */
export interface Ground {
  height(x: number, y: number): number
  /** depth of water, 0 on dry land */
  depth(x: number, y: number): number
  /** rise per metre, averaged over about a building plot */
  slope(x: number, y: number): number
  /** share of the ground under trees */
  woods(x: number, y: number): number
}

/** The land as the city sees it; `size` is the width of the city's region, which lies in the middle of the world. */
export const groundOf = (l: Land, size: number): Ground => {
  const { n, cell, height, level, trees } = l, shift = (WORLD - size) / 2
  const at = (x: number, y: number) => {
    const u = clamp((x + shift) / cell, 0, n - 1.001), v = clamp((y + shift) / cell, 0, n - 1.001)
    return [u | 0, v | 0, u % 1, v % 1]
  }
  const mix = (a: Float32Array, x: number, y: number) => {
    const [i, j, s, t] = at(x, y), c = j * n + i
    return (a[c] * (1 - s) + a[c + 1] * s) * (1 - t) + (a[c + n] * (1 - s) + a[c + n + 1] * s) * t
  }
  const height_ = (x: number, y: number) => mix(height, x, y), D = 15
  return {
    height: height_,
    depth: (x, y) => {
      const [i, j, s, t] = at(x, y), c = (j + Math.round(t)) * n + i + Math.round(s)
      return Number.isNaN(level[c]) ? 0 : Math.max(0, level[c] - height[c])
    },
    slope: (x, y) => Math.hypot(height_(x + D, y) - height_(x - D, y), height_(x, y + D) - height_(x, y - D)) / (2 * D),
    woods: (x, y) => clamp(mix(trees, x, y), 0, 1),
  }
}
