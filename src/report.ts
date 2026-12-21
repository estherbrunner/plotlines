/** node src/report.ts: summarises results/ */
import { readdirSync, readFileSync } from 'node:fs'
type Row = Record<string, number>
interface Run { name: string; seed: number; people: number; years: number; error: string; seconds: number; rows: Row[] }
const runs: Run[] = readdirSync('results').map(f => JSON.parse(readFileSync(`results/${f}`, 'utf8')))
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2)) * a.length / Math.max(1, a.length - 1)) }
const over = (r: Run, k: string, a: number, b: number) => mean(r.rows.slice(a, b).map(x => x[k]))
const keys = ['pop', 'rent', 'land', 'homes', 'floorsAvg', 'density', 'vacancy', 'unemployment', 'wage', 'price', 'wellbeing', 'consumption', 'moves', 'started', 'commute', 'carShare', 'exportFirms', 'cityCash', 'cityIncome']
for (const people of [...new Set(runs.map(r => r.people))]) {
  const base = runs.filter(r => r.name === 'base' && r.people === people)
  console.log(`\n== ${people} people, unchanged rules`)
  for (const r of base) {
    const late = r.rows.slice(10), p = r.rows.map(x => x.pop)
    const range = (k: string) => `${Math.min(...late.map(x => x[k])).toFixed(k === 'rent' ? 1 : 3)}-${Math.max(...late.map(x => x[k])).toFixed(k === 'rent' ? 1 : 3)}`
    let peaks = 0
    for (let i = 12; i < r.rows.length - 1; i++) { const v = r.rows.slice(Math.max(0, i - 3), i + 4).map(x => x.rent); if (r.rows[i].rent === Math.max(...v)) peaks++ }
    console.log(r.seed, r.error, 'pop', p.map((x, i) => i % 10 === 9 ? Math.round(x) : 0).filter(Boolean).join(' '), 'min', Math.round(Math.min(...p)), 'rent', range('rent'), 'vac', range('vacancy'), 'un', range('unemployment'), 'peaks', peaks, 'centre/edge land', (mean(late.map(x => x.landCentre)) / mean(late.map(x => x.landEdge))).toFixed(1), 'rent', (mean(late.map(x => x.rentCentre)) / mean(late.map(x => x.rentEdge))).toFixed(2), 'x/m', (mean(late.map(x => x.exports)) / mean(late.map(x => x.imports))).toFixed(2), 'ledger', Math.max(...r.rows.map(x => Math.abs(x.ledger))).toFixed(3), r.seconds + 's')
  }
  for (const name of [...new Set(runs.filter(r => r.people === people).map(r => r.name))].filter(n => n !== 'base')) for (const [a, b] of [[20, 23], [25, 35], [35, 50]]) {
    const pairs = runs.filter(r => r.name === name && r.people === people && r.rows.length >= b).map(r => [r, base.find(x => x.seed === r.seed)!] as const).filter(x => x[1]?.rows.length >= b)
    if (pairs.length < 2) continue
    console.log(`${name} years ${a + 1}-${b}, ${pairs.length} pairs:`, keys.map(k => {
      const abs = ['vacancy', 'unemployment', 'wellbeing', 'carShare'].includes(k)
      const d = pairs.map(([x, y]) => abs ? (over(x, k, a, b) - over(y, k, a, b)) * 100 : (over(x, k, a, b) / over(y, k, a, b) - 1) * 100)
      const se = sd(d) / Math.sqrt(d.length)
      return `${k} ${mean(d).toFixed(1)}±${se.toFixed(1)}${Math.abs(mean(d)) > 2.2 * se ? '*' : ''}`
    }).join(' '))
  }
}
