from datetime import date
from pathlib import Path

from clearsift.data.changes import diff_statuses, record_and_compare


def test_diff_only_counts_tickers_in_both() -> None:
    before = {"A": True, "B": False, "C": True, "GONE": True}
    after = {"A": False, "B": True, "C": True, "NEW": True}

    assert diff_statuses(before, after) == (["B"], ["A"])


def test_first_day_has_nothing_to_compare(tmp_path: Path) -> None:
    db = tmp_path / "changes.db"

    assert record_and_compare("aaoifi", date(2026, 12, 1), {"A": True}, db) is None


def test_compares_with_the_latest_earlier_day(tmp_path: Path) -> None:
    db = tmp_path / "changes.db"
    record_and_compare("aaoifi", date(2026, 12, 1), {"A": True, "B": True}, db)
    record_and_compare("aaoifi", date(2026, 12, 2), {"A": True, "B": False}, db)

    changes = record_and_compare("aaoifi", date(2026, 12, 3), {"A": False, "B": False}, db)

    assert changes is not None
    assert changes.since == date(2026, 12, 2)
    assert (changes.started, changes.stopped) == ([], ["A"])


def test_running_again_the_same_day_keeps_the_same_comparison(tmp_path: Path) -> None:
    db = tmp_path / "changes.db"
    record_and_compare("aaoifi", date(2026, 12, 1), {"A": True}, db)
    record_and_compare("aaoifi", date(2026, 12, 2), {"A": False}, db)

    again = record_and_compare("aaoifi", date(2026, 12, 2), {"A": False}, db)

    assert again is not None and again.stopped == ["A"]


def test_each_standard_is_kept_apart(tmp_path: Path) -> None:
    db = tmp_path / "changes.db"
    record_and_compare("aaoifi", date(2026, 12, 1), {"A": True}, db)

    assert record_and_compare("ftse", date(2026, 12, 2), {"A": False}, db) is None
