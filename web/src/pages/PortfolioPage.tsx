import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  type ApiError,
  type HoldingOut,
  type PortfolioOut,
  type PurificationDueOut,
  type SetupOut,
  getPortfolio,
  getSetup,
} from '../api'
import { ConnectT212, DisconnectButton } from '../components/ConnectT212'
import { ApiErrorBox } from '../components/ApiView'
import { Block, HEADLINE, PANEL, PANEL_TITLE } from '../components/Block'
import { SummaryStrip } from '../components/SummaryStrip'
import { Switch } from '../components/Switch'
import { TickerMark } from '../components/TickerMark'
import {
  type HoldingView,
  holdingValue,
  holdingView,
  holdingWeights,
  isMissingKey,
  moneyText,
  portfolioHeadline,
  purificationLines,
} from '../lib/portfolio'
import type { StatusWord } from '../status'
import { IS_STATIC } from '../demo'
import { useApi } from '../useApi'
import { usePageTitle } from '../usePageTitle'

const WORD_STYLES: Record<StatusWord, string> = {
  Passes: 'text-pass',
  'Check by hand': 'text-warntext',
  Fails: 'text-fail',
  "Couldn't be read": 'text-body',
}

const MARKS: Record<StatusWord, { mark: string; style: string }> = {
  Passes: { mark: '✓', style: 'bg-passbg text-pass' },
  'Check by hand': { mark: '?', style: 'bg-warnbg text-warntext' },
  Fails: { mark: '✕', style: 'bg-failbg text-fail' },
  "Couldn't be read": { mark: '–', style: 'bg-track text-body' },
}

const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

/** Your Trading 212 holdings, each screened, with amounts hidden until you ask for them. */
export function PortfolioPage() {
  usePageTitle('Portfolio')
  // off every time the page opens, so a screenshot never gives the amounts away by accident
  const [showAmounts, setShowAmounts] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const load = useCallback(
    // compare, so each row can reuse the screener's wording for why it passed or failed
    (signal: AbortSignal) => getPortfolio({ compare: true, showValues: showAmounts }, signal),
    [showAmounts],
  )
  const state = useApi(`portfolio|${showAmounts}|${attempt}`, load)
  const checkAgain = () => setAttempt((n) => n + 1)

  return (
    <>
      {state.state === 'loading' && <Loading />}
      {state.state === 'error' && <Failed error={state.error} onRetry={checkAgain} />}
      {state.state === 'done' && (
        <Result
          key={attempt}
          portfolio={state.data}
          showAmounts={showAmounts}
          onShowAmounts={setShowAmounts}
          onCheckAgain={checkAgain}
        />
      )}
    </>
  )
}

