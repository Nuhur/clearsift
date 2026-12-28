from __future__ import annotations

import logging
import re
import threading
import webbrowser
from collections.abc import Callable
from dataclasses import replace
from functools import partial
from pathlib import Path

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from clearsift.api.schemas import (
    ComparisonOut,
    DiscoverOut,
    HealthOut,
    PortfolioOut,
    ScreenOut,
    ScreenResult,
    StockDetailOut,
    TickerError,
    comparison_out,
    holding_out,
    intraday_out,
    news_out,
    prices_out,
    stats_out,
    verdict_out,
)
from clearsift.cards import load_screening_config, parse_tickers
from clearsift.config import ConfigError, Methodology, ScreeningConfig
from clearsift.data.cache import get_financials
from clearsift.data.models import CompanyFinancials
from clearsift.data.news import NewsItem, get_news
from clearsift.data.prices import IntradayPoint, PricePoint, get_closes, get_intraday
from clearsift.data.stats import StockStats, get_stats
from clearsift.discover import WORKERS as DISCOVER_WORKERS
from clearsift.discover import Discoverer, load_universe
from clearsift.portfolio import (
    PositionSource,
    fetch_positions,
    portfolio_summary,
    review_lines,
    screen_holdings,
)
from clearsift.screening.screen import compare_stock, screen_stock
from clearsift.t212.client import T212Client, T212ConfigError, T212Error

logger = logging.getLogger(__name__)

# letters, digits and the bits yfinance uses, e.g. BRK-B, VOD.L, ^GSPC, GBPUSD=X
_TICKER = re.compile(r"\^?[A-Z0-9][A-Z0-9.\-=]{0,19}")

GENERIC_ERROR = "something went wrong"
# shown on one ticker's row when screening it crashed, the details go in the server log
TICKER_ERROR = "couldn't screen this one, check the terminal running clearsift serve"

# each ticker can mean a trip to yfinance, so keep one request from taking forever
MAX_TICKERS = 20

# this talks to your Trading 212 account, so only this machine can reach it
HOST = "127.0.0.1"
PORT = 8000
# where the React app runs in development, nothing else gets to call the API
ALLOWED_ORIGINS = ("http://localhost:5173",)
# where `npm run build` puts the web app, relative to the repo
WEB_DIR = Path("web/dist")
BUILD_HINT = "Build the web app first: cd web && npm install && npm run build"


def clean_ticker(text: str) -> str | None:
    """Return the ticker in uppercase, or None if it doesn't look like a ticker."""
    ticker = text.strip().upper()
    return ticker if _TICKER.fullmatch(ticker) else None


def pick_standard(config: ScreeningConfig, standard: str | None) -> str:
    """Return the label of the asked-for standard, or the config's own if none was asked for."""
    return pick_methodology(config, standard).label


def pick_methodology(config: ScreeningConfig, standard: str | None) -> Methodology:
    """Return the asked-for standard, or the config's own if none was asked for."""
    if standard is None:
        return config.methodology
    by_name = {m.name.lower(): m for m in config.methodologies}
    method = by_name.get(standard.strip().lower())
    if method is None:
        # the names come from config.yaml, so listing them gives nothing away
        raise HTTPException(422, f"standard must be one of: {', '.join(by_name)}")
    return method


