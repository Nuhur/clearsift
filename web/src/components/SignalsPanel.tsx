import { useState } from 'react'
import type { ComparisonOut, PricePointOut, StatsOut } from '../api'
import {
  type Horizon,
  type Lean,
  type Signal,
  monthSignals,
  summarise,
  yearSignals,
} from '../lib/signals'
import { PANEL, PANEL_TITLE } from './Block'

const LEANS: Record<Lean, { word: string; mark: string; style: string; text: string }> = {
  good: { word: 'Good sign', mark: '✓', style: 'bg-passbg text-pass', text: 'text-pass' },
  neutral: { word: 'Neutral', mark: '–', style: 'bg-track text-body', text: 'text-body' },
  warning: {
    word: 'Warning sign',
    mark: '!',
    style: 'bg-warnbg text-warntext',
    text: 'text-warntext',
  },
}

const HORIZONS: { value: Horizon; label: string; blurb: string }[] = [
  {
    value: 'year',
    label: 'About a year',
    blurb: 'For holding roughly 6 to 18 months: value, quality, growth, debt and the long trend.',
  },
  {
    value: 'months',
    label: 'Weeks to months',
    blurb: 'For shorter holds: the recent trend, momentum and how much it swings.',
  },
]

function Row({ signal }: { signal: Signal }) {
  const look = LEANS[signal.lean]
  return (
    <li className="flex gap-3 border-b border-line2 py-3">
      <span
        aria-hidden="true"
        className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${look.style}`}
      >
        {look.mark}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <p className="font-bold text-ink">{signal.name}</p>
          <p className={`text-sm font-bold ${look.text}`}>{look.word}</p>
        </div>
        <p className="text-sm font-bold text-body">{signal.value}</p>
        <p className="text-sm text-muted">{signal.why}</p>
      </div>
    </li>
  )
}

/** A quick read of the signs worth checking before buying, for two lengths of hold. */
export function SignalsPanel({
  stats,
  prices,
  verdict,
}: {
  stats: StatsOut | null
  prices: PricePointOut[]
  verdict: ComparisonOut
}) {
  const [horizon, setHorizon] = useState<Horizon>('year')
  const signals = horizon === 'year' ? yearSignals(stats, prices, verdict) : monthSignals(prices)
  const summary = summarise(signals)
  const chosen = HORIZONS.find((h) => h.value === horizon)!
  const top = (lean: Lean) =>
    signals
      .filter((s) => s.lean === lean)
      .slice(0, 2)
      .map((s) => s.name.toLowerCase())
  const strengths = top('good')
  const watch = top('warning')

  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="signals">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="signals" className={PANEL_TITLE}>
            Before you buy
          </h2>
          <p className="mt-1 text-sm text-muted">{chosen.blurb}</p>
        </div>
        <div
          role="radiogroup"
          aria-label="How long you'd hold it"
          className="inline-flex rounded-full bg-paper p-1"
        >
          {HORIZONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={option.value === horizon}
              onClick={() => setHorizon(option.value)}
              className={`h-9 rounded-full px-3 text-sm font-bold whitespace-nowrap ${
                option.value === horizon
                  ? 'bg-surface text-ink ring-1 ring-line'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 rounded-xl bg-paper p-4">
        <p className="text-2xl font-extrabold tracking-[-0.02em] text-ink">{summary.headline}</p>
        {signals.length > 0 && (
          <p className="mt-1">
            <span className="font-bold text-pass">{summary.good} good</span>
            {', '}
            <span className="font-bold text-body">{summary.neutral} neutral</span>
            {', '}
            <span className="font-bold text-warntext">
              {summary.warning} {summary.warning === 1 ? 'warning' : 'warnings'}
            </span>
          </p>
        )}
        {(strengths.length > 0 || watch.length > 0) && (
          <p className="mt-2 text-sm">
            {strengths.length > 0 && <>Strongest: {strengths.join(' and ')}. </>}
            {watch.length > 0 && <>Worth a closer look: {watch.join(' and ')}.</>}
          </p>
        )}
      </div>

      {signals.length > 0 && (
        <ul className="mt-3 grid gap-x-8 lg:grid-cols-2">
          {signals.map((signal) => (
            <Row key={signal.name} signal={signal} />
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">
        A summary of the numbers, not advice. It doesn't know your goals, your other holdings or
        what's in the news, and past moves don't promise future ones.
      </p>
    </section>
  )
}
