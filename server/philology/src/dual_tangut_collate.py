#!/usr/bin/env python3
"""
Dual-Engine Tangut Machine Collation Orchestrator (`dual_tangut_collate.py`).

Runs TWO architecturally independent local CPU Tangut OCR engines in parallel on
identical unified (auto-deskewed) line crops:
  - Engine A: Clean-room `Vyutpatti-Tangut-OCR v4.0` (`Line-Historical-V-v4` / `Line-v3.3` + `Glyph-v3.1` + `BiLM-v4` 3-stage cascade)
  - Engine B: Optional local `tangut-mixocr` (`mixocr-v4.9`) if installed under `VYUTPATTI_FLAGRAIN_HOME`

Performs character-level Needleman-Wunsch alignment per line, classifies every slot into:
  - `agree`  (Green): Engine A == Engine B
  - `diff`   (Red)  : Engine A != Engine B (substitution)
  - `only_a` (Red)  : Present only in Engine A
  - `only_b` (Red)  : Present only in Engine B

For every disagreed Tangut position, queries `Vyutpatti-BiLM-v4` (or `BiLM-v3` fallback) joint bidirectional
masked attention over the surrounding line context to provide Top-5 contextual suggestions.

Outputs structured JSON (for Vyutpatti Reader UI) and an optional standalone interactive
HTML adjudication workbench (for CLI / chat glossing workflows).
"""
from __future__ import annotations

import argparse
import base64
import html
import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np


def _is_tangut(ch: str) -> bool:
    if not ch or len(ch) != 1:
        return False
    cp = ord(ch)
    return (0x17000 <= cp <= 0x187FF) or (0x18D00 <= cp <= 0x18D7F)


def _encode_crop_png_b64(gray: np.ndarray, *, max_side: int = 560) -> str:
    h, w = gray.shape[:2]
    if h == 0 or w == 0:
        return ""
    scale = min(1.0, float(max_side) / float(max(h, w)))
    if scale < 1.0:
        img = cv2.resize(
            gray,
            (max(1, int(round(w * scale))), max(1, int(round(h * scale)))),
            interpolation=cv2.INTER_AREA,
        )
    else:
        img = gray
    ok, buf = cv2.imencode(".png", img)
    if not ok:
        return ""
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def align_strings(a: str, b: str) -> List[Tuple[str, str, str]]:
    """
    Character-level Needleman-Wunsch / Levenshtein alignment between strings `a` and `b`.
    Returns a list of `(char_a, char_b, status)` where `status` is one of:
    `agree`, `diff`, `only_a`, `only_b`.
    """
    n, m = len(a), len(b)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        dp[i][0] = i
    for j in range(1, m + 1):
        dp[0][j] = j

    for i in range(1, n + 1):
        ai = a[i - 1]
        row = dp[i]
        prev = dp[i - 1]
        for j in range(1, m + 1):
            cost = 0 if ai == b[j - 1] else 1
            sub = prev[j - 1] + cost
            dele = prev[j] + 1
            ins = row[j - 1] + 1
            row[j] = sub if (sub <= dele and sub <= ins) else (dele if dele <= ins else ins)

    aligned: List[Tuple[str, str, str]] = []
    i, j = n, m
    while i > 0 or j > 0:
        if i > 0 and j > 0:
            cost = 0 if a[i - 1] == b[j - 1] else 1
            if dp[i][j] == dp[i - 1][j - 1] + cost:
                st = "agree" if cost == 0 else "diff"
                aligned.append((a[i - 1], b[j - 1], st))
                i -= 1
                j -= 1
                continue
        if i > 0 and dp[i][j] == dp[i - 1][j] + 1:
            aligned.append((a[i - 1], "", "only_a"))
            i -= 1
        else:
            aligned.append(("", b[j - 1], "only_b"))
            j -= 1

    aligned.reverse()
    return aligned


def _detect_vyutpatti_ocr_version(ocr_home: Path) -> str:
    if (
        (ocr_home / "line_hist_v4" / "vyutpatti_line_hist_v4.json").exists()
        or (ocr_home / "bilm_v4" / "vyutpatti_bilm_v4.json").exists()
    ):
        return "v4.0"
    meta_path = ocr_home / "line_v3" / "vyutpatti_line_v3.json"
    if meta_path.exists():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            ver = str(meta.get("version") or "")
            if "3.3" in ver:
                return "v3.3"
            if "3.2" in ver:
                return "v3.2"
            if "3.1" in ver:
                return "v3.1"
        except Exception:
            pass
    return "v3.0"


def _load_vyutpatti_v3(ocr_home: Path, threads: int = 4):
    from vyutpatti_tangut_ocr.engine_v3 import VyutpattiOCREngine

    return VyutpattiOCREngine(ocr_home=ocr_home, threads=threads, load_glyph=True, load_line=True, load_bilm=True)


