"""Bidirectional transliteration and script utilities for Sanskrit and Tibetan.

Supports:
- Devanagari <-> IAST (Sanskrit)
- Tibetan Unicode <-> EWTS Wylie (Tibetan)
- Script detection and Tibetan spacing normalization (ensuring zero stray spaces
  inside Tibetan Unicode words, as required by the glossing specification).
"""

from __future__ import annotations

import re
import unicodedata
from typing import Dict, List, Tuple

# ---------------------------------------------------------------------------
# Script detection
# ---------------------------------------------------------------------------

_DEVA_RE = re.compile(r"[\u0900-\u097F]")
_TIB_RE = re.compile(r"[\u0F00-\u0FFF]")
_TANGUT_RE = re.compile(r"[\U00017000-\U000187FF\U00018D00-\U00018D08]")
_IAST_DIACRITIC_RE = re.compile(r"[āīūṛṝḷḹṃḥṅñṭḍṇśṣĀĪŪṚṜḶḸṂḤṄÑṬḌṆŚṢ]")
_WYLIE_HINT_RE = re.compile(
    r"\b(?:bs|br|bg|bd|bm|bz|bl|rg|rd|rn|rb|rm|rz|rl|sg|sd|sn|sb|sm|sz|sl|"
    r"kh|gh|ch|jh|th|dh|ph|bh|ts|tsh|dz|zh|sh|ng|ny|ky|khy|gy|py|phy|by|my|"
    r"kr|khr|gr|tr|thr|dr|pr|phr|br|sr|hr|kl|gl|bl|zl|rl|sl)[a-z'/\-\.\s]"
)
_NON_WYLIE_LATIN_RE = re.compile(r"[fqvxFQVX]")
_ENGLISH_PROSE_WORDS = {
    "the", "of", "and", "to", "in", "for", "with", "from", "this", "that",
    "these", "those", "lesson", "chapter", "section", "page", "note",
    "introduction", "adapted", "analysis", "continued", "ocr", "done",
    "model", "utc", "english", "sanskrit", "tibetan", "tangut", "translation",
}


def _looks_like_english_prose(text: str) -> bool:
    """Return True if a Latin-script string is clearly English prose/headings rather than Wylie."""
    words = re.findall(r"[A-Za-z]+", text)
    if not words:
        return False
    # Standard Tibetan Wylie never uses f, q, v, x
    if _NON_WYLIE_LATIN_RE.search(text):
        return True
    lower_words = [w.lower() for w in words]
    eng_hits = sum(1 for w in lower_words if w in _ENGLISH_PROSE_WORDS)
    if eng_hits >= 2 or (len(words) <= 6 and eng_hits >= 1 and any(w[0].isupper() for w in words)):
        return True
    # Common English suffixes not found in EWTS Wylie
    if any(re.search(r"(?:tion|ment|ness|ould|ight|ing)$", w) for w in lower_words):
        return True
    return False


def detect_script(text: str) -> str:
    """Detect primary script of a text snippet.

    Returns one of:
    - 'sanskrit_deva'
    - 'tibetan_unicode'
    - 'sanskrit_iast'
    - 'tibetan_wylie'
    - 'mixed'
    - 'unknown'
    """
    deva_count = len(_DEVA_RE.findall(text))
    tib_count = len(_TIB_RE.findall(text))
    tangut_count = len(_TANGUT_RE.findall(text))

    if tangut_count > 0 and tangut_count >= max(deva_count, tib_count):
        return "tangut"
    if deva_count > 0 and tib_count > 0:
        if deva_count > tib_count * 3:
            return "sanskrit_deva"
        if tib_count > deva_count * 3:
            return "tibetan_unicode"
        return "mixed"
    if deva_count > 0:
        return "sanskrit_deva"
    if tib_count > 0:
        return "tibetan_unicode"
    if _IAST_DIACRITIC_RE.search(text):
        return "sanskrit_iast"
    if _looks_like_english_prose(text):
        return "unknown"
    if _WYLIE_HINT_RE.search(text.lower()) or "/" in text:
        return "tibetan_wylie"
    return "unknown"


# ---------------------------------------------------------------------------
# Devanagari <-> IAST
# ---------------------------------------------------------------------------

