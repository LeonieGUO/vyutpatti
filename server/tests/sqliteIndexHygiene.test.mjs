import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  closeCorpusStore,
  pruneStaleSqliteIndexFiles,
  queryCorpusFromStore,
} from '../dist/corpusStore.js';

test('temp gloss_cache.json keeps SQLite index inside its own temp dir without leaking into vyutpatti-sqlite-index', () => {
  const sharedDir = path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
  const beforeFiles = new Set(fs.existsSync(sharedDir) ? fs.readdirSync(sharedDir) : []);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-hygiene-test-'));
  try {
    const jsonPath = path.join(tmpDir, 'gloss_cache.json');
    fs.writeFileSync(
      jsonPath,
      JSON.stringify({
        'tangut:hygiene1': {
          key: 'tangut:hygiene1',
          lang: 'tangut',
          status: 'verified',
          sourceDoc: 'Hygiene Test',
          textSnippet: '𗼇𘂜',
          markdown: '```gloss\n\\ex 𗼇𘂜\n\\gla 𗼇𘂜\n\\glb mi².rza̱r¹\n\\glc 番漢\n\\ft 番漢\n```',
          sentences: [],
          detectedScript: 'tangut',
          updatedAt: '2026-12-29T20:00:00.000Z',
        },
      }),
      'utf-8',
    );

    const res = queryCorpusFromStore(jsonPath, { lang: 'tangut' });
    assert.equal(res.totalEntries, 1);
    assert.ok(
      fs.existsSync(path.join(tmpDir, '.vyutpatti_corpus_index.sqlite')),
      'temp corpus index should be co-located inside tmpDir',
    );

    closeCorpusStore();
    const afterFiles = fs.existsSync(sharedDir) ? fs.readdirSync(sharedDir) : [];
    const leaked = afterFiles.filter((f) => f.startsWith('corpus_') && !beforeFiles.has(f));
    assert.deepEqual(leaked, [], `must not leak corpus_*.sqlite files into ${sharedDir}`);
  } finally {
    closeCorpusStore();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('pruneStaleSqliteIndexFiles removes old corpus index and WAL/SHM sidecars while keeping active & recent files', () => {
  const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-prune-test-'));
  try {
    const keep = path.join(scratchDir, 'corpus_active1234567890.sqlite');
    const recent = path.join(scratchDir, 'corpus_recent12345678.sqlite');
    const stale = path.join(scratchDir, 'corpus_stale123456789.sqlite');
    const unrelated = path.join(scratchDir, 'other_file.sqlite');

    for (const p of [keep, recent, stale, `${stale}-wal`, `${stale}-shm`, unrelated]) {
      fs.writeFileSync(p, 'dummy');
    }

    const oldDate = new Date(Date.now() - 2 * 60 * 60 * 1000);
    for (const p of [stale, `${stale}-wal`, `${stale}-shm`]) {
      fs.utimesSync(p, oldDate, oldDate);
    }

    const removed = pruneStaleSqliteIndexFiles(keep, {
      baseDir: scratchDir,
      prefix: 'corpus_',
      suffix: '.sqlite',
      maxAgeMs: 10 * 60 * 1000,
    });

    assert.equal(removed, 1);
    assert.ok(fs.existsSync(keep), 'active keepPath must remain');
    assert.ok(fs.existsSync(recent), 'recent file must remain');
    assert.ok(fs.existsSync(unrelated), 'unrelated file must remain');
    assert.ok(!fs.existsSync(stale), 'stale sqlite must be removed');
    assert.ok(!fs.existsSync(`${stale}-wal`), 'stale wal must be removed');
    assert.ok(!fs.existsSync(`${stale}-shm`), 'stale shm must be removed');
  } finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  }
});
