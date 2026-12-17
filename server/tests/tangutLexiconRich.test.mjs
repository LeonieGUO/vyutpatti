import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-lexicon-rich-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const { lookupTangutLexicon } = await import('../dist/tangutDictService.js');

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