def create_app(
    config_path: str | Path = "config.yaml",
    get: Callable[..., CompanyFinancials] = get_financials,
    make_client: Callable[[], PositionSource] = T212Client.from_env,
    get_prices: Callable[..., list[PricePoint]] = get_closes,
    get_day: Callable[..., list[IntradayPoint]] = get_intraday,
    get_key_stats: Callable[..., StockStats | None] = get_stats,
    get_headlines: Callable[..., list[NewsItem]] = get_news,
    web_dir: str | Path | None = None,
    universe_path: str | Path = "universe.yaml",
    discover_in_background: bool = True,
    discover_workers: int = DISCOVER_WORKERS,
) -> FastAPI:
    """Build the clearsift API, with the data sources passed in so tests can fake them."""
    app = FastAPI(
        title="clearsift",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
        swagger_ui_oauth2_redirect_url=None,
    )
    # nothing here changes anything, so the browser only ever needs GET
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(ALLOWED_ORIGINS),
        allow_methods=["GET"],
        allow_credentials=False,
    )
    _add_error_handlers(app)

    def load() -> ScreeningConfig:
        # read it every time, so edits to config.yaml show up without a restart
        return load_screening_config(config_path)

    def getter(refresh: bool) -> Callable[..., CompanyFinancials]:
        return partial(get, refresh=True) if refresh else get

    discoverer = Discoverer(
        load_tickers=lambda: load_universe(universe_path),
        screen=lambda ticker: compare_stock(ticker, load(), get=get),
        background=discover_in_background,
        workers=discover_workers,
    )

    @app.get("/api/discover")
    def discover(standard: str | None = None) -> DiscoverOut:
        chosen = pick_standard(load(), standard)
        snap = discoverer.snapshot()
        results: list[ScreenResult] = []
        for ticker, outcome in snap.results:
            if isinstance(outcome, str):
                results.append(TickerError(ticker=ticker, message=outcome))
            else:
                results.append(comparison_out(outcome, chosen))
        return DiscoverOut(
            state="done" if snap.state == "done" else "running",
            done=snap.done,
            total=snap.total,
            results=results,
        )

    @app.get("/api/health")
    def health() -> HealthOut:
        return HealthOut()

    @app.get("/api/screen")
    def screen(
        tickers: str, compare: bool = False, refresh: bool = False, standard: str | None = None
    ) -> ScreenOut:
        names = parse_tickers(tickers)
        if not names:
            raise HTTPException(400, "give at least one ticker")
        if len(names) > MAX_TICKERS:
            raise HTTPException(422, f"give at most {MAX_TICKERS} tickers, got {len(names)}")
        config = load()
        method = pick_methodology(config, standard)
        # the verdicts follow whichever standard was asked for, not just the one in config
        config = replace(config, methodology=method)
        fetch = getter(refresh)
        results: list[ScreenResult] = []
        for name in names:
            ticker = clean_ticker(name)
            if ticker is None:
                results.append(TickerError(ticker=name, message="that doesn't look like a ticker"))
                continue
            try:
                if compare:
                    verdicts = compare_stock(ticker, config, get=fetch)
                    results.append(comparison_out(verdicts, method.label))
                else:
                    results.append(verdict_out(screen_stock(ticker, config, get=fetch)))
            except ValueError as exc:
                # one bad ticker shouldn't stop the others from showing
                results.append(TickerError(ticker=ticker, message=str(exc)))
            except Exception:
                # same for a crash, but its text could hold anything, so it stays in the log
                logger.exception("couldn't screen %s", ticker)
                results.append(TickerError(ticker=ticker, message=TICKER_ERROR))
        return ScreenOut(results=results)

    @app.get("/api/stocks/{ticker}")
    def stock(ticker: str, refresh: bool = False, standard: str | None = None) -> StockDetailOut:
        cleaned = clean_ticker(ticker)
        if cleaned is None:
            raise HTTPException(400, "that doesn't look like a ticker")
        config = load()
        chosen = pick_standard(config, standard)
        try:
            verdicts = compare_stock(cleaned, config, get=getter(refresh))
        except ValueError as exc:
            raise HTTPException(500, str(exc)) from exc
        verdict: ComparisonOut = comparison_out(verdicts, chosen)
        try:
            prices = get_prices(cleaned, refresh=refresh)
        except Exception:
            # the chart is a nice extra, so a broken price cache shouldn't hide the verdict
            logger.exception("couldn't load prices for %s", cleaned)
            prices = []
        # the day's chart and the stats are extras too, so each one can fail on its own
        try:
            day = get_day(cleaned, refresh=refresh)
        except Exception:
            logger.exception("couldn't load today's prices for %s", cleaned)
            day = []
        try:
            key_stats = get_key_stats(cleaned, refresh=refresh)
        except Exception:
            logger.exception("couldn't load stats for %s", cleaned)
            key_stats = None
        try:
            headlines = get_headlines(cleaned, refresh=refresh)
        except Exception:
            logger.exception("couldn't load news for %s", cleaned)
            headlines = []
        return StockDetailOut(
            ticker=cleaned,
            verdict=verdict,
            prices=prices_out(prices),
            intraday=intraday_out(day),
            stats=stats_out(key_stats),
            news=news_out(headlines),
        )

    @app.get("/api/portfolio")
    def portfolio(
        compare: bool = False, refresh: bool = False, show_values: bool = False
    ) -> PortfolioOut:
        config = load()
        try:
            positions = fetch_positions(make_client)
        except T212ConfigError as exc:
            # these messages only name what's missing, never what the key or secret hold
            raise HTTPException(500, f"Trading 212 error: {exc}") from exc
        except T212Error as exc:
            # these never hold the key, secret or response body, just the status and path
            raise HTTPException(502, f"Trading 212 error: {exc}") from exc
        try:
            holdings = screen_holdings(positions, config, compare, getter(refresh))
        except ValueError as exc:
            raise HTTPException(500, f"screening error: {exc}") from exc
        return PortfolioOut(
            holdings=[holding_out(h, compare, show_values) for h in holdings],
            summary=portfolio_summary(holdings),
            review=review_lines(holdings),
        )

    if web_dir is not None and (Path(web_dir) / "index.html").is_file():
        _add_web_app(app, Path(web_dir))

    return app


