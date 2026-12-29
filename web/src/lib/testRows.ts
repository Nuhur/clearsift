import type { DiscoverRow } from './discover'

/** A Discover row with sensible defaults, for tests. */
export function row(overrides: Partial<DiscoverRow> & { ticker: string }): DiscoverRow {
  return {
    name: `${overrides.ticker} Inc.`,
    sector: 'Technology',
    industry: 'Software - Infrastructure',
    word: 'Passes',
    reason: 'Under every limit',
    isFund: false,
    approvedFund: false,
    checks: [],
    marketCap: 1e11,
    ...overrides,
  }
}
