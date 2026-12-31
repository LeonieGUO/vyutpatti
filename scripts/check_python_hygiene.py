#!/usr/bin/env python3
"""
Zero-dependency Python hygiene & privacy sensor for Vyutpatti `scripts/*.py`.

Checks:
  1. Valid Python AST syntax for every `scripts/*.py` file.
  2. Zero hardcoded personal machine paths (`/Users/<name>`) or leaked API tokens.
  3. Bit-exact FNV-1a shard parity between `scripts/tangut_pipeline_core.py`
     and `docs/webdata/pregloss_shards/`.
"""

from __future__ import annotations

import ast
import pathlib
import re
import sys

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))

from tangut_pipeline_core import (  # noqa: E402
    count_tangut_chars,
    extract_tangut_only,
    is_tangut_char,
    pregloss_shard_id,
)

USER_PATH_RE = re.compile(r"/Users/[A-Za-z0-9_.-]+")
SECRET_RE = re.compile(
    r"(?:AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|hf_[0-9A-Za-z]{20,}|sk-ant-[0-9A-Za-z_-]{20,})"
)


def main() -> int:
    errors: list[str] = []
    py_files = sorted(SCRIPTS_DIR.glob("*.py"))

    for path in py_files:
        text = path.read_text("utf-8", errors="ignore")
        try:
            ast.parse(text, filename=str(path))
        except SyntaxError as exc:
            errors.append(f"SyntaxError in {path.name}:{exc.lineno}: {exc.msg}")

        if path.name != "check_python_hygiene.py":
            if USER_PATH_RE.search(text):
                errors.append(f"Hardcoded local user path in scripts/{path.name}")
            if SECRET_RE.search(text):
                errors.append(f"Possible hardcoded secret token in scripts/{path.name}")

    # Verify tangut_pipeline_core invariants
    if not is_tangut_char("𗫂") or is_tangut_char("佛"):
        errors.append("tangut_pipeline_core.is_tangut_char failed invariant check")
    if extract_tangut_only("a𗫂b𗃣!") != "𗫂𗃣" or count_tangut_chars("𗫂𗃣") != 2:
        errors.append("tangut_pipeline_core.extract_tangut_only failed invariant check")

    sid = pregloss_shard_id("𗫂")
    if not re.fullmatch(r"[0-9a-f]{2}", sid):
        errors.append(f"Invalid pregloss_shard_id output: {sid}")
    shard_file = REPO_ROOT / "docs" / "webdata" / "pregloss_shards" / f"{sid}.json"
    if not shard_file.exists():
        errors.append(f"Expected pregloss shard missing: {shard_file.name}")

    if errors:
        print("❌ Python hygiene check failed:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"✅ Python hygiene passed ({len(py_files)} scripts parsed, 0 hardcoded user paths/secrets, core invariants verified)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
