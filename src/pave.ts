/** Streets and junctions of the running city as they are built: roadway, kerbs, pavements, lanes, parking and trees. No Three.js here. The shapes come from lanes.ts. */
import { ASPHALT, CONCRETE, GRASS, Kit, PAVING, PLAIN, rgb, type Rgb, type V3 } from './kit.ts'
import { BAY, bend, crossed, flare, line as halt, rank, rightOnly, ZEBRA, type Arm, type Course, type Junction, type Point, type Profile } from './lanes.ts'
import { CARS, GREENS, LAWN, SLABS, TAR } from './patterns.ts'
import { unit } from './rng.ts'

/** a street between its two junctions; `rise`: how high it lies at each point of its line */
export interface Street { e: number; line: Course; rise: number[]; plan: Profile; major: number; times: number; /** 0 on the ground, 1 a bridge, 2 a tunnel, of which only the ends are seen */ over: number; ends: readonly [Arm, Arm]; at: readonly [Junction, Junction] }
/** a junction and the streets that meet there */
export interface Corner { n: number; y: number; j: Junction; streets: Map<Arm, Street>; /** buses stop here */ stop: boolean }

/** The ground below a street is levelled half a metre under its line. Pavements lie on it, the roadway a kerb lower; a bridge climbs onto its deck. */
export const GROUND = -.5
const WALK = GROUND + .05, ROAD = WALK - .12, LIFT = .02, CLIMB = 12, DECK = .85
/** what can be seen of the ends of a tunnel, metres from the junction */
const MOUTH = 16
const RED = rgb(0x8a4a42), BUS = rgb(0x6d6440), WHITE: Rgb = [.72, .72, .7], KERB = rgb(0xa9a59b), BED = rgb(0x5d4b38), STONE = rgb(0x8f8a80), YELLOW: Rgb = [.75, .5, .05]

const between = (a: number, b: number, t: number) => a + (b - a) * t
/** how high the line of a street lies `s` metres from its start */
export const high = (q: Street, s: number) => {
  const { at, far, long } = q.line; let i = 1
  while (i < at.length - 1 && far[i] < s) i++
  const y = between(q.rise[i - 1], q.rise[i], Math.max(0, Math.min(1, (s - far[i - 1]) / (far[i] - far[i - 1] || 1))))
  return q.over === 1 ? y + DECK * Math.max(0, Math.min(1, Math.min(s, long - s) / CLIMB)) : y
}
/** the same from the end where an arm starts */
const highAt = (q: Street, a: Arm, s: number) => high(q, a === q.ends[0] ? s : q.line.long - s)

/** draws into a kit that stands at the middle of the land */
class Pen {
  kit: Kit
  constructor(kit: Kit) { this.kit = kit; kit.frame(0, 0, 0, 0, 1, 1) }
  /** a flat piece that faces the sky, whichever way its corners run */
  up(pts: V3[], kind: number, tint: Rgb) {
    let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[2] - q[0] * p[2] }
    if (Math.abs(a) > .01) this.kit.flat(a < 0 ? pts : [pts[0], ...pts.slice(1).reverse()], kind, tint)
  }
  /** an upright strip between two lines one above the other, seen from either side */
  wall(top: V3[], deep: number, kind: number, tint: Rgb, turn = false) {
    for (let i = 1; i < top.length; i++) { const [a, b] = turn ? [top[i], top[i - 1]] : [top[i - 1], top[i]], low = (p: V3): V3 => [p[0], p[1] - deep, p[2]]; this.kit.flat([low(a), low(b), b, a], kind, tint) }
  }
  /** the surface between two lines with as many points */
  between(a: V3[], b: V3[], kind: number, tint: Rgb) {
    const side = (p: V3, q: V3, r: V3) => (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2])
    for (let i = 1; i < a.length; i++) {
      const q = [a[i - 1], a[i], b[i], b[i - 1]]
      // in sharp corners the two lines may cross; then each half faces the sky on its own
      if (side(q[0], q[1], q[2]) * side(q[0], q[2], q[3]) < 0) { this.up([q[0], q[1], q[2]], kind, tint); this.up([q[0], q[2], q[3]], kind, tint) } else this.up(q, kind, tint)
    }
  }
}

