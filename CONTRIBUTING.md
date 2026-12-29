# Contributing to Vyutpatti · 參與貢獻與學術勘誤指南

Thank you for helping improve **Vyutpatti**! Whether you are a Tangut/Tibetan/Sanskrit philologist reporting a single gloss erratum or a software engineer contributing code, your input directly strengthens open digital philology.

---

## 1. Reporting Philological Errata (No Coding Required · 學者勘誤，無需程式背景)

Found a mistranslation, phonological typo, incorrect verb stem class, dangling grammatical clitic, or catalog shelfmark discrepancy?

1. **One-click from any entry**: Click the **`Erratum` (`勘誤`)** link next to **`Cite` (`複製引文`)** on any dictionary, Buddhist lexicon, Verbinator, *Wenhai*, or manuscript catalog entry (both online and desktop). It pre-fills the entry's stable ID (`vyutpatti:<kind>:<id>`) and headword automatically.
2. **Or open the structured form directly**: Use the **[Lexicon / Gloss / Catalog Erratum Form](https://github.com/LeonieGUO/vyutpatti/issues/new?template=lexicon-erratum.yml)**.
3. **Helpful details to include**:
   - The stable entry ID or headword / shelfmark
   - What currently appears vs. your suggested correction
   - Primary witness or scholarly reference (e.g., monograph page, Khara-Khoto shelfmark, *Wenhai* ref, or Tibetan/Sanskrit parallel)

> **Privacy & Copyright Note**: Please cite published sources or public manuscript shelfmarks only. Do not attach scans of copyrighted modern dictionaries or privately circulated unpublished manuscripts.

---

## 2. Contributing Code & Data Scripts (開發者指南)

### Local Setup
```bash
git clone --depth=1 https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client ci
npm --prefix server ci
npm run download-webdata
npm run build
```

### Required Quality Checks Before Opening a PR
```bash
npm run check-stats      # Single source of truth counts, cache-busters & README guard
npm run check-dicts      # Buddhist Lexicon clitic hygiene & dataset schema validation
npm run check-shared-docs # Verify docs/ bundles match shared/*.ts
npm run lint             # Zero-warning ESLint across shared/, client/, server/, docs/app.js
npm test                 # Client/SSR + Server unit & integration suite
npm run build:static     # Pure-static zero-backend React build check
npm run test:e2e         # Online docs/ headless Chrome E2E
npm run test:e2e:static  # Static React subpath (/vyutpatti/) headless Chrome E2E
npm run test:e2e:desktop # Desktop React + Express headless Chrome E2E
```

### Conventions
- **Modern Chinese Translation Style**: Translations of Tangut into Chinese must use clear, natural Modern Chinese faithful to Tangut syntax (preserving established Buddhist terminology and historical proper nouns; avoid faux-archaic prose).
- **Single Source of Truth**: Keep shared webdata, fonts, and WASM under `docs/` only (never duplicate into `client/public/`). After modifying `shared/*.ts`, run `npm run build-shared-docs`. After modifying `docs/webdata/*.json`, run `npm run sync-stats`.
- **Security & Privacy**: Never commit API keys, personal machine paths, or private scholarly materials.
