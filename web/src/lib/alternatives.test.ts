import { describe, expect, it } from 'vitest'
import { alternatives } from './alternatives'
import { row } from './testRows'

const bank = row({
  ticker: 'JPM',
  word: 'Fails',
  sector: 'Financial Services',
  industry: 'Banks - Diversified',
  marketCap: 6e11,
})

describe('alternatives', () => {
  it('picks passing ones in the same industry first, closest in size', () => {
    const rows = [
      row({ ticker: 'MSFT', marketCap: 3e12 }),
      row({ ticker: 'ORCL', marketCap: 5e11 }),
      row({ ticker: 'TINY', marketCap: 1e9 }),
      row({ ticker: 'BAD', word: 'Fails', marketCap: 5e11 }),
      row({ ticker: 'NVDA', industry: 'Semiconductors', marketCap: 5e11 }),
    ]
    const self = row({ ticker: 'X', word: 'Fails', marketCap: 5e11 })
    expect(alternatives('X', [self, ...rows]).map((r) => r.ticker)).toEqual([
      'ORCL',
      'MSFT',
      'TINY',
      'NVDA',
    ])
  })

  it('leaves out ones that only pass with a check by hand', () => {
    const rows = [bank, row({ ticker: 'V', sector: 'Financial Services', word: 'Check by hand' })]
    expect(alternatives('JPM', rows)).toEqual([])
  })

  it('falls back to the same sector', () => {
    const visa = row({ ticker: 'V', sector: 'Financial Services', industry: 'Credit Services' })
    expect(alternatives('JPM', [bank, visa, row({ ticker: 'MSFT' })]).map((r) => r.ticker)).toEqual(
      ['V'],
    )
  })

  it('suggests funds for funds', () => {
    const fund = row({ ticker: 'QQQ', isFund: true, word: 'Check by hand', sector: 'Funds' })
    const halal = row({ ticker: 'SPUS', isFund: true, sector: 'Funds' })
    expect(
      alternatives('QQQ', [fund, halal, row({ ticker: 'MSFT' })]).map((r) => r.ticker),
    ).toEqual(['SPUS'])
  })

  it('gives nothing for a stock that is not on the list', () => {
    expect(alternatives('ZZZ', [row({ ticker: 'MSFT' })])).toEqual([])
  })
})
