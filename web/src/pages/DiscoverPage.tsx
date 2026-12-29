import { type FormEvent, type KeyboardEvent, type ReactNode, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { ChangesOut, DiscoverOut } from '../api'
import { ApiErrorBox } from '../components/ApiView'
import { Block, HEADLINE, PANEL } from '../components/Block'
import { SearchIcon } from '../components/CommandPalette'
import { RatioBar } from '../components/RatioBar'
import { SummaryStrip } from '../components/SummaryStrip'
import { SectorBadge, TickerMark } from '../components/TickerMark'
import { Switch } from '../components/Switch'
import {
  type DiscoverRow,
  discoverHeadline,
  discoverRows,
  getsThrough,
  industryCounts,
  sectorGroups,
} from '../lib/discover'
import { industryWords } from '../lib/headline'
import { typedTicker } from '../lib/palette'
import { type Suggestion, suggestions } from '../lib/search'
import { SuggestionList } from '../components/SuggestionList'
import { IS_STATIC } from '../demo'
import { useDiscover } from '../useDiscover'
import { ratioName, valuePercent } from '../lib/ratios'
import { STANDARDS, type StandardName, parseStandard } from '../lib/standards'
import type { StatusWord } from '../status'
import { usePageTitle } from '../usePageTitle'

const WORD_STYLES: Record<StatusWord, string> = {
  Passes: 'text-pass',
  'Check by hand': 'text-warntext',
  Fails: 'text-fail',
  "Couldn't be read": 'text-body',
}

/** The home page: popular stocks and funds that get through, grouped by sector. */
export function DiscoverPage() {
  usePageTitle('Discover')
  const [params, setParams] = useSearchParams()
  const [attempt, setAttempt] = useState(0)
  const asked = parseStandard(params.get('standard'))
  const sector = params.get('sector')
  const industry = params.get('industry')
  const showAll = params.get('all') === '1'
  const etfs = params.get('kind') === 'etfs'
  const { data, error } = useDiscover(asked, attempt)

  const results = data?.results ?? []
  const first = results.find((r) => r.kind === 'comparison')
  // with nothing in the URL the server used config.yaml's standard, so show that one
  const viewing: StandardName =
    asked ??
    (first?.kind === 'comparison' ? parseStandard(first.methodology) : null) ??
    STANDARDS[0]
  const everything = discoverRows(results, viewing)
  const rows = everything.filter((row) => row.isFund === etfs)
  const shown = rows
    .filter((row) => showAll || getsThrough(row))
    // approved halal funds first, so the ETF list leads with the safest picks
    .sort((a, b) => (etfs ? Number(b.approvedFund) - Number(a.approvedFund) : 0))
  const groups = sectorGroups(shown)
  const inSector = sector === null ? shown : shown.filter((row) => row.sector === sector)
  const industries = sector === null ? [] : industryCounts(inSector)
  const listed = industry === null ? inSector : inSector.filter((row) => row.industry === industry)

  // replace, so clicking through filters doesn't fill up the back button
  const set = (changes: Record<string, string | null>) => {
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) current.delete(key)
          else current.set(key, value)
        }
        return current
      },
      { replace: true },
    )
  }

  if (error !== null && data === null) {
    return (
      <>
        <h1 className={HEADLINE}>Discover</h1>
        <div className="mt-10">
          <ApiErrorBox error={error} onRetry={() => setAttempt((n) => n + 1)} />
        </div>
      </>
    )
  }

  const running = data === null || data.state === 'running'
  return (
    <>
      <KindSwitch
        etfs={etfs}
        onChange={(next) => set({ kind: next ? 'etfs' : null, sector: null, industry: null })}
      />
      <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          {data === null || rows.length === 0 ? (
            <div aria-hidden="true">
              <Block className="h-11 w-[min(38rem,80vw)] sm:h-16" />
              <Block className="mt-3 h-11 w-[min(24rem,60vw)] sm:h-16" />
            </div>
          ) : (
            <h1 className={HEADLINE}>
              {discoverHeadline(rows, etfs ? 'Islamic and halal ETFs' : 'well-known stocks')}
            </h1>
          )}
          <p className="mt-4 text-lg text-muted">
            Screened against {viewing.toUpperCase()} with figures from Yahoo Finance.{' '}
            {etfs
              ? 'Funds that only hold screened companies are the easiest way to stay halal without checking each stock yourself. Approved ones come first.'
              : showAll
                ? 'Everything is listed, including the ones that fail.'
                : 'Only the ones that get through are listed. Search any company to see why the rest don’t.'}
          </p>
        </div>
      </div>

      <TickerSearch rows={everything} />

      {!etfs && data?.changes && <WhatChanged changes={data.changes} rows={everything} />}

      {running && <Progress data={data} />}

      {rows.length > 0 && (
        <div className="mt-8">
          <SummaryStrip words={rows.map((r) => r.word)} />
        </div>
      )}

      {rows.length > 0 && !etfs && (
        <div className="mt-10 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Sector"
              className="-mx-4 flex w-[calc(100%+2rem)] min-w-0 gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0"
            >
              <Chip active={sector === null} onClick={() => set({ sector: null, industry: null })}>
                All <Count>{shown.length}</Count>
              </Chip>
              {groups.map((group) => (
                <Chip
                  key={group.sector}
                  active={sector === group.sector}
                  onClick={() => set({ sector: group.sector, industry: null })}
                >
                  <SectorBadge sector={group.sector} size="sm" />
                  {group.sector} <Count>{group.rows.length}</Count>
                </Chip>
              ))}
            </div>
            <Switch
              label="Show the ones that fail"
              checked={showAll}
              onChange={(all) => set({ all: all ? '1' : null })}
            />
          </div>
          {industries.length > 1 && (
            <div role="group" aria-label="Industry" className="flex flex-wrap gap-2">
              <Chip small active={industry === null} onClick={() => set({ industry: null })}>
                Every industry
              </Chip>
              {industries.map(({ industry: name, count }) => (
                <Chip
                  small
                  key={name}
                  active={industry === name}
                  onClick={() => set({ industry: name })}
                >
                  {industryWords(name)} <Count>{count}</Count>
                </Chip>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-8 space-y-12">
        {sectorGroups(listed).map((group) => (
          <SectorSection
            key={group.sector}
            sector={group.sector}
            rows={group.rows}
            // with one sector picked there's room for more before asking
            pageSize={sector === null ? 9 : 36}
          />
        ))}
        {etfs && rows.length > 0 && (
          <Switch
            label="Show the ones that fail"
            checked={showAll}
            onChange={(all) => set({ all: all ? '1' : null })}
          />
        )}
        {data !== null && !running && listed.length === 0 && (
          <p className="text-muted">
            Nothing here gets through under {viewing.toUpperCase()}. Turn on “Show the ones that
            fail” to see why.
          </p>
        )}
      </div>
    </>
  )
}

function TickerSearch({ rows }: { rows: DiscoverRow[] }) {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const items = suggestions(text, rows, [], { anyTicker: !IS_STATIC, pages: false })
  const current = items[Math.min(active, items.length - 1)]
  const ticker = typedTicker(text)
  const pick = (item: Suggestion) => {
    setOpen(false)
    if (item.external) window.open(item.to, '_blank', 'noopener,noreferrer')
    else navigate(item.to)
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (current !== undefined) pick(current)
    else if (ticker !== null) navigate(`/stock/${encodeURIComponent(ticker)}`)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (items.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => (index + step + items.length) % items.length)
    }
  }
  const showList = open && items.length > 0
  return (
    <form role="search" onSubmit={submit} className="relative mt-10">
      <div
        className={`${PANEL} flex items-center gap-3 py-2 pr-2 pl-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lapis`}
      >
        <SearchIcon />
        <label htmlFor="discover-search" className="sr-only">
          Check any stock or fund by name or ticker
        </label>
        <input
          id="discover-search"
          role="combobox"
          aria-expanded={showList}
          aria-controls="discover-hits"
          aria-activedescendant={showList && current ? `discover-hits-${current.id}` : undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search a company, fund or ticker"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          className="h-12 min-w-0 flex-1 bg-transparent text-lg text-ink placeholder:text-muted focus:outline-none"
        />
        <button
          type="submit"
          disabled={ticker === null && items.length === 0}
          // the keyboard's search key does the same on a phone, so the box keeps the width
          className="hidden min-h-11 shrink-0 rounded-full bg-action px-5 font-bold text-white hover:brightness-110 disabled:opacity-50 sm:block"
        >
          Check it
        </button>
      </div>
      {showList && (
        <div
          className={`${PANEL} absolute inset-x-0 top-full z-20 mt-2 max-h-[min(30rem,70vh)] overflow-y-auto p-2 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.35)]`}
        >
          <SuggestionList
            id="discover-hits"
            label="Matching stocks and funds"
            items={items}
            active={current}
            onPick={pick}
            onHover={setActive}
          />
        </div>
      )}
    </form>
  )
}

function KindSwitch({ etfs, onChange }: { etfs: boolean; onChange: (etfs: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label="Show" className="inline-flex rounded-full bg-track p-1">
      {[
        { label: 'Stocks', value: false },
        { label: 'ETFs', value: true },
      ].map((option) => (
        <button
          key={option.label}
          type="button"
          role="radio"
          aria-checked={option.value === etfs}
          onClick={() => onChange(option.value)}
          className={`h-10 rounded-full px-5 font-bold ${
            option.value === etfs ? 'bg-surface text-ink' : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function WhatChanged({ changes, rows }: { changes: ChangesOut; rows: DiscoverRow[] }) {
  const byTicker = new Map(rows.map((row) => [row.ticker, row]))
  const since = new Date(`${changes.since}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  const none = changes.started.length === 0 && changes.stopped.length === 0
  return (
    <section aria-labelledby="changed" className={`${PANEL} mt-6 p-5`}>
      <h2 id="changed" className="font-extrabold text-ink">
        What changed since {since}
      </h2>
      {none ? (
        <p className="mt-1 text-muted">
          Nothing started or stopped getting through. Results only move when new reports come out or
          prices swing a lot.
        </p>
      ) : (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <ChangeList
            title="Now get through"
            tone="text-pass"
            tickers={changes.started}
            rows={byTicker}
          />
          <ChangeList
            title="No longer get through"
            tone="text-fail"
            tickers={changes.stopped}
            rows={byTicker}
          />
        </div>
      )}
    </section>
  )
}

function ChangeList({
  title,
  tone,
  tickers,
  rows,
}: {
  title: string
  tone: string
  tickers: string[]
  rows: Map<string, DiscoverRow>
}) {
  if (tickers.length === 0) return null
  return (
    <div>
      <p className={`text-sm font-bold ${tone}`}>
        {title} <span className="text-muted">{tickers.length}</span>
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {tickers.slice(0, 12).map((ticker) => {
          const row = rows.get(ticker)
          return (
            <li key={ticker}>
              <Link
                to={`/stock/${encodeURIComponent(ticker)}`}
                className="flex h-10 items-center gap-2 rounded-full border border-line bg-paper pr-3 pl-1 font-bold text-ink hover:border-line3"
              >
                <TickerMark ticker={ticker} sector={row?.sector ?? 'Other'} size="sm" />
                {ticker}
              </Link>
            </li>
          )
        })}
        {tickers.length > 12 && (
          <li className="flex h-10 items-center text-sm text-muted">
            and {tickers.length - 12} more
          </li>
        )}
      </ul>
    </div>
  )
}

function Progress({ data }: { data: DiscoverOut | null }) {
  const done = data?.done ?? 0
  const total = data?.total ?? 0
  const share = total > 0 ? done / total : 0
  return (
    <div className="mt-8" role="status">
      <div className="h-1.5 overflow-hidden rounded-full bg-track">
        <div
          className="h-full rounded-full bg-lapis transition-[width] duration-500"
          style={{ width: `${Math.max(share, 0.03) * 100}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-muted">
        {total === 0
          ? 'Getting the list ready'
          : `Screened ${done} of ${total}. The first run each day fetches every stock, which can take ten minutes or so. They show up as they're done, and after that it's instant.`}
      </p>
    </div>
  )
}

function SectorSection({
  sector,
  rows,
  pageSize,
}: {
  sector: string
  rows: DiscoverRow[]
  pageSize: number
}) {
  const [shown, setShown] = useState(pageSize)
  const visible = rows.slice(0, shown)
  const left = rows.length - visible.length
  return (
    <section aria-labelledby={`sector-${sector}`}>
      <h2
        id={`sector-${sector}`}
        className="mb-4 flex items-center gap-3 text-2xl font-extrabold tracking-[-0.02em]"
      >
        <SectorBadge sector={sector} />
        {sector}
        <span className="text-base font-bold text-muted">{rows.length}</span>
      </h2>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((row) => (
          <StockCard key={row.ticker} row={row} />
        ))}
      </ul>
      {left > 0 && (
        <button
          type="button"
          onClick={() => setShown((n) => n + pageSize * 4)}
          className="mt-4 min-h-11 rounded-full border border-line bg-surface px-5 font-bold text-ink hover:border-line3"
        >
          Show {Math.min(left, pageSize * 4)} more in {sector}
        </button>
      )}
    </section>
  )
}

function StockCard({ row }: { row: DiscoverRow }) {
  const to = `/stock/${encodeURIComponent(row.ticker)}`
  return (
    <li>
      <Link
        to={to}
        className={`${PANEL} flex h-full min-w-0 flex-col gap-4 p-5 hover:-translate-y-px hover:border-line3 motion-safe:transition-transform`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <TickerMark ticker={row.ticker} sector={row.sector} />
            <div className="min-w-0">
              <p className="text-lg leading-tight font-extrabold text-ink">{row.ticker}</p>
              <p className="truncate text-sm text-muted">{row.name}</p>
            </div>
          </div>
          <span className={`shrink-0 text-sm font-bold ${WORD_STYLES[row.word]}`}>{row.word}</span>
        </div>
        {row.isFund && row.word === 'Fails' ? (
          <p className="mt-auto text-sm text-fail">{row.reason}</p>
        ) : row.isFund ? (
          <p className="mt-auto text-sm">
            {row.approvedFund
              ? 'On your approved list of Sharia-certified funds.'
              : 'Sharia-certified fund, but not on your approved list yet, so check it by hand.'}
          </p>
        ) : row.checks.length > 0 && row.word !== "Couldn't be read" ? (
          <div className="mt-auto space-y-2">
            {row.industry !== null && (
              <p className="text-sm text-body">{industryWords(row.industry)}</p>
            )}
            {row.word === 'Fails' && <p className="text-sm text-fail">{row.reason}</p>}
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(${row.checks.length}, minmax(0, 1fr))` }}
            >
              {row.checks.map((check) => (
                <div key={check.name} className="min-w-0">
                  <p className="truncate text-xs text-muted">{ratioName(check.name)}</p>
                  <p className="text-sm font-bold text-ink">
                    {check.value === null ? 'None' : valuePercent(check.value, check.limit)}
                  </p>
                  <div className="mt-1">
                    <RatioBar check={check} phase="still" size="small" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-auto text-sm text-muted">{row.reason}</p>
        )}
      </Link>
    </li>
  )
}

function Chip({
  active,
  onClick,
  small = false,
  children,
}: {
  active: boolean
  onClick: () => void
  small?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex shrink-0 items-center gap-2 rounded-full border font-bold whitespace-nowrap ${
        small ? 'h-9 px-3 text-sm' : 'h-11 px-4'
      } ${
        active
          ? 'border-ink bg-ink text-paper'
          : 'border-line bg-surface text-body hover:border-line3 hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

function Count({ children }: { children: ReactNode }) {
  return <span className="font-medium opacity-70">{children}</span>
}
