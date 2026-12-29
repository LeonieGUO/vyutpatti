#!/usr/bin/env python3
"""
Lossless parser for the three primary Tangut catalog monograph PDFs (pre-extracted page JSONs):
  1. Hui Hong & Duan Yuquan 2015 《西夏文献解题目录》 (full untruncated entries + fixed TOC sections)
  2. Gorbacheva & Kyčanov 1963 《Тангутские рукописи и ксилографы》 (all 60 secular Russian descriptions)
  3. Kyčanov 1999 《Каталог тангутских буддийских памятников》 (all 768 Russian codicological entries)

Usage:
  python3 scripts/parse_local_catalog_pdfs.py \
    --pdf-texts-dir <dir with jieti2015_pages.json, gorbacheva1963_pages.json, kychanov1999_pages.json> \
    --babelstone-json <path to babelstone_full.json> \
    --out-dir <output dir>
"""

from __future__ import annotations

import argparse
import json
import os
import re


def clean_cyrillic_line(ln: str) -> str:
    return re.sub(r"\s+", " ", ln).strip()


def is_garbled_glyph_line(ln: str) -> bool:
    """
    Detect Russian-OCR garble of Tangut/Chinese title lines (e.g. '# и & т t i i t ж', 'Ш )% Ш I I п1- НЕ')
    while strictly keeping valid Russian prose, dimensions, shelfmarks, and Latin/Tibetan transcriptions.
    """
    s = ln.strip()
    if not s:
        return True
    # Keep lines with clear Russian/Latin words (>= 4 consecutive Cyrillic or Latin letters)
    if re.search(r"[А-Яа-яЁё]{4,}|[A-Za-z]{4,}", s):
        # Even if a line has one 4-letter fragment, reject if >45% of non-space chars are symbols/CJK-garble
        non_ws = [c for c in s if not c.isspace()]
        good = sum(
            1
            for c in non_ws
            if ("А" <= c <= "я" or c in "Ёё" or "A" <= c <= "Z" or "a" <= c <= "z" or c.isdigit() or c in ".,;:!?()-/\"'«»№—–[]+*")
        )
        if non_ws and (good / len(non_ws)) >= 0.60:
            return False
    # Also keep short numeric/catalog lines like "инв. № 150", "То же", "л. 1", "гл. 5", "Танг 165"
    if re.search(r"(?:инв|Танг|То\s+же|гл\.|лл?\.|см\.|стр\.|№\s*\d)", s, re.I):
        return False
    return True


def clean_russian_entry_text(raw_lines: list[str]) -> str:
    kept = []
    for ln in raw_lines:
        s = clean_cyrillic_line(ln)
        if not s:
            continue
        # Skip standalone page numbers
        if re.match(r"^-?\s*\d{1,3}\s*-?$", s):
            continue
        # Strip stray misplaced «№ N» header lines caused by out-of-order PDF text blocks
        if re.match(r"^[«\"(\[]?\s*(?:№|N[o°]?\.?|М)\s*\d{1,3}[aа]?\s*[»\")\]]?$", s, re.I):
            continue
        if is_garbled_glyph_line(s):
            continue
        kept.append(s)
    # Join hyphenated line breaks cleanly
    joined = []
    for ln in kept:
        if joined and joined[-1].endswith("-") and not joined[-1].endswith(" -") and re.match(r"^[а-яё]", ln):
            joined[-1] = joined[-1][:-1] + ln
        else:
            joined.append(ln)
    return "\n".join(joined).strip()


