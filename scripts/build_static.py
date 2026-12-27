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
from clearsift.data.prices import get_closes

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


def build(out: Path, demo: bool, universe: str) -> int:
    """Write every response the website needs as a JSON file, and return the exit code."""
    app = create_app(
        "config.yaml",
        get=demo_server.fake_get if demo else get_financials,
        # the website never sees a real account, only the made-up one
        make_client=demo_server.FakeClient,
        get_prices=demo_server.fake_prices if demo else get_closes,
        universe_path=demo_server.demo_universe() if demo else universe,
        discover_in_background=False,
    )
    client = TestClient(app)

    tickers: list[str] = []
    for standard in STANDARDS:
        body = client.get(f"/api/discover?standard={standard}").json()
        _write(out / f"discover-{standard}.json", body)
        tickers = [r["ticker"] for r in body["results"]]
        missing = sum(1 for r in body["results"] if r.get("details", {}).get("no_data"))

    if not demo and tickers and missing / len(tickers) > MAX_NO_DATA:
        print(f"Yahoo Finance gave nothing for {missing} of {len(tickers)}, not publishing")
        return TOO_MANY_GAPS

    for ticker in tickers:
        for standard in STANDARDS:
            response = client.get(f"/api/stocks/{ticker}?standard={standard}")
            if response.status_code == 200:
                _write(out / "stocks" / f"{ticker}-{standard}.json", response.json())

    _write(out / "portfolio.json", client.get("/api/portfolio?compare=true").json())
    _write(
        out / "portfolio-values.json",
        client.get("/api/portfolio?compare=true&show_values=true").json(),
    )
    _write(
        out / "meta.json",
        {"built_at": datetime.now(UTC).isoformat(), "source": "demo" if demo else "yahoo"},
    )
    print(f"Wrote data for {len(tickers)} stocks to {out}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default="web/public/demo-data", help="folder to write into")
    parser.add_argument("--demo", action="store_true", help="use made-up figures, no internet")
    parser.add_argument("--universe", default="universe.yaml", help="the Discover list")
    args = parser.parse_args()
    return build(Path(args.out), args.demo, args.universe)


if __name__ == "__main__":
    sys.exit(main())
