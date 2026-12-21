import type { FromWorker, PlotInfo, ToWorker, View } from './worker.ts'
import type { Policy, Stats, World } from './sim.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const SIDES: Record<string, number> = { 5000: 14, 10000: 18, 25000: 26, 50000: 34, 100000: 44 }
const spawn = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
const post = (w: Worker, m: ToWorker) => w.postMessage(m)

type Mapping = Extract<FromWorker, { type: 'map' }>
interface City { w: Worker; rows: Stats[]; busy: boolean; ms: number }
let mine: City | undefined, twin: City | undefined
let map: Mapping | undefined, view: View | undefined, playing = true, picked = -1, layer = 'use', run = 0
let paths: Path2D[] = [], marks: { month: number; text: string }[] = []
let zoom = 1, panX = 0, panY = 0

// ---------- rules ----------
const rules: { id: keyof Policy; label: string; min: number; max: number; step: number; start: number; show: (v: number) => string }[] = [
  { id: 'maxFloors', label: 'Height limit', min: 1, max: 12, step: 1, start: 8, show: v => `${v} floors` },
  { id: 'maxCoverage', label: 'Plot coverage', min: 20, max: 70, step: 5, start: 55, show: v => `${v}%` },
  { id: 'landTax', label: 'Land tax', min: 0, max: 8, step: .5, start: 1, show: v => `${v}% a year` },
  { id: 'incomeTax', label: 'Income tax', min: 5, max: 40, step: 1, start: 15, show: v => `${v}%` },
  { id: 'streets', label: 'Street budget', min: 0, max: 30, step: 1, start: 15, show: v => `${v}% of taxes` },
  { id: 'carTax', label: 'Commuting by car', min: 0, max: 600, step: 20, start: 0, show: v => v ? `+${v} a month` : 'no charge' },
]
const percent = new Set(['maxCoverage', 'landTax', 'incomeTax', 'streets'])
$('rules').innerHTML = rules.map(r => `<label for="r-${r.id}"><span>${r.label}</span><output id="o-${r.id}"></output><input id="r-${r.id}" type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${r.start}"></label>`).join('')
  + `<label class="check" for="r-zoning"><input id="r-zoning" type="checkbox"><span>Shops and firms only in the centre</span></label>`
const val = (id: string) => +$<HTMLInputElement>(`r-${id}`).value
const policy = (): Policy => ({ ...Object.fromEntries(rules.map(r => [r.id, val(r.id) / (percent.has(r.id) ? 100 : 1)])), zoning: $<HTMLInputElement>('r-zoning').checked } as unknown as Policy)
const world = (): World => ({ exportPrice: +$<HTMLInputElement>('w-export').value / 100, interest: +$<HTMLInputElement>('w-interest').value / 100 })
const showRules = () => {
  for (const r of rules) $(`o-${r.id}`).textContent = r.show(val(r.id))
  $('o-export').textContent = `${$<HTMLInputElement>('w-export').value}%`; $('o-interest').textContent = `${$<HTMLInputElement>('w-interest').value}%`
}
const month = () => mine?.rows.length ?? 0
const applyRules = (e?: Event) => {
  showRules()
  if (!mine) return
  post(mine.w, { type: 'rules', policy: policy(), world: world() })
  // the twin feels the same world, but never your rules
  if (twin) post(twin.w, { type: 'rules', policy: startPolicy, world: world() })
  const t = e?.target as HTMLElement | undefined
  if (e?.type === 'change' && t) marks.push({ month: month(), text: t.closest('label')?.innerText.replace(/\s+/g, ' ').trim() ?? '' })
}
let startPolicy = policy()
for (const id of ['rules', 'world']) { $(id).addEventListener('input', showRules); $(id).addEventListener('change', applyRules) }

