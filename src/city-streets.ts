/** The streets of the running city, drawn together by cells: which ones have changed, their junctions, and the ground cut away under them. */
import * as THREE from 'three/webgpu'
import { Block, rising } from './building-scene.ts'
import { LEVEL, LIFT, type Cuts, type Hole } from './city-buildings.ts'
import type { Mapping } from './city-scene.ts'
import { usual } from './junctions.ts'
import { Kit } from './kit.ts'
import { Course, junction, KINDS, profile, rank, type Arm, type Junction, type Point } from './lanes.ts'
import { outline, paveCorner, paveStreet, strips, type Corner, type Street } from './pave.ts'
import { within } from './yard.ts'

/** details appear within this distance in metres and stay up to the next */
const CLOSE = 220, LEAVE = 280
/** cells a side of a land tile */
const CELLS = 4

const SQUARE = 40, square = (x: number, z: number) => Math.floor(x / SQUARE) * 65536 + Math.floor(z / SQUARE)
const inside = (p: readonly Point[], x: number, z: number) => { let hit = false; for (let i = 0, k = p.length - 1; i < p.length; k = i++) if (p[i][1] > z !== p[k][1] > z && x < (p[k][0] - p[i][0]) * (z - p[i][1]) / (p[k][1] - p[i][1]) + p[i][0]) hit = !hit; return hit }

interface Cell { key: string; streets: Street[]; corners: Corner[]; holes: Hole[]; block?: Block }
/** what the streets depend on: which are built (2: a bridge in the making), how often widened, and where buses stop */
export interface Ways { built: Uint8Array; lanes: Uint8Array; stops: Set<number> }

export class CityStreets {
  group = new THREE.Group(); cells = new Map<number, Cell>(); private waiting = new Set<Cell>(); private mats = rising(LIFT, LEVEL); private last = ''
  /** the junctions by their number */
  corners = new Map<number, Corner>()
  private cuts: Cuts
  /** what streets and junctions cover, by squares of 40 m */
  private ground = new Map<number, Point[][]>()
  covers(x: number, z: number) { return this.ground.get(square(x, z))?.some(p => inside(p, x, z)) ?? false }
  constructor(cuts: Cuts) { this.cuts = cuts }

