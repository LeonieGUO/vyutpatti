"""Strict validator for Sanskrit & Tibetan `gloss` blocks and completeness checks.

Validates every ```gloss ... ``` block against the user's philological spec:
1. Required fields in order: \\ex, \\gla, \\glb, \\glc, \\ft
2. Exact 1-to-1 token count alignment across \\gla, \\glb, and \\glc ([...] items)
3. Zero stray unbracketed text in \\glc
4. Zero `**` markdown bold markers inside \\ft
5. Tibetan Unicode \\ex spacing check (no stray spaces inside Tibetan words)
6. Multi-syllable Wylie joiner check in \\glb (recommends `-` between syllables)
7. Zero-omission completeness check comparing source sentences against \\ex lines
"""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional, Tuple

from .translit import detect_script, normalize_tibetan_spacing

_GLOSS_BLOCK_RE = re.compile(r"```gloss\s*\n(.*?)```", re.DOTALL)
_TIB_STRAY_SPACE_IN_EX_RE = re.compile(r"[\u0F00-\u0F0C\u0F3E-\u0FFF] [\u0F00-\u0FFF]")


@dataclass
class GlossBlock:
    index: int
    raw: str
    ex: str = ""
    gla: str = ""
    glb: str = ""
    glc: str = ""
    ft: str = ""


@dataclass
class ValidationIssue:
    block_index: int  # 0 for document-level issues
    severity: str  # "ERROR" or "WARNING"
    code: str
    message: str


@dataclass
class ValidationReport:
    blocks_checked: int = 0
    issues: List[ValidationIssue] = field(default_factory=list)
    missing_sentences: List[str] = field(default_factory=list)
    coverage_ratio: Optional[float] = None

    @property
    def ok(self) -> bool:
        return not any(i.severity == "ERROR" for i in self.issues) and not self.missing_sentences


def parse_glc_items(glc_line: str) -> Tuple[List[str], str]:
    """Parse bracketed `[...]` gloss entries from a `\\glc` line.

    Returns `(items, leftover_unbracketed_text)`.
    """
    items: List[str] = []
    leftover_parts: List[str] = []
    i = 0
    n = len(glc_line)
    while i < n:
        ch = glc_line[i]
        if ch == "[":
            depth = 1
            start = i + 1
            i += 1
            while i < n and depth > 0:
                if glc_line[i] == "[":
                    depth += 1
                elif glc_line[i] == "]":
                    depth -= 1
                i += 1
            if depth == 0:
                items.append(glc_line[start : i - 1])
            else:
                leftover_parts.append(glc_line[start - 1 :])
        else:
            if not ch.isspace():
                leftover_parts.append(ch)
            i += 1
    return items, "".join(leftover_parts).strip()


def extract_gloss_blocks(markdown_text: str) -> List[GlossBlock]:
    """Extract all ```gloss ... ``` blocks from Markdown."""
    blocks: List[GlossBlock] = []
    for idx, match in enumerate(_GLOSS_BLOCK_RE.finditer(markdown_text), 1):
        raw = match.group(1).strip()
        gb = GlossBlock(index=idx, raw=raw)
        for line in raw.splitlines():
            stripped = line.strip()
            if stripped.startswith("\\ex "):
                gb.ex = stripped[4:].strip()
            elif stripped.startswith("\\gla "):
                gb.gla = stripped[5:].strip()
            elif stripped.startswith("\\glb "):
                gb.glb = stripped[5:].strip()
            elif stripped.startswith("\\glc "):
                gb.glc = stripped[5:].strip()
            elif stripped.startswith("\\ft "):
                gb.ft = stripped[4:].strip()
        blocks.append(gb)
    return blocks


def split_source_sentences(source_text: str) -> List[str]:
    """Split raw/proofread Sanskrit or Tibetan text into canonical sentence/clause units."""
    sentences: List[str] = []
    for raw_line in source_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith("=====") or line.startswith("--- Page ") or line.startswith("#"):
            continue
        if re.match(r"^OCR done with .+ on \d{4}-\d{2}-\d{2}", line, re.IGNORECASE):
            continue
        # Split on Devanagari danda (। / ॥) or Tibetan double shad (༎) while keeping punctuation
        parts = re.split(r"(?<=[।॥༎])\s+", line)
        for p in parts:
            p = p.strip()
            if p:
                sentences.append(p)
    return sentences


def _normalize_for_match(text: str) -> str:
    """Normalize text for omission/coverage matching."""
    t = normalize_tibetan_spacing(text)
    t = re.sub(r"\s+", "", t)
    return t


