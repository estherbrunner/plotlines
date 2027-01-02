import { BIOME, WORLD, near, slopeAt, type Land } from './terrain.ts'
import { noise, key, clamp, lerp, smoothstep } from './noise.ts'
import { unit } from './rng.ts'
import type { Band } from './climate.ts'
import { ACACIA, BIRCH, CYPRESS, FIR, GIANT, OAK, PALM, PINE, SHRUB } from './trees.ts'

type RGB = readonly [number, number, number]
/** ground of each land cover, where the soil is moist and where it has dried out */
const WET: RGB[] = [[112, 104, 82], [92, 88, 70], [232, 228, 215], [236, 241, 247], [126, 121, 113], [214, 198, 160], [118, 132, 84], [212, 178, 128], [140, 152, 86], [136, 138, 88], [118, 150, 64], [112, 138, 70], [86, 104, 56], [80, 98, 56], [74, 90, 55], [64, 96, 48], [88, 116, 76], [104, 110, 80]]
const DRY: RGB[] = [[112, 104, 82], [92, 88, 70], [232, 228, 215], [236, 241, 247], [126, 121, 113], [214, 198, 160], [152, 142, 100], [212, 178, 128], [198, 180, 122], [180, 162, 112], [206, 182, 112], [156, 154, 98], [96, 104, 60], [90, 98, 60], [80, 90, 58], [70, 96, 50], [130, 130, 90], [120, 116, 84]]
const ROCK: RGB = [126, 121, 113], SNOW: RGB = [243, 246, 251]
/** treetops seen from above: conifer, broadleaf in summer, savanna tree, shrub */
export const CANOPY: RGB[] = [[38, 62, 42], [72, 102, 48], [104, 118, 62], [98, 106, 66]]
const BARE: RGB = [112, 100, 88], AUTUMN: RGB = [158, 112, 52], SPRING: RGB = [118, 156, 70], JUNGLE: RGB = [40, 88, 38]

/** what broadleaf trees look like this month where the temperatures are `t`; evergreen where it never gets cold */
export const leaves = (t: ArrayLike<number>, m: number): RGB => {
  const cold = Math.min(...Array.from(t)), now = t[m], before = t[(m + 11) % 12]
  if (cold > 12) return CANOPY[1]
  if (now < 4) return BARE
  if (now < 11) return now < before ? AUTUMN : SPRING
  return CANOPY[1]
}

