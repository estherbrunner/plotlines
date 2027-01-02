/** What buildings are put together from: surfaces measured in metres, and pieces of fixed size that repeat. No Three.js here, so rules can be checked in Node. */

import { CYPRESS, FIR, PALM, afar, grown } from './trees.ts'

export type V3 = [number, number, number]
export type Rgb = readonly [number, number, number]
/** sRGB hex to the linear colour the renderer works with */
export const rgb = (hex: number): Rgb => [hex >> 16, hex >> 8 & 255, hex & 255].map(c => { const s = c / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4 }) as unknown as Rgb

/** what a surface is made of; the shader draws its pattern in metres */
export const PLASTER = 0, BRICK = 1, CONCRETE = 2, METAL = 3, TILES = 4, SEAM = 5, WOOD = 6, ASPHALT = 7, PAVING = 8, GRASS = 9, GRAVEL = 10, GLASS = 11, PLAIN = 12, WATER = 13
/** what a part of a piece is made of */
export const FIXED = 0, TINTED = 1, PANE = 2, STEEL = 3, LEAF = 4, PAINT = 5, DISPLAY = 6

/** surfaces: triangles with a normal, metres along and up the surface, the openings repeated on them and a colour */
export class Surfaces {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; bay: number[] = []; tint: number[] = []
  get triangles() { return this.pos.length / 9 }
}

/** a small mesh of its own */
export class Shape {
  pos: number[] = []; nor: number[] = []; col: number[] = []; part: number[] = []
  tri(a: V3, b: V3, c: V3, col: Rgb, part = FIXED) {
    const n = normal(a, b, c)
    for (const p of [a, b, c]) { this.pos.push(...p); this.nor.push(...n); this.col.push(...col); this.part.push(part) }
    return this
  }
  quad(a: V3, b: V3, c: V3, d: V3, col: Rgb, part = FIXED) { return this.tri(a, b, c, col, part).tri(a, c, d, col, part) }
  /** from corner to corner */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: Rgb, part = FIXED) {
    const p = (i: number): V3 => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]
    for (const [a, b, c, d] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) this.quad(p(a), p(b), p(c), p(d), col, part)
    return this
  }
  /** an upright cylinder or cone */
  round(x: number, y0: number, z: number, y1: number, r0: number, r1: number, sides: number, col: Rgb, part = FIXED) {
    const at = (k: number, r: number, y: number): V3 => [x + r * Math.cos(k / sides * 6.2832), y, z - r * Math.sin(k / sides * 6.2832)]
    for (let k = 0; k < sides; k++) {
      if (r0) this.tri(at(k, r0, y0), at(k + 1, r0, y0), at(k + 1, r1, y1), col, part)
      if (r1) { this.tri(at(k, r0, y0), at(k + 1, r1, y1), at(k, r1, y1), col, part); this.tri([x, y1, z], at(k, r1, y1), at(k + 1, r1, y1), col, part) }
    }
    return this
  }
  /** a lying cylinder along x */
  wheel(x: number, y: number, z: number, r: number, wide: number, col: Rgb) {
    const N = 10, at = (k: number, s: number): V3 => [x + r * Math.cos(k / N * 6.2832), y + r * Math.sin(k / N * 6.2832), z + s * wide / 2]
    for (let k = 0; k < N; k++) { this.quad(at(k, 1), at(k, -1), at(k + 1, -1), at(k + 1, 1), col); for (const s of [1, -1]) this.tri([x, y, z + s * wide / 2], at(s > 0 ? k : k + 1, s), at(s > 0 ? k + 1 : k, s), col) }
    return this
  }
  /** an uneven ball of leaves with soft normals */
  blob(x: number, y: number, z: number, rx: number, ry: number, col: Rgb, seed: number, fine = 2) {
    const t = (1 + Math.sqrt(5)) / 2, v: V3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(unitOf)
    let f: V3[][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(q => q.map(i => v[i]))
    for (let k = 1; k < fine; k++) f = f.flatMap(([a, b, c]) => { const m = (p: V3, q: V3) => unitOf([p[0] + q[0], p[1] + q[1], p[2] + q[2]]), ab = m(a, b), bc = m(b, c), ca = m(c, a); return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]] })
    for (const q of f) for (const n of q) {
      const r = 1 + .13 * Math.sin(n[0] * 7 + seed) * Math.sin(n[1] * 6 + seed * 1.7) + .1 * Math.sin(n[2] * 9 + seed * 2.3), dark = .62 + .38 * (n[1] * .5 + .5)
      this.pos.push(x + n[0] * rx * r, y + n[1] * ry * r, z + n[2] * rx * r); this.nor.push(...n); this.col.push(col[0] * dark, col[1] * dark, col[2] * dark); this.part.push(LEAF)
    }
    return this
  }
  /** leaves as small loose faces around an egg, lit as if they were one round crown */
  leaves(x: number, y: number, z: number, rx: number, ry: number, n: number, size: number, seed: number, rz = rx, /** only the side that faces outwards */ outer = false) {
    const r = (k: number) => { const s = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s) }
    for (let i = 0; i < n; i++) {
      const h = 1 - 2 * (i + .5) / n, a = i * 2.39996 + r(i) * .5, q = Math.sqrt(1 - h * h), lump = 1 + .16 * Math.sin(a * 3 + seed) * Math.sin(h * 5 + seed * 2), deep = (.74 + .3 * r(i + 500)) * lump, d: V3 = [q * Math.cos(a), h, q * Math.sin(a)]
      const c: V3 = [x + d[0] * rx * deep, y + d[1] * ry * deep, z + d[2] * rz * deep], u = unitOf([r(i + 1) - .5, r(i + 2) - .5, r(i + 3) - .5]), w = unitOf([u[1] * d[2] - u[2] * d[1] + .01, u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]), g = size * (.75 + .6 * r(i + 40))
      const p = (s: number, t: number): V3 => [0, 1, 2].map(k => c[k] + u[k] * s * g + w[k] * t * g) as V3, soft = unitOf([d[0], d[1] + .25, d[2]]), dark = (.55 + .45 * (h * .5 + .5)) * (.62 + .38 * (deep / 1.1)) * (.85 + .3 * r(i + 90))
      const five = [p(-1, -.3), p(-.2, -.9), p(.9, -.4), p(.8, .6), p(-.4, .9)]
      const n3 = normal(five[0], five[1], five[2]), turned = n3[0] * d[0] + n3[1] * d[1] + n3[2] * d[2] < 0, sides = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [2, 1, 0], [3, 2, 0], [4, 3, 0]]
      for (const f of outer ? sides.slice(turned ? 3 : 0, turned ? 6 : 3) : sides) for (const k of f) { this.pos.push(...five[k]); this.nor.push(...soft); this.col.push(dark, dark, dark); this.part.push(LEAF) }
    }
    return this
  }
}
const unitOf = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const normal = (a: V3, b: V3, c: V3): V3 => { const [x, y, z] = [0, 1, 2].map(k => b[k] - a[k]), [u, v, w] = [0, 1, 2].map(k => c[k] - a[k]); return unitOf([y * w - z * v, z * u - x * w, x * v - y * u]) }

const WHITE: Rgb = [1, 1, 1], FRAME = rgb(0xe9e7e1), DARK = rgb(0x2c2f33), GREY = rgb(0x8b8f94), STONE = rgb(0xc9c4ba), RUBBER = rgb(0x17181a), TRUNK = rgb(0x5a4636)

