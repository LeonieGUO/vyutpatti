#!/usr/bin/env python3
"""
Build unified multi-catalog Tangut manuscript database for Vyutpatti:
  1. Preserves & cross-enriches Zhang Enfu (張恩輔) 2024 《存世西夏及黑水城文獻總目録》 (19,974 rows)
  2. Integrates Gorbacheva & Kyčanov 1963 《西夏文寫本與刊本》 (405 rows)
  3. Integrates Nishida Tatsuo 1977 《西夏譯佛典目錄》 (314 rows)
  4. Integrates Kyčanov 1999 《西夏文佛典目錄》 書目總表 (370 rows, enriched w/ 26 sections, Sanskrit, Tibetan, Plates & Notes)
  5. Integrates Kyčanov 1999 《西夏文佛典目錄》 細目＋附錄 (768 physical entries + 30 Appendix = 798 rows)
  6. Integrates Eric Grinstead 1971 《The Tangut Tripiṭaka》 Vols. 1-9 (185 rows)
  7. Preserves / integrates Hui Hong & Duan Yuquan 2015 《西夏文獻解題目錄》 (732 rows)
  8. Integrates Andrew West (BabelStone) full rowspan-expanded IOM Pressmarks (471 rows),
     IOM Inv. Nos (4,097 rows), Tangut Titles Index (491 rows), and British Library EAP140 (213 rows).

Writes:
  - Local SQLite: <Vyutpatti-Library>/tangut_catalog_2024.sqlite (idempotent & backward-compatible)
  - Online compact gzipped supplementary catalog: docs/webdata/tangut_catalog_extra.json.gz
"""

import gzip
import json
import os
import re
import shutil
import sqlite3
from datetime import datetime, timezone

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB_DIR = os.environ.get("VYUTPATTI_LIBRARY_DIR", os.path.join(REPO, "data"))
SQLITE_PATH = os.environ.get("VYUTPATTI_CATALOG_SQLITE", os.path.join(LIB_DIR, "tangut_catalog_2024.sqlite"))
PARSED_DIR = os.environ.get("VYUTPATTI_PARSED_CATALOG_DIR", os.path.join(REPO, "tmp_parsed_catalogs"))
ONLINE_EXTRA_GZ = os.path.join(REPO, "docs/webdata/tangut_catalog_extra.json.gz")

BS_BASE = "https://www.babelstone.co.uk/Tangut/"

CYR_TO_LAT = {
    "А": "A", "а": "a", "В": "B", "в": "b", "Е": "E", "е": "e",
    "К": "K", "к": "k", "М": "M", "м": "m", "Н": "H", "н": "h",
    "О": "O", "о": "o", "Р": "P", "р": "p", "С": "C", "с": "c",
    "Т": "T", "т": "t", "Х": "X", "х": "x", "Ф": "F", "ф": "f",
    "Д": "D", "д": "d", "И": "I", "и": "i", "Г": "G", "г": "g",
    "№": "No.", "Ⅰ": "I", "Ⅱ": "II", "Ⅲ": "III", "Ⅳ": "IV",
    "Ⅴ": "V", "Ⅵ": "VI", "Ⅶ": "VII", "Ⅷ": "VIII", "Ⅸ": "IX", "Ⅹ": "X",
}


def norm_search(raw: str) -> str:
    s = str(raw or "")
    s = re.sub(r"Инв\.?\s*(?:No\.?|№)?", "Inv.No.", s, flags=re.I)
    s = re.sub(r"(?:ТАНГ|Танг)\.?\s*", "Tang.", s, flags=re.I)
    s = s.replace("Дх", "Dx").replace("ТК", "TK").replace("ТФ", "TF")
    s = re.sub(r"Ф(?=\d)", "F", s)
    s = re.sub(r"В(?=\d)", "B", s)
    s = re.sub(r"А(?=\d)", "A", s)
    s = re.sub(r"Х(?=\d)", "X", s)
    out = "".join(CYR_TO_LAT.get(ch, ch) for ch in s)
    out = re.sub(r"\s+", " ", out).strip().lower()
    extras = []
    for m in re.finditer(r"tang\.?\s*(\d+)", out):
        n = m.group(1)
        extras.append(f"tang.{n} tang {n} tang{n}")
    for m in re.finditer(r"inv\.?\s*(?:no\.?)?\s*(\d+)", out):
        n = m.group(1)
        extras.append(f"inv.no.{n} inv.{n} inv {n} inv{n}")
    for m in re.finditer(r"nishida\s*(?:no\.?|#)?\s*0*(\d+)", out):
        n = m.group(1)
        extras.append(f"nishida {n} nishida {n.zfill(3)} 西田{n} 西田 {n}")
    for m in re.finditer(r"taish[oō]\s*(?:no\.?)?\s*0*(\d+)", out):
        n = m.group(1)
        extras.append(f"taisho {n} t{n.zfill(4)} t{n} 大正藏{n}")
    for m in re.finditer(r"toh\.?\s*0*(\d+)", out):
        n = m.group(1)
        extras.append(f"toh.{n} toh {n} d{n}")
    if extras:
        out = out + " " + " ".join(set(extras))
    return out


def extract_tang_nums(text: str) -> list[str]:
    """Extract numeric Tang pressmark keys from strings like 'Tang. 138, 139' or 'Tang. 83 (B)'."""
    if not text:
        return []
    return re.findall(r"\d+", text)


def expand_cat_no_range(text: str) -> list[int]:
    out = []
    for m in re.finditer(r"(\d+)(?:\s*[–\-]\s*(\d+))?", text or ""):
        lo = int(m.group(1))
        hi = int(m.group(2) or m.group(1))
        if hi >= lo and hi - lo < 200:
            out.extend(range(lo, hi + 1))
    return out


