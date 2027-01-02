import { Sim, type Merger, defaultOptions, CLASS_AREA, type Options, type Policy, type World, type Stats, TRADES, TASTES, KEEN, COOL } from './sim.ts'
import { LATER } from './streets.ts'
import { BUS, COURT, HALL, PRISON, KINDS, LANDMARKS, type Deed, type Site, type Move } from './services.ts'
import { DEPOT_ROOM, type Plan } from './buses.ts'
import { hash } from './rng.ts'
import { BLOCK } from './map.ts'
import type { Border } from './yard.ts'
import { extent } from './map.ts'
import { LANE, touch } from './blocks.ts'
import { box, driveway } from './parcels.ts'
import { gentle, groundOf } from './ground.ts'
import { makeLand, WORLD, type Land, type Setup } from './terrain.ts'
import { paint, slopes } from './land-view.ts'
import { FORMAT, freeze, thaw, Unreadable, type Columns } from './save.ts'
import { read, write } from './store.ts'
import { DEPARTMENTS, ITEMS } from './accounts.ts'
import { city, type PublicInfo } from './info.ts'

export interface View { use: Int8Array; /** shops, restaurants or offices on the ground floor, below homes or larger premises */ mixed: Uint8Array; /** class of each building: 0 to 3 homes, then premises and halls */ cls: Int8Array; floors: Uint8Array; /** share of each plot under its building */ foot: Float32Array; rent: Float32Array; land: Float32Array; empty: Float32Array; busy: Uint8Array; flow: Float32Array
  /** per land tile: already part of the city, and the asking price (Infinity: not for sale) */
  open: Uint8Array; price: Float64Array; /** years until a tile has paid for itself */ years: Float64Array
  /** per street and direction: how much longer drivers need than on an empty street, 1 = no delay */ slow: Float32Array
  /** 0 centre, 1 inner ring, 2 outskirts, per plot */ zone: Uint8Array
  /** land kept for the public: 1 a large site laid out for a public building, 2 part of one the city bought, 3 bought for what the city saves up for */ held: Uint8Array
  /** plots merged since the last view, in order */ mergers: Merger[]; /** then the streets, plots and junctions that are new or changed */ news: News
  /** why a tile next to the city is not for sale: 1 no street can get there, 2 nothing can be built there, 3 Planning is still preparing the purchase */ barred: Uint8Array
  /** service quality per kind at [kind * plots + plot], and the effect of streets and neighbours on well-being */
  cover: Float32Array; around: Float32Array; /** how often each street was widened */ lanes: Uint8Array; /** where buildings stand whose plots were made smaller: x, y, and half their width and depth as vectors */ bodies: Map<number, number[]>; /** plots of public buildings that are older than the building line of their street */ early: Set<number>; /** metres from each building to the neighbours' land */ clear: Float32Array
  /** per street: 0 not there, 1 open, 2 being built */ built: Uint8Array; /** plots with a street in front of them */ ready: Uint8Array
  /** how much residents care, on average, at [taste * plots + plot]; -1: nobody lives there */ taste: Float32Array
  /** fumes, and share of the natural trees on free land still standing, per crossing; trees per plot */ smog: Float32Array; /** thefts around each crossing, 1: as many as people are used to */ crime: Float32Array; alive: Float32Array; woods: Float32Array }