/** a pane with its frame, set back into the wall; the wall leaves a hole of this size. Origin: middle of the lower edge, in the plane of the wall, looking out along z. */
const glazed = (w: number, h: number, bars: number, transom: number, frame: number, col: Rgb, part: number, pane = PANE, deep = .16) => {
  const s = new Shape(), x = w / 2
  // the reveal, slightly wider than the hole so that no gap shows
  s.quad([-x, 0, 0], [-x, 0, -deep], [-x, h, -deep], [-x, h, 0], STONE).quad([x, 0, -deep], [x, 0, 0], [x, h, 0], [x, h, -deep], STONE)
  s.quad([-x, h, -deep], [x, h, -deep], [x, h, 0], [-x, h, 0], STONE).quad([-x, 0, 0], [x, 0, 0], [x, 0, -deep], [-x, 0, -deep], STONE)
  s.quad([-x, 0, -deep], [x, 0, -deep], [x, h, -deep], [-x, h, -deep], WHITE, pane)
  const bar = (x0: number, y0: number, x1: number, y1: number) => { const f = -deep + .05; s.quad([x0, y0, f], [x1, y0, f], [x1, y1, f], [x0, y1, f], col, part).quad([x0, y0, -deep], [x0, y0, f], [x0, y1, f], [x0, y1, -deep], col, part).quad([x1, y0, f], [x1, y0, -deep], [x1, y1, -deep], [x1, y1, f], col, part) }
  bar(-x, 0, -x + frame, h); bar(x - frame, 0, x, h); bar(-x + frame, 0, x - frame, frame); bar(-x + frame, h - frame, x - frame, h)
  for (let k = 1; k <= bars; k++) { const c = -x + w * k / (bars + 1); bar(c - frame * .45, frame, c + frame * .45, h - frame) }
  if (transom) bar(-x + frame, h * transom - frame * .4, x - frame, h * transom + frame * .4)
  return s
}
const railing = (s: Shape, a: [number, number], b: [number, number], y: number, h = 1.05) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(l / .14))
  const at = (t: number, r: number, y0: number, y1: number) => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; s.box(x - r, y0, z - r, x + r, y1, z + r, WHITE, TINTED) }
  for (let k = 0; k <= n; k++) at(k / n, k % n ? .009 : .022, y, y + h)
  const t = .025; s.box(Math.min(a[0], b[0]) - t, y + h, Math.min(a[1], b[1]) - t, Math.max(a[0], b[0]) + t, y + h + .045, Math.max(a[1], b[1]) + t, WHITE, TINTED)
}

