import * as THREE from 'three/webgpu'
import { positionLocal, positionWorld, cameraPosition, vec3 } from 'three/tsl'
import { LandScene } from './land-scene.ts'
import { WORLD } from './terrain.ts'
import { unit } from './rng.ts'
import { PARK, LANDMARK } from './services.ts'
import { TILE } from './map.ts'
import type { FromLand, LandData, ToLand } from './land-worker.ts'
import type { FromWorker, PublicInfo, View } from './worker.ts'
import type { Setup } from './terrain.ts'

export type Mapping = Extract<FromWorker, { type: 'map' }>
/** what the city looks like now; `colour` gives a building's colour in the map layer chosen, `tag` the text on a tile for sale */
export interface Look { map: Mapping; view: View; city?: PublicInfo; colour: (p: number) => string; tag: (t: number) => string; tile: number; plot: number }

const FLOOR = 3.1, DECK = 3.5
/** height in metres of each kind of public building, and of each landmark */
const TALL = [10, 9, 11, 22, 8, 32, 14, 6, 0], PRIDE = [18, 8, 28, 110, 20, 34, 36, 24]
const SIDE_STREET = 8, MAIN_STREET = 14, LANE = 3
const LETTERS = 'PFSHWEGDK★↔B'
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x

/** everything drawn for one land tile */
interface Part { group: THREE.Group; blocks?: THREE.InstancedMesh; plots: number[]; links: number[]; key: string; tint: string; ids: number[] }