  /** `way`: the line of a street with its heights, in metres from the middle of the land, `shift` metres from the map's corner */
  update(m: Mapping, { built, lanes, stops }: Ways, way: (e: number) => number[][], shift: number) {
    // streets change a few times a year at most
    let sum = 0
    const mix = (x: number) => { sum = Math.imul(sum ^ x, 16777619) + 1 | 0 }
    for (let e = 0; e < m.links; e += 2) mix(built[e] + lanes[e] * 4 + m.pathTo[e >> 1] * 16)
    for (const n of stops) mix(n)
    for (const a of m.alleys) mix(Math.round(a[0] * 7 + a[1]))
    const now = `${m.links},${m.alleys.length},${stops.size},${sum}`
    if (now === this.last) return
    this.last = now
    const streets: Street[] = [], arms = new Map<number, [Arm, Street][]>()
    for (let e = 0; e < m.links; e += 2) if (built[e] === 1) {
      const pts = way(e), line = new Course(pts.map(p => [p[0], p[2]] as const)), major = m.major[e], times = lanes[e], plan = profile(major, times), rise = pts.map(p => p[1])
      const ends = [{ link: e, line, plan, major, times, angle: 0, s: 1 }, { link: e + 1, line: line.back(), plan, major, times, angle: 0, s: 1 }] as const, at: Junction[] = [], q: Street = { e, line, rise, plan, major, times, over: m.over[e], ends, at: at as unknown as Street['at'] }
      streets.push(q)
      for (const k of [0, 1]) { const n = (k ? m.to : m.from)[e], l = arms.get(n); if (l) l.push([ends[k], q]); else arms.set(n, [[ends[k], q]]) }
    }
    this.corners.clear()
    for (const [n, list] of arms) {
      const all = list.map(([a]) => a), rule = all.length < 3 ? 1 : usual(all.map(a => ({ rank: rank(a), major: a.major, times: a.times })), list.some(([, q]) => q.over > 0)), j = junction(m.nx[n] - shift, m.ny[n] - shift, all, KINDS[rule], true)
      // where a street only changes its width, it does so over a few metres
      if (all.length === 2 && (all[0].plan.kerb !== all[1].plan.kerb || all[0].plan.edge !== all[1].plan.edge)) for (const a of all) a.s = Math.max(a.s, Math.min(8, a.line.long * .4))
      for (const [a, q] of list) (q.at as unknown as Junction[])[a === q.ends[0] ? 0 : 1] = j
      const [a, q] = list[0]
      this.corners.set(n, { n, y: a === q.ends[0] ? q.rise[0] : q.rise[q.rise.length - 1], j, streets: new Map(list), stop: stops.has(n) })
    }
    this.ground.clear()
    for (const p of [...streets.flatMap(strips), ...Array.from(this.corners.values(), outline)]) {
      const xs = p.map(a => a[0]), zs = p.map(a => a[1])
      for (let x = Math.floor(Math.min(...xs) / SQUARE); x * SQUARE <= Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs) / SQUARE); z * SQUARE <= Math.max(...zs); z++) { const k = square(x * SQUARE, z * SQUARE), l = this.ground.get(k); if (l) l.push(p); else this.ground.set(k, [p]) }
    }
    const wide = m.size / m.tiles / CELLS, W = m.tiles * CELLS, cell = (x: number, z: number) => Math.max(0, Math.min(W - 1, (z + shift) / wide | 0)) * W + Math.max(0, Math.min(W - 1, (x + shift) / wide | 0))
    const next = new Map<number, { streets: Street[]; corners: Corner[] }>(), into = (c: number) => { let x = next.get(c); if (!x) next.set(c, x = { streets: [], corners: [] }); return x }
    for (const q of streets) { const [x, z] = q.line.spot(q.line.long / 2); into(cell(x, z)).streets.push(q) }
    for (const c of this.corners.values()) into(cell(c.j.x, c.j.y)).corners.push(c)
    for (const c of this.cells.keys()) if (!next.has(c)) next.set(c, { streets: [], corners: [] })
    const lanesAt = new Map<number, number[][]>(); for (const a of m.alleys) { const k = cell(a[0] - shift, a[1] - shift), l = lanesAt.get(k); if (l) l.push(a); else lanesAt.set(k, [a]) }
    for (const [k, { streets, corners }] of next) {
      // lanes of the cells around it may come out here
      const outs = [-W - 1, -W, -W + 1, -1, 0, 1, W - 1, W, W + 1].flatMap(d => lanesAt.get(k + d) ?? [])
      const key = [streets.map(q => [q.e, q.times, q.over, q.line.long.toFixed(1), ...q.ends.map(a => a.s.toFixed(1)), ...q.at.map(j => j.rule + j.arms.length)].join()).join(), corners.map(c => [c.n, c.j.rule, +c.stop, ...c.j.arms.map(a => `${a.link}:${a.times}:${a.s.toFixed(1)}`)].join()).join(), streets.map(q => q.at.map((_, i) => +stops.has((i ? m.to : m.from)[q.e]))).join(), outs.map(a => Math.round(a[0] + a[1] * 3)).join()].join('|')
      let c = this.cells.get(k)
      if (!c) this.cells.set(k, c = { key: '', streets: [], corners: [], holes: [] })
      if (c.key === key) continue
      c.key = key; c.streets = streets; c.corners = corners; this.waiting.add(c)
      const clear = (x: number, z: number) => outs.some(a => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([i, j]) => within(a, x + shift + i, z + shift + j)))
      this.plan.set(c, far => {
        const kit = new Kit(far)
        for (const q of streets) { kit.seed = q.e; paveStreet(q, kit, [stops.has(m.from[q.e]), stops.has(m.to[q.e])], clear) }
        for (const x of corners) paveCorner(x, kit)
        return [kit]
      })
    }
  }
  private plan = new Map<Cell, (far: boolean) => Kit[]>()
  private make(c: Cell) {
    this.waiting.delete(c)
    const old = c.block, hole = (p: Point[], seed: number): Hole => ({ poly: [], seed, street: true, yard: { edges: p.map((a, i) => { const b = p[(i + 1) % p.length]; return [a[0], a[1], b[0], b[1]] }) } })
    const holes = [...c.streets.flatMap(q => strips(q).map((p, i) => hole(p, -2 - q.e - i))), ...c.corners.map(x => hole(outline(x), -1e7 - x.n))]
    c.block = c.streets.length || c.corners.length ? new Block(this.plan.get(c)!, this.mats) : undefined
    if (c.block) { if (old?.near.visible) c.block.show(true); this.group.add(c.block.group) }
    if (old) { this.group.remove(old.group); old.dispose() }
    this.cuts.change(c.holes, holes); c.holes = holes
  }
  /** before each picture: makes a few cells, the nearest first, and shows details close by; returns whether anything new is to be seen */
  frame(eye: THREE.Vector3) {
    const start = performance.now(), far = (c: Cell) => { const [x, z] = c.streets[0]?.line.at[0] ?? [c.corners[0]?.j.x ?? 0, c.corners[0]?.j.y ?? 0]; return Math.hypot(x - eye.x, z - eye.z) }
    let moved = false
    if (this.waiting.size) for (const c of [...this.waiting].sort((a, b) => far(a) - far(b))) { this.make(c); moved = true; if (performance.now() - start > 8) break }
    let built = performance.now() - start > 6
    for (const { block: b } of this.cells.values()) if (b) {
      const out = Math.max(0, eye.distanceTo(b.middle) - b.radius), had = b.near.children.length > 0
      if (out < (b.near.visible ? LEAVE : CLOSE) && (had || !built)) { if (b.show(true)) built = moved = true } else b.show(false)
      if (had && out > CLOSE * 2) b.drop()
    }
    return moved
  }
  get busy() { return this.waiting.size }
  clear() { for (const c of this.cells.values()) c.block?.dispose(); this.group.clear(); this.cells.clear(); this.corners.clear(); this.ground.clear(); this.waiting.clear(); this.plan.clear(); this.last = '' }
}
