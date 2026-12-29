import { describe, expect, it } from 'vitest'
import { suggestions } from './search'
import { row } from './testRows'

const rows = [
  row({ ticker: 'AAPL', name: 'Apple Inc.' }),
  row({ ticker: 'AMD', name: 'Advanced Micro Devices, Inc.' }),
  row({ ticker: 'JPM', name: 'JPMorgan Chase & Co.', word: 'Fails' }),
  row({ ticker: 'SPUS', name: 'SP Funds S&P 500 Sharia ETF', isFund: true, sector: 'Funds' }),
]

describe('suggestions', () => {
  it('finds companies by name, not just ticker', () => {
    const items = suggestions('apple', rows, [], { anyTicker: true })
    expect(items[0]).toMatchObject({ label: 'AAPL', detail: 'Apple Inc.', group: 'Stocks' })
  })

  it('groups funds apart from stocks', () => {
    const items = suggestions('s', rows, [], { anyTicker: true })
    expect(items.find((i) => i.label === 'SPUS')?.group).toBe('ETFs')
  })

  it('shows failing stocks with their result, so people can see why', () => {
    const [jpm] = suggestions('jpm', rows, [], { anyTicker: true })
    expect(jpm.word).toBe('Fails')
  })

  it('offers any ticker on your own computer', () => {
    const items = suggestions('tsla', rows, [], { anyTicker: true })
    expect(items).toEqual([
      expect.objectContaining({ label: 'TSLA', to: '/stock/TSLA', external: false }),
    ])
  })

  it('offers a request on the website for tickers that are not listed', () => {
    const [item] = suggestions('tsla', rows, [], { anyTicker: false })
    expect(item.external).toBe(true)
    expect(item.to).toContain('github.com/Nuhur/clearsift/issues/new')
    expect(item.to).toContain('TSLA')
  })

  it('does not offer a request for a word that matches names', () => {
    const items = suggestions('micro', rows, [], { anyTicker: false })
    expect(items.map((i) => i.label)).toEqual(['AMD'])
    expect(suggestions('MICRO', rows, [], { anyTicker: false }).at(-1)?.group).toBe('Not listed')
  })

  it('does not offer to request a ticker that is already listed', () => {
    const items = suggestions('aapl', rows, [], { anyTicker: false })
    expect(items.map((i) => i.group)).toEqual(['Stocks'])
  })

  it('lists recent ones and pages when nothing is typed', () => {
    const items = suggestions('', rows, ['AAPL'], { anyTicker: true })
    expect(items[0]).toMatchObject({ label: 'AAPL', group: 'Recently viewed', word: 'Passes' })
    expect(items.filter((i) => i.group === 'Pages').map((i) => i.label)).toContain('Watchlist')
  })
})