def _load_optional_mixocr(flagrain_home: Path, threads: int = 4):
    repo_dir = flagrain_home / "tangut-mixocr"
    web_dir = repo_dir / "web"
    weights_dir = repo_dir / "weights"
    if not web_dir.exists() or not weights_dir.exists():
        return None, ""
    model_dirs = sorted(
        [d for d in weights_dir.iterdir() if d.is_dir() and d.name.lower().startswith("mixocr-v") and (d / "rec.onnx").exists()],
        key=lambda p: p.name,
        reverse=True,
    )
    if not model_dirs:
        return None, ""
    model_dir = model_dirs[0]
    if str(web_dir) not in sys.path:
        sys.path.insert(0, str(web_dir))
    try:
        from app.engine import Engine  # type: ignore

        eng = Engine(model_dir=model_dir, threads=threads, use_lm=True, use_nnlm=True)
        return eng, model_dir.name
    except Exception:
        return None, ""


def _read_pages_gray(input_path: Path, dpi: int = 200, max_pages: int = 12) -> List[Tuple[int, np.ndarray]]:
    if input_path.suffix.lower() == ".pdf":
        import pymupdf

        pages: List[Tuple[int, np.ndarray]] = []
        with pymupdf.open(str(input_path)) as doc:
            for idx in range(min(len(doc), max_pages)):
                pix = doc[idx].get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY)
                gray = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width).copy()
                pages.append((idx + 1, gray))
        return pages

    gray = cv2.imdecode(np.fromfile(str(input_path), np.uint8), cv2.IMREAD_GRAYSCALE)
    if gray is None:
        raise FileNotFoundError(f"Cannot read image: {input_path}")
    return [(1, gray)]


def _segment_lines(gray: np.ndarray, direction: str) -> Tuple[bool, List[Tuple[int, int, int, int]], np.ndarray]:
    from vyutpatti_tangut_ocr.layout_v3 import segment_page_lines

    h, w = gray.shape[:2]
    # Fast path for an already-cropped single line image
    if direction == "h" and h <= 140 and w > h * 2.2:
        return False, [(0, 0, w, h)], gray
    if direction == "v" and w <= 140 and h > w * 2.2:
        return True, [(0, 0, w, h)], gray
    if direction == "auto":
        if h <= 120 and w > h * 2.8:
            return False, [(0, 0, w, h)], gray
        if w <= 120 and h > w * 2.8:
            return True, [(0, 0, w, h)], gray

    vert = {"auto": None, "v": True, "h": False}[direction]
    seg = segment_page_lines(gray, vertical=vert)
    work_gray = seg.get("gray")
    if work_gray is None:
        work_gray = gray
    wh, ww = work_gray.shape[:2]
    boxes = seg.get("boxes") or []
    if not boxes:
        is_v = (wh > ww * 1.4) if vert is None else bool(vert)
        return is_v, [(0, 0, ww, wh)], work_gray
    return bool(seg["vertical"]), [tuple(int(v) for v in b) for b in boxes], work_gray


