import { Rng } from './rng.ts'

export const BLOCK = 90
/** blocks per side of a land tile */
export const TILE = 6

export interface CityMap {
  side: number; nodes: number; nx: Float32Array; ny: Float32Array
  /** links */
  links: number; from: Int32Array; to: Int32Array; len: Float32Array; major: Uint8Array
  /** incoming links per node, CSR */
  inStart: Int32Array; inLink: Int32Array
  /** plots: 4 corners each */
  plots: number; poly: Float32Array; area: Float32Array; pnode: Int32Array
  /** one direction of the street each plot faces, or -1 where no street runs there */
  plink: Int32Array
  /** land tiles per side, and the tile of each plot */
  tiles: number; ptile: Int32Array
  size: number
}

export const makeMap = (seed: number, side: number): CityMap => {
  const r = new Rng(seed, 1, 0, 0)
  const S = side + 1, N = S * S, T = Math.ceil(side / TILE)
  const nx = new Float32Array(N), ny = new Float32Array(N)
  const p1 = r.next() * 6, p2 = r.next() * 6, size = side * BLOCK
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = j * S + i, u = i * BLOCK, v = j * BLOCK
    nx[k] = u + 38 * Math.sin(v / 310 + p1) + (r.next() - .5) * 34
    ny[k] = v + 38 * Math.sin(u / 270 + p2) + (r.next() - .5) * 34
  }
  const from: number[] = [], to: number[] = [], len: number[] = [], major: number[] = []
  // main streets follow the borders of land tiles
  const isMajor = (i: number) => i % TILE === 0
  const link = (a: number, b: number, m: boolean) => {
    const l = Math.hypot(nx[a] - nx[b], ny[a] - ny[b])
    from.push(a, b); to.push(b, a); len.push(l, l); major.push(+m, +m)
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = j * S + i
    if (i < side && (isMajor(j) || j === 0 || j === side || r.next() > .08)) link(k, k + 1, isMajor(j))
    if (j < side && (isMajor(i) || i === 0 || i === side || r.next() > .08)) link(k, k + S, isMajor(i))
  }
  const L = from.length
  const inStart = new Int32Array(N + 1), inLink = new Int32Array(L)
  for (let e = 0; e < L; e++) inStart[to[e] + 1]++
  for (let i = 0; i < N; i++) inStart[i + 1] += inStart[i]
  const c = inStart.slice()
  for (let e = 0; e < L; e++) inLink[c[to[e]]++] = e

  const poly: number[] = [], pnode: number[] = [], ptile: number[] = [], area: number[] = [], plink: number[] = []
  const street = new Map(from.map((a, e) => [a * N + to[e], e]))
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const a = j * S + i, q = [a, a + 1, a + S + 1, a + S]
    const cx = q.reduce((s, k) => s + nx[k], 0) / 4, cy = q.reduce((s, k) => s + ny[k], 0) / 4
    const corner = q.map(k => {
      const d = Math.hypot(nx[k] - cx, ny[k] - cy), f = 1 - 7 / d
      return [cx + (nx[k] - cx) * f, cy + (ny[k] - cy) * f]
    })
    const turn = r.next() < .5 ? 0 : 1
    const [A, B, C, D] = turn ? [corner[1], corner[2], corner[3], corner[0]] : corner
    const at = (u: number, v: number) => [0, 1].map(m =>
      (A[m] * (1 - u) + B[m] * u) * (1 - v) + (D[m] * (1 - u) + C[m] * u) * v)
    const [na, nb, nc, nd] = turn ? [q[1], q[2], q[3], q[0]] : q
    // two rows back to back, each cut into 3 to 5 plots of uneven width
    const split = .42 + r.next() * .16
    for (let row = 0; row < 2; row++) {
      const n = 3 + r.int(3), w = Array.from({ length: n }, () => .7 + r.next() * .6)
      const sum = w.reduce((s, x) => s + x, 0)
      let u = 0
      for (const x of w) {
        const u2 = u + x / sum, v1 = row ? split : 0, v2 = row ? 1 : split
        const P = [at(u, v1), at(u2, v1), at(u2, v2), at(u, v2)]
        let s = 0
        for (let k = 0; k < 4; k++) { const m = P[(k + 1) % 4]; s += P[k][0] * m[1] - m[0] * P[k][1] }
        poly.push(...P.flat()); area.push(Math.abs(s) / 2)
        const mx = (P[0][0] + P[2][0]) / 2, my = (P[0][1] + P[2][1]) / 2
        let best = q[0], bd = 1e9
        for (const k of q) { const d = Math.hypot(nx[k] - mx, ny[k] - my); if (d < bd) { bd = d; best = k } }
        plink.push(street.get(row ? nd * N + nc : na * N + nb) ?? -1)
        pnode.push(best); ptile.push((j / TILE | 0) * T + (i / TILE | 0)); u = u2
      }
    }
  }
  return {
    side, nodes: N, nx, ny, links: L, from: Int32Array.from(from), to: Int32Array.from(to), len: Float32Array.from(len),
    major: Uint8Array.from(major), inStart, inLink, plots: area.length, poly: Float32Array.from(poly),
    area: Float32Array.from(area), pnode: Int32Array.from(pnode), plink: Int32Array.from(plink), size, tiles: T, ptile: Int32Array.from(ptile),
  }
}
