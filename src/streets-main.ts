// Test page for T113: streets with lanes and junctions, and cars that follow them. Nothing here affects a running city.
import { BAY, bend, Course, crossed, floor, junction, line, profile, radius, rank, suits, ZEBRA, type Arm, type Junction, type Point, type Profile, type Rule } from './lanes.ts'
import { Cars } from './lanes-cars.ts'
import { BEAR } from './junctions.ts'
import { EACH, PEAK } from './traffic.ts'
import { CITIES, type City } from './streets-cities.ts'
import { Rng } from './rng.ts'

const $ = <T extends Element>(id: string) => document.getElementById(id) as unknown as T
const num = (x: number) => Math.round(x).toLocaleString('en-GB'), input = (id: string) => $<HTMLInputElement>(id)
const canvas = $<HTMLCanvasElement>('view'), ctx = canvas.getContext('2d')!, view = { x: 0, y: 0, k: 2.2 }
const NAMES: Record<Rule, string> = { right: 'right before left', yield: 'bigger street first', signals: 'signals', round: 'roundabout' }
interface Street { k: number; line: Course; plan: Profile; major: number; times: number; flow: [number, number]; slow: number; over: number; from: number; to: number }
interface Plot { kind: number; at: Point[]; body: Point[] }
interface Scene { streets: Street[]; junctions: Junction[]; why: string[]; plots: Plot[]; cars: Cars; paths: Record<string, Path2D>; land: number[] }
let city: City = CITIES[1], scene: Scene, running = !matchMedia('(prefers-reduced-motion: reduce)').matches, picked: { street?: number; node?: number } = {}
const chosen = new Map<number, Rule>(), HOUR = EACH * PEAK

const pairs = (q: number[]): Point[] => Array.from({ length: q.length / 2 }, (_, k) => [q[k * 2] / 10, q[k * 2 + 1] / 10] as const)
const inside = (q: Point[], x: number, y: number) => { let is = false; for (let i = 0, k = q.length - 1; i < q.length; k = i++) if (q[i][1] > y !== q[k][1] > y && x < (q[k][0] - q[i][0]) * (y - q[i][1]) / (q[k][1] - q[i][1]) + q[i][0]) is = !is; return is }
/** m² of plots a roundabout would take, and whether a building is in its way */
const needs = (plots: Plot[], x: number, y: number, R: number) => {
  let land = 0, blocked = false
  const near = plots.filter(p => p.at.some(q => Math.hypot(q[0] - x, q[1] - y) < R + 60)), r = R + 2.5
  for (let a = -r; a < r; a++) for (let b = -r; b < r; b++) if (a * a + b * b < r * r) for (const p of near) if (inside(p.at, x + a, y + b)) { land++; if (inside(p.body, x + a, y + b)) blocked = true; break }
  return { land, blocked }
}

const build = () => {
  const streets: Street[] = city.streets.map(([from, to, major, times, a, b, slow, over, , q], k) => ({ k, from, to, major, times, flow: [a, b], slow, over, line: new Course(pairs(q)), plan: profile(major, times) }))
  const plots: Plot[] = city.plots.map(([kind, at, body]) => ({ kind, at: pairs(at), body: pairs(body) })), arms: Arm[][] = city.nodes.map(() => []), why: string[] = [], land: number[] = []
  for (const s of streets) { arms[s.from].push({ link: s.k * 2, line: s.line, plan: s.plan, major: s.major, times: s.times, angle: 0, s: 1 }); arms[s.to].push({ link: s.k * 2 + 1, line: s.line.back(), plan: s.plan, major: s.major, times: s.times, angle: 0, s: 1 }) }
  const all = document.querySelector<HTMLInputElement>('input[name=rule]:checked')!.value
  const junctions = city.nodes.map(([X, Y], n) => {
    const x = X / 10, y = Y / 10, a = arms[n], room = a.length > 2 ? needs(plots, x, y, radius(a)) : { land: 0, blocked: false }
    // cars that arrive on an arm, an hour, at the usual traffic
    for (const q of a) { const [px, py] = q.line.spot(Math.min(14, q.line.long / 2)); q.angle = Math.atan2(py - y, px - x) }
    let [rule, text] = suits(a, room, a.some(q => streets[q.link >> 1].over > 0), all === 'tuned' ? q => [streets[q.link >> 1].flow[q.link & 1 ^ 1] * HOUR, streets[q.link >> 1].flow[q.link & 1] * HOUR] : undefined)
    if (a.length > 2 && all !== 'suits' && all !== 'tuned') { rule = all as Rule; if (rule === 'yield' && !(new Set(a.map(rank)).size > 1)) rule = 'right'; text = 'Chosen for all junctions.' }
    if (a.length > 2 && chosen.has(n)) { rule = chosen.get(n)!; text = 'Chosen by you.' }
    why.push(text); land.push(room.land); return junction(x, y, a, rule)
  })
  scene = { streets, junctions, why, plots, land, cars: new Cars(junctions, streets.map(s => ({ from: s.from, to: s.to, flow: s.flow })), new Rng(city.seed, 113, 0, 0)), paths: draw(streets, junctions, plots) }
  crowd(); for (let k = 0; k < 40; k++) scene.cars.crowd(+input('cars').value)
  for (let k = 0; k < 150; k++) scene.cars.step(.2)
  facts(); show()
  ;(window as unknown as { lanes: Scene }).lanes = scene
}
const crowd = () => { $('o-cars').textContent = `${input('cars').value}× the count`; scene.cars.crowd(+input('cars').value) }

