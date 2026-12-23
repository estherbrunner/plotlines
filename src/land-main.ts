import { LandScene, bandAt } from './land-scene.ts'
import type { FromLand, LandData, ToLand } from './land-worker.ts'
import { CLIMATES, MONTHS } from './climate.ts'
import { BIOMES, defaultSetup, riverWidth, WORLD, type Coast, type Setup } from './terrain.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const num = (x: number, d = 0) => x.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d })
const worker = new Worker(new URL('./land-worker.ts', import.meta.url), { type: 'module' })
const post = (m: ToLand) => worker.postMessage(m)
const scene = new LandScene($('view'))
let land: LandData | undefined, busy = false, started = 0

for (const [id, c] of Object.entries(CLIMATES)) $('climate').append(new Option(c.name, id))
const RELIEF = ['Flat', 'Gentle', 'Hilly', 'Rugged', 'Mountainous', 'Alpine']
const setup = (): Setup => ({
  ...defaultSetup(), seed: +$<HTMLInputElement>('seed').value || 1, relief: +$<HTMLInputElement>('relief').value / 100,
  climate: $<HTMLSelectElement>('climate').value, warmer: +$<HTMLInputElement>('warmer').value, wetter: +$<HTMLInputElement>('wetter').value / 100,
  coast: $<HTMLSelectElement>('coast').value as Coast,
})
const month = () => +$<HTMLInputElement>('month').value
const labels = () => {
  const s = setup(), r = s.relief
  $('o-relief').textContent = `${RELIEF[Math.min(5, Math.floor(r * 6))]}, tops up to ${num(Math.round((12 + 2400 * r * r) / 10) * 10)} m above the valley`
  $('climate-note').textContent = CLIMATES[s.climate].note
  $('o-warmer').textContent = s.warmer ? `${s.warmer > 0 ? '+' : '−'}${num(Math.abs(s.warmer), 1)} °C` : 'as usual'
  $('o-wetter').textContent = `${num(s.wetter * 100)}% of usual`
  $('o-month').textContent = MONTHS[month()]
}
$('setup').addEventListener('input', labels)
$('setup').addEventListener('submit', e => { e.preventDefault(); make() })
$('month').addEventListener('input', () => { labels(); if (land && !busy) post({ type: 'month', month: month() }) })
$('outline').addEventListener('change', () => { scene.lines.visible = $<HTMLInputElement>('outline').checked })

const make = () => {
  if (busy) return
  busy = true; started = performance.now(); $<HTMLButtonElement>('make').disabled = true
  post({ type: 'make', setup: setup(), month: month() })
}

worker.onmessage = ({ data }: MessageEvent<FromLand>) => {
  if (data.type === 'progress') $('status').textContent = `${data.text}…`
  else if (data.type === 'land') {
    const first = !land
    land = data.land; busy = false; $<HTMLButtonElement>('make').disabled = false
    scene.show(land, data.month, first)
    $('status').textContent = `Made in ${num((performance.now() - started) / 1000, 1)} s`
    facts(land); charts(land)
    if (data.month !== month()) post({ type: 'month', month: month() })
    ;(window as unknown as { landReady: boolean }).landReady = true
  } else if (data.type === 'paint') { if (land) scene.paint(data.colour, data.month) }
  else if (data.type === 'error') { busy = false; $<HTMLButtonElement>('make').disabled = false; $('status').textContent = 'Something went wrong'; console.error(data.text) }
}

const facts = (l: LandData) => {
  const s = l.stats, r = l.river, b = bandAt(l, s.floor), snowy = Array.from(b.snow).filter(x => x > 10).length
  const rows: [string, string][] = [
    ['Valley floor', `${num(s.floor)} m above sea`], ['Highest point', `${num(s.top)} m`],
    ['Height differences in the city region', `${num(s.cityRelief)} m`], ['Gentle enough to build on', `${num(s.buildable * 100)}% of the city region`],
    ['Main river', r ? `${num(r.q, r.q < 10 ? 1 : 0)} m³/s, about ${num(r.width)} m wide` : 'none'],
  ]
  if (r) rows.push(['Its catchment', `${num(r.catchment)} km²${r.inflow ? `, ${num(r.inflow)} of them beyond the map` : ''}`])
  rows.push(['Lakes', s.lakes ? `${s.lakes}, ${num(s.lakeArea, 1)} km²` : 'none'], ['Wooded', `${num(s.forest * 100)}% of the land`])
  if (s.sea) rows.push(['Sea', `${num(s.sea * 100)}% of the map`])
  rows.push(['Average temperature', `${num(b.mean, 1)} °C`], ['Warmest month', `${num(b.warm, 1)} °C`], ['Coldest month', `${num(b.cold, 1)} °C`],
    ['Rain and snow', `${num(b.P)} mm a year`], ['Of it flowing off', `${num(b.R)} mm`], ['Snow on the ground', snowy ? `${snowy} months` : 'never'])
  $('facts').replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd] }))
}

