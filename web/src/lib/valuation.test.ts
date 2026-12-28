import { describe, expect, it } from 'vitest'
import type { StatsOut } from '../api'
import {
  bigMoneyText,
  fairValues,
  gapText,
  grahamNumber,
  percentText,
  rangePosition,
  ratioText,
  recommendationWords,
  statGroups,
  valuationSummary,
} from './valuation'

function stats(overrides: Partial<StatsOut> = {}): StatsOut {
  return {
    currency: 'USD',
    price: 100,
    previous_close: 99,
    market_cap: 3.4e12,
    trailing_pe: 30,
    forward_pe: 25,
    peg: 1.8,
    price_to_book: 40,
    price_to_sales: 8,
    ev_to_ebitda: 24,
    dividend_yield: 0.005,
    profit_margin: 0.25,
    revenue_growth: 0.06,
    earnings_growth: -0.02,
    return_on_equity: 1.4,
    eps: 4,
    forward_eps: 4.5,
    book_value: 9,
    beta: 1.2,
    week52_low: 80,
    week52_high: 120,
    target_mean: 118,
    target_low: 90,
    target_high: 150,
    analysts: 40,
    recommendation: 'buy',
    ...overrides,
  }
}

describe('grahamNumber', () => {
  it('is the square root of 22.5 times earnings times book value', () => {
    expect(grahamNumber(4, 9)).toBeCloseTo(28.46, 2)
  })

  it('needs both to be positive', () => {
    expect(grahamNumber(-1, 9)).toBeNull()
    expect(grahamNumber(4, null)).toBeNull()
  })
})

describe('fairValues', () => {
  it("includes the analysts' target with its range, and Graham", () => {
    const values = fairValues(stats())
    expect(values.map((v) => v.name)).toEqual(["Analysts' average target", 'Graham number'])
    expect(values[0]).toMatchObject({ value: 118, low: 90, high: 150 })
    expect(values[0].note).toContain('40 analysts')
  })

  it('leaves out estimates without figures', () => {
    expect(fairValues(stats({ target_mean: null, eps: null }))).toEqual([])
  })
})

describe('gapText and valuationSummary', () => {
  it('says how far above or below', () => {
    expect(gapText(0.18)).toBe("18% above today's price")
    expect(gapText(-0.123)).toBe("12% below today's price")
    expect(gapText(0.01)).toBe("About today's price")
  })

  it('sums up without giving advice', () => {
    const values = fairValues(stats())
    // analysts above, Graham well below
    expect(valuationSummary(100, values)).toBe(
      'The estimates disagree, so look at what each one is based on.',
    )
    expect(valuationSummary(20, values)).toBe('Every estimate here sits above today’s price.')
    expect(valuationSummary(null, values)).toBeNull()
    expect(valuationSummary(100, values.slice(0, 1))).toBe(
      "The one estimate here is 18% above today's price.",
    )
  })
})

describe('formatting', () => {
  it('writes ratios, percentages and big amounts', () => {
    expect(ratioText(30)).toBe('30.0×')
    expect(percentText(0.0612, true)).toBe('+6.1%')
    expect(percentText(-0.02, true)).toBe('-2.0%')
    expect(bigMoneyText(3.4e12, 'USD')).toBe('3.4T USD')
  })

  it('puts the recommendation into words', () => {
    expect(recommendationWords('strong_buy')).toBe('Strong buy')
    expect(recommendationWords('outperform')).toBe('Outperform')
    expect(recommendationWords(null)).toBeNull()
  })

  it('places the price in its 52-week range', () => {
    expect(rangePosition(100, 80, 120)).toBe(0.5)
    expect(rangePosition(130, 80, 120)).toBe(1)
    expect(rangePosition(100, 120, 120)).toBeNull()
  })
})

describe('statGroups', () => {
  it('groups the stats and drops missing ones', () => {
    const groups = statGroups(
      stats({ peg: null, beta: null, dividend_yield: null, market_cap: null }),
    )
    expect(groups.map((g) => g.title)).toEqual(['Valuation', 'Profit and growth'])
    expect(groups[0].rows.map((r) => r.label)).not.toContain('PEG')
  })
})
