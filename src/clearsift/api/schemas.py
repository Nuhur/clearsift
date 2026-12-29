from __future__ import annotations

import datetime as dt
from collections.abc import Sequence
from dataclasses import asdict
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from clearsift.cards import Colour, comparison_card, stock_card
from clearsift.data.changes import Changes
from clearsift.data.filings import Filing
from clearsift.data.history import YearFigures
from clearsift.data.news import NewsItem
from clearsift.data.prices import IntradayPoint, PricePoint
from clearsift.data.stats import StockStats
from clearsift.portfolio import NOT_CONVERTED, Holding, PurificationDue
from clearsift.screening.business import Base, Outcome, RatioCheck, RatioValue, Status
from clearsift.screening.purification import purification_ratio
from clearsift.screening.screen import StockVerdict


class RatioOut(BaseModel):
    name: str
    value: float
    limit: float
    passed: bool


class RatioCheckOut(BaseModel):
    name: str
    # null when the figure was missing, so there's nothing to draw
    value: float | None
    limit: float
    base: Base
    outcome: Outcome
    # the report year, only when it's older than the latest one
    year: int | None


class CompanyOut(BaseModel):
    # falls back to the ticker when yfinance has no name
    name: str
    sector: str | None
    industry: str | None
    is_fund: bool
    # the business (or fund) screen on its own, before any ratios
    business_status: Status
    # only true for a fund on your approved list that isn't also always-excluded
    approved_fund: bool
    # the config group that excluded the business, e.g. conventional_banking
    excluded_group: str | None
    # yfinance gave nothing at all, so it's a fetch problem rather than a bad company
    no_data: bool
    # used to suggest similar-sized companies, not screened on here
    market_cap: float | None = None
    # the SEC annual report the figures were checked against, when there is one
    sec_form: str | None = None
    sec_period: dt.date | None = None
    sec_url: str | None = None


class VerdictOut(BaseModel):
    # lets the front end tell the result types apart without guessing from the fields
    kind: Literal["verdict"] = "verdict"
    ticker: str
    methodology: str
    status: Status
    passes: bool
    result: str
    colour: Colour
    company: list[str]
    details: CompanyOut
    warnings: list[str]
    purification: str | None
    # the share of each dividend to give away, null when it fails, is a fund or isn't known
    purification_ratio: float | None
    purification_year: int | None
    reasons: list[str]
    ratios: list[RatioOut]
    checks: list[RatioCheckOut]


class StandardOut(BaseModel):
    methodology: str
    status: Status
    passes: bool
    result: str
    colour: Colour
    warning: str | None
    reasons: list[str]
    ratios: list[RatioOut]
    checks: list[RatioCheckOut]


class ComparisonOut(BaseModel):
    kind: Literal["comparison"] = "comparison"
    ticker: str
    # the standard picked in config.yaml, which decides status and passes
    methodology: str
    status: Status
    passes: bool
    result: str
    colour: Colour
    company: list[str]
    details: CompanyOut
    warnings: list[str]
    purification: str | None
    # these follow the chosen standard, so a fail there means nothing to purify
    purification_ratio: float | None
    purification_year: int | None
    business_reasons: list[str]
    standards: list[StandardOut]
    summary: str


class TickerError(BaseModel):
    kind: Literal["error"] = "error"
    ticker: str
    message: str


ScreenResult = Annotated[VerdictOut | ComparisonOut | TickerError, Field(discriminator="kind")]


class ScreenOut(BaseModel):
    results: list[ScreenResult]


class DiscoverOut(BaseModel):
    # running while the list is still being screened, so the page can show progress
    state: Literal["running", "done"]
    done: int
    total: int
    results: list[ScreenResult]
    # only once there's an earlier day to compare with
    changes: ChangesOut | None = None


class PricePointOut(BaseModel):
    date: dt.date
    close: float


class IntradayPointOut(BaseModel):
    # seconds since 1970 in UTC, which is what the chart wants
    time: int
    price: float


class StatsOut(BaseModel):
    currency: str | None
    price: float | None
    previous_close: float | None
    market_cap: float | None
    trailing_pe: float | None
    forward_pe: float | None
    peg: float | None
    price_to_book: float | None
    price_to_sales: float | None
    ev_to_ebitda: float | None
    dividend_yield: float | None
    profit_margin: float | None
    revenue_growth: float | None
    earnings_growth: float | None
    return_on_equity: float | None
    eps: float | None
    forward_eps: float | None
    book_value: float | None
    beta: float | None
    week52_low: float | None
    week52_high: float | None
    target_mean: float | None
    target_low: float | None
    target_high: float | None
    analysts: int | None
    recommendation: str | None
    website: str | None = None
    country: str | None = None
    financial_currency: str | None = None
    # the company's investor relations page, where Yahoo knows it
    ir_website: str | None = None
    # the next results date, as yfinance has it
    earnings_date: dt.date | None = None


