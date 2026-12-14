"""Automated OCR runner targeting https://dharmamitra.org/zh-hant/ocr via Playwright.

Uses verified UI selectors & BFF status schema from DharmaMitra OCR (v1.51+):
- Model selector: combobox labeled '模型' ('自動', 'MITRA BDRC', 'MITRA Surya')
- Transliteration switches: '天城文轉IAST', '藏文轉威利轉寫'
- File input: 'form input[type="file"]' (PDF up to 500MB, images up to 95MB)
- Start OCR button: icon button with aria-label '擷取文字'
- Status endpoint observed in network:
    POST /bff/api/ocr -> {"job_id": "..."}
    GET  /bff/api/ocr/status?jobId=... ->
      {"job_id", "status", "pages_processed", "total_pages", "result", "result_download", "error", "error_code"}
"""

from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

OCR_URL = "https://dharmamitra.org/zh-hant/ocr"

MODEL_MAP = {
    "auto": "自動",
    "tibetan": "MITRA BDRC",
    "bdrc": "MITRA BDRC",
    "sanskrit": "MITRA Surya",
    "indic": "MITRA Surya",
    "surya": "MITRA Surya",
}


@dataclass
class OcrChunkResult:
    source_file: str
    page_range: str
    model: str
    text: str
    job_id: Optional[str] = None
    downloaded_file: Optional[str] = None
    network_payloads: List[Dict[str, Any]] = field(default_factory=list)
    screenshot_path: Optional[str] = None


def split_pdf_into_chunks(
    pdf_path: Path,
    chunk_pages: int,
    work_dir: Path,
) -> List[tuple]:
    """Split a PDF into smaller temporary PDFs of `chunk_pages` pages each."""
    if pdf_path.suffix.lower() != ".pdf" or chunk_pages <= 0:
        return [(pdf_path, "all")]

    try:
        from pypdf import PdfReader, PdfWriter  # type: ignore
    except ImportError:
        return [(pdf_path, "all")]

    reader = PdfReader(str(pdf_path))
    total = len(reader.pages)
    if total <= chunk_pages:
        return [(pdf_path, f"1-{total}")]

    chunks_dir = work_dir / "pdf_chunks"
    chunks_dir.mkdir(parents=True, exist_ok=True)
    chunks: List[tuple] = []
    for start in range(0, total, chunk_pages):
        end = min(start + chunk_pages, total)
        writer = PdfWriter()
        for p in range(start, end):
            writer.add_page(reader.pages[p])
        label = f"{start + 1}-{end}"
        out_path = chunks_dir / f"{pdf_path.stem}_p{label}.pdf"
        with open(out_path, "wb") as f:
            writer.write(f)
        chunks.append((out_path, label))
    return chunks


def _extract_text_from_payload(payload: Any) -> Optional[str]:
    """Recursively extract OCR text from DharmaMitra status/result JSON."""
    if isinstance(payload, str):
        return payload.strip() if len(payload.strip()) > 0 else None
    if isinstance(payload, dict):
        # Ignore status wrapper objects that don't yet have a non-empty result
        if "status" in payload and "result" in payload:
            res_val = payload.get("result")
            if res_val is None:
                return None
            return _extract_text_from_payload(res_val)

        for key in ("extracted_text", "text", "ocr_text", "markdown", "content", "output", "result"):
            val = payload.get(key)
            if val is not None:
                extracted = _extract_text_from_payload(val)
                if extracted:
                    return extracted

        if isinstance(payload.get("pages"), list):
            parts = []
            for idx, page_item in enumerate(payload["pages"], 1):
                txt = _extract_text_from_payload(page_item)
                if txt:
                    parts.append(f"--- Page {idx} ---\n{txt}")
            if parts:
                return "\n\n".join(parts)
    if isinstance(payload, list):
        parts = [_extract_text_from_payload(item) for item in payload]
        parts = [p for p in parts if p]
        if parts:
            return "\n\n".join(parts)
    return None


