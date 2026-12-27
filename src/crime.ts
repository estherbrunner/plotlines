import { Rng, unit } from './rng.ts'
import { FOOD, HOTEL, SHOP, type Sim } from './sim.ts'
import { SOCIAL } from './accounts.ts'
import { Court } from './court.ts'

/** thefts a month by an adult between 30 and 45 with a job, money and a good police nearby */
const TEMPT = .0014
/** how much likelier someone young, out of work or poor is to steal; poor are those in debt, or with less income per head than this part of the average pay */
const YOUNG = 2, IDLE = 4, POOR = 3, LITTLE = .45
/** where much is stolen, more join in: how much of the inclination comes from the neighbourhood, and up to how many times the usual it counts */
const HABIT = .3, HABIT_TOP = 3
/** how lively a usual place is: shops, restaurants and crowds draw thieves */
const LIVELY = 1.55
/** how much likelier a theft is where there are no police at all, as a power of e, and where nobody caught goes to prison */
const UNSEEN = 1.6, LOOSE = .8
/** share of thefts a good police solves, and share of those solved that end in prison; the others pay a fine, or are let off */
const SOLVED = .35, SENTENCED = .12
/** months in prison, at least and at most, and on average */
const TERM = [3, 13], MEAN = 8
/** what is stolen, in the money of the founding years, and what of that is of use to the thief */
const LOOT = 1200, USE = .5
/** how much likelier a theft is where courts are as late as can be */
const SLOW = .2
/** share of thefts from shops, restaurants and hotels, if there are any */
const FROM_SHOPS = .4
/** thefts a month per resident that people are used to: 1 on the scale of `rate` */
const USUAL = .0022
/** prison cells in a police post, station and headquarters of the usual size */
const CELLS = [0, 15, 45]
export const cellsOf = (level: number, share: number) => CELLS[level] * share

/** Who steals, from whom, and who goes to prison for it. */
export class Crime {
  sim: Sim
  /** thefts around each junction, against what people are used to */ rate: Float32Array
  /** in prison now; cells there are; cells it would take, averaged over about two years */ inmates = 0; cells = 0; wanted = 0
  /** share of those sentenced who are let go because every cell is taken */ loose = 0
  /** what residents and the city paid lawyers last month */ get fees() { return this.court.fees }
  /** in the last month */ thefts = 0; solved = 0; released = 0
  court: Court
  constructor(sim: Sim) { this.sim = sim; this.court = new Court(sim); this.rate = new Float32Array(sim.map.nodes).fill(1) }

