import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { type ApiError, type DiscoverOut, getDiscover } from '../api'
import { ApiErrorBox } from '../components/ApiView'
import { Block, HEADLINE, PANEL } from '../components/Block'
import { SearchIcon } from '../components/CommandPalette'
import { RatioBar } from '../components/RatioBar'
import { StandardSwitch } from '../components/StandardSwitch'
import { SummaryStrip } from '../components/SummaryStrip'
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
import { ratioName, valuePercent } from '../lib/ratios'
import { STANDARDS, type StandardName, parseStandard } from '../lib/standards'
import type { StatusWord } from '../status'
import { asApiError } from '../useApi'
import { usePageTitle } from '../usePageTitle'

// the server is still screening, so ask again shortly
const POLL_MS = 1500

const WORD_STYLES: Record<StatusWord, string> = {
  Passes: 'text-pass',
  'Check by hand': 'text-warntext',
  Fails: 'text-fail',
  "Couldn't be read": 'text-body',
}

/** Load the Discover list, asking again until the server has screened all of it. */
function useDiscover(standard: StandardName | null, attempt: number) {
  const [data, setData] = useState<DiscoverOut | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = () => {
      getDiscover(standard ?? undefined, controller.signal).then(
        (next) => {
          if (controller.signal.aborted) return
          setData(next)
          setError(null)
          if (next.state === 'running') timer = setTimeout(load, POLL_MS)
        },
        (failure: unknown) => {
          if (!controller.signal.aborted) setError(asApiError(failure))
        },
      )
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [standard, attempt])

  return { data, error }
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
  const { data, error } = useDiscover(asked, attempt)

  const results = data?.results ?? []
  const first = results.find((r) => r.kind === 'comparison')
  // with nothing in the URL the server used config.yaml's standard, so show that one
  const viewing: StandardName =
    asked ??
    (first?.kind === 'comparison' ? parseStandard(first.methodology) : null) ??
    STANDARDS[0]
  const rows = discoverRows(results, viewing)
  const shown = rows.filter((row) => showAll || getsThrough(row))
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
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          {data === null || rows.length === 0 ? (
            <div aria-hidden="true">
              <Block className="h-11 w-[min(38rem,80vw)] sm:h-16" />
              <Block className="mt-3 h-11 w-[min(24rem,60vw)] sm:h-16" />
            </div>
          ) : (
            <h1 className={HEADLINE}>{discoverHeadline(rows)}</h1>
          )}
          <p className="mt-4 text-lg text-muted">
            Screened against {viewing.toUpperCase()} with figures from Yahoo Finance.{' '}
            {showAll
              ? 'Everything is listed, including the ones that fail.'
              : 'Only the ones that get through are listed. Search any ticker to see why the rest don’t.'}
          </p>
        </div>
        <StandardSwitch value={asked ?? viewing} onChange={(s) => set({ standard: s })} />
      </div>

      <TickerSearch />

      {running && <Progress data={data} />}

      {rows.length > 0 && (
        <div className="mt-8">
          <SummaryStrip words={rows.map((r) => r.word)} />
        </div>
      )}

      {rows.length > 0 && (
        <div className="mt-10 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Sector"
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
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
          <section key={group.sector} aria-labelledby={`sector-${group.sector}`}>
            <h2
              id={`sector-${group.sector}`}
              className="mb-4 flex items-baseline gap-3 text-2xl font-extrabold tracking-[-0.02em]"
            >
              {group.sector}
              <span className="text-base font-bold text-muted">{group.rows.length}</span>
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.rows.map((row) => (
                <StockCard key={row.ticker} row={row} standard={viewing} />
              ))}
            </ul>
          </section>
        ))}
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

function TickerSearch() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const ticker = typedTicker(text)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (ticker !== null) navigate(`/stock/${encodeURIComponent(ticker)}`)
  }
  return (
    <form
      role="search"
      onSubmit={submit}
      className={`${PANEL} mt-10 flex items-center gap-3 py-2 pr-2 pl-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lapis`}
    >
      <SearchIcon />
      <label htmlFor="discover-search" className="sr-only">
        Check any ticker
      </label>
      <input
        id="discover-search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Check any ticker, e.g. KO or BARC.L"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="search"
        className="h-12 min-w-0 flex-1 bg-transparent text-lg text-ink placeholder:text-muted focus:outline-none"
      />
      <button
        type="submit"
        disabled={ticker === null}
        className="min-h-11 shrink-0 rounded-full bg-action px-5 font-bold text-white hover:brightness-110 disabled:opacity-50"
      >
        Check it
      </button>
    </form>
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
          : `Screened ${done} of ${total}. The first run each day takes a minute or two, after that it's instant.`}
      </p>
    </div>
  )
}

function StockCard({ row, standard }: { row: DiscoverRow; standard: StandardName }) {
  const to = `/stock/${encodeURIComponent(row.ticker)}?standard=${standard}`
  return (
    <li>
      <Link
        to={to}
        className={`${PANEL} flex h-full flex-col gap-4 p-5 hover:-translate-y-px hover:border-line3 motion-safe:transition-transform`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-lg leading-tight font-extrabold text-ink">{row.ticker}</p>
            <p className="truncate text-sm text-muted">{row.name}</p>
          </div>
          <span className={`shrink-0 text-sm font-bold ${WORD_STYLES[row.word]}`}>{row.word}</span>
        </div>
        {row.isFund ? (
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
      className={`flex shrink-0 items-center gap-1.5 rounded-full border font-bold whitespace-nowrap ${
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
