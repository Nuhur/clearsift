import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { IS_STATIC } from '../demo'
import { discoverRows } from '../lib/discover'
import { loadRecent } from '../lib/palette'
import { type Suggestion, suggestions } from '../lib/search'
import { STANDARDS, parseStandard } from '../lib/standards'
import { useDiscover } from '../useDiscover'
import { SuggestionList } from './SuggestionList'

/** A quick search box over the page: type a name or ticker, or pick a recent one. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>([])
  // only fetched once someone opens the search, then shared with every other page
  const { data } = useDiscover(null, 0, open)
  const results = data?.results ?? []
  const first = results.find((r) => r.kind === 'comparison')
  const standard =
    (first?.kind === 'comparison' ? parseStandard(first.methodology) : null) ?? STANDARDS[0]
  const items = suggestions(text, discoverRows(results, standard), recent, {
    anyTicker: !IS_STATIC,
  })
  const current = items[Math.min(active, items.length - 1)]

  useEffect(() => {
    const element = dialog.current
    if (element === null) return
    if (open && !element.open) {
      setText('')
      setActive(0)
      setRecent(loadRecent())
      // a real modal dialog keeps focus inside and hands it back when it closes
      element.showModal()
    } else if (!open && element.open) {
      element.close()
    }
  }, [open])

  const pick = (item: Suggestion) => {
    onClose()
    if (item.external) window.open(item.to, '_blank', 'noopener,noreferrer')
    else navigate(item.to)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => (index + step + items.length) % items.length)
    } else if (event.key === 'Enter' && current !== undefined) {
      event.preventDefault()
      pick(current)
    }
  }

  const searching = text.trim() !== ''
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      // clicking the dimmed area outside the box closes it, like most search boxes
      onClick={(event) => {
        if (event.target === dialog.current) onClose()
      }}
      aria-label="Search stocks and funds"
      className="palette m-auto mt-[10vh] w-[min(38rem,calc(100vw-2rem))] max-sm:mt-3 max-sm:w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-body shadow-[0_24px_60px_-12px_rgb(0_0_0/0.35)]"
    >
      <div className="flex items-center gap-3 border-b border-line2 px-4">
        <SearchIcon />
        <input
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-options"
          aria-activedescendant={current ? `palette-options-${current.id}` : undefined}
          aria-label="Name or ticker"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Search a company, fund or ticker"
          autoComplete="off"
          spellCheck={false}
          className="h-14 min-w-0 flex-1 bg-transparent text-lg text-ink placeholder:text-muted focus:outline-none"
        />
        <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 font-sans text-xs text-muted sm:block">
          Esc
        </kbd>
      </div>
      <div className="max-h-[min(28rem,60vh)] overflow-y-auto p-2">
        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-muted">
            {searching && data === null
              ? 'Loading the list'
              : 'Nothing matches that. Try a company name like Apple, or a ticker like VOD.L.'}
          </p>
        ) : (
          <SuggestionList
            id="palette-options"
            label="Results"
            items={items}
            active={current}
            onPick={pick}
            onHover={setActive}
          />
        )}
      </div>
    </dialog>
  )
}

export function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="size-5 shrink-0 text-muted"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="9" cy="9" r="6" />
      <path d="m14 14 3.5 3.5" />
    </svg>
  )
}
