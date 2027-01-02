/** Kinds of trees: what each looks like, and which ones gardens, streets and parks have in each climate. No Three.js here. */
import { LEAF, type Rgb, type Shape, type V3 } from './kit.ts'
import { CLIMATES } from './climate.ts'

/** The first three are the trees of gardens. All can stand there, but only the others grow wild. */
export const FIR = 3, CYPRESS = 4, PALM = 5, PINE = 6, BIRCH = 7, OAK = 8, ACACIA = 9, GIANT = 10, SHRUB = 11, KINDS = 12
/** colour of the leaves of wild trees, 0 to 255; the colour of oaks and birches changes with the month */
export const LEAVES: readonly (readonly [number, number, number])[] = [[90, 107, 60], [102, 117, 66], [76, 96, 56], [52, 78, 54], [58, 78, 50], [98, 116, 58], [72, 98, 56], [110, 128, 66], [90, 113, 60], [108, 120, 64], [62, 98, 50], [104, 112, 70]]

const MIXES: Record<string, number[]> = {
  oceanic: [0, 1, 2, 0, 1, 2, BIRCH, FIR], continental: [0, 1, 2, 0, BIRCH, BIRCH, FIR], boreal: [0, 2, BIRCH, BIRCH, FIR, FIR],
  mediterranean: [0, 1, CYPRESS, CYPRESS, PINE, PALM], subtropical: [0, 1, 2, 0, PALM, PINE], steppe: [0, 1, 2, BIRCH],
  desert: [PALM, PALM, PALM, 0, 1], savanna: [PALM, PALM, 0, 1, 2], rainforest: [PALM, PALM, 0, 1, 2],
}
/** what people plant in a climate, by its name */
export const planted = (climate: string): readonly number[] => MIXES[Object.keys(CLIMATES).find(k => CLIMATES[k].name === climate) ?? ''] ?? [0, 1, 2]
/** the same along streets: nothing with branches down to the ground */
export const lining = (mix: readonly number[]) => mix.filter(k => k !== FIR && k !== CYPRESS)

/** From afar a garden has trees of three shapes only, as each shape is drawn on its own: round ones, pointed ones and palms. */
export const afar = (k: number) => k === FIR || k === CYPRESS ? FIR : k === PALM ? PALM : 0

const TRUNK: Rgb = [.1, .06, .038], PALE: Rgb = [.5, .48, .43], dark = (c: Rgb, f: number): Rgb => [c[0] * f, c[1] * f, c[2] * f]
/** parts of a crown: middle, half width, half height, and its share of the leaves */
type Lump = [x: number, y: number, z: number, rx: number, ry: number, share: number]
const CROWNS: Record<number, { bole: number; thick: number; pale?: boolean; leaves: number; size: number; lumps: Lump[] }> = {
  0: { bole: .62, thick: .032, leaves: 260, size: .062, lumps: [[0, .635, 0, .33, .365, 1]] },
  1: { bole: .62, thick: .032, leaves: 260, size: .062, lumps: [[0, .625, 0, .29, .375, 1]] },
  2: { bole: .62, thick: .032, leaves: 260, size: .062, lumps: [[0, .59, 0, .22, .41, 1]] },
  [CYPRESS]: { bole: .2, thick: .02, leaves: 300, size: .032, lumps: [[0, .5, 0, .1, .46, 1]] },
  [PINE]: { bole: .84, thick: .03, leaves: 360, size: .042, lumps: [[0, .87, 0, .3, .1, .45], [.2, .8, .1, .2, .08, .28], [-.18, .79, -.1, .2, .08, .27]] },
  [BIRCH]: { bole: .8, thick: .018, pale: true, leaves: 300, size: .036, lumps: [[0, .6, 0, .17, .37, 1]] },
  [OAK]: { bole: .6, thick: .04, leaves: 520, size: .048, lumps: [[0, .7, 0, .34, .28, .45], [.26, .56, .1, .22, .19, .19], [-.2, .58, .2, .22, .2, .18], [-.04, .55, -.28, .22, .19, .18]] },
  [ACACIA]: { bole: .84, thick: .03, leaves: 400, size: .046, lumps: [[0, .9, 0, .46, .07, .6], [.28, .8, .16, .24, .05, .2], [-.28, .82, -.14, .24, .05, .2]] },
  [GIANT]: { bole: .84, thick: .024, leaves: 620, size: .034, lumps: [[0, .86, 0, .28, .13, .45], [.17, .72, .08, .18, .09, .2], [-.16, .74, .1, .18, .1, .2], [0, .66, -.16, .16, .08, .15]] },
  [SHRUB]: { bole: 0, thick: 0, leaves: 90, size: .15, lumps: [[0, .42, 0, .6, .46, 1]] },
}

