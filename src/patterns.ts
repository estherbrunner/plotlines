/** The rules by which each type of building adapts to its plot, slope, street, sun and number of floors. */
import { FRONT, footprint, type Footprint, type Room } from './footprint.ts'
import { APART } from './line.ts'
import { unit } from './rng.ts'
import { bare, slab, turning, within, type Yard } from './yard.ts'
import { court, fire, hospital, police, prison, school, townHall, university, type Civic, type CivicId } from './civic.ts'
import { park } from './park.ts'
import { depot, works, type Work } from './works.ts'
import { landmark, type Mark } from './landmarks.ts'
import { ASPHALT, BRICK, CONCRETE, GLASS, GRASS, GRAVEL, Kit, METAL, PAVING, PLAIN, PLASTER, SEAM, TILES, WATER, WOOD, rgb, type Opening, type Rgb, type V3 } from './kit.ts'

/** a plot as the simulation knows it: corners x, z (two at the street, then the two at the back), share under the building, floors */
export interface Site { poly: ArrayLike<number>; share: number; floors: number; seed: number; height: (x: number, z: number) => number; /** whether a street with its pavements lies there, which needs no ground from the plot */ paved?: (x: number, z: number) => boolean; /** where the sun stands at noon, as a unit vector on the map */ sun: readonly [number, number]; /** kinds of trees people plant here */ grove?: readonly number[]; /** where on the plot one may build, if not everywhere */ room?: Room; /** a shop at the street; flats have one unless it says no */ shop?: boolean; /** what offices are used for, if not for offices */ trade?: 'lab' | 'works' | 'primary' | 'secondary' | 'vocational' | 'branch' | Work | Mark; /** which part of a public building this is */ civic?: Civic; /** the plot lies in a hole cut out of the land */ rim?: boolean; /** the ground that belongs to it, if that reaches beyond the four corners */ yard?: Yard; /** the same with fewer bends */ rough?: Yard
  /** where the building stands, if not where its plot would have it, as after the plot was made smaller, or for one of the sections of a long building, the height of its ground floor, and the sections next to it */ body?: Footprint; floor?: number; joints?: Joint[] }
/** where a section meets the next one: the edge of its plot, left (-1) or right as seen from the street, and how many floors higher the other one stands */
interface Joint { edge: number; side: number; rise: number }
export interface Param { key: string; label: string; min: number; max: number; step: number; value: number; unit?: string }
export interface Pattern { name: string; /** height of a storey, by which sections along a slope differ */ step?: number; params: Param[]; build: (lot: Lot, set: (key: string) => number) => void }

export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
const hex = (...c: number[]) => c.map(rgb)
export const LAWN = rgb(0x6c7d4c), SLABS = rgb(0xb9b2a5), TAR = rgb(0x55575b), LINE = rgb(0xe6e6e0), BASE = rgb(0x9c978d), NAVY = rgb(0x1a2338), STONE = rgb(0xcfc9bd)
export const GREENS = hex(0x5a6b3c, 0x667542, 0x4c6038, 0x737b48), CARS = hex(0xb8bcc2, 0x23262b, 0xf0f0ee, 0x7e1f22, 0x274b78, 0x5b6167, 0x3c5a48), FRAMES = hex(0xf0eee8, 0x3a3d42, 0x5b4636)
const UP = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const

/** ground made level, or evenly sloping, for something that needs it */
interface Pad { x0: number; z0: number; x1: number; z1: number; h: (x: number, z: number) => number; paved?: boolean; /** part of a path or its stairs */ path?: boolean }
/** steepest ramp a car drives up */
const RAMP = .13

/** a stretch of the border around the ground: from, to, which side of the plot it lies on, and the way inwards */
interface Edge { a: [number, number]; b: [number, number]; side: number; nx: number; nz: number; l: number; /** what lies beyond belongs to the same park */ open: boolean }

/** a plot in the frame of its building, with everything rules ask about it */
export class Lot {
  pads: Pad[] = []
  kit: Kit; site: Site; /** size of the building the plot allows */ wide: number; deep: number; corners: [number, number][]; low = 0; /** the ground that belongs to the plot, in shapes without dents, and the border around it */ pieces: [number, number][][]; edges: Edge[]; /** from where to where it reaches: x0, z0, x1, z1 */ span: [number, number, number, number]; /** height of the ground floor if the building were not a section of a longer one */ own: number
  taken: [number, number, number, number][] = []; private draws = 0

