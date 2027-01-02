/** Parks: trails that lead from the street and from plot to plot, around ponds, fountains, playgrounds and meadows, whichever the park is large enough for. They follow the ground. */
import { CONCRETE, GRASS, GRAVEL, PAVING, PLAIN, WATER, WOOD, rgb, type Rgb, type V3 } from './kit.ts'
import { unit } from './rng.ts'
import { GREENS, LAWN, LINE, SLABS, STONE, clamp, darker, type Lot, type Pattern } from './patterns.ts'

type P = [number, number]
type Feature = 'fountain' | 'pond' | 'play' | 'ball' | 'garden' | 'meadow'
/** what a pocket park, a neighbourhood park and a city park have, the first on the largest plot */
const HAS: Feature[][] = [['garden', 'play'], ['pond', 'play', 'fountain', 'meadow', 'garden', 'meadow'], ['pond', 'play', 'fountain', 'ball', 'garden', 'meadow', 'play', 'meadow']]
/** the strip that joins a plot to the land around it lies a little higher than the lawn, and trails lead over it */
const EDGE = .04
/** from this width and depth on, a plot holds more than one thing */
const LARGE = 58
const TRAIL = rgb(0xc4b48f), PLANK = rgb(0xa98a63), DUNE = rgb(0xd8c596), BED = rgb(0x5d4a38), POND = rgb(0x2f5a5c), SAND = rgb(0xd9c08a), MEADOW = rgb(0x7f8a4e), RUBBER = [0xc8683a, 0x3f8a7a, 0xd6a33c, 0x4a7fa5].map(rgb), PAINTS = [0xd23b30, 0x2f6d94, 0xd99a2b, 0x3f7f57].map(rgb), COURTS = [0x2f6d94, 0xa9543c, 0x3f7f57].map(rgb), DARK_GREEN = rgb(0x3d5445)

