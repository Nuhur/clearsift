from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

import clearsift.api.app as api_app
from clearsift.api.app import BUILD_HINT, create_app, serve


def _quiet(ticker: str, **kwargs: object) -> None:
    """Stands in for the day's prices and stats, so no test goes online."""
    return None


def _no_get(*args: Any, **kwargs: Any) -> Any:
    raise AssertionError("nothing should be fetched")


def _no_client() -> Any:
    raise AssertionError("Trading 212 shouldn't be called")


@pytest.fixture
def web_dir(tmp_path: Path) -> Path:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><title>app</title>")
    (dist / "assets" / "app.js").write_text("console.log('hi')")
    # a file next to the build folder that must never be served
    (tmp_path / "secret.txt").write_text("keep out")
    return dist


def _client(web_dir: Path | None) -> TestClient:
    app = create_app(
        "config.yaml",
        get=_no_get,
        make_client=_no_client,
        web_dir=web_dir,
        get_day=lambda t, **k: [],
        get_key_stats=_quiet,
        get_headlines=lambda t, **k: [],
        get_years=lambda t, **k: [],
        get_reports=lambda t, **k: [],
    )
    return TestClient(app, raise_server_exceptions=False)


def test_home_page_is_the_web_app(web_dir: Path) -> None:
    response = _client(web_dir).get("/")

    assert response.status_code == 200
    assert "<title>app</title>" in response.text


def test_deep_links_get_the_web_app(web_dir: Path) -> None:
    response = _client(web_dir).get("/stock/AAPL")

    assert response.status_code == 200
    assert "<title>app</title>" in response.text


def test_built_files_are_served(web_dir: Path) -> None:
    response = _client(web_dir).get("/assets/app.js")

    assert response.status_code == 200
    assert "console.log" in response.text


def test_api_still_answers(web_dir: Path) -> None:
    assert _client(web_dir).get("/api/health").json() == {"status": "ok"}


def test_unknown_api_address_is_a_404_not_the_page(web_dir: Path) -> None:
    response = _client(web_dir).get("/api/nope")

    assert response.status_code == 404
    assert response.json() == {"message": "no such API address"}


def test_files_outside_the_build_are_never_served(web_dir: Path) -> None:
    response = _client(web_dir).get("/../secret.txt")

    assert "keep out" not in response.text
    response = _client(web_dir).get("/%2e%2e/secret.txt")
    assert "keep out" not in response.text


def test_no_web_app_without_a_build(tmp_path: Path) -> None:
    client = _client(tmp_path / "missing")

    assert client.get("/").status_code == 404
    assert client.get("/api/health").status_code == 200


def test_serve_says_to_build_when_dist_is_missing(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    serve(
        tmp_path / "config.yaml",
        get=_no_get,
        make_client=_no_client,
        run=lambda app, **kwargs: None,
        web_dir=tmp_path / "missing",
    )

    assert BUILD_HINT in capsys.readouterr().out


def test_serve_opens_the_browser_when_asked(web_dir: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    opened: list[tuple[Any, ...]] = []

    class FakeTimer:
        def __init__(self, delay: float, target: Any, args: tuple[Any, ...]) -> None:
            opened.append(args)

        def start(self) -> None:
            pass

    monkeypatch.setattr(api_app.threading, "Timer", FakeTimer)
    serve(
        "config.yaml",
        get=_no_get,
        make_client=_no_client,
        run=lambda app, **kwargs: None,
        web_dir=web_dir,
        open_browser=True,
    )

    assert opened == [("http://127.0.0.1:8000",)]


# discover


def test_discover_endpoint_screens_the_list(tmp_path: Path) -> None:
    import yaml

    from clearsift.data.models import CompanyFinancials

    config = yaml.safe_load(Path("config.yaml").read_text())
    (tmp_path / "config.yaml").write_text(yaml.safe_dump(config))
    (tmp_path / "universe.yaml").write_text("tech: [GOOD, NOPE]\n")

    def get(ticker: str, **kwargs: Any) -> CompanyFinancials:
        if ticker != "GOOD":
            return CompanyFinancials(ticker)
        return CompanyFinancials(
            ticker,
            company_name="Good Co",
            sector="Technology",
            industry="Software - Infrastructure",
            quote_type="EQUITY",
            market_cap=1000.0,
            total_debt=10.0,
            cash_and_short_term_investments=10.0,
            total_revenue=100.0,
            interest_income=1.0,
            interest_income_revenue=100.0,
            interest_income_year=2025,
            latest_income_statement_year=2025,
            total_assets=500.0,
            accounts_receivable=10.0,
            balance_sheet_debt=10.0,
            balance_sheet_cash=10.0,
        )

    app = create_app(
        tmp_path / "config.yaml",
        get=get,
        make_client=_no_client,
        universe_path=tmp_path / "universe.yaml",
        discover_in_background=False,
    )
    body = TestClient(app).get("/api/discover?standard=ftse").json()

    assert (body["state"], body["done"], body["total"]) == ("done", 2, 2)
    good, nope = body["results"]
    assert good["ticker"] == "GOOD" and good["methodology"] == "FTSE" and good["passes"]
    assert nope["ticker"] == "NOPE" and not nope["passes"]