  step() {
    const { sim } = this, { map: m, services: S, month, o } = sim, N = m.nodes, odds = new Float64Array(N), people = new Float64Array(N)
    this.thefts = this.solved = this.released = 0; this.inmates = 0
    for (let i = 0; i < sim.pTop; i++) if (sim.pHh[i] >= 0 && sim.pJail[i] && --sim.pJail[i]) this.inmates++
    this.cells = Math.floor(S.cells())
    // everybody is still settling in
    if (month < 12) return
    const { court } = this, tried = court.step()
    // those who should get help from the city and wait for it
    const help = 2 - S.skill[SOCIAL], lax = (1 + LOOSE * this.loose) * (1 + SLOW * sim.late)
    let sentenced = court.missed, refused = 0
    // those whose turn in court has come
    for (const i of tried) {
      // whoever brings up children alone gets a suspended sentence
      if (this.alone(i)) continue
      sentenced++
      if (this.inmates >= this.cells) { refused++; continue }
      this.inmates++; sim.pJail[i] = TERM[0] + new Rng(o.seed, sim.pUid[i], month, 104).int(TERM[1] - TERM[0] + 1)
      if (sim.pFirm[i] >= 0) sim.quit(i)
      sim.pTrain[i] = 0
    }
    const poor = new Uint8Array(sim.hTop)
    for (let h = 0; h < sim.hTop; h++) poor[h] = +(sim.hSize[h] > 0 && (sim.hCash[h] < 0 || sim.income(h) < LITTLE * sim.meanWageNow * sim.hSize[h]))
    for (let i = 0; i < sim.pTop; i++) {
      const h = sim.pHh[i], a = sim.pAge[i]
      if (h < 0 || sim.hUnit[h] < 0) continue
      const n = sim.node(sim.hUnit[h])
      people[n]++
      if (a < 192 || a > 720 || sim.pJail[i]) continue
      const police = Math.min(1, S.cover[n])
      let p = TEMPT * (a < 360 ? YOUNG : a < 540 ? 1 : .5) * Math.exp(UNSEEN * (1 - police)) * lax
      if (sim.pFirm[i] < 0 && sim.seeksWork(i)) p *= IDLE * help
      p *= 1 - HABIT + HABIT * Math.min(HABIT_TOP, this.rate[n])
      if (poor[h]) p *= POOR * help
      odds[n] += p
      if (unit(o.seed, sim.pUid[i], month, 101) >= p) continue
      const r = new Rng(o.seed, sim.pUid[i], month, 102)
      this.thefts++; this.steal(h, n, r)
      if (r.next() >= SOLVED * Math.sqrt(police)) continue
      this.solved++; court.accuse(i, r.next() < SENTENCED && a >= 228)
    }
    this.released = refused; court.close()
    this.wanted += ((sentenced - court.missed) * MEAN - this.wanted) * .04
    this.loose += ((sentenced ? (refused + court.missed) / sentenced : 0) - this.loose) * Math.min(.1, sentenced * .02)
    const { nearStart, nearNode } = sim, { near } = sim.air
    for (let n = 0; n < N; n++) if (sim.nodeOpen[n]) {
      let x = 0, w = 0
      for (let k = nearStart[n]; k < nearStart[n + 1]; k++) { x += odds[nearNode[k]] * near[k]; w += people[nearNode[k]] * near[k] }
      if (w > 1) this.rate[n] += (x / w / USUAL * sim.dine[n] / LIVELY - this.rate[n]) * .15
    }
  }
  /** a child at home and no other adult who is free */
  alone(i: number) {
    const { sim } = this
    let kids = false, others = false
    for (let j = sim.hHead[sim.pHh[i]]; j >= 0; j = sim.pNext[j]) if (sim.pAge[j] < 228) kids = true; else if (j !== i && !sim.pJail[j]) others = true
    return kids && !others
  }
  /** takes something from a neighbour, or a shop nearby; who has nothing loses nothing */
  steal(thief: number, n: number, r: Rng) {
    const { sim } = this, { nearStart, nearNode } = sim, loot = LOOT * sim.level, shops = r.next() < FROM_SHOPS
    for (let k = 0; k < 6; k++) {
      const plots = sim.services.nodePlots[nearNode[nearStart[n] + r.int(nearStart[n + 1] - nearStart[n])]], p = plots.length ? plots[r.int(plots.length)] : -1
      if (p < 0 || !sim.bUnits[p]) continue
      let u = sim.bFirst[p]
      for (let j = r.int(sim.bUnits[p]); j > 0 && u >= 0; j--) u = sim.uNext[u]
      if (u < 0) continue
      const h = sim.uHh[u], f = sim.uFirm[u]
      if (shops ? f < 0 || ![SHOP, FOOD, HOTEL].includes(sim.fSector[f]) || sim.fCash[f] < loot : h < 0 || h === thief || sim.hCash[h] < loot) continue
      if (shops) sim.fCash[f] -= loot; else sim.hCash[h] -= loot
      sim.hCash[thief] += loot * USE; sim.fromOutside(-loot * (1 - USE)); sim.c.imports += loot * (1 - USE)
      return
    }
  }
  /** the average resident's */
  mean() { const { residents: x } = this.sim.services; let s = 0, w = 0; for (let n = 0; n < x.length; n++) { s += x[n] * this.rate[n]; w += x[n] } return w ? s / w : 1 }
}
