import { BUILDING, DEPARTMENTS, FINANCE, LEAST, allot, divide, INCOME, PLANNING, RENEWALS, REPAIRS, RUNNING, STAFF, ITEMS, CULTURE, SECURITY, SOCIAL, TRANSPORT, UTILITIES, inCharge } from './accounts.ts'
import { BEAR } from './junctions.ts'
import { broad, FOR_CARS, WIDENINGS } from './streets.ts'
import { FUMES, LAWYER, NOISE, type Sim } from './sim.ts'
import { Rng, unit } from './rng.ts'
import { DRIFT } from './air.ts'
import { BLOCK, WIDE, type Lot } from './map.ts'
import { Waters, type Bank } from './water.ts'
import { cellsOf } from './crime.ts'
import { AWAY, duty } from './court.ts'
import { BUS_COST, BUS_RUNNING, CREW, DEPOT_ROOM, SPARED, STOP_COST, type Plan } from './buses.ts'
import { MINUTE, PUPIL } from './sim.ts'

type Lots = [small: number, usual: number, large: number]
export interface Kind {
  id: 'police' | 'fire' | 'school' | 'hospital' | 'water' | 'power' | 'waste' | 'sewage' | 'secondary' | 'park' | 'vocational' | 'university'; names: [string, string, string]
  /** neighbouring plots each class takes, if it finds as many. The cheap plants need most room for their size: coal, landfill and ponds. Eight is about the most that lie side by side between streets. */
  plots: Lots
  /** hectares it would really take, per class: where the street plan left a site of about that size it goes there; 0: ordinary plots will do */
  wide: Lots
  /** residents a full-size facility can serve, its price, staff and running costs (energy, material) per 1,000 residents */
  capacity: number; cost: number; staff: number; running: number
  /** how far it reaches at full quality; fades to nothing at twice that */
  reach: number; by: 'minutes' | 'metres'
  /** effect on well-being next door, fading to nothing at `radius` metres */
  effect: number; radius: number
  /** how much households care */
  weight: number
  /** who it is for, if not everybody: how many there are per resident, roughly, and what they are called. All figures per resident above are then per user. */
  share?: number; users?: string
}
export const KINDS: Kind[] = [
  { id: 'police', names: ['Police post', 'Police station', 'Police headquarters'], plots: [1, 2, 4], wide: [0, .25, .8], capacity: 15000, cost: 14e6, staff: 3, running: 4000, reach: 4, by: 'minutes', effect: .03, radius: 400, weight: .08 },
  { id: 'fire', names: ['Volunteer fire station', 'Fire station', 'Main fire station'], plots: [1, 2, 4], wide: [0, .3, .8], capacity: 15000, cost: 12e6, staff: 2, running: 3000, reach: 3, by: 'minutes', effect: -.05, radius: 200, weight: .06 },
  { id: 'school', names: ['Small primary school', 'Primary school', 'Large primary school'], plots: [2, 5, 8], wide: [.45, .5, 1], capacity: 300, cost: 7e6, staff: 105, running: 33000, reach: 900, by: 'metres', effect: .07, radius: 400, weight: .03, share: .06, users: 'pupils' },
  { id: 'hospital', names: ['Clinic', 'Hospital', 'University hospital'], plots: [3, 8, 8], wide: [.5, 2, 5], capacity: 40000, cost: 80e6, staff: 24, running: 20000, reach: 7, by: 'minutes', effect: .06, radius: 400, weight: .1 },
  { id: 'water', names: ['Well and pump', 'Waterworks', 'Large waterworks'], plots: [1, 4, 8], wide: [.25, 1, 2], capacity: 40000, cost: 36e6, staff: 1.5, running: 6000, reach: 3000, by: 'metres', effect: -.05, radius: 250, weight: .25 },
  { id: 'power', names: ['Coal plant', 'Gas plant', 'Solar and storage plant'], plots: [4, 8, 8], wide: [4, 2, 6], capacity: 50000, cost: 90e6, staff: 1.5, running: 14000, reach: 5000, by: 'metres', effect: -.35, radius: 700, weight: .25 },
  { id: 'waste', names: ['Landfill', 'Waste incinerator', 'Recycling and heating plant'], plots: [6, 6, 8], wide: [5, 2, 3], capacity: 30000, cost: 24e6, staff: 2, running: 6000, reach: 4000, by: 'metres', effect: -.28, radius: 600, weight: .12 },
  { id: 'sewage', names: ['Settling ponds', 'Sewage works', 'Biological sewage works'], plots: [6, 6, 8], wide: [5, 1.6, 2.5], capacity: 40000, cost: 32e6, staff: 1, running: 5000, reach: 4500, by: 'metres', effect: -.25, radius: 500, weight: .2 },
  // a longer way is no problem at this age, least of all by bus
  { id: 'secondary', names: ['Small secondary school', 'Secondary school', 'Secondary school campus'], plots: [4, 8, 8], wide: [.8, 1.5, 3], capacity: 600, cost: 17e6, staff: 120, running: 42000, reach: 1800, by: 'metres', effect: .06, radius: 400, weight: .03, share: .07, users: 'pupils' },
  // pleasant or useful, not essential: nobody leaves for lack of one
  { id: 'park', names: ['Pocket park', 'Neighbourhood park', 'City park'], plots: [2, 6, 8], wide: [.5, 2, 8], capacity: 20000, cost: 6e6, staff: .45, running: 1400, reach: 450, by: 'metres', effect: .14, radius: 500, weight: .06 },
  // trades are learned on the job; a school makes it quicker
  { id: 'vocational', names: ['Vocational school', 'Higher vocational school', 'Technical college'], plots: [2, 4, 8], wide: [.3, .8, 1.5], capacity: 400, cost: 14e6, staff: 75, running: 35000, reach: 12, by: 'minutes', effect: .05, radius: 400, weight: .05, share: .014, users: 'learners' },
  // without one there is no research in the city, and firms import what they need to know
  { id: 'university', names: ['Small university', 'University', 'Large university'], plots: [4, 8, 8], wide: [.8, 2, 5], capacity: 600, cost: 42e6, staff: 130, running: 70000, reach: 15, by: 'minutes', effect: .1, radius: 600, weight: .05, share: .012, users: 'students' },
]
const K = KINDS.length
export const SCHOOL = 2, HOSPITAL = 3, WATER = 4, POWER = 5, WASTE = 6, SEWAGE = 7, SECONDARY = 8, PARK = 9, ESSENTIAL = 9, VOCATIONAL = 10, UNIVERSITY = 11, LANDMARK = 12, STREET = 13, CROSSING = 14, BUS = 15, PRISON = 16, COURT = 17, HALL = 18
/** schools of all kinds grow upwards where many live near: up to this many times the usual floors */
const STOREYS = 3
export const teaches = (k: number) => k === SCHOOL || k === SECONDARY || k === VOCATIONAL || k === UNIVERSITY
/** how many projects the city can save up for, one after the other */
export const GOALS = 3
export type Move = 'up' | 'down' | 'remove'
/** good for the city, but it can do without: it saves up for them */
const useful = (k: number) => k === VOCATIONAL || k === UNIVERSITY || k === BUS || k === PRISON || k === COURT || k === HALL
/** residents from which on a city thinks about them. A university comes first, for research is worth more to a town. */
const FROM: Record<number, number> = { [VOCATIONAL]: 20000, [UNIVERSITY]: 12000 }
/** A city this much larger asks for them even if some basic service lags behind, as one always does while it grows. Otherwise a city that starts slowly would never get a university. */
const OVERDUE = 1.25
/** months after which a city left to itself gives up saving for something large */
const IN_VAIN = 60
const share = (k: number) => KINDS[k]?.share ?? 1
/** a depot: its capacity is buses, not residents, and its staff and running costs depend on how many are out */
const DEPOT = { names: ['Bus depot', 'Bus depot', 'Bus depot'], plots: [4, 4, 4], /** square metres for the buses, a workshop and room to turn */ land: 3000, capacity: DEPOT_ROOM, cost: 9e6, staff: 0, running: 0, effect: -.08, radius: 200 }
/** Its capacity is cells, and it needs staff for those in them. Who lives next door does not like it. */
const JAIL = { names: ['Small prison', 'Prison', 'Large prison'], plots: [4, 8, 8], wide: [.8, 2, 3.5], capacity: 100, cost: 26e6, staff: 450, running: 900000, effect: -.14, radius: 400 }
/** Its capacity is cases a month, and it needs judges and clerks for those it hears. */
const LAW = { names: ['Small court', 'Court', 'Court of justice'], plots: [1, 2, 4], wide: [0, .3, .8], capacity: 80, cost: 24e6, staff: 480, running: 250000, effect: .03, radius: 200 }
/** Its capacity is desks for the staff of Finance, Planning and Social security, who are paid by their departments. */
const TOWN = { names: ['Small town hall', 'Town hall', 'City hall'], plots: [1, 2, 4], wide: [0, .3, .8], capacity: 300, cost: 18e6, staff: 0, running: 100000, effect: .04, radius: 250 }
/** what one without a desk of their own gets less done, in rented rooms all over the city */
const APART = .25
/** the largest town hall, in units of the usual one: beyond that, offices open in the districts, of up to so many times the largest class */
const HALL_MOST = 6, BRANCH = 3
/** metres from the other town halls at which a district office does the most good */
const OUT_THERE = 1500
const spec = (kind: number) => KINDS[kind] ?? (kind === PRISON ? JAIL : kind === COURT ? LAW : kind === HALL ? TOWN : DEPOT)
/** prisons, courts and town halls: not for a district, but for the whole city */
const central = (k: number) => k === PRISON || k === COURT || k === HALL
/** residents from which on a court of its own is considered */
const COURT_PEOPLE = 15000
/** years of growth a new prison, court or town hall has room for */
const AHEAD = 10
/** residents from which on a prison of its own is considered, and cells missing */
const PRISON_PEOPLE = 15000, PRISON_LACK = 12
/** residents from which on buses are considered */
const BUS_PEOPLE = 20000
/** the most a rider may cost the city a month, beyond the fare, for a line to be worth asking the mayor about */
const SUBSIDY = 250
/** hours a month lost in traffic per resident that cannot wait */
const JAM = .05
/** months of income a city left to itself borrows to clear one */
const JAM_LOAN = 2
/** most jams the transport minister works on at once, and residents for each beyond the first */
const WAYS = 9, WAY_PEOPLE = 10000
/** parks and landmarks wait until the city has money to spare */
const luxury = (kind: number) => kind === PARK || kind === LANDMARK

export interface Landmark { name: string; plots: number; /** hectares it would really take */ wide: number; cost: number; /** guest nights a month it draws while new and well kept */ draw: number; staff: number; running: number }
/** Each can be built once. Every one already standing makes the next one dearer. */
export const LANDMARKS: Landmark[] = [
  { name: 'City museum', plots: 3, wide: .8, cost: 18e6, draw: 4800, staff: 14, running: 25000 },
  { name: 'Botanical garden', plots: 8, wide: 5, cost: 24e6, draw: 6600, staff: 18, running: 30000 },
  { name: 'Concert hall', plots: 5, wide: .8, cost: 45e6, draw: 9600, staff: 35, running: 60000 },
  { name: 'Observation tower', plots: 2, wide: .5, cost: 55e6, draw: 13500, staff: 16, running: 45000 },
  { name: 'Aquarium', plots: 6, wide: .8, cost: 70e6, draw: 15600, staff: 40, running: 110000 },
  { name: 'Stadium', plots: 8, wide: 4, cost: 95e6, draw: 18000, staff: 45, running: 90000 },
  { name: 'Opera house', plots: 6, wide: 1, cost: 130e6, draw: 24000, staff: 80, running: 160000 },
  { name: 'Grand exhibition hall', plots: 8, wide: 5, cost: 160e6, draw: 30000, staff: 70, running: 180000 },
]
/** how much dearer a landmark gets with each one standing, a unit of capacity with every extension, a metre of street with every widening */
const PRESTIGE_RISE = 1.22, EXTEND_RISE = 1.3, STREET_RISE = 1.7
/** an ordinary street, per metre */
export const STREET_COST = 2500
/** a bridge and a tunnel for a main street, per metre; long bridges cost more per metre */
const BRIDGE_COST = 60000, TUNNEL_COST = 110000
/** levelling a building's ground, per m² of it and metre of rise per metre */
export const GROUNDWORK = 4000
/** what a view does for well-being, at best */
const OUTLOOK = .04
/** each simulated car stands for this many vehicles: vans, buses and lorries fill the streets too */
const VEHICLES = 3
/** plants with at least this part of their staff age no faster than usual: a few posts are always open */
const ENOUGH = .9
/** what paying out benefits costs, as a share of them */
const CLERKS = .045
/** what planning costs, as a share of all that is built in the city, private buildings included */
const PLANNERS = .015
/** months a proposal comes later if nobody worked in Finance; urgent ones a quarter of that */
const DITHER = 24
/** years a facility of each class serves before it is worn out, and a landmark */
const LIFE = [28, 38, 48], LANDMARK_LIFE = 40, /** share of it after which a renewal is proposed */ DUE = .72
/** how many months of what renewals cost in the long run a department may put by, and the part of a year's amount it may spend ahead */
const HOARD = 60, ADVANCE = .1
/** below this quality a home counts as not covered */
export const COVERED = .3
/** a large site suits a building that would really take between so many times less and more; what the room around it is worth, as a share of what it costs to build; and what the city gets for a large plot, against the land around it */
const FITS = [.55, 1.9], ROOMY = .6, SET_ASIDE = .25
/** The least a building makes do with, as a share of the land it would really take: in the centre, further out and on the outskirts, for it is built higher where land is dear. Plants cannot be stacked; a park is one even where it is small. And how many ordinary plots the city buys together for that at most. */
const TIGHT = [.25, .35, .5], SMALL_PARK = .15, TOGETHER = 16
/** has a site of its own */
const settles = (s: Site) => s.what === 'new' || s.what === 'replace' || s.what === 'depot'
/** what having all the plots it wants is worth to a facility, as a share of what it costs to build */
const SPACE = .25
/** power plants, waste and sewage lie behind the plots at the street where there is room */
const remote = (k: number) => k < ESSENTIAL && KINDS[k].effect < -.2
/** Mains and sewers from the nearest river, lake or sea, per metre with pumps, the first so many metres free; where water is too far, deep wells or salt water made fresh cost at most this part of what the plant does. */
const PIPE = 2500, AT_BANK = 100, DRY = .6
/** metres within which a power, waste or sewage plant spoils a waterworks, from a landfill to the water, by which lorries are on a main street, and that heat can be sent */
const SPOILS = 600, SEEPS = 200, HAUL = 500, WARMS = 1000
/** What speaks against a place for a plant, as a share of what it costs to build. Each counts in full at worst: sewage let in above an intake; dirty plants next to a waterworks; fumes over it, from the first figure to the second; lorries through side streets; no river to cool a power plant; sewage pumped uphill, by so many metres; a lake it goes into; what seeps out of a landfill into the water. And what the heat of a waste plant is worth where so many live around it. */
const ABOVE = 3, SPOILT = 2, TAINTED = 2, CLEAN = 60, THICK = 400, LORRIES = .4, UNCOOLED = .3, UPHILL = .5, RISE = 25, STILL = .5, SEEPAGE = 1, HEAT = .25, WARMED = 10000
/** Fumes reach further than what a plant does to its next neighbours: so many people within so many metres, those next door counting in full and those at the edge not at all, speak against a usual power, waste or sewage plant with this part of its cost. Without it the river and the main streets draw plants into the city. */
const CHOKED = 1, BREATHE = 1000, DENSE = 2500
/** junctions near water that are looked at besides others for waterworks and sewage plants, and how near */
const BANKS = 20, BANKSIDE = 300
/** rivers and lakes, by land: they never change, so they are not saved */
const WATERS = new WeakMap<object, Waters>()
/** metres within which people count as living around a place */
const AMONG = 400
/** a place with fewer people around it than this part of what most have around their home is lonely, and what that costs a facility at worst, as a share of what it costs to build: a school that children walk to, and one that serves the whole city */
const AMIDST = .6, LONELY = [1, 4]
/** employees a small street brings to a facility without a jam, besides everybody else on it */
const BEARS = 350
/** looks for a site with as many plots as wanted, and with half as many wherever there is none */
const largest = <T>(plots: number, find: (plots: number) => T | null | undefined) => {
  for (let n = plots; n > 0; n >>= 1) { const x = find(n); if (x) return x }
}
/** what a long park follows: 1 a creek, 2 a river, 3 a lake, 4 the sea */
export type Walk = 1 | 2 | 3 | 4
export interface Class { size: number; cost: number; staff: number; running: number; harm: number }
/** Cheap to build but dirty and dear to run; the usual one; and the large one that costs more per head but runs cleaner and cheaper. Relative to the kind's figures. */
export const CLASSES: Class[] = [
  { size: .4, cost: .3, staff: 1.12, running: 1.35, harm: 1.6 },
  { size: 1, cost: 1, staff: 1, running: 1, harm: 1 },
  { size: 2, cost: 2.4, staff: .93, running: .8, harm: .3 },
]
/** A building put in place of a smaller one of its kind makes do with this part of the least land a new one looks for, and is dearer the less it has. So many neighbouring plots the city adds at most, none further away than so many metres. */
const CRAMPED = .5, SQUEEZE = .25, ADDED = 3, BESIDE = 120
/** part of what is missing that a project has to make up for, unless none does */
const ENOUGH_ROOM = .6
/** months of income a city left to itself owes at most for new buildings of the services it cannot do without */
export const INVEST = 3
/** where so many stand already and still too many people crowd in, the city wants larger ones rather than more */
const MANY = 5
/** Parks: most the minister proposes at once, residents without one for each beyond the first, and the part of the residents who may go without. Fewer people than that are not worth a new one, and the next size has to serve so many times more of them. */
const PARKS = 6, PARK_LACK = 15000, PARK_FEW = .1, PARK_LEAST = 1000, PARK_MORE = 1.25
/** what the land for a park may cost per person who gets one, against the usual cost of a park without any */
const PARK_DEAR = 8, /** so many times more in a city that has as many months of income to spare, for land in its middle is dear */ PARK_RICH = 5
/** Square metres of a park of the usual size: how many people a park has room for depends on its land. The least and the most, against its class. One that counts for more than its land comes down to it by so much a month. And metres within which a larger one takes the place of pocket parks, and no new one is laid out. */
const LAWN = 4500, SCANT = .1, AMPLE = [1.5, 1.5, 3], SHRINK = .995, INSTEAD = 300, /** square metres below which it is no park */ SCRAPPY = 800
/** every so many years the minister looks for a bank where a walk would please people */
const STROLLS = 4
/** long parks by what they follow, and metres from which on a creek is a river */
const WALKS = ['Creekside walk', 'Riverside walk', 'Lakeside walk', 'Beach promenade'], STREAM = 12
/** People walk further to a larger park: so many times the usual distance, by class. And square metres from which on a park is one of the next class, however it came to them. */
const DRAW = [1, 1.6, 2.7], GROWS = [6000, 15000]
/** What a minute on the way to a school is worth for each of its users, in money, once and for all: more than the minute itself, for teachers, visitors and the traffic count as well. And metres a minute, where the way is measured in metres. */
const TRIP = 5000, PACE = 200
/** a building that is less than this full may close, if the others have room and hardly anybody misses it: so much less of the service, as a share */
const HALF_EMPTY = .5, MISSED = .003
/** the city puts parks off until it has so many months of income left after paying for one */
const PARK_SPARE = 1
/** Where even the largest building is much too small for what is missing, the ministers propose several at once, in the districts that need them most: a quarter of what there is, but no more than this. */
const PROGRAMME = 12, PROGRAMME_LACK = 1.5
/** below this share of its places filled by those who lack one, another building is not worth it */
const PROGRAMME_FILL = .2, /** nor is one that costs so many times what the first does for its size */ PROGRAMME_DEAR = 2
const plural = (s: string) => /(works|ponds|quarters)$/.test(s) ? s : s === 'well and pump' ? 'wells and pumps' : s.endsWith('campus') ? `${s}es` : s.endsWith('y') ? `${s.slice(0, -1)}ies` : `${s}s`
const BUILD_MONTHS = 18, WORKS_MONTHS = 10, UPKEEP = .02 / 12

/** a new school comes with a bus line only if it brings at least so many pupils nearer */
const BY_BUS = 100

/** where something is or could be, and of which class; a long park lies at several junctions */
export interface Place { node: number; level: number; along?: number[] }
export interface Facility { /** the other junctions a long park lies at, and what water it follows */ along?: number[]; walk?: Walk; kind: number; level: number; plots: number[]; node: number; size: number; firm: number; opens: number; load: number; quality: number
  /** staff there, against what it takes at its size and load: 1 is enough */ manned?: number
  /** month it was last as good as new, end of works under way, extensions so far, landmark number or -1 */
  renewed: number; works: number; steps: number; mark: number; /** no renewal proposal before this month */ ask: number; /** month in which a larger one takes over, else 0 */ closes: number }
export type Deed = 'new' | 'replace' | 'rebuild' | 'extend' | 'patch' | 'renew' | 'cleaner' | 'widen' | 'bridge' | 'tunnel' | 'depot' | 'line'
export interface Site { along?: number[]; walk?: Walk; what: Deed; name: string; mark: number; of?: Facility; /** the ones it stands in for, which are closed and sold once it opens */ gone?: Facility[]; /** several buildings in different places, approved together; the figures are for all of them */ parts?: Site[]; links?: number[]; /** metres of mains or sewers to the water, for a plant that needs some */ pipe?: number; /** part of the price that goes to the owners along a wider street */ strips?: number; /** a bus lane: hours a month its riders save, how many they are, and drivers who would change to the bus */ lane?: { hours: number; riders: number; drivers: number }; /** stops of a new bus line, and its buses, riders and those of them who drive today */ bus?: Plan; /** a bus line that is to stop at a new school: its stops now and then, buses it takes more, and pupils it brings nearer */ route?: { line: number; was: number[]; stops: number[]; buses: number; pupils: number; longer: boolean; plain: string }; level: number; plots: number[]; node: number; size: number; land: number; price: number; monthly: number; gain: number; /** m² of land a bridge or tunnel makes reachable */ opens?: number; /** neighbours disturbed, relative to those served */ harm: number; /** users to expect there, for a school */ want?: number; /** residents within its radius, and its effect on them */ near: number; effect: number }
export interface Proposal { id: number; kind: number; topic: 'build' | 'renew' | 'replace' | /** a cleaner plant that pays for itself, before the old one is worn */ 'better'; /** condition of the facility, for a renewal */ state: number; month: number; far: number; pop: number; cap: number; sites: Site[]; /** index of the one the executive recommends */ pick: number; /** it would not decide so by itself: costs more than it brings */ doubt?: boolean; /** `cap` counts places that are not open yet */ ahead?: boolean; /** what the city saves up for would come too late */ late?: string }

/** more staff than this changes nothing */
export const MOST = 1.3
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
/** open land in a square that is no more than scraps, in m² */
const SCRAP = 2500
/** squares of open land that far off still count */
const AWAY_FROM = 6
/** effect of trees nearby on well-being, at best, and the share of the land around that has to be under trees for it */
const WOODS = .15, WOODED = .5
/** what twice as many accidents as usual cost everybody in well-being */
const FEAR = .03
/** what twice as many thefts as usual cost those who live there, and up to how many times the usual it gets worse */
const DREAD = .05, DREAD_TOP = 5
/** effect of a landmark next door */
const PRIDE = .12
/** all good neighbours together never do more than this, as much as the worst fumes */
const BEST = .3
/** on the well-being of those next door */
const effectOf = (kind: number, level: number) => { const e = spec(kind).effect, c = CLASSES[level]; return e < 0 ? e * c.harm * (.5 + .5 * Math.min(1, c.size)) : e * (.5 + .5 * c.size) }