def load_existing_jieti2015(sqlite_path: str) -> list[dict]:
    """Preserve existing jieti2015 rows from SQLite when catalog_2015.json is not present."""
    if not os.path.exists(sqlite_path):
        return []
    conn = sqlite3.connect(sqlite_path)
    try:
        cols = {r[1] for r in conn.execute("PRAGMA table_info(catalog_entries)").fetchall()}
        if "catalog_source" not in cols:
            return []
        rows = conn.execute(
            """SELECT collection, section, call_number, title, tangut_title, volume_page,
                      catalog_page, pdf_page, cross_refs, description, external_url, idp_url, eap_url
               FROM catalog_entries
               WHERE catalog_source = 'jieti2015'
               ORDER BY id ASC"""
        ).fetchall()
        out = []
        for r in rows:
            out.append({
                "catalogSource": "jieti2015",
                "collection": r[0],
                "section": r[1],
                "callNumber": r[2],
                "title": r[3],
                "tangutTitle": r[4],
                "volumePage": r[5],
                "catalogPage": r[6],
                "pdfPage": r[7],
                "crossRefs": r[8],
                "description": r[9],
                "externalUrl": r[10],
                "idpUrl": r[11],
                "eapUrl": r[12],
            })
        return out
    finally:
        conn.close()


