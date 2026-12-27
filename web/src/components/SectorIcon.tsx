import type { SectorIconName } from '../lib/sectors'

// simple line drawings on a 20 by 20 grid, so they sit happily next to text
const PATHS: Record<SectorIconName, string> = {
  chip: 'M6 6h8v8H6zM8 2v3M12 2v3M8 15v3M12 15v3M2 8h3M2 12h3M15 8h3M15 12h3',
  chat: 'M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-4 3.5V13h.5',
  bag: 'M4 7h12l-1 10H5zM7.5 7V5.5a2.5 2.5 0 0 1 5 0V7',
  basket: 'M2.5 8h15l-2 8.5h-11zM6 8l3-5M14 8l-3-5M7.5 11v3M12.5 11v3',
  health: 'M10 17s-6.5-3.8-6.5-8.5A3.5 3.5 0 0 1 10 6a3.5 3.5 0 0 1 6.5 2.5C16.5 13.2 10 17 10 17Z',
  gear: 'M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10 2v2.5M10 15.5V18M2 10h2.5M15.5 10H18M4.3 4.3l1.8 1.8M13.9 13.9l1.8 1.8M4.3 15.7l1.8-1.8M13.9 6.1l1.8-1.8',
  flame:
    'M10 17.5c-3 0-5-2-5-4.8 0-3.2 3-4.7 3-8.2 2.5 1.2 4 3.5 4 5.5.8-.6 1.3-1.6 1.4-2.6 1.6 1.4 2.6 3.2 2.6 5.3 0 2.8-2.6 4.8-6 4.8Z',
  gem: 'M5.5 3h9L18 7.5 10 17 2 7.5zM2 7.5h16M7.5 3 6 7.5l4 9.5 4-9.5L12.5 3',
  bank: 'M2.5 7.5 10 3l7.5 4.5zM4.5 9v6M8 9v6M12 9v6M15.5 9v6M2.5 17h15',
  building: 'M4 17V3.5h8V17M12 7.5h4V17M2.5 17h15M6.5 6.5h3M6.5 9.5h3M6.5 12.5h3',
  bolt: 'M11 2.5 4.5 11H10l-1 6.5L15.5 9H10z',
  pie: 'M10 2.5V10h7.5A7.5 7.5 0 1 1 10 2.5ZM12.5 2.9A7.5 7.5 0 0 1 17.1 7.5h-4.6z',
  dot: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
}

/** A small line icon for a sector. */
export function SectorIcon({
  name,
  className = 'size-4',
}: {
  name: SectorIconName
  className?: string
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