def _recognize_line_with_cascade(
    v3_eng,
    crop: np.ndarray,
    *,
    script: str,
    vertical: bool,
    glyph_verify_thresh: float = 0.85,
) -> Tuple[str, float, List[Tuple[int, int]], List[float]]:
    """
    Run Vyutpatti-Tangut-OCR v4.0 single-pass alignment + 3-stage cascade:
      Stage 1: `Line-Historical-V-v4` (vertical Tangut/auto when installed) or `Line-v3.3`
      Stage 2: Upright `Glyph-v3.1` verification on low-confidence Tangut slots (< 0.85)
      Stage 3: Bidirectional `BiLM-v4` (or `BiLM-v3`) rescoring over contiguous Tangut runs
    Preserves `char_spans` and `char_probs` for upright glyph slicing and edge-noise pruning.
    """
    line_hist = getattr(v3_eng, "line_hist", None)
    active_line = line_hist if (vertical and script in ("auto", "tangut") and line_hist is not None) else v3_eng.line
    if active_line is None:
        return "", 0.0, [], []

    if not hasattr(active_line, "recognize_with_alignment"):
        res_a = v3_eng.read_line(crop, script=script, vertical=vertical)
        return (res_a.get("text") or "").strip(), 1.0, [], []

    aligned = active_line.recognize_with_alignment(crop, script=script, vertical=vertical)
    raw_text = aligned.get("text") or ""
    score_a = float(aligned.get("score") or 0.0)
    spans = list(aligned.get("char_spans") or [])
    probs = [float(p) for p in (aligned.get("char_probs") or [])]

    # Trim leading/trailing whitespace while keeping spans/probs aligned
    chars = list(raw_text)
    char_topk = list(aligned.get("char_topk") or [[(c, probs[i] if i < len(probs) else 1.0)] for i, c in enumerate(chars)])
    while chars and chars[0].isspace():
        chars.pop(0)
        if spans:
            spans.pop(0)
        if probs:
            probs.pop(0)
        if char_topk:
            char_topk.pop(0)
    while chars and chars[-1].isspace():
        chars.pop()
        if spans and len(spans) > len(chars):
            spans.pop()
        if probs and len(probs) > len(chars):
            probs.pop()
        if char_topk and len(char_topk) > len(chars):
            char_topk.pop()

    if not chars:
        return "", score_a, [], []

    # Stage 2: Batched upright Glyph-v3.1 verification on low-confidence Tangut characters
    fused_cands = [list(c) for c in char_topk]
    glyph_eng = getattr(v3_eng, "glyph", None)
    if glyph_eng is not None and len(chars) == len(spans):
        try:
            from vyutpatti_tangut_ocr.engine_v3 import _fuse_line_glyph_cands
            from vyutpatti_tangut_ocr.glyph_v3 import normalize_ink_96

            H, W = crop.shape[:2]
            batch_pos: List[int] = []
            batch_probs: List[float] = []
            batch_sq: List[np.ndarray] = []
            for i, ch in enumerate(chars):
                if not _is_tangut(ch):
                    continue
                p_i = probs[i] if i < len(probs) else 1.0
                if p_i >= glyph_verify_thresh:
                    continue
                s0, s1 = spans[i]
                if s1 - s0 < 6:
                    continue
                patch = crop[max(0, s0) : min(H, s1), :] if vertical else crop[:, max(0, s0) : min(W, s1)]
                if patch.size == 0:
                    continue
                sq = normalize_ink_96(patch)
                if sq is not None:
                    batch_pos.append(i)
                    batch_probs.append(p_i)
                    batch_sq.append(sq)
            if batch_sq:
                g_probs, _, _ = glyph_eng.infer_batch(batch_sq, three_view=False, cursive_boost=0.0)
                g_chars = glyph_eng.chars
                for bi, pos_i in enumerate(batch_pos):
                    pv = g_probs[bi]
                    top_ids = np.argsort(-pv)[:16]
                    g_cands = [(g_chars[int(j)], float(pv[int(j)])) for j in top_ids]
                    fused_cands[pos_i] = _fuse_line_glyph_cands(fused_cands[pos_i], g_cands, batch_probs[bi])
                    chars[pos_i] = fused_cands[pos_i][0][0]
        except Exception:
            pass

    # Stage 3: Bidirectional BiLM-v4/v3 rescoring over contiguous Tangut runs (length >= 2)
    bilm_eng = getattr(v3_eng, "bilm", None)
    if bilm_eng is not None and chars:
        try:
            n = len(chars)
            idx_i = 0
            while idx_i < n:
                if _is_tangut(chars[idx_i]):
                    j = idx_i
                    while j < n and _is_tangut(chars[j]):
                        j += 1
                    if j - idx_i >= 2:
                        run_cands = []
                        for pos in range(idx_i, j):
                            tg_only = [(c, p) for c, p in fused_cands[pos] if _is_tangut(c)]
                            if not tg_only:
                                tg_only = [(chars[pos], 1.0)]
                            run_cands.append(tg_only)
                        resc = bilm_eng.rescore(run_cands)
                        new_run = list(resc.get("text") or "")
                        if len(new_run) == (j - idx_i):
                            for off, new_ch in enumerate(new_run):
                                chars[idx_i + off] = new_ch
                    idx_i = j
                else:
                    idx_i += 1
        except Exception:
            pass

    return "".join(chars), score_a, spans, probs


def _encode_glyph_slice_b64(gray_patch: np.ndarray, *, max_side: int = 96) -> str:
    """Encode a single upright character slice as a crisp PNG data URL (never rotated sideways)."""
    if gray_patch is None or gray_patch.size == 0:
        return ""
    h, w = gray_patch.shape[:2]
    if h < 2 or w < 2:
        return ""
    # Lightly trim excessive outer paper margins while keeping balanced upright framing
    bg = float(np.percentile(gray_patch, 90))
    if bg < 60.0:
        bg = 255.0
    ink_mask = (bg - gray_patch.astype(np.float32)) / max(bg, 1.0) > 0.16
    ys, xs = np.nonzero(ink_mask)
    if len(ys) >= 4:
        pad = 4
        y0 = max(0, int(ys.min()) - pad)
        y1 = min(h, int(ys.max()) + 1 + pad)
        x0 = max(0, int(xs.min()) - pad)
        x1 = min(w, int(xs.max()) + 1 + pad)
        # Keep generous box if trim is reasonable
        if (y1 - y0) >= 8 and (x1 - x0) >= 8:
            gray_patch = gray_patch[y0:y1, x0:x1]
    return _encode_crop_png_b64(gray_patch, max_side=max_side)


def _fallback_uniform_spans(gray: np.ndarray, count: int, *, vertical: bool) -> List[Tuple[int, int]]:
    """Fallback upright valley-aware slicing when only Engine B produced tokens."""
    axis_len = int(gray.shape[0] if vertical else gray.shape[1])
    if count <= 0 or axis_len <= 0:
        return []
    bg = float(np.percentile(gray, 90))
    if bg < 60.0:
        bg = 255.0
    ink = np.clip((bg - gray.astype(np.float32)) / max(bg, 1.0), 0.0, 1.0)
    proj = ink.mean(axis=1) if vertical else ink.mean(axis=0)
    nz = np.where(proj > 0.04)[0]
    lo = int(nz[0]) if len(nz) else 0
    hi = int(nz[-1]) + 1 if len(nz) else axis_len
    span_len = max(count * 4, hi - lo)
    step = span_len / float(count)
    cuts = [max(0, lo - 2)]
    for i in range(1, count):
        est = lo + int(round(i * step))
        rad = max(3, int(round(step * 0.25)))
        w_lo = max(cuts[-1] + 4, est - rad)
        w_hi = min(axis_len - 1, est + rad)
        cut = w_lo + int(np.argmin(proj[w_lo : w_hi + 1])) if w_hi > w_lo else est
        cuts.append(max(cuts[-1] + 4, min(axis_len - 1, cut)))
    cuts.append(min(axis_len, hi + 2))
    return [(cuts[i], max(cuts[i] + 4, cuts[i + 1])) for i in range(count)]


