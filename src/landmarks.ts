/** The eight landmarks. Each is built once, so each has a shape of its own that can be told from far away. */
import { ASPHALT, CONCRETE, GLASS, GRASS, GRAVEL, METAL, PAVING, PLAIN, PLASTER, SEAM, WATER, WOOD, rgb, type Rgb, type V3 } from './kit.ts'
import { GREY, GREENROOF, Plot, finish, flags, lawn, mass, portico, stadium, type Box, type Look } from './civic.ts'
import { LINE, STONES, TAR, clamp, darker, type Lot, type Pattern } from './patterns.ts'
import { beam, dome, drum, sidesOf, turned, vault } from './shapes.ts'

/** in the order of LANDMARKS in services.ts */
export const MARKS = ['museum', 'garden', 'concert', 'tower', 'aquarium', 'stadium', 'opera', 'fair'] as const
export type Mark = typeof MARKS[number]

const WHITE = rgb(0xf4f2ea), COPPER = rgb(0x5c9482), STEEL = rgb(0xb4babd), SANDSTONE = rgb(0xe3d3ae), PALE = rgb(0xd9d5ca), PANE = rgb(0x8fb9b4), SEA = rgb(0x2f86a8), GOLD = rgb(0xc9a24a), FOREST = rgb(0x3d5f38)
const box = (x0: number, z0: number, x1: number, z1: number, f = 1): Box => ({ x0, x1, z0, z1, f })
/** a square in front with trees in rows, lamps and benches */
const square = (p: Plot, tint: Rgb) => { const { lot } = p; flags(p, 0, tint); for (let k = 0; k < 5; k++) { const s = p.spot(2.2, 1.2, true, 1, p.street - 2); if (s) lot.kit.put('bench', s[0] + 1.1, lot.ground(s[0], s[1]), s[1] - .6) } p.avenue(8) }
/** what is left of the plot: cars behind, trees around */
const rest = (p: Plot, trees: number, hedge = true) => { p.drive(-20); p.park(40, .7); p.green(trees, hedge ? 'hedge' : undefined, 10); finish(p) }
/** a round or oval body, kept free of everything else */
const claim = (p: Plot, x: number, z: number, a: number, b: number) => { p.lot.take(x - a - 1, z - b - 1, x + a + 1, z + b + 1); p.lot.solid.push([x - a * .7, z - b * .7, x + a * .7, z + b * .7]) }
/** posts around a glass wall */
const posts = (p: Plot, x: number, z: number, a: number, b: number, n: number, h: number, tint: Rgb, r = .25) => { const { kit } = p.lot; if (!kit.far) for (let k = 0; k < n; k++) { const t = (k + .5) / n * 6.2832, X = x + a * Math.cos(t), Z = z - b * Math.sin(t); kit.box(X - r, 0, Z - r, X + r, h, Z + r, PLAIN, tint) } }

/** a temple of the arts: columns all along the front, a court with a dome of glass */
const museum = (p: Plot) => {
  const { lot } = p, { kit } = lot, stone = p.of([SANDSTONE, PALE, rgb(0xe6dcc6)]), W = Math.min(p.W, 72), D = Math.min(p.D - 1, W * .7, 48), t = Math.min(13, D * .34)
  p.ground(PAVING)
  const look: Look = { skin: { style: 'rooms', kind: PLASTER, tint: stone, frame: rgb(0xf2efe8) }, S: 5.4, H: 5, roof: 'flat', tiles: COPPER, cover: GREY, panels: false, base: darker(stone, .85) }, x = W / 2
  const front = mass(p, box(-x, -t, x, 0, 2), look, .5)
  if (D > t * 2 + 6) { mass(p, box(-x, -D + t, -x + t, -t, 2), look, -1, true); mass(p, box(x - t, -D + t, x, -t, 2), look, -1, true); mass(p, box(-x, -D, x, -D + t, 2), look); const r = Math.min(x - t, (D - t * 2) / 2) * .94, z = -D / 2; drum(kit, 0, z, r, 0, 11, PLASTER, stone); kit.box(-x + t, 9.8, -D + t, x - t, 10.3, -t, GLASS, PANE); dome(kit, 0, z, r, 11, r * .8, GLASS, PANE); drum(kit, 0, z, r * .16, 11 + r * .76, 11 + r * .98, PLAIN, WHITE); p.body(box(-x + t, -D + t, x - t, -t)) }
  for (const [y, h, o] of [[front.top - .7, .7, .4], [5.2, .35, .2]]) { kit.box(-x - o, y, -.1, x + o, y + h, o, PLAIN, WHITE); for (const e of [-1, 1]) kit.box(Math.min(e * (x - .1), e * (x + o)), y, -t - o, Math.max(e * (x - .1), e * (x + o)), y + h, -.1, PLAIN, WHITE) }
  portico(p, front.at, Math.min(W * .5, 30), 9.4, WHITE, COPPER, METAL)
  // banners tell what is on
  for (const e of [-1, 1]) for (const [k, c] of [0x9c2f2a, 0x2a4f7a].map(rgb).entries()) { const X = e * (W * .32 + k * 3.4); if (Math.abs(X) < x - 1.5) kit.box(X - .9, 3, .12, X + .9, 9, .22, PLAIN, c) }
  square(p, rgb(0x9c2f2a)); rest(p, 1.2)
}

