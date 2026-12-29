import type { YearOut } from '../api'
import { type FigureChart, debtLine, figureCharts } from '../lib/financials'
import { bigMoneyText } from '../lib/valuation'
import type { ReportLink } from '../lib/links'
import { PANEL, PANEL_TITLE } from './Block'

function Bars({ chart, currency }: { chart: FigureChart; currency: string | null }) {
  const biggest = Math.max(...chart.bars.map((bar) => Math.abs(bar.value)), 1)
  const tone = chart.key === 'total_debt' ? 'bg-line3' : 'bg-lapis'
  return (
    <figure className="min-w-0">
      <figcaption>
        <span className="font-bold text-ink">{chart.title}</span>
        {chart.summary !== null && (
          <span className="block text-sm text-muted">{chart.summary}</span>
        )}
      </figcaption>
      <ol
        className="mt-4 grid h-36 items-end gap-2"
        style={{ gridTemplateColumns: `repeat(${chart.bars.length}, minmax(0, 1fr))` }}
      >
        {chart.bars.map((bar) => {
          const height = Math.max((Math.abs(bar.value) / biggest) * 100, 2)
          const text = bigMoneyText(bar.value, null)
          return (
            <li
              key={bar.year}
              className="flex h-full min-w-0 flex-col items-center justify-end gap-1"
              aria-label={`${bar.year}: ${bar.value < 0 ? 'a loss of ' : ''}${bigMoneyText(Math.abs(bar.value), currency)}`}
            >
              <span className={`text-xs font-bold ${bar.value < 0 ? 'text-fail' : 'text-ink'}`}>
                {text}
              </span>
              <span
                className={`w-full max-w-12 rounded-t-md ${bar.value < 0 ? 'bg-fail' : tone}`}
                style={{ height: `${height}%` }}
              />
            </li>
          )
        })}
      </ol>
      <div
        aria-hidden="true"
        className="mt-1 grid gap-2 border-t border-line2 pt-1 text-center text-xs text-muted"
        style={{ gridTemplateColumns: `repeat(${chart.bars.length}, minmax(0, 1fr))` }}
      >
        {chart.bars.map((bar) => (
          <span key={bar.year}>{bar.year}</span>
        ))}
      </div>
    </figure>
  )
}

/** Sales, profit, debt and cash from the last few annual reports. */
export function FinancialsPanel({
  history,
  currency,
  reports,
}: {
  history: YearOut[]
  currency: string | null
  reports: ReportLink[]
}) {
  const charts = figureCharts(history)
  const debt = debtLine(history)
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="years">
      <h2 id="years" className={PANEL_TITLE}>
        The last few years
      </h2>
      {charts.length === 0 ? (
        <>
          <p className="mt-1 text-muted">
            Yahoo Finance has no yearly figures for this one, so there's nothing to chart. The
            company's own accounts are here:
          </p>
          <SourceLinks reports={reports} />
        </>
      ) : (
        <>
          <p className="mt-1 text-muted">
            From the annual reports{currency ? `, in ${currency}` : ''}. Steady growth in sales and
            profit, with debt that isn't climbing faster, is what most long-term investors look for.
          </p>
          {debt !== null && <p className="mt-2 font-medium text-ink">{debt}</p>}
          <SourceLinks reports={reports} />
          <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2">
            {charts.map((chart) => (
              <Bars key={chart.key} chart={chart} currency={currency} />
            ))}
          </div>
        </>
      )}
    </section>
  )
}

/** The company's real reports, one tap away from the charts drawn from them. */
function SourceLinks({ reports }: { reports: ReportLink[] }) {
  // the direct documents first, the search pages are on the Halal tab too
  const shown = reports.filter((link) => link.label !== 'Every filing on EDGAR').slice(0, 3)
  if (shown.length === 0) return null
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label="The company's own accounts">
      {shown.map((link) => (
        <li key={link.url}>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            title={link.detail}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper px-4 font-bold text-ink hover:border-line3"
          >
            {link.label}
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="size-3.5 text-muted"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 3h7v7M13 3 4 12" />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  )
}
