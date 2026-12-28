import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ApiError, type StockDetailOut, getStock } from '../api'
import { ApiErrorBox } from '../components/ApiView'
import { Block, HEADLINE, PANEL, PANEL_TITLE } from '../components/Block'
import { PricePanel } from '../components/PricePanel'
import { PurificationPanel } from '../components/PurificationPanel'
import { SievePanel } from '../components/SievePanel'
import { SignalsPanel } from '../components/SignalsPanel'
import { NewsPanel } from '../components/NewsPanel'
import { TickerMark } from '../components/TickerMark'
import { KeyStats, ValuePanel } from '../components/ValuePanel'
import { AtAGlance } from '../components/AtAGlance'
import { sectorOf } from '../lib/sectors'
import { aboutLine, headline } from '../lib/headline'
import { rememberTicker } from '../lib/palette'
import { chosenStandard, otherStandardLines, parseStandard } from '../lib/standards'
import { useApi } from '../useApi'
import { usePageTitle } from '../usePageTitle'

/** One stock's result under the picked standard, with its price, purification and the others. */
export function StockPage() {
  const ticker = (useParams().ticker ?? '').trim().toUpperCase()
  // old links can still ask for a standard, but the page itself doesn't offer the choice
  const [params] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const asked = parseStandard(params.get('standard'))
  const load = useCallback(
    (signal: AbortSignal) => getStock(ticker, { standard: asked ?? undefined }, signal),
    [ticker, asked],
  )
  const state = useApi(`${ticker}|${asked ?? ''}|${attempt}`, load)
  const data = state.state === 'done' ? state.data : null
  usePageTitle(ticker)

  useEffect(() => {
    // only stocks that actually loaded are worth offering again in the search box
    if (data !== null && !data.verdict.details.no_data) rememberTicker(data.ticker)
  }, [data])

  return (
    <>
      <Link
        to="/screener"
        className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-full pr-3 pl-1 text-sm font-bold text-muted hover:text-ink"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 3 5 8l5 5" />
        </svg>
        Screener
      </Link>
      {state.state === 'loading' && <Loading ticker={ticker} />}
      {state.state === 'error' && (
        <Failed ticker={ticker} error={state.error} onRetry={() => setAttempt((n) => n + 1)} />
      )}
      {data !== null && <Result data={data} />}
    </>
  )
}

function Result({ data }: { data: StockDetailOut }) {
  const { verdict } = data
  const standard = chosenStandard(verdict)
  if (standard === null) {
    // the API always includes the chosen standard, but don't trust that blindly
    const error = new ApiError(
      'Clearsift sent back a result without the chosen standard',
      'Check the terminal running clearsift serve.',
    )
    return <Failed ticker={data.ticker} error={error} />
  }
  const others = otherStandardLines(verdict)
  return (
    <>
      <Top>
        <div className="flex items-center gap-4">
          <TickerMark ticker={data.ticker} sector={sectorOf(verdict.details)} size="lg" />
          <div className="min-w-0">
            <p className="text-lg font-extrabold text-ink">{data.ticker}</p>
            {verdict.details.name !== data.ticker && (
              <p className="text-muted">{aboutLine(verdict.details)}</p>
            )}
          </div>
        </div>
        <h1 className={`mt-3 ${HEADLINE}`}>{headline(data.ticker, verdict, standard)}</h1>
      </Top>
      <div className="mt-8">
        <AtAGlance
          verdict={verdict}
          standard={standard}
          stats={data.stats ?? null}
          prices={data.prices}
        />
      </div>
      <div className="mt-6 space-y-6">
        <Columns>
          <PricePanel
            prices={data.prices}
            intraday={data.intraday ?? []}
            previousClose={data.stats?.previous_close ?? null}
          />
          {data.stats ? <ValuePanel stats={data.stats} /> : <PurificationPanel verdict={verdict} />}
        </Columns>
        <Columns>
          {(data.stats || data.prices.length > 0) && (
            <SignalsPanel stats={data.stats ?? null} prices={data.prices} verdict={verdict} />
          )}
          {data.news !== undefined && <NewsPanel news={data.news} ticker={data.ticker} />}
        </Columns>
        <Columns>
          {/* keyed so a new result mounts afresh and the dots slide in again */}
          <SievePanel
            key={`${data.ticker}-${standard.methodology}`}
            ticker={data.ticker}
            verdict={verdict}
            standard={standard}
          />
          <div className="space-y-6">
            {data.stats && <PurificationPanel verdict={verdict} />}
            {others.length > 0 && (
              <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="others">
                <h2 id="others" className={PANEL_TITLE}>
                  Other standards
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Clearsift goes by {standard.methodology}, set in config.yaml. Some scholars and
                  Islamic funds use these instead.
                </p>
                <ul className="mt-3 space-y-3">
                  {others.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </Columns>
        {data.stats && <KeyStats stats={data.stats} />}
      </div>
    </>
  )
}

function Loading({ ticker }: { ticker: string }) {
  return (
    <>
      <Top>
        <p role="status" className="sr-only">
          Loading {ticker}
        </p>
        {/* the same shapes as the real page, so nothing jumps when it lands */}
        <div aria-hidden="true">
          <Block className="h-6 w-64" />
          <Block className="mt-4 h-11 w-[min(40rem,80vw)] sm:h-16" />
        </div>
      </Top>
      <div aria-hidden="true">
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((tile) => (
            <Block key={tile} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <div className="mt-6">
          <Columns>
            <div className={`${PANEL} p-5 sm:p-7`}>
              <Block className="h-9 w-36" />
              <Block className="mt-3 h-4 w-44" />
              <Block className="mt-6 h-64 w-full sm:h-80" />
            </div>
            <Block className="h-96 w-full rounded-2xl" />
          </Columns>
        </div>
      </div>
    </>
  )
}

function Failed({
  ticker,
  error,
  onRetry,
}: {
  ticker: string
  error: ApiError
  onRetry?: () => void
}) {
  return (
    <>
      <Top>
        <h1 className={HEADLINE}>{ticker}</h1>
      </Top>
      <div className="mt-10">
        <ApiErrorBox error={error} onRetry={onRetry}>
          <Link to="/screener" className="font-bold text-lapis underline underline-offset-4">
            Back to the screener
          </Link>
        </ApiErrorBox>
      </div>
    </>
  )
}

function Top({ children }: { children: ReactNode }) {
  return <div className="mt-4 min-w-0">{children}</div>
}

function Columns({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      {children}
    </div>
  )
}
