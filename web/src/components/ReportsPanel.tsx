import { Link } from 'react-router'
import type { ReportLink } from '../lib/links'
import { PANEL, PANEL_TITLE } from './Block'

/** Where to check the figures yourself, and how the screen works. */
export function ReportsPanel({ links }: { links: ReportLink[] }) {
  return (
    <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="reports">
      <h2 id="reports" className={PANEL_TITLE}>
        Check it yourself
      </h2>
      <ul className="mt-3 space-y-4">
        {links.map((link) => (
          <li key={link.url}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-lapis underline underline-offset-4"
            >
              {link.label}
            </a>
            <p className="text-sm text-muted">{link.detail}</p>
          </li>
        ))}
        <li>
          <Link to="/how-it-works" className="font-bold text-lapis underline underline-offset-4">
            How screening works
          </Link>
          <p className="text-sm text-muted">The rules, the limits and what check by hand means.</p>
        </li>
      </ul>
    </section>
  )
}