/** everything that stands still, by colour; outlines all run the same way, or they would cut holes where they overlap */
const draw = (streets: Street[], junctions: Junction[], plots: Plot[]) => {
  const paths: Record<string, Path2D> = {}, on = (id: string) => paths[id] ??= new Path2D(), shape = (id: string, line: readonly Point[], open = false) => { const p = on(id), q = open || line.reduce((a, c, i) => { const b = line[(i + 1) % line.length]; return a + c[0] * b[1] - b[0] * c[1] }, 0) >= 0 ? line : [...line].reverse(); q.forEach(([x, y], i) => { if (i) p.lineTo(x, y); else p.moveTo(x, y) }); if (!open) p.closePath() }
  const disc = (id: string, x: number, y: number, r: number) => { const p = on(id); p.moveTo(x + r, y); p.arc(x, y, r, 0, Math.PI * 2) }
  const band = (id: string, l: Course, a: number, b: number, s: number, e: number) => { if (e - s > .5) shape(id, [...l.beside(a, s, e), ...l.beside(b, s, e).reverse()]) }
  for (const p of plots) { shape(['empty', 'plot', 'public'][p.kind], p.at); if (p.body.length) shape(p.kind === 2 ? 'hall' : 'house', p.body) }
  for (const s of streets) {
    const { line: l, plan: p } = s, [ja, jb] = [junctions[s.from], junctions[s.to]], a = ja.arms.find(x => x.link === s.k * 2)!, b = jb.arms.find(x => x.link === s.k * 2 + 1)!, L = l.long, s0 = a.s, s1 = L - b.s, e0 = line(ja, a), e1 = L - line(jb, b)
    if (s.over === 2) { shape('tunnel', l.at, true); continue }
    band(s.over ? 'bridge' : 'walk', l, -p.edge, p.edge, 0, L); band('road', l, -p.kerb, p.kerb, s0, s1)
    const from = ja.arms.length > 2 ? e0 : s0, to = jb.arms.length > 2 ? e1 : s1
    if (p.cycle) for (const side of [-1, 1]) { band('cycle', l, side * (p.kerb - p.cycle), side * p.kerb, from, to); shape('dash', l.beside(side * (p.kerb - p.cycle), from, to), true) }
    for (const side of [-1, 1]) for (let k = 1; k < p.lanes; k++) shape('dash', l.beside(side * (p.middle / 2 + k * p.wide), from, to), true)
    if (p.lanes > 1 && !p.middle) shape('solid', l.beside(0, from, to), true)
    else if (!p.middle && (s.major || p.lanes > 1)) shape('dash', l.beside(0, from, to), true)
    if (p.middle) {
      // the lanes for turning left at both ends, planted between them
      const pocket = (j: Junction) => j.arms.length > 2 && j.rule !== 'round' ? Math.min(45, (e1 - e0) * .5) : 0, x = from + pocket(ja) + 3, y = to - pocket(jb) - 3
      for (const side of [-1, 1]) shape('dash', l.beside(side * p.middle / 2, from, to), true)
      if (y - x > 4 && !s.over) { band('green', l, -p.middle / 2 + .3, p.middle / 2 - .3, x, y); for (let t = x + 4; t < y - 2; t += 12) { const q = l.spot(t); disc('tree', q[0], q[1], 2) } }
    }
    // parking between trees
    if (p.bays && !s.over) for (const side of p.bays > 1 ? [-1, 1] : [1]) for (let t = from + 6; t + 13 < to - 4; t += 19) { band('bay', l, side * p.kerb, side * (p.kerb + BAY), t, t + 13); const q = l.spot(t + 16, side * (p.kerb + BAY / 2)); disc('pit', q[0], q[1], .9); disc('tree', q[0], q[1], s.major ? 2.6 : 2.1) }
    else if (p.walk > 2.8 && !s.over) for (const side of [-1, 1]) for (let t = from + 6; t < to - 4; t += 16) { const q = l.spot(t, side * (p.kerb + .9)); disc('tree', q[0], q[1], 2.2) }
    // stops for buses
    if (s.major && s.times === 3) for (const w of [l, l.back()]) band('bus', w, p.middle / 2 + p.wide * (p.lanes - 1) + .2, p.middle / 2 + p.wide * p.lanes - .1, w === l ? a.s : b.s, L - (w === l ? b.s : a.s))
    else if (s.major) for (const [w, x] of [[l, s0], [l.back(), b.s]] as [Course, number][]) if (L - a.s - b.s > 75) band('bus', w, p.middle / 2 + p.wide * (p.lanes - 1) + .3, p.middle / 2 + p.wide * p.lanes - .2, x + 16, x + 31)
  }
  for (const j of junctions) {
    disc('walk', j.x, j.y, Math.max(...j.arms.map(a => a.plan.edge), 0)); if (j.rule === 'round' && j.arms.length > 2) disc('walk', j.x, j.y, j.R + 2.5)
    const n = j.arms.length
    if (n > 1) j.arms.forEach((a, i) => { const b = j.arms[(i + 1) % n], r = a.line.spot(a.s, a.plan.edge), l = b.line.spot(b.s, -b.plan.edge), m = [r[0], r[1]] as const; shape('walk', [[j.x, j.y], m, ...bend(r, l), [l[0], l[1]]]) })
    if (n === 1) { const c = j.arms[0].plan.kerb; disc('road', j.x, j.y, c) } else for (const q of floor(j)) shape('road', q)
    if (n < 3) continue
    if (j.rule === 'round') { disc('apron', j.x, j.y, j.R - (j.R > 13 ? 9 : 5.5)); disc('green', j.x, j.y, j.R - (j.R > 13 ? 10.5 : 7)); disc('tree', j.x, j.y, 3) }
    for (const a of j.arms) {
      const { plan: p, line: l } = a, e = line(j, a), mid = p.middle / 2, right = -(mid + p.lanes * p.wide), c0 = j.rule === 'round' ? j.R + 4 : a.s + .3
      if (crossed(j, a) && c0 + ZEBRA < l.long * .5) for (let x = -p.kerb + .5; x < p.kerb - .3; x += 1) band('paint', l, x, x + .5, c0, c0 + ZEBRA)
      if (j.rule === 'signals') band('paint', l, right, p.middle ? mid : 0, e, e + .5)
      if (j.rule === 'round' || j.rule === 'yield' && j.arms.some(b => rank(b) > rank(a))) for (let x = right + .2; x < -.5; x += .9) { const q = l.spot(e + 1.1, x), r = l.spot(e + 1.1, x + .6), t = l.spot(e + .2, x + .3); shape('paint', [[q[0], q[1]], [r[0], r[1]], [t[0], t[1]]]) }
      // arrows where lanes lead to different places
      if (j.rule !== 'round' && p.middle && l.long > 50) { const at = (s: number, o: number): Point => { const q = l.spot(e + s, o); return [q[0], q[1]] }; shape('arrow', [at(9, 0), at(5.5, 0), at(5, .8)], true); shape('arrow', [at(5.9, .75), at(5, 1), at(4.4, .5)], true) }
    }
  }
  return paths
}

