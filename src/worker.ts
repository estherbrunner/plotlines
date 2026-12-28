import { Sim, type Merger, defaultOptions, CLASS_AREA, type Options, type Policy, type World, type Stats, TRADES, TASTES, KEEN, COOL } from './sim.ts'
import { BUS, COURT, PRISON, KINDS, LANDMARKS, type Deed, type Site, type Move } from './services.ts'
import { DEPOT_ROOM, type Plan } from './buses.ts'
import { hash } from './rng.ts'
import { BLOCK } from './map.ts'
import { gentle, groundOf } from './ground.ts'
import { makeLand, WORLD, type Land, type Setup } from './terrain.ts'
import { paint, slopes } from './land-view.ts'
import { FORMAT, freeze, thaw, Unreadable, type Columns } from './save.ts'
import { read, write } from './store.ts'
import { DEPARTMENTS, ITEMS } from './accounts.ts'

export interface View { use: Int8Array; /** class of each building: 0 to 3 homes, then premises and halls */ cls: Int8Array; floors: Uint8Array; /** share of each plot under its building */ foot: Float32Array; rent: Float32Array; land: Float32Array; empty: Float32Array; busy: Uint8Array; flow: Float32Array
  /** per land tile: already part of the city, and the asking price (Infinity: not for sale) */
  open: Uint8Array; price: Float64Array; /** years until a tile has paid for itself */ years: Float64Array
  /** per street and direction: how much longer drivers need than on an empty street, 1 = no delay */ slow: Float32Array
  /** 0 centre, 1 inner ring, 2 outskirts, per plot */ zone: Uint8Array
  /** land kept for the public: 1 a large site laid out for a public building, 2 part of one the city bought, 3 bought for what the city saves up for */ held: Uint8Array
  /** plots merged since the last view, in order */ mergers: Merger[]; /** then the streets, plots and junctions that are new or changed */ news: News
  /** why a tile next to the city is not for sale: 1 no street can get there, 2 nothing can be built there, 3 Planning is still preparing the purchase */ barred: Uint8Array
  /** service quality per kind at [kind * plots + plot], and the effect of streets and neighbours on well-being */
  cover: Float32Array; around: Float32Array; /** how often each street was widened */ lanes: Uint8Array
  /** per street: 0 not there, 1 open, 2 being built */ built: Uint8Array; /** plots with a street in front of them */ ready: Uint8Array
  /** how much residents care, on average, at [taste * plots + plot]; -1: nobody lives there */ taste: Float32Array
  /** fumes, and share of the natural trees on free land still standing, per crossing; trees per plot */ smog: Float32Array; /** thefts around each crossing, 1: as many as people are used to */ crime: Float32Array; alive: Float32Array; woods: Float32Array }
