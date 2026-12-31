#!/usr/bin/env node
/**
 * Download the pre-built Tangut dictionary text index database for Vyutpatti
 * directly from GitHub Releases (`dict-data-v1`) into `~/.vyutpatti-dictionaries/`.
 *
 * Copyright & Scan Pack Policy:
 *   Scanned dictionary page databases (`han_xiaomang_pages.sqlite` and
 *   `li_fanwen_pages.sqlite`) are NOT distributed by Vyutpatti. Users who own
 *   legally acquired copies may supply/import their own local SQLite scan packs
 *   into `~/.vyutpatti-dictionaries/` (or via Settings -> Storage).
 *
 * Usage:
 *   npm run download-dicts
 *   npm run download-dicts -- --force
 */
import crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

const OFFICIAL_BASE_URL =
  'https://github.com/LeonieGUO/vyutpatti/releases/download/dict-data-v1';
const RAW_BASE_URL = process.env.VYUTPATTI_DICT_RELEASE_URL || OFFICIAL_BASE_URL;
const MIRROR_PREFIX = (process.env.VYUTPATTI_GITHUB_MIRROR || '').trim().replace(/\/+$/, '');
const DEFAULT_BASE_URL = MIRROR_PREFIX ? `${MIRROR_PREFIX}/${RAW_BASE_URL}` : RAW_BASE_URL;

const ASSETS = [
  {
    id: 'text_db',
    assetName: 'tangut_dict_text.sqlite.gz',
    targetFile: 'tangut_dict_text.sqlite',
    sha256:
      (process.env.VYUTPATTI_DICT_SHA256 || '').trim().toLowerCase() ||
      (RAW_BASE_URL === OFFICIAL_BASE_URL
        ? 'bd200f05642826ce33289c7ac6ce3f30a53e42238a5a026c8f94da7dcf340f72'
        : ''),
    gzipped: true,
    required: true,
    label: 'Structured Tangut lexicon text index, radicals & automated pre-gloss drafts (~38 MB gz)',
  },
];

const args = process.argv.slice(2);
const force = args.includes('--force');
const dirIdx = args.indexOf('--dir');
const targetDir =
  dirIdx >= 0 && args[dirIdx + 1]
    ? path.resolve(args[dirIdx + 1])
    : path.join(os.homedir(), '.vyutpatti-dictionaries');

fs.mkdirSync(targetDir, { recursive: true });

console.log(`📚 Vyutpatti Tangut Dictionary Text Index Installer`);
console.log(`   Source : ${DEFAULT_BASE_URL}`);
console.log(`   Target : ${targetDir}`);
console.log(`   Scans  : User-supplied / local import only (not distributed via GitHub Releases)\n`);

async function downloadAsset(asset) {
  const finalPath = path.join(targetDir, asset.targetFile);
  if (!force && fs.existsSync(finalPath) && fs.statSync(finalPath).size > 1024 * 1024) {
    console.log(`✓ Already installed: ${asset.targetFile}`);
    return;
  }

  const url = `${DEFAULT_BASE_URL.replace(/\/+$/, '')}/${asset.assetName}`;
  const tmpPath = `${finalPath}.download.${process.pid}.tmp`;
  console.log(`⬇ Downloading ${asset.assetName}\n  ${asset.label}`);

  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'Vyutpatti-DictInstaller/1.55' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} while downloading ${url}`);
  }

  const total = Number(res.headers.get('content-length') || 0);
  let received = 0;
  let lastPrint = 0;
  const hasher = crypto.createHash('sha256');
  const reader = res.body.getReader();
  const stream = new Readable({
    async read() {
      try {
        const { done, value } = await reader.read();
        if (done) {
          this.push(null);
          return;
        }
        const buf = Buffer.from(value);
        hasher.update(buf);
        received += buf.byteLength;
        const now = Date.now();
        if (now - lastPrint > 250 || (total > 0 && received >= total)) {
          lastPrint = now;
          const mb = (received / (1024 * 1024)).toFixed(1);
          const pct = total > 0 ? `${Math.round((received / total) * 100)}%` : `${mb} MB`;
          process.stdout.write(`\r  Progress: ${mb} MB${total > 0 ? ` / ${(total / (1024 * 1024)).toFixed(1)} MB (${pct})` : ''}   `);
        }
        this.push(buf);
      } catch (err) {
        this.destroy(err instanceof Error ? err : new Error(String(err)));
      }
    },
  });

  try {
    const out = fs.createWriteStream(tmpPath);
    if (asset.gzipped) {
      await pipeline(stream, createGunzip(), out);
    } else {
      await pipeline(stream, out);
    }
    const actualSha256 = hasher.digest('hex').toLowerCase();
    if (asset.sha256 && actualSha256 !== asset.sha256) {
      throw new Error(
        `SHA-256 mismatch for ${asset.assetName} (expected ${asset.sha256}, got ${actualSha256}).`,
      );
    }
    fs.renameSync(tmpPath, finalPath);
    const finalMb = (fs.statSync(finalPath).size / (1024 * 1024)).toFixed(1);
    console.log(`\n✓ Installed ${asset.targetFile} (${finalMb} MB)\n`);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw err;
  }
}

async function main() {
  for (const asset of ASSETS) {
    await downloadAsset(asset);
  }
  console.log('🎉 Tangut dictionary text index is ready! Launch Vyutpatti with `npm start`.');
  console.log('ℹ️  Optional scanned pages: place or import your own local `han_xiaomang_pages.sqlite` / `li_fanwen_pages.sqlite` via Settings -> Storage.');
}

main().catch((err) => {
  console.error('\n❌ Dictionary download failed:', err.message || err);
  process.exit(1);
});
