#!/usr/bin/env node
/**
 * Zero-dependency frontend unit & React SSR component test runner:
 * Bundles TypeScript/TSX client & shared test targets into a temporary ESM directory
 * using Vite's bundled `esbuild`, then executes `node --test` on `client/tests/*.test.mjs`.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(CLIENT_DIR, '..');
const require = createRequire(import.meta.url);
const esbuild = require(path.join(CLIENT_DIR, 'node_modules', 'esbuild'));

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-client-tests-'));

const TARGETS = [
  ['shared/tangutSynthCore.ts', 'tangutSynthCore.mjs'],
  ['shared/tangutLexiconCore.ts', 'tangutLexiconCore.mjs'],
  ['shared/provenanceAndCitation.ts', 'provenanceAndCitation.mjs'],
  ['shared/preglossHash.ts', 'preglossHash.mjs'],
  ['client/src/config/featureTiers.ts', 'featureTiers.mjs'],
  ['client/src/stores/useWorkspaceUiStore.ts', 'useWorkspaceUiStore.mjs'],
  ['client/src/features/collation/collationReducer.ts', 'collationReducer.mjs'],
  ['client/src/features/lexicon/lexiconLookupReducer.ts', 'lexiconLookupReducer.mjs'],
  ['client/src/features/syntax/syntaxWorkbenchReducer.ts', 'syntaxWorkbenchReducer.mjs'],
  ['client/src/features/kb/floatingKbReducer.ts', 'floatingKbReducer.mjs'],
  ['client/src/features/bridge/zeroTokenBridgeReducer.ts', 'zeroTokenBridgeReducer.mjs'],
  ['client/src/features/corpus/tangutCorpusReducer.ts', 'tangutCorpusReducer.mjs'],
  ['client/src/features/workspace/appWorkspaceReducer.ts', 'appWorkspaceReducer.mjs'],
  ['client/src/features/review/literatureReviewReducer.ts', 'literatureReviewReducer.mjs'],
  ['client/src/features/gloss/glossStudioReducer.ts', 'glossStudioReducer.mjs'],
  ['client/src/features/reader/paragraphCardReducer.ts', 'paragraphCardReducer.mjs'],
  ['client/src/features/lexicon/handwritingReducer.ts', 'handwritingReducer.mjs'],
  ['client/src/features/kb/knowledgeBaseReducer.ts', 'knowledgeBaseReducer.mjs'],
  ['client/src/features/workspace/importModalReducer.ts', 'importModalReducer.mjs'],
  ['client/src/utils/libraryMeterHelpers.ts', 'libraryMeterHelpers.mjs'],
  ['client/src/generated/projectStats.ts', 'projectStats.mjs'],
  ['client/src/utils/tangutBuddhistLexicon.ts', 'tangutBuddhistLexicon.mjs'],
  ['client/src/utils/tangutCorpusTier.ts', 'tangutCorpusTier.mjs'],
  ['client/src/hooks/useReducerSetters.ts', 'useReducerSetters.mjs'],
  ['client/src/components/GlossBlock.tsx', 'glossBlock.mjs'],
  ['client/src/utils/ancientBookTypesetter.ts', 'ancientBookTypesetter.mjs'],
  ['client/src/staticMode/staticUdEngine.ts', 'staticUdEngine.mjs'],
  ['client/src/staticMode/StaticGlossExportBar.tsx', 'staticGlossExportBar.mjs'],
];

const REACT_SSR_HARNESS_SOURCE = `
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
export { I18nProvider } from './src/i18n';
export { TangutCorpusTierBadge, TangutCorpusTierNotice } from './src/components/TangutCorpusTierBadge';
export { TangutBuddhistEntryCard } from './src/components/TangutBuddhistLexiconPanel';
export { TangutVerbEntryCard } from './src/components/TangutVerbDictPanel';
export { ErrorBoundary } from './src/components/ErrorBoundary';
export { ConfirmDialogView } from './src/components/ConfirmDialog';
export { StaticOverviewPanel } from './src/staticMode/StaticOverviewPanel';
`;

async function main() {
  try {
    await Promise.all([
      ...TARGETS.map(([entryRel, outName]) =>
        esbuild.build({
          entryPoints: [path.join(REPO_ROOT, entryRel)],
          outfile: path.join(TMP_DIR, outName),
          bundle: true,
          format: 'esm',
          platform: 'node',
          target: ['node22'],
        }),
      ),
      esbuild.build({
        stdin: {
          contents: REACT_SSR_HARNESS_SOURCE,
          resolveDir: CLIENT_DIR,
          loader: 'tsx',
        },
        outfile: path.join(TMP_DIR, 'reactComponentsSsr.mjs'),
        bundle: true,
        format: 'esm',
        platform: 'node',
        target: ['node22'],
        jsx: 'automatic',
        banner: {
          js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
        },
      }),
    ]);

    const testFiles = fs
      .readdirSync(path.join(CLIENT_DIR, 'tests'))
      .filter((f) => f.endsWith('.test.mjs'))
      .sort()
      .map((f) => path.join(CLIENT_DIR, 'tests', f));

    const res = spawnSync(process.execPath, ['--test', ...testFiles], {
      cwd: CLIENT_DIR,
      stdio: 'inherit',
      env: { ...process.env, VYUTPATTI_CLIENT_TEST_BUNDLE_DIR: TMP_DIR },
    });
    process.exit(res.status ?? 1);
  } finally {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