/** What was added to the map: how many links and plots there are now; streets with their middle lines, stored from point `at` on; plots with their corners, all 0 if there is none any more */
export interface News {
  links: number; plots: number; grid?: Int32Array
  streets: { k: number; from: number; to: number; major: number; tile: number; len: number; at: number; line: Float32Array }[]
  lots: { p: number; quad: Float32Array; tile: number; node: number; link: number; woods: number }[]
  nodes: { n: number; x: number; y: number; z: number }[]
}
/** what is new on the map since this was asked last */
const fresh = (s: Sim): News => {
  const { map: m } = s, { streets, plots, nodes } = m.changes, old = told
  told = m.placed
  m.changes = { plots: new Set(), streets: new Set(), nodes: 0 }
  return {
    links: m.links, plots: m.plots, grid: nodes ? m.grid.slice() : undefined,
    streets: Array.from(streets, k => ({ k, from: m.from[k * 2], to: m.to[k * 2], major: m.major[k * 2], tile: m.ltile[k * 2], len: m.len[k * 2], at: m.pathAt[k], line: m.path.slice(m.pathAt[k] * 2, m.pathTo[k] * 2) })),
    lots: Array.from(plots).filter(p => m.into[p] < 0).map(p => ({ p, quad: m.poly.slice(p * 8, p * 8 + 8), tile: m.ptile[p], node: m.pnode[p], link: m.plink[p], woods: m.woods[p] })),
    nodes: nodes ? Array.from({ length: nodes - old }, (_, k) => { const n = old + k; return { n, x: m.nx[n], y: m.ny[n], z: m.nz[n] } }) : [],
  }
}
/** junctions the page knows */
let told = 0
export interface PublicInfo {
  /** share of the wanted staff the budget pays for */
  /** per department: the part of the staff it asks for that the budget pays */ funded: Float64Array; /** per department: what all it asks for costs a month, and for streets as good as usual */ needs: { staff: number; running: number; repairs: number; streets: number }[]
  /** how well Finance and Planning do their work, 1 with enough staff */ skill: number[]; /** months until Planning has prepared the next purchase of land */ landIn: number
  facilities: { kind: number; /** which landmark, or -1 */ mark: number; size: number; plots: number[]; ready: boolean; /** 1: as good as new */ state: number }[]
  /** bus lines: stops, streets, minutes between two buses, commuters who use it */ lines: { stops: number[]; links: number[]; every: number; riders: number; ready: boolean }[]
  /** per department and item of `accounts.ts`: what came in and, below zero, went out in an average month of the last year */ accounts: Float64Array; /** value of all land that pays land tax */ taxable: number; /** what ministers spent on urgent matters since the last budget day */ rushed: { spent: number; names: string[] }
  /** what the city saves up for, in this order */ goals: { id: number; name: string; kind: number; price: number; /** the city owns the land already */ bought: boolean }[]
  proposals: { id: number; kind: number; topic: 'build' | 'renew' | 'replace'; state: number; name: string; far: number; pop: number; cap: number; /** most the banks would lend for it, and at which yearly interest */ credit: number; rate: number; sites: SiteInfo[]; pick: number; /** a service people cannot do without is failing: this does not wait for the budget day */ urgent: boolean; /** costs more than it brings */ doubt: boolean; /** `cap` counts places that are not open yet */ ahead: boolean; /** what the city saves up for would come too late */ late?: string }[]
  /** per taste, the share of adults who care a lot and who care little */
  culture: { keen: number; cool: number }[]
  trades: { name: string; pay: number; open: number }[]; news: { month: number; text: string }[]
}
export interface SiteInfo { what: Deed; name: string; links: number[]; /** a new bus line */ bus?: Plan; gain: number; /** m² it opens up */ opens: number; /** guest nights a month */ draw: number; plots: number[]; /** m² of its land */ area: number; price: number; monthly: number; room: number; /** people living close by, and its effect on their well-being */ near: number; effect: number; /** what the savings may add */ fund: number; /** someone builds there by now, or the rules forbid it */ gone?: boolean }
/** what the player did, and in which month; together with the options and the land it makes the same city again */
export type Deeds = { month: number; did: Extract<ToWorker, { type: 'rules' | 'buy' | 'answer' | 'goal' }> }[]
export type ToWorker =
  | { type: 'journal' }
  /** saves the city in the browser, with what the page needs to go on; the twin has a place of its own */
  | { type: 'save'; slot: Slot; page?: Saved; /** there is a twin that is saved too */ twin?: boolean } | { type: 'load'; slot: Slot; month: number }
  | { type: 'new'; options: Options; land: Setup; /** send a picture of the land */ picture?: boolean } | { type: 'step'; months: number; view: boolean }
  | { type: 'rules'; policy: Policy; world: World } | { type: 'plot'; plot: number } | { type: 'buy'; tile: number } | { type: 'answer'; id: number; choice: number | 'later'; /** not now, but save up for it; with id -1: stop saving */ save?: boolean } | { /** changes the order of what the city saves up for */ type: 'goal'; id: number; move: Move } | { type: 'bench'; people: number; side: number; months: number }
