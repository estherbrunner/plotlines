import { best, BUSWAY, calm, capacity, lost, rightOnly, usual, type Leg, TUNE } from './junctions.ts'
import type { CityMap } from './map.ts'
import { WIDENINGS } from './streets.ts'

const DAY = 90000
/** vehicles each car stands for: vans, lorries and buses as well. And the share of a day's cars that drive in the busiest hour. */
export const EACH = 3, PEAK = .38

/** Shortest-path tables plus a queueing simulation of every car trip. */
export class Traffic {
  m: CityMap
  /** seconds from node a to node b, at [b * nodes + a] */
  time: Float32Array
  next: Int32Array
  T: Float32Array
  free: Float32Array
  headway: Float32Array
  sum: Float64Array
  cnt: Float64Array
  flow: Float32Array
  last: Float64Array
  head = new Int32Array(DAY)
  nx = new Int32Array(0); by = new Int32Array(0); at = new Int32Array(0); dest = new Int32Array(0); /** 1: a bus */ coach = new Uint8Array(0)
  /** junctions the city has reached */
  open: Uint8Array
  /** how often each street was widened */
  lanes: Uint8Array
  /** 1: a bus line runs along here, so a bus lane is not for cars */
  served: Uint8Array
  /** 1 once a street, bridge or tunnel is there, per direction */
  built: Uint8Array
  /** kind of each junction, see junctions.ts; and for streets from which one may only turn right, the street one gets to, and smaller ones before it */
  rule: Uint8Array; right: Int32Array; also = new Map<number, number[]>()
  /** seconds that cars lose on average because they may not turn left at the end of a street */
  away: Float32Array; private gone: Float64Array
  /** cars a day, over about half a year */
  usual: Float32Array
  /** Junctions change as traffic does, not only when streets are built. Tried in 12 cities over 60 years: no better than the rules in small ones, worse in large ones. */
  static tuned = false
  /** how much a slope slows a car down */
  climb: Float32Array
  trips = 0
  events = 0
  hk: Float64Array; hv: Int32Array; dist: Float64Array

  constructor(m: CityMap, open: Uint8Array) {
    this.m = m; this.open = open
    const { nodes: N } = m, L = m.len.length
    this.time = new Float32Array(N * N); this.next = new Int32Array(N * N).fill(-1)
    this.T = new Float32Array(L); this.free = new Float32Array(L); this.headway = new Float32Array(L)
    this.sum = new Float64Array(L); this.cnt = new Float64Array(L); this.last = new Float64Array(L); this.flow = new Float32Array(L)
    this.lanes = new Uint8Array(L); this.served = new Uint8Array(L); this.built = m.trunk.slice()
    this.climb = new Float32Array(L)
    this.rule = new Uint8Array(N).fill(255); this.right = new Int32Array(L).fill(-1); this.away = new Float32Array(L); this.gone = new Float64Array(L); this.usual = new Float32Array(L)
    this.hk = new Float64Array(L + 4); this.hv = new Int32Array(L + 4); this.dist = new Float64Array(N)
    this.grow()
    for (let d = 0; d < N; d++) this.route(d)
  }

  /** connect fresh junctions: full routes into them, and routes from them into every old one */
  extend(fresh: number[]) {
    const { m, T, next, time, open, built } = this, isFresh = new Set(fresh)
    for (let d = 0; d < m.nodes; d++) if (open[d] && !isFresh.has(d)) {
      const o = d * m.nodes
      for (const u of fresh) time[o + u] = 1e18
      for (let again = true; again;) {
        again = false
        for (const v of fresh) for (let j = m.inStart[v]; j < m.inStart[v + 1]; j++) {
          // streets run both ways, and each pair of links is stored side by side
          // rounded the way it is stored, or very long times would seem to improve for ever
          const e = m.inLink[j] ^ 1, u = m.to[e], w = Math.fround(time[o + u] + T[e])
          if (built[e] && open[u] && w < time[o + v] - 1e-3) { time[o + v] = w; next[o + v] = e; again = true }
        }
      }
    }
    for (const d of fresh) this.route(d)
  }

