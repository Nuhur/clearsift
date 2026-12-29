from __future__ import annotations

import sqlite3
from collections.abc import Mapping
from contextlib import closing
from dataclasses import dataclass
from datetime import date
from pathlib import Path

DEFAULT_CHANGES_PATH = Path("data/changes.db")
# a month of days is plenty to compare against
KEEP_DAYS = 31


@dataclass(frozen=True)
class Changes:
    """Which stocks started or stopped getting through since an earlier day."""

    since: date
    started: list[str]
    stopped: list[str]


def diff_statuses(
    before: Mapping[str, bool], after: Mapping[str, bool]
) -> tuple[list[str], list[str]]:
    """Return the tickers that started and stopped passing, only counting ones in both."""
    both = sorted(set(before) & set(after))
    started = [t for t in both if after[t] and not before[t]]
    stopped = [t for t in both if before[t] and not after[t]]
    return started, stopped


def record_and_compare(
    standard: str, today: date, statuses: Mapping[str, bool], db_path: Path
) -> Changes | None:
    """Save today's results and compare them with the latest earlier day, if there is one."""
    with closing(_connect(db_path)) as conn, conn:
        conn.execute(
            "DELETE FROM statuses WHERE standard = ? AND day = ?", (standard, today.isoformat())
        )
        conn.executemany(
            "INSERT INTO statuses (day, standard, ticker, passes) VALUES (?, ?, ?, ?)",
            [(today.isoformat(), standard, t, int(p)) for t, p in statuses.items()],
        )
        days = [
            row[0]
            for row in conn.execute(
                "SELECT DISTINCT day FROM statuses WHERE standard = ? ORDER BY day DESC",
                (standard,),
            )
        ]
        for old in days[KEEP_DAYS:]:
            conn.execute("DELETE FROM statuses WHERE standard = ? AND day = ?", (standard, old))
        earlier = [d for d in days if d < today.isoformat()]
        if not earlier:
            return None
        before = {
            row[0]: bool(row[1])
            for row in conn.execute(
                "SELECT ticker, passes FROM statuses WHERE standard = ? AND day = ?",
                (standard, earlier[0]),
            )
        }
    started, stopped = diff_statuses(before, statuses)
    return Changes(since=date.fromisoformat(earlier[0]), started=started, stopped=stopped)


def _connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS statuses (day TEXT NOT NULL, standard TEXT NOT NULL, "
        "ticker TEXT NOT NULL, passes INTEGER NOT NULL, PRIMARY KEY (day, standard, ticker))"
    )
    return conn
