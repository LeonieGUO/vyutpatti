#!/usr/bin/env python3
"""
Upgrade Vyutpatti-Library/tangut_dict_text.sqlite in-place (atomically via /tmp)
to populate `han_entries.rich_detail_json` with complete Han Xiaomang《西夏文詞典》
structured entry details:
  - verifyBadges (e.g. L号与字形一致, 第 9 册索引印证)
  - initialClass (声类·序号, e.g. Ⅶ45)
  - radical (偏旁, e.g. 左𘨸右𘨸)
  - senses (〔义〕 numbered senses + their direct examples)
  - compounds (词 compound sub-entries with readings, glosses, and all examples)
  - continuationNotes (接上 blocks, if any)
  - editorNotes (★按：... paleographic/editorial notes)
  - scanSegmentSummary (e.g. 原书截图（2 段）)
  - sourceFooters (e.g. 第 8 册第 318 页 · 8-0324-42)

Preserves all existing tables (`han_scan_index`, `han_page_seq`, `li_index`, FTS5).
"""

from __future__ import annotations

import html
import json
import os
import re
import shutil
import sqlite3
import time
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

TANGUT_CHAR_RE = re.compile(r"[\U00017000-\U00018AFF\U00018D00-\U00018D7F]")
AN_SPLIT_RE = re.compile(r"\s*(?:\d+\s*)?(★按[：:].*)$", re.S)

DEFAULT_HAN_TXT = Path(os.environ.get("HAN_CIDIAN_TXT", "./han_xixia_cidian.txt"))
DEFAULT_TEXT_DB = Path(os.environ.get("VYUTPATTI_DATA_DIR", "./data")) / "tangut_dict_text.sqlite"


def clean_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s or "").strip()


def normalize_book_name(citation: str) -> str:
    if not citation:
        return "其他出處"
    head = re.split(r"[\d①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳甲乙丙丁戊己庚辛壬癸r\s.,，、：:()（）]+", citation)[0].strip()
    if not head:
        return "其他出處"
    mapping = [
        ("文海", "文海"),
        ("同音", "同音"),
        ("孙子", "孫子"), ("孫子", "孫子"),
        ("三略", "三略"),
        ("律令", "律令"),
        ("孝经", "孝經注"), ("孝經", "孝經注"),
        ("类林", "類林"), ("類林", "類林"),
        ("谚语", "諺語"), ("諺語", "諺語"),
        ("杂抄", "雜抄"), ("雜抄", "雜抄"),
        ("宫廷诗", "宮廷詩"), ("宮廷詩", "宮廷詩"),
        ("六韬", "六韜"), ("六韜", "六韜"),
        ("慈孝传", "慈孝傳"), ("慈孝傳", "慈孝傳"),
        ("论语", "論語"), ("論語", "論語"),
        ("十二国", "十二國"), ("十二國", "十二國"),
        ("同义", "同義"), ("同義", "同義"),
        ("和坛记", "和壇記"), ("和壇記", "和壇記"),
        ("将苑", "將苑"), ("將苑", "將苑"),
        ("掌中珠", "掌中珠"),
    ]
    for prefix, norm in mapping:
        if head.startswith(prefix):
            return norm
    return head[:12]


class Node:
    __slots__ = ("tag", "classes", "children", "text")

    def __init__(self, tag: str, classes: Tuple[str, ...] = (), text: str = ""):
        self.tag = tag
        self.classes = classes
        self.children: List["Node"] = []
        self.text = text

    def has_class(self, c: str) -> bool:
        return c in self.classes

    def plain_text(self) -> str:
        if self.tag == "#text":
            return self.text
        return "".join(ch.plain_text() for ch in self.children)


VOID_TAGS = {"link", "img", "br", "hr", "meta", "input"}


class FastDomParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = Node("#root")
        self.stack: List[Node] = [self.root]

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        cls = ""
        for k, v in attrs:
            if k == "class" and v:
                cls = v
                break
        node = Node(tag, tuple(cls.split()) if cls else ())
        self.stack[-1].children.append(node)
        if tag not in VOID_TAGS:
            self.stack.append(node)

    def handle_endtag(self, tag: str) -> None:
        if tag in VOID_TAGS:
            return
        for idx in range(len(self.stack) - 1, 0, -1):
            if self.stack[idx].tag == tag:
                del self.stack[idx:]
                break

    def handle_data(self, data: str) -> None:
        if data:
            self.stack[-1].children.append(Node("#text", (), data))


