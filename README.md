<p align="center">
  <img src="docs/banner.svg" alt="Clearsift: a halal stock screener that only lets through what it can show is compliant" width="100%">
</p>

<p align="center">
  <a href="https://nuhur.github.io/clearsift/"><strong>Live demo</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="#quick-start-windows">Run it yourself</a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="#how-screening-works">How screening works</a>
</p>

<p align="center">
  <a href="https://github.com/Nuhur/clearsift/actions/workflows/ci.yml"><img src="https://github.com/Nuhur/clearsift/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Nuhur/clearsift/actions/workflows/pages.yml"><img src="https://github.com/Nuhur/clearsift/actions/workflows/pages.yml/badge.svg" alt="Website"></a>
  <img src="https://img.shields.io/badge/python-3.12+-3776AB?logo=python&logoColor=white" alt="Python 3.12+">
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-2747A6" alt="MIT licence"></a>
</p>

# Clearsift

Clearsift checks a stock's line of business and its balance sheet against Sharia screening rules (AAOIFI, FTSE or MSCI), using free data from Yahoo Finance, checked against the company's own SEC filing when it's listed in the US. It tells you whether the stock passes, why, and how much of its dividends to give to charity. It can also read your Trading 212 account and screen everything you hold. If the data is missing or out of date, the stock doesn't get in.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/stock-dark.png">
  <img src="docs/screenshots/stock-light.png" alt="The stock page for Apple, showing each screening rule as a gate with the limit drawn as a wall">
</picture>

## What it does

- **Discover:** about 800 well-known stocks, more than 50 Sharia-certified funds from around the world, and the popular ordinary ETFs so you can see why they fail, grouped by sector and industry, showing only the ones that get through. A Stocks and ETFs switch, approved halal funds first. Search any of them by name or ticker, halal or not, to see exactly why, and see what started or stopped getting through since the day before.
- **Stock page:** a plain-English verdict and four tiles at the top, then tabs. Overview has a price chart from today's 5-minute moves out to its whole history and five key figures. Financials charts sales, profit, debt and cash over the last few years. Halal details draws each rule as a gate with its limit as a wall, with the purification figure, the other two standards and links to the company's own reports. A stock that fails suggests similar ones that pass, and the next results date can go straight into your calendar.
- **Key stats and fair value:** P/E, forward P/E, PEG, price to book and sales, margins, growth, dividend yield and beta, each with a line on what it means. Next to them, the analysts' average price target and range, the Graham number, and where the price sits in its 52-week range. These are estimates to inform a decision, not advice.
- **Before you buy:** a quick read of the signs worth checking, for two lengths of hold. *About a year* looks at price for the growth (PEG), the analysts' target, profitability, growth, debt, the 12-month trend and the analysts' view. *Weeks to months* looks at the 50 and 200-day averages, RSI, MACD, recent moves, volatility and distance from the 52-week high. Each one is a good sign, neutral or a warning sign, with the reason, and the summary counts them up. It's a summary of the numbers, not a recommendation.
- **In the news:** the latest headlines for each stock from Yahoo Finance, each linking to the original story. They're shown next to the signals rather than scored, because judging a headline needs a person.
- **Watchlist:** star any stock and it's kept here, side by side with a bar for every ratio. Sort them, compare all three standards at once, and share the link.
- **Portfolio:** paste a read-only Trading 212 key into the page and it reads your holdings, screens each one and lists what needs a look. With amounts switched on, it adds up how much of the last year's dividends to give to charity. Amounts stay hidden until you switch them on.
- **How screening works:** a page that explains the rules, the limits and what check by hand means.
- **Command line:** everything above, as `clearsift screen` and `clearsift portfolio`, with exit codes for scripts.
- Light and dark mode, keyboard search (Ctrl K or /), and it works on a phone.
- Real company logos, loaded from free public logo services, with the ticker's letters on its sector colour when a logo can't be found.