/** What was added to the map: how many links and plots there are now; streets with their middle lines, stored from point `at` on; plots with their corners, all 0 if there is none any more */
export interface News {
  links: number; plots: number; grid?: Int32Array
  streets: { k: number; from: number; to: number; major: number; tile: number; len: number; at: number; line: Float32Array }[]
  lots: { p: number; quad: Float32Array; tile: number; node: number; link: number; woods: number }[]
  nodes: { n: number; x: number; y: number; z: number }[]
  /** borders of plots that are new or changed; none: there is none any more */ yards: { p: number; border?: Border }[]
  /** dead-end lanes into the blocks that somebody uses, four corners each, if they changed */ alleys?: number[][]; /** strips the city keeps for side streets to come, likewise */ plans?: number[][]; /** side streets that were given up, by link, if there are more */ closed?: number[]
}
/** lanes at which something is built, and drives to buildings behind others, from the paving of their street on */
const used = ({ map: m, bCls, bPub }: Sim) => [...m.lanes.filter(o => { const [x0, y0, x1, y1] = box(o.lane); return [...m.plotsAt([x0 - 1, y0 - 1, x1 + 1, y0 - 1, x1 + 1, y1 + 1, x0 - 1, y1 + 1])].some(p => (bCls[p] >= 0 || bPub[p]) && m.shapes[p]!.by.includes(LANE) && touch(m.shapes[p]!, o.lane)) || m.lanes.some(l => l !== o && touch({ at: [l.a, l.b], by: [] }, o.lane)) }).map(o => o.lane.at.flatMap(([x, y]) => [o.a, o.b].some(c => Math.hypot(c[0] - x, c[1] - y) < .1) ? [x - o.d[0] * 4, y - o.d[1] * 4] : [x, y])), ...m.shapes.flatMap((s, p) => { const d = s && !m.site[p] && (bCls[p] >= 0 || bPub[p]) ? driveway(s) : undefined; return d ? [d.at.flat()] : [] })]
/** strips the city keeps for side streets */
const kept = ({ map: m }: Sim) => [...m.planned.values()].flatMap(strip => strip.map(w => w.at.flat()))
let shown = '', planned = ''
/** what is new on the map since this was asked last */
const fresh = (s: Sim): News => {
  const { map: m } = s, { streets, plots, nodes } = m.changes, old = told
  told = m.placed
  m.changes = { plots: new Set(), streets: new Set(), nodes: 0 }
  const yards = Array.from(m.fenced, p => ({ p, border: m.yards.get(p) })), alleys = used(s), key = alleys.map(a => Math.round(a[0] + a[4] * 3 + a[1] * 7)).join(), other = key !== shown, plans = kept(s), sum = plans.map(a => Math.round(a[0] + a[4] * 3 + a[1] * 7)).join(), moved = sum !== planned
  shown = key; planned = sum
  m.fenced.clear()
  return {
    yards, alleys: other ? alleys : undefined, plans: moved ? plans : undefined, closed: streets.size ? [...m.closed] : undefined,
    links: m.links, plots: m.plots, grid: nodes ? m.grid.slice() : undefined,
    streets: Array.from(streets, k => ({ k, from: m.from[k * 2], to: m.to[k * 2], major: m.major[k * 2], tile: m.ltile[k * 2], len: m.len[k * 2], at: m.pathAt[k], line: m.path.slice(m.pathAt[k] * 2, m.pathTo[k] * 2) })),
    lots: Array.from(plots).filter(p => m.into[p] < 0).map(p => ({ p, quad: m.poly.slice(p * 8, p * 8 + 8), tile: m.ptile[p], node: m.pnode[p], link: m.plink[p], woods: m.woods[p] })),
    nodes: nodes ? Array.from({ length: nodes - old }, (_, k) => { const n = old + k; return { n, x: m.nx[n], y: m.ny[n], z: m.nz[n] } }) : [],
  }
}
/** junctions the page knows */
let told = 0
/** what the player did, and in which month; together with the options and the land it makes the same city again */
export type Deeds = { month: number; did: Extract<ToWorker, { type: 'rules' | 'buy' | 'answer' | 'goal' }> }[]
export type ToWorker =
  | { type: 'journal' }
  /** saves the city in the browser, with what the page needs to go on; the twin has a place of its own */
  | { type: 'save'; slot: Slot; page?: Saved; /** there is a twin that is saved too */ twin?: boolean } | { type: 'load'; slot: Slot; month: number }
  | { type: 'new'; options: Options; land: Setup; /** send a picture of the land */ picture?: boolean } | { type: 'step'; months: number; view: boolean }
  | { type: 'rules'; policy: Policy; world: World } | { type: 'plot'; plot: number } | { type: 'buy'; tile: number } | { type: 'answer'; id: number; choice: number | 'later'; /** not now, but save up for it; with id -1: stop saving */ save?: boolean } | { /** changes the order of what the city saves up for */ type: 'goal'; id: number; move: Move } | { type: 'bench'; people: number; side: number; months: number }
