import type { Sim } from './sim.ts'
import { Rng } from './rng.ts'

export interface Kind {
  id: 'police' | 'fire' | 'school' | 'hospital' | 'water' | 'power'; name: string; plots: number
  /** residents a full-size facility can serve, its price, staff and running costs (energy, material) per 1,000 residents */
  capacity: number; cost: number; staff: number; running: number
  /** how far it reaches at full quality; fades to nothing at twice that */
  reach: number; by: 'minutes' | 'metres'
  /** effect on well-being next door, fading to nothing at `radius` metres */
  effect: number; radius: number
  /** how much households care */
  weight: number
}
export const KINDS: Kind[] = [
  { id: 'police', name: 'Police station', plots: 1, capacity: 15000, cost: 14e6, staff: 3, running: 4000, reach: 4, by: 'minutes', effect: .03, radius: 400, weight: .08 },
  { id: 'fire', name: 'Fire station', plots: 1, capacity: 15000, cost: 12e6, staff: 2, running: 3000, reach: 3, by: 'minutes', effect: -.05, radius: 200, weight: .06 },
  { id: 'school', name: 'School', plots: 2, capacity: 5000, cost: 20e6, staff: 14, running: 6000, reach: 900, by: 'metres', effect: .04, radius: 500, weight: .05 },
  { id: 'hospital', name: 'Hospital', plots: 3, capacity: 40000, cost: 80e6, staff: 18, running: 20000, reach: 7, by: 'minutes', effect: -.06, radius: 250, weight: .1 },
  { id: 'water', name: 'Waterworks', plots: 2, capacity: 40000, cost: 36e6, staff: 1.5, running: 6000, reach: 3000, by: 'metres', effect: -.05, radius: 250, weight: .25 },
  { id: 'power', name: 'Power plant', plots: 3, capacity: 50000, cost: 90e6, staff: 1.5, running: 14000, reach: 5000, by: 'metres', effect: -.35, radius: 700, weight: .25 },
]
const K = KINDS.length, SCHOOL = 2, HOSPITAL = 3
/** below this quality a home counts as not covered */
export const COVERED = .3
const SMALL = .4, SMALL_COST = .5, BUILD_MONTHS = 18, UPKEEP = .02 / 12

export interface Facility { kind: number; plots: number[]; node: number; size: number; firm: number; opens: number; load: number; quality: number; cost: number }
export interface Site { plots: number[]; node: number; size: number; land: number; price: number; monthly: number; gain: number }
export interface Proposal { id: number; kind: number; month: number; far: number; pop: number; cap: number; best: Site; cheap: Site | null }

/** Public facilities, who they cover, and what the city's executive proposes to build next. */
export class Services {
  sim: Sim; list: Facility[] = []; proposals: Proposal[] = []
  /** quality per kind and junction at [kind * nodes + node], and effects of streets and facilities on the homes there */
  cover: Float32Array; ext: Float32Array
  residents: Float64Array; without: Uint8Array; running = 0; retry = new Float64Array(K); nextId = 1; mean = new Float64Array(K).fill(1); uncovered = 0
  log: { month: number; text: string }[] = []

  constructor(sim: Sim) {
    this.sim = sim
    const N = sim.map.nodes
    this.cover = new Float32Array(K * N).fill(1); this.ext = new Float32Array(N); this.residents = new Float64Array(N); this.without = new Uint8Array(N)
  }

  /** from the facility to the homes it serves */
  distance(k: number, from: number, to: number) {
    const { map: m, traffic: t } = this.sim
    return KINDS[k].by === 'metres' ? Math.hypot(m.nx[from] - m.nx[to], m.ny[from] - m.ny[to]) : t.time[to * m.nodes + from] / 60
  }
  fade(k: number, d: number) { const x = 2 - d / KINDS[k].reach; return x > 1 ? 1 : x < 0 ? 0 : x }

  /** the founders leave one set of facilities that fits the first residents */
  found() {
    const { sim } = this, { map: m } = sim
    for (let p = 0; p < m.plots; p++) if (sim.bCls[p] >= 0 && sim.bCls[p] < 4) this.residents[m.pnode[p]] += sim.bUnits[p] * 2.1
    this.cover.fill(0)
    for (let k = 0; k < K; k++) {
      const n = Math.max(1, Math.ceil(sim.o.people * 1.1 / KINDS[k].capacity))
      for (let i = 0; i < n; i++) {
        const s = this.search(k, 1, 100 + i, true)
        if (s) this.build(k, s, true)
        this.assign(k)
      }
    }
  }

