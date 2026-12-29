import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getVerbOverlayPath,
  loadVerbPrivateOverlay,
  rebuildVerbPrivateOverlay,
  updateVerbOverlayEntry,
} from '../dist/verbProvenanceService.js';

test('verbProvenanceService indexes local docs, glosses & parallels for Stem A/B and preserves manual overrides', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-verb-overlay-'));
  const pubVerbPath = path.join(tmpDir, 'public_verbs.json');

  try {
    fs.writeFileSync(
      pubVerbPath,
      JSON.stringify({
        version: 'test',
        entries: [
          { a: '𘃡', b: '𗣬', curated: true, ex: { tangut: '𘃡', chinese: '做' } },
          { a: '𗓁', b: '𗔘', curated: false },
          { a: '𘐉', curated: false },
        ],
      }),
      'utf-8',
    );

    // Seed local-only private reader document
    const docDir = path.join(tmpDir, 'documents', 'doc-verb-1');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(
      path.join(docDir, 'doc.json'),
      JSON.stringify({
        id: 'doc-verb-1',
        title: 'Local Verb Morphology Study',
        authors: 'Test Author',
        paragraphs: [
          {
            id: 'p-1',
            index: 0,
            pageNumber: 7,
            source: '𗣬𗧓 1SG Stem-B example in Tang. 2892',
            translation: '我做（B幹例證）',
          },
        ],
      }),
      'utf-8',
    );

    // Seed local parallel edition referencing 𗓁
    fs.writeFileSync(
      path.join(tmpDir, 'parallel_editions.json'),
      JSON.stringify([
        {
          title: 'Local Parallel Witness',
          units: [
            {
              ref: '1a.2',
              witnesses: {
                tangut: '𗓁𗫂𗐱',
                chinese: '聞說如是',
                tibetan: 'thos pa',
              },
            },
          ],
        },
      ]),
      'utf-8',
    );

    const built = rebuildVerbPrivateOverlay({ dataDir: tmpDir, publicVerbDictPath: pubVerbPath });
    assert.equal(built.totalVerbs, 3);
    assert.ok(fs.existsSync(getVerbOverlayPath(tmpDir)));

    // 𘃡 is curated + Stem B 𗣬 matched in doc-verb-1
    const v1 = built.entries['𘃡'];
    assert.equal(v1.status, 'verified');
    assert.equal(v1.freqBreakdown.stemBHits, 1);
    assert.equal(v1.freqBreakdown.documentHits, 1);
    assert.equal(v1.provenance[0].docId, 'doc-verb-1');
    assert.equal(v1.provenance[0].shelfmark, 'Tang. 2892');

    // 𗓁 matched in parallel edition -> promoted to verified with private example
    const v2 = built.entries['𗓁'];
    assert.equal(v2.status, 'verified');
    assert.equal(v2.freqBreakdown.parallelHits, 1);
    assert.equal(v2.privateExamples.length, 1);
    assert.equal(v2.privateExamples[0].tibetan, 'thos pa');

    // 𘐉 has no hits and no scholarly meta -> draft
    assert.equal(built.entries['𘐉'].status, 'draft');

    // Manual override on 𘐉 must survive rebuild
    updateVerbOverlayEntry(
      {
        stemA: '𘐉',
        status: 'scholarly',
        manualNote: '本機私人校勘註記',
        manualRef: 'p.42',
      },
      { dataDir: tmpDir, publicVerbDictPath: pubVerbPath },
    );

    const rebuilt = rebuildVerbPrivateOverlay({ dataDir: tmpDir, publicVerbDictPath: pubVerbPath });
    assert.equal(rebuilt.entries['𘐉'].status, 'scholarly');
    assert.equal(rebuilt.entries['𘐉'].statusSource, 'manual');
    assert.equal(rebuilt.entries['𘐉'].manualNote, '本機私人校勘註記');
    assert.equal(rebuilt.entries['𘐉'].manualRef, 'p.42');

    // Disk cache load
    const loaded = loadVerbPrivateOverlay(tmpDir);
    assert.ok(loaded);
    assert.equal(loaded.countsByStatus.verified, 2);
    assert.equal(loaded.countsByStatus.scholarly, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
