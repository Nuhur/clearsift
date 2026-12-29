import type { YearOut } from '../api'

export type Figure = 'revenue' | 'net_income' | 'total_debt' | 'cash'

export interface FigureChart {
  key: Figure
  title: string
  // one plain sentence on what changed, or null with too little to say
  summary: string | null
  bars: { year: number; value: number }[]
}

const TITLES: Record<Figure, string> = {
  revenue: 'Sales',
  net_income: 'Profit',
  total_debt: 'Debt',
  cash: 'Cash and short-term investments',
}

function changeWords(first: number, last: number, years: number, figure: Figure): string | null {
  if (first === 0) return null
  if (figure === 'net_income' && (first < 0 || last < 0)) {
    if (first < 0 && last >= 0) return `Went from a loss to a profit over ${years} years.`
    if (first >= 0 && last < 0) return `Went from a profit to a loss over ${years} years.`
    return `Made a loss in the first and latest years shown.`
  }
  const change = (last - first) / Math.abs(first)
  const percent = Math.round(Math.abs(change) * 100)
  const span = `over ${years} ${years === 1 ? 'year' : 'years'}`
  if (percent < 3) return `About the same ${span}.`
  const verb = figure === 'total_debt' ? (change > 0 ? 'Up' : 'Down') : change > 0 ? 'Grew' : 'Fell'
  return `${verb} ${percent}% ${span}.`
}

/** One small chart per figure, oldest year first, leaving out figures with nothing in them. */
export function figureCharts(history: YearOut[]): FigureChart[] {
  const figures: Figure[] = ['revenue', 'net_income', 'total_debt', 'cash']
  return figures
    .map((key) => {
      const bars = history
        .filter((year) => year[key] !== null)
        .map((year) => ({ year: year.year, value: year[key] as number }))
      const first = bars[0]
      const last = bars[bars.length - 1]
      const summary =
        bars.length >= 2 ? changeWords(first.value, last.value, last.year - first.year, key) : null
      return { key, title: TITLES[key], summary, bars }
    })
    .filter((chart) => chart.bars.length > 0)
}

/** Debt against cash in the latest year, in words. */
export function debtLine(history: YearOut[]): string | null {
  const latest = [...history].reverse().find((y) => y.total_debt !== null && y.cash !== null)
  if (latest === undefined || latest.total_debt === null || latest.cash === null) return null
  if (latest.total_debt === 0) return `No debt at all in ${latest.year}.`
  if (latest.cash >= latest.total_debt) {
    return `In ${latest.year} it held more cash than it owed, so it could pay off all its debt.`
  }
  const share = Math.round((latest.cash / latest.total_debt) * 100)
  return `In ${latest.year} its cash covered ${share}% of what it owed.`
}