/** All pieces. Their names carry their size: `window:1.2:1.4`. They are never stretched. */
const PIECES: Record<string, (...n: number[]) => Shape> = {
  window: (w, h) => glazed(w, h, w > 1 ? 1 : 0, 0, .07, FRAME, FIXED).box(-w / 2 - .06, -.05, -.02, w / 2 + .06, 0, .07, STONE),
  sash: (w, h) => glazed(w, h, w > 1.6 ? 2 : 1, .68, .06, WHITE, TINTED).box(-w / 2 - .1, -.07, -.02, w / 2 + .1, 0, .1, STONE).box(-w / 2 - .1, h, -.02, w / 2 + .1, h + .16, .05, STONE),
  shutters: (w, h) => { const s = new Shape(); for (const k of [-1, 1]) { const a = k * (w / 2 + .03), b = k * (w / 2 + .03 + w * .48), l = Math.min(a, b), r = Math.max(a, b); s.box(l, 0, .015, r, h, .055, WHITE, TINTED); for (let y = .08; y < h - .1; y += .13) s.box(l + .05, y, .055, r - .05, y + .07, .075, WHITE, TINTED) } return s },
  french: (w, h) => glazed(w, h, w > 1.5 ? Math.round(w / .9) - 1 : 1, 0, .07, WHITE, TINTED),
  ribbon: (w, h) => glazed(w, h, Math.max(1, Math.round(w / 1.3) - 1), 0, .05, DARK, FIXED, PANE, .1),
  shop: (w, h) => glazed(w, h, Math.max(0, Math.round(w / 1.8) - 1), .82, .055, DARK, FIXED, DISPLAY, .22),
  shopdoor: (w, h) => glazed(w, h, 1, .82, .07, DARK, FIXED, DISPLAY, .4).box(-.12, .95, -.33, -.08, 1.5, -.29, GREY, STEEL).box(.08, .95, -.33, .12, 1.5, -.29, GREY, STEEL),
  door: (w, h) => {
    const s = new Shape(), x = w / 2, d = -.2
    s.quad([-x, 0, 0], [-x, 0, d], [-x, h, d], [-x, h, 0], STONE).quad([x, 0, d], [x, 0, 0], [x, h, 0], [x, h, d], STONE).quad([-x, h, d], [x, h, d], [x, h, 0], [-x, h, 0], STONE).quad([-x, 0, 0], [x, 0, 0], [x, 0, d], [-x, 0, d], STONE)
    const l = w > 1.4 ? x - .45 : x
    s.quad([-x, 0, d], [l, 0, d], [l, h, d], [-x, h, d], WHITE, TINTED)
    if (w > 1.4) { s.quad([l, 0, d], [x, 0, d], [x, h, d], [l, h, d], WHITE, PANE); s.box(l - .04, 0, d, l + .04, h, d + .05, FRAME) }
    for (let k = 0; k < 3; k++) s.box(-x + .18, .25 + k * h * .29, d, l - .18, .2 + (k + .82) * h * .29, d + .03, WHITE, k === 2 ? PANE : TINTED)
    return s.box(l - .16, 1, d, l - .1, 1.25, d + .09, GREY, STEEL)
  },
  canopy: w => new Shape().box(-w / 2, 0, -.05, w / 2, .09, 1.15, DARK, STEEL).box(-w / 2 + .1, -.02, .1, w / 2 - .1, 0, 1, rgb(0xf5efe0)),
  awning: w => { const s = new Shape(), n = Math.round(w / .3); for (let k = 0; k < n; k++) { const a = -w / 2 + w * k / n, b = -w / 2 + w * (k + 1) / n, c: Rgb = k % 2 ? [.93, .92, .88] : WHITE, p = k % 2 ? FIXED : TINTED; s.quad([a, -.55, 1.5], [b, -.55, 1.5], [b, 0, .02], [a, 0, .02], c, p).quad([a, 0, .01], [b, 0, .01], [b, -.56, 1.48], [a, -.56, 1.48], c, p).quad([a, -.8, 1.5], [b, -.8, 1.5], [b, -.55, 1.5], [a, -.55, 1.5], c, p).quad([b, -.8, 1.49], [a, -.8, 1.49], [a, -.55, 1.49], [b, -.55, 1.49], c, p) } return s },
  sign: w => { const s = new Shape().box(-w / 2, 0, 0, w / 2, .55, .1, WHITE, TINTED); let x = -w * .32; for (let k = 0; x < w * .3; k++) { const l = .16 + .1 * (k * 7 % 3); s.box(x, .15, .1, x + l, .4, .13, rgb(0xfbf6e8)); x += l + (k % 5 === 4 ? .3 : .07) } return s },
  balcony: (w, d) => { const s = new Shape().box(-w / 2, -.2, 0, w / 2, 0, d, STONE), x = w / 2 - .04; railing(s, [-x, d - .04], [x, d - .04], 0); railing(s, [-x, .03], [-x, d - .04], 0); railing(s, [x, .03], [x, d - .04], 0); return s },
  rail: w => { const s = new Shape(); railing(s, [-w / 2, 0], [w / 2, 0], 0); return s },
  /** beside stairs that go down along z, `rise` per step of 29 cm */
  stairrail: (n, rise) => {
    const s = new Shape(), l = n * .29, bar = (y0: number, r: number) => { const q = (z: number, x: number, u: number): V3 => [x * r, y0 - z / .29 * rise + u * r, z]; for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]) s.quad(q(l, a[0], a[1]), q(l, b[0], b[1]), q(0, b[0], b[1]), q(0, a[0], a[1]), WHITE, TINTED) }
    bar(1, .03); bar(.55, .015)
    for (let k = 0, m = Math.max(1, Math.round(n / 4)); k <= m; k++) { const z = l * k / m, y = -z / .29 * rise; s.box(-.025, y - .2, z - .025, .025, y + 1, z + .025, WHITE, TINTED) }
    return s
  },
  post: h => new Shape().box(-.07, -h, -.07, .07, 0, .07, WHITE, TINTED),
  dormer: w => {
    const s = new Shape(), x = w / 2, h = 1.45, top = h + x * .85, d = -3
    for (const p of glazedAt(w - .4, 1.15, .18)) s.pos.push(...p.pos), s.nor.push(...p.nor), s.col.push(...p.col), s.part.push(...p.part)
    s.quad([-x, 0, .0], [-x + .2, 0, 0], [-x + .2, h, 0], [-x, h, 0], FRAME).quad([x - .2, 0, 0], [x, 0, 0], [x, h, 0], [x - .2, h, 0], FRAME).quad([-x + .2, 0, 0], [x - .2, 0, 0], [x - .2, .18, 0], [-x + .2, .18, 0], FRAME).quad([-x + .2, 1.33, 0], [x - .2, 1.33, 0], [x - .2, h, 0], [-x + .2, h, 0], FRAME)
    s.tri([-x, h, 0], [x, h, 0], [0, top, 0], FRAME).quad([-x, 0, d], [-x, 0, 0], [-x, h, 0], [-x, h, d], FRAME).quad([x, 0, 0], [x, 0, d], [x, h, d], [x, h, 0], FRAME)
    const e = .22, y = h - e * .85
    for (const k of [-1, 1]) { const a: V3 = [k * (x + e), y, .25], b: V3 = [0, top, .25], c: V3 = [0, top, d], g: V3 = [k * (x + e), y, d], u = (p: V3): V3 => [p[0], p[1] + .13, p[2]]; if (k > 0) s.quad(u(a), u(g), u(c), u(b), WHITE, TINTED).quad(a, u(a), u(b), b, WHITE, TINTED).quad(g, u(g), u(a), a, WHITE, TINTED).quad(b, c, g, a, FRAME); else s.quad(u(b), u(c), u(g), u(a), WHITE, TINTED).quad(b, u(b), u(a), a, WHITE, TINTED).quad(a, u(a), u(g), g, WHITE, TINTED).quad(a, g, c, b, FRAME) }
    return s
  },
  /** lies on a slope: z points up the slope, y out of it */
  skylight: () => new Shape().box(-.4, 0, -.6, .4, .1, .6, DARK, STEEL).quad([-.33, .11, .53], [.33, .11, .53], [.33, .11, -.53], [-.33, .11, -.53], WHITE, PANE),
  solar: () => { const s = new Shape().box(-.52, .06, -.85, .52, .1, .85, rgb(0x9aa0a6), STEEL).quad([-.49, .105, .82], [.49, .105, .82], [.49, .105, -.82], [-.49, .105, -.82], rgb(0x0b1430), PAINT); for (const z of [-.41, 0, .41]) s.box(-.49, .1, z - .006, .49, .108, z + .006, rgb(0x5a6680)); return s },
  chimney: () => new Shape().box(-.35, -1.8, -.3, .35, 1.1, .3, rgb(0x9a5a44)).box(-.42, 1.1, -.37, .42, 1.2, .37, STONE).round(0, 1.2, 0, 1.5, .13, .11, 8, rgb(0xa8583a)),
  vent: () => new Shape().round(0, 0, 0, .8, .28, .28, 10, GREY, STEEL).round(0, .8, 0, 1, .45, .1, 10, GREY, STEEL),
  /** flat signs that stand out from a wall, one letter below the other */
  tower: h => { const s = new Shape().box(-.09, 0, .1, .09, h, 1, WHITE, TINTED).box(-.05, .3, 0, .05, .4, .1, DARK).box(-.05, h - .4, 0, .05, h - .3, .1, DARK); for (let y = h - .85, k = 0; y > .2; y -= .7, k++) s.box(-.12, y, .3, .12, y + .45, .5 + .1 * (k * 5 % 4), rgb(0xfbf6e8)); return s },
  flag: () => { const s = new Shape().round(0, 0, 0, 6.5, .05, .03, 6, GREY, STEEL); for (const m of [1, -1]) for (let k = 0; k < 4; k++) { const p = (i: number, y: number): V3 => [.06 + i * .42, y - i * .05, .09 * Math.sin(i * 1.9)], q: V3[] = [p(k, 5.2), p(k + 1, 5.2), p(k + 1, 6.3), p(k, 6.3)]; if (m > 0) s.quad(q[0], q[1], q[2], q[3], WHITE, TINTED); else s.quad(q[3], q[2], q[1], q[0], WHITE, TINTED) } return s },
  /** shopping trolleys, one pushed into the other */
  trolleys: () => { const s = new Shape(); for (let k = 0; k < 7; k++) { const z = -k * .28; for (const x of [-.27, .27]) s.box(x - .015, .12, z - .4, x + .015, .95, z - .37, GREY, STEEL).box(x - .015, .5, z - .4, x + .015, .53, z + .45, GREY, STEEL).box(x - .015, .85, z - .4, x + .015, .88, z + .45, GREY, STEEL); s.box(-.27, .5, z + .43, .27, .88, z + .45, GREY, STEEL).box(-.3, .95, z - .42, .3, 1, z - .37, WHITE, TINTED) } return s },
  cooler: () => new Shape().box(-1.1, .15, -.7, 1.1, 1.35, .7, rgb(0xd4d6d8), STEEL).round(-.5, 1.35, 0, 1.4, .4, .4, 12, DARK).round(.55, 1.35, 0, 1.4, .4, .4, 12, DARK),
  stack: h => { const s = new Shape().round(0, 0, 0, h, .75, .55, 14, rgb(0xb9bcc0), STEEL); for (const t of [.8, .92]) s.round(0, h * t, 0, h * t + .8, .62, .6, 14, rgb(0xb8322a), PAINT); return s.round(0, 0, 0, .5, 1.1, 1.1, 14, STONE) },
  silo: h => { const s = new Shape().round(0, 1.6, 0, h, 1.5, 1.5, 18, rgb(0xdadcde), STEEL).round(0, h, 0, h + .7, 1.5, .3, 18, rgb(0xc8cacc), STEEL).round(0, .5, 0, 1.6, .3, 1.5, 18, rgb(0xc8cacc), STEEL); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) s.box(x - .08, 0, z - .08, x + .08, 1.9, z + .08, GREY, STEEL); return s },
  dock: () => new Shape().box(-1.9, 0, .02, -1.5, 3.9, .7, RUBBER).box(1.5, 0, .02, 1.9, 3.9, .7, RUBBER).box(-1.9, 3.6, .02, 1.9, 4.1, .75, RUBBER).quad([-1.5, 1.1, .04], [1.5, 1.1, .04], [1.5, 3.6, .04], [-1.5, 3.6, .04], rgb(0xdfe2e4)).box(-1.5, .75, .02, 1.5, 1.1, .3, GREY, STEEL).box(-1.45, .2, .02, -1.2, .8, .22, RUBBER).box(1.2, .2, .02, 1.45, .8, .22, RUBBER),
  gate: (w, h) => { const s = new Shape(); for (let y = 0; y < h; y += .5) s.box(-w / 2, y + .015, -.02, w / 2, Math.min(h, y + .485), .05, WHITE, TINTED); return s.box(-w / 2 - .15, 0, 0, -w / 2, h + .15, .12, DARK).box(w / 2, 0, 0, w / 2 + .15, h + .15, .12, DARK).box(-w / 2, h, 0, w / 2, h + .15, .12, DARK) },
  car: () => {
    const s = new Shape(), side = (z: number): V3[] => [[-2.1, .35, z], [2.1, .35, z], [2.15, .75, z], [1.15, .95, z], [-2, .98, z], [-2.12, .7, z]]
    const a = side(.86), b = side(-.86)
    for (let k = 1; k < 5; k++) { s.tri(a[0], a[k], a[k + 1], WHITE, PAINT); s.tri(b[0], b[k + 1], b[k], WHITE, PAINT) }
    for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; s.quad(a[n], a[k], b[k], b[n], WHITE, PAINT) }
    const c: V3[] = [[1.1, .94, .8], [.35, 1.42, .66], [-1.15, 1.45, .66], [-1.85, .97, .8]], d = c.map(([x, y, z]): V3 => [x, y, -z])
    s.quad(c[0], c[1], c[2], c[3], DARK, PANE).quad(d[3], d[2], d[1], d[0], DARK, PANE).quad(d[0], d[1], c[1], c[0], DARK, PANE).quad(c[3], c[2], d[2], d[3], DARK, PANE).quad(c[2], c[1], d[1], d[2], WHITE, PAINT)
    for (const x of [-1.3, 1.35]) for (const z of [-.78, .78]) s.wheel(x, .32, z, .32, .2, RUBBER)
    for (const z of [-.6, .6]) s.box(2.1, .58, z - .18, 2.16, .72, z + .18, rgb(0xf5f3e6)).box(-2.13, .68, z - .18, -2.09, .82, z + .18, rgb(0x9c1a16))
    return s
  },
  lorry: () => { const s = new Shape().box(-5.2, 1.05, -1.25, 3.2, 3.8, 1.25, rgb(0xe8e9ea), PAINT).box(-5.2, .75, -1, 5.4, 1.05, 1, DARK).box(3.5, .7, -1.2, 5.6, 3.1, 1.2, WHITE, PAINT).box(5.6, 1.7, -1.05, 5.63, 2.8, 1.05, DARK, PANE).box(4.4, 1.75, -1.23, 5.3, 2.7, 1.23, DARK, PANE).box(-5.1, 2, -1.27, 3.1, 2.7, 1.27, WHITE, TINTED); for (const x of [-4.2, -3, 1.9, 4.6]) for (const z of [-1, 1]) s.wheel(x, .5, z, .5, .32, RUBBER); return s },
  /** kinds and looks: see trees.ts */
  tree: (k, plain = 0) => grown(new Shape(), k, plain),
  bush: k => new Shape().leaves(0, .38, 0, .55, .42, 70, .15, k + 9),
  hedge: () => { const s = new Shape(), c: Rgb = [.72, .72, .72], y = (x: number) => 1.08 + .05 * Math.sin(x * 12.6), z = (x: number) => .29 + .03 * Math.cos(x * 12.6); for (let k = 0; k < 4; k++) { const a = -.5 + k / 4, b = a + .25; for (const m of [1, -1]) { const q: V3[] = [[m > 0 ? a : b, 0, m * .26], [m > 0 ? b : a, 0, m * .26], [m > 0 ? b : a, .92, m * z(b)], [m > 0 ? a : b, .92, m * z(a)]]; s.quad(q[0], q[1], q[2], q[3], c, LEAF).quad(q[3], q[2], [m > 0 ? b : a, y(b), m * .17], [m > 0 ? a : b, y(a), m * .17], [.9, .9, .9], LEAF) } s.quad([a, y(a), .17], [b, y(b), .17], [b, y(b), -.17], [a, y(a), -.17], WHITE, LEAF) } for (const m of [1, -1]) s.quad([m * .5, 0, m * .26], [m * .5, 0, -m * .26], [m * .5, 1.05, -m * .24], [m * .5, 1.05, m * .24], c, LEAF); return s.leaves(0, .66, 0, .5, .46, 9, .11, 4, .3) },
  flowers: k => { const s = new Shape(), c = [0xd8433b, 0xf0c33c, 0xc75fa8, 0xf4f0e6].map(rgb); for (let i = 0; i < 12; i++) { const x = Math.sin(i * 5.1 + k) * .5, z = Math.cos(i * 3.7 + k) * .28, h = .2 + .12 * Math.abs(Math.sin(i * 2.3)); s.blob(x, h * .5, z, .1, h * .5, rgb(0x55803a), i, 1); s.box(x - .045, h, z - .045, x + .045, h + .07, z + .045, c[(i + k) % 4]) } return s },
  table: () => { const s = new Shape().round(0, 0, 0, .72, .03, .03, 6, DARK, STEEL).round(0, .72, 0, .76, .45, .45, 14, rgb(0xb08a5b)); for (const a of [.4, 2.5, 4.6]) { const x = .8 * Math.cos(a), z = .8 * Math.sin(a); s.box(x - .2, .42, z - .2, x + .2, .46, z + .2, rgb(0x8d6a43)).box(x - .2 + .36 * +(x > 0), .46, z - .2, x - .16 + .36 * +(x > 0), .85, z + .2, rgb(0x8d6a43)); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.box(x + i * .17 - .015, 0, z + j * .17 - .015, x + i * .17 + .015, .42, z + j * .17 + .015, DARK) } return s },
  parasol: () => { const s = new Shape().round(0, 0, 0, 2.5, .025, .025, 6, FRAME); for (let k = 0; k < 8; k++) { const p = (i: number): V3 => [1.4 * Math.cos(i * .7854), 2.05, -1.4 * Math.sin(i * .7854)]; s.tri(p(k), p(k + 1), [0, 2.55, 0], k % 2 ? [.94, .92, .87] : WHITE, k % 2 ? FIXED : TINTED).tri(p(k + 1), p(k), [0, 2.54, 0], [.6, .58, .54]) } return s },
  bench: () => new Shape().box(-.9, .42, -.22, .9, .47, .22, rgb(0x9a7248)).box(-.9, .6, -.26, .9, .85, -.22, rgb(0x9a7248)).box(-.75, 0, -.2, -.69, .6, .2, DARK).box(.69, 0, -.2, .75, .6, .2, DARK),
  bike: () => { const s = new Shape(); for (const z of [-.5, .5]) for (let k = 0; k < 10; k++) { const p = (i: number, r: number): V3 => [0, .34 + r * Math.sin(i * .62832), z + r * Math.cos(i * .62832)], a = p(k, .34), b = p(k + 1, .34), c = p(k + 1, .29), d = p(k, .29); s.quad(a, b, c, d, RUBBER).quad(d, c, b, a, RUBBER) } return s.box(-.02, .34, -.45, .02, .39, .1, WHITE, PAINT).box(-.02, .39, -.22, .02, .85, -.18, WHITE, PAINT).box(-.02, .68, -.2, .02, .72, .3, WHITE, PAINT).box(-.02, .35, .28, .02, .95, .33, WHITE, PAINT).box(-.25, .94, .26, .25, .97, .3, DARK).box(-.07, .85, -.32, .07, .9, -.1, RUBBER) },
  bin: () => new Shape().box(-.3, .06, -.35, .3, 1, .35, WHITE, TINTED).box(-.32, 1, -.37, .32, 1.07, .37, DARK),
  signal: () => new Shape().round(0, 0, 0, 3.4, .06, .06, 8, GREY, STEEL).box(-.15, 2.5, .04, .15, 3.4, .24, DARK).box(-.09, 3.13, .24, .09, 3.31, .26, rgb(0xd03a2c)).box(-.09, 2.86, .24, .09, 3.04, .26, rgb(0x6b5a22)).box(-.09, 2.59, .24, .09, 2.77, .26, rgb(0x24543a)),
  lamp: () => new Shape().round(0, 0, 0, 6, .08, .05, 8, DARK, STEEL).box(-.05, 5.95, -.05, .05, 6.03, 1.3, DARK, STEEL).box(-.13, 5.9, .8, .13, 5.96, 1.35, rgb(0xfff3d0)),
  fence: () => { const s = new Shape().box(-1.25, 0, -.03, -1.19, 1.9, .03, WHITE, TINTED).box(-1.25, .08, -.015, 1.25, .12, .015, WHITE, TINTED).box(-1.25, 1.75, -.015, 1.25, 1.79, .015, WHITE, TINTED); for (let x = -1.05; x < 1.2; x += .2) s.box(x - .009, .1, -.009, x + .009, 1.85, .009, WHITE, TINTED); return s },
  picket: () => { const s = new Shape().box(-.75, .3, -.03, .75, .37, 0, WHITE, TINTED).box(-.75, .7, -.03, .75, .77, 0, WHITE, TINTED); for (let k = 0; k < 9; k++) s.box(-.72 + k * .1667, .06, 0, -.62 + k * .1667, .95, .025, WHITE, TINTED); return s },
  /** a round column with its foot and head */
  column: h => new Shape().box(-.48, 0, -.48, .48, .25, .48, WHITE, TINTED).round(0, .25, 0, h - .3, .36, .3, 14, WHITE, TINTED).box(-.45, h - .3, -.45, .45, h, .45, WHITE, TINTED),
  clock: () => new Shape().quad([-.75, -.75, .02], [.75, -.75, .02], [.75, .75, .02], [-.75, .75, .02], rgb(0x39404a)).quad([-.64, -.64, .04], [.64, -.64, .04], [.64, .64, .04], [-.64, .64, .04], rgb(0xf4f1e6)).quad([-.04, 0, .06], [.04, 0, .06], [.04, .52, .06], [-.04, .52, .06], DARK).quad([0, -.04, .06], [.38, -.04, .06], [.38, .04, .06], [0, .04, .06], DARK),
  dome: () => { const s = new Shape(); for (let k = 0; k < 5; k++) { const a = k * .314, b = (k + 1) * .314; s.round(0, .3 + 2.3 * Math.sin(a), 0, .3 + 2.3 * Math.sin(b), 2.3 * Math.cos(a), Math.max(.05, 2.3 * Math.cos(b)), 16, WHITE, TINTED) } return s.round(0, 0, 0, .3, 2.45, 2.4, 16, STONE).round(0, 2.5, 0, 4, .08, .03, 6, GREY, STEEL) },
  /** small windows behind bars */
  bars: (w, h) => { const s = glazed(w, h, 0, 0, .06, DARK, FIXED); for (let k = 0; k <= 6; k++) { const x = -w / 2 + .05 + (w - .1) * k / 6; s.box(x - .015, 0, -.06, x + .015, h, -.03, GREY, STEEL) } return s },
  /** a square sign with an H, for hospitals */
  hsign: w => { const s = new Shape().box(-w / 2, 0, 0, w / 2, w, .15, rgb(0x1d5fa8)), t = w * .1; for (const [a, b, c, d] of [[-.28, .2, -.28 + .1, .8], [.18, .2, .28, .8], [-.18, .45, .18, .55]]) s.box(a * w, b * w, .15, c * w, d * w, .15 + t * .1, WHITE); return s },
  /** HOTEL in letters of this height, next to each other or, `down`, below each other; both to be read from the front */
  hotel: (h, down = 0) => {
    const s = new Shape(), w = h * .62, t = h * .19, gap = h * .2, LETTERS = [[[0, 0, t, h], [w - t, 0, w, h], [t, h / 2 - t / 2, w - t, h / 2 + t / 2]], [[0, 0, t, h], [w - t, 0, w, h], [t, 0, w - t, t], [t, h - t, w - t, h]], [[w / 2 - t / 2, 0, w / 2 + t / 2, h - t], [0, h - t, w, h]], [[0, 0, t, h], [t, 0, w, t], [t, h - t, w, h], [t, h / 2 - t / 2, w * .85, h / 2 + t / 2]], [[0, 0, t, h], [t, 0, w, t]]]
    const long = 5 * w + 4 * gap, high = 5 * h + 6 * gap
    if (down) s.box(-w / 2 - gap, 0, 0, w / 2 + gap, high, .16, WHITE, TINTED)
    else for (const y of [h * .2, h * .75]) s.box(-long / 2, y, -.06, long / 2, y + .06, 0, DARK, STEEL)
    LETTERS.forEach((l, k) => { const x = down ? -w / 2 : -long / 2 + k * (w + gap), y = down ? high - (k + 1) * (h + gap) : 0; for (const [a, b, c, d] of l) down ? s.box(x + a, y + b, .16, x + c, y + d, .22, FRAME) : s.box(x + a, y + b, 0, x + c, y + d, .12, WHITE, TINTED) })
    return s
  },
  lounger: () => new Shape().box(-.32, .28, -.35, .32, .36, .95, rgb(0xf4f0e6)).quad([-.32, .36, -.35], [.32, .36, -.35], [.32, .75, -.95], [-.32, .75, -.95], rgb(0xf4f0e6)).quad([.32, .3, -.35], [-.32, .3, -.35], [-.32, .69, -.95], [.32, .69, -.95], rgb(0xd8d2c4)).box(-.3, 0, -.3, -.24, .28, -.24, DARK).box(.24, 0, -.3, .3, .28, -.24, DARK).box(-.3, 0, .8, -.24, .28, .86, DARK).box(.24, 0, .8, .3, .28, .86, DARK),
  helipad: () => { const s = new Shape(), ring = (r0: number, r1: number, y: number, c: Rgb) => { for (let k = 0; k < 32; k++) { const p = (i: number, r: number): V3 => [r * Math.cos(i / 32 * 6.2832), y, -r * Math.sin(i / 32 * 6.2832)]; if (r0) s.quad(p(k, r0), p(k, r1), p(k + 1, r1), p(k + 1, r0), c); else s.tri([0, y, 0], p(k, r1), p(k + 1, r1), c) } }; ring(0, 5.4, .02, rgb(0x3f6b58)); ring(4.6, 5, .04, WHITE); for (const [a, b, c, d] of [[-1.4, -1.8, -.8, 1.8], [.8, -1.8, 1.4, 1.8], [-.8, -.3, .8, .3]]) s.quad([a, .05, d], [c, .05, d], [c, .05, b], [a, .05, b], WHITE); return s },
  mast: () => new Shape().round(0, 0, 0, 7, .09, .04, 6, GREY, STEEL).box(-.7, 5.2, -.03, .7, 5.26, .03, GREY, STEEL).box(-.03, 6, -.5, .03, 6.06, .5, GREY, STEEL).round(.3, 3.6, 0, 3.7, .45, .45, 12, FRAME),
  bluelamp: () => new Shape().box(-.05, 0, 0, .05, .08, .25, DARK).box(-.13, -.35, .1, .13, 0, .36, rgb(0x2a62d8), PAINT),
  /** blue lights on the roof of a car, and a stripe along its sides */
  beacon: () => new Shape().box(-.55, 1.44, -.5, -.3, 1.56, .5, rgb(0x2a62d8), PAINT).box(-1.7, .6, -.88, 1.7, .78, -.865, rgb(0x2458b8), PAINT).box(-1.7, .6, .865, 1.7, .78, .88, rgb(0x2458b8), PAINT),
  ambulance: () => { const s = new Shape().box(-2.7, .45, -1, 1.2, 2.7, 1, rgb(0xf5f3e8), PAINT).box(1.2, .45, -.98, 2.7, 1.25, .98, rgb(0xf5f3e8), PAINT).box(1.2, 1.25, -.92, 2, 2.1, .92, DARK, PANE).box(-2.72, 1.05, -1.02, 1.21, 1.4, 1.02, rgb(0xe0562a), PAINT).box(.5, 2.7, -.7, .8, 2.88, .7, rgb(0x2a62d8), PAINT); for (const x of [-1.7, 1.7]) for (const z of [-.88, .88]) s.wheel(x, .38, z, .38, .24, RUBBER); return s },
  /** a fire engine with its ladder */
  engine: () => { const s = new Shape(), red = rgb(0xb3231c); s.box(-4, .6, -1.2, 2, 2.9, 1.2, red, PAINT).box(2.05, .6, -1.2, 4, 2.7, 1.2, red, PAINT).box(4, 1.5, -1.05, 4.03, 2.5, 1.05, DARK, PANE).box(2.4, 1.55, -1.22, 3.7, 2.45, 1.22, DARK, PANE).box(-4.02, 1.1, -1.22, 4.02, 1.3, 1.22, WHITE, PAINT).box(2.6, 2.7, -.9, 3, 2.9, .9, rgb(0x2a62d8), PAINT); for (const z of [-.35, .35]) s.box(-4.3, 3.1, z - .04, 2.2, 3.2, z + .04, GREY, STEEL); for (let x = -4.1; x < 2; x += .45) s.box(x, 3.12, -.33, x + .06, 3.18, .33, GREY, STEEL); for (const x of [-2.6, 2.9]) for (const z of [-1.05, 1.05]) s.wheel(x, .5, z, .5, .3, RUBBER); for (const z of [-1.22, 1.2]) for (const x of [-3.7, -1.9, -.1]) s.box(x, 1.45, z, x + 1.6, 2.7, z + .02, rgb(0xc9ccd0), STEEL); return s },
  bus: () => { const s = new Shape().box(-6, .35, -1.25, 6, 1.45, 1.25, WHITE, TINTED).box(-5.95, 1.45, -1.2, 5.95, 2.65, 1.2, DARK, PANE).box(-6, 2.65, -1.25, 6, 3.05, 1.25, WHITE, TINTED).box(-3, 3.05, -.9, 2, 3.3, .9, FRAME); for (const x of [-5.9, -4, -1.6, .6, 2.9, 5.2]) for (const z of [-1.24, 1.2]) s.box(x, 1.45, z, x + .14, 2.65, z + .04, WHITE, TINTED); for (const x of [-3.7, 3.6]) for (const z of [-1.1, 1.1]) s.wheel(x, .5, z, .5, .32, RUBBER); return s.box(6, .6, -.95, 6.04, .8, -.6, rgb(0xf5f3e6)).box(6, .6, .6, 6.04, .8, .95, rgb(0xf5f3e6)).box(6, 2.7, -.7, 6.05, 3, .7, rgb(0xf0b93c)) },
  /** cooling fins and the three posts where lines come in */
  transformer: () => { const s = new Shape(); for (const z of [-1.9, 1.5]) for (let x = -1.7; x < 1.8; x += .35) s.box(x, .5, z, x + .08, 2.7, z + .4, GREY, STEEL); for (const x of [-1.2, 0, 1.2]) for (let k = 0; k < 5; k++) s.round(x, 3.2 + k * .28, 0, 3.42 + k * .28, .22, .14, 8, rgb(0x7a4a34)); return s },
  insulators: () => { const s = new Shape(); for (const x of [-3, 0, 3]) for (let k = 0; k < 5; k++) s.round(x, -1.3 + k * .26, 0, -1.1 + k * .26, .17, .17, 8, rgb(0xb9cfca)); return s },
  /** a heavy machine on studded wheels that presses waste together */
  compactor: () => { const s = new Shape().box(-2.6, 1, -1.1, 1.4, 2.3, 1.1, WHITE, PAINT).box(-.9, 2.3, -.9, 1, 3.7, .9, DARK, PANE).box(-1, 3.7, -1, 1.1, 3.85, 1, WHITE, PAINT).box(3, .2, -2, 3.25, 2.1, 2, WHITE, PAINT).box(1.4, .8, -.9, 3, 1.05, -.7, GREY, STEEL).box(1.4, .8, .7, 3, 1.05, .9, GREY, STEEL); for (const x of [-1.8, 1.4]) for (const z of [-1.35, 1.35]) s.wheel(x, .85, z, .85, .9, GREY); return s },
  /** a fish, upright above a door */
  fish: () => { const s = new Shape(); for (const m of [1, -1]) { const z = .12 * m, q: V3[] = Array.from({ length: 14 }, (_, k): V3 => [1.5 * Math.cos(k / 14 * 6.2832), .8 + .62 * Math.sin(k / 14 * 6.2832), z]); for (let k = 0; k < 14; k++) { const a = q[k], b = q[(k + 1) % 14]; if (m > 0) s.tri([0, .8, z], a, b, WHITE, TINTED); else s.tri([0, .8, z], b, a, WHITE, TINTED) } const t: V3[] = [[1.3, .8, z], [2.3, .1, z], [2.3, 1.5, z]]; if (m > 0) s.tri(t[0], t[1], t[2], WHITE, TINTED); else s.tri(t[0], t[2], t[1], WHITE, TINTED) } return s.box(-1, .95, -.14, -.8, 1.15, .14, DARK) },
  hoop: () => new Shape().round(0, 0, -.3, 3.6, .07, .06, 6, GREY, STEEL).box(-.05, 3.3, -.3, .05, 3.4, .3, GREY, STEEL).box(-.9, 2.9, .3, .9, 3.95, .35, FRAME).box(-.23, 3.02, .35, .23, 3.06, .8, rgb(0xd8622a)),
  goal: () => { const s = new Shape(); for (const x of [-2.5, 2.5]) s.box(x - .05, 0, 0, x + .05, 2.1, .1, FRAME).box(x - .03, 0, -.9, x + .03, .06, 0, FRAME); s.box(-2.55, 2.1, 0, 2.55, 2.2, .1, FRAME).box(-2.5, 0, -.93, 2.5, .06, -.87, FRAME); for (let k = 0; k <= 10; k++) s.quad([-2.5 + k * .5 - .01, 2.1, 0], [-2.5 + k * .5 - .01, .03, -.9], [-2.5 + k * .5 + .01, .03, -.9], [-2.5 + k * .5 + .01, 2.1, 0], FRAME); return s },
  swing: () => { const s = new Shape(); for (const x of [-1.9, 1.9]) for (const e of [-1, 1]) s.quad([x - .05, 0, e], [x + .05, 0, e], [x + .05, 2.4, 0], [x - .05, 2.4, 0], WHITE, TINTED).quad([x + .05, 0, e], [x - .05, 0, e], [x - .05, 2.4, 0], [x + .05, 2.4, 0], WHITE, TINTED); s.box(-1.95, 2.36, -.05, 1.95, 2.46, .05, WHITE, TINTED); for (const x of [-.95, .95]) { s.box(x - .25, .5, -.12, x + .25, .54, .12, DARK); for (const e of [-.23, .23]) s.box(x + e - .012, .52, -.012, x + e + .012, 2.4, .012, GREY, STEEL) } return s },
  slide: () => { const s = new Shape(), w = .32; s.box(-.5, 1.5, -1.9, .5, 1.58, -.9, rgb(0x9a7248)); for (const x of [-.46, .46]) for (const z of [-1.86, -.94]) s.box(x - .05, 0, z - .05, x + .05, 2.4, z + .05, rgb(0x9a7248)); s.quad([-w, .25, 1.6], [w, .25, 1.6], [w, 1.58, -.9], [-w, 1.58, -.9], WHITE, TINTED).quad([w, .2, 1.6], [-w, .2, 1.6], [-w, 1.5, -.9], [w, 1.5, -.9], WHITE, TINTED); for (const x of [-w, w]) s.quad([x, .25, 1.6], [x, 1.58, -.9], [x, 1.78, -.9], [x, .45, 1.6], WHITE, TINTED).quad([x, .45, 1.6], [x, 1.78, -.9], [x, 1.58, -.9], [x, .25, 1.6], WHITE, TINTED); for (let k = 0; k < 5; k++) s.box(-.4, .25 + k * .28, -2.1, .4, .3 + k * .28, -1.95, GREY, STEEL); return s.tri([-.6, 2.4, -1.4], [.6, 2.4, -1.4], [0, 3, -1.4], WHITE, TINTED).quad([-.7, 2.35, -.8], [.7, 2.35, -.8], [.7, 2.9, -1.4], [-.7, 2.9, -1.4], WHITE, TINTED).quad([.7, 2.35, -2], [-.7, 2.35, -2], [-.7, 2.9, -1.4], [.7, 2.9, -1.4], WHITE, TINTED) },
  /** a frame of bars to climb */
  climber: () => { const s = new Shape(), t = .04; for (const x of [-1.2, 0, 1.2]) for (const z of [-1.2, 0, 1.2]) s.box(x - t, 0, z - t, x + t, x || z ? 1.8 : 2.8, z + t, WHITE, TINTED); for (const y of [.9, 1.8]) for (const e of [-1.2, 0, 1.2]) s.box(-1.2, y - t, e - t, 1.2, y + t, e + t, WHITE, TINTED).box(e - t, y - t, -1.2, e + t, y + t, 1.2, WHITE, TINTED); return s },
  /** a round basin, a bowl on a column in its middle, and jets of water */
  fountain: r => {
    const s = new Shape(), rim = rgb(0xbdb6a8), foam = rgb(0xe9f1f4)
    s.round(0, 0, 0, .55, r, r, 28, rim)
    for (let k = 0; k < 28; k++) { const p = (i: number, q: number, y: number): V3 => [q * Math.cos(i / 28 * 6.2832), y, -q * Math.sin(i / 28 * 6.2832)]; s.quad(p(k, r * .86, .56), p(k, r + .1, .56), p(k + 1, r + .1, .56), p(k + 1, r * .86, .56), STONE); s.tri([0, .565, 0], p(k, r * .86, .565), p(k + 1, r * .86, .565), WHITE, PANE) }
    s.round(0, .5, 0, 1.3, .22, .16, 10, rim).round(0, 1.3, 0, 1.55, .2, r * .3, 16, rim).round(0, 1.55, 0, 2.6, .07, .02, 6, foam)
    const jet = (a: number, r0: number, r1: number, y0: number, y1: number, top: number) => { for (let i = 0; i < 6; i++) { const q = (t: number): V3 => { const e = r0 + (r1 - r0) * t; return [e * Math.cos(a), y0 + (y1 - y0) * t + 4 * top * t * (1 - t), -e * Math.sin(a)] }, [x, y, z] = q(i / 6), [X, Y, Z] = q((i + 1) / 6), w = .035, u = -Math.sin(a) * w, v = -Math.cos(a) * w; s.quad([x - u, y, z - v], [x + u, y, z + v], [X + u, Y, Z + v], [X - u, Y, Z - v], foam).quad([X - u, Y, Z - v], [X + u, Y, Z + v], [x + u, y, z + v], [x - u, y, z - v], foam).quad([x, y - w, z], [X, Y - w, Z], [X, Y + w, Z], [x, y + w, z], foam).quad([x, y + w, z], [X, Y + w, Z], [X, Y - w, Z], [x, y - w, z], foam) } }
    for (let k = 0; k < 8; k++) jet(k / 8 * 6.2832, r * .28, r * .6, 1.5, .56, .12)
    for (let k = 0; k < 10; k++) jet((k + .5) / 10 * 6.2832, r * .82, r * .4, .56, .56, r * .3)
    return s
  },
  reeds: () => { const s = new Shape(); for (let k = 0; k < 14; k++) { const a = k * 2.4, q = .12 + .3 * (k * 7 % 10) / 10, x = q * Math.cos(a), z = q * Math.sin(a), h = .7 + .7 * (k * 3 % 7) / 7, c = rgb([0x6f7f3e, 0x84904a, 0x5d7038][k % 3]), t: V3 = [x * 1.7, h, z * 1.7]; s.tri([x - .03, 0, z], [x + .03, 0, z], t, c).tri([x + .03, 0, z], [x - .03, 0, z], t, c); if (k % 4 === 0) s.box(t[0] - .025, h - .1, t[2] - .025, t[0] + .025, h + .16, t[2] + .025, rgb(0x5b3d26)) } return s },
  stone: () => new Shape().blob(0, .12, 0, .55, .34, rgb(0x9a968c), 3, 1),
  /** boards on posts that reach l metres out along z */
  jetty: l => { const s = new Shape(), wood = rgb(0x8d6f4e); for (let z = 0; z < l; z += .3) s.box(-.8, 0, z, .8, .07, z + .27, wood); for (let z = .3; z <= l; z += Math.max(1, (l - .5) / 2)) for (const x of [-.75, .75]) s.box(x - .07, -1.2, z - .07, x + .07, .35, z + .07, rgb(0x6b5238)); return s },
  shed: () => new Shape().box(-1.3, 0, -1, 1.3, 2, 1, WHITE, TINTED).quad([-1.5, 1.95, 1.2], [1.5, 1.95, 1.2], [1.5, 2.45, -1.2], [-1.5, 2.45, -1.2], DARK).quad([-1.5, 1.9, 1.2], [-1.5, 2.4, -1.2], [1.5, 2.4, -1.2], [1.5, 1.9, 1.2], DARK).box(-.4, .05, 1, .4, 1.85, 1.03, rgb(0x5b4a3a)),
}
/** a window raised above its origin */
const glazedAt = (w: number, h: number, up: number) => { const s = glazed(w, h, 1, 0, .06, FRAME, FIXED, PANE, .1); for (let k = 1; k < s.pos.length; k += 3) s.pos[k] += up; return [s] }

