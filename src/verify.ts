/** node src/verify.ts [full] [save]: runs a fixed set of cities by themselves and compares them with verify.json.
 *  quick: 25 years, after every task; full: 100 years on more lands; save: makes the outcome the new baseline */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Sim, defaultOptions, type Stats } from './sim.ts'
import { groundOf } from './ground.ts'
import { BLOCK } from './map.ts'
import { newYear } from './mayor.ts'
import { FINANCE, REPAID } from './accounts.ts'
import { defaultSetup, makeLand, type Setup } from './terrain.ts'

interface City { name: string; seed: number; people: number; tiles: number; years: number; /** in year 30 everything the city owns is worn out, and it owes a year's income */ trial?: boolean; /** a mayor accepts every yearly budget as prepared, instead of the city deciding by itself */ mayor?: boolean; /** and gives every department a fixed amount, for this part of the staff it asks for */ part?: number; land: Partial<Setup> }
interface Outcome { name: string; print: string; errors: string[]; figures: Record<string, number>; seconds: number }

const SIDE = 66
const lands: Omit<City, 'years'>[] = [
  { name: 'gentle', seed: 1, people: 10000, tiles: 3, land: { relief: .2 } },
  { name: 'hilly', seed: 1, people: 10000, tiles: 3, land: {} },
  { name: 'mountains', seed: 2, people: 10000, tiles: 3, land: { relief: .8, climate: 'continental' } },
  { name: 'coast', seed: 3, people: 10000, tiles: 3, land: { relief: .2, coast: 'south' } },
  { name: 'budgets', seed: 1, people: 10000, tiles: 3, mayor: true, land: { relief: .2 } },
  { name: 'amounts', seed: 3, people: 10000, tiles: 3, mayor: true, part: 100, land: { relief: .2, coast: 'south' } },
]
const more: (Omit<City, 'years'> & { years?: number })[] = [
  { name: 'hilly 4', seed: 4, people: 10000, tiles: 3, land: {} },
  { name: 'rugged 5', seed: 5, people: 10000, tiles: 3, land: { relief: .6, coast: 'west' } },
  { name: 'gentle 6', seed: 6, people: 5000, tiles: 3, land: { relief: .2 } },
  // broke down after 43 years, when its only power plant wore out and the city never had the money for another
  { name: 'dry coast', seed: 1, people: 10000, tiles: 3, land: { relief: .6, climate: 'mediterranean', coast: 'south' } },
  // lost 98% of its people within three years before banks lent for renewals (T41)
  { name: 'worn debt', seed: 4, people: 10000, tiles: 3, years: 60, trial: true, land: {} },
  // large cities take longest, so this one stops earlier
  { name: 'hilly 25k', seed: 7, people: 25000, tiles: 5, years: 60, land: {} },
]
/** figures shown in the comparison: averages of the last five years */
const KEYS = ['pop', 'unemployment', 'vacancy', 'rent', 'wage', 'land', 'wellbeing', 'commute', 'cityCash', 'facilities'] as const
const SHARES = new Set<string>(['unemployment', 'vacancy', 'wellbeing'])

const run = (c: City): Outcome => {
  const t = performance.now(), errors: string[] = [], setup = { ...defaultSetup(), seed: c.seed, ...c.land }
  const s = new Sim({ ...defaultOptions(), seed: c.seed, people: c.people, side: SIDE, tiles: c.tiles }, groundOf(makeLand(setup), SIDE * BLOCK))
  s.policy.expand = 50
  if (c.mayor) { s.policy.wait = 0; s.policy.urgent = .05 }
  let peak = 0, low = 1, lowYear = 0, idle = 0, last: Stats[] = []
  try {
    for (let m = 0; m < c.years * 12; m++) {
      if (c.trial && m === 360) { for (const f of s.services.list) f.renewed = m - 720; s.fromOutside(-s.cityCash - s.fund); s.accounts.add(FINANCE, REPAID, -s.cityCash - s.fund); s.cityCash = s.fund = 0; s.bank.owe(12 * s.cityIncome) }
      s.step()
      if (c.mayor) newYear(s, c.part)
      const x = s.history.at(-1)!, bad = Object.entries(x).filter(([, v]) => !Number.isFinite(v)).map(([k]) => k), year = 1 + (m / 12 | 0)
      if (bad.length) { errors.push(`year ${year}: not a number: ${bad.join(', ')}`); break }
      if (Math.abs(x.ledger) > 1) { errors.push(`year ${year}: ${x.ledger} of money appeared or vanished`); break }
      if (Math.abs(s.accounts.lost) > 1) { errors.push(`year ${year}: ${s.accounts.lost} of the city's money is in no department's books`); break }
      if (x.debt > 40 * Math.max(1, x.cityIncome)) { errors.push(`year ${year}: owes ${Math.round(x.debt / x.cityIncome)} months of its income`); break }
      peak = Math.max(peak, x.pop)
      if (x.pop / peak < low) { low = x.pop / peak; lowYear = year }
      // the first two years are untypical: everyone looks for a home and a job at once
      if (m >= 24) idle = Math.max(idle, x.unemployment)
    }
    last = s.history.slice(-60)
  } catch (e) { errors.push(String(e)) }
  if (low < .6) errors.push(`year ${lowYear}: lost ${Math.round((1 - low) * 100)}% of its people`)
  if (idle > .3) errors.push(`unemployment reached ${Math.round(idle * 100)}%`)
  const figures: Record<string, number> = {}
  for (const k of KEYS) figures[k] = +(last.reduce((a, x) => a + x[k], 0) / Math.max(1, last.length)).toPrecision(5)
  figures.deepestFall = +(1 - low).toFixed(3); figures.worstUnemployment = +idle.toFixed(3)
  return { name: c.name, print: s.fingerprint(), errors, figures, seconds: (performance.now() - t) / 1000 }
}