export type FromWorker =
  | { type: 'map'; nx: Float32Array; ny: Float32Array; from: Int32Array; to: Int32Array; major: Uint8Array; poly: Float32Array; size: number; side: number; tiles: number; ptile: Int32Array; pnode: Int32Array; plink: Int32Array; /** in use so far; the tables have room for more */ links: number; plots: number; ltile: Int32Array; nz: Float32Array; len: Float32Array; path: Float32Array; pathAt: Int32Array; pathTo: Int32Array; grid: Int32Array; roads: number[][]; centre: number; /** per street: 0 on the ground, 1 a bridge, 2 a tunnel */ over: Uint8Array; /** share of each plot under trees at the start */ woods: Float32Array; picture?: Picture; /** kept by the page: which plot each merged one belongs to, or -1, and how often a plot has grown */ into?: Int32Array; grown?: Uint8Array; /** and what the 3D view has not taken in yet */ fresh?: { streets: Set<number>; plots: Set<number> } }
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
/** a number for the land a city was founded on */
const survey = ({ map: m }: Sim) => { let x = m.plots; for (const a of [m.nx, m.ny, m.nz, m.path, m.poly, m.woods]) for (let i = 0; i < a.length; i++) if (a[i]) x = hash(x, i, Math.round(a[i] * 100), 0); return `${m.nodes},${m.links},${x}` }
const found = (options: Options, land: Setup, seen: boolean) => {
  const l = makeLand(land, text => send({ type: 'progress', text })), width = options.side * BLOCK
  sim = new Sim(options, groundOf(l, width)); setup = land; ground = survey(sim)
  return seen ? picture(l, width) : undefined
}
/** the whole map; `later`: plots may have been merged by now */
const chart = (s: Sim, view: Picture | undefined, later = false) => {
  const { nx, ny, from, to, major, poly, size, side, tiles, ptile, pnode, plink, links, plots, ltile, nz, len, path, pathAt, pathTo, grid, roads, centre, crossing, crossings, woods, into } = s.map, quads = later ? poly.slice() : poly
  s.map.changes = { plots: new Set(), streets: new Set(), nodes: 0 }; told = s.map.placed; s.mergers.length = 0
  for (let p = 0; p < plots; p++) if (into[p] >= 0) quads.fill(0, p * 8, p * 8 + 8)
  send({ type: 'map', nx, ny, from, to, major, poly: quads, size, side, tiles, ptile, pnode, plink, links, plots, ltile, nz, len, path, pathAt, pathTo, grid, roads, centre, over: Uint8Array.from(crossing, c => c < 0 ? 0 : crossings[c].tunnel ? 2 : 1), woods, into, picture: view }, view ? [view.pixels.buffer] : [])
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
    if (ground !== kept.ground) throw new Unreadable('the land has another shape')
    thaw(sim!, kept.sim, [sim!.map.ground]); deeds = kept.deeds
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
const use = ['small flats', 'two-room flats', 'family flats', 'large homes', 'small premises', 'medium premises', 'large premises', 'halls', 'large halls']

const view = (s: Sim): View => {
  const n = s.map.plots, L = s.map.links, edge = s.frontier(), v: View = { use: s.bCls.slice(0, n), cls: s.bCls.slice(0, n), floors: s.bFloors.slice(0, n), foot: s.bCover.slice(0, n), rent: new Float32Array(n), land: new Float32Array(n), empty: new Float32Array(n), busy: s.bBusy.slice(0, n), held: Uint8Array.from(s.bHeld.subarray(0, n), (x, p) => !s.ready[p] ? 0 : x ? x + 1 : +s.kept(p)), flow: s.traffic.flow.slice(0, L), open: s.open.slice(), price: new Float64Array(0), years: new Float64Array(0), slow: s.traffic.T.slice(0, L).map((t, e) => t / s.traffic.free[e]), zone: Uint8Array.from(s.map.pnode.subarray(0, n), k => s.zone(k)), mergers: s.mergers.splice(0), news: fresh(s), barred: Uint8Array.from(edge.near, (x, t) => x < 0 ? 0 : !edge.area[t] ? 2 : !edge.linked[t] ? 1 : s.landIn ? 3 : 0), cover: new Float32Array(n * KINDS.length), around: new Float32Array(n), lanes: s.traffic.lanes.slice(0, L), built: s.traffic.built.slice(0, L), ready: s.ready.slice(0, n), taste: new Float32Array(n * TASTES.length).fill(-1), smog: s.air.smog.slice(), crime: s.crime.rate.slice(), alive: new Float32Array(s.map.nodes), woods: s.woods.slice(0, n) }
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
      if (s.uFirm[u] >= 0 && [1, 4, 7].includes(s.fSector[s.uFirm[u]])) v.use[p] = 10
      else if (s.uFirm[u] >= 0 && s.fSector[s.uFirm[u]] === 6 && v.use[p] !== 10) v.use[p] = 11
      if (s.uFirm[u] >= 0) { firms++; if (s.fSector[s.uFirm[u]] === 8) desks++; if (s.fSector[s.uFirm[u]] === 7) stays++ }
    }
    // a shop on the ground floor does not make an office building a shop
    if (desks && desks * 2 >= firms) v.use[p] = 12
    if (stays && stays * 3 >= firms) v.use[p] = 13
    if (homes) for (let t = 0; t < like.length; t++) v.taste[t * n + p] = like[t] / homes
    if (a) { v.rent[p] = r / a; v.empty[p] = e / s.bUnits[p] }
  }
  return v
}

