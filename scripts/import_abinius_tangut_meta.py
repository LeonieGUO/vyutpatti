#!/usr/bin/env python3
"""
Extract unique Tangut philological metadata from https://github.com/Abinius/Tangut (voue.cn)
that Vyutpatti did not previously contain:
  - 6-scholar reconstructions: GX, GHC, Kychanov 2006, Miyake 2019, Nishida 1966, Sofronov 1968
  - Cross-dictionary IDs: LFW, Kychanov 2006 (Kxxxx), Sofronov 1968 (Sxxxx), Nishida 1966, Han index
  - Classical rhyme-book positioning: New/Old Tongyin (新版/旧版同音), Tongyin group (同音),
    Wenhai (文海) + fanqie, Wenhai Baoyun (文海寶韻), Hebian (合編) + fanqie A/B
  - Syllable decomposition: Cp, Ci, Cm, V1, V2, Cf, Grade (等), Tense/Retroflex
  - Glyph & input codes: IDS structure, components, Cangjie code, N4522 stroke code, stroke count,
    and 4-system radicals (Unicode / Xia-Han / Kychanov / Han Xiaomang)
  - 251 supplementary Tangut compound words merged into tangut_words.json and tgt_data.db

Outputs:
  - docs/webdata/tangut_philology_ext.json.gz
  - client/public/webdata/tangut_philology_ext.json.gz
  - docs/webdata/tangut_words.json (updated with newly discovered compounds)
  - server/philology/data/tangut/tgt_data.db (updated WORD_DATA with newly discovered compounds)

Attribution: Copyright (c) 2026 Abin Cheung / voue.cn (Non-commercial academic use).
"""
from __future__ import annotations

import gzip
import json
import os
import sqlite3
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DEFAULT_SRC_DIR = Path(
    os.environ.get("ABINIUS_TANGUT_DIR", str(REPO / "tmp" / "Abinius-Tangut"))
)
PRON_TSV = REPO / "server/philology/data/tangut/pronunciation_20250507.tsv"
TGT_DB = REPO / "server/philology/data/tangut/tgt_data.db"
WEB_WORDS = REPO / "docs/webdata/tangut_words.json"


def clean(val) -> str:
    if val is None:
        return ""
    if isinstance(val, float):
        if val.is_integer():
            return str(int(val))
        return str(val)
    return str(val).strip()


def load_gx_map() -> dict[str, str]:
    pron: dict[str, str] = {}
    if not PRON_TSV.exists():
        return pron
    with PRON_TSV.open("r", encoding="utf-8") as f:
        f.readline()
        for line in f:
            cols = line.rstrip("\n").split("\t")
            if len(cols) >= 8:
                u = cols[1].strip()
                ch = chr(int(u[2:], 16)) if u.startswith("U+") else u
                pron[ch] = cols[7] or cols[6] or cols[5] or cols[2]
    return pron


