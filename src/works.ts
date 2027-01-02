/** Plants for water, power, waste and sewage, and bus depots: what each needs stands along a road through its ground, which stays as sloping as it is between them. */
import { ASPHALT, BRICK, CONCRETE, GLASS, GRASS, GRAVEL, METAL, PLAIN, PLASTER, SEAM, TILES, WATER, rgb, type Rgb, type V3 } from './kit.ts'
import { GREY, GREENROOF, Plot, hall, mass, type Box, type Look } from './civic.ts'
import { CLADDING, DARK_FRAME, LAWN, OLD_BRICK, TAR, clamp, darker, type Lot, type Pattern } from './patterns.ts'
import { basin, beam, dome, drum, heap, pool, turned } from './shapes.ts'

/** which of the three classes of its kind a plant belongs to */
export type Work = 'well' | 'waterworks' | 'lake' | 'coal' | 'gas' | 'solar' | 'landfill' | 'incinerator' | 'recycling' | 'ponds' | 'sewage' | 'biological'

const WHITE = rgb(0xf1f1ec), RED = rgb(0xb8322a), STEEL = rgb(0xb4babd), DARK = rgb(0x3d4348), SLAB = rgb(0xa9a59b), EARTH = rgb(0x7a6a50), CONCRETE_GREY = rgb(0xbdbab1), NAVY = rgb(0x18233c), FENCE = rgb(0x5d6b62)
const CLEAR = rgb(0x3f7f96), MURKY = rgb(0x5d6647), FOUL = rgb(0x574c36), TREATED = rgb(0x3f6a70)
/** metres over which the ground goes from the level of a building to where nature left it, and the width of the road */
const COLLAR = 7, ROAD = 6.5

type Draw = (b: Box, w: number, d: number) => void
/** The ground of a plant: a road from the gate, and things beside it, each on level ground of its own. First everything finds its place, then it is drawn. */
class Works extends Plot {
  private isles: { x0: number; z0: number; x1: number; z1: number; y: number }[] = []; private jobs: (() => void)[] = []; private base: number; gate: number; road: number; private last: number; private level?: (x: number, z: number) => number
  /** sizes there is no more room for */ private full = new Set<string>()
  constructor(lot: Lot) {
    super(lot)
    this.base = lot.kit.oy; lot.pads.length = 0
    // works behind other plots have a drive, and the gate is at its end
    const E = lot.edges.filter(e => e.side === 0), out = E.length ? E.reduce((a, e) => e.a[1] + e.b[1] > a.a[1] + a.b[1] ? e : a) : undefined, mid = out && out.l < 14 && (out.a[1] + out.b[1]) / 2 > this.street + 8 ? (out.a[0] + out.b[0]) / 2 : undefined
    this.gate = clamp(mid ?? (this.W > 110 ? 0 : this.side * (this.W / 2 - ROAD)), this.x0 + ROAD / 2, this.x1 - ROAD / 2)
    this.road = this.W > 110 ? clamp(this.gate, -this.W * .15, this.W * .15) : this.side * (this.W / 2 - ROAD / 2 - 1)
    if (this.W < 34) this.road = this.gate
    this.last = -this.D - Math.max(0, this.back - 6)
    if (this.D > 40) lot.take(this.road - ROAD / 2, this.last, this.road + ROAD / 2, 0)
    lot.take(Math.min(this.gate, this.road) - ROAD / 2, -ROAD, Math.max(this.gate, this.road) + ROAD / 2, 0); lot.take(this.gate - ROAD / 2, -ROAD, this.gate + ROAD / 2, 300)
  }
  /** Finds room for something in the first of these sizes that fits, `turn`: also the other way round, and draws it later on level ground. */
  put(sizes: [number, number][], draw: Draw, { front = false, turn = false, margin = 2.5, level = true }: { front?: boolean; turn?: boolean; margin?: number; level?: boolean } = {}) {
    for (const [w, d] of turn ? sizes.flatMap(([a, b]): [number, number][] => [[a, b], [b, a]]) : sizes) {
      const key = `${w} ${d} ${margin}`, s = this.full.has(key) ? undefined : this.spot(w, d, front, margin); if (!s) { this.full.add(key); continue }
      const [x, z] = s, b: Box = { x0: x, x1: x + w, z0: z - d, z1: z, f: 1 }, { lot } = this, { kit } = lot
      const hs = [0, .5, 1].flatMap(i => [0, .5, 1].map(j => lot.natural(x + w * i, z - d * j))), y = hs.reduce((s, h) => s + h, 0) / 9 + .1
      if (level) this.isles.push({ x0: x - 1, x1: x + w + 1, z0: z - d - 1, z1: z + 1, y })
      this.jobs.push(() => { kit.oy = this.base + (level ? y : 0); draw(b, w, d); kit.oy = this.base })
      return true
    }
    return false
  }
  /** something of its own on ground that stays as it is */
  wild(draw: () => void) { this.jobs.push(draw) }
  /** covers the ground, lays the roads and draws everything */
  build(trees: number, paved: [number, Rgb] = [GRASS, LAWN], tall = 9) {
    const { lot, isles, base } = this, { kit } = lot
    const h = (x: number, z: number) => {
      const own = lot.natural(x, z) + kit.oy - base; let sum = 0, all = 0, most = 0
      for (const i of isles) { const d = Math.hypot(Math.max(i.x0 - x, 0, x - i.x1), Math.max(i.z0 - z, 0, z - i.z1)); if (d <= 0) return i.y - kit.oy + base - .04; const w = 1 - d / COLLAR; if (w > 0) { const k = w * w / (1.0001 - w); sum += k * i.y; all += k; most = Math.max(most, w * w * (3 - 2 * w)) } }
      return (all ? own + (sum / all - own) * most : own) - kit.oy + base
    }, [a, b] = [Math.min(this.gate, this.road), Math.max(this.gate, this.road)], r = ROAD / 2
    lot.pads.push({ x0: -400, x1: 400, z0: -500, z1: 400, h })
    // no grass under the roads: it would show where the ground rises beside them
    lot.pads.push({ x0: this.gate - r, x1: this.gate + r, z0: -ROAD, z1: 400, h, paved: true }); if (b - a > 1) lot.pads.push({ x0: a - r, x1: b + r, z0: -ROAD, z1: 0, h, paved: true }); if (this.D > 40) lot.pads.push({ x0: this.road - r, x1: this.road + r, z0: this.last, z1: -ROAD, h, paved: true })
    // in pieces, so that no bend of the ground is missed between them
    const pave = (kind: number, tint: Rgb, x0: number, z0: number, x1: number, z1: number, lift: number, step: number) => { for (let x = x0; x < x1 - .01; x += step) for (let z = z0; z < z1 - .01; z += step) lot.lay(kind, tint, x, z, Math.min(x1, x + step), Math.min(z1, z + step), lift) }, [X0, Z0, X1, Z1] = lot.span
    pave(ASPHALT, TAR, this.gate - r, -ROAD, this.gate + r, Z1 + 1, .07, 7); if (b - a > 1) pave(ASPHALT, TAR, a - r, -ROAD, b + r, 0, .075, 7); if (this.D > 40) pave(ASPHALT, TAR, this.road - r, this.last, this.road + r, -ROAD + .1, .08, 7)
    this.level = h; for (const f of this.jobs) f()
    pave(...paved, X0 - 1, Z0 - 1, X1 + 1, Z1 + 1, .02, 14)
    const open = (x: number, z: number) => Math.abs(x - this.gate) < r + 1 && z > -2
    for (const e of [0, 1, 2, 3]) lot.along('fence', 2.5, e, .5, FENCE, open)
    lot.trees(trees, tall); lot.finish(true)
  }
  /** hard ground around a building, down to the level of its floor */
  apron(b: Box, by: number, kind = ASPHALT, tint = TAR) { const q = { x0: b.x0 - by, z0: b.z0 - by, x1: b.x1 + by, z1: b.z1 + by }; if (this.level) this.lot.pads.push({ ...q, h: this.level, paved: true }); this.lot.lay(kind, tint, q.x0, q.z0, q.x1, q.z1, .045) }
}

