/** The arithmetic of the budget day, for the page and for cities that run by themselves in tests. */
import { DEPARTMENTS, RENEWALS, REPAIRS, RUNNING, STAFF, TRANSPORT } from './accounts.ts'
import { TERM, annuity } from './bank.ts'
import { city as tell, type PublicInfo, type SiteInfo } from './info.ts'
import { ESSENTIAL, INVEST, PARK, STREET } from './services.ts'
import type { Sim, Stats } from './sim.ts'

export type Proposal = PublicInfo['proposals'][number]
/** what was chosen for each proposal, in the order it was chosen */
export type Choices = Map<number, { choice: number | 'later'; save: boolean }>
/** what there is to pay with, less what was already chosen, and a month's income */
export interface Purse { /** what it owes the banks */ debt?: number; cash: number; fund: number; lent: number; spent: number; income: number }
const saved = (s: SiteInfo, w: Purse) => Math.min(s.fund, w.fund), lends = (p: Proposal, w: Purse) => Math.max(0, p.credit - w.lent)
export const pays = (p: Proposal, s: SiteInfo, w: Purse) => !s.gone && s.price <= w.cash + lends(p, w) + saved(s, w)
/** How a project is paid for, as in `build` of `services.ts`: a loan leaves a third of a month's income in the purse. */
export const bill = (p: Proposal, s: SiteInfo, w: Purse) => { const fund = Math.min(saved(s, w), Math.max(0, s.price - Math.max(0, w.cash - .3 * w.income))); return { fund, loan: Math.max(0, Math.min(lends(p, w), s.price + .3 * w.income - w.cash - fund)) } }
/** what the choices so far leave in the purse, without one proposal */
export const left = (city: PublicInfo | undefined, plan: Choices, start: Purse, but = -1) => {
  const w = { ...start }
  let fund = 0, loan = 0
  for (const [id, c] of plan) {
    const p = city?.proposals.find(x => x.id === id), s = c.choice === 'later' ? undefined : p?.sites[c.choice]
    if (!p || !s || c.save || id === but) continue
    const b = bill(p, s, w)
    w.cash += b.fund + b.loan - s.price; w.fund -= b.fund; w.lent += b.loan; w.spent += s.price; fund += b.fund; loan += b.loan * annuity(p.rate, TERM)
  }
  return { ...w, fromFund: fund, pay: loan }
}
/** whether another choice builds on the same ground */
export const clash = (city: PublicInfo | undefined, plan: Choices, p: Proposal, s: SiteInfo) => [...plan].some(([id, c]) => id !== p.id && c.choice !== 'later' && !c.save && city?.proposals.find(q => q.id === id)?.sites[c.choice].plots.some(x => s.plots.includes(x)))
/** months of income the city should not owe more than, unless something urgent cannot be had for less */
const HEAVY = 8
/** What the ministers recommend, as far as the reserve allows: with a small loan at most, except for what is urgent, and with some money left, as they do on their own in `decide` of `services.ts`. */
export const recommend = (city: PublicInfo, plan: Choices, start: Purse) => {
  const list = [...city.proposals].sort((a, b) => +b.urgent - +a.urgent || +(b.kind < ESSENTIAL) - +(a.kind < ESSENTIAL) || +!!a.sites[a.pick].parts - +!!b.sites[b.pick].parts)
  for (const p of list) {
    if (p.doubt || p.kind < ESSENTIAL && p.topic !== 'renew' && list.some(q => q !== p && q.kind === p.kind && q.topic !== 'renew' && plan.has(q.id))) continue
    const w = left(city, plan, start), keep = (p.topic === 'replace' ? .4 : p.kind < ESSENTIAL || p.kind >= STREET ? .7 : p.kind === PARK ? 1 : 2) * w.income
    const may = (s: SiteInfo) => !s.gone && !clash(city, plan, p, s), loan = (most: number) => Math.min(lends(p, w), Math.max(0, most * w.income - (w.debt ?? 0) - w.lent))
    const fits = (s: SiteInfo) => may(s) && s.price <= (p.urgent ? w.cash + loan(s.parts ? INVEST : HEAVY) : w.cash - keep + (p.kind < ESSENTIAL && p.topic !== 'replace' ? loan(INVEST) : 0)) + saved(s, w)
    const cheaper = p.urgent || p.sites[p.pick].parts ? p.sites.map((_, k) => k).filter(k => p.sites[k].price < p.sites[p.pick].price).sort((a, b) => p.sites[b].price - p.sites[a].price) : [], all = [p.pick, ...cheaper]
    // what is urgent may cost a city in debt more than that, but then as little as possible
    const i = all.find(k => fits(p.sites[k])) ?? (p.urgent ? all.reverse().find(k => may(p.sites[k]) && pays(p, p.sites[k], w)) : undefined)
    if (i !== undefined) plan.set(p.id, { choice: i, save: false })
  }
}
/** how much more is earned and needed a year from now, if people and wages change as last year */
export const growth = (r: Stats[]) => { const a = r.at(-13), b = r.at(-1); return a && b ? 1 + Math.max(-.1, Math.min(.2, b.pop * b.wage / (a.pop * a.wage) - 1)) : 1 }
/** What a department costs in the year ahead, by item, at some part of the staff it asks for, or, for Transport, of what good streets cost. `more`: how costs change until the middle of the year. */
export const service = (city: PublicInfo, d: number, part: number, more: number) => { const n = city.needs[d], g = 12 * more, street = d === TRANSPORT; return { [STAFF]: n.staff * g * (street ? city.funded[d] : part / 100), [RUNNING]: n.running * g, [REPAIRS]: (n.repairs + (street ? n.streets * part / 100 : 0)) * g, [RENEWALS]: n.renewals * g } as Record<number, number> }
export const total = (x: Record<number, number>) => x[STAFF] + x[RUNNING] + x[REPAIRS] + x[RENEWALS]
/** the budget as the page sends it to the city: money a month */
export const amounts = (city: PublicInfo, given: ReadonlyMap<number, number>, more: number) => given.size ? DEPARTMENTS.map((_, d) => given.has(d) ? Math.round(total(service(city, d, given.get(d)!, more)) / 12) : null) : undefined

/** A mayor who accepts every budget as it was prepared. With `part` each department gets a fixed amount, for that part of the staff, or the streets, it asks for. To be called after every month. */
export const newYear = (sim: Sim, part?: number) => {
  if (sim.month % 12) return
  const city = tell(sim), plan: Choices = new Map(), more = (1 + growth(sim.history)) / 2
  recommend(city, plan, { debt: sim.bank.debt, cash: sim.cityCash, fund: sim.fund, lent: 0, spent: 0, income: sim.cityIncome })
  if (part) sim.policy.amounts = amounts(city, new Map(DEPARTMENTS.map((_, d) => [d, part])), more)
  for (const [id, c] of plan) sim.services.answer(id, c.choice, c.save)
}
