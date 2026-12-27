import { useEffect, useState } from 'react'
import { type DemoMeta, staticMeta } from '../demo'

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

/** A thin line above the header on the website, saying what the figures are. */
export function DemoBanner() {
  const [meta, setMeta] = useState<DemoMeta | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    staticMeta(controller.signal).then(setMeta, () => {
      // the banner is only a note, so a failure just leaves the plain wording
    })
    return () => controller.abort()
  }, [])

  const when = meta === null ? '' : ` on ${DAY.format(new Date(meta.built_at))}`
  const source =
    meta?.source === 'demo' ? 'Made-up figures' : `Figures from Yahoo Finance, updated${when}`
  return (
    <div className="bg-ink px-4 py-2 text-center text-sm text-paper">
      Live demo. {source}. The portfolio is a sample account.{' '}
      <a
        href="https://github.com/Nuhur/clearsift"
        className="font-bold underline underline-offset-2"
      >
        Run it yourself
      </a>
    </div>
  )
}
