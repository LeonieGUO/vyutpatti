#!/usr/bin/env python3
"""
Build unified multi-catalog Tangut manuscript database for Vyutpatti:
  1. Preserves & cross-enriches Zhang Enfu (張恩輔) 2024 《存世西夏及黑水城文獻總目録》 (19,974 rows)
  2. Integrates Gorbacheva & Kyčanov 1963 《西夏文寫本與刊本》 (405 rows)
  3. Integrates Nishida Tatsuo 1977 《西夏譯佛典目錄》 (314 rows)
  4. Integrates Kyčanov 1999 《西夏文佛典目錄》 (370 rows)
  5. Integrates Hui Hong & Duan Yuquan 2015 《西夏文獻解題目錄》 (732 rows)
  6. Integrates Andrew West (BabelStone) IOM Pressmarks (462), IOM Inv. Nos (4,097),
     Tangut Titles Index (491), and British Library EAP140 (213).

Writes:
  - Local SQLite: <Vyutpatti-Library>/tangut_catalog_2024.sqlite (backward-compatible + enriched)
  - Online compact gzipped supplementary catalog: docs/webdata/tangut_catalog_extra.json.gz
  - Enriches docs/webdata/tangut_catalog_2024.json with Tang/1963/1999/IDP/EAP cross-links on Russian Inv rows
"""

import gzip
import json
import os
import re
import shutil
import sqlite3
from datetime import datetime, timezone

REPO = "/Users/guoxiajie/.gemini/antigravity/scratch/philologia-reader"
LIB_DIR = "/Users/guoxiajie/Library/CloudStorage/GoogleDrive-xiajie.guo@studium.uni-hamburg.de/我的雲端硬碟/Vyutpatti-Library"
SQLITE_PATH = os.path.join(LIB_DIR, "tangut_catalog_2024.sqlite")
PARSED_DIR = "/Users/guoxiajie/.gemini/antigravity/brain/267050a9-a235-4136-95b4-29d2136cdc6b/scratch/parsed_catalogs"
ONLINE_2024 = os.path.join(REPO, "docs/webdata/tangut_catalog_2024.json")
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
    # Also normalize spaces around Tang.123 and Inv.No.123
    out = re.sub(r"\s+", " ", out).strip().lower()
    # Add space-free aliases for Tang.N and Inv.No.N so both "tang 79", "tang.79", "tang79" match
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
    if extras:
        out = out + " " + " ".join(set(extras))
    return out


def abs_bs_url(href: str, default_page: str) -> str:
    if not href:
        return BS_BASE + default_page
    if href.startswith("http://") or href.startswith("https://"):
        return href
    if href.startswith("#"):
        return BS_BASE + default_page + href
    return BS_BASE + href.lstrip("./")


