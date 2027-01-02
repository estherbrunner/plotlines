/// <reference types="vite/client" />
import { broad } from './streets.ts'
import { inCharge, BUILDING, DEPARTMENTS, FINANCE, INCOME, ITEMS, REPAID, REPAIRS, RENEWALS, RUNNING, STAFF, SUPPORT, CULTURE, EDUCATION, HEALTH, LEAST, PLANNING, SECURITY, SOCIAL, TRANSPORT, UTILITIES } from './accounts.ts'
import { AWAY } from './court.ts'
import { GOALS, KINDS, ESSENTIAL, PARK, LANDMARK, STREET, CROSSING, BUS, PRISON, COURT, HALL, VOCATIONAL, UNIVERSITY } from './services.ts'
import type { Move } from './services.ts'
import type { FromWorker, News, PlotInfo, Saved, ToWorker, View } from './worker.ts'
import type { PublicInfo, SiteInfo } from './info.ts'
import { amounts, bill, clash as clashes, growth as grown, left as leaves, pays as can, recommend, service as serves, total, type Choices, type Proposal, type Purse } from './mayor.ts'
import { columns, rows as unpack } from './save.ts'
import { read } from './store.ts'
import type { CityScene } from './city-scene.ts'
import { CLIMATES } from './climate.ts'
import { hash, unit } from './rng.ts'
import { within, round } from './yard.ts'
import { TERM, annuity } from './bank.ts'
import { defaultSetup, type Coast, type Setup } from './terrain.ts'
import { defaultOptions, defaultPolicy, type Policy, type Stats, type World } from './sim.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** blocks per side of the whole region, and land tiles per side at the start */
const REGION = 66, START_TILES: Record<string, number> = { 5000: 3, 10000: 3, 25000: 5, 50000: 5, 100000: 7 }
const spawn = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const post = (w: Worker, m: ToWorker) => w.postMessage(m)

type Mapping = Extract<FromWorker, { type: 'map' }>
interface City { w: Worker; rows: Stats[]; busy: boolean; ms: number }
let mine: City | undefined, twin: City | undefined
let map: Mapping | undefined, view: View | undefined, city: PublicInfo | undefined, shown: SiteInfo | undefined, playing = true, picked = -1, tile = -1, layer = '', run = 0, /** makes the errors of Finance differ from city to city */ luck = 0
let paths: Path2D[] = [], marks: { month: number; text: string; /** decided by you, so it gets a line in the charts */ mine?: boolean }[] = []
/** who lived here at the start */
let founded: PublicInfo['culture'] | undefined
let zoom = 1, panX = 0, panY = 0

const num = (x: number) => Math.round(x).toLocaleString('en-GB')
const million = (x: number) => `${x <= -5e4 ? '−' : ''}${(Math.abs(x) / 1e6).toFixed(Math.abs(x) < 1e7 ? 1 : 0)} m`
const small = (x: number) => x < 1e6 ? `${(x / 1e6).toFixed(2)} m` : million(x)
/** how far off an estimate may be, as a share of it: nothing with enough people in Finance, a quarter with half of them */
const blur = () => { const lack = 1 - (city?.skill[FINANCE] ?? 1); return lack < .02 ? 0 : lack * .55 }
/** The range Finance gives for an estimate. The truth lies in it, but rarely in the middle; `key` keeps the range the same all year. `size` is what the error is a share of. */
const range = (x: number, key: string, size = Math.abs(x)): [number, number] => {
  let h = 7
  for (const c of key) h = hash(h, c.charCodeAt(0), 0, 0)
  const w = blur() * size, u = .1 + .8 * unit(h, Math.floor(month() / 12), luck, 0)
  return [x - 2 * w * u, x + 2 * w * (1 - u)]
}
/** an estimate as text, a range if Finance cannot do better */
const span = (x: number, key: string, show: (x: number) => string, size?: number) => {
  if (!blur()) return show(x)
  const [a, b] = range(x, key, size).map(v => show(+v.toPrecision(2)))
  return a === b ? a : `${a.replace(/ m$/, '')} to ${b}`
}

const SERVICE = { police: 'Police', fire: 'Firefighters', school: 'Primary schools', secondary: 'Secondary schools', vocational: 'Vocational schools', university: 'University', hospital: 'Hospitals', water: 'Water', power: 'Power', waste: 'Waste', sewage: 'Sewage', park: 'Parks' }
const TOPIC = [...KINDS.map(k => SERVICE[k.id]), 'Landmark', 'Streets', 'Bridge or tunnel', 'Buses', 'Prison', 'Court', 'Town hall']

// ---------- rules ----------
const rules: { id: keyof Policy; group: 'rules' | 'zones' | 'spending' | 'public'; label: string; min: number; max: number; step: number; start: number; show: (v: number) => string }[] = [
  ...([['Centre', 'in the centre', 20, 0], ['Inner', 'in the inner ring', 8, 1], ['Outer', 'in the outskirts', 20, 2]] as const).flatMap(([z, where, floors, fumes]) => [
    { id: `floors${z}` as keyof Policy, group: 'zones' as const, label: `Height ${where}`, min: 1, max: 20, step: 1, start: floors, show: (v: number) => v === 20 && z === 'Outer' ? 'no limit (20 floors)' : `${v} floor${v > 1 ? 's' : ''}` },
    { id: `fumes${z}` as keyof Policy, group: 'zones' as const, label: `Pollution ${where}`, min: 0, max: 2, step: 1, start: fumes, show: (v: number) => ['low: no industry', 'medium: no factories', 'no limit'][v] }]),
  { id: 'maxCoverage', group: 'rules', label: 'Plot coverage', min: 20, max: 70, step: 5, start: 55, show: v => `${v}%` },
  { id: 'landTax', group: 'rules', label: 'Land tax', min: 0, max: 8, step: .5, start: 1, show: v => `${v}% a year` },
  { id: 'incomeTax', group: 'rules', label: 'Income tax', min: 5, max: 40, step: 1, start: 19, show: v => `${v}%` },
  { id: 'streets', group: 'spending', label: 'Street budget', min: 0, max: 30, step: 1, start: 15, show: v => `${v}% of taxes` },
  { id: 'carTax', group: 'rules', label: 'Commuting by car', min: 0, max: 200, step: 10, start: 0, show: v => v ? `+${v} a month` : 'no charge' },
  { id: 'fare', group: 'rules', label: 'Bus pass', min: 0, max: 120, step: 10, start: 30, show: v => v ? `${v} a month, ${Number((v / 10).toFixed(1))} a ticket, ${v / 2} for pupils` : 'free' },
  { id: 'touristTax', group: 'rules', label: 'Tourist tax', min: 0, max: 60, step: 5, start: 0, show: v => v ? `${v} per hotel night` : 'none' },
  { id: 'save', group: 'spending', label: 'Set aside for large projects', min: 0, max: 30, step: 1, start: 8, show: v => v ? `${v}% of income` : 'nothing' },
  { id: 'urgent', group: 'spending', label: 'For urgent matters between two budgets', min: 0, max: 15, step: 1, start: 5, show: v => v ? `up to ${v}% of income` : 'nothing' },
  { id: 'services', group: 'spending', label: 'Administration', min: 50, max: 200, step: 10, start: 100, show: v => `${v}% of usual staff` },
  { id: 'support', group: 'spending', label: 'Unemployment support', min: 0, max: 3000, step: 100, start: 1300, show: v => `${num(v)} a month` },
  { id: 'pension', group: 'spending', label: 'Added to every pension', min: 0, max: 1500, step: 50, start: 0, show: v => v ? `${num(v)} a month` : 'nothing' },
  { id: 'retire', group: 'spending', label: 'Retirement age', min: 58, max: 72, step: 1, start: 65, show: v => `${v}` },
  { id: 'childcare', group: 'spending', label: 'Share of childcare fees paid', min: 0, max: 100, step: 10, start: 0, show: v => v ? `${v}%` : 'nothing' },
  { id: 'retrain', group: 'spending', label: 'Share of retraining paid for people without work', min: 0, max: 100, step: 10, start: 0, show: v => v ? `${v}%` : 'nothing' },
  ...KINDS.map(k => ({ id: k.id, group: 'public' as const, label: SERVICE[k.id], min: 30, max: 150, step: 10, start: 100, show: (v: number) => `${v}% of usual staff` })),
  { id: 'bus', group: 'public' as const, label: 'Buses', min: 30, max: 200, step: 10, start: 100, show: v => `${v}% of the buses planned` },
  { id: 'works', group: 'spending', label: 'Extra street works in a slump', min: 0, max: 200, step: 25, start: 0, show: v => v ? `${v}% of lost jobs above 4%` : 'none' },
]
const LIKES = ['Quiet streets', 'Green surroundings', 'Space at home', 'Evenings out', 'A short commute', 'Doing without a car', 'The common good', 'Running a business', 'Deciding fast']
const percent = new Set(['bus', 'maxCoverage', 'landTax', 'incomeTax', 'streets', 'save', 'urgent', 'services', 'works', 'childcare', 'retrain', ...KINDS.map(k => k.id as string)])
const sliders = (g: string) => rules.filter(r => r.group === g).map(r => `<label for="r-${r.id}"><span>${r.label}</span><output id="o-${r.id}"></output><input id="r-${r.id}" type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${r.start}"></label>`).join('')
$('public').innerHTML = sliders('public')
$('spending').innerHTML = sliders('spending')
$('rules').innerHTML = `<h3>Zones</h3>${sliders('zones')}<h3>Everywhere</h3>${sliders('rules')}`
const val = (id: string) => +$<HTMLInputElement>(`r-${id}`).value
/** what the last budget gives each department a month, null: what it needs; undefined if that is so for all */
let accepted: (number | null)[] | undefined
const policy = (): Policy => ({ ...defaultPolicy(), ...Object.fromEntries(rules.map(r => [r.id, val(r.id) / (percent.has(r.id) ? 100 : 1)])), renew: $<HTMLInputElement>('r-renew').checked, expand: $<HTMLInputElement>('r-expand').checked ? val('horizon') : 0, wait: ({ ask: 0, year: 12, self: 6 } as Record<string, number>)[$<HTMLSelectElement>('r-wait').value], ...accepted ? { amounts: accepted } : {} } as unknown as Policy)
const world = (): World => ({ exportPrice: +$<HTMLInputElement>('w-export').value / 100, interest: +$<HTMLInputElement>('w-interest').value / 100 })
const showRules = () => {
  for (const r of rules) $(`o-${r.id}`).textContent = r.show(val(r.id))
  $('o-horizon').textContent = `${val('horizon')} years`
  $('o-export').textContent = `${$<HTMLInputElement>('w-export').value}%`; $('o-interest').textContent = `${$<HTMLInputElement>('w-interest').value}%`
}
const month = () => mine?.rows.length ?? 0
const applyRules = (e?: Event) => {
  showRules()
  if (!mine) return
  post(mine.w, { type: 'rules', policy: policy(), world: world() })
  // the twin feels the same world, but never your rules
  if (twin) post(twin.w, { type: 'rules', policy: { ...startPolicy, wait: 6 }, world: world() })
  const t = e?.target as HTMLElement | undefined
  if (e?.type === 'change' && t) marks.push({ month: month(), mine: true, text: t instanceof HTMLSelectElement ? `Proposals: ${t.selectedOptions[0].text}` : ((r) => r ? `${r.label}: ${r.show(val(r.id))}` : t.closest('label')?.innerText.replace(/\s+/g, ' ').trim() ?? '')(rules.find(r => t.id === `r-${r.id}`)) })
}
let startPolicy = policy()
for (const id of ['rules', 'spending', 'public', 'world', 'land', 'wishes']) { $(id).addEventListener('input', showRules); $(id).addEventListener('change', applyRules) }

// ---------- running ----------
for (const [id, c] of Object.entries(CLIMATES)) $('climate').append(new Option(c.name, id))
const landSetup = (seed: number): Setup => ({ ...defaultSetup(), seed, relief: +$<HTMLSelectElement>('relief').value, climate: $<HTMLSelectElement>('climate').value, coast: $<HTMLSelectElement>('coast').value as Coast })
/** the land of the running city; the fields for a new city may already say something else */
let home: Setup
const start = (saved?: Saved) => {
  const id = luck = ++run, people = +$<HTMLSelectElement>('size').value, seed = +$<HTMLInputElement>('seed').value || 1
  mine?.w.terminate(); twin?.w.terminate(); home = saved?.land ?? landSetup(seed)
  const options = { ...defaultOptions(), seed, people, side: REGION, tiles: START_TILES[people] }
  taxed = { incomeTax: val('incomeTax'), landTax: val('landTax') }; taxYear = saved ? 1 + (saved.month / 12 | 0) : 1; marks = []; view = undefined; city = shown = founded = undefined; mine = undefined; settled = opened = 0; plan.clear(); given.clear(); accepted = undefined; pending = []; showDay(false); wishes(); map = undefined; picked = tile = -1; zoom = 1; panX = panY = 0; showPlot(null)
  startPolicy = policy(); keeping = undefined; for (const w of waiters.splice(0)) w(); kept = performance.now(); touched = false; from = saved?.camera
  if (saved) { const s = saved.state as Remembered; ({ marks, founded, settled, accepted, startPolicy, playing, luck } = s); buttons(); for (const [d, x] of s.given) given.set(d, x) }
  const opening = saved ? `Opening your city of year ${1 + (saved.month / 12 | 0)}` : ''
  $('status').textContent = opening ? `${opening}…` : 'Founding the city…'
  const make = (main: boolean): City => {
    const old = main ? saved?.rows : saved?.twin, c: City = { w: spawn(), rows: old ? unpack(old) as unknown as Stats[] : [], busy: true, ms: 0 }
    c.w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (id !== run) return
      if (data.type === 'progress') { if (main) $('status').textContent = opening ? `${opening}: ${data.text.toLowerCase()}…` : `${data.text}…`; return }
      if (data.type === 'unreadable') { console.warn(data.text); if (main) lose(saved!); else { twin = undefined; c.w.terminate(); $<HTMLInputElement>('twin').checked = false; marks.push({ month: month(), text: 'The twin city could not be opened again' }); tick() } return }
      // an opened city shows its state next
      if (data.type === 'map' && saved) { if (main) { map = data; outline() } else { c.busy = false; tick() } return }
      if (data.type === 'saved') { keeping?.(data.error); return }
      if (data.type === 'map') { if (main) { map = data; outline(); startPolicy = policy() } c.busy = false; post(c.w, { type: 'rules', policy: main ? startPolicy : { ...startPolicy, wait: 6 }, world: world() }); tick() }
      else if (data.type === 'state') { c.busy = false; c.ms = c.ms ? c.ms * .8 + data.ms * .2 : data.ms; join(c.rows, data.stats); touched = true; if (data.view && main) { see(data.view); news(data.city!); budget(); if (saved && !data.stats.length) reopen(saved) } if (main && picked >= 0) post(c.w, { type: 'plot', plot: picked }); dirty = true; tick() }
      else if (data.type === 'bought') { Object.assign(mine!.rows.at(-1) ?? {}, data.purse); if (data.ok) { marks.push({ month: month(), mine: true, text: 'Bought land' }); tile = -1; showPlot(null) } see(data.view); budget(); dirty = true }
      else if (data.type === 'answered') { Object.assign(mine!.rows.at(-1) ?? {}, data.purse); see(data.view); news(data.city); budget(); confirmed(data.ok); dirty = true; tick() }
      else if (data.type === 'plot') { if (data.plot === picked) showPlot(data.lines) }
      else if (data.type === 'journal') { if (main) journal?.(data) }
      else if (data.type === 'error') { playing = false; $('status').textContent = data.text; buttons() }
    }
    c.w.onerror = () => { $('status').textContent = 'The simulation could not start in this browser.' }
    post(c.w, saved ? { type: 'load', slot: main ? 'city' : 'twin', month: saved.month } : { type: 'new', options, land: home, picture: main })
    return c
  }
  void show()
  mine = make(true); twin = (saved ? saved.twin : $<HTMLInputElement>('twin').checked) ? make(false) : undefined
}
/** figures that did not exist yet when the city was saved start with their first value */
const join = (all: Stats[], more: Stats[]) => {
  const first = more[0] as unknown as Record<string, number> | undefined, last = all.at(-1)
  if (first && last) for (const k of Object.keys(first)) if (!(k in last)) for (const r of all) (r as unknown as Record<string, number>)[k] = first[k]
  all.push(...more)
}