def main() -> None:
    src_dir = DEFAULT_SRC_DIR
    detail_dir = src_dir / "detail"
    word_idx_path = src_dir / "index_shards" / "index_word.json"
    if not detail_dir.exists() or not word_idx_path.exists():
        sys.exit(f"Abinius/Tangut repo not found under {src_dir}")

    # 1. Build compact extended philological metadata map keyed by Tangut character
    chars_ext: dict[str, dict] = {}
    for fp in sorted(detail_dir.glob("*.json")):
        d = json.loads(fp.read_text("utf-8"))
        ch = clean(d.get("字"))
        if not ch:
            continue

        # 6-scholar reconstructions: [GX, GHC, Kychanov2006, Miyake2019, Nishida1966, Sofronov1968]
        recons = [
            clean(d.get("GX")),
            clean(d.get("GHC")),
            clean(d.get("Kychanov2006")),
            clean(d.get("Miyake2019")),
            clean(d.get("Nishida1966")),
            clean(d.get("Sofronov1968")),
        ]

        # Cross-dictionary IDs: [LFW, Kychanov2006_ID, Sofronov1968_ID, Nishida1966_ID, HanDictLoc]
        ids = [
            clean(d.get("LFW")) or (f"L{clean(d.get('No.'))}" if clean(d.get("No.")) else ""),
            clean(d.get("Kychanov 2006")) or (f"K{clean(d.get('夏俄英漢詞典序號'))}" if clean(d.get("夏俄英漢詞典序號")) else ""),
            clean(d.get("Sofronov 1968")) or (f"S{clean(d.get('Sofronov序號'))}" if clean(d.get("Sofronov序號")) else ""),
            clean(d.get("西田 1966")),
            clean(d.get("西夏文詞典")),
        ]

        # Rhyme books & fanqie:
        # [同音組, 新版同音, 舊版同音, 文海, 文海反切(上+下+注), 文海寶韻, 合編, 合編反切]
        wh_fq = "".join(
            p for p in [clean(d.get("文海 反切上字")), clean(d.get("文海 反切下字"))] if p
        )
        wh_fq_note = clean(d.get("文海 反切注"))
        if wh_fq and wh_fq_note:
            wh_fq = f"{wh_fq}({wh_fq_note})"

        hb_a = "".join(
            p for p in [clean(d.get("合編 反切A上字")), clean(d.get("合編 反切A下字"))] if p
        )
        hb_b = "".join(
            p for p in [clean(d.get("合編 反切B上字")), clean(d.get("合編 反切A下字.1"))] if p
        )
        hb_note = clean(d.get("合編 反切注"))
        hb_fq = " / ".join(p for p in [hb_a, hb_b] if p)
        if hb_fq and hb_note:
            hb_fq = f"{hb_fq}({hb_note})"

        ty_group = clean(d.get("同音"))
        if not ty_group and clean(d.get("TYA")) and clean(d.get("TYB")):
            ty_group = f"{clean(d.get('TYA'))}-{clean(d.get('TYB'))}"

        rhymes = [
            ty_group,
            clean(d.get("新版同音")),
            clean(d.get("旧版同音")),
            clean(d.get("文海")),
            wh_fq,
            clean(d.get("文海寶韻")),
            clean(d.get("合編")),
            hb_fq,
        ]

        # Syllable structure: [Cp, Ci, Cm, V1, V2, Cf, Grade, Tense/Retroflex, Tone, RhymeClass, Xiaoyun]
        syl = [
            clean(d.get("Cₚ")),
            clean(d.get("Cᵢ")),
            clean(d.get("Cₘ")),
            clean(d.get("V₁")),
            clean(d.get("V₂")),
            clean(d.get("Cf")),
            clean(d.get("等")),
            clean(d.get("[±紧 ±卷舌]")),
            clean(d.get("声调")) or clean(d.get("声調")),
            clean(d.get("韵类")) or clean(d.get("総合韻")),
            clean(d.get("小韵")),
        ]

        # Glyph & input codes: [IDS, Components, Cangjie, N4522StrokeCode, Strokes, FourCorner]
        glyph = [
            clean(d.get("结构")),
            clean(d.get("部件")),
            clean(d.get("仓颉码")),
            clean(d.get("N4522笔画码")),
            clean(d.get("笔画")),
            clean(d.get("四角号码")),
        ]

        # 4-system radicals: [Unicode, 夏漢字典, 夏俄英漢詞典, 西夏文詞典]
        rads = [
            clean(d.get("Unicode部首")),
            clean(d.get("夏漢字典部首")),
            clean(d.get("夏俄英漢詞典部首")),
            clean(d.get("西夏文詞典部首")),
        ]

        # Compact array format: [recons, ids, rhymes, syl, glyph, rads]
        chars_ext[ch] = [recons, ids, rhymes, syl, glyph, rads]

    payload = {
        "version": "2026.11.0",
        "source": "Abinius/Tangut (voue.cn · Copyright (c) 2026 Abin Cheung · Non-commercial academic attribution)",
        "sourceUrl": "https://voue.cn",
        "repoUrl": "https://github.com/Abinius/Tangut",
        "totalChars": len(chars_ext),
        "c": chars_ext,
    }

    raw_bytes = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gz_bytes = gzip.compress(raw_bytes, compresslevel=9)

    out_docs = REPO / "docs/webdata/tangut_philology_ext.json.gz"
    out_client = REPO / "client/public/webdata/tangut_philology_ext.json.gz"
    out_docs.parent.mkdir(parents=True, exist_ok=True)
    out_client.parent.mkdir(parents=True, exist_ok=True)
    out_docs.write_bytes(gz_bytes)
    out_client.write_bytes(gz_bytes)

    # 2. Merge supplementary compound words into docs/webdata/tangut_words.json and tgt_data.db
    gx_map = load_gx_map()
    iw = json.loads(word_idx_path.read_text("utf-8"))
    ab_words = iw.get("words") or []

    existing_web_words: list[list[str]] = json.loads(WEB_WORDS.read_text("utf-8"))
    existing_set = {row[0] for row in existing_web_words if row}

    added_web = 0
    new_db_rows: list[tuple[str, str, str, str, str]] = []
    for item in ab_words:
        w = clean(item.get("word"))
        if not w or w in existing_set:
            continue
        ghc = clean(item.get("gxc"))
        gx = ".".join(gx_map.get(c, "?") for c in w) if all(c in gx_map for c in w) else ghc
        cn = clean(item.get("gloss_cn"))
        en = clean(item.get("gloss_en"))
        existing_web_words.append([w, gx, ghc, en, cn])
        existing_set.add(w)
        new_db_rows.append((w, gx, ghc, en, cn))
        added_web += 1

    if added_web > 0:
        WEB_WORDS.write_text(
            json.dumps(existing_web_words, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    added_db = 0
    if TGT_DB.exists() and new_db_rows:
        conn = sqlite3.connect(TGT_DB)
        try:
            db_existing = {r[0] for r in conn.execute("SELECT word FROM WORD_DATA")}
            to_insert = [r for r in new_db_rows if r[0] not in db_existing]
            if to_insert:
                conn.executemany(
                    "INSERT INTO WORD_DATA (word, GX, GHC, explanationEN, explanationCN) VALUES (?, ?, ?, ?, ?)",
                    to_insert,
                )
                conn.commit()
                added_db = len(to_insert)
        finally:
            conn.close()

    print(
        f"SUCCESS: Exported {len(chars_ext):,} chars extended philology metadata -> "
        f"{out_docs.name} ({len(gz_bytes):,} bytes gzipped / {len(raw_bytes):,} bytes raw)\n"
        f"Merged {added_web} new compound words into docs/webdata/tangut_words.json (total: {len(existing_web_words):,})\n"
        f"Merged {added_db} new compound words into server/philology/data/tangut/tgt_data.db"
    )


if __name__ == "__main__":
    main()
