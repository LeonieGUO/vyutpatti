# AGENTS.md — Vyutpatti Engineering Harness

Vyutpatti is an open-source digital philology workbench for Tangut (Xixia) studies & linguistics.
Keep this file short (< 100 lines) to prevent context rot. **Mechanical guardrails enforce the rules.**

## Architecture Map
- `shared/` — Pure, framework-agnostic Tangut philology core (contracts, search normalization, lexicon search, CHIMERA synth, provenance/citation, FNV-1a shard hash). **Never imports `client/` or `server/`.**
- `client/src/` — React 19 + TypeScript + Zustand frontend powering Desktop/Express (`npm run build`) and GitHub Pages zero-backend static mode (`npm run build:static`).
  - `client/src/features/<slice>/` — Vertical domain slices; expose a public `index.ts` and never cross-import sibling internals.
  - `client/src/adapters/` — Static webdata adapter (`staticAdapter.ts`) implementing `PhilologyDataAdapter`.
  - `client/src/ui/` — Stateless reusable visual primitives.
- `server/src/` — Express + TypeScript local/cloud backend (`routes/` for thin HTTP boundaries, domain services for philology & atomic storage).
- `scripts/` — Data pipelines (`tangut_pipeline_core.py`), guardrails, perf audits, and E2E scripts.

## Fast Verification Commands
- Full mechanical gate: `npm run health` (`oxlint`, Ratchet budget, `depcruise`, Python AST/privacy)
- Reproducible health scorecard: `npm run health:report`
- Lock refactoring gains: `npm run health:ratchet`
- Dead code & clone scans: `npm run health:deadcode` / `npm run health:dupes`
- Lint + unit tests + builds: `npm run lint && npm test && npm run build && npm run build:static`

## Engineering Laws (Distilled from Harness Engineering & pstack)
1. **Ratchet Budget (`encode-lessons-in-structure`)**: New `.ts`/`.tsx` files must be `<= 350` lines, `<= 5` `useState` calls, and `0` unsafe escapes (`as any`, `@ts-ignore`, `eslint-disable`). Legacy entries in `.code-budget.json` may only shrink.
2. **Subtract Before You Add**: Delete dead code, zero-caller adapters, and duplicate blocks first; migrate internal callers and delete old APIs in the same wave.
3. **Minimize Reader Load**: Collapse one-caller wrappers. Prefer pure functions, local state, and `useReducer`/Zustand slices over bags of `useState`.
4. **Type System & Boundary Discipline**: Validate external input once at system boundaries (HTTP, disk, JSON shards); trust types inside. Model variants as discriminated unions with exhaustive checks; use `unknown` over `any` and `Pick`/`Omit` over duplicated interfaces.
5. **Sequence Verifiable Units & Prove It Works**: Verify each small unit before advancing. Run the real test, build, or `npm run health:report` delta — never trust "it compiles".
6. **Privacy & Atomic Safety**: Zero secrets, personal machine paths, or private scholar materials in git. Always use atomic temp-file writes for library JSON files.
7. **Preserve Core Features, Workflows & UI Design**: Fix bugs and refactor strictly without altering online (`docs/`) or offline (`client/`/`server/`) core features, usage workflows, or UI design. If a change to features, workflows, or UI seems necessary, pause carefully and obtain explicit user approval first.
