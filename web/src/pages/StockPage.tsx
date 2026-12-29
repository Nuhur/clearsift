import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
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
import { AlternativesPanel } from '../components/AlternativesPanel'
import { FinancialsPanel } from '../components/FinancialsPanel'
import { KeyFigures } from '../components/KeyFigures'
import { ReportsPanel } from '../components/ReportsPanel'
import { StarButton } from '../components/StarButton'
import { IS_STATIC } from '../demo'
import { reportLinks, requestUrl } from '../lib/links'
import { sectorOf } from '../lib/sectors'
import { aboutLine, headline } from '../lib/headline'
import { rememberTicker } from '../lib/palette'
import { STANDARDS, chosenStandard, otherStandardLines, parseStandard } from '../lib/standards'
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
        to="/"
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
        Discover
      </Link>
      {state.state === 'loading' && <Loading ticker={ticker} />}
      {state.state === 'error' && (
        <Failed ticker={ticker} error={state.error} onRetry={() => setAttempt((n) => n + 1)} />
      )}
      {data !== null && <Result data={data} />}
    </>
  )
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'financials', label: 'Financials' },
  { id: 'news', label: 'News' },
  { id: 'halal', label: 'Halal details' },
] as const

type Tab = (typeof TABS)[number]['id']

// which tab each section the tiles at the top point to lives on
const SECTION_TABS: Record<string, Tab> = {
  sieve: 'halal',
  'price-now': 'overview',
  value: 'overview',
  signals: 'overview',
}

function parseTab(text: string | null): Tab {
  return TABS.find((tab) => tab.id === text)?.id ?? 'overview'
}

