#!/usr/bin/env python3
"""
Build compact Wenhai (《文海》 / Sea of Writing) lookup & rhyme index JSON
from BabelStone's WenhaiLookup.js and WenhaiUnicode.html.

Outputs identical JSON to:
  - client/public/webdata/wenhai_index.json  (local Vyutpatti app & Cloud Run)
  - docs/webdata/wenhai_index.json           (online GitHub Pages web app)

Attribution:
  Index data & facsimile alignment by Andrew West (BabelStone):
    https://www.babelstone.co.uk/Tangut/Wenhai.html
    https://www.babelstone.co.uk/Tangut/WenhaiLookup.html
  Based on Shi Jinbo, Bai Bin & Huang Zhenhua (史金波、白濱、黃振華),
  《文海研究》(Wenhai Yanjiu), Beijing: China Social Sciences Press, 1983.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SCRATCH = Path(
    "/Users/guoxiajie/.gemini/antigravity/brain/267050a9-a235-4136-95b4-29d2136cdc6b/scratch/wenhai"
)

INITIAL_LABELS = {
    "IV": ("舌上音", "upper tongue"),
    "V": ("牙音", "ga-like velars"),
    "VI": ("齒頭音", "tooth tip dental affricates and fricatives"),
    "VII": ("正齒音", "true tooth palatal affricates and fricatives"),
    "VIII": ("喉音", "laryngeals"),
    "IX": ("來日舌齒音", "flowing air resonants"),
}


def page_index_to_code(vol: str, page_index: int) -> str:
    folio = (page_index + 1) // 2
    half = 1 if (page_index % 2 == 1) else 2
    return f"{vol}{folio:02d}.{half}"


def ref_to_page_index(ref: str) -> int:
    folio = int(ref[1:3])
    half = int(ref[4])
    return folio * 2 - (1 if half == 1 else 0)


def does_page_exist(vol: str, page_index: int) -> bool:
    if vol == "L":
        return (8 <= page_index <= 89) or (94 <= page_index <= 185)
    if vol == "M":
        return (
            (3 <= page_index <= 15)
            or (17 <= page_index <= 23)
            or (26 <= page_index <= 31)
            or (34 <= page_index <= 41)
            or (page_index == 43)
        )
    return False


def main() -> None:
    src_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SCRATCH
    js_path = src_dir / "WenhaiLookup.js"
    html_path = src_dir / "WenhaiUnicode.html"

    js = js_path.read_text(encoding="utf-8")
    html = html_path.read_text(encoding="utf-8")

    # 1. Parse L2008 table
    l2008: dict[int, tuple[str, str]] = {}
    for m in re.finditer(r'L2008\[(\d+)\]\s*=\s*\[\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\]', js):
        l2008[int(m.group(1))] = (m.group(2).strip().upper(), m.group(3).strip())

    # 2. Parse RhymeClass[1..97]
    rhyme_starts: dict[int, tuple[int, int, int]] = {}
    for m in re.finditer(r'RhymeClass\[(\d+)\]\s*=\s*\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]', js):
        rhyme_starts[int(m.group(1))] = (int(m.group(2)), int(m.group(3)), int(m.group(4)))
    assert len(rhyme_starts) == 97, f"Expected 97 rhymes, got {len(rhyme_starts)}"

    # 3. Parse InitialClass[0..10]
    initial_starts: list[tuple[int, int, int, int, str]] = []
    for m in re.finditer(
        r'InitialClass\[(\d+)\]\s*=\s*\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]+)"\s*\]',
        js,
    ):
        initial_starts.append(
            (int(m.group(2)), int(m.group(3)), int(m.group(4)), int(m.group(5)), m.group(6))
        )
    assert len(initial_starts) == 11, f"Expected 11 mixed classes, got {len(initial_starts)}"

    # 4. Parse Ping_01..Ping_97 headwords & notes from WenhaiUnicode.html
    rhyme_heads: dict[int, tuple[str, str]] = {}
    for m in re.finditer(r'<h3 id="Ping_(\d+)">(.*?)</h3>', html):
        num = int(m.group(1))
        inner = m.group(2)
        gm = re.search(r'<span[^>]*>(.*?)</span>', inner)
        headword = gm.group(1).strip() if gm else ""
        note_m = re.search(r'\(([^)]+)\)', inner)
        note = note_m.group(1).strip() if note_m else ""
        rhyme_heads[num] = (headword, note)
    assert len(rhyme_heads) == 97, f"Expected 97 HTML rhyme heads, got {len(rhyme_heads)}"

    def classify_ref(ref: str) -> str:
        vol = ref[0]
        pidx = ref_to_page_index(ref)
        col = int(ref[5])
        pos = int(ref[6])
        if vol == "L":
            rhyme = 0
            for i in range(1, 98):
                rp, rc, rpos = rhyme_starts[i]
                if (pidx, col, pos) >= (rp, rc, rpos):
                    rhyme = i
            return f"Ping_{rhyme:02d}"
        else:
            tone = 1
            initial = "IV"
            for ip, ic, ipos, itone, iinit in initial_starts:
                if (pidx, col, pos) >= (ip, ic, ipos):
                    tone = itone
                    initial = iinit
            tone_key = "Ping" if tone == 1 else "Shang"
            return f"Za_{tone_key}_{initial}"

    # 5. Build entries array (sorted by canonical Wenhai order: L then M, folio, half, col, pos)
    alt_l5528_ref = l2008[0][1]  # "L84.232"
    entries: list[list] = []
    section_counts: dict[str, int] = {}

    for lfw in range(1, 6075):
        if lfw not in l2008:
            continue
        hex4, ref = l2008[lfw]
        if not ref or not hex4:
            continue
        codepoint = int("1" + hex4, 16)
        ch = chr(codepoint)
        sec_id = classify_ref(ref)
        section_counts[sec_id] = section_counts.get(sec_id, 0) + 1
        if lfw == 5528 and alt_l5528_ref:
            alt_sec = classify_ref(alt_l5528_ref)
            section_counts[alt_sec] = section_counts.get(alt_sec, 0) + 1
            entries.append([ch, lfw, ref, sec_id, alt_l5528_ref, alt_sec])
        else:
            entries.append([ch, lfw, ref, sec_id])

    def entry_sort_key(item: list) -> tuple:
        ref = item[2]
        return (0 if ref[0] == "L" else 1, ref_to_page_index(ref), int(ref[5]), int(ref[6]), item[1])

    entries.sort(key=entry_sort_key)

    # 6. Build rhymes metadata
    rhymes = []
    for num in range(1, 98):
        pidx, col, pos = rhyme_starts[num]
        headword, note = rhyme_heads[num]
        sec_id = f"Ping_{num:02d}"
        rhymes.append(
            {
                "id": sec_id,
                "num": num,
                "headword": headword,
                "startPage": page_index_to_code("L", pidx),
                "startCol": col,
                "startPos": pos,
                "startRef": f"{page_index_to_code('L', pidx)}{col}{pos}",
                "note": note,
                "count": section_counts.get(sec_id, 0),
            }
        )

    # 7. Build mixed categories metadata
    mixed = []
    for ip, ic, ipos, itone, iinit in initial_starts:
        tone_key = "Ping" if itone == 1 else "Shang"
        sec_id = f"Za_{tone_key}_{iinit}"
        zh_name, en_name = INITIAL_LABELS[iinit]
        mixed.append(
            {
                "id": sec_id,
                "tone": itone,
                "toneZh": "平聲" if itone == 1 else "上聲",
                "toneEn": "Level Tone" if itone == 1 else "Rising Tone",
                "initial": iinit,
                "nameZh": zh_name,
                "nameEn": en_name,
                "startPage": page_index_to_code("M", ip),
                "startCol": ic,
                "startPos": ipos,
                "startRef": f"{page_index_to_code('M', ip)}{ic}{ipos}",
                "count": section_counts.get(sec_id, 0),
            }
        )

    # 8. Build ordered list of extant pages
    pages: list[str] = []
    for pidx in range(1, 200):
        if does_page_exist("L", pidx):
            pages.append(page_index_to_code("L", pidx))
    for pidx in range(1, 50):
        if does_page_exist("M", pidx):
            pages.append(page_index_to_code("M", pidx))

    payload = {
        "meta": {
            "title": "《文海》（𘝞𗗚 · Sea of Writing）",
            "entryCount": len(entries),
            "folioCount": len(pages),
            "levelFolioCount": sum(1 for p in pages if p.startswith("L")),
            "mixedFolioCount": sum(1 for p in pages if p.startswith("M")),
            "levelRhymeCount": len(rhymes),
            "mixedClassCount": len(mixed),
            "imageBaseUrl": "https://www.babelstone.co.uk/Tangut/Wenhai/",
            "sourceUrl": "https://www.babelstone.co.uk/Tangut/Wenhai.html",
            "lookupUrl": "https://www.babelstone.co.uk/Tangut/WenhaiLookup.html",
            "attribution": "Index & woodblock facsimile alignment by Andrew West (BabelStone), based on Shi Jinbo, Bai Bin & Huang Zhenhua, 《文海研究》 (Beijing, 1983).",
        },
        "rhymes": rhymes,
        "mixed": mixed,
        "pages": pages,
        "entries": entries,
    }

    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    out_targets = [
        ROOT / "client" / "public" / "webdata" / "wenhai_index.json",
        ROOT / "docs" / "webdata" / "wenhai_index.json",
    ]
    for target in out_targets:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(serialized, encoding="utf-8")
        print(f"Wrote {target} ({len(serialized):,} bytes)")

    print(
        f"Summary: {len(entries)} entries, {len(rhymes)} level rhymes, "
        f"{len(mixed)} mixed classes, {len(pages)} extant folios "
        f"(L={payload['meta']['levelFolioCount']}, M={payload['meta']['mixedFolioCount']})"
    )


if __name__ == "__main__":
    main()
