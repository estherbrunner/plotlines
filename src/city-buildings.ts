/** The realistic buildings of the running city: which plots get one, when it is built, and the ground cut away under it. */
import * as THREE from 'three/webgpu'
import { cameraPosition, float, positionWorld, step, texture, uniform, vec2 } from 'three/tsl'
import { Block } from './building-scene.ts'
import { CHUNK } from './land-view.ts'
import type { LandScene } from './land-scene.ts'
import { PATTERNS, defaults, raise, type PatternId, type Site } from './patterns.ts'
import { WORLD } from './terrain.ts'

/** a plot with a realistic building; `poly` in metres from the middle of the land */
export interface Built extends Omit<Site, 'height' | 'sun' | 'paved' | 'grove'> { id: PatternId }
/** which pattern fits a building, if any: `cls` its class in the simulation, `use` what it is used for, `shop` whether the ground floor is for shops */
export const patternOf = (cls: number, use: number, floors: number, shop = false): { id: PatternId; shop?: boolean; trade?: 'lab' | 'works' } | undefined => {
  if (cls >= 0 && cls < 4) return shop ? { id: 'flats', shop } : { id: floors < 3 ? 'house' : 'flats', shop: false }
  if (use === 13) return { id: 'hotel' }
  if (use === 10) return !shop && floors < 3 || cls > 6 ? { id: 'store' } : { id: 'office', shop: true }
  if (use === 12 || use === 11 && cls < 7) return { id: 'office', shop, trade: use === 11 ? 'lab' : undefined }
  return use >= 4 && use < 12 ? !shop && floors < 3 || cls > 6 ? { id: 'factory' } : { id: 'office', shop, trade: 'works' } : undefined
}

/** details appear within this distance in metres and stay up to the next, so that small moves do not switch them on and off; the ground is cut within the last */
const CLOSE = 200, LEAVE = 260, CUT = 5000
/** what lies on the ground is lifted by this share of its distance beyond so many metres, as the ground is coarser there */
export const LIFT = .0016, LEVEL = 150
/** metres per point of the outline of the cuts, and how far they reach on either side of an edge */
const FINE = 2, REACH = 4
const SETTINGS = Object.fromEntries(Object.keys(PATTERNS).map(id => [id, defaults(id as PatternId)])) as Record<PatternId, Record<string, number>>

/** some plots next to each other, drawn together */
interface Cell { at: number; plain: THREE.Group; key: string; plots: Built[]; block?: Block; /** what the block shows */ made: Built[]; /** its successor, still without details */ next?: { block: Block; key: string } }

