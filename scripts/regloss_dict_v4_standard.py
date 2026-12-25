#!/usr/bin/env python3
"""
Upgrade all Han Xiaomang & Li Fanwen dictionary pre-gloss entries in
`Vyutpatti-Library/gloss_cache.json` to Vyutpatti's V4 Unified Leipzig Standard:
  - 100% canonical Gong Xun GX2024.11 phonological readings (replaces legacy GHC / broken V2 readings)
  - Yue Ji (A Tangut Primer) word segmentation & pure Leipzig grammatical tags
    (eliminates glued affixes like `毒=TOP` and all hybrid CJK+tag forms like `之.GEN`, `在.TOP`, `與.NMLZ`)
  - Explicit verb volitionality & transitivity marking (e.g. `𗔘` -> `聽到.NVOL` matching Tibetan ཐོས་)
  - Clean Modern Chinese `\ft` free of pseudo-classical `是以` filler
  - Strictly quarantined as `status = "draft"`, never touching `verified` or `imported` entries.

Usage:
  python3 scripts/regloss_dict_v4_standard.py --library-dir /path/to/Vyutpatti-Library
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
GLOSSER_SRC = Path(
    os.environ.get("TANGUT_GLOSSER_SRC", str(REPO_ROOT.parent / "tangut-glosser" / "src"))
)
if str(GLOSSER_SRC) not in sys.path:
    sys.path.insert(0, str(GLOSSER_SRC))

from tangut_glosser.build_dataset import clean_glc_token, unify_token_to_yueji  # noqa: E402
from tangut_glosser.lexicon import (  # noqa: E402
    YUEJI_FUNCTION_GLYPHS,
    YUEJI_MULTI_FUNCTION,
    TangutLexicon,
    extract_tangut_chars,
)
from tangut_glosser.tag_normalizer import TagNormalizer, normalize_ipa_text  # noqa: E402

ALLOWED_DICT_SOURCES = {
    "韓小忙《西夏文詞典》（AI 預標註）",
    "李範文《簡明夏漢字典》（FlagRain OCR 預標註草稿）",
}

TANGUT_RE = re.compile(r"[\U00017000-\U00018AFF\U00018D00-\U00018D7F]")
HYBRID_CJK_TAG_RE = re.compile(
    r"^([\u4e00-\u9fff\u3400-\u4dbf]+)[.=]([A-Z][A-Z0-9:._-]*)$"
)
OCR_JUNK_RE = re.compile(r"[》》】」』\s]+$")

# Core heteronomous / non-volitional Tangut perception & experiential verbs
NVOL_VERB_MAP: Dict[str, Tuple[set[str], str]] = {
    "𗔘": ({"聽", "听", "聞", "闻", "聽聞", "听闻", "聽到", "听到", "耳聞", "hear", "heard"}, "聽到.NVOL"),
    "𘟀": ({"見", "见", "看", "看見", "看见", "見到", "见到", "視", "视", "see", "saw"}, "看見.NVOL"),
    "𗈶": ({"死", "亡", "死亡", "歿", "die", "dead"}, "死.NVOL"),
    "𗖭": ({"喜", "悅", "悦", "喜悅", "喜悦", "歡喜", "欢喜", "rejoice", "joy"}, "喜悅.NVOL"),
}

# Pure grammatical tags that should never carry a redundant CJK prefix
PURE_FUNC_TAGS = {
    "GEN", "LOC", "INS", "ERG", "OBJ", "NMLZ", "COM", "TOP", "FOC",
    "1SG", "2SG", "1PL", "2PL", "SFP", "NEG", "COP", "PST", "PFV",
    "CAUS", "APPL", "DIR1", "DIR2", "PROH", "POT", "COND", "CONC",
    "QUOT", "INE", "SUPE", "SUBE", "PL", "INDF", "PRF", "FUT", "PROG",
    "ABL", "ALL", "DAT", "CLF",
}


def resolve_library_dir(cli_dir: Path | None) -> Path:
    if cli_dir is not None:
        return cli_dir
    cfg_path = REPO_ROOT / ".vyutpatti_data_dir.json"
    if cfg_path.exists():
        cfg = json.loads(cfg_path.read_text("utf-8"))
        if cfg.get("dataDir"):
            return Path(cfg["dataDir"])
    return REPO_ROOT / "data"


def enforce_v4_glc(tok_a: str, tok_c: str, norm: TagNormalizer, lex: TangutLexicon) -> str:
    """Enforce pure Leipzig tags, zero hybrid CJK.TAG forms, and verb volitionality rules."""
    c = (tok_c or "").strip()
    if not c:
        c = lex.char_entries.get(tok_a[0], ("?", "?"))[1].split("/")[0] if tok_a else "?"

    # Clean stray OCR punctuation like `周书》`
    if "》" in c or "《" in c or "【" in c:
        cleaned = re.sub(r"[《》【】「」『』]", "", c).strip()
        if cleaned:
            c = cleaned

    # Eliminate hybrid `漢字.TAG` / `漢字=TAG` forms
    hm = HYBRID_CJK_TAG_RE.match(c)
    if hm:
        head_cjk, tag_part = hm.group(1), hm.group(2)
        tag_core = tag_part.strip("-").upper()
        if tag_core in PURE_FUNC_TAGS or tag_core in norm.canonical_tags:
            if tok_a in YUEJI_FUNCTION_GLYPHS:
                c = YUEJI_FUNCTION_GLYPHS[tok_a][0]
            elif tag_core == "CLF":
                c = head_cjk
            else:
                c = norm.normalize_token(tag_part, tok_a)

    # Normalize via Yue Ji TagNormalizer
    c = norm.normalize_token(c, tok_a)

    # Secondary safety check: if a multi-token CJK+tag still survived (e.g. `毒=TOP` on single char)
    if re.search(r"[\u4e00-\u9fff]\.(GEN|LOC|INS|ERG|OBJ|NMLZ|COM|TOP|FOC|1SG|2SG|SFP|CLF|NEG|COP|PST|PFV|CAUS)\b", c):
        m2 = re.match(r"^([\u4e00-\u9fff]+)\.([A-Z0-9:._-]+)$", c)
        if m2:
            if tok_a in YUEJI_FUNCTION_GLYPHS:
                c = YUEJI_FUNCTION_GLYPHS[tok_a][0]
            elif m2.group(2) == "CLF":
                c = m2.group(1)
            else:
                c = m2.group(1)

    # Enforce canonical function tag for unambiguous single-char Yue Ji markers
    if tok_a == "𗗙" and c.strip("-").upper() in {"ANTIERG", "DAT", "ACC", "PAT"}:
        c = "-OBJ"
    elif tok_a == "𗫂" and c in {"者", "之"}:
        c = "TOP"
    elif tok_a == "𗟻" and c in {"使", "令", "CAUS"}:
        c = "-CAUS"

    # Enforce heteronomous / non-volitional verb marking (𗔘 -> 聽到.NVOL matching Tibetan ཐོས་)
    if tok_a in NVOL_VERB_MAP:
        triggers, target_glc = NVOL_VERB_MAP[tok_a]
        base = c.split("、")[0].split("/")[0].split("，")[0].strip()
        if base in triggers or c in triggers:
            c = target_glc

    # Clean whitespace inside token
    c = re.sub(r"\s+", ".", c).strip()
    return c or "?"


def clean_ft_modern(ft: str) -> str:
    s = (ft or "").strip()
    if not s:
        return s
    # Replace pseudo-classical conjunction 是以 (while preserving 無論是以 / 不是以 / 還是以)
    s = re.sub(r"(?<![無无不是還还])是以([，,、]?)", r"因此\1", s)
    # Fix mismatched ASCII/fullwidth parens around citations
    s = re.sub(r"\(([^()]*?)）", r"（\1）", s)
    s = re.sub(r"（([^（）]*?)\)", r"（\1）", s)
    return s.strip()


def format_glc_out(tok: str) -> str:
    return f"[{tok}]" if " " in tok else tok


def format_entry_markdown(sentences: List[dict]) -> str:
    blocks = []
    for s in sentences:
        lines = ["```gloss"]
        if s.get("num"):
            lines.append(f"\\num {s['num']}")
        lines.append(f"\\ex {s['ex']}")
        toks = s.get("tokens") or []
        lines.append(f"\\gla {' '.join(t['gla'] for t in toks)}")
        lines.append(f"\\glb {' '.join(t['glb'] for t in toks)}")
        lines.append(f"\\glc {' '.join(format_glc_out(t['glc']) for t in toks)}")
        if s.get("ft"):
            lines.append(f"\\ft {s['ft']}")
        lines.append("```")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)


def upgrade_sentence(
    sent: dict,
    engine_prev: str,
    lex: TangutLexicon,
    norm: TagNormalizer,
) -> dict:
    raw_ex = str(sent.get("ex") or "").strip()
    ex_tangut = "".join(extract_tangut_chars(raw_ex))
    old_toks = sent.get("tokens") or []
    old_ft = str(sent.get("ft") or "").strip()

    # For V2 MLX neural entries: preserve LLM contextual segmentation & lexical choices,
    # while splitting glued affixes (unify_token_to_yueji), enforcing GX2024.11 & V4 rules.
    use_existing_seg = (
        "mlx-lora" in (engine_prev or "")
        and bool(old_toks)
        and "".join(extract_tangut_chars("".join(str(t.get("gla") or "") for t in old_toks))) == ex_tangut
    )

    new_toks: List[dict] = []
    if use_existing_seg:
        for t in old_toks:
            a_raw = str(t.get("gla") or "").strip()
            b_raw = normalize_ipa_text(str(t.get("glb") or "").strip())
            c_raw = str(t.get("glc") or "").strip()
            if not extract_tangut_chars(a_raw):
                continue
            ua, ub, uc, _ = unify_token_to_yueji(a_raw, b_raw, c_raw, norm, lex)
            for a, b, c in zip(ua, ub, uc):
                c_final = enforce_v4_glc(a, c, norm, lex)
                b_final = lex.canonical_gx_for_token(a, fallback=b, glc_hint=c_final)
                new_toks.append({"gla": a, "glb": b_final, "glc": c_final})

    # For rule-based / FlagRain OCR / mismatched entries: re-run V4 lexicon baseline cleanly!
    rebuilt_tangut = "".join(extract_tangut_chars("".join(t["gla"] for t in new_toks)))
    if not new_toks or (ex_tangut and rebuilt_tangut != ex_tangut):
        gla, glb, glc = lex.baseline_gloss(ex_tangut or raw_ex)
        new_toks = []
        for a, b, c in zip(gla, glb, glc):
            c_final = enforce_v4_glc(a, c, norm, lex)
            b_final = lex.canonical_gx_for_token(a, fallback=b, glc_hint=c_final)
            new_toks.append({"gla": a, "glb": b_final, "glc": c_final})

    # Re-apply V4 token composition (including clause-initial 𘍞 發語詞 disambiguation)
    if new_toks:
        va, vb, vc = norm.compose_v4_tokens(
            [t["gla"] for t in new_toks],
            [t["glb"] for t in new_toks],
            [t["glc"] for t in new_toks],
        )
        new_toks = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(va, vb, vc)]

    return {
        "num": str(sent.get("num") or ""),
        "ex": raw_ex or ex_tangut,
        "tokens": new_toks,
        "ft": clean_ft_modern(old_ft),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Re-run all dictionary Leipzig glosses under the V4 standard.")
    ap.add_argument("--library-dir", type=Path, default=None)
    args = ap.parse_args()

    lib_dir = resolve_library_dir(args.library_dir)
    gc_path = lib_dir / "gloss_cache.json"
    print(f"Loading {gc_path} ...", flush=True)
    gc = json.loads(gc_path.read_text("utf-8"))

    lex = TangutLexicon()
    norm = TagNormalizer()
    now_iso = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    upgraded = 0
    preserved_non_dict = 0
    stats_by_src = Counter()
    nvol_counts = Counter()
    shiyi_cleaned = 0
    total_tokens = 0

    for k, entry in gc.items():
        st = (entry.get("status") or "draft").lower()
        src = (entry.get("sourceDoc") or "").strip()
        if st != "draft" or src not in ALLOWED_DICT_SOURCES:
            preserved_non_dict += 1
            continue

        old_md = entry.get("markdown") or ""
        if "是以" in old_md:
            shiyi_cleaned += 1

        engine_prev = str(entry.get("engine") or entry.get("glossedBy") or "")
        sents = entry.get("sentences") or []
        if not sents:
            continue

        new_sents = [upgrade_sentence(s, engine_prev, lex, norm) for s in sents]
        for s in new_sents:
            for tk in s["tokens"]:
                total_tokens += 1
                if ".NVOL" in tk["glc"]:
                    nvol_counts[tk["gla"]] += 1

        new_entry = dict(entry)
        new_entry["sentences"] = new_sents
        new_entry["markdown"] = format_entry_markdown(new_sents)
        new_entry["engine"] = (
            "mlx-lora:qwen25-3b-tangut-v4-norm"
            if "mlx-lora" in engine_prev
            else "vyutpatti-dict-pregloss-v4"
        )
        new_entry["updatedAt"] = now_iso
        gc[k] = new_entry
        upgraded += 1
        stats_by_src[src] += 1

    tmp = gc_path.with_suffix(f".json.tmp.{os.getpid()}")
    tmp.write_text(json.dumps(gc, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(gc_path)

    print(f"Upgraded {upgraded:,} dictionary entries ({total_tokens:,} tokens); untouched non-dict: {preserved_non_dict:,}")
    print("By source:", dict(stats_by_src))
    print("NVOL verb markings applied:", dict(nvol_counts))
    print(f"Entries with '是以' cleaned: {shiyi_cleaned}")


if __name__ == "__main__":
    main()
