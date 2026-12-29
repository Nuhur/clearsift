import { toggleWatch } from '../lib/watchlist'
import { useWatchlist } from '../useWatchlist'

/** Star a stock to keep it on the watchlist. */
export function StarButton({ ticker, withText = false }: { ticker: string; withText?: boolean }) {
  const watched = useWatchlist().includes(ticker)
  return (
    <button
      type="button"
      aria-pressed={watched}
      onClick={(event) => {
        // stars sit on cards that are links, so don't open the page as well
        event.preventDefault()
        event.stopPropagation()
        toggleWatch(ticker)
      }}
      aria-label={watched ? `Remove ${ticker} from watchlist` : `Add ${ticker} to watchlist`}
      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full ${
        withText
          ? 'border border-line bg-surface font-bold hover:border-line3 sm:px-4'
          : 'hover:bg-track'
      } ${watched ? 'text-warn' : 'text-muted hover:text-ink'}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="size-5"
        strokeWidth="1.6"
        stroke="currentColor"
        strokeLinejoin="round"
        fill={watched ? 'currentColor' : 'none'}
      >
        <path d="m10 2.5 2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.3l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z" />
      </svg>
      {withText && (
        // just the star on a phone, so the company name keeps its room
        <span aria-hidden="true" className={`hidden sm:inline ${watched ? 'text-ink' : ''}`}>
          {watched ? 'On your watchlist' : 'Watch'}
        </span>
      )}
    </button>
  )
}
