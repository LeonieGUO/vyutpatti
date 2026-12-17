import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-hmst-sync-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const {
  formatWylieHmst,
  inferHmstCategory,
  extractPhoneticGlossaryHeuristic,
  applyPhoneticGlossaryToDocument,
  buildPhoneticGlossaryPromptBlock,
} = await import('../dist/phoneticGlossaryService.js');

const {
  addCorpusInterpretation,
  listGlossCorpus,
  saveGlossBlocksToCorpus,
  syncParagraphGlossToCorpus,
} = await import('../dist/grammarKbService.js');

const { getStyleGuidePromptBlock } = await import('../dist/styleGuideService.js');

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('HMST orthography formatting enforces roman proper nouns, italic titles & italic lowercase terms/citations', () => {
  assert.equal(
    formatWylieHmst("mKhan-po dBang-phyug-bsod-nams", 'proper_noun').markdown,
    'mKhan-po dBang-phyug-bsod-nams',
  );
  assert.equal(formatWylieHmst('rNying-ma', 'proper_noun').markdown, 'rNying-ma');
  assert.equal(formatWylieHmst('Sa-skya', 'proper_noun').markdown, 'Sa-skya');

  // Common term: italicized, lowercase
  assert.equal(formatWylieHmst('bla ma', 'term').markdown, '*bla ma*');
  // Tibetan citation phrase: italicized, lowercase
  assert.equal(
    formatWylieHmst('snang sog gong gsum zhes pa ma gtogs', 'term').markdown,
    '*snang sog gong gsum zhes pa ma gtogs*',
  );
  // Book title: italicized, first root letter capitalized, g.y dot preserved, curly apostrophe ’
  assert.equal(formatWylieHmst("g.Ya' sel", 'title').markdown, '*g.Ya’ sel*');

  // Category inference matches HMST conventions
  assert.equal(inferHmstCategory('mKhan-po dBang-phyug-bsod-nams', 'Khenpo Wangchuk Sönam'), 'proper_noun');
  assert.equal(inferHmstCategory('rNying-ma', 'Nyingma'), 'proper_noun');
  assert.equal(inferHmstCategory("g.Ya' sel", 'Yasel'), 'title');
  assert.equal(inferHmstCategory('bla ma', 'Lama'), 'term');
});

test('HMST prompt packs include concrete Tibetan orthography rules without Eco-Mode truncation', () => {
  const transBlock = getStyleGuidePromptBlock('translationAndFormatting');
  assert.match(transBlock, /mKhan-po dBang-phyug-bsod-nams/);
  assert.match(transBlock, /rNying-ma/);
  assert.match(transBlock, /Sa-skya/);
  assert.match(transBlock, /\*g\.Ya’ sel\*/);
  assert.match(transBlock, /\*bla ma\*/);
  assert.match(transBlock, /\*snang sog gong gsum zhes pa ma gtogs\*/);

  const qaBlock = getStyleGuidePromptBlock('generalQA');
  assert.match(qaBlock, /mKhan-po dBang-phyug-bsod-nams/);
  assert.match(qaBlock, /\*g\.Ya’ sel\*/);
});