_DEVA_VOWELS: Dict[str, str] = {
    "अ": "a",
    "आ": "ā",
    "इ": "i",
    "ई": "ī",
    "उ": "u",
    "ऊ": "ū",
    "ऋ": "ṛ",
    "ॠ": "ṝ",
    "ऌ": "ḷ",
    "ॡ": "ḹ",
    "ए": "e",
    "ऐ": "ai",
    "ओ": "o",
    "औ": "au",
}

_DEVA_MATRAS: Dict[str, str] = {
    "ा": "ā",
    "ि": "i",
    "ी": "ī",
    "ु": "u",
    "ू": "ū",
    "ृ": "ṛ",
    "ॄ": "ṝ",
    "ॢ": "ḷ",
    "ॣ": "ḹ",
    "े": "e",
    "ै": "ai",
    "ो": "o",
    "ौ": "au",
}

_DEVA_CONSONANTS: Dict[str, str] = {
    "क": "k",
    "ख": "kh",
    "ग": "g",
    "घ": "gh",
    "ङ": "ṅ",
    "च": "c",
    "छ": "ch",
    "ज": "j",
    "झ": "jh",
    "ञ": "ñ",
    "ट": "ṭ",
    "ठ": "ṭh",
    "ड": "ḍ",
    "ढ": "ḍh",
    "ण": "ṇ",
    "त": "t",
    "थ": "th",
    "द": "d",
    "ध": "dh",
    "न": "n",
    "प": "p",
    "फ": "ph",
    "ब": "b",
    "भ": "bh",
    "म": "m",
    "य": "y",
    "र": "r",
    "ल": "l",
    "ळ": "ḻ",
    "व": "v",
    "श": "ś",
    "ष": "ṣ",
    "स": "s",
    "ह": "h",
}

_DEVA_SIGNS: Dict[str, str] = {
    "ं": "ṃ",
    "ः": "ḥ",
    "ँ": "m̐",
    "ऽ": "'",
    "ॐ": "oṃ",
    "।": "/",
    "॥": "//",
    "०": "0",
    "१": "1",
    "२": "2",
    "३": "3",
    "४": "4",
    "५": "5",
    "६": "6",
    "७": "7",
    "८": "8",
    "९": "9",
}

_VIRAMA = "्"


def devanagari_to_iast(text: str) -> str:
    """Convert Devanagari Unicode string to IAST transliteration."""
    text = unicodedata.normalize("NFC", text)
    out: List[str] = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if ch in _DEVA_CONSONANTS:
            base = _DEVA_CONSONANTS[ch]
            nxt = text[i + 1] if i + 1 < n else ""
            if nxt == _VIRAMA:
                out.append(base)
                i += 2
            elif nxt in _DEVA_MATRAS:
                out.append(base + _DEVA_MATRAS[nxt])
                i += 2
            else:
                out.append(base + "a")
                i += 1
        elif ch in _DEVA_VOWELS:
            out.append(_DEVA_VOWELS[ch])
            i += 1
        elif ch in _DEVA_SIGNS:
            out.append(_DEVA_SIGNS[ch])
            i += 1
        elif ch in _DEVA_MATRAS:
            out.append(_DEVA_MATRAS[ch])
            i += 1
        elif ch == _VIRAMA:
            i += 1
        else:
            out.append(ch)
            i += 1
    return "".join(out)


_IAST_VOWELS_REV: List[Tuple[str, str, str]] = [
    # (iast, standalone_deva, matra_deva)
    ("ai", "ऐ", "ै"),
    ("au", "औ", "ौ"),
    ("ā", "आ", "ा"),
    ("ī", "ई", "ी"),
    ("ū", "ऊ", "ू"),
    ("ṝ", "ॠ", "ॄ"),
    ("ḹ", "ॡ", "ॣ"),
    ("ṛ", "ऋ", "ृ"),
    ("ḷ", "ऌ", "ॢ"),
    ("a", "अ", ""),
    ("i", "इ", "ि"),
    ("u", "उ", "ु"),
    ("e", "ए", "े"),
    ("o", "ओ", "ो"),
]

_IAST_CONSONANTS_REV: List[Tuple[str, str]] = sorted(
    [(v, k) for k, v in _DEVA_CONSONANTS.items()],
    key=lambda kv: -len(kv[0]),
)