  constructor(site: Site, /** what is level with the ground floor: the highest corner of the building, or of its front only */ level: 'front' | 'all', far = false) {
    const { poly, seed } = site, f = site.body ?? footprint(poly, clamp(site.share, .15, .75), site.room), kit = this.kit = new Kit(far)
    if (site.grove) kit.grove = site.grove
    this.site = site; this.wide = 2 * Math.hypot(...f.u); this.deep = 2 * Math.hypot(...f.w)
    const l = this.deep / 2, bx = -f.w[0] / l, bz = -f.w[1] / l
    kit.frame(f.x - f.w[0], 0, f.y - f.w[1], bx, bz, seed)
    const here = (X: number, Z: number): [number, number] => { const x = X - kit.ox, z = Z - kit.oz; return [x * kit.rx + z * kit.rz, x * bx + z * bz] }, { pieces, edges } = site.yard ?? bare(poly)
    this.corners = [0, 1, 2, 3].map(k => here(poly[k * 2], poly[k * 2 + 1]))
    this.pieces = pieces.map(p => Array.from({ length: p.length / 2 }, (_, k) => here(p[k * 2], p[k * 2 + 1])))
    // all the way round in the same direction as the corners
    const turn = turning(this.corners.flat())
    this.edges = edges.map(([X, Z, U, V, side, open]) => { const a = here(X, Z), b = here(U, V), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, side, nx: -(b[1] - a[1]) / l * turn, nz: (b[0] - a[0]) / l * turn, l, open: !!open } }).filter(e => e.l > .01)
    const all = this.pieces.flat(); this.span = [0, 1].flatMap(k => all.reduce((m, p) => Math.min(m, p[k]), 1e9)).concat([0, 1].flatMap(k => all.reduce((m, p) => Math.max(m, p[k]), -1e9))) as [number, number, number, number]
    const w = this.wide / 2, hs = [[-w, 0], [0, 0], [w, 0], ...level === 'all' ? [[-w, -this.deep], [w, -this.deep]] : []].map(([x, z]) => this.ground(x, z))
    this.own = Math.max(...hs) + .15; kit.oy = site.floor ?? this.own
  }
  /** a number from 0 to 1, always the same for the same plot */
  chance() { return unit(this.site.seed, ++this.draws, 77, 3) }
  pick<T>(from: readonly T[]) { return from[Math.min(from.length - 1, this.chance() * from.length | 0)] }
  /** height of the ground above the ground floor, as nature left it */
  natural(x: number, z: number) { const [X, , Z] = this.kit.out([x, 0, z]); return this.site.height(X, Z) - this.kit.oy }
  private pad(x: number, z: number) { for (let k = this.pads.length - 1; k >= 0; k--) { const p = this.pads[k]; if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p } }
  /** the same once it has been cut and filled */
  ground(x: number, z: number) { return this.pad(x, z)?.h(x, z) ?? this.natural(x, z) }
  /** where the ground of the plot meets the street, and how high the street lies there */
  front(x: number) {
    const [[a, c], [b, d]] = this.corners, z = c + (d - c) * clamp((x - a) / (b - a || 1), 0, 1); let out = 1e9
    if (this.site.yard) for (const { a: [p, q], b: [r, s], side } of this.edges) if (!side && p !== r && (p - x) * (r - x) <= 0) { const y = q + (s - q) * (x - p) / (r - p); if (y > z - .01 && y < out) out = y }
    // at the end of a drive of its own the way to the door is short
    return out < z + 12 ? out : z
  }
  street(x: number) { return this.natural(x, this.front(x)) }
  /** Where the ground falls away behind the street, the building is raised, so that nobody has to step down to its door. Returns whether it was. */
  lift() { if (this.site.floor !== undefined) return this.site.floor > this.own + .1; const by = this.street(0) + .05; if (by > .1) this.kit.oy += Math.min(by, 2); return by > .1 }
  /** how many floors higher the next section on this side stands, if there is one */
  joint(side: number) { return this.site.joints?.find(j => j.side === side)?.rise }
  /** makes the ground level at height y */
  level(x0: number, z0: number, x1: number, z1: number, y: number, path = false) { this.pads.push({ path, x0, z0, x1, z1, h: () => y }) }
  /** a drive that climbs evenly from the street to height y at z0 */
  drive(x0: number, x1: number, z0: number, y: number, path = false) { if (!path) this.gate(x0, x1); this.pads.push({ path, x0, z0, x1, z1: 100, h: (x, z) => y + (this.street(x) - y) * clamp((z - z0) / Math.max(.01, this.front(x) - z0), 0, 1), paved: true }) }
  /** where vehicles come in, from x0 to x1 */
  ways: [number, number][] = []
  /** Vehicles come in between x0 and x1, as far as that is at the street. The street keeps this stretch free. */
  gate(x0: number, x1: number) {
    const E = this.edges.filter(e => !e.side), rim = (x: number) => { let out = -1e9; for (const { a: [p, q], b: [r, s] } of E) if (Math.abs(r - p) > .1 && (p - x) * (r - x) <= 0) out = Math.max(out, q + (s - q) * (x - p) / (r - p)); return out > -1e9 ? out : this.front(x) }
    const xs = [this.corners[0][0], this.corners[1][0], ...E.filter(e => Math.min(e.a[1], e.b[1]) > -2).flatMap(e => [e.a[0], e.b[0]])], a = Math.max(x0, Math.min(...xs)), b = Math.min(x1, Math.max(...xs))
    if (b - a < 1.5) return
    this.ways.push([a, b])
    const at = (x: number, by: number) => { const [X, , Z] = this.kit.out([x, 0, rim(x) + by]); return [X, Z] }
    this.kit.gates.push([...at(a + .01, -.5), ...at(b - .01, -.5), ...at(b - .01, 5), ...at(a + .01, 5)])
  }
  /** how much a wall facing this way sees of the sun at noon: 1 straight, -1 not at all */
  sunny(x: number, z: number) { const [a, , b] = this.kit.dir([x, 0, z]); return a * this.site.sun[0] + b * this.site.sun[1] }
  /** from where to where the plot reaches at this depth */
  reach(z: number): [number, number] {
    let lo = 1e9, hi = -1e9
    this.corners.forEach(([x0, z0], k) => { const [x1, z1] = this.corners[(k + 1) % 4]; if (z < Math.min(z0, z1) || z > Math.max(z0, z1) || z0 === z1) return; const x = x0 + (x1 - x0) * (z - z0) / (z1 - z0); lo = Math.min(lo, x); hi = Math.max(hi, x) })
    return lo > hi ? [0, 0] : [lo, hi]
  }
  /** free width left and right of a body from x0 to x1 over its depth */
  gaps(x0: number, x1: number, deep: number) { const a = this.reach(-.1), b = this.reach(-deep); return [x0 - Math.max(a[0], b[0]), Math.min(a[1], b[1]) - x1] }
  /** how far the plot reaches back behind this depth */
  behind(x: number, deep: number) { let z = -deep; while (this.holds(x, z - .5, 0)) z -= .5; return -deep - z }
  holds(x: number, z: number, margin: number) {
    let side = 0
    for (let k = 0; k < 4; k++) {
      const [x0, z0] = this.corners[k], [x1, z1] = this.corners[(k + 1) % 4], l = Math.hypot(x1 - x0, z1 - z0) || 1, d = ((x1 - x0) * (z - z0) - (z1 - z0) * (x - x0)) / l
      side ||= Math.sign(d)
      if (d * side < margin) return false
    }
    return true
  }
  /** the same with the yard */
  covers(x: number, z: number, margin: number) {
    if (!this.site.yard) return this.holds(x, z, margin)
    if (x < this.span[0] || z < this.span[1] || x > this.span[2] || z > this.span[3] || !this.pieces.some(p => within(p.flat(), x, z))) return false
    return margin <= 0 || this.edges.every(({ a, b, l }) => { const u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l, t = clamp((x - a[0]) * u + (z - a[1]) * v, 0, l); return Math.hypot(a[0] + u * t - x, a[1] + v * t - z) >= margin })
  }
  /** how far it is from a place at the edge of the plot to the border of its yard, in this direction */
  exit(x: number, z: number, dx: number, dz: number) { let t = 0; if (this.site.yard) while (t < 60 && this.covers(x + dx * (t + .25), z + dz * (t + .25), 0)) t += .25; return t }
  take(x0: number, z0: number, x1: number, z1: number) { this.taken.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]) }
  free(x0: number, z0: number, x1: number, z1: number, margin = .3) {
    return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].every(([x, z]) => this.holds(x, z, margin)) && !this.taken.some(t => x0 < t[2] && x1 > t[0] && z0 < t[3] && z1 > t[1])
  }

  /** covers part of the plot, following the ground and ending at the plot's edge; `cell`: pieces up to this size may ignore how the ground bends */
  lay(kind: number, tint: Rgb, x0: number, z0: number, x1: number, z1: number, lift: number, cell = this.kit.far ? 15 : 5) {
    const { far } = this.kit
    if (kind === ASPHALT && z1 > this.front((Math.max(x0, this.span[0]) + Math.min(x1, this.span[2])) / 2)) this.gate(x0, x1)
    if (far && (x1 - x0) * (z1 - z0) < 8) return
    let shape: [number, number][], turn = 1
    // cut only where levelled ground begins or ends, and where the ground bends
    const piece = (a: number, c: number, b: number, d: number): void => {
      let on: Pad | undefined
      for (let k = this.pads.length - 1; k >= 0 && !on; k--) {
        const q = this.pads[k], e = .001
        if (q.x0 > b - e || q.x1 < a + e || q.z0 > d - e || q.z1 < c + e) continue
        for (const x of [q.x0, q.x1]) if (x > a + e && x < b - e) { piece(a, c, x, d); return piece(x, c, b, d) }
        for (const z of [q.z0, q.z1]) if (z > c + e && z < d - e) { piece(a, c, b, z); return piece(a, z, b, d) }
        on = q
      }
      if (on?.paved && lift < .045) return
      const h = on ? on.h : (x: number, z: number) => this.natural(x, z), mx = (a + b) / 2, mz = (c + d) / 2, wide = b - a > cell, deep = d - c > cell
      if (wide || deep) {
        const A = h(a, c), B = h(b, c), C = h(b, d), D = h(a, d), off = Math.max(Math.abs(h(mx, c) - (A + B) / 2), Math.abs(h(b, mz) - (B + C) / 2), Math.abs(h(mx, d) - (C + D) / 2), Math.abs(h(a, mz) - (A + D) / 2), Math.abs(h(mx, mz) - (A + C) / 2), Math.abs(h(mx, mz) - (B + D) / 2))
        if (off > (far ? .02 : .008)) { if (wide && (!deep || b - a > d - c)) { piece(a, c, mx, d); return piece(mx, c, b, d) } piece(a, c, b, mz); return piece(a, mz, b, d) }
      }
      let p: [number, number][] = [[a, d], [b, d], [b, c], [a, c]]
      for (let k = 0; k < shape.length && p.length; k++) {
        const [ex, ez] = shape[k], [fx, fz] = shape[(k + 1) % shape.length], side = ([x, z]: [number, number]) => turn * ((fx - ex) * (z - ez) - (fz - ez) * (x - ex))
        p = p.flatMap((q, i) => { const r = p[(i + 1) % p.length], s = side(q), t = side(r), cut: [number, number][] = s * t < -1e-9 ? [[q[0] + (r[0] - q[0]) * s / (s - t), q[1] + (r[1] - q[1]) * s / (s - t)]] : []; return s >= -1e-9 ? [q, ...cut] : cut })
      }
      if (p.length > 2) this.kit.face(p.map(([x, z]) => [x, h(x, z) + lift, z]), p.map(([x, z]) => [x, z]), kind, tint)
    }
    for (shape of this.pieces) {
      const xs = shape.map(p => p[0]), zs = shape.map(p => p[1]), a = Math.max(x0, Math.min(...xs)), c = Math.max(z0, Math.min(...zs)), b = Math.min(x1, Math.max(...xs)), d = Math.min(z1, Math.max(...zs))
      turn = turning(shape.flat()); if (b > a && d > c) piece(a, c, b, d)
    }
  }
  /** joins the plot to the land around it, which is drawn in coarser pieces: its own edge down to the ground, a strip of ground beyond, and a sheet below that shows through fine cracks */
  rim() {
    const earth = rgb(0x6f6a50)
    // each shape on its own, as the yard may lie on a slope
    for (const shape of this.kit.far ? this.pieces.slice(0, 1) : this.pieces) {
      const mx = shape.reduce((s, c) => s + c[0], 0) / shape.length, mz = shape.reduce((s, c) => s + c[1], 0) / shape.length; let low = 1e9
      for (const a of shape === this.pieces[0] ? [0, .25, .5, .75, .98] : [0, .5, .98]) for (const b of shape === this.pieces[0] ? [0, .25, .5, .75, .98] : [a]) for (const c of shape) low = Math.min(low, this.ground(mx + (c[0] - mx) * a, mz + (c[1] - mz) * b), this.ground(mx + (c[0] - mx) * a, mz + (c[1] - mz) * a))
      const sheet = shape.map(([x, z]): V3 => [x, low - .3, z])
      this.kit.flat(turning(shape.flat()) < 0 ? sheet : sheet.reverse(), GRASS, LAWN)
    }
    // the strips beyond the border meet where it bends
    const E = this.edges
    // just beyond the border, where a pavement may begin
    const street = ({ a, b, nx, nz, l }: Edge, t: number) => { const s = clamp(t, Math.min(.5, .5 / l), Math.max(.5, 1 - .5 / l)), [X, , Z] = this.kit.out([a[0] + (b[0] - a[0]) * s - nx, 0, a[1] + (b[1] - a[1]) * s - nz]); return !!this.site.paved?.(X, Z) }
    const own = (p: Edge, e: Edge) => Math.hypot(p.b[0] - e.a[0], p.b[1] - e.a[1]) > .02 || street(p, 1) !== street(e, 0)
    const corner = E.map((e, i) => { const p = E[(i + E.length - 1) % E.length]; if (own(p, e)) return [e.nx, e.nz]; const x = e.nx + p.nx, z = e.nz + p.nz, q = Math.max(.6, (x * x + z * z) / 2); return [x / q, z / q] })
    E.forEach((edge, k) => {
      const { a, b, side, nx, nz, l } = edge
      const n = Math.ceil(l / (this.kit.far ? 12 : 5)), turn = (b[0] - a[0]) * nz - (b[1] - a[1]) * nx < 0, [ax, az] = corner[k], next = E[(k + 1) % E.length], [bx, bz] = own(edge, next) ? [nx, nz] : corner[(k + 1) % E.length]
      const at = (t: number, mid: number): V3[] => {
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, ux = ax + (bx - ax) * t, uz = az + (bz - az) * t, h = this.natural(x, z) + .06, X = x - ux * 1.8, Z = z - uz * 1.8, s = t + (mid - t) * .02, G = this.ground(a[0] + (b[0] - a[0]) * s + ux * .05, a[1] + (b[1] - a[1]) * s + uz * .05)
        // the skirt stays behind walls that hold back the ground, and the strip behind those of a cutting
        const e = G < h - .1 ? .1 : 0
        return [[x + ux * .06, Math.max(h, G + .02), z + uz * .06], [x - ux * e, h, z - uz * e], [X, this.natural(X, Z) + .06, Z]]
      }
      const cuts = this.pads.flatMap(r => [...Math.abs(b[0] - a[0]) > .1 ? [r.x0, r.x1].map(x => (x - a[0]) / (b[0] - a[0])) : [], ...Math.abs(b[1] - a[1]) > .1 ? [r.z0, r.z1].map(z => (z - a[1]) / (b[1] - a[1])) : []])
      // between an entrance and the pavement the strip is paved too, in short pieces that follow the ground
      const ways = side || Math.abs(b[0] - a[0]) < .1 ? [] : this.ways
      for (const [u, v] of ways) for (let k = 0, m = this.kit.far ? 1 : Math.ceil((v - u) / 1.5); k <= m; k++) cuts.push((u + (v - u) * k / m - a[0]) / (b[0] - a[0]))
      const ts = [...Array.from({ length: n + 1 }, (_, i) => i / n), ...cuts.filter(t => t > 0 && t < 1)].sort((u, v) => u - v).filter((t, i, all) => !i || t - all[i - 1] > 1e-3)
      for (let i = 0; i + 1 < ts.length; i++) {
        const mid = (ts[i] + ts[i + 1]) / 2, p = at(ts[i], mid), q = at(ts[i + 1], mid), x = a[0] + (b[0] - a[0]) * mid, way = ways.some(([u, v]) => x > u && x < v)
        for (const [s, kind, tint] of [[0, GRAVEL, earth], [1, way ? ASPHALT : GRASS, way ? TAR : LAWN]] as const) {
          if (s && (this.site.joints?.some(j => j.edge === side) || street(edge, ts[i]) && street(edge, ts[i + 1]))) continue
          if (!s && Math.max(p[0][1] - p[1][1], q[0][1] - q[1][1]) < .03) continue
          // across an entrance it also follows the bank between plot and street
          const rows = s && way && !this.kit.far ? 4 : 1, row = ([ , u, v]: V3[], t: number): V3 => { const x = u[0] + (v[0] - u[0]) * t, z = u[2] + (v[2] - u[2]) * t; return [x, t > 0 && t < 1 ? this.natural(x, z) + .06 : t ? v[1] : u[1], z] }
          for (let r = 0; r < rows; r++) { const f = s ? [row(p, (r + 1) / rows), row(q, (r + 1) / rows), row(q, r / rows), row(p, r / rows)] : [p[1], q[1], q[0], p[0]]; this.kit.flat(turn ? f : f.reverse(), kind, tint) }
        }
      }
    })
  }
  /** a wall that leaves out openings the ground would cover */
  wall(a: [number, number], b: [number, number], y: number, h: number, pitch: number, kind: number, tint: Rgb, cell?: (k: number, n: number) => Opening | undefined, margin?: number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l
    return this.kit.storey(a, b, y, h, pitch, kind, tint, cell && ((k, n) => { const o = cell(k, n), t = (k + .5) / n; return o && o.up > .05 && this.ground(a[0] + (b[0] - a[0]) * t + nx * .4, a[1] + (b[1] - a[1]) * t + nz * .4) > y + o.up - .1 ? undefined : o }), margin)
  }
  /** the four walls of a body: front, right, back, left */
  sides(x0: number, x1: number, z0: number, z1: number): [[number, number], [number, number]][] { return [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]] }
  /** Carries a body down to the ground; where the slope lays a storey bare, it gets windows. `holes`: doors and gates in the front below the ground floor, each with the height of its sill. */
  base(x0: number, x1: number, z0: number, z1: number, tint: Rgb, holes: { x: number; y: number; o: Opening }[] = [], /** height of its ground floor */ Y = 0) {
    const walls = this.sides(x0, x1, z0, z1), H = 2.7, { kit } = this
    const lows = walls.map(([a, b], s) => Math.min(...[.02, .25, .5, .75, .98].map(t => this.ground(a[0] + (b[0] - a[0]) * t + UP[s][0] * .1, a[1] + (b[1] - a[1]) * t + UP[s][1] * .1)), ...s ? [] : holes.map(h => h.y)) - Y), low = Math.min(...lows)
    if (low > -.02) return
    walls.forEach(([a, b], s) => {
      const [nx, nz] = UP[s], bare = (k: number, n: number) => { const t = (k + .5) / n; return this.ground(a[0] + (b[0] - a[0]) * t + nx * .5, a[1] + (b[1] - a[1]) * t + nz * .5) - Y }, foot = low - .4
      if (!s && holes.length) {
        let from = x0
        const plain = (to: number) => { if (to > from + .01) kit.storey([from, z1], [to, z1], Y + foot, -foot, 3, CONCRETE, tint) }
        for (const { x, y, o } of [...holes].sort((p, q) => p.x - q.x)) {
          const l = x - o.w / 2 - .15, r = x + o.w / 2 + .15
          plain(l); kit.storey([l, z1], [r, z1], y, Y - y, r - l, CONCRETE, tint, () => o, 0); if (y - Y > foot) kit.storey([l, z1], [r, z1], Y + foot, y - Y - foot, 3, CONCRETE, tint); from = r
        }
        return plain(x1)
      }
      const depth = Math.min(H, -foot)
      kit.storey(a, b, Y - depth, depth, 3, CONCRETE, tint, depth < H ? undefined : (k, n) => bare(k, n) < -2.1 ? { w: 1.2, h: 1.1, up: 1, fit: 'window:1.2:1.1' } : undefined)
      if (foot < -H) kit.storey(a, b, Y + foot, -H - foot, 3, CONCRETE, tint)
    })
  }

  /** The way from the street to a door with its sill at height y: even, or with stairs where it is steep. Returns false where neither fits. */
  path(x: number, wide: number, y: number, z = 0) {
    const { kit } = this, end = this.front(x), s = this.street(x), drop = y - s, room = end - z, a = x - wide / 2, b = x + wide / 2, n = Math.ceil(Math.abs(drop) / .175), rise = drop / n, run = n * .29, rail = rgb(0x4a4e54), before = [this.pads.length, this.later.length], far = () => { if (kit.far) [this.pads.length, this.later.length] = before }
    if (Math.abs(drop) <= .09 * room) this.drive(a, b, z, y - .04, true)
    else if (run + 1.1 <= room) {
      const c = z + 1.1, e = c + run
      this.level(a, z - .5, b, c, y - .04, true); this.pads.push({ path: true, x0: a, z0: c, x1: b, z1: e, h: (_, q) => y - (q - c) / run * drop - Math.abs(rise) * 1.2 }); this.drive(a, b, e, s, true)
      this.later.push(() => {
        for (let k = 1; k < n; k++) kit.box(a, Math.min(y, s) - .3, c + (k - 1) * .29, b, y - k * rise + .01, c + k * .29, CONCRETE, STONE)
        if (Math.abs(drop) > .7) for (const u of [a + .05, b - .05]) kit.put(`stairrail:${n}:${rise.toFixed(3)}`, u, y, c, 0, rail)
      })
    } else if (drop > 0) {
      // no room towards the street: a landing, and stairs along the wall to where the ground is higher
      const way = this.natural(x + 4, z + 1) > this.natural(x - 4, z + 1) + .05 || Math.abs(this.natural(x + 4, z + 1) - this.natural(x - 4, z + 1)) <= .05 && x < 0 ? 1 : -1, d = z + 1.25, foot = Math.min(this.natural(a - 4, d), this.natural(b + 4, d), s) - .3, from = way > 0 ? b : a
      let k = 1
      while (k < 24 && y - k * .175 > this.natural(from + way * k * .29, z + .6) + .08) k++
      const to = from + way * k * .29
      this.later.push(() => {
        kit.box(a, foot, z, b, y, d, CONCRETE, STONE)
        for (let i = 1; i < k; i++) { const p = from + way * (i - 1) * .29, q = p + way * .29; kit.box(Math.min(p, q), foot, z, Math.max(p, q), y - i * .175, d, CONCRETE, STONE) }
        kit.put(`stairrail:${k}:0.175`, from, y, d - .05, way * Math.PI / 2, rail); kit.put(`rail:${wide}`, x, y, d - .05, 0, rail); kit.put('rail:1.2', way > 0 ? a : b, y, z + .62, Math.PI / 2, rail)
      })
      this.take(Math.min(a, to), z, Math.max(b, to), d)
      this.later.push(() => this.lay(PAVING, SLABS, Math.min(to, to + way * 1.4), z, Math.max(to, to + way * 1.4), 30, .05)); this.take(Math.min(to, to + way * 1.4), z, Math.max(to, to + way * 1.4), end)
      far(); return true
    } else return false
    this.later.push(() => this.lay(PAVING, SLABS, a, z, b, 30, .05)); this.take(a - .1, z, b + .1, end)
    far(); return true
  }
  /** what can only be drawn once all ground is levelled */
  private later: (() => void)[] = []
  /** draws paths and stairs, and holds back the ground with walls wherever it was cut or filled */
  finish(fenced = false) {
    for (const f of this.later) f()
    const { kit } = this, tint = rgb(0xaaa598)
    const wall = (a: [number, number], b: [number, number], inner: (x: number, z: number) => number, outer: (x: number, z: number) => number, inside: boolean, path = false) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 1.5)), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l
      if (l < .01) return
      type Bit = { p: [number, number]; q: [number, number]; i0: number; i1: number; o0: number; o1: number }
      let run: Bit | undefined
      const at = (t: number): [number, number] => [a[0] + dx * l * t, a[1] + dz * l * t], draw = () => {
        if (!run) return
        const { p, q, i0, i1, o0, o1 } = run, [s, e, h0, h1, l0, l1] = i0 + i1 > o0 + o1 ? [p, q, i0, i1, o0, o1] : [q, p, o1, o0, i1, i0], c = kit.far ? .02 : path && i0 + i1 > o0 + o1 ? .03 : .12, len = Math.hypot(e[0] - s[0], e[1] - s[1]), ux = (e[0] - s[0]) / len, uz = (e[1] - s[1]) / len, w = .22, S = [s[0] + uz * w, s[1] - ux * w], E = [e[0] + uz * w, e[1] - ux * w]
        run = undefined
        kit.flat([[s[0], l0 - .3, s[1]], [e[0], l1 - .3, e[1]], [e[0], h1 + c, e[1]], [s[0], h0 + c, s[1]]], CONCRETE, tint)
        if (kit.far) return
        kit.flat([[s[0], h0 + c, s[1]], [e[0], h1 + c, e[1]], [E[0], h1 + c, E[1]], [S[0], h0 + c, S[1]]], CONCRETE, STONE); kit.flat([[E[0], h1 - .1, E[1]], [S[0], h0 - .1, S[1]], [S[0], h0 + c, S[1]], [E[0], h1 + c, E[1]]], CONCRETE, tint)
      }
      // walls end exactly where other levelled ground begins
      const ends = [...Array.from({ length: n + 1 }, (_, k) => k / n), ...this.pads.flatMap(r => [...Math.abs(dx) > .1 ? [r.x0, r.x1].map(x => (x - a[0]) / dx / l) : [], ...Math.abs(dz) > .1 ? [r.z0, r.z1].map(z => (z - a[1]) / dz / l) : []]).filter(t => t > 0 && t < 1)].sort((u, v) => u - v).filter((t, k, all) => !k || t - all[k - 1] > .02 / l)
      for (let k = 0; k + 1 < ends.length; k++) {
        const p = at(ends[k]), q = at(ends[k + 1]), m = at((ends[k] + ends[k + 1]) / 2), len = l * (ends[k + 1] - ends[k])
        if (inside && !this.covers(m[0], m[1], .1) || this.solid.some(r => m[0] > r[0] - .05 && m[0] < r[2] + .05 && m[1] > r[1] - .05 && m[1] < r[3] + .05)) { draw(); continue }
        // heights are read a little away from the ends, where other levelled ground may begin
        const near = (u: [number, number]): [number, number] => [u[0] + (m[0] - u[0]) * .02, u[1] + (m[1] - u[1]) * .02], i0 = inner(...near(p)), i1 = inner(...near(q)), o0 = outer(...near(p)), o1 = outer(...near(q)), diff = (i0 + i1 - o0 - o1) / 2
        if (Math.abs(diff) < (kit.far ? .5 : .12)) { draw(); continue }
        // a straight wall is drawn in one piece
        const r = run as Bit | undefined, t = r ? Math.hypot(p[0] - r.p[0], p[1] - r.p[1]) : 0, T = t + len, on = (from: number, to: number, mid: number) => Math.abs(from + (to - from) * t / T - mid) < (kit.far ? .15 : .03)
        if (r && r.i0 + r.i1 > r.o0 + r.o1 === diff > 0 && Math.abs(r.i1 - i0) < .1 && Math.abs(r.o1 - o0) < .1 && on(r.i0, i1, i0) && on(r.o0, o1, o0)) { r.q = q; r.i1 = i1; r.o1 = o1 } else { draw(); run = { p, q, i0, i1, o0, o1 } }
        if (!kit.far && !fenced && Math.abs(diff) > 1.2 && len > .3) {
          const g = Math.sign(diff), h = diff > 0 ? [i0, i1] : [o1, o0], ux = dx * g, uz = dz * g
          kit.put(`rail:${len.toFixed(1)}`, m[0] + uz * .11, (h[0] + h[1]) / 2 + .12, m[1] - ux * .11, Math.atan2(-uz, ux), rgb(0x4a4e54), 1, 0, Math.atan2(h[1] - h[0], len))
        }
      }
      draw()
    }
    const O = .03
    for (const r of this.pads) {
      const x0 = r.x0, x1 = r.x1, z0 = Math.max(r.z0, this.span[1]), z1 = Math.min(r.z1, this.span[3])
      this.sides(x0, x1, z0, z1).forEach(([a, b], s) => { if (s === 0 && r.z1 > z1 || s === 2 && r.z0 < z0 || s % 2 === 0 && r.path) return; const [nx, nz] = UP[s]; wall(a, b, (x, z) => this.ground(x - nx * O, z - nz * O), (x, z) => this.ground(x + nx * O, z + nz * O), true, r.path) })
    }
    if (this.pads.length) for (const e of this.edges) {
      let { a, b } = e
      if ((b[0] - a[0]) * e.nz - (b[1] - a[1]) * e.nx > 0) [a, b] = [b, a]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * O, nz = (b[0] - a[0]) / l * O
      wall(a, b, (x, z) => this.ground(x - nx, z - nz), (x, z) => this.natural(x, z), false)
    }
  }
  /** what fills the ground, so that no walls are needed in there */
  solid: [number, number, number, number][] = []

  /** a, b along and across the ridge; `x`: the ridge runs along the street */
  axis(ridge: 'x' | 'z', x0: number, x1: number, z0: number, z1: number) {
    const on = ridge === 'x'
    return { p: (a: number, y: number, b: number): V3 => on ? [a, y, b] : [b, y, -a], turn: on ? 0 : Math.PI / 2, a0: on ? x0 : -z1, a1: on ? x1 : -z0, b0: on ? z0 : x0, b1: on ? z1 : x1 }
  }
  /** Returns how to stand things on it: s = 1 for the slope towards the street (or the right), a along the ridge, t from the eaves (0) to the ridge (1). */
  gable(ridge: 'x' | 'z', x0: number, x1: number, z0: number, z1: number, y: number, slope: number, over: number, kind: number, tint: Rgb, wall: number, plaster: Rgb, hip = false, attic?: Opening, /** ends, at a1 and at a0, that touch another house */ joined = [false, false]) {
    const { kit } = this, { p, turn, a0, a1, b0, b1 } = this.axis(ridge, x0, x1, z0, z1), half = (b1 - b0) / 2, mid = (b0 + b1) / 2, rise = half * slope, t = .2, ye = y - over * slope, [g1, g0] = joined.map(j => j ? .12 : hip ? over : over * .7)
    const cut = hip ? Math.min(half, (a1 - a0) / 2 - .01) : 0, top = y + rise + t, edge = darker(tint, .55)
    for (const s of [1, -1]) {
      const b = mid + s * (half + over), l = s > 0 ? a0 - g0 : a1 + g1, r = s > 0 ? a1 + g1 : a0 - g0, L = l + s * (cut + (hip ? over : 0)), R = r - s * (cut + (hip ? over : 0))
      kit.flat([p(l, ye + t, b), p(r, ye + t, b), p(R, top, mid), p(L, top, mid)], kind, tint)
      kit.flat([p(l, ye, b), p(r, ye, b), p(r, ye + t, b), p(l, ye + t, b)], PLAIN, edge)
      { const i = hip ? s > 0 ? a0 : a1 : l, j = hip ? s > 0 ? a1 : a0 : r; kit.flat([p(r, ye, b), p(l, ye, b), p(i, y, mid + s * half), p(j, y, mid + s * half)], PLAIN, STONE) }
      if (hip) {
        const a = s > 0 ? a1 + g1 : a0 - g0, c = s > 0 ? R : r + cut + over
        kit.flat([p(a, ye + t, mid + s * (half + over)), p(a, ye + t, mid - s * (half + over)), p(s > 0 ? c : a0 - g0 + cut + over, top, mid)], kind, tint)
        kit.flat([p(a, ye, mid - s * (half + over)), p(a, ye, mid + s * (half + over)), p(s > 0 ? a1 : a0, y, mid + s * half), p(s > 0 ? a1 : a0, y, mid - s * half)], PLAIN, STONE)
        kit.flat([p(a, ye, mid + s * (half + over)), p(a, ye, mid - s * (half + over)), p(a, ye + t, mid - s * (half + over)), p(a, ye + t, mid + s * (half + over))], PLAIN, edge)
      } else {
        const a = s > 0 ? a1 : a0, e = s > 0 ? a1 + g1 : a0 - g0, o = attic && !joined[s > 0 ? 0 : 1] && attic.h + attic.up + .3 < rise * (1 - attic.w / 2 / half) ? attic : undefined, from = mid + s * half, to = mid - s * half
        kit.face([p(a, y, from), p(a, y, to), p(a, y + rise, mid)], [[0, 0], [2 * half, 0], [half, rise]], wall, plaster, o ? [2 * half, o.w, o.up, o.up + o.h] : undefined)
        if (o?.fit) { const [x, h, z] = p(a, y + o.up, mid); kit.put(o.fit, x, h, z, turn + s * Math.PI / 2, o.tint) }
        for (const k of [1, -1]) { const q = [p(e, ye, mid + s * k * (half + over)), p(e, y + rise, mid), p(e, top, mid), p(e, ye + t, mid + s * k * (half + over))]; kit.flat(k > 0 ? q : q.reverse(), PLAIN, edge); const u = [p(e, ye, mid + s * k * (half + over)), p(a, ye, mid + s * k * (half + over)), p(a, y + rise, mid), p(e, y + rise, mid)]; kit.flat(k > 0 ? u : u.reverse(), PLAIN, STONE) }
      }
    }
    const angle = Math.atan(slope), run = half + over
    return {
      top: y + rise, length: a1 - a0, a0, a1, slant: run / Math.cos(angle), sunny: (s: number) => { const [x, , z] = p(0, 0, s); return this.sunny(x, z) },
      /** solar panels as seen from afar */
      patch: (s: number, a: number, b: number, k: number, l: number) => { const q = (u: number, t: number) => p(u, ye + .3 + run * t * slope, mid + s * run * (1 - t)), [f, g] = s > 0 ? [a, b] : [b, a]; if (b > a) kit.flat([q(f, k), q(g, k), q(g, l), q(f, l)], PLAIN, NAVY) },
      on: (name: string, s: number, a: number, k: number, hue?: Rgb, upright = false, lift = 0) => { const [x, h, z] = p(a, ye + t + run * k * slope + lift, mid + s * run * (1 - k)); kit.put(name, x, h, z, turn + (s > 0 ? 0 : Math.PI), hue, 1, upright ? 0 : angle) },
    }
  }
  flatRoof(x0: number, x1: number, z0: number, z1: number, y: number, kind: number, tint: Rgb, wall: number, plaster: Rgb, high = .7, /** no parapet towards the street, where doors lead out of a higher part */ open = false) {
    const t = .28, e = open ? z1 : z1 - t, { kit } = this
    if (kit.far) { y += high; high = 0; for (const [a, b] of this.sides(x0, x1, z0, z1)) kit.flat([[a[0], y - .7, a[1]], [b[0], y - .7, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], wall, plaster) }
    kit.flat([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], kind, tint)
    if (!kit.far) for (const [a, b, c, d] of [...open ? [] : [[x0, x1, z1 - t, z1]], [x0, x1, z0, z0 + t], [x0, x0 + t, z0 + t, e], [x1 - t, x1, z0 + t, e]]) kit.box(a, y, c, b, y + high, d, wall, plaster, PLAIN, STONE)
  }

  tree(x: number, z: number, h: number) { this.kit.tree(this.chance(), x, this.ground(x, z), z, this.chance() * 6, this.pick(GREENS), h) }
  /** trees wherever there is room, so many per 100 m² of plot */
  trees(per: number, tall: number) {
    const [x0, z0, x1] = this.span, w = x1 - x0, d = -z0, n = Math.min(60, Math.round(w * d / 100 * per))
    for (let k = 0; k < n; k++) { const x = x0 + this.chance() * w, z = z0 + this.chance() * d, h = tall * (.7 + .6 * this.chance()), r = h * .3; if (this.covers(x, z, r + h * .1) && !this.taken.some(t => x - r < t[2] && x + r > t[0] && z - r < t[3] && z + r > t[1])) { this.tree(x, z, h); this.take(x - r, z - r, x + r, z + r) } }
  }
  /** pieces side by side along the border on one side of the plot (0: street, 1 to 3: the others), a bit inside it, except where `gap` says so */
  along(name: string, length: number, edge: number, inside: number, tint: Rgb, gap: (x: number, z: number) => boolean = () => false) {
    // stretches that follow each other are one, whatever its bends
    const E = this.edges, first = Math.max(0, E.findIndex((e, i) => e.side === edge && E[(i + E.length - 1) % E.length].side !== edge)), runs: Edge[][] = []
    for (let i = 0; i < E.length; i++) { const e = E[(first + i) % E.length], run = runs.at(-1), last = run?.at(-1); if (e.side !== edge) { if (last) runs.push([]) } else if (last && Math.hypot(last.b[0] - e.a[0], last.b[1] - e.a[1]) < .02) run!.push(e); else if (run && !last) run.push(e); else runs.push([e]) }
    for (const run of runs) {
      const l = run.reduce((s, e) => s + e.l, 0), n = Math.floor((l - 2 * inside) / length)
      const on = (t: number) => { let k = 0; while (k < run.length - 1 && t > run[k].l) t -= run[k++].l; return run[k] }
      const at = (t: number) => { let k = 0; while (k < run.length - 1 && t > run[k].l) t -= run[k++].l; const e = run[k], f = clamp(t / e.l, 0, 1); return [e.a[0] + (e.b[0] - e.a[0]) * f + e.nx * inside, e.a[1] + (e.b[1] - e.a[1]) * f + e.nz * inside] }
      for (let k = 0; k < n; k++) { const s = (l - n * length) / 2 + k * length, [p, q] = at(s), [u, v] = at(s + length), x = (p + u) / 2, z = (q + v) / 2; if (!on(s + length / 2).open && !gap(x, z)) this.kit.put(name, x, this.ground(x, z), z, Math.atan2(q - v, u - p), tint) }
    }
  }
  /** parking bays side by side along x from x0, each 2.5 m wide and 5 m deep behind z; returns how many fitted */
  parking(x0: number, x1: number, z: number, full: number) {
    let n = 0
    for (let x = x0; x + 2.5 <= x1 + .01; x += 2.5) {
      if (!this.free(x, z - 5, x + 2.5, z, .2)) continue
      for (const e of [x, x + 2.5]) this.lay(PLAIN, LINE, e - .05, z - 5, e + .05, z, .09)
      this.take(x, z - 5, x + 2.5, z); n++
      if (this.chance() < full) this.car(x + 1.25, z - 2.5, this.chance() < .5 ? Math.PI / 2 : -Math.PI / 2)
    }
    return n
  }
  /** follows the slope it stands on */
  car(x: number, z: number, turn: number) {
    const u = Math.cos(turn), v = -Math.sin(turn), g = (l: number, w: number) => this.ground(x + u * l - v * w, z + v * l + u * w), along = (g(1.3, 0) - g(-1.3, 0)) / 2.6, across = (g(0, .7) - g(0, -.7)) / 1.4
    this.kit.put('car', x, (g(1.3, 0) + g(-1.3, 0)) / 2 + .06, z, turn, this.pick(CARS), 1, -Math.atan(across), Math.atan(along))
  }
}
export const darker = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k]

