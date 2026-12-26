#!/usr/bin/env python3
"""
Enrich Vyutpatti's Tangut Buddhist Lexicon (`tangut_buddhist_lexicon.json`) and
Tangut Verbinator (`tangut_verb_dictionary.json`) using the consolidated
four-cluster extraction bundle (`scripts/data/full_library_monographs_enrichment.json`)
spanning 24 Tangut philological monographs, dissertations, and reference grammars.

- Preserves 100% of existing curated entries and Verbinator `v3-14slot` fields
  (`dirFlex`, `dirNote`, `tplSlot`, `withDirFlex`, `dirFlexCounts`, `tplSlotCounts`).
- Applies verified Stem B and gloss bug fixes (`𗥯`, `𘊴`, `𗄶`, `𗒯`, `𗄾`, `𘊰`, `𗏴`).
- Idempotent: safe to re-run without duplicating entries, sources, or notes.
"""

from __future__ import annotations

import collections
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
BUNDLE_PATH = REPO_ROOT / "scripts" / "full_library_monographs_enrichment.json"

VALID_BUDDHIST_CATS = {
    "tantra", "madhyamaka", "pramana", "yogacara",
    "vinaya", "meditation", "terms", "texts", "common",
}
VALID_BUDDHIST_STYLES = {"bilingual-pair", "tibetan-calque", "sinitic-loan", "general"}

# Existing verbs whose legacy auto-mined zh/en/b glosses had verified OCR/dictionary errors
VERB_BUGFIX_REPLACE_ZH = {"𘊴", "𗄶", "𗒯", "𗄾", "𘊰", "𗏴"}
VERB_BUGFIX_REPLACE_B = {"𗥯"}


def load_char_table() -> dict[str, tuple[str, str, str]]:
    path = REPO_ROOT / "docs" / "webdata" / "tangut_chars.json"
    rows = json.loads(path.read_text(encoding="utf-8"))
    out: dict[str, tuple[str, str, str]] = {}
    for row in rows:
        if isinstance(row, list) and len(row) >= 6:
            out[row[0]] = (row[3] or "", row[4] or "", row[5] or "")
    return out


def compute_readings(word: str, cmap: dict[str, tuple[str, str, str]]) -> tuple[str, str]:
    gx_parts, ghc_parts = [], []
    for ch in word:
        gx, ghc, _ = cmap.get(ch, ("", "", ""))
        if gx:
            gx_parts.append(gx)
        if ghc:
            ghc_parts.append(ghc)
    return " ".join(gx_parts), " ".join(ghc_parts)


def quadrant_of(vol: str, tr: str) -> str:
    if tr == "aux":
        return "aux"
    is_tr = tr in ("vt", "vdt", "vi/vt")
    if is_tr and vol == "autonomous":
        return "tr_auto"
    if is_tr and vol == "heteronomous":
        return "tr_het"
    if is_tr:
        return "tr_both"
    if vol == "autonomous":
        return "intr_auto"
    if vol == "heteronomous":
        return "intr_het"
    return "intr_both"


def enrich_buddhist_lexicon(
    terms: list[dict[str, Any]],
    cmap: dict[str, tuple[str, str, str]],
) -> dict[str, Any]:
    path = REPO_ROOT / "docs" / "webdata" / "tangut_buddhist_lexicon.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = data["entries"]
    by_t = {e["t"]: e for e in entries}

    added = 0
    enriched = 0
    for item in terms:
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
                "freq": 5,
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

    data["version"] = "2.2.0"
    data["totalEntries"] = len(entries)
    data["withTibetan"] = sum(1 for e in entries if e.get("tib"))
    data["withSanskrit"] = sum(1 for e in entries if e.get("skt"))
    data["categories"] = dict(collections.Counter(e["cat"] for e in entries))
    data["styles"] = dict(collections.Counter(e["st"] for e in entries))
    data["entries"] = entries

    for out_p in (
        REPO_ROOT / "docs" / "webdata" / "tangut_buddhist_lexicon.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_buddhist_lexicon.json",
    ):
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    return {
        "added": added,
        "enriched": enriched,
        "total": data["totalEntries"],
        "withTibetan": data["withTibetan"],
        "withSanskrit": data["withSanskrit"],
    }


