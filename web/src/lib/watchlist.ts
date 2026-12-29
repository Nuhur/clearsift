const STORAGE_KEY = 'clearsift-watchlist'
const CHANGED = 'clearsift-watchlist-changed'
// enough for anyone's shortlist, and the API screens at most 20 at once
export const MAX_WATCHLIST = 20

let cached: string[] | null = null

/** Add a ticker to the end, or take it out if it's already there. */
export function toggled(list: string[], ticker: string): string[] {
  if (list.includes(ticker)) return list.filter((t) => t !== ticker)
  return [...list, ticker].slice(0, MAX_WATCHLIST)
}

/** The starred tickers, oldest first. */
export function loadWatchlist(): string[] {
  if (cached !== null) return cached
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    cached = Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === 'string').slice(0, MAX_WATCHLIST)
      : []
  } catch {
    // blocked or broken storage just means an empty list
    cached = []
  }
  return cached
}

/** Replace the whole list, and tell every page showing it. */
export function saveWatchlist(list: string[]): void {
  cached = [...new Set(list)].slice(0, MAX_WATCHLIST)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cached))
  } catch {
    // it still works until the page is closed
  }
  window.dispatchEvent(new Event(CHANGED))
}

/** Star or unstar one ticker. */
export function toggleWatch(ticker: string): void {
  saveWatchlist(toggled(loadWatchlist(), ticker))
}

/** Listen for changes, from this tab or another one. */
export function onWatchlistChange(listener: () => void): () => void {
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return
    cached = null
    listener()
  }
  window.addEventListener(CHANGED, listener)
  window.addEventListener('storage', fromOtherTab)
  return () => {
    window.removeEventListener(CHANGED, listener)
    window.removeEventListener('storage', fromOtherTab)
  }
}

/** For tests. */
export function resetWatchlistCache(): void {
  cached = null
}
