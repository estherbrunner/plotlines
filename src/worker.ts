import { Sim, defaultOptions, CLASS_AREA, type Options, type Policy, type World, type Stats } from './sim.ts'
import { hash } from './rng.ts'

export interface View { use: Int8Array; floors: Uint8Array; rent: Float32Array; land: Float32Array; empty: Float32Array; busy: Uint8Array; flow: Float32Array
  /** per land tile: already part of the city, and the asking price (Infinity: not for sale) */
  open: Uint8Array; price: Float64Array }
export type ToWorker =
  | { type: 'new'; options: Options } | { type: 'step'; months: number; view: boolean }
  | { type: 'rules'; policy: Policy; world: World } | { type: 'plot'; plot: number } | { type: 'buy'; tile: number } | { type: 'bench'; people: number; side: number; months: number }
export type FromWorker =
  | { type: 'map'; nx: Float32Array; ny: Float32Array; from: Int32Array; to: Int32Array; major: Uint8Array; poly: Float32Array; size: number; side: number; tiles: number; ptile: Int32Array }
  | { type: 'state'; stats: Stats[]; ms: number; view?: View } | { type: 'plot'; plot: number; lines: PlotInfo | null } | { type: 'bought'; tile: number; ok: boolean; view: View }
  | { type: 'bench'; done: number; total: number; ms: number; pop: number; decisions: number } | { type: 'error'; text: string }
export interface PlotInfo { title: string; facts: [string, string][]; people: { who: string; why: string }[]; more: number }

const send = (m: FromWorker, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)
let sim: Sim | undefined

const names = 'Ada Ben Carla David Elif Finn Greta Hugo Ines Jonas Kaja Luca Mara Nils Olga Pablo Rahel Sami Tilda Urs Vera Wim Yara Zeno Alma Bruno Chiara Dario Emma Felix Hana Ivo Lena Marco Noor Otto Pia Reto Sofia Theo'.split(' ')
const mood = ['The owner waits long before changing anything.', 'The owner reacts at an average pace.', 'The owner reacts fast to every change.']
const work = ['an export firm', 'a shop', 'a builder', 'the city']
const money = (x: number) => Math.round(x).toLocaleString('en-GB')
const use = ['small flats', 'two-room flats', 'family flats', 'large homes', 'small premises', 'medium premises', 'large premises']

const view = (s: Sim): View => {
  const n = s.map.plots, v: View = { use: s.bCls.slice(), floors: s.bFloors.slice(), rent: new Float32Array(n), land: new Float32Array(n), empty: new Float32Array(n), busy: s.bBusy.slice(), flow: s.traffic.flow.slice(), open: s.open.slice(), price: s.tilePrices() }
  for (let p = 0; p < n; p++) {
    v.land[p] = s.bLand[p] / s.map.area[p]
    let r = 0, a = 0, e = 0
    for (let u = s.bFirst[p]; u >= 0; u = s.uNext[u]) {
      r += s.uRent[u]; a += CLASS_AREA[s.uCls[u]]
      if (s.uHh[u] < 0 && s.uFirm[u] < 0) e++
      if (s.uFirm[u] >= 0 && s.fSector[s.uFirm[u]] === 1) v.use[p] = 10
    }
    if (a) { v.rent[p] = r / a; v.empty[p] = e / s.bUnits[p] }
  }
  return v
}

