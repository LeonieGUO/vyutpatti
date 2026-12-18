#!/usr/bin/env python3
"""
Build local SQLite + FTS5 Tangut Dictionary & Example Corpus databases from the user's
private GoldenDict files:
  1. Han Xiaomang (韓小忙《西夏文詞典》): build/xixia_cidian.txt -> text heads, compounds & 21k+ examples
  2. Li Fanwen (李範文《簡明夏漢字典》): 简明夏汉字典.mdx + .mdd -> 6,073 headword page index + 729 PNG scans

Outputs:
  - <library_dir>/tangut_dict_text.sqlite  (compact searchable text + FTS5 + Li page index, safe to sync to private cloud)
  - ~/.vyutpatti-dictionaries/li_fanwen_pages.sqlite (local-only PNG page blobs for instant <2ms serving)

NOTE: Dictionary files remain strictly in the user's private library / local machine and are NEVER committed to Git.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sqlite3
import sys
import time
import types
from pathlib import Path
from typing import Dict, List, Tuple

TAG_RE = re.compile(r"<[^>]+>")
EX_RE = re.compile(r'<div class="ex"><div class="et">(.*?)</div><div class="ez">(.*?)</div></div>')
CIT_RE = re.compile(r'<span class="s">(.*?)</span>')
META_RE = re.compile(r'<div><span class="k">(.*?)</span>\s*(.*?)</div>')
GLOSS_RE = re.compile(r'<span class="gloss">(.*?)</span>')
SENSE_RE = re.compile(r'<div class="sense[^"]*">(.*?)</div>(?=<div class="sense|<div class="blk|<details|<div class="ft"|</div>)')
SHAPE_RE = re.compile(r'<div class="blk b3"><span class="lab">〔形〕</span><div>(.*?)</div></div>')
PHON_RE = re.compile(r'<div class="blk b0"><span class="lab">〔音〕</span><div>(.*?)</div></div>')
FT_RE = re.compile(r'<div class="ft">(.*?)</div>')
WL_RD_RE = re.compile(r'<div class="wl">.*?<span class="rd">(.*?)</span>(?:\s*<span class="ref rd">拟音表\s*(.*?)</span>)?')
TANGUT_CHAR_RE = re.compile(r"[\U00017000-\U00018AFF\U00018D00-\U00018D7F]")

import os

DEFAULT_HAN_TXT = Path(os.environ.get("HAN_CIDIAN_TXT", "./han_xixia_cidian.txt"))
DEFAULT_LI_MDX = Path(os.environ.get("LI_FANWEN_MDX", "./jianming_xiahan_zidian.mdx"))
DEFAULT_LI_MDD = Path(os.environ.get("LI_FANWEN_MDD", "./jianming_xiahan_zidian.mdd"))
DEFAULT_TEXT_DB = Path(os.environ.get("VYUTPATTI_DATA_DIR", "./data")) / "tangut_dict_text.sqlite"
DEFAULT_LI_PAGES_DB = Path.home() / ".vyutpatti-dictionaries" / "li_fanwen_pages.sqlite"


def strip_html(raw: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(TAG_RE.sub("", raw))).strip()


def normalize_book_name(citation: str) -> str:
    if not citation:
        return "其他出處"
    # Extract primary text name before volume/folio numbers or circled numerals
    head = re.split(r"[\d①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳甲乙丙丁戊己庚辛壬癸r\s.,，、：:()（）]+", citation)[0].strip()
    if not head:
        return "其他出處"
    if head.startswith("文海"):
        return "文海"
    if head.startswith("同音"):
        return "同音"
    if head.startswith("孙子") or head.startswith("孫子"):
        return "孫子"
    if head.startswith("三略"):
        return "三略"
    if head.startswith("律令"):
        return "律令"
    if head.startswith("孝经") or head.startswith("孝經"):
        return "孝經注"
    if head.startswith("类林") or head.startswith("類林"):
        return "類林"
    if head.startswith("谚语") or head.startswith("諺語"):
        return "諺語"
    if head.startswith("杂抄") or head.startswith("雜抄"):
        return "雜抄"
    if head.startswith("宫廷诗") or head.startswith("宮廷詩"):
        return "宮廷詩"
    if head.startswith("六韬") or head.startswith("六韜"):
        return "六韜"
    if head.startswith("慈孝传") or head.startswith("慈孝傳"):
        return "慈孝傳"
    if head.startswith("论语") or head.startswith("論語"):
        return "論語"
    if head.startswith("十二国") or head.startswith("十二國"):
        return "十二國"
    if head.startswith("同义") or head.startswith("同義"):
        return "同義"
    if head.startswith("和坛记") or head.startswith("和壇記"):
        return "和壇記"
    if head.startswith("将苑") or head.startswith("將苑"):
        return "將苑"
    if head.startswith("掌中珠"):
        return "掌中珠"
    return head[:12]


def parse_han_xiaomang(txt_path: Path) -> Tuple[List[dict], Dict[str, dict]]:
    entries: List[dict] = []
    # Deduplicate example sentences across heads & compound words while preserving all linked headwords
    examples_map: Dict[str, dict] = {}

    with open(txt_path, "r", encoding="utf-8") as f:
        lines = f.read().splitlines()

    i = 0
    n = len(lines)
    while i < n:
        key = lines[i].strip()
        i += 1
        body_lines: List[str] = []
        while i < n and lines[i] != "</>":
            body_lines.append(lines[i])
            i += 1
        i += 1  # skip </>
        if not key or not body_lines:
            continue
        body = "\n".join(body_lines)
        if body.startswith("@@@LINK="):
            continue

        is_head = '<div class="hd">' in body
        is_word = (not is_head) and ('class="w tg"' in body or 'class="sense' in body)
        if not is_head and not is_word:
            continue
        if not TANGUT_CHAR_RE.search(key):
            continue

        entry_type = "head" if is_head else "word"
        reading = ""
        gong_reading = ""
        rhyme = ""
        kls_code = ""
        four_corner = ""
        strokes = ""
        chinese_trans = ""
        shape_note = ""
        phon_note = ""
        source_page = ""

        if is_head:
            for mk, mv in META_RE.findall(body):
                mk_s = strip_html(mk)
                mv_s = strip_html(mv)
                if mk_s == "韵":
                    rhyme = mv_s
                elif mk_s == "拟音":
                    # e.g. "do 拟音表 do¹"
                    if "拟音表" in mv_s:
                        parts = mv_s.split("拟音表", 1)
                        reading = parts[0].strip()
                        gong_reading = parts[1].strip()
                    else:
                        reading = mv_s
                elif mk_s == "汉字对音":
                    chinese_trans = mv_s
                elif mk_s == "笔画":
                    strokes = mv_s
                elif mk_s == "四角号码":
                    four_corner = mv_s
                elif "K / L / S" in mk_s:
                    kls_code = mv_s

            sm = SHAPE_RE.search(body)
            if sm:
                shape_note = strip_html(sm.group(1))
            pm = PHON_RE.search(body)
            if pm:
                phon_note = strip_html(pm.group(1))
        else:
            wm = WL_RD_RE.search(body)
            if wm:
                reading = strip_html(wm.group(1) or "")
                gong_reading = strip_html(wm.group(2) or "")

        fm = FT_RE.search(body)
        if fm:
            source_page = strip_html(fm.group(1))

        glosses = [strip_html(g) for g in GLOSS_RE.findall(body) if strip_html(g)]
        # Deduplicate preserving order
        seen_g = set()
        uniq_glosses: List[str] = []
        for g in glosses:
            if g not in seen_g:
                seen_g.add(g)
                uniq_glosses.append(g)
        gloss_summary = "；".join(uniq_glosses[:10])

        # Extract examples on this record
        entry_examples: List[dict] = []
        for m in EX_RE.finditer(body):
            et = strip_html(m.group(1))
            ez_html = m.group(2)
            if not et or not TANGUT_CHAR_RE.search(et):
                continue
            cits = [strip_html(c).strip("（）() ") for c in CIT_RE.findall(ez_html) if strip_html(c)]
            citation = cits[0] if cits else ""
            citation_book = normalize_book_name(citation)
            ez_clean = strip_html(ez_html)
            # Strip doubled trailing punctuation like ））。
            ez_clean = re.sub(r"[）)]\s*[）)]。", "）。", ez_clean)
            entry_examples.append({"et": et, "ez": ez_clean, "citation": citation, "book": citation_book})

            if et not in examples_map:
                examples_map[et] = {
                    "ex_tangut": et,
                    "ex_chinese": ez_clean,
                    "citation": citation,
                    "citation_book": citation_book,
                    "headwords": [key],
                    "gloss_context": gloss_summary[:80],
                }
            else:
                rec = examples_map[et]
                if key not in rec["headwords"] and len(rec["headwords"]) < 12:
                    rec["headwords"].append(key)
                if not rec["citation"] and citation:
                    rec["citation"] = citation
                    rec["citation_book"] = citation_book

        entries.append(
            {
                "headword": key,
                "entry_type": entry_type,
                "reading": reading,
                "gong_reading": gong_reading,
                "rhyme": rhyme,
                "kls_code": kls_code,
                "four_corner": four_corner,
                "strokes": strokes,
                "chinese_trans": chinese_trans,
                "gloss_summary": gloss_summary,
                "shape_note": shape_note,
                "phon_note": phon_note,
                "source_page": source_page,
                "examples_json": json.dumps(entry_examples[:25], ensure_ascii=False),
                "example_count": len(entry_examples),
            }
        )

    return entries, examples_map


def parse_li_fanwen(mdx_path: Path, mdd_path: Path) -> Tuple[List[Tuple[str, str, str]], List[Tuple[str, bytes]]]:
    sys.modules["lzo"] = types.ModuleType("lzo")
    from readmdict import MDD, MDX  # type: ignore

    mdx = MDX(str(mdx_path))
    index_rows: List[Tuple[str, str, str]] = []
    for k, v in mdx.items():
        ks = k.decode("utf-8", "replace").strip().lstrip("\ufeff")
        vs = v.decode("utf-8", "replace").strip()
        if vs.startswith("@@@LINK="):
            page_id = vs.split("=", 1)[1].strip()
            if TANGUT_CHAR_RE.search(ks):
                index_rows.append((ks, "tangut", page_id))
            elif re.fullmatch(r"\d{4,6}", ks):
                index_rows.append((ks, "four_corner", page_id))

    mdd = MDD(str(mdd_path))
    pages: List[Tuple[str, bytes]] = []
    for k, v in mdd.items():
        ks = k.decode("utf-8", "replace").strip().lstrip("\\/")
        if ks.lower().endswith(".png"):
            page_id = ks[:-4]
            pages.append((page_id, v))

    return index_rows, pages


def build_databases(
    han_txt: Path,
    li_mdx: Path,
    li_mdd: Path,
    text_db_path: Path,
    li_pages_db_path: Path,
) -> dict:
    t0 = time.perf_counter()
    print(f"Parsing Han Xiaomang dictionary: {han_txt} ...")
    han_entries, han_examples = parse_han_xiaomang(han_txt)
    print(f"  Parsed {len(han_entries)} entries & {len(han_examples)} unique examples ({time.perf_counter()-t0:.1f}s)")

    t1 = time.perf_counter()
    print(f"Parsing Li Fanwen dictionary: {li_mdx} + {li_mdd} ...")
    li_index_rows, li_pages = parse_li_fanwen(li_mdx, li_mdd)
    print(f"  Parsed {len(li_index_rows)} index mappings & {len(li_pages)} PNG pages ({time.perf_counter()-t1:.1f}s)")

    # 1. Write compact text + FTS5 + Li index SQLite database atomically
    text_db_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_text_db = text_db_path.with_suffix(".sqlite.tmp")
    if tmp_text_db.exists():
        tmp_text_db.unlink()

    con = sqlite3.connect(str(tmp_text_db))
    con.executescript(
        """
        PRAGMA journal_mode = DELETE;
        PRAGMA synchronous = OFF;
        PRAGMA temp_store = MEMORY;

        CREATE TABLE dict_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);

        CREATE TABLE han_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            headword TEXT NOT NULL,
            entry_type TEXT NOT NULL,
            reading TEXT NOT NULL,
            gong_reading TEXT NOT NULL,
            rhyme TEXT NOT NULL,
            kls_code TEXT NOT NULL,
            four_corner TEXT NOT NULL,
            strokes TEXT NOT NULL,
            chinese_trans TEXT NOT NULL,
            gloss_summary TEXT NOT NULL,
            shape_note TEXT NOT NULL,
            phon_note TEXT NOT NULL,
            source_page TEXT NOT NULL,
            examples_json TEXT NOT NULL,
            example_count INTEGER NOT NULL DEFAULT 0,
            search_blob_lower TEXT NOT NULL
        );

        CREATE INDEX idx_han_entries_headword ON han_entries(headword);
        CREATE INDEX idx_han_entries_type ON han_entries(entry_type, example_count DESC);
        CREATE INDEX idx_han_entries_fc ON han_entries(four_corner);

        CREATE VIRTUAL TABLE han_entries_fts USING fts5(
            entry_id UNINDEXED,
            content,
            tokenize = 'unicode61 remove_diacritics 0'
        );

        CREATE TABLE han_examples (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ex_tangut TEXT NOT NULL UNIQUE,
            ex_chinese TEXT NOT NULL,
            citation TEXT NOT NULL,
            citation_book TEXT NOT NULL,
            headwords_csv TEXT NOT NULL,
            gloss_context TEXT NOT NULL,
            search_blob_lower TEXT NOT NULL
        );

        CREATE INDEX idx_han_examples_book ON han_examples(citation_book);

        CREATE VIRTUAL TABLE han_examples_fts USING fts5(
            example_id UNINDEXED,
            content,
            tokenize = 'unicode61 remove_diacritics 0'
        );

        CREATE TABLE li_index (
            lookup_key TEXT NOT NULL,
            key_type TEXT NOT NULL,
            page_id TEXT NOT NULL
        );
        CREATE INDEX idx_li_index_key ON li_index(lookup_key);
        CREATE INDEX idx_li_index_page ON li_index(page_id);
        """
    )

    cur = con.cursor()
    cur.execute("BEGIN")
    for e in han_entries:
        blob = " ".join(
            [
                e["headword"],
                e["reading"],
                e["gong_reading"],
                e["rhyme"],
                e["kls_code"],
                e["four_corner"],
                e["chinese_trans"],
                e["gloss_summary"],
                e["shape_note"],
                e["phon_note"],
            ]
        )
        cur.execute(
            """
            INSERT INTO han_entries (
                headword, entry_type, reading, gong_reading, rhyme, kls_code,
                four_corner, strokes, chinese_trans, gloss_summary, shape_note,
                phon_note, source_page, examples_json, example_count, search_blob_lower
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                e["headword"],
                e["entry_type"],
                e["reading"],
                e["gong_reading"],
                e["rhyme"],
                e["kls_code"],
                e["four_corner"],
                e["strokes"],
                e["chinese_trans"],
                e["gloss_summary"],
                e["shape_note"],
                e["phon_note"],
                e["source_page"],
                e["examples_json"],
                e["example_count"],
                blob.lower(),
            ),
        )
        entry_id = cur.lastrowid
        cur.execute("INSERT INTO han_entries_fts (entry_id, content) VALUES (?, ?)", (entry_id, blob))

    for ex in han_examples.values():
        hw_csv = " ".join(ex["headwords"])
        blob = f"{ex['ex_tangut']} {ex['ex_chinese']} {ex['citation']} {ex['citation_book']} {hw_csv}"
        cur.execute(
            """
            INSERT INTO han_examples (
                ex_tangut, ex_chinese, citation, citation_book, headwords_csv, gloss_context, search_blob_lower
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ex["ex_tangut"],
                ex["ex_chinese"],
                ex["citation"],
                ex["citation_book"],
                hw_csv,
                ex["gloss_context"],
                blob.lower(),
            ),
        )
        ex_id = cur.lastrowid
        cur.execute("INSERT INTO han_examples_fts (example_id, content) VALUES (?, ?)", (ex_id, blob))

    cur.executemany("INSERT INTO li_index (lookup_key, key_type, page_id) VALUES (?, ?, ?)", li_index_rows)

    head_cnt = sum(1 for e in han_entries if e["entry_type"] == "head")
    word_cnt = sum(1 for e in han_entries if e["entry_type"] == "word")
    meta = {
        "schemaVersion": "1",
        "builtAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "hanHeads": str(head_cnt),
        "hanWords": str(word_cnt),
        "hanExamples": str(len(han_examples)),
        "liIndexKeys": str(len(li_index_rows)),
        "liPagesTotal": str(len(li_pages)),
    }
    for k, v in meta.items():
        cur.execute("INSERT INTO dict_meta (k, v) VALUES (?, ?)", (k, v))

    cur.execute("COMMIT")
    con.execute("VACUUM")
    con.close()
    tmp_text_db.replace(text_db_path)

    # 2. Write local-only Li Fanwen PNG page blob SQLite database atomically
    li_pages_db_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_pages_db = li_pages_db_path.with_suffix(".sqlite.tmp")
    if tmp_pages_db.exists():
        tmp_pages_db.unlink()

    pcon = sqlite3.connect(str(tmp_pages_db))
    pcon.executescript(
        """
        PRAGMA journal_mode = DELETE;
        PRAGMA synchronous = OFF;
        CREATE TABLE li_pages (
            page_id TEXT PRIMARY KEY,
            png BLOB NOT NULL
        );
        """
    )
    pcur = pcon.cursor()
    pcur.execute("BEGIN")
    pcur.executemany("INSERT OR REPLACE INTO li_pages (page_id, png) VALUES (?, ?)", li_pages)
    pcur.execute("COMMIT")
    pcon.close()
    tmp_pages_db.replace(li_pages_db_path)

    summary = {
        **meta,
        "textDbPath": str(text_db_path),
        "textDbSizeMB": round(text_db_path.stat().st_size / (1024 * 1024), 2),
        "liPagesDbPath": str(li_pages_db_path),
        "liPagesDbSizeMB": round(li_pages_db_path.stat().st_size / (1024 * 1024), 2),
        "elapsedSec": round(time.perf_counter() - t0, 2),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


def main() -> None:
    ap = argparse.ArgumentParser(description="Build local Tangut dictionary SQLite databases for Vyutpatti.")
    ap.add_argument("--han-txt", type=Path, default=DEFAULT_HAN_TXT)
    ap.add_argument("--li-mdx", type=Path, default=DEFAULT_LI_MDX)
    ap.add_argument("--li-mdd", type=Path, default=DEFAULT_LI_MDD)
    ap.add_argument("--text-db", type=Path, default=DEFAULT_TEXT_DB)
    ap.add_argument("--li-pages-db", type=Path, default=DEFAULT_LI_PAGES_DB)
    args = ap.parse_args()
    build_databases(args.han_txt, args.li_mdx, args.li_mdd, args.text_db, args.li_pages_db)


if __name__ == "__main__":
    main()
