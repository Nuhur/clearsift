from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Literal

import yaml

from clearsift.config import ConfigError
from clearsift.screening.screen import StockVerdict

logger = logging.getLogger(__name__)

# market caps go stale after a day, so a list older than this gets screened again
MAX_AGE = timedelta(hours=12)
# a few at once is much quicker than one by one, without hammering Yahoo
WORKERS = 4

State = Literal["idle", "running", "done"]


def load_universe(path: str | Path = "universe.yaml") -> list[str]:
    """Read the tickers for the Discover page, in file order without repeats."""
    try:
        # read everything as text, or tickers like ON and O would turn into true and false
        raw = yaml.load(Path(path).read_text(encoding="utf-8"), Loader=yaml.BaseLoader)
    except FileNotFoundError as exc:
        raise ConfigError(f"{path} is missing") from exc
    except yaml.YAMLError as exc:
        raise ConfigError(f"{path} isn't valid YAML") from exc
    if not isinstance(raw, dict):
        raise ConfigError(f"{path} must have headings, each with a list of tickers")
    tickers: list[str] = []
    for heading, group in raw.items():
        if not isinstance(group, list) or not all(isinstance(t, str) and t for t in group):
            raise ConfigError(f"{path}: '{heading}' must be a list of tickers")
        for ticker in group:
            cleaned = ticker.strip().upper()
            if cleaned not in tickers:
                tickers.append(cleaned)
    return tickers


@dataclass
class Snapshot:
    state: State
    done: int
    total: int
    # one entry per ticker screened so far: its verdicts, or the error text
    results: list[tuple[str, list[StockVerdict] | str]]
    finished_at: datetime | None


@dataclass
class Discoverer:
    """Screens the Discover list in the background and hands out how far it's got."""

    load_tickers: Callable[[], list[str]]
    screen: Callable[[str], list[StockVerdict]]
    # tests turn this off, so the whole list is screened before start() returns
    background: bool = True
    workers: int = WORKERS
    now: Callable[[], datetime] = field(default=lambda: datetime.now(UTC))
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)
    _state: State = "idle"
    _total: int = 0
    _results: dict[str, list[StockVerdict] | str] = field(default_factory=dict, repr=False)
    _order: list[str] = field(default_factory=list, repr=False)
    _finished_at: datetime | None = None

    def snapshot(self) -> Snapshot:
        """Start a screen if there's none or it's gone stale, then say where it's up to."""
        start = False
        with self._lock:
            stale = self._finished_at is not None and self.now() - self._finished_at > MAX_AGE
            if self._state == "idle" or (self._state == "done" and stale):
                # load the list now, so a broken universe.yaml shows up as an error straight away
                self._order = self.load_tickers()
                self._total = len(self._order)
                self._results = {}
                self._state = "running"
                start = True
        if start:
            if self.background:
                threading.Thread(target=self._run, daemon=True).start()
            else:
                self._run()
        with self._lock:
            return Snapshot(
                state=self._state,
                done=len(self._results),
                total=self._total,
                results=[(t, self._results[t]) for t in self._order if t in self._results],
                finished_at=self._finished_at,
            )

    def _run(self) -> None:
        with ThreadPoolExecutor(max_workers=self.workers) as pool:
            for ticker, outcome in zip(self._order, pool.map(self._one, self._order), strict=True):
                with self._lock:
                    self._results[ticker] = outcome
        with self._lock:
            self._state = "done"
            self._finished_at = self.now()

    def _one(self, ticker: str) -> list[StockVerdict] | str:
        try:
            return self.screen(ticker)
        except ValueError as exc:
            return str(exc)
        except Exception:
            # one broken ticker shouldn't stop the rest, the details go in the log
            logger.exception("couldn't screen %s for discover", ticker)
            return "couldn't screen this one, check the terminal running clearsift serve"
