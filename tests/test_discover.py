from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from clearsift.config import ConfigError
from clearsift.discover import MAX_AGE, Discoverer, load_universe


def test_load_universe_keeps_order_and_drops_repeats(tmp_path: Path) -> None:
    path = tmp_path / "universe.yaml"
    path.write_text("tech: [aapl, MSFT, ON]\nfunds: [SPUS, AAPL]\n")

    # ON is a real ticker, so it must stay text rather than turn into true
    assert load_universe(path) == ["AAPL", "MSFT", "ON", "SPUS"]


@pytest.mark.parametrize("text", ["- AAPL\n", "tech: AAPL\n", "tech: [AAPL, [X]]\n", "tech: [\n"])
def test_load_universe_refuses_bad_files(tmp_path: Path, text: str) -> None:
    path = tmp_path / "universe.yaml"
    path.write_text(text)

    with pytest.raises(ConfigError):
        load_universe(path)


def test_load_universe_missing_file(tmp_path: Path) -> None:
    with pytest.raises(ConfigError):
        load_universe(tmp_path / "nope.yaml")


def test_the_repo_universe_loads() -> None:
    tickers = load_universe(Path(__file__).parent.parent / "universe.yaml")

    assert len(tickers) > 50
    assert all(t == t.upper() for t in tickers)


class Clock:
    def __init__(self) -> None:
        self.time = datetime(2026, 12, 1, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.time


def _discoverer(screen: Any, clock: Clock | None = None) -> Discoverer:
    return Discoverer(
        load_tickers=lambda: ["A", "B", "C"],
        screen=screen,
        background=False,
        now=clock or Clock(),
    )


def test_screens_every_ticker_in_order() -> None:
    snap = _discoverer(lambda t: [t]).snapshot()

    assert snap.state == "done"
    assert (snap.done, snap.total) == (3, 3)
    assert [t for t, _ in snap.results] == ["A", "B", "C"]


def test_one_bad_ticker_does_not_stop_the_rest() -> None:
    def screen(ticker: str) -> Any:
        if ticker == "B":
            raise RuntimeError("secret detail")
        if ticker == "C":
            raise ValueError("bad config group")
        return [ticker]

    snap = _discoverer(screen).snapshot()

    outcomes = dict(snap.results)
    assert outcomes["A"] == ["A"]
    assert "secret" not in outcomes["B"]
    assert outcomes["C"] == "bad config group"


def test_reuses_a_fresh_result_and_redoes_a_stale_one() -> None:
    calls: list[str] = []
    clock = Clock()
    discoverer = _discoverer(lambda t: calls.append(t) or [t], clock)

    discoverer.snapshot()
    discoverer.snapshot()
    assert len(calls) == 3

    clock.time += MAX_AGE + timedelta(minutes=1)
    discoverer.snapshot()
    assert len(calls) == 6
