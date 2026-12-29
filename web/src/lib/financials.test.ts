import { describe, expect, it } from 'vitest'
import { debtLine, figureCharts } from './financials'

const years = [
  { year: 2022, revenue: 100, net_income: -5, total_debt: 50, cash: 10 },
  { year: 2025, revenue: 160, net_income: 20, total_debt: 40, cash: 60 },
]

describe('figureCharts', () => {
  it('says what changed in plain words', () => {
    const charts = figureCharts(years)
    expect(charts.map((c) => c.summary)).toEqual([
      'Grew 60% over 3 years.',
      'Went from a loss to a profit over 3 years.',
      'Down 20% over 3 years.',
      'Grew 500% over 3 years.',
    ])
  })

  it('leaves out figures that are missing everywhere', () => {
    const charts = figureCharts([
      { year: 2025, revenue: 1, net_income: null, total_debt: null, cash: null },
    ])
    expect(charts.map((c) => c.key)).toEqual(['revenue'])
    expect(charts[0].summary).toBeNull()
  })
})

describe('debtLine', () => {
  it('says when cash would pay off all the debt', () => {
    expect(debtLine(years)).toBe(
      'In 2025 it held more cash than it owed, so it could pay off all its debt.',
    )
  })

  it('gives the share of debt cash covers', () => {
    expect(debtLine([{ year: 2025, revenue: 1, net_income: 1, total_debt: 200, cash: 50 }])).toBe(
      'In 2025 its cash covered 25% of what it owed.',
    )
  })
})
