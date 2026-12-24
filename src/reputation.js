// How the shop's name in town turns into customers and prices.

export const START_REPUTATION = 35

const TITLES = [
  [8, 'Wanted by the police'],
  [20, 'A danger to the public'],
  [34, 'Deeply suspicious'],
  [50, 'Probably fine'],
  [68, 'Rather good'],
  [86, 'Talk of the town'],
  [101, 'Living legend'],
]

export const titleFor = (rep) => TITLES.find(([limit]) => rep < limit)[1]

export const clampRep = (rep) => Math.max(0, Math.min(100, rep))

/** A perfect cut earns 10 points, and a catastrophe costs 12. */
export const repChange = (score) =>
  Math.round(score >= 0.5 ? ((score - 0.5) / 0.5) * 9 + 1 : ((score - 0.5) / 0.5) * 12)

/** What it costs the shop when a customer does not survive. */
export const DEATH = -20

export const priceFor = (rep) => Math.round(6 + (rep / 100) ** 1.5 * 144)

/** What a customer hands over. Nobody pays for a disaster. */
export function payment(score, rep) {
  if (score < 0.3) return 0
  const price = priceFor(rep)
  if (score < 0.5) return Math.round(price / 2)
  return Math.round(price * (score > 0.85 ? 1.3 : 1))
}

/**
 * Seconds until the next customer. It never becomes infinite, because there is
 * always somebody who has not heard about this place yet.
 */
export const arrivalGap = (rep) => 15 - (rep / 100) * 11

export const starsFor = (score) => Math.round(score * 5)

export const sum = (list, of) => list.reduce((n, x) => n + of(x), 0)

/** How somebody takes the news: 'thrilled', 'pleased', 'cross' or 'horrified'. */
export function reactionTo(score, cut) {
  if (score >= 0.75) return 'thrilled'
  if (score >= 0.5) return 'pleased'
  if (score >= 0.3 || cut === 'The Absolutely Nothing') return 'cross'
  return 'horrified'
}