/** offices, a control room and where the staff change */
const house = (p: Works, floors = 2, modern = true) => p.put([[24, 11], [16, 10], [11, 9]], b => {
  const tint = modern ? p.of(CLADDING) : p.of(OLD_BRICK), look: Look = { skin: modern ? { style: 'bands', kind: PLASTER, tint: rgb(0xe2ddd2), frame: DARK_FRAME } : { style: 'loft', kind: BRICK, tint, frame: rgb(0xf2efe8) }, S: 3.7, H: 3.3, roof: modern ? 'flat' : 'pitched', tiles: rgb(0x7a4a3c), cover: modern ? GREENROOF : GREY, panels: modern }
  p.apron(b, 2); mass(p, { ...b, f: floors }, look, .5)
}, { front: true })
/** cars of those who work there */
const cars = (p: Works, n = 10) => p.put([[n * 2.5, 5.4], [n * 1.5 - n * 1.5 % 2.5, 5.4]], (b, w) => { p.lot.lay(ASPHALT, TAR, b.x0, b.z0, b.x1, b.z1, .05); for (let x = b.x0 + 1.25; x < b.x0 + w; x += 2.5) { p.lot.lay(PLAIN, WHITE, x - 1.3, b.z0 + .2, x - 1.2, b.z1 - .2, .09); if (p.lot.chance() < .7) p.lot.car(x, (b.z0 + b.z1) / 2, Math.PI / 2) } }, { front: true, margin: 1 })
/** a chimney with red and white bands at its top */
const chimney = (p: Works, x: number, z: number, h: number, r: number, tint = CONCRETE_GREY) => {
  const { kit } = p.lot, at = (t: number) => r * (1 - .38 * t), ys = [-.3, h * .76, h * .82, h * .88, h * .94, h]
  for (let i = 0; i < 5; i++) turned(kit, x, z, [[at(Math.max(0, ys[i]) / h), ys[i]], [at(ys[i + 1] / h), ys[i + 1]]], CONCRETE, i ? i % 2 ? RED : WHITE : tint, { sides: kit.far ? 8 : 18 })
  turned(kit, x, z, [[at(1), h], [0, h - .05]], PLAIN, rgb(0x1e1e1e), { sides: 8 })
}
/** transformers and frames that carry lines, on gravel behind a fence */
const switchyard = (p: Works, big = true) => p.put(big ? [[44, 26], [30, 20], [20, 14]] : [[20, 14], [14, 11]], (b, w, d) => {
  const { lot } = p, { kit } = lot, n = Math.max(1, Math.floor(w / 11))
  lot.lay(GRAVEL, rgb(0xb5b0a4), b.x0, b.z0, b.x1, b.z1, .045)
  for (let k = 0; k < n; k++) {
    const x = b.x0 + w * (k + .5) / n
    kit.box(x - 2, 0, b.z1 - 5.5, x + 2, 3.2, b.z1 - 2.5, METAL, rgb(0x8a948f)); kit.put('transformer', x, 0, b.z1 - 4)
    for (let z = b.z1 - 9; z > b.z0 + 1; z -= 8) for (const e of [-4.4, 4.4]) kit.box(x + e - .18, 0, z - .18, x + e + .18, 9, z + .18, METAL, STEEL)
    for (let z = b.z1 - 9; z > b.z0 + 1; z -= 8) { kit.box(x - 4.6, 8.8, z - .2, x + 4.6, 9.2, z + .2, METAL, STEEL); kit.put('insulators', x, 8.8, z) }
  }
}, { turn: false })
/** a plain hall with a flat roof and a band in colour */
const shed = (p: Works, b: Box, h: number, tint: Rgb, accent: Rgb, gates = 0) => { p.apron(b, 3); hall(p, b, h, METAL, tint, accent, gates) }
/** a tall closed block, with ribs and a darker foot, as for boilers and bunkers */
const tower = (p: Works, x0: number, z0: number, x1: number, z1: number, h: number, tint: Rgb, accent?: Rgb) => {
  const { kit } = p.lot; kit.box(x0, 0, z0, x1, h, z1, SEAM, tint, GRAVEL, SLAB); kit.box(x0 - .05, -.2, z0 - .05, x1 + .05, 1.2, z1 + .05, CONCRETE, darker(CONCRETE_GREY, .8))
  if (accent) kit.box(x0 - .08, h - 2.2, z0 - .08, x1 + .08, h - .9, z1 + .08, PLAIN, accent)
  if (!kit.far) for (let y = 5; y < h - 4; y += 7) for (const z of [z1 + .03]) for (let x = x0 + 2.5; x < x1 - 2; x += 5) kit.box(x - .9, y, z, x + .9, y + 2.6, z + .04, GLASS, rgb(0x52646c))
}

