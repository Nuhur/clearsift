import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Layout } from './components/Layout'
// bundled with the app, so the page never has to ask Google for the font
import '@fontsource/schibsted-grotesk/400.css'
import '@fontsource/schibsted-grotesk/500.css'
import '@fontsource/schibsted-grotesk/700.css'
import '@fontsource/schibsted-grotesk/800.css'
import './index.css'
import { DiscoverPage } from './pages/DiscoverPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PortfolioPage } from './pages/PortfolioPage'
import { HowItWorksPage } from './pages/HowItWorksPage'
import { OldScreener } from './pages/OldScreener'
import { WatchlistPage } from './pages/WatchlistPage'
import { StockPage } from './pages/StockPage'

const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Layout />,
      children: [
        { index: true, element: <DiscoverPage /> },
        { path: 'portfolio', element: <PortfolioPage /> },
        { path: 'watchlist', element: <WatchlistPage /> },
        { path: 'how-it-works', element: <HowItWorksPage /> },
        // the screener became the watchlist, so old links still land somewhere that works
        { path: 'screener', element: <OldScreener /> },
        { path: 'stock/:ticker', element: <StockPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ],
  // the website lives under /clearsift/ on GitHub Pages, everywhere else it's just /
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
