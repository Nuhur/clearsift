import { describe, expect, it } from 'vitest'
import { change, emaSeries, macd, momentum12to1, rsi, sma, volatility } from './indicators'

const rising = Array.from({ length: 300 }, (_, i) => 100 + i)

describe('averages', () => {
  it('works out a simple average of the last few', () => {
    expect(sma([1, 2, 3, 4], 2)).toBe(3.5)
    expect(sma([1, 2], 3)).toBeNull()
  })

  it('weights recent values more in an exponential average', () => {
    const ema = emaSeries([10, 10, 20], 3)
    expect(ema[2]).toBe(15)
  })
})

describe('rsi', () => {
  it('is 100 when the price only rises and 0 when it only falls', () => {
    expect(rsi(rising)).toBe(100)
    expect(rsi([...rising].reverse())).toBe(0)
  })

  it('sits near the middle when ups and downs match', () => {
    const zigzag = Array.from({ length: 60 }, (_, i) => (i % 2 === 0 ? 100 : 101))
    expect(rsi(zigzag)).toBeGreaterThan(40)
    expect(rsi(zigzag)).toBeLessThan(60)
  })

  it('needs enough closes', () => {
    expect(rsi([1, 2, 3])).toBeNull()
  })
})

describe('macd', () => {
  it('is above zero in a steady climb', () => {
    expect(macd(rising)!.macd).toBeGreaterThan(0)
  })

  it('needs a few months of closes', () => {
    expect(macd(rising.slice(0, 20))).toBeNull()
  })
})

describe('moves and volatility', () => {
  it('measures a move over n days', () => {
    expect(change([100, 110, 121], 2)).toBeCloseTo(0.21)
    expect(change([100], 5)).toBeNull()
  })

  it('leaves the last month out of 12 month momentum', () => {
    const value = momentum12to1(rising)!
    expect(value).toBeCloseTo((100 + 278) / (100 + 47) - 1)
  })

  it('is zero for a perfectly steady climb in percentage terms', () => {
    const steady = Array.from({ length: 40 }, (_, i) => 100 * 1.01 ** i)
    expect(volatility(steady)).toBeCloseTo(0)
  })
})
