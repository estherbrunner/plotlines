/** The city's nine departments. There should never be more. */
export const DEPARTMENTS = ['Finance', 'Planning', 'Transport', 'Security', 'Utilities', 'Health and environment', 'Education', 'Social security', 'Culture and leisure']
export const FINANCE = 0, PLANNING = 1, TRANSPORT = 2, SECURITY = 3, UTILITIES = 4, HEALTH = 5, EDUCATION = 6, SOCIAL = 7, CULTURE = 8
/** what money comes in for and goes out for */
export const ITEMS = ['Income', 'Staff', 'Energy and material', 'Repairs', 'Support', 'Renewals', 'New buildings, streets and land', 'Loans taken', 'Interest and repayment']
export const INCOME = 0, STAFF = 1, RUNNING = 2, REPAIRS = 3, SUPPORT = 4, RENEWALS = 5, BUILDING = 6, BORROWED = 7, REPAID = 8
/** in the order of the kinds of facility, then landmarks, streets, crossings, buses, prisons, courts and town halls */
const OF_KIND = [SECURITY, SECURITY, EDUCATION, HEALTH, UTILITIES, UTILITIES, UTILITIES, UTILITIES, EDUCATION, CULTURE, EDUCATION, EDUCATION, CULTURE, TRANSPORT, TRANSPORT, TRANSPORT, SECURITY, SECURITY, FINANCE]
/** the department in charge of a kind of facility or proposal */
export const inCharge = (kind: number) => OF_KIND[kind]

/** How readily each department gives way when money for staff runs short, and the least it keeps. Nobody goes without water because a park needs its gardeners. */
const GIVES = [1.6, 1, 1.2, .8, .5, .6, 1, 1, 2.5]
export const LEAST = [.4, .4, .4, .4, .4, .4, .4, .4, .2]
/** what part of the staff each department asks for it gets, so that all together cost no more than `plan` */
export const divide = (asked: Float64Array, plan: number) => {
  const total = asked.reduce((a, x) => a + x, 0), at = (cut: number) => asked.map((_, d) => Math.max(LEAST[d], 1 - cut * GIVES[d]))
  if (total <= plan) return at(0)
  let low = 0, high = 2
  for (let k = 0; k < 40; k++) { const cut = (low + high) / 2; if (at(cut).reduce((a, s, d) => a + s * asked[d], 0) > plan) low = cut; else high = cut }
  return at(high)
}

/** The same where the budget fixes some departments' part of the staff (-1: not fixed). They get it before the others, unless those would be left with less than the least. */
export const allot = (asked: Float64Array, plan: number, fixed: ArrayLike<number>) => {
  const sum = (part: (d: number) => number) => asked.reduce((s, x, d) => s + x * part(d), 0), set = sum(d => fixed[d] < 0 ? 0 : fixed[d])
  if (set + sum(d => fixed[d] < 0 ? LEAST[d] : 0) <= plan) return divide(asked.map((x, d) => fixed[d] < 0 ? x : 0), plan - set).map((x, d) => fixed[d] < 0 ? x : fixed[d])
  const part = (d: number) => fixed[d] < 0 ? 1 : fixed[d]
  return divide(asked.map((x, d) => x * part(d)), plan).map((x, d) => x * part(d))
}

const SIZE = DEPARTMENTS.length * ITEMS.length

/** Who in the city takes in and spends what. It only keeps the books: nothing here moves money. */
export class Accounts {
  /** this month, per department and item: what comes in counts up, what goes out down */
  now = new Float64Array(SIZE)
  /** the last twelve months */
  year: Float64Array[] = []
  /** money that moved in or out last month without anybody booking it: has to be 0 */
  lost = 0
  private last: number | undefined
  add(department: number, item: number, x: number) { this.now[department * ITEMS.length + item] += x }
  /** ends the month; `money` is all the city has, in its purse and set aside */
  close(money: number) {
    this.lost = this.last === undefined ? 0 : money - this.last - this.now.reduce((a, x) => a + x, 0)
    this.last = money
    this.year.push(this.now); if (this.year.length > 12) this.year.shift()
    this.now = new Float64Array(SIZE)
  }
  /** a month's average over the last year */
  mean() { const m = new Float64Array(SIZE); for (const y of this.year) for (let i = 0; i < SIZE; i++) m[i] += y[i] / this.year.length; return m }
}