/** a rectangle of points from column i0 and row j0 on, w points wide */
interface Print { i0: number; j0: number; w: number; v: Uint8Array }
/** what the ground is cut away for; streets also where plots are drawn plainly */
export interface Hole { poly: ArrayLike<number>; seed: number; yard?: { edges: number[][] }; street?: boolean }
/** Cuts the ground away under plots that bring their own, which is finer, with level yards and ramps, and under streets. */
export class Cuts {
  land: LandScene; on = uniform(1); chunks = new Map<number, { data: Uint8Array; tex: THREE.DataTexture; mat: THREE.Material; plots: Set<Hole> }>(); stale = new Set<number>()
  constructor(land: LandScene) { this.land = land }
  size() { return CHUNK * this.land.land!.cell }
  private side() { return Math.ceil(this.size() / FINE) + 3 }
  private near(b: Hole) {
    const s = this.size(), K = Math.round(WORLD / s), at = (v: number) => Math.max(0, Math.min(K - 1, Math.floor((v + WORLD / 2) / s))), out: number[] = [], P = b.yard ? b.yard.edges.flatMap(e => [e[0], e[1]]) : Array.from(b.poly), xs = P.filter((_, i) => !(i % 2)), zs = P.filter((_, i) => i % 2)
    for (let j = at(Math.min(...zs) - REACH); j <= at(Math.max(...zs) + REACH); j++) for (let i = at(Math.min(...xs) - REACH); i <= at(Math.max(...xs) + REACH); i++) out.push(j * K + i)
    return out
  }
  private chunk(k: number) {
    let c = this.chunks.get(k)
    if (c) return c
    const n = this.side(), s = this.size(), K = Math.round(WORLD / s), data = new Uint8Array(n * n * 2), tex = new THREE.DataTexture(data, n, n, THREE.RGFormat, THREE.UnsignedByteType)
    tex.minFilter = tex.magFilter = THREE.LinearFilter
    const mat = new THREE.MeshStandardNodeMaterial({ map: this.land.texture, roughness: .96, side: THREE.DoubleSide }), at = positionWorld.xz.sub(vec2(k % K * s - WORLD / 2, (k / K | 0) * s - WORLD / 2)).div(FINE).add(1.5).div(n)
    // what is lifted far away would show the sky below its edge, so there the ground reaches further in under it
    const far = cameraPosition.distance(positionWorld)
    const cut = texture(tex, at)
    mat.maskNode = cut.r.mul(this.on).max(cut.g).mul(step(far, float(CUT))).lessThan(far.sub(LEVEL).max(0).mul(LIFT * 2 / REACH / 2).min(.45).add(.492))
    for (const m of this.land.ground.children[k].children as THREE.Mesh[]) m.material = mat
    this.chunks.set(k, c = { data, tex, mat, plots: new Set() })
    return c
  }
  change(gone: Hole[], come: Hole[]) {
    for (const b of gone) for (const k of this.near(b)) if (this.chunks.get(k)?.plots.delete(b)) this.stale.add(k)
    for (const b of come) for (const k of this.near(b)) { this.chunk(k).plots.add(b); this.stale.add(k) }
  }
  private prints = new Map<string, Print>()
  /** How far inside a plot each point of a part of the land lies: 128 at its border, more inside. Remembered, as only a few plots change at a time. */
  private print(b: Hole, k: number, X: number, Z: number, n: number): Print {
    const q = Array.from(b.poly), E = b.yard?.edges ?? [0, 1, 2, 3].map(i => [q[i * 2], q[i * 2 + 1], q[(i * 2 + 2) % 8], q[(i * 2 + 3) % 8]]), name = `${k}:${b.seed}:${E.map(e => `${e[0].toFixed(1)},${e[1].toFixed(1)}`).join()}`, old = this.prints.get(name)
    if (old) return old
    const xs = E.map(e => e[0]), zs = E.map(e => e[1]), i0 = Math.max(0, Math.floor((Math.min(...xs) - REACH - X) / FINE)), i1 = Math.min(n - 1, Math.floor((Math.max(...xs) + REACH - X) / FINE)), j0 = Math.max(0, Math.floor((Math.min(...zs) - REACH - Z) / FINE)), j1 = Math.min(n - 1, Math.floor((Math.max(...zs) + REACH - Z) / FINE)), w = Math.max(0, i1 - i0 + 1), h = Math.max(0, j1 - j0 + 1), v = new Uint8Array(w * h)
    // squares of the distances first; then for each row, where the border is crossed
    const near = new Float32Array(w * h).fill(REACH * REACH), at = (c: number, from: number) => (c - from) / FINE
    for (const [a, b, c, d] of E) {
      const l = Math.hypot(c - a, d - b) || 1, ux = (c - a) / l, uz = (d - b) / l
      for (let j = Math.max(j0, Math.ceil(at(Math.min(b, d) - REACH, Z))); j <= Math.min(j1, at(Math.max(b, d) + REACH, Z)); j++) for (let i = Math.max(i0, Math.ceil(at(Math.min(a, c) - REACH, X))); i <= Math.min(i1, at(Math.max(a, c) + REACH, X)); i++) {
        const px = X + i * FINE - a, pz = Z + j * FINE - b, t = Math.max(0, Math.min(l, px * ux + pz * uz)), f = (px - ux * t) ** 2 + (pz - uz * t) ** 2, o = (j - j0) * w + i - i0
        if (f < near[o]) near[o] = f
      }
    }
    for (let j = 0; j < h; j++) {
      const z = Z + (j + j0) * FINE, cross = E.filter(e => e[1] > z !== e[3] > z).map(e => e[0] + (e[2] - e[0]) * (z - e[1]) / (e[3] - e[1])).sort((a, b) => a - b)
      for (let i = 0, c = 0; i < w; i++) { const x = X + (i + i0) * FINE; while (c < cross.length && cross[c] < x) c++; v[j * w + i] = Math.min(255, 128 + (c % 2 ? 1 : -1) * Math.sqrt(near[j * w + i]) * 127 / REACH) }
    }
    if (this.prints.size > 40000) this.prints.clear()
    const made = { i0, j0, w, v }; this.prints.set(name, made); return made
  }
  /** draws the outlines anew where they have changed: how far inside a plot each point lies */
  draw() {
    const n = this.side(), s = this.size(), K = Math.round(WORLD / s)
    for (const k of this.stale) {
      const { data, tex, plots } = this.chunks.get(k)!, X = k % K * s - WORLD / 2 - FINE, Z = (k / K | 0) * s - WORLD / 2 - FINE
      data.fill(0)
      for (const b of plots) {
        const { i0, j0, w, v } = this.print(b, k, X, Z, n)
        for (let c = 0, j = j0; c < v.length; j++) for (let i = i0, o = (j * n + i0) * 2 + +!!b.street; i < i0 + w; i++, o += 2, c++) if (v[c] > data[o]) data[o] = v[c]
      }
      tex.needsUpdate = true
    }
    this.stale.clear()
  }
  clear() { for (const { tex, mat } of this.chunks.values()) { tex.dispose(); mat.dispose() } this.chunks.clear(); this.stale.clear(); this.prints.clear() }
}

