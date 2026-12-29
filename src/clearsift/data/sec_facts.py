"""Figures straight from a US company's annual report, from the SEC's free XBRL data.

Yahoo Finance's figures are good but second-hand. Every US-listed company files its
accounts with the SEC in a machine-readable form, so for those we read the same numbers
from the filing itself and combine them with Yahoo's in the cautious direction.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Callable
from dataclasses import asdict, dataclass, replace
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

from clearsift.data.fetcher import fetch_financials
from clearsift.data.filings import (
    ANNUAL_FORMS,
    DEFAULT_FILINGS_PATH,
    SecClient,
    _cached_tickers,
    _cik_for,
    _load,
    _save,
)
from clearsift.data.models import CompanyFinancials

FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json"
INDEX_URL = "https://www.sec.gov/Archives/edgar/data/{cik}/{accession}/"
# a new annual report comes once a year, so a week old is fine
MAX_FACTS_AGE = timedelta(days=7)

# the names companies use in their filings, most common first
_REVENUE = (
    "Revenues",
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "RevenueFromContractWithCustomerIncludingAssessedTax",
    "SalesRevenueNet",
)
_CASH_AND_INVESTMENTS = ("CashCashEquivalentsAndShortTermInvestments",)
_CASH = ("CashAndCashEquivalentsAtCarryingValue",)
_SHORT_TERM_INVESTMENTS = (
    "ShortTermInvestments",
    "MarketableSecuritiesCurrent",
    "AvailableForSaleSecuritiesDebtSecuritiesCurrent",
)
_SHORT_TERM_DEBT = ("CommercialPaper", "ShortTermBorrowings", "DebtCurrent")
_INTEREST_INCOME = (
    "InvestmentIncomeInterest",
    "InvestmentIncomeInterestAndDividend",
    "InterestIncomeOther",
)


@dataclass(frozen=True)
class SecFigures:
    """The figures in a company's latest annual report. Any of them can be missing."""

    form: str
    # ISO date of the balance sheet, the end of the year the report covers
    period_end: str
    url: str
    total_assets: float | None = None
    revenue: float | None = None
    debt: float | None = None
    cash: float | None = None
    receivables: float | None = None
    interest_income: float | None = None

    @property
    def year(self) -> int:
        return date.fromisoformat(self.period_end).year


def _entries(gaap: dict[str, Any], concept: str) -> list[dict[str, Any]]:
    units = gaap.get(concept, {}).get("units", {})
    rows = units.get("USD") if isinstance(units, dict) else None
    return [r for r in rows if isinstance(r, dict)] if isinstance(rows, list) else []


def _value(
    gaap: dict[str, Any], concepts: tuple[str, ...], accession: str, end: str, *, yearly: bool
) -> float | None:
    """The first concept the report gives, for the report's own year, not a comparative."""
    for concept in concepts:
        for row in _entries(gaap, concept):
            if row.get("accn") != accession or row.get("end") != end:
                continue
            if yearly:
                # income figures cover a period, and only a full year compares with revenue
                try:
                    days = (date.fromisoformat(end) - date.fromisoformat(row["start"])).days
                except (KeyError, TypeError, ValueError):
                    continue
                if not 350 <= days <= 380:
                    continue
            value = row.get("val")
            if isinstance(value, int | float) and not isinstance(value, bool) and value >= 0:
                return float(value)
    return None


def _sum(*parts: float | None) -> float | None:
    """Add up what's there, or None if nothing is."""
    present = [p for p in parts if p is not None]
    return sum(present) if present else None


def figures_from_facts(cik: int, facts: dict[str, Any]) -> SecFigures | None:
    """Read the latest annual report's figures out of the SEC's company facts."""
    gaap = facts.get("facts", {}).get("us-gaap")
    if not isinstance(gaap, dict):
        # companies reporting in IFRS use a different set of names, left to Yahoo for now
        return None
    reports = [
        r
        for r in _entries(gaap, "Assets")
        if r.get("form") in ANNUAL_FORMS and isinstance(r.get("end"), str) and r.get("accn")
    ]
    if not reports:
        return None
    # the newest year end, then the newest filing of it, in case it was amended
    latest = max(reports, key=lambda r: (r["end"], str(r.get("filed", ""))))
    accession, end = str(latest["accn"]), latest["end"]

    def at(*concepts: str) -> float | None:
        return _value(gaap, concepts, accession, end, yearly=False)

    cash = at(*_CASH_AND_INVESTMENTS)
    if cash is None:
        plain = at(*_CASH)
        cash = None if plain is None else plain + (at(*_SHORT_TERM_INVESTMENTS) or 0.0)
    long_term = at("LongTermDebt")
    if long_term is None:
        long_term = _sum(at("LongTermDebtNoncurrent"), at("LongTermDebtCurrent"))
    debt = _sum(long_term, at(*_SHORT_TERM_DEBT))
    receivables = at("ReceivablesNetCurrent")
    if receivables is None:
        receivables = _sum(at("AccountsReceivableNetCurrent"), at("NontradeReceivablesCurrent"))

    return SecFigures(
        form=str(latest.get("form")),
        period_end=end,
        url=INDEX_URL.format(cik=cik, accession=accession.replace("-", "")),
        total_assets=float(latest["val"]) if isinstance(latest.get("val"), int | float) else None,
        revenue=_value(gaap, _REVENUE, accession, end, yearly=True),
        debt=debt,
        cash=cash,
        receivables=receivables,
        interest_income=_value(gaap, _INTEREST_INCOME, accession, end, yearly=True),
    )