def iast_to_devanagari(text: str) -> str:
    """Convert IAST string to Devanagari Unicode."""
    text = unicodedata.normalize("NFC", text).lower()
    out: List[str] = []
    i = 0
    n = len(text)
    while i < n:
        if text.startswith("//", i):
            out.append("॥")
            i += 2
            continue
        if text[i] == "/":
            out.append("।")
            i += 1
            continue
        if text.startswith("m̐", i):
            out.append("ँ")
            i += 2
            continue
        if text[i] == "ṃ":
            out.append("ं")
            i += 1
            continue
        if text[i] == "ḥ":
            out.append("ः")
            i += 1
            continue
        if text[i] in ("'", "’"):
            out.append("ऽ")
            i += 1
            continue

        matched_cons = None
        for iast_c, deva_c in _IAST_CONSONANTS_REV:
            if text.startswith(iast_c, i):
                matched_cons = (iast_c, deva_c)
                break

        if matched_cons:
            iast_c, deva_c = matched_cons
            i += len(iast_c)
            matched_v = None
            for iast_v, _, matra in _IAST_VOWELS_REV:
                if text.startswith(iast_v, i):
                    matched_v = (iast_v, matra)
                    break
            if matched_v:
                out.append(deva_c + matched_v[1])
                i += len(matched_v[0])
            else:
                out.append(deva_c + _VIRAMA)
            continue

        matched_v = None
        for iast_v, standalone, _ in _IAST_VOWELS_REV:
            if text.startswith(iast_v, i):
                matched_v = (iast_v, standalone)
                break
        if matched_v:
            out.append(matched_v[1])
            i += len(matched_v[0])
            continue

        out.append(text[i])
        i += 1
    return "".join(out)


# ---------------------------------------------------------------------------
# Tibetan Unicode <-> EWTS Wylie
# ---------------------------------------------------------------------------

_TIB_BASE_TO_WYLIE: Dict[str, str] = {
    "ཀ": "k",
    "ཁ": "kh",
    "ག": "g",
    "ང": "ng",
    "ཅ": "c",
    "ཆ": "ch",
    "ཇ": "j",
    "ཉ": "ny",
    "ཏ": "t",
    "ཐ": "th",
    "ད": "d",
    "ན": "n",
    "པ": "p",
    "ཕ": "ph",
    "བ": "b",
    "མ": "m",
    "ཙ": "ts",
    "ཚ": "tsh",
    "ཛ": "dz",
    "ཝ": "w",
    "ཞ": "zh",
    "ཟ": "z",
    "འ": "'",
    "ཡ": "y",
    "ར": "r",
    "ལ": "l",
    "ཤ": "sh",
    "ས": "s",
    "ཧ": "h",
    "ཨ": "",
    # Sanskrit retroflex / extended Tibetan letters
    "ཊ": "T",
    "ཋ": "Th",
    "ཌ": "D",
    "ཎ": "N",
    "ཥ": "Sh",
    "ཪ": "R",
}

_TIB_SUB_TO_WYLIE: Dict[str, str] = {
    "ྐ": "k",
    "ྑ": "kh",
    "ྒ": "g",
    "ྔ": "ng",
    "ྕ": "c",
    "ྖ": "ch",
    "ྗ": "j",
    "ྙ": "ny",
    "ྟ": "t",
    "主题": "",  # unused placeholder guard
    "ྠ": "th",
    "ྡ": "d",
    "ྣ": "n",
    "ྤ": "p",
    "ྥ": "ph",
    "ྦ": "b",
    "ྨ": "m",
    "ྩ": "ts",
    "ྪ": "tsh",
    "ྫ": "dz",
    "ྭ": "w",
    "ྮ": "zh",
    "ྯ": "z",
    "ྰ": "'",
    "ྱ": "y",
    "ྲ": "r",
    "ླ": "l",
    "ྴ": "sh",
    "ས": "s",
    "ྶ": "s",
    "ྷ": "h",
    "ྸ": "a",
    "ྚ": "T",
    "ྛ": "Th",
    "ྜ": "D",
    "ྞ": "N",
    "ྵ": "Sh",
}
_TIB_SUB_TO_WYLIE.pop("主题", None)
_TIB_SUB_TO_WYLIE.pop("ས", None)

