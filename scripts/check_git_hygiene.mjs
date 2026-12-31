#!/usr/bin/env node
/**
 * Automated Git & Repository Hygiene Guard (`npm run health:git`).
 *
 * Enforces:
 * 1. No personal consumer email (`@gmail.com`, `@qq.com`, `@163.com`, `@yahoo.com`) or
 *    local machine hostname (`@*.fritz.box`, `@*.local`) in git config or recent commits.
 * 2. Offloaded shard directories (`docs/webdata/dict_shards/`, `docs/webdata/pregloss_shards/`)
 *    and raw multi-megabyte `.ttf` fonts are never accidentally re-committed into git.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DISALLOWED_EMAIL_RE =
  /@(?:gmail\.com|googlemail\.com|qq\.com|163\.com|126\.com|yahoo\.com|hotmail\.com|outlook\.com|icloud\.com|[^>\s]+\.fritz\.box|[^>\s]+\.local)$/i;

const FORBIDDEN_TRACKED_PREFIXES = [
  'docs/webdata/dict_shards/',
  'docs/webdata/pregloss_shards/',
];

const MAX_TRACKED_TTF_BYTES = 2 * 1024 * 1024; // 2 MB cap for raw TTF; use WOFF2 instead

function runGit(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    return null;
  }
}

function main() {
  const errors = [];

  // 1. Check local git config email (skip in detached CI environments without local config)
  const localEmail = runGit(['config', '--local', 'user.email']);
  if (localEmail && DISALLOWED_EMAIL_RE.test(localEmail)) {
    errors.push(
      `Local git user.email ("${localEmail}") violates privacy hygiene — use a GitHub noreply or public academic address.`,
    );
  }

  // 2. Check recent commits on HEAD (up to 30 commits, works cleanly on shallow CI clones)
  // Note: GitHub-synthesized PR merge commits (`committer=noreply@github.com`, subject `Merge ...`)
  // reflect the GitHub account's "Keep my email addresses private" setting rather than local git config;
  // warn loudly on those instead of failing PR CI, while strictly failing all regular commits.
  const warnings = [];
  const logOut = runGit(['log', '-n', '30', '--format=%h|%ae|%ce|%s']);
  if (logOut) {
    for (const line of logOut.split('\n')) {
      if (!line.trim()) continue;
      const [sha, ae, ce, ...subjParts] = line.split('|');
      const subject = subjParts.join('|');
      const isGithubSyntheticMerge =
        ce === 'noreply@github.com' && /^Merge (?:pull request |[0-9a-f]+ into )/i.test(subject);
      if (ae && DISALLOWED_EMAIL_RE.test(ae)) {
        if (isGithubSyntheticMerge) {
          warnings.push(
            `GitHub-synthesized merge commit ${sha} uses "${ae}" — enable "Keep my email addresses private" at https://github.com/settings/emails`,
          );
        } else {
          errors.push(`Commit ${sha} has disallowed author email: ${ae}`);
        }
      }
      if (ce && DISALLOWED_EMAIL_RE.test(ce)) {
        // When GitHub rebase-merges a PR whose commit author is already a safe noreply address,
        // GitHub stamps the account's primary email as committer until "Keep my email addresses private" is enabled.
        if (ae && /@users\.noreply\.github\.com$/i.test(ae)) {
          warnings.push(
            `GitHub-rebased commit ${sha} has safe author (${ae}) but committer "${ce}" — enable "Keep my email addresses private" at https://github.com/settings/emails`,
          );
        } else {
          errors.push(`Commit ${sha} has disallowed committer email: ${ce}`);
        }
      }
    }
  }

  // 3. Check tracked files for offloaded shards or oversized raw TTF fonts
  const trackedOut = runGit(['ls-files']);
  if (trackedOut) {
    for (const rel of trackedOut.split('\n')) {
      if (!rel) continue;
      for (const prefix of FORBIDDEN_TRACKED_PREFIXES) {
        if (rel.startsWith(prefix)) {
          errors.push(`Offloaded shard must not be tracked in git: ${rel}`);
        }
      }
      if (rel.toLowerCase().endsWith('.ttf')) {
        const full = path.join(ROOT, rel);
        if (fs.existsSync(full)) {
          const size = fs.statSync(full).size;
          if (size > MAX_TRACKED_TTF_BYTES) {
            errors.push(
              `Oversized raw TTF tracked in git (${(size / 1024 / 1024).toFixed(1)} MB): ${rel} (use WOFF2 instead)`,
            );
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error('❌ Git & repository hygiene failed:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  if (warnings.length > 0) {
    for (const w of warnings) console.warn(`⚠️  ${w}`);
  }
  console.log('✅ Git & repository hygiene passed (safe author emails, 0 tracked offloaded shards, 0 oversized TTFs)');
}

main();
