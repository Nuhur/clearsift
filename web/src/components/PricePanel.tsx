import { Suspense, lazy, useState } from 'react'
import type { PricePointOut } from '../api'
import {
  type PriceRange,
  RANGES,
  changeText,
  priceChange,
  priceText,
  pricesInRange,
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

/** The latest price, how it's moved, and the chart with its range buttons. */
export function PricePanel({ prices }: { prices: PricePointOut[] }) {
  const [range, setRange] = useState<PriceRange>('1Y')
  const [hovered, setHovered] = useState<PricePointOut | null>(null)
  const shown = pricesInRange(prices, range)
  const move = priceChange(shown)

  if (prices.length === 0) {
    return (
      <section className={`${PANEL} p-5 sm:p-7`} aria-label="Price">
        <p className="text-muted">The price history couldn't be loaded.</p>
      </section>
    )
  }

  const price = hovered?.close ?? move?.last ?? shown[shown.length - 1]?.close ?? 0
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
              <span className="text-muted">
                Close on {DAY.format(new Date(`${hovered.date}T00:00:00Z`))}
              </span>
            ) : move === null ? (
              <span className="text-muted">Latest close</span>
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
          className="inline-flex rounded-full bg-paper p-1"
        >
          {RANGES.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={option === range}
              onClick={() => setRange(option)}
              className={`h-9 min-w-12 rounded-full px-3 text-sm font-bold ${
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
        <Suspense fallback={<Block className="h-64 w-full sm:h-72" />}>
          <PriceChart prices={shown} onHover={setHovered} />
        </Suspense>
      </div>
      {/* the logo is switched off in the chart, so the licence credit lives here */}
      <p className="mt-3 text-xs text-muted">
        Daily closes in the stock's own currency. Chart by{' '}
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