function Result({ data }: { data: StockDetailOut }) {
  const { verdict } = data
  const [params, setParams] = useSearchParams()
  const tab = parseTab(params.get('tab'))
  const [scrollTo, setScrollTo] = useState<string | null>(null)
  const standard = chosenStandard(verdict)

  useEffect(() => {
    if (scrollTo === null) return
    // wait a frame so the new tab is on the page before scrolling to it
    const frame = requestAnimationFrame(() => {
      document.getElementById(scrollTo)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setScrollTo(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [scrollTo, tab])

  const show = (next: Tab, section: string | null = null) => {
    setParams(
      (current) => {
        if (next === 'overview') current.delete('tab')
        else current.set('tab', next)
        return current
      },
      // replace, so the back button leaves the page instead of flicking through tabs
      { replace: true },
    )
    if (section !== null) setScrollTo(section)
  }

  if (standard === null) {
    // the API always includes the chosen standard, but don't trust that blindly
    const error = new ApiError(
      'Clearsift sent back a result without the chosen standard',
      'Check the terminal running clearsift serve.',
    )
    return <Failed ticker={data.ticker} error={error} />
  }
  const others = otherStandardLines(verdict)
  const stats = data.stats ?? null
  const reports = reportLinks({
    ticker: data.ticker,
    name: verdict.details.name,
    isFund: verdict.details.is_fund,
    filings: data.filings ?? [],
    website: stats?.website,
    irWebsite: stats?.ir_website,
  })
  const standardName = parseStandard(verdict.methodology) ?? STANDARDS[0]
  return (
    <>
      <Top>
        <div className="flex items-center gap-4">
          <TickerMark ticker={data.ticker} sector={sectorOf(verdict.details)} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold text-ink">{data.ticker}</p>
            {verdict.details.name !== data.ticker && (
              <p className="text-muted">{aboutLine(verdict.details)}</p>
            )}
          </div>
          <StarButton ticker={data.ticker} withText />
        </div>
        <h1 className={`mt-3 ${HEADLINE}`}>{headline(data.ticker, verdict, standard)}</h1>
      </Top>
      <div className="mt-8">
        <AtAGlance
          verdict={verdict}
          standard={standard}
          stats={stats}
          prices={data.prices}
          onGo={(id) => show(SECTION_TABS[id] ?? 'overview', id)}
        />
      </div>
      {!verdict.passes && (
        <div className="mt-6">
          <AlternativesPanel ticker={data.ticker} standard={standardName} />
        </div>
      )}
      <Tabs current={tab} onChange={(next) => show(next)} />
      <div
        id={`panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="mt-6 space-y-6"
      >
        {tab === 'overview' && (
          <>
            <Columns>
              <PricePanel
                prices={data.prices}
                intraday={data.intraday ?? []}
                previousClose={stats?.previous_close ?? null}
              />
              {stats ? <ValuePanel stats={stats} /> : <PurificationPanel verdict={verdict} />}
            </Columns>
            <Columns>
              {(stats || data.prices.length > 0) && (
                <SignalsPanel stats={stats} prices={data.prices} verdict={verdict} />
              )}
              {stats && (
                <KeyFigures
                  stats={stats}
                  ticker={data.ticker}
                  name={verdict.details.name}
                  onMore={() => show('financials', 'years')}
                />
              )}
            </Columns>
          </>
        )}
        {tab === 'financials' && (
          <>
            {!verdict.details.is_fund && (
              <FinancialsPanel
                reports={reports}
                history={data.history ?? []}
                currency={stats?.financial_currency ?? stats?.currency ?? null}
              />
            )}
            {stats ? (
              <KeyStats stats={stats} />
            ) : (
              <p className="text-muted">Yahoo Finance has no figures for this one yet.</p>
            )}
          </>
        )}
        {tab === 'news' && (
          <div className="max-w-3xl">
            <NewsPanel news={data.news ?? []} ticker={data.ticker} />
          </div>
        )}
        {tab === 'halal' && (
          <Columns>
            {/* keyed so a new result mounts afresh and the dots slide in again */}
            <SievePanel
              key={`${data.ticker}-${standard.methodology}`}
              ticker={data.ticker}
              verdict={verdict}
              standard={standard}
              reports={reports}
            />
            <div className="space-y-6">
              <PurificationPanel verdict={verdict} />
              {others.length > 0 && (
                <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="others">
                  <h2 id="others" className={PANEL_TITLE}>
                    Other standards
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Clearsift goes by {standard.methodology}. Some scholars and Islamic funds use
                    these instead.
                  </p>
                  <ul className="mt-3 space-y-3">
                    {others.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
              )}
              <ReportsPanel links={reports} />
            </div>
          </Columns>
        )}
      </div>
    </>
  )
}

function Tabs({ current, onChange }: { current: Tab; onChange: (tab: Tab) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((tab) => tab.id === current)
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const next = (index + step + TABS.length) % TABS.length
    onChange(TABS[next].id)
    refs.current[next]?.focus()
  }
  return (
    // sticks under the header, so switching is always a thumb away on a phone
    <div className="sticky top-16 z-20 -mx-4 mt-8 border-b border-line bg-paper/90 px-4 backdrop-blur-md sm:mx-0 sm:px-0">
      <div
        role="tablist"
        aria-label="Sections"
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto"
      >
        {TABS.map((tab, index) => {
          const selected = tab.id === current
          return (
            <button
              key={tab.id}
              ref={(element) => {
                refs.current[index] = element
              }}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={`relative h-12 shrink-0 px-3 font-bold whitespace-nowrap sm:px-4 ${
                selected
                  ? 'text-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tab.id === 'halal' ? (
                <>
                  {/* the long label doesn't fit beside the others on a phone */}
                  <span className="sm:hidden">Halal</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </>
              ) : (
                tab.label
              )}
            </button>
          )
        })}
      </div>
    </div>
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
        <ApiErrorBox error={error} onRetry={error.status === 404 ? undefined : onRetry}>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {IS_STATIC && error.status === 404 && (
              <a
                href={requestUrl(ticker)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-lapis underline underline-offset-4"
              >
                Ask for {ticker} to be added
              </a>
            )}
            <Link to="/" className="font-bold text-lapis underline underline-offset-4">
              Back to Discover
            </Link>
          </div>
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
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      {children}
    </div>
  )
}
