"""Tangut (西夏文) philology engine combining:
- Xun Gong's Tangut Pronunciation Database (`semakosa/tangut-pronunciation-db`, 2025-05-07)
- tinbreaker's Tangut Script Annotation Tool lexicon (`tgt_data.db`)

Pure Python stdlib (csv + sqlite3). Provides:
- Tangut Unicode detection & normalization
- Greedy longest-match Tangut word segmentation
- Exact Gong Hwang-cherng (GHC) and Xun Gong (GX2024.11) reconstructions
- Bilingual Chinese/English gloss lookup and draft ```gloss block generation
"""

from __future__ import annotations

import csv
import re
import sqlite3
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

PROJECT_ROOT = Path(__file__).resolve().parent.parent
TANGUT_DATA_DIR = PROJECT_ROOT / "data" / "tangut"
PRON_TSV_PATH = TANGUT_DATA_DIR / "pronunciation_20250507.tsv"
LEXICON_DB_PATH = TANGUT_DATA_DIR / "tgt_data.db"

_TANGUT_CHAR_RE = re.compile(r"[\U00017000-\U000187FF\U00018D00-\U00018D08]")


def is_tangut_char(ch: str) -> bool:
    return bool(ch) and bool(_TANGUT_CHAR_RE.match(ch))


def contains_tangut(text: str) -> bool:
    return bool(_TANGUT_CHAR_RE.search(text))


@dataclass
class TangutCharInfo:
    char: str
    li: str
    ghc: str
    gx202411: str
    gx202404: str
    gx2021: str
    homophones: str
    sea: str
    cn: str = ""
    en: str = ""


