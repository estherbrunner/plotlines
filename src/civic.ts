/** Public buildings: schools, universities, hospitals, police, fire stations, courts, prisons and town halls. Plants are in works.ts, landmarks in landmarks.ts. Each fits its blocks to the plot and fills the yard with what belongs there. */
import { ASPHALT, BRICK, CONCRETE, GRASS, GRAVEL, METAL, PAVING, PLAIN, PLASTER, TILES, WOOD, rgb, type Opening, type Rgb, type V3 } from './kit.ts'
import { unit } from './rng.ts'
import { CLADDING, DARK_FRAME, FLAT_WALLS, GREENS, LAWN, LINE, OLD_BRICK, ROOFS, SLABS, STONE, STONES, TAR, clamp, darker, facade, plant, type Lot, type Pattern, type Skin } from './patterns.ts'

/** Which part of a public building stands on a plot: 0 the main one, on the largest plot, then the others by size. `seed` is the same for all of them, so that they look alike. */
export interface Civic { part: number; of: number; size: number; seed: number; /** a long park beside water, which lies behind its plots: 1 a creek, 2 a river, 3 a lake, 4 the sea */ walk?: number; /** where ways lead on to the next plot of a park, x and z as for the plot */ gates?: [number, number][]; /** which stretches of the border of its ground lie between the plots of a park */ open?: number[] }
import type { Work } from './works.ts'
import { MARKS, type Mark } from './landmarks.ts'
export type CivicId = 'works' | 'depot' | 'landmark' | 'school' | 'university' | 'hospital' | 'police' | 'fire' | 'court' | 'prison' | 'hall' | 'park'
type Trade = 'primary' | 'secondary' | 'vocational' | 'branch'
/** floor space in m² at size 1, the most floors, and what the plots after the first are for */
interface Program { id: CivicId; trade?: Trade; room: number; most: number; parts: string[] }
const PROGRAMS: Record<number, Program> = {
  0: { id: 'police', room: 1800, most: 5, parts: ['yard', 'block', 'yard'] },
  1: { id: 'fire', room: 1300, most: 3, parts: ['yard', 'block', 'yard'] },
  2: { id: 'school', trade: 'primary', room: 3200, most: 4, parts: ['gym', 'play', 'block', 'block', 'play', 'block', 'green'] },
  3: { id: 'hospital', room: 20000, most: 12, parts: ['block', 'block', 'green', 'block', 'cars', 'block', 'green'] },
  8: { id: 'school', trade: 'secondary', room: 8000, most: 5, parts: ['gym', 'block', 'sport', 'block', 'block', 'green', 'block'] },
  9: { id: 'park', room: 0, most: 1, parts: ['green'] },
  10: { id: 'school', trade: 'vocational', room: 5500, most: 5, parts: ['works', 'block', 'cars', 'works', 'block', 'green', 'block'] },
  11: { id: 'university', room: 12000, most: 7, parts: ['library', 'block', 'green', 'block', 'block', 'green', 'block'] },
  16: { id: 'prison', room: 5000, most: 4, parts: ['main'] },
  17: { id: 'court', room: 2200, most: 5, parts: ['block', 'green'] },
  18: { id: 'hall', room: 2400, most: 8, parts: ['block', 'green', 'block', 'block'] },
}
/** plants, by kind and class */
const WORKS: Record<number, [Work, Work, Work]> = { 4: ['well', 'waterworks', 'lake'], 5: ['coal', 'gas', 'solar'], 6: ['landfill', 'incinerator', 'recycling'], 7: ['ponds', 'sewage', 'biological'] }
const OPEN = new Set(['play', 'sport', 'green', 'cars', 'yard']), LOW = new Set(['gym', 'works'])
/** What the plots of a public building hold, from its kind, its size and the area of each plot; undefined where there is no pattern yet. */
export const civicOf = (kind: number, size: number, areas: number[], seed: number, branch = false, /** its class, and which landmark it is */ level = 1, mark = -1, walk?: number): { id: CivicId; trade?: Trade | Work | Mark; floors: number; civic: Civic }[] | undefined => {
  const p = PROGRAMS[kind], order = areas.map((_, i) => i).sort((a, b) => areas[b] - areas[a]), part = areas.map((_, i) => order.indexOf(i)), one = (id: CivicId, trade?: Work | Mark) => areas.map((_, i) => ({ id, trade, floors: 1, civic: { part: part[i], of: areas.length, size, seed } }))
  if (mark >= 0) return one('landmark', MARKS[mark])
  if (kind in WORKS) return one('works', WORKS[kind][level])
  if (kind === 15) return one('depot')
  if (!p) return
  // the floor space is spread over the plots with buildings; small plots are built up more densely
  const built = areas.reduce((s, a, i) => { const role = roleOf(p, part[i]); return s + (OPEN.has(role) || LOW.has(role) ? 0 : a * cover(a)) }, 0), floors = clamp(Math.round(p.room * size / Math.max(1, built)), p.id === 'park' || p.id === 'fire' || p.trade === 'primary' ? 1 : 2, p.most)
  return areas.map((_, i) => ({ id: p.id, trade: branch ? 'branch' : p.trade, floors, civic: { part: part[i], of: areas.length, size, seed, walk } }))
}
const cover = (area: number) => clamp(.55 - area / 40000, .22, .5)
const roleOf = (p: Program, part: number) => part ? p.parts[(part - 1) % p.parts.length] : 'main'

export interface Box { x0: number; x1: number; z0: number; z1: number; f: number }
/** Blocks for a zone of the plot: one along the street, wings behind it if more is needed, and where the plot is deep the same again further back. `area` is what they should cover. */
export const blocks = (W: number, D: number, t: number, area: number, f: number, side: number, wide = 95): Box[] => {
  const out: Box[] = []
  let z = 0, rest = area
  while (rest > 90 && D + z > 7 && out.length < 14) {
    const deep = Math.min(D + z, t), w = clamp(rest / deep, Math.min(W, 14), Math.min(W, wide)), x0 = side > 0 ? -W / 2 : W / 2 - w, x1 = x0 + w
    out.push({ x0, x1, z0: z - deep, z1: z, f }); rest -= w * deep
    const behind = D + z - deep
    let back = 0
    if (rest > 80 && behind > 8 && w > 15) {
      const n = w < 27 ? 1 : w < 52 ? 2 : 1 + Math.floor((w - 11) / 27), long = Math.min(behind, 34, rest / 11 / n)
      if (long > 6) { for (let k = 0; k < n; k++) { const a = n > 1 ? x0 + (w - 11) * k / (n - 1) : side > 0 ? x0 : x1 - 11; out.push({ x0: a, x1: a + 11, z0: z - deep - long, z1: z - deep, f: Math.max(1, f - 1) }) } rest -= long * 11 * n; back = long }
    }
    z -= deep + back + 16
  }
  return out
}

/** is it a wing that another block in front of it holds? */
export const joined = (list: Box[], b: Box) => list.some(o => o !== b && Math.abs(o.z0 - b.z1) < .1 && o.x0 <= b.x0 + .1 && o.x1 >= b.x1 - .1)