  step() {
    const { sim } = this, { map: m, month } = sim
    this.residents.fill(0)
    for (let h = 0; h < sim.hTop; h++) if (sim.hUnit[h] >= 0 && sim.hSize[h]) this.residents[sim.node(sim.hUnit[h])] += sim.hSize[h]
    // staff start training half a year before the doors open
    for (const f of this.list) if (f.opens === month + 6 && f.firm < 0) this.staffed(f)
    for (const f of this.list) if (f.opens === month && month) {
      for (const p of f.plots) sim.bBusy[p] = 0
      f.quality = .7; this.log.push({ month, text: `${KINDS[f.kind].name} opened` })
    }
    for (let k = 0; k < K; k++) this.assign(k)
    for (let n = 0; n < m.nodes; n++) {
      let c = 0
      for (let k = 0; k < K; k++) if (this.cover[k * m.nodes + n] < COVERED) c = 1
      this.without[n] = c ? Math.min(99, this.without[n] + 1) : 0
    }
    this.surroundings()
    if (month >= 24 && month % 3 === 0) for (let k = 0; k < K; k++) this.propose(k)
    this.decide()
  }

  staffed(f: Facility) {
    f.firm = this.sim.newFirm(3, new Rng(this.sim.o.seed, this.nextId++, this.sim.month, 81), -1, 0); this.sim.fNode[f.firm] = f.node; if (this.sim.o.trades) this.sim.fTrade[f.firm] = [0, 0, 3, 2, 1, 1][f.kind]
    this.sim.fTarget[f.firm] = this.sim.month ? 4 : KINDS[f.kind].staff * KINDS[f.kind].capacity * f.size * .4 / 1000 + 2
  }

  /** everyone uses the nearest facility, unless it is much busier than the next one */
  assign(k: number) {
    const { sim } = this, { map: m } = sim, N = m.nodes, on = this.list.filter(f => f.kind === k && f.opens <= sim.month), kind = KINDS[k]
    const pick = new Int32Array(N).fill(-1), crowd = on.map(() => 1), o = k * N
    let load = on.map(() => 0)
    for (let round = 0; round < 4 && on.length; round++) {
      load = on.map(() => 0)
      for (let n = 0; n < N; n++) {
        if (!sim.nodeOpen[n]) continue
        let best = 1e18
        for (let i = 0; i < on.length; i++) { const d = (this.distance(k, on[i].node, n) + kind.reach * .1) * crowd[i]; if (d < best) { best = d; pick[n] = i } }
        load[pick[n]] += this.residents[n]
      }
      for (let i = 0; i < on.length; i++) crowd[i] *= Math.sqrt(Math.max(.5, Math.min(2, load[i] / (kind.capacity * on[i].size))) + .3)
    }
    on.forEach((f, i) => {
      f.load = load[i]
      const cap = kind.capacity * f.size, need = kind.staff * Math.min(cap, Math.max(load[i], cap * .15)) / 1000
      const staff = f.firm < 0 || sim.month < 6 ? 1 : Math.min(1.3, Math.max(0, sim.fL[f.firm]) / Math.max(.5, need)) ** .7
      f.quality += (staff * Math.min(1, cap / Math.max(1, load[i])) - f.quality) * (sim.month < 6 ? 1 : .2)
    })
    let s = 0, w = 0
    for (let n = 0; n < N; n++) {
      if (!sim.nodeOpen[n]) continue
      const f = on[pick[n]], q = f ? f.quality * this.fade(k, this.distance(k, f.node, n)) : 0
      this.cover[o + n] = q; s += q * this.residents[n]; w += this.residents[n]
    }
    this.mean[k] = w ? s / w : 1
  }

