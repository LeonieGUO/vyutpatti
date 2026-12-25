#!/usr/bin/env python3
"""
Apply Vyutpatti-Tangut-4B v1.4 Colab inference outputs + strict V4 (Rgyalrongic-Adapted / 向門微調)
normalization across:
  1. `--stage online`:
       - `docs/webdata/pregloss_shards/*.json` (38,769 online dict entries from Queue 1)
       - `docs/webdata/suijin_ancient_book.json` (116 entries from Queue 2)
       - `docs/webdata/ezang15_ancient_book.json` (69 entries from Queue 2)
       - `docs/webdata/leilin_ancient_book.json` (2,985 v1.4 entries upgraded to V4)
       - `docs/webdata/juyongguan_corpus.json` (177 critical-edition clauses upgraded to V4)
  2. `--stage local`:
       - Timestamped backup of `Vyutpatti-Library/gloss_cache.json` under `_backups/`
       - Merge Queue 1 (38,769 dict drafts), Queue 2 (185 showcase), Queue 3 (1,826 local drafts)
       - Non-destructive V4 boundary upgrade for `imported` & `verified` Tangut entries
       - Atomic write back to `Vyutpatti-Library/gloss_cache.json`

Strictly preserves 100% Tangut character fidelity (falling back to existing tokens / V4 baseline
if a neural prediction drops or hallucinates Tangut glyphs), enforces canonical GX2024.11 readings,
and guarantees V4 `-` / `=` / `~` boundaries with pure Tangut `\\gla`.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import sys
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
GLOSSER_SRC = Path(
    os.environ.get("TANGUT_GLOSSER_SRC", str(REPO_ROOT.parent / "tangut-glosser" / "src"))
)
if str(GLOSSER_SRC) not in sys.path:
    sys.path.insert(0, str(GLOSSER_SRC))

from tangut_glosser.lexicon import TangutLexicon, extract_tangut_chars  # noqa: E402
from tangut_glosser.tag_normalizer import TagNormalizer, normalize_ipa_text  # noqa: E402

TANGUT_RE = re.compile(r"[\U00017000-\U00018AFF\U00018D00-\U00018D7F\U00016FE0]")
ENGINE_LABEL = "vyutpatti-tangut-4b-v1.4+v4-rgyalrongic"
PREGLOSS_SHARD_COUNT = 256

ALLOWED_DICT_SOURCES = {
    "韓小忙《西夏文詞典》（AI 預標註）",
    "李範文《簡明夏漢字典》（FlagRain OCR 預標註草稿）",
}


def only_tangut(text: str) -> str:
    return "".join(TANGUT_RE.findall(text or ""))


def pregloss_shard_id(sentence: str) -> str:
    h = 2166136261
    for ch in sentence:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return f"{h % PREGLOSS_SHARD_COUNT:02x}"


def parse_pred_gloss(pred: str) -> Optional[Tuple[List[str], List[str], List[str], str]]:
    gla: List[str] = []
    glb: List[str] = []
    glc: List[str] = []
    ft = ""
    for line in (pred or "").splitlines():
        t = line.strip()
        if t.startswith("\\gla ") and not gla:
            gla = t[5:].strip().split()
        elif t.startswith("\\glb ") and not glb:
            glb = [normalize_ipa_text(x) for x in t[5:].strip().split()]
        elif t.startswith("\\glc ") and not glc:
            glc = t[5:].strip().split()
        elif t.startswith("\\ft ") and not ft:
            ft = t[4:].strip().strip('"“”「」')
    if not gla or not glb or not glc:
        return None
    if not (len(gla) == len(glb) == len(glc)):
        return None
    return gla, glb, glc, ft


def build_v4_sentence_from_pred(
    ex_raw: str,
    pred_text: str,
    existing_toks: List[dict],
    existing_ft: str,
    norm: TagNormalizer,
    lex: TangutLexicon,
) -> Tuple[List[dict], str, str]:
    """Return (tokens_dicts, ft, quality_mode: 'neural' | 'fallback_existing' | 'fallback_lex')."""
    ex_t = only_tangut(ex_raw)
    parsed = parse_pred_gloss(pred_text)
    if parsed is not None:
        p_gla, p_glb, p_glc, p_ft = parsed
        pred_t = only_tangut("".join(p_gla))
        # Strict 100% Tangut character conservation check
        if ex_t and pred_t == ex_t:
            # Repair GX2024.11 deterministically per token, then compose V4
            fixed_glb = [
                lex.canonical_gx_for_token(a, fallback=b, glc_hint=c)
                for a, b, c in zip(p_gla, p_glb, p_glc)
            ]
            va, vb, vc = norm.compose_v4_tokens(p_gla, fixed_glb, p_glc)
            toks = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(va, vb, vc)]
            # Prefer clean Modern Chinese ft from v1.4 neural output, while guarding against
            # cascading `方便，` hallucination triggered by misglossed sentence-initial 𘍞 (發語詞)
            final_ft = p_ft if (p_ft and len(p_ft) >= 2) else existing_ft
            if toks and toks[0]["gla"] == "𘍞" and toks[0]["glc"] == "發語詞":
                final_ft = re.sub(r"^方便[，,、]?", "凡是", final_ft)
            return toks, final_ft, "neural"

    # Fallback 1: upgrade existing tokens to V4 (preserving neural ft if valid!)
    p_ft_only = ""
    if parsed is not None:
        p_ft_only = parsed[3]
    elif pred_text:
        m_ft = re.search(r"\\ft\s+(.+)", pred_text)
        if m_ft:
            p_ft_only = m_ft.group(1).strip().strip('"“”「」')

    if existing_toks:
        ea = [str(t.get("gla") or "").strip() for t in existing_toks if t.get("gla")]
        eb = [normalize_ipa_text(str(t.get("glb") or "").strip()) for t in existing_toks if t.get("gla")]
        ec = [str(t.get("glc") or "").strip() for t in existing_toks if t.get("gla")]
        if ea and len(ea) == len(eb) == len(ec):
            va, vb, vc = norm.compose_v4_tokens(ea, eb, ec)
            toks = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(va, vb, vc)]
            return toks, (p_ft_only or existing_ft), "fallback_existing"

    # Fallback 2: deterministic V4 lexicon baseline
    ba, bb, bc = lex.baseline_gloss(ex_raw)
    toks = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(ba, bb, bc)]
    return toks, (p_ft_only or existing_ft), "fallback_lex"


def format_gloss_markdown(sentences: List[dict]) -> str:
    blocks = []
    for s in sentences:
        toks = s.get("tokens") or []
        if not toks:
            continue
        lines = ["```gloss"]
        if s.get("num"):
            lines.append(f"\\num {s['num']}")
        lines.append(f"\\ex {s.get('ex') or ''.join(t['gla'] for t in toks)}")
        lines.append(f"\\gla {' '.join(t['gla'] for t in toks)}")
        lines.append(f"\\glb {' '.join(t['glb'] for t in toks)}")
        lines.append(f"\\glc {' '.join(t['glc'] for t in toks)}")
        lines.append(f"\\ft {s.get('ft') or ''}")
        lines.append("```")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)


def load_jsonl_map(path: Path) -> Dict[Tuple[str, int], dict]:
    out: Dict[Tuple[str, int], dict] = {}
    if not path.exists():
        return out
    for ln in path.read_text(encoding="utf-8").splitlines():
        if not ln.strip():
            continue
        obj = json.loads(ln)
        out[(str(obj.get("key") or ""), int(obj.get("sent_idx") or 0))] = obj
    return out


def upgrade_ancient_book_file(
    book_path: Path,
    pred_map: Optional[Dict[Tuple[str, int], dict]],
    norm: TagNormalizer,
    lex: TangutLexicon,
    update_engine: bool = False,
) -> Dict[str, int]:
    data = json.loads(book_path.read_text(encoding="utf-8"))
    stats = Counter()
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
    for ei, entry in enumerate(data.get("entries") or []):
        key = str(entry.get("key") or "")
        sents = entry.get("sentences") or []
        new_sents = []
        for si, s in enumerate(sents):
            ex_raw = str(s.get("ex") or entry.get("textSnippet") or "").strip()
            existing_toks = s.get("tokens") or []
            existing_ft = str(s.get("ft") or "").strip()

            # Build per-char English map from existing tokens so glcEn can be kept/composed when present
            en_by_tok: Dict[str, str] = {}
            has_en = any(t.get("glcEn") for t in existing_toks)
            for t in existing_toks:
                if t.get("gla") and t.get("glcEn"):
                    en_by_tok[str(t["gla"])] = str(t["glcEn"])

            rec = pred_map.get((key, si)) if pred_map else None
            if rec and rec.get("pred"):
                toks, new_ft, mode = build_v4_sentence_from_pred(
                    ex_raw, rec["pred"], existing_toks, existing_ft, norm, lex
                )
                stats[mode] += 1
            else:
                # Deterministic V4 upgrade of existing tokens (e.g. Leilin already from v1.4!)
                ea = [str(t.get("gla") or "").strip() for t in existing_toks if t.get("gla")]
                eb = [normalize_ipa_text(str(t.get("glb") or "").strip()) for t in existing_toks if t.get("gla")]
                ec = [str(t.get("glc") or "").strip() for t in existing_toks if t.get("gla")]
                fixed_eb = [
                    lex.canonical_gx_for_token(a, fallback=b, glc_hint=c)
                    for a, b, c in zip(ea, eb, ec)
                ]
                va, vb, vc = norm.compose_v4_tokens(ea, fixed_eb, ec)
                toks = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(va, vb, vc)]
                new_ft = existing_ft
                stats["v4_deterministic"] += 1

            if has_en:
                # Attach English gloss when available cleanly
                ea_en = [str(t.get("gla") or "").strip() for t in existing_toks if t.get("gla")]
                eb_en = [normalize_ipa_text(str(t.get("glb") or "").strip()) for t in existing_toks if t.get("gla")]
                ec_en = [str(t.get("glcEn") or t.get("glc") or "").strip() for t in existing_toks if t.get("gla")]
                va_e, _, vc_e = norm.compose_v4_tokens(ea_en, eb_en, ec_en)
                en_v4_map = dict(zip(va_e, vc_e))
                for tk in toks:
                    if tk["gla"] in en_v4_map:
                        tk["glcEn"] = en_v4_map[tk["gla"]]
                    elif tk["gla"] in en_by_tok:
                        tk["glcEn"] = en_by_tok[tk["gla"]]

            ns = dict(s)
            ns["tokens"] = toks
            ns["ft"] = new_ft
            new_sents.append(ns)

        entry["sentences"] = new_sents
        if "markdown" in entry:
            entry["markdown"] = format_gloss_markdown(new_sents)
        if update_engine and pred_map:
            entry["engine"] = ENGINE_LABEL
            entry["updatedAt"] = now_iso
        stats["entries"] += 1

    book_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return dict(stats)


def upgrade_juyongguan(jyg_path: Path, norm: TagNormalizer) -> int:
    data = json.loads(jyg_path.read_text(encoding="utf-8"))
    changed = 0
    for item in data.get("gloss") or []:
        raw_t = item.get("t") or []
        raw_te = item.get("te") or []
        if not raw_t:
            continue
        gla = [str(x[0]) for x in raw_t]
        glb = [normalize_ipa_text(str(x[1])) for x in raw_t]
        glc = [str(x[2]) for x in raw_t]
        va, vb, vc = norm.compose_v4_tokens(gla, glb, glc)
        new_t = [[a, b, c] for a, b, c in zip(va, vb, vc)]
        if new_t != raw_t:
            item["t"] = new_t
            changed += 1
            if raw_te and len(raw_te) == len(raw_t):
                _, _, ve = norm.compose_v4_tokens(gla, glb, [str(x) for x in raw_te])
                if len(ve) == len(new_t):
                    item["te"] = ve
    jyg_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return changed


def stage_online(
    exports_dir: Path,
    library_dir: Path,
    docs_dir: Path,
    norm: TagNormalizer,
    lex: TangutLexicon,
) -> None:
    webdata = docs_dir / "webdata"
    q1_map = load_jsonl_map(exports_dir / "regloss_v4_1_online_dict.jsonl")
    q2_map = load_jsonl_map(exports_dir / "regloss_v4_2_online_showcase.jsonl")
    print(f"[stage_online] Loaded Q1 dict preds={len(q1_map):,}, Q2 showcase preds={len(q2_map):,}")

    # 1. Rebuild docs/webdata/pregloss_shards/ from Q1 neural predictions + gloss_cache metadata
    gc = json.loads((library_dir / "gloss_cache.json").read_text(encoding="utf-8"))
    buckets: Dict[str, Dict[str, list]] = {f"{i:02x}": {} for i in range(PREGLOSS_SHARD_COUNT)}
    q1_stats = Counter()
    for key, entry in gc.items():
        if (entry.get("lang") or "").lower() != "tangut":
            continue
        src = (entry.get("sourceDoc") or "").strip()
        if src not in ALLOWED_DICT_SOURCES:
            continue
        for si, s in enumerate(entry.get("sentences") or []):
            ex_raw = str(s.get("ex") or entry.get("textSnippet") or "").strip()
            if not ex_raw:
                continue
            existing_toks = s.get("tokens") or []
            existing_ft = str(s.get("ft") or "").strip()
            rec = q1_map.get((key, si))
            if rec and rec.get("pred"):
                toks, ft, mode = build_v4_sentence_from_pred(
                    ex_raw, rec["pred"], existing_toks, existing_ft, norm, lex
                )
                q1_stats[mode] += 1
            else:
                ea = [str(t.get("gla") or "").strip() for t in existing_toks if t.get("gla")]
                eb = [normalize_ipa_text(str(t.get("glb") or "").strip()) for t in existing_toks if t.get("gla")]
                ec = [str(t.get("glc") or "").strip() for t in existing_toks if t.get("gla")]
                fixed_eb = [
                    lex.canonical_gx_for_token(a, fallback=b, glc_hint=c)
                    for a, b, c in zip(ea, eb, ec)
                ]
                va, vb, vc = norm.compose_v4_tokens(ea, fixed_eb, ec)
                toks = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(va, vb, vc)]
                ft = existing_ft
                q1_stats["unpredicted_v4"] += 1
            compact = [[[t["gla"], t["glb"], t["glc"]] for t in toks], ft]
            buckets[pregloss_shard_id(ex_raw)][ex_raw] = compact

    shards_dir = webdata / "pregloss_shards"
    shards_dir.mkdir(parents=True, exist_ok=True)
    for sid, bucket in buckets.items():
        (shards_dir / f"{sid}.json").write_text(
            json.dumps(bucket, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
    print(f"[pregloss_shards] Updated all 256 shards: {dict(q1_stats)}")

    # 2. Upgrade showcase ancient books to V4 cleanly:
    #    - Suijin (116) & Ezang15 (69) preserve their curated bilingual (ZH+EN) editions with V4 boundary upgrade
    #      + authoritative GX2024.11 `.`-separated compound readings (avoiding blind-context title drift).
    #    - Leilin (2,985) already uses Vyutpatti-Tangut-4B v1.4-modern-zh, upgraded to V4 boundaries & `~` redup.
    for fn, use_q2 in [
        ("suijin_ancient_book.json", False),
        ("ezang15_ancient_book.json", False),
        ("leilin_ancient_book.json", False),
    ]:
        p = webdata / fn
        if p.exists():
            st = upgrade_ancient_book_file(p, q2_map if use_q2 else None, norm, lex, update_engine=use_q2)
            print(f"[showcase] {fn}: {st}")

    # 3. Upgrade Juyongguan critical edition boundaries to V4 (preserving human glosses)
    jyg_p = webdata / "juyongguan_corpus.json"
    if jyg_p.exists():
        c = upgrade_juyongguan(jyg_p, norm)
        print(f"[showcase] juyongguan_corpus.json: {c} clauses upgraded to V4")


def stage_local(
    exports_dir: Path,
    library_dir: Path,
    norm: TagNormalizer,
    lex: TangutLexicon,
) -> None:
    gc_path = library_dir / "gloss_cache.json"
    backups_dir = library_dir / "_backups"
    backups_dir.mkdir(parents=True, exist_ok=True)
    ts = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_path = backups_dir / f"gloss_cache_pre_v4_regloss_{ts}.json"
    shutil.copy2(gc_path, backup_path)
    print(f"[local] Backup created: {backup_path.name}")

    q1_map = load_jsonl_map(exports_dir / "regloss_v4_1_online_dict.jsonl")
    q2_map = load_jsonl_map(exports_dir / "regloss_v4_2_online_showcase.jsonl")
    q3_map = load_jsonl_map(exports_dir / "regloss_v4_3_local_drafts.jsonl")
    all_neural: Dict[Tuple[str, int], dict] = {}
    all_neural.update(q1_map)
    all_neural.update(q2_map)
    all_neural.update(q3_map)
    print(f"[local] Loaded neural preds: Q1={len(q1_map):,}, Q2={len(q2_map):,}, Q3={len(q3_map):,}")

    gc = json.loads(gc_path.read_text(encoding="utf-8"))
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
    stats = Counter()

    for key, entry in gc.items():
        if (entry.get("lang") or "").lower() != "tangut":
            continue
        status = (entry.get("status") or "draft").strip().lower()
        sents = entry.get("sentences") or []
        if not sents:
            continue

        new_sents = []
        used_neural = False
        for si, s in enumerate(sents):
            ex_raw = str(s.get("ex") or entry.get("textSnippet") or "").strip()
            existing_toks = s.get("tokens") or []
            existing_ft = str(s.get("ft") or "").strip()
            rec = all_neural.get((key, si))

            # Apply neural re-gloss ONLY to draft entries;
            # NEVER overwrite curated imported/verified editions!
            allow_neural = (status == "draft")
            if allow_neural and rec and rec.get("pred"):
                toks, new_ft, mode = build_v4_sentence_from_pred(
                    ex_raw, rec["pred"], existing_toks, existing_ft, norm, lex
                )
                stats[f"{status}:{mode}"] += 1
                used_neural = True
            else:
                ea = [str(t.get("gla") or "").strip() for t in existing_toks if t.get("gla")]
                eb = [normalize_ipa_text(str(t.get("glb") or "").strip()) for t in existing_toks if t.get("gla")]
                ec = [str(t.get("glc") or "").strip() for t in existing_toks if t.get("gla")]
                if ea and len(ea) == len(eb) == len(ec):
                    va, vb, vc = norm.compose_v4_tokens(ea, eb, ec)
                    toks = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(va, vb, vc)]
                else:
                    toks = existing_toks
                new_ft = existing_ft
                stats[f"{status}:v4_boundary_only"] += 1

            ns = dict(s)
            ns["tokens"] = toks
            ns["ft"] = new_ft
            new_sents.append(ns)

        entry["sentences"] = new_sents
        entry["markdown"] = format_gloss_markdown(new_sents)
        if used_neural:
            entry["engine"] = ENGINE_LABEL
            entry["updatedAt"] = now_iso

    tmp = gc_path.with_suffix(f".json.tmp.{os.getpid()}")
    tmp.write_text(json.dumps(gc, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, gc_path)
    print(f"[local] Atomic write complete: {dict(stats)}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["online", "local", "all"], required=True)
    ap.add_argument("--exports-dir", type=Path, required=True)
    ap.add_argument("--library-dir", type=Path, required=True)
    ap.add_argument("--docs-dir", type=Path, default=REPO_ROOT / "docs")
    args = ap.parse_args()

    norm = TagNormalizer()
    lex = TangutLexicon()
    if args.stage in ("online", "all"):
        stage_online(args.exports_dir, args.library_dir, args.docs_dir, norm, lex)
    if args.stage in ("local", "all"):
        stage_local(args.exports_dir, args.library_dir, norm, lex)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
