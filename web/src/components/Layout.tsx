import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { IS_STATIC } from '../demo'
import { CommandPalette, SearchIcon } from './CommandPalette'
import { DemoBanner } from './DemoBanner'
import { SieveMark } from './SieveMark'
import { ThemeSwitch } from './ThemeSwitch'

export const PAGE = 'mx-auto w-full max-w-[1180px] px-4 sm:px-10'

function navClass({ isActive }: { isActive: boolean }): string {
  const state = isActive ? 'bg-track font-bold text-ink' : 'font-medium text-body hover:text-ink'
  return `flex h-10 items-center rounded-full px-2.5 text-[15px] sm:px-4 ${state}`
}

/** Whether the page has scrolled at all, so the header only gets its line once it's needed. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > 4)
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])
  return scrolled
}

function isMac(): boolean {
  return /Mac|iPhone|iPad/.test(navigator.userAgent)
}

/** The header and page frame shared by every route. */
export function Layout() {
  const { pathname } = useLocation()
  const scrolled = useScrolled()
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target !== null &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
      // "/" is the usual search key, but not while someone's typing a slash into a box
      if (shortcut || (event.key === '/' && !typing)) {
        event.preventDefault()
        setSearching(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // a new page starts at the top, the way a normal site would
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only rounded-md bg-surface px-4 py-3 text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to content
      </a>
      {IS_STATIC && <DemoBanner />}
      <header
        className={`sticky top-0 z-30 border-b bg-surface/85 backdrop-blur-md ${
          scrolled ? 'border-line' : 'border-transparent'
        }`}
      >
        <div className={`${PAGE} flex h-16 items-center gap-1.5 sm:gap-8`}>
          <Link
            to="/"
            aria-label="Clearsift home"
            className="flex h-11 items-center gap-2 text-xl font-extrabold text-ink max-[400px]:hidden"
          >
            <SieveMark />
            <span className="hidden sm:inline">clearsift</span>
          </Link>
          <nav aria-label="Main">
            <ul className="flex gap-0.5 sm:gap-1">
              <li>
                {/* end, or every page would count as being under / */}
                <NavLink to="/" end className={navClass}>
                  Discover
                </NavLink>
              </li>
              <li>
                <NavLink to="/watchlist" className={navClass}>
                  Watchlist
                </NavLink>
              </li>
              <li>
                <NavLink to="/portfolio" className={navClass}>
                  Portfolio
                </NavLink>
              </li>
            </ul>
          </nav>
          <div className="ml-auto flex items-center sm:gap-2">
            <button
              type="button"
              onClick={() => setSearching(true)}
              aria-label="Search stocks"
              aria-keyshortcuts="Control+K Meta+K /"
              className="flex size-10 items-center justify-center gap-3 rounded-full text-muted hover:bg-track hover:text-ink sm:h-10 sm:w-60 sm:justify-start sm:rounded-lg sm:border sm:border-line sm:bg-paper sm:px-3 sm:hover:bg-paper"
            >
              <SearchIcon />
              <span className="hidden sm:inline">Search stocks</span>
              <kbd className="ml-auto hidden rounded border border-line px-1.5 font-sans text-xs sm:inline">
                {isMac() ? '⌘K' : 'Ctrl K'}
              </kbd>
            </button>
            <ThemeSwitch />
          </div>
        </div>
      </header>
      {/* keyed on the page, so each new page fades in once */}
      <main key={pathname} id="main" className={`${PAGE} page-in flex-1 pt-8 pb-16 sm:pt-12`}>
        <Outlet />
      </main>
      <footer className="border-t border-line2">
        <div
          className={`${PAGE} flex flex-col gap-1 py-6 text-sm text-muted sm:flex-row sm:justify-between`}
        >
          <p>
            Clearsift reads your account but can never trade.{' '}
            <Link
              to="/how-it-works"
              className="font-bold text-body underline underline-offset-4 hover:text-ink"
            >
              How screening works
            </Link>
          </p>
          <p>Not financial or religious advice. Ask a qualified scholar for rulings.</p>
        </div>
      </footer>
      <CommandPalette open={searching} onClose={() => setSearching(false)} />
    </div>
  )
}
