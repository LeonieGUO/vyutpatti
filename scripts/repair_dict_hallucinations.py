#!/usr/bin/env python3
"""
High-precision repair for MLX Qwen2.5-3B V4 dictionary pre-gloss hallucinations
and Han Xiaomang phonetic-prefix pollution in `Vyutpatti-Library/gloss_cache.json`,
plus poisoned runtime cache cleanup in `gloss_runtime_cache.json`.

Strictly ONLY modifies `status == "draft"` entries (NEVER touches `verified` or `imported`).
"""

from __future__ import annotations

import argparse
import ctypes
import datetime as dt
import json
import os
import re
import sqlite3
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Dict, List, Set

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "scripts"
GLOSSER_SRC = Path(
    os.environ.get("TANGUT_GLOSSER_SRC", str(REPO_ROOT.parent / "tangut-glosser" / "src"))
)
for p in (SCRIPTS_DIR, GLOSSER_SRC):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from regloss_dict_v4_standard import enforce_v4_glc, format_entry_markdown, resolve_library_dir  # noqa: E402
from tangut_glosser.lexicon import TangutLexicon  # noqa: E402
from tangut_glosser.tag_normalizer import TagNormalizer  # noqa: E402

TGT_DB = REPO_ROOT / "server" / "philology" / "data" / "tangut" / "tgt_data.db"
PURE_TAG_RE = re.compile(r"^-?[A-Z0-9:._/-]+$")
SMALL_CAPS_RE = re.compile(r"[ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ₁₂₃₄]+")


def _build_t2s():
    """Use macOS CoreFoundation ICU Traditional-Simplified transform when available."""
    try:
        cf = ctypes.CDLL("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
        cf.CFStringCreateWithCString.restype = ctypes.c_void_p
        cf.CFStringCreateWithCString.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_uint32]
        cf.CFStringCreateMutableCopy.restype = ctypes.c_void_p
        cf.CFStringCreateMutableCopy.argtypes = [ctypes.c_void_p, ctypes.c_long, ctypes.c_void_p]
        cf.CFStringTransform.restype = ctypes.c_bool
        cf.CFStringTransform.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_bool]
        cf.CFStringGetCString.restype = ctypes.c_bool
        cf.CFStringGetCString.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_long, ctypes.c_uint32]
        cf.CFRelease.argtypes = [ctypes.c_void_p]
        utf8 = 0x08000100
        transform_id = cf.CFStringCreateWithCString(None, b"Traditional-Simplified", utf8)
        cache: Dict[str, str] = {}

        def _conv(text: str) -> str:
            if not text:
                return ""
            hit = cache.get(text)
            if hit is not None:
                return hit
            b = text.encode("utf-8")
            s_ref = cf.CFStringCreateWithCString(None, b, utf8)
            m_ref = cf.CFStringCreateMutableCopy(None, 0, s_ref)
            cf.CFStringTransform(m_ref, None, transform_id, False)
            buf = ctypes.create_string_buffer(len(b) * 2 + 64)
            cf.CFStringGetCString(m_ref, buf, len(buf), utf8)
            cf.CFRelease(m_ref)
            cf.CFRelease(s_ref)
            res = buf.value.decode("utf-8")
            if len(cache) < 250000:
                cache[text] = res
            return res

        if _conv("鳳凰禮法") == "凤凰礼法":
            return _conv
    except Exception:
        pass
    return lambda s: s or ""


t2s = _build_t2s()


def norm_s(s: str) -> str:
    return t2s(s or "").replace("风凰", "凤凰")


def cjk_set(s: str) -> Set[str]:
    return set(re.findall(r"[\u4e00-\u9fff]", norm_s(s)))


def split_senses(raw: str, strip_smallcaps: bool = True) -> List[str]:
    if not raw:
        return []
    s = re.sub(r"[（(][^）)]*[）)]", "", raw)
    s = re.sub(r"【[^】]*】", "", s)
    s = re.sub(r"[①②③④⑤⑥⑦⑧⑨⑩㊀㊁㊂㊃]", "；", s)
    if strip_smallcaps:
        s = SMALL_CAPS_RE.sub("", s)
    out: List[str] = []
    for p in re.split(r"[；;，,。、/\n]+", s):
        p = re.sub(r"^\d+\.\s*", "", p).strip()
        p = re.sub(r"也$", "", p).strip()
        p = re.sub(r"[《》「」『』\[\]]", "", p).strip()
        if p and re.search(r"[\u4e00-\u9fff]", p) and len(p) <= 8:
            if p not in out:
                out.append(p)
    return out


