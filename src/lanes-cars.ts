import { Course, line, rank, rightOnly, turnOf, type Arm, type Junction, type Point } from './lanes.ts'
import type { Rng } from './rng.ts'

// Cars, lorries and buses that follow lanes and wait at junctions, for the test page of T113. Nothing here affects a running city.
const full = (a: number) => (a % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)

/** one direction of a street */
export interface Way { id: number; line: Course; from: number; to: number; arm: Arm; /** where cars enter and where they wait, metres along */ s: number; e: number; major: number; lanes: number; wide: number; middle: number; flow: number; /** cars in each lane, the first one ahead; the last list is the lane for turning left */ queues: Car[][]; stop: number }
/** the way across a junction from one lane into another */
interface Path { from: Way; lane: number; to: Way; into: number; line: Course; turn: -1 | 0 | 1; speed: number; ring?: { a: number; b: number; r: number; s: number; e: number }; clash: Map<Path, [number, number] | null> }
export interface Car { way: Way; lane: number; s: number; v: number; long: number; kind: 0 | 1 | 2; hue: number; next?: Way; path?: Path; on: boolean; aside: number; wait: number; age: number; last?: { path: Path } | { way: Way; lane: number }; halt: number; rest: number }
interface Node { j: Junction; ways: Way[]; busy: Car[]; paths: Map<string, Path>; phases: Phase[]; phase: number; clock: number; green: number; passed: number; /** when each phase was last green */ last: number[] }
/** who has green together; turns: everybody, all but those who turn left, only they */
interface Phase { ways: Way[]; turns: 0 | 1 | 2 }