/** a street seen along its line */
class Strip {
  q: Street; pen: Pen
  constructor(q: Street, pen: Pen) { this.q = q; this.pen = pen }
  /** points at this distance to the right, in pieces that keep patterns sharp */
  edge(out: number, s: number, e: number, level: number): V3[] {
    const { line } = this.q, stops = [s, ...line.far.filter(f => f > s + .2 && f < e - .2), e], all = stops.flatMap((f, i) => { const n = i ? Math.max(1, Math.ceil((f - stops[i - 1]) / 40)) : 1; return Array.from({ length: n }, (_, k) => i ? between(stops[i - 1], f, (k + 1) / n) : f) })
    return all.map(f => this.at(f, out, level))
  }
  at(s: number, out: number, level: number): V3 {
    const { line } = this.q, k = line.far.findIndex((f, i) => i && i < line.far.length - 1 && Math.abs(f - s) < .2), y = high(this.q, s) + level
    if (k < 0) { const p = line.spot(s, out); return [p[0], y, p[1]] }
    const a = line.spot(line.far[k] - .01), b = line.spot(line.far[k] + .01), nx = -a[3] - b[3], nz = a[2] + b[2], l = Math.hypot(nx, nz) || 1, w = out / Math.max(.5, l / 2)
    return [line.at[k][0] + nx / l * w, y, line.at[k][1] + nz / l * w]
  }
  lay(a: number, b: number, s: number, e: number, level: number, kind: number, tint: Rgb) { if (e - s > .05 && Math.abs(a - b) > .02) this.pen.between(this.edge(a, s, e, level), this.edge(b, s, e, level), kind, tint) }
  /** a step from the roadway up to what lies beside it, seen from the roadway; side 1 is to the right */
  kerb(out: number, s: number, e: number, side: number, deep = WALK - ROAD) { if (e - s > .05) this.pen.wall(this.edge(out, s, e, WALK), deep, CONCRETE, KERB, side > 0) }
  dashes(out: number, s: number, e: number, wide = .15, on = 3, off = 3) { for (let t = s; t < e - .5; t += on + off) this.lay(out - wide / 2, out + wide / 2, t, Math.min(e, t + on), ROAD + LIFT, PLAIN, WHITE) }
  tree(s: number, out: number, tall: number, salt: number) {
    const u = (k: number) => unit(this.q.e, Math.round(s * 10), salt, k), p = this.at(s, out, WALK)
    this.pen.kit.tree(unit(this.q.e, 5, 1, 3), p[0], p[1], p[2], u(1) * 6.28, GREENS[this.q.e % GREENS.length], tall * (.88 + .24 * u(2)))
  }
}

/** how far a street is drawn from both of its ends, and where its markings start */
const reach = (q: Street) => {
  const L = q.line.long, [a, b] = q.ends, [ja, jb] = q.at, s0 = a.s, s1 = L - b.s
  return { s0, s1, from: ja.arms.length > 2 ? Math.min(halt(ja, a), L / 2) : s0, to: jb.arms.length > 2 ? Math.max(L - halt(jb, b), L / 2) : s1 }
}