const well = (p: Works) => {
  const { lot } = p, { kit } = lot, brick = p.of(OLD_BRICK)
  // the water tower stands where it can be seen
  p.put([[11, 11], [8, 8]], (b, w) => {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = w * .47, h = 24, old = p.style() < .5
    if (old) { turned(kit, x, z, [[r * .78, -.3], [r * .66, h - 5]], BRICK, brick); turned(kit, x, z, [[r * .66, h - 5], [r, h - 3.4], [r, h + 2.6]], PLASTER, rgb(0xe6dcc6)); turned(kit, x, z, [[r * 1.1, h + 2.5], [0, h + 6]], TILES, rgb(0x7a4a3c)); for (let k = 0; k < 10; k++) { const a = k * .628; kit.put('window:0.6:1.2', x + r * Math.cos(a), h - 1, z - r * Math.sin(a), a + Math.PI / 2) } } else { turned(kit, x, z, [[r * .42, -.3], [r * .34, h - 7], [r, h - .5], [r, h + 1.6], [r * .8, h + 2.6], [0, h + 2.9]], CONCRETE, rgb(0xd6d3c9)); turned(kit, x, z, [[r * 1.01, h], [r * 1.01, h + .7]], PLAIN, CLEAR) }
  })
  p.put([[10, 7.5], [7, 6]], b => { p.apron(b, 1.2, GRAVEL, rgb(0xb5b0a4)); mass(p, b, { skin: { style: 'loft', kind: BRICK, tint: brick, frame: rgb(0xf2efe8) }, S: 3.6, H: 3, roof: 'pitched', tiles: rgb(0x7a4a3c), cover: GREY, panels: false }, .5) }, { front: true })
  // wells on small mounds, far from each other
  for (let k = 0; k < 4; k++) p.put([[6, 6]], b => { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; turned(kit, x, z, [[3, -.05], [1.5, .9]], GRASS, darker(LAWN, .9)); drum(kit, x, z, 1.5, .9, 1.35, CONCRETE, CONCRETE_GREY, METAL, CLEAR); kit.put('vent', x + .6, 1.35, z, 0, undefined, .7) }, { margin: 5 })
  p.build(1.6, undefined, 10)
}
/** drinking water, from filters over a hall to covered tanks */
const waterworks = (p: Works, large: boolean) => {
  const { kit } = p.lot, blue = rgb(0x2a6d92)
  p.put(large ? [[64, 24], [48, 20], [34, 16]] : [[38, 18], [26, 14], [18, 12]], b => { shed(p, b, large ? 11 : 8.5, rgb(0xdfe6e8), blue, 1); if (large) kit.box(b.x0 + 5, 11, b.z0 + 4, b.x1 - 5, 14, b.z1 - 4, GLASS, rgb(0x6f96a5), GRAVEL, SLAB) })
  house(p)
  // clean water waits in tanks under grass
  for (let k = 0; k < (large ? 3 : 2); k++) p.put([[26, 26], [20, 20], [14, 14]], (b, w) => { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = w / 2; turned(kit, x, z, [[r, -.05], [r * .78, 3.2], [0, 3.9]], GRASS, darker(LAWN, .92)); kit.box(x - 1.6, 0, z + r * .62, x + 1.6, 3.4, z + r, CONCRETE, CONCRETE_GREY); kit.put('door:1.2:2.2', x, .1, z + r + .01, 0, blue); for (const e of [-.3, .3]) kit.put('vent', x + r * e, 3.6, z - r * .2) })
  for (let k = 0; k < (large ? 12 : 6); k++) p.put([[22, 9], [14, 7]], b => { pool(kit, b.x0, b.z0, b.x1, b.z1, 1.5, CLEAR, .75); const m = (b.x0 + b.x1) / 2; if (!kit.far) { kit.box(m - .6, 1.5, b.z0, m + .6, 1.62, b.z1, METAL, STEEL); kit.put(`rail:${(b.z1 - b.z0).toFixed(1)}`, m + .55, 1.62, (b.z0 + b.z1) / 2, Math.PI / 2, blue) } }, { margin: 1.6 })
  if (large) for (let k = 0; k < 2; k++) p.put([[24, 24], [18, 18]], (b, w) => clarifier(p, b, w, CLEAR))
  cars(p); p.build(1.1, undefined, 10)
}
/** an open round tank with a bridge that goes round and scrapes its floor */
const clarifier = (p: Works, b: Box, w: number, water: Rgb) => {
  const { lot } = p, { kit } = lot, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = w / 2, a = lot.chance() * 6.28, h = 1.9
  basin(kit, x, z, r, h, water, .8); drum(kit, x, z, 1.1, h * .5, h + .9, CONCRETE, CONCRETE_GREY)
  beam(kit, [x, h + .25, z], [x + r * Math.cos(a), h + .25, z - r * Math.sin(a)], 1.3, .3, METAL, STEEL)
  if (!kit.far) { for (const e of [-.6, .6]) kit.put(`rail:${(r - 1).toFixed(1)}`, x + r / 2 * Math.cos(a) + e * Math.sin(a), h + .55, z - r / 2 * Math.sin(a) + e * Math.cos(a), a, rgb(0xd6a33c)); turned(kit, x, z, [[r * .86, h * .8 + .05], [r * .84, h * .8 + .2]], CONCRETE, CONCRETE_GREY) }
}