if (!isMainThread) parentPort!.postMessage(run(workerData as City))
else {
  const args = process.argv.slice(2), mode = args.includes('full') ? 'full' : 'quick', years = mode === 'full' ? 100 : 25
  const cities: City[] = (mode === 'full' ? [...lands, ...more] : lands).map(c => ({ years, ...c }))
  // one city twice: the same seed must give the same city. After 25 years the second one of the quick cities is there already
  const again = { ...cities[1], name: 'again', years: 25 }, jobs = years === 25 ? [...cities, again] : [...cities, again, again]
  const out: Outcome[] = [], t = performance.now()
  let next = 0
  const work = async () => {
    while (next < jobs.length) {
      const i = next++
      out[i] = await new Promise<Outcome>(done => {
        const w = new Worker(new URL(import.meta.url), { workerData: jobs[i] })
        w.once('message', done); w.once('error', e => done({ name: jobs[i].name, print: '', errors: [String(e)], figures: {}, seconds: 0 }))
      })
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs.length, availableParallelism() - 2)) }, work))
  const twice = out.splice(cities.length), [a, b = out[1]] = twice, FILE = 'verify.json'
  const saved = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}, before: Record<string, Outcome> = saved[mode]?.cities ?? {}
  const show = (k: string, x: number) => SHARES.has(k) || k === 'deepestFall' || k === 'worstUnemployment' ? x.toFixed(2) : Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : Math.abs(x) >= 1000 ? `${(x / 1000).toFixed(1)}k` : x.toFixed(1)
  let changed = 0, failed = 0
  // exp, sin and the like round differently from one version of the engine to the next, which makes other cities
  if (saved[mode] && saved[mode].node !== process.version) console.log(`The baseline comes from Node ${saved[mode].node}, this is ${process.version}: cities may differ without any change to the code.`)
  for (const o of out) {
    const old = before[o.name], same = old?.print === o.print
    if (!same) changed++
    if (o.errors.length) failed++
    console.log(`${o.errors.length ? 'FAIL' : 'ok  '} ${o.name.padEnd(10)} ${o.print.padStart(8)} ${!old ? 'new' : same ? 'unchanged' : 'CHANGED'} (${o.seconds.toFixed(0)} s)`)
    for (const e of o.errors) console.log(`       ${e}`)
    if (!same) console.log(`       ${Object.entries(o.figures).map(([k, x]) => old && show(k, old.figures[k]) !== show(k, x) ? `${k} ${show(k, old.figures[k])} → ${show(k, x)}` : `${k} ${show(k, x)}`).join(' · ')}`)
  }
  const exact = a.print === b.print
  if (!exact) { failed++; console.log('FAIL the same seed gave two different cities') }
  console.log(`${mode}: ${failed ? `${failed} failed` : 'all passed'}, ${changed ? `${changed} of ${out.length} cities differ from the baseline` : 'economy unchanged'}, ${((performance.now() - t) / 1000).toFixed(0)} s`)
  if (args.includes('save')) {
    writeFileSync(FILE, JSON.stringify({ ...saved, [mode]: { node: process.version, cities: Object.fromEntries(out.map(({ seconds, ...o }) => [o.name, o])) } }, null, 1) + '\n')
    console.log(`saved to ${FILE}`)
  }
  process.exitCode = failed ? 1 : 0
}