def _run_single_upload(
    file_path: Path,
    model_label: str,
    deva_to_iast: bool,
    tib_to_wylie: bool,
    out_dir: Path,
    page_range: str,
    headless: bool = True,
    timeout_sec: int = 360,
    on_log: Optional[Callable[[str], None]] = None,
) -> OcrChunkResult:
    """Upload one PDF/image to https://dharmamitra.org/zh-hant/ocr, click '擷取文字', and capture text."""
    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Playwright is required for automated browser OCR. "
            "Install with: pip3 install playwright && python3 -m playwright install chromium"
        ) from exc

    def log(msg: str) -> None:
        if on_log:
            on_log(msg)

    out_dir.mkdir(parents=True, exist_ok=True)
    captured_payloads: List[Dict[str, Any]] = []
    latest_status: Dict[str, Any] = {}
    remote_job_id: Optional[str] = None
    downloaded_file: Optional[str] = None

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)
        context = browser.new_context(accept_downloads=True, locale="zh-Hant")
        page = context.new_page()

        def handle_response(response: Any) -> None:
            nonlocal remote_job_id, latest_status
            url = response.url.lower()
            if "/bff/api/ocr" not in url and "/api-ocr" not in url:
                return
            try:
                ctype = response.headers.get("content-type", "")
                if "application/json" in ctype:
                    data = response.json()
                    captured_payloads.append({"url": response.url, "status": response.status, "data": data})
                    if isinstance(data, dict):
                        if data.get("job_id") and not remote_job_id:
                            remote_job_id = str(data["job_id"])
                        if "status" in data:
                            latest_status = data
                elif "text/plain" in ctype and response.status == 200:
                    body = response.text()
                    if len(body.strip()) > 0:
                        captured_payloads.append({"url": response.url, "status": response.status, "data": {"text": body}})
            except Exception:
                pass

        page.on("response", handle_response)
        page.goto(OCR_URL, wait_until="domcontentloaded", timeout=60000)
        page.locator('form input[type="file"]').first.wait_for(state="attached", timeout=30000)

        # 1. Select OCR model via verified combobox selector
        if model_label != "自動":
            combo = page.get_by_role("combobox", name="模型")
            combo.click()
            page.get_by_role("option", name=model_label).click()

        # 2. Configure transliteration switches (both OFF by default)
        iast_switch = page.get_by_role("switch", name="天城文轉IAST")
        if iast_switch.is_checked() != deva_to_iast:
            iast_switch.click()

        wylie_switch = page.get_by_role("switch", name="藏文轉威利轉寫")
        if wylie_switch.is_checked() != tib_to_wylie:
            wylie_switch.click()

        # 3. Attach file to hidden input inside <form>
        file_input = page.locator('form input[type="file"]').first
        file_input.set_input_files(str(file_path.resolve()))
        log(f"已上傳檔案至 DharmaMitra OCR（模型：{model_label}），準備點擊「擷取文字」…")

        # 4. Wait for and click the verified crimson Play button (aria-label="擷取文字")
        extract_btn = page.get_by_role(
            "button",
            name=re.compile(r"擷取文字|提取文字|Extract|開始|辨識|Start|Submit|Process", re.I),
        )
        extract_btn.first.wait_for(state="visible", timeout=15000)
        extract_btn.first.click()
        log("已點擊「擷取文字」，等待 DharmaMitra GPU 辨識中…")

        # 5. Poll until OCR completes, errors, or times out
        deadline = time.time() + timeout_sec
        extracted_text = ""
        last_progress_msg = ""

        while time.time() < deadline:
            # Check remote status payload first
            if latest_status:
                st_str = str(latest_status.get("status") or "").lower()
                err_msg = latest_status.get("error")
                if err_msg or st_str in ("failed", "error"):
                    screenshot_path = str(out_dir / f"ocr_error_{file_path.stem}_{page_range}.png")
                    page.screenshot(path=screenshot_path, full_page=True)
                    browser.close()
                    raise RuntimeError(f"DharmaMitra OCR 回報錯誤：{err_msg or st_str}")

                pages_done = latest_status.get("pages_processed", 0)
                total_pages = latest_status.get("total_pages", 0)
                prog_msg = (
                    f"DharmaMitra OCR 狀態：{st_str}（進度 {pages_done}/{total_pages} 頁）"
                    if total_pages
                    else f"DharmaMitra OCR 狀態：{st_str}（job_id: {remote_job_id or '...'}）"
                )
                if prog_msg != last_progress_msg:
                    log(prog_msg)
                    last_progress_msg = prog_msg

                # Extract text directly from completed JSON result if present
                maybe_txt = _extract_text_from_payload(latest_status)
                if maybe_txt:
                    extracted_text = maybe_txt
                    break

                # If server provides a downloadable result file
                if latest_status.get("result_download") or st_str in ("completed", "done", "success", "finished"):
                    time.sleep(1.5)
                    dl_btn = page.get_by_role(
                        "button", name=re.compile(r"下載|匯出|Download|Export", re.I)
                    )
                    if dl_btn.count() > 0 and dl_btn.first.is_visible():
                        try:
                            with page.expect_download(timeout=20000) as dl_info:
                                dl_btn.first.click()
                            dl = dl_info.value
                            save_path = out_dir / f"{file_path.stem}_{page_range}_{dl.suggested_filename}"
                            dl.save_as(str(save_path))
                            downloaded_file = str(save_path)
                            raw = save_path.read_text(encoding="utf-8", errors="replace").strip()
                            if raw:
                                extracted_text = raw
                                break
                        except Exception:
                            pass

                    # Fallback: read visible result area in DOM
                    dom_txt = _read_dom_ocr_result(page)
                    if dom_txt:
                        extracted_text = dom_txt
                        break

                    if st_str in ("completed", "done", "success", "finished"):
                        break

            # Secondary check: DOM copy/download buttons even if status JSON format changes
            dl_btn = page.get_by_role("button", name=re.compile(r"下載|匯出|Download|Export", re.I))
            if dl_btn.count() > 0 and dl_btn.first.is_visible():
                try:
                    with page.expect_download(timeout=15000) as dl_info:
                        dl_btn.first.click()
                    dl = dl_info.value
                    save_path = out_dir / f"{file_path.stem}_{page_range}_{dl.suggested_filename}"
                    dl.save_as(str(save_path))
                    downloaded_file = str(save_path)
                    raw = save_path.read_text(encoding="utf-8", errors="replace").strip()
                    if raw:
                        extracted_text = raw
                        break
                except Exception:
                    pass

            copy_btn = page.get_by_role("button", name=re.compile(r"複製|Copy", re.I))
            if copy_btn.count() > 0 and copy_btn.first.is_visible():
                dom_txt = _read_dom_ocr_result(page)
                if dom_txt:
                    extracted_text = dom_txt
                    break

            page.wait_for_timeout(1200)

        screenshot_path = None
        browser.close()

    if not extracted_text:
        raise RuntimeError(
            f"DharmaMitra OCR 在 {timeout_sec} 秒內未回傳文字（遠端 job_id={remote_job_id}, "
            f"最後狀態={latest_status.get('status')}）。可能是 DharmaMitra 伺服器佇列繁忙，請稍後重試或勾選「顯示 OCR 瀏覽器視窗」觀察。"
        )

    return OcrChunkResult(
        source_file=str(file_path),
        page_range=page_range,
        model=model_label,
        text=extracted_text,
        job_id=remote_job_id,
        downloaded_file=downloaded_file,
        network_payloads=captured_payloads[-5:],
        screenshot_path=screenshot_path,
    )


