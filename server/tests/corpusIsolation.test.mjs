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
  getCorpusEngineInfo,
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

test('SQLite FTS5 engine handles multi-script queries and auto-rehydrates on external JSON updates', () => {
  const info = getCorpusEngineInfo();
  assert.equal(info.engine, 'sqlite-fts5');

  saveGlossBlocksToCorpus({
    markdown: [
      '```gloss',
      '\\ex 𗼱𗖰𗫂',
      '\\gla 𗼱-𗖰 𗫂',
      '\\glb a-mji¹ ʔjɨj¹',
      '\\glc PFV:UP-聞 GEN',
      '\\ft 既聞之',
      '```',
    ].join('\n'),
    sourceDoc: 'UD_Tangut-MiCA (Universal Dependencies)',
    lang: 'tangut',
    status: 'imported',
    reviewerNote: '測試多語種全文索引',
  });

  // 1. ASCII Leipzig tag query via FTS5
  const ftsHit = listGlossCorpus({ lang: 'tangut', query: 'PFV' });
  assert.equal(ftsHit.storageEngine, 'sqlite-fts5');
  assert.equal(ftsHit.filteredEntries, 1);

  // 2. Single Tangut glyph query
  const tangutHit = listGlossCorpus({ lang: 'tangut', query: '𗖰' });
  assert.equal(tangutHit.filteredEntries, 1);

  // 3. Reviewer note CJK query
  const noteHit = listGlossCorpus({ lang: 'tangut', query: '多語種全文索引' });
  assert.equal(noteHit.filteredEntries, 1);

  // 4. Simulate external script (e.g. Google Drive sync or import_ud_mica.py) modifying gloss_cache.json directly
  const jsonPath = path.join(tmpDir, 'gloss_cache.json');
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  raw['ext_sync_key_001'] = {
    key: 'ext_sync_key_001',
    lang: 'tangut',
    sourceDoc: 'External Sync Monograph',
    status: 'imported',
    textSnippet: '𘂆𗴮',
    markdown: '```gloss\n\\ex 𘂆𗴮\n\\gla 𘂆 𗴮\n\\glb kji¹ deh¹\n\\glc PFV:IN 界\n\\ft 入界\n```',
    sentences: [
      {
        ex: '𘂆𗴮',
        tokens: [
          { gla: '𘂆', glb: 'kji¹', glc: 'PFV:IN' },
          { gla: '𗴮', glb: 'deh¹', glc: '界' },
        ],
        ft: '入界',
      },
    ],
    detectedScript: 'tangut',
    updatedAt: new Date(Date.now() + 5000).toISOString(),
  };
  fs.writeFileSync(jsonPath, JSON.stringify(raw, null, 2), 'utf-8');
  // Touch mtime +2s to guarantee stat stamp change
  const future = new Date(Date.now() + 2000);
  fs.utimesSync(jsonPath, future, future);

  const syncedHit = listGlossCorpus({ lang: 'tangut', query: 'External Sync Monograph' });
  assert.equal(syncedHit.filteredEntries, 1);
  assert.equal(syncedHit.entries[0].key, 'ext_sync_key_001');
});
