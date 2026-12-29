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
    // on a phone the tab bar sits over the bottom, so leave room for it
    <div className="flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0">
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
            className="flex h-11 items-center gap-2 text-xl font-extrabold text-ink"
          >
            <SieveMark />
            <span>clearsift</span>
          </Link>
          <nav aria-label="Main" className="hidden sm:block">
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
              className="flex size-10 max-sm:hidden items-center justify-center gap-3 rounded-full text-muted hover:bg-track hover:text-ink sm:h-10 sm:w-60 sm:justify-start sm:rounded-lg sm:border sm:border-line sm:bg-paper sm:px-3 sm:hover:bg-paper"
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
      <TabBar onSearch={() => setSearching(true)} />
      <CommandPalette open={searching} onClose={() => setSearching(false)} />
    </div>
  )
}

function tabClass({ isActive }: { isActive: boolean }): string {
  return `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold ${
    isActive ? 'text-ink' : 'text-muted'
  }`
}

const ICON = 'size-6'

/** The phone's tab bar, where thumbs can reach it. */
function TabBar({ onSearch }: { onSearch: () => void }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
    >
      <ul className="flex">
        <li className="flex flex-1">
          <NavLink to="/" end className={tabClass}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={ICON}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="m15.5 8.5-2 5-5 2 2-5z" />
            </svg>
            Discover
          </NavLink>
        </li>
        <li className="flex flex-1">
          <NavLink to="/watchlist" className={tabClass}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={ICON}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            >
              <path d="m12 3 2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z" />
            </svg>
            Watchlist
          </NavLink>
        </li>
        <li className="flex flex-1">
          <NavLink to="/portfolio" className={tabClass}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={ICON}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            >
              <rect x="3" y="7" width="18" height="13" rx="2" />
              <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12h18" />
            </svg>
            Portfolio
          </NavLink>
        </li>
        <li className="flex flex-1">
          <button type="button" onClick={onSearch} className={tabClass({ isActive: false })}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={ICON}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16.5 16.5 4 4" />
            </svg>
            Search
          </button>
        </li>
      </ul>
    </nav>
  )
}
