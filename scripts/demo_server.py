"""Run Clearsift on made-up data, so it can be shown off without a Trading 212 key or internet."""

from __future__ import annotations

import math
import random
import sys
import tempfile
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import uvicorn

from clearsift.api.app import HOST, PORT, WEB_DIR, create_app
from clearsift.data.history import YearFigures
from clearsift.data.models import CompanyFinancials
from clearsift.data.prices import IntradayPoint, PricePoint, thin_closes
from clearsift.data.stats import StockStats
from clearsift.t212.models import Dividend, Position

# every figure here is invented. They're roughly the right size so the pages look real,
# but none of it should be read as what these companies actually report
COMPANIES: dict[str, dict[str, Any]] = {
    "AAPL": {
        "company_name": "Apple Inc.",
        "sector": "Technology",
        "industry": "Consumer Electronics",
        "market_cap": 3.4e12,
        "total_debt": 6.46e10,
        "cash_and_short_term_investments": 3.88e10,
        "total_revenue": 3.9e11,
        # newer reports leave interest income out, so this one leans on an older year
        "interest_income": 3.75e9,
        "interest_income_revenue": 3.83e11,
        "interest_income_year": 2023,
        "total_assets": 3.6e11,
        "accounts_receivable": 6.6e10,
        "balance_sheet_debt": 9.8e10,
        "balance_sheet_cash": 6.5e10,
    },
    "MSFT": {
        "company_name": "Microsoft Corporation",
        "sector": "Technology",
        "industry": "Software - Infrastructure",
        "market_cap": 3.1e12,
        "total_debt": 1.01e11,
        "cash_and_short_term_investments": 6.05e10,
        "total_revenue": 2.8e11,
        "interest_income": 2.77e9,
        "interest_income_revenue": 2.8e11,
        "total_assets": 6.2e11,
        "accounts_receivable": 6.9e10,
        "balance_sheet_debt": 1.0e11,
        "balance_sheet_cash": 7.5e10,
    },
    "NVDA": {
        "company_name": "NVIDIA Corporation",
        "sector": "Technology",
        "industry": "Semiconductors",
        "market_cap": 3.3e12,
        "total_debt": 1.05e10,
        "cash_and_short_term_investments": 4.3e10,
        "total_revenue": 1.3e11,
        "interest_income": 1.8e9,
        "interest_income_revenue": 1.3e11,
        "total_assets": 1.1e11,
        "accounts_receivable": 2.3e10,
        "balance_sheet_debt": 1.05e10,
        "balance_sheet_cash": 4.3e10,
    },
    "TSLA": {
        "company_name": "Tesla, Inc.",
        "sector": "Consumer Cyclical",
        "industry": "Auto Manufacturers",
        "market_cap": 1.0e12,
        "total_debt": 1.3e10,
        "cash_and_short_term_investments": 3.6e10,
        "total_revenue": 9.7e10,
        "interest_income": 1.6e9,
        "interest_income_revenue": 9.7e10,
        "total_assets": 1.2e11,
        "accounts_receivable": 4.4e9,
        "balance_sheet_debt": 1.3e10,
        "balance_sheet_cash": 3.6e10,
    },
    "XOM": {
        "company_name": "Exxon Mobil Corporation",
        "sector": "Energy",
        "industry": "Oil & Gas Integrated",
        "market_cap": 4.8e11,
        "total_debt": 4.1e10,
        "cash_and_short_term_investments": 2.3e10,
        "total_revenue": 3.4e11,
        "interest_income": 1.4e9,
        "interest_income_revenue": 3.4e11,
        "total_assets": 4.5e11,
        "accounts_receivable": 4.3e10,
        "balance_sheet_debt": 4.1e10,
        "balance_sheet_cash": 2.3e10,
    },
    "JPM": {
        "company_name": "JPMorgan Chase & Co.",
        "sector": "Financial Services",
        "industry": "Banks - Diversified",
        "market_cap": 6.9e11,
        "total_debt": 4.9e11,
        "cash_and_short_term_investments": 1.4e12,
        "total_revenue": 1.6e11,
        "interest_income": 1.9e11,
        "interest_income_revenue": 1.6e11,
        "total_assets": 4.0e12,
        "accounts_receivable": 1.0e11,
        "balance_sheet_debt": 4.9e11,
        "balance_sheet_cash": 1.4e12,
    },
    "BUD": {
        "company_name": "Anheuser-Busch InBev SA/NV",
        "sector": "Consumer Defensive",
        "industry": "Beverages - Brewers",
        "market_cap": 1.1e11,
        "total_debt": 7.9e10,
        "cash_and_short_term_investments": 1.1e10,
        "total_revenue": 5.9e10,
        "interest_income": 6.0e8,
        "interest_income_revenue": 5.9e10,
        "total_assets": 2.1e11,
        "accounts_receivable": 4.5e9,
        "balance_sheet_debt": 7.9e10,
        "balance_sheet_cash": 1.1e10,
    },
}