export type FromWorker =
  | { type: 'map'; nx: Float32Array; ny: Float32Array; from: Int32Array; to: Int32Array; major: Uint8Array; poly: Float32Array; size: number; side: number; tiles: number; ptile: Int32Array; pnode: Int32Array; plink: Int32Array; /** in use so far; the tables have room for more */ links: number; plots: number; ltile: Int32Array; nz: Float32Array; len: Float32Array; path: Float32Array; pathAt: Int32Array; pathTo: Int32Array; grid: Int32Array; roads: number[][]; centre: number; /** per street: 0 on the ground, 1 a bridge, 2 a tunnel */ over: Uint8Array; /** share of each plot under trees at the start */ yards: Map<number, Border>; /** dead-end lanes, corners x, y */ alleys: number[][]; /** strips the city keeps for side streets to come */ plans: number[][]; /** side streets that were given up, by link */ closed: Set<number>; woods: Float32Array; picture?: Picture; /** kept by the page: which plot each merged one belongs to, or -1, and how often a plot has grown */ into?: Int32Array; grown?: Uint8Array; /** and what the 3D view has not taken in yet */ fresh?: { streets: Set<number>; plots: Set<number>; yards: Set<number> } }
  | { type: 'saved'; month: number; /** why not */ error?: string; ms: number } | { type: 'unreadable'; text: string }
  | { type: 'progress'; text: string } | { type: 'journal'; month: number; fingerprint: string; options: Options; land?: Setup; deeds: Deeds }
  | { type: 'state'; stats: Stats[]; ms: number; view?: View; city?: PublicInfo } | { type: 'plot'; plot: number; lines: PlotInfo | null } | { type: 'bought'; tile: number; ok: boolean; purse: Purse; view: View } | { type: 'answered'; ok: boolean; purse: Purse; view: View; city: PublicInfo }
  | { type: 'bench'; done: number; total: number; ms: number; pop: number; decisions: number } | { type: 'error'; text: string }
export type Slot = 'city' | 'twin'
/** what the page remembers of a saved city */
export interface Saved { month: number; /** when it was saved */ at: number; rows: Columns; twin?: Columns; land: Setup; /** all that can be set on the page, by id */ fields: Record<string, string | boolean>; state: object; camera?: { at: number[]; target: number[] } }
/** the city as the worker saves it */
interface Kept { version: string; land: Setup; options: Options; deeds: Deeds; month: number; /** what the land and the plan of the streets were like at the start */ ground: string; sim: unknown }
/** the city's region from above, `side` pixels wide and high */
export interface Picture { side: number; pixels: Uint8ClampedArray<ArrayBuffer>; /** 1 where there is water */ wet: Uint8Array }
export interface PlotInfo { title: string; facts: [string, string][]; people: { who: string; why: string }[]; more: number }

/** the land in midsummer, lit from the north-west */
const picture = (l: Land, size: number): Picture => {
  const { n, cell, height: h } = l, side = Math.round(size / cell) + 1, first = Math.round((WORLD - size) / 2 / cell), pixels = new Uint8ClampedArray(side * side * 4), water = new Uint8Array(side * side), colour = paint(l, slopes(l), 6)
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const c = (first + j) * n + first + i, o = (j * side + i) * 4, wet = !Number.isNaN(l.level[c])
    const light = wet ? 1 : 1.05 + Math.max(-.45, Math.min(.45, (h[c + 1] - h[c - 1] + h[c + n] - h[c - n]) / (4 * cell) * 1.6))
    for (let k = 0; k < 3; k++) pixels[o + k] = wet ? [92, 138, 172][k] : colour[c * 4 + k] * light
    pixels[o + 3] = 255; water[j * side + i] = +wet
  }
  return { side, pixels, wet: water }
}