const GAP = 2, PATIENCE = 3.5, AMBER = 3, CLEAR = 1.5
/** What signals can do, to compare. split: whoever turns left has a green of their own. sense: a green ends early when nobody comes any more. hold: nobody gets green into a street that is full. wave: the next junction along turns green when those from this one arrive. */
export interface Skill { split: boolean; sense: boolean; hold: boolean; wave: boolean }
export class Cars {
  skill: Skill = { split: false, sense: false, hold: false, wave: false }
  ways: Way[] = []; nodes: Node[]; all: Car[] = []; time = 0; want = 0
  private rng: Rng; private weights: number[] = []
  constructor(junctions: Junction[], lines: { from: number; to: number; flow: [number, number] }[], rng: Rng, skill?: Skill) {
    if (skill) this.skill = skill
    this.rng = rng
    this.nodes = junctions.map(j => ({ j, ways: [], busy: [], paths: new Map(), phases: [], phase: 0, clock: 0, green: 10, passed: 0, last: [] }))
    lines.forEach((l, k) => { for (const d of [0, 1]) {
      const from = d ? l.to : l.from, to = d ? l.from : l.to, a = junctions[from].arms.find(x => x.link === k * 2 + d)!, b = junctions[to].arms.find(x => x.link === (k * 2 + d ^ 1))!, p = a.plan, long = a.line.long
      const s = Math.min(junctions[from].rule === 'round' ? line(junctions[from], a) : a.s, long * .45), e = Math.max(long - line(junctions[to], b), long * .55)
      const way: Way = { id: k * 2 + d, line: a.line, from, to, arm: b, s, e, major: a.major, lanes: p.lanes, wide: p.wide, middle: p.middle, flow: l.flow[d], queues: Array.from({ length: p.lanes + 1 }, () => []), stop: a.major && e - s > 70 ? s + 30 : -1 }
      this.ways.push(way); this.nodes[to].ways.push(way)
    } })
    for (const n of this.nodes) if (n.j.rule === 'signals') {
      const left = [...n.ways].sort((a, b) => b.major - a.major || b.flow - a.flow)
      while (left.length) { const a = left.shift()!, k = left.findIndex(b => Math.abs(turnOf(a.arm.angle - b.arm.angle)) > 2.3); const ways = k < 0 ? [a] : [a, left.splice(k, 1)[0]]; if (this.skill.split && ways.length > 1 && ways.every(w => this.own(w)) && n.ways.length > 2) n.phases.push({ ways, turns: 1 }, { ways, turns: 2 }); else n.phases.push({ ways, turns: 0 }) }
      n.last = n.phases.map(() => 0)
      n.clock = rng.next() * 20; this.plan(n)
    }
    let sum = 0; this.weights = this.ways.map(w => sum += (w.flow + 5) * (w.e - w.s) / (w.major ? 11 : 8))
  }
  private plan(n: Node) {
    const need = (p: Phase) => Math.max(...p.ways.map(w => (w.flow + 20) * (p.turns === 2 ? .3 : p.turns ? .7 : 1) / (p.turns === 2 ? 1 : w.lanes))), all = n.phases.reduce((a, p) => a + need(p), 0)
    n.green = (this.skill.sense ? 14 : 7) + 17 * n.phases.length * need(n.phases[n.phase]) / all
  }
  /** is there no room left in a street? */
  private full(w: Way, lane: number) { const q = w.queues[lane]; return q.length > 1 && q[q.length - 1].v < 1 && q[q.length - 1].s - q[q.length - 1].long < w.s + 14 }
  /** how many would use this phase now, those close to the line first */
  private press(n: Node, p: Phase, far: number) {
    let x = 0
    for (const w of p.ways) for (const q of w.queues) for (const c of q) {
      const d = w.e - c.s
      if (d > far || !c.next) break
      const t = this.turn(w, c.next), into = t > 0 ? 0 : t < 0 ? c.next.lanes - 1 : Math.min(c.lane, c.next.lanes - 1)
      if (p.turns && (p.turns === 2) !== t < 0 || this.skill.hold && this.full(c.next, into)) { if (c === q[0]) break; continue }
      x += d < 25 ? 1 : .6
    }
    return x
  }
  /** the next phase: in turn, or the one most are waiting for */
  private turnOver(n: Node, dt: number) {
    const { sense, wave } = this.skill
    n.clock += dt
    if (sense && n.clock > 5 && n.clock < n.green) {
      const mine = this.press(n, n.phases[n.phase], wave ? 70 : 22), others = Math.max(...n.phases.map((p, k) => k === n.phase ? 0 : this.press(n, p, 40)))
      if (others && (!mine || wave && others > 3 * mine + 3)) n.green = n.clock
    }
    if (n.clock <= n.green + AMBER + CLEAR) return
    n.clock = 0; n.last[n.phase] = this.time
    if (sense) {
      let pick = -1, top = 0
      for (let k = 1; k < n.phases.length; k++) { const q = (n.phase + k) % n.phases.length, x = this.press(n, n.phases[q], 60); if (!x) continue; if (!wave) { pick = q; break } const y = x + Math.max(0, this.time - n.last[q] - 60) * .5; if (y > top) { top = y; pick = q } }
      n.phase = pick < 0 ? (n.phase + 1) % n.phases.length : pick
    } else n.phase = (n.phase + 1) % n.phases.length
    this.plan(n)
  }

