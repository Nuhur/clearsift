import { type DiscoverRow, searchRows } from './discover'
import { requestUrl } from './links'
import { typedTicker } from './palette'
import type { StatusWord } from '../status'

export type SuggestionGroup = 'Stocks' | 'ETFs' | 'Recently viewed' | 'Pages' | 'Not listed'

export interface Suggestion {
  id: string
  group: SuggestionGroup
  label: string
  // a second, quieter line, e.g. the company name
  detail: string
  // a page inside the app, or a full address for anything outside it
  to: string
  external: boolean
  ticker: string | null
  sector: string | null
  word: StatusWord | null
}

const PAGES: { label: string; to: string }[] = [
  { label: 'Discover', to: '/' },
  { label: 'Watchlist', to: '/watchlist' },
  { label: 'Portfolio', to: '/portfolio' },
  { label: 'How screening works', to: '/how-it-works' },
]

function fromRow(row: DiscoverRow, group: SuggestionGroup): Suggestion {
  return {
    id: `${group}-${row.ticker}`,
    group,
    label: row.ticker,
    detail: row.name,
    to: stockPath(row.ticker),
    external: false,
    ticker: row.ticker,
    sector: row.sector,
    word: row.word,
  }
}

/**
 * What to offer for what's typed: matching stocks and funds by name or ticker, grouped,
 * then the typed ticker itself if it isn't listed. With nothing typed, recent ones and pages.
 */
export function suggestions(
  text: string,
  rows: DiscoverRow[],
  recent: string[],
  { anyTicker, pages = true }: { anyTicker: boolean; pages?: boolean },
): Suggestion[] {
  const byTicker = new Map(rows.map((row) => [row.ticker, row]))
  if (text.trim() === '') {
    const out: Suggestion[] = recent.map((ticker) => {
      const row = byTicker.get(ticker)
      return row
        ? fromRow(row, 'Recently viewed')
        : {
            id: `recent-${ticker}`,
            group: 'Recently viewed' as const,
            label: ticker,
            detail: '',
            to: stockPath(ticker),
            external: false,
            ticker,
            sector: null,
            word: null,
          }
    })
    if (pages) {
      for (const page of PAGES) {
        out.push({
          id: `page-${page.to}`,
          group: 'Pages',
          label: page.label,
          detail: '',
          to: page.to,
          external: false,
          ticker: null,
          sector: null,
          word: null,
        })
      }
    }
    return out
  }
  const stocks = searchRows(
    rows.filter((row) => !row.isFund),
    text,
    5,
  ).map((row) => fromRow(row, 'Stocks'))
  const funds = searchRows(
    rows.filter((row) => row.isFund),
    text,
    3,
  ).map((row) => fromRow(row, 'ETFs'))
  const out = [...stocks, ...funds]
  const typed = typedTicker(text)
  // "micro" is a name search when it matches names, MICRO or VOD.L is someone typing a ticker
  const looksLikeTicker = out.length === 0 || /[A-Z0-9.]/.test(text.trim())
  if (typed !== null && !byTicker.has(typed) && looksLikeTicker) {
    out.push(
      anyTicker
        ? {
            id: `open-${typed}`,
            group: 'Not listed',
            label: typed,
            detail: 'Screen it now',
            to: stockPath(typed),
            external: false,
            ticker: typed,
            sector: null,
            word: null,
          }
        : {
            id: `request-${typed}`,
            group: 'Not listed',
            label: `Ask for ${typed} to be added`,
            detail: 'Opens a request on GitHub',
            to: requestUrl(typed),
            external: true,
            ticker: null,
            sector: null,
            word: null,
          },
    )
  }
  return out
}

function stockPath(ticker: string): string {
  return `/stock/${encodeURIComponent(ticker)}`
}
