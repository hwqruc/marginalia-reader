"""Credential storage through the signed macOS desktop executable."""

import hashlib
import os
import subprocess

from .store import DATA


def available():
    return bool(os.environ.get("MARGINALIA_KEYCHAIN_HELPER"))


def _run(action, base, value=""):
    helper = os.environ.get("MARGINALIA_KEYCHAIN_HELPER")
    if not helper:
        return None
    profile = hashlib.sha256(f"{DATA.resolve()}\0{base}".encode()).hexdigest()
    try:
        return subprocess.run([helper, "--keychain", action, profile], input=value, text=True,
                              capture_output=True, timeout=60, check=False)
    except (OSError, subprocess.TimeoutExpired) as error:
        raise RuntimeError("Keychain unavailable") from error


def read(base):
    try:
        result = _run("read", base)
        return result.stdout if result and result.returncode == 0 else ""
    except RuntimeError:
        return ""


def write(base, value):
    result = _run("write" if value else "remove", base, value)
    if (value and result is None) or (result is not None and result.returncode != 0):
        raise RuntimeError("Keychain unavailable")
