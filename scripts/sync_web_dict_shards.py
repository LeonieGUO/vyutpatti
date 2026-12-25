#!/usr/bin/env python3
"""
Standardized exporter for Vyutpatti's static GitHub Pages Tangut dictionary &
deduplicated Leipzig pre-gloss shards (`docs/webdata/`).

Privacy boundary:
  Only dictionary pre-gloss entries from Han Xiaomang & Li Fanwen sources are
  exported to `docs/webdata/pregloss_shards/`. Personal scholarly monographs
  and private corpus records in `gloss_cache.json` are strictly excluded.

Usage:
  # Full sync (dict_shards + han_index + pregloss_shards):
  python3 scripts/sync_web_dict_shards.py --library-dir /path/to/Vyutpatti-Library

  # Fast pre-gloss-only sync (after running new dictionary pre-gloss drafts):
  python3 scripts/sync_web_dict_shards.py --library-dir /path/to/Vyutpatti-Library --pregloss-only

  # Dry-run verification without writing files:
  python3 scripts/sync_web_dict_shards.py --library-dir /path/to/Vyutpatti-Library --dry-run
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import sqlite3
import sys
from collections import defaultdict
from typing import Any

# Strictly allowlisted dictionary pre-gloss sources (never export private monographs!)
ALLOWED_PREGLOSS_SOURCES = {
    "韓小忙《西夏文詞典》（AI 預標註）",
    "李範文《簡明夏漢字典》（FlagRain OCR 預標註草稿）",
}

DICT_SHARD_COUNT = 128
PREGLOSS_SHARD_COUNT = 256


def dict_shard_id(headword: str) -> str:
    if not headword:
        return "00"
    return f"{ord(headword[0]) % DICT_SHARD_COUNT:02x}"


def pregloss_shard_id(sentence: str) -> str:
    """FNV-1a 32-bit over Unicode code points (matches docs/app.js bit-for-bit)."""
    h = 2166136261
    for ch in sentence:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return f"{h % PREGLOSS_SHARD_COUNT:02x}"


def parse_gloss_entry_to_pairs(entry: dict[str, Any]) -> list[tuple[str, list[Any]]]:
    """Convert a gloss_cache.json dictionary record into [(ex, [tokens, ft]), ...]."""
    src = str(entry.get("sourceDoc") or entry.get("source") or "").strip()
    if src not in ALLOWED_PREGLOSS_SOURCES:
        return []

    out: list[tuple[str, list[Any]]] = []
    sentences = entry.get("sentences")
    if isinstance(sentences, list) and sentences:
        for s in sentences:
            if not isinstance(s, dict):
                continue
            ex_text = str(s.get("ex") or entry.get("textSnippet") or "").strip()
            raw_toks = s.get("tokens") or []
            ft = str(s.get("ft") or "").strip()
            tokens: list[list[str]] = []
            for tk in raw_toks:
                if isinstance(tk, dict):
                    a = str(tk.get("gla") or "").strip()
                    b = str(tk.get("glb") or "").strip()
                    c = str(tk.get("glc") or "").strip()
                    if a:
                        tokens.append([a, b, c])
                elif isinstance(tk, list) and len(tk) >= 3 and tk[0]:
                    tokens.append([str(tk[0]), str(tk[1]), str(tk[2])])
            if ex_text and tokens:
                out.append((ex_text, [tokens, ft]))
        if out:
            return out

    # Fallback: parse markdown ```gloss block if sentences[] is absent
    raw_gloss = str(entry.get("markdown") or entry.get("gloss") or "")
    m_ex = re.search(r"^\\ex\s+(.+)$", raw_gloss, re.M)
    m_gla = re.search(r"^\\gla\s+(.+)$", raw_gloss, re.M)
    m_glb = re.search(r"^\\glb\s+(.+)$", raw_gloss, re.M)
    m_glc = re.search(r"^\\glc\s+(.+)$", raw_gloss, re.M)
    m_ft = re.search(r"^\\ft\s+(.+)$", raw_gloss, re.M)
    ex_text = (m_ex.group(1).strip() if m_ex else str(entry.get("textSnippet") or "").strip())
    if ex_text and m_gla and m_glb and m_glc:
        a_parts = m_gla.group(1).strip().split()
        b_parts = m_glb.group(1).strip().split()
        c_parts = m_glc.group(1).strip().split()
        if a_parts and len(a_parts) == len(b_parts) == len(c_parts):
            tokens = [[a, b, c] for a, b, c in zip(a_parts, b_parts, c_parts)]
            ft = m_ft.group(1).strip() if m_ft else ""
            out.append((ex_text, [tokens, ft]))
    return out


def load_dictionary_preglosses(gloss_cache_path: pathlib.Path) -> dict[str, list[Any]]:
    raw = json.loads(gloss_cache_path.read_text("utf-8"))
    entries = raw.values() if isinstance(raw, dict) else raw
    unique_g: dict[str, list[Any]] = {}
    for item in entries:
        if not isinstance(item, dict):
            continue
        pairs = parse_gloss_entry_to_pairs(item)
        for ex_text, compact in pairs:
            # Prefer verified/non-draft if duplicate sentence exists within allowlisted sources
            if ex_text not in unique_g or item.get("status") == "verified":
                unique_g[ex_text] = compact
    return unique_g


def _load_v4_normalizer():
    """Load V4 Rgyalrongic-adapted TagNormalizer from sibling tangut-glosser checkout when available."""
    cand_dirs = [
        os.environ.get("TANGUT_GLOSSER_SRC", "").strip(),
        str(pathlib.Path(__file__).resolve().parents[2] / "tangut-glosser" / "src"),
    ]
    for d in cand_dirs:
        if d and pathlib.Path(d).exists() and d not in sys.path:
            sys.path.insert(0, d)
    try:
        from tangut_glosser.tag_normalizer import TagNormalizer
        return TagNormalizer()
    except Exception:
        return None


def normalize_tokens_v4(tokens: list[list[str]], norm: Any) -> list[list[str]]:
    if not tokens or norm is None:
        return tokens
    gla = [str(t[0]) for t in tokens]
    glb = [str(t[1]) for t in tokens]
    glc = [str(t[2]) for t in tokens]
    na, nb, nc = norm.compose_v4_tokens(gla, glb, glc)
    return [[a, b, c] for a, b, c in zip(na, nb, nc)]


def export_pregloss_shards(
    unique_g: dict[str, list[Any]],
    out_dir: pathlib.Path,
    dry_run: bool = False,
) -> tuple[int, int]:
    norm = _load_v4_normalizer()
    buckets: dict[str, dict[str, list[Any]]] = {
        f"{i:02x}": {} for i in range(PREGLOSS_SHARD_COUNT)
    }
    for sent, compact in unique_g.items():
        toks = normalize_tokens_v4(compact[0], norm) if compact and isinstance(compact[0], list) else compact[0]
        buckets[pregloss_shard_id(sent)][sent] = [toks, compact[1] if len(compact) > 1 else ""]

    total_bytes = 0
    if not dry_run:
        out_dir.mkdir(parents=True, exist_ok=True)
    for sid, bucket in buckets.items():
        serialized = json.dumps(bucket, ensure_ascii=False, separators=(",", ":"))
        total_bytes += len(serialized.encode("utf-8"))
        if not dry_run:
            (out_dir / f"{sid}.json").write_text(serialized, encoding="utf-8")
    return len(unique_g), total_bytes


def upgrade_existing_pregloss_shards(shards_dir: pathlib.Path, dry_run: bool = False) -> tuple[int, int, int]:
    """Deterministically normalize all existing pregloss_shards/*.json in place to V4 standard."""
    norm = _load_v4_normalizer()
    if norm is None:
        raise RuntimeError("Could not import tangut_glosser.tag_normalizer.TagNormalizer")
    total_entries = 0
    changed_entries = 0
    total_bytes = 0
    for p in sorted(shards_dir.glob("*.json")):
        data = json.loads(p.read_text("utf-8"))
        new_data: dict[str, list[Any]] = {}
        for sent, compact in data.items():
            total_entries += 1
            if isinstance(compact, list) and len(compact) >= 1 and isinstance(compact[0], list):
                new_toks = normalize_tokens_v4(compact[0], norm)
                if new_toks != compact[0]:
                    changed_entries += 1
                new_data[sent] = [new_toks, compact[1] if len(compact) > 1 else ""]
            else:
                new_data[sent] = compact
        serialized = json.dumps(new_data, ensure_ascii=False, separators=(",", ":"))
        total_bytes += len(serialized.encode("utf-8"))
        if not dry_run:
            p.write_text(serialized, encoding="utf-8")
    return total_entries, changed_entries, total_bytes


def export_dict_shards_and_index(
    dict_db_path: pathlib.Path,
    webdata_dir: pathlib.Path,
    dry_run: bool = False,
) -> tuple[int, int, int]:
    con = sqlite3.connect(str(dict_db_path))
    con.row_factory = sqlite3.Row

    # Preload scan page lookups
    han_scans: dict[str, list[list[str]]] = defaultdict(list)
    for r in con.execute(
        "SELECT lookup_key, vol_label, page_id FROM han_scan_index "
        "WHERE key_type='tangut' ORDER BY page_order ASC"
    ):
        han_scans[r["lookup_key"]].append([r["vol_label"], r["page_id"]])

    li_scans_by_fc: dict[str, str] = {}
    li_scans_by_lfw: dict[str, str] = {}
    for r in con.execute("SELECT lookup_key, key_type, page_id FROM li_index"):
        if r["key_type"] == "four_corner" and r["lookup_key"] not in li_scans_by_fc:
            li_scans_by_fc[r["lookup_key"]] = r["page_id"]
        elif r["key_type"] in ("li_number", "lfw") and r["lookup_key"] not in li_scans_by_lfw:
            li_scans_by_lfw[r["lookup_key"]] = r["page_id"]

    shards: dict[str, dict[str, dict[str, list[Any]]]] = {
        f"{i:02x}": {"h": defaultdict(list), "l": defaultdict(list)}
        for i in range(DICT_SHARD_COUNT)
    }
    han_index: list[list[Any]] = []
    han_count = 0

    for r in con.execute(
        "SELECT headword, entry_type, reading, gong_reading, rhyme, kls_code, "
        "four_corner, strokes, chinese_trans, gloss_summary, shape_note, phon_note, "
        "source_page, rich_detail_json FROM han_entries ORDER BY id ASC"
    ):
        hw = (r["headword"] or "").strip()
        if not hw:
            continue
        sid = dict_shard_id(hw)
        rd_raw = json.loads(r["rich_detail_json"]) if r["rich_detail_json"] else {}
        compact_d = {
            "vb": rd_raw.get("verifyBadges") or [],
            "ic": rd_raw.get("initialClass") or "",
            "rad": rd_raw.get("radical") or "",
            "sn": rd_raw.get("senses") or [],
            "cp": rd_raw.get("compounds") or [],
            "en": rd_raw.get("editorialNotes") or [],
            "cn": rd_raw.get("crossNotes") or [],
            "sf": rd_raw.get("sourceFooters") or [],
        }

        fc = r["four_corner"] or ""
        kls = r["kls_code"] or ""
        fc_clean = fc.replace("/", "")
        lfw_num = (kls.split("/")[1].strip() if "/" in kls else "")
        li_pg = li_scans_by_fc.get(fc_clean) or li_scans_by_lfw.get(lfw_num) or ""

        rec = {
            "t": r["entry_type"] or "head",
            "rd": r["reading"] or "",
            "gx": r["gong_reading"] or "",
            "rh": r["rhyme"] or "",
            "kls": kls,
            "fc": fc,
            "st": r["strokes"] or "",
            "ct": r["chinese_trans"] or "",
            "gs": r["gloss_summary"] or "",
            "sh": r["shape_note"] or "",
            "ph": r["phon_note"] or "",
            "sp": r["source_page"] or "",
            "hs": han_scans.get(hw, []),
            "ls": li_pg,
            "d": compact_d,
        }
        shards[sid]["h"][hw].append(rec)
        han_index.append(
            [
                hw,
                0 if rec["t"] == "head" else 1,
                rec["rd"],
                rec["gx"],
                rec["kls"],
                rec["fc"],
                rec["st"],
                rec["ct"],
                rec["gs"],
                compact_d["rad"],
                sid,
            ]
        )
        han_count += 1

    li_count = 0
    for r in con.execute(
        "SELECT headword, li_number, four_corner, page_id, phon_line, "
        "english_gloss, chinese_gloss, examples_json FROM li_entries ORDER BY id ASC"
    ):
        hw = (r["headword"] or "").strip()
        if not hw:
            continue
        sid = dict_shard_id(hw)
        exs = json.loads(r["examples_json"]) if r["examples_json"] else []
        shards[sid]["l"][hw].append(
            {
                "ln": r["li_number"] or "",
                "fc": r["four_corner"] or "",
                "pg": r["page_id"] or "",
                "ph": r["phon_line"] or "",
                "en": r["english_gloss"] or "",
                "cn": r["chinese_gloss"] or "",
                "ex": exs,
            }
        )
        li_count += 1

    con.close()

    dict_dir = webdata_dir / "dict_shards"
    total_bytes = 0
    if not dry_run:
        dict_dir.mkdir(parents=True, exist_ok=True)
        (webdata_dir / "han_index.json").write_text(
            json.dumps(han_index, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
    for sid, payload in shards.items():
        clean_payload = {"h": dict(payload["h"]), "l": dict(payload["l"])}
        serialized = json.dumps(clean_payload, ensure_ascii=False, separators=(",", ":"))
        total_bytes += len(serialized.encode("utf-8"))
        if not dry_run:
            (dict_dir / f"{sid}.json").write_text(serialized, encoding="utf-8")

    return han_count, li_count, total_bytes


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Sync Tangut dictionary & deduplicated pre-gloss shards for GitHub Pages."
    )
    parser.add_argument(
        "--library-dir",
        default=os.environ.get("VYUTPATTI_LIBRARY", ""),
        help="Path to Vyutpatti-Library (or set VYUTPATTI_LIBRARY env var).",
    )
    parser.add_argument("--dict-db", default="", help="Optional override path to tangut_dict_text.sqlite")
    parser.add_argument("--gloss-cache", default="", help="Optional override path to gloss_cache.json")
    parser.add_argument(
        "--docs-dir",
        default=str(pathlib.Path(__file__).resolve().parent.parent / "docs"),
        help="Target docs/ directory (defaults to repo docs/).",
    )
    parser.add_argument("--pregloss-only", action="store_true", help="Only refresh pregloss_shards/.")
    parser.add_argument(
        "--upgrade-existing-pregloss",
        action="store_true",
        help="Upgrade existing docs/webdata/pregloss_shards/*.json in place to V4 standard.",
    )
    parser.add_argument("--dry-run", action="store_true", help="Compute counts & sizes without writing files.")
    args = parser.parse_args()

    lib_dir = pathlib.Path(args.library_dir) if args.library_dir else None
    dict_db = pathlib.Path(args.dict_db) if args.dict_db else (lib_dir / "tangut_dict_text.sqlite" if lib_dir else None)
    gloss_cache = pathlib.Path(args.gloss_cache) if args.gloss_cache else (lib_dir / "gloss_cache.json" if lib_dir else None)
    webdata_dir = pathlib.Path(args.docs_dir) / "webdata"

    if args.upgrade_existing_pregloss:
        tot, chg, sz = upgrade_existing_pregloss_shards(webdata_dir / "pregloss_shards", dry_run=args.dry_run)
        print(
            f"[pregloss_shards V4 upgrade] total={tot:,}, upgraded={chg:,}, "
            f"size={sz/1024/1024:.2f} MiB (dry_run={args.dry_run})"
        )
        return 0

    if not args.pregloss_only:
        if not dict_db or not dict_db.exists():
            print("ERROR: tangut_dict_text.sqlite not found. Pass --library-dir or --dict-db.", file=sys.stderr)
            return 1
        h_cnt, l_cnt, d_bytes = export_dict_shards_and_index(dict_db, webdata_dir, dry_run=args.dry_run)
        print(f"[dict_shards] Han={h_cnt:,}, Li={l_cnt:,}, size={d_bytes/1024/1024:.2f} MiB (dry_run={args.dry_run})")

    if not gloss_cache or not gloss_cache.exists():
        print("ERROR: gloss_cache.json not found. Pass --library-dir or --gloss-cache.", file=sys.stderr)
        return 1

    unique_g = load_dictionary_preglosses(gloss_cache)
    g_cnt, g_bytes = export_pregloss_shards(unique_g, webdata_dir / "pregloss_shards", dry_run=args.dry_run)
    print(f"[pregloss_shards] Unique dict pre-glosses={g_cnt:,}, size={g_bytes/1024/1024:.2f} MiB (dry_run={args.dry_run})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