_TIB_VOWEL_TO_WYLIE: Dict[str, str] = {
    "ི": "i",
    "ུ": "u",
    "ེ": "e",
    "ོ": "o",
    "ཱ": "A",
    "ྀ": "-i",
    "ཻ": "ai",
    "ཽ": "au",
}

_TIB_MARKS_TO_WYLIE: Dict[str, str] = {
    "ཾ": "M",
    "ཿ": "H",
    "ྃ": "~M",
    "ྂ": "~M`",
    "ༀ": "oM",
    "༄": "@",
    "༅": "#",
    "༆": "$",
    "༇": "%",
    "༈": "!",
    "།": "/",
    "༎": "//",
    "༏": ";",
    "༐": "|",
    "༑": "|",
    "༒": ":",
    "༔": ":",
    "༠": "0",
    "༡": "1",
    "༢": "2",
    "༣": "3",
    "༤": "4",
    "༥": "5",
    "༦": "6",
    "༧": "7",
    "༨": "8",
    "༩": "9",
}

_WYLIE_PREFIXES = {"g", "d", "b", "m", "'"}
_WYLIE_SUFFIXES = {"g", "ng", "d", "n", "b", "m", "'", "r", "l", "s"}
_WYLIE_POST_SUFFIXES = {"s", "d"}
_WYLIE_VOWELS = {"a", "i", "u", "e", "o", "A", "I", "U", "ai", "au"}

# Valid Tibetan prefix + root combinations for disambiguating syllable root
_PREFIX_COMPAT: Dict[str, set] = {
    "g": {"c", "ny", "t", "d", "n", "ts", "zh", "z", "y", "sh", "s"},
    "d": {"k", "g", "ng", "p", "b", "m", "ky", "gy", "py", "by", "my", "kr", "gr", "pr", "br"},
    "b": {
        "k", "g", "c", "t", "d", "ts", "zh", "z", "sh", "s",
        "ky", "gy", "kr", "gr", "kl", "rl", "sl",
        "rk", "rg", "rng", "rj", "rny", "rt", "rd", "rn", "rts", "rdz",
        "lk", "lg", "lc", "lt", "ld",
        "sk", "sg", "sng", "sny", "st", "sd", "sn", "sts",
        "sky", "sgy", "skr", "sgr", "rky", "rgy",
    },
    "m": {"kh", "g", "ng", "ch", "j", "ny", "th", "d", "n", "tsh", "dz", "khy", "gy", "khr", "gr"},
    "'": {"kh", "g", "ch", "j", "th", "d", "ph", "b", "tsh", "dz", "khy", "gy", "phy", "by", "khr", "gr", "thr", "dr", "phr", "br"},
}

# Ambiguous two-consonant sequences requiring "." in EWTS (e.g., g.y)
_DISAMBIG_DOT = {("g", "y")}


def _split_tibetan_stacks(syllable: str) -> List[Tuple[str, List[str], str, List[str]]]:
    """Parse a single Tibetan Unicode syllable into stacks: (base, subs, vowel, marks)."""
    stacks: List[Tuple[str, List[str], str, List[str]]] = []
    i = 0
    n = len(syllable)
    while i < n:
        ch = syllable[i]
        if ch in _TIB_BASE_TO_WYLIE:
            base = ch
            subs: List[str] = []
            vowels: List[str] = []
            marks: List[str] = []
            i += 1
            while i < n:
                nxt = syllable[i]
                if nxt in _TIB_SUB_TO_WYLIE:
                    subs.append(nxt)
                    i += 1
                elif nxt in _TIB_VOWEL_TO_WYLIE:
                    vowels.append(nxt)
                    i += 1
                elif nxt in ("ཾ", "ཿ", "ྃ", "ྂ"):
                    marks.append(nxt)
                    i += 1
                else:
                    break
            vowel_str = "".join(_TIB_VOWEL_TO_WYLIE[v] for v in vowels)
            # Combine A + i/u -> I/U
            if vowel_str == "Ai":
                vowel_str = "I"
            elif vowel_str == "Au":
                vowel_str = "U"
            stacks.append((base, subs, vowel_str, marks))
        else:
            i += 1
    return stacks