/** palm houses of glass between beds, in a garden with winding ways */
const garden = (p: Plot) => {
  const { lot } = p, { kit } = lot, L = Math.min(p.W * .66, 78), B = Math.min(p.D * .22, 20), z = -Math.max(6, Math.min(p.D * .16, 22)) - B / 2, r = B * .72, h = 5
  p.ground(GRASS)
  if (L > 18) {
    kit.box(-L / 2, -.2, z - B / 2, L / 2, .9, z + B / 2, CONCRETE, PALE); for (const e of [-1, 1]) kit.box(Math.min(e * L / 2, e * r * .8), .9, z - B / 2, Math.max(e * L / 2, e * r * .8), h, z + B / 2, GLASS, PANE)
    for (const e of [-1, 1]) vault(kit, 'x', Math.min(e * L / 2, e * r * .8), Math.max(e * L / 2, e * r * .8), z - B / 2, z + B / 2, h, B * .32, GLASS, PANE)
  }
  // the house in the middle is high enough for palms
  turned(kit, 0, z, [[r + .3, -.2], [r + .3, 1]], CONCRETE, PALE); turned(kit, 0, z, [[r, 1], [r, 9]], GLASS, PANE); turned(kit, 0, z, [[r + .15, 8.8], [r + .15, 9.4]], PLAIN, WHITE); dome(kit, 0, z, r, 9.3, r * .8, GLASS, PANE); drum(kit, 0, z, r * .25, 9.2 + r * .76, 9.4 + r, GLASS, PANE, METAL, WHITE, r * .2)
  if (!kit.far) { for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; kit.box(r * Math.cos(a) - .09, 1, z - r * Math.sin(a) - .09, r * Math.cos(a) + .09, 9.2, z - r * Math.sin(a) + .09, PLAIN, WHITE) } for (let x = -L / 2; x <= L / 2; x += 4) if (Math.abs(x) > r) for (const e of [-1, 1]) kit.box(x - .08, .9, z + e * B / 2 - .08, x + .08, h, z + e * B / 2 + .08, PLAIN, WHITE) }
  const w = Math.max(L / 2, r), deep = Math.max(B / 2, r); p.body(box(-w, z - B / 2, w, z + B / 2)); lot.take(-r - 1, z - deep - 1, r + 1, z + deep + 1)
  lot.lay(PAVING, rgb(0xcbbf9f), -2, z + deep - .4, 2, 200, .05); lot.take(-2, z + deep, 2, 200)
  // beds side by side, each with flowers of one kind
  const hues = [0xd8433b, 0xf0c33c, 0xc75fa8, 0xf4f0e6, 0x8a5fc0, 0xe07a3a].map(rgb), soil = rgb(0x5d4a38)
  for (let k = 0; k < 18; k++) { const s = p.spot(10, 4, k < 8, 1.4, z + deep < -2 && k < 8 ? -1 : -3); if (!s) break; const [x, q] = s; lot.lay(GRASS, soil, x, q - 4, x + 10, q, .06); if (kit.far) { lot.lay(GRASS, darker(hues[k % 6], .8), x + .5, q - 3.5, x + 9.5, q - .5, .09); continue } for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) kit.put(`flowers:${(i + k) % 4}`, x + 1 + i * 1.33, .05, q - .8 - j * 1.2, lot.chance() * 6, undefined, 1.15) }
  // a pond with water lilies
  const s = p.spot(24, 16) ?? p.spot(15, 11); if (s) { const big = lot.taken.at(-1)!, a = (big[2] - big[0]) / 2 - .5, b = (big[3] - big[1]) / 2 - .5, x = (big[0] + big[2]) / 2, q = (big[1] + big[3]) / 2; turned(kit, x, q, [[1, .04], [.93, .28], [.86, .12]], GRAVEL, PALE, { long: [a, b], sides: sidesOf(kit, a) }); turned(kit, x, q, [[.88, .14], [0, .14]], WATER, rgb(0x2f5a5c), { long: [a, b], sides: sidesOf(kit, a) }); if (!kit.far) for (let k = 0; k < 24; k++) { const t = lot.chance() * 6.28, R = Math.sqrt(lot.chance()) * .8; turned(kit, x + a * R * Math.cos(t), q + b * R * Math.sin(t), [[.45, .18], [0, .18]], PLAIN, FOREST, { sides: 7 }) } }
  lawn(p); square(p, rgb(0x3f7f57)); rest(p, 2.4)
}

