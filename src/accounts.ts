/** The city's nine departments. There should never be more. */
export const DEPARTMENTS = ['Finance', 'Planning', 'Transport', 'Security', 'Utilities', 'Health and environment', 'Education', 'Social security', 'Culture and leisure']
export const FINANCE = 0, PLANNING = 1, TRANSPORT = 2, SECURITY = 3, UTILITIES = 4, HEALTH = 5, EDUCATION = 6, SOCIAL = 7, CULTURE = 8
/** what money comes in for and goes out for */
export const ITEMS = ['Income', 'Staff', 'Energy and material', 'Repairs', 'Support', 'Renewals', 'New buildings, streets and land', 'Loans taken', 'Interest and repayment']
export const INCOME = 0, STAFF = 1, RUNNING = 2, REPAIRS = 3, SUPPORT = 4, RENEWALS = 5, BUILDING = 6, BORROWED = 7, REPAID = 8
/** in the order of the kinds of facility, then landmarks, streets, crossings and buses */
const OF_KIND = [SECURITY, SECURITY, EDUCATION, HEALTH, UTILITIES, UTILITIES, UTILITIES, UTILITIES, EDUCATION, CULTURE, EDUCATION, EDUCATION, CULTURE, TRANSPORT, TRANSPORT, TRANSPORT]
/** the department in charge of a kind of facility or proposal */
export const inCharge = (kind: number) => OF_KIND[kind]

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