// ---------- autosave ----------
/** seconds between two saves while time goes by */
const EVERY = 20
/** what the page knows of a city that neither the simulation nor a field says */
interface Remembered { marks: typeof marks; founded: typeof founded; settled: number; accepted: typeof accepted; startPolicy: Policy; playing: boolean; luck: number; given: [number, number][]; /** an open budget */ day?: { plan: [number, { choice: number | 'later'; save: boolean }][]; taxed: typeof taxed; review: boolean } }
let kept = 0, /** something changed since */ touched = false, /** as soon as the month ends */ soon = false, trouble = '', /** another window has the city */ mayKeep = false, from: Saved['camera']
/** waits for the workers to finish a save */
let keeping: ((error?: string) => void) | undefined
let waiters: (() => void)[] = []
const FIELDS = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('#rules input,#spending input,#public input,#world input,#land input,#land select,#wishes input,#wishes select,#new input,#new select,#speed')].filter(f => f.id)
const snapshot = (): Saved => {
  const eye = scene?.look && scene.land, day = opened === month() && due() ? { plan: [...plan], taxed, review } : undefined
  return { month: month(), at: Date.now(), rows: columns(mine!.rows), twin: twin && columns(twin.rows), land: home, fields: Object.fromEntries(FIELDS.map(f => [f.id, f instanceof HTMLInputElement && f.type === 'checkbox' ? f.checked : f.value])), state: { marks, founded, settled, accepted, startPolicy, playing, luck, given: [...given], day } satisfies Remembered,
    camera: eye ? { at: eye.camera.position.toArray(), target: eye.controls.target.toArray() } : from }
}
/** Saves between two months, so that page and simulation agree. The simulation copies its state first and goes on while the browser writes it. */
const keep = () => {
  if (!mayKeep || !mine || keeping || !touched || !(soon || performance.now() - kept > EVERY * 1000) || mine.busy || twin?.busy || !view || pending.length) return
  let left = twin ? 2 : 1, failed = ''
  soon = touched = false; kept = performance.now()
  keeping = error => { if (error) { console.error(error); failed = 'not saved' } if (--left) return; trouble = failed; if (failed) touched = true; keeping = undefined; for (const w of waiters.splice(0)) w() }
  post(mine.w, { type: 'save', slot: 'city', page: snapshot(), twin: !!twin })
  if (twin) post(twin.w, { type: 'save', slot: 'twin' })
}
/** saves at the next chance; done when it is written, or when there is nothing to save */
const keepNow = () => new Promise<void>(done => {
  if (!mayKeep || !mine || !view || !touched && !keeping) { done(); return }
  const again = () => { if (!touched) { done(); return } soon = true; waiters.push(done); keep() }
  if (keeping) waiters.push(again); else again()
})
/** takes up an open budget where it was left */
const reopen = (s: Saved) => {
  touched = false
  // someone may have moved a slider meanwhile
  post(mine!.w, { type: 'rules', policy: policy(), world: world() })
  const { day } = s.state as Remembered
  if (day && due()) { plan.clear(); for (const [id, c] of day.plan) plan.set(id, c); taxed = day.taxed; review = day.review; showDay(true); daily() }
}
/** a city that this version of the game cannot open; it stays where it is until the player founds another */
const lose = (s: Saved) => {
  mine?.w.terminate(); twin?.w.terminate(); mine = twin = undefined; run++
  $('status').textContent = 'No city'; $('lost-text').textContent = `Plotlines has changed too much since your city was saved in year ${1 + (s.month / 12 | 0)}, so it cannot go on. It is replaced when a new one starts.`
  $<HTMLDialogElement>('lost').showModal()
}
$<HTMLDialogElement>('lost').addEventListener('close', () => { if (!mine) $<HTMLDialogElement>('new').showModal() })
$('lost-new').onclick = () => { const d = $<HTMLDialogElement>('lost'); playing = true; buttons(); start(); d.close() }
for (const type of ['change', 'click']) document.addEventListener(type, () => { touched = true })
setInterval(keep, 2000)
document.addEventListener('visibilitychange', () => { if (document.hidden) void keepNow() })
addEventListener('pagehide', () => { void keepNow() })
// Vite waits for this before it reloads the page after a merge
if (import.meta.hot) import.meta.hot.on('vite:beforeFullReload', () => Promise.race([keepNow(), new Promise<void>(done => setTimeout(done, 8000))]))
/** Opens the saved city, or founds the first. Only one window at a time has a city that is saved. */
const begin = async () => {
  let saved: Saved | undefined
  try {
    // a page that is just being reloaded may still hold on to it
    mayKeep = !navigator.locks || await new Promise<boolean>(ok => { const stop = new AbortController(), late = setTimeout(() => stop.abort(), 3000); navigator.locks.request('plotlines-city', { signal: stop.signal }, () => { clearTimeout(late); ok(true); return new Promise(() => {}) }).catch(() => ok(false)) })
    if (mayKeep) saved = await read<Saved>('page'); else trouble = 'not saved: a city is open in another window'
  } catch (e) { console.error(e); mayKeep = false; trouble = 'not saved' }
  for (const f of FIELDS) if (saved && f.id in saved.fields) { const v = saved.fields[f.id]; if (typeof v === 'boolean') (f as HTMLInputElement).checked = v; else f.value = v }
  showRules(); start(saved)
}
let last = 0, waiting = 0
const tick = () => {
  keep()
  if (!playing || due() || !mine || mine.busy || twin?.busy || waiting) return
  const speed = +$<HTMLSelectElement>('speed').value, wait = last + 1000 / speed - performance.now()
  if (wait > 4) { waiting = window.setTimeout(() => { waiting = 0; tick() }, wait); return }
  last = performance.now()
  // redraw the map a few times a second even when months fly by
  const n = speed > 100 && $<HTMLSelectElement>('r-wait').value !== 'ask' ? Math.max(1, Math.min(12, Math.round(150 / Math.max(1, mine.ms)))) : 1
  mine.busy = true; post(mine.w, { type: 'step', months: n, view: true })
  if (twin) { twin.busy = true; post(twin.w, { type: 'step', months: n, view: false }) }
}
const buttons = () => { $('play').textContent = playing ? 'Pause' : 'Play' }
$('play').onclick = () => { playing = !playing; buttons(); tick() }
$('restart').onclick = () => { $<HTMLDialogElement>('new').close(); open(''); playing = true; buttons(); start() }
$('new-open').onclick = () => $<HTMLDialogElement>('new').showModal()
$('new-close').onclick = () => $<HTMLDialogElement>('new').close()
$('speed').onchange = () => tick()
$('layers').addEventListener('change', e => { if (!(e.target instanceof HTMLInputElement)) return; setLayer(e.target.value) })

// ---------- pace ----------
let bench: Worker | undefined
$('bench').onclick = () => {
  const was = playing
  playing = false; buttons(); bench?.terminate(); bench = spawn()
  const out = $('pace'), button = $<HTMLButtonElement>('bench')
  button.disabled = true; out.textContent = 'Founding a city of 100,000…'
  const end = () => { bench?.terminate(); button.disabled = false; playing = was; buttons(); tick() }
  bench.onerror = () => { out.textContent = 'The test could not start in this browser.'; end() }
  bench.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'error') { out.textContent = data.text; end(); return }
    if (data.type !== 'bench') return
    const { done, total, ms, pop, decisions } = data
    if (done < total) { out.textContent = `Month ${done} of ${total}${ms ? `, ${Math.round(ms)} ms each` : ', settling in'}…`; return }
    const y = ms * 12 / 1000
    out.textContent = `${y.toFixed(1)} seconds per simulated year of 84 days, for ${pop.toLocaleString('en-GB')} people and ${Math.round(decisions).toLocaleString('en-GB')} decisions a month. 25 years take ${(y * 25 / 60).toFixed(1)} minutes.`
    end()
  }
  post(bench, { type: 'bench', people: 100000, side: 44, months: 24 })
}