# more made-up companies for the Discover page: name, sector, industry, and debt, cash and
# interest income as shares of market value and revenue
EXTRA: dict[str, tuple[str, str, str, float, float, float]] = {
    "AVGO": ("Broadcom Inc.", "Technology", "Semiconductors", 0.062, 0.009, 0.004),
    "ORCL": ("Oracle Corporation", "Technology", "Software - Infrastructure", 0.21, 0.02, 0.006),
    "ADBE": ("Adobe Inc.", "Technology", "Software - Application", 0.031, 0.04, 0.012),
    "AMD": ("Advanced Micro Devices, Inc.", "Technology", "Semiconductors", 0.008, 0.024, 0.007),
    "ASML": (
        "ASML Holding N.V.",
        "Technology",
        "Semiconductor Equipment & Materials",
        0.012,
        0.03,
        0.003,
    ),
    "CRM": ("Salesforce, Inc.", "Technology", "Software - Application", 0.04, 0.05, 0.011),
    "GOOGL": (
        "Alphabet Inc.",
        "Communication Services",
        "Internet Content & Information",
        0.011,
        0.042,
        0.021,
    ),
    "META": (
        "Meta Platforms, Inc.",
        "Communication Services",
        "Internet Content & Information",
        0.017,
        0.045,
        0.014,
    ),
    "NFLX": ("Netflix, Inc.", "Communication Services", "Entertainment", 0.044, 0.02, 0.009),
    "AMZN": ("Amazon.com, Inc.", "Consumer Cyclical", "Internet Retail", 0.025, 0.04, 0.007),
    "NKE": ("NIKE, Inc.", "Consumer Cyclical", "Footwear & Accessories", 0.09, 0.095, 0.006),
    "COST": (
        "Costco Wholesale Corporation",
        "Consumer Defensive",
        "Discount Stores",
        0.014,
        0.03,
        0.002,
    ),
    "PG": (
        "The Procter & Gamble Company",
        "Consumer Defensive",
        "Household & Personal Products",
        0.088,
        0.024,
        0.002,
    ),
    "PM": ("Philip Morris International Inc.", "Consumer Defensive", "Tobacco", 0.2, 0.02, 0.003),
    "LLY": (
        "Eli Lilly and Company",
        "Healthcare",
        "Drug Manufacturers - General",
        0.04,
        0.005,
        0.002,
    ),
    "JNJ": ("Johnson & Johnson", "Healthcare", "Drug Manufacturers - General", 0.09, 0.06, 0.012),
    "ISRG": (
        "Intuitive Surgical, Inc.",
        "Healthcare",
        "Medical Instruments & Supplies",
        0.0,
        0.04,
        0.03,
    ),
    "UNH": ("UnitedHealth Group Incorporated", "Healthcare", "Healthcare Plans", 0.17, 0.08, 0.02),
    "CAT": (
        "Caterpillar Inc.",
        "Industrials",
        "Farm & Heavy Construction Machinery",
        0.21,
        0.04,
        0.009,
    ),
    "LMT": ("Lockheed Martin Corporation", "Industrials", "Aerospace & Defense", 0.17, 0.02, 0.001),
    "UNP": ("Union Pacific Corporation", "Industrials", "Railroads", 0.23, 0.007, 0.001),
    "LIN": ("Linde plc", "Basic Materials", "Specialty Chemicals", 0.09, 0.02, 0.01),
    "NEM": ("Newmont Corporation", "Basic Materials", "Gold", 0.13, 0.05, 0.008),
    "PLD": ("Prologis, Inc.", "Real Estate", "REIT - Industrial", 0.27, 0.005, 0.004),
    "V": ("Visa Inc.", "Financial Services", "Credit Services", 0.03, 0.03, 0.04),
    "NEE": (
        "NextEra Energy, Inc.",
        "Utilities",
        "Utilities - Regulated Electric",
        0.55,
        0.01,
        0.003,
    ),
}

