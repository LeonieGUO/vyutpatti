#!/usr/bin/env python3
"""
Comprehensive V4 Tangut grammar & phonogram-hijack cleanup across:
  1. Online dictionary pre-glosses: `docs/webdata/pregloss_shards/*.json`
  2. Online showcase books: `docs/webdata/suijin_ancient_book.json`,
     `docs/webdata/leilin_ancient_book.json`, `docs/webdata/ezang15_ancient_book.json`
  3. Local library cache (optional `--sync-local`): `<library_dir>/gloss_cache.json`
     (with timestamped backup under `_backups/`, strictly skipping `verified` entries).

Fixes four systemic defect classes:
  - Phonogram / compound-leak glosses from `han_entries.gloss_summary[0]` on single-char stems
    (e.g. `𘊐→荆轲`, `𘟣→库奴`, `𗫻→杏聂`, `𘂬→迎讹`, `𗍊→绥州`, `𗈱→单啰末`, `𗩱→腮你`, `𗋽→则左`, etc.)
  - Sense-1 numeral `一` hijack on sentence-final particle `𘃞` (`=SFP`)
  - Misclassified function glyphs (`𗹭` '高' removed from `=TOP`; `𗰱` '立/起' removed from `=NMLZ`)
  - 7,000+ unnormalized legacy MiCA/Solonin/Beaudoin tags (`ACCS`, `REF`, `COMP` on `𗸒`,
    `TIME.A`/`TIME.B`, `PFV:*/*`, `INTRG/OPT*`, `PROHIB`, `NEG.PFV`, `NEG.MOD`, `PROB`, `IFR`, `12PL`)
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import sqlite3
import sys
from collections import Counter
from pathlib import Path
from typing import Dict, List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
GLOSSER_SRC = Path(
    os.environ.get("TANGUT_GLOSSER_SRC", str(REPO_ROOT.parent / "tangut-glosser" / "src"))
)
if str(GLOSSER_SRC) not in sys.path:
    sys.path.insert(0, str(GLOSSER_SRC))

from tangut_glosser.tag_normalizer import TagNormalizer, normalize_ipa_text  # noqa: E402

TANGUT_RE = re.compile(r"[\U00017000-\U00018AFF\U00018D00-\U00018D7F\U00016FE0]")

# Curated overrides where V4 prefers a specific canonical gloss over generic sense-1
CURATED_PHONOGRAM_OVERRIDES: Dict[str, str] = {
    "𘊐": "當",
    "𗅲": "禮",
    "𘟀": "看見.NVOL",
    "𗔘": "聽到.NVOL",
    "𗈶": "死.NVOL",
    "𗖭": "喜悅.NVOL",
    "𗦻": "名",
    "𗥑": "夫",
}


def only_tangut(text: str) -> str:
    return "".join(TANGUT_RE.findall(text or ""))


def resolve_library_dir(cli_dir: Optional[Path] = None) -> Path:
    if cli_dir is not None:
        return cli_dir
    cfg_path = REPO_ROOT / ".vyutpatti_data_dir.json"
    if cfg_path.exists():
        cfg = json.loads(cfg_path.read_text("utf-8"))
        if cfg.get("dataDir"):
            return Path(cfg["dataDir"])
    return REPO_ROOT / "data"


def resolve_han_sqlite(library_dir: Path) -> Optional[Path]:
    candidates = [
        Path.home() / ".vyutpatti-dictionaries" / "tangut_dict_text.sqlite",
        library_dir / "tangut_dict_text.sqlite",
    ]
    for p in candidates:
        if p.exists():
            return p
    return None


def _clean_first_sense(senses_texts: List[str], fallback_cn: str = "") -> str:
    skip_meta = {
        "见", "同", "又", "音", "通", "作", "语", "词",
        "动", "形", "副", "助", "介", "连", "代", "数", "量",
    }
    for raw in senses_texts:
        s = re.sub(r"[（(][^）)]*[）)]", "", raw or "").strip()
        s = re.sub(r"^[①②③④⑤⑥⑦⑧⑨⑩㊀㊁㊂㊃\d.\s]+", "", s)
        s = re.sub(r"[□■▪●◆◇【】\[\]《》]+", "", s)
        s = re.split(r"[。；;，,、\s：:]", s)[0].strip()
        s = re.sub(r"^[曰谓]|也$", "", s).strip()
        if (
            s
            and 1 <= len(s) <= 3
            and not re.search(r"[a-zA-Z0-9\U00017000-\U00018AFF]", s)
            and s not in skip_meta
        ):
            return s
    if fallback_cn:
        s = re.sub(r"[（(][^）)]*[）)]", "", fallback_cn).strip()
        s = re.split(r"[；;，,。、/\s]", s)[0].strip()
        if s and 1 <= len(s) <= 3 and not re.search(r"[a-zA-Z0-9\U00017000-\U00018AFF【】]", s):
            return s
    return ""


def build_phonogram_repair_map(han_db: Optional[Path]) -> Dict[Tuple[str, str], str]:
    """Build exact `(tangut_char, leaked_phonogram_gloss) -> canonical_sense` map."""
    pmap: Dict[Tuple[str, str], str] = {}
    tgt_cn: Dict[str, str] = {}
    tgt_db = REPO_ROOT / "server" / "philology" / "data" / "tangut" / "tgt_data.db"
    if tgt_db.exists():
        c2 = sqlite3.connect(str(tgt_db))
        for ch, cn in c2.execute("SELECT character, explanationCN FROM CHARACTER_DATA"):
            if ch and cn:
                tgt_cn[ch] = cn
        c2.close()

    if han_db and han_db.exists():
        conn = sqlite3.connect(f"file:{han_db}?mode=ro&immutable=1", uri=True)
        for hw, gs, rj in conn.execute(
            "SELECT headword, gloss_summary, rich_detail_json "
            "FROM han_entries WHERE entry_type='head' ORDER BY id ASC"
        ):
            if not hw or len(hw) != 1 or not gs or not rj:
                continue
            first_gs = re.split(r"[；;，,。]", gs)[0].strip()
            if not first_gs or len(first_gs) < 2:
                continue
            try:
                rd = json.loads(rj)
                senses_texts = [s.get("text") or "" for s in rd.get("senses", [])]
                if not senses_texts:
                    continue
                if first_gs in " ".join(senses_texts):
                    continue
                if first_gs not in json.dumps(rd.get("compounds", []), ensure_ascii=False):
                    continue
                good = CURATED_PHONOGRAM_OVERRIDES.get(hw) or _clean_first_sense(
                    senses_texts, tgt_cn.get(hw, "")
                )
                if good and good != first_gs:
                    pmap[(hw, first_gs)] = good
            except Exception:
                pass
        conn.close()

    return pmap


def repair_token_triple(
    gla: List[str],
    glb: List[str],
    glc: List[str],
    norm: TagNormalizer,
    pmap: Dict[Tuple[str, str], str],
    stats: Counter,
) -> Tuple[List[str], List[str], List[str]]:
    """Repair phonogram hijacks, misclassified 𗹭/𗰱, 𗾥 contexts, and run V4 normalization."""
    n = min(len(gla), len(glb), len(glc))
    if n == 0:
        return [], [], []

    in_tangut = only_tangut("".join(gla[:n]))
    out_a = [str(gla[i] or "").strip() for i in range(n)]
    out_b = [normalize_ipa_text(str(glb[i] or "").strip()) for i in range(n)]
    out_c = [str(glc[i] or "").strip() for i in range(n)]

    for i in range(n):
        a = out_a[i]
        c = out_c[i]
        tchars = TANGUT_RE.findall(a)

        # 1. Context-aware 𗾥 (謝玄 leak -> =SFP:Q / 先 / 後日)
        if a == "𗾥" and c == "谢玄":
            prev_a = out_a[i - 1] if i > 0 else ""
            next_a = out_a[i + 1] if i + 1 < n else ""
            if prev_a.endswith("𗙵"):
                out_c[i] = "先"
            elif (
                prev_a.endswith("𘟂")
                or prev_a.endswith("𘃞")
                or next_a == "𘘣"
                or i == n - 1
            ):
                out_c[i] = "=SFP:Q"
            else:
                out_c[i] = "後日"
            stats["phonogram_fixed"] += 1
            continue

        # 2. Repair leaked phonogram/compound glosses ONLY on single-content-char stems
        parts = re.split(r"([=\-~])", c)
        n_tags = sum(1 for k in range(0, len(parts), 2) if parts[k] and parts[k].isascii())
        if len(tchars) - n_tags == 1:
            replaced = False
            for k in range(0, len(parts), 2):
                sp = parts[k]
                if not sp or sp.isascii():
                    continue
                for ch in tchars:
                    if (ch, sp) in pmap:
                        parts[k] = pmap[(ch, sp)]
                        replaced = True
                        break
            if replaced:
                out_c[i] = "".join(parts)
                stats["phonogram_fixed"] += 1

        # 3. Clean stray `=TOP` on lexical 𗹭 (高) or `=NMLZ` on lexical 𗰱 (立/起)
        if a == "𗹭" and out_c[i].strip("-=") == "TOP":
            out_c[i] = "高"
            stats["wrong_func_fixed"] += 1
        elif a == "𗰱" and out_c[i].strip("-=") == "NMLZ":
            out_c[i] = "立"
            stats["wrong_func_fixed"] += 1

        # 4. Guard against `𘃞𘃞` reduplication before normalizing standalone `𘃞` '一' -> '=SFP'
        if a == "𘃞" and out_c[i] == "一":
            prev_is_sfp = i > 0 and out_a[i - 1] == "𘃞"
            next_is_sfp = i + 1 < n and out_a[i + 1] == "𘃞"
            if not prev_is_sfp and not next_is_sfp:
                out_c[i] = "=SFP"
                stats["sfp_one_fixed"] += 1

        # 5. Clean MiCA subscripts on standalone `為₁` / `說₁` / `有₁` / `有₂` / `使₁`
        if a == "𘃡" and out_c[i] == "為₁":
            out_c[i] = "為"
            stats["subscript_cleaned"] += 1
        elif a == "𘘥" and out_c[i] in {"說₁", "說₂"}:
            out_c[i] = "說"
            stats["subscript_cleaned"] += 1
        elif a == "𘟣" and out_c[i] in {"有₁", "有₂"}:
            out_c[i] = "有"
            stats["subscript_cleaned"] += 1
        elif a == "𘂬" and out_c[i] in {"有₁", "有₂"}:
            out_c[i] = "有"
            stats["subscript_cleaned"] += 1

    # 6. Full V4 normalization & attachment pass
    va, vb, vc = norm.compose_v4_tokens(out_a, out_b, out_c)

    # Strict 100% Tangut character conservation guard
    if only_tangut("".join(va)) != in_tangut or not (len(va) == len(vb) == len(vc)):
        stats["conservation_fallback"] += 1
        return out_a, out_b, out_c

    if va != gla[:n] or vb != glb[:n] or vc != glc[:n]:
        stats["sentences_updated"] += 1
    return va, vb, vc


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


def clean_shards(norm: TagNormalizer, pmap: Dict[Tuple[str, str], str]) -> Counter:
    shards_dir = REPO_ROOT / "docs" / "webdata" / "pregloss_shards"
    stats = Counter()
    shards_mod = 0
    for path in sorted(shards_dir.glob("*.json")):
        data = json.loads(path.read_text("utf-8"))
        mod = False
        for k, val in list(data.items()):
            toks, ft = val[0], val[1]
            if not toks:
                continue
            ga = [str(t[0]) for t in toks]
            gb = [str(t[1]) for t in toks]
            gc = [str(t[2]) for t in toks]
            va, vb, vc = repair_token_triple(ga, gb, gc, norm, pmap, stats)
            new_toks = [[a, b, c] for a, b, c in zip(va, vb, vc)]
            if new_toks != toks:
                data[k] = [new_toks, ft]
                mod = True
        if mod:
            path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            shards_mod += 1
    stats["shards_modified"] = shards_mod
    return stats


def clean_books(norm: TagNormalizer, pmap: Dict[Tuple[str, str], str]) -> Counter:
    stats = Counter()
    for name in ("suijin_ancient_book.json", "leilin_ancient_book.json", "ezang15_ancient_book.json"):
        bp = REPO_ROOT / "docs" / "webdata" / name
        if not bp.exists():
            continue
        data = json.loads(bp.read_text("utf-8"))
        book_mod = False
        for entry in data.get("entries") or []:
            entry_mod = False
            for s in entry.get("sentences") or []:
                toks = s.get("tokens") or []
                if not toks:
                    continue
                ga = [str(t.get("gla") or "") for t in toks]
                gb = [str(t.get("glb") or "") for t in toks]
                gc = [str(t.get("glc") or "") for t in toks]
                va, vb, vc = repair_token_triple(ga, gb, gc, norm, pmap, stats)
                if va != ga or vb != gb or vc != gc:
                    # Preserve glcEn when lengths match or by exact gla key
                    en_map = {t.get("gla"): t.get("glcEn") for t in toks if t.get("glcEn")}
                    new_toks = []
                    for a, b, c in zip(va, vb, vc):
                        tk = {"gla": a, "glb": b, "glc": c}
                        if a in en_map:
                            tk["glcEn"] = en_map[a]
                        new_toks.append(tk)
                    s["tokens"] = new_toks
                    entry_mod = True
                    book_mod = True
            if entry_mod and "markdown" in entry:
                entry["markdown"] = format_gloss_markdown(entry.get("sentences") or [])
        if book_mod:
            bp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            stats[f"book_{name}"] += 1
    return stats


def clean_local_cache(library_dir: Path, norm: TagNormalizer, pmap: Dict[Tuple[str, str], str]) -> Counter:
    gc_path = library_dir / "gloss_cache.json"
    stats = Counter()
    if not gc_path.exists():
        return stats
    backup_dir = library_dir / "_backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_path = backup_dir / f"gloss_cache_pre_v4_grammar_sweep_{ts}.json"
    shutil.copy2(gc_path, backup_path)
    print(f"[local] Backed up gloss_cache.json -> {backup_path.name}")

    gc = json.loads(gc_path.read_text("utf-8"))
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
    entries_mod = 0
    for k, entry in gc.items():
        if (entry.get("lang") or "").lower() != "tangut":
            continue
        if (entry.get("status") or "").lower() == "verified":
            stats["verified_skipped"] += 1
            continue
        sents = entry.get("sentences") or []
        mod = False
        for s in sents:
            toks = s.get("tokens") or []
            if not toks:
                continue
            ga = [str(t.get("gla") or "") for t in toks]
            gb = [str(t.get("glb") or "") for t in toks]
            gc_toks = [str(t.get("glc") or "") for t in toks]
            va, vb, vc = repair_token_triple(ga, gb, gc_toks, norm, pmap, stats)
            if va != ga or vb != gb or vc != gc_toks:
                s["tokens"] = [{"gla": a, "glb": b, "glc": c} for a, b, c in zip(va, vb, vc)]
                mod = True
        if mod:
            entry["markdown"] = format_gloss_markdown(sents)
            entry["updatedAt"] = now_iso
            entries_mod += 1

    if entries_mod:
        tmp = gc_path.with_suffix(f".json.tmp.{os.getpid()}")
        tmp.write_text(json.dumps(gc, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(gc_path)
    stats["local_entries_modified"] = entries_mod
    return stats


def main() -> None:
    ap = argparse.ArgumentParser(description="Comprehensive V4 Tangut grammar & phonogram cleanup.")
    ap.add_argument("--library-dir", type=Path, default=None)
    ap.add_argument("--sync-local", action="store_true")
    args = ap.parse_args()

    lib_dir = resolve_library_dir(args.library_dir)
    han_db = resolve_han_sqlite(lib_dir)
    pmap = build_phonogram_repair_map(han_db)
    print(f"Loaded {len(pmap)} phonogram-hijack repair pairs from {han_db.name if han_db else 'NONE'}")

    norm = TagNormalizer()
    s_shards = clean_shards(norm, pmap)
    print("[pregloss_shards]", dict(s_shards))
    s_books = clean_books(norm, pmap)
    print("[ancient_books]", dict(s_books))
    if args.sync_local:
        s_local = clean_local_cache(lib_dir, norm, pmap)
        print("[local_cache]", dict(s_local))


if __name__ == "__main__":
    main()
