/** Shapes that houses do not need: tanks, chimneys, cooling towers, domes and vaults, made of flat pieces. Seen from afar they have fewer sides. */
import { CONCRETE, WATER, rgb, type Kit, type Rgb, type V3 } from './kit.ts'

const TAU = Math.PI * 2
export const sidesOf = (kit: Kit, r: number) => kit.far ? r > 12 ? 16 : 8 : Math.max(10, Math.min(40, Math.round(8 + r * 1.6)))

/** A shape turned about an upright axis, from its outline: radius and height from the bottom up. `long`: how much further it reaches along x and z, for ovals. `inside`: seen from within. */
export const turned = (kit: Kit, x: number, z: number, outline: [r: number, y: number][], kind: number, tint: Rgb | ((k: number, i: number) => Rgb), { sides = 0, long = [1, 1], inside = false, from = 0, to = 1 }: { sides?: number; long?: [number, number]; inside?: boolean; /** a part of the full turn */ from?: number; to?: number } = {}) => {
  const n = sides || sidesOf(kit, Math.max(...outline.map(p => p[0]))), a = Math.round(from * n), b = Math.round(to * n), at = (k: number, [r, y]: [number, number]): V3 => [x + r * long[0] * Math.cos(k / n * TAU), y, z - r * long[1] * Math.sin(k / n * TAU)]
  for (let i = 0; i + 1 < outline.length; i++) for (let k = a; k < b; k++) {
    const p = outline[i], q = outline[i + 1], pts = [at(k, p), ...p[0] ? [at(k + 1, p)] : [], at(k + 1, q), ...q[0] ? [at(k, q)] : []]
    if (pts.length > 2) kit.flat(inside ? pts.reverse() : pts, kind, typeof tint === 'function' ? tint(k, i) : tint)
  }
}
/** a closed tank or tower with a flat top */
export const drum = (kit: Kit, x: number, z: number, r: number, y0: number, y1: number, kind: number, tint: Rgb, top = kind, topTint = tint, r1 = r) => { turned(kit, x, z, [[r, y0], [r1, y1]], kind, tint); turned(kit, x, z, [[r1, y1], [0, y1]], top, topTint) }
/** an open round tank, filled up to `full` of its height */
export const basin = (kit: Kit, x: number, z: number, r: number, h: number, water: Rgb, full = .75, wall = CONCRETE, tint = rgb(0xb7b4aa)) => {
  const t = Math.min(.5, r * .08)
  turned(kit, x, z, [[r, -.3], [r, h], [r - t, h]], wall, tint); if (!kit.far) turned(kit, x, z, [[r - t, h * full - .1], [r - t, h]], wall, tint, { inside: true, sides: sidesOf(kit, r) })
  turned(kit, x, z, [[r - t, h * full], [0, h * full]], WATER, water, { sides: sidesOf(kit, r) })
}
/** an open tank with straight walls */
export const pool = (kit: Kit, x0: number, z0: number, x1: number, z1: number, h: number, water: Rgb, full = .7, tint = rgb(0xb7b4aa)) => {
  const t = .4, y = h * full
  for (const [a, b, c, d] of [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]]) kit.box(a, -.3, b, c, h, d, CONCRETE, tint)
  kit.flat([[x0 + t, y, z1 - t], [x1 - t, y, z1 - t], [x1 - t, y, z0 + t], [x0 + t, y, z0 + t]], WATER, water)
}
/** half a ball, or a flatter one */
export const dome = (kit: Kit, x: number, z: number, r: number, y: number, h: number, kind: number, tint: Rgb, long?: [number, number]) => { const n = kit.far ? 3 : 6; turned(kit, x, z, Array.from({ length: n + 1 }, (_, k): [number, number] => [k === n ? 0 : r * Math.cos(k / n * Math.PI / 2), y + h * Math.sin(k / n * Math.PI / 2)]), kind, tint, { long }) }
/** A roof curved like part of a barrel over a rectangle, `h` high in the middle, with its two ends. Its axis runs along x or z. */
export const vault = (kit: Kit, axis: 'x' | 'z', x0: number, x1: number, z0: number, z1: number, y: number, h: number, kind: number, tint: Rgb, end = kind, endTint = tint, over = 0) => {
  const n = kit.far ? 6 : 14, [u0, u1, v0, v1] = axis === 'x' ? [x0, x1, z0, z1] : [z0, z1, x0, x1], m = (v0 + v1) / 2, w = (v1 - v0) / 2, p = (u: number, k: number, more = 0): V3 => { const a = k / n * Math.PI, v = m - Math.cos(a) * (w + more), q = y + Math.sin(a) ** .8 * h + more; return axis === 'x' ? [u, q, v] : [v, q, u] }
  const face = (pts: V3[], k: number, t: Rgb, flip: boolean) => kit.flat(flip ? pts.reverse() : pts, k, t)
  for (let k = 0; k < n; k++) face([p(u0 - over, k), p(u0 - over, k + 1), p(u1 + over, k + 1), p(u1 + over, k)], kind, tint, axis === 'x')
  for (const [u, s] of [[u0, false], [u1, true]] as const) for (let k = 0; k < n; k++) { const a = p(u, k), b = p(u, k + 1); face([[a[0], y, a[2]], a, b, [b[0], y, b[2]]].filter((q, i) => i !== 1 || q[1] > y + .01).filter((q, i, l) => i !== l.length - 2 || q[1] > y + .01) as V3[], end, endTint, axis === 'x' ? s : !s) }
}
/** a beam, pipe or belt from one point to another, with its top level across */
export const beam = (kit: Kit, a: V3, b: V3, wide: number, high: number, kind: number, tint: Rgb) => {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, u = -(b[2] - a[2]) / l * wide / 2, v = (b[0] - a[0]) / l * wide / 2, p = ([x, y, z]: V3, s: number, t: number): V3 => [x + u * s, y + t * high, z + v * s]
  kit.flat([p(a, 1, 1), p(b, 1, 1), p(b, -1, 1), p(a, -1, 1)], kind, tint); kit.flat([p(a, 1, 0), p(b, 1, 0), p(b, 1, 1), p(a, 1, 1)], kind, tint); kit.flat([p(b, -1, 0), p(a, -1, 0), p(a, -1, 1), p(b, -1, 1)], kind, tint)
  kit.flat([p(a, -1, 0), p(b, -1, 0), p(b, 1, 0), p(a, 1, 0)], kind, tint)
  for (const [q, s] of [[a, -1], [b, 1]] as const) kit.flat([p(q, s, 0), p(q, -s, 0), p(q, -s, 1), p(q, s, 1)], kind, tint)
}
/** A heap that follows the ground: its height above it at every place, drawn in squares of `cell` metres between two corners. */
export const heap = (kit: Kit, x0: number, z0: number, x1: number, z1: number, cell: number, height: (x: number, z: number) => number, look: (x: number, z: number, h: number) => [kind: number, tint: Rgb]) => {
  const n = Math.max(1, Math.ceil((x1 - x0) / cell)), m = Math.max(1, Math.ceil((z1 - z0) / cell)), h = Array.from({ length: (n + 1) * (m + 1) }, (_, i): V3 => { const x = x0 + (x1 - x0) * (i % (n + 1)) / n, z = z0 + (z1 - z0) * (i / (n + 1) | 0) / m; return [x, height(x, z), z] })
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = h[(j + 1) * (n + 1) + i], b = h[(j + 1) * (n + 1) + i + 1], c = h[j * (n + 1) + i + 1], d = h[j * (n + 1) + i]
    if ([a, b, c, d].every(p => p[1] <= -.99)) continue
    const [kind, tint] = look((a[0] + c[0]) / 2, (a[2] + c[2]) / 2, (a[1] + b[1] + c[1] + d[1]) / 4)
    kit.flat([a, b, c], kind, tint); kit.flat([a, c, d], kind, tint)
  }
}
