import { MINUTE, type Sim } from './sim.ts'
import { Rng } from './rng.ts'
import { BUSWAY, TUNE } from './junctions.ts'

/** Stops along a line and back again. */
export interface Line { id: number; /** 0 bus, 1 tram, 2 metro */ mode?: number; stops: number[]; opens: number; /** minutes between two buses it was planned with, at most */ plan: number; /** buses wanted and buses out, minutes from one to the next, and commuters who use it */ wanted: number; buses: number; every: number; riders: number }

/** worth: to its riders a month beyond their fares; net: to the city as a whole, costs taken off */
export interface Plan { mode?: number; stops: number[]; every: number; worth: number; riders: number; drivers: number; buses: number; net: number }
/** What a driver less is worth a month to those who still drive: in the rush, everybody behind waits for each car, so it is several times the delay each driver has themselves. */
export const SPARED = 100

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
/** What trams and metros do otherwise (T113, exploration; costs are guesses). track: price of a metre; apart: metres between two stops; crew and running for each train */
export interface Mode { name: string; room: number; halt: number; slower: number; often: number; apart: [number, number]; most: number; track: number; stop: number; train: number; crew: number; running: number }
export const MODES: Mode[] = [
  { name: 'Bus', room: ROOM, halt: HALT, slower: SLOWER, often: OFTEN, apart: [300, 520], most: 14, track: 0, stop: STOP_COST, train: BUS_COST, crew: CREW, running: BUS_RUNNING },
  { name: 'Tram', room: 220, halt: .4, slower: 1.15, often: 3, apart: [350, 600], most: 16, track: 12000, stop: 3e5, train: 4e6, crew: 4.2, running: 12000 },
  { name: 'Metro', room: 700, halt: .6, slower: 1, often: 2, apart: [650, 1200], most: 16, track: 110000, stop: 2e7, train: 1.2e7, crew: 7, running: 40000 },
]

export class Buses {
  sim: Sim; lines: Line[] = []; nextId = 1
  /** junctions with a stop; the two nearest to each junction and the walk there */
  stops: number[] = []; near: Int16Array; foot: Float32Array
  /** minutes from stop to stop, waiting included, and the lines taken; -1: none */
  /** the nearest stop of a tram or metro, plus one, and the walk there; 0: none */
  rail: Int16Array; railFoot: Float32Array
  ride = new Float32Array(0); first = new Int16Array(0); second = new Int16Array(0)

  constructor(sim: Sim) { this.sim = sim; const N = sim.map.nodes; this.near = new Int16Array(N * 2).fill(-1); this.foot = new Float32Array(N * 2); this.rail = new Int16Array(N); this.railFoot = new Float32Array(N) }

  get running() { return this.lines.filter(l => l.opens <= this.sim.month) }

