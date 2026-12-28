import importlib.util
import json
import sys
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).parent.parent / "scripts"


def _load():
    sys.path.insert(0, str(SCRIPTS))
    spec = importlib.util.spec_from_file_location("build_static", SCRIPTS / "build_static.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_demo_build_writes_every_file_the_website_reads(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # the script reads config.yaml from the repo root, like clearsift serve does
    monkeypatch.chdir(SCRIPTS.parent)
    build_static = _load()

    assert build_static.build(tmp_path, demo=True, universe="universe.yaml") == 0

    for standard in ("aaoifi", "ftse", "msci"):
        body = json.loads((tmp_path / f"discover-{standard}.json").read_text())
        assert body["state"] == "done" and body["results"]
    stock = json.loads((tmp_path / "stocks" / "AAPL.json").read_text())
    assert set(stock["verdicts"]) == {"aaoifi", "ftse", "msci"} and stock["prices"]
    assert json.loads((tmp_path / "meta.json").read_text())["source"] == "demo"
    sample = json.loads((tmp_path / "portfolio.json").read_text())
    # amounts only ever go in the file the "Show amounts" switch asks for
    assert all(h["values"] is None for h in sample["holdings"])
    with_values = json.loads((tmp_path / "portfolio-values.json").read_text())
    assert any(h["values"] is not None for h in with_values["holdings"])


def test_previous_with_nothing_to_fetch_gives_nothing() -> None:
    build_static = _load()

    previous = build_static.Previous(None)
    assert previous.stock("AAPL") is None
    assert previous.entry("aaoifi", "AAPL") is None


def test_previous_unreachable_site_gives_nothing() -> None:
    build_static = _load()

    # port 9 on this machine never answers, so this fails fast without going online
    previous = build_static.Previous("http://127.0.0.1:9/demo-data")
    assert previous.stock("AAPL") is None


def test_gaps_are_errors_or_no_data() -> None:
    build_static = _load()

    assert build_static._is_gap({"kind": "error"})
    assert build_static._is_gap({"kind": "comparison", "details": {"no_data": True}})
    assert not build_static._is_gap({"kind": "comparison", "details": {"no_data": False}})
