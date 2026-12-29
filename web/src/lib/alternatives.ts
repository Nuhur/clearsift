import type { DiscoverRow } from './discover'

/**
 * Similar companies that get through: same industry first, then the same sector,
 * closest in size first. Funds suggest other funds.
 */
export function alternatives(ticker: string, rows: DiscoverRow[], limit = 4): DiscoverRow[] {
  const self = rows.find((row) => row.ticker === ticker)
  if (self === undefined) return []
  const passing = rows.filter((row) => row.ticker !== ticker && row.word === 'Passes')
  const size = (row: DiscoverRow) =>
    self.marketCap !== null && row.marketCap !== null && self.marketCap > 0 && row.marketCap > 0
      ? Math.abs(Math.log(row.marketCap / self.marketCap))
      : Number.POSITIVE_INFINITY
  const closest = (list: DiscoverRow[]) =>
    [...list].sort((a, b) => size(a) - size(b) || a.ticker.localeCompare(b.ticker))
  if (self.isFund) return closest(passing.filter((row) => row.isFund)).slice(0, limit)
  const sameIndustry =
    self.industry === null ? [] : passing.filter((row) => row.industry === self.industry)
  const sameSector = passing.filter(
    (row) => row.sector === self.sector && !sameIndustry.includes(row) && !row.isFund,
  )
  return [...closest(sameIndustry), ...closest(sameSector)].slice(0, limit)
}
