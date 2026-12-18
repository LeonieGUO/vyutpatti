#!/usr/bin/env python3
"""
Parse FlagRain/tangut-mixocr JSONL output for Li Fanwen's《簡明夏漢字典》(JXH001–JXH722),
build structured `li_entries` and `li_examples` tables inside `Vyutpatti-Library/tangut_dict_text.sqlite`,
and auto-gloss all newly extracted Li Fanwen Tangut examples into `Vyutpatti-Library/gloss_cache.json`
as quarantined `status: "draft"` entries (never overwriting Verified/Imported or existing entries).
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import sqlite3
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

DEFAULT_OCR_JSONL = Path.home() / ".vyutpatti-dictionaries" / "li_fanwen_ocr.jsonl"
LIB_DIR = Path(os.environ.get("VYUTPATTI_DATA_DIR", "./data"))
DEFAULT_TEXT_DB = LIB_DIR / "tangut_dict_text.sqlite"
DEFAULT_CORPUS_JSON = LIB_DIR / "gloss_cache.json"

TANGUT_CHAR_RE = re.compile(r"[\U00017000-\U00018AFF\U00018D00-\U00018D7F]")
PHON_LINE_RE = re.compile(
    r"^[(\[〔（]\s*(?:重唇音|轻唇音|舌头音|舌上音|牙音|齿头音|正齿音|喉音|来日音|双唇|舌尖|舌根|清|浊|音|来|重|轻|舌|齿|正)"
)
CIT_RE = re.compile(r"[(\[〔（]([^()（）〔〕\[\]]{1,36})[\)\]〕）][。.;；,，]?\s*$")

# Core functional morphemes for deterministic GX2024.11 + Leipzig draft glossing
FUNC_GLOSS: Dict[str, Tuple[str, str]] = {
    "𗫂": ("tja¹", "TOP"),
    "𘟂": ("ŋwu²", "COP"),
    "𗅔": ("nja̱²", "COP.2"),
    "𘃞": ("ljɨ¹", "SFP"),
    "𘘣": ("ˑjɨ¹", "QUOT"),
    "𘒣": ("dạ²", "说.QUOT"),
    "𘘥": ("wji²", "谓"),
    "𗗂": ("mo²", "Q/或"),
    "𘉒": ("mạ¹", "Q"),
    "𗗙": ("ˑjij¹", "AntiERG"),
    "𗳒": ("ŋwu²", "INS"),
    "𗖵": ("bju¹", "INS/依"),
    "𘕿": ("ɣa²", "LOC/ABL"),
    "𘋩": ("do²", "ALL/LOC"),
    "𘂤": ("kha¹", "LOC.IN"),
    "𗀔": ("tśhja̱¹", "LOC.ON"),
    "𗅁": ("·u²", "LOC.INSIDE"),
    "𘇂": ("gu²", "LOC.MID"),
    "𗸒": ("su¹", "COMP"),
    "𗑠": ("rjir²", "COM"),
    "𗍊": ("sju²", "如/似"),
    "𗅋": ("mji¹", "NEG"),
    "𗷝": ("mjij¹", "NEG.PST"),
    "𘖑": ("mjɨ¹", "NEG.MOD"),
    "𘅇": ("tji¹", "PROH"),
    "𗧓": ("ŋa²", "1SG"),
    "𘘮": ("mjo²", "1SG.HUM"),
    "𘀍": ("nja²", "2SG"),
    "𗍳": ("nji²", "2SG.HON"),
    "𘌽": ("thjɨ²", "DEM.PROX"),
    "𗋕": ("thja¹", "DEM.DIST"),
    "𘝵": ("ˑjij¹", "REFL"),
    "𗖌": ("gjɨ²", "INDF"),
    "𘜔": ("ŋewr²", "PL"),
    "𘆄": ("njɨ²", "PL/等"),
    "𗐱": ("nji²", "1PL/2PL"),
    "𘉞": ("nja²", "2SG"),
    "𘂆": ("tsjɨ¹", "FOC/CONC"),
    "𗈪": ("ˑa-", "PFV:UP"),
    "𗭊": ("ˑjij-", "OPT:UP"),
    "𗱢": ("nja-", "PFV:DOWN"),
    "𘀆": ("njij-", "OPT:DOWN"),
    "𘊐": ("kjij-", "OPT:IN"),
    "𗋚": ("wjɨ-", "PFV:OUT"),
    "𗘯": ("wjij-", "OPT:OUT"),
    "𗞞": ("rjɨr-", "PFV:TOWARD"),
    "𘗐": ("rjij-", "OPT:DIR"),
    "𗌽": ("djɨ-", "PFV:AWAY"),
    "𘙇": ("vjɨ-", "PFV:PROX"),
    "𗏺": ("vjij-", "OPT:PROX"),
    "𘃡": ("wji¹", "AUX/做"),
    "𗩱": ("njwi¹", "能.MOD"),
    "𗟻": ("phji¹", "CAUS"),
    "𘓁": ("ljɨ̣¹", "CONJ"),
    "𗡶": ("śjij¹", "NMLZ"),
    "𘏚": ("tjị²", "NMLZ.LOC"),
    "𗭪": ("sji²", "NMLZ.AGT"),
    "𗦇": ("lew²", "NMLZ.PAT"),
    "𗌭": ("ku¹", "COND"),
    "𘔼": ("tsə¹", "CAUS/PURP"),
    "𗿳": ("kjwɨ¹", "TEMP"),
    "𘝨": ("ljiw²", "TEMP"),
    "𘅍": ("tśhjɨ¹", "CONV"),
    "𘟣": ("dju¹", "有.EX"),
    "𗤋": ("mjij¹", "无.EX"),
    "𗿷": ("dźjij¹", "有.POSS"),
}


def extract_tangut_only(s: str) -> str:
    return "".join(TANGUT_CHAR_RE.findall(s or ""))


def normalize_li_book_name(citation: str) -> str:
    if not citation:
        return "其他出處"
    c = citation.strip()
    if c.startswith("海"):
        return "文海"
    if c.startswith("同丁") or c.startswith("同"):
        return "同音"
    if c.startswith("珠"):
        return "掌中珠"
    if c.startswith("镜") or c.startswith("鏡"):
        return "天盛律令"
    if c.startswith("合编") or c.startswith("合編"):
        return "文海合編"
    if c.startswith("杂") or c.startswith("雜"):
        return "雜字/雜抄"
    if c.startswith("典"):
        return "典籍/史傳"
    if c.startswith("庄严") or c.startswith("莊嚴"):
        return "佛經"
    if c.startswith("语") or c.startswith("語") or c.startswith("谚") or c.startswith("諺"):
        return "諺語/論語"
    if re.match(r"^[一二三四五六七八九十百]+", c):
        return "佛經（卷次）"
    head = re.split(r"[\d①②③④⑤⑥⑦⑧⑨⑩\s.,，、：:()（）]+", c)[0].strip()
    return head[:10] if head else "其他出處"


def split_margin_and_body(lines: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Adaptively split a column's OCR lines into left-margin headword blocks vs right-body text lines."""
    if not lines:
        return [], []
    # Estimate body x0 from longer lines (>= 5 chars)
    long_x0 = [ln["box"][0] for ln in lines if len(ln.get("text", "").strip()) >= 5]
    if not long_x0:
        return [], sorted(lines, key=lambda x: x["box"][1])
    body_x0 = statistics.median(long_x0)
    margin_thresh = body_x0 - 55

    margin: List[Dict[str, Any]] = []
    body: List[Dict[str, Any]] = []
    for ln in lines:
        x0 = ln["box"][0]
        txt = (ln.get("text") or "").strip()
        if not txt:
            continue
        if x0 < margin_thresh and len(txt) <= 8:
            margin.append(ln)
        else:
            body.append(ln)

    margin.sort(key=lambda x: x["box"][1])
    body.sort(key=lambda x: x["box"][1])
    return margin, body