def _measure_slice_ink(gray_patch: np.ndarray) -> Tuple[float, int, int, int]:
    """Return `(ink_fill, ink_h, ink_w, strong_px)` for a single upright character slice."""
    if gray_patch is None or gray_patch.size == 0:
        return 0.0, 0, 0, 0
    bg = float(np.percentile(gray_patch, 90))
    if bg < 60.0:
        bg = 255.0
    norm_ink = np.clip((bg - gray_patch.astype(np.float32)) / max(bg, 1.0), 0.0, 1.0)
    mask = norm_ink > 0.22
    strong_px = int((norm_ink > 0.35).sum())
    ink_fill = float(mask.mean())
    ys, xs = np.nonzero(mask)
    if len(ys) == 0:
        return 0.0, 0, 0, 0
    ink_h = int(ys.max() - ys.min() + 1)
    ink_w = int(xs.max() - xs.min() + 1)
    return ink_fill, ink_h, ink_w, strong_px


def _attach_upright_glyph_slices(
    crop: np.ndarray,
    tokens: List[Dict[str, Any]],
    char_spans_a: List[Tuple[int, int]],
    *,
    vertical: bool,
    include_png: bool = True,
) -> List[Tuple[float, int, int, int]]:
    """Slice and attach an upright `glyphCropDataUrl` to every aligned token directly from `crop`."""
    if not tokens or crop.size == 0:
        return []
    axis_len = int(crop.shape[0] if vertical else crop.shape[1])
    n_toks = len(tokens)

    # Map every token index to an upright pixel span (p0, p1) along the reading axis
    raw_spans: List[Optional[Tuple[int, int]]] = [None] * n_toks
    a_idx = 0
    for ti, tk in enumerate(tokens):
        if tk.get("charA"):
            if a_idx < len(char_spans_a):
                raw_spans[ti] = char_spans_a[a_idx]
            a_idx += 1

    known_widths = [s[1] - s[0] for s in raw_spans if s is not None and s[1] > s[0]]
    if not known_widths:
        fb = _fallback_uniform_spans(crop, n_toks, vertical=vertical)
        for ti in range(min(n_toks, len(fb))):
            raw_spans[ti] = fb[ti]
    else:
        med_w = float(np.median(known_widths))
        half_w = max(8, int(round(0.5 * med_w)))
        for ti in range(n_toks):
            if raw_spans[ti] is not None:
                continue
            prev_s = next((raw_spans[k] for k in range(ti - 1, -1, -1) if raw_spans[k] is not None), None)
            next_s = next((raw_spans[k] for k in range(ti + 1, n_toks) if raw_spans[k] is not None), None)
            if prev_s and next_s:
                mid = int(round(0.5 * (prev_s[1] + next_s[0])))
                p0 = max(0, min(prev_s[1] - 2, mid - half_w))
                p1 = min(axis_len, max(next_s[0] + 2, mid + half_w))
                if p1 - p0 < 8:
                    p0 = max(0, mid - half_w)
                    p1 = min(axis_len, mid + half_w)
                raw_spans[ti] = (p0, max(p0 + 4, p1))
            elif prev_s:
                p0 = min(axis_len - 4, prev_s[1])
                p1 = min(axis_len, p0 + int(round(med_w)))
                raw_spans[ti] = (max(0, p0), max(p0 + 4, p1))
            elif next_s:
                p1 = max(4, next_s[0])
                p0 = max(0, p1 - int(round(med_w)))
                raw_spans[ti] = (p0, max(p0 + 4, p1))

    stats_out: List[Tuple[float, int, int, int]] = []
    for ti, tk in enumerate(tokens):
        sp = raw_spans[ti]
        if not sp:
            tk["glyphCropDataUrl"] = ""
            stats_out.append((0.0, 0, 0, 0))
            continue
        p0, p1 = max(0, int(sp[0])), min(axis_len, int(sp[1]))
        if p1 <= p0 + 1:
            tk["glyphCropDataUrl"] = ""
            stats_out.append((0.0, 0, 0, 0))
            continue
        patch = crop[p0:p1, :] if vertical else crop[:, p0:p1]
        stats_out.append(_measure_slice_ink(patch))
        tk["glyphCropDataUrl"] = _encode_glyph_slice_b64(patch, max_side=96) if include_png else ""
    return stats_out


