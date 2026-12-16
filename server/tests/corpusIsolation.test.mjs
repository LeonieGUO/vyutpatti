import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-corpus-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const {
  buildGlossCacheKey,
  clearRuntimeGlossCache,
  deleteGlossCorpusEntry,
  extractPersonalGlossHints,
  listGlossCorpus,
  lookupGlossCache,
  resolveCorpusStatus,
  saveGlossBlocksToCorpus,
  storeGlossCache,
  updateGlossCorpusEntry,
} = await import('../dist/grammarKbService.js');

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Runtime AI cache writes ONLY to gloss_runtime_cache.json and never pollutes permanent corpus', () => {
  const key = buildGlossCacheKey({ text: '𗼇𗟲𗫂', lang: 'tangut' });
  storeGlossCache({
    key,
    lang: 'tangut',
    engine: 'gemini-api:gemini-4-neon',
    textSnippet: '𗼇𗟲𗫂',
    markdown: '```gloss\n\\ex 𗼇𗟲𗫂\n\\gla 𗼇𗟲 𗫂\n\\glb dzju¹.mji² ʔjɨj¹\n\\glc 錯誤AI標註 GEN\n\\ft 測試\n```',
    sentences: [
      {
        ex: '𗼇𗟲𗫂',
        tokens: [
          { gla: '𗼇𗟲', glb: 'dzju¹.mji²', glc: '錯誤AI標註' },
          { gla: '𗫂', glb: 'ʔjɨj¹', glc: 'GEN' },
        ],
        ft: '測試',
      },
    ],
    detectedScript: 'tangut',
    updatedAt: new Date().toISOString(),
  });

  // Exact cache hit works (0 token)
  const hit = lookupGlossCache(key);
  assert.ok(hit);
  assert.equal(hit.status, 'draft');

  // Permanent corpus must still be completely empty!
  const listed = listGlossCorpus({ lang: 'tangut' });
  assert.equal(listed.totalEntries, 0);

  // Prompt hints must NOT leak unverified runtime cache!
  const hints = extractPersonalGlossHints('𗼇𗟲𗫂');
  assert.equal(hints, '');

  // Clearing runtime cache works cleanly
  const cleared = clearRuntimeGlossCache();
  assert.equal(cleared.ok, true);
  assert.equal(cleared.clearedCount, 1);
  assert.equal(lookupGlossCache(key), null);
});

test('Draft corpus entries are strictly quarantined from extractPersonalGlossHints; Verified beats Imported', () => {
  // 1. Save an unverified draft with a bad gloss for 𗏁𗴮
  const draftRes = saveGlossBlocksToCorpus({
    markdown: [
      '```gloss',
      '\\ex 𗏁𗴮𗹙𗐯',
      '\\gla 𗏁𗴮 𗹙𗐯',
      '\\glb ŋwə̱¹.deh¹ rtser¹.qae̱h²',
      '\\glc 未校對誤譯 法界',
      '\\ft 誤譯草稿',
      '```',
    ].join('\n'),
    sourceDoc: '個人閱讀器標註語料',
    lang: 'tangut',
    status: 'draft',
  });
  assert.equal(draftRes.savedCount, 1);
  assert.equal(draftRes.status, 'draft');

  // Draft must NEVER leak into Prompt hints
  assert.equal(extractPersonalGlossHints('𗏁𗴮𗹙𗐯'), '');

  // 2. Save a scholarly imported entry containing 𗏁𗴮
  saveGlossBlocksToCorpus({
    markdown: [
      '```gloss',
      '\\ex 𗏁𗴮𗗙',
      '\\gla 𗏁𗴮 𗗙',
      '\\glb ŋwə̱¹.deh¹ ye¹',
      '\\glc 五界(文獻) GEN',
      '\\ft 五界之',
      '```',
    ].join('\n'),
    sourceDoc: 'Mathieu Beaudoin, Grammaire du tangoute (2024)',
    lang: 'tangut',
    status: 'imported',
  });

  const importedHints = extractPersonalGlossHints('𗏁𗴮');
  assert.match(importedHints, /𗏁𗴮=五界\(文獻\)/);
  assert.doesNotMatch(importedHints, /未校對誤譯/);

  // 3. Verify the draft entry and edit its gloss to gold standard — Verified must override Imported!
  const listBefore = listGlossCorpus({ lang: 'tangut', status: 'draft' });
  assert.equal(listBefore.filteredEntries, 1);
  const draftKey = listBefore.entries[0].key;

  const updated = updateGlossCorpusEntry(draftKey, {
    status: 'verified',
    reviewerNote: '依《五部法界》人工審定為「五類」',
    markdown: [
      '```gloss',
      '\\ex 𗏁𗴮𗹙𗐯',
      '\\gla 𗏁𗴮 𗹙𗐯',
      '\\glb ŋwə̱¹.deh¹ rtser¹.qae̱h²',
      '\\glc 五類(審定) 法界',
      '\\ft 五類法界',
      '```',
    ].join('\n'),
  });
  assert.equal(updated.status, 'verified');
  assert.ok(updated.verifiedAt);
  assert.equal(updated.reviewerNote, '依《五部法界》人工審定為「五類」');

  // Verified hint must now take priority over Imported!
  const verifiedHints = extractPersonalGlossHints('𗏁𗴮');
  assert.match(verifiedHints, /𗏁𗴮=五類\(審定\)/);

  // 4. Re-saving same sentence as 'draft' must NOT accidentally downgrade 'verified'
  saveGlossBlocksToCorpus({
    markdown: [
      '```gloss',
      '\\ex 𗏁𗴮𗹙𗐯',
      '\\gla 𗏁𗴮 𗹙𗐯',
      '\\glb ŋwə̱¹.deh¹ rtser¹.qae̱h²',
      '\\glc 五類(審定) 法界',
      '\\ft 五類法界',
      '```',
    ].join('\n'),
    sourceDoc: '個人閱讀器標註語料',
    lang: 'tangut',
    status: 'draft',
  });
  const afterResave = listGlossCorpus({ lang: 'tangut', status: 'verified' });
  assert.equal(afterResave.statusCounts.verified, 1);
  assert.equal(afterResave.statusCounts.imported, 1);
  assert.equal(afterResave.statusCounts.draft, 0);

  // 5. Delete works cleanly
  const del = deleteGlossCorpusEntry(draftKey);
  assert.equal(del.ok, true);
  assert.equal(listGlossCorpus({ lang: 'tangut' }).totalEntries, 1);
});

test('Legacy status inference classifies scholarly sources as imported and runtime defaults as draft', () => {
  assert.equal(resolveCorpusStatus({ sourceDoc: 'UD_Tangut-MiCA (Universal Dependencies)' }), 'imported');
  assert.equal(resolveCorpusStatus({ sourceDoc: '個人閱讀器標註語料' }), 'draft');
  assert.equal(resolveCorpusStatus({ sourceDoc: '工作台即時標註' }), 'draft');
  assert.equal(resolveCorpusStatus({ sourceDoc: '' }), 'draft');
  assert.equal(resolveCorpusStatus({ sourceDoc: '個人閱讀器標註語料', status: 'verified' }), 'verified');
});
