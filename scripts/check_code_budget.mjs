#!/usr/bin/env node
/**
 * Vyutpatti Ratchet Code-Budget Guardrail
 *
 * Enforces lean, strongly typed TypeScript modules without a big-bang rewrite:
 * - New files MUST stay within LIMITS (<= 350 lines, <= 5 useState calls, 0 unsafe type escapes).
 * - Legacy files that exceed LIMITS are recorded in `.code-budget.json` and may ONLY shrink.
 * - Run `npm run health:ratchet` after refactoring to lock lower ceilings permanently.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_LIMITS = {
  lines: 350,
  useStates: 5,
  unsafeEscapes: 0,
};

const ROOTS = ['client/src', 'server/src', 'shared'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-static', 'generated']);
const UNSAFE_ESCAPE_RE = /\bas\s+any\b|:\s*any\b|@ts-ignore|@ts-expect-error|eslint-disable/g;

export function countUseStateCalls(source) {
  return (source.match(/\buseState\s*(?:<[^>]*>)?\s*\(/g) || []).length;
}

export function countUnsafeEscapes(source) {
  return (source.match(UNSAFE_ESCAPE_RE) || []).length;
}

export function measureSource(source) {
  return {
    lines: source.split('\n').length,
    useStates: countUseStateCalls(source),
    unsafeEscapes: countUnsafeEscapes(source),
  };
}

export function evaluateBudget(measurements, existingBudget, limits = DEFAULT_LIMITS) {
  const violations = [];
  const nextBudget = {};
  const maxEscapesDefault = limits.unsafeEscapes ?? 0;

  for (const [file, metrics] of Object.entries(measurements).sort(([a], [b]) => a.localeCompare(b))) {
    const prev = existingBudget[file];
    const maxLines = prev ? Math.max(limits.lines, prev.lines) : limits.lines;
    const maxStates = prev ? Math.max(limits.useStates, prev.useStates) : limits.useStates;
    const maxEscapes = prev ? Math.max(maxEscapesDefault, prev.unsafeEscapes ?? 0) : maxEscapesDefault;
    const escapes = metrics.unsafeEscapes ?? 0;

    if (metrics.lines > maxLines || metrics.useStates > maxStates || escapes > maxEscapes) {
      violations.push({
        file,
        lines: metrics.lines,
        maxLines,
        useStates: metrics.useStates,
        maxStates,
        unsafeEscapes: escapes,
        maxEscapes,
      });
    }

    if (metrics.lines > limits.lines || metrics.useStates > limits.useStates || escapes > maxEscapesDefault) {
      const entry = {
        lines: Math.min(metrics.lines, maxLines),
        useStates: Math.min(metrics.useStates, maxStates),
      };
      const clampedEscapes = Math.min(escapes, maxEscapes);
      if (clampedEscapes > 0) entry.unsafeEscapes = clampedEscapes;
      nextBudget[file] = entry;
    }
  }

  return { violations, nextBudget };
}

function walkTsFiles(rootDir, baseDir, acc = []) {
  const absDir = path.join(baseDir, rootDir);
  if (!fs.existsSync(absDir)) return acc;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const relPath = path.posix.join(rootDir.split(path.sep).join('/'), entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkTsFiles(relPath, baseDir, acc);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      acc.push(relPath);
    }
  }
  return acc;
}

function runCli() {
  const cwd = process.cwd();
  const budgetPath = path.join(cwd, '.code-budget.json');
  const init = process.argv.includes('--init');
  const ratchet = process.argv.includes('--ratchet');

  const files = ROOTS.flatMap((root) => walkTsFiles(root, cwd)).sort();
  const measurements = {};
  for (const file of files) {
    measurements[file] = measureSource(fs.readFileSync(path.join(cwd, file), 'utf8'));
  }

  const existingBudget = fs.existsSync(budgetPath)
    ? JSON.parse(fs.readFileSync(budgetPath, 'utf8'))
    : {};

  if (init) {
    const fresh = {};
    for (const [file, m] of Object.entries(measurements)) {
      if (
        m.lines > DEFAULT_LIMITS.lines ||
        m.useStates > DEFAULT_LIMITS.useStates ||
        m.unsafeEscapes > DEFAULT_LIMITS.unsafeEscapes
      ) {
        const entry = { lines: m.lines, useStates: m.useStates };
        if (m.unsafeEscapes > 0) entry.unsafeEscapes = m.unsafeEscapes;
        fresh[file] = entry;
      }
    }
    fs.writeFileSync(budgetPath, JSON.stringify(fresh, null, 2) + '\n', 'utf8');
    console.log(
      `Initialized .code-budget.json (${Object.keys(fresh).length} legacy files tracked; new files <= ${DEFAULT_LIMITS.lines} lines, <= ${DEFAULT_LIMITS.useStates} useState, 0 unsafe escapes).`,
    );
    return;
  }

  const { violations, nextBudget } = evaluateBudget(measurements, existingBudget, DEFAULT_LIMITS);

  if (violations.length > 0) {
    console.error('❌ Code-Budget Ratchet Violations:');
    for (const v of violations) {
      console.error(
        `  - ${v.file}: lines ${v.lines}/${v.maxLines}, useState ${v.useStates}/${v.maxStates}, unsafeEscapes ${v.unsafeEscapes}/${v.maxEscapes}`,
      );
    }
    process.exit(1);
  }

  if (ratchet) {
    const prevCount = Object.keys(existingBudget).length;
    const nextCount = Object.keys(nextBudget).length;
    fs.writeFileSync(budgetPath, JSON.stringify(nextBudget, null, 2) + '\n', 'utf8');
    console.log(`🔒 Ratcheted .code-budget.json: ${prevCount} → ${nextCount} tracked legacy files.`);
    return;
  }

  let ratchetSavings = 0;
  for (const [file, prev] of Object.entries(existingBudget)) {
    const curr = measurements[file];
    if (!curr) ratchetSavings += prev.lines;
    else if (curr.lines < prev.lines) ratchetSavings += prev.lines - curr.lines;
  }
  const tip =
    ratchetSavings > 0
      ? ` (${ratchetSavings} lines reduced below ceiling — run \`npm run health:ratchet\` to lock!)`
      : '';
  console.log(
    `✅ Code-Budget passed (${files.length} TS/TSX files scanned, ${Object.keys(existingBudget).length} legacy files under ratchet)${tip}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli();
}