/** the plot of a public building: made level, with what is needed again and again */
export class Plot {
  lot: Lot; W: number; D: number; x0: number; x1: number; back: number; street: number; id: Civic; solid: Box[] = []; private n = 0
  /** the side where cars get to the yard: 1 right, -1 left; and the way itself */ side: number; lane?: [number, number]
  constructor(lot: Lot) {
    this.lot = lot; this.W = lot.wide; this.D = lot.deep; this.x0 = -this.W / 2; this.x1 = this.W / 2; this.id = lot.site.civic ?? { part: 0, of: 1, size: 1, seed: lot.site.seed }
    const { kit } = lot
    // level with the street, or a little nearer to the ground behind
    kit.oy += lot.street(0) + .05
    const at = [-.4, 0, .4].flatMap(a => [-.1, -.5, -.9].map(b => lot.natural(this.W * a, this.D * b))), mean = at.reduce((s, v) => s + v, 0) / at.length, by = clamp(mean, -.8, 1)
    if (Math.abs(by) > .35) kit.oy += by
    this.street = (lot.corners[0][1] + lot.corners[1][1]) / 2; this.back = lot.behind(0, this.D)
    lot.pads.push({ x0: -300, x1: 300, z0: -400, z1: 100, h: (x, z) => z <= .6 ? -.04 : -.04 + (lot.street(x) + .04) * clamp((z - .6) / Math.max(.5, lot.front(x) - .6), 0, 1) })
    const [l, r] = lot.gaps(this.x0, this.x1, this.D); this.side = r >= l ? 1 : -1
  }
  /** a number from 0 to 1 that all plots of this building share */
  style() { return unit(this.id.seed, ++this.n, 31, 7) }
  of<T>(list: readonly T[]) { return list[Math.min(list.length - 1, this.style() * list.length | 0)] }
  ground(front: number = PAVING) {
    const { lot } = this
    lot.lay(GRASS, LAWN, -300, -400, 300, .6, .02); lot.lay(front, front === GRASS ? LAWN : front === ASPHALT ? TAR : SLABS, -300, .6, 300, 100, .03)
  }
  body(b: Box) { this.solid.push(b); this.lot.solid.push([b.x0, b.z0, b.x1, b.z1]); this.lot.take(b.x0 - .4, b.z0 - .4, b.x1 + .4, b.z1 + .4) }
  /** A way for cars past the building to z, if there is room beside it. */
  drive(z: number, wide = 3.6) {
    const { lot } = this, all = this.solid.filter(b => b.z1 > -14)
    const l = Math.min(this.x1, ...all.map(b => b.x0)), r = Math.max(this.x0, ...all.map(b => b.x1)), deep = Math.min(this.D, -z), [gl, gr] = lot.gaps(l, r, deep), s = gr >= gl ? 1 : -1
    if (Math.max(gl, gr) < wide + .5) return
    // on an open plot the way runs along its left edge and the bays lie to the right of it
    const a = !all.length ? this.x0 + .4 : s > 0 ? r + .4 : l - .4 - wide, b = a + wide; this.side = all.length ? s : -1; this.lane = [a, b]
    lot.drive(a, b, Math.max(z, -8), -.04); lot.lay(ASPHALT, TAR, a, z, b, 100, .05); lot.take(a, z, b, 100)
  }
  /** Takes the first free place of w by d metres, seen from the back of the plot (or the front), and returns its left front corner. */
  spot(w: number, d: number, front = false, margin = .8, top = -.5): [number, number] | undefined {
    const { lot } = this, zs = lot.corners.map(c => c[1]), xs = lot.corners.map(c => c[0]), lo = Math.min(...zs) + d + margin, L = Math.min(...xs) + margin, R = Math.max(...xs) - w - margin
    for (let k = 0; k <= (top - lo) / 1.5; k++) { const z = front ? top - k * 1.5 : lo + k * 1.5
      for (let i = 0; i <= (R - L) / 1.5; i++) { const x = this.side > 0 ? L + i * 1.5 : R - i * 1.5; if (lot.free(x, z - d, x + w, z, margin)) { lot.take(x - .3, z - d - .3, x + w + .3, z + .3); return [x, z] } } }
  }
  /** parking at the end of the way for cars: rows of bays on both sides of a lane */
  park(most = 60, full = .7, vehicle?: (x: number, z: number, turn: number) => void) {
    const { lot, lane, side } = this
    if (!lane) return false
    const stand = (x: number, z: number, turn: number) => { if (lot.chance() < full) (vehicle ?? ((x, z, t) => lot.car(x, z, t)))(x, z, turn) }
    const clear = (a: number, b: number, z: number, d: number) => { const t = lot.taken.pop()!, ok = lot.free(a, z - d, b, z, .6); lot.taken.push(t); return ok }
    // the way itself is the last thing taken
    for (let z = -1; z > -this.D - this.back + 11; z -= 1) for (const w of [most, 40, 27.5, 17.5, 10]) for (const d of [16.4, 11]) {
      if (w > most) continue
      const [a, b] = side > 0 ? [lane[1] - w, lane[1]] : [lane[0], lane[0] + w]
      if (!clear(a, b, z, d)) continue
      lot.lay(ASPHALT, TAR, a, z - d, b, z, .05); lot.lay(ASPHALT, TAR, lane[0], z - 1, lane[1], .5, .05)
      const rows = d > 12 ? [z, z - 11.4] : [z - 6], [p, q] = side > 0 ? [a, lane[0]] : [lane[1], b]
      for (const r of rows) for (let x = r === z ? p : a; x + 2.5 <= (r === z ? q : b) + .01; x += 2.5) {
        for (const e of [x, x + 2.5]) lot.lay(PLAIN, LINE, e - .05, r - 5, e + .05, r, .09)
        stand(x + 1.25, r - 2.5, lot.chance() < .5 ? Math.PI / 2 : -Math.PI / 2)
      }
      lot.take(a, z - d, b, z); lot.take(lane[0], z, lane[1], 0); return true
    }
    // no room for a yard: bays beside the way, away from the building
    const a = side > 0 ? lane[1] : lane[0] - 5, b = a + 5; let n = 0
    for (let z = -1; n < 8 && z > -this.D - this.back + 3 && lot.free(a + .1, z - 2.5, b, z, 0) && lot.free(lane[0], Math.min(z, -14) - 2.5, lane[1], Math.min(z, -14), 0); z -= 2.5) {
      lot.lay(ASPHALT, TAR, a, z - 2.5, b, z, .05); lot.lay(ASPHALT, TAR, lane[0], z - 2.5, lane[1], z, .05)
      for (const e of [z, z - 2.5]) lot.lay(PLAIN, LINE, a, e - .05, b, e + .05, .09)
      stand(a + 2.5, z - 1.25, lot.chance() < .5 ? 0 : Math.PI); lot.take(a, z - 2.5, b, z); n++
    }
    return n > 0
  }
  /** trees, benches and a hedge or fence around */
  green(per: number, edge?: 'hedge' | 'fence', tall = 8) {
    const { lot } = this, { kit } = lot, leaves = lot.pick(GREENS), open = (x: number, z: number) => z > -.5 || lot.taken.some(t => x > t[0] && x < t[2] && z > t[1] && z < t[3])
    if (edge && this.id.of === 1) for (const e of [1, 2, 3, 4]) lot.along(edge, edge === 'hedge' ? 1 : 2.5, e, .4, edge === 'hedge' ? leaves : rgb(0x5d6b62), open)
    for (let k = 0; k < 3; k++) { const p = this.spot(2.2, 1.2, true, 1, -2); if (p) kit.put('bench', p[0] + 1.1, 0, p[1] - .6, lot.chance() < .5 ? 0 : Math.PI) }
    lot.trees(per, tall)
  }
  /** trees and lamps along the street */
  avenue(gap = 9) {
    const { lot } = this, [l, r] = lot.reach(this.street - 1.2), n = Math.floor((r - l) / gap)
    if (this.street < 3.4) return
    for (let k = 0; k < n; k++) { const x = l + (r - l) * (k + .5) / n; if (!lot.free(x - .6, this.street - 1.8, x + .6, this.street - .6, .2)) continue; if (k % 3 === 2) lot.kit.put('lamp', x, lot.ground(x, this.street - .5), this.street - .5, Math.PI); else lot.tree(x, this.street - 1.2, 6.5) }
  }
}