def find_all(node: Node, *, tag: Optional[str] = None, cls: Optional[str] = None) -> List[Node]:
    out: List[Node] = []
    for ch in node.children:
        if ch.tag == "#text":
            continue
        if (tag is None or ch.tag == tag) and (cls is None or ch.has_class(cls)):
            out.append(ch)
        out.extend(find_all(ch, tag=tag, cls=cls))
    return out


def parse_example_node(ex_node: Node, editor_notes: List[str]) -> Optional[Dict[str, str]]:
    et = ""
    ez = ""
    citation = ""
    for ch in ex_node.children:
        if ch.tag == "div" and ch.has_class("et"):
            et = clean_ws(ch.plain_text())
        elif ch.tag == "div" and ch.has_class("ez"):
            s_nodes = find_all(ch, tag="span", cls="s")
            for sn in s_nodes:
                c = clean_ws(sn.plain_text()).strip("（）() ")
                if c:
                    citation = c
                    break
            ez = clean_ws(ch.plain_text())
    if not et or not TANGUT_CHAR_RE.search(et):
        return None
    # Separate ★按： editorial note if embedded at the end of ez
    m = AN_SPLIT_RE.search(ez)
    if m:
        note = clean_ws(m.group(1))
        if note and note not in editor_notes:
            editor_notes.append(note)
        ez = clean_ws(ez[: m.start()])
    ez = re.sub(r"[）)]\s*[）)]。", "）。", ez)
    return {
        "et": et,
        "ez": ez,
        "citation": citation,
        "book": normalize_book_name(citation),
    }


def parse_sense_node(sense_node: Node, editor_notes: List[str]) -> Dict[str, Any]:
    num = ""
    text_parts: List[str] = []
    examples: List[Dict[str, str]] = []
    for ch in sense_node.children:
        if ch.tag == "span" and ch.has_class("num"):
            num = clean_ws(ch.plain_text())
        elif ch.tag == "div" and ch.has_class("ex"):
            parsed_ex = parse_example_node(ch, editor_notes)
            if parsed_ex:
                examples.append(parsed_ex)
        else:
            text_parts.append(ch.plain_text())
    text = clean_ws("".join(text_parts))
    m = AN_SPLIT_RE.search(text)
    if m:
        note = clean_ws(m.group(1))
        if note and note not in editor_notes:
            editor_notes.append(note)
        text = clean_ws(text[: m.start()])
    return {"num": num, "text": text, "examples": examples}


def parse_wl_node(wl_node: Node) -> Tuple[str, str, str]:
    hw = ""
    reading = ""
    gong_reading = ""
    for ch in wl_node.children:
        if ch.has_class("w"):
            hw = clean_ws(ch.plain_text())
        elif ch.tag == "span" and ch.has_class("rd") and not ch.has_class("ref"):
            reading = clean_ws(ch.plain_text())
        elif ch.tag == "span" and ch.has_class("ref"):
            t = clean_ws(ch.plain_text())
            if t.startswith("拟音表"):
                t = t[len("拟音表") :].strip()
            gong_reading = t
    if not hw:
        m = re.search(r"【([^】]+)】", wl_node.plain_text())
        if m:
            hw = clean_ws(m.group(1))
    return hw, reading, gong_reading


