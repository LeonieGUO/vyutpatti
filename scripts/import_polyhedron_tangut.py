#!/usr/bin/env python3
"""
Import Yan Shi (嚴實 / polyhedron) Tangut pinyin & phonological reconstruction
(2026.11.12 clean table from https://www.ngiam.cn/tangut/tangut_phone20260416.html)
into:
  - docs/webdata/tangut_philology_ext.json.gz
  - client/public/webdata/tangut_philology_ext.json.gz

Schema extension (backwards-compatible):
  Each c[char] array has 7 sub-arrays:
    [0] recons: [gx, ghc, kyc, miyake, nishida, sof, polyIpa, polyPinyin]
    [1] ids:    [lfw, kycId, sofId, nisId, hanLoc]
    [2] rhymes: [tyGroup, newTy, oldTy, wh, whFq, whby, hb, hbFq]
    [3] syl:    [cp, ci, cm, v1, v2, cf, grade, tense, tone, rhymeCls, xiaoyun]
    [4] glyph:  [ids, comp, cangjie, n4522, strokes, four]
    [5] rads:   [radUnicode, radXiaHan, radKyc, radHan]
    [6] enMeta: [enMeaning, enKeyword, enPos, enPhonClass]
"""

from __future__ import annotations

import argparse
import gzip
import json
import pathlib
import urllib.parse
import urllib.request

REPO = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_URL = (
    "https://www.ngiam.cn/tangut/files/"
    + urllib.parse.quote("党項語字音表_poly20261112.txt")
)
SOURCE_LABEL = "嚴實 (polyhedron, ngiam.cn, 2026.11.12)"


def load_poly_tsv(input_path: pathlib.Path | None) -> dict[str, dict[str, str]]:
    if input_path and input_path.exists():
        raw_text = input_path.read_text(encoding="utf-8-sig")
    else:
        req = urllib.request.Request(
            DEFAULT_URL,
            headers={"User-Agent": "Mozilla/5.0 (Vyutpatti Philology Importer)"},
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw_text = resp.read().decode("utf-8-sig")

    records: dict[str, dict[str, str]] = {}
    lines = raw_text.splitlines()
    for line in lines[1:]:
        cols = line.split("\t")
        if not cols:
            continue
        ch = cols[0].strip()
        if not ch:
            continue
        rad = cols[1].strip() if len(cols) > 1 else ""
        poly_four = cols[2].strip() if len(cols) > 2 else ""
        lfw_raw = cols[3].strip() if len(cols) > 3 else ""
        py = cols[5].strip() if len(cols) > 5 else ""
        ipa = cols[6].strip() if len(cols) > 6 else ""
        initial = cols[7].strip() if len(cols) > 7 else ""
        rhyme = cols[8].strip() if len(cols) > 8 else ""
        tone = cols[9].strip() if len(cols) > 9 else ""

        if not ipa and not py:
            continue

        prev = records.get(ch)
        if prev:
            # Merge distinct alternative readings if any ever occur
            if ipa and ipa not in prev["ipa"].split(" / "):
                prev["ipa"] = f"{prev['ipa']} / {ipa}" if prev["ipa"] else ipa
            if py and py not in prev["py"].split(" / "):
                prev["py"] = f"{prev['py']} / {py}" if prev["py"] else py
            continue

        lfw = ""
        if lfw_raw and lfw_raw != "-" and lfw_raw.isdigit():
            lfw = f"L{int(lfw_raw):04d}"

        records[ch] = {
            "ipa": ipa,
            "py": py,
            "rad": rad,
            "four": poly_four,
            "lfw": lfw,
            "initial": initial,
            "rhyme": rhyme,
            "tone": tone,
        }
    return records


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Merge Yan Shi (polyhedron) Tangut reconstructions into tangut_philology_ext.json.gz"
    )
    parser.add_argument(
        "--input",
        type=pathlib.Path,
        default=None,
        help="Optional local path to 党項語字音表_poly20261112.txt",
    )
    args = parser.parse_args()

    poly = load_poly_tsv(args.input)
    print(f"Loaded {len(poly)} characters with Yan Shi (polyhedron) IPA/pinyin.")

    docs_path = REPO / "docs" / "webdata" / "tangut_philology_ext.json.gz"
    client_path = REPO / "client" / "public" / "webdata" / "tangut_philology_ext.json.gz"

    with gzip.open(docs_path, "rb") as f:
        ext = json.loads(f.read().decode("utf-8"))

    c_map: dict[str, list[list[str]]] = ext.setdefault("c", {})
    updated_existing = 0
    added_new = 0

    for ch, rec in poly.items():
        if ch in c_map:
            arr = c_map[ch]
            recons = list(arr[0]) if arr and isinstance(arr[0], list) else [""] * 6
            while len(recons) < 6:
                recons.append("")
            recons = recons[:6] + [rec["ipa"], rec["py"]]
            arr[0] = recons
            updated_existing += 1
        else:
            # New Unicode Tangut character present in Yan Shi's table
            c_map[ch] = [
                ["", "", "", "", "", "", rec["ipa"], rec["py"]],
                [rec["lfw"], "", "", "", ""],
                ["", "", "", "", "", "", "", ""],
                ["", rec["initial"], "", "", "", "", "", "", rec["tone"], rec["rhyme"], ""],
                ["", "", "", "", "", rec["four"]],
                [rec["rad"], "", "", ""],
                [],
            ]
            added_new += 1

    # Ensure every entry has consistent metadata
    ext["totalChars"] = len(c_map)
    ext["version"] = "2026.12.25"
    sources = list(ext.get("sources") or [])
    if SOURCE_LABEL not in sources:
        sources.append(SOURCE_LABEL)
    ext["sources"] = sources

    payload = json.dumps(ext, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    for out_path in (docs_path, client_path):
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(out_path, "wb", compresslevel=9) as f:
            f.write(payload)
        print(f"Wrote {out_path.relative_to(REPO)} ({out_path.stat().st_size:,} bytes)")

    print(
        f"Done: updated {updated_existing} existing chars, added {added_new} new chars, "
        f"totalChars={ext['totalChars']}."
    )


if __name__ == "__main__":
    main()
