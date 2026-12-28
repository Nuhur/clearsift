import type { StatsOut } from '../api'
import { priceText } from '../lib/prices'
import {
  type FairValue,
  fairValues,
  gap,
  gapText,
  rangePosition,
  recommendationWords,
  statGroups,
  valuationSummary,
} from '../lib/valuation'
import { PANEL, PANEL_TITLE } from './Block'

/** A line from low to high with markers on it, for the 52-week range and analyst targets. */
function RangeLine({
  low,
  high,
  marks,
  label,
}: {
  low: number
  high: number
  marks: { at: number; className: string; title: string }[]
  label: string
}) {
  return (
    <div role="img" aria-label={label}>
      <div className="relative h-5">
        <div className="absolute inset-x-0 top-2 h-1 rounded-full bg-track" />
        {marks.map((mark) => {
          const position = rangePosition(mark.at, low, high)
          if (position === null) return null
          return (
            <span
              key={mark.title}
              title={mark.title}
              className={`absolute top-0.5 size-4 -translate-x-1/2 rounded-full ring-[3px] ring-surface ${mark.className}`}
              style={{ left: `${position * 100}%` }}
            />
          )
        })}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{priceText(low)}</span>
        <span>{priceText(high)}</span>
      </div>
    </div>
  )
}

function Estimate({ value, price }: { value: FairValue; price: number | null }) {
  return (
    <li className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-bold text-ink">{value.name}</p>
        <p className="text-2xl font-extrabold tracking-[-0.02em] text-ink">
          {priceText(value.value)}
        </p>
      </div>
      {price !== null && (
        <p className="text-sm font-bold text-lapis">{gapText(gap(price, value.value))}</p>
      )}
      {value.low !== undefined && value.high !== undefined && price !== null && (
        <RangeLine
          low={Math.min(value.low, price)}
          high={Math.max(value.high, price)}
          label={`Targets from ${priceText(value.low)} to ${priceText(value.high)}, average ${priceText(value.value)}, today ${priceText(price)}`}
          marks={[
            { at: value.value, className: 'bg-lapis', title: 'Average target' },
            { at: price, className: 'bg-ink', title: "Today's price" },
          ]}
        />
      )}
      <p className="text-sm text-muted">{value.note}</p>
    </li>
  )
}

/** Fair value estimates, the analysts' view and where the price sits in its year. */
export function ValuePanel({ stats }: { stats: StatsOut }) {
  const values = fairValues(stats)
  const summary = valuationSummary(stats.price, values)
  const view = recommendationWords(stats.recommendation)
  const year =
    stats.price !== null && stats.week52_low !== null && stats.week52_high !== null
      ? { price: stats.price, low: stats.week52_low, high: stats.week52_high }
      : null
  if (values.length === 0 && year === null && view === null) return null
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="value">
      <h2 id="value" className={PANEL_TITLE}>
        Fair value estimates
      </h2>
      {summary !== null && <p className="mt-1">{summary}</p>}
      {values.length > 0 && (
        <ul className="mt-5 space-y-6">
          {values.map((value) => (
            <Estimate key={value.name} value={value} price={stats.price} />
          ))}
        </ul>
      )}
      {view !== null && (
        <p className="mt-6 border-t border-line2 pt-4">
          Analysts' average view: <span className="font-bold text-ink">{view}</span>
          {stats.analysts !== null && (
            <span className="text-muted"> from {stats.analysts} analysts</span>
          )}
        </p>
      )}
      {year !== null && (
        <div className="mt-5 border-t border-line2 pt-4">
          <p className="mb-2 font-bold text-ink">Over the last 52 weeks</p>
          <RangeLine
            low={year.low}
            high={year.high}
            label={`52-week low ${priceText(year.low)}, high ${priceText(year.high)}, today ${priceText(year.price)}`}
            marks={[{ at: year.price, className: 'bg-ink', title: "Today's price" }]}
          />
        </div>
      )}
      <p className="mt-5 text-xs text-muted">
        Estimates, not advice. A price can stay far from any estimate for years.
      </p>
    </section>
  )
}

/** The usual numbers for judging a share, each with a line on what it means. */
export function KeyStats({ stats }: { stats: StatsOut }) {
  const groups = statGroups(stats)
  if (groups.length === 0) return null
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="stats">
      <h2 id="stats" className={PANEL_TITLE}>
        Key stats
      </h2>
      <div className="mt-4 space-y-6">
        {groups.map((group) => (
          <div key={group.title}>
            <h3 className="mb-3 text-sm font-bold text-muted">{group.title}</h3>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
              {group.rows.map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className="text-sm text-body">{row.label}</dt>
                  <dd className="text-xl font-extrabold tracking-[-0.01em] text-ink">
                    {row.value}
                  </dd>
                  <dd className="text-xs text-muted">{row.hint}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  )
}
