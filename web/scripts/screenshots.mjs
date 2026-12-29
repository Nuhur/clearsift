// Takes the README screenshots from the demo server, so they never show a real account.
// Run with: npm run screenshots (needs the venv set up and `npx playwright install chromium`)
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const out = join(repo, 'docs', 'screenshots')
const base = 'http://127.0.0.1:8000'

const SHOTS = [
  { name: 'discover', path: '/', theme: 'light' },
  { name: 'stock-light', path: '/stock/AAPL', theme: 'light' },
  { name: 'stock-dark', path: '/stock/AAPL', theme: 'dark' },
  { name: 'watchlist', path: '/watchlist?tickers=AAPL,MSFT,NVDA,XOM,JPM,BUD,IGDA.L', theme: 'light' },
  { name: 'portfolio', path: '/portfolio', theme: 'dark' },
  { name: 'stock-phone', path: '/stock/MSFT', theme: 'light', width: 390, height: 844 },
]

function python() {
  // the venv's own Python, wherever the OS keeps it
  const candidates = [
    join(repo, '.venv', 'Scripts', 'python.exe'),
    join(repo, '.venv', 'bin', 'python'),
  ]
  return candidates.find((path) => existsSync(path)) ?? 'python'
}

async function waitFor(url, check, tries = 120) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const response = await fetch(url)
      if (response.ok && check(await response.json())) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`gave up waiting for ${url}`)
}

const server = spawn(python(), [join('scripts', 'demo_server.py')], { cwd: repo, stdio: 'inherit' })
try {
  await waitFor(`${base}/api/health`, () => true)
  // the Discover list screens in the background, so let it finish first
  await waitFor(`${base}/api/discover`, (body) => body.state === 'done')
  mkdirSync(out, { recursive: true })
  const browser = await chromium.launch()
  for (const shot of SHOTS) {
    const context = await browser.newContext({
      viewport: { width: shot.width ?? 1440, height: shot.height ?? 1000 },
      deviceScaleFactor: 2,
      colorScheme: shot.theme,
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    await page.goto(base + shot.path)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(800)
    await page.screenshot({ path: join(out, `${shot.name}.png`), fullPage: !shot.width })
    await context.close()
    console.log(`saved docs/screenshots/${shot.name}.png`)
  }
  await browser.close()
} finally {
  server.kill()
}