def tibetan_syllable_to_wylie(syllable: str) -> str:
    """Convert a single Tibetan Unicode syllable (without tsheg) to EWTS Wylie."""
    if not syllable:
        return ""
    stacks = _split_tibetan_stacks(syllable)
    if not stacks:
        return "".join(_TIB_MARKS_TO_WYLIE.get(c, c) for c in syllable)

    # Determine which stack carries the inherent 'a' vowel if no explicit vowel exists.
    has_explicit_vowel = any(bool(st[2]) for st in stacks)
    root_idx = 0
    if has_explicit_vowel:
        for idx, st in enumerate(stacks):
            if st[2]:
                root_idx = idx
                break
    else:
        # Inherent 'a' heuristics for standard Tibetan syllables:
        # 1 stack: index 0
        # 2 stacks: if stack[0] has subs or stack[1] is a valid suffix -> index 0
        #           else if stack[0] is a valid prefix compatible with stack[1] -> index 1
        # 3+ stacks: if stack[0] is prefix and stack[1] is compatible root -> index 1
        if len(stacks) == 1:
            root_idx = 0
        elif len(stacks) == 2:
            c0 = _TIB_BASE_TO_WYLIE[stacks[0][0]] + "".join(_TIB_SUB_TO_WYLIE[s] for s in stacks[0][1])
            c1 = _TIB_BASE_TO_WYLIE[stacks[1][0]] + "".join(_TIB_SUB_TO_WYLIE[s] for s in stacks[1][1])
            if stacks[0][1]:
                root_idx = 0
            elif stacks[1][1] and c0 in _WYLIE_PREFIXES:
                root_idx = 1
            elif c1 in _WYLIE_SUFFIXES and c0 not in _WYLIE_PREFIXES:
                root_idx = 0
            elif c0 in _WYLIE_PREFIXES and c1 in _PREFIX_COMPAT.get(c0, set()) and c1 not in _WYLIE_SUFFIXES:
                root_idx = 1
            elif c0 == "g" and c1 == "y":
                root_idx = 1
            else:
                root_idx = 0
        else:
            # 3 or 4 stacks
            c0 = _TIB_BASE_TO_WYLIE[stacks[0][0]] + "".join(_TIB_SUB_TO_WYLIE[s] for s in stacks[0][1])
            c1 = _TIB_BASE_TO_WYLIE[stacks[1][0]] + "".join(_TIB_SUB_TO_WYLIE[s] for s in stacks[1][1])
            c2 = _TIB_BASE_TO_WYLIE[stacks[2][0]] + "".join(_TIB_SUB_TO_WYLIE[s] for s in stacks[2][1])
            if stacks[0][1]:
                root_idx = 0
            elif c0 in _WYLIE_PREFIXES and (
                c1 in _PREFIX_COMPAT.get(c0, set()) or stacks[1][1]
            ):
                # Check if 3-stack word is actually root + suffix + post-suffix (e.g. babs, gags)
                if len(stacks) == 3 and c2 in _WYLIE_POST_SUFFIXES and c1 in _WYLIE_SUFFIXES and not stacks[1][1]:
                    # Ambiguous (e.g. dgas vs babs): if c0 == 'b' and c1 == 'b' -> babs (root 0)
                    if c1 not in _PREFIX_COMPAT.get(c0, set()):
                        root_idx = 0
                    elif c0 in ("b", "d", "g", "m", "'") and c1 in ("g", "ng", "d", "n", "b", "m", "r", "l") and c2 in ("s", "d"):
                        # Common cases like 'dgas', 'babs', 'dgos', 'gags', 'mangs'
                        # If c1 is a valid root after c0 AND c2 is suffix (like d+g+s -> dgas? No, dgas is rare; gags is root 0!)
                        # Actually in Tibetan, root+suffix+s (like legs, babs, gangs, dabs) has root at 0 unless prefix+root+s (like bcas, bgos, dgos, mngas).
                        if c1 in ("g", "ng", "n", "b", "m") and c2 == "s" and c0 not in ("'",):
                            # Check high-frequency prefix+root+suffix vs root+suffix+s
                            root_idx = 0 if c0 == c1 else 1
                        else:
                            root_idx = 1
                    else:
                        root_idx = 1
                else:
                    root_idx = 1
            else:
                root_idx = 0

    parts: List[str] = []
    for idx, (base, subs, vowel, marks) in enumerate(stacks):
        w_base = _TIB_BASE_TO_WYLIE[base]
        w_subs = "".join(_TIB_SUB_TO_WYLIE[s] for s in subs)
        if idx > 0 and not subs and not stacks[idx - 1][1]:
            prev_base = _TIB_BASE_TO_WYLIE[stacks[idx - 1][0]]
            if (prev_base, w_base) in _DISAMBIG_DOT and idx == root_idx:
                parts.append(".")
        if base == "ཨ" and not subs:
            w = vowel if vowel else "a"
        else:
            w = w_base + w_subs
            if vowel:
                w += vowel
            elif idx == root_idx and not has_explicit_vowel:
                w += "a"
        if marks:
            w += "".join(_TIB_MARKS_TO_WYLIE.get(m, "") for m in marks)
        parts.append(w)

    return "".join(parts)