// ---------- map ----------
const canvas = $<HTMLCanvasElement>('map'), ctx = canvas.getContext('2d')!
let dirty = true, scale = 1, ox = 0, oy = 0
/** the land around the city, drawn once */
let land: HTMLCanvasElement | undefined, water: HTMLCanvasElement | undefined
const outline = () => {
  map!.grown = new Uint8Array(map!.pnode.length); map!.fresh = { streets: new Set(), plots: new Set(), yards: new Set() }
  const { picture } = map!
  land = undefined
  if (picture) {
    const { side, pixels, wet } = picture, layer = (px: Uint8ClampedArray<ArrayBuffer>) => { const c = document.createElement('canvas'); c.width = c.height = side; c.getContext('2d')!.putImageData(new ImageData(px, side, side), 0, 0); return c }
    land = layer(pixels); water = layer(pixels.map((v, i) => i % 4 < 3 ? v : wet[i >> 2] * 255))
  }
  alley = lanes(map!.alleys); spared = lanes(map!.plans)
  paths = Array.from({ length: map!.plots }, (_, p) => border(p))
  const { size, tiles } = map!, w = size / tiles
  tilePaths = []; tileMid = []
  for (let t = 0; t < tiles * tiles; t++) { const x = t % tiles * w, y = (t / tiles | 0) * w, q = new Path2D(); q.rect(x, y, w, w); tilePaths.push(q); tileMid.push([x + w / 2, y + w / 2]) }
  streets = Array.from({ length: map!.links / 2 }, (_, k) => middle(k))
  dirty = true
}
/** dead-end lanes into the blocks */
let alley = new Path2D(), /** land kept for side streets */ spared = new Path2D()
const lanes = (list: number[][]) => { const q = new Path2D(); for (const a of list) { q.moveTo(a[0], a[1]); for (let k = 2; k < a.length; k += 2) q.lineTo(a[k], a[k + 1]); q.closePath() } return q }
const middle = (s: number) => {
  const { path, pathAt, pathTo } = map!, q = new Path2D()
  for (let k = pathAt[s]; k < pathTo[s]; k++) if (k > pathAt[s]) q.lineTo(path[k * 2], path[k * 2 + 1]); else q.moveTo(path[k * 2], path[k * 2 + 1])
  return q
}
/** the corners of a plot, or of its yard if it has one */
const shapeOf = (p: number): ArrayLike<number> => { const rays = map!.yards.get(p); return rays?.length ? round(rays) : map!.poly.subarray(p * 8, p * 8 + 8) }
const border = (p: number) => {
  const q = new Path2D(), at = shapeOf(p)
  q.moveTo(at[0], at[1]); for (let k = 2; k < at.length; k += 2) q.lineTo(at[k], at[k + 1])
  q.closePath(); return q
}
/** new streets and plots, and changed ones */
const extend = ({ links, plots, grid, streets: ways, lots, nodes, yards, alleys, plans, closed }: News) => {
  const m = map!
  if (alleys) { m.alleys = alleys; alley = lanes(alleys) }
  if (plans) { m.plans = plans; spared = lanes(plans) }
  for (const e of closed ?? []) m.closed.add(e)
  m.links = links; m.plots = plots; if (grid) m.grid = grid
  for (const { n, x, y, z } of nodes) { m.nx[n] = x; m.ny[n] = y; m.nz[n] = z }
  for (const { k, from, to, major, tile, len, at, line } of ways) {
    const e = k * 2
    m.from[e] = m.to[e + 1] = from; m.to[e] = m.from[e + 1] = to; m.major[e] = m.major[e + 1] = major; m.ltile[e] = m.ltile[e + 1] = tile; m.len[e] = m.len[e + 1] = len
    m.path.set(line, at * 2); m.pathAt[k] = at; m.pathTo[k] = at + line.length / 2; streets[k] = middle(k); m.fresh!.streets.add(k)
  }
  for (const { p, border: b } of yards) { if (b) m.yards.set(p, b); else m.yards.delete(p); m.grown![p]++; paths[p] = border(p); m.fresh!.yards.add(p) }
  for (const { p, quad, tile, node, link, woods } of lots) {
    m.poly.set(quad, p * 8); m.ptile[p] = tile; m.pnode[p] = node; m.plink[p] = link; m.woods[p] = woods; m.into![p] = -1; m.grown![p]++; paths[p] = border(p); m.fresh!.plots.add(p)
  }
}
/** takes over what the simulation sends, with the plots merged since the last time */
const see = (v: View) => {
  view = v
  for (const { plot, gone, quad, border: b } of v.mergers) {
    map!.yards.set(plot, b); map!.yards.delete(gone)
    map!.poly.set(quad, plot * 8); map!.poly.fill(0, gone * 8, gone * 8 + 8); map!.into![gone] = plot; map!.grown![plot]++
    paths[plot] = border(plot); paths[gone] = new Path2D()
    if (picked === gone) picked = plot
  }
  extend(v.news)
}
/** brown where fumes have killed the trees */
const withered = document.createElement('canvas')
const dying = (alive: Float32Array) => {
  const S = map!.side + 1, c = withered.getContext('2d')!, img = new ImageData(S, S), unit = map!.size / map!.side
  withered.width = withered.height = S
  for (let k = 0; k < S * S; k++) img.data.set([128, 98, 62, 200 * (1 - alive[map!.grid[k]])], k * 4)
  c.putImageData(img, 0, 0); ctx.drawImage(withered, -unit / 2, -unit / 2, S * unit, S * unit)
}
/** the middle line of each street */
let streets: Path2D[] = []
let tilePaths: Path2D[] = [], tileMid: [number, number][] = []
/** show the city with one ring of land around it */
const frame = (w: number, h: number) => {
  const { tiles, size } = map!, unit = size / tiles
  let a = 0, b = tiles - 1, c = 0, d = tiles - 1
  if (view) {
    const on = Array.from(view.open, (o, t) => o ? t : -1).filter(t => t >= 0), xs = on.map(t => t % tiles), ys = on.map(t => t / tiles | 0)
    a = Math.max(0, Math.min(...xs) - 1); b = Math.min(tiles - 1, Math.max(...xs) + 1); c = Math.max(0, Math.min(...ys) - 1); d = Math.min(tiles - 1, Math.max(...ys) + 1)
  }
  scale = Math.min(w / ((b - a + 1) * unit + 110), h / ((d - c + 1) * unit + 110)) * zoom
  ox = w / 2 - (a + b + 1) / 2 * unit * scale + panX; oy = h / 2 - (c + d + 1) / 2 * unit * scale + panY
}
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches }
const mixHex = (a: string, b: string, t: number) => {
  const h = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  return `rgb(${[0, 1, 2].map(i => Math.round(h(a, i) + (h(b, i) - h(a, i)) * t)).join()})`
}
const payback = (y: number) => y === Infinity ? 'not paying off yet' : y > 99 ? 'over 99 years' : `${Math.max(1, Math.round(y))} years`
const shades = (a: string, b: string) => Array.from({ length: 24 }, (_, i) => mixHex(a, b, i / 23))
/** cars a day on street e and how much they are held up, both directions together */
const cars = (e: number) => view!.flow[e] + view!.flow[e + 1]
const LINE = '#7a3ff2', JAMS = ['#2f8fd0', '#e0a100', '#e8590c', '#b3001b']
const jam = (e: number) => { const x = Math.max(view!.slow[e], view!.slow[e + 1]); return JAMS[x < 1.2 ? 0 : x < 1.6 ? 1 : x < 2.5 ? 2 : 3] }
const about = () => {
  const x = mine?.rows.at(-1), swatch = (k: number, text: string) => `<i style="background:${JAMS[k]}"></i> ${text}`
  return layer !== 'traffic' ? legend[layer || 'use'] : `The wider the line, the more cars. ${swatch(0, 'flowing')} ${swatch(1, 'slow')} ${swatch(2, 'jams: over 1.6 times as long as on an empty street')} ${swatch(3, 'over 2.5 times')}.${x ? ` ${Math.round(x.carShare * 100)}% of workers drive, ${x.busShare ? `${Math.round(x.busShare * 100)}% take the bus, ` : ''}${x.bikeShare ? `${Math.round(x.bikeShare * 100)}% cycle, ` : ''}${Math.round(x.carOwners * 100)}% of households have a car, and the way to work takes ${x.commute.toFixed(1)} minutes on average.` : ''}${city?.lines.length ? ` <i style="background:${LINE}"></i> bus lines, dots are stops: ${city.lines.map(l => l.ready ? `every ${Math.round(l.every)} min, ${num(l.riders)} commuters` : 'opens soon').join('; ')}.` : ''}`
}
const legend: Record<string, string> = {
  zones: 'Strong is the centre, medium the inner ring, pale the outskirts. The rings grow with the city. Set the rules for each under Taxes and rules; whoever is there already may stay.',
  taste: 'How much the residents of each building care: strong is a lot, pale is little. Grey: nobody lives there.',
  air: 'Fumes, most from power, waste and sewage plants, many from factories, few from homes and shops: pale does no harm, strong kills every tree. Residents move away from them, and shops, hotels and research lose business. Better technology and cleaner plants help.',
  crime: 'Thefts around each home and shop: pale is what people are used to or less, strong five times as much. They rise where people are poor or out of work, where police are far away or short of staff, and where thieves go free because every cell is taken or the courts take too long. Lively places draw more of them.',
  use: 'Darker means taller. <i class="home"></i> homes <i class="firm"></i> workshops, factories and builders <i class="shop"></i> shops, restaurants and hotels, as a stripe where they are only on the ground floor <i class="office"></i> mostly offices <i class="lab"></i> research <i class="civic"></i> public <i class="park"></i> park <i class="site"></i> building site. Dashed: large sites for public buildings, red where the city has bought land for one. Red strips: land the city keeps for side streets',
  rent: 'Rent per m²: pale is 5, strong is 35 or more a month', land: 'Land value per m²: pale is 20, strong is 1,500 or more', services: 'Quality of public services: strong is full quality, pale is out of reach. Letters mark facilities.', around: '<i class="good"></i> trees, parks, schools, hospitals, culture and views outweigh <i class="bad"></i> traffic noise, sirens and fumes. Both are equally strong at the same depth of colour', empty: 'Share of homes or premises standing empty: strong is all',
}
/** the project looked at on the budget day, and whether the player closed the layer that belongs to it */
let considered = -1, plainly = false
/** What the map shows: the layer chosen, or, while the projects of a budget are reviewed, the one that tells most about the project looked at. `kind`: the only public buildings with a sign, -1 for all, undefined for those without a shape of their own. */
const lens = (): { layer: string; kind?: number; of?: Proposal } => {
  const of = review && !board && !plainly && !$('day').hidden ? city?.proposals.find(p => p.id === considered) : undefined
  if (!of) return { layer, kind: layer === 'services' ? +$<HTMLSelectElement>('kind').value : undefined }
  const { kind } = of
  return { layer: kind < KINDS.length ? 'services' : kind === STREET || kind === CROSSING || kind === BUS ? 'traffic' : kind === PRISON || kind === COURT ? 'crime' : '', kind, of }
}
/** a building's colour in the layer chosen; without one, the map shows the use and the 3D view what has no pattern yet in plain stone */
const painter = (dark: boolean, ground: string, empty: string, civic: string, stone?: string) => {
  const homes = shades(dark ? '#6b5a1d' : '#ffe58a', dark ? '#ffd23f' : '#d99100'), firms = shades(dark ? '#5c2340' : '#f5a3bf', dark ? '#ff5c93' : '#b3124f'), shops = shades(dark ? '#1f4a5e' : '#8fd6ea', dark ? '#4cc9f0' : '#00708f')
  const desks = shades(dark ? '#4a3524' : '#dcc3aa', dark ? '#d39a62' : '#7a4a21')
  const leafy = shades(empty, dark ? '#3b5a3a' : '#a9c795')
  const strong = shades(dark ? '#33313f' : '#f0ecf7', dark ? '#c9a2ff' : '#5b1fa8')
  const good = shades(ground, dark ? '#4cc9f0' : '#00708f'), bad = shades(ground, dark ? '#ff8a4c' : '#c2410c')
  const plots = view?.use.length ?? 0, { layer, kind = -1 } = lens()
  const service = (p: number) => { if (kind >= 0) return view!.cover[kind * plots + p]; let q = 1; for (let k = 0; k < ESSENTIAL; k++) q = Math.min(q, view!.cover[k * plots + p]); return q }
  const owned = new Set(city?.facilities.flatMap(f => f.ready ? f.plots : [])), green = new Set(city?.facilities.flatMap(f => f.kind === PARK ? f.plots : []))
  const step = (x: number) => Math.max(0, Math.min(23, x * 23 | 0))
  return (p: number) => {
    let c = empty
    if (!view) return c
    if (land && view.use[p] < 0) c = leafy[step(view.woods[p])]
    const u = view.use[p]
    if (green.has(p)) c = dark ? '#2f7d46' : '#8fcf7a'
    else if (owned.has(p)) c = civic
    else if (stone && !layer) c = view.busy[p] ? '#b3aa9b' : stone
    else if (view.busy[p]) c = dark ? '#3fae6a' : '#4cc38a'
    else if (layer === 'traffic') c = u < 0 ? c : dark ? '#3a3e4a' : '#d3d0c8'
    else if (layer === 'zones') c = strong[[20, 11, 3][view.zone[p]]]
    else if (layer === 'land') c = strong[step(Math.log(Math.max(20, view.land[p]) / 20) / Math.log(75))]
    else if (layer === 'services') c = strong[step(service(p))]
    else if (layer === 'around') c = view.around[p] > 0 ? good[step(view.around[p] / .3)] : bad[step(-view.around[p] / .3)]
    else if (layer === 'air') c = bad[step(view.smog[map!.pnode[p]] / 1050)]
    else if (layer === 'crime') c = bad[step((view.crime[map!.pnode[p]] - .5) / 4.5)]
    else if (layer === 'taste') { const x = view.taste[+$<HTMLSelectElement>('taste').value * plots + p]; if (x >= 0) c = strong[step((x - .2) / .6)] }
    else if (u >= 0) {
      if (layer === 'use' || !layer) c = (u === 10 || u === 13 ? shops : u === 11 ? strong : u === 12 ? desks : u < 4 ? homes : firms)[step((view.floors[p] - 1) / 7)]
      else c = strong[step(layer === 'rent' ? (view.rent[p] - 5) / 30 : view.empty[p])]
    }
    return c
  }
}
/** what stands on a tile next to the city: price and payback, or why it is not for sale */
const tag = (t: number) => view!.barred[t] ? ['Not for sale', ['no street yet', 'no building land', 'still being prepared'][view!.barred[t] - 1]] : [million(view!.price[t]), view!.years[t] < 99 ? span(view!.years[t], `tile ${t}`, x => `${Math.max(1, Math.round(x))}`) + ' years' : payback(view!.years[t])]
const draw = () => {
  requestAnimationFrame(draw)
  if (!dirty) return
  dirty = false
  facts(); if (board === 'years') chart()
  if (!map) return
  const { layer, kind } = lens()
  if (!flat()) { if (view && !board) scene?.update({ map, view, city: city && { ...city, proposals: city.proposals.map(q => { const c = plan.get(q.id)?.choice; return shown && q.sites.includes(shown) ? { ...q, pick: q.sites.indexOf(shown) } : typeof c === 'number' ? { ...q, pick: c } : q }) }, spot: shown, roads: layer === 'traffic' ? { cars, jam, bus: LINE } : undefined, layer: !!layer, kind, colour: painter(false, '#ffffff', '#ece9e1', '#f4f5f8', '#d9d2c4'), tag: t => tag(t).join('\n'), tile, plot: picked }); return }
  $('legend').innerHTML = about()
  const w = canvas.clientWidth, h = canvas.clientHeight, d = devicePixelRatio
  if (!w || !h) return
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
  frame(w, h)
  const dark = isDark(), ground = dark ? '#1b1d24' : '#ffffff', civic = dark ? '#e8eaf0' : '#2b303b', empty = dark ? '#272a33' : '#ece9e1', field = dark ? '#1f2c22' : '#e3edd6', sale = land ? '#ffffff' : dark ? '#7fc08c' : '#3d7a4a'
  const label = (text: string, x: number, y: number) => { if (land) { ctx.strokeStyle = '#10251acc'; ctx.lineWidth = 4 / scale; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y) } ctx.fillText(text, x, y) }
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = ground; ctx.fillRect(0, 0, w, h)
  ctx.setTransform(d * scale, 0, 0, d * scale, d * ox, d * oy)
  const { major, over } = map
  ctx.lineCap = 'round'
  if (land) { ctx.drawImage(land, 0, 0, map.size, map.size); ctx.fillStyle = dark ? '#1b1d2466' : '#ffffff26'; ctx.fillRect(0, 0, map.size, map.size); if (view) { dying(view.alive); ctx.drawImage(water!, 0, 0, map.size, map.size) } }
  else { ctx.fillStyle = field; ctx.fillRect(0, 0, map.size, map.size) }
  if (view) {
    const wide = (e: number) => broad(major[e], view!.lanes[e]) * 2 - (major[e] ? 2 : 1)
    ctx.strokeStyle = dark ? '#444a58' : '#ffffff'
    for (let e = 0; e < major.length; e += 2) if (view.built[e] === 1 && !over[e]) { ctx.lineWidth = Math.max(wide(e), .8 / scale); ctx.stroke(streets[e >> 1]) }
    // traffic
    ctx.strokeStyle = dark ? '#8f96a6' : '#5a5f6b'
    for (let e = 0; e < major.length; e += 2) {
      const f = view.flow[e] + view.flow[e + 1]
      if (f < 25 || over[e] || view.built[e] !== 1) continue
      ctx.lineWidth = Math.min(wide(e), 1.2 + Math.sqrt(f) / 11); ctx.stroke(streets[e >> 1])
    }
    // bridges are solid, tunnels dashed, green while being built
    for (let e = 0; e < major.length; e += 2) if (over[e] && view.built[e]) {
      const under = over[e] === 2
      ctx.strokeStyle = view.built[e] === 2 ? '#4cc38a' : under ? '#16181d' : dark ? '#c9cdd6' : '#5a5f6b'
      ctx.lineWidth = under ? 14 : 12; ctx.lineCap = 'butt'; ctx.setLineDash(under ? [24, 14] : []); ctx.stroke(streets[e >> 1])
      ctx.setLineDash([]); ctx.lineCap = 'round'
    }
  }
  const colour = painter(dark, ground, empty, civic)
  ctx.fillStyle = dark ? '#c9cdd6' : '#5a5f6b'; ctx.fill(alley)
  for (let p = 0; p < paths.length; p++) {
    if (view && !view.ready[p]) continue
    ctx.fillStyle = colour(p); ctx.fill(paths[p])
    // shops along the street, below homes or offices
    if (view?.mixed[p] && !view.busy[p] && (layer === 'use' || !layer)) {
      const o = p * 8, q = map.poly, at = (k: number, j: number) => q[o + k * 2 + j] + (q[o + (3 - k) * 2 + j] - q[o + k * 2 + j]) * .28
      ctx.fillStyle = dark ? '#4cc9f0' : '#00708f'; ctx.beginPath(); ctx.moveTo(q[o], q[o + 1]); ctx.lineTo(q[o + 2], q[o + 3]); ctx.lineTo(at(1, 0), at(1, 1)); ctx.lineTo(at(0, 0), at(0, 1)); ctx.fill()
    }
  }
  // land kept for the public: dashed, and filled once the city owns it
  if (view) {
    ctx.strokeStyle = ctx.fillStyle = dark ? '#ff5c93' : '#b3124f'; ctx.lineWidth = 1.5 / scale; ctx.setLineDash([6 / scale, 4 / scale])
    ctx.globalAlpha = .4; ctx.fill(spared); ctx.globalAlpha = 1
    for (let p = 0; p < paths.length; p++) if (view.held[p]) {
      if (view.held[p] === 1) { ctx.globalAlpha = .55; ctx.stroke(paths[p]); ctx.globalAlpha = 1; continue }
      ctx.globalAlpha = view.held[p] === 3 ? .45 : .15; ctx.fill(paths[p]); ctx.globalAlpha = 1; ctx.stroke(paths[p])
    }
    ctx.setLineDash([])
  }
  // the busiest streets last, so that they stay on top
  if (view && layer === 'traffic') for (const e of Array.from({ length: map!.links / 2 }, (_, k) => k * 2).filter(e => view!.built[e] === 1 && over[e] !== 2 && cars(e) >= 5).sort((a, b) => cars(a) - cars(b))) {
    ctx.strokeStyle = jam(e); ctx.lineWidth = Math.max(1.2 / scale, Math.min(34, 2 + Math.sqrt(cars(e)) * .7)); ctx.stroke(streets[e >> 1])
  }
  if (view && layer === 'traffic' && city?.lines.length) {
    ctx.strokeStyle = LINE; ctx.lineWidth = Math.max(5, 2.5 / scale)
    for (const l of city.lines) { ctx.setLineDash(l.ready ? [] : [16, 14]); for (const e of l.links) ctx.stroke(streets[e >> 1]) }
    ctx.setLineDash([]); ctx.fillStyle = '#ffffff'; ctx.lineWidth = Math.max(4, 2 / scale)
    for (const n of new Set(city.lines.flatMap(l => l.stops))) { ctx.beginPath(); ctx.arc(map.nx[n], map.ny[n], Math.max(9, 4 / scale), 0, 7); ctx.fill(); ctx.stroke() }
  }
  if (view) for (let t = 0; t < tilePaths.length; t++) if (view.price[t] < Infinity || view.barred[t]) {
    const barred = view.barred[t] > 0, afford = view.price[t] <= (mine?.rows.at(-1)?.cityCash ?? 0) - held() + (city?.goals.length ? 0 : mine?.rows.at(-1)?.fund ?? 0)
    ctx.strokeStyle = sale; ctx.lineWidth = (t === tile ? 4 : land ? 2 : 1.5) / scale; ctx.setLineDash(t === tile || afford ? [] : [8 / scale, 6 / scale]); if (!barred) ctx.stroke(tilePaths[t])
    const [first, second] = tag(t)
    const size = Math.min(16 / scale, 130)
    if (size * scale >= 11) { ctx.fillStyle = sale; ctx.font = `600 ${size}px Overpass, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = barred ? .75 : 1; label(first, tileMid[t][0], tileMid[t][1] - size * .6)
      ctx.font = `400 ${size * .85}px Overpass, system-ui, sans-serif`; if (ctx.measureText(second).width < map!.size / map!.tiles * .95) label(second, tileMid[t][0], tileMid[t][1] + size * .6); ctx.globalAlpha = 1 }
  }
  ctx.setLineDash([])
  const badge = (list: number[], k: number, back: string, front: string) => {
    const o = list[0] * 8, x = (map!.poly[o] + map!.poly[o + 4]) / 2, y = (map!.poly[o + 1] + map!.poly[o + 5]) / 2, r = 9 / scale
    ctx.fillStyle = back; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.strokeStyle = front; ctx.lineWidth = 1.5 / scale; ctx.stroke()
    ctx.fillStyle = front; ctx.font = `800 ${11 / scale}px Overpass, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(LETTER[k], x, y + .5 / scale)
  }
  for (const f of city?.facilities ?? []) if (kind === undefined || kind < 0 || kind === f.kind) badge(f.plots, f.kind, !f.ready ? '#4cc38a' : f.state < .75 ? '#e8893a' : civic, f.ready && f.state >= .75 ? ground : '#10251a')
  for (const q of city?.proposals ?? []) for (const s of shown && q.sites.includes(shown) ? [shown] : [q.sites[Number(plan.get(q.id)?.choice ?? q.pick)] ?? q.sites[q.pick]]) {
    if (s.links.length) {
      ctx.strokeStyle = dark ? '#ff5c93' : '#b3124f'; ctx.lineWidth = 14
      for (const e of s.links) ctx.stroke(streets[e >> 1])
      if (!s.plots.length) continue
    }
    ctx.strokeStyle = dark ? '#ff5c93' : '#b3124f'; ctx.lineWidth = (s === shown ? 5 : 2) / scale; for (const p of s.plots) ctx.stroke(paths[p])
    for (const list of s.parts ?? [s.plots]) badge(list, q.kind, dark ? '#ff5c93' : '#b3124f', dark ? '#1b1d24' : '#fff')
  }
  if (picked >= 0) { ctx.strokeStyle = dark ? '#fff' : '#111'; ctx.lineWidth = Math.max(3, 2.5 / scale); ctx.stroke(paths[picked]) }
}
const hitTile = (x: number, y: number) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  return tilePaths.findIndex(q => ctx.isPointInPath(q, x, y))
}
const hit = (u: number, v: number) => {
  if (!map) return -1
  const { poly } = map
  for (let p = 0; p < paths.length; p++) {
    if (Math.abs(poly[p * 8] - u) > 400 || Math.abs(poly[p * 8 + 1] - v) > 400) continue
    const q = shapeOf(p), n = q.length / 2
    let inside = false
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = q[i * 2], b = q[i * 2 + 1], c = q[j * 2], d = q[j * 2 + 1]
      if (b > v !== d > v && u < (c - a) * (v - b) / (d - b) + a) inside = !inside
    }
    if (inside) return p
  }
  return -1
}
/** a click at a place on the map, in metres, or straight on a building */
const choose = (x: number, y: number, p = hit(x, y)) => {
  const t = p >= 0 && view?.ready[p] ? map!.ptile[p] : hitTile(x, y)
  picked = tile = -1
  if (t >= 0 && view && !view.open[t]) { if (view.price[t] < Infinity) tile = t; showPlot(null) }
  else if (p >= 0 && mine) { picked = p; post(mine.w, { type: 'plot', plot: p }) }
  else showPlot(map?.plans.some(q => within(q, x, y)) ? { title: 'Land of the city', facts: [['Kept free for', 'a side street']], people: [], more: 0 } : null)
  budget(); dirty = true
}

