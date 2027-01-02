import { Accounts, BUILDING, CULTURE, DEPARTMENTS, EDUCATION, FINANCE, INCOME, PLANNING, REPAID, REPAIRS, RUNNING, SOCIAL, STAFF, SUPPORT, TRANSPORT } from './accounts.ts'
import { Rng, hash, unit as h01 } from './rng.ts'
import { CityMap, extent, BLOCK, ENOUGH, TILE, type Holding, type Lot } from './map.ts'
import { broad, HALF, LATER, lineOf, WIDENINGS, type Branch } from './streets.ts'
import { hidden, lot, odd, stretch, messy } from './parcels.ts'
import { area as extentOf, hollow, STEPPED, type Piece } from './blocks.ts'
import { Bank, BRIDGE } from './bank.ts'
import type { Ground } from './ground.ts'
import { Crime } from './crime.ts'
import { Air } from './air.ts'
import { BEAR, TUNE } from './junctions.ts'
import { Traffic } from './traffic.ts'
import { Buses } from './buses.ts'
import { Bikes } from './bikes.ts'
import { PARK as COMMON, GROUNDWORK, STREET_COST, Services, KINDS, ESSENTIAL, LANDMARKS, SCHOOL, HOSPITAL, SECONDARY, VOCATIONAL, UNIVERSITY } from './services.ts'

/** share of a new street its neighbours pay, if their land is worth it; share of the land kept ready to build on */
const CHARGE = .75, SPARE = .12

export interface Policy {
  /** if the player decides on the budget day (`wait` 0): share of a year's income the ministers may spend on urgent matters in between */ urgent?: number
  /** money a month for the staff, energy and repairs of each department, Transport's streets included, as the budget says; null: what it needs, as far as the money lasts */ amounts?: (number | null)[]
  incomeTax: number; landTax: number; maxCoverage: number
  /** height limit in the centre, the inner ring and the outskirts; the rings grow with the city */
  floorsCentre: number; floorsInner: number; floorsOuter: number
  /** who may move in there: 0 homes, shops, offices and research, 1 workshops too, 2 factories too */
  fumesCentre: number; fumesInner: number; fumesOuter: number
  /** share of tax income spent on streets */
  streets: number
  /** share of the city's income set aside each month for large projects and for services that cannot wait */
  save: number
  /** monthly charge per car commuter */
  carTax: number
  /** what a bus pass costs a month, and how often buses run, 1 = as usual */
  fare: number; bus: number
  /** staffing of administration and of each public service, 1 = usual level */
  services: number; police: number; fire: number; school: number; secondary: number; vocational: number; university: number; hospital: number; water: number; power: number; waste: number; sewage: number; park: number
  /** true: worn facilities are renewed without asking while the reserve allows it */
  renew: boolean
  /** charge per hotel guest and night */
  touristTax: number
  /** months the executive waits for your answer to a proposal before deciding itself; 0: it never decides */
  wait: number
  /** monthly amounts: unemployment support, and what the city adds to every pension */
  support: number; pension: number
  /** share of a full wage per job lost beyond 4% unemployment that goes into extra street works */
  works: number
  /** the city buys land by itself while a tile pays for itself within this many years; 0: only on request */
  expand: number
  /** share the city pays: of childcare fees, and of training for people without work */
  childcare: number; retrain: number
  /** retirement age in years */
  retire: number
}
export interface World { exportPrice: number; interest: number }
export interface Options { seed: number; people: number; side: number; days: 3 | 7; samples: number; rentSpeed: number; wageSpeed: number
  /** 1: households weigh what owning a car costs; 0: they count only what each trip costs */
  carCost: number
  /** 1: hiring and dismissing cost money; 0: free */
  staffCost: number
  /** 1: owners differ in how fast they react and how far they extrapolate; 0: all alike */
  temper: number
  /** 1: jobs need trades; 0: anyone can do any job */
  trades: number
  /** each 1 or 0: owners ride out slumps; they invest in technology; people without work found firms; firms buy from each other in the city */
  patience: number; invest: number; startups: number; local: number
  /** each 1 or 0: public costs follow local wages; facilities wear out; the city may build parks and landmarks */
  inflation: number; ageing: number; luxury: number
  /** each 1 or 0: traffic noise bothers homes and passers-by draw shops; firms do better near other firms; new services go where people are under-served */
  noise: number; cluster: number; fair: number
  /** 1: people expect better services as wages and the city's reserve grow */
  rising: number
  /** 1: developers expect rents to follow the vacancy they see coming; 0: they trust today's rent */
  foresight: number
  /** 1: job seekers from elsewhere also hold wages down; 0: only local unemployed */
  openLabour: number
  /** city reserve per resident at the start */
  purse: number
  /** how many founders and newcomers try their luck each month */
  drive: number
  /** 1: people's tastes differ as widely as TASTES says; 0: all alike */
  tastes: number
  /** 1: people whom the city suits are more likely to move there */
  pull: number
  /** chance that a child takes a taste from one of its parents instead of forming its own */
  inherit: number
  /** 1: developers may buy the plots next door and merge them, and some export firms are factories that need large halls; 0: neither */
  merge: number
  /** 1: the city may run buses */
  buses: number
  /** land tiles per side at the start; 0: the whole map */
  tiles: number }

export const defaultOptions = (): Options =>
  ({ seed: 1, people: 10000, side: 18, days: 7, samples: 40, rentSpeed: 1, wageSpeed: 1, carCost: 1, staffCost: 1, temper: 1, trades: 1, patience: 1, invest: 1, startups: 1, local: 1, inflation: 1, noise: 1, cluster: 1, fair: 1, rising: 1, ageing: 1, luxury: 1, foresight: 1, openLabour: 1, purse: 5000, drive: 2, tastes: 1, pull: 1, inherit: .6, merge: 1, buses: 1, tiles: 0 })

export const defaultPolicy = (): Policy =>
  ({ incomeTax: .19, landTax: .01, maxCoverage: .55, floorsCentre: 20, floorsInner: 8, floorsOuter: 20, fumesCentre: 0, fumesInner: 1, fumesOuter: 2, streets: .15, save: .08, carTax: 0, fare: 30, bus: 1, services: 1, police: 1, fire: 1, school: 1, secondary: 1, vocational: 1, university: 1, hospital: 1, water: 1, power: 1, waste: 1, sewage: 1, park: 1, renew: true, urgent: .05, touristTax: 0, wait: 6, support: 1300, pension: 0, retire: 65, childcare: 0, retrain: 0, works: 0, expand: 0 })

/** What people differ in. Everyone has a number from 0 to 1 for each: how much they care. */
export const TASTES = ['quiet', 'green', 'space', 'lively', 'near', 'feet', 'public', 'venture', 'bold'] as const
const QUIET = 0, GREEN = 1, SPACE = 2, LIVELY = 3, NEAR = 4, FEET = 5, PUBLIC = 6, VENTURE = 7, BOLD = 8, WANTS = TASTES.length
/** from which number on somebody counts as caring a lot, and below which as caring little */
export const KEEN = 2 / 3, COOL = 1 / 3
/** noise and evenings out nearby in the average city elsewhere */
const ELSE_LOUD = .05, ELSE_DINE = 2

export const EXPORT = 0, SHOP = 1, BUILD = 2, CITY = 3, FOOD = 4, CARE = 5, LAB = 6, HOTEL = 7, OFFICE = 8, SECTORS = 9
/** firms whose customers have to find them: not in a courtyard behind other houses */
const VISITED = new Set([SHOP, FOOD, CARE, HOTEL])
export const TRADES = ['no trade', 'technician', 'nurse', 'teacher', 'builder', 'researcher', 'lawyer']
/** share of residents with each trade at the start, and how often a job in it also takes helpers */
const TRADE_SHARE = [.52, .22, .05, .07, .1, .03, .01], HELPERS = [1, .1, .25, .25, .35, .1, .4]
/** what a helper gets done, and earns, compared with someone who learned the trade */
const HELPER_WORTH = .75
/** what each trade earns at the start; supply and demand take over from there */
const START_PAY = [1, 1.05, 1.15, 1.1, 1.03, 1.35, 1.35]
/** months and monthly fee of learning a trade */
const TRAIN_MONTHS = [0, 9, 12, 12, 6, 36, 36], TRAIN_FEE = 900, RESEARCH = 5
export const LAWYER = 6
/** trades that take a university */
const degree = (t: number) => t === RESEARCH || t === LAWYER
/** how much sooner somebody has learned a trade with a good vocational school in reach */
const SCHOOLED = .4
/** how much higher wages are once there is research: against that a town without it is poor, instead of its first university looking like inflation */
const WITH_RESEARCH = 1.15
/** talent a researcher needs, and a lawyer */
const RESEARCH_SKILL = 1.05, LAW_SKILL = 1
/** research firms sell to local firms up to the price of imported know-how, and the rest abroad for less */
const LAB_K = 17500, LAB_ABROAD = .8, LAB_IMPORT = 1.15
/** Offices keep books, insure, plan and advise. They sell to firms in town up to the price of an office elsewhere, and the rest outside for less. How much more than others they gain from firms nearby, and the share of every other firm's overheads that goes to them. */
const OFFICE_K = 14300, OFFICE_OUT = .9, OFFICE_IN = 1.12, MEET = 3, ADVICE = .31
/** Law firms are offices too, but they live from other work: the share of every firm's overheads that goes to them, the fees of residents in court, and the city, which pays for whoever cannot. What is left they sell outside for less, and clients there pay the less the more is offered: they want half as much as the city. How many of those who open an office think of a law firm. */
const LAW_K = 17500, LAW_OUT = .75, LAW_IN = 1.2, LEGAL = .04, LAW_SHARE = .25
/** how much dearer everything a firm pays for gets when courts are as late as can be: it waits for money others owe it */
const OWED = .06
/** What clients outside spend a month on offices here, per resident of a town of TOWN people; larger cities are better known, so it grows faster than they do. The more is offered beyond that, the less they pay. */
const CLIENTS = 300, TOWN = 16000, FAME = .55, GIVE = .3
/** share of every firm's overheads that goes into technical services, and the largest share of goods shops and builders can buy from local producers */
const KNOWHOW = .4, LOCAL_GOODS = .5
/** one step of better technology, months of the wages it saves that it costs, and how fast it goes out of date */
const TECH_STEP = .08, TECH_COST = 26, TECH_FADE = .995
const KIDS_PER_CARER = 5, FOOD_K = 7500, FOOD_IMPORT = .35
/** guest nights per month, supplies per night, what a hotel costs elsewhere, floor space per employee, and what guests spend in town: per night, and on a day trip */
const HOTEL_K = 80, HOTEL_IMPORT = 35, ELSE_NIGHT = 170, HOTEL_AREA = 30, /** staff of the largest hotel; what a house of its own is to guests against rooms among offices; the share of its beds a hotel should fill; months an empty one waits for guests; money to open one */ HOTEL_STAFF = 24, ROOMS = .4, BOOKED = .8, SHUT = 24, OPENING = 150000, /** what a guest night leaves for house and land */ STAY = 45, GUEST_SPEND = 85, TRIP_SPEND = 45
/** street upkeep a month per resident, and per metre of extra lane */
/** What levelling costs homes, commerce and halls, against each other: homes can step down a slope, a hall needs one floor. The wider the building, the higher the bank it has to cut, so the cost per m² grows with its width; LOT is the width in metres where it is as usual. */
const LEVEL = [.7, 1, 1.5], LOT = 20
/** minutes by which the ways of two firms next door to the same road out differ at most */
const DETOUR = 6
/** how many car commuters are in an accident each month on streets as good as usual, how many of those die, and what the others pay for the damage */
const CRASH = 4e-4, FATAL = .02, REPAIR = 4000
const STREET_NEED = 65, LANE_NEED = 8
/** homes, then business premises; the last two are halls */
export const CLASS_AREA = [40, 65, 95, 140, 120, 300, 700, 1600, 4000]
const RES = 4, HALL = 7, CLASSES = 9
/** halls have two floors at most, and cost this share of what other buildings do */
const HALL_FLOORS = 1, HALL_COST = .4
/** Stairs, lifts and walls: every building loses 1 - SHELL of its floors, and on each floor CORE m², more the higher it is. So only a large plot can carry a tall building well. */
const SHELL = .9, CORE = 12, CORE_RISE = 4
/** most plots looked at for one building, what a neighbour asks on top of the value, and the most units in a building */
const JOIN = 7, ASK = 1.1, UNITS = 400
/** where the centre and the inner ring end, as shares of the way to the city's rim */
const CENTRE = .33, INNER = .66
/** factories: share of new export firms, output, returns to scale, floor space and equipment per worker, fixed costs, capital and jobs at the start */
const FACTORY = { share: .25, k: 20400, power: .8, area: 30, equip: 900, fixed: 100000, cash: 1000000, start: 20 }
const WAGE0 = 4000, PENSION = 1800, PENSION_RATE = .08
const CAR = 260
export const MINUTE = 17
/** Owning a car costs CAR a month; each minute a commuter drives one way costs FUEL a month, and a minute saved is worth MINUTE. PARK: minutes to get to the car and to park. JOY: what a car is worth in well-being beyond the way to work, and more of it with children. */
const FUEL = 4, PARK = 5, JOY = .05, KIDS_JOY = .02
const IMPORT = .55, SHOP_K = 13000, EXPORT_K = 12876, BUILD_K = 20700, MATERIAL = .45
/** seconds of a rush hour in which a street can take cars without a queue; share of the rent investors write off where none of the additional cars would get through: firms lose staff and customers, homes only comfort */
const RUSH = 4500, STUCK = [.25, .6]
const OPEX = 3.2, BUILD_COST = 2300, RISK = .03, HEAD_AREA = 18, EQUIP = 400
/** monthly cost of running a firm at all, by sector; without it tiny firms would always win */
/** months of pay lost with every dismissal and every new hire */
const SEVERANCE = 2, HIRING = 1.5
/** price of a new tile: farmland per m2, share of the land value next door and, less so, in the whole city, and the rise with every tile sold */
/** what a metre of street that completes the network is worth to the city, apart from the land it opens */
const LINKED = 2000
/** m² of plots a side street from one street to another has to open so that founders divide a block with it */
const THROUGH = 1800
/** a side street with no more cars a day than this may be given up, if the way round is no longer than so many metres */
const HUSHED = 60, ASIDE = 500
/** a new street that opens hardly any land has to be this many times as short as the way there is */
const ROUND = 3
const FARMLAND = 15, LAND_SHARE = .25, TILE_RISE = 1.04
const FIXED = [11000, 9000, 9000, 0, 4000, 1500, 10000, 4500, 8000], START_SIZE = [14, 8, 10, 10, 6, 4, 6, 6, 8]
/** the average city elsewhere: rent per m2 and minutes to work */
/** What passers-by are worth to premises on the ground floor of a mixed building, to those above, and on average in one with a single use, whose lobby takes up part of the front; and how much of a street's noise reaches homes above shops. */
const STREET = 2, UPSTAIRS = .3, LOBBY = .3, HUSH = .75
const seen = (level: number, floors: number) => level === 2 ? STREET : level ? UPSTAIRS : Math.min(1, UPSTAIRS + (STREET - LOBBY - UPSTAIRS) / floors)
/** what a square metre costs that is turned from homes or offices into shops */
const REFIT = 700
/** cars a day at which a street is two thirds as busy as a street can feel; what that costs residents and brings shops; how much firms gain from others nearby */
const BUSY = 500, PASSERS = .35, BUZZ = .045
export const NOISE = .3
/** what the worst air at home costs in well-being, for the average taste for green, and the air in the average city elsewhere */
export const FUMES = .3
const ELSE_FUMES = .2
/** share of customers, guests and research lost where the air is worst */
const SPOIL = .35
const ELSE_RENT = 18, ELSE_MIN = 22, ELSE_TAX = .19
/** how much more a tile is worth to the city for every further side on which it owns the land already; months it saves at most for a better tile before it takes one it can pay for */
const ROUNDS = .25, PATIENT = 48
/** share of its income a city that pays its bills gains from more land, however much it spends on its services */
const MARGIN = .08
/** months without migration, so the first homes and jobs get filled */
const WARMUP = 12
const BASKETS = 4
/** What households do besides work and school: shopping, seeing friends, eating out, and a museum, a tower or a stadium. Round trips a week; the share of them on a weekday, a Saturday and a Sunday; when they set out on a weekday and at the weekend, within how long, and how long they stay, in seconds. A month stands for one week of trips. */
const OUT = 4, WEEK = [2.7, 1, 1, 1], ON = [[.111, .315, .13], [.08, .35, .25], [.1, .35, .15], [.02, .45, .45]], FROM = [[61000, 34000], [65000, 46000], [65000, 62000], [50000, 36000]], SPAN = [16383, 8191, 8191, 16383], STAY_OUT = [2400, 8400, 6300, 8400]
/** what a person spends in restaurants a month for each time a week they go there; how often a household goes to see one of the city's landmarks, for each there is, and at most */
const MEAL = 250, SIGHT = .12, SIGHTS = .5
/** single bus tickets that cost as much as a monthly pass: as many as it takes to work and back in a month of one week. Pupils pay this part of a pass. */
export const TICKETS = 10, PUPIL = .5
/** how the last household asked about gets there: 0 on foot or by bike, 1 by bus, 2 by car */
let means = 0
const TRY_FLOORS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20], TRY_COVER = [.2, .3, .4, .55, .7]

const f32 = (n: number) => new Float32Array(n), f64 = (n: number) => new Float64Array(n), i32 = (n: number) => new Int32Array(n)
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x

interface Project { /** 1: begun before the building line of its street moved */ early?: number; plot: number; cls: number; units: number; /** premises on the ground floor, below the rest */ shops?: number; shopCls?: number; /** 1: a hotel */ inn?: number; floors: number; cover: number; cost: number; left: number; escrow: number }

export interface Stats {
  month: number; pop: number; households: number; homeless: number; workers: number; unemployment: number
  wage: number; rent: number; rentCentre: number; rentEdge: number; vacancy: number; comVacancy: number; rentShare: number
  land: number; landCentre: number; landEdge: number; price: number; buildPrice: number; homes: number; floorsAvg: number; density: number
  exportFirms: number; shops: number; builders: number; exportJobs: number; opened: number; closed: number
  commute: number; carShare: number; /** share of those at work who take the bus, and who cycle */ busShare: number; bikeShare: number; /** share of households with a car */ carOwners: number; /** plots merged into a neighbour so far; factories */ merged: number; factories: number; moves: number; jobMoves: number; births: number; deaths: number; /** car commuters in an accident, and those of them who died */ accidents: number; /** thefts last month, those solved, and those sentenced but let go for want of a cell; prisoners and cells */ thefts: number; solved: number; released: number; inmates: number; cells: number; /** 1: as many thefts as people are used to */ crime: number; killed: number; arrived: number; left: number; started: number
  cityCash: number; /** set aside for large projects */ fund: number; cityIncome: number; exports: number; imports: number; netOutside: number; wellbeing: number; consumption: number
  decisions: number; options: number; trips: number; ledger: number; fired: number; service: number; unserved: number; restaurants: number; carePlaces: number; stayHome: number; learning: number; trained: number; freeHours: number; careFee: number
  wageTech: number; wageNurse: number; wageTeacher: number; wageBuilder: number; wageOther: number; wageResearch: number; tech: number; invested: number; selfmade: number; labs: number; /** offices, and people working there */ offices: number; officeJobs: number; /** the same for law firms, which count as offices too */ lawFirms: number; lawJobs: number; /** new court cases last month, those heard, those dropped because they took too long, and months from one to the other */ cases: number; heard: number; lapsed: number; courtWait: number; exportShare: number; publicShare: number; localShare: number; openTrade: number; openOther: number; facilities: number; proposals: number; police: number; fire: number; school: number; secondary: number; vocational: number; university: number; hospital: number; water: number; power: number; waste: number; sewage: number; park: number; running: number;
  /** what the city owes banks */ debt: number
  hotels: number; nights: number; guestShare: number; landmarks: number; level: number; provision: number; /** share of the trees of the city's land still standing */ woods: number; expect: number; condition: number; streetQuality: number; lanes: number; bridges: number; /** kilometres of street, share of the land within reach that is taken */ roads: number; filled: number; tunnels: number; tiles: number; tilePrice: number; built: number; cityNet: number
  slowFirms: number; midFirms: number; fastFirms: number; slowLost: number; midLost: number; fastLost: number
}

/** plot `gone` became part of `plot`, whose building fits between the corners `quad` now, and whose land has this border */
export interface Merger { plot: number; gone: number; quad: number[]; border: Float32Array }
/** a building on several plots: those of the neighbours it needs, in the order in which they are added, what they and the open land behind cost, and the land in all if it reaches back into that */
interface Union { plan: Plan; plots: number[]; price: number; deep?: Piece; more?: number; /** land a neighbour sells without the building there: whose, what is left of it, and all the land together */ slice?: { of: number; rest: Piece; all: Piece } }
/** what it costs to have land divided: whoever sells a part has to gain more */
const SURVEY = 8000
/** how far back a plot for a hall may reach, in metres */
const DEEPER = [60, 85, 115]
interface Plan { value: number; cls: number; units: number; shops: number; shopCls: number; floors: number; cover: number; cost: number }

/** a tile is almost as good as the best one if it takes up to this many times as long to pay for itself */
const NEARLY = 1.5
/** the usual depth of a plot in metres, what has to be left behind it to make another, and the most of its ground a building covers when the rest is sold. Further back than FRONT there is only room for a wing, REAR of what fits along the street, unless it is a hall. */
const FRONT = 42, BEHIND = 16, SNUG = .55, REAR = .3
const usable = (deep: number) => deep > FRONT + 4 ? (FRONT + REAR * (deep - FRONT)) / deep : 1
/** what open land costs, against the same area cut into plots with a street in front */
const RAW = .25

/** metres from the centre within which a town by a river has had a bridge from the start */
const HEART = 600
export class Sim {
  o: Options; policy = defaultPolicy(); world: World = { exportPrice: 1, interest: .03 }
  map: CityMap; traffic: Traffic; buses: Buses; bikes: Bikes; month = 0
  // people
  pCap: number; pUid: Int32Array; pAge: Int16Array; pHh: Int32Array; pFirm: Int32Array; pSkill: Float32Array; pNext: Int32Array
  pTaste: Float32Array; pCar: Uint8Array; /** 1: takes the bus to work, cycles there */ pBus: Uint8Array; pBike: Uint8Array; pMin: Float32Array; pTop = 0; pFree: number[] = []
  // households
  hCap: number; hUid: Int32Array; hHead: Int32Array; hSize: Int16Array; hUnit: Int32Array; hCash: Float64Array; hInc: Float32Array
  /** average of the adults */ hTaste: Float32Array; hShop: Int32Array; /** the restaurant it goes to, how often a week, and what it pays for single bus tickets this month */ hDine: Int32Array; hOften: Float32Array; hFare: Float32Array; hLook: Uint8Array; hOut: Int16Array; hDiv: Float64Array; hU: Float32Array
  hMoved: Int32Array; /** 1: owns a car */ hCar: Uint8Array; hWasRent: Float32Array; hWasMin: Float32Array; hWasArea: Float32Array
  hTop = 0; hFree: number[] = []
  heirs = new Map<number, number>()
  // units (homes and business premises)
  uCap: number; uPlot: Int32Array; uCls: Uint8Array; uRent: Float32Array; uHh: Int32Array; uFirm: Int32Array; uEmpty: Int16Array; uTop = 0; uFree: number[] = []
  // plots; one building each
  bBuilt: Int16Array; bFloors: Uint8Array; bCover: Float32Array; bCls: Int8Array; bUnits: Int16Array; /** business premises on the ground floor of a building that is something else above, homes or larger premises: how many, and of what class */ bShops: Int16Array; bShopCls: Int8Array; /** 1: a hotel, for hotels only */ bInn: Uint8Array; bFirst: Int32Array; uNext: Int32Array
  bOwner: Int32Array; bOwnerUid: Int32Array; bDebt: Float64Array; bLand: Float32Array; bBusy: Uint8Array; bIncome: Float32Array; bPub: Uint8Array; /** 1: a minister asked for this land, so nobody may start building; 2: the city has bought it already */ bHeld: Uint8Array
  // firms
  fCap: number; fUid: Int32Array; fSector: Int8Array; fUnit: Int32Array; fNode: Int32Array; fCash: Float64Array; fWage: Float32Array; fA: Float32Array
  fL: Float32Array; fHeads: Int32Array; fTarget: Float32Array; fVac: Int32Array; fPosted: Int32Array; fPrice: Float32Array; fDemand: Float64Array; fServed: Float32Array
  fOwner: Int32Array; fOwnerUid: Int32Array; fBorn: Int32Array; fBad: Int16Array; fProfit: Float32Array; fRent: Float32Array; fTop = 0; fFree: number[] = []; fNoRoom: Int16Array
  /** owner's temperament, -1 sluggish to 1 jumpy; last month's ideal staff and its smoothed monthly change; money spent on hiring and dismissing */
  fMind: Float32Array; fWant: Float32Array; fTrend: Float32Array; fChurn: Float32Array
  // neighbourhood fields per street junction
  rentRes: Float32Array; rentCom: Float32Array; green: Float32Array; reach: Float32Array; access: Float32Array; spendAt: Float64Array
  nearStart!: Int32Array; nearNode!: Int32Array; nearW!: Float32Array; centreDist: Float32Array; /** minutes to the nearest road out of the region */ gate: Float32Array; /** the road out each export firm uses */ fExit: Int32Array
  classFactor = [1.12, 1.03, .97, .92, 1, .95, .88, .55, .5]
  classVac = f64(CLASSES); classStock = f64(CLASSES); classPipe = f64(CLASSES)
  projects: Project[] = []; pool = 0; backlog = 6; buildPrice = 1
  services!: Services; meanWageNow = WAGE0; pSchool!: Float32Array
  /** trade, months of training left and its goal, months without work, 1 while staying home with a child, childcare centre of a small child */
  pTrade!: Uint8Array; pTrain!: Uint8Array; pGoal!: Uint8Array; pIdle!: Uint8Array; pStay!: Uint8Array; /** months left in prison */ pJail!: Uint8Array; pCare!: Int32Array
  /** 1: a factory */ fHeavy!: Uint8Array; fTrade!: Uint8Array; fKids!: Float32Array; dine!: Float32Array; reachFood!: Float32Array; foodAt!: Float64Array; careGap!: Float32Array
  tradeWage = Float64Array.from(START_PAY, x => x * WAGE0); tradeOpen = f64(TRADES.length); tradeSpare = f64(TRADES.length); memAdults = 1; memCare = 0; postsBy: number[][] = TRADES.map(() => [])
  /** technology level, what is still to be paid for the next step and per month, start-up loan, 1 for a business run by its founder; price and workload the owner counts on */
  fTech!: Float32Array; fDue!: Float32Array; fRate!: Float32Array; fLoan!: Float32Array; fSolo!: Uint8Array; fHope!: Float32Array; fLoad!: Float32Array
  /** what producers get per unit, home and abroad together; the share sold in the city; price and workload of research */
  goodsPrice = 1; localShare = 0; labPrice = 1; labLoad = 1; officePrice = 1; officeLoad = 1; lawPrice = 1; lawLoad = 1; /** how late courts are: 0 as they should be, 1 as late as can be */ late = 0; knowhow = 0
  /** what the city has set aside, on top of its purse */
  fund = 0
  bank = new Bank(this)
  cityCash = 0; /** what departments keep of it for their own renewals, and what is left for everything else */ get held() { let x = 0; for (const p of this.services.pots) if (p > 0) x += p; return x } get free() { return this.cityCash - this.held }
  cityIncome = 0; cityPlan = 0; cityNet = 0; /** what streets as good as usual cost a month, and what Social security pays out */ streetNeed = 0; benefits = 0; open!: Uint8Array; nodeOpen!: Uint8Array; openTiles = 0; service = 1; quality = 1
  outsideNet = 0; ledger0 = 0
  uid = 1
  history: Stats[] = []; last?: Stats; timing: Record<string, number> = {}
  /** drivers killed on the streets this month */ fatal = new Set<number>()
  c = { births: 0, deaths: 0, accidents: 0, killed: 0, arrived: 0, left: 0, moves: 0, jobMoves: 0, opened: 0, closed: 0, started: 0, decisions: 0, options: 0, exports: 0, imports: 0, trips: 0, demolished: 0, fired: 0, invested: 0, selfmade: 0, trained: 0, unserved: 0, slowLost: 0, midLost: 0, fastLost: 0 }
  // scratch
  memNode = i32(16); memWho = i32(16); memTaste = f32(16); memN = 0; memJoy = 0; memDrive = 0; vacantRes: number[] = []; vacantCom: number[] = []

  /** plots merged into another: which one, or -1; what belongs to a merged plot; mergers the views do not know of yet, and how many there were */
  into!: Int32Array; parts = new Map<number, number[]>(); mergers: Merger[] = []; merged = 0

  /** trees still standing on each plot, as a share of its ground */
  woods: Float32Array

  air: Air; crime: Crime

