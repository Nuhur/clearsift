import { describe, expect, it } from 'vitest'
import type { HoldingOut } from '../api'
import { verdict } from './fixtures'
import {
  holdingValue,
  holdingView,
  holdingWeights,
  isMissingKey,
  moneyText,
  portfolioHeadline,
  purificationLines,
} from './portfolio'

function holding(overrides: Partial<HoldingOut> = {}): HoldingOut {
  return {
    t212_ticker: 'MSFT_US_EQ',
    yahoo_ticker: 'MSFT',
    title: 'MSFT (MSFT_US_EQ)',
    verdict: verdict(),
    message: null,
    values: null,
    ...overrides,
  }
}

const values = (quantity: number | null, price: number | null, currency = 'USD') => ({
  quantity,
  average_price: 1,
  current_price: price,
  currency,
})

describe('holdingView', () => {
  it('describes a passing stock', () => {
    const view = holdingView(holding())
    expect(view).toMatchObject({
      ticker: 'MSFT',
      name: 'Microsoft Corporation',
      kind: 'Stock',
      word: 'Passes',
      to: '/stock/MSFT',
    })
  })

  it('gives the reason a stock fails', () => {
    const failing = verdict(
      { passes: false, status: 'excluded' },
      { business_status: 'excluded', excluded_group: 'alcohol' },
    )
    failing.standards = failing.standards.map((s) => ({ ...s, passes: false }))
    const view = holdingView(holding({ verdict: failing }))
    expect(view.word).toBe('Fails')
    expect(view.reason).toBe('Alcohol is excluded')
  })

  it('marks a ticker that could not be matched', () => {
    const view = holdingView(
      holding({ t212_ticker: 'SAP_DE_EQ', yahoo_ticker: null, verdict: null }),
    )
    expect(view).toMatchObject({ word: "Couldn't be read", kind: 'Not matched', to: null })
  })
})

describe('portfolioHeadline', () => {
  it('celebrates when everything passes', () => {
    expect(portfolioHeadline(['Passes', 'Passes', 'Passes'])).toBe('All 3 holdings pass.')
  })

  it('says how many need a look', () => {
    expect(portfolioHeadline(['Passes', 'Passes', 'Fails', "Couldn't be read"])).toBe(
      '2 of 4 holdings pass. 2 need a look.',
    )
    expect(portfolioHeadline(['Passes', 'Check by hand'])).toBe(
      '1 of 2 holdings pass. 1 needs a look.',
    )
  })

  it('handles one holding and none', () => {
    expect(portfolioHeadline(['Passes'])).toBe('Your holding passes.')
    expect(portfolioHeadline(['Fails'])).toBe('Your holding needs a look.')
    expect(portfolioHeadline([])).toBe('No open positions yet.')
    expect(portfolioHeadline(['Fails', 'Fails'])).toBe('None of your 2 holdings pass.')
  })
})

describe('purificationLines', () => {
  it('lists passing stocks with a figure, rounded up', () => {
    expect(purificationLines([holding()])).toEqual(['0.98% of dividends from MSFT'])
  })

  it('skips funds, fails and unknown figures', () => {
    const fund = verdict({ purification_ratio: null }, { is_fund: true })
    const failing = verdict({ passes: false })
    expect(purificationLines([holding({ verdict: fund }), holding({ verdict: failing })])).toEqual(
      [],
    )
  })
})

describe('values', () => {
  it('works out what a holding is worth', () => {
    expect(holdingValue(holding({ values: values(2, 10.5) }))).toEqual({
      amount: 21,
      currency: 'USD',
    })
    expect(holdingValue(holding({ values: values(null, 10) }))).toBeNull()
    expect(holdingValue(holding())).toBeNull()
  })

  it('gives weights only when every holding shares a currency', () => {
    const a = holding({ t212_ticker: 'A', values: values(1, 30) })
    const b = holding({ t212_ticker: 'B', values: values(1, 10) })
    expect(holdingWeights([a, b])).toEqual(
      new Map([
        ['A', 0.75],
        ['B', 0.25],
      ]),
    )
    const pounds = holding({ t212_ticker: 'C', values: values(1, 10, 'GBP') })
    expect(holdingWeights([a, pounds])).toBeNull()
  })

  it('writes money with its currency', () => {
    expect(moneyText(3176.25, 'USD')).toBe('USD 3,176.25')
  })
})

describe('isMissingKey', () => {
  it('spots a missing key message', () => {
    expect(isMissingKey('Trading 212 error: missing T212_API_KEY')).toBe(true)
    expect(isMissingKey('Trading 212 error: 401 on /positions')).toBe(false)
  })
})
