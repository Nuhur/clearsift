from __future__ import annotations

import os
import re
from collections.abc import Callable
from pathlib import Path

from dotenv import load_dotenv

from clearsift.t212.client import BASE_URLS, T212Client, T212ConfigError

ENV_PATH = Path(".env")
NAMES = ("T212_API_KEY", "T212_API_SECRET", "T212_ENV")
# keys and secrets are long runs of letters, digits and a few symbols, never spaces
_CREDENTIAL = re.compile(r"[A-Za-z0-9_\-+/=.]{8,200}")


class SetupError(Exception):
    """The key couldn't be saved. The message never holds the key or secret."""


def is_connected(*, load_env_file: bool = True) -> tuple[bool, str | None]:
    """Whether a key and secret are set, and which Trading 212 they're for."""
    if load_env_file:
        load_dotenv(ENV_PATH)
    present = all(os.environ.get(name, "").strip() for name in NAMES)
    env = os.environ.get("T212_ENV", "").strip().lower()
    return present, env if env in BASE_URLS else None


def check_credentials(
    key: str,
    secret: str,
    env: str,
    *,
    make_client: Callable[[str, str, str], T212Client] = T212Client,
) -> None:
    """Make sure the key and secret look right and Trading 212 accepts them."""
    if env not in BASE_URLS:
        raise SetupError("pick live or practice")
    if not _CREDENTIAL.fullmatch(key) or not _CREDENTIAL.fullmatch(secret):
        raise SetupError(
            "that doesn't look like a Trading 212 key and secret, copy them again without spaces"
        )
    try:
        with make_client(key, secret, env) as client:
            # one read-only call is enough to know the key works
            client.account_summary()
    except T212ConfigError as exc:
        raise SetupError(str(exc)) from None
    except Exception as exc:
        # the client's errors only ever name the status and path, never the key
        text = str(exc)
        if "401" in text or "403" in text:
            raise SetupError(
                "Trading 212 didn't accept that key. Check you picked the right account "
                "(live or practice) and that the key has read access to your account and portfolio"
            ) from None
        raise SetupError(f"couldn't check the key with Trading 212: {text}") from None


def save_credentials(key: str, secret: str, env: str, path: Path = ENV_PATH) -> None:
    """Write the key and secret into .env, keeping every other line as it was."""
    values = {"T212_API_KEY": key, "T212_API_SECRET": secret, "T212_ENV": env}
    _write(path, values)
    os.environ.update(values)


def remove_credentials(path: Path = ENV_PATH) -> None:
    """Blank out the key and secret in .env and forget them here."""
    _write(path, {"T212_API_KEY": "", "T212_API_SECRET": ""})
    for name in ("T212_API_KEY", "T212_API_SECRET"):
        os.environ.pop(name, None)


def _write(path: Path, values: dict[str, str]) -> None:
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    left = dict(values)
    out: list[str] = []
    for line in lines:
        name = line.split("=", 1)[0].strip()
        if name in left:
            out.append(f"{name}={left.pop(name)}")
        else:
            out.append(line)
    out.extend(f"{name}={value}" for name, value in left.items())
    temp = path.with_name(path.name + ".tmp")
    # only this user can read it, where the system supports that
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as file:
        file.write("\n".join(out) + "\n")
    os.replace(temp, path)
