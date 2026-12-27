import type { RatioCheckOut, ScreenResult } from '../api'
import type { StatusWord } from '../status'
import { rowResult, rowStatus, standardFor } from './screener'
import type { StandardName } from './standards'

export const FUNDS = 'Funds'
const OTHER = 'Other'

export interface DiscoverRow {
  ticker: string
  name: string
  sector: string
  industry: string | null
  word: StatusWord
  reason: string
  isFund: boolean
  approvedFund: boolean
  checks: RatioCheckOut[]
}

export interface SectorGroup {
  sector: string
  rows: DiscoverRow[]
}

/** Turn each screened result into what its card shows. */
export function discoverRows(results: ScreenResult[], name: StandardName): DiscoverRow[] {
  return results.map((result) => {
    const { reason } = rowResult(result, name)
    const word = rowStatus(result, name)
    if (result.kind !== 'comparison') {
      return {
        ticker: result.ticker,
        name: result.ticker,
        sector: OTHER,
        industry: null,
        word,
        reason,
        isFund: false,
        approvedFund: false,
        checks: [],
      }
    }
    const { details } = result
    return {
      ticker: result.ticker,
      name: details.name,
      sector: details.is_fund ? FUNDS : (details.sector ?? OTHER),
      industry: details.is_fund ? null : details.industry,
      word,
      reason,
      isFund: details.is_fund,
      approvedFund: details.approved_fund,
      checks: standardFor(result, name)?.checks ?? [],
    }
  })
}

/** Whether a row gets through, counting ones that pass but need a check by hand. */
export function getsThrough(row: DiscoverRow): boolean {
  return row.word === 'Passes' || row.word === 'Check by hand'
}

/** Group rows by sector, biggest first, with funds at the end and the unknown ones last. */
export function sectorGroups(rows: DiscoverRow[]): SectorGroup[] {
  const groups = new Map<string, DiscoverRow[]>()
  for (const row of rows) groups.set(row.sector, [...(groups.get(row.sector) ?? []), row])
  const rank = (sector: string) => (sector === OTHER ? 2 : sector === FUNDS ? 1 : 0)
  return [...groups.entries()]
    .map(([sector, members]) => ({ sector, rows: members }))
    .sort(
      (a, b) =>
        rank(a.sector) - rank(b.sector) ||
        b.rows.length - a.rows.length ||
        a.sector.localeCompare(b.sector),
    )
}

/** The industries in a set of rows with how many each has, most first. */
export function industryCounts(rows: DiscoverRow[]): { industry: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.industry !== null) counts.set(row.industry, (counts.get(row.industry) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([industry, count]) => ({ industry, count }))
    .sort((a, b) => b.count - a.count || a.industry.localeCompare(b.industry))
}

/** The big sentence at the top, e.g. "29 of 37 popular stocks and funds get through." */
export function discoverHeadline(rows: DiscoverRow[]): string {
  const total = rows.length
  const through = rows.filter(getsThrough).length
  if (total === 0) return 'Nothing to show yet.'
  if (through === total) return `All ${total} popular stocks and funds get through.`
  return `${through} of ${total} popular stocks and funds get through.`
}
