from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

from clearsift.data.filings import SecClient
from clearsift.data.models import CompanyFinancials
from clearsift.data.sec_facts import SecFigures, apply_sec, figures_from_facts, get_sec_figures

AGENT = "Clearsift test@example.com"
NOW = datetime(2026, 12, 29, tzinfo=UTC)
NEW, OLD = "0000320193-25-000079", "0000320193-24-000123"


def _point(val: float, end: str, accn: str = NEW, start: str | None = None, form: str = "10-K"):
    row: dict[str, Any] = {
        "val": val,
        "end": end,
        "accn": accn,
        "form": form,
        "filed": "2025-10-31",
    }
    if start is not None:
        row["start"] = start
    return row


def _facts(**concepts: list[dict[str, Any]]) -> dict[str, Any]:
    return {"facts": {"us-gaap": {k: {"units": {"USD": v}} for k, v in concepts.items()}}}


END = "2025-09-27"
FACTS = _facts(
    Assets=[_point(300.0, "2024-09-28", OLD), _point(360.0, END), _point(350.0, "2024-09-28")],
    RevenueFromContractWithCustomerExcludingAssessedTax=[
        # a quarter inside the same filing, which mustn't be taken for the year
        _point(90.0, END, start="2025-06-29"),
        _point(400.0, END, start="2024-09-29"),
    ],
    CashAndCashEquivalentsAtCarryingValue=[_point(30.0, END)],
    MarketableSecuritiesCurrent=[_point(20.0, END)],
    LongTermDebtNoncurrent=[_point(80.0, END)],
    LongTermDebtCurrent=[_point(10.0, END)],
    CommercialPaper=[_point(5.0, END)],
    AccountsReceivableNetCurrent=[_point(40.0, END)],
    NontradeReceivablesCurrent=[_point(15.0, END)],
    InvestmentIncomeInterestAndDividend=[_point(4.0, END, start="2024-09-29")],
)


def test_figures_come_from_the_latest_annual_report_only() -> None:
    figures = figures_from_facts(320193, FACTS)

    assert figures == SecFigures(
        form="10-K",
        period_end=END,
        url="https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/",
        total_assets=360.0,
        revenue=400.0,
        debt=95.0,
        cash=50.0,
        receivables=55.0,
        interest_income=4.0,
    )


def test_companies_without_us_gaap_or_an_annual_report_give_nothing() -> None:
    assert figures_from_facts(1, {"facts": {"ifrs-full": {}}}) is None
    quarterly = _facts(Assets=[_point(1.0, END, form="10-Q")])
    assert figures_from_facts(1, quarterly) is None


YAHOO = CompanyFinancials(
    ticker="AAPL",
    sector="Technology",
    industry="Consumer Electronics",
    market_cap=3000.0,
    total_debt=100.0,
    cash_and_short_term_investments=40.0,
    total_revenue=410.0,
    interest_income=None,
    interest_income_revenue=None,
    interest_income_year=None,
    latest_income_statement_year=2025,
    total_assets=355.0,
    accounts_receivable=60.0,
    balance_sheet_debt=90.0,
    balance_sheet_cash=45.0,
)


def test_apply_sec_takes_the_stricter_figure_and_fills_gaps() -> None:
    combined = apply_sec(YAHOO, figures_from_facts(320193, FACTS))

    # the filing's own total assets
    assert combined.total_assets == 360.0
    # the larger debt, cash and receivables, so nothing passes on the smaller number
    assert combined.balance_sheet_debt == 95.0
    assert combined.total_debt == 100.0
    assert combined.balance_sheet_cash == 50.0
    assert combined.cash_and_short_term_investments == 50.0
    assert combined.accounts_receivable == 60.0
    # Yahoo had no interest income, the filing does
    assert (combined.interest_income, combined.interest_income_revenue) == (4.0, 400.0)
    assert combined.interest_income_year == 2025
    assert combined.sec_form == "10-K" and combined.sec_period == END
    # the parts Yahoo alone knows stay
    assert combined.market_cap == 3000.0 and combined.sector == "Technology"


def test_apply_sec_same_year_interest_takes_the_bigger() -> None:
    yahoo = replace(
        YAHOO, interest_income=6.0, interest_income_revenue=410.0, interest_income_year=2025
    )

    combined = apply_sec(yahoo, figures_from_facts(320193, FACTS))

    assert combined.interest_income == 6.0 and combined.interest_income_revenue == 400.0


def test_apply_sec_leaves_funds_and_missing_figures_alone() -> None:
    fund = CompanyFinancials(ticker="SPUS", quote_type="ETF")
    assert apply_sec(fund, figures_from_facts(1, FACTS)) is fund
    assert apply_sec(YAHOO, None) is YAHOO


def _client(calls: list[str]) -> Any:
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path)
        if request.url.path.endswith("company_tickers.json"):
            return httpx.Response(200, json={"0": {"cik_str": 320193, "ticker": "AAPL"}})
        return httpx.Response(200, json=FACTS)

    return lambda: SecClient(transport=httpx.MockTransport(handler), user_agent=AGENT)


def test_get_sec_figures_caches_and_skips_foreign_listings(tmp_path: Path) -> None:
    db = tmp_path / "sec.db"
    calls: list[str] = []

    first = get_sec_figures("AAPL", db_path=db, client=_client(calls), now=NOW)
    again = get_sec_figures("AAPL", db_path=db, client=_client(calls), now=NOW)

    assert first == again and first is not None and first.total_assets == 360.0
    assert calls == ["/files/company_tickers.json", "/api/xbrl/companyfacts/CIK0000320193.json"]
    assert get_sec_figures("VOD.L", db_path=db, client=_client(calls)) is None


def test_get_sec_figures_with_the_sec_down_gives_nothing(tmp_path: Path) -> None:
    def down() -> SecClient:
        return SecClient(
            transport=httpx.MockTransport(lambda r: httpx.Response(503)), user_agent=AGENT
        )

    assert get_sec_figures("AAPL", db_path=tmp_path / "s.db", client=down, now=NOW) is None