const PAINT: [string, string][] = [['empty', '#dfe3cf'], ['plot', '#c9d9b0'], ['public', '#dccfe6'], ['walk', '#d8d5cc'], ['bridge', '#b9b4a6'], ['road', '#63666d'], ['cycle', '#8b5a52'], ['bay', '#7c7f86'], ['pit', '#8d7a58'], ['bus', '#7c7142'], ['green', '#8fb26b'], ['apron', '#a89d8b'], ['paint', '#f4f3ee'], ['house', '#b58a74'], ['hall', '#8d74a6']]
const HUES = ['#f3f3f1', '#d9dbe0', '#22252b', '#3a5f94', '#a6272f', '#8e949e', '#e7e2d2', '#4d6b57'], LIGHTS = ['#ff3b30', '#ffb300', '#39d353']
const frame = () => {
  const r = devicePixelRatio, W = canvas.width, H = canvas.height, k = view.k * r, { paths, cars, streets, junctions } = scene
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#e4e5dc'; ctx.fillRect(0, 0, W, H); ctx.setTransform(k, 0, 0, k, W / 2 - view.x * k, H / 2 - view.y * k); ctx.lineCap = 'butt'; ctx.lineJoin = 'round'
  const x0 = view.x - W / 2 / k - 15, x1 = view.x + W / 2 / k + 15, y0 = view.y - H / 2 / k - 15, y1 = view.y + H / 2 / k + 15
  for (const [id, colour] of PAINT) if (paths[id] && (view.k > .9 || !['paint', 'pit', 'bus'].includes(id))) { ctx.fillStyle = colour; ctx.fill(paths[id]) }
  if (view.k > .9) { ctx.strokeStyle = '#f4f3ee'; ctx.lineWidth = .16; ctx.setLineDash([3, 3]); if (paths.dash) ctx.stroke(paths.dash); ctx.setLineDash([]); if (paths.solid) ctx.stroke(paths.solid); ctx.lineWidth = .3; if (paths.arrow) ctx.stroke(paths.arrow) }
  if (paths.tunnel) { ctx.strokeStyle = '#8a8c92'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.stroke(paths.tunnel); ctx.setLineDash([]) }
  if (input('jams').checked) for (const s of streets) if (s.over !== 2) { ctx.strokeStyle = s.slow < 13 ? '#2f9e4488' : s.slow < 20 ? '#f0a00099' : '#e0312499'; ctx.lineWidth = s.plan.kerb * 2; trace(s.line.at) }
  for (const c of cars.all) {
    if (streets[c.way.id >> 1].over === 2 && !c.on) continue
    const f = cars.at(c, 0), b = cars.at(c, c.long)
    if (f[0] < x0 || f[0] > x1 || f[1] < y0 || f[1] > y1) continue
    const l = Math.hypot(f[0] - b[0], f[1] - b[1]) || 1, ux = (f[0] - b[0]) / l, uy = (f[1] - b[1]) / l, w = c.kind ? 2.4 : 1.8
    ctx.save(); ctx.transform(ux, uy, -uy, ux, f[0], f[1]); ctx.globalAlpha = Math.min(1, c.age)
    ctx.fillStyle = c.kind === 2 ? '#ffc814' : c.kind ? '#e8e6df' : HUES[c.hue]; ctx.beginPath(); ctx.roundRect(-c.long, -w / 2, c.long, w, c.kind ? .3 : .6); ctx.fill()
    if (view.k > 2.5) { ctx.fillStyle = '#1d2733'; if (c.kind) ctx.fillRect(-1.2, -w / 2 + .2, .8, w - .4); else { ctx.fillRect(-1.75, -w / 2 + .25, .7, w - .5); ctx.fillRect(-c.long + .4, -w / 2 + .3, .45, w - .6) } }
    ctx.restore()
  }
  if (paths.tree && view.k > .7) { ctx.fillStyle = '#5f8a46b0'; ctx.fill(paths.tree) }
  if (view.k > .8) for (const w of cars.ways) if (junctions[w.to].rule === 'signals' && junctions[w.to].arms.length > 2) { const [x, y] = w.line.spot(w.e, streets[w.id >> 1].plan.kerb + .9); if (x < x0 || x > x1 || y < y0 || y > y1) continue; ctx.fillStyle = '#17191d'; ctx.beginPath(); ctx.arc(x, y, 1.1, 0, 7); ctx.fill(); ctx.fillStyle = LIGHTS[cars.light(w)]; ctx.beginPath(); ctx.arc(x, y, .75, 0, 7); ctx.fill() }
  ctx.strokeStyle = '#b3124f'; ctx.lineWidth = 3 / view.k
  if (picked.node !== undefined) { const j = junctions[picked.node]; ctx.beginPath(); ctx.arc(j.x, j.y, Math.max(...j.arms.map(a => a.s), j.R) + 6, 0, 7); ctx.stroke() }
  if (picked.street !== undefined) { const s = streets[picked.street]; for (const o of [-1, 1]) trace(s.line.beside(o * s.plan.edge)) }
}
const trace = (q: readonly Point[]) => { ctx.beginPath(); q.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y) }); ctx.stroke() }