const coal = (p: Works) => {
  const { lot } = p, { kit } = lot, sheet = p.of([0x9aa6aa, 0xb0aca0, 0x8f9f98].map(rgb)), accent = rgb(0x8a3b2c)
  // boiler house and chimney behind the turbine hall
  p.put([[58, 46], [44, 36], [32, 28]], (b, w, d) => {
    p.apron(b, 4); const split = b.z1 - d * .4, k = Math.min(1, w / 58)
    hall(p, { ...b, z0: split }, 15 * k + 2, METAL, sheet, accent, 1)
    tower(p, b.x0 + w * .08, split - d * .36, b.x0 + w * .56, split, 38 * k + 4, darker(sheet, .85), accent)
    tower(p, b.x0 + w * .6, split - d * .3, b.x0 + w * .84, split, 22 * k + 3, sheet)
    beam(kit, [b.x0 + w * .7, 15 * k, split - d * .3], [b.x0 + w * .7, 12 * k, b.z0 + d * .13], 3, 3, METAL, STEEL)
    chimney(p, b.x0 + w * .7, b.z0 + d * .11, 78 * k + 6, 3.4 * k + .5); lot.solid.push([b.x0, b.z0, b.x1, b.z1])
  })
  // a cooling tower narrows to the waist and widens again
  p.put([[40, 40], [30, 30], [22, 22]], (b, w) => {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = w / 2, h = w * 1.35, N = kit.far ? 5 : 12, out = Array.from({ length: N + 1 }, (_, k): [number, number] => { const t = k / N; return [r * (.56 + .44 * (Math.abs(t - .78) / .78) ** 1.7), 2.6 + (h - 2.6) * t] })
    turned(kit, x, z, out, CONCRETE, rgb(0xc9c6bc)); if (!kit.far) turned(kit, x, z, out.slice(-3).map(([a, y]) => [a - .3, y]), CONCRETE, rgb(0x97958d), { inside: true })
    turned(kit, x, z, [[out[N - 2][0] - .4, out[N - 2][1]], [0, out[N - 2][1]]], PLAIN, rgb(0xe9ebea)); basin(kit, x, z, r * 1.04, .9, TREATED)
    for (let k = 0; k < 28 && !kit.far; k++) { const a = k / 28 * 6.2832; kit.box(x + r * .97 * Math.cos(a) - .2, 0, z - r * .97 * Math.sin(a) - .2, x + r * .97 * Math.cos(a) + .2, 2.8, z - r * .97 * Math.sin(a) + .2, CONCRETE, CONCRETE_GREY) }
  })
  // coal for some weeks, and the belt that carries it up
  for (let k = 0; k < 2; k++) p.put([[62, 30], [44, 24], [30, 18]], (b, w, d) => {
    lot.lay(GRAVEL, rgb(0x3a3836), b.x0, b.z0, b.x1, b.z1, .045); const s = lot.chance() * 9
    heap(kit, b.x0 + 1, b.z0 + 1, b.x1 - 1, b.z1 - 1, kit.far ? 9 : 3, (x, z) => Math.max(-1, Math.min(7.5, Math.min(x - b.x0 - 1, b.x1 - 1 - x, z - b.z0 - 1, b.z1 - 1 - z) * .72) * (.86 + .14 * Math.sin(x * .3 + s) * Math.sin(z * .4))), () => [GRAVEL, rgb(0x211f1e)])
    if (!k) { beam(kit, [b.x0 + w * .5, 1, b.z1 - d * .5], [b.x0 + w * .5, 15, b.z1 + 2], 2.2, 2.2, METAL, STEEL); if (!kit.far) kit.box(b.x0 + w * .5 - .3, 0, b.z1 - 1, b.x0 + w * .5 + .3, 12.6, b.z1 - .4, METAL, DARK) }
  }, { turn: true })
  switchyard(p); house(p, 3, false); cars(p); for (let k = 0; k < 2; k++) lorry(p)
  p.build(.5, [GRASS, rgb(0x77805a)])
}
const gas = (p: Works) => {
  const { kit } = p.lot, tint = p.of(CLADDING), accent = p.of([0x1f5f8b, 0xd08a1e, 0x2f7d5b].map(rgb))
  // each turbine has its own hall, boiler and steel chimney
  for (let k = 0; k < 3; k++) p.put(k ? [[20, 48], [16, 38]] : [[20, 48], [16, 38], [14, 28]], (b, w, d) => {
    const s = b.z1 - d * .48, m = (b.x0 + b.x1) / 2; p.apron(b, 3); hall(p, { ...b, z0: s }, 13, METAL, tint, accent, 1)
    tower(p, m - w * .3, s - d * .3, m + w * .3, s, 21, darker(tint, .8), accent); kit.box(m - w * .2, 13, s, m + w * .2, 17.5, s + d * .14, METAL, STEEL)
    turned(kit, m, b.z0 + d * .11, [[2, -.2], [1.8, 40]], METAL, STEEL); turned(kit, m, b.z0 + d * .11, [[1.95, 37], [1.95, 38.5]], PLAIN, accent); turned(kit, m, b.z0 + d * .11, [[1.8, 40], [0, 39.9]], PLAIN, rgb(0x202020))
    p.body({ ...b, z1: s })
  }, { margin: 3.5 })
  // fans high above the ground cool the steam
  p.put([[40, 22], [28, 18]], (b, w, d) => {
    for (let i = 0; i <= 4; i++) for (const z of [b.z0 + .6, b.z1 - .6]) { const x = b.x0 + .6 + (w - 1.2) * i / 4; kit.box(x - .4, 0, z - .4, x + .4, 9, z + .4, METAL, STEEL) }
    kit.box(b.x0, 9, b.z0, b.x1, 11.6, b.z1, METAL, rgb(0x9ba3a6)); const nx = Math.round(w / 9), nz = Math.round(d / 9)
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = b.x0 + w * (i + .5) / nx, z = b.z0 + d * (j + .5) / nz; turned(kit, x, z, [[3.6, 11.6], [3.3, 13]], METAL, STEEL); turned(kit, x, z, [[3.3, 12.4], [0, 12.4]], PLAIN, DARK) }
  })
  for (let k = 0; k < 2; k++) p.put([[15, 15], [11, 11]], (b, w) => { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = w * .46, N = kit.far ? 5 : 10; turned(kit, x, z, Array.from({ length: N + 1 }, (_, i): [number, number] => { const a = (i / N - .5) * Math.PI; return [i % N ? r * Math.cos(a) : 0, r + 1.5 + r * Math.sin(a)] }), METAL, WHITE); for (let i = 0; i < 8; i++) { const a = i * .7854; kit.box(x + r * .93 * Math.cos(a) - .15, 0, z - r * .93 * Math.sin(a) - .15, x + r * .93 * Math.cos(a) + .15, r + 1.5, z - r * .93 * Math.sin(a) + .15, METAL, STEEL) } })
  switchyard(p); house(p, 2); cars(p); p.build(.9)
}
/** batteries in rows, and panels on all that is left. Most of the sunlight is caught on the roofs of the city. */
const solar = (p: Works) => {
  const { lot } = p, { kit } = lot
  house(p, 1); switchyard(p)
  for (let k = 0; k < 4; k++) p.put([[46, 20], [32, 20]], b => {
    lot.lay(GRAVEL, rgb(0xb5b0a4), b.x0, b.z0, b.x1, b.z1, .045)
    for (let z = b.z1 - 2.5; z > b.z0 + 2; z -= 5) for (let x = b.x0 + 4.2; x < b.x1 - 3; x += 7.4) { kit.box(x - 3, .2, z - 1.2, x + 3, 3, z + 1.2, METAL, WHITE); kit.box(x - 3.02, 2.3, z - 1.22, x + 3.02, 2.6, z + 1.22, PLAIN, rgb(0x2f7d5b)); kit.put('cooler', x + 1.6, 3, z, 0, undefined, .6) }
  })
  // rows across the way to the sun
  const sx = lot.sunny(1, 0), sz = lot.sunny(0, 1), across = Math.abs(sz) >= Math.abs(sx), s = Math.sign(across ? sz : sx) || 1, [X0, Z0, X1, Z1] = lot.span, L = 11.5, T = 3.9, GAP = 7.2, blue = [rgb(0x14203e), rgb(0x1a2849)]
  const at = (u: number, v: number): [number, number] => across ? [u, v] : [v, u], [u0, u1, v0, v1] = across ? [X0, X1, Z0, Z1] : [Z0, Z1, X0, X1]
  for (let v = v0 + 3; v < v1 - 3; v += GAP) for (let u = u0 + 2; u + L < u1; u += L + .5) {
    const [xa, za] = at(u, v - T / 2), [xb, zb] = at(u + L, v + T / 2), q = [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)]
    if (q[3] > -1 || !lot.free(q[0], q[1], q[2], q[3], 2)) continue
    lot.take(q[0], q[1], q[2], q[3])
    p.wild(() => {
      const c = (a: number, b: number, h: number): V3 => { const [x, z] = at(u + a * L, v + b * T / 2); return [x, lot.natural(x, z) + h, z] }, low = .9, high = 2.7, face = [c(0, s, low), c(1, s, low), c(1, -s, high), c(0, -s, high)], flip = across === s > 0, lift = (d: number) => face.map(([x, y, z]): V3 => [x, y + d, z])
      kit.flat(flip ? face : face.slice().reverse(), PLAIN, blue[(u / L | 0) & 1]); kit.flat(flip ? lift(-.1).reverse() : lift(-.1), METAL, STEEL)
      if (kit.far) return
      for (const a of [.33, .66]) { const g = [c(a - .004, s, low + .02), c(a + .004, s, low + .02), c(a + .004, -s, high + .02), c(a - .004, -s, high + .02)]; kit.flat(flip ? g : g.reverse(), PLAIN, STEEL) }
      for (const a of [.15, .85]) for (const [b, h] of [[s * .6, low + .3], [-s * .6, high - .4]]) { const [x, y, z] = c(a, b, h); kit.box(x - .07, y - h - .2, z - .07, x + .07, y, z + .07, METAL, STEEL) }
    })
  }
  p.build(.25, [GRASS, rgb(0x7f8a4e)], 7)
}

