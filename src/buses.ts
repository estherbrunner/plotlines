import { MINUTE, type Sim } from './sim.ts'
import { Rng } from './rng.ts'

/** Stops along a line and back again. */
export interface Line { id: number; stops: number[]; opens: number; /** minutes between two buses it was planned with, at most */ plan: number; /** buses wanted and buses out, minutes from one to the next, and commuters who use it */ wanted: number; buses: number; every: number; riders: number }

/** worth: to its riders a month beyond their fares; net: to the city as a whole, costs taken off */
export interface Plan { stops: number[]; every: number; worth: number; riders: number; drivers: number; buses: number; net: number }
/** What a driver less is worth a month to those who still drive: in the rush, everybody behind waits for each car, so it is several times the delay each driver has themselves. */
const SPARED = 100

/** seats and standing room; a round trip carries most people one way only */
const ROOM = 80
/** minutes a bus stands at each stop, how much slower it drives than a car, and the longest walk to a stop */
const HALT = .5, SLOWER = 1.15, WALK = 8
/** minutes between two buses: on a quiet line, and on the busiest */
const RARE = 12, OFTEN = 2.5, PACES = [RARE, 7, 4]
/** the rush in the morning lasts this many hours; share of a line's passengers on its fullest stretch in the busier direction */
const RUSH = 2.3, FULLEST = .5
/** staff and other running costs a month for each bus: two shifts, seven days, and a workshop */
export const CREW = 3.6, BUS_RUNNING = 4500
/** price of a bus and of a stop */
export const BUS_COST = 4e5, STOP_COST = 6e4
/** buses at a depot of the usual size */
export const DEPOT_ROOM = 16
/** metres between two stops, at least and at most */
const APART = [300, 520]

export class Buses {
  sim: Sim; lines: Line[] = []; nextId = 1
  /** junctions with a stop; the two nearest to each junction and the walk there */
  stops: number[] = []; near: Int16Array; foot: Float32Array
  /** minutes from stop to stop, waiting included, and the lines taken; -1: none */
  ride = new Float32Array(0); first = new Int16Array(0); second = new Int16Array(0)

  constructor(sim: Sim) { this.sim = sim; const N = sim.map.nodes; this.near = new Int16Array(N * 2).fill(-1); this.foot = new Float32Array(N * 2) }

  get running() { return this.lines.filter(l => l.opens <= this.sim.month) }

  /** Minutes from door to door by bus, with one change at most. */
  min(a: number, b: number) {
    let best = Infinity
    if (!this.stops.length) return best
    const { near, foot, ride } = this, S = this.stops.length
    for (let i = a * 2; i < a * 2 + 2; i++) if (near[i] >= 0) for (let j = b * 2; j < b * 2 + 2; j++) if (near[j] >= 0) { const x = foot[i] + ride[near[i] * S + near[j]] + foot[j]; if (x < best) best = x }
    return best
  }
  /** adds a commuter to the lines they take */
  board(a: number, b: number, on: Float64Array) {
    const { near, foot, ride } = this, S = this.stops.length
    let best = Infinity, k = -1
    for (let i = a * 2; i < a * 2 + 2; i++) if (near[i] >= 0) for (let j = b * 2; j < b * 2 + 2; j++) if (near[j] >= 0) { const x = foot[i] + ride[near[i] * S + near[j]] + foot[j]; if (x < best) { best = x; k = near[i] * S + near[j] } }
    if (k < 0) return
    if (this.first[k] >= 0) on[this.first[k]]++
    if (this.second[k] >= 0) on[this.second[k]]++
  }
  /** minutes a bus needs from one end to the other */
  length(stops: number[]) { const { map: m, traffic: t } = this.sim; let x = 0; for (let i = 1; i < stops.length; i++) x += t.time[stops[i] * m.nodes + stops[i - 1]] / 60 * SLOWER + HALT; return x }
  /** the streets a line runs along */
  way(stops: number[]) {
    const { map: m, traffic: t } = this.sim, out: number[] = []
    for (let i = 1; i < stops.length; i++) for (let n = stops[i - 1], k = 0; n !== stops[i] && k < 400; k++) { const e = t.next[stops[i] * m.nodes + n]; if (e < 0) break; if (!out.includes(e & ~1)) out.push(e & ~1); n = m.to[e] }
    return out
  }