def get_sec_figures(
    ticker: str,
    *,
    db_path: Path = DEFAULT_FILINGS_PATH,
    client: Callable[[], SecClient] = SecClient,
    now: datetime | None = None,
) -> SecFigures | None:
    """A US company's latest annual figures from the SEC, cached for a week, or None."""
    # tickers with a dot are listed elsewhere, e.g. VOD.L, and don't file with the SEC
    if "." in ticker or ticker.startswith("^"):
        return None
    moment = now or datetime.now(UTC)
    key = f"facts:{ticker}"
    cached = _load(db_path, key, moment, MAX_FACTS_AGE) if db_path.exists() else None
    if isinstance(cached, dict):
        try:
            return SecFigures(**cached) if cached else None
        except TypeError:
            pass
    try:
        sec = client()
    except Exception:
        return None
    try:
        cik = _cik_for(ticker, _cached_tickers(db_path, moment, sec))
        figures = (
            None if cik is None else figures_from_facts(cik, sec.get(FACTS_URL.format(cik=cik)))
        )
    except Exception:
        # the SEC being down just means going by Yahoo alone, and asking again next time
        return None
    finally:
        sec.close()
    # remember "nothing there" too, so a company that doesn't file isn't asked about every day
    try:
        _save(db_path, key, asdict(figures) if figures else {}, moment)
    except sqlite3.Error:
        # not caching it only means asking the SEC again next time
        pass
    return figures


def _cautious(yahoo: float | None, sec: float | None) -> float | None:
    """The bigger of the two, so a stock never passes on the smaller number."""
    if yahoo is None:
        return sec
    if sec is None:
        return yahoo
    return max(yahoo, sec)


def apply_sec(financials: CompanyFinancials, sec: SecFigures | None) -> CompanyFinancials:
    """Combine Yahoo's figures with the filing's, always in the stricter direction.

    Debt, cash, receivables and interest income take the larger of the two. Total assets
    and revenue, which the ratios divide by, come from the filing itself when it has them.
    """
    if sec is None or financials.is_fund:
        return financials
    changes: dict[str, Any] = {
        "total_assets": sec.total_assets
        if sec.total_assets is not None
        else financials.total_assets,
        "balance_sheet_debt": _cautious(financials.balance_sheet_debt, sec.debt),
        "balance_sheet_cash": _cautious(financials.balance_sheet_cash, sec.cash),
        "accounts_receivable": _cautious(financials.accounts_receivable, sec.receivables),
        "total_debt": _cautious(financials.total_debt, sec.debt),
        "cash_and_short_term_investments": _cautious(
            financials.cash_and_short_term_investments, sec.cash
        ),
    }
    if sec.interest_income is not None and sec.revenue is not None and sec.revenue > 0:
        year = financials.interest_income_year
        if year is None or sec.year > year:
            # the filing has a newer year than Yahoo does, so use its pair of figures
            changes.update(
                interest_income=sec.interest_income,
                interest_income_revenue=sec.revenue,
                interest_income_year=sec.year,
            )
        elif sec.year == year:
            changes.update(
                interest_income=_cautious(financials.interest_income, sec.interest_income),
                interest_income_revenue=sec.revenue,
            )
        latest = financials.latest_income_statement_year
        changes["latest_income_statement_year"] = max(latest or sec.year, sec.year)
    changes.update(sec_form=sec.form, sec_period=sec.period_end, sec_url=sec.url)
    return replace(financials, **changes)


def fetch_with_sec(ticker: str) -> CompanyFinancials:
    """Yahoo's figures, checked against the SEC filing for companies that file there."""
    financials = fetch_financials(ticker)
    if financials.has_no_data or financials.is_fund:
        return financials
    return apply_sec(financials, get_sec_figures(ticker))