export const HOUSE_WALLS = hex(0xf1ebdd, 0xe9d9b8, 0xe2c9a6, 0xdfe0dc, 0xcdd5cf, 0xe6b89c, 0xf4f2ec), ROOFS = hex(0x8a5444, 0x7a4a3c, 0x5b5552, 0x6d5347, 0x4b4d50, 0x94644e), SHUTTERS = hex(0x4d6b57, 0x7a3b32, 0x46627a, 0x6b5a48, 0x37423f)

/** Homes side by side. Along a slope each has its own ground floor, so that all are entered from the street with a few steps at most; homes at the same height share a roof. */
const terrace = (lot: Lot, set: (key: string) => number) => {
  const { kit } = lot, c = () => lot.chance(), H = 2.8, f = clamp(lot.site.floors, 1, 4), d = Math.min(lot.deep, 10.5), high = lot.natural(0, -d) - lot.street(0) > 1.5, /* above the street, each home is wide enough for a garage below */ units = Math.max(2, Math.min(Math.round(lot.wide / 7.5), high ? Math.floor(lot.wide / 6.7) : 99)), w = Math.min(lot.wide, units * 9), x0 = -w / 2, x1 = w / 2, each = w / units
  const plaster = lot.pick(HOUSE_WALLS), finish = c() < .18 ? BRICK : PLASTER, tint = finish === BRICK ? rgb(0x96655a) : plaster, tiles = lot.pick(ROOFS), frame = lot.pick(FRAMES), shutters = lot.pick(SHUTTERS)
  const gaps = lot.gaps(x0, x1, d), drive = gaps[1] > gaps[0] ? 1 : -1, space = lot.behind(0, d), middle = (k: number) => x0 + (k + .5) * each, all = Array.from({ length: units }, (_, k) => k)
  /** the garage door at street level, or as close to it as the ground allows */
  const sill = (x: number) => { const s = lot.street(x); return s + clamp(lot.natural(x, 0) - s, -.3, .3) }
  const own = all.map(k => { const m = middle(k), l = m - each / 2 + .1, r = m + each / 2 - .1; return Math.max(...[l, m, r].flatMap(x => [lot.natural(x, 0), lot.natural(x, -d)]), lot.street(m) + .05) + .15 })
  const steep = Math.max(...all.map(k => own[k] - sill(middle(k)))), cellar = each > 6.6 && steep > 1.5
  if (cellar) for (const k of all) own[k] = Math.max(own[k], sill(middle(k) - 1.6) + 2.5)
  let F = 0
  if (cellar && Math.max(...all.map(k => own[k] - sill(middle(k) - 1.6))) > -STEEP) {
    const off = Math.min(3.6, space - 2), z = off < 2 ? 0 : -off, low = all.map(k => { const m = middle(k), xs = [m - each / 2 + .1, m, m + each / 2 - .1]; return Math.max(sill(m - 1.6) + 2.5, Math.max(...xs.flatMap(x => [lot.natural(x, z), lot.natural(x, z - d)])) - buried(f)) })
    if (low.every((y, k) => y < own[k] - .2)) { F = z; low.forEach((y, k) => { own[k] = y }) }
  }
  const B = F - d, back = space + F
  lot.take(x0 - .6, B - .6, x1 + .6, .3)
  const rows: { from: number; to: number; y: number }[] = []
  for (const k of all) { const r = rows.at(-1); if (r && Math.abs(r.y - own[k]) < .35) { r.to = k + 1; r.y = Math.max(r.y, own[k]) } else rows.push({ from: k, to: k + 1, y: own[k] }) }
  const shut = c() * 100 < set('shutters') && set('bay') > 2.5, per = Math.max(2, Math.round(each / set('bay'))), panels = c() * 100 < set('solar'), slope = Math.tan(set('pitch') * Math.PI / 180), over = set('over')
  const win: Opening = { w: 1.2, h: 1.4, up: .85, fit: 'window:1.2:1.4' }, gate: Opening = { w: 2.5, h: 2.2, up: 0, fit: 'gate:2.5:2.2', tint: frame }, french: Opening = { w: 2, h: 2.2, up: .02, fit: 'french:2:2.2', tint: frame }

  const homes = rows.flatMap(({ from, to, y }) => all.slice(from, to).map(k => {
    const a = x0 + from * each, pitch = (w * (to - from) / units - .7) / (per * (to - from)), bay = (k - from) * per, m = middle(k), g = m - 1.6, low = cellar && y - lot.natural(m + 1.7, .5) > 1.5, x = cellar ? m + 1.7 : a + .35 + (bay + .5) * pitch
    return { m, y, bay, g, gy: sill(g), x, low, at: low ? Math.min(y - 2.45, lot.street(x) + clamp(lot.natural(x, .5) - lot.street(x), -1.6, 1.6)) : y, door: lot.pick(SHUTTERS) }
  }))
  for (const { from, to } of rows) lot.solid.push([x0 + from * each, B, x0 + to * each, F])
  if (cellar) for (const o of homes) lot.drive(o.g - 1.5, o.g + 1.5, 0, o.gy - .03)
  const decks = F ? homes.map(o => plinth(lot, o.m - each / 2, o.m + each / 2, F, o.y, frame)) : []
  const upstairs = (o: typeof homes[0]) => f > 1 && lot.natural(o.m, B - 1.5) - o.y > 1.4
  const garage = !cellar && Math.max(...gaps) >= 3.5 ? stall(lot, drive > 0 ? x1 + .02 : x0 - 3.22, finish, tint, frame) : undefined
  const seats = back > 4 ? homes.map(o => { const half = Math.min(2.3, each / 2 - .3); return seat(lot, [o.m - half, B - 3, o.m + half, B], o.y + (upstairs(o) ? H : 0)) }) : []
  const ways = homes.map(o => lot.path(o.x, 1.4, o.at))
  lot.lay(GRASS, LAWN, -200, -300, 200, 100, .02)

  rows.forEach(({ from, to, y }, i) => {
    const a = x0 + from * each, b = x0 + to * each, L = b - a, mine = homes.slice(from, to), left = rows[i - 1], right = rows[i + 1], bays = per * (to - from), pitch = (L - .7) / bays, entry = (o: typeof homes[0]): Opening => ({ w: 1.05, h: 2.15, up: 0, fit: 'door:1.05:2.15', tint: o.door })
    if (F) lot.base(a, b, B, F, BASE, [], y)
    lot.base(a, b, F || B, 0, BASE, cellar ? mine.flatMap(o => [{ x: o.g, y: o.gy, o: gate }, ...o.low ? [{ x: o.x, y: o.at, o: entry(o) }] : []]) : [], y)
    lot.sides(a, b, B, F).forEach(([p, q], s) => {
      const next = s === 1 ? right : s === 3 ? left : undefined
      // a wall that the next house hides
      if (next && next.y >= y) return
      for (let e = 0; e < f; e++) {
        const Y = y + e * H, door = (k: number) => s || e ? undefined : mine.find(o => !o.low && Math.abs(o.x - (a + .35 + (k + .5) * pitch)) < pitch / 2)
        if (next || s % 2 && gaps[s === 1 ? 1 : 0] < 1.2) { lot.wall(p, q, Y, H, 3, finish, tint); continue }
        const n = lot.wall(p, q, Y, H, s % 2 ? 2.9 : pitch, finish, tint, k => { const o = door(k); return o ? entry(o) : s === 2 && k % per === per >> 1 && !!e === upstairs(mine[to - from - 1 - (k / per | 0)] ?? mine[0]) && e < 2 || !s && !e && F && k % per === per >> 1 ? french : s % 2 && (k + e) % 2 ? undefined : win })
        if (shut && s % 2 === 0) for (let k = 0; k < n; k++) {
          const x = s ? b - .35 - (k + .5) * pitch : a + .35 + (k + .5) * pitch
          if (!door(k) && !(s && !e) && pitch > 2.45 && !(!s && !e && F) && !(s && e === 1 && F) && lot.ground(x, s ? B - .4 : F + .4) < Y + .7) kit.put('shutters:1.2:1.4', x, Y + win.up, s ? B : F, s ? Math.PI : 0, shutters)
        }
      }
    })
    const roof = lot.gable('x', a, b, B, F, y + f * H, slope, over, TILES, tiles, finish, tint, false, { w: 1.2, h: 1.2, up: .5, fit: 'window:1.2:1.2' }, [!!right, !!left]), s = roof.sunny(1) >= roof.sunny(-1) ? 1 : -1, tiers = Math.min(2, Math.floor((roof.slant - 1.1) / 1.75))
    if (panels && tiers > 0) { if (kit.far) roof.patch(s, a + .7, b - .7, .45 / roof.slant, (.45 + 1.75 * tiers) / roof.slant); for (let x = a + 1.2; x < b - 1.1; x += 1.08) for (let r = 0; r < tiers; r++) roof.on('solar', s, x, (1.3 + r * 1.75) / roof.slant) }
    if (slope > .55) for (let n = Math.max(1, Math.floor(L / 4.2)), k = 0; k < n; k++) { const x = a + L * (k + .5) / n; if (roof.slant > 5 && slope > .7) roof.on('dormer:1.7', -s, x, .2, tiles, true, -.1); else roof.on('skylight', -s, x, .5) }
    for (let k = 0; k < to - from; k++) roof.on('chimney', -s, a + (k + .82) * each, .86, undefined, true)
  })
  homes.forEach((o, k) => {
    if (ways[k]) kit.put('canopy:1.7', o.x, o.at + 2.35, 0)
    kit.put('bin', o.x + (cellar ? -1.2 : 1.2), lot.ground(o.x + (cellar ? -1.2 : 1.2), .5), .5, 0, rgb(0x3d5a45))
    if (cellar) { lot.lay(PAVING, SLABS, o.g - 1.5, 0, o.g + 1.5, 30, .05); lot.take(o.g - 1.5, 0, o.g + 1.5, lot.front(o.g)); if (c() < .8) lot.car(o.g, 2.4, Math.PI / 2) }
  })
  garage?.()
  for (const x of decks) x()
  for (const s of seats) s(2, frame)
  greenery(lot, x0, x1, set('green'))
  lot.finish()
}

/** a garage beside the house, level with the street; returns what draws it once the ground is laid */
const stall = (lot: Lot, a: number, finish: number, tint: Rgb, frame: Rgb) => {
  const { kit } = lot, b = a + 3.2, s = lot.street((a + b) / 2), y = s + clamp(lot.natural((a + b) / 2, 0) - s, -.3, .3)
  lot.level(a - .1, -7.3, b + .1, -1.4, y - .03); lot.drive(a, b, -1.4, y - .03); lot.solid.push([a - .1, -7.3, b + .1, -1.45])
  return () => {
    lot.lay(PAVING, SLABS, a, -1.5, b, 30, .05); lot.take(a, -7.4, b, lot.front(a))
    kit.storey([a, -1.4], [b, -1.4], y, 2.6, 3, finish, tint, () => ({ w: 2.5, h: 2.15, up: 0, fit: 'gate:2.5:2.15', tint: frame }), .1)
    kit.box(a, Math.min(y, lot.natural(a, -7), lot.natural(b, -7)) - .4, -7.2, b, y, -1.42, CONCRETE, BASE); kit.box(a, y, -7.2, b, y + 2.6, -1.42, finish, tint); kit.box(a - .15, y + 2.6, -7.35, b + .15, y + 2.78, -1.1, PLAIN, STONE, GRASS, LAWN)
    if (lot.chance() < .75) lot.car((a + b) / 2, 1.4, Math.PI / 2)
  }
}

/** A place to sit outside, level with a floor at height y: cut into ground that rises, on a deck where it falls. Returns what draws it on the given side of the house. */
const seat = (lot: Lot, [ax, az, bx, bz]: number[], y: number) => {
  const { kit } = lot, h = [lot.natural(ax, az), lot.natural(bx, bz), lot.natural(ax, bz), lot.natural(bx, az)].map(v => v - y), cut = Math.max(...h) > .1, low = Math.min(...h)
  if (cut) lot.level(ax, az, bx, bz, y - .09)
  return (side: number, frame: Rgb) => {
    const [nx, nz] = UP[side], c = () => lot.chance(), Y = y - .03
    if (cut) lot.lay(PAVING, SLABS, ax, az, bx, bz, .06); else {
      // on the ground if it can, on posts if the slope falls away
      const under = y + (low < -.9 ? -.25 : low - .3)
      kit.box(ax, under, az, bx, Y, bz, WOOD, rgb(0x9c7f60))
      if (low < -.9) { kit.flat([[ax, under, az], [bx, under, az], [bx, under, bz], [ax, under, bz]], WOOD, rgb(0x6d5943)); for (const px of [ax + .15, bx - .15]) for (const pz of [az + .15, bz - .15]) kit.put(`post:${Math.max(.5, Math.ceil(y + .3 - lot.ground(px, pz)))}`, px, under, pz, 0, rgb(0x7d6549)) }
    }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2
    kit.put('table', mx + nx * .3, Y, mz + nz * .3, c() * 3); if (c() < .7) kit.put('parasol', mx + nx * .3, Y, mz + nz * .3, 0, lot.pick(SHUTTERS))
    if (low < -.6 && !cut) {
      const wide = +(nx ? bz - az : bx - ax).toFixed(1), t = nx ? Math.PI / 2 : 0
      kit.put(`rail:${wide}`, mx + nx * 1.45, Y, mz + nz * 1.45, t, frame)
      for (const e of [-1, 1]) kit.put('rail:3', mx + e * nz * (wide / 2 - .05), Y, mz + e * nx * (wide / 2 - .05), t + Math.PI / 2, frame)
    }
    lot.take(ax, az, bx, bz)
  }
}