  /** the stops to choose from at a junction: the two nearest and the nearest with a track */
  private stopAt(n: number, i: number) { return i < 2 ? this.near[n * 2 + i] : this.rail[n] - 1 }
  private footTo(n: number, i: number) { return i < 2 ? this.foot[n * 2 + i] : this.railFoot[n] }
  /** Minutes from door to door by bus, with one change at most. */
  min(a: number, b: number) {
    let best = Infinity
    if (!this.stops.length) return best
    const { ride } = this, S = this.stops.length
    for (let i = 0; i < 3; i++) { const p = this.stopAt(a, i); if (p >= 0) for (let j = 0; j < 3; j++) { const q = this.stopAt(b, j); if (q >= 0) { const x = this.footTo(a, i) + ride[p * S + q] + this.footTo(b, j); if (x < best) best = x } } }
    return best
  }
  /** adds a commuter to the lines they take */
  board(a: number, b: number, on: Float64Array) {
    const { ride } = this, S = this.stops.length
    let best = Infinity, k = -1
    for (let i = 0; i < 3; i++) { const p = this.stopAt(a, i); if (p >= 0) for (let j = 0; j < 3; j++) { const q = this.stopAt(b, j); if (q >= 0) { const x = this.footTo(a, i) + ride[p * S + q] + this.footTo(b, j); if (x < best) { best = x; k = p * S + q } } } }
    if (k < 0) return
    if (this.first[k] >= 0) on[this.first[k]]++
    if (this.second[k] >= 0) on[this.second[k]]++
  }
  /** minutes by bus from one stop to the next: in the same jams as the cars, except where there is a bus lane */
  leg(a: number, b: number, mode = 0) {
    const { map: m, traffic: t } = this.sim
    if (mode === 2) return Math.hypot(m.nx[a] - m.nx[b], m.ny[a] - m.ny[b]) * 1.1 / 14 / 60 + .4
    let x = 0
    for (let n = a, k = 0; n !== b; k++) { const e = t.next[b * m.nodes + n]; if (e < 0 || k > 400) return t.time[b * m.nodes + a] / 60; x += mode || TUNE.busways && m.major[e] || BUSWAY[m.major[e]][t.lanes[e]] ? Math.min(t.T[e], t.free[e]) : t.T[e]; n = m.to[e] }
    return x / 60
  }
  /** minutes a bus needs from one end to the other */
  length(stops: number[], mode = 0) { const { slower, halt } = MODES[mode]; let x = 0; for (let i = 1; i < stops.length; i++) x += this.leg(stops[i - 1], stops[i], mode) * slower + halt; return x }
  /** the links from stop to stop, in the direction of travel */
  private links(a: number, b: number) { const { map: m, traffic: t } = this.sim, out: number[] = []; for (let n = a; n !== b && out.length < 400;) { const e = t.next[b * m.nodes + n]; if (e < 0) break; out.push(e); n = m.to[e] } return out }
  /** Who rides along each link to work, and whom a faster bus could win over: how many minutes it would have to gain on their way, and the links on it. Both from a sample; each stands for `step` people. */
  demand(): { load: Float64Array; drivers: { lack: number; links: number[] }[]; step: number } {
    const { sim, ride, first, second } = this, { map: m } = sim, S = this.stops.length, lines = this.running, load = new Float64Array(m.links), drivers: { lack: number; links: number[] }[] = [], known = new Map<number, number[]>(), legs = new Map<number, number[]>()
    const step = Math.max(1, sim.pTop / 12000 | 0)
    const along = (l: Line, a: number, b: number) => { const i = l.stops.indexOf(a), j = l.stops.indexOf(b), out: number[] = []; if (i < 0 || j < 0 || l.mode) return out; for (let k = i, d = j > i ? 1 : -1; k !== j; k += d) { const key = l.stops[k] * m.nodes + l.stops[k + d]; let x = legs.get(key); if (!x) legs.set(key, x = this.links(l.stops[k], l.stops[k + d])); out.push(...x) } return out }
    const way = (p: number, q: number) => {
      const key = p * S + q; let x = known.get(key); if (x) return x
      const l = lines[first[key]], k = lines[second[key]], a = this.stops[p], b = this.stops[q]
      if (!l) x = []; else if (!k) x = along(l, a, b)
      else { let at = -1, least = Infinity; for (const s of l.stops) if (k.stops.includes(s)) { const c = this.stops.indexOf(s), y = ride[p * S + c] + ride[c * S + q]; if (y < least) { least = y; at = s } } x = at < 0 ? [] : [...along(l, a, at), ...along(k, at, b)] }
      known.set(key, x); return x
    }
    if (S && ride.length === S * S) for (let i = sim.month % step; i < sim.pTop; i += step) {
      const h = sim.pHh[i], f = sim.pFirm[i]
      if (h < 0 || f < 0 || sim.hUnit[h] < 0 || !sim.pBus[i] && !sim.pCar[i]) continue
      const a = sim.node(sim.hUnit[h]), b = sim.fNode[f]
      let best = Infinity, p = -1, q = -1
      for (let u = 0; u < 3; u++) { const c = this.stopAt(a, u); if (c >= 0) for (let v = 0; v < 3; v++) { const d = this.stopAt(b, v); if (d >= 0 && d !== c) { const x = this.footTo(a, u) + ride[c * S + d] + this.footTo(b, v); if (x < best) { best = x; p = c; q = d } } } }
      if (p < 0 || best > 1e8) continue
      if (sim.pBus[i]) for (const e of way(p, q)) load[e] += step
      else { const c = sim.pMin[i], lack = best - c - (sim.drive(c) - sim.policy.fare) / MINUTE; if (lack < 15) drivers.push({ lack: Math.max(0, lack), links: way(p, q) }) }
    }
    return { load, drivers, step }
  }
  /** seconds a bus stands in jams on link e */
  stuck(e: number) { const { map: m, traffic: t } = this.sim; return BUSWAY[m.major[e]][t.lanes[e]] ? 0 : Math.max(0, t.T[e] - t.free[e]) * SLOWER }
  /** the streets a line runs along */
  way(stops: number[]) {
    const { map: m, traffic: t } = this.sim, out: number[] = []
    for (let i = 1; i < stops.length; i++) for (let n = stops[i - 1], k = 0; n !== stops[i] && k < 400; k++) { const e = t.next[stops[i] * m.nodes + n]; if (e < 0) break; if (!out.includes(e & ~1)) out.push(e & ~1); n = m.to[e] }
    return out
  }

