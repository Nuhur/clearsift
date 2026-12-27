import { type CSSProperties, useState } from 'react'
import { logoUrls } from '../lib/logos'
import { monogram, sectorLook } from '../lib/sectors'
import { SectorIcon } from './SectorIcon'

const SIZES = {
  sm: 'size-9 rounded-lg text-[13px]',
  md: 'size-11 rounded-xl text-[15px]',
  lg: 'size-14 rounded-2xl text-lg',
}

/** A company's real logo, or its ticker letters on its sector's colour if no logo can be found. */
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
  const urls = logoUrls(ticker)
  // which logo address to try next, moving on each time one fails to load
  const [attempt, setAttempt] = useState(0)
  const [seen, setSeen] = useState(ticker)
  if (seen !== ticker) {
    setSeen(ticker)
    setAttempt(0)
  }
  const url = urls[attempt]
  return (
    <span
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center font-extrabold tracking-tight ${SIZES[size]} ${
        url === undefined ? 'sector-tint' : 'bg-white ring-1 ring-line'
      }`}
      style={{ '--h': look.hue } as CSSProperties}
    >
      {url === undefined ? (
        monogram(ticker)
      ) : (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setAttempt((n) => n + 1)}
          className="size-full rounded-[inherit] object-contain p-[14%]"
        />
      )}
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