/** where a street lies so far below a house, the house stands lower and further back, on a level with the roof of its garage */
const STEEP = -3.9
/** how deep the back of a house may lie in the hillside: hardly for one with a single floor */
const buried = (floors: number) => floors > 1 ? 2.6 : 1.2
/** What a house set back on a steep street has in front, from a to b and z back to the house at F: garage and entrance, with a terrace on the roof. Returns what draws it once the ground is laid. */
const plinth = (lot: Lot, a: number, b: number, F: number, y: number, frame: Rgb) => {
  const { kit } = lot
  lot.level(a, F - .02, b, -.02, y - .4); lot.solid.push([a, F, b, 0])
  return () => {
    kit.box(a, y - .3, F, b, y - .02, .06, CONCRETE, BASE, PAVING, SLABS)
    const L = +(b - a - .1).toFixed(1), D = +(-F - .1).toFixed(1), m = (a + b) / 2
    kit.put(`rail:${L}`, m, y - .02, -.02, 0, frame)
    for (const x of [a + .05, b - .05]) if (lot.ground(x + (x < m ? -.3 : .3), F / 2) < y - .5) kit.put(`rail:${D}`, x, y - .02, F / 2, Math.PI / 2, frame)
    const x = m + (lot.chance() - .5) * (b - a) * .4; kit.put('table', x, y - .02, F / 2, lot.chance() * 3); if (lot.chance() < .7) kit.put('parasol', x, y - .02, F / 2, 0, lot.pick(SHUTTERS))
  }
}
/** hedges around the plot, flowers in front of a house from x0 to x1, and trees */
const greenery = (lot: Lot, x0: number, x1: number, per: number) => {
  const { kit } = lot, c = () => lot.chance(), open = (x: number, z: number) => lot.taken.some(t => x > t[0] - .2 && x < t[2] + .2 && z > t[1] && z < t[3] + 1.5), picket = c() < .4, leaves = lot.pick(GREENS)
  if (picket) lot.along('picket', 1.5, 0, .3, rgb(0xefece2), open); else lot.along('hedge', 1, 0, .5, leaves, open)
  for (const e of [1, 2, 3]) lot.along('hedge', 1, e, .4, leaves, open)
  for (let x = x0 + .8; x < x1; x += 1.3) if (!lot.taken.slice(1).some(t => x > t[0] - .5 && x < t[2] + .5) && lot.ground(x, .8) > -2) kit.put(c() < .5 ? `flowers:${c() * 4 | 0}` : `bush:${c() * 3 | 0}`, x, lot.ground(x, .7), .7, 0, leaves, .8 + .3 * c())
  lot.trees(per, 6.5)
}

const house: Pattern = {
  name: 'Single home',
  params: [
    { key: 'pitch', label: 'Roof pitch', min: 15, max: 55, step: 1, value: 38, unit: '°' }, { key: 'over', label: 'Eaves', min: .1, max: 1.2, step: .1, value: .6, unit: ' m' },
    { key: 'hip', label: 'Hipped roofs', min: 0, max: 100, step: 5, value: 20, unit: '%' }, { key: 'bay', label: 'Distance between windows', min: 2, max: 4, step: .1, value: 2.7, unit: ' m' },
    { key: 'shutters', label: 'Homes with shutters', min: 0, max: 100, step: 5, value: 50, unit: '%' }, { key: 'solar', label: 'Homes with solar panels', min: 0, max: 100, step: 5, value: 50, unit: '%' },
    { key: 'green', label: 'Trees in the garden', min: 0, max: 3, step: .1, value: 1.2, unit: ' per 100 m²' },
  ],
  build(lot, set) {
    // a very wide plot holds a row of homes
    if (lot.wide >= 15) return terrace(lot, set)
    const { kit } = lot, c = () => lot.chance(), H = 2.8, f = clamp(lot.site.floors, 1, 4)
    lot.lift()
    const plaster = lot.pick(HOUSE_WALLS), finish = c() < .18 ? BRICK : PLASTER, tint = finish === BRICK ? rgb(0x96655a) : plaster, tiles = lot.pick(ROOFS), frame = lot.pick(FRAMES), door = lot.pick(SHUTTERS)
    const w = Math.min(lot.wide, 12.5), d = Math.min(lot.deep, 10.5), x0 = -w / 2, x1 = w / 2
    const gaps = lot.gaps(x0, x1, d), drive = gaps[1] > gaps[0] ? 1 : -1, room = Math.max(...gaps), space = lot.behind(0, d)
    const win: Opening = { w: 1.2, h: 1.4, up: .85, fit: 'window:1.2:1.4' }, shut = c() * 100 < set('shutters'), bays = Math.max(1, Math.floor((w - .7) / set('bay') + .25))
    const pitch = (w - .7) / bays, at = (k: number) => x0 + .35 + (k + .5) * pitch, entry: Opening = { w: 1.05, h: 2.15, up: 0, fit: 'door:1.05:2.15', tint: door }, gate: Opening = { w: 2.5, h: 2.2, up: 0, fit: 'gate:2.5:2.2', tint: frame }
    // Where the street lies well below the house, the garage goes under it, level with the street. The house is raised a little if that makes the garage fit.
    const flip = lot.natural(x1, 0) < lot.natural(x0, 0) - .3, [g, side] = flip ? [Math.max(at(bays - 1), x1 - 2.2), at(0)] : [Math.min(at(0), x0 + 2.2), at(bays - 1)]
    const sill = (x: number, most: number) => { const s = lot.street(x); return s + clamp(lot.natural(x, 0) - s, -most, most) }, need = -2.5, deep = sill(g, .3), roomy = w > 6.5
    if (roomy && deep < -1.4 && deep > need) kit.oy += deep - need
    const cellar = roomy && sill(g, .3) <= need + .01
    // on a steep street the house stands further back and a floor lower: F and B are its front and back, 0 the front of the garage
    let F = 0
    if (cellar && sill(g, .3) < STEEP) {
      const off = Math.min(3.6, space - 2), z = off < 2 ? 0 : -off, up = Math.max(...[x0, x1].flatMap(x => [lot.natural(x, z), lot.natural(x, z - d)])) - buried(f), by = Math.max(up, sill(g, .3) - need)
      if (by < -.4) { F = z; kit.oy += by }
    }
    const B = F - d, back = space + F, M = (F + B) / 2, deck = F ? plinth(lot, x0, x1, F, 0, frame) : undefined
    lot.take(x0 - .6, B - .6, x1 + .6, .3); lot.solid.push([x0, B, x1, F])
    // the garden goes where the sun is, if there is room
    const sides = [{ s: 2, ok: back > 4, sun: lot.sunny(0, -1) + .3 }, { s: 1, ok: gaps[1] > 4.5 && drive < 0, sun: lot.sunny(1, 0) }, { s: 3, ok: gaps[0] > 4.5 && drive > 0, sun: lot.sunny(-1, 0) }].filter(x => x.ok).sort((a, b) => b.sun - a.sun), garden = sides[0]?.s ?? -1
    // where the hillside hides the ground floor, the garden is upstairs
    const up = garden > 0 && f > 1 && lot.natural(garden === 2 ? 0 : garden === 1 ? x1 + 1.5 : x0 - 1.5, garden === 2 ? B - 1.5 : M) > 1.4 ? 1 : 0
    // the entrance is on the ground floor if stairs can lead up to it, else below as well
    const dx = cellar ? side : at(bays >> 1), low = cellar && -lot.natural(dx, .5) > 1.5, dy = low ? Math.min(-2.45, lot.street(dx) + clamp(lot.natural(dx, .5) - lot.street(dx), -1.6, 1.6)) : 0, isDoor = (k: number) => !low && Math.abs(dx - at(k)) < pitch * .5
    const holes: { x: number; y: number; o: Opening }[] = []
    if (cellar) {
      const y = sill(g, .3); holes.push({ x: g, y, o: gate })
      lot.drive(g - 1.5, g + 1.5, 0, y - .03); if (low) holes.push({ x: dx, y: dy, o: entry })
    }
    const garage = !cellar && room >= 3.5 ? stall(lot, drive > 0 ? x1 + .02 : x0 - 3.22, finish, tint, frame) : undefined
    const half = Math.min(2.3, w / 2 - .3), sit = garden < 0 ? undefined : seat(lot, garden === 2 ? [-half, B - 3, half, B] : garden === 1 ? [x1, M - 2.3, x1 + 3, M + 2.3] : [x0 - 3, M - 2.3, x0, M + 2.3], up * H)
    const way = lot.path(dx, 1.4, dy)
    lot.lay(GRASS, LAWN, -200, -300, 200, 100, .02)
    if (F) { lot.base(x0, x1, F, 0, BASE, holes); lot.base(x0, x1, B, F, BASE) } else lot.base(x0, x1, B, 0, BASE, holes)
    lot.sides(x0, x1, B, F).forEach(([a, b], s) => {
      for (let y = 0; y < f; y++) {
        if (s % 2 && gaps[s === 1 ? 1 : 0] < 1.2) { lot.wall(a, b, y * H, H, set('bay'), finish, tint); continue }
        const n = lot.wall(a, b, y * H, H, s ? 2.9 : set('bay'), finish, tint, (k, n) => {
          if (s === 0 && y === 0 && isDoor(k)) return entry
          if (s === 0 && y === 0 && F && !isDoor(k) && k % 2 === 0) return { w: 1.6, h: 2.2, up: .02, fit: 'french:1.6:2.2', tint: frame }
          if (s === garden && y === up) return k === (n >> 1) || n < 3 ? { w: 2, h: 2.2, up: .02, fit: 'french:2:2.2', tint: frame } : win
          return win
        })
        if (shut && (s % 2 === 0) && set('bay') > 2.5) for (let k = 0; k < n; k++) {
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = (.35 + (k + .5) * (l - .7) / n) / l, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t
          if (!(s === 0 && y === 0 && isDoor(k)) && !(s === garden && y === up) && !(s === 0 && y === 0 && F) && lot.ground(x, z + (s ? -.4 : .4)) < y * H + .7) kit.put('shutters:1.2:1.4', x, y * H + win.up, z, s ? Math.PI : 0, door)
        }
      }
    })
    const slope = Math.tan(set('pitch') * Math.PI / 180), ridge = w >= d - .5 ? 'x' : 'z', hip = c() * 100 < set('hip'), over = set('over')
    const roof = lot.gable(ridge, x0, x1, B, F, f * H, slope, over, TILES, tiles, finish, tint, hip, { w: 1.2, h: 1.2, up: .5, fit: 'window:1.2:1.2' })
    const s = roof.sunny(1) >= roof.sunny(-1) ? 1 : -1, panels = c() * 100 < set('solar'), rows = Math.floor((roof.slant - 1.1) / 1.75), inset = hip ? roof.slant * .55 : .7
    if (panels && rows > 0 && kit.far) roof.patch(s, roof.a0 + inset, roof.a1 - inset, .45 / roof.slant, (.45 + 1.75 * Math.min(2, rows)) / roof.slant)
    if (panels && rows > 0) for (let a = roof.a0 + inset + .5; a < roof.a1 - inset - .4; a += 1.08) for (let r = 0; r < Math.min(2, rows); r++) roof.on('solar', s, a, (.45 + .85 + r * 1.75) / roof.slant)
    if (!hip && slope > .55) {
      const n = Math.max(1, Math.floor(roof.length / 4.2))
      for (let k = 0; k < n; k++) { const a = roof.a0 + roof.length * (k + .5) / n; if (roof.slant > 5 && slope > .7) roof.on('dormer:1.7', -s, a, .2, tiles, true, -.1); else roof.on('skylight', -s, a, .5) }
    }
    roof.on('chimney', -s, roof.a0 + roof.length * .82, hip ? .7 : .86, undefined, true)

    if (way) kit.put('canopy:1.7', dx, dy + 2.35, 0)
    const bin = dx + (cellar && !flip ? -1.2 : 1.2); kit.put('bin', bin, lot.ground(bin, .5), .5, 0, rgb(0x3d5a45))
    if (cellar) { lot.lay(PAVING, SLABS, g - 1.5, 0, g + 1.5, 30, .05); lot.take(g - 1.5, 0, g + 1.5, lot.front(g)); if (c() < .8) lot.car(g, 2.4, Math.PI / 2) }
    garage?.(); deck?.(); sit?.(garden, frame)
    if (garden > 0 && back > 7) { const [lo, hi] = lot.reach(B - back + 2.4), x = c() < .5 ? lo + 2.2 : hi - 2.2, z = B - back + 2.2; if (lot.free(x - 1.4, z - 1.2, x + 1.4, z + 1.2, .4)) { kit.put('shed', x, lot.ground(x, z), z, 0, rgb(0x8a6a4c)); lot.take(x - 1.5, z - 1.3, x + 1.5, z + 1.3) } }
    greenery(lot, x0, x1, set('green'))
    lot.finish()
  },
}

export const FLAT_WALLS = hex(0xefe6d2, 0xe3cfa8, 0xd9b79a, 0xd6d8d2, 0xc3cdd0, 0xe8e4da, 0xcf9f84), SHOPS = hex(0x8c2f2a, 0x1f5a4c, 0x274b78, 0xb5762a, 0x5a3558, 0x33393f)