def main():
    bs1 = json.load(open(os.path.join(PARSED_DIR, "babelstone_parsed.json"), encoding="utf-8"))
    bs2 = json.load(open(os.path.join(PARSED_DIR, "babelstone_1963_nishida.json"), encoding="utf-8"))
    cat2015_raw = json.load(open(os.path.join(PARSED_DIR, "catalog_2015.json"), encoding="utf-8"))
    cat2015 = [e for e in cat2015_raw if e.get("title") not in ("前 言", "凡 例", "索略语") and (e.get("desc") or e.get("holdings"))]

    # Build fast Inv.No -> concordance lookup from IOM_Inv_Nos
    inv_lookup = {}
    for row in bs1["invNos"]:
        inv_key = re.sub(r"\s+", "", str(row["inv"])).lstrip("0") or "0"
        if inv_key not in inv_lookup:
            inv_lookup[inv_key] = row

    # Build fast Tang.No -> 1999 title & anchor lookup
    tang_1999_lookup = {}
    for row in bs1["cat1999"]:
        m = re.search(r"Tang\.?\s*(\d+)", row["pressmark"], re.I)
        if m:
            tang_1999_lookup[m.group(1)] = row

    # Build all supplementary entries in a uniform format
    # Tuple / dict fields:
    # catalogSource, collection, section, callNumber, title, tangutTitle, volumePage,
    # catalogPage, pdfPage, crossRefs, description, externalUrl, idpUrl, eapUrl
    extra_entries = []

    # 1. Kyčanov 1999 《西夏文佛典目錄》 (370 entries)
    for row in bs1["cat1999"]:
        pm = row["pressmark"].strip()
        ent_no = row["entries"].strip()
        call_no = " · ".join(x for x in [pm, f"1999 {ent_no}" if ent_no else ""] if x)
        title_lines = [ln for ln in row["titleLines"] if ln]
        # Pick best human-readable title (Chinese + Russian/English if present, skipping pure reconstruction line 0 when line 1 exists)
        display_title = " / ".join(title_lines[1:4]) if len(title_lines) > 1 else (title_lines[0] if title_lines else pm)
        recon = title_lines[0] if len(title_lines) > 1 else ""
        refs = " · ".join(row["refs"])
        anchor = row.get("anchor") or (pm.replace(". ", "_").replace(" ", "_") if pm else "")
        ext_url = f"{BS_BASE}1999_Catalog.html#{anchor}" if anchor else f"{BS_BASE}1999_Catalog.html"
        desc_parts = []
        if recon:
            desc_parts.append(f"擬音：{recon}")
        if len(title_lines) > 4:
            desc_parts.append(" / ".join(title_lines[4:]))
        extra_entries.append({
            "catalogSource": "kychanov1999",
            "collection": "克恰諾夫 1999《西夏文佛典目錄》（魏安 BabelStone 整理）",
            "section": row.get("section") or "俄藏西夏文佛教文獻（Kyčanov 1999）",
            "callNumber": call_no,
            "title": display_title,
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": ent_no,
            "catalogPage": 0,
            "pdfPage": 0,
            "crossRefs": refs,
            "description": "；".join(desc_parts),
            "externalUrl": ext_url,
            "idpUrl": "",
            "eapUrl": "",
        })

    # 2. Gorbacheva & Kyčanov 1963 《西夏文寫本與刊本》 (405 entries)
    for row in bs2["cat1963"]:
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
        extra_entries.append({
            "catalogSource": "gorbacheva1963",
            "collection": "戈爾巴切娃・克恰諾夫 1963《西夏文寫本與刊本》（俄藏特藏號原目）",
            "section": sec,
            "callNumber": f"Tang. {no} (1963 No. {no})",
            "title": display_title,
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": f"№ {no}",
            "catalogPage": num_int,
            "pdfPage": 0,
            "crossRefs": " · ".join(xrefs),
            "description": f"擬音：{recon}" if recon else "",
            "externalUrl": f"{BS_BASE}1963_Catalog.html#No_{no}",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 3. Nishida Tatsuo 1977 《西夏譯佛典目錄》 (314 entries)
    for row in bs2["nishida"]:
        no = str(row["no"]).strip()
        num_int = int(re.search(r"\d+", no).group(0)) if re.search(r"\d+", no) else 0
        title_lines = [ln for ln in row["titleLines"] if ln]
        # Extract source line (Translated from Chinese / Tibetan ...)
        source_lines = [ln for ln in title_lines if "Translated from" in ln or "Taishō" in ln or "Tib." in ln]
        non_src = [ln for ln in title_lines if ln not in source_lines]
        display_title = " / ".join(non_src[1:3]) if len(non_src) > 1 else (non_src[0] if non_src else f"Nishida No. {no}")
        recon = non_src[0] if len(non_src) > 1 else ""
        copies = " · ".join(row.get("copies") or [])
        xrefs = " · ".join(x for x in [copies, " ".join(source_lines)] if x)
        extra_entries.append({
            "catalogSource": "nishida1977",
            "collection": "西田龍雄 1977《西夏譯佛典目錄》（《西田錄》· 魏安整理）",
            "section": "《西夏文華嚴經》第 3 卷（京都大學 1977）",
            "callNumber": f"Nishida No. {no}",
            "title": display_title,
            "tangutTitle": row.get("tangutTitle") or "",
            "volumePage": f"西田 {no}",
            "catalogPage": num_int,
            "pdfPage": 0,
            "crossRefs": xrefs,
            "description": f"擬音：{recon}" if recon else "",
            "externalUrl": f"{BS_BASE}Nishida_Catalog.html#No_{no}",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 4. 2015 《西夏文獻解題目錄》 (惠宏、段玉泉編，陽光出版社 2015) — 732 entries
    for row in cat2015:
        holdings = row.get("holdings") or ""
        tang_refs = row.get("tangRefs") or []
        # Extract short call-number badge from holdings if available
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
            xref_parts.append(holdings[:220])
        desc_parts = []
        if row.get("desc"):
            desc_parts.append(row["desc"][:480])
        if row.get("studies"):
            desc_parts.append(f"【相關研究】{row['studies'][:340]}")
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

    # 5. BabelStone IOM Pressmarks (ТАНГ / Tang. 462 entries)
    for row in bs1["pressmarks"]:
        num = row["num"].strip()
        pm = row["pressmark"].strip()
        # Look up human title from 1999 or 1963 if available
        t_title = ""
        disp_title = ""
        m_n = re.search(r"\d+", pm)
        if m_n and m_n.group(0) in tang_1999_lookup:
            r99 = tang_1999_lookup[m_n.group(0)]
            t_title = r99.get("tangutTitle") or ""
            tls = r99.get("titleLines") or []
            disp_title = " / ".join(tls[1:3]) if len(tls) > 1 else (tls[0] if tls else "")
        xrefs = []
        if row.get("cat1999"):
            xrefs.append(f"1999 Cat. {row['cat1999']}")
        if row.get("inv1999"):
            xrefs.append(f"1999 Inv.No. {row['inv1999']}")
        if row.get("cat1963"):
            xrefs.append(f"1963 No. {row['cat1963']}")
        if row.get("inv1963"):
            xrefs.append(f"1963 Inv.No. {row['inv1963']}")
        extra_entries.append({
            "catalogSource": "iom_pressmarks",
            "collection": "俄藏 ТАНГ／Tang. 特藏號總表（魏安 BabelStone）",
            "section": "聖彼得堡東方所特藏號 ↔ 1999/1963 目錄 ↔ Inv. 登記號對照",
            "callNumber": pm,
            "title": disp_title or f"IOM RAS {pm}",
            "tangutTitle": t_title,
            "volumePage": f"Tang. {num}",
            "catalogPage": int(m_n.group(0)) if m_n else 0,
            "pdfPage": 0,
            "crossRefs": " · ".join(xrefs),
            "description": "",
            "externalUrl": f"{BS_BASE}IOM_Pressmarks.html#Tang_{num}",
            "idpUrl": "",
            "eapUrl": "",
        })

    # 6. BabelStone IOM Inventory Numbers (Инв. / Inv. 4,097 entries)
    for row in bs1["invNos"]:
        inv = str(row["inv"]).strip()
        pm = row.get("pressmark") or ""
        t_title = ""
        disp_title = ""
        m_pm = re.search(r"Tang\.?\s*(\d+)", pm, re.I)
        if m_pm and m_pm.group(1) in tang_1999_lookup:
            r99 = tang_1999_lookup[m_pm.group(1)]
            t_title = r99.get("tangutTitle") or ""
            tls = r99.get("titleLines") or []
            disp_title = " / ".join(tls[1:3]) if len(tls) > 1 else ""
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

    # 7. BabelStone General Index of Tangut Titles (491 entries)
    for idx, row in enumerate(bs1["tangutTitles"], 1):
        others = [ln for ln in row.get("otherTitles") or [] if ln]
        # Skip pure Gong/West Latin phonetic lines when choosing display title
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

    # 8. British Library EAP140 Digitized Tangut Manuscripts (213 entries)
    for idx, row in enumerate(bs1["eap140"], 1):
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

    print(f"Prepared {len(extra_entries)} supplementary entries across 8 catalogs.")

    # ==================== Update Local SQLite cleanly & idempotently ====================
    backup_path = SQLITE_PATH + ".bak_pre_unified"
    if not os.path.exists(backup_path):
        shutil.copy2(SQLITE_PATH, backup_path)
        print("Backed up original SQLite ->", backup_path)

    # Work on a local copy in /tmp then atomically replace on Google Drive (fast & safe!)
    tmp_db = "/tmp/tangut_catalog_unified_build.sqlite"
    shutil.copy2(SQLITE_PATH, tmp_db)
    db = sqlite3.connect(tmp_db)
    db.execute("PRAGMA journal_mode = OFF")
    db.execute("PRAGMA synchronous = OFF")

    # Ensure new columns exist on catalog_entries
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

    # Remove previously inserted non-zhang2024 entries so script is 100% idempotent
    db.execute("DELETE FROM catalog_entries WHERE catalog_source != 'zhang2024'")

    # Cross-enrich Zhang 2024 Russian Inv rows using BabelStone IOM_Inv_Nos
    enriched_count = 0
    z_rows = db.execute(
        "SELECT id, collection, section, call_number, title, volume_page FROM catalog_entries WHERE catalog_source = 'zhang2024'"
    ).fetchall()
    zhang_enrichment_for_web = {}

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
                if m_pm and m_pm.group(1) in tang_1999_lookup:
                    t_title = tang_1999_lookup[m_pm.group(1)].get("tangutTitle") or ""
                    ext_url = f"{BS_BASE}1999_Catalog.html#Tang_{m_pm.group(1)}"
                else:
                    ext_url = f"{BS_BASE}IOM_Inv_Nos.html#Inv_{inv_k}"
                idp_url = hit.get("idpUrl") or ""
                eap_url = hit.get("eapUrl") or ""
                zhang_enrichment_for_web[call_no] = {
                    "x": xref_str,
                    "t": t_title,
                    "u": ext_url,
                    "i": idp_url,
                    "e": eap_url,
                }
        blob = norm_search(" ".join([coll or "", sec or "", call_no or "", title or "", t_title, xref_str, vol_page or ""]))
        db.execute(
            """UPDATE catalog_entries
               SET tangut_title = ?, cross_refs = ?, external_url = ?, idp_url = ?, eap_url = ?, search_blob_lower = ?
               WHERE id = ?""",
            (t_title, xref_str, ext_url, idp_url, eap_url, blob, rid),
        )

    print(f"Cross-enriched {enriched_count} Zhang 2024 Russian Inv.No rows with BabelStone Tang/1963/1999/IDP/EAP links.")

    # Insert all supplementary catalog entries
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

    # Rebuild FTS index
    db.execute("DELETE FROM catalog_fts")
    db.execute("INSERT INTO catalog_fts (entry_id, content) SELECT id, search_blob_lower FROM catalog_entries")

    total_entries = db.execute("SELECT COUNT(*) FROM catalog_entries").fetchone()[0]
    zhang_entries = db.execute("SELECT COUNT(*) FROM catalog_entries WHERE catalog_source = 'zhang2024'").fetchone()[0]

    # Update catalog_meta
    meta_updates = {
        "title": "存世西夏文獻檢索",
        "editor": "張恩輔（2024《總目録》）· 戈爾巴切娃／克恰諾夫（1963）· 西田龍雄（1977）· 克恰諾夫（1999）· 惠宏／段玉泉（2015）· 魏安 BabelStone",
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
    # Compact array representation for docs/webdata/tangut_catalog_extra.json.gz
    # Columns: [srcId, colIdx, section, callNo, title, tangutTitle, volPage, catPage, crossRefs, desc, extUrl, idpUrl, eapUrl]
    col_names = []
    col_to_idx = {}
    compact_rows = []
    for e in extra_entries:
        cn = e["collection"]
        if cn not in col_to_idx:
            col_to_idx[cn] = len(col_names)
            col_names.append(cn)
        # Keep online descriptions concise (~240 chars) for fast loading & fair-use scholarly index
        desc_web = e["description"]
        if e["catalogSource"] == "jieti2015" and len(desc_web) > 260:
            desc_web = desc_web[:260].rstrip() + "…"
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

    # Compact Inv concordance map for enriching Zhang 2024 rows on the fly in docs/app.js!
    # invKey -> [crossRefs, tangutTitle, extUrl, idpUrl, eapUrl]
    inv_web_map = {}
    for inv_k, row in inv_lookup.items():
        pm = row.get("pressmark") or ""
        parts = []
        if pm: parts.append(pm)
        if row.get("cat1999"): parts.append(f"1999 Cat. {row['cat1999']}")
        if row.get("cat1963"): parts.append(f"1963 No. {row['cat1963']}")
        if row.get("eap"): parts.append(row["eap"])
        m_pm = re.search(r"Tang\.?\s*(\d+)", pm, re.I)
        tt = tang_1999_lookup[m_pm.group(1)].get("tangutTitle", "") if (m_pm and m_pm.group(1) in tang_1999_lookup) else ""
        eu = f"{BS_BASE}1999_Catalog.html#Tang_{m_pm.group(1)}" if (m_pm and m_pm.group(1) in tang_1999_lookup) else f"{BS_BASE}IOM_Inv_Nos.html#Inv_{inv_k}"
        inv_web_map[inv_k] = [" · ".join(parts), tt, eu, row.get("idpUrl") or "", row.get("eapUrl") or ""]

    payload = {
        "version": "2026.12",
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