const send = (m: FromWorker, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)
/** the city's money right now, for it changes with every answer while the month stands still */
export type Purse = Pick<Stats, 'cityCash' | 'fund' | 'debt'>
const purse = (s: Sim): Purse => ({ cityCash: s.cityCash, fund: s.fund, debt: s.bank.debt })
let sim: Sim | undefined, setup: Setup | undefined, deeds: Deeds = [], ground = ''
/** saved cities fit as long as this and the names of all fields stay the same */
const VERSION = [FORMAT, KINDS.length, LANDMARKS.length, TRADES.length, TASTES.length, DEPARTMENTS.length, ITEMS.length].join()
/** A number for the land a city was founded on. Streets and plots are saved with the city, so the way cities are founded may change. */
const survey = ({ map: m }: Sim, { height: h, level: l }: Land) => { let x = m.nodes; for (let i = 0; i < h.length; i += 7) x = hash(x, i, Math.round(h[i] * 100), Number.isNaN(l[i]) ? 0 : 1 + Math.round(l[i] * 100)); return `land ${x}` }
const found = (options: Options, land: Setup, seen: boolean) => {
  const l = makeLand(land, text => send({ type: 'progress', text })), width = options.side * BLOCK
  sim = new Sim(options, groundOf(l, width)); setup = land; ground = survey(sim, l)
  return seen ? picture(l, width) : undefined
}
/** the whole map; `later`: plots may have been merged by now */
const chart = (s: Sim, view: Picture | undefined, later = false) => {
  const { nx, ny, from, to, major, poly, size, side, tiles, ptile, pnode, plink, links, plots, ltile, nz, len, path, pathAt, pathTo, grid, roads, centre, crossing, crossings, woods, into } = s.map, quads = later ? poly.slice() : poly
  shown = ''; s.map.fenced.clear(); s.map.changes = { plots: new Set(), streets: new Set(), nodes: 0 }; told = s.map.placed; s.mergers.length = 0
  for (let p = 0; p < plots; p++) if (into[p] >= 0) quads.fill(0, p * 8, p * 8 + 8)
  send({ type: 'map', nx, ny, from, to, major, poly: quads, size, side, tiles, ptile, pnode, plink, links, plots, ltile, nz, len, path, pathAt, pathTo, grid, roads, centre, over: Uint8Array.from(crossing, c => c < 0 ? 0 : crossings[c].tunnel ? 2 : 1), woods, into, yards: s.map.yards, alleys: used(s), plans: kept(s), closed: s.map.closed, picture: view }, view ? [view.pixels.buffer] : [])
}
const show = (s: Sim, stats: Stats[], ms: number) => { const v = view(s); send({ type: 'state', stats, ms, view: v, city: city(s) }, Object.values(v).flatMap(a => ArrayBuffer.isView(a) ? [a.buffer as ArrayBuffer] : [])) }
const save = async (s: Sim, { slot, page, twin }: Extract<ToWorker, { type: 'save' }>) => {
  const t = performance.now(), month = s.month
  try {
    const kept: Kept = { version: VERSION, land: setup!, options: s.o, deeds: deeds.slice(), month, ground, sim: freeze(s, [s.map.ground]) }
    await write(slot === 'city' ? { city: kept, page, ...twin ? {} : { twin: undefined } } : { twin: kept })
    send({ type: 'saved', month, ms: performance.now() - t })
  } catch (e) { send({ type: 'saved', month, error: String(e), ms: performance.now() - t }) }
}
const load = async (slot: Slot, month: number) => {
  try {
    const kept = await read<Kept>(slot)
    if (!kept || kept.month !== month) throw new Unreadable('the saved parts do not belong together')
    if (kept.version !== VERSION) throw new Unreadable(`version ${kept.version} instead of ${VERSION}`)
    const seen = found(kept.options, kept.land, slot === 'city')
    // until 2026-12-31 the number also counted the plots at the founding
    if (kept.ground.startsWith('land') && ground !== kept.ground) throw new Unreadable('the land has another shape')
    thaw(sim!, kept.sim, [sim!.map.ground]); sim!.map.rim(); sim!.traffic.caughtUp(); sim!.caughtUp(); if (!sim!.bikes.known) sim!.bikes.step(sim!.month, true); deeds = kept.deeds
    chart(sim!, seen, true)
    if (slot === 'city') show(sim!, [], 0)
  } catch (e) { sim = undefined; send({ type: 'unreadable', text: String(e) }) }
}

