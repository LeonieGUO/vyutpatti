#!/usr/bin/env python3
"""
Integrate:
1. Tangut English translations (Meaning, Keyword, Part of Speech, Phonetic Class)
   from C27Ezx/TangutTranslator (MIT License, sourced from Alan Downes' tangut.info)
   into tangut_philology_ext.json.gz, tangut_chars.json, and local tgt_data.db.
2. Tangut Cangjie (西夏倉頡, KAWASAKI Keigo scheme) 11,805-entry code table and
   26-key Tangut component root mapping from Hulenkius/rime_tangutcjkk and
   mkpoli/tangut-input into tangut_cangjie.json.gz (docs, client/public, server/philology)
   and tangut_philology_ext.json.gz.

Environment variables (override defaults under repo tmp/):
  TANGUT_TRANSLATOR_DIR  - path to cloned C27Ezx/TangutTranslator
  RIME_TANGUTCJKK_DIR    - path to cloned Hulenkius/rime_tangutcjkk
  MKPOLI_TANGUT_DIR      - path to cloned mkpoli/tangut-input
"""

from __future__ import annotations

import gzip
import json
import os
import pathlib
import re
import sqlite3
from collections import defaultdict

REPO = pathlib.Path(__file__).resolve().parent.parent
TT_DIR = pathlib.Path(
    os.environ.get("TANGUT_TRANSLATOR_DIR", str(REPO / "tmp" / "TangutTranslator"))
)
RIME_DIR = pathlib.Path(
    os.environ.get("RIME_TANGUTCJKK_DIR", str(REPO / "tmp" / "rime_tangutcjkk"))
)
MKPOLI_DIR = pathlib.Path(
    os.environ.get("MKPOLI_TANGUT_DIR", str(REPO / "tmp" / "tangut-input"))
)

SMALL_CAPS_RE = re.compile(r"[ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ]")
CJK_RE = re.compile(r"[\u4e00-\u9fff【】]")


def norm_en(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


def merge_english_gloss(existing: str, tt_meaning: str) -> str:
    cur = (existing or "").strip()
    tt = (tt_meaning or "").strip()
    if not tt:
        return cur
    if not cur or CJK_RE.search(cur):
        return tt
    if SMALL_CAPS_RE.search(cur):
        # Preserve Leipzig grammatical abbreviation while adding readable English meaning
        if norm_en(tt) and norm_en(tt) != norm_en(cur):
            return f"{tt} [{cur}]"
        return tt

    n_cur = norm_en(cur)
    n_tt = norm_en(tt)
    if not n_cur:
        return tt
    if n_cur == n_tt:
        # Prefer human-readable prose over dot-glued glosses (e.g. maternal.aunt -> maternal aunt)
        return tt if "." in cur and "." not in tt else cur
    if n_tt in n_cur:
        return cur
    if n_cur in n_tt:
        return tt

    # Check token-level overlap to avoid redundant repetition
    cur_tokens = set(n_cur.split())
    tt_tokens = set(n_tt.split())
    if tt_tokens and tt_tokens.issubset(cur_tokens):
        return cur
    if cur_tokens and cur_tokens.issubset(tt_tokens):
        return tt

    # Keep readable TT gloss alongside existing dictionary gloss
    clean_cur = cur.replace(".", " ") if ("." in cur and " " not in cur) else cur
    return f"{tt}; {clean_cur}"


def load_tangut_translator() -> dict[str, dict[str, str]]:
    merged: dict[str, dict[str, str]] = {}
    for fname in ("LiFanwenTangutList.json", "tangut_learning_data.json"):
        p = TT_DIR / fname
        if not p.exists():
            continue
        rows = json.loads(p.read_text(encoding="utf-8"))
        for it in rows:
            if not isinstance(it, dict):
                continue
            ch = str(it.get("Character") or "").strip()
            if not ch:
                continue
            rec = merged.setdefault(
                ch,
                {"meaning": "", "keyword": "", "pos": "", "phonClass": "", "lfw": ""},
            )
            meaning = str(it.get("Meaning") or "").strip()
            keyword = str(it.get("Keyword") or "").strip()
            pos = str(it.get("Part of Speech") or "").strip()
            pcls = str(it.get("Phonetic Class") or "").strip()
            lfw = str(it.get("Li Fanwen Number") or "").strip()
            if meaning and not rec["meaning"]:
                rec["meaning"] = meaning
            if keyword and not rec["keyword"]:
                rec["keyword"] = keyword
            if pos and pos != "???" and not rec["pos"]:
                rec["pos"] = pos
            if pcls and not rec["phonClass"]:
                rec["phonClass"] = pcls
            if lfw and not rec["lfw"]:
                rec["lfw"] = lfw.zfill(4) if lfw.isdigit() else lfw
    return merged


def load_cangjie_pairs() -> tuple[list[list[str]], dict[str, list[str]], dict[str, list[str]]]:
    pair_set: set[tuple[str, str]] = set()

    # 1. Hulenkius/rime_tangutcjkk
    rime_dict = RIME_DIR / "tangutcjkk.dict.yaml"
    if rime_dict.exists():
        in_body = False
        for line in rime_dict.read_text(encoding="utf-8").splitlines():
            if line.strip() == "...":
                in_body = True
                continue
            if not in_body or not line.strip() or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) >= 2:
                ch = parts[0].strip()
                code = re.sub(r"[^a-z]", "", parts[1].strip().lower())
                if ch and code:
                    pair_set.add((code, ch))

    # 2. mkpoli/tangut-input
    mk_cj = MKPOLI_DIR / "data2" / "tangut-cangjie.json.gz"
    if mk_cj.exists():
        rows = json.loads(gzip.decompress(mk_cj.read_bytes()).decode("utf-8"))
        for row in rows:
            if isinstance(row, list) and len(row) >= 2:
                ch = str(row[0]).strip()
                code = re.sub(r"[^a-z]", "", str(row[1]).strip().lower())
                if ch and code:
                    pair_set.add((code, ch))

    sorted_pairs = sorted(pair_set, key=lambda x: (x[0], ord(x[1][0]) if x[1] else 0))

    # Build 26-key Tangut component roots (p + letter, U+18800..U+18AFF rendered cleanly by TangutN4694)
    roots: dict[str, list[str]] = {k: [] for k in "abcdefghijklmnopqrstuvwxyz"}
    codes_by_char: dict[str, list[str]] = defaultdict(list)

    for code, ch in sorted_pairs:
        codes_by_char[ch].append(code)
        if code.startswith("p") and len(code) == 2 and code[1] in roots:
            cp = ord(ch[0])
            # Prefer Unicode 9.0 Tangut Components block (U+18800..U+18AFF) for universal font rendering
            if 0x18800 <= cp <= 0x18AFF and ch not in roots[code[1]]:
                roots[code[1]].append(ch)

    for ch in codes_by_char:
        codes_by_char[ch].sort(key=lambda c: (len(c), c))

    return [[code, ch] for code, ch in sorted_pairs], roots, dict(codes_by_char)