/** a hall of wood inside a shell of glass, under a roof that hangs like a sail */
const concert = (p: Plot) => {
  const { lot } = p, { kit } = lot, a = Math.min(p.W * .46, 44), b = Math.min(p.D * .42, 30), z = -b - .5, n = kit.far ? 20 : 48, H = clamp(a * .42, 9, 17), at = (k: number, s: number): V3 => { const t = k / n * 6.2832, x = a * s * Math.cos(t), y = H + 5 * (x / a) ** 2 + 2.2 * Math.sin(t * 2), q = z - b * s * Math.sin(t); return [x, y, q] }
  p.ground(PAVING); claim(p, 0, z, a * .9, b * .9)
  for (let k = 0; k < n; k++) { const p0 = at(k, .88), p1 = at(k + 1, .88), q0 = at(k, 1.08), q1 = at(k + 1, 1.08); kit.flat([[p0[0], 0, p0[2]], [p1[0], 0, p1[2]], p1, p0], GLASS, rgb(0x7fa3ad)); kit.flat([p0, p1, q1, q0], WOOD, rgb(0xb08a5e)); const u = (v: V3): V3 => [v[0], v[1] + .8, v[2]]; kit.flat([q0, q1, u(q1), u(q0)], PLAIN, WHITE); kit.flat([u(q0), u(q1), [0, H + 2.5, z]], METAL, WHITE) }
  turned(kit, 0, z, [[.6, 0], [.6, H + 7]], WOOD, rgb(0x9a6b40), { long: [a, b], sides: n }); turned(kit, 0, z, [[.6, H + 7], [0, H + 7.6]], METAL, rgb(0xa9835a), { long: [a, b], sides: n })
  posts(p, 0, z, a * .9, b * .9, 24, H - 1, WHITE)
  for (const e of [-1, 0, 1]) kit.put('shopdoor:2.6:2.6', e * 3.4, .02, z + b * .88 * Math.sqrt(Math.max(0, 1 - (e * 3.4 / (a * .88)) ** 2)) + .25)
  kit.box(-7, 3.1, z + b * .8, 7, 3.4, Math.min(z + b * .9 + 4, p.street), PLAIN, WHITE); square(p, rgb(0x2b3040)); rest(p, 1.2)
}