  /** noise of streets and sirens, fumes, and good neighbours */
  surroundings() {
    const { map: m, traffic: t, nodeOpen } = this.sim, { ext } = this
    for (let n = 0; n < m.nodes; n++) {
      if (!nodeOpen[n]) { ext[n] = 0; continue }
      let cars = 0
      for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) cars += t.flow[m.inLink[j]]
      ext[n] = -.12 * Math.min(1.5, cars / 1500)
      for (const f of this.list) {
        if (f.opens > this.sim.month) continue
        const e = KINDS[f.kind], d = Math.hypot(m.nx[f.node] - m.nx[n], m.ny[f.node] - m.ny[n])
        if (d < e.radius) ext[n] += e.effect * (.5 + .5 * f.size) * (1 - d / e.radius)
      }
    }
    let run = 0
    for (const f of this.list) if (f.opens <= this.sim.month) run += f.cost * UPKEEP + KINDS[f.kind].running * Math.min(f.load, KINDS[f.kind].capacity * f.size) / 1000
    this.running = run
  }

  /** staff every facility needs, scaled down together when the budget falls short */
  staff(pop: number, plan: number, offices: number[]) {
    const { sim } = this, { policy: P } = sim, want = new Map<number, number>()
    for (const f of offices) want.set(f, pop * .008 * P.services / offices.length)
    for (const f of this.list) if (f.firm >= 0) {
      const e = KINDS[f.kind], cap = e.capacity * f.size
      want.set(f.firm, e.staff * Math.min(cap, Math.max(f.load, cap * (f.opens > sim.month ? .4 : .15))) / 1000 * P[e.id])
    }
    let sum = 0
    for (const x of want.values()) sum += x
    const share = Math.max(.4, Math.min(1, plan / Math.max(1, sum)))
    for (const [f, x] of want) sim.fTarget[f] += Math.max(-.05 * sim.fTarget[f] - .1, Math.min(.1 * sim.fTarget[f] + 1, x * share - sim.fTarget[f]))
  }

  /** how a household feels about its services; every kind it lacks altogether hurts extra */
  feel(h: number, n: number) {
    const { sim } = this, N = sim.map.nodes
    let kids = 0, old = 0, s = this.ext[n]
    for (let i = sim.hHead[h]; i >= 0; i = sim.pNext[i]) { const a = sim.pAge[i]; if (a > 40 && a < 228) kids = 1; else if (a > 780) old = 1 }
    for (let k = 0; k < K; k++) {
      const q = this.cover[k * N + n], w = KINDS[k].weight + (k === SCHOOL ? kids * .2 : k === HOSPITAL ? old * .1 : 0)
      s += w * (q - 1) - (q < COVERED ? .15 : 0)
    }
    return s
  }
  /** a junction counts as lacking once an essential service has been out of reach for a whole year */
  lacking(n: number) { return this.without[n] >= 12 }

  // ---------- the executive ----------
  propose(k: number) {
    const { sim } = this, { month } = sim, e = KINDS[k]
    if (month < this.retry[k] || this.proposals.some(p => p.kind === k) || this.list.some(f => f.kind === k && f.opens > month)) return
    let pop = 0, short = 0, cap = 0
    for (let n = 0; n < sim.map.nodes; n++) { pop += this.residents[n]; const f = this.reachOf(k, n); if (f < .6) short += this.residents[n] }
    for (const f of this.list) if (f.kind === k) cap += e.capacity * f.size
    // it takes two years to decide and build, so it plans for the residents of then
    if (short < pop * .04 && pop * 1.08 < cap) return
    const best = this.search(k, 1, month, false)
    if (!best) { this.retry[k] = month + 12; return }
    this.proposals.push({ id: this.nextId++, kind: k, month, far: Math.round(short), pop, cap, best, cheap: this.search(k, SMALL, month + 1, false) })
  }
  /** service a junction would get from today's facilities if all were fully staffed */
  reachOf(k: number, n: number) {
    let q = 0
    for (const f of this.list) if (f.kind === k) q = Math.max(q, this.fade(k, this.distance(k, f.node, n)) * Math.min(1, KINDS[k].capacity * f.size / Math.max(1, f.load * 1.08)))
    return q
  }

  search(k: number, size: number, salt: number, empty: boolean): Site | null {
    const { sim } = this, { map: m } = sim, e = KINDS[k], r = new Rng(sim.o.seed, salt, sim.month, 82 + k), cap = e.capacity * size
    const need: [number, number, number][] = []
    for (let n = 0; n < m.nodes; n++) if (this.residents[n] > 0) need.push([n, this.residents[n], this.reachOf(k, n)])
    const count = size < 1 ? Math.max(1, e.plots - 1) : e.plots
    let best: Site | null = null, top = -1e18
    for (let c = 0; c < 80; c++) {
      const p = r.int(m.plots - count), plots = Array.from({ length: count }, (_, i) => p + i)
      if (plots.some(q => !sim.open[m.ptile[q]] || sim.bBusy[q] || sim.bPub[q] || Math.hypot(m.poly[q * 8] - m.poly[p * 8], m.poly[q * 8 + 1] - m.poly[p * 8 + 1]) > 110 || empty && sim.bCls[q] >= 0)) continue
      const node = m.pnode[p], land = empty ? 0 : plots.reduce((s, q) => s + sim.worth(q) * 1.1, 0)
      let gain = 0, harm = 0
      for (const [n, x, q] of need) {
        gain += x * Math.max(0, this.fade(k, this.distance(k, node, n)) - q)
        const d = Math.hypot(m.nx[node] - m.nx[n], m.ny[node] - m.ny[n])
        if (d < e.radius) harm -= x * e.effect * (1 - d / e.radius)
      }
      gain = Math.min(gain, cap)
      const price = land + e.cost * (size < 1 ? SMALL_COST : 1) * (empty ? 1 : sim.buildPrice)
      // one resident newly served is worth what a full-size facility costs per head
      const score = (gain - harm) * e.cost / e.capacity * 3 - price
      if (score > top) { top = score; best = { plots, node, size, land, price, gain: Math.round(gain), monthly: e.cost * (size < 1 ? SMALL_COST : 1) * UPKEEP + (e.staff * sim.meanWageNow + e.running) * Math.max(gain, cap * .4) / 1000 } }
    }
    return best
  }

  /** carries out a site; the first ones come with the city */
  build(k: number, s: Site, free = false) {
    const { sim } = this
    if (!free) {
      sim.cityCash -= s.price
      for (const p of s.plots) sim.buyPlot(p, s.land / s.plots.length)
      sim.pool += s.price - s.land
    }
    for (const p of s.plots) { sim.bPub[p] = k + 1; sim.bCls[p] = -1; sim.setOwner(p, -1); sim.bBusy[p] = free ? 0 : 1 }
    const f: Facility = { kind: k, plots: s.plots, node: s.node, size: s.size, firm: -1, opens: free ? 0 : sim.month + BUILD_MONTHS, load: 0, quality: free ? 1 : 0, cost: s.price - s.land }
    this.list.push(f)
    if (free) this.staffed(f)
  }

  answer(id: number, choice: 'best' | 'cheap' | 'later') {
    const p = this.proposals.find(x => x.id === id), { sim } = this
    if (!p) return false
    const drop = () => { this.proposals = this.proposals.filter(x => x !== p) }
    if (choice === 'later') { this.retry[p.kind] = sim.month + 24; drop(); return true }
    let s = choice === 'best' ? p.best : p.cheap
    if (!s) return false
    // someone may have started building there meanwhile, and prices move
    if (s.plots.some(q => sim.bBusy[q] || sim.bPub[q])) { drop(); return false }
    const land = s.plots.reduce((a, q) => a + sim.worth(q) * 1.1, 0)
    s = { ...s, land, price: KINDS[p.kind].cost * (s.size < 1 ? SMALL_COST : 1) * sim.buildPrice + land }
    if (s.price > sim.cityCash) return false
    this.build(p.kind, s); this.log.push({ month: sim.month, text: `${KINDS[p.kind].name} approved` }); drop()
    return true
  }
  /** without an answer the executive decides by itself, within the budget */
  decide() {
    const { sim } = this, { policy: P } = sim
    if (!P.wait) return
    for (const p of [...this.proposals]) {
      if (sim.month - p.month < P.wait) continue
      const spare = sim.cityCash - 2 * sim.cityIncome
      if (p.best.price < spare) this.answer(p.id, 'best')
      else if (p.cheap && p.cheap.price < spare) this.answer(p.id, 'cheap')
      else { this.answer(p.id, 'later'); this.retry[p.kind] = sim.month + 12 }
    }
  }
}