test('Appendix Phonetic Transcription <-> Wylie extractor & 0-Token retroactive annotation are accurate and idempotent', () => {
  const mockDoc = {
    id: 'doc-tib-1',
    title: 'Sample Tibetology Article',
    sourceLang: 'en',
    domain: 'buddhist_philology',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    originType: 'pdf',
    paragraphs: [
      {
        id: 'p1',
        index: 0,
        kind: 'paragraph',
        source: 'Khenpo Wangchuk Sönam belonged to the Nyingma tradition and wrote a commentary on the Yasel.',
        translation: '堪布旺秋索南屬於 Nyingma 傳承，並為《除垢》撰寫了註釋。',
      },
      {
        id: 'p2',
        index: 1,
        kind: 'heading',
        headingLevel: 2,
        source: 'Appendix: Phonetic Transcriptions and Wylie Equivalents',
        translation: '附錄：藏語音寫與威利轉寫對照表',
      },
      {
        id: 'p3',
        index: 2,
        kind: 'paragraph',
        source: [
          '| Phonetic | Wylie |',
          '| --- | --- |',
          '| Khenpo Wangchuk Sönam | mKhan-po dBang-phyug-bsod-nams |',
          '| Nyingma | rNying-ma |',
          '| Yasel | g.Ya\' sel |',
          '| Lama | bla ma |',
        ].join('\n'),
        translation: '',
      },
    ],
  };

  const extracted = extractPhoneticGlossaryHeuristic(mockDoc);
  assert.equal(extracted.length, 4);

  const byPhonetic = Object.fromEntries(extracted.map((e) => [e.phonetic, e]));
  assert.equal(byPhonetic['Khenpo Wangchuk Sönam'].wylie, 'mKhan-po dBang-phyug-bsod-nams');
  assert.equal(byPhonetic['Khenpo Wangchuk Sönam'].category, 'proper_noun');
  assert.equal(byPhonetic['Nyingma'].category, 'proper_noun');
  assert.equal(byPhonetic['Yasel'].wylie, 'g.Ya’ sel');
  assert.equal(byPhonetic['Yasel'].category, 'title');
  assert.equal(byPhonetic['Lama'].wylie, 'bla ma');
  assert.equal(byPhonetic['Lama'].category, 'term');

  mockDoc.phoneticGlossary = extracted;

  // Prompt injection includes matched terms in HMST format
  const promptBlock = buildPhoneticGlossaryPromptBlock(extracted, mockDoc.paragraphs[0].source);
  assert.match(promptBlock, /mKhan-po dBang-phyug-bsod-nams/);
  assert.match(promptBlock, /\*g\.Ya’ sel\*/);

  // Retroactive 0-Token annotation
  const firstRun = applyPhoneticGlossaryToDocument(mockDoc);
  assert.equal(firstRun.annotatedParagraphs, 1);
  assert.ok(firstRun.annotatedMatches >= 3);
  assert.match(mockDoc.paragraphs[0].translation, /Nyingma（rNying-ma）/);
  assert.match(mockDoc.paragraphs[0].translation, /mKhan-po dBang-phyug-bsod-nams/);
  assert.match(mockDoc.paragraphs[0].translation, /\*g\.Ya’ sel\*/);

  // Appendix table itself must NOT be modified
  assert.equal(mockDoc.paragraphs[2].translation, '');

  // Second run must be 100% idempotent (0 new changes)
  const snapshotAfterFirst = mockDoc.paragraphs[0].translation;
  const secondRun = applyPhoneticGlossaryToDocument(mockDoc);
  assert.equal(secondRun.annotatedParagraphs, 0);
  assert.equal(mockDoc.paragraphs[0].translation, snapshotAfterFirst);
});

test('Reader-to-Corpus live sync updates glosses, migrates modified \\ex cleanly without duplicates, preserves apparatus, and promotes to verified', () => {
  const initialGloss = [
    '```gloss',
    '\\ex 𗏁𗴮𗹙𗐯',
    '\\gla 𗏁𗴮 𗹙𗐯',
    '\\glb ŋwə̱¹.deh¹ rtser¹.qae̱h²',
    '\\glc 五部 法界',
    '\\ft 五部法界',
    '```',
  ].join('\n');

  saveGlossBlocksToCorpus({
    markdown: initialGloss,
    sourceDoc: '《五類法界》研究',
    lang: 'tangut',
    status: 'draft',
  });

  const beforeList = listGlossCorpus({ lang: 'tangut' });
  assert.equal(beforeList.totalEntries, 1);
  const oldKey = beforeList.entries[0].key;
  assert.equal(beforeList.entries[0].status, 'draft');

  // Attach a scholarly interpretation to ensure migration preserves philological apparatus
  addCorpusInterpretation(oldKey, {
    scholar: '索羅寧 (Kirill Solonin)',
    citation: 'SOLONIN 2024: 88',
    stance: 'alternative',
    commentary: '此處宜釋為「五類法界」。',
  });

  // User edits BOTH the transcription (\ex) and the Leipzig gloss inside the Reader!
  const editedGloss = [
    '```gloss',
    '\\ex 𗏁𗴮𗹙𗐯𗗙',
    '\\gla 𗏁𗴮 𗹙𗐯 𗗙',
    '\\glb ŋwə̱¹.deh¹ rtser¹.qae̱h² ye¹',
    '\\glc 五類 法界 GEN',
    '\\ft 五類法界之',
    '```',
  ].join('\n');

  const syncRes = syncParagraphGlossToCorpus({
    oldMarkdown: initialGloss,
    newMarkdown: editedGloss,
    sourceDoc: '《五類法界》研究',
    status: 'verified',
    engine: 'reader-manual-edit',
  });

  assert.equal(syncRes.syncedCount, 1);
  assert.equal(syncRes.removedStaleKeys.length, 1);
  assert.equal(syncRes.removedStaleKeys[0], oldKey);
  assert.equal(syncRes.totalEntries, 1);

  const afterList = listGlossCorpus({ lang: 'tangut' });
  assert.equal(afterList.totalEntries, 1);
  const updated = afterList.entries[0];
  assert.equal(updated.status, 'verified');
  assert.equal(updated.engine, 'reader-manual-edit');
  assert.equal(updated.sentences[0].ex, '𗏁𗴮𗹙𗐯𗗙');
  assert.equal(updated.sentences[0].tokens[0].glc, '五類');
  assert.equal(updated.interpretations?.length, 1);
  assert.equal(updated.interpretations?.[0].scholar, '索羅寧 (Kirill Solonin)');
});