def pick_clean_fallback(senses: List[str]) -> str:
    """Pick the cleanest concise sense (1-3 CJK chars preferred, avoiding unpunctuated synonym strings)."""
    for s in senses:
        if 1 <= len(s) <= 3 and re.fullmatch(r"[\u4e00-\u9fff]+", s):
            return s
    for s in senses:
        if re.fullmatch(r"[\u4e00-\u9fff]+", s):
            return s[:2]
    return senses[0] if senses else ""


PHANTOM_PRIORS = {
    norm_s(x)
    for x in [
        "禮-法", "禮隊", "神足", "瑁-凝", "焕然", "燕-GEN", "燕-鳳", "無盡(無盡)",
        "眾生", "經", "經卷", "誦讀", "誦", "誦論", "比丘", "妄心", "祈請",
        "端嚴", "鬼魔", "雌雄", "荒野", "奴僕", "障礙", "過分", "真心", "集聚",
        "難民", "梁效王",
    ]
}

SYSTEMATIC_SINGLE_HALLUC: Dict[str, Set[str]] = {
    "𘓳": {"德", "德行"},
    "𗧘": {"眠"},
    "𗉝": {"荒野"},
    "𗺕": {"荒野"},
    "𗸦": {"诵", "誦"},
    "𗣷": {"想"},
    "𘏨": {"根"},
    "𗔬": {"鱽", "魛"},
    "𗤳": {"群", "前"},
    "𗥫": {"景"},
    "𗁷": {"就"},
}


def load_lexicon_tables(lib_dir: Path):
    word_senses: Dict[str, List[str]] = defaultdict(list)
    char_clean_senses: Dict[str, List[str]] = defaultdict(list)
    char_all_senses: Dict[str, List[str]] = defaultdict(list)
    char_phon_junk: Dict[str, Set[str]] = defaultdict(set)

    # 1. Han Xiaomang rich_detail_json.senses FIRST for single chars (cleanest 1-2 char lexical senses)
    dict_db = lib_dir / "tangut_dict_text.sqlite"
    con2 = sqlite3.connect(str(dict_db))
    for hw, etype, gs, rj in con2.execute(
        "SELECT headword, entry_type, gloss_summary, rich_detail_json "
        "FROM han_entries ORDER BY CASE WHEN entry_type='head' THEN 0 ELSE 1 END, id ASC"
    ):
        if not hw:
            continue
        t = "".join(ch for ch in hw if 0x17000 <= ord(ch) <= 0x18AFF)
        if len(t) == 1:
            rich_list: List[str] = []
            if rj:
                try:
                    rd = json.loads(rj)
                    for sn in rd.get("senses") or []:
                        for s in split_senses(sn.get("text") or ""):
                            if s not in rich_list:
                                rich_list.append(s)
                except Exception:
                    pass
            # Avoid putting homograph variant 凝 before 凤 for 𘜾
            if t != "𘜾":
                for s in rich_list:
                    if s not in char_clean_senses[t]:
                        char_clean_senses[t].append(s)
            for s in rich_list:
                if s not in char_all_senses[t]:
                    char_all_senses[t].append(s)
            gs_list = split_senses(gs)
            for s in gs_list:
                if s not in char_all_senses[t]:
                    char_all_senses[t].append(s)
            if rich_list and gs_list:
                rich_norm = {norm_s(x) for x in rich_list}
                rich_chars = set().union(*(cjk_set(x) for x in rich_list))
                for s in gs_list:
                    sn = norm_s(s)
                    if sn in rich_norm or (len(s) == 1 and s in rich_chars):
                        break
                    if len(s) >= 2 and not (cjk_set(s) & rich_chars):
                        char_phon_junk[t].add(sn)
        elif len(t) >= 2:
            for s in split_senses(gs):
                if s not in word_senses[t]:
                    word_senses[t].append(s)

    for hw, cn in con2.execute("SELECT headword, chinese_gloss FROM li_entries"):
        if not hw:
            continue
        t = "".join(ch for ch in hw if 0x17000 <= ord(ch) <= 0x18AFF)
        if len(t) == 1:
            for s in split_senses(cn):
                if s not in char_clean_senses[t]:
                    char_clean_senses[t].append(s)
                if s not in char_all_senses[t]:
                    char_all_senses[t].append(s)
    con2.close()

    # 2. tgt_data.db WORD_DATA + CHARACTER_DATA
    con1 = sqlite3.connect(str(TGT_DB))
    for w, cn in con1.execute("SELECT word, explanationCN FROM WORD_DATA"):
        if not w:
            continue
        w = w.strip()
        for s in split_senses(cn):
            if s not in word_senses[w]:
                word_senses[w].append(s)
    for ch, cn in con1.execute("SELECT character, explanationCN FROM CHARACTER_DATA"):
        if not ch:
            continue
        ch = ch.strip()
        for s in split_senses(cn):
            if ch == "𘜾":
                if s not in char_clean_senses[ch]:
                    char_clean_senses[ch].insert(0, s)
            elif s not in char_clean_senses[ch]:
                char_clean_senses[ch].append(s)
            if s not in char_all_senses[ch]:
                char_all_senses[ch].append(s)
    con1.close()

    return word_senses, char_clean_senses, char_all_senses, char_phon_junk


