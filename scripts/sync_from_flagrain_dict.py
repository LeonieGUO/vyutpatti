#!/usr/bin/env python3
"""
Back-sync cleaned Chinese and English glosses from `FlagRain/Tangut-dictionary`
(`characters.json` and `words.json`) into Vyutpatti's static webdata files
(`docs/webdata/tangut_chars.json`, `client/public/webdata/tangut_chars.json`,
and `docs/webdata/tangut_words.json`).

- Preserves 100% of Vyutpatti's existing rows and metadata columns:
  - `tangut_chars.json`: keeps [0..6] (char, li_no, four_corner, gx, ghc, rhyme, strokes)
    untouched; updates [7] (english) and [8] (chinese).
  - `tangut_words.json`: keeps [0..2] (word, gx, ghc) untouched; updates [3] (english)
    and [4] (chinese).
- Idempotent: safe to re-run whenever `FlagRain/Tangut-dictionary` updates.

Usage:
  python3 scripts/sync_from_flagrain_dict.py --source-dir ../Tangut-dictionary
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def resolve_source_dir(cli_dir: str | None) -> Path:
    candidates = [
        cli_dir,
        os.environ.get("FLAGRAIN_TANGUT_DICT_DIR"),
        str(REPO_ROOT.parent / "Tangut-dictionary"),
    ]
    for c in candidates:
        if c:
            p = Path(c).expanduser().resolve()
            if (p / "characters.json").is_file() and (p / "words.json").is_file():
                return p
    raise FileNotFoundError(
        "Could not locate FlagRain/Tangut-dictionary (characters.json + words.json). "
        "Pass --source-dir /path/to/Tangut-dictionary or set FLAGRAIN_TANGUT_DICT_DIR."
    )


def sync_chars(src_dir: Path) -> dict[str, int]:
    fr_chars = {
        x["tangut"]: x
        for x in json.loads((src_dir / "characters.json").read_text(encoding="utf-8"))
    }
    docs_path = REPO_ROOT / "docs" / "webdata" / "tangut_chars.json"
    rows = json.loads(docs_path.read_text(encoding="utf-8"))

    zh_updated = 0
    en_updated = 0
    filled_empty = 0

    for row in rows:
        if not isinstance(row, list) or len(row) < 9:
            continue
        ch = row[0]
        fr = fr_chars.get(ch)
        if not fr:
            continue
        fr_en = (fr.get("english") or "").strip()
        fr_zh = (fr.get("chinese") or "").strip()
        was_empty = (not (row[7] or "").strip()) or (not (row[8] or "").strip())
        if fr_en and row[7] != fr_en:
            row[7] = fr_en
            en_updated += 1
        if fr_zh and row[8] != fr_zh:
            row[8] = fr_zh
            zh_updated += 1
        if was_empty and (row[7] or row[8]):
            filled_empty += 1

    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    for out_p in (
        REPO_ROOT / "docs" / "webdata" / "tangut_chars.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_chars.json",
    ):
        if out_p.parent.exists():
            out_p.write_text(payload, encoding="utf-8")

    return {
        "total": len(rows),
        "zh_updated": zh_updated,
        "en_updated": en_updated,
        "filled_empty": filled_empty,
    }


def sync_words(src_dir: Path) -> dict[str, int]:
    fr_words = {
        x["tangut"]: x
        for x in json.loads((src_dir / "words.json").read_text(encoding="utf-8"))
    }
    chars_rows = json.loads((REPO_ROOT / "docs" / "webdata" / "tangut_chars.json").read_text(encoding="utf-8"))
    char_readings = {
        r[0]: (r[3] or "", r[4] or "")
        for r in chars_rows
        if isinstance(r, list) and len(r) >= 5
    }
    docs_path = REPO_ROOT / "docs" / "webdata" / "tangut_words.json"
    rows = json.loads(docs_path.read_text(encoding="utf-8"))
    existing = set()

    zh_updated = 0
    en_updated = 0
    added = 0

    for row in rows:
        if not isinstance(row, list) or len(row) < 5:
            continue
        w = row[0]
        existing.add(w)
        fr = fr_words.get(w)
        if not fr:
            continue
        fr_en = (fr.get("english") or "").strip()
        fr_zh = (fr.get("chinese") or "").strip()
        if fr_en and row[3] != fr_en:
            row[3] = fr_en
            en_updated += 1
        if fr_zh and row[4] != fr_zh:
            row[4] = fr_zh
            zh_updated += 1

    for w in sorted(fr_words.keys()):
        if w in existing:
            continue
        fr = fr_words[w]
        gx = ".".join(char_readings.get(ch, ("", ""))[0] for ch in w if char_readings.get(ch, ("", ""))[0])
        ghc = ".".join(char_readings.get(ch, ("", ""))[1] for ch in w if char_readings.get(ch, ("", ""))[1])
        rows.append([w, gx, ghc, (fr.get("english") or "").strip(), (fr.get("chinese") or "").strip()])
        added += 1

    if added:
        rows.sort(key=lambda r: r[0])

    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    docs_path.write_text(payload, encoding="utf-8")

    return {
        "total": len(rows),
        "zh_updated": zh_updated,
        "en_updated": en_updated,
        "added": added,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source-dir", default=None, help="Path to local FlagRain/Tangut-dictionary repo")
    args = ap.parse_args()
    src_dir = resolve_source_dir(args.source_dir)
    c_stats = sync_chars(src_dir)
    w_stats = sync_words(src_dir)
    print("tangut_chars.json:", json.dumps(c_stats, ensure_ascii=False))
    print("tangut_words.json:", json.dumps(w_stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
