#!/usr/bin/env python3
"""
Import 《俄藏黑水城文獻》第十五冊（《大般若波羅蜜多經》卷一～六十及彩色圖版）
into Vyutpatti's corpus (gloss_cache.json), vertical ancient-book store (ancient_books.json),
starter-data, and online webdata (docs/webdata/ezang15_ancient_book.json).
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sqlite3
import sys
from pathlib import Path

SCRATCH = Path(
    "/Users/guoxiajie/.gemini/antigravity/brain/267050a9-a235-4136-95b4-29d2136cdc6b/scratch/ezang15"
)
REPO = Path("/Users/guoxiajie/.gemini/antigravity/scratch/philologia-reader")
PRON_TSV = REPO / "server/philology/data/tangut/pronunciation_20250507.tsv"
TGT_DB = REPO / "server/philology/data/tangut/tgt_data.db"
DATA_DIR_CFG = REPO / ".vyutpatti_data_dir.json"

CURATED_SOURCE_DOC = "《俄藏15·大般若波羅蜜多經》（精選卷首與彩版）"
DRAFT_SOURCE_DOC = "《俄藏15》全編 OCR 預標註草稿（60 卷＋彩版）"

CN_NUMS = [
    "", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
]


def load_data_dir() -> Path:
    if DATA_DIR_CFG.exists():
        cfg = json.loads(DATA_DIR_CFG.read_text("utf-8"))
        if cfg.get("dataDir"):
            return Path(cfg["dataDir"])
    return REPO / "data"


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


def only_tangut(s: str) -> str:
    return "".join(c for c in (s or "") if 0x17000 <= ord(c) <= 0x18DFF)


def make_key(prefix: str, tag: str) -> str:
    return hashlib.sha256(f"{prefix}:{tag}".encode("utf-8")).hexdigest()[:24]


def format_gloss_md(num: str, ex: str, tokens: list[dict], ft: str) -> str:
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


def build_lexicon_segmenter(lib_dir: Path, pron_map: dict[str, str]):
    """Fast longest-match Tangut word segmenter + GX2024.11 & Chinese gloss lookup for OCR drafts."""
    conn_t = sqlite3.connect(TGT_DB)
    char_cn = {ch: (cn or "").split("；")[0].split("、")[0].strip()[:14] for ch, cn in conn_t.execute("SELECT character, explanationCN FROM CHARACTER_DATA")}
    word_cn = {w: (cn or "").split("；")[0].strip()[:18] for w, cn in conn_t.execute("SELECT word, explanationCN FROM WORD_DATA") if cn}
    conn_t.close()

    conn_h = sqlite3.connect(lib_dir / "tangut_dict_text.sqlite")
    for hw, gs, ct in conn_h.execute("SELECT headword, gloss_summary, chinese_trans FROM han_entries"):
        if not hw:
            continue
        clean = only_tangut(hw)
        if not clean:
            continue
        sense = ((gs or "").strip() or (ct or "").strip()).split("；")[0].strip()[:16]
        if not sense:
            continue
        if len(clean) == 1 and not char_cn.get(clean):
            char_cn[clean] = sense
        elif len(clean) >= 2 and clean not in word_cn:
            word_cn[clean] = sense
    conn_h.close()

    # Core grammatical particle gloss overrides
    gram_map = {
        "𗫂": "TOP",
        "𗗙": "AntiERG/GEN",
        "𗳒": "INS",
        "𗀔": "LOC",
        "𘕿": "LOC/ABL",
        "𘋩": "ALL",
        "𗑠": "COM",
        "𗅋": "NEG",
        "𗷝": "NEG.PST",
        "𘖑": "NEG.MOD",
        "𘅇": "PROH",
        "𘘣": "QUOT",
        "𘂆": "FOC",
        "𗅉": "CVB",
        "𗌭": "CVB.CAUS",
        "𗈜": "COORD",
        "𗫔": "PL",
        "𗧓": "1SG",
        "𘉞": "2SG",
        "𗐱": "1PL/2PL",
        "𗈪": "PFV",
        "𗱢": "PFV",
        "𘙌": "PFV",
        "𗋚": "PFV",
        "𗞞": "PFV",
        "𗌽": "PFV",
        "𘙇": "PFV",
    }

    def segment(text: str) -> list[dict]:
        clean = only_tangut(text)
        toks = []
        i = 0
        n = len(clean)
        while i < n:
            matched = None
            for L in (4, 3, 2):
                if i + L <= n and clean[i : i + L] in word_cn:
                    matched = clean[i : i + L]
                    break
            if matched:
                glb = "-".join(pron_map.get(c, "?") for c in matched)
                glc = word_cn[matched] or "—"
                toks.append({"gla": matched, "glb": glb, "glc": glc})
                i += len(matched)
            else:
                ch = clean[i]
                glb = pron_map.get(ch, "?")
                glc = gram_map.get(ch) or char_cn.get(ch) or "—"
                toks.append({"gla": ch, "glb": glb, "glc": glc})
                i += 1
        return toks

    return segment


def main() -> None:
    data_dir = load_data_dir()
    pron_map = load_pron_map()
    dossier = json.loads((SCRATCH / "ezang15_curated_dossier.json").read_text("utf-8"))
    dossier_by_id = {b["block_id"]: b for b in dossier}

    # 1. Load & validate all 3 curated philological batches (69 vertical manuscript lines)
    curated_items: list[dict] = []
    for n in (1, 2, 3):
        p = SCRATCH / f"ezang15_batch_{n}.json"
        if not p.exists():
            sys.exit(f"Missing batch file: {p}")
        arr = json.loads(p.read_text("utf-8"))
        assert isinstance(arr, list) and arr, f"Empty batch {n}"
        curated_items.extend(arr)

    block_order = {b["block_id"]: i for i, b in enumerate(dossier)}
    curated_items.sort(key=lambda x: (block_order.get(x["block_id"], 999), int(x.get("line_index", 0))))

    errors = []
    for it in curated_items:
        bid = it["block_id"]
        li = int(it["line_index"])
        expected = dossier_by_id[bid]["lines"][li]["clean"]
        got_ex = only_tangut(it["ex"])
        if got_ex != expected:
            errors.append(f"{bid}[{li}]: ex mismatch ({got_ex} != {expected})")
        toks = it.get("tokens") or []
        got_gla = "".join(only_tangut(t["gla"]) for t in toks)
        if got_gla != expected:
            errors.append(f"{bid}[{li}]: gla mismatch ({got_gla} != {expected})")
        if "**" in (it.get("ft") or ""):
            errors.append(f"{bid}[{li}]: '**' found in ft")
        for t in toks:
            t["glb"] = "-".join(pron_map.get(c, "?") for c in only_tangut(t["gla"]))
            if not (t.get("glc") or "").strip():
                errors.append(f"{bid}[{li}]: empty glc")

    if errors:
        for e in errors[:20]:
            print("ERROR:", e, file=sys.stderr)
        sys.exit(1)

    print(f"Validated {len(curated_items)} curated 《俄藏15》 Leipzig glosses across {len(dossier)} manuscript blocks (0 errors)!")

    # Build curated GlossCacheEntries & vertical woodblock folios
    base_ts = dt.datetime(2026, 12, 19, 20, 45, 0, tzinfo=dt.timezone.utc)
    curated_entries: dict[str, dict] = {}
    curated_ordered_list: list[dict] = []
    columns: list[dict] = []

    for idx, it in enumerate(curated_items):
        bid = it["block_id"]
        li = int(it["line_index"])
        key = make_key("ezang15-curated", f"{bid}:{li}")
        num = (it.get("num") or "").strip()
        ex = only_tangut(it["ex"])
        ft = it["ft"].strip().replace("**", "")
        toks = [{"gla": t["gla"].strip(), "glb": t["glb"].strip(), "glc": t["glc"].strip()} for t in it["tokens"]]
        md = format_gloss_md(num, ex, toks, ft)
        ts = (base_ts - dt.timedelta(seconds=idx)).isoformat().replace("+00:00", "Z")
        rev_parts = []
        if it.get("shelfmark"):
            rev_parts.append(it["shelfmark"].strip())
        if it.get("reviewerNote"):
            rev_parts.append(it["reviewerNote"].strip())
        reviewer_note = "；".join(dict.fromkeys(p for p in rev_parts if p))

        entry = {
            "key": key,
            "lang": "tangut",
            "sourceDoc": CURATED_SOURCE_DOC,
            "status": "imported",
            "engine": "philological-edition",
            "textSnippet": ex,
            "markdown": md,
            "sentences": [{"num": num, "ex": ex, "tokens": toks, "ft": ft}],
            "detectedScript": "tangut",
            "createdAt": ts,
            "updatedAt": ts,
        }
        if reviewer_note:
            entry["reviewerNote"] = reviewer_note

        curated_entries[key] = entry
        curated_ordered_list.append(entry)

        col_kind = "main_title" if (bid == "p1_16_3" and li == 0) else "couplet"
        columns.append(
            {
                "id": f"ez15-col-{idx:03d}",
                "kind": col_kind,
                "text": ex,
                "label": num,
                "folioRef": it.get("shelfmark", ""),
                "entryKeys": [key],
            }
        )

    # Paginate 69 vertical manuscript columns into double-leaf folios (5 right + 版心 + 5 left = 10 cols/leaf -> 7 folios!)
    cols_per_half = 5
    cols_per_folio = 10
    folios: list[dict] = []
    for fi, start in enumerate(range(0, len(columns), cols_per_folio), 1):
        sl = columns[start : start + cols_per_folio]
        # Infer section label from columns in this folio
        labels = [c.get("label", "") for c in sl]
        if any("卷一〔16-3〕" in lb for lb in labels) and any("卷一〔16-7〕" in lb for lb in labels):
            sec = "卷第一（俄 Инв. No.2208）"
        elif any("卷一〔16-3〕" in lb for lb in labels):
            sec = "卷第一・開經卷首（Инв. No.2208）"
        elif any("卷一〔16-7〕" in lb for lb in labels):
            sec = "卷第一・眾生救度段（Инв. No.2208）"
        elif any("卷十" in lb for lb in labels) or any("卷三十" in lb for lb in labels):
            sec = "卷第十・卷第三十（Инв. No.984 / 1160）"
        elif any("卷六十" in lb for lb in labels):
            sec = "卷第六十・彩版（Инв. No.1172 / 1171）"
        else:
            sec = "彩色圖版佛經卷首精選"
        folios.append(
            {
                "folioNumber": fi,
                "folioLabel": CN_NUMS[fi] if fi < len(CN_NUMS) else str(fi),
                "section": sec,
                "rightHalf": sl[:cols_per_half],
                "leftHalf": sl[cols_per_half:],
            }
        )

    ezang15_book = {
        "id": "ezang15",
        "title": CURATED_SOURCE_DOC,
        "tangutTitle": "𘜶𘄒𘎑𘏞𗓽𗕥𗸰𗖰𗚩",
        "runningTitle": "𘜶𘄒𘎑",
        "subtitle": "《俄藏黑水城文獻》第十五冊精選 · 卷第一・十・三十・六十及彩色圖版佛經卷首（69 列豎排原典）",
        "sourceDoc": CURATED_SOURCE_DOC,
        "citation": "底本：《俄藏黑水城文獻》第十五冊（西夏文佛教部分，孫禕達博士提供 OCR 錄文材料）；GX2024.11 擬音；參校玄奘譯《大般若波羅蜜多經》（T0220）及大藏經漢文平行本。",
        "description": "收錄《俄藏黑水城文獻》第十五冊最具代表性之 9 組刻本／寫本圖版（《大般若波羅蜜多經》卷第一開經卷首與眾生救度段、卷第十、卷第三十、卷第六十，以及彩色圖版《長阿含經》《大寶積經》《拔濟苦難陀羅尼經》《聖勝慧到彼岸功德寶集偈》），上方依原書豎列自右向左呈獻古籍豎排原典，下方提供逐列對齊之 GX2024.11 萊比錫標註與大藏經漢／藏平行本對勘。",
        "columnsPerHalfPage": cols_per_half,
        "charsPerColumn": 20,
        "folios": folios,
        "updatedAt": base_ts.isoformat().replace("+00:00", "Z"),
    }

    # 2. Build full-volume Draft entries covering ALL 60 fascicles & all 71 shelfmarks (one clean line per page = ~290 Draft entries)
    parsed = json.loads((SCRATCH / "ezang15_parsed.json").read_text("utf-8"))
    segment = build_lexicon_segmenter(data_dir, pron_map)
    curated_ex_set = {only_tangut(it["ex"]) for it in curated_items}

    draft_entries: dict[str, dict] = {}
    draft_base_ts = dt.datetime(2026, 12, 19, 19, 0, 0, tzinfo=dt.timezone.utc)
    draft_idx = 0
    for row in parsed["rows"]:
        pg = row["page"].strip()
        title = row["title"].strip()
        # Pick up to 1 representative Tangut line (10..24 chars) per page not already in curated set
        chosen_line = None
        chosen_hdr = title
        for ln in row["lines"]:
            if ln.startswith("〔") or "Инв." in ln:
                chosen_hdr = ln
                continue
            tg = only_tangut(ln)
            if 10 <= len(tg) <= 24 and tg not in curated_ex_set:
                chosen_line = tg
                break
        if not chosen_line:
            continue
        toks = segment(chosen_line)
        if not toks:
            continue
        draft_idx += 1
        key = make_key("ezang15-draft", f"r{row['row']}:{chosen_line[:12]}")
        num = f"俄藏15 p.{pg}" if pg and pg != "—" else f"俄藏15 附頁{row['row']}"
        ft = f"【OCR 預標註草稿】{chosen_hdr}（待人工校勘）"
        md = format_gloss_md(num, chosen_line, toks, ft)
        ts = (draft_base_ts - dt.timedelta(seconds=draft_idx)).isoformat().replace("+00:00", "Z")
        draft_entries[key] = {
            "key": key,
            "lang": "tangut",
            "sourceDoc": DRAFT_SOURCE_DOC,
            "status": "draft",
            "engine": "lexicon-pregloss-draft",
            "reviewerNote": f"俄藏15 p.{pg} · {chosen_hdr}（tangut-mixocr v4.9 原始錄文，待審校）",
            "textSnippet": chosen_line,
            "markdown": md,
            "sentences": [{"num": num, "ex": chosen_line, "tokens": toks, "ft": ft}],
            "detectedScript": "tangut",
            "createdAt": ts,
            "updatedAt": ts,
        }

    # 3. Atomically upsert into Vyutpatti-Library/gloss_cache.json
    gloss_cache_path = data_dir / "gloss_cache.json"
    existing = json.loads(gloss_cache_path.read_text("utf-8")) if gloss_cache_path.exists() else {}
    for k in [
        k for k, v in existing.items()
        if isinstance(v, dict) and v.get("sourceDoc") in (CURATED_SOURCE_DOC, DRAFT_SOURCE_DOC)
    ]:
        del existing[k]
    existing.update(curated_entries)
    existing.update(draft_entries)

    tmp_gc = gloss_cache_path.with_suffix(f".json.tmp.{os.getpid()}")
    tmp_gc.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_gc, gloss_cache_path)

    # 4. Atomically upsert ezang15 into Vyutpatti-Library/ancient_books.json (keeping suijin first, ezang15 second!)
    ab_path = data_dir / "ancient_books.json"
    books = json.loads(ab_path.read_text("utf-8")) if ab_path.exists() else []
    if isinstance(books, dict):
        books = books.get("books", [])
    books = [b for b in books if b.get("id") != "ezang15"]
    books.append(ezang15_book)
    tmp_ab = ab_path.with_suffix(f".json.tmp.{os.getpid()}")
    tmp_ab.write_text(json.dumps(books, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_ab, ab_path)

    # 5. Export starter-data + online docs/webdata/ezang15_ancient_book.json
    starter_dir = REPO / "server/philology/starter-data"
    (starter_dir / "ezang15_ancient_books.json").write_text(
        json.dumps([ezang15_book], ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (starter_dir / "ezang15_gloss_corpus.json").write_text(
        json.dumps(curated_entries, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    web_out = REPO / "docs/webdata/ezang15_ancient_book.json"
    web_payload = {"book": ezang15_book, "entries": curated_ordered_list}
    web_out.write_text(json.dumps(web_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(
        f"SUCCESS: Imported {len(curated_entries)} curated 《俄藏15》 entries (imported) + "
        f"{len(draft_entries)} full-volume OCR pre-gloss entries (draft) into {gloss_cache_path} "
        f"(total corpus: {len(existing)}), {len(folios)} folios into ancient_books.json, "
        f"and {web_out.stat().st_size:,} bytes into {web_out}!"
    )


if __name__ == "__main__":
    main()