  /** How many buses each line gets, and how long everybody rides: in the same jams as the cars. `room`: buses the depots hold; `service`: how often they should run, 1 = as usual; `staffed`: share of the drivers needed. */
  step(room: number, service: number, staffed: number) {
    const { sim } = this, { map: m, traffic: t, month } = sim, lines = this.running, N = m.nodes
    if (month % 3 === 0 || !lines.length) { t.served.fill(0); for (const l of lines) if (!l.mode) for (const e of this.way(l.stops)) t.served[e] = t.served[e ^ 1] = 1 }
    if (!lines.length) { this.stops = []; return }
    if (this.ride.length) {
      const on = new Float64Array(lines.length)
      for (let i = 0; i < sim.pTop; i++) if (sim.pBus[i] && sim.pHh[i] >= 0 && sim.pFirm[i] >= 0 && sim.hUnit[sim.pHh[i]] >= 0) this.board(sim.node(sim.hUnit[sim.pHh[i]]), sim.fNode[sim.pFirm[i]], on)
      lines.forEach((l, i) => { l.riders += (on[i] - l.riders) * .3 })
    }
    const rush = (l: Line) => l.riders / RUSH * FULLEST
    for (const l of lines) l.wanted = Math.max(1, Math.ceil(2 * this.length(l.stops, l.mode) / Math.max(MODES[l.mode ?? 0].often, Math.min(l.plan / service, 60 * MODES[l.mode ?? 0].room * .8 / Math.max(1, rush(l))))))
    const share = Math.min(1, room / lines.reduce((s, l) => s + (l.mode ? 0 : l.wanted), 1e-9)) * staffed
    this.stops = [...new Set(lines.flatMap(l => l.stops))]
    const S = this.stops.length, index = new Map(this.stops.map((n, i) => [n, i])), one = new Float32Array(S * S).fill(1e9)
    this.first = new Int16Array(S * S).fill(-1); this.second = new Int16Array(S * S).fill(-1)
    lines.forEach((l, i) => {
      const mode = l.mode ?? 0, { room: seats, slower, halt } = MODES[mode]
      l.buses = mode ? l.wanted : Math.max(.5, l.wanted * share); l.every = 2 * this.length(l.stops, mode) / l.buses
      // on a full bus some have to wait for the next one
      const wait = l.every / 2 * Math.max(1, rush(l) * l.every / 60 / seats) + (mode === 2 ? 1.5 : 0), k = l.stops.map(n => index.get(n)!)
      for (const back of [false, true]) {
        const way = back ? [...l.stops].reverse() : l.stops, at = back ? [...k].reverse() : k
        for (let a = 0; a < way.length; a++) for (let b = a + 1, x = wait; b < way.length; b++) {
          x += this.leg(way[b - 1], way[b], mode) * slower + halt
          if (x < one[at[a] * S + at[b]]) { one[at[a] * S + at[b]] = x; this.first[at[a] * S + at[b]] = i }
        }
      }
    })
    const ride = this.ride = one.slice(), first = this.first.slice()
    for (let c = 0; c < S; c++) for (let a = 0; a < S; a++) { const x = one[a * S + c]; if (x < 1e9) for (let b = 0; b < S; b++) { const y = x + one[c * S + b]; if (y < ride[a * S + b] && a !== b) { ride[a * S + b] = y; this.first[a * S + b] = first[a * S + c]; this.second[a * S + b] = first[c * S + b] } } }
    this.near.fill(-1); this.rail.fill(0)
    const track = new Set(lines.flatMap(l => l.mode ? l.stops : []))
    for (let n = 0; n < N; n++) if (sim.nodeOpen[n]) {
      let a = -1, b = -1, x = WALK, y = WALK, z = WALK * 1.5
      for (let i = 0; i < S; i++) { const w = sim.walkMin(n, this.stops[i]); if (w < z && track.has(this.stops[i])) { z = w; this.rail[n] = i + 1; this.railFoot[n] = w } if (w < x) { b = a; y = x; a = i; x = w } else if (w < y) { b = i; y = w } }
      this.near[n * 2] = a; this.near[n * 2 + 1] = b; this.foot[n * 2] = x; this.foot[n * 2 + 1] = y
    }
  }
  /** the buses of a day join the traffic, from six in the morning until ten at night */
  drive() {
    const { sim } = this, { map: m, traffic: t } = sim, N = m.nodes
    for (const l of this.running) if (!l.mode) for (const way of [l.stops, [...l.stops].reverse()]) for (let at = 21600 + l.id * 97 % 300; at < 79200; at += l.every * 60) {
      let x = at
      for (let i = 1; i < way.length; i++) { t.add(way[i - 1], way[i], x | 0, 1); x += t.time[way[i] * N + way[i - 1]] * SLOWER + HALT * 60 }
    }
  }
  get legs() { return this.running.reduce((s, l) => s + 2 * l.stops.length * Math.ceil(960 / l.every + 1), 0) }