/** Public facilities, who they cover, and what the city's executive proposes to build next. */
export class Services {
  sim: Sim; list: Facility[] = []; proposals: Proposal[] = []
  /** quality per kind and junction at [kind * nodes + node], and effects of streets and facilities on the homes there */
  cover: Float32Array; /** what cover would be with all staff in place and nothing worn: distance and room only */ served: Float32Array; ext: Float32Array
  residents: Float64Array; /** per kind: who uses it at each junction. Everybody, except for schools */ users: Float64Array[]; without: Uint8Array; running = 0; keep = 0; /** the same per department */ runs = new Float64Array(DEPARTMENTS.length); keeps = new Float64Array(DEPARTMENTS.length); /** what renewals cost it a month in the long run, and those due within a year */ gives = new Float64Array(DEPARTMENTS.length); worn = new Float64Array(DEPARTMENTS.length); provision = 0; retry = new Float64Array(HALL + 1); nextId = 1; mean = new Float64Array(K).fill(1); uncovered = 0
  /** share of the wanted staff the budget pays for */
  /** per department: the part of the staff it asks for that the budget pays */ funded = new Float64Array(DEPARTMENTS.length).fill(1); nodePlots: number[][]; homes = 0; growth = .02
  log: { month: number; text: string }[] = []

  constructor(sim: Sim) {
    this.sim = sim
    const N = sim.map.nodes
    this.cover = new Float32Array(K * N).fill(1); this.served = new Float32Array(K * N); this.ext = new Float32Array(N); this.residents = new Float64Array(N); this.users = KINDS.map(e => e.share ? new Float64Array(N) : this.residents); this.without = new Uint8Array(N)
    this.nodePlots = sim.map.nodePlots
  }

  /** What residents take for granted, against the founding years: more teachers, beds and power per head as wages rise, and as they see the city hoard money. Slow to rise, slower to fall. */
  expect = 1
  raise() {
    const { sim } = this
    if (!sim.o.rising || sim.month < 36) return
    const idle = Math.max(0, sim.cityCash / Math.max(1, sim.cityIncome) - 2), poor = clamp((sim.bank.debt / Math.max(1, sim.cityIncome) - 6) / 6, 0, 1)
    // nobody expects more of a city deep in debt
    const aim = 1 + (clamp(Math.max(1, sim.level / 1.2) * (1 + .1 * idle), 1, 3) - 1) * (1 - poor)
    this.expect += (aim - this.expect) / (aim > this.expect ? 72 : 240 - 180 * poor)
  }
  /** residents a facility serves at the standard they expect */
  room(k: number, size: number) { return KINDS[k].capacity * size / this.expect }
  /** how much more than usual the city can pay for a park */
  get lavish() { return clamp(this.sim.free / Math.max(1, this.sim.cityIncome), 1, PARK_RICH) }
  /** the size of a park on so many square metres */
  lawn(area: number, level: number) { return clamp(area / LAWN, SCANT * CLASSES[level].size, AMPLE[level] * CLASSES[level].size) }
  /** the part of the users that some facilities serve when everybody goes to the nearest with room */
  serves(k: number, some: Facility[]) {
    const N = this.sim.map.nodes, left = this.users[k].slice(), places = some.map(f => this.room(k, f.size)), pairs: [number, number, number, number][] = []
    let all = 0, good = 0
    for (let n = 0; n < N; n++) if (left[n]) { all += left[n]; some.forEach((f, i) => { const d = this.away(k, f, n), q = this.fade(k, d); if (q > .05) pairs.push([d, i, n, q]) }) }
    for (const [, i, n, q] of pairs.sort((a, b) => a[0] - b[0])) { const x = Math.min(left[n], places[i]); if (x > 0) { left[n] -= x; places[i] -= x; good += x * q } }
    return all ? good / all : 1
  }
  /** from the facility to the homes it serves */
  distance(k: number, from: number, to: number) {
    const { map: m, traffic: t } = this.sim
    if (k === SECONDARY) return Math.min(Math.hypot(m.nx[from] - m.nx[to], m.ny[from] - m.ny[to]), (this.sim.buses.min(to, from) + this.sim.policy.fare * PUPIL / MINUTE) * 64)
    return KINDS[k].by === 'metres' ? Math.hypot(m.nx[from] - m.nx[to], m.ny[from] - m.ny[to]) : t.time[to * m.nodes + from] / 60
  }
  /** how far a place of some class feels from the homes at a junction: a large park is worth a longer way, and a long one is near wherever it begins */
  away(k: number, from: Place, to: number) {
    if (k !== PARK) return this.distance(k, from.node, to)
    let d = this.distance(k, from.node, to)
    for (const n of from.along ?? []) d = Math.min(d, this.distance(k, n, to))
    return d / DRAW[from.level]
  }
  fade(k: number, d: number) { const x = 2 - d / KINDS[k].reach; return x > 1 ? 1 : x < 0 ? 0 : x }

  /** the founders leave one set of facilities that fits the first residents */
  found() {
    const { sim } = this, { map: m } = sim
    this.social = sim.newFirm(3, new Rng(sim.o.seed, 0, 0, 84), -1, 0); sim.fTarget[this.social] = 1
    this.planners = sim.newFirm(3, new Rng(sim.o.seed, 0, 0, 85), -1, 0); sim.fTarget[this.planners] = 1
    for (let p = 0; p < m.plots; p++) if (sim.bCls[p] >= 0 && sim.bCls[p] < 4) this.residents[m.pnode[p]] += sim.bUnits[p] * 2.1
    KINDS.forEach((e, k) => { if (e.share) this.residents.forEach((x, n) => { this.users[k][n] = x * e.share! }) })
    this.cover.fill(0)
    for (let k = 0; k <= PARK; k++) {
      // a young town makes do with the cheapest kind that is large enough
      const people = sim.o.people * 1.1 * share(k), level = KINDS[k].capacity * CLASSES[0].size >= people ? 0 : 1
      const n = Math.max(1, Math.ceil(people / (KINDS[k].capacity * CLASSES[level].size)))
      for (let i = 0; i < n; i++) {
        const [s] = this.search(k, [level], 100 + i, true)
        if (s) this.build(k, s, true)
        this.tidy(); this.assign(k)
      }
      // a large one also needs them near enough to everybody
      for (let i = 0; i < 8 && k !== PARK && this.outOfReach(k) > Math.min(1500, sim.o.people * .04) * share(k); i++) {
        const [s] = this.search(k, [0], 200 + i, true)
        if (!s) break
        this.build(k, s, true); this.tidy(); this.assign(k)
      }
    }
    const staff = sim.o.people * .012 * 1.2, level = staff <= TOWN.capacity * CLASSES[0].size ? 0 : staff <= TOWN.capacity ? 1 : 2, hall = this.ownSite(HALL, level, clamp(Math.ceil(staff / TOWN.capacity / CLASSES[level].size), 1, HALL_MOST / 2))
    if (hall) this.build(HALL, hall, true)
    this.seat()
  }

  step() {
    const { sim } = this, { map: m, month } = sim
    this.raise()
    // cities from before there were town halls
    if (this.retry.length <= HALL) { const r = new Float64Array(HALL + 1); r.set(this.retry); this.retry = r }
    this.residents.fill(0)
    for (let h = 0; h < sim.hTop; h++) if (sim.hUnit[h] >= 0 && sim.hSize[h]) this.residents[sim.node(sim.hUnit[h])] += sim.hSize[h]
    this.count()
    let homes = 0
    for (let n = 0; n < m.nodes; n++) homes += this.residents[n]
    if (month % 12 === 0) { if (month >= 24) this.growth += (homes / Math.max(1, this.homes) - 1 - this.growth) * .3; this.homes = homes }
    // parks from before the land counted
    for (const f of this.list) if (f.kind === PARK && f.works <= month) {
      const area = f.plots.reduce((a, p) => a + m.area[p], 0)
      while (f.level < 2 && area >= GROWS[f.level]) f.level++
      const x = this.lawn(area, f.level); if (f.size > x * 1.01) f.size = Math.max(x, f.size * SHRINK); else if (x > f.size) f.size = x
    }
    for (const f of this.list) if (f.works === month && month) this.log.push({ month, text: `${this.nameOf(f)}: works finished` })
    // staff start training half a year before the doors open
    for (const f of this.list) if (f.opens === month + 6 && f.firm < 0) this.staffed(f)
    for (const f of this.list) if (f.opens === month && month) {
      for (const p of f.plots) sim.bBusy[p] = 0
      f.quality = .7; this.log.push({ month, text: `${this.nameOf(f)} opened` })
      if (f.kind === HALL) this.seat()
    }
    for (const f of this.list.filter(f => f.closes && f.closes <= month)) {
      // its staff move on to the one that takes over
      const next = this.list.find(g => g.kind === f.kind && (g.opens === f.closes || g.works === f.closes) && g.firm >= 0)
      if (next && f.firm >= 0) for (let i = 0; i < sim.pTop; i++) if (sim.pHh[i] >= 0 && sim.pFirm[i] === f.firm) sim.hire(i, next.firm, true)
      this.close(f)
    }
    for (let k = 0; k < K; k++) this.assign(k)
    for (let n = 0; n < m.nodes; n++) {
      let c = 0
      for (let k = 0; k < ESSENTIAL; k++) if (k !== SECONDARY && this.cover[k * m.nodes + n] < COVERED) c = 1
      this.without[n] = c ? Math.min(99, this.without[n] + 1) : 0
    }
    this.tend(); this.sim.air.step(); this.surroundings()
    this.span()
    if (month >= 24 && month % 3 === 0) {
      this.trim()
      const done = this.afresh()
      if (sim.o.ageing) this.renewals()
      this.improve()
      for (let k = 0; k < (sim.o.luxury ? K : ESSENTIAL); k++) if (k === PARK) this.plant(); else this.propose(k)
      if (sim.o.luxury) this.attract()
      // each kind has its turn every three years
      if (sim.o.merge && month >= 60) this.gather(month / 3 % (UNIVERSITY + 1))
      this.widen(); this.cross()
      this.lockUp(); this.judge(); this.house(); if (sim.o.buses && (month % 6 === 0 || this.again.has(BUS))) this.ride()
      done()
    }
    if (sim.o.buses) this.dispatch()
    this.decide()
  }

  /** who goes to school, and who might like to learn a trade or study */
  count() {
    const { sim } = this
    for (const k of [SCHOOL, SECONDARY, VOCATIONAL, UNIVERSITY]) this.users[k].fill(0)
    let small = 0, big = 0
    for (let i = 0; i < sim.pTop; i++) {
      const h = sim.pHh[i], a = sim.pAge[i]
      if (h < 0 || a <= 12 || a > 540 || sim.hUnit[h] < 0) continue
      if (a <= 84) small++; else if (a <= 168) big++
      if (a <= 72) continue
      const n = sim.node(sim.hUnit[h])
      if (a <= 144) this.users[SCHOOL][n]++; else if (a <= 228) this.users[SECONDARY][n]++
      else { this.users[VOCATIONAL][n] += .04; if (a < 300) this.users[UNIVERSITY][n] += .12 }
    }
    this.coming = { [SCHOOL]: small, [SECONDARY]: big }
  }
  /** the secondary school most pupils of a junction go to, or -1 */
  school = new Int32Array(0)
  /** pupils in five years: they are born already */
  coming: Record<number, number> = {}
  /** Users to plan for. It takes up to three years to decide and build, so it plans for those of then. */
  soon(k: number, now: number) { return Math.max(now, this.coming[k] ?? 0) * (1 + clamp(this.growth * 3, .08, .25)) }
  /** research needs a university in town */
  get university() { return this.list.some(f => f.kind === UNIVERSITY && f.opens <= this.sim.month) }

  staffed(f: Facility) {
    // those who work there belong to three departments
    if (f.kind === HALL) return
    f.firm = this.sim.newFirm(3, new Rng(this.sim.o.seed, this.nextId++, this.sim.month, 81), -1, 0); this.sim.fNode[f.firm] = f.node; if (this.sim.o.trades) this.sim.fTrade[f.firm] = [0, 0, 3, 2, 1, 1, 0, 1, 3, 0, 3, 3, 0, 0, 0, 0, 0, LAWYER][f.kind] ?? 0
    this.sim.fTarget[f.firm] = this.sim.month ? 4 : spec(f.kind).staff * spec(f.kind).capacity * f.size * .4 / 1000 + 2
  }

  /** Homes nearest to a facility fill it first, the others go to the next one with room. Whoever finds none crowds in where it hurts least. */
  assign(k: number) {
    const { sim } = this, { map: m } = sim, N = m.nodes, on = this.list.filter(f => f.kind === k && f.opens <= sim.month), kind = KINDS[k], F = on.length, o = k * N
    const caps = on.map(f => this.room(k, f.size)), load = on.map(() => 0), pairs: [number, number, number][] = [], { [k]: who } = this.users, left = who.slice()
    const fades = new Float32Array(F * N), part = new Float32Array(F * N)
    for (let n = 0; n < N; n++) if (sim.nodeOpen[n]) for (let i = 0; i < F; i++) {
      const d = this.away(k, on[i], n)
      fades[i * N + n] = this.fade(k, d)
      if (left[n] && fades[i * N + n] > .05) pairs.push([d, i, n])
    }
    pairs.sort((a, b) => a[0] - b[0])
    for (const [, i, n] of pairs) { const x = Math.min(left[n], caps[i] - load[i]); if (x > 0) { load[i] += x; left[n] -= x; part[i * N + n] += x } }
    for (let n = 0; n < N; n++) if (left[n] > 0 && F) {
      let best = -1, pick = 0
      for (let i = 0; i < F; i++) { const x = (fades[i * N + n] + .001) / Math.max(1, (load[i] + left[n]) / caps[i]); if (x > best) { best = x; pick = i } }
      load[pick] += left[n]; part[pick * N + n] += left[n]
    }
    on.forEach((f, i) => {
      f.load = load[i]
      const need = kind.staff * CLASSES[f.level].staff * Math.min(caps[i], Math.max(load[i], caps[i] * .15)) / 1000 * this.expect
      const staff = this.crew(f, need) ** .7
      f.quality += (staff * this.condition(f) * Math.min(1, caps[i] / Math.max(1, load[i])) - f.quality) * (sim.month < 6 ? 1 : .2)
    })
    let s = 0, w = 0
    for (let n = 0; n < N; n++) {
      if (!sim.nodeOpen[n]) continue
      const x = who[n]
      let q = 0, z = 0
      // where nobody lives yet: what the first resident would get
      for (let i = 0; i < F; i++) { const y = on[i].quality * fades[i * N + n]; if (x) { const share = part[i * N + n] / x; q += y * share; z += Math.min(1, caps[i] / Math.max(1, load[i])) * fades[i * N + n] * share } else q = Math.max(q, y) }
      this.cover[o + n] = q; this.served[o + n] = z; s += q * x; w += x
    }
    this.mean[k] = w ? s / w : 1
    if (k === SECONDARY) { if (this.school.length !== N) this.school = new Int32Array(N); this.school.fill(-1); for (let n = 0; n < N; n++) { let most = 0; for (let i = 0; i < F; i++) if (part[i * N + n] > most) { most = part[i * N + n]; this.school[n] = on[i].node } } }
  }

  /** m² per square of the map that could be plots but are none yet */
  openLand() {
    const { map: m } = this.sim, open = m.dry.slice()
    for (let p = 0; p < m.plots; p++) if (m.area[p] && m.into[p] < 0) { const q = p * 8, c = ((m.poly[q + 1] + m.poly[q + 5]) / 2 / WIDE | 0) * m.squares + ((m.poly[q] + m.poly[q + 4]) / 2 / WIDE | 0); open[c] = Math.max(0, open[c] - m.area[p]) }
    return open
  }

  /** m² of the city's land that could be plots but are none yet, near junctions streets can reach; `inside` may also count a part of it only. Scraps between plots are left out: nobody can use them. */
  vacant(inside: ArrayLike<number>) {
    const { sim } = this, { map: m } = sim, open = this.openLand(), S = m.squares
    let sum = 0
    for (let c = 0; c < open.length; c++) if (open[c] > SCRAP) {
      const x = (c % S + .5) * WIDE, y = ((c / S | 0) + .5) * WIDE, n = m.grid[Math.round(y / BLOCK) * (m.side + 1) + Math.round(x / BLOCK)]
      if (n >= 0 && inside[n] && sim.open[m.tileAt(x, y)]) sum += open[c] * inside[n]
    }
    return sum
  }

