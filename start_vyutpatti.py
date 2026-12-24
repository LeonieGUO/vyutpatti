#!/usr/bin/env python3
"""Smart macOS desktop launcher for Vyutpatti (Bilingual Philology Reader).

- Checks if Vyutpatti is already running on port 3188; if so, opens it immediately.
- Otherwise spawns the local Node.js server detached in the background (with full network access),
  waits until /api/health responds, and opens http://127.0.0.1:3188 in the default browser.
"""

from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import time
import urllib.request
import webbrowser
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent
PREFERRED_PORT = 3188


def read_package_version() -> str:
    try:
        pkg = json.loads((PROJECT_ROOT / "package.json").read_text(encoding="utf-8"))
        return str(pkg.get("version") or "1.25.0")
    except Exception:
        return "1.25.0"


REQUIRED_VERSION = read_package_version()


def find_node() -> str:
    candidates = [
        "/opt/homebrew/bin/node",
        "/usr/local/bin/node",
        shutil.which("node") or "",
    ]
    for path in candidates:
        if path and os.path.isfile(path) and os.access(path, os.X_OK):
            return path
    raise RuntimeError("找不到 node 執行檔，請確認已安裝 Node.js。")


def get_health(port: int):
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=0.8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def shutdown_server(port: int) -> None:
    try:
        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/api/shutdown",
            data=b"{}",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=1.5):
            pass
    except Exception:
        pass
    for _ in range(20):
        if get_health(port) is None:
            return
        time.sleep(0.15)


def find_free_port(preferred: int) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", preferred)) != 0:
            return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def main() -> None:
    server_entry_path = PROJECT_ROOT / "server" / "dist" / "index.js"
    dist_mtime_ms = int(server_entry_path.stat().st_mtime * 1000) if server_entry_path.exists() else 0

    st = get_health(PREFERRED_PORT)
    if st and st.get("app") == "vyutpatti":
        started_at_ms = int(st.get("startedAtMs") or 0)
        is_fresh = st.get("version") == REQUIRED_VERSION and started_at_ms >= dist_mtime_ms
        if is_fresh:
            webbrowser.open(f"http://127.0.0.1:{PREFERRED_PORT}")
            return
        shutdown_server(PREFERRED_PORT)

    port = find_free_port(PREFERRED_PORT)
    log_dir = PROJECT_ROOT / "data"
    log_dir.mkdir(parents=True, exist_ok=True)
    log_file = open(log_dir / "vyutpatti_server.log", "a", encoding="utf-8")

    env = os.environ.copy()
    env["PORT"] = str(port)
    env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:" + env.get("PATH", "")

    node_bin = find_node()
    server_entry = str(PROJECT_ROOT / "server" / "dist" / "index.js")

    subprocess.Popen(
        [node_bin, server_entry],
        cwd=str(PROJECT_ROOT),
        env=env,
        stdout=log_file,
        stderr=log_file,
        start_new_session=True,
    )

    url = f"http://127.0.0.1:{port}"
    for _ in range(40):
        cur = get_health(port)
        if cur and cur.get("app") == "vyutpatti":
            break
        time.sleep(0.2)

    webbrowser.open(url)


if __name__ == "__main__":
    main()
