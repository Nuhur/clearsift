import { IS_STATIC, staticDiscover, staticPortfolio, staticScreen, staticStock } from './demo'

// Types match src/clearsift/api/schemas.py. If you change one, change the other.

export type Status = 'compliant' | 'doubtful' | 'excluded'
export type Colour = 'green' | 'amber' | 'red'
export type Outcome = 'pass' | 'doubt' | 'fail'
// what a ratio is divided by
export type Base = 'market_cap' | 'total_assets' | 'revenue'

export interface RatioOut {
  name: string
  value: number
  limit: number
  passed: boolean
}

export interface RatioCheckOut {
  name: string
  // null when the figure was missing, so there's nothing to draw
  value: number | null
  limit: number
  base: Base
  outcome: Outcome
  // the report year, only when it's older than the latest one
  year: number | null
}

export interface CompanyOut {
  // falls back to the ticker when yfinance has no name
  name: string
  sector: string | null
  industry: string | null
  is_fund: boolean
  // the business (or fund) screen on its own, before any ratios
  business_status: Status
  approved_fund: boolean
  // the config group that excluded the business, e.g. conventional_banking
  excluded_group: string | null
  // yfinance gave nothing at all
  no_data: boolean
  // only used to suggest similar-sized companies, older files leave it out
  market_cap?: number | null
  // the SEC annual report the figures were checked against
  sec_form?: string | null
  sec_period?: string | null
  sec_url?: string | null
}

export interface VerdictOut {
  kind: 'verdict'
  ticker: string
  methodology: string
  status: Status
  passes: boolean
  result: string
  colour: Colour
  company: string[]
  details: CompanyOut
  warnings: string[]
  purification: string | null
  purification_ratio: number | null
  purification_year: number | null
  reasons: string[]
  ratios: RatioOut[]
  checks: RatioCheckOut[]
}

export interface StandardOut {
  methodology: string
  status: Status
  passes: boolean
  result: string
  colour: Colour
  warning: string | null
  reasons: string[]
  ratios: RatioOut[]
  checks: RatioCheckOut[]
}

export interface ComparisonOut {
  kind: 'comparison'
  ticker: string
  // the standard picked in config.yaml, which decides status and passes
  methodology: string
  status: Status
  passes: boolean
  result: string
  colour: Colour
  company: string[]
  details: CompanyOut
  warnings: string[]
  purification: string | null
  // these follow the chosen standard, so a fail there means nothing to purify
  purification_ratio: number | null
  purification_year: number | null
  business_reasons: string[]
  standards: StandardOut[]
  summary: string
}

export interface TickerError {
  kind: 'error'
  ticker: string
  message: string
}

export type ScreenResult = VerdictOut | ComparisonOut | TickerError

export interface ScreenOut {
  results: ScreenResult[]
}

export interface DiscoverOut {
  // running while the list is still being screened, so the page can show progress
  state: 'running' | 'done'
  done: number
  total: number
  results: ScreenResult[]
  // what started or stopped getting through since an earlier day, once there is one
  changes?: ChangesOut | null
}

export interface ChangesOut {
  // YYYY-MM-DD
  since: string
  started: string[]
  stopped: string[]
}

export interface YearOut {
  year: number
  revenue: number | null
  net_income: number | null
  total_debt: number | null
  cash: number | null
}

export interface SetupOut {
  connected: boolean
  env: 'demo' | 'live' | null
  // false on the website, where nothing can be saved
  can_change: boolean
}

export interface PricePointOut {
  // YYYY-MM-DD
  date: string
  close: number
}

export interface IntradayPointOut {
  // seconds since 1970, UTC
  time: number
  price: number
}

export interface StatsOut {
  currency: string | null
  price: number | null
  previous_close: number | null
  market_cap: number | null
  trailing_pe: number | null
  forward_pe: number | null
  peg: number | null
  price_to_book: number | null
  price_to_sales: number | null
  ev_to_ebitda: number | null
  // fractions, e.g. 0.012 for 1.2%
  dividend_yield: number | null
  profit_margin: number | null
  revenue_growth: number | null
  earnings_growth: number | null
  return_on_equity: number | null
  eps: number | null
  forward_eps: number | null
  book_value: number | null
  beta: number | null
  week52_low: number | null
  week52_high: number | null
  target_mean: number | null
  target_low: number | null
  target_high: number | null
  analysts: number | null
  recommendation: string | null
  // older servers and website files leave these out
  website?: string | null
  ir_website?: string | null
  country?: string | null
  // the currency the reports are in, which can differ from the share price's
  financial_currency?: string | null
  // YYYY-MM-DD, only when it's still to come
  earnings_date?: string | null
}