def _add_web_app(app: FastAPI, web_dir: Path) -> None:
    root = web_dir.resolve()

    @app.get("/{path:path}", include_in_schema=False)
    def web(path: str) -> FileResponse:
        # a wrong /api address should say so, not quietly get the web page back
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "no such API address")
        file = (root / path).resolve()
        # anything outside the build folder, like ../.env, never gets served
        if path and file.is_relative_to(root) and file.is_file():
            return FileResponse(file)
        # every page address is handled by the web app itself, e.g. /stock/AAPL
        return FileResponse(root / "index.html")


def serve(
    config_path: str | Path = "config.yaml",
    *,
    get: Callable[..., CompanyFinancials] = get_financials,
    make_client: Callable[[], PositionSource] = T212Client.from_env,
    run: Callable[..., None] = uvicorn.run,
    web_dir: str | Path = WEB_DIR,
    open_browser: bool = False,
) -> None:
    """Start the app on this machine only, at http://127.0.0.1:8000."""
    url = f"http://{HOST}:{PORT}"
    if not (Path(web_dir) / "index.html").is_file():
        # the API still works on its own, e.g. with the Vite dev server in front of it
        print(f"{BUILD_HINT}\nServing just the API at {url}/api for now.")
    elif open_browser:
        # give uvicorn a moment to start listening before the browser asks for the page
        threading.Timer(1.0, webbrowser.open, args=(url,)).start()
    app = create_app(config_path, get=get, make_client=make_client, web_dir=web_dir)
    run(app, host=HOST, port=PORT)


def _add_error_handlers(app: FastAPI) -> None:
    # every error comes back as {"message": ...} so the front end only has one shape to read

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        return JSONResponse({"message": str(exc.detail)}, status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def bad_request(request: Request, exc: RequestValidationError) -> JSONResponse:
        # FastAPI's own message echoes back what was sent, so only name the bad parameters
        names = sorted({str(error["loc"][-1]) for error in exc.errors() if error.get("loc")})
        message = f"bad or missing parameter: {', '.join(names)}" if names else "bad request"
        return JSONResponse({"message": message}, status_code=422)

    @app.exception_handler(ConfigError)
    async def config_error(request: Request, exc: ConfigError) -> JSONResponse:
        # these are our own messages about config.yaml, nothing secret in them
        return JSONResponse({"message": f"config error: {exc}"}, status_code=500)

    @app.exception_handler(Exception)
    async def unexpected(request: Request, exc: Exception) -> JSONResponse:
        # the details go in the server log, never to the browser
        logger.exception("unhandled error on %s", request.url.path)
        return JSONResponse({"message": GENERIC_ERROR}, status_code=500)
