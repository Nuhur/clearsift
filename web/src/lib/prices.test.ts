import { describe, expect, it } from 'vitest'
import { changeText, priceChange, priceSummary, priceText, pricesInRange } from './prices'

describe('priceSummary', () => {
  it('names the first and last close', () => {
    const prices = [
      { date: '2025-11-07', close: 228.4 },
      { date: '2026-03-02', close: 210 },
      { date: '2026-11-06', close: 230.1 },
    ]
    expect(priceSummary(prices)).toBe(
      'Closing price went from 228.40 on 7 Nov 2025 to 230.10 on 6 Nov 2026',
    )
  })

  it('copes with no prices', () => {
    expect(priceSummary([])).toBe('No price history')
  })
})

describe('pricesInRange', () => {
  const prices = [
    { date: '2025-11-06', close: 1 },
    { date: '2026-08-05', close: 2 },
    { date: '2026-08-07', close: 3 },
    { date: '2026-10-07', close: 4 },
    { date: '2026-11-06', close: 5 },
  ]

  it('counts back from the latest close', () => {
    expect(pricesInRange(prices, '1M').map((p) => p.close)).toEqual([4, 5])
    expect(pricesInRange(prices, '3M').map((p) => p.close)).toEqual([3, 4, 5])
    expect(pricesInRange(prices, '1Y')).toHaveLength(5)
  })

  it('copes with no prices', () => {
    expect(pricesInRange([], '6M')).toEqual([])
  })
})

describe('priceChange', () => {
  it('measures from the first close to the last', () => {
    const change = priceChange([
      { date: '2026-01-01', close: 200 },
      { date: '2026-02-01', close: 250 },
    ])
    expect(change).toEqual({ last: 250, change: 0.25 })
  })

  it('needs at least two closes', () => {
    expect(priceChange([{ date: '2026-01-01', close: 200 }])).toBeNull()
  })
})

describe('changeText', () => {
  it('says which way it moved', () => {
    expect(changeText(0.1241, '1Y')).toBe('Up 12.4% over 1 year')
    expect(changeText(-0.031, '1M')).toBe('Down 3.1% over 1 month')
  })

  it('calls a tiny move flat', () => {
    expect(changeText(0.0002, '3M')).toBe('Flat over 3 months')
  })
})

describe('priceText', () => {
  it('uses two places and thousands separators', () => {
    expect(priceText(1234.5)).toBe('1,234.50')
  })
})
