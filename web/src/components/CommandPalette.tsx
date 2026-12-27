import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { loadRecent, paletteOptions } from '../lib/palette'

/** A quick search box over the page: type a ticker or pick a recent one. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>([])
  const options = paletteOptions(text, recent)
  const current = options[Math.min(active, options.length - 1)]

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

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (options.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => (index + step + options.length) % options.length)
    } else if (event.key === 'Enter' && current !== undefined) {
      event.preventDefault()
      go(current.to)
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      // clicking the dimmed area outside the box closes it, like most search boxes
      onClick={(event) => {
        if (event.target === dialog.current) onClose()
      }}
      aria-label="Search stocks"
      className="palette m-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-body shadow-[0_24px_60px_-12px_rgb(0_0_0/0.35)]"
    >
      <div className="flex items-center gap-3 border-b border-line2 px-4">
        <SearchIcon />
        <input
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-options"
          aria-activedescendant={current ? `palette-${current.id}` : undefined}
          aria-label="Ticker"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Type a ticker, e.g. AAPL or VOD.L"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="h-14 min-w-0 flex-1 bg-transparent text-lg text-ink placeholder:text-muted focus:outline-none"
        />
        <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 font-sans text-xs text-muted sm:block">
          Esc
        </kbd>
      </div>
      <ul
        id="palette-options"
        role="listbox"
        aria-label="Results"
        className="max-h-80 overflow-y-auto p-2"
      >
        {options.length === 0 && (
          <li className="px-3 py-6 text-center text-muted">
            That doesn't look like a ticker. Try letters and numbers, like MSFT or VOD.L.
          </li>
        )}
        {options.map((option, index) => {
          const isActive = option === current
          return (
            <li
              key={option.id}
              id={`palette-${option.id}`}
              role="option"
              aria-selected={isActive}
              onMouseMove={() => setActive(index)}
              onClick={() => go(option.to)}
              className={`flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-lg px-3 ${
                isActive ? 'bg-track' : ''
              }`}
            >
              <span className="font-bold text-ink">{option.label}</span>
              <span className="text-sm text-muted">{option.detail}</span>
            </li>
          )
        })}
      </ul>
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
