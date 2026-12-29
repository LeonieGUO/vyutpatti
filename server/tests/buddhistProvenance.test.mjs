import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  getBuddhistOverlayPath,
  loadBuddhistPrivateOverlay,
  rebuildBuddhistPrivateOverlay,
  updateBuddhistOverlayEntry,
} from '../dist/buddhistProvenanceService.js';

test('buddhistProvenanceService indexes local docs, glosses, parallels, ancient books & preserves manual overrides', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-bud-prov-'));
  try {
    // 1. Minimal synthetic public lexicon fixture (strictly neutral)
    const pubPath = path.join(tmpDir, 'public_buddhist.json');
    fs.writeFileSync(
      pubPath,
      JSON.stringify({
        version: '2.4.0',
        entries: [
          { t: '𘏞𘛛', gx: 'po̱¹ teṃ¹', ghc: 'po¹ tjɨj¹', zh: '菩提', cat: 'terms', st: 'sinitic-loan', freq: 10 },
          { t: '𗍥𘟙', gx: 'kja̱¹ wa̱²', ghc: 'kja¹ wa²', zh: '金剛', cat: 'tantra', st: 'general', freq: 8 },
          { t: '𗯵𘟣𗰛', gx: 'dʑjɨ² tshji² dʑjwo²', ghc: 'dźjɨ² tshji² dźjwo²', zh: '出有壞', cat: 'terms', st: 'tibetan-calque', freq: 5 },
        ],
      }),
      'utf-8',
    );

    const dataDir = path.join(tmpDir, 'private_library');
    fs.mkdirSync(path.join(dataDir, 'documents', 'doc-sample-1'), { recursive: true });

    // 2. Local private Reader document with pageRange & shelfmark
    fs.writeFileSync(
      path.join(dataDir, 'documents', 'doc-sample-1', 'doc.json'),
      JSON.stringify({
        id: 'doc-sample-1',
        title: 'Synthetic Tangut Study (Tang. 9999)',
        authors: 'Sample Author',
        citation: 'Sample Study 2026',
        paragraphs: [
          {
            id: 'p-1',
            index: 0,
            pageRange: 'p. 42',
            source: '𗍥𘟙𗫂𘏞𘛛',
            translation: '金剛與菩提之測試例句。',
          },
        ],
      }),
      'utf-8',
    );

    // 3. Local gloss_cache.json with one verified entry and one draft entry
    fs.writeFileSync(
      path.join(dataDir, 'gloss_cache.json'),
      JSON.stringify({
        entries: {
          k1: {
            status: 'verified',
            sourceDoc: 'Инв. № 5140《測試儀軌》葉三',
            textSnippet: '𘏞𘛛𗫂𗰓𘟣',
            markdown: '\\ex 𘏞𘛛𗫂𗰓𘟣\n\\ft 擁有菩提的測試譯文。',
          },
          k2: {
            status: 'draft',
            sourceDoc: '機器初稿語料',
            textSnippet: '𗯵𘟣𗰛𗫂',
            markdown: '\\ex 𗯵𘟣𗰛𗫂\n\\ft 出有壞初稿譯文。',
          },
        },
      }),
      'utf-8',
    );

    // 4. Local parallel_editions.json
    fs.writeFileSync(
      path.join(dataDir, 'parallel_editions.json'),
      JSON.stringify([
        {
          id: 'pe-1',
          title: '測試四語平行對勘本',
          units: [
            {
              id: 'u-1',
              section: '卷一',
              witnesses: {
                tangut: { text: '𘏞𘛛𗍥𘟙', ref: '葉一・行三' },
                chinese: { text: '菩提金剛' },
                tibetan: { text: 'byang chub rdo rje' },
              },
            },
          ],
        },
      ]),
      'utf-8',
    );

    // Rebuild local private overlay
    const overlay = rebuildBuddhistPrivateOverlay({ dataDir, publicLexiconPath: pubPath });
    assert.ok(fs.existsSync(getBuddhistOverlayPath(dataDir)));
    assert.equal(overlay.totalHeadwords, 3);
    assert.equal(overlay.entries['𘏞𘛛'].status, 'verified');
    assert.equal(overlay.entries['𗍥𘟙'].status, 'verified'); // attested in parallel_edition
    assert.equal(overlay.entries['𗯵𘟣𗰛'].status, 'draft');

    // Exact document jump metadata & shelfmark captured
    const docProv = overlay.entries['𗍥𘟙'].provenance.find((p) => p.kind === 'document');
    assert.ok(docProv);
    assert.equal(docProv.docId, 'doc-sample-1');
    assert.equal(docProv.paragraphId, 'p-1');
    assert.match(docProv.ref || '', /p\. 42/);
    assert.equal(docProv.shelfmark, 'Tang. 9999');

    // Verified private example harvested with Tibetan parallel
    assert.ok(overlay.entries['𘏞𘛛'].privateExamples.length >= 1);
    assert.ok(overlay.entries['𘏞𘛛'].privateExamples.some((ex) => ex.tibetan === 'byang chub rdo rje'));

    // Frequency breakdown is exact & transparent
    assert.ok(overlay.entries['𘏞𘛛'].freqBreakdown.verifiedGlossHits === 1);
    assert.ok(overlay.entries['𘏞𘛛'].freqBreakdown.documentHits === 1);
    assert.ok(overlay.entries['𘏞𘛛'].freqBreakdown.parallelHits === 1);

    // Manual verification & private note persist across rebuilds
    updateBuddhistOverlayEntry(
      {
        headword: '𗯵𘟣𗰛',
        status: 'verified',
        manualNote: '本機人工核對完成',
        manualRef: 'p. 108, fn. 12',
      },
      { dataDir, publicLexiconPath: pubPath },
    );

    const rebuilt = rebuildBuddhistPrivateOverlay({ dataDir, publicLexiconPath: pubPath });
    assert.equal(rebuilt.entries['𗯵𘟣𗰛'].status, 'verified');
    assert.equal(rebuilt.entries['𗯵𘟣𗰛'].statusSource, 'manual');
    assert.equal(rebuilt.entries['𗯵𘟣𗰛'].manualNote, '本機人工核對完成');
    assert.equal(rebuilt.entries['𗯵𘟣𗰛'].manualRef, 'p. 108, fn. 12');

    // Reload from disk matches cleanly
    const loaded = loadBuddhistPrivateOverlay(dataDir);
    assert.ok(loaded && loaded.countsByStatus.verified === 3);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
