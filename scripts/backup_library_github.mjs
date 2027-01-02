#!/usr/bin/env node
/**
 * Privacy-Hardened Sharded GitHub Private Backup & Lossless Restore for Vyutpatti Libraries.
 *
 * Backs up ONLY text-based scholarly assets (doc.json, notes.json, grammar_kb.json, parallel editions,
 * ancient books, style guide, study time, glossaries, and 16-way sharded gloss_cache.json) to a
 * user-owned PRIVATE GitHub repository.
 *
 * Strictly excludes:
 *   - settings.json, .env*, *secret*, *credential*, *.pem, *.key (API keys & passwords)
 *   - _backups/, inbox/, manuscript_plates/, *.pdf, *.sqlite*, binary media
 *
 * Usage:
 *   npm run backup:github                                  # sync & push (reuses existing mirror remote)
 *   node scripts/backup_library_github.mjs --repo owner/name
 *   node scripts/backup_library_github.mjs --dry-run       # stage & scan without committing/pushing
 *   node scripts/backup_library_github.mjs --restore <dir> # restore library from local mirror
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const DEFAULT_MIRROR_DIR = path.join(os.homedir(), '.vyutpatti-library-backup');
const SHARD_COUNT = 16;
const MAX_FILE_BYTES = 40 * 1024 * 1024; // 40 MB safety cap (GitHub hard limit is 100 MB)

const ALLOWED_TEXT_EXTS = new Set(['.json', '.md', '.txt', '.tsv', '.csv', '.conllu']);
const SKIP_TOP_DIRS = new Set(['_backups', 'inbox', 'manuscript_plates', '.git', 'node_modules']);
const SKIP_FILENAMES = new Set(['settings.json', '.ds_store', '.env', 'vyutpatti_server.log']);
const RESERVED_MIRROR_FILES = new Set(['.git', '.gitignore', 'README.md', 'restore.mjs']);

const SECRET_RE =
  /(?:AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|hf_[A-Za-z0-9]{20,}|GOCSPX-[A-Za-z0-9_-]{15,}|ya29\.[0-9A-Za-z_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

export function resolveLocalDataDir(repoRoot = REPO_ROOT) {
  if (process.env.VYUTPATTI_DATA_DIR?.trim()) {
    return path.resolve(process.env.VYUTPATTI_DATA_DIR.trim());
  }
  const ptrPath = path.join(repoRoot, '.vyutpatti_data_dir.json');
  if (fs.existsSync(ptrPath)) {
    const ptr = JSON.parse(fs.readFileSync(ptrPath, 'utf8'));
    if (ptr?.dataDir && fs.existsSync(ptr.dataDir)) return path.resolve(ptr.dataDir);
  }
  return path.join(repoRoot, 'data');
}

function isExcludedName(name) {
  const lower = name.toLowerCase();
  if (SKIP_FILENAMES.has(lower)) return true;
  if (lower.startsWith('.env') || lower.includes('.tmp.')) return true;
  if (lower.includes('secret') || lower.includes('credential')) return true;
  if (lower.endsWith('.pem') || lower.endsWith('.key')) return true;
  return false;
}

function shardIndexForKey(key) {
  const hex = crypto.createHash('sha256').update(String(key)).digest('hex');
  return Number.parseInt(hex.slice(0, 2), 16) % SHARD_COUNT;
}

function writeTextAtomic(destPath, content) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmp = `${destPath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, destPath);
}

function copyIfChanged(srcPath, destPath) {
  const srcBuf = fs.readFileSync(srcPath);
  if (fs.existsSync(destPath)) {
    const dstBuf = fs.readFileSync(destPath);
    if (srcBuf.equals(dstBuf)) return false;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, srcBuf);
  return true;
}

function writeIfChanged(destPath, text) {
  const nextBuf = Buffer.from(text, 'utf8');
  if (fs.existsSync(destPath)) {
    const prevBuf = fs.readFileSync(destPath);
    if (prevBuf.equals(nextBuf)) return false;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, nextBuf);
  return true;
}

function buildStandaloneRestoreScript() {
  return `#!/usr/bin/env node
/**
 * Standalone lossless restore script for a Vyutpatti private library backup repository.
 * Usage: node restore.mjs <target-Vyutpatti-Library-dir>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const targetDir = process.argv[2];
if (!targetDir) {
  console.error('Usage: node restore.mjs <target-Vyutpatti-Library-dir>');
  process.exit(1);
}

const RESERVED = new Set(['.git', '.gitignore', 'README.md', 'restore.mjs', 'gloss_cache_shards']);
const absTarget = path.resolve(targetDir);
fs.mkdirSync(absTarget, { recursive: true });

let restoredFiles = 0;
function copyTree(srcDir, relBase = '') {
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!relBase && RESERVED.has(entry.name)) continue;
    const src = path.join(srcDir, entry.name);
    const dst = path.join(absTarget, relBase, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(dst, { recursive: true });
      copyTree(src, path.join(relBase, entry.name));
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
      restoredFiles += 1;
    }
  }
}

copyTree(__dirname);

const shardDir = path.join(__dirname, 'gloss_cache_shards');
const manifestPath = path.join(shardDir, 'manifest.json');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const merged = {};
  for (let i = 0; i < manifest.shardCount; i += 1) {
    const sf = path.join(shardDir, \`\${i.toString(16).padStart(2, '0')}.json\`);
    if (!fs.existsSync(sf)) continue;
    const chunk = JSON.parse(fs.readFileSync(sf, 'utf8'));
    for (const [k, v] of Object.entries(chunk)) merged[k] = v;
  }
  const sortedKeys = Object.keys(merged).sort();
  const keysHash = crypto.createHash('sha256').update(JSON.stringify(sortedKeys)).digest('hex');
  if (sortedKeys.length !== manifest.totalEntries || keysHash !== manifest.keysSha256) {
    throw new Error(\`gloss_cache shard integrity mismatch: expected \${manifest.totalEntries} entries, got \${sortedKeys.length}\`);
  }
  const ordered = {};
  for (const k of sortedKeys) ordered[k] = merged[k];
  const outPath = path.join(absTarget, 'gloss_cache.json');
  const tmpPath = \`\${outPath}.tmp.\${process.pid}.\${Date.now()}\`;
  fs.writeFileSync(tmpPath, JSON.stringify(ordered, null, 2), 'utf8');
  fs.renameSync(tmpPath, outPath);
  restoredFiles += 1;
  console.log(\`✓ Reassembled gloss_cache.json (\${sortedKeys.length} entries, SHA-256 verified)\`);
}
console.log(\`✓ Restored \${restoredFiles} files into \${absTarget}\`);
`;
}

function buildBackupRepoReadme() {
  return `# Vyutpatti Private Library Backup

Automated, zero-secret versioned text backup of a local Vyutpatti research library and knowledge base.

## What Is Included
- All text documents and annotations (\`documents/*/doc.json\`, \`notes.json\`, \`documents_index.json\`, \`folders.json\`, \`tags.json\`, \`standalone_notes.json\`)
- Knowledge base & linguistic assets (\`grammar_kb.json\`, \`tangut_grammar_kb.md\`, \`tangut_philology_knowledge_graph.json\`, \`parallel_editions.json\`, \`ancient_books.json\`, \`style_guide.json\`, \`study_time.json\`, glossaries, provenance overlays)
- \`gloss_cache.json\` deterministically split into 16 SHA-256 shards under \`gloss_cache_shards/\` with a verified \`manifest.json\`

## What Is Strictly Excluded
- \`settings.json\`, \`.env*\`, API keys, OAuth tokens, passwords, and private keys
- \`*.pdf\`, \`*.sqlite*\`, \`_backups/\`, \`inbox/\`, \`manuscript_plates/\`, and binary media

## Lossless Restore on a New Machine

\`\`\`bash
node restore.mjs /path/to/Vyutpatti-Library
\`\`\`
`;
}