/** `stops`: whether buses stop at its two ends; `crossings`: where vehicles come in over the pavement, as shapes on the map */
export const paveStreet = (q: Street, kit: Kit, stops: readonly [boolean, boolean], crossings: readonly (readonly number[])[]) => {
  const pen = new Pen(kit), way = new Strip(q, pen), { plan: p } = q, { s0, s1, from, to } = reach(q), L = q.line.long, near = !kit.far
  if (q.over === 2) {
    for (const [s, e] of [[s0, MOUTH], [L - MOUTH, s1]]) { way.lay(-p.kerb, p.kerb, s, e, ROAD, ASPHALT, TAR); for (const side of [-1, 1]) { way.lay(side * p.kerb, side * p.edge, s, e, WALK, PAVING, SLABS); way.kerb(side * p.kerb, s, e, side) } }
    return
  }
  // the roadway, from the middle to the kerbs
  const inner = p.kerb - p.cycle, bus = q.major > 0 && q.times === 3 ? inner - p.wide : inner
  for (const side of [-1, 1]) {
    way.lay(0, side * bus, s0, s1, ROAD, ASPHALT, TAR)
    if (bus < inner) way.lay(side * bus, side * inner, s0, s1, ROAD, ASPHALT, BUS)
    if (p.cycle) { way.lay(side * inner, side * p.kerb, s0, from, ROAD, ASPHALT, TAR); way.lay(side * inner, side * p.kerb, from, to, ROAD, ASPHALT, RED); way.lay(side * inner, side * p.kerb, to, s1, ROAD, ASPHALT, TAR) }
  }
  // pavements, with parking between trees where there is room for it
  const shut = [-1, 1].map(side => spans(q, side, crossings, s0, s1))
  for (const side of [-1, 1]) {
    const bays = !q.over && p.bays > (side > 0 ? 0 : 1), out = (x: number) => side * x, ways = shut[side > 0 ? 1 : 0], tall = q.major ? 8 : 6.8
    way.lay(out(bays ? p.kerb + BAY : p.kerb + RAMP), out(p.edge + .06), s0, s1, WALK, PAVING, SLABS)
    if (near) way.pen.wall(way.edge(out(p.edge), s0, s1, WALK), .8, CONCRETE, KERB, side < 0)
    // what lies along the kerb: pavement, which sinks to the roadway where vehicles cross it, and bays
    const strip = (s: number, e: number) => {
      if (bays) way.lay(out(p.kerb + RAMP), out(p.kerb + BAY), s, e, WALK, PAVING, SLABS)
      let last = s
      for (const [a, b] of [...ways.filter(([a, b]) => b > s && a < e), [e, e]] as const) {
        const u = Math.max(s, a), v = Math.min(e, b)
        way.lay(out(p.kerb), out(p.kerb + RAMP), last, u, WALK, PAVING, SLABS); if (near) way.kerb(out(p.kerb), last, u, side)
        if (v - u > .05) {
          pen.between(way.edge(out(p.kerb), u, v, ROAD + .03), way.edge(out(p.kerb + RAMP), u, v, WALK), PAVING, SLABS)
          if (near) for (const t of [u, v]) kit.flat([way.at(t, out(p.kerb), ROAD), way.at(t, out(p.kerb + RAMP), WALK), way.at(t, out(p.kerb), WALK)], CONCRETE, KERB)
        }
        last = Math.max(last, v)
      }
    }
    const bay = (s: number, e: number) => {
      way.lay(out(p.kerb), out(p.kerb + BAY), s, e, ROAD, ASPHALT, STONE)
      if (!near) return
      way.kerb(out(p.kerb + BAY), s, e, side)
      for (const [t, turn] of [[s, side > 0], [e, side < 0]] as const) way.pen.wall([way.at(t, out(p.kerb), WALK), way.at(t, out(p.kerb + BAY), WALK)], WALK - ROAD, CONCRETE, KERB, turn)
      // cars leave their places now and then
      for (let d = s + 3.2; d < e - 2.5; d += 6.4) if (unit(q.e, Math.round(d), side + 2, 7) < .7) { const c = way.at(d, out(p.kerb + BAY / 2), ROAD), [, , ux, uz] = q.line.spot(d), tint = CARS[Math.floor(unit(q.e, Math.round(d), side + 2, 8) * CARS.length)]; kit.put('car', c[0], c[1], c[2], Math.atan2(-uz * side, ux * side), tint) }
    }
    // trees and bays take turns in each stretch between two entrances
    let last = s0, grown = -1e9
    const plantAt = (t: number, x: number, apart: number) => { if (t - grown >= apart) { root(way, t, out(x), tall); grown = t } }
    for (const [u, v] of gaps(ways, Math.max(s0, from + 1), Math.min(s1, to - 1.5))) {
      let t = u + 2
      if (bays) for (; t < v - 1.5; t += 3) {
        plantAt(t, p.kerb + BAY / 2, 9)
        const long = [13, 6.6].find(l => t + 3 + l < Math.min(v - .3, to - 4)); if (!long) break
        strip(last, t + 3); bay(t + 3, t + 3 + long); last = t += 3 + long
      } else if (p.walk > 2.8 && !q.over) for (t += 3; t < v - 1.5; t += 16) plantAt(t, p.kerb + .9, 12)
    }
    strip(last, s1)
    if (q.over) way.pen.wall(way.edge(out(p.edge - .1), s0, s1, WALK + 1), 1, CONCRETE, KERB, side > 0)
  }
  // a planted strip between the lanes for turning left
  const pocket = (k: 0 | 1) => q.at[k].arms.length > 2 && q.at[k].rule !== 'round' ? Math.min(45, (to - from) * .5) : 0, x = from + pocket(0) + 3, y = to - pocket(1) - 3, m = p.middle / 2 - .3
  if (p.middle && y - x > 4 && !q.over) {
    way.lay(-m, m, x, y, WALK + .03, GRASS, LAWN)
    if (near) { for (const side of [-1, 1]) way.pen.wall(way.edge(side * m, x, y, WALK + .03), .15, CONCRETE, KERB, side < 0); for (const [s, turn] of [[x, false], [y, true]] as const) way.pen.wall([way.at(s, -m, WALK + .03), way.at(s, m, WALK + .03)], .15, CONCRETE, KERB, turn) }
    for (let t = x + 4; t < y - 2; t += 12) way.tree(t, 0, 6.5, 3)
  }
  if (!near) return
  // markings
  for (const side of [-1, 1]) {
    for (let k = 1; k < p.lanes; k++) way.dashes(side * (p.middle / 2 + k * p.wide), from, to)
    if (p.cycle) way.dashes(side * inner, from, to, .15, 1.5, 1)
    if (p.middle) way.dashes(side * p.middle / 2, from, to)
  }
  if (!p.middle) if (p.lanes > 1) way.lay(-.08, .08, from, to, ROAD + LIFT, PLAIN, WHITE); else if (q.major) way.dashes(0, from, to)
  // where buses stop
  if (q.major && L - q.ends[0].s - q.ends[1].s > 75) for (const k of [0, 1] as const) if (stops[k]) {
    const s = k ? to - 31 : from + 16, side = k ? -1 : 1, a = side * (inner - p.wide + .3), b = side * (inner - .2)
    for (const o of [a, b]) way.lay(o - .07, o + .07, s, s + 15, ROAD + LIFT, PLAIN, YELLOW)
    for (let t = 0; t < 15; t += 3) way.lay(a + (b - a) * .46, a + (b - a) * .54, s + t, s + t + 1.5, ROAD + LIFT, PLAIN, YELLOW)
  }
}
/** metres over which the pavement sinks where vehicles cross it */
const RAMP = .7
/** stretches of one side of a street that vehicles cross to get to a garage, a yard or a lane, in order and with some room beside them */
const spans = (q: Street, side: number, shapes: readonly (readonly number[])[], s0: number, s1: number) => {
  const { line, plan: p } = q, all: [number, number][] = []
  for (const c of shapes) {
    let a = 1e9, b = -1e9
    for (let i = 0; i < c.length; i += 2) {
      const x0 = c[i], z0 = c[i + 1], x1 = c[(i + 2) % c.length], z1 = c[(i + 3) % c.length], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .5) || 1
      for (let k = 0; k < n; k++) { const [s, o] = beside(line, x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n); if (o * side > p.kerb - .3 && o * side < p.edge + .6) { a = Math.min(a, s); b = Math.max(b, s) } }
    }
    if (b - a > .8 && b > s0 && a < s1) all.push([Math.max(s0, a - ASIDE), Math.min(s1, b + ASIDE)])
  }
  all.sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []; for (const [a, b] of all) { const l = out[out.length - 1]; if (l && a < l[1] + .5) l[1] = Math.max(l[1], b); else out.push([a, b]) }
  return out
}
const ASIDE = .5
/** what is left between them */
const gaps = (taken: [number, number][], s: number, e: number) => { const out: [number, number][] = []; let last = s; for (const [a, b] of [...taken, [e, e]]) { if (Math.min(a, e) - last > 2) out.push([last, Math.min(a, e)]); last = Math.max(last, b) } return out }
/** how far along a line a place is, and how far to the right of it */
const beside = (l: Course, x: number, z: number): [number, number] => {
  let best = 1e9, s = 0, o = 0
  for (let i = 1; i < l.at.length; i++) { const [x0, z0] = l.at[i - 1], dx = l.at[i][0] - x0, dz = l.at[i][1] - z0, q = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / q)), d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t); if (d < best) { best = d; s = l.far[i - 1] + Math.sqrt(q) * t; o = d * ((x - x0) * -dz + (z - z0) * dx < 0 ? -1 : 1) } }
  return [s, o]
}
/** a tree in the pavement, in a bed of its own */
const root = (way: Strip, s: number, out: number, tall: number) => { if (!way.pen.kit.far) way.lay(out - .7, out + .7, s - .7, s + .7, WALK + LIFT, PLAIN, BED); way.tree(s, out, tall, out > 0 ? 1 : 2) }