  private quality = 1; private known = 0
  /** takes in streets that are new on the map */
  grow() {
    const { m } = this
    for (let e = this.known; e < m.links; e++) this.climb[e] = 1 + 6 * Math.min(.4, Math.abs(m.nz[m.from[e]] - m.nz[m.to[e]]) / m.len[e])
    const old = this.known; this.known = m.links
    this.setQuality(this.quality)
    for (let e = old; e < m.links; e++) this.T[e] = this.free[e]
  }
  /** Another street now meets street e between its ends, at junction n: `tail` is the part beyond. Whoever drove along e drives along both. */
  split(e: number, tail: number, n: number) {
    const { m, T, next, time, open, built, lanes, flow, free } = this, a = m.from[e], b = m.to[tail], N = m.nodes
    for (const d of [0, 1]) {
      const p = e ^ d, q = tail ^ d, slow = T[p] / Math.max(.1, free[p])
      this.climb[p] = this.climb[q]; lanes[q] = lanes[p]; this.served[q] = this.served[p]; flow[q] = flow[p]; this.usual[q] = this.usual[p]; this.away[q] = this.away[p]; this.away[p] = 0; built[q] = built[p]; this.cnt[q] = this.sum[q] = this.last[q] = 0
      T[p] = T[q] = slow
    }
    this.setQuality(this.quality)
    for (const p of [e, e ^ 1, tail, tail ^ 1]) T[p] *= free[p]
    if (!built[e]) return
    open[n] = 1
    for (let d = 0; d < N; d++) if (open[d]) {
      const o = d * N
      if (next[o + b] === (e ^ 1)) next[o + b] = tail ^ 1
      const back = time[o + a] + T[e ^ 1], on = time[o + b] + T[tail]
      // never the way it would have to come from
      if (next[o + b] === (tail ^ 1) || next[o + a] !== e && back <= on) { next[o + n] = e ^ 1; time[o + n] = back } else { next[o + n] = tail; time[o + n] = on }
    }
    this.route(n)
  }

