import { Suspense, lazy, useState } from 'react'
import type { IntradayPointOut, PricePointOut } from '../api'
import {
  type ChartPoint,
  type PriceRange,
  RANGES,
  changeText,
  chartPoints,
  pointChange,
  priceText,
  rangeAvailable,
} from '../lib/prices'
import { Block, PANEL } from './Block'

// the chart library is most of the bundle, so only the stock page loads it
const PriceChart = lazy(() =>
  import('./PriceChart').then((module) => ({ default: module.PriceChart })),
)

const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

function hoverText(point: ChartPoint): string {
  if (typeof point.time === 'number') return `Price at ${TIME.format(new Date(point.time * 1000))}`
  return `Close on ${DAY.format(new Date(`${point.time}T00:00:00Z`))}`
}

/** The latest price, how it's moved, and the chart with its range buttons. */
export function PricePanel({
  prices,
  intraday,
  previousClose,
}: {
  prices: PricePointOut[]
  intraday: IntradayPointOut[]
  previousClose: number | null
}) {
  const ranges = RANGES.filter((r) => rangeAvailable(r, prices, intraday))
  // open on the day view like a trading app, when there is one
  const [range, setRange] = useState<PriceRange>(ranges.includes('1D') ? '1D' : '1Y')
  const [hovered, setHovered] = useState<ChartPoint | null>(null)
  const points = chartPoints(range, prices, intraday)
  // the day's move is measured from yesterday's close, the others from where the chart starts
  const move = pointChange(points, range === '1D' ? previousClose : null)

  if (prices.length === 0 && intraday.length === 0) {
    return (
      <section className={`${PANEL} p-5 sm:p-7`} aria-label="Price">
        <p className="text-muted">The price history couldn't be loaded.</p>
      </section>
    )
  }

  const price = hovered?.value ?? move?.last ?? points[points.length - 1]?.value ?? 0
  const summary =
    move === null ? 'Price chart' : `${priceText(move.last)}, ${changeText(move.change, range)}`
  return (
    <section className={`${PANEL} p-5 sm:p-7`} aria-labelledby="price-now">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p
            id="price-now"
            className="text-[34px] leading-none font-extrabold tracking-[-0.03em] text-ink"
          >
            {priceText(price)}
          </p>
          <p className="mt-2 min-h-6 text-sm font-bold" aria-live="off">
            {hovered !== null ? (
              <span className="text-muted">{hoverText(hovered)}</span>
            ) : move === null ? (
              <span className="text-muted">Latest price</span>
            ) : (
              <span className={move.change < 0 ? 'text-fail' : 'text-pass'}>
                {changeText(move.change, range)}
              </span>
            )}
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Price range"
          // on a phone the ranges share the full width, so all of them fit without scrolling
          className="flex w-full rounded-full bg-paper p-1 sm:inline-flex sm:w-auto"
        >
          {ranges.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={option === range}
              onClick={() => {
                setRange(option)
                setHovered(null)
              }}
              className={`h-10 min-w-0 flex-1 rounded-full px-1 text-sm font-bold sm:h-9 sm:min-w-11 sm:flex-none sm:px-3 ${
                option === range
                  ? 'bg-surface text-ink ring-1 ring-line'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        <Suspense fallback={<Block className="h-64 w-full sm:h-80" />}>
          <PriceChart
            points={points}
            intraday={range === '1D'}
            label={summary}
            onHover={setHovered}
          />
        </Suspense>
      </div>
      {/* the logo is switched off in the chart, so the licence credit lives here */}
      <p className="mt-3 text-xs text-muted">
        {range === '1D'
          ? 'Every 5 minutes through the latest trading day, '
          : 'Daily closes, monthly before the last five years, '}
        in the stock's own currency. Chart by{' '}
        <a
          href="https://www.tradingview.com/lightweight-charts/"
          className="underline hover:text-ink"
        >
          TradingView Lightweight Charts
        </a>
      </p>
    </section>
  )
}
