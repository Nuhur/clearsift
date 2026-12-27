import { summaryParts } from '../lib/summary'
import type { StatusWord } from '../status'

const FILL: Record<StatusWord, string> = {
  Passes: 'bg-pass',
  'Check by hand': 'bg-warn',
  Fails: 'bg-fail',
  "Couldn't be read": 'bg-line3',
}

const DOT: Record<StatusWord, string> = FILL

/** A bar split by how many results pass, need a check, fail or couldn't be read. */
export function SummaryStrip({ words }: { words: StatusWord[] }) {
  const parts = summaryParts(words)
  if (parts.length === 0) return null
  const label = parts.map((p) => p.text).join(', ')
  return (
    <div className="space-y-3">
      <div role="img" aria-label={label} className="flex h-2.5 gap-1 overflow-hidden rounded-full">
        {parts.map((part) => (
          <div
            key={part.word}
            className={`${FILL[part.word]} rounded-full`}
            style={{ flexGrow: part.count }}
          />
        ))}
      </div>
      <ul aria-hidden="true" className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {parts.map((part) => (
          <li key={part.word} className="flex items-center gap-2">
            <span className={`size-2 rounded-full ${DOT[part.word]}`} />
            <span className="font-bold text-ink">{part.text.split(' ')[0]}</span>
            <span>{part.text.split(' ').slice(1).join(' ')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