class NewsItemOut(BaseModel):
    title: str
    url: str
    publisher: str | None
    published: dt.datetime | None
    summary: str | None


class YearOut(BaseModel):
    year: int
    revenue: float | None
    net_income: float | None
    total_debt: float | None
    cash: float | None


class ChangesOut(BaseModel):
    # the earlier day these are compared with
    since: dt.date
    started: list[str]
    stopped: list[str]


class SetupOut(BaseModel):
    # whether a Trading 212 key is saved, never the key itself
    connected: bool
    env: Literal["demo", "live"] | None
    # false on the website and in tests, where nothing can be saved
    can_change: bool


class T212KeyIn(BaseModel):
    key: str = Field(min_length=1, max_length=200)
    secret: str = Field(min_length=1, max_length=200)
    env: Literal["demo", "live"]


class FilingOut(BaseModel):
    kind: Literal["annual", "quarterly"]
    # e.g. 10-K
    form: str
    # straight to the document on the SEC's site
    url: str
    filed: dt.date
    # the date the report covers up to
    period: dt.date | None


class StockDetailOut(BaseModel):
    ticker: str
    verdict: ComparisonOut
    # empty when yfinance had nothing, so the page just leaves the chart out
    prices: list[PricePointOut]
    # today's prices every 5 minutes, or the last trading day's
    intraday: list[IntradayPointOut] = []
    # None when yfinance had nothing, so the page leaves the stats out
    stats: StatsOut | None = None
    # the latest headlines, newest first
    news: list[NewsItemOut] = []
    # a few years of the annual report, oldest first
    history: list[YearOut] = []
    # the latest reports on the SEC's site, only for companies that file there
    filings: list[FilingOut] = []


class HoldingValuesOut(BaseModel):
    quantity: float | None
    average_price: float | None
    current_price: float | None
    # prices are in the instrument's currency, not the account's
    currency: str | None


class HoldingOut(BaseModel):
    t212_ticker: str
    yahoo_ticker: str | None
    title: str
    # None when the ticker couldn't be converted, so it was never screened
    verdict: VerdictOut | ComparisonOut | None
    message: str | None
    # left out unless asked for, so a screenshot of the page doesn't give the amounts away
    values: HoldingValuesOut | None


class PurifyLineOut(BaseModel):
    ticker: str
    received: float
    give: float


class PurificationDueOut(BaseModel):
    since: dt.date
    # null when the dividends came in more than one currency
    currency: str | None
    total: float | None
    lines: list[PurifyLineOut]
    left_out: int


class PortfolioOut(BaseModel):
    holdings: list[HoldingOut]
    summary: str
    review: list[str]
    # only with amounts shown, and only when Trading 212 sent the dividend history
    purification: PurificationDueOut | None = None


class HealthOut(BaseModel):
    status: Literal["ok"] = "ok"


class ErrorOut(BaseModel):
    message: str


def ratios_out(ratios: Sequence[RatioValue]) -> list[RatioOut]:
    """Turn ratio values into their response models."""
    return [RatioOut(name=r.name, value=r.ratio, limit=r.limit, passed=r.passed) for r in ratios]


def checks_out(checks: Sequence[RatioCheck]) -> list[RatioCheckOut]:
    """Turn every ratio check into its response model."""
    return [
        RatioCheckOut(
            name=c.name, value=c.value, limit=c.limit, base=c.base, outcome=c.outcome, year=c.year
        )
        for c in checks
    ]


def company_out(verdict: StockVerdict) -> CompanyOut:
    """Describe the company or fund behind a verdict, field by field."""
    financials = verdict.financials
    return CompanyOut(
        name=financials.company_name or verdict.ticker,
        sector=financials.sector,
        industry=financials.industry,
        is_fund=verdict.is_fund,
        business_status=verdict.business.status,
        approved_fund=verdict.is_fund and verdict.business.status == "compliant",
        excluded_group=verdict.business.excluded_group,
        no_data=financials.has_no_data,
        market_cap=financials.market_cap,
        sec_form=financials.sec_form,
        sec_period=_iso_date(financials.sec_period),
        sec_url=financials.sec_url,
    )


def _iso_date(text: str | None) -> dt.date | None:
    try:
        return dt.date.fromisoformat(text) if text else None
    except ValueError:
        return None


def _purification_year(verdict: StockVerdict) -> int | None:
    return verdict.ratios.interest_year if purification_ratio(verdict) is not None else None


def verdict_out(verdict: StockVerdict) -> VerdictOut:
    """Turn one verdict into its response model."""
    card = stock_card(verdict)
    return VerdictOut(
        ticker=card.ticker,
        methodology=verdict.methodology,
        status=verdict.status,
        passes=verdict.passes,
        result=card.result,
        colour=card.colour,
        company=card.company,
        details=company_out(verdict),
        warnings=card.warnings,
        purification=card.purification,
        purification_ratio=purification_ratio(verdict),
        purification_year=_purification_year(verdict),
        reasons=card.reasons,
        ratios=ratios_out(card.ratios),
        checks=checks_out(verdict.ratios.ratio_checks),
    )


def comparison_out(verdicts: list[StockVerdict], chosen: str) -> ComparisonOut:
    """Turn one stock's verdicts under every standard into its response model."""
    card = comparison_card(verdicts, chosen)
    by_name = {v.methodology: v for v in verdicts}
    main = by_name[chosen]
    return ComparisonOut(
        ticker=card.ticker,
        methodology=card.methodology,
        status=main.status,
        passes=main.passes,
        result=card.result,
        colour=card.colour,
        company=card.company,
        details=company_out(main),
        warnings=card.warnings,
        purification=card.purification,
        purification_ratio=purification_ratio(main),
        purification_year=_purification_year(main),
        business_reasons=card.business_reasons,
        standards=[
            StandardOut(
                methodology=s.methodology,
                status=by_name[s.methodology].status,
                passes=by_name[s.methodology].passes,
                result=s.result,
                colour=s.colour,
                warning=s.warning,
                reasons=s.reasons,
                ratios=ratios_out(s.ratios),
                checks=checks_out(by_name[s.methodology].ratios.ratio_checks),
            )
            for s in card.standards
        ],
        summary=card.summary,
    )


def intraday_out(points: Sequence[IntradayPoint]) -> list[IntradayPointOut]:
    """Turn intraday prices into their response models."""
    return [IntradayPointOut(time=int(p.time.timestamp()), price=p.price) for p in points]


def purification_due_out(due: PurificationDue | None) -> PurificationDueOut | None:
    """Turn the dividends to purify into their response model."""
    if due is None:
        return None
    return PurificationDueOut(
        since=due.since.date(),
        currency=due.currency,
        total=due.total,
        lines=[PurifyLineOut(**asdict(line)) for line in due.lines],
        left_out=due.left_out,
    )


def filings_out(filings: Sequence[Filing]) -> list[FilingOut]:
    """Turn SEC filings into their response models, skipping any with odd dates."""
    out = []
    for filing in filings:
        try:
            out.append(FilingOut(**asdict(filing)))
        except ValueError:
            continue
    return out


def history_out(years: Sequence[YearFigures]) -> list[YearOut]:
    """Turn yearly figures into their response models."""
    return [YearOut(**asdict(year)) for year in years]


def changes_out(changes: Changes | None) -> ChangesOut | None:
    """Turn the day's changes into their response model."""
    if changes is None:
        return None
    return ChangesOut(since=changes.since, started=changes.started, stopped=changes.stopped)


def news_out(items: Sequence[NewsItem]) -> list[NewsItemOut]:
    """Turn headlines into their response models."""
    return [NewsItemOut(**asdict(item)) for item in items]


def stats_out(stats: StockStats | None) -> StatsOut | None:
    """Turn a stock's key numbers into their response model."""
    return None if stats is None else StatsOut(**asdict(stats))


def prices_out(points: Sequence[PricePoint]) -> list[PricePointOut]:
    """Turn closing prices into their response models."""
    return [PricePointOut(date=p.day, close=p.close) for p in points]


def holding_out(holding: Holding, compare: bool, show_values: bool) -> HoldingOut:
    """Turn one holding into its response model."""
    verdict: VerdictOut | ComparisonOut | None = None
    if holding.verdict is not None:
        # the holding's own verdict is the standard picked in config.yaml
        if compare:
            verdict = comparison_out(holding.verdicts, holding.verdict.methodology)
        else:
            verdict = verdict_out(holding.verdict)
    position = holding.position
    values = None
    if show_values:
        values = HoldingValuesOut(
            quantity=position.quantity,
            average_price=position.average_price,
            current_price=position.current_price,
            currency=position.currency,
        )
    return HoldingOut(
        t212_ticker=holding.label,
        yahoo_ticker=holding.yahoo,
        title=holding.title,
        verdict=verdict,
        message=NOT_CONVERTED if verdict is None else None,
        values=values,
    )
