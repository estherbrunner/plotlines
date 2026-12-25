import { BORROWED, FINANCE, REPAID } from './accounts.ts'
import { clamp } from './noise.ts'
import type { Sim } from './sim.ts'

/** years until a loan is paid back: for something built, and for a gap in the budget */
export const TERM = 20, BRIDGE = 10
/** share of what the budget leaves over that banks accept as repayments, and share of the income they trust a city to save elsewhere for what it cannot do without */
const SAFE = .7, SAVES = .1
/** most a city may owe, in months of its income: usually, and to save a service that fails; and the share of its income that may then go into repayments */
const MOST = 12, RESCUE = 20, STAKE = .25
/** months without full payment after which banks write a loan off to what the city can bear, and months they then lend nothing */
const PATIENCE = 24, BARRED = 120, ARREARS = 3

export interface Loan { left: number; rate: number; /** a month */ pay: number; /** covers a gap in the budget */ gap: boolean }

/** What banks lend the city. They look at what its budget leaves over, and never lend what they do not expect back. */
export class Bank {
  sim: Sim; loans: Loan[] = []
  /** what the budget leaves over a month before repayments, averaged over about three years */
  surplus = 0
  /** months in a row the city could not pay, and until when nobody lends to it */
  late = 0; barred = 0
  /** what banks have lost on the city so far */
  lost = 0
  constructor(sim: Sim) { this.sim = sim }

  get debt() { return this.loans.reduce((s, l) => s + l.left, 0) }
  /** repayments and interest a month */
  get due() { return this.loans.reduce((s, l) => s + Math.min(l.pay, l.left * (1 + l.rate / 12)), 0) }
  /** yearly interest: the world's, the bank's margin, and more the deeper the city is in debt */
  rate(extra = 0) { return this.sim.world.interest + .01 + .03 * clamp((this.debt + extra) / Math.max(1, this.sim.cityIncome) / MOST, 0, 1) }
  /** `vital`: for what the city cannot do without, banks count on it to save elsewhere. `rescue`: a service is failing, and with it the taxes that pay the banks. */
  limit(vital: boolean, rescue = false, years = TERM) {
    const { sim } = this, inc = sim.cityIncome
    if (sim.month < 12 || sim.month < this.barred || this.late) return 0
    const free = Math.max(SAFE * (this.surplus + (vital ? SAVES * inc : 0)), rescue ? STAKE * inc : 0) - this.due
    // as if at the highest rate, so that the answer does not depend on the amount
    return Math.max(0, Math.min(free / annuity(sim.world.interest + .04, years), (rescue ? RESCUE : MOST) * inc - this.debt))
  }
  borrow(x: number, gap = false) {
    if (x <= 0) return
    const { sim } = this, rate = this.rate(x), old = gap ? this.loans.find(l => l.gap) : undefined
    sim.cityCash += x; sim.fromOutside(x); sim.accounts.add(FINANCE, BORROWED, x)
    if (old) { old.rate = (old.rate * old.left + rate * x) / (old.left + x); old.left += x; old.pay = old.left * annuity(old.rate, BRIDGE) }
    else this.loans.push({ left: x, rate, pay: x * annuity(rate, gap ? BRIDGE : TERM), gap })
  }
  /** a loan without the money: for tests */
  owe(x: number) { const rate = this.rate(x); this.loans.push({ left: x, rate, pay: x * annuity(rate, TERM), gap: false }) }
  /** the month's repayments, as far as `purse` allows; returns what was paid */
  repay(purse: number) {
    const due = this.due, share = due > 0 ? clamp(purse / due, 0, 1) : 1, { sim } = this
    let paid = 0
    for (const l of this.loans) {
      const owed = l.left * (1 + l.rate / 12), x = Math.min(l.pay, owed) * share
      l.left = owed - x; paid += x
      // what stays unpaid is spread over the full term again; otherwise the interest could outgrow the payments for ever
      if (share < 1) l.pay = Math.max(l.pay, l.left * annuity(l.rate, l.gap ? BRIDGE : TERM))
    }
    this.loans = this.loans.filter(l => l.left > 1)
    sim.cityCash -= paid; sim.fromOutside(-paid); sim.accounts.add(FINANCE, REPAID, -paid)
    this.late = share < .99 ? this.late + 1 : 0
    if (this.late > PATIENCE) this.settle()
    return paid
  }
  /** nobody waits for ever for bills a city cannot pay: beyond a few months' income they are lost */
  giveUp() {
    const { sim } = this, x = -ARREARS * Math.max(1, sim.cityIncome) - sim.cityCash
    if (x > 0) { sim.cityCash += x; sim.fromOutside(x); sim.accounts.add(FINANCE, BORROWED, x); this.lost += x; this.barred = sim.month + BARRED }
  }
  /** better a part of the money than none */
  settle() {
    const { sim } = this, bear = Math.max(0, .05 * sim.cityIncome) / Math.max(1e-9, this.due), keep = Math.min(1, bear)
    this.lost += this.debt * (1 - keep)
    for (const l of this.loans) { l.left *= keep; l.pay *= keep }
    this.late = 0; this.barred = sim.month + BARRED
    sim.services.log.push({ month: sim.month, text: 'The city could not pay its loans. Banks gave up a part of them and lend it nothing for ten years' })
  }
}

/** monthly payment per unit lent */
export const annuity = (rate: number, years: number) => { const r = rate / 12; return r > 0 ? r / (1 - (1 + r) ** (-12 * years)) : 1 / (12 * years) }
