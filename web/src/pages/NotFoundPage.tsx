import { Link } from 'react-router'
import { HEADLINE } from '../components/Block'
import { usePageTitle } from '../usePageTitle'

/** Shown for any address that isn't a page. */
export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <div className="max-w-2xl">
      <h1 className={HEADLINE}>Nothing got through here.</h1>
      <p className="mt-4 text-lg text-muted">
        There's no page at this address. It may have been typed wrong, or the link is old.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center rounded-full bg-action px-5 font-bold text-white hover:brightness-110"
        >
          Discover halal stocks
        </Link>
        <Link to="/watchlist" className="font-bold text-lapis underline-offset-4 hover:underline">
          Your watchlist
        </Link>
      </div>
    </div>
  )
}
