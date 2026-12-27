/** node src/experiment.ts <variant> <seed> <people> <side> <years>: one city, yearly averages to results/ */
import { writeFileSync, mkdirSync } from 'node:fs'
import { gentle } from './ground.ts'
import { BLOCK } from './map.ts'
import { Sim, defaultOptions, type Options, type Stats } from './sim.ts'

type Event = [from: number, to: number, set: (s: Sim, on: boolean) => void]
const always = 1e9
const level = (s: Sim, x: number) => { for (const k of ['police', 'fire', 'school', 'hospital', 'water', 'power', 'waste', 'sewage'] as const) s.policy[k] = x }
export const variants: Record<string, { o?: Partial<Options>; events?: Event[] }> = {
  base: {},
  placebo: { events: [[20, always, s => { s.policy.incomeTax = .1401 }]] },
  floors2: { events: [[20, always, s => { s.policy.floorsCentre = s.policy.floorsInner = s.policy.floorsOuter = 2 }]] },
  cover30: { events: [[20, always, s => { s.policy.maxCoverage = .3 }]] },
  landtax4: { events: [[20, always, s => { s.policy.landTax = .04 }]] },
  incometax25: { events: [[20, always, s => { s.policy.incomeTax = .25 }]] },
  nozones: { events: [[0, always, s => { Object.assign(s.policy, { floorsCentre: 8, floorsInner: 8, floorsOuter: 8, fumesCentre: 2, fumesInner: 2, fumesOuter: 2 }) }]] },
  streets0: { events: [[20, always, s => { s.policy.streets = .03 }]] },
  cartax: { events: [[20, always, s => { s.policy.carTax = 60 }]] },
  exportslump: { events: [[20, 23, (s, on) => { s.world.exportPrice = on ? .85 : 1 }]] },
  exportcrash: { events: [[20, always, s => { s.world.exportPrice = .85 }]] },
  ratehike: { events: [[20, 23, (s, on) => { s.world.interest = on ? .07 : .03 }]] },
  slowrents: { o: { rentSpeed: .5 } }, fastrents: { o: { rentSpeed: 2 } },
  look10: { o: { samples: 10 } }, look160: { o: { samples: 160 } }, fastwages: { o: { wageSpeed: 3 } }, days3: { o: { days: 3 } },
  freestaff: { o: { staffCost: 0 } }, alike: { o: { temper: 0 } }, blind: { o: { foresight: 0 } }, old: { o: { staffCost: 0, temper: 0, foresight: 0, openLabour: 0 } },
  support0: { events: [[0, always, s => { s.policy.support = 0 }]] }, support2600: { events: [[0, always, s => { s.policy.support = 2600 }]] },
  works: { events: [[0, always, s => { s.policy.works = 1 }]] },
  closedlabour: { o: { openLabour: 0 } },
  drive1: { o: { drive: 1 } },
  wages2: { o: { wageSpeed: 2 } }, grow: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.expand = 50 }]] }, still: { o: { tiles: 3 } },
  // public services, free time and trades; all on the nine starting tiles
  calm: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.incomeTax = .1901 }]] },
  retrain: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.retrain = 1 }]] },
  childcare: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.childcare = 1 }]] },
  notrades: { o: { tiles: 3, trades: 0 } },
  excellent: { o: { tiles: 3 }, events: [[0, always, s => level(s, 1.3)]] },
  excellent22: { o: { tiles: 3 }, events: [[0, always, s => { level(s, 1.3); s.policy.incomeTax = .22 }]] },
  thrift: { o: { tiles: 3 }, events: [[0, always, s => { level(s, .6); s.policy.incomeTax = .16 }]] },
  slump: { o: { tiles: 3 }, events: [[20, 23, (s, on) => { s.world.exportPrice = on ? .85 : 1 }]] },
  slumpretrain: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.retrain = 1 }], [20, 23, (s, on) => { s.world.exportPrice = on ? .85 : 1 }]] },
  nobuild: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.wait = 0 }]] },
  // one stabiliser switched off at a time
  impatient: { o: { tiles: 3, patience: 0 } }, notech: { o: { tiles: 3, invest: 0 } }, nofounders: { o: { tiles: 3, startups: 0 } }, nolocal: { o: { tiles: 3, local: 0 } },
  // what makes the budget tight, one at a time
  noinflation: { o: { tiles: 3, inflation: 0 } }, noageing: { o: { tiles: 3, ageing: 0 } }, noluxury: { o: { tiles: 3, luxury: 0 } }, nothing: { o: { tiles: 3, inflation: 0, ageing: 0, luxury: 0 } },
  tax16: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.incomeTax = .16 }]] }, tax22: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.incomeTax = .22 }]] },
  tax26: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.incomeTax = .26 }]] }, tax32: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.incomeTax = .32 }]] },
  touristtax: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.touristTax = 15 }]] },
  neglect: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.wait = 0; s.policy.renew = false }]] },
  // who goes where
  /** all with `grow`-like expansion, to compare over a century */
  sametaste: { o: { tiles: 3, tastes: 0 }, events: [[0, always, s => { s.policy.expand = 50 }]] }, noheirs: { o: { tiles: 3, inherit: 0 }, events: [[0, always, s => { s.policy.expand = 50 }]] }, grow25: { o: { tiles: 3 }, events: [[0, always, s => { s.policy.expand = 25 }]] },
  nonoise: { o: { tiles: 3, noise: 0 } }, nocluster: { o: { tiles: 3, cluster: 0 } }, nofair: { o: { tiles: 3, fair: 0 } }, oldplaces: { o: { tiles: 3, noise: 0, cluster: 0, fair: 0 } },
  drivers: { o: { carCost: 0 } }, driverstax: { o: { carCost: 0 } },
}
const [name, ...rest] = process.argv.slice(2), [seed, people, side, years] = rest.map(Number)
const v = variants[name], s = new Sim({ ...defaultOptions(), seed, people, side, ...v.o }, gentle(seed, side * BLOCK))
const rows: Partial<Stats>[] = [], t = performance.now()
const flows = new Set(['opened', 'closed', 'moves', 'jobMoves', 'births', 'deaths', 'arrived', 'left', 'started', 'exports', 'imports', 'netOutside', 'fired', 'trained', 'invested', 'selfmade', 'unserved', 'slowLost', 'midLost', 'fastLost', 'decisions', 'options', 'trips'])
let error = ''
try {
  for (let m = 0; m < years * 12; m++) {
    for (const [a, b, set] of v.events ?? []) { if (m === a * 12) set(s, true); if (m === b * 12) set(s, false) }
    s.step()
    if (process.env.LOG && m % 60 === 59) { const h = s.history.at(-1)!; console.log((m + 1) / 12, 'pop', h.pop, 'tiles', h.tiles, 'price', (Math.min(...s.tilePrices()) / 1e6).toFixed(1), 'yield', (s.tileYield() / 1e6).toFixed(2), 'cash', (h.cityCash / 1e6) | 0, 'income', (h.cityIncome / 1e6).toFixed(1), 'un', (h.unemployment * 100).toFixed(1), 'vac', (h.vacancy * 100).toFixed(1), 'rent', h.rent.toFixed(1), 'wage', h.wage | 0, 'land', h.land | 0, 'built', (h.built * 100) | 0, 'commute', h.commute.toFixed(1), 'net', (h.cityNet / 1e6).toFixed(2), 'fac', h.facilities, 'q', [h.police, h.fire, h.school, h.hospital, h.water, h.power, h.waste, h.sewage].map(x => x.toFixed(2)).join('/'), 'lost', h.unserved, 'rest', h.restaurants, 'shops', h.shops, 'care', h.carePlaces.toFixed(2), 'home', h.stayHome, 'fee', h.careFee | 0, 'learn', h.learning, 'free', h.freeHours.toFixed(1), 'w', [h.wageOther, h.wageTech, h.wageNurse, h.wageTeacher, h.wageBuilder, h.wageResearch].map(x => x | 0).join('/'), 'open', h.openOther, h.openTrade, 'wb', h.wellbeing.toFixed(2), 's', (performance.now() - t) / 1000 | 0) }
    if (m % 12 === 11) {
      const y = s.history.slice(-12), r: Record<string, number> = {}
      for (const k of Object.keys(y[0]) as (keyof Stats)[]) r[k] = +(y.reduce((a, x) => a + x[k], 0) / (flows.has(k) ? 1 : 12)).toPrecision(6)
      rows.push(r); s.history.length = 0
    }
  }
} catch (e) { error = String(e) }
mkdirSync('results', { recursive: true })
writeFileSync(`results/${name}-${people}-${seed}.json`, JSON.stringify({ name, seed, people, side, years, error, seconds: (performance.now() - t) / 1000 | 0, fingerprint: s.fingerprint(), rows }))
console.log(name, seed, people, error || 'ok', (performance.now() - t) / 1000 | 0, 's')