/** a slim shaft with rooms to look out from, high above everything */
const tower = (p: Plot) => {
  const { lot } = p, { kit } = lot, r = Math.min(4.2, p.W * .2, p.D * .2), R = Math.min(p.W * .4, p.D * .42, 15), z = -Math.min(p.D / 2, R + 1), H = 92, grey = rgb(0xd0cdc4)
  p.ground(PAVING); claim(p, 0, z, R, R)
  drum(kit, 0, z, R, 0, 4.4, GLASS, rgb(0x6f8f98), GRASS, GREENROOF[1]); turned(kit, 0, z, [[R + .8, 4.3], [R + .8, 4.9], [R - .3, 4.9]], PLAIN, WHITE); kit.put('shopdoor:2.6:2.6', 0, .02, z + R + .05)
  turned(kit, 0, z, [[r * 1.9, 4.4], [r * 1.25, 20], [r, 50], [r * .86, H - 6]], CONCRETE, grey, { sides: kit.far ? 8 : 20 })
  // the lift runs behind glass
  kit.box(-.8, 5, z + r * .8, .8, H - 8, z + r * 1.5, GLASS, rgb(0x52646c))
  turned(kit, 0, z, [[r * .86, H - 9], [9.5, H - 1], [10.5, H]], CONCRETE, WHITE); turned(kit, 0, z, [[10.2, H], [10.9, H + 3.6]], GLASS, rgb(0x4d6470)); turned(kit, 0, z, [[11.4, H + 3.5], [11.4, H + 4.2], [8.5, H + 4.3]], PLAIN, WHITE); turned(kit, 0, z, [[8.2, H + 4.2], [7.7, H + 7.4]], GLASS, rgb(0x4d6470)); turned(kit, 0, z, [[8.4, H + 7.3], [3, H + 9.4], [1.3, H + 15]], METAL, STEEL)
  if (!kit.far) for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; kit.put('rail:4.3', 11 * Math.cos(a), H + 4.2, z - 11 * Math.sin(a), a + Math.PI / 2, WHITE) }
  for (let k = 0; k < 4; k++) turned(kit, 0, z, [[1 - k * .2, H + 15 + k * 5], [.9 - k * .2, H + 20 + k * 5]], PLAIN, k % 2 ? WHITE : rgb(0xb8322a), { sides: 8 })
  lot.trees(.6, 9); square(p, rgb(0xb8322a)); rest(p, .8)
}

/** waves of glass and metal beside a basin for seals */
const aquarium = (p: Plot) => {
  const { lot } = p, { kit } = lot, W = Math.min(p.W - 2, 66), D = Math.min(p.D * .62, 36), n = Math.max(3, Math.round(W / 11)), w = W / n, blue = rgb(0x2f7f9f)
  p.ground(PAVING); p.body(box(-W / 2, -D, W / 2, 0)); lot.base(-W / 2, W / 2, -D, 0, darker(PALE, .9))
  // every wave is a little higher than the one before
  for (let k = 0; k < n; k++) { const x = -W / 2 + k * w, h = 5.5 + 5.5 * Math.sin((k + .7) / n * Math.PI); kit.box(x, 0, -D, x + w, h, 0, GLASS, rgb(0x5f9fb5)); vault(kit, 'z', x, x + w, -D, 0, h, w * .36, SEAM, k % 2 ? rgb(0x9fc3cf) : rgb(0xc3d5da), GLASS, rgb(0x5f9fb5), 1.2); if (!kit.far) for (const q of [x + .1, x + w / 2]) kit.box(q - .12, 0, 0, q + .12, h, .14, PLAIN, WHITE) }
  kit.put('shopdoor:2.6:2.6', w * .5 * +(n % 2 === 0), .02, .1); kit.put('fish', -W / 2 + w * .5, 5.5, 1, 0, GOLD, 1.5)
  const s = p.spot(24, 15) ?? p.spot(15, 11); if (s) { const t = lot.taken.at(-1)!, x = (t[0] + t[2]) / 2, z = (t[1] + t[3]) / 2, a = (t[2] - t[0]) / 2 - .6, b = (t[3] - t[1]) / 2 - .6, sides = sidesOf(kit, a); turned(kit, x, z, [[1, 0], [1, 1.1], [.95, 1.1]], GLASS, rgb(0x6fb0c0), { long: [a, b], sides }); turned(kit, x, z, [[.96, .85], [0, .85]], WATER, SEA, { long: [a, b], sides }); for (const [u, v, r] of [[-.3, .1, 2.4], [.15, -.25, 1.7], [.4, .2, 1.3]]) turned(kit, x + u * a, z + v * b, [[r, .5], [r * .7, 1.7], [0, 2.1]], CONCRETE, rgb(0x8f8a7c), { sides: 7 }) }
  square(p, blue); rest(p, 1.2)
}

