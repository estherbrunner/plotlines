import * as THREE from 'three/webgpu'
import { positionLocal, positionWorld, cameraPosition, vec3 } from 'three/tsl'
import { LandScene } from './land-scene.ts'
import { CHUNK } from './land-view.ts'
import { WORLD } from './terrain.ts'
import { unit } from './rng.ts'
import { PARK, LANDMARK } from './services.ts'
import { footprint, FRONT, GAP } from './footprint.ts'
import { broad, lineOf, HALF, WIDENINGS } from './streets.ts'
import { APART, clearOf, buildable, passing, yard } from './line.ts'
import { rough, turning, size as yardSize, within, yard as yardWithin, type Border, type Yard } from './yard.ts'
import { forget } from './building-scene.ts'
import { CityBuildings, LEVEL, LIFT, patternOf, type Built } from './city-buildings.ts'
import { civicOf } from './civic.ts'
import { CityStreets } from './city-streets.ts'
import { lining, planted } from './trees.ts'
import { line as halt, profile } from './lanes.ts'
import { high } from './pave.ts'
import { slide } from './solid.ts'
import type { FromLand, LandData, ToLand } from './land-worker.ts'
import type { FromWorker, View } from './worker.ts'
import type { PublicInfo, SiteInfo } from './info.ts'
import type { Setup } from './terrain.ts'

export type Mapping = Extract<FromWorker, { type: 'map' }>
/** what the city looks like now; `colour` gives a building's colour in the map layer chosen, `tag` the text on a tile next to the city */
export interface Look { map: Mapping; view: View; city?: PublicInfo; /** in the traffic layer: cars a day on a street, and the colour that says how much they are held up */ roads?: { bus: string; cars: (e: number) => number; jam: (e: number) => string }; colour: (p: number) => string; tag: (t: number) => string; tile: number; plot: number; /** the proposed site to point out */ spot?: SiteInfo; /** a map layer colours the buildings, else they look as they are */ layer: boolean; /** the only kind of public building with a sign, or -1 for all */ kind?: number }

const FLOOR = 3.1, DECK = 3.5
/** height in metres of each kind of public building, and of each landmark */
const TALL = [10, 9, 11, 22, 26, 40, 30, 14, 14, 0, 12, 20, 0, 0, 0, 7, 12, 16, 20], PRIDE = [26, 20, 24, 122, 16, 46, 36, 22]
const LETTERS = 'PF1HWEGD2KVU★↔BOJCT'
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x

/** everything drawn for one land tile */
interface Part { group: THREE.Group; blocks: { mesh: THREE.InstancedMesh; ids: number[] }[]; plots: number[]; links: number[]; key: string; tint: string }
/** realistic buildings are drawn together by cells: so many a side of a tile */
const CELLS = 4
/** what a public building needs to be drawn: height of a plain block, whether it is a park and stands, and its pattern */
interface Role { h: number; park: boolean; ready: boolean; civic?: NonNullable<ReturnType<typeof civicOf>>[number] }
/** m² of a plot */
const quad = (q: ArrayLike<number>, p: number) => Math.abs([0, 1, 2, 3].reduce((a, k) => { const i = p * 8 + k * 2, j = p * 8 + (k + 1) % 4 * 2; return a + q[i] * q[j + 1] - q[j] * q[i + 1] }, 0)) / 2