/** width of a bay on the ground floor of a block, as a rule */
const SHOP_BAY = 3.7
/** Where things go on the plot of a block along the street: a yard for cars or a garage below, a wing behind, the entrance, shops and their doors. Lays the ground and the foundations. */
const arrange = (lot: Lot, d: number, /** height of the ground floor */ S: number, shops: boolean, draw: boolean, raised: boolean, frame: Rgb, /** the ground behind is a garden, and cars park below the house */ garden = false) => {
  const W = lot.wide, x0 = -W / 2, x1 = W / 2
  const gaps = lot.gaps(x0, x1, d), back = lot.behind(0, d), street = (lot.corners[0][1] + lot.corners[1][1]) / 2
  // The yard behind is level, as far as a ramp from the street can reach its height. Where that would take high walls, or cars cannot get there, they park below the building.
  const way = gaps[1] > gaps[0] ? 1 : -1, gap = Math.max(...gaps), lane = way > 0 ? x1 + .1 : x0 - 3.2, m = lane + 1.55, long = d + lot.front(m), yard = lot.street(m) + clamp(lot.natural(0, -d - 6) - lot.street(m), -RAMP * long, RAMP * long)
  const wanted = back > 11 && W > 9, cars = !garden && gap > 3.2 && wanted && [x0, 0, x1].every(x => [-d - 1, -d - 6, -d - 11.4].every(z => !lot.holds(x, z, 0) || Math.abs(lot.natural(x, z) - yard) < 1.7))
  // a deep plot gets a wing: along the side that shades the yard least, but never in the way of the cars, and only as far back as the ground does not bury it
  const right = cars ? way < 0 : lot.sunny(1, 0) < lot.sunny(-1, 0), wx: [number, number] = right ? [x1 - 10, x1] : [x0, x0 + 10]
  let wz = -lot.deep
  while (wz < -d - 4 && [wx[0], wx[1]].some(x => [wz, (wz - d) / 2, -d - 1].some(z => lot.natural(x, z) > .7))) wz += 1
  const wing = -d - wz > 6 && W > (cars ? 20 : 16), inner = wing ? right ? wx[0] : wx[1] : undefined
  lot.take(x0, -d, x1, .2); if (wing) lot.take(wx[0], wz, wx[1], -d)
  const lean = lot.natural(x1, 0) - lot.natural(x0, 0), entrance = Math.abs(lean) > .5 ? lean < 0 : draw
  const n = Math.max(2, Math.floor((W - .7) / SHOP_BAY + .25)), door = entrance ? 0 : n - 1, bays = (W - .7) / n
  lot.solid.push([x0, -d, x1, 0]); if (wing) lot.solid.push([wx[0], wz, wx[1], -d])
  const [front] = lot.sides(x0, x1, -d, 0), glass = Math.min(3, Math.floor((bays - .5) * 5) / 5), tall = Math.round((S - 1) * 10) / 10, mid = Math.abs(lean) > .5 ? (entrance ? Math.min(1, n - 1) : Math.max(0, n - 2)) : n >> 1, shopDoor = (k: number) => shops && k !== door && (k === mid || n < 4 && k === (door ? 0 : n - 1) && Math.abs(lean) <= .5)
  const y0 = inner !== undefined && !right ? inner : -200, y1 = inner !== undefined && right ? inner : 200
  if (cars) { lot.level(y0, -d - 11.5, y1, -d + 1, yard); lot.drive(lane, lane + 3.1, -d, yard) }
  // the pavement is filled up to the doors
  if (raised) lot.pads.unshift({ x0: -200, x1: 200, z0: -.5, z1: 100, h: (x, z) => lot.street(x) + (-.04 - lot.street(x)) * clamp(1 - z / lot.front(x), 0, 1) })
  const at = (k: number) => x0 + .35 + (k + .5) * bays
  // its gate stands where the street comes closest to the ground floor, or to the cellar
  const fall = (k: number) => lot.street(at(k)) - (lot.street(at(k)) < -1.9 ? -2.7 : 0), gates = wanted && !cars && bays > 3.2 ? Array.from({ length: n }, (_, k) => k).filter(k => k !== door && !shopDoor(k) && Math.abs(fall(k)) < .24 * lot.front(at(k)) && (lot.street(at(k)) > -1.9 || lot.natural(at(k), 0) < 0)).sort((a, b) => Math.abs(fall(a)) - Math.abs(fall(b)) || Math.abs(b - door) - Math.abs(a - door)) : [], under = gates[0] ?? -1, below = under >= 0 && lot.street(at(under)) < -1.9, gate: Opening = { w: 2.8, h: 2.3, up: 0, fit: 'gate:2.8:2.3', tint: frame }
  // what lies between the way in and the next section is no lawn between two walls, but room for one or two cars
  const rest = (e: number) => { if (under < 0 || shops || lot.joint(e) === undefined) return 0; const w = e > 0 ? x1 - at(under) - 1.6 : at(under) - 1.6 - x0; return w > .1 && w < 7 && !(e > 0 ? door > under : door < under) ? w : 0 }
  const strips = [-1, 1].map(rest), way0 = under < 0 ? 0 : at(under) - 1.6 - strips[0], way1 = under < 0 ? 0 : at(under) + 1.6 + strips[1]
  if (under >= 0) lot.drive(way0, way1, 0, below ? -2.73 : -.03)
  for (let k = 0; k < n; k++) if (k === door || shopDoor(k)) lot.path(at(k), k === door ? 1.8 : 2.2, 0)
  lot.lay(GRASS, LAWN, -200, -300, 200, -3, .02); if (shops) lot.lay(PAVING, SLABS, -200, -3, 200, 100, .03); else lot.lay(GRASS, LAWN, -200, -3, 200, 100, .02)
  if (under >= 0) {
    lot.lay(ASPHALT, TAR, way0, 0, way1, 100, .05); lot.take(way0, 0, way1, street + 1)
    strips.forEach((w, i) => { for (let k = 0; k < Math.min(2, Math.floor(w / 2.4)); k++) {
      const x = i ? at(under) + 1.6 + k * 2.4 : at(under) - 1.6 - k * 2.4, m = x + (i ? 1.2 : -1.2), z = Math.min(street - .3, 5.4)
      for (const e of k ? [x + (i ? 2.4 : -2.4)] : [x, x + (i ? 2.4 : -2.4)]) lot.lay(PLAIN, LINE, e - .05, .3, e + .05, z, .09)
      if (unit(lot.site.seed, i, k, 6) < .7) lot.car(m, z / 2 + .1, Math.PI / 2)
    } })
  }
  lot.base(x0, x1, -d, 0, BASE, below ? [{ x: at(under), y: -2.7, o: gate }] : [])
  return { gaps, back, street, lane, cars, right, wx, wz, wing, entrance, front, n, bays, door, glass, tall, shopDoor, under, below, gate, at, y0, y1, way0, way1 }
}
/** Around a block along the street: trees, tables and bikes in front, parking or a garden behind. */
const outside = (lot: Lot, plan: ReturnType<typeof arrange>, d: number, /** tables on the pavement */ tables: boolean, brand: Rgb, green = 1.1) => {
  const { kit } = lot, W = lot.wide, x0 = -W / 2, x1 = W / 2, { street, back, cars, lane, right, entrance, under, y0, y1, way0, way1 } = plan
  // in front: a wide pavement with trees and tables; behind: parking if cars can get there, else a garden
  const trees = Math.max(1, Math.round(W / 9))
  for (let k = 0; k < trees; k++) { const x = x0 + W * (k + .5) / trees; if (street > 3.5 && (under < 0 || x < way0 - .8 || x > way1 + .8)) { lot.tree(x, street - .9, 6.5); kit.box(x - .6, lot.ground(x, street - .9) - .1, street - 1.5, x + .6, lot.ground(x, street - .9) + .07, street - .3, PLAIN, rgb(0x5c4a38)) } }
  const cafe = (entrance ? 1 : -1) * W * .22
  if (tables) for (let k = 0; k < Math.min(3, W / 7 | 0); k++) { const x = cafe + (k - 1) * 2.4, z = 2.3; if (Math.abs(x) < W / 2 - 1 && lot.free(x - .9, z - .9, x + .9, z + .9, 0)) { kit.put('table', x, lot.ground(x, z) + .03, z, k); kit.put('parasol', x, lot.ground(x, z) + .03, z, 0, brand) } }
  for (let k = 0; k < 4; k++) { const x = -cafe - Math.sign(cafe) * (.6 + k * .6); if (Math.abs(x) < W / 2 && lot.free(x - .2, .4, x + .2, 2.2, 0)) kit.put('bike', x, lot.ground(x, 1.3) + .03, 1.3, .15, lot.pick(CARS)) }
  if (under < 0 || x0 + W * .97 < way0 || x0 + W * .97 > way1) kit.put('lamp', x0 + W * .97, lot.ground(x0 + W * .97, street - .4), street - .4)
  if (cars) {
    lot.lay(ASPHALT, TAR, lane, -d - 6, lane + 3.1, 100, .05); lot.lay(ASPHALT, TAR, y0, -d - 11.5, y1, -d - .5, .05)
    lot.take(lane, -d - 6, lane + 3.1, street); const [lo, hi] = lot.reach(-d - 9); lot.parking(Math.max(lo, y0) + .6, Math.min(hi, y1), -d - 6.4, .7); lot.take(y0, -d - 6.4, y1, -d)
  } else if (back > 5) {
    for (let k = 0; k < Math.min(5, W / 3 | 0); k++) { const x = (right ? x0 : x1 - 7) + .6 + k * .75; if (lot.free(x - .3, -d - .9, x + .3, -d - .05, 0)) kit.put('bin', x, lot.ground(x, -d - .5), -d - .5, 0, [rgb(0x3d5a45), rgb(0x2f4a6b), rgb(0x6b5a2f)][k % 3]) }
    const x = right ? x0 + 3 : x1 - 3, z = -d - Math.min(4.5, back - 1.5)
    if (lot.free(x - 1.2, z - .6, x + 1.2, z + .6)) { kit.put('bench', x, lot.ground(x, z), z); lot.take(x - 1.2, z - .6, x + 1.2, z + .6) }
  }
  const leaves = lot.pick(GREENS); for (const e of [1, 2, 3, 4]) if (!lot.site.joints?.some(j => j.edge === e)) lot.along('hedge', 1, e, .4, leaves, (x, z) => z > -d + 1 || lot.taken.some(t => x > t[0] && x < t[2] && z > t[1] && z < t[3]))
  lot.trees(green, 8)
}

/** The roof of a wing next to the main block, a terrace for those who live or work there: x from a to b, 4.5 m deep. */
const roofTerrace = (lot: Lot, a: number, b: number, z1: number, y: number, frame: Rgb, brand: Rgb) => {
  const { kit } = lot, l = a + .32, r = b - .32, z0 = z1 - 4.5, n = Math.round((r - l) / 2)
  kit.box(l, y, z0, r, y + .08, z1 - .02, WOOD, rgb(0x9a7a55))
  for (let k = 0; k < n; k++) kit.put('rail:2', l + (r - l) * (k + .5) / n, y + .08, z0 + .05, 0, frame, 1)
  // the parapet at the sides is too low to lean on
  for (const x of [l, r]) for (const z of [1.1, 3.3]) kit.put('rail:2', x, y + .08, z0 + z, Math.PI / 2, frame, 1)
  for (const k of [.27, .73]) { const x = l + (r - l) * k; kit.put('table', x, y + .08, z0 + 1.9, k * 9); kit.put('parasol', x, y + .08, z0 + 1.9, 0, brand) }
}
/** A stretch of a wing, z0 the end away from the street: from which storey (below zero on ground that falls) up to which, and where the roof lies. `cover`: the storey that looks onto the roof of the next stretch; those below are hidden by it. */
interface Stretch { z0: number; z1: number; low: number; top: number; foot: number; roof: number; cover: number; /** its roof has a terrace for the stretch before */ deck: boolean; last: boolean }
/** A long wing steps down away from the street, a floor or more with each stretch, and follows the ground where it falls. S: height of the ground floor, H: of all others. */
const stretches = (lot: Lot, { wx, wz, wing }: { wx: [number, number]; wz: number; wing: boolean }, d: number, floors: number, S: number, H: number): Stretch[] => {
  if (!wing) return []
  const long = -d - wz, n = long > 20 ? Math.max(2, Math.round(long / 14)) : 1, at = (k: number) => k > 0 ? S + (k - 1) * H : k * H, first = Math.max(1, floors - 1), list: Stretch[] = []
  for (let k = 0; k < n; k++) {
    const z1 = -d - long * k / n, z0 = -d - long * (k + 1) / n, highest = Math.max(...[z0, (z0 + z1) / 2, z1].flatMap(z => [wx[0] - .6, wx[1] + .6].map(x => lot.ground(x, z)))), low = Math.min(0, -Math.floor((.3 - highest) / H)), prev = list.at(-1)
    const top = prev ? Math.min(prev.top, Math.max(prev.top - Math.max(1, prev.low - low), low + (first > 2 ? 2 : 1))) : first, deck = prev ? top < prev.top : floors > 1
    if (prev && top === prev.top && low === prev.low) { prev.z0 = z0; continue }
    if (prev) { prev.cover = top; prev.last = false }
    list.push({ z0, z1, low, top, foot: at(low), roof: at(top), cover: -99, deck, last: true })
  }
  return list
}
const flats: Pattern = {
  name: 'Apartments with a shop', step: 3,
  params: [
    { key: 'shop', label: 'Height of the shop floor', min: 3, max: 5.5, step: .1, value: 4, unit: ' m' }, { key: 'bay', label: 'Distance between windows', min: 2.4, max: 4.5, step: .1, value: 3.1, unit: ' m' },
    { key: 'depth', label: 'Depth of a wing', min: 9, max: 18, step: .5, value: 13, unit: ' m' }, { key: 'balcony', label: 'Balconies on the sunny side', min: 0, max: 100, step: 5, value: 65, unit: '%' },
    { key: 'brick', label: 'Brick buildings', min: 0, max: 100, step: 5, value: 35, unit: '%' }, { key: 'attic', label: 'Top floor set back from', min: 3, max: 15, step: 1, value: 5, unit: ' floors' },
    { key: 'pitched', label: 'Pitched roofs up to', min: 0, max: 8, step: 1, value: 4, unit: ' floors' },
  ],
  build(lot, set) {
    const { kit } = lot, c = () => lot.chance(), shops = lot.site.shop !== false, H = 3, S = shops ? set('shop') : H, f = Math.max(2, lot.site.floors), W = lot.wide, x0 = -W / 2, x1 = W / 2, d = Math.min(lot.deep, set('depth')), raised = lot.lift()
    const brick = c() * 100 < set('brick'), finish = brick ? BRICK : PLASTER, tint = brick ? lot.pick(hex(0x8f6052, 0xa58064, 0x7d5246)) : lot.pick(FLAT_WALLS), frame = lot.pick(FRAMES), brand = lot.pick(SHOPS), stone = brick ? rgb(0xcac2b2) : darker(tint, .72)
    const pitched = f <= set('pitched'), set0 = !pitched && f >= set('attic'), floors = f - +set0
    const window: Opening = { w: 1.3, h: 1.75, up: .7, fit: 'sash:1.3:1.75', tint: frame }, french: Opening = { w: 1.8, h: 2.3, up: .03, fit: 'french:1.8:2.3', tint: frame }
    const sunny = lot.sunny(0, 1) >= lot.sunny(0, -1) ? 0 : 2, every = c() < .5 ? 2 : 3, phase = c() * 2 | 0, draw = c() < .5
    const plan = arrange(lot, d, S, shops, draw, raised, frame), { gaps, back, street, right, wx, wz, wing, entrance, front, n, bays, door, glass, tall, shopDoor, under, below, gate } = plan
    lot.wall(...front, 0, S, SHOP_BAY, shops ? CONCRETE : finish, shops ? stone : tint, k => k === under && !below ? gate : k === door ? { w: 1.5, h: 2.4, up: 0, fit: 'door:1.5:2.4', tint: frame } : shopDoor(k) ? { w: 1.9, h: tall + .2, up: .02, fit: `shopdoor:1.9:${+(tall + .2).toFixed(1)}` } : !shops ? window : { w: glass, h: tall - .15, up: .37, fit: `shop:${glass}:${+(tall - .15).toFixed(2)}` })
    for (let k = 0; k < n; k++) {
      const x = x0 + .35 + (k + .5) * bays
      if (k === door) { kit.put('canopy:1.9', x, 2.65, 0, 0); continue }
      if (shops && (k !== under || below)) kit.put(`awning:${glass}`, x, tall + .32, .05, 0, brand)
    }
    if (shops) kit.put(`sign:${Math.max(3, Math.min(8, Math.round(W * .4)))}`, (entrance ? 1 : -1) * bays * .5, S - .62, .02, 0, brand)
    kit.box(x0 - .02, S - .04, -.1, x1 + .02, S + .16, .22, PLAIN, STONE)

    /** the storey that looks onto the roof of the wing */
    const roofed = wing ? Math.max(1, floors - 1) : -1
    /** the storeys of a body above the shop; blind: walls right on the neighbour's plot */
    const storeys = (walls: [[number, number], [number, number]][], from: number, to: number, y0: number, blind: boolean[], bright: number, skip = -1, /** the storey at the end that looks onto a lower roof */ cover = -99) => {
      const main = walls[0][0][1] === 0
      walls.forEach(([a, b], s) => {
        for (let y = from; y < to; y++) {
          if (s === skip || s === 2 && y < cover) continue
          if (blind[s]) { lot.wall(a, b, y0 + (y - from) * H, H, set('bay'), finish, tint); continue }
          // nothing sticks out where the hillside is as high as the floor
          const dry = (k: number) => { const t = (k + .5) / Math.max(1, Math.floor((Math.hypot(b[0] - a[0], b[1] - a[1]) - .7) / set('bay') + .25)), [nx, nz] = UP[s]; return Math.max(...[.2, 1.5].map(e => lot.ground(a[0] + (b[0] - a[0]) * t + nx * e, a[1] + (b[1] - a[1]) * t + nz * e))) < y0 + (y - from) * H - .25 }
          // no balconies where the wing begins, but doors onto its roof
          const N = Math.max(1, Math.floor((Math.hypot(b[0] - a[0], b[1] - a[1]) - .7) / set('bay') + .25)), where = (k: number, j: 0 | 1) => a[j] + (b[j] - a[j]) * (k + .5) / N, beside = (k: number, e: number) => main && s === 2 && wing && where(k, 0) > wx[0] - e && where(k, 0) < wx[1] + e
          const clear = (k: number) => main ? !beside(k, y <= roofed ? 1.6 : 0) : where(k, 1) < -d - 2.3, out = (k: number) => y === roofed && beside(k, -1.2) || s === 2 && y === cover && !main
          const open = (k: number) => s === bright && set('balcony') > 0 && ((k + phase) % every === 0 || set('balcony') > 85) && Math.hypot(b[0] - a[0], b[1] - a[1]) > 5 && dry(k) && clear(k), n = lot.wall(a, b, y0 + (y - from) * H, H, set('bay'), finish, tint, k => open(k) || out(k) ? french : window)
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]), wide = Math.min(3, Math.floor((l - .7) / Math.max(1, n) * 5) / 5 - .2)
          for (let k = 0; k < n; k++) if (open(k)) { const t = (.35 + (k + .5) * (l - .7) / n) / l, [nx, nz] = UP[s]; kit.put(wide > 1.7 && unit(lot.site.seed, k, 5, 1) * 100 < set('balcony') + 20 ? `balcony:${wide}:1.4` : 'rail:1.8', a[0] + (b[0] - a[0]) * t + nx * .03, y0 + (y - from) * H + .02, a[1] + (b[1] - a[1]) * t + nz * .03, Math.atan2(nx, nz), frame) }
        }
      })
    }
    // ground floor at the sides and the back
    const near = (g: number) => g < 1.6
    lot.sides(x0, x1, -d, 0).forEach(([a, b], s) => { if (s) lot.wall(a, b, 0, S, 3.4, shops ? CONCRETE : finish, shops ? stone : tint, s === 2 ? k => k % 3 === 1 && Math.abs(lot.ground(0, -d - .5)) < .4 ? { w: 1.05, h: 2.15, up: 0, fit: 'door:1.05:2.15', tint: frame } : { w: 1.2, h: 1.4, up: 1.2, fit: 'window:1.2:1.4' } : undefined) })
    storeys(lot.sides(x0, x1, -d, 0), 1, floors, S, [false, near(gaps[1]), false, near(gaps[0])], sunny === 2 && back < 2 ? 0 : sunny)
    let top = S + (floors - 1) * H
    const garden = c() < .5, roofing = garden ? GRASS : GRAVEL, cover = garden ? rgb(0x7f8f52) : rgb(0xa9a59b), cover0 = cover
    if (wing) {
      for (const { z0, z1, low, top: h, foot, roof, cover, deck, last } of stretches(lot, plan, d, floors, S, H)) {
        const walls = lot.sides(wx[0], wx[1], z0, z1), blind = [true, right && near(gaps[1]), last && near(lot.behind((wx[0] + wx[1]) / 2, -wz)), !right && near(gaps[0])], bright = right ? 3 : 1
        lot.base(wx[0], wx[1], z0, z1, BASE, [], foot)
        storeys(walls, low, Math.min(0, h), foot, blind, bright, 0, cover)
        if (h > 0) walls.forEach(([a, b], s) => { if (s && (s !== 2 || cover <= 0)) lot.wall(a, b, 0, S, 3.4, shops && !low ? CONCRETE : finish, shops && !low ? stone : tint, near(gaps[+right]) && s === (right ? 1 : 3) ? undefined : k => s === 2 && cover === 0 ? french : k % 2 ? { w: 1.2, h: 1.4, up: 1.2, fit: 'window:1.2:1.4' } : undefined) })
        storeys(walls, 1, h, S, blind, bright, 0, cover)
        lot.flatRoof(wx[0], wx[1], z0, z1 + .01, roof, roofing, cover0, finish, tint, .7, deck)
        if (deck) roofTerrace(lot, wx[0], wx[1], z1, roof, frame, brand)
      }
    }
    if (set0) {
      // the top floor steps back behind a terrace on the street and on the sunny side
      // the top flat of a higher section walks out onto the roof of the lower one, 4 m deep
      const a = x0 + (near(gaps[0]) ? -.02 : 1.2), b = x1 - (near(gaps[1]) ? -.02 : 1.2), z1 = -1.8, z0 = -d + (sunny === 2 ? 2 : .8), out = [-1, 1].map(e => lot.joint(e) === 1 ? 4 : 0)
      lot.flatRoof(x0, x1, -d, 0, top, PAVING, SLABS, finish, tint, .5)
      for (const z of [-.14, -d + .14]) for (let x = x0 + 1; x + 1 <= x1; x += 2) kit.put('rail:2', x, top + .5, z, 0, frame, 1)
      lot.sides(a, b, z0, z1).forEach(([p, q], s) => lot.wall(p, q, top, H, 2.8, PLASTER, rgb(0xdcd9d0), s % 2 && lot.joint(s === 1 ? 1 : -1) !== -1 ? undefined : () => ({ w: 1.8, h: 2.3, up: s % 2 ? .35 : .1, fit: 'french:1.8:2.3', tint: frame })))
      kit.box(a - .5, top + H, z0 - .5, b + .5, top + H + .25, z1 + .6, PLAIN, rgb(0x55585c), roofing, cover)
      top += H + .25
      out.forEach((w, i) => {
        if (!w) return
        const l = i ? b - w : a, m = l + w / 2, edge = i ? l : l + w, zs = z1 - z0 - .4, k = Math.max(1, Math.round(zs / 2)), zm = (z0 + z1) / 2
        kit.box(l, top, z0 + .2, l + w, top + .08, z1 - .2, WOOD, rgb(0x9a7a55))
        for (let j = 0; j < k; j++) kit.put('rail:2', edge, top + .08, z0 + .2 + zs * (j + .5) / k, Math.PI / 2, frame, 1)
        for (const z of [z0 + .25, z1 - .25]) for (const e of [-1, 1]) kit.put('rail:2', m + e, top + .08, z, 0, frame, 1)
        kit.put('table', m, top + .08, zm + 1); kit.put('parasol', m, top + .08, zm + 1, 0, brand)
      })
      deck(a + out[0], b - out[1], z0, z1)
    } else if (pitched) {
      const roof = lot.gable('x', x0, x1, -d, 0, top, .78, .45, TILES, lot.pick(ROOFS), finish, tint, false, { w: 1.3, h: 1.6, up: .6, fit: 'sash:1.3:1.6', tint: frame }, [(lot.joint(1) ?? 0) > 0 || lot.joint(1) === 0, (lot.joint(-1) ?? 0) > 0 || lot.joint(-1) === 0]), k = Math.max(1, Math.floor((W - 1) / 4))
      for (const s of [1, -1]) for (let i = 0; i < k; i++) { const a = x0 + W * (i + .5) / k; roof.on('dormer:1.7', s, a, .2, rgb(0x5a5753), true, -.1); if (s > 0 === roof.sunny(1) > roof.sunny(-1)) for (const e of [-1.7, 1.7]) roof.on('solar', s, a + e, .82) }
      for (const a of [x0 + .8, x1 - .8]) roof.on('chimney', -1, a, .9, undefined, true)
    } else { lot.flatRoof(x0, x1, -d, 0, top, roofing, cover, finish, tint); kit.box(x0 - .12, top + .5, -.02, x1 + .12, top + .72, .16, PLAIN, STONE); deck(x0 + .5, x1 - .5, -d + .5, -.5) }

    /** what stands on a flat roof: the lift, vents and panels that face the sun */
    function deck(a: number, b: number, z0: number, z1: number) {
      const w = Math.min(3, (b - a) * .3), m = (a + b) / 2, zm = (z0 + z1) / 2, [sx, , sz] = [0, 0, 0].map((_, k) => k === 0 ? lot.sunny(1, 0) : k === 2 ? lot.sunny(0, 1) : 0), turn = Math.atan2(sx, sz)
      kit.box(m - w / 2, top, zm - 1.5, m + w / 2, top + 2.3, zm + 1.5, METAL, rgb(0xaab0b4), PLAIN, STONE)
      const panels = c() < .5
      if (panels && kit.far) for (const [l, r] of [[a + .8, m - w / 2 - .8], [m + w / 2 + .8, b - .8]]) for (let z = z0 + 1; z < z1 - 1.5; z += 2.2) if (r - l > 1) kit.flat([[l, top + .1, z + 1.3], [r, top + .1, z + 1.3], [r, top + .5, z], [l, top + .5, z]], PLAIN, NAVY)
      if (panels) for (let x = a + 1.2; x < b - 1; x += 1.6) for (let z = z0 + 1.3; z < z1 - 1; z += 2.2) if (Math.abs(x - m) > w / 2 + 1 || Math.abs(z - zm) > 2.6) kit.put('solar', x, top + .35, z, turn, undefined, 1, .35)
      kit.put('vent', a + .7, top, z0 + .5); kit.put('vent', b - .7, top, z0 + .5)
    }

    outside(lot, plan, d, shops, brand)
    lot.finish()
  },
}