/** one plot of a park, with its ways and what stands on it */
class Garden {
  lot: Lot; /** metres from the border within which trails lie that much higher */ rim = .5; trails: { pts: P[]; wide: number; planks?: boolean }[] = []; round: ((x: number, z: number, margin: number) => boolean)[] = []; level: number; later: (() => void)[] = []
  constructor(lot: Lot) { this.lot = lot; this.level = levelOf(lot.site.civic?.size ?? 1) }
  /** a place on the plot: from left to right along the street, and from the street to the back */
  at(a: number, b: number): P { const c = this.lot.corners; return [0, 1].map(k => (c[0][k] * (1 - a) + c[1][k] * a) * (1 - b) + (c[3][k] * (1 - a) + c[2][k] * a) * b) as P }
  /** how much the ground differs within a rectangle, and its height in the middle */
  lie(x: number, z: number, w: number, d: number) { const hs = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => this.lot.natural(x + i * w / 2, z + j * d / 2))); return { low: Math.min(...hs), high: Math.max(...hs), mid: hs[4] } }
  /** whether nothing is in the way there */
  clear(x: number, z: number, margin: number) { return this.lot.covers(x, z, margin) && !this.round.some(f => f(x, z, margin)) && !this.trails.some(t => t.pts.some((p, k) => k > 0 && near(p, t.pts[k - 1], x, z) < t.wide / 2 + margin)) }
  /** a way that follows the ground */
  trail(pts: P[], wide: number, planks = false) { this.trails.push({ pts, wide, planks }) }
  /** from one place to another with a gentle bend; `out`: the direction it sets off in */
  bend(a: P, b: P, out?: P): P[] {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.ceil(l / (this.lot.kit.far ? 5 : 1.6))), s = (this.lot.chance() - .5) * .35 * l
    const c: P = out ? [a[0] + out[0] * l * .5, a[1] + out[1] * l * .5] : [(a[0] + b[0]) / 2 - (b[1] - a[1]) / l * s, (a[1] + b[1]) / 2 + (b[0] - a[0]) / l * s]
    return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, u = 1 - t; return [0, 1].map(j => u * u * a[j] + 2 * u * t * c[j] + t * t * b[j]) as P })
  }
  draw() {
    const { lot } = this, { kit } = lot, put = (x: number, z: number, up: number): V3 => [x, lot.ground(x, z) + (lot.covers(x, z, this.rim) ? up : EDGE + up), z]
    const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    // in smaller pieces where the ground bends
    const piece = (q: P[], up: number, deep: number, planks?: boolean): void => {
      const v = q.map(([x, z]) => put(x, z, up)), m = q.map((a, k) => mid(a, q[(k + 1) % 4])), c = mid(m[0], m[2]), off = (p: P, ...k: number[]) => Math.abs(put(...p, up)[1] - k.reduce((s, j) => s + v[j][1], 0) / k.length)
      if (deep && Math.max(off(c, 0, 2), off(c, 1, 3), ...m.map((p, k) => off(p, k, (k + 1) % 4))) > .01) { q.forEach((a, k) => piece([0, 1, 2, 3].map(j => [a, m[k], c, m[(k + 3) % 4]][(j - k + 4) % 4]), up, deep - 1, planks)); return }
      kit.flat(v, planks ? WOOD : GRAVEL, planks ? PLANK : TRAIL)
    }
    this.trails.forEach(({ pts, wide, planks }, i) => {
      const up = .058 + i % 6 * .006, closed = Math.hypot(pts[0][0] - pts.at(-1)![0], pts[0][1] - pts.at(-1)![1]) < .01, n = pts.length
      const side = pts.map((_, k) => { const a = pts[k ? k - 1 : closed ? n - 2 : 0], b = pts[k < n - 1 ? k + 1 : closed ? 1 : k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * wide / 2, (b[0] - a[0]) / l * wide / 2] })
      for (let k = 0; k + 1 < n; k++) {
        const [a, b] = [pts[k], pts[k + 1]], [s, t] = [side[k], side[k + 1]]
        // across the slope the middle of the way may lie higher than its edges
        for (const [p, q] of [[-1, 0], [0, 1]]) piece([[a[0] + s[0] * q, a[1] + s[1] * q], [b[0] + t[0] * q, b[1] + t[1] * q], [b[0] + t[0] * p, b[1] + t[1] * p], [a[0] + s[0] * p, a[1] + s[1] * p]], up, kit.far ? 1 : 3, planks)
      }
    })
    for (const f of this.later) f()
  }
  /** a disc, or a ring, on the ground */
  disc(x: number, z: number, r: number, kind: number, tint: Rgb, up: number, inner = 0, y?: number) {
    const { lot } = this, n = lot.kit.far ? 12 : 28, p = (k: number, q: number): V3 => { const X = x + q * Math.cos(k / n * 6.2832), Z = z - q * Math.sin(k / n * 6.2832); return [X, (y ?? lot.ground(X, Z)) + up, Z] }
    for (let k = 0; k < n; k++) lot.kit.flat(inner ? [p(k, inner), p(k, r), p(k + 1, r), p(k + 1, inner)] : [p(0, 0), p(k, r), p(k + 1, r)], kind, tint)
  }
  /** benches and lamps beside the ways */
  furnish() {
    const { lot } = this, { kit } = lot
    if (kit.far) return
    let seats = 0
    for (const { pts, wide } of this.trails) {
      let run = 6 * lot.chance(), k = 0
      for (let i = 1; i + 1 < pts.length; i++) {
        const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); run += l
        if (run < 9 || !l) continue
        const s = k % 2 ? 1 : -1, off = wide / 2 + .7, x = a[0] - (b[1] - a[1]) / l * off * s, z = a[1] + (b[0] - a[0]) / l * off * s, nx = (b[1] - a[1]) / l * s, nz = -(b[0] - a[0]) / l * s
        if (!lot.covers(x, z, .8) || this.round.some(f => f(x, z, .6)) || this.trails.some(t => t.pts.some((p, j) => j > 0 && near(p, t.pts[j - 1], x, z) < t.wide / 2 + .35))) continue
        run = 0; k++
        const turn = Math.atan2(nx, nz)
        if (k % 3 === 2) kit.put('lamp', x, lot.ground(x, z), z, turn, undefined, .62)
        else if (seats++ < 40) { kit.put('bench', x, lot.ground(x, z), z, turn); if (k % 4 === 1) kit.put('bin', x + nz * 1.6, lot.ground(x + nz * 1.6, z - nx * 1.6), z - nx * 1.6, turn, DARK_GREEN, .7) }
        this.round.push((X, Z, m) => Math.hypot(X - x, Z - z) < 1 + m)
      }
    }
  }
  /** trees: many along the edges, few on the meadows */
  plant(open: (x: number, z: number) => number, area: number) {
    const { lot } = this, [x0, z0, x1, z1] = lot.span, w = x1 - x0, d = z1 - z0, most = Math.min(170, Math.round(area / 75)), stood: [number, number, number][] = [], kinds = [lot.pick(GREENS), lot.pick(GREENS), lot.pick(GREENS)]
    for (let k = 0, n = 0; k < most * 5 && n < most; k++) {
      const x = x0 + lot.chance() * w, z = z0 + lot.chance() * d, h = 7 + 8 * lot.chance() ** 1.3, r = h * .28
      if (lot.chance() > open(x, z) || !this.clear(x, z, Math.min(2.2, r * .6)) || stood.some(t => Math.hypot(t[0] - x, t[1] - z) < (t[2] + r) * .72)) continue
      stood.push([x, z, r]); n++
      lot.kit.put(`tree:${lot.chance() * 3 | 0}`, x, lot.ground(x, z) - .1, z, lot.chance() * 6, kinds[lot.chance() * 3 | 0], h)
    }
    if (!lot.kit.far) for (let k = 0; k < Math.min(60, area / 90); k++) { const x = x0 + lot.chance() * w, z = z0 + lot.chance() * d; if (lot.chance() < open(x, z) && this.clear(x, z, .7) && !stood.some(t => Math.hypot(t[0] - x, t[1] - z) < 1)) lot.kit.put(`bush:${k % 3}`, x, lot.ground(x, z), z, k, kinds[k % 3], 1 + .7 * lot.chance()) }
  }

  // ---------- what a park has ----------
  /** each takes a place around x, z that is w by d metres, and says whether it fits there */
  add(what: Feature, x: number, z: number, w: number, d: number): boolean { return { fountain: () => this.fountain(x, z, w, d), pond: () => this.pond(x, z, w, d), play: () => this.play(x, z, w, d), ball: () => this.ball(x, z, w, d), garden: () => this.garden(x, z, w, d), meadow: () => this.meadow(x, z, w, d) }[what]() }
  taken(x: number, z: number, r: number, s = r) { this.round.push((X, Z, m) => ((X - x) / (r + m)) ** 2 + ((Z - z) / (s + m)) ** 2 < 1) }
  box(x: number, z: number, w: number, d: number) { this.round.push((X, Z, m) => Math.abs(X - x) < w / 2 + m && Math.abs(Z - z) < d / 2 + m) }
  pond(x: number, z: number, w: number, d: number) {
    const { lot } = this, { kit } = lot, B = 1.45, rx = Math.min(w / 2 / B / 1.1, 34), rz = Math.min(d / 2 / B / 1.1, 26)
    if (Math.min(rx, rz) < 3) return this.fountain(x, z, w, d)
    const u = lot.chance() * 6, v = lot.chance() * 6, edge = (a: number) => 1 + .1 * Math.sin(2 * a + u) + .07 * Math.sin(3 * a + v), shore = (a: number, k: number): P => [x + rx * edge(a) * k * Math.cos(a), z + rz * edge(a) * k * Math.sin(a)]
    const hs = Array.from({ length: 24 }, (_, k) => shore(k / 24 * 6.2832, 1.02)).map(([X, Z]) => lot.natural(X, Z)), low = Math.min(...hs), top = Math.max(...hs), far = (X: number, Z: number) => { const a = Math.atan2((Z - z) / rz, (X - x) / rx); return Math.hypot((X - x) / rx, (Z - z) / rz) / edge(a) }
    if (top - low > Math.min(rx, rz) * .28) return this.fountain(x, z, w, d)
    const water = low - .22, bed = water - .5, W = rx * 1.2 * B, D = rz * 1.2 * B
    lot.pads.push({ x0: x - W, x1: x + W, z0: z - D, z1: z + D, h: (X, Z) => { const r = far(X, Z), n = lot.natural(X, Z); return r >= B ? n : r > 1 ? water + (n - water) * (r - 1) / (B - 1) : r > .86 ? bed + (water - bed) * (r - .86) / .14 : bed } })
    this.round.push((X, Z, m) => far(X, Z) < 1.12 + m / Math.min(rx, rz))
    const n = kit.far ? 14 : 40
    this.later.push(() => {
      for (let k = 0; k < n; k++) { const [a, b] = [shore(-k / n * 6.2832, 1.03), shore(-(k + 1) / n * 6.2832, 1.03)]; kit.flat([[x, water, z], [a[0], water, a[1]], [b[0], water, b[1]]], WATER, POND) }
      if (kit.far) return
      // reeds and stones along the shore, and a jetty
      const from = lot.chance() * 6.2832
      for (let k = 0, N = Math.round((rx + rz) * 1.6); k < N; k++) {
        const a = k / N * 6.2832, [X, Z] = shore(a, .97 + .1 * lot.chance()), off = Math.abs(((a - from) % 6.2832 + 9.4248) % 6.2832 - 3.1416)
        if (off < .5) continue
        if (Math.sin(a * 2 + v) > .1) kit.put('reeds', X, water - .1, Z, a * 3, undefined, .8 + .5 * lot.chance()); else if (k % 3 === 0) kit.put('stone', X, water - .05, Z, a * 5, undefined, .5 + .7 * lot.chance())
      }
      const [ax, az] = shore(from, 1.12), [bx, bz] = shore(from, .62), l = Math.hypot(ax - bx, az - bz)
      if (Math.min(rx, rz) > 5) kit.put(`jetty:${clamp(l, 2, 9).toFixed(0)}`, ax, water + .32, az, Math.atan2(bx - ax, bz - az))
    })
    return true
  }
  fountain(x: number, z: number, w: number, d: number) {
    const { lot } = this, { kit } = lot, s = Math.min(w, d), r = s > 20 ? 4 : s > 12 ? 3 : 2, R = Math.min(s / 2 - .4, r + 3.4), { low, high, mid } = this.lie(x, z, 2 * R, 2 * R)
    if (R < r + 1 || high - low > .9) return this.garden(x, z, w, d)
    // level under the basin, and gently to the ground around it
    lot.pads.push({ x0: x - R * 1.4, x1: x + R * 1.4, z0: z - R * 1.4, z1: z + R * 1.4, h: (X, Z) => { const q = Math.hypot(X - x, Z - z), n = lot.natural(X, Z); return q <= R ? mid : n + (mid - n) * clamp(1 - (q - R) / (R * .4), 0, 1) } })
    this.taken(x, z, R)
    this.later.push(() => {
      this.disc(x, z, R, PAVING, SLABS, .095); kit.put(`fountain:${r}`, x, mid + .09, z)
      if (kit.far) { this.disc(x, z, r, CONCRETE, STONE, .5, 0, mid); this.disc(x, z, r * .85, WATER, POND, .52, 0, mid) }
      if (R - r > 2) for (let k = 0; k < 6; k++) { const a = (k + .5) / 6 * 6.2832, q = R - .55; kit.put(k % 3 ? 'bench' : 'flowers:' + k % 4, x + q * Math.cos(a), mid + .09, z + q * Math.sin(a), Math.atan2(-Math.cos(a), -Math.sin(a))) }
    })
    return true
  }
  /** beds of flowers around a lawn or a tree */
  garden(x: number, z: number, w: number, d: number) {
    const { lot } = this, { kit } = lot, r = Math.min(7, Math.min(w, d) / 2 - .3)
    if (r < 1.6) return false
    this.taken(x, z, r + .2)
    this.later.push(() => {
      if (r > 3) { this.disc(x, z, r, GRAVEL, BED, .07, r - 1.1); kit.put('tree:0', x, lot.ground(x, z) - .1, z, 1, lot.pick(GREENS), 8 + r * .6) } else this.disc(x, z, r, GRAVEL, BED, .07)
      const q = r > 3 ? r - .55 : r * .55, n = Math.floor(6.2832 * q / 1.05)
      for (let k = 0; k < n; k++) { const a = k / n * 6.2832, X = x + q * Math.cos(a), Z = z + q * Math.sin(a); kit.put(`flowers:${(k * 3 / n | 0) % 4}`, X, lot.ground(X, Z) + .05, Z, Math.PI / 2 - a) }
    })
    return true
  }
  /** swings, a slide, a climbing frame and sand on soft ground */
  play(x: number, z: number, w: number, d: number) {
    const { lot } = this, { kit } = lot, [W, D] = ([[22, 15], [17, 12], [12, 10], [10, 8]] as P[]).find(([a, b]) => a <= w && b <= d) ?? [0, 0], { low, high, mid } = this.lie(x, z, W, D)
    if (!W || high - low > 1.3) return this.garden(x, z, w, d)
    const l = x - W / 2, b = z - D / 2, tint = lot.pick(RUBBER), y = mid + .06
    lot.level(l, b, l + W, b + D, mid); this.box(x, z, W, D)
    this.later.push(() => {
      lot.lay(PLAIN, tint, l, b, l + W, b + D, .06)
      if (kit.far) return
      this.disc(x + W * .12, z + D * .1, Math.min(3, D * .28), PLAIN, lot.pick(RUBBER), .09)
      kit.put('swing', l + 3, y, b + D - 2.4, 0, lot.pick(PAINTS)); kit.put('slide', l + W - 2, y, z, lot.chance() < .5 ? 0 : Math.PI, lot.pick(PAINTS))
      kit.box(l + 1, y, b + 1, l + 4.6, y + .3, b + 4, WOOD, rgb(0x9a7a55), PLAIN, SAND)
      if (W > 11) kit.put('climber', x + W * .12, y, z + D * .1, .3, lot.pick(PAINTS))
      if (W > 16) { kit.put('swing', l + 3, y, b + D * .45 + 1, 0, lot.pick(PAINTS)); kit.put('table', l + W - 5.5, y, b + 2, .4) }
      for (const X of [l + W * .3, l + W * .7]) kit.put('bench', X, y, b + .5, 0)
    })
    return true
  }
  /** a hard court for ball games */
  ball(x: number, z: number, w: number, d: number) {
    const { lot } = this, { kit } = lot, turned = d > w, [W, D] = ([[28, 15], [22, 12]] as P[]).map(([a, b]): P => turned ? [b, a] : [a, b]).find(([a, b]) => a + 1 <= w && b + 1 <= d) ?? [0, 0], { low, high, mid } = this.lie(x, z, W, D)
    if (!W || high - low > 1.8) return this.meadow(x, z, w, d)
    const l = x - W / 2, b = z - D / 2, y = mid + .06, tint = lot.pick(COURTS), t = .05
    lot.level(l, b, l + W, b + D, mid); this.box(x, z, W, D)
    this.later.push(() => {
      lot.lay(PLAIN, tint, l, b, l + W, b + D, .06)
      if (kit.far) return
      for (const [a, c, e, f] of [[l + 1, b + 1, l + W - 1, b + 1.1], [l + 1, b + D - 1.1, l + W - 1, b + D - 1], [l + 1, b + 1, l + 1.1, b + D - 1], [l + W - 1.1, b + 1, l + W - 1, b + D - 1], turned ? [l + 1, z - t, l + W - 1, z + t] : [x - t, b + 1, x + t, b + D - 1]]) lot.lay(PLAIN, LINE, a, c, e, f, .1)
      if (turned) { kit.put('hoop', x, y, b + .6, 0); kit.put('hoop', x, y, b + D - .6, Math.PI) } else { kit.put('hoop', l + .6, y, z, Math.PI / 2); kit.put('hoop', l + W - .6, y, z, -Math.PI / 2) }
    })
    return true
  }
  /** open grass to lie on, cut less often, with people's tables in the shade */
  meadow(x: number, z: number, w: number, d: number) {
    const { lot } = this, { kit } = lot, rx = w * .42, rz = d * .42
    if (Math.min(rx, rz) < 3) return this.garden(x, z, w, d)
    this.taken(x, z, rx, rz)
    this.later.push(() => {
      if (kit.far) return
      for (let k = 0; k < 3; k++) { const a = lot.chance() * 6.2832, X = x + rx * .8 * Math.cos(a), Z = z + rz * .8 * Math.sin(a); kit.put('table', X, lot.ground(X, Z), Z, a) }
      for (let k = 0; k < Math.min(26, rx * rz / 14); k++) { const a = lot.chance() * 6.2832, q = Math.sqrt(lot.chance()) * .9, X = x + rx * q * Math.cos(a), Z = z + rz * q * Math.sin(a); if (this.lot.holds(X, Z, 1)) kit.put(`flowers:${k % 4}`, X, lot.ground(X, Z) - .12, Z, a, darker(MEADOW, 1), .7) }
    })
    return true
  }
}
/** the class of a park with extensions */
const levelOf = (size: number) => size < .9 ? 0 : size < 1.9 ? 1 : 2
const near = (a: P, b: P, x: number, z: number) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) }