// ---------- the city in 3D ----------
let scene: CityScene | undefined, solid = false, sceneFor = -1
/** the flat map is on show: in the analysis tab, or as the main view where there is no 3D */
const flat = () => board === 'map' || !solid
/** shows the city, in 3D if this browser can */
const show = async () => {
  solid = !broken
  arrange()
  if (solid) try {
    if (!scene) {
      $('making').textContent = 'Loading the 3D view…'
      const { CityScene } = await import('./city-scene.ts')
      scene ??= new CityScene($<HTMLCanvasElement>('view'))
      scene.onprogress = t => { $('making').textContent = t }
      scene.onpick = (x, y, p) => choose(x, y, p >= 0 ? p : undefined)
      await scene.land.ready
      ;(window as unknown as { cityScene: CityScene }).cityScene = scene
    }
    if (sceneFor !== run) { sceneFor = run; scene.start(home, from) }
  } catch (e) { console.error(e); broken = true; solid = false }
  $('making').textContent = broken ? 'This browser cannot show 3D graphics, so here is the map.' : solid ? $('making').textContent : ''
  arrange()
}
let broken = false

// ---------- the overlay ----------
const TABS = ['years', 'map', 'money'] as const
type Tab = typeof TABS[number]
/** the open tab, or none */
let board: Tab | '' = ''
/** The map and what was picked belong to the analysis tab while that is open, to the main view otherwise. The 3D view rests behind the overlay. */
const arrange = () => {
  const inside = board === 'map'
  if ($('flat').parentElement !== $(inside ? 'slot' : 'stage')) { if (inside) $('slot').append($('flat')); else $('stage').prepend($('flat')) }
  if ($('pick').parentElement !== $(inside ? 'facts' : 'side')) { if (inside) $('facts').prepend($('pick')); else $('side').append($('pick')) }
  $('flat').hidden = !flat(); $('view').hidden = !solid; $('help').hidden = !solid || !!board || !$('day').hidden
  const { layer: l, kind, of } = lens(), what = of && l === 'services' ? `${SERVICE[KINDS[kind!].id]}: strong is well served, pale is out of reach` : LAYER[l] ?? ''
  $('chip').hidden = !l || !!board; $('chip').textContent = `Showing ${what} ×`
  scene?.run(solid && !board); dirty = true
}
const LAYER: Record<string, string> = Object.fromEntries([...$('layers').querySelectorAll('input')].map(i => [i.value, i.labels![0].innerText.trim() || i.labels![0].textContent!.trim()]))
const setLayer = (l: string) => { layer = l; $<HTMLInputElement>(`l-${l || 'none'}`).checked = true; arrange() }
$('chip').onclick = () => { if (lens().of) { plainly = true; arrange() } else setLayer('') }
/** the map follows the project the player looks at */
const consider = (id: number) => { if (id !== considered) { considered = id; arrange() } }
const open = (t: Tab | '') => {
  const before = board
  board = t
  $('board').hidden = $('shade').hidden = !t
  for (const x of TABS) {
    $(`t-${x}`).hidden = x !== t; $(`b-${x}`).setAttribute('aria-expanded', `${x === t}`)
    $(`tab-${x}`).setAttribute('aria-selected', `${x === t}`); $(`tab-${x}`).tabIndex = x === t ? 0 : -1
  }
  arrange(); flow()
  if (t) $(`tab-${t}`).focus(); else if (before) $(`b-${before}`).focus()
}
for (const t of TABS) { $(`b-${t}`).onclick = () => open(board === t ? '' : t); $(`tab-${t}`).onclick = () => open(t) }
$('tabs').addEventListener('keydown', e => {
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? 2 : 0
  if (step && board && (e.target as HTMLElement).role === 'tab') open(TABS[(TABS.indexOf(board) + step) % 3])
})
$('b-goal').onclick = () => open('money')
$('shade').onclick = $('board-close').onclick = () => open('')
addEventListener('keydown', e => { if (e.key === 'Escape' && board && !document.querySelector('dialog[open]')) open('') })

let drag: { x: number; y: number; moved: boolean } | undefined
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId) })
canvas.addEventListener('pointermove', e => {
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return
  panX += dx; panY += dy; drag = { x: e.clientX, y: e.clientY, moved: true }; dirty = true
})
canvas.addEventListener('pointerup', e => {
  if (drag && !drag.moved) { const b = canvas.getBoundingClientRect(); choose((e.clientX - b.left - ox) / scale, (e.clientY - b.top - oy) / scale) }
  drag = undefined
})
const zoomBy = (f: number) => { const z = Math.max(1, Math.min(12, zoom * f)); panX *= z / zoom; panY *= z / zoom; zoom = z; if (z === 1) panX = panY = 0; dirty = true }
canvas.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY / 200)) }, { passive: false })
$('in').onclick = () => zoomBy(1.6); $('out').onclick = () => zoomBy(1 / 1.6)

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const showPlot = (i: PlotInfo | null) => {
  $('house').hidden = !i; $('lot').hidden = tile < 0; $('pick').hidden = !i && tile < 0
  if (!i) return
  $('plot-name').textContent = i.title
  $('plot').innerHTML = `<dl>${i.facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`
    + i.people.map(p => `<p><b>${esc(p.who)}</b><br>${esc(p.why)}</p>`).join('') + (i.more ? `<p>${i.more} standing empty</p>` : '')
}
for (const b of $('pick').querySelectorAll<HTMLButtonElement>('.close')) b.onclick = () => { picked = tile = -1; showPlot(null); dirty = true }

// ---------- proposals ----------
const LETTER = ['P', 'F', '1', 'H', 'W', 'E', 'G', 'D', '2', 'K', 'V', 'U', '★', '↔', 'B', 'O', 'J', 'C', 'T']
const asks = () => $<HTMLSelectElement>('r-wait').value === 'ask'
/** the month of the last budget day */
let settled = 0
/** every New Year the city stops for the budget, if it asks at all */
const due = () => asks() && !!mine && Math.floor(month() / 12) > Math.floor(settled / 12)
/** what there is to pay with, less what was already chosen */
/** what departments keep of the reserve for their own renewals */
const held = () => city?.needs.reduce((s, n) => s + Math.max(0, n.pot), 0) ?? 0
const purse = (): Purse => { const x = mine?.rows.at(-1); return { debt: x?.debt ?? 0, cash: (x?.cityCash ?? 0) - held(), fund: x?.fund ?? 0, lent: 0, spent: 0, income: income() } }
const income = () => mine?.rows.at(-1)?.cityIncome ?? 0
const pays = (p: Proposal, s: SiteInfo, w = purse()) => can(p, s, w)
let listed = ''
let lined = ''
/** What the city saves up for, in this order, how much there is for each, and how long it will take. The buttons stay as they are until the list changes, or a click could miss them. */
const saving = () => {
  const list = city?.goals ?? [], x = mine?.rows.at(-1), key = list.map(g => g.id).join()
  if (key !== lined) {
    lined = key
    const on = document.activeElement as HTMLElement | null, was = on?.closest('#goals') ? [on.dataset.goal, on.dataset.move] : undefined
    $('goals').innerHTML = list.map((g, k) => `<li><div><b></b><small></small><span class="bar"><i class="fund"></i></span></div>${([['up', '↑', 'Earlier', !k], ['down', '↓', 'Later', k === list.length - 1], ['remove', '×', 'Stop saving for this', false]] as const).map(([move, sign, says, off]) => `<button data-goal="${g.id}" data-move="${move}" title="${says}" aria-label="${says}: ${esc(g.name)}"${off ? ' disabled' : ''}>${sign}</button>`).join('')}</li>`).join('')
    // the keyboard stays on the project it moved
    if (was) ($('goals').querySelector<HTMLElement>(`[data-goal="${was[0]}"][data-move="${was[1]}"]:not(:disabled)`) ?? $('goals').querySelector<HTMLElement>(`[data-goal="${was[0]}"]:not(:disabled)`) ?? $('goals').querySelector<HTMLElement>('button:not(:disabled)') ?? $('tab-money')).focus()
  }
  if (!x) return
  const pace = Math.max((x.fund - (mine!.rows.at(-25)?.fund ?? 0)) / 24, 0)
  let before = 0
  list.forEach((g, k) => {
    const li = $('goals').children[k], have = Math.max(0, Math.min(g.price, x.fund - before)), years = (before + g.price - x.fund) / pace / 12
    before += g.price
    li.querySelector('b')!.textContent = g.name
    li.querySelector('small')!.textContent = `${million(have)} of ${million(g.price)}${years <= 0 || !pace ? '' : years < 1.5 ? ', in about a year' : `, in about ${num(years)} years`}${g.bought ? '. The land is bought' : ''}`
    li.querySelector('i')!.style.width = `${have / g.price * 100}%`
  })
  $('goals-none').textContent = list.length ? 'The city saves for the first, then for the next. Building starts by itself once the money is there. How much the city sets aside is up to you, under “What else the city pays for”.' : 'Nothing at the moment. Choose “Save up for” at a proposal the city cannot pay for yet.'
}
const hectares = (m2: number) => m2 < 1000 ? `${num(m2)} m²` : `${(m2 / 1e4).toFixed(1)} ha`
const per = (k: number) => KINDS[k]?.users ?? 'people'
const brings = (s: SiteInfo, k: number, est = (x: number, of: string) => span(x, `${of} ${s.name} ${s.plots[0] ?? s.links[0] ?? ''}`, num)) => s.bus ? `A bus every ${s.bus.every} minutes for about ${est(s.bus.riders, 'riders')} passengers, ${s.bus.drivers ? `${est(s.bus.drivers, 'riders')} of whom drive today` : 'none of whom drive today'}. Costs ${est(s.monthly, 'upkeep')} a month, and fares bring in ${est(s.bus.paid ?? s.bus.riders * val('fare'), 'riders')}.` : s.what === 'extend' && s.name.includes('depot') ? 'Room for more buses, so that another line can follow.' : s.what === 'bridge' || s.what === 'tunnel' ? `${s.opens > 5000 ? `Opens up ${num(s.opens / 10000)} hectares to build on` : `Saves about ${est(s.gain, 'gain')} hours of travel a month`} and opens in ${s.what === 'tunnel' ? 'three' : 'two'} years. Upkeep ${est(s.monthly, 'upkeep')} a month.` : s.what === 'widen' ? `${s.lane ? `Saves bus riders about ${est(s.lane.hours, 'hours')} hours a month${s.lane.drivers ? `, and about ${est(s.lane.drivers, 'riders')} drivers would change to the bus` : ''}.` : `Saves drivers about ${est(s.gain * .5, 'gain')} hours a month.`}${s.strips > .02 * s.price ? ` ${million(s.strips)} of the price buys strips of the plots beside it.` : ''} Upkeep ${est(s.monthly, 'upkeep')} a month.`
  : s.what === 'patch' ? 'Buys a few more years.' : s.what === 'renew' ? 'As good as new.' : s.what === 'cleaner' ? 'As good as new, cleaner and cheaper to run.'
  : s.what === 'rebuild' && k === HALL ? `Desks for ${num(s.room)} people in all, as good as new. The old one stays open while it is built. About ${est(s.monthly, 'upkeep')} a month to run.`
  : s.what === 'rebuild' ? `Room for ${num(s.room)} ${per(k)} in all, as good as new. The old one stays open while it is built.${s.closes ? ` ${s.closes === 1 ? 'Another small one closes' : `${s.closes} other small ones close`} when it opens, and the land is sold.` : ''} About ${est(s.monthly / s.room * 1000, 'upkeep')} a month to run per 1,000 ${per(k)}.`
  : s.what === 'replace' ? `Room for ${num(s.room)}, about ${est(s.monthly / s.room * 1000, 'upkeep')} a month to run per 1,000 people. The old ones close when it opens, and their land is sold.`
  : k === COURT ? `Hears up to ${num(s.room)}${s.what === 'extend' ? ' more' : ''} cases a month, for about ${est(s.monthly, 'upkeep')} a month when busy.${s.what === 'extend' ? ' Every extension costs more than the last.' : ''}`
  : k === HALL ? `Desks for ${num(s.room)}${s.what === 'extend' ? ' more' : ''} people, about ${est(s.monthly, 'upkeep')} a month to run.${s.what === 'extend' ? ' Every extension costs more than the last.' : ''}`
  : k === PRISON ? `Room for ${num(s.room)} prisoners, about ${est(s.monthly, 'upkeep')} a month to run when full.${s.what === 'extend' ? ' Every extension costs more than the last.' : ''}`
  : s.what === 'extend' && k === PARK ? `Room for ${num(s.room)} more people next to the park they use already.`
  : s.what === 'extend' && !s.draw ? `Room for ${num(s.room)} more on the same site. Every extension costs more than the last.`
  : s.draw ? `Draws up to ${est(s.draw, 'gain')} hotel nights a month and costs ${est(s.monthly, 'upkeep')} a month to run.` : `Room for ${num(s.room)}${KINDS[k]?.users ? ` ${per(k)}` : ''}${s.parts ? ' in all' : ''}, about ${est(s.monthly / s.room * 1000, 'upkeep')} a month to run per 1,000 ${per(k)}.${s.route ? ` When it opens, a bus line ${s.route.longer ? 'is made longer to stop there' : 'goes by way of it'}, which makes the way shorter for about ${est(s.route.pupils, 'riders')} pupils and takes ${s.route.buses === 1 ? 'one more bus' : `${s.route.buses} more buses`}.` : ''}${k === PARK && s.closes ? ` It takes the place of ${s.closes === 1 ? 'a pocket park' : `${s.closes} pocket parks`} nearby, whose land is sold when it opens.` : ''}${k === 0 ? ` ${['No cells.', '15 prison cells.', '45 prison cells.'][KINDS[0].names.indexOf(s.name)] ?? ''}` : ''}`