/** where the edges of two neighbouring streets cross, or halfway if they never do */
const cross = (a: Arm, b: Arm, less = 0, s0 = a.s, s1 = b.s): Point[] => {
  const p = a.line.spot(s0, a.plan.edge - less), q = b.line.spot(s1, less - b.plan.edge), det = p[2] * q[3] - p[3] * q[2], s = ((q[0] - p[0]) * q[3] - (q[1] - p[1]) * q[2]) / det, t = ((q[0] - p[0]) * p[3] - (q[1] - p[1]) * p[2]) / det
  return Math.abs(det) < .1 || s > 0 || t > 0 || s < -60 || t < -60 ? [[p[0], p[1]], [q[0], q[1]]] : [[p[0], p[1]], [p[0] + p[2] * s, p[1] + p[3] * s], [q[0], q[1]]]
}
/** a line cut into n pieces of the same length */
const even = (l: readonly Point[], n: number): Point[] => {
  const far = [0]; for (let i = 1; i < l.length; i++) far.push(far[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]))
  return Array.from({ length: n + 1 }, (_, k) => { const s = far[far.length - 1] * k / n; let i = 1; while (i < l.length - 1 && far[i] < s) i++; const t = (s - far[i - 1]) / (far[i] - far[i - 1] || 1); return [between(l[i - 1][0], l[i][0], t), between(l[i - 1][1], l[i][1], t)] as const })
}
/** the kerb around the corner from one arm to the next */
const around = (j: Junction, a: Arm, b: Arm): Point[] => {
  if (j.rule !== 'round' || j.arms.length < 3) return bend(a.line.spot(a.s, a.plan.kerb), b.line.spot(b.s, -b.plan.kerb))
  const p = flare(j, a, 1), q = flare(j, b, -1).reverse(), wide = (x: Arm) => Math.asin(Math.min(1, x.plan.kerb / j.R)) + 5 / j.R, from = a.angle + wide(a), gap = (b.angle - a.angle + 4 * Math.PI) % (2 * Math.PI) - wide(a) - wide(b)
  // no room for a piece of the ring between two streets close to each other
  if (gap <= 0) return [...p.slice(0, 5), ...q.slice(4)]
  const n = Math.max(1, Math.ceil(gap / .2)); return [...p, ...Array.from({ length: n - 1 }, (_, k) => [j.x + j.R * Math.cos(from + gap * (k + 1) / n), j.y + j.R * Math.sin(from + gap * (k + 1) / n)] as const), ...q]
}
/** how far inside the edge of a street the ground is cut away: it reaches a little under the pavement */
const UNDER = .3
/** what a junction covers of the ground, as the corners of its outline; bridges leave the ground under them alone */
export const outline = ({ j, streets }: Corner): Point[] => {
  const to = (a: Arm) => streets.get(a)!.over === 1 ? Math.min(a.s, 2) : a.s
  return j.arms.length === 1 ? round(j.x, j.y, j.arms[0].plan.edge - UNDER, 16) : j.arms.flatMap((a, i) => { const b = j.arms[(i + 1) % j.arms.length], l = a.line.spot(to(a), UNDER - a.plan.edge); return [[l[0], l[1]] as const, ...cross(a, b, UNDER, to(a), to(b))] })
}
/** the same for a street between its junctions */
export const strips = (q: Street): Point[][] => {
  const { s0, s1 } = reach(q), L = q.line.long, w = q.plan.edge - UNDER
  return (q.over === 1 ? [] : q.over ? [[s0, MOUTH], [L - MOUTH, s1]] : [[s0, s1]]).filter(([s, e]) => e - s > .1).map(([s, e]) => [...q.line.beside(-w, s, e), ...q.line.beside(w, s, e).reverse()])
}
const round = (x: number, z: number, r: number, n: number): Point[] => Array.from({ length: n }, (_, k) => [x + r * Math.cos(k / n * 2 * Math.PI), z + r * Math.sin(k / n * 2 * Math.PI)] as const)

