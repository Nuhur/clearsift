import type { StatsOut } from '../api'

export interface FairValue {
  name: string
  value: number
  // what the estimate is and what it leaves out, in plain words
  note: string
  low?: number
  high?: number
}

export interface StatRow {
  label: string
  value: string
  hint: string
}

export interface StatGroup {
  title: string
  rows: StatRow[]
}

/** Benjamin Graham's cautious fair price: the square root of 22.5 times earnings times book value. */
export function grahamNumber(eps: number | null, bookValue: number | null): number | null {
  if (eps === null || bookValue === null || eps <= 0 || bookValue <= 0) return null
  return Math.sqrt(22.5 * eps * bookValue)
}

/** The fair value estimates there are figures for. */
export function fairValues(stats: StatsOut): FairValue[] {
  const values: FairValue[] = []
  if (stats.target_mean !== null) {
    const who =
      stats.analysts === null
        ? 'Analysts'
        : `${stats.analysts} ${stats.analysts === 1 ? 'analyst' : 'analysts'}`
    values.push({
      name: "Analysts' average target",
      value: stats.target_mean,
      note: `${who} following the stock, where they expect the price in about a year.`,
      low: stats.target_low ?? undefined,
      high: stats.target_high ?? undefined,
    })
  }
  const graham = grahamNumber(stats.eps, stats.book_value)
  if (graham !== null) {
    values.push({
      name: 'Graham number',
      value: graham,
      note: 'A cautious value from profit and assets alone. It ignores growth, so fast growers usually look expensive.',
    })
  }
  return values
}

/** How far an estimate is from today's price, as a fraction: positive means above. */
export function gap(price: number, value: number): number {
  return (value - price) / price
}

/** Say where an estimate sits against today's price, e.g. "18% above today's price". */
export function gapText(fraction: number): string {
  // within a couple of percent is noise, not a real difference
  if (Math.abs(fraction) < 0.02) return "About today's price"
  const percent = Math.round(Math.abs(fraction) * 100)
  return `${percent}% ${fraction > 0 ? 'above' : 'below'} today's price`
}

/** One line on what the estimates say together, without telling anyone what to do. */
export function valuationSummary(price: number | null, values: FairValue[]): string | null {
  if (price === null || values.length === 0) return null
  const gaps = values.map((v) => gap(price, v.value))
  const above = gaps.filter((g) => g >= 0.02).length
  const below = gaps.filter((g) => g <= -0.02).length
  if (values.length === 1) {
    const where = gapText(gaps[0])
    return `The one estimate here is ${where.charAt(0).toLowerCase()}${where.slice(1)}.`
  }
  if (above === values.length) return 'Every estimate here sits above today’s price.'
  if (below === values.length) return 'Every estimate here sits below today’s price.'
  return 'The estimates disagree, so look at what each one is based on.'
}

const RECOMMENDATIONS: Record<string, string> = {
  strong_buy: 'Strong buy',
  buy: 'Buy',
  hold: 'Hold',
  underperform: 'Underperform',
  sell: 'Sell',
  strong_sell: 'Strong sell',
}

/** The analysts' average view in words, e.g. "Buy", or null if there isn't one. */
export function recommendationWords(key: string | null): string | null {
  if (key === null) return null
  return RECOMMENDATIONS[key] ?? key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())
}

/** Where the price sits between its 52-week low and high, from 0 to 1. */
export function rangePosition(price: number, low: number, high: number): number | null {
  if (high <= low) return null
  return Math.min(1, Math.max(0, (price - low) / (high - low)))
}

export function ratioText(value: number | null): string {
  return value === null ? 'None' : `${value.toFixed(1)}×`
}

export function percentText(fraction: number | null, signed = false): string {
  if (fraction === null) return 'None'
  const text = `${(fraction * 100).toFixed(1)}%`
  return signed && fraction > 0 ? `+${text}` : text
}

/** Big amounts the short way, e.g. "3.4T USD". */
export function bigMoneyText(value: number | null, currency: string | null): string {
  if (value === null) return 'None'
  // US English gives the familiar T for trillion and B for billion
  const number = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
  return currency ? `${number} ${currency}` : number
}

/** The stats in groups, each with a one-line explanation. */
export function statGroups(stats: StatsOut): StatGroup[] {
  const groups: StatGroup[] = [
    {
      title: 'Valuation',
      rows: [
        {
          label: 'P/E',
          value: ratioText(stats.trailing_pe),
          hint: "Price for each 1 of last year's profit. Lower is cheaper.",
        },
        {
          label: 'Forward P/E',
          value: ratioText(stats.forward_pe),
          hint: "The same, using next year's expected profit.",
        },
        {
          label: 'PEG',
          value: stats.peg === null ? 'None' : stats.peg.toFixed(2),
          hint: 'P/E divided by profit growth. Around 1 is often seen as fair.',
        },
        {
          label: 'Price to book',
          value: ratioText(stats.price_to_book),
          hint: 'Price against what the company owns, minus what it owes.',
        },
        {
          label: 'Price to sales',
          value: ratioText(stats.price_to_sales),
          hint: 'Price for each 1 of yearly sales.',
        },
        {
          label: 'EV / EBITDA',
          value: ratioText(stats.ev_to_ebitda),
          hint: 'The whole company, debt included, against its operating profit.',
        },
      ],
    },
    {
      title: 'Profit and growth',
      rows: [
        {
          label: 'Profit margin',
          value: percentText(stats.profit_margin),
          hint: 'How much of each sale ends up as profit.',
        },
        {
          label: 'Return on equity',
          value: percentText(stats.return_on_equity),
          hint: "Profit made on the shareholders' money.",
        },
        {
          label: 'Sales growth',
          value: percentText(stats.revenue_growth, true),
          hint: 'Sales against the same time a year before.',
        },
        {
          label: 'Profit growth',
          value: percentText(stats.earnings_growth, true),
          hint: 'Profit against the same time a year before.',
        },
      ],
    },
    {
      title: 'Size and risk',
      rows: [
        {
          label: 'Market value',
          value: bigMoneyText(stats.market_cap, stats.currency),
          hint: 'What all the shares are worth together.',
        },
        {
          label: 'Dividend yield',
          value: percentText(stats.dividend_yield),
          hint: "A year's dividends as a share of the price.",
        },
        {
          label: 'Beta',
          value: stats.beta === null ? 'None' : stats.beta.toFixed(2),
          hint: 'How much it swings against the market. 1 moves with it.',
        },
      ],
    },
  ]
  // drop rows with nothing to show, then groups left empty
  return groups
    .map((group) => ({ ...group, rows: group.rows.filter((row) => row.value !== 'None') }))
    .filter((group) => group.rows.length > 0)
}

// the few numbers most people look at first, the rest are on the Financials tab
const KEY_FIGURES = ['P/E', 'Profit margin', 'Sales growth', 'Dividend yield', 'Market value']

/** Up to five stats with a plain line each, for the overview. */
export function keyFigures(stats: StatsOut): StatRow[] {
  const rows = statGroups(stats).flatMap((group) => group.rows)
  return KEY_FIGURES.map((label) => rows.find((row) => row.label === label)).filter(
    (row): row is StatRow => row !== undefined,
  )
}