export class CityBuildings {
  land: LandScene; group = new THREE.Group(); cells = new Map<number, Cell>(); waiting = new Set<Cell>(); cuts: Cuts
  /** off while a map layer colours the buildings: then plain blocks stand in for them */
  real = true
  sun: [number, number] = [0, 1]
  /** kinds of trees people plant here */
  grove: readonly number[] = [0, 1, 2]
  /** told which entrances for vehicles a cell has, whenever it was built anew */
  ongates?: (cell: number, gates: number[][]) => void
  /** where streets lie */
  paved?: (x: number, z: number) => boolean
  constructor(land: LandScene) { this.land = land; this.cuts = new Cuts(land); land.scene.add(this.group) }

  /** What stands in a cell now. `plain` stands in while a map layer is on, and until the buildings are made. */
  put(at: number, plots: Built[], plain: THREE.Group) {
    let c = this.cells.get(at)
    if (!c) this.cells.set(at, c = { at, plain, key: '', plots: [], made: [] })
    c.plain = plain; c.plots = plots
    // the ground may have been levelled for a street
    const key = plots.map(b => [b.id, b.shop, b.trade, b.seed, b.floors, b.share.toFixed(2), b.civic?.part, b.civic?.of, b.civic?.size, b.civic?.gates?.flat().map(Math.round).join('/'), b.civic?.open?.join(''), b.room && [...Array.from(b.room.q), b.room.yard].map(x => x.toFixed(1)).join('/'), b.yard && b.yard.edges.reduce((s, e, k) => s + e[0] * Math.cos(k) + e[1] * Math.sin(k), 0).toFixed(1), ...[0, 1, 2, 3].flatMap(k => [b.poly[k * 2].toFixed(1), b.poly[k * 2 + 1].toFixed(1), this.land.heightAt(b.poly[k * 2], b.poly[k * 2 + 1]).toFixed(1)])].join()).join('|')
    if (key !== c.key) { c.key = key; this.waiting.add(c); if (!plots.length) this.make(c) }
    this.dress(c)
  }
  private make(c: Cell) {
    const told = c.block
    this.build(c)
    if (c.block !== told) this.ongates?.(c.at, c.block?.gates ?? [])
  }
  private build(c: Cell) {
    const plots = c.plots, old = c.block
    if (c.next && c.next.key !== c.key) { c.next.block.dispose(); c.next = undefined }
    const ready = c.next?.block, block = ready ?? (plots.length ? new Block(far => plots.flatMap(({ id, ...site }) => raise(id, { ...site, sun: this.sun, grove: this.grove, height: (x, z) => this.land.heightAt(x, z), paved: this.paved, rim: true }, SETTINGS[id], far))) : undefined)
    // seen close by, the old one stays until the new one has its details too, which are made for the next picture
    if (block && old?.near.visible) { if (!ready) { c.next = { block, key: c.key }; return } block.show(true) }
    this.waiting.delete(c); c.next = undefined; c.block = block
    if (c.block) this.group.add(c.block.group)
    if (old) { this.group.remove(old.group); old.dispose() }
    this.cuts.change(c.made, plots); c.made = plots
    this.dress(c)
  }
  private dress(c: Cell) { this.land.moved = true; const on = this.real && !!c.block; if (c.block) c.block.group.visible = on; c.plain.visible = !on }
  show(real: boolean) {
    if (real === this.real) return
    this.real = real; this.cuts.on.value = +real
    for (const c of this.cells.values()) this.dress(c)
  }

  /** before each picture: makes a few buildings, the nearest first, and shows details close by */
  frame() {
    if (this.cuts.stale.size) this.cuts.draw()
    if (!this.real) return
    const eye = this.land.camera.position, start = performance.now(), far = (c: Cell) => { const q = c.plots[0].poly; return Math.hypot(q[0] - eye.x, q[1] - eye.z) }
    if (this.waiting.size) {
      const list = [...this.waiting].sort((a, b) => far(a) - far(b))
      for (const c of list) { this.make(c); if (performance.now() - start > 8) break }
    }
    if (this.cuts.stale.size) this.cuts.draw()
    let built = performance.now() - start > 6
    for (const { block: b } of this.cells.values()) if (b) {
      const d = eye.distanceTo(b.middle), out = Math.max(0, d - b.radius), had = b.near.children.length > 0
      if (out < (b.near.visible ? LEAVE : CLOSE) && (had || !built)) { if (b.show(true)) built = this.land.moved = true } else b.show(false)
      if (had && out > CLOSE * 2) b.drop()
      b.group.position.y = Math.max(0, d - LEVEL) * LIFT
    }
  }
  /** how high the buildings around a point reach, for each group of them */
  solids(eye: THREE.Vector3, far: number) {
    const out: ((x: number, z: number) => number)[] = []
    for (const { block: b } of this.cells.values()) if (b?.group.visible && Math.hypot(eye.x - b.middle.x, eye.z - b.middle.z) < b.radius + far) { const s = b.solid((x, z) => this.land.heightAt(x, z)); out.push((x, z) => s.at(x, z)) }
    return out
  }
  clear() {
    for (const c of this.cells.values()) { c.block?.dispose(); c.next?.block.dispose() }
    this.group.clear(); this.cells.clear(); this.waiting.clear(); this.cuts.clear()
  }
}
