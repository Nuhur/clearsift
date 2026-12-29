import { useMemo } from 'react'
import type { StatsOut } from '../api'
import { earningsEvent, earningsText } from '../lib/calendar'
import { keyFigures } from '../lib/valuation'
import { PANEL, PANEL_TITLE } from './Block'

/** The handful of numbers worth a glance, plus when the next results are due. */
export function KeyFigures({
  stats,
  ticker,
  name,
  onMore,
}: {
  stats: StatsOut
  ticker: string
  name: string
  onMore: () => void
}) {
  const rows = keyFigures(stats)
  const next = stats.earnings_date ?? null
  if (rows.length === 0 && next === null) return null
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="figures">
      <h2 id="figures" className={PANEL_TITLE}>
        Key figures
      </h2>
      <dl className="mt-4 space-y-4">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4">
            <div className="min-w-0">
              <dt className="font-bold text-ink">{row.label}</dt>
              <dd className="text-sm text-muted">{row.hint}</dd>
            </div>
            <dd className="shrink-0 text-xl font-extrabold tracking-[-0.01em] text-ink">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        onClick={onMore}
        className="mt-4 min-h-11 font-bold text-lapis underline underline-offset-4"
      >
        Every figure, with charts
      </button>
      {next !== null && <NextResults day={next} ticker={ticker} name={name} />}
    </section>
  )
}

function NextResults({ day, ticker, name }: { day: string; ticker: string; name: string }) {
  const { date, away } = earningsText(day, new Date())
  // a file made in the browser, so nothing is sent anywhere to add it to a calendar
  const href = useMemo(() => {
    const text = earningsEvent(ticker, name, day, new Date())
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(text)}`
  }, [day, ticker, name])
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line2 pt-4">
      <div>
        <p className="font-bold text-ink">
          Next results {date}, {away}
        </p>
        <p className="text-sm text-muted">
          New figures can change the halal result, so check it again after.
        </p>
      </div>
      <a
        href={href}
        download={`${ticker}-results.ics`}
        className="inline-flex min-h-11 items-center rounded-full border border-line px-4 font-bold text-ink hover:border-line3"
      >
        Add to calendar
      </a>
    </div>
  )
}