  /** How many buses each line gets, and how long everybody rides: in the same jams as the cars. `room`: buses the depots hold; `service`: how often they should run, 1 = as usual; `staffed`: share of the drivers needed. */
  step(room: number, service: number, staffed: number) {
    const { sim } = this, { map: m, traffic: t, month } = sim, lines = this.running, N = m.nodes
    if (!lines.length) { this.stops = []; return }
    if (this.ride.length) {
      const on = new Float64Array(lines.length)
      for (let i = 0; i < sim.pTop; i++) if (sim.pBus[i] && sim.pHh[i] >= 0 && sim.pFirm[i] >= 0 && sim.hUnit[sim.pHh[i]] >= 0) this.board(sim.node(sim.hUnit[sim.pHh[i]]), sim.fNode[sim.pFirm[i]], on)
      lines.forEach((l, i) => { l.riders += (on[i] - l.riders) * .3 })
    }
    const rush = (l: Line) => l.riders / RUSH * FULLEST
    for (const l of lines) l.wanted = Math.max(1, Math.ceil(2 * this.length(l.stops) / Math.max(OFTEN, Math.min(l.plan / service, 60 * ROOM * .8 / Math.max(1, rush(l))))))
    const share = Math.min(1, room / lines.reduce((s, l) => s + l.wanted, 0)) * staffed
    this.stops = [...new Set(lines.flatMap(l => l.stops))]
    const S = this.stops.length, index = new Map(this.stops.map((n, i) => [n, i])), one = new Float32Array(S * S).fill(1e9)
    this.first = new Int16Array(S * S).fill(-1); this.second = new Int16Array(S * S).fill(-1)
    lines.forEach((l, i) => {
      l.buses = Math.max(.5, l.wanted * share); l.every = 2 * this.length(l.stops) / l.buses
      // on a full bus some have to wait for the next one
      const wait = l.every / 2 * Math.max(1, rush(l) * l.every / 60 / ROOM), k = l.stops.map(n => index.get(n)!)
      for (const back of [false, true]) {
        const way = back ? [...l.stops].reverse() : l.stops, at = back ? [...k].reverse() : k
        for (let a = 0; a < way.length; a++) for (let b = a + 1, x = wait; b < way.length; b++) {
          x += t.time[way[b] * N + way[b - 1]] / 60 * SLOWER + HALT
          if (x < one[at[a] * S + at[b]]) { one[at[a] * S + at[b]] = x; this.first[at[a] * S + at[b]] = i }
        }
      }
    })
    const ride = this.ride = one.slice(), first = this.first.slice()
    for (let c = 0; c < S; c++) for (let a = 0; a < S; a++) { const x = one[a * S + c]; if (x < 1e9) for (let b = 0; b < S; b++) { const y = x + one[c * S + b]; if (y < ride[a * S + b] && a !== b) { ride[a * S + b] = y; this.first[a * S + b] = first[a * S + c]; this.second[a * S + b] = first[c * S + b] } } }
    this.near.fill(-1)
    for (let n = 0; n < N; n++) if (sim.nodeOpen[n]) {
      let a = -1, b = -1, x = WALK, y = WALK
      for (let i = 0; i < S; i++) { const w = sim.walkMin(n, this.stops[i]); if (w < x) { b = a; y = x; a = i; x = w } else if (w < y) { b = i; y = w } }
      this.near[n * 2] = a; this.near[n * 2 + 1] = b; this.foot[n * 2] = x; this.foot[n * 2 + 1] = y
    }
  }
  /** the buses of a day join the traffic, from six in the morning until ten at night */
  drive() {
    const { sim } = this, { map: m, traffic: t } = sim, N = m.nodes
    for (const l of this.running) for (const way of [l.stops, [...l.stops].reverse()]) for (let at = 21600 + l.id * 97 % 300; at < 79200; at += l.every * 60) {
      let x = at
      for (let i = 1; i < way.length; i++) { t.add(way[i - 1], way[i], x | 0); x += t.time[way[i] * N + way[i - 1]] * SLOWER + HALT * 60 }
    }
  }
  get legs() { return this.running.reduce((s, l) => s + 2 * l.stops.length * Math.ceil(960 / l.every + 1), 0) }