/** what the walls of a block for work or guests are like: bands of windows, a stone grid, glass, the brick of old workshops, or rooms side by side */
export interface Skin { style: 'bands' | 'grid' | 'glass' | 'loft' | 'rooms'; kind: number; tint: Rgb; frame: Rgb; /** colour of walls of glass */ pane?: Rgb; /** side (0 to 3) with balconies */ sunny?: number }
/** width of openings along a wall of this length, one every `pitch` metres with `gap` between them, in steps of 20 cm */
const span = (l: number, pitch: number, gap: number, most: number) => +clamp(Math.floor(((l - .7) / Math.max(1, Math.floor((l - .7) / pitch + .25)) - gap) * 5) / 5, .8, most).toFixed(1)
/** storeys `from` to `to` of a body, the first at height y */
export const facade = (lot: Lot, [x0, x1, z0, z1]: [number, number, number, number], from: number, to: number, y: number, H: number, blind: boolean[], skin: Skin, skip = -1, /** a wing behind: from where to where, and the storey that looks onto its roof */ wing?: [number, number, number], /** the storey at the end that looks onto a lower roof */ cover = -99) => {
  const { kit } = lot, { style, kind, tint, frame } = skin, top = y + (to - from) * H
  if (to <= from) return
  lot.sides(x0, x1, z0, z1).forEach(([a, b], s) => {
    if (s === skip) return
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), [nx, nz] = UP[s], pitch = { bands: 3.6, grid: 2.7, glass: 3, loft: 3.4, rooms: 3.2 }[style]
    const w = span(l, pitch, { bands: .2, grid: .9, glass: 0, loft: .9, rooms: 1.2 }[style], { bands: 3.4, grid: 2, glass: 3, loft: 2.6, rooms: 1.6 }[style]), h = +{ bands: 1.7, grid: H - 1, glass: 0, loft: 2.2, rooms: 1.8 }[style].toFixed(1), up = { bands: .9, grid: .5, glass: 0, loft: .75, rooms: .7 }[style]
    const pane: Opening = { w, h, up, fit: style === 'loft' || style === 'rooms' ? `sash:${w}:${h}` : `ribbon:${w}:${h}`, tint: frame }, door: Opening = { w, h: 2.3, up: .03, fit: `french:${w}:2.3`, tint: frame }, out = style === 'rooms' && s === skin.sunny && w >= 1.2
    for (let k = from; k < to; k++) {
      const Y = y + (k - from) * H
      if (s === 2 && k < cover) continue
      if (blind[s]) { lot.wall(a, b, Y, H, 3, style === 'glass' ? CONCRETE : kind, style === 'glass' ? darker(tint, .8) : tint); continue }
      const free = (t: number) => Math.max(...[.2, 1.4].map(e => lot.ground(a[0] + (b[0] - a[0]) * t + nx * e, a[1] + (b[1] - a[1]) * t + nz * e))) < Y - .25
      const N = Math.max(1, Math.floor((l - .7) / pitch + .25)), beside = (i: number, e: number) => { const x = a[0] + (b[0] - a[0]) * (i + .5) / N; return !!wing && s === 2 && x > wing[0] - e && x < wing[1] + e }
      if (style === 'glass') { lot.wall(a, b, Y, H, 3, GLASS, skin.pane ?? PANES[0], s === 2 && (k === cover || wing && k === wing[2]) ? i => k === cover || beside(i, -1.2) ? { w: 1.8, h: 2.3, up: .13, fit: 'french:1.8:2.3', tint: frame } : undefined : undefined); continue }
      const open = (i: number) => out && free((.35 + (i + .5) * (l - .7) / N) / l) && !(wing && beside(i, k <= wing[2] ? 1.6 : 0)) && !(skip === 0 && a[1] + (b[1] - a[1]) * (i + .5) / N > z1 - 2.3), n = lot.wall(a, b, Y, H, pitch, kind, tint, i => open(i) || wing && k === wing[2] && beside(i, -1.2) || s === 2 && k === cover ? door : pane)
      for (let i = 0; i < n; i++) if (open(i)) { const t = (.35 + (i + .5) * (l - .7) / n) / l; kit.put(`balcony:${+(w + .8).toFixed(1)}:1.2`, a[0] + (b[0] - a[0]) * t + nx * .03, Y + .02, a[1] + (b[1] - a[1]) * t + nz * .03, Math.atan2(nx, nz), frame) }
    }
    // pillars between the windows, up to the roof
    if (style === 'grid' && !blind[s] && !kit.far) { const n = Math.max(1, Math.floor((l - .7) / pitch + .25)); for (let i = 1; i < n; i++) { const t = (.35 + i * (l - .7) / n) / l, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, p = nx ? .1 : .2, q = nx ? .2 : .1; kit.box(x + nx * .1 - (nx ? .1 : p), y, z + nz * .1 - (nz ? .1 : q), x + nx * .1 + (nx ? .1 : p), top, z + nz * .1 + (nz ? .1 : q), PLAIN, STONE) } }
  })
  // the edge of each floor
  if (style === 'glass') for (let k = from; k < to; k++) { const Y = y + (k - from) * H; kit.box(x0 - .06, Y - .28, z0 - .06, x1 + .06, Y + .12, z1 + .06, METAL, tint) }
  if (style === 'grid' && !kit.far) for (let k = from + 1; k < to; k++) { const Y = y + (k - from) * H; kit.box(x0 - .05, Y - .2, z0 - .05, x1 + .05, Y, z1 + .05, PLAIN, STONE) }
}
/** What stands on a large flat roof: the lift and the air conditioning behind a screen, panels that face the sun, and vents of laboratories. */
export const plant = (lot: Lot, a: number, b: number, z0: number, z1: number, top: number, panels: boolean, lab = false) => {
  const { kit } = lot, w = b - a, d = z1 - z0, m = (a + b) / 2, zm = (z0 + z1) / 2, W = Math.min(w * .45, lab ? 14 : 9), D = Math.min(d * .45, 6), turn = Math.atan2(lot.sunny(1, 0), lot.sunny(0, 1))
  if (w < 5 || d < 5) return
  if (w < 16 && w * d < 200) { kit.put('cooler', m, top, zm); for (const e of [-1, 1]) kit.put('vent', m + e * w * .3, top, z0 + 1.2) } else {
    kit.box(m - W / 2, top, zm - D / 2, m + W / 2, top + 2.2, zm + D / 2, METAL, rgb(0xaab0b4), GRAVEL, rgb(0x8f8f8a))
    for (let k = 0; k < W / 3 - .8; k++) kit.put('cooler', m - W / 2 + 1.6 + k * 3, top + 2.2, zm)
  }
  if (lab) for (let k = 0; k < Math.min(6, w / 4 | 0); k++) kit.put('vent', a + 1.2 + k * (w - 2.4) / Math.max(1, Math.min(6, w / 4 | 0) - 1), top, z0 + 1, 0, undefined, 2.4)
  if (!panels) return
  const l = [a + .8, m - W / 2 - .8, m + W / 2 + .8, b - .8], from = z0 + (lab ? 2.6 : 1)
  if (kit.far) { for (const [p, q] of [[l[0], l[1]], [l[2], l[3]]]) for (let z = from; z < z1 - 1.5; z += 2.2) if (q - p > 1) kit.flat([[p, top + .1, z + 1.3], [q, top + .1, z + 1.3], [q, top + .5, z], [p, top + .5, z]], PLAIN, NAVY); return }
  for (let x = a + 1.2; x < b - 1; x += 1.6) for (let z = from + .3; z < z1 - 1; z += 2.2) if (Math.abs(x - m) > W / 2 + 1 || Math.abs(z - zm) > D / 2 + 1.1) kit.put('solar', x, top + .35, z, turn, undefined, 1, .35)
}

export const CLADDING = hex(0xc9ced1, 0xb7c0c4, 0xd7d6cf, 0x8f9aa1, 0xc6cdc4), ACCENTS = hex(0x1f5f8b, 0xc0452e, 0x2f7d5b, 0xd08a1e, 0x4a4f57), STONES = hex(0xd8d2c4, 0xc9bfa9, 0xbcb9b2, 0xe2ddd2), OLD_BRICK = hex(0x8f6254, 0x7d5246, 0xa07a62)
export const PANES = hex(0x4d6470, 0x4a6b66, 0x5a6a80, 0x6b6f6a), DARK_FRAME = rgb(0x33373b)

/** Ground floor of a block for work or guests: shop windows or a lobby at the street, plain windows elsewhere. */
const street0 = (lot: Lot, plan: ReturnType<typeof arrange>, d: number, S: number, shops: boolean, kind: number, tint: Rgb, frame: Rgb, brand: Rgb) => {
  const { kit } = lot, W = lot.wide, x0 = -W / 2, x1 = W / 2, { front, door, under, below, gate, shopDoor, glass, tall, n, bays, gaps } = plan, H = +(tall - .1).toFixed(1)
  lot.wall(...front, 0, S, SHOP_BAY, kind, tint, k => k === under && !below ? gate : k === door || shopDoor(k) ? { w: 2, h: H, up: .02, fit: `shopdoor:2:${H}` } : glass < 1 ? undefined : { w: glass, h: +(H - .4).toFixed(1), up: .4, fit: `${shops ? 'shop' : 'ribbon'}:${glass}:${+(H - .4).toFixed(1)}`, tint: frame })
  kit.put('canopy:1.9', plan.at(door), H + .15, 0)
  if (shops) for (let k = 0; k < n; k++) if (k !== door && (k !== under || below)) kit.put(`sign:${Math.max(2, Math.floor(bays) - 1)}`, plan.at(k), S - .62, .02, 0, k % 2 ? brand : darker(brand, .7))
  kit.box(x0 - .04, S - .05, -.1, x1 + .04, S + .12, .14, PLAIN, STONE)
  const side = (a: [number, number], b: [number, number], blind: boolean) => { const w = span(Math.hypot(b[0] - a[0], b[1] - a[1]), 3.4, .6, 2.4); lot.wall(a, b, 0, S, 3.4, kind, tint, blind ? undefined : () => ({ w, h: 1.6, up: 1.1, fit: `ribbon:${w}:1.6` })) }
  lot.sides(x0, x1, -d, 0).forEach(([a, b], s) => { if (s) side(a, b, [false, gaps[1] < 1.6, false, gaps[0] < 1.6][s]) })
}
/** The wing of a block for work or guests. `lower`: walls of its ground floor; `each` puts more on the roof of a stretch, from z0 to z1. */
const annex = (lot: Lot, plan: ReturnType<typeof arrange>, d: number, floors: number, S: number, H: number, lower: [number, Rgb], skin: Skin, roof: [number, Rgb], brand: Rgb, each?: (z0: number, z1: number, y: number) => void) => {
  const { wx, wz, right, gaps } = plan
  for (const { z0, z1, low, top, foot, roof: y, cover, deck, last } of stretches(lot, plan, d, floors, S, H)) {
    const box: [number, number, number, number] = [wx[0], wx[1], z0, z1], blind = [true, right && gaps[1] < 1.6, last && lot.behind((wx[0] + wx[1]) / 2, -wz) < 1.6, !right && gaps[0] < 1.6]
    lot.base(...box, BASE, [], foot)
    facade(lot, box, low, Math.min(0, top), foot, H, blind, skin, 0, undefined, cover)
    if (top > 0) lot.sides(...box).forEach(([a, b], s) => {
      if (!s || s === 2 && cover > 0) return
      const w = span(Math.hypot(b[0] - a[0], b[1] - a[1]), 3.4, .6, 2.4)
      lot.wall(a, b, 0, S, 3.4, ...(low && skin.style !== 'glass' ? [skin.kind, skin.tint] as const : lower), blind[s] ? undefined : () => s === 2 && cover === 0 ? { w, h: 2.3, up: .03, fit: `french:${w}:2.3`, tint: skin.frame } : { w, h: 1.6, up: 1.1, fit: `ribbon:${w}:1.6` })
    })
    facade(lot, box, 1, top, S, H, blind, skin, 0, undefined, cover)
    lot.flatRoof(wx[0], wx[1], z0, z1 + .01, y, ...roof, skin.kind, skin.tint, .7, deck)
    if (deck) roofTerrace(lot, wx[0], wx[1], z1, y, skin.frame, brand)
    each?.(z0 + .4, z1 - (deck ? 5 : .4), y)
  }
}

const office: Pattern = {
  name: 'Offices and research', step: 3.5,
  params: [
    { key: 'depth', label: 'Depth of a wing', min: 10, max: 22, step: .5, value: 15, unit: ' m' }, { key: 'ground', label: 'Height of the ground floor', min: 3.5, max: 6, step: .1, value: 4.4, unit: ' m' },
    { key: 'glass', label: 'Glass buildings', min: 0, max: 100, step: 5, value: 30, unit: '%' }, { key: 'attic', label: 'Top floor set back from', min: 3, max: 15, step: 1, value: 5, unit: ' floors' },
    { key: 'panels', label: 'Solar panels', min: 0, max: 100, step: 5, value: 55, unit: '%' },
  ],
  build(lot, set) {
    const { kit } = lot, c = () => lot.chance(), H = 3.5, S = set('ground'), f = Math.max(2, lot.site.floors), W = lot.wide, x0 = -W / 2, x1 = W / 2, d = Math.min(lot.deep, set('depth')), raised = lot.lift()
    const lab = lot.site.trade === 'lab', works = lot.site.trade === 'works', shops = !!lot.site.shop, draw = c(), glassy = c() * 100 < set('glass') * (lab ? 1.6 : 1), style: Skin['style'] = works ? 'loft' : glassy ? 'glass' : draw < .45 ? 'bands' : draw < .85 ? 'grid' : 'loft'
    const tints = [c(), c()], from = <T>(list: T[], k: number) => list[Math.min(list.length - 1, tints[k] * list.length | 0)], kind = style === 'loft' ? BRICK : style === 'grid' ? CONCRETE : style === 'bands' && tints[1] < .5 ? METAL : PLASTER
    const tint = style === 'glass' ? from(hex(0x8d979d, 0x5b646b, 0xc3c9cc), 0) : style === 'loft' ? from(OLD_BRICK, 0) : style === 'grid' ? from(STONES, 0) : from(kind === METAL ? CLADDING : STONES, 0), brand = lot.pick(shops ? SHOPS : ACCENTS), frame = DARK_FRAME, skin: Skin = { style, kind, tint, frame, pane: from(PANES, 1) }
    const plan = arrange(lot, d, S, shops, c() < .5, raised, frame), { gaps, back, wing, wx, wz, right } = plan, near = (g: number) => g < 1.6
    const low = style === 'loft' ? tint : style === 'glass' ? rgb(0x9a9d9e) : darker(tint, .85)
    street0(lot, plan, d, S, shops, style === 'loft' ? BRICK : CONCRETE, low, frame, brand)
    const set0 = style !== 'loft' && f >= set('attic') && c() < .65, floors = f - +set0, garden = c() < .4, roofing = garden ? GRASS : GRAVEL, cover = garden ? rgb(0x7f8f52) : rgb(0xa9a59b), panels = c() * 100 < set('panels'), edge = style === 'loft' ? STONE : tint
    let top = S + (floors - 1) * H
    facade(lot, [x0, x1, -d, 0], 1, floors, S, H, [false, near(gaps[1]), false, near(gaps[0])], skin, -1, wing ? [wx[0], wx[1], Math.max(1, floors - 1)] : undefined)
    annex(lot, plan, d, floors, S, H, [style === 'loft' ? BRICK : CONCRETE, low], skin, [roofing, cover], brand, (z0, z1, y) => plant(lot, wx[0] + .4, wx[1] - .4, z0, z1, y, false, lab))
    lot.flatRoof(x0, x1, -d, 0, top, set0 ? PAVING : roofing, set0 ? SLABS : cover, style === 'glass' ? METAL : kind, tint, set0 ? 1 : .8)
    if (set0) {
      const a = x0 + (near(gaps[0]) ? -.02 : 1.6), b = x1 - (near(gaps[1]) ? -.02 : 1.6), z0 = -d + 1.6, z1 = -2
      facade(lot, [a, b, z0, z1], 0, 1, top, H, [false, near(gaps[1]) && lot.joint(1) !== -1, false, near(gaps[0]) && lot.joint(-1) !== -1], { style: 'glass', kind: METAL, tint: rgb(0x6f777c), frame })
      kit.box(a - .5, top + H, z0 - .5, b + .5, top + H + .25, z1 + .6, PLAIN, rgb(0x55585c), roofing, cover); top += H + .25
      plant(lot, a, b, z0, z1, top, panels, lab)
    } else { kit.box(x0 - .1, top + .62, -.02, x1 + .1, top + .84, .14, PLAIN, edge); plant(lot, x0 + .5, x1 - .5, -d + .5, -.5, top, panels, lab) }
    // the name of a firm that has the house to itself
    if (!shops && W > 11) kit.put(`sign:${clamp(Math.round(W * .2), 3, 7)}`, (plan.entrance ? -1 : 1) * W * .22, S + (floors - 1) * H + .12, .16, 0, brand)
    outside(lot, plan, d, shops, brand, .8)
    lot.finish()
  },
}