def find_nearest_margin_meta(
    y_target: float,
    margin_lines: List[Dict[str, Any]],
    page_headwords: List[str],
    used_headwords: set[str],
) -> Tuple[str, str, str]:
    """Match a phonology line's y-coordinate to the nearest margin Tangut headword, 4-corner code, and Li serial number."""
    nearby = [ln for ln in margin_lines if abs(ln["box"][1] - y_target) <= 230]
    headword = ""
    four_corner = ""
    li_num = ""

    # 1. Look for a single Tangut glyph in margin near y_target
    best_dist = 9999.0
    for ln in nearby:
        t = extract_tangut_only(ln["text"])
        if len(t) == 1:
            d = abs(ln["box"][1] - y_target)
            if d < best_dist:
                best_dist = d
                headword = t

    # 2. Extract 4-corner digits and 4-digit Li serial number from nearby margin lines
    nums: List[Tuple[float, str]] = []
    for ln in nearby:
        cleaned = re.sub(r"[^0-9]", "", ln["text"])
        if cleaned:
            nums.append((ln["box"][1], cleaned))
    nums.sort(key=lambda x: x[0])
    fc_top = ""
    fc_sub = ""
    for y, dig in nums:
        if y <= y_target + 40 and len(dig) == 4 and not fc_top:
            fc_top = dig
        elif y <= y_target + 120 and len(dig) == 2 and not fc_sub:
            fc_sub = dig
        elif y >= y_target + 80 and len(dig) == 4 and not li_num:
            li_num = dig
    if fc_top:
        four_corner = f"{fc_top}/{fc_sub}" if fc_sub else fc_top

    # 3. Validate headword against ground-truth li_index for this page if available
    if headword and page_headwords and headword not in page_headwords:
        # Keep recognized headword if valid Tangut, but prefer unused page headword if exact match missing
        pass
    elif not headword and page_headwords:
        for cand in page_headwords:
            if cand not in used_headwords:
                headword = cand
                break

    return headword, four_corner, li_num