FUNDS = {
    "IGDA.L": "iShares MSCI World Islamic UCITS ETF",
    "ISUS.L": "iShares MSCI USA Islamic UCITS ETF",
    "SPUS": "SP Funds S&P 500 Sharia Industry Exclusions ETF",
    "HLAL": "Wahed FTSE USA Shariah ETF",
}

# made-up holdings, never anyone's real account
POSITIONS = [
    Position("AAPL_US_EQ", 12.5, 182.40, 254.10, "USD"),
    Position("MSFT_US_EQ", 4.0, 390.00, 478.20, "USD"),
    Position("NVDA_US_EQ", 20.0, 95.10, 176.40, "USD"),
    Position("IGDAl_EQ", 30.0, 62.10, 71.80, "GBP"),
    Position("BUD_US_EQ", 6.0, 61.00, 58.30, "USD"),
    Position("SAP_DE_EQ", 3.0, 190.00, 231.00, "EUR"),
]

# where each made-up price line ends, so the chart roughly matches the holdings
LAST_PRICE = {"AAPL": 254.1, "MSFT": 478.2, "NVDA": 176.4, "TSLA": 412.0, "XOM": 111.3}


def fake_get(ticker: str, **kwargs: Any) -> CompanyFinancials:
    """Return made-up financials, or nothing at all for a ticker the demo doesn't know."""
    ticker = ticker.strip().upper()
    if ticker in FUNDS:
        return CompanyFinancials(ticker, company_name=FUNDS[ticker], quote_type="ETF")
    figures = COMPANIES.get(ticker) or _extra(ticker)
    if figures is None:
        return CompanyFinancials(ticker)
    figures = {"quote_type": "EQUITY", "latest_income_statement_year": 2025, **figures}
    figures.setdefault("interest_income_year", 2025)
    return CompanyFinancials(ticker, **figures)


def _extra(ticker: str) -> dict[str, Any] | None:
    if ticker not in EXTRA:
        return None
    name, sector, industry, debt, cash, interest = EXTRA[ticker]
    cap, revenue = 5.0e11, 1.0e11
    return {
        "company_name": name,
        "sector": sector,
        "industry": industry,
        "market_cap": cap,
        "total_debt": debt * cap,
        "cash_and_short_term_investments": cash * cap,
        "total_revenue": revenue,
        "interest_income": interest * revenue,
        "interest_income_revenue": revenue,
        # total assets a bit under market value, as for most big companies
        "total_assets": cap * 0.6,
        "accounts_receivable": cap * 0.03,
        "balance_sheet_debt": debt * cap,
        "balance_sheet_cash": cash * cap,
    }


def demo_universe() -> Path:
    """Write the Discover list for the demo, made of the companies it has figures for."""
    path = Path(tempfile.gettempdir()) / "clearsift-demo-universe.yaml"
    path.write_text(
        "stocks: [" + ", ".join([*COMPANIES, *EXTRA]) + "]\nfunds: [" + ", ".join(FUNDS) + "]\n"
    )
    return path


def fake_prices(ticker: str, **kwargs: Any) -> list[PricePoint]:
    """Make a year of believable daily closes, the same every run for the same ticker."""
    end = LAST_PRICE.get(ticker.upper())
    if end is None:
        return []
    rng = random.Random(ticker)
    # eight years, so the 5Y and Max views have something to show
    days = [date.today() - timedelta(days=n) for n in range(365 * 8, -1, -1)]
    days = [d for d in days if d.weekday() < 5]
    walk = [0.0]
    for _ in days[1:]:
        walk.append(walk[-1] + rng.gauss(0.0009, 0.016))
    # shift the walk so it finishes on the price above
    shift = math.log(end) - walk[-1]
    points = [PricePoint(d, round(math.exp(w + shift), 2)) for d, w in zip(days, walk, strict=True)]
    # thinned the same way real prices are, monthly before the last five years
    return thin_closes(points)


def fake_intraday(ticker: str, **kwargs: Any) -> list[IntradayPoint]:
    """Make a believable last trading day, every 5 minutes, ending on the latest close."""
    closes = fake_prices(ticker)
    if not closes:
        return []
    rng = random.Random(f"{ticker}-day")
    day = closes[-1].day
    # 9:30 to 16:00 in New York is 14:30 to 21:00 UTC most of the year
    start = datetime(day.year, day.month, day.day, 14, 30, tzinfo=UTC)
    walk = [0.0]
    for _ in range(77):
        walk.append(walk[-1] + rng.gauss(0, 0.0015))
    shift = closes[-1].close / math.exp(walk[-1])
    return [
        IntradayPoint(start + timedelta(minutes=5 * i), round(shift * math.exp(w), 2))
        for i, w in enumerate(walk)
    ]