/** slope of every cell, kept for repainting; river banks count as gentle, so their cut shows no bare rock */
export const slopes = (l: Land) => {
  const { n } = l, s = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s[j * n + i] = slopeAt(l.height, n, l.cell, i, j)
  for (let c = 0; c < n * n; c++) if (l.water[c] === 3 || !Number.isNaN(l.level[c]) && l.water[c] !== 1) {
    const i = c % n, j = c / n | 0
    for (let b = Math.max(0, j - 2); b <= Math.min(n - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(n - 1, i + 2); a++) s[b * n + a] = Math.min(s[b * n + a], .5)
  }
  return s
}

/** colour of the land seen from above in a given month: ground, treetops, snow and bare rock */
export const paint = (l: Land, slope: Float32Array, m: number) => {
  const { n, cell, height: h, biome, trees, species, climate, bold } = l, out = new Uint8Array(n * n * 4), kV = key(l.setup.seed, 30), kD = key(l.setup.seed, 32)
  const leafOf = new Map<number, RGB>(), beach = l.stats.sea > 0 ? near(n, c => biome[c] === BIOME.SAND, 8) : undefined
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = j * n + i, bio = biome[c], b = climate.band(h[c]), s = slope[c], d = Math.min(1, trees[c] * 1.1)
    const x = -WORLD / 2 + i * cell, z = -WORLD / 2 + j * cell
    const wet = smoothstep(.15, .7, b.moist[m]), g0 = WET[bio], g1 = DRY[bio]
    let r = lerp(g1[0], g0[0], wet), g = lerp(g1[1], g0[1], wet), bl = lerp(g1[2], g0[2], wet)
    if (bio === BIOME.DESERT) {
      // sand in the hollows, gravel and dark stone on rises and slopes
      const stone = clamp(smoothstep(.04, .2, s) + .8 * noise(kD, x / 900, z / 900), 0, 1)
      r = lerp(r, 160, stone); g = lerp(g, 128, stone); bl = lerp(bl, 98, stone)
    }
    if (bio === BIOME.SEA || bio === BIOME.LAKE) { const deep = clamp(((Number.isNaN(l.level[c]) ? 0 : l.level[c]) - h[c]) / 25, 0, 1); r *= 1 - .6 * deep; g *= 1 - .5 * deep; bl *= 1 - .4 * deep }
    // a beach goes on under water until it is a few metres deep
    if (bio === BIOME.SEA && !bold[c] && beach![c] <= 8) { const sand = (1 - smoothstep(1, 6, -h[c])) * (1 - smoothstep(4, 8, beach![c])), q = WET[BIOME.SAND]; r = lerp(r, q[0], sand); g = lerp(g, q[1], sand); bl = lerp(bl, q[2], sand) }
    if (d > 0) {
      const sp = species[c]
      let top = CANOPY[sp]
      if (sp === 1) { if (bio === BIOME.RAINFOREST) top = JUNGLE; else { const z = b.z; let x = leafOf.get(z); if (!x) leafOf.set(z, x = leaves(b.t, m)); top = x } }
      r = lerp(r, top[0], d); g = lerp(g, top[1], d); bl = lerp(bl, top[2], d)
    }
    const rock = smoothstep(.75, 1.15, s) * (bio === BIOME.SEA || bio === BIOME.LAKE ? 0 : 1)
    r = lerp(r, ROCK[0], rock); g = lerp(g, ROCK[1], rock); bl = lerp(bl, ROCK[2], rock)
    const snow = bio === BIOME.ICE ? 1 : bio === BIOME.SEA || bio === BIOME.LAKE ? 0 : smoothstep(2, 40, b.snow[m]) * (1 - smoothstep(.8, 1.4, s)) * (1 - .6 * d * (species[c] === 0 ? 1 : .5))
    r = lerp(r, SNOW[0], snow); g = lerp(g, SNOW[1], snow); bl = lerp(bl, SNOW[2], snow)
    const v = 1 + .07 * noise(kV, x / 180, z / 180) + .04 * (unit(c, 31, 0, 0) - .5)
    const o = c * 4
    out[o] = clamp(r * v, 0, 255); out[o + 1] = clamp(g * v, 0, 255); out[o + 2] = clamp(bl * v, 0, 255); out[o + 3] = 255
  }
  return out
}

/** flat water surfaces over every lake, one vertex per grid point */
export const lakeMesh = (l: Land) => {
  const { n, cell, water, level } = l, vid = new Int32Array(n * n).fill(-1), pos: number[] = [], idx: number[] = []
  const v = (c: number, y: number) => {
    if (vid[c] < 0) { vid[c] = pos.length / 3; pos.push(-WORLD / 2 + (c % n) * cell, y, -WORLD / 2 + (c / n | 0) * cell) }
    return vid[c]
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, q = [a, a + 1, a + n, a + n + 1]
    let y = -Infinity
    for (const c of q) if (water[c] === 2) y = Math.max(y, level[c])
    if (y === -Infinity) continue
    const [p, r, s, t] = q.map(c => v(c, y))
    idx.push(p, s, r, r, s, t)
  }
  return { pos: Float32Array.from(pos), index: Uint32Array.from(idx) }
}

/** ribbons along every river, as wide as its flow and a little above its surface */
export const riverMesh = (l: Land) => {
  const pos: number[] = [], idx: number[] = []
  for (const p of l.rivers) {
    const k = p.length / 4, first = pos.length / 3
    for (let a = 0; a < k; a++) {
      const b = Math.max(0, a - 1), c = Math.min(k - 1, a + 1)
      let tx = p[c * 4] - p[b * 4], tz = p[c * 4 + 1] - p[b * 4 + 1]
      const len = Math.hypot(tx, tz) || 1; tx /= len; tz /= len
      const w = Math.max(4, p[a * 4 + 3]) / 2, y = p[a * 4 + 2] + .15
      pos.push(p[a * 4] - tz * w, y, p[a * 4 + 1] + tx * w, p[a * 4] + tz * w, y, p[a * 4 + 1] - tx * w)
      if (a) { const o = first + (a - 1) * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3) }
    }
  }
  return { pos: Float32Array.from(pos), index: Uint32Array.from(idx) }
}

/** size of a block of trees that appear and disappear together, in cells */
export const CHUNK = 64

