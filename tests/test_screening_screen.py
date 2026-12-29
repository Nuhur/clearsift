from dataclasses import replace
from typing import Any

import pytest

from clearsift.config import Methodology, ScreeningConfig
from clearsift.data.models import CompanyFinancials
from clearsift.screening.screen import compare_stock, screen_stock

AAOIFI = Methodology(
    name="aaoifi",
    denominator="market_cap",
    max_debt=0.30,
    max_cash=0.30,
    max_receivables_and_cash=None,
    max_impermissible_income=0.05,
)

CONFIG = ScreeningConfig(
    mode="strict",
    fail_closed=True,
    max_data_age_days=120,
    market_cap_max_age_days=1,
    max_interest_income_age_years=3,
    trust_older_interest_income=True,
    methodology=AAOIFI,
    methodologies=(AAOIFI,),
    excluded_sectors=("alcohol", "tobacco"),
    always_exclude_tickers=(),
    approved_funds=(),
)


def _company(**overrides: Any) -> CompanyFinancials:
    # a software company with every ratio well under its limit
    values: dict[str, Any] = {
        "sector": "Technology",
        "industry": "Software - Infrastructure",
        "market_cap": 1000.0,
        "total_debt": 100.0,
        "cash_and_short_term_investments": 200.0,
        "total_revenue": 500.0,
        "interest_income_revenue": 500.0,
        "interest_income_year": 2025,
        "latest_income_statement_year": 2025,
        "interest_income": 10.0,
        "total_assets": 2000.0,
        "accounts_receivable": 100.0,
        "balance_sheet_debt": 100.0,
        "balance_sheet_cash": 200.0,
    }
    values.update(overrides)
    return CompanyFinancials(ticker="TEST", **values)


class FakeGet:
    """Stands in for get_financials and remembers how it was called."""

    def __init__(self, financials: CompanyFinancials) -> None:
        self.financials = financials
        self.calls: list[tuple[str, dict[str, Any]]] = []

    def __call__(self, ticker: str, **kwargs: Any) -> CompanyFinancials:
        self.calls.append((ticker, kwargs))
        return self.financials


def test_compliant_stock_passes() -> None:
    verdict = screen_stock("TEST", CONFIG, get=FakeGet(_company()))

    assert verdict.status == "compliant"
    assert verdict.passes
    assert verdict.business.status == "compliant"
    assert verdict.ratios.status == "compliant"


def test_business_excluded() -> None:
    company = _company(sector="Consumer Defensive", industry="Tobacco")

    verdict = screen_stock("TEST", CONFIG, get=FakeGet(company))

    assert verdict.status == "excluded"
    assert not verdict.passes
    assert verdict.business.status == "excluded"
    assert verdict.ratios.status == "compliant"


def test_ratios_excluded() -> None:
    verdict = screen_stock("TEST", CONFIG, get=FakeGet(_company(total_debt=500.0)))

    assert verdict.status == "excluded"
    assert not verdict.passes
    assert verdict.business.status == "compliant"
    assert verdict.ratios.status == "excluded"


def test_both_excluded_keeps_every_reason() -> None:
    company = _company(
        sector="Consumer Defensive", industry="Tobacco", total_debt=500.0, interest_income=50.0
    )

    verdict = screen_stock("TEST", CONFIG, get=FakeGet(company))

    assert verdict.status == "excluded"
    assert verdict.business.status == "excluded"
    assert "tobacco" in verdict.business.reasons[0]
    assert verdict.ratios.status == "excluded"
    assert len(verdict.ratios.reasons) == 2


STANDARD = replace(CONFIG, mode="standard")
# the old rule, where an older year's interest income always needs a check
UNTRUSTING_STRICT = replace(CONFIG, trust_older_interest_income=False)
UNTRUSTING_STANDARD = replace(STANDARD, trust_older_interest_income=False)


def test_doubtful_does_not_pass_in_strict_mode() -> None:
    company = _company(sector="Consumer Defensive", industry="Grocery Stores")

    verdict = screen_stock("TEST", CONFIG, get=FakeGet(company))

    assert verdict.status == "doubtful"
    assert verdict.needs_review
    assert not verdict.passes


