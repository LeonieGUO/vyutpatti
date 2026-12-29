#!/usr/bin/env node
/**
 * Packages Vyutpatti's original open-licensed scholarly datasets (strictly excluding
 * copyrighted dictionary scans and third-party restricted texts) into a versioned
 * Zenodo Dataset release archive with SHA-256 checksums and metadata.
 *
 * Usage:
 *   npm run export-dataset-bundle
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const OPEN_DATASET_FILES = [
  'docs/webdata/tangut_buddhist_lexicon.json',
  'docs/webdata/tangut_verb_dictionary.json',
  'docs/webdata/juyongguan_corpus.json',
  'docs/webdata/project_stats.json',
  'DATA_CITATION.md',
  'THIRD_PARTY_LICENSES.md',
  'CITATION.cff',
  '.zenodo.datasets.json',
];

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const stats = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'docs', 'webdata', 'project_stats.json'), 'utf8'),
  );
  const ver = pkg.version || '1.0.0';

  const outRoot = path.join(REPO_ROOT, 'dist-datasets');
  const stageDir = path.join(outRoot, `vyutpatti-tangut-datasets-v${ver}`);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const checksumLines = [];
  const manifestFiles = [];

  for (const rel of OPEN_DATASET_FILES) {
    const src = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(src)) {
      throw new Error(`Required dataset bundle file missing: ${rel}`);
    }
    const base = path.basename(rel);
    const dst = path.join(stageDir, base);
    fs.copyFileSync(src, dst);
    const hash = sha256File(dst);
    const bytes = fs.statSync(dst).size;
    checksumLines.push(`${hash}  ${base}`);
    manifestFiles.push({ file: base, source: rel, bytes, sha256: hash });
  }

  const bundleManifest = {
    name: 'vyutpatti-tangut-datasets',
    version: ver,
    generatedAt: new Date().toISOString(),
    softwareDoi: '10.5281/zenodo.25386035',
    datasetVersions: stats.versions || {},
    counts: {
      buddhistEntries: stats.counts?.buddhistEntries || 0,
      verbEntries: stats.counts?.verbEntries || 0,
      juyongguanGlossEntries: stats.counts?.juyongguanGlossEntries || 0,
      juyongguanParallelEntries: stats.counts?.juyongguanParallelEntries || 0,
    },
    files: manifestFiles,
  };
  fs.writeFileSync(
    path.join(stageDir, 'dataset_manifest.json'),
    JSON.stringify(bundleManifest, null, 2) + '\n',
    'utf8',
  );
  fs.writeFileSync(path.join(stageDir, 'SHA256SUMS.txt'), checksumLines.join('\n') + '\n', 'utf8');

  const archivePath = path.join(outRoot, `vyutpatti-tangut-datasets-v${ver}.tar.gz`);
  execFileSync('tar', ['-czf', archivePath, '-C', outRoot, path.basename(stageDir)], {
    stdio: 'inherit',
  });
  const archiveHash = sha256File(archivePath);
  const archiveMb = (fs.statSync(archivePath).size / (1024 * 1024)).toFixed(2);
  console.log(`✅ Exported Zenodo dataset archive: ${path.relative(REPO_ROOT, archivePath)} (${archiveMb} MB)`);
  console.log(`   SHA-256: ${archiveHash}`);
}

main();
