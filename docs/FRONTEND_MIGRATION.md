# Unified React Static Frontend Migration — Completed ✅

Vyutpatti has completed unification of its legacy vanilla-JS online app (`docs/app.js`, ~6,700 lines + `docs/styles.css`, ~4,200 lines + `docs/index.html`, ~2,000 lines + bundle shims) and desktop React client (`client/`) onto a **single React 19 + TypeScript codebase** supporting Desktop/Express (`npm run build`), Cloud Run, and zero-backend GitHub Pages static output (`npm run build:static` / `VITE_STATIC_MODE=1`) via `PhilologyDataAdapter`.

## Unified Parity Matrix (`client/src/staticMode/StaticWorkbenchApp.tsx`)

| Module | Shared Core (`shared/`) | React Static Mode (`dist-static/`) | Subpath E2E (`/vyutpatti/`) |
| --- | :---: | :---: | :---: |
| Zero-Webdata Overview & Quick Lookup | — | ✅ `StaticOverviewPanel.tsx` | ✅ Verified |
| General Han/Li Sharded Lexicon (`25,209`) | ✅ `preglossHash.ts` + `philologyAdapter.ts` | ✅ `StaticShardedDictPanel.tsx` | ✅ Verified |
| Tangut Buddhist Lexicon (`1,901`) | ✅ `tangutLexiconCore.ts` | ✅ Mounted | ✅ Verified |
| Tangut Verbinator (`834`) | ✅ `tangutLexiconCore.ts` | ✅ Mounted | ✅ Verified |
| *Wenhai* Woodblock Facsimile (`3,070`) | — | ✅ Mounted | ✅ Verified |
| Woodblock Classics & *Juyongguan* Shelf | — | ✅ `StaticClassicsPanel.tsx` | ✅ Verified |
| Bilingual Reader Demo (Ma 2025) | — | ✅ `StaticReaderDemoPanel.tsx` | ✅ Verified |
| Handwriting v2, Fanqie Chains & Rhyme Chart | — | ✅ Mounted | ✅ Verified |
| Tangut-Dhvani CHIMERA WASM Pronunciation | ✅ `tangutSynthCore.ts` | ✅ `assetUrl()` subpath-safe | ✅ Verified |
| Provenance Badges & Entry Citations | ✅ `provenanceAndCitation.ts` | ✅ Mounted | ✅ Verified |
| Online Tangut IME (6,175 glyphs) | — | ✅ `StaticImePanel.tsx` | ✅ Verified |
| Font Converter (JYS / TW / XMXH / L08) | — | ✅ `StaticConverterPanel.tsx` | ✅ Verified |
| Extant Manuscript Catalog Search | — | ✅ `StaticCatalogPanel.tsx` | ✅ Verified |

## Cutover Status
- `.github/workflows/pages.yml` builds `npm run build:static` and deploys `client/dist-static/` directly.
- `docs/webdata/`, `docs/fonts/`, `docs/wasm/`, `docs/ancient-books/`, and `docs/screenshots/` remain the single source of truth for static assets.
- Legacy `docs/app.js`, `docs/styles.css`, `docs/index.html`, `docs/mkpoli-tools.js`, `docs/study-time.js`, `docs/tangut-synth.js`, `docs/tangut-lexicon-core.js`, `docs/vyutpatti-citation.js`, `docs/sw.js`, and `shared/*DocsEntry.ts` have been permanently retired (~18,000 lines removed).