const TURQUOISE = rgb(0x2fb4c8), DECK = rgb(0xb8936a)
/** A deck with a pool in it, from x0 to x1 and z0 to z1, its top at height y; it reaches down to `foot`. */
const poolDeck = (lot: Lot, x0: number, x1: number, z0: number, z1: number, y: number, foot: number, brand: Rgb, edge = 1.3) => {
  const { kit } = lot, w = x1 - x0, d = z1 - z0, along = w >= d
  // people lie on one of the long sides, and walk around the others
  const beds = (along ? d : w) > 6.4 ? 2.6 : edge, a = along ? x0 + edge : x0 + beds, b = x1 - edge, c = along ? z0 + beds : z0 + edge, e = z1 - edge
  for (const [p, q, r, s] of [[x0, z0, x1, c], [x0, e, x1, z1], [x0, c, a, e], [b, c, x1, e]]) kit.box(p, foot, q, r, y, s, CONCRETE, STONE, WOOD, DECK)
  kit.flat([[a, y - .18, e], [b, y - .18, e], [b, y - .18, c], [a, y - .18, c]], WATER, TURQUOISE)
  if (beds > edge) for (let k = 0, n = Math.floor((along ? b - a : e - c) / 1.5); k < n; k++) {
    const t = (k + .5) / n, x = along ? a + (b - a) * t : x0 + 1.1, z = along ? z0 + 1.1 : c + (e - c) * t
    kit.put('lounger', x, y, z, along ? 0 : Math.PI / 2); if (k % 3 === 1) kit.put('parasol', x + (along ? .75 : 0), y, z + (along ? 0 : .75), 0, brand)
  }
}
/** The garden of a hotel: a terrace of the restaurant next to the house, a pool, and a pavilion where there is room for one. Returns whether the pool fits. */
const hotelGarden = (lot: Lot, plan: ReturnType<typeof arrange>, d: number, frame: Rgb, brand: Rgb) => {
  const { kit } = lot, W = lot.wide, { wing, right, wx, wz } = plan, l0 = wing && !right ? wx[1] + .6 : -W / 2, r0 = wing && right ? wx[0] - .6 : W / 2, lies = (x0: number, x1: number, z0: number, z1: number) => { const h = [x0, (x0 + x1) / 2, x1].flatMap(x => [z0, (z0 + z1) / 2, z1].map(z => lot.natural(x, z))); return { low: Math.min(...h), high: Math.max(...h) } }
  // one pool is enough for a house in several sections
  if (lot.joint(-1) !== undefined) return true
  // the largest that fits, straight behind the house or further to the back
  let best: { x0: number; x1: number; z0: number; z1: number; y: number; low: number } | undefined, most = 0
  const deepest = Math.min(...lot.corners.map(c => c[1]))
  for (const long of [16, 14, 12, 10, 8.5, 7]) for (const deep of [8, 7, 6, 5]) if (deep <= long && long * deep > most) for (const off of [5.4, 4, .8]) for (const turned of [false, true]) for (const place of [.5, 0, 1]) {
    const w = turned ? deep : long, h = turned ? long : deep, side = 1.2, [lo, hi] = lot.reach(-d - off - h / 2), a = Math.max(lo + side, wing && !right ? l0 : -1e9), b = Math.min(hi - side, wing && right ? r0 : 1e9), x0 = a + (b - a - w) * place, z1 = -d - off
    if (long * deep <= most || b - a < w || z1 - h < deepest || !lot.free(x0, z1 - h, x0 + w, z1, .6)) continue
    const { low, high } = lies(x0, x0 + w, z1 - h, z1)
    if (high - low > 2.6 || high > 1.6) continue
    most = long * deep; best = { x0, x1: x0 + w, z0: z1 - h, z1, y: high + .3, low: low - .4 }
  }
  if (!best) return false
  const { x0, x1, z0, z1, y, low } = best
  poolDeck(lot, x0, x1, z0, z1, y, low, brand); lot.take(x0 - .3, z0 - .3, x1 + .3, z1 + .3); lot.solid.push([x0, z0, x1, z1])
  // the pavilion of the restaurant: glass under a flat roof, with tables in front of it
  for (const [w, h] of [[9, 6], [7, 5], [5.5, 4.5]]) for (const [a, c] of [[x1 + 1.2, z1 - h], [x0 - 1.2 - w, z1 - h], [x0, z0 - 1.4 - h], [x1 - w, z0 - 1.4 - h]]) {
    if (!lot.free(a, c, a + w, c + h, .8)) continue
    const { low: l, high: t } = lies(a, a + w, c, c + h)
    if (t - l > 2 || t > 2) continue
    const Y = t + .3
    kit.box(a, l - .4, c, a + w, Y, c + h, CONCRETE, STONE, WOOD, DECK)
    facade(lot, [a + .5, a + w - .5, c + .4, c + h * .6], 0, 1, Y, 3.1, [false, false, false, false], { style: 'glass', kind: METAL, tint: rgb(0x6f777c), frame })
    kit.box(a - .1, Y + 3.1, c, a + w + .1, Y + 3.35, c + h, PLAIN, frame, GRASS, rgb(0x7f8f52))
    for (const x of [a + .2, a + w - .2]) kit.box(x - .08, Y, c + h - .28, x + .08, Y + 3.1, c + h - .12, WOOD, DECK)
    for (let x = a + 1.4; x < a + w - 1; x += 2.2) kit.put('table', x, Y, c + h * .8, x)
    lot.take(a - .2, c - .2, a + w + .2, c + h + .2); lot.solid.push([a, c, a + w, c + h])
    return true
  }
  return true
}

const hotel: Pattern = {
  name: 'Hotel', step: 3.1,
  params: [
    { key: 'depth', label: 'Depth of a wing', min: 10, max: 18, step: .5, value: 14, unit: ' m' }, { key: 'ground', label: 'Height of the ground floor', min: 3.2, max: 6, step: .1, value: 4.2, unit: ' m' },
    { key: 'pitched', label: 'Pitched roofs up to', min: 0, max: 8, step: 1, value: 3, unit: ' floors' },
  ],
  build(lot, set) {
    const { kit } = lot, c = () => lot.chance(), H = 3.1, f = Math.max(2, lot.site.floors), W = lot.wide, x0 = -W / 2, x1 = W / 2, d = Math.min(lot.deep, set('depth')), raised = lot.lift(), S = set('ground')
    const tint = lot.pick(FLAT_WALLS), frame = lot.pick(FRAMES), brand = lot.pick(SHOPS), sunny = lot.sunny(0, 1) >= lot.sunny(0, -1) ? 0 : 2, skin: Skin = { style: 'rooms', kind: PLASTER, tint, frame, sunny: sunny === 2 && lot.behind(0, d) < 2 ? 0 : sunny }
    const plan = arrange(lot, d, S, true, c() < .5, raised, frame, true), { gaps, wing, wx, right, n, door, under, below, glass } = plan, near = (g: number) => g < 1.6, dx = plan.at(door), top = S + (f - 1) * H, garden = hotelGarden(lot, plan, d, frame, brand)
    street0(lot, plan, d, S, false, CONCRETE, darker(tint, .75), frame, brand)
    for (let k = 0; k < n; k++) if (k !== door && (k !== under || below) && glass >= 1) kit.put(`awning:${glass}`, plan.at(k), S - 1.05, .05, 0, brand)
    facade(lot, [x0, x1, -d, 0], 1, f, S, H, [false, near(gaps[1]), false, near(gaps[0])], skin, -1, wing ? [wx[0], wx[1], Math.max(1, f - 1)] : undefined)
    annex(lot, plan, d, f, S, H, [CONCRETE, darker(tint, .75)], { ...skin, sunny: right ? 3 : 1 }, [GRASS, rgb(0x7f8f52)], brand)
    // a name one can read from down the street, a roof over the way in, and flags beside it
    if (f > 2) { const h = f > 4 ? 1.5 : .9, x = dx < 0 ? x0 + .1 : x1 - .1; for (const s of [1, -1]) kit.put(`hotel:${h}:1`, x, S + .4, 1, s * Math.PI / 2, brand) }
    if (W > 9 && !lot.taken.some(t => t[0] < dx + 2.4 && t[2] > dx - 2.4 && t[1] < 3 && t[3] > .4 && t[2] - t[0] > 3)) { const a = Math.max(x0, dx - 2.6), b = Math.min(x1, dx + 2.6), z = Math.min(3.4, plan.street - .5); if (z > 1.5) { kit.box(a, 3.35, .1, b, 3.65, z, PLAIN, brand); for (const x of [a + .25, b - .25]) kit.box(x - .1, lot.ground(x, z - .3) - .1, z - .4, x + .1, 3.35, z - .2, METAL, frame) } }
    for (const e of [-1.5, 1.5]) if (lot.free(dx + e - .1, .9, dx + e + .1, 1.1, 0)) kit.put('flag', dx + e, lot.ground(dx + e, 1), 1, 0, e < 0 ? brand : rgb(0xf0ece0))
    // where no garden has room for it, the pool lies on the roof
    if (f <= set('pitched') && garden) {
      kit.put(`hotel:${f > 2 ? .9 : .7}`, clamp(-dx * .4, x0 + 3, x1 - 3), S - .1, .25, 0, brand)
      const roof = lot.gable('x', x0, x1, -d, 0, top, .78, .45, TILES, lot.pick(ROOFS), PLASTER, tint, false, { w: 1.3, h: 1.6, up: .6, fit: 'sash:1.3:1.6', tint: frame }, [(lot.joint(1) ?? -1) >= 0, (lot.joint(-1) ?? -1) >= 0]), k = Math.max(1, Math.floor((W - 1) / 4))
      for (const s of [1, -1]) for (let i = 0; i < k; i++) roof.on('dormer:1.7', s, x0 + W * (i + .5) / k, .2, rgb(0x5a5753), true, -.1)
      roof.on('chimney', -1, x1 - .8, .9, undefined, true)
    } else {
      // breakfast on the roof
      lot.flatRoof(x0, x1, -d, 0, top, PAVING, SLABS, PLASTER, tint, 1)
      kit.box(x0 - .12, top + .8, -.02, x1 + .12, top + 1.02, .16, PLAIN, STONE)
      const m = (plan.entrance ? -1 : 1) * W * .28, bar = Math.min(W * .4, 9), swim = (plan.entrance ? 1 : -1) * W * .22, half = Math.min(W * .24, 6)
      kit.put(`hotel:${clamp(W * .09, 1.2, 2.4).toFixed(1)}`, 0, top + 1.1, -.25, 0, brand)
      const pool = !garden && d > 9 && half > 2.6
      if (pool) poolDeck(lot, swim - half, swim + half, -d + 1.4, -2.4, top + .9, top - .1, brand, .9)
      facade(lot, [m - bar / 2, m + bar / 2, -d + 1.2, -d * .45], 0, 1, top, H, [false, false, false, false], { style: 'glass', kind: METAL, tint: rgb(0x6f777c), frame })
      kit.box(m - bar / 2 - .4, top + H, -d + .8, m + bar / 2 + .4, top + H + .25, -d * .45 + 1.2, PLAIN, rgb(0x55585c), GRAVEL, rgb(0xa9a59b))
      for (let x = x0 + 2; x < x1 - 1.5; x += 3) for (const z of [-2.2, -d + 2.6]) if ((z > -d * .45 + 2 || Math.abs(x - m) > bar / 2 + 1.6) && !(pool && Math.abs(x - swim) < half + 1.4)) { kit.put('table', x, top, z, x); kit.put('parasol', x, top, z, 0, brand) }
    }
    outside(lot, plan, d, true, brand)
    lot.finish()
  },
}

const store: Pattern = {
  name: 'Shop or supermarket',
  params: [
    { key: 'height', label: 'Height of a floor', min: 3.5, max: 7, step: .25, value: 4.5, unit: ' m' }, { key: 'pitched', label: 'Small shops with a pitched roof', min: 0, max: 100, step: 5, value: 50, unit: '%' },
    { key: 'panels', label: 'Solar panels', min: 0, max: 100, step: 5, value: 60, unit: '%' },
  ],
  build(lot, set) {
    const { kit } = lot, c = () => lot.chance(), W = lot.wide, x0 = -W / 2, x1 = W / 2, d = lot.deep, large = W * d > 420, f = Math.max(1, lot.site.floors), S = set('height') + (large ? .8 : -.5), H = 3.6, raised = lot.lift()
    const pitched = !large && d < 15 && c() * 100 < set('pitched'), clad = large || c() < .3, kind = clad ? METAL : c() < .4 ? BRICK : PLASTER, tint = kind === METAL ? lot.pick(CLADDING) : kind === BRICK ? lot.pick(OLD_BRICK) : lot.pick(FLAT_WALLS), brand = lot.pick(large ? ACCENTS : SHOPS), top = S + (f - 1) * H
    // the floor is level, however deep the building reaches into a slope
    lot.level(x0 + .01, -d + .01, x1 - .01, -.01, -.04)
    const plan = arrange(lot, d, S, true, c() < .5, raised, DARK_FRAME), { gaps, back, front, door, under, below, gate, shopDoor, glass, tall, n, cars } = plan, near = (g: number) => g < 1.6, h = Math.min(3.4, tall)
    lot.wall(...front, 0, S, SHOP_BAY, kind, tint, k => k === under && !below ? gate : k === door || shopDoor(k) ? { w: 2.2, h: +(h + .1).toFixed(1), up: .02, fit: `shopdoor:2.2:${+(h + .1).toFixed(1)}` } : glass < 1 ? undefined : { w: glass, h: +(h - .3).toFixed(1), up: .4, fit: `shop:${glass}:${+(h - .3).toFixed(1)}` })
    // customers park at the side where there is room and the ground is even enough
    const side = gaps[1] > gaps[0] ? 1 : 0, room = gaps[side], [p0, p1] = side ? [x1 + .3, x1 + room - .8] : [x0 - room + .8, x0 - .3], pm = side ? p0 + 3 : p1 - 3, py = lot.street(pm)
    if (large && !cars && room > 10.5 && [p0, p1].every(x => [-1, -d / 2, -d + 1].every(z => Math.abs(lot.natural(x, z) - py) < 1.8))) {
      const w = Math.min(6, p1 - p0 - 5.2), lane: [number, number] = side ? [p0, p0 + w] : [p1 - w, p1]
      lot.level(p0, -d, p1, 0, py); lot.drive(lane[0], lane[1], 0, py)
      lot.lay(ASPHALT, TAR, p0, -d, p1, 0, .05); lot.lay(ASPHALT, TAR, lane[0], 0, lane[1], 100, .05); lot.take(lane[0], -d, lane[1], plan.street)
      for (let z = -1; z - 2.5 > -d; z -= 2.5) {
        const [lo, hi] = lot.reach(z - 1.2), a = side ? Math.min(hi - .8, p1) - 5 : Math.max(lo + .8, p0)
        if (!lot.free(a, z - 2.5, a + 5, z, .3)) continue
        for (const e of [z, z - 2.5]) lot.lay(PLAIN, LINE, a, e - .05, a + 5, e + .05, .09)
        lot.take(a, z - 2.45, a + 5, z - .05); if (c() < .65) lot.car(a + 2.5, z - 1.25, c() < .5 ? 0 : Math.PI)
      }
      lot.take(p0, -d, p1, 0)
    }
    // goods come in at the back
    const dock = cars && back > 8 ? 2 : -1
    lot.sides(x0, x1, -d, 0).forEach(([a, b], s) => { if (!s) return; const blind = [false, near(gaps[1]), false, near(gaps[0])][s]
      lot.wall(a, b, 0, S, large ? 5.5 : 3.4, kind, tint, blind ? undefined : (k, m) => s === dock && k === (m >> 1) ? { w: 3, h: 3.6, up: .001, fit: 'dock' } : large ? { w: 3.6, h: .8, up: S - 1.5, fit: 'ribbon:3.6:0.8' } : k % 2 ? undefined : { w: 1.2, h: 1.4, up: 1.2, fit: 'window:1.2:1.4' }) })
    facade(lot, [x0, x1, -d, 0], 1, f, S, H, [false, near(gaps[1]), false, near(gaps[0])], { style: large ? 'bands' : kind === BRICK ? 'loft' : 'rooms', kind, tint, frame: DARK_FRAME })
    if (large) {
      // a roof over the pavement and a tall front with the name
      const e = plan.at(door), m = clamp(e, x0 + 4.2, x1 - 4.2)
      kit.box(x0, h + .45, -.02, x1, h + .75, 1.9, METAL, brand, METAL, darker(brand, .7))
      kit.box(m - 4, h + .75, -.3, m + 4, top + 1.9, .3, METAL, brand); kit.put('sign:7', m, top + .5, .3, 0, darker(brand, .5), 1.05)
      for (const k of [0, 1]) { const x = e + (e < 0 ? 2 : -2) + k * (e < 0 ? .8 : -.8); if (plan.shopDoor(door + (e < 0 ? 1 : -1))) break; if (lot.free(x - .3, .3, x + .3, 2.4, 0)) kit.put('trolleys', x, lot.ground(x, 1.4) + .03, 2, 0, brand) }
    } else for (let k = 0; k < n; k++) if (k !== door && (k !== under || below) && glass >= 1) { const w = Math.min(3, glass); kit.put(`awning:${w}`, plan.at(k), h + .4, .05, 0, brand) }
    if (!large) kit.put(`sign:${clamp(Math.round(W * .45), 2, 7)}`, 0, Math.max(S - .6, h + .45), .03, 0, brand)
    if (pitched) {
      const roof = lot.gable('x', x0, x1, -d, 0, top, .7, .4, TILES, lot.pick(ROOFS), kind, tint)
      for (const s of [1, -1]) if (roof.sunny(s) >= roof.sunny(-s)) for (let x = x0 + 1.5; x < x1 - 1; x += 1.7) roof.on('solar', s, x, .5)
    } else {
      lot.flatRoof(x0, x1, -d, 0, top, GRAVEL, rgb(0xa9a59b), kind, tint, .8)
      plant(lot, x0 + .5, x1 - .5, -d + .5, -.5, top, c() * 100 < set('panels'))
    }
    outside(lot, plan, d, !large, brand, .6)
    lot.finish()
  },
}

