import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-lexicon-rich-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const { lookupTangutLexicon, searchTangutDictExamples } = await import('../dist/tangutDictService.js');
const { detectAvailableFlagrainModels } = await import('../dist/flagrainOcrService.js');

function md5Key(tangut) {
  return createHash('md5').update(`tangut:${tangut}`).digest('hex').slice(0, 24);
}

test('lookupTangutLexicon parses richDetail and enriches compound examples with pre-glossed Leipzig alignments', () => {
  const sampleTangut = '𗆋𗫂𗆋𘙩𘃞';
  const sampleKey = md5Key(sampleTangut);

  // 1. Seed minimal gloss_cache.json with a pre-glossed draft entry for the compound example
  const glossCache = {
    [sampleKey]: {
      key: sampleKey,
      lang: 'tangut',
      sourceDoc: '韓小忙《西夏文詞典》（自動預標註草稿）',
      status: 'draft',
      textSnippet: sampleTangut,
      markdown: '```gloss\n\\ex 𗆋𗫂𗆋𘙩𘃞\n\\gla 𗆋 𗫂 𗆋𘙩 𘃞\n\\glb śjwɨ¹ tja¹ śjwɨ¹-tśhji¹ ljɨ¹\n\\glc 哭 TOP 哭泣 SFP\n\\ft 哭者哭泣也（文海刻①37A51a）。\n```',
      sentences: [
        {
          ex: sampleTangut,
          tokens: [
            { gla: '𗆋', glb: 'śjwɨ¹', glc: '哭' },
            { gla: '𗫂', glb: 'tja¹', glc: 'TOP' },
            { gla: '𗆋𘙩', glb: 'śjwɨ¹-tśhji¹', glc: '哭泣' },
            { gla: '𘃞', glb: 'ljɨ¹', glc: 'SFP' },
          ],
          ft: '哭者哭泣也（文海刻①37A51a）。',
        },
      ],
      engine: 'tangut-glosser-v2',
      createdAt: '2026-12-17T00:00:00Z',
      updatedAt: '2026-12-17T00:00:00Z',
    },
  };
  fs.writeFileSync(path.join(tmpDir, 'gloss_cache.json'), JSON.stringify(glossCache), 'utf-8');
  fs.writeFileSync(
    path.join(tmpDir, 'grammar_kb.json'),
    JSON.stringify({ version: '1', updatedAt: '2026-12-17T00:00:00Z', sources: [], rules: [] }),
    'utf-8',
  );

  // 2. Seed minimal v2 tangut_dict_text.sqlite with rich_detail_json for 𘙩
  const dbPath = path.join(tmpDir, 'tangut_dict_text.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE dict_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE han_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      headword TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      reading TEXT NOT NULL,
      gong_reading TEXT NOT NULL,
      rhyme TEXT NOT NULL,
      kls_code TEXT NOT NULL,
      four_corner TEXT NOT NULL,
      strokes TEXT NOT NULL,
      chinese_trans TEXT NOT NULL,
      gloss_summary TEXT NOT NULL,
      shape_note TEXT NOT NULL,
      phon_note TEXT NOT NULL,
      source_page TEXT NOT NULL,
      examples_json TEXT NOT NULL,
      example_count INTEGER NOT NULL DEFAULT 0,
      search_blob_lower TEXT NOT NULL,
      rich_detail_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE han_examples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ex_tangut TEXT NOT NULL UNIQUE,
      ex_chinese TEXT NOT NULL,
      citation TEXT NOT NULL,
      citation_book TEXT NOT NULL,
      headwords_csv TEXT NOT NULL,
      gloss_context TEXT NOT NULL,
      search_blob_lower TEXT NOT NULL
    );
    CREATE TABLE li_index (lookup_key TEXT NOT NULL, key_type TEXT NOT NULL, page_id TEXT NOT NULL);
  `);

  const richDetail = {
    verifyBadges: ['L号与字形一致', '第 9 册索引印证'],
    initialClass: 'Ⅶ45',
    radical: '左𘨸右𘨸',
    senses: [{ num: '㊀', text: '泣（动）。', examples: [] }],
    compounds: [
      {
        headword: '𗆋𘙩',
        reading: 'śjwɨ tśhji¹',
        gongReading: 'śjwɨ¹tśhji¹',
        senses: [
          {
            num: '',
            text: '哭泣（同音u 36B54）。',
            examples: [
              {
                et: sampleTangut,
                ez: '哭者哭泣也（文海刻①37A51a）。',
                citation: '文海刻①37A51a',
                book: '文海',
              },
            ],
          },
        ],
      },
    ],
    editorNotes: ['★按：此字右下部写完之后，容易多写一小撒。'],
    scanSegmentSummary: '原书截图（2 段）',
    sourceFooters: ['第 8 册第 318 页 · 8-0324-42'],
  };

  db.prepare(`
    INSERT INTO han_entries (
      headword, entry_type, reading, gong_reading, rhyme, kls_code,
      four_corner, strokes, chinese_trans, gloss_summary, shape_note,
      phon_note, source_page, examples_json, example_count, search_blob_lower, rich_detail_json
    ) VALUES (?, 'head', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    '𘙩',
    'tśhji',
    'tśhji¹',
    '1.10',
    '5391 / 0985 / 5256',
    '1721/61',
    '14',
    '直',
    '泣；哭泣',
    '𘙩 𗥸𗡼𗊽𗡼泣：泣右泪右（文海刻①15A62）。',
    '45;同音新37B12。',
    '第 8 册第 318 页 · 8-0324-42',
    JSON.stringify([{ et: sampleTangut, ez: '哭者哭泣也（文海刻①37A51a）。', citation: '文海刻①37A51a', book: '文海' }]),
    '𘙩 tśhji tśhji¹ 1.10 5391 0985 5256 1721/61 直 泣 哭泣',
    JSON.stringify(richDetail),
  );
  db.close();

  const res = lookupTangutLexicon({ query: '𘙩', fuzzy: true });
  assert.equal(res.dictAvailable, true);
  assert.equal(res.entries.length, 1);

  const entry = res.entries[0];
  assert.equal(entry.headword, '𘙩');
  assert.ok(entry.richDetail, 'richDetail should be parsed');
  assert.deepEqual(entry.richDetail.verifyBadges, ['L号与字形一致', '第 9 册索引印证']);
  assert.equal(entry.richDetail.initialClass, 'Ⅶ45');
  assert.equal(entry.richDetail.radical, '左𘨸右𘨸');
  assert.equal(entry.richDetail.senses?.[0]?.num, '㊀');
  assert.equal(entry.richDetail.compounds?.[0]?.headword, '𗆋𘙩');
  assert.equal(entry.richDetail.editorNotes?.[0], '★按：此字右下部写完之后，容易多写一小撒。');

  const compEx = entry.richDetail.compounds?.[0]?.senses?.[0]?.examples?.[0];
  assert.ok(compEx, 'compound example should exist');
  assert.equal(compEx.glossedKey, sampleKey);
  assert.equal(compEx.glossedStatus, 'draft');
  assert.ok(compEx.glossedMarkdown?.includes('\\gla 𗆋 𗫂 𗆋𘙩 𘃞'), 'pre-glossed Leipzig block should be attached inline');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('lookupTangutLexicon & searchTangutDictExamples return Li Fanwen OCR entries/examples with inline Leipzig glosses', () => {
  const tmpLiDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-li-ocr-test-'));
  process.env.VYUTPATTI_DATA_DIR = tmpLiDir;

  const exTangut = '𗉔𘈫𘟙𘒂𘋨𗗙𘓈𘞗';
  const exKey = md5Key(exTangut);
  fs.writeFileSync(
    path.join(tmpLiDir, 'gloss_cache.json'),
    JSON.stringify({
      [exKey]: {
        key: exKey,
        lang: 'tangut',
        sourceDoc: '李範文《簡明夏漢字典》（FlagRain OCR 預標註草稿）',
        status: 'draft',
        textSnippet: exTangut,
        markdown: '```gloss\n\\ex 𗉔𘈫𘟙𘒂𘋨𗗙𘓈𘞗\n\\gla 𗉔 𘈫 𘟙 𘒂 𘋨 𗗙 𘓈𘞗\n\\glb ... \n\\glc 周 武 王 夏 帝 AntiERG 后裔\n\\ft 周武王夏帝之后裔(典二310）。\n```',
        sentences: [],
        engine: 'flagrain-mixocr-v4.9-gx2024-draft',
        createdAt: '2026-12-17T00:00:00Z',
        updatedAt: '2026-12-17T00:00:00Z',
      },
    }),
    'utf-8',
  );
  fs.writeFileSync(
    path.join(tmpLiDir, 'grammar_kb.json'),
    JSON.stringify({ version: '1', updatedAt: '2026-12-17T00:00:00Z', sources: [], rules: [] }),
    'utf-8',
  );

  const db = new DatabaseSync(path.join(tmpLiDir, 'tangut_dict_text.sqlite'));
  db.exec(`
    CREATE TABLE dict_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE han_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      headword TEXT NOT NULL, entry_type TEXT NOT NULL, reading TEXT NOT NULL,
      gong_reading TEXT NOT NULL, rhyme TEXT NOT NULL, kls_code TEXT NOT NULL,
      four_corner TEXT NOT NULL, strokes TEXT NOT NULL, chinese_trans TEXT NOT NULL,
      gloss_summary TEXT NOT NULL, shape_note TEXT NOT NULL, phon_note TEXT NOT NULL,
      source_page TEXT NOT NULL, examples_json TEXT NOT NULL, example_count INTEGER NOT NULL DEFAULT 0,
      search_blob_lower TEXT NOT NULL, rich_detail_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE han_examples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ex_tangut TEXT NOT NULL UNIQUE, ex_chinese TEXT NOT NULL, citation TEXT NOT NULL,
      citation_book TEXT NOT NULL, headwords_csv TEXT NOT NULL, gloss_context TEXT NOT NULL,
      search_blob_lower TEXT NOT NULL
    );
    CREATE TABLE li_index (lookup_key TEXT NOT NULL, key_type TEXT NOT NULL, page_id TEXT NOT NULL);
    CREATE TABLE li_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      headword TEXT NOT NULL, li_number TEXT NOT NULL, four_corner TEXT NOT NULL,
      page_id TEXT NOT NULL, phon_line TEXT NOT NULL, english_gloss TEXT NOT NULL,
      chinese_gloss TEXT NOT NULL, examples_json TEXT NOT NULL, raw_ocr_text TEXT NOT NULL,
      ocr_model TEXT NOT NULL, search_blob_lower TEXT NOT NULL
    );
    CREATE TABLE li_examples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ex_tangut TEXT NOT NULL UNIQUE, ex_chinese TEXT NOT NULL, citation TEXT NOT NULL,
      citation_book TEXT NOT NULL, headwords_csv TEXT NOT NULL, page_id TEXT NOT NULL,
      gloss_context TEXT NOT NULL, search_blob_lower TEXT NOT NULL
    );
  `);
  db.prepare(`
    INSERT INTO li_entries (
      headword, li_number, four_corner, page_id, phon_line, english_gloss,
      chinese_gloss, examples_json, raw_ocr_text, ocr_model, search_blob_lower
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    '𘞗', '0001', '1010/00', 'JXH001', '(齿头音 sjwɨ 1.30 音恤)', 'race; offspring; seed',
    '①种、苗、裔也。（名）',
    JSON.stringify([{ et: exTangut, ez: '周武王夏帝之后裔(典二310）。', citation: '典二310', book: '典籍/史傳' }]),
    '(齿头音 sjwɨ 1.30 音恤)\nrace; offspring; seed', 'mixocr-v4.9', '𘞗 0001 jxh001 race offspring seed 种 苗 裔',
  );
  db.prepare(`
    INSERT INTO li_examples (
      ex_tangut, ex_chinese, citation, citation_book, headwords_csv, page_id, gloss_context, search_blob_lower
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    exTangut, '周武王夏帝之后裔(典二310）。', '典二310', '典籍/史傳', '𘞗', 'JXH001', '种、苗、裔也', `${exTangut} 周武王 典二310 jxh001`,
  );
  db.close();

  const lex = lookupTangutLexicon({ query: '𘞗', fuzzy: true });
  assert.equal(lex.liEntries.length, 1);
  assert.equal(lex.liEntries[0].pageId, 'JXH001');
  assert.equal(lex.liEntries[0].englishGloss, 'race; offspring; seed');
  assert.equal(lex.liEntries[0].examples[0].glossedKey, exKey);
  assert.ok(lex.liEntries[0].examples[0].glossedMarkdown?.includes('AntiERG'));

  const liExRes = searchTangutDictExamples({ dictSource: 'li', query: '𘞗' });
  assert.equal(liExRes.filteredExamples, 1);
  assert.equal(liExRes.examples[0].dictSource, 'li');
  assert.equal(liExRes.examples[0].pageId, 'JXH001');
  assert.equal(liExRes.examples[0].glossedKey, exKey);

  // Verify semantic version sorting picks mixocr-v4.10 over mixocr-v4.9
  const fakeRepo = path.join(tmpLiDir, 'flagrain');
  fs.mkdirSync(path.join(fakeRepo, 'weights', 'mixocr-v4.9'), { recursive: true });
  fs.mkdirSync(path.join(fakeRepo, 'weights', 'mixocr-v4.10'), { recursive: true });
  fs.writeFileSync(path.join(fakeRepo, 'weights', 'mixocr-v4.9', 'model_info.json'), '{}');
  fs.writeFileSync(path.join(fakeRepo, 'weights', 'mixocr-v4.10', 'model_info.json'), '{}');
  const detected = detectAvailableFlagrainModels(fakeRepo);
  assert.equal(detected.activeModel, 'mixocr-v4.10');

  fs.rmSync(tmpLiDir, { recursive: true, force: true });
});
