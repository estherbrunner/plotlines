import { TRACK } from './junctions.ts'
import { EACH, type Traffic } from './traffic.ts'
import type { CityMap } from './map.ts'

/** metres a second with stops in between, and what each junction costs */
const PACE = 4.4, CROSS = 4
/** vehicles a day at which a street without a cycle lane feels twice as long as it is: on a side street, on a main street */
const DREAD = [4000, 5000]
/** not worked out yet */
const UNKNOWN = 65535

/** Cyclists take the way that feels shortest: along cycle lanes and quiet streets, around busy ones and steep ones. They never stand in a jam, and hold nobody up. */
export class Bikes {
  m: CityMap; t: Traffic
  /** seconds from every junction to every other, detours and busy streets counted as they feel */
  ride: Uint16Array
  static on = true
  /** worked out at least once */
  get known() { return this.ride.some(x => x < UNKNOWN) }
  constructor(m: CityMap, t: Traffic) { this.m = m; this.t = t; this.ride = new Uint16Array(m.nodes * m.nodes).fill(UNKNOWN) }
  /** how much longer street e feels than a quiet, flat one */
  feels(e: number) {
    const { m, t } = this, major = m.major[e], cars = (t.flow[e] + t.flow[e ^ 1]) * EACH
    return (TRACK[major][t.lanes[e]] ? 1 : (major ? 1.2 : 1) + Math.min(2, cars / DREAD[major])) * (1 + 2.5 * (t.climb[e] - 1))
  }
  /** the ways into a twelfth of all junctions, every month; into all of them at once for a city saved before there were bikes */
  step(month: number, all = false) {
    if (!Bikes.on) return
    const { m, t } = this, N = m.nodes, w = new Float64Array(m.links), dist = new Float64Array(N), hk = new Float64Array(m.links + 4), hv = new Int32Array(m.links + 4)
    for (let e = 0; e < m.links; e++) w[e] = m.len[e] / PACE * this.feels(e) + CROSS
    for (let d = all ? 0 : month % 12; d < N; d += all ? 1 : 12) {
      if (!t.open[d]) continue
      dist.fill(1e18); dist[d] = 0; hk[0] = 0; hv[0] = d
      let n = 1
      while (n) {
        const kk = hk[0], v = hv[0]
        if (--n) {
          const a = hk[n], b = hv[n]
          let i = 0
          for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= a) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c }
          hk[i] = a; hv[i] = b
        }
        if (kk > dist[v]) continue
        for (let j = m.inStart[v]; j < m.inStart[v + 1]; j++) {
          const e = m.inLink[j], u = m.from[e], x = kk + w[e]
          if (!t.built[e] || !t.open[u] || x >= dist[u]) continue
          dist[u] = x
          let i = n++
          while (i) { const p = i - 1 >> 1; if (hk[p] <= x) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p }
          hk[i] = x; hv[i] = u
        }
      }
      for (let u = 0, o = d * N; u < N; u++) this.ride[o + u] = Math.min(UNKNOWN, dist[u])
    }
  }
  /** minutes from door to door; a street that is new may take a year to get known */
  min(a: number, b: number) { const x = this.ride[b * this.m.nodes + a]; return x === UNKNOWN ? Infinity : x / 60 + 2 }
}
