// What junctions let through, and which kind suits one (T113). The numbers follow from cars that were watched on the test page, one junction at a time.

/** right: whoever comes from the right goes first. yield: the bigger street does. */
export const RIGHT = 0, YIELD = 1, SIGNALS = 2, ROUND = 3
/** To compare (T113, exploration). signals: how much more those let through that react to the cars that come, 1.2 on the test page; rush: how much longer the rush hours last, as people leave earlier or later */
export const TUNE = { signals: 1, rush: 1, busways: false }
/** One direction of a street that arrives at a junction. */
export interface Leg { /** main streets 2, widened side streets 1, others 0 */ rank: number; major: number; times: number; /** vehicles an hour that arrive and that leave, at the busiest time */ q: number; out: number }
/** Lanes for cars each way after 0 to 3 widenings. The last figure of a main street here and below: after the third, where no bus runs, so that cars use the bus lane too. And whether there is one for turning left; side streets, then main streets */
export const LANES = [[1, 1, 2, 2], [1, 1, 2, 2, 3]], POCKET = [[0, 1, 0, 1], [0, 1, 1, 1, 1]]
/** main streets keep their cycle lanes however often they are widened (Esther, 2027-01-01); the third time buses get a lane of their own */
export const TRACK = [[0, 0, 0, 0], [1, 1, 1, 1]], BUSWAY = [[0, 0, 0, 0], [0, 0, 0, 1]]
/** what a street between junctions can take, as a multiple of one that was never widened */
export const BEAR = [[1, 1.3, 2, 2.5], [1, 1.3, 2.4, 2.4, 3.4]]
/** lanes that count at signals: whoever turns left without a lane of their own blocks the others */
const SIGNAL = [[.5, .8, 1, 1.5], [.5, .8, 1.5, 1.5, 2.15]]
/** vehicles an hour for a street that does not have to wait, and how much those who turn left hold up the others */
const PASS = [[1500, 1600, 2800, 3000], [1600, 1700, 3000, 3000, 4500]], HOLD = [[8, 2, 4, 1], [8, 2, 1, 1, 1]]
/** vehicles an hour that a junction takes where everybody gives way to the right */
const SHARED = 1050
/** seconds to get across an empty junction, and to go around where one may only turn right */
const CALM = [4, 2, 13, 6], AROUND = 30

/** From a side street into a bigger one with several lanes each way, cars may only turn right. Legs run clockwise, so what lies to the right comes before. */
export const rightOnly = (legs: readonly { rank: number; major: number; times: number }[], rule: number, i: number): number[] | undefined => {
  const top = Math.max(...legs.map(l => l.rank)), big = legs.filter(l => l.rank === top), n = legs.length
  if (rule !== YIELD || n < 3 || legs[i].rank === top || big.length < 2 || !big.some(l => LANES[l.major][l.times] > 1)) return
  const out: number[] = []
  for (let k = 1; k < n; k++) { const q = (i - k + n) % n; out.push(q); if (legs[q].rank === top) break }
  return out
}

/** Esther's rules (2027-01-01), where every junction starts. Small side streets wait, whatever they meet. */
export const usual = (legs: readonly { rank: number; major: number; times: number }[], bridge = false): number => {
  const big = legs.filter(l => l.rank)
  if (!big.length) return RIGHT
  if (big.length < 3) return YIELD
  return bridge || big.some(l => l.major && l.times > 1) ? SIGNALS : ROUND
}