const why = (p: Proposal) => p.topic === 'renew' ? `${p.name}: condition ${Math.round(p.state * 100)}% and getting worse, and the reserve is too low to renew everything as a matter of course.${p.pop ? ` ${num(p.pop)} people ${p.kind === HALL ? 'work there' : 'depend on it'}.` : ''}`
  : p.topic === 'better' ? `${p.name}: works well, but costs a lot to run and fills the air with fumes. A cleaner one would pay for itself within fifteen years.`
  : p.topic === 'replace' ? `Several small ones serve ${num(p.pop)} ${per(p.kind)}. A larger one would cost less over fifteen years, counting repairs, land and trouble for the neighbours.`
  : p.kind === LANDMARK ? `${p.sites[0].what === 'extend' ? 'All landmarks stand, and the city can afford to extend one.' : 'The city can afford something to be proud of.'} Visitors spend their money in hotels, restaurants and shops, so little of it reaches the city itself.`
  : p.kind === STREET && p.sites[0].lane ? `Buses stand in the jams here. ${num(p.sites[0].lane.riders)} people ride along the busiest stretch.`
  : p.kind === STREET ? `Drivers would save about ${num(p.far)} hours a month ${p.cap > 1 ? `at these ${num(p.cap)} jams` : 'at this jam'}.`
  : p.kind === BUS ? `The minister of transport sees where a bus would be quicker than walking or driving.${p.doubt ? ' It costs more than it brings: ways are short, and driving is cheap. Cheaper passes or a charge on commuting by car would fill it, see Taxes and rules.' : ''}`
  : p.kind === CROSSING ? (p.sites[0].what === 'tunnel' ? 'A hill stands in the way of many commuters.' : p.sites[0].opens > 5000 ? 'Little land is left on this side of the water.' : 'Many people take a long way round to the next bridge, or work on their own side of the water because of it.')
  : p.kind === PRISON ? `The city needs about ${num(p.pop)} cells and has ${num(p.cap)}, counting those in police stations. Whoever is sentenced and finds no cell is let go, and others take it as an invitation.`
  : p.kind === COURT ? `About ${num(p.pop)} new cases a month come up, and ${city?.facilities.some(f => f.kind === COURT) ? 'the judges can hear' : 'the court in the next town hears no more than'} ${num(city?.facilities.some(f => f.kind === COURT) ? p.cap : AWAY)}. A case takes ${num(p.far)} months now. If the wait gets long, firms wait for money they are owed and thieves take it as an invitation. After two years a case is dropped.`
  : p.kind === HALL ? `Finance, Planning and Social security have ${num(p.pop)} people, and ${p.cap ? `the city has desks for ${num(p.cap)}${city?.facilities.some(f => f.kind === HALL && !f.ready) ? ', counting what is being built' : ''}` : 'the city has no town hall'}.${p.far ? ` ${num(p.far)} work in rented rooms all over the city and get a quarter less done: figures become vague, permits take longer, and help comes late.` : ' With more people in the city there will soon be too few.'}`
  : p.kind === PARK && !p.far ? `${num(p.pop)} people live near this bank, where nobody can build and nobody can walk either. A park along the water reaches people at every street it passes.`
  : p.kind === PARK ? `${num(p.far)} people have no park within a short walk, or the one they have is overrun.${city!.proposals.filter(q => q.kind === PARK && q.topic === 'build').length > 1 ? ' Each of these is for another district.' : ''}`
  : p.kind === VOCATIONAL && p.cap < 1 ? 'People learn trades on the job. A school would make it up to 40% quicker.'
  : p.kind === UNIVERSITY && p.cap < 1 ? 'There is no research here without a university, and there are no lawyers: firms import what they need to know, and nobody can study.'
  : p.pop * 1.08 > p.cap || p.far < 100 ? `The city has ${num(p.pop)} ${per(p.kind)}, and what it has${p.ahead ? ' or will soon have' : ''} is built for ${num(p.cap)}${p.pop < p.cap ? ', which will be too small in a few years' : ''}.${(mine?.rows.at(-1)?.expect ?? 1) > 1.1 ? ' People expect more per head than they used to, so everything serves fewer of them.' : ''}` : `${num(p.far)} ${per(p.kind)} live too far from what there is${p.ahead ? ' or is planned' : ''}, or it is too crowded.`
const instead = (p: Proposal) => p.late ? ` The city saves up for this: ${p.late}. But people cannot wait that long. What you choose here takes its place on the list, and the savings stay in the fund.` : ''
const piped = (s: SiteInfo) => s.pipe && s.pipe > 300 ? `Includes ${(s.pipe / 1000).toFixed(1)} km of pipe to the water. ` : ''
const neighbours = (s: SiteInfo) => (s.parts ? `${s.area ? `Takes ${hectares(s.area)} in ${s.parts.length} places` : `In ${s.parts.length} places, on land the city has already`}.${s.links.length ? ' Includes wider streets that lead there.' : ''} ` : s.what === 'new' || s.what === 'replace' ? `Takes ${hectares(s.area)}.${s.links.length ? ' Includes wider streets that lead there.' : ''} ` : s.what === 'extend' && s.added ? `Takes ${s.added === 1 ? 'a neighbouring plot' : `${s.added} neighbouring plots`}. ` : s.what === 'rebuild' ? `${s.added ? `Takes ${s.added === 1 ? 'a neighbouring plot' : `${s.added} neighbouring plots`} as well.` : 'Stands on land the city has already.'}${s.links.length ? ' Includes wider streets that lead there.' : ''} ` : '') + piped(s) + around(s)
const around = (s: SiteInfo) => s.what === 'depot' ? 'The depot is a small nuisance for those next door.' : s.what !== 'new' && s.what !== 'replace' && s.what !== 'rebuild' ? '' : s.effect > 0 ? `${s.parts ? 'Good neighbours' : 'A good neighbour'} for the ${num(s.near)} people around ${s.parts ? 'them' : 'it'}.` : `${s.effect < -.2 ? 'Strong' : s.effect < -.06 ? 'Some' : 'Little'} nuisance for the ${num(s.near)} people around ${s.parts ? 'them' : 'it'}.`
/** where only one of several buildings is still possible, that one is on the list already */
const twice = (p: Proposal, s: SiteInfo, i: number) => p.sites.slice(0, i).some(x => x.name === s.name && x.plots[0] === s.plots[0]) && plan.get(p.id)?.choice !== i
const advice = (p: Proposal, i: number) => i === p.pick ? p.doubt ? '<b>Not recommended.</b> ' : '<b>Recommended.</b> ' : ''
/** where the money comes from, if not from the reserve */
const terms = (p: Proposal, s: SiteInfo, w: Purse) => { const { fund, loan } = bill(p, s, w); return loan > .01 * s.price ? ` Needs a loan of ${million(loan)}: ${small(loan * annuity(p.rate, TERM))} a month for ${TERM} years, at ${(p.rate * 100).toFixed(1)}% interest.` : fund > .01 * s.price ? ` Takes ${million(fund)} from the savings.` : '' }
const wanted = (on: boolean) => { $('wanted').hidden = !on; $('ask').setAttribute('aria-expanded', `${on}`); if (!on && shown) { shown = undefined; dirty = true } }
$('ask').onclick = () => { if (due()) { const on = !!$('day').hidden || !!board; if (board) open(''); showDay(on); return } const on = !!$('wanted').hidden || !!board; if (board) open(''); wanted(on) }
$('wanted-close').onclick = () => { wanted(false); $('ask').focus() }
const wishes = () => {
  saving()
  // what can wait is answered on the budget day
  const cash = purse().cash, all = city?.proposals ?? [], list = asks() ? [] : all, later = asks() ? all : [], day = due()
  const key = list.map(p => p.id + p.sites.map(s => +(cash >= s.price) + +pays(p, s)).join('')).join() + '/' + later.map(p => p.id + +p.urgent).join() + day + (city?.goals.map(g => g.name).join() ?? '')
  if (!all.length || day) wanted(false)
  // leave the buttons alone while nothing changed, or a click could miss them
  if (key === listed) return
  $('ask').hidden = !all.length && !day; $('ask').classList.toggle('calm', !due())
  $('ask').textContent = day ? `Budget for year ${year()}` : list.length ? `${list.length} proposal${list.length > 1 ? 's' : ''}` : `${later.length} for the budget`
  listed = key
  const goals = city?.goals ?? [], full = goals.length >= GOALS
  const option = (p: Proposal, s: SiteInfo, i: number) => { const able = pays(p, s), never = !able && (s.gone || s.what === 'widen' || full); return `<div data-of="${p.id}" data-site="${i}"${able ? '' : never ? ' class="out"' : ' class="later"'}><button data-id="${p.id}" data-choice="${i}"${able ? '>' : never ? ' disabled>' : ' data-save="1">Save up for: '}${s.name}: ${million(s.price)}</button><p>${advice(p, i)}${brings(s, p.kind)} ${neighbours(s)}${s.gone ? ' No longer possible there.' : !able ? ` Neither the reserve nor savings or a loan can pay for it now.${s.what === 'widen' ? '' : full ? ` The city already saves up for ${GOALS} projects. Remove one under Cash flow first.` : goals.length ? ` Would come after: ${goals.at(-1)!.name}.` : ''}` : terms(p, s, purse())}</p></div>` }
  $('proposals').innerHTML = (list.length ? '<p>Life goes on meanwhile.</p>' + list.map(p => `<article><h3>${LETTER[p.kind]} · ${TOPIC[p.kind]}</h3><p>${why(p)}${instead(p)}</p>${p.sites.map((s, i) => twice(p, s, i) ? '' : option(p, s, i)).join('')}<button data-id="${p.id}" data-choice="later">${p.kind === BUS ? 'Not for five years' : 'Not for two years'}</button></article>`).join('') : '')
    + (later.length ? `<article><h3>For the budget of year ${year() + 1}</h3><p>You decide about these at New Year.${later.some(p => p.urgent) ? ' What is urgent costs more than the ministers may still spend this year.' : ''}</p><ul>${later.map(p => `<li data-of="${p.id}" data-site="${p.pick}"><button data-show="${p.id}">${LETTER[p.kind]} · ${TOPIC[p.kind]}${p.name ? `: ${p.name}` : ''}${p.urgent ? ' <em>urgent</em>' : ''}</button></li>`).join('')}</ul></article>` : '')
}