def parse_rich_detail(body: str, is_head: bool) -> Dict[str, Any]:
    p = FastDomParser()
    p.feed(body)
    root = p.root

    verify_badges: List[str] = []
    initial_class = ""
    radical = ""
    senses: List[Dict[str, Any]] = []
    compounds: List[Dict[str, Any]] = []
    continuation_notes: List[str] = []
    editor_notes: List[str] = []
    scan_segment_summary = ""
    source_footers: List[str] = []

    if is_head:
        for bn in find_all(root, tag="span", cls="badge"):
            t = clean_ws(bn.plain_text())
            if t and t not in verify_badges:
                verify_badges.append(t)

        for mn in find_all(root, tag="div", cls="meta"):
            for item in mn.children:
                if item.tag != "div":
                    continue
                k_text = ""
                v_parts: List[str] = []
                for ch in item.children:
                    if ch.tag == "span" and ch.has_class("k"):
                        k_text = clean_ws(ch.plain_text())
                    else:
                        v_parts.append(ch.plain_text())
                v_text = clean_ws("".join(v_parts))
                if k_text == "声类·序号":
                    initial_class = v_text
                elif k_text == "偏旁":
                    radical = v_text

        for blk in find_all(root, tag="div", cls="blk"):
            if blk.has_class("b1"):
                # 〔义〕
                for ch in blk.children:
                    if ch.tag == "div" and ch.has_class("sense"):
                        s = parse_sense_node(ch, editor_notes)
                        if s["text"] or s["examples"]:
                            senses.append(s)
                    elif ch.tag == "div" and ch.has_class("ex"):
                        ex = parse_example_node(ch, editor_notes)
                        if ex:
                            if senses:
                                senses[-1]["examples"].append(ex)
                            else:
                                senses.append({"num": "", "text": "", "examples": [ex]})
            elif blk.has_class("b2"):
                # 词 (may contain multiple wl + sense pairs in sequence!)
                cur_comp: Optional[Dict[str, Any]] = None
                for ch in blk.children:
                    if ch.tag == "div" and ch.has_class("wl"):
                        hw, rd, gong = parse_wl_node(ch)
                        cur_comp = {
                            "headword": hw,
                            "reading": rd,
                            "gongReading": gong,
                            "senses": [],
                        }
                        compounds.append(cur_comp)
                    elif ch.tag == "div" and ch.has_class("sense"):
                        s = parse_sense_node(ch, editor_notes)
                        if cur_comp is None:
                            cur_comp = {"headword": "", "reading": "", "gongReading": "", "senses": []}
                            compounds.append(cur_comp)
                        if s["text"] or s["examples"]:
                            cur_comp["senses"].append(s)
                    elif ch.tag == "div" and ch.has_class("ex"):
                        ex = parse_example_node(ch, editor_notes)
                        if ex:
                            if cur_comp is None:
                                cur_comp = {"headword": "", "reading": "", "gongReading": "", "senses": []}
                                compounds.append(cur_comp)
                            if cur_comp["senses"]:
                                cur_comp["senses"][-1]["examples"].append(ex)
                            else:
                                cur_comp["senses"].append({"num": "", "text": "", "examples": [ex]})
            elif blk.has_class("b4"):
                # 接上 continuation notes
                parts: List[str] = []
                for ch in blk.children:
                    if ch.tag == "span" and ch.has_class("lab"):
                        continue
                    t = clean_ws(ch.plain_text())
                    if t:
                        parts.append(t)
                joined = clean_ws(" ".join(parts))
                if joined:
                    m = AN_SPLIT_RE.search(joined)
                    if m:
                        note = clean_ws(m.group(1))
                        if note and note not in editor_notes:
                            editor_notes.append(note)
                        joined = clean_ws(joined[: m.start()])
                    if joined:
                        continuation_notes.append(joined)
    else:
        # Word entry: collect unique senses across <div class="occ"> blocks
        seen_sense_sig = set()
        for blk in find_all(root, tag="div", cls="blk"):
            for ch in blk.children:
                if ch.tag == "div" and ch.has_class("sense"):
                    s = parse_sense_node(ch, editor_notes)
                    sig = (s["num"], s["text"], tuple(e["et"] for e in s["examples"]))
                    if (s["text"] or s["examples"]) and sig not in seen_sense_sig:
                        seen_sense_sig.add(sig)
                        senses.append(s)

    for det in find_all(root, tag="details", cls="yuan"):
        for ch in det.children:
            if ch.tag == "summary":
                scan_segment_summary = clean_ws(ch.plain_text())
                break

    for ft in find_all(root, tag="div", cls="ft"):
        t = clean_ws(ft.plain_text())
        if t and t not in source_footers:
            source_footers.append(t)

    # Deduplicate compounds that repeat identically
    detail: Dict[str, Any] = {}
    if verify_badges:
        detail["verifyBadges"] = verify_badges
    if initial_class:
        detail["initialClass"] = initial_class
    if radical:
        detail["radical"] = radical
    if senses:
        detail["senses"] = senses
    if compounds:
        detail["compounds"] = compounds
    if continuation_notes:
        detail["continuationNotes"] = continuation_notes
    if editor_notes:
        detail["editorNotes"] = editor_notes
    if scan_segment_summary:
        detail["scanSegmentSummary"] = scan_segment_summary
    if source_footers:
        detail["sourceFooters"] = source_footers
    return detail


