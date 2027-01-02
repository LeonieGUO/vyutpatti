import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { restoreMirrorToLibrary, syncLibraryToMirror } from '../../scripts/backup_library_github.mjs';

function mkTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('syncLibraryToMirror excludes secrets/binaries, shards gloss_cache, and restores losslessly', () => {
  const src = mkTempDir('vy-bak-src-');
  const mirror = mkTempDir('vy-bak-mir-');
  const restored = mkTempDir('vy-bak-res-');

  try {
    // Populate synthetic library
    fs.mkdirSync(path.join(src, 'documents', 'doc-a'), { recursive: true });
    fs.mkdirSync(path.join(src, '_backups'), { recursive: true });
    fs.mkdirSync(path.join(src, 'manuscript_plates'), { recursive: true });

    fs.writeFileSync(path.join(src, 'settings.json'), JSON.stringify({ apiKey: 'AIzaSyFakeKey000000000000000000000000000' }));
    fs.writeFileSync(path.join(src, 'documents', 'doc-a', 'doc.json'), JSON.stringify({ id: 'doc-a', paragraphs: [] }));
    fs.writeFileSync(path.join(src, 'documents', 'doc-a', 'source.pdf'), Buffer.from('%PDF-1.4 fake binary'));
    fs.writeFileSync(path.join(src, 'tangut_dict_text.sqlite'), Buffer.from('SQLite format 3\0'));
    fs.writeFileSync(path.join(src, '_backups', 'old.json'), '{}');
    fs.writeFileSync(path.join(src, 'manuscript_plates', 'p1.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const glossCache = {};
    for (let i = 0; i < 40; i += 1) {
      glossCache[`entry_${i}`] = { key: `entry_${i}`, text: `𗀀_${i}`, gloss: `gloss ${i}` };
    }
    fs.writeFileSync(path.join(src, 'gloss_cache.json'), JSON.stringify(glossCache, null, 2));

    const stats = syncLibraryToMirror(src, mirror);
    assert.equal(stats.glossEntriesCount, 40);
    assert.equal(fs.existsSync(path.join(mirror, 'settings.json')), false);
    assert.equal(fs.existsSync(path.join(mirror, 'documents', 'doc-a', 'source.pdf')), false);
    assert.equal(fs.existsSync(path.join(mirror, 'tangut_dict_text.sqlite')), false);
    assert.equal(fs.existsSync(path.join(mirror, '_backups')), false);
    assert.equal(fs.existsSync(path.join(mirror, 'manuscript_plates')), false);
    assert.equal(fs.existsSync(path.join(mirror, 'documents', 'doc-a', 'doc.json')), true);
    assert.equal(fs.existsSync(path.join(mirror, 'gloss_cache_shards', 'manifest.json')), true);
    assert.equal(fs.existsSync(path.join(mirror, 'restore.mjs')), true);

    // Lossless round-trip restore
    const res = restoreMirrorToLibrary(mirror, restored);
    assert.equal(res.glossEntriesRestored, 40);
    const restoredGloss = JSON.parse(fs.readFileSync(path.join(restored, 'gloss_cache.json'), 'utf8'));
    assert.deepEqual(restoredGloss, glossCache);
    assert.equal(fs.existsSync(path.join(restored, 'documents', 'doc-a', 'doc.json')), true);
  } finally {
    fs.rmSync(src, { recursive: true, force: true });
    fs.rmSync(mirror, { recursive: true, force: true });
    fs.rmSync(restored, { recursive: true, force: true });
  }
});

test('syncLibraryToMirror aborts if a secret token appears in any candidate text file', () => {
  const src = mkTempDir('vy-bak-sec-src-');
  const mirror = mkTempDir('vy-bak-sec-mir-');
  try {
    fs.writeFileSync(path.join(src, 'notes.md'), 'Leaked token: ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456');
    assert.throws(() => syncLibraryToMirror(src, mirror), /Secret pattern detected/i);
  } finally {
    fs.rmSync(src, { recursive: true, force: true });
    fs.rmSync(mirror, { recursive: true, force: true });
  }
});