export interface NewsItemOut {
  title: string
  url: string
  publisher: string | null
  // ISO time in UTC
  published: string | null
  summary: string | null
}

export interface StockDetailOut {
  ticker: string
  verdict: ComparisonOut
  prices: PricePointOut[]
  // older servers and website files may leave these out
  intraday?: IntradayPointOut[]
  stats?: StatsOut | null
  news?: NewsItemOut[]
  history?: YearOut[]
  // the latest reports on the SEC's site, only for companies that file there
  filings?: FilingOut[]
}

export interface FilingOut {
  kind: 'annual' | 'quarterly'
  // e.g. 10-K
  form: string
  url: string
  // YYYY-MM-DD
  filed: string
  period: string | null
}

export interface HoldingValuesOut {
  quantity: number | null
  average_price: number | null
  current_price: number | null
  currency: string | null
}

export interface HoldingOut {
  t212_ticker: string
  yahoo_ticker: string | null
  title: string
  // null when the ticker couldn't be converted, so it was never screened
  verdict: VerdictOut | ComparisonOut | null
  message: string | null
  // only filled in when show_values is asked for
  values: HoldingValuesOut | null
}

export interface PurifyLineOut {
  ticker: string
  received: number
  give: number
}

export interface PurificationDueOut {
  // YYYY-MM-DD, a year back
  since: string
  // null when the dividends came in more than one currency
  currency: string | null
  total: number | null
  lines: PurifyLineOut[]
  // dividends from stocks no longer held
  left_out: number
}

export interface PortfolioOut {
  holdings: HoldingOut[]
  summary: string
  review: string[]
  // only with amounts shown
  purification?: PurificationDueOut | null
}

export interface HealthOut {
  status: 'ok'
}

export interface ErrorOut {
  message: string
}

export const START_HINT = 'Start it with: clearsift serve'

/** An API failure, split into what went wrong and what to do about it. */
export class ApiError extends Error {
  readonly status: number | null
  readonly hint: string

  constructor(message: string, hint: string, status: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.hint = hint
  }
}

type Params = Record<string, string | boolean | undefined>

export interface ScreenOptions {
  compare?: boolean
  refresh?: boolean
  // aaoifi, ftse or msci. Left out, the API uses the one in config.yaml
  standard?: string
}

export interface PortfolioOptions {
  compare?: boolean
  refresh?: boolean
  showValues?: boolean
}

/** Check the API is up. */
export function getHealth(signal?: AbortSignal): Promise<HealthOut> {
  return get('/api/health', {}, signal)
}

/** Screen one or more tickers. */
export function getScreen(
  tickers: string[],
  options: ScreenOptions = {},
  signal?: AbortSignal,
): Promise<ScreenOut> {
  if (IS_STATIC) return staticScreen(tickers, options.standard, signal)
  return get(
    '/api/screen',
    {
      tickers: tickers.join(','),
      compare: options.compare,
      refresh: options.refresh,
      standard: options.standard,
    },
    signal,
  )
}

export interface StockOptions {
  refresh?: boolean
  // aaoifi, ftse or msci. Left out, the API uses the one in config.yaml
  standard?: string
}

/** Get one stock's verdict under every standard, plus a year of closing prices. */
export function getStock(
  ticker: string,
  options: StockOptions = {},
  signal?: AbortSignal,
): Promise<StockDetailOut> {
  if (IS_STATIC) return staticStock(ticker, options.standard, signal)
  return get(
    `/api/stocks/${encodeURIComponent(ticker)}`,
    { refresh: options.refresh, standard: options.standard },
    signal,
  )
}

/** Get the popular stocks and funds screened so far, starting a fresh screen if needed. */
export function getDiscover(standard?: string, signal?: AbortSignal): Promise<DiscoverOut> {
  if (IS_STATIC) return staticDiscover(standard, signal)
  return get('/api/discover', { standard }, signal)
}