| Discover | Halal ETFs |
|---|---|
| ![Discover page](docs/screenshots/discover.png) | ![The ETF list](docs/screenshots/etfs.png) |
| **Financials over the years** | **Halal details (dark mode)** |
| ![Yearly sales, profit, debt and cash charts](docs/screenshots/financials.png) | ![Each screening rule as a gate](docs/screenshots/halal.png) |
| **Watchlist** | **Portfolio (dark mode)** |
| ![Watchlist page](docs/screenshots/watchlist.png) | ![Portfolio page](docs/screenshots/portfolio.png) |

<p align="center">
  <img src="docs/screenshots/stock-phone.png" alt="A stock page on a phone" width="300">
  &nbsp;
  <img src="docs/screenshots/discover-phone.png" alt="Discover on a phone in dark mode" width="300">
</p>

The screenshots use made-up figures from the demo server, not real data or a real account.

## How it's built

| Part | What it uses | Notes |
|---|---|---|
| Screening engine | Python 3.12, yfinance, SQLite | Fail-closed rules, limits read from `config.yaml`, exact decimal maths for purification |
| Company filings | SEC EDGAR XBRL and submissions APIs | US companies' figures read from their own annual report and combined with Yahoo's in the stricter direction, plus direct links to the latest 10-K and 10-Q |
| API | FastAPI, Pydantic | Read-only apart from saving the Trading 212 key, bound to 127.0.0.1, also serves the built web app |
| Web app | React 19, TypeScript, Tailwind CSS 4, Vite | Design tokens for light and dark, TradingView Lightweight Charts |
| Trading 212 | httpx | Read-only key, no code that can place orders |
| Quality | pytest, Vitest, ruff, mypy, ESLint | About 900 tests, all run in GitHub Actions on every push |
| Live demo | GitHub Actions, GitHub Pages | Screens the Discover list every morning and publishes it as a static site |

Some decisions worth knowing about:

- **Fail closed.** Missing, stale or odd data means a stock is excluded, never waved through.
- **Rounding up.** Purification percentages and amounts always round up, using decimals rather than floats, so you never give less than you should. The Python and TypeScript sides use the same method and are tested against the same cases.
- **Nothing hard-coded.** Every limit, excluded sector and approved fund lives in `config.yaml`.
- **One answer, not three.** Every page goes by one standard, AAOIFI by default, so nobody has to pick a rulebook they aren't qualified to judge. FTSE and MSCI results are shown as a note on each stock page and in the watchlist's compare view. Anyone whose scholar follows a different standard changes `methodology` in `config.yaml` once.
- **Private by default.** Money amounts are hidden unless you switch them on, and the API refuses anything but GET from this machine.

## Quick start (Windows)

You need Python 3.12 or newer and Node.js 20.19 or newer.

```
python -m venv .venv
.venv\Scripts\activate
pip install -e ".[api]"
cd web
npm install
npm run build
cd ..
clearsift serve --open
```

That opens the app at http://127.0.0.1:8000. It only listens on your own machine. After the first build, `clearsift serve --open` is all you need.