const WIN: Opening = { w: 1.6, h: 1.8, up: .8, fit: 'window:1.6:1.8' }
export interface Look { skin: Skin; S: number; H: number; roof: 'flat' | 'pitched'; tiles: Rgb; cover: [number, Rgb]; panels: boolean; base?: Rgb; door?: Rgb; /** a roof of metal, hipped, instead of tiles */ sheet?: number }
/** One block with its roof. `door`: where the entrance is, from the left (0) to the right (1); -1: none. Returns the middle of the entrance and the height of the eaves. */
export const mass = (p: Plot, b: Box, look: Look, door = -1, wing = false) => {
  const { lot } = p, { skin, S, H } = look, { kind, tint, frame, style } = skin, box: [number, number, number, number] = [b.x0, b.x1, b.z0, b.z1], blind = [false, false, false, false], low = look.base ?? tint, top = S + (b.f - 1) * H, W = b.x1 - b.x0
  p.body(b)
  let at = NaN
  facade(lot, box, 0, 1, 0, S, blind, style === 'glass' ? { ...skin, style: 'bands', kind: CONCRETE, tint: low } : { ...skin, tint: low }, 0)
  if (!wing) {
    const n = Math.max(1, Math.floor((W - .7) / 3.4 + .25)), k0 = door < 0 ? -1 : clamp(Math.floor(door * n), 0, n - 1), w = +Math.min(2.2, (W - .7) / n - .5).toFixed(1), h = +Math.min(2.6, S - .6).toFixed(1), v = Math.min(2, h - .5).toFixed(1)
    const pane: Opening = style === 'rooms' || style === 'loft' ? { w: Math.min(w, 1.8), h: +v, up: .75, fit: `sash:${Math.min(w, 1.8)}:${+v}`, tint: frame } : { w, h: +v, up: .75, fit: `ribbon:${w}:${+v}`, tint: frame }
    lot.wall([b.x0, b.z1], [b.x1, b.z1], 0, S, 3.4, style === 'glass' ? CONCRETE : kind, low, k => k === k0 ? { w, h, up: .02, fit: `shopdoor:${w}:${h}`, tint: frame } : pane)
    if (k0 >= 0) { at = b.x0 + .35 + (k0 + .5) * (W - .7) / n; if (b.z1 > -1) lot.path(at, 3.2, 0, b.z1 + .1); else lot.lay(PAVING, SLABS, at - 1.6, b.z1, at + 1.6, b.z1 + 8, .04) }
  }
  facade(lot, box, 1, b.f, S, H, blind, skin, wing ? 0 : -1)
  if (look.roof === 'pitched' && Math.min(W, b.z1 - b.z0) < 18) {
    const along = W >= b.z1 - b.z0 && !wing ? 'x' : 'z', roof = lot.gable(along, b.x0, b.x1, b.z0, wing ? b.z1 + 4 : b.z1, top, .7, .5, look.sheet ?? TILES, look.tiles, kind, tint, !!look.sheet && !wing, { w: 1.3, h: 1.6, up: .6, fit: 'sash:1.3:1.6', tint: frame }, [false, wing])
    const s = roof.sunny(1) >= roof.sunny(-1) ? 1 : -1
    if (look.panels) for (let a = roof.a0 + 1.4; a < roof.a1 - (wing ? 5 : 1.2); a += 1.08) for (const k of [.3, .55]) roof.on('solar', s, a, k)
    if (!wing && !look.sheet) for (let k = 0, n = Math.floor(roof.length / 6); k < n; k++) roof.on('dormer:1.7', -s, roof.a0 + roof.length * (k + .5) / n, .2, darker(look.tiles, .8), true, -.1)
  } else {
    lot.flatRoof(b.x0, b.x1, b.z0, b.z1 + (wing ? .01 : 0), top, look.cover[0], look.cover[1], style === 'glass' ? METAL : kind, tint, .8)
    plant(lot, b.x0 + .5, b.x1 - .5, b.z0 + .5, b.z1 - .5, top, look.panels && !wing)
  }
  return { at, top }
}
/** a large hall: high windows, gates at the front if it is a workshop */
export const hall = (p: Plot, b: Box, h: number, kind: number, tint: Rgb, accent: Rgb, gates = 0) => {
  const { lot } = p, { kit } = lot
  p.body(b)
  lot.sides(b.x0, b.x1, b.z0, b.z1).forEach(([a, c], s) => {
    lot.wall(a, c, 0, h - 2.4, 5, kind, tint, (k, n) => gates && s === 0 ? k < gates ? { w: 3.6, h: Math.min(4, h - 3), up: 0, fit: `gate:3.6:${Math.min(4, h - 3)}`, tint: accent } : undefined : s === 0 && k === n - 1 ? { w: 2.2, h: 2.5, up: 0, fit: 'shopdoor:2.2:2.5' } : undefined, .5)
    lot.wall(a, c, h - 2.4, 2.4, 4, kind, tint, () => ({ w: 3.4, h: 1.4, up: .4, fit: 'ribbon:3.4:1.4' }), .5)
  })
  kit.box(b.x0 - .06, h - .4, b.z0 - .06, b.x1 + .06, h - .02, b.z1 + .06, PLAIN, accent)
  lot.flatRoof(b.x0, b.x1, b.z0, b.z1, h, GRAVEL, rgb(0xa9a59b), kind, tint, .5)
  plant(lot, b.x0 + .5, b.x1 - .5, b.z0 + .5, b.z1 - .5, h, true)
}

