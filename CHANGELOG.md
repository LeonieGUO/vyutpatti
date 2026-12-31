# Changelog

All notable changes to **Vyutpatti** are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) and highlights **Data Schema & Distribution Changes** explicitly for philological reproducibility.

---

## [Unreleased] — 2026-12-31

### Clean-Core Architecture & Mechanical Engineering Harness (Phases 1–7)
- **Phase 1 — AI-Native Mechanical Guardrails (#268)**: Added `oxlint`, `knip`, `dependency-cruiser`, `jscpd`, concise `AGENTS.md`, and the Ratchet Code-Budget guardrail (`scripts/check_code_budget.mjs` + `.code-budget.json`, enforcing `<= 350` lines and `<= 5` `useState` for new files and ratchet-only shrinking for legacy files). Eliminated all 3 circular dependencies in `server/src/` via `corpusTypes.ts` and `philologyPreprocess.ts`, fixed 18 Oxlint correctness errors, pruned 5 unused client API wrappers, and wired `npm run health` into CI.
- **Phase 2 — Unified Static React Cutover (#270)**: Added `shared/preglossHash.ts` and `PhilologyDataAdapter` (`shared/contracts/philologyAdapter.ts`, `client/src/adapters/`), completed the remaining 3 static React modules (`StaticShardedDictPanel`, `StaticClassicsPanel`, `StaticReaderDemoPanel`) plus instant zero-webdata `StaticOverviewPanel` (29ms `DOMContentLoaded`), switched `.github/workflows/pages.yml` to deploy `client/dist-static/`, and permanently retired ~18,000 lines of duplicated legacy vanilla-JS frontend (`docs/app.js`, `docs/styles.css`, `docs/index.html`, `docs/mkpoli-tools.js`, `docs/tangut-synth.js`, etc.).
- **Phase 3 — Shared Normalizer & Vertical Slices (#272)**: Unified `searchNormalize.ts` into `shared/searchNormalize.ts` (shared by both client and server), decomposed 1,818-line `client/src/types.ts` into 9 modular domain files under `client/src/types/`, extracted `client/src/features/settings/` (slashing `SettingsModal.tsx` from **52 `useState` → 0 `useState`**), extracted `client/src/features/workspace/` & `client/src/features/reader/` hooks from `App.tsx`, and deduplicated lexicon status badges into `client/src/ui/lexiconStatusMeta.ts`.
- **Phase 4 — Backend & Python Pipeline Modularization (#274)**: Extracted `server/src/corpusYueJiNormalizer.ts` from `corpusStore.ts` and `server/src/tangutDictBootstrap.ts` from `tangutDictService.ts`, created `scripts/tangut_pipeline_core.py` (shared Tangut Unicode helpers, bit-exact FNV-1a shard IDs, atomic JSON writes & backups), and wired zero-dependency Python AST/privacy sensor `scripts/check_python_hygiene.py` into `npm run health:py` and CI.
- **Phase 5 — `pstack` Deep Optimization, Unsafe-Escape Ratchet & First Reducer Wave (#278)**: Added reproducible health scorecard lever `scripts/audit_code_health.mjs` (`npm run health:report`), upgraded `scripts/check_code_budget.mjs` to ratchet `unsafeEscapes` (`as any`, `: any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`; `0` allowed in new files), removed dead `desktopAdapter.ts`, unified corpus/syntax/bridge contracts in `shared/contracts/`, introduced `client/src/hooks/useReducerSetters.ts`, and migrated `ManuscriptCollationView.tsx` (**49 → 0 `useState`**) and `TangutLexiconLookupView.tsx` (**44 → 0 `useState`**) into `client/src/features/{collation,lexicon}/`.
- **Phase 6 — Second Reducer Wave & Cross-Stack Contract Unification (#284)**: Extended `useReducerSetters.ts` with `applyFieldReducerAction`, extracted `client/src/features/{syntax,kb,bridge,corpus,workspace}/` reducers plus `client/src/features/reader/useBatchTranslation.ts`, slashing `FloatingKbAssistant.tsx` (**40 → 0 `useState`**), `SyntaxWorkbenchView.tsx` (**30 → 0 `useState`**), `ZeroTokenBridgeModal.tsx` (**30 → 0 `useState`**), `TangutCorpusView.tsx` (**28 → 0 `useState`**), and `App.tsx` (**43 → 1 `useState`**). Unified reader/document/KB/OCR/telemetry/update contracts into `shared/contracts/{readerAndNotesContracts,ocrAndTelemetryContracts}.ts`, cutting cross-repo duplication from `0.82%` → `0.47%` (`25` → `17` clones), graduating 2 more legacy files (`105 → 103`), and dropping total `useState` calls across the repo from `696` → `526` (`-24.4%`).
- **Phase 7 — Zero Unsafe Escapes, Zero Code Clones & Third Reducer Wave (#286)**: Eliminated all 9 remaining `unsafeEscapes` across 6 files (`unsafeEscapes: 9 → 0`, backed by `server/src/geminiStreamConsumer.ts` and proper React hook refs/callbacks); eliminated all 17 remaining `jscpd` clones across the entire 110K-line codebase (`clones: 17 / 528 lines (0.47%) → 0 / 0 lines (0.00%)`) via `shared/contracts/tangutLexiconContracts.ts`, `AppSettingsCore`, `server/src/provenanceIndexCore.ts`, `buildCorpusSearchBlob`, `parseGlossFenceBlocks`, and `consumeOpenAiSseStream`; migrated the next 6 largest stateful components (`LiteratureReviewView`, `ParagraphCard`, `GlossStudioView`, `TangutHandwritingPanel`, `KnowledgeBaseView`, `ImportModal`) to pure feature reducers (`totalUseStates: 526 → 388`, `excessStates: 287 → 181`, `overStateBudget: 34 → 27`), and graduated `DictExampleItem`, `dwBlogsService`, `LibraryContextMeter`, and `tangutCatalogService` out of `.code-budget.json`.

### Data & Lexicon Updates (2024 M. V. Sofronov Festschrift Integration)
- **Tangut Buddhist Lexicon `v2.5.0` (`1,866 → 1,901` entries; `1,448` Tibetan Wylie, `809` Sanskrit IAST)**: Added `+35` `scholarly`-graded entries and enriched `13` existing entries from published 2024 M. V. Sofronov Festschrift studies (*Tang. 270 #3703* *Five Parts of the Dharma Realm* & `Инв. 2860` Navayāna, *Tang. 1075/Fr. 6(11)* Kagyu Mahāmudrā with Tibetan phonetic glosses, Hermitage woodblocks `X-2023–2026`, and 12th-century Hexi witnesses).
- **Tangut Verbinator `v3.4` (`831 → 834` verbs)**: Added `+3` `scholarly`-graded verbs (`𘃆`, `𗤘`, `𘆗`) and enriched/corrected `25` entries incorporating Chang Pei-chi (2024) existential verb audit (correcting `𗥔`, `𗩍`, `𘞿`, `𗋐`), Ma Xiaofang (2024) `𗋚` imperative mood (`IMP`), Lin Ying-chin (2024) `𗦇 lew²` modal verb analysis, and Tai & Zaytsev (2024) Tibetan phonetic glosses.
- **Core Words & Characters Two-Way Sync (`Tangut-dictionary`)**: Updated `tangut_words.json` (`19,765 → 19,797` dot-separated, Unicode-sorted compounds) and enriched `tangut_chars.json` (`𗩍`, `𗕪` plain-nasal `m-` correction per West 2024).

---

## [1.55.0] — 2026-12-29

### Copyright Compliance & Scholarly Credibility
- **User-Supplied Local Dictionary Scan Packs**: Removed third-party copyrighted dictionary scan databases (`han_xiaomang_pages.sqlite`, `li_fanwen_pages.sqlite`) from GitHub Release `dict-data-v1`. Scanned dictionary pages are now strictly user-supplied/locally imported via `POST /api/tangut-lexicon/import-scan-db` and *Settings → Storage* (`SettingsScanImportCard.tsx`) with SQLite header + `pages` table validation.
- **Unified Provenance Badges (`Verified` / `Scholar-cited` / `Machine · <model>`)**: Added `shared/provenanceAndCitation.ts` (and bundled `docs/vyutpatti-citation.js`) so every pre-glossed example, OCR card, and vertical ancient-book showcase visibly distinguishes human-verified scholarship from machine drafts (e.g., `Machine · V4 MLX`, `Machine · mixocr-v4.9`, `Machine · OCR + V4 Draft`) across both desktop and online editions.
- **Entry-Level Stable Citations & Zenodo Dataset Packager**: Added stable entry IDs (`vyutpatti:<kind>:<id>`) and 1-click **Copy Citation** buttons across Han/Li Lexicon, Buddhist Lexicon, Verbinator, *Wenhai*, and Manuscript Catalogs; added `DATA_CITATION.md`, `.zenodo.datasets.json`, and `npm run export-dataset-bundle` for independent versioned Zenodo dataset DOIs.

### Architecture, Scope & Packaging
- **Zustand UI Store & `App.tsx` Modularization**: Introduced `zustand` (`client/src/stores/useWorkspaceUiStore.ts`) and extracted `client/src/components/app/AppModalsHost.tsx`, migrating ~27 UI/modal/layout states out of `App.tsx`.
- **Pure-Static React Build Mode (`VITE_STATIC_MODE=1`)**: Added `npm run build:static` and `client/src/staticMode/StaticWorkbenchApp.tsx` as the unified React frontend foundation for migrating off legacy `docs/app.js`.
- **Core vs. Experimental Module Tiers**: Added `client/src/config/featureTiers.ts` and a live Home Portal toggle separating core Tangut philology workspaces (Lexicon, Corpus, Catalog, Collation, Reader, IME, Converter) from optional/experimental extensions (UD Syntax, Gloss Studio, KB, Notes Hub, Literature Review, Blogs).
- **Native Desktop Packaging (Electron)**: Added `desktop/` wrapper (`main.mjs`, `preload.mjs`, `package.json`) and `.github/workflows/release-desktop.yml` to build `.dmg` (macOS), `.exe` (Windows), and `.AppImage` (Linux) installers automatically.

### Security, Performance & Testing
- **Online Workbench XSS Hardening & CSP**: Audited all 58 `innerHTML` sinks in `docs/app.js`, added `safeHttpUrl()` URL validation, converted local rubbing image rendering and command palette items to safe DOM APIs, and added a Content-Security-Policy `<meta>` header to `docs/index.html`.
- **Initial-Load & Lazy-Loading Performance Audit**: Added headless Chrome CDP audit (`npm run audit:perf` / `scripts/audit_web_perf.mjs`) verifying 0 CSP errors and strict on-demand lazy loading of heavy JSON/shard assets.
- **Expanded Data-Layer Test Suite (111 Tests)**: Added unit tests for font conversion round-trips & errata, Cyrillic↔Latin catalog query normalization (fixing a `ТАНГ`/`Инв.` normalization asymmetry in `tangutCatalogService.ts`), Buddhist lexicon enclitic boundary hygiene, local SQLite scan pack validation, provenance tiers, entry citations, Zustand store, and feature tiers.

### Data Schema & Distribution Changes
- **Offloaded 71 MB Webdata Shards to GitHub Release `webdata-shards-v1`**: Removed 384 shard JSON files (`docs/webdata/dict_shards/`, `docs/webdata/pregloss_shards/`) from Git tracking; added `npm run download-webdata` (`scripts/download_webdata_shards.mjs`) and `.github/workflows/pages.yml` to hydrate shards automatically during CI and GitHub Pages deployments.
- **`dict-data-v1` Release Narrowed**: Now distributes only `tangut_dict_text.sqlite.gz` and updated `manifest.json`.
- **README & Stats Guard**: Extended `scripts/sync_project_stats.mjs` to enforce README consistency (11 catalogs, exact test counts, no stale scan-pack distribution claims) and added 3 real UI screenshots + a 3-Minute Quickstart to `README.md`.

---

## [1.54.0] — 2026-12-18..2026-12-29

### Added & Improved
- **11-Catalog Unified Extant Tangut Manuscript Search (`28,045` entries)**: Integrated Zhang Enfu (2024), Gorbacheva–Kyčanov (1963), Grinstead (1971), Nishida (1977 with all 314 Japanese annotations & footnotes), Kyčanov (1999 titles + 768 Russian codicological entries/Appendix/Sanskrit & Tibetan indexes), Hui–Duan (2015), and full BabelStone IOM / BL EAP140 concordances with Cyrillic↔Latin normalization.
- **Plate Collation Workbench (`圖版對校`) & Export Studio**: Local 3-pane manuscript/woodblock facsimile collation with space-aligned `.txt` and pure Leipzig XeLaTeX export.
- **PWA Offline Support & Resilience**: Added `docs/sw.js`, `manifest.webmanifest`, Express 4 async route guard + global JSON error handler, Zip-Slip-safe library backup/restore, Docker non-root `USER node` + `HEALTHCHECK`, and Charis SIL rendering for `U+A78F` Sinological dot.
- **Companion Models & Lexicons**: Integrated `Vyutpatti-Tangut-4B v3.0`, `Vyutpatti-Tangut-OCR v4.x` Dual-Engine Collation, Tangut Buddhist Lexicon `v2.4.0` (1,866 entries with CI enclitic guard), and Tangut Verbinator (831 verbs).

---

## [1.18.0 – 1.23.0] — 2026-12-12..2026-12-16

### Added
- Gemini 4 model compatibility, streaming Leipzig Gloss Studio, Apple macOS HIG tri-theme manuscript UI (`Obsidian` / `Ivory` / `Sepia`), living HMST 2026 style guide, `Tangut-Dhvani` CHIMERA WASM pronunciation engine, and cross-platform `node:sqlite` + FTS5 corpus storage.