/**
 * Syncs text library + knowledge base from `sourceDir` into `mirrorDir`,
 * sharding `gloss_cache.json`, enforcing size/secret gates, and pruning removed files.
 */
export function syncLibraryToMirror(sourceDir, mirrorDir) {
  const absSource = path.resolve(sourceDir);
  const absMirror = path.resolve(mirrorDir);
  if (!fs.existsSync(absSource)) {
    throw new Error(`Source library directory does not exist: ${absSource}`);
  }
  fs.mkdirSync(absMirror, { recursive: true });

  const expectedRelFiles = new Set();
  let scannedFiles = 0;
  let updatedFiles = 0;
  let totalBytes = 0;
  let maxFileBytes = 0;
  let maxFileRel = '';
  let glossEntriesCount = 0;
  const secretHits = [];

  // Static repo helper files
  const gitignoreText = `.DS_Store\n*.tmp.*\nsettings.json\n.env\n.env.*\n*.pdf\n*.sqlite\n*.sqlite-*\n*.pem\n*.key\n`;
  writeIfChanged(path.join(absMirror, '.gitignore'), gitignoreText);
  writeIfChanged(path.join(absMirror, 'README.md'), buildBackupRepoReadme());
  writeIfChanged(path.join(absMirror, 'restore.mjs'), buildStandaloneRestoreScript());

  function walkSource(dir, relPrefix = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const name = entry.name;
      if (!relPrefix && SKIP_TOP_DIRS.has(name)) continue;
      if (isExcludedName(name)) continue;
      const full = path.join(dir, name);
      const rel = relPrefix ? `${relPrefix}/${name}` : name;

      if (entry.isDirectory()) {
        walkSource(full, rel);
      } else if (entry.isFile()) {
        const ext = path.extname(name).toLowerCase();
        if (!ALLOWED_TEXT_EXTS.has(ext)) continue;

        if (rel === 'gloss_cache.json') {
          const rawGloss = fs.readFileSync(full, 'utf8');
          if (SECRET_RE.test(rawGloss)) {
            secretHits.push(rel);
            continue;
          }
          const parsed = JSON.parse(rawGloss);
          const buckets = Array.from({ length: SHARD_COUNT }, () => ({}));
          const sortedKeys = Object.keys(parsed || {}).sort();
          glossEntriesCount = sortedKeys.length;
          for (const k of sortedKeys) {
            buckets[shardIndexForKey(k)][k] = parsed[k];
          }
          const shardDir = path.join(absMirror, 'gloss_cache_shards');
          fs.mkdirSync(shardDir, { recursive: true });
          for (let i = 0; i < SHARD_COUNT; i += 1) {
            const shardName = `${i.toString(16).padStart(2, '0')}.json`;
            const shardRel = `gloss_cache_shards/${shardName}`;
            const shardPath = path.join(shardDir, shardName);
            const payload = JSON.stringify(buckets[i], null, 2);
            const bytes = Buffer.byteLength(payload, 'utf8');
            if (bytes > MAX_FILE_BYTES) {
              throw new Error(`Shard ${shardRel} exceeds ${(MAX_FILE_BYTES / 1024 / 1024).toFixed(0)} MB safety cap`);
            }
            if (writeIfChanged(shardPath, payload)) updatedFiles += 1;
            expectedRelFiles.add(shardRel);
            scannedFiles += 1;
            totalBytes += bytes;
            if (bytes > maxFileBytes) {
              maxFileBytes = bytes;
              maxFileRel = shardRel;
            }
          }
          const manifestRel = 'gloss_cache_shards/manifest.json';
          const keysSha256 = crypto.createHash('sha256').update(JSON.stringify(sortedKeys)).digest('hex');
          const manifestPayload = JSON.stringify(
            { shardCount: SHARD_COUNT, totalEntries: glossEntriesCount, keysSha256 },
            null,
            2,
          );
          if (writeIfChanged(path.join(shardDir, 'manifest.json'), manifestPayload)) updatedFiles += 1;
          expectedRelFiles.add(manifestRel);
          scannedFiles += 1;
          totalBytes += Buffer.byteLength(manifestPayload, 'utf8');
          continue;
        }

        const st = fs.statSync(full);
        if (st.size > MAX_FILE_BYTES) {
          throw new Error(
            `File ${rel} is ${(st.size / 1024 / 1024).toFixed(1)} MB (exceeds ${(MAX_FILE_BYTES / 1024 / 1024).toFixed(0)} MB safety cap)`,
          );
        }
        const text = fs.readFileSync(full, 'utf8');
        if (SECRET_RE.test(text)) {
          secretHits.push(rel);
          continue;
        }
        const dest = path.join(absMirror, rel);
        if (copyIfChanged(full, dest)) updatedFiles += 1;
        expectedRelFiles.add(rel);
        scannedFiles += 1;
        totalBytes += st.size;
        if (st.size > maxFileBytes) {
          maxFileBytes = st.size;
          maxFileRel = rel;
        }
      }
    }
  }

  walkSource(absSource);

  if (secretHits.length > 0) {
    throw new Error(`Secret pattern detected in candidate backup files — aborting: ${secretHits.join(', ')}`);
  }

  // Prune stale files removed from source library
  let prunedFiles = 0;
  function pruneMirror(dir, relPrefix = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!relPrefix && RESERVED_MIRROR_FILES.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        pruneMirror(full, rel);
        if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
      } else if (entry.isFile() && !expectedRelFiles.has(rel)) {
        fs.unlinkSync(full);
        prunedFiles += 1;
      }
    }
  }
  pruneMirror(absMirror);

  return {
    scannedFiles,
    updatedFiles,
    prunedFiles,
    totalBytes,
    maxFileBytes,
    maxFileRel,
    glossEntriesCount,
  };
}

