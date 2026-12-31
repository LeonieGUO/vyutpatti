# AGENTS.md — Vyutpatti Engineering Harness

Vyutpatti is an open-source digital philology workbench for Tangut (Xixia) studies & linguistics.
This file is intentionally short (< 100 lines) to prevent context rot. **Mechanical guardrails are the source of truth.**

## Architecture Map
- `shared/` — Framework-agnostic pure Tangut philology core (contracts, lexicon search, CHIMERA synth, provenance/citation, text normalization). **Must never import `client/` or `server/`.**
- `client/src/` — React 19 + TypeScript + Zustand frontend supporting both Desktop/Express (`npm run build`) and GitHub Pages zero-backend static mode (`npm run build:static`).
  - `client/src/features/<slice>/` — Vertical domain slices; expose a public `index.ts` and never cross-import sibling internals.
  - `client/src/adapters/` — Unified `PhilologyDataAdapter` switching Desktop Express vs Static Webdata cleanly.
  - `client/src/ui/` — Stateless reusable visual primitives.
- `server/src/` — Express + TypeScript local/cloud backend (`routes/` for HTTP, domain services for philology & storage).
- `scripts/` — Data build, verification, and E2E scripts (JS/Python).

## Fast Verification Commands
- Fast Rust lint (ms): `npm run health:fast`
- Code-budget ratchet: `npm run health:budget` (lock gains with `npm run health:ratchet`)
- Architecture boundaries: `npm run health:arch`
- Dead code & unused exports: `npm run health:deadcode`
- Copy-paste clone check: `npm run health:dupes`
- Full lint + unit tests: `npm run lint && npm test`
- Full build (desktop + static): `npm run build && npm run build:static`

## Non-Negotiable Code Rules
1. **Ratchet Budget**: New `.ts`/`.tsx` files must be `<= 350` lines and `<= 5` `useState` calls. Legacy files listed in `.code-budget.json` may only shrink, never grow.
2. **State Discipline**: Put shareable lookup/filter state in URL params, async data in dedicated hooks/adapters, and complex panel state in `useReducer` or Zustand slices.
3. **Single Source of Truth**: Never duplicate normalization, citation, lexicon, or shared contract types between `client/` and `server/` — place them in `shared/`.
4. **Build → Simplify Separation**: After tests pass, run a focused simplification pass on `git diff` (flatten deep nesting via early returns, remove dead helpers/imports, avoid cryptic one-liners) before committing.
5. **Privacy & Safety**: Never commit secrets, personal machine paths, or private scholar materials. Always use atomic writes for user library JSON files.