def tibetan_to_wylie(text: str, multi_syllable_sep: str = "-") -> str:
    """Convert Tibetan Unicode text to EWTS Wylie.

    Within each space-separated token (word), Tibetan syllables separated by
    tsheg (་) are joined with `multi_syllable_sep` (default '-' per the user's
    glossing rule: 多個音節中間用 - 連接，詞與詞之間空格).
    """
    tokens = text.split()
    if not tokens:
        return ""

    out_tokens: List[str] = []
    for tok in tokens:
        # Split token keeping punctuation like ། ༎ ༔
        pieces = re.split(r"([།༎༏༐༑༒༔༄༅༆༇༈\s]+)", tok)
        token_out: List[str] = []
        for piece in pieces:
            if not piece:
                continue
            if all(ch in _TIB_MARKS_TO_WYLIE for ch in piece):
                token_out.append("".join(_TIB_MARKS_TO_WYLIE[c] for c in piece))
            else:
                # Split by tsheg ་ (U+0F0B) or non-breaking tsheg ༌ (U+0F0C)
                raw_syls = [s for s in re.split(r"[་༌]", piece) if s]
                w_syls = [tibetan_syllable_to_wylie(s) for s in raw_syls]
                token_out.append(multi_syllable_sep.join(w_syls))
        out_tokens.append("".join(token_out))
    return " ".join(out_tokens)


# ---------------------------------------------------------------------------
# Wylie (EWTS) -> Tibetan Unicode
# ---------------------------------------------------------------------------

_WYLIE_TO_BASE: Dict[str, str] = {v: k for k, v in _TIB_BASE_TO_WYLIE.items() if v}
_WYLIE_TO_SUB: Dict[str, str] = {v: k for k, v in _TIB_SUB_TO_WYLIE.items() if v}
_WYLIE_TO_VOWEL: Dict[str, str] = {
    "a": "",
    "i": "ི",
    "u": "ུ",
    "e": "ེ",
    "o": "ོ",
    "A": "ཱ",
    "I": "ཱི",
    "U": "ཱུ",
    "ai": "ཻ",
    "au": "ཽ",
    "-i": "ྀ",
}

_SUPERSCRIPTS: Dict[str, set] = {
    "r": {"k", "g", "ng", "j", "ny", "t", "d", "n", "b", "m", "ts", "dz"},
    "l": {"k", "g", "ng", "c", "j", "t", "d", "p", "b", "h"},
    "s": {"k", "g", "ng", "ny", "t", "d", "n", "p", "b", "m", "ts"},
}

_SUBSCRIPTS: Dict[str, set] = {
    "y": {"k", "kh", "g", "p", "ph", "b", "m", "h"},
    "r": {"k", "kh", "g", "t", "th", "d", "n", "p", "ph", "b", "m", "sh", "s", "h"},
    "l": {"k", "g", "b", "z", "r", "s"},
    "w": {"k", "kh", "g", "c", "ny", "t", "d", "ts", "tsh", "zh", "z", "r", "l", "sh", "s", "h"},
}

_WYLIE_CONS_SORTED = sorted(_WYLIE_TO_BASE.keys(), key=lambda s: -len(s))
_WYLIE_VOWELS_SORTED = sorted(_WYLIE_TO_VOWEL.keys(), key=lambda s: -len(s))


def _tokenize_wylie_consonants(cluster: str) -> List[str]:
    """Tokenize a consonant-only Wylie cluster into Tibetan consonant tokens."""
    tokens: List[str] = []
    i = 0
    n = len(cluster)
    while i < n:
        if cluster[i] in (".", "+"):
            tokens.append(cluster[i])
            i += 1
            continue
        matched = None
        for c in _WYLIE_CONS_SORTED:
            if cluster.startswith(c, i):
                matched = c
                break
        if matched:
            tokens.append(matched)
            i += len(matched)
        else:
            tokens.append(cluster[i])
            i += 1
    return tokens