/**
 * Restores a sharded mirror directory back into a target Vyutpatti-Library folder losslessly.
 */
export function restoreMirrorToLibrary(mirrorDir, targetDir) {
  const absMirror = path.resolve(mirrorDir);
  const absTarget = path.resolve(targetDir);
  fs.mkdirSync(absTarget, { recursive: true });
  let restoredFiles = 0;

  function copyTree(srcDir, relBase = '') {
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      if (!relBase && (RESERVED_MIRROR_FILES.has(entry.name) || entry.name === 'gloss_cache_shards')) {
        continue;
      }
      const src = path.join(srcDir, entry.name);
      const dst = path.join(absTarget, relBase, entry.name);
      if (entry.isDirectory()) {
        fs.mkdirSync(dst, { recursive: true });
        copyTree(src, path.join(relBase, entry.name));
      } else if (entry.isFile()) {
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
        restoredFiles += 1;
      }
    }
  }

  copyTree(absMirror);

  let glossEntriesRestored = 0;
  const shardDir = path.join(absMirror, 'gloss_cache_shards');
  const manifestPath = path.join(shardDir, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const merged = {};
    for (let i = 0; i < manifest.shardCount; i += 1) {
      const sf = path.join(shardDir, `${i.toString(16).padStart(2, '0')}.json`);
      if (!fs.existsSync(sf)) continue;
      const chunk = JSON.parse(fs.readFileSync(sf, 'utf8'));
      for (const [k, v] of Object.entries(chunk)) merged[k] = v;
    }
    const sortedKeys = Object.keys(merged).sort();
    const keysSha256 = crypto.createHash('sha256').update(JSON.stringify(sortedKeys)).digest('hex');
    if (sortedKeys.length !== manifest.totalEntries || keysSha256 !== manifest.keysSha256) {
      throw new Error('gloss_cache shard integrity verification failed');
    }
    const ordered = {};
    for (const k of sortedKeys) ordered[k] = merged[k];
    writeTextAtomic(path.join(absTarget, 'gloss_cache.json'), JSON.stringify(ordered, null, 2));
    glossEntriesRestored = sortedKeys.length;
    restoredFiles += 1;
  }

  return { restoredFiles, glossEntriesRestored };
}

