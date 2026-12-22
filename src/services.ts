import type { Sim } from './sim.ts'
import { Rng } from './rng.ts'

export interface Kind {
  id: 'police' | 'fire' | 'school' | 'hospital' | 'water' | 'power' | 'waste' | 'sewage'; names: [string, string, string]; plots: number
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
  { id: 'police', names: ['Police post', 'Police station', 'Police headquarters'], plots: 1, capacity: 15000, cost: 14e6, staff: 3, running: 4000, reach: 4, by: 'minutes', effect: .03, radius: 400, weight: .08 },
  { id: 'fire', names: ['Volunteer fire station', 'Fire station', 'Main fire station'], plots: 1, capacity: 15000, cost: 12e6, staff: 2, running: 3000, reach: 3, by: 'minutes', effect: -.05, radius: 200, weight: .06 },
  { id: 'school', names: ['Small school', 'School', 'School campus'], plots: 2, capacity: 5000, cost: 20e6, staff: 19, running: 6000, reach: 1100, by: 'metres', effect: .04, radius: 500, weight: .05 },
  { id: 'hospital', names: ['Clinic', 'Hospital', 'University hospital'], plots: 3, capacity: 40000, cost: 80e6, staff: 24, running: 20000, reach: 7, by: 'minutes', effect: -.06, radius: 250, weight: .1 },
  { id: 'water', names: ['Well and pump', 'Waterworks', 'Lake waterworks'], plots: 2, capacity: 40000, cost: 36e6, staff: 1.5, running: 6000, reach: 3000, by: 'metres', effect: -.05, radius: 250, weight: .25 },
  { id: 'power', names: ['Coal plant', 'Gas plant', 'Solar and storage plant'], plots: 3, capacity: 50000, cost: 90e6, staff: 1.5, running: 14000, reach: 5000, by: 'metres', effect: -.35, radius: 700, weight: .25 },
  { id: 'waste', names: ['Landfill', 'Waste incinerator', 'Recycling and heating plant'], plots: 2, capacity: 30000, cost: 24e6, staff: 2, running: 6000, reach: 4000, by: 'metres', effect: -.28, radius: 600, weight: .12 },
  { id: 'sewage', names: ['Settling ponds', 'Sewage works', 'Biological sewage works'], plots: 2, capacity: 40000, cost: 32e6, staff: 1, running: 5000, reach: 4500, by: 'metres', effect: -.25, radius: 500, weight: .2 },
]
const K = KINDS.length, SCHOOL = 2, HOSPITAL = 3
/** below this quality a home counts as not covered */
export const COVERED = .3
export interface Class { size: number; cost: number; plots: number; staff: number; running: number; harm: number }
/** Cheap to build but dirty and dear to run; the usual one; and the large one that costs more per head but runs cleaner and cheaper. Relative to the kind's figures. */
export const CLASSES: Class[] = [
  { size: .4, cost: .3, plots: -1, staff: 1.12, running: 1.35, harm: 1.6 },
  { size: 1, cost: 1, plots: 0, staff: 1, running: 1, harm: 1 },
  { size: 2, cost: 2.4, plots: 1, staff: .93, running: .8, harm: .3 },
]
const BUILD_MONTHS = 18, UPKEEP = .02 / 12

export interface Facility { kind: number; level: number; plots: number[]; node: number; size: number; firm: number; opens: number; load: number; quality: number; cost: number }
export interface Site { level: number; plots: number[]; node: number; size: number; land: number; price: number; monthly: number; gain: number; /** neighbours disturbed, relative to those served */ harm: number; /** residents within its radius, and its effect on them */ near: number; effect: number }
export interface Proposal { id: number; kind: number; month: number; far: number; pop: number; cap: number; sites: Site[]; /** index of the one the executive recommends */ pick: number }

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
/** on the well-being of those next door */
const effectOf = (kind: number, level: number) => { const e = KINDS[kind].effect, c = CLASSES[level]; return e < 0 ? e * c.harm * (.5 + .5 * Math.min(1, c.size)) : e * (.5 + .5 * c.size) }

/** Public facilities, who they cover, and what the city's executive proposes to build next. */
export class Services {
  sim: Sim; list: Facility[] = []; proposals: Proposal[] = []
  /** quality per kind and junction at [kind * nodes + node], and effects of streets and facilities on the homes there */
  cover: Float32Array; ext: Float32Array
  residents: Float64Array; without: Uint8Array; running = 0; retry = new Float64Array(K); nextId = 1; mean = new Float64Array(K).fill(1); uncovered = 0
  /** share of the wanted staff the budget pays for */
  funded = 1; nodePlots: number[][]; homes = 0; growth = .02
  log: { month: number; text: string }[] = []