  setQuality(q: number) {
    const { m } = this
    this.quality = q
    for (let e = 0; e < m.links; e++) {
      this.free[e] = this.climb[e] * m.len[e] / (m.major[e] ? 11 : 6.5) / Math.min(1.1, .5 + .5 * q) / (1 + .12 * this.lanes[e])
    }
    this.right.fill(-1); this.also.clear()
    for (let n = 0; n < m.nodes; n++) this.settle(n)
  }
  /** the streets in use at junction n, clockwise, by the direction that arrives */
  arms(n: number): number[] {
    const { m, built } = this, out: [number, number][] = []
    for (let j = m.inStart[n]; j < m.inStart[n + 1]; j++) {
      const e = m.inLink[j], s = e >> 1, k = e & 1 ? m.pathAt[s] + 1 : m.pathTo[s] - 2
      if (built[e]) out.push([Math.atan2(m.path[k * 2 + 1] - m.ny[n], m.path[k * 2] - m.nx[n]), e])
    }
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[1])
  }
  /** the same for the junction kinds; `wider`: as if these streets had been widened once more, or twice if they are in the list twice */
  legs(arms: number[], wider: readonly number[] = []): Leg[] {
    const { m, lanes, served, usual, T, free, away, headway } = this
    // where a queue stands, more would come than is counted
    const q = (e: number) => Math.max(usual[e] * PEAK / TUNE.rush * EACH, T[e] - away[e] > 2 * free[e] && headway[e] ? 3960 * EACH / headway[e] : 0)
    return arms.map(e => { const major = m.major[e], times = major && lanes[e] === WIDENINGS && !served[e] ? WIDENINGS + 1 : Math.min(WIDENINGS, lanes[e] + wider.reduce((a, w) => a + +(w === (e & ~1)), 0)); return { major, times, rank: major ? 2 : +(times > 0), q: q(e), out: usual[e ^ 1] * PEAK / TUNE.rush * EACH } })
  }
  private bridged(arms: number[]) { return arms.some(e => this.m.crossing[e] >= 0) }
  /** what junction n lets through, and where one may go from there */
  private settle(n: number) {
    const arms = this.arms(n)
    if (!arms.length) return
    const legs = this.legs(arms).map((l, i) => ({ ...l, q: this.usual[arms[i]] * PEAK / TUNE.rush * EACH })), rules = arms.length > 2
    if (rules && this.rule[n] === 255) this.rule[n] = usual(legs, this.bridged(arms))
    const rule = rules ? this.rule[n] : 1, c = capacity(legs, rule), good = Math.min(1.25, .4 + .6 * this.quality)
    arms.forEach((e, i) => {
      this.free[e] += calm(legs, rule, i); this.headway[e] = 3600 * EACH / Math.max(60, c[i]) / good
      const only = rightOnly(legs, rule, i)
      if (only) { this.right[e] = arms[only[only.length - 1]] ^ 1; if (only.length > 1) this.also.set(e, only.slice(0, -1).map(k => arms[k] ^ 1)) }
    })
  }
  /** A city saved before junctions counted gets those its streets ask for. */
  caughtUp() {
    if (this.by.length !== this.nx.length) this.by = new Int32Array(this.nx.length).fill(-1)
    if (this.coach.length !== this.nx.length) this.coach = new Uint8Array(this.nx.length)
    if (this.usual.some(v => v > 0) || !this.flow.some(v => v > 0)) return
    this.usual.set(this.flow); this.rule.fill(255); this.setQuality(this.quality)
  }
  /** a street at junction n is new, wider or gone */
  rebuilt(n: number) { const arms = this.arms(n); this.rule[n] = arms.length < 3 ? 255 : usual(this.legs(arms), this.bridged(arms)); if (Traffic.tuned && arms.length > 2) this.rule[n] = best(this.legs(arms), this.rule[n], this.bridged(arms)) }
  /** the share of the time lost at junction n that goes if these streets are widened once more */
  relief(n: number, wider: readonly number[]) {
    const arms = this.arms(n), old = this.legs(arms), wide = this.legs(arms, wider)
    if (arms.length < 3) return Math.max(0, 1 - lost(wide, 1) / lost(old, 1))
    const b = this.bridged(arms), rule = usual(wide, b)
    return Math.max(0, 1 - lost(wide, Traffic.tuned ? best(wide, rule, b) : rule) / lost(old, this.rule[n]))
  }

  /** A street opens. At least one of its ends is reached already; returns the other if it was not. Drivers find out about a shortcut over the next year. */
  connect(e: number): number {
    const { m, open } = this
    for (const q of [e, e ^ 1]) { this.built[q] = 1; this.T[q] = this.free[q] }
    this.rebuilt(m.from[e]); this.rebuilt(m.to[e])
    const fresh = open[m.from[e]] ? open[m.to[e]] ? -1 : m.to[e] : m.from[e]
    if (fresh >= 0) { open[fresh] = 1; this.extend([fresh]) }
    return fresh
  }

  /** a street is given up: whoever drove along it takes another way */
  close(e: number) {
    const { m, next, open } = this, N = m.nodes, by = [e, e ^ 1], lost: number[] = []
    for (let d = 0; d < N; d++) if (open[d] && by.some(q => next[d * N + m.from[q]] === q)) lost.push(d)
    for (const q of by) { this.built[q] = 0; this.flow[q] = this.sum[q] = this.cnt[q] = this.last[q] = 0; this.lanes[q] = 0; this.usual[q] = this.away[q] = 0 }
    this.rebuilt(m.from[e]); this.rebuilt(m.to[e])
    return lost
  }

  /** All shortest paths into node d. */
  route(d: number) {
    if (!this.open[d]) return
    const { m, hk, hv, dist, T, next, time, open, built } = this, o = d * m.nodes
    dist.fill(1e18); dist[d] = 0; hk[0] = 0; hv[0] = d
    let n = 1
    while (n) {
      const kk = hk[0], v = hv[0]
      if (--n) {
        const a = hk[n], b = hv[n]
        let i = 0
        for (;;) {
          let c = 2 * i + 1
          if (c >= n) break
          if (c + 1 < n && hk[c + 1] < hk[c]) c++
          if (hk[c] >= a) break
          hk[i] = hk[c]; hv[i] = hv[c]; i = c
        }
        hk[i] = a; hv[i] = b
      }
      if (kk > dist[v]) continue
      for (let j = m.inStart[v]; j < m.inStart[v + 1]; j++) {
        const e = m.inLink[j], u = m.from[e], w = kk + T[e]
        if (built[e] && w < dist[u] && open[u]) {
          dist[u] = w; next[o + u] = e
          let i = n++
          while (i) { const p = i - 1 >> 1; if (hk[p] <= w) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p }
          hk[i] = w; hv[i] = u
        }
      }
    }
    for (let u = 0; u < m.nodes; u++) time[o + u] = dist[u]
  }

  begin(max: number) {
    if (this.nx.length < max) {
      const n = max * 1.4 | 0
      this.nx = new Int32Array(n); this.at = new Int32Array(n); this.by = new Int32Array(n); this.dest = new Int32Array(n); this.coach = new Uint8Array(n)
    }
    this.head.fill(-1); this.last.fill(0); this.trips = 0
  }

  add(a: number, b: number, t: number, coach = 0) {
    if (a === b) return
    const i = this.trips++
    this.at[i] = a; this.by[i] = -1; this.dest[i] = b; this.coach[i] = coach; this.nx[i] = this.head[t]; this.head[t] = i
  }

  run() {
    const { head, nx, at, by, dest, coach, lanes, next, free, last, headway, m, sum, cnt, right, also, time, T, gone } = this, N = m.nodes
    let ev = 0
    for (let t = 0; t < DAY; t++) {
      let c = head[t]
      while (c >= 0) {
        const after = nx[c]
        if (at[c] !== dest[c]) {
          const o = dest[c] * N, w = by[c]
          let e = next[o + at[c]]
          // who may only turn right does so, and finds the way from there
          if (w >= 0 && right[w] >= 0 && e !== right[w] && !also.get(w)?.includes(e)) { e = right[w]; gone[w] += Math.max(0, T[e] + time[o + m.to[e]] - time[o + at[c]]) }
          // on its own lane a bus passes the queue and holds nobody up
          const own = coach[c] && BUSWAY[m.major[e]][lanes[e]], x = own ? t + free[e] : Math.max(t + free[e], last[e] + headway[e])
          at[c] = m.to[e]; by[c] = e; ev++
          if (!own) { last[e] = x; sum[e] += x - t; cnt[e]++ }
          const b = Math.ceil(x)
          if (b < DAY) { nx[c] = head[b]; head[b] = c }
        }
        c = after
      }
    }
    this.events += ev
  }

  /** Drivers learn: expected times move a third of the way to what was observed this month. */
  learn(month: number, days: number) {
    const { m, sum, cnt, T, free, flow, away, gone, usual } = this
    for (let e = 0; e < m.links; e++) {
      const seen = cnt[e] ? sum[e] / cnt[e] : free[e]
      away[e] += ((cnt[e] ? gone[e] / cnt[e] : 0) - away[e]) * .33
      T[e] += (seen + away[e] - T[e]) * .33
      flow[e] = cnt[e] / days; usual[e] += (flow[e] - usual[e]) * .15
    }
    sum.fill(0); cnt.fill(0); gone.fill(0)
    // once a year the city looks whether another kind of junction would serve better
    if (Traffic.tuned) for (let n = month % 12; n < m.nodes; n += 12) { const arms = this.arms(n); if (arms.length > 2 && this.rule[n] < 255) this.rule[n] = best(this.legs(arms), this.rule[n], this.bridged(arms)) }
    for (let d = month % 12; d < m.nodes; d += 12) this.route(d)
    // every lorry uses a road out of the region, so a jam there is known at once
    for (const d of m.exits) if (d % 12 !== month % 12) this.route(d)
  }
}
