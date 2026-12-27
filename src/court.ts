import { unit } from './rng.ts'
import type { Sim } from './sim.ts'

/** cases a month between residents, per household, and between firms, per firm */
const SUE = .0009, DISPUTE = .003
/** what a case costs a household in lawyers, and what the city pays for somebody accused, in the money of the founding years */
const FEE = 7000, DUTY = 2000
/** cases a month the court in the next town hears, for a city without one or with too few judges */
export const AWAY = 25
/** months a case takes at least, and those after which it is dropped */
const LEAST = 2, LAPSE = 24

/** Cases wait in line for the city's judges: thieves, residents who sue each other, and firms that are owed money. */
export class Court {
  sim: Sim
  /** cases filed and dealt with since the beginning; whoever filed when `filed` was n has his turn once `done` reaches n */ filed = 0; done = 0
  /** `filed` at the end of each of the last months */ private past = new Float64Array(LAPSE + 1)
  /** those who will be sent to prison: person, and number in the line */ private docket: { i: number; uid: number; no: number }[] = []
  /** cases a month, averaged over about two years */ usual = 0
  /** months from filing to judgment */ wait = LEAST
  /** in the last month: new cases, those heard, those dropped, those of them who would have gone to prison, and money for lawyers */ cases = 0; heard = 0; lapsed = 0; missed = 0; fees = 0
  private disputes = 0
  constructor(sim: Sim) { this.sim = sim }

  get waiting() { return this.filed - this.done }
  /** hears what the judges can manage, and says who has to go to prison */
  step() {
    const { sim } = this, { month, o, services: S } = sim, { past } = this
    past[month % past.length] = this.filed
    this.cases = this.fees = this.missed = 0
    const room = S.hearings(), old = past[(month + 1) % past.length]
    // nobody is heard before the case is prepared
    this.heard = Math.max(0, Math.min(room, past[(month - LEAST + past.length) % past.length] - this.done)); this.done += this.heard
    this.lapsed = Math.max(0, old - this.done)
    const from = this.done; this.done += this.lapsed
    const wait = Math.max(LEAST, Math.min(LAPSE, this.waiting / Math.max(1, room)))
    this.wait += (wait - this.wait) * .2
    sim.late = Math.max(0, Math.min(1, (this.wait - LEAST - 2) / (LAPSE - LEAST - 6)))
    const due = this.docket.filter(d => d.no <= this.done), out: number[] = []
    this.docket = this.docket.filter(d => d.no > this.done)
    for (const { i, uid, no } of due) if (no > from) this.missed++; else if (sim.pHh[i] >= 0 && sim.pUid[i] === uid && !sim.pJail[i]) out.push(i)
    for (let h = 0; h < sim.hTop; h++) if (sim.hSize[h] && sim.hUnit[h] >= 0 && unit(o.seed, sim.hUid[h], month, 103) < SUE) { this.file(); this.pay(h, FEE * sim.level) }
    let firms = 0
    for (let f = 0; f < sim.fTop; f++) if (sim.fSector[f] >= 0 && sim.fSector[f] !== 3) firms++
    for (this.disputes += firms * DISPUTE; this.disputes >= 1; this.disputes--) this.file()
    return out
  }
  file() { this.cases++; return ++this.filed }
  /** a thief who was caught; the city pays the lawyer, see `runs` in Services */
  accuse(i: number, prison: boolean) { const no = this.file(); this.fees += DUTY * this.sim.level; if (prison) this.docket.push({ i, uid: this.sim.pUid[i], no }) }
  /** who has little money settles for less */
  pay(h: number, x: number) { const { sim } = this, y = Math.min(x, Math.max(0, sim.hCash[h] * .5)); sim.hCash[h] -= y; sim.fromOutside(-y); sim.c.imports += y; this.fees += y }
  close() { this.usual += (this.cases - this.usual) * (this.sim.month < 24 ? .2 : .04) }
}
export const duty = DUTY