const names = 'Ada Ben Carla David Elif Finn Greta Hugo Ines Jonas Kaja Luca Mara Nils Olga Pablo Rahel Sami Tilda Urs Vera Wim Yara Zeno Alma Bruno Chiara Dario Emma Felix Hana Ivo Lena Marco Noor Otto Pia Reto Sofia Theo'.split(' ')
const mood = ['The owner waits long before changing anything.', 'The owner reacts at an average pace.', 'The owner reacts fast to every change.']
const work = ['an export firm', 'a shop', 'a builder', 'the city', 'a restaurant', 'a childcare centre', 'a research firm', 'a hotel', 'an office']
const LOVES = ['quiet streets', 'green surroundings', 'space at home', 'evenings out', 'a short commute', 'doing without a car', 'the common good', 'running a business', 'deciding fast']
/** what a household cares about most and least, if it stands out */
const character = (s: Sim, h: number) => {
  const all = LOVES.map((name, t) => ({ name, x: s.likes(h, t) })).sort((a, b) => b.x - a.x), top = all.filter(a => a.x > KEEN).slice(0, 2), low = all.at(-1)!
  return `${top.length ? ` Cares a lot about ${top.map(a => a.name).join(' and ')}${low.x < COOL ? `, little about ${low.name}` : ''}.` : low.x < COOL ? ` Cares little about ${low.name}.` : ''}`
}
const money = (x: number) => Math.round(x).toLocaleString('en-GB')
const use = ['small flats', 'two-room flats', 'family flats', 'large homes', 'small business units', 'medium business units', 'large business units', 'halls', 'large halls'], one = ['small flat', 'two-room flat', 'family flat', 'large home', 'small business unit', 'medium business unit', 'large business unit', 'hall', 'large hall']

