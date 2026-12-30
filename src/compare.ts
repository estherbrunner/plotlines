/** node src/compare.ts [years] [runs] [save]: what a change does to cities, beyond chance. A tiny change of a rule leads to another city, so on each land several cities start
 *  differently, and the ranges are compared with compare.json. save: makes the outcome the new baseline. A change that alters the start gives other cities: a claim about their size takes 8 runs or more */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Sim, defaultOptions } from './sim.ts'
import { KINDS } from './services.ts'
import { groundOf } from './ground.ts'
import { BLOCK } from './map.ts'
import { defaultSetup, makeLand, type Setup } from './terrain.ts'

const SIDE = 66
const lands: { name: string; seed: number; land: Partial<Setup> }[] = [{ name: 'gentle', seed: 1, land: { relief: .2 } }, { name: 'hilly', seed: 1, land: {} }, { name: 'coast', seed: 3, land: { relief: .2, coast: 'south' } }]
interface Job { city: number; years: number; run: number }

const skill = (s: Sim) => { let x = 0, n = 0; for (let i = 0; i < s.pTop; i++) if (s.pHh[i] >= 0 && s.pAge[i] >= 228) { x += s.pSkill[i]; n++ } return x / n }
const figures = (s: Sim) => {
  const m = s.map, x = s.history.at(-1)!, last = s.history.slice(-36), mean = (f: (y: typeof x) => number) => last.reduce((a, y) => a + f(y), 0) / last.length
  const factory = new Set<number>(), people = s.services.residents, zone = (n: number) => s.zone(n)
  for (let u = 0; u < s.uTop; u++) if (s.uPlot[u] >= 0 && s.uFirm[u] >= 0 && s.fHeavy[s.uFirm[u]]) factory.add(m.pnode[s.uPlot[u]])
  // residents, and built plots, where the surroundings are more pleasant than not; and residents where they are bad
  let pleasant = 0, bad = 0, housed = 0, built = 0, fine = 0
  for (let p = 0; p < m.plots; p++) if (s.ready[p] && !s.bPub[p] && s.bCls[p] >= 0) { built++; if (s.services.around(p) > 0) fine++ }
  for (let u = 0; u < s.uTop; u++) if (s.uPlot[u] >= 0 && s.uHh[u] >= 0) { const x = s.services.around(s.uPlot[u]), w = s.hSize[s.uHh[u]]; housed += w; if (x > 0) pleasant += w; if (x < -.2) bad += w }
  const works = [...factory], close = (n: number) => works.some(f => Math.hypot(m.nx[f] - m.nx[n], m.ny[f] - m.ny[n]) < 200)
  let all = 0, by = 0, area = 0, empty = 0, homes = 0, city = 0
  const plants = s.services.list.filter(f => f.mark < 0 && KINDS[f.kind]?.effect < -.2)
  const air: [number, number][] = []
  for (let n = 0; n < m.nodes; n++) if (people[n]) { all += people[n]; if (close(n)) by += people[n]; air.push([s.air.smog[n], people[n]]) }
  for (let p = 0; p < m.plots; p++) if (s.ready[p] && !s.bPub[p] && !s.kept(p)) {
    city += m.area[p]
    if (zone(m.pnode[p]) === 2) { area += m.area[p]; if (s.bCls[p] < 0) empty += m.area[p]; else if (s.bCls[p] < 4) homes += m.area[p] }
  }
  // 16 directions from the centre: in how many do factories stand next to most of the outskirts?
  const land = new Float64Array(16), beside = new Float64Array(16)
  for (let p = 0; p < m.plots; p++) if (s.ready[p] && zone(m.pnode[p]) === 2) { const n = m.pnode[p], k = Math.floor((Math.atan2(m.ny[n] - m.ny[m.centre], m.nx[n] - m.nx[m.centre]) / Math.PI + 1) * 8) % 16; land[k] += m.area[p]; if (close(n)) beside[k] += m.area[p] }
  // streets where driving takes over 1.6 times as long as on an empty one, as in the traffic layer, and what is lost there
  const t = s.traffic
  let streets = 0, jams = 0, lost = 0, hours = 0
  for (let e = 0; e < m.links; e += 2) if (t.built[e] && t.flow[e] + t.flow[e ^ 1] >= 5) {
    streets++; if (Math.max(t.T[e] / t.free[e], t.T[e ^ 1] / t.free[e ^ 1]) > 1.6) jams++
    for (const q of [e, e ^ 1]) { lost += Math.max(0, t.T[q] - t.free[q]) * t.flow[q] * 28 / 3600; hours += t.T[q] * t.flow[q] * 28 / 3600 }
  }
  const school = s.services.list.filter(f => ['school', 'secondary'].includes(KINDS[f.kind]?.id))
  air.sort((a, b) => a[0] - b[0])
  const at = (q: number) => { let k = 0; for (const [v, w] of air) if ((k += w) >= q * all) return v; return 0 }
  return {
    people: x.pop, tiles: s.openTiles, 'm² per person': city / x.pop, unemployment: mean(y => y.unemployment), 'homes empty': mean(y => y.vacancy), rent: mean(y => y.rent), 'land value': mean(y => y.land), wellbeing: mean(y => y.wellbeing), 'minutes to work': mean(y => y.commute),
    drive: mean(y => y.carShare), factories: x.factories, facilities: x.facilities, 'cash, months': mean(y => y.cityCash / Math.max(1, y.cityIncome)), 'outskirts empty': empty / area, 'outskirts homes': homes / area, 'live by factory': by / all, 'good surroundings': pleasant / housed, 'bad surroundings': bad / housed, 'plots with good ones': fine / built, 'sides with factories': land.filter((a, k) => beside[k] > a / 2).length, 'fumes, cleanest tenth': at(.1), 'fumes, middle': at(.5), 'fumes, worst tenth': at(.9),
    'streets jammed': jams / Math.max(1, streets), 'driving time lost': lost / hours, 'street works': s.services.log.filter(l => l.text.startsWith('Wider')).length, 'widened streets': t.lanes.reduce((a, x) => a + +(x > 0), 0) / 2,
    'research firms': x.labs, offices: x.offices, 'office jobs': x.officeJobs / x.workers, 'law firm jobs': x.lawJobs / x.workers, 'wait in court': mean(y => y.courtWait), 'thefts, 1 is usual': mean(y => y.crime), 'trades learned a month': mean(y => y.trained), 'skill of adults': skill(s), schools: school.length, 'small schools in a cluster': school.filter(f => f.level === 0 && school.some(g => g !== f && g.kind === f.kind && Math.hypot(m.nx[f.node] - m.nx[g.node], m.ny[f.node] - m.ny[g.node]) < 400)).length, 'school quality': mean(y => y.school),
    'plants outside outskirts': plants.filter(f => zone(f.node) < 2).length / Math.max(1, plants.length), 'small ones replaced': s.services.log.filter(l => l.text.includes('instead of')).length, 'plots per facility': s.services.list.reduce((a, f) => a + f.plots.length, 0) / s.services.list.length,
  } as Record<string, number>
}