/** A tree 1 m high. `plain`: 0 with all its leaves, 1 for the middle distance, with a few around a solid core, 2 from afar. */
export const grown = (s: Shape, k: number, plain: number): Shape => {
  const limb = (a: V3, b: V3, w: number, c: Rgb) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, x = -dz / l * w, z = dx / l * w; for (const m of [1, -1]) s.quad([a[0] - x * m, a[1], a[2] - z * m], [a[0] + x * m, a[1], a[2] + z * m], [b[0] + x * m * .5, b[1], b[2] + z * m * .5], [b[0] - x * m * .5, b[1], b[2] - z * m * .5], c) }
  if (k === FIR) {
    // branches in layers, each a skirt that hangs over the next
    const layers = plain === 2 ? 2 : plain ? 4 : 8, sides = plain === 2 ? 7 : plain ? 8 : 13
    s.round(0, -.05, 0, plain === 2 ? .2 : .9, .022, .006, 5, TRUNK)
    for (let i = 0; i < layers; i++) {
      const t = i / layers, y = .1 + .8 * t, r = (.2 + (plain ? .01 : 0)) * (1 - t) + .025, top = i === layers - 1 ? 1 : Math.min(1, y + 1.5 / layers)
      for (let j = 0; j < sides; j++) {
        const at = (q: number, e: number, h: number): V3 => { const a = (q + i * .5) / sides * 6.2832; return [e * Math.cos(a), h, -e * Math.sin(a)] }, g = plain === 2 ? 1 : 1 + .22 * Math.sin(j * 5.3 + i * 2.1), low = y - (plain === 2 ? 0 : .025 * g), p = at(j - .12, r * g * .72, y + .02), q = at(j + .5, r * g, low), e = at(j + 1.12, r * g * .72, y + .02), n = at(j + .5, .8, .6)
        const face = (f: V3[], shade: number[]) => f.forEach((v, m) => { s.pos.push(...v); s.nor.push(...n); s.col.push(shade[m], shade[m], shade[m]); s.part.push(LEAF) })
        if (plain === 2) { face([at(j, r, y), at(j + 1, r, y), [0, top, 0]], [.55, .55, 1]); continue }
        face([p, q, [0, top, 0]], [.5, .95, .6]); face([q, e, [0, top, 0]], [.95, .5, .6])
        // from below only darkness
        face([q, p, [0, y + .05, 0]], [.3, .3, .2]); face([e, q, [0, y + .05, 0]], [.3, .3, .2])
      }
    }
    return s
  }
  if (k === PALM) {
    const N = plain === 2 ? 7 : plain ? 10 : 16, parts = plain === 2 ? 2 : plain ? 3 : 6, top: V3 = [.05, .8, 0]
    for (let i = 0; i < 3; i++) s.round(.05 * (i / 3) ** 2, i ? i * .267 : -.05, 0, (i + 1) * .267 + .01, .026 - i * .003, .022 - i * .003, plain === 2 ? 4 : 6, dark([.3, .22, .15], .5 + i * .1))
    for (let j = 0; j < N; j++) {
      const a = j * 2.39996, rise = .2 - .24 * (j / N), long = .3 + .05 * Math.sin(j * 3.1), c = Math.cos(a), z = Math.sin(a)
      const at = (t: number): V3 => [top[0] + c * long * t, top[1] + rise * t * 1.5 - .36 * t * t, top[2] + z * long * t], wide = (t: number) => .05 * Math.sin(Math.min(1, t * 1.25 + .12) * 2.6) + .004
      for (let p = 0; p < parts; p++) for (const m of [1, -1]) {
        const t = p / parts, e = (p + 1) / parts, u = at(t), v = at(e), side = (q: V3, w: number): V3 => [q[0] - z * w * m, q[1] - Math.abs(w) * .55, q[2] + c * w * m], f = [u, v, side(v, wide(e)), side(u, wide(t))], shade = .62 + .38 * (1 - j / N) * (.7 + .3 * t)
        const n: V3 = [c * .45 - z * m * .3, .8, z * .45 + c * m * .3]
        for (const order of [[0, 1, 2, 0, 2, 3], [2, 1, 0, 3, 2, 0]]) for (const i of order) { s.pos.push(...f[i]); s.nor.push(...n); s.col.push(shade, shade, shade); s.part.push(LEAF) }
      }
    }
    return s
  }
  const { bole, thick, pale, leaves, size, lumps } = CROWNS[k], bark = pale ? PALE : TRUNK
  // in gardens seen from afar trunks do not show
  if (bole && (plain < 2 || k > 2)) s.round(0, plain === 2 ? -.02 : -.3 * +(k < 3) - .05, 0, bole, thick, thick * .45, plain === 2 ? 4 : 6, bark)
  if (plain < 2 && bole) for (const [i, [x, y, z, rx]] of (lumps.length > 1 ? lumps.slice(1) : [0, 1, 2].map((i): Lump => [Math.cos(.4 + i * 2.1) * lumps[0][3] * .7, .48 + i * .07, Math.sin(.4 + i * 2.1) * lumps[0][3] * .7, 0, 0, 0])).entries()) limb([0, Math.min(bole * .9, y - Math.max(.1, rx * .8)), 0], [x, y, z], thick * (.4 - i * .05), bark)
  for (const [i, [x, y, z, rx, ry, share]] of lumps.entries()) {
    // wild trees are many: their leaves show one side only, around a dark core
    const wild = k > 2, core = plain === 2 ? 1.02 : plain ? .86 : .7, shade = plain === 2 ? .92 : plain ? .72 : .4
    if (plain || wild) s.blob(x, y, z, rx * core, ry * core, [shade, shade, shade], k + i, plain === 1 && k === OAK && !i ? 2 : 1)
    if (plain < 2) s.leaves(x, y, z, rx, ry, Math.round(leaves * share * (plain ? .28 : 1)), size * (plain ? 1.6 : 1), (wild ? k + 5 : k + 1) + i, rx, plain === 1 || wild)
  }
  return s
}
