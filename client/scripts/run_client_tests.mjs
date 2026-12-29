#!/usr/bin/env node
/**
 * Zero-dependency frontend unit test runner:
 * Bundles TypeScript client/shared utility test targets into a temporary ESM directory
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
  ['client/src/generated/projectStats.ts', 'projectStats.mjs'],
  ['client/src/utils/tangutBuddhistLexicon.ts', 'tangutBuddhistLexicon.mjs'],
  ['client/src/utils/tangutCorpusTier.ts', 'tangutCorpusTier.mjs'],
];

async function main() {
  try {
    await Promise.all(
      TARGETS.map(([entryRel, outName]) =>
        esbuild.build({
          entryPoints: [path.join(REPO_ROOT, entryRel)],
          outfile: path.join(TMP_DIR, outName),
          bundle: true,
          format: 'esm',
          platform: 'node',
          target: ['node22'],
        }),
      ),
    );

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
