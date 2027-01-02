import { best, usual, rightOnly as reach, type Leg } from './junctions.ts'
import { broad, HALF, VERGE } from './streets.ts'

// How a street is divided into lanes and pavements, and what its junctions look like (T113). Shapes only, in metres; y grows downwards as in the city seen from above.
export type Point = readonly [number, number]

/** One half of a street and what lies in its middle; all widths in metres. */
export interface Profile {
  /** middle to the plots */ edge: number
  /** middle to the kerb */ kerb: number
  /** lanes per direction, and how wide they are */ lanes: number; wide: number
  /** strip in the middle: planted, and a lane for turning left before junctions */ middle: number
  /** cycle lane on each side */ cycle: number
  /** parking between trees, behind the kerb: on how many sides */ bays: number
  /** what is left to walk on, on each side */ walk: number
}
export const BAY = 2
/** what fits between the plots after 0 to 3 widenings. The first one takes no land: it uses the parking. */
const PLANS: [lanes: number, wide: number, middle: number, cycle: number, bays: number][][] = [
  [[1, 3, 0, 0, 1], [1, 3, 3, 0, 0], [2, 3, 0, 0, 0], [2, 3, 3, 0, 0]],
  [[1, 3.25, 0, 1.75, 2], [1, 3.25, 3, 1.75, 0], [2, 3, 3, 1.75, 0], [3, 3, 3, 1.75, 0]],
]
export const profile = (major: number, times: number): Profile => {
  const [lanes, wide, middle, cycle, bays] = PLANS[major][times], edge = Math.max(HALF[major] + VERGE, broad(major, times)), kerb = middle / 2 + lanes * wide + cycle
  return { edge, kerb, lanes, wide, middle, cycle, bays, walk: edge - kerb - (bays ? BAY : 0) }
}

/** A line that can be walked along. */
export class Course {
  at: Point[]; far: number[] = [0]
  constructor(at: Point[]) { this.at = at; for (let i = 1; i < at.length; i++) this.far.push(this.far[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1])) }
  get long() { return this.far[this.far.length - 1] }
  /** the place `s` metres along and `out` metres to the right, and the direction there */
  spot(s: number, out = 0): [x: number, y: number, ux: number, uy: number] {
    const { at, far } = this
    let i = 1
    while (i < at.length - 1 && far[i] < s) i++
    const a = at[i - 1], b = at[i], l = far[i] - far[i - 1] || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, d = s - far[i - 1]
    return [a[0] + ux * d - uy * out, a[1] + uy * d + ux * out, ux, uy]
  }
  /** the line `out` metres to the right, from s to e */
  beside(out: number, s = 0, e = this.long): Point[] {
    const line: Point[] = [], { at, far } = this, put = (x: number, y: number) => { line.push([x, y]) }
    const first = this.spot(s, out); put(first[0], first[1])
    for (let i = 1; i < at.length - 1; i++) if (far[i] > s + .2 && far[i] < e - .2) {
      const p = this.spot(far[i] - .01), q = this.spot(far[i] + .01), nx = -p[3] - q[3], ny = p[2] + q[2], l = Math.hypot(nx, ny) || 1, k = out / Math.max(.5, l / 2)
      put(at[i][0] + nx / l * k, at[i][1] + ny / l * k)
    }
    const last = this.spot(e, out); put(last[0], last[1])
    return line
  }
  back() { return new Course([...this.at].reverse()) }
}

/** a street as seen from one of its ends */
export interface Arm { link: number; line: Course; plan: Profile; major: number; /** how often it was widened */ times: number; angle: number; /** where the junction ends, metres from its middle */ s: number }
/** right: whoever comes from the right goes first. yield: the bigger street does. */
export type Rule = 'right' | 'yield' | 'signals' | 'round'
export interface Junction { x: number; y: number; arms: Arm[]; rule: Rule; /** radius of a roundabout */ R: number }