// ---------- the budget day ----------
const year = () => 1 + Math.floor(month() / 12)
/** what was chosen for each proposal, in the order it was chosen; nothing is final before the budget is accepted */
const plan: Choices = new Map()
/** projects whose approval the city has yet to confirm, and those it could not approve */
let pending: string[] = [], failed: string[] = []
/** the budget day the page was opened for */
let opened = 0
/** last year's tax rates, which its income came from */
let taxed = { incomeTax: 0, landTax: 0 }, taxYear = 0
const TAXES = ['incomeTax', 'landTax'] as const
/** what else can be set, by department: the same in the yearly budget and under Cash flow */
const RULES: Record<number, (keyof Policy)[]> = {
  [FINANCE]: ['services', 'save'], [PLANNING]: ['maxCoverage', 'floorsCentre', 'floorsInner', 'floorsOuter', 'fumesCentre', 'fumesInner', 'fumesOuter'],
  [TRANSPORT]: ['streets', 'bus', 'fare', 'carTax', 'works'], [SECURITY]: ['police', 'fire'], [UTILITIES]: ['water', 'power', 'waste', 'sewage'], [HEALTH]: ['hospital'],
  [EDUCATION]: ['school', 'secondary', 'vocational', 'university', 'retrain'], [SOCIAL]: ['support', 'pension', 'retire', 'childcare'], [CULTURE]: ['park', 'touristTax'],
}
/** the setting of a rule, and for services what comes of it */
const reads = (id: string) => { const q = KINDS.some(k => k.id === id) ? mine?.rows.at(-1)?.[id as keyof Stats] as number | undefined : undefined; return `${rules.find(r => r.id === id)!.show(val(id))}${q === undefined ? '' : `, ${Math.round(Math.min(1, q) * 100)}% quality`}` }
/** a slider in the table is being moved: the table must not be drawn anew under it */
let sliding = false
/** The amounts follow from the parts given. In the yearly budget they count once it is accepted, otherwise at once. */
const fix = (d: number) => {
  if (due() || !city) return
  accepted = amounts(city, given, ahead()); applyRules()
  marks.push({ month: month(), mine: true, text: `${DEPARTMENTS[d]}: ${given.has(d) ? `${given.get(d)}% ${d === TRANSPORT ? 'of what good streets need' : 'of the staff it asks for'}` : 'automatic'}` })
}
/** first the overview by department, then, if you like, the projects next to a larger map */
let review = false
/** The part of the staff it asks for that the budget gives a department, in percent, and for Transport the part of what good streets cost. Those not in here get what they need. It stays from year to year while the amount follows the need. */
const given = new Map<number, number>()
const growth = () => grown(mine!.rows)
/** how much more is needed in the average month of the year ahead, seen from today */
const ahead = () => (1 + growth()) / 2
const service = (d: number, part: number) => serves(city!, d, part, ahead())
/** what more and less than today do, by department */
const EFFECT: Record<number, [string, string]> = {
  [FINANCE]: ['Within a year figures become exact again, and proposals come sooner.', 'With less than 90% of the staff, figures become ranges within a year, and proposals come later or miss the best site.'],
  [PLANNING]: ['Within a year building permits, new streets and land come sooner.', 'With less than 90% of the staff, building permits, new streets and the next purchase of land take longer.'],
  [TRANSPORT]: ['Over the next years streets get better: faster, and with fewer accidents.', 'Over the next years streets wear out: slower, and with more accidents.'],
  [SECURITY]: ['Within months people feel safer, less is stolen, and courts catch up.', 'Within months people feel less safe and more is stolen. Courts take longer, and prisons can hold fewer.'],
  [UTILITIES]: ['Service gets better within months.', 'Service gets worse within months, and with less than 90% of the staff plants wear out faster.'],
  [HEALTH]: ['Care gets better within months, and people live a little longer.', 'Care gets worse within months, and people die sooner.'],
  [EDUCATION]: ['Lessons get better within months; years later so do skills.', 'Lessons get worse within months; years later people are less skilled and fewer do research.'],
  [SOCIAL]: ['Within a year help reaches the poor and those out of work sooner, and fewer of them steal.', 'With less than 90% of the staff, the poor and those out of work wait for help, and more of them steal.'],
  [CULTURE]: ['Within months parks and landmarks please more.', 'Within months parks and landmarks please less and draw fewer visitors. With less than 90% of the staff they wear out faster.'],
}
/** the part a department has today */
const today = (d: number) => d === TRANSPORT ? Math.max(0, Math.min(200, (-over([REPAIRS], d) / 12 - city!.needs[d].repairs) / Math.max(1, city!.needs[d].streets) * 100)) : city!.funded[d] * 100
/** what an item costs in the year ahead: as the budget says, or as last year */
const item = (i: number, d: number) => given.has(d) && (i === STAFF || i === RUNNING || i === REPAIRS) ? service(d, given.get(d)!)[i] : -over([i], d) * (i === REPAID ? 1 : growth())
/** what renewals cost a department in the year ahead: what it puts by for them out of a fixed amount, or as last year */
const renewing = (d: number) => given.has(d) ? service(d, given.get(d)!)[RENEWALS] : renews() ? -over([RENEWALS], d) : 0
const costs = (d: number) => COSTS.reduce((s, i) => s + item(i, d), 0)
const showDay = (on: boolean) => {
  const main = document.querySelector('main')!
  main.classList.toggle('review', on && review); $('day-overview').hidden = review; $('day-review').hidden = !review
  if ($('day').hidden === !on) { if (on) arrange(); return }
  $('day').hidden = !on; main.classList.toggle('day', on); if (due()) $('ask').setAttribute('aria-expanded', `${on}`)
  if (!on) shown = undefined
  arrange()
}
const step = (to: boolean) => { review = to; plainly = false; if (!to) shown = undefined; else if (!city?.proposals.some(p => p.id === considered)) considered = inOrder()[0]?.id ?? -1; showDay(true); daily(); $('day-main').scrollTop = 0; $('day-title').focus({ preventScroll: true }) }
/** the projects as they are listed: by department, those for the same service next to each other, what is urgent first */
const inOrder = () => [...city!.proposals].sort((a, b) => inCharge(a.kind) - inCharge(b.kind) || a.kind - b.kind || +b.urgent - +a.urgent)
$('day-back').onclick = () => { step(false); $('day-open').focus() }
$('day-open').onclick = () => step(true)
const left = (but = -1) => leaves(city, plan, purse(), but)
const clash = (p: Proposal, s: SiteInfo) => clashes(city, plan, p, s)
/** how many projects the city would save up for */
const queued = (but = -1) => (city?.goals.length ?? 0) + [...plan].filter(([id, c]) => c.save && id !== but && !city?.proposals.find(p => p.id === id)?.late).length
const over = (items: number[], d = -1) => { const m = city?.accounts; let s = 0; if (m) for (let k = 0; k < DEPARTMENTS.length; k++) if (d < 0 || d === k) for (const i of items) s += m[k * ITEMS.length + i] * 12; return s }
const COSTS = [STAFF, RUNNING, REPAIRS, SUPPORT, REPAID]
/** projects chosen to be built, by department or all */
const chosen = (d = -1) => [...plan].flatMap(([id, c]) => { const p = city?.proposals.find(x => x.id === id); return p && c.choice !== 'later' && !c.save && (d < 0 || inCharge(p.kind) === d) ? [{ p, s: p.sites[c.choice] }] : [] })
/** the year ahead, as if people and wages changed as last year */
const forecast = () => {
  const c = city!, land = c.taxable * taxed.landTax / 100, wages = Math.max(0, over([INCOME], FINANCE) - land)
  const g = growth(), est = { incomeTax: wages * g * val('incomeTax') / Math.max(1, taxed.incomeTax), landTax: c.taxable * val('landTax') / 100 }
  const inc = (over([INCOME]) - land - wages) * g + est.incomeTax + est.landTax, w = left(), start = purse()
  const costly = DEPARTMENTS.reduce((s, _, d) => s + costs(d), 0) + w.pay * 12, renew = DEPARTMENTS.reduce((s, _, d) => s + renewing(d), 0), urgent = inc * val('urgent') / 100, spend = costly + renew + w.spent + urgent
  // it sets aside only what is left once a third of a month's income is in the purse, see `sim.ts`
  const goal = c.goals[0]?.price ?? 0, before = start.cash + inc - spend + w.fromFund + w.lent
  const aside = Math.max(0, Math.min(inc * val('save') / 100, Math.max(inc / 4, goal * 1.1) - w.fund, before - .3 * inc / 12))
  return { est, inc, w, start, urgent, spend, aside, end: before - aside }
}
const renews = () => $<HTMLInputElement>('r-renew').checked
const amount = (x: number) => Math.abs(x) < 5000 ? '–' : small(Math.abs(x))
/** the same for the year ahead, as well as Finance can tell; `sure` is the part that is known */
const guess = (x: number, key: string, sure = 0) => Math.abs(x) < 5000 ? '–' : span(Math.abs(x), key, small, Math.abs(Math.abs(x) - sure))
/** what a department spends for certain: its chosen projects, and the amount the budget fixes for it */
const sure = (d: number) => building(d) + (given.has(d) ? total(service(d, given.get(d)!)) : 0)
const building = (d = -1) => chosen(d).reduce((s, y) => s + y.s.price, 0)
/** the figures that follow a slider while it moves */
const sum = () => {
  if (!city || !mine) return
  const f = forecast(), text = (id: string, s: string) => { const e = document.getElementById(id); if (e) e.textContent = s }
  for (const id of TAXES) text(`do-${id}`, `${rules.find(r => r.id === id)!.show(val(id))}: ${span(f.est[id], id, million)}`)
  text('do-urgent', `${val('urgent')}% of income: ${span(f.urgent, 'n-income', million)}`)
  for (const id of RULES[+line] ?? []) text(`do-${id}`, reads(id))
  const d = +line
  if (line && d >= 0 && document.getElementById('d-give')) {
    const x = given.get(d), now = Math.round(today(d)), keep = span(total(service(d, now)), `keep ${d}`, small), what = d === TRANSPORT ? 'of what good streets need' : 'of the staff it asks for'
    text('do-give', x === undefined ? 'automatic' : `${x}% ${what}: ${small(total(service(d, x)))}`)
    text('give-means', `Keeping today's service, with ${now}% ${what}, takes about ${keep}. ${x === undefined ? `${d === TRANSPORT ? 'Streets get the part of taxes set below.' : 'It gets what it needs, as far as the money lasts.'} Move the slider to fix an amount.` : x === now ? '' : EFFECT[d]?.[x > now ? 0 : 1] ?? ''}`)
    text(`n-${d}`, guess(costs(d) + (d === FINANCE ? f.w.pay * 12 : 0) + renewing(d) + building(d), `n-${d}`, sure(d)))
  }
  const { all, top } = spending()
  all.forEach((parts, d) => document.getElementById(`bar-${d}`)?.querySelectorAll('i').forEach((i, k) => { i.style.width = long(parts[k], top) }))
  text('n-income', guess(f.inc, 'n-income')); text('n-urgent', guess(f.urgent, 'n-income')); text('n-spend', guess(f.spend, 'n-spend', building()))
  // the reserve is a small difference between two large figures: an error in those weighs more
  const [worst, best] = range(f.end, 'end', f.inc * .3)
  const kept = held()
  const how = f.w.fromFund > 5000 ? f.w.lent > 5000 ? 'savings and loans' : 'savings' : 'loans'
  $('day-sum').innerHTML = (kept > 5000 ? `<dt>Put by for renewals</dt><dd>${million(kept)}</dd>` : '') + ([['Income', f.inc, f.inc], ['Expenses', -f.spend, f.spend - building()], [`From ${how}`, f.w.fromFund + f.w.lent, 0], [`Set aside, ${val('save')}% at most`, -f.aside, f.aside]] as [string, number, number][]).filter(([, x], i) => i < 2 || Math.abs(x) > 5000).map(([a, x, size], i) => `<dt>${a}</dt><dd>${x < 0 && blur() && size ? '−' : ''}${blur() && size ? span(Math.abs(x), ['n-income', 'n-spend', '', 'aside'][i], million, size).replace(' to ', x < 0 ? ' to −' : ' to ') : million(x)}</dd>`).join('') + (worst >= 0 || best < 0 ? '' : `<dt class="short"><b>Reserve</b>, from ${million(f.start.cash)} to anything from</dt><dd class="short"><b>${million(worst)} to ${million(best)}</b></dd>`) + (worst < 0 && best >= 0 ? '' : best < 0 ? `<dt class="short"><b>Missing</b>: the city would have to borrow, or departments do with less staff</dt><dd class="short"><b>${worst === best ? million(-f.end) : `${million(-best).replace(/ m$/, '')} to ${million(-worst)}`}</b></dd>` : `<dt><b>Reserve</b>, from ${million(f.start.cash)} to about</dt><dd><b>${worst === best ? million(f.end) : `${million(worst).replace(/ m$/, '')} to ${million(best)}`}</b></dd>`)
}
/** a bar with one part after another, on a scale all bars of a table share */
const bar = (top: number, parts: [string, number][], id = '') => `<span class="bar" aria-hidden="true"${id && ` id="${id}"`}>${parts.map(([k, v]) => `<i class="${k}" style="width:${long(v, top)}"></i>`).join('')}</span>`
const long = (v: number, top: number) => `${Math.max(0, Math.min(100, v / top * 100)).toFixed(1)}%`
/** what each department costs and invests in the year ahead, and the longest bar */
const spending = () => { const pay = left().pay * 12, all = DEPARTMENTS.map((_, d) => [costs(d) + (d === FINANCE ? pay : 0), renewing(d) + building(d)]); return { all, top: Math.max(1, ...all.map(([a, b]) => a + b)) } }
/** the open line of the overview */
let line = ''
/** where the staff of Finance, Planning and Social security works */
const desks = () => { const { clerks, seated } = city!, rest = clerks - seated; return `<p>Finance, Planning and Social security share the town hall. ${rest > 0 ? `${num(rest)} of their ${num(clerks)} people have no desk there. They work in rented rooms and get a quarter less done.` : `There is a desk for each of their ${num(clerks)} people.`}</p>` }
/** last year's crime, for the budget of Security */
const lawful = () => {
  const year = mine!.rows.slice(-12), sum = (f: (r: Stats) => number) => year.reduce((s, r) => s + f(r), 0), last = year.at(-1)!, free = sum(r => r.released), dropped = sum(r => r.lapsed)
  return `<p>Thefts last year: ${num(sum(r => r.thefts))}, ${num(last.crime * 100)}% of what people are used to. ${num(sum(r => r.solved))} were solved. In prison now: ${num(last.inmates)}, with room for ${num(last.cells)}.${free ? ` ${num(free)} were let go because no cell was free.` : ''}</p><p>Courts heard ${num(sum(r => r.heard))} cases, thefts and disputes, of ${num(sum(r => r.cases))} new ones. A case takes about ${num(last.courtWait)} months.${last.courtWait > 5 && !city!.facilities.some(f => f.kind === COURT && f.ready) ? ` The court in the next town hears only ${num(AWAY)} a month.${city!.facilities.some(f => f.kind === UNIVERSITY && f.ready) ? '' : ' The city cannot have its own before it has a university, for judges have to study.'}` : ''}${dropped >= 1 ? ` ${num(dropped)} were dropped after two years.` : ''}</p>`
}
/** last year next to the year ahead; a line opens to show what it is made of, or what can be changed there */
const overview = () => {
  const c = city!, w = left(), on = document.activeElement as HTMLElement | null, was = on?.dataset.line, { all, top } = spending()
  const row = (id: string, name: string, last: string, next: string, cell = '', under = '') => `<tr><th scope="row"><button data-line="${id}" aria-expanded="${line === id}">${name}</button>${under}</th><td>${last}</td><td${cell ? ` id="${cell}"` : ''}>${next}</td></tr>`
  const part = (name: string, last: number, next: number, attrs = '', key = '', colour = 'firm') => Math.abs(last) < 5000 && Math.abs(next) < 5000 ? '' : `<tr class="part"${attrs}><th scope="row">${name}${colour && bar(top, [[colour, next]])}</th><td>${amount(last)}</td><td>${key ? guess(next, key) : amount(next)}</td></tr>`
  const slider = (id: string) => { const r = rules.find(x => x.id === id)!; return `<label for="d-${id}"><span>${id === 'urgent' ? 'At most' : r.label}</span><output id="do-${id}"></output><input id="d-${id}" data-rule="${id}" type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${val(id)}"></label>` }
  const more = (inside: string) => `<tr class="part"><td colspan="3" class="set">${inside}</td></tr>`
  /** what is worn out, and how the minister pays for it */
  const upkeep = (d: number) => {
    const { renewals, worn, pot } = c.needs[d], fixed = given.has(d)
    if (renewals < 5e3 / 12) return ''
    const says = [worn > 5000 ? `Renewing what is due within a year would cost ${small(worn)}.` : 'Nothing is due for renewal within a year.']
    if (fixed) says.push(`Its amount includes ${small(renewals * 12 * ahead())} a year for this, and its minister decides when to renew what.${worn > Math.max(5000, pot) ? asks() ? ' What it cannot pay for comes to your next budget.' : ' What it cannot pay for waits.' : ''}`)
    if (pot > 5000) says.push(`${small(pot)} is put by for it already${fixed ? '' : ', and goes back to the reserve if you fix no amount'}.`)
    else if (pot < -5000) says.push(`It has spent ${small(-pot)} ahead${fixed ? ', and makes do with less staff until that is made up for' : ''}.`)
    return `<p>${says.join(' ')}</p>`
  }
  /** the amount a department gets, next to what keeps today's service */
  const dial = (d: number) => {
    const now = Math.round(today(d)), x = given.get(d)
    return `<label for="d-give"><span>${d === TRANSPORT ? 'For streets' : 'For staff'}</span><output id="do-give"></output><input id="d-give" data-give="${d}" type="range" min="${LEAST[d] * 100}" max="${d === TRANSPORT ? 200 : 130}" step="5" value="${x ?? now}"></label><p id="give-means"></p>${upkeep(d)}${d === TRANSPORT && mine!.rows.length > 12 ? `<p>Accidents last year: ${num(mine!.rows.slice(-12).reduce((s, r) => s + r.accidents, 0))}, with ${num(mine!.rows.slice(-12).reduce((s, r) => s + r.killed, 0))} killed.</p>` : ''}${d === SECURITY && mine!.rows.length > 12 ? lawful() : ''}${d === FINANCE || d === PLANNING || d === SOCIAL ? desks() : ''}${x === undefined ? '' : `<button data-auto="${d}">Back to automatic</button>`}`
  }
  /** its rules; the staff of single services decides what it asks for */
  const settings = (d: number) => (d === PLANNING || !RULES[d].some(id => KINDS.some(k => k.id === id)) ? '' : `<h3>${d === HEALTH || d === CULTURE ? 'What it asks for' : 'What it asks for, by service'}</h3>`) + RULES[d].map(slider).join('')
  let html = row('income', 'Taxes and other income', amount(over([INCOME])), '', 'n-income') + (line !== 'income' ? '' : DEPARTMENTS.map((name, d) => part(d === FINANCE ? 'Taxes and sales' : name, over([INCOME], d), over([INCOME], d) * growth(), '', '', '')).join('')) + (line === 'income' ? more(TAXES.map(slider).join('') + '<p>An estimate, as if people and wages changed as last year.</p>') : '')
  DEPARTMENTS.forEach((name, d) => {
    const pay = d === FINANCE ? w.pay * 12 : 0, plans = chosen(d), next = costs(d) + pay + renewing(d) + plans.reduce((s, x) => s + x.s.price, 0)
    html += row(`${d}`, name, amount(over([...COSTS, RENEWALS, BUILDING], d)), guess(next, `n-${d}`, sure(d)), `n-${d}`, bar(top, [['firm', all[d][0]], ['cash', all[d][1]]], `bar-${d}`))
    if (line === `${d}`) html += ((COSTS.map(i => part(ITEMS[i], over([i], d), item(i, d) + (i === REPAID ? pay : 0), '', given.has(d) && (i === STAFF || i === RUNNING || i === REPAIRS) ? '' : `n-${d}`)).join('') + part(ITEMS[RENEWALS], over([RENEWALS], d), renewing(d), '', given.has(d) ? '' : `n-${d}`, 'cash') + part(ITEMS[BUILDING], over([BUILDING], d), 0)
      + plans.map(({ p, s }) => part(`${TOPIC[p.kind]}: ${s.name}`, 0, s.price, ` data-of="${p.id}" data-site="${p.sites.indexOf(s)}"`, '', 'cash')).join('')) || more('Nothing last year, and nothing planned.')) + more((c.needs[d].staff + c.needs[d].streets > 5e3 / 12 ? dial(d) : '') + settings(d))
  })
  const { spent, names } = c.rushed
  if (asks()) html += row('urgent', 'Urgent matters', '', '', 'n-urgent') + (line === 'urgent' ? more(slider('urgent') + `<p>During the year ministers deal with failing services and heavy jams by themselves, up to this amount. What costs more waits for the next budget.</p><p>${names.length ? `Last year: ${million(spent)}, booked with the departments. ${names.map(esc).join(', ')}.` : 'Last year nothing was spent on this.'}</p>`) : '')
  html += `<tr class="all"><th scope="row">All expenses</th><td>${amount(over([...COSTS, RENEWALS, BUILDING]))}</td><td id="n-spend"></td></tr>`
  $('day-table').innerHTML = html
  if (was) $('day-table').querySelector<HTMLElement>(`[data-line="${was}"]`)?.focus({ preventScroll: true })
  else if (on?.id && !on.isConnected) document.getElementById(on.id)?.focus({ preventScroll: true })
  $('day-last').textContent = due() ? `Year ${year() - 1}` : 'Last 12 months'; $('day-next').textContent = due() ? `Year ${year()}` : 'Next 12 months'
  const n = c.proposals.length, k = chosen().length
  $('day-open').hidden = !n; $('day-open').textContent = `Review investment projects (${n})`
  const share = k === n ? n === 1 ? 'The proposed project is' : n === 2 ? 'Both proposed projects are' : `All ${n} proposed projects are` : k ? `${k} of ${n} proposed projects ${k > 1 ? 'are' : 'is'}` : n === 1 ? 'The proposed project is not' : `None of the ${n} proposed projects is`
  $('day-planned').textContent = (blur() ? 'Finance has too few people, so it can only give ranges for the year ahead. ' : '') + (!n ? 'The departments propose no new projects this year.' : `${share} part of this budget.${k === n ? '' : n === 1 ? ' It would need savings or a loan, or is not recommended.' : k ? ' The others would need savings or a loan, or are not recommended.' : ' They would need savings or a loan, or are not recommended.'}`)
}
$('day-table').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-auto]'); if (b) { const d = +b.dataset.auto!; given.delete(d); fix(d); overview(); sum(); $('d-give').focus() } })
$('day-table').addEventListener('input', e => { const i = e.target as HTMLInputElement; sliding = true; if (i.dataset.give) { given.set(+i.dataset.give, +i.value); sum() } })
// the lines below the slider follow once it stands still
$('day-table').addEventListener('change', e => { sliding = false; const d = (e.target as HTMLElement).dataset.give; if (d) { fix(+d); overview(); sum(); $('d-give').focus({ preventScroll: true }) } })
$('day-table').onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-line]'); if (b) { line = line === b.dataset.line ? '' : b.dataset.line!; daily(); flow() } }
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { sliding = false })
/** The table of the yearly budget is also the one under Cash flow: it moves to where it is looked at. */
const flow = () => {
  const home = $(board === 'money' ? 'accounts' : 'day-overview'), table = $('ledger')
  if (table.parentElement !== home) { if (board === 'money') home.append(table); else home.prepend(table) }
  if (board === 'money' && city && mine && !sliding && !pending.length) { overview(); sum() }
}
for (const type of ['input', 'change']) $('day-table').addEventListener(type, e => { const i = e.target as HTMLInputElement, r = i.dataset.rule && $<HTMLInputElement>(`r-${i.dataset.rule}`); if (!r) return; r.value = i.value; r.dispatchEvent(new Event(type, { bubbles: true })); sum() })
const daily = () => {
  if (!due()) { showDay(false); return }
  if (pending.length || !city || sliding) return
  // the taxes in the sliders are still those of last year
  if (opened !== month()) { opened = month(); plan.clear(); failed = []; recommend(city, plan, purse()); review = false; showDay(true); $('day-main').scrollTop = 0; if (!board && !document.querySelector('dialog[open]')) $('day-title').focus({ preventScroll: true }) }
  for (const [id, c] of [...plan]) { const p = city.proposals.find(x => x.id === id); if (!p || c.choice !== 'later' && !c.save && !pays(p, p.sites[c.choice], left(id))) plan.delete(id) }
  $('day-title').textContent = review ? `Projects for year ${year()}` : `Budget for year ${year()}`
  overview()
  if (review && !city.proposals.some(p => p.id === considered)) consider(inOrder()[0]?.id ?? -1)
  const goals = city.goals
  const choice = (p: Proposal, value: string, text: string, checked: boolean, extra = '', attrs = '', off = false) => `<label class="choice${off ? ' off' : ''}"${attrs}><input type="radio" id="c-${p.id}-${value}" name="c-${p.id}" value="${value}"${checked ? ' checked' : ''}${off ? ' disabled' : ''}><span>${text}${extra}</span></label>`
  const option = (p: Proposal, s: SiteInfo, i: number) => {
    const c = plan.get(p.id), on = c?.choice === i, alone = pays(p, s), w = left(p.id), taken = clash(p, s), able = pays(p, s, w) && !taken, save = on ? c!.save : !able && !alone && !s.gone && s.what !== 'widen', full = save && !p.late && queued(p.id) >= GOALS
    const note = s.gone ? 'No longer possible there.' : !save && taken ? 'Another of your choices needs the same ground.' : able && !save ? on ? `${neighbours(s)}${terms(p, s, w)}` : '' : alone ? 'Too expensive together with your other choices.' : full ? `Too expensive for now, and the city already saves up for ${GOALS} projects.` : save ? `Too expensive for now.${goals.length ? ` Would come after: ${goals.at(-1)!.name}.` : ''}` : 'Too expensive for now.'
    return choice(p, `${i}`, `<b>${save && !full ? 'Save up for: ' : ''}${s.name}</b><b class="cost">${million(s.price)}</b>`, on, `<small>${advice(p, i)}${brings(s, p.kind)} ${note}</small>`, ` data-of="${p.id}" data-site="${i}"`, !able && (!save || full))
  }
  const was = document.activeElement?.id
  $('day-projects').innerHTML = (failed.length ? `<p class="short" role="alert">No longer possible: ${failed.join(', ')}. Everything else is approved.</p>` : '') + (city.proposals.length ? inOrder().map((p, i, all) => `${i && inCharge(all[i - 1].kind) === inCharge(p.kind) ? '' : `<h3>${DEPARTMENTS[inCharge(p.kind)]}</h3>`}<fieldset data-project="${p.id}"><legend>${LETTER[p.kind]} · ${TOPIC[p.kind]}${p.urgent ? ' <em>urgent</em>' : ''}</legend><p>${why(p)}${instead(p)}</p>${p.sites.map((s, i) => twice(p, s, i) ? '' : option(p, s, i)).join('')}${choice(p, 'later', p.kind === BUS ? 'Not for five years' : 'Not for two years', plan.get(p.id)?.choice === 'later')}${choice(p, 'open', 'Leave it for the next budget', !plan.has(p.id))}</fieldset>`).join('') : '<p>The departments propose nothing new this year.</p>')
  if (was?.startsWith('c-')) $(was)?.focus({ preventScroll: true })
  $<HTMLButtonElement>('day-accept').disabled = false
  sum()
}
$('day-projects').addEventListener('change', e => {
  const i = e.target as HTMLInputElement, id = +i.name.slice(2), p = city?.proposals.find(x => x.id === id)
  if (!p) return
  plan.delete(id)
  if (i.value !== 'open') {
    const choice = i.value === 'later' ? 'later' as const : +i.value
    // one remedy at a time, as in `answer` of `services.ts`
    if (choice !== 'later' && p.kind < ESSENTIAL && p.topic !== 'renew') for (const q of city!.proposals) if (q !== p && q.kind === p.kind && q.topic !== 'renew' && plan.get(q.id)?.choice !== 'later') plan.delete(q.id)
    plan.set(id, { choice, /** a loan for one project may leave enough for the next */ save: choice !== 'later' && !pays(p, p.sites[choice], left(id)) })
  }
  daily(); dirty = true
})
$('day-close').onclick = () => { showDay(false); $('ask').focus() }
$('day-accept').onclick = () => {
  if (!mine) return
  $<HTMLButtonElement>('day-accept').disabled = true; failed = []; pending = []
  if (given.size || accepted) {
    accepted = amounts(city!, given, ahead())
    applyRules()
  }
  // building first: what the city saves up for afterwards must not lock the savings
  const rank = (c: { choice: number | 'later'; save: boolean }) => c.choice === 'later' ? 2 : c.save ? 1 : 0
  for (const [id, c] of [...plan].sort((a, b) => rank(a[1]) - rank(b[1]))) {
    const p = city!.proposals.find(x => x.id === id)!, name = c.choice === 'later' ? TOPIC[p.kind] : p.sites[c.choice].name
    if (c.choice !== 'later') marks.push({ month: month(), mine: true, text: `${c.save ? 'You save for' : 'You chose'}: ${name}` })
    pending.push(name); post(mine.w, { type: 'answer', id, choice: c.choice, save: c.save })
  }
  plan.clear()
  if (!pending.length) settle()
}
/** the new year begins */
const settle = () => { settled = month(); listed = ''; showDay(false); wishes(); dirty = true; tick() }
/** the city confirms one answer after the other */
const confirmed = (ok: boolean) => {
  const name = pending.shift()
  if (name === undefined) return
  if (!ok) failed.push(name)
  if (!pending.length) { if (failed.length) step(true); else settle() }
}
/** shows a site on the map and, in 3D, flies there */
const visit = (s: SiteInfo | undefined) => { shown = s; dirty = true; if (s && !flat()) scene?.visit(s) }
let going = 0
for (const type of ['pointerover', 'focusin', 'change']) for (const box of ['proposals', 'day-projects', 'day-table']) $(box).addEventListener(type, e => {
  const o = (e.target as HTMLElement).closest<HTMLElement>('[data-site]'), p = o && city?.proposals.find(x => x.id === +o.dataset.of!), to = p ? p.sites[+o!.dataset.site!] : undefined
  if (type !== 'change' && to === shown) return
  clearTimeout(going)
  if (type === 'change') visit(to)
  else {
    shown = to; dirty = true
    // the city moves there once the pointer rests on it, not for everything it passes on its way
    if (to && box === 'day-projects') going = window.setTimeout(() => { if (shown === to) visit(to) }, 250)
  }
})
for (const type of ['pointerover', 'focusin']) $('day-projects').addEventListener(type, e => { const f = (e.target as HTMLElement).closest<HTMLElement>('[data-project]'); if (f) consider(+f.dataset.project!) })
$('day').addEventListener('pointerleave', () => { if (shown) { shown = undefined; dirty = true } })

