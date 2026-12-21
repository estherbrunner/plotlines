/** node src/experiment.ts <variant> <seed> <people> <side> <years>: one city, yearly averages to results/ */
import { writeFileSync, mkdirSync } from 'node:fs'
import { Sim, type Options, type Stats } from './sim.ts'

type Event = [from: number, to: number, set: (s: Sim, on: boolean) => void]
const always = 1e9
export const variants: Record<string, { o?: Partial<Options>; events?: Event[] }> = {
  base: {},
  placebo: { events: [[20, always, s => { s.policy.incomeTax = .1501 }]] },
  floors2: { events: [[20, always, s => { s.policy.maxFloors = 2 }]] },
  cover30: { events: [[20, always, s => { s.policy.maxCoverage = .3 }]] },
  landtax4: { events: [[20, always, s => { s.policy.landTax = .04 }]] },
  incometax25: { events: [[20, always, s => { s.policy.incomeTax = .25 }]] },
  zoning: { events: [[20, always, s => { s.policy.zoning = true }]] },
  streets0: { events: [[20, always, s => { s.policy.streets = .03 }]] },
  cartax: { events: [[20, always, s => { s.policy.carTax = 260 }]] },
  exportslump: { events: [[20, 23, (s, on) => { s.world.exportPrice = on ? .85 : 1 }]] },
  exportcrash: { events: [[20, always, s => { s.world.exportPrice = .85 }]] },
  ratehike: { events: [[20, 23, (s, on) => { s.world.interest = on ? .07 : .03 }]] },
  slowrents: { o: { rentSpeed: .5 } }, fastrents: { o: { rentSpeed: 2 } },
  look10: { o: { samples: 10 } }, look160: { o: { samples: 160 } }, fastwages: { o: { wageSpeed: 3 } }, days3: { o: { days: 3 } },
  drivers: { o: { carCost: 0 } }, driverstax: { o: { carCost: 0 } },
}
const [name, ...rest] = process.argv.slice(2), [seed, people, side, years] = rest.map(Number)
const v = variants[name], s = new Sim({ seed, people, side, days: 7, samples: 40, rentSpeed: 1, wageSpeed: 1, carCost: 1, ...v.o })
const rows: Partial<Stats>[] = [], t = performance.now()
const flows = new Set(['opened', 'closed', 'moves', 'jobMoves', 'births', 'deaths', 'arrived', 'left', 'started', 'exports', 'imports', 'netOutside', 'decisions', 'options', 'trips'])
let error = ''
try {
  for (let m = 0; m < years * 12; m++) {
    for (const [a, b, set] of v.events ?? []) { if (m === a * 12) set(s, true); if (m === b * 12) set(s, false) }
    s.step()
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