  /** nuisance from the city's own plants and sirens, good neighbours, trees and views */
  surroundings() {
    const { map: m, traffic: t, nodeOpen, nearStart, nearNode, air } = this.sim, { ext } = this
    const trees = new Float32Array(m.nodes), ground = new Float32Array(m.nodes)
    for (let p = 0; p < m.plots; p++) { trees[m.pnode[p]] += (this.sim.bPub[p] === PARK + 1 ? 1 : this.sim.woods[p]) * m.area[p]; ground[m.pnode[p]] += m.area[p] }
    const open = this.openLand()
    for (let n = 0; n < m.nodes; n++) {
      if (!nodeOpen[n]) { ext[n] = 0; continue }
      let cars = 0
      for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) cars += t.flow[m.inLink[j]]
      // with noise, each plot has that of its own street, see `loud` in `sim.ts`
      ext[n] = (this.sim.o.noise ? 0 : -.12 * Math.min(1.5, cars / 1500))
      ext[n] += OUTLOOK * m.view[n]
      let good = 0, wood = 0, land = 0
      for (let k = nearStart[n]; k < nearStart[n + 1]; k++) { const b = nearNode[k], w = air.near[k]; wood += trees[b] * w; land += ground[b] * w }
      // woods on land without plots count as well, inside a block or beyond the last houses, as far as they stand the fumes
      const cx = m.nx[n] / WIDE | 0, cy = m.ny[n] / WIDE | 0, live = air.alive(n)
      for (let j = Math.max(0, cy - AWAY_FROM); j <= Math.min(m.squares - 1, cy + AWAY_FROM); j++) for (let i = Math.max(0, cx - AWAY_FROM); i <= Math.min(m.squares - 1, cx + AWAY_FROM); i++) {
        const c = j * m.squares + i
        if (!open[c]) continue
        const w = Math.exp(-Math.hypot((i + .5) * WIDE - m.nx[n], (j + .5) * WIDE - m.ny[n]) / DRIFT) * open[c]
        land += w; wood += w * m.wild[c] * live
      }
      if (wood) good += WOODS * Math.min(1, wood / land / WOODED)
      for (const f of this.list) {
        if (f.opens > this.sim.month) continue
        const d = Math.hypot(m.nx[f.node] - m.nx[n], m.ny[f.node] - m.ny[n]), radius = f.mark < 0 ? spec(f.kind).radius : 600
        if (d >= radius) continue
        const x = (f.mark < 0 ? effectOf(f.kind, f.level) * (spec(f.kind).effect < 0 ? 1 + .2 * f.steps : this.condition(f)) : PRIDE * this.condition(f) * f.quality) * (1 - d / radius)
        if (x > 0) good += x; else ext[n] += x
      }
      ext[n] += BEST * (1 - Math.exp(-good / BEST))
    }
    // energy and material cost what they cost in this city, and old buildings need ever more repairs
    let run = 0, keep = 0, provision = 0, fame = 0, draw = 0
    const runs = this.runs.fill(0), keeps = this.keeps.fill(0), gives = this.gives.fill(0), worn = this.worn.fill(0), begun = this.sim.month - this.sim.month % 12
    this.added.fill(0)
    for (const f of this.list) if (f.opens <= this.sim.month) {
      const v = this.value(f), age = this.sim.o.ageing ? this.age(f) / this.life(f) : 0, good = this.condition(f), d = inCharge(f.kind), ran = run, kept = keep
      keep += v * UPKEEP * (1 + 1.5 * Math.min(1.5, age) ** 2); if (this.sim.o.ageing) { const x = v * .65 / this.life(f) / 12; provision += x; gives[d] += x / DUE; if (!f.closes && f.works <= this.sim.month && this.age(f) + 1 >= this.life(f) * DUE) worn[d] += v * .65 }
      if (f.mark >= 0) { run += LANDMARKS[f.mark].running * f.size * this.sim.level; draw += LANDMARKS[f.mark].draw * f.size * good * f.quality; fame += good * f.size * f.quality }
      else if (f.kind === BUS) run += this.busesAt(f) * BUS_RUNNING * this.sim.level
      else if (f.kind === PRISON) run += JAIL.running * CLASSES[f.level].running * f.load / 1000 * this.sim.level
      else if (f.kind === COURT) run += LAW.running * CLASSES[f.level].running * f.load / 1000 * this.sim.level
      else if (f.kind === HALL) run += TOWN.running * CLASSES[f.level].running * f.load / 1000 * this.sim.level
      else run += KINDS[f.kind].running * CLASSES[f.level].running * Math.min(f.load, this.room(f.kind, f.size)) / 1000 * this.expect * this.sim.level
      runs[d] += run - ran; keeps[d] += keep - kept
      if (f.opens >= begun && f.opens) this.added[d] += run - ran + keep - kept + v * .65 / this.life(f) / 12 / DUE
    }
    // whoever is accused gets a lawyer, wherever the court is
    const lawyers = duty * this.sim.crime.solved * this.sim.level; run += lawyers; runs[SECURITY] += lawyers
    const kept = keep
    for (const [c, x] of m.crossings.entries()) if (t.built[x.links[0]] && this.sim.open[m.ltile[x.links[0]]]) keep += this.spanPrice(c) * UPKEEP
    keeps[TRANSPORT] += keep - kept
    this.running = run; this.keep = keep; this.provision = provision; this.draw = draw; this.fame = .07 * Math.sqrt(fame)
  }
  /** all that surroundings do to the well-being of someone with average tastes on a plot: noise, fumes, neighbours, trees, and a park to go to */
  around(p: number) { const { sim } = this, n = sim.map.pnode[p]; return this.ext[n] - NOISE * sim.loud[p] - FUMES * sim.air.stuffy[n] + KINDS[PARK].weight * this.cover[PARK * sim.map.nodes + n] }
  /** guest nights the landmarks draw, and what they add to everybody's well-being: pride, and somewhere to go */
  draw = 0; fame = 0

  // ---------- age ----------
  life(f: Facility) { return f.mark < 0 ? LIFE[f.level] : LANDMARK_LIFE }
  /** in years since it was as good as new */
  age(f: Facility) { return Math.max(0, this.sim.month - f.renewed) / 12 }
  /** as good as new for the first 70% of its life, then ever worse; works get in the way too */
  /** repairs left undone: buildings age up to twice as fast, until they are past repair */
  neglect(share: number) { for (const f of this.list) if (f.opens <= this.sim.month && this.age(f) < this.life(f) * 1.5) f.renewed -= share }
  condition(f: Facility) { return !this.sim.o.ageing ? 1 : clamp(1 - (this.age(f) / this.life(f) - .7) * 1.1, .35, 1) * (f.works > this.sim.month ? .8 : 1) }
  /** what it would cost to build today, without land */
  value(f: Facility) { return (f.mark < 0 ? spec(f.kind).cost * CLASSES[f.level].cost * f.size / CLASSES[f.level].size : LANDMARKS[f.mark].cost * f.size) * this.sim.publicPrice }
  nameOf(f: Facility) { return f.walk ? WALKS[f.walk - 1] : f.kind === HALL && this.branch(f) ? 'District office' : f.mark < 0 ? spec(f.kind).names[f.level] : LANDMARKS[f.mark].name }

  /** staff at hand, against what is needed, up to the most that makes a difference */
  crew(f: Facility, need: number) { const { sim } = this; return f.manned = f.firm < 0 || sim.month < 6 ? 1 : Math.min(MOST, Math.max(0, sim.fL[f.firm]) / Math.max(.5, need)) }
  /** Landmarks please as much as their staff allows. Plants, parks and landmarks with too few hands to look after them age faster: with half the staff by almost half. */
  tend() {
    const { sim } = this
    const work = this.desks()
    // the first two years offices are still being staffed
    if (sim.month >= 24) for (const [d, firms] of [[FINANCE, sim.offices], [PLANNING, [this.planners]], [SOCIAL, [this.social]]] as const) {
      const part = work * firms.reduce((s, f) => s + sim.fL[f], 0) / Math.max(.5, this.asked[d])
      this.skill[d] += (Math.min(1, part / ENOUGH) - this.skill[d]) * .2
      if (this.skill[d] > .99 && part >= ENOUGH) this.skill[d] = 1
    }
    for (const f of this.list) if (f.opens <= sim.month && f.firm >= 0) {
      if (f.mark >= 0) f.quality += (this.crew(f, LANDMARKS[f.mark].staff * f.size) ** .7 - f.quality) * .2
      const d = inCharge(f.kind)
      if ((d === UTILITIES || d === CULTURE) && sim.o.ageing && this.age(f) < this.life(f) * 1.5) f.renewed -= Math.max(0, ENOUGH - (f.manned ?? 1))
    }
  }
  /** the office that pays out support and pensions */ social = -1
  /** the office that permits buildings, lays out streets and buys land */ planners = -1
  /** how well the offices of Finance, Planning and Social security do their work: 1 with enough staff */ skill = DEPARTMENTS.map(() => 1)
  /** proposals Finance is still working on: since when, and when they were last wanted */
  private drafts = new Map<string, { since: number; last: number }>()
  /** A minister wants something. With too few people in Finance it takes longer until it is worked out, and the best site or size may be missed. */
  offer(p: Proposal) {
    const { sim } = this, { month } = sim, lack = 1 - this.skill[FINANCE], of = p.sites[0].of, key = `${p.kind} ${p.topic} ${p.kind === PARK && p.topic === 'build' ? this.proposals.filter(x => x.kind === PARK && x.topic === 'build').length : of ? of.plots[0] : p.sites[0].lane ? 'lane' : ''}`, dire = this.dire(p)
    let d = this.drafts.get(key)
    if (!d || month - d.last > 30) this.drafts.set(key, d = { since: month, last: month })
    d.last = month
    if (!(p.topic === 'build' && this.again.has(p.kind)) && month - d.since < Math.round(DITHER * lack * (dire ? .25 : 1))) return
    this.drafts.delete(key)
    if (!dire && p.sites.length > 1 && (p.topic !== 'renew' || p.sites[p.pick].what === 'cleaner' || p.sites[p.pick].what === 'rebuild') && unit(sim.o.seed, p.kind, month, 86) < lack) {
      const [best] = p.sites.splice(p.pick, 1), far = (s: Site) => Math.abs(s.price - best.price)
      p.pick = p.sites.reduce((b, s, i) => far(s) < far(p.sites[b]) ? i : b, 0)
    }
    this.proposals.push(p); this.mark()
  }
  /** kinds whose proposal is being worked out anew */
  private again = new Set<number>()
  /** Before a budget day the ministers bring up to date what was left for this budget: the city has grown since, and prices have moved. What is no longer needed goes. To be called before new proposals are made; what it returns, afterwards. */
  afresh() {
    const { sim } = this
    if (sim.policy.wait || sim.month % 12 !== 9) return () => {}
    const old = this.proposals.filter(p => p.topic === 'build')
    this.proposals = this.proposals.filter(p => p.topic !== 'build').flatMap(p => {
      const s = p.sites[p.pick], sites = p.sites.map(x => this.today(p.kind, x)), f = s.of
      if (sites.some(x => !x) || p.topic === 'better' && f && this.age(f) >= this.life(f) * DUE) return []
      return [{ ...p, sites: sites as Site[], state: f ? this.condition(f) : p.state, pop: Math.round(f ? f.load : s.gone?.reduce((a, g) => a + g.load, 0) ?? p.pop) }]
    })
    this.again = new Set(old.map(p => p.kind)); this.mark()
    return () => this.again.clear()
  }
  /** staff every facility needs; when the budget falls short, some departments give way more than others */
  staff(pop: number, plan: number, offices: number[]) {
    const { sim } = this, { policy: P } = sim, want = new Map<number, number>()
    for (const f of offices) want.set(f, pop * .008 * P.services / offices.length)
    if (this.social >= 0) want.set(this.social, sim.meanWageNow > 1 ? Math.max(1, CLERKS * sim.benefits / sim.meanWageNow) : 1)
    if (this.planners >= 0) want.set(this.planners, sim.meanWageNow > 1 ? Math.max(1, PLANNERS * sim.building / sim.meanWageNow) : 1)
    for (const f of this.list) if (f.firm >= 0) {
      if (f.mark >= 0) { want.set(f.firm, LANDMARKS[f.mark].staff * f.size); continue }
      if (f.kind === BUS) { want.set(f.firm, CREW * Math.max(2, this.busesAt(f)) + 2); continue }
      if (f.kind === PRISON) { want.set(f.firm, this.guards(f)); continue }
      if (f.kind === COURT) { want.set(f.firm, this.judges(f)); continue }
      const e = KINDS[f.kind], cap = this.room(f.kind, f.size)
      want.set(f.firm, e.staff * CLASSES[f.level].staff * Math.min(cap, Math.max(f.load, cap * (f.opens > sim.month - 6 ? .6 : .15))) / 1000 * this.expect * P[e.id])
    }
    const asked = new Float64Array(DEPARTMENTS.length), of = new Map([...want.keys()].map(f => [f, this.payer(f)]))
    for (const [f, x] of want) asked[of.get(f)!] += x
    this.asked = asked
    const { amounts } = P, pay = amounts && this.pay(), begun = sim.month - sim.month % 12
    this.crews.fill(0)
    if (pay) for (const f of this.list) if (f.firm >= 0 && f.opens - 6 >= begun) this.crews[inCharge(f.kind)] += want.get(f.firm)! * pay[inCharge(f.kind)]
    // Transport's amount is for the streets, see `streetMoney`: drivers come first
    this.funded = amounts ? allot(asked, plan, Array.from(asked, (x, d) => amounts[d] == null || !x || d === TRANSPORT ? -1 : clamp(this.forService(d) / (x * pay![d]), LEAST[d], MOST))) : divide(asked, plan)
    for (const [f, x] of want) { const share = this.funded[of.get(f)!]; sim.fTarget[f] += Math.max(-.05 * sim.fTarget[f] - .1, Math.min(Math.max(.1 * sim.fTarget[f] + 1, .15 * x), x * share - sim.fTarget[f])) }
  }

  /** staff each department asks for */ asked = new Float64Array(DEPARTMENTS.length)
  /** what a department pays an employee a month, on average */
  pay() {
    const { sim } = this, d = new Map(this.list.map(f => [f.firm, inCharge(f.kind)])), w = new Float64Array(DEPARTMENTS.length), n = new Float64Array(DEPARTMENTS.length)
    for (let f = 0; f < sim.fTop; f++) if (sim.fSector[f] === 3 && sim.fL[f] > 0) { const k = d.get(f) ?? (f === this.social ? SOCIAL : f === this.planners ? PLANNING : FINANCE); w[k] += sim.fWage[f] * sim.fL[f]; n[k] += sim.fL[f] }
    return w.map((x, k) => n[k] ? x / n[k] : sim.meanWageNow)
  }
  /** What each department with a fixed amount has not spent of it yet, or, below zero, spent ahead. It lies in the city's purse, but nobody else may use it for projects. */ pots = new Float64Array(DEPARTMENTS.length)
  /** What facilities cost a month that opened since the last budget day, and their staff. The budget could not know of that, so it comes on top of a fixed amount until the next one. */ added = new Float64Array(DEPARTMENTS.length); crews = new Float64Array(DEPARTMENTS.length)
  /** a department's fixed amount a month, if it has one */
  amount(d: number) { const a = this.sim.policy.amounts?.[d]; return a == null ? undefined : a + this.added[d] + this.crews[d] }
  /** What a department's amount leaves a month for staff, and for streets, once energy, repairs and renewals are set aside. What it spent ahead comes back within about a year. */
  forService(d: number) { return this.amount(d)! - this.runs[d] - this.keeps[d] - this.gives[d] + Math.min(0, this.pots[d]) / 12 }
  /** ends the month for the departments with a fixed amount; what they cannot use within some years goes back to the city */
  settle() {
    const { sim } = this, { now } = sim.accounts, spent = (d: number, i: number) => now[d * ITEMS.length + i]
    this.pots.forEach((x, d) => { const a = this.amount(d); this.pots[d] = a === undefined ? 0 : Math.min(Math.max(x + a + spent(d, STAFF) + spent(d, RUNNING) + spent(d, REPAIRS), -ADVANCE * 12 * a), Math.max(this.worn[d], this.gives[d] * HOARD)) })
    // when the city could not pay its bills, they lost some of it too
    const { held } = sim, there = Math.max(0, sim.cityCash)
    if (held > there) this.pots.forEach((x, d) => { if (x > 0) this.pots[d] = x * there / held })
  }
  /** Ministers with a fixed amount renew what is worn by themselves. For what already works badly they spend ahead, at the expense of their service; what is still too expensive waits for the budget day. */
  upkeep() {
    const { sim } = this
    if (!sim.policy.amounts) return
    for (const p of this.proposals.filter(x => x.topic === 'renew').sort((a, b) => a.state - b.state)) {
      const d = inCharge(p.kind), a = this.amount(d)
      if (a === undefined) continue
      const pot = this.pots[d], have = pot + (p.state < .8 ? Math.min(ADVANCE * 12 * a, Math.max(0, sim.free - .3 * sim.cityIncome)) : 0)
      for (const i of p.state < .8 ? [p.pick, 1, 0] : [p.pick]) {
        const price = this.today(p.kind, p.sites[i])?.price ?? Infinity
        if (price > have) continue
        this.pots[d] = pot - price
        if (this.answer(p.id, i)) break
        this.pots[d] = pot
      }
    }
  }
  /** what is left of Transport's amount for the streets */
  streetMoney() { return Math.max(0, this.forService(TRANSPORT) - this.asked[TRANSPORT] * this.funded[TRANSPORT] * this.pay()[TRANSPORT]) }
  /** what each department needs a month for all it asks for */
  needs() { const pay = this.pay(); return DEPARTMENTS.map((_, d) => ({ staff: this.asked[d] * pay[d], running: this.runs[d], repairs: this.keeps[d], renewals: this.gives[d], /** what is due for renewal within a year */ worn: this.worn[d], /** what it has not spent of its amount, or, below zero, spent ahead */ pot: this.pots[d], streets: d === TRANSPORT ? this.sim.streetNeed : 0 })) }

  /** how a household feels about its services; every kind it lacks altogether hurts extra */
  feel(h: number, n: number) {
    const { sim } = this, N = sim.map.nodes
    let kids = 0, teens = 0, old = 0, s = this.ext[n] + this.fame - FEAR * (this.sim.danger - 1) - DREAD * (Math.min(DREAD_TOP, this.sim.crime.rate[n]) - 1)
    for (let i = sim.hHead[h]; i >= 0; i = sim.pNext[i]) { const a = sim.pAge[i]; if (a > 40 && a <= 144) kids = 1; else if (a > 144 && a < 228) teens = 1; else if (a > 780) old = 1 }
    s += KINDS[PARK].weight * 2 * sim.likes(h, 1) * this.cover[PARK * N + n]
    for (let k = 0; k < ESSENTIAL; k++) {
      const q = this.cover[k * N + n], w = KINDS[k].weight + (k === SCHOOL ? kids * .15 : k === SECONDARY ? teens * .15 : k === HOSPITAL ? old * .1 : 0)
      s += w * (q - 1) - (q < COVERED ? k === SCHOOL && !kids || k === SECONDARY && !teens ? .075 : .15 : 0)
    }
    return s
  }
  /** a junction counts as lacking once an essential service has been out of reach for a whole year */
  lacking(n: number) { return this.without[n] >= 12 }

  // ---------- the executive ----------
  /** how well a junction is served today, short staff and wear aside. A nearby facility that is full does not help. */
  now(k: number, n: number) { return this.sim.o.fair ? this.served[k * this.sim.map.nodes + n] : this.reachOf(k, n) }
  /** residents who live too far from any facility of a kind with room for them */
  outOfReach(k: number) {
    let x = 0
    for (let n = 0; n < this.sim.map.nodes; n++) if (this.now(k, n) < .75) x += this.users[k][n]
    return x
  }
  /** pays its bills and has nothing urgent on its hands */
  get solvent() { const { sim } = this; return sim.cityCash >= 0 && !sim.bank.late && this.pressing.until <= sim.month }
  /** every service people cannot do without has room for them and works tolerably: only then does the city turn to what is merely useful */
  get sound() {
    const { sim } = this
    if (!this.solvent) return false
    for (let k = 0; k < ESSENTIAL; k++) {
      let cap = 0
      for (const f of this.list) if (f.kind === k && f.opens <= sim.month) cap += this.room(k, f.size)
      if (this.mean[k] < .55 || cap < this.users[k].reduce((a, x) => a + x, 0) * .95) return false
    }
    return true
  }
  /** where facilities will stand that are approved but not open yet */
  planned(k: number): Place[] { return this.list.filter(f => f.kind === k && f.opens > this.sim.month) }
  /** months until the savings pay for a project, those before it on the list included */
  until(g: { id: number }) { let sum = -this.sim.fund; for (const x of this.goals) { sum += x.site.price; if (x.id === g.id) break } return Math.max(0, sum) / Math.max(1, this.sim.policy.save * this.sim.cityIncome) }
  /** how well a junction will be served once those have opened */
  then(k: number, n: number, places: Place[]) { let q = this.now(k, n); for (const p of places) if (q < 1) q = Math.max(q, this.fade(k, this.away(k, p, n))); return q }
  /** the city saves up to renew, extend or replace this one */
  spoken(f: Facility) { return this.goals.some(g => g.site.of === f || g.site.gone?.includes(f) || g.site.parts?.some(x => x.of === f)) }
  propose(k: number) {
    const { sim } = this, { month } = sim, e = KINDS[k], few = share(k), who = this.users[k]
    if (useful(k) && (sim.policy.wait > 0 && !this.sound && !(this.solvent && this.homes > FROM[k] * OVERDUE) || this.homes < FROM[k] || this.saves(k) || this.list.some(f => f.kind === k && f.opens > month))) return
    if (month < this.retry[k] || this.proposals.some(p => p.kind === k && p.topic === 'build') || this.list.filter(f => f.kind === k && (f.opens > month || f.works > month)).length > Math.max(1 + (this.list.filter(f => f.kind === k).length >> 3), this.atOnce(k))) return
    let pop = 0, cap = 0, short = 0, without = 0, far = 0, lost = 0, late: string | undefined
    for (let n = 0; n < sim.map.nodes; n++) pop += who[n]
    for (const f of this.list) if (f.kind === k && !f.closes) cap += this.room(k, f.size)
    // what is on its way counts as if it were open
    const places = this.planned(k), stand = this.list.filter(f => f.kind === k && !f.closes)
    for (let n = 0; n < sim.map.nodes; n++) if (who[n]) { const q = this.then(k, n, places); if (q < .75) short += who[n]; if (q < COVERED) without += who[n]; if (q < .75) { const d = this.reachBy(k, stand, n); if (d < .75) far += who[n]; if (d < COVERED) lost += who[n] } }
    // what the city saves up for is the answer already, unless people cannot wait that long
    const goal = this.goals.find(g => g.kind === k)
    if (goal) { if (k >= ESSENTIAL || this.until(goal) < 24 || pop <= cap * 1.15 && short <= pop * .25) return; late = goal.site.name }
    if (short < Math.min(1500 * few, pop * (useful(k) ? .3 : .05)) && (!sim.o.fair || without < Math.max(300 * few, pop * (useful(k) ? .3 : .01))) && this.soon(k, pop) < cap) return
    // one for the whole city, if possible
    const all = this.search(k, [0, 1, 2], month, false, [], useful(k) ? pop * 1.3 - cap : 0, places)
    // where there is room for everybody and only some live too far away, a new one has to reach enough of them; otherwise it would stand empty, and be asked for again and again
    const roomy = this.soon(k, pop) < cap, sites = all.filter(x => !roomy || x.gain >= Math.max(200 * few, Math.min(this.room(k, CLASSES[0].size) * .1, short * .25)))
    // a facility that is full can be extended where it stands; every extension is harder to fit in than the last
    const full = this.list.filter(f => f.kind === k && f.opens <= month && f.works <= month && f.steps < 4 && !f.closes && !this.spoken(f) && this.permitted(f.node, k, f.level) && f.load > this.room(k, f.size) * .85).sort((a, b) => a.steps - b.steps || b.load / b.size - a.load / a.size)[0]
    if (full && !roomy) sites.push(this.site(full, 'extend'))
    // or make way for a larger one, where the city has the land already
    const old = roomy ? undefined : this.list.filter(f => f.kind === k && f.opens <= month && f.works <= month && !f.closes && !this.spoken(f) && f.load > this.room(k, f.size) * .85).sort((a, b) => a.level - b.level || this.age(b) / this.life(b) - this.age(a) / this.life(a)).slice(0, 4)
    for (const f of old ?? []) { const x = this.inPlace(f); if (x) { sites.push(x); break } }
    const larger = goal || places.length ? undefined : this.larger(k)
    if (larger) sites.push(larger)
    if (!sites.length) { this.retry[k] = month + 12; return }
    // what it costs a year per person served over the next fifteen years, interest and upkeep included
    const later = Math.max(short, pop * (1 + clamp(this.growth, .025, .06)) ** 15 - cap)
    const price = (x: Site) => {
      if (x.what === 'rebuild' && !x.gone) {
        // it spares the costs and the next renewal of the old one, and more or less trouble for the neighbours
        const f = x.of!, run = (l: number, n: number) => 12 * n / 1000 * this.expect * (e.staff * CLASSES[l].staff * sim.meanWageNow + e.running * CLASSES[l].running * sim.level), more = Math.min(this.room(k, x.size) - f.load, later)
        return more < 1 ? Infinity : ((x.price - this.value(f) * .65 * Math.min(1, this.age(f) / this.life(f)) + this.trouble(k, x) - this.trouble(k, f)) * (sim.world.interest + .045) + run(x.level, f.load + more) - run(f.level, f.load) - this.value(f) * .045) / more
      }
      if (x.gone) {
        // it takes over the users of the old ones, and spares their costs and repairs
        const run = (l: number, n: number) => 12 * n / 1000 * this.expect * (e.staff * CLASSES[l].staff * sim.meanWageNow + e.running * CLASSES[l].running * sim.level), old = x.of ? [x.of, ...x.gone] : x.gone, load = old.reduce((s, f) => s + f.load, 0), more = Math.min(this.room(k, x.size) - load, later)
        const land = x.gone.reduce((s, f) => s + f.plots.reduce((v, p) => v + this.price(p), 0), 0)
        return more < 1 ? Infinity : ((x.price - land) * (sim.world.interest + .045) + run(x.level, load + more) - old.reduce((s, f) => s + run(f.level, f.load) + this.value(f) * .045, 0)) / more * (1 + x.harm)
      }
      // a school is as large as those who live near it need, now and in some years
      const c = CLASSES[x.level], users = Math.min(this.room(k, x.size), x.want ?? later)
      return (x.price * (sim.world.interest + .045) + 12 * users / 1000 * this.expect * (e.staff * c.staff * sim.meanWageNow + e.running * c.running * sim.level)) / Math.max(1, users) * (1 + x.harm)
    }
    let pick = 0
    if (!teaches(k) && sim.o.fair && (stand.length < MANY ? without >= Math.max(300, pop * .01) || short >= Math.min(1500, pop * .05) : lost >= Math.max(300, pop * .01) || far >= Math.min(1500, pop * .05))) {
      // people live too far away: an extension does not bring it any nearer, so what counts is what it costs per person reached
      const reach = (x: Site) => x.what === 'new' ? x.price / Math.max(1, x.gain) * (1 + x.harm) : Infinity
      sites.forEach((x, i) => { if (reach(x) < reach(sites[pick])) pick = i })
    } else {
      // small ones one after the other never catch up with a city that grows: what leaves many without is no answer where something larger is
      const more = (x: Site) => this.room(k, x.size) - (x.gone ?? []).reduce((s, f) => s + f.load, x.what === 'rebuild' ? x.of!.load : 0), lack = Math.min(this.soon(k, pop) - cap, Math.max(...sites.map(more))) * ENOUGH_ROOM
      const cost = sites.map(x => price(x) + (teaches(k) || more(x) >= lack ? 0 : 1e12))
      cost.forEach((x, i) => { if (x < cost[pick]) pick = i })
    }
    // where people live too far away, an extension does not bring it any nearer
    if (teaches(k) && sites[pick].what === 'extend' && short >= Math.min(1500 * few, pop * .05)) { let best = -1; sites.forEach((x, i) => { if (x.what === 'new' && (best < 0 || price(x) < price(sites[best]))) best = i }); if (best >= 0) pick = best }
    // where one can never catch up, several at once; the small steps stay for a city that cannot pay for them
    const many = goal ? [] : this.programme(k, sites, pick, this.soon(k, pop) - cap)
    if (many.length) {
      const least = sites.reduce((a, b) => b.price < a.price ? b : a)
      sites.splice(0, sites.length, ...new Set([least, ...many])); pick = sites.length - 1
    }
    const served = k === SECONDARY && this.byBus(sites[pick])
    if (served) sites.splice(++pick, 0, served)
    this.offer({ id: this.nextId++, kind: k, topic: 'build', state: 1, month, far: Math.round(short), pop, cap, sites, pick, ahead: places.length > 0, late })
  }
  /** The same new school with a bus line that stops there, made longer or led past it, if that is worth its price over fifteen years: to pupils, and to everybody else along the new stretch. */
  byBus(s: Site): Site | undefined {
    const { sim } = this, { buses, month } = sim, cost = this.busCost()
    if (!sim.o.buses || s.what !== 'new' || s.parts || !buses.running.length) return
    const ways = buses.reroute(s.node), fleet = this.depots().reduce((x, f) => x + DEPOT_ROOM * f.size, 0) - buses.running.reduce((x, l) => x + l.wanted, 0)
    if (!ways.length) return
    const people = buses.survey(new Rng(sim.o.seed, s.node, month, 96), month, s.node), places = Math.min(this.room(SECONDARY, s.size), s.want ?? Infinity), was = new Map<number, number>()
    const brings = (stops: number[], every: number) => { const x = buses.judge(stops, people, [every], cost, 0, places); return { gain: x ? x.net + x.buses * cost : 0, pupils: x?.pupils ?? 0 } }
    let best: Site | undefined, top = 0
    for (const { line, stops, more, through } of ways) {
      const extra = Math.max(1, Math.ceil(2 * more / line.every))
      if (extra > fleet) continue
      if (!was.has(line.id)) was.set(line.id, brings(line.stops, line.every).gain)
      const { gain, pupils } = brings(stops, line.every), route = { line: line.id, was: line.stops, stops, buses: extra, pupils: Math.round(pupils), longer: !through, plain: s.name }
      // about half of those on the bus ride past the new stop, and lose the minutes of the way round
      const x = 180 * (gain - was.get(line.id)! - extra * cost - (through ? line.riders * .5 * more * MINUTE * sim.level : 0)) - this.routePrice(route)
      if (pupils >= BY_BUS && x > top) { top = x; best = { ...s, route, name: `${s.name}, and a bus line to it`, price: s.price + this.routePrice(route), monthly: s.monthly + extra * cost } }
    }
    return best
  }
  routePrice(r: NonNullable<Site['route']>) { return (r.buses * BUS_COST + Math.max(0, r.stops.length - r.was.length) * STOP_COST) * this.sim.publicPrice }
  /** how many of a kind the city can build at the same time */
  atOnce(k: number) { return Math.min(PROGRAMME, this.list.filter(f => f.kind === k).length >> 2) }
  /** Several buildings of the same class, each where most people are still without after those before it: one, half of them, and all. Empty where one or two are enough. */
  programme(k: number, sites: Site[], pick: number, lack: number): Site[] {
    const { sim } = this, { map: m, month } = sim, N = m.nodes, who = this.users[k], most = this.atOnce(k), room = (s: Site) => this.room(k, s.size), fresh = sites.filter(s => s.what === 'new')
    if (most < 2 || lack < PROGRAMME_LACK * Math.max(...sites.map(s => s.what === 'new' || s.what === 'extend' ? room(s) : 0))) return []
    // what costs least for its size, if so many of it are enough, or else the largest that is not much dearer
    const each = (s: Site) => s.price / s.size, some = sites[pick].what === 'extend' ? [...fresh, sites[pick]] : fresh, cheap = Math.min(...some.map(each)), able = some.filter(s => most * room(s) >= lack && each(s) < cheap * PROGRAMME_DEAR)
    const first = able.length ? able.reduce((a, s) => each(s) < each(a) ? s : a) : some.filter(s => each(s) < cheap * PROGRAMME_DEAR).sort((a, b) => b.size - a.size)[0]
    if (!first) return []
    // users without a place, and what is on its way for them
    const left = Float64Array.from(who, (x, n) => x * (1 - Math.min(1, this.now(k, n))))
    const fill = (node: number, places: number) => {
      const near = Array.from(left.keys()).filter(n => left[n] > 0).map(n => ({ n, d: this.distance(k, node, n) })).filter(x => this.fade(k, x.d) > .05).sort((a, b) => a.d - b.d)
      for (const { n, d } of near) { const x = Math.min(places, left[n] * this.fade(k, d)); left[n] -= x; if ((places -= x) <= 0) break }
    }
    for (const f of this.list) if (f.kind === k && f.opens > month) fill(f.node, this.room(k, f.size))
    const parts: Site[] = [first], level = (first.what === 'new' || !fresh.length ? first : fresh.reduce((a, s) => each(s) < each(a) ? s : a)).level, nodes: Place[] = [...this.planned(k), first]
    const full = this.list.filter(f => f.kind === k && f.opens <= month && f.works <= month && f.steps < 4 && !f.closes && f !== first.of && !this.spoken(f) && !this.proposals.some(p => p.sites[0].of === f) && this.permitted(f.node, k, f.level) && f.load > this.room(k, f.size) * .85).sort((a, b) => a.steps - b.steps || b.load / b.size - a.load / a.size)
    const claim = (s: Site) => { for (const p of s.plots) { this.meant.add(p); for (const q of m.under.get(p) ?? []) this.meant.add(q) } }
    claim(first); fill(first.node, room(first))
    for (let sum = room(first); parts.length < most && lack - sum > room(first) * .5;) {
      const miss = Float64Array.from(who, (x, n) => x ? left[n] / x : 0), s = this.search(k, [level], month + parts.length, false, [], 0, nodes, miss).find(s => s.gain > room(s) * PROGRAMME_FILL), wider = full[0] && (first.what === 'extend' || !s) ? this.site(full[0], 'extend') : undefined
      const next = !s || wider && wider.price / wider.size < s.price / s.size ? wider : s
      if (!next || next.price / next.size > first.price / first.size * PROGRAMME_DEAR) break
      if (next === wider) full.shift()
      parts.push(next); nodes.push(next); claim(next); fill(next.node, room(next)); sum += room(next)
    }
    if (parts.length < 2) return []
    return [first, ...[...parts.length > 3 ? [parts.length >> 1] : [], parts.length].map(n => this.together(k, parts.slice(0, n)))]
  }
  /** several sites as one choice */
  together(k: number, parts: Site[]): Site {
    const sum = (of: (s: Site) => number) => parts.reduce((a, s) => a + of(s), 0), made = parts.filter(s => s.what === 'new'), more = parts.length - made.length, name = made.length ? spec(k).names[made[0].level].toLowerCase() : ''
    const text = made.length ? `${made.length} ${made.length > 1 ? plural(name) : name}${more ? ` and ${more} extension${more > 1 ? 's' : ''}` : ''}` : `Extend ${more} ${plural(spec(k).names[parts[0].level].toLowerCase())}`
    return { what: 'new', name: text, mark: -1, parts, links: [...new Set(parts.flatMap(s => s.links ?? []))], level: (made[0] ?? parts[0]).level, plots: parts.flatMap(s => s.plots), node: parts[0].node, size: sum(s => s.size), land: sum(s => s.land), price: sum(s => s.price), monthly: sum(s => s.monthly), gain: sum(s => s.gain), harm: Math.max(...parts.map(s => s.harm)), near: sum(s => s.near), effect: parts[0].effect, want: teaches(k) ? sum(s => s.want ?? 0) : undefined }
  }
  /** Parks for the districts that lack one: several at once where many people do, each as large as those around it need, or more land for one that is overrun. */
  plant() {
    const { sim } = this, { month } = sim, e = KINDS[PARK], N = sim.map.nodes, who = this.residents, open = this.proposals.filter(p => p.kind === PARK && p.topic === 'build')
    if (month < Math.max(60, this.retry[PARK]) || this.saves(PARK) || !this.solvent) return
    let pop = 0, cap = 0
    for (let n = 0; n < N; n++) pop += who[n]
    for (const f of this.list) if (f.kind === PARK) cap += this.room(PARK, f.size)
    // what is on its way or proposed counts as if it were open
    const places: Place[] = [...this.planned(PARK), ...this.list.filter(f => f.kind === PARK && f.works > month && f.steps), ...open.map(p => p.sites[p.pick])]
    const without = () => { let x = 0; for (let n = 0; n < N; n++) if (who[n] && this.then(PARK, n, places) < .75) x += who[n]; return x }
    // looking along all banks takes a while: once is enough
    let found: Lot[][] | undefined; const banks = () => found ??= sim.map.banks(k => sim.open[k], e => sim.traffic.built[e] > 0)
    // people like to be by the water, whether or not they have a park elsewhere
    if (!open.length && month % (12 * STROLLS) < 12) {
      const walks = [...this.list.filter(f => f.walk), ...places.filter(p => 'walk' in p && p.walk)], s = this.stroll(banks(), walks, n => 1 - walks.reduce((q, w) => Math.max(q, this.fade(PARK, this.away(PARK, w, n))), 0))
      if (s && s.gain >= PARK_LEAST * 2 && s.price < s.gain * e.cost / e.capacity * sim.publicPrice * this.expect * PARK_DEAR && this.affords(s.price)) { this.offer({ id: this.nextId++, kind: PARK, topic: 'build', state: 1, month, far: 0, pop: s.near, cap, sites: [s], pick: 0 }); return }
    }
    for (let round = open.length; round < PARKS; round++) {
      const short = without()
      if (short < pop * PARK_FEW || round && short < round * PARK_LACK) return
      const least = Math.min(PARK_LEAST, short * .5), dear = e.cost / e.capacity * sim.publicPrice * this.expect * PARK_DEAR * this.lavish
      const sites = [0, 1, 2].flatMap(l => this.search(PARK, [l], month + round, false, [], 0, places)).filter(x => x.gain >= least && (x.level > 0 || !this.list.some(f => f.kind === PARK && !f.closes && this.distance(PARK, f.node, x.node) < INSTEAD) && !places.some(p => this.distance(PARK, p.node, x.node) < INSTEAD)))
      // a larger one takes the place of the pocket parks around it, for up to half of the people it has room for
      for (const x of sites) if (x.level) {
        const all = this.room(PARK, x.size)
        let room = all * .5
        const gone: Facility[] = []
        for (const { f, d } of this.list.filter(f => f.kind === PARK && !f.level && f.opens <= month && f.works <= month && !f.closes && !this.spoken(f) && !this.proposals.some(p => p.sites.some(s => s.of === f || s.gone?.includes(f)))).map(f => ({ f, d: this.distance(PARK, f.node, x.node) })).filter(x => x.d < INSTEAD).sort((a, b) => a.d - b.d)) if (f.load <= room) { gone.push(f); room -= f.load }
        if (gone.length) { x.gone = gone; x.gain = Math.round(Math.min(x.gain, all * .5 + room)) }
      }
      // the smallest one that has room for most of those around it
      let pick = 0
      for (let i = 1; i < sites.length; i++) if (sites[i].gain > sites[pick].gain * PARK_MORE && sites[i].price < sites[i].gain * dear) pick = i
      const more = this.wider(places, least)
      if (more) { sites.push(more); if (sites.length === 1 || more.gain * PARK_MORE > sites[pick].gain && more.price / more.gain < sites[pick].price / sites[pick].gain) pick = sites.length - 1 }
      // a walk along the water, if it serves as many for less
      const walk = this.stroll(banks(), places, n => 1 - Math.min(1, this.then(PARK, n, places)))
      if (walk && walk.gain > least) { sites.push(walk); if (sites.length === 1 || walk.gain * PARK_MORE > sites[pick].gain && walk.price / walk.gain < sites[pick].price / sites[pick].gain) pick = sites.length - 1 }
      if (!sites.length) { if (!round) this.retry[PARK] = month + 12; return }
      if (!this.affords(sites[pick].price)) return
      const before = this.proposals.length
      this.offer({ id: this.nextId++, kind: PARK, topic: 'build', state: 1, month, far: Math.round(short), pop, cap, sites, pick, ahead: places.length > 0 })
      if (this.proposals.length === before) return
      places.push(sites[pick])
    }
  }
  /** A walk along a river, a creek, a lake or the sea, on banks nobody can build on: the one that helps most people. `lack`: what those at a junction miss, 0 to 1. */
  stroll(banks: Lot[][], places: Place[], lack: (n: number) => number): Site | undefined {
    const { sim } = this, { map: m } = sim, e = KINDS[PARK], c = CLASSES[1], who = this.residents, town = this.town()
    let best: { lots: Lot[]; on: Place; gain: number; size: number } | undefined, top = 0
    for (const lots of banks) {
      // the junctions it passes, the one in its middle first
      const at = [...new Set([lots.length >> 1, ...lots.keys()].map(i => town.reduce((a, n) => Math.hypot(m.nx[n] - lots[i].x, m.ny[n] - lots[i].y) < Math.hypot(m.nx[a] - lots[i].x, m.ny[a] - lots[i].y) ? n : a)))], on = { node: at[0], level: 1, along: at.slice(1) }
      if (!this.permitted(on.node, PARK, 1) || places.some(p => p.node === on.node)) continue
      const size = this.lawn(lots.reduce((a, l) => a + l.area, 0), 1)
      let gain = 0; for (let n = 0; n < m.nodes; n++) if (who[n]) gain += who[n] * Math.max(0, this.fade(PARK, this.away(PARK, on, n)) - 1 + lack(n))
      gain = Math.min(gain, this.room(PARK, size)); if (gain > top) { top = gain; best = { lots, on, gain, size } }
    }
    if (!best) return
    banks.splice(banks.indexOf(best.lots), 1)
    const { lots, on, size } = best, plots = lots.map(l => { const p = sim.outline(l); m.pnode[p] === on.node || this.move(p, on.node); this.trial.add(p); return p })
    const land = plots.reduce((a, p) => a + sim.worth(p) * 1.1, 0), cost = e.cost * c.cost * size / c.size * sim.publicPrice, walk = this.water(lots[lots.length >> 1])
    const s: Site = { what: 'new', name: WALKS[walk - 1], mark: -1, ...on, walk, plots, size, land, price: cost + land + this.dig(plots), links: [], gain: Math.round(best.gain), harm: 0, near: 0, effect: effectOf(PARK, 1), monthly: cost * UPKEEP + (e.staff * c.staff * sim.meanWageNow + e.running * c.running * sim.level) * this.expect * this.room(PARK, size) / 1000 }
    for (let n = 0; n < m.nodes; n++) if (Math.hypot(m.nx[n] - m.nx[s.node], m.ny[n] - m.ny[s.node]) < e.radius) s.near += who[n]
    return s
  }
  /** what water lies beside a place at its bank */
  water({ x, y }: { x: number; y: number }): Walk {
    const { ground } = this.sim.map
    if (ground.tidal(x, y)) return 4
    for (const r of [20, 35]) for (let k = 0; k < 16; k++) if (ground.lake(x + r * Math.cos(k * Math.PI / 8), y + r * Math.sin(k * Math.PI / 8))) return 3
    let near = 1e9, wide = 0
    for (const p of ground.rivers) for (let k = 0; k + 2 < p.length; k += 3) { const d = Math.hypot(p[k] - x, p[k + 1] - y); if (d < near) { near = d; wide = p[k + 2] } }
    return wide < STREAM ? 1 : 2
  }
  /** a park costs little next to what the city earns: it only has to be able to pay for it */
  affords(price: number) { const { sim } = this; return sim.cityNet - this.provision > price * (UPKEEP * 1.8 + .65 / 480) && Math.max(sim.free - PARK_SPARE * sim.cityIncome, this.goal ? 0 : sim.fund) > price }
  /** the park with the most people around it who find no room there, on more of the land next to it */
  wider(places: Place[], least: number): Site | undefined {
    const { sim } = this, { map: m } = sim, { month } = sim
    const full: { f: Facility; x: number }[] = []
    for (const f of this.list) if (f.kind === PARK && !f.walk && f.opens <= month && f.works <= month && f.steps < 4 && !places.some(p => p.node === f.node) && !this.spoken(f) && f.load > this.room(PARK, f.size) * .85) {
      let x = 0
      for (let n = 0; n < m.nodes; n++) if (this.residents[n]) x += this.residents[n] * Math.max(0, Math.min(1, this.fade(PARK, this.away(PARK, f, n))) - this.then(PARK, n, places))
      if (x > least) full.push({ f, x })
    }
    for (const { f, x } of full.sort((a, b) => b.x - a.x).slice(0, 8)) { const s = this.annex(f); if (s) return { ...s, gain: Math.round(Math.min(x, this.room(PARK, s.size))) } }
  }
  /** luxuries wait until the city has money left every month, renewals set aside, and enough in reserve */
  spare(price: number, spared = 3 * this.sim.cityIncome + this.sim.saving) {
    const { sim } = this
    return sim.month >= 60 && sim.cityNet - this.provision > price * (UPKEEP * 1.8 + .65 / 480) && sim.cityCash > price + spared
  }
  /** the projects the city saves up for, one after the other. By itself it never has more than one. */
  goals: { id: number; kind: number; site: Site; /** month in which the city began to save for it */ since: number }[] = []; nextGoal = 1
  /** the one whose turn it is */
  get goal(): { kind: number; site: Site } | undefined { return this.goals[0] }
  saves(kind: number) { return this.goals.some(g => g.kind === kind) }
  /** what the cheapest remedy for an essential service costs that cannot wait, and until when that counts */
  pressing = { kind: -1, price: 0, until: 0 }
  /** a service people cannot do without is failing */
  dire(p: Proposal) { return this.jammed(p) || p.kind < ESSENTIAL && (p.topic === 'renew' ? p.state < .6 : p.topic === 'build' && (p.pop > p.cap * 1.15 || p.far > p.pop * .25)) }
  /** What the savings may add to the purse: for services that cannot wait, and, unless they are meant for something else, for renewals and large projects of the essential services. Small ones have to do without, or they would eat it up. */
  fundFor(p: Proposal, s: Site) {
    const { sim } = this
    // while one service fails, everything saved is for that one, or the others would take it bit by bit
    if (this.jammed(p)) return sim.fund
    if (sim.policy.wait && this.pressing.until > sim.month) return p.kind === this.pressing.kind && this.dire(p) ? sim.fund : 0
    // a bridge to new land is an investment like buying that land
    if (p.kind === CROSSING && s.opens) return this.goal ? 0 : sim.fund
    // what is in use already is kept up before anything new, parks included
    if (p.topic === 'renew' && p.kind >= ESSENTIAL && (useful(p.kind) || p.kind === PARK)) return (!this.goal || sim.policy.wait) && this.solvent ? sim.fund : 0
    if (useful(p.kind)) return !this.goal && (!sim.policy.wait || this.sound) ? sim.fund : 0
    // small ones too, once the savings are more than the city needs for land and for a bad month
    if (sim.policy.wait && !this.goal && p.kind < ESSENTIAL && !this.dire(p) && p.topic === 'build' && s.what !== 'replace' && s.price <= 2 * sim.cityIncome) return Math.max(0, sim.fund - sim.cityIncome - sim.saving)
    if (p.kind === PARK) return !this.goal && this.solvent ? sim.fund : 0
    // the executive drops what is merely useful for what the city needs
    return this.dire(p) || (!this.goal || sim.policy.wait > 0 && useful(this.goal.kind)) && p.kind < ESSENTIAL && (p.topic !== 'build' || s.what === 'replace' || s.gone || s.price > 2 * sim.cityIncome) ? sim.fund : 0
  }
  /** starts to save up for a site */
  saveFor(kind: number, site: Site) { this.goals.push({ id: this.nextGoal++, kind, site, since: this.sim.month }); this.log.push({ month: this.sim.month, text: `Saving up: ${site.name}` }) }
  /** the mayor changes the order, or gives one up; the savings stay in the fund */
  rank(id: number, move: Move) {
    const { goals } = this, k = goals.findIndex(g => g.id === id), to = k + (move === 'up' ? -1 : 1)
    if (k < 0) return false
    if (move === 'remove') { goals.splice(k, 1); this.mark(); return true }
    if (to < 0 || to >= goals.length) return false
    ;[goals[k], goals[to]] = [goals[to], goals[k]]
    return true
  }
  /** the project as it would be today: prices move, and the site may be gone */
  renewed({ kind, site: s }: { kind: number; site: Site }): Site | undefined {
    const { sim } = this
    if (s.what === 'rebuild' || s.what === 'extend' && kind === PARK) return this.today(kind, s)
    if (s.of) return this.list.includes(s.of) && !s.of.closes && s.of.works <= sim.month && (s.what !== 'cleaner' || s.of.level < 2) ? this.site(s.of, s.what) : undefined
    // it stays where the city has bought land, or where nobody has built meanwhile
    if (settles(s) && (s.mark < 0 || !this.list.some(f => f.mark === s.mark))) { const now = this.today(kind, s); if (now && (s.plots.some(p => this.bought.has(p)) || now.price < s.price * 1.15)) return now }
    if (s.what === 'replace') return this.larger(kind)
    if (s.what === 'bridge' || s.what === 'tunnel') return sim.traffic.built[s.links![0]] || this.spans.some(x => x.crossing === sim.map.crossing[s.links![0]]) ? undefined : { ...s, price: this.spanPrice(sim.map.crossing[s.links![0]]) }
    if (s.mark >= 0) return this.list.some(f => f.mark === s.mark) ? undefined : this.landmarkSite(s.mark) ?? undefined
    if (s.what === 'line') return this.lineSite(s.bus!)
    if (s.what === 'depot') return this.depotSite(s.bus!)
    if (central(kind)) return this.ownSite(kind, s.level, s.size / CLASSES[s.level].size)
    return this.search(kind, [s.level], sim.month, false)[0]
  }
  forget(g: { id: number; site: Site }) { this.rank(g.id, 'remove'); this.log.push({ month: this.sim.month, text: `No longer needed: ${g.site.name}. The savings stay in the fund` }) }
  /** Left to itself, a city that has saved in vain for years settles for the smallest one; a mayor decides for themselves. */
  modest(g: { kind: number; site: Site; since: number }): Site | undefined {
    const { sim } = this, { kind, site: s } = g
    if (!sim.policy.wait || !useful(kind) || kind === BUS || kind === HALL && this.list.some(f => f.kind === HALL) || s.what !== 'new' || !s.level || sim.month - g.since < IN_VAIN) return
    const small = central(kind) ? this.ownSite(kind, 0) : this.search(kind, [0], sim.month, false)[0]
    return small && small.price < s.price ? small : undefined
  }
  /** builds what the city saved up for once the money is there */
  reach() {
    const { sim } = this, [g, ...rest] = this.goals
    if (!g) return
    if (sim.month % 6 === 0) for (const w of rest) { const now = this.renewed(w); if (now) w.site = now; else this.forget(w) }
    const have = () => sim.fund + Math.max(0, sim.free - .3 * sim.cityIncome)
    if (sim.month % 6 && have() < g.site.price) return
    const now = this.modest(g) ?? this.renewed(g)
    if (!now) { this.forget(g); return }
    g.site = now
    if (have() < now.price) return
    this.goals.shift()
    this.build(g.kind, now, false, sim.fund)
    this.log.push({ month: sim.month, text: `${now.name}: building starts, paid from savings` })
  }
  /** works on a facility that stands already */
  site(f: Facility, what: Deed): Site {
    const { sim } = this, c = CLASSES[f.level], size = what !== 'extend' ? f.size : f.mark < 0 ? c.size * .5 : .5, v = this.value(f)
    const level = what === 'cleaner' ? f.level + 1 : f.level, e = f.mark < 0 ? spec(f.kind) : null, d = CLASSES[level]
    const price = what === 'patch' ? v * .22 : what === 'renew' ? v * .65 : what === 'cleaner' ? v * .65 * (CLASSES[level].cost / CLASSES[level].size) / (c.cost / c.size) * 1.25
      : e ? e.cost * c.cost * .5 * sim.publicPrice * EXTEND_RISE ** (f.steps + 1) : this.landmarkPrice(f.mark) * .5
    const name = what === 'extend' ? `Extend the ${this.nameOf(f).toLowerCase()}` : what === 'patch' ? 'Patch it up' : what === 'renew' ? 'Renew it' : `Turn it into a ${e!.names[level].toLowerCase()}`
    return { what, name, mark: f.mark, of: f, level, plots: f.plots, node: f.node, size, land: 0, price, gain: 0, harm: 0, near: 0, effect: e ? effectOf(f.kind, level) : PRIDE,
      monthly: e ? v * UPKEEP * size / f.size + (e.staff * d.staff * sim.meanWageNow + e.running * d.running * sim.level) * e.capacity * size / 1000 : v * UPKEEP * size / f.size + (LANDMARKS[f.mark].running * sim.level + LANDMARKS[f.mark].staff * sim.meanWageNow) * size }
  }
  /** A larger building of the next class in place of an old one, on the land the city has there, with neighbouring plots where that is too little. */
  inPlace(f: Facility, gone?: Facility[]): Site | undefined {
    const { sim } = this, { map: m } = sim, k = f.kind, level = f.level + 1, e = k === HALL ? TOWN : KINDS[k], c = CLASSES[level]
    if (f.mark >= 0 || k >= ESSENTIAL && k !== HALL || !c || !this.permitted(f.node, k, level)) return
    // noticeably larger than the old one with all its extensions
    const size = c.size * Math.max(1, Math.ceil(f.size * 1.2 / c.size * 2) / 2), least = this.least(e.wide[level], f.node, k) * Math.sqrt(size / c.size), plots = [...f.plots], more: number[] = []
    let area = plots.reduce((s, p) => s + m.area[p], 0)
    const free = (q: number) => sim.ready[q] && !sim.bBusy[q] && !sim.bPub[q] && !this.meant.has(q) && !m.site[q] && !plots.includes(q), off = (q: number) => Math.hypot(m.poly[q * 8] + m.poly[q * 8 + 4] - m.poly[f.plots[0] * 8] - m.poly[f.plots[0] * 8 + 4], m.poly[q * 8 + 1] + m.poly[q * 8 + 5] - m.poly[f.plots[0] * 8 + 1] - m.poly[f.plots[0] * 8 + 5]) / 2
    // a cleaner plant needs less land than the old one had
    while (e.wide[level] > e.wide[f.level] && area < least * CRAMPED) {
      let best = -1, low = Infinity
      for (const x of plots) for (const a of sim.parts.get(x) ?? [x]) for (const b of m.beside[a]) { const q = sim.into[b] < 0 ? b : sim.into[b]; if (!free(q) || off(q) > BESIDE) continue; const v = (sim.worth(q) + sim.count(q) * 40000) / m.area[q]; if (v < low) { low = v; best = q } }
      if (best < 0 || more.length >= ADDED) return
      plots.push(best); more.push(best); area += m.area[best]
    }
    const land = more.reduce((s, q) => s + sim.worth(q) * 1.1, 0), way = this.approach(k, level, size, f.node), cost = e.cost * c.cost * size / c.size * sim.publicPrice
    const s: Site = { what: 'rebuild', name: `${e.names[level]} in place of the ${this.nameOf(f).toLowerCase()}${gone?.length ? ` and ${gone.length} more` : ''}`, mark: -1, of: f, gone, links: way.links, level, plots, node: f.node, size, land, price: cost * (1 + SQUEEZE * clamp(1 - area / Math.max(1, least), 0, 1)) + land + this.dig(more) + way.price, gain: 0, harm: 0, near: 0, effect: effectOf(k, level),
      monthly: cost * UPKEEP + (e.staff * c.staff * sim.meanWageNow + e.running * c.running * sim.level) * e.capacity * size / 1000 }
    for (let n = 0; n < m.nodes; n++) if (Math.hypot(m.nx[n] - m.nx[f.node], m.ny[n] - m.ny[f.node]) < e.radius) s.near += this.residents[n]
    return s
  }
  /** neighbouring plots for a park, for half as many people again as its class is laid out for */
  annex(f: Facility, plots?: number[]): Site | undefined {
    const { sim } = this, { map: m } = sim, e = KINDS[PARK], c = CLASSES[f.level], count = Math.ceil(e.plots[f.level] / 2), least = Math.max(1000, this.least(e.wide[f.level], f.node, PARK) * .5), more = plots ?? []
    const free = (q: number) => sim.ready[q] && !sim.bBusy[q] && !sim.bPub[q] && (plots || !this.meant.has(q)) && !m.site[q] && !f.plots.includes(q)
    let area = 0
    if (plots && plots.some(q => !free(q))) return
    while (!plots && (more.length < count || area < least)) {
      if (more.length >= TOGETHER) return
      let best = -1, low = Infinity
      for (const x of [...f.plots, ...more]) for (const a of sim.parts.get(x) ?? [x]) for (const b of m.beside[a]) { const q = sim.into[b] < 0 ? b : sim.into[b]; if (!free(q) || more.includes(q)) continue; const v = (sim.worth(q) + sim.count(q) * 40000) / m.area[q]; if (v < low) { low = v; best = q } }
      if (best < 0) return
      more.push(best); area += m.area[best]
    }
    const land = more.reduce((s, q) => s + sim.worth(q) * 1.1, 0), size = clamp(more.reduce((s, q) => s + m.area[q], 0) / LAWN, SCANT * c.size, c.size), cost = e.cost * c.cost * size / c.size * sim.publicPrice
    const s: Site = { what: 'extend', name: `More land for the ${this.nameOf(f).toLowerCase()}`, mark: -1, of: f, level: f.level, plots: [...f.plots, ...more], node: f.node, size, land, price: cost + land + this.dig(more), gain: 0, harm: 0, near: 0, effect: effectOf(PARK, f.level), monthly: cost * UPKEEP + (e.staff * c.staff * sim.meanWageNow + e.running * c.running * sim.level) * e.capacity * size / 1000 }
    for (let n = 0; n < m.nodes; n++) if (Math.hypot(m.nx[n] - m.nx[f.node], m.ny[n] - m.ny[f.node]) < e.radius) s.near += this.residents[n]
    return s
  }
  /** What a facility does to those who live around it, in money: above zero, it bothers them. */
  trouble(k: number, f: { node: number; level: number }) {
    const { map: m } = this.sim, e = KINDS[k]
    let x = 0
    for (let n = 0; n < m.nodes; n++) { const d = Math.hypot(m.nx[n] - m.nx[f.node], m.ny[n] - m.ny[f.node]); if (d < e.radius) x += this.residents[n] * share(k) * (1 - d / e.radius) }
    return -x * effectOf(k, f.level) / e.weight * e.cost / e.capacity * 3
  }
  /** what the next class saves in fifteen years at today's load: staff, energy, and trouble for the neighbours */
  saves15(f: Facility) {
    const { sim } = this, e = KINDS[f.kind], run = (l: number) => (e.staff * CLASSES[l].staff * sim.meanWageNow + e.running * CLASSES[l].running * sim.level) * this.expect / 1000
    return (run(f.level) - run(f.level + 1)) * Math.min(f.load, this.room(f.kind, f.size)) * 180 + this.trouble(f.kind, f) - this.trouble(f.kind, { node: f.node, level: f.level + 1 })
  }
  /** Plants that cost more to run, and the renewal soon due, than a cleaner one would cost. */
  improve() {
    const { sim } = this, { month } = sim
    if (!sim.o.ageing || month < 48) return
    for (const f of this.list) {
      if (f.mark >= 0 || f.kind >= ESSENTIAL || spec(f.kind).effect > -.2 || f.level > 1 || f.opens > month || f.works > month || f.ask > month || f.closes || this.spoken(f) || this.age(f) >= this.life(f) * DUE || this.proposals.some(p => p.sites.some(s => s.of === f))) continue
      const s = this.site(f, 'cleaner'), larger = f.load > this.room(f.kind, f.size) * .7 ? this.inPlace(f) : undefined
      if (s.price > this.saves15(f) + this.value(f) * .65 * this.age(f) / this.life(f)) continue
      this.offer({ id: this.nextId++, kind: f.kind, topic: 'better', state: this.condition(f), month, far: 0, pop: Math.round(f.load), cap: Math.round(this.room(f.kind, f.size)), sites: larger ? [s, larger] : [s], pick: 0 })
    }
  }
  /** worn facilities: patch up, renew, or rebuild as the cleaner class */
  renewals() {
    const { month } = this.sim
    for (const f of this.list) {
      if (f.opens > month || f.works > month || f.ask > month || f.closes || this.age(f) < this.life(f) * DUE || this.scrap(f) || this.spoken(f) && this.condition(f) > .6 || this.proposals.some(p => p.sites[0].of === f)) continue
      const deeds: Deed[] = f.mark < 0 && f.kind < PARK && f.level < 2 ? ['patch', 'renew', 'cleaner'] : ['patch', 'renew'], sites = deeds.map(d => this.site(f, d)), next = f.kind < ESSENTIAL && f.load > this.room(f.kind, f.size) * .7 ? this.inPlace(f) : undefined
      // when it has to be renewed anyway, a larger one costs less than an extension later
      if (next) sites.push(next)
      const grow = next && (next.price - sites[1].price) / (next.size - f.size) < spec(f.kind).cost * EXTEND_RISE * this.sim.publicPrice
      // the next class, if it pays for itself
      const clean = f.mark < 0 && deeds.length > 2 && f.kind < ESSENTIAL && sites[2].price - sites[1].price < this.saves15(f)
      this.offer({ id: this.nextId++, kind: f.kind, topic: 'renew', state: this.condition(f), month, far: 0, pop: Math.round(f.load), cap: Math.round(central(f.kind) ? this.jailRoom(f.size, f.kind) : f.kind < K ? this.room(f.kind, f.size) : 0), sites, pick: grow ? sites.length - 1 : clean ? 2 : 1 })
    }
  }
  /** a landmark for prestige and visitors, once the basics are paid for */
  attract() {
    const { sim } = this, { month } = sim
    if (this.saves(LANDMARK) || month < this.retry[LANDMARK] || this.homes < 15000 || this.proposals.some(p => p.kind === LANDMARK && p.topic === 'build') || this.list.some(f => f.kind === LANDMARK && f.opens > month)) return
    const left = LANDMARKS.map((_, i) => i).filter(i => !this.list.some(f => f.mark === i)).slice(0, 3), sites: Site[] = []
    // once all of them stand, they can still grow, each time at a higher price
    if (!left.length) {
      const grown = this.list.filter(f => f.mark >= 0 && f.works <= month && !this.proposals.some(p => p.sites[0].of === f)).map(f => this.site(f, 'extend')).sort((a, b) => a.price - b.price).slice(0, 3)
      if (!grown.length || !this.spare(grown[0].price)) return
      sites.push(...grown)
    } else if (!this.spare(this.landmarkPrice(left[0]))) return
    for (const i of left) { const x = this.landmarkSite(i); if (x) sites.push(x) }
    if (!sites.length) { this.retry[LANDMARK] = month + 24; return }
    let pick = 0
    sites.forEach((x, i) => { if (this.spare(x.price)) pick = i })
    this.offer({ id: this.nextId++, kind: LANDMARK, topic: 'build', state: 1, month, far: 0, pop: this.homes, cap: 0, sites, pick })
  }
  landmarkPrice(i: number) { return LANDMARKS[i].cost * this.sim.publicPrice * PRESTIGE_RISE ** this.list.reduce((s, f) => s + (f.mark < 0 ? 0 : 1 + f.steps), 0) }
  /** central, near restaurants, and not on top of too many homes */
  landmarkSite(i: number) { return this.landmarkOn(i, LANDMARKS[i].plots) }
  private landmarkOn(i: number, count: number): Site | null {
    const { sim } = this, { map: m } = sim, L = LANDMARKS[i], r = new Rng(sim.o.seed, i, sim.month, 91), cost = this.landmarkPrice(i)
    let best = null as Site | null, top = -1e18
    const town = this.town(), clear = (node: number) => !this.list.some(f => f.mark >= 0 && Math.hypot(m.nx[f.node] - m.nx[node], m.ny[f.node] - m.ny[node]) < 300)
    const look = (node: number, plots: number[] | null, roomy = 0) => {
      if (!plots) return
      const land = plots.reduce((s, q) => s + sim.worth(q) * 1.1, 0), moved = plots.reduce((s, q) => s + sim.count(q), 0)
      const score = cost * (.5 * sim.dine[node] - sim.centreDist[node] + roomy) - land - moved * 40000
      if (score > top) { top = score; best = { what: 'new', name: L.name, mark: i, level: 1, plots, node, size: 1, land, price: cost + land + this.dig(plots), gain: 0, harm: 0, near: 0, effect: .06, monthly: cost * UPKEEP + L.running * sim.level + L.staff * sim.meanWageNow } }
    }
    for (let c = 0; c < 60; c++) {
      const node = town[r.int(town.length)]
      if ( sim.centreDist[node] > .7 || !clear(node)) continue
      for (const p of this.nodePlots[node]) look(node, this.lot(p, count, this.least(L.wide, node)))
    }
    if (L.wide) for (const node of this.roomy(r, 25, town)) if (sim.centreDist[node] < 1.2 && clear(node)) for (const p of this.sites(L.wide, node)) look(node, [p], ROOMY)
    if (best) for (let n = 0; n < m.nodes; n++) if (Math.hypot(m.nx[n] - m.nx[best.node], m.ny[n] - m.ny[best.node]) < 600) best.near += this.residents[n]
    return best
  }
  /** junctions in the city */
  town() { const { nodeOpen } = this.sim, out: number[] = []; for (let n = 0; n < nodeOpen.length; n++) if (nodeOpen[n]) out.push(n); return out }
  /** square metres a building needs at least that would really take so many hectares */
  least(wide: number, node: number, kind = -1) { return wide * 1e4 * (kind === PARK ? SMALL_PARK : kind !== WATER && (KINDS[kind]?.effect ?? 0) > -.2 ? Math.max(TIGHT[this.sim.zone(node)], Math.min(TIGHT[2], 2 / this.sim.maxFloors(node))) : TIGHT[2]) }
  /** Neighbouring plots the city could buy together: so many, and more if they are smaller than `least` square metres. `rear`: also those only a lane leads to, which is enough for works but not where the public has to find its way. */
  lot(p: number, count: number, least = 0, rear = false) {
    const { sim } = this, { map: m } = sim, free = (q: number) => sim.ready[q] && !sim.bBusy[q] && !sim.bPub[q] && !this.meant.has(q) && !m.site[q] && (rear || !m.rear(q)) && m.deep(q), plots = [p]
    if (!free(p)) return null
    const off = (q: number) => Math.hypot(m.poly[q * 8] + m.poly[q * 8 + 4] - m.poly[p * 8] - m.poly[p * 8 + 4], m.poly[q * 8 + 1] + m.poly[q * 8 + 5] - m.poly[p * 8 + 1] - m.poly[p * 8 + 5])
    // rather along the street, where they become one large plot
    const away = (x: number, q: number) => off(q) * (sim.joins(x, q) ? .5 : 1)
    let area = m.area[p]
    while (plots.length < count || area < least) {
      if (plots.length >= Math.max(count, TOGETHER)) return null
      let best = -1, d = 220
      for (const x of plots) for (const a of sim.parts.get(x) ?? [x]) for (const b of m.beside[a]) { const q = sim.into[b] < 0 ? b : sim.into[b]; if (free(q) && !plots.includes(q) && away(x, q) < d) { d = away(x, q); best = q } }
      if (best < 0) return null
      plots.push(best); area += m.area[best]
    }
    return plots
  }

  /** large plots laid out while ministers look around, for as long as one of them wants to build there */
  trial = new Set<number>()
  /** Large plots at a junction for a building that would really take so many hectares, laid out where there is room: on open land, or on plots nobody has built on. `remote`: behind the plots at the street, with a drive. Founders may clear the houses in the way: nobody has moved in yet. */
  sites(wide: number, node: number, remote = false, founding = false): number[] {
    const { sim } = this, { map: m, traffic: t } = sim, out: number[] = []
    if (!wide) return out
    for (const p of this.nodePlots[node]) if (this.trial.has(p) && m.remote(p) === remote && !this.meant.has(p) && !sim.bPub[p] && !sim.underway(p) && m.area[p] > wide * 1e4 * FITS[0] && m.area[p] < wide * 1e4 * FITS[1]) out.push(p)
    if (out.length) return out
    for (let j = m.inStart[node]; j < m.inStart[node + 1]; j++) { const e = m.inLink[j] & ~1; if (t.built[e]) for (const l of m.sites(e, wide * 1e4, founding ? p => sim.bPub[p] > 0 || m.site[p] > 0 : sim.fixed, k => sim.open[k], remote)) { const p = sim.outline(l); m.pnode[p] === node || this.move(p, node); this.trial.add(p); out.push(p) } }
    return out
  }
  /** a large plot faces a street between two junctions: it belongs to the one it was looked for at */
  private move(p: number, node: number) { const { pnode } = this.sim.map, list = this.nodePlots[pnode[p]]; list.splice(list.indexOf(p), 1); pnode[p] = node; this.nodePlots[node].push(p) }
  /** some junctions beside open land */
  /** How far a place lies from where people live, 0 to 1: schools, hospitals, courts and district offices belong among homes, not wherever land is cheap. */
  lonely(kind: number, town: number[]): (n: number) => number {
    if (!teaches(kind) && kind !== HOSPITAL && kind !== COURT && kind !== HALL) return () => 0
    const { map: m } = this.sim, seen = new Map<number, number>()
    const around = (n: number) => { let x = seen.get(n); if (x === undefined) { x = 0; for (let k = 0; k < m.nodes; k++) if (this.residents[k] && Math.hypot(m.nx[k] - m.nx[n], m.ny[k] - m.ny[n]) < AMONG) x += this.residents[k]; seen.set(n, x) } return x }
    // what most people see around their home, not what the empty edge of the city looks like
    const step = Math.max(1, town.length / 60 | 0)
    let sum = 0, count = 0
    for (let i = 0; i < town.length; i += step) { const x = this.residents[town[i]]; sum += around(town[i]) * x; count += x }
    const usual = sum / Math.max(1, count)
    return n => usual ? LONELY[+(KINDS[kind]?.by === 'minutes')] * clamp(1 - around(n) / (AMIDST * usual), 0, 1) : 0
  }
  /** The streets that have to be wider before a facility opens, as far as the next main street, or its employees and visitors would block their own way: once for every lane each way. */
  approach(kind: number, level: number, size: number, node: number): { links: number[]; price: number } {
    const { map: m, traffic: t, publicPrice } = this.sim, e = spec(kind), staff = kind === HALL ? TOWN.capacity * size : e.staff * CLASSES[level].staff * e.capacity * size / 1000, links: number[] = []
    let price = 0, n = node, came = -1
    for (let step = 0; step < 6; step++) {
      const ways = [] as number[]
      for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const e = m.inLink[j]; if (t.built[e] && (e & ~1) !== came) ways.push(e & ~1) }
      if (!ways.length || step && ways.some(e => m.major[e])) break
      // the way out that drivers take: the quickest to the centre. Nearly all go the same way, even where there are two.
      const next = (e: number) => m.from[e] === n ? m.to[e] : m.from[e]
      const long = (e: number) => t.free[m.from[e] === n ? e : e ^ 1] + t.time[m.centre * m.nodes + next(e)], way = ways.reduce((a, e) => long(e) < long(a) ? e : a)
      for (let lanes = t.lanes[way]; lanes < FOR_CARS[m.major[way]] && staff > BEARS * (m.major[way] ? 1.8 : 1) * BEAR[m.major[way]][lanes]; lanes++) { links.push(way); price += m.len[way] * (m.crossing[way] < 0 ? STREET_COST : BRIDGE_COST * .4) * (m.major[way] ? 1.4 : 1) * STREET_RISE ** lanes * publicPrice + this.margins(way, lanes + 1) - (lanes > t.lanes[way] ? this.margins(way, lanes) : 0) }
      if (m.major[way]) break
      n = next(way); came = way
    }
    return { links, price }
  }
  get waters() { const { map: m } = this.sim; let w = WATERS.get(m); if (!w) WATERS.set(m, w = new Waters(m.ground, m.size)); return w }
  /** where a waterworks at a junction takes its water from, or where a sewage plant lets it out */
  bank(k: number, node: number) { const { map: m } = this.sim; return this.waters.nearest(m.nx[node], m.ny[node], k === WATER) }
  /** What a plant of this kind needs of a place, and what it must not do there. `pipe`: metres to the water, `price`: what reaching it costs, `bad`: all that speaks against the place, as a share of what the plant costs. Nothing is ruled out, for no land may doom a city. */
  suits(k: number): (node: number, level: number) => { pipe: number; price: number; bad: number } {
    const { sim } = this, { map: m, traffic: t } = sim, none = { pipe: 0, price: 0, bad: 0 }
    if (k < WATER || k > SEWAGE) return () => none
    const main: number[] = [], off = (a: number, b: number) => Math.hypot(m.nx[a] - m.nx[b], m.ny[a] - m.ny[b]), wells = this.list.filter(f => f.kind === WATER), dirty = this.list.filter(f => remote(f.kind) && f.mark < 0)
    for (let e = 0; e < m.links; e += 2) if (m.major[e] && t.built[e]) main.push(m.from[e], m.to[e])
    const at = (list: Facility[], kind: number) => list.flatMap(f => this.bank(kind, f.node)?.at ?? []), intakes = k === SEWAGE ? at(wells, WATER) : [], outfalls: Bank[] = k === WATER ? at(dirty.filter(f => f.kind === SEWAGE), SEWAGE) : []
    let high = 0, people = 0
    if (k === SEWAGE) for (let n = 0; n < m.nodes; n++) if (this.residents[n]) { high += m.nz[n] * this.residents[n]; people += this.residents[n] }
    high /= Math.max(1, people)
    return (node, level) => {
      const water = this.bank(k, node), cost = KINDS[k].cost * CLASSES[level].cost, next = (list: Facility[]) => list.reduce((x, f) => Math.max(x, (1 - off(f.node, node) / SPOILS) * Math.min(1, CLASSES[k === WATER ? f.level : level].harm)), 0)
      let pipe = 0, price = 0, bad = SPOILT * next(k === WATER ? dirty : wells)
      if (k === WATER || k === SEWAGE) { pipe = water ? Math.max(0, water.d - AT_BANK) : 0; price = water ? Math.min(pipe * PIPE, DRY * cost) : DRY * cost }
      if (k === WATER) bad += TAINTED * clamp((sim.air.smog[node] - CLEAN) / (THICK - CLEAN), 0, 1) + (water && outfalls.some(o => this.waters.spoils(o, water.at)) ? ABOVE : 0)
      if (k === SEWAGE) bad += UPHILL * clamp((m.nz[node] - high) / RISE, 0, 1) + (water && intakes.some(i => this.waters.spoils(water.at, i)) ? ABOVE : 0) + (water?.at.kind === 'lake' ? STILL : 0)
      if (k === WASTE || k === POWER && !level) bad += LORRIES * clamp(main.reduce((d, n) => Math.min(d, off(n, node)), HAUL) / HAUL, 0, 1)
      if (k === POWER && level < 2) bad += UNCOOLED * (water ? clamp(water.d / SPOILS, 0, 1) : 1)
      if (k === WASTE && !level && water) bad += SEEPAGE * clamp(1 - water.d / SEEPS, 0, 1)
      if (k === WASTE && level === 2) { let warm = 0; for (let n = 0; n < m.nodes; n++) if (this.residents[n] && off(n, node) < WARMS) warm += this.residents[n]; bad -= HEAT * Math.min(1, warm / WARMED) }
      if (k !== WATER) { let air = 0; for (let n = 0; n < m.nodes; n++) if (this.residents[n]) air += this.residents[n] * Math.max(0, 1 - off(n, node) / BREATHE); bad += CHOKED * CLASSES[level].harm * Math.min(1.5, air / DENSE) }
      return { pipe, price: price * (sim.month ? sim.publicPrice : 1), bad }
    }
  }
  roomy(r: Rng, most: number, town: number[]) {
    const { sim } = this, own = (k: number) => sim.open[k], out: number[] = []
    for (let c = 0; c < most * 5 && out.length < most && town.length; c++) { const n = town[r.int(town.length)]; if (!out.includes(n) && sim.map.open(n, own)) out.push(n) }
    return out
  }
  /** Large plots nobody wants after all. For a proposal the mayor leaves open they are not kept longer than half a year, or nobody could use the land; before the next budget its minister looks for a site again. */
  tidy() {
    const { sim } = this, used = new Set([...this.goals.map(g => g.site), ...this.proposals.filter(p => sim.month - p.month < 6 || this.dire(p)).flatMap(p => p.sites)].flatMap(s => settles(s) ? s.plots : []))
    for (const p of this.trial) if (sim.bPub[p] || sim.bBusy[p]) continue; else if (!used.has(p) && !this.bought.has(p)) { this.trial.delete(p); sim.giveUp(p) }
  }

  // ---------- land for later ----------
  /** plots the city has bought before it builds there */
  bought = new Set<number>()
  /** what the city bought a plot for */
  meantFor(p: number) { return this.sim.bHeld[p] ? this.goals.find(g => settles(g.site) && g.site.plots.includes(p))?.site.name : undefined }
  /** plots a minister has an eye on, or that the city saves up for: other ministers look elsewhere, but anybody else may build there until the city has bought them */
  private meant = new Set<number>()
  eyed(p: number) { return this.meant.has(p) || this.trial.has(p) || this.bought.has(p) }
  /** Marks the land the city bought for what it saves up for: nobody else may build there. What it no longer needs is sold. */
  mark() {
    const { sim } = this, { bHeld, month } = sim, plots = (list: Site[]) => list.flatMap(s => settles(s) ? s.plots : s.of && s.what === 'extend' ? s.plots.filter(p => !s.of!.plots.includes(p)) : []), needed = new Set(plots(this.goals.map(g => g.site)))
    this.meant = new Set([...needed, ...plots(this.proposals.flatMap(p => p.sites))].flatMap(p => [p, ...sim.map.under.get(p) ?? []]))
    bHeld.fill(0)
    for (const p of this.bought) if (needed.has(p)) { bHeld[p] = 2; for (const q of sim.map.under.get(p) ?? []) if (sim.map.area[q]) bHeld[q] = 1 } else {
      this.bought.delete(p)
      const v = this.price(p)
      sim.bLand[p] = v; sim.cityCash += v; sim.fromOutside(v); sim.accounts.add(PLANNING, INCOME, v)
      this.log.push({ month, text: 'Land the city no longer needs is sold' })
    }
  }
  /** Buys the land for what it saves up for as soon as it can, if nothing stands there: from the savings, or from what it can spare. Buildings stay until the city builds. */
  secure() {
    const { sim } = this
    if (this.pressing.until > sim.month) return
    let any = false
    for (const g of this.goals) {
      const { plots } = g.site
      if (g.site.what === 'depot' || !settles(g.site) || plots.some(p => this.bought.has(p) || sim.bCls[p] >= 0 || sim.underway(p) || sim.bPub[p] || !sim.ready[p])) continue
      const each = plots.map(p => sim.worth(p) * 1.1), price = each.reduce((a, x) => a + x, 0), spare = sim.bank.debt ? 0 : sim.free - 2 * sim.cityIncome - sim.saving
      const pot = price <= sim.fund ? 'fund' : price <= spare ? 'cityCash' : undefined
      // the first on the list comes first
      if (!pot) break
      sim[pot] -= price; sim.accounts.add(inCharge(g.kind), BUILDING, -price)
      plots.forEach((p, i) => { sim.buyPlot(p, each[i]); sim.setOwner(p, -1); this.bought.add(p) })
      this.log.push({ month: sim.month, text: `Land bought: ${g.site.name}` })
      g.site = this.today(g.kind, g.site) ?? g.site; any = true
    }
    if (any) this.mark()
  }

  // ---------- prisons ----------
  policeCells(f: Facility) { return Math.floor(cellsOf(f.level, f.size / CLASSES[f.level].size)) }
  /** cells in a prison, cases a month in a court, or desks in a town hall */
  jailRoom(size: number, kind = PRISON) { return spec(kind).capacity * size }
  /** staff a prison needs for those in it, and a few for empty cells */
  guards(f: Facility) { return JAIL.staff * CLASSES[f.level].staff * Math.max(f.load, JAIL.capacity * f.size * .3) / 1000 }
  /** Cells the city can use: a few in police stations, more in headquarters, and prisons as far as there is staff to look after them. Those in custody fill the police cells first. */
  cells() {
    const { month } = this.sim, open = this.list.filter(f => f.opens <= month), jails = open.filter(f => f.kind === PRISON)
    let police = 0, built = 0, able = 0
    for (const f of open) if (f.kind === 0) police += this.policeCells(f)
    for (const f of jails) built += JAIL.capacity * f.size
    for (const f of jails) {
      f.load = Math.min(1, Math.max(0, this.sim.crime.inmates - police) / built) * JAIL.capacity * f.size
      f.quality = Math.min(1, this.crew(f, this.guards(f)) / ENOUGH) * this.condition(f)
      // guards are hired as the cells fill
      able += JAIL.capacity * f.size * f.quality
    }
    return police + able
  }
  /** the cells there will be once everything approved is open */
  cellsSoon() { return this.list.reduce((s, f) => s + (f.kind === PRISON ? JAIL.capacity * f.size : f.kind === 0 ? this.policeCells(f) : 0), 0) }
  /** a prison, or a larger one, once thieves are let go for want of a cell */
  lockUp() {
    const { sim } = this, { month, crime } = sim, short = crime.wanted * (1 + clamp(this.growth * 3, 0, .25)) - this.cellsSoon()
    if (month < Math.max(48, this.retry[PRISON]) || this.homes < PRISON_PEOPLE || short < PRISON_LACK || this.saves(PRISON) || this.proposals.some(p => p.kind === PRISON && p.topic === 'build') || this.list.some(f => f.kind === PRISON && (f.opens > month || f.works > month))) return
    const { sites, pick } = this.fewer(PRISON, short, crime.wanted)
    if (!sites.length) { this.retry[PRISON] = month + 12; return }
    this.offer({ id: this.nextId++, kind: PRISON, topic: 'build', state: 1, month, far: Math.round(short), pop: Math.round(crime.wanted), cap: Math.round(this.cellsSoon()), sites, pick })
  }
  // ---------- courts ----------
  /** judges and clerks for the cases a court hears, and a few even when there are none */
  judges(f: Facility) { return LAW.staff * CLASSES[f.level].staff * Math.max(f.load, LAW.capacity * f.size * .3) / 1000 }
  /** Cases the city's courts can hear a month. Without one, or before it has its judges, they go to the next town, where few are heard. */
  hearings() {
    const { month, crime: { court } } = this.sim, open = this.list.filter(f => f.kind === COURT && f.opens <= month)
    if (!open.length) return AWAY
    const built = open.reduce((s, f) => s + LAW.capacity * f.size, 0), part = Math.min(1, (court.usual + court.waiting / 12) / built)
    let room = 0
    for (const f of open) {
      f.load = part * LAW.capacity * f.size
      f.quality = Math.min(1, this.crew(f, this.judges(f)) / ENOUGH) * this.condition(f)
      // judges are hired as cases come in
      room += Math.max(f.load, LAW.capacity * f.size * .3) * f.quality
    }
    return Math.max(AWAY, room)
  }
  /** the cases a month there will be judges for once everything approved is open */
  hearingsSoon() { return this.list.reduce((s, f) => s + (f.kind === COURT ? LAW.capacity * f.size : 0), 0) || AWAY * .8 }
  /** a court, or a larger one, before cases pile up; judges need a university to come from */
  judge() {
    const { sim } = this, { month, crime: { court } } = sim, need = court.usual * (1 + clamp(this.growth * 3, .05, .25)), short = need - this.hearingsSoon()
    if (month < Math.max(48, this.retry[COURT]) || this.homes < COURT_PEOPLE || !this.university || short <= 0 || this.saves(COURT) || this.proposals.some(p => p.kind === COURT && p.topic === 'build') || this.list.some(f => f.kind === COURT && (f.opens > month || f.works > month))) return
    const { sites, pick } = this.fewer(COURT, this.list.some(f => f.kind === COURT) ? short : need, court.usual)
    if (!sites.length) { this.retry[COURT] = month + 12; return }
    this.offer({ id: this.nextId++, kind: COURT, topic: 'build', state: 1, month, far: Math.round(court.wait), pop: Math.round(court.usual), cap: Math.round(this.hearingsSoon()), sites, pick })
  }
  // ---------- town halls ----------
  /** an office in a district, besides the town hall */
  branch(f: Facility) { return this.list.find(x => x.kind === HALL) !== f }
  /** the offices of Finance, Planning and Social security */
  clerks() { return [...this.sim.offices, this.planners, this.social].filter(f => f >= 0) }
  /** what part of their work those in the offices get done: all of it if there is a desk for each. Worn rooms are of use to fewer. */
  desks() {
    const { sim } = this, halls = this.list.filter(f => f.kind === HALL && f.opens <= sim.month), staff = this.clerks().reduce((s, f) => s + sim.fL[f], 0)
    let room = 0
    for (const f of halls) room += TOWN.capacity * f.size * (f.quality = this.condition(f))
    for (const f of halls) f.load = Math.min(staff, room) * TOWN.capacity * f.size * f.quality / room
    this.seated = Math.min(staff, room); this.clerked = staff
    return staff > room ? 1 - APART * (1 - room / staff) : 1
  }
  /** people in the offices, and those of them with a desk in a town hall */ clerked = 0; seated = 0
  /** Who works where: Planning, Social security and the first office of Finance in the town hall, the other offices of Finance where most desks are left. A district office brings one with it. */
  seat() {
    const { sim } = this, halls = this.list.filter(f => f.kind === HALL && f.opens <= sim.month), [main] = halls
    if (!main) return
    while (sim.offices.length < halls.length) { const f = sim.newFirm(3, new Rng(sim.o.seed, this.nextId++, sim.month, 87), -1, 0); sim.fTarget[f] = 1; sim.offices.push(f) }
    for (const f of [this.planners, this.social]) if (f >= 0) sim.fNode[f] = main.node
    const each = 1 / sim.offices.length, all = halls.reduce((s, f) => s + f.size, 0), left = halls.map((f, i) => f.size / all - (i ? 0 : .2))
    sim.offices.forEach((f, i) => { const k = i ? left.indexOf(Math.max(...left)) : 0; sim.fNode[f] = halls[k].node; left[k] -= each })
  }
  /** Desks before they run out: more floors for the town hall, a larger one in its place, or, once it is as large as they get, offices in the districts. */
  house() {
    const { sim } = this, { month } = sim, halls = this.list.filter(f => f.kind === HALL && !f.closes), under = halls.filter(f => f.opens > month || f.works > month).length
    const staff = [FINANCE, PLANNING, SOCIAL].reduce((s, d) => s + this.asked[d] * Math.min(1, this.funded[d]), 0), need = staff * (1 + clamp(this.growth * 3, .05, .25)), room = (s: { size: number }) => TOWN.capacity * s.size, built = halls.reduce((s, f) => s + room(f), 0), short = need - built
    if (month < Math.max(48, this.retry[HALL]) || this.saves(HALL) || this.proposals.some(p => p.kind === HALL)) return
    if (short <= 0) {
      // fewer people need fewer offices
      const last = halls.at(-1)
      if (halls.length > 1 && !under && last && month - last.opens > 60 && staff * 1.25 < built - room(last)) { this.close(last); this.seat() }
      return
    }
    // a city that lacks many builds one after the other without a break
    if (under > (short > .2 * need ? 1 : 0)) return
    const later = short + need * ((1 + clamp(this.growth, .02, .05)) ** AHEAD - 1), sites: Site[] = [], more: number[] = [], add = (s: Site | undefined, x: number) => { if (s) { sites.push(s); more.push(x) } }
    const free = (f: Facility) => f.opens <= month && f.works <= month && !this.spoken(f), [main] = halls
    const grow = halls.filter(f => free(f) && f.steps < 4 && f.size + CLASSES[f.level].size * .5 <= HALL_MOST).sort((a, b) => a.steps - b.steps || b.size - a.size)[0]
    if (grow) { const s = this.site(grow, 'extend'); add(s, room(s)) }
    if (main && free(main) && main.level < 2) { const s = this.inPlace(main); add(s, s ? room(s) - room(main) : 0) }
    // district offices only where the town hall has no room for all
    if (!main || !more.some(x => x >= short)) for (const level of [0, 1, 2]) {
      const c = CLASSES[level], high = level < 2 ? 1 : clamp(Math.ceil(later / (TOWN.capacity * c.size)), 1, BRANCH)
      if (TOWN.capacity * c.size * high < Math.min(later, TOWN.capacity * CLASSES[2].size * BRANCH) * .4) continue
      add(this.ownSite(HALL, level, high), TOWN.capacity * c.size * high)
    }
    if (!sites.length) { this.retry[HALL] = month + 12; return }
    // what costs least per desk used in the years to come, among those that make up for what is missing
    const lack = Math.min(short, Math.max(...more)), cost = sites.map((s, i) => s.price / Math.min(more[i], later) + (more[i] < lack ? 1e12 : 0))
    this.offer({ id: this.nextId++, kind: HALL, topic: 'build', state: 1, month, far: Math.round(Math.max(0, this.clerked - this.seated)), pop: Math.round(staff), cap: Math.round(built), sites, pick: cost.indexOf(Math.min(...cost)) })
  }
  /** Prisons and courts: rather one that lasts for years and is extended as demand rises than a small one every few years. `lack` is missing today, of `need` in all. */
  private fewer(kind: number, lack: number, need: number): { sites: Site[]; pick: number } {
    const { capacity } = spec(kind), mine = this.list.filter(f => f.kind === kind), old = mine.filter(f => f.steps < 4 && !f.closes).sort((a, b) => b.level - a.level || a.steps - b.steps)[0]
    const sites = (mine.length ? [1, 2] : [0, 1, 2]).flatMap(l => this.ownSite(kind, l) ?? []), later = lack + need * ((1 + clamp(this.growth, .02, .05)) ** AHEAD - 1)
    if (old) sites.push(this.site(old, 'extend'))
    const last = sites.length - 1, room = (s: Site) => capacity * s.size
    if (old && room(sites[last]) >= lack) return { sites, pick: last }
    // the cheapest that is large enough for the years to come, or else the largest
    return { sites, pick: sites.reduce((b, s, i) => room(s) >= later ? room(sites[b]) < later || s.price < sites[b].price ? i : b : s.size > sites[b].size ? i : b, 0) }
  }
  /** Cheap land: for a prison where few live, for a court or a town hall near the centre, for a district office among people far from it. `high`: so many times larger than usual. */
  ownSite(kind: number, level: number, high = 1): Site | undefined {
    const { sim } = this, { map: m } = sim, c = CLASSES[level], e = spec(kind), count = e.plots[level], r = new Rng(sim.o.seed, level, sim.month, kind === PRISON ? 92 : kind === COURT ? 93 : 94), all = this.town(), halls = kind === HALL ? this.list.filter(f => f.kind === HALL) : [], size = c.size * high, inner = kind === COURT || kind === HALL && !halls.length ? all.filter(n => sim.zone(n) === 0) : all, town = inner.length ? inner : all, cost = e.cost * c.cost * high * sim.publicPrice, effect = effectOf(kind, level), broad = e.wide[level] * Math.sqrt(high), wide = broad ? this.roomy(r, 25, town) : [], lonely = this.lonely(kind, all)
    let best: Site | undefined, top = -1e18
    for (let i = 0; i < 40 + wide.length && town.length; i++) {
      const node = i < 40 ? town[r.int(town.length)] : wide[i - 40]
      const way = this.approach(kind, level, size, node), off = Math.min(...halls.map(f => Math.hypot(m.nx[f.node] - m.nx[node], m.ny[f.node] - m.ny[node])))
      let near = 0
      for (let n = 0; n < m.nodes; n++) if (this.residents[n] && Math.hypot(m.nx[n] - m.nx[node], m.ny[n] - m.ny[node]) < e.radius) near += this.residents[n]
      for (const plots of i < 40 ? this.nodePlots[node].map(p => this.lot(p, count, this.least(broad, node))) : this.sites(broad, node).map(p => [p])) {
        if (!plots) continue
        const land = plots.reduce((s, q) => s + sim.worth(q) * 1.1, 0), price = cost + land + this.dig(plots) + way.price, score = -price - plots.reduce((s, q) => s + sim.count(q), 0) * 40000 + (kind === PRISON ? near * effect * 20000 : halls.length ? cost * Math.min(1, off / OUT_THERE) : -sim.centreDist[node] * 1e7) + (i < 40 ? 0 : cost * ROOMY) - lonely(node) * cost
        if (score > top) { top = score; best = { what: 'new', name: halls.length ? `District office for ${Math.round(e.capacity * size)}` : e.names[level], mark: -1, links: way.links, level, plots, node, size, land, price, gain: 0, harm: 0, near, effect, monthly: cost * UPKEEP + (e.staff * c.staff * sim.meanWageNow + e.running * c.running * sim.level) * e.capacity * size / 1000 } }
      }
    }
    return best
  }

  // ---------- streets ----------
  /** what the land costs that street e still needs to be widened so many times in all */
  margins(e: number, times: number) {
    const { sim } = this, { map: m } = sim, key = e * 8 + times
    if (this.marginsAt !== sim.month) { this.marginsAt = sim.month; this.marginOf.clear() }
    let x = this.marginOf.get(key)
    if (x === undefined) { x = 0; for (const { p, lost } of m.margin(e, broad(m.major[e], times))) x += sim.stripPrice(p, lost); this.marginOf.set(key, x) }
    return x
  }
  marginOf = new Map<number, number>(); marginsAt = -1
  /** The stretches where drivers lose most time, as far as widening them is worth the money. Several at once, for a jam cleared in one place soon shows up in the next. */
  widen() {
    const { sim } = this, { map: m, traffic: t, month } = sim
    // bus lanes are proposed apart from what helps cars, so that neither has to wait for an answer about the other
    const asked = this.proposals.filter(p => p.kind === STREET), cars = !asked.some(p => !p.sites[0].lane), lanes = !asked.some(p => p.sites[0].lane)
    if (month < this.retry[STREET] || !cars && !lanes || month < 36) return
    // once a queue forms it grows much faster than traffic does, so a stretch that is slow today counts for what it will be soon
    const queue = (e: number) => Math.max(0, t.T[e] - t.free[e] - t.away[e]) * t.flow[e] * (t.T[e] - t.away[e] > 2.5 * t.free[e] ? 4 : 1), loss = new Float64Array(m.nodes)
    for (let e = 0; e < m.links; e++) if (t.built[e]) loss[m.to[e]] += queue(e)
    // a street that is widened twice at once is in the list twice
    const before = (list: number[], k: number) => { let x = t.lanes[list[k]]; for (let i = 0; i < k; i++) if (list[i] === list[k]) x++; return x }
    const strips = (list: number[]) => list.reduce((s, e, k) => { const x = before(list, k); return s + this.margins(e, x + 1) - (x > t.lanes[e] ? this.margins(e, x) : 0) }, 0)
    const price = (list: number[]) => list.reduce((s, e, k) => s + m.len[e] * (m.crossing[e] < 0 ? STREET_COST : BRIDGE_COST * .4) * (m.major[e] ? 1.4 : 1) * STREET_RISE ** before(list, k), 0) * sim.publicPrice + strips(list)
    // hours a month saved at the junctions these streets lead to
    const gain = (list: number[]) => [...new Set(list.flatMap(e => [m.from[e], m.to[e]]))].reduce((s, n) => s + (loss[n] > 0 ? loss[n] * t.relief(n, list) : 0), 0) / 3600 * 28 * VEHICLES
    // an hour in traffic is worth half an hour's pay
    const value = sim.meanWageNow / 320 * 12 * 15, can = (e: number, most = FOR_CARS[m.major[e]]) => t.lanes[e] < most && (sim.open[m.ltile[e]] || m.trunk[e]), near = (a: number, b: number) => a === b || [m.from[a], m.to[a]].some(n => n === m.from[b] || n === m.to[b])
    const ways: number[][] = [], order = Array.from(loss, (_, n) => n).filter(n => loss[n] > 0).sort((a, b) => loss[b] - loss[a]).slice(0, 40), most = Math.min(WAYS, 1 + this.homes / WAY_PEOPLE | 0)
    for (const n of cars ? order : []) {
      if (ways.length >= most) break
      // one street alone often changes nothing: those opposite it, or all of them, have to grow too
      const arms = t.arms(n).map(e => e & ~1), sets = [...arms.map(e => [e]), ...arms.flatMap((e, i) => arms.slice(i + 1).map(f => [e, f])), arms].map(l => l.filter(e => can(e))).filter(l => l.length).flatMap(l => [l, [...l, ...l.filter(e => t.lanes[e] + 1 < FOR_CARS[m.major[e]])]])
      let found: number[] | undefined, top = 0
      for (const l of sets) { const x = gain(l) * value - price(l); if (x > top) { top = x; found = l } }
      // and the street goes on, as long as that is worth more than it costs
      for (let k = 0; found && k < 4; k++) {
        let more: number[] | undefined
        for (const end of new Set(found.flatMap(e => [m.from[e], m.to[e]]))) if (end !== n && loss[end] > 0) for (const e of t.arms(end).map(e => e & ~1)) if (can(e) && !found.includes(e)) { const l = [...found, e], x = gain(l) * value - price(l); if (x > top) { top = x; more = l } }
        if (!more) break
        found = more
      }
      if (found && !ways.some(w => w.some(a => found!.some(b => near(a, b))))) ways.push(found)
    }
    // A bus lane, where it is worth most: from the worst stretch of a line on to both sides, as long as that pays. Only where the street was widened for cars already. Riders save what the bus loses in jams, and each driver who changes to it spares the others.
    const taken = new Set([...ways.flat(), ...asked.flatMap(p => p.sites.flatMap(x => x.links ?? []))]), { load, drivers, step } = sim.buses.demand(), stuck = (e: number) => sim.buses.stuck(e)
    const rode = (e: number) => load[e] + load[e ^ 1], lane = (way: number[]) => {
      const on = new Set(way), hours = way.reduce((s, e) => s + rode(e) * (stuck(e) + stuck(e ^ 1)), 0) / 3600 * 28
      return { hours, riders: Math.max(...way.map(rode)), drivers: drivers.reduce((s, d) => s + +(d.links.reduce((x, e) => x + (on.has(e & ~1) ? stuck(e) : 0), 0) / 60 > d.lack), 0) * step }
    }
    const worth = (way: number[]) => { const l = lane(way); return l.hours * value + l.drivers * SPARED * sim.level * 180 - price(way) }
    let best: number[] = [], top0 = 0
    for (const line of lanes ? sim.buses.running : []) if (!line.mode) {
      const way = sim.buses.way(line.stops), fits = way.map(e => m.major[e] > 0 && t.lanes[e] === FOR_CARS[1] && can(e, WIDENINGS) && !taken.has(e)), first = way.map((e, k) => ({ k, x: fits[k] ? rode(e) * (stuck(e) + stuck(e ^ 1)) / m.len[e] : 0 })).reduce((a, b) => b.x > a.x ? b : a, { k: -1, x: 0 })
      if (first.k < 0) continue
      for (let a = first.k, b = a; ;) {
        const part = way.slice(a, b + 1), x = worth(part)
        if (x > top0) { top0 = x; best = part }
        const sides = [a > 0 && fits[a - 1] ? way.slice(a - 1, b + 1) : [], b + 1 < way.length && fits[b + 1] ? way.slice(a, b + 2) : []]
        if (b - a > 10 || !sides[0].length && !sides[1].length) break
        if (!sides[1].length || sides[0].length && worth(sides[0]) > worth(sides[1])) a--; else b++
      }
    }
    if (!ways.length && !best.length) { this.retry[STREET] = month + 6; return }
    const site = (list: number[], name: string): Site =>
      ({ what: 'widen', name, mark: -1, links: list, level: 1, plots: [], node: m.to[list[0]], size: 1, land: 0, strips: strips(list), price: price(list), gain: gain(list), harm: 0, near: 0, effect: -.05, monthly: list.reduce((s, e) => s + m.len[e], 0) * 8 * sim.level })
    if (best.length) {
      const l = lane(best), s = site(best, best.length > 1 ? `Bus lane along ${best.length} stretches` : 'Bus lane')
      this.offer({ id: this.nextId++, kind: STREET, topic: 'build', state: 1, month, far: Math.round(l.hours), pop: this.homes, cap: 1, sites: [{ ...s, gain: l.hours, lane: { hours: Math.round(l.hours), riders: Math.round(l.riders), drivers: l.drivers } }], pick: 0 })
      if (!ways.length) return
    }
    const n = ways.length, some = Math.round(Math.sqrt(n)), sites = [site(ways[0], n > 1 ? 'Widen at the worst jam' : 'Widen the street')]
    if (some > 1 && some < n) sites.push(site(ways.slice(0, some).flat(), `Widen at the ${some} worst jams`))
    if (n > 1) sites.push(site(ways.flat(), n > 2 ? `Widen at all ${n} jams` : 'Widen at both jams'))
    this.offer({ id: this.nextId++, kind: STREET, topic: 'build', state: 1, month, far: Math.round(sites[sites.length - 1].gain), pop: this.homes, cap: n, sites, pick: sites.length - 1 })
  }
  /** works under way */
  spans: { crossing: number; opens: number }[] = []
  spanPrice(c: number) { const x = this.sim.map.crossings[c]; return x.span * (x.tunnel ? TUNNEL_COST : BRIDGE_COST * (x.major ? 1 : .6) * (1 + x.span / 500)) * this.sim.publicPrice }
  spansOf(tunnel: boolean) { const { map: m, traffic: t } = this.sim; return m.crossings.reduce((s, x) => s + +(x.tunnel === tunnel && t.built[x.links[0]] > 0 && this.sim.open[m.ltile[x.links[0]]] > 0), 0) }
  /** opens bridges and tunnels in the month they are finished */
  span() {
    const { sim } = this, { map: m, traffic: t, month } = sim
    for (const w of this.spans) if (w.opens <= month) {
      const x = m.crossings[w.crossing]
      // the far side starts out with the rents of this one
      sim.openStreet(x.links[0]); for (let d = 0; d < m.nodes; d++) t.route(d)
      this.log.push({ month, text: `${x.tunnel ? 'Tunnel' : 'Bridge'} opened` })
    }
    this.spans = this.spans.filter(w => w.opens > month)
  }
  /** the bridge or tunnel that saves people most time for its price, or opens the most land */
  cross() {
    const { sim } = this, { map: m, traffic: t, month } = sim
    if (this.saves(CROSSING) || !m.crossings.length || month < 24 || month % 3 || month < this.retry[CROSSING] || this.spans.length || this.proposals.some(p => p.kind === CROSSING)) return
    const has = (n: number) => sim.nodeOpen[n] > 0, all = m.crossings.map((x, c) => ({ x, c, saved: 0, land: 0 })).filter(({ x }) => !t.built[x.links[0]] && x.ends.some(has) && sim.open[m.ltile[x.links[0]]])
    const open = all.filter(o => o.x.ends.every(has))
    if (!all.length) return
    // a sample of commuters: how much sooner would each be there?
    const step = Math.max(1, sim.pTop / 4000 | 0), N = m.nodes, drive = open.map(({ x }) => m.len[x.links[0]] / 11)
    if (open.length) for (let i = month % step; i < sim.pTop; i += step) {
      if (sim.pHh[i] < 0 || sim.pFirm[i] < 0 || sim.hUnit[sim.pHh[i]] < 0) continue
      const a = sim.node(sim.hUnit[sim.pHh[i]]), b = sim.fNode[sim.pFirm[i]], apart = m.bank[a] !== m.bank[b], car = sim.pCar[i]
      if (!apart && !car) continue
      const now = t.time[b * N + a], pace = car ? 1 : 4.5
      open.forEach((o, k) => {
        const [p, q] = o.x.ends, way = drive[k] + Math.min(t.time[p * N + a] + t.time[b * N + q], t.time[q * N + a] + t.time[b * N + p])
        if (way < now) o.saved += (now - way) * pace
      })
    }
    // land within reach of the far end, by how much shorter the way from there to the centre gets: all of it where no street leads yet; only worth it once this side fills up
    const rent = sim.last?.land ?? 0
    if (sim.filled > .5) {
      const home = sim.along(m.centre)
      for (const o of all) {
        const [near, end] = home[o.x.ends[0]] <= home[o.x.ends[1]] ? o.x.ends : [o.x.ends[1], o.x.ends[0]]
        if (home[near] === Infinity) continue
        const way = home[near] + m.len[o.x.links[0]]
        o.land = this.vacant(sim.along(end, 40).map((d, n) => d === Infinity ? 0 : home[n] === Infinity ? 1 : Math.max(0, 1 - (way + d) / home[n])))
      }
    }
    // there and back, 21 days a month; for each who crosses today, two more would if it were easier
    const sites = all.map(({ x, c, saved, land }): Site => {
      const price = this.spanPrice(c), gain = saved * step * 2 * 21 / 3600 * (x.tunnel ? 1.5 : 3)
      return { what: x.tunnel ? 'tunnel' : 'bridge', name: `${x.tunnel ? 'Tunnel' : 'Bridge'} of ${Math.round(x.span / 10) * 10} m`, mark: -1, links: x.links, level: 1, plots: [], node: x.ends[0], size: 1, land: 0, price, gain, harm: 0, near: 0, effect: 0, monthly: price * UPKEEP, opens: land }
    })
    const worth = (x: Site) => (x.gain * .5 * sim.meanWageNow / 320 * 12 * 15 + x.opens! * rent * .15) / x.price
    sites.sort((a, b) => worth(b) - worth(a))
    if (worth(sites[0]) < 1) { this.retry[CROSSING] = month + 12; return }
    this.offer({ id: this.nextId++, kind: CROSSING, topic: 'build', state: 1, month, far: Math.round(sites[0].gain), pop: this.homes, cap: 0, sites: sites.filter((x, i) => !i || i < 3 && worth(x) > 1), pick: 0 })
  }
  // ---------- buses ----------
  depots() { return this.list.filter(f => f.kind === BUS && f.opens <= this.sim.month && !f.closes) }
  /** buses a depot has out, a share of all according to its size */
  busesAt(f: Facility) { const all = this.depots().reduce((s, x) => s + x.size, 0); return f.opens > this.sim.month || !all ? 0 : Math.min(DEPOT_ROOM * f.size, this.sim.buses.running.reduce((s, l) => s + l.wanted, 0) * f.size / all) }
  /** sends out the buses there are drivers for, and gives up lines hardly anybody uses */
  dispatch() {
    const { sim } = this, { buses, month } = sim, depots = this.depots()
    if (!depots.length) { if (buses.stops.length) buses.step(0, 1, 1); return }
    const out = depots.reduce((s, f) => s + this.busesAt(f), 0), crew = depots.reduce((s, f) => s + (f.firm < 0 ? 0 : sim.fL[f.firm]), 0)
    buses.step(depots.reduce((s, f) => s + DEPOT_ROOM * f.size * this.condition(f), 0), sim.policy.bus, Math.max(.1, Math.min(1, crew / Math.max(1, CREW * Math.max(2, out)))))
    const riders = buses.running.reduce((s, l) => s + l.riders, 0), all = depots.reduce((s, f) => s + f.size, 0)
    for (const f of depots) { f.load = riders * f.size / all; f.quality += (Math.min(1, crew / Math.max(1, CREW * out)) * this.condition(f) - f.quality) * .2 }
    if (month % 12) return
    // half-empty buses run less often
    for (const l of buses.running) if (month - l.opens > 24 && l.riders < 70 * l.buses) l.plan = Math.min(12, l.plan * 1.3)
    const idle = buses.lines.filter(l => month - l.opens > 36 && l.riders < 12 * l.buses).sort((a, b) => a.riders - b.riders)[0]
    if (idle) { buses.lines = buses.lines.filter(l => l !== idle); this.retry[BUS] = Math.max(this.retry[BUS], month + 60); this.log.push({ month, text: 'Bus line closed, hardly anybody used it' }) }
    if (!buses.lines.length) for (const f of depots) this.close(f)
  }
  busPrice(b: Plan) { return (b.buses * BUS_COST + b.stops.length * STOP_COST) * this.sim.publicPrice }
  busCost() { const { sim } = this; return CREW * sim.meanWageNow + BUS_RUNNING * sim.level }
  busMonthly(b: Plan) { return b.buses * this.busCost() }
  lineSite(b: Plan): Site {
    return { what: 'line', name: `Bus line with ${b.stops.length} stops`, mark: -1, links: this.sim.buses.way(b.stops), bus: b, level: 1, plots: [], node: b.stops[0], size: 1, land: 0, price: this.busPrice(b), gain: b.riders, harm: 0, near: 0, effect: 0, monthly: this.busMonthly(b) }
  }
  /** a depot on cheap ground near one end of its first line */
  depotSite(b: Plan, keep?: number[]): Site | undefined {
    const { sim } = this, { map: m } = sim, ends = [b.stops[0], b.stops[b.stops.length - 1]]
    const main = this.town().filter(n => { for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const e = m.inLink[j]; if (m.major[e] && sim.traffic.built[e]) return true } return false })
    const plots = keep ?? largest(DEPOT.plots[1], count => {
      let best: number[] | undefined, low = Infinity
      for (const n of this.town()) {
        const far = Math.min(...ends.map(e => Math.hypot(m.nx[e] - m.nx[n], m.ny[e] - m.ny[n])))
        if (far > 700 || !sim.allows(n, 1)) continue
        // buses set out early in the morning, and not through side streets
        const side = main.reduce((d, q) => Math.min(d, Math.hypot(m.nx[q] - m.nx[n], m.ny[q] - m.ny[n])), HAUL)
        for (const p of this.nodePlots[n]) { const lot = this.lot(p, count, count === DEPOT.plots[1] ? DEPOT.land : 0, true); if (!lot) continue; const x = side * 4000 + lot.reduce((s, q) => s + sim.worth(q) * 1.1 + sim.count(q) * 40000, 0) + this.dig(lot) + far * 2000; if (x < low) { low = x; best = lot } }
      }
      return best
    })
    if (!plots) return
    const land = plots.reduce((s, q) => s + sim.worth(q) * 1.1, 0), line = this.lineSite(b)
    return { ...line, what: 'depot', name: `Bus depot and a line with ${b.stops.length} stops`, plots, node: m.pnode[plots[0]], land, price: DEPOT.cost * sim.publicPrice + land + this.dig(plots) + line.price, effect: DEPOT.effect, monthly: line.monthly + DEPOT.cost * sim.publicPrice * UPKEEP, near: 0 }
  }
  /** another bus line, if it does enough for its riders, for those stuck behind the cars they leave at home, and for its price */
  ride() {
    const { sim } = this, { month, buses } = sim
    if (this.saves(BUS) || month < Math.max(60, this.retry[BUS]) || this.homes < BUS_PEOPLE || this.proposals.some(p => p.kind === BUS) || this.list.some(f => f.kind === BUS && (f.opens > month || f.works > month)) || buses.lines.some(l => l.opens > month)) return
    const b = buses.plan(month, this.busCost())
    if (!b) return
    const depots = this.depots(), room = depots.reduce((s, f) => s + DEPOT_ROOM * f.size, 0), full = depots.length > 0 && buses.running.reduce((s, l) => s + l.wanted, 0) + b.buses > room, old = depots.find(f => f.steps < 4)
    const site = !depots.length || full && !old ? this.depotSite(b) : full ? this.site(old!, 'extend') : this.lineSite(b)
    // over fifteen years; a depot serves several lines
    const gain = b.net * 12 * 15
    const doubt = gain < this.busPrice(b) + DEPOT.cost * sim.publicPrice * b.buses / DEPOT_ROOM
    // buses can be a matter of principle, so a mayor who decides personally hears of those too that do not pay
    if (!site || doubt && (sim.policy.wait || this.busMonthly(b) - (b.paid ?? 0) > SUBSIDY * b.riders)) { this.retry[BUS] = month + 12; return }
    this.offer({ id: this.nextId++, kind: BUS, topic: 'build', state: 1, month, far: b.riders, pop: this.homes, cap: b.drivers, sites: [site], pick: 0, doubt })
  }
  /** levelling the ground for a public building */
  dig(plots: number[]) { const { map: m, publicPrice } = this.sim; return plots.reduce((s, p) => s + m.area[p] * .5 * m.slope[p], 0) * GROUNDWORK * publicPrice }
  /** service a junction would get from today's facilities if all were fully staffed */
  reachOf(k: number, n: number) {
    let q = 0
    for (const f of this.list) if (f.kind === k) q = Math.max(q, this.fade(k, this.away(k, f, n)) * Math.min(1, this.room(k, f.size) / Math.max(1, f.load * 1.08)))
    return q
  }

  /** Best site for each class. A site is good where it brings the service to many who lack it or have it far away, helps the neighbours or at least disturbs few, and only then where it is cheap. */
  search(k: number, levels: number[], salt: number, founding: boolean, gone: Facility[] = [], load = 0, places: Place[] = [], /** share of the users at each junction that has no place, if it is known better */ miss?: Float64Array): Site[] {
    const { sim } = this, { map: m } = sim, e = KINDS[k], r = new Rng(sim.o.seed, salt, sim.month, 82 + k), N = m.nodes, who = this.users[k], few = share(k)
    const need: number[] = [], lack = new Float32Array(N), near = new Float32Array(N), half = e.reach * .5, have = this.list.filter(f => f.kind === k && !gone.includes(f)), { fair } = sim.o
    for (let n = 0; n < N; n++) if (who[n] > 0) {
      // those who get little today count, whether it is too far or the others got there first
      need.push(n); lack[n] = miss ? miss[n] : 1 - Math.min(1, gone.length ? have.reduce((q, f) => Math.max(q, this.fade(k, this.away(k, f, n))), 0) : fair && have.length ? this.then(k, n, places) : this.reachOf(k, n))
      for (const f of have) near[n] = Math.max(near[n], 1 / (1 + this.away(k, f, n) / half))
      for (const p of places) near[n] = Math.max(near[n], 1 / (1 + this.away(k, p, n) / half))
    }
    const spots: { /** metres or minutes to the users, from the nearest on, and how many live there, all before included */ ways?: [number, number][]; node: number; gain: number; /** users it should have room for, for a school */ want: number; /** the same as gain, with those who get least counting most */ worth: number; stir: number; near: number }[] = []
    const cleanest = Math.max(...levels), town = this.town().filter(n => this.permitted(n, k, cleanest))
    // some places at random, and more where there is open land
    const wide = levels.some(l => e.wide[l]) ? this.roomy(r, 40, town) : []
    // and beside the water, for those who need it
    if (k === WATER || k === SEWAGE) { const at = town.filter(n => (this.bank(k, n)?.d ?? BANKSIDE) < BANKSIDE); for (let c = 0; c < BANKS && at.length; c++) wide.push(at[r.int(at.length)]) }
    const suits = this.suits(k)
    for (let c = 0; c < 70 + wide.length && town.length; c++) {
      const node = c < 70 ? town[r.int(town.length)] : wide[c - 70]
      if (spots.some(x => x.node === node)) continue
      let gain = 0, urge = 0, close = 0, stir = 0, around = 0, pool = 0
      for (const n of need) {
        const d = this.away(k, { node, level: levels[0] }, n), x = who[n], all = this.residents[n]
        pool += x * this.fade(k, d)
        const more = x * Math.max(0, this.fade(k, d) - 1 + lack[n])
        gain += more; urge += more * (fair ? .5 + 1.5 * lack[n] : 1); close += x * Math.max(0, 1 / (1 + d / half) - near[n]) * (fair ? 1.6 * (1 - near[n]) ** 2 : 1)
        const g = Math.hypot(m.nx[node] - m.nx[n], m.ny[node] - m.ny[n])
        // a second park or school next door adds little
        if (g < e.radius) { stir += all * few * (1 - g / e.radius) * (fair && e.effect > 0 ? (1 - near[n]) ** 2 : 1); around += all }
      }
      const extra = close * (e.effect > 0 || e.by === 'minutes' ? .6 : .2)
      let sum = 0
      const ways = teaches(k) && !founding ? need.map((n): [number, number] => [this.distance(k, node, n), who[n]]).sort((a, b) => a[0] - b[0]).map(([d, x]): [number, number] => [d, sum += x]) : undefined
      spots.push({ ways, node, want: Math.max(load, gain, pool * .2), gain: gain + extra, worth: urge + extra, stir, near: around })
    }
    const out: Site[] = [], lonely = this.lonely(k, town)
    for (const level of levels) {
      const c = CLASSES[level], usual = this.room(k, c.size), effect = effectOf(k, level)
      // in money: one resident newly served is worth three times what a usual facility costs per head
      // more floors where many live near, as far as the zone allows
      const known = new Map<string, { links: number[]; price: number }>(), way = (node: number, high: number) => { const key = `${node} ${high}`; let x = known.get(key); if (!x) known.set(key, x = founding ? { links: [], price: 0 } : this.approach(k, level, c.size * high, node)); return x }
      const tall = (x: typeof spots[0]) => !teaches(k) || founding ? 1 : clamp(Math.ceil(x.want / usual - .3), 1, Math.min(STOREYS, 1 + (sim.maxFloors(x.node) >> 2)))
      // the way of those who live nearest, as many as it has room for
      const trips = (x: typeof spots[0]) => { if (!x.ways) return 0; const most = Math.min(usual * tall(x), x.want); let was = 0, sum = 0; for (const [d, n] of x.ways) { sum += d * (Math.min(n, most) - was); was = n; if (n >= most) break } return sum / (e.by === 'metres' ? PACE : 1) * TRIP * sim.level }
      const fits = new Map<number, ReturnType<typeof suits>>(), fit = (node: number) => { let x = fits.get(node); if (!x) fits.set(node, x = suits(node, level)); return x }
      const value = (x: typeof spots[0], places = usual * tall(x)) => (x.worth * Math.min(1, places / Math.max(1, x.gain)) + x.stir * effect / e.weight) * e.cost / e.capacity * 3 * (k === PARK ? this.lavish : 1) - trips(x) - (lonely(x.node) + fit(x.node).bad) * e.cost * c.cost * tall(x) - fit(x.node).price
      let best = null as Site | null, top = -1e18
      const look = (x: typeof spots[0], plots: number[] | null, roomy = 0) => {
        if (!plots) return
        const high = tall(x), size = k === PARK ? this.lawn(plots.reduce((s, q) => s + m.area[q], 0), level) : c.size * high, scale = size / c.size, cap = this.room(k, size), land = founding ? 0 : plots.reduce((s, q) => s + sim.worth(q) * 1.1, 0), price = land + e.cost * c.cost * scale * (founding ? 1 : sim.publicPrice) + (founding ? 0 : this.dig(plots)) + way(x.node, high).price + fit(x.node).price
        // those who live or work there have to move
        const moved = plots.reduce((s, q) => s + sim.count(q), 0), score = value(x, cap) - (price - fit(x.node).price) - moved * 40000 + roomy * e.cost * c.cost * scale
        if (score > top) { top = score; best = { what: 'new', name: e.names[level] + (high > 1 ? `, ${high === 2 ? 'twice' : 'three times'} as high` : ''), want: teaches(k) ? x.want : undefined, mark: -1, links: way(x.node, high).links, pipe: Math.round(fit(x.node).pipe), level, plots, node: x.node, size, land, price, gain: Math.round(Math.min(x.gain, cap)), harm: Math.max(0, -x.stir * effect / e.weight / Math.max(1, x.gain)), near: x.near, effect, monthly: e.cost * c.cost * scale * sim.publicPrice * UPKEEP + (e.staff * c.staff * sim.meanWageNow + e.running * c.running * sim.level) * this.expect * cap / 1000 } }
      }
      const good = spots.filter(x => this.permitted(x.node, k, level)).sort((a, b) => value(b) - value(a))
      // rather a little cramped in the right place than spacious in the wrong one
      const area = e.wide[level], works = k >= WATER && k < SECONDARY, lots = (count: number, from: typeof spots, least: boolean) => { for (const x of from) for (const p of this.nodePlots[x.node]) look(x, this.lot(p, count, least ? this.least(area, x.node, k) : 0, works), SPACE * count / e.plots[level]) }
      // works people would rather not see need a lorry's way to the street, not a place at it
      if (area && remote(k)) for (let i = 0; !best && i < good.length; i += 12) for (const x of good.slice(i, i + 12)) for (const p of this.sites(area, x.node, true, founding)) look(x, [p], ROOMY)
      if (area && !best) {
        lots(e.plots[level], good.slice(0, 16), true)
        const large = (from: typeof spots) => { /* a pocket park needs no site of its own */ if (k !== PARK || level) for (const x of from) for (const p of this.sites(area, x.node)) look(x, [p], ROOMY) }
        large([...good.slice(0, 16), ...good.filter((x, i) => i > 15 && wide.includes(x.node)).slice(0, 12)])
        // rather further away than on too little land
        for (let i = 16; !best && i < good.length; i += 8) { lots(e.plots[level], good.slice(i, i + 8), true); large(good.slice(i, i + 8)) }
      }
      // no city can do without the essential ones, and the founders had to find room for theirs, however cramped
      if (!area || !best && !out.length && level === levels[levels.length - 1] && (founding || k < ESSENTIAL && levels.includes(0))) for (let count = e.plots[level]; count > 0; count >>= 1) lots(count, good.slice(0, 16), false)
      if (best) out.push(best)
    }
    return out
  }

  /** carries out a site; the first ones come with the city */
  /** `fund`: how much of the savings may be used, for whatever the purse cannot pay; a loan covers the rest */
  build(k: number, s: Site, free = false, fund = 0, credit = this.credit(k)) {
    const { sim } = this, { month } = sim
    if (!free) { const x = Math.min(fund, sim.fund, Math.max(0, s.price - Math.max(0, sim.free - .3 * sim.cityIncome))); sim.fund -= x; sim.cityCash += x; sim.bank.borrow(Math.min(credit, s.price + .3 * sim.cityIncome - sim.free)); sim.cityCash -= s.price; sim.pool += s.price - s.land; sim.accounts.add(inCharge(k), s.what === 'patch' || s.what === 'renew' || s.what === 'cleaner' ? RENEWALS : BUILDING, -s.price) }
    this.raiseUp(k, s, free)
  }
  /** the works themselves, once they are paid for */
  private raiseUp(k: number, s: Site, free: boolean) {
    const { sim } = this, { month } = sim
    if (s.parts) { for (const x of s.parts) this.raiseUp(k, x, free); return }
    if (s.what === 'bridge' || s.what === 'tunnel') { this.spans.push({ crossing: sim.map.crossing[s.links![0]], opens: month + (s.what === 'tunnel' ? 36 : 24) }); return }
    if (s.what === 'widen') { for (const e of s.links!) sim.broaden(e); return }
    if (s.what === 'line') { sim.buses.open(s.bus!.stops, month + 6, s.bus!.every); return }
    if (s.what === 'depot') sim.buses.open(s.bus!.stops, month + BUILD_MONTHS, s.bus!.every)
    const f = s.of
    if (f && s.what === 'rebuild') {
      // it goes on working next to the building site, in the old rooms and then in the new ones
      const more = s.plots.filter(p => !f.plots.includes(p))
      for (const e of s.links ?? []) sim.broaden(e)
      for (const p of more) sim.buyPlot(p, s.land / more.length)
      f.plots = more.length ? this.unite([...f.plots, ...more]) : f.plots
      for (const p of f.plots) { sim.early.delete(p); sim.bPub[p] = k + 1; sim.bCls[p] = -1; sim.setOwner(p, -1); sim.woods[p] = 0; sim.bBusy[p] = 0 }
      f.level = s.level; f.size = s.size; f.steps = 0; f.renewed = month; f.works = month + BUILD_MONTHS; f.ask = month + 36
      for (const g of s.gone ?? []) g.closes = f.works
      // other plans for the old building make no sense any more
      this.proposals = this.proposals.filter(p => !p.sites.some(x => x.of === f || s.gone?.includes(x.of!)))
      return
    }
    if (f) {
      f.works = month + WORKS_MONTHS
      const more = s.plots.filter(p => !f.plots.includes(p))
      for (const p of more) { sim.buyPlot(p, s.land / more.length); sim.bPub[p] = k + 1; sim.bCls[p] = -1; sim.setOwner(p, -1); sim.bBusy[p] = 0 }
      if (more.length) f.plots = [...f.plots, ...more]
      if (s.what === 'extend') { f.size += s.size; f.steps++ }
      // repairs make it work again however long it was neglected, or the money would be wasted
      else if (s.what === 'patch') f.renewed = Math.max(f.renewed, month - Math.round(this.life(f) * 14.4)) + (this.life(f) * .2 * 12 | 0)
      else { f.level = s.level; f.renewed = month }
      f.ask = s.what === 'extend' ? f.ask : month + 36
      return
    }
    // the streets that lead there are ready before it opens
    if (!free && (s.what === 'new' || s.what === 'replace')) for (const e of s.links ?? []) sim.broaden(e)
    for (const p of s.plots) this.bought.delete(p)
    if (free) { for (const p of s.plots) { if (sim.bCls[p] >= 0) sim.demolish(p); if (sim.map.site[p]) sim.gather(p, 0) } }
    else for (const p of s.plots) sim.buyPlot(p, s.land / s.plots.length)
    const plots = free || k === PARK ? s.plots : this.unite(s.plots)
    for (const p of plots) { sim.early.delete(p); sim.bPub[p] = k + 1; sim.bCls[p] = -1; sim.setOwner(p, -1); if (k !== PARK) sim.woods[p] = 0; sim.bBusy[p] = free ? 0 : 1 }
    // what the founders left is already up to fifteen years old
    const opens = free ? 0 : month + BUILD_MONTHS + (s.mark >= 0 ? 12 : 0)
    const made: Facility = { kind: k, level: s.level, plots, node: s.node, size: s.size, firm: -1, opens, load: 0, quality: free ? 1 : 0, renewed: free ? -new Rng(sim.o.seed, s.node, k, 83).int(180) : opens, works: 0, steps: 0, mark: s.mark, ask: 0, closes: 0, ...s.walk && { walk: s.walk, along: s.along } }
    this.list.push(made)
    if (s.route) sim.buses.changes.push({ line: s.route.line, stops: s.route.stops, month: opens })
    for (const g of s.gone ?? []) g.closes = opens
    if (free) this.staffed(made)
  }
  /** the department a public employer belongs to; administration is part of finance */
  payer(firm: number) { const f = this.list.find(x => x.firm === firm); return f ? inCharge(f.kind) : firm === this.social ? SOCIAL : firm === this.planners ? PLANNING : FINANCE }

  /** a proposed site as it is by now: prices move, and nothing is left of it if someone started building there or the rules changed */
  today(k: number, s: Site): Site | undefined {
    const { sim } = this, taken = () => s.plots.some(q => sim.underway(q) || sim.bPub[q] || !sim.ready[q])
    if (s.parts) {
      // what is still possible of them
      const left = s.parts.flatMap(x => x.of && (!this.list.includes(x.of) || x.of.closes || x.of.works > sim.month) ? [] : this.today(k, x) ?? [])
      return left.length > 1 ? this.together(k, left) : left[0]
    }
    if (s.what === 'rebuild') return this.list.includes(s.of!) && !s.of!.closes && s.of!.works <= sim.month && s.of!.level === s.level - 1 && !s.gone?.some(g => g.closes || !this.list.includes(g)) ? this.inPlace(s.of!, s.gone) : undefined
    if (s.what === 'new' || s.what === 'replace') {
      if (taken() || s.mark < 0 && !this.permitted(s.node, k, s.level) || s.gone?.some(g => g.closes || !this.list.includes(g))) return
      const land = s.plots.reduce((a, q) => a + sim.worth(q) * 1.1, 0), way = s.mark < 0 ? this.approach(k, s.level, s.size, s.node) : { links: [], price: 0 }
      // the line may be gone by now, or take another way
      const route = s.route && sim.buses.lines.some(l => l.id === s.route!.line && l.stops.join() === s.route!.was.join()) && !sim.buses.changes.some(c => c.line === s.route!.line) ? s.route : undefined
      const plain = s.route && !route ? { name: s.route.plain, monthly: s.monthly - s.route.buses * this.busCost() } : {}
      return { ...s, ...plain, route, land, links: way.links, price: (route ? this.routePrice(route) : 0) + way.price + (s.mark < 0 ? this.suits(k)(s.node, s.level).price : 0) + (s.mark < 0 ? spec(k).cost * CLASSES[s.level].cost * s.size / CLASSES[s.level].size * sim.publicPrice : this.landmarkPrice(s.mark)) + land + this.dig(s.plots) }
    }
    if (s.what === 'cleaner' && s.level !== s.of!.level + 1) return
    if (s.what === 'extend' && k === PARK) { const x = this.list.includes(s.of!) && s.of!.works <= sim.month ? this.annex(s.of!, s.plots.filter(p => !s.of!.plots.includes(p))) : undefined; return x && { ...x, gain: s.gain } }
    if (s.what === 'depot') return taken() ? undefined : this.depotSite(s.bus!, s.plots)
    return s.what === 'line' ? this.lineSite(s.bus!) : s.of ? this.site(s.of, s.what) : s
  }
  /** choice: index of a site, or later */
  answer(id: number, choice: number | 'later', save = false) {
    // no proposal: stop saving
    if (id < 0) { this.goals.shift(); this.mark(); return true }
    const p = this.proposals.find(x => x.id === id), { sim } = this
    if (!p) return false
    const drop = () => { this.proposals = this.proposals.filter(x => x !== p); this.mark() }
    if (choice === 'later') { const f = p.sites[0].of; if (p.topic === 'replace') { drop(); return true } if ((p.topic === 'renew' || p.topic === 'better') && f) f.ask = sim.month + 24; else if (p.kind !== PARK || !this.proposals.some(x => x !== p && x.kind === PARK && x.topic === 'build')) this.retry[p.kind] = sim.month + (p.kind === BUS ? 60 : 24); drop(); return true }
    let s = p.sites[choice]
    if (!s) return false
    if (save && this.goals.length - (p.late ? 1 : 0) >= GOALS) return false
    // one remedy at a time: the other proposal for this service was made without knowing of it
    const rest = () => {
      if (p.kind < ESSENTIAL && p.topic !== 'renew') this.proposals = this.proposals.filter(x => x.kind !== p.kind || x.topic === 'renew')
      // this one comes in place of what would have come too late
      if (p.late) for (const g of this.goals.filter(g => g.kind === p.kind)) this.forget(g)
      this.mark() }
    if (save) { rest(); this.saveFor(p.kind, s); drop(); if (p.topic === 'build') this.retry[p.kind] = sim.month + 24; else if (s.of) s.of.ask = sim.month + 60; return true }
    const now = this.today(p.kind, s)
    if (!now) { drop(); return false }
    s = now
    const fund = this.fundFor(p, s)
    if (s.price > sim.free + this.credit(p.kind, this.dire(p)) + fund) return false
    this.build(p.kind, s, false, fund, this.credit(p.kind, this.dire(p)))
    if (p.kind === this.pressing.kind) this.pressing.until = 0
    const f = s.of
    this.log.push({ month: sim.month, text: s.what === 'new' || s.what === 'replace' || s.what === 'rebuild' ? `${s.name} approved` : f ? `${this.nameOf(f)}: ${{ extend: 'extension', patch: 'repairs', renew: 'renewal', cleaner: 'renewal' }[s.what as string]} approved` : `${s.lane ? 'Bus lane' : s.what === 'widen' ? 'Wider street' : s.name} approved` }); drop(); rest()
    if (p.kind === BUS && p.topic === 'build') this.retry[BUS] = sim.month + (s.what === 'depot' ? 30 : 18)
    if (s.what === 'widen') this.retry[STREET] = sim.month + (p.far > p.pop * JAM ? 4 : 12)
    return true
  }
  /** a green corner too small to be a park, close to another one: once it is worn, it is not worth renewing */
  scrap(f: Facility) { return f.kind === PARK && !f.level && !f.walk && f.plots.reduce((s, p) => s + this.sim.map.area[p], 0) < SCRAPPY && this.list.some(g => g !== f && g.kind === PARK && !g.closes && g.opens <= this.sim.month && this.distance(PARK, f.node, g.node) < INSTEAD) }
  /** closes what is half empty, or a pocket park next to a larger one, if the others have room and hardly anybody ends up farther from the service: one of each kind every three months */
  trim() {
    const { sim } = this, { month } = sim, N = sim.map.nodes
    if (!sim.o.merge) return
    for (let k = 0; k <= UNIVERSITY; k++) {
      const who = this.users[k], pop = who.reduce((s, x) => s + x, 0)
      const all = this.list.filter(f => f.kind === k && f.opens <= month && !f.closes)
      if (all.length < 2) continue
      let now: number | undefined
      const room = all.reduce((s, f) => s + this.room(k, f.size), 0), use = (f: Facility) => f.load / this.room(k, f.size)
      for (const f of all.filter(f => month - f.opens > 36 && f.works <= month && (k === PARK ? !f.level && !f.walk : use(f) < HALF_EMPTY) && !this.spoken(f)).sort((a, b) => use(a) - use(b))) {
        if (this.age(f) >= this.life(f) * DUE && this.scrap(f)) { this.close(f); break }
        if (room - this.room(k, f.size) < this.soon(k, pop) + pop * .1) continue
        let worse = 0
        for (let n = 0; n < N; n++) if (who[n]) {
          const d = this.fade(k, this.away(k, f, n))
          if (d > .05 && this.reachBy(k, all, n, f) < Math.min(.75, d - .05)) worse += who[n]
        }
        if (worse > Math.max(100 * share(k), pop * .002)) continue
        // those next to it may be full, however much room there is elsewhere
        now ??= this.serves(k, all)
        if (this.serves(k, all.filter(g => g !== f)) < now - MISSED) continue
        this.close(f); break
      }
    }
  }
  /** how well a junction could be served by the nearest of some facilities, but for one */
  reachBy(k: number, some: Facility[], n: number, but?: Facility) { let q = 0; for (const f of some) if (f !== but) { q = Math.max(q, this.fade(k, this.away(k, f, n))); if (q === 1) break } return q }
  /** a city in debt gives up what it no longer needs since people left: the emptiest facility of a kind the others can stand in for */
  shed() {
    const { sim } = this
    if (sim.cityCash >= 0 && !sim.bank.late && sim.month >= sim.bank.barred || sim.month % 6) return
    for (let k = 0; k < ESSENTIAL; k++) {
      const pop = this.users[k].reduce((s, x) => s + x, 0)
      const all = this.list.filter(f => f.kind === k && f.opens <= sim.month).sort((a, b) => a.load / a.size - b.load / b.size), f = all[0]
      if (all.length < 2 || all.some(x => x.closes) || all.reduce((s, x) => s + this.room(k, x.size), 0) - this.room(k, f.size) < pop * 1.3) continue
      this.close(f)
      return
    }
  }
  /** closes a facility and sells its land to outside investors */
  close(f: Facility) {
    const { sim } = this
    if (f.firm >= 0) sim.closeFirm(f.firm)
    for (const p of f.plots) { const v = this.price(p); sim.bPub[p] = 0; sim.bBusy[p] = 0; sim.bLand[p] = v; sim.cityCash += v; sim.fromOutside(v); sim.accounts.add(inCharge(f.kind), INCOME, v) }
    this.list = this.list.filter(x => x !== f)
    this.proposals = this.proposals.filter(p => !p.sites.some(s => s.of === f || s.gone?.includes(f)))
    this.log.push({ month: sim.month, text: `${this.nameOf(f)} closed, its land sold` })
  }
  /** what a m² of a plot of the city's would fetch: the usual price around it */
  ground(p: number) {
    const { sim } = this, { map: m } = sim, n = m.pnode[p], near = [n]
    for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) near.push(m.from[m.inLink[j]])
    let v = 0, a = 0
    for (const k of near) for (const q of this.nodePlots[k]) if (sim.ready[q] && !sim.bPub[q] && !m.site[q] && !this.bought.has(q)) { v += sim.bLand[q]; a += m.area[q] }
    return a ? v / a : 0
  }
  /** the same for all of it; a large plot becomes open land again */
  price(p: number) { return this.ground(p) * this.sim.map.area[p] * (this.sim.map.site[p] ? SET_ASIDE : 1) }
  /** makes one large plot of those side by side along a street; returns what is left of them */
  unite(plots: number[]) {
    const { sim } = this, left = [...plots]
    for (let again = true; again;) {
      again = false
      for (const p of left) { const q = left.find(q => q !== p && sim.joins(p, q)); if (q !== undefined && sim.absorb(p, q, 0)) { left.splice(left.indexOf(q), 1); again = true; break } }
    }
    return left
  }
  /** how much a facility pollutes, on the scale of the zones: 2 like a factory, 1 like a workshop. The cleanest class of plants counts as 1. */
  fumes(k: number, level: number) { return spec(k).effect > -.2 ? 0 : level < 2 ? 2 : 1 }
  /** The city keeps to its own zones. What is allowed nowhere has to go to the outskirts, for no city can do without. */
  permitted(node: number, k: number, level: number) {
    const { sim } = this, { policy: P } = sim, x = this.fumes(k, level)
    return sim.allows(node, x) || x > Math.max(P.fumesCentre, P.fumesInner, P.fumesOuter) && sim.zone(node) === 2
  }
  /** a larger facility in place of several small ones, if that saves enough in running costs, repairs, land and trouble for the neighbours within fifteen years, and leaves hardly anybody far from the service */
  larger(k: number): Site | undefined {
    const { sim } = this, { month } = sim, N = sim.map.nodes, e = KINDS[k], who = this.users[k], high = teaches(k) ? STOREYS : 1
    if (!sim.o.merge || k >= ESSENTIAL && !teaches(k) || month < 60 || this.list.some(f => f.kind === k && f.closes)) return
    const all = this.list.filter(f => f.kind === k && f.opens <= month && f.works <= month), worn = (f: Facility) => this.age(f) / this.life(f)
    let best: Site | null = null, most = 0, pop = 0
    for (let n = 0; n < N; n++) pop += who[n]
    for (const level of [1, 2]) {
      const c = CLASSES[level], small = all.filter(f => f.level < level && f.size < c.size).sort((a, b) => worn(b) - worn(a)), first = small[0]
      if (small.length < 2) continue
      // the most worn one, and its nearest neighbours as long as there is room for everybody
      const gone: Facility[] = []
      let load = 0
      for (const f of small.sort((a, b) => this.distance(k, first.node, a.node) - this.distance(k, first.node, b.node))) if (gone.length < (high > 1 ? 10 : 5) && (load + f.load) * 1.15 < this.room(k, c.size * high)) { gone.push(f); load += f.load }
      if (gone.length < 2) continue
      // on a site of its own, or where one of them stands
      const found = this.search(k, [level], month + level, false, gone, load * 1.15)
      for (const f of gone) if (f.level === level - 1) { const x = this.inPlace(f, gone.filter(g => g !== f)); if (x) found.push(x) }
      for (const s of found) {
        if (this.room(k, s.size) < load * 1.05) continue
        const stay = all.filter(f => !gone.includes(f)), reach = (list: Place[], n: number) => list.reduce((q, f) => Math.max(q, this.fade(k, this.away(k, f, n))), 0)
        let worse = 0
        for (let n = 0; n < N; n++) if (who[n]) { const then = reach([...stay, s], n); if (then < .75 && then < reach(all, n) - .05) worse += who[n] }
        if (worse > pop * .01) continue
        const run = (l: number) => (e.staff * CLASSES[l].staff * sim.meanWageNow + e.running * CLASSES[l].running * sim.level) * this.expect / 1000
        const saved = gone.reduce((x, f) => x + f.load * run(f.level) * 180 + this.value(f) * (.65 * Math.min(1, worn(f)) + UPKEEP * 180) + (f === s.of ? 0 : f.plots.reduce((v, p) => v + this.price(p), 0)) + this.trouble(k, f), 0)
        const spent = s.price + load * run(level) * 180 + s.price * UPKEEP * 180 + this.trouble(k, s), gain = saved - spent
        if (gain > most) { most = gain; best = s.of ? s : { ...s, what: 'replace', gone, name: `${s.name} instead of ${gone.length} smaller ones` } }
      }
    }
    return best ?? undefined
  }
  gather(k: number) {
    if (this.list.some(f => f.kind === k && f.opens > this.sim.month) || this.proposals.some(p => p.kind === k) || this.saves(k)) return
    const x = this.larger(k)
    if (x) this.offer({ id: this.nextId++, kind: k, topic: 'replace', state: 1, month: this.sim.month, far: 0, pop: Math.round(x.gone!.reduce((s, f) => s + f.load, x.of?.load ?? 0)), cap: this.room(k, x.size), sites: [x], pick: 0 })
  }
  /** a jam that keeps people from work, and police and firefighters from them: it can empty a city within two years */
  jammed(p: Proposal) { return (p.kind === STREET || p.kind === CROSSING) && p.far > p.pop * JAM }
  /** what banks lend for a project: most for essential services, less for streets and bridges, nothing for parks and landmarks */
  credit(kind: number, dire = false) { return luxury(kind) ? 0 : this.sim.bank.limit(kind < ESSENTIAL || dire, dire) }
  /** what the ministers spent on urgent matters in a year, and on what */
  rushed = { year: -1, spent: 0, names: [] as string[] }
  /** between two budget days the ministers deal with what is urgent, up to the cap in the budget: as they recommend, or something cheaper. What exceeds it waits. */
  rush() {
    const { sim } = this, year = sim.month / 12 | 0, cap = (sim.policy.urgent ?? 0) * 12 * sim.cityIncome
    // the budget day itself comes before anything else in the year
    if (sim.month < 1 || cap <= 0) return
    if (this.rushed.year !== year) this.rushed = { year, spent: 0, names: [] }
    for (const p of this.proposals.filter(p => this.dire(p)).sort((a, b) => +this.jammed(b) - +this.jammed(a) || +!!a.sites[a.pick].parts - +!!b.sites[b.pick].parts)) {
      const cheaper = p.sites.map((_, i) => i).filter(i => i !== p.pick && p.sites[i].price < p.sites[p.pick].price && (i || !p.sites[p.pick].parts)).sort((a, b) => p.sites[b].price - p.sites[a].price)
      for (const i of [p.pick, ...cheaper]) {
        const s = this.today(p.kind, p.sites[i])
        if (!s || this.rushed.spent + s.price > cap || !this.answer(p.id, i)) continue
        this.rushed.spent += s.price; this.rushed.names.push(s.name)
        break
      }
    }
  }
  /** without an answer the executive decides by itself, within the budget: what it recommends, or else something cheaper */
  decide() {
    this.shed(); this.mark(); this.secure(); this.reach(); this.mark(); this.tidy()
    const { sim } = this, { policy: P } = sim
    this.upkeep()
    if (P.renew) for (const p of this.proposals.filter(x => x.topic === 'renew' && P.amounts?.[inCharge(x.kind)] == null)) {
      // a larger building is for the mayor to decide
      const i = P.wait || p.sites[p.pick].what !== 'rebuild' ? [p.pick, 1].find(i => p.sites[i].price < sim.free - sim.cityIncome + this.fundFor(p, p.sites[i])) : undefined
      if (i !== undefined) this.answer(p.id, i)
    }
    if (!P.wait) this.rush()
    // an offer nobody could pay for goes out of date
    if (!P.wait) { this.proposals = this.proposals.filter(p => sim.month - p.month < (p.topic === 'replace' ? 36 : 12) || p.sites.some(s => s.price <= sim.free + this.credit(p.kind, this.dire(p)) + this.fundFor(p, s))); return }
    // several buildings of one kind take what the single ones of the others leave
    for (const p of [...this.proposals].sort((a, b) => +luxury(a.kind) - +luxury(b.kind) || +!!a.sites[a.pick].parts - +!!b.sites[b.pick].parts)) {
      if (sim.month - p.month < P.wait) continue
      const reserve = sim.free - (p.topic === 'replace' ? .4 : !luxury(p.kind) ? .7 : p.kind === PARK ? PARK_SPARE : 2) * sim.cityIncome - (p.kind !== LANDMARK ? 0 : sim.saving)
      let i = p.pick
      // it settles for something smaller only where people already go without, or the roof is coming down; otherwise it saves up
      const urgent = p.topic === 'replace' ? false : p.topic === 'renew' ? p.state < .8 : p.kind < PARK && (p.far > p.pop * (sim.o.fair ? .05 : .15) || p.pop > p.cap)
      // waiting for the money would cost it the residents who pay for it
      // a jam at a bridge keeps the whole city from work within months
      // left to itself it borrows for renewals before a service fails, but saves up for new buildings
      const jam = this.jammed(p), dire = this.dire(p)
      const spare = jam ? sim.free + Math.min(this.credit(p.kind, true), JAM_LOAN * sim.cityIncome) : dire ? sim.free - .1 * sim.cityIncome + (p.topic === 'renew' ? this.credit(p.kind, true) : 0) : reserve + (p.kind < ESSENTIAL && p.topic !== 'replace' ? clamp(INVEST * sim.cityIncome - sim.bank.debt, 0, this.credit(p.kind)) : 0)
      const fits = (i: number) => p.sites[i].price <= spare + this.fundFor(p, p.sites[i])
      // of what is cheaper, rather what brings most
      if (p.kind < ESSENTIAL && p.topic === 'build') { if (!fits(i)) i = urgent ? p.sites.map((_, k) => k).filter(k => p.sites[k].price < p.sites[p.pick].price && fits(k)).sort((a, b) => p.sites[b].price - p.sites[a].price)[0] ?? -1 : -1 }
      // a plain renewal in time is better than a larger building too late
      else if (p.topic === 'renew') i = [i, 1, ...urgent ? [0] : []].find(fits) ?? -1
      else while (i >= 0 && !fits(i)) i = urgent || p.kind >= PARK ? i - 1 : -1
      if (i >= 0) this.answer(p.id, i)
      // a good investment it cannot pay for yet becomes what it saves for
      else if (p.topic === 'replace') this.answer(p.id, this.goal ? 'later' : 0, !this.goal)
      else if (useful(p.kind) && p.topic === 'build') { this.answer(p.id, this.goal ? 'later' : p.pick, !this.goal); this.retry[p.kind] = sim.month + 12 }
      else {
        if (dire && !jam && (this.pressing.until <= sim.month || p.kind === this.pressing.kind || KINDS[p.kind].weight > KINDS[this.pressing.kind].weight)) this.pressing = { kind: p.kind, price: Math.min(...p.sites.filter(s => s.what !== 'replace').map(s => s.price)), until: sim.month + 12 }
        const f = p.sites[0].of; this.answer(p.id, 'later'); if ((p.topic === 'renew' || p.topic === 'better') && f) f.ask = sim.month + (p.topic === 'renew' ? 6 : 12); else this.retry[p.kind] = sim.month + (urgent || p.kind === STREET || p.kind === CROSSING ? 3 : 12)
      }
    }
  }
}