/** stands around a pitch, steeper above, under a roof that leaves the middle open */
const arena = (p: Plot) => {
  const { lot } = p, { kit } = lot, turn = p.D > p.W, A = Math.min((turn ? p.D : p.W) / 2 - 1, 104), B = Math.min((turn ? p.W : p.D) / 2 - 1, A * .8, 82), z = -Math.min(p.D / 2, (turn ? A : B) + 1), long: [number, number] = turn ? [B, A] : [A, B], n = kit.far ? 24 : 56, k = Math.min(1, A / 90), H = 30 * k + 5
  p.ground(PAVING); claim(p, 0, z, long[0], long[1])
  const pw = A * .56, pd = B * .46; lot.lay(GRASS, rgb(0x5f8a3f), -long[0] * .6, z - long[1] * .6, long[0] * .6, z + long[1] * .6, .05); stadium(lot, 0, z, (turn ? pd : pw) * 2.16, (turn ? pw : pd) * 2.16, PLAIN, rgb(0xa5452f), .07); stadium(lot, 0, z, (turn ? pd : pw) * 2, (turn ? pw : pd) * 2, GRASS, rgb(0x5f8a3f), .1)
  for (let i = 0; i < 10; i++) if (i % 2) { const u0 = -pw * .74 + pw * 1.48 * i / 10, u1 = u0 + pw * .148, v = pd * .74; turn ? kit.flat([[-v, .12, z + u1], [v, .12, z + u1], [v, .12, z + u0], [-v, .12, z + u0]], GRASS, rgb(0x6c9a48)) : kit.flat([[u0, .12, z + v], [u1, .12, z + v], [u1, .12, z - v], [u0, .12, z - v]], GRASS, rgb(0x6c9a48)) }
  const line = (u0: number, v0: number, u1: number, v1: number) => { const [x0, z0, x1, z1] = turn ? [v0, u0, v1, u1] : [u0, v0, u1, v1]; kit.flat([[x0, .15, z + z1], [x1, .15, z + z1], [x1, .15, z + z0], [x0, .15, z + z0]], PLAIN, LINE) }, u = pw * .72, v = pd * .72
  for (const [a, b, c, d] of [[-u, -v, u, -v + .15], [-u, v - .15, u, v], [-u, -v, -u + .15, v], [u - .15, -v, u, v], [-.08, -v, .08, v], [-u, -v * .5, -u * .72, -v * .5 + .15], [-u, v * .5, -u * .72, v * .5 + .15], [-u * .72, -v * .5, -u * .72 + .15, v * .5], [u * .72, -v * .5, u, -v * .5 + .15], [u * .72, v * .5, u, v * .5 + .15], [u * .72, -v * .5, u * .72 + .15, v * .5]]) line(a, b, c, d)
  for (const e of [-1, 1]) turn ? kit.put('goal', 0, .1, z + e * (u - .2), e > 0 ? Math.PI : 0) : kit.put('goal', e * (u - .2), .1, z, -e * Math.PI / 2)
  // rows of seats in two colours, with the numbers of spectators in mind rather than every seat
  const seats = [rgb(0x2a5f9a), rgb(0xd8dde0), rgb(0xb8322a)], tone = p.style() * 3 | 0, N = kit.far ? 3 : 9, rows = (r0: number, y0: number, r1: number, y1: number) => Array.from({ length: N * 2 + 1 }, (_, i): [number, number] => { const t = Math.ceil(i / 2) / N, s = Math.floor(i / 2) / N; return [r0 + (r1 - r0) * s, y0 + (y1 - y0) * t] })
  const seat = (a: number) => (q: number, i: number) => i % 2 === 0 ? CONCRETE_LIGHT : q % Math.round(n / 8) === 0 ? PALE : darker(seats[(tone + a) % 3], .9 + .2 * ((q * 7 + i * 3) % 5) / 5)
  turned(kit, 0, z, [[.64, 0], [.64, 1.2]], CONCRETE, PALE, { long, sides: n, inside: true }); turned(kit, 0, z, rows(.64, 1.2, .8, H * .36), PLAIN, seat(0), { long, sides: n, inside: true }); turned(kit, 0, z, [[.8, H * .36], [.8, H * .48]], GLASS, rgb(0x5a6a72), { long, sides: n, inside: true }); turned(kit, 0, z, rows(.8, H * .48, .965, H * .88), PLAIN, seat(1), { long, sides: n, inside: true })
  // outside: open floors between columns, and a band of light metal
  turned(kit, 0, z, [[.95, -.2], [.95, H * .3]], GLASS, rgb(0x5a6a72), { long, sides: n }); turned(kit, 0, z, [[.95, H * .3], [1, H * .34], [1.01, H * .9]], SEAM, WHITE, { long, sides: n }); posts(p, 0, z, long[0] * .99, long[1] * .99, 56, H * .33, WHITE, .4)
  turned(kit, 0, z, [[1.02, H * .9], [.72, H * 1.02]], METAL, rgb(0xdfe3e4), { long, sides: n }); turned(kit, 0, z, [[1.02, H * .88], [.72, H]], PLAIN, rgb(0x9aa0a2), { long, sides: n, inside: true }); turned(kit, 0, z, [[.72, H], [.72, H * 1.02 + .6]], PLAIN, WHITE, { long, sides: n, inside: true })
  for (const e of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const x = e[0] * long[0] * .68, q = z + e[1] * long[1] * .68; beam(kit, [x * 1.12, H * .8, z + (q - z) * 1.12], [x, H * 1.45, q], 1, 1, METAL, WHITE); kit.box(x - 2.6, H * 1.45, q - .5, x + 2.6, H * 1.45 + 3.4, q + .5, PLAIN, rgb(0xfff6d8)) }
  square(p, seats[tone]); rest(p, .8, false)
}
const CONCRETE_LIGHT = rgb(0xc9c6bc)

