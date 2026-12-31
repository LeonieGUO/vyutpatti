#!/usr/bin/env python3
"""
Shared Tangut philology & safe JSON-IO core for Vyutpatti Python pipeline scripts.

Single source of truth for:
  - Tangut Unicode character detection & extraction (BMP/SIP ideographs, components, supplement, repeat mark)
  - Bit-exact FNV-1a shard IDs matching `shared/preglossHash.ts`
  - Crash-safe atomic JSON writes & timestamped library backups
"""

from __future__ import annotations

import datetime as _dt
import json
import os
import pathlib
import shutil
import tempfile
from typing import Any

DICT_SHARD_COUNT = 128
PREGLOSS_SHARD_COUNT = 256


def is_tangut_char(ch: str) -> bool:
    """Return True if `ch` is a Tangut ideograph, component, supplement, or iteration mark."""
    if not ch or len(ch) != 1:
        return False
    cp = ord(ch)
    return (
        0x17000 <= cp <= 0x18AFF
        or 0x18D00 <= cp <= 0x18D7F
        or cp == 0x16FE0
    )


def extract_tangut_only(text: str) -> str:
    """Return only Tangut characters from `text` in original order."""
    return "".join(ch for ch in (text or "") if is_tangut_char(ch))


def count_tangut_chars(text: str) -> int:
    """Count Tangut characters in `text`."""
    return sum(1 for ch in (text or "") if is_tangut_char(ch))


def dict_shard_id(headword: str) -> str:
    """Return 2-char hex shard ID for `docs/webdata/dict_shards/<sid>.json`."""
    if not headword:
        return "00"
    return f"{ord(headword[0]) % DICT_SHARD_COUNT:02x}"


def pregloss_shard_id(sentence: str) -> str:
    """FNV-1a 32-bit over Unicode code points (matches `shared/preglossHash.ts` bit-for-bit)."""
    h = 2166136261
    for ch in sentence or "":
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return f"{h % PREGLOSS_SHARD_COUNT:02x}"


def write_json_atomic(
    target: pathlib.Path | str,
    payload: Any,
    *,
    indent: int | None = 2,
    sort_keys: bool = False,
) -> None:
    """Write UTF-8 JSON atomically via same-directory temp file + `os.replace`."""
    dest = pathlib.Path(target)
    dest.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(
        prefix=f".{dest.name}.",
        suffix=".tmp",
        dir=str(dest.parent),
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, indent=indent, sort_keys=sort_keys)
            fh.write("\n")
        os.replace(tmp_name, dest)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def backup_before_write(
    target: pathlib.Path | str,
    backup_dir: pathlib.Path | str | None = None,
) -> pathlib.Path | None:
    """Create a timestamped backup copy of `target` if it exists."""
    src = pathlib.Path(target)
    if not src.exists():
        return None
    bdir = pathlib.Path(backup_dir) if backup_dir else (src.parent / "_backups")
    bdir.mkdir(parents=True, exist_ok=True)
    stamp = _dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    dst = bdir / f"{src.stem}.{stamp}{src.suffix}"
    shutil.copy2(src, dst)
    return dst
