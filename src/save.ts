/** A running city as data the browser can store, and back again. No browser here, so it can be checked in Node. */

/** Raise this when a change gives saved values another meaning, so that older cities are not loaded as nonsense. New or missing fields and tables of other sizes are noticed without it. */
export const FORMAT = 2

/** the city was saved by a version of the game that is too different from this one */
export class Unreadable extends Error {}

/** plain values stay as they are; everything else is one of these */
type Frozen = { t: string; n: number; /** what the rest of the table is filled with */ f: number; v: Table } | { a: unknown[] } | { m: unknown[] } | { s: unknown[] } | { o: Record<string, unknown>; /** belongs to an object with methods, which only the game itself can make */ own: boolean }
type Table = Float32Array | Float64Array | Int8Array | Int16Array | Int32Array | Uint8Array | Uint16Array | Uint32Array
const TABLES = Object.fromEntries([Float32Array, Float64Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint16Array, Uint32Array].map(T => [T.name, T])) as unknown as Record<string, new (n: number) => Table>
const plain = (x: object) => { const p = Object.getPrototypeOf(x); return p === Object.prototype || p === null }

/** How much of a table differs from its last value, which fills most of it. Compares four bytes at a time, as the tables have room for a million people and more. */
const filled = (a: Table) => {
  const B = a.BYTES_PER_ELEMENT, f = a[a.length - 1]
  let n = a.length
  if (n * B > 64 && a.byteLength % 4 === 0 && a.byteOffset % 4 === 0 && a.subarray(n - Math.ceil(4 / B)).every(v => Object.is(v, f))) {
    const w = new Int32Array(a.buffer, a.byteOffset, a.byteLength >> 2), s = Math.max(1, B >> 2), x = w[w.length - 1], y = w[w.length - s]
    let k = w.length
    while (k > 0 && w[k - 1] === x && w[k - s] === y) k -= s
    n = k * 4 / B
  }
  while (n && Object.is(a[n - 1], f)) n--
  return n
}

/** Copies all that can be reached from `root`, except what is in `without`. What is there once stays there once. */
export const freeze = (root: object, without: object[] = []) => {
  const known = new Map<object, Frozen>(), skip = new Set(without)
  const go = (x: unknown): unknown => {
    if (typeof x !== 'object' || x === null) return x
    const old = known.get(x)
    if (old) return old
    if (ArrayBuffer.isView(x)) {
      const a = x as Table, f = a.length ? a[a.length - 1] : 0, t = a.constructor.name
      if (!TABLES[t]) throw new Error(`cannot save ${t}`)
      const n = filled(a)
      const o: Frozen = { t, n: a.length, f, v: a.slice(0, n) }; known.set(x, o); return o
    }
    if (Array.isArray(x)) { const o = { a: new Array(x.length) }; known.set(x, o); for (let i = 0; i < x.length; i++) o.a[i] = go(x[i]); return o }
    if (x instanceof Map) { const o = { m: [] as unknown[] }; known.set(x, o); for (const [k, v] of x) o.m.push(go(k), go(v)); return o }
    if (x instanceof Set) { const o = { s: [] as unknown[] }; known.set(x, o); for (const v of x) o.s.push(go(v)); return o }
    const o = { o: {} as Record<string, unknown>, own: !plain(x) }; known.set(x, o)
    for (const [k, v] of Object.entries(x)) if (typeof v === 'function') o.own = true; else if (!(typeof v === 'object' && v && skip.has(v))) o.o[k] = go(v)
    return o
  }
  return go(root)
}