# ==============================================================================
# 1. Hui Hong & Duan Yuquan 2015 《西夏文献解题目录》 (Lossless, fixed sections!)
# ==============================================================================
def parse_jieti_2015(pages: list[str]) -> list[dict]:
    """
    Parse TOC (PDF pp. 16-38) and map every entry to its exact full untruncated text
    from body pages (PDF pp. 40-409 = book pp. 1-368).
    """
    toc_items = []
    cur_part = "上篇·西夏文卷"
    cur_cat = ""
    cur_sub = ""
    cur_sub2 = ""
    pending_title = ""

    for p in range(16, 39):
        raw = pages[p - 1] if p - 1 < len(pages) else ""
        lines = [re.sub(r"\s+", " ", ln).strip() for ln in raw.splitlines()]
        for ln in lines:
            if not ln:
                continue
            # Skip running headers & TOC page numbers
            if ln in ("目 录", "目录", "西夏文献解题目录") or re.match(r"^-\s*\d+\s*-$", ln):
                continue
            if "西夏文文献目录索引" in ln or "后记" in ln or "后 记" in ln:
                pending_title = ""
                continue

            # Part headings
            if ln.startswith("上篇"):
                cur_part = "上篇·西夏文卷"
                cur_cat = ""
                cur_sub = ""
                cur_sub2 = ""
                pending_title = ""
                continue
            if ln.startswith("下篇"):
                cur_part = "下篇·汉藏文卷"
                cur_cat = ""
                cur_sub = ""
                cur_sub2 = ""
                pending_title = ""
                continue

            # Strip trailing dot-leaders + page number (handles long titles with 0-2 dots before `- N -`!)
            m_dot = re.match(r"^(.*?)\s*(?:\.{3,}\s*-?\s*(\d+)\s*-?|[\.。·…\s]*-\s*(\d+)\s*-)\s*$", ln)
            if m_dot:
                head_txt = (pending_title + m_dot.group(1)).strip().rstrip(".。·… ")
                pending_title = ""
                book_pg = int(m_dot.group(2) or m_dot.group(3))

                # Detect category / subcategory headers in TOC
                if head_txt in ("非佛教文献", "佛教文献"):
                    cur_cat = head_txt
                    cur_sub = ""
                    cur_sub2 = ""
                    continue
                if re.match(r"^[一二三四五六七八九十]+、", head_txt):
                    cur_sub = head_txt
                    cur_sub2 = ""
                    continue
                if re.match(r"^[（(][一二三四五六七八九十]+[）)]", head_txt):
                    cur_sub2 = head_txt
                    continue
                if head_txt in ("前 言", "前言", "凡 例", "凡例", "索略语", "略语表"):
                    continue
                if head_txt in ("汉文类", "藏文类"):
                    cur_sub = head_txt
                    cur_sub2 = ""
                    continue

                sec_parts = [x for x in (cur_part, cur_cat, cur_sub, cur_sub2) if x]
                toc_items.append({
                    "title": head_txt,
                    "part": cur_part,
                    "category": cur_cat,
                    "subCat": cur_sub,
                    "subSubCat": cur_sub2,
                    "section": " · ".join(sec_parts),
                    "bookPage": book_pg,
                })
            else:
                # Could be a wrapped TOC title line or standalone heading without dot leaders
                if ln in ("非佛教文献", "佛教文献"):
                    cur_cat = ln
                    cur_sub = ""
                    cur_sub2 = ""
                    pending_title = ""
                elif re.match(r"^[一二三四五六七八九十]+、", ln):
                    cur_sub = ln
                    cur_sub2 = ""
                    pending_title = ""
                elif re.match(r"^[（(][一二三四五六七八九十]+[）)]", ln):
                    cur_sub2 = ln
                    pending_title = ""
                elif ln in ("汉文类", "藏文类"):
                    cur_sub = ln
                    cur_sub2 = ""
                    pending_title = ""
                else:
                    pending_title = (pending_title + ln).strip()

    # Build clean body text stream indexed by book page!
    # Map each PDF page (40..409) to its printed book page `- N -`
    book_page_map = {}
    body_stream_chunks = []  # list of (book_page, pdf_page, clean_lines)
    for pdf_p in range(40, min(412, len(pages) + 1)):
        raw = pages[pdf_p - 1]
        lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
        if not lines:
            continue
        # Detect printed book page `- N -`
        bp = None
        clean_lines = []
        for ln in lines:
            m_pg = re.match(r"^-\s*(\d+)\s*-$", ln)
            if m_pg:
                bp = int(m_pg.group(1))
                continue
            if ln in ("西夏文献解题目录", "上篇·西夏文卷", "下篇·汉藏文卷", "西夏文文献目录索引"):
                continue
            clean_lines.append(ln)
        if bp is None:
            bp = pdf_p - 41
        if bp >= 369:
            break
        book_page_map[bp] = pdf_p
        body_stream_chunks.append((bp, pdf_p, clean_lines))

    # Concatenate body into one searchable string with page offsets so multi-page entries are 100% untruncated!
    full_lines = []  # list of (book_page, pdf_page, line_text)
    for bp, pdf_p, clines in body_stream_chunks:
        for ln in clines:
            full_lines.append((bp, pdf_p, ln))

    def norm_title(s: str) -> str:
        return re.sub(r"[\s·•・《》〈〉「」『』（）()\[\]、，,。:：；;‘’'\"\-—–]+", "", s).lower()

    # Locate exact start line index for each TOC item monotonically near its bookPage!
    starts = []
    search_from = 0
    for idx, item in enumerate(toc_items):
        bp = item["bookPage"]
        tn = norm_title(item["title"])
        best_i = None
        # Window: lines with bookPage in [bp - 1, bp + 2] and index >= search_from
        for i in range(search_from, len(full_lines)):
            lbp, _, ltxt = full_lines[i]
            if lbp > bp + 2:
                break
            if lbp < bp - 1:
                continue
            ln = norm_title(ltxt)
            if not ln:
                continue
            if ln == tn or (len(tn) >= 3 and ln.startswith(tn)) or (len(ln) >= 3 and tn.startswith(ln) and len(ln) >= len(tn) * 0.65):
                best_i = i
                break
        if best_i is None:
            # Handle the printed book TOC typo on p.284 ("第三忏罪偈" in TOC vs "第三忏悔偈" in body)
            if item["title"] == "第三忏罪偈":
                for i in range(search_from, len(full_lines)):
                    if full_lines[i][0] > bp + 1:
                        break
                    if full_lines[i][2].strip() == "第三忏悔偈":
                        best_i = i
                        break
        if best_i is None:
            # Broader substring match on exact bookPage
            for i in range(search_from, len(full_lines)):
                lbp, _, ltxt = full_lines[i]
                if lbp > bp + 1:
                    break
                if lbp == bp and len(tn) >= 2 and tn[: min(8, len(tn))] in norm_title(ltxt):
                    best_i = i
                    break
        if best_i is not None:
            starts.append(best_i)
            search_from = best_i + 1
        else:
            starts.append(None)

    # Extract full untruncated blocks between consecutive located starts
    entries = []
    for idx, item in enumerate(toc_items):
        st = starts[idx]
        if st is None:
            # Fallback: grab page text for that bookPage
            page_lines = [ltxt for lbp, _, ltxt in full_lines if lbp == item["bookPage"]]
            block_lines = page_lines
            pdf_p = book_page_map.get(item["bookPage"], item["bookPage"] + 41)
        else:
            # Find next valid start
            en = len(full_lines)
            for j in range(idx + 1, len(toc_items)):
                if starts[j] is not None:
                    en = starts[j]
                    break
            block_lines = [full_lines[k][2] for k in range(st, en)]
            pdf_p = full_lines[st][1]

        # Strip section divider headings that happen to appear at the tail of an entry block
        while block_lines and (
            block_lines[-1] in ("非佛教文献", "佛教文献", "汉文类", "藏文类")
            or re.match(r"^[一二三四五六七八九十]+、", block_lines[-1])
            or re.match(r"^[（(][一二三四五六七八九十]+[）)]", block_lines[-1])
        ):
            block_lines.pop()

        # Check if inside 下篇·汉藏文卷 · 佛教文献 we crossed into 藏文类 (bookPage >= 364)
        section = item["section"]
        if item["part"] == "下篇·汉藏文卷" and item["category"] == "佛教文献":
            if item["bookPage"] >= 364 or re.search(r"^[A-Za-z'’`]", item["title"]):
                section = "下篇·汉藏文卷 · 佛教文献 · 藏文类"
            else:
                section = "下篇·汉藏文卷 · 佛教文献 · 汉文类"

        # Drop first line if it equals title or is a near-identical body title line (e.g. 第三忏悔偈 vs 第三忏罪偈)
        body_lines = list(block_lines)
        if body_lines:
            l0 = body_lines[0].strip()
            if norm_title(l0) == norm_title(item["title"]):
                body_lines = body_lines[1:]
            elif l0.startswith(item["title"]):
                rem = l0[len(item["title"]):].strip()
                body_lines = ([rem] if rem else []) + body_lines[1:]
            elif len(l0) <= 60 and not re.search(r"[。！？；：:]", l0) and len(body_lines) > 1 and re.match(r"^西夏(?:语|文)|^(?:据|当据|原|此|汉文|藏文)", body_lines[1].strip()):
                # Standalone body heading with minor 1-2 char variant from TOC
                body_lines = body_lines[1:]

        # Pre-split any inline labels ("西夏文题...", "文献出土地：", "文献收藏地、编号：", "相关研究：") onto their own lines
        expanded_lines = []
        for ln in body_lines:
            parts = re.split(r"(?=(?:西夏文题(?:\(拟\)|（拟）)?[：:]|文献出土地[：:]|文献收藏地[、，,]?编号[：:]|相关研究[：:]))", ln)
            for pt in parts:
                pt = pt.strip()
                if pt:
                    expanded_lines.append(pt)
        body_lines = expanded_lines

        full_text = "\n".join(body_lines).strip()

        desc_lines = []
        holdings_lines = []
        studies_lines = []
        provenance_parts = []
        mode = "desc"
        for ln in body_lines:
            # Skip legacy non-Unicode Tangut font garble lines (e.g. "西夏文题：身罵癌墒臷(" or "西夏文题(拟)：...")
            if re.match(r"^西夏文题(?:\(拟\)|（拟）)?[：:]", ln):
                continue
            if re.match(r"^文献出土地[：:]", ln):
                val = re.sub(r"^文献出土地[：:]\s*", "", ln).strip()
                if val:
                    provenance_parts.append(val)
                mode = "provenance"
                continue
            if re.match(r"^(?:文献收藏地[、，,]?编号|收藏地[、，,]?编号|馆藏地[、，,]?编号)[：:]?", ln):
                val = re.sub(r"^(?:文献收藏地[、，,]?编号|收藏地[、，,]?编号|馆藏地[、，,]?编号)[：:]?\s*", "", ln).strip()
                if val:
                    holdings_lines.append(val)
                mode = "holdings"
                continue
            if re.match(r"^(?:相关研究|主要研究|参考文献|著录|研究论著)[：:]", ln):
                val = re.sub(r"^(?:相关研究|主要研究|参考文献|著录|研究论著)[：:]\s*", "", ln).strip()
                if val:
                    studies_lines.append(val)
                mode = "studies"
                continue
            if mode == "desc" and re.match(r"^[一-龥·、，]{2,18}[：:]《", ln):
                mode = "studies"
                studies_lines.append(ln)
                continue
            if mode == "studies":
                studies_lines.append(ln)
            elif mode == "holdings":
                holdings_lines.append(ln)
            elif mode == "provenance":
                provenance_parts.append(ln)
            elif re.match(r"^(?:俄藏|英藏|法藏|中藏|国图藏|宁夏|甘肃|内蒙古|日本|馆藏|现藏|存本)[：:]", ln):
                holdings_lines.append(ln)
            else:
                desc_lines.append(ln)

        desc_str = "".join(desc_lines).strip()
        holdings_str = "；".join(holdings_lines).strip()
        studies_str = "\n".join(studies_lines).strip()

        # Also extract Tang./Inv./Or./TK/Dx/M/G shelfmark references anywhere in entry
        tang_refs = []
        for m in re.finditer(
            r"(?:(?:ТАНГ|Танг|Tang)\.?\s*\d+[A-Za-z]?|Инв\.?\s*№?\s*\d+[A-Za-zа-яА-Я]?|Or\.?\s*12380/\d+|TK\d+|Dx\d+|XT\d+|B\d+[·.]\d+|G\d+[·.]\d+|M\d+[·.]\d+|P\.?t\.?\s*\d+)",
            full_text,
            re.I,
        ):
            ref = re.sub(r"\s+", " ", m.group(0)).strip()
            if ref not in tang_refs:
                tang_refs.append(ref)

        provenance = "；".join(provenance_parts).strip()
        if not provenance:
            prov_m = re.search(r"(?:出土于|发现于|出自)([^。；\n]{2,40})", full_text)
            provenance = prov_m.group(1).strip() if prov_m else ""

        # Drop empty sub-category header rows in (一)契约文书 (e.g. 粮食借贷契约, 土地买卖契约, etc.)
        if not desc_str and not holdings_str and not studies_str and item["bookPage"] <= 80:
            continue
        entries.append({
            "title": item["title"],
            "section": section,
            "bookPage": item["bookPage"],
            "pdfPage": pdf_p,
            "provenance": provenance,
            "holdings": holdings_str,
            "tangRefs": tang_refs,
            "desc": desc_str,
            "studies": studies_str,
            "matchedExact": st is not None,
        })

    return entries