/** The running city as plain blocks on the land. */
export class CityScene {
  land: LandScene; worker?: Worker; data?: LandData; look?: Look
  parts: Part[] = []; group = new THREE.Group(); tags = new THREE.Group(); frames = new THREE.Group()
  box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)
  wall = new THREE.MeshStandardNodeMaterial({ roughness: .85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }); lot: THREE.MeshStandardNodeMaterial; road: THREE.MeshStandardNodeMaterial
  colours = new Map<string, THREE.Color>(); glyphs = new Map<string, THREE.SpriteMaterial>()
  /** per tree: its plot, else -1; the crossing nearest to it, else -1 outside the region; the street it stands in the way of, else -1 */
  onPlot = new Int32Array(0); byNode = new Int32Array(0); inWay = new Int32Array(0); state = new Uint8Array(0); original: Float32Array = new Float32Array(0)
  shown = new Uint8Array(0); stale = new Set<number>(); ground?: Uint8Array; painted = 0; shift = 0
  /** what the pointer picked: the middle of the city's map is its corner plus half its size */
  onpick?: (x: number, y: number, plot: number) => void
  onprogress?: (text: string) => void

  constructor(canvas: HTMLCanvasElement) {
    this.land = new LandScene(canvas)
    this.land.sky.intensity = 1
    // the ground is coarser far away; lifting what lies on it with distance keeps it from sinking in
    const flat = (color?: number) => {
      const m = new THREE.MeshStandardNodeMaterial({ roughness: .95, vertexColors: !color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      if (color) m.color.set(color)
      return m
    }
    this.lot = flat(); this.road = flat(0x6d7079)
    for (const m of [this.lot, this.road, this.wall, this.bridge]) m.positionNode = positionLocal.add(vec3(0, cameraPosition.distance(positionWorld).mul(.0016), 0))
    this.land.scene.add(this.group, this.tags, this.frames)
    this.land.before = () => { let n = 0; for (const k of this.stale) { this.land.replant(k); this.stale.delete(k); if (++n > 1) break } }
    let from: [number, number] | undefined
    canvas.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY] })
    canvas.addEventListener('pointerup', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) this.pick(e.clientX, e.clientY); from = undefined })
  }

  /** draws only while it is on show */
  run(on: boolean) { void this.land.ready.then(() => this.land.renderer.setAnimationLoop(on ? () => this.land.frame() : null)) }

  /** makes the land and forgets the last city */
  start(setup: Setup) {
    this.worker?.terminate(); this.data = undefined; this.clear()
    const w = this.worker = new Worker(new URL('./land-worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }: MessageEvent<FromLand>) => {
      if (data.type === 'progress') this.onprogress?.(`${data.text}…`)
      else if (data.type === 'error') this.onprogress?.(data.text)
      else if (data.type === 'land') void this.land.ready.then(() => {
        if (w !== this.worker) return
        this.data = data.land; this.ground = data.land.colour.slice()
        this.land.standing = undefined; this.land.show(data.land, data.month, true); this.land.lines.visible = false
        const y = this.land.heightAt(0, 0)
        this.land.controls.target.set(0, y, 0); this.land.camera.position.set(-500, y + 1100, 1650)
        w.terminate(); this.onprogress?.('')
        if (this.look) { this.found(this.look.map); this.update(this.look) }
      })
    }
    w.postMessage({ type: 'make', setup, month: 6 } satisfies ToLand)
  }

  clear() {
    for (const p of this.parts) this.empty(p)
    this.parts = []; this.look = undefined; this.stale.clear()
    this.group.clear(); this.tags.clear(); for (const f of this.frames.children) (f as THREE.Line).geometry.dispose(); this.frames.clear()
  }
  empty(p: Part) {
    for (const o of p.group.children as THREE.Mesh[]) if (o.geometry !== this.box) o.geometry.dispose(); else (o as THREE.InstancedMesh).dispose()
    p.group.clear(); p.blocks = undefined
  }

  /** things that stay as long as the city does: which plots and streets belong to which tile, and where each tree stands */
  found(m: Mapping) {
    const { data: l } = this, T = m.tiles, S = m.side + 1
    if (!l) return
    this.shift = m.size / 2
    this.parts = Array.from({ length: T * T }, () => { const group = new THREE.Group(); this.group.add(group); return { group, plots: [], links: [], key: '', tint: '', ids: [] } })
    m.ptile.forEach((t, p) => this.parts[t].plots.push(p))
    for (let e = 0; e < m.from.length; e += 2) {
      const a = Math.min(m.from[e], m.to[e])
      this.parts[Math.min(T - 1, (a / S | 0) / TILE | 0) * T + Math.min(T - 1, (a % S) / TILE | 0)].links.push(e)
    }
    this.shown = new Uint8Array(m.from.length)
    const n = l.trees.kind.length, { data } = l.trees, unitOf = m.size / m.side
    this.onPlot = new Int32Array(n).fill(-1); this.byNode = new Int32Array(n).fill(-1); this.inWay = new Int32Array(n).fill(-1); this.state = new Uint8Array(n).fill(1)
    const near: number[][] = Array.from({ length: m.nx.length }, () => []), around: number[][] = Array.from({ length: m.nx.length }, () => [])
    m.pnode.forEach((k, p) => near[k].push(p))
    for (let e = 0; e < m.from.length; e += 2) { around[m.from[e]].push(e); around[m.to[e]].push(e) }
    for (let t = 0; t < n; t++) {
      const x = data[t * 4] + this.shift, y = data[t * 4 + 2] + this.shift
      if (x < 0 || y < 0 || x > m.size || y > m.size) continue
      const i = Math.round(x / unitOf), j = Math.round(y / unitOf)
      let best = -1, d = 1e9
      for (let b = Math.max(0, j - 1); b <= Math.min(S - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(S - 1, i + 1); a++) {
        const k = b * S + a, q = Math.hypot(m.nx[k] - x, m.ny[k] - y)
        if (q < d) { d = q; best = k }
        for (const p of near[k]) if (this.onPlot[t] < 0 && inside(m.poly, p, x, y)) this.onPlot[t] = p
        if (this.inWay[t] < 0) for (const e of around[k]) if (off(m, e, x, y) < (m.major[e] ? 10 : 7)) { this.inWay[t] = e; break }
      }
      this.byNode[t] = best
    }
    this.land.standing = t => this.state[t] as 0 | 1 | 2
  }

  update(look: Look) {
    const fresh = this.look?.map !== look.map
    this.look = look
    if (!this.data) return
    if (fresh || !this.parts.length) { for (const p of this.parts) this.empty(p); this.group.clear(); this.found(look.map) }
    const { map: m, view: v, city } = look
    this.original = m.woods
    const role = new Map<number, { h: number; park: boolean; ready: boolean }>()
    for (const f of city?.facilities ?? []) for (const p of f.plots) role.set(p, { h: f.mark >= 0 ? PRIDE[f.mark] : TALL[f.kind] * (.7 + .3 * Math.min(3, f.size)), park: f.kind === PARK, ready: f.ready })
    const built = new Uint8Array(m.from.length)
    for (let p = 0; p < m.plink.length; p++) if (m.plink[p] >= 0 && (v.use[p] >= 0 || v.busy[p] || role.has(p))) built[m.plink[p] & ~1] = 1
    for (let e = 0; e < built.length; e += 2) if (m.crossing[e] >= 0) this.shown[e] = v.stands[m.crossing[e]]; else this.shown[e] = +(built[e] || v.lanes[e] || v.flow[e] + v.flow[e + 1] > 1)
    for (let t = 0; t < this.parts.length; t++) {
      const part = this.parts[t], open = v.open[t]
      // tiles share their border streets, so a closed one may still have some
      const plots = open ? part.plots.map(p => { const r = role.get(p); return r ? `${r.h | 0}${r.park ? 'k' : ''}${r.ready ? '' : 'b'}` : v.busy[p] ? 'b' : v.use[p] < 0 ? '' : `${v.floors[p]}/${v.foot[p].toFixed(1)}` }) : [], key = plots.join() + '|' + part.links.map(e => this.shown[e] ? this.shown[e] === 2 ? 'w' : 1 + v.lanes[e] : 0).join('')
      if (key !== part.key) { this.empty(part); this.raise(part, look, role); part.key = key; part.tint = '' }
      const tint = part.ids.map(p => look.colour(p)).join()
      if (part.blocks && tint !== part.tint) { part.ids.forEach((p, i) => part.blocks!.setColorAt(i, this.hue(look.colour(p)))); part.blocks.instanceColor!.needsUpdate = true; part.tint = tint }
    }
    this.fell(look, role); this.label(look)
    if (performance.now() - this.painted > 4000) { this.painted = performance.now(); this.wither(look) }
  }

  hue(css: string) { let c = this.colours.get(css); if (!c) this.colours.set(css, c = new THREE.Color(css)); return c }

  raise(part: Part, { map: m, view: v }: Look, role: Map<number, { h: number; park: boolean; ready: boolean }>) {
    const s = this.shift, at = (x: number, y: number) => this.land.heightAt(x - s, y - s)
    const pos: number[] = [], col: number[] = [], idx: number[] = [], walls: { p: number; m: THREE.Matrix4 }[] = []
    if (v.open[part.plots.length ? m.ptile[part.plots[0]] : 0]) for (const p of part.plots) {
      const r = role.get(p), busy = v.busy[p] || r && !r.ready
      if (!r && !busy && v.use[p] < 0) continue
      const c = [0, 1, 2, 3].map(k => [m.poly[p * 8 + k * 2], m.poly[p * 8 + k * 2 + 1]]), lerp = (a: number, b: number) => [0, 1].map(k => (c[0][k] * (1 - a) + c[1][k] * a) * (1 - b) + (c[3][k] * (1 - a) + c[2][k] * a) * b)
      // the lot, laid onto the ground
      const base = pos.length / 3, tone = r?.park ? [.13, .3, .07] : busy ? [.35, .26, .16] : v.use[p] >= 4 || r ? [.33, .33, .32] : [.2, .29, .11]
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const [x, y] = lerp(a / 3, b / 3); pos.push(x - s, at(x, y) + .15, y - s); col.push(...tone) }
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const o = base + b * 4 + a; idx.push(o, o + 4, o + 1, o + 1, o + 4, o + 5) }
      if (r?.park && !busy) continue
      // the building, as a box skewed like its plot
      const foot = r ? .55 : busy ? .4 : clamp(v.foot[p], .15, .75), k = Math.sqrt(foot), [cx, cy] = lerp(.5, .5)
      const u = [0, 1].map(q => (c[1][q] - c[0][q] + c[2][q] - c[3][q]) / 2 * k), w = [0, 1].map(q => (c[3][q] - c[0][q] + c[2][q] - c[1][q]) / 2 * k)
      const hs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(cx + (u[0] * a + w[0] * b) / 2, cy + (u[1] * a + w[1] * b) / 2)), low = Math.min(...hs) - 1
      const top = Math.max(...hs) + (busy ? 1.5 : r ? r.h : v.floors[p] * FLOOR + .6), flip = u[0] * w[1] - u[1] * w[0] < 0 ? -1 : 1
      walls.push({ p, m: new THREE.Matrix4().set(u[0] * flip, 0, w[0], cx - s, 0, top - low, 0, low, u[1] * flip, 0, w[1], cy - s, 0, 0, 0, 1) })
    }
    const mesh = (pos: number[], idx: number[], mat: THREE.Material, col?: number[]) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere()
      part.group.add(new THREE.Mesh(g, mat))
    }
    if (idx.length) mesh(pos, idx, this.lot, col)
    const way: number[] = [], ways: number[] = [], deck: number[] = [], decks: number[] = []
    for (const e of part.links) if (this.shown[e] && m.crossing[e] >= 0 && m.tunnel[m.crossing[e]]) this.portals(m, e, deck, decks)
    // while a bridge is being built it has no roadway yet
    else if (this.shown[e]) this.street(m, e, (m.major[e] ? MAIN_STREET : SIDE_STREET) + LANE * v.lanes[e], ...(this.shown[e] === 2 ? [[], []] : [way, ways]) as [number[], number[]], deck, decks)
    if (ways.length) mesh(way, ways, this.road)
    if (decks.length) mesh(deck, decks, this.bridge)
    part.ids = walls.map(w => w.p)
    if (walls.length) {
      const b = part.blocks = new THREE.InstancedMesh(this.box, this.wall, walls.length)
      walls.forEach((w, i) => b.setMatrixAt(i, w.m)); b.computeBoundingSphere(); part.group.add(b)
    }
    this.grove(part, m, role)
  }
  bridge = new THREE.MeshStandardNodeMaterial({ color: 0xa39c90, roughness: .9, side: THREE.DoubleSide })

  /** height of a street at a crossing: on the ground, or on a deck over water */
  crossing(m: Mapping, k: number) {
    const x = m.nx[k] - this.shift, z = m.ny[k] - this.shift, w = this.surface(x, z)
    return Math.max(this.land.heightAt(x, z), w + DECK)
  }
  /** water surface, or far below where it is dry */
  surface(x: number, z: number) {
    const l = this.data!, c = clamp(Math.round((z + WORLD / 2) / l.cell), 0, l.n - 1) * l.n + clamp(Math.round((x + WORLD / 2) / l.cell), 0, l.n - 1)
    return Number.isNaN(l.level[c]) || l.level[c] <= l.height[c] ? -1e9 : l.level[c]
  }

  /** the two mouths of a tunnel */
  portals(m: Mapping, e: number, deck: number[], decks: number[]) {
    const s = this.shift, a = m.from[e], b = m.to[e], len = Math.hypot(m.nx[b] - m.nx[a], m.ny[b] - m.ny[a]), dx = (m.nx[b] - m.nx[a]) / len, dz = (m.ny[b] - m.ny[a]) / len
    for (const [k, way] of [[a, 1], [b, -1]]) {
      const x = m.nx[k] - s + dx * way * 14, z = m.ny[k] - s + dz * way * 14, y = this.land.heightAt(x, z) - 1, o = deck.length / 3, w = MAIN_STREET / 2 + 2, d = 16 * way
      for (const [p, q, h] of [[-w, 0, 0], [w, 0, 0], [w, 0, 9], [-w, 0, 9], [-w, d, 0], [w, d, 0], [w, d, 9], [-w, d, 9]]) deck.push(x - dz * p + dx * q, y + h, z + dx * p + dz * q)
      for (const f of [[0, 1, 2, 3], [0, 3, 7, 4], [1, 5, 6, 2], [3, 2, 6, 7]]) decks.push(o + f[0], o + f[1], o + f[2], o + f[0], o + f[2], o + f[3])
    }
  }

  street(m: Mapping, e: number, wide: number, pos: number[], idx: number[], deck: number[], decks: number[]) {
    const s = this.shift, x0 = m.nx[m.from[e]] - s, z0 = m.ny[m.from[e]] - s, x1 = m.nx[m.to[e]] - s, z1 = m.ny[m.to[e]] - s, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.ceil(len / 11))
    const y0 = this.crossing(m, m.from[e]), y1 = this.crossing(m, m.to[e]), px = -(z1 - z0) / len * wide / 2, pz = (x1 - x0) / len * wide / 2
    const raised = m.bridge[e] || y0 > this.land.heightAt(x0, z0) + 1 || y1 > this.land.heightAt(x1, z1) + 1
    const first = pos.length / 3
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, line = y0 + (y1 - y0) * t
      for (const q of [-1, 1]) {
        const g = this.land.heightAt(x + px * q, z + pz * q)
        pos.push(x + px * q, (raised ? Math.max(g, line) : g) + .3, z + pz * q)
      }
      if (k) { const o = first + k * 2; idx.push(o - 2, o - 1, o, o, o - 1, o + 1) }
      if (!raised) continue
      // sides of the deck, and a pier every third step
      const o = deck.length / 3, y = Math.max(line, this.land.heightAt(x, z)) + .2
      deck.push(x - px, y, z - pz, x - px, y - 1.8, z - pz, x + px, y, z + pz, x + px, y - 1.8, z + pz)
      if (k) decks.push(o - 4, o, o - 3, o - 3, o, o + 1, o - 2, o - 1, o + 2, o + 2, o - 1, o + 3, o - 3, o + 1, o - 1, o - 1, o + 1, o + 3)
      if (k % 3 === 1 && y - 1.8 > this.land.heightAt(x, z) + 1) {
        const dx = (x1 - x0) / len * 1.2, dz = (z1 - z0) / len * 1.2, f = this.land.heightAt(x, z) - 1, b = deck.length / 3
        for (const [a, c] of [[-.7, -1], [.7, -1], [.7, 1], [-.7, 1]]) deck.push(x + px * a + dx * c, y - 1.5, z + pz * a + dz * c, x + px * a + dx * c, f, z + pz * a + dz * c)
        for (let q = 0; q < 4; q++) { const i = b + q * 2, j = b + (q + 1) % 4 * 2; decks.push(i, j, i + 1, i + 1, j, j + 1) }
      }
    }
  }

  crown = new THREE.IcosahedronGeometry(.5, 1).scale(.8, 1, .8).translate(0, .55, 0); leaf = new THREE.MeshStandardMaterial({ color: 0x46702f, flatShading: true, roughness: .9 })
  /** parks get trees of their own, wherever they are */
  grove(part: Part, m: Mapping, role: Map<number, { park: boolean; ready: boolean }>) {
    const spots: THREE.Matrix4[] = []
    for (const p of part.plots) if (role.get(p)?.park && role.get(p)!.ready) for (let k = 0; k < 9; k++) {
      const a = (k % 3 + .2 + .6 * unit(p, k, 1, 5)) / 3, b = ((k / 3 | 0) + .2 + .6 * unit(p, k, 2, 5)) / 3, q = (c: number) => (m.poly[p * 8 + c] * (1 - a) + m.poly[p * 8 + 2 + c] * a) * (1 - b) + (m.poly[p * 8 + 6 + c] * (1 - a) + m.poly[p * 8 + 4 + c] * a) * b
      const x = q(0) - this.shift, z = q(1) - this.shift, h = 9 + 7 * unit(p, k, 3, 5)
      spots.push(new THREE.Matrix4().makeScale(h, h, h).setPosition(x, this.land.heightAt(x, z) - .5, z))
    }
    if (!spots.length) return
    const g = new THREE.InstancedMesh(this.crown.clone(), this.leaf, spots.length)
    spots.forEach((s, i) => g.setMatrixAt(i, s)); g.computeBoundingSphere(); part.group.add(g)
  }

  /** trees go where something is built and wither where the air is bad */
  fell({ view: v }: Look, role: Map<number, unknown>) {
    const l = this.data!, { start } = l.trees, seed = 41
    for (let k = 0; k + 1 < start.length; k++) for (let t = start[k]; t < start[k + 1]; t++) {
      const node = this.byNode[t]
      if (node < 0) continue
      const p = this.onPlot[t], u = unit(t, seed, 0, 0)
      let now = 1
      if (this.inWay[t] >= 0 && this.shown[this.inWay[t]]) now = 0
      else if (p >= 0 && (v.use[p] >= 0 || v.busy[p] || role.has(p))) now = 0
      else {
        const left = p >= 0 && this.original[p] > 0 ? v.woods[p] / this.original[p] : v.alive[node]
        now = u < left ? 1 : u < left + .12 && left > .02 ? 2 : 0
      }
      if (now !== this.state[t]) { this.state[t] = now; this.stale.add(k) }
    }
    // blocks not planted yet take the new state when the camera gets there
    for (const k of this.stale) if (!this.land.near.has(k)) this.stale.delete(k)
  }

  /** the land seen from afar turns brown where its trees have died */
  wither({ map: m, view: v }: Look) {
    const l = this.data!, tex = this.land.texture, S = m.side + 1, step = m.size / m.side
    if (!tex || !this.ground) return
    const out = tex.image.data as Uint8Array, first = Math.round((WORLD / 2 - this.shift) / l.cell), n = Math.round(m.size / l.cell)
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const c = (first + j) * l.n + first + i
      if (l.water[c] === 1 || l.water[c] === 2) continue
      const x = Math.min(m.side - .001, i * l.cell / step), y = Math.min(m.side - .001, j * l.cell / step), a = x | 0, b = y | 0, s = x - a, t = y - b, k = b * S + a
      const dead = .75 * (1 - (v.alive[k] * (1 - s) + v.alive[k + 1] * s) * (1 - t) - (v.alive[k + S] * (1 - s) + v.alive[k + S + 1] * s) * t)
      for (let q = 0; q < 3; q++) out[c * 4 + q] = this.ground[c * 4 + q] + ([134, 112, 78][q] - this.ground[c * 4 + q]) * dead
    }
    tex.needsUpdate = true
  }

  glyph(text: string, back: string, front: string, big = false) {
    const key = text + back + front
    let g = this.glyphs.get(key)
    if (g) return g
    if (this.glyphs.size > 600) { for (const x of this.glyphs.values()) { x.map?.dispose(); x.dispose() } this.glyphs.clear() }
    const c = document.createElement('canvas'), x = c.getContext('2d')!, font = `${big ? 600 : 800} 34px Overpass, system-ui, sans-serif`, lines = text.split('\n')
    x.font = font
    c.width = big ? Math.ceil(Math.max(...lines.map(t => x.measureText(t).width))) + 36 : 64; c.height = big ? lines.length * 42 + 20 : 64
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = back
    x.beginPath(); if (big) x.roundRect(2, 2, c.width - 4, c.height - 4, 14); else x.arc(32, 32, 28, 0, 7); x.fill()
    x.fillStyle = front; lines.forEach((t, i) => x.fillText(t, c.width / 2, (big ? 31 : 34) + i * 42))
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
    this.glyphs.set(key, g = new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, fog: false, toneMapped: false }))
    return g
  }
  sprite(mat: THREE.SpriteMaterial, x: number, y: number, z: number) {
    const s = new THREE.Sprite(mat), c = (mat.map as THREE.CanvasTexture).image as HTMLCanvasElement
    s.scale.set(c.width / 2300, c.height / 2300, 1); s.position.set(x, y, z); s.renderOrder = 10; this.tags.add(s)
  }
  framed = ''
  label({ map: m, view: v, city, tag, tile, plot }: Look) {
    this.tags.clear()
    const s = this.shift, mid = (p: number) => [(m.poly[p * 8] + m.poly[p * 8 + 4]) / 2 - s, (m.poly[p * 8 + 1] + m.poly[p * 8 + 5]) / 2 - s]
    for (const f of city?.facilities ?? []) {
      const [x, z] = mid(f.plots[0])
      this.sprite(this.glyph(LETTERS[f.kind], !f.ready ? '#4cc38a' : f.state < .75 ? '#e8893a' : '#2b303b', f.ready && f.state >= .75 ? '#ffffff' : '#10251a'), x, this.land.heightAt(x, z) + (f.kind === LANDMARK ? PRIDE[f.mark] : TALL[f.kind]) + 24, z)
    }
    for (const q of city?.proposals ?? []) { const w = q.sites[q.pick], e = w.links[w.links.length >> 1], p = w.plots[0]; if (p !== undefined || e !== undefined) { const [x, z] = p !== undefined ? mid(p) : [(m.nx[m.from[e]] + m.nx[m.to[e]]) / 2 - s, (m.ny[m.from[e]] + m.ny[m.to[e]]) / 2 - s]; this.sprite(this.glyph(LETTERS[q.kind], '#b3124f', '#ffffff'), x, this.land.heightAt(x, z) + 40, z) } }
    if (plot >= 0) { const [x, z] = mid(plot); this.sprite(this.glyph('▼', '#ffd84d', '#16181d'), x, this.land.heightAt(x, z) + Math.max(10, v.floors[plot] * FLOOR) + 22, z) }
    const T = m.tiles, sale = Array.from({ length: T * T }, (_, t) => t).filter(t => v.price[t] < Infinity), S = m.side + 1
    for (const t of sale) {
      const x = (t % T + .5) * m.size / T - s, z = ((t / T | 0) + .5) * m.size / T - s
      this.sprite(this.glyph(tag(t), t === tile ? '#ffd84d' : '#16181dcc', t === tile ? '#16181d' : '#ffffff', true), x, Math.max(0, this.land.heightAt(x, z)) + 30, z)
    }
    const key = sale.join() + '/' + tile
    if (key === this.framed && this.frames.children.length) return
    this.framed = key
    for (const f of this.frames.children) (f as THREE.Line).geometry.dispose()
    this.frames.clear()
    for (const t of sale) {
      const x = t % T * TILE, y = (t / T | 0) * TILE, rim: number[] = [], pts: number[] = []
      for (let k = 0; k < TILE; k++) rim.push(y * S + x + k)
      for (let k = 0; k < TILE; k++) rim.push((y + k) * S + x + TILE)
      for (let k = TILE; k > 0; k--) rim.push((y + TILE) * S + x + k)
      for (let k = TILE; k >= 0; k--) rim.push((y + k) * S + x)
      for (let i = 0; i + 1 < rim.length; i++) for (let k = 0; k < 6; k++) {
        const a = rim[i], b = rim[i + 1], px = m.nx[a] + (m.nx[b] - m.nx[a]) * k / 6 - s, pz = m.ny[a] + (m.ny[b] - m.ny[a]) * k / 6 - s
        pts.push(px, Math.max(this.land.heightAt(px, pz), this.surface(px, pz)) + (t === tile ? 7 : 5), pz)
      }
      pts.push(...pts.slice(0, 3))
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
      this.frames.add(new THREE.Line(g, t === tile ? this.chosen : this.offered))
    }
  }
  offered = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75 }); chosen = new THREE.LineBasicMaterial({ color: 0xffd84d })

  pick(cx: number, cy: number) {
    const g = this.land.pick(cx, cy), blocks = this.parts.flatMap(p => p.blocks ? [p.blocks] : [])
    if (!this.look || !this.data) return
    // the ray still points where the ground was hit
    const hit = this.land.ray.intersectObjects(blocks, false)[0], eye = this.land.camera.position
    if (hit && (!g || hit.distance < g.distanceTo(eye))) { const part = this.parts.find(p => p.blocks === hit.object)!; this.onpick?.(hit.point.x + this.shift, hit.point.z + this.shift, part.ids[hit.instanceId!]) }
    else if (g) this.onpick?.(g.x + this.shift, g.z + this.shift, -1)
  }
}

const inside = (poly: Float32Array, p: number, x: number, y: number) => {
  let sign = 0
  for (let k = 0; k < 4; k++) {
    const a = p * 8 + k * 2, b = p * 8 + (k + 1) % 4 * 2, c = (poly[b] - poly[a]) * (y - poly[a + 1]) - (poly[b + 1] - poly[a + 1]) * (x - poly[a])
    if (c && sign && c > 0 !== sign > 0) return false
    sign ||= c
  }
  return true
}
/** distance from a street's middle line */
const off = (m: Mapping, e: number, x: number, y: number) => {
  const x0 = m.nx[m.from[e]], y0 = m.ny[m.from[e]], dx = m.nx[m.to[e]] - x0, dy = m.ny[m.to[e]] - y0, t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t)
}