def parse_entry_body(raw_lines: List[str]) -> Tuple[str, str, str, List[Dict[str, str]]]:
    """Extract phon_line, english_gloss, chinese_gloss, and Tangut example items from an entry's body lines."""
    if not raw_lines:
        return "", "", "", []

    phon_line = raw_lines[0].strip()
    rest = [ln.strip() for ln in raw_lines[1:] if ln.strip()]

    english_gloss = ""
    chinese_lines: List[str] = []
    example_raw_blocks: List[str] = []

    idx = 0
    # First non-Tangut Latin/ASCII line after phonology is English gloss
    if idx < len(rest):
        cand = rest[idx]
        if not TANGUT_CHAR_RE.search(cand) and re.search(r"[A-Za-z]{2,}", cand) and not re.search(r"[\u4e00-\u9fff]{2,}", cand):
            english_gloss = cand.lstrip("[")
            idx += 1

    # Next Chinese definition line(s) before first Tangut example line
    while idx < len(rest):
        ln = rest[idx]
        if TANGUT_CHAR_RE.search(ln):
            break
        # Stop if editorial note or citation-only continuation
        if ln.startswith("（按") or ln.startswith("(按"):
            break
        chinese_lines.append(ln)
        idx += 1
        if ln.endswith(("）", ")", "。")) and len(chinese_lines) >= 1:
            # Check if next line is another numbered Chinese sense ①②③ without Tangut
            if idx < len(rest) and re.match(r"^[①②③④⑤⑥⑦⑧⑨⑩]", rest[idx]) and not TANGUT_CHAR_RE.search(rest[idx]):
                continue
            break

    # Group remaining lines into complete example/compound items:
    # A new example item starts whenever a line begins with Tangut;
    # numbered sense lines (②... ③...) without Tangut go to chinese_lines cleanly!
    cur_buf: List[str] = []
    for ln in rest[idx:]:
        starts_tangut = bool(TANGUT_CHAR_RE.match(ln))
        is_new_sense = bool(re.match(r"^[①②③④⑤⑥⑦⑧⑨⑩]", ln)) and not TANGUT_CHAR_RE.search(ln)
        if is_new_sense:
            if cur_buf:
                example_raw_blocks.append("".join(cur_buf))
                cur_buf = []
            chinese_lines.append(ln)
        elif starts_tangut:
            # Check if previous buffer ended with Tangut (wrapped long Tangut line!) vs ended with Chinese/citation
            if cur_buf and TANGUT_CHAR_RE.search(cur_buf[-1][-2:]) and not re.search(r"[\u4e00-\u9fff）)。]$", cur_buf[-1]):
                cur_buf.append(ln)
            else:
                if cur_buf:
                    example_raw_blocks.append("".join(cur_buf))
                cur_buf = [ln]
        else:
            if cur_buf:
                cur_buf.append(ln)
            else:
                # Extra Chinese sense or note
                chinese_lines.append(ln)
    if cur_buf:
        example_raw_blocks.append("".join(cur_buf))

    examples: List[Dict[str, str]] = []
    for blk in example_raw_blocks:
        # Split leading Tangut run (may contain spaces between glyph-analysis & sentence) from Chinese/reading tail
        # Find the last Tangut char before the Chinese translation begins
        m = re.match(r"^([\U00017000-\U00018AFF\U00018D00-\U00018D7F\s]+)(.*)$", blk)
        if not m:
            continue
        t_part = re.sub(r"\s+", " ", m.group(1)).strip()
        tail = m.group(2).strip()
        t_clean = extract_tangut_only(t_part)
        if len(t_clean) < 2:
            continue
        cit = ""
        cm = CIT_RE.search(tail)
        if cm:
            cit = cm.group(1).strip()
        examples.append({
            "et": t_clean,
            "ez": tail,
            "citation": cit,
            "book": normalize_li_book_name(cit),
        })

    chinese_gloss = " ".join(chinese_lines).strip()
    return phon_line, english_gloss, chinese_gloss, examples