/** arcades in front, a round roof of copper, and behind it the high tower for the scenes */
const opera = (p: Plot) => {
  const { lot } = p, { kit } = lot, stone = p.of([rgb(0xeadfc4), rgb(0xe6cfa6)]), W = Math.min(p.W, 64), D = Math.min(p.D - 1, 84), x = W / 2, f = D * .2, h = D * .42, S = 6.4, look: Look = { skin: { style: 'rooms', kind: PLASTER, tint: stone, frame: WHITE }, S, H: 5.4, roof: 'flat', tiles: COPPER, cover: GREY, panels: false, base: STONES[1] ?? stone }
  p.ground(PAVING)
  const { top } = mass(p, box(-x * .8, -f, x * .8, 0, 2), look, .5), back = mass(p, box(-x, -f - h, x, -f, 2), look), y = Math.max(top, back.top), wide = x * .74
  kit.box(-wide, y, -f - h + 1, wide, y + 4, -f - .5, PLASTER, stone); vault(kit, 'z', -wide, wide, -f - h + 1, -f - .5, y + 4, wide * .48, METAL, COPPER, PLASTER, stone, .6)
  const s = mass(p, box(-x * .7, -D, x * .7, -f - h, 2), look), e = x * .62; kit.box(-e, s.top, -D + 1, e, s.top + 15, -f - h, PLASTER, darker(stone, .95)); kit.box(-e - .5, s.top + 14, -D + .5, e + .5, s.top + 15, -f - h + .5, PLAIN, WHITE); lot.gable('x', -e, e, -D + 1, -f - h, s.top + 15, .45, .5, METAL, COPPER, PLASTER, stone)
  // arches between double columns, a balcony above them, and statues on the edge of the roof
  const n = Math.max(3, Math.floor(x * 1.6 / 4.4) | 1), out = Math.min(4, p.street - 1.5); if (out > 1.8) { for (let k = 0; k <= n; k++) { const q = -x * .8 + .6 + (x * 1.6 - 1.2) * k / n; for (const d of [-.42, .42]) kit.put('column:5.4', q + d, 0, out - .6, 0, WHITE, .8) } kit.box(-x * .8, 5.3, 0, x * .8, S + .1, out, PLAIN, WHITE); kit.put(`rail:${(x * 1.6).toFixed(1)}`, 0, S + .1, out - .1, 0, WHITE); kit.box(-x * .8 - .3, -.3, 0, x * .8 + .3, .02, out + .6, PLAIN, PALE) }
  for (const [q, o] of [[top - .8, .45], [S, .2]]) kit.box(-x * .8 - o, q, -f, x * .8 + o, q + .7, o, PLAIN, WHITE)
  for (let k = 0; k <= 4; k++) { const q = -x * .76 + x * 1.52 * k / 4; kit.box(q - .5, top, -.9, q + .5, top + 1.5, .1, PLAIN, WHITE); turned(kit, q, -.4, [[.3, top + 1.5], [.45, top + 2.3], [.25, top + 3.4], [0, top + 3.9]], PLAIN, GOLD, { sides: 7 }) }
  const F = p.street - 6; if (F > out + 5 && lot.free(-4, F - 4, 4, F + 4, .2)) { kit.put('fountain:2.4', 0, lot.ground(0, F), F); lot.take(-3.5, F - 3.5, 3.5, F + 3.5) }
  square(p, rgb(0x9c2f2a)); rest(p, 1.2)
}