def validate_gloss_markdown(
    markdown_text: str,
    source_text: Optional[str] = None,
    strict_wylie_hyphen: bool = False,
) -> ValidationReport:
    """Validate all gloss blocks in `markdown_text` and optionally check coverage vs `source_text`."""
    blocks = extract_gloss_blocks(markdown_text)
    report = ValidationReport(blocks_checked=len(blocks))

    if not blocks:
        report.issues.append(
            ValidationIssue(
                block_index=0,
                severity="ERROR",
                code="NO_GLOSS_BLOCKS",
                message="No ```gloss ... ``` code blocks found.",
            )
        )
        return report

    for gb in blocks:
        for field_name in ("ex", "gla", "glb", "glc", "ft"):
            if not getattr(gb, field_name):
                report.issues.append(
                    ValidationIssue(
                        block_index=gb.index,
                        severity="ERROR",
                        code="MISSING_FIELD",
                        message=f"Block #{gb.index}: missing required line `\\{field_name}`.",
                    )
                )

        # Forbidden '**' in \ft
        if "**" in gb.ft:
            report.issues.append(
                ValidationIssue(
                    block_index=gb.index,
                    severity="ERROR",
                    code="FORBIDDEN_BOLD_IN_FT",
                    message=f"Block #{gb.index}: `\\ft` must NOT contain `**`.",
                )
            )

        # Token alignment check
        gla_tokens = gb.gla.split() if gb.gla else []
        glb_tokens = gb.glb.split() if gb.glb else []
        glc_items, glc_leftover = parse_glc_items(gb.glc) if gb.glc else ([], "")

        if glc_leftover:
            report.issues.append(
                ValidationIssue(
                    block_index=gb.index,
                    severity="ERROR",
                    code="UNBRACKETED_GLC",
                    message=(
                        f"Block #{gb.index}: `\\glc` contains unbracketed text: {glc_leftover!r}. "
                        "Every word gloss must be wrapped in `[...]`."
                    ),
                )
            )

        if gla_tokens and glb_tokens and len(gla_tokens) != len(glb_tokens):
            report.issues.append(
                ValidationIssue(
                    block_index=gb.index,
                    severity="ERROR",
                    code="TOKEN_MISMATCH_GLA_GLB",
                    message=(
                        f"Block #{gb.index}: token count mismatch between `\\gla` ({len(gla_tokens)}) "
                        f"and `\\glb` ({len(glb_tokens)})."
                    ),
                )
            )

        if gla_tokens and glc_items and len(gla_tokens) != len(glc_items):
            report.issues.append(
                ValidationIssue(
                    block_index=gb.index,
                    severity="ERROR",
                    code="TOKEN_MISMATCH_GLA_GLC",
                    message=(
                        f"Block #{gb.index}: token count mismatch between `\\gla` ({len(gla_tokens)}) "
                        f"and `\\glc` ({len(glc_items)})."
                    ),
                )
            )

        # Script-specific checks
        script = detect_script(gb.ex)
        if script == "tibetan_unicode":
            if _TIB_STRAY_SPACE_IN_EX_RE.search(gb.ex):
                report.issues.append(
                    ValidationIssue(
                        block_index=gb.index,
                        severity="ERROR",
                        code="TIBETAN_STRAY_SPACE_IN_EX",
                        message=(
                            f"Block #{gb.index}: `\\ex` contains spaces inside Tibetan script "
                            "(藏文字母中間不要空格)."
                        ),
                    )
                )
            # Check multi-syllable joiner in \glb: '.' vs '-' (ignoring EWTS 'g.y')
            dot_tokens = [
                tok
                for tok in glb_tokens
                if "." in tok.replace("g.y", "")
            ]
            if dot_tokens:
                report.issues.append(
                    ValidationIssue(
                        block_index=gb.index,
                        severity="ERROR" if strict_wylie_hyphen else "WARNING",
                        code="WYLIE_DOT_INSTEAD_OF_HYPHEN",
                        message=(
                            f"Block #{gb.index}: `\\glb` uses `.` instead of `-` in multi-syllable "
                            f"Wylie tokens: {', '.join(dot_tokens)}."
                        ),
                    )
                )

    # Zero-omission completeness check against source_text
    if source_text is not None:
        source_sents = split_source_sentences(source_text)
        all_ex_norm = _normalize_for_match("".join(gb.ex for gb in blocks))
        matched = 0
        for sent in source_sents:
            norm_sent = _normalize_for_match(sent)
            if not norm_sent:
                continue
            if norm_sent in all_ex_norm:
                matched += 1
            else:
                report.missing_sentences.append(sent)
        total = matched + len(report.missing_sentences)
        report.coverage_ratio = (matched / total) if total > 0 else 1.0

    return report


def format_report(report: ValidationReport) -> str:
    """Format a human-readable validation report."""
    lines = [
        f"Checked {report.blocks_checked} gloss block(s).",
    ]
    if report.coverage_ratio is not None:
        lines.append(
            f"Source completeness coverage: {report.coverage_ratio * 100:.1f}% "
            f"(missing: {len(report.missing_sentences)})"
        )
    if not report.issues and not report.missing_sentences:
        lines.append("PASS: All gloss blocks comply with format, alignment, and completeness rules.")
        return "\n".join(lines)

    for issue in report.issues:
        lines.append(f"[{issue.severity}] ({issue.code}) {issue.message}")
    if report.missing_sentences:
        lines.append("Missing source sentences not found in any \\ex line:")
        for idx, sent in enumerate(report.missing_sentences, 1):
            lines.append(f"  {idx}. {sent}")
    return "\n".join(lines)


def main(argv: Optional[List[str]] = None) -> int:
    import argparse

    parser = argparse.ArgumentParser(description="Validate Sanskrit/Tibetan gloss Markdown output.")
    parser.add_argument("gloss_md", type=Path, help="Path to Markdown file containing ```gloss blocks")
    parser.add_argument("--source", type=Path, default=None, help="Optional source OCR/text file for omission check")
    parser.add_argument(
        "--strict-wylie-hyphen",
        action="store_true",
        help="Treat `.` instead of `-` in Tibetan \\glb tokens as ERROR instead of WARNING",
    )
    args = parser.parse_args(argv)

    md_text = args.gloss_md.read_text(encoding="utf-8")
    src_text = args.source.read_text(encoding="utf-8") if args.source else None
    report = validate_gloss_markdown(
        md_text,
        source_text=src_text,
        strict_wylie_hyphen=args.strict_wylie_hyphen,
    )
    print(format_report(report))
    return 0 if report.ok else 1


if __name__ == "__main__":
    sys.exit(main())
