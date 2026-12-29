import type { YearOut } from '../api'
import { type FigureChart, debtLine, figureCharts } from '../lib/financials'
import { bigMoneyText } from '../lib/valuation'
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
}: {
  history: YearOut[]
  currency: string | null
}) {
  const charts = figureCharts(history)
  const debt = debtLine(history)
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="years">
      <h2 id="years" className={PANEL_TITLE}>
        The last few years
      </h2>
      {charts.length === 0 ? (
        <p className="mt-1 text-muted">
          Yahoo Finance has no yearly figures for this one, so there's nothing to chart.
        </p>
      ) : (
        <>
          <p className="mt-1 text-muted">
            From the annual reports{currency ? `, in ${currency}` : ''}. Steady growth in sales and
            profit, with debt that isn't climbing faster, is what most long-term investors look for.
          </p>
          {debt !== null && <p className="mt-2 font-medium text-ink">{debt}</p>}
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
