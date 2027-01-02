/** What the city tells its mayor. */
import { TRADES, TASTES, KEEN, COOL, type Sim } from './sim.ts'
import { COURT, HALL, KINDS, LANDMARKS, PRISON, type Deed, type Site } from './services.ts'
import type { Plan } from './buses.ts'

/** a month's costs of a department */
export type Needs = ReturnType<Sim['services']['needs']>[number]
export interface PublicInfo {
  /** share of the wanted staff the budget pays for */
  /** per department: the part of the staff it asks for that the budget pays */ funded: Float64Array; /** per department: what all it asks for costs a month, and for streets as good as usual */ needs: Needs[]
  /** how well Finance and Planning do their work, 1 with enough staff */ skill: number[]; /** months until Planning has prepared the next purchase of land */ landIn: number
  /** people in the offices of Finance, Planning and Social security, and those with a desk in a town hall */ clerks: number; seated: number
  facilities: { kind: number; /** a district office, not the town hall itself */ branch: boolean; /** which landmark, or -1 */ mark: number; /** 0 to 2: small, usual, large */ level: number; size: number; /** a long park beside water, and which: 1 a creek, 2 a river, 3 a lake, 4 the sea */ walk?: number; plots: number[]; ready: boolean; /** 1: as good as new */ state: number }[]
  /** bus lines: stops, streets, minutes between two buses, people who use it */ lines: { stops: number[]; links: number[]; every: number; riders: number; ready: boolean }[]
  /** per department and item of `accounts.ts`: what came in and, below zero, went out in an average month of the last year */ accounts: Float64Array; /** value of all land that pays land tax */ taxable: number; /** what ministers spent on urgent matters since the last budget day */ rushed: { spent: number; names: string[] }
  /** what the city saves up for, in this order */ goals: { id: number; name: string; kind: number; price: number; /** the city owns the land already */ bought: boolean }[]
  proposals: { id: number; kind: number; topic: 'build' | 'renew' | 'replace' | 'better'; state: number; name: string; far: number; pop: number; cap: number; /** most the banks would lend for it, and at which yearly interest */ credit: number; rate: number; sites: SiteInfo[]; pick: number; /** a service people cannot do without is failing: this does not wait for the budget day */ urgent: boolean; /** costs more than it brings */ doubt: boolean; /** `cap` counts places that are not open yet */ ahead: boolean; /** what the city saves up for would come too late */ late?: string }[]
  /** per taste, the share of adults who care a lot and who care little */
  culture: { keen: number; cool: number }[]
  trades: { name: string; pay: number; open: number }[]; news: { month: number; text: string }[]
}
export interface SiteInfo { what: Deed; name: string; /** several buildings approved together: the plots of each */ parts?: number[][]; /** other facilities that close once it opens */ closes: number; /** neighbouring plots it takes besides those of the old building */ added: number; links: number[]; /** metres of mains or sewers to the nearest water */ pipe: number; /** part of the price for strips of land along a wider street */ strips: number; /** a bus lane */ lane?: Site['lane']; /** a new bus line */ bus?: Plan; /** a bus line that will stop at a new school */ route?: Site['route']; gain: number; /** m² it opens up */ opens: number; /** guest nights a month */ draw: number; plots: number[]; /** m² of its land */ area: number; price: number; monthly: number; room: number; /** people living close by, and its effect on their well-being */ near: number; effect: number; /** what the savings may add */ fund: number; /** someone builds there by now, or the rules forbid it */ gone?: boolean }
const site = (s: Sim, x: Site, kind: number): SiteInfo => ({ what: x.what, name: x.name, parts: x.parts?.map(y => y.plots), closes: x.gone?.length ?? 0, added: x.of ? x.plots.filter(p => !x.of!.plots.includes(p)).length : 0, links: [...new Set(x.links)], pipe: (x.parts ?? [x]).reduce((s, y) => s + (y.pipe ?? 0), 0), strips: x.strips ?? 0, lane: x.lane, bus: x.bus, route: x.route, gain: x.gain, opens: x.opens ?? 0, draw: x.mark < 0 ? 0 : LANDMARKS[x.mark].draw * x.size, plots: x.plots, area: (x.parts ? x.parts.filter(y => !y.of).flatMap(y => y.plots) : x.plots).reduce((a, p) => a + s.map.area[p], 0), price: x.price, monthly: x.monthly, room: kind === PRISON || kind === COURT || kind === HALL ? s.services.jailRoom(x.size, kind) : x.mark < 0 && KINDS[kind] ? s.services.room(kind, x.size) : 0, near: x.near, effect: x.effect, fund: 0 })
/** what a proposed site costs by now, and whether it can still be had */
const now = (s: Sim, kind: number, x: Site) => { const t = s.services.today(kind, x); return t ? x.parts ? site(s, t, kind) : { price: t.price } : { gone: true } }
/** the yearly value of the land that pays land tax */
const taxable = (s: Sim) => { let x = 0; for (let p = 0; p < s.map.plots; p++) if (!s.bPub[p]) x += s.bLand[p]; return x }
const culture = (s: Sim) => {
  const T = TASTES.length, keen = new Float64Array(T), cool = new Float64Array(T)
  let n = 0
  for (let i = 0; i < s.pTop; i++) if (s.pHh[i] >= 0 && s.isAdult(i)) { n++; for (let t = 0; t < T; t++) { const x = s.pTaste[i * T + t]; if (x > KEEN) keen[t]++; else if (x < COOL) cool[t]++ } }
  return TASTES.map((_, t) => ({ keen: keen[t] / n, cool: cool[t] / n }))
}
export const city = (s: Sim): PublicInfo => ({
  culture: culture(s),
  funded: s.services.funded.slice(), needs: s.services.needs(), accounts: s.accounts.mean(), taxable: taxable(s), rushed: s.services.rushed.year === ((s.month - 1) / 12 | 0) ? { spent: s.services.rushed.spent, names: s.services.rushed.names.slice() } : { spent: 0, names: [] },
  skill: s.services.skill.slice(), landIn: s.landIn,
  clerks: Math.round(s.services.clerked), seated: Math.round(s.services.seated),
  facilities: s.services.list.map(f => ({ kind: f.kind, branch: f.kind === HALL && s.services.branch(f), mark: f.mark, level: f.level, size: f.size, walk: f.walk, plots: f.plots, ready: f.opens <= s.month && f.works <= s.month, state: s.services.condition(f) })),
  proposals: s.services.proposals.map(p => ({ id: p.id, kind: p.kind, topic: p.topic, state: p.state, name: p.sites[0].of ? s.services.nameOf(p.sites[0].of) : '', far: p.far, pop: p.pop, cap: p.cap, credit: s.services.credit(p.kind, s.services.dire(p)), rate: s.bank.rate(p.sites[p.pick].price), sites: p.sites.map(x => ({ ...site(s, x, p.kind), ...now(s, p.kind, x), fund: s.services.fundFor(p, x) })), pick: p.pick, urgent: s.services.dire(p), doubt: !!p.doubt, ahead: !!p.ahead, late: p.late })),
  lines: s.buses.lines.map(l => ({ stops: l.stops, links: s.buses.way(l.stops), every: l.every, riders: Math.round(l.riders), ready: l.opens <= s.month })),
  goals: s.services.goals.map(g => ({ id: g.id, name: g.site.name, kind: g.kind, price: g.site.price, bought: g.site.plots.some(p => s.services.bought.has(p)) })),
  trades: TRADES.map((name, t) => ({ name, pay: s.tradeWage[t], open: s.tradeOpen[t] })), news: s.services.log.splice(0),
})
