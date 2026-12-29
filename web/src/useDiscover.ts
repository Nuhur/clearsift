import { useEffect, useSyncExternalStore } from 'react'
import { type ApiError, type DiscoverOut, getDiscover } from './api'
import type { StandardName } from './lib/standards'
import { asApiError } from './useApi'

// the server is still screening, so ask again shortly
const POLL_MS = 1500
// long enough that moving between pages never asks twice
const FRESH_MS = 10 * 60 * 1000

export interface DiscoverState {
  data: DiscoverOut | null
  error: ApiError | null
}

interface Entry {
  state: DiscoverState
  listeners: Set<() => void>
  loading: boolean
  fetchedAt: number
  attempt: number
  timer: ReturnType<typeof setTimeout> | undefined
}

const EMPTY: DiscoverState = { data: null, error: null }
const entries = new Map<string, Entry>()

function entryFor(key: string): Entry {
  let entry = entries.get(key)
  if (entry === undefined) {
    entry = {
      state: EMPTY,
      listeners: new Set(),
      loading: false,
      fetchedAt: 0,
      attempt: 0,
      timer: undefined,
    }
    entries.set(key, entry)
  }
  return entry
}

function set(entry: Entry, state: DiscoverState) {
  entry.state = state
  for (const listener of entry.listeners) listener()
}

function load(entry: Entry, standard: StandardName | null) {
  if (entry.loading) return
  entry.loading = true
  clearTimeout(entry.timer)
  entry.timer = undefined
  getDiscover(standard ?? undefined).then(
    (data) => {
      entry.loading = false
      entry.fetchedAt = Date.now()
      set(entry, { data, error: null })
      if (data.state === 'running') entry.timer = setTimeout(() => load(entry, standard), POLL_MS)
    },
    (failure: unknown) => {
      entry.loading = false
      set(entry, { data: entry.state.data, error: asApiError(failure) })
    },
  )
}

// fetch unless there's a fresh copy already, or ask again after an error
function ensure(key: string, standard: StandardName | null, attempt: number) {
  const entry = entryFor(key)
  const stale = Date.now() - entry.fetchedAt > FRESH_MS
  const retry = attempt > entry.attempt
  entry.attempt = Math.max(entry.attempt, attempt)
  if (entry.state.data === null || stale || retry) load(entry, standard)
}

/**
 * The Discover list, shared by every page that needs it, so it's only fetched once.
 * Bumping attempt asks again after an error.
 */
export function useDiscover(
  standard: StandardName | null,
  attempt = 0,
  enabled = true,
): DiscoverState {
  const key = standard ?? 'default'
  const entry = entryFor(key)

  useEffect(() => {
    if (enabled) ensure(key, standard, attempt)
  }, [key, standard, attempt, enabled])

  return useSyncExternalStore(
    (listener) => {
      entry.listeners.add(listener)
      return () => entry.listeners.delete(listener)
    },
    () => entry.state,
  )
}

/** Forget everything, for tests. */
export function resetDiscover() {
  for (const entry of entries.values()) clearTimeout(entry.timer)
  entries.clear()
}