const news = (c: PublicInfo) => {
  city = c; shown = undefined
  // nothing is left to choose from: the minister has to look again
  if (asks() && mine) for (const p of c.proposals) if (p.sites.every(s => s.gone)) post(mine.w, { type: 'answer', id: p.id, choice: 0 })
  c.proposals = c.proposals.filter(p => !p.sites.every(s => s.gone))
  for (const n of c.news) marks.push(n)
  wishes()
  founded ??= c.culture
  const share = (x: number) => `${Math.round(x * 100)}%`
  $('culture').innerHTML = c.culture.map((t, i) => `<tr><th scope="row">${LIKES[i]}</th><td>${share(t.keen)}</td><td>${share(t.cool)}</td><td>${share(founded![i].keen)}</td></tr>`).join('')
  $('trades').innerHTML = c.trades.map(t => `<tr><th scope="row">${t.name[0].toUpperCase()}${t.name.slice(1)}</th><td>${num(t.pay)}</td><td>${num(t.open)}</td></tr>`).join('')
  const short = DEPARTMENTS.map((name, d) => ({ name, part: c.funded[d], staff: c.accounts[d * ITEMS.length + STAFF] })).filter((d, k) => d.staff && d.part < .98 && accepted?.[k] == null).sort((a, b) => a.part - b.part)
  $('funded').textContent = short.length ? `Money is short. Of the staff they ask for, the budget pays: ${short.map(d => `${d.name} ${Math.round(d.part * 100)}%`).join(', ')}. Raise taxes, spend less elsewhere, or ask for less.` : ''
}
$('proposals').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('button')
  if (b?.dataset.show) { const p = city?.proposals.find(x => x.id === +b.dataset.show!); visit(p?.sites[p.pick]); return }
  if (b && mine) { const p = city?.proposals.find(x => x.id === +b.dataset.id!), pick = b.dataset.choice!, s = p?.sites[+pick]; if (s) marks.push({ month: month(), mine: true, text: `${b.dataset.save ? 'You save for' : 'You chose'}: ${s.name}` }); for (const o of $('proposals').querySelectorAll('button')) o.disabled = true; listed = ''; post(mine.w, { type: 'answer', id: +b.dataset.id!, choice: pick === 'later' ? 'later' : +pick, save: !!b.dataset.save }) }
})
$('goals').onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (b && mine) post(mine.w, { type: 'goal', id: +b.dataset.goal!, move: b.dataset.move as Move }) }
$('r-wait').addEventListener('change', () => { settled = month(); listed = ''; wishes(); daily(); tick() })
$('taste').innerHTML = LIKES.map((x, i) => `<option value="${i}">${x}</option>`).join('')
$('taste').onchange = () => { setLayer('taste') }
$('kind').innerHTML = '<option value="-1">Weakest of all nine</option>' + KINDS.map((k, i) => `<option value="${i}">${SERVICE[k.id]}</option>`).join('')
$('kind').onchange = () => { setLayer('services') }