def upgrade(han_txt: Path, text_db: Path) -> None:
    t0 = time.perf_counter()
    print(f"Parsing rich details from {han_txt} ...")
    with open(han_txt, "r", encoding="utf-8") as f:
        lines = f.read().splitlines()

    rich_by_key: Dict[Tuple[str, str], str] = {}
    i = 0
    n = len(lines)
    parsed_heads = 0
    parsed_words = 0
    while i < n:
        key = lines[i].strip()
        i += 1
        body_lines: List[str] = []
        while i < n and lines[i] != "</>":
            body_lines.append(lines[i])
            i += 1
        i += 1
        if not key or not body_lines:
            continue
        body = "\n".join(body_lines)
        if body.startswith("@@@LINK="):
            continue
        is_head = '<div class="hd">' in body
        is_word = (not is_head) and ('class="w tg"' in body or 'class="sense' in body)
        if not is_head and not is_word:
            continue
        if not TANGUT_CHAR_RE.search(key):
            continue

        entry_type = "head" if is_head else "word"
        detail = parse_rich_detail(body, is_head)
        rich_by_key[(key, entry_type)] = json.dumps(detail, ensure_ascii=False, separators=(",", ":"))
        if is_head:
            parsed_heads += 1
        else:
            parsed_words += 1

    print(f"  Parsed {parsed_heads} heads + {parsed_words} words in {time.perf_counter() - t0:.1f}s")

    # Sanity check 𘙩
    sample = json.loads(rich_by_key.get(("𘙩", "head"), "{}"))
    print("  Sanity check 𘙩:", json.dumps(sample, ensure_ascii=False)[:900])

    # Mirror DB to /tmp, add column, update, atomically swap back
    tmp_db = Path("/tmp/tangut_dict_text_rich_upgrade.sqlite")
    if tmp_db.exists():
        tmp_db.unlink()
    shutil.copy2(text_db, tmp_db)

    con = sqlite3.connect(str(tmp_db))
    cols = {row[1] for row in con.execute("PRAGMA table_info(han_entries)").fetchall()}
    if "rich_detail_json" not in cols:
        con.execute("ALTER TABLE han_entries ADD COLUMN rich_detail_json TEXT NOT NULL DEFAULT '{}'")

    cur = con.cursor()
    cur.execute("BEGIN")
    rows = cur.execute("SELECT id, headword, entry_type FROM han_entries").fetchall()
    updated = 0
    for row_id, hw, etype in rows:
        rj = rich_by_key.get((hw, etype))
        if rj:
            cur.execute("UPDATE han_entries SET rich_detail_json = ? WHERE id = ?", (rj, row_id))
            updated += 1
    cur.execute("INSERT OR REPLACE INTO dict_meta (k, v) VALUES ('schemaVersion', '2')")
    cur.execute("INSERT OR REPLACE INTO dict_meta (k, v) VALUES ('richDetailEntries', ?)", (str(updated),))
    con.commit()
    con.execute("VACUUM")
    con.close()

    # Atomic swap into Vyutpatti-Library
    staging = text_db.with_suffix(".sqlite.new")
    shutil.copy2(tmp_db, staging)
    os.replace(staging, text_db)
    tmp_db.unlink(missing_ok=True)
    size_mb = text_db.stat().st_size / (1024 * 1024)
    print(f"Done! Updated {updated}/{len(rows)} entries in {text_db} ({size_mb:.1f} MB, total {time.perf_counter() - t0:.1f}s)")


if __name__ == "__main__":
    upgrade(DEFAULT_HAN_TXT, DEFAULT_TEXT_DB)