def _stack_onset(tokens: List[str]) -> str:
    """Convert an onset list of Wylie consonant tokens into Tibetan Unicode (prefix + stack)."""
    if not tokens:
        return "ཨ"

    # Explicit dot separates prefix from root (e.g. g.y -> ག + ཡ)
    if "." in tokens:
        idx = tokens.index(".")
        left = tokens[:idx]
        right = tokens[idx + 1 :]
        return "".join(_WYLIE_TO_BASE.get(t, t) for t in left) + _stack_onset(right)

    # Explicit '+' forces stacking
    if "+" in tokens:
        clean = [t for t in tokens if t != "+"]
        if not clean:
            return ""
        res = _WYLIE_TO_BASE.get(clean[0], clean[0])
        for sub in clean[1:]:
            res += _WYLIE_TO_SUB.get(sub, _WYLIE_TO_BASE.get(sub, sub))
        return res

    if len(tokens) == 1:
        return _WYLIE_TO_BASE.get(tokens[0], tokens[0])

    # Try peeling a Tibetan prefix (g, d, b, m, ') when length >= 2
    prefix = ""
    rest = tokens
    if len(tokens) >= 2 and tokens[0] in _WYLIE_PREFIXES:
        rem = tokens[1:]
        rem_str = "".join(rem)
        # Check whether tokens[0] + tokens[1] is actually a subscript stack (like gr, gl, br, bl, by, dr, my)
        is_subscript_pair = (
            len(tokens) == 2 and tokens[1] in _SUBSCRIPTS and tokens[0] in _SUBSCRIPTS[tokens[1]]
        )
        # Special case: 'b' + 'l' can be bl (subjoined l) or prefix b + l; in EWTS bl = བླ
        if not is_subscript_pair:
            if len(rem) >= 2 or rem_str in _PREFIX_COMPAT.get(tokens[0], set()):
                prefix = _WYLIE_TO_BASE[tokens[0]]
                rest = rem

    if len(rest) == 1:
        return prefix + _WYLIE_TO_BASE.get(rest[0], rest[0])

    # Build stacked consonant from rest: optional superscript + root + optional subscript(s)
    # 1. Check superscript
    if len(rest) >= 2 and rest[0] in _SUPERSCRIPTS and rest[1] in _SUPERSCRIPTS[rest[0]]:
        sup = _WYLIE_TO_BASE[rest[0]]
        sub_root = _WYLIE_TO_SUB.get(rest[1], _WYLIE_TO_BASE.get(rest[1], rest[1]))
        subs = "".join(_WYLIE_TO_SUB.get(c, _WYLIE_TO_BASE.get(c, c)) for c in rest[2:])
        return prefix + sup + sub_root + subs

    # 2. Root + subscript(s)
    if len(rest) >= 2 and rest[1] in _SUBSCRIPTS and rest[0] in _SUBSCRIPTS[rest[1]]:
        root = _WYLIE_TO_BASE[rest[0]]
        subs = "".join(_WYLIE_TO_SUB.get(c, _WYLIE_TO_BASE.get(c, c)) for c in rest[1:])
        return prefix + root + subs

    # Fallback: emit linearly
    return prefix + "".join(_WYLIE_TO_BASE.get(c, c) for c in rest)