  /** Cars on the roads together. `each`: cars an hour here for each car a day in the count. */
  crowd(each: number) { this.want = Math.min(1600, Math.round(this.weights[this.weights.length - 1] / 3600 * each * 1.25)); while (this.all.length > this.want) this.leave(this.all[this.rng.next() * this.all.length | 0]); for (let k = 0; k < 40 && this.all.length < this.want; k++) this.enter() }
  private enter() {
    const x = this.rng.next() * this.weights[this.weights.length - 1], w = this.ways[this.weights.findIndex(v => v >= x)], pos = this.rng.next(), u = this.rng.next(), bus = w.major && u < .03, side = this.bus(w), lane = side && bus ? 0 : side + pos * (w.lanes - side) | 0, long = bus ? 12 : u < .1 ? 8.5 : 4.4
    const s = w.s + long + this.rng.next() * Math.max(0, w.e - w.s - long - 8), q = w.queues[lane], k = q.findIndex(c => c.s < s), ahead = q[k < 0 ? q.length - 1 : k - 1], back = k < 0 ? undefined : q[k]
    if (w.e - w.s < long + 12 || ahead && ahead.s - ahead.long < s + 5 || back && back.s > s - long - 8) return
    const c: Car = { way: w, lane, s, v: 5, long, kind: bus ? 2 : u < .1 ? 1 : 0, hue: this.rng.next() * 8 | 0, on: false, aside: 0, wait: 0, age: 0, halt: -1, rest: 0 }
    q.splice(k < 0 ? q.length : k, 0, c); this.all.push(c); this.aim(c)
  }
  private leave(c: Car) {
    const q = c.way.queues[c.lane], i = q.indexOf(c); if (i >= 0) q.splice(i, 1)
    const n = this.nodes[c.way.to], k = n.busy.indexOf(c); if (k >= 0) n.busy.splice(k, 1)
    this.all.splice(this.all.indexOf(c), 1)
  }
  /** where to go at the next junction: as the count has it */
  private aim(c: Car, stay = false) {
    const n = this.nodes[c.way.to], out = this.exits(n, c.way).filter(w => (c.kind < 2 || w.major) && (!stay || this.lanesFor(c.way, w, c.kind)[0] <= c.lane && this.lanesFor(c.way, w, c.kind)[1] >= c.lane))
    let x = this.rng.next() * out.reduce((a, w) => a + w.flow + 1, 0)
    if (out.length || !stay) c.next = out.find(w => (x -= w.flow + 1) <= 0) ?? out[0]
    if (!c.next && c.kind === 2) c.next = this.exits(n, c.way)[0]
  }
  private exits(n: Node, w: Way) { const only = n.j.arms.length > 2 ? rightOnly(n.j, n.j.arms.indexOf(w.arm)) : undefined; return n.j.arms.length < 2 ? [] : n.j.arms.filter((_, k) => !only || only.includes(k)).map(a => this.ways[a.link]).filter(x => x && x.id !== (w.id ^ 1)) }
  private turn(w: Way, to: Way): -1 | 0 | 1 { const t = turnOf(this.nodes[w.to].j.arms.find(a => a.link === to.id)!.angle - w.arm.angle - Math.PI); return this.nodes[w.to].j.arms.length < 3 ? 0 : t > .6 ? 1 : t < -.6 ? -1 : 0 }
  private pocket(w: Way) { const { j } = this.nodes[w.to]; return w.middle > 0 && j.arms.length > 2 && j.rule !== 'round' }
  /** the lanes from which one gets there */
  /** the lane at the kerb is for buses only; cars turn right from the one beside it */
  private bus(w: Way) { return +(w.major > 0 && w.arm.times === 3) }
  private lanesFor(w: Way, to: Way, kind: number): [number, number] { const t = this.turn(w, to), k = w.lanes; return t < 0 ? this.pocket(w) ? [k, k] : [k - 1, k - 1] : t > 0 ? kind === 2 ? [0, 0] : [this.bus(w), this.bus(w)] : [kind === 2 ? 0 : this.bus(w), this.own(w) && !this.pocket(w) ? k - 2 : k - 1] }
  /** do those who turn left have a lane for themselves? */
  private own(w: Way) { return this.pocket(w) || w.lanes > 2 && this.nodes[w.to].j.rule === 'signals' }
  /** metres to the right of the middle line */
  out(w: Way, lane: number) { return lane === w.lanes ? 0 : w.middle / 2 + w.wide * (w.lanes - lane - .5) }

