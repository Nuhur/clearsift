from __future__ import annotations

import json
import sqlite3
from collections.abc import Callable
from contextlib import closing
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import yfinance as yf

from clearsift.data.fetcher import clean_number

DEFAULT_HISTORY_PATH = Path("data/history.db")
# yearly reports only change a few times a year, so a week old is fine
MAX_HISTORY_AGE = timedelta(days=7)
_SCHEMA_VERSION = 1
# yfinance gives about four years, keep a little room in case it gives more
MAX_YEARS = 6

# companies report these under different rows, so try each in order
_REVENUE_ROWS = ("Total Revenue", "Operating Revenue")
_PROFIT_ROWS = ("Net Income", "Net Income Common Stockholders")
_DEBT_ROWS = ("Total Debt",)
_CASH_ROWS = (
    "Cash Cash Equivalents And Short Term Investments",
    "Cash And Cash Equivalents",
)


@dataclass(frozen=True)
class YearFigures:
    """One year of the annual report. Any figure can be missing."""

    year: int
    revenue: float | None = None
    net_income: float | None = None
    total_debt: float | None = None
    cash: float | None = None


def _rows(frame: Any, names: tuple[str, ...]) -> dict[int, float]:
    """Pick the first row that exists and give its values by year."""
    if frame is None or getattr(frame, "empty", True):
        return {}
    for name in names:
        if name not in frame.index:
            continue
        values: dict[int, float] = {}
        for column, raw in frame.loc[name].items():
            year = getattr(column, "year", None)
            number = clean_number(raw)
            if isinstance(year, int) and number is not None and year not in values:
                values[year] = number
        if values:
            return values
    return {}


def history_from_frames(income: Any, balance: Any) -> list[YearFigures]:
    """Line up the income statement and balance sheet by year, oldest first."""
    revenue = _rows(income, _REVENUE_ROWS)
    profit = _rows(income, _PROFIT_ROWS)
    debt = _rows(balance, _DEBT_ROWS)
    cash = _rows(balance, _CASH_ROWS)
    years = sorted(set(revenue) | set(profit) | set(debt) | set(cash))[-MAX_YEARS:]
    return [
        YearFigures(
            year=year,
            revenue=revenue.get(year),
            net_income=profit.get(year),
            total_debt=debt.get(year),
            cash=cash.get(year),
        )
        for year in years
    ]


def fetch_history(ticker: str) -> list[YearFigures]:
    """Get a few years of revenue, profit, debt and cash from yfinance."""
    try:
        stock = yf.Ticker(ticker)
        return history_from_frames(stock.income_stmt, stock.balance_sheet)
    except Exception:
        # the charts are an extra, so nothing to show is fine
        return []


def get_history(
    ticker: str,
    *,
    db_path: Path = DEFAULT_HISTORY_PATH,
    fetch: Callable[[str], list[YearFigures]] = fetch_history,
    now: datetime | None = None,
    refresh: bool = False,
) -> list[YearFigures]:
    """Return a stock's yearly figures from a week-long cache, or fetch fresh ones."""
    moment = now or datetime.now(UTC)
    if not refresh and db_path.exists():
        cached = _load(ticker, db_path, moment)
        if cached is not None:
            return cached
    fresh = fetch(ticker)
    # an empty answer is usually Yahoo saying slow down, so it's never cached
    if fresh:
        with closing(_connect(db_path)) as conn, conn:
            conn.execute(
                "INSERT OR REPLACE INTO history (ticker, body, fetched_at) VALUES (?, ?, ?)",
                (
                    ticker,
                    json.dumps([asdict(year) for year in fresh]),
                    moment.astimezone(UTC).isoformat(),
                ),
            )
    return fresh


def _load(ticker: str, db_path: Path, now: datetime) -> list[YearFigures] | None:
    with closing(_connect(db_path)) as conn:
        row = conn.execute(
            "SELECT body, fetched_at FROM history WHERE ticker = ?", (ticker,)
        ).fetchone()
    if row is None:
        return None
    try:
        fetched_at = datetime.fromisoformat(row[1])
        years = [YearFigures(**item) for item in json.loads(row[0])]
    except (TypeError, ValueError):
        # a broken row is just fetched again
        return None
    age = now - fetched_at
    if fetched_at.tzinfo is None or age < timedelta(0) or age >= MAX_HISTORY_AGE:
        return None
    return years


def _connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    if conn.execute("PRAGMA user_version").fetchone()[0] != _SCHEMA_VERSION:
        conn.execute("DROP TABLE IF EXISTS history")
        conn.execute(f"PRAGMA user_version = {_SCHEMA_VERSION}")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS history "
        "(ticker TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at TEXT NOT NULL)"
    )
    return conn
