#!/usr/bin/env python3
"""
Ingest the user's trilingual critical edition of the Juyongguan Cloud Platform
East Wall Inscription (《居庸關雲台東壁〈造塔功德記〉》) into Vyutpatti:

1. Populates `Vyutpatti-Library/parallel_editions.json` with the complete
   Tangut–Tibetan–Chinese collated units + Tibetan East/West Wall Wylie &
   Röhrborn–Sertkaya Old Uyghur reference appendices.
2. Upserts all hand-verified Tangut and Classical Tibetan Leipzig glosses into
   `Vyutpatti-Library/gloss_cache.json` as `status: "verified"` gold entries,
   each carrying its aligned multi-lingual `parallels[]` witnesses (Chin / Tib / Tang)
   and comparative philological notes (`reviewerNote`).
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

SRC_DIR = Path(os.environ.get("JUYONGGUAN_SRC_DIR", "./juyongguan_sources"))
MAIN_MD = SRC_DIR / "《居庸關雲台東壁西夏文小字石刻〈造塔功德記〉》.md"
TIB_MD = SRC_DIR / "《居庸關雲台東壁藏文石刻〈造塔功德記〉》.md"
UIG_MD = SRC_DIR / "《居庸關雲台東壁回鶻語石刻〈造塔功德記〉》.md"

LIB_DIR = Path(os.environ.get("VYUTPATTI_DATA_DIR", "./data"))
CORPUS_PATH = LIB_DIR / "gloss_cache.json"
PARALLEL_PATH = LIB_DIR / "parallel_editions.json"

SOURCE_DOC_LABEL = "《居庸關雲台東壁〈造塔功德記〉》（夏・藏・漢三語勘同）"

GLOSS_BLOCK_RE = re.compile(r"```gloss\s*\n(.*?)```", re.S)


def parse_glc_tokens(line: str) -> List[str]:
    tokens: List[str] = []
    i = 0
    n = len(line)
    while i < n:
        while i < n and line[i].isspace():
            i += 1
        if i >= n:
            break
        if line[i] == "[":
            end = line.find("]", i + 1)
            if end != -1:
                tokens.append(line[i : end + 1])
                i = end + 1
                continue
        start = i
        while i < n and not line[i].isspace():
            i += 1
        tokens.append(line[start:i])
    return tokens


def parse_gloss_block(raw_inner: str) -> dict:
    lbl = ""
    num = ""
    ex = ""
    gla = ""
    glb = ""
    glc = ""
    ft = ""
    for raw_line in raw_inner.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith("\\lbl "):
            lbl = line[5:].strip()
        elif line.startswith("\\num "):
            num = line[5:].strip()
        elif line.startswith("\\ex "):
            ex = line[4:].strip()
        elif line.startswith("\\gla "):
            gla = line[5:].strip()
        elif line.startswith("\\glb "):
            glb = line[5:].strip()
        elif line.startswith("\\glc "):
            glc = line[5:].strip()
        elif line.startswith("\\ft "):
            ft = line[4:].strip()

    low_lbl = lbl.lower()
    if low_lbl.startswith("tang"):
        lang = "tangut"
        display_lbl = f"Tang {num}".strip() if num and " " not in lbl else lbl
    elif low_lbl.startswith("tib"):
        lang = "tibetan"
        display_lbl = lbl
    elif low_lbl.startswith("chin"):
        lang = "chinese"
        display_lbl = lbl
    elif low_lbl.startswith("skt") or low_lbl.startswith("sanskrit"):
        lang = "sanskrit"
        display_lbl = lbl
    else:
        lang = "other"
        display_lbl = lbl or "Witness"

    has_gloss = bool(gla and glb and glc)
    tokens = []
    if has_gloss:
        ta = gla.split()
        tb = glb.split()
        tc = parse_glc_tokens(glc)
        max_len = max(len(ta), len(tb), len(tc))
        for idx in range(max_len):
            tokens.append(
                {
                    "gla": ta[idx] if idx < len(ta) else "—",
                    "glb": tb[idx] if idx < len(tb) else "—",
                    "glc": tc[idx] if idx < len(tc) else "—",
                }
            )

    clean_block_lines = []
    if num:
        clean_block_lines.append(f"\\num {num}")
    if ex or gla:
        clean_block_lines.append(f"\\ex {ex or gla}")
    if gla:
        clean_block_lines.append(f"\\gla {gla}")
    if glb:
        clean_block_lines.append(f"\\glb {glb}")
    if glc:
        clean_block_lines.append(f"\\glc {glc}")
    if ft:
        clean_block_lines.append(f"\\ft {ft}")

    return {
        "lang": lang,
        "label": display_lbl,
        "num": num,
        "ex": ex or gla,
        "gla": gla,
        "glb": glb,
        "glc": glc,
        "ft": ft,
        "has_gloss": has_gloss,
        "tokens": tokens,
        "gloss_markdown": f"```gloss\n" + "\n".join(clean_block_lines) + "\n```" if has_gloss else None,
    }


def extract_notes(unit_text: str) -> List[str]:
    without_blocks = GLOSS_BLOCK_RE.sub("", unit_text)
    notes: List[str] = []
    for raw_line in without_blocks.splitlines():
        s = raw_line.strip()
        if not s:
            continue
        if s in ("註：", "註:", "科判（ས་བཅད་）", "正細書", "# 其餘的漢語", "# 其餘的藏語"):
            continue
        if re.fullmatch(r"[-—\s]+", s):
            continue
        notes.append(s)
    return notes


def parse_juyongguan_main(md_text: str) -> List[dict]:
    # Split into 3 named sections: 正文三語勘同, 其餘的漢語, 其餘的藏語
    idx_chin = md_text.find("# 其餘的漢語")
    idx_tib = md_text.find("# 其餘的藏語")

    sections: List[Tuple[str, str]] = []
    if idx_chin >= 0 and idx_tib >= 0:
        sections.append(("正文三語勘同（東壁正細書）", md_text[:idx_chin]))
        sections.append(("其餘的漢語銘文", md_text[idx_chin:idx_tib]))
        sections.append(("其餘的藏語銘文（含萊比錫標註）", md_text[idx_tib:]))
    else:
        sections.append(("正文三語勘同", md_text))

    units: List[dict] = []
    unit_idx = 0

    for sec_name, sec_body in sections:
        if sec_name.startswith("正文"):
            raw_chunks = re.split(r"\n\s*(?:- - -|---)\s*\n", sec_body)
        else:
            # In remaining sections, each ```gloss block is its own unit
            raw_chunks = [f"```gloss\n{m.group(1)}```" for m in GLOSS_BLOCK_RE.finditer(sec_body)]

        for chunk in raw_chunks:
            chunk = chunk.strip()
            if not chunk:
                continue
            matches = list(GLOSS_BLOCK_RE.finditer(chunk))
            if not matches:
                continue

            parsed_blocks = [parse_gloss_block(m.group(1)) for m in matches]
            # Filter out purely empty placeholder lines (e.g. `........`) only if no other witness exists
            witnesses = []
            langs_ordered = []
            for pb in parsed_blocks:
                if not pb["ex"].strip():
                    continue
                w = {
                    "lang": pb["lang"],
                    "label": pb["label"],
                    "text": pb["ex"],
                }
                if pb["gloss_markdown"]:
                    w["glossMarkdown"] = pb["gloss_markdown"]
                if pb["ft"]:
                    w["translation"] = pb["ft"]
                witnesses.append(w)
                if pb["lang"] not in langs_ordered:
                    langs_ordered.append(pb["lang"])

            if not witnesses:
                continue

            notes = extract_notes(chunk)
            unit_id = f"jyg_{unit_idx + 1:03d}"
            units.append(
                {
                    "id": unit_id,
                    "index": unit_idx,
                    "section": sec_name,
                    "witnesses": witnesses,
                    "notes": notes if notes else None,
                    "languages": langs_ordered,
                    "_parsed_blocks": parsed_blocks,
                }
            )
            unit_idx += 1

    return units


def make_corpus_key(lang: str, ex: str) -> str:
    return hashlib.md5(f"{lang}:{ex}".encode("utf-8")).hexdigest()[:24]


def main() -> None:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    main_text = MAIN_MD.read_text(encoding="utf-8")
    tib_appendix = TIB_MD.read_text(encoding="utf-8").strip() if TIB_MD.exists() else ""
    uig_appendix = UIG_MD.read_text(encoding="utf-8").strip() if UIG_MD.exists() else ""

    units = parse_juyongguan_main(main_text)

    # 1. Load & update gloss_cache.json with all verified Tangut & Tibetan Leipzig blocks + aligned parallels
    corpus: Dict[str, dict] = {}
    if CORPUS_PATH.exists():
        corpus = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))

    added_tangut = 0
    added_tibetan = 0
    with_parallels = 0

    for u in units:
        notes_str = "\n".join(u["notes"]) if u.get("notes") else None
        all_witnesses = u["witnesses"]

        for pb in u["_parsed_blocks"]:
            if not pb["has_gloss"]:
                continue
            lang = pb["lang"]
            if lang not in ("tangut", "tibetan"):
                continue

            ex = pb["ex"].strip()
            if not ex:
                continue

            key = make_corpus_key(lang, ex)
            # Attach all OTHER witnesses in the same alignment unit as structured parallels!
            parallels = [
                w
                for w in all_witnesses
                if not (w["lang"] == lang and w["text"].strip() == ex)
            ]

            existing = corpus.get(key)
            entry = {
                "key": key,
                "lang": lang,
                "sourceDoc": SOURCE_DOC_LABEL,
                "status": "verified",
                "engine": "user-critical-edition",
                "verifiedAt": now,
                "reviewerNote": notes_str or (existing.get("reviewerNote") if existing else None),
                "interpretations": existing.get("interpretations") if existing else None,
                "parallels": parallels if parallels else None,
                "textSnippet": ex[:120],
                "markdown": pb["gloss_markdown"],
                "sentences": [
                    {
                        "num": pb["num"] or pb["label"],
                        "ex": ex,
                        "tokens": pb["tokens"],
                        "ft": pb["ft"],
                    }
                ],
                "detectedScript": lang,
                "createdAt": (existing.get("createdAt") if existing else None) or now,
                "updatedAt": now,
            }
            # Clean None optional fields for tidy JSON
            entry = {k: v for k, v in entry.items() if v is not None}
            corpus[key] = entry

            if lang == "tangut":
                added_tangut += 1
            else:
                added_tibetan += 1
            if parallels:
                with_parallels += 1

    # Atomic write gloss_cache.json
    tmp_corpus = CORPUS_PATH.with_suffix(".json.tmp")
    tmp_corpus.write_text(json.dumps(corpus, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_corpus, CORPUS_PATH)

    # 2. Build & write parallel_editions.json
    clean_units = []
    collated_count = 0
    trilingual_count = 0
    for u in units:
        item = {
            "id": u["id"],
            "index": u["index"],
            "section": u["section"],
            "witnesses": u["witnesses"],
            "languages": u["languages"],
        }
        if u.get("notes"):
            item["notes"] = u["notes"]
        if len(u["languages"]) >= 2:
            collated_count += 1
        if len(u["languages"]) >= 3:
            trilingual_count += 1
        clean_units.append(item)

    appendices = []
    if tib_appendix:
        appendices.append(
            {
                "id": "jyg_tib_east_west_wylie",
                "title": "居庸關雲台東・西壁藏文石刻全錄（威利轉寫校勘本，參村田治郎 1957／長尾雅人）",
                "language": "tibetan",
                "citation": "村田治郎編著：《居庸關》（第一卷），京都：京都大學工學部，1957 年，pp. 231–242（結合拓片校訂）",
                "content": tib_appendix,
            }
        )
    if uig_appendix:
        appendices.append(
            {
                "id": "jyg_uig_roehrborn_1980",
                "title": "居庸關雲台回鶻語石刻〈造塔功德記〉德漢平行譯注（第 I–XXXI 頌與跋文）",
                "language": "uyghur",
                "citation": "Klaus Röhrborn & Osman Sertkaya, “Die alttürkische Inschrift am Tor-Stūpa von Chü-yung-kuan.” ZDMG 130, 1980, p. 326.",
                "content": uig_appendix,
            }
        )

    jyg_edition = {
        "id": "juyongguan_zaota_gongdeji",
        "title": "《居庸關雲台東壁〈造塔功德記〉》（夏・藏・漢・回鶻多語勘同本）",
        "subtitle": "Juyongguan Cloud Platform East Wall Inscription · Tangut–Tibetan–Chinese–Old Uyghur",
        "languages": ["tangut", "tibetan", "chinese", "uyghur"],
        "citation": "Xiajie Guo 校勘三語勘同本（西夏文小字、古典藏文、漢文平行對勘，附長尾雅人藏文校本與 Röhrborn–Sertkaya 1980 回鶻語譯注）",
        "description": "收錄元代居庸關雲台過街塔東壁〈造塔功德記〉西夏文小字、古典藏文與漢文逐句勘同本，含完整手工審定西夏語與藏語萊比錫逐詞標註、語法與佛教術語對勘按語，並附東西壁藏文全錄與回鶻文對譯。",
        "curator": "Xiajie Guo（個人審定本）",
        "updatedAt": now,
        "unitCount": len(clean_units),
        "collatedUnitCount": collated_count,
        "trilingualUnitCount": trilingual_count,
        "units": clean_units,
        "referenceAppendices": appendices,
    }

    existing_editions: List[dict] = []
    if PARALLEL_PATH.exists():
        try:
            raw = json.loads(PARALLEL_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                existing_editions = [e for e in raw if e.get("id") != jyg_edition["id"]]
        except Exception:
            existing_editions = []

    final_editions = [jyg_edition, *existing_editions]
    tmp_par = PARALLEL_PATH.with_suffix(".json.tmp")
    tmp_par.write_text(json.dumps(final_editions, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_par, PARALLEL_PATH)

    print(f"OK! Ingested Juyongguan trilingual edition:")
    print(f"  - Verified Tangut glosses upserted to gloss_cache.json: {added_tangut}")
    print(f"  - Verified Tibetan glosses upserted to gloss_cache.json: {added_tibetan}")
    print(f"  - Corpus entries carrying multi-lingual parallels[]: {with_parallels}")
    print(f"  - Total corpus entries now: {len(corpus)}")
    print(
        f"  - Parallel edition units: {len(clean_units)} "
        f"(collated 2+ langs: {collated_count}, trilingual 3 langs: {trilingual_count}, appendices: {len(appendices)})"
    )


if __name__ == "__main__":
    main()