const site = (s: Sim, x: Site, kind: number): SiteInfo => ({ what: x.what, name: x.name, links: [...new Set(x.links)], bus: x.bus, gain: x.gain, opens: x.opens ?? 0, draw: x.mark < 0 ? 0 : LANDMARKS[x.mark].draw * x.size, plots: x.plots, area: x.plots.reduce((a, p) => a + s.map.area[p], 0), price: x.price, monthly: x.monthly, room: kind === PRISON || kind === COURT ? s.services.jailRoom(x.size, kind) : x.mark < 0 && KINDS[kind] ? s.services.room(kind, x.size) : 0, near: x.near, effect: x.effect, fund: 0 })
/** what a proposed site costs by now, and whether it can still be had */
const now = (s: Sim, kind: number, x: Site) => { const t = s.services.today(kind, x); return t ? { price: t.price } : { gone: true } }
/** the yearly value of the land that pays land tax */
const taxable = (s: Sim) => { let x = 0; for (let p = 0; p < s.map.plots; p++) if (!s.bPub[p]) x += s.bLand[p]; return x }
const culture = (s: Sim) => {
  const T = TASTES.length, keen = new Float64Array(T), cool = new Float64Array(T)
  let n = 0
  for (let i = 0; i < s.pTop; i++) if (s.pHh[i] >= 0 && s.isAdult(i)) { n++; for (let t = 0; t < T; t++) { const x = s.pTaste[i * T + t]; if (x > KEEN) keen[t]++; else if (x < COOL) cool[t]++ } }
  return TASTES.map((_, t) => ({ keen: keen[t] / n, cool: cool[t] / n }))
}
const city = (s: Sim): PublicInfo => ({
  culture: culture(s),
  funded: s.services.funded.slice(), needs: s.services.needs(), accounts: s.accounts.mean(), taxable: taxable(s), rushed: s.services.rushed.year === ((s.month - 1) / 12 | 0) ? { spent: s.services.rushed.spent, names: s.services.rushed.names.slice() } : { spent: 0, names: [] },
  skill: s.services.skill.slice(), landIn: s.landIn,
  facilities: s.services.list.map(f => ({ kind: f.kind, mark: f.mark, size: f.size, plots: f.plots, ready: f.opens <= s.month && f.works <= s.month, state: s.services.condition(f) })),
  proposals: s.services.proposals.map(p => ({ id: p.id, kind: p.kind, topic: p.topic, state: p.state, name: p.sites[0].of ? s.services.nameOf(p.sites[0].of) : '', far: p.far, pop: p.pop, cap: p.cap, credit: s.services.credit(p.kind, s.services.dire(p)), rate: s.bank.rate(p.sites[p.pick].price), sites: p.sites.map(x => ({ ...site(s, x, p.kind), ...now(s, p.kind, x), fund: s.services.fundFor(p, x) })), pick: p.pick, urgent: s.services.dire(p), doubt: !!p.doubt, ahead: !!p.ahead, late: p.late })),
  lines: s.buses.lines.map(l => ({ stops: l.stops, links: s.buses.way(l.stops), every: l.every, riders: Math.round(l.riders), ready: l.opens <= s.month })),
  goals: s.services.goals.map(g => ({ id: g.id, name: g.site.name, kind: g.kind, price: g.site.price, bought: g.site.plots.some(p => s.services.bought.has(p)) })),
  trades: TRADES.map((name, t) => ({ name, pay: s.tradeWage[t], open: s.tradeOpen[t] })), news: s.services.log.splice(0),
})