export const paveCorner = (c: Corner, kit: Kit) => {
  const pen = new Pen(kit), { j, y } = c, { arms } = j, n = arms.length, near = !kit.far, flat = (l: readonly Point[], h: number): V3[] => l.map(([x, z]) => [x, h, z])
  if (!n) return
  const fan = (rim: V3[], level: number) => { for (let i = 0; i < rim.length; i++) pen.up([[j.x, y + level, j.y], rim[i], rim[(i + 1) % rim.length]], ASPHALT, TAR) }
  if (n === 1) {
    // the street ends in a half circle
    const a = arms[0], back = a.angle + Math.PI, arc = (r: number, level: number): V3[] => Array.from({ length: 13 }, (_, k) => { const t = back - Math.PI / 2 + k / 12 * Math.PI; return [j.x + r * Math.cos(t), y + level, j.y + r * Math.sin(t)] }), h = highAt(c.streets.get(a)!, a, a.s), side = (r: number, level: number): V3 => { const p = a.line.spot(a.s, r); return [p[0], h + level, p[1]] }, { kerb, edge } = a.plan
    fan([side(kerb, ROAD), ...arc(kerb, ROAD), side(-kerb, ROAD)], ROAD)
    const inner = [side(kerb, WALK), ...arc(kerb, WALK), side(-kerb, WALK)], outer = [side(edge, WALK), ...arc(edge, WALK), side(-edge, WALK)]
    pen.between(inner, outer, PAVING, SLABS); if (near) { pen.wall(inner, WALK - ROAD, CONCRETE, KERB); pen.wall(outer, .8, CONCRETE, KERB, true) }
    return
  }
  const rim: V3[] = [], ring = j.rule === 'round' && n > 2
  arms.forEach((a, i) => {
    const b = arms[(i + 1) % n], ha = highAt(c.streets.get(a)!, a, a.s), hb = highAt(c.streets.get(b)!, b, b.s), N = ring ? 16 : 8
    // as high as the streets where they begin, and as the middle of a roundabout at its ring
    const inner = even(around(j, a, b), N), outer = even(cross(a, b), N), h = (k: number) => { const t = k / N; return ring ? y + (t < .5 ? ha - y : hb - y) * Math.max(0, Math.abs(t - .5) * 4 - 1) : between(ha, hb, t) }
    const lift = (l: Point[], level: number): V3[] => l.map(([x, z], k) => [x, h(k) + level, z])
    rim.push(...lift(inner, ROAD)); pen.between(lift(inner, WALK), lift(outer, WALK), PAVING, SLABS)
    if (near) { pen.wall(lift(inner, WALK), WALK - ROAD, CONCRETE, KERB, true); pen.wall(lift(outer, WALK), .8, CONCRETE, KERB) }
  })
  fan(rim, ROAD)
  if (n < 3) return
  if (ring) {
    const r = j.R - 5, top = y + ROAD + .1, disc = (r: number, h: number, kind: number, tint: Rgb) => { const l = flat(round(j.x, j.y, r, 20), h); pen.up(l, kind, tint); if (near) pen.wall([...l, l[0]], .25, CONCRETE, KERB, true) }
    disc(r, top, PAVING, STONE)
    if (j.R > 10.5) { disc(r - 1.5, top + .12, GRASS, LAWN); kit.tree(unit(c.n, 5, 1, 3), j.x, top, j.y, c.n, GREENS[c.n % GREENS.length], 8) }
  }
  if (!near) return
  for (const [i, a] of arms.entries()) {
    const q = c.streets.get(a)!, { plan: p, line: l } = a, e = halt(j, a), mid = p.middle / 2, right = -(mid + p.lanes * p.wide), c0 = ring ? j.R + 4 : a.s + .3
    if (q.over === 2) continue
    const at = (s: number, out: number): V3 => { const o = l.spot(s, out), h = s >= a.s ? highAt(q, a, s) : ring ? between(y, highAt(q, a, a.s), Math.max(0, (s - j.R) / (a.s - j.R || 1))) : highAt(q, a, s); return [o[0], h + ROAD + LIFT, o[1]] }
    const mark = (x0: number, x1: number, s: number, e: number) => pen.up([at(s, x0), at(e, x0), at(e, x1), at(s, x1)], PLAIN, WHITE)
    if (crossed(j, a) && c0 + ZEBRA < l.long * .5) for (let x = -p.kerb + .5; x < p.kerb - .3; x += 1) mark(x, x + .5, c0, c0 + ZEBRA)
    if (e > l.long * .5) continue
    if (j.rule === 'signals') {
      mark(right, p.middle ? mid : 0, e, e + .5)
      const s = at(e, -(p.kerb + .5)), [, , ux, uz] = l.spot(e); kit.put('signal', s[0], s[1] + WALK - ROAD, s[2], Math.atan2(ux, uz))
    }
    if (ring || j.rule === 'yield' && arms.some(b => rank(b) > rank(a))) for (let x = right + .2; x < -.5; x += .9) pen.up([at(e + 1.1, x), at(e + 1.1, x + .6), at(e + .2, x + .3)], PLAIN, WHITE)
    // an arrow for those who turn left from a lane of their own
    if (!ring && p.middle && l.long > 50 && !rightOnly(j, i)) { mark(-.08, .08, e + 5.4, e + 9); mark(0, .9, e + 5.4, e + 5.56); pen.up([at(e + 5.9, .8), at(e + 5.06, .8), at(e + 5.48, 1.3)], PLAIN, WHITE) }
  }
}
