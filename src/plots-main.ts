// Test page for T120: plots cut from the block as they are bought. Drawing only.
import { area, settle, type Event, type Piece, type Point } from './blocks.ts'
import { CITIES } from './plots-cities.ts'
import { Rng } from './rng.ts'

const $ = <T extends Element>(id: string) => document.getElementById(id) as unknown as T
const num = (x: number) => Math.round(x).toLocaleString('en-GB')
const input = (id: string) => $<HTMLInputElement>(id)
const svg = $<SVGSVGElement>('view'), NS = 'http://www.w3.org/2000/svg'
interface Shown { el: SVGPolygonElement; when: number; event: Event; nth: number }
let shown: Shown[] = [], turn = 1, run = 0, picked: SVGPolygonElement | undefined
const view = { x: 0, y: 0, wide: 700 }

for (const c of CITIES) $<HTMLSelectElement>('city').append(new Option(`City ${c.seed}`, String(c.seed)))
const city = () => CITIES.find(c => c.seed === +$<HTMLSelectElement>('city').value) ?? CITIES[0]
const old = () => document.querySelector<HTMLInputElement>('input[name=view]:checked')!.value === 'old'
const shape = (at: ArrayLike<number>[] | Point[], kind: string) => { const el = document.createElementNS(NS, 'polygon'); el.setAttribute('points', at.map(q => `${q[0]},${-q[1]}`).join(' ')); el.setAttribute('class', kind); svg.append(el); return el }
const pairs = (q: number[]): Point[] => Array.from({ length: q.length / 2 }, (_, k) => [q[k * 2], q[k * 2 + 1]] as const)
const aim = () => { const r = svg.clientHeight / (svg.clientWidth || 1); svg.setAttribute('viewBox', `${view.x - view.wide / 2} ${view.y - view.wide * r / 2} ${view.wide} ${view.wide * r}`) }
/** corners that show: not those where only the street bends a little */
const corners = ({ at, by }: Piece) => at.filter((b, k) => { const h = (k + at.length - 1) % at.length, a = at[h], c = at[(k + 1) % at.length], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; return !by[h] || !by[k] || Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) > .4 }).length

const facts = () => {
  const c = city(), rows: [string, string][] = []
  if (old()) { const m = c.old.map(q => area({ at: pairs(q), by: [] })), all = c.blocks.reduce((a, b) => a + area({ at: pairs(b[0]), by: [] }), 0), sum = m.reduce((a, x) => a + Math.abs(x), 0); rows.push(['Plots', num(m.length)], ['Average size', `${num(sum / m.length)} m²`], ['Land in no plot', `${num(100 - sum / all * 100)}%`]) }
  else {
    const on = shown.filter(s => s.el.style.display !== 'none'), plots = on.flatMap(s => 'plot' in s.event ? [s.event.plot] : []), n = plots.length || 1
    rows.push(['Plots', num(plots.length)], ['Average size', `${num(plots.reduce((a, p) => a + area(p), 0) / n)} m²`], ['With up to 4 corners', `${num(plots.filter(p => corners(p) <= 4).length / n * 100)}%`], ['With more than 8 corners', `${num(plots.filter(p => corners(p) > 8).length / n * 100)}%`], ['Access lanes', num(on.length - plots.length)])
  }
  $('facts').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d] }))
}
const labels = () => { $('o-sold').textContent = `${input('sold').value}%`; $('o-large').textContent = `${input('large').value}% of buyers` }
/** shows what is sold by now */
const upTo = () => { const t = +input('sold').value / 100; for (const s of shown) s.el.style.display = s.when <= t ? '' : 'none'; labels(); facts() }

