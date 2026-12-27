import type { CompanyOut } from '../api'

export type SectorIconName =
  | 'chip'
  | 'chat'
  | 'bag'
  | 'basket'
  | 'health'
  | 'gear'
  | 'flame'
  | 'gem'
  | 'bank'
  | 'building'
  | 'bolt'
  | 'pie'
  | 'dot'

interface SectorLook {
  // a colour wheel angle, so each sector keeps one colour in both themes
  hue: number
  icon: SectorIconName
}

const LOOKS: Record<string, SectorLook> = {
  Technology: { hue: 225, icon: 'chip' },
  'Communication Services': { hue: 265, icon: 'chat' },
  'Consumer Cyclical': { hue: 18, icon: 'bag' },
  'Consumer Defensive': { hue: 95, icon: 'basket' },
  Healthcare: { hue: 345, icon: 'health' },
  Industrials: { hue: 200, icon: 'gear' },
  Energy: { hue: 32, icon: 'flame' },
  'Basic Materials': { hue: 165, icon: 'gem' },
  'Financial Services': { hue: 48, icon: 'bank' },
  'Real Estate': { hue: 290, icon: 'building' },
  Utilities: { hue: 58, icon: 'bolt' },
  Funds: { hue: 145, icon: 'pie' },
}

const OTHER: SectorLook = { hue: 190, icon: 'dot' }

/** The colour and icon for a sector, with a plain one for anything unknown. */
export function sectorLook(sector: string): SectorLook {
  return LOOKS[sector] ?? OTHER
}

/** Which group a company belongs in: its sector, Funds, or Other. */
export function sectorOf(details: CompanyOut): string {
  if (details.is_fund) return 'Funds'
  return details.sector ?? 'Other'
}

/** The letters on a company's tile, e.g. "AA" for AAPL and "VO" for VOD.L. */
export function monogram(ticker: string): string {
  const base = ticker.replace(/^\^/, '').split(/[.\-=]/)[0]
  return base.slice(0, 2).toUpperCase()
}
