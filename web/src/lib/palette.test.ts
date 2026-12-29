import { describe, expect, it } from 'vitest'
import { MAX_RECENT, addRecent, typedTicker } from './palette'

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