def _prune_edge_noise_tokens(
    tokens: List[Dict[str, Any]],
    slice_stats: List[Tuple[float, int, int, int]],
    char_probs_a: List[float],
    *,
    col_w: int,
    vertical: bool,
    dual_with_mixocr: bool,
) -> List[Dict[str, Any]]:
    """Drop blank-whitespace punctuation and flat/empty leading or trailing `only_a` border artifacts."""
    if not tokens or len(tokens) != len(slice_stats):
        return tokens

    # Map each token to its Engine A CTC probability (if it has charA)
    tok_prob_a: List[float] = []
    ai = 0
    for tk in tokens:
        if tk.get("charA"):
            tok_prob_a.append(char_probs_a[ai] if ai < len(char_probs_a) else 1.0)
            ai += 1
        else:
            tok_prob_a.append(1.0)

    paired = list(zip(tokens, slice_stats, tok_prob_a))

    # 1. Drop punctuation tokens sitting on virtually blank whitespace
    punct_set = set("，。、；：")
    paired = [
        item
        for item in paired
        if not (
            (item[0].get("charA") in punct_set or item[0].get("charB") in punct_set)
            and (not item[0].get("charA") or item[0].get("charA") in punct_set)
            and (not item[0].get("charB") or item[0].get("charB") in punct_set)
            and (item[1][0] < 0.03 or item[1][3] < 16)
        )
    ]

    if dual_with_mixocr and paired:
        def _is_flat_or_empty(stat: Tuple[float, int, int, int]) -> bool:
            ink_fill, ink_h, ink_w, strong_px = stat
            if ink_fill < 0.03 or strong_px < 18:
                return True
            if vertical and ink_w > 0 and (ink_h / float(ink_w)) < 0.48 and ink_h <= max(22, int(round(col_w * 0.44))):
                return True
            return False

        # Prune leading `only_a` flat border bars / empty stubs
        while paired and paired[0][0]["status"] == "only_a" and _is_flat_or_empty(paired[0][1]):
            paired.pop(0)

        # Prune trailing `only_a` flat border bars, blank paper, or faint margin pencil marks
        while paired and paired[-1][0]["status"] == "only_a":
            tk_last, st_last, p_last = paired[-1]
            if _is_flat_or_empty(st_last) or (p_last < 0.35 and st_last[0] < 0.10) or tk_last.get("charA") in punct_set:
                paired.pop()
            else:
                break

    cleaned = [item[0] for item in paired]
    for idx, tk in enumerate(cleaned):
        tk["index"] = idx
    return cleaned


def _bilm_suggestions_for_line(bilm, tokens: List[Dict[str, Any]], top_k: int = 5) -> None:
    """Attach bidirectional `BiLM-v4`/`BiLM-v3` contextual suggestions for every disagreed Tangut slot."""
    if bilm is None or not tokens:
        return
    # Build context sequence using consensus chars and Engine-A fallback (masking disputed positions during inference)
    seq_chars = [tk["charA"] or tk["charB"] or "□" for tk in tokens]
    diff_positions = [
        idx
        for idx, tk in enumerate(tokens)
        if tk["status"] != "agree" and (_is_tangut(tk["charA"]) or _is_tangut(tk["charB"]) or any(_is_tangut(c) for c in seq_chars))
    ]
    if not diff_positions:
        return
    try:
        slot_lps = bilm.masked_slot_logps(seq_chars, diff_positions)
    except Exception:
        return
    for pos in diff_positions:
        lp = slot_lps.get(pos)
        if lp is None:
            continue
        lp_clean = lp.copy()
        lp_clean[:5] = -1e9
        top_ids = np.argsort(-lp_clean)[:top_k]
        probs = np.exp(lp_clean[top_ids])
        tokens[pos]["bilmCandidates"] = [
            {"char": bilm.vocab[int(j)], "prob": round(float(p), 4)}
            for j, p in zip(top_ids, probs)
            if int(j) < len(bilm.vocab)
        ]