/** Fields added since, which older cities do without: they keep what a new city has, and tables start empty. Only for what may start at any time, and not for tables of people, households, units or firms: those of a saved city may be longer than a new city's. */
const SINCE = new Set(['pots', 'gives', 'worn', 'added', 'crews', 'bShops', 'bShopCls', 'bInn', 'split', 'callers', 'marginOf', 'marginsAt', 'clerked', 'seated', 'planned', 'freed', 'bodies', 'splits', 'closed', 'given', 'spared', 'trimmed', 'straightened', 'rule', 'right', 'also', 'away', 'gone', 'usual', 'by', 'pBike', 'bikes', 'memWho', 'rail', 'railFoot', 'served', 'coach', 'hDine', 'hOften', 'hFare', 'sights', 'sent', 'calm', 'pupils', 'changes', 'school', 'moved', 'early'])

/** Puts a frozen state into `root`, which was just made the usual way from the same land and options. It keeps its own objects, because its methods hold on to them. */
export const thaw = (root: object, frozen: unknown, without: object[] = []) => {
  const known = new Map<object, object>(), used = new Set<object>(without)
  const mine = (x: unknown, fits: (x: object) => boolean) => typeof x === 'object' && x !== null && !used.has(x) && fits(x) ? x : undefined
  const go = (x: unknown, here: unknown): unknown => {
    if (typeof x !== 'object' || x === null) return x
    const old = known.get(x)
    if (old) return old
    const take = <T extends object>(o: T) => { known.set(x, o); used.add(o); return o }, z = x as Frozen
    if ('t' in z) {
      const T = TABLES[z.t]
      if (ArrayBuffer.isView(here) && here.constructor.name !== z.t) throw new Unreadable(`another kind of table: ${z.t}`)
      const a = take((mine(here, h => ArrayBuffer.isView(h) && (h as Table).length === z.n) ?? new T(z.n)) as Table)
      a.set(z.v); a.fill(z.f, z.v.length); return a
    }
    if ('a' in z) { const a = take((mine(here, Array.isArray) ?? []) as unknown[]), was = a.slice(); a.length = z.a.length; for (let i = 0; i < a.length; i++) a[i] = go(z.a[i], was[i]); return a }
    if ('m' in z) { const m = take((mine(here, h => h instanceof Map) ?? new Map()) as Map<unknown, unknown>); m.clear(); for (let i = 0; i < z.m.length; i += 2) m.set(go(z.m[i], undefined), go(z.m[i + 1], undefined)); return m }
    if ('s' in z) { const s = take((mine(here, h => h instanceof Set) ?? new Set()) as Set<unknown>); s.clear(); for (const v of z.s) s.add(go(v, undefined)); return s }
    const own = mine(here, h => !ArrayBuffer.isView(h) && !Array.isArray(h) && !(h instanceof Map) && !(h instanceof Set) && (z.own || plain(h))) as Record<string, unknown> | undefined
    if (z.own && !own) throw new Unreadable('an object with methods is missing')
    const o = take(own ?? {})
    if (z.own) for (const [k, v] of Object.entries(o)) if (!(k in z.o) && SINCE.has(k) && ArrayBuffer.isView(v)) (v as Table).fill(0); else if (!(k in z.o) && SINCE.has(k) && v instanceof Map) v.clear()
    for (const [k, v] of Object.entries(o)) if (!(k in z.o) && typeof v !== 'function' && !without.includes(v as object) && !(z.own && SINCE.has(k))) { if (z.own) throw new Unreadable(`${k} is new`); delete o[k] }
    for (const [k, v] of Object.entries(z.o)) o[k] = go(v, o[k])
    return o
  }
  go(frozen, root)
}

/** many rows with the same numbers in each, as one table */
export interface Columns { keys: string[]; n: number; v: Float64Array }
export const columns = (rows: object[]): Columns => {
  const keys = Object.keys(rows.at(-1) ?? {}), v = new Float64Array(keys.length * rows.length)
  rows.forEach((r, i) => keys.forEach((k, j) => { v[i * keys.length + j] = (r as Record<string, number>)[k] }))
  return { keys, n: rows.length, v }
}
export const rows = ({ keys, n, v }: Columns) => Array.from({ length: n }, (_, i) => Object.fromEntries(keys.map((k, j) => [k, v[i * keys.length + j]])))