/** wide halls side by side under round roofs, with a street of glass between them */
const fair = (p: Plot) => {
  const { lot } = p, { kit } = lot, W = Math.min(p.W - 1, 190), D = Math.min(p.D * .8, 120), n = clamp(Math.round(W / 48), 1, 3), gap = n > 1 ? 9 : 0, w = (W - gap * (n - 1)) / n, h = clamp(w * .2, 7, 11), accent = p.of([0x1f5f8b, 0xb8322a, 0x2f7d5b].map(rgb))
  p.ground(PAVING); p.body(box(-W / 2, -D, W / 2, 0)); lot.base(-W / 2, W / 2, -D, 0, darker(PALE, .9))
  for (let k = 0; k < n; k++) {
    const x = -W / 2 + k * (w + gap)
    for (const [i, [a, b]] of lot.sides(x, x + w, -D, 0).entries()) if (i) lot.wall(a, b, 0, h, 6, METAL, rgb(0xd7dcdf), i % 2 ? () => ({ w: 4.4, h: 1.5, up: h - 2.4, fit: 'ribbon:4.4:1.5' }) : (q, m) => q % 3 === 1 && q < m ? { w: 4, h: 4.4, up: 0, fit: 'gate:4:4.4', tint: accent } : undefined, .5)
    kit.flat([[x, 0, 0], [x + w, 0, 0], [x + w, h, 0], [x, h, 0]], GLASS, rgb(0x6f96a5)); vault(kit, 'z', x, x + w, -D, 0, h, w * .2, SEAM, WHITE, GLASS, rgb(0x6f96a5), 3)
    if (!kit.far) { for (let q = x; q <= x + w + .1; q += w / 8) kit.box(q - .2, 0, 0, q + .2, h, .35, PLAIN, WHITE); for (let z = -8; z > -D + 4; z -= 9) kit.box(x + w / 2 - 2.5, h + w * .2 - .2, z - 2.5, x + w / 2 + 2.5, h + w * .2 + .7, z + 2.5, GLASS, rgb(0xffffff)) }
    kit.put('shopdoor:2.6:2.6', x + w / 2, .02, .1); kit.box(x + w / 2 - 6, 3.2, 0, x + w / 2 + 6, 3.6, 3.4, PLAIN, accent)
    if (k < n - 1) { kit.box(x + w, 0, -D + 4, x + w + gap, h - 1.5, -2, GLASS, PANE); vault(kit, 'z', x + w, x + w + gap, -D + 4, -2, h - 1.5, 3, GLASS, PANE) }
  }
  // flags of many countries in a row, and room for coaches
  for (let x = -W / 2 + 3; x < W / 2; x += 6) if (Math.abs(x % 60) > 5 && lot.free(x - .3, p.street - 3, x + .3, p.street - 2.4, .1)) { kit.put('flag', x, lot.ground(x, p.street - 2.7), p.street - 2.7, 0, lot.pick([0xb8322a, 0x1f5f8b, 0x2f7d5b, 0xf0c33c, 0xf0ece0].map(rgb))); lot.take(x - .3, p.street - 3, x + .3, p.street - 2.4) }
  for (let k = 0; k < 5; k++) { const s = p.spot(13, 3.6, false, .6); if (!s) break; lot.lay(ASPHALT, TAR, s[0], s[1] - 3.6, s[0] + 13, s[1], .05); if (lot.chance() < .7) kit.put('bus', s[0] + 6.5, .06, s[1] - 1.8, 0, lot.pick([0xf0ece0, 0x274b78, 0x8c2f2a].map(rgb))) }
  p.drive(-20); p.park(60, .7); p.avenue(); p.green(.9, 'hedge'); finish(p)
}

const RULES: Record<Mark, (p: Plot) => void> = { museum, garden, concert, tower, aquarium, stadium: arena, opera, fair }
/** the plots besides the main one are its garden, its square or its car park */
const around = (p: Plot, mark: Mark) => { p.ground(mark === 'garden' ? GRASS : PAVING); if (p.id.part % 2 || mark === 'garden') lawn(p); else { p.drive(-10); p.park(60, .7) } p.green(1.8, undefined, 10); p.avenue(); finish(p) }
export const landmark: Pattern = { name: 'Landmark', params: [], build(lot: Lot) { const p = new Plot(lot), mark = lot.site.trade as Mark ?? 'museum'; if (p.id.part) around(p, mark); else RULES[mark](p) } }
