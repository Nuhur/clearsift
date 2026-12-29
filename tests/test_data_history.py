from datetime import UTC, datetime, timedelta
from pathlib import Path

import pandas as pd

from clearsift.data.history import YearFigures, get_history, history_from_frames

NOW = datetime(2026, 6, 1, 12, 0, tzinfo=UTC)
Y24, Y25 = pd.Timestamp("2024-09-30"), pd.Timestamp("2025-09-30")


def _frame(rows: dict[str, list[float | None]]) -> pd.DataFrame:
    # yfinance puts the newest year first, with one column per year
    return pd.DataFrame(rows, index=[Y25, Y24]).T


def test_history_lines_up_the_years_oldest_first() -> None:
    income = _frame({"Total Revenue": [400.0, 380.0], "Net Income": [90.0, None]})
    balance = _frame({"Total Debt": [100.0, 110.0], "Cash And Cash Equivalents": [30.0, 25.0]})

    years = history_from_frames(income, balance)

    assert years == [
        YearFigures(2024, revenue=380.0, net_income=None, total_debt=110.0, cash=25.0),
        YearFigures(2025, revenue=400.0, net_income=90.0, total_debt=100.0, cash=30.0),
    ]


def test_history_prefers_cash_with_short_term_investments() -> None:
    balance = _frame(
        {
            "Cash Cash Equivalents And Short Term Investments": [50.0, 40.0],
            "Cash And Cash Equivalents": [30.0, 25.0],
        }
    )

    assert [y.cash for y in history_from_frames(None, balance)] == [40.0, 50.0]


def test_history_with_nothing_gives_nothing() -> None:
    assert history_from_frames(None, pd.DataFrame()) == []


def test_get_history_caches_for_a_week(tmp_path: Path) -> None:
    db = tmp_path / "history.db"
    calls: list[str] = []

    def fetch(ticker: str) -> list[YearFigures]:
        calls.append(ticker)
        return [YearFigures(2025, revenue=1.0)]

    assert get_history("AAPL", db_path=db, fetch=fetch, now=NOW)[0].revenue == 1.0
    get_history("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(days=6))
    assert calls == ["AAPL"]
    get_history("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(days=8))
    assert calls == ["AAPL", "AAPL"]


def test_get_history_never_caches_an_empty_answer(tmp_path: Path) -> None:
    db = tmp_path / "history.db"
    calls: list[str] = []

    def fetch(ticker: str) -> list[YearFigures]:
        calls.append(ticker)
        return []

    get_history("AAPL", db_path=db, fetch=fetch, now=NOW)
    get_history("AAPL", db_path=db, fetch=fetch, now=NOW)
    assert calls == ["AAPL", "AAPL"]