/** where the ways of a park lead from one of its plots to the next: the middle of what two of their edges share */
const gatesOf = (q: ArrayLike<number>, plots: number[], shift: number) => {
  const out = plots.map(() => [] as [number, number][]), at = (p: number, k: number) => [q[p * 8 + k % 4 * 2], q[p * 8 + k % 4 * 2 + 1]]
  // each pair once, halfway between their edges, so that the trails of both end in the same place
  plots.forEach((p, i) => plots.forEach((o, n) => {
    if (n <= i) return
    for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) {
      const [a, b] = [at(p, k), at(p, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
      const [s, t] = [at(o, j), at(o, j + 1)].map(c => [(c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1], (c[0] - a[0]) * u[1] - (c[1] - a[1]) * u[0]]), from = Math.max(0, Math.min(s[0], t[0])), to = Math.min(l, Math.max(s[0], t[0]))
      if (Math.max(Math.abs(s[1]), Math.abs(t[1])) >= BESIDE || to - from <= 6) continue
      const mid = (from + to) / 2, off = (s[1] + (t[1] - s[1]) * (mid - s[0]) / (t[0] - s[0])) / 2, gate: [number, number] = [a[0] + u[0] * mid + u[1] * off - shift, a[1] + u[1] * mid - u[0] * off - shift]
      out[i].push(gate); out[n].push(gate)
    }
  }))
  return out
}
/** The same where the plots have yards that meet: ways lead through the middle of the border they share, and there are no hedges along it. */
const meet = (m: Mapping, plots: number[], shift: number) => {
  const yards = plots.map(p => yardWithin(m.poly.subarray(p * 8, p * 8 + 8), m.yards.get(p))), out = yards.map(({ edges }) => ({ open: edges.map(() => 0), gates: [] as [number, number][] }))
  yards.forEach(({ edges }, i) => {
    const s = turning(edges.flatMap(e => [e[0], e[1]]))
    yards.forEach(({ pieces }, n) => {
      if (n === i) return
      const shared: number[][] = []
      edges.forEach(([a, b, c, d], k) => {
        const l = Math.hypot(c - a, d - b) || 1
        if (pieces.some(q => within(q, (a + c) / 2 + (d - b) / l * s * .6, (b + d) / 2 - (c - a) / l * s * .6))) { out[i].open[k] = 1; shared.push([a, b, c, d, l]) }
      })
      let half = shared.reduce((t, e) => t + e[4], 0) / 2
      if (n < i || half < 3) return
      for (const [a, b, c, d, l] of shared) { if (half <= l) { const gate: [number, number] = [a + (c - a) * half / l - shift, b + (d - b) * half / l - shift]; out[i].gates.push(gate); out[n].gates.push(gate); break } half -= l }
    })
  })
  return out
}
/** plots of a park no further apart than so many metres are one */
const BESIDE = 4

/** The running city on its land: realistic buildings, or plain blocks where there is no pattern yet and in map layers. */
export class CityScene {
  land: LandScene; worker?: Worker; data?: LandData; look?: Look
  buildings: CityBuildings; streets: CityStreets
  parts: Part[] = []; group = new THREE.Group(); tags = new THREE.Group(); frames = new THREE.Group()
  box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)
  wall = new THREE.MeshStandardNodeMaterial({ roughness: .85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }); lot: THREE.MeshStandardNodeMaterial; road: THREE.MeshStandardNodeMaterial
  colours = new Map<string, THREE.Color>(); glyphs = new Map<string, THREE.SpriteMaterial>()
  /** per tree: its plot, else -1; the crossing nearest to it, else -1 outside the region; the street it stands in the way of, or may once that is widened, else -1, and how far from its middle */
  onPlot = new Int32Array(0); byNode = new Int32Array(0); inWay = new Int32Array(0); wayOff = new Float32Array(0); state = new Uint8Array(0); original: Float32Array = new Float32Array(0)
  shown: Uint8Array = new Uint8Array(0); stale = new Set<number>(); ground?: Uint8Array; painted = 0; shift = 0
  /** what the pointer picked: the middle of the city's map is its corner plus half its size */
  onpick?: (x: number, y: number, plot: number) => void
  onprogress?: (text: string) => void

  constructor(canvas: HTMLCanvasElement) {
    this.land = new LandScene(canvas); this.buildings = new CityBuildings(this.land); this.streets = new CityStreets(this.buildings.cuts); this.buildings.paved = (x, z) => this.streets.covers(x, z); this.buildings.ongates = (cell, gates) => this.streets.open(cell, gates)
    this.land.sky.intensity = 1; this.land.shaded = 900; this.land.controls.minDistance = 35; this.land.low = 6
    // the ground is coarser far away; lifting what lies on it with distance keeps it from sinking in
    const flat = (color?: number) => {
      const m = new THREE.MeshStandardNodeMaterial({ roughness: .95, vertexColors: !color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      if (color) m.color.set(color)
      return m
    }
    this.lot = flat(); this.road = flat(0x5b5d61)
    for (const m of [this.lot, this.road, this.wall, this.bridge]) m.positionNode = positionLocal.add(vec3(0, cameraPosition.distance(positionWorld).sub(LEVEL).max(0).mul(LIFT), 0))
    // shadows are drawn as seen from the sun, which is always far away
    for (const m of [this.wall, this.bridge]) m.castShadowPositionNode = positionLocal
    this.jams.material.positionNode = positionLocal.add(vec3(0, cameraPosition.distance(positionWorld).mul(.0024), 0)); this.jams.frustumCulled = false
    this.land.scene.add(this.group, this.streets.group, this.tags, this.frames, this.jams)
    this.land.before = () => { let n = 0; for (const k of this.stale) { this.land.replant(k); this.stale.delete(k); if (++n > 1) break } this.buildings.frame(); if (this.streets.frame(this.land.camera.position)) this.land.moved = true }
    this.land.avoid = eye => this.keepOut(eye)
    let from: [number, number] | undefined
    canvas.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY] })
    canvas.addEventListener('pointerup', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) this.pick(e.clientX, e.clientY); from = undefined })
  }

  private last = new THREE.Vector3()
  /** The camera stops at walls and slides along them, and over roofs if it comes from above. Returns the distance to the nearest building. */
  keepOut(eye: THREE.Vector3) {
    const { last } = this, tops = this.buildings.solids(eye, 130)
    // plain blocks, where they are drawn instead
    for (const part of this.parts) for (const { mesh } of part.blocks) {
      const ball = mesh.boundingSphere!
      if (!mesh.parent!.visible || eye.distanceTo(ball.center) > ball.radius + 130) continue
      const M = mesh.instanceMatrix.array
      for (let i = 0; i < mesh.count; i++) {
        const o = i * 16, x = M[o + 12], z = M[o + 14], a = Math.hypot(M[o], M[o + 2]) || 1, b = Math.hypot(M[o + 8], M[o + 10]) || 1, top = M[o + 13] + M[o + 5]
        if (Math.hypot(eye.x - x, eye.z - z) > 130 + a + b) continue
        tops.push((X, Z) => Math.abs((X - x) * M[o] + (Z - z) * M[o + 2]) < a * a / 2 && Math.abs((X - x) * M[o + 8] + (Z - z) * M[o + 10]) < b * b / 2 ? top : -1e9)
      }
    }
    let clear = 1e9
    if (tops.length) {
      const top = (x: number, z: number) => { let h = -1e9; for (const t of tops) h = Math.max(h, t(x, z)); return h }
      eye.fromArray(slide(last.toArray(), eye.toArray(), top))
      clear = 40
      for (let i = -40; i <= 40; i += 2) for (let j = -40; j <= 40; j += 2) { const far = Math.hypot(i, j); if (far < clear) clear = Math.min(clear, Math.hypot(far, Math.max(0, eye.y - top(eye.x + i, eye.z + j)))) }
      clear = Math.max(1, clear - 1.5)
    }
    last.copy(eye)
    return clear
  }

  /** draws only while it is on show */
  run(on: boolean) { void this.land.ready.then(() => this.land.renderer.setAnimationLoop(on ? () => this.land.frame() : null)) }

  /** makes the land and forgets the last city */
  start(setup: Setup, from?: { at: number[]; target: number[] }) {
    this.worker?.terminate(); this.data = undefined; this.clear()
    const w = this.worker = new Worker(new URL('./land-worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = ({ data }: MessageEvent<FromLand>) => {
      if (data.type === 'progress') this.onprogress?.(`${data.text}…`)
      else if (data.type === 'error') this.onprogress?.(data.text)
      else if (data.type === 'land') void this.land.ready.then(() => {
        if (w !== this.worker) return
        this.data = data.land; this.ground = data.land.colour.slice()
        this.buildings.clear(); this.streets.clear(); this.buildings.sun = [0, data.land.lat < 0 ? -1 : 1]
        this.buildings.grove = planted(data.land.climate); this.streets.grove = lining(this.buildings.grove)
        this.land.standing = undefined; this.land.show(data.land, data.month, true); this.land.lines.visible = false
        const y = this.land.heightAt(0, 0)
        this.land.controls.target.set(0, y, 0); this.land.camera.position.set(-500, y + 1100, 1650)
        if (from) { this.land.controls.target.fromArray(from.target); this.land.camera.position.fromArray(from.at); this.last.copy(this.land.camera.position) }
        w.terminate(); this.onprogress?.('')
        if (this.look) { this.found(this.look.map); this.update(this.look) }
      })
    }
    w.postMessage({ type: 'make', setup, month: 6 } satisfies ToLand)
  }

  clear() {
    for (const p of this.parts) this.empty(p)
    this.buildings.clear(); this.streets.clear(); this.parts = []; this.look = undefined; this.stale.clear()
    this.group.clear(); for (const o of this.tags.children) this.unsign(o); this.tags.clear(); for (const f of this.frames.children) (f as THREE.Line).geometry.dispose(); this.frames.clear()
  }
  empty(p: Part) {
    p.group.traverse(x => { const o = x as THREE.Mesh; if (o.geometry) forget(o, o.geometry !== this.box) })
    p.group.clear(); p.blocks = []
  }

  /** trees by cells of 40 m, and those that stood on each plot; how often each plot had grown when we last looked */
  loose = new Map<string, number[]>(); planted = new Map<number, number[]>(); grew = new Uint8Array(0)
  /** which tile shows each street and each plot, or -1 */
  wayTile = new Int32Array(0); lotTile = new Int32Array(0)
  /** new streets and plots, and those that have grown: they belong to a tile, and trees stand on them */
  takeIn(m: Mapping) {
    if (!m.grown || !this.data) return
    const { data } = this.data.trees, s = this.shift
    const sort = (list: Int32Array, key: 'plots' | 'links', k: number, tile: number, id = k) => { if (list[k] === tile) return; if (list[k] >= 0) { const l = this.parts[list[k]][key]; l.splice(l.indexOf(id), 1) } if (tile >= 0) this.parts[tile][key].push(id); list[k] = tile }
    for (const k of m.fresh?.streets ?? []) {
      sort(this.wayTile, 'links', k, m.ltile[k * 2], k * 2)
      // where a street was cut in two, the ground is ready for both parts
      const cells = new Set<string>()
      for (let i = m.pathAt[k]; i < m.pathTo[k]; i++) for (const [a, b] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) cells.add(`${(m.path[i * 2] + a) / 40 | 0},${(m.path[i * 2 + 1] + b) / 40 | 0}`)
      for (const c of cells) for (const t of this.loose.get(c) ?? []) this.beside(m, t, k * 2, data[t * 4] + s, data[t * 4 + 2] + s)
    }
    const free: number[] = []
    for (const p of m.fresh?.plots ?? []) {
      for (const t of this.planted.get(p) ?? []) if (this.onPlot[t] === p) { this.onPlot[t] = -1; free.push(t) }
      this.planted.delete(p); sort(this.lotTile, 'plots', p, m.poly[p * 8] || m.poly[p * 8 + 1] ? m.ptile[p] : -1)
    }
    for (const p of m.fresh?.yards ?? []) this.enclose(m, p)
    m.fresh?.streets.clear(); m.fresh?.plots.clear(); m.fresh?.yards.clear()
    for (let p = 0; p < m.plots; p++) {
      if (m.grown[p] === this.grew[p]) continue
      this.grew[p] = m.grown[p]
      if (!m.poly[p * 8] && !m.poly[p * 8 + 1]) continue
      const at = (c: number) => [0, 2, 4, 6].map(k => m.poly[p * 8 + k + c] / 40 | 0), xs = at(0), ys = at(1)
      for (let i = Math.min(...xs); i <= Math.max(...xs); i++) for (let j = Math.min(...ys); j <= Math.max(...ys); j++) for (const t of this.loose.get(`${i},${j}`) ?? []) if (this.onPlot[t] !== p && inside(m.poly, p, data[t * 4] + s, data[t * 4 + 2] + s)) this.stand(t, p)
    }
    // a plot that took the number of another has moved away from its trees: they may stand on one that has not changed
    for (const t of free) if (this.onPlot[t] < 0) { const x = data[t * 4] + s, y = data[t * 4 + 2] + s; for (let p = 0; p < m.plots; p++) if (Math.abs(m.poly[p * 8] - x) < 250 && Math.abs(m.poly[p * 8 + 1] - y) < 250 && inside(m.poly, p, x, y)) { this.stand(t, p); break } }
  }
  /** remembers the street a tree stands nearest to, if it is close enough to be in its way one day */
  beside(m: Mapping, t: number, e: number, x: number, y: number) {
    const most = broad(m.major[e], WIDENINGS) + 1.5, d = off(m, e, x, y), old = this.inWay[t]
    if (d < most && (old < 0 || d - HALF[m.major[e]] < this.wayOff[t] - HALF[m.major[old]])) { this.inWay[t] = e; this.wayOff[t] = d }
  }
  stand(t: number, p: number) { this.onPlot[t] = p; const l = this.planted.get(p); if (l) l.push(t); else this.planted.set(p, [t]) }
  /** which plot's yard a tree stands in, beyond the plot itself, and the trees in each yard */
  inYard = new Int32Array(0); enclosed = new Map<number, number[]>()
  enclose(m: Mapping, p: number) {
    for (const t of this.enclosed.get(p) ?? []) if (this.inYard[t] === p) this.inYard[t] = -1
    this.enclosed.delete(p)
    const border = m.yards.get(p)
    if (!border?.length) return
    const { data } = this.data!.trees, s = this.shift, { pieces, edges } = yardWithin(m.poly.subarray(p * 8, p * 8 + 8), border), span = (c: number) => { const v = edges.map(e => e[c]); return [Math.min(...v) / 40 | 0, Math.max(...v) / 40 | 0] }, [x0, x1] = span(0), [y0, y1] = span(1), found: number[] = []
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (const t of this.loose.get(`${i},${j}`) ?? []) { const x = data[t * 4] + s, y = data[t * 4 + 2] + s; if (pieces.some(q => within(q, x, y))) { this.inYard[t] = p; found.push(t) } }
    if (found.length) this.enclosed.set(p, found)
  }
  /** things that stay as long as the city does: which plots and streets belong to which tile, and where each tree stands */
  found(m: Mapping) {
    const { data: l } = this, T = m.tiles
    if (!l) return
    this.shift = m.size / 2
    this.parts = Array.from({ length: T * T }, () => { const group = new THREE.Group(); this.group.add(group); return { group, blocks: [], plots: [], links: [], key: '', tint: '' } })
    this.lotTile = new Int32Array(m.pnode.length).fill(-1); this.wayTile = new Int32Array(m.pathAt.length).fill(-1); this.planted.clear(); m.fresh?.streets.clear(); m.fresh?.plots.clear(); m.fresh?.yards.clear()
    for (let p = 0; p < m.plots; p++) if (m.poly[p * 8] || m.poly[p * 8 + 1]) { this.lotTile[p] = m.ptile[p]; this.parts[m.ptile[p]].plots.push(p) }
    for (let e = 0; e < m.links; e += 2) { this.wayTile[e >> 1] = m.ltile[e]; this.parts[m.ltile[e]].links.push(e) }
    this.shown = new Uint8Array(m.from.length); this.loose.clear(); this.grew = m.grown?.slice() ?? new Uint8Array(0)
    const n = l.trees.kind.length, { data } = l.trees, unitOf = m.size / m.side
    this.onPlot = new Int32Array(n).fill(-1); this.byNode = new Int32Array(n).fill(-1); this.inWay = new Int32Array(n).fill(-1); this.wayOff = new Float32Array(n); this.inYard = new Int32Array(n).fill(-1); this.enclosed.clear(); this.state = new Uint8Array(n).fill(1)
    // what lies in each cell of 40 m
    const C = 40, W = Math.ceil(m.size / C) + 1, near: number[][] = Array.from({ length: W * W }, () => []), ways: number[][] = Array.from({ length: W * W }, () => []), cell = (x: number, y: number) => clamp(y / C | 0, 0, W - 1) * W + clamp(x / C | 0, 0, W - 1)
    for (let p = 0; p < m.plots; p++) {
      if (m.into && m.into[p] >= 0 || !m.poly[p * 8] && !m.poly[p * 8 + 1]) continue
      const span = (c: number) => { const v = [0, 2, 4, 6].map(k => m.poly[p * 8 + k + c]); return [Math.min(...v), Math.max(...v)].map(x => clamp(x / C | 0, 0, W - 1)) }, [x0, x1] = span(0), [y0, y1] = span(1)
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) near[j * W + i].push(p)
    }
    for (let k = 0; k < m.links / 2; k++) if (m.over[k * 2] !== 2) for (let i = m.pathAt[k]; i < m.pathTo[k]; i++) for (const [a, b] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) { const c = ways[cell(m.path[i * 2] + a, m.path[i * 2 + 1] + b)]; if (c[c.length - 1] !== k * 2 && !c.includes(k * 2)) c.push(k * 2) }
    for (let t = 0; t < n; t++) {
      const x = data[t * 4] + this.shift, y = data[t * 4 + 2] + this.shift
      if (x < 0 || y < 0 || x > m.size || y > m.size) continue
      this.byNode[t] = m.grid[Math.round(y / unitOf) * (m.side + 1) + Math.round(x / unitOf)]
      const c = cell(x, y)
      for (const p of near[c]) if (inside(m.poly, p, x, y)) { this.stand(t, p); break }
      { const k = `${x / C | 0},${y / C | 0}`, l = this.loose.get(k); if (l) l.push(t); else this.loose.set(k, [t]) }
      for (const e of ways[c]) this.beside(m, t, e, x, y)
    }
    for (const p of m.yards.keys()) this.enclose(m, p)
    this.lift = undefined; this.levelled = new Uint8Array(m.from.length); this.outside(m)
    this.land.standing = t => this.state[t] as 0 | 1 | 2
  }

  update(look: Look) {
    const fresh = this.look?.map !== look.map
    this.look = look
    if (!this.data) return
    if (fresh || !this.parts.length) { for (const p of this.parts) this.empty(p); this.group.clear(); this.buildings.clear(); this.streets.clear(); this.parks.clear(); this.found(look.map) }
    this.buildings.show(!look.layer)
    const { map: m, view: v, city } = look
    this.original = m.woods
    const role = new Map<number, Role>()
    for (const f of city?.facilities ?? []) { const civic = civicOf(f.kind, f.size, f.plots.map(p => quad(m.poly, p)), f.plots[0], f.branch, f.level, f.mark, f.walk); if (civic && f.kind === PARK && f.plots.length > 1) { if (f.plots.some(p => m.yards.has(p))) this.shared(m, f.plots).forEach((x, k) => { Object.assign(civic[k].civic, x) }); else gatesOf(m.poly, f.plots, this.shift).forEach((g, k) => { civic[k].civic.gates = g }) } f.plots.forEach((p, k) => role.set(p, { civic: civic?.[k], h: f.mark >= 0 ? PRIDE[f.mark] : TALL[f.kind] * (.7 + .3 * Math.min(3, f.size)), park: f.kind === PARK, ready: f.ready })) }
    this.shown = v.built; if (this.nearOf !== m) { this.nearOf = m; this.near = passing(m, e => m.over[e] === 2, m.closed) } this.takeIn(m); this.level(m)
    for (let t = 0; t < this.parts.length; t++) {
      const part = this.parts[t]
      const plots = part.plots.map(p => { const r = role.get(p); return (r || v.busy[p] ? `${m.grown?.[p] ?? 0}:` : '') + (r ? `${r.h | 0}${r.park ? 'k' : ''}${r.ready ? '' : 'b'}${r.civic ? `${r.civic.trade ?? ''}${r.civic.floors}/${r.civic.civic.part}/${r.civic.civic.of}${r.park ? `/${r.civic.civic.size}/${r.civic.civic.gates?.flat().map(Math.round) ?? ''}/${r.civic.civic.open?.join('') ?? ''}` : ''}` : ''}` : v.busy[p] ? 'b' : v.use[p] < 0 ? '' : `${v.floors[p]}/${v.foot[p].toFixed(1)}/${m.grown?.[p] ?? 0}/${this.pattern(v, p)}`) }), key = plots.join() + '|' + part.links.map(e => this.shown[e] ? this.shown[e] === 2 ? 'w' : 1 + v.lanes[e] : 0).join('')
      if (key !== part.key) { this.empty(part); this.raise(part, look, role); part.key = key; part.tint = '' }
      const tint = part.blocks.map(b => b.ids.map(p => look.colour(p)).join()).join('|')
      if (tint !== part.tint) { for (const { mesh, ids } of part.blocks) { ids.forEach((p, i) => mesh.setColorAt(i, this.hue(look.colour(p)))); mesh.instanceColor!.needsUpdate = true } part.tint = tint }
    }
    const stops = new Set(city?.lines.flatMap(l => l.ready ? l.stops : []))
    this.streets.update(m, { built: v.built, lanes: v.lanes, stops }, e => this.way(m, e), this.shift)
    this.lay(m); this.fell(look, role); this.label(look); this.drive(look); this.stops(look)
    if (performance.now() - this.painted > 4000) { this.painted = performance.now(); this.wither(look) }
  }

  /** a plot with its yard, in metres from the middle of the land, until the yard changes */
  private grounds = new WeakMap<Border, { yard: Yard; rough: Yard; of: string }>()
  private garden(m: Mapping, p: number) {
    const border = m.yards.get(p)
    if (!border?.length) return
    const plot = m.poly.subarray(p * 8, p * 8 + 8), of = plot.join(), s = this.shift; let g = this.grounds.get(border)
    if (!g || g.of !== of) this.grounds.set(border, g = { of, yard: yardWithin(plot, border, -s, -s), rough: yardWithin(plot, rough(border), -s, -s) })
    return g
  }
  /** what the plots of a park share, until one of them changes */
  private parks = new Map<string, ReturnType<typeof meet>>()
  private shared(m: Mapping, plots: number[]) { const key = plots.map(p => `${p}:${m.grown?.[p] ?? 0}`).join(); let x = this.parks.get(key); if (!x) { if (this.parks.size > 400) this.parks.clear(); this.parks.set(key, x = meet(m, plots, this.shift)) } return x }
  /** short name of the pattern for a building, empty where a plain block has to do */
  pattern(v: View, p: number) { const x = patternOf(v.cls[p], v.use[p], v.floors[p], v.mixed[p] > 0); return x ? x.id + (x.shop ? '+' : '') + (x.trade ?? '') : '' }
  hue(css: string) { let c = this.colours.get(css); if (!c) this.colours.set(css, c = new THREE.Color(css)); return c }

  /** which streets pass near a plot */
  private near?: ReturnType<typeof passing>; private nearOf?: Mapping
  raise(part: Part, { map: m, view: v }: Look, role: Map<number, Role>) {
    const s = this.shift, at = (x: number, y: number) => this.land.heightAt(x - s, y - s)
    type Pile = { pos: number[]; col: number[]; idx: number[]; walls: { p: number; m: THREE.Matrix4 }[]; plots: Built[] }
    const pile = (): Pile => ({ pos: [], col: [], idx: [], walls: [], plots: [] }), rest = pile(), cells = Array.from({ length: CELLS * CELLS }, pile), t = this.parts.indexOf(part), wide = m.size / m.tiles / CELLS
    for (const p of part.plots) {
      const r = role.get(p), busy = v.busy[p] || r && !r.ready
      if (!r && !busy && v.use[p] < 0) continue
      const c = [0, 1, 2, 3].map(k => [m.poly[p * 8 + k * 2], m.poly[p * 8 + k * 2 + 1]]), lerp = (a: number, b: number) => [0, 1].map(k => (c[0][k] * (1 - a) + c[1][k] * a) * (1 - b) + (c[3][k] * (1 - a) + c[2][k] * a) * b)
      const civic = busy ? undefined : r?.civic, kind = civic ?? (r || busy ? undefined : patternOf(v.cls[p], v.use[p], v.floors[p], v.mixed[p] > 0)), cell = (k: number) => ((c[0][k] + c[2][k]) / 2 / wide | 0) % CELLS, to = kind ? cells[cell(1) * CELLS + cell(0)] : rest, { pos, col, idx, walls } = to
      const plot = m.poly.subarray(p * 8, p * 8 + 8), own = m.plink[p], ground = this.garden(m, p)
      // away from the neighbours, but parts of one public building may touch; public buildings keep behind the building line of their own street only
      const lines = r?.park || busy ? undefined : buildable(m, r ? [] : this.near!(plot), own, plot, e => (r && v.early.has(p) ? broad : lineOf)(m.major[e], v.lanes[e])), land = (ground?.yard.edges ?? []).filter((e, k) => e[4] && !civic?.civic.open?.[k]).map(e => [e[0] + s, e[1] + s, e[2] + s, e[3] + s])
      const room = lines && { q: clearOf(lines, land, r ? APART : v.clear[p]), yard: r ? FRONT : yard(m, own, plot) }
      const b = r || busy ? undefined : v.bodies.get(p), body = b && { x: b[0], y: b[1], u: [b[2], b[3]] as [number, number], w: [b[4], b[5]] as [number, number] }
      if (kind) to.plots.push({ floors: v.floors[p], share: civic ? .75 : v.foot[p], room: room && { q: room.q.map(x => x - s), yard: room.yard }, ...body && { body: { ...body, x: body.x - s, y: body.y - s } }, ...kind, poly: c.flatMap(([x, y]) => [x - s, y - s]), seed: p, ...ground && { yard: civic?.civic.open ? { ...ground.yard, edges: ground.yard.edges.map((e, k) => [...e, civic.civic.open![k]]) } : ground.yard, rough: ground.rough } })
      // the lot, laid onto the ground
      const base = pos.length / 3, long = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]), deep = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]), size = long * deep, large = size > 6000, tone = r?.park || r && large && !busy ? [.13, .3, .07] : busy ? [.35, .26, .16] : v.use[p] >= 4 || r ? [.33, .33, .32] : [.2, .29, .11]
      // fine enough to follow the ground
      const N = Math.max(3, Math.ceil(long / 12)), D = Math.max(3, Math.ceil(deep / 14))
      for (let b = 0; b <= D; b++) for (let a = 0; a <= N; a++) { const [x, y] = lerp(a / N, b / D); pos.push(x - s, at(x, y) + .15, y - s); col.push(...tone) }
      for (let b = 0; b < D; b++) for (let a = 0; a < N; a++) { const o = base + b * (N + 1) + a; idx.push(o, o + N + 1, o + 1, o + 1, o + N + 1, o + N + 2) }
      if (ground) for (const q of ground.rough.pieces.slice(1)) {
        const o = pos.length / 3, up = turning(q) < 0
        // the drive to works that lie behind other plots: the part at the street
        const mx = q.reduce((t, v, i) => i % 2 ? t : t + v, 0) / (q.length / 2), my = q.reduce((t, v, i) => i % 2 ? t + v : t, 0) / (q.length / 2)
        const drive = r && !r.park && large && yardSize(q) < 2000 && ground.rough.edges.some(e => { if (e[4]) return false; const x = (e[0] + e[2]) / 2, y = (e[1] + e[3]) / 2, l = Math.hypot(mx - x, my - y) || 1; return within(q, x + (mx - x) / l * .5, y + (my - y) / l * .5) })
        const tint = drive ? [.11, .12, .15] : tone
        // long ones in several pieces, to follow the ground
        const n = q.length === 8 ? Math.max(1, Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 12)) : 0, put = (x: number, z: number) => { pos.push(x, this.land.heightAt(x, z) + .15, z); col.push(...tint) }, face = (a: number, b: number, c: number) => idx.push(o + a, o + (up ? b : c), o + (up ? c : b))
        if (!n) { for (let k = 0; k < q.length; k += 2) put(q[k], q[k + 1]); for (let k = 1; k + 1 < q.length / 2; k++) face(0, k, k + 1) }
        for (let k = 0; n && k <= n; k++) for (const [i, j] of [[0, 2], [6, 4]]) put(q[i] + (q[j] - q[i]) * k / n, q[i + 1] + (q[j + 1] - q[i + 1]) * k / n)
        for (let k = 0; k < n; k++) { face(k * 2, k * 2 + 2, k * 2 + 3); face(k * 2, k * 2 + 3, k * 2 + 1) }
      }
      if (r?.park && !busy) continue
      // the building, square to the street
      const { x: cx, y: cy, u, w } = body ?? footprint(plot, r ? large ? clamp(2500 / size + .06, .1, .4) : .55 : busy ? .4 : clamp(v.foot[p], .15, .75), room)
      const hs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(cx + u[0] * a + w[0] * b, cy + u[1] * a + w[1] * b)), low = Math.min(...hs) - 1
      const top = Math.max(...hs) + (busy ? 1.5 : r ? r.h : v.floors[p] * FLOOR + .6), flip = u[0] * w[1] - u[1] * w[0] < 0 ? -1 : 1
      walls.push({ p, m: new THREE.Matrix4().set(u[0] * 2 * flip, 0, w[0] * 2, cx - s, 0, top - low, 0, low, u[1] * 2 * flip, 0, w[1] * 2, cy - s, 0, 0, 0, 1) })
    }
    const mesh = (pos: number[], idx: number[], mat: THREE.Material, col?: number[], to = part.group) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere()
      const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.castShadow = mat === this.bridge; to.add(o)
    }
    const stand = ({ pos, col, idx, walls }: Pile, to: THREE.Group) => {
      if (idx.length) mesh(pos, idx, this.lot, col, to)
      if (!walls.length) return
      const b = new THREE.InstancedMesh(this.box, this.wall, walls.length)
      walls.forEach((w, i) => b.setMatrixAt(i, w.m)); b.computeBoundingSphere(); b.castShadow = b.receiveShadow = true; to.add(b); part.blocks.push({ mesh: b, ids: walls.map(w => w.p) })
    }
    stand(rest, part.group)
    cells.forEach((c, k) => {
      const at = t * CELLS * CELLS + k
      if (!c.plots.length && !this.buildings.cells.has(at)) return
      const plain = new THREE.Group(); stand(c, plain); this.grove(c.plots.filter(b => b.id === 'park').map(b => b.seed), m, plain); part.group.add(plain); this.buildings.put(at, c.plots, plain)
    })
    // what carries the streets; the streets themselves lie in cells of their own
    const deck: number[] = [], decks: number[] = []
    for (const e of part.links) if (this.shown[e]) if (m.over[e] === 2) this.portals(m, e, deck, decks); else if (m.over[e]) this.beam(this.way(m, e), profile(m.major[e], v.lanes[e]).edge, deck, decks)
    if (decks.length) mesh(deck, decks, this.bridge)
  }
  bridge = new THREE.MeshStandardNodeMaterial({ color: 0xa39c90, roughness: .9, side: THREE.DoubleSide })

  /** dead-end lanes into the blocks, without pavements */
  private lanes = new THREE.Group(); private laned?: number[][]
  /** trees in the way of a lane */
  private paved = new Set<number>()
  private lay(m: Mapping) {
    if (this.laned === m.alleys && this.lanes.parent) return
    this.laned = m.alleys; if (!this.lanes.parent) this.group.add(this.lanes)
    for (const o of this.lanes.children) (o as THREE.Mesh).geometry.dispose()
    this.lanes.clear(); this.paved.clear()
    const { data } = this.data!.trees, S = this.shift
    for (const q of m.alleys) {
      const span = (c: number) => { const v = q.filter((_, i) => i % 2 === c); return [(Math.min(...v) - 3) / 40 | 0, (Math.max(...v) + 3) / 40 | 0] }, [x0, x1] = span(0), [y0, y1] = span(1)
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (const t of this.loose.get(`${i},${j}`) ?? []) { const x = data[t * 4] + S, y = data[t * 4 + 2] + S; if ([[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].some(([a, b]) => within(q, x + a, y + b))) this.paved.add(t) }
    }
    const pos: number[] = [], idx: number[] = [], s = this.shift, put = (x: number, y: number) => { pos.push(x - s, this.land.heightAt(x - s, y - s) + (this.streets.covers(x - s, y - s) ? -.3 : .16), y - s); return pos.length / 3 - 1 }
    for (const q of m.alleys) {
      const N = q.length / 2, long = (k: number) => Math.hypot(q[(k + 1) % N * 2] - q[k * 2], q[(k + 1) % N * 2 + 1] - q[k * 2 + 1]), up = turning(q) < 0, face = (a: number, b: number, c: number) => idx.push(a, up ? b : c, up ? c : b)
      if (N !== 4) {
        // it may have a hollow, and nothing may cover the land there
        const at = Array.from({ length: N }, (_, k) => put(q[k * 2], q[k * 2 + 1]))
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(at.map((_, k) => new THREE.Vector2(q[k * 2], q[k * 2 + 1])), [])) { const turned = (q[b * 2] - q[a * 2]) * (q[c * 2 + 1] - q[a * 2 + 1]) - (q[b * 2 + 1] - q[a * 2 + 1]) * (q[c * 2] - q[a * 2]) < 0; idx.push(at[a], turned ? at[b] : at[c], turned ? at[c] : at[b]) }
        continue
      }
      // in steps along the lane, to follow the ground
      const f = long(0) > long(1) ? 0 : 1, c = (k: number) => [q[(f + k) % 4 * 2], q[(f + k) % 4 * 2 + 1]], [a, b, d, e] = [c(0), c(1), c(2), c(3)], n = Math.max(1, Math.ceil(long(f) / 2))
      let last = [0, 0]
      for (let k = 0; k <= n; k++) { const t = k / n, now = [put(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), put(e[0] + (d[0] - e[0]) * t, e[1] + (d[1] - e[1]) * t)]; if (k) { face(last[0], now[0], now[1]); face(last[0], now[1], last[1]) } last = now }
    }
    if (!idx.length) return
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere()
    const o = new THREE.Mesh(g, this.road); o.receiveShadow = true; this.lanes.add(o)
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
      const x = m.nx[k] - s + dx * way * 14, z = m.ny[k] - s + dz * way * 14
      this.portal(x, this.land.heightAt(x, z) - 1, z, dx, dz, 16 * way, deck, decks)
    }
  }
  /** a mouth at this place, going d metres into the hill along dx, dz */
  portal(x: number, y: number, z: number, dx: number, dz: number, d: number, deck: number[], decks: number[]) {
    const o = deck.length / 3, w = HALF[1] + 2
    for (const [p, q, h] of [[-w, 0, 0], [w, 0, 0], [w, 0, 9], [-w, 0, 9], [-w, d, 0], [w, d, 0], [w, d, 9], [-w, d, 9]]) deck.push(x - dz * p + dx * q, y + h, z + dx * p + dz * q)
    for (const f of [[0, 1, 2, 3], [0, 3, 7, 4], [1, 5, 6, 2], [3, 2, 6, 7]]) decks.push(o + f[0], o + f[1], o + f[2], o + f[0], o + f[2], o + f[3])
  }

  /** street e as points x, height, z: its incline is the same all the way */
  course(m: Mapping, e: number) {
    const s = this.shift, k = e >> 1, out: number[][] = [], a = m.nz[m.from[k * 2]], b = m.nz[m.to[k * 2]]
    let d = 0
    for (let i = m.pathAt[k]; i < m.pathTo[k]; i++) {
      const x = m.path[i * 2], y = m.path[i * 2 + 1]
      if (i > m.pathAt[k]) d += Math.hypot(x - m.path[i * 2 - 2], y - m.path[i * 2 - 1])
      out.push([x - s, a + (b - a) * Math.min(1, d / m.len[k * 2]), y - s])
    }
    return out
  }
  /** the ground as nature left it, and per grid point: how strongly streets shape it, and what height they want, weighted */
  lift?: { height: Float32Array; most: Float32Array; sum: Float32Array; want: Float32Array }
  levelled = new Uint8Array(0)
  /** cuts and fills the ground so that new streets lie on it */
  level(m: Mapping) {
    const fresh: number[][][] = []
    for (let e = 0; e < m.links; e += 2) if (this.shown[e] === 1 && !m.over[e] && !this.levelled[e]) { this.levelled[e] = 1; fresh.push(this.course(m, e)) }
    if (!fresh.length) return
    // what stands beside a new street stands on new ground
    const l = this.data!, w = m.size / m.tiles, at = (v: number) => clamp((v * l.cell - WORLD / 2 + this.shift) / w | 0, 0, m.tiles - 1)
    for (const c of this.shape(fresh, 17)) this.parts[at(c / l.n | 0) * m.tiles + at(c % l.n)].key = ''
  }
  /** most: how far the banks may reach where the road lies deep in the ground or high above it */
  shape(lines: number[][][], core: number, most = 16) {
    const l = this.data!, { n, cell } = l, L = this.lift ??= { height: l.height.slice(), most: new Float32Array(n * n), sum: new Float32Array(n * n), want: new Float32Array(n * n) }, moved = new Set<number>(), reach = core + most
    for (const line of lines) {
      // per grid point the nearest place on this street
      const best = new Map<number, [number, number]>()
      for (let k = 1; k < line.length; k++) {
        const [x0, h0, z0] = line[k - 1], [x1, h1, z1] = line[k], dx = x1 - x0, dz = z1 - z0, q = dx * dx + dz * dz || 1, to = (v: number) => (v + WORLD / 2) / cell
        for (let j = Math.max(0, Math.ceil(to(Math.min(z0, z1) - reach))); j <= Math.min(n - 1, to(Math.max(z0, z1) + reach)); j++) for (let i = Math.max(0, Math.ceil(to(Math.min(x0, x1) - reach))); i <= Math.min(n - 1, to(Math.max(x0, x1) + reach)); i++) {
          const x = i * cell - WORLD / 2, z = j * cell - WORLD / 2, t = clamp(((x - x0) * dx + (z - z0) * dz) / q, 0, 1), d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t), c = j * n + i
          if (d < reach && d < (best.get(c)?.[0] ?? 1e9)) best.set(c, [d, h0 + (h1 - h0) * t])
        }
      }
      for (const [c, [d, h]] of best) {
        if (!Number.isNaN(l.level[c]) && l.level[c] > L.height[c]) continue
        const rim = clamp(Math.abs(h - L.height[c]) * 1.5, 16, most)
        if (d >= core + rim) continue
        const w = d < core ? 1 : 1 - (d - core) / rim, near = w * w / (4 + d)
        L.most[c] = Math.max(L.most[c], w * w * (3 - 2 * w)); L.sum[c] += near; L.want[c] += near * (h - .5); moved.add(c)
      }
    }
    for (const c of moved) l.height[c] = L.height[c] + (L.want[c] / L.sum[c] - L.height[c]) * L.most[c]
    this.land.reshape(moved)
    return moved
  }
  /** the roads to the neighbouring cities, beyond the region */
  outside(m: Mapping) {
    const lines = m.roads.map(r => Array.from({ length: r.length / 3 }, (_, k) => [r[k * 3] - this.shift, r[k * 3 + 2], r[k * 3 + 1] - this.shift]))
    // up to a bridge and down again on a ramp of 4%, steeper only where a stream lies high above the road
    for (const line of lines) {
      const over = line.map(([x, y, z]) => this.surface(x, z) + DECK - y), own = line.map(p => p[1])
      over.forEach((up, k) => {
        if (up <= 0) return
        const ramp = clamp(up / 200, .04, .1)
        for (const way of [-1, 1]) for (let i = k, d = 0; i >= 0 && i < line.length && d * ramp < up; i += way) { if (i !== k) d += Math.hypot(line[i][0] - line[i - way][0], line[i][2] - line[i - way][2]); line[i][1] = Math.max(line[i][1], own[i] + up - d * ramp) }
      })
    }
    const l = this.data!, { n, cell } = l, K = (n - 1) / CHUNK, moved = this.shape(lines, 13, 60), blocks = new Set<number>(), key = (i: number, j: number) => j * 4096 + i
    for (const c of moved) blocks.add(Math.min(K - 1, (c / n | 0) / CHUNK | 0) * K + Math.min(K - 1, c % n / CHUNK | 0))
    this.land.sharpen(blocks)
    // no tree stands on the road or right beside it
    const free = HALF[1] + 4, at = (v: number) => (v + WORLD / 2) / cell | 0, spots = new Map<number, number[][]>()
    for (const line of lines) for (const [x, , z] of line) for (let j = at(z) - 1; j <= at(z) + 1; j++) for (let i = at(x) - 1; i <= at(x) + 1; i++) { const k = key(i, j), s = spots.get(k); if (s) s.push([x, z]); else spots.set(k, [[x, z]]) }
    for (const k of blocks) { for (let t = l.trees.start[k]; t < l.trees.start[k + 1]; t++) { const x = l.trees.data[t * 4], z = l.trees.data[t * 4 + 2]; if (this.byNode[t] < 0 && spots.get(key(at(x), at(z)))?.some(([a, b]) => Math.hypot(a - x, b - z) < free)) this.state[t] = 0 } this.stale.add(k) }
    for (const line of lines) {
      const way: number[] = [], ways: number[] = [], deck: number[] = [], decks: number[] = []
      // two points only: the mouth of a tunnel within the region
      if (line.length > 2) this.ribbon(line.map(([x, y, z]) => [x, Math.max(y, this.surface(x, z) + DECK), z]), HALF[1], way, ways)
      line.forEach(([x, y, z], k) => { if (k && line.length > 2 && (y < this.surface(x, z) + DECK || line[k - 1][1] < this.surface(line[k - 1][0], line[k - 1][2]) + DECK)) this.beam([line[k - 1], line[k]].map(([a, b, c]) => [a, Math.max(b, this.surface(a, c) + DECK), c]), HALF[1], deck, decks) })
      // a road that ends within the world goes on in a tunnel
      const [[x, y, z], [x1, , z1]] = line, long = Math.hypot(x - x1, z - z1)
      if (Math.max(Math.abs(x), Math.abs(z)) < WORLD / 2 - 150) this.portal(x, y - 1, z, (x - x1) / long, (z - z1) / long, 16, deck, decks)
      for (const [pos, idx, mat] of [[way, ways, this.road], [deck, decks, this.bridge]] as [number[], number[], THREE.Material][]) if (idx.length) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); this.group.add(new THREE.Mesh(g, mat))
      }
    }
  }

  jams = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }))
  /** the traffic layer: a band on every street, as wide as it is busy */
  drive({ map: m, roads, city }: Look) {
    this.jams.visible = !!roads
    if (!roads) return
    const pos: number[] = [], idx: number[] = [], col: number[] = []
    for (let e = 0; e < m.links; e += 2) if (this.shown[e] === 1 && m.over[e] !== 2 && roads.cars(e) >= 5) {
      this.ribbon(this.way(m, e).map(([x, y, z]) => [x, y + 1.2, z]), Math.min(17, 1 + Math.sqrt(roads.cars(e)) * .35), pos, idx)
      const { r, g, b } = this.hue(roads.jam(e))
      while (col.length < pos.length) col.push(r, g, b)
    }
    const { r, g: green, b } = this.hue(roads.bus)
    for (const e of new Set(city?.lines.flatMap(l => l.ready ? l.links : []))) if (this.shown[e] === 1 && m.over[e] !== 2) this.ribbon(this.way(m, e).map(([x, y, z]) => [x, y + 2, z]), 2.5, pos, idx)
    while (col.length < pos.length) col.push(r, green, b)
    this.jams.geometry.dispose()
    const g = this.jams.geometry = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere()
  }
  /** a yellow sign on a post at every bus stop */
  signs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardNodeMaterial({ roughness: .6 }), 0)
  posted = ''
  stops({ map: m, city }: Look) {
    const list = [...new Set(city?.lines.flatMap(l => l.ready ? l.stops : []))], key = list.map(n => `${n}:${this.streets.corners.get(n)?.j.arms.map(a => a.link + a.times * .1)}`).join()
    if (!this.signs.parent) this.land.scene.add(this.signs)
    if (key === this.posted) return
    this.posted = key
    const { geometry, material } = this.signs, s = this.shift, at = new THREE.Matrix4()
    this.land.scene.remove(this.signs); this.signs.dispose()
    this.signs = new THREE.InstancedMesh(geometry, material, list.length * 2)
    list.forEach((n, i) => {
      // on the pavement where the buses stop, or beside the junction
      const c = this.streets.corners.get(n), a = c?.j.arms.filter(a => c.streets.get(a)!.over !== 2).sort((a, b) => b.major - a.major || b.line.long - a.line.long)[0], far = a && Math.min(halt(c.j, a) + 18, a.line.long / 2), p = a && a.line.spot(far!, a.plan.kerb + .7), q = a && c.streets.get(a)!
      const x = p ? p[0] : m.nx[n] - s + 9, z = p ? p[1] : m.ny[n] - s + 9, y = q ? high(q, a === q.ends[0] ? far! : q.line.long - far!) - .5 : this.land.heightAt(x, z)
      this.signs.setMatrixAt(i * 2, at.makeScale(.12, 3, .12).setPosition(x, y + 1.5, z)); this.signs.setColorAt(i * 2, this.hue('#555b66'))
      this.signs.setMatrixAt(i * 2 + 1, at.makeScale(.9, .9, .12).setPosition(x, y + 3.3, z)); this.signs.setColorAt(i * 2 + 1, this.hue('#ffc814'))
    })
    this.signs.computeBoundingSphere(); this.land.scene.add(this.signs)
  }
  /** street e as it runs: a bridge rises from both banks to clear the water */
  way(m: Mapping, e: number) {
    const line = this.course(m, e)
    if (!m.over[e]) return line
    let short = 0
    for (const [x, y, z] of line) short = Math.max(short, this.surface(x, z) + DECK - y)
    line.forEach((p, k) => { const t = k / (line.length - 1); p[1] += short * Math.min(1, 4 * t * (1 - t) * 1.3) })
    return line
  }
  /** a strip along a line */
  ribbon(line: number[][], half: number, pos: number[], idx: number[]) {
    const first = pos.length / 3
    line.forEach(([x, y, z], k) => {
      const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, px = -(b[2] - a[2]) / l * half, pz = (b[0] - a[0]) / l * half
      pos.push(x - px, y + .3, z - pz, x + px, y + .3, z + pz)
      if (k) { const o = first + k * 2; idx.push(o - 2, o - 1, o, o, o - 1, o + 1) }
    })
  }
  /** sides and underside of a bridge, with piers */
  beam(line: number[][], half: number, deck: number[], decks: number[]) {
    let last = 0
    line.forEach(([x, top, z], k) => {
      const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, px = -uz * half, pz = ux * half
      const o = deck.length / 3, y = top + .2, floor = this.land.heightAt(x, z)
      deck.push(x - px, y, z - pz, x - px, y - 1.8, z - pz, x + px, y, z + pz, x + px, y - 1.8, z + pz)
      // the corners of a pier may lie between those of this point and the last
      const b0 = last; last = o
      if (k) decks.push(b0, o, b0 + 1, b0 + 1, o, o + 1, b0 + 2, b0 + 3, o + 2, o + 2, b0 + 3, o + 3, b0 + 1, o + 1, b0 + 3, b0 + 3, o + 1, o + 3)
      if (k % 2 && y - 1.8 > floor + 1) {
        const c = deck.length / 3
        for (const [p, q] of [[-.7, -1], [.7, -1], [.7, 1], [-.7, 1]]) deck.push(x + px * p + ux * 1.2 * q, y - 1.9, z + pz * p + uz * 1.2 * q, x + px * p + ux * 1.2 * q, floor - 1, z + pz * p + uz * 1.2 * q)
        for (let q = 0; q < 4; q++) { const i = c + q * 2, j = c + (q + 1) % 4 * 2; decks.push(i, j, i + 1, i + 1, j, j + 1) }
      }
    })
  }
  crown = new THREE.IcosahedronGeometry(.5, 1).scale(.8, 1, .8).translate(0, .55, 0); leaf = new THREE.MeshStandardMaterial({ color: 0x46702f, flatShading: true, roughness: .9 })
  /** trees for parks while they are drawn plainly */
  grove(plots: number[], m: Mapping, to: THREE.Group) {
    const spots: THREE.Matrix4[] = []
    for (const p of plots) for (let k = 0; k < 9; k++) {
      const a = (k % 3 + .2 + .6 * unit(p, k, 1, 5)) / 3, b = ((k / 3 | 0) + .2 + .6 * unit(p, k, 2, 5)) / 3, q = (c: number) => (m.poly[p * 8 + c] * (1 - a) + m.poly[p * 8 + 2 + c] * a) * (1 - b) + (m.poly[p * 8 + 6 + c] * (1 - a) + m.poly[p * 8 + 4 + c] * a) * b
      const x = q(0) - this.shift, z = q(1) - this.shift, h = 9 + 7 * unit(p, k, 3, 5)
      spots.push(new THREE.Matrix4().makeScale(h, h, h).setPosition(x, this.land.heightAt(x, z) - .5, z))
    }
    if (!spots.length) return
    const g = new THREE.InstancedMesh(this.crown.clone(), this.leaf, spots.length)
    spots.forEach((s, i) => g.setMatrixAt(i, s)); g.computeBoundingSphere(); g.castShadow = g.receiveShadow = true; to.add(g)
  }

  /** trees go where something is built and wither where the air is bad */
  fell({ map: m, view: v }: Look, role: Map<number, unknown>) {
    const l = this.data!, { start } = l.trees, seed = 41
    for (let k = 0; k + 1 < start.length; k++) for (let t = start[k]; t < start[k + 1]; t++) {
      const node = this.byNode[t]
      if (node < 0) continue
      let p = this.onPlot[t]
      while (p >= 0 && m.into && m.into[p] >= 0) p = this.onPlot[t] = m.into[p]
      const u = unit(t, seed, 0, 0)
      const y = this.inYard[t]
      let now = 1
      if (this.paved.has(t) || this.inWay[t] >= 0 && this.shown[this.inWay[t]] && this.wayOff[t] < profile(m.major[this.inWay[t]], v.lanes[this.inWay[t]]).edge + 1.5 || y >= 0 && (v.use[y] >= 0 || v.busy[y] || role.has(y))) now = 0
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
    const l = this.data!, tex = this.land.texture, S = m.side + 1, alive = (k: number) => v.alive[m.grid[k]], step = m.size / m.side
    if (!tex || !this.ground) return
    const out = tex.image.data as Uint8Array, first = Math.round((WORLD / 2 - this.shift) / l.cell), n = Math.round(m.size / l.cell)
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const c = (first + j) * l.n + first + i
      if (l.water[c] === 1 || l.water[c] === 2) continue
      const x = Math.min(m.side - .001, i * l.cell / step), y = Math.min(m.side - .001, j * l.cell / step), a = x | 0, b = y | 0, s = x - a, t = y - b, k = b * S + a
      const dead = .75 * (1 - (alive(k) * (1 - s) + alive(k + 1) * s) * (1 - t) - (alive(k + S) * (1 - s) + alive(k + S + 1) * s) * t)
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
  private unsign(s: THREE.Object3D) { s.dispatchEvent({ type: 'dispose' } as never) }
  /** signs in use so far. They are kept from month to month: the renderer remembers each one it has drawn until it is told to forget it. */
  private tagged = 0
  sprite(mat: THREE.SpriteMaterial, x: number, y: number, z: number) {
    const s = this.tags.children[this.tagged++] as THREE.Sprite ?? new THREE.Sprite(mat), c = (mat.map as THREE.CanvasTexture).image as HTMLCanvasElement
    s.scale.set(c.width / 2300, c.height / 2300, 1); s.position.set(x, y, z); s.renderOrder = 10; if (s.material !== mat) { this.unsign(s); s.material = mat }
    if (!s.parent) this.tags.add(s)
  }
  /** the middle of a site, in metres from the middle of the land */
  place(m: Mapping, w: Pick<SiteInfo, 'plots' | 'links'>): [number, number] | undefined {
    const s = this.shift, p = w.plots[0], e = w.links[w.links.length >> 1]
    return p !== undefined ? [(m.poly[p * 8] + m.poly[p * 8 + 4]) / 2 - s, (m.poly[p * 8 + 1] + m.poly[p * 8 + 5]) / 2 - s] : e !== undefined ? [(m.nx[m.from[e]] + m.nx[m.to[e]]) / 2 - s, (m.ny[m.from[e]] + m.ny[m.to[e]]) / 2 - s] : undefined
  }
  /** flies to a proposed site */
  visit(w: SiteInfo) { const at = this.data && this.look && this.place(this.look.map, w); if (at) this.land.go(...at) }
  spot = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xff2d7e, transparent: true, opacity: .6, side: THREE.DoubleSide, depthTest: false, depthWrite: false })); spotted: SiteInfo | undefined
  /** paints the plots and streets of the site it points out, visible through the buildings in front */
  point(m: Mapping, w: SiteInfo | undefined) {
    if (w === this.spotted) return
    this.spotted = w; this.spot.visible = !!w
    if (!w) return
    const s = this.shift, pts: number[] = [], at = (x: number, y: number) => { pts.push(x - s, Math.max(this.land.heightAt(x - s, y - s), 0) + 4, y - s) }
    const quad = (q: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) at(q[i][0], q[i][1]) }
    for (const p of w.plots) quad([0, 1, 2, 3].map(i => [m.poly[p * 8 + i * 2], m.poly[p * 8 + i * 2 + 1]]))
    for (const e of w.links) {
      // along the bends of the street, in pieces short enough to follow the ground
      for (let k = m.pathAt[e >> 1]; k + 1 < m.pathTo[e >> 1]; k++) {
        const ax = m.path[k * 2], ay = m.path[k * 2 + 1], dx = m.path[k * 2 + 2] - ax, dy = m.path[k * 2 + 3] - ay, l = Math.hypot(dx, dy) || 1, n = Math.ceil(l / 25), u = -dy / l * 7, v = dx / l * 7
        for (let i = 0; i < n; i++) { const x = ax + dx * i / n, y = ay + dy * i / n, X = ax + dx * (i + 1) / n, Y = ay + dy * (i + 1) / n; quad([[x + u, y + v], [X + u, Y + v], [X - u, Y - v], [x - u, y - v]]) }
      }
    }
    this.spot.geometry.dispose(); this.spot.geometry = new THREE.BufferGeometry(); this.spot.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.spot.renderOrder = 9; this.spot.frustumCulled = false
    if (!this.spot.parent) this.land.scene.add(this.spot)
  }
  /** stripes around land kept for the public: broken ones where it is only claimed, whole ones once the city owns it */
  fences = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })); fenced = ''
  fence(m: Mapping, held: Uint8Array) {
    const list = Array.from(held.keys()).filter(p => held[p]), key = list.map(p => p + ':' + held[p]).join()
    if (key === this.fenced) return
    this.fenced = key
    const s = this.shift, pos: number[] = [], col: number[] = [], idx: number[] = []
    for (const p of list) {
      const q = m.poly.subarray(p * 8, p * 8 + 8), { r, g, b } = this.hue(held[p] === 1 ? '#f4f1e6' : '#ff2d7e')
      for (let k = 0; k < 4; k++) {
        const x = q[k * 2], y = q[k * 2 + 1], dx = q[(k * 2 + 2) % 8] - x, dy = q[(k * 2 + 3) % 8] - y, l = Math.hypot(dx, dy) || 1, n = Math.ceil(l / 6), u = -dy / l * .9, v = dx / l * .9
        for (let i = 0; i < n; i += held[p] === 3 ? 1 : 2) {
          const o = pos.length / 3
          for (const [t, w] of [[i / n, 1], [(i + 1) / n, 1], [(i + 1) / n, -1], [i / n, -1]]) { const X = x + dx * t + u * w - s, Z = y + dy * t + v * w - s; pos.push(X, this.land.heightAt(X, Z) + .7, Z); col.push(r, g, b) }
          idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
        }
      }
    }
    this.fences.geometry.dispose()
    const g = this.fences.geometry = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere()
    if (!this.fences.parent) this.land.scene.add(this.fences)
  }
  framed = ''
  /** Letters stand over public buildings of the kind chosen in the layer of public services, or of a project looked at. Otherwise only over those that cannot be told by their shape yet, that are being built, or that are worn. */
  label({ map: m, view: v, city, tag, tile, plot, spot, kind }: Look) {
    this.tagged = 0; this.point(m, spot); this.fence(m, v.held)
    const s = this.shift, mid = (p: number) => [(m.poly[p * 8] + m.poly[p * 8 + 4]) / 2 - s, (m.poly[p * 8 + 1] + m.poly[p * 8 + 5]) / 2 - s]
    for (const f of city?.facilities ?? []) {
      if (kind === undefined ? f.ready && f.state >= .75 : kind >= 0 && kind !== f.kind) continue
      const [x, z] = mid(f.plots[0])
      this.sprite(this.glyph(LETTERS[f.kind], !f.ready ? '#4cc38a' : f.state < .75 ? '#e8893a' : '#2b303b', f.ready && f.state >= .75 ? '#ffffff' : '#10251a'), x, this.land.heightAt(x, z) + (f.kind === LANDMARK ? PRIDE[f.mark] : TALL[f.kind]) + 24, z)
    }
    for (const q of city?.proposals ?? []) if (kind === undefined || kind < 0 || kind === q.kind) for (const w of q.sites[q.pick].parts?.map(plots => ({ plots, links: [] })) ?? [q.sites[q.pick]]) { const at = this.place(m, w); if (at) { const [x, z] = at; this.sprite(this.glyph(LETTERS[q.kind], '#b3124f', '#ffffff'), x, this.land.heightAt(x, z) + 40, z) } }
    if (plot >= 0) { const [x, z] = mid(plot); this.sprite(this.glyph('▼', '#ffd84d', '#16181d'), x, this.land.heightAt(x, z) + Math.max(10, v.floors[plot] * FLOOR) + 22, z) }
    const T = m.tiles, sale = Array.from({ length: T * T }, (_, t) => t).filter(t => v.price[t] < Infinity), w = m.size / T
    for (const t of sale) {
      const x = (t % T + .5) * m.size / T - s, z = ((t / T | 0) + .5) * m.size / T - s
      this.sprite(this.glyph(tag(t), t === tile ? '#ffd84d' : '#16181dcc', t === tile ? '#16181d' : '#ffffff', true), x, Math.max(0, this.land.heightAt(x, z)) + 30, z)
    }
    v.barred.forEach((why, t) => {
      if (!why) return
      const x = (t % T + .5) * w - s, z = ((t / T | 0) + .5) * w - s
      this.sprite(this.glyph(tag(t), '#16181d66', '#e4e6eb', true), x, Math.max(0, this.land.heightAt(x, z)) + 30, z)
    })
    for (const old of this.tags.children.slice(this.tagged)) { this.unsign(old); this.tags.remove(old) }
    const key = sale.join() + '/' + tile
    if (key === this.framed && this.frames.children.length) return
    this.framed = key
    for (const f of this.frames.children) (f as THREE.Line).geometry.dispose()
    this.frames.clear()
    for (const t of sale) {
      const x = t % T * w - s, y = (t / T | 0) * w - s, rim = [[x, y], [x + w, y], [x + w, y + w], [x, y + w], [x, y]], pts: number[] = []
      for (let i = 0; i < 4; i++) for (let k = 0; k < 36; k++) {
        const px = rim[i][0] + (rim[i + 1][0] - rim[i][0]) * k / 36, pz = rim[i][1] + (rim[i + 1][1] - rim[i][1]) * k / 36
        pts.push(px, Math.max(this.land.heightAt(px, pz), this.surface(px, pz)) + (t === tile ? 7 : 5), pz)
      }
      pts.push(...pts.slice(0, 3))
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
      this.frames.add(new THREE.Line(g, t === tile ? this.chosen : this.offered))
    }
  }
  offered = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75 }); chosen = new THREE.LineBasicMaterial({ color: 0xffd84d })

  pick(cx: number, cy: number) {
    const g = this.land.pick(cx, cy), blocks = this.parts.flatMap(p => p.blocks)
    if (!this.look || !this.data) return
    // the ray still points where the ground was hit
    const hit = this.land.ray.intersectObjects(blocks.map(b => b.mesh), false)[0], eye = this.land.camera.position
    if (hit && (!g || hit.distance < g.distanceTo(eye))) this.onpick?.(hit.point.x + this.shift, hit.point.z + this.shift, blocks.find(b => b.mesh === hit.object)!.ids[hit.instanceId!])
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
  const { path: p } = m
  let best = 1e9
  for (let i = m.pathAt[e >> 1] + 1; i < m.pathTo[e >> 1]; i++) {
    const x0 = p[i * 2 - 2], y0 = p[i * 2 - 1], dx = p[i * 2] - x0, dy = p[i * 2 + 1] - y0, t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    best = Math.min(best, Math.hypot(x - x0 - dx * t, y - y0 - dy * t))
  }
  return best
}