To see your Trading 212 holdings, open the Portfolio page and paste in a read-only API key and secret. Clearsift checks them with Trading 212, then saves them to `.env` on your computer (or copy `.env.example` to `.env` and fill it in yourself, see [Trading 212](#trading-212)). Never commit `.env`. Everything else works without a key.

Want to look around without any setup or internet? `python scripts/demo_server.py` runs the whole app on made-up data.

## Command line

```
clearsift screen AAPL
```

You can screen several stocks at once, e.g. `clearsift screen AAPL MSFT XOM`.

Data is cached in `data/cache.db` so repeat runs are quick. Add `--refresh` to fetch everything fresh.

The exit code is 0 if every stock passes, 1 if any fails and 2 if `config.yaml` has a problem, so you can use it in scripts.

## Example

Example output from late 2026.

```
> clearsift screen AAPL MSFT XOM
AAPL: PASS (compliant)
  Technology / Consumer Electronics
  purify 0.98% of dividends (based on 2023)
  - industry 'Consumer Electronics' isn't excluded or marked for review
  - debt is 1.67% of market cap, AAOIFI limit is 30%
  - cash is 1.23% of market cap, AAOIFI limit is 30%
  - interest income is 0.98% of revenue (from 2023, newer years not reported), AAOIFI limit is 5%

MSFT: PASS (compliant)
  Technology / Software - Infrastructure
  purify 1.00% of dividends
  - industry 'Software - Infrastructure' isn't excluded or marked for review
  - debt is 3.26% of market cap, AAOIFI limit is 30%
  - cash is 1.95% of market cap, AAOIFI limit is 30%
  - interest income is 0.99% of revenue, AAOIFI limit is 5%

XOM: PASS (doubtful)
  Energy / Oil & Gas Integrated
  check by hand: interest income isn't in the latest report
  purification: can't work out, interest income not disclosed
  - industry 'Oil & Gas Integrated' isn't excluded or marked for review
  - debt is 5.58% of market cap, AAOIFI limit is 30%
  - cash is 1.40% of market cap, AAOIFI limit is 30%
  - interest income not disclosed in recent reports, check by hand
```

This was run in standard mode, which is why the doubtful stock still passes. Apple's interest income comes from its 2023 report because newer ones leave it out. It's under the limit, so it passes, and the output says which year it's from.

## Comparing standards

```
clearsift screen MSFT --compare
```

Example output from October 2026.

```
MSFT
  Technology / Software - Infrastructure
  - industry 'Software - Infrastructure' isn't excluded or marked for review
  purify 1.00% of dividends
  AAOIFI: PASS (compliant)
    - debt is 3.26% of market cap, AAOIFI limit is 30%
    - cash is 1.95% of market cap, AAOIFI limit is 30%
    - interest income is 0.99% of revenue, AAOIFI limit is 5%
  FTSE: PASS (compliant)
    - debt is 7.49% of total assets, FTSE limit is 33.333%
    - cash is 10.11% of total assets, FTSE limit is 33.333%
    - receivables plus cash is 20.77% of total assets, FTSE limit is 50%
    - interest income is 0.99% of revenue, FTSE limit is 5%
  MSCI: PASS (compliant)
    - debt is 7.49% of total assets, MSCI limit is 33.33%
    - cash is 10.11% of total assets, MSCI limit is 33.33%
    - receivables plus cash is 20.77% of total assets, MSCI limit is 33.33%
    - interest income is 0.99% of revenue, MSCI limit is 5%
  passes under 3 of 3 standards
```

`--compare` screens the stock under every standard in `config.yaml` and shows the result for each one, then a line like "passes under 2 of 3 standards". The business screen and the data are the same for all of them, only the ratio limits change. The exit code still follows the standard picked in `config.yaml`.

## Trading 212

```
clearsift portfolio
```

This reads your open Trading 212 positions, read-only. It converts each Trading 212 ticker to a Yahoo one, screens it, then lists anything you should review. The command line only shows tickers and quantities, never prices or money values.

`--compare` and `--refresh` work the same as with `screen`. The exit code is 0 if every holding passes, 1 if any fails or couldn't be checked, and 2 if `config.yaml` or Trading 212 has a problem.

### Creating a read-only API key

1. In the Trading 212 app, go to Settings → API (Beta).
2. Create a key, and untick "Orders - Execute" and "Pies - Write".
3. Copy the key and the secret somewhere safe. You'll need both.

Live and demo accounts use separate keys, so make one in whichever account you want to screen. The API only works with Invest and Stocks ISA accounts.

### Setting up .env

The easiest way is the Portfolio page: run `clearsift serve`, pick real money or practice, paste the key and secret, and press Check and connect. It only saves them once Trading 212 accepts them, and only from the app on your own computer, never from another site. Disconnect on the same page blanks them out again.

Or copy `.env.example` to `.env` and fill in:

- `T212_API_KEY`: your API key
- `T212_API_SECRET`: your API secret
- `T212_ENV`: `live` or `demo`, to match the account the key came from

**Never commit `.env`.** It holds your key and secret. It's already in `.gitignore`, so leave it there.

### Example

Made-up holdings, not a real portfolio. Run in standard mode.

```
> clearsift portfolio
ISUS.L (ISUSl_EQ), quantity 40
ISUS.L: PASS (compliant)
  fund (ETF)
  purification: check the fund's own reports
  - Sharia-certified fund, on your approved list

MSFT (MSFT_US_EQ), quantity 2.5
MSFT: PASS (compliant)
  Technology / Software - Infrastructure
  purify 1.00% of dividends
  - industry 'Software - Infrastructure' isn't excluded or marked for review
  - debt is 3.26% of market cap, AAOIFI limit is 30%
  - cash is 1.95% of market cap, AAOIFI limit is 30%
  - interest income is 0.99% of revenue, AAOIFI limit is 5%

MO (MO_US_EQ), quantity 10
MO: FAIL (excluded)
  Consumer Defensive / Tobacco
  - industry 'Tobacco' falls under excluded group 'tobacco'
  - debt is 12.41% of market cap, AAOIFI limit is 30%
  - cash is 2.13% of market cap, AAOIFI limit is 30%
  - interest income is 0.48% of revenue, AAOIFI limit is 5%

Not checked
  SAPd_EQ, quantity 3: couldn't convert ticker, check by hand

Review
  MO (MO_US_EQ): FAIL, industry 'Tobacco' falls under excluded group 'tobacco'
  SAPd_EQ: not checked, couldn't convert ticker, check by hand

4 holdings: 2 pass, 1 fail, 1 not checked
```

Funds skip the business and ratio checks. Only funds on your `approved_funds` list in `config.yaml` count as compliant, any other fund is doubtful.

### Which tickers work

- **US shares**, like `AAPL_US_EQ`, become `AAPL`.
- **London shares**, like `VODl_EQ`, become `VOD.L`.

Anything else, like other exchanges or share classes such as `BRK.B`, shows as "not checked". Guessing the Yahoo ticker could screen the wrong company, so it's left for you to check by hand.

### Safety

Clearsift has no code that can place, change or cancel orders. The Trading 212 client only ever sends read requests. With "Orders - Execute" unticked, the key itself can't place orders either, so even a bug couldn't trade for you.

## How screening works

### Business activity

Each company's Yahoo sector and industry are checked against a list of excluded groups: conventional banking and insurance, lending, alcohol, pork, tobacco, gambling, adult entertainment, and weapons and defence. Some industries can't be judged from the label alone, like restaurants or grocery stores, so they're marked doubtful and need checking by hand. You can also exclude specific tickers in `config.yaml`.

### Financial ratios

Each standard sets limits on:

- **Debt:** Yahoo's total debt. This includes leases, so it can be a little higher than interest-bearing debt alone.
- **Cash:** cash plus short-term investments. This includes ordinary cash, not just interest-bearing deposits.
- **Receivables and cash:** money owed to the company plus cash (FTSE and MSCI only).
- **Impermissible income:** interest income as a share of revenue from the same year.

Counting leases and ordinary cash makes Clearsift slightly stricter than the standards themselves. Every ratio has to be strictly below its limit.

### Checking against the SEC filing

Every US-listed company files its accounts with the SEC in a machine-readable form (XBRL). For those, Clearsift reads total assets, revenue, debt, cash, receivables and interest income straight from the latest annual report, then combines them with Yahoo's:

- **Total assets and revenue**, the figures the ratios divide by, come from the filing.
- **Debt, cash, receivables and interest income** take the larger of the two, so a stock can never get through on the more flattering number.
- **Interest income** that Yahoo is missing, or only has for an older year, is filled in from the filing.

The stock page says which filing it was checked against and links to it. Companies listed elsewhere, and ones that report in IFRS, are screened on Yahoo's figures alone. Set `SEC_USER_AGENT` in `.env` to a name and contact email, which the SEC asks every program to give.

| Standard | Divided by | Debt | Cash | Receivables + cash | Impermissible income |
|---|---|---|---|---|---|
| AAOIFI (default) | market cap | 30% | 30% | not checked | 5% |
| FTSE | total assets | 33.333% | 33.333% | 50% | 5% |
| MSCI | total assets | 33.33% | 33.33% | 33.33% | 5% |

All limits live in `config.yaml`, nothing is hard-coded.

### Standard and strict mode

Every stock comes out as compliant, doubtful or excluded.

- **Standard mode** (the default): doubtful stocks pass, with a "check by hand" warning.
- **Strict mode:** only compliant stocks pass.

A stock is doubtful when its industry needs a manual check, or when it doesn't disclose interest income at all.

### Fail closed

Missing, stale or unclear data means the stock is excluded, in both modes. Financial data counts as stale after 120 days and market cap after 1 day. A negative number where one can't be negative is treated as bad data.

Some companies stop reporting interest income. Clearsift then uses the newest report that has it, as long as it's no more than 3 years older than the latest report (`max_interest_income_age_years` in `config.yaml`). An older figure under the limit passes, and the page says which year it's from. Set `trust_older_interest_income: false` to make those stocks doubtful instead. If there's nothing that recent, interest income counts as not disclosed.

## Purification

A compliant company can still earn a small amount of impermissible income, up to 5% of revenue. Investors give that share of their dividends to charity, which is called purification.

For every stock that passes, Clearsift shows the share to give away, e.g. `purify 0.98% of dividends`. If the figure comes from an older report it says which year. If the company doesn't disclose interest income, it says it can't work it out.

Percentages and amounts always round up, so you never give less than you should. That means the purification figure can be a little higher than the interest income line in the screen output. For example, MSFT shows interest income at 0.99% of revenue but `purify 1.00% of dividends`, because the real ratio sits between the two.

## Limitations

- **Free data:** Yahoo Finance data can be incomplete or wrong. US companies are checked against their SEC filing, and Clearsift excludes what it can't trust, but it can't catch every mistake.
- **Interest income only:** it's the only impermissible income measured. Income from other sources, like a side business, isn't counted, so treat the purification figure as a minimum.
- **Undisclosed interest income:** some companies don't report it. Those stocks are doubtful and need checking by hand.
- **Not advice:** Clearsift is not financial advice or a religious ruling. Check important decisions with a qualified scholar or adviser.

## Discover list

The Discover page screens the stocks and funds in `universe.yaml`: about 770 of them, covering the S&P 500, the Nasdaq 100, the FTSE 100, big overseas companies listed in the US, and Sharia-certified funds. Edit it to add or remove any. Running it yourself, the first visit each day fetches fresh figures for all of them, which can take ten minutes or so. The page fills in as it goes, and after that it's instant. On the live demo it's already done.

## Development

Run the API and the front end separately, so the page reloads as you edit:

```
clearsift serve
```

```
cd web
npm run dev
```

Then open http://localhost:5173. Vite passes every `/api` request on to `clearsift serve`.

The web app only reads data, it can't place or change anything.

### Tests

```
pytest
ruff check .
mypy
cd web
npm run lint
npm run typecheck
npm test
```

GitHub Actions runs all of these on every push.

### The live demo

`.github/workflows/pages.yml` publishes the demo to GitHub Pages on every push to main and every morning. It screens the Discover list with `scripts/build_static.py`, saves the results as JSON, and builds the web app with `npm run build:site`, which reads those files instead of calling a server. The portfolio page shows the made-up account from the demo server, never a real one. If Yahoo Finance throttles the build, it backs off and retries, keeps yesterday's figures for anything still missing, and if more than half is missing the job fails and yesterday's site stays up.

### Screenshots

`npm run screenshots` in `web/` rebuilds the app, starts the demo server and saves fresh screenshots to `docs/screenshots/`. Run `npx playwright install chromium` once first.

### Project structure

```
src/clearsift/
  api/          FastAPI app, read-only apart from the key form, serves the built web app too
  data/         Yahoo Finance and SEC fetching, and the SQLite caches
  screening/    business activity, ratio checks, purification
  t212/         read-only Trading 212 client and ticker conversion
  cli.py        clearsift screen, portfolio and serve
  discover.py   background screening for the Discover page
web/src/
  pages/        Discover, Watchlist, Portfolio, Stock, How it works
  components/   the sieve, ratio bars, price chart, command palette
  lib/          wording and maths, all with tests
scripts/demo_server.py   the app on made-up data
config.yaml     standards, limits and excluded sectors
universe.yaml   the Discover list
```

## Roadmap

- **Ratings:** Buy, Hold or Sell for compliant stocks, with reasons.
- **Backtesting:** test whether the ratings beat a halal benchmark.
- **Alerts:** a message when something you hold stops passing.

## Licence

MIT, see [LICENSE](LICENSE).
