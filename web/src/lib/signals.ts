import type { ComparisonOut, PricePointOut, StatsOut } from '../api'
import { change, macd, momentum12to1, rsi, sma, volatility } from './indicators'
import { gap } from './valuation'

export type Lean = 'good' | 'neutral' | 'warning'
export type Horizon = 'year' | 'months'

export interface Signal {
  name: string
  lean: Lean
  // the figure behind it, e.g. "PEG 1.2"
  value: string
  // why it leans the way it does, in plain words
  why: string
}

const pct = (fraction: number) => `${fraction >= 0 ? '+' : ''}${(fraction * 100).toFixed(1)}%`

function closes(prices: PricePointOut[]): number[] {
  // the older part of the history is monthly, so indicators only use the daily part
  const daily: number[] = []
  for (let i = prices.length - 1; i > 0; i -= 1) {
    daily.unshift(prices[i].close)
    const gapDays =
      (Date.parse(prices[i].date) - Date.parse(prices[i - 1].date)) / (24 * 60 * 60 * 1000)
    if (gapDays > 10) return daily
  }
  if (prices.length > 0) daily.unshift(prices[0].close)
  return daily
}

/** Signals for holding about a year: value, quality, growth, balance sheet, trend, analysts. */
export function yearSignals(
  stats: StatsOut | null,
  prices: PricePointOut[],
  verdict: ComparisonOut | null,
): Signal[] {
  const signals: Signal[] = []
  const values = closes(prices)
  const price = stats?.price ?? values[values.length - 1] ?? null

  // value: is the price asking a lot for the profit and growth on offer?
  if (stats?.peg != null) {
    const peg = stats.peg
    signals.push({
      name: 'Price for the growth',
      lean: peg > 0 && peg <= 1.5 ? 'good' : peg > 3 || peg <= 0 ? 'warning' : 'neutral',
      value: `PEG ${peg.toFixed(2)}`,
      why:
        peg <= 0
          ? 'Profit is expected to shrink, so the price has nothing to grow into.'
          : peg <= 1.5
            ? 'The P/E looks reasonable for how fast profit is growing.'
            : peg > 3
              ? 'You pay a lot for each bit of growth, so it needs things to go right.'
              : 'A fairly normal price for its growth.',
    })
  } else if (stats?.forward_pe != null) {
    const pe = stats.forward_pe
    signals.push({
      name: 'Price for the profit',
      lean: pe > 0 && pe < 18 ? 'good' : pe > 35 || pe <= 0 ? 'warning' : 'neutral',
      value: `Forward P/E ${pe.toFixed(1)}`,
      why:
        pe <= 0
          ? 'It is expected to make a loss.'
          : pe < 18
            ? "Cheaper than most big companies for next year's profit."
            : pe > 35
              ? 'Expensive for its expected profit, so a lot of good news is already priced in.'
              : 'About average for a big company.',
    })
  }

  if (stats?.target_mean != null && price !== null) {
    const upside = gap(price, stats.target_mean)
    signals.push({
      name: 'Analysts’ target',
      lean: upside >= 0.1 ? 'good' : upside <= -0.05 ? 'warning' : 'neutral',
      value: pct(upside),
      why:
        upside >= 0.1
          ? 'Their average target is well above today’s price.'
          : upside <= -0.05
            ? 'Their average target is below today’s price.'
            : 'Their average target is close to today’s price.',
    })
  }

  // quality: does it turn sales into profit, and shareholders' money into more?
  if (stats?.return_on_equity != null || stats?.profit_margin != null) {
    const roe = stats.return_on_equity
    const margin = stats.profit_margin
    const strong = (roe ?? 0) >= 0.15 && (margin ?? 0) >= 0.1
    const weak = (roe !== null && roe < 0.05) || (margin !== null && margin < 0.03)
    signals.push({
      name: 'How profitable it is',
      lean: strong ? 'good' : weak ? 'warning' : 'neutral',
      value: [
        roe !== null ? `ROE ${(roe * 100).toFixed(0)}%` : null,
        margin !== null ? `margin ${(margin * 100).toFixed(0)}%` : null,
      ]
        .filter(Boolean)
        .join(', '),
      why: strong
        ? 'It keeps a healthy share of each sale and earns well on its money.'
        : weak
          ? 'Thin profits leave little room if things get harder.'
          : 'Profitable, without standing out.',
    })
  }

  // growth: are sales and profit still going up?
  if (stats?.revenue_growth != null || stats?.earnings_growth != null) {
    const sales = stats.revenue_growth
    const profit = stats.earnings_growth
    const both = [sales, profit].filter((v): v is number => v !== null)
    const lean: Lean = both.every((v) => v >= 0.05)
      ? 'good'
      : both.some((v) => v < 0)
        ? 'warning'
        : 'neutral'
    signals.push({
      name: 'Growth',
      lean,
      value: [
        sales !== null ? `sales ${pct(sales)}` : null,
        profit !== null ? `profit ${pct(profit)}` : null,
      ]
        .filter(Boolean)
        .join(', '),
      why:
        lean === 'good'
          ? 'Sales and profit are both growing at a decent pace.'
          : lean === 'warning'
            ? 'Something is shrinking compared with a year ago.'
            : 'Growing, but slowly.',
    })
  }

  // balance sheet: the same debt figure the halal screen uses
  const standard = verdict?.standards.find((s) => s.methodology === verdict.methodology)
  const debt = standard?.checks.find((c) => c.name === 'debt')?.value ?? null
  if (debt !== null) {
    signals.push({
      name: 'Debt',
      lean: debt < 0.1 ? 'good' : debt > 0.25 ? 'warning' : 'neutral',
      value: `${(debt * 100).toFixed(1)}% of market value`,
      why:
        debt < 0.1
          ? 'Very little debt, so bad years are easier to ride out.'
          : debt > 0.25
            ? 'Quite a lot of debt for its size, and close to the halal limit.'
            : 'A moderate amount of debt.',
    })
  }

  // trend: shares that rose over the past year tend to keep going for a while
  const mom = momentum12to1(values)
  const long = sma(values, 200)
  if (mom !== null || (long !== null && price !== null)) {
    const above = long !== null && price !== null ? price > long : null
    const lean: Lean =
      (mom ?? 0) > 0.05 && above !== false
        ? 'good'
        : (mom ?? 0) < -0.1 && above !== true
          ? 'warning'
          : 'neutral'
    signals.push({
      name: 'Long-term trend',
      lean,
      value:
        mom !== null
          ? `${pct(mom)} over the year`
          : above
            ? 'Above 200-day average'
            : 'Below 200-day average',
      why:
        lean === 'good'
          ? 'It has risen over the past year and sits above its 200-day average.'
          : lean === 'warning'
            ? 'It has fallen over the past year and is below its 200-day average.'
            : 'No clear direction over the past year.',
    })
  }

  if (stats?.recommendation != null) {
    const key = stats.recommendation
    signals.push({
      name: 'Analysts’ view',
      lean: key.includes('buy')
        ? 'good'
        : key.includes('sell') || key === 'underperform'
          ? 'warning'
          : 'neutral',
      value: key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()),
      why:
        stats.analysts !== null
          ? `The average view of ${stats.analysts} analysts.`
          : 'The average view of the analysts who follow it.',
    })
  }
  return signals
}

