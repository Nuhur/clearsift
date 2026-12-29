from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from clearsift.data import stats as stats_module
from clearsift.data.stats import StockStats, fetch_stats, get_stats, stats_from_info

NOW = datetime(2026, 6, 1, 12, 0, tzinfo=UTC)


def test_stats_from_info_picks_the_numbers() -> None:
    stats = stats_from_info(
        {
            "currency": "USD",
            "regularMarketPrice": 254.1,
            "trailingPE": 38.2,
            "trailingAnnualDividendYield": 0.0041,
            "numberOfAnalystOpinions": 41,
            "recommendationKey": "buy",
            "targetMeanPrice": 270.0,
        }
    )

    # currentPrice is missing, so it falls back to the market price
    assert stats.price == 254.1
    assert stats.trailing_pe == 38.2
    assert stats.dividend_yield == 0.0041
    assert stats.analysts == 41
    assert stats.recommendation == "buy"
    assert stats.currency == "USD"
    assert stats.forward_pe is None


def test_stats_from_info_drops_silly_ratios_and_junk() -> None:
    stats = stats_from_info(
        {"trailingPE": 99999.0, "forwardPE": "Infinity", "recommendationKey": "none"}
    )

    assert stats == StockStats()


def test_fetch_stats_fails_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    class Broken:
        @property
        def info(self) -> Any:
            raise RuntimeError("down")

    monkeypatch.setattr(stats_module.yf, "Ticker", lambda ticker: Broken())

    assert fetch_stats("AAPL") is None


def test_get_stats_caches_for_a_day(tmp_path: Path) -> None:
    db = tmp_path / "stats.db"
    calls: list[str] = []

    def fetch(ticker: str) -> StockStats:
        calls.append(ticker)
        return StockStats(price=10.0, recommendation="hold")

    first = get_stats("AAPL", db_path=db, fetch=fetch, now=NOW)
    again = get_stats("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(hours=3))

    assert first == again == StockStats(price=10.0, recommendation="hold")
    assert len(calls) == 1
    get_stats("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(days=2))
    assert len(calls) == 2


def test_get_stats_does_not_cache_nothing(tmp_path: Path) -> None:
    db = tmp_path / "stats.db"

    assert get_stats("ZZZ", db_path=db, fetch=lambda t: None, now=NOW) is None
    assert get_stats("ZZZ", db_path=db, fetch=lambda t: StockStats(beta=1.0), now=NOW).beta == 1.0


def test_stats_from_info_keeps_the_website_country_and_next_results() -> None:
    results = datetime(2026, 7, 28, 20, 0, tzinfo=UTC).timestamp()
    stats = stats_from_info(
        {
            "website": "https://www.apple.com",
            "irWebsite": "http://investor.apple.com/",
            "country": "United States",
            "financialCurrency": "USD",
            "earningsTimestampStart": results,
        },
        today=NOW.date(),
    )

    assert stats.website == "https://www.apple.com"
    assert stats.ir_website == "http://investor.apple.com/"
    assert stats.country == "United States"
    assert stats.financial_currency == "USD"
    assert stats.earnings_date == "2026-07-28"


@pytest.mark.parametrize("website", ["javascript:alert(1)", "www.apple.com", "https://a b.com", 7])
def test_stats_from_info_skips_odd_websites(website: Any) -> None:
    assert stats_from_info({"website": website}).website is None


def test_stats_from_info_skips_results_that_have_happened() -> None:
    past = datetime(2026, 4, 30, tzinfo=UTC).timestamp()
    far = datetime(2027, 9, 1, tzinfo=UTC).timestamp()

    assert stats_from_info({"earningsTimestamp": past}, today=NOW.date()).earnings_date is None
    assert stats_from_info({"earningsTimestamp": far}, today=NOW.date()).earnings_date is None
    assert stats_from_info({"earningsTimestamp": True}, today=NOW.date()).earnings_date is None