const describe = (s: Sim, p: number): PlotInfo => {
  const c = s.bCls[p], owner = s.plotOwner(p), info: PlotInfo = { title: '', facts: [], people: [], more: 0 }
  const f = info.facts
  f.push(['Land value', `${money(s.bLand[p] / s.map.area[p])} per m²`], ['Plot', `${money(s.map.area[p])} m²`], ['Owner', owner < 0 ? 'outside investor' : `${names[s.hUid[owner] % names.length]}, who lives here`])
  if (c < 0) { info.title = s.bBusy[p] ? 'Building site' : 'Empty plot'; return info }
  info.title = `${s.bUnits[p]} ${use[c]}, ${s.bFloors[p]} ${s.bFloors[p] > 1 ? 'floors' : 'floor'}`
  f.push(['Owner earns', `${money(s.bIncome[p])} a month after costs`])
  for (let u = s.bFirst[p]; u >= 0; u = s.uNext[u]) {
    const h = s.uHh[u], k = s.uFirm[u]
    if (h < 0 && k < 0) { info.more++; continue }
    if (info.people.length >= 14) continue
    if (k >= 0) {
      const sec = ['Export firm', 'Shop', 'Builder', 'City office'][s.fSector[k]]
      info.people.push({ who: `${sec}, ${s.fHeads[k]} staff`, why: `Pays ${money(s.fWage[k])} a month, rent ${money(s.uRent[u])}, profit ${money(s.fProfit[k])}.${s.fSector[k] === 3 ? '' : ` ${mood[s.mood(k)]}`}` })
      continue
    }
    const who: string[] = [], jobs: string[] = []
    let min = 0
    for (let i = s.hHead[h]; i >= 0; i = s.pNext[i]) {
      const n = names[hash(s.pUid[i], 1, 1, 1) % names.length]
      who.push(`${n} (${s.pAge[i] / 12 | 0})`); min += s.pMin[i]
      if (s.pFirm[i] >= 0) jobs.push(`${n} works for ${work[s.fSector[s.pFirm[i]]]}, ${Math.round(s.pMin[i])} min by ${s.pCar[i] ? 'car' : 'foot'}`)
    }
    let why = `Income ${money(s.income(h))}, rent ${money(s.uRent[u])}. ${jobs.join('. ')}${jobs.length ? '.' : ''}`
    if (s.hMoved[h] >= 0) {
      const y = 1 + (s.hMoved[h] / 12 | 0), was: string[] = []
      if (s.hWasRent[h]) {
        const d = CLASS_AREA[c] - s.hWasArea[h], r = s.uRent[u] - s.hWasRent[h]
        if (Math.abs(d) > 5) was.push(d > 0 ? `${d | 0} m² more space` : `${-d | 0} m² less space`)
        if (Math.abs(r) > 20) was.push(r < 0 ? `${money(-r)} less rent` : `${money(r)} more rent`)
        if (Math.abs(min - s.hWasMin[h]) >= 2) was.push(min < s.hWasMin[h] ? 'a shorter commute' : 'a longer commute')
      }
      why += was.length ? ` Moved here in year ${y}: ${was.join(', ')}.` : ` Here since year ${y}.`
    }
    info.people.push({ who: who.join(', '), why })
  }
  return info
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (data.type === 'new') {
      sim = new Sim(data.options)
      const { nx, ny, from, to, major, poly, size, side, tiles, ptile } = sim.map
      send({ type: 'map', nx, ny, from, to, major, poly, size, side, tiles, ptile })
    } else if (data.type === 'bench') {
      const s = new Sim({ ...defaultOptions(), people: data.people, side: data.side })
      // the first year is untypical: everyone looks for a home at once
      for (let m = 0; m < 12; m++) { s.step(); send({ type: 'bench', done: m + 1, total: data.months + 12, ms: 0, pop: 0, decisions: 0 }) }
      let ms = 0, d = 0
      for (let m = 0; m < data.months; m++) {
        const t = performance.now(); s.step(); ms += performance.now() - t
        const x = s.history.at(-1)!; d += x.decisions
        send({ type: 'bench', done: 13 + m, total: data.months + 12, ms: ms / (m + 1), pop: x.pop, decisions: d / (m + 1) })
      }
    } else if (!sim) return
    else if (data.type === 'step') {
      const t = performance.now()
      for (let i = 0; i < data.months; i++) sim.step()
      const ms = (performance.now() - t) / data.months, stats = sim.history.slice(-data.months)
      sim.history.length = 0
      if (data.view) { const v = view(sim); send({ type: 'state', stats, ms, view: v }, Object.values(v).map(a => a.buffer)) } else send({ type: 'state', stats, ms })
    } else if (data.type === 'rules') { sim.policy = data.policy; sim.world = data.world }
    else if (data.type === 'buy') { const ok = sim.buyTile(data.tile); send({ type: 'bought', tile: data.tile, ok, view: view(sim) }) }
    else if (data.type === 'plot') send({ type: 'plot', plot: data.plot, lines: describe(sim, data.plot) })
  } catch (e) { send({ type: 'error', text: String(e) }) }
}