const made = new Map<string, Shape>()
/** the piece of this name, made once */
export const piece = (name: string) => {
  let s = made.get(name)
  if (!s) { const [kind, ...n] = name.split(':'); made.set(name, s = PIECES[kind](...n.map(Number))) }
  return s
}

/** a hole in a wall and what fills it */
export interface Opening { w: number; h: number; /** above the floor */ up: number; fit?: string; tint?: Rgb }
/** pieces of one name: where each stands (3 rows of 4), its colour and a number of its own */
export interface Placed { at: number[]; hue: number[] }

/**
 * Collects what a building consists of. Rules work in the frame of the building: x to the right as seen from the street,
 * y up from the ground floor, z towards the street, with the front wall at z = 0.
 */
export class Kit {
  surfaces = new Surfaces(); pieces = new Map<string, Placed>()
  /** middle of the front wall, height of the ground floor, unit vectors to the right and towards the street */
  ox = 0; oy = 0; oz = 0; rx = 1; rz = 0; bx = 0; bz = 1; seed = 0; count = 0
  /** a plain version to be seen from afar: no pieces but trees, no small parts, one row of like windows per storey */
  far: boolean
  /** where vehicles cross the pavement to get in: corners x, z on the map, from just inside the plot to over the pavement */
  gates: number[][] = []
  constructor(far = false) { this.far = far }
  frame(ox: number, oy: number, oz: number, bx: number, bz: number, seed: number) { Object.assign(this, { ox, oy, oz, bx, bz, rx: bz, rz: -bx, seed }) }
  out([x, y, z]: V3): V3 { return [this.ox + this.rx * x + this.bx * z, this.oy + y, this.oz + this.rz * x + this.bz * z] }
  dir([x, y, z]: V3): V3 { return [this.rx * x + this.bx * z, y, this.rz * x + this.bz * z] }

