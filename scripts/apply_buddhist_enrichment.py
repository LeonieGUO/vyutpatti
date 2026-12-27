#!/usr/bin/env python3
"""
Apply a curated Buddhist lexicon enrichment JSON bundle to Vyutpatti's
`docs/webdata/tangut_buddhist_lexicon.json` and
`client/public/webdata/tangut_buddhist_lexicon.json`.

Idempotent: safe to re-run without duplicating entries, sources, or notes.

Usage:
  python3 scripts/apply_buddhist_enrichment.py --bundle scripts/zunsheng_buddhist_enrichment.json
"""

from __future__ import annotations

import argparse
import collections
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
VALID_BUDDHIST_CATS = {
    "tantra", "madhyamaka", "pramana", "yogacara",
    "vinaya", "meditation", "terms", "texts", "common",
}
VALID_BUDDHIST_STYLES = {"bilingual-pair", "tibetan-calque", "sinitic-loan", "general"}


def load_char_table() -> dict[str, tuple[str, str]]:
    path = REPO_ROOT / "docs" / "webdata" / "tangut_chars.json"
    rows = json.loads(path.read_text(encoding="utf-8"))
    out: dict[str, tuple[str, str]] = {}
    for row in rows:
        if isinstance(row, list) and len(row) >= 5:
            out[row[0]] = (row[3] or "", row[4] or "")
    return out


def compute_readings(word: str, cmap: dict[str, tuple[str, str]]) -> tuple[str, str]:
    gx_parts, ghc_parts = [], []
    for ch in word:
        gx, ghc = cmap.get(ch, ("", ""))
        if gx:
            gx_parts.append(gx)
        if ghc:
            ghc_parts.append(ghc)
    return " ".join(gx_parts), " ".join(ghc_parts)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--bundle",
        default=str(REPO_ROOT / "scripts" / "zunsheng_buddhist_enrichment.json"),
        help="Path to curated Buddhist lexicon enrichment bundle JSON",
    )
    args = ap.parse_args()

    bundle_path = Path(args.bundle).resolve()
    bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
    cmap = load_char_table()

    lex_path = REPO_ROOT / "docs" / "webdata" / "tangut_buddhist_lexicon.json"
    data = json.loads(lex_path.read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = data["entries"]
    by_t = {e["t"]: e for e in entries}

    # 1. Apply targeted typo fixes
    typo_fixed = 0
    for fix in bundle.get("typo_fixes", []):
        e = by_t.get(fix["t"])
        if e and e.get(fix["field"]) == fix["old"]:
            e[fix["field"]] = fix["new"]
            typo_fixed += 1

    # 2. Merge / enrich curated Buddhist terms
    added = 0
    enriched = 0
    for item in bundle.get("buddhist_terms", []):
        t = item["t"].strip()
        if len(t) < 2:
            continue
        item_srcs = item.get("src", [])
        if isinstance(item_srcs, str):
            item_srcs = [item_srcs]
        item_srcs = [s.strip() for s in item_srcs if s and s.strip()]

        if t in by_t:
            e = by_t[t]
            changed = False
            if item.get("replace_tib") and item.get("tib") and e.get("tib") != item["tib"]:
                e["tib"] = item["tib"]
                changed = True
            for fld in ("tib", "skt", "lit", "en", "ex", "note"):
                if item.get(fld) and not e.get(fld):
                    e[fld] = item[fld]
                    changed = True
            srcs = e.setdefault("src", [])
            for s in item_srcs:
                if s not in srcs:
                    srcs.append(s)
                    changed = True
            if changed:
                enriched += 1
        else:
            gx, ghc = compute_readings(t, cmap)
            cat = item.get("cat", "common")
            if cat not in VALID_BUDDHIST_CATS:
                cat = "common"
            st = item.get("st", "general")
            if st not in VALID_BUDDHIST_STYLES:
                st = "general"
            new_e: dict[str, Any] = {
                "t": t,
                "gx": gx,
                "ghc": ghc,
                "zh": item["zh"],
                "cat": cat,
                "st": st,
                "src": list(dict.fromkeys(item_srcs)) or ["西夏佛教文獻語料庫"],
                "freq": int(item.get("freq", 5)),
            }
            for fld in ("lit", "tib", "skt", "en", "pair", "note", "ex"):
                if item.get(fld):
                    new_e[fld] = item[fld]
            entries.append(new_e)
            by_t[t] = new_e
            added += 1

    entries.sort(
        key=lambda e: (
            0 if e["st"] == "bilingual-pair" else (1 if e.get("freq", 0) >= 10 else 2),
            -e.get("freq", 0),
            len(e["t"]),
            e["t"],
        )
    )

    if bundle.get("version"):
        data["version"] = bundle["version"]
    data["totalEntries"] = len(entries)
    data["withTibetan"] = sum(1 for e in entries if e.get("tib"))
    data["withSanskrit"] = sum(1 for e in entries if e.get("skt"))
    data["categories"] = dict(collections.Counter(e["cat"] for e in entries))
    data["styles"] = dict(collections.Counter(e["st"] for e in entries))
    data["entries"] = entries

    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    for out_p in (
        REPO_ROOT / "docs" / "webdata" / "tangut_buddhist_lexicon.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_buddhist_lexicon.json",
    ):
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(payload, encoding="utf-8")

    print(
        json.dumps(
            {
                "version": data["version"],
                "added": added,
                "enriched": enriched,
                "typo_fixed": typo_fixed,
                "totalEntries": data["totalEntries"],
                "withTibetan": data["withTibetan"],
                "withSanskrit": data["withSanskrit"],
                "categories": data["categories"],
                "styles": data["styles"],
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