const rows = (id: string, list: [string, string][]) => $(id).replaceChildren(...list.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d] }))
const facts = () => {
  const { junctions, cars, land } = scene, real = junctions.filter(j => j.arms.length > 2), stuck = cars.all.filter(c => c.v < .5 && c.kind < 2 || c.wait > 12).length
  rows('facts', [...(Object.keys(NAMES) as Rule[]).map((r): [string, string] => [`Junctions: ${NAMES[r]}`, num(real.filter(j => j.rule === r).length)]), ['Plots cut for roundabouts', `${num(junctions.reduce((a, j, n) => a + (j.rule === 'round' && j.arms.length > 2 ? land[n] : 0), 0))} m²`], ['Vehicles', num(cars.all.length)], ['Standing', `${num(stuck / (cars.all.length || 1) * 100)}%`]])
}
/** the street or junction picked, in words and as a section */
const show = () => {
  const { streets, junctions, why, land } = scene, s = picked.street === undefined ? undefined : streets[picked.street], j = picked.node === undefined ? undefined : junctions[picked.node]
  $<HTMLElement>('change').hidden = !j; $<HTMLElement>('section').hidden = !s; $('details').replaceChildren(); $<HTMLElement>('hint').hidden = !!(s || j)
  if (j) {
    const n = picked.node!, sum = j.arms.reduce((a, q) => a + streets[q.link >> 1].flow[q.link & 1 ^ 1], 0)
    rows('details', [['Junction', NAMES[j.rule]], ['Streets', num(j.arms.length)], ['Cars a day in the count', num(sum)], ['A roundabout would take', `${num(land[n])} m² of plots`]]); $('why').textContent = why[n]; $<HTMLSelectElement>('rule').value = chosen.get(n) ?? ''
  } else $('why').textContent = ''
  if (s) {
    const p = s.plan, inUse = s.times ? `widened ${['', 'once', 'twice', 'three times'][s.times]}` : 'not widened', flow = s.flow[0] + s.flow[1]
    rows('details', [[s.major ? 'Main street' : 'Side street', inUse], ['Between the plots', `${p.edge * 2} m`], ['Lanes each way', `${s.major && s.times === 3 ? `${p.lanes - 1}, one for buses` : p.lanes}${p.middle ? ', and one to turn left' : ''}`], ['Cars a day in the count', num(flow)], ['Takes at most, about', `${num(90000 / (s.major ? 20 : 36) * BEAR[s.major][s.times] * 2)} a day`], ['A drive takes', `${(s.slow / 10).toFixed(1)} × the free time`]])
    const half: [string, number, string][] = [['Pavement', p.walk, 'walk'], ['Parking, trees', p.bays ? BAY : 0, 'bay'], ['Cycle lane', p.cycle, 'cycle'], ...Array.from({ length: p.lanes }, (_, k): [string, number, string] => [s.major && s.times === 3 && !k ? 'Bus lane' : 'Lane', p.wide, 'lane'])]
    const other = [...half].reverse(); if (p.bays === 1) { half[0] = ['Pavement', p.walk + BAY, 'walk']; half[1] = ['', 0, ''] }
    $('section').replaceChildren(...[...half, ['Turning, trees', p.middle, 'green'] as [string, number, string], ...other].filter(x => x[1] > 0).map(([name, wide, kind]) => { const d = document.createElement('div'); d.className = kind; d.style.flexGrow = String(wide); d.title = `${name}, ${wide.toFixed(2)} m`; d.textContent = wide.toFixed(1).replace('.0', ''); return d }))
    $('section').setAttribute('aria-label', `Section: ${[...half, ...other].filter(x => x[1] > 0).map(x => `${x[0]} ${x[1].toFixed(1)} m`).join(', ')}`)
  }
}
const pick = (x: number, y: number) => {
  const { junctions, streets } = scene; picked = {}
  let best = 16; junctions.forEach((j, n) => { const d = Math.hypot(j.x - x, j.y - y); if (j.arms.length > 2 && d < best) { best = d; picked = { node: n } } })
  if (picked.node === undefined) { best = 14; for (const s of streets) for (let t = 0; t < s.line.long; t += 3) { const p = s.line.spot(t), d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; picked = { street: s.k } } } }
  show()
}

