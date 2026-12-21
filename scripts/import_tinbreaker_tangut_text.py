#!/usr/bin/env python3
"""
Import all Tangut primary-text corpora from https://github.com/tinbreaker/tangut-text
into Vyutpatti's corpus:
  1. Local Vyutpatti-Library/gloss_cache.json (idempotent upsert, preserving all existing corpora)
  2. Bundled starter-data: server/philology/starter-data/tinbreaker_tangut_text_corpus.json
  3. Online GitHub Pages webdata: docs/webdata/tinbreaker_corpus.json

Sources included from tinbreaker/tangut-text:
  - 《類林》（俄藏黑水城文獻11 · 向柏霖 Guillaume Jacques Leilin database，1,629 行 · 22,765 字）
  - 《佛為海龍王說法印經》（T599 · BabelStone，25 句夏漢平行對照）
  - 《妙法蓮華心經》三寫本（俄藏 Инв.№4072、天理大學藏殘片 26-16、英藏 No.3862 · 孫伯君考釋）
  - 《萬病散》（山嘴溝石窟醫方 · BabelStone）
  - 《新集碎金置掌文》（小高裕次・聶鴻音・史金波校本 · tinbreaker 錄入）
"""
from __future__ import annotations

import csv
import datetime as dt
import hashlib
import json
import os
import re
import sqlite3
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PRON_TSV = REPO / "server/philology/data/tangut/pronunciation_20250507.tsv"
TGT_DB = REPO / "server/philology/data/tangut/tgt_data.db"
DATA_DIR_CFG = REPO / ".vyutpatti_data_dir.json"

DEFAULT_SRC_DIR = Path(
    os.environ.get(
        "TINBREAKER_TANGUT_TEXT_DIR",
        "/Users/guoxiajie/.gemini/antigravity/brain/d37d6bfb-066f-4cba-8baf-19ece7c8066a/scratch/repos/tangut-text",
    )
)

SRC_LEILIN = "《類林》（俄藏11 · 向柏霖 Leilin Database / tinbreaker 整理）"
SRC_DRAGON_KING = "《佛為海龍王說法印經》（T599 · BabelStone / tinbreaker 錄入）"
SRC_LOTUS_RU = "《妙法蓮華心經》（俄藏 Инв.№4072 · 孫伯君考釋 / tinbreaker 錄入）"
SRC_LOTUS_TENRI = "《妙法蓮華心經》（天理大學藏殘片 26-16 · 孫伯君考釋 / tinbreaker 錄入）"
SRC_LOTUS_UK = "《妙法蓮華心經》（英藏 No.3862 · 孫伯君考釋 / tinbreaker 錄入）"
SRC_WANBINGSAN = "《萬病散》（山嘴溝石窟醫方 · BabelStone / tinbreaker 錄入）"
SRC_SUIJIN_TB = "《新集碎金置掌文》（小高裕次・聶鴻音・史金波校本 · tinbreaker 錄入）"

ALL_TINBREAKER_SOURCES = {
    SRC_LEILIN,
    SRC_DRAGON_KING,
    SRC_LOTUS_RU,
    SRC_LOTUS_TENRI,
    SRC_LOTUS_UK,
    SRC_WANBINGSAN,
    SRC_SUIJIN_TB,
}

# Unicode small-caps / math-sans digits -> standard Leipzig ASCII uppercase tags
SMALL_CAPS_MAP = str.maketrans(
    {
        "ᴀ": "A",
        "ʙ": "B",
        "ᴄ": "C",
        "ᴅ": "D",
        "ᴇ": "E",
        "ꜰ": "F",
        "ɢ": "G",
        "ʜ": "H",
        "ɪ": "I",
        "ᴊ": "J",
        "ᴋ": "K",
        "ʟ": "L",
        "ᴍ": "M",
        "ɴ": "N",
        "ᴏ": "O",
        "ᴘ": "P",
        "ǫ": "Q",
        "ʀ": "R",
        "ꜱ": "S",
        "ᴛ": "T",
        "ᴜ": "U",
        "ᴠ": "V",
        "ᴡ": "W",
        "ʏ": "Y",
        "ᴢ": "Z",
        "𝟢": "0",
        "𝟣": "1",
        "𝟤": "2",
        "𝟥": "3",
        "𝟦": "4",
        "𝟧": "5",
        "𝟨": "6",
        "𝟩": "7",
        "𝟪": "8",
        "𝟫": "9",
    }
)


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