def test_doubtful_passes_in_standard_mode() -> None:
    company = _company(sector="Consumer Defensive", industry="Grocery Stores")

    verdict = screen_stock("TEST", STANDARD, get=FakeGet(company))

    assert verdict.status == "doubtful"
    assert verdict.needs_review
    assert verdict.passes


@pytest.mark.parametrize("config", [CONFIG, STANDARD], ids=["strict", "standard"])
def test_excluded_never_passes(config: ScreeningConfig) -> None:
    company = _company(sector="Consumer Defensive", industry="Grocery Stores", total_debt=500.0)

    verdict = screen_stock("TEST", config, get=FakeGet(company))

    assert verdict.status == "excluded"
    assert not verdict.passes


@pytest.mark.parametrize("config", [CONFIG, STANDARD], ids=["strict", "standard"])
def test_compliant_passes_in_both_modes(config: ScreeningConfig) -> None:
    verdict = screen_stock("TEST", config, get=FakeGet(_company()))

    assert verdict.passes
    assert not verdict.needs_review


def test_excluded_beats_doubtful() -> None:
    company = _company(sector="Consumer Defensive", industry="Grocery Stores", total_debt=500.0)

    verdict = screen_stock("TEST", CONFIG, get=FakeGet(company))

    assert verdict.status == "excluded"


def test_ticker_uppercased_and_day_limits_passed_on() -> None:
    get = FakeGet(_company())

    screen_stock(" msft ", CONFIG, get=get)

    assert get.calls == [("MSFT", {"max_age_days": 120, "market_cap_max_age_days": 1})]


@pytest.mark.parametrize(
    "overrides",
    [{"interest_income_year": 2023}, {"interest_income_year": None}],
    ids=["older-year", "not-disclosed"],
)
def test_unclear_interest_income_fails_in_strict_mode(overrides: dict[str, Any]) -> None:
    verdict = screen_stock("TEST", UNTRUSTING_STRICT, get=FakeGet(_company(**overrides)))

    assert verdict.status == "doubtful"
    assert not verdict.passes


@pytest.mark.parametrize(
    "overrides",
    [{"interest_income_year": 2023}, {"interest_income_year": None}],
    ids=["older-year", "not-disclosed"],
)
def test_unclear_interest_income_passes_in_standard_mode(overrides: dict[str, Any]) -> None:
    verdict = screen_stock("TEST", UNTRUSTING_STANDARD, get=FakeGet(_company(**overrides)))

    assert verdict.status == "doubtful"
    assert verdict.needs_review
    assert verdict.passes


MSCI = Methodology(
    name="msci",
    denominator="total_assets",
    max_debt=0.3333,
    max_cash=0.3333,
    max_receivables_and_cash=0.3333,
    max_impermissible_income=0.05,
)


def test_verdict_records_methodology() -> None:
    verdict = screen_stock("TEST", CONFIG, get=FakeGet(_company()))

    assert verdict.methodology == "AAOIFI"


def test_compare_runs_every_methodology_from_one_fetch() -> None:
    config = replace(CONFIG, methodologies=(AAOIFI, MSCI))
    # info's debt is 40% of market cap, which fails AAOIFI. MSCI uses the balance
    # sheet debt instead, which is only 5% of total assets
    get = FakeGet(_company(total_debt=400.0))

    verdicts = compare_stock("TEST", config, get=get)

    assert len(get.calls) == 1
    assert [v.methodology for v in verdicts] == ["AAOIFI", "MSCI"]
    assert [v.passes for v in verdicts] == [False, True]


FUNDS = replace(CONFIG, approved_funds=("IGDA.L", "ISUS.L"))


def _etf(ticker: str = "IGDA.L", quote_type: str = "ETF") -> CompanyFinancials:
    # what yfinance gives for an ETF: no sector, industry or balance sheet
    return CompanyFinancials(ticker=ticker, quote_type=quote_type)


@pytest.mark.parametrize("quote_type", ["ETF", "MUTUALFUND"])
def test_approved_fund_is_compliant(quote_type: str) -> None:
    verdict = screen_stock("igda.l", FUNDS, get=FakeGet(_etf(quote_type=quote_type)))

    assert verdict.is_fund
    assert verdict.status == "compliant"
    assert verdict.passes
    assert verdict.business.reasons == ["Sharia-certified fund, on your approved list"]
    assert verdict.ratios.reasons == []