/** Screen the open Trading 212 positions. */
export function getPortfolio(
  options: PortfolioOptions = {},
  signal?: AbortSignal,
): Promise<PortfolioOut> {
  if (IS_STATIC) return staticPortfolio(options.showValues ?? false, signal)
  return get(
    '/api/portfolio',
    { compare: options.compare, refresh: options.refresh, show_values: options.showValues },
    signal,
  )
}

/** Whether a Trading 212 key is saved, never the key itself. */
export function getSetup(signal?: AbortSignal): Promise<SetupOut> {
  if (IS_STATIC) return Promise.resolve({ connected: false, env: null, can_change: false })
  return get('/api/setup', {}, signal)
}

export interface T212KeyIn {
  key: string
  secret: string
  env: 'demo' | 'live'
}

/** Check a read-only Trading 212 key and save it on this computer. */
export function saveT212Key(body: T212KeyIn): Promise<SetupOut> {
  return send('POST', '/api/setup/t212', body)
}

/** Forget the saved Trading 212 key. */
export function removeT212Key(): Promise<SetupOut> {
  return send('DELETE', '/api/setup/t212')
}

// the only requests that change anything: saving or removing the key on this computer
async function send<T>(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  if (IS_STATIC)
    throw new ApiError('The website never takes a key', 'Run Clearsift on your computer.')
  let response: Response
  try {
    response = await fetch(path, {
      method,
      // the server refuses these without this header, which other sites can't add
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Clearsift-Setup': '1',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      // never stored by the browser or sent anywhere else
      cache: 'no-store',
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError("Can't reach Clearsift", START_HINT)
  }
  let parsed: unknown = null
  try {
    parsed = await response.json()
  } catch {
    // not JSON, dealt with below
  }
  if (!response.ok) {
    const message = messageOf(parsed)
    throw new ApiError(
      message === null ? `Clearsift sent back an error (${response.status})` : sentence(message),
      'Check the key and secret, then try again.',
      response.status,
    )
  }
  return parsed as T
}

async function get<T>(path: string, params: Params, signal?: AbortSignal): Promise<T> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    // leave out anything not set, so the API's own defaults apply
    if (value !== undefined) query.set(key, String(value))
  }
  const url = query.size ? `${path}?${query}` : path

  let response: Response
  try {
    // GET only, the API has nothing that changes anything and neither should this
    response = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, signal })
  } catch (error) {
    // let a cancelled request stay cancelled, it isn't a failure to show
    if (signal?.aborted) throw error
    throw new ApiError("Can't reach Clearsift", START_HINT)
  }

  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // not JSON, dealt with below
  }
  if (!response.ok) throw errorFor(response.status, body)
  if (body === null) {
    throw new ApiError(
      "Clearsift sent back something that isn't JSON",
      'Check the terminal running clearsift serve.',
      response.status,
    )
  }
  return body as T
}

/** Turn an error response into a message and a next step. */
export function errorFor(status: number, body: unknown): ApiError {
  const message = messageOf(body)
  // with clearsift serve down, the Vite proxy answers itself with an empty 5xx
  if (message === null) {
    if (status >= 500) return new ApiError("Can't reach Clearsift", START_HINT, status)
    return new ApiError(
      `Clearsift sent back an error (${status})`,
      'Check the terminal running clearsift serve.',
      status,
    )
  }
  // the API hides crash details on purpose, they're in the server's terminal instead
  if (message === 'something went wrong') {
    return new ApiError(
      'Clearsift hit an unexpected error',
      'Check the terminal running clearsift serve for the details.',
      status,
    )
  }
  return new ApiError(sentence(message), hintFor(status, message), status)
}

function hintFor(status: number, message: string): string {
  if (message.startsWith('Trading 212 error: missing')) {
    return 'Connect your Trading 212 account below with a read-only key.'
  }
  if (message.startsWith('Trading 212 error:')) {
    return 'Check your Trading 212 key in .env, or try again in a minute.'
  }
  if (message.startsWith('config error:')) return 'Fix config.yaml, then reload this page.'
  if (status === 400 || status === 422) return 'Check the ticker and try again.'
  return 'Try again, and if it keeps happening check the terminal running clearsift serve.'
}

function messageOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('message' in body)) return null
  const { message } = body as ErrorOut
  return typeof message === 'string' && message.trim() ? message : null
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
