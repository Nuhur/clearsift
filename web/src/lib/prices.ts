import type { IntradayPointOut, PricePointOut } from '../api'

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

export const RANGES = ['1D', '1M', '3M', '6M', '1Y', '5Y', 'Max'] as const
export type PriceRange = (typeof RANGES)[number]

// how far back each daily range reaches. 1D uses the day's own prices, Max everything
const MONTHS: Partial<Record<PriceRange, number>> = {
  '1M': 1,
  '3M': 3,
  '6M': 6,
  '1Y': 12,
  '5Y': 60,
}
const RANGE_WORDS: Record<PriceRange, string> = {
  '1D': 'today',
  '1M': 'over 1 month',
  '3M': 'over 3 months',
  '6M': 'over 6 months',
  '1Y': 'over 1 year',
  '5Y': 'over 5 years',
  Max: 'over all the years shown',
}

/** One point on the chart: a day like "2026-06-01", or seconds since 1970 for the day view. */
export interface ChartPoint {
  time: string | number
  value: number
}

/** Keep just the closes inside the range, counting back from the latest one. */
export function pricesInRange(prices: PricePointOut[], range: PriceRange): PricePointOut[] {
  if (prices.length === 0) return []
  const months = MONTHS[range]
  if (months === undefined) return prices
  const last = new Date(`${prices[prices.length - 1].date}T00:00:00Z`)
  const start = new Date(last)
  start.setUTCMonth(start.getUTCMonth() - months)
  const from = start.toISOString().slice(0, 10)
  return prices.filter((p) => p.date >= from)
}

/** The points to draw for a range: the day's 5-minute prices for 1D, daily closes otherwise. */
export function chartPoints(
  range: PriceRange,
  prices: PricePointOut[],
  intraday: IntradayPointOut[],
): ChartPoint[] {
  if (range === '1D') return intraday.map((p) => ({ time: p.time, value: p.price }))
  return pricesInRange(prices, range).map((p) => ({ time: p.date, value: p.close }))
}

/** Whether a range has anything worth drawing, so empty buttons can be left out. */
export function rangeAvailable(
  range: PriceRange,
  prices: PricePointOut[],
  intraday: IntradayPointOut[],
): boolean {
  if (range === '1D') return intraday.length > 1
  // the longer views are only worth a button when they show more than the one before
  if (range === 'Max') return prices.length > pricesInRange(prices, '5Y').length
  if (range === '5Y') return pricesInRange(prices, '5Y').length > pricesInRange(prices, '1Y').length
  return prices.length > 1
}

export interface PriceChange {
  last: number
  // as a fraction, e.g. 0.124 for 12.4%
  change: number
}

/** The latest close and how far it moved since the first close shown. */
export function priceChange(prices: PricePointOut[]): PriceChange | null {
  return pointChange(prices.map((p) => ({ time: p.date, value: p.close })))
}

/** The latest value and how far it moved, from a starting value or the first point shown. */
export function pointChange(points: ChartPoint[], from?: number | null): PriceChange | null {
  if (points.length === 0) return null
  const first = from ?? (points.length > 1 ? points[0].value : null)
  if (first === null || first === 0) return null
  const last = points[points.length - 1].value
  return { last, change: (last - first) / first }
}

/** Put a price move into words, e.g. "Up 12.4% over 1 year" or "Down 0.8% today". */
export function changeText(change: number, range: PriceRange): string {
  const percent = Math.abs(change * 100).toFixed(1)
  // under a twentieth of a percent rounds to 0.0, which reads better as flat
  if (percent === '0.0') return `Flat ${RANGE_WORDS[range]}`
  return `${change > 0 ? 'Up' : 'Down'} ${percent}% ${RANGE_WORDS[range]}`
}

/** Show a price the way a trading app would, e.g. 1,234.50. */
export function priceText(price: number): string {
  return price.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
