from __future__ import annotations

import json
import re
import sqlite3
from collections.abc import Callable
from contextlib import closing
from dataclasses import asdict, dataclass, fields
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import yfinance as yf

from clearsift.data.fetcher import clean_number

DEFAULT_STATS_PATH = Path("data/stats.db")
# prices and ratios like P/E move every day, so a day old is the most we'll show
MAX_STATS_AGE = timedelta(days=1)
_SCHEMA_VERSION = 3
_WEB_ADDRESS = re.compile(r"https?://[^\s\"'<>]{3,200}")


@dataclass(frozen=True)
class StockStats:
    """The numbers people look at to judge a price. Any of them can be missing."""

    currency: str | None = None
    price: float | None = None
    previous_close: float | None = None
    market_cap: float | None = None
    trailing_pe: float | None = None
    forward_pe: float | None = None
    peg: float | None = None
    price_to_book: float | None = None
    price_to_sales: float | None = None
    ev_to_ebitda: float | None = None
    # as fractions, e.g. 0.012 for 1.2%
    dividend_yield: float | None = None
    profit_margin: float | None = None
    revenue_growth: float | None = None
    earnings_growth: float | None = None
    return_on_equity: float | None = None
    eps: float | None = None
    forward_eps: float | None = None
    book_value: float | None = None
    beta: float | None = None
    week52_low: float | None = None
    week52_high: float | None = None
    target_mean: float | None = None
    target_low: float | None = None
    target_high: float | None = None
    analysts: int | None = None
    # yfinance's word for the analysts' average view, e.g. "buy" or "hold"
    recommendation: str | None = None
    # the company's own site, where its reports usually are
    website: str | None = None
    ir_website: str | None = None
    country: str | None = None
    # the currency the reports are in, which can differ from the share price's
    financial_currency: str | None = None
    # ISO date of the next results, only when it's still to come
    earnings_date: str | None = None


# our name, then yfinance's keys to try in order
_NUMBERS: dict[str, tuple[str, ...]] = {
    "price": ("currentPrice", "regularMarketPrice"),
    "previous_close": ("previousClose", "regularMarketPreviousClose"),
    "market_cap": ("marketCap",),
    "trailing_pe": ("trailingPE",),
    "forward_pe": ("forwardPE",),
    "peg": ("trailingPegRatio", "pegRatio"),
    "price_to_book": ("priceToBook",),
    "price_to_sales": ("priceToSalesTrailing12Months",),
    "ev_to_ebitda": ("enterpriseToEbitda",),
    # the trailing one is always a fraction, unlike dividendYield which changed between versions
    "dividend_yield": ("trailingAnnualDividendYield",),
    "profit_margin": ("profitMargins",),
    "revenue_growth": ("revenueGrowth",),
    "earnings_growth": ("earningsGrowth",),
    "return_on_equity": ("returnOnEquity",),
    "eps": ("trailingEps",),
    "forward_eps": ("forwardEps",),
    "book_value": ("bookValue",),
    "beta": ("beta",),
    "week52_low": ("fiftyTwoWeekLow",),
    "week52_high": ("fiftyTwoWeekHigh",),
    "target_mean": ("targetMeanPrice",),
    "target_low": ("targetLowPrice",),
    "target_high": ("targetHighPrice",),
}

# a figure this far out is almost always a data error, not a real company
_LIMITS: dict[str, float] = {
    "trailing_pe": 5000,
    "forward_pe": 5000,
    "peg": 100,
    "price_to_book": 1000,
    "price_to_sales": 1000,
    "ev_to_ebitda": 5000,
}