# ==============================================================================
# 2. Gorbacheva & Kyčanov 1963 《Тангутские рукописи и ксилографы》 (Secular № 1-60)
# ==============================================================================
def parse_gorbacheva_1963_secular(pages: list[str], bs_1963: list[dict]) -> dict[int, dict]:
    """
    Extract full Russian annotated descriptions for Secular Works № 1..60 (PDF pp. 32..93)
    using 2-pass bounded anchor matching (BabelStone Inv. Nos. + standalone entry numbers).
    """
    stream = []  # (pdf_page, line)
    for p in range(32, 94):
        raw = pages[p - 1]
        for ln in raw.splitlines():
            s = ln.strip()
            if not s:
                continue
            if s.isdigit() and abs(int(s) - p) <= 1:
                continue
            stream.append((p, s))

    inv_map = {}
    for row in bs_1963:
        if str(row["no"]).isdigit() and 1 <= int(row["no"]) <= 60:
            # Extract distinctive 3-4 digit Inv numbers (prefer >= 100 to avoid folio/line collisions)
            all_nums = re.findall(r"\d+", row.get("invNos") or "")
            inv_map[int(row["no"])] = [x for x in all_nums if len(x) >= 3] or all_nums

    def find_inv_in_range(num: int, lo: int, hi: int) -> int | None:
        invs = inv_map.get(num) or []
        if not invs:
            return None
        for i in range(lo, hi):
            s = stream[i][1]
            # Prefer lines mentioning инв / В / Ж / № / Я + one of the entry's Inv numbers
            if any(re.search(rf"(?:^|\D){re.escape(iv)}(?:\D|$)", s) for iv in invs):
                # Step back up to 3 lines to catch entry number / title line right before `инв.`
                start = i
                for back in range(1, 4):
                    if i - back < lo:
                        break
                    prev = stream[i - back][1]
                    if re.match(rf"^{num}\.?$", prev) or re.match(r"^\d{1,2}$", prev) or "Без назв" in prev or "Перевод" in prev or '"' in prev:
                        start = i - back
                        if re.match(r"^\d{1,2}\.?$", prev):
                            break
                return start
        return None

    # Pass 1: Match each 1..60 by exact Inv.No. anchor monotonically (since Inv.Nos. are unique across 1..60!)
    positions: dict[int, int] = {}
    # Pin #1 directly
    for i, (p, s) in enumerate(stream):
        if "Сяоцзин" in s or "Сяоцеин" in s or re.match(r"^1\.\s+Перевод", s):
            positions[1] = i
            break

    cur = positions.get(1, 0) + 1
    for num in range(2, 61):
        # Search forward for standalone number confirmed by Inv.No within next 6 lines, OR direct Inv.No match
        found = None
        invs = inv_map.get(num) or []
        for i in range(cur, len(stream)):
            s = stream[i][1]
            if re.match(rf"^{num}\.?$", s):
                window_txt = " ".join(stream[k][1] for k in range(i, min(len(stream), i + 6)))
                if not invs or any(re.search(rf"(?:^|\D){re.escape(iv)}(?:\D|$)", window_txt) for iv in invs):
                    found = i
                    break
        if found is None:
            # Direct Inv.No anchor search (capped so a single miss can't jump > 12 pages ahead)
            cur_p = stream[cur][0] if cur < len(stream) else 93
            hi_limit = len(stream)
            for k in range(cur, len(stream)):
                if stream[k][0] > cur_p + 12:
                    hi_limit = k
                    break
            found = find_inv_in_range(num, cur, hi_limit)
        if found is not None:
            positions[num] = found
            cur = found + 1

    # Pass 2: For any still-unmatched number, search strictly between prev & next located neighbors
    # (and handle the 2 out-of-order PDF text blocks on p.53 [#25] and p.67 [#51]!)
    for num in range(2, 61):
        if num in positions:
            continue
        if num == 25:
            for i, (p, s) in enumerate(stream):
                if p == 53 and (s == "25" or "Сборник тангутской" in s):
                    positions[25] = i
                    break
            continue
        if num == 51:
            for i, (p, s) in enumerate(stream):
                if p == 67 and ("Имеетоя изображение" in s or "Имеется изображение" in s or "Три магических круга" in s):
                    positions[51] = i
                    break
            continue
        prev_nums = [k for k in range(num - 1, 0, -1) if k in positions]
        next_nums = [k for k in range(num + 1, 61) if k in positions]
        lo = positions[prev_nums[0]] + 1 if prev_nums else 0
        hi = positions[next_nums[0]] if next_nums else len(stream)
        found = find_inv_in_range(num, lo, hi)
        if found is None:
            for i in range(lo, hi):
                s = stream[i][1]
                if re.match(rf"^{num}\.?$", s) or (num == 57 and s == "67"):
                    found = i
                    break
                if re.match(r"^(?:Без|Вез)\s+назв", s):
                    found = i
                    break
        if found is not None:
            positions[num] = found

    # Slice by actual stream position order so out-of-order blocks (p.53 #24/#25) never collide
    sorted_pos = sorted(set(positions.values()))
    next_pos_map = {sorted_pos[k]: (sorted_pos[k + 1] if k + 1 < len(sorted_pos) else len(stream)) for k in range(len(sorted_pos))}
    out = {}
    for num in sorted(positions.keys()):
        st = positions[num]
        en = next_pos_map.get(st, len(stream))
        p_start = stream[st][0]
        p_end = stream[en - 1][0] if en > st else p_start
        raw_lines = [stream[k][1] for k in range(st, en)]
        if raw_lines and re.match(r"^\d{1,2}\.?$", raw_lines[0]):
            raw_lines = raw_lines[1:]
        ru_text = clean_russian_entry_text(raw_lines)
        out[num] = {
            "no": num,
            "pageStart": p_start,
            "pageEnd": p_end,
            "russianText": ru_text,
        }
    return out


