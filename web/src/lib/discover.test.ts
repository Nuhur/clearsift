import { describe, expect, it } from 'vitest'
import type { ScreenResult } from '../api'
import { verdict } from './fixtures'
import {
  FUNDS,
  discoverHeadline,
  discoverRows,
  getsThrough,
  industryCounts,
  searchRows,
  sectorGroups,
} from './discover'

const failing = (() => {
  const v = verdict(
    { ticker: 'JPM', passes: false, status: 'excluded' },
    {
      name: 'JPMorgan',
      sector: 'Financial Services',
      industry: 'Banks - Diversified',
      business_status: 'excluded',
      excluded_group: 'conventional_banking',
    },
  )
  v.standards = v.standards.map((s) => ({ ...s, passes: false, status: 'excluded' as const }))
  return v
})()

const results: ScreenResult[] = [
  verdict({ ticker: 'MSFT' }),
  verdict({ ticker: 'AAPL' }, { name: 'Apple', industry: 'Consumer Electronics' }),
  failing,
  verdict({ ticker: 'SPUS' }, { is_fund: true, sector: null, industry: null }),
  { kind: 'error', ticker: 'BAD', message: 'nope' },
]

describe('discoverRows', () => {
  const rows = discoverRows(results, 'aaoifi')

  it('fills in sector, industry and the result for each one', () => {
    expect(rows[0]).toMatchObject({
      ticker: 'MSFT',
      sector: 'Technology',
      industry: 'Software - Infrastructure',
      word: 'Passes',
    })
    expect(rows[2]).toMatchObject({ word: 'Fails', reason: 'Conventional banking is excluded' })
  })

  it('puts funds and errors in their own groups', () => {
    expect(rows[3].sector).toBe(FUNDS)
    expect(rows[4]).toMatchObject({ sector: 'Other', word: "Couldn't be read" })
  })

  it('knows which ones get through', () => {
    expect(rows.map(getsThrough)).toEqual([true, true, false, true, false])
  })
})

describe('sectorGroups', () => {
  it('puts the biggest first, then funds, then the rest', () => {
    const groups = sectorGroups(discoverRows(results, 'aaoifi'))
    expect(groups.map((g) => g.sector)).toEqual([
      'Technology',
      'Financial Services',
      FUNDS,
      'Other',
    ])
    expect(groups[0].rows.map((r) => r.ticker)).toEqual(['MSFT', 'AAPL'])
  })
})

describe('industryCounts', () => {
  it('counts each industry, most first', () => {
    const rows = discoverRows(results, 'aaoifi')
    expect(industryCounts(rows.slice(0, 2))).toEqual([
      { industry: 'Consumer Electronics', count: 1 },
      { industry: 'Software - Infrastructure', count: 1 },
    ])
  })
})

describe('discoverHeadline', () => {
  it('counts the ones that get through', () => {
    expect(discoverHeadline(discoverRows(results, 'aaoifi'))).toBe(
      '3 of 5 well-known stocks and funds get through.',
    )
    expect(discoverHeadline(discoverRows(results.slice(0, 2), 'aaoifi'))).toBe(
      'All 2 well-known stocks and funds get through.',
    )
    expect(discoverHeadline([])).toBe('Nothing to show yet.')
  })
})

describe('searchRows', () => {
  const rows = discoverRows(
    [
      verdict({ ticker: 'AMD' }, { name: 'Advanced Micro Devices, Inc.' }),
      verdict({ ticker: 'AAPL' }, { name: 'Apple Inc.' }),
      verdict({ ticker: 'MSFT' }, { name: 'Microsoft Corporation' }),
    ],
    'aaoifi',
  )

  it('matches tickers first, then names, then words in names', () => {
    expect(searchRows(rows, 'a').map((r) => r.ticker)).toEqual(['AAPL', 'AMD'])
    expect(searchRows(rows, 'micro').map((r) => r.ticker)).toEqual(['MSFT', 'AMD'])
    expect(searchRows(rows, 'apple').map((r) => r.ticker)).toEqual(['AAPL'])
  })

  it('finds nothing for an empty box', () => {
    expect(searchRows(rows, '  ')).toEqual([])
  })
})