  constructor(o: Options, ground: Ground) {
    this.o = o
    const m = this.map = new CityMap(o.seed, o.side, ground), N = m.nodes, B = m.area.length
    this.woods = f32(B)
    // the first tiles lie around the place where the city was founded
    const T = m.tiles, n = o.tiles || T, first = (v: number) => clamp(Math.round(v / (TILE * BLOCK) - n / 2), 0, T - n), left = first(m.nx[m.centre]), top = first(m.ny[m.centre])
    this.open = Uint8Array.from({ length: T * T }, (_, t) => +(t % T >= left && t % T < left + n && (t / T | 0) >= top && (t / T | 0) < top + n))
    this.openTiles = n * n
    this.nodeOpen = new Uint8Array(N); this.ready = new Uint8Array(B)
    const reached = new Uint8Array(N)
    for (let e = 0; e < m.links; e++) if (m.trunk[e]) { reached[m.from[e]] = 1; if (this.open[m.ltile[e]]) this.nodeOpen[m.from[e]] = 1 }
    reached[m.centre] = this.nodeOpen[m.centre] = 1
    this.traffic = new Traffic(m, reached)
    m.half = e => broad(m.major[e], this.traffic.lanes[e]); m.line = e => lineOf(m.major[e], this.traffic.lanes[e])
    this.bLand = f32(B)
    this.into = m.into
    // enough for most cities; `room` makes more
    const P = this.pCap = Math.max(o.people * 3 + 60000, o.tiles ? T * T * 8000 : 0), H = this.hCap = P, U = this.uCap = P + 4000, F = this.fCap = Math.max(o.people * .4 + 12000, P * .15) | 0
    this.pUid = i32(P); this.pAge = new Int16Array(P); this.pHh = i32(P).fill(-1); this.pFirm = i32(P).fill(-1); this.pSkill = f32(P); this.pNext = i32(P).fill(-1)
    this.pTaste = f32(P * WANTS); this.pCar = new Uint8Array(P); this.pBus = new Uint8Array(P); this.pBike = new Uint8Array(P); this.pMin = f32(P); this.pSchool = f32(P)
    this.pTrade = new Uint8Array(P); this.pTrain = new Uint8Array(P); this.pGoal = new Uint8Array(P); this.pIdle = new Uint8Array(P); this.pStay = new Uint8Array(P); this.pJail = new Uint8Array(P); this.pCare = i32(P).fill(-1)
    this.fHeavy = new Uint8Array(F); this.fTrade = new Uint8Array(F); this.fKids = f32(F); this.dine = f32(N); this.reachFood = f32(N).fill(.8); this.foodAt = f64(N); this.careGap = f32(N); this.pull = f32(N).fill(1)
    this.hUid = i32(H); this.hHead = i32(H).fill(-1); this.hSize = new Int16Array(H); this.hUnit = i32(H).fill(-1); this.hCash = f64(H); this.hInc = f32(H)
    this.hTaste = f32(H * WANTS); this.hShop = i32(H * BASKETS).fill(-1); this.hDine = i32(H).fill(-1); this.hOften = f32(H); this.hFare = f32(H); this.hLook = new Uint8Array(H); this.hOut = new Int16Array(H)
    this.hCar = new Uint8Array(H); this.hDiv = f64(H); this.hU = f32(H); this.hMoved = i32(H).fill(-1); this.hWasRent = f32(H); this.hWasMin = f32(H); this.hWasArea = f32(H)
    this.uPlot = i32(U).fill(-1); this.uCls = new Uint8Array(U); this.uRent = f32(U); this.uHh = i32(U).fill(-1); this.uFirm = i32(U).fill(-1); this.uEmpty = new Int16Array(U); this.uNext = i32(U).fill(-1)
    this.bBuilt = new Int16Array(B); this.bFloors = new Uint8Array(B); this.bCover = f32(B); this.bCls = new Int8Array(B).fill(-1); this.bUnits = new Int16Array(B); this.bShops = new Int16Array(B); this.bShopCls = new Int8Array(B); this.bInn = new Uint8Array(B); this.bFirst = i32(B).fill(-1)
    this.bOwner = i32(B).fill(-1); this.bOwnerUid = i32(B); this.bDebt = f64(B); this.bBusy = new Uint8Array(B); this.bIncome = f32(B); this.bPub = new Uint8Array(B); this.bHeld = new Uint8Array(B)
    this.fUid = i32(F); this.fSector = new Int8Array(F).fill(-1); this.fUnit = i32(F).fill(-1); this.fNode = i32(F); this.fCash = f64(F); this.fWage = f32(F); this.fA = f32(F)
    this.fL = f32(F); this.fHeads = i32(F); this.fTarget = f32(F); this.fVac = i32(F); this.fPosted = i32(F); this.fPrice = f32(F); this.fDemand = f64(F); this.fServed = f32(F).fill(1)
    this.fOwner = i32(F).fill(-1); this.fOwnerUid = i32(F); this.fBorn = i32(F); this.fBad = new Int16Array(F); this.fProfit = f32(F); this.fRent = f32(F); this.fNoRoom = new Int16Array(F)
    this.fMind = f32(F); this.fWant = f32(F); this.fTrend = f32(F); this.fChurn = f32(F)
    this.fTech = f32(F).fill(1); this.fDue = f32(F); this.fRate = f32(F); this.fLoan = f32(F); this.fSolo = new Uint8Array(F); this.fHope = f32(F).fill(1); this.fLoad = f32(F).fill(1)
    this.loud = f32(B); this.buzz = f32(N); this.rentRes = f32(N).fill(18); this.rentCom = f32(N).fill(17); this.green = f32(N); this.reach = f32(N).fill(.8); this.access = f32(N); this.spendAt = f64(N)
    this.centreDist = f32(N); this.gate = f32(N); this.shut = f64(N); this.fExit = new Int32Array(this.fCap).fill(-1)
    this.settle(); this.distances(); this.nearby()
    this.buses = new Buses(this); this.bikes = new Bikes(this.map, this.traffic); this.services = new Services(this); this.air = new Air(this); this.air.nearby(); this.crime = new Crime(this)
    this.bikes.step(0, true); this.populate()
    this.ledger0 = this.money()
  }

  /** which junctions lie within walking distance of each, and how much they matter there */
  nearby() {
    const { map: m } = this, C = 1000, W = Math.ceil(m.size / C) + 1, cells: number[][] = Array.from({ length: W * W }, () => []), at = (v: number) => clamp(v / C | 0, 0, W - 1)
    for (let n = 0; n < m.placed; n++) cells[at(m.ny[n]) * W + at(m.nx[n])].push(n)
    const st = this.nearStart = new Int32Array(m.nodes + 1)
    let nn = new Int32Array(Math.max(1 << 16, this.nearNode?.length ?? 0)), nw = new Float32Array(nn.length), k = 0
    for (let a = 0; a < m.nodes; a++) {
      if (a < m.placed) {
        const x = m.nx[a], y = m.ny[a], i = at(x), j = at(y)
        for (let q = Math.max(0, j - 1); q <= Math.min(W - 1, j + 1); q++) for (let p = Math.max(0, i - 1); p <= Math.min(W - 1, i + 1); p++) for (const b of cells[q * W + p]) {
          const d = Math.sqrt((x - m.nx[b]) ** 2 + (y - m.ny[b]) ** 2)
          if (d >= C) continue
          if (k === nn.length) { const n2 = new Int32Array(k * 2), w2 = new Float32Array(k * 2); n2.set(nn); w2.set(nw); nn = n2; nw = w2 }
          nn[k] = b; nw[k++] = Math.exp(-d * 1.25 / 80 / 7)
        }
      }
      st[a + 1] = k
    }
    this.nearNode = nn; this.nearW = nw
  }

  // ---------- land tiles ----------
  /** distance from the middle, 1 at the rim of a round city of the present size */
  distances() {
    const { map: m } = this, x = m.nx[m.centre], y = m.ny[m.centre]
    let area = 0
    for (let p = 0; p < m.plots; p++) if (this.ready[p]) area += m.area[p]
    const rim = 1.2 * Math.sqrt(area / .55 / Math.PI)
    for (let n = 0; n < m.nodes; n++) this.centreDist[n] = Math.hypot(m.nx[n] - x, m.ny[n] - y) / rim
  }
  neighbours(t: number) {
    const T = this.map.tiles, x = t % T, y = t / T | 0
    return [x > 0 ? t - 1 : -1, x < T - 1 ? t + 1 : -1, y > 0 ? t - T : -1, y < T - 1 ? t + T : -1].filter(k => k >= 0)
  }
  /** land value per m2 and share of land built on, in the whole city and in the part of it next to each tile on offer */
  frontier() {
    const { map: m } = this, T = m.tiles, S = TILE * BLOCK, area = m.yields, near = f64(T * T).fill(-1), full = f64(T * T)
    let land = 0, city = 0, built = 0
    for (let p = 0; p < m.plots; p++) if (this.ready[p] && !this.kept(p)) { city += m.area[p]; land += this.bLand[p]; if (this.bCls[p] >= 0 || this.bPub[p]) built += m.area[p] }
    for (let t = 0; t < T * T; t++) {
      if (this.open[t] || !this.neighbours(t).some(k => this.open[k])) continue
      const x = (t % T + .5) * S, y = ((t / T | 0) + .5) * S
      let a = 0, v = 0, b = 0
      for (let p = 0; p < m.plots; p++) {
        const n = m.pnode[p]
        if (!this.ready[p] || Math.abs(m.nx[n] - x) > S || Math.abs(m.ny[n] - y) > S || this.bPub[p] || this.kept(p)) continue
        a += m.area[p]; v += this.bLand[p]; if (this.bCls[p] >= 0) b += m.area[p]
      }
      near[t] = a ? v / a : 0; full[t] = a ? b / a : 0
    }
    // no use buying land no street leads to
    const linked = new Uint8Array(T * T), { trunk, ltile, from, to } = m, inside = this.reachable()
    for (let e = 0; e < m.links; e++) if (trunk[e] || inside[from[e]] || inside[to[e]]) linked[ltile[e]] = 1
    return { area, near, full, linked, land: land / city, built: built / city }
  }
  /** Farmers ask for more the dearer land in the city and next to theirs gets, and for more with every tile already sold. Infinity: not for sale. */
  tilePrices(at = this.frontier(), prepared = !this.landIn) {
    if (!prepared) return new Float64Array(at.area.length).fill(Infinity)
    return Float64Array.from(at.area, (a, t) => at.near[t] < 0 || !a || !at.linked[t] ? Infinity : a * (FARMLAND + LAND_SHARE * (.25 * at.land + .75 * at.near[t])) * TILE_RISE ** (this.openTiles - 9))
  }
  /** yearly growth of the city's income, averaged over about ten years */
  growth = 0
  /** years until a tile has paid for itself, if the city keeps growing as in recent years. It earns more than the average tile where land next door is dear and mostly built on, though less so than today's prices say, as edges catch up over the decades. */
  tileYears(at = this.frontier(), price: ArrayLike<number> = this.tilePrices(at)) {
    const mean = this.tileYield(), g = clamp(this.growth, .001, .03)
    // lakes and steep slopes leave a tile less to earn with
    const usable = (t: number) => Math.min(1, at.area[t] / (.5 * (TILE * BLOCK) ** 2))
    return Float64Array.from(price, (x, t) => x === Infinity || mean <= 0 || !at.area[t] ? Infinity : Math.log(1 + g * x / (mean * usable(t) * clamp(at.near[t] / Math.max(1, at.land), .1, 4) ** .6 * clamp(at.full[t] / Math.max(.1, at.built), .2, 1.5))) / g)
  }
  /** land is an investment too: savings that are not meant for something else may pay for it */
  buyTile(t: number, fund = this.services.goal ? 0 : this.fund) {
    const price = this.tilePrices()[t]
    if (!(price <= this.free + fund)) return false
    const x = Math.min(fund, Math.max(0, price - Math.max(0, this.free - .3 * this.cityIncome)))
    this.fund -= x; this.cityCash += x - price; this.fromOutside(-price); this.accounts.add(PLANNING, BUILDING, -price); this.begun += price
    this.bought = this.month; this.open[t] = 1; this.openTiles++
    const { map: m } = this, old = Array.from({ length: m.nodes }, (_, k) => k).filter(k => this.nodeOpen[k])
    // the road to a neighbouring city may run through here already
    for (let e = 0; e < m.links; e++) if (m.ltile[e] === t && this.traffic.built[e] && !this.nodeOpen[m.from[e]]) {
      const k = m.from[e]
      let from = old[0], d = 1e18
      for (const q of old) { const x = (m.nx[q] - m.nx[k]) ** 2 + (m.ny[q] - m.ny[k]) ** 2; if (x < d) { d = x; from = q } }
      this.join(k, from)
    }
    this.shut.fill(0); this.settle(); this.distances()
    return true
  }

