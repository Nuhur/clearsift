import { Link } from 'react-router'
import { alternatives } from '../lib/alternatives'
import { discoverRows } from '../lib/discover'
import { industryWords } from '../lib/headline'
import type { StandardName } from '../lib/standards'
import { useDiscover } from '../useDiscover'
import { PANEL, PANEL_TITLE } from './Block'
import { TickerMark } from './TickerMark'

/** When a stock fails, a few similar ones that pass, from the Discover list. */
export function AlternativesPanel({
  ticker,
  standard,
}: {
  ticker: string
  standard: StandardName
}) {
  const { data } = useDiscover(standard)
  const rows = discoverRows(data?.results ?? [], standard)
  const picks = alternatives(ticker, rows)
  const self = rows.find((row) => row.ticker === ticker)
  if (picks.length === 0) return null
  const same = self?.industry ? industryWords(self.industry) : null
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="alternatives">
      <h2 id="alternatives" className={PANEL_TITLE}>
        Halal alternatives
      </h2>
      <p className="mt-1 text-muted">
        {self?.isFund
          ? 'Funds that pass, closest in size first.'
          : `Companies that pass ${same ? `in ${same} or the same sector` : 'in the same sector'}, closest in size first. Similar business, not the same investment.`}
      </p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {picks.map((row) => (
          <li key={row.ticker}>
            <Link
              to={`/stock/${encodeURIComponent(row.ticker)}`}
              className="flex min-h-16 items-center gap-3 rounded-xl border border-line bg-paper p-3 hover:border-line3"
            >
              <TickerMark ticker={row.ticker} sector={row.sector} size="sm" />
              <span className="min-w-0">
                <span className="block font-extrabold text-ink">{row.ticker}</span>
                <span className="block truncate text-sm text-muted">{row.name}</span>
              </span>
              <span className="ml-auto shrink-0 text-sm font-bold text-pass">Passes</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