/** One plot of a park along the water, which lies behind it: a way that goes on in the next plot, with trees on the land side and a view to the other. Where it is wide, there is something to stop at. */
const stroll = (g: Garden, beach: boolean, W: number, D: number, part: number, width: number) => {
  const { lot } = g, { kit } = lot, wide = Math.min(width * 1.3, D * .5), to = .62, n = Math.max(2, Math.ceil(W / (kit.far ? 8 : 2.5)))
  // both ends at the same place of the sides the plots share, and round, for the way may turn there
  g.rim = 3; for (const k of [0, 1]) g.later.push(() => { const [x, z] = g.at(k, to); g.disc(x, z, wide / 2, beach ? WOOD : GRAVEL, beach ? PLANK : TRAIL, .058 + EDGE) })
  g.trail(Array.from({ length: n + 1 }, (_, k) => g.at(k / n, to)), wide, beach)
  const [fx, fz] = g.at(.5, 0), [bx, bz] = g.at(.5, 1), l = Math.hypot(bx - fx, bz - fz) || 1, deep = (x: number, z: number) => ((x - fx) * (bx - fx) + (z - fz) * (bz - fz)) / l / l
  const room = D * to - wide / 2 - 1.6, stop: Feature | undefined = part % 3 ? undefined : beach ? 'play' : (['play', 'garden', 'meadow'] as const)[part / 3 % 3]
  if (stop && room > 9) g.add(stop, ...g.at(.5, room / 2 / D), Math.min(24, W * .7), room)
  lot.lay(beach ? GRAVEL : GRASS, beach ? DUNE : LAWN, -500, -500, 500, 500, .03, kit.far ? 4 : 1.2)
  g.draw(); g.furnish()
  g.plant((x, z) => deep(x, z) > to ? .06 : beach ? .2 : .95, W * D * (beach ? .4 : 1.1))
  lot.finish(true)
}

