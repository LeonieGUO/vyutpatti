# Vyutpatti Desktop Packaging (Electron)

Provides a zero-CLI, one-click native desktop wrapper for **macOS (`.dmg`)**, **Windows (`.exe`)**, and **Linux (`.AppImage`)** so Tangut philologists do not need to install Node.js or run `npm` commands.

## How It Works
- `main.mjs` launches the built Vyutpatti Express server (`server/dist/index.js`) on an ephemeral `127.0.0.1` loopback port using Electron's embedded Node runtime (`ELECTRON_RUN_AS_NODE=1`), with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- User library data defaults to Electron's standard `userData/Vyutpatti-Library` folder (still switchable to Google Drive or any custom folder in *Settings → Storage*).

## Building Locally
```bash
# 1. Build the core client & server bundles from the repository root
npm --prefix client ci
npm --prefix server ci
npm run build

# 2. Install desktop wrapper dependencies & package for your platform
npm --prefix desktop install
npm --prefix desktop run dist:mac    # macOS .dmg (arm64 + x64)
npm --prefix desktop run dist:win    # Windows NSIS .exe
npm --prefix desktop run dist:linux  # Linux .AppImage
```

## Automated GitHub Releases
Pushing a version tag (`v*`) or manually triggering **`.github/workflows/release-desktop.yml`** builds and uploads `.dmg`, `.exe`, and `.AppImage` installers directly to the GitHub Release.