  face(pts: V3[], uv: [number, number][], kind: number, tint: Rgb, bay: readonly number[] = [0, 0, 0, 0]) {
    const s = this.surfaces, up = normal(pts[0], pts[1], pts[2]), n = this.dir(up)
    if (this.far && (up[1] < -.3 || kind === PLAIN && Math.hypot(...[0, 1, 2].map(k => pts[2][k] - pts[0][k])) * Math.min(Math.hypot(...[0, 1, 2].map(k => pts[1][k] - pts[0][k])), Math.hypot(...[0, 1, 2].map(k => pts[2][k] - pts[1][k]))) < 6)) return
    for (let k = 1; k + 1 < pts.length; k++) for (const i of [0, k, k + 1]) { s.pos.push(...this.out(pts[i])); s.nor.push(...n); s.uv.push(...uv[i]); s.bay.push(...bay); s.tint.push(...tint, kind) }
  }
  /** a flat piece with its pattern in metres from its first corner */
  flat(pts: V3[], kind: number, tint: Rgb) {
    const [a, b] = pts, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, u = [0, 1, 2].map(k => (b[k] - a[k]) / l), n = normal(pts[0], pts[1], pts[2]), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
    this.face(pts, pts.map(p => [u, v].map(d => d[0] * (p[0] - a[0]) + d[1] * (p[1] - a[1]) + d[2] * (p[2] - a[2])) as [number, number]), kind, tint)
  }
  /** from corner to corner, without its underside */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: number, tint: Rgb, top = kind, topTint = tint) {
    this.flat([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], kind, tint); this.flat([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], kind, tint)
    this.flat([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], kind, tint); this.flat([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], kind, tint)
    this.flat([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], top, topTint)
  }

  /** which kinds of trees are planted here */
  grove: readonly number[] = [0, 1, 2]
  /** a tree of a kind that is planted here; `pick` from 0 to 1 */
  tree(pick: number, x: number, y: number, z: number, turn: number, tint: Rgb, tall: number) {
    const k = this.grove[Math.min(this.grove.length - 1, pick * this.grove.length | 0)]
    // needles are darker than leaves
    this.put(`tree:${this.far ? afar(k) : k}`, x, y, z, turn, k === FIR || k === CYPRESS ? [tint[0] * .55, tint[1] * .72, tint[2] * .85] : tint, tall * (k === PALM || k === CYPRESS ? 1.15 : 1))
  }
  /** turn: about the upright axis; tilt and pitch: before that, about the piece's own x and z axis */
  put(name: string, x: number, y: number, z: number, turn = 0, tint: Rgb = WHITE, size = 1, tilt = 0, pitch = 0) {
    if (this.far && !name.startsWith('tree')) return
    let p = this.pieces.get(name)
    if (!p) this.pieces.set(name, p = { at: [], hue: [] })
    const c = Math.cos(turn), s = Math.sin(turn), ct = Math.cos(tilt), st = Math.sin(tilt)
    const cp = Math.cos(pitch) * size, sp = Math.sin(pitch) * size, X: V3 = [c, 0, -s], Y: V3 = [s * st, ct, c * st], Z: V3 = [s * ct * size, -st * size, c * ct * size], mix = (u: number, v: number) => this.dir([0, 1, 2].map(k => X[k] * u + Y[k] * v) as V3)
    const a = mix(cp, sp), b = mix(-sp, cp), d = this.dir(Z), o = this.out([x, y, z])
    for (let k = 0; k < 3; k++) p.at.push(a[k], b[k], d[k], o[k])
    p.hue.push(...tint, (this.seed * 31 + ++this.count * 57 & 1023) / 1024)
  }

  /**
   * One storey of a wall from a to b (left to right as seen from outside). It gets as many bays as fit, all alike in width:
   * a longer wall has more windows, not wider ones. `cell` says what is in each bay.
   */
  storey(a: [number, number], b: [number, number], y: number, h: number, pitch: number, kind: number, tint: Rgb, cell?: (k: number, n: number) => Opening | undefined, margin = .35, top?: (x: number) => number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, turn = Math.atan2(-dz, dx)
    const n = cell ? Math.max(0, Math.floor((l - 2 * margin) / pitch + .25)) : 0, wide = n ? (l - 2 * margin) / n : 0
    const strip = (from: number, to: number, o?: Opening) => {
      if (to - from < 1e-3) return
      const p = (x: number, t: number): V3 => [a[0] + dx * x, y + t, a[1] + dz * x], start = o ? from : 0
      this.face([p(from, 0), p(to, 0), p(to, h), p(from, h)], [[from - start, 0], [to - start, 0], [to - start, h], [from - start, h]], kind, tint, o ? [wide, o.w, o.up, o.up + o.h] : undefined)
    }
    if (!n) { strip(0, l); return 0 }
    if (this.far) {
      const o = cell!(Math.min(1, n - 1), n) ?? cell!(0, n), w = l / n
      if (o && o.w < w) this.face([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]]], [[0, 0], [l, 0], [l, h], [0, h]], kind, tint, [w, o.w, o.up, o.up + o.h]); else strip(0, l)
      return n
    }
    strip(0, margin); strip(l - margin, l)
    let from = 0, last: Opening | undefined
    const same = (p?: Opening, q?: Opening) => p === q || !!p && !!q && p.w === q.w && p.h === q.h && p.up === q.up
    for (let k = 0; k <= n; k++) {
      let o = k < n ? cell!(k, n) : undefined
      if (o && o.w > wide - .1) o = undefined
      if (k === n || k && !same(o, last)) { strip(margin + from * wide, margin + k * wide, last); from = k }
      last = o
      const x = margin + (k + .5) * wide
      if (o?.fit) this.put(o.fit, a[0] + dx * x, y + o.up, a[1] + dz * x, turn, o.tint)
    }
    return n
  }
}