  /** stops along the way from one junction to another: at both ends, and in between where the busiest streets cross */
  along(ends: number[], APART: readonly number[] = MODES[0].apart) {
    const { map: m, traffic: t, nodeOpen } = this.sim, path = [ends[0]]
    for (let i = 1; i < ends.length; i++) for (let n = ends[i - 1], k = 0; n !== ends[i] && k < 400; k++) { const e = t.next[ends[i] * m.nodes + n]; if (e < 0) return; n = m.to[e]; if (!nodeOpen[n] || path.includes(n)) return; path.push(n) }
    const far = [0], busy = (n: number) => { let arms = 0, x = 0; for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) if (t.built[m.inLink[j]]) { arms++; x += t.flow[m.inLink[j]] } if (this.stops.includes(n)) x *= 2; return arms > 2 ? x + 1 : x * .2 }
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
  plan(salt: number, cost: number, mode = 0): Plan | undefined {
    const M = MODES[mode]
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
      const stops = this.along(way, M.apart)
      if (!stops || stops.length < 4 || stops.length > M.most) continue
      const at = [0]
      for (let i = 1; i < stops.length; i++) at.push(at[i - 1] + this.leg(stops[i - 1], stops[i], mode) * M.slower + M.halt)
      const near = new Map<number, [number, number]>(), nearest = (n: number) => { let x = near.get(n); if (!x) { x = [-1, mode ? WALK * 1.5 : WALK]; stops.forEach((s, i) => { const w = sim.walkMin(n, s); if (w < x![1]) x = [i, w] }); near.set(n, x) } return x }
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
        for (let k = 0; k < on.length; k++) { const x = rest[k] - (every / 2 + (mode === 2 ? 1.5 : 0)) * MINUTE; if (x > 0) { worth += x * step; riders += step; drivers += car[on[k]] * step } }
        const buses = Math.ceil(2 * at[at.length - 1] / Math.max(M.often, Math.min(every, 60 * M.room * .8 / Math.max(1, riders / RUSH * FULLEST))))
        const net = (worth + drivers * SPARED) * sim.level + riders * fare - buses * cost
        if (riders && net > (best?.net ?? -Infinity)) best = { mode, stops, every, worth, riders, drivers, buses, net }
      }
    }
    return best
  }
  open(stops: number[], opens: number, plan = RARE, mode = 0) { const l: Line = { id: this.nextId++, mode, stops, opens, plan, wanted: 1, buses: 1, every: RARE, riders: 0 }; this.lines.push(l); return l }
}