const COURT_GROUND = [0x2f6d94, 0xa9543c, 0x3f7f57].map(rgb), RUBBER = [0xc8683a, 0x3f8a7a, 0xd6a33c].map(rgb), TRACK = rgb(0xa5452f), TURF = rgb(0x5f8a3f)
const frameOf = (lot: Lot, x: number, z: number, w: number, d: number, t = .1) => { for (const [a, b, c, e] of [[x, z - t, x + w, z], [x, z - d, x + w, z - d + t], [x, z - d, x + t, z], [x + w - t, z - d, x + w, z]]) lot.lay(PLAIN, LINE, a, b, c, e, .1) }
/** a hard court for ball games, 22 by 12 m or turned */
const ballCourt = (p: Plot) => {
  const { lot } = p, { kit } = lot, tint = p.of(COURT_GROUND)
  for (const [w, d] of [[26, 15], [15, 26], [18, 11], [11, 18]]) {
    const s = p.spot(w, d); if (!s) continue
    const [x, z] = s, long = w > d
    lot.lay(PLAIN, tint, x, z - d, x + w, z, .06); frameOf(lot, x + .8, z - .8, w - 1.6, d - 1.6)
    if (long) lot.lay(PLAIN, LINE, x + w / 2 - .05, z - d + .8, x + w / 2 + .05, z - .8, .1); else lot.lay(PLAIN, LINE, x + .8, z - d / 2 - .05, x + w - .8, z - d / 2 + .05, .1)
    if (long) { kit.put('hoop', x + .6, 0, z - d / 2, Math.PI / 2); kit.put('hoop', x + w - .6, 0, z - d / 2, -Math.PI / 2) } else { kit.put('hoop', x + w / 2, 0, z - .6, Math.PI); kit.put('hoop', x + w / 2, 0, z - d + .6, 0) }
    return true
  }
  return false
}
/** a convex shape with half circles at both ends, on the ground */
export const stadium = (lot: Lot, x: number, z: number, w: number, d: number, kind: number, tint: Rgb, y: number) => {
  const long = w > d, r = Math.min(w, d) / 2, h = Math.max(w, d) / 2 - r, pts: V3[] = []
  for (let k = 0; k < 24; k++) { const a = (k + .5) / 24 * Math.PI * 2, u = Math.cos(a) * r + (Math.cos(a) > 0 ? h : -h), v = Math.sin(a) * r; pts.push(long ? [x + u, y, z - v] : [x - v, y, z - u]) }
  lot.kit.flat(pts, kind, tint)
}
/** a running track around a pitch, or a pitch alone, as large as the plot allows */
const pitch = (p: Plot) => {
  const { lot } = p, { kit } = lot
  for (const [w, d] of [[100, 56], [56, 100], [80, 46], [46, 80]]) { const s = p.spot(w, d); if (!s) continue; const x = s[0] + w / 2, z = s[1] - d / 2; stadium(lot, x, z, w, d, PLAIN, TRACK, .02); for (const k of [2.4, 4.8]) { stadium(lot, x, z, w - k, d - k, PLAIN, LINE, .02 + k * .008); stadium(lot, x, z, w - k - .2, d - k - .2, PLAIN, TRACK, .026 + k * .008) } stadium(lot, x, z, w - 7.4, d - 7.4, GRASS, TURF, .09); goals(lot, x - w / 2 + (w > d ? 14 : 8), z + d / 2 - (w > d ? 8 : 14), w - (w > d ? 28 : 16), d - (w > d ? 16 : 28), kit); return true }
  for (const [w, d] of [[50, 30], [30, 50], [34, 20], [20, 34]]) { const s = p.spot(w, d); if (!s) continue; lot.lay(GRASS, TURF, s[0], s[1] - d, s[0] + w, s[1], .04); goals(lot, s[0] + 1, s[1] - 1, w - 2, d - 2, kit); return true }
  return false
}
const goals = (lot: Lot, x: number, z: number, w: number, d: number, kit: Lot['kit']) => {
  for (const [a, b, c, e] of [[x, z - .1, x + w, z], [x, z - d, x + w, z - d + .1], [x, z - d, x + .1, z], [x + w - .1, z - d, x + w, z], w > d ? [x + w / 2 - .05, z - d, x + w / 2 + .05, z] : [x, z - d / 2 - .05, x + w, z - d / 2 + .05]]) kit.flat([[a, .12, e], [c, .12, e], [c, .12, b], [a, .12, b]], PLAIN, LINE)
  if (w > d) { kit.put('goal', x + .1, 0, z - d / 2, Math.PI / 2); kit.put('goal', x + w - .1, 0, z - d / 2, -Math.PI / 2) } else { kit.put('goal', x + w / 2, 0, z - .1, Math.PI); kit.put('goal', x + w / 2, 0, z - d + .1, 0) }
}
/** swings, a slide, sand and coloured ground to play on */
const playground = (p: Plot) => {
  const { lot } = p, { kit } = lot, tint = p.of(RUBBER)
  for (const [w, d] of [[18, 12], [12, 16], [12, 9], [8, 11]]) {
    const s = p.spot(w, d); if (!s) continue
    const [x, z] = s
    lot.lay(PLAIN, tint, x, z - d, x + w, z, .06)
    kit.put('swing', x + 3, 0, z - 2.2, 0, p.of(COURT_GROUND)); kit.put('slide', x + w - 2, 0, z - d / 2, lot.chance() < .5 ? 0 : Math.PI, rgb(0xd23b30))
    const a = x + 1, b = z - d + 1; kit.box(a, 0, b, a + 4, .3, b + 3.4, WOOD, rgb(0x9a7a55), PLAIN, rgb(0xd9c08a))
    if (w > 14) { kit.put('climber', x + w / 2, 0, z - d / 2, .3, rgb(0x2f6d94)); for (let k = 0; k < 7; k++) kit.flat([[x + 7 + k * .8, .08, b + 1], [x + 7.7 + k * .8, .08, b + 1], [x + 7.7 + k * .8, .08, b + .3], [x + 7 + k * .8, .08, b + .3]], PLAIN, k % 2 ? LINE : rgb(0xf0c33c)) }
    return true
  }
  return false
}
/** crossing paths on a lawn with a round place in the middle */
export const lawn = (p: Plot) => {
  const { lot } = p, [l, r] = lot.reach(-p.D / 2), x = (l + r) / 2, z = -p.D / 2
  if (!lot.free(x - 5, z - 5, x + 5, z + 5, 1)) return
  lot.lay(PAVING, SLABS, x - 1.1, -400, x + 1.1, 100, .04); lot.take(x - 1.1, -p.D, x + 1.1, p.street)
  if (r - l > 24) { lot.lay(PAVING, SLABS, l, z - 1.1, r, z + 1.1, .04); lot.take(l, z - 1.1, r, z + 1.1) }
  stadium(lot, x, z, 9, 9, PAVING, SLABS, .03); lot.take(x - 4.6, z - 4.6, x + 4.6, z + 4.6)
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; lot.kit.put('bench', x + 3.4 * Math.cos(a), 0, z + 3.4 * Math.sin(a), Math.PI * 1.5 - a) }
  lot.kit.put('flowers:1', x, .02, z); lot.kit.put('flowers:2', x + .7, .02, z + .3)
}
/** columns with a gable above the entrance of an old house, `h` high */
export const portico = (p: Plot, at: number, w: number, h: number, tint: Rgb, tiles: Rgb, sheet = TILES) => {
  const { lot } = p, { kit } = lot, out = Math.min(3, p.street - 1.2), n = Math.max(4, Math.round(w / 2.6) & ~1)
  if (out < 1.6) return
  for (let k = 0; k < n; k++) kit.put(`column:${h.toFixed(1)}`, at - w / 2 + .5 + (w - 1) * k / (n - 1), 0, out - .5, 0, tint)
  kit.box(at - w / 2, h, 0, at + w / 2, h + .7, out, PLAIN, tint); lot.gable('z', at - w / 2, at + w / 2, -1, out, h + .7, .42, .25, sheet, tiles, PLAIN, tint)
  kit.box(at - w / 2 - .2, -.3, 0, at + w / 2 + .2, .02, out + .3, PLAIN, STONE)
}
export const flags = (p: Plot, at: number, tint: Rgb) => { const { lot } = p; for (const [k, e] of [-3, 3].entries()) if (lot.free(at + e - .2, 1.6, at + e + .2, 2, .1)) lot.kit.put('flag', at + e, lot.ground(at + e, 1.8), 1.8, 0, k ? rgb(0xf0ece0) : tint) }
export const zone = (p: Plot) => (p.W + 3) * (p.D + 8)
export const finish = (p: Plot) => p.lot.finish(true)
/** plots without a building, whatever they belong to; returns whether this was one */
const openPlot = (p: Plot, role: string, vehicle?: (x: number, z: number, turn: number) => void) => {
  if (!OPEN.has(role)) return false
  p.ground(GRASS)
  if (role === 'cars' || role === 'yard') { p.drive(-10); for (let k = 0; k < 4 && p.park(60, .75, vehicle); k++); p.green(1, 'hedge') }
  else if (role === 'sport') { if (!pitch(p)) ballCourt(p); ballCourt(p); p.green(.8) }
  else if (role === 'play') { playground(p); if (p.D > 30) ballCourt(p); p.green(1.3) }
  else { lawn(p); p.green(1.6, undefined, 10) }
  p.avenue(); finish(p)
  return true
}
const at0 = (id: CivicId, trade: Trade | undefined, part: number) => roleOf(Object.values(PROGRAMS).find(x => x.id === id && x.trade === trade)!, part)
export const GREENROOF: [number, Rgb] = [GRASS, rgb(0x7f8f52)], GREY: [number, Rgb] = [GRAVEL, rgb(0xa9a59b)]