/** lorries that wait or turn */
const lorry = (p: Works, tint = rgb(0x3f7f57)) => p.put([[13, 4], [4, 13]], (b, w) => { p.lot.lay(ASPHALT, TAR, b.x0 - 1, b.z0 - .5, b.x1 + 1, b.z1 + .5, .05); p.lot.kit.put('lorry', (b.x0 + b.x1) / 2, .06, (b.z0 + b.z1) / 2, w > 5 ? p.lot.chance() < .5 ? 0 : Math.PI : Math.PI / 2, tint) }, { front: true, margin: 1 })
const landfill = (p: Works) => {
  const { lot } = p, { kit } = lot, [X0, Z0, X1] = lot.span, seed = lot.chance() * 9
  house(p, 1, false); p.put([[20, 5]], b => { lot.lay(CONCRETE, CONCRETE_GREY, b.x0, b.z0, b.x1, b.z1, .07); kit.put('lorry', (b.x0 + b.x1) / 2, .1, (b.z0 + b.z1) / 2, 0, rgb(0xd08a1e)) }, { front: true })
  cars(p, 6)
  const front = Math.max(-p.D * .24, -26), edge = (x: number, z: number) => { let d = front - z; for (const { a, b, l } of lot.edges) { const t = clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l / l, 0, 1); d = Math.min(d, Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - z) - 6) } return d }
  const top = 15, high = (x: number, z: number) => { if (!lot.covers(x, z, 6)) return -1; const d = edge(x, z); if (d <= 0) return -1; const steps = Math.min(top, d * .36), bench = Math.min(top, Math.floor(d / 17) * 5 + Math.min(5, d % 17 * .5)); return (steps * .4 + bench * .6) * (.93 + .07 * Math.sin(x * .06 + seed) * Math.sin(z * .05 + seed)) }
  // older parts are covered with earth and grass; waste is still tipped at one side
  const split = X0 + (X1 - X0) * (p.side > 0 ? .62 : .38), fresh = (x: number, z: number) => (x - split + 9 * Math.sin(z * .07 + seed)) * p.side > 0
  p.wild(() => {
    heap(kit, X0, Z0, X1, front, kit.far ? 13 : 5, (x, z) => { const h = high(x, z); return h < 0 ? -1 : lot.natural(x, z) + h + .03 }, (x, z) => { const q = Math.abs(Math.sin(x * 12.9 + z * 78.2) * 437.5) % 1; return fresh(x, z) ? edge(x, z) > 34 ? [GRAVEL, [rgb(0x8d8674), rgb(0x9a9a98), rgb(0x7c7768), rgb(0xa7a08f)][q * 4 | 0]] : [GRAVEL, darker(EARTH, .85 + q * .25)] : [GRASS, darker(rgb(0x7a8750), .9 + q * .14)] })
    if (kit.far) return
    // scraps, and pipes that draw off the gas
    for (let k = 0; k < 260; k++) { const x = X0 + lot.chance() * (X1 - X0), z = Z0 + lot.chance() * (front - Z0); if (!fresh(x, z) || edge(x, z) < 36) continue; const h = lot.natural(x, z) + high(x, z), s = .3 + lot.chance() * .8; kit.box(x - s, h - .2, z - s * .6, x + s, h + .25 + s * .4, z + s * .6, PLAIN, lot.pick([0xd8d8d2, 0x3f6f9a, 0xb8322a, 0x38393b, 0xd9b64a, 0x5f8f6a].map(rgb))) }
    for (let x = X0 + 15; x < X1; x += 30) for (let z = Z0 + 15; z < front; z += 30) if (!fresh(x, z) && edge(x, z) > 12) { const h = lot.natural(x, z) + high(x, z); kit.box(x - .12, h - .2, z - .12, x + .12, h + 1.6, z + .12, PLAIN, rgb(0xd6a33c)) }
    const c = (split + (p.side > 0 ? X1 : X0)) / 2, z = (Z0 + front) / 2; if (edge(c, z) > 25) kit.put('compactor', c, lot.natural(c, z) + high(c, z) + .1, z, lot.chance() * 6, rgb(0xd99a2b))
  })
  lot.take(X0, Z0, X1, front); p.build(1.2, [GRASS, rgb(0x77805a)], 9)
}
const incinerator = (p: Works, clean: boolean) => {
  const { lot } = p, { kit } = lot, tint = clean ? rgb(0xd7dcd8) : p.of(CLADDING), accent = clean ? rgb(0x3f8a5a) : rgb(0xd0662a), glass = rgb(0x6f96a0)
  // lorries tip into the bunker, a crane feeds the fire, then come the boiler and the filters
  p.put([[76, 32], [56, 26], [38, 20]], (b, w, d) => {
    const k = Math.min(1, w / 76), a = b.x0 + w * .26, c = b.x0 + w * .44, e = b.x0 + w * .7, H = 30 * k + 4
    p.apron(b, 6); hall(p, { ...b, x1: a }, 11, METAL, darker(tint, .8), accent, Math.max(2, Math.floor(w * .26 / 5.4)))
    if (clean) { tower(p, a, b.z0, c, b.z1, H * .75, tint); kit.box(c, 0, b.z0, e, H, b.z1, GLASS, glass, GRASS, GREENROOF[1]); kit.box(c - .2, H, b.z0 - .2, e + .2, H + 1, b.z1 + .2, PLAIN, accent, GRASS, GREENROOF[1]) } else { tower(p, a, b.z0, c, b.z1, H * .78, darker(tint, .9)); tower(p, c, b.z0 + 1, e, b.z1 - 1, H, tint, accent) }
    tower(p, e, b.z0 + d * .12, b.x0 + w * .88, b.z1 - d * .12, H * .6, darker(tint, .88)); const x = b.x0 + w * .94, z = (b.z0 + b.z1) / 2, h = 62 * k + 8
    if (clean) { for (const [dx, dz] of [[0, 1.5], [1.3, -.9], [-1.3, -.9]]) turned(kit, x + dx, z + dz, [[.9, -.2], [.9, h]], METAL, WHITE); for (let y = 12; y < h; y += 14) turned(kit, x, z, [[2.9, y], [2.9, y + 1]], PLAIN, accent) } else chimney(p, x, z, h, 2.3)
    p.body({ ...b, x0: a })
  })
  if (clean) {
    // hot water for the homes around
    for (let k = 0; k < 2; k++) p.put([[18, 18], [13, 13]], (b, w) => { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = w * .48; drum(kit, x, z, r, -.3, 22, METAL, WHITE); for (const y of [8, 15]) turned(kit, x, z, [[r + .05, y], [r + .05, y + .9]], PLAIN, accent); dome(kit, x, z, r, 22, 1.8, METAL, STEEL) })
    p.put([[52, 28], [36, 22], [24, 16]], b => { shed(p, b, 10, rgb(0xb08a5e), accent, 3) })
  }
  // glass, metal, wood and paper between low walls
  p.put(clean ? [[48, 12], [32, 11], [16, 9]] : [[24, 11], [16, 9]], (b, w, d) => {
    const n = Math.floor(w / 8), tints = [0x6f8f86, 0x9a9a98, 0xa07a4e, 0xc9c0a8, 0x8a5240, 0x4f6f94].map(rgb); p.apron(b, 3, CONCRETE, SLAB)
    for (let k = 0; k <= n; k++) kit.box(b.x0 + k * w / n - .3, 0, b.z0, b.x0 + k * w / n + .3, 3, b.z1, CONCRETE, CONCRETE_GREY)
    kit.box(b.x0, 0, b.z0, b.x1, 3, b.z0 + .5, CONCRETE, CONCRETE_GREY)
    for (let k = 0; k < n; k++) { const x0 = b.x0 + k * w / n + .4, x1 = b.x0 + (k + 1) * w / n - .4; heap(kit, x0, b.z0 + .5, x1, b.z1 - .5, kit.far ? 7 : 1.6, (x, z) => .05 + clamp((b.z1 - .5 - z) / d * 3.6, 0, 2.6) * (.8 + .2 * Math.sin(x * 2 + z)), () => [GRAVEL, tints[k % 6]]) }
  })
  for (let k = 0; k < 3; k++) lorry(p, accent); house(p, clean ? 3 : 2); if (!clean) switchyard(p, false); cars(p, 12); p.build(clean ? 1.4 : .6)
}

