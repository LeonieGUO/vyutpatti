import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-starter-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;
process.env.VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD = '1';

const { seedSampleIfEmpty, getFolders, hasPrivateDwBlogsFolder, listDocuments, getDocument } = await import('../dist/storage.js');
const { listParallelEditions, getParallelEdition } = await import('../dist/parallelEditionService.js');
const { lookupTangutLexicon, getTangutDictBootstrapStatus } = await import('../dist/tangutDictService.js');

test('Fresh installation hides DW Blogs, seeds Ma 2025 open-access paper, and seeds Juyongguan corpus & parallel edition', () => {
  seedSampleIfEmpty();

  // Privacy guard: DW's Blogs must NOT exist on fresh public clones
  const folders = getFolders();
  assert.equal(hasPrivateDwBlogsFolder(), false, 'Fresh clone must not enable private DW Blogs');
  assert.ok(
    !folders.some((f) => f.id === 'folder-dw-blogs' || /DW's Blogs/i.test(f.name)),
    'Default folders must not contain DW Blogs',
  );

  // Sample documents must include Ma 2025 open-access paper and Nishida 1989 Story of Tangut Script
  const docs = listDocuments();
  assert.equal(docs.length, 2);
  const maDoc = docs.find((d) => d.id === 'sample-ma-2025-atisa');
  assert.ok(maDoc, 'Ma 2025 sample paper should be seeded');
  assert.equal(
    maDoc.title,
    'Ma_2025_Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources',
  );
  assert.equal(maDoc.sourceUrl, 'https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf');
  const fullDoc = getDocument(maDoc.id);
  assert.ok(fullDoc && fullDoc.paragraphs.length >= 250, 'Full Ma 2025 bilingual paragraphs should be seeded');

  const nishidaDoc = docs.find((d) => d.id === 'nishida-1989-seika-moji');
  assert.ok(nishidaDoc, 'Nishida 1989 《西夏文字の話》 should be seeded');
  const fullNishida = getDocument(nishidaDoc.id);
  assert.ok(fullNishida && fullNishida.paragraphs.length >= 35, 'Full Nishida 1989 paragraphs should be seeded');

  const glossPath = path.join(tmpDir, 'gloss_cache.json');
  assert.ok(fs.existsSync(glossPath), 'gloss_cache.json should be auto-seeded on fresh install');
  const seeded = JSON.parse(fs.readFileSync(glossPath, 'utf-8'));
  const keys = Object.keys(seeded);
  const values = Object.values(seeded);
  const jygVerified = values.filter((e) => e.status === 'verified');
  assert.equal(jygVerified.length, 177, 'Should seed all 177 verified Juyongguan corpus entries');
  assert.equal(
    keys.length,
    3532,
    'Should seed 3532 total starter corpus entries (177 Juyongguan + 116 Suijin + 69 Ezang 15 + 3170 Leilin & tinbreaker/tangut-text)',
  );

  // Parallel edition should be available even without a user parallel_editions.json
  const editions = listParallelEditions();
  const jyg = editions.find((e) => e.id === 'juyongguan_zaota_gongdeji');
  assert.ok(jyg, 'Bundled Juyongguan parallel edition must be listed out of the box');
  assert.equal(jyg.unitCount, 264);

  const detail = getParallelEdition('juyongguan_zaota_gongdeji', { limit: 10 });
  assert.ok(detail && detail.units.length === 10);
});

test('tangutDictService falls back to embedded dict_example_glosses table inside tangut_dict_text.sqlite', () => {
  const { DatabaseSync } = require('node:sqlite');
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
    CREATE TABLE dict_example_glosses (
      key TEXT PRIMARY KEY, status TEXT NOT NULL, markdown TEXT NOT NULL
    );
  `);
  const exT = '𗆋𗫂𗆋𘙩';
  const key = createHash('md5').update(`tangut:${exT}`).digest('hex').slice(0, 24);
  const rich = JSON.stringify({
    verifyBadges: [],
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
            text: '哭泣',
            examples: [{ et: exT, ez: '哭者哭泣也', citation: '文海刻', book: '文海' }],
          },
        ],
      },
    ],
    editorNotes: [],
  });
  db.prepare(
    `INSERT INTO han_entries (
      headword, entry_type, reading, gong_reading, rhyme, kls_code, four_corner,
      strokes, chinese_trans, gloss_summary, shape_note, phon_note, source_page,
      examples_json, example_count, search_blob_lower, rich_detail_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    '𘙩', 'head', 'tśhji', 'tśhji¹', '1.10', '5391 / 0985 / 5256', '1721/61',
    '14', '直', '泣', '', '', '第 8 册第 318 页',
    JSON.stringify([{ et: exT, ez: '哭者哭泣也', citation: '文海刻', book: '文海' }]), 1, '𘙩 tshji 泣 0985', rich,
  );
  db.prepare('INSERT INTO dict_example_glosses VALUES (?, ?, ?)').run(
    key,
    'draft',
    '```gloss\n\\ex 𗆋𗫂𗆋𘙩\n\\gla 𗆋 𗫂 𗆋𘙩\n\\glb śjwɨ¹ tja¹ śjwɨ¹-tśhji¹\n\\glc 哭 TOP 哭泣\n\\ft 哭者哭泣也。\n```',
  );
  db.close();

  const res = lookupTangutLexicon({ query: '𘙩', fuzzy: false, limit: 5 });
  assert.equal(res.entries.length, 1);
  const ex = res.entries[0].richDetail?.compounds?.[0]?.senses?.[0]?.examples?.[0];
  assert.ok(ex?.glossedMarkdown?.includes('\\glc 哭 TOP 哭泣'), 'Should attach embedded pre-glossed Leipzig alignment');

  const status = getTangutDictBootstrapStatus();
  assert.equal(status.textDbReady, true);
});

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