CITIES.forEach((c, i) => $<HTMLSelectElement>('city').append(new Option(`City ${c.seed}, year ${c.year}, ${num(c.people)} people`, String(i), i === 1, i === 1)))
$('form').addEventListener('submit', e => e.preventDefault())
$('city').addEventListener('change', () => { city = CITIES[+$<HTMLSelectElement>('city').value]; chosen.clear(); picked = {}; view.x = view.y = 0; build() })
for (const el of document.querySelectorAll('input[name=rule]')) el.addEventListener('change', () => { chosen.clear(); build() })
input('cars').addEventListener('input', crowd)
$('rule').addEventListener('change', () => { const v = $<HTMLSelectElement>('rule').value as Rule | '', n = picked.node; if (n === undefined) return; if (v) chosen.set(n, v); else chosen.delete(n); build() })
const label = () => { $('run').textContent = running ? 'Pause' : 'Go on' }
$('run').addEventListener('click', () => { running = !running; label() }); label()

const zoom = (f: number, px = canvas.clientWidth / 2, py = canvas.clientHeight / 2) => { const k = Math.min(24, Math.max(.45, view.k * f)), dx = px - canvas.clientWidth / 2, dy = py - canvas.clientHeight / 2; view.x += dx / view.k - dx / k; view.y += dy / view.k - dy / k; view.k = k }
canvas.addEventListener('wheel', e => { e.preventDefault(); const b = canvas.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX - b.left, e.clientY - b.top) }, { passive: false })
let drag: { x: number; y: number; moved: boolean } | undefined
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId) })
canvas.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 4) return; view.x -= dx / view.k; view.y -= dy / view.k; drag = { x: e.clientX, y: e.clientY, moved: true } })
canvas.addEventListener('pointerup', e => { if (drag && !drag.moved) { const b = canvas.getBoundingClientRect(); pick(view.x + (e.clientX - b.left - b.width / 2) / view.k, view.y + (e.clientY - b.top - b.height / 2) / view.k) } drag = undefined })
canvas.addEventListener('pointercancel', () => { drag = undefined })
canvas.addEventListener('keydown', e => {
  const d = 60 / view.k, go: Record<string, () => void> = { ArrowLeft: () => { view.x -= d }, ArrowRight: () => { view.x += d }, ArrowUp: () => { view.y -= d }, ArrowDown: () => { view.y += d }, '+': () => zoom(1.25), '=': () => zoom(1.25), '-': () => zoom(.8), Enter: () => pick(view.x, view.y), ' ': () => $<HTMLButtonElement>('run').click() }
  if (go[e.key]) { e.preventDefault(); go[e.key]() }
})
const size = () => { const r = devicePixelRatio; canvas.width = canvas.clientWidth * r; canvas.height = canvas.clientHeight * r }
new ResizeObserver(() => { size(); frame() }).observe(canvas)
size(); build()
let last = 0, told = 0
const tick = (now: number) => {
  const dt = Math.min(.1, (now - last) / 1000), fast = +$<HTMLSelectElement>('speed').value; last = now
  if (running) for (let t = 0; t < fast; t++) scene.cars.step(dt)
  if (now - told > 1000) { told = now; facts() }
  frame(); requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
Object.assign(window, { laneView: view })