def enrich_verb_dictionary(
    verbs: list[dict[str, Any]],
    cmap: dict[str, tuple[str, str, str]],
) -> dict[str, Any]:
    path = REPO_ROOT / "docs" / "webdata" / "tangut_verb_dictionary.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = data["entries"]
    by_a = {e["a"]: e for e in entries}
    by_b = {e["b"]: e for e in entries if e.get("b")}

    added = 0
    enriched = 0
    fixed = 0
    for item in verbs:
        a = item["a"].strip()
        if len(a) != 1:
            continue
        target = by_a.get(a) or by_b.get(a)
        if target is not None:
            changed = False
            # Apply verified gloss bug fixes
            if a in VERB_BUGFIX_REPLACE_ZH and target.get("zh") != item.get("zh"):
                target["zh"] = item["zh"]
                if item.get("en"):
                    target["en"] = item["en"]
                if item.get("frameDetail"):
                    target["frameDetail"] = item["frameDetail"]
                target["curated"] = True
                changed = True
                fixed += 1
            # Apply verified Stem B bug fix (e.g., 𗥯: wrong 𗃯 -> verified 𘃯)
            if a in VERB_BUGFIX_REPLACE_B and item.get("b") and target.get("b") != item["b"]:
                b_ch = item["b"]
                gx_b, ghc_b, rh_b = cmap.get(b_ch, (item.get("gxB", ""), item.get("ghcB", ""), item.get("rhymeB", "")))
                target["b"] = b_ch
                target["gxB"] = gx_b or item.get("gxB", "")
                target["ghcB"] = ghc_b or item.get("ghcB", "")
                target["rhymeB"] = rh_b or item.get("rhymeB", "")
                if item.get("trigger"):
                    target["trigger"] = item["trigger"]
                changed = True
                fixed += 1
            if item.get("tib") and not target.get("tib"):
                target["tib"] = item["tib"]
                changed = True
            dirs_to_add = list(item.get("dirs_add") or []) + list(item.get("dirs") or [])
            if dirs_to_add:
                dirs = target.setdefault("dirs", [])
                for d in dirs_to_add:
                    if d and d not in dirs:
                        dirs.append(d)
                        changed = True
            note_chunk = (item.get("note_append") or item.get("note") or "").strip()
            if note_chunk:
                cur_note = target.get("note", "")
                # Deduplicate using first 18 chars signature
                sig = note_chunk[:18]
                if sig and sig not in cur_note:
                    target["note"] = (cur_note + " " + note_chunk).strip()
                    changed = True
            if item.get("ex") and not target.get("ex"):
                target["ex"] = item["ex"]
                changed = True
            if changed:
                enriched += 1
        else:
            gx_a, ghc_a, rh_a = cmap.get(a, (item.get("gxA", ""), item.get("ghcA", ""), item.get("rhymeA", "")))
            vol = item.get("vol", "both")
            tr = item.get("tr", "vt")
            new_v: dict[str, Any] = {
                "a": a,
                "gxA": gx_a or item.get("gxA", ""),
                "ghcA": ghc_a or item.get("ghcA", ""),
                "rhymeA": rh_a or item.get("rhymeA", ""),
                "zh": item["zh"],
                "en": item.get("en", ""),
                "vol": vol,
                "tr": tr,
                "quad": quadrant_of(vol, tr),
                "cls": item.get("cls", "invariant"),
                "frame": item.get("frame", "ERG-ABS/AntiERG"),
                "frameDetail": item.get("frameDetail", ""),
                "curated": True,
                "freq": 5,
            }
            if item.get("b"):
                b_ch = item["b"]
                gx_b, ghc_b, rh_b = cmap.get(b_ch, (item.get("gxB", ""), item.get("ghcB", ""), item.get("rhymeB", "")))
                new_v["b"] = b_ch
                new_v["gxB"] = gx_b or item.get("gxB", "")
                new_v["ghcB"] = ghc_b or item.get("ghcB", "")
                new_v["rhymeB"] = rh_b or item.get("rhymeB", "")
                if item.get("trigger"):
                    new_v["trigger"] = item["trigger"]
            for opt in ("tib", "note", "ex", "dirs", "negs", "agrAtt"):
                if item.get(opt):
                    new_v[opt] = item[opt]
            if item.get("dirs_add"):
                new_v["dirs"] = list(dict.fromkeys(list(new_v.get("dirs", [])) + list(item["dirs_add"])))
            entries.append(new_v)
            by_a[a] = new_v
            if new_v.get("b"):
                by_b[new_v["b"]] = new_v
            added += 1

    data["version"] = "2026-12-26.v3.2-14slot-full-library"
    data["totalEntries"] = len(entries)
    data["curatedCount"] = sum(1 for e in entries if e.get("curated"))
    data["alternatingCount"] = sum(1 for e in entries if e.get("b"))
    data["withDirPrefix"] = sum(1 for e in entries if e.get("dirs"))
    data["withTibetan"] = sum(1 for e in entries if e.get("tib"))
    data["volitionality"] = dict(collections.Counter(e["vol"] for e in entries))
    data["transitivity"] = dict(collections.Counter(e["tr"] for e in entries))
    data["quadrants"] = dict(collections.Counter(e["quad"] for e in entries))
    data["classes"] = dict(collections.Counter(e["cls"] for e in entries))
    data["frames"] = dict(collections.Counter(e["frame"] for e in entries))
    data["withDirFlex"] = sum(1 for e in entries if e.get("dirFlex"))
    data["dirFlexCounts"] = dict(collections.Counter(e["dirFlex"] for e in entries if e.get("dirFlex")))
    data["tplSlotCounts"] = dict(collections.Counter(e["tplSlot"] for e in entries if e.get("tplSlot")))
    data["entries"] = entries

    for out_p in (
        REPO_ROOT / "docs" / "webdata" / "tangut_verb_dictionary.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_verb_dictionary.json",
    ):
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    return {
        "added": added,
        "enriched": enriched,
        "fixed": fixed,
        "total": data["totalEntries"],
        "curatedCount": data["curatedCount"],
        "alternatingCount": data["alternatingCount"],
        "withTibetan": data["withTibetan"],
        "withDirFlex": data["withDirFlex"],
    }


def main() -> None:
    bundle = json.loads(BUNDLE_PATH.read_text(encoding="utf-8"))
    cmap = load_char_table()
    b_stats = enrich_buddhist_lexicon(bundle["buddhist_terms"], cmap)
    v_stats = enrich_verb_dictionary(bundle["verbs"], cmap)
    print("Buddhist Lexicon:", json.dumps(b_stats, ensure_ascii=False))
    print("Verb Dictionary :", json.dumps(v_stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