def build_draft_leipzig_gloss(
    et: str,
    ez: str,
    citation: str,
    page_id: str,
    heads: Dict[str, Tuple[str, str]],
    words: Dict[str, Tuple[str, str]],
) -> Tuple[str, List[Dict[str, str]]]:
    chars = list(et)
    tokens: List[Dict[str, str]] = []
    i = 0
    n = len(chars)
    while i < n:
        ch = chars[i]
        if i + 1 < n and ch + chars[i + 1] == "𘝦𘃡":
            tokens.append({"gla": "𘝦𘃡", "glb": "dźjɨ-wji¹", "glc": "ERG"})
            i += 2
            continue
        if ch in {"𗈪", "𗭊", "𗱢", "𘀆", "𘊐", "𗋚", "𗘯", "𗞞", "𘗐", "𗌽", "𘙇", "𗏺"} and i + 1 < n:
            nxt = chars[i + 1]
            if nxt not in {"𗫂", "𗗙", "𘃞", "𘘣", "𗗂", "𘟂"}:
                p_ph, p_gl = FUNC_GLOSS[ch]
                v_ph, v_gl = heads.get(nxt, ("?", "?"))
                tokens.append({"gla": ch + nxt, "glb": f"{p_ph}{v_ph}", "glc": f"{p_gl}-{v_gl}"})
                i += 2
                continue
        if ch in FUNC_GLOSS:
            f_ph, f_gl = FUNC_GLOSS[ch]
            db_ph, _ = heads.get(ch, (f_ph, f_gl))
            tokens.append({"gla": ch, "glb": db_ph if db_ph != "?" else f_ph, "glc": f_gl})
            i += 1
            continue
        if i + 1 < n:
            pair = ch + chars[i + 1]
            nxt = chars[i + 1]
            if pair in words and nxt not in FUNC_GLOSS:
                p1, _ = heads.get(ch, ("?", "?"))
                p2, _ = heads.get(nxt, ("?", "?"))
                w_ph, w_gl = words[pair]
                use_ph = f"{p1}-{p2}" if p1 != "?" and p2 != "?" else w_ph
                tokens.append({"gla": pair, "glb": use_ph, "glc": w_gl})
                i += 2
                continue
        ph, gl = heads.get(ch, ("?", "?"))
        tokens.append({"gla": ch, "glb": ph, "glc": gl})
        i += 1

    gla = " ".join(t["gla"] for t in tokens)
    glb = " ".join(t["glb"] for t in tokens)
    glc = " ".join(t["glc"].replace(" ", ".") for t in tokens)
    ft = ez.strip() or f"（李範文《簡明夏漢字典》{page_id}）"
    num_lbl = f"李範文 {page_id}" + (f" · {citation}" if citation else "")
    md = "\n".join([
        "```gloss",
        f"\\num {num_lbl}",
        f"\\ex {et}",
        f"\\gla {gla}",
        f"\\glb {glb}",
        f"\\glc {glc}",
        f"\\ft {ft}",
        "```",
    ])
    return md, tokens