// ---------- running ----------
const start = () => {
  const id = ++run, people = +$<HTMLSelectElement>('size').value, seed = +$<HTMLInputElement>('seed').value || 1
  mine?.w.terminate(); twin?.w.terminate()
  const options = { seed, people, side: SIDES[people], days: 7 as const, samples: 40, rentSpeed: 1, wageSpeed: 1, carCost: 1 }
  marks = []; view = undefined; map = undefined; picked = -1; zoom = 1; panX = panY = 0; showPlot(null)
  startPolicy = policy()
  $('status').textContent = 'Founding the city…'
  const make = (main: boolean): City => {
    const c: City = { w: spawn(), rows: [], busy: true, ms: 0 }
    c.w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (id !== run) return
      if (data.type === 'map') { if (main) { map = data; outline() } c.busy = false; post(c.w, { type: 'rules', policy: startPolicy, world: world() }); tick() }
      else if (data.type === 'state') { c.busy = false; c.ms = c.ms ? c.ms * .8 + data.ms * .2 : data.ms; c.rows.push(...data.stats); if (data.view) view = data.view; if (main && picked >= 0) post(c.w, { type: 'plot', plot: picked }); dirty = true; tick() }
      else if (data.type === 'plot') { if (data.plot === picked) showPlot(data.lines) }
      else if (data.type === 'error') { playing = false; $('status').textContent = data.text; buttons() }
    }
    c.w.onerror = () => { $('status').textContent = 'The simulation could not start in this browser.' }
    post(c.w, { type: 'new', options })
    return c
  }
  mine = make(true); twin = $<HTMLInputElement>('twin').checked ? make(false) : undefined
}
let last = 0, waiting = 0
const tick = () => {
  if (!playing || !mine || mine.busy || twin?.busy || waiting) return
  const speed = +$<HTMLSelectElement>('speed').value, wait = last + 1000 / speed - performance.now()
  if (wait > 4) { waiting = window.setTimeout(() => { waiting = 0; tick() }, wait); return }
  last = performance.now()
  // redraw the map a few times a second even when months fly by
  const n = speed > 100 ? Math.max(1, Math.min(12, Math.round(150 / Math.max(1, mine.ms)))) : 1
  mine.busy = true; post(mine.w, { type: 'step', months: n, view: true })
  if (twin) { twin.busy = true; post(twin.w, { type: 'step', months: n, view: false }) }
}
const buttons = () => { $('play').textContent = playing ? 'Pause' : 'Play' }
$('play').onclick = () => { playing = !playing; buttons(); tick() }
$('restart').onclick = () => { playing = true; buttons(); start() }
$('size').onchange = $('twin').onchange = () => { playing = true; buttons(); start() }
$('speed').onchange = () => tick()
$('layers').addEventListener('change', e => { layer = (e.target as HTMLInputElement).value; dirty = true })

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
const outline = () => {
  const { poly } = map!
  paths = Array.from({ length: poly.length / 8 }, (_, p) => {
    const q = new Path2D(), o = p * 8
    q.moveTo(poly[o], poly[o + 1]); for (let k = 1; k < 4; k++) q.lineTo(poly[o + k * 2], poly[o + k * 2 + 1])
    q.closePath(); return q
  })
  dirty = true
}
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches }
const mixHex = (a: string, b: string, t: number) => {
  const h = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  return `rgb(${[0, 1, 2].map(i => Math.round(h(a, i) + (h(b, i) - h(a, i)) * t)).join()})`
}
const shades = (a: string, b: string) => Array.from({ length: 24 }, (_, i) => mixHex(a, b, i / 23))
const legend: Record<string, string> = {
  use: 'Darker means taller. <i class="home"></i> homes <i class="firm"></i> workplaces <i class="shop"></i> with a shop <i class="site"></i> building site',
  rent: 'Rent per m²: pale is 5, strong is 35 or more a month', land: 'Land value per m²: pale is 20, strong is 1,500 or more', empty: 'Share of homes or premises standing empty: strong is all',
}
const draw = () => {
  requestAnimationFrame(draw)
  if (!dirty) return
  dirty = false
  chart()
  if (!map) return
  const w = canvas.clientWidth, h = canvas.clientHeight, d = devicePixelRatio
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d) }
  scale = Math.min(w, h) / (map.size + 130) * zoom; ox = w / 2 - map.size / 2 * scale + panX; oy = h / 2 - map.size / 2 * scale + panY
  const dark = isDark(), ground = dark ? '#1b1d24' : '#ffffff', empty = dark ? '#272a33' : '#ece9e1'
  ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = ground; ctx.fillRect(0, 0, w, h)
  ctx.setTransform(d * scale, 0, 0, d * scale, d * ox, d * oy)
  const { nx, ny, from, to, major } = map
  ctx.lineCap = 'round'
  if (view) for (const [big, lo, hi] of [[0, 25, 1e9], [1, 25, 1e9]]) {
    ctx.strokeStyle = dark ? '#7f8696' : '#5a5f6b'
    for (let e = 0; e < from.length; e += 2) {
      const f = view.flow[e] + view.flow[e + 1]
      if (major[e] !== big || f < lo || f > hi) continue
      ctx.lineWidth = Math.min(13, 1.2 + Math.sqrt(f) / 11)
      ctx.beginPath(); ctx.moveTo(nx[from[e]], ny[from[e]]); ctx.lineTo(nx[to[e]], ny[to[e]]); ctx.stroke()
    }
  }
  const homes = shades(dark ? '#6b5a1d' : '#ffe58a', dark ? '#ffd23f' : '#d99100'), firms = shades(dark ? '#5c2340' : '#f5a3bf', dark ? '#ff5c93' : '#b3124f'), shops = shades(dark ? '#1f4a5e' : '#8fd6ea', dark ? '#4cc9f0' : '#00708f')
  const strong = shades(dark ? '#33313f' : '#f0ecf7', dark ? '#c9a2ff' : '#5b1fa8')
  const step = (x: number) => Math.max(0, Math.min(23, x * 23 | 0))
  for (let p = 0; p < paths.length; p++) {
    let c = empty
    if (view) {
      const u = view.use[p]
      if (view.busy[p]) c = dark ? '#3fae6a' : '#4cc38a'
      else if (layer === 'land') c = strong[step(Math.log(Math.max(20, view.land[p]) / 20) / Math.log(75))]
      else if (u >= 0) {
        if (layer === 'use') c = (u === 10 ? shops : u < 4 ? homes : firms)[step((view.floors[p] - 1) / 7)]
        else c = strong[step(layer === 'rent' ? (view.rent[p] - 5) / 30 : view.empty[p])]
      }
    }
    ctx.fillStyle = c; ctx.fill(paths[p])
  }
  if (picked >= 0) { ctx.strokeStyle = dark ? '#fff' : '#111'; ctx.lineWidth = Math.max(3, 2.5 / scale); ctx.stroke(paths[picked]) }
  $('legend').innerHTML = legend[layer]
}
const hit = (x: number, y: number) => {
  if (!map) return -1
  const u = (x - ox) / scale, v = (y - oy) / scale, { poly } = map
  for (let p = 0; p < paths.length; p++) {
    let inside = false
    for (let i = 0, j = 3; i < 4; j = i++) {
      const a = poly[p * 8 + i * 2], b = poly[p * 8 + i * 2 + 1], c = poly[p * 8 + j * 2], d = poly[p * 8 + j * 2 + 1]
      if (b > v !== d > v && u < (c - a) * (v - b) / (d - b) + a) inside = !inside
    }
    if (inside) return p
  }
  return -1
}
let drag: { x: number; y: number; moved: boolean } | undefined
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId) })
canvas.addEventListener('pointermove', e => {
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return
  panX += dx; panY += dy; drag = { x: e.clientX, y: e.clientY, moved: true }; dirty = true
})
canvas.addEventListener('pointerup', e => {
  if (drag && !drag.moved) { const b = canvas.getBoundingClientRect(); picked = hit(e.clientX - b.left, e.clientY - b.top); if (picked >= 0 && mine) post(mine.w, { type: 'plot', plot: picked }); else showPlot(null); dirty = true }
  drag = undefined
})
const zoomBy = (f: number) => { const z = Math.max(1, Math.min(12, zoom * f)); panX *= z / zoom; panY *= z / zoom; zoom = z; if (z === 1) panX = panY = 0; dirty = true }
canvas.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY / 200)) }, { passive: false })
$('in').onclick = () => zoomBy(1.6); $('out').onclick = () => zoomBy(1 / 1.6)

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const showPlot = (i: PlotInfo | null) => {
  $('plot').innerHTML = i ? `<h2>${esc(i.title)}</h2><dl>${i.facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`
    + i.people.map(p => `<p><b>${esc(p.who)}</b><br>${esc(p.why)}</p>`).join('') + (i.more ? `<p>${i.more} standing empty</p>` : '')
    : '<h2>Who lives here?</h2><p>Click a building to meet its residents or firms and see why they moved there.</p>'
}

