import { gentle } from './ground.ts'
import { BLOCK } from './map.ts'
import { Sim, defaultOptions } from './sim.ts'
const [people, side, days, months] = process.argv.slice(2).map(Number)
const t0 = performance.now()
const s = new Sim({ ...defaultOptions(), people, side, days: days as 7, carCost: +(process.argv[6] ?? 1) }, gentle(1, side * BLOCK))
const t1 = performance.now()
for (let m = 0; m < 14; m++) s.step()
s.timing = {}; s.traffic.events = 0
const t = performance.now()
let worst = 0, dec = 0, opt = 0, trips = 0
for (let m = 0; m < months; m++) { const a = performance.now(); s.step(); worst = Math.max(worst, performance.now() - a); const x = s.history.at(-1)!; dec += x.decisions; opt += x.options; trips += x.trips }
const ms = (performance.now() - t) / months, x = s.history.at(-1)!
console.log(JSON.stringify({ people, days, pop: x.pop, setup: t1 - t0 | 0, msPerMonth: +ms.toFixed(1), worst: worst | 0, secPerYear: +(ms * 12 / 1000).toFixed(2), decisions: dec / months | 0, options: opt / months | 0, trips: trips / months | 0, moves: s.traffic.events / months | 0, car: +x.carShare.toFixed(2), commute: +x.commute.toFixed(1), buildings: s.map.plots, nodes: s.map.nodes, firms: x.exportFirms + x.shops + x.builders, un: x.unemployment, rssMB: process.memoryUsage().rss / 1e6 | 0, phases: Object.fromEntries(Object.entries(s.timing).map(([k, v]) => [k, +(v / months).toFixed(1)])) }))
