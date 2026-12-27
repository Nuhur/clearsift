import { describe, expect, it } from 'vitest'
import { MAX_RECENT, addRecent, paletteOptions, typedTicker } from './palette'

describe('addRecent', () => {
  it('puts the newest first without repeats', () => {
    expect(addRecent(['MSFT', 'AAPL'], 'AAPL')).toEqual(['AAPL', 'MSFT'])
  })

  it('keeps only the last few', () => {
    const many = ['A', 'B', 'C', 'D', 'E', 'F']
    const next = addRecent(many, 'G')
    expect(next).toHaveLength(MAX_RECENT)
    expect(next[0]).toBe('G')
    expect(next).not.toContain('F')
  })
})

describe('typedTicker', () => {
  it('tidies a ticker', () => {
    expect(typedTicker('  vod.l ')).toBe('VOD.L')
  })

  it('refuses things that are not tickers', () => {
    expect(typedTicker('')).toBeNull()
    expect(typedTicker('apple inc')).toBeNull()
    expect(typedTicker('../x')).toBeNull()
  })
})

describe('paletteOptions', () => {
  it('offers pages and recent stocks when nothing is typed', () => {
    const labels = paletteOptions('', ['AAPL']).map((o) => o.label)
    expect(labels).toEqual(['AAPL', 'Discover', 'Portfolio', 'Screener'])
  })

  it('puts the typed ticker first, then matching recent ones, then screening it', () => {
    const options = paletteOptions('ms', ['MSFT', 'AAPL', 'MS'])
    expect(options.map((o) => o.label)).toEqual(['MS', 'MSFT', 'Screen MS'])
    expect(options[0].to).toBe('/stock/MS')
    expect(options[2].to).toBe('/screener?tickers=MS')
  })

  it('does not list the typed ticker twice', () => {
    const options = paletteOptions('aapl', ['AAPL'])
    expect(options.filter((o) => o.label === 'AAPL')).toHaveLength(1)
  })

  it('offers nothing for text that cannot be a ticker', () => {
    expect(paletteOptions('apple inc', ['AAPL'])).toEqual([])
  })
})
