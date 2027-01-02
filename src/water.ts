/** Where water for the city could come from and where sewage could go: rivers, lakes and the sea, and which way the rivers flow. */
import type { Ground } from './ground.ts'

/** A place at the water. `river`: the number of its line, or -1; `k`: how far down the line, counted in points. */
export interface Bank { x: number; y: number; river: number; k: number; kind: 'river' | 'lake' | 'salt' | 'sea' }

/** metres between two places looked at, and how far off water is of any use */
const STEP = 40, FAR = 2500
/** m³ a second a brook needs at least to supply a city, or to carry away what comes out of a sewage works */
const ENOUGH = .3
/** metres down a river within which sewage is still noticed, from the river to an intake at it, between a river's end and the one it flows into, and across a lake */
const DOWN = 4000, AT = 150, JOIN = 60, ACROSS = 700

const near = <T extends { x: number; y: number }>(list: T[], x: number, y: number, most: number) => {
  let best: T | undefined, d = most
  for (const b of list) { const e = Math.hypot(b.x - x, b.y - y); if (e < d) { d = e; best = b } }
  return best && { at: best, d }
}

export class Waters {
  private banks: Bank[] = []; private fresh: Bank[]; private lines: Bank[][]
  constructor(ground: Ground, size: number) {
    this.lines = ground.rivers.map((p, river) => {
      const out: Bank[] = []
      let gone = STEP
      for (let k = 0; k + 2 < p.length; k += 3) {
        if (k) gone += Math.hypot(p[k] - p[k - 3], p[k + 1] - p[k - 2])
        if (gone < STEP && k + 5 < p.length || (p[k + 2] / 5) ** 2 < ENOUGH) continue
        out.push({ x: p[k], y: p[k + 1], river, k: out.length, kind: 'river' }); gone = 0
      }
      return out
    })
    for (const l of this.lines) this.banks.push(...l)
    for (let y = STEP / 2; y < size; y += STEP) for (let x = STEP / 2; x < size; x += STEP) { const kind = ground.still(x, y); if (kind) this.banks.push({ x, y, river: -1, k: 0, kind }) }
    this.fresh = this.banks.filter(b => b.kind === 'river' || b.kind === 'lake')
  }
  /** the nearest water, or the nearest that can be made drinking water, unless there is none far and wide */
  nearest(x: number, y: number, drinkable: boolean) { return near(drinkable ? this.fresh : this.banks, x, y, FAR) }
  private ways = new Map<Bank, Bank[]>()
  /** the river below a place, as far as sewage let in there is noticed, also where it has joined another one */
  private below(from: Bank) {
    const old = this.ways.get(from)
    if (old) return old
    const out = [from], been = new Set([from.river])
    for (let at = from, left = DOWN; left > 0 && at.river >= 0;) {
      const next = this.lines[at.river][at.k + 1] ?? this.lines.reduce<Bank | undefined>((b, l, i) => b ?? (been.has(i) ? undefined : near(l, at.x, at.y, JOIN)?.at), undefined) ?? near(this.banks.filter(b => b.river < 0), at.x, at.y, JOIN * 2)?.at
      if (!next) break
      left -= Math.hypot(next.x - at.x, next.y - at.y) || 1; been.add(next.river); out.push(next); at = next
    }
    this.ways.set(from, out); return out
  }
  /** does sewage let into the water at one place reach an intake at the other? */
  spoils(outfall: Bank, intake: Bank) { return this.below(outfall).some(b => Math.hypot(b.x - intake.x, b.y - intake.y) < (b.river < 0 ? ACROSS : AT)) }
}