const view = (s: Sim): View => {
  const n = s.map.plots, L = s.map.links, edge = s.frontier(), v: View = { use: s.bCls.slice(0, n), mixed: Uint8Array.from(s.bShops.subarray(0, n), x => +(x > 0)), cls: s.bCls.slice(0, n), floors: s.bFloors.slice(0, n), foot: s.bCover.slice(0, n).map((x, p) => s.bCls[p] < 0 ? x : Math.min(.8, x * s.map.area[p] / (extent(s.map.poly.subarray(p * 8, p * 8 + 8)) || 1))), rent: new Float32Array(n), land: new Float32Array(n), empty: new Float32Array(n), busy: s.bBusy.slice(0, n), held: Uint8Array.from(s.bHeld.subarray(0, n), (x, p) => !s.ready[p] ? 0 : x ? x + 1 : +s.kept(p)), flow: s.traffic.flow.slice(0, L), open: s.open.slice(), price: new Float64Array(0), years: new Float64Array(0), slow: s.traffic.T.slice(0, L).map((t, e) => (t - s.traffic.away[e]) / s.traffic.free[e]), zone: Uint8Array.from(s.map.pnode.subarray(0, n), k => s.zone(k)), mergers: s.mergers.splice(0), bodies: new Map(s.bodies), early: new Set(s.early), clear: Float32Array.from({ length: n }, (_, p) => s.map.clear(s.map.shapes[p])), news: fresh(s), barred: Uint8Array.from(edge.near, (x, t) => x < 0 ? 0 : !edge.area[t] ? 2 : !edge.linked[t] ? 1 : s.landIn ? 3 : 0), cover: new Float32Array(n * KINDS.length), around: new Float32Array(n), lanes: s.traffic.lanes.slice(0, L), built: s.traffic.built.slice(0, L), ready: s.ready.slice(0, n), taste: new Float32Array(n * TASTES.length).fill(-1), smog: s.air.smog.slice(), crime: s.crime.rate.slice(), alive: new Float32Array(s.map.nodes), woods: s.woods.slice(0, n) }
  for (const w of s.services.spans) for (const e of s.map.crossings[w.crossing].links) v.built[e] = v.built[e ^ 1] = 2
  const once = new Float32Array(s.map.nodes)
  // trees felled for buildings do not count as withered
  for (let p = 0; p < n; p++) if (s.bCls[p] < 0 && !s.bPub[p] && !s.bBusy[p]) { const k = s.map.pnode[p]; once[k] += s.map.woods[p]; v.alive[k] += s.woods[p] }
  for (let k = 0; k < once.length; k++) v.alive[k] = once[k] ? v.alive[k] / once[k] : s.map.nwoods[k] ? s.air.alive(k) : 1
  const N = s.map.nodes
  v.price = Float64Array.from(s.tilePrices(edge)); v.years = Float64Array.from(s.tileYears(edge, v.price))
  for (let p = 0; p < n; p++) {
    for (let k = 0; k < KINDS.length; k++) v.cover[k * n + p] = s.services.cover[k * N + s.map.pnode[p]]
    v.around[p] = s.services.around(p)
    v.land[p] = s.bLand[p] / Math.max(1, s.map.area[p])
    let r = 0, a = 0, e = 0, homes = 0, firms = 0, desks = 0, stays = 0
    const like = new Float64Array(TASTES.length)
    for (let u = s.bFirst[p]; u >= 0; u = s.uNext[u]) {
      r += s.uRent[u]; a += CLASS_AREA[s.uCls[u]]
      if (s.uHh[u] < 0 && s.uFirm[u] < 0) e++
      if (s.uHh[u] >= 0) { homes++; for (let t = 0; t < like.length; t++) like[t] += s.likes(s.uHh[u], t) }
      if (s.storey(u) === 2) continue
      if (s.uFirm[u] >= 0 && [1, 4, 7].includes(s.fSector[s.uFirm[u]])) v.use[p] = 10
      else if (s.uFirm[u] >= 0 && s.fSector[s.uFirm[u]] === 6 && v.use[p] !== 10) v.use[p] = 11
      if (s.uFirm[u] >= 0) { firms++; if (s.fSector[s.uFirm[u]] === 8) desks++; if (s.fSector[s.uFirm[u]] === 7) stays++ }
    }
    // who is above the shops says what the building is
    if (desks && desks * 2 >= firms) v.use[p] = 12
    if (stays && stays * 3 >= firms) v.use[p] = 13
    if (homes) for (let t = 0; t < like.length; t++) v.taste[t * n + p] = like[t] / homes
    if (a) { v.rent[p] = r / a; v.empty[p] = e / s.count(p) }
  }
  return v
}

