import { useSyncExternalStore } from 'react'
import { loadWatchlist, onWatchlistChange } from './lib/watchlist'

/** The starred tickers, kept up to date as they change. */
export function useWatchlist(): string[] {
  return useSyncExternalStore(onWatchlistChange, loadWatchlist)
}