  /** stops along the way from one junction to another: at both ends, and in between where the busiest streets cross */
  along(ends: number[]) {
    const { map: m, traffic: t, nodeOpen } = this.sim, path = [ends[0]]
    for (let i = 1; i < ends.length; i++) for (let n = ends[i - 1], k = 0; n !== ends[i] && k < 400; k++) { const e = t.next[ends[i] * m.nodes + n]; if (e < 0) return; n = m.to[e]; if (!nodeOpen[n] || path.includes(n)) return; path.push(n) }
    const far = [0], busy = (n: number) => { let arms = 0, x = 0; for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) if (t.built[m.inLink[j]]) { arms++; x += t.flow[m.inLink[j]] } return arms > 2 ? x + 1 : x * .2 }
    for (let i = 1; i < path.length; i++) far.push(far[i - 1] + Math.hypot(m.nx[path[i]] - m.nx[path[i - 1]], m.ny[path[i]] - m.ny[path[i - 1]]))
    const end = far[far.length - 1], stops = [path[0]]
    for (let i = 0; end - far[i] > APART[1];) {
      let pick = -1, most = -1
      const fits = (j: number) => far[j] - far[i] >= APART[0] && end - far[j] >= APART[0] * .8
      for (let j = i + 1; j < path.length && far[j] - far[i] <= APART[1]; j++) if (fits(j) && busy(path[j]) > most) { most = busy(path[j]); pick = j }
      // no crossing on a long bridge: the next one after it
      for (let j = i + 1; pick < 0 && j < path.length; j++) if (fits(j)) pick = j
      if (pick < 0) break
      stops.push(path[i = pick])
    }
    stops.push(path[path.length - 1])
    return stops
  }

  /** The line that would do most for people on their way to work, judged by a sample of them: between where some live and others work, often by way of the busiest crossing. A bus every few minutes costs more, but finds more riders. `cost`: of one bus a month */
  plan(salt: number, cost: number): Plan | undefined {
    const { sim } = this, { map: m, traffic: t } = sim, N = m.nodes, step = Math.max(1, sim.pTop / 2500 | 0), r = new Rng(sim.o.seed, salt, sim.month, 95), { fare } = sim.policy
    const from: number[] = [], to: number[] = [], now: number[] = [], car: number[] = []
    for (let i = r.int(step); i < sim.pTop; i += step) {
      const h = sim.pHh[i], f = sim.pFirm[i]
      if (h < 0 || f < 0 || sim.hUnit[h] < 0 || sim.pMin[i] < 6) continue
      from.push(sim.node(sim.hUnit[h])); to.push(sim.fNode[f]); now.push(sim.pMin[i]); car.push(sim.pCar[i])
    }
    if (from.length < 30) return
    let hub = m.centre, most = 0
    for (let n = 0; n < N; n++) if (sim.nodeOpen[n]) { let x = 0; for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) x += t.flow[m.inLink[j]]; if (x > most) { most = x; hub = n } }
    const apart = (a: number, b: number) => Math.hypot(m.nx[a] - m.nx[b], m.ny[a] - m.ny[b]), any = () => r.next() < .5 ? from[r.int(from.length)] : to[r.int(to.length)]
    let best: Plan | undefined
    for (let c = 0; c < 90; c++) {
      const a = any(), b = any(), d = apart(a, b), way = c % 3 ? [a, hub, b] : [a, b]
      if (d < 1200 || a === hub || b === hub || c % 3 && apart(a, hub) + apart(hub, b) > d * 1.5) continue
      const stops = this.along(way)
      if (!stops || stops.length < 4 || stops.length > 14) continue
      const at = [0]
      for (let i = 1; i < stops.length; i++) at.push(at[i - 1] + t.time[stops[i] * N + stops[i - 1]] / 60 * SLOWER + HALT)
      const near = new Map<number, [number, number]>(), nearest = (n: number) => { let x = near.get(n); if (!x) { x = [-1, WALK]; stops.forEach((s, i) => { const w = sim.walkMin(n, s); if (w < x![1]) x = [i, w] }); near.set(n, x) } return x }
      const on: number[] = [], rest: number[] = []
      for (let i = 0; i < from.length; i++) {
        const [p, u] = nearest(from[i]), [q, v] = nearest(to[i])
        if (p < 0 || q < 0 || p === q) continue
        // drivers save the fuel and the charge, but hardly anybody sells the car
        const x = (now[i] - u - v - Math.abs(at[p] - at[q])) * MINUTE - fare + (car[i] ? sim.drive(now[i]) : 0)
        if (x > 0) { on.push(i); rest.push(x) }
      }
      for (const every of PACES) {
        let worth = 0, riders = 0, drivers = 0
        for (let k = 0; k < on.length; k++) { const x = rest[k] - every / 2 * MINUTE; if (x > 0) { worth += x * step; riders += step; drivers += car[on[k]] * step } }
        const buses = Math.ceil(2 * at[at.length - 1] / Math.max(OFTEN, Math.min(every, 60 * ROOM * .8 / Math.max(1, riders / RUSH * FULLEST))))
        const net = (worth + drivers * SPARED) * sim.level + riders * fare - buses * cost
        if (riders && net > (best?.net ?? -Infinity)) best = { stops, every, worth, riders, drivers, buses, net }
      }
    }
    return best
  }
  open(stops: number[], opens: number, plan = RARE) { const l: Line = { id: this.nextId++, stops, opens, plan, wanted: 1, buses: 1, every: RARE, riders: 0 }; this.lines.push(l); return l }
}