def main(dry_run: bool = False) -> None:
    t0 = time.perf_counter()
    if not DEFAULT_OCR_JSONL.exists():
        raise SystemExit(f"OCR JSONL not found: {DEFAULT_OCR_JSONL}")

    # Load all OCR records sorted by page_id
    page_recs: Dict[str, Dict[str, Any]] = {}
    with open(DEFAULT_OCR_JSONL, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            obj = json.loads(line)
            if obj.get("page_id") and not obj.get("error"):
                page_recs[obj["page_id"]] = obj
    sorted_pids = sorted(page_recs.keys())
    ocr_model = page_recs[sorted_pids[0]].get("model", "mixocr-v4.9") if sorted_pids else "mixocr-v4.9"
    print(f"Loaded {len(sorted_pids)} OCR'd Li Fanwen pages (model: {ocr_model})")

    # Load li_index & Han readings from tangut_dict_text.sqlite
    con_ro = sqlite3.connect(f"file:{DEFAULT_TEXT_DB}?mode=ro", uri=True)
    li_index_by_page: Dict[str, List[str]] = {}
    for lk, kt, pid in con_ro.execute("SELECT lookup_key, key_type, page_id FROM li_index"):
        if kt == "tangut":
            li_index_by_page.setdefault(pid, []).append(lk)

    heads: Dict[str, Tuple[str, str]] = {}
    words: Dict[str, Tuple[str, str]] = {}
    for hw, etype, rd, gong, gsum in con_ro.execute(
        "SELECT headword, entry_type, reading, gong_reading, gloss_summary FROM han_entries"
    ):
        ph = (gong or rd or "?").strip()
        g = re.sub(r"（[^）]*）", "", (gsum or "").split("；")[0]).strip().replace(" ", "")[:8]
        if etype == "head":
            heads.setdefault(hw, (ph, g or "?"))
        elif etype == "word" and len(hw) == 2 and g:
            words.setdefault(hw, (ph.replace(" ", "-"), g))
    con_ro.close()

    # Stream across pages & columns to assemble continuous entries (including cross-column & cross-page continuations)
    assembled: List[Dict[str, Any]] = []
    cur_entry: Optional[Dict[str, Any]] = None

    for pid in sorted_pids:
        rec = page_recs[pid]
        page_hws = li_index_by_page.get(pid, [])
        used_hws: set[str] = set()

        for side in ("left_lines", "right_lines"):
            margin, body = split_margin_and_body(rec.get(side, []))
            for ln in body:
                txt = ln["text"].strip()
                if not txt:
                    continue
                if PHON_LINE_RE.match(txt):
                    # Flush previous entry
                    if cur_entry is not None:
                        assembled.append(cur_entry)
                    hw, fc, li_num = find_nearest_margin_meta(ln["box"][1], margin, page_hws, used_hws)
                    if hw:
                        used_hws.add(hw)
                    cur_entry = {
                        "headword": hw,
                        "li_number": li_num,
                        "four_corner": fc,
                        "page_id": pid,
                        "raw_lines": [txt],
                    }
                else:
                    if cur_entry is not None:
                        cur_entry["raw_lines"].append(txt)

    if cur_entry is not None:
        assembled.append(cur_entry)

    # Parse structured fields & collect unique examples
    li_entries: List[Dict[str, Any]] = []
    li_examples_map: Dict[str, Dict[str, Any]] = {}
    for raw_e in assembled:
        hw = raw_e["headword"]
        if not hw:
            continue
        phon_line, eng, zh, exs = parse_entry_body(raw_e["raw_lines"])
        li_entries.append({
            "headword": hw,
            "li_number": raw_e["li_number"],
            "four_corner": raw_e["four_corner"],
            "page_id": raw_e["page_id"],
            "phon_line": phon_line,
            "english_gloss": eng,
            "chinese_gloss": zh,
            "examples": exs,
            "raw_ocr_text": "\n".join(raw_e["raw_lines"]),
            "ocr_model": ocr_model,
        })
        for ex in exs:
            et = ex["et"]
            if len(et) < 3:
                continue
            if et not in li_examples_map:
                li_examples_map[et] = {
                    "ex_tangut": et,
                    "ex_chinese": ex["ez"],
                    "citation": ex["citation"],
                    "citation_book": ex["book"],
                    "headwords": [hw],
                    "page_id": raw_e["page_id"],
                    "gloss_context": (zh or eng)[:80],
                }
            else:
                if hw not in li_examples_map[et]["headwords"] and len(li_examples_map[et]["headwords"]) < 10:
                    li_examples_map[et]["headwords"].append(hw)

    print(f"Assembled {len(li_entries)} Li Fanwen entries & {len(li_examples_map)} unique Tangut examples (len>=3)")
    if dry_run:
        for sample in li_entries[:3]:
            print("\n--- SAMPLE ENTRY ---")
            print(json.dumps(sample, ensure_ascii=False)[:700])
        return

    # 1. Update tangut_dict_text.sqlite atomically via /tmp
    tmp_db = Path("/tmp/tangut_dict_text_li_ocr.sqlite")
    if tmp_db.exists():
        tmp_db.unlink()
    shutil.copy2(DEFAULT_TEXT_DB, tmp_db)

    con = sqlite3.connect(str(tmp_db))
    con.executescript(
        """
        DROP TABLE IF EXISTS li_entries;
        DROP TABLE IF EXISTS li_examples;

        CREATE TABLE li_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            headword TEXT NOT NULL,
            li_number TEXT NOT NULL,
            four_corner TEXT NOT NULL,
            page_id TEXT NOT NULL,
            phon_line TEXT NOT NULL,
            english_gloss TEXT NOT NULL,
            chinese_gloss TEXT NOT NULL,
            examples_json TEXT NOT NULL,
            raw_ocr_text TEXT NOT NULL,
            ocr_model TEXT NOT NULL,
            search_blob_lower TEXT NOT NULL
        );
        CREATE INDEX idx_li_entries_headword ON li_entries(headword);
        CREATE INDEX idx_li_entries_page ON li_entries(page_id);

        CREATE TABLE li_examples (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ex_tangut TEXT NOT NULL UNIQUE,
            ex_chinese TEXT NOT NULL,
            citation TEXT NOT NULL,
            citation_book TEXT NOT NULL,
            headwords_csv TEXT NOT NULL,
            page_id TEXT NOT NULL,
            gloss_context TEXT NOT NULL,
            search_blob_lower TEXT NOT NULL
        );
        CREATE INDEX idx_li_examples_book ON li_examples(citation_book);
        CREATE INDEX idx_li_examples_page ON li_examples(page_id);
        """
    )

    cur = con.cursor()
    cur.execute("BEGIN")
    for e in li_entries:
        blob = " ".join([
            e["headword"], e["li_number"], e["four_corner"], e["page_id"],
            e["phon_line"], e["english_gloss"], e["chinese_gloss"],
        ]).lower()
        cur.execute(
            """
            INSERT INTO li_entries (
                headword, li_number, four_corner, page_id, phon_line,
                english_gloss, chinese_gloss, examples_json, raw_ocr_text,
                ocr_model, search_blob_lower
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                e["headword"], e["li_number"], e["four_corner"], e["page_id"],
                e["phon_line"], e["english_gloss"], e["chinese_gloss"],
                json.dumps(e["examples"], ensure_ascii=False, separators=(",", ":")),
                e["raw_ocr_text"], e["ocr_model"], blob,
            ),
        )

    for ex in li_examples_map.values():
        hw_csv = " ".join(ex["headwords"])
        blob = f"{ex['ex_tangut']} {ex['ex_chinese']} {ex['citation']} {ex['citation_book']} {ex['page_id']} {hw_csv}".lower()
        cur.execute(
            """
            INSERT INTO li_examples (
                ex_tangut, ex_chinese, citation, citation_book, headwords_csv,
                page_id, gloss_context, search_blob_lower
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ex["ex_tangut"], ex["ex_chinese"], ex["citation"], ex["citation_book"],
                hw_csv, ex["page_id"], ex["gloss_context"], blob,
            ),
        )

    cur.execute("INSERT OR REPLACE INTO dict_meta (k, v) VALUES ('schemaVersion', '3')")
    cur.execute("INSERT OR REPLACE INTO dict_meta (k, v) VALUES ('liOcrEntries', ?)", (str(len(li_entries)),))
    cur.execute("INSERT OR REPLACE INTO dict_meta (k, v) VALUES ('liOcrExamples', ?)", (str(len(li_examples_map)),))
    cur.execute("INSERT OR REPLACE INTO dict_meta (k, v) VALUES ('liOcrModel', ?)", (ocr_model,))
    con.commit()
    con.close()

    staging = DEFAULT_TEXT_DB.with_suffix(".sqlite.li_new")
    shutil.copy2(tmp_db, staging)
    os.replace(staging, DEFAULT_TEXT_DB)
    tmp_db.unlink(missing_ok=True)

    # 2. Auto-gloss newly extracted Li Fanwen examples into gloss_cache.json as Drafts (no overwrites!)
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with open(DEFAULT_CORPUS_JSON, "r", encoding="utf-8") as f:
        corpus: Dict[str, Any] = json.load(f)

    added_drafts = 0
    for ex in li_examples_map.values():
        et = ex["ex_tangut"]
        if len(et) < 3 or len(et) > 45:
            continue
        key = hashlib.md5(f"tangut:{et}".encode("utf-8")).hexdigest()[:24]
        if key in corpus:
            continue
        md, tokens = build_draft_leipzig_gloss(et, ex["ex_chinese"], ex["citation"], ex["page_id"], heads, words)
        corpus[key] = {
            "key": key,
            "lang": "tangut",
            "sourceDoc": "李範文《簡明夏漢字典》（FlagRain OCR 預標註草稿）",
            "status": "draft",
            "textSnippet": et[:60],
            "markdown": md,
            "sentences": [
                {
                    "num": f"李範文 {ex['page_id']}" + (f" · {ex['citation']}" if ex["citation"] else ""),
                    "ex": et,
                    "tokens": tokens,
                    "ft": ex["ex_chinese"] or f"（李範文 {ex['page_id']}）",
                }
            ],
            "engine": f"flagrain-{ocr_model}-gx2024-draft",
            "createdAt": now_iso,
            "updatedAt": now_iso,
            "reviewerNote": f"李範文《簡明夏漢字典》{ex['page_id']}" + (f" · {ex['citation']}" if ex["citation"] else ""),
        }
        added_drafts += 1

    tmp_corpus = DEFAULT_CORPUS_JSON.with_suffix(".json.li_tmp")
    tmp_corpus.write_text(json.dumps(corpus, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp_corpus, DEFAULT_CORPUS_JSON)

    print(
        f"DONE in {time.perf_counter()-t0:.1f}s! "
        f"li_entries={len(li_entries)}, li_examples={len(li_examples_map)}, "
        f"+{added_drafts} new Li Fanwen Draft glosses in gloss_cache.json (total={len(corpus)})"
    )


if __name__ == "__main__":
    import sys
    main(dry_run=("--dry-run" in sys.argv))