def stats_from_info(info: dict[str, Any], today: date | None = None) -> StockStats:
    """Pick the useful numbers out of yfinance's info, dropping anything that looks wrong."""
    values: dict[str, Any] = {}
    for name, keys in _NUMBERS.items():
        for key in keys:
            number = clean_number(info.get(key))
            if number is not None:
                values[name] = number
                break
        limit = _LIMITS.get(name)
        if limit is not None and name in values and abs(values[name]) > limit:
            del values[name]
    analysts = clean_number(info.get("numberOfAnalystOpinions"))
    if analysts is not None and analysts > 0:
        values["analysts"] = int(analysts)
    recommendation = info.get("recommendationKey")
    if isinstance(recommendation, str) and recommendation not in ("", "none"):
        values["recommendation"] = recommendation
    currency = info.get("currency")
    if isinstance(currency, str) and currency:
        values["currency"] = currency
    # only ordinary web addresses, so nothing odd ends up behind a link
    for key, name in (("website", "website"), ("irWebsite", "ir_website")):
        address = info.get(key)
        if isinstance(address, str) and _WEB_ADDRESS.fullmatch(address.strip()):
            values[name] = address.strip()
    reported = info.get("financialCurrency")
    if isinstance(reported, str) and re.fullmatch(r"[A-Z]{3}", reported):
        values["financial_currency"] = reported
    country = info.get("country")
    if isinstance(country, str) and country.strip():
        values["country"] = country.strip()
    when = _next_earnings(info, today or datetime.now(UTC).date())
    if when is not None:
        values["earnings_date"] = when.isoformat()
    return StockStats(**values)


def _next_earnings(info: dict[str, Any], today: date) -> date | None:
    # the start of the window is the safer guess when only a range is known
    for key in ("earningsTimestampStart", "earningsTimestamp"):
        stamp = clean_number(info.get(key))
        if stamp is None or stamp <= 0:
            continue
        try:
            day = datetime.fromtimestamp(stamp, UTC).date()
        except (OverflowError, OSError, ValueError):
            continue
        if today <= day <= today + timedelta(days=200):
            return day
    return None


def fetch_stats(ticker: str) -> StockStats | None:
    """Get a stock's key numbers from yfinance, or None if it gives nothing."""
    try:
        info = yf.Ticker(ticker).info or {}
    except Exception:
        return None
    stats = stats_from_info(info)
    return None if stats == StockStats() else stats


def get_stats(
    ticker: str,
    *,
    db_path: Path = DEFAULT_STATS_PATH,
    fetch: Callable[[str], StockStats | None] = fetch_stats,
    now: datetime | None = None,
    refresh: bool = False,
) -> StockStats | None:
    """Return a stock's key numbers from a day-long cache, or fetch fresh ones."""
    moment = now or datetime.now(UTC)
    if not refresh and db_path.exists():
        cached = _load(ticker, db_path, moment)
        if cached is not None:
            return cached
    fresh = fetch(ticker)
    if fresh is not None:
        with closing(_connect(db_path)) as conn, conn:
            conn.execute(
                "INSERT OR REPLACE INTO stats (ticker, body, fetched_at) VALUES (?, ?, ?)",
                (ticker, json.dumps(asdict(fresh)), moment.astimezone(UTC).isoformat()),
            )
    return fresh


def _load(ticker: str, db_path: Path, now: datetime) -> StockStats | None:
    with closing(_connect(db_path)) as conn:
        row = conn.execute(
            "SELECT body, fetched_at FROM stats WHERE ticker = ?", (ticker,)
        ).fetchone()
    if row is None:
        return None
    try:
        fetched_at = datetime.fromisoformat(row[1])
        body = json.loads(row[0])
        known = {f.name for f in fields(StockStats)}
        stats = StockStats(**{k: v for k, v in body.items() if k in known})
    except (TypeError, ValueError):
        # a broken row is just fetched again
        return None
    age = now - fetched_at
    if fetched_at.tzinfo is None or age < timedelta(0) or age >= MAX_STATS_AGE:
        return None
    return stats


def _connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    if conn.execute("PRAGMA user_version").fetchone()[0] != _SCHEMA_VERSION:
        conn.execute("DROP TABLE IF EXISTS stats")
        conn.execute(f"PRAGMA user_version = {_SCHEMA_VERSION}")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS stats "
        "(ticker TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at TEXT NOT NULL)"
    )
    return conn