def main():
    full_path = os.path.join(PARSED_DIR, "babelstone_full.json")
    if not os.path.exists(full_path):
        raise FileNotFoundError(
            f"Missing {full_path}. Run `scripts/fetch_babelstone_catalogs.py` first."
        )
    bs = json.load(open(full_path, encoding="utf-8"))

    # Load optional full monograph PDF extractions (2015 full untruncated, 1963 Russian secular 1-60, 1999 Russian 1-768)
    cat2015_fresh = None
    for cand in ("catalog_2015_full.json", "catalog_2015.json"):
        p = os.path.join(PARSED_DIR, cand)
        if os.path.exists(p):
            raw_2015 = json.load(open(p, encoding="utf-8"))
            cat2015_fresh = [
                e for e in raw_2015
                if e.get("title") not in ("前 言", "凡 例", "索略语") and (e.get("desc") or e.get("holdings") or e.get("studies"))
            ]
            print(f"Loaded {len(cat2015_fresh)} full entries from {cand}")
            break

    g1963_ru = {}
    g1963_ru_path = os.path.join(PARSED_DIR, "gorbacheva1963_ru.json")
    if os.path.exists(g1963_ru_path):
        g1963_ru = json.load(open(g1963_ru_path, encoding="utf-8"))
        print(f"Loaded {len(g1963_ru)} Russian secular descriptions from gorbacheva1963_ru.json")

    k1999_ru = {}
    k1999_ru_path = os.path.join(PARSED_DIR, "kychanov1999_ru.json")
    if os.path.exists(k1999_ru_path):
        k1999_ru = json.load(open(k1999_ru_path, encoding="utf-8"))
        print(f"Loaded {len(k1999_ru)} Russian codicological entries from kychanov1999_ru.json")

    nishida_ja = {}
    for cand_p in (
        os.path.join(PARSED_DIR, "nishida1977_ja.json"),
        os.path.join(LIB_DIR, "nishida1977_ja_full.json"),
    ):
        if os.path.exists(cand_p):
            nishida_ja = json.load(open(cand_p, encoding="utf-8"))
            print(f"Loaded {len(nishida_ja)} Japanese full entries from {os.path.basename(cand_p)}")
            break

    # ==================== Build Cross-Reference Lookups ====================
    # 1. Inv.No -> concordance lookup from IOM_Inv_Nos
    inv_lookup = {}
    for row in bs["invNos"]:
        inv_key = re.sub(r"\s+", "", str(row["inv"])).lstrip("0") or "0"
        if inv_key not in inv_lookup:
            inv_lookup[inv_key] = row

    # 2. 1963 No -> Gorbacheva & Kyčanov 1963 row (covers Tang. 1-60 secular + 61-405!)
    cat1963_lookup = {}
    for row in bs["cat1963"]:
        m = re.search(r"\d+", str(row["no"]))
        if m:
            cat1963_lookup[m.group(0)] = row

    # 3. 1999 lookups by anchor / pressmark number / 1999 catNo
    tang_1999_by_num = {}
    tang_1999_by_anchor = {}
    tang_1999_by_catno = {}
    for row in bs["cat1999"]:
        anc = (row.get("anchor") or "").strip()
        if anc:
            tang_1999_by_anchor[anc] = row
        for n in extract_tang_nums(row["pressmark"]):
            if n not in tang_1999_by_num:
                tang_1999_by_num[n] = row
        for cn in expand_cat_no_range(row.get("entries") or ""):
            tang_1999_by_catno[cn] = row

    # 4. Sanskrit / Tibetan / Images / Notes lookups for enriching Kyčanov 1999!
    skt_by_catno: dict[int, list[str]] = {}
    skt_by_tang: dict[str, list[str]] = {}
    for row in bs.get("cat1999Sanskrit", []):
        skt = row["sanskrit"]
        for cn in expand_cat_no_range(row.get("catNos") or ""):
            skt_by_catno.setdefault(cn, [])
            if skt not in skt_by_catno[cn]:
                skt_by_catno[cn].append(skt)
        for pm in row.get("pressmarks") or []:
            for n in extract_tang_nums(pm):
                skt_by_tang.setdefault(n, [])
                if skt not in skt_by_tang[n]:
                    skt_by_tang[n].append(skt)

    tib_by_catno: dict[int, list[str]] = {}
    tib_by_tang: dict[str, list[str]] = {}
    for row in bs.get("cat1999Tibetan", []):
        toh = f"Toh.{row['tohoku']} " if row.get("tohoku") else ""
        label = f"{toh}{row['tibetan']}" + (f" ({row['wylie']})" if row.get("wylie") else "")
        for cn in expand_cat_no_range(row.get("catNos") or ""):
            tib_by_catno.setdefault(cn, [])
            if label not in tib_by_catno[cn]:
                tib_by_catno[cn].append(label)
        for pm in row.get("pressmarks") or []:
            for n in extract_tang_nums(pm):
                tib_by_tang.setdefault(n, [])
                if label not in tib_by_tang[n]:
                    tib_by_tang[n].append(label)

    imgs_by_catno: dict[int, list[str]] = {}
    imgs_by_tang: dict[str, list[str]] = {}
    for row in bs.get("cat1999Images", []):
        pg = f"p.{row['page']}" if row.get("page") else ""
        if row.get("catNo"):
            imgs_by_catno.setdefault(row["catNo"], [])
            if pg and pg not in imgs_by_catno[row["catNo"]]:
                imgs_by_catno[row["catNo"]].append(pg)
        for n in extract_tang_nums(row.get("pressmark") or ""):
            imgs_by_tang.setdefault(n, [])
            if pg and pg not in imgs_by_tang[n]:
                imgs_by_tang[n].append(pg)

    notes_by_tang: dict[str, list[str]] = {}
    notes_by_catno: dict[int, list[str]] = {}
    for row in bs.get("cat1999Notes", []):
        nt = f"[{row['header']}] {row['text']}"
        if row.get("catNo"):
            notes_by_catno.setdefault(row["catNo"], []).append(nt)
        elif row.get("tangNum"):
            notes_by_tang.setdefault(row["tangNum"], []).append(nt)

    def format_1963_title(r63: dict) -> tuple[str, str]:
        tls = [ln for ln in (r63.get("titleLines") or []) if ln]
        disp = " / ".join(tls[1:3]) if len(tls) > 1 else (tls[0] if tls else "")
        return disp, (r63.get("tangutTitle") or "")

    def format_1999_title(r99: dict) -> tuple[str, str]:
        tls = [ln for ln in (r99.get("titleLines") or []) if ln]
        disp = " / ".join(tls[1:4]) if len(tls) > 1 else (tls[0] if tls else "")
        return disp, (r99.get("tangutTitle") or "")

    # ==================== Assemble All Supplementary Entries ====================
    extra_entries = []

    # 1. Kyčanov 1999 《西夏文佛典目錄》 書目總表 (370 titles, enriched w/ 26 sections + Skt + Tib + Plates + Notes)
    for row in bs["cat1999"]:
        pm = row["pressmark"].strip()
        ent_no = row["entries"].strip()
        call_no = " · ".join(x for x in [pm, f"1999 {ent_no}" if ent_no else ""] if x)
        title_lines = [ln for ln in row["titleLines"] if ln]
        display_title = " / ".join(title_lines[1:4]) if len(title_lines) > 1 else (title_lines[0] if title_lines else pm)
        recon = title_lines[0] if len(title_lines) > 1 else ""
        cat_nos = expand_cat_no_range(ent_no)
        tang_nums = extract_tang_nums(pm)

        skt_list = []
        tib_list = []
        plate_list = []
        note_list = []
        for cn in cat_nos:
            for s in skt_by_catno.get(cn, []):
                if s not in skt_list: skt_list.append(s)
            for tb in tib_by_catno.get(cn, []):
                if tb not in tib_list: tib_list.append(tb)
            for pg in imgs_by_catno.get(cn, []):
                if pg not in plate_list: plate_list.append(pg)
        if not skt_list:
            for tn in tang_nums:
                for s in skt_by_tang.get(tn, []):
                    if s not in skt_list: skt_list.append(s)
        if not tib_list:
            for tn in tang_nums:
                for tb in tib_by_tang.get(tn, []):
                    if tb not in tib_list: tib_list.append(tb)
        for tn in tang_nums:
            for nt in notes_by_tang.get(tn, []):
                if nt not in note_list: note_list.append(nt)

        refs_list = list(row.get("refs") or [])
        if plate_list:
            refs_list.append("圖版 " + ", ".join(plate_list[:12]))
        refs = " · ".join(refs_list)

        anchor = row.get("anchor") or (pm.replace(". ", "_").replace(" ", "_") if pm else "")
        ext_url = f"{BS_BASE}1999_Catalog.html#{anchor}" if anchor else f"{BS_BASE}1999_Catalog.html"
        desc_parts = []
        if recon:
            desc_parts.append(f"擬音：{recon}")
        extra_title_lines = [ln.replace("\u200b", "").strip() for ln in title_lines[4:] if ln.strip()]
        # Deduplicate extra_title_lines against skt_list & tib_list (avoid repeating identical Sanskrit/Tibetan title!)
        skt_norm = {s.lower() for s in skt_list}
        tib_clean_join = " ".join(tib_list).replace("\u200b", "")
        unique_extra = [
            ln for ln in extra_title_lines
            if ln.lower() not in skt_norm and ln not in tib_clean_join
        ]
        if unique_extra:
            desc_parts.append(" / ".join(unique_extra))
        if skt_list:
            desc_parts.append("梵題：" + " ; ".join(skt_list))
        if tib_list:
            desc_parts.append("藏題：" + " ; ".join(tib_list))
        if note_list:
            desc_parts.append("考證：" + " ".join(note_list))

        extra_entries.append({
            "catalogSource": "kychanov1999",
            "collection": "克恰諾夫 1999《西夏文佛典目錄》書目總表（魏安 BabelStone）",
            "section": row.get("section") or "俄藏西夏文佛教文獻（Kyčanov 1999）",
            "callNumber": call_no,
            "title": display_title,
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": ent_no,
            "catalogPage": cat_nos[0] if cat_nos else 0,
            "pdfPage": 0,
            "crossRefs": refs,
            "description": "；".join(desc_parts),
            "externalUrl": ext_url,
            "idpUrl": "",
            "eapUrl": "",
        })

    # 2. Kyčanov 1999 細目（No. 1–768 原書頁碼、裝幀、尺寸、葉數、Inv.No.、IDP/EAP）＋ 附錄未定卷（30 條）
    for row in bs.get("cat1999Entries", []):
        no_label = row.get("noLabel") or str(row["no"])
        pm = row.get("pressmark") or ""
        page_label = row.get("pageLabel") or (str(row["page"]) if row.get("page") else "")
        title_lines = [ln for ln in (row.get("titleLines") or []) if ln]
        display_title = " / ".join(title_lines) if title_lines else pm
        cn_int = row["no"]

        skt_list = skt_by_catno.get(cn_int, [])
        tib_list = tib_by_catno.get(cn_int, [])
        plate_list = imgs_by_catno.get(cn_int, [])
        note_list = notes_by_catno.get(cn_int, [])

        xref_parts = [pm]
        if page_label:
            xref_parts.append(f"1999 原書 p.{page_label}")
        if skt_list:
            xref_parts.append("梵：" + " ; ".join(skt_list[:2]))
        if tib_list:
            xref_parts.append("藏：" + " ; ".join(tib_list[:2]))
        if plate_list:
            xref_parts.append("圖版 " + ", ".join(plate_list))

        items = row.get("items") or []
        desc_parts_ent = []
        if items:
            desc_parts_ent.append(" | ".join(items))
        ru_ent = k1999_ru.get(no_label) or k1999_ru.get(str(cn_int))
        if ru_ent and ru_ent.get("russianText"):
            desc_parts_ent.append("【1999 俄文原目詳錄】\n" + ru_ent["russianText"])
        if note_list:
            desc_parts_ent.append("【考證】" + " ".join(note_list))
        desc_str = "\n".join(desc_parts_ent).strip()

        extra_entries.append({
            "catalogSource": "kychanov1999_entries",
            "collection": "克恰諾夫 1999《西夏文佛典目錄》逐條細目＋附錄（No.1–768）",
            "section": row.get("section") or "俄藏西夏文佛教文獻細目（Kyčanov 1999）",
            "callNumber": f"1999 No. {no_label} ({pm})",
            "title": display_title,
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": f"p.{page_label}" if page_label else f"No. {no_label}",
            "catalogPage": int(row.get("page") or 0),
            "pdfPage": int(ru_ent["pdfPage"]) if ru_ent and ru_ent.get("pdfPage") else 0,
            "crossRefs": " · ".join(x for x in xref_parts if x),
            "description": desc_str,
            "externalUrl": f"{BS_BASE}1999_Catalog.html#{row['anchor']}",
            "idpUrl": row.get("idpUrl") or "",
            "eapUrl": row.get("eapUrl") or "",
        })

    for idx, row in enumerate(bs.get("cat1999Appendix", []), 1):
        prov = row.get("provisionalNo") or ""
        inv = row.get("inv") or ""
        pm = row.get("pressmark") or "Tang. 334"
        extra_entries.append({
            "catalogSource": "kychanov1999_entries",
            "collection": "克恰諾夫 1999《西夏文佛典目錄》逐條細目＋附錄（No.1–768）",
            "section": "附錄：未著錄／未定卷 IDP・EAP 寫本（Appendix: Unidentified Items）",
            "callNumber": f"1999 App. {prov} · Inv.No.{inv}" if inv else f"1999 App. {prov} #{idx}",
            "title": row.get("title") or "大般若波羅蜜多經 / Mahāprajñāpāramitā-sūtra",
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": f"{pm} ({prov})",
            "catalogPage": 769 + idx,
            "pdfPage": 0,
            "crossRefs": f"{pm} · Provisional {prov}" + (f" · Inv.No.{inv}" if inv else ""),
            "description": row.get("detail") or "",
            "externalUrl": f"{BS_BASE}1999_Catalog.html#Appendix",
            "idpUrl": row.get("idpUrl") or "",
            "eapUrl": row.get("eapUrl") or "",
        })

    # 3. Gorbacheva & Kyčanov 1963 《西夏文寫本與刊本》 (405 entries)
    for row in bs["cat1963"]:
        no = str(row["no"]).strip()
        num_int = int(re.search(r"\d+", no).group(0)) if re.search(r"\d+", no) else 0
        sec = "世俗著作（1963 № 1–60）" if 1 <= num_int <= 60 else "佛教文獻（1963 № 61–405）"
        title_lines = [ln for ln in row["titleLines"] if ln]
        display_title = " / ".join(title_lines[1:3]) if len(title_lines) > 1 else (title_lines[0] if title_lines else f"1963 No. {no}")
        recon = title_lines[0] if len(title_lines) > 1 else ""
        xrefs = []
        if row.get("cat1999"):
            xrefs.append(f"1999: {row['cat1999']}")
        if row.get("invNos"):
            xrefs.append(f"Inv.No. {row['invNos']}")
        ru_63 = g1963_ru.get(str(num_int))
        desc_63_parts = []
        if recon:
            desc_63_parts.append(f"擬音：{recon}")
        if ru_63 and ru_63.get("russianText"):
            desc_63_parts.append(f"【1963 俄文原目 p.{ru_63['pageStart']}】\n" + ru_63["russianText"])
        extra_entries.append({
            "catalogSource": "gorbacheva1963",
            "collection": "戈爾巴切娃・克恰諾夫 1963《西夏文寫本與刊本》（俄藏特藏號原目）",
            "section": sec,
            "callNumber": f"Tang. {no} (1963 No. {no})",
            "title": display_title,
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": f"№ {no}" + (f" (p.{ru_63['pageStart']})" if ru_63 and ru_63.get("pageStart") else ""),
            "catalogPage": num_int,
            "pdfPage": int(ru_63["pageStart"]) if ru_63 and ru_63.get("pageStart") else 0,
            "crossRefs": " · ".join(xrefs),
            "description": "\n".join(desc_63_parts),
            "externalUrl": f"{BS_BASE}1963_Catalog.html#No_{no}",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 4. Nishida Tatsuo 1977 《西夏譯佛典目錄》 (314 entries, enriched with full Japanese original monograph!)
    for row in bs["nishida"]:
        no = str(row["no"]).strip()
        num_int = int(re.search(r"\d+", no).group(0)) if re.search(r"\d+", no) else 0
        no_key = f"{num_int:03d}" if num_int else no
        ja = nishida_ja.get(no_key) or {}
        title_lines = [ln for ln in row["titleLines"] if ln]
        source_lines = [ln for ln in title_lines if "Translated from" in ln or "Taishō" in ln or "Tib." in ln]
        non_src = [ln for ln in title_lines if ln not in source_lines]
        display_title = " / ".join(non_src[1:3]) if len(non_src) > 1 else (non_src[0] if non_src else f"Nishida No. {no}")
        recon = non_src[0] if len(non_src) > 1 else ""
        copies = " · ".join(row.get("copies") or [])
        xref_parts = []
        if copies:
            xref_parts.append(copies)
        if ja.get("translationSource"):
            xref_parts.append(ja["translationSource"])
        elif source_lines:
            xref_parts.append(" ".join(source_lines))
        if ja.get("parallelRef"):
            xref_parts.append(ja["parallelRef"])
        xrefs = " · ".join(x for x in xref_parts if x)

        desc_ja_parts = []
        if recon:
            desc_ja_parts.append(f"擬音：{recon}")
        if ja:
            pg_tag = f" p.{ja['bookPage']}" if ja.get("bookPage") else ""
            ja_lines = []
            if ja.get("chineseTitle"):
                clean_src = ja.get("translationSource", "").strip("〔〕[] ")
                src_sfx = f" 〔{clean_src}〕" if clean_src else ""
                ja_lines.append(f"原目題名：{ja['chineseTitle']}{src_sfx}")
            if ja.get("parallelRef"):
                ja_lines.append(f"對勘典據：{ja['parallelRef']}")
            if ja.get("holdings"):
                ja_lines.append(f"存本與形態：{ja['holdings']}")
            if ja.get("references"):
                ja_lines.append(ja["references"])
            if ja.get("footnotes"):
                ja_lines.append("【腳註】" + " / ".join(ja["footnotes"]))
            if ja_lines:
                desc_ja_parts.append(f"【西田 1977 日文原目{pg_tag}】\n" + "\n".join(ja_lines))

        extra_entries.append({
            "catalogSource": "nishida1977",
            "collection": "西田龍雄 1977《西夏譯佛典目錄》（《西夏文華嚴經》III · 含日文原目詳注）",
            "section": "《西夏文華嚴經》第 3 卷（京都大學文學部 1977，pp. 13–59）",
            "callNumber": f"Nishida No. {no}",
            "title": display_title,
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": f"西田 {no}" + (f" (p.{ja['bookPage']})" if ja.get("bookPage") else ""),
            "catalogPage": int(ja["bookPage"]) if ja.get("bookPage") else num_int,
            "pdfPage": int(ja["pdfPage"]) if ja.get("pdfPage") else 0,
            "crossRefs": xrefs,
            "description": "\n".join(desc_ja_parts),
            "externalUrl": f"{BS_BASE}Nishida_Catalog.html#No_{no}",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 5. Eric Grinstead 1971 《The Tangut Tripiṭaka》 Vols. 1–9 (185 entries)
    for idx, row in enumerate(bs.get("grinstead1971", []), 1):
        taisho = row.get("taisho") or ""
        tls = [ln for ln in (row.get("titleLines") or []) if ln]
        disp = " / ".join(tls) if tls else (f"Taishō {taisho}" if taisho else f"Tangut Tripiṭaka #{idx}")
        ch = row.get("chapter") or ""
        pg = row.get("page") or ""
        pms = row.get("pressmarks") or []
        t_title = ""
        for pm in pms:
            for tn in extract_tang_nums(pm):
                if tn in tang_1999_by_num:
                    t_title = tang_1999_by_num[tn].get("tangutTitle") or ""
                    break
            if t_title:
                break
        xref_parts = []
        if taisho and taisho.isdigit():
            xref_parts.append(f"Taishō {taisho}")
        elif taisho:
            xref_parts.append(taisho)
        if pms:
            xref_parts.append(" · ".join(pms))
        if ch:
            xref_parts.append(ch)
        call_no = f"TT p.{pg}" if pg else f"TT #{idx}"
        if taisho and taisho.isdigit():
            call_no = f"TT p.{pg} · T.{taisho}" if pg else f"TT T.{taisho}"
        extra_entries.append({
            "catalogSource": "grinstead1971",
            "collection": "葛林斯泰 1971《西夏文大藏經》（The Tangut Tripiṭaka · 魏安整理）",
            "section": row.get("volume") or "The Tangut Tripiṭaka Vols. 1–9",
            "callNumber": call_no,
            "title": disp,
            "tangutTitle": t_title,
            "volumePage": f"p.{pg}" if pg else "",
            "catalogPage": int(re.match(r"(\d+)", pg).group(1)) if re.match(r"(\d+)", pg) else idx,
            "pdfPage": 0,
            "crossRefs": " · ".join(xref_parts),
            "description": f"卷次／備註：{ch}" if ch else "",
            "externalUrl": row.get("extUrl") or f"{BS_BASE}Tangut_Tripitaka.html",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 6. 2015 《西夏文獻解題目錄》 (preserve existing SQLite rows if catalog_2015.json not on disk)
    if cat2015_fresh is not None:
        for row in cat2015_fresh:
            holdings = row.get("holdings") or ""
            tang_refs = row.get("tangRefs") or []
            first_call = ""
            m_inv = re.search(r"(?:Инв\.?№?|Or\.?\s*12380/|G\d+[·.]\d+|M\d+[·.]\d+|TK\d+|Dx\d+)[A-Za-z0-9\-/、，,.\s]{0,28}", holdings)
            if m_inv:
                first_call = m_inv.group(0).strip(" 、，,;；")
            if tang_refs and not first_call:
                first_call = ", ".join(tang_refs[:2])
            xref_parts = []
            if tang_refs:
                xref_parts.append(" · ".join(tang_refs))
            if row.get("provenance"):
                xref_parts.append(f"出土：{row['provenance']}")
            if holdings:
                xref_parts.append(holdings)
            desc_parts = []
            if row.get("desc"):
                desc_parts.append(row["desc"])
            if row.get("studies"):
                desc_parts.append(f"【相關研究】{row['studies']}")
            extra_entries.append({
                "catalogSource": "jieti2015",
                "collection": "惠宏・段玉泉 2015《西夏文獻解題目錄》（陽光出版社）",
                "section": row.get("section") or "西夏文獻解題",
                "callNumber": first_call or f"解題 p.{row['bookPage']}",
                "title": row["title"],
                "tangutTitle": "",
                "volumePage": f"p.{row['bookPage']}",
                "catalogPage": int(row["bookPage"]),
                "pdfPage": int(row["pdfPage"]),
                "crossRefs": " · ".join(xref_parts),
                "description": " ".join(desc_parts),
                "externalUrl": "",
                "idpUrl": "",
                "eapUrl": "",
            })
    else:
        preserved_2015 = load_existing_jieti2015(SQLITE_PATH)
        print(f"Preserved {len(preserved_2015)} existing jieti2015 rows from SQLite.")
        extra_entries.extend(preserved_2015)

    # 7. BabelStone IOM Pressmarks (FULL rowspan-expanded 471 entries, zero dropped continuations, 1963 title fallback!)
    for row in bs["pressmarks"]:
        num = row["num"].strip()
        pm = row["pressmark"].strip()
        href99 = row.get("href99") or ""
        anc99 = href99.split("#", 1)[1] if "#" in href99 else ""

        disp_title = ""
        t_title = ""
        # Priority 1: exact 1999 anchor match (handles Tang_83A vs Tang_83B, Tang_227A/B/C!)
        if anc99 and anc99 in tang_1999_by_anchor:
            disp_title, t_title = format_1999_title(tang_1999_by_anchor[anc99])
        # Priority 2: match via first 1999 Cat. number
        if not disp_title and row.get("cat1999"):
            cns = expand_cat_no_range(row["cat1999"])
            if cns and cns[0] in tang_1999_by_catno:
                disp_title, t_title = format_1999_title(tang_1999_by_catno[cns[0]])
        # Priority 3: fallback to Gorbacheva & Kyčanov 1963 (recovers Tang. 1-60 secular + 1963-only texts!)
        if not disp_title and num in cat1963_lookup:
            disp_title, t_title = format_1963_title(cat1963_lookup[num])
        # Priority 4: title attribute on link from IOM_Pressmarks.html
        if not disp_title:
            disp_title = row.get("titleAttr99") or row.get("titleAttr63") or f"IOM RAS {pm}"

        xrefs = []
        if row.get("cat1999"):
            xrefs.append(f"1999 Cat. {row['cat1999']}")
        if row.get("inv1999"):
            xrefs.append(f"1999 Inv.No. {row['inv1999']}")
        if row.get("cat1963"):
            xrefs.append(f"1963 No. {row['cat1963']}")
        if row.get("inv1963"):
            xrefs.append(f"1963 Inv.No. {row['inv1963']}")
        m_n = re.search(r"\d+", num)
        extra_entries.append({
            "catalogSource": "iom_pressmarks",
            "collection": "俄藏 ТАНГ／Tang. 特藏號總表（魏安 BabelStone）",
            "section": "聖彼得堡東方所特藏號 ↔ 1999/1963 目錄 ↔ Inv. 登記號全量對照",
            "callNumber": pm,
            "title": disp_title,
            "tangutTitle": t_title,
            "volumePage": f"Tang. {num}",
            "catalogPage": int(m_n.group(0)) if m_n else 0,
            "pdfPage": 0,
            "crossRefs": " · ".join(xrefs),
            "description": "",
            "externalUrl": f"{BS_BASE}{href99}" if href99 else f"{BS_BASE}IOM_Pressmarks.html#Tang_{num}",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 8. BabelStone IOM Inventory Numbers (4,097 entries, with 1999 + 1963 title fallback!)
    for row in bs["invNos"]:
        inv = str(row["inv"]).strip()
        pm = row.get("pressmark") or ""
        t_title = ""
        disp_title = ""
        # Try 1999 Cat. No first (exact for split Tang. pressmarks!)
        if row.get("cat1999"):
            cns = expand_cat_no_range(row["cat1999"])
            if cns and cns[0] in tang_1999_by_catno:
                disp_title, t_title = format_1999_title(tang_1999_by_catno[cns[0]])
        # Try 1999 pressmark number
        if not disp_title:
            m_pm = re.search(r"Tang\.?\s*(\d+)", pm, re.I)
            if m_pm and m_pm.group(1) in tang_1999_by_num:
                disp_title, t_title = format_1999_title(tang_1999_by_num[m_pm.group(1)])
        # Fallback to 1963 catalog (covers secular Tang. 1-60 and 1963-only Buddhist items!)
        if not disp_title and row.get("cat1963"):
            m_63 = re.search(r"\d+", row["cat1963"])
            if m_63 and m_63.group(0) in cat1963_lookup:
                disp_title, t_title = format_1963_title(cat1963_lookup[m_63.group(0)])

        xrefs = []
        if pm:
            xrefs.append(pm)
        if row.get("cat1999"):
            xrefs.append(f"1999 Cat. {row['cat1999']}")
        if row.get("cat1963"):
            xrefs.append(f"1963 No. {row['cat1963']}")
        if row.get("eap"):
            xrefs.append(row["eap"])
        m_inv_n = re.search(r"\d+", inv)
        extra_entries.append({
            "catalogSource": "iom_inv",
            "collection": "俄藏 Инв.／Inv. 登記號總表（魏安 BabelStone）",
            "section": "聖彼得堡東方所入藏號 ↔ 特藏號 ↔ IDP／EAP 線上影像對照",
            "callNumber": f"Inv.No.{inv}",
            "title": disp_title or (f"{pm} (Inv.No.{inv})" if pm else f"IOM Inv.No.{inv}"),
            "tangutTitle": t_title,
            "volumePage": pm or (f"1963 No.{row['cat1963']}" if row.get("cat1963") else ""),
            "catalogPage": int(m_inv_n.group(0)) if m_inv_n else 0,
            "pdfPage": 0,
            "crossRefs": " · ".join(xrefs),
            "description": "",
            "externalUrl": f"{BS_BASE}IOM_Inv_Nos.html#Inv_{inv}",
            "idpUrl": row.get("idpUrl") or "",
            "eapUrl": row.get("eapUrl") or "",
        })

    # 9. BabelStone General Index of Tangut Titles (491 entries)
    for idx, row in enumerate(bs["tangutTitles"], 1):
        others = [ln for ln in row.get("otherTitles") or [] if ln]
        disp = " / ".join(others[2:5]) if len(others) > 2 else " / ".join(others)
        recon = " | ".join(others[:2]) if len(others) > 2 else ""
        xrefs = " · ".join(x for x in [row.get("copies") or "", " · ".join(row.get("refs") or [])] if x)
        extra_entries.append({
            "catalogSource": "tangut_titles",
            "collection": "西夏文書題總索引（TangutTitles · 魏安 BabelStone）",
            "section": "西夏文原題 ↔ 擬音 ↔ 漢／英／梵／藏題與存本對照",
            "callNumber": (row.get("copies") or f"Title #{idx}")[:60],
            "title": disp or row.get("tangutTitle") or f"Tangut Title #{idx}",
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": (row.get("refs") or [""])[0][:40],
            "catalogPage": idx,
            "pdfPage": 0,
            "crossRefs": xrefs,
            "description": f"擬音：{recon}" if recon else "",
            "externalUrl": f"{BS_BASE}TangutTitles.html",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 10. British Library EAP140 Digitized Tangut Manuscripts (213 entries)
    for idx, row in enumerate(bs["eap140"], 1):
        xrefs = []
        if row.get("inv"):
            xrefs.append(f"Inv.No.{row['inv']}")
        if row.get("pressmark"):
            xrefs.append(row["pressmark"])
        if row.get("cat1999"):
            xrefs.append(f"1999 {row['cat1999']}")
        title_str = row["title"] + (f" (Ch. {row['chapter']})" if row.get("chapter") else "")
        extra_entries.append({
            "catalogSource": "eap140",
            "collection": "大英圖書館 EAP140 數位化西夏寫本（魏安 BabelStone）",
            "section": "Endangered Archives Programme · 俄藏高解析數位化佛經",
            "callNumber": row["eapNo"],
            "title": title_str,
            "tangutTitle": "",
            "volumePage": row.get("pressmark") or "",
            "catalogPage": idx,
            "pdfPage": 0,
            "crossRefs": " · ".join(xrefs),
            "description": "",
            "externalUrl": f"{BS_BASE}EAP140.html",
            "idpUrl": row.get("idpUrl") or "",
            "eapUrl": row.get("eapUrl") or "",
        })

    print(f"Prepared {len(extra_entries)} supplementary entries across 10 supplementary sources.")

    # ==================== Update Local SQLite cleanly & idempotently ====================
    tmp_db = "/tmp/tangut_catalog_unified_build.sqlite"
    shutil.copy2(SQLITE_PATH, tmp_db)
    db = sqlite3.connect(tmp_db)
    db.execute("PRAGMA journal_mode = OFF")
    db.execute("PRAGMA synchronous = OFF")

    existing_cols = {r[1] for r in db.execute("PRAGMA table_info(catalog_entries)").fetchall()}
    for col_name, col_def in [
        ("catalog_source", "TEXT NOT NULL DEFAULT 'zhang2024'"),
        ("tangut_title", "TEXT NOT NULL DEFAULT ''"),
        ("cross_refs", "TEXT NOT NULL DEFAULT ''"),
        ("description", "TEXT NOT NULL DEFAULT ''"),
        ("external_url", "TEXT NOT NULL DEFAULT ''"),
        ("idp_url", "TEXT NOT NULL DEFAULT ''"),
        ("eap_url", "TEXT NOT NULL DEFAULT ''"),
    ]:
        if col_name not in existing_cols:
            db.execute(f"ALTER TABLE catalog_entries ADD COLUMN {col_name} {col_def}")

    db.execute("CREATE INDEX IF NOT EXISTS idx_cat_source ON catalog_entries(catalog_source)")
    db.execute("DELETE FROM catalog_entries WHERE catalog_source != 'zhang2024'")

    # Cross-enrich Zhang 2024 Russian Inv rows using BabelStone IOM_Inv_Nos + 1999 + 1963
    enriched_count = 0
    z_rows = db.execute(
        "SELECT id, collection, section, call_number, title, volume_page FROM catalog_entries WHERE catalog_source = 'zhang2024'"
    ).fetchall()

    for rid, coll, sec, call_no, title, vol_page in z_rows:
        m_inv = re.search(r"(?:Инв|Inv)\.?\s*(?:No\.?|№)?\s*0*(\d+[A-Za-zа-яА-Я]?)", call_no or "", re.I)
        xref_str = ""
        t_title = ""
        ext_url = ""
        idp_url = ""
        eap_url = ""
        if m_inv and "俄藏" in (coll or ""):
            inv_k = m_inv.group(1)
            hit = inv_lookup.get(inv_k)
            if hit:
                enriched_count += 1
                pm = hit.get("pressmark") or ""
                parts = []
                if pm:
                    parts.append(pm)
                if hit.get("cat1999"):
                    parts.append(f"1999 Cat. {hit['cat1999']}")
                if hit.get("cat1963"):
                    parts.append(f"1963 No. {hit['cat1963']}")
                if hit.get("eap"):
                    parts.append(hit["eap"])
                xref_str = " · ".join(parts)
                m_pm = re.search(r"Tang\.?\s*(\d+)", pm, re.I)
                if m_pm and m_pm.group(1) in tang_1999_by_num:
                    t_title = tang_1999_by_num[m_pm.group(1)].get("tangutTitle") or ""
                    ext_url = f"{BS_BASE}1999_Catalog.html#Tang_{m_pm.group(1)}"
                elif hit.get("cat1963"):
                    m_63 = re.search(r"\d+", hit["cat1963"])
                    if m_63 and m_63.group(0) in cat1963_lookup:
                        t_title = cat1963_lookup[m_63.group(0)].get("tangutTitle") or ""
                        ext_url = f"{BS_BASE}1963_Catalog.html#No_{m_63.group(0)}"
                    else:
                        ext_url = f"{BS_BASE}IOM_Inv_Nos.html#Inv_{inv_k}"
                else:
                    ext_url = f"{BS_BASE}IOM_Inv_Nos.html#Inv_{inv_k}"
                idp_url = hit.get("idpUrl") or ""
                eap_url = hit.get("eapUrl") or ""
        blob = norm_search(" ".join([coll or "", sec or "", call_no or "", title or "", t_title, xref_str, vol_page or ""]))
        db.execute(
            """UPDATE catalog_entries
               SET tangut_title = ?, cross_refs = ?, external_url = ?, idp_url = ?, eap_url = ?, search_blob_lower = ?
               WHERE id = ?""",
            (t_title, xref_str, ext_url, idp_url, eap_url, blob, rid),
        )

    print(f"Cross-enriched {enriched_count} Zhang 2024 Russian Inv.No rows with BabelStone Tang/1963/1999/IDP/EAP links.")

    ins_sql = """
        INSERT INTO catalog_entries (
            collection, section, call_number, call_number_norm, title,
            volume_page, catalog_page, pdf_page, search_blob_lower,
            catalog_source, tangut_title, cross_refs, description, external_url, idp_url, eap_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """
    for e in extra_entries:
        cn_norm = norm_search(e["callNumber"])
        blob = norm_search(
            " ".join([
                e["collection"],
                e["section"],
                e["callNumber"],
                e["title"],
                e["tangutTitle"],
                e["crossRefs"],
                e["description"],
                e["volumePage"],
            ])
        )
        db.execute(
            ins_sql,
            (
                e["collection"],
                e["section"],
                e["callNumber"],
                cn_norm,
                e["title"],
                e["volumePage"],
                e["catalogPage"],
                e["pdfPage"],
                blob,
                e["catalogSource"],
                e["tangutTitle"],
                e["crossRefs"],
                e["description"],
                e["externalUrl"],
                e["idpUrl"],
                e["eapUrl"],
            ),
        )

    db.execute("DELETE FROM catalog_fts")
    db.execute("INSERT INTO catalog_fts (entry_id, content) SELECT id, search_blob_lower FROM catalog_entries")

    total_entries = db.execute("SELECT COUNT(*) FROM catalog_entries").fetchone()[0]
    zhang_entries = db.execute("SELECT COUNT(*) FROM catalog_entries WHERE catalog_source = 'zhang2024'").fetchone()[0]

    meta_updates = {
        "title": "存世西夏文獻檢索",
        "editor": "張恩輔（2024《總目録》）· 戈爾巴切娃／克恰諾夫（1963）· 葛林斯泰（1971）· 西田龍雄（1977）· 克恰諾夫（1999 書目＋768 細目＋梵藏索引）· 惠宏／段玉泉（2015）· 魏安 BabelStone",
        "totalEntries": str(total_entries),
        "zhangEntries": str(zhang_entries),
        "builtAt": datetime.now(timezone.utc).isoformat(),
    }
    for k, v in meta_updates.items():
        db.execute("INSERT INTO catalog_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", (k, v))

    db.commit()
    db.execute("VACUUM")
    db.close()

    shutil.copy2(tmp_db, SQLITE_PATH)
    os.remove(tmp_db)
    print(f"Updated SQLite ({total_entries} total rows, {zhang_entries} Zhang 2024 + {len(extra_entries)} supplementary) -> {SQLITE_PATH}")

    # ==================== Export compact Online Static Web Index ====================
    col_names = []
    col_to_idx = {}
    compact_rows = []
    for e in extra_entries:
        cn = e["collection"]
        if cn not in col_to_idx:
            col_to_idx[cn] = len(col_names)
            col_names.append(cn)
        desc_web = e["description"]
        if e["catalogSource"] == "jieti2015" and len(desc_web) > 300:
            desc_web = desc_web[:300].rstrip() + "…"
        elif e["catalogSource"] == "nishida1977" and len(desc_web) > 520:
            desc_web = desc_web[:520].rstrip() + "…"
        elif e["catalogSource"] == "gorbacheva1963" and len(desc_web) > 480:
            desc_web = desc_web[:480].rstrip() + "…"
        elif e["catalogSource"] == "kychanov1999_entries" and len(desc_web) > 650:
            # Keep compact web bundle fast (~650 chars online; full untruncated Russian text in local SQLite!)
            desc_web = desc_web[:650].rstrip() + "…"
        compact_rows.append([
            e["catalogSource"],
            col_to_idx[cn],
            e["section"],
            e["callNumber"],
            e["title"],
            e["tangutTitle"],
            e["volumePage"],
            e["catalogPage"],
            e["crossRefs"],
            desc_web,
            e["externalUrl"],
            e["idpUrl"],
            e["eapUrl"],
        ])

    # Compact Inv concordance map for enriching Zhang 2024 rows on the fly in docs/app.js
    inv_web_map = {}
    for inv_k, row in inv_lookup.items():
        pm = row.get("pressmark") or ""
        parts = []
        if pm: parts.append(pm)
        if row.get("cat1999"): parts.append(f"1999 Cat. {row['cat1999']}")
        if row.get("cat1963"): parts.append(f"1963 No. {row['cat1963']}")
        if row.get("eap"): parts.append(row["eap"])
        m_pm = re.search(r"Tang\.?\s*(\d+)", pm, re.I)
        tt = ""
        eu = f"{BS_BASE}IOM_Inv_Nos.html#Inv_{inv_k}"
        if m_pm and m_pm.group(1) in tang_1999_by_num:
            tt = tang_1999_by_num[m_pm.group(1)].get("tangutTitle", "")
            eu = f"{BS_BASE}1999_Catalog.html#Tang_{m_pm.group(1)}"
        elif row.get("cat1963"):
            m_63 = re.search(r"\d+", row["cat1963"])
            if m_63 and m_63.group(0) in cat1963_lookup:
                tt = cat1963_lookup[m_63.group(0)].get("tangutTitle", "")
                eu = f"{BS_BASE}1963_Catalog.html#No_{m_63.group(0)}"
        inv_web_map[inv_k] = [" · ".join(parts), tt, eu, row.get("idpUrl") or "", row.get("eapUrl") or ""]

    payload = {
        "version": "2026.12.2",
        "builtAt": datetime.now(timezone.utc).isoformat(),
        "collections": col_names,
        "rows": compact_rows,
        "invConcordance": inv_web_map,
    }
    raw_bytes = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.open(ONLINE_EXTRA_GZ, "wb", compresslevel=9) as gz:
        gz.write(raw_bytes)
    gz_size = os.path.getsize(ONLINE_EXTRA_GZ)
    print(f"Wrote {ONLINE_EXTRA_GZ}: {len(raw_bytes)/1024:.1f} KB raw -> {gz_size/1024:.1f} KB gzipped!")


if __name__ == "__main__":
    main()