function runCmd(bin, args, cwd) {
  return execFileSync(bin, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function parseRepoSlug(raw) {
  if (!raw) return '';
  const m = String(raw).trim().match(/(?:github\.com[:/])?([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/);
  return m ? m[1] : '';
}

function resolveBackupRepoSlug(cliRepo, mirrorDir, dataDir) {
  if (cliRepo) return parseRepoSlug(cliRepo);
  if (process.env.VYUTPATTI_BACKUP_REPO?.trim()) return parseRepoSlug(process.env.VYUTPATTI_BACKUP_REPO);
  if (fs.existsSync(path.join(mirrorDir, '.git'))) {
    try {
      const remoteUrl = runCmd('git', ['remote', 'get-url', 'origin'], mirrorDir);
      const slug = parseRepoSlug(remoteUrl);
      if (slug) return slug;
    } catch {
      // no origin configured yet
    }
  }
  const settingsPath = path.join(dataDir, 'settings.json');
  if (fs.existsSync(settingsPath)) {
    try {
      const s = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      const slug = parseRepoSlug(s?.githubMirrorUrl);
      if (slug) return slug;
    } catch {
      // ignore invalid settings.json
    }
  }
  return '';
}

function parseArgs(argv) {
  const opts = { repo: '', mirrorDir: DEFAULT_MIRROR_DIR, sourceDir: '', restoreDir: '', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--repo' && argv[i + 1]) opts.repo = argv[++i];
    else if (a === '--mirror' && argv[i + 1]) opts.mirrorDir = path.resolve(argv[++i]);
    else if (a === '--source' && argv[i + 1]) opts.sourceDir = path.resolve(argv[++i]);
    else if (a === '--restore' && argv[i + 1]) opts.restoreDir = path.resolve(argv[++i]);
    else if (a === '--dry-run') opts.dryRun = true;
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.restoreDir) {
    const res = restoreMirrorToLibrary(opts.mirrorDir, opts.restoreDir);
    console.log(
      `✅ Restored ${res.restoredFiles} files (gloss_cache entries: ${res.glossEntriesRestored}) into ${opts.restoreDir}`,
    );
    return;
  }

  const dataDir = opts.sourceDir || resolveLocalDataDir();
  const repoSlug = resolveBackupRepoSlug(opts.repo, opts.mirrorDir, dataDir);
  if (!opts.dryRun && !repoSlug) {
    console.error('❌ No target private GitHub repo configured. Pass --repo <owner/repo> or set VYUTPATTI_BACKUP_REPO.');
    process.exit(1);
  }

  // Mandatory privacy guard: refuse to ever push library data to a public GitHub repository
  if (!opts.dryRun) {
    const info = JSON.parse(runCmd('gh', ['repo', 'view', repoSlug, '--json', 'isPrivate,nameWithOwner'], REPO_ROOT));
    if (!info.isPrivate) {
      console.error(`❌ REFUSING TO PUSH: ${info.nameWithOwner} is PUBLIC. Library backups require a PRIVATE repo.`);
      process.exit(1);
    }
    console.log(`🔒 Verified target repository ${info.nameWithOwner} is PRIVATE.`);
  }

  // Initialize local mirror git repo if needed
  fs.mkdirSync(opts.mirrorDir, { recursive: true });
  if (!fs.existsSync(path.join(opts.mirrorDir, '.git'))) {
    runCmd('git', ['init', '-b', 'main'], opts.mirrorDir);
  }
  if (!opts.dryRun && repoSlug) {
    const remoteUrl = `https://github.com/${repoSlug}.git`;
    try {
      const cur = runCmd('git', ['remote', 'get-url', 'origin'], opts.mirrorDir);
      if (cur !== remoteUrl) runCmd('git', ['remote', 'set-url', 'origin', remoteUrl], opts.mirrorDir);
    } catch {
      runCmd('git', ['remote', 'add', 'origin', remoteUrl], opts.mirrorDir);
    }
    // Use safe GitHub noreply author email from gh account when available
    try {
      const ghUser = JSON.parse(runCmd('gh', ['api', 'user', '--jq', '{id,login}'], REPO_ROOT));
      if (ghUser?.id && ghUser?.login) {
        runCmd('git', ['config', '--local', 'user.name', ghUser.login], opts.mirrorDir);
        runCmd(
          'git',
          ['config', '--local', 'user.email', `${ghUser.id}+${ghUser.login}@users.noreply.github.com`],
          opts.mirrorDir,
        );
      }
    } catch {
      // fall back to existing git user config
    }
  }

  const stats = syncLibraryToMirror(dataDir, opts.mirrorDir);
  console.log(
    `📦 Synced ${stats.scannedFiles} text files (${(stats.totalBytes / 1024 / 1024).toFixed(1)} MB; max file ${(stats.maxFileBytes / 1024 / 1024).toFixed(2)} MB [${stats.maxFileRel}]; gloss_cache sharded: ${stats.glossEntriesCount} entries; updated: ${stats.updatedFiles}, pruned: ${stats.prunedFiles})`,
  );

  if (opts.dryRun) {
    console.log('✅ Dry-run complete (secret scan & size checks passed; nothing committed or pushed).');
    return;
  }

  runCmd('git', ['add', '-A'], opts.mirrorDir);
  const staged = runCmd('git', ['status', '--porcelain'], opts.mirrorDir);
  if (!staged) {
    console.log('✅ Backup is already up to date — no changes to push.');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  runCmd('git', ['commit', '-m', `backup: sync library (${stamp} UTC, ${stats.scannedFiles} files)`], opts.mirrorDir);
  runCmd('git', ['push', '-u', 'origin', 'main'], opts.mirrorDir);
  console.log(`✅ Pushed verified private backup to https://github.com/${repoSlug}`);
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main();
}
