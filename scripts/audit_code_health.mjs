#!/usr/bin/env node
/**
 * Reproducible Vyutpatti Code-Health Scorecard Lever (`npm run health:report`).
 * Produces deterministic structural metrics so every refactor wave proves its
 * exact before/after delta instead of relying on prose self-reports.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { countUseStateCalls, DEFAULT_LIMITS } from './check_code_budget.mjs';

const ROOTS = ['client/src', 'server/src', 'shared'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-static', 'generated']);

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(full, exts, out);
    } else if (exts.some((ext) => e.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

const tsFiles = ROOTS.flatMap((r) => walk(r, ['.ts', '.tsx']));
let totalTsLines = 0;
let totalUseStates = 0;
let overLineBudget = 0;
let excessLines = 0;
let overStateBudget = 0;
let excessStates = 0;
let unsafeEscapes = 0;

for (const f of tsFiles) {
  const src = fs.readFileSync(f, 'utf8');
  const lines = src.split('\n').length;
  const states = countUseStateCalls(src);
  totalTsLines += lines;
  totalUseStates += states;
  if (lines > DEFAULT_LIMITS.lines) {
    overLineBudget += 1;
    excessLines += lines - DEFAULT_LIMITS.lines;
  }
  if (states > DEFAULT_LIMITS.useStates) {
    overStateBudget += 1;
    excessStates += states - DEFAULT_LIMITS.useStates;
  }
  unsafeEscapes += (src.match(/\bas\s+any\b|:\s*any\b|@ts-ignore|@ts-expect-error|eslint-disable/g) || []).length;
}

let cloneSummary = 'n/a';
try {
  const raw = execFileSync(
    'npx',
    ['jscpd', '--config', '.jscpd.json', '--silent', 'shared', 'client/src', 'server/src'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const m = raw.match(/Found (\d+) exact clones with (\d+)\(([\d.]+%)\) duplicated lines/);
  if (m) cloneSummary = `${m[1]} clones / ${m[2]} lines (${m[3]})`;
} catch (err) {
  const out = String(err.stdout || err.stderr || '');
  const m = out.match(/Found (\d+) exact clones with (\d+)\(([\d.]+%)\) duplicated lines/);
  if (m) cloneSummary = `${m[1]} clones / ${m[2]} lines (${m[3]})`;
}

const budgetCount = fs.existsSync('.code-budget.json')
  ? Object.keys(JSON.parse(fs.readFileSync('.code-budget.json', 'utf8'))).length
  : 0;

const report = {
  tsFiles: tsFiles.length,
  totalTsLines,
  totalUseStates,
  overLineBudget,
  excessLines,
  overStateBudget,
  excessStates,
  trackedLegacyFiles: budgetCount,
  unsafeEscapes,
  clones: cloneSummary,
};

console.log(JSON.stringify(report, null, 2));
