/** How high buildings reach, in squares of a metre, so that the camera stays outside. No Three.js here, so it can be checked in Node. */
export class Solid {
  x: number; z: number; wide: number; deep: number; top: Float32Array

  /** `pos` and `index` hold triangles. Only roofs and the like count, from `least` metres above the ground: walls stand below them. */
  constructor(pos: ArrayLike<number>, index: ArrayLike<number>, ground: (x: number, z: number) => number, least = 3) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); z0 = Math.min(z0, pos[i + 2]); z1 = Math.max(z1, pos[i + 2]) }
    this.x = Math.floor(x0); this.z = Math.floor(z0); this.wide = Math.max(0, Math.floor(x1) - this.x + 1); this.deep = Math.max(0, Math.floor(z1) - this.z + 1)
    this.top = new Float32Array(this.wide * this.deep).fill(-1e9)
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      if (Math.abs(ny) < .05 * Math.hypot(nx, ny, nz) || Math.max(pos[a + 1], pos[b + 1], pos[c + 1]) < ground(pos[a], pos[a + 2]) + least) continue
      // points close enough together to leave no square out
      const n = Math.ceil(Math.max(Math.hypot(ux, uz), Math.hypot(vx, vz), Math.hypot(ux - vx, uz - vz)) / .7) || 1
      for (let p = 0; p <= n; p++) for (let q = 0; q <= n - p; q++) {
        const s = p / n, t = q / n, y = pos[a + 1] + uy * s + vy * t, k = this.square(pos[a] + ux * s + vx * t, pos[a + 2] + uz * s + vz * t)
        if (y > this.top[k]) this.top[k] = y
      }
    }
    for (let k = 0; k < this.top.length; k++) if (this.top[k] > -1e8 && this.top[k] < ground(this.x + k % this.wide + .5, this.z + (k / this.wide | 0) + .5) + least) this.top[k] = -1e9
  }
  private square(x: number, z: number) { const i = Math.floor(x) - this.x, j = Math.floor(z) - this.z; return i < 0 || j < 0 || i >= this.wide || j >= this.deep ? -1 : j * this.wide + i }
  at(x: number, z: number) { const k = this.square(x, z); return k < 0 ? -1e9 : this.top[k] }
}

type Point = [number, number, number]
const RING = Array.from({ length: 32 }, (_, k) => [Math.cos(k * Math.PI / 16), Math.sin(k * Math.PI / 16)])

/** Moves from `last` to `eye`, but stays `R` metres away from everything below `top`: slides along walls, and over roofs if it comes from above. */
export const slide = (last: Point, eye: Point, top: (x: number, z: number) => number, R = 2): Point => {
  const over = (x: number, z: number) => { let h = top(x, z); for (let k = 0; k < 32; k += 4) h = Math.max(h, top(x + RING[k][0] * R, z + RING[k][1] * R)); return h + R }
  const d = eye.map((v, k) => v - last[k]), far = Math.hypot(...d), n = far > 80 ? 1 : Math.max(1, Math.ceil(far)), p = far > 80 ? [...eye] as Point : [...last] as Point
  for (let i = 0; i < n; i++) {
    const [x, y, z] = p
    if (far <= 80) for (let k = 0; k < 3; k++) p[k] += d[k] / n
    const up = over(p[0], p[2]) - p[1]
    if (up <= 0) continue
    // the shortest way out, and of those about as short the one closest to where it was
    let best = up, to: [number, number] | undefined
    for (let r = .25; r <= 6 && r < best; r += .25) for (const [u, v] of RING) {
      const a = p[0] + u * r, b = p[2] + v * r, cost = r + .1 * Math.hypot(a - x, b - z)
      if (cost < best && over(a, b) <= p[1]) { best = cost; to = [a, b] }
    }
    if (to) { p[0] = to[0]; p[2] = to[1] } else if (up < 3 || far > 80 || over(x, z) > y) p[1] += up; else { p[0] = x; p[1] = y; p[2] = z }
  }
  return p
}
