import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ApiError, type StockDetailOut, getStock } from '../api'
import { ApiErrorBox } from '../components/ApiView'
import { Block, HEADLINE, PANEL, PANEL_TITLE } from '../components/Block'
import { PricePanel } from '../components/PricePanel'
import { PurificationPanel } from '../components/PurificationPanel'
import { SievePanel } from '../components/SievePanel'
import { StandardSwitch } from '../components/StandardSwitch'
import { aboutLine, headline } from '../lib/headline'
import { rememberTicker } from '../lib/palette'
import {
  type StandardName,
  chosenStandard,
  otherStandardLines,
  parseStandard,
} from '../lib/standards'
import { useApi } from '../useApi'
import { usePageTitle } from '../usePageTitle'

/** One stock's result under the picked standard, with its price, purification and the others. */
export function StockPage() {
  const ticker = (useParams().ticker ?? '').trim().toUpperCase()
  const [params, setParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const asked = parseStandard(params.get('standard'))
  const load = useCallback(
    (signal: AbortSignal) => getStock(ticker, { standard: asked ?? undefined }, signal),
    [ticker, asked],
  )
  const state = useApi(`${ticker}|${asked ?? ''}|${attempt}`, load)
  const data = state.state === 'done' ? state.data : null
  // with nothing in the URL the API picks the standard from config.yaml, so show that one
  const selected = asked ?? (data === null ? null : parseStandard(data.verdict.methodology))
  usePageTitle(ticker)

  useEffect(() => {
    // only stocks that actually loaded are worth offering again in the search box
    if (data !== null && !data.verdict.details.no_data) rememberTicker(data.ticker)
  }, [data])

  const pick = (standard: StandardName) => {
    // replace, so flicking between standards doesn't fill up the back button
    setParams(
      (current) => {
        current.set('standard', standard)
        return current
      },
      { replace: true },
    )
  }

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
      {state.state === 'loading' && <Loading ticker={ticker} selected={selected} onPick={pick} />}
      {state.state === 'error' && (
        <Failed
          ticker={ticker}
          error={state.error}
          selected={selected}
          onPick={pick}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      )}
      {data !== null && <Result data={data} selected={selected} onPick={pick} />}
    </>
  )
}

interface SwitchProps {
  selected: StandardName | null
  onPick: (standard: StandardName) => void
}

function Result({ data, selected, onPick }: { data: StockDetailOut } & SwitchProps) {
  const { verdict } = data
  const standard = chosenStandard(verdict)
  if (standard === null) {
    // the API always includes the chosen standard, but don't trust that blindly
    const error = new ApiError(
      'Clearsift sent back a result without the chosen standard',
      'Check the terminal running clearsift serve.',
    )
    return <Failed ticker={data.ticker} error={error} selected={selected} onPick={onPick} />
  }
  const others = otherStandardLines(verdict)
  return (
    <>
      <Top selected={selected} onPick={onPick}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="rounded-md bg-ink px-2 py-0.5 text-sm font-extrabold tracking-wide text-paper">
            {data.ticker}
          </span>
          {verdict.details.name !== data.ticker && (
            <span className="text-muted">{aboutLine(verdict.details)}</span>
          )}
        </div>
        <h1 className={`mt-3 ${HEADLINE}`}>{headline(data.ticker, verdict, standard)}</h1>
      </Top>
      <div className="mt-10 space-y-6">
        <PricePanel prices={data.prices} />
        <Columns>
          {/* keyed so a new result mounts afresh and the dots slide in again */}
          <SievePanel
            key={`${data.ticker}-${standard.methodology}`}
            ticker={data.ticker}
            verdict={verdict}
            standard={standard}
          />
          <div className="space-y-6">
            <PurificationPanel verdict={verdict} />
            {others.length > 0 && (
              <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="others">
                <h2 id="others" className={PANEL_TITLE}>
                  Under the other standards
                </h2>
                <ul className="mt-3 space-y-3">
                  {others.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </Columns>
      </div>
    </>
  )
}

function Loading({ ticker, selected, onPick }: { ticker: string } & SwitchProps) {
  return (
    <>
      <Top selected={selected} onPick={onPick}>
        <p role="status" className="sr-only">
          Loading {ticker}
        </p>
        {/* the same shapes as the real page, so nothing jumps when it lands */}
        <div aria-hidden="true">
          <Block className="h-6 w-64" />
          <Block className="mt-4 h-11 w-[min(40rem,80vw)] sm:h-16" />
        </div>
      </Top>
      <div aria-hidden="true" className="mt-10 space-y-6">
        <div className={`${PANEL} p-5 sm:p-7`}>
          <Block className="h-9 w-36" />
          <Block className="mt-3 h-4 w-44" />
          <Block className="mt-6 h-64 w-full sm:h-72" />
        </div>
        <Columns>
          <div className={`${PANEL} p-5 sm:p-7`}>
            <Block className="h-6 w-72 max-w-full" />
            <Block className="mt-3 h-4 w-full max-w-md" />
            <div className="mt-8 space-y-7">
              {[0, 1, 2, 3].map((row) => (
                <Block key={row} className="h-8 w-full" />
              ))}
            </div>
          </div>
          <div className="space-y-6">
            <Block className="h-48 w-full rounded-2xl" />
            <Block className="h-36 w-full rounded-2xl" />
          </div>
        </Columns>
      </div>
    </>
  )
}

function Failed({
  ticker,
  error,
  selected,
  onPick,
  onRetry,
}: { ticker: string; error: ApiError; onRetry?: () => void } & SwitchProps) {
  return (
    <>
      <Top selected={selected} onPick={onPick}>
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

function Top({ selected, onPick, children }: SwitchProps & { children: ReactNode }) {
  return (
    <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">{children}</div>
      <StandardSwitch value={selected} onChange={onPick} />
    </div>
  )
}

function Columns({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      {children}
    </div>
  )
}
