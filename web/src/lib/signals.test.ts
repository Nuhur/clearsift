import { describe, expect, it } from 'vitest'
import type { PricePointOut, StatsOut } from '../api'
import { verdict } from './fixtures'
import { monthSignals, summarise, yearSignals } from './signals'

function series(values: number[]): PricePointOut[] {
  const start = Date.UTC(2025, 0, 1)
  return values.map((close, i) => ({
    date: new Date(start + i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    close,
  }))
}

const climb = series(Array.from({ length: 300 }, (_, i) => 100 * 1.002 ** i))
const slide = series(Array.from({ length: 300 }, (_, i) => 100 * 0.997 ** i))

function stats(overrides: Partial<StatsOut> = {}): StatsOut {
  const base: StatsOut = {
    currency: 'USD',
    price: 180,
    previous_close: 179,
    market_cap: 1e12,
    trailing_pe: 30,
    forward_pe: 25,
    peg: 1.2,
    price_to_book: 10,
    price_to_sales: 8,
    ev_to_ebitda: 20,
    dividend_yield: 0.01,
    profit_margin: 0.25,
    revenue_growth: 0.1,
    earnings_growth: 0.12,
    return_on_equity: 0.3,
    eps: 6,
    forward_eps: 7,
    book_value: 18,
    beta: 1.1,
    week52_low: 120,
    week52_high: 185,
    target_mean: 210,
    target_low: 150,
    target_high: 260,
    analysts: 30,
    recommendation: 'buy',
  }
  return { ...base, ...overrides }
}

const lean = (signals: { name: string; lean: string }[], name: string) =>
  signals.find((s) => s.name === name)?.lean

describe('yearSignals', () => {
  it('reads a cheap, profitable, growing, low-debt riser as good signs', () => {
    const signals = yearSignals(stats(), climb, verdict())
    expect(lean(signals, 'Price for the growth')).toBe('good')
    expect(lean(signals, 'Analysts’ target')).toBe('good')
    expect(lean(signals, 'How profitable it is')).toBe('good')
    expect(lean(signals, 'Growth')).toBe('good')
    expect(lean(signals, 'Debt')).toBe('good')
    expect(lean(signals, 'Long-term trend')).toBe('good')
    expect(summarise(signals).headline).toBe('Mostly good signs.')
  })

  it('flags an expensive, shrinking, falling stock', () => {
    const signals = yearSignals(
      stats({ peg: 4, earnings_growth: -0.2, price: 45, target_mean: 40, recommendation: 'sell' }),
      slide,
      verdict(),
    )
    expect(lean(signals, 'Price for the growth')).toBe('warning')
    expect(lean(signals, 'Growth')).toBe('warning')
    expect(lean(signals, 'Analysts’ target')).toBe('warning')
    expect(lean(signals, 'Long-term trend')).toBe('warning')
    expect(lean(signals, 'Analysts’ view')).toBe('warning')
  })

  it('falls back to forward P/E without a PEG, and copes with no stats', () => {
    expect(yearSignals(stats({ peg: null }), climb, null)[0].name).toBe('Price for the profit')
    expect(yearSignals(null, [], null)).toEqual([])
  })
})

describe('monthSignals', () => {
  it('reads a steady climb as a short-term uptrend', () => {
    const signals = monthSignals(climb)
    expect(lean(signals, 'Short-term trend')).toBe('good')
    expect(lean(signals, 'MACD')).toBe('good')
    expect(lean(signals, 'Distance from its high')).toBe('good')
  })

  it('warns about a slide, and about an overheated RSI', () => {
    const signals = monthSignals(slide)
    expect(lean(signals, 'Short-term trend')).toBe('warning')
    expect(lean(signals, 'Recent moves')).toBe('warning')
    expect(lean(monthSignals(climb), 'RSI')).toBe('warning')
  })

  it('only uses the daily part of a history that turns monthly further back', () => {
    const monthly = [
      { date: '2015-01-30', close: 1 },
      { date: '2015-02-27', close: 1000 },
    ]
    expect(monthSignals([...monthly, ...climb])).toEqual(monthSignals(climb))
  })
})

describe('summarise', () => {
  it('counts and words the balance', () => {
    const mixed = [
      { name: 'a', lean: 'good' as const, value: '', why: '' },
      { name: 'b', lean: 'warning' as const, value: '', why: '' },
    ]
    expect(summarise(mixed)).toMatchObject({ good: 1, warning: 1, headline: 'A mixed picture.' })
    expect(summarise([]).headline).toBe('Not enough figures to say.')
  })
})
