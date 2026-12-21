#!/usr/bin/env python3
"""
Import Tatsuo Nishida's 《西夏文字の話》 (Chinese translation from patrick-llgc/Learning-Tangut)
into Vyutpatti's Text Reader:
  1. Local Vyutpatti-Library/documents/nishida-1989-seika-moji/ (+ documents_index.json)
  2. Bundled starter-data: server/philology/starter-data/nishida_1989_seika_moji.json
  3. Online GitHub Pages webdata: docs/webdata/reader_nishida_1989.json
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DATA_DIR_CFG = REPO / ".vyutpatti_data_dir.json"
PRON_TSV = REPO / "server/philology/data/tangut/pronunciation_20250507.tsv"

DOC_ID = "nishida-1989-seika-moji"
SOURCE_URL = "https://github.com/patrick-llgc/Learning-Tangut"
RAW_ASSET_BASE = "https://raw.githubusercontent.com/patrick-llgc/Learning-Tangut/main/"

DEFAULT_SRC_DIR = Path(
    os.environ.get(
        "LEARNING_TANGUT_DIR",
        "/Users/guoxiajie/.gemini/antigravity/brain/d37d6bfb-066f-4cba-8baf-19ece7c8066a/scratch/repos/Learning-Tangut",
    )
)


def load_data_dir() -> Path:
    if DATA_DIR_CFG.exists():
        cfg = json.loads(DATA_DIR_CFG.read_text("utf-8"))
        if cfg.get("dataDir"):
            return Path(cfg["dataDir"])
    return REPO / "data"


def load_pron_map() -> dict[str, str]:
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


def stable_para_id(tag: str) -> str:
    return f"nishida-p-{hashlib.sha256(tag.encode('utf-8')).hexdigest()[:12]}"


def parse_chapter2_blocks(md_text: str) -> list[dict]:
    """Parse Learning-Tangut/chapter2.md into structured reader paragraphs while preserving text faithfully."""
    blocks: list[dict] = []
    lines = md_text.splitlines()
    i = 0
    n = len(lines)

    while i < n:
        raw = lines[i]
        stripped = raw.strip()

        if not stripped:
            i += 1
            continue

        # Skip HTML comment lines (e.g. <!--第二話　西夏文字の組織のあらまし-->)
        if stripped.startswith("<!--") and stripped.endswith("-->"):
            i += 1
            continue

        # Headings
        hm = re.match(r"^(#{1,4})\s+(.+)$", stripped)
        if hm:
            lvl = len(hm.group(1))
            title = hm.group(2).strip()
            blocks.append({"kind": "heading", "headingLevel": lvl, "text": title})
            i += 1
            continue

        # Blockquote (collect consecutive `>` lines into a single callout quote block)
        if stripped.startswith(">"):
            q_lines: list[str] = []
            while i < n and lines[i].strip().startswith(">"):
                q_lines.append(re.sub(r"^>\s?", "", lines[i].strip()))
                i += 1
            # Clean empty trailing lines inside blockquote
            while q_lines and not q_lines[-1].strip():
                q_lines.pop()
            text = "\n".join(f"> {ql}" if ql else ">" for ql in q_lines)
            blocks.append({"kind": "quote", "text": text})
            continue

        # Standalone image line
        im = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", stripped)
        if im:
            alt = im.group(1).strip() or "居庸關六體文字（西夏文）"
            rel = im.group(2).strip()
            url = rel if rel.startswith("http") else f"{RAW_ASSET_BASE}{rel.lstrip('./')}"
            blocks.append({"kind": "paragraph", "text": f"![{alt}]({url})"})
            i += 1
            continue

        # Regular paragraph (collect until blank line / heading / quote / image / comment)
        p_lines: list[str] = [stripped]
        i += 1
        while i < n:
            nxt = lines[i].strip()
            if (
                not nxt
                or nxt.startswith("#")
                or nxt.startswith(">")
                or nxt.startswith("![")
                or (nxt.startswith("<!--") and nxt.endswith("-->"))
            ):
                break
            p_lines.append(nxt)
            i += 1
        blocks.append({"kind": "paragraph", "text": "\n".join(p_lines)})

    return blocks


def export_bilingual_markdown(doc: dict) -> str:
    lines = [
        f"# {doc['title']}",
        "",
        f"- **作者 / 譯者**：{doc.get('authors', '')}",
        f"- **引用**：{doc.get('citation', '')}",
        f"- **原始來源**：{doc.get('sourceUrl', '')}",
        "",
        "---",
        "",
    ]
    for p in doc["paragraphs"]:
        src = (p.get("source") or "").strip()
        if p.get("kind") == "heading":
            lvl = max(1, min(4, int(p.get("headingLevel") or 2)))
            lines.append(f"{'#' * lvl} {src}")
            lines.append("")
        else:
            lines.append(src)
            lines.append("")
        if p.get("glossMarkdown"):
            lines.append(p["glossMarkdown"])
            lines.append("")
    return "\n".join(lines).strip() + "\n"


def main() -> None:
    src_dir = DEFAULT_SRC_DIR
    readme_path = src_dir / "README.md"
    ch2_path = src_dir / "chapter2.md"
    if not readme_path.exists() or not ch2_path.exists():
        sys.exit(f"Learning-Tangut files not found under {src_dir}")

    pron = load_pron_map()
    ch2_text = ch2_path.read_text("utf-8")
    ch2_blocks = parse_chapter2_blocks(ch2_text)

    now = dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")

    raw_items: list[dict] = [
        {
            "kind": "heading",
            "headingLevel": 1,
            "pageRange": "導讀與目次",
            "source": "西夏文字の話（西田龍雄，1989）",
            "outlineTitle": "《西夏文字の話》（西田龍雄，1989）",
            "outlineSource": "The Story of Tangut Script / 西夏文字の話",
            "summary": "西田龍雄西夏文字入門經典中文選譯（底本：patrick-llgc/Learning-Tangut）",
        },
        {
            "kind": "paragraph",
            "pageRange": "導讀與目次",
            "source": (
                "本書為日本西夏語文學家西田龍雄（Tatsuo Nishida，1928–2012）於 1989 年由東京大修館書店出版之西夏文字入門經典《西夏文字の話》（*The Story of Tangut Script*）。"
                "此電子閱讀本收錄開源專案 [`patrick-llgc/Learning-Tangut`](https://github.com/patrick-llgc/Learning-Tangut) 所整理之非官方中文選譯（含原書全目及第二章〈西夏文字的組織概覽〉全文與譯者注）。\n\n"
                f"![《西夏文字の話》書影]({RAW_ASSET_BASE}assets/front_cover.jpg)"
            ),
        },
        {
            "kind": "heading",
            "headingLevel": 2,
            "pageRange": "導讀與目次",
            "source": "原書目次（Table of Contents）",
            "outlineTitle": "原書目次（第一話～第四話）",
            "outlineSource": "Table of Contents",
            "summary": "全書四章結構對照（日文原題與中文譯題）",
        },
        {
            "kind": "list",
            "pageRange": "導讀與目次",
            "source": "\n".join(
                [
                    "- **第一話**：西夏王国的成立和西夏文字（*第一話　西夏王国の成立と西夏文字*）",
                    "- **第二章（本書已收錄譯文）**：西夏文字的组织概览（*第二話　西夏文字の組織のあらまし*）",
                    "- **第三章**：常用文字的分析和联合关系（*第三話　常用文字の分析と連合関係*）",
                    "  - 一、数詞（*数詞*）",
                    "  - 二、表示身体部分的文字（*身体部分を表す文字*）",
                    "  - 三、木冠、鉄冠、石冠的文字（*木冠、鉄冠、石冠の文字*）",
                    "  - 四、表示动物和植物的文字（*動物、植物を表す文字*）",
                    "  - 五、表示色彩的文字（*色彩を表す文字*）",
                    "  - 六、杂项（*雑類*）",
                    "- **第四章**：西夏人的格言（*第四話　西夏人の格言*）",
                ]
            ),
        },
    ]

    # Map chapter 2 blocks with section page labels & Leipzig gloss for 𗧐𗇘
    current_sec = "第二章"
    p_jietuo_1 = pron.get("𗧐", "?")
    p_jietuo_2 = pron.get("𗇘", "?")
    jietuo_gloss = (
        "```gloss\n"
        "\\num 例 1\n"
        "\\ex 𗧐𗇘\n"
        "\\gla 𗧐 𗇘\n"
        f"\\glb {p_jietuo_1} {p_jietuo_2}\n"
        "\\glc [解開] [解脫]\n"
        "\\ft 解脫（西夏文字書影例詞）\n"
        "```"
    )

    for blk in ch2_blocks:
        txt = blk["text"]
        kind = blk["kind"]
        item: dict = {"kind": kind, "source": txt}
        if kind == "heading":
            lvl = blk["headingLevel"]
            item["headingLevel"] = lvl
            if "第二章" in txt:
                current_sec = "第二章"
                item["outlineTitle"] = "第二章 西夏文字的組織概覽"
                item["outlineSource"] = "第二話　西夏文字の組織のあらまし"
                item["summary"] = "西夏文字辨識史、《番漢合時掌中珠》與西夏語系統研究"
            elif txt.startswith("1."):
                current_sec = "第二章 · 第一節"
                item["outlineTitle"] = "1. 西夏文字的辨識過程"
                item["outlineSource"] = txt
                item["summary"] = "居庸關六體石刻、戴維理亞、毛利瑟、科茲洛夫黑水城發掘與斯坦因收集品"
            elif txt.startswith("2."):
                current_sec = "第二章 · 第二節"
                item["outlineTitle"] = "2. 《番漢合時掌中珠》"
                item["outlineSource"] = txt
                item["summary"] = "骨勒茂才《掌中珠》、伊鳳閣研究與電影《敦煌》考據"
            elif txt.startswith("3."):
                current_sec = "第二章 · 第三節"
                item["outlineTitle"] = "3. 西夏語的系統研究"
                item["outlineSource"] = txt
                item["summary"] = "勞費爾（Laufer）早期系屬假說與西番／羌語支比較視野"
        item["pageRange"] = current_sec
        if txt.startswith("𗧐𗇘"):
            item["glossMarkdown"] = jietuo_gloss
        raw_items.append(item)

    # Append References section from README.md
    raw_items.extend(
        [
            {
                "kind": "heading",
                "headingLevel": 2,
                "pageRange": "參考資料",
                "source": "參考資料（References）",
                "outlineTitle": "參考資料（References）",
                "outlineSource": "References",
                "summary": "譯者附錄參考文獻與背景連結",
            },
            {
                "kind": "list",
                "pageRange": "參考資料",
                "source": "\n".join(
                    [
                        "- [百年西夏学（宁夏大学西夏学研究院）](https://xixia.nxu.edu.cn/info/1067/2600.htm)",
                        "- [Obituary: Big Apple Founder Luc H.M. Kwanten 陆宽田](https://www.publishersweekly.com/pw/by-topic/industry-news/Obituary/article/88003-obituary-big-apple-founder-luc-h-m-kwanten.html)",
                        "- 卜士礼，CMG，MD（英语：Stephen Wootton Bushell）",
                        f"- 原始專案出處：[`patrick-llgc/Learning-Tangut`]({SOURCE_URL})",
                    ]
                ),
            },
        ]
    )

    paragraphs: list[dict] = []
    outline: list[dict] = []
    online_body: list[dict] = []
    online_outline: list[dict] = []

    for idx, item in enumerate(raw_items):
        pid = stable_para_id(f"{idx}:{item['source'][:40]}")
        para: dict = {
            "id": pid,
            "index": idx,
            "kind": item["kind"],
            "source": item["source"],
            "translation": "",
            "pageRange": item.get("pageRange", ""),
        }
        if item.get("headingLevel"):
            para["headingLevel"] = item["headingLevel"]
        if item.get("glossMarkdown"):
            para["glossMarkdown"] = item["glossMarkdown"]
        paragraphs.append(para)

        online_body.append(
            {
                "id": pid,
                "idx": idx,
                "secNum": idx + 1,
                "kind": item["kind"],
                "headingLevel": item.get("headingLevel"),
                "pageRange": item.get("pageRange", ""),
                "source": item["source"],
                "translation": "",
                "glossMarkdown": item.get("glossMarkdown", ""),
            }
        )

        if item.get("outlineTitle"):
            lvl = int(item.get("headingLevel") or 2)
            outline.append(
                {
                    "id": f"outline-{idx}",
                    "paragraphIndex": idx,
                    "level": lvl,
                    "title": item["outlineTitle"],
                    "sourceTitle": item.get("outlineSource", item["outlineTitle"]),
                    "summary": item.get("summary", ""),
                }
            )
            online_outline.append(
                {
                    "id": pid,
                    "secNum": idx + 1,
                    "level": lvl,
                    "title": item.get("outlineSource", item["outlineTitle"]),
                    "titleZh": item["outlineTitle"],
                    "pageRange": item.get("pageRange", ""),
                }
            )

    base_doc = {
        "id": DOC_ID,
        "title": "西田龍雄（1989）《西夏文字の話》（中文選譯 · Learning-Tangut）",
        "authors": "西田龍雄（Tatsuo Nishida）；中文譯者：patrick-llgc（Learning-Tangut）",
        "citation": (
            "西田龍雄（Tatsuo Nishida），《西夏文字の話》，東京：大修館書店，1989 年"
            "（中文選譯底本：patrick-llgc/Learning-Tangut，https://github.com/patrick-llgc/Learning-Tangut）。"
        ),
        "sourceUrl": SOURCE_URL,
        "sourceLang": "zh",
        "domain": "buddhist_philology",
        "tags": ["西夏文字", "西田龍雄", "Tangut Linguistics"],
        "originType": "markdown",
        "createdAt": now,
        "updatedAt": now,
        "outline": outline,
        "outlineGeneratedAt": now,
        "paragraphs": paragraphs,
    }

    # 1. Write to local Vyutpatti-Library
    data_dir = load_data_dir()
    local_doc = {**base_doc, "folderId": "folder-58feb39b"}
    doc_dir = data_dir / "documents" / DOC_ID
    doc_dir.mkdir(parents=True, exist_ok=True)
    doc_json_path = doc_dir / "doc.json"
    notes_json_path = doc_dir / "notes.json"
    bilingual_md_path = doc_dir / "bilingual.md"

    doc_json_path.write_text(json.dumps(local_doc, ensure_ascii=False, indent=2), encoding="utf-8")
    if not notes_json_path.exists():
        notes_json_path.write_text("{}", encoding="utf-8")
    bilingual_md_path.write_text(export_bilingual_markdown(local_doc), encoding="utf-8")

    # Update Vyutpatti-Library/documents_index.json so it shows up immediately
    idx_path = data_dir / "documents_index.json"
    if idx_path.exists():
        idx_data = json.loads(idx_path.read_text("utf-8"))
        entries = idx_data.setdefault("entries", {})
        st_doc = doc_json_path.stat()
        st_notes = notes_json_path.stat()
        entries[DOC_ID] = {
            "summary": {
                "id": local_doc["id"],
                "title": local_doc["title"],
                "authors": local_doc["authors"],
                "citation": local_doc["citation"],
                "sourceLang": local_doc["sourceLang"],
                "domain": local_doc["domain"],
                "tags": local_doc["tags"],
                "folderId": local_doc["folderId"],
                "sourceUrl": local_doc["sourceUrl"],
                "originType": local_doc["originType"],
                "createdAt": local_doc["createdAt"],
                "updatedAt": local_doc["updatedAt"],
                "paragraphCount": len(paragraphs),
                "noteCount": 0,
                "userNoteCount": 0,
                "bookmarkCount": 0,
                "hasOutline": True,
            },
            "docMtimeMs": int(st_doc.st_mtime * 1000),
            "docSize": st_doc.st_size,
            "notesMtimeMs": int(st_notes.st_mtime * 1000),
            "notesSize": st_notes.st_size,
        }
        tmp_idx = idx_path.with_suffix(f".json.tmp.{os.getpid()}")
        tmp_idx.write_text(json.dumps(idx_data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp_idx, idx_path)

    # 2. Write bundled starter-data (for fresh installs / friends' local deployments)
    starter_doc = {**base_doc, "folderId": "folder-tangut-studies"}
    starter_path = REPO / "server/philology/starter-data/nishida_1989_seika_moji.json"
    starter_path.write_text(json.dumps(starter_doc, ensure_ascii=False, indent=2), encoding="utf-8")

    # 3. Write online GitHub Pages reader webdata
    gloss_count = sum(1 for p in online_body if p.get("glossMarkdown"))
    online_payload = {
        "id": DOC_ID,
        "title": base_doc["title"],
        "titleEn": "Tatsuo Nishida (1989), The Story of Tangut Script (西夏文字の話 · Chinese Translation)",
        "authors": base_doc["authors"],
        "citation": base_doc["citation"],
        "sourceUrl": SOURCE_URL,
        "sourceLinkLabelZh": "前往 Learning-Tangut 原始專案 ↗",
        "sourceLinkLabelEn": "View Learning-Tangut Repo ↗",
        "totalPages": 0,
        "stats": {
            "totalCount": len(online_body),
            "bodyCount": len(online_body),
            "footnoteCount": 0,
            "glossCount": gloss_count,
            "outlineCount": len(online_outline),
        },
        "outline": online_outline,
        "body": online_body,
        "footnotes": {},
        "footnoteList": [],
    }
    web_path = REPO / "docs/webdata/reader_nishida_1989.json"
    web_path.write_text(json.dumps(online_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(
        f"SUCCESS: Imported 《西夏文字の話》 ({len(paragraphs)} paragraphs, {len(outline)} outline items) "
        f"-> {doc_json_path}, {starter_path}, {web_path}"
    )


if __name__ == "__main__":
    main()
