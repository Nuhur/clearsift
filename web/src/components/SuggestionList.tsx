import type { Suggestion } from '../lib/search'
import type { StatusWord } from '../status'
import { TickerMark } from './TickerMark'

const WORDS: Record<StatusWord, string> = {
  Passes: 'text-pass',
  'Check by hand': 'text-warntext',
  Fails: 'text-fail',
  "Couldn't be read": 'text-muted',
}

/** Search results under group headings, with each stock's logo and whether it gets through. */
export function SuggestionList({
  id,
  label,
  items,
  active,
  onPick,
  onHover,
  className = '',
}: {
  id: string
  label: string
  items: Suggestion[]
  active: Suggestion | undefined
  onPick: (item: Suggestion) => void
  onHover: (index: number) => void
  className?: string
}) {
  return (
    <ul id={id} role="listbox" aria-label={label} className={className}>
      {items.map((item, index) => {
        const first = index === 0 || items[index - 1].group !== item.group
        const isActive = item === active
        return (
          <li key={item.id} role="presentation">
            {first && (
              <p
                role="presentation"
                className={`px-3 pb-1 text-xs font-bold text-muted ${index === 0 ? 'pt-1' : 'pt-3'}`}
              >
                {item.group}
              </p>
            )}
            <div
              id={`${id}-${item.id}`}
              role="option"
              aria-selected={isActive}
              // keep focus in the box, so the list doesn't close before the click lands
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => onHover(index)}
              onClick={() => onPick(item)}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 ${
                isActive ? 'bg-track' : ''
              }`}
            >
              {item.ticker !== null && (
                <TickerMark ticker={item.ticker} sector={item.sector ?? 'Other'} size="sm" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-ink">{item.label}</span>
                {item.detail !== '' && (
                  <span className="block truncate text-sm text-muted">{item.detail}</span>
                )}
              </span>
              {item.word !== null && (
                <span className={`shrink-0 text-sm font-bold ${WORDS[item.word]}`}>
                  {item.word}
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
