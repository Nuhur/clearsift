"""Build the data files for the live demo website, from Yahoo Finance or from made-up figures."""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from clearsift.api.app import create_app
from clearsift.data.cache import get_financials
from clearsift.data.changes import diff_statuses
from clearsift.data.filings import get_filings
from clearsift.data.history import get_history
from clearsift.data.news import get_news
from clearsift.data.prices import get_closes, get_intraday
from clearsift.data.stats import get_stats

# the demo server sits next to this file and has the made-up account
sys.path.insert(0, str(Path(__file__).parent))
import demo_server  # noqa: E402

STANDARDS = ("aaoifi", "ftse", "msci")
# if Yahoo gave nothing for most of the list even after retrying, don't publish at all
MAX_NO_DATA = 0.5
TOO_MANY_GAPS = 3
# Yahoo throttles a burst of requests, so back off and try again a few times
RETRY_WAITS = (5.0, 20.0, 60.0)
# tickers retried together after the first pass, gently
RETRY_BATCH = 10


def _write(path: Path, body: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(body, separators=(",", ":")), encoding="utf-8")


class Previous:
    """Yesterday's published files, used for anything Yahoo won't give us today."""

    def __init__(self, base_url: str | None) -> None:
        self.base_url = base_url.rstrip("/") + "/" if base_url else None
        self._lists: dict[str, dict[str, Any]] = {}
        self._bodies: dict[str, dict[str, Any]] = {}

    def _get(self, name: str) -> Any:
        if self.base_url is None:
            return None
        try:
            with urllib.request.urlopen(self.base_url + name, timeout=20) as response:
                return json.loads(response.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, ValueError, OSError):
            # no copy from yesterday just means nothing to fall back on
            return None

    def stock(self, ticker: str) -> dict[str, Any] | None:
        body = self._get(f"stocks/{urllib.request.quote(ticker)}.json")
        return body if isinstance(body, dict) else None

    def _list(self, standard: str) -> dict[str, Any]:
        if standard not in self._bodies:
            body = self._get(f"discover-{standard}.json")
            self._bodies[standard] = body if isinstance(body, dict) else {}
        return self._bodies[standard]

    def entry(self, standard: str, ticker: str) -> dict[str, Any] | None:
        if standard not in self._lists:
            results = self._list(standard).get("results", [])
            self._lists[standard] = {r.get("ticker"): r for r in results if isinstance(r, dict)}
        return self._lists[standard].get(ticker)

    def built_on(self) -> date | None:
        body = self._get("meta.json")
        try:
            return datetime.fromisoformat(body["built_at"]).date()
        except (TypeError, KeyError, ValueError):
            return None

    def changes(self, standard: str, today: date, results: list[Any]) -> Any:
        """What started or stopped getting through since the last day the site was built."""
        built = self.built_on()
        body = self._list(standard)
        if built is None or not body:
            return None
        if built >= today:
            # built again the same day, so keep what that build worked out
            return body.get("changes")
        started, stopped = diff_statuses(_statuses(body.get("results", [])), _statuses(results))
        return {"since": built.isoformat(), "started": started, "stopped": stopped}


def _statuses(results: list[Any]) -> dict[str, bool]:
    return {
        r["ticker"]: bool(r.get("passes"))
        for r in results
        if isinstance(r, dict) and r.get("kind") == "comparison" and not _is_gap(r)
    }


def _is_gap(result: dict[str, Any]) -> bool:
    return result.get("kind") == "error" or bool(result.get("details", {}).get("no_data"))