/** main streets before widened side streets before other side streets */
export const rank = (a: { major: number; times: number }) => a.major ? 2 : +(a.times > 0)
/** the kinds by their numbers in junctions.ts */
export const KINDS: Rule[] = ['right', 'yield', 'signals', 'round']
const leg = (a: Arm, q = 0, out = 0): Leg => ({ rank: rank(a), major: a.major, times: a.times, q, out })
/** the arms one may turn into, by their place in the junction, where cars may only turn right */
export const rightOnly = (j: { arms: Arm[]; rule: Rule }, i: number) => reach(j.arms.map(a => leg(a)), KINDS.indexOf(j.rule), i)

export const turnOf = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const full = (a: number) => (a % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)
/** radius of a roundabout: larger where streets have several lanes */
export const radius = (arms: Arm[]) => arms.some(a => a.plan.lanes > 1) ? 17 : 13
/** how deep a crossing for pedestrians is, and from there to where cars stop */
export const ZEBRA = 3.4, STOP = 1.2

/** radius of a roundabout that leaves the plots at its corners alone: where only three streets meet, or narrow ones, it is a small one */
export const snug = (arms: Arm[]) => {
  const room = arms.map((a, i) => { const b = arms[(i + 1) % arms.length], t = full(b.angle - a.angle), e = a.plan.edge, f = b.plan.edge; return t > 2.9 || t < .05 ? Math.min(e, f) : Math.hypot((f + e * Math.cos(t)) / Math.sin(t), e) })
  return Math.max(7.5, Math.min(radius(arms), ...room.map(r => r - 1.6)))
}

/** Sorts the arms and finds out where the junction ends on each of them, so that corners are round. `tight`: a roundabout has to do without land from the corner plots. */
export const junction = (x: number, y: number, arms: Arm[], rule: Rule, tight = false): Junction => {
  for (const a of arms) { const [px, py] = a.line.spot(Math.min(14, a.line.long / 2)); a.angle = Math.atan2(py - y, px - x); a.s = 1 }
  arms.sort((a, b) => a.angle - b.angle)
  const R = tight ? snug(arms) : radius(arms)
  if (arms.length > 1) for (const [i, a] of arms.entries()) {
    const b = arms[(i + 1) % arms.length], t = full(b.angle - a.angle)
    if (t > 2.9 || t < .05) continue
    const r = a.major && b.major ? 8 : 5, more = r / Math.tan(t / 2)
    a.s = Math.max(a.s, (b.plan.kerb + a.plan.kerb * Math.cos(t)) / Math.sin(t) + more); b.s = Math.max(b.s, (a.plan.kerb + b.plan.kerb * Math.cos(t)) / Math.sin(t) + more)
  }
  for (const a of arms) a.s = Math.min(rule === 'round' ? R + 8 : a.s, 30, a.line.long * .4)
  return { x, y, arms, rule, R }
}