/** which tree stands for a species in a place, and how tall it grows there */
const kindOf = (sp: number, bio: number, b: Band, u: number): [number, number] => {
  if (sp === 0) return [FIR, b.warm < 15 ? 11 : 16]
  if (sp === 3) return [SHRUB, 2.4]
  if (bio === BIOME.DESERT || sp === 2 && bio === BIOME.STEPPE) return u < .8 ? [PALM, 10] : [ACACIA, 7]
  if (sp === 2) return [ACACIA, 8]
  if (bio === BIOME.RAINFOREST) return u < .8 ? [GIANT, 24] : [PALM, 12]
  if (bio === BIOME.SCRUB) return u < .5 ? [PINE, 11] : [CYPRESS, 12]
  if (b.cold >= 17) return u < .3 ? [PALM, 11] : [OAK, 13]
  if (b.cold > 5) return u < .12 ? [PALM, 9] : u < .35 ? [PINE, 12] : [OAK, 13]
  return u < (b.cold < -4 ? .5 : .15) || bio === BIOME.STEPPE ? [BIRCH, 12] : [OAK, 13]
}

/** One tree per cell at most, as likely as the cell is wooded, sorted into blocks: x, ground height, z, tree height; and its kind. */
export const plant = (l: Land) => {
  const { n, cell, height: h, trees, species, biome, climate, setup } = l, K = (n - 1) / CHUNK
  const data: number[] = [], kind: number[] = [], start = new Int32Array(K * K + 1)
  // rivers wind between the cells: no tree stands in the water or right at its edge
  const R = 32, W = Math.ceil(WORLD / R), reach: number[][] = Array.from({ length: W * W }, () => []), spot = (v: number) => clamp((v + WORLD / 2) / R | 0, 0, W - 1)
  for (const p of l.rivers) for (let k = 4; k < p.length; k += 4) {
    const wide = Math.max(4, p[k - 1], p[k + 3]) / 2 + 2, ax = p[k - 4], az = p[k - 3], bx = p[k], bz = p[k + 1]
    for (let j = spot(Math.min(az, bz) - wide); j <= spot(Math.max(az, bz) + wide); j++) for (let i = spot(Math.min(ax, bx) - wide); i <= spot(Math.max(ax, bx) + wide); i++) reach[j * W + i].push(ax, az, bx, bz, wide)
  }
  const wet = (x: number, z: number) => {
    const r = reach[spot(z) * W + spot(x)]
    for (let k = 0; k < r.length; k += 5) { const dx = r[k + 2] - r[k], dz = r[k + 3] - r[k + 1], a = clamp(((x - r[k]) * dx + (z - r[k + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(r[k] + a * dx - x, r[k + 1] + a * dz - z) < r[k + 4]) return true }
    return false
  }
  for (let cj = 0; cj < K; cj++) for (let ci = 0; ci < K; ci++) {
    start[cj * K + ci] = kind.length
    for (let j = cj * CHUNK; j < (cj + 1) * CHUNK; j++) for (let i = ci * CHUNK; i < (ci + 1) * CHUNK; i++) {
      const c = j * n + i
      if (unit(c, setup.seed, 9, 0) >= trees[c]) continue
      const sp = species[c], u = unit(c, setup.seed, 10, 0), fx = unit(c, setup.seed, 11, 0), fz = unit(c, setup.seed, 12, 0)
      const b0 = climate.band(h[c]), warm = b0.warm, [what, tall] = kindOf(sp, biome[c], b0, unit(c, setup.seed, 13, 0))
      const x = clamp(i + fx - .5, 0, n - 1), z = clamp(j + fz - .5, 0, n - 1), i0 = Math.min(n - 2, x | 0), j0 = Math.min(n - 2, z | 0), a = x - i0, b = z - j0
      if (wet(-WORLD / 2 + x * cell, -WORLD / 2 + z * cell)) continue
      const y = h[j0 * n + i0] * (1 - a) * (1 - b) + h[j0 * n + i0 + 1] * a * (1 - b) + h[(j0 + 1) * n + i0] * (1 - a) * b + h[(j0 + 1) * n + i0 + 1] * a * b
      data.push(-WORLD / 2 + x * cell, y, -WORLD / 2 + z * cell, Math.max(1.5, tall * (.7 + .6 * u) * (.25 + .75 * smoothstep(9, 12.5, warm))))
      kind.push(what)
    }
  }
  start[K * K] = kind.length
  return { data: Float32Array.from(data), kind: Uint8Array.from(kind), start }
}
