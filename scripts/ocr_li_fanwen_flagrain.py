#!/usr/bin/env python3
"""
Batch OCR Li Fanwen's《簡明夏漢字典》(722 entry pages, JXH001–JXH722) locally using
FlagRain/tangut-mixocr (ONNX Runtime, auto-selecting the newest installed weights/mixocr-* bundle).

Features:
- Splits each 2-column dictionary page cleanly into Left & Right halves (skipping running header).
- Multi-process parallel execution (default 4 workers × 2 ONNX threads on Apple Silicon).
- Resumable JSONL checkpointing (`~/.vyutpatti-dictionaries/li_fanwen_ocr.jsonl`): never loses progress.
- Zero external API cost, zero rate limits, 100% local privacy.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Tuple

FLAGRAIN_HOME = Path(os.environ.get("VYUTPATTI_FLAGRAIN_HOME", str(Path.home() / ".vyutpatti-flagrain")))
FLAGRAIN_REPO = FLAGRAIN_HOME / "tangut-mixocr"
DEFAULT_PAGES_DB = Path.home() / ".vyutpatti-dictionaries" / "li_fanwen_pages.sqlite"
DEFAULT_OUT_JSONL = Path.home() / ".vyutpatti-dictionaries" / "li_fanwen_ocr.jsonl"

_WORKER_ENG: Any = None
_WORKER_MODEL: str = ""
_WORKER_DB_PATH: str = ""


def detect_latest_model_dir(repo_dir: Path) -> Tuple[str, Path]:
    weights_dir = repo_dir / "weights"
    candidates = []
    for p in weights_dir.iterdir():
        if p.is_dir() and re.match(r"^mixocr-v", p.name, re.I):
            if (p / "model_info.json").exists() or (p / "rec.onnx").exists():
                m = re.search(r"v(\d+(?:\.\d+)*)", p.name, re.I)
                ver = tuple(int(x) for x in m.group(1).split(".")) if m else (0,)
                candidates.append((ver, p.name, p))
    if not candidates:
        raise RuntimeError(f"No mixocr-v* model bundle found under {weights_dir}")
    candidates.sort(key=lambda x: x[0], reverse=True)
    _, name, path = candidates[0]
    return name, path


def _init_worker(repo_dir_str: str, model_dir_str: str, model_name: str, db_path_str: str, threads: int) -> None:
    global _WORKER_ENG, _WORKER_MODEL, _WORKER_DB_PATH
    sys.path.insert(0, str(Path(repo_dir_str) / "web"))
    from app.engine import Engine  # type: ignore

    _WORKER_ENG = Engine(
        model_dir=Path(model_dir_str),
        threads=threads,
        use_lm=True,
        use_nnlm=False,
    )
    _WORKER_MODEL = model_name
    _WORKER_DB_PATH = db_path_str


def _ocr_single_page(page_id: str) -> Dict[str, Any]:
    import cv2
    import numpy as np

    con = sqlite3.connect(f"file:{_WORKER_DB_PATH}?mode=ro", uri=True)
    row = con.execute("SELECT png FROM li_pages WHERE page_id = ?", (page_id,)).fetchone()
    con.close()
    if not row or not row[0]:
        return {"page_id": page_id, "model": _WORKER_MODEL, "error": "missing_png", "left_lines": [], "right_lines": []}

    buf = np.frombuffer(row[0], dtype=np.uint8)
    gray = cv2.imdecode(buf, cv2.IMREAD_GRAYSCALE)
    if gray is None:
        return {"page_id": page_id, "model": _WORKER_MODEL, "error": "decode_failed", "left_lines": [], "right_lines": []}

    h, w = gray.shape[:2]
    y_top = int(h * 0.072)
    x_mid = int(w * 0.50)

    left_img = np.ascontiguousarray(gray[y_top:, :x_mid])
    right_img = np.ascontiguousarray(gray[y_top:, x_mid:])

    res_l = _WORKER_ENG.page(left_img, vertical=False, auto_table=False)
    res_r = _WORKER_ENG.page(right_img, vertical=False, auto_table=False)

    left_lines = [{"box": ln["box"], "text": ln["text"]} for ln in res_l.get("lines", []) if ln.get("text")]
    right_lines = [{"box": ln["box"], "text": ln["text"]} for ln in res_r.get("lines", []) if ln.get("text")]

    return {
        "page_id": page_id,
        "model": _WORKER_MODEL,
        "width": int(w),
        "height": int(h),
        "left_lines": left_lines,
        "right_lines": right_lines,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Batch FlagRain OCR for Li Fanwen's Jianming Xia-Han Zidian")
    ap.add_argument("--pages-db", type=Path, default=DEFAULT_PAGES_DB)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT_JSONL)
    ap.add_argument("--start", type=int, default=1, help="Start page number (JXH001 -> 1)")
    ap.add_argument("--end", type=int, default=722, help="End page number (JXH722 -> 722)")
    ap.add_argument("--workers", type=int, default=4, help="Parallel worker processes")
    ap.add_argument("--threads", type=int, default=2, help="ONNX threads per worker")
    args = ap.parse_args()

    model_name, model_dir = detect_latest_model_dir(FLAGRAIN_REPO)
    print(f"[FlagRain] Using newest installed model: {model_name} ({model_dir})", flush=True)

    # Load already-done page_ids for instant resume
    done: set[str] = set()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    if args.out.exists():
        with open(args.out, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                    if obj.get("page_id") and not obj.get("error"):
                        done.add(obj["page_id"])
                except Exception:
                    pass

    target_pages = [f"JXH{n:03d}" for n in range(args.start, args.end + 1)]
    todo = [p for p in target_pages if p not in done]
    print(f"[FlagRain] Target pages: {len(target_pages)} | Already done: {len(done)} | Remaining: {len(todo)}", flush=True)
    if not todo:
        print("[FlagRain] All requested pages already OCR'd!", flush=True)
        return

    t0 = time.perf_counter()
    completed = 0
    with open(args.out, "a", encoding="utf-8") as out_f:
        with ProcessPoolExecutor(
            max_workers=args.workers,
            initializer=_init_worker,
            initargs=(str(FLAGRAIN_REPO), str(model_dir), model_name, str(args.pages_db), args.threads),
        ) as ex:
            futures = {ex.submit(_ocr_single_page, pid): pid for pid in todo}
            for fut in as_completed(futures):
                pid = futures[fut]
                try:
                    rec = fut.result()
                except Exception as exc:
                    rec = {"page_id": pid, "model": model_name, "error": str(exc), "left_lines": [], "right_lines": []}
                out_f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                out_f.flush()
                completed += 1
                if completed % 25 == 0 or completed == len(todo):
                    elapsed = time.perf_counter() - t0
                    rate = completed / max(elapsed, 0.1)
                    eta = (len(todo) - completed) / max(rate, 0.01)
                    print(
                        f"  [{completed}/{len(todo)}] last={pid} "
                        f"lines={len(rec.get('left_lines', []))}+{len(rec.get('right_lines', []))} "
                        f"rate={rate:.2f} pp/s ETA={eta/60:.1f}m",
                        flush=True,
                    )

    print(f"[FlagRain] DONE {completed} pages in {(time.perf_counter()-t0)/60:.1f} min -> {args.out}", flush=True)


if __name__ == "__main__":
    main()