def is_tangut_char(c: str) -> bool:
    cp = ord(c)
    return 0x17000 <= cp <= 0x18DFF


def only_tangut(s: str) -> str:
    return "".join(c for c in (s or "") if is_tangut_char(c))


def make_key(prefix: str, tag: str) -> str:
    return hashlib.sha256(f"tinbreaker-tangut-text:{prefix}:{tag}".encode("utf-8")).hexdigest()[:24]


def normalize_leipzig_tag(raw: str) -> str:
    s = (raw or "").strip().translate(SMALL_CAPS_MAP)
    s = s.replace("[", "(").replace("]", ")")
    return s


def format_gloss_md(num: str, ex: str, tokens: list[dict], ft: str) -> str:
    gla = " ".join(t["gla"].strip() for t in tokens)
    glb = " ".join(t["glb"].strip() for t in tokens)
    glc = " ".join(f"[{t['glc'].strip().replace('[', '(').replace(']', ')')}]" for t in tokens)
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
    """Longest-match Tangut word segmenter + GX2024.11 & Chinese gloss lookup."""
    conn_t = sqlite3.connect(TGT_DB)
    char_cn = {
        ch: (cn or "").split("；")[0].split("、")[0].strip()[:14]
        for ch, cn in conn_t.execute("SELECT character, explanationCN FROM CHARACTER_DATA")
    }
    word_cn = {
        w: (cn or "").split("；")[0].strip()[:18]
        for w, cn in conn_t.execute("SELECT word, explanationCN FROM WORD_DATA")
        if cn
    }
    conn_t.close()

    han_db = lib_dir / "tangut_dict_text.sqlite"
    if han_db.exists():
        conn_h = sqlite3.connect(han_db)
        try:
            for hw, gs, ct in conn_h.execute(
                "SELECT headword, gloss_summary, chinese_trans FROM han_entries"
            ):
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
        finally:
            conn_h.close()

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
        toks: list[dict] = []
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
                glc = normalize_leipzig_tag(word_cn[matched]) or "—"
                toks.append({"gla": matched, "glb": glb, "glc": glc})
                i += len(matched)
            else:
                ch = clean[i]
                glb = pron_map.get(ch, "?")
                glc = gram_map.get(ch) or normalize_leipzig_tag(char_cn.get(ch, "")) or "—"
                toks.append({"gla": ch, "glb": glb, "glc": glc})
                i += 1
        return toks

    return segment, char_cn


def split_clauses(text: str) -> list[str]:
    """Split a long Tangut paragraph into clean sentence/clause units on punctuation."""
    t = re.sub(r"\s+", "", text.strip())
    if not t:
        return []
    parts = re.split(r"(?<=[。？！；])", t)
    out = [p.strip() for p in parts if p.strip() and only_tangut(p)]
    return out


def build_entry(
    *,
    key: str,
    source_doc: str,
    status: str,
    engine: str,
    num: str,
    ex: str,
    tokens: list[dict],
    ft: str,
    ts: str,
    reviewer_note: str,
    parallels: list[dict] | None = None,
) -> dict:
    md = format_gloss_md(num, ex, tokens, ft)
    entry: dict = {
        "key": key,
        "lang": "tangut",
        "sourceDoc": source_doc,
        "status": status,
        "engine": engine,
        "reviewerNote": reviewer_note,
        "textSnippet": ex[:120],
        "markdown": md,
        "sentences": [{"num": num, "ex": ex, "tokens": tokens, "ft": ft}],
        "detectedScript": "tangut",
        "createdAt": ts,
        "updatedAt": ts,
    }
    if parallels:
        entry["parallels"] = parallels
    return entry


