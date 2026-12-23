/** Smooth noise that comes out the same for the same key and place on every run. */
const mix = (h: number) => {
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35)
  return (h ^ h >>> 16) >>> 0
}
const D = Math.SQRT1_2
const GX = [1, -1, 0, 0, D, -D, D, -D], GY = [0, 0, 1, -1, D, D, -D, -D]
const corner = (k: number, i: number, j: number) => mix(k ^ Math.imul(i, 0x27d4eb2d) ^ Math.imul(j + 0x3c6ef372 | 0, 0x165667b1)) & 7

/** a key per city and purpose, so noise for hills never repeats noise for coasts */
export const key = (seed: number, purpose: number) => mix(Math.imul(seed, 0x9e3779b1) ^ mix(purpose + 0x5bd1e995 | 0)) | 0
export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/** gradient noise, about -1 to 1, one bump per unit */
export const noise = (k: number, x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  let g = corner(k, i, j); const a = GX[g] * fx + GY[g] * fy
  g = corner(k, i + 1, j); const b = GX[g] * (fx - 1) + GY[g] * fy
  g = corner(k, i, j + 1); const c = GX[g] * fx + GY[g] * (fy - 1)
  g = corner(k, i + 1, j + 1); const d = GX[g] * (fx - 1) + GY[g] * (fy - 1)
  const ab = a + (b - a) * u
  return (ab + (c + (d - c) * u - ab) * v) * 1.41
}

/** octaves of noise, each twice as fine and `gain` as strong, turned a little against each other; about -1 to 1 */
export const fbm = (k: number, x: number, y: number, octaves: number, gain = .5) => {
  let s = 0, a = 1, n = 0
  for (let o = 0; o < octaves; o++) {
    s += a * noise(k + Math.imul(o, 0x61c88647) | 0, x, y); n += a; a *= gain
    const t = x; x = x * 1.6 + y * 1.2 + 17.3; y = y * 1.6 - t * 1.2 + 3.1
  }
  return s / n * 1.6
}

/** sharp crests where the noise crosses zero, as on mountain ridges; 0 to about 1 */
export const ridged = (k: number, x: number, y: number, octaves: number) => {
  let s = 0, a = 1, n = 0, w = 1
  for (let o = 0; o < octaves; o++) {
    let r = 1 - Math.abs(noise(k + Math.imul(o, 0x61c88647) | 0, x, y))
    r *= r * w; w = clamp(r * 1.8, 0, 1)
    s += a * r; n += a; a *= .5
    const t = x; x = x * 1.6 + y * 1.2 + 17.3; y = y * 1.6 - t * 1.2 + 3.1
  }
  return s / n * 1.5
}
