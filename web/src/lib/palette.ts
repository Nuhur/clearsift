// the stock page saves to the same key, keep them in step
const STORAGE_KEY = 'clearsift-recent'
export const MAX_RECENT = 6

export interface PaletteOption {
  id: string
  label: string
  // a second, quieter line, e.g. "Recently viewed"
  detail: string
  to: string
}

/** Put a ticker at the front of the recent list, without repeats and with a cap. */
export function addRecent(recent: string[], ticker: string): string[] {
  return [ticker, ...recent.filter((t) => t !== ticker)].slice(0, MAX_RECENT)
}

/** Read the recently viewed tickers, newest first. */
export function loadRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter((t): t is string => typeof t === 'string').slice(0, MAX_RECENT)
  } catch {
    // blocked or broken storage just means no recent list
    return []
  }
}

/** Remember that a ticker was looked at. */
export function rememberTicker(ticker: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(addRecent(loadRecent(), ticker)))
  } catch {
    // not remembering it is fine, the palette just won't list it
  }
}

/** Tidy what was typed into something that could be a ticker, or null. */
export function typedTicker(text: string): string | null {
  const ticker = text.trim().toUpperCase()
  // the same shape the API accepts, so the palette never offers a page that can't load
  return /^\^?[A-Z0-9][A-Z0-9.\-=]{0,19}$/.test(ticker) ? ticker : null
}

/** The choices to show for what's typed, best match first. */
export function paletteOptions(text: string, recent: string[]): PaletteOption[] {
  const typed = typedTicker(text)
  const query = text.trim().toUpperCase()
  const options: PaletteOption[] = []
  if (typed !== null) {
    options.push({ id: `open-${typed}`, label: typed, detail: 'Open stock', to: stockPath(typed) })
  }
  for (const ticker of recent) {
    if (ticker === typed || !ticker.includes(query)) continue
    options.push({
      id: `recent-${ticker}`,
      label: ticker,
      detail: 'Recently viewed',
      to: stockPath(ticker),
    })
  }
  if (typed !== null) {
    options.push({
      id: 'screen-typed',
      label: `Screen ${typed}`,
      detail: 'Open it in the screener',
      to: `/screener?tickers=${encodeURIComponent(typed)}`,
    })
  }
  if (query === '') {
    options.push(
      { id: 'page-discover', label: 'Discover', detail: 'Go to page', to: '/' },
      { id: 'page-portfolio', label: 'Portfolio', detail: 'Go to page', to: '/portfolio' },
      { id: 'page-screener', label: 'Screener', detail: 'Go to page', to: '/screener' },
    )
  }
  return options
}

function stockPath(ticker: string): string {
  return `/stock/${encodeURIComponent(ticker)}`
}
