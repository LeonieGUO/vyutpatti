#!/usr/bin/env node
/**
 * Downloads pre-sharded online lexicon lookup & pre-gloss shards
 * (`dict_shards/` + `pregloss_shards/`, ~71 MB uncompressed / ~22 MB gzipped)
 * from GitHub Release `webdata-shards-v1` into `docs/webdata/`.
 *
 * Offloading these 270+ shard files to GitHub Releases keeps the Git repository
 * lightweight while allowing CI, GitHub Pages deployment, and local web testing
 * to assemble the complete `docs/webdata/` tree on demand.
 *
 * Usage:
 *   npm run download-webdata
 *   npm run download-webdata -- --force
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const WEBDATA_DIR = path.join(REPO_ROOT, 'docs', 'webdata');

const DEFAULT_URL =
  process.env.VYUTPATTI_WEBDATA_SHARDS_URL ||
  'https://github.com/LeonieGUO/vyutpatti/releases/download/webdata-shards-v1/webdata-shards-v1.tar.gz';

const force = process.argv.includes('--force');

function countJson(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir).filter((f) => !f.startsWith('.') && f.endsWith('.json')).length;
}

async function main() {
  const dictCount = countJson(path.join(WEBDATA_DIR, 'dict_shards'));
  const preglossCount = countJson(path.join(WEBDATA_DIR, 'pregloss_shards'));

  if (!force && dictCount >= 128 && preglossCount >= 256) {
    console.log(
      `✓ Webdata shards already present (${dictCount} dict_shards, ${preglossCount} pregloss_shards).`,
    );
    return;
  }

  console.log(`⬇ Downloading webdata shards pack from ${DEFAULT_URL}…`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-shards-'));
  const tarPath = path.join(tmpDir, 'webdata-shards-v1.tar.gz');

  try {
    const res = await fetch(DEFAULT_URL, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Vyutpatti-WebdataInstaller/1.55' },
    });
    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status} while downloading ${DEFAULT_URL}`);
    }
    const reader = res.body.getReader();
    const stream = new Readable({
      async read() {
        try {
          const { done, value } = await reader.read();
          if (done) {
            this.push(null);
            return;
          }
          this.push(Buffer.from(value));
        } catch (err) {
          this.destroy(err instanceof Error ? err : new Error(String(err)));
        }
      },
    });
    await pipeline(stream, fs.createWriteStream(tarPath));

    fs.mkdirSync(WEBDATA_DIR, { recursive: true });
    execFileSync('tar', ['-xzf', tarPath, '-C', WEBDATA_DIR], { stdio: 'inherit' });

    const newDict = countJson(path.join(WEBDATA_DIR, 'dict_shards'));
    const newPregloss = countJson(path.join(WEBDATA_DIR, 'pregloss_shards'));
    console.log(
      `✅ Extracted webdata shards into docs/webdata/ (${newDict} dict_shards, ${newPregloss} pregloss_shards).`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('❌ Failed to download webdata shards:', err instanceof Error ? err.message : err);
  process.exit(1);
});