const describe = (s: Sim, p: number): PlotInfo => {
  const c = s.bCls[p], owner = s.plotOwner(p), info: PlotInfo = { title: '', facts: [], people: [], more: 0 }
  const f = info.facts, own = s.services.list.find(x => x.plots.includes(p))
  if (own) {
    const v = s.services, ready = own.opens <= s.month, name = v.nameOf(own)
    info.title = ready ? own.works > s.month ? `${name}, works for ${own.works - s.month} more months` : name : `${name}, opens in ${own.opens - s.month} months`
    f.push(own.kind === BUS ? ['Room for', `${Math.round(DEPOT_ROOM * own.size)} buses`] : own.kind === PRISON ? ['Built for', `${money(v.jailRoom(own.size))} prisoners`] : own.kind === COURT ? ['Built for', `${money(v.jailRoom(own.size, COURT))} cases a month`] : own.kind === HALL ? ['Desks', money(v.jailRoom(own.size, HALL))] : own.mark < 0 ? ['Built for', `${money(s.services.room(own.kind, own.size))} ${KINDS[own.kind].users ?? 'people'}`] : ['Draws', `${money(LANDMARKS[own.mark].draw * own.size * v.condition(own))} hotel nights a month`], ['Building it today', money(v.value(own))])
    if (ready) f.push(['Last renewed', `${Math.round(v.age(own))} years ago, lasts about ${v.life(own)}`], ['Condition', `${Math.round(v.condition(own) * 100)}%`])
    if (ready && own.kind === BUS) f.push(['Out on the streets', `${Math.round(v.busesAt(own))} buses`])
    if (ready && own.kind === HALL) f.push(['Work here', money(own.load)], ...(v.clerked - v.seated >= 1 ? [['Without a desk in the city', money(v.clerked - v.seated)] as [string, string]] : []))
    if (ready && own.mark < 0 && own.kind !== HALL) f.push(['Serves', `${money(own.load)} ${own.kind === BUS ? 'commuters' : own.kind === PRISON ? 'prisoners' : own.kind === COURT ? 'cases a month' : KINDS[own.kind].users ?? 'people'}`], ['Quality', `${Math.round(Math.min(1, own.quality) * 100)}%`])
    if (ready && own.kind === COURT) f.push(['A case takes', `${Math.round(s.crime.court.wait)} months`], ['Cases waiting', money(s.crime.court.waiting)])
    if (ready && own.kind === 0) f.push(['Prison cells', `${v.policeCells(own)}`])
    if (own.firm >= 0) f.push(['Staff', `${s.fHeads[own.firm]}, ${s.fVac[own.firm]} jobs open`], ['Pay', `${money(s.fWage[own.firm])} a month`])
    return info
  }
  const cars = s.map.plink[p] < 0 ? 0 : s.traffic.flow[s.map.plink[p]] + s.traffic.flow[s.map.plink[p] ^ 1]
  f.push(['Street in front', `${s.loud[p] < .15 ? 'quiet' : s.loud[p] < .45 ? 'lively' : 'busy'}, ${money(cars)} simulated cars a day`])
  f.push(['Land value', `${money(s.bLand[p] / s.map.area[p])} per m²`], ['Plot', `${money(s.map.area[p])} m²${s.parts.has(p) ? `, merged from ${s.parts.get(p)!.length}` : ''}`], ...(s.map.pz[p] ? [['Lies at', `${money(s.map.pz[p])} m above the sea, ${s.map.slope[p] < .03 ? 'level' : `sloping ${Math.round(s.map.slope[p] * 100)}%`}${s.woods[p] > .3 ? ', wooded' : ''}`]] as [string, string][] : []), ['Owner', owner < 0 ? 'outside investor' : `${names[s.hUid[owner] % names.length]}, who lives here`])
  if (s.map.line(s.map.plink[p]) > s.map.half(s.map.plink[p])) f.push(['Building line', `new buildings stand ${LATER} m from the middle of the street${s.map.deep(p) || s.bPub[p] ? '' : '; the plot is too shallow for that, so nobody builds until a neighbour buys it'}`])
  const meant = s.services.meantFor(p)
  if (meant) f.push(['Bought by the city for', meant])
  if (c < 0) { info.title = s.bBusy[p] ? 'Building site' : s.bHeld[p] > 1 ? 'Land of the city' : s.kept(p) ? 'Site for a public building' : 'Empty plot'; return info }
  const some = (n: number, k: number) => `${n} ${n > 1 ? use[k] : one[k]}`
  info.title = `${s.bInn[p] ? 'Hotel' : some(s.bUnits[p], c)}${s.bShops[p] ? ` above ${some(s.bShops[p], s.bShopCls[p])}` : ''}, ${s.bFloors[p]} ${s.bFloors[p] > 1 ? 'floors' : 'floor'}`
  f.push(['Owner earns', `${money(s.bIncome[p])} a month after costs`])
  for (let u = s.bFirst[p]; u >= 0; u = s.uNext[u]) {
    const h = s.uHh[u], k = s.uFirm[u]
    if (h < 0 && k < 0) { info.more++; continue }
    if (info.people.length >= 14) continue
    if (k >= 0) {
      const sec = s.fHeavy[k] ? 'Factory' : ['Export firm', 'Shop', 'Builder', 'City office', 'Restaurant', 'Childcare centre', 'Research firm', 'Hotel', s.law(k) ? 'Law firm' : 'Office'][s.fSector[k]]
      info.people.push({ who: `${sec}, ${s.fHeads[k]} staff`, why: `Pays ${money(s.fWage[k])} a month, rent ${money(s.uRent[u])}, profit ${money(s.fProfit[k])}.${s.fSolo[k] ? ' Founded by someone who found no job.' : ''}${s.fDue[k] > 0 ? ' Investing in better technology.' : ''}${s.fSector[k] === 3 ? '' : ` ${mood[s.mood(k)]}`}` })
      continue
    }
    const who: string[] = [], jobs: string[] = []
    let min = 0
    for (let i = s.hHead[h]; i >= 0; i = s.pNext[i]) {
      const n = names[hash(s.pUid[i], 1, 1, 1) % names.length]
      who.push(`${n} (${s.pAge[i] / 12 | 0})`); min += s.pMin[i]
      if (s.pStay[i]) jobs.push(`${n} stays home with a small child`)
      else if (s.pTrain[i]) jobs.push(`${n} is learning to be a ${TRADES[s.pGoal[i]]}`)
      else if (s.pFirm[i] >= 0) jobs.push(`${n}${s.pTrade[i] ? `, a ${TRADES[s.pTrade[i]]},` : ''} works for ${s.law(s.pFirm[i]) ? 'a law firm' : work[s.fSector[s.pFirm[i]]]}, ${Math.round(s.pMin[i])} min ${s.pCar[i] ? 'by car' : s.pBus[i] ? 'by bus' : s.pBike[i] ? 'by bike' : 'on foot'}`)
    }
    let why = `Income ${money(s.income(h))}, rent ${money(s.uRent[u])}. ${jobs.join('. ')}${jobs.length ? '.' : ''}${s.hCar[h] ? ' They own a car.' : ''}`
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
    info.people.push({ who: who.join(', '), why: why + character(s, h) })
  }
  return info
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (sim && (data.type === 'rules' || data.type === 'buy' || data.type === 'answer' || data.type === 'goal')) deeds.push({ month: sim.month, did: data })
    if (data.type === 'new') {
      deeds = []
      const seen = found(data.options, data.land, !!data.picture)
      chart(sim!, seen)
    } else if (data.type === 'bench') {
      const s = new Sim({ ...defaultOptions(), people: data.people, side: data.side }, gentle(1, data.side * BLOCK))
      // the first year is untypical: everyone looks for a home at once
      for (let m = 0; m < 12; m++) { s.step(); send({ type: 'bench', done: m + 1, total: data.months + 12, ms: 0, pop: 0, decisions: 0 }) }
      let ms = 0, d = 0
      for (let m = 0; m < data.months; m++) {
        const t = performance.now(); s.step(); ms += performance.now() - t
        const x = s.history.at(-1)!; d += x.decisions
        send({ type: 'bench', done: 13 + m, total: data.months + 12, ms: ms / (m + 1), pop: x.pop, decisions: d / (m + 1) })
      }
    } else if (data.type === 'load') void load(data.slot, data.month)
    else if (!sim) return
    else if (data.type === 'save') void save(sim, data)
    else if (data.type === 'step') {
      const t = performance.now()
      for (let i = 0; i < data.months; i++) sim.step()
      const ms = (performance.now() - t) / data.months, stats = sim.history.slice(-data.months)
      sim.history.length = 0
      if (data.view) show(sim, stats, ms); else send({ type: 'state', stats, ms })
    } else if (data.type === 'journal') send({ type: 'journal', month: sim.month, fingerprint: sim.fingerprint(), options: sim.o, land: setup, deeds })
    else if (data.type === 'rules') { sim.policy = data.policy; sim.world = data.world }
    else if (data.type === 'buy') { const ok = sim.buyTile(data.tile); send({ type: 'bought', tile: data.tile, ok, purse: purse(sim), view: view(sim) }) }
    else if (data.type === 'goal') { const ok = sim.services.rank(data.id, data.move); send({ type: 'answered', ok, purse: purse(sim), view: view(sim), city: city(sim) }) }
    else if (data.type === 'answer') { const ok = sim.services.answer(data.id, data.choice, data.save); send({ type: 'answered', ok, purse: purse(sim), view: view(sim), city: city(sim) }) }
    else if (data.type === 'plot') send({ type: 'plot', plot: data.plot, lines: describe(sim, data.plot) })
  } catch (e) { send({ type: 'error', text: String(e) }) }
}