export const school: Pattern = {
  name: 'School', params: [{ key: 'depth', label: 'Depth of a wing', min: 9, max: 18, step: .5, value: 13, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, trade = lot.site.trade as Trade ?? 'primary', role = at0('school', trade, p.id.part), old = p.style() < .4, bright = p.of([0xc8452f, 0x2f6d94, 0xd99a2b, 0x3f8a5a].map(rgb)), f = lot.site.floors
    if (openPlot(p, role)) return
    const skin: Skin = trade === 'vocational' ? { style: 'bands', kind: METAL, tint: p.of(CLADDING), frame: DARK_FRAME } : old ? { style: 'loft', kind: p.style() < .5 ? BRICK : PLASTER, tint: p.of(p.style() < .5 ? OLD_BRICK : FLAT_WALLS), frame: rgb(0xf2efe8) } : { style: p.style() < .5 ? 'bands' : 'grid', kind: p.style() < .5 ? PLASTER : CONCRETE, tint: p.of(STONES), frame: DARK_FRAME }
    if (skin.style === 'loft') skin.kind = OLD_BRICK.includes(skin.tint) ? BRICK : PLASTER
    const look: Look = { skin, S: 3.9, H: 3.6, roof: old && f < 4 && trade !== 'vocational' ? 'pitched' : 'flat', tiles: p.of(ROOFS), cover: p.style() < .5 ? GREENROOF : GREY, panels: p.style() < .6, base: old ? undefined : darker(skin.tint, .85) }
    p.ground(trade === 'primary' ? PAVING : GRASS)
    if (LOW.has(role)) {
      const w = Math.min(p.W, role === 'gym' ? 28 : 40), d = Math.min(p.D, role === 'gym' ? 18 : 30), x0 = p.side > 0 ? p.x0 : p.x1 - w
      hall(p, { x0, x1: x0 + w, z0: -d, z1: 0, f: 1 }, role === 'gym' ? 7.5 : 6.5, role === 'gym' && p.style() < .5 ? WOOD : METAL, role === 'gym' ? rgb(0xb08a5e) : p.of(CLADDING), bright, role === 'works' ? Math.max(1, Math.floor(w / 9)) : 0)
      if (role === 'works') { p.drive(-d - 6); p.park(27.5) }
      ballCourt(p); p.green(1); p.avenue(); return finish(p)
    }
    const all = zone(p) * (p.id.part ? .42 : cover(zone(p))), list = blocks(p.W, p.D, Math.min(set('depth'), p.D), Math.max(110, all), f, p.side, trade === 'primary' ? 60 : 80)
    // on a plot of its own a school has its hall there too
    const alone = p.id.of === 1 && p.id.part === 0, door = p.side > 0 ? .3 : .7
    list.forEach((b, i) => { const { at, top } = mass(p, b, look, i ? -1 : door, joined(list, b)); if (i) return
      kit.box(at - 3.2, look.S - .55, 0, at + 3.2, look.S - .3, 2.3, PLAIN, bright)
      if (p.id.part) return
      flags(p, at + (p.side > 0 ? 5 : -5), bright); kit.put(`sign:${clamp(Math.round((b.x1 - b.x0) * .2), 3, 7)}`, clamp(at + (p.side > 0 ? 7 : -7), b.x0 + 4, b.x1 - 4), look.S - .45, .02, 0, bright)
      if (old) { kit.box(at - 1.9, look.S, 0, at + 1.9, top + .3, .3, skin.kind, skin.tint); kit.put('clock', at, top - 1.2, .32) }
      // colours between the windows of a new school
      if (!old && !kit.far) for (let k = 0; k < (b.x1 - b.x0) / 7; k++) { const x = b.x0 + .06 + k * 7; kit.box(x, .2, 0, x + .35, top + .4, .3, PLAIN, k % 2 ? bright : darker(bright, .7)) }
    })
    if (alone) {
      const s = p.spot(26, 16) ?? undefined
      if (s) { p.lot.taken.pop(); hall(p, { x0: s[0], x1: s[0] + 26, z0: s[1] - 16, z1: s[1], f: 1 }, 7.5, WOOD, rgb(0xb08a5e), bright) }
    }
    p.drive(-16); if (trade !== 'primary') p.park(trade === 'vocational' ? 40 : 27.5, .8); else p.park(17.5)
    if (trade === 'primary') { playground(p); if (p.D > 40) playground(p); if (p.D > 48) pitch(p); ballCourt(p) } else if (trade === 'secondary') { pitch(p); ballCourt(p); ballCourt(p) }
    for (let k = 0; k < 10; k++) { const x = (p.side > 0 ? p.x1 - 1.5 : p.x0 + 1.5) - p.side * k * .7; if (lot.free(x - .25, .5, x + .25, 2.3, .1)) kit.put('bike', x, lot.ground(x, 1.4) + .03, 1.4, .15, lot.pick(COURT_GROUND)) }
    p.green(trade === 'primary' ? 1 : .8, trade === 'primary' ? 'fence' : 'hedge'); p.avenue(); finish(p)
  },
}

export const university: Pattern = {
  name: 'University', params: [{ key: 'depth', label: 'Depth of a wing', min: 10, max: 20, step: .5, value: 15, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, role = at0('university', undefined, p.id.part), old = p.style() < .6, stone = p.of(STONES), roof = p.of(ROOFS), f = lot.site.floors
    if (openPlot(p, role)) return
    const main = !p.id.part, modern = role !== 'main' && lot.chance() < .5 || !old, skin: Skin = role === 'library' ? { style: 'glass', kind: METAL, tint: rgb(0xc3c9cc), frame: DARK_FRAME, pane: rgb(0x4a6b66) } : modern ? { style: 'grid', kind: CONCRETE, tint: stone, frame: DARK_FRAME } : { style: 'rooms', kind: PLASTER, tint: stone, frame: rgb(0xf2efe8) }
    const look: Look = { skin, S: 4.8, H: 4, roof: old && !modern && role !== 'library' ? 'pitched' : 'flat', tiles: roof, cover: modern ? GREENROOF : GREY, panels: modern, base: darker(stone, .85) }
    p.ground(PAVING)
    const area = zone(p), list = blocks(p.W, p.D, Math.min(set('depth'), p.D), Math.max(110, area * (main ? cover(area) : .42)), f, p.side)
    list.forEach((b, i) => {
      const { at, top } = mass(p, b, look, i ? -1 : .5, joined(list, b)), w = b.x1 - b.x0
      if (i || !main) return
      if (old && w > 16) { portico(p, at, Math.min(14, w * .4), Math.min(top - 1, look.S + look.H - .6), stone, roof)
        // a small tower with a dome above the middle
        const y = top + (look.roof === 'pitched' ? 3.2 : 0), z = (b.z0 + b.z1) / 2; kit.box(at - 2.6, top, z - 2.6, at + 2.6, y + 4, z + 2.6, PLASTER, stone, PLAIN, STONE); kit.put('clock', at, y + 2.4, z + 2.64); kit.put('dome', at, y + 4, z, 0, rgb(0x5f8f7c)) }
      else kit.put(`sign:${clamp(Math.round(w * .2), 3, 7)}`, at, look.S - .6, .05, 0, rgb(0x2a3550))
      flags(p, at, rgb(0x2a3550))
    })
    p.drive(-20); p.park(40, .7); if (area > 5000) lawn(p); if (area > 9000) pitch(p)
    for (let k = 0; k < 16; k++) { const x = p.x0 + 1 + k * .65; if (lot.free(x - .25, .5, x + .25, 2.3, .1)) kit.put('bike', x, lot.ground(x, 1.4) + .03, 1.4, .15, lot.pick(COURT_GROUND)) }
    p.green(1.3, undefined, 10); p.avenue(); finish(p)
  },
}

export const hospital: Pattern = {
  name: 'Hospital', params: [{ key: 'depth', label: 'Depth of a wing', min: 11, max: 22, step: .5, value: 16, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, role = at0('hospital', undefined, p.id.part), f = lot.site.floors, blue = rgb(0x1d5fa8), white = p.of([0xf1f1ec, 0xe8ecec, 0xefe9dc].map(rgb))
    if (openPlot(p, role)) return
    const skin: Skin = { style: p.style() < .6 ? 'bands' : 'rooms', kind: PLASTER, tint: white, frame: rgb(0x8a9298) }, look: Look = { skin, S: 4.4, H: 3.7, roof: 'flat', tiles: p.of(ROOFS), cover: GREY, panels: true, base: darker(p.of([0x9fb6bd, 0xb9a88e, 0x9aa69a].map(rgb)), 1) }
    p.ground(PAVING)
    const area = zone(p), main = !p.id.part, list = blocks(p.W, p.D, Math.min(set('depth'), p.D), Math.max(110, area * (main ? cover(area) : .45)), f, p.side, 90)
    list.forEach((b, i) => {
      const wing = joined(list, b)
      // each row further back is a little lower, so that all wards look out
      const { at, top } = mass(p, b, look, i ? -1 : p.side > 0 ? .4 : .6, wing), w = b.x1 - b.x0
      kit.box(b.x0 - .04, look.S - .3, b.z0 - .04, b.x1 + .04, look.S - .08, b.z1 + .04, PLAIN, blue)
      if (i) return
      kit.box(at - 4, 3.3, 0, at + 4, 3.6, Math.min(3.6, p.street - .8), PLAIN, white)
      for (const e of [-3.7, 3.7]) kit.put('column:3.3', at + e, 0, Math.min(3.2, p.street - 1.2), 0, white)
      if (!main) return
      kit.put('hsign:3', b.x0 + (p.side > 0 ? 3 : w - 3), top - 3.4, .06); kit.put(`sign:${clamp(Math.round(w * .2), 3, 7)}`, at, 3.6, Math.min(3.6, p.street - .8) - .1, 0, blue)
      if (f > 3 && w > 24 && b.z1 - b.z0 > 13) { const x = b.x0 + w * (p.side > 0 ? .8 : .2); kit.box(x - 7, top, b.z0 + 1, x + 7, top + 3.2, b.z1 - 1, CONCRETE, rgb(0xc9ccca), PLAIN, rgb(0x5c6266)); kit.put('helipad', x, top + 3.22, (b.z0 + b.z1) / 2) }
    })
    p.drive(-18, 4.2)
    if (main && p.lane) {
      // ambulances come in at the side
      const b = list[0], s = p.side, x = s > 0 ? b.x1 : b.x0, z = (b.z0 + b.z1) / 2
      kit.box(Math.min(x, x + s * 3.8), 3.4, z - 4, Math.max(x, x + s * 3.8), 3.7, z + 4, PLAIN, rgb(0xc8372d)); kit.put('ambulance', (p.lane[0] + p.lane[1]) / 2, .03, z, Math.PI / 2)
    }
    p.park(60, .85, (x, z, turn) => lot.chance() < .06 ? kit.put('ambulance', x, .03, z, turn) : lot.car(x, z, turn)); if (area > 6000) p.park(60, .8)
    if (area > 5000) lawn(p)
    p.green(1.3, 'hedge', 9); p.avenue(); finish(p)
  },
}

export const police: Pattern = {
  name: 'Police', params: [{ key: 'depth', label: 'Depth of a wing', min: 8, max: 18, step: .5, value: 13, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, f = lot.site.floors, blue = rgb(0x1f3f7a), patrol = (x: number, z: number, turn: number) => { if (lot.chance() < .7) { kit.put('car', x, .06, z, turn, rgb(0xf2f3f4)); kit.put('beacon', x, .06, z, turn) } else lot.car(x, z, turn) }
    if (openPlot(p, at0('police', undefined, p.id.part), patrol)) return
    const skin: Skin = { style: p.style() < .5 ? 'bands' : 'grid', kind: p.style() < .4 ? BRICK : PLASTER, tint: p.of(STONES), frame: DARK_FRAME }; if (skin.kind === BRICK) skin.tint = p.of(OLD_BRICK)
    const look: Look = { skin, S: 3.9, H: 3.3, roof: 'flat', tiles: p.of(ROOFS), cover: GREY, panels: p.style() < .5, base: darker(skin.tint, .8) }, area = zone(p)
    p.ground(PAVING)
    const list = blocks(p.W, p.D, Math.min(set('depth'), p.D), Math.max(100, area * cover(area)), f, p.side, 45)
    list.forEach((b, i) => {
      const { at, top } = mass(p, b, look, i ? -1 : .5, joined(list, b)), w = b.x1 - b.x0
      kit.box(b.x0 - .05, look.S - .35, b.z0 - .05, b.x1 + .05, look.S + (b.f > 1 ? .15 : -.02), b.z1 + .05, PLAIN, blue)
      if (i) return
      kit.box(at - 2, 3, 0, at + 2, 3.2, 1.6, PLAIN, blue); if (!p.id.part) kit.put(`sign:${clamp(Math.round(w * .3), 3, 6)}`, at, 3.2, 1.45, 0, blue)
      kit.put('mast', b.x0 + 1.6, top, b.z0 + 1.6); if (!p.id.part) flags(p, at, blue)
      for (const e of [-1.7, 1.7]) kit.put('bluelamp', at + e, 2.6, .05)
    })
    p.drive(-14); p.park(27.5, .8, patrol); if (!p.lane && lot.front(p.x1 - 3) > 4.6) { const x = p.side > 0 ? p.x1 - 3 : p.x0 + 3; if (lot.free(x - 2.2, 1.9, x + 2.2, 3.9, .1)) { kit.put('car', x, lot.ground(x, 2.9) + .06, 2.9, 0, rgb(0xf2f3f4)); kit.put('beacon', x, lot.ground(x, 2.9) + .06, 2.9); lot.take(x - 2.2, 1.9, x + 2.2, 3.9) } }
    p.green(1, 'fence'); p.avenue(); finish(p)
  },
}

export const fire: Pattern = {
  name: 'Fire station', params: [{ key: 'depth', label: 'Depth of the hall', min: 9, max: 18, step: .5, value: 13, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, f = lot.site.floors, red = rgb(0xb3231c), brick = p.style() < .5, engine = (x: number, z: number, turn: number) => lot.car(x, z, turn)
    if (openPlot(p, at0('fire', undefined, p.id.part), engine)) return
    const kind = brick ? BRICK : PLASTER, tint = brick ? p.of(OLD_BRICK) : p.of(STONES), W = Math.min(p.W, 14 + 9 * p.id.size + 10), d = Math.min(p.D, set('depth')), S = 5.2, H = 3.3, x0 = p.side > 0 ? p.x0 : p.x1 - W, x1 = x0 + W, top = S + (f - 1) * H, b: Box = { x0, x1, z0: -d, z1: 0, f }
    // engines leave straight onto the street, which stays free in front of the hall, not along the whole plot
    p.ground(ASPHALT); lot.lay(ASPHALT, TAR, x0, 0, x1, .6, .03); lot.ways.length = kit.gates.length = 0; lot.gate(x0, x1); p.body(b)
    const n = Math.max(1, Math.floor((W - .7) / 4.8 + .25)), door = p.side > 0 ? n - 1 : 0, crew = n > 2 ? 1 : 0, skin: Skin = { style: 'rooms', kind, tint, frame: rgb(0xf2efe8) }
    lot.wall([x0, 0], [x1, 0], 0, S, 4.8, kind, tint, k => crew && k === door ? { w: 2.2, h: 2.6, up: 0, fit: 'shopdoor:2.2:2.6' } : { w: 3.8, h: 4.2, up: 0, fit: 'gate:3.8:4.2', tint: red })
    facade(lot, [x0, x1, -d, 0], 0, 1, 0, S, [false, false, false, false], skin, 0); facade(lot, [x0, x1, -d, 0], 1, f, S, H, [false, false, false, false], skin)
    kit.box(x0 - .05, S - .45, -.05, x1 + .05, S - .1, .12, PLAIN, red); kit.put(`sign:${clamp(Math.round(W * .3), 3, 6)}`, (x0 + x1) / 2, S - .5 + (f > 1 ? 0 : .55), .13, 0, red)
    lot.flatRoof(x0, x1, -d, 0, top, GRAVEL, rgb(0xa9a59b), kind, tint, .8); plant(lot, x0 + .5, x1 - .5, -d + .5, -.5, top, p.style() < .6)
    // the tower where hoses hang to dry
    const tx = p.side > 0 ? x0 : x1 - 4, h = top + 7; kit.box(tx, top, -d, tx + 4, h, -d + 4, kind, tint, PLAIN, STONE); kit.box(tx - .15, h - 1, -d - .15, tx + 4.15, h - .5, -d + 4.15, PLAIN, red)
    for (let y = top + 1; y < h - 2.4; y += 2.4) kit.put('window:0.6:1.2', tx + 2, y, -d + 4.01)
    kit.put('mast', tx + 2, h, -d + 2)
    p.drive(-d - 8, 4); const s = p.spot(9.5, 3.4, true, .4, -d - 1); if (s) { lot.lay(ASPHALT, TAR, s[0] - 1, s[1] - 4, s[0] + 10.5, s[1] + .6, .045); kit.put('engine', s[0] + 4.7, .06, s[1] - 1.7, lot.chance() < .5 ? 0 : Math.PI) }
    p.park(17.5, .7); p.green(1, 'hedge'); finish(p)
  },
}

export const court: Pattern = {
  name: 'Court', params: [{ key: 'depth', label: 'Depth of a wing', min: 9, max: 20, step: .5, value: 14, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, f = lot.site.floors, old = p.style() < .65, stone = p.of(STONES), roof = p.of(ROOFS), navy = rgb(0x2b3040)
    if (openPlot(p, at0('court', undefined, p.id.part))) return
    const look: Look = { skin: { style: old ? 'rooms' : 'grid', kind: old ? PLASTER : CONCRETE, tint: stone, frame: old ? rgb(0xf2efe8) : DARK_FRAME }, S: 4.8, H: 3.8, roof: old && f < 5 ? 'pitched' : 'flat', tiles: roof, cover: GREY, panels: false, base: darker(stone, .82) }, area = zone(p)
    p.ground(PAVING)
    const list = blocks(p.W, p.D, Math.min(set('depth'), p.D), Math.max(100, area * cover(area)), f, p.side, 50)
    list.forEach((b, i) => {
      const { at, top } = mass(p, b, look, i ? -1 : .5, joined(list, b)), w = b.x1 - b.x0
      if (i || p.id.part) return
      if (w > 10) portico(p, at, Math.min(12, w * .55), Math.min(top - 1, look.S + look.H - .7), stone, roof); else kit.put('sign:3', at, look.S - .6, .05, 0, navy)
      if (w > 18) flags(p, at + 6, navy)
    })
    p.drive(-14); p.park(27.5, .7); p.green(1.2, 'hedge'); p.avenue(); finish(p)
  },
}

/** Front of a town hall: an odd number of bays, so that door, columns and tower stand in the middle, and a wing at each end behind it. */
const palace = (p: Plot, t: number, area: number, f: number): Box[] => {
  const bays = Math.floor((Math.min(p.W - (p.W > 30 && p.id.of < 2 ? 4.6 : 0), 65) - .7) / 3.4), n = Math.max(3, bays - +!(bays % 2)), w = n * 3.4 + .7, deep = Math.min(p.D, t), out: Box[] = [{ x0: -w / 2, x1: w / 2, z0: -deep, z1: 0, f }]
  const long = Math.min(p.D - deep - 1, 34, (area - w * deep) / 22)
  if (w > 30 && long > 6) for (const x of [1 - w / 2, w / 2 - 12]) out.push({ x0: x, x1: x + 11, z0: -deep - long, z1: -deep, f: Math.max(1, f - 1) })
  return out
}
const COPPER = rgb(0x558a76)
/** The town hall is wide and symmetrical, with columns at the entrance, a roof of green copper and a tower with a clock in the middle; an office in a district is a plain building. */
export const townHall: Pattern = {
  name: 'Town hall', params: [{ key: 'depth', label: 'Depth of a wing', min: 9, max: 17, step: .5, value: 14, unit: ' m' }, { key: 'tower', label: 'Height of the tower above the roof', min: 4, max: 24, step: 1, value: 9, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, f = lot.site.floors, branch = lot.site.trade === 'branch', stone = p.of([0xe9dfc6, 0xe6d3a8, 0xe4e0d6, 0xdcc9b0].map(rgb)), plain = p.of(STONES), colour = p.of([0x9c2f2a, 0x2a4f7a, 0x2f6b4a].map(rgb)), white = rgb(0xf4f0e6)
    if (openPlot(p, at0('hall', undefined, p.id.part))) return
    const look: Look = branch ? { skin: { style: 'bands', kind: CONCRETE, tint: plain, frame: DARK_FRAME }, S: 4.2, H: 3.7, roof: 'flat', tiles: COPPER, cover: GREENROOF, panels: true, base: darker(plain, .82) } : { skin: { style: 'rooms', kind: PLASTER, tint: stone, frame: rgb(0xf2efe8) }, S: 5, H: 4, roof: 'pitched', tiles: COPPER, sheet: METAL, cover: GREY, panels: false, base: STONE }, area = zone(p), t = Math.min(set('depth'), p.D)
    p.ground(PAVING)
        // on several plots, each has a front as wide as it is, and wings that are joined to it
    const list = branch ? blocks(p.W, p.D, t, Math.max(100, area * cover(area)), f, p.side, 60) : palace(p, t, area * cover(area), f)
    list.forEach((b, i) => {
      const { at, top } = mass(p, b, look, i ? -1 : .5, joined(list, b)), w = b.x1 - b.x0, d = b.z1 - b.z0
      if (branch) { if (!i && !p.id.part) { kit.put(`sign:${clamp(Math.round(w * .2), 3, 6)}`, at, look.S - .6, .05, 0, colour); if (w > 18) flags(p, at + 6, colour) } return }
      // cornices all around, above the ground floor and below the roof
      for (const [y, h, o] of [[look.S - .2, .3, .14], [top - .55, .5, .32]]) { kit.box(b.x0 - o, y, b.z1, b.x1 + o, y + h, b.z1 + o, PLAIN, white); kit.box(b.x0 - o, y, b.z0, b.x0, y + h, b.z1, PLAIN, white); kit.box(b.x1, y, b.z0, b.x1 + o, y + h, b.z1, PLAIN, white); kit.box(b.x0 - o, y, b.z0 - o, b.x1 + o, y + h, b.z0, PLAIN, white) }
      if (i || p.id.part) return
      // flat columns between the windows
      const n = Math.round((w - .7) / 3.4)
      if (f > 1) for (let k = 0; k <= n; k++) { const x = b.x0 + .35 + (w - .7) * k / n; kit.box(x - .3, look.S + .1, b.z1, x + .3, top - .5, b.z1 + .16, PLAIN, white) }
      if (w > 12) portico(p, at, clamp(3.4 * (n > 8 ? 5 : 3) + .8, 8, w * .6), f > 1 ? look.S + look.H - .5 : look.S - .8, white, COPPER, METAL); else kit.put('sign:3', at, look.S - .6, .05, 0, colour)
      // the tower stands on the ridge: a square shaft, the clock, columns around the bell, and a dome with a lantern
      const s = clamp(w * .16, 4, 7), z = (b.z0 + b.z1) / 2, r = s / 2, y0 = top - .4, y1 = top + d * .35 + set('tower') * clamp(w / 34, .6, 1.2), k = Math.min(1.5, s / 2.9), c = s / 4.8
      kit.box(at - r, y0, z - r, at + r, y1, z + r, PLASTER, stone, PLAIN, white); kit.box(at - r - .3, y1 - .45, z - r - .3, at + r + .3, y1, z + r + .3, PLAIN, white)
      for (const [x, q, turn] of [[at, z + r + .03, 0], [at + r + .03, z, Math.PI / 2], [at, z - r - .03, Math.PI], [at - r - .03, z, -Math.PI / 2]]) kit.put('clock', x, y1 - .7 - k, q, turn, undefined, k)
      const bell = 2.6 * c, e = r - .45 * c
      kit.box(at - r * .55, y1, z - r * .55, at + r * .55, y1 + bell, z + r * .55, PLASTER, darker(stone, .7))
      for (const x of [-1, 0, 1]) for (const q of [-1, 0, 1]) if (x || q) kit.put(`column:${bell.toFixed(1)}`, at + x * e, y1, z + q * e, 0, white, undefined)
      kit.box(at - r - .15, y1 + bell, z - r - .15, at + r + .15, y1 + bell + .4, z + r + .15, PLAIN, white)
      const y2 = y1 + bell + .4; kit.put('dome', at, y2, z, 0, COPPER, c)
      kit.put('flag', at, y2 + 2.4 * c, z, 0, colour)
      if (w > 20) for (const e of [-1, 1]) flags(p, at + e * Math.min(w * .36, 18), colour)
    })
    // a fountain, where the square is large enough
    if (!branch && !p.id.part && p.street > 9) { const x = p.side * -p.W * .28, z = p.street - 4.5; if (lot.free(x - 3, z - 3, x + 3, z + 3, .3)) { kit.put('fountain:2.4', x, lot.ground(x, z), z); lot.take(x - 3, z - 3, x + 3, z + 3) } }
    p.drive(-14); p.park(40, .7)
    for (let k = 0; k < 12; k++) { const x = p.x0 + 1 + k * .65; if (lot.free(x - .25, .5, x + .25, 2.3, .1)) kit.put('bike', x, lot.ground(x, 1.4) + .03, 1.4, .15, lot.pick(COURT_GROUND)) }
    p.green(1.2, 'hedge'); p.avenue(); finish(p)
  },
}

export const prison: Pattern = {
  name: 'Prison', params: [{ key: 'wall', label: 'Height of the wall', min: 3.5, max: 8, step: .5, value: 5.5, unit: ' m' }],
  build(lot, set) {
    const p = new Plot(lot), { kit } = lot, { W, D, x0, x1 } = p, h = set('wall'), f = lot.site.floors, grey = p.of([0xb9b6ad, 0xa8a8a4, 0xc2b8a4].map(rgb)), brick = p.style() < .4, kind = brick ? BRICK : CONCRETE, tint = brick ? p.of(OLD_BRICK) : grey, gate = Math.min(12, W * .4), gd = Math.min(9, D * .3), gx = p.side > 0 ? x0 + W * .3 : x1 - W * .3
    p.ground(PAVING); lot.lay(GRASS, rgb(0x77805a), x0, -D, x1, 0, .025)
    // the gatehouse stands in the wall: staff and visitors on foot, lorries through a lock
    const g: Box = { x0: gx - gate / 2, x1: gx + gate / 2, z0: -gd, z1: 0, f: 2 }, T = .5
    p.body(g); lot.wall([g.x0, 0], [g.x1, 0], 0, 5, 4.6, kind, tint, (k, n) => k === 0 ? { w: 3.8, h: 4.2, up: 0, fit: 'gate:3.8:4.2', tint: rgb(0x3b4650) } : k === n - 1 ? { w: 1.4, h: 2.4, up: 0, fit: 'door:1.4:2.4', tint: rgb(0x3b4650) } : undefined)
    const skin: Skin = { style: 'bands', kind, tint, frame: DARK_FRAME }; facade(lot, [g.x0, g.x1, g.z0, 0], 0, 1, 0, 5, [false, true, false, true], skin, 0); facade(lot, [g.x0, g.x1, g.z0, 0], 1, 2, 5, 3.2, [false, false, false, false], skin); lot.flatRoof(g.x0, g.x1, g.z0, 0, 8.2, GRAVEL, rgb(0xa9a59b), kind, tint, .6)
    lot.path(gx + gate * .3, 2.4, 0); lot.drive(g.x0 + .3, g.x0 + 5, .4, -.04); lot.lay(ASPHALT, TAR, g.x0 + .3, .4, g.x0 + 5, 100, .05); lot.take(g.x0, .4, g.x0 + 5, 100)
    const wall = (a: number, b: number, c: number, d: number) => { kit.box(a, -.4, b, c, h, d, CONCRETE, grey); kit.box(a - .12, h, b - .12, c + .12, h + .3, d + .12, PLAIN, STONE); lot.solid.push([a, b, c, d]); lot.take(a, b, c, d) }
    wall(x0, -T, g.x0, 0); wall(g.x1, -T, x1, 0); wall(x0, -D, x1, -D + T); wall(x0, -D + T, x0 + T, -T); wall(x1 - T, -D + T, x1, -T)
    // watchtowers in the corners
    if (W > 30 && D > 30) for (const [x, z] of [[x0, -D], [x1 - 3.2, -D], [x0, -3.2], [x1 - 3.2, -3.2]]) { kit.box(x + .3, 0, z + .3, x + 2.9, h + 2.4, z + 2.9, CONCRETE, grey); facade(lot, [x - .2, x + 3.4, z - .2, z + 3.4], 0, 1, h + 2.4, 2.6, [false, false, false, false], { style: 'glass', kind: METAL, tint: rgb(0x6f777c), frame: DARK_FRAME }); kit.box(x - .7, h + 5, z - .7, x + 3.9, h + 5.3, z + 3.9, METAL, rgb(0x55585c)); lot.take(x, z, x + 3.2, z + 3.2) }
    // rows of cells with small windows behind bars, yards between them
    const S = 3, small = W < 40 ? 3 : 6, bx0 = x0 + small, bx1 = x1 - small, cell: Opening = { w: 1, h: .8, up: 1.5, fit: 'bars:1:0.8' }, deep = 12
    let need = Math.max(140, zone(p) * .26)
    for (let z = -gd - (D > 60 ? 12 : 6); z - deep > -D + 3 && need > 80 && bx1 - bx0 > 8; z -= deep + 18) {
      const w = clamp(need / deep, 12, bx1 - bx0), a = p.side > 0 ? bx0 : bx1 - w, b: Box = { x0: a, x1: a + w, z0: z - deep, z1: z, f }; need -= w * deep; p.body(b)
      for (let k = 0; k < f; k++) lot.sides(b.x0, b.x1, b.z0, b.z1).forEach(([q, r], s) => lot.wall(q, r, k * S, S, 2.8, kind, tint, (i, n) => !k && !s && i === n >> 1 ? { w: 1.4, h: 2.3, up: 0, fit: 'door:1.4:2.3', tint: rgb(0x3b4650) } : cell))
      lot.flatRoof(b.x0, b.x1, b.z0, b.z1, f * S, GRAVEL, rgb(0xa9a59b), kind, tint, .6); plant(lot, b.x0 + .5, b.x1 - .5, b.z0 + .5, b.z1 - .5, f * S, false)
    }
    ballCourt(p); if (zone(p) > 4500) pitch(p)
    p.drive(-8); lot.along('hedge', 1, 2, .4, lot.pick(GREENS)); finish(p)
  },
}