  constructor(sim: Sim) {
    this.sim = sim
    const N = sim.map.nodes
    this.cover = new Float32Array(K * N).fill(1); this.ext = new Float32Array(N); this.residents = new Float64Array(N); this.without = new Uint8Array(N)
    this.nodePlots = Array.from({ length: N }, () => [])
    for (let p = 0; p < sim.map.plots; p++) this.nodePlots[sim.map.pnode[p]].push(p)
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
      // a young town makes do with the cheapest kind that is large enough
      const people = sim.o.people * 1.1, level = KINDS[k].capacity * CLASSES[0].size >= people ? 0 : 1
      const n = Math.max(1, Math.ceil(people / (KINDS[k].capacity * CLASSES[level].size)))
      for (let i = 0; i < n; i++) {
        const [s] = this.search(k, [level], 100 + i, true)
        if (s) this.build(k, s, true)
        this.assign(k)
      }
    }
  }

  step() {
    const { sim } = this, { map: m, month } = sim
    this.residents.fill(0)
    for (let h = 0; h < sim.hTop; h++) if (sim.hUnit[h] >= 0 && sim.hSize[h]) this.residents[sim.node(sim.hUnit[h])] += sim.hSize[h]
    let homes = 0
    for (let n = 0; n < m.nodes; n++) homes += this.residents[n]
    if (month % 12 === 0) { if (month >= 24) this.growth += (homes / Math.max(1, this.homes) - 1 - this.growth) * .3; this.homes = homes }
    // staff start training half a year before the doors open
    for (const f of this.list) if (f.opens === month + 6 && f.firm < 0) this.staffed(f)
    for (const f of this.list) if (f.opens === month && month) {
      for (const p of f.plots) sim.bBusy[p] = 0
      f.quality = .7; this.log.push({ month, text: `${KINDS[f.kind].names[f.level]} opened` })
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
    f.firm = this.sim.newFirm(3, new Rng(this.sim.o.seed, this.nextId++, this.sim.month, 81), -1, 0); this.sim.fNode[f.firm] = f.node; if (this.sim.o.trades) this.sim.fTrade[f.firm] = [0, 0, 3, 2, 1, 1, 0, 1][f.kind]
    this.sim.fTarget[f.firm] = this.sim.month ? 4 : KINDS[f.kind].staff * KINDS[f.kind].capacity * f.size * .4 / 1000 + 2
  }

  /** Homes nearest to a facility fill it first, the others go to the next one with room. Whoever finds none crowds in where it hurts least. */
  assign(k: number) {
    const { sim } = this, { map: m } = sim, N = m.nodes, on = this.list.filter(f => f.kind === k && f.opens <= sim.month), kind = KINDS[k], F = on.length, o = k * N
    const caps = on.map(f => kind.capacity * f.size), load = on.map(() => 0), pairs: [number, number, number][] = [], left = this.residents.slice()
    const fades = new Float32Array(F * N), part = new Float32Array(F * N)
    for (let n = 0; n < N; n++) if (sim.nodeOpen[n]) for (let i = 0; i < F; i++) {
      const d = this.distance(k, on[i].node, n)
      fades[i * N + n] = this.fade(k, d)
      if (left[n] && fades[i * N + n] > .05) pairs.push([d, i, n])
    }
    pairs.sort((a, b) => a[0] - b[0])
    for (const [, i, n] of pairs) { const x = Math.min(left[n], caps[i] - load[i]); if (x > 0) { load[i] += x; left[n] -= x; part[i * N + n] += x } }
    for (let n = 0; n < N; n++) if (left[n] > 0 && F) {
      let best = -1, pick = 0
      for (let i = 0; i < F; i++) { const x = (fades[i * N + n] + .001) / Math.max(1, (load[i] + left[n]) / caps[i]); if (x > best) { best = x; pick = i } }
      load[pick] += left[n]; part[pick * N + n] += left[n]
    }
    on.forEach((f, i) => {
      f.load = load[i]
      const need = kind.staff * CLASSES[f.level].staff * Math.min(caps[i], Math.max(load[i], caps[i] * .15)) / 1000
      const staff = f.firm < 0 || sim.month < 6 ? 1 : Math.min(1.3, Math.max(0, sim.fL[f.firm]) / Math.max(.5, need)) ** .7
      f.quality += (staff * Math.min(1, caps[i] / Math.max(1, load[i])) - f.quality) * (sim.month < 6 ? 1 : .2)
    })
    let s = 0, w = 0
    for (let n = 0; n < N; n++) {
      if (!sim.nodeOpen[n]) continue
      const x = this.residents[n]
      let q = 0
      // where nobody lives yet: what the first resident would get
      for (let i = 0; i < F; i++) { const y = on[i].quality * fades[i * N + n]; if (x) q += y * part[i * N + n] / x; else q = Math.max(q, y) }
      this.cover[o + n] = q; s += q * x; w += x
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
        if (d < e.radius) ext[n] += effectOf(f.kind, f.level) * (1 - d / e.radius)
      }
    }
    let run = 0
    for (const f of this.list) if (f.opens <= this.sim.month) run += f.cost * UPKEEP + KINDS[f.kind].running * CLASSES[f.level].running * Math.min(f.load, KINDS[f.kind].capacity * f.size) / 1000
    this.running = run
  }

  /** staff every facility needs, scaled down together when the budget falls short */
  staff(pop: number, plan: number, offices: number[]) {
    const { sim } = this, { policy: P } = sim, want = new Map<number, number>()
    for (const f of offices) want.set(f, pop * .008 * P.services / offices.length)
    for (const f of this.list) if (f.firm >= 0) {
      const e = KINDS[f.kind], cap = e.capacity * f.size
      want.set(f.firm, e.staff * CLASSES[f.level].staff * Math.min(cap, Math.max(f.load, cap * (f.opens > sim.month ? .4 : .15))) / 1000 * P[e.id])
    }
    let sum = 0
    for (const x of want.values()) sum += x
    const share = Math.max(.4, Math.min(1, plan / Math.max(1, sum)))
    this.funded = share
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
    if (month < this.retry[k] || this.proposals.some(p => p.kind === k) || this.list.filter(f => f.kind === k && f.opens > month).length > 1) return
    let pop = 0, short = 0, cap = 0
    for (let n = 0; n < sim.map.nodes; n++) { pop += this.residents[n]; const f = this.reachOf(k, n); if (f < .75) short += this.residents[n] }
    for (const f of this.list) if (f.kind === k) cap += e.capacity * f.size
    // it takes two years to decide and build, so it plans for the residents of then
    if (short < pop * .05 && pop * 1.08 < cap) return
    const sites = this.search(k, [0, 1, 2], month, false)
    if (!sites.length) { this.retry[k] = month + 12; return }
    // what it costs a year per person served over the next fifteen years, interest and upkeep included
    const later = Math.max(short, pop * (1 + clamp(this.growth, .025, .06)) ** 15 - cap)
    const price = (x: Site) => {
      const c = CLASSES[x.level], users = Math.min(e.capacity * c.size, later)
      return (x.price * (sim.world.interest + .045) + 12 * users / 1000 * (e.staff * c.staff * sim.meanWageNow + e.running * c.running)) / Math.max(1, users) * (1 + x.harm)
    }
    let pick = 0
    sites.forEach((x, i) => { if (price(x) < price(sites[pick])) pick = i })
    this.proposals.push({ id: this.nextId++, kind: k, month, far: Math.round(short), pop, cap, sites, pick })
  }
  /** service a junction would get from today's facilities if all were fully staffed */
  reachOf(k: number, n: number) {
    let q = 0
    for (const f of this.list) if (f.kind === k) q = Math.max(q, this.fade(k, this.distance(k, f.node, n)) * Math.min(1, KINDS[k].capacity * f.size / Math.max(1, f.load * 1.08)))
    return q
  }

  /** Best site for each class. A site is good where it brings the service to many who lack it or have it far away, helps the neighbours or at least disturbs few, and only then where it is cheap. */
  search(k: number, levels: number[], salt: number, founding: boolean): Site[] {
    const { sim } = this, { map: m } = sim, e = KINDS[k], r = new Rng(sim.o.seed, salt, sim.month, 82 + k), N = m.nodes
    const need: number[] = [], lack = new Float32Array(N), near = new Float32Array(N), half = e.reach * .5, have = this.list.filter(f => f.kind === k)
    for (let n = 0; n < N; n++) if (this.residents[n] > 0) {
      need.push(n); lack[n] = 1 - Math.min(1, this.reachOf(k, n))
      for (const f of have) near[n] = Math.max(near[n], 1 / (1 + this.distance(k, f.node, n) / half))
    }
    const spots: { node: number; gain: number; stir: number; near: number }[] = []
    for (let c = 0; c < 220; c++) {
      const node = r.int(N)
      if (!sim.nodeOpen[node] || spots.some(x => x.node === node)) continue
      let gain = 0, close = 0, stir = 0, around = 0
      for (const n of need) {
        const d = this.distance(k, node, n), x = this.residents[n]
        gain += x * Math.max(0, this.fade(k, d) - 1 + lack[n]); close += x * Math.max(0, 1 / (1 + d / half) - near[n])
        const g = Math.hypot(m.nx[node] - m.nx[n], m.ny[node] - m.ny[n])
        if (g < e.radius) { stir += x * (1 - g / e.radius); around += x }
      }
      spots.push({ node, gain: gain + close * (e.effect > 0 || e.by === 'minutes' ? .6 : .2), stir, near: around })
    }
    const out: Site[] = []
    for (const level of levels) {
      const c = CLASSES[level], cap = e.capacity * c.size, count = Math.max(1, e.plots + c.plots), effect = effectOf(k, level)
      // in money: one resident newly served is worth three times what a usual facility costs per head
      const value = (x: typeof spots[0]) => (Math.min(x.gain, cap) + x.stir * effect / e.weight) * e.cost / e.capacity * 3
      let best: Site | null = null, top = -1e18
      for (const x of [...spots].sort((a, b) => value(b) - value(a)).slice(0, 16)) for (const p of this.nodePlots[x.node]) {
        const plots = Array.from({ length: count }, (_, i) => p + i)
        if (plots.some(q => q >= m.plots || !sim.open[m.ptile[q]] || sim.bBusy[q] || sim.bPub[q] || Math.hypot(m.poly[q * 8] - m.poly[p * 8], m.poly[q * 8 + 1] - m.poly[p * 8 + 1]) > 110)) continue
        const land = founding ? 0 : plots.reduce((s, q) => s + sim.worth(q) * 1.1, 0), price = land + e.cost * c.cost * (founding ? 1 : sim.buildPrice)
        // those who live or work there have to move
        const moved = plots.reduce((s, q) => s + sim.bUnits[q], 0), score = value(x) - price - moved * 40000
        if (score > top) { top = score; best = { level, plots, node: x.node, size: c.size, land, price, gain: Math.round(Math.min(x.gain, cap)), harm: Math.max(0, -x.stir * effect / e.weight / Math.max(1, x.gain)), near: x.near, effect, monthly: e.cost * c.cost * UPKEEP + (e.staff * c.staff * sim.meanWageNow + e.running * c.running) * Math.max(x.gain, cap * .4) / 1000 } }
      }
      if (best) out.push(best)
    }
    return out
  }

  /** carries out a site; the first ones come with the city */
  build(k: number, s: Site, free = false) {
    const { sim } = this
    if (!free) {
      sim.cityCash -= s.price
      for (const p of s.plots) sim.buyPlot(p, s.land / s.plots.length)
      sim.pool += s.price - s.land
    }
    else for (const p of s.plots) if (sim.bCls[p] >= 0) sim.demolish(p)
    for (const p of s.plots) { sim.bPub[p] = k + 1; sim.bCls[p] = -1; sim.setOwner(p, -1); sim.bBusy[p] = free ? 0 : 1 }
    const f: Facility = { kind: k, level: s.level, plots: s.plots, node: s.node, size: s.size, firm: -1, opens: free ? 0 : sim.month + BUILD_MONTHS, load: 0, quality: free ? 1 : 0, cost: s.price - s.land }
    this.list.push(f)
    if (free) this.staffed(f)
  }

  /** choice: index of a site, or later */
  answer(id: number, choice: number | 'later') {
    const p = this.proposals.find(x => x.id === id), { sim } = this
    if (!p) return false
    const drop = () => { this.proposals = this.proposals.filter(x => x !== p) }
    if (choice === 'later') { this.retry[p.kind] = sim.month + 24; drop(); return true }
    let s = p.sites[choice]
    if (!s) return false
    // someone may have started building there meanwhile, and prices move
    if (s.plots.some(q => sim.bBusy[q] || sim.bPub[q])) { drop(); return false }
    const land = s.plots.reduce((a, q) => a + sim.worth(q) * 1.1, 0)
    s = { ...s, land, price: KINDS[p.kind].cost * CLASSES[s.level].cost * sim.buildPrice + land }
    if (s.price > sim.cityCash) return false
    this.build(p.kind, s); this.log.push({ month: sim.month, text: `${KINDS[p.kind].names[s.level]} approved` }); drop()
    return true
  }
  /** without an answer the executive decides by itself, within the budget: what it recommends, or else something cheaper */
  decide() {
    const { sim } = this, { policy: P } = sim
    if (!P.wait) return
    for (const p of [...this.proposals]) {
      if (sim.month - p.month < P.wait) continue
      const spare = sim.cityCash - 2 * sim.cityIncome
      let i = p.pick
      // it settles for something smaller only where people already go without; otherwise it saves up
      while (i >= 0 && p.sites[i].price > spare) i = p.far > p.pop * .15 ? i - 1 : -1
      if (i >= 0) this.answer(p.id, i)
      else { this.answer(p.id, 'later'); this.retry[p.kind] = sim.month + 12 }
    }
  }
}