/** vehicles an hour that each leg can send through */
export const capacity = (legs: readonly Leg[], rule: number): number[] => {
  const n = legs.length, all = legs.reduce((a, l) => a + l.q, 0)
  if (n < 3) return legs.map(l => PASS[l.major][l.times])
  if (rule === RIGHT) return legs.map(l => Math.max(80, l.q + (SHARED - all) / n))
  const to = (i: number, k: number) => { const s = legs.reduce((a, l, j) => a + (j === i ? 0 : l.out + 1), 0); return i === k ? 0 : legs[i].q * (legs[k].out + 1) / s }
  if (rule === ROUND) return legs.map((l, i) => {
    // whoever drives past here: they came from the left and have not left yet. Around against the clock.
    let past = 0
    for (let a = 1; a < n; a++) for (let b = 1; b < a; b++) past += to((i + a) % n, (i + b) % n)
    // two lanes carry up to twice as much in textbooks; the cars on the test page cannot use both yet, so that is not measured
    return 1150 * Math.exp(-.0013 * past) * (LANES[l.major][l.times] > 1 ? 1.4 : 1)
  })
  if (rule === SIGNALS) {
    // streets opposite each other share a phase
    const need = legs.map(l => (l.q + 20) / SIGNAL[l.major][l.times]), half = n >> 1, phase = (i: number) => n < 4 ? i === 2 ? 1 : 0 : i % half, most: number[] = []
    legs.forEach((_, i) => { const p = phase(i); most[p] = Math.max(most[p] ?? 0, need[i]) })
    const sum = most.reduce((a, x) => a + (x ?? 0), 0)
    return legs.map((l, i) => TUNE.signals * 1600 * .82 * SIGNAL[l.major][l.times] * most[phase(i)] / sum)
  }
  const top = Math.max(...legs.map(l => l.rank)), big = legs.filter(l => l.rank === top), main = big.reduce((a, l) => a + l.q, 0)
  // half of those who leave into a smaller street turn left
  const aside = (i: number) => legs.reduce((a, l) => a + (l.rank === top ? 0 : l.out / 2), 0) / legs.reduce((a, l, k) => a + (k === i ? 0 : l.out + 1), 0)
  return legs.map((l, i) => l.rank === top ? PASS[l.major][l.times] / (1 + HOLD[l.major][l.times] * aside(i) * main / big.length / 1000)
    : rightOnly(legs, rule, i) ? 900 * Math.exp(-main / big.length / LANES[big[0].major][big[0].times] / 650)
    : 600 * Math.exp(-main / 900) * (POCKET[l.major][l.times] ? 1.2 : 1))
}
/** seconds lost by `q` vehicles an hour where `c` fit, the queue included */
const wait = (q: number, c: number) => { const x = q / c - 1; return 900 * (x + Math.sqrt(x * x + 8 * (x + 1) / c)) }
/** seconds on an empty junction */
export const calm = (legs: readonly Leg[], rule: number, i: number) => legs.length < 3 ? 1 : rule === YIELD && legs[i].rank < Math.max(...legs.map(l => l.rank)) ? 5 : CALM[rule]
/** seconds that all vehicles of an hour lose together */
export const lost = (legs: readonly Leg[], rule: number): number => {
  const c = capacity(legs, rule)
  return legs.reduce((a, l, i) => {
    const only = rightOnly(legs, rule, i)
    let away = 0
    if (only) { const all = legs.reduce((s, o, k) => s + (k === i ? 0 : o.out + 1), 0); away = 1 - only.reduce((s, k) => s + legs[k].out + 1, 0) / all }
    return a + l.q * (calm(legs, rule, i) + wait(l.q, c[i]) + away * AROUND)
  }, 0)
}
/** The kind that costs drivers least. Another one than `now` has to be clearly better, or the city would keep rebuilding. */
export const best = (legs: readonly Leg[], now: number, bridge = false): number => {
  let found = now, least = lost(legs, now) * .8 - 600
  const many = new Set(legs.map(l => l.rank)).size > 1
  for (const r of [RIGHT, YIELD, SIGNALS, ROUND]) {
    if (r === now || r === YIELD && !many || r === RIGHT && legs.some(l => l.rank) || r === ROUND && bridge) continue
    const x = lost(legs, r); if (x < least) { least = x; found = r }
  }
  return found
}