def wylie_syllable_to_tibetan(syl: str) -> str:
    """Convert a single EWTS Wylie syllable to Tibetan Unicode (without tsheg)."""
    if not syl:
        return ""
    # Handle pure punctuation
    if syl == "//":
        return "༎"
    if syl == "/":
        return "།"
    if syl == ":":
        return "༔"

    # Find first vowel position
    v_pos = -1
    v_tok = ""
    i = 0
    while i < len(syl):
        matched = None
        for v in _WYLIE_VOWELS_SORTED:
            if syl.startswith(v, i):
                matched = v
                break
        if matched:
            v_pos = i
            v_tok = matched
            break
        i += 1

    if v_pos == -1:
        # Consonant-only syllable (e.g., abbreviated/Sanskrit)
        return _stack_onset(_tokenize_wylie_consonants(syl))

    onset_str = syl[:v_pos]
    coda_str = syl[v_pos + len(v_tok) :]

    # Handle Sanskrit marks at end of coda (M, H)
    marks = ""
    while coda_str.endswith("M") or coda_str.endswith("H"):
        if coda_str.endswith("M"):
            marks = "ཾ" + marks
            coda_str = coda_str[:-1]
        elif coda_str.endswith("H"):
            marks = "ཿ" + marks
            coda_str = coda_str[:-1]

    onset_tib = _stack_onset(_tokenize_wylie_consonants(onset_str))
    vowel_tib = _WYLIE_TO_VOWEL[v_tok]

    # Coda may contain a second vowel in contractions like pa'i, ba'o, de'i
    coda_tib = ""
    if coda_str:
        coda_has_vowel = any(v in coda_str for v in ("a", "i", "u", "e", "o", "A", "I", "U"))
        if coda_has_vowel and "'" in coda_str:
            # e.g., "'i" or "r'i"
            apos_idx = coda_str.index("'")
            pre_apos = coda_str[:apos_idx]
            post_apos = coda_str[apos_idx:]
            if pre_apos:
                coda_tib += "".join(
                    _WYLIE_TO_BASE.get(t, t) for t in _tokenize_wylie_consonants(pre_apos)
                )
            # Recursively convert 'i / 'o / 'am / 'ang
            coda_tib += wylie_syllable_to_tibetan(post_apos)
        else:
            coda_tib = "".join(
                _WYLIE_TO_BASE.get(t, t) for t in _tokenize_wylie_consonants(coda_str)
            )

    return onset_tib + vowel_tib + coda_tib + marks


def wylie_to_tibetan(text: str, keep_word_spaces: bool = False) -> str:
    """Convert EWTS Wylie text to Tibetan Unicode.

    By default (`keep_word_spaces=False`), enforces the user's strict rule:
    藏文字母中間不要空格 (no ASCII spaces between Tibetan syllables/words;
    a single space is only preserved after shad `།` if present in input).
    """
    # Normalize punctuation spacing
    parts = re.split(r"(\s+|//|/|:)", text.strip())
    out: List[str] = []
    for part in parts:
        if not part:
            continue
        if part.isspace():
            if keep_word_spaces:
                out.append(" ")
            elif out and out[-1].endswith(("།", "༎", "༔")):
                out.append(" ")
            continue
        if part == "//":
            if out and out[-1].endswith("་"):
                out[-1] = out[-1][:-1]
            out.append("༎")
            continue
        if part == "/":
            # Remove trailing tsheg before shad (except after ང)
            if out and out[-1].endswith("་") and not out[-1].endswith("ང་"):
                out[-1] = out[-1][:-1]
            out.append("།")
            continue
        if part == ":":
            out.append("༔")
            continue

        # Multi-syllable Wylie token joined by '-' or '.' (except g.y)
        # Protect g.y before splitting on '-' or '.'
        protected = part.replace("g.y", "g__DOT__y")
        syls = [s.replace("g__DOT__y", "g.y") for s in re.split(r"[-.]", protected) if s]
        tib_syls = [wylie_syllable_to_tibetan(s) for s in syls]
        out.append("་".join(tib_syls) + "་")

    result = "".join(out)
    # Remove trailing tsheg before shad/double-shad (except after ང)
    result = re.sub(r"(?<!ང)་([།༎])", r"\1", result)
    # Remove stray spaces inside Tibetan text if keep_word_spaces=False
    if not keep_word_spaces:
        result = normalize_tibetan_spacing(result)
    return result.strip()


def normalize_tibetan_spacing(text: str) -> str:
    """Remove stray ASCII spaces between Tibetan Unicode characters.

    Preserves spaces only immediately after shad (`།` / `༎` / `༔`) when separating clauses.
    """
    # Collapse multiple spaces
    text = re.sub(r"[ \t]+", " ", text)
    # Remove spaces directly between Tibetan letters/tsheg (when not preceded by shad)
    text = re.sub(r"(?<=[\u0F00-\u0F0C\u0F15-\u0FFF]) (?=[\u0F00-\u0FFF])", "", text)
    # Also ensure space before shad is removed
    text = re.sub(r" +([།༎༔])", r"\1", text)
    return text.strip()
