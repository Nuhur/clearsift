import type { CSSProperties } from 'react'
import { monogram, sectorLook } from '../lib/sectors'
import { SectorIcon } from './SectorIcon'

const SIZES = {
  sm: 'size-9 rounded-lg text-[13px]',
  md: 'size-11 rounded-xl text-[15px]',
  lg: 'size-14 rounded-2xl text-lg',
}

/** A company's tile: its ticker letters on its sector's colour, with the sector icon tucked in. */
export function TickerMark({
  ticker,
  sector,
  size = 'md',
}: {
  ticker: string
  sector: string
  size?: keyof typeof SIZES
}) {
  const look = sectorLook(sector)
  return (
    <span
      aria-hidden="true"
      className={`sector-tint relative flex shrink-0 items-center justify-center font-extrabold tracking-tight ${SIZES[size]}`}
      style={{ '--h': look.hue } as CSSProperties}
    >
      {monogram(ticker)}
      <span className="sector-tint-strong absolute -right-1 -bottom-1 flex size-[18px] items-center justify-center rounded-full ring-2 ring-surface">
        <SectorIcon name={look.icon} className="size-[11px]" />
      </span>
    </span>
  )
}

/** A sector's icon on its own colour, for headings and filter chips. */
export function SectorBadge({ sector, size = 'md' }: { sector: string; size?: 'sm' | 'md' }) {
  const look = sectorLook(sector)
  return (
    <span
      aria-hidden="true"
      className={`sector-tint flex shrink-0 items-center justify-center ${
        size === 'sm' ? 'size-6 rounded-md' : 'size-9 rounded-xl'
      }`}
      style={{ '--h': look.hue } as CSSProperties}
    >
      <SectorIcon name={look.icon} className={size === 'sm' ? 'size-3.5' : 'size-5'} />
    </span>
  )
}