  // ---------- new streets ----------
  /** plots with a street in front of them, on the city's land: only these can be built on */
  ready!: Uint8Array
  /** does the whole plot lie on land the city has bought? */
  owned(p: number) { const { corners } = this.map; return !!(this.open[corners[p * 4]] && this.open[corners[p * 4 + 1]] && this.open[corners[p * 4 + 2]] && this.open[corners[p * 4 + 3]]) }
  /** land kept for the public: bought already, or a large plot laid out for a building of the city's */
  kept(p: number) { return this.bHeld[p] === 2 || this.map.site[p] > 0 && !this.bPub[p] && !this.bBusy[p] && this.bCls[p] < 0 }
  /** lays out plots along every street there is */
  settle() {
    const { map: m, traffic: t } = this
    const done = new Set<number>()
    for (let e = 0; e < m.links; e += 2) if (t.built[e] && this.open[m.ltile[e]]) this.parcel(e, done)
  }
  /** Offers the land on both sides of a street that is not sold yet, divided anew. */
  parcel(e: number, done?: Set<number>) {
    const { map: m, traffic: t } = this
    let value = 0, size = 0
    const drop = (p: number) => {
      const own = this.plotOwner(p); value += this.bLand[p]; size += m.area[p]
      if (own >= 0) { const v = this.bLand[p] - this.bDebt[p]; this.hCash[own] += v; this.fromOutside(v) }
      this.ready[p] = 0; this.setOwner(p, -1); this.parts.delete(p)
    }
    const { fresh, grown, again } = m.divide(e, p => this.fixed(p) || this.services?.eyed(p), k => t.built[k] > 0, drop, done)
    for (const k of again) this.again.add(k & ~1)
    for (const p of fresh) { this.blank(p); this.admit(p); if (this.ready[p] && size) this.bLand[p] = Math.max(this.bLand[p], value / size * m.area[p]) }
    this.resell(fresh[0] ?? m.along[e >> 1]?.[0] ?? -1)
    // whoever gets what nobody else could use pays for it
    for (const { p, more } of grown) { const was = m.area[p] - more, x = this.bPub[p] || this.bHeld[p] === 2 ? 0 : more * Math.max(20, this.bLand[p] / was * RAW); this.pay4(p, x); this.stretch(p, m.area[p] / was, x) }
    for (const p of m.along[e >> 1] ?? []) this.admit(p)
  }
  /** the city is paid for land it had kept for a side street, at what open land costs around plot p */
  private resell(p: number) {
    const a = this.map.freed; this.map.freed = 0
    if (!a || !this.month || p < 0) return
    const x = a * Math.max(20, this.services.ground(p) * RAW)
    this.cityCash += x; this.fromOutside(x); this.accounts.add(PLANNING, BUILDING, x)
  }
  /** the owner of a plot pays for more land; who lacks the cash adds it to the mortgage */
  private pay4(p: number, x: number) { const own = this.plotOwner(p); if (own < 0 || !x) return; if (this.hCash[own] < x * 2) { this.bDebt[p] += x } else { this.hCash[own] -= x; this.fromOutside(-x) } }
  /** a plot is so many times as large as it was, and its building is not */
  private stretch(p: number, by: number, value: number) { this.bLand[p] += value; this.bCover[p] /= by; for (const j of this.projects) if (j.plot === p) j.cover /= by }
  /** streets beside which land has become free, or was taken in a new shape */
  again = new Set<number>()
  private offerAgain() { const done = new Set<number>(), list = [...this.again]; this.again.clear(); for (const e of list) if (this.traffic.built[e]) this.parcel(e, done) }
  /** a plot is new: nothing is there but trees */
  blank(p: number) { this.bodies.delete(p); this.parts.delete(p); this.woods[p] = this.map.woods[p]; this.bLand[p] = 0; this.ready[p] = 0; this.loud[p] = 0; this.bBuilt[p] = 0; this.bIncome[p] = 0; this.bDebt[p] = 0; this.bHeld[p] = 0; this.setOwner(p, -1) }
  admit(p: number) { if (!this.ready[p] && this.map.area[p] && this.into[p] < 0 && this.owned(p)) { this.ready[p] = 1; this.bLand[p] = this.map.area[p] * 20 } }
  /** the city takes an empty plot off the map, for a street or a large building; its owner is paid */
  raze(p: number, price = this.worth(p)) { this.buyPlot(p, price); this.setOwner(p, -1); this.ready[p] = 0; this.bHeld[p] = 0; this.woods[p] = 0; this.parts.delete(p); this.map.remove(p) }
  /** somebody is building on it, or on an ordinary plot that a large one would take the place of */
  underway(p: number) { return this.bBusy[p] > 0 || (this.map.under.get(p) ?? []).some(q => this.map.area[q] > 0 && this.bBusy[q] > 0) }
  /** Buys and clears what stands on a large plot, for `price` in all: the owners of ordinary plots get what those are worth, farmers the rest. */
  gather(p: number, price: number) {
    for (const q of this.map.under.get(p) ?? []) if (this.map.area[q]) { const x = Math.min(price, this.worth(q) * 1.1); price -= x; this.raze(q, x) }
    this.map.under.set(p, []); this.again.add(this.map.plink[p])
    // A large building may take the place of a planned side street. What is left of the strip is for sale, with the land on both sides of it.
    const { map: m } = this, site = m.shapes[p]
    if (site) for (const n of m.reserved(site).at) {
      const strip = m.planned.get(n)!
      m.release(n, site)
      for (let e = 0; e < m.links; e += 2) if (this.traffic.built[e] && [m.from[e], m.to[e]].some(k => strip.some(w => w.at.some(c => Math.hypot(c[0] - m.nx[k], c[1] - m.ny[k]) < 120)))) this.again.add(e)
    }
    this.resell(p)
    return price
  }
  /** a large plot nobody needs any more is open land again, with ordinary plots along its street */
  giveUp(p: number) { const e = this.map.plink[p]; this.ready[p] = 0; this.bHeld[p] = 0; this.bLand[p] = 0; this.setOwner(p, -1); this.map.remove(p); this.again.add(e); this.shut.fill(0) }
  /** a large plot, laid out for a while to see what could be done with it */
  outline(l: Lot) { const p = this.map.settle(l); this.blank(p); this.ready[p] = 1; this.bLand[p] = this.openLand(p); return p }
  /** what the land of a large plot costs, without strips the city has kept for side streets: ordinary plots as much as they are worth, the open land behind them less */
  openLand(p: number) { const { map: m } = this, near = this.services.ground(p); let v = 0, a = 0; for (const q of m.under.get(p) ?? []) if (m.area[q]) { v += this.worth(q); a += m.area[q] } return v + Math.max(0, m.area[p] - a - m.reserved(m.shapes[p]!).own) * Math.max(20, near * RAW) }
  /** may no street or large building take the place of this plot? */
  fixed = (p: number) => this.bCls[p] >= 0 || this.bBusy[p] > 0 || this.bPub[p] > 0 || this.bHeld[p] > 0 || this.map.site[p] > 0
  /** a junction becomes part of the city; rents start from those at a place nearby */
  join(k: number, from: number) { this.nodeOpen[k] = 1; this.rentRes[k] = this.rentRes[from]; this.rentCom[k] = this.rentCom[from] }
  openStreet(e: number) {
    const { map: m } = this, a = m.from[e], b = m.to[e]
    this.traffic.connect(e)
    if (!this.nodeOpen[a]) this.join(a, b); else if (!this.nodeOpen[b]) this.join(b, a)
    this.parcel(e)
  }
  /** can the city build this street without a bridge or tunnel, on land it owns? */
  buildable(e: number) { const { map: m } = this; return !this.traffic.built[e] && !m.closed.has(e & ~1) && m.crossing[e] < 0 && !!(this.open[m.ltile[e]] && this.open[m.ntile[m.from[e]]] && this.open[m.ntile[m.to[e]]]) }
  /** junctions the city could reach over its own land by building streets, but no bridges; `start` instead of all it has */
  reachable(start?: number[], most = 1e9) {
    const { map: m, traffic: t } = this, seen = new Uint8Array(m.nodes), todo = start ?? Array.from({ length: m.nodes }, (_, n) => n).filter(n => this.nodeOpen[n])
    for (const n of todo) seen[n] = 1
    for (const n of todo) {
      if (todo.length > most) break
      for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const e = m.inLink[j], u = m.from[e]; if (!seen[u] && (this.buildable(e) || t.built[e] && this.open[m.ltile[e]])) { seen[u] = 1; todo.push(u) } }
    }
    return seen
  }
  /** metres from a junction along streets the city has or could build on its land, but no new bridges; to the nearest `most` junctions */
  along(start: number, most = 1e9) {
    const { map: m, traffic: t } = this, far = new Float64Array(m.nodes).fill(Infinity), done = new Uint8Array(m.nodes), todo: [number, number][] = [[0, start]]
    far[start] = 0
    while (todo.length && most > 0) {
      // the nearest one is on top of the heap
      const [d, n] = todo[0], last = todo.pop()!
      if (todo.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= todo.length) break; if (k + 1 < todo.length && todo[k + 1][0] < todo[k][0]) k++; if (todo[k][0] >= last[0]) break; todo[i] = todo[k]; i = k } todo[i] = last }
      if (done[n]) continue
      done[n] = 1; most--
      for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) {
        const e = m.inLink[j], u = m.from[e], w = d + m.len[e]
        if (w >= far[u] || !(this.buildable(e) || t.built[e] && this.open[m.ltile[e]])) continue
        far[u] = w
        let i = todo.length
        for (; i && todo[(i - 1) >> 1][0] > w; i = (i - 1) >> 1) todo[i] = todo[(i - 1) >> 1]
        todo[i] = [w, u]
      }
    }
    for (let n = 0; n < m.nodes; n++) if (!done[n]) far[n] = Infinity
    return far
  }
  /** a new street with its ground works */
  streetPrice(e: number) {
    const { map: m } = this
    let steep = 0, n = 0
    for (const p of m.nodePlots[m.from[e]]) { steep += m.slope[p]; n++ }
    return this.paving(m.len[e], m.major[e], n ? steep / n : .05)
  }
  paving(len: number, major: number, slope: number) { return len * STREET_COST * (major ? 1.4 : 1) * (1 + 4 * slope) * this.publicPrice }
  /** steepness of the plots around a junction */
  tilt(n: number) { const list = this.map.nodePlots[n]; return list.length ? list.reduce((s, p) => s + this.map.slope[p], 0) / list.length : .05 }
  /** a small street that was not there before */
  branch(b: Branch & { gone: number[] }) {
    const { map: m, traffic: t } = this
    // the city pays for the strip it needs, investors for the plots that are left beside it
    this.fromOutside(b.gone.reduce((s, p) => s + this.worth(p), 0) * (1 - this.strip(b)))
    for (const p of b.gone) this.raze(p)
    const { e, cut } = m.lay(b)
    // the strip kept for it is used, and streets planned across it start anew
    m.planned.delete(b.from)
    for (let i = 0; i + 3 < b.path.length; i += 2) for (const n of m.reserved(stretch(b.path, i, 4)).at) m.planned.delete(n)
    m.changes.lanes = true
    t.grow()
    if (cut && this.moved.has(cut.e & ~1)) this.moved.add(cut.tail & ~1)
    if (cut) { t.split(cut.e, cut.tail, cut.node); if (this.traffic.open[cut.node]) this.join(cut.node, m.from[cut.e]) }
    this.grown = true
    m.lanes = m.lanes.flatMap(o => m.cropLane(o, k => t.built[k] > 0 || k >> 1 === e >> 1) ?? [o])
    this.openStreet(e)
    return e
  }
  /** share of the plots in the way that a small street really takes */
  strip(b: Branch & { gone: number[] }) { return Math.min(1, b.len * 2 * HALF[0] / Math.max(1, b.gone.reduce((s, p) => s + this.map.area[p], 0))) }
  /** new junctions since the tables of what is near were made */
  grown = false
  /** how much of the land the city owns and could reach is taken */
  filled = 0
  /** Where little is left to build on, the city lays the next streets: those that open the most valuable land for their price. The owners of that land pay a share. */
  streetworks() {
    const { map: m, traffic: t, month } = this, N = m.nodes, able = this.services.skill[PLANNING]
    this.building += (this.begun - this.building) * .04; this.begun = 0
    if (month < 6) return
    this.giveWay()
    // too few planners: streets come late, and fewer at a time
    if (month % (1 + Math.round(10 * (1 - able)))) { if (month % 12 === 0) this.distances(); return }
    const used = f64(N), all = f64(N), value = f64(N)
    let taken = 0, ready = 0
    for (let p = 0; p < m.plots; p++) if (this.ready[p] && !this.kept(p)) {
      const n = m.pnode[p], a = m.area[p], u = this.bCls[p] >= 0 || this.bBusy[p] || this.bPub[p] ? a : 0
      all[n] += a; used[n] += u; if (!this.bPub[p]) value[n] += this.bLand[p]; taken += u; ready += a
    }
    const around = (n: number, f: Float64Array) => { let s = f[n]; for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) if (t.built[m.inLink[j]]) s += f[m.from[m.inLink[j]]]; return s }
    /** streets there are at a junction, or only the main ones */
    const ways = (n: number, major = 0) => { let k = 0; for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) k += +(t.built[m.inLink[j]] && m.major[m.inLink[j]] >= major); return k }
    const inside = this.reachable(), wish: { e: number; b?: Branch & { gone: number[]; version: number }; n: number; worth: number; price: number; land: number }[] = []
    // where nothing is laid out yet, as at the far end of a new bridge, the city's average has to do
    const usual = { full: taken / Math.max(1, ready), land: value.reduce((s, x) => s + x, 0) / Math.max(1, ready) }
    const judge = (ends: number[], area: number, len: number, major: number, price: number, detour: number) => {
      const A = ends.reduce((s, n) => s + around(n, all), 0), full = A ? ends.reduce((s, n) => s + around(n, used), 0) / A : usual.full, land = A ? ends.reduce((s, n) => s + around(n, value), 0) / A : usual.land
      // a street that joins two others spares detours; one that goes on from a dead end comes before one that opens a new side
      const joins = ends.length > 1, goesOn = ends.some(n => ways(n) === 1), main = major && ends.some(n => ways(n, 1))
      return { price, land: land * area, worth: full > (joins || goesOn ? .4 : .55) ? (land * area * .5 * full ** 2 + LINKED * len * ((joins ? .4 : 0) + (main ? .8 : major ? .4 : 0))) * (joins ? 1 + .08 * Math.min(6, detour) : 1) * (goesOn ? 1.6 : 1) / price : 0 }
    }
    // the next pieces of the main streets
    for (let e = 0; e < m.links; e += 2) if (this.buildable(e) && inside[m.from[e]]) {
      const ends = [m.from[e], m.to[e]].filter(n => this.nodeOpen[n])
      if (ends.length) { const w = judge(ends, m.opens(e), m.len[e], m.major[e], this.streetPrice(e), t.time[m.from[e] * N + m.to[e]] * 6.5 / m.len[e]); if (w.worth) wish.push({ e, n: -1, ...w }) }
    }
    // small ones where most of the land around is taken
    const own = (k: number) => this.open[k]
    for (let n = 0; n < m.placed; n++) if (this.nodeOpen[n] && this.shut[n] <= month && m.inStart[n + 1] - m.inStart[n] < 4 && this.open[m.ntile[n]]) {
      const A = around(n, all)
      if (A && around(n, used) / A < .4) continue
      const w = this.sprout(n, own, judge)
      if (w) wish.push({ e: -1, n, ...w }); else this.shut[n] = month + 24
    }
    // where no side street fits any more, lanes may lead into the blocks
    for (let n = 0; n < m.placed; n++) if (this.nodeOpen[n] && this.shut[n] > month && (n + month) % 120 === 0) for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) this.again.add(m.inLink[j] & ~1)
    // land for streets and plots to come, wherever the city can get to
    const later = this.services.vacant(inside)
    this.filled = taken / Math.max(1, ready + (wish.length ? later : 0))
    // land ready to build on for the next year or two
    let spare = ready - taken
    wish.sort((a, b) => b.worth - a.worth)
    for (const w of wish) {
      if (spare > ready * SPARE * able || w.worth < .04) break
      // another one may have come first
      const b = w.b && m.version !== w.b.version ? this.sprout(w.n, own, judge)?.b : w.b
      if (w.n >= 0 && !b) continue
      const lost = b ? b.gone.reduce((s, p) => s + this.worth(p), 0) * this.strip(b) : 0, share = Math.min(CHARGE * w.price, w.land * .3)
      if (this.free - w.price + share < .3 * this.cityIncome) break
      this.cityCash -= w.price - share; this.fromOutside(share); this.pool += w.price - lost; this.accounts.add(PLANNING, BUILDING, share - w.price); this.begun += w.price
      const before = ready
      if (b) w.e = this.branch(b); else this.openStreet(w.e)
      this.laid += m.len[w.e]
      for (const p of m.along[w.e >> 1]!) if (this.ready[p] && !this.kept(p)) { spare += m.area[p]; ready += m.area[p] }
      if (ready === before && w.n >= 0) this.shut[w.n] = month + 24
    }
    if (this.grown) { this.grown = false; this.nearby(); this.air.nearby(); this.distances() }
    if (month % 12 === 0) this.distances()
  }
  /** Every two years the city looks at each side street and lane. Where nobody depends on it, hardly anybody drives and nothing is left to sell, it is given up, and the plots along one side buy the land. */
  private giveWay() {
    const { map: m, traffic: t, month, services } = this, built = (e: number) => t.built[e] > 0 && m.crossing[e] < 0, takes = (p: number) => !this.bBusy[p] && !this.bHeld[p] && !m.site[p] && !services.eyed(p) && (!this.bPub[p] || this.bPub[p] === COMMON + 1)
    const busy = new Set([...services.proposals.flatMap(p => p.sites.flatMap(x => x.links ?? [])), ...this.buses.lines.flatMap(l => this.buses.way(l.stops))].map(e => e & ~1)), stops = new Set(this.buses.lines.flatMap(l => l.stops))
    const stands = (p: number) => this.bCls[p] >= 0 || this.bBusy[p] > 0 || this.bPub[p] > 0 && this.bPub[p] !== COMMON + 1
    for (let e = (month % 24) * 2; e < m.links; e += 48) {
      if (!t.built[e] || m.major[e] || m.trunk[e] || m.crossing[e] >= 0 || busy.has(e) || t.flow[e] + t.flow[e ^ 1] > HUSHED || !this.open[m.ltile[e]]) continue
      const a = m.from[e], b = m.to[e], ways = (n: number) => m.inStart[n + 1] - m.inStart[n], ends = [a, b].filter(n => ways(n) === 1)
      if (ends.some(n => stops.has(n) || n === m.centre || m.exits.includes(n)) || !ends.length && this.round(a, b, e) > ASIDE || m.opens(e) > 0) continue
      const now = m.vacate(e, built, takes, stands); if (!now) continue
      const lost = t.close(e); this.hand(now, () => m.close(e, now))
      for (const n of ends) {
        this.nodeOpen[n] = 0
        for (const f of services.list) if (f.node === n) { f.node = m.pnode[f.plots[0]]; if (f.firm >= 0) this.fNode[f.firm] = f.node }
      }
      if (ends.length) for (let u = 0; u < this.uTop; u++) if (this.uPlot[u] >= 0 && this.uFirm[u] >= 0) this.fNode[this.uFirm[u]] = this.node(u)
      for (const d of lost) t.route(d)
      this.given++; this.nearby(); this.air.nearby(); this.distances()
    }
    for (const o of m.lanes.filter((_, k) => k % 24 === month % 24)) { const parts = m.cropLane(o, built); if (parts) { m.lanes = m.lanes.flatMap(l => l === o ? parts : [l]); m.changes.lanes = true } }
    // owners take what lies between them and the next plots, and nobody else can use
    for (let p = month % 48; p < m.plots; p += 48) if (m.shapes[p] && this.ready[p] && takes(p)) { const to = m.gap(p); if (to) this.hand(new Map([[p, to]]), () => m.redraw(p, to)) }
    // public buildings keep their place, but tidy up the land around them
    for (let p = (month + 24) % 48; p < m.plots; p += 48) if (this.bPub[p] && m.shapes[p] && this.ready[p] && !this.bBusy[p] && !this.bHeld[p] && !m.site[p] && !services.eyed(p)) { this.border(p, true); this.trim(p, true); this.inner(p) }
    for (const o of m.lanes.filter((_, k) => k % 24 === month % 24)) { const now = m.spareLane(o, built, takes) ?? m.ownLane(o, built, takes); if (now) { this.hand(now, () => m.dropLane(o, now)); this.spared++ } }
  }
  /** streets and lanes given up so far */
  given = 0; spared = 0
  /** Plots take over land of the city, and pay for it; what is built there stays where it is. */
  private hand(now: Map<number, Piece>, change: () => void) {
    const { map: m } = this, was = new Map([...now.keys()].map(p => [p, m.area[p]]))
    for (const p of now.keys()) if (!this.bPub[p]) this.hold(p)
    change()
    for (const [p, A] of was) {
      const more = m.area[p] - A; if (more < 1) continue
      const x = this.bPub[p] ? 0 : more * Math.max(20, this.bLand[p] / A * RAW)
      this.pay4(p, x); this.stretch(p, m.area[p] / A, x)
      if (x) { this.cityCash += x; this.fromOutside(x); this.accounts.add(PLANNING, BUILDING, x) }
    }
  }
  /** metres from one junction to another without street e */
  private round(a: number, b: number, e: number) {
    const { map: m, traffic: t } = this, far = new Map([[a, 0]]), todo = [a]
    while (todo.length) {
      let i = 0; todo.forEach((n, k) => { if (far.get(n)! < far.get(todo[i])!) i = k })
      const [n] = todo.splice(i, 1), d = far.get(n)!; if (n === b) return d
      if (d > ASIDE) break
      for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const k = m.inLink[j], u = m.from[k]; if ((k & ~1) === e || !t.built[k] || d + m.len[k] >= (far.get(u) ?? Infinity)) continue; far.set(u, d + m.len[k]); if (!todo.includes(u)) todo.push(u) }
    }
    return Infinity
  }
  /** no small street can branch off here before this month: there is no room */
  shut!: Float64Array
  /** the best small street that could start at junction n */
  sprout<T extends { worth: number }>(n: number, own: (tile: number) => number, judge: (ends: number[], area: number, len: number, major: number, price: number, detour: number) => T) {
    const { map: m, traffic: t } = this
    let best: (T & { b: Branch & { gone: number[]; version: number } }) | undefined
    for (const b of m.branches(n, this.fixed)) {
      const L = b.path.length, to = b.end >= 0 ? b.end : b.hit ? m.from[b.hit.s * 2] : -1
      if (!own(m.tileAt(b.path[L - 2], b.path[L - 1])) || !own(m.tileAt(b.path[(L >> 2) * 2], b.path[(L >> 2) * 2 + 1])) || to >= 0 && !this.nodeOpen[to] && b.hit) continue
      // land under plots that have to go is not new
      const area = m.promise(b.path) - b.gone.reduce((s, p) => s + m.area[p], 0) * .5 * this.strip(b), joins = to >= 0 && this.nodeOpen[to] > 0
      // a street that opens too little has to spare long ways round
      const detour = joins ? t.time[to * m.nodes + n] * 6.5 / b.len : 1
      if (area < ENOUGH && !(joins && this.month && detour > ROUND)) continue
      const lost = b.gone.reduce((s, p) => s + this.worth(p), 0) * this.strip(b), w = judge(joins ? [n, to] : [n], Math.max(0, area), b.len, 0, this.paving(b.len, 0, this.tilt(n)) + lost, detour)
      if (w.worth && (!best || w.worth > best.worth)) best = { ...w, b: { ...b, version: m.version } }
    }
    return best
  }
  /** metres of new street this year */
  laid = 0
  /** share of the natural trees on the city's land that still stand */
  standing() {
    const { map: m, woods } = this
    let now = 0, once = 0
    for (let p = 0; p < m.plots; p++) if (this.ready[p]) { now += woods[p] * m.area[p]; once += m.woods[p] * m.area[p] }
    return once ? now / once : 0
  }
  /** What an average tile leaves the city each year after paying for its services. A city that spends all it has on better services still gains by growing. */
  tileYield() { return Math.max(this.cityNet - this.services.provision, this.cityCash >= 0 && !this.bank.late ? MARGIN * this.cityIncome : 0) * 12 / this.openTiles }
  /** what the city puts aside for the next tile, so parks and landmarks do not eat up every surplus first; after a purchase they have two years */
  saving = 0; bought = -99; /** since when the city has wanted land, else 0 */ aimed = 0
  /** what is built in a month, in money, averaged over about two years: private buildings, new streets and land */ building = 0; private begun = 0
  /** months until Planning has prepared the next purchase of land: with half its staff, two years after the last */
  get landIn() { return Math.max(0, this.bought + Math.round(60 * (1 - this.services.skill[PLANNING])) - this.month) }
  expansion() {
    const { policy: P } = this
    if (!P.expand) this.saving = 0
    if (!P.expand || this.month < 24 || this.month % 3) return
    const at = this.frontier(), prices = this.tilePrices(at), years = this.tileYears(at, prices), best = Math.min(...years)
    // a full city needs land more than a larger hospital, but not more than a power plant that fails
    const fund = this.services.pressing.until > this.month || this.services.goal && this.month - this.bought < 36 ? 0 : this.fund, pays = (t: number) => this.free + fund - prices[t] > .4 * this.cityIncome
    // Land between what it owns already is dearer, but keeps ways short: rather save for it for a while than grow in long arms where land is cheap. Not for ever, though: prices rise too.
    const have = this.free + fund - .4 * this.cityIncome, wait = (k: number) => Math.max(0, prices[k] - have) / Math.max(1, P.save * this.cityIncome) / 12
    const score = (k: number) => years[k] / (1 + ROUNDS * (this.neighbours(k).filter(q => this.open[q]).length - 1)) + wait(k) * 2, late = this.aimed > 0 && this.month - this.aimed > PATIENT
    let t = years.indexOf(best)
    years.forEach((y, k) => { if (y < P.expand && (late ? pays(k) && (!pays(t) || score(k) < score(t)) : wait(k) < PATIENT / 12 && (wait(t) >= PATIENT / 12 || score(k) < score(t)))) t = k })
    // it waits until most of its land is built on, but less so with money lying idle, or where the tile soon pays for itself: some land is never built on
    const idle = this.cityCash / Math.max(1, this.cityIncome) - 2, wanted = years[t] < P.expand && this.filled > .75 - clamp(.05 * idle, 0, .1) - .2 * clamp(1 - years[t] / 25, 0, 1)
    this.saving = wanted && this.month - this.bought > 24 ? prices[t] : 0
    if (!wanted) this.aimed = 0; else if (!this.aimed) this.aimed = this.month
    if (wanted && pays(t) && this.buyTile(t, fund)) this.saving = this.aimed = 0
  }

  offices: number[] = []
  /** the city buys a plot, whoever lives or works there has to go */
  buyPlot(p: number, price: number) {
    if (this.map.site[p]) price = this.gather(p, price)
    const own = this.plotOwner(p)
    if (own >= 0) { this.hCash[own] += price - this.bDebt[p]; this.fromOutside(-this.bDebt[p]) } else this.fromOutside(-price)
    this.bDebt[p] = 0
    if (this.bCls[p] >= 0) {
      this.demolish(p)
      // this month's lists of empty units still name the ones just torn down
      const stands = (u: number) => this.uPlot[u] >= 0
      this.vacantRes = this.vacantRes.filter(stands); this.vacantCom = this.vacantCom.filter(stands)
    }
    this.bLand[p] = 0
  }

  // ---------- setup ----------
  /** The first streets: outwards from the middle until there is enough land to build on. Where this bank has too little, the town was founded with a bridge to the next. */
  foundStreets(area: number) {
    const { map: m } = this, cx = m.nx[m.centre], cy = m.ny[m.centre], seen = new Set<number>(), own = (k: number) => this.open[k]
    const far = (e: number) => Math.hypot((m.nx[m.from[e]] + m.nx[m.to[e]]) / 2 - cx, (m.ny[m.from[e]] + m.ny[m.to[e]]) / 2 - cy)
    let have = 0, bridged = m.crossings.some(x => !x.tunnel && this.traffic.built[x.links[0]] && far(x.links[0]) < HEART)
    const shores = new Set<number>(), edge: number[] = [], out = (n: number) => Math.hypot(m.nx[n] - cx, m.ny[n] - cy)
    // junctions whose blocks are still open
    let corners = [m.centre]
    // long bridges are dear: rather a short one a little further away
    const toll = (e: number) => { const { span } = m.crossings[m.crossing[e]]; return span * (1 + span / 500) + far(e) * .2 }
    const look = (n: number) => { for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const e = m.inLink[j] & ~1; if (!seen.has(e) && (this.buildable(e) || this.traffic.built[e] && this.open[m.ltile[e]])) { seen.add(e); edge.push(e) } else if (!this.traffic.built[e] && m.crossing[e] >= 0 && !m.crossings[m.crossing[e]].tunnel && this.open[m.ltile[e]] && this.open[m.ntile[m.from[e]]] && this.open[m.ntile[m.to[e]]]) shores.add(e) } }
    const took = (e: number) => { for (const n of [m.from[e], m.to[e]]) { look(n); if (!corners.includes(n)) corners.push(n) } }
    look(m.centre)
    // once there is enough land, small streets still divide the large blocks
    while (have < area || corners.length) {
      let k = -1, c = -1
      for (let i = 0; i < edge.length; i++) if (k < 0 || far(edge[i]) < far(edge[k])) k = i
      corners.forEach((n, i) => { if (c < 0 || out(n) < out(corners[c])) c = i })
      // small streets fill a block a little after the main streets around it are there
      if (c >= 0 && (k < 0 || have >= area || out(corners[c]) + 260 < far(edge[k]))) {
        const n = corners[c], w = this.nodeOpen[n] ? this.sprout(n, own, (ends, land) => ({ worth: have < area || ends.length > 1 && land > THROUGH ? land + ends.length * 300 : 0 })) : undefined
        if (!w) { corners.splice(c, 1); continue }
        const e = this.branch(w.b); seen.add(e); took(e)
        have = m.offered
        continue
      }
      // a town by a river grew where people cross it
      const heart = !bridged && [...shores].some(e => far(e) < HEART && (k < 0 || far(e) < far(edge[k])))
      if (k < 0 || heart) {
        let over = -1
        for (const e of shores) if (!(this.nodeOpen[m.from[e]] && this.nodeOpen[m.to[e]]) && (!heart || far(e) < HEART) && (over < 0 || toll(e) < toll(over))) over = e
        if (over >= 0) { shores.delete(over); seen.add(over); edge.push(over); k = edge.length - 1 }
        else if (k < 0) break
        bridged = true
      }
      const [e] = edge.splice(k, 1)
      if (!this.traffic.built[e]) this.openStreet(e)
      have = m.offered
      took(e)
    }
    for (let k = 0; k < 4 && this.again.size; k++) this.offerAgain()
    this.grown = false; this.nearby(); this.air.nearby()
    this.distances()
  }
  populate() {
    const { o, map: m } = this, r = new Rng(o.seed, 2, 0, 0)
    let res = 0, com = 0
    const wantRes = o.people * .47, wantCom = o.people * .56 * 24
    this.foundStreets((wantRes * 75 + wantCom) / .6)
    const order = Array.from({ length: m.plots }, (_, p) => p).filter(p => this.ready[p])
      .sort((a, b) => this.centreDist[m.pnode[a]] + h01(o.seed, a, 3, 0) * .5 - this.centreDist[m.pnode[b]] - h01(o.seed, b, 3, 0) * .5)
    // the first hotel, close to the centre
    const inn = order.find(p => m.area[p] > 500 && !m.rear(p) && !m.aside(p))
    if (inn !== undefined) { this.erect(inn, RES, 1, 2, clamp(CLASS_AREA[RES] / .85 / 2 / m.area[inn], .1, .5), -r.int(480)); this.bInn[inn] = 1 }
    for (const p of order) {
      const room = m.space4(p) * .95 / m.area[p]
      if (p === inn || room < .15) continue
      if (res >= wantRes && com >= wantCom) break
      const d = this.centreDist[m.pnode[p]], isCom = com < wantCom && (res >= wantRes || r.next() < .45 - .35 * d)
      const cls = isCom ? RES + (r.next() < .45 ? 0 : r.next() < .6 ? 1 : 2) : r.int(4)
      const floors = 1 + r.int(d < .35 ? 5 : d < .7 ? 4 : 3), cover = Math.min(.3, room)
      // in the old centre, shops line many streets
      const floor = m.area[p] * cover * .85, shops = floors > 1 && cls !== RES && d < .35 && r.next() < .6 && !m.rear(p) ? floor / CLASS_AREA[RES] | 0 : 0, units = clamp(floor * (floors - +!!shops) / CLASS_AREA[cls] | 0, 1, 60)
      this.erect(p, cls, units, floors, cover, -r.int(480), shops, RES)
      com += shops * CLASS_AREA[RES]
      if (isCom) com += units * CLASS_AREA[cls]; else res += units
    }
    let pop = 0
    while (pop < o.people) pop += this.hSize[this.newHousehold(r, false)]
    for (let p = 0; p < m.plots; p++) {
      if (!this.ready[p]) continue
      this.bLand[p] = m.area[p] * 150
      if (r.next() < .6) this.setOwner(p, r.int(this.hTop))
    }
    const firms = [o.people * .02, o.people * .012, o.people * .0045, Math.max(1, o.people / 1000), o.people * .003, o.people * .001, 0, Math.max(1, o.people * .0001), o.people * .0025]
    for (let s = 0; s < SECTORS; s++) for (let i = 0; i < firms[s]; i++) this.newFirm(s, r, r.next() < .7 ? r.int(this.hTop) : -1, 60000)
    this.cityCash = o.people * o.purse
    this.offices = Array.from({ length: this.fTop }, (_, f) => f).filter(f => this.fSector[f] === CITY)
    this.services.found()
    for (let h = 0; h < this.hTop; h++) this.hLook[h] = 1
  }

  /** Larger tables for people, households, units and firms before they are full, with room to spare for the month ahead. Only between two steps, when nobody holds on to a table. */
  room() {
    const all = this as unknown as Record<string, unknown>
    for (const k of ['p', 'h', 'u', 'f']) {
      const cap = all[k + 'Cap'] as number
      if (all[k + 'Top'] as number < cap * .85) continue
      const more = Math.ceil(cap * 1.25)
      for (const [name, a] of Object.entries(all)) {
        if (name[0] !== k || !/^.[A-Z]/.test(name) || !(ArrayBuffer.isView(a))) continue
        const old = a as Float64Array, width = old.length / cap
        if (!Number.isInteger(width)) throw Error(`${name} does not belong to its table`)
        // the end was never used, so it still holds what the table was filled with
        const b = new (old.constructor as Float64ArrayConstructor)(more * width).fill(old[old.length - 1])
        b.set(old); all[name] = b
      }
      all[k + 'Cap'] = more
    }
  }

  newPerson(h: number, ageMonths: number, r: Rng, a = -1, b = a) {
    const i = this.pFree.pop() ?? this.pTop++
    if (i >= this.pCap) throw Error('City outgrew its people table')
    this.pUid[i] = this.uid++; this.pAge[i] = ageMonths; this.pHh[i] = h; this.pFirm[i] = -1; this.pCar[i] = 0; this.pBus[i] = 0; this.pBike[i] = 0; this.pMin[i] = 0; this.pSchool[i] = Math.max(0, Math.min(228, ageMonths) - 72)
    this.pTrade[i] = 0; this.pTrain[i] = 0; this.pIdle[i] = 0; this.pStay[i] = 0; this.pJail[i] = 0; this.pCare[i] = -1
    this.pSkill[i] = clamp(Math.exp(r.normal() * .3), .5, 2.5)
    if (ageMonths >= 228) this.pTrade[i] = this.firstTrade(i)
    this.form(i, r, a, b)
    this.pNext[i] = this.hHead[h]; this.hHead[h] = i; this.hSize[h]++
    return i
  }
  /** Tastes come whole from one parent or the other: averaging both would make everyone alike within a few generations. */
  form(i: number, r: Rng, a = -1, b = a) {
    const { inherit, tastes } = this.o
    for (let t = 0; t < WANTS; t++) {
      const own = r.next(), from = r.next()
      this.pTaste[i * WANTS + t] = a >= 0 && from < inherit ? clamp(this.pTaste[(from < inherit / 2 ? a : b) * WANTS + t] + (own - .5) * .2 * tastes, 0, 1) : .5 + (own - .5) * tastes
    }
  }
  /** a household wants what its adults want on average */
  agree(h: number) {
    const { hTaste, pTaste } = this
    let n = 0
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) if (this.isAdult(i)) n++
    if (!n) return
    hTaste.fill(0, h * WANTS, (h + 1) * WANTS)
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) if (this.isAdult(i)) for (let t = 0; t < WANTS; t++) hTaste[h * WANTS + t] += pTaste[i * WANTS + t] / n
  }
  likes(h: number, t: number) { return this.hTaste[h * WANTS + t] }
  /** the adult who would start a business */
  starter(h: number) {
    let best = -1
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) if (this.isAdult(i) && (best < 0 || this.pTaste[i * WANTS + VENTURE] > this.pTaste[best * WANTS + VENTURE])) best = i
    return best
  }

  /** residents at the start follow a fixed mix; half of all newcomers come for the trades that are short */
  firstTrade(i: number) {
    const x = h01(this.o.seed, this.pUid[i], 46, 0), total = this.tradeOpen.reduce((a, b) => a + b, 0), wanted = this.month > 0 && total > 0 && h01(this.o.seed, this.pUid[i], 47, 0) < .35
    let left = x
    for (let t = 0; t < TRADES.length; t++) { left -= wanted ? this.tradeOpen[t] / total : TRADE_SHARE[t]; if (left < 0) return this.able(i, t) ? t : 0 }
    return 0
  }
  /** researchers and lawyers need talent, and somewhere to study */
  able(i: number, t: number) { return !degree(t) || this.pSkill[i] >= (t === LAWYER ? LAW_SKILL : RESEARCH_SKILL) && this.services.university }
  /** how good a school is for somebody, where they live */
  taught(i: number, kind: number) { const u = this.hUnit[this.pHh[i]]; return u < 0 ? 0 : Math.min(1, this.services.cover[kind * this.map.nodes + this.node(u)]) }
  /** school leavers weigh pay, chances of a job and their own bent */
  chooseTrade(i: number) {
    let best = -1e9, pick = 0
    for (let t = 0; t < TRADES.length; t++) {
      if (!this.able(i, t)) continue
      const bent = -.18 * Math.log(-Math.log(.001 + .998 * h01(this.o.seed, this.pUid[i], 48, t)))
      const x = 1.5 * Math.log(this.tradeWage[t] / START_PAY[t]) + bent + .5 * Math.log(TRADE_SHARE[t]) + Math.min(.3, this.tradeOpen[t] / (this.hTop * TRADE_SHARE[t]) * 3)
      if (x > best) { best = x; pick = t }
    }
    return pick
  }

  blankHousehold(r: Rng) {
    const h = this.hFree.pop() ?? this.hTop++
    if (h >= this.hCap) throw Error('City outgrew its household table')
    this.hUid[h] = this.uid++; this.hHead[h] = -1; this.hSize[h] = 0; this.hUnit[h] = -1; this.hCash[h] = 0; this.hInc[h] = 0; this.hDiv[h] = 0
    this.hLook[h] = 1; this.hOut[h] = 0; this.hMoved[h] = -1; this.hU[h] = 0; this.hCar[h] = 0
    for (let k = 0; k < BASKETS; k++) this.hShop[h * BASKETS + k] = -1
    this.hDine[h] = -1; this.hOften[h] = this.hFare[h] = 0
    return h
  }

  newHousehold(r: Rng, newcomer: boolean) {
    const h = this.blankHousehold(r)
    const age = newcomer ? 20 + r.int(25) : 20 + r.int(65)
    this.newPerson(h, age * 12 + r.int(12), r)
    const a = this.hHead[h], b = r.next() < (newcomer ? .45 : .58) ? this.newPerson(h, clamp(age - 4 + r.int(9), 19, 90) * 12 + r.int(12), r) : a
    if (this.hSize[h] === 2 && age > 25 && age < 52) {
      const kids = r.int(4)
      for (let k = 0; k < kids; k++) this.newPerson(h, clamp(age - 25 - k * 3, 0, 19) * 12 + r.int(12), r, a, b)
    }
    this.agree(h)
    const c = (newcomer ? 15000 : 8000 + age * 900) * (.4 + r.next() * 1.2)
    this.hCash[h] = c
    if (newcomer) this.fromOutside(c)
    return h
  }

  anyNode(r: Rng) { for (;;) { const n = r.int(this.map.nodes); if (this.nodeOpen[n]) return n } }
  newFirm(s: number, r: Rng, owner: number, cash: number, law = false) {
    const f = this.fFree.pop() ?? this.fTop++, boss = owner < 0 ? -1 : this.starter(owner)
    if (f >= this.fCap) throw Error('City outgrew its firm table')
    this.fUid[f] = this.uid++; this.fExit[f] = -1; this.fSector[f] = s; this.fUnit[f] = -1; this.fNode[f] = this.anyNode(r); this.fCash[f] = cash
    this.fA[f] = Math.exp(r.normal() * (s === CITY ? 0 : .12)); this.fL[f] = 0; this.fHeads[f] = 0
    this.fTarget[f] = this.month ? 4 : START_SIZE[s]; this.fVac[f] = 0; this.fPosted[f] = 0; this.fPrice[f] = 1.25; this.fDemand[f] = 0; this.fServed[f] = 1; this.fBorn[f] = this.month
    this.fBad[f] = 0; this.fProfit[f] = 0; this.fRent[f] = 0; this.fNoRoom[f] = 0
    this.fMind[f] = ((boss < 0 ? h01(this.o.seed, this.fUid[f], 45, 0) : this.pTaste[boss * WANTS + BOLD]) * 2 - 1) * this.o.temper; this.fWant[f] = 0; this.fTrend[f] = 0; this.fChurn[f] = 0
    this.fTrade[f] = !this.o.trades ? 0 : s === EXPORT ? +(h01(this.o.seed, this.fUid[f], 49, 0) < .4) : s === CARE ? 3 : s === BUILD ? 4 : 0; this.fKids[f] = 0
    if (s === LAB && this.o.trades) this.fTrade[f] = 5
    if (law && this.o.trades) this.fTrade[f] = LAWYER
    this.fHeavy[f] = 0
    this.fWage[f] = this.tradeWage[this.fTrade[f]] * (.96 + r.next() * .08)
    // a new firm buys nearly up-to-date equipment
    this.fTech[f] = 1 + (this.meanTech - 1) * .9; this.fDue[f] = 0; this.fRate[f] = 0; this.fLoan[f] = 0; this.fSolo[f] = 0; this.fHope[f] = this.outlook(f); this.fLoad[f] = 1
    if (s === CARE) this.fPrice[f] = 1100; else if (s === HOTEL) this.fPrice[f] = this.nightPrice
    this.fOwner[f] = owner; this.fOwnerUid[f] = owner < 0 ? 0 : this.hUid[owner]
    return f
  }

  meanTech = 1
  /** local wages against those at the start, smoothed: what everything done by hand costs more; and the price of public works */
  level = 1
  get publicPrice() { return this.buildPrice * (.4 + .6 * this.level) }
  /** hotel guests a month, how many there are per bed, what a night costs, and how well a place suits them */
  nights = 0; /** those who would come if a night cost as much as elsewhere */ callers = 0; guestsPerBed = 1; nightPrice = 170; pull!: Float32Array
  /** two-year average of the builders' order books */
  steadyBacklog = 6
  /** output per effective worker: talent of the firm times its technology */
  prod(f: number) { const s = this.fSector[f]; return this.fA[f] * (s === EXPORT || s === BUILD || s === OFFICE ? this.fTech[f] ** .7 : s === SHOP || s === FOOD || s === HOTEL ? this.fTech[f] ** .85 : 1) }
  overhead(f: number) { return this.fHeavy[f] ? FACTORY.fixed : FIXED[this.fSector[f]] * (this.fSolo[f] && this.fL[f] < 4 ? .4 : 1) * (1 + OWED * this.late) }
  law(f: number) { return this.fSector[f] === OFFICE && this.fTrade[f] === LAWYER }
  /** what an office makes with one at work, at a price of 1 */
  deskwork(f: number, node = this.fNode[f]) { return (this.law(f) ? LAW_K : OFFICE_K) * this.prod(f) * this.desk(node) }
  /** what an export firm makes with L at work, what it spends on equipment for each, and the floor space each needs */
  made(f: number, L: number) { return this.fHeavy[f] ? FACTORY.k * L ** FACTORY.power : EXPORT_K * L ** .7 }
  equip(f: number) { return this.fHeavy[f] ? FACTORY.equip : EQUIP }
  headArea(f: number) { return this.fHeavy[f] ? FACTORY.area : HEAD_AREA }
  /** price a firm gets today */
  outlook(f: number) { const s = this.fSector[f]; return s === EXPORT ? this.goodsPrice : s === BUILD ? this.buildPrice : s === LAB ? this.labPrice : s === OFFICE ? this.law(f) ? this.lawPrice : this.officePrice : 1 }
  /** what person i gets done, and is paid for, at firm f */
  worthAt(i: number, f: number) { const t = this.fTrade[f]; return this.pSkill[i] * (t === 0 || t === this.pTrade[i] ? 1 : HELPER_WORTH) }

  // ---------- money ----------
  fromOutside(x: number) { this.outsideNet += x }
  money() {
    let s = this.cityCash + this.fund + this.pool
    for (let h = 0; h < this.hTop; h++) s += this.hCash[h]
    for (let f = 0; f < this.fTop; f++) s += this.fCash[f]
    for (const p of this.projects) s += p.escrow
    return s - this.outsideNet
  }

  // ---------- ownership ----------
  setOwner(p: number, h: number) { this.bOwner[p] = h; this.bOwnerUid[p] = h < 0 ? 0 : this.hUid[h] }
  heir(h: number, uid: number) {
    for (let i = 0; i < 20; i++) {
      if (h < 0) return -1
      if (this.hUid[h] === uid) return h
      const to = this.heirs.get(uid)
      if (to === undefined) return -1
      uid = to; h = this.slotOf.get(uid) ?? -1
    }
    return -1
  }
  slotOf = new Map<number, number>()
  plotOwner(p: number) {
    const h = this.heir(this.bOwner[p], this.bOwnerUid[p])
    if (h !== this.bOwner[p] || (h >= 0 && this.bOwnerUid[p] !== this.hUid[h])) this.setOwner(p, h)
    return h
  }
  firmOwner(f: number) {
    const h = this.heir(this.fOwner[f], this.fOwnerUid[f])
    this.fOwner[f] = h; this.fOwnerUid[f] = h < 0 ? 0 : this.hUid[h]
    return h
  }

  // ---------- buildings ----------
  erect(p: number, cls: number, units: number, floors: number, cover: number, built: number, shops = 0, shopCls = 0) {
    this.bodies.delete(p)
    this.bShops[p] = shops; this.bShopCls[p] = shopCls; this.bCls[p] = cls; this.bUnits[p] = units; this.bFloors[p] = floors; this.bCover[p] = cover; this.bBuilt[p] = built
    this.woods[p] = 0
    // the ground floor last, so that it comes first in the list
    this.fit(p, cls, units); this.fit(p, shopCls, shops)
  }
  /** empty units in a building that stands already */
  fit(p: number, c: number, units: number) {
    const n = this.map.pnode[p]
    for (let i = 0; i < units; i++) {
      const u = this.uFree.pop() ?? this.uTop++
      if (u >= this.uCap) throw Error('City outgrew its unit table')
      this.uPlot[u] = p; this.uCls[u] = c; this.uHh[u] = -1; this.uFirm[u] = -1; this.uEmpty[u] = 0
      this.uRent[u] = (c < RES ? this.rentRes : this.rentCom)[n] * this.classFactor[c] * this.wear(p) * CLASS_AREA[c] * 1.04
      this.uNext[u] = this.bFirst[p]; this.bFirst[p] = u
    }
  }
  /** whoever was in there looks for another place */
  clear(u: number) {
    const h = this.uHh[u], f = this.uFirm[u]
    if (h >= 0) { this.hUnit[h] = -1; this.hLook[h] = 1 }
    if (f >= 0) this.fUnit[f] = -1
    this.uPlot[u] = -1; this.uHh[u] = this.uFirm[u] = -1; this.uFree.push(u)
  }
  demolish(p: number) {
    this.bodies.delete(p)
    for (let u = this.bFirst[p]; u >= 0;) {
      const n = this.uNext[u]; this.clear(u); u = n
    }
    this.bFirst[p] = -1; this.bCls[p] = -1; this.bUnits[p] = 0; this.bShops[p] = 0; this.bInn[p] = 0; this.bFloors[p] = 0; this.bCover[p] = 0; this.c.demolished++
  }
  wear(p: number) { return Math.max(.72, 1 - .0004 * Math.max(0, this.month - this.bBuilt[p])) }
  node(u: number) { return this.map.pnode[this.uPlot[u]] }
  vacate(u: number) { this.uHh[u] = this.uFirm[u] = -1; this.uEmpty[u] = 0; this.uRent[u] = this.marketRent(u) * 1.04 }
  /** all units of a building, and its floor space in m² */
  count(p: number) { return this.bUnits[p] + this.bShops[p] }
  space(p: number) { return this.bCls[p] < 0 ? 0 : this.bUnits[p] * CLASS_AREA[this.bCls[p]] + this.bShops[p] * CLASS_AREA[this.bShopCls[p]] }
  /** where a unit is: 0 a building with one use, 1 above the ground floor of a mixed one, 2 on it */
  storey(u: number) { const p = this.uPlot[u]; return !this.bShops[p] ? 0 : this.uCls[u] === this.bCls[p] ? 1 : 2 }
  /** how much passers-by are worth to business premises */
  passers(u: number) { const p = this.uPlot[u]; return this.loud[p] * seen(this.storey(u), this.bFloors[p]) }
  /** A busy street in front makes homes cheaper and business premises dearer. Most of both concerns the ground floor. */
  front(c: number, p: number, level = 0, floors = this.bFloors[p]) { return 1 + (c < RES ? -.3 * (level ? HUSH : 1) : .2 * seen(level, floors)) * this.loud[p] }
  marketRent(u: number) {
    const c = this.uCls[u], n = this.node(u)
    return (c < RES ? this.rentRes : this.rentCom)[n] * this.classFactor[c] * this.wear(this.uPlot[u]) * CLASS_AREA[c] * this.front(c, this.uPlot[u], this.storey(u))
  }

  // ---------- travel ----------
  walkMin(a: number, b: number) {
    const m = this.map, w = Math.sqrt((m.nx[a] - m.nx[b]) ** 2 + (m.ny[a] - m.ny[b]) ** 2) * 1.25 / 80
    // to the other side of the water people walk the way the streets go, over a bridge; walking takes about 4.5 times as long as driving
    return m.bank[a] === m.bank[b] ? w : Math.max(w, this.traffic.time[b * m.nodes + a] / 60 * 4.5)
  }
  carMin(a: number, b: number) { return this.traffic.time[b * this.map.nodes + a] / 60 + PARK }
  /** monthly cost of driving to work, for someone who has a car */
  drive(min: number) { return FUEL * (min - PARK) + this.policy.carTax }
  /** how much longer cycling feels to person i than it takes; 0: never does */
  cycles(i: number) { const a = this.pAge[i], u = h01(this.pUid[i], 0, 97, 0); return a < 120 || a > 864 || u < .35 ? 0 : 1.1 + 2.3 * (u - .35) }
  /** minutes on foot or by bike as they feel to person i, whichever is less */
  own(i: number, a: number, b: number) { const w = this.walkMin(a, b), k = i < 0 || w < 6 ? 0 : this.cycles(i); return k ? Math.min(w, this.bikes.min(a, b) * k) : w }
  /** whoever would walk takes the bus instead if the time it saves is worth the fare */
  rides(foot: number, bus: number) { return foot - bus > this.policy.fare / MINUTE }
  /** A trip other than to work, in minutes, with fuel and tickets counted as minutes too: on foot, by bike, by bus, or by car if there is one. */
  tripMin(h: number, a: number, b: number, party = 1) {
    let best = this.own(this.hHead[h], a, b)
    means = 0
    if (this.buses.stops.length && best > 4) { const x = this.buses.min(a, b); if (x < best) { const y = x + this.payers(h, party) / party * this.policy.fare / MINUTE; if (y < best) { best = y; means = 1 } } }
    if (this.hCar[h]) { const c = this.carMin(a, b), x = c + FUEL * (c - PARK) / MINUTE; if (x < best) { best = x; means = 2 } }
    return best
  }
  /** how many of them need a ticket: who takes the bus to work has a pass */
  payers(h: number, party: number) { let n = party; for (let i = this.hHead[h]; i >= 0 && n; i = this.pNext[i]) n -= this.pBus[i]; return Math.max(0, n) }
  /** open landmarks, and how much each attracts */
  private sights: { node: number; pull: number }[] = []
  /** round trips a week, and how many go along */
  often(h: number, kind: number) { return kind === 2 ? this.hOften[h] : kind === 3 ? Math.min(SIGHTS, SIGHT * this.sights.length) * (.5 + this.likes(h, LIVELY)) : WEEK[kind] }
  party(h: number, kind: number) { return kind ? Math.min(4, this.hSize[h]) : 1 }
  /** where a household goes, or -1; `x`: any number, for there are several shops, friends and sights */
  outing(h: number, kind: number, x: number): number {
    if (kind === 0) { const f = this.hShop[h * BASKETS + (x & 3)]; return f < 0 || this.fUnit[f] < 0 ? -1 : this.fNode[f] }
    if (kind === 2) { const f = this.hDine[h]; return f < 0 || this.fUnit[f] < 0 || this.fSector[f] !== FOOD ? -1 : this.fNode[f] }
    const a = this.node(this.hUnit[h])
    let best = 1e9, pick = -1
    if (kind === 1) { // the friends who live nearer are seen more often
      for (let j = 0; j < 3; j++) { const q = hash(this.o.seed, this.hUid[h], x & 3, 70 + j) % this.hTop; if (q === h || this.hUnit[q] < 0) continue; const b = this.node(this.hUnit[q]), d = this.walkMin(a, b); if (d < best) { best = d; pick = b } }
      return pick
    }
    for (const s of this.sights) { const d = .05 * this.tripMin(h, a, s.node, this.party(h, 3)) - s.pull - 2 * h01(this.hUid[h], s.node, x & 15, 74); if (d < best) { best = d; pick = s.node } }
    return pick
  }
  /** Trips of a household in a usual week, for the planners: where to, what the way costs it now in minutes, people who go along times round trips for each one of a commuter, and the part of them who would need a ticket. */
  weekly(h: number, x: number, go: (to: number, now: number, many: number, pay: number, means: number) => void) {
    const a = this.node(this.hUnit[h])
    for (let kind = 0; kind < OUT; kind++) { const times = this.often(h, kind), b = times > 0 ? this.outing(h, kind, x) : -1, party = this.party(h, kind); if (b < 0 || b === a) continue; const now = this.tripMin(h, a, b, party); go(b, now, party * times / 5, this.payers(h, party) / party, means) }
  }
  /** who of a household walks to work, and who takes the car if there is one: whoever saves most time with it */
  travel(h: number) {
    const u = this.hUnit[h]
    let best = 0, pick = -1, min = 0
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) {
      const f = this.pFirm[i]
      this.pCar[i] = 0; this.pBus[i] = 0; this.pBike[i] = 0; this.pMin[i] = 0
      if (f < 0 || u < 0) continue
      const a = this.node(u), foot = this.own(i, a, this.fNode[f]), b = this.buses.min(a, this.fNode[f]), rides = this.rides(foot, b), w = rides ? b : foot, bike = !rides && foot < this.walkMin(a, this.fNode[f])
      this.pBus[i] = +rides; this.pBike[i] = +bike; this.pMin[i] = bike ? this.bikes.min(a, this.fNode[f]) : w
      if (!this.hCar[h]) continue
      const c = this.carMin(a, this.fNode[f]), gain = w - c - (this.drive(c) - (rides ? this.policy.fare : 0)) / MINUTE
      if (gain > best) { best = gain; pick = i; min = c }
    }
    if (pick >= 0) { this.pCar[pick] = 1; this.pBus[pick] = 0; this.pBike[pick] = 0; this.pMin[pick] = min }
  }
  /** well-being a car adds beyond the way to work: outings, shopping, children to bring along; little for those who like to do without */
  carJoy(h: number, kids: number) { return JOY * (1.6 - 1.2 * this.likes(h, FEET)) + KIDS_JOY * Math.min(2, kids) }
  /** Is a car worth its price to this household, where it lives and works now? Nobody buys or sells one for a trifle. */
  decideCar(h: number) {
    const u = this.hUnit[h]
    this.loadMembers(h); this.homeValue(h, u, this.uRent[u], this.income(h)); this.c.decisions++
    this.hCar[h] = this.memDrive > (this.hCar[h] ? -.02 : .02) ? 1 : 0
    this.travel(h)
  }

  // ---------- people ----------
  retired(i: number) { return this.pAge[i] >= this.policy.retire * 12 }
  isAdult(i: number) { return this.pAge[i] >= 228 }
  seeksWork(i: number) { const a = this.pAge[i]; return a >= 228 && a < this.policy.retire * 12 && !this.pStay[i] && !this.pTrain[i] && !this.pJail[i] && hash(this.pUid[i], 5, 0, 0) % 10 > 0 && (this.policy.incomeTax <= ELSE_TAX || h01(this.pUid[i], 15, 0, 0) > .6 * (this.policy.incomeTax - ELSE_TAX)) }
  /** People compare the income tax with other cities. What lies above hurts more with every point, least those who care about the common good; above, work also stops being worth it for a few. */
  resent(h: number) { const x = this.policy.incomeTax - ELSE_TAX; return x > 0 ? (2 * x + 14 * x * x) * (1.5 - this.likes(h, PUBLIC)) : 1.5 * x }
  net(gross: number) { return gross * (1 - this.policy.incomeTax - PENSION_RATE) }
  /** steady monthly income after tax */
  income(h: number) {
    let x = this.hDiv[h]
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) {
      if (this.retired(i)) x += PENSION + this.policy.pension
      else if (this.pFirm[i] >= 0) x += this.net(this.fWage[this.pFirm[i]] * this.worthAt(i, this.pFirm[i]))
      else if (this.seeksWork(i) || this.pTrain[i]) x += this.policy.support
      if (this.pCare[i] >= 0) x -= this.fPrice[this.pCare[i]] * (1 - this.policy.childcare)
    }
    return x
  }
  /** what the same household would earn elsewhere */
  outsideIncome(h: number) {
    let x = 0
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) {
      if (this.retired(i)) x += PENSION
      else if (this.seeksWork(i)) x += WAGE0 * this.pSkill[i] * .77
    }
    return Math.max(x, 1000)
  }
  loadMembers(h: number) {
    let n = 0, kids = 0
    this.memAdults = 0; this.memCare = 0
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) if (this.pAge[i] >= 228) this.memAdults++; else { kids++; if (this.pAge[i] < 60 && this.pCare[i] < 0) this.memCare = 1 }
    this.memJoy = this.carJoy(h, kids)
    for (let i = this.hHead[h]; i >= 0 && n < 16; i = this.pNext[i]) if (this.pFirm[i] >= 0) {
      this.memNode[n] = this.fNode[this.pFirm[i]]; this.memWho[n] = i; this.memTaste[n++] = .5 + this.pTaste[i * WANTS + NEAR]
    }
    this.memN = n
  }
  /** free hours a week per adult, after work, travel, shopping, housework and small children */
  freeHours(adults: number, workers: number, minutes: number, care: number, shops: number) {
    return Math.max(6, (60 * adults - 27 * workers - minutes / 6 - (care ? 24 : 0)) / Math.max(1, adults) - 3 + 1.5 * shops)
  }
  /** how much noise bothers a household, against the average */
  /** how much bad air bothers a household, against the average */
  airy(h: number) { return .5 + this.likes(h, GREEN) }
  quiet(h: number) { return .1 + 1.8 * this.likes(h, QUIET) }
  /** Well-being of household h in unit u at a given rent, with or without a car, whichever suits it better there; memDrive says by how much. Call loadMembers first. */
  homeValue(h: number, u: number, rent: number, inc: number) {
    const n = this.node(u), size = this.hSize[h]
    let pain = 0, minutes = 0, gain = 0, less = 0, saved = 0, cost = 0, fares = 0
    for (let k = 0; k < this.memN; k++) {
      const foot = this.own(this.memWho[k], n, this.memNode[k]), b = this.buses.min(n, this.memNode[k]), fare = this.rides(foot, b) ? this.policy.fare : 0, w = this.rides(foot, b) ? b : foot
      const c = this.carMin(n, this.memNode[k]), x = w - c - (this.drive(c) - fare) / MINUTE
      pain += w * this.memTaste[k]; minutes += w; fares += fare
      if (x > gain) { gain = x; saved = w - c; less = saved * this.memTaste[k]; cost = this.drive(c) - fare }
    }
    const floor = 260 * Math.sqrt(size), fun = (.3 * this.likes(h, LIVELY) - .08) * this.dine[n]
    const live = (c: number, pain: number, minutes: number) => {
      const free = this.freeHours(this.memAdults, this.memN, minutes, this.memCare, this.access[n])
      return (c > floor ? Math.log(c / 1000) : Math.log(floor / 1000) - (floor - c) / 300) - .005 * pain + .3 * Math.log(free / 40) + fun * Math.min(1.5, free / 30)
    }
    const foot = live(inc - rent - fares, pain, minutes), wheels = live(inc - rent - fares - CAR * this.o.carCost - cost, pain - less, minutes - saved) + this.memJoy
    this.memDrive = wheels - foot
    return Math.max(foot, wheels) - .6 * Math.log(size)
      + .3 * (.5 + this.likes(h, SPACE)) * Math.log(CLASS_AREA[this.uCls[u]] / (20 + 18 * size))
      + .25 * this.likes(h, GREEN) * this.green[n] + .1 * this.access[n] + .4 * Math.log(this.wear(this.uPlot[u]))
      + this.services.feel(h, n) - this.resent(h) - NOISE * this.loud[this.uPlot[u]] * (this.storey(u) ? HUSH : 1) * this.quiet(h) - FUMES * this.air.stuffy[n] * this.airy(h) + .24 * h01(this.hUid[h], this.uPlot[u], 7, 0)
  }
  /** compares a random sample of empty homes with the present one */
  findHome(h: number, purpose: number, need = -1e9): boolean {
    const v = this.vacantRes, { samples } = this.o
    this.c.decisions++
    if (!v.length) return false
    const r = new Rng(this.o.seed, this.hUid[h], this.month, purpose), inc = this.income(h), cur = this.hUnit[h]
    this.loadMembers(h)
    let best = cur >= 0 ? this.homeValue(h, cur, this.uRent[cur], inc) + .12 : need, pick = -1, value = 0
    this.c.options += samples
    for (let k = 0; k < samples; k++) {
      const u = v[r.int(v.length)]
      if (this.uHh[u] >= 0 || this.uRent[u] > inc * .6) continue
      const x = this.homeValue(h, u, this.uRent[u], inc)
      if (x > best) { best = x; pick = u; value = x }
    }
    if (pick < 0) return false
    this.hU[h] = value
    this.moveTo(h, pick)
    return true
  }
  moveTo(h: number, u: number) {
    const old = this.hUnit[h]
    let min = 0
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) min += this.pMin[i]
    this.hWasRent[h] = old >= 0 ? this.uRent[old] : 0; this.hWasArea[h] = old >= 0 ? CLASS_AREA[this.uCls[old]] : 0; this.hWasMin[h] = min
    if (old >= 0) this.vacate(old)
    this.signed(u)
    this.uHh[u] = h; this.hUnit[h] = u; this.hOut[h] = 0; this.hLook[h] = 0; this.hMoved[h] = this.month; this.c.moves++
    this.decideCar(h)
  }
  /** a signed lease tells the neighbourhood what floor space is worth */
  signed(u: number) {
    const c = this.uCls[u], n = this.node(u), fld = c < RES ? this.rentRes : this.rentCom
    const seen = this.uRent[u] / CLASS_AREA[c] / this.wear(this.uPlot[u]) / this.front(c, this.uPlot[u], this.storey(u)) / 1.04
    const ratio = clamp(seen / (fld[n] * this.classFactor[c]), .8, 1.25)
    fld[n] *= 1 + (ratio - 1) * .15
  }

  removePerson(i: number, prev: number) {
    const h = this.pHh[i]
    if (prev < 0) this.hHead[h] = this.pNext[i]; else this.pNext[prev] = this.pNext[i]
    this.quit(i); this.hSize[h]--; this.pHh[i] = -1; this.pFree.push(i)
  }
  quit(i: number) {
    const f = this.pFirm[i]
    if (f >= 0) { this.fL[f] -= this.worthAt(i, f); this.fHeads[f]--; this.pFirm[i] = -1 }
    this.pCar[i] = 0; this.pBus[i] = 0; this.pBike[i] = 0; this.pMin[i] = 0
  }
  /** heir < 0: the household takes its money out of the city */
  dissolve(h: number, heir: number) {
    while (this.hHead[h] >= 0) this.removePerson(this.hHead[h], -1)
    if (this.hUnit[h] >= 0) this.vacate(this.hUnit[h])
    if (heir >= 0) {
      this.hCash[heir] += this.hCash[h]; this.heirs.set(this.hUid[h], this.hUid[heir]); this.slotOf.set(this.hUid[heir], heir)
    } else this.fromOutside(-this.hCash[h])
    this.hCash[h] = 0; this.hUnit[h] = -1; this.hSize[h] = 0; this.hUid[h] = 0; this.hFree.push(h)
  }

  /** accidents against usual streets: worn ones have more, up to 3.3 times as many */
  get danger() { return Math.exp(1.2 * (1 - Math.min(1.5, this.quality))) }

  demography() {
    const { o, month } = this, singles: number[] = []
    for (let h = 0; h < this.hTop; h++) {
      if (!this.hSize[h]) continue
      const uid = this.hUid[h]
      const at = this.hUnit[h] < 0 ? -1 : this.node(this.hUnit[h]), N = this.map.nodes, care = at < 0 ? 1 : this.services.cover[HOSPITAL * N + at]
      let prev = -1, head = -1, mate = -1, changed = false, adults = 0, kids = 0, young = 9999, leaver = -1, leaverPrev = -1, child = -1
      for (let i = this.hHead[h]; i >= 0;) {
        const next = this.pNext[i], a = ++this.pAge[i]
        if (a > 1300 || this.fatal.has(this.pUid[i]) || h01(o.seed, this.pUid[i], month, 11) < 8e-6 * (1.4 - .4 * care) * Math.exp(.095 * (a / 12 - 20))) {
          this.removePerson(i, prev); this.c.deaths++; this.hLook[h] = 1; changed = true; i = next; continue
        }
        if (a > 72 && a <= 228) {
          this.pSchool[i] += at < 0 ? .5 : this.services.cover[(a <= 144 ? SCHOOL : SECONDARY) * N + at]
          // children who grew up here carry their schooling into working life
          if (a === 228) this.pSkill[i] = clamp(this.pSkill[i] * (.75 + .25 * this.pSchool[i] / 156), .4, 2.5)
          if (a === 228 && degree(this.pTrade[i] = this.chooseTrade(i))) { this.pGoal[i] = this.pTrade[i]; this.pTrain[i] = TRAIN_MONTHS[this.pGoal[i]]; this.pTrade[i] = 0 }
        }
        if (a >= this.policy.retire * 12 && this.pFirm[i] >= 0) { this.quit(i); this.hLook[h] = 1 }
        if (a >= 228) { adults++; mate = head; head = i; if (a === 228) changed = true; if (a < young) { young = a; child = i; } } else kids++
        prev = i; i = next
      }
      if (!adults) { this.dissolve(h, -1); continue }
      if (changed) this.agree(h)
      if (adults === 2 && young > 264 && young < 504 && this.hUnit[h] >= 0 && kids < 4 && h01(o.seed, uid, month, 12) < .0085) {
        this.newPerson(h, 0, new Rng(o.seed, uid, month, 13), head, mate); this.c.births++; this.hLook[h] = 1
      }
      if (adults > 1 && young < 420) {
        // a grown child, at least 16 years younger than the oldest adult
        let old = 0, p = -1
        for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) { if (this.pAge[i] > old) old = this.pAge[i]; if (i === child) leaverPrev = p; p = i }
        if (old - young > 192 && this.pFirm[child] >= 0 && h01(o.seed, this.pUid[child], month, 14) < .05) leaver = child
      }
      if (leaver >= 0) this.moveOut(h, leaver, leaverPrev)
      else if (adults === 1 && this.hSize[h] >= 1 && young < 600 && this.hUnit[h] >= 0 && h01(o.seed, uid, month, 15) < .05) singles.push(h)
    }
    for (const a of singles) {
      if (!this.hSize[a] || this.hSize[a] > 3) continue
      const r = new Rng(o.seed, this.hUid[a], month, 16), pa = this.hHead[a]
      let best = 2.2, pick = -1
      for (let k = 0; k < 12; k++) {
        const b = singles[r.int(singles.length)]
        if (b === a || !this.hSize[b] || this.hSize[b] > 2) continue
        const pb = this.hHead[b]
        const d = Math.abs(this.pAge[pa] - this.pAge[pb]) / 48 + this.walkMin(this.node(this.hUnit[a]), this.node(this.hUnit[b])) / 30 + this.differ(a, b)
        if (d < best) { best = d; pick = b }
      }
      this.c.decisions++; this.c.options += 12
      if (pick >= 0) this.marry(a, pick)
    }
  }
  /** how far two households are apart in what they want from a home, from 0 to about 1.5 */
  differ(a: number, b: number) {
    let d = 0
    for (const t of [QUIET, GREEN, SPACE, LIVELY]) d += Math.abs(this.likes(a, t) - this.likes(b, t))
    return d * .3
  }
  marry(a: number, b: number) {
    if (CLASS_AREA[this.uCls[this.hUnit[b]]] > CLASS_AREA[this.uCls[this.hUnit[a]]]) [a, b] = [b, a]
    let tail = -1
    for (let i = this.hHead[b]; i >= 0; i = this.pNext[i]) { this.pHh[i] = a; tail = i }
    this.pNext[tail] = this.hHead[a]; this.hHead[a] = this.hHead[b]; this.hSize[a] += this.hSize[b]
    this.hHead[b] = -1; this.hSize[b] = 0; this.hLook[a] = 1; this.hCar[a] |= this.hCar[b]; this.agree(a)
    this.dissolve(b, a)
    this.travel(a)
  }
  moveOut(h: number, i: number, prev: number) {
    const g = this.blankHousehold(new Rng(this.o.seed, this.pUid[i], this.month, 17))
    const link = (from: number, before: number, to: number) => {
      if (before < 0) this.hHead[from] = this.pNext[i]; else this.pNext[before] = this.pNext[i]
      this.pNext[i] = this.hHead[to]; this.hHead[to] = i; this.pHh[i] = to; this.hSize[from]--; this.hSize[to]++
    }
    link(h, prev, g); this.agree(g); this.agree(h)
    if (this.findHome(g, 18, Math.log(.75) + .3 * Math.log(.6))) {
      const gift = Math.max(0, Math.min(this.hCash[h] * .2, 12000))
      this.hCash[h] -= gift; this.hCash[g] += gift
    } else { link(g, -1, h); this.agree(h); this.hUid[g] = 0; this.hUnit[g] = -1; this.hFree.push(g) }
  }

  // ---------- traffic ----------
  traffics() {
    const { traffic: t, o, month } = this, S = o.seed
    const list = o.days === 7 ? [0, 0, 0, 0, 0, 1, 2] : [0, 1, 2]
    t.setQuality(this.quality); this.hFare.fill(0, 0, this.hTop)
    this.sights = this.services.list.filter(f => f.mark >= 0 && f.opens <= month).map(f => ({ node: f.node, pull: Math.log(LANDMARKS[f.mark].draw * f.size * (.2 + this.services.condition(f) * f.quality)) }))
    for (let d = 0; d < list.length; d++) {
      const kind = list[d], go = [.93, .2, .07][kind], days = o.days === 7 || kind ? 1 : 5, key = month * 8 + d
      t.begin(this.pTop * 2.5 + this.hTop * 2 * OUT + this.fTop * 2 + this.buses.legs + 10)
      for (let i = 0; i < this.pTop; i++) {
        if (!this.pCar[i] || this.pHh[i] < 0) continue
        const x = hash(S, this.pUid[i], key, 21)
        if ((x & 1023) / 1024 > go) continue
        const a = this.node(this.hUnit[this.pHh[i]]), b = this.fNode[this.pFirm[i]]
        t.add(a, b, 27496 + ((x >>> 10 & 8191) - 4096) * TUNE.rush | 0); t.add(b, a, 62096 + ((x >>> 18 & 8191) - 4096) * TUNE.rush | 0)
      }
      for (let h = 0; h < this.hTop; h++) {
        const u = this.hUnit[h]
        if (u < 0) continue
        for (let k = 0; k < OUT; k++) {
          const x = hash(S, this.hUid[h], key, k ? 75 + k : 22)
          if ((x & 1023) / 1024 > this.often(h, k) * ON[k][kind]) continue
          const a = this.node(u), b = this.outing(h, k, x >>> 28), party = this.party(h, k)
          if (b < 0 || b === a) continue
          this.tripMin(h, a, b, party)
          if (means === 1) { this.buses.carry(a, b, party * days / 5); this.hFare[h] += this.payers(h, party) * 2 * days * this.policy.fare / TICKETS }
          if (means < 2) continue
          const at = FROM[k][+(kind > 0)] + (x >>> 10 & SPAN[k])
          t.add(a, b, at); t.add(b, a, at + STAY_OUT[k])
        }
      }
      // what the export firms make leaves by the nearest road out, one lorry for every eight at work
      if (!kind) for (let f = 0; f < this.fTop; f++) if (this.fSector[f] === EXPORT && this.fUnit[f] >= 0) for (let k = h01(S, this.fUid[f], key, 23) + this.fL[f] / 8 | 0; k > 0; k--) {
        const at = 25000 + (hash(S, this.fUid[f], key, 24 + k) & 16383) * 2, a = this.fNode[f], b = this.fExit[f]
        if (b < 0) break
        t.add(a, b, at); t.add(b, a, at + 5400)
      }
      this.buses.drive()
      this.c.trips += t.trips
      t.run()
    }
    t.learn(month, list.length); this.bikes.step(month)
    for (let h = 0; h < this.hTop; h++) if (this.hSize[h] && (this.hUid[h] + month) % 3 === 0) this.travel(h)
  }

  // ---------- neighbourhood ----------
  /** how busy the street in front of each plot is, from 0 to 1, following the traffic of recent months */
  loud: Float32Array
  /** how much more a firm gets done here than among an average number of other firms' staff nearby: they meet, share suppliers and find each other */
  buzz: Float32Array
  streets() {
    const { map: m, traffic: { flow } } = this
    if (this.o.noise) for (let p = 0; p < m.plots; p++) if (this.ready[p]) this.loud[p] += (1 - Math.exp(-(flow[m.plink[p]] + flow[m.plink[p] ^ 1]) / BUSY) - this.loud[p]) * (this.month < 3 ? 1 : .1)
  }
  loudAt(f: number) { return this.fUnit[f] < 0 ? 0 : this.passers(this.fUnit[f]) }
  fields() {
    const { map: m } = this, N = m.nodes
    const floor = f64(N), ground = f64(N), cap = f64(N), acc = f64(N), meals = f64(N), dineAcc = f64(N)
    for (let p = 0; p < m.plots; p++) {
      ground[m.pnode[p]] += m.area[p]
      if (this.bCls[p] >= 0) floor[m.pnode[p]] += this.space(p)
    }
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] === SHOP) cap[this.fNode[f]] += this.shopCap(f, this.fL[f]) * this.fPrice[f]; else if (this.fSector[f] === FOOD) meals[this.fNode[f]] += this.shopCap(f, this.fL[f]) * this.fPrice[f]
    this.streets()
    if (this.o.cluster) {
      const jobs = f64(N), near = f64(N)
      let all = 0, sum = 0
      for (let f = 0; f < this.fTop; f++) if (this.fSector[f] >= 0 && this.fSector[f] !== CITY && this.fUnit[f] >= 0) jobs[this.fNode[f]] += this.fL[f]
      for (let n = 0; n < N; n++) if (this.nodeOpen[n]) {
        for (let k = this.nearStart[n]; k < this.nearStart[n + 1]; k++) near[n] += jobs[this.nearNode[k]] * this.nearW[k]
        all += jobs[n]; sum += jobs[n] * Math.log(near[n] + 50)
      }
      for (let n = 0; n < N; n++) this.buzz[n] = clamp(BUZZ * (Math.log(near[n] + 50) - sum / Math.max(1, all)), -.15, .1)
    }
    // shops and restaurants a bus goes to count as well, and so do the customers it brings them
    const links = this.buses.nearer(), byBus = links && this.buses.spread(links, cap), eatByBus = links && this.buses.spread(links, meals)
    let mean = 0, nodes = 0
    for (let n = 0; n < N; n++) {
      if (!this.nodeOpen[n]) continue
      let s = 0, d = 0
      for (let k = this.nearStart[n]; k < this.nearStart[n + 1]; k++) { const b = this.nearNode[k], w = this.nearW[k]; s += cap[b] * w; d += meals[b] * w }
      if (byBus) { s += byBus[n]; d += eatByBus![n] }
      dineAcc[n] = d + 1
      acc[n] = s + 1; mean += s; nodes++
      const far = floor[n] / Math.max(1, ground[n])
      this.green[n] = 1 - Math.min(this.o.noise ? 4.5 : 2, far) / 1.5
      this.gate[n] = 1e9
      for (const x of m.exits) { const d = this.carMin(n, x); if (d < this.gate[n]) this.gate[n] = d }
    }
    mean /= nodes
    // twice a year each export firm looks for the best road out; what lies on its way differs by a few minutes, so they do not all choose the same one
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] === EXPORT && this.fUnit[f] >= 0 && (this.fExit[f] < 0 || (this.fUid[f] + this.month) % 6 === 0)) {
      let best = 1e9
      for (const x of m.exits) { const d = this.carMin(this.fNode[f], x) + DETOUR * h01(this.o.seed, this.fUid[f], x, 93); if (d < best) { best = d; this.fExit[f] = x } }
    }
    const buyers = links && this.buses.spread(links, this.spendAt.map((x, b) => x / Math.max(1, acc[b]))), eaters = links && this.buses.spread(links, this.foodAt.map((x, b) => x / Math.max(20000, dineAcc[b])))
    for (let n = 0; n < N; n++) {
      if (!this.nodeOpen[n]) continue
      let s = buyers?.[n] ?? 0, d = eaters?.[n] ?? 0
      for (let k = this.nearStart[n]; k < this.nearStart[n + 1]; k++) {
        const b = this.nearNode[k], w = this.nearW[k]
        s += this.spendAt[b] * w / Math.max(1, acc[b]); d += this.foodAt[b] * w / Math.max(20000, dineAcc[b])
      }
      this.reach[n] = s; this.reachFood[n] = d
      // measured in absolute terms: a village has little to offer, a big city a lot
      this.dine[n] = clamp(Math.log(dineAcc[n] / 60000 / this.level) * .5, -1, 3)
      this.access[n] = clamp(Math.log(acc[n] / (mean + 1)), -1, 1)
    }
    this.pressure()
    // rents spread slowly between neighbouring junctions
    for (const fld of [this.rentRes, this.rentCom]) {
      const old = fld.slice()
      for (let n = 0; n < N; n++) {
        let s = 0, c = 0
        if (this.nodeOpen[n]) for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const b = m.from[m.inLink[j]]; if (this.nodeOpen[b]) { s += old[b]; c++ } }
        if (c) fld[n] = old[n] * .95 + s / c * .05
      }
    }
    this.classVac.fill(0); this.classStock.fill(0); this.vacantRes = []; this.vacantCom = []
    for (let u = 0; u < this.uTop; u++) {
      if (this.uPlot[u] < 0) continue
      const c = this.uCls[u]
      this.classStock[c]++
      if (this.uHh[u] >= 0 || this.uFirm[u] >= 0) continue
      this.classVac[c]++
      ;(c < RES ? this.vacantRes : this.vacantCom).push(u)
      // an empty unit gets cheaper every month, down to what it costs to run
      if (this.uEmpty[u]++ > 0) {
        this.uRent[u] = Math.max(OPEX * CLASS_AREA[c], this.uRent[u] * .975)
        if (this.uEmpty[u] > 3 && this.uRent[u] < this.marketRent(u)) this.signed(u)
      }
    }
    this.sizes()
  }

  /** sizes that stand empty get cheaper relative to the others; the average stays put */
  sizes() {
    const F = this.classFactor
    for (const [a, b] of [[0, RES], [RES, CLASSES]]) {
      let area = 0, free = 0, sum = 0
      for (let c = a; c < b; c++) { area += this.classStock[c] * CLASS_AREA[c]; free += this.classVac[c] * CLASS_AREA[c] }
      if (!area) continue
      for (let c = a; c < b; c++) {
        F[c] *= 1 + clamp((free / area - this.classVac[c] / Math.max(1, this.classStock[c])) * .1, -.008, .008)
        sum += Math.log(F[c]) * this.classStock[c] * CLASS_AREA[c] / area
      }
      for (let c = a; c < b; c++) F[c] = clamp(F[c] / Math.exp(sum), .4, 2.5)
    }
  }

  /** landlords watch how much stands empty within walking distance and ask for more or less */
  pressure() {
    const N = this.map.nodes, all = [f64(N), f64(N)], free = [f64(N), f64(N)]
    for (let u = 0; u < this.uTop; u++) if (this.uPlot[u] >= 0) {
      const k = this.uCls[u] < RES ? 0 : 1, n = this.node(u), a = k ? CLASS_AREA[this.uCls[u]] : 1
      all[k][n] += a
      if (this.uHh[u] < 0 && this.uFirm[u] < 0) free[k][n] += a
    }
    // homes going up next door will soon compete too
    if (this.o.foresight) for (const p of this.projects) {
      free[p.cls < RES ? 0 : 1][this.map.pnode[p.plot]] += .75 * this.o.foresight * p.units * (p.cls < RES ? 1 : CLASS_AREA[p.cls])
      if (p.shops) free[1][this.map.pnode[p.plot]] += .75 * this.o.foresight * p.shops * CLASS_AREA[p.shopCls!]
    }
    for (let k = 0; k < 2; k++) for (let n = 0; n < N; n++) if (this.nodeOpen[n]) {
      let s = 0, v = 0
      for (let j = this.nearStart[n]; j < this.nearStart[n + 1]; j++) { const b = this.nearNode[j], w = this.nearW[j] ** 2; s += all[k][b] * w; v += free[k][b] * w }
      const usual = k ? .07 : .05
      if (s > 0) (k ? this.rentCom : this.rentRes)[n] *= 1 + clamp((usual - v / s) * .3, -.015, .015) * this.o.rentSpeed
    }
  }

  // ---------- firms ----------
  shopCap(f: number, L: number) { return (this.fSector[f] === FOOD ? FOOD_K : this.fSector[f] === HOTEL ? HOTEL_K : SHOP_K) * this.prod(f) * Math.max(0, L) ** .85 }
  /** what a place does for an export firm: the way out of town, and other firms nearby */
  spot(n: number) { return (1 - .004 * this.gate[n]) * (1 + this.buzz[n]) }
  /** what a place does for an office: clients and partners within a short walk */
  desk(n: number) { return Math.max(.4, 1 + MEET * this.buzz[n]) * this.fresh(n) }
  /** what clean air does for shops, restaurants, hotels and research, against the average place in town */
  fresh(n: number) { return 1 - SPOIL * this.air.foul[n] }
  /** profit-maximising staff and the monthly profit at a given location */
  plan(f: number, node: number, area: number, wage: number, loud: number): [number, number] {
    const s = this.fSector[f], room = area / this.headArea(f)
    if (s === EXPORT) {
      const k = this.made(f, 1) * this.prod(f) * this.fHope[f] * this.spot(node), pow = this.fHeavy[f] ? FACTORY.power : .7, cost = wage + this.equip(f)
      const L = Math.min(room, (pow * k / cost) ** (1 / (1 - pow)))
      return [L, k * L ** pow - cost * L - this.overhead(f)]
    }
    if (s === CARE) {
      const L = Math.min(room, this.month < 2 ? 4 : 10, this.careGap[node] / KIDS_PER_CARER)
      return [L, (this.fPrice[f] * KIDS_PER_CARER - 400 - wage) * L - this.overhead(f)]
    }
    if (s === HOTEL) {
      const L = Math.min(area / HOTEL_AREA, HOTEL_STAFF), real = L * Math.min(1, .9 * this.guestsPerBed * Math.sqrt(this.pull[node]))
      return [real, this.shopCap(f, real) * (this.fPrice[f] - HOTEL_IMPORT) - wage * real - this.overhead(f)]
    }
    if (s === SHOP || s === FOOD) {
      const p = this.fPrice[f], sales = this.month < 2 ? 1 : Math.min(1.3, (s === FOOD ? this.reachFood : this.reach)[node] * (1 + PASSERS * loud) * this.fresh(node))
      const L = Math.min(room, s === FOOD ? 9 : 14)
      const real = Math.min(L, L * sales)
      return [real, this.shopCap(f, real) * (p - (s === FOOD ? FOOD_IMPORT : IMPORT)) - wage * real - this.overhead(f)]
    }
    const k = s === LAB ? LAB_K * this.fA[f] * this.fHope[f] * (1 + this.buzz[node]) * this.fresh(node) : s === OFFICE ? this.deskwork(f, node) * this.fHope[f] : BUILD_K * this.prod(f) * this.fHope[f] * (1 - MATERIAL)
    const L = Math.min(room, (.7 * k / wage) ** (1 / .3))
    return [L, k * L ** .7 - wage * L - this.overhead(f)]
  }
  /** 0 the centre, 1 the inner ring, 2 the outskirts */
  zone(node: number) { const d = this.centreDist[node]; return d < CENTRE ? 0 : d < INNER ? 1 : 2 }
  maxFloors(node: number) { const { policy: P } = this; return [P.floorsCentre, P.floorsInner, P.floorsOuter][this.zone(node)] }
  /** may someone who pollutes this much (0 to 2) move in here? Whoever is there already may stay. */
  allows(node: number, fumes: number) { const { policy: P } = this; return fumes <= [P.fumesCentre, P.fumesInner, P.fumesOuter][this.zone(node)] }
  fumes(f: number) { return this.fHeavy[f] ? 2 : this.fSector[f] === EXPORT ? 1 : 0 }

  /** on a trial, a founder only looks: nothing is signed yet */
  findPremises(f: number, trial = false) {
    const v = this.vacantCom, cur = this.fUnit[f], r = new Rng(this.o.seed, this.fUid[f], this.month, 31), w = this.fWage[f], fumes = this.fumes(f)
    // a hotel stays where it is; new ones open with a house of their own
    if (this.fSector[f] === HOTEL) { if (cur < 0) this.checkIn(f, v.find(u => this.uFirm[u] < 0 && this.bInn[this.uPlot[u]])); return }
    let best = cur >= 0 ? this.plan(f, this.fNode[f], CLASS_AREA[this.uCls[cur]], w, this.loudAt(f))[1] - this.uRent[cur] * .95 + 600 : -4000, pick = -1
    this.c.decisions++
    if (!v.length) return
    this.c.options += 30
    for (let k = 0; k < 30; k++) {
      const u = v[r.int(v.length)]
      // no workshops under homes
      if (this.uFirm[u] >= 0 || this.bInn[this.uPlot[u]] || !this.allows(this.node(u), fumes) || fumes && this.bCls[this.uPlot[u]] < RES || VISITED.has(this.fSector[f]) && this.map.rear(this.uPlot[u])) continue
      const x = this.plan(f, this.node(u), CLASS_AREA[this.uCls[u]], w, this.passers(u))[1] - this.uRent[u]
      if (x > best) { best = x; pick = u }
    }
    if (pick < 0) return
    if (cur >= 0) this.vacate(cur)
    if (!trial) this.signed(pick)
    this.uFirm[pick] = f; this.fUnit[f] = pick; this.fNode[f] = this.node(pick)
  }

  /** hotel f moves into a house that is free */
  checkIn(f: number, u?: number) { if (u !== undefined && u >= 0) { this.signed(u); this.uFirm[u] = f; this.fUnit[f] = u; this.fNode[f] = this.node(u) } }
  /** guests a hotel of so many m² can take a month */
  static beds(area: number) { return HOTEL_K * Math.min(area / HOTEL_AREA, HOTEL_STAFF) ** .85 }
  /** a hotel opens in a house of its own, with money from outside */
  openInn(p: number) {
    const r = new Rng(this.o.seed, p, this.month, 67), f = this.newFirm(HOTEL, r, -1, OPENING)
    this.fromOutside(OPENING); this.checkIn(f, this.bFirst[p]); this.fTarget[f] = 4; this.c.opened++
  }
  /** what a night costs in a hotel of so many m² that is as full as it should be */
  fare(area: number) { return 1.12 * (HOTEL_IMPORT + (this.meanWageNow * area / HOTEL_AREA + FIXED[HOTEL] + this.nightRent * area) / (BOOKED * Sim.beds(area))) }
  /** average rent of business premises */
  get nightRent() { let s = 0, n = 0; for (let k = 0; k < this.map.placed; k++) if (this.nodeOpen[k]) { s += this.rentCom[k]; n++ } return s / Math.max(1, n) }
  /** Investors look at how many guests there are for the hotels in town. They reopen one that is empty, enlarge one, or build another where guests like to stay. */
  hostels(yieldNeed: number) {
    const { map: m, month, o } = this, sizes = [RES, RES + 1, RES + 2], beds = sizes.map(c => Sim.beds(CLASS_AREA[c])), empty: number[] = [], grows: number[] = [], most = Math.min(.45, this.policy.maxCoverage)
    let room = 0
    for (const x of this.projects) if (x.inn) room += Sim.beds(CLASS_AREA[x.cls])
    for (let p = 0; p < m.plots; p++) if (this.bInn[p]) {
      const u = this.bFirst[p]
      if (u < 0) continue
      if (this.uFirm[u] < 0) { if (this.uEmpty[u] > SHUT) this.bInn[p] = 0; else empty.push(p); continue }
      room += Sim.beds(CLASS_AREA[this.uCls[u]])
      if (this.uCls[u] < RES + 2) grows.push(p)
    }
    // as many as would come at a fair price, which is not today's where there are too few hotels
    const lack = this.callers * (ELSE_NIGHT / (this.fare(CLASS_AREA[RES + 1]) + this.policy.touristTax)) ** 1.3 / BOOKED - room
    if (lack < beds[0] * .6) return
    if (empty.length) return this.openInn(empty.reduce((a, b) => this.pull[m.pnode[a]] >= this.pull[m.pnode[b]] ? a : b))
    // a larger house in place of the best of the small ones
    for (const p of grows.sort((a, b) => this.pull[m.pnode[b]] - this.pull[m.pnode[a]])) {
      const u = this.bFirst[p], c = this.uCls[u] + 1, gross = CLASS_AREA[c] / SHELL, floors = Math.max(this.bFloors[p], Math.ceil(gross / (most * m.area[p]))), cost = (gross - CLASS_AREA[c - 1] / SHELL) * BUILD_COST * this.buildPrice, own = this.plotOwner(p), equity = cost * .3
      if (floors > this.maxFloors(m.pnode[p]) || lack < (beds[c - RES] - beds[c - RES - 1]) * .8 || this.bHeld[p] || own >= 0 && this.hCash[own] < equity) continue
      if (own >= 0) this.hCash[own] -= equity
      this.fromOutside(own < 0 ? cost : cost - equity); this.bDebt[p] += cost * .7; this.pool += cost
      this.bodies.delete(p); this.bFloors[p] = floors; this.bCover[p] = gross / floors / m.area[p]; this.bCls[p] = this.uCls[u] = c; this.uRent[u] = this.marketRent(u)
      return
    }
    const size = lack > beds[2] * .8 ? 2 : lack > beds[1] * .8 ? 1 : 0, cls = RES + size, wet = this.services.cover, r = new Rng(o.seed, 5, month, 68), gross = CLASS_AREA[cls] / SHELL
    let best = 0, pick = -1, floors = 0, cover = 0, cost = 0
    for (let k = 0; k < 80; k++) {
      const p = r.int(m.plots), n = m.pnode[p], A = m.area[p]
      if (!this.ready[p] || A < 400 || A > 3000 || this.bBusy[p] || this.bPub[p] || this.bHeld[p] || this.bInn[p] || m.site[p] || m.rear(p) || m.aside(p) || [4, 5, 7].some(w => wet[w * m.nodes + n] < .3)) continue
      const f = Math.max(2, Math.ceil(gross / (most * A))), foot = gross / f
      if (f > this.maxFloors(n)) continue
      const price = gross * BUILD_COST * (1 + .035 * (f - 1) ** 1.3) * this.buildPrice + foot * m.slope[p] * GROUNDWORK * this.buildPrice * clamp(Math.sqrt(foot) / LOT, .5, 4)
      // where guests like to stay, they pay more
      const v = this.pull[n] * beds[size] * STAY * 12 / yieldNeed - price - this.asks(p)
      if (v > best) { best = v; pick = p; floors = f; cover = foot / A; cost = price }
    }
    if (pick < 0) return
    const land = this.asks(pick), v = this.bLand[pick]
    this.fromOutside(land + cost); this.buyPlot(pick, land); this.setOwner(pick, -1); this.bLand[pick] = v; this.bDebt[pick] = (cost + land) * .7
    this.bBusy[pick] = 1; this.classPipe[cls]++; this.c.started++; this.begun += cost
    this.projects.push({ plot: pick, cls, units: 1, inn: 1, floors, cover, cost, left: cost, escrow: cost })
  }

  firms() {
    const { month } = this
    // people elsewhere who would come if only they found a job count as applicants too
    const abroad = 5 * this.o.openLabour * this.waiting
    let tech = 0, staff = 0
    this.steadyBacklog += (this.backlog - this.steadyBacklog) * .04
    for (let f = 0; f < this.fTop; f++) {
      const s = this.fSector[f]
      if (s < 0) continue
      const w = this.fWage[f]
      // every firm has better and worse years
      if (s !== CITY) this.fA[f] = Math.exp(Math.log(this.fA[f]) * .99 + .017 * new Rng(this.o.seed, this.fUid[f], month, 33).normal())
      // unfilled jobs push pay up, a queue of applicants lets it drift down
      if (this.fPosted[f] > 0 && this.fVac[f] > this.fPosted[f] * .5) this.fWage[f] = w * (1 + .02 * this.o.wageSpeed * this.fVac[f] / this.fPosted[f])
      else {
        // applicants in this trade, not in the city as a whole; nobody pays far above the market without need
        const spare = this.tradeSpare[this.fTrade[f]] + abroad, over = w / this.tradeWage[this.fTrade[f]] - 1.04
        this.fWage[f] = w * (1 - ((spare > .035 ? Math.min(.01, (spare - .035) * .15) : 0) + (over > 0 ? Math.min(.004, over * .05) : 0)) * this.o.wageSpeed)
      }
      if (s === CITY) continue
      this.fTech[f] = 1 + (this.fTech[f] - 1) * TECH_FADE; tech += this.fTech[f] * this.fL[f]; staff += this.fL[f]
      // owners with reserves count on prices and orders to come back; sluggish ones wait longest, those out of money cannot
      const now = this.outlook(f), rate = !this.o.patience ? 1 : this.fCash[f] < 0 ? .3 : (s === BUILD ? .03 : .06) * 2 ** this.fMind[f], load = s === BUILD ? clamp(this.backlog / 3, .3, 1) : s === LAB ? this.labLoad : s === OFFICE ? this.law(f) ? this.lawLoad : this.officeLoad : 1
      this.fHope[f] += (now - this.fHope[f]) * rate; this.fLoad[f] += (load - this.fLoad[f]) * rate
      if (this.fUnit[f] < 0 || (this.fUid[f] + month) % 12 === 0) this.findPremises(f)
      if (this.fUnit[f] < 0) { this.fTarget[f] = 0; if (++this.fNoRoom[f] > 4) this.closeFirm(f); continue }
      this.fNoRoom[f] = 0
      const area = CLASS_AREA[this.uCls[this.fUnit[f]]]
      let want: number
      if (s === CARE) {
        const cost = (this.fWage[f] + 400) / KIDS_PER_CARER + (this.overhead(f) + this.fRent[f]) / Math.max(15, this.fKids[f])
        this.fPrice[f] += (cost * 1.12 - this.fPrice[f]) * .1
        want = Math.min(Math.max(1, this.fDemand[f] * 1.05 / KIDS_PER_CARER), area / HEAD_AREA)
      } else if (s === SHOP || s === FOOD || s === HOTEL) {
        const k = s === FOOD ? FOOD_K : s === HOTEL ? HOTEL_K : SHOP_K, mc = (s === FOOD ? FOOD_IMPORT : s === HOTEL ? HOTEL_IMPORT : IMPORT) + this.fWage[f] / (.85 * k * this.prod(f) * Math.max(1, this.fL[f]) ** -.15)
        const busy = clamp(this.fDemand[f] / Math.max(1, this.shopCap(f, this.fL[f])), .5, 1.6)
        // hotels have few staff and much house: they have to earn rent and overheads back on every night
        const full = s === HOTEL ? HOTEL_IMPORT + (this.fWage[f] * this.fL[f] + this.overhead(f) + this.fRent[f]) / Math.max(1, .85 * this.shopCap(f, this.fL[f])) : mc
        this.fPrice[f] += (Math.min(full, 600) * (s === HOTEL ? 1.12 : 1.2) * Math.sqrt(busy) - this.fPrice[f]) * .15
        want = this.fL[f] < 1 ? 2 : Math.max(1, (this.fDemand[f] * 1.08 / (k * this.prod(f))) ** (1 / .85))
        want = Math.min(want, area / (s === HOTEL ? HOTEL_AREA : HEAD_AREA))
      } else {
        want = this.plan(f, this.fNode[f], area, this.fWage[f], this.loudAt(f))[0]
        if (s === BUILD) want = Math.max(1, want * this.fLoad[f])
      }
      if (this.o.invest) this.invest(f, want)
      this.staffing(f, want)
      this.c.decisions++
    }
    if (staff > 0) this.meanTech = tech / staff
    let pop = 0
    for (let h = 0; h < this.hTop; h++) pop += this.hSize[h]
    this.services.staff(pop, this.cityPlan / Math.max(1, this.meanWageNow), this.offices)
    this.found()
  }
  /** Better technology saves labour. Owners look at it once a year, and every quarter when demand falls; they buy if the wages saved repay it soon enough. */
  invest(f: number, want: number) {
    const s = this.fSector[f], L = this.fL[f]
    if (s === CARE || s === LAB || this.fDue[f] > 0 || this.month < 12 || L < 1) return
    const worried = want < L * .95
    if ((this.fUid[f] + this.month) % (worried ? 3 : 12)) return
    const cost = TECH_STEP * WAGE0 * L * TECH_COST * this.fTech[f] ** 3 * this.labPrice, months = 48 * 1.4 ** this.fMind[f] * 1.12 / (1 + 4 * this.world.interest)
    this.c.decisions++
    if (TECH_STEP * this.fWage[f] * L * months < cost || this.fCash[f] < cost * .3) return
    this.fDue[f] = cost; this.fRate[f] = cost / 12; this.c.invested++
  }
  /** An owner extrapolates the trend, then changes staff only if the gain over the time they expect it to last beats the cost of hiring or dismissing. */
  staffing(f: number, want: number) {
    const t = this.fMind[f], L = this.fTarget[f], { temper, staffCost } = this.o
    if (temper) {
      if (this.fWant[f] > 0) this.fTrend[f] += (clamp(want / this.fWant[f] - 1, -.2, .2) - this.fTrend[f]) * .3
      this.fWant[f] = want
      want *= 1 + clamp(this.fTrend[f] * 4 * 6 ** t, -.5, .5)
    }
    if (staffCost && L > 0) {
      const months = 10 * 2.5 ** t, power = [EXPORT, BUILD, LAB, OFFICE].includes(this.fSector[f]) ? 3.3 : 1.2
      // owners short of cash cannot afford to wait
      const pressed = this.fCash[f] < 0
      const low = pressed ? 1 : Math.max(0, 1 - SEVERANCE * staffCost / months) ** power, high = (1 + HIRING * staffCost / months) ** power
      if (want < L) want = Math.min(L, want / Math.max(.2, low)); else want = Math.max(Math.min(L, want), want / high)
    }
    this.fTarget[f] += clamp((want - L) * .25 * 2.5 ** t, (-.12 * L - .2) * 2.5 ** t, (.15 * L + 1) * 2.5 ** t)
  }

  /** would-be founders look at a few empty premises and start only if the figures work there; their own talent shows later */
  found() {
    const { o, month } = this, r = new Rng(o.seed, 3, month, 32), tries = Math.ceil(this.hTop * .0137 * o.drive), wage = this.meanWage()
    for (let k = 0; k < tries; k++) {
      const s = [EXPORT, SHOP, BUILD, FOOD, CARE, LAB, HOTEL, OFFICE][r.int(8)]
      this.c.decisions++
      // hotels come with their house
      if (s === HOTEL) continue
      if (s === LAB && !this.services.university) continue
      if (s === BUILD && Math.min(this.backlog, this.steadyBacklog) < 5) continue
      // of two residents who might, the more enterprising one tries
      let owner = -1
      for (let j = 0; j < 2; j++) { const h = r.int(this.hTop); if (this.hSize[h] && this.hCash[h] >= 50000 && (owner < 0 || this.likes(h, VENTURE) > this.likes(owner, VENTURE))) owner = h }
      // a factory takes investors from outside
      const heavy = o.merge && s === EXPORT && r.next() < FACTORY.share, capital = heavy ? FACTORY.cash : 40000
      if (heavy) owner = -1
      const f = this.newFirm(s, r, owner, capital, s === OFFICE && this.services.university && h01(o.seed, month, k, 61) < LAW_SHARE), talent = this.fA[f]
      this.fHeavy[f] = +heavy
      if (heavy) this.fTarget[f] = FACTORY.start
      this.fA[f] = 1; this.fWage[f] = (this.tradeWage[this.fTrade[f]] || wage) * 1.01
      this.findPremises(f, true)
      const u = this.fUnit[f], hurdle = 1500 + 3000 * r.next()
      if (u < 0 || this.plan(f, this.fNode[f], CLASS_AREA[this.uCls[u]], this.fWage[f], this.loudAt(f))[1] - this.uRent[u] < (s === CARE || s === FOOD ? hurdle * .4 : hurdle)) {
        if (u >= 0) this.uFirm[u] = -1
        this.fUnit[f] = -1; this.fSector[f] = -1; this.fCash[f] = 0; this.fFree.push(f)
        continue
      }
      this.signed(u)
      if (owner < 0) this.fromOutside(capital); else this.hCash[owner] -= 40000
      this.fA[f] = talent; this.c.opened++
    }
  }
  /** people who find no job for months open a small business in their trade, with savings and a loan; a modest living beats support */
  startups() {
    const { month, o } = this, sector = [[SHOP, FOOD, OFFICE], [EXPORT], [CARE], [CARE], [BUILD], [LAB], [OFFICE]]
    if (month < 12 || !o.startups) return
    for (let i = 0; i < this.pTop; i++) {
      if (this.pHh[i] < 0 || this.pFirm[i] >= 0 || this.pIdle[i] < 5 || (this.pUid[i] + month) % 4) continue
      const h = this.pHh[i], own = Math.min(this.hCash[h] * .6, 30000)
      this.c.decisions++
      if (this.hUnit[h] < 0 || own < 6000 || degree(this.pTrade[i]) && !this.services.university || this.pTaste[i * WANTS + VENTURE] < .5) continue
      const r = new Rng(o.seed, this.pUid[i], month, 59), kinds = sector[this.pTrade[i]], f = this.newFirm(kinds[r.int(kinds.length)], r, h, own + 20000, this.pTrade[i] === LAWYER), talent = this.fA[f]
      this.fA[f] = 1; this.fSolo[f] = 1
      this.findPremises(f, true)
      const u = this.fUnit[f], living = this.net(this.fWage[f] * this.pSkill[i]) - this.policy.support
      if (u < 0 || this.plan(f, this.fNode[f], CLASS_AREA[this.uCls[u]], this.fWage[f], this.loudAt(f))[1] - this.uRent[u] < -.6 * living) {
        if (u >= 0) this.uFirm[u] = -1
        this.fUnit[f] = -1; this.fSector[f] = -1; this.fCash[f] = 0; this.fFree.push(f)
        continue
      }
      this.signed(u)
      this.fA[f] = talent; this.fLoan[f] = 20000; this.fromOutside(20000); this.hCash[h] -= own; this.fTarget[f] = 1.5
      this.fVac[f] = 1; this.hire(i, f, true); this.c.opened++; this.c.selfmade++
    }
  }
  mood(f: number) { return Math.min(2, (this.fMind[f] + 1) * 1.5 | 0) }
  closing: number[] = []
  closeFirm(f: number) {
    if (this.fSector[f] !== CITY) this.c[(['slowLost', 'midLost', 'fastLost'] as const)[this.mood(f)]]++
    const o = this.firmOwner(f)
    if (this.fCash[f] > 0 && o >= 0) this.hCash[o] += this.fCash[f]; else this.fromOutside(-this.fCash[f])
    this.fCash[f] = 0
    if (this.fUnit[f] >= 0) this.vacate(this.fUnit[f])
    this.fUnit[f] = -1; this.fSector[f] = -1; this.fDemand[f] = 0
    if (this.fHeads[f] > 0) this.closing.push(f); else this.fFree.push(f)
    this.c.closed++
  }

  unemployment() {
    let s = 0, u = 0
    for (let i = 0; i < this.pTop; i++) if (this.pHh[i] >= 0 && (this.pFirm[i] >= 0 || this.seeksWork(i))) { s++; if (this.pFirm[i] < 0) u++ }
    return s ? u / s : 0
  }

  dismiss(i: number, f: number) {
    if (this.month > 6) {
      const pay = SEVERANCE * this.o.staffCost * this.fWage[f] * this.worthAt(i, f)
      if (this.fSector[f] === CITY) { this.cityCash -= pay; this.accounts.add(this.services.payer(f), STAFF, -pay) } else { this.fCash[f] -= pay; this.fChurn[f] += pay }
      this.hCash[this.pHh[i]] += pay
    }
    this.c.fired++; this.quit(i)
  }
  /** agencies and training come from outside */
  recruit(i: number, f: number, sign: number) {
    if (this.month <= 6) return
    const pay = sign * HIRING * this.o.staffCost * this.fWage[f] * this.worthAt(i, f)
    if (this.fSector[f] === CITY) { this.cityCash -= pay; this.accounts.add(this.services.payer(f), STAFF, -pay) } else { this.fCash[f] -= pay; this.fChurn[f] += pay }
    this.fromOutside(-pay); this.c.imports += pay
  }

  /** parents of small children look for a place they can reach and afford; failing that, one of them stays home */
  childcare() {
    const { month, o } = this, wait = f64(this.map.nodes), centres: number[] = []
    this.fKids.fill(0)
    const asked = f32(this.fTop)
    for (let i = 0; i < this.pTop; i++) if (this.pCare[i] >= 0) {
      const f = this.pCare[i]
      if (this.pHh[i] < 0 || this.pAge[i] >= 60 || this.fSector[f] !== CARE || this.fKids[f] >= this.fL[f] * KIDS_PER_CARER * 1.3) this.pCare[i] = -1; else this.fKids[f]++
    }
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] === CARE && this.fUnit[f] >= 0) centres.push(f)
    for (let h = 0; h < this.hTop; h++) {
      if (!this.hSize[h] || this.hUnit[h] < 0) continue
      let small = 0, open = 0, low = -1, idle = false, stay = -1
      for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) {
        const a = this.pAge[i]
        if (a < 60) { small++; if (this.pCare[i] < 0) open++ } else if (a >= 228) {
          if (this.pStay[i]) { stay = i; this.pStay[i] = 0 }
          if (a < 780 && !this.seeksWork(i) || a >= 780) idle = true
          else if (low < 0 || this.pSkill[i] < this.pSkill[low]) low = i
        }
      }
      if (!small || !open || idle || low < 0) continue
      const n = this.node(this.hUnit[h]), r = new Rng(o.seed, this.hUid[h], month, 34)
      const worth = this.net(this.meanWageNow * this.pSkill[low]) - 300
      let best = 1e9, pick = -1, wish = -1, top = 1e9
      for (let k = 0; k < Math.min(24, centres.length); k++) {
        const f = centres[r.int(centres.length)], t = this.tripMin(h, n, this.fNode[f])
        if (t > 25) continue
        const x = this.fPrice[f] * (1 - this.policy.childcare) + 12 * t
        if (x < top) { top = x; wish = f }
        if (x < best && this.fKids[f] + open <= Math.max(5, this.fL[f] * KIDS_PER_CARER)) { best = x; pick = f }
      }
      this.c.decisions++
      if (wish >= 0 && top * small < worth) asked[wish] += open
      if (pick >= 0 && best * small < worth) {
        for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) if (this.pAge[i] < 60 && this.pCare[i] < 0) { this.pCare[i] = pick; this.fKids[pick]++ }
        continue
      }
      if (stay >= 0) low = stay
      // what a new centre would charge decides whether these parents are customers for it
      if (1100 * (1 - this.policy.childcare) * small < worth) wait[n] += open
      this.pStay[low] = 1
      if (this.pFirm[low] >= 0) { this.quit(low); this.hLook[h] = 1 }
    }
    for (const f of centres) this.fDemand[f] = Math.max(this.fKids[f], this.fKids[f] + asked[f] * .5)
    for (let n = 0; n < this.map.nodes; n++) if (this.nodeOpen[n]) {
      let s = 0
      for (let k = this.nearStart[n]; k < this.nearStart[n + 1]; k++) s += wait[this.nearNode[k]] * Math.sqrt(this.nearW[k])
      this.careGap[n] = s * .6
    }
  }

  /** people without work for months learn a trade that is short, if they can pay for it */
  training() {
    const { month, o, policy: P } = this, sum = f64(TRADES.length), staff = f64(TRADES.length), idle = f64(TRADES.length)
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] >= 0) { const t = this.fTrade[f]; sum[t] += this.fWage[f] * this.fL[f]; staff[t] += this.fL[f] }
    for (let t = 0; t < TRADES.length; t++) if (staff[t] > 1) this.tradeWage[t] += (sum[t] / staff[t] - this.tradeWage[t]) * .3
    const learners = f64(TRADES.length), all = () => idle.reduce((a, x) => a + x, 0)
    for (let i = 0; i < this.pTop; i++) {
      if (this.pHh[i] < 0) continue
      if (this.pTrain[i]) {
        learners[this.pGoal[i]]++
        if (--this.pTrain[i] === 0) { if (this.pFirm[i] >= 0) this.quit(i); this.pTrade[i] = this.pGoal[i]; this.c.trained++ }
        continue
      }
      if (this.pFirm[i] >= 0 || !this.seeksWork(i)) { this.pIdle[i] = 0; continue }
      this.pIdle[i] = Math.min(99, this.pIdle[i] + 1); idle[this.pTrade[i]]++
    }
    // anyone can do a job that needs no trade, so everybody without work competes for it
    for (let t = 0; t < TRADES.length; t++) { const q = t ? idle[t] : all(); this.tradeSpare[t] = q / Math.max(20, q + (t ? staff[t] : staff.reduce((a, x) => a + x, 0))) }
    if (month < 12 || !o.trades) return
    for (let i = 0; i < this.pTop; i++) {
      if (this.pHh[i] < 0 || this.pTrain[i] || this.pJail[i] || this.pAge[i] > 660) continue
      // people in work learn in the evenings, at their own cost and at half the speed; they think about it once a year
      const busy = this.pFirm[i] >= 0
      if (busy ? this.pAge[i] > 540 || (this.pUid[i] + month) % 12 : this.pIdle[i] < 3 || (this.pUid[i] + month) % 3) continue
      const mine = this.tradeWage[this.pTrade[i]]
      let pick = 0, gap = 0
      for (let t = 1; t < TRADES.length; t++) if (t !== this.pTrade[i] && this.able(i, t)) {
        if (h01(this.pUid[i], t, 60, 0) > .4) continue
        if (degree(t) && this.taught(i, UNIVERSITY) < .3) continue
        const months = TRAIN_MONTHS[t] * (degree(t) ? 1 : 1 - SCHOOLED * this.taught(i, VOCATIONAL)), own = degree(t) ? 0 : TRAIN_FEE * months * (busy ? 1 : 1 - P.retrain)
        if (this.hCash[this.pHh[i]] < own * 1.5 + 1500) continue
        // jobs waiting in the trade, or a slump used to move up: five years of better pay must cover the fee
        const waiting = learners[t] + idle[t], short = this.tradeOpen[t] - waiting, room = waiting < staff[t] * .06
        const years = Math.min(60, 780 - this.pAge[i]), g = (this.net(this.tradeWage[t]) - this.net(mine)) * years * (.6 + .8 * h01(this.pUid[i], t, 50, 0)) + (busy ? -mine * 6 : short > 0 ? 3 * mine : 0) - own
        if ((short > 0 || room) && g > gap) { gap = g; pick = t }
      }
      this.c.decisions++
      if (!pick) continue
      this.pTrain[i] = Math.max(2, Math.round(TRAIN_MONTHS[pick] * (degree(pick) ? 1 : 1 - SCHOOLED * this.taught(i, VOCATIONAL)))) * (busy ? 2 : 1); this.pGoal[i] = pick; this.pIdle[i] = 0; learners[pick]++
    }
  }

  /** a trade opens its own jobs, and some helper jobs in others */
  suits(i: number, f: number) {
    const t = this.fTrade[f]
    return t === 0 || t === this.pTrade[i] || h01(this.pUid[i], this.fUid[f], 51, 0) < HELPERS[t]
  }

  jobs() {
    const { month, o } = this
    for (let i = 0; i < this.pTop; i++) {
      const f = this.pFirm[i]
      if (f < 0) continue
      if (this.fSector[f] < 0) { this.quit(i); this.hLook[this.pHh[i]] = 1; continue }
      const over = this.fL[f] - this.fTarget[f]
      if (over > this.worthAt(i, f) && !(this.fSolo[f] && this.fOwner[f] === this.pHh[i]) && h01(o.seed, this.pUid[i], month, 41) < over / this.fL[f] * 1.5) { this.dismiss(i, f); this.hLook[this.pHh[i]] = 1 }
    }
    for (const f of this.closing) this.fFree.push(f)
    this.closing = []
    const posts: number[] = []
    for (let f = 0; f < this.fTop; f++) {
      if (this.fSector[f] < 0) continue
      const room = this.fUnit[f] >= 0 ? CLASS_AREA[this.uCls[this.fUnit[f]]] / this.headArea(f) * 1.15 : 1e9
      const v = Math.max(0, Math.min(Math.round(this.fTarget[f] - this.fL[f]), room - this.fHeads[f] | 0))
      this.fVac[f] = this.fPosted[f] = v
      for (let k = Math.min(v, 6); k > 0; k--) posts.push(f)
    }
    this.posts = posts
    for (const l of this.postsBy) l.length = 0
    for (const f of posts) this.postsBy[this.fTrade[f]].push(f)
    const start = this.pTop ? hash(o.seed, month, 42, 0) % this.pTop : 0
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < this.pTop; k++) {
      const i = (k + start) % this.pTop
      if (this.pHh[i] < 0 || !this.seeksWork(i) || this.hUnit[this.pHh[i]] < 0) continue
      if (this.pFirm[i] < 0 ? pass === 0 : pass === 1 && (this.pUid[i] + month) % 12 === 0) this.findJob(i)
    }
    // jobs still open after everyone has looked
    this.tradeOpen.fill(0)
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] >= 0) this.tradeOpen[this.fTrade[f]] += this.fVac[f]
  }
  posts: number[] = []
  wage0 = WAGE0
  /** share of would-be newcomers per household held back only by lack of a job */
  waiting = 0
  findJob(i: number) {
    const { posts, o } = this, r = new Rng(o.seed, this.pUid[i], this.month, 43), home = this.node(this.hUnit[this.pHh[i]]), cur = this.pFirm[i]
    this.c.decisions++
    if (!posts.length) return
    // the household's car may be taken; one without a car could buy one for a job further away
    let taken = false
    for (let k = this.hHead[this.pHh[i]]; k >= 0; k = this.pNext[k]) if (k !== i && this.pCar[k]) taken = true
    const own = this.hCar[this.pHh[i]] ? 0 : CAR * o.carCost, near = .008 * (.5 + this.pTaste[i * WANTS + NEAR])
    const value = (f: number) => {
      const pay = this.net(this.fWage[f] * this.worthAt(i, f)), w = this.own(i, home, this.fNode[f]), b = this.buses.min(home, this.fNode[f]), c = taken ? w : this.carMin(home, this.fNode[f]), cost = own + this.drive(c), fare = this.policy.fare
      const foot = Math.log(pay) - near * w, x = b < w && fare < pay ? Math.max(foot, Math.log(pay - fare) - near * b) : foot
      return (c < w && cost < pay ? Math.max(x, Math.log(pay - cost) - near * c) : x) + .2 * h01(this.pUid[i], this.fUid[f], 44, 0)
    }
    let best = cur >= 0 ? value(cur) + .08 : Math.log(Math.max(400, this.policy.support * 1.15)), pick = -1
    this.c.options += o.samples
    for (let k = 0; k < o.samples; k++) {
      const x0 = r.next(), any = this.postsBy[0], own = this.postsBy[this.pTrade[i]], mine = this.pTrade[i] ? own.length : 0, m = any.length + mine
      const j = m && x0 < .85 ? x0 / .85 * m | 0 : -1, f = j < 0 ? posts[r.int(posts.length)] : j < any.length ? any[j] : own[j - any.length]
      if (!this.suits(i, f)) continue
      if (this.fVac[f] <= 0 || f === cur) continue
      const x = value(f)
      if (x > best) { best = x; pick = f }
    }
    if (pick < 0) return
    this.hire(i, pick)
    this.c.jobMoves++
  }
  hire(i: number, f: number, free = false) {
    this.quit(i)
    this.pFirm[i] = f; this.fL[f] += this.worthAt(i, f); this.fHeads[f]++; this.fVac[f]--
    if (!free) this.recruit(i, f, 1)
    this.travel(this.pHh[i]); this.hLook[this.pHh[i]] = 1
  }

  // ---------- homes and migration ----------
  housing() {
    const { month, o } = this, settled = month >= WARMUP
    const start = this.hTop ? hash(o.seed, month, 51, 0) % this.hTop : 0
    for (let k = 0; k < this.hTop; k++) {
      const h = (k + start) % this.hTop
      if (!this.hSize[h]) continue
      const due = (this.hUid[h] + month) % 12 === 0, none = this.hUnit[h] < 0
      if (none || due || this.hLook[h]) { this.hLook[h] = 0; if (!this.findHome(h, 52) && !none) this.decideCar(h) }
      if (this.hUnit[h] < 0) {
        if (++this.hOut[h] > (settled ? 3 : 12)) { this.c.left += this.hSize[h]; this.dissolve(h, -1) }
        continue
      }
      if (!due) continue
      // no essential service within reach: they look for a covered home, and half of those still without one leave each year
      if (month >= 36 && this.services.lacking(this.node(this.hUnit[h]))) {
        this.findHome(h, 56)
        if (this.services.lacking(this.node(this.hUnit[h])) && h01(o.seed, this.hUid[h], month, 57) < .5) { this.c.left += this.hSize[h]; this.c.unserved += this.hSize[h]; this.dissolve(h, -1); continue }
      }
      const inc = this.income(h), u = this.hUnit[h]
      this.loadMembers(h)
      const gap = (this.hU[h] = this.homeValue(h, u, this.uRent[u], inc)) - this.elsewhere(h)
      if (settled && h01(o.seed, this.hUid[h], month, 53) < 1 / (1 + Math.exp((gap + .55) / .12))) { this.c.left += this.hSize[h]; this.dissolve(h, -1) }
    }
    if (!settled) return
    const n = Math.ceil(this.hTop * .012 * o.drive), pay = this.meanWage() / WAGE0
    let eager = 0
    for (let k = 0; k < n; k++) {
      const r = new Rng(o.seed, k, month, 54), before = this.outsideNet, h = this.newHousehold(r, true), home = this.vacantRes
      let jobs = 0, seekers = 0, at = -1
      // looks for work first, judged from a random empty home, then for the home itself
      if (home.length) {
        const u = home[r.int(home.length)]
        if (this.uHh[u] < 0) {
          at = u; this.hUnit[h] = u
          for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) if (this.seeksWork(i)) { seekers++; this.findJob(i); if (this.pFirm[i] >= 0) jobs++ }
          this.hUnit[h] = -1
        }
      }
      if (jobs) this.suit(h, home, r)
      const need = this.elsewhere(h) + .1 - .25 * Math.log(-Math.log(.001 + .998 * r.next())) - .14
      if (jobs && jobs >= seekers - 1 && this.findHome(h, 55, need)) { this.c.arrived += this.hSize[h]; continue }
      if (!jobs && seekers && at >= 0) {
        this.memN = 0
        if (this.homeValue(h, at, this.uRent[at], this.outsideIncome(h) * pay) - .008 * ELSE_MIN * seekers > need) eager++
      }
      for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) if (this.pFirm[i] >= 0) { this.recruit(i, this.pFirm[i], -1); this.fVac[this.pFirm[i]]++ }
      this.dissolve(h, -1); this.outsideNet = before
    }
    this.waiting += (eager / Math.max(1, this.hTop) - this.waiting) * .2
  }
  /** Of two families who could take the same job, the one whom the city suits better is more likely to come. */
  suit(h: number, homes: number[], r: Rng) {
    if (!this.o.tastes || !this.o.pull) return
    const inc = this.income(h), sample = Array.from({ length: 4 }, () => homes[r.int(homes.length)]).filter(u => this.uHh[u] < 0)
    if (!sample.length) return
    const fit = () => { this.agree(h); this.loadMembers(h); return Math.max(...sample.map(u => this.homeValue(h, u, this.uRent[u], inc))) - this.elsewhere(h) }
    const first = fit(), all: number[] = [], kept: Float32Array[] = []
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) { all.push(i); kept.push(this.pTaste.slice(i * WANTS, (i + 1) * WANTS)) }
    const old = all.filter(i => this.isAdult(i))
    for (const i of old) this.form(i, r)
    for (const i of all) if (!this.isAdult(i)) this.form(i, r, old[0], old.at(-1))
    if (r.next() < 1 / (1 + Math.exp((first - fit()) / .03))) return
    all.forEach((i, k) => this.pTaste.set(kept[k], i * WANTS))
    this.agree(h)
  }
  /** well-being of the same household in an average city: standard wage, rent, commute and a decent choice of homes */
  elsewhere(h: number) {
    const size = this.hSize[h], want = 20 + 18 * size
    let jobs = 0, adults = 0, care = 0, kids = 0
    for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) { if (this.seeksWork(i)) jobs++; if (this.pAge[i] >= 228) adults++; else { kids++; if (this.pAge[i] < 60 && this.pCare[i] < 0) care = 1 } }
    const inc = this.outsideIncome(h), area = Math.min(want * 1.25, inc * .35 / ELSE_RENT), c = inc - area * ELSE_RENT - jobs * CAR * .5
    return Math.log(c / 1000) + Math.max(0, Math.log(Math.max(.1, 1 - CAR / c)) + this.carJoy(h, kids)) - .6 * Math.log(size) + .3 * (.5 + this.likes(h, SPACE)) * Math.log(area / want) - .005 * ELSE_MIN * jobs * (.5 + this.likes(h, NEAR)) + .3 * Math.log(this.freeHours(adults, jobs, ELSE_MIN * jobs, care, 0) / 40) + .125 * this.likes(h, GREEN) + .16
      - FUMES * ELSE_FUMES * this.airy(h) - NOISE * ELSE_LOUD * (this.quiet(h) - 1) + .3 * ELSE_DINE * (this.likes(h, LIVELY) - .5)
  }
  meanWage() { let s = 0, n = 0; for (let f = 0; f < this.fTop; f++) if (this.fSector[f] >= 0) { s += this.fWage[f] * this.fL[f]; n += this.fL[f] } return s / Math.max(1, n) }

  // ---------- a month of payments ----------
  pay() {
    const { policy: P, world, month, o } = this
    this.fatal.clear()
    const gross = f64(this.hTop), taxed = f64(this.hTop), fly = f64(this.hTop)
    const fees = f64(this.fTop)
    let tax = 0, support = 0
    // of these: car charge and bus passes, and what goes into learning and childcare
    let rides = 0, learn = 0
    const { accounts, services: S } = this
    const labour = f64(this.fTop)
    for (let i = 0; i < this.pTop; i++) {
      const h = this.pHh[i]
      if (h < 0) continue
      const f = this.pFirm[i]
      if (f >= 0) {
        const w = this.fWage[f] * this.worthAt(i, f)
        labour[f] += w; gross[h] += w * (1 - P.incomeTax - PENSION_RATE); tax += w * P.incomeTax; this.fromOutside(-w * PENSION_RATE)
        if (this.pTrain[i] && !degree(this.pGoal[i])) { gross[h] -= TRAIN_FEE / 2; this.fromOutside(-TRAIN_FEE / 2); this.c.imports += TRAIN_FEE / 2 }
        if (this.pCar[i] && h01(o.seed, this.pUid[i], month, 91) < CRASH * this.danger) {
          this.c.accidents++; fly[h] += REPAIR; this.fromOutside(-REPAIR); this.c.imports += REPAIR
          if (h01(o.seed, this.pUid[i], month, 92) < FATAL) { this.fatal.add(this.pUid[i]); this.c.killed++ }
        }
        if (this.pCar[i]) { const fuel = FUEL * (this.pMin[i] - PARK); fly[h] += fuel + P.carTax; this.fromOutside(-fuel); this.c.imports += fuel; tax += P.carTax; rides += P.carTax }
        else if (this.pBus[i]) { fly[h] += P.fare; tax += P.fare; rides += P.fare }
      } else if (this.pAge[i] > 144 && this.pAge[i] <= 228) { if (this.hUnit[h] >= 0 && this.buses.pupils[this.node(this.hUnit[h])]) { const x = P.fare * PUPIL; fly[h] += x; tax += x; rides += x } }
      else if (this.retired(i)) { gross[h] += PENSION + P.pension; support += P.pension; this.fromOutside(PENSION) }
      else if (this.seeksWork(i)) { gross[h] += P.support; support += P.support }
      else if (this.pTrain[i]) {
        // the city runs the university, everything else is paid for
        const fee = degree(this.pGoal[i]) ? 0 : TRAIN_FEE
        gross[h] += P.support - fee * (1 - P.retrain); support += P.support + fee * P.retrain; learn += fee * P.retrain
        this.fromOutside(-fee); this.c.imports += fee
      } else if (this.pCare[i] >= 0) {
        const fee = this.fPrice[this.pCare[i]]
        gross[h] -= fee * (1 - P.childcare); support += fee * P.childcare; learn += fee * P.childcare; this.fCash[this.pCare[i]] += fee; fees[this.pCare[i]] += fee
      }
    }
    for (let h = 0; h < this.hTop; h++) if (this.hSize[h] && this.hFare[h]) { const x = this.hFare[h]; fly[h] += x; tax += x; rides += x }
    for (let h = 0; h < this.hTop; h++) if (this.hSize[h] && this.hCar[h]) { fly[h] += CAR; this.fromOutside(-CAR); this.c.imports += CAR }
    // rents, upkeep, interest and land tax
    const rentOf = f64(this.hTop), i12 = world.interest / 12
    for (let p = 0; p < this.map.plots; p++) {
      const own = this.plotOwner(p)
      let inc = 0
      for (let u = this.bFirst[p]; u >= 0; u = this.uNext[u]) {
        const h = this.uHh[u], f = this.uFirm[u], a = CLASS_AREA[this.uCls[u]]
        if (h >= 0) { inc += this.uRent[u]; rentOf[h] += this.uRent[u] } else if (f >= 0) { inc += this.uRent[u]; this.fCash[f] -= this.uRent[u]; this.fRent[f] = this.uRent[u] }
        inc -= OPEX * a; this.pool += OPEX * a
        if ((h >= 0 || f >= 0) && (u + month) % 12 === 0) {
          const mk = this.marketRent(u), was = this.uRent[u]
          this.uRent[u] += (mk - was) * .35
          if (h >= 0 && this.uRent[u] > was * 1.05) this.hLook[h] = 1
        }
      }
      if (this.bPub[p]) continue
      const lt = this.bLand[p] * P.landTax / 12
      inc -= lt; tax += lt
      if (this.bDebt[p] > 0) { const back = Math.min(this.bDebt[p], this.bDebt[p] / 300 + 1); inc -= back + this.bDebt[p] * i12; this.fromOutside(-back - this.bDebt[p] * i12); this.bDebt[p] -= back }
      this.bIncome[p] = inc
      if (own >= 0) { this.hCash[own] += inc; taxed[own] += inc } else this.fromOutside(-inc)
    }
    // shopping: every household compares shops for each of four weekly baskets
    const shops: number[] = [], tables: number[] = [], hotels: number[] = []
    for (let f = 0; f < this.fTop; f++) if (this.fUnit[f] >= 0) { if (this.fSector[f] === SHOP) shops.push(f); else if (this.fSector[f] === FOOD) tables.push(f); else if (this.fSector[f] === HOTEL) hotels.push(f) }
    this.spendAt.fill(0); this.foodAt.fill(0)
    const appeal = f32(this.fTop), left = f64(this.fTop), asked = f64(this.fTop), sold = f64(this.fTop)
    for (const f of [...shops, ...tables]) { appeal[f] = -3.5 * Math.log(this.fPrice[f]) + PASSERS * this.loudAt(f) - SPOIL * this.air.foul[this.fNode[f]]; left[f] = this.shopCap(f, this.fL[f]) }
    this.spent = 0
    const first = this.hTop ? hash(o.seed, month, 63, 0) % this.hTop : 0
    for (let q = 0; q < this.hTop; q++) {
      const h = (q + first) % this.hTop
      if (!this.hSize[h]) continue
      const inc = gross[h] + taxed[h] + this.hDiv[h] - rentOf[h] - fly[h], buffer = 5 * (gross[h] + 500)
      this.hCash[h] += gross[h] - rentOf[h] - fly[h]
      this.hInc[h] = gross[h] + taxed[h] + this.hDiv[h]
      const min = 260 * Math.sqrt(this.hSize[h])
      let c = Math.max(min, inc * .93 + clamp((this.hCash[h] - buffer) / 30, -inc * .3, 6000))
      const u = this.hUnit[h]
      if (!shops.length || u < 0) continue
      const n = this.node(u), r = new Rng(o.seed, this.hUid[h], month, 61)
      // evenings out need spare money and free time
      if (c > min * 1.5) {
        let adults = 0, workers = 0, minutes = 0, care = 0
        for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) { if (this.pAge[i] >= 228) adults++; else if (this.pAge[i] < 60 && this.pCare[i] < 0) care = 1; if (this.pFirm[i] >= 0) { workers++; minutes += this.pMin[i] } }
        const free = this.freeHours(adults, workers, minutes, care, this.access[n]), out = (c - min) * .16 * clamp(free / 35, .2, 1.6) * (.5 + this.likes(h, LIVELY))
        this.foodAt[n] += out
        let best = -1e9, pick = -1, wish = -1, top = -1e9
        for (let j = 0; j < Math.min(10, tables.length); j++) {
          const f = tables[r.int(tables.length)], x = appeal[f] - .05 * this.tripMin(h, n, this.fNode[f]) + .8 * h01(this.hUid[h], this.fUid[f], 65, 0)
          if (x > top) { top = x; wish = f }
          if (x > best && left[f] > 0) { best = x; pick = f }
        }
        this.c.decisions++; this.c.options += 10
        if (wish >= 0 && top > -4) asked[wish] += out / this.fPrice[wish]
        if (pick >= 0 && best > -4) {
          const units = Math.min(left[pick], out / this.fPrice[pick]), x = units * this.fPrice[pick]
          left[pick] -= units; sold[pick] += units; this.hCash[h] -= x; this.fCash[pick] += x; this.spent += x; c -= x
          this.hDine[h] = pick; this.hOften[h] = Math.min(2, x / (MEAL * this.level * this.party(h, 2)))
        } else this.hOften[h] = 0
      } else this.hOften[h] = 0
      this.spendAt[n] += c; this.c.decisions += BASKETS; this.c.options += BASKETS * 12
      for (let b = 0; b < BASKETS; b++) {
        const k = h * BASKETS + b
        let best = -1e9, pick = -1, wish = -1, top = -1e9
        const fav = this.hShop[k]
        for (let j = 0; j < 12; j++) {
          const f = j === 0 && fav >= 0 && this.fSector[fav] === SHOP && this.fUnit[fav] >= 0 ? fav : shops[r.int(shops.length)]
          const x = appeal[f] - .05 * this.tripMin(h, n, this.fNode[f])
            + .5 * h01(this.hUid[h], this.fUid[f], 62, b)
          if (x > top) { top = x; wish = f }
          if (x > best && left[f] > 0) { best = x; pick = f }
        }
        // a full shop turns people away: it sees the demand, a rival gets the sale
        asked[wish] += c / BASKETS / this.fPrice[wish]
        if (pick < 0) continue
        const units = Math.min(left[pick], c / BASKETS / this.fPrice[pick]), x = units * this.fPrice[pick]
        this.hShop[k] = pick; left[pick] -= units; sold[pick] += units
        this.hCash[h] -= x; this.fCash[pick] += x; this.spent += x
      }
    }
    // visitors sleep in hotels, eat out and shop with money from elsewhere
    const guestTax = this.visitors(hotels, tables, shops, appeal, left, asked, sold)
    tax += guestTax
    for (const f of [...shops, ...tables, ...hotels]) {
      this.fDemand[f] = this.fDemand[f] ? this.fDemand[f] * .6 + asked[f] * .4 : asked[f]
      this.fServed[f] = asked[f] ? Math.min(1, sold[f] / asked[f]) : 1
    }
    // builders share the work; firms settle up
    let cap = 0
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] === BUILD) cap += BUILD_K * this.prod(f) * Math.max(0, this.fL[f]) ** .7
    const done = this.build(cap)
    // shops and builders buy part of their goods from local producers: more of it the more producers there are
    let makers = 0, made = 0, bought = done * MATERIAL, labs = 0, dues = 0, desks = 0, advice = 0, briefs = 0, legal = this.crime.fees
    for (let f = 0; f < this.fTop; f++) {
      const s = this.fSector[f], L = Math.max(0, this.fL[f])
      if (s === EXPORT) { makers++; made += this.made(f, L) * this.prod(f) * this.spot(this.fNode[f]) }
      else if (s === SHOP) bought += sold[f] * IMPORT
      else if (s === FOOD) bought += sold[f] * FOOD_IMPORT
      else if (s === HOTEL) bought += sold[f] * HOTEL_IMPORT
      else if (s === LAB) labs += LAB_K * this.fA[f] * (1 + this.buzz[this.fNode[f]]) * this.fresh(this.fNode[f]) * L ** .7
      else if (s === OFFICE) { const x = this.deskwork(f) * L ** .7; if (this.law(f)) briefs += x; else desks += x }
      if (s >= 0 && s !== CITY && s !== OFFICE) advice += ADVICE * this.overhead(f)
      if (s >= 0 && s !== CITY && !this.law(f)) legal += LEGAL * this.overhead(f)
      if (s >= 0 && s !== CITY && s !== LAB) dues += KNOWHOW * this.overhead(f) + Math.min(this.fRate[f], this.fDue[f])
    }
    const home = Math.min(made * .9, bought * LOCAL_GOODS * this.o.local * (1 - Math.exp(-makers / 400)))
    this.localShare = made ? home / made : 0
    this.goodsPrice = this.localShare + (1 - this.localShare) * world.exportPrice
    // technical services and new equipment come from local research firms as far as they can deliver
    const units = Math.min(labs, dues * this.o.local / this.labPrice), hired = units * this.labPrice, sent = (labs - units) * LAB_ABROAD
    this.c.exports += sent - home; this.c.imports -= home + hired
    const perUnit = labs ? (hired + sent) / labs : 0
    this.labLoad = labs ? clamp(.6 + .4 * units / labs, .6, 1) : 1
    this.labPrice += (clamp(LAB_ABROAD + (LAB_IMPORT - LAB_ABROAD) * dues / Math.max(1, labs * this.labPrice), LAB_ABROAD, LAB_IMPORT) - this.labPrice) * .08
    // the same for office work
    const bought2 = Math.min(desks, advice * this.o.local / this.officePrice), near = bought2 * this.officePrice, people = Math.max(1000, this.services.homes)
    const out = OFFICE_OUT * clamp((CLIENTS * people * (people / TOWN) ** FAME * this.level / Math.max(1, desks - bought2)) ** GIVE, .6, 1.05), far = (desks - bought2) * out, perDesk = desks ? (near + far) / desks : 0
    this.c.exports += far; this.c.imports -= near
    this.officeLoad = desks ? clamp(.6 + .4 * bought2 / desks, .6, 1) : 1
    this.officePrice += (out + (OFFICE_IN - out) * Math.min(1, advice / Math.max(1, desks * this.officePrice)) - this.officePrice) * .08
    // and for law firms
    const pleas = Math.min(briefs, legal * this.o.local / this.lawPrice), retained = pleas * this.lawPrice, abroad = LAW_OUT * clamp(Math.sqrt(.5 * legal / Math.max(1, briefs - pleas)), .3, 1), afar = (briefs - pleas) * abroad, perBrief = briefs ? (retained + afar) / briefs : 0
    this.c.exports += afar; this.c.imports -= retained
    this.lawLoad = briefs ? clamp(.6 + .4 * pleas / briefs, .6, 1) : 1
    this.lawPrice += (abroad + (LAW_IN - abroad) * Math.min(1, legal / Math.max(1, briefs * this.lawPrice)) - this.lawPrice) * .08
    this.hDiv.fill(0)
    for (let f = 0; f < this.fTop; f++) {
      const s = this.fSector[f]
      if (s < 0) continue
      const L = Math.max(0, this.fL[f]), w = labour[f]
      if (s === CITY) { this.cityCash -= w; accounts.add(S.payer(f), STAFF, -w); continue }
      let rev = 0
      if (s === EXPORT) {
        rev = this.made(f, L) * this.prod(f) * this.goodsPrice * this.spot(this.fNode[f])
        const kit = this.equip(f) * L
        this.fCash[f] += rev - kit; this.fromOutside(rev - kit); this.c.exports += rev; this.c.imports += kit; rev -= kit
      } else if (s === SHOP || s === FOOD || s === HOTEL) {
        const q = sold[f], imp = s === FOOD ? FOOD_IMPORT : s === HOTEL ? HOTEL_IMPORT : IMPORT
        rev = q * (this.fPrice[f] - imp); this.fCash[f] -= q * imp; this.fromOutside(-q * imp); this.c.imports += q * imp
      } else if (s === CARE) {
        rev = fees[f] - 400 * L; this.fCash[f] -= 400 * L; this.fromOutside(-400 * L); this.c.imports += 400 * L
      } else if (s === LAB) {
        rev = LAB_K * this.fA[f] * (1 + this.buzz[this.fNode[f]]) * this.fresh(this.fNode[f]) * L ** .7 * perUnit; this.fCash[f] += rev; this.fromOutside(rev)
      } else if (s === OFFICE) {
        rev = this.deskwork(f) * L ** .7 * (this.law(f) ? perBrief : perDesk); this.fCash[f] += rev; this.fromOutside(rev)
      } else {
        rev = cap ? done * BUILD_K * this.prod(f) * L ** .7 / cap : 0
        const mat = rev * MATERIAL
        this.fCash[f] += rev - mat; this.fromOutside(-mat); this.c.imports += mat; rev -= mat
      }
      const fixed = this.overhead(f), step = Math.min(this.fRate[f], this.fDue[f]), back = Math.min(this.fLoan[f], 400)
      this.fCash[f] -= w + fixed + step + back; this.fromOutside(-fixed - step - back); this.c.imports += fixed + step
      this.fLoan[f] -= back
      if (step > 0 && (this.fDue[f] -= step) <= 1) { this.fDue[f] = 0; this.fTech[f] *= 1 + TECH_STEP }
      const profit = rev - w - fixed - (this.fUnit[f] >= 0 ? this.fRent[f] : 0) - this.fChurn[f]
      this.fChurn[f] = 0
      this.fProfit[f] += (profit - this.fProfit[f]) * .15
      if (this.fUnit[f] >= 0 && month - this.fBorn[f] > 12) this.fBad[f] = this.fProfit[f] < -200 ? this.fBad[f] + 1 : 0
      const keep = 3 * (w + this.fRent[f]), own = this.firmOwner(f)
      if (this.fCash[f] > keep && month > 6) {
        const d = (this.fCash[f] - keep) * .25
        this.fCash[f] -= d
        if (own >= 0) { const t = d * P.incomeTax; tax += t; this.hCash[own] += d - t; this.hDiv[own] += d - t } else this.fromOutside(-d)
      }
      if (month > 12 && (this.fCash[f] < -keep || this.fBad[f] > 12)) this.closeFirm(f)
    }
    // the city's books
    const st = this.last, extra = P.works && st && this.cityCash > this.cityIncome * 3 ? P.works * Math.max(0, st.unemployment - .04) * st.workers * st.wage : 0
    const { bank } = this, fixed = P.amounts?.[TRANSPORT], forStreets = fixed == null ? Math.max(0, this.cityIncome * P.streets) : S.streetMoney(), wanted = forStreets + extra, wear = S.keep, bill = bank.due
    // what cannot wait: support, energy and material, and interest on wages paid from an empty purse
    const owed = Math.min(0, this.cityCash) * i12
    this.cityCash += tax - support - S.running + owed; this.fromOutside(owed - S.running); this.c.imports += S.running
    // then repayments, repairs and streets. Savings fill a gap first, then a loan if a bank believes in the city; what is still missing stays undone
    let gap = bill + wear + wanted - this.cityCash
    if (gap > 0 && month > 1) {
      const x = Math.min(gap, this.fund); this.fund -= x; this.cityCash += x; gap -= x
      bank.borrow(Math.min(gap, bank.limit(true, false, BRIDGE)), true)
    }
    const paid = bank.repay(month > 1 ? this.cityCash : Infinity), met = month > 1 ? clamp(this.cityCash / Math.max(1, wear + wanted), 0, 1) : 1, repairs = wear * met, streets = wanted * met, run = S.running + repairs
    if (met < 1) S.neglect(1 - met)
    accounts.add(FINANCE, INCOME, tax - rides - guestTax); accounts.add(TRANSPORT, INCOME, rides); accounts.add(CULTURE, INCOME, guestTax)
    this.benefits += (support - learn - this.benefits) * .1
    accounts.add(EDUCATION, SUPPORT, -learn); accounts.add(SOCIAL, SUPPORT, learn - support - extra * met); accounts.add(FINANCE, REPAID, owed)
    accounts.add(TRANSPORT, REPAIRS, (extra - wanted) * met)
    for (let d = 0; d < DEPARTMENTS.length; d++) { accounts.add(d, RUNNING, -S.runs[d]); accounts.add(d, REPAIRS, -S.keeps[d] * met) }
    this.cityCash -= repairs + streets; this.pool += repairs + streets
    bank.giveUp()
    this.setAside()
    const wages = labour.reduce((s, w, f) => s + (this.fSector[f] === CITY ? w : 0), 0)
    const over = tax - support - wanted + owed - S.running - wear - wages
    bank.surplus += (over - bank.surplus) * .03
    this.cityNet += (over - bill - this.cityNet) * .03
    const was = this.cityIncome
    this.cityIncome += (tax - was) * (month < 2 ? 1 : .1)
    if (month > 24) this.growth += (12 * Math.log(this.cityIncome / was) - this.growth) / Math.min(120, month - 24)
    // staff the city can afford: steady income less programmes, plus a slice of the reserve, so a slump does not mean dismissals at once
    const afford = (fixed == null ? this.cityIncome * (1 - P.streets) : this.cityIncome - forStreets) - support - run - bill + this.cityCash / (this.cityCash < 0 ? 9 : 18)
    // when the money runs out the cuts come at once
    this.cityPlan += (Math.max(0, afford) - this.cityPlan) * (month < 2 ? 1 : met < 1 ? .3 : .1)
    let pop = 0
    for (let h = 0; h < this.hTop; h++) pop += this.hSize[h]
    let lanes = 0
    for (let e = 0; e < this.map.links; e += 2) lanes += this.traffic.lanes[e] * this.map.len[e]
    this.streetNeed = (pop * STREET_NEED + lanes * LANE_NEED) * this.level
    this.quality += (clamp(streets / this.streetNeed, 0, 2) - this.quality) * .03
    this.service = this.services.mean.reduce((a, x, k) => k < ESSENTIAL ? a + x : a, 0) / ESSENTIAL
    // people deep in debt are written off by outside banks and leave
    for (let h = 0; h < this.hTop; h++) if (this.hSize[h] && this.hCash[h] < -3 * (gross[h] + 1500) && month > 24) { this.c.left += this.hSize[h]; this.dissolve(h, -1) }
  }
  /** Savings come first, before other projects can take the money, but never leave the purse with less than a third of a month's income. */
  setAside() {
    const { policy: P, cityIncome: inc, services: S } = this
    if (this.month < 24) return
    {
      // when an essential service cannot wait and the executive decides by itself, everything else does
      const pressing = P.wait && S.pressing.until > this.month ? S.pressing.price * 1.05 - this.fund : 0, room = Math.max(3 * inc, S.goal ? S.goal.site.price * 1.1 : 0) - this.fund
      const x = Math.max(0, Math.min(this.free - .3 * inc, Math.max(pressing, Math.min(P.save * inc, room))))
      this.fund += x; this.cityCash -= x
    }
  }
  /** returns what the city earns on hotel nights */
  visitors(hotels: number[], tables: number[], shops: number[], appeal: Float32Array, left: Float64Array, asked: Float64Array, sold: Float64Array) {
    const { month, o, policy: P, map: m } = this, marks = this.services.list.filter(f => f.mark >= 0 && f.opens <= month)
    for (let n = 0; n < m.nodes; n++) {
      let x = 1.25 - .6 * Math.min(1.2, this.centreDist[n])
      for (const f of marks) x += .25 * Math.max(0, 1 - Math.hypot(m.nx[f.node] - m.nx[n], m.ny[f.node] - m.ny[n]) / 900)
      this.pull[n] = x * this.fresh(n)
    }
    let beds = 0, bill = 0, taxed = 0, slept = 0
    for (const f of hotels) { left[f] = this.shopCap(f, this.fL[f]); beds += left[f]; bill += left[f] * this.fPrice[f] }
    // business travel follows the size of the city, leisure its landmarks and restaurants; both shy away from high prices
    // without a hotel in town, what a founder could charge creeps up
    this.nightPrice = beds ? bill / beds : Math.min(ELSE_NIGHT * 1.5 * this.level, this.nightPrice * 1.02)
    const price = this.nightPrice + P.touristTax
    this.callers = this.services.homes * .012 + this.services.draw * clamp(.8 + tables.length / 1500, .8, 1.2)
    const drawn = this.callers * (ELSE_NIGHT / price) ** 1.3
    this.nights += (drawn - this.nights) * .1
    this.guestsPerBed += (clamp(this.nights / Math.max(300, beds), .2, 1.5) - this.guestsPerBed) * .2
    const wish = hotels.map(f => left[f] * (price / this.fPrice[f]) ** 2 * this.pull[this.fNode[f]] * (this.bInn[this.uPlot[this.fUnit[f]]] ? 1 : ROOMS))
    let open = this.nights
    for (let pass = 0; pass < 2; pass++) {
      const all = wish.reduce((a, x) => a + x, 0), now = open
      if (all > 0) hotels.forEach((f, i) => {
        const w = now * wish[i] / all, x = Math.min(left[f], w)
        if (!pass) asked[f] = w
        left[f] -= x; sold[f] += x; open -= x; if (left[f] <= 0) wish[i] = 0
        const pay = x * this.fPrice[f]
        this.fCash[f] += pay; this.fromOutside(pay); this.c.exports += pay; slept += x; taxed += x * P.touristTax
      })
    }
    this.fromOutside(taxed)
    const spend = slept * GUEST_SPEND + this.services.draw * .5 * TRIP_SPEND, places = [...hotels, ...marks.map(f => f.firm)], parts = Math.min(600, Math.ceil(spend / 2500)), r = new Rng(o.seed, month, 5, 66)
    if (places.length && shops.length) for (let k = 0; k < parts; k++) {
      const eat = k % 9 < 5 && tables.length > 0, list = eat ? tables : shops, from = places[r.int(places.length)], n = from >= 0 ? this.fNode[from] : m.centre, x = spend / parts
      ;(eat ? this.foodAt : this.spendAt)[n] += x
      let best = -1e9, pick = -1
      for (let j = 0; j < 12; j++) { const f = list[r.int(list.length)], v = appeal[f] - .05 * this.walkMin(n, this.fNode[f]) + .5 * r.next(); if (v > best && left[f] > 0) { best = v; pick = f } }
      if (pick < 0) continue
      const units = Math.min(left[pick], x / this.fPrice[pick]), paid = units * this.fPrice[pick]
      asked[pick] += x / this.fPrice[pick]; left[pick] -= units; sold[pick] += units; this.fCash[pick] += paid; this.fromOutside(paid); this.c.exports += paid
    }
    return taxed
  }
  spent = 0
  accounts = new Accounts()

  // ---------- land and construction ----------
  /** monthly building work in base prices; returns money earned by builders */
  build(cap: number) {
    let left = cap * this.buildPrice, total = 0, wanted = this.pool
    for (const p of this.projects) wanted += p.escrow
    this.backlog += (Math.min(24, wanted / Math.max(1, left)) - this.backlog) * .3
    // owners put off repairs while builders are busy and catch up when they are idle
    const patient = this.o.foresight > 0, upkeep = Math.min(this.pool, left * (patient ? .2 : .7))
    this.pool -= upkeep; left -= upkeep; total += upkeep
    for (const p of this.projects) {
      if (left <= 0) break
      const x = Math.min(p.escrow, p.cost / 9, left)
      p.escrow -= x; left -= x; total += x
    }
    if (patient) { const x = Math.min(this.pool, left); this.pool -= x; total += x }
    this.projects = this.projects.filter(p => {
      if (p.escrow > 1) return true
      this.pool += p.escrow
      this.bBusy[p.plot] = 0; this.erect(p.plot, p.cls, p.units, p.floors, p.cover, this.month, p.shops, p.shopCls); if (p.early) this.hold(p.plot, this.map.half); this.classPipe[p.cls] -= p.units; if (p.shops) this.classPipe[p.shopCls!] -= p.shops
      if (p.inn) { this.bInn[p.plot] = 1; this.openInn(p.plot) }
      return false
    })
    this.buildPrice = clamp(this.buildPrice * (1 + .018 * clamp(this.backlog / 6 - 1, -1, 1)), .5, 3)
    return total
  }

  land() {
    const { map: m, month, o, policy: P, world } = this, yieldNeed = Math.max(.02, world.interest + RISK) + P.landTax * 0, able = this.services.skill[PLANNING]
    const kind = (c: number) => c < RES ? [0, RES] : [RES, CLASSES]
    // expected occupancy, counting what is empty or already being built: same size, and the whole market
    const occupancy = (c: number) => {
      const [a, b] = kind(c)
      let s = 1, e = 0
      for (let k = a; k < b; k++) { s += this.classStock[k] * CLASS_AREA[k]; e += (this.classVac[k] + this.classPipe[k]) * CLASS_AREA[k] }
      const v = .5 * (this.classVac[c] + this.classPipe[c]) / Math.max(1, this.classStock[c]) + .5 * e / s
      return clamp(1.02 - 2.2 * Math.max(0, v - .03), .2, 1) * (1 + o.foresight * clamp((.05 - v) * 9, -.45, .45))
    }
    const occ = Array.from({ length: CLASSES }, (_, c) => occupancy(c))
    for (let p = (12 - month % 12) % 12; p < m.plots; p += 12) {
      if (this.bBusy[p] || this.bPub[p] || !this.ready[p]) continue
      // land where nobody else may build is cheap, but it gets dearer with what lies around it
      if (this.kept(p)) { if (this.bHeld[p] < 2) this.bLand[p] = m.site[p] ? this.openLand(p) : this.bLand[p] + (Math.max(m.area[p] * 20, this.services.ground(p) * m.area[p]) - this.bLand[p]) * .4; continue }
      // no water, power or sewer, no building permit; nor where the city wants to build
      const wet = this.services.cover, dry = this.bHeld[p] > 0 || wet[4 * m.nodes + m.pnode[p]] < .3 || wet[5 * m.nodes + m.pnode[p]] < .3 || wet[7 * m.nodes + m.pnode[p]] < .3
      this.c.decisions++
      const n = m.pnode[p], A = m.area[p], own = this.plotOwner(p), r = new Rng(o.seed, p, month, 71)
      let plan = this.design(p, A, m.slope[p], occ, yieldNeed)
      const wide = .3 + .9 * o.foresight, luck = 1 - wide / 2 + wide * h01(o.seed, p, month, 72)
      let old = 0
      if (this.bCls[p] >= 0) { for (let u = this.bFirst[p]; u >= 0; u = this.uNext[u]) old += Math.max(0, this.marketRent(u) - OPEX * CLASS_AREA[this.uCls[u]]) * 12 / yieldNeed; old += this.space(p) * 250 }
      // land is worth what the best permitted building could earn on it, less the tax on holding it
      const worth = Math.max(A * 20, plan.value) * yieldNeed / (yieldNeed + P.landTax)
      this.bLand[p] += (worth - this.bLand[p]) * .4
      const join = dry || !o.merge ? undefined : this.joining(p, plan, old, luck, occ, yieldNeed), land = join ? join.price : 0
      if (join) plan = join.plan
      const { value: best } = plan
      const { cost } = plan
      // with too few planners a permit may take another year, or two
      if (!dry && best * luck > cost * .08 && best * luck - land > old * 1.1 && (able === 1 || h01(o.seed, p, month, 73) < able ** 1.5)) {
        const equity = (cost + land) * .3
        let ok = true
        if (own >= 0) {
          if (this.hCash[own] < equity) { ok = false; if (r.next() < .5) { this.sell(p, own, r); ok = this.plotOwner(p) < 0 } }
          else this.hCash[own] -= equity
        }
        if (ok) {
          const o2 = this.plotOwner(p)
          this.fromOutside(o2 < 0 ? cost + land : cost + land - equity)
          if (this.bCls[p] >= 0) this.demolish(p)
          if (!join) this.trim(p, false, rest => { const q = lot(rest), x = q && this.design(p, extentOf(rest), m.slope[p], occ, yieldNeed, undefined, q, hidden(rest), rest); if (!x || x.value < best * .85 || x.cost > cost) return false; plan = x; return true })
          if (join) for (const q of join.plots) { const v = this.bLand[q]; this.buyPlot(q, this.asks(q)); this.absorb(p, q, v) }
          if (join?.slice) { const { of, rest, all } = join.slice; this.yieldTo(of, rest, join.price); this.bLand[p] += join.price; m.redraw(p, all) }
          if (join?.deep) { this.fromOutside(-join.more!); this.bLand[p] += join.more!; m.redraw(p, join.deep) }
          this.bDebt[p] += (cost + land) * .7; this.bBusy[p] = 1; this.classPipe[plan.cls] += plan.units; if (plan.shops) this.classPipe[plan.shopCls] += plan.shops; this.c.started++; this.begun += cost
          for (let c = 0; c < CLASSES; c++) occ[c] = occupancy(c)
          this.projects.push({ plot: p, cls: plan.cls, units: plan.units, shops: plan.shops, shopCls: plan.shopCls, floors: plan.floors, cover: plan.cover, cost, left: cost, escrow: cost })
          continue
        }
      }
      if (!dry && h01(o.seed, p, month, 74) < .3) {
        this.refit(p, occ, yieldNeed)
      }
      if (!dry && h01(o.seed, p, month, 78) < .35) { this.border(p, true); for (let k = 0; k < 4 && this.trim(p, true); k++); }
      if (own >= 0 && (this.hCash[own] < -4000 || r.next() < .02)) this.sell(p, own, r)
      else if (own < 0) this.offer(p, r)
      if (this.plotOwner(p) !== own && !dry) this.partition(p, occ, yieldNeed)
    }
    this.hostels(yieldNeed)
  }
  /** the building that earns most on `A` m² at plot p: use, number and size of units, floors, share of the ground covered */
  /** cars a day that the streets can take from a plot to the next main street: the narrowest place counts, and at a dead end there is only one way out. A project may be as large as they allow, however busy they are today. */
  wayFor(p: number) {
    const { map: m, traffic: t } = this, own = m.plink[p] & ~1
    if (own < 0) return Infinity
    const bears = (e: number) => RUSH / (m.major[e] ? 20 : 36) * Math.min(1.25, .4 + .6 * this.quality) * BEAR[m.major[e]][t.lanes[e]]
    const out = (n: number, came: number, hops: number): number => {
      let best = 0
      for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) { const e = m.inLink[j] & ~1; if (e === came || !t.built[e]) continue; const r = bears(e); if (r > best) best = Math.max(best, m.major[e] || !hops ? r : Math.min(r, out(m.from[e] === n ? m.to[e] : m.from[e], e, hops - 1))) }
      return best
    }
    const here = bears(own)
    return Math.min(here, out(m.from[own], own, 2)) + Math.min(here, out(m.to[own], own, 2))
  }
  /** cars that go to work from homes, or to work at firms, on so many m² */
  carsOf(cls: number, net: number) { return net / (cls < RES ? 60 : cls >= HALL ? FACTORY.area : HEAD_AREA) * (this.last?.carShare ?? .35) }
  /** what an owner may expect of a square metre a month */
  earns(c: number, p: number, level: number, occ: number[], floors?: number) { const n = this.map.pnode[p]; return (c < RES ? this.rentRes : this.rentCom)[n] * this.classFactor[c] * occ[c] * this.front(c, p, level, floors) }
  /** Shops where homes or offices were on the ground floor, if they earn more there. Whoever is in the way moves out. */
  refit(p: number, occ: number[], yieldNeed: number) {
    const c = this.bCls[p], f = this.bFloors[p], units = this.bUnits[p], gone = Math.ceil(units / f), area = CLASS_AREA[c], floor = units / f * area
    if (c < 0 || c >= HALL || this.bShops[p] || f < 2 || units <= gone || this.map.rear(p)) return
    let shops = 0, cls = 0, pays = 0
    for (let k = RES; k < RES + 2 && k !== c; k++) { const x = floor / CLASS_AREA[k] | 0, v = (this.earns(k, p, 2, occ) * this.wear(p) - OPEX) * x * CLASS_AREA[k]; if (v > pays) { pays = v; shops = x; cls = k } }
    if (!shops) return
    const cost = shops * CLASS_AREA[cls] * REFIT * this.buildPrice, own = this.plotOwner(p), equity = cost * .3
    const gain = pays + ((this.earns(c, p, 1, occ) * this.wear(p) - OPEX) * (units - gone) - (this.earns(c, p, 0, occ) * this.wear(p) - OPEX) * units) * area
    if (gain * 12 / yieldNeed < cost * 1.1 || own >= 0 && this.hCash[own] < equity) return
    if (own >= 0) this.hCash[own] -= equity
    this.fromOutside(own < 0 ? cost : cost - equity); this.bDebt[p] += cost * .7; this.pool += cost
    // empty units first
    const list: number[] = []
    for (let u = this.bFirst[p]; u >= 0; u = this.uNext[u]) list.push(u)
    const out = new Set([...list.filter(u => this.uHh[u] < 0 && this.uFirm[u] < 0), ...list.filter(u => this.uHh[u] >= 0 || this.uFirm[u] >= 0)].slice(0, gone))
    for (const u of out) this.clear(u)
    this.bFirst[p] = -1; this.bUnits[p] -= gone
    for (const u of list) if (!out.has(u)) { this.uNext[u] = this.bFirst[p]; this.bFirst[p] = u }
    this.bShops[p] = shops; this.bShopCls[p] = cls
    this.fit(p, cls, shops)
  }
  design(p: number, A: number, slope: number, occ: number[], yieldNeed: number, deep = this.map.depth(p), quad: ArrayLike<number> = this.map.corner(p), rear = this.map.rear(p), land = this.map.shapes[p]!): Plan {
    const spare = this.wayFor(p)
    const { policy: P } = this, n = this.map.pnode[p], dig = slope * GROUNDWORK * this.buildPrice, out: Plan = { value: -1e12, cls: 0, units: 0, shops: 0, shopCls: 0, floors: 0, cover: 0, cost: 0 }, high = this.maxFloors(n), halls = this.o.merge && this.allows(n, 2)
    // behind the building line, and away from the neighbours
    const street = [RES, RES + 1].map(c => this.earns(c, p, 2, occ) - OPEX), room = this.map.space4(p, quad, land) * .95 / A
    for (let c = 0; c < CLASSES; c++) {
      const hall = c >= HALL
      // behind other plots, reached by a lane only: no large factories, and no shops
      if (hall && (!halls || rear && c > HALL)) continue
      const area = CLASS_AREA[c], above = this.earns(c, p, 1, occ), part = hall ? 1 : usable(deep)
      for (const f of TRY_FLOORS) {
        if (f > high || hall && f > HALL_FLOORS) break
        const whole = this.earns(c, p, 0, occ, f)
        for (const dense of TRY_COVER) {
          const cov = dense * part
          if (dense > P.maxCoverage + 1e-6 || cov > room) break
          const share = !this.o.merge ? .85 : SHELL - (hall ? 0 : (CORE + CORE_RISE * f) / (A * cov)), floor = A * cov * share
          // the same use on every floor, or smaller premises on the ground floor
          for (let mix = 0; mix < (f > 1 && !hall && !rear ? 2 : 1); mix++) {
            const units = floor * (f - mix) / area | 0
            this.c.options++
            if (units < 1 || units > UNITS) continue
            let shops = 0, shopCls = 0, pays = 0
            if (mix) {
              for (let k = 0; k < 2 && RES + k !== c; k++) { const x = floor / CLASS_AREA[RES + k] | 0, v = street[k] * x * CLASS_AREA[RES + k]; if (v > pays) { pays = v; shops = x; shopCls = RES + k } }
              if (!shops) continue
            }
            const net = units * area, low = shops * CLASS_AREA[shopCls], k = (net + low) / share * BUILD_COST * (hall ? HALL_COST : 1) * (1 + .035 * (f - 1) ** 1.3) * this.buildPrice + A * cov * dig * LEVEL[hall ? 2 : c < RES && !mix ? 0 : 1] * clamp(Math.sqrt(A * cov) / LOT, .5, 4)
            const bonus = 1 + (c < RES ? .25 * (.55 - cov) + (units < 3 ? .06 : 0) : 0)
            const cars = this.carsOf(c, net) + (mix ? this.carsOf(shopCls, low) : 0), over = cars > spare ? 1 - spare / cars : 0
            const v = 12 * (((mix ? above : whole) * bonus * (1 - STUCK[+(c >= RES)] * over) - OPEX) * net + pays - (pays + OPEX * low) * STUCK[1] * over * +!!mix) / yieldNeed - k
            if (v > out.value) { out.value = v; out.cls = c; out.units = units; out.shops = shops; out.shopCls = shopCls; out.floors = f; out.cover = cov; out.cost = k }
          }
        }
      }
    }
    return out
  }
  /** what the city pays for a strip of a plot along a street, m² by m²; nothing where it owns the land */
  stripPrice(p: number, lost: number) { return this.bPub[p] || this.bHeld[p] === 2 ? 0 : lost * Math.max(20, this.bLand[p] / this.map.area[p]) * 1.1 }
  /** Widens a street once more. What it needs of the plots along it is bought, out of the price of the works; buildings stay. */
  broaden(e: number) {
    const { map: m, traffic: t } = this
    if (t.lanes[e] >= WIDENINGS) return
    if (m.major[e] && t.lanes[e] === WIDENINGS - 1) this.stay(e)
    t.lanes[e]++; t.lanes[e ^ 1]++
    t.rebuilt(m.from[e]); t.rebuilt(m.to[e])
    const margins = m.margin(e, m.half(e))
    for (const { p, lost } of margins) {
      const x = this.stripPrice(p, lost), own = this.plotOwner(p)
      this.pool -= x; if (own >= 0) this.hCash[own] += x; else this.fromOutside(-x)
      this.shrink(p, lost)
    }
    m.cede(e, margins)
  }
  /** main streets, by link, whose building line has moved to `LATER`; and plots of public buildings that stood there before */
  moved = new Set<number>(); early = new Set<number>()
  /** The building line of a main street moves. What stands along it or is being built keeps its place; whatever replaces it has to keep behind the new line. */
  private stay(e: number) {
    const { map: m } = this, was = (k: number) => k === (e & ~1) || k === (e | 1) ? broad(m.major[k], Math.min(2, this.traffic.lanes[k])) : m.line(k)
    const near = m.along4(e, LATER)
    for (const p of near) if (this.bPub[p]) this.early.add(p); else this.hold(p, was)
    for (const j of this.projects) if (near.has(j.plot)) j.early = 1
    this.moved.add(e & ~1)
  }
  /** Saved cities: the third widening of a main street took less land once. The plots give up what is missing. */
  caughtUp() {
    const { map: m, traffic: t } = this, H = this.hCap
    if (this.hDine.length !== H) { this.hDine = i32(H).fill(-1); this.hOften = f32(H); this.hFare = f32(H) }
    for (let e = 0; e < m.links; e += 2) if (m.major[e] && t.lanes[e] === WIDENINGS) { if (!this.moved.has(e)) this.stay(e); const more = m.margin(e, m.half(e)); if (!more.length) continue; for (const { p, lost } of more) this.shrink(p, lost); m.cede(e, more) }
  }
  private shrink(p: number, lost: number) { const left = 1 - lost / this.map.area[p]; this.bLand[p] *= left; this.bCover[p] /= left; for (const j of this.projects) if (j.plot === p) j.cover /= left }
  /** what the owner of a plot wants for it */
  asks(q: number) { return this.worth(q) * ASK }
  /** Would a larger building on this plot and those next door earn more, after paying the neighbours what they ask? Looks along the street, the cheaper side first. */
  joining(p: number, alone: Plan, old: number, luck: number, occ: number[], yieldNeed: number): Union | undefined {
    const { map: m } = this, free = (q: number) => q >= 0 && this.ready[q] && !this.bBusy[q] && !this.bPub[q] && !this.bHeld[q] && !m.site[q]
    // plots of unequal depth make an L: nobody wants that unless open land behind fills it, or their own is one already
    const most = Math.max(STEPPED, hollow(m.shapes[p]!) + .01), plain = (s: Piece) => hollow(s) <= most
    let A = m.area[p], rise = m.slope[p] * A, price = 0, best = Math.max(alone.value * 1.03, alone.value + A), found: Union | undefined
    const plots: number[] = [p]
    // a hall needs depth: open land behind the plots is for sale too, and cheaper
    const reach = (land: Piece, any: boolean) => {
      for (const deep of any ? [0] : DEEPER) {
        const to = deep ? m.deeper(land, plots, deep, k => this.open[k]) : m.squared(land, plots, k => this.open[k]), quad = to && lot(to)
        if (!to || !quad) continue
        const B = extentOf(to), more = (B - A) * Math.max(20, this.bLand[p] / m.area[p] * RAW), pays = price + more
        const plan = this.design(p, B, rise / A, occ, yieldNeed, undefined, quad, hidden(to), to), gain = plan.value - pays
        if ((any || plan.cls >= HALL) && plain(to) && gain > best && plan.value * luck > plan.cost * .08 && plan.value * luck - pays > old * 1.1) { best = gain; found = { plan, plots: plots.slice(1), price: pays, deep: to, more } }
      }
    }, works = this.allows(m.pnode[p], 2)
    if (works) reach(m.shapes[p]!, false)
    // land next door that belongs to nobody
    if (alone.value * luck > old * .7 && alone.value > 0) {
      const to = m.gap(p, true), quad = to && lot(to)
      if (to && quad) {
        const B = extentOf(to), more = (B - A) * Math.max(20, this.bLand[p] / A * RAW), plan = this.design(p, B, rise / A, occ, yieldNeed, undefined, quad, hidden(to), to), gain = plan.value - more
        if (gain > Math.min(best, alone.value) && plan.value * luck > plan.cost * .08 && plan.value * luck - more > old * 1.1) { best = gain; found = { plan, plots: [], price: more, deep: to, more } }
      }
    }
    while (plots.length < JOIN) {
      // the neighbour that suits best and asks least
      let q = -1, low = Infinity, land: Piece | undefined
      for (const x of plots) for (const k of m.beside[x]) {
        if (plots.includes(k) || !free(k)) continue
        const ask = this.asks(k) / m.area[k]; if (ask >= low) continue
        const u = m.together([...plots, k]); if (!u) continue
        const v = ask * (1 + .3 * odd(u)); if (v < low) { low = v; q = k; land = u }
      }
      const quad = land && lot(land)
      if (q < 0 || !quad) break
      price += this.asks(q); A += m.area[q]; rise += m.slope[q] * m.area[q]; plots.push(q)
      const plan = this.design(p, A, rise / A, occ, yieldNeed, undefined, quad, hidden(land!), land!), gain = plan.value - price
      if (!plain(land!)) reach(land!, true)
      else if (gain > best && plan.value * luck > plan.cost * .08 && plan.value * luck - price > old * 1.1) { best = gain; found = { plan, plots: plots.slice(1), price } }
      if (works) reach(land!, false)
    }
    // land beside or behind a neighbour's building costs less than the neighbour's whole plot
    if (alone.value > 0) for (const k of m.beside[p]) {
      if (!free(k) || this.bCls[k] < 0 || m.area[k] < 600 || this.services.eyed(k)) continue
      let whole = -1
      for (const { rest, part } of m.spare(k, this.stands(k), this.policy.maxCoverage, this.bCls[k] >= HALL)) {
        const all = m.united(p, part), quad = all && plain(all) && lot(all); if (!all || !quad) continue
        const plan = this.design(p, extentOf(all), m.slope[p], occ, yieldNeed, undefined, quad, hidden(all), all)
        if (plan.value - SURVEY <= best) continue
        if (whole < 0) whole = this.beyond(k, m.shapes[k]!, occ, yieldNeed)
        const price = Math.max(whole - this.beyond(k, rest, occ, yieldNeed), extentOf(part) * Math.max(20, this.bLand[k] / m.area[k] * RAW)) * ASK + SURVEY, gain = plan.value - price
        if (gain > best && plan.value * luck > plan.cost * .08 && plan.value * luck - price > old * 1.1) { best = gain; found = { plan, plots: [], price, slice: { of: k, rest, all } } }
      }
    }
    return found
  }
  /** are they neighbours that make one sensible plot together? */
  joins(p: number, q: number) { return this.o.merge > 0 && this.map.beside[p].includes(q) && !!this.map.together([p, q]) }
  /** plot q becomes part of p, its neighbour along the street */
  absorb(p: number, q: number, land: number) {
    const { map: m } = this, to = m.together([p, q])
    if (!to) return false
    const A = m.area[p], B = m.area[q], mix = (f: Float32Array) => { f[p] = (f[p] * A + f[q] * B) / (A + B); f[q] = 0 }
    mix(m.slope); mix(m.pz); mix(m.woods); mix(this.woods)
    m.remove(q, p); m.redraw(p, to)
    this.bLand[p] += land; this.ready[q] = 0; this.setOwner(q, -1)
    const own = this.parts.get(p) ?? [p]
    for (const k of this.parts.get(q) ?? [q]) { this.into[k] = p; own.push(k) }
    this.parts.delete(q); this.parts.set(p, own); this.merged++; this.mergers.push({ plot: p, gone: q, quad: m.corner(p), border: m.yards.get(p)! })
    return true
  }
  worth(p: number) {
    let v = 0
    for (let u = this.bFirst[p]; u >= 0; u = this.uNext[u]) v += Math.max(0, this.marketRent(u) - OPEX * CLASS_AREA[this.uCls[u]]) * 12 / (this.world.interest + RISK)
    return Math.max(this.bLand[p], v)
  }
  /** where a building stands since its plot was made smaller: x, y, and half its width and depth as vectors */
  bodies = new Map<number, number[]>()
  private hold(p: number, line?: (e: number) => number) { if (this.bCls[p] < 0 || this.bodies.has(p)) return; const { x, y, u, w } = this.map.body(p, this.bCover[p], line); this.bodies.set(p, [x, y, ...u, ...w]) }
  /** the owner of plot p gets money for land; most of it repays the mortgage */
  private credit(p: number, x: number) { const own = this.plotOwner(p); if (own < 0) return; const d = Math.min(this.bDebt[p], x * .7); this.bDebt[p] -= d; this.hCash[own] += x - d; this.fromOutside(x - d) }
  /** where the building on plot p stands */
  private stands(p: number) { const b = this.bodies.get(p); return b ? { x: b[0], y: b[1], u: [b[2], b[3]] as [number, number], w: [b[4], b[5]] as [number, number] } : this.map.body(p, this.bCover[p]) }
  /** what the best building on land s at plot k would be worth */
  private earnings(k: number, s: Piece, occ: number[], yieldNeed: number) { const q = lot(s); return q ? this.design(k, extentOf(s), this.map.slope[k], occ, yieldNeed, undefined, q, hidden(s), s).value : -1e12 }
  /** what plot k is worth with land s beyond the building that is there */
  private beyond(k: number, s: Piece, occ: number[], yieldNeed: number) { let old = 0; if (this.bCls[k] >= 0) { for (let u = this.bFirst[k]; u >= 0; u = this.uNext[u]) old += Math.max(0, this.marketRent(u) - OPEX * CLASS_AREA[this.uCls[u]]) * 12 / yieldNeed; old += this.space(k) * 250 } return Math.max(0, this.earnings(k, s, occ, yieldNeed) - old) }
  /** The owner of plot k keeps `rest` and sells the other part for `price` to whoever builds next door; the building stays. */
  private yieldTo(k: number, rest: Piece, price: number) {
    const { map: m } = this, A = m.area[k], own = this.plotOwner(k), d = Math.min(this.bDebt[k], price * .7)
    this.hold(k); m.redraw(k, rest); this.bLand[k] *= m.area[k] / A; this.bCover[k] *= A / m.area[k]; this.splits[3]++
    if (own < 0) { this.fromOutside(-price); return }
    this.bDebt[k] -= d; this.hCash[own] += price - d; this.fromOutside(-d)
  }
  /** Whoever has just bought a building sells land it does not need, if that is worth more to somebody else: as a plot of its own, to a neighbour, or as open land to the city. The building stays where it is. */
  private partition(p: number, occ: number[], yieldNeed: number) {
    const { map: m, services } = this, free = (k: number) => this.ready[k] && !this.bBusy[k] && !this.bPub[k] && !this.bHeld[k] && !m.site[k] && !services.eyed(k)
    if (!free(p) || this.bCls[p] < 0 || m.area[p] < 800) return
    const beyond = (k: number, s: Piece) => this.beyond(k, s, occ, yieldNeed), at = this.stands(p)
    let best = SURVEY, deal: { rest: Piece; part: Piece; to: number; price: number } | undefined, whole = -1
    for (const { rest, part, back } of m.spare(p, at, this.policy.maxCoverage, this.bCls[p] >= HALL)) {
      if (whole < 0) whole = beyond(p, m.shapes[p]!)
      const loss = Math.max(whole - beyond(p, rest), extentOf(part) * 20), bid = (to: number, x: number) => { if (x - loss > best) { best = x - loss; deal = { rest, part, to, price: (x + loss) / 2 } } }
      if (m.alone(part)) bid(-1, this.earnings(p, part, occ, yieldNeed))
      for (const k of m.beside[p]) if (free(k)) { const u = m.united(k, part); if (u && hollow(u) <= Math.max(STEPPED, hollow(m.shapes[k]!) + .01)) bid(k, beyond(k, u) - beyond(k, m.shapes[k]!)) }
      // the city takes it only as a last resort, at the price of open land, and sells it again with the block
      const price = extentOf(part) * Math.max(20, services.ground(p) * RAW)
      if (!deal && back && price > loss + SURVEY && this.cityCash > price * 20 && m.goesOn(part, at.x, at.y)) deal = { rest, part, to: -2, price }
    }
    if (!deal) return
    const { rest, part, to, price } = deal, A = m.area[p], B = extentOf(part)
    this.hold(p); if (to >= 0) this.hold(to)
    m.redraw(p, rest); this.bLand[p] *= m.area[p] / A; this.bCover[p] *= A / m.area[p]
    this.credit(p, price); this.splits[to < 0 ? to + 2 : 2]++
    if (to >= 0) { const was = m.area[to]; m.redraw(to, m.united(to, part)!); this.pay4(to, price); this.stretch(to, m.area[to] / was, price) }
    else if (to === -1) { const k = m.found(part); if (k !== undefined) { this.blank(k); this.admit(k); this.bLand[k] = Math.max(price, B * 20) } else this.again.add(m.plink[p]) }
    else { this.cityCash -= price; this.fromOutside(-price); this.accounts.add(PLANNING, BUILDING, -price); m.freed += B; this.again.add(m.plink[p]) }
  }
  /** what has to stay on plot p when its borders change: a building, or all that a public building other than a park fills */
  private rooted(p: number): [number, number][] | undefined {
    const { map: m } = this, k = this.bPub[p]
    if (k) { const q = m.corner(p); return k === COMMON + 1 ? undefined : [0, 2, 4, 6].map(i => [q[i], q[i + 1]]) }
    if (this.bCls[p] < 0) return
    const b = this.stands(p); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [b.x + b.u[0] * i + b.w[0] * j, b.y + b.u[1] * i + b.w[1] * j])
  }
  /** Plot p as a party to a deal about borders, together with what lies next to it and belongs to the same public building. Undefined while something is going on there. */
  private holding(p: number, stays = true, alone = false): Holding | undefined {
    const { map: m, services } = this, busy = (k: number) => !this.ready[k] || this.bBusy[k] || this.bHeld[k] || m.site[k] || services.eyed(k)
    let plots = [p], s = m.shapes[p]; if (!s) return
    const of = this.bPub[p] ? services.list.find(f => f.plots.includes(p)) : undefined
    if (!alone && of && of.plots.length > 1) {
      // as many as make one piece
      for (let i = 0; i < plots.length; i++) for (const k of m.beside[plots[i]]) if (!plots.includes(k) && of.plots.includes(k)) { const all = m.whole([...plots, k]); if (all) { plots.push(k); s = all; i = -1; break } }
      plots.sort((a, b) => a - b)
    }
    if (plots.some(k => k !== p && busy(k))) return
    const by = new Map<number, [number, number][]>()
    if (stays) for (const k of plots) { const b = this.rooted(k); if (b) by.set(k, b) }
    return { plots, s, held: by.size ? { at: [...by.values()].flat(), by, keep: this.bPub[p] ? 0 : m.clear(m.shapes[p]!) } : undefined }
  }
  /** the other parties around: those next door, and those across land of nobody */
  private parties(h: Holding, nooks: Piece[] = []) {
    const { map: m, services } = this, out: Holding[] = [], seen = new Set(h.plots)
    for (const k of new Set([...h.plots.flatMap(p => m.beside[p]), ...m.around(nooks, h.plots)])) {
      if (seen.has(k) || !this.ready[k] || this.bBusy[k] || this.bHeld[k] || m.site[k] || services.eyed(k)) continue
      const o = this.holding(k); if (o) { out.push(o); o.plots.forEach(p => seen.add(p)) }
    }
    return out
  }
  /** draws plot p anew, with what is built there where it is */
  private reshape(p: number, to: Piece) { const k = this.bPub[p]; if (!k) this.hold(p); this.map.redraw(p, to, k > 0 && k !== COMMON + 1) }
  /** Plot p gets or loses land by this deal: whoever owns it pays or is paid, the city for public buildings. Returns what the city gets. */
  private settleUp(p: number, was: number, x: number) {
    const { map: m } = this, more = m.area[p] > was
    if (this.bPub[p]) { this.stretch(p, m.area[p] / was, 0); return 0 }
    if (more) { this.pay4(p, x); this.stretch(p, m.area[p] / was, x); return x }
    this.credit(p, x); this.bLand[p] *= m.area[p] / was; this.bCover[p] *= was / m.area[p]; return -x
  }
  private purse(x: number) { this.cityCash += x; this.fromOutside(x); this.accounts.add(PLANNING, BUILDING, x) }
  /** These plots become `now`. `each`: price of a m², or else the price of open land there. Returns what the city gets. */
  private redrawn(now: Map<number, Piece>, each?: number) {
    let city = 0
    for (const [p, to] of now) { const was = this.map.area[p], x = Math.abs(extentOf(to) - was) * (each ?? Math.max(20, this.bLand[p] / was * RAW)); this.reshape(p, to); city += this.settleUp(p, was, x) }
    return city
  }
  /** who next door would take a piece of land without getting a worse plot themselves, and what their plots become: whoever it suits best; undefined: nobody */
  private taker(part: Piece, parties: Holding[]) {
    const { map: m } = this
    let to: { who: Holding; now: Map<number, Piece> } | undefined, low = .05
    for (const who of parties) {
      const one = who.plots.length < 2, u = one ? m.united(who.plots[0], part) : m.joined(who.s, part); if (!u || one && !lot(u)) continue
      const x = messy(u) - messy(who.s); if (x >= low) continue
      const now = m.shared(who, u); if (now) { low = x; to = { who, now } }
    }
    return to
  }
  /** Whoever plans to renew or to build also looks at the shape of the plot (Esther, 2027-01-01): what makes it odd goes to the neighbour it suits, at the price of open land, or becomes a plot of its own. `stays`: so does the building. */
  private trim(p: number, stays: boolean, fits: (rest: Piece) => boolean = () => true) {
    const { map: m } = this, h = this.holding(p, stays); if (!h || messy(h.s) < .5) return false
    const parties = this.parties(h), own = (q: Piece) => m.alone(q) && messy(q) < 1
    const deal = m.simpler(h, parts => { const to = parts.map(q => this.taker(q, parties)?.who ?? (own(q) ? q : undefined)); return to.every((k, i) => k && to.indexOf(k) === i) }); if (!deal || !fits(deal.rest)) return false
    const now = m.shared(h, deal.rest); if (!now) return false
    const each = Math.max(20, this.bLand[p] / m.area[p] * RAW), takers = deal.parts.map(q => this.taker(q, parties))
    let city = this.redrawn(now, each); this.trimmed++
    for (const [i, part] of deal.parts.entries()) {
      const to = takers[i], B = extentOf(part), x = B * each
      if (to) city += this.redrawn(to.now, each)
      else { const k = m.found(part); if (k === undefined) this.again.add(m.plink[p]); else { this.blank(k); this.admit(k); this.bLand[k] = Math.max(x, B * 20); city += x } }
    }
    this.purse(city)
    return true
  }
  /** The owner of plot p and the neighbour with whom it helps most draw a straight border between them. Each pays for what they get, at the price of open land. */
  private border(p: number, stays: boolean) {
    const { map: m } = this, h = this.holding(p, stays); if (!h) return false
    const nooks = m.nooks(h); if (!nooks.length && messy(h.s) < .5) return false
    let best: ReturnType<typeof m.adjust>
    for (const o of this.parties(h, nooks)) { const x = m.adjust(h, o, nooks); if (x && x.gain > (best?.gain ?? 0)) best = x }
    if (best) { this.purse(this.redrawn(best.p) + this.redrawn(best.k)); this.straightened++ }
    const after = best ? this.holding(p, stays) : h, full = nooks.length && after && m.filled(after, best ? m.nooks(after) : nooks), now = full && m.shared(after!, full)
    if (now) this.hand(now, () => now.forEach((to, k) => this.reshape(k, to)))
    return !!(best || now)
  }
  /** a straight border between two plots of the same public building: nobody pays */
  private inner(p: number) {
    const { map: m } = this, all = this.holding(p)?.plots ?? [], one = this.holding(p, true, true)
    let best: ReturnType<typeof m.adjust>
    if (one) for (const k of all) if (k !== p && m.beside[p].includes(k)) { const o = this.holding(k, true, true), x = o && m.adjust(one, o, []); if (x && x.gain > (best?.gain ?? 0)) best = x }
    if (best) { this.redrawn(best.p); this.redrawn(best.k); this.straightened++ }
  }
  straightened = 0
  /** plots made simpler so far */
  trimmed = 0
  /** land given away by owners of buildings: to the city, as a plot of its own, to a neighbour, to one who builds */
  splits = [0, 0, 0, 0]
  /** to an outside investor, at market value */
  sell(p: number, h: number, _r: Rng) {
    const v = this.worth(p) - this.bDebt[p]
    this.hCash[h] += v; this.fromOutside(v); this.setOwner(p, -1)
  }
  /** outside owner offers to 8 random residents; the richest who can pay 30% buys */
  offer(p: number, r: Rng) {
    if (r.next() > .3) return
    const v = this.worth(p)
    let pick = -1, rich = v * .35 + 20000
    for (let k = 0; k < 8; k++) { const h = r.int(this.hTop); if (this.hSize[h] && this.hCash[h] > rich) { rich = this.hCash[h]; pick = h } }
    if (pick < 0) return
    const debt = v * .7, paid = v - this.bDebt[p]
    this.hCash[pick] += debt - v; this.fromOutside(debt - this.bDebt[p] - paid)
    this.bDebt[p] = debt; this.setOwner(p, pick)
  }

  // ---------- one month ----------
  step() {
    this.room()
    const c = this.c
    for (const k of Object.keys(c) as (keyof typeof c)[]) c[k] = 0
    const run = (name: string, fn: () => void) => { const t = performance.now(); fn(); this.timing[name] = (this.timing[name] ?? 0) + performance.now() - t }
    const net = this.outsideNet
    if (this.month % 60 === 0) { this.slotOf.clear(); for (let p = 0; p < this.map.plots; p++) this.plotOwner(p); for (let f = 0; f < this.fTop; f++) this.firmOwner(f); this.heirs.clear() }
    run('neighbourhood', () => this.fields())
    run('family', () => this.demography())
    run('traffic', () => this.traffics())
    this.meanWageNow = this.meanWage()
    if (this.o.inflation) this.level += ((this.month < 24 ? 1 : this.meanWageNow / this.wage0) - this.level) * .05; if (this.month === 23) this.wage0 = this.meanWageNow * WITH_RESEARCH
    run('services', () => this.services.step())
    run('firms', () => this.firms())
    run('jobs', () => { this.childcare(); this.training(); this.startups(); this.jobs() })
    run('homes', () => this.housing())
    run('crime', () => this.crime.step())
    run('money', () => this.pay())
    run('building', () => { this.land(); this.streetworks(); this.expansion(); this.offerAgain() })
    this.services.settle()
    this.accounts.close(this.cityCash + this.fund)
    run('stats', () => this.record(net))
    this.month++
  }

  record(net: number) {
    const { map: m, c } = this
    let pop = 0, hh = 0, out = 0, incs = 0, rents = 0, wb = 0, wbn = 0
    for (let h = 0; h < this.hTop; h++) if (this.hSize[h]) {
      pop += this.hSize[h]; hh++
      if (this.hUnit[h] < 0) out++; else { incs += this.hInc[h]; rents += this.uRent[this.hUnit[h]]; wb += this.hU[h] - this.elsewhere(h); wbn++ }
    }
    const moods = [0, 0, 0]
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] >= 0 && this.fSector[f] !== CITY) moods[this.mood(f)]++
    let small = 0, placed = 0, home = 0, learning = 0
    for (let i = 0; i < this.pTop; i++) if (this.pHh[i] >= 0) { if (this.pAge[i] < 60) { small++; if (this.pCare[i] >= 0) placed++ } home += this.pStay[i]; if (this.pTrain[i]) learning++ }
    let work = 0, car = 0, bus = 0, bike = 0, min = 0, seek = 0
    for (let i = 0; i < this.pTop; i++) if (this.pHh[i] >= 0) { if (this.pFirm[i] >= 0 || this.seeksWork(i)) seek++; if (this.pFirm[i] >= 0) { work++; car += this.pCar[i]; bus += this.pBus[i]; bike += this.pBike[i]; min += this.pMin[i] } }
    const n = Array<number>(SECTORS).fill(0), L = n.slice(); let ps = 0, pd = 0, lawFirms = 0, lawJobs = 0
    for (let f = 0; f < this.fTop; f++) { const s = this.fSector[f]; if (s < 0) continue; n[s]++; L[s] += this.fHeads[f]; if (this.law(f)) { lawFirms++; lawJobs += this.fHeads[f] } if (s === SHOP) { ps += this.fPrice[f] * this.fDemand[f]; pd += this.fDemand[f] } }
    let rs = 0, rn = 0, rc = 0, rcn = 0, re = 0, ren = 0, homes = 0, vac = 0, com = 0, cv = 0
    for (let u = 0; u < this.uTop; u++) {
      const p = this.uPlot[u]
      if (p < 0) continue
      const k = this.uCls[u], a = CLASS_AREA[k]
      if (k >= RES) { com++; if (this.uFirm[u] < 0) cv++; continue }
      homes++
      if (this.uHh[u] < 0) { vac++; continue }
      const x = this.uRent[u], d = this.centreDist[m.pnode[p]]
      rs += x; rn += a
      if (d < .35) { rc += x; rcn += a } else if (d > .75) { re += x; ren += a }
    }
    let land = 0, area = 0, lc = 0, lca = 0, le = 0, lea = 0, fl = 0, bn = 0, plots = 0, used = 0, floor = 0
    for (let p = 0; p < m.plots; p++) {
      if (!this.ready[p] || this.kept(p)) continue
      plots++
      const d = this.centreDist[m.pnode[p]], a = m.area[p], v = this.bLand[p]
      land += v; area += a
      if (d < .35) { lc += v; lca += a } else if (d > .75) { le += v; lea += a }
      if (this.bBusy[p] || this.bPub[p] || this.bCls[p] >= 0) used++
      if (this.bCls[p] >= 0) { fl += this.bFloors[p]; bn++; floor += this.space(p) }
    }
    let cars = 0, hours = 0, hoursN = 0, fee = 0, careN = 0
    for (let h = 0; h < this.hTop; h++) if (this.hSize[h] && this.hUnit[h] >= 0) {
      this.loadMembers(h); cars += this.hCar[h]
      let min = 0
      for (let i = this.hHead[h]; i >= 0; i = this.pNext[i]) min += this.pMin[i]
      hours += this.freeHours(this.memAdults, this.memN, min, this.memCare, this.access[this.node(this.hUnit[h])]) * this.memAdults; hoursN += this.memAdults
    }
    for (let f = 0; f < this.fTop; f++) if (this.fSector[f] === CARE) { fee += this.fPrice[f] * this.fKids[f]; careN += this.fKids[f] }
    this.last = {
      month: this.month, pop, households: hh, homeless: out, workers: work, unemployment: seek ? 1 - work / seek : 0, wage: this.meanWage(),
      rent: rs / Math.max(1, rn), rentCentre: rc / Math.max(1, rcn), rentEdge: re / Math.max(1, ren), vacancy: vac / Math.max(1, homes), comVacancy: cv / Math.max(1, com), rentShare: rents / Math.max(1, incs),
      land: land / area, landCentre: lc / Math.max(1, lca), landEdge: le / Math.max(1, lea), price: ps / Math.max(1, pd), buildPrice: this.buildPrice, homes, floorsAvg: fl / Math.max(1, bn), density: floor / area,
      exportFirms: n[0], shops: n[1], builders: n[2], exportJobs: L[0], opened: c.opened, closed: c.closed, commute: min / Math.max(1, work), carShare: car / Math.max(1, work), busShare: bus / Math.max(1, work), bikeShare: bike / Math.max(1, work), carOwners: cars / Math.max(1, hh), merged: this.merged, factories: this.fHeavy.reduce((s, x, f) => s + (x && this.fSector[f] === EXPORT ? 1 : 0), 0),
      moves: c.moves, jobMoves: c.jobMoves, births: c.births, deaths: c.deaths, accidents: c.accidents, killed: c.killed, thefts: this.crime.thefts, solved: this.crime.solved, released: this.crime.released, inmates: this.crime.inmates, cells: this.crime.cells, crime: this.crime.mean(), cases: this.crime.court.cases, heard: this.crime.court.heard, lapsed: this.crime.court.lapsed, courtWait: this.crime.court.wait, arrived: c.arrived, left: c.left, started: c.started,
      cityCash: this.cityCash, fund: this.fund, debt: this.bank.debt, cityIncome: this.cityIncome, exports: c.exports, imports: c.imports, netOutside: this.outsideNet - net, wellbeing: wb / Math.max(1, wbn), consumption: this.spent / Math.max(1, pop),
      decisions: c.decisions, options: c.options, trips: c.trips, fired: c.fired, service: this.service, unserved: c.unserved, restaurants: n[FOOD], carePlaces: small ? placed / small : 0, stayHome: home, learning, trained: c.trained, freeHours: hoursN ? hours / hoursN : 0, careFee: careN ? fee / careN : 0,
      wageOther: this.tradeWage[0], wageTech: this.tradeWage[1], wageNurse: this.tradeWage[2], wageTeacher: this.tradeWage[3], wageBuilder: this.tradeWage[4], wageResearch: this.tradeWage[5], tech: this.meanTech, invested: c.invested, selfmade: c.selfmade, labs: n[LAB], offices: n[OFFICE], officeJobs: L[OFFICE], lawFirms, lawJobs, exportShare: L[EXPORT] / Math.max(1, work), publicShare: L[CITY] / Math.max(1, work), localShare: this.localShare, openOther: this.tradeOpen[0], openTrade: this.tradeOpen[1] + this.tradeOpen[2] + this.tradeOpen[3] + this.tradeOpen[4] + this.tradeOpen[5] + this.tradeOpen[6], facilities: this.services.list.length, proposals: this.services.proposals.length, ...Object.fromEntries(KINDS.map((k, i) => [k.id, this.services.mean[i]])) as Record<'police' | 'fire' | 'school' | 'secondary' | 'vocational' | 'university' | 'hospital' | 'water' | 'power' | 'waste' | 'sewage' | 'park', number>, hotels: n[HOTEL], nights: this.nights, guestShare: L[HOTEL] / Math.max(1, work), landmarks: this.services.list.reduce((s, f) => s + +(f.mark >= 0), 0), level: this.level, provision: this.services.provision, woods: this.standing(), expect: this.services.expect, condition: this.services.list.reduce((s, f) => s + this.services.condition(f), 0) / Math.max(1, this.services.list.length), streetQuality: this.quality, lanes: this.traffic.lanes.reduce((s, x) => s + x, 0) / 2, bridges: this.services.spansOf(false), tunnels: this.services.spansOf(true), running: this.services.running, tiles: this.openTiles, filled: this.filled, roads: this.traffic.built.reduce((s, x, e) => s + (e & 1 || !x || !this.open[m.ltile[e]] ? 0 : m.len[e]), 0) / 1000, built: used / plots, tilePrice: this.month % 12 === 0 && this.o.tiles ? Math.min(...this.tilePrices(undefined, true)) : 0, cityNet: this.cityNet, slowFirms: moods[0], midFirms: moods[1], fastFirms: moods[2], slowLost: c.slowLost, midLost: c.midLost, fastLost: c.fastLost, ledger: this.month % 12 === 0 ? this.money() - this.ledger0 : 0,
    }
    this.history.push(this.last)
  }

  fingerprint() {
    let x = 0
    for (let h = 0; h < this.hTop; h++) x = hash(x, this.hUid[h], this.hUnit[h], Math.round(this.hCash[h] * 100) | 0)
    for (let f = 0; f < this.fTop; f++) x = hash(x, this.fUid[f], this.fHeads[f], Math.round(this.fWage[f] * 1000) | 0)
    return x.toString(16)
  }
}