def test_unapproved_fund_fails_in_strict_mode() -> None:
    verdict = screen_stock("OTHER.L", FUNDS, get=FakeGet(_etf("OTHER.L")))

    assert verdict.status == "doubtful"
    assert not verdict.passes
    assert verdict.business.reasons == ["fund: check its Sharia certification"]


def test_unapproved_fund_passes_with_review_in_standard_mode() -> None:
    verdict = screen_stock("OTHER.L", replace(FUNDS, mode="standard"), get=FakeGet(_etf("OTHER.L")))

    assert verdict.status == "doubtful"
    assert verdict.needs_review
    assert verdict.passes


def test_always_exclude_beats_approved_fund() -> None:
    config = replace(FUNDS, always_exclude_tickers=("IGDA.L",))

    verdict = screen_stock("IGDA.L", config, get=FakeGet(_etf()))

    assert verdict.status == "excluded"
    assert verdict.business.reasons == ["IGDA.L is on the always-exclude list"]


def test_missing_quote_type_is_screened_as_company() -> None:
    # an approved ticker whose quote type didn't come through still gets the full screen,
    # which fails it for having no sector
    verdict = screen_stock("IGDA.L", FUNDS, get=FakeGet(CompanyFinancials(ticker="IGDA.L")))

    assert not verdict.is_fund
    assert verdict.status == "excluded"
    assert "sector is missing" in verdict.business.reasons


def test_approved_ticker_that_is_a_company_gets_full_screen() -> None:
    config = replace(CONFIG, approved_funds=("TEST",))
    company = _company(quote_type="EQUITY", total_debt=500.0)

    verdict = screen_stock("TEST", config, get=FakeGet(company))

    assert not verdict.is_fund
    assert verdict.status == "excluded"


def test_compare_fund_gives_same_result_under_every_standard() -> None:
    config = replace(FUNDS, methodologies=(AAOIFI, MSCI))

    verdicts = compare_stock("IGDA.L", config, get=FakeGet(_etf()))

    assert [v.status for v in verdicts] == ["compliant", "compliant"]


def test_strict_mode_turns_a_doubtful_ratio_into_a_fail() -> None:
    financials = _company(interest_income_year=2023)

    strict = screen_stock("TEST", UNTRUSTING_STRICT, get=FakeGet(financials))
    standard = screen_stock("TEST", UNTRUSTING_STANDARD, get=FakeGet(financials))

    # the ratio itself is only a doubt either way, it's the mode that decides the result
    for verdict in (strict, standard):
        assert verdict.ratios.ratio_checks[-1].outcome == "doubt"
    assert not strict.passes
    assert standard.passes


@pytest.mark.parametrize("config", [CONFIG, STANDARD], ids=["strict", "standard"])
def test_trusted_older_interest_income_is_compliant(config: ScreeningConfig) -> None:
    verdict = screen_stock("TEST", config, get=FakeGet(_company(interest_income_year=2023)))

    assert verdict.status == "compliant"
    assert verdict.passes
    assert not verdict.needs_review


def test_undisclosed_interest_income_still_needs_a_check_when_trusted() -> None:
    verdict = screen_stock("TEST", STANDARD, get=FakeGet(_company(interest_income_year=None)))

    assert verdict.status == "doubtful"
    assert verdict.needs_review


def test_ordinary_fund_fails_as_not_sharia_screened() -> None:
    vanguard = CompanyFinancials(
        ticker="VOO", quote_type="ETF", company_name="Vanguard S&P 500 ETF"
    )
    verdict = screen_stock("VOO", FUNDS, get=FakeGet(vanguard))

    assert verdict.status == "excluded" and not verdict.passes
    assert verdict.business.excluded_group == "not_sharia_fund"


@pytest.mark.parametrize(
    "name",
    [
        "iShares MSCI World Islamic UCITS ETF",
        "SP Funds S&P Global Technology ETF",
        "Amana Growth Fund Investor",
        "HSBC Global Sukuk UCITS ETF",
    ],
)
def test_sharia_named_fund_still_needs_a_check(name: str) -> None:
    fund = CompanyFinancials(ticker="X", quote_type="ETF", company_name=name)
    verdict = screen_stock("X", FUNDS, get=FakeGet(fund))

    assert verdict.business.status == "doubtful"