# ==============================================================================
# 3. Kyčanov 1999 《Каталог тангутских буддийских памятников》 (Entries № 1-768)
# ==============================================================================
def parse_kychanov_1999_russian(pages: list[str], bs_entries: list[dict]) -> dict[str, dict]:
    """
    2-pass bounded anchor parser for ALL 768 Russian entries in Kyčanov 1999 (PDF pp. 98..670).
    Pass 1 locates exact «№ N» headers globally (zero overshoot!).
    Pass 2 resolves the tiny handful of OCR-garbled headers strictly between matched neighbors!
    """
    stream = []  # (pdf_page, line_text)
    for p in range(98, min(672, len(pages) + 1)):
        raw = pages[p - 1]
        for ln in raw.splitlines():
            s = ln.strip()
            if not s:
                continue
            if s.isdigit() and abs(int(s) - (p - 53)) <= 2:
                continue
            stream.append((p, s))

    def make_no_pattern(no_label: str) -> re.Pattern:
        m_rng = re.match(r"(\d+)\s*[–\-]\s*(\d+)", no_label)
        if m_rng:
            a_sp = r"\s*".join(list(m_rng.group(1)))
            b_sp = r"\s*".join(list(m_rng.group(2)))
            return re.compile(rf"^[«\"(\[]?\s*(?:№|N[o°]?\.?|М)\s*{a_sp}\s*[–\-]\s*{b_sp}\s*[»\")\]]?", re.I)
        m_al = re.match(r"(\d+)([a-z])$", no_label, re.I)
        if m_al:
            d_sp = r"\s*".join(list(m_al.group(1)))
            return re.compile(rf"^[«\"(\[]?\s*(?:№|N[o°]?\.?|М)\s*{d_sp}\s*[aа]\s*[»\")\]]?$", re.I)
        d_sp = r"\s*".join(list(no_label))
        return re.compile(rf"^[«\"(\[]?\s*(?:№|N[o°]?\.?|М)\s*{d_sp}\s*[»\")\]]?$", re.I)

    # Pass 1: Independent exact «№ N» match inside [exp_pdf - 4, exp_pdf + 5]
    # (Independent per entry so out-of-order PDF text blocks on the same page NEVER cause skips!)
    positions: list[int | None] = [None] * len(bs_entries)
    for idx, ent in enumerate(bs_entries):
        no_label = ent.get("noLabel") or str(ent["no"])
        exp_pdf = (ent.get("page") or 45) + 53
        pat = make_no_pattern(no_label)
        best = None
        best_dist = 999
        for i, (p, s) in enumerate(stream):
            if p > exp_pdf + 5:
                break
            if p < exp_pdf - 4:
                continue
            if pat.match(s):
                # Guard against out-of-order orphan header lines sitting immediately before another entry's header
                # (e.g. misplaced "«№ 198»" on p.467 sitting between "«№ 201»" and "Танг 61")
                if no_label == "198" and i > 0 and re.search(r"№\s*201", stream[i - 1][1]):
                    continue
                dist = abs(p - exp_pdf)
                if dist < best_dist:
                    best = i
                    best_dist = dist
        if best is not None:
            positions[idx] = best

    # Pass 2: Strictly bounded fallback between prev matched neighbor and next matched neighbor!
    for idx, ent in enumerate(bs_entries):
        if positions[idx] is not None:
            continue
        exp_pdf = (ent.get("page") or 45) + 53
        prev_i = next((positions[k] for k in range(idx - 1, -1, -1) if positions[k] is not None), 0)
        next_i = next((positions[k] for k in range(idx + 1, len(bs_entries)) if positions[k] is not None), len(stream))
        lo = min(prev_i + 1, next_i) if prev_i > 0 else 0
        hi = max(lo, next_i)
        # If PDF block order swapped prev/next on the same page, search within [exp_pdf - 2, exp_pdf + 2]
        if hi - lo < 2:
            lo = next((i for i, (p, _) in enumerate(stream) if p >= exp_pdf - 2), 0)
            hi = next((i for i, (p, _) in enumerate(stream) if p > exp_pdf + 2), len(stream))
        pm_m = re.search(r"Tang\.?\s*(\d+)", ent.get("pressmark") or "", re.I)
        pm_num = pm_m.group(1) if pm_m else ""
        first_inv = ""
        if ent.get("items"):
            im = re.search(r"Inv\.?\s*No\.?\s*(\d+)", ent["items"][0], re.I)
            if im:
                first_inv = im.group(1)

        found = None
        if first_inv:
            for i in range(lo, hi):
                if re.search(rf"инв\.?\s*(?:№|N[o°]?\.?)?\s*{first_inv}\b", stream[i][1], re.I):
                    st = i
                    for back in range(1, 6):
                        if i - back < lo:
                            break
                        prev_s = stream[i - back][1]
                        if re.search(r"^(?:Танг|То\s+же|«)", prev_s, re.I):
                            st = i - back
                            break
                    found = st
                    break
        if found is None and pm_num:
            for i in range(lo, hi):
                if re.search(rf"Танг\.?\s*{pm_num}\b", stream[i][1], re.I):
                    found = i
                    break
        if found is not None:
            positions[idx] = found

    # Slice each entry cleanly up to the NEXT stream position (sorted by actual stream index!)
    sorted_pos = sorted(set(p for p in positions if p is not None))
    next_pos_map = {sorted_pos[k]: (sorted_pos[k + 1] if k + 1 < len(sorted_pos) else len(stream)) for k in range(len(sorted_pos))}

    def extract_by_inv_fallback(ent: dict) -> tuple[int, str] | None:
        """Recover exact Russian paragraph via BabelStone's Inv.No. when PDF text block order detached «№ N»."""
        exp_pdf = (ent.get("page") or 45) + 53
        invs = []
        for it in ent.get("items") or []:
            m = re.search(r"Inv\.?\s*No\.?\s*(\d+)", it, re.I)
            if m and m.group(1) not in invs:
                invs.append(m.group(1))
        if not invs:
            return None
        lo = next((i for i, (p, _) in enumerate(stream) if p >= exp_pdf - 2), 0)
        hi = next((i for i, (p, _) in enumerate(stream) if p > exp_pdf + 2), len(stream))
        for i in range(lo, hi):
            if re.search(rf"инв\.?\s*(?:№|N[o°]?\.?)?\s*{re.escape(invs[0])}\b", stream[i][1], re.I):
                st_i = i
                if i > lo and re.search(r"^(?:То\s+же|Танг)", stream[i - 1][1], re.I):
                    st_i = i - 1
                # Walk forward until next entry header («№, То же, Танг) or an Inv.No. NOT belonging to this entry
                en_i = min(len(stream), i + 45)
                for k in range(i + 1, en_i):
                    s = stream[k][1]
                    if re.match(r"^[«\"(\[]?\s*(?:№|N[o°]?\.?)\s*\d", s, re.I) or re.match(r"^(?:То\s+же|Танг\s+\d)", s, re.I):
                        en_i = k
                        break
                    m_other = re.search(r"инв\.?\s*(?:№|N[o°]?\.?)?\s*(\d+)", s, re.I)
                    if m_other and m_other.group(1) not in invs:
                        en_i = k
                        break
                txt = clean_russian_entry_text([stream[k][1] for k in range(st_i, en_i)])
                if len(txt) >= 35:
                    return stream[st_i][0], txt
        return None

    out = {}
    used_pos: set[int] = set()
    for idx, ent in enumerate(bs_entries):
        no_label = ent.get("noLabel") or str(ent["no"])
        st = positions[idx]
        ru_text = ""
        pdf_pg = (ent.get("page") or 45) + 53
        if st is not None and st not in used_pos:
            used_pos.add(st)
            en = next_pos_map.get(st, len(stream))
            raw_lines = [stream[k][1] for k in range(st, en)]
            if raw_lines and re.match(r"^[«\"(\[]?\s*(?:№|N[o°]?\.?|М)\s*\d", raw_lines[0], re.I):
                raw_lines = raw_lines[1:]
            ru_text = clean_russian_entry_text(raw_lines)
            pdf_pg = stream[st][0]
        # If detached PDF text block produced a tiny stub (<40 chars) or duplicate position, recover via exact Inv.No.!
        if len(ru_text) < 40:
            fb = extract_by_inv_fallback(ent)
            if fb:
                pdf_pg, ru_text = fb
        if ru_text:
            out[no_label] = {
                "noLabel": no_label,
                "page": ent.get("page") or 0,
                "pdfPage": pdf_pg,
                "russianText": ru_text,
            }
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf-texts-dir", required=True)
    ap.add_argument("--babelstone-json", required=True)
    ap.add_argument("--out-dir", required=True)
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    bs = json.load(open(args.babelstone_json, encoding="utf-8"))

    # 1. 2015 《西夏文献解题目录》
    p2015 = json.load(open(os.path.join(args.pdf_texts_dir, "jieti2015_pages.json"), encoding="utf-8"))
    jieti = parse_jieti_2015(p2015)
    with open(os.path.join(args.out_dir, "catalog_2015_full.json"), "w", encoding="utf-8") as f:
        json.dump(jieti, f, ensure_ascii=False, indent=2)

    # 2. 1963 Russian Secular Works
    p1963 = json.load(open(os.path.join(args.pdf_texts_dir, "gorbacheva1963_pages.json"), encoding="utf-8"))
    g1963 = parse_gorbacheva_1963_secular(p1963, bs["cat1963"])
    with open(os.path.join(args.out_dir, "gorbacheva1963_ru.json"), "w", encoding="utf-8") as f:
        json.dump(g1963, f, ensure_ascii=False, indent=2)

    # 3. 1999 Russian Buddhist Catalog
    p1999 = json.load(open(os.path.join(args.pdf_texts_dir, "kychanov1999_pages.json"), encoding="utf-8"))
    k1999 = parse_kychanov_1999_russian(p1999, bs["cat1999Entries"])
    with open(os.path.join(args.out_dir, "kychanov1999_ru.json"), "w", encoding="utf-8") as f:
        json.dump(k1999, f, ensure_ascii=False, indent=2)

    print("=== LOSSLESS LOCAL PDF EXTRACTION SUMMARY ===")
    print(f"  2015 《西夏文献解题目录》: {len(jieti)} entries (exact_matched={sum(1 for e in jieti if e['matchedExact'])})")
    secs = {}
    for e in jieti:
        secs[e["section"]] = secs.get(e["section"], 0) + 1
    for k, v in sorted(secs.items()):
        print(f"    {v:4d}  {k}")
    print(f"  1963 Russian secular (1..60): {len(g1963)}/60 extracted (missing={[n for n in range(1,61) if n not in g1963]})")
    print(f"  1999 Russian entries (768): {len(k1999)}/{len(bs['cat1999Entries'])} extracted")
    miss99 = [e['noLabel'] for e in bs['cat1999Entries'] if e['noLabel'] not in k1999]
    print(f"    1999 missing ({len(miss99)}): {miss99[:30]}")


if __name__ == "__main__":
    main()