const draw = async () => {
  input('sold').disabled = input('large').disabled = old()
  const me = ++run, c = city()
  svg.replaceChildren(); shown = []; picked = undefined; $('probe').textContent = 'Click a plot.'; labels()
  const land = c.blocks.map(([at, by]): Piece => ({ at: pairs(at), by: [...by].map(Number) }))
  for (const p of land) shape(p.at, 'open')
  if (old()) { for (const q of c.old) shape(pairs(q), 'old'); $('status').textContent = ''; facts(); return }
  const far = Math.max(...land.map(p => Math.hypot(...p.at[0])))
  let last = performance.now()
  for (const [k, p] of land.entries()) {
    const r = new Rng(c.seed * 100 + turn, 120, k, 0), { events } = settle([p], () => r.next(), [0, 0], +input('large').value / 100)
    // blocks near the centre fill first
    const start = Math.hypot(...p.at[0]) / far * .5
    events.forEach((event, i) => shown.push({ el: shape('plot' in event ? event.plot.at : event.lane.at, 'plot' in event ? event.kind : 'lane'), when: start + (i + 1) / events.length * (1 - start), event, nth: i + 1 }))
    if (performance.now() - last > 60) { $('status').textContent = `Selling block ${k + 1} of ${land.length}…`; await new Promise(f => setTimeout(f)); if (me !== run) return; last = performance.now() }
  }
  // from the order to the share of the land that is sold by then
  shown.sort((a, b) => a.when - b.when)
  const size = (e: Event) => area('plot' in e ? e.plot : e.lane), all = shown.reduce((a, s) => a + size(s.event), 0)
  let sum = 0
  for (const s of shown) { sum += size(s.event); s.when = Math.min(1, sum / all) }
  $('status').textContent = ''; upTo()
  ;(window as unknown as { plotsReady: number }).plotsReady = me
}

const pick = (el: Element | null) => {
  const s = shown.find(x => x.el === el)
  picked?.classList.remove('on'); picked = undefined
  if (!s) { $('probe').textContent = 'Click a plot.'; return }
  picked = s.el; s.el.classList.add('on'); svg.append(s.el)
  if (!('plot' in s.event)) { $('probe').textContent = `Access lane, ${num(area(s.event.lane))} m². Never widened, no pavements.`; return }
  const { plot, extra } = s.event, m = area(plot)
  $('probe').textContent = `Number ${s.nth} in its block, ${num(m)} m², ${corners(plot)} corners.${extra > 40 ? ` ${num(extra)} m² more than wanted, because nobody else could have used them or to end at a neighbour's corner.` : ''}`
}

$('form').addEventListener('submit', e => { e.preventDefault(); turn++; void draw() })
$('city').addEventListener('change', () => { view.x = view.y = 0; aim(); void draw() })
for (const el of document.querySelectorAll('input[name=view]')) el.addEventListener('change', () => void draw())
input('sold').addEventListener('input', () => { if (old()) labels(); else upTo() })
input('large').addEventListener('input', labels)
input('large').addEventListener('change', () => void draw())

const zoom = (f: number, px = .5, py = .5) => { const w = Math.min(3000, Math.max(80, view.wide * f)), r = svg.clientHeight / svg.clientWidth; view.x += (px - .5) * (view.wide - w); view.y += (py - .5) * (view.wide - w) * r; view.wide = w; aim() }
svg.addEventListener('wheel', e => { e.preventDefault(); const b = svg.getBoundingClientRect(); zoom(Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0015)), (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height) }, { passive: false })
let drag: { x: number; y: number; moved: boolean } | undefined
svg.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false }; svg.setPointerCapture(e.pointerId) })
svg.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 4) return; const s = view.wide / svg.clientWidth; view.x -= dx * s; view.y -= dy * s; drag = { x: e.clientX, y: e.clientY, moved: true }; aim() })
svg.addEventListener('pointerup', e => { if (drag && !drag.moved) pick(document.elementFromPoint(e.clientX, e.clientY)); drag = undefined })
svg.addEventListener('pointercancel', () => { drag = undefined })
svg.addEventListener('keydown', e => {
  const d = view.wide / 10, go: Record<string, () => void> = { ArrowLeft: () => { view.x -= d }, ArrowRight: () => { view.x += d }, ArrowUp: () => { view.y -= d }, ArrowDown: () => { view.y += d }, '+': () => zoom(.8), '=': () => zoom(.8), '-': () => zoom(1.25) }
  if (go[e.key]) { e.preventDefault(); go[e.key](); aim() }
})
new ResizeObserver(aim).observe(svg)
aim(); void draw()