def build_interactive_html(result: Dict[str, Any]) -> str:
    """Generate a self-contained interactive Dual-Engine Machine Collation HTML workbench."""
    payload_json = json.dumps(result, ensure_ascii=False).replace("</", "<\\/")
    engine_a_label = html.escape(str(result.get("engineAName") or "Vyutpatti-Tangut-OCR v4.0"))
    return f"""<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Vyutpatti 雙引擎西夏文機器校勘台</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", sans-serif; background:#f8fafc; color:#0f172a; max-width:1180px; margin:20px auto; padding:0 16px; }}
  h1 {{ font-size:20px; margin:0 0 8px; }}
  .bar {{ display:flex; flex-wrap:wrap; gap:10px; align-items:center; background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:12px 16px; margin-bottom:16px; position:sticky; top:8px; z-index:20; box-shadow:0 4px 12px rgba(15,23,42,.05); }}
  .stat {{ font-size:13px; color:#334155; }}
  .btn {{ border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:8px; padding:6px 12px; font-size:12px; cursor:pointer; font-weight:600; }}
  .btn:hover {{ background:#f1f5f9; }}
  .btn.primary {{ background:#0f172a; color:#fff; border-color:#0f172a; }}
  .card {{ background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:14px; margin-bottom:14px; }}
  .line-head {{ font-size:12px; color:#64748b; margin-bottom:8px; display:flex; justify-content:space-between; }}
  .crop-box {{ background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px; margin-bottom:10px; overflow-x:auto; }}
  .crop-box img {{ max-height:92px; display:block; }}
  .tokens {{ display:flex; flex-wrap:wrap; gap:6px; align-items:flex-start; }}
  .tok {{ border:1px solid #cbd5e1; border-radius:8px; padding:6px 8px; min-width:36px; text-align:center; cursor:pointer; background:#fff; transition:all .12s; }}
  .tok.agree {{ background:#f0fdf4; border-color:#bbf7d0; }}
  .tok.diff, .tok.only_a, .tok.only_b {{ background:#fef2f2; border:2px solid #f87171; }}
  .tok.resolved {{ background:#eff6ff; border:2px solid #3b82f6; }}
  .tok .ch {{ font-size:22px; line-height:1.25; font-family:"TangutN4694","Noto Serif Tangut","Tangut Yinchuan",serif; }}
  .tok .sub {{ font-size:10px; color:#64748b; margin-top:2px; }}
  .pop {{ margin-top:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:12px; }}
  .pop-row {{ display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:8px; }}
  .opt {{ border:1px solid #94a3b8; border-radius:8px; padding:6px 10px; background:#fff; cursor:pointer; font-size:14px; }}
  .opt:hover {{ border-color:#0f172a; background:#f1f5f9; }}
  .opt .big {{ font-size:20px; font-family:"TangutN4694","Noto Serif Tangut","Tangut Yinchuan",serif; margin-right:6px; }}
  textarea {{ width:100%; min-height:110px; font-family:"TangutN4694","Noto Serif Tangut",serif; font-size:18px; border:1px solid #cbd5e1; border-radius:10px; padding:10px; margin-top:8px; }}
</style>
</head>
<body>
<h1>Vyutpatti 雙引擎西夏文機器校勘台（{engine_a_label} × tangut-mixocr）</h1>
<div class="bar">
  <span class="stat" id="stats"></span>
  <button class="btn" onclick="bulkPick('a')">分歧全選 {engine_a_label}</button>
  <button class="btn" onclick="bulkPick('b')">分歧全選 tangut-mixocr</button>
  <button class="btn primary" onclick="copyFinal()">複製定稿錄文</button>
</div>
<div id="app"></div>
<div class="card">
  <div class="line-head"><b>最終定稿錄文（可直接貼回 Gloss）</b></div>
  <textarea id="finalOut" readonly></textarea>
</div>
<script>
const DATA = {payload_json};
let activeKey = null;
function init() {{
  for (const ln of DATA.lines) {{
    for (const tk of ln.tokens) {{
      tk.resolved = tk.status === 'agree';
    }}
  }}
  render();
}}
function setChoice(li, ti, val) {{
  const tk = DATA.lines[li].tokens[ti];
  tk.selected = val;
  tk.resolved = true;
  activeKey = null;
  render();
}}
function bulkPick(which) {{
  for (const ln of DATA.lines) {{
    for (const tk of ln.tokens) {{
      if (tk.status !== 'agree') {{
        tk.selected = which === 'a' ? tk.charA : tk.charB;
        tk.resolved = true;
      }}
    }}
  }}
  render();
}}
function copyFinal() {{
  const el = document.getElementById('finalOut');
  el.select();
  navigator.clipboard.writeText(el.value);
}}
function render() {{
  let total = 0, agree = 0, unresolved = 0;
  const app = document.getElementById('app');
  app.innerHTML = '';
  const finalLines = [];
  DATA.lines.forEach((ln, li) => {{
    let lineTxt = '';
    const card = document.createElement('div');
    card.className = 'card';
    const head = document.createElement('div');
    head.className = 'line-head';
    head.innerHTML = `<span>第 ${{ln.page}} 頁 · 第 ${{ln.lineIndex + 1}} 行（${{ln.vertical ? '豎排' : '橫排'}}）</span><span>A: ${{ln.textA}} &nbsp;|&nbsp; B: ${{ln.textB}}</span>`;
    card.appendChild(head);
    if (ln.cropDataUrl) {{
      const cb = document.createElement('div');
      cb.className = 'crop-box';
      cb.innerHTML = `<img src="${{ln.cropDataUrl}}" />`;
      card.appendChild(cb);
    }}
    const row = document.createElement('div');
    row.className = 'tokens';
    ln.tokens.forEach((tk, ti) => {{
      total++;
      if (tk.status === 'agree') agree++;
      if (!tk.resolved) unresolved++;
      lineTxt += tk.selected || '';
      const d = document.createElement('div');
      const cls = tk.status === 'agree' ? 'agree' : (tk.resolved ? 'resolved' : tk.status);
      d.className = 'tok ' + cls;
      d.innerHTML = `<div class="ch">${{tk.selected || '∅'}}</div><div class="sub">${{tk.status === 'agree' ? '共識' : (tk.resolved ? '已定' : (tk.charA || '∅') + '/' + (tk.charB || '∅'))}}</div>`;
      d.onclick = () => {{ activeKey = (activeKey === li + ':' + ti) ? null : (li + ':' + ti); render(); }};
      row.appendChild(d);
    }});
    card.appendChild(row);
    if (activeKey && activeKey.startsWith(li + ':')) {{
      const ti = Number(activeKey.split(':')[1]);
      const tk = ln.tokens[ti];
      const pop = document.createElement('div');
      pop.className = 'pop';
      pop.innerHTML = `<div><b>第 ${{ti + 1}} 字裁決</b>（當前：${{tk.selected || '∅'}}）</div>`;
      const pr = document.createElement('div');
      pr.className = 'pop-row';
      const addOpt = (label, ch) => {{
        const b = document.createElement('button');
        b.className = 'opt';
        b.innerHTML = `<span class="big">${{ch || '∅'}}</span>${{label}}`;
        b.onclick = () => setChoice(li, ti, ch);
        pr.appendChild(b);
      }};
      addOpt(DATA.engineAName || 'Vyutpatti-Tangut-OCR v4.0', tk.charA);
      addOpt('tangut-mixocr', tk.charB);
      addOpt('殘字 □', '□');
      addOpt('刪除此位 ∅', '');
      (tk.bilmCandidates || []).forEach(c => addOpt(`BiLM ${{(c.prob * 100).toFixed(0)}}%`, c.char));
      const inp = document.createElement('input');
      inp.placeholder = '手動輸入正確字…';
      inp.style.padding = '6px 8px';
      inp.style.borderRadius = '8px';
      inp.style.border = '1px solid #94a3b8';
      const okBtn = document.createElement('button');
      okBtn.className = 'btn primary';
      okBtn.textContent = '套用自訂字';
      okBtn.onclick = () => setChoice(li, ti, inp.value.trim());
      pr.appendChild(inp);
      pr.appendChild(okBtn);
      pop.appendChild(pr);
      card.appendChild(pop);
    }}
    app.appendChild(card);
    finalLines.push(lineTxt);
  }});
  const rate = total ? ((agree / total) * 100).toFixed(1) : '0.0';
  document.getElementById('stats').innerHTML = `總字數 <b>${{total}}</b> · 🟢 共識 <b>${{agree}}</b> (${{rate}}%) · 🔴 待校 <b>${{unresolved}}</b>`;
  document.getElementById('finalOut').value = finalLines.join('\\n');
}}
init();
</script>
</body>
</html>"""


