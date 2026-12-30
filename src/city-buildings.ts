/** The realistic buildings of the running city: which plots get one, when it is built, and the ground cut away under it. */
import * as THREE from 'three/webgpu'
import { cameraPosition, float, positionWorld, step, texture, uniform, vec2 } from 'three/tsl'
import { Block } from './building-scene.ts'
import { CHUNK } from './land-view.ts'
import type { LandScene } from './land-scene.ts'
import { PATTERNS, defaults, raise, type PatternId, type Site } from './patterns.ts'
import { WORLD } from './terrain.ts'

/** a plot with a realistic building; `poly` in metres from the middle of the land */
export interface Built extends Omit<Site, 'height' | 'sun'> { id: PatternId }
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
interface Cell { plain: THREE.Group; key: string; plots: Built[]; block?: Block; /** what the block shows */ made: Built[]; /** its successor, still without details */ next?: { block: Block; key: string } }

/** Cuts the ground away under plots that bring their own, which is finer, with level yards and ramps. */
class Cuts {
  land: LandScene; on = uniform(1); chunks = new Map<number, { data: Uint8Array; tex: THREE.DataTexture; mat: THREE.Material; plots: Set<Built> }>(); stale = new Set<number>()
  constructor(land: LandScene) { this.land = land }
  size() { return CHUNK * this.land.land!.cell }
  private side() { return Math.ceil(this.size() / FINE) + 3 }
  private near(b: Built) {
    const s = this.size(), K = Math.round(WORLD / s), at = (v: number) => Math.max(0, Math.min(K - 1, Math.floor((v + WORLD / 2) / s))), out: number[] = [], P = Array.from(b.poly), xs = P.filter((_, i) => !(i % 2)), zs = P.filter((_, i) => i % 2)
    for (let j = at(Math.min(...zs) - REACH); j <= at(Math.max(...zs) + REACH); j++) for (let i = at(Math.min(...xs) - REACH); i <= at(Math.max(...xs) + REACH); i++) out.push(j * K + i)
    return out
  }
  private chunk(k: number) {
    let c = this.chunks.get(k)
    if (c) return c
    const n = this.side(), s = this.size(), K = Math.round(WORLD / s), data = new Uint8Array(n * n), tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType)
    tex.minFilter = tex.magFilter = THREE.LinearFilter
    const mat = new THREE.MeshStandardNodeMaterial({ map: this.land.texture, roughness: .96, side: THREE.DoubleSide }), at = positionWorld.xz.sub(vec2(k % K * s - WORLD / 2, (k / K | 0) * s - WORLD / 2)).div(FINE).add(1.5).div(n)
    // what is lifted far away would show the sky below its edge, so there the ground reaches further in under it
    const far = cameraPosition.distance(positionWorld)
    mat.maskNode = texture(tex, at).r.mul(this.on).mul(step(far, float(CUT))).lessThan(far.sub(LEVEL).max(0).mul(LIFT * 2 / REACH / 2).min(.45).add(.492))
    for (const m of this.land.ground.children[k].children as THREE.Mesh[]) m.material = mat
    this.chunks.set(k, c = { data, tex, mat, plots: new Set() })
    return c
  }
  change(gone: Built[], come: Built[]) {
    for (const b of gone) for (const k of this.near(b)) if (this.chunks.get(k)?.plots.delete(b)) this.stale.add(k)
    for (const b of come) for (const k of this.near(b)) { this.chunk(k).plots.add(b); this.stale.add(k) }
  }
  /** draws the outlines anew where they have changed: how far inside a plot each point lies */
  draw() {
    const n = this.side(), s = this.size(), K = Math.round(WORLD / s)
    for (const k of this.stale) {
      const { data, tex, plots } = this.chunks.get(k)!, X = k % K * s - WORLD / 2 - FINE, Z = (k / K | 0) * s - WORLD / 2 - FINE
      data.fill(0)
      for (const { poly: q } of plots) {
        const e: number[] = []
        let area = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; area += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1]; x0 = Math.min(x0, q[i * 2]); x1 = Math.max(x1, q[i * 2]); z0 = Math.min(z0, q[i * 2 + 1]); z1 = Math.max(z1, q[i * 2 + 1]) }
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, dx = q[j * 2] - q[i * 2], dz = q[j * 2 + 1] - q[i * 2 + 1], l = (Math.hypot(dx, dz) || 1) * Math.sign(area); e.push(-dz / l, dx / l, (dz * q[i * 2] - dx * q[i * 2 + 1]) / l) }
        for (let j = Math.max(0, Math.floor((z0 - REACH - Z) / FINE)); j <= Math.min(n - 1, (z1 + REACH - Z) / FINE); j++) for (let i = Math.max(0, Math.floor((x0 - REACH - X) / FINE)); i <= Math.min(n - 1, (x1 + REACH - X) / FINE); i++) {
          const x = X + i * FINE, z = Z + j * FINE, d = Math.min(e[0] * x + e[1] * z + e[2], e[3] * x + e[4] * z + e[5], e[6] * x + e[7] * z + e[8], e[9] * x + e[10] * z + e[11]), v = 128 + d * 127 / REACH
          if (v > data[j * n + i]) data[j * n + i] = Math.min(255, v)
        }
      }
      tex.needsUpdate = true
    }
    this.stale.clear()
  }
  clear() { for (const { tex, mat } of this.chunks.values()) { tex.dispose(); mat.dispose() } this.chunks.clear(); this.stale.clear() }
}

export class CityBuildings {
  land: LandScene; group = new THREE.Group(); cells = new Map<number, Cell>(); waiting = new Set<Cell>(); cuts: Cuts
  /** off while a map layer colours the buildings: then plain blocks stand in for them */
  real = true
  sun: [number, number] = [0, 1]
  constructor(land: LandScene) { this.land = land; this.cuts = new Cuts(land); land.scene.add(this.group) }

  /** What stands in a cell now. `plain` stands in while a map layer is on, and until the buildings are made. */
  put(at: number, plots: Built[], plain: THREE.Group) {
    let c = this.cells.get(at)
    if (!c) this.cells.set(at, c = { plain, key: '', plots: [], made: [] })
    c.plain = plain; c.plots = plots
    // the ground may have been levelled for a street
    const key = plots.map(b => [b.id, b.shop, b.trade, b.seed, b.floors, b.share.toFixed(2), b.civic?.part, b.civic?.of, b.civic?.size, b.civic?.gates?.flat().map(Math.round).join('/'), b.room && [...Array.from(b.room.q), b.room.yard].map(x => x.toFixed(1)).join('/'), ...[0, 1, 2, 3].flatMap(k => [b.poly[k * 2].toFixed(1), b.poly[k * 2 + 1].toFixed(1), this.land.heightAt(b.poly[k * 2], b.poly[k * 2 + 1]).toFixed(1)])].join()).join('|')
    if (key !== c.key) { c.key = key; this.waiting.add(c); if (!plots.length) this.make(c) }
    this.dress(c)
  }
  private make(c: Cell) {
    const plots = c.plots, old = c.block
    if (c.next && c.next.key !== c.key) { c.next.block.dispose(); c.next = undefined }
    const ready = c.next?.block, block = ready ?? (plots.length ? new Block(far => plots.flatMap(({ id, ...site }) => raise(id, { ...site, sun: this.sun, height: (x, z) => this.land.heightAt(x, z), rim: true }, SETTINGS[id], far))) : undefined)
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