// ---------- charts ----------
const series: { key: keyof Stats; label: string; show: (v: number) => string }[] = [
  { key: 'pop', label: 'People', show: v => Math.round(v).toLocaleString('en-GB') },
  { key: 'rent', label: 'Rent per m²', show: v => v.toFixed(1) },
  { key: 'vacancy', label: 'Empty homes', show: v => `${(v * 100).toFixed(1)}%` },
  { key: 'unemployment', label: 'Unemployed', show: v => `${(v * 100).toFixed(1)}%` },
  { key: 'wage', label: 'Monthly wage', show: v => Math.round(v).toLocaleString('en-GB') },
  { key: 'land', label: 'Land per m²', show: v => Math.round(v).toLocaleString('en-GB') },
  { key: 'wellbeing', label: 'Well-being', show: v => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}` },
  { key: 'exports', label: 'Exports for 1 of imports', show: v => v.toFixed(2) },
]
$('charts').innerHTML = series.map(s => `<figure><figcaption>${s.label}<b id="v-${s.key}"></b></figcaption><svg id="c-${s.key}" preserveAspectRatio="none" viewBox="0 0 300 70" role="img" aria-label="${s.label} over time"></svg></figure>`).join('')
const chart = () => {
  if (!mine?.rows.length) return
  const a = mine.rows, b = twin?.rows ?? [], from = Math.min(12, a.length - 1), n = a.length, x = a[n - 1]
  $('status').textContent = `Year ${1 + (x.month / 12 | 0)}, month ${1 + x.month % 12}`
  $('live').textContent = `${(mine.ms * 12 / 1000).toFixed(1)} s per year`
  const every = Math.max(1, Math.ceil((n - from) / 300))
  for (const s of series) {
    const smooth = s.key === 'exports' ? 12 : 1
    const at = (r: Stats[], i: number) => { let t = 0, c = 0; for (let k = Math.max(0, i - smooth + 1); k <= i; k++) { t += r[k][s.key]; c += s.key === 'exports' ? r[k].imports : 1 } return t / c }
    const pts = (r: Stats[]) => { const o: [number, number][] = []; for (let i = from; i < Math.min(r.length, n); i += every) o.push([i, at(r, i)]); return o }
    const p = pts(a), q = pts(b), all = [...p, ...q].map(v => v[1])
    let lo = Math.min(...all), hi = Math.max(...all)
    if (hi - lo < Math.abs(hi) * .05 + 1e-6) { hi += Math.abs(hi) * .03 + .01; lo -= Math.abs(lo) * .03 }
    const X = (i: number) => (i - from) / Math.max(1, n - 1 - from) * 300, Y = (v: number) => 66 - (v - lo) / (hi - lo) * 62
    const line = (o: [number, number][]) => o.map(([i, v], k) => `${k ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('')
    $(`c-${s.key}`).innerHTML = marks.filter(m => m.month > from).map(m => `<path class="mark" d="M${X(m.month)} 0V70"/>`).join('') + (q.length ? `<path class="twin" d="${line(q)}"/>` : '') + `<path class="mine" d="${line(p)}"/>`
    $(`v-${s.key}`).textContent = s.show(at(a, n - 1))
  }
  $('log').textContent = marks.length ? marks.slice(-4).map(m => `Year ${1 + (m.month / 12 | 0)}: ${m.text}`).join(' · ') : 'Change a rule: a line marks the month, and the thin line shows the same city without it.'
}
addEventListener('resize', () => { dirty = true })
new MutationObserver(() => { dirty = true }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
showRules(); showPlot(null); buttons(); start(); requestAnimationFrame(draw)
