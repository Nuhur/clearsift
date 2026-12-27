import type { ReactNode } from 'react'
import type { ApiError } from '../api'

/** What went wrong with an API call and what to do next, with a way to try again. */
export function ApiErrorBox({
  error,
  onRetry,
  children,
}: {
  error: ApiError
  onRetry?: () => void
  children?: ReactNode
}) {
  return (
    <div role="alert" className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex gap-4">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-failbg font-extrabold text-fail"
        >
          !
        </span>
        <div className="min-w-0 space-y-1">
          <p className="font-bold text-ink">{error.message}.</p>
          <p>{error.hint}</p>
          {(onRetry || children) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="min-h-11 rounded-lg bg-action px-5 font-bold text-white hover:brightness-110"
                >
                  Try again
                </button>
              )}
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