def fake_stats(ticker: str, **kwargs: Any) -> StockStats | None:
    """Make up plausible key numbers, the same every run for the same ticker."""
    closes = fake_prices(ticker)
    if not closes:
        return None
    rng = random.Random(f"{ticker}-stats")
    price = closes[-1].close
    year = [p.close for p in closes[-252:]]
    eps = round(price / rng.uniform(18, 45), 2)
    return StockStats(
        currency="USD",
        price=price,
        previous_close=closes[-2].close,
        market_cap=COMPANIES.get(ticker, {}).get("market_cap") or 5.0e11,
        trailing_pe=round(price / eps, 2),
        forward_pe=round(price / (eps * rng.uniform(1.05, 1.3)), 2),
        peg=round(rng.uniform(0.9, 3.2), 2),
        price_to_book=round(rng.uniform(3, 40), 2),
        price_to_sales=round(rng.uniform(2, 20), 2),
        ev_to_ebitda=round(rng.uniform(10, 40), 2),
        dividend_yield=round(rng.uniform(0, 0.02), 4),
        profit_margin=round(rng.uniform(0.08, 0.45), 3),
        revenue_growth=round(rng.uniform(-0.05, 0.3), 3),
        earnings_growth=round(rng.uniform(-0.1, 0.4), 3),
        return_on_equity=round(rng.uniform(0.1, 0.6), 3),
        eps=eps,
        forward_eps=round(eps * 1.12, 2),
        book_value=round(price / rng.uniform(4, 30), 2),
        beta=round(rng.uniform(0.7, 1.8), 2),
        week52_low=min(year),
        week52_high=max(year),
        target_mean=round(price * rng.uniform(0.9, 1.25), 2),
        target_low=round(price * rng.uniform(0.6, 0.9), 2),
        target_high=round(price * rng.uniform(1.25, 1.6), 2),
        analysts=rng.randint(12, 50),
        recommendation=rng.choice(["buy", "buy", "hold", "strong_buy"]),
        earnings_date=(date.today() + timedelta(days=rng.randint(6, 80))).isoformat(),
    )


def fake_history(ticker: str, **kwargs: Any) -> list[YearFigures]:
    """Make up four years of figures that end at the made-up latest ones."""
    latest = fake_get(ticker)
    if latest.total_revenue is None:
        return []
    rng = random.Random(f"{ticker}-years")
    margin = rng.uniform(0.08, 0.35)
    years: list[YearFigures] = []
    revenue = latest.total_revenue
    debt = latest.total_debt or 0.0
    cash = latest.cash_and_short_term_investments or 0.0
    for year in range(2025, 2021, -1):
        years.append(
            YearFigures(
                year=year,
                revenue=round(revenue),
                net_income=round(revenue * margin * rng.uniform(0.8, 1.15)),
                total_debt=round(debt),
                cash=round(cash),
            )
        )
        revenue /= rng.uniform(1.02, 1.2)
        debt *= rng.uniform(0.85, 1.15)
        cash *= rng.uniform(0.8, 1.1)
    return years[::-1]


class FakeClient:
    """Stands in for the Trading 212 client."""

    def positions(self) -> list[Position]:
        return list(POSITIONS)

    def dividends(self) -> list[Dividend]:
        # a few made-up payments over the last year, in the account's currency
        today = datetime.now(UTC)
        made_up = [("AAPL_US_EQ", 2.41), ("MSFT_US_EQ", 2.65), ("NVDA_US_EQ", 0.16)]
        return [
            Dividend(
                ticker,
                round(amount * (1 + 0.02 * quarter), 2),
                "GBP",
                None,
                None,
                today - timedelta(days=40 + 91 * quarter),
            )
            for ticker, amount in made_up
            for quarter in range(4)
        ]

    def close(self) -> None:
        pass


def main() -> None:
    web_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else WEB_DIR
    app = create_app(
        "config.yaml",
        get=fake_get,
        make_client=FakeClient,
        get_prices=fake_prices,
        get_day=fake_intraday,
        get_key_stats=fake_stats,
        # made-up headlines about real companies would mislead, so the demo shows none
        get_headlines=lambda ticker, **kwargs: [],
        get_years=fake_history,
        get_reports=lambda ticker, **kwargs: [],
        web_dir=web_dir,
        universe_path=demo_universe(),
    )
    print(f"Demo running on made-up data at http://{HOST}:{PORT}")
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")


if __name__ == "__main__":
    main()
