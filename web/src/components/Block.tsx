// the big sentence at the top of each page
export const HEADLINE =
  'text-[40px] leading-[1.04] font-extrabold tracking-[-0.035em] text-balance break-words sm:text-[60px]'

// every panel on every page, so the edges and corners always match
export const PANEL = 'rounded-2xl border border-line bg-surface'

// the small heading at the top of a panel
export const PANEL_TITLE = 'text-[17px] font-extrabold tracking-[-0.01em] text-ink'

/** A quiet placeholder in the track colour, shown where something is still loading. */
export function Block({ className }: { className: string }) {
  return <div className={`rounded-lg bg-track ${className}`} />
}