/** Three steps from foul to clear, with dams between them. */
const ponds = (p: Works) => {
  const { lot } = p, { kit } = lot, tints = [FOUL, rgb(0x66683a), MURKY, rgb(0x4f6f5a), TREATED, TREATED]
  p.put([[11, 7], [8, 6]], b => { p.apron(b, 1.5); mass(p, b, { skin: { style: 'loft', kind: BRICK, tint: p.of(OLD_BRICK), frame: rgb(0xf2efe8) }, S: 3.4, H: 3, roof: 'pitched', tiles: rgb(0x6d5347), cover: GREY, panels: false }, .5) }, { front: true })
  const big = p.W * p.D > 15000, sizes: [number, number][] = big ? [[88, 46], [72, 38], [52, 32], [36, 24], [22, 16]] : [[44, 28], [32, 22], [20, 14], [12, 10]]
  for (let k = 0; k < 6; k++) p.put(sizes, (b, w, d) => {
    const top = 1.3, water = .7, N = kit.far ? 12 : 36, cut = Math.min(w, d) * .22, ring = (by: number, y: number) => Array.from({ length: N }, (_, i): V3 => { const a = (i + .5) / N * 6.2832, W = w / 2 - by, D = d / 2 - by, c = Math.cos(a), s = Math.sin(a), r = Math.min(W / Math.max(.001, Math.abs(c)), D / Math.max(.001, Math.abs(s))), x = clamp(c * r, -W, W), z = clamp(s * r, -D, D), dx = Math.max(0, Math.abs(x) - (W - cut)), dz = Math.max(0, Math.abs(z) - (D - cut)), l = Math.hypot(dx, dz), f = l > cut ? cut / l : 1; return [(b.x0 + b.x1) / 2 + Math.sign(x) * (Math.min(Math.abs(x), W - cut) + dx * f), y, (b.z0 + b.z1) / 2 - Math.sign(z) * (Math.min(Math.abs(z), D - cut) + dz * f)] })
    const rings = [ring(0, -.1), ring(2.2, top), ring(3.6, top), ring(4.8, water - .05)], looks: [number, Rgb][] = [[GRASS, darker(LAWN, .95)], [GRAVEL, rgb(0xb8a888)], [GRASS, rgb(0x6a6f44)]]
    for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; kit.flat([rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]], ...looks[r]) }
    const m: V3 = [(b.x0 + b.x1) / 2, water, (b.z0 + b.z1) / 2], e = ring(4.5, water); for (let i = 0; i < N; i++) kit.flat([m, e[i], e[(i + 1) % N]], WATER, tints[k])
    // small rafts stir air into the first ones
    if (k < 3 && !kit.far) for (let i = 0; i < Math.max(1, w / 18 | 0); i++) { const x = b.x0 + w * (i + .5) / Math.max(1, w / 18 | 0); drum(kit, x, m[2], 1.3, water, water + .35, PLAIN, rgb(0xd8d4c6)); drum(kit, x, m[2], .4, water + .35, water + 1.2, METAL, DARK) }
  }, { turn: true, margin: 1.5 })
  p.build(1.3, [GRASS, rgb(0x77804f)], 9)
}
const sewage = (p: Works, bio: boolean) => {
  const { kit } = p.lot, tint = bio ? rgb(0xd7dcd8) : p.of(CLADDING), accent = bio ? rgb(0x3f8a5a) : rgb(0x2a6d92)
  p.put(bio ? [[46, 20], [32, 16], [20, 12]] : [[24, 13], [16, 10]], b => shed(p, b, bio ? 9 : 7, tint, accent, 1))
  // sludge turns to gas in closed towers
  for (let k = 0; k < (bio ? 3 : 2); k++) p.put(bio ? [[16, 16], [12, 12]] : [[14, 14], [10, 10]], (b, w) => {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, r = w * .47
    if (bio) { const N = kit.far ? 6 : 14, H = r * 3.3; turned(kit, x, z, Array.from({ length: N + 1 }, (_, i): [number, number] => { const t = i / N; return [i === N ? 0 : r * Math.sin(Math.PI * (.2 + .8 * t) ** .85) ** .8, H * t] }), METAL, rgb(0xc4cacc)); kit.box(x - 1.4, H - 1.2, z - 1.4, x + 1.4, H + 1.4, z + 1.4, METAL, accent) } else { drum(kit, x, z, r, -.3, 11, CONCRETE, CONCRETE_GREY); turned(kit, x, z, [[r + .1, 10.4], [0, 13.5]], METAL, STEEL); turned(kit, x, z, [[r + .06, 9.2], [r + .06, 10]], PLAIN, accent) }
  })
  p.put([[13, 13], [9, 9]], (b, w) => dome(kit, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, w * .47, -.1, w * .42, PLAIN, WHITE))
  for (let k = 0; k < (bio ? 4 : 5); k++) p.put(bio ? [[28, 28], [22, 22], [16, 16]] : [[30, 30], [24, 24], [18, 18], [13, 13]], (b, w) => clarifier(p, b, w, k < 2 ? MURKY : TREATED), { margin: 1.5 })
  // air bubbles through long tanks; the newer ones are covered with plants
  for (let k = 0; k < 5; k++) p.put([[44, 14], [30, 11], [20, 9]], (b, w, d) => {
    if (bio && k % 2) { kit.box(b.x0, -.3, b.z0, b.x1, 2, b.z1, CONCRETE, CONCRETE_GREY, GRASS, GREENROOF[1]); return }
    for (const e of [0, .5]) pool(kit, b.x0, b.z0 + d * e, b.x1, b.z0 + d * (e + .5) + (e ? 0 : .4), 2, k < 2 ? FOUL : MURKY, .8)
    if (!kit.far) for (let i = 1; i < w / 11; i++) kit.box(b.x0 + i * 11 - .5, 2, b.z0, b.x0 + i * 11 + .5, 2.12, b.z1, METAL, STEEL)
  }, { turn: true, margin: 1.5 })
  house(p, bio ? 2 : 1); cars(p, 6); p.build(bio ? 1.4 : .9)
}
const RULES: Record<Work, (p: Works) => void> = { well, waterworks: p => waterworks(p, false), lake: p => waterworks(p, true), coal, gas, solar, landfill, incinerator: p => incinerator(p, false), recycling: p => incinerator(p, true), ponds, sewage: p => sewage(p, false), biological: p => sewage(p, true) }
/** a plot of a plant besides its main one: tanks, parking, lorries or trees */
const spare = (p: Works, work: Work) => {
  const wet = ['waterworks', 'lake', 'sewage', 'biological'].includes(work), { kit } = p.lot
  if (work === 'well') return well(p)
  if (wet) for (let k = 0; k < 4; k++) p.put([[26, 26], [20, 20], [15, 15], [11, 11]], (b, w) => clarifier(p, b, w, work === 'sewage' || work === 'biological' ? k ? TREATED : MURKY : CLEAR), { margin: 1.5 })
  else if (work === 'solar') return solar(p)
  else if (work === 'ponds') return ponds(p)
  else { p.put([[30, 18], [20, 14], [12, 10]], b => shed(p, b, 8, rgb(0xc6cdc4), RED, 1)); for (let k = 0; k < 2; k++) lorry(p); p.put([[9, 9]], b => drum(kit, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 4, -.2, 9, METAL, WHITE)) }
  cars(p, 6); p.build(1.2)
}
export const works: Pattern = { name: 'Plants for water, power, waste and sewage', params: [], build(lot) { const p = new Works(lot), work = lot.site.trade as Work ?? 'well'; if (p.id.part) spare(p, work); else RULES[work](p) } }

