import type { ComparisonOut, HoldingOut } from '../api'
import type { StatusWord } from '../status'
import { purificationPercent } from './purification'
import { rowResult } from './screener'
import { sectorOf } from './sectors'
import { parseStandard } from './standards'

export interface HoldingView {
  key: string
  ticker: string
  name: string
  kind: 'Stock' | 'Fund' | 'Not matched'
  sector: string
  word: StatusWord
  reason: string
  // null when the Trading 212 ticker couldn't be matched, so there's no page to open
  to: string | null
}

const WORDS = {
  Passes: 'Passes',
  'Passes, check by hand': 'Check by hand',
  Fails: 'Fails',
  "Couldn't be read": "Couldn't be read",
} as const

/** Everything a holding's row shows, worked out from what the API sent. */
export function holdingView(holding: HoldingOut): HoldingView {
  const verdict = holding.verdict
  const ticker = holding.yahoo_ticker ?? holding.t212_ticker
  if (verdict === null || verdict.kind !== 'comparison') {
    return {
      key: holding.t212_ticker,
      ticker,
      name: 'Not screened',
      kind: 'Not matched',
      sector: 'Other',
      word: "Couldn't be read",
      reason: "Couldn't match this Trading 212 ticker to a Yahoo one, so check it by hand",
      to: null,
    }
  }
  const standard = parseStandard(verdict.methodology) ?? 'aaoifi'
  const { word, reason } = rowResult(verdict, standard)
  return {
    key: holding.t212_ticker,
    ticker,
    name: verdict.details.name,
    kind: verdict.details.is_fund ? 'Fund' : 'Stock',
    sector: sectorOf(verdict.details),
    word: WORDS[word],
    reason,
    to: `/stock/${encodeURIComponent(ticker)}`,
  }
}

/** The big sentence at the top of the portfolio page. */
export function portfolioHeadline(words: StatusWord[]): string {
  const total = words.length
  if (total === 0) return 'No open positions yet.'
  const passed = words.filter((w) => w === 'Passes').length
  const look = total - passed
  if (total === 1) {
    if (passed === 1) return 'Your holding passes.'
    return 'Your holding needs a look.'
  }
  if (passed === total) return `All ${total} holdings pass.`
  const lead =
    passed === 0 ? `None of your ${total} holdings pass.` : `${passed} of ${total} holdings pass.`
  if (passed === 0) return lead
  return `${lead} ${look} ${look === 1 ? 'needs' : 'need'} a look.`
}

/** "Give X% of dividends from TICKER" for each stock that has a purification figure. */
export function purificationLines(holdings: HoldingOut[]): string[] {
  const lines: string[] = []
  for (const holding of holdings) {
    const verdict = holding.verdict as ComparisonOut | null
    if (verdict === null || !verdict.passes || verdict.purification_ratio === null) continue
    const ticker = holding.yahoo_ticker ?? holding.t212_ticker
    lines.push(`${purificationPercent(verdict.purification_ratio)} of dividends from ${ticker}`)
  }
  return lines
}

/** What a holding is worth now, or null if Trading 212 left out the quantity or price. */
export function holdingValue(holding: HoldingOut): { amount: number; currency: string } | null {
  const values = holding.values
  if (values === null || values.quantity === null || values.current_price === null) return null
  return { amount: values.quantity * values.current_price, currency: values.currency ?? '' }
}

/** Each holding's share of the total, only when every one is in the same currency. */
export function holdingWeights(holdings: HoldingOut[]): Map<string, number> | null {
  const worth = holdings.map((h) => [h.t212_ticker, holdingValue(h)] as const)
  if (worth.some(([, value]) => value === null)) return null
  const currencies = new Set(worth.map(([, value]) => value!.currency))
  // adding dollars to pounds would give a made-up number, so leave weights out
  if (currencies.size !== 1) return null
  const total = worth.reduce((sum, [, value]) => sum + value!.amount, 0)
  if (total <= 0) return null
  return new Map(worth.map(([key, value]) => [key, value!.amount / total]))
}

/** Show an amount with its currency, e.g. "USD 3,176.25". */
export function moneyText(amount: number, currency: string): string {
  const number = amount.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return currency ? `${currency} ${number}` : number
}

/** Whether an API error means no Trading 212 key has been set up yet. */
export function isMissingKey(message: string): boolean {
  return message.toLowerCase().startsWith('trading 212 error: missing')
}