  private path(n: Node, from: Way, lane: number, to: Way): Path {
    const id = `${from.id}/${lane}/${to.id}`, old = n.paths.get(id)
    if (old) return old
    const turn = this.turn(from, to), into = turn > 0 ? Math.min(lane, this.bus(to)) : turn < 0 ? to.lanes - 1 : Math.min(Math.max(lane, lane < this.bus(from) ? 0 : this.bus(to)), to.lanes - 1), a = from.line.spot(from.e, this.out(from, lane)), b = to.line.spot(to.s, this.out(to, into)), { j } = n
    let at: Point[], ring: Path['ring'], speed = turn ? 5 : 12
    if (j.rule === 'round') {
      // against the clock, seen from above
      const r = j.R - (into && lane && j.R > 13 ? 6.5 : 3), a0 = Math.atan2(a[1] - j.y, a[0] - j.x) - 3.5 / r, b0 = Math.atan2(b[1] - j.y, b[0] - j.x) + 3.5 / r
      let w = full(a0 - b0); if (w > 2 * Math.PI - .7) w = .05
      const m = Math.max(2, Math.ceil(w * r / 2)), arc = Array.from({ length: m + 1 }, (_, k) => [j.x + r * Math.cos(a0 - w * k / m), j.y + r * Math.sin(a0 - w * k / m)] as const)
      at = [[a[0], a[1]], ...arc, [b[0], b[1]]]; speed = 6.5
      const l = new Course(at); ring = { a: a0, b: a0 - w, r, s: l.far[1], e: l.far[at.length - 2] }
    } else {
      const k = Math.hypot(b[0] - a[0], b[1] - a[1]) * (turn ? .5 : .35), p = [a[0] + a[2] * k, a[1] + a[3] * k], q = [b[0] - b[2] * k, b[1] - b[3] * k]
      at = Array.from({ length: 13 }, (_, i) => { const t = i / 12, u = 1 - t; return [u ** 3 * a[0] + 3 * u * u * t * p[0] + 3 * u * t * t * q[0] + t ** 3 * b[0], u ** 3 * a[1] + 3 * u * u * t * p[1] + 3 * u * t * t * q[1] + t ** 3 * b[1]] as const })
    }
    const path: Path = { from, lane, to, into, line: new Course(at), turn, speed, ring, clash: new Map() }
    n.paths.set(id, path); return path
  }
  /** where two ways across a junction meet: from here on mine, up to there on the other */
  private clash(a: Path, b: Path): [number, number] | null {
    let hit = a.clash.get(b)
    if (hit !== undefined) return hit
    hit = null
    if (a.from !== b.from) for (const [i, p] of a.line.at.entries()) for (const [k, q] of b.line.at.entries()) if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < 6.5) hit = hit ? [Math.min(hit[0], a.line.far[i]), Math.max(hit[1], b.line.far[k])] : [a.line.far[i], b.line.far[k]]
    a.clash.set(b, hit); return hit
  }
  /** does whoever takes b go before whoever takes a? */
  private before(n: Node, b: Path, a: Path) {
    const d = turnOf(a.from.arm.angle - b.from.arm.angle)
    if (n.j.rule === 'signals') return a.turn < 0 && b.turn >= 0
    if (n.j.rule === 'yield' && rank(a.from.arm) !== rank(b.from.arm)) return rank(b.from.arm) > rank(a.from.arm)
    return Math.abs(d) > 2.3 ? a.turn < 0 && b.turn >= 0 : d > 0
  }
  /** what a signal shows: 0 red, 1 amber, 2 green; `left`: to those who turn left */
  light(w: Way, left = false) { const n = this.nodes[w.to]; if (n.j.rule !== 'signals') return 2; const p = n.phases[n.phase]; return !p.ways.includes(w) || p.turns && (p.turns === 2) !== left ? 0 : n.clock < n.green ? 2 : n.clock < n.green + AMBER ? 1 : 0 }

  /** may this car, the first in its lane, drive into the junction? */
  private free(n: Node, c: Car, p: Path) {
    const { j } = n, d = c.way.e - c.s
    if (j.rule === 'signals') { const l = this.light(c.way, p.turn < 0); if (!l || l === 1 && d > c.v * c.v / 5) return false }
    // nobody enters a junction they cannot leave
    const last = p.to.queues[p.into].at(-1), bound = n.busy.reduce((a, o) => a + (o.path!.to === p.to && o.path!.into === p.into ? o.long + GAP : 0), 0)
    if (last && last.s + last.v * last.v / 5 - last.long - p.to.s < bound + c.long + 1) return false
    if (p.ring) {
      const r = p.ring
      // a full ring would block itself
      if (n.busy.reduce((a, o) => a + o.long + 4, c.long) > 2 * Math.PI * (j.R - 3) * .75) return false
      for (const o of n.busy) if (o.path!.ring && o.path!.from !== c.way) {
        const q = o.path!.ring!, s = o.on ? o.s : 0, at = q.a - Math.max(0, Math.min(q.e, s) - q.s) / q.r, up = full(at - r.a) * r.r, left = full(at - q.b) * r.r
        if (o.on && s - o.long > q.e) continue
        if (up < 5 + o.v * 1.5 && left > up - 1 || 2 * Math.PI * r.r - up < o.long + 3) return false
      }
      return true
    }
    for (const o of n.busy) { const hit = this.clash(p, o.path!); if (hit && !(o.on && o.s - o.long > hit[1] + .5)) return false }
    // whoever has waited long takes a smaller gap
    const hurry = Math.max(.35, Math.min(1, 1.4 - c.wait / 40))
    if (j.arms.length > 2) for (const w of n.ways) if (w !== c.way && (j.rule !== 'signals' || this.light(w) === 2 || this.light(w, true) === 2)) for (const q of w.queues) {
      const o = q[0]
      if (!o?.next || o.on || j.rule === 'signals' && this.light(w, this.turn(w, o.next) < 0) !== 2) continue
      const b = this.path(n, w, o.lane, o.next)
      if (!this.clash(p, b) || !this.before(n, b, p)) continue
      if (o.v < .5 && c.wait > PATIENCE && c.wait > o.wait) continue
      if ((w.e - o.s) / Math.max(o.v, 2.5) < (3.6 + p.line.long / 14) * hurry) return false
    }
    return true
  }

  step(dt: number) {
    this.time += dt
    for (const n of this.nodes) if (n.phases.length) this.turnOver(n, dt)
    for (const w of this.ways) for (const [lane, q] of w.queues.entries()) for (let i = 0; i < q.length; i++) {
      const c = q[i], n = this.nodes[w.to], d = w.e - c.s, top = w.major ? 12.5 : 8.5
      let gap = 1e9, lead = 0, cap = top
      if (i) { gap = q[i - 1].s - q[i - 1].long - c.s; lead = q[i - 1].v }
      else if (c.next) {
        const p = this.path(n, w, lane, c.next)
        cap = Math.min(top, Math.sqrt(p.speed ** 2 + 2.6 * Math.max(0, d)))
        if (!c.path && d < c.v * c.v / 4 + 5 && this.free(n, c, p)) { c.path = p; n.busy.push(c) }
        // somebody from this lane may still have the back of the car in it
        for (const o of n.busy) if (o !== c && o.on && o.path!.from === w && (o.path!.lane === lane)) { const g = d + o.s - o.long; if (g < gap && (o.path === p || o.s - o.long < 5)) { gap = g; lead = o.v } }
        if (!c.path && d < gap) { gap = d + GAP - .3; lead = 0 }
        else if (c.path) { const o = p.to.queues[p.into].at(-1), g = o ? d + p.line.long + o.s - o.long - p.to.s : 1e9; if (g < gap) { gap = g; lead = o!.v } }
      }
      if (c.kind === 2 && w.stop > 0 && c.halt !== w.id && c.s < w.stop + 2) { if (w.stop - c.s < gap) { gap = Math.max(GAP, w.stop - c.s + GAP); lead = 0 } if (Math.abs(c.s - w.stop) < 3 && c.v < .3 && (c.rest += dt) > 9) { c.halt = w.id; c.rest = 0 } }
      this.go(c, gap, lead, cap, dt)
    }
    for (const n of this.nodes) for (const c of n.busy) if (c.on) {
      const p = c.path!, last = p.to.queues[p.into].at(-1)
      let gap = last ? p.line.long - c.s + last.s - last.long - p.to.s : 1e9, lead = last?.v ?? 0
      for (const o of n.busy) if (o !== c && o.on) {
        let g = 1e9
        if (o.path === p) { if (o.s > c.s) g = o.s - o.long - c.s }
        else if (p.ring && o.path!.from === p.from) { if (o.s > c.s && o.s - o.long < o.path!.ring!.e) g = o.s - o.long - c.s }
        else if (p.ring && o.path!.ring) { const a = p.ring, b = o.path!.ring; if (c.s < a.e && o.s - o.long < b.e && !(o.s < b.s && c.s >= a.s)) { const x = a.a - Math.max(0, c.s - a.s) / a.r, y = b.a - Math.max(0, Math.min(o.s, b.e) - b.s) / b.r, along = full(x - y) * a.r; if (along < Math.PI * a.r && along < a.e - c.s + 1) g = along - o.long } }
        else if (o.path!.to === p.to && o.path!.into === p.into) { const x = p.line.long - c.s, y = o.path!.line.long - o.s; if (y < x || y === x && o.hue < c.hue) g = x - y - o.long }
        if (g < gap) { gap = g; lead = o.v }
      }
      this.go(c, gap, lead, p.ring && c.s > p.ring.e ? 9 : p.speed, dt)
    }
    // across the line, into the next street, into another lane
    for (const c of [...this.all]) {
      c.age += dt; c.aside -= Math.sign(c.aside) * Math.min(Math.abs(c.aside), dt * Math.min(1.6, .3 + c.v * .3))
      const n = this.nodes[c.way.to]
      if (!c.on) {
        if (c.s >= c.way.e - .05 && !c.next) { this.leave(c); continue }
        if (c.path && c.s >= c.way.e) { const q = c.way.queues[c.lane]; q.splice(q.indexOf(c), 1); c.on = true; c.s -= c.way.e; c.last = { way: c.way, lane: c.lane }; n.passed++ }
        else if (!c.path && c.next) {
          // whoever has stood for long tries another way
          if (c.wait > 40 && this.rng.next() < dt / 10) this.aim(c, true)
          this.shift(c)
        }
      } else if (c.s >= c.path!.line.long) {
        const p = c.path!; n.busy.splice(n.busy.indexOf(c), 1)
        c.s += p.to.s - p.line.long; c.on = false; c.path = undefined; c.way = p.to; c.lane = p.into; c.last = { path: p }; c.next = undefined; p.to.queues[p.into].push(c); this.aim(c)
        // some have arrived
        if (this.rng.next() < .02) this.leave(c)
      }
    }
    for (let k = 0; k < 3 && this.all.length < this.want; k++) this.enter()
  }
  private go(c: Car, gap: number, lead: number, cap: number, dt: number) {
    const want = GAP + Math.max(0, c.v * 1.1 + c.v * (c.v - lead) / (2 * Math.sqrt(1.6 * 2.4))), a = 1.6 * (1 - (c.v / cap) ** 4 - (want / Math.max(.3, gap)) ** 2)
    c.v = Math.max(0, c.v + Math.max(-7, a) * dt); if (gap < .6) c.v = 0
    c.s += Math.min(c.v * dt, Math.max(0, gap - .3)); c.wait = c.v < .4 ? c.wait + dt : c.v > 2 ? 0 : c.wait
  }
  /** changes lanes towards the one it needs, if there is a gap */
  private shift(c: Car) {
    const w = c.way, [a, b] = this.lanesFor(w, c.next!, c.kind), d = w.e - c.s
    if (c.lane >= a && c.lane <= b) return
    const to = c.lane < a ? c.lane + 1 : c.lane - 1
    if (to === w.lanes && d > Math.min(45, (w.e - w.s) * .5)) return
    if (d < 8 && c.lane < w.lanes) { this.aim(c, true); return }
    const q = w.queues[to], k = q.findIndex(o => o.s < c.s), at = k < 0 ? q.length : k, ahead = q[at - 1], back = q[at]
    if (Math.abs(c.aside) > .5 || ahead && ahead.s - ahead.long < c.s + 1.5 || back && back.s > c.s - c.long - 1.5 - back.v * .6) return
    const old = w.queues[c.lane]; old.splice(old.indexOf(c), 1); q.splice(at, 0, c); c.aside += this.out(w, c.lane) - this.out(w, to); c.lane = to
  }
  /** a place on the car: `back` metres behind its front */
  at(c: Car, back: number): Point {
    const s = c.s - back, spot = (l: Course, x: number, out: number): Point => { const p = l.spot(x, out); return [p[0], p[1]] }
    if (c.on) return s >= 0 || !c.last ? spot(c.path!.line, s, c.aside) : spot(c.way.line, c.way.e + s, this.out(c.way, c.lane) + c.aside)
    if (s < c.way.s && c.last && 'path' in c.last) { const l = c.last.path.line; return spot(l, l.long + s - c.way.s, c.aside) }
    return spot(c.way.line, s, this.out(c.way, c.lane) + c.aside)
  }
}