export const depot: Pattern = {
  name: 'Bus depot', params: [{ key: 'full', label: 'Buses at home', min: 0, max: 100, step: 5, value: 60, unit: '%' }],
  build(lot, set) {
    const p = new Works(lot), { kit } = lot, red = p.of([0xb8322a, 0x1f5f8b, 0x2f7d5b].map(rgb)), full = set('full') / 100
    if (!p.id.part) { p.put([[34, 20], [24, 18], [14, 15]], (b, w) => { p.apron(b, 6); hall(p, b, 7.5, METAL, p.of(CLADDING), red, Math.max(1, Math.floor((w - 3) / 5))) }); house(p, 2); p.put([[6, 14]], b => { kit.box(b.x0, 4.6, b.z0, b.x1, 5.2, b.z1, METAL, red); for (const x of [b.x0 + .5, b.x1 - .5]) for (const z of [b.z0 + 1, b.z1 - 1]) kit.box(x - .15, 0, z - .15, x + .15, 4.6, z + .15, METAL, STEEL); lot.lay(CONCRETE, SLAB, b.x0, b.z0, b.x1, b.z1, .06) }) }
    // buses side by side, ready to leave
    for (let k = 0; k < 24; k++) if (!p.put([[3.5, 13], [13, 3.5]], (b, w) => { lot.lay(ASPHALT, TAR, b.x0 - .6, b.z0 - .5, b.x1 + .6, b.z1 + .5, .05); if (lot.chance() < full) kit.put('bus', (b.x0 + b.x1) / 2, .06, (b.z0 + b.z1) / 2, w > 5 ? 0 : -Math.PI / 2, red) }, { margin: .15 })) break
    cars(p, 8); p.build(.5, [ASPHALT, darker(TAR, 1.15)])
  },
}