/** a curve from a to b that leaves along one line and arrives along the other */
export const bend = (a: readonly number[], b: readonly number[], n = 8): Point[] => {
  const [ax, ay, aux, auy] = a, [bx, by, bux, buy] = b, det = aux * buy - auy * bux, s = ((bx - ax) * buy - (by - ay) * bux) / det, t = ((bx - ax) * auy - (by - ay) * aux) / det
  // both directions lead away from the junction, so the corner lies behind both points
  if (Math.abs(det) < .1 || s > 0 || t > 0 || s < -60 || t < -60) return [[ax, ay], [bx, by]]
  const cx = ax + aux * s, cy = ay + auy * s
  return Array.from({ length: n + 1 }, (_, k) => { const q = k / n, p = 1 - q; return [p * p * ax + 2 * p * q * cx + q * q * bx, p * p * ay + 2 * p * q * cy + q * q * by] as const })
}
/** the kerb of an arm as it widens towards a roundabout, from where the junction ends; side 1 is to the right of whoever leaves */
export const flare = (j: Junction, a: Arm, side: number): Point[] => {
  const c = a.plan.kerb, p = a.line.spot(a.s, c * side), w = a.angle + side * (Math.asin(Math.min(1, c / j.R)) + 5 / j.R), q = [j.x + j.R * Math.cos(w), j.y + j.R * Math.sin(w)], m = a.line.spot(Math.sqrt(j.R ** 2 - Math.min(c, j.R) ** 2) + .5, c * side)
  return Array.from({ length: 9 }, (_, k) => { const t = k / 8, u = 1 - t; return [u * u * p[0] + 2 * u * t * m[0] + t * t * q[0], u * u * p[1] + 2 * u * t * m[1] + t * t * q[1]] as const })
}
/** the roadway of a junction */
export const floor = (j: Junction): Point[][] => {
  const { arms } = j
  if (j.rule !== 'round') return [arms.flatMap((a, i) => { const b = arms[(i + 1) % arms.length], l = a.line.spot(a.s, -a.plan.kerb); return [[l[0], l[1]] as const, ...bend(a.line.spot(a.s, a.plan.kerb), b.line.spot(b.s, -b.plan.kerb))] })]
  const ring = (r: number): Point[] => Array.from({ length: 48 }, (_, k) => [j.x + r * Math.cos(k * Math.PI / 24), j.y + r * Math.sin(k * Math.PI / 24)] as const)
  return [ring(j.R), ...arms.flatMap(a => {
    const c = a.plan.kerb, half = a.line.beside(-c, 0, a.s), other = a.line.beside(c, 0, a.s).reverse()
    const at = (s: number): Point => { const q = a.line.spot(s); return [q[0], q[1]] }
    return [[...half, ...other], ...[-1, 1].map(side => [...flare(j, a, side), at(j.R * .6), at(a.s)])]
  })]
}
/** which arms have a crossing for pedestrians: where cars have to stop anyway, and once over the main street */
export const crossed = (j: Junction, a: Arm) => {
  if (j.arms.length < 3 || j.rule === 'right') return false
  const top = Math.max(...j.arms.map(rank))
  if (j.rule !== 'yield' || rank(a) < top) return true
  const main = j.arms.filter(b => rank(b) === top); return a === main.reduce((x, b) => b.line.long > x.line.long ? b : x)
}
/** metres from the middle of the junction to where cars wait, and to where they leave it */
export const line = (j: Junction, a: Arm) => j.rule === 'round' ? Math.min(j.R + .8, a.s) : j.arms.length < 3 ? a.s : a.s + (crossed(j, a) ? ZEBRA + STOP : .6)
const WHY: Record<Rule, string> = { right: 'Only side streets that were never widened.', yield: 'Small side streets wait for the bigger street.', signals: 'A main street here has more than two lanes each way.', round: 'Several large streets, with two lanes each way at most.' }
/** Which rule a junction gets: by its streets alone (Esther, 2027-01-01), or adjusted to the vehicles an hour that arrive and leave on each arm. */
export const suits = (arms: Arm[], room: { blocked: boolean }, bridge: boolean, cars?: (a: Arm) => [number, number]): [Rule, string] => {
  if (arms.length < 3) return ['yield', 'No junction, the street only bends or changes its width.']
  const tight = bridge || room.blocked, legs = [...arms].sort((a, b) => a.angle - b.angle).map(a => leg(a, ...(cars?.(a) ?? [0, 0] as [number, number]))), first = usual(legs, tight), last = cars ? best(legs, first, tight) : first, kind = KINDS[last]
  if (last !== first) return [kind, `Saves drivers time here, compared with ${{ right: 'right before left', yield: 'priority for the bigger street', signals: 'signals', round: 'a roundabout' }[KINDS[first]]}.`]
  return [kind, last === 2 && tight && !arms.some(a => a.major && a.times > 1) ? 'No room for a roundabout: a bridge, tunnel or building is in the way.' : kind === 'yield' && legs.some((_, i) => reach(legs, last, i)) ? 'Small side streets wait, and may only turn right.' : WHY[kind]]
}
