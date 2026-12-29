import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_WATCHLIST,
  loadWatchlist,
  resetWatchlistCache,
  saveWatchlist,
  toggleWatch,
  toggled,
} from './watchlist'

describe('toggled', () => {
  it('adds to the end and takes out what is there', () => {
    expect(toggled(['AAPL'], 'MSFT')).toEqual(['AAPL', 'MSFT'])
    expect(toggled(['AAPL', 'MSFT'], 'AAPL')).toEqual(['MSFT'])
  })

  it('stops at the most the screener takes at once', () => {
    const full = Array.from({ length: MAX_WATCHLIST }, (_, i) => `T${i}`)
    expect(toggled(full, 'NEW')).toHaveLength(MAX_WATCHLIST)
  })
})

describe('the saved watchlist', () => {
  beforeEach(() => {
    // the tests run without a browser, so stand in for its storage and events
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      clear: () => store.clear(),
    })
    vi.stubGlobal('window', new EventTarget())
    resetWatchlistCache()
  })

  it('keeps stars between visits', () => {
    toggleWatch('AAPL')
    resetWatchlistCache()
    expect(loadWatchlist()).toEqual(['AAPL'])
  })

  it('treats broken storage as an empty list', () => {
    localStorage.setItem('clearsift-watchlist', '{not json')
    expect(loadWatchlist()).toEqual([])
  })

  it('drops repeats when saving', () => {
    saveWatchlist(['AAPL', 'AAPL', 'MSFT'])
    expect(loadWatchlist()).toEqual(['AAPL', 'MSFT'])
  })
})