export const park: Pattern = {
  name: 'Park', params: [{ key: 'trail', label: 'Width of a trail', min: 1.5, max: 4, step: .25, value: 2.25, unit: ' m' }],
  build(lot, set) {
    const g = new Garden(lot), { kit, corners: c } = lot, id = lot.site.civic, wide = set('trail'), size = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]), W = Math.min(size(c[0], c[1]), size(c[3], c[2])), D = Math.min(size(c[0], c[3]), size(c[1], c[2])), area = W * D, has = HAS[g.level], part = id?.part ?? 0, of = id?.of ?? 1, large = Math.min(W, D) >= LARGE
    // the plots share what the park has; one that stands alone has all of it
    const mine = of === 1 ? has : has.filter((_, i) => i % of === part), list: Feature[] = mine.length ? [...mine] : [part % 2 ? 'meadow' : 'garden']
    if (id?.walk) { stroll(g, id.walk === 4, W, D, part, wide); return }
    const [mx, mz] = g.at(.5, .5), ring = (a: number, b: number, k = 1): P => { const [x, z] = g.at(.5 + a * k, .5 + b * k); return [x, z] }
    // where people come in: from the street, and from the other plots of the park
    const doors: { at: P; out: P; /** where the way begins, at the border of the ground around the plot */ from: P }[] = []
    const door = (p: P, k: number) => { const [a, b] = [c[k], c[(k + 1) % 4]], l = size(a, b) || 1; let out: P = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; if (out[0] * (mx - a[0]) + out[1] * (mz - a[1]) < 0) out = [-out[0], -out[1]]; const far = lot.exit(p[0] + out[0] * .05, p[1] + out[1] * .05, -out[0], -out[1]); doors.push({ at: p, out, from: [p[0] - out[0] * far, p[1] - out[1] * far] }) }
    const n = W > 150 ? 3 : W > 70 ? 2 : 1; for (let k = 0; k < n; k++) door(g.at((k + .5) / n, 0), 0)
    const gates = lot.site.civic?.gates ?? []
    for (const [X, Z] of gates) { const x = X - kit.ox, z = Z - kit.oz, p: P = [x * kit.rx + z * kit.rz, x * kit.bx + z * kit.bz]; let e = 0; for (let k = 1; k < 4; k++) if (near(c[k], c[(k + 1) % 4], ...p) < near(c[e], c[(e + 1) % 4], ...p)) e = k; door(p, e) }

    const inner = (x: number) => clamp(x, 0, 1e3), steps = (r: number) => Math.max(12, Math.ceil(r * 6.2832 / (kit.far ? 5 : 1.6)))
    let loop: P[] | undefined, middle: P = [mx, mz]
    if (Math.min(W, D) >= 17) {
      const k = large ? .37 : .36, wave = lot.chance() * 6, flat = large ? .035 : .012, N = steps(Math.max(W, D) * k)
      loop = Array.from({ length: N + 1 }, (_, i) => { const a = i % N / N * 6.2832, q = 1 + flat * Math.sin(3 * a + wave); // rounder than a rectangle, fuller than an ellipse
        const co = Math.cos(a), si = Math.sin(a), e = .78, f = (v: number) => Math.sign(v) * Math.abs(v) ** e; return ring(f(co) * k * q, f(si) * k * q) })
      const iw = inner(2 * k * W * .97 - wide - 2), id = inner(2 * k * D * .97 - wide - 2)
      if (large) {
        // a place in the middle, ways that cross there, and something in each quarter
        const [hx, hz] = middle = g.at(.5 + .04 * (lot.chance() - .5), .5 + .04 * (lot.chance() - .5)), i = list.indexOf('fountain'), heart: Feature = i >= 0 ? 'fountain' : 'garden'
        if (i >= 0) list.splice(i, 1); else if (list.includes('garden')) list.splice(list.indexOf('garden'), 1)
        g.add(heart, hx, hz, 16, 16)
        const quarter = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => { const p = g.at(.5 + a * k * .5, .5 + b * k * .5), w = iw / 2 - wide - 4, d = id / 2 - wide - 4, y = g.lie(...p, w * .7, d * .7); return { p, w, d, off: y.high - y.low } }).sort((a, b) => a.off - b.off), order: Feature[] = ['pond', 'ball', 'play', 'meadow', 'garden']
        const want = [...list].sort((a, b) => order.indexOf(a) - order.indexOf(b)); while (want.length < 4) want.push('meadow')
        quarter.forEach((q, i) => g.add(want[i], ...q.p, q.w, q.d))
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const to = loop.reduce((x, y) => (y[0] - hx) * (a * (c[1][0] - c[0][0]) + b * (c[3][0] - c[0][0])) + (y[1] - hz) * (a * (c[1][1] - c[0][1]) + b * (c[3][1] - c[0][1])) > (x[0] - hx) * (a * (c[1][0] - c[0][0]) + b * (c[3][0] - c[0][0])) + (x[1] - hz) * (a * (c[1][1] - c[0][1]) + b * (c[3][1] - c[0][1])) ? y : x), l = size(to, middle), from: P = [hx + (to[0] - hx) / l * 5.5, hz + (to[1] - hz) / l * 5.5]; const way = g.bend(from, to); g.trail(way, wide * .8) }
      } else {
        const what = list[0]
        if (!g.add(what, mx, mz, iw, id)) g.garden(mx, mz, iw, id)
      }
      g.trail(loop, wide)
    } else {
      // a little round, if there is room for a way around the flowers
      let r = Math.min(W, D) / 2 - wide / 2 - .5
      const N = steps(r), round = () => Array.from({ length: N + 1 }, (_, i): P => { const a = i % N / N * 6.2832; return [mx + r * Math.cos(a), mz + r * Math.sin(a)] }), least = wide / 2 + 2.2
      while (r >= least && !round().every(([x, z]) => lot.holds(x, z, wide / 2 + .2))) r -= .4
      const s = r >= least ? 2 * r - wide - .4 : Math.min(W, D) - 2 * wide
      g.add(list[0] === 'play' && r < least ? 'play' : 'garden', mx, mz, s, s)
      if (r >= least) g.trail(loop = round(), wide)
    }
    for (const { at, out, from } of doors) {
      const to = loop ? loop.reduce((a, b) => size(at, b) + Math.abs((b[0] - at[0]) * out[1] - (b[1] - at[1]) * out[0]) * .8 < size(at, a) + Math.abs((a[0] - at[0]) * out[1] - (a[1] - at[1]) * out[0]) * .8 ? b : a) : [mx - (mx - at[0]) * .25, mz - (mz - at[1]) * .25] as P
      if (size(at, to) <= .5) continue
      // without a round it ends in front of what stands in the middle
      const way = [...size(at, from) > .3 ? [from] : [], ...g.bend(at, to, out)], stop = loop ? -1 : way.findIndex(([x, z]) => g.round.some(f => f(x, z, 0)))
      if (stop < 0 || stop > 1) g.trail(stop < 0 ? way : way.slice(0, stop), wide)
    }

    // fine enough where the ground bends that it never covers a trail
    lot.lay(GRASS, LAWN, -500, -500, 500, 500, .03, kit.far ? 4 : 1.2)
    g.draw()
    // a hedge towards the street and the neighbours, but not between the plots of the park
    if (!kit.far) {
      const leaves = lot.pick(GREENS), gap = (x: number, z: number) => doors.some(d => size(d.from, [x, z]) < wide / 2 + 1.1), shared = new Set(gates.length && !lot.site.yard ? doors.slice(n).map(d => { let e = 0; for (let k = 1; k < 4; k++) if (near(c[k], c[(k + 1) % 4], ...d.at) < near(c[e], c[(e + 1) % 4], ...d.at)) e = k; return e }) : [])
      for (let e = 0; e < 4; e++) if (!shared.has(e)) lot.along('hedge', 1, e, .5, leaves, gap)
    }
    g.furnish()
    const mid = large ? 1 : .6
    g.plant((x, z) => { const r = Math.min(1, Math.hypot((x - mx) / (W * .4), (z - mz) / (D * .4))); return (r > .85 ? 1 : .25 * mid) * (.55 + .9 * unit(x / 14 | 0, z / 14 | 0, lot.site.seed, 9)) }, area)
    lot.finish(true)
  },
}
