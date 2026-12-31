# Unified React Static Frontend Migration Roadmap

Vyutpatti is actively unifying its legacy vanilla-JS online app (`docs/app.js`, ~6,700 lines) and desktop React client (`client/`) onto a **single React + TypeScript codebase** supporting both Express desktop (`npm run build`) and zero-backend GitHub Pages static output (`npm run build:static` / `VITE_STATIC_MODE=1`).

## Parity Matrix (`client/src/staticMode/StaticWorkbenchApp.tsx` vs `docs/app.js`)

| Module | Shared Core (`shared/`) | React Static Mode (`dist-static/`) | Subpath E2E (`/vyutpatti/`) |
| --- | :---: | :---: | :---: |
| Tangut Buddhist Lexicon (`1,901`) | ✅ `tangutLexiconCore.ts` | ✅ Mounted | ✅ Verified |
| Tangut Verbinator (`834`) | ✅ `tangutLexiconCore.ts` | ✅ Mounted | ✅ Verified |
| *Wenhai* Woodblock Facsimile (`3,070`) | — | ✅ Mounted | ✅ Verified |
| Handwriting v2, Fanqie Chains & Rhyme Chart | — | ✅ Mounted | ✅ Verified |
| Tangut-Dhvani CHIMERA WASM Pronunciation | ✅ `tangutSynthCore.ts` | ✅ `assetUrl()` subpath-safe | ✅ Verified |
| Provenance Badges & Entry Citations | ✅ `provenanceAndCitation.ts` | ✅ Mounted | ✅ Verified |
| Online Tangut IME (6,175 glyphs) | — | ✅ `StaticImePanel.tsx` | ✅ Verified |
| Font Converter (JYS / TW / XMXH / L08) | — | ✅ `StaticConverterPanel.tsx` | ✅ Verified |
| Extant Manuscript Catalog Search | — | ✅ `StaticCatalogPanel.tsx` (2024 + extra) | ✅ Verified |
| General Han/Li Sharded Lexicon (`dict_shards`) | ✅ `preglossHash.ts` | ✅ `StaticLexiconWorkspace.tsx` / `StaticDictDetailPane.tsx` | ✅ Verified |
| Vertical Woodblock Classics & *Juyongguan* Shelf | — | ✅ `StaticClassicsPanel.tsx` / `StaticJuyongguanParallel.tsx` | ✅ Verified |
| Bilingual Reader Demo (Ma 2025) | — | ✅ `StaticReaderDemoPanel.tsx` | ✅ Verified |
| UD Tangut Syntax Workbench | — | ✅ `StaticSyntaxPanel.tsx` | ✅ Verified |

## Deployment Status
Live GitHub Pages currently serves `docs/` via `.github/workflows/pages.yml` to preserve the established online UI and workflows unchanged. The React static build (`client/dist-static/`) is continuously verified in CI (`npm run build:static` + `npm run test:e2e:static`) and remains staged for a future opt-in cutover.
