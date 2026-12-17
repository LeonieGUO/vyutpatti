#!/usr/bin/env node
/**
 * Download complete pre-built Tangut dictionary databases for Vyutpatti
 * directly from GitHub Releases (`dict-data-v1`) into `~/.vyutpatti-dictionaries/`.
 *
 * Usage:
 *   npm run download-dicts
 *   npm run download-dicts -- --text-only
 *   npm run download-dicts -- --force
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

const RAW_BASE_URL =
  process.env.VYUTPATTI_DICT_RELEASE_URL ||
  'https://github.com/LeonieGUO/vyutpatti/releases/download/dict-data-v1';
const MIRROR_PREFIX = (process.env.VYUTPATTI_GITHUB_MIRROR || '').trim().replace(/\/+$/, '');
const DEFAULT_BASE_URL = MIRROR_PREFIX ? `${MIRROR_PREFIX}/${RAW_BASE_URL}` : RAW_BASE_URL;

const ASSETS = [
  {
    id: 'text_db',
    assetName: 'tangut_dict_text.sqlite.gz',
    targetFile: 'tangut_dict_text.sqlite',
    gzipped: true,
    required: true,
    label: 'Han Xiaomang + Li Fanwen OCR text, radicals & 22,714 pre-glossed examples (~38 MB gz)',
  },
  {
    id: 'li_pages',
    assetName: 'li_fanwen_pages.sqlite',
    targetFile: 'li_fanwen_pages.sqlite',
    gzipped: false,
    required: false,
    label: 'Li Fanwen Jianming Xia-Han Zidian original scanned pages (730 pages, ~137 MB)',
  },
  {
    id: 'han_pages',
    assetName: 'han_xiaomang_pages.sqlite',
    targetFile: 'han_xiaomang_pages.sqlite',
    gzipped: false,
    required: false,
    label: 'Han Xiaomang Xixiawen Cidian original scanned pages (4,872 pages, ~388 MB)',
  },
];

const args = process.argv.slice(2);
const textOnly = args.includes('--text-only');
const force = args.includes('--force');
const dirIdx = args.indexOf('--dir');
const targetDir =
  dirIdx >= 0 && args[dirIdx + 1]
    ? path.resolve(args[dirIdx + 1])
    : path.join(os.homedir(), '.vyutpatti-dictionaries');

fs.mkdirSync(targetDir, { recursive: true });

console.log(`📚 Vyutpatti Tangut Dictionary Pack Installer`);
console.log(`   Source : ${DEFAULT_BASE_URL}`);
console.log(`   Target : ${targetDir}`);
console.log(`   Mode   : ${textOnly ? 'text-only (fast)' : 'full (text + all original scanned pages)'}\n`);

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
    headers: { 'User-Agent': 'Vyutpatti-DictInstaller/1.46' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} while downloading ${url}`);
  }

  const total = Number(res.headers.get('content-length') || 0);
  let received = 0;
  let lastPrint = 0;
  const reader = res.body.getReader();
  const stream = new Readable({
    async read() {
      try {
        const { done, value } = await reader.read();
        if (done) {
          this.push(null);
          return;
        }
        received += value.byteLength;
        const now = Date.now();
        if (now - lastPrint > 250 || (total > 0 && received >= total)) {
          lastPrint = now;
          const mb = (received / (1024 * 1024)).toFixed(1);
          const pct = total > 0 ? `${Math.round((received / total) * 100)}%` : `${mb} MB`;
          process.stdout.write(`\r  Progress: ${mb} MB${total > 0 ? ` / ${(total / (1024 * 1024)).toFixed(1)} MB (${pct})` : ''}   `);
        }
        this.push(Buffer.from(value));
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
  const list = textOnly ? ASSETS.filter((a) => a.required) : ASSETS;
  for (const asset of list) {
    await downloadAsset(asset);
  }
  console.log('🎉 All Tangut dictionary databases are ready! Launch Vyutpatti with `npm start`.');
}

main().catch((err) => {
  console.error('\n❌ Dictionary download failed:', err.message || err);
  process.exit(1);
});