const describe = (s: Sim, p: number): PlotInfo => {
  const c = s.bCls[p], owner = s.plotOwner(p), info: PlotInfo = { title: '', facts: [], people: [], more: 0 }
  const f = info.facts, own = s.services.list.find(x => x.plots.includes(p))
  if (own) {
    const v = s.services, ready = own.opens <= s.month, name = v.nameOf(own)
    info.title = ready ? own.works > s.month ? `${name}, works for ${own.works - s.month} more months` : name : `${name}, opens in ${own.opens - s.month} months`
    f.push(own.kind === BUS ? ['Room for', `${Math.round(DEPOT_ROOM * own.size)} buses`] : own.kind === PRISON ? ['Built for', `${money(v.jailRoom(own.size))} prisoners`] : own.kind === COURT ? ['Built for', `${money(v.jailRoom(own.size, COURT))} cases a month`] : own.mark < 0 ? ['Built for', `${money(s.services.room(own.kind, own.size))} ${KINDS[own.kind].users ?? 'people'}`] : ['Draws', `${money(LANDMARKS[own.mark].draw * own.size * v.condition(own))} hotel nights a month`], ['Building it today', money(v.value(own))])
    if (ready) f.push(['Last renewed', `${Math.round(v.age(own))} years ago, lasts about ${v.life(own)}`], ['Condition', `${Math.round(v.condition(own) * 100)}%`])
    if (ready && own.kind === BUS) f.push(['Out on the streets', `${Math.round(v.busesAt(own))} buses`])
    if (ready && own.mark < 0) f.push(['Serves', `${money(own.load)} ${own.kind === BUS ? 'commuters' : own.kind === PRISON ? 'prisoners' : own.kind === COURT ? 'cases a month' : KINDS[own.kind].users ?? 'people'}`], ['Quality', `${Math.round(Math.min(1, own.quality) * 100)}%`])
    if (ready && own.kind === COURT) f.push(['A case takes', `${Math.round(s.crime.court.wait)} months`], ['Cases waiting', money(s.crime.court.waiting)])
    if (ready && own.kind === 0) f.push(['Prison cells', `${v.policeCells(own)}`])
    if (own.firm >= 0) f.push(['Staff', `${s.fHeads[own.firm]}, ${s.fVac[own.firm]} jobs open`], ['Pay', `${money(s.fWage[own.firm])} a month`])
    return info
  }
  const cars = s.map.plink[p] < 0 ? 0 : s.traffic.flow[s.map.plink[p]] + s.traffic.flow[s.map.plink[p] ^ 1]
  f.push(['Street in front', `${s.loud[p] < .15 ? 'quiet' : s.loud[p] < .45 ? 'lively' : 'busy'}, ${money(cars)} simulated cars a day`])
  f.push(['Land value', `${money(s.bLand[p] / s.map.area[p])} per m²`], ['Plot', `${money(s.map.area[p])} m²${s.parts.has(p) ? `, merged from ${s.parts.get(p)!.length}` : ''}`], ...(s.map.pz[p] ? [['Lies at', `${money(s.map.pz[p])} m above the sea, ${s.map.slope[p] < .03 ? 'level' : `sloping ${Math.round(s.map.slope[p] * 100)}%`}${s.woods[p] > .3 ? ', wooded' : ''}`]] as [string, string][] : []), ['Owner', owner < 0 ? 'outside investor' : `${names[s.hUid[owner] % names.length]}, who lives here`])
  const meant = s.services.meantFor(p)
  if (meant) f.push(['Bought by the city for', meant])
  if (c < 0) { info.title = s.bBusy[p] ? 'Building site' : s.bHeld[p] > 1 ? 'Land of the city' : s.kept(p) ? 'Site for a public building' : 'Empty plot'; return info }
  info.title = `${s.bUnits[p]} ${use[c]}, ${s.bFloors[p]} ${s.bFloors[p] > 1 ? 'floors' : 'floor'}`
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
      else if (s.pFirm[i] >= 0) jobs.push(`${n}${s.pTrade[i] ? `, a ${TRADES[s.pTrade[i]]},` : ''} works for ${s.law(s.pFirm[i]) ? 'a law firm' : work[s.fSector[s.pFirm[i]]]}, ${Math.round(s.pMin[i])} min ${s.pCar[i] ? 'by car' : s.pBus[i] ? 'by bus' : 'on foot'}`)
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
