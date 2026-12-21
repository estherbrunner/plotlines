const mix = (h: number) => {
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35)
  return (h ^ h >>> 16) >>> 0
}
export const hash = (a: number, b: number, c: number, d: number) =>
  mix(Math.imul(mix(Math.imul(mix(Math.imul(mix(a + 0x9e3779b9), 31) + b), 31) + c), 31) + d)
export const unit = (a: number, b: number, c: number, d: number) => hash(a, b, c, d) / 4294967296

/** Seeded by (city, actor, month, purpose), so a policy change elsewhere never shifts someone's luck. */
export class Rng {
  s: number
  constructor(a: number, b: number, c: number, d: number) { this.s = hash(a, b, c, d) }
  next() {
    this.s = this.s + 0x6D2B79F5 | 0
    let t = Math.imul(this.s ^ this.s >>> 15, 1 | this.s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  int(n: number) { return this.next() * n | 0 }
  normal() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.283185307 * this.next()) }
}
