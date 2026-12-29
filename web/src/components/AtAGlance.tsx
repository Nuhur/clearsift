import type { ReactNode } from 'react'
import type { ComparisonOut, PricePointOut, StandardOut, StatsOut } from '../api'
import { failReason } from '../lib/headline'
import { changeText, pointChange, priceText } from '../lib/prices'
import { purificationFor } from '../lib/purification'
import { summarise, yearSignals } from '../lib/signals'
import { fairValues, gap, gapText } from '../lib/valuation'
import { statusWord } from '../status'

/** One small card at the top of the page, linking down to the full section. */
function Tile({
  to,
  label,
  main,
  mainClass = 'text-ink',
  sub,
  onGo,
}: {
  to: string
  label: string
  main: string
  mainClass?: string
  sub: ReactNode
  onGo: (id: string) => void
}) {
  return (
    <a
      href={`#${to}`}
      onClick={(event) => {
        // the section can be on another tab, so let the page switch to it first
        event.preventDefault()
        onGo(to)
      }}
      className="group flex min-w-0 flex-col gap-1 rounded-2xl border border-line bg-surface p-3.5 hover:border-line3 sm:p-5"
    >
      <span className="flex items-center justify-between gap-2 text-sm text-muted">
        {label}
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4 opacity-0 transition-opacity group-hover:opacity-100"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" />
        </svg>
      </span>
      <span
        className={`text-lg leading-tight font-extrabold tracking-[-0.02em] sm:text-2xl ${mainClass}`}
      >
        {main}
      </span>
      <span className="text-sm text-body">{sub}</span>
    </a>
  )
}

/** The four things most people want first: is it halal, the price, a fair value, the signals. */
export function AtAGlance({
  verdict,
  standard,
  stats,
  prices,
  onGo,
}: {
  verdict: ComparisonOut
  standard: StandardOut
  stats: StatsOut | null
  prices: PricePointOut[]
  onGo: (id: string) => void
}) {
  const word = statusWord(verdict)
  const purification = purificationFor(verdict)
  const halal = {
    main: word === 'Check by hand' ? 'Passes, check' : word,
    mainClass:
      word === 'Passes' ? 'text-pass' : word === 'Check by hand' ? 'text-warntext' : 'text-fail',
    sub: !verdict.passes
      ? failReason(verdict, standard)
      : purification.kind === 'ratio'
        ? `Give ${purification.percent} of dividends to charity`
        : `Under ${verdict.methodology}`,
  }

  const last = prices[prices.length - 1]?.close ?? null
  const price = stats?.price ?? last
  const day =
    price !== null && stats?.previous_close != null
      ? pointChange([{ time: 0, value: price }], stats.previous_close)
      : null

  const estimate = stats === null ? undefined : fairValues(stats)[0]
  const signals = summarise(yearSignals(stats, prices, verdict))

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <Tile
        onGo={onGo}
        to="sieve"
        label="Halal"
        main={halal.main}
        mainClass={halal.mainClass}
        sub={halal.sub}
      />
      <Tile
        onGo={onGo}
        to="price-now"
        label="Price"
        main={price === null ? 'None' : priceText(price)}
        sub={
          day === null ? (
            (stats?.currency ?? 'Latest close')
          ) : (
            <span className={day.change < 0 ? 'text-fail' : 'text-pass'}>
              {changeText(day.change, '1D')}
            </span>
          )
        }
      />
      <Tile
        onGo={onGo}
        to="value"
        label={estimate?.name ?? 'Fair value'}
        main={estimate === undefined ? 'No estimate' : priceText(estimate.value)}
        sub={
          estimate === undefined || price === null
            ? 'Not enough figures yet'
            : gapText(gap(price, estimate.value))
        }
      />
      <Tile
        onGo={onGo}
        to="signals"
        label="Signals, about a year"
        main={signals.headline.replace(/\.$/, '')}
        mainClass={
          signals.good > signals.warning
            ? 'text-pass'
            : signals.warning > signals.good
              ? 'text-warntext'
              : 'text-ink'
        }
        sub={`${signals.good} good, ${signals.neutral} neutral, ${signals.warning} ${
          signals.warning === 1 ? 'warning' : 'warnings'
        }`}
      />
    </div>
  )
}
