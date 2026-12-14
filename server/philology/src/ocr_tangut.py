"""Automated Tangut (西夏文) OCR client targeting https://ocr.flagrain.cn/ (FlagRain/tangut-mixocr).

Pure Python stdlib (urllib) — zero Playwright required!
Supports both multi-page PDFs and images (PNG, JPG, WebP, TIFF), horizontal and vertical woodblock prints.

API flow verified against FlagRain/tangut-mixocr:
1. POST /api/upload (multipart/form-data file) -> {"doc", "kind", "pages", "name"}
2. For each page n in 1..pages:
   - POST /api/docs/{doc}/pages/{n}/ocr
   - GET  /api/docs/{doc}/pages/{n}/status?wait=1  (long-poll until status == "done")
   - GET  /api/docs/{doc}/pages/{n}               -> {"lines": [{"text", "chars": [{"c", "p", "alt"}]}]}
"""

from __future__ import annotations

import json
import mimetypes
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

FLAGRAIN_BASE = "https://ocr.flagrain.cn"
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def _encode_multipart(field_name: str, filename: str, data: bytes, content_type: str) -> tuple:
    boundary = f"----VakBodBoundary{uuid.uuid4().hex}"
    crlf = b"\r\n"
    body = bytearray()
    body.extend(f"--{boundary}".encode("ascii") + crlf)
    body.extend(
        f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"'.encode("utf-8") + crlf
    )
    body.extend(f"Content-Type: {content_type}".encode("ascii") + crlf + crlf)
    body.extend(data)
    body.extend(crlf + f"--{boundary}--".encode("ascii") + crlf)
    return bytes(body), f"multipart/form-data; boundary={boundary}"


def _http_json(
    url: str,
    method: str = "GET",
    data: Optional[bytes] = None,
    content_type: Optional[str] = None,
    timeout: int = 35,
) -> Dict[str, Any]:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
        "Origin": FLAGRAIN_BASE,
        "Referer": f"{FLAGRAIN_BASE}/",
    }
    if content_type:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")[:400]
        try:
            detail = json.loads(raw).get("detail", raw)
        except Exception:
            detail = raw
        raise RuntimeError(f"FlagRain 西夏文 OCR HTTP {e.code}: {detail}") from e


def run_flagrain_tangut_ocr(
    input_path: Path,
    out_dir: Path,
    timeout_per_page: int = 180,
    on_log: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    """Upload a Tangut PDF or image to https://ocr.flagrain.cn/ and retrieve OCR text + low-confidence notes."""
    def log(msg: str) -> None:
        if on_log:
            on_log(msg)

    out_dir.mkdir(parents=True, exist_ok=True)
    raw_bytes = input_path.read_bytes()
    ctype, _ = mimetypes.guess_type(str(input_path))
    ctype = ctype or "application/octet-stream"

    log(f"正在上傳至 FlagRain 西夏文 OCR（{FLAGRAIN_BASE}）：{input_path.name}")
    mp_body, mp_ctype = _encode_multipart("file", input_path.name, raw_bytes, ctype)
    upload_res = _http_json(
        f"{FLAGRAIN_BASE}/api/upload",
        method="POST",
        data=mp_body,
        content_type=mp_ctype,
        timeout=90,
    )
    doc_id = upload_res["doc"]
    total_pages = int(upload_res.get("pages", 1))
    log(f"上傳成功（doc={doc_id}，共 {total_pages} 頁），開始排隊辨識…")

    page_texts: List[str] = []
    uncertain_chars: List[Dict[str, Any]] = []
    pages_meta: List[Dict[str, Any]] = []

    for page_no in range(1, total_pages + 1):
        log(f"正在提交第 {page_no}/{total_pages} 頁進行西夏文混合 OCR…")
        _http_json(f"{FLAGRAIN_BASE}/api/docs/{doc_id}/pages/{page_no}/ocr", method="POST", data=b"")

        deadline = time.time() + timeout_per_page
        while time.time() < deadline:
            st = _http_json(
                f"{FLAGRAIN_BASE}/api/docs/{doc_id}/pages/{page_no}/status?wait=1",
                method="GET",
                timeout=30,
            )
            status = st.get("status")
            if status == "done":
                break
            if status == "error":
                raise RuntimeError(f"第 {page_no} 頁辨識失敗：{st.get('error')}")
            ahead = st.get("ahead")
            if status == "queued" and ahead is not None:
                log(f"第 {page_no}/{total_pages} 頁排隊中（前方尚有 {ahead} 頁）…")
            time.sleep(1.0)
        else:
            raise RuntimeError(f"第 {page_no} 頁辨識逾時（超過 {timeout_per_page} 秒）")

        page_data = _http_json(f"{FLAGRAIN_BASE}/api/docs/{doc_id}/pages/{page_no}", method="GET", timeout=30)
        lines = page_data.get("lines", [])
        line_texts: List[str] = []
        for l_idx, line in enumerate(lines, 1):
            t = (line.get("text") or "").strip()
            if t:
                line_texts.append(t)
            for c_obj in line.get("chars", []):
                prob = c_obj.get("p", 1.0)
                if prob < 0.82:
                    uncertain_chars.append(
                        {
                            "page": page_no,
                            "line": l_idx,
                            "char": c_obj.get("c", ""),
                            "prob": prob,
                            "alternatives": c_obj.get("alt", [])[:3],
                        }
                    )

        page_block = f"--- Page {page_no} ---\n" + "\n".join(line_texts)
        page_texts.append(page_block)
        pages_meta.append(
            {
                "page": page_no,
                "lines": len(line_texts),
                "chars": sum(len(x) for x in line_texts),
                "seconds": page_data.get("seconds"),
            }
        )
        log(f"第 {page_no}/{total_pages} 頁完成（{len(line_texts)} 行）。")

    header = f"===== Source: {input_path.name} (FlagRain tangut-mixocr, {total_pages} page(s)) ====="
    combined_text = header + "\n" + "\n\n".join(page_texts).strip() + "\n"
    raw_txt_path = out_dir / "01_raw_ocr.txt"
    raw_txt_path.write_text(combined_text, encoding="utf-8")

    meta = {
        "input_file": str(input_path.resolve()),
        "engine": "flagrain-tangut-mixocr",
        "remote_doc_id": doc_id,
        "total_pages": total_pages,
        "raw_ocr_path": str(raw_txt_path),
        "pages": pages_meta,
        "low_confidence_chars": uncertain_chars[:80],
    }
    meta_path = out_dir / "01_raw_ocr_meta.json"
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta
