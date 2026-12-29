import {
  ApiError,
  type ComparisonOut,
  type FilingOut,
  type DiscoverOut,
  type PortfolioOut,
  type IntradayPointOut,
  type NewsItemOut,
  type PricePointOut,
  type StatsOut,
  type ScreenOut,
  type StockDetailOut,
  type YearOut,
} from './api'

// built with VITE_STATIC=1 for the website, where there's no server, just JSON files
export const IS_STATIC = import.meta.env.VITE_STATIC === '1'

const DATA = `${import.meta.env.BASE_URL}demo-data/`
const NOT_LISTED_HINT =
  'The live demo covers about 800 of the best-known stocks plus over 100 ETFs and funds. Run Clearsift on your own computer to check any ticker.'

export interface DemoMeta {
  built_at: string
  source: 'demo' | 'yahoo'
}

async function file<T>(name: string, signal?: AbortSignal): Promise<T | null> {
  let response: Response
  try {
    response = await fetch(DATA + name, { signal })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError("Can't reach the demo data", 'Check your connection and try again.')
  }
  if (response.status === 404) return null
  if (!response.ok) {
    throw new ApiError(`The demo data didn't load (${response.status})`, 'Try again in a minute.')
  }
  return (await response.json()) as T
}

function standardOf(standard?: string): string {
  return standard?.toLowerCase() ?? 'aaoifi'
}

/** The Discover list, as screened when the site was last built. */
export async function staticDiscover(standard?: string, signal?: AbortSignal) {
  const body = await file<DiscoverOut>(`discover-${standardOf(standard)}.json`, signal)
  if (body === null) throw new ApiError("The Discover list isn't there", 'Try again later.')
  return body
}

interface StaticStock {
  ticker: string
  verdicts: Record<string, ComparisonOut>
  prices: PricePointOut[]
  intraday?: IntradayPointOut[]
  stats?: StatsOut | null
  news?: NewsItemOut[]
  history?: YearOut[]
  filings?: FilingOut[]
}

/** One stock, if it's on the Discover list. */
export async function staticStock(
  ticker: string,
  standard?: string,
  signal?: AbortSignal,
): Promise<StockDetailOut> {
  const body = await file<StaticStock>(`stocks/${encodeURIComponent(ticker)}.json`, signal)
  const verdict = body?.verdicts[standardOf(standard)]
  if (body === null || verdict === undefined) {
    throw new ApiError(`${ticker} isn't in the live demo`, NOT_LISTED_HINT, 404)
  }
  return {
    ticker: body.ticker,
    verdict,
    prices: body.prices,
    intraday: body.intraday ?? [],
    stats: body.stats ?? null,
    news: body.news ?? [],
    history: body.history ?? [],
    filings: body.filings ?? [],
  }
}

/** Several stocks at once, built from the same files the stock page uses. */
export async function staticScreen(
  tickers: string[],
  standard?: string,
  signal?: AbortSignal,
): Promise<ScreenOut> {
  const results = await Promise.all(
    tickers.map(async (ticker) => {
      try {
        return (await staticStock(ticker, standard, signal)).verdict
      } catch (error) {
        if (signal?.aborted) throw error
        return {
          kind: 'error' as const,
          ticker,
          message: "not in the live demo's list, run Clearsift yourself to check it",
        }
      }
    }),
  )
  return { results }
}

/** The made-up account the website shows instead of a real one. */
export async function staticPortfolio(showValues: boolean, signal?: AbortSignal) {
  const body = await file<PortfolioOut>(
    showValues ? 'portfolio-values.json' : 'portfolio.json',
    signal,
  )
  if (body === null) throw new ApiError("The sample portfolio isn't there", 'Try again later.')
  return body
}

/** When the site's figures were built and where they came from. */
export function staticMeta(signal?: AbortSignal): Promise<DemoMeta | null> {
  return file<DemoMeta>('meta.json', signal)
}
