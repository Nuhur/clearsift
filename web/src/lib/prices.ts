import type { PricePointOut } from '../api'

const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** Sum up the price line in words, for people who can't see the chart. */
export function priceSummary(prices: PricePointOut[]): string {
  if (prices.length === 0) return 'No price history'
  const first = prices[0]
  const last = prices[prices.length - 1]
  // prices come in the stock's own currency, which the API doesn't name, so leave it off
  const from = `${first.close.toFixed(2)} on ${day(first.date)}`
  const to = `${last.close.toFixed(2)} on ${day(last.date)}`
  return `Closing price went from ${from} to ${to}`
}

function day(date: string): string {
  // read as UTC so the date never slips a day in a timezone west of London
  return DAY.format(new Date(`${date}T00:00:00Z`))
}

export const RANGES = ['1M', '3M', '6M', '1Y'] as const
export type PriceRange = (typeof RANGES)[number]

const MONTHS: Record<PriceRange, number> = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 }
const RANGE_WORDS: Record<PriceRange, string> = {
  '1M': '1 month',
  '3M': '3 months',
  '6M': '6 months',
  '1Y': '1 year',
}

/** Keep just the closes inside the range, counting back from the latest one. */
export function pricesInRange(prices: PricePointOut[], range: PriceRange): PricePointOut[] {
  if (prices.length === 0) return []
  const last = new Date(`${prices[prices.length - 1].date}T00:00:00Z`)
  const start = new Date(last)
  start.setUTCMonth(start.getUTCMonth() - MONTHS[range])
  const from = start.toISOString().slice(0, 10)
  return prices.filter((p) => p.date >= from)
}

export interface PriceChange {
  last: number
  // as a fraction, e.g. 0.124 for 12.4%
  change: number
}

/** The latest close and how far it moved since the first close shown. */
export function priceChange(prices: PricePointOut[]): PriceChange | null {
  if (prices.length < 2 || prices[0].close === 0) return null
  const first = prices[0].close
  const last = prices[prices.length - 1].close
  return { last, change: (last - first) / first }
}

/** Put a price move into words, e.g. "Up 12.4% over 1 year". */
export function changeText(change: number, range: PriceRange): string {
  const percent = Math.abs(change * 100).toFixed(1)
  const over = `over ${RANGE_WORDS[range]}`
  // under a twentieth of a percent rounds to 0.0, which reads better as flat
  if (percent === '0.0') return `Flat ${over}`
  return `${change > 0 ? 'Up' : 'Down'} ${percent}% ${over}`
}

/** Show a price the way a trading app would, e.g. 1,234.50. */
export function priceText(price: number): string {
  return price.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