def build(
    out: Path,
    demo: bool,
    universe: str,
    workers: int = 4,
    previous_url: str | None = None,
    sleep: Callable[[float], None] = time.sleep,
) -> int:
    """Write every response the website needs as a JSON file, and return the exit code."""
    app = create_app(
        "config.yaml",
        get=demo_server.fake_get if demo else get_financials,
        # the website never sees a real account, only the made-up one
        make_client=demo_server.FakeClient,
        get_prices=demo_server.fake_prices if demo else get_closes,
        get_day=demo_server.fake_intraday if demo else get_intraday,
        get_key_stats=demo_server.fake_stats if demo else get_stats,
        # made-up headlines about real companies would mislead, so the demo has none
        get_headlines=(lambda ticker, **kwargs: []) if demo else get_news,
        get_years=demo_server.fake_history if demo else get_history,
        # made-up links to real companies' reports would mislead, so the demo has none
        get_reports=(lambda ticker, **kwargs: []) if demo else get_filings,
        universe_path=demo_server.demo_universe() if demo else universe,
        discover_in_background=False,
        discover_workers=workers,
    )
    client = TestClient(app)
    previous = Previous(None if demo else previous_url)

    lists = {s: client.get(f"/api/discover?standard={s}").json() for s in STANDARDS}

    # second go at the gaps, a few at a time with pauses, since most are Yahoo saying slow down
    for wait in RETRY_WAITS:
        gaps = [r["ticker"] for r in lists[STANDARDS[0]]["results"] if _is_gap(r)]
        if not gaps or demo:
            break
        print(f"Retrying {len(gaps)} tickers Yahoo gave nothing for, after {wait:.0f}s")
        sleep(wait)
        for start in range(0, len(gaps), RETRY_BATCH):
            batch = ",".join(gaps[start : start + RETRY_BATCH])
            for standard in STANDARDS:
                fresh = client.get(
                    f"/api/screen?tickers={batch}&compare=true&standard={standard}"
                ).json()["results"]
                by_ticker = {r["ticker"]: r for r in fresh if not _is_gap(r)}
                lists[standard]["results"] = [
                    by_ticker.get(r["ticker"], r) for r in lists[standard]["results"]
                ]
            sleep(1.0)

    # anything still missing keeps yesterday's result, if the site had one
    kept: set[str] = set()
    for standard in STANDARDS:
        results = []
        for result in lists[standard]["results"]:
            if _is_gap(result):
                older = previous.entry(standard, result["ticker"])
                if older is not None and not _is_gap(older):
                    result = older
                    kept.add(result["ticker"])
            results.append(result)
        lists[standard]["results"] = results

    results = lists[STANDARDS[0]]["results"]
    gaps = {r["ticker"] for r in results if _is_gap(r)}
    if not demo and results and len(gaps) / len(results) > MAX_NO_DATA:
        print(f"Yahoo Finance gave nothing for {len(gaps)} of {len(results)}, not publishing")
        return TOO_MANY_GAPS

    tickers = [r["ticker"] for r in results if r["ticker"] not in gaps]
    for standard, body in lists.items():
        body["results"] = [r for r in body["results"] if r["ticker"] not in gaps]
        body["total"] = body["done"] = len(body["results"])
        body["changes"] = previous.changes(standard, datetime.now(UTC).date(), body["results"])
        _write(out / f"discover-{standard}.json", body)

    patched = 0
    for ticker in tickers:
        stock = _stock_file(client, ticker, demo, sleep)
        if ticker in kept or not stock["prices"] or stock["stats"] is None:
            older = previous.stock(ticker)
            if older is not None:
                if ticker in kept:
                    # today's verdict couldn't be worked out, so yesterday's goes with its prices
                    stock["verdicts"] = older.get("verdicts") or stock["verdicts"]
                for key in ("prices", "intraday", "stats", "history", "filings"):
                    if not stock.get(key) and older.get(key):
                        stock[key] = older[key]
                patched += 1
        if stock["verdicts"]:
            _write(out / "stocks" / f"{ticker}.json", stock)

    _write(out / "portfolio.json", client.get("/api/portfolio?compare=true").json())
    _write(
        out / "portfolio-values.json",
        client.get("/api/portfolio?compare=true&show_values=true").json(),
    )
    _write(
        out / "meta.json",
        {
            "built_at": datetime.now(UTC).isoformat(),
            "source": "demo" if demo else "yahoo",
            "count": len(tickers),
        },
    )
    print(
        f"Wrote data for {len(tickers)} stocks to {out}. Left out {len(gaps)} with no data, "
        f"used yesterday's figures for {patched}."
    )
    return 0


def _stock_file(
    client: TestClient, ticker: str, demo: bool, sleep: Callable[[float], None]
) -> dict[str, Any]:
    """One stock's verdicts under every standard, plus its prices and stats, retrying gaps."""
    verdicts: dict[str, Any] = {}
    prices: list[Any] = []
    day: list[Any] = []
    key_stats: Any = None
    headlines: list[Any] = []
    years: list[Any] = []
    reports: list[Any] = []
    for standard in STANDARDS:
        response = client.get(f"/api/stocks/{ticker}?standard={standard}")
        if response.status_code != 200:
            continue
        body = response.json()
        verdicts[standard] = body["verdict"]
        # the prices are the same whichever standard, so only keep them once
        prices = body["prices"] or prices
        day = body["intraday"] or day
        key_stats = body["stats"] or key_stats
        headlines = body["news"] or headlines
        years = body.get("history") or years
        reports = body.get("filings") or reports
    # empty extras usually mean Yahoo throttled us, and empty results are never cached,
    # so asking again after a pause fetches them fresh
    for wait in () if demo else RETRY_WAITS[:2]:
        if prices and key_stats is not None:
            break
        sleep(wait)
        response = client.get(f"/api/stocks/{ticker}")
        if response.status_code == 200:
            body = response.json()
            prices = prices or body["prices"]
            day = day or body["intraday"]
            key_stats = key_stats or body["stats"]
            years = years or body.get("history") or []
    return {
        "ticker": ticker,
        "verdicts": verdicts,
        "prices": prices,
        "intraday": day,
        "stats": key_stats,
        "news": headlines,
        "history": years,
        "filings": reports,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default="web/public/demo-data", help="folder to write into")
    parser.add_argument("--demo", action="store_true", help="use made-up figures, no internet")
    parser.add_argument("--universe", default="universe.yaml", help="the Discover list")
    parser.add_argument("--workers", type=int, default=4, help="tickers to fetch at once")
    parser.add_argument(
        "--previous",
        default=None,
        help="address of yesterday's published data, used for anything Yahoo won't give today",
    )
    args = parser.parse_args()
    return build(Path(args.out), args.demo, args.universe, args.workers, args.previous)


if __name__ == "__main__":
    sys.exit(main())