if (!isMainThread) {
  const { city, years, run } = workerData as Job, c = lands[city], setup = { ...defaultSetup(), seed: c.seed, ...c.land }
  const s = new Sim({ ...defaultOptions(), seed: c.seed + run * 100, people: 10000, side: SIDE, tiles: 3 }, groundOf(makeLand(setup), SIDE * BLOCK))
  s.policy.expand = 50
  for (let m = 0; m < years * 12; m++) s.step()
  parentPort!.postMessage(figures(s))
} else {
  const args = process.argv.slice(2), [years = 40, runs = 3] = args.filter(a => +a).map(Number), FILE = 'compare.json', t = performance.now()
  const jobs: Job[] = Array.from({ length: runs }, (_, run) => lands.map((_, city) => ({ city, years, run }))).flat(), out: Record<string, number>[] = []
  let next = 0
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs.length, availableParallelism() - 2)) }, async () => {
    while (next < jobs.length) { const i = next++; out[i] = await new Promise((done, fail) => { const w = new Worker(new URL(import.meta.url), { workerData: jobs[i] }); w.once('message', done); w.once('error', fail) }) }
  }))
  const now = lands.map((_, c) => out.filter((_, i) => jobs[i].city === c)), saved = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : undefined, before: typeof now | undefined = saved?.years === years ? saved.cities : undefined
  if (saved && !before) console.log(`The baseline is for ${saved.years} years, so there is nothing to compare with.`)
  const show = (v: number) => Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.abs(v) >= 20 ? v.toFixed(0) : v.toFixed(2), range = (v: number[]) => v.length < 2 || show(Math.min(...v)) === show(Math.max(...v)) ? show(v[0]) : `${show(Math.min(...v))}–${show(Math.max(...v))}`
  console.log(`Lowest to highest of ${runs} runs after ${years} years; * the ranges do not even touch\n${''.padEnd(24)}${lands.map(l => l.name.padEnd(30)).join('')}`)
  for (const k of Object.keys(out[0])) console.log(k.padEnd(24) + now.map((c, i) => {
    const a = before?.[i].map(x => x[k]).filter(x => x !== undefined), b = c.map(x => x[k])
    return (a?.length ? `${range(a)} → ${range(b)}${Math.min(...a) > Math.max(...b) || Math.max(...a) < Math.min(...b) ? ' *' : ''}` : range(b)).padEnd(30)
  }).join(''))
  console.log(`${((performance.now() - t) / 1000).toFixed(0)} s`)
  if (args.includes('save')) { writeFileSync(FILE, JSON.stringify({ years, cities: now.map(c => c.map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, +v.toPrecision(5)])))) }, null, 1) + '\n'); console.log(`saved to ${FILE}`) }
}