/** width of the way for lorries beside a hall, and what the fence and the green in front of it take */
const LANE = 4.5, VERGE = 2.2
/** Where a hall stands on its plot: moved aside, or made narrower, if lorries could not get past it to the yard behind. `through`: whether they can. */
const hallFor = (lot: Lot, d: number, back: number) => {
  let x0 = -lot.wide / 2, x1 = lot.wide / 2, gaps = lot.gaps(x0, x1, d)
  const right = gaps[1] > gaps[0], short = LANE + VERGE - Math.max(...gaps)
  if (short > 0 && back > 6) {
    const move = Math.min(short, Math.max(0, Math.min(...gaps) - APART)), cut = short - move
    if (cut < lot.wide * .3 && lot.wide - cut > 9) { if (right) { x0 -= move; x1 -= short } else { x0 += short; x1 += move } gaps = lot.gaps(x0, x1, d) }
  }
  return { W: x1 - x0, x0, x1, gaps, through: Math.max(...gaps) > LANE + VERGE - .05 }
}

const factory: Pattern = {
  name: 'Factory',
  params: [
    { key: 'hall', label: 'Height of the hall', min: 5, max: 14, step: .5, value: 7.5, unit: ' m' }, { key: 'tooth', label: 'Distance between roof lights', min: 5, max: 14, step: .5, value: 8, unit: ' m' },
    { key: 'light', label: 'Height of roof lights', min: 1, max: 4, step: .25, value: 2.5, unit: ' m' }, { key: 'office', label: 'Office share of the front', min: 15, max: 100, step: 5, value: 40, unit: '%' },
    { key: 'stacks', label: 'Chimneys', min: 0, max: 3, step: 1, value: 1 }, { key: 'cars', label: 'Parking bays taken', min: 0, max: 100, step: 5, value: 65, unit: '%' },
    { key: 'green', label: 'Trees', min: 0, max: 2, step: .1, value: .5, unit: ' per 100 m²' },
  ],
  build(lot, set) {
    const { kit } = lot, c = () => lot.chance(), d = lot.deep, back = lot.behind(0, d), { W, x0, x1, gaps, through } = hallFor(lot, d, back), H = set('hall') + Math.max(0, lot.site.floors - 1) * 3
    const old = c() < .35, wall = old ? BRICK : METAL, tint = old ? rgb(0x8f6254) : lot.pick(CLADDING), accent = lot.pick(ACCENTS), street = (lot.corners[0][1] + lot.corners[1][1]) / 2
    lot.take(x0 - .3, -d - .3, x1 + .3, .5)
    // lorries need level ground: the whole plot is cut and filled to the height of the street where they turn in
    const left = gaps[0] < gaps[1], open = left ? [x1 + .5, x1 + Math.max(4, gaps[1] - 2.4)] : [x0 - Math.max(4, gaps[0] - 2.4), x0 - .5], g0 = left ? open[0] : Math.max(open[0], open[1] - 8), g1 = left ? Math.min(open[1], open[0] + 8) : open[1], u0 = left ? x1 - 5.8 : g0, u1 = left ? g1 : x0 + 5.8
    kit.oy = lot.street((u0 + u1) / 2) + kit.oy + .02
    lot.level(-300, -400, 300, 100, -.04); lot.drive(u0, u1, .5, -.04)
    // where lorries cannot get past, the offices leave room for a gate at the street
    const most = through ? W : Math.max(3.8, W - 5.6), ow = clamp(W * set('office') / 100, Math.min(7, most), most), o0 = left ? x0 : x1 - ow, o1 = o0 + ow, entry = left ? 1 : -1, ex = entry > 0 ? o1 - 1.8 : o0 + 1.8, visitors = Math.abs(lot.street(ex)) < 1.7 && lot.path(ex, 2.6, 0, .5)
    lot.lay(GRASS, LAWN, -300, -400, 300, 100, .02); if (through) lot.lay(ASPHALT, TAR, x0 - Math.max(0, gaps[0] - 2.2), -d - Math.max(0, back - 2.5), x1 + Math.max(0, gaps[1] - 2.2), .5, .05)
    lot.base(x0, x1, -d, 0, BASE)

    // offices at the street, where visitors come in; lorries dock where there is most room to turn
    const od = Math.min(9, d * .4), F = 3.3, storeys = Math.max(2, Math.ceil(H / F))
    const dock = back > Math.max(...gaps) ? 2 : gaps[1] > gaps[0] ? 1 : 3, room = !through ? 0 : dock === 2 ? back : Math.max(...gaps)
    // nothing stands in the way to the docks behind
    if (through) lot.take(left ? x1 : x0 - LANE, -d, left ? x1 + LANE : x0, 0)
    lot.sides(x0, x1, -d, 0).forEach(([a, b], s) => {
      const from: [number, number] = s === 0 && left ? [o1, 0] : a, to: [number, number] = s === 0 && !left ? [o0, 0] : b
      if (s === 0 && ow >= W - .5) return
      const gate = { w: 4, h: 4.2, up: 0, fit: 'gate:4:4.2', tint: accent }, load = { w: 3, h: 3.6, up: .001, fit: 'dock' }, strip = 4.6
      lot.wall(from, to, 0, strip, 5.5, wall, tint, (k, n) => s === dock && room > 6 ? k % 4 === 3 || n < 2 ? gate : load : s === 0 ? k === (left ? n - 1 : 0) ? gate : undefined : undefined, .6)
      lot.wall(from, to, strip, H - strip, 5.5, wall, tint, () => H - strip > 1.6 ? { w: 4, h: 1.1, up: .5, fit: 'ribbon:4:1.1' } : undefined, .6)
    })
    // docks need no hole in the wall behind them
    kit.box(x0 - .06, H - .55, -d - .06, x1 + .06, H + .1, .06, PLAIN, accent)
    kit.box(o0, -.02, -od, o1, .01, .5, PLAIN, STONE)
    lot.base(o0, o1, -od, .5, BASE)
    const top = storeys * F
    for (let y = 0; y < storeys; y++) {
      const [f, r, , l] = lot.sides(o0, o1, -od, .5), pane: Opening = { w: 2.2, h: 1.8, up: .85, fit: 'ribbon:2.2:1.8' }, face = old ? BRICK : PLASTER, col = old ? rgb(0x99705f) : rgb(0xe9e8e3)
      lot.wall(...f, y * F, F, 2.8, face, col, (k, n) => y === 0 && k === (entry > 0 ? n - 1 : 0) ? { w: 2.2, h: 2.5, up: 0, fit: 'shopdoor:2.2:2.5' } : pane)
      for (const [side, own] of [[r, !left], [l, left]] as const) lot.wall(side[0], side[1], y * F, F, 2.8, face, col, own || (y + 1) * F > H + .5 ? () => pane : undefined)
    }
    lot.wall([o1, -od], [o0, -od], H, Math.max(.1, top - H), 2.8, PLASTER, rgb(0xe9e8e3))
    lot.flatRoof(o0, o1, -od, .5, top, GRAVEL, rgb(0xa9a59b), PLAIN, accent, .5)
    kit.put('canopy:3', ex, 2.75, .5)
    if (!visitors) lot.lay(PAVING, SLABS, left ? ex - 1.4 : -300, .5, left ? 300 : ex + 1.4, 2.3, .06)
    kit.put(`sign:${clamp(Math.round(ow * .3), 3, 7)}`, (o0 + o1) / 2, top - .3, .56, 0, accent); kit.put('cooler', (o0 + o1) / 2, top, -od / 2)

    // roof lights look away from the sun, so that the hall is bright but never dazzled
    const north = UP.map(([x, z], s) => ({ s, sun: lot.sunny(x, z) })).sort((a, b) => a.sun - b.sun)[0].s, across = north % 2 === 1, sign = north === 0 || north === 1 ? 1 : -1
    const depth = across ? W : d, n = Math.max(1, Math.round(depth / set('tooth'))), t = depth / n, rise = set('light'), sheet = rgb(old ? 0x6f7478 : 0x9aa3a8)
    for (let k = 0; k < n; k++) {
      // a: where the glass stands, b: the foot of the slope behind it, measured along the way the glass faces
      const hi = across ? (sign > 0 ? x1 - k * t : x0 + k * t) : (sign > 0 ? -k * t : -d + k * t), lo = hi - sign * t, q = (u: number, y: number, v: number): V3 => across ? [u, y, v] : [v, y, u], [e0, e1] = across ? [-d, 0] : [x0, x1]
      const order = (p: V3[]) => across === sign > 0 ? p : p.reverse()
      kit.face(order([q(hi, H + .1, e1), q(hi, H + .1, e0), q(hi, H + .1 + rise, e0), q(hi, H + .1 + rise, e1)]), across === sign > 0 ? [[0, 0], [e1 - e0, 0], [e1 - e0, rise], [0, rise]] : [[0, rise], [e1 - e0, rise], [e1 - e0, 0], [0, 0]], GLASS, rgb(0xffffff))
      const slope = order([q(hi, H + .1 + rise, e1), q(hi, H + .1 + rise, e0), q(lo, H + .1, e0), q(lo, H + .1, e1)]); kit.flat(across === sign > 0 ? slope : [slope[0], slope[1], slope[2], slope[3]], SEAM, sheet)
      for (const [e, w] of [[e1, 1], [e0, -1]]) { const tri = [q(hi, H + .1, e), q(hi, H + .1 + rise, e), q(lo, H + .1, e)]; kit.flat((across ? w * sign > 0 : w * sign < 0) ? tri : tri.reverse(), wall, tint) }
    }
    const inOffice = (x: number, z: number) => x > o0 - 1.5 && x < o1 + 1.5 && z > -od - 1.5
    for (let k = 0; k < set('stacks'); k++) { const x = left ? x1 - 2.5 - k * 3.2 : x0 + 2.5 + k * 3.2, z = -d + 3; if (x > x0 + 1.5 && x < x1 - 1.5) kit.put(`stack:${Math.round(H + 9)}`, x, H - 1, z) }
    for (let k = 0; k < Math.min(10, W * d / 160); k++) { const x = x0 + 2 + c() * (W - 4), z = -d + 2 + c() * (d - 4), u = across ? (sign > 0 ? x1 - x : x - x0) : sign > 0 ? -z : z + d; if (!inOffice(x, z)) kit.put('vent', x, H + .1 + rise * (1 - (u % t) / t) - .15, z) }

    // the yard: lorries at the docks, silos, parking along the edges
    if (room > 6) {
      const [a, b] = lot.sides(x0, x1, -d, 0)[dock], [nx, nz] = UP[dock], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor((l - 1.2) / 5.5 + .25))
      for (let k = 0; k < n; k++) if (k % 4 !== 3 && n > 1) {
        const s = (.6 + (k + .5) * (l - 1.2) / n) / l, x = a[0] + (b[0] - a[0]) * s + nx * 6.3, z = a[1] + (b[1] - a[1]) * s + nz * 6.3, r = nx ? 6 : 1.7, q = nx ? 1.7 : 6
        if (room > 12.5 && c() < .5 && lot.free(x - r + .1, z - q + .1, x + r, z + q, .5)) { kit.put('lorry', x, lot.ground(x, z) + .06, z, Math.atan2(-nz, nx), accent); lot.take(x - r, z - q, x + r, z + q) }
      }
      // room to drive in front of the gates
      const m = Math.min(room - 6, 13); if (m > 0) lot.take(nx < 0 ? x0 - m : nx > 0 ? x1 : x0, nz ? -d - m : -d, nx > 0 ? x1 + m : nx < 0 ? x0 : x1, nz ? -d : 0)
      for (let k = 0; k < 3; k++) { const x = (left ? x0 : x1) + (left ? 1 : -1) * (2 + k * 3.4), z = -d - 2.4; if (dock !== 2 && back > 6 && lot.free(x - 1.6, z - 1.6, x + 1.6, z + 1.6)) { kit.put(`silo:${Math.round(H)}`, x, lot.ground(x, z), z); lot.take(x - 1.6, z - 1.6, x + 1.6, z + 1.6) } }
    }
    const full = set('cars') / 100, zs = lot.corners.map(p => p[1])
    if (through) for (let z = -d - back + 7.8; z > Math.min(...zs) + 5 && z < -d - 4; z += 11.5) { const [lo, hi] = lot.reach(z - 2.5); lot.parking(lo + 2.4, hi - 2.2, z, full) }
    for (const s of [0, 1]) if (through && gaps[s] > 8) for (let z = -1; z > -d; z -= 2.5) { // bays across, at the side of the plot
      const [lo, hi] = lot.reach(z - 1.2), a = s ? hi - 7.3 : lo + 2.3
      if (!lot.free(a, z - 2.5, a + 5, z, 1.5)) continue
      for (const e of [z, z - 2.5]) lot.lay(PLAIN, LINE, a, e - .05, a + 5, e + .05, .09)
      lot.take(a, z - 2.45, a + 5, z - .05); if (c() < full) lot.car(a + 2.5, z - 1.25, c() < .5 ? 0 : Math.PI)
    }
    const gate = (x: number) => x > u0 && x < u1 || visitors && Math.abs(x - ex) < 1.6
    lot.lay(ASPHALT, TAR, u0, 0, u1, 100, .05); lot.take(u0, 0, u1, street)
    for (const e of [1, 2, 3]) lot.along('fence', 2.5, e, .35, rgb(0x5d6b62))
    lot.along('hedge', 1, 0, .7, lot.pick(GREENS), gate)
    for (const e of [0, 1]) { const x = e ? x1 : x0; if (!gate(x)) kit.put('lamp', x, lot.ground(x, street - 1.6), street - 1.6, Math.PI) }
    lot.trees(set('green'), 7.5)
    lot.finish(true)
  },
}

export const PATTERNS = { house, flats, office, store, hotel, factory, school, university, hospital, police, fire, court, prison, hall: townHall, park, works, depot, landmark } satisfies Record<string, Pattern> as Record<'house' | 'flats' | 'office' | 'store' | 'hotel' | 'factory' | CivicId, Pattern>
export type PatternId = keyof typeof PATTERNS
export const defaults = (id: PatternId): Record<string, number> => Object.fromEntries(PATTERNS[id].params.map(p => [p.key, p.value]))

/** the least width of a section, and how much the ground has to rise along the building before it gets any */
const SECTION = 13, STEPS_FROM = 3.8
/** A long block along a slope consists of sections, each some floors above the one before, instead of standing on a cellar several floors high. */
const sections = (site: Site, STOREY: number): Site[] => {
  const lot = new Lot(site, 'front'), { wide: W, deep, kit, corners: c } = lot, slant = [-W / 2, W / 2].map(x => (lot.natural(x, 0) + lot.natural(x, -Math.min(deep, 13))) / 2), lean = Math.abs(slant[1] - slant[0])
  const n = lean < STEPS_FROM ? 1 : Math.min(4, Math.floor(W / SECTION), Math.max(2, Math.round(lean / STOREY)))
  if (n < 2) return [site]
  // along the street from the first corner to the second
  const e = c[1][0] > c[0][0] ? 1 : -1, xs = Array.from({ length: n + 1 }, (_, k) => e * W * (k / n - .5)), q = site.poly
  const point = (a: number, b: number, x: number) => { const t = (x - c[a][0]) / (c[b][0] - c[a][0]); return t > .02 && t < .98 ? [q[a * 2] + (q[b * 2] - q[a * 2]) * t, q[a * 2 + 1] + (q[b * 2 + 1] - q[a * 2 + 1]) * t] : [NaN, NaN] }
  const cuts = xs.map((x, k) => k === 0 ? [q[0], q[1], q[6], q[7]] : k === n ? [q[2], q[3], q[4], q[5]] : [...point(0, 1, x), ...point(3, 2, x)])
  if (cuts.flat().some(v => !Number.isFinite(v))) return [site]
  const [ux, , uz] = kit.dir([W / n / 2, 0, 0]), [wx, , wz] = kit.dir([0, 0, -deep / 2])
  const parts = cuts.slice(1).map((b, k): Site => { const a = cuts[k], [x, , y] = kit.out([(xs[k] + xs[k + 1]) / 2, 0, -deep / 2]); return { ...site, poly: [a[0], a[1], b[0], b[1], b[2], b[3], a[2], a[3]], body: { x, y, u: [ux, uz], w: [wx, wz] }, yard: site.yard && slab(site.yard, (X, Z) => e * ((X - kit.ox) * kit.rx + (Z - kit.oz) * kit.rz), k ? e * xs[k] : -1e4, k < n - 1 ? e * xs[k + 1] : 1e4, 3, 1) } })
  // each stands as low as its own ground allows, but whole floors apart from the next
  const wish = parts.map(p => { const l = new Lot(p, 'front'); l.lift(); return l.kit.oy }), up = [0]
  for (let k = 1; k < n; k++) up.push(up[k - 1] + Math.round((wish[k] - wish[k - 1]) / STOREY))
  if (up.every(u => !u)) return [site]
  const low = Math.max(...wish.map((h, k) => h - up[k] * STOREY))
  parts.forEach((p, k) => { p.floor = low + up[k] * STOREY; p.joints = [k ? { edge: 3, side: -e, rise: up[k - 1] - up[k] } : undefined, k < n - 1 ? { edge: 1, side: e, rise: up[k + 1] - up[k] } : undefined].filter(j => !!j) })
  return parts
}
/** builds one plot: a shop stands level with its street, everything else on the highest corner of its ground */
export const raise = (id: PatternId, site: Site, settings: Record<string, number>, far = false) => (site = far && site.rough ? { ...site, yard: site.rough } : site, PATTERNS[id].step ? sections(site, PATTERNS[id].step) : [site]).map(part => {
  const lot = new Lot(part, id === 'house' || id === 'factory' ? 'all' : 'front', far)
  PATTERNS[id].build(lot, key => settings[key] ?? PATTERNS[id].params.find(p => p.key === key)!.value)
  if (site.rim) lot.rim()
  return lot.kit
})
export { FRONT }
