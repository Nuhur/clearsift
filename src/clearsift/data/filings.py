from __future__ import annotations

import json
import os
import sqlite3
from collections.abc import Callable
from contextlib import closing
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
from dotenv import dotenv_values

DEFAULT_FILINGS_PATH = Path("data/filings.db")
# a new report comes out a few times a year, so a day old is plenty fresh
MAX_FILINGS_AGE = timedelta(days=1)
# the ticker list barely changes
MAX_TICKERS_AGE = timedelta(days=7)
_SCHEMA_VERSION = 1

TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
SUBMISSIONS_URL = "https://data.sec.gov/submissions/CIK{cik:010d}.json"
ARCHIVE_URL = "https://www.sec.gov/Archives/edgar/data/{cik}/{accession}/{document}"
# the SEC asks every program to say who it is, and blocks ones that don't
DEFAULT_USER_AGENT = "Clearsift https://github.com/Nuhur/clearsift"

# the yearly report, then the quarterly one. Companies from outside the US file 20-F or 40-F
ANNUAL_FORMS = ("10-K", "20-F", "40-F")
QUARTERLY_FORMS = ("10-Q",)


@dataclass(frozen=True)
class Filing:
    """One report filed with the SEC, with a link straight to the document."""

    kind: str  # "annual" or "quarterly"
    form: str
    url: str
    # ISO dates
    filed: str
    period: str | None


def _cik_for(ticker: str, tickers: dict[str, Any]) -> int | None:
    # the SEC writes share classes with a dash, like Yahoo, e.g. BRK-B
    wanted = ticker.upper()
    for entry in tickers.values():
        if isinstance(entry, dict) and str(entry.get("ticker", "")).upper() == wanted:
            cik = entry.get("cik_str")
            return cik if isinstance(cik, int) else None
    return None


def latest_filings(cik: int, submissions: dict[str, Any]) -> list[Filing]:
    """Pick the newest annual and quarterly report out of a company's SEC submissions."""
    recent = submissions.get("filings", {}).get("recent", {})
    columns = ("form", "accessionNumber", "primaryDocument", "filingDate", "reportDate")
    if not isinstance(recent, dict) or not all(isinstance(recent.get(c), list) for c in columns):
        return []
    rows = zip(*(recent[c] for c in columns), strict=False)
    found: dict[str, Filing] = {}
    # the SEC lists newest first, so the first of each kind is the latest
    for form, accession, document, filed, period in rows:
        kind = (
            "annual" if form in ANNUAL_FORMS else "quarterly" if form in QUARTERLY_FORMS else None
        )
        if kind is None or kind in found:
            continue
        if not (isinstance(accession, str) and isinstance(document, str) and document):
            continue
        # only plain file names, so the link can't point anywhere but the SEC's archive
        if "/" in document or "\\" in document or ".." in document:
            continue
        found[kind] = Filing(
            kind=kind,
            form=form,
            url=ARCHIVE_URL.format(
                cik=cik, accession=accession.replace("-", ""), document=document
            ),
            filed=str(filed),
            period=str(period) if period else None,
        )
    return [found[k] for k in ("annual", "quarterly") if k in found]


class SecClient:
    """Reads the SEC's free EDGAR data. Only GETs, and nothing about you is sent."""

    def __init__(
        self, transport: httpx.BaseTransport | None = None, user_agent: str | None = None
    ) -> None:
        agent = user_agent or _configured_agent() or DEFAULT_USER_AGENT
        self._http = httpx.Client(
            transport=transport,
            timeout=15.0,
            headers={"User-Agent": agent, "Accept": "application/json"},
        )

    def get(self, url: str) -> Any:
        response = self._http.get(url)
        response.raise_for_status()
        return response.json()

    def close(self) -> None:
        self._http.close()


def _configured_agent() -> str:
    # read just this one setting from .env, without loading anything else into the process
    agent = os.environ.get("SEC_USER_AGENT", "").strip()
    if not agent and Path(".env").is_file():
        agent = (dotenv_values(".env").get("SEC_USER_AGENT") or "").strip()
    return agent


def fetch_filings(
    ticker: str,
    *,
    db_path: Path = DEFAULT_FILINGS_PATH,
    client: Callable[[], SecClient] = SecClient,
    now: datetime | None = None,
) -> list[Filing]:
    """Look up a ticker's latest reports on EDGAR, or nothing if it doesn't file there."""
    # tickers with a dot are listed elsewhere, e.g. VOD.L, and don't file with the SEC
    if "." in ticker or ticker.startswith("^"):
        return []
    moment = now or datetime.now(UTC)
    try:
        sec = client()
    except Exception:
        return []
    try:
        tickers = _cached_tickers(db_path, moment, sec)
        cik = _cik_for(ticker, tickers)
        if cik is None:
            return []
        return latest_filings(cik, sec.get(SUBMISSIONS_URL.format(cik=cik)))
    except Exception:
        # the links are an extra, the page falls back to the EDGAR search
        return []
    finally:
        sec.close()


def get_filings(
    ticker: str,
    *,
    db_path: Path = DEFAULT_FILINGS_PATH,
    fetch: Callable[..., list[Filing]] = fetch_filings,
    now: datetime | None = None,
    refresh: bool = False,
) -> list[Filing]:
    """Return a ticker's latest reports from a day-long cache, or look them up."""
    moment = now or datetime.now(UTC)
    if not refresh and db_path.exists():
        cached = _load(db_path, f"filings:{ticker}", moment, MAX_FILINGS_AGE)
        if cached is not None:
            try:
                return [Filing(**item) for item in cached]
            except TypeError:
                pass
    fresh = fetch(ticker, db_path=db_path, now=moment)
    if fresh:
        _save(db_path, f"filings:{ticker}", [asdict(f) for f in fresh], moment)
    return fresh


def _cached_tickers(db_path: Path, now: datetime, sec: SecClient) -> dict[str, Any]:
    cached = _load(db_path, "tickers", now, MAX_TICKERS_AGE)
    if isinstance(cached, dict):
        return cached
    fresh = sec.get(TICKERS_URL)
    if not isinstance(fresh, dict):
        return {}
    _save(db_path, "tickers", fresh, now)
    return fresh


def _load(db_path: Path, key: str, now: datetime, max_age: timedelta) -> Any:
    with closing(_connect(db_path)) as conn:
        row = conn.execute("SELECT body, fetched_at FROM cache WHERE key = ?", (key,)).fetchone()
    if row is None:
        return None
    try:
        fetched_at = datetime.fromisoformat(row[1])
        body = json.loads(row[0])
    except ValueError:
        return None
    age = now - fetched_at
    if fetched_at.tzinfo is None or age < timedelta(0) or age >= max_age:
        return None
    return body


def _save(db_path: Path, key: str, body: Any, now: datetime) -> None:
    with closing(_connect(db_path)) as conn, conn:
        conn.execute(
            "INSERT OR REPLACE INTO cache (key, body, fetched_at) VALUES (?, ?, ?)",
            (key, json.dumps(body), now.astimezone(UTC).isoformat()),
        )


def _connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    # several screens run at once, so wait for each other instead of failing
    conn = sqlite3.connect(db_path, timeout=30)
    if conn.execute("PRAGMA user_version").fetchone()[0] != _SCHEMA_VERSION:
        conn.execute("DROP TABLE IF EXISTS cache")
        conn.execute(f"PRAGMA user_version = {_SCHEMA_VERSION}")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS cache "
        "(key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at TEXT NOT NULL)"
    )
    return conn
