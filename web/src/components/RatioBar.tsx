import type { RatioCheckOut } from '../api'
import { type OutcomeWord, barLabel, outcomeWord, scalePosition } from '../lib/ratios'
import type { SlidePhase } from '../useSlideIn'

const DOTS: Record<OutcomeWord, string> = {
  Through: 'bg-pass',
  Check: 'bg-warn',
  Stopped: 'bg-fail',
}

const FILLS: Record<OutcomeWord, string> = {
  Through: 'bg-pass/35',
  Check: 'bg-warn/35',
  Stopped: 'bg-fail/35',
}

const SIZES = {
  // the stock page's sieve
  large: { box: 'h-7', track: 'top-2 h-3', wall: 'h-7 w-[3px]', dot: 'top-1.5 size-4' },
  // a screener row, where several sit side by side
  small: { box: 'h-4', track: 'top-[5px] h-1.5', wall: 'h-4 w-0.5', dot: 'top-0.5 size-3' },
}

/** One ratio on a scale from 0 to twice its limit, with the limit as a wall in the middle. */
export function RatioBar({
  check,
  phase,
  size = 'large',
}: {
  check: RatioCheckOut
  phase: SlidePhase
  size?: keyof typeof SIZES
}) {
  const position = scalePosition(check.value, check.limit)
  if (position === null) return <p className="text-sm font-medium text-muted">No figure</p>
  const style = SIZES[size]
  const word = outcomeWord(check.outcome)
  const at = `${(phase === 'waiting' ? 0 : position) * 100}%`
  const moving = phase === 'sliding' ? 'duration-600 ease-out' : 'duration-0'
  return (
    <div role="img" aria-label={barLabel(check)} className={`relative ${style.box}`}>
      {/* the left half is under the limit, the right half over it */}
      <div className={`absolute inset-x-0 flex overflow-hidden rounded-full ${style.track}`}>
        <div className="w-1/2 bg-passbg" />
        <div className="w-1/2 bg-failbg" />
      </div>
      {/* how far the figure gets, filled in from zero so it reads like a gauge */}
      <div
        className={`absolute left-0 rounded-full ${style.track} ${FILLS[word]} transition-[width] ${moving}`}
        style={{ width: at }}
      />
      <div
        className={`absolute top-0 left-1/2 -translate-x-1/2 rounded-full bg-ink ${style.wall}`}
      />
      <div
        className={`absolute -translate-x-1/2 rounded-full ring-[3px] ring-surface ${style.dot} ${DOTS[word]} transition-[left] ${moving}`}
        style={{ left: at }}
      />
    </div>
  )
}
