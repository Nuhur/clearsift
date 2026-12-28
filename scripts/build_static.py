"""Build the data files for the live demo website, from Yahoo Finance or from made-up figures."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from clearsift.api.app import create_app
from clearsift.data.cache import get_financials
from clearsift.data.prices import get_closes, get_intraday
from clearsift.data.stats import get_stats

# the demo server sits next to this file and has the made-up account
sys.path.insert(0, str(Path(__file__).parent))
import demo_server  # noqa: E402

STANDARDS = ("aaoifi", "ftse", "msci")
# if Yahoo gave nothing for most of the list, it's blocking us, not telling us about stocks
MAX_NO_DATA = 0.5
TOO_MANY_GAPS = 3


def _write(path: Path, body: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(body, separators=(",", ":")), encoding="utf-8")


def build(out: Path, demo: bool, universe: str, workers: int = 8) -> int:
    """Write every response the website needs as a JSON file, and return the exit code."""
    app = create_app(
        "config.yaml",
        get=demo_server.fake_get if demo else get_financials,
        # the website never sees a real account, only the made-up one
        make_client=demo_server.FakeClient,
        get_prices=demo_server.fake_prices if demo else get_closes,
        get_day=demo_server.fake_intraday if demo else get_intraday,
        get_key_stats=demo_server.fake_stats if demo else get_stats,
        universe_path=demo_server.demo_universe() if demo else universe,
        discover_in_background=False,
        discover_workers=workers,
    )
    client = TestClient(app)

    lists = {s: client.get(f"/api/discover?standard={s}").json() for s in STANDARDS}
    results = lists[STANDARDS[0]]["results"]
    # a ticker Yahoo knows nothing about is usually a typo or a delisting, not a real verdict
    gaps = {r["ticker"] for r in results if r.get("kind") == "error" or r["details"]["no_data"]}
    if not demo and results and len(gaps) / len(results) > MAX_NO_DATA:
        print(f"Yahoo Finance gave nothing for {len(gaps)} of {len(results)}, not publishing")
        return TOO_MANY_GAPS

    tickers = [r["ticker"] for r in results if r["ticker"] not in gaps]
    for standard, body in lists.items():
        body["results"] = [r for r in body["results"] if r["ticker"] not in gaps]
        body["total"] = body["done"] = len(body["results"])
        _write(out / f"discover-{standard}.json", body)

    for ticker in tickers:
        verdicts: dict[str, Any] = {}
        prices: list[Any] = []
        day: list[Any] = []
        key_stats: Any = None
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
        if verdicts:
            _write(
                out / "stocks" / f"{ticker}.json",
                {
                    "ticker": ticker,
                    "verdicts": verdicts,
                    "prices": prices,
                    "intraday": day,
                    "stats": key_stats,
                },
            )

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
    print(f"Wrote data for {len(tickers)} stocks to {out}, left out {len(gaps)} with no data")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default="web/public/demo-data", help="folder to write into")
    parser.add_argument("--demo", action="store_true", help="use made-up figures, no internet")
    parser.add_argument("--universe", default="universe.yaml", help="the Discover list")
    parser.add_argument("--workers", type=int, default=8, help="tickers to fetch at once")
    args = parser.parse_args()
    return build(Path(args.out), args.demo, args.universe, args.workers)


if __name__ == "__main__":
    sys.exit(main())