def _read_dom_ocr_result(page: Any) -> str:
    """Read visible OCR text blocks from `<main>` DOM (textarea/pre/result containers)."""
    candidates = page.locator("main textarea, main pre, main [class*='result'], main [class*='output']")
    parts: List[str] = []
    for idx in range(candidates.count()):
        el = candidates.nth(idx)
        if not el.is_visible():
            continue
        try:
            tag = el.evaluate("e => e.tagName.toLowerCase()")
            val = el.input_value() if tag == "textarea" else el.inner_text()
            if val and len(val.strip()) > 3:
                parts.append(val.strip())
        except Exception:
            continue
    return "\n\n".join(parts)


def run_dharmamitra_ocr(
    input_path: Path,
    out_dir: Path,
    lang: str = "auto",
    deva_to_iast: bool = False,
    tib_to_wylie: bool = False,
    chunk_pages: int = 20,
    headless: bool = True,
    timeout_sec: int = 360,
    on_log: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    """Run DharmaMitra OCR on a PDF or image file (with automatic PDF chunking)."""
    model_label = MODEL_MAP.get(lang.lower(), "自動")
    out_dir.mkdir(parents=True, exist_ok=True)
    chunks = split_pdf_into_chunks(input_path, chunk_pages=chunk_pages, work_dir=out_dir)

    results: List[OcrChunkResult] = []
    combined_parts: List[str] = []

    for chunk_file, page_range in chunks:
        res = _run_single_upload(
            file_path=chunk_file,
            model_label=model_label,
            deva_to_iast=deva_to_iast,
            tib_to_wylie=tib_to_wylie,
            out_dir=out_dir,
            page_range=page_range,
            headless=headless,
            timeout_sec=timeout_sec,
            on_log=on_log,
        )
        results.append(res)
        header = f"===== Source: {input_path.name} (pages {page_range}, model: {model_label}) ====="
        combined_parts.append(f"{header}\n{res.text}")

    combined_text = "\n\n".join(combined_parts).strip() + "\n"
    raw_txt_path = out_dir / "01_raw_ocr.txt"
    raw_txt_path.write_text(combined_text, encoding="utf-8")

    meta = {
        "input_file": str(input_path.resolve()),
        "model": model_label,
        "deva_to_iast": deva_to_iast,
        "tib_to_wylie": tib_to_wylie,
        "raw_ocr_path": str(raw_txt_path),
        "chunks": [
            {
                "source_file": r.source_file,
                "page_range": r.page_range,
                "job_id": r.job_id,
                "chars": len(r.text),
                "downloaded_file": r.downloaded_file,
                "screenshot_path": r.screenshot_path,
            }
            for r in results
        ],
    }
    meta_path = out_dir / "01_raw_ocr_meta.json"
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta
