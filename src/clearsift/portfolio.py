from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import ROUND_CEILING, Decimal
from typing import Protocol

from clearsift.config import ScreeningConfig
from clearsift.data.cache import get_financials
from clearsift.data.models import CompanyFinancials
from clearsift.screening.purification import purification_ratio
from clearsift.screening.screen import StockVerdict, compare_stock, screen_stock
from clearsift.t212.models import Dividend, Position
from clearsift.t212.tickers import t212_to_yahoo

NOT_CONVERTED = "couldn't convert ticker, check by hand"


class PositionSource(Protocol):
    """Anything that can list open positions, e.g. T212Client."""

    def positions(self) -> list[Position]: ...

    def close(self) -> None: ...


@dataclass(frozen=True)
class Holding:
    position: Position
    yahoo: str | None
    # one per standard with compare on, otherwise just one. Empty if it wasn't checked
    verdicts: list[StockVerdict]
    # the one for the standard picked in config.yaml, which decides pass or fail
    verdict: StockVerdict | None

    @property
    def label(self) -> str:
        """The Trading 212 ticker, or a stand-in if Trading 212 didn't send one."""
        return self.position.ticker or "unknown ticker"

    @property
    def title(self) -> str:
        """Both tickers, e.g. MO (MO_US_EQ), or just the Trading 212 one if not converted."""
        return f"{self.yahoo} ({self.label})" if self.yahoo else self.label


def fetch_positions(make_client: Callable[[], PositionSource]) -> list[Position]:
    """Get the open positions, closing the client whatever happens."""
    client = make_client()
    try:
        return client.positions()
    finally:
        client.close()


def screen_holdings(
    positions: Sequence[Position],
    config: ScreeningConfig,
    compare: bool = False,
    get: Callable[..., CompanyFinancials] = get_financials,
) -> list[Holding]:
    """Convert each position's ticker and screen it."""
    holdings = []
    for position in positions:
        t212 = position.ticker
        yahoo = t212_to_yahoo(t212) if t212 is not None else None
        if yahoo is None:
            # guessing a ticker could screen the wrong company, so leave it to a human
            holdings.append(Holding(position, None, [], None))
            continue
        if compare:
            verdicts = compare_stock(yahoo, config, get=get)
            # pass or fail still follows the methodology picked in the config
            chosen = next(v for v in verdicts if v.methodology == config.methodology.label)
        else:
            chosen = screen_stock(yahoo, config, get=get)
            verdicts = [chosen]
        holdings.append(Holding(position, yahoo, verdicts, chosen))
    return holdings


def review_lines(holdings: Sequence[Holding]) -> list[str]:
    """List the holdings that failed or couldn't be checked, with the reason for each."""
    lines = []
    for holding in holdings:
        if holding.verdict is None:
            lines.append(f"{holding.label}: not checked, {NOT_CONVERTED}")
        elif not holding.verdict.passes:
            lines.append(f"{holding.title}: FAIL, {review_reason(holding.verdict)}")
    return lines


def review_reason(verdict: StockVerdict) -> str:
    """Pick the one reason that best explains why a stock didn't pass."""
    # the screen that set the overall status holds the reason that matters
    business, ratios = verdict.business, verdict.ratios
    if business.status == verdict.status and business.reasons:
        return business.reasons[0]
    # an excluded ratio result only keeps the reasons that didn't pass
    if ratios.status == "excluded" and ratios.reasons:
        return ratios.reasons[0]
    # a doubtful one keeps every reason, so the first could be a harmless pass.
    # Doubt only ever comes from interest income
    if ratios.status == "doubtful":
        return "interest income isn't in the latest report, check by hand"
    return verdict.status


def portfolio_summary(holdings: Sequence[Holding]) -> str:
    """Count the holdings that pass, fail and weren't checked."""
    checked = [h.verdict for h in holdings if h.verdict is not None]
    passed = sum(v.passes for v in checked)
    count = len(holdings)
    return (
        f"{count} holding{'' if count == 1 else 's'}: {passed} pass, "
        f"{len(checked) - passed} fail, {count - len(checked)} not checked"
    )


def quantity_text(quantity: float | None) -> str:
    """Show a quantity without trailing zeros, or 'unknown' if there isn't one."""
    if quantity is None:
        return "unknown"
    # fractional shares go to 6 places, but whole ones shouldn't show as 5.000000
    return f"{quantity:.6f}".rstrip("0").rstrip(".")


class DividendSource(Protocol):
    """Anything that can list dividends paid, e.g. T212Client."""

    def dividends(self) -> list[Dividend]: ...

    def close(self) -> None: ...


@dataclass(frozen=True)
class PurifyLine:
    ticker: str
    received: float
    give: float


@dataclass(frozen=True)
class PurificationDue:
    """How much of the dividends paid since a date to give to charity."""

    since: datetime
    # None when the dividends came in more than one currency, so adding them up would be wrong
    currency: str | None
    total: float | None
    lines: list[PurifyLine]
    # dividends from stocks no longer held or that can't be worked out, so check those by hand
    left_out: int


def fetch_dividends(make_client: Callable[[], DividendSource]) -> list[Dividend]:
    """Get every dividend paid, closing the client whatever happens."""
    client = make_client()
    try:
        return client.dividends()
    finally:
        client.close()


def purification_due(
    holdings: Sequence[Holding], dividends: Sequence[Dividend], since: datetime
) -> PurificationDue:
    """Add up what to give from each holding's dividends since a date, always rounding up."""
    ratios: dict[str, float] = {}
    for holding in holdings:
        ratio = purification_ratio(holding.verdict) if holding.verdict is not None else None
        if ratio is not None:
            ratios[holding.label] = ratio
    received: dict[str, Decimal] = {}
    currencies: set[str] = set()
    left_out = 0
    for dividend in dividends:
        if dividend.paid_on is None or dividend.paid_on < since or dividend.amount is None:
            continue
        if dividend.ticker is None or dividend.ticker not in ratios or dividend.amount < 0:
            left_out += 1
            continue
        received[dividend.ticker] = received.get(dividend.ticker, Decimal(0)) + Decimal(
            str(dividend.amount)
        )
        currencies.add(dividend.currency or "")
    lines = []
    for ticker, amount in sorted(received.items()):
        give = (amount * Decimal(str(ratios[ticker]))).quantize(
            Decimal("0.01"), rounding=ROUND_CEILING
        )
        lines.append(PurifyLine(ticker=ticker, received=float(amount), give=float(give)))
    one = len(currencies) == 1
    currency = next(iter(currencies)) or None if one else None
    total = float(sum(Decimal(str(line.give)) for line in lines)) if one or not lines else None
    return PurificationDue(
        since=since, currency=currency, total=total, lines=lines, left_out=left_out
    )
