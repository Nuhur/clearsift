from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from clearsift.data import news as news_module
from clearsift.data.news import NewsItem, fetch_news, get_news, parse_story

NOW = datetime(2026, 6, 1, 12, 0, tzinfo=UTC)


def _story(title: str, when: str, url: str = "https://example.com/a") -> dict[str, Any]:
    return {
        "id": title,
        "content": {
            "title": title,
            "summary": "What happened.",
            "pubDate": when,
            "provider": {"displayName": "Reuters"},
            "canonicalUrl": {"url": url},
            "clickThroughUrl": None,
        },
    }


def test_parse_story_new_layout() -> None:
    item = parse_story(_story("Apple beats forecasts", "2026-06-01T09:30:00Z"))

    assert item == NewsItem(
        title="Apple beats forecasts",
        url="https://example.com/a",
        publisher="Reuters",
        published=datetime(2026, 6, 1, 9, 30, tzinfo=UTC),
        summary="What happened.",
    )


def test_parse_story_old_layout() -> None:
    item = parse_story(
        {
            "title": "Old style",
            "link": "https://example.com/b",
            "publisher": "AP",
            "providerPublishTime": 0,
        }
    )

    assert item is not None
    assert (item.publisher, item.published) == ("AP", datetime(1970, 1, 1, tzinfo=UTC))


@pytest.mark.parametrize(
    "raw",
    [
        None,
        {},
        {"content": {"title": "No link"}},
        _story("Bad link", "x", url="javascript:alert(1)"),
    ],
)
def test_parse_story_drops_unusable_stories(raw: Any) -> None:
    assert parse_story(raw) is None


def test_fetch_news_sorts_dedupes_and_fails_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    class Ticker:
        def get_news(self, count: int) -> list[Any]:
            return [
                _story("Older", "2026-05-30T09:00:00Z"),
                _story("Newer", "2026-06-01T09:00:00Z"),
                _story("Newer", "2026-06-01T09:00:00Z"),
            ]

    monkeypatch.setattr(news_module.yf, "Ticker", lambda ticker: Ticker())
    assert [item.title for item in fetch_news("AAPL")] == ["Newer", "Older"]

    class Broken:
        def get_news(self, count: int) -> Any:
            raise RuntimeError("down")

    monkeypatch.setattr(news_module.yf, "Ticker", lambda ticker: Broken())
    assert fetch_news("AAPL") == []


def test_get_news_caches_for_an_hour(tmp_path: Path) -> None:
    db = tmp_path / "news.db"
    story = [NewsItem("A", "https://example.com/a", "Reuters", NOW, None)]
    calls: list[str] = []

    def fetch(ticker: str) -> list[NewsItem]:
        calls.append(ticker)
        return story

    assert get_news("AAPL", db_path=db, fetch=fetch, now=NOW) == story
    assert get_news("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(minutes=30)) == story
    assert len(calls) == 1
    get_news("AAPL", db_path=db, fetch=fetch, now=NOW + timedelta(hours=2))
    assert len(calls) == 2
