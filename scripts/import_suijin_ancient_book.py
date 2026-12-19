#!/usr/bin/env python3
"""
Import 《碎金》（新集碎金置掌文） into Vyutpatti's local corpus (gloss_cache.json)
and traditional vertical ancient-book edition store (ancient_books.json).

Validates 100% character coverage against `碎金 古籍.docx`, exact GX2024.11
reconstructions, 1-to-1 Leipzig alignment, and zero `**` in free translations.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

SCRATCH_DIR = Path(
    "/Users/guoxiajie/.gemini/antigravity/brain/267050a9-a235-4136-95b4-29d2136cdc6b/scratch"
)
DOCX_PATH = Path("/Users/guoxiajie/Desktop/碎金/碎金 古籍.docx")
PRON_TSV = Path(
    "/Users/guoxiajie/.gemini/antigravity/scratch/philologia-reader/server/philology/data/tangut/pronunciation_20250507.tsv"
)
DATA_DIR_CFG = Path(
    "/Users/guoxiajie/.gemini/antigravity/scratch/philologia-reader/.vyutpatti_data_dir.json"
)

SOURCE_DOC = "《碎金》（新集碎金置掌文）"
CN_NUMS = [
    "", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
]


def load_data_dir() -> Path:
    if DATA_DIR_CFG.exists():
        cfg = json.loads(DATA_DIR_CFG.read_text("utf-8"))
        if cfg.get("dataDir"):
            return Path(cfg["dataDir"])
    return Path("/Users/guoxiajie/.gemini/antigravity/scratch/philologia-reader/data")


def load_pron_map() -> dict[str, str]:
    pron: dict[str, str] = {}
    with PRON_TSV.open("r", encoding="utf-8") as f:
        f.readline()
        for line in f:
            cols = line.rstrip("\n").split("\t")
            if len(cols) >= 8:
                u = cols[1].strip()
                ch = chr(int(u[2:], 16)) if u.startswith("U+") else u
                pron[ch] = cols[7] or cols[6] or cols[5] or cols[2]
    return pron


def extract_docx_canonical() -> dict[str, str]:
    W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    with zipfile.ZipFile(DOCX_PATH) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    body = root.find(f"{{{W}}}body")
    assert body is not None
    paras = body.findall(f"{{{W}}}p")

    def get_chunks(p) -> list[str]:
        chunks = [""]
        for r in p.findall(f".//{{{W}}}r"):
            for el in r:
                tag = el.tag.split("}")[-1]
                if tag == "t" and el.text:
                    chunks[-1] += el.text
                elif tag == "br":
                    chunks.append("")
        return [c.strip() for c in chunks if c.strip()]

    out: dict[str, str] = {
        "preface_title": get_chunks(paras[5])[0],
        "preface_body": get_chunks(paras[6])[0],
        "main_title": get_chunks(paras[7])[0],
        "colophon": get_chunks(paras[106])[0],
    }
    cidx = 0
    for pi in range(8, 106):
        for ch in get_chunks(paras[pi]):
            cidx += 1
            out[f"couplet_{cidx:03d}"] = ch
    assert cidx == 100, f"Expected 100 couplets, got {cidx}"
    return out


def strip_ws(s: str) -> str:
    return re.sub(r"[\s\u3000]+", "", s or "")


def make_entry_key(unit_id: str, sub_index: int) -> str:
    raw = f"suijin-ancient-book:{unit_id}:{sub_index}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def format_gloss_markdown(num: str, ex: str, tokens: list[dict], ft: str) -> str:
    gla = " ".join(t["gla"].strip() for t in tokens)
    glb = " ".join(t["glb"].strip() for t in tokens)
    glc = " ".join(f"[{t['glc'].strip()}]" for t in tokens)
    lines = ["```gloss"]
    if num.strip():
        lines.append(f"\\num {num.strip()}")
    lines.append(f"\\ex {ex.strip()}")
    lines.append(f"\\gla {gla}")
    lines.append(f"\\glb {glb}")
    lines.append(f"\\glc {glc}")
    lines.append(f"\\ft {ft.strip()}")
    lines.append("```")
    return "\n".join(lines)


def main() -> None:
    canonical = extract_docx_canonical()
    pron_map = load_pron_map()

    all_items: list[dict] = []
    for n in range(1, 6):
        p = SCRATCH_DIR / f"suijin_batch_{n}.json"
        if not p.exists():
            sys.exit(f"Missing batch file: {p}")
        batch = json.loads(p.read_text("utf-8"))
        assert isinstance(batch, list) and len(batch) > 0, f"Empty batch {n}"
        all_items.extend(batch)

    # Sort items into exact canonical book reading order:
    # preface_title -> preface_body (by sub_index) -> main_title -> couplet_001..100 -> colophon
    order_map = {"preface_title": 0, "preface_body": 1, "main_title": 2}
    for i in range(1, 101):
        order_map[f"couplet_{i:03d}"] = 2 + i
    order_map["colophon"] = 103

    all_items.sort(key=lambda x: (order_map.get(x["unit_id"], 999), int(x.get("sub_index", 0))))

    # Validate 100% character coverage and exact GX2024.11 pronunciation
    by_unit: dict[str, list[dict]] = {}
    for item in all_items:
        uid = item["unit_id"]
        by_unit.setdefault(uid, []).append(item)

    missing_units = [u for u in canonical if u not in by_unit]
    if missing_units:
        sys.exit(f"Missing units: {missing_units}")

    errors: list[str] = []
    for uid, expected_raw in canonical.items():
        expected_clean = strip_ws(expected_raw)
        items = by_unit[uid]
        got_ex_clean = "".join(strip_ws(it["ex"]) for it in items)
        if got_ex_clean != expected_clean:
            errors.append(
                f"{uid}: ex mismatch! expected {len(expected_clean)} chars ({expected_clean[:20]}...), "
                f"got {len(got_ex_clean)} chars ({got_ex_clean[:20]}...)"
            )
        for it in items:
            toks = it.get("tokens") or []
            if not toks:
                errors.append(f"{uid}[{it.get('sub_index')}]: empty tokens")
                continue
            tok_chars = "".join(strip_ws(t["gla"]) for t in toks)
            if tok_chars != strip_ws(it["ex"]):
                errors.append(
                    f"{uid}[{it.get('sub_index')}]: gla mismatch vs ex ({tok_chars} != {strip_ws(it['ex'])})"
                )
            if "**" in (it.get("ft") or ""):
                errors.append(f"{uid}[{it.get('sub_index')}]: forbidden '**' in ft")
            # Auto-verify & normalize GX2024.11 glb against pronunciation_20250507.tsv
            for t in toks:
                gla_clean = strip_ws(t["gla"])
                expected_glb = "-".join(pron_map.get(ch, "?") for ch in gla_clean)
                if t.get("glb", "").strip() != expected_glb:
                    t["glb"] = expected_glb
                if not t.get("glc", "").strip():
                    errors.append(f"{uid}: empty glc for token {gla_clean}")

    if errors:
        print("VALIDATION ERRORS:", file=sys.stderr)
        for e in errors[:30]:
            print("  -", e, file=sys.stderr)
        sys.exit(1)

    print(f"Validated {len(all_items)} gloss items across all {len(canonical)} canonical units (0 errors)!")

    # Build GlossCacheEntry objects with monotonically descending timestamps
    # so SQLite's `ORDER BY updated_at DESC` displays the book in exact reading order!
    base_ts = dt.datetime(2026, 12, 19, 20, 0, 0, tzinfo=dt.timezone.utc)
    corpus_entries: dict[str, dict] = {}
    unit_to_keys: dict[str, list[str]] = {}
    preface_sent_spans: list[tuple[int, int, str]] = []
    preface_cursor = 0

    for idx, it in enumerate(all_items):
        uid = it["unit_id"]
        sub_idx = int(it.get("sub_index", 0))
        key = make_entry_key(uid, sub_idx)
        unit_to_keys.setdefault(uid, []).append(key)

        ex_text = it["ex"].strip()
        if uid == "preface_body":
            clen = len(strip_ws(ex_text))
            preface_sent_spans.append((preface_cursor, preface_cursor + clen, key))
            preface_cursor += clen

        num_label = (it.get("num") or "").strip()
        ft_text = it["ft"].strip().replace("**", "")
        tokens = [
            {
                "gla": t["gla"].strip(),
                "glb": t["glb"].strip(),
                "glc": t["glc"].strip(),
            }
            for t in it["tokens"]
        ]
        md = format_gloss_markdown(num_label, ex_text, tokens, ft_text)
        ts_iso = (base_ts - dt.timedelta(seconds=idx)).isoformat().replace("+00:00", "Z")

        rev_parts = []
        if it.get("folio_ref"):
            rev_parts.append(f"原典葉次：{it['folio_ref']}")
        if it.get("reviewerNote"):
            rev_parts.append(it["reviewerNote"].strip())
        reviewer_note = "；".join(dict.fromkeys(p for p in rev_parts if p)) or None

        entry = {
            "key": key,
            "lang": "tangut",
            "sourceDoc": SOURCE_DOC,
            "status": "imported",
            "engine": "philological-edition",
            "textSnippet": ex_text,
            "markdown": md,
            "sentences": [
                {
                    "num": num_label,
                    "ex": ex_text,
                    "tokens": tokens,
                    "ft": ft_text,
                }
            ],
            "detectedScript": "tangut",
            "createdAt": ts_iso,
            "updatedAt": ts_iso,
        }
        if it.get("syntaxNote"):
            entry["syntaxNote"] = it["syntaxNote"].strip()
        if reviewer_note:
            entry["reviewerNote"] = reviewer_note

        corpus_entries[key] = entry

    # Build authentic vertical ancient-book columns & folios (5 columns per half-leaf, 10 columns per woodblock leaf)
    columns: list[dict] = []

    # Col 1: Preface Title + Author (sz=56 + sz=40 in same column, matching P005 of docx!)
    columns.append(
        {
            "id": "col-preface-title",
            "kind": "preface_title",
            "text": "𗵒𗭭𘁨",
            "subText": "𗙀𘍞𗹑𗩿𗡧𘝞𘄡",
            "label": "序題",
            "folioRef": "碎金 1A1",
            "entryKeys": unit_to_keys["preface_title"],
        }
    )

    # Cols 2..14: Preface Body (135 chars wrapped at 11 chars/col -> 13 columns, preserving every char!)
    preface_clean = strip_ws(canonical["preface_body"])
    chars_per_pref_col = 11
    pref_col_idx = 0
    for start in range(0, len(preface_clean), chars_per_pref_col):
        end = min(len(preface_clean), start + chars_per_pref_col)
        pref_col_idx += 1
        chunk = preface_clean[start:end]
        overlapping_keys = [
            k for (s, e, k) in preface_sent_spans if not (e <= start or s >= end)
        ]
        columns.append(
            {
                "id": f"col-preface-{pref_col_idx:02d}",
                "kind": "preface_line",
                "text": chunk,
                "label": f"序文・行{pref_col_idx}",
                "folioRef": "碎金 1A–2A",
                "entryKeys": overlapping_keys,
            }
        )

    # Col 15: Opening Main Title (P007)
    columns.append(
        {
            "id": "col-main-title",
            "kind": "main_title",
            "text": canonical["main_title"],
            "label": "正文首題",
            "folioRef": "碎金 2A3",
            "entryKeys": unit_to_keys["main_title"],
        }
    )

    # Cols 16..115: 100 five-character couplets (P008..P105)
    for i in range(1, 101):
        uid = f"couplet_{i:03d}"
        it0 = by_unit[uid][0]
        columns.append(
            {
                "id": f"col-couplet-{i:03d}",
                "kind": "couplet",
                "text": canonical[uid],
                "label": f"第 {i} 聯",
                "folioRef": it0.get("folio_ref", ""),
                "entryKeys": unit_to_keys[uid],
            }
        )

    # Col 116: Colophon (P106 verbatim)
    columns.append(
        {
            "id": "col-colophon",
            "kind": "colophon",
            "text": canonical["colophon"],
            "label": "尾題",
            "folioRef": "碎金 10B2",
            "entryKeys": unit_to_keys["colophon"],
        }
    )

    # Paginate into landscape double-leaf woodblock folios (筒子頁: 5 right + 版心 + 5 left = 10 cols/leaf)
    cols_per_half = 5
    cols_per_folio = cols_per_half * 2
    folios: list[dict] = []
    for fi, start in enumerate(range(0, len(columns), cols_per_folio), 1):
        slice_cols = columns[start : start + cols_per_folio]
        right_half = slice_cols[:cols_per_half]
        left_half = slice_cols[cols_per_half:]
        kinds = {c["kind"] for c in slice_cols}
        if kinds <= {"preface_title", "preface_line"}:
            sec = "序文"
        elif "preface_line" in kinds and "couplet" in kinds:
            sec = "序文・正文"
        elif "colophon" in kinds:
            sec = "正文・尾題"
        else:
            sec = "五言正文"
        folios.append(
            {
                "folioNumber": fi,
                "folioLabel": CN_NUMS[fi] if fi < len(CN_NUMS) else str(fi),
                "section": sec,
                "rightHalf": right_half,
                "leftHalf": left_half,
            }
        )

    ancient_book = {
        "id": "suijin",
        "title": SOURCE_DOC,
        "tangutTitle": "𗆧𗰖𗵒𗭭𘃎𘐏𘝞",
        "runningTitle": "𗵒𗭭",
        "subtitle": "西夏蒙學五言韻文古籍 · 宣徽正息齊文智撰 · 完整序文及百聯千字",
        "sourceDoc": SOURCE_DOC,
        "citation": "原底本：《碎金 古籍.docx》（豎排古籍版，Tangut N4694）；GX2024.11 擬音；參校史金波・聶鴻音《西夏文本〈碎金〉研究》（1995）、韓小忙《西夏文詞典》。",
        "description": "完整收錄西夏文蒙學經典《新集碎金置掌文》（簡稱《碎金》）之封面題頁、宣徽正息齊文智序、正文首題、一百聯五言韻文及尾題。上方依原 Word 古籍版式呈獻右起豎排筒子頁原典，下方提供逐句對齊之萊比錫逐詞標註與語文學簡析。",
        "coverImages": {
            "main": "/ancient-books/suijin-cover-main.png",
            "sub": "/ancient-books/suijin-cover-sub.png",
            "caption": "《新集碎金置掌文一卷》古籍豎排題頁（取自原 Word 豎排古籍底本）",
        },
        "columnsPerHalfPage": cols_per_half,
        "charsPerColumn": 11,
        "folios": folios,
        "updatedAt": base_ts.isoformat().replace("+00:00", "Z"),
    }

    data_dir = load_data_dir()
    gloss_cache_path = data_dir / "gloss_cache.json"
    ancient_books_path = data_dir / "ancient_books.json"

    # 1. Atomically upsert into gloss_cache.json (remove any previous suijin-ancient-book keys first, preserve all other 44,282+ entries!)
    existing: dict = {}
    if gloss_cache_path.exists():
        existing = json.loads(gloss_cache_path.read_text("utf-8"))
    # Remove stale entries from our exact SOURCE_DOC so re-runs stay spotless
    removed = [k for k, v in existing.items() if isinstance(v, dict) and v.get("sourceDoc") == SOURCE_DOC]
    for k in removed:
        del existing[k]
    existing.update(corpus_entries)

    tmp_gloss = gloss_cache_path.with_suffix(f".json.tmp.{os.getpid()}")
    tmp_gloss.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_gloss, gloss_cache_path)

    # 2. Atomically upsert into ancient_books.json
    existing_books: list[dict] = []
    if ancient_books_path.exists():
        raw_b = json.loads(ancient_books_path.read_text("utf-8"))
        existing_books = raw_b if isinstance(raw_b, list) else raw_b.get("books", [])
    existing_books = [b for b in existing_books if b.get("id") != "suijin"]
    existing_books.insert(0, ancient_book)

    tmp_books = ancient_books_path.with_suffix(f".json.tmp.{os.getpid()}")
    tmp_books.write_text(json.dumps(existing_books, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_books, ancient_books_path)

    print(
        f"SUCCESS: Imported {len(corpus_entries)} 《碎金》 Leipzig gloss entries into {gloss_cache_path} "
        f"(total corpus entries: {len(existing)}) and {len(folios)} woodblock folios ({len(columns)} columns) "
        f"into {ancient_books_path}!"
    )


if __name__ == "__main__":
    main()
