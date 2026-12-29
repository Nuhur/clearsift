from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

from clearsift.data.filings import Filing, SecClient, fetch_filings, get_filings, latest_filings

AGENT = "Clearsift test@example.com"
NOW = datetime(2026, 12, 29, 12, 0, tzinfo=UTC)

SUBMISSIONS = {
    "filings": {
        "recent": {
            # newest first, the way the SEC lists them
            "form": ["8-K", "10-Q", "10-K", "10-Q", "10-K"],
            "accessionNumber": [
                "0000320193-26-000001",
                "0000320193-26-000002",
                "0000320193-25-000079",
                "0000320193-25-000050",
                "0000320193-24-000123",
            ],
            "primaryDocument": [
                "a.htm",
                "aapl-20251227.htm",
                "aapl-20250927.htm",
                "old.htm",
                "older.htm",
            ],
            "filingDate": ["2026-01-05", "2026-01-30", "2025-10-31", "2025-08-01", "2024-11-01"],
            "reportDate": ["", "2025-12-27", "2025-09-27", "2025-06-28", "2024-09-28"],
        }
    }
}


def test_latest_filings_picks_the_newest_annual_and_quarterly() -> None:
    annual, quarterly = latest_filings(320193, SUBMISSIONS)

    assert annual == Filing(
        "annual",
        "10-K",
        "https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm",
        "2025-10-31",
        "2025-09-27",
    )
    assert quarterly.form == "10-Q" and quarterly.url.endswith("/aapl-20251227.htm")


def test_latest_filings_counts_a_20f_as_the_annual_report() -> None:
    body = {
        "filings": {
            "recent": {
                "form": ["6-K", "20-F"],
                "accessionNumber": ["1", "0001-25-000002"],
                "primaryDocument": ["x.htm", "asml-20241231.htm"],
                "filingDate": ["2026-01-01", "2025-02-12"],
                "reportDate": ["", "2024-12-31"],
            }
        }
    }

    [annual] = latest_filings(937966, body)

    assert annual.form == "20-F" and annual.kind == "annual"


def test_latest_filings_refuses_documents_that_are_paths() -> None:
    body = {
        "filings": {
            "recent": {
                "form": ["10-K"],
                "accessionNumber": ["0001-25-000002"],
                "primaryDocument": ["../../evil.htm"],
                "filingDate": ["2025-02-12"],
                "reportDate": ["2024-12-31"],
            }
        }
    }

    assert latest_filings(1, body) == []


def test_latest_filings_with_an_odd_shape_gives_nothing() -> None:
    assert latest_filings(1, {}) == []
    assert latest_filings(1, {"filings": {"recent": {"form": "10-K"}}}) == []


def _client(calls: list[str]) -> Any:
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        assert "Clearsift" in request.headers["user-agent"]
        if request.url.path.endswith("company_tickers.json"):
            return httpx.Response(200, json={"0": {"cik_str": 320193, "ticker": "AAPL"}})
        return httpx.Response(200, json=SUBMISSIONS)

    return lambda: SecClient(transport=httpx.MockTransport(handler), user_agent=AGENT)


def test_fetch_filings_looks_up_the_company_then_its_reports(tmp_path: Path) -> None:
    calls: list[str] = []

    filings = fetch_filings("AAPL", db_path=tmp_path / "f.db", client=_client(calls), now=NOW)

    assert [f.kind for f in filings] == ["annual", "quarterly"]
    assert calls[1] == "https://data.sec.gov/submissions/CIK0000320193.json"


def test_fetch_filings_skips_tickers_listed_elsewhere(tmp_path: Path) -> None:
    calls: list[str] = []

    assert fetch_filings("VOD.L", db_path=tmp_path / "f.db", client=_client(calls)) == []
    assert calls == []


def test_fetch_filings_unknown_ticker_or_sec_down_gives_nothing(tmp_path: Path) -> None:
    calls: list[str] = []
    assert fetch_filings("ZZZZ", db_path=tmp_path / "f.db", client=_client(calls), now=NOW) == []

    def down(request: httpx.Request) -> httpx.Response:
        return httpx.Response(403)

    broken = lambda: SecClient(transport=httpx.MockTransport(down), user_agent=AGENT)  # noqa: E731
    assert fetch_filings("AAPL", db_path=tmp_path / "g.db", client=broken, now=NOW) == []


def test_get_filings_caches_for_a_day(tmp_path: Path) -> None:
    db = tmp_path / "f.db"
    calls: list[str] = []

    def fetch(ticker: str, **kwargs: Any) -> list[Filing]:
        calls.append(ticker)
        return [Filing("annual", "10-K", "https://www.sec.gov/x.htm", "2025-10-31", None)]

    get_filings("AAPL", db_path=db, fetch=fetch, now=NOW)
    get_filings("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(hours=20))
    assert calls == ["AAPL"]
    get_filings("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(hours=25))
    assert calls == ["AAPL", "AAPL"]