/** Signals for the next few weeks to months: short trend, momentum and how bumpy it is. */
export function monthSignals(prices: PricePointOut[]): Signal[] {
  const values = closes(prices)
  const price = values[values.length - 1]
  const signals: Signal[] = []
  const fifty = sma(values, 50)
  const twoHundred = sma(values, 200)

  if (fifty !== null && price !== undefined) {
    const crossed = twoHundred !== null ? fifty > twoHundred : null
    const lean: Lean =
      price > fifty && crossed !== false
        ? 'good'
        : price < fifty && crossed !== true
          ? 'warning'
          : 'neutral'
    signals.push({
      name: 'Short-term trend',
      lean,
      value: `${pct(price / fifty - 1)} from 50-day average`,
      why:
        lean === 'good'
          ? 'Above its 50-day average, which is itself above the 200-day. The trend is up.'
          : lean === 'warning'
            ? 'Below its 50-day average, which is below the 200-day. The trend is down.'
            : 'The short and long averages disagree, so the trend is unclear.',
    })
  }

  const strength = rsi(values)
  if (strength !== null) {
    signals.push({
      name: 'RSI',
      lean:
        strength > 70 ? 'warning' : strength < 30 ? 'neutral' : strength >= 50 ? 'good' : 'neutral',
      value: strength.toFixed(0),
      why:
        strength > 70
          ? 'Over 70: it has run up fast and often cools off for a while.'
          : strength < 30
            ? 'Under 30: heavily sold lately. Sometimes a bounce follows, sometimes it keeps falling.'
            : strength >= 50
              ? 'Between 50 and 70: steady buying without looking overheated.'
              : 'Between 30 and 50: a little more selling than buying lately.',
    })
  }

  const m = macd(values)
  if (m !== null) {
    signals.push({
      name: 'MACD',
      lean: m.histogram > 0 ? 'good' : 'warning',
      value: m.histogram > 0 ? 'Above its signal line' : 'Below its signal line',
      why:
        m.histogram > 0
          ? 'Recent moves are picking up compared with the last few weeks.'
          : 'Recent moves are slowing compared with the last few weeks.',
    })
  }

  const month = change(values, 21)
  const quarter = change(values, 63)
  if (month !== null || quarter !== null) {
    const lean: Lean =
      (quarter ?? 0) > 0.03 && (month ?? 0) > -0.03
        ? 'good'
        : (quarter ?? 0) < -0.08
          ? 'warning'
          : 'neutral'
    signals.push({
      name: 'Recent moves',
      lean,
      value: [
        month !== null ? `${pct(month)} in a month` : null,
        quarter !== null ? `${pct(quarter)} in 3 months` : null,
      ]
        .filter(Boolean)
        .join(', '),
      why:
        lean === 'good'
          ? 'Up over the last three months without a sharp drop lately.'
          : lean === 'warning'
            ? 'Down noticeably over the last three months.'
            : 'Mostly sideways lately.',
    })
  }

  const swing = volatility(values)
  if (swing !== null) {
    signals.push({
      name: 'How bumpy it is',
      lean: swing < 0.25 ? 'good' : swing > 0.45 ? 'warning' : 'neutral',
      value: `${(swing * 100).toFixed(0)}% a year`,
      why:
        swing < 0.25
          ? 'Fairly calm day to day, so short-term swings are smaller.'
          : swing > 0.45
            ? 'Swings a lot day to day, so a few weeks can go either way fast.'
            : 'About as bumpy as a typical share.',
    })
  }

  const high = values.length >= 252 ? Math.max(...values.slice(-252)) : null
  if (high !== null && price !== undefined) {
    const fromHigh = price / high - 1
    signals.push({
      name: 'Distance from its high',
      lean: fromHigh > -0.05 ? 'good' : fromHigh < -0.25 ? 'warning' : 'neutral',
      value: `${pct(fromHigh)} from 52-week high`,
      why:
        fromHigh > -0.05
          ? 'Trading near its high for the year, a sign of strength.'
          : fromHigh < -0.25
            ? 'Well below its high for the year. Cheaper, but the trend has been against it.'
            : 'Somewhat below its high for the year.',
    })
  }
  return signals
}

export interface SignalSummary {
  good: number
  warning: number
  neutral: number
  headline: string
}

/** Count the signals and say how they lean overall, without telling anyone what to do. */
export function summarise(signals: Signal[]): SignalSummary {
  const good = signals.filter((s) => s.lean === 'good').length
  const warning = signals.filter((s) => s.lean === 'warning').length
  const neutral = signals.length - good - warning
  let headline: string
  if (signals.length === 0) headline = 'Not enough figures to say.'
  else if (good >= warning + 3) headline = 'Mostly good signs.'
  else if (good > warning) headline = 'More good signs than warnings.'
  else if (warning >= good + 3) headline = 'Mostly warning signs.'
  else if (warning > good) headline = 'More warnings than good signs.'
  else headline = 'A mixed picture.'
  return { good, warning, neutral, headline }
}