def parse_leilin(
    src_dir: Path, pron_map: dict[str, str], char_cn: dict[str, str], base_ts: dt.datetime
) -> list[dict]:
    csv_path = src_dir / "类林_lèi lín.csv"
    lines_order: list[str] = []
    by_line: dict[str, list[dict]] = {}
    with csv_path.open("r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            ch = (r.get("character") or "").strip()
            pg = (r.get("page number") or "").strip()
            if not ch or not pg:
                continue
            if pg not in by_line:
                lines_order.append(pg)
                by_line[pg] = []
            by_line[pg].append(r)

    entries: list[dict] = []
    for idx, pg in enumerate(lines_order):
        rows = by_line[pg]
        ex = "".join(r["character"].strip() for r in rows)
        if not only_tangut(ex):
            continue
        tokens: list[dict] = []
        gloss_parts: list[str] = []
        for r in rows:
            ch = r["character"].strip()
            glb = pron_map.get(ch) or (r.get("GX") or "").strip() or (r.get("GHC") or "").strip() or "?"
            raw_m = normalize_leipzig_tag(r.get("meaning") or "")
            glc = raw_m or char_cn.get(ch) or "—"
            tokens.append({"gla": ch, "glb": glb, "glc": glc})
            gloss_parts.append(glc)

        num = f"類林 {pg}"
        ft = f"《類林》（俄藏11 · {pg}）逐字釋讀：{' '.join(gloss_parts)}"
        ts = (base_ts - dt.timedelta(seconds=idx)).isoformat().replace("+00:00", "Z")
        entries.append(
            build_entry(
                key=make_key("leilin", f"{idx}:{pg}"),
                source_doc=SRC_LEILIN,
                status="imported",
                engine="leilin-database-import",
                num=num,
                ex=ex,
                tokens=tokens,
                ft=ft,
                ts=ts,
                reviewer_note=(
                    f"底本：tinbreaker/tangut-text（整理自向柏霖 Guillaume Jacques《Leilin database》，"
                    f"對應《俄藏黑水城文獻 11》行號 {pg}，共 {len(tokens)} 字）。"
                ),
            )
        )
    return entries


def parse_dragon_king(src_dir: Path, segment, base_ts: dt.datetime) -> list[dict]:
    md_path = src_dir / "Question asked by the Dragon King of the Sea Sāgara-nāgarāja-paripṛcchā [T599].md"
    raw_lines = [ln.strip() for ln in md_path.read_text("utf-8").splitlines() if ln.strip()]
    pairs: list[tuple[str, str]] = []
    i = 0
    while i < len(raw_lines):
        ln = raw_lines[i]
        # Special inline pair: "𘌽𗍊𗔘𗧓：如是我聞："
        if "：" in ln and only_tangut(ln) and re.search(r"[\u4e00-\u9fff]", ln):
            idx_colon = ln.index("：")
            tg = ln[: idx_colon + 1].strip()
            zh = ln[idx_colon + 1 :].strip()
            pairs.append((tg, zh))
            i += 1
            continue
        if only_tangut(ln) and i + 1 < len(raw_lines) and not only_tangut(raw_lines[i + 1]):
            pairs.append((ln, raw_lines[i + 1]))
            i += 2
            continue
        i += 1

    entries: list[dict] = []
    for idx, (tg, zh) in enumerate(pairs, 1):
        toks = segment(tg)
        if not toks:
            continue
        num = f"海龍王經 第 {idx} 句"
        ts = (base_ts - dt.timedelta(seconds=idx)).isoformat().replace("+00:00", "Z")
        entries.append(
            build_entry(
                key=make_key("dragon-king", f"{idx}:{only_tangut(tg)[:12]}"),
                source_doc=SRC_DRAGON_KING,
                status="imported",
                engine="babelstone-tinbreaker-import",
                num=num,
                ex=tg,
                tokens=toks,
                ft=zh,
                ts=ts,
                reviewer_note="底本：tinbreaker/tangut-text（據 Andrew West / BabelStone《佛為海龍王說法印經》T599 夏漢對照校錄本）。",
                parallels=[
                    {
                        "lang": "chinese",
                        "label": "漢文對照（T599《佛為海龍王說法印經》）",
                        "text": zh,
                    }
                ],
            )
        )
    return entries


def parse_lotus_heart(
    path: Path, prefix: str, source_doc: str, label_prefix: str, note: str, segment, base_ts: dt.datetime
) -> list[dict]:
    raw_lines = [ln.strip() for ln in path.read_text("utf-8").splitlines() if ln.strip()]
    clauses: list[str] = []
    for ln in raw_lines:
        clauses.extend(split_clauses(ln))

    entries: list[dict] = []
    for idx, cl in enumerate(clauses, 1):
        toks = segment(cl)
        if not toks:
            continue
        num = f"{label_prefix} 第 {idx} 句"
        ft = f"【{label_prefix}】{' '.join(t['glc'] for t in toks[:14])}"
        ts = (base_ts - dt.timedelta(seconds=idx)).isoformat().replace("+00:00", "Z")
        entries.append(
            build_entry(
                key=make_key(prefix, f"{idx}:{only_tangut(cl)[:12]}"),
                source_doc=source_doc,
                status="draft",
                engine="tinbreaker-pregloss-draft",
                num=num,
                ex=cl,
                tokens=toks,
                ft=ft,
                ts=ts,
                reviewer_note=note,
            )
        )
    return entries


def parse_wanbingsan(src_dir: Path, segment, base_ts: dt.datetime) -> list[dict]:
    md_path = src_dir / "萬病散.md"
    raw_lines = [ln.strip() for ln in md_path.read_text("utf-8").splitlines() if ln.strip()]
    entries: list[dict] = []
    for idx, ln in enumerate(raw_lines, 1):
        clean_ex = re.sub(r"^-\s+", "", ln).strip()
        toks = segment(clean_ex)
        if not toks:
            continue
        num = f"萬病散 第 {idx} 行"
        ft = f"【山嘴溝醫方《萬病散》】{' '.join(t['glc'] for t in toks)}"
        ts = (base_ts - dt.timedelta(seconds=idx)).isoformat().replace("+00:00", "Z")
        entries.append(
            build_entry(
                key=make_key("wanbingsan", f"{idx}:{only_tangut(clean_ex)[:12]}"),
                source_doc=SRC_WANBINGSAN,
                status="draft",
                engine="tinbreaker-pregloss-draft",
                num=num,
                ex=clean_ex,
                tokens=toks,
                ft=ft,
                ts=ts,
                reviewer_note="底本：tinbreaker/tangut-text（據 Andrew West / BabelStone 山嘴溝石窟西夏文醫方《萬病散》錄文）。",
            )
        )
    return entries


def parse_suijin_tb(src_dir: Path, segment, base_ts: dt.datetime) -> list[dict]:
    txt_path = src_dir / "新集碎金置掌文_xīn jí suì jīn zhì zhǎng wén.txt"
    raw_lines = [ln.strip() for ln in txt_path.read_text("utf-8").splitlines() if ln.strip()]
    entries: list[dict] = []
    for idx, ln in enumerate(raw_lines, 1):
        # Replace `@` structural separators with full-width ideographic space for readability
        ex = re.sub(r"@+", "　", ln).strip()
        toks = segment(ex)
        if not toks:
            continue
        if idx == 1:
            num = "新集碎金 序題"
        elif idx == 2:
            num = "新集碎金 序文"
        elif idx == 3:
            num = "新集碎金 正文題"
        elif idx <= 103:
            num = f"新集碎金 第 {idx - 3} 聯"
        elif idx == 104:
            num = "新集碎金 尾題"
        else:
            num = "新集碎金 題記"
        ft = f"【《新集碎金置掌文》tinbreaker 校錄本】{' '.join(t['glc'] for t in toks[:14])}"
        ts = (base_ts - dt.timedelta(seconds=idx)).isoformat().replace("+00:00", "Z")
        entries.append(
            build_entry(
                key=make_key("suijin-tb", f"{idx}:{only_tangut(ex)[:12]}"),
                source_doc=SRC_SUIJIN_TB,
                status="draft",
                engine="tinbreaker-pregloss-draft",
                num=num,
                ex=ex,
                tokens=toks,
                ft=ft,
                ts=ts,
                reviewer_note="底本：tinbreaker/tangut-text（參考小高裕次《西夏文『新集金砕掌置文』の研究 1~6》及聶鴻音・史金波《西夏文本〈碎金〉研究》，由 tinbreaker 錄入）。",
            )
        )
    return entries


def main() -> None:
    src_dir = DEFAULT_SRC_DIR
    if not src_dir.exists():
        sys.exit(f"tinbreaker/tangut-text not found at {src_dir}")

    data_dir = load_data_dir()
    pron_map = load_pron_map()
    segment, char_cn = build_lexicon_segmenter(data_dir, pron_map)

    base_ts = dt.datetime(2026, 12, 21, 21, 30, 0, tzinfo=dt.timezone.utc)

    dragon_entries = parse_dragon_king(src_dir, segment, base_ts)
    lotus_ru_entries = parse_lotus_heart(
        src_dir / "《妙法莲华心经》Инв.№4072.md",
        "lotus-ru",
        SRC_LOTUS_RU,
        "俄藏4072 妙法蓮華心經",
        "底本：tinbreaker/tangut-text（據孫伯君〈西夏文《妙法蓮華心經》考釋〉俄藏 Инв.№4072 錄文）。",
        segment,
        base_ts - dt.timedelta(minutes=1),
    )
    lotus_tenri_entries = parse_lotus_heart(
        src_dir / "《妙法莲华心经》天理大学藏残片_编号26-16.md",
        "lotus-tenri",
        SRC_LOTUS_TENRI,
        "天理26-16 妙法蓮華心經",
        "底本：tinbreaker/tangut-text（據孫伯君〈西夏文《妙法蓮華心經》考釋〉天理大學藏殘片 26-16 錄文）。",
        segment,
        base_ts - dt.timedelta(minutes=2),
    )
    lotus_uk_entries = parse_lotus_heart(
        src_dir / "《妙法莲华心经》英藏No.3862.md",
        "lotus-uk",
        SRC_LOTUS_UK,
        "英藏3862 妙法蓮華心經",
        "底本：tinbreaker/tangut-text（據孫伯君〈西夏文《妙法蓮華心經》考釋〉英藏 No.3862 錄文）。",
        segment,
        base_ts - dt.timedelta(minutes=3),
    )
    wanbingsan_entries = parse_wanbingsan(src_dir, segment, base_ts - dt.timedelta(minutes=4))
    suijin_tb_entries = parse_suijin_tb(src_dir, segment, base_ts - dt.timedelta(minutes=5))
    leilin_entries = parse_leilin(src_dir, pron_map, char_cn, base_ts - dt.timedelta(minutes=10))

    all_new_list = (
        dragon_entries
        + lotus_ru_entries
        + lotus_tenri_entries
        + lotus_uk_entries
        + wanbingsan_entries
        + suijin_tb_entries
        + leilin_entries
    )
    all_new_map = {e["key"]: e for e in all_new_list}

    # 1. Atomically upsert into local Vyutpatti-Library/gloss_cache.json
    gloss_cache_path = data_dir / "gloss_cache.json"
    existing = json.loads(gloss_cache_path.read_text("utf-8")) if gloss_cache_path.exists() else {}
    for k in [
        k for k, v in existing.items()
        if isinstance(v, dict) and v.get("sourceDoc") in ALL_TINBREAKER_SOURCES
    ]:
        del existing[k]
    existing.update(all_new_map)

    tmp_gc = gloss_cache_path.with_suffix(f".json.tmp.{os.getpid()}")
    tmp_gc.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_gc, gloss_cache_path)

    # 2. Export starter-data JSON (compact) so fresh clones / friends also get the entire tinbreaker corpus!
    starter_path = REPO / "server/philology/starter-data/tinbreaker_tangut_text_corpus.json"
    starter_path.write_text(
        json.dumps(all_new_map, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # 3. Export compact online webdata JSON for GitHub Pages Corpus view
    web_groups = [
        ("dragon_king", "《佛為海龍王說法印經》T599", "Sāgara-nāgarāja-paripṛcchā (T599)", dragon_entries),
        ("leilin", "《類林》（俄藏11 · 向柏霖庫）", "Leilin (Russian Khara-Khoto Vol. 11 · Jacques DB)", leilin_entries),
        ("lotus_ru", "《妙法蓮華心經》俄藏4072", "Lotus Heart Sūtra (Inv. 4072)", lotus_ru_entries),
        ("lotus_tenri", "《妙法蓮華心經》天理26-16", "Lotus Heart Sūtra (Tenri 26-16)", lotus_tenri_entries),
        ("lotus_uk", "《妙法蓮華心經》英藏3862", "Lotus Heart Sūtra (Or. 3862)", lotus_uk_entries),
        ("wanbingsan", "《萬病散》山嘴溝醫方", "Wanbingsan Medical Prescription", wanbingsan_entries),
        ("suijin_tb", "《新集碎金置掌文》（tinbreaker本）", "Suijin (tinbreaker transcription)", suijin_tb_entries),
    ]
    web_items = []
    web_sources = []
    for gid, label_zh, label_en, lst in web_groups:
        web_sources.append({"id": gid, "zh": label_zh, "en": label_en, "count": len(lst)})
        for e in lst:
            s = e["sentences"][0]
            item = {
                "g": gid,
                "n": s["num"],
                "ex": s["ex"],
                "t": [[tk["gla"], tk["glb"], tk["glc"]] for tk in s["tokens"]],
                "ft": s["ft"],
                "st": e["status"],
            }
            if e.get("parallels"):
                item["p"] = [[p["lang"], p["label"], p["text"]] for p in e["parallels"]]
            web_items.append(item)

    web_payload = {
        "title": "tinbreaker/tangut-text 西夏文開源語料庫",
        "titleEn": "tinbreaker/tangut-text Open Tangut Corpus",
        "repoUrl": "https://github.com/tinbreaker/tangut-text",
        "citation": "語料來源：tinbreaker/tangut-text（整理自向柏霖 Guillaume Jacques《Leilin database》、孫伯君、Andrew West / BabelStone、小高裕次、聶鴻音、史金波等學者公開成果）。",
        "citationEn": "Source: tinbreaker/tangut-text (compiling Guillaume Jacques's Leilin database, Sun Bojun, Andrew West / BabelStone, Odaka Yūji, Nie Hongyin & Shi Jinbo).",
        "sources": web_sources,
        "items": web_items,
    }
    web_path = REPO / "docs/webdata/tinbreaker_corpus.json"
    web_path.write_text(json.dumps(web_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(
        f"SUCCESS: Imported tinbreaker/tangut-text ({len(all_new_list)} entries total):\n"
        f"  - 《佛為海龍王說法印經》T599: {len(dragon_entries)}\n"
        f"  - 《妙法蓮華心經》俄藏4072: {len(lotus_ru_entries)}\n"
        f"  - 《妙法蓮華心經》天理26-16: {len(lotus_tenri_entries)}\n"
        f"  - 《妙法蓮華心經》英藏3862: {len(lotus_uk_entries)}\n"
        f"  - 《萬病散》: {len(wanbingsan_entries)}\n"
        f"  - 《新集碎金置掌文》(tinbreaker): {len(suijin_tb_entries)}\n"
        f"  - 《類林》(Leilin DB): {len(leilin_entries)}\n"
        f"Local gloss_cache.json total: {len(existing)}\n"
        f"Starter JSON size: {starter_path.stat().st_size:,} bytes\n"
        f"Web JSON size: {web_path.stat().st_size:,} bytes"
    )


if __name__ == "__main__":
    main()
