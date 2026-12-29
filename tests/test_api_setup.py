import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from starlette.routing import Route

from clearsift.api import create_app
from clearsift.t212 import setup as t212_setup
from clearsift.t212.setup import SetupError, remove_credentials, save_credentials

KEY = "12345678abcdefgh"
SECRET = "s3cret-value_ABCDEFG"
GOOD = {"key": KEY, "secret": SECRET, "env": "live"}
# what the browser sends from the app itself
SAME_SITE = {"X-Clearsift-Setup": "1", "Origin": "http://127.0.0.1:8000"}


@pytest.fixture(autouse=True)
def clean_env(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[None]:
    for name in t212_setup.NAMES:
        monkeypatch.delenv(name, raising=False)
    # is_connected reads .env from here, so point it at an empty folder
    monkeypatch.setattr(t212_setup, "ENV_PATH", tmp_path / "nothing.env")
    yield


def _app(tmp_path: Path, checks: list[tuple[str, str, str]] | None = None, **kwargs: Any) -> Any:
    def check(key: str, secret: str, env: str) -> None:
        if checks is not None:
            checks.append((key, secret, env))
        if key == "wrongwrongwrong":
            raise SetupError("Trading 212 didn't accept that key")

    return create_app(
        tmp_path / "config.yaml",
        get=lambda t, **k: None,
        make_client=lambda: None,
        get_day=lambda t, **k: [],
        get_key_stats=lambda t, **k: None,
        get_headlines=lambda t, **k: [],
        get_years=lambda t, **k: [],
        get_reports=lambda t, **k: [],
        allow_setup=True,
        env_path=tmp_path / ".env",
        check_key=check,
        **kwargs,
    )


def _client(app: Any) -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1:8000")


def test_setup_says_not_connected_without_a_key(tmp_path: Path) -> None:
    body = _client(_app(tmp_path)).get("/api/setup").json()

    assert body == {"connected": False, "env": None, "can_change": True}


def test_saving_a_key_checks_it_then_writes_env(tmp_path: Path) -> None:
    checks: list[tuple[str, str, str]] = []
    (tmp_path / ".env").write_text("TELEGRAM_CHAT_ID=42\nT212_ENV=demo\n", encoding="utf-8")

    response = _client(_app(tmp_path, checks)).post(
        "/api/setup/t212", json={**GOOD, "key": f"  {KEY} "}, headers=SAME_SITE
    )

    assert response.status_code == 200
    assert response.json() == {"connected": True, "env": "live", "can_change": True}
    # the key and secret never come back
    assert KEY not in response.text and SECRET not in response.text
    assert checks == [(KEY, SECRET, "live")]
    text = (tmp_path / ".env").read_text(encoding="utf-8")
    assert "TELEGRAM_CHAT_ID=42" in text
    assert f"T212_API_KEY={KEY}" in text and "T212_ENV=live" in text
    assert text.count("T212_ENV=") == 1
    assert os.environ["T212_API_KEY"] == KEY


def test_a_key_trading_212_refuses_is_not_saved(tmp_path: Path) -> None:
    response = _client(_app(tmp_path)).post(
        "/api/setup/t212", json={**GOOD, "key": "wrongwrongwrong"}, headers=SAME_SITE
    )

    assert response.status_code == 422
    assert "didn't accept" in response.json()["message"]
    assert "wrongwrongwrong" not in response.text
    assert not (tmp_path / ".env").exists()


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"X-Clearsift-Setup": "1", "Origin": "http://evil.example"},
        {"Origin": "http://127.0.0.1:8000"},
        {"X-Clearsift-Setup": "1", "Host": "evil.example"},
    ],
)
def test_saving_refuses_anything_but_the_app_itself(
    tmp_path: Path, headers: dict[str, str]
) -> None:
    response = _client(_app(tmp_path)).post("/api/setup/t212", json=GOOD, headers=headers)

    assert response.status_code == 403
    assert not (tmp_path / ".env").exists()


def test_bad_bodies_never_echo_the_key(tmp_path: Path) -> None:
    response = _client(_app(tmp_path)).post(
        "/api/setup/t212", json={**GOOD, "env": "elsewhere"}, headers=SAME_SITE
    )

    assert response.status_code == 422
    assert KEY not in response.text and SECRET not in response.text


def test_removing_the_key_blanks_it(tmp_path: Path) -> None:
    client = _client(_app(tmp_path))
    client.post("/api/setup/t212", json=GOOD, headers=SAME_SITE)

    response = client.delete("/api/setup/t212", headers=SAME_SITE)

    assert response.json()["connected"] is False
    assert KEY not in (tmp_path / ".env").read_text(encoding="utf-8")
    assert "T212_API_KEY" not in os.environ


def test_without_setup_only_reading_routes_exist(tmp_path: Path) -> None:
    app = create_app(
        tmp_path / "config.yaml", get_years=lambda t, **k: [], get_reports=lambda t, **k: []
    )
    methods = set().union(*(r.methods or set() for r in app.routes if isinstance(r, Route)))

    assert methods <= {"GET", "HEAD"}
    body = TestClient(app).get("/api/setup").json()
    assert body["can_change"] is False


def test_with_setup_only_the_key_routes_can_change_anything(tmp_path: Path) -> None:
    writes = {
        (r.path, m)
        for r in _app(tmp_path).routes
        if isinstance(r, Route)
        for m in (r.methods or set())
        if m not in ("GET", "HEAD")
    }

    assert writes == {("/api/setup/t212", "POST"), ("/api/setup/t212", "DELETE")}


def test_env_file_keeps_other_lines_and_is_private(tmp_path: Path) -> None:
    path = tmp_path / ".env"
    path.write_text("# comment\nT212_API_KEY=old\nOTHER=1\n", encoding="utf-8")

    save_credentials(KEY, SECRET, "demo", path)
    lines = path.read_text(encoding="utf-8").splitlines()

    assert lines == [
        "# comment",
        f"T212_API_KEY={KEY}",
        "OTHER=1",
        f"T212_API_SECRET={SECRET}",
        "T212_ENV=demo",
    ]
    if os.name == "posix":
        assert path.stat().st_mode & 0o077 == 0
    remove_credentials(path)
    assert "T212_API_KEY=" in path.read_text(encoding="utf-8")


@pytest.mark.parametrize(
    ("key", "secret", "env"),
    [("short", SECRET, "live"), (KEY, "has space in it", "live"), (KEY, SECRET, "paper")],
)
def test_check_credentials_refuses_junk_before_asking(key: str, secret: str, env: str) -> None:
    def never(*args: Any) -> Any:
        raise AssertionError("shouldn't ask Trading 212 about junk")

    with pytest.raises(SetupError):
        t212_setup.check_credentials(key, secret, env, make_client=never)


def test_check_credentials_explains_a_refused_key() -> None:
    class Refuses:
        def __init__(self, *args: Any) -> None:
            pass

        def __enter__(self) -> "Refuses":
            return self

        def __exit__(self, *args: Any) -> None:
            pass

        def account_summary(self) -> None:
            raise RuntimeError(
                "Trading 212 rejected the API key or secret (401), check they're right"
            )

    with pytest.raises(SetupError, match="didn't accept") as caught:
        t212_setup.check_credentials(KEY, SECRET, "live", make_client=Refuses)  # type: ignore[arg-type]
    assert KEY not in str(caught.value)