def repair_runtime_cache(lib_dir: Path, dry_run: bool = False) -> int:
    rt_path = lib_dir / "gloss_runtime_cache.json"
    if not rt_path.exists():
        return 0
    rt = json.loads(rt_path.read_text("utf-8"))
    removed = 0
    for k in list(rt.keys()):
        entry = rt[k]
        if (entry.get("status") or "draft").lower() != "draft":
            continue
        # Remove drafts poisoned by the missing-tangutHints bug (e.g., 𗿻𘜾 glossed as 彩虹)
        md = entry.get("markdown") or ""
        if "𗿻𘜾" in md and "彩虹" in md:
            print(f"[runtime_cache] Removing poisoned draft {k} ({entry.get('engine')}): 𗿻𘜾 -> 彩虹")
            if not dry_run:
                del rt[k]
            removed += 1
    if removed > 0 and not dry_run:
        tmp = rt_path.with_suffix(f".json.tmp.{os.getpid()}")
        tmp.write_text(json.dumps(rt, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(rt_path)
    return removed


def main() -> None:
    ap = argparse.ArgumentParser(description="Repair MLX v4 hallucinations and Han phonetic-prefix pollution.")
    ap.add_argument("--library-dir", type=Path, default=None)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    lib_dir = resolve_library_dir(args.library_dir)
    word_senses, char_clean_senses, char_all_senses, char_phon_junk = load_lexicon_tables(lib_dir)

    lex = TangutLexicon()
    norm = TagNormalizer()

    rt_removed = repair_runtime_cache(lib_dir, dry_run=args.dry_run)

    gc_path = lib_dir / "gloss_cache.json"
    print(f"Loading {gc_path} ...", flush=True)
    gc = json.loads(gc_path.read_text("utf-8"))
    now_iso = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    stats = Counter()
    touched_entries = 0
    phoenix_fixes = []

    for k, entry in gc.items():
        if (entry.get("status") or "draft").lower() != "draft":
            continue
        if "mlx-lora" not in (entry.get("engine") or ""):
            continue

        entry_changed = False
        sents = entry.get("sentences") or []
        for s in sents:
            ft = s.get("ft") or ""
            ft_norm = norm_s(ft)
            ft_cjk = cjk_set(ft)
            toks = s.get("tokens") or []
            for tok in toks:
                gla = (tok.get("gla") or "").strip()
                glc = (tok.get("glc") or "").strip()
                if not gla or not glc or PURE_TAG_RE.match(glc):
                    continue
                t_chars = "".join(ch for ch in gla if 0x17000 <= ord(ch) <= 0x18AFF)
                g_norm = norm_s(glc)
                g_cjk = cjk_set(glc)
                if not g_cjk:
                    continue

                replacement = None
                rule_tag = None

                if len(t_chars) >= 2 and t_chars in word_senses:
                    senses = word_senses[t_chars]
                    comp_cjk = set().union(*(cjk_set(ms) for ms in senses))
                    ch_clean_cjk = set()
                    ch_all_cjk = set()
                    for ch in t_chars:
                        for ms in char_clean_senses.get(ch, ()):
                            ch_clean_cjk |= cjk_set(ms)
                        for ms in char_all_senses.get(ch, ()):
                            ch_all_cjk |= cjk_set(ms)
                    exact2_in_ft = [ms for ms in senses if len(ms) >= 2 and norm_s(ms) in ft_norm]
                    exact1_in_ft = [ms for ms in senses if len(ms) == 1 and norm_s(ms) in ft_norm]
                    exact_in_ft = exact2_in_ft or exact1_in_ft

                    if not (g_cjk & comp_cjk) and not (g_cjk & ch_all_cjk) and not (g_cjk & ft_cjk):
                        if exact_in_ft:
                            replacement = exact_in_ft[0]
                            rule_tag = "R1_compound_ft_exact"
                        else:
                            part_in_ft = [ms for ms in senses if len(ms) >= 2 and (cjk_set(ms) & ft_cjk)]
                            if part_in_ft:
                                replacement = part_in_ft[0]
                                rule_tag = "R2_compound_ft_partial"
                            elif g_norm in PHANTOM_PRIORS:
                                replacement = senses[0]
                                rule_tag = "R2_compound_phantom_prior"
                    elif exact2_in_ft:
                        # Rule 1b: 0 overlap with compound & clean component senses, even if a char leaked from elsewhere in ft (e.g. 禮隊 for 凤凰)
                        if not (g_cjk & comp_cjk) and not (g_cjk & ch_clean_cjk) and norm_s(glc) not in ft_norm:
                            replacement = exact2_in_ft[0]
                            rule_tag = "R1b_compound_leaked_ft"
                        # Rule 1c: Corrupted hyphenated compound like 燕-鳳 or 誦-吝 where a part matches neither compound nor clean char senses
                        elif "-" in glc and not re.search(r"[A-Z]", glc):
                            parts_h = [p for p in glc.split("-") if cjk_set(p)]
                            if len(parts_h) >= 2 and any(
                                not (cjk_set(p) & comp_cjk) and not (cjk_set(p) & ch_clean_cjk)
                                for p in parts_h
                            ):
                                if norm_s(glc.replace("-", "")) not in ft_norm:
                                    replacement = exact2_in_ft[0]
                                    rule_tag = "R1c_compound_hyphen_corrupt"
                elif len(t_chars) == 1:
                    junk_set = char_phon_junk.get(t_chars)
                    if junk_set and g_norm in junk_set and not (g_cjk & ft_cjk):
                        clean_s = char_clean_senses.get(t_chars, [])
                        in_ft = [ms for ms in clean_s if norm_s(ms) in ft_norm]
                        if in_ft:
                            replacement = in_ft[0]
                            rule_tag = "R3a_phon_prefix_ft"
                        elif clean_s:
                            replacement = pick_clean_fallback(clean_s)
                            rule_tag = "R3a_phon_prefix_fallback"
                    elif (
                        t_chars in SYSTEMATIC_SINGLE_HALLUC
                        and g_norm in {norm_s(x) for x in SYSTEMATIC_SINGLE_HALLUC[t_chars]}
                        and not (g_cjk & ft_cjk)
                    ):
                        clean_s = char_clean_senses.get(t_chars, [])
                        in_ft = [ms for ms in clean_s if norm_s(ms) in ft_norm]
                        if in_ft:
                            replacement = in_ft[0]
                            rule_tag = "R3b_single_systematic_ft"

                if replacement and replacement != glc:
                    final_glc = enforce_v4_glc(gla, replacement, norm, lex)
                    if final_glc != glc:
                        if t_chars == "𗿻𘜾":
                            phoenix_fixes.append((k, glc, final_glc, rule_tag, ft[:50]))
                        if not args.dry_run:
                            tok["glc"] = final_glc
                        stats[rule_tag] += 1
                        entry_changed = True

        if entry_changed:
            touched_entries += 1
            if not args.dry_run:
                entry["markdown"] = format_entry_markdown(sents)
                entry["updatedAt"] = now_iso

    print(f"\nRuntime cache poisoned drafts removed: {rt_removed}")
    print(f"Gloss cache draft entries repaired: {touched_entries:,}")
    print(f"Total tokens repaired: {sum(stats.values()):,}")
    for k_stat, v_stat in stats.most_common():
        print(f"  {k_stat}: {v_stat:,}")
    print(f"\nAll 𗿻𘜾 repairs ({len(phoenix_fixes)}):")
    for pf in phoenix_fixes:
        print(" ", pf)

    if not args.dry_run and touched_entries > 0:
        tmp = gc_path.with_suffix(f".json.tmp.{os.getpid()}")
        tmp.write_text(json.dumps(gc, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(gc_path)
        print(f"\nAtomically wrote repaired {gc_path}!", flush=True)


if __name__ == "__main__":
    main()
