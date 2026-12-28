from __future__ import annotations

import json
import sqlite3
from collections.abc import Callable
from contextlib import closing
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import yfinance as yf

DEFAULT_NEWS_PATH = Path("data/news.db")
# headlines go stale fast, but there's no need to ask Yahoo more than once an hour
MAX_NEWS_AGE = timedelta(hours=1)
MAX_STORIES = 8
_SCHEMA_VERSION = 1


@dataclass(frozen=True)
class NewsItem:
    title: str
    url: str
    publisher: str | None = None
    # always in UTC
    published: datetime | None = None
    summary: str | None = None


def _text(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _url(value: Any) -> str | None:
    url = value.get("url") if isinstance(value, dict) else value
    # only real web links, so a page can never be handed something like javascript:
    return url if isinstance(url, str) and url.startswith(("https://", "http://")) else None


def _when(value: Any) -> datetime | None:
    try:
        if isinstance(value, int | float):
            return datetime.fromtimestamp(value, UTC)
        if isinstance(value, str):
            moment = datetime.fromisoformat(value.replace("Z", "+00:00"))
            return moment.astimezone(UTC) if moment.tzinfo else None
    except (ValueError, OverflowError, OSError):
        return None
    return None


def parse_story(raw: Any) -> NewsItem | None:
    """Turn one story from yfinance into a NewsItem, in the old or the new layout, or None."""
    if not isinstance(raw, dict):
        return None
    nested = raw.get("content")
    content: dict[str, Any] = nested if isinstance(nested, dict) else raw
    title = _text(content.get("title"))
    url = (
        _url(content.get("clickThroughUrl"))
        or _url(content.get("canonicalUrl"))
        or _url(content.get("link"))
    )
    if title is None or url is None:
        return None
    provider = content.get("provider")
    publisher = _text(provider.get("displayName")) if isinstance(provider, dict) else None
    return NewsItem(
        title=title,
        url=url,
        publisher=publisher or _text(content.get("publisher")),
        published=_when(content.get("pubDate") or content.get("providerPublishTime")),
        summary=_text(content.get("summary")) or _text(content.get("description")),
    )


def fetch_news(ticker: str) -> list[NewsItem]:
    """Get a stock's latest headlines from yfinance, newest first, or nothing if it fails."""
    try:
        stories = yf.Ticker(ticker).get_news(count=MAX_STORIES * 2)
    except Exception:
        return []
    items: list[NewsItem] = []
    seen: set[str] = set()
    for raw in stories or []:
        item = parse_story(raw)
        # the same story often comes back twice under different ids
        if item is None or item.title in seen:
            continue
        seen.add(item.title)
        items.append(item)
    stamp = datetime.min.replace(tzinfo=UTC)
    items.sort(key=lambda item: item.published or stamp, reverse=True)
    return items[:MAX_STORIES]


def get_news(
    ticker: str,
    *,
    db_path: Path = DEFAULT_NEWS_PATH,
    fetch: Callable[[str], list[NewsItem]] = fetch_news,
    now: datetime | None = None,
    refresh: bool = False,
) -> list[NewsItem]:
    """Return a stock's headlines from an hour-long cache, or fetch fresh ones."""
    moment = now or datetime.now(UTC)
    if not refresh and db_path.exists():
        cached = _load(ticker, db_path, moment)
        if cached is not None:
            return cached
    fresh = fetch(ticker)
    if fresh:
        body = json.dumps(
            [
                {
                    **asdict(item),
                    "published": item.published.isoformat() if item.published else None,
                }
                for item in fresh
            ]
        )
        with closing(_connect(db_path)) as conn, conn:
            conn.execute(
                "INSERT OR REPLACE INTO news (ticker, body, fetched_at) VALUES (?, ?, ?)",
                (ticker, body, moment.astimezone(UTC).isoformat()),
            )
    return fresh


def _load(ticker: str, db_path: Path, now: datetime) -> list[NewsItem] | None:
    with closing(_connect(db_path)) as conn:
        row = conn.execute(
            "SELECT body, fetched_at FROM news WHERE ticker = ?", (ticker,)
        ).fetchone()
    if row is None:
        return None
    try:
        fetched_at = datetime.fromisoformat(row[1])
        items = [
            NewsItem(**{**item, "published": _when(item.get("published"))})
            for item in json.loads(row[0])
        ]
    except (TypeError, ValueError):
        return None
    age = now - fetched_at
    if fetched_at.tzinfo is None or age < timedelta(0) or age >= MAX_NEWS_AGE:
        return None
    return items


def _connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    if conn.execute("PRAGMA user_version").fetchone()[0] != _SCHEMA_VERSION:
        conn.execute("DROP TABLE IF EXISTS news")
        conn.execute(f"PRAGMA user_version = {_SCHEMA_VERSION}")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS news "
        "(ticker TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at TEXT NOT NULL)"
    )
    return conn
