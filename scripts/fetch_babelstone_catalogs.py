#!/usr/bin/env python3
"""
Fetch and parse all 11 Andrew West (BabelStone) Tangut manuscript catalog HTML pages
into clean, lossless JSON for `build_tangut_unified_catalog.py`:

  1. 1963_Catalog.html         -> Gorbacheva & Kyčanov 1963 (405 entries)
  2. 1999_Catalog.html         -> Kyčanov 1999:
                                  - Table of Titles (370 titles)
                                  - 26 Russian/English/Tangut sections
                                  - Catalogue Entries (768 detailed physical entries w/ pages, format, cm, leaves, IDP/EAP)
                                  - Appendix: Unidentified Items (Tang. 334 IDP/EAP items)
                                  - Notes 1-29
  3. 1999_Sanskrit_index.html  -> Sanskrit titles index (for enriching 1999 entries)
  4. 1999_Tibetan_index.html   -> Tibetan Tohoku + Unicode + Wylie index (for enriching 1999 entries)
  5. 1999_Images.html          -> Kyčanov 1999 plate images index pp. 741-792
  6. Nishida_Catalog.html      -> Nishida Tatsuo 1977 (314 entries)
  7. IOM_Pressmarks.html       -> Full rowspan-expanded IOM Tang. pressmarks (471 entries, zero dropped continuations)
  8. IOM_Inv_Nos.html          -> Full IOM Inventory Numbers (4,097 entries)
  9. TangutTitles.html         -> General Index of Tangut Titles (491 entries)
 10. EAP140.html               -> British Library EAP140 digitized manuscripts (213 entries)
 11. Tangut_Tripitaka.html     -> Eric Grinstead 1971 The Tangut Tripiṭaka Vols. 1-9 (185 entries)

Usage:
  python3 scripts/fetch_babelstone_catalogs.py --raw-dir /tmp/bs_raw --out-dir /tmp/bs_parsed
  python3 scripts/fetch_babelstone_catalogs.py --fetch --raw-dir /tmp/bs_raw --out-dir /tmp/bs_parsed
"""

import argparse
import html as html_mod
import json
import os
import re
import urllib.request
from html.parser import HTMLParser

BS_BASE = "https://www.babelstone.co.uk/Tangut/"
PAGES = [
    "1963_Catalog.html",
    "1999_Catalog.html",
    "1999_Sanskrit_index.html",
    "1999_Tibetan_index.html",
    "1999_Images.html",
    "Nishida_Catalog.html",
    "IOM_Pressmarks.html",
    "IOM_Inv_Nos.html",
    "TangutTitles.html",
    "EAP140.html",
    "Tangut_Tripitaka.html",
]

TANGUT_CHAR_RE = re.compile(r"[\U00017000-\U000187FF\U00018D00-\U00018D7F]")


def clean_ws(s: str) -> str:
    return re.sub(r"\s+", " ", html_mod.unescape(s or "")).strip()