function Result({
  portfolio,
  showAmounts,
  onShowAmounts,
  onCheckAgain,
}: {
  portfolio: PortfolioOut
  showAmounts: boolean
  onShowAmounts: (show: boolean) => void
  onCheckAgain: () => void
}) {
  // when this result arrived, so the page can say how fresh it is
  const [readAt] = useState(() => new Date())
  const views = portfolio.holdings.map(holdingView)
  const words = views.map((v) => v.word)
  const look = views.filter((v) => v.word !== 'Passes')
  const weights = showAmounts ? holdingWeights(portfolio.holdings) : null
  const purify = purificationLines(portfolio.holdings)
  const hasFunds = views.some((v) => v.kind === 'Fund')
  const [setup, setSetup] = useState<SetupOut | null>(null)
  useEffect(() => {
    if (IS_STATIC) return
    const controller = new AbortController()
    getSetup(controller.signal).then(setSetup, () => {
      // not knowing which account it is just leaves the label off
    })
    return () => controller.abort()
  }, [])

  return (
    <>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <h1 className={HEADLINE}>{portfolioHeadline(words)}</h1>
          <p className="mt-4 text-lg text-muted">
            {IS_STATIC
              ? 'A made-up sample account. Run Clearsift yourself to read your own Trading 212 holdings.'
              : `Read from your ${setup?.env === 'demo' ? 'Trading 212 practice' : 'Trading 212'} account at ${TIME.format(readAt)}. Clearsift can read it but never trade.`}
          </p>
          {setup?.can_change && setup.connected && (
            <div className="mt-2">
              <DisconnectButton onDone={onCheckAgain} />
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <div className="rounded-full border border-line bg-surface px-4">
            <Switch label="Show amounts" checked={showAmounts} onChange={onShowAmounts} />
          </div>
          <button
            type="button"
            onClick={onCheckAgain}
            className="min-h-11 rounded-full bg-action px-5 font-bold text-white hover:brightness-110"
          >
            Check again
          </button>
        </div>
      </div>

      {views.length > 0 && (
        <div className="mt-10">
          <SummaryStrip words={words} />
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section aria-labelledby="holdings" className={`${PANEL} overflow-hidden`}>
          <div className="flex items-baseline justify-between gap-4 px-5 pt-5 pb-3 sm:px-6">
            <h2 id="holdings" className={PANEL_TITLE}>
              Holdings
            </h2>
            <p className="text-sm text-muted">
              {views.length} {views.length === 1 ? 'position' : 'positions'}
            </p>
          </div>
          {views.length === 0 ? (
            <p className="px-5 pb-6 sm:px-6">
              There are no open positions in this account. Buy something in Trading 212 and press
              Check again.
            </p>
          ) : (
            <ul className="divide-y divide-line2 border-t border-line2">
              {portfolio.holdings.map((holding, index) => (
                <HoldingRow
                  key={views[index].key}
                  view={views[index]}
                  holding={holding}
                  showAmounts={showAmounts}
                  weight={weights?.get(holding.t212_ticker) ?? null}
                />
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="look" className={`${PANEL} p-5 sm:p-6`}>
            <h2 id="look" className={PANEL_TITLE}>
              Needs a look
            </h2>
            {look.length === 0 ? (
              <p className="mt-2">Nothing right now. Everything you hold gets through.</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {look.map((view) => (
                  <li key={view.key} className="flex gap-3">
                    <Mark word={view.word} />
                    <div className="min-w-0">
                      <p className="font-bold text-ink">
                        {view.ticker}{' '}
                        <span className={`font-bold ${WORD_STYLES[view.word]}`}>
                          {view.word.toLowerCase()}
                        </span>
                      </p>
                      <p className="text-sm">{view.reason}.</p>
                      {view.to !== null && (
                        <Link
                          to={view.to}
                          className="text-sm font-bold text-lapis underline-offset-4 hover:underline"
                        >
                          See the full screen
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="purifying" className={`${PANEL} p-5 sm:p-6`}>
            <h2 id="purifying" className={PANEL_TITLE}>
              Purifying dividends
            </h2>
            {purify.length > 0 ? (
              <>
                <p className="mt-2">Give to charity from each dividend, always rounded up:</p>
                <ul className="mt-3 space-y-2">
                  {purify.map((line) => {
                    const [percent, ...rest] = line.split(' ')
                    return (
                      <li key={line} className="flex items-baseline gap-2">
                        <span className="text-lg font-extrabold text-ink">{percent}</span>
                        <span>{rest.join(' ')}</span>
                      </li>
                    )
                  })}
                </ul>
              </>
            ) : (
              !hasFunds && (
                <p className="mt-2">No stock you hold has a purification figure to show.</p>
              )
            )}
            {purify.length > 0 && (
              <DueTotal due={portfolio.purification ?? null} showAmounts={showAmounts} />
            )}
            {hasFunds && (
              <p className="mt-3 text-sm text-muted">
                Funds usually purify their own income. Check each fund's annual report to be sure.
              </p>
            )}
          </section>
        </div>
      </div>

      {IS_STATIC && (
        <section aria-labelledby="own" className="mt-14">
          <h2 id="own" className="text-2xl font-extrabold tracking-[-0.02em] text-ink">
            Check your own Trading 212 account
          </h2>
          <p className="mt-2 max-w-2xl text-muted">
            It takes a read-only key from Trading 212, which can see your holdings but can't trade
            or move money.
          </p>
          <div className="mt-6">
            <ConnectT212 onConnected={onCheckAgain} />
          </div>
        </section>
      )}
    </>
  )
}

function DueTotal({ due, showAmounts }: { due: PurificationDueOut | null; showAmounts: boolean }) {
  if (!showAmounts) {
    return (
      <p className="mt-4 border-t border-line2 pt-4 text-sm text-muted">
        Turn on Show amounts to add up what to give from the dividends you've had in the last year.
      </p>
    )
  }
  if (due === null) {
    return (
      <p className="mt-4 border-t border-line2 pt-4 text-sm text-muted">
        Trading 212 didn't send the dividend history, so there's no total. Check the key can read
        History.
      </p>
    )
  }
  const since = new Date(`${due.since}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return (
    <div className="mt-4 border-t border-line2 pt-4">
      {due.lines.length === 0 ? (
        <p>No dividends from these since {since}, so nothing to give yet.</p>
      ) : (
        <>
          <p className="text-sm text-muted">From dividends paid since {since}</p>
          {due.total !== null ? (
            <p className="mt-1 text-3xl font-extrabold tracking-[-0.02em] text-ink">
              Give {moneyText(due.total, due.currency ?? '')}
            </p>
          ) : (
            <p className="mt-1 font-bold text-ink">
              They came in more than one currency, so here they are one by one.
            </p>
          )}
          <ul className="mt-3 space-y-1 text-sm">
            {due.lines.map((line) => (
              <li key={line.ticker} className="flex justify-between gap-4">
                <span>
                  {line.ticker.replace(/_.*$/, '')}, from{' '}
                  {moneyText(line.received, due.currency ?? '')}
                </span>
                <span className="font-bold text-ink">
                  {moneyText(line.give, due.currency ?? '')}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {due.left_out > 0 && (
        <p className="mt-3 text-sm text-muted">
          {due.left_out} {due.left_out === 1 ? 'payment is' : 'payments are'} from stocks you no
          longer hold, so work those out by hand.
        </p>
      )}
    </div>
  )
}

function HoldingRow({
  view,
  holding,
  showAmounts,
  weight,
}: {
  view: HoldingView
  holding: HoldingOut
  showAmounts: boolean
  weight: number | null
}) {
  const value = showAmounts ? holdingValue(holding) : null
  const body = (
    <>
      <TickerMark ticker={view.ticker} sector={view.sector} size="sm" />
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-extrabold text-ink">
          {view.ticker}
          <span className="rounded bg-track px-1.5 py-px text-xs font-bold text-muted">
            {view.kind}
          </span>
        </p>
        <p className="truncate text-sm text-muted">{view.name}</p>
      </div>
      {showAmounts && (
        <div className="text-right text-sm">
          <p className="font-bold text-ink">
            {value === null ? 'Unknown' : moneyText(value.amount, value.currency)}
          </p>
          {weight !== null && <p className="text-muted">{(weight * 100).toFixed(1)}%</p>}
        </div>
      )}
      <div className="col-span-full min-w-0 sm:col-span-1 sm:text-right">
        <p className={`font-bold ${WORD_STYLES[view.word]}`}>{view.word}</p>
        <p className="text-sm text-muted sm:truncate">{view.reason}</p>
      </div>
    </>
  )
  const grid = `grid items-center gap-x-4 gap-y-2 px-5 py-4 sm:px-6 ${
    showAmounts
      ? 'grid-cols-[2.25rem_minmax(0,1fr)_auto] sm:grid-cols-[2.25rem_minmax(0,1fr)_9rem_14rem]'
      : 'grid-cols-[2.25rem_minmax(0,1fr)] sm:grid-cols-[2.25rem_minmax(0,1fr)_16rem]'
  }`
  return (
    <li>
      {view.to === null ? (
        <div className={grid}>{body}</div>
      ) : (
        <Link to={view.to} className={`${grid} hover:bg-paper`}>
          {body}
        </Link>
      )}
    </li>
  )
}

function Mark({ word }: { word: StatusWord }) {
  const { mark, style } = MARKS[word]
  return (
    <span
      aria-hidden="true"
      className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${style}`}
    >
      {mark}
    </span>
  )
}

function Loading() {
  return (
    <div aria-hidden="true">
      <p role="status" className="sr-only">
        Reading your Trading 212 account
      </p>
      <Block className="h-11 w-[min(36rem,80vw)] sm:h-16" />
      <Block className="mt-5 h-5 w-[min(30rem,70vw)]" />
      <Block className="mt-12 h-2.5 w-full rounded-full" />
      <div className="mt-10 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className={`${PANEL} space-y-5 p-6`}>
          {[0, 1, 2, 3].map((row) => (
            <Block key={row} className="h-10 w-full" />
          ))}
        </div>
        <div className="space-y-6">
          <Block className="h-40 w-full rounded-2xl" />
          <Block className="h-32 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  )
}

function Failed({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const refused = /rejected the API key|isn't allowed to read/.test(error.message)
  if (isMissingKey(error.message) || (refused && !IS_STATIC)) {
    return (
      <SetUp
        onConnected={onRetry}
        problem={
          refused
            ? 'Trading 212 stopped accepting the saved key. Make a new one and paste it in.'
            : undefined
        }
      />
    )
  }
  return (
    <>
      <h1 className={HEADLINE}>Your portfolio</h1>
      <div className="mt-10">
        <ApiErrorBox error={error} onRetry={onRetry} />
      </div>
    </>
  )
}

function SetUp({ onConnected, problem }: { onConnected: () => void; problem?: string }) {
  return (
    <>
      <h1 className={HEADLINE}>Connect Trading 212.</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">
        Clearsift needs a read-only API key to see what you hold. It takes about two minutes, and it
        can never place orders or move money.
      </p>
      <div className="mt-10">
        <ConnectT212 onConnected={onConnected} problem={problem} />
      </div>
      <p className="mt-6">
        <Link to="/" className="font-bold text-lapis underline-offset-4 hover:underline">
          Or check any stock without an account
        </Link>
      </p>
    </>
  )
}
