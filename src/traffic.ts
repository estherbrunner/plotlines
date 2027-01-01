import type { CityMap } from './map.ts'

const DAY = 90000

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
  nx = new Int32Array(0); at = new Int32Array(0); dest = new Int32Array(0)
  /** junctions the city has reached */
  open: Uint8Array
  /** how often each street was widened */
  lanes: Uint8Array
  /** 1 once a street, bridge or tunnel is there, per direction */
  built: Uint8Array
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
    this.lanes = new Uint8Array(L); this.built = m.trunk.slice()
    this.climb = new Float32Array(L)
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
      this.climb[p] = this.climb[q]; lanes[q] = lanes[p]; flow[q] = flow[p]; built[q] = built[p]; this.cnt[q] = this.sum[q] = this.last[q] = 0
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
      this.free[e] = this.climb[e] * m.len[e] / (m.major[e] ? 11 : 6.5) / Math.min(1.1, .5 + .5 * q) / (1 + .12 * this.lanes[e]) + 4
      // each car stands for a few vans, buses and lorries as well
      this.headway[e] = (m.major[e] ? 20 : 36) / Math.min(1.25, .4 + .6 * q) / 2 ** this.lanes[e]
    }
  }

  /** A street opens. At least one of its ends is reached already; returns the other if it was not. Drivers find out about a shortcut over the next year. */
  connect(e: number): number {
    const { m, open } = this
    for (const q of [e, e ^ 1]) { this.built[q] = 1; this.T[q] = this.free[q] }
    const fresh = open[m.from[e]] ? open[m.to[e]] ? -1 : m.to[e] : m.from[e]
    if (fresh >= 0) { open[fresh] = 1; this.extend([fresh]) }
    return fresh
  }

  /** a street is given up: whoever drove along it takes another way */
  close(e: number) {
    const { m, next, open } = this, N = m.nodes, by = [e, e ^ 1], lost: number[] = []
    for (let d = 0; d < N; d++) if (open[d] && by.some(q => next[d * N + m.from[q]] === q)) lost.push(d)
    for (const q of by) { this.built[q] = 0; this.flow[q] = this.sum[q] = this.cnt[q] = this.last[q] = 0; this.lanes[q] = 0 }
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
      this.nx = new Int32Array(n); this.at = new Int32Array(n); this.dest = new Int32Array(n)
    }
    this.head.fill(-1); this.last.fill(0); this.trips = 0
  }

  add(a: number, b: number, t: number) {
    if (a === b) return
    const i = this.trips++
    this.at[i] = a; this.dest[i] = b; this.nx[i] = this.head[t]; this.head[t] = i
  }

  run() {
    const { head, nx, at, dest, next, free, last, headway, m, sum, cnt } = this, N = m.nodes
    let ev = 0
    for (let t = 0; t < DAY; t++) {
      let c = head[t]
      while (c >= 0) {
        const after = nx[c]
        if (at[c] !== dest[c]) {
          const e = next[dest[c] * N + at[c]]
          const x = Math.max(t + free[e], last[e] + headway[e])
          last[e] = x; at[c] = m.to[e]; ev++
          sum[e] += x - t; cnt[e]++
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
    const { m, sum, cnt, T, free, flow } = this
    for (let e = 0; e < m.links; e++) {
      const seen = cnt[e] ? sum[e] / cnt[e] : free[e]
      T[e] += (seen - T[e]) * .33
      flow[e] = cnt[e] / days
    }
    sum.fill(0); cnt.fill(0)
    for (let d = month % 12; d < m.nodes; d += 12) this.route(d)
    // every lorry uses a road out of the region, so a jam there is known at once
    for (const d of m.exits) if (d % 12 !== month % 12) this.route(d)
  }
}