def main() -> None:
    tt_by_ch = load_tangut_translator()
    print(f"[TangutTranslator] Loaded {len(tt_by_ch)} characters with English metadata")

    cj_pairs, cj_roots, cj_by_char = load_cangjie_pairs()
    unique_cj_chars = len(cj_by_char)
    print(
        f"[Cangjie] Loaded {len(cj_pairs)} [code, char] pairs covering {unique_cj_chars} unique glyphs"
    )

    # 1. Write compact tangut_cangjie.json.gz to docs, client/public, and server/philology
    cj_payload = {
        "version": "2026.02.02",
        "source": "Hulenkius/rime_tangutcjkk + mkpoli/tangut-input (KAWASAKI Keigo Tangut Cangjie)",
        "count": len(cj_pairs),
        "chars": unique_cj_chars,
        "roots": cj_roots,
        "pairs": cj_pairs,
    }
    cj_bytes = gzip.compress(
        json.dumps(cj_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
        compresslevel=9,
    )
    for out_rel in (
        "docs/webdata/tangut_cangjie.json.gz",
        "client/public/webdata/tangut_cangjie.json.gz",
        "server/philology/tangut_cangjie.json.gz",
    ):
        out_path = REPO / out_rel
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(cj_bytes)
        print(f"  Wrote {out_rel} ({len(cj_bytes):,} bytes)")

    # 2. Enrich docs/webdata/tangut_chars.json and client/public/webdata/tangut_chars.json
    chars_path = REPO / "docs" / "webdata" / "tangut_chars.json"
    chars_data = json.loads(chars_path.read_text(encoding="utf-8"))
    updated_en_count = 0
    replaced_cjk_count = 0
    for row in chars_data:
        ch = row[0]
        tt = tt_by_ch.get(ch)
        if not tt or not tt["meaning"]:
            continue
        old_en = row[7] if len(row) > 7 else ""
        had_cjk = bool(CJK_RE.search(old_en or ""))
        new_en = merge_english_gloss(old_en, tt["meaning"])
        if new_en != old_en:
            row[7] = new_en
            updated_en_count += 1
            if had_cjk:
                replaced_cjk_count += 1

    chars_json = json.dumps(chars_data, ensure_ascii=False, separators=(",", ":"))
    for out_rel in (
        "docs/webdata/tangut_chars.json",
        "client/public/webdata/tangut_chars.json",
    ):
        (REPO / out_rel).write_text(chars_json, encoding="utf-8")
        print(f"  Updated {out_rel} (enriched {updated_en_count} en, cleaned {replaced_cjk_count} CJK stubs)")

    # 3. Enrich tangut_philology_ext.json.gz (docs + client/public) with 7th array enMeta & verified Cangjie codes
    ext_path = REPO / "docs" / "webdata" / "tangut_philology_ext.json.gz"
    ext_obj = json.loads(gzip.decompress(ext_path.read_bytes()).decode("utf-8"))
    c_map: dict[str, list] = ext_obj.get("c", {})

    en_added = 0
    cj_updated = 0
    for ch, arr in c_map.items():
        # Update Cangjie codes in glyph[2] with verified rime_tangutcjkk / mkpoli codes
        if ch in cj_by_char:
            # Filter out p-prefix component codes for ideographs unless only p-codes exist
            ideo_codes = [c for c in cj_by_char[ch] if not c.startswith("p")] or cj_by_char[ch]
            cj_str = "/".join(ideo_codes)
            if len(arr) >= 5 and len(arr[4]) >= 3 and arr[4][2] != cj_str:
                arr[4][2] = cj_str
                cj_updated += 1

        tt = tt_by_ch.get(ch)
        en_meta = (
            [tt["meaning"], tt["keyword"], tt["pos"], tt["phonClass"]]
            if tt and any((tt["meaning"], tt["keyword"], tt["pos"], tt["phonClass"]))
            else []
        )
        if en_meta:
            en_added += 1
        if len(arr) >= 7:
            arr[6] = en_meta
        else:
            arr.append(en_meta)

    # Add any TangutTranslator characters not yet in c_map
    new_ext_chars = 0
    for ch, tt in tt_by_ch.items():
        if ch not in c_map:
            ideo_codes = [c for c in cj_by_char.get(ch, []) if not c.startswith("p")]
            c_map[ch] = [
                ["", "", "", "", "", ""],
                [tt["lfw"], "", "", "", ""],
                ["", "", "", "", "", "", "", ""],
                ["", "", "", "", "", "", "", "", "", "", ""],
                ["", "", "/".join(ideo_codes), "", "", ""],
                ["", "", "", ""],
                [tt["meaning"], tt["keyword"], tt["pos"], tt["phonClass"]],
            ]
            new_ext_chars += 1
            en_added += 1

    ext_obj["v"] = 2
    ext_obj["sources"] = [
        "Abinius/Tangut (voue.cn)",
        "C27Ezx/TangutTranslator (Alan Downes / tangut.info, MIT)",
        "Hulenkius/rime_tangutcjkk (KAWASAKI Keigo Tangut Cangjie)",
        "mkpoli/tangut-input (MIT)",
    ]
    ext_bytes = gzip.compress(
        json.dumps(ext_obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
        compresslevel=9,
    )
    for out_rel in (
        "docs/webdata/tangut_philology_ext.json.gz",
        "client/public/webdata/tangut_philology_ext.json.gz",
    ):
        (REPO / out_rel).write_bytes(ext_bytes)
        print(
            f"  Updated {out_rel} ({len(ext_bytes):,} bytes; enMeta={en_added}, cj_updated={cj_updated}, new_chars={new_ext_chars})"
        )

    # 4. Update local SQLite tgt_data.db (gitignored) if present
    db_path = REPO / "server" / "philology" / "data" / "tangut" / "tgt_data.db"
    if db_path.exists():
        con = sqlite3.connect(db_path)
        cur = con.cursor()
        rows = cur.execute("SELECT rowid, character, explanationEN FROM CHARACTER_DATA").fetchall()
        db_updates = 0
        for rowid, ch, old_en in rows:
            tt = tt_by_ch.get(ch)
            if not tt or not tt["meaning"]:
                continue
            new_en = merge_english_gloss(old_en or "", tt["meaning"])
            if new_en != (old_en or ""):
                cur.execute(
                    "UPDATE CHARACTER_DATA SET explanationEN = ? WHERE rowid = ?",
                    (new_en, rowid),
                )
                db_updates += 1
        con.commit()
        con.close()
        print(f"  Updated local tgt_data.db CHARACTER_DATA.explanationEN ({db_updates} rows)")


if __name__ == "__main__":
    main()