// ---------- city purse and land ----------
/** the department whose line is open; -1: the whole city, -2: none */
const budget = () => {
  const x = mine?.rows.at(-1), top = view ? view.years.reduce((b, y, t) => view!.price[t] < Infinity && (b < 0 || y < view!.years[b]) ? t : b, -1) : -1
  if (!x || !view) return
  const t = tile >= 0 ? tile : top, price = t < 0 ? Infinity : view.price[t], years = t < 0 ? Infinity : view.years[t]
  $('purse').innerHTML = [['Income a month', million(x.cityIncome)], ['Left over a month', million(x.cityNet)], ['Needed for renewal', `${million(x.provision)} a month`], ...held() > 5000 ? [['Put by for them', `${million(held())} of the reserve`]] : [], ['Land', `${x.tiles} of ${view.open.length} tiles`]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')
  if (year() !== taxYear) {
    // last year's income came from the rates that held until now
    taxYear = year(); taxed = { incomeTax: val('incomeTax'), landTax: val('landTax') }
    // without a yearly budget, fixed amounts follow the city at New Year by themselves
    if (!asks() && given.size && city) { accepted = amounts(city, given, ahead()); applyRules() }
  }
  daily(); flow()
  const says = `${price === Infinity ? '' : `costs ${million(price)}. ${years < Infinity ? `Judging by land values and building next to it, it pays for itself in about ${span(years, `tile ${t}`, x => num(Math.max(1, x)))} years.` : 'The city spends more than it takes in, so new land would not pay for itself.'}`}`
  $('offer').textContent = `This tile ${says}`
  $('best').textContent = city?.landIn ? `Planning has too few people and is still preparing the next purchase of land: about ${city.landIn} more months.` : top < 0 ? 'There is no more land to buy.' : tile >= 0 ? '' : `The most promising tile ${says} Pick a framed tile next to the city to buy it.`
  const b = $<HTMLButtonElement>('buy'), savings = (city?.goals.length ? 0 : x.fund) - held()
  b.disabled = tile < 0 || price > x.cityCash + savings
  b.textContent = tile < 0 ? 'Pick a tile next to the city' : price > x.cityCash + savings ? 'Not enough in reserve' : `Buy for ${million(price)}`
}
$('buy').onclick = () => { if (mine && tile >= 0) post(mine.w, { type: 'buy', tile }) }

// ---------- charts ----------
const series: { key: keyof Stats; label: string; show: (v: number) => string }[] = [
  { key: 'pop', label: 'People', show: v => Math.round(v).toLocaleString('en-GB') },
  { key: 'rent', label: 'Rent per m²', show: v => v.toFixed(1) },
  { key: 'vacancy', label: 'Empty homes', show: v => `${(v * 100).toFixed(1)}%` },
  { key: 'unemployment', label: 'Unemployed', show: v => `${(v * 100).toFixed(1)}%` },
  { key: 'wage', label: 'Monthly wage', show: v => Math.round(v).toLocaleString('en-GB') },
  { key: 'land', label: 'Land per m²', show: v => Math.round(v).toLocaleString('en-GB') },
  { key: 'crime', label: 'Thefts, 100% is usual', show: v => `${Math.round(v * 100)}%` },
  { key: 'wellbeing', label: 'Well-being', show: v => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}` },
  { key: 'busShare', label: 'Take the bus to work', show: v => `${(v * 100).toFixed(1)}%` },
  { key: 'bikeShare', label: 'Cycle to work', show: v => `${(v * 100).toFixed(1)}%` },
  { key: 'cityCash', label: 'City reserve', show: million },
  { key: 'debt', label: 'City owes to banks', show: million },
  { key: 'service', label: 'Public services', show: v => `${Math.round(Math.min(1, v) * 100)}%` },
  { key: 'woods', label: 'Trees standing', show: v => `${Math.round(v * 100)}%` },
  { key: 'expect', label: 'Services people expect', show: v => `${Math.round(v * 100)}%` },
  { key: 'unserved', label: 'Left, no services', show: num },
  { key: 'freeHours', label: 'Free hours a week', show: v => v.toFixed(1) },
  { key: 'restaurants', label: 'Restaurants', show: num },
  { key: 'carePlaces', label: 'In childcare', show: v => `${Math.round(v * 100)}%` },
  { key: 'learning', label: 'Learning a trade', show: num },
  { key: 'tech', label: 'Technology level', show: v => v.toFixed(2) },
  { key: 'exportShare', label: 'Jobs in export firms', show: v => `${Math.round(v * 100)}%` },
  { key: 'labs', label: 'Research firms', show: num },
  { key: 'officeJobs', label: 'People in offices', show: num },
  { key: 'lawJobs', label: 'People in law firms', show: num },
  { key: 'courtWait', label: 'Months a court case takes', show: v => v.toFixed(1) },
  { key: 'nights', label: 'Hotel nights a month', show: num },
  { key: 'condition', label: 'Condition of public buildings', show: v => `${Math.round(v * 100)}%` },
  { key: 'level', label: 'Local cost level', show: v => `${Math.round(v * 100)}%` },
  { key: 'roads', label: 'Kilometres of street', show: num },
  { key: 'bridges', label: 'Bridges', show: num },
  { key: 'tunnels', label: 'Tunnels', show: num },
  { key: 'exports', label: 'Exports per import', show: v => v.toFixed(2) },
]
$('charts').innerHTML = series.map(s => `<figure><figcaption>${s.label}<b id="v-${s.key}"></b></figcaption><svg id="c-${s.key}" preserveAspectRatio="none" viewBox="0 0 300 70" role="img" aria-label="${s.label} over time"></svg></figure>`).join('')
/** the top bar */
const facts = () => {
  const x = mine?.rows.at(-1)
  if (!x) return
  // a city that is being opened has figures, but nothing to see yet
  if (view) $('status').textContent = `Year ${1 + (x.month / 12 | 0)}, month ${1 + x.month % 12}${trouble ? ` · ${trouble}` : ''}`
  $('pop').textContent = num(x.pop); $('cash').textContent = million(x.cityCash)
  // how much of a year's income there is of each
  const year = mine!.rows.slice(-12), income = year.reduce((s, r) => s + r.cityIncome, 0) / year.length * 12
  const funds = ([['cash', 'Reserve', x.cityCash], ['fund', 'Savings', x.fund], ['debt', 'Owed to banks', x.debt]] as const).map(([id, name, v]) => ({ id, name, v, part: income > 0 ? Math.max(0, Math.min(1, v / income)) : 0 }))
  $('bars').querySelectorAll('i').forEach((i, k) => { i.style.width = `${funds[k].part * 100}%` })
  $('bars').ariaLabel = `${funds.map(f => `${f.name} ${million(f.v)}`).join(', ')}. A full bar is a year's income.`
  $('b-money').title = `Cash flow. ${$('bars').ariaLabel}`
  if (board === 'money') $('funds').innerHTML = funds.map(f => `<span>${f.name}</span><b>${million(f.v)}</b><span class="bar"><i class="${f.id}" style="width:${f.part * 100}%"></i></span>`).join('')
  const g = city?.goals[0], more = (city?.goals.length ?? 0) - 1
  $('b-goal').hidden = !g
  if (g) { const part = Math.max(0, Math.min(1, x.fund / g.price)); $('goal-short').textContent = `${g.name} ${Math.floor(part * 100)}%${more > 0 ? ` +${more}` : ''}`; $('goal-bar').style.width = `${part * 100}%`; $('b-goal').title = `Saving up for: ${g.name}, ${million(x.fund)} of ${million(g.price)}${more > 0 ? `. Then: ${city!.goals.slice(1).map(q => q.name).join(', ')}` : ''}` }
  $('live').textContent = `The city you have now needs ${(mine!.ms * 12 / 1000).toFixed(1)} s per year.`
}
const chart = () => {
  if (!mine?.rows.length) return
  const a = mine.rows, b = twin?.rows ?? [], from = Math.min(12, a.length - 1), n = a.length
  const every = Math.max(1, Math.ceil((n - from) / 300))
  for (const s of series) {
    const smooth = s.key === 'exports' ? 12 : 1
    const at = (r: Stats[], i: number) => { let t = 0, c = 0; for (let k = Math.max(0, i - smooth + 1); k <= i; k++) { t += r[k][s.key]; c += s.key === 'exports' ? r[k].imports : 1 } return t / c }
    const pts = (r: Stats[]) => { const o: [number, number][] = []; for (let i = from; i < Math.min(r.length, n); i += every) o.push([i, at(r, i)]); return o }
    const p = pts(a), q = pts(b), own = p.map(v => v[1]), other = q.map(v => v[1])
    let lo = Math.min(...own), hi = Math.max(...own)
    // your city sets the scale: a twin far off leaves the chart instead of flattening your line
    const room = hi - lo > Math.abs(hi) * .05 ? 2 * (hi - lo) : Infinity, low = Math.min(lo, ...other), high = Math.max(hi, ...other), off = q.length > 0 && (low < lo - room || high > hi + room)
    lo = Math.max(low, lo - room); hi = Math.min(high, hi + room)
    if (hi - lo < Math.abs(hi) * .05 + 1e-6) { hi += Math.abs(hi) * .03 + .01; lo -= Math.abs(lo) * .03 }
    const X = (i: number) => (i - from) / Math.max(1, n - 1 - from) * 300, Y = (v: number) => 66 - (v - lo) / (hi - lo) * 62
    const line = (o: [number, number][]) => o.map(([i, v], k) => `${k ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('')
    $(`c-${s.key}`).innerHTML = marks.filter(m => m.mine && m.month > from).map(m => `<path class="mark" d="M${X(m.month)} 0V70"/>`).join('') + (q.length ? `<path class="twin" d="${line(q)}"/>` : '') + `<path class="mine" d="${line(p)}"/>`
    $(`v-${s.key}`).textContent = s.show(at(a, n - 1)) + (off ? ` (twin ${s.show(at(b, Math.min(b.length, n) - 1))})` : '')
  }
  $('log').textContent = marks.length ? marks.slice(-4).map(m => `Year ${1 + (m.month / 12 | 0)}: ${m.text}`).join(' · ') : 'Change a rule: a line marks the month, and the thin line shows the same city without it.'
}

// ---------- reports ----------
/** Saves what is on show, and all it takes to get there again, to inbox/. Only Vite's own server can do that, so a built page has no such button. */
let journal: ((j: Extract<FromWorker, { type: 'journal' }>) => void) | undefined
if (import.meta.env.DEV) {
  const dialog = $<HTMLDialogElement>('report'), text = $<HTMLTextAreaElement>('report-text'), image = $<HTMLImageElement>('report-image'), save = $<HTMLButtonElement>('report-save'), out = $('report-out'), open = $<HTMLButtonElement>('report-open')
  let ready: { picture: string; state: object } | undefined, was = true
  const after = () => new Promise(done => requestAnimationFrame(done))
  const value = (id: string) => $<HTMLInputElement | HTMLSelectElement>(id).value
  const take = async () => {
    // the months under way have to end first, so that picture and journal show the same one
    while (mine?.busy || !view) await new Promise(done => setTimeout(done, 30))
    const j = await new Promise<Extract<FromWorker, { type: 'journal' }>>(done => { journal = done; post(mine!.w, { type: 'journal' }) })
    dirty = true; await after(); await after()
    // a 3D picture can only be read right after it was drawn
    const three = !flat() && !!scene?.look
    if (three) scene!.land.frame()
    const box = three ? $<HTMLCanvasElement>('view') : canvas, land = three ? scene!.land : undefined
    return { picture: box.toDataURL('image/png'), state: {
      month: j.month, fingerprint: j.fingerprint, options: j.options, land: j.land, deeds: j.deeds,
      view: { board, look: three ? '3d' : 'map', layer, kind: value('kind'), taste: value('taste'), plot: picked, tile, zoom, panX, panY, camera: land?.camera.position.toArray(), target: land?.controls.target.toArray(), width: box.clientWidth, height: box.clientHeight, dark: isDark() },
      proposals: city?.proposals, stats: mine!.rows.at(-1), browser: navigator.userAgent,
    } }
  }
  const resume = () => { playing = was; buttons(); tick() }
  open.hidden = false
  open.onclick = async () => {
    open.disabled = true; was = playing; playing = false; buttons()
    try {
      ready = await take()
      image.src = ready.picture; out.textContent = ''; save.disabled = false
      dialog.showModal(); text.focus()
    } catch (e) { console.error(e); $('making').textContent = 'The report could not be made.'; resume() }
    open.disabled = false
  }
  dialog.onclose = () => { ready = undefined; image.removeAttribute('src'); resume() }
  $('report-cancel').onclick = () => dialog.close()
  $('report-form').onsubmit = async e => {
    e.preventDefault()
    if (!ready || save.disabled) return
    save.disabled = true; out.textContent = 'Saving…'
    try {
      const r = await fetch('/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text.value, ...ready }) })
      if (!r.ok) throw new Error(await r.text() || r.statusText)
      text.value = ''; dialog.close()
    } catch (e) { out.textContent = `Not saved: ${e instanceof Error ? e.message : e}`; save.disabled = false }
  }
}
addEventListener('resize', () => { dirty = true })
new MutationObserver(() => { dirty = true }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
showRules(); showPlot(null); buttons(); open(''); void begin(); requestAnimationFrame(draw)