def strip_tags(frag: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", frag, flags=re.I)
    s = re.sub(r"</p\s*>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    lines = [clean_ws(ln) for ln in s.splitlines()]
    return "\n".join(ln for ln in lines if ln)


def extract_links(frag: str) -> list[dict]:
    out = []
    for m in re.finditer(r'<a\b([^>]*)>(.*?)</a>', frag, flags=re.I | re.S):
        attrs = m.group(1)
        hm = re.search(r'href\s*=\s*["\']([^"\']+)["\']', attrs, flags=re.I)
        if not hm:
            continue
        href = html_mod.unescape(hm.group(1)).strip()
        txt = clean_ws(re.sub(r"<[^>]+>", " ", m.group(2)))
        tm = re.search(r'title\s*=\s*["\']([^"\']+)["\']', attrs, flags=re.I)
        title = html_mod.unescape(tm.group(1)).strip() if tm else ""
        out.append({"href": href, "text": txt, "title": title})
    return out


class RichGridTableParser(HTMLParser):
    """
    Parse top-level <table> elements preserving:
      - cell tag ('th' or 'td')
      - cell lines (splitting on <p>, <br>, <div>)
      - cell full text
      - cell links ({href, text, title})
      - cell rowspan / colspan
      - row/cell anchor id or <a name="...">
      - preceding heading (h2/h3)
    """

    def __init__(self):
        super().__init__()
        self.tables = []
        self.depth = 0
        self.cur_table = None
        self.cur_row = None
        self.cur_cell = None
        self.in_a = False
        self.cur_a = None
        self.in_heading = False
        self.cur_heading_buf = []
        self.last_heading = ""

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        ad = {k.lower(): (v or "") for k, v in attrs}
        if tag in ("h2", "h3") and self.depth == 0:
            self.in_heading = True
            self.cur_heading_buf = []
        if tag == "table":
            self.depth += 1
            if self.depth == 1:
                self.cur_table = {"heading": self.last_heading, "rows": []}
                self.tables.append(self.cur_table)
        elif tag == "tr" and self.depth == 1 and self.cur_table is not None:
            self.cur_row = {"id": ad.get("id", ""), "cells": []}
        elif tag in ("td", "th") and self.depth == 1 and self.cur_row is not None:
            rs = int(ad["rowspan"]) if ad.get("rowspan", "").isdigit() else 1
            cs = int(ad["colspan"]) if ad.get("colspan", "").isdigit() else 1
            self.cur_cell = {
                "tag": tag,
                "id": ad.get("id", ""),
                "rowspan": rs,
                "colspan": cs,
                "lines": [[]],
                "links": [],
                "spans": [],
            }
        elif self.cur_cell is not None:
            if tag in ("p", "br", "div", "li"):
                if self.cur_cell["lines"][-1]:
                    self.cur_cell["lines"].append([])
            elif tag == "a":
                if ad.get("name") and not self.cur_cell["id"]:
                    self.cur_cell["id"] = ad["name"]
                if ad.get("id") and not self.cur_cell["id"]:
                    self.cur_cell["id"] = ad["id"]
                if ad.get("href"):
                    self.in_a = True
                    self.cur_a = {"href": ad["href"], "title": ad.get("title", ""), "buf": []}

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in ("h2", "h3") and self.in_heading:
            self.last_heading = clean_ws("".join(self.cur_heading_buf))
            self.in_heading = False
        if tag == "a" and self.in_a and self.cur_cell is not None:
            self.cur_cell["links"].append({
                "href": self.cur_a["href"],
                "title": self.cur_a["title"],
                "text": clean_ws("".join(self.cur_a["buf"])),
            })
            self.in_a = False
            self.cur_a = None
        elif tag in ("p", "div", "li") and self.cur_cell is not None:
            if self.cur_cell["lines"][-1]:
                self.cur_cell["lines"].append([])
        elif tag in ("td", "th") and self.depth == 1 and self.cur_cell is not None:
            lines = [clean_ws("".join(parts)) for parts in self.cur_cell["lines"]]
            lines = [ln for ln in lines if ln]
            self.cur_cell["lines"] = lines
            self.cur_cell["text"] = " ".join(lines)
            self.cur_row["cells"].append(self.cur_cell)
            self.cur_cell = None
        elif tag == "tr" and self.depth == 1 and self.cur_row is not None:
            if self.cur_row["cells"]:
                self.cur_table["rows"].append(self.cur_row)
            self.cur_row = None
        elif tag == "table" and self.depth > 0:
            self.depth -= 1
            if self.depth == 0:
                self.cur_table = None

    def handle_data(self, data):
        if self.in_heading:
            self.cur_heading_buf.append(data)
        if self.cur_cell is not None:
            self.cur_cell["lines"][-1].append(data)
            if self.in_a and self.cur_a is not None:
                self.cur_a["buf"].append(data)


def expand_table_grid(rows: list[dict]) -> list[list[dict]]:
    """Expand HTML rowspan/colspan into a dense 2D grid of cell dicts (preserving provenance)."""
    grid = []
    # active spans: col_idx -> (remaining_rows, cell_dict)
    active = {}
    for row in rows:
        out_row = []
        col = 0
        cell_iter = iter(row["cells"])
        while True:
            if col in active:
                rem, cdict = active[col]
                out_row.append({**cdict, "_inherited": True})
                if rem - 1 > 0:
                    active[col] = (rem - 1, cdict)
                else:
                    del active[col]
                col += 1
                continue
            try:
                cell = next(cell_iter)
            except StopIteration:
                # fill any trailing active spans at higher col indices
                if any(k >= col for k in active):
                    max_k = max(active.keys())
                    while col <= max_k:
                        if col in active:
                            rem, cdict = active[col]
                            out_row.append({**cdict, "_inherited": True})
                            if rem - 1 > 0:
                                active[col] = (rem - 1, cdict)
                            else:
                                del active[col]
                        else:
                            out_row.append({"tag": "td", "lines": [], "text": "", "links": [], "id": "", "_inherited": True})
                        col += 1
                break
            rs = cell.get("rowspan", 1)
            cs = cell.get("colspan", 1)
            for dc in range(cs):
                c_copy = {**cell, "_inherited": False}
                out_row.append(c_copy)
                if rs > 1:
                    active[col + dc] = (rs - 1, cell)
            col += cs
        grid.append(out_row)
    return grid


def split_tangut_title_lines(lines: list[str]) -> tuple[str, list[str]]:
    if not lines:
        return "", []
    if TANGUT_CHAR_RE.search(lines[0]):
        return lines[0], lines[1:]
    # Sometimes Tangut chars sit at start of line 0 followed by reconstruction
    return "", lines


def parse_1963(html: str) -> list[dict]:
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for row in p.tables[0]["rows"]:
        cells = row["cells"]
        if len(cells) < 4 or cells[0]["tag"] == "th":
            continue
        no = cells[0]["text"]
        if not re.search(r"\d", no):
            continue
        t_title, rest_lines = split_tangut_title_lines(cells[1]["lines"])
        out.append({
            "no": no,
            "anchor": cells[0]["id"] or f"No_{no}",
            "tangutTitle": t_title,
            "titleLines": rest_lines,
            "invNos": cells[2]["text"],
            "cat1999": cells[3]["text"],
            "links": cells[3]["links"],
        })
    return out


def parse_nishida(html: str) -> list[dict]:
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for tb in p.tables:
        for row in tb["rows"]:
            cells = row["cells"]
            if len(cells) < 3 or cells[0]["tag"] == "th":
                continue
            no = cells[0]["text"]
            if not re.search(r"\d", no):
                continue
            t_title, rest_lines = split_tangut_title_lines(cells[1]["lines"])
            out.append({
                "no": no,
                "anchor": cells[0]["id"] or f"No_{no}",
                "tangutTitle": t_title,
                "titleLines": rest_lines,
                "copies": cells[2]["lines"],
            })
    return out


def parse_1999_sanskrit(html: str) -> list[dict]:
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for tb in p.tables:
        data_rows = [r for r in tb["rows"] if any(c["tag"] == "td" for c in r["cells"])]
        for row in expand_table_grid(data_rows):
            if len(row) < 4:
                continue
            skt = row[0]["text"]
            zh = row[1]["text"]
            pms = [ln for ln in row[2]["lines"] if ln]
            cat_nos = row[3]["text"]
            if skt:
                out.append({"sanskrit": skt, "chinese": zh, "pressmarks": pms, "catNos": cat_nos})
    return out


def parse_1999_tibetan(html: str) -> list[dict]:
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for tb in p.tables:
        data_rows = [r for r in tb["rows"] if any(c["tag"] == "td" for c in r["cells"])]
        for row in expand_table_grid(data_rows):
            if len(row) < 5:
                continue
            toh = row[0]["text"]
            tib_lines = row[1]["lines"]
            tib_unicode = tib_lines[0] if tib_lines else ""
            tib_wylie = tib_lines[1] if len(tib_lines) > 1 else ""
            zh = row[2]["text"]
            pms = [ln for ln in row[3]["lines"] if ln]
            cat_nos = row[4]["text"]
            if tib_unicode or tib_wylie:
                out.append({
                    "tohoku": toh,
                    "tibetan": tib_unicode,
                    "wylie": tib_wylie,
                    "chinese": zh,
                    "pressmarks": pms,
                    "catNos": cat_nos,
                })
    return out


def parse_1999_images(html: str) -> list[dict]:
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for tb in p.tables:
        for row in tb["rows"]:
            cells = row["cells"]
            if len(cells) < 4 or cells[0]["tag"] == "th":
                continue
            page = cells[0]["text"]
            ref_txt = cells[1]["text"]
            zh = cells[2]["text"]
            img_href = cells[3]["links"][0]["href"] if cells[3]["links"] else ""
            cat_m = re.search(r"No\.?\s*(\d+)", ref_txt)
            pm_m = re.search(r"Tang\.?\s*[\d,\sA-Z()]+", ref_txt)
            out.append({
                "page": page,
                "ref": ref_txt,
                "catNo": int(cat_m.group(1)) if cat_m else None,
                "pressmark": pm_m.group(0).strip() if pm_m else "",
                "chinese": zh,
                "imageUrl": (BS_BASE + img_href) if img_href and not img_href.startswith("http") else img_href,
            })
    return out


def parse_1999_full(html: str) -> dict:
    # 1. Table #0 (370 titles) & Table #1 (26 sections)
    p = RichGridTableParser()
    p.feed(html)
    titles = []
    for row in p.tables[0]["rows"]:
        cells = row["cells"]
        if len(cells) < 4 or cells[0]["tag"] == "th":
            continue
        pm = cells[0]["text"]
        anchor = ""
        if cells[0]["links"]:
            href = cells[0]["links"][0]["href"]
            if "#" in href:
                anchor = href.split("#", 1)[1]
        ent_no = cells[1]["text"]
        t_title, rest_lines = split_tangut_title_lines(cells[2]["lines"])
        titles.append({
            "pressmark": pm,
            "anchor": anchor,
            "entries": ent_no,
            "tangutTitle": t_title,
            "titleLines": rest_lines,
            "refs": cells[3]["lines"],
            "links": cells[3]["links"],
        })

    sections = []
    if len(p.tables) > 1:
        for row in p.tables[1]["rows"]:
            cells = row["cells"]
            if len(cells) < 4 or cells[0]["tag"] == "th":
                continue
            sec_num = cells[0]["text"]
            rng = cells[1]["text"]
            ru = cells[2]["text"]
            en = cells[3]["text"]
            tg = cells[4]["text"] if len(cells) > 4 else ""
            m_rng = re.match(r"(\d+)(?:\s*[–\-]\s*(\d+))?", rng)
            if m_rng:
                lo = int(m_rng.group(1))
                hi = int(m_rng.group(2) or m_rng.group(1))
                sections.append({
                    "secNum": int(sec_num) if sec_num.isdigit() else 0,
                    "startNo": lo,
                    "endNo": hi,
                    "range": rng,
                    "russian": ru,
                    "english": en,
                    "tangut": tg,
                })

    def lookup_section(no_int: int) -> str:
        for s in sections:
            if s["startNo"] <= no_int <= s["endNo"]:
                tg_part = f" ({s['tangut']})" if s["tangut"] else ""
                return f"{s['secNum']}. {s['english']} / {s['russian']}{tg_part}"
        return "俄藏西夏文佛教文獻（Kyčanov 1999）"

    # Attach exact section to each of the 370 title rows
    for t in titles:
        m_first = re.search(r"(\d+)", t["entries"])
        t["section"] = lookup_section(int(m_first.group(1))) if m_first else ""

    # 2. Parse Catalogue Entries (h2/h3/h4 blocks from Catalogue Entries -> Appendix)
    # and Appendix (Unidentified Items) and Notes (Notes 1..29)
    m_cat = re.search(r'<h2[^>]*id=["\']Catalogue["\']|<h2[^>]*>\s*Catalogue Entries\s*</h2>', html, re.I)
    m_app = re.search(r'<h2[^>]*>\s*Appendix\s*:\s*Unidentified Items\s*</h2>', html, re.I)
    m_notes = re.search(r'<h2[^>]*id=["\']Notes["\']|<h2[^>]*>\s*Notes\s*</h2>', html, re.I)
    m_idx = re.search(r'<h2[^>]*id=["\']Indexes["\']|<h2[^>]*>\s*Indexes\s*</h2>', html, re.I)

    entries_768 = []
    if m_cat and m_app:
        body = html[m_cat.end():m_app.start()]
        # Split by <h3 ...> blocks (each pressmark group)
        h3_matches = list(re.finditer(r'<h3\b([^>]*)>(.*?)</h3>', body, re.I | re.S))
        for i, hm in enumerate(h3_matches):
            h3_attrs = hm.group(1)
            id_m = re.search(r'id\s*=\s*["\']([^"\']+)["\']', h3_attrs, re.I)
            pm_anchor = id_m.group(1) if id_m else ""
            pm_text = clean_ws(re.sub(r"<[^>]+>", " ", hm.group(2)))
            chunk_end = h3_matches[i + 1].start() if i + 1 < len(h3_matches) else len(body)
            chunk = body[hm.end():chunk_end]

            # Header before first <h4
            h4_matches = list(re.finditer(r'<h4\b([^>]*)>(.*?)</h4>', chunk, re.I | re.S))
            head_html = chunk[:h4_matches[0].start()] if h4_matches else chunk
            head_lines = [ln for ln in strip_tags(head_html).splitlines() if ln]
            t_title, rest_lines = split_tangut_title_lines(head_lines)

            for j, h4m in enumerate(h4_matches):
                h4_attrs = h4m.group(1)
                h4_id_m = re.search(r'id\s*=\s*["\']([^"\']+)["\']', h4_attrs, re.I)
                no_anchor = h4_id_m.group(1) if h4_id_m else ""
                h4_txt = clean_ws(re.sub(r"<[^>]+>", " ", h4m.group(2)))
                no_m = re.search(r"Nos?\.?\s*(\d+[a-z]?(?:\s*[–\-]\s*\d+)?)", h4_txt)
                pg_m = re.search(r"\(pp?\.?\s*(\d+(?:\s*[–\-]\s*\d+)?)\)", h4_txt)
                no_label = no_m.group(1).strip() if no_m else ""
                no_int = int(re.match(r"(\d+)", no_label).group(1)) if no_label else 0
                page_label = pg_m.group(1).strip() if pg_m else ""
                page_int = int(re.match(r"(\d+)", page_label).group(1)) if page_label else 0
                sub_end = h4_matches[j + 1].start() if j + 1 < len(h4_matches) else len(chunk)
                sub_html = chunk[h4m.end():sub_end]

                items = []
                img_urls = []
                idp_urls = []
                eap_urls = []
                for pm_blk in re.finditer(r"<p\b[^>]*>(.*?)</p>", sub_html, re.I | re.S):
                    p_inner = pm_blk.group(1)
                    links = extract_links(p_inner)
                    for lk in links:
                        if "Kychanov/" in lk["href"] or lk["href"].endswith(".png"):
                            u = lk["href"] if lk["href"].startswith("http") else (BS_BASE + lk["href"])
                            if u not in img_urls:
                                img_urls.append(u)
                        elif "idp." in lk["href"].lower():
                            if lk["href"] not in idp_urls:
                                idp_urls.append(lk["href"])
                        elif "eap.bl.uk" in lk["href"].lower():
                            if lk["href"] not in eap_urls:
                                eap_urls.append(lk["href"])
                    txt = clean_ws(re.sub(r"<[^>]+>", " ", p_inner))
                    if txt:
                        items.append(txt)

                entries_768.append({
                    "no": no_int,
                    "noLabel": no_label or str(no_int),
                    "anchor": no_anchor or f"No_{no_label or no_int}",
                    "page": page_int,
                    "pageLabel": page_label,
                    "pressmark": pm_text,
                    "pmAnchor": pm_anchor,
                    "section": lookup_section(no_int),
                    "tangutTitle": t_title,
                    "titleLines": rest_lines,
                    "items": items,
                    "idpUrl": idp_urls[0] if idp_urls else "",
                    "eapUrl": eap_urls[0] if eap_urls else "",
                    "imageUrls": img_urls,
                })

    # 3. Parse Appendix: Unidentified Items
    appendix_items = []
    if m_app and m_notes:
        app_html = html[m_app.end():m_notes.start()]
        cur_pm = "Tang. 334"
        cur_no = ""
        cur_title = "大般若波羅蜜多經 / Mahāprajñāpāramitā-sūtra"
        cur_tangut = "𘜶𘄒𘎑𘏞𗓽𗕥𗸰𗖰𗚩"
        for m in re.finditer(r"<(h3|h4|li|p)\b[^>]*>(.*?)</\1>", app_html, re.I | re.S):
            tag = m.group(1).lower()
            inner = m.group(2)
            txt = clean_ws(re.sub(r"<[^>]+>", " ", inner))
            if tag == "h3":
                cur_pm = txt
            elif tag == "h4":
                cur_no = txt
            elif tag in ("li", "p") and re.search(r"Inv\.?\s*No\.?", txt, re.I):
                links = extract_links(inner)
                idp = next((lk["href"] for lk in links if "idp." in lk["href"].lower()), "")
                eap = next((lk["href"] for lk in links if "eap.bl.uk" in lk["href"].lower()), "")
                inv_m = re.search(r"Inv\.?\s*No\.?\s*([\dA-Za-z]+)", txt, re.I)
                appendix_items.append({
                    "pressmark": cur_pm,
                    "provisionalNo": cur_no,
                    "inv": inv_m.group(1) if inv_m else "",
                    "tangutTitle": cur_tangut,
                    "title": cur_title,
                    "detail": txt,
                    "idpUrl": idp,
                    "eapUrl": eap,
                })

    # 4. Parse Notes 1..29
    notes = []
    if m_notes:
        notes_end = m_idx.start() if m_idx else len(html)
        notes_html = html[m_notes.end():notes_end]
        h4s = list(re.finditer(r"<h4\b([^>]*)>(.*?)</h4>", notes_html, re.I | re.S))
        for i, h4m in enumerate(h4s):
            hdr = clean_ws(re.sub(r"<[^>]+>", " ", h4m.group(2)))
            end_pos = h4s[i + 1].start() if i + 1 < len(h4s) else len(notes_html)
            chunk = notes_html[h4m.end():end_pos]
            paras = [
                clean_ws(re.sub(r"<[^>]+>", " ", pm.group(1)))
                for pm in re.finditer(r"<p\b[^>]*>(.*?)</p>", chunk, re.I | re.S)
            ]
            paras = [x for x in paras if x and x.lower() != "back"]
            pm_m = re.search(r"Tang\.?\s*(\d+)", hdr)
            no_m = re.search(r"No\.?\s*(\d+)", hdr)
            notes.append({
                "header": hdr,
                "tangNum": pm_m.group(1) if pm_m else "",
                "catNo": int(no_m.group(1)) if no_m else None,
                "text": " ".join(paras),
            })

    return {
        "titles": titles,
        "sections": sections,
        "entries": entries_768,
        "appendix": appendix_items,
        "notes": notes,
    }


def parse_iom_pressmarks(html: str) -> list[dict]:
    """
    Full rowspan-aware parser for IOM_Pressmarks.html.
    Recovers ALL 400 continuation rows, ALL 8 (B)/(C) sub-pressmarks, and Tang. 384!
    """
    p = RichGridTableParser()
    p.feed(html)
    tb = p.tables[0]
    data_rows = [r for r in tb["rows"] if any(c["tag"] == "td" for c in r["cells"])]
    grid = expand_table_grid(data_rows)

    # Columns in IOM_Pressmarks.html:
    # 0: Pressmark No. (1..496)
    # 1: 1999 Pressmark (e.g. "Tang. 83 (A)", "Tang. 83 (B)", or blank)
    # 2: 1999 Cat. No.
    # 3: 1999 Inv. No(s).
    # 4: 1963 Cat. No.
    # 5: 1963 Inv. No(s).
    groups = {}
    order = []
    for row in grid:
        if len(row) < 6:
            continue
        num = row[0]["text"].strip()
        pm99 = row[1]["text"].strip()
        cat99 = row[2]["text"].strip()
        inv99 = row[3]["text"].strip()
        cat63 = row[4]["text"].strip()
        inv63 = row[5]["text"].strip()
        # Skip completely empty unused pressmark numbers (e.g. 410, 420, ...)
        if not pm99 and not cat99 and not cat63 and not inv63:
            continue

        # Special case: row 384 inherits col1="Tang. 383" + col2="650" + col3="..." via rowspan on Tang. 383,
        # while col0="384", col4="384", col5="4192, 4375"! Keep it distinct as Tang. 384!
        if pm99 and not row[1].get("_inherited"):
            pressmark = pm99
        elif pm99 and row[1].get("_inherited"):
            # Check whether col0 is also inherited (same Tang. pressmark continuation)
            # OR col0 is a NEW number (like 384 sharing 1999 entry 650 with 383!)
            if row[0].get("_inherited"):
                pressmark = pm99
            else:
                pressmark = f"Tang. {num}"
        else:
            pressmark = f"Tang. {num}"

        # Grab anchor href from col1 link if present
        href99 = ""
        title_attr99 = ""
        if row[1]["links"] and (not row[1].get("_inherited") or row[0].get("_inherited")):
            href99 = row[1]["links"][0]["href"]
            title_attr99 = row[1]["links"][0].get("title", "")
        title_attr63 = ""
        if row[4]["links"]:
            title_attr63 = row[4]["links"][0].get("title", "")

        key = (num, pressmark)
        if key not in groups:
            groups[key] = {
                "num": num,
                "pressmark": pressmark,
                "href99": href99,
                "titleAttr99": title_attr99,
                "titleAttr63": title_attr63,
                "cat1999List": [],
                "inv1999List": [],
                "cat1963List": [],
                "inv1963List": [],
            }
            order.append(key)
        g = groups[key]
        if href99 and not g["href99"]:
            g["href99"] = href99
        if title_attr99 and not g["titleAttr99"]:
            g["titleAttr99"] = title_attr99
        if title_attr63 and not g["titleAttr63"]:
            g["titleAttr63"] = title_attr63
        if cat99 and cat99 not in g["cat1999List"]:
            g["cat1999List"].append(cat99)
        if inv99 and inv99 not in g["inv1999List"]:
            g["inv1999List"].append(inv99)
        if cat63 and cat63 not in g["cat1963List"]:
            g["cat1963List"].append(cat63)
        if inv63 and inv63 not in g["inv1963List"]:
            g["inv1963List"].append(inv63)

    out = []
    for k in order:
        g = groups[k]
        out.append({
            "num": g["num"],
            "pressmark": g["pressmark"],
            "href99": g["href99"],
            "titleAttr99": g["titleAttr99"],
            "titleAttr63": g["titleAttr63"],
            "cat1999": ", ".join(g["cat1999List"]),
            "inv1999": "; ".join(g["inv1999List"]),
            "cat1963": ", ".join(g["cat1963List"]),
            "inv1963": "; ".join(g["inv1963List"]),
            "cat1999Count": len(g["cat1999List"]),
        })
    return out


def parse_iom_inv_nos(html: str) -> list[dict]:
    """
    8-column layout in IOM_Inv_Nos.html:
      0: Inv. No. (master)
      1: 1999 Inv. No.
      2: 1999 Cat. Nos.
      3: 1999 Pressmark (e.g. Tang. 61)
      4: 1963 Cat. No.
      5: 1963 Inv. No.
      6: IDP link
      7: EAP link
    """
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for tb in p.tables:
        for row in tb["rows"]:
            cells = row["cells"]
            if len(cells) < 6 or cells[0]["tag"] == "th":
                continue
            inv = cells[0]["text"].strip()
            if not inv:
                continue
            cat99 = cells[2]["text"].strip()
            pm = cells[3]["text"].strip()
            cat63 = cells[4]["text"].strip()
            idp_url = ""
            eap_url = ""
            eap_txt = ""
            if len(cells) > 6:
                for lk in cells[6]["links"]:
                    if lk["href"]:
                        idp_url = lk["href"]
                        break
            if len(cells) > 7:
                for lk in cells[7]["links"]:
                    if lk["href"]:
                        eap_url = lk["href"]
                        eap_txt = lk["text"] or eap_txt
                        break
                if not eap_txt and "EAP140" in cells[7]["text"]:
                    m = re.search(r"EAP140[^\s,]*", cells[7]["text"])
                    if m:
                        eap_txt = m.group(0)
            out.append({
                "inv": inv,
                "pressmark": pm,
                "cat1999": cat99,
                "cat1963": cat63,
                "eap": eap_txt,
                "idpUrl": idp_url,
                "eapUrl": eap_url,
            })
    return out


def parse_tangut_titles(html: str) -> list[dict]:
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for tb in p.tables:
        for row in tb["rows"]:
            cells = row["cells"]
            if len(cells) != 3 or cells[0]["tag"] == "th":
                continue
            t_title, rest_lines = split_tangut_title_lines(cells[0]["lines"])
            if not t_title:
                continue
            out.append({
                "tangutTitle": t_title,
                "otherTitles": rest_lines,
                "copies": cells[1]["text"],
                "refs": cells[2]["lines"],
            })
    return out


def parse_eap140(html: str) -> list[dict]:
    p = RichGridTableParser()
    p.feed(html)
    # Table #1 has the 213 detailed items (some Pt 2 rows use rowspan on cols 1..5!)
    tb = p.tables[1] if len(p.tables) > 1 else p.tables[0]
    data_rows = [r for r in tb["rows"] if any(c["tag"] == "td" for c in r["cells"])]
    grid = expand_table_grid(data_rows)
    out = []
    for row in grid:
        if len(row) < 6:
            continue
        eap_no = row[0]["text"].strip()
        if not eap_no.startswith("EAP140"):
            continue
        eap_url = row[0]["links"][0]["href"] if row[0]["links"] else ""
        title = row[1]["text"].strip()
        chapter = "" if row[2].get("_inherited") else row[2]["text"].strip()
        inv = row[3]["text"].strip()
        pm = row[4]["text"].strip()
        idp_url = next((lk["href"] for lk in row[4]["links"] if "idp." in lk["href"].lower()), "")
        cat99 = row[5]["text"].strip()
        out.append({
            "eapNo": eap_no,
            "eapUrl": eap_url,
            "title": title,
            "chapter": chapter,
            "inv": inv,
            "pressmark": pm,
            "idpUrl": idp_url,
            "cat1999": cat99,
        })
    return out


def parse_tangut_tripitaka(html: str) -> list[dict]:
    """Parse Eric Grinstead 1971 The Tangut Tripiṭaka (Vols. 1-9, all 185 rows with rowspan expansion)."""
    p = RichGridTableParser()
    p.feed(html)
    out = []
    for ti, tb in enumerate(p.tables, 1):
        vol_heading = tb["heading"] or f"Table {ti}"
        data_rows = [r for r in tb["rows"] if any(c["tag"] == "td" for c in r["cells"])]
        for row in expand_table_grid(data_rows):
            if len(row) < 4:
                continue
            taisho = row[0]["text"].strip()
            title_lines = row[1]["lines"]
            title_links = row[1]["links"]
            chapter = row[2]["text"].strip()
            page = row[3]["text"].strip()
            pm_refs = []
            ext_url = ""
            for lk in title_links:
                if lk.get("title") and "Tang." in lk["title"]:
                    pm_refs.append(lk["title"])
                if "1999_Catalog.html" in lk["href"] and not ext_url:
                    ext_url = BS_BASE + lk["href"]
            if not title_lines and not taisho and not chapter:
                continue
            out.append({
                "volume": vol_heading,
                "taisho": taisho,
                "titleLines": title_lines,
                "chapter": chapter,
                "page": page,
                "pressmarks": pm_refs,
                "extUrl": ext_url or f"{BS_BASE}Tangut_Tripitaka.html",
            })
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", required=True, help="Directory holding raw BabelStone HTML pages")
    ap.add_argument("--out-dir", required=True, help="Output directory for parsed JSON")
    ap.add_argument("--fetch", action="store_true", help="Download fresh HTML from babelstone.co.uk")
    args = ap.parse_args()

    os.makedirs(args.raw_dir, exist_ok=True)
    os.makedirs(args.out_dir, exist_ok=True)

    if args.fetch:
        for fn in PAGES:
            url = BS_BASE + fn
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            data = urllib.request.urlopen(req, timeout=30).read()
            with open(os.path.join(args.raw_dir, fn), "wb") as f:
                f.write(data)
            print(f"Fetched {fn} ({len(data)} bytes)")

    def load(fn: str) -> str:
        with open(os.path.join(args.raw_dir, fn), encoding="utf-8", errors="ignore") as f:
            return f.read()

    cat1963 = parse_1963(load("1963_Catalog.html"))
    cat1999_full = parse_1999_full(load("1999_Catalog.html"))
    skt1999 = parse_1999_sanskrit(load("1999_Sanskrit_index.html"))
    tib1999 = parse_1999_tibetan(load("1999_Tibetan_index.html"))
    img1999 = parse_1999_images(load("1999_Images.html"))
    nishida = parse_nishida(load("Nishida_Catalog.html"))
    pressmarks = parse_iom_pressmarks(load("IOM_Pressmarks.html"))
    inv_nos = parse_iom_inv_nos(load("IOM_Inv_Nos.html"))
    tangut_titles = parse_tangut_titles(load("TangutTitles.html"))
    eap140 = parse_eap140(load("EAP140.html"))
    tripitaka = parse_tangut_tripitaka(load("Tangut_Tripitaka.html"))

    bundle = {
        "cat1963": cat1963,
        "cat1999": cat1999_full["titles"],
        "cat1999Sections": cat1999_full["sections"],
        "cat1999Entries": cat1999_full["entries"],
        "cat1999Appendix": cat1999_full["appendix"],
        "cat1999Notes": cat1999_full["notes"],
        "cat1999Sanskrit": skt1999,
        "cat1999Tibetan": tib1999,
        "cat1999Images": img1999,
        "nishida": nishida,
        "pressmarks": pressmarks,
        "invNos": inv_nos,
        "tangutTitles": tangut_titles,
        "eap140": eap140,
        "grinstead1971": tripitaka,
    }

    out_path = os.path.join(args.out_dir, "babelstone_full.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(bundle, f, ensure_ascii=False, indent=2)

    print("=== PARSED BABELSTONE FULL BUNDLE ===")
    for k, v in bundle.items():
        print(f"  {k:20s}: {len(v):5d}")
    print(f"Wrote -> {out_path}")


if __name__ == "__main__":
    main()