class TangutDatabase:
    """In-memory index over semakosa's pronunciation TSV and tinbreaker's SQLite lexicon."""

    def __init__(
        self,
        pron_tsv: Path = PRON_TSV_PATH,
        lexicon_db: Path = LEXICON_DB_PATH,
    ) -> None:
        self.chars: Dict[str, List[Dict[str, str]]] = {}
        self.char_lex: Dict[str, List[Dict[str, str]]] = {}
        self.words: Dict[str, List[Dict[str, str]]] = {}
        self.max_word_len: int = 1
        self._load_pron_tsv(pron_tsv)
        self._load_lexicon_db(lexicon_db)

    def _load_pron_tsv(self, path: Path) -> None:
        if not path.exists():
            return
        with open(path, "r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f, delimiter="\t")
            for row in reader:
                ch = (row.get("unicode") or "").strip()
                if not ch:
                    continue
                rec = {
                    "char": ch,
                    "li": (row.get("li") or "").strip(),
                    "GHC": (row.get("GHC") or "").strip(),
                    "GX202411": (row.get("GX202411") or "").strip(),
                    "GX202404": (row.get("GX202404") or "").strip(),
                    "GX2021": (row.get("GX2021") or "").strip(),
                    "homophones": (row.get("homophones") or "").strip(),
                    "sea": (row.get("sea") or "").strip(),
                }
                self.chars.setdefault(ch, []).append(rec)

    def _load_lexicon_db(self, path: Path) -> None:
        if not path.exists():
            return
        con = sqlite3.connect(str(path))
        try:
            cur = con.cursor()
            for word, gx, ghc, en, cn in cur.execute(
                'SELECT "word", "GX", "GHC", "explanationEN", "explanationCN" FROM "WORD_DATA"'
            ):
                if not word:
                    continue
                w = word.strip()
                if not w:
                    continue
                if len(w) > self.max_word_len and len(w) <= 8:
                    self.max_word_len = len(w)
                self.words.setdefault(w, []).append(
                    {
                        "word": w,
                        "GX": (gx or "").strip(),
                        "GHC": (ghc or "").strip(),
                        "en": (en or "").strip(),
                        "cn": (cn or "").strip(),
                    }
                )
            for ch, gx, ghc, en, cn in cur.execute(
                'SELECT "character", "GX", "GHC", "explanationEN", "explanationCN" FROM "CHARACTER_DATA"'
            ):
                if not ch:
                    continue
                c = ch.strip()
                if not c:
                    continue
                self.char_lex.setdefault(c, []).append(
                    {
                        "word": c,
                        "GX": (gx or "").strip(),
                        "GHC": (ghc or "").strip(),
                        "en": (en or "").strip(),
                        "cn": (cn or "").strip(),
                    }
                )
        finally:
            con.close()

    def get_char_pron(self, ch: str, system: str = "GX") -> str:
        recs = self.chars.get(ch)
        if recs:
            r = recs[0]
            if system.upper() == "GHC":
                return r["GHC"] or r["GX202411"] or "?"
            return r["GX202411"] or r["GX202404"] or r["GHC"] or "?"
        wrecs = self.words.get(ch)
        if wrecs:
            w = wrecs[0]
            return (w["GHC"] if system.upper() == "GHC" else w["GX"]) or "?"
        return "?"

    def get_word_entry(self, word: str, system: str = "GX") -> Dict[str, Any]:
        wrecs = self.words.get(word, [])
        if not wrecs and len(word) == 1:
            wrecs = self.char_lex.get(word, [])
        if wrecs:
            primary = wrecs[0]
            # Prefer semakosa GX202411 / GHC per character when available for latest consistency
            if len(word) == 1 and word in self.chars:
                pron = self.get_char_pron(word, system=system)
                other_pron = self.get_char_pron(word, system="GHC" if system.upper() != "GHC" else "GX")
            else:
                raw_p = primary["GHC"] if system.upper() == "GHC" else primary["GX"]
                other_raw = primary["GX"] if system.upper() == "GHC" else primary["GHC"]
                # Normalize syllable joiner '.' -> '-' to match VākBod gloss spec
                pron = raw_p.replace(".", "-") if raw_p else "-".join(self.get_char_pron(c, system) for c in word)
                other_pron = other_raw.replace(".", "-") if other_raw else ""

            # Aggregate concise glosses across senses
            cn_vals = list(dict.fromkeys(r["cn"] for r in wrecs if r["cn"]))
            en_vals = list(dict.fromkeys(r["en"] for r in wrecs if r["en"]))
            cn = "；".join(cn_vals[:2])
            en = "; ".join(en_vals[:2])
            li_nums = [self.chars[c][0]["li"] for c in word if c in self.chars and self.chars[c][0]["li"]]
            return {
                "token": word,
                "pron": pron,
                "alt_pron": other_pron,
                "cn": cn,
                "en": en,
                "li": "-".join(li_nums),
                "is_tangut": True,
                "senses_count": len(wrecs),
            }

        # Fallback to character pronunciation DB only
        if len(word) == 1 and word in self.chars:
            r = self.chars[word][0]
            pron = r["GHC"] if system.upper() == "GHC" else (r["GX202411"] or r["GHC"])
            alt = r["GX202411"] if system.upper() == "GHC" else r["GHC"]
            return {
                "token": word,
                "pron": pron or "?",
                "alt_pron": alt or "",
                "cn": "",
                "en": "",
                "li": r["li"],
                "is_tangut": True,
                "senses_count": 0,
            }

        return {
            "token": word,
            "pron": word,
            "alt_pron": "",
            "cn": "",
            "en": "",
            "li": "",
            "is_tangut": False,
            "senses_count": 0,
        }

    def segment_and_annotate(
        self,
        text: str,
        system: str = "GX",
    ) -> Dict[str, Any]:
        """Segment Tangut text via longest-match lexicon lookup and produce draft gloss."""
        clean = text.strip()
        tokens: List[Dict[str, Any]] = []
        char_details: List[Dict[str, Any]] = []

        i = 0
        n = len(clean)
        while i < n:
            ch = clean[i]
            if ch.isspace():
                i += 1
                continue
            if is_tangut_char(ch):
                matched = None
                max_l = min(self.max_word_len, n - i)
                for l in range(max_l, 0, -1):
                    cand = clean[i : i + l]
                    if all(is_tangut_char(c) for c in cand) and cand in self.words:
                        matched = cand
                        break
                word = matched or ch
                tokens.append(self.get_word_entry(word, system=system))
                for c in word:
                    c_recs = self.chars.get(c, [])
                    w_recs = self.words.get(c, []) or self.char_lex.get(c, [])
                    c_info = c_recs[0] if c_recs else {}
                    w_info = w_recs[0] if w_recs else {}
                    char_details.append(
                        {
                            "char": c,
                            "codepoint": f"U+{ord(c):05X}",
                            "li": c_info.get("li", ""),
                            "GX202411": c_info.get("GX202411") or w_info.get("GX", ""),
                            "GHC": c_info.get("GHC") or w_info.get("GHC", ""),
                            "sea": c_info.get("sea", ""),
                            "homophones": c_info.get("homophones", ""),
                            "cn": w_info.get("cn", ""),
                            "en": w_info.get("en", ""),
                        }
                    )
                i += len(word)
            else:
                # Non-Tangut punctuation or CJK/Latin token
                j = i + 1
                if ch not in "。，、；：！？（）()「」『』《》/.,;:!?":
                    while j < n and not clean[j].isspace() and not is_tangut_char(clean[j]) and clean[j] not in "。，、；：！？（）()":
                        j += 1
                tok = clean[i:j]
                tokens.append(
                    {
                        "token": tok,
                        "pron": "/" if tok in ("。", ".") else tok,
                        "alt_pron": "",
                        "cn": tok if tok in "。，、；：！？" else "",
                        "en": "",
                        "li": "",
                        "is_tangut": False,
                        "senses_count": 0,
                    }
                )
                i = j

        if contains_tangut(clean):
            ex_lines = [
                re.sub(r"[ \t]+", "", ln.strip())
                for ln in clean.splitlines()
                if ln.strip()
            ]
            ex_line = "\n".join(ex_lines) if ex_lines else re.sub(r"[ \t]+", "", clean)
        else:
            ex_line = clean
        gla_line = " ".join(t["token"] for t in tokens)
        glb_line = " ".join(t["pron"] for t in tokens)
        glc_parts = []
        for t in tokens:
            if t["cn"] and t["en"]:
                gloss_txt = f"{t['cn']} ({t['en']})"
            elif t["cn"]:
                gloss_txt = t["cn"]
            elif t["en"]:
                gloss_txt = t["en"]
            else:
                gloss_txt = t["token"]
            glc_parts.append(f"[{gloss_txt}]")
        glc_line = " ".join(glc_parts)

        draft_gloss = (
            "```gloss\n"
            f"\\ex {ex_line}\n"
            f"\\gla {gla_line}\n"
            f"\\glb {glb_line}\n"
            f"\\glc {glc_line}\n"
            "\\ft （請結合上下文完成通順譯文）\n"
            "```"
        )

        return {
            "system": system.upper(),
            "ex": ex_line,
            "gla": gla_line,
            "glb": glb_line,
            "glc": glc_line,
            "draft_gloss": draft_gloss,
            "tokens": tokens,
            "characters": char_details,
        }

    def lookup(self, query: str, limit: int = 30) -> List[Dict[str, Any]]:
        """Search Tangut characters & words by Tangut glyph, Li Fanwen #, GX/GHC, CN, or EN."""
        q = query.strip()
        if not q:
            return []
        results: List[Dict[str, Any]] = []
        seen = set()

        # 1. Direct Tangut characters / words
        if contains_tangut(q):
            if q in self.words:
                for r in self.words[q][:limit]:
                    key = (r["word"], r["GX"], r["cn"])
                    if key not in seen:
                        seen.add(key)
                        results.append(self._format_lookup_row(r["word"], r))
            for ch in q:
                if is_tangut_char(ch):
                    char_rows = self.words.get(ch, []) or self.char_lex.get(ch, [])
                    for r in char_rows:
                        key = (r["word"], r["GX"], r["cn"])
                        if key not in seen:
                            seen.add(key)
                            results.append(self._format_lookup_row(ch, r))
                    if ch in self.chars and not char_rows:
                        for c_info in self.chars[ch]:
                            key = (ch, c_info["GX202411"], "")
                            if key not in seen:
                                seen.add(key)
                                results.append(self._format_lookup_row(ch, {}, c_info))
            return results[:limit]

        # 2. Li Fanwen number lookup (e.g. "0001" or "1")
        if q.isdigit():
            q_pad = q.zfill(4)
            for ch, recs in self.chars.items():
                for c_info in recs:
                    if c_info["li"] == q_pad or c_info["li"].lstrip("0") == q.lstrip("0"):
                        w_info = self.words.get(ch, [{}])[0]
                        results.append(self._format_lookup_row(ch, w_info, c_info))
            return results[:limit]

        # 3. Pronunciation (GX/GHC) or CN/EN keyword search
        q_low = q.lower()
        for word, wrecs in self.words.items():
            for r in wrecs:
                if (
                    q_low in r["cn"].lower()
                    or q_low in r["en"].lower()
                    or q_low in r["GX"].lower()
                    or q_low in r["GHC"].lower()
                ):
                    results.append(self._format_lookup_row(word, r))
                    if len(results) >= limit:
                        return results
        return results

    def _format_lookup_row(
        self,
        word: str,
        w_info: Dict[str, str],
        c_info: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        if c_info is None and len(word) == 1 and word in self.chars:
            c_info = self.chars[word][0]
        c_info = c_info or {}
        return {
            "word": word,
            "codepoint": " ".join(f"U+{ord(c):05X}" for c in word if is_tangut_char(c)),
            "li": c_info.get("li", ""),
            "GX202411": c_info.get("GX202411") or w_info.get("GX", ""),
            "GHC": c_info.get("GHC") or w_info.get("GHC", ""),
            "sea": c_info.get("sea", ""),
            "homophones": c_info.get("homophones", ""),
            "cn": w_info.get("cn", ""),
            "en": w_info.get("en", ""),
        }


@lru_cache(maxsize=1)
def get_tangut_db() -> TangutDatabase:
    return TangutDatabase()


def build_tangut_reference_links(query_text: str = "") -> Dict[str, str]:
    return {
        "tangut_annotation_tool": "https://tinbreaker.github.io/Tangut-Script-Annotation-Tool/",
        "flagrain_ocr": "https://ocr.flagrain.cn/",
        "tangut_pronunciation_db": "https://semakosa.github.io/tangut-pronunciation-db/",
    }