const charts = (l: LandData) => {
  const b = bandAt(l, l.stats.floor), W = 340, H = 150, top = 10, bottom = 128, x = (m: number) => 26 + m * (W - 30) / 12
  const pmax = Math.max(150, ...b.p), tmin = Math.min(-20, ...b.t), tmax = Math.max(35, ...b.t)
  const ty = (t: number) => bottom - (t - tmin) / (tmax - tmin) * (bottom - top)
  const bars = Array.from(b.p, (p, m) => `<rect class="bar" x="${x(m) + 2}" y="${bottom - p / pmax * (bottom - top)}" width="${(W - 30) / 12 - 4}" height="${p / pmax * (bottom - top)}"><title>${MONTHS[m]}: ${num(p)} mm</title></rect>`).join('')
  const line = Array.from(b.t, (t, m) => `${m ? 'L' : 'M'}${x(m) + (W - 30) / 24},${ty(t)}`).join('')
  const names = MONTHS.map((n, m) => `<text x="${x(m) + (W - 30) / 24}" y="${H - 6}" text-anchor="middle">${n[0]}</text>`).join('')
  $('chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly precipitation and temperature"><line class="axis" x1="26" x2="${W}" y1="${ty(0)}" y2="${ty(0)}"/><text x="0" y="${ty(0) + 4}">0 °C</text>${bars}<path class="temp" d="${line}"/>${names}</svg>`
  const r = l.river
  if (!r) { $('flowchart').innerHTML = '<p class="note">No river flows through the city region.</p>'; return }
  const fmax = Math.max(...r.monthly, .1), fy = (q: number) => bottom - q / fmax * (bottom - top)
  const flow = r.monthly.map((q, m) => `${m ? 'L' : 'M'}${x(m) + (W - 30) / 24},${fy(q)}`).join('')
  $('flowchart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly river flow"><line class="axis" x1="26" x2="${W}" y1="${bottom}" y2="${bottom}"/><text x="0" y="${top + 4}">${num(fmax, fmax < 10 ? 1 : 0)}</text><path class="flow" d="${flow}"/>${names}</svg><p class="note">Flow of the main river through the year, m³/s.</p>`
}

// what lies under the pointer
let pending = 0
$('view').addEventListener('pointermove', e => {
  if (pending) return
  pending = requestAnimationFrame(() => {
    pending = 0
    const p = land && scene.pick(e.clientX, e.clientY)
    if (!land || !p) { $('probe').textContent = ''; return }
    const l = land, i = Math.round((p.x + WORLD / 2) / l.cell), j = Math.round((p.z + WORLD / 2) / l.cell), c = j * l.n + i
    if (i < 0 || j < 0 || i >= l.n || j >= l.n) return
    const b = bandAt(l, l.height[c]), w = l.water[c], depth = l.level[c] - l.height[c]
    const lines = [`<b>${BIOMES[l.biome[c]]}</b>, ${num(l.height[c])} m above sea`]
    if (w === 1 || w === 2) lines.push(`${num(Math.max(0, depth))} m deep`)
    if (l.flow[c] >= .05 && w !== 1) lines.push(`Water flowing: ${num(l.flow[c], l.flow[c] < 10 ? 2 : 0)} m³/s${w === 3 ? `, about ${num(riverWidth(l.flow[c]))} m wide` : ''}`)
    lines.push(`${num(b.mean, 1)} °C on average, ${num(b.P)} mm of rain and snow a year`)
    $('probe').innerHTML = lines.join('<br>')
  })
})
$('view').addEventListener('pointerleave', () => { $('probe').textContent = '' })

// a land can be linked to: ?seed=3&relief=60&climate=boreal&coast=south&month=0
for (const [k, v] of new URLSearchParams(location.search)) { const el = document.getElementById(k) as HTMLInputElement | null; if (el && 'value' in el) el.value = v }
;(window as unknown as { landScene: LandScene }).landScene = scene
labels()
scene.ready.then(make, e => { $('status').textContent = 'This browser cannot show 3D graphics.'; console.error(e) })