def run_dual_collation(
    input_path: Path,
    *,
    mode: str = "dual",
    direction: str = "auto",
    script: str = "tangut",
    ocr_home: Optional[Path] = None,
    flagrain_home: Optional[Path] = None,
    threads: int = 4,
    dpi: int = 200,
    max_pages: int = 12,
    include_crops: bool = True,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    v3_home = ocr_home or Path(os.environ.get("VYUTPATTI_OCR_HOME") or (Path.home() / ".vyutpatti-ocr"))
    fg_home = flagrain_home or Path(os.environ.get("VYUTPATTI_FLAGRAIN_HOME") or (Path.home() / ".vyutpatti-flagrain"))

    v3_eng = _load_vyutpatti_v3(v3_home, threads=threads) if mode in ("dual", "vyutpatti") else None
    mix_eng, mix_name = _load_optional_mixocr(fg_home, threads=threads) if mode in ("dual", "mixocr") else (None, "")

    if mode == "vyutpatti" and v3_eng is None:
        raise RuntimeError(f"Vyutpatti-Tangut-OCR v4.0 weights not found under {v3_home}")
    if mode == "mixocr" and mix_eng is None:
        raise RuntimeError(f"Local tangut-mixocr runtime not found under {fg_home}")
    if v3_eng is None and mix_eng is None:
        raise RuntimeError("Neither Vyutpatti-Tangut-OCR v4.0 nor local tangut-mixocr is available.")

    pages = _read_pages_gray(input_path, dpi=dpi, max_pages=max_pages)
    out_lines: List[Dict[str, Any]] = []
    total_chars = 0
    agree_chars = 0
    diff_chars = 0

    for page_no, gray in pages:
        is_vert, boxes, work_gray = _segment_lines(gray, direction=direction)
        for li, box in enumerate(boxes):
            x0, y0, x1, y1 = box
            crop = work_gray[y0:y1, x0:x1]
            if crop.size == 0:
                continue

            text_a = ""
            score_a = 1.0
            char_spans_a: List[Tuple[int, int]] = []
            char_probs_a: List[float] = []
            if v3_eng is not None and (getattr(v3_eng, "line_hist", None) is not None or v3_eng.line is not None):
                text_a, score_a, char_spans_a, char_probs_a = _recognize_line_with_cascade(
                    v3_eng,
                    crop,
                    script=script,
                    vertical=is_vert,
                )

            text_b = ""
            if mix_eng is not None:
                try:
                    res_b = mix_eng.line_result(crop, vertical=is_vert)
                    text_b = (res_b.get("text") or "").strip()
                except Exception:
                    text_b = ""

            if not text_a and not text_b:
                continue

            # Reject phantom non-text border/shadow strips where Engine B detects nothing
            # and Engine A emits <= 4 low-confidence CTC hallucinations
            if mode == "dual" and mix_eng is not None and not text_b and len(text_a) <= 4 and score_a < 0.42:
                continue

            if mode == "vyutpatti" or (mode == "dual" and mix_eng is None):
                tokens = [
                    {
                        "index": idx,
                        "charA": ch,
                        "charB": ch,
                        "status": "agree",
                        "selected": ch,
                        "bilmCandidates": [],
                        "glyphCropDataUrl": "",
                    }
                    for idx, ch in enumerate(text_a)
                ]
            elif mode == "mixocr":
                tokens = [
                    {
                        "index": idx,
                        "charA": ch,
                        "charB": ch,
                        "status": "agree",
                        "selected": ch,
                        "bilmCandidates": [],
                        "glyphCropDataUrl": "",
                    }
                    for idx, ch in enumerate(text_b)
                ]
            else:
                aligned = align_strings(text_a, text_b)
                tokens = []
                for idx, (ca, cb, st) in enumerate(aligned):
                    tokens.append(
                        {
                            "index": idx,
                            "charA": ca,
                            "charB": cb,
                            "status": st,
                            "selected": ca if ca else cb,
                            "bilmCandidates": [],
                            "glyphCropDataUrl": "",
                        }
                    )
                if v3_eng is not None and v3_eng.bilm is not None:
                    _bilm_suggestions_for_line(v3_eng.bilm, tokens, top_k=5)

            slice_stats = _attach_upright_glyph_slices(
                crop,
                tokens,
                char_spans_a,
                vertical=is_vert,
                include_png=include_crops,
            )
            tokens = _prune_edge_noise_tokens(
                tokens,
                slice_stats,
                char_probs_a,
                col_w=int(crop.shape[1]),
                vertical=is_vert,
                dual_with_mixocr=(mode == "dual" and mix_eng is not None),
            )
            if not tokens:
                continue
            text_a = "".join(tk["charA"] for tk in tokens if tk.get("charA"))
            text_b = "".join(tk["charB"] for tk in tokens if tk.get("charB"))

            for tk in tokens:
                total_chars += 1
                if tk["status"] == "agree":
                    agree_chars += 1
                else:
                    diff_chars += 1

            # Keep original unrotated crop (never rotate vertical Tangut columns sideways!)
            out_lines.append(
                {
                    "page": page_no,
                    "lineIndex": len(out_lines),
                    "vertical": is_vert,
                    "bbox": [x0, y0, x1, y1],
                    "pageWidth": int(work_gray.shape[1]),
                    "pageHeight": int(work_gray.shape[0]),
                    "textA": text_a,
                    "textB": text_b,
                    "cropDataUrl": _encode_crop_png_b64(crop) if include_crops else "",
                    "tokens": tokens,
                }
            )

    text_a_all = "\n".join(ln["textA"] for ln in out_lines if ln["textA"])
    text_b_all = "\n".join(ln["textB"] for ln in out_lines if ln["textB"])
    default_text = "\n".join("".join(tk["selected"] for tk in ln["tokens"]) for ln in out_lines)

    v3_ver = _detect_vyutpatti_ocr_version(v3_home)
    dual_active = bool(mode == "dual" and v3_eng is not None and mix_eng is not None)
    engine_label = (
        f"雙引擎機器校勘（Vyutpatti-Tangut-OCR {v3_ver} × tangut-mixocr {mix_name}）"
        if dual_active
        else (
            f"Vyutpatti-Tangut-OCR {v3_ver}（純自研 ONNX）"
            if v3_eng is not None
            else f"tangut-mixocr（{mix_name}）"
        )
    )

    return {
        "mode": mode,
        "dualActive": dual_active,
        "engine": engine_label,
        "engineAName": f"Vyutpatti-Tangut-OCR {v3_ver}",
        "engineBName": f"tangut-mixocr ({mix_name})" if mix_eng is not None else "",
        "mixocrAvailable": mix_eng is not None,
        "text": default_text,
        "textA": text_a_all,
        "textB": text_b_all,
        "summary": {
            "lineCount": len(out_lines),
            "totalChars": total_chars,
            "agreeChars": agree_chars,
            "diffChars": diff_chars,
            "agreementRate": round(agree_chars / max(total_chars, 1), 4),
            "seconds": round(time.perf_counter() - t0, 2),
        },
        "lines": out_lines,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Dual-Engine Tangut Machine Collation (Vyutpatti v4.0 x tangut-mixocr)")
    ap.add_argument("input", type=Path, help="Input Tangut image or PDF")
    ap.add_argument("--mode", choices=("dual", "vyutpatti", "mixocr"), default="dual")
    ap.add_argument("--direction", choices=("auto", "h", "v"), default="auto")
    ap.add_argument("--script", choices=("tangut", "auto"), default="tangut")
    ap.add_argument("--dpi", type=int, default=200)
    ap.add_argument("--max-pages", type=int, default=12)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--no-crops", action="store_true")
    ap.add_argument("--out", type=Path, default=None, help="Output JSON path (prints to stdout if omitted)")
    ap.add_argument("--html", type=Path, default=None, help="Optional standalone interactive HTML report path")
    args = ap.parse_args()

    res = run_dual_collation(
        args.input,
        mode=args.mode,
        direction=args.direction,
        script=args.script,
        threads=args.threads,
        dpi=args.dpi,
        max_pages=args.max_pages,
        include_crops=not args.no_crops,
    )

    if args.html:
        args.html.parent.mkdir(parents=True, exist_ok=True)
        args.html.write_text(build_interactive_html(res), encoding="utf-8")

    out_str = json.dumps(res, ensure_ascii=False, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(out_str, encoding="utf-8")
    else:
        print(out_str)


if __name__ == "__main__":
    main()
