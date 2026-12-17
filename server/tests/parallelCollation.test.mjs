import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-parallel-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const { upsertCorpusEntries } = await import('../dist/corpusStore.js');
const { listGlossCorpus } = await import('../dist/grammarKbService.js');
const { listParallelEditions, getParallelEdition } = await import('../dist/parallelEditionService.js');

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('SQLite FTS5 stores, indexes, and filters multi-lingual parallel witnesses across Tangut, Tibetan, and Chinese', () => {
  const corpusPath = path.join(tmpDir, 'gloss_cache.json');
  const now = new Date().toISOString();

  upsertCorpusEntries(corpusPath, [
    {
      key: 'jyg_tang_002',
      lang: 'tangut',
      sourceDoc: '《居庸關雲台東壁〈造塔功德記〉》（夏・藏・漢三語勘同）',
      status: 'verified',
      engine: 'user-critical-edition',
      verifiedAt: now,
      reviewerNote: '西夏語與藏語都有 Oblique 格',
      parallels: [
        { lang: 'chinese', label: 'Chin 2', text: '敬禮法身三寶尊' },
        {
          lang: 'tibetan',
          label: 'Tib 4',
          text: 'སངས་རྒྱས་ཞེས་བྱ་ཆོས་ཀྱི་སྐུ་སྟེ་དཀོན་མཆོག་གསུམ་【དངོས་དེ་ལ་】འདུད་',
          translation: '向“佛”法身，也即那三寶的實體頂禮',
        },
      ],
      textSnippet: '𘜄𗤋𘕕𘏨𗗙𗍺𘐔',
      markdown: '```gloss\n\\ex 𘜄𗤋𘕕𘏨𗗙𗍺𘐔\n\\gla 𘜄𗤋 𘕕𘏨 𗗙 𗍺𘐔\n\\glb rŋwi̱r¹.me¹ so̱ṃh¹.lləh¹ ye¹ tśa¹.tshwi̱w¹\n\\glc 无比 三寶 =OBL 敬禮\n\\ft 向無比三寶頂禮\n```',
      sentences: [
        {
          ex: '𘜄𗤋𘕕𘏨𗗙𗍺𘐔',
          tokens: [
            { gla: '𘜄𗤋', glb: 'rŋwi̱r¹.me¹', glc: '无比' },
            { gla: '𘕕𘏨', glb: 'so̱ṃh¹.lləh¹', glc: '三寶' },
            { gla: '𗗙', glb: 'ye¹', glc: '=OBL' },
            { gla: '𗍺𘐔', glb: 'tśa¹.tshwi̱w¹', glc: '敬禮' },
          ],
          ft: '向無比三寶頂禮',
        },
      ],
      detectedScript: 'tangut',
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // Search by Classical Chinese parallel witness finds the Tangut entry!
  const byChin = listGlossCorpus({ lang: 'tangut', query: '敬禮法身三寶尊', hasParallels: true });
  assert.equal(byChin.filteredEntries, 1);
  assert.equal(byChin.parallelCount, 1);
  assert.equal(byChin.entries[0].parallels?.length, 2);

  // Search by Classical Tibetan parallel witness finds the exact same Tangut entry!
  const byTib = listGlossCorpus({ lang: 'tangut', query: 'དཀོན་མཆོག་གསུམ', hasParallels: true });
  assert.equal(byTib.filteredEntries, 1);
  assert.equal(byTib.entries[0].key, 'jyg_tang_002');
});

test('ParallelEditionService serves custom parallel_editions.json alongside built-in UD parallel sūtras', () => {
  const editionsPath = path.join(tmpDir, 'parallel_editions.json');
  fs.writeFileSync(
    editionsPath,
    JSON.stringify([
      {
        id: 'juyongguan_test',
        title: '居庸關三語測試本',
        languages: ['tangut', 'tibetan', 'chinese'],
        updatedAt: new Date().toISOString(),
        unitCount: 1,
        collatedUnitCount: 1,
        trilingualUnitCount: 1,
        units: [
          {
            id: 'u1',
            index: 0,
            section: '正文',
            languages: ['chinese', 'tangut', 'tibetan'],
            witnesses: [
              { lang: 'chinese', label: 'Chin 2', text: '敬禮法身三寶尊' },
              { lang: 'tangut', label: 'Tang 2', text: '𘜄𗤋𘕕𘏨𗗙𗍺𘐔' },
              { lang: 'tibetan', label: 'Tib 4', text: 'སངས་རྒྱས་ཞེས་བྱ་ཆོས་ཀྱི་སྐུ' },
            ],
            notes: ['都是同位語關係'],
          },
        ],
      },
    ]),
    'utf-8',
  );

  const list = listParallelEditions();
  assert.equal(list[0].id, 'juyongguan_test');
  assert.ok(list.some((e) => e.id === 'ud_lotus_sutra_parallel'));

  const detail = getParallelEdition('juyongguan_test', { filter: 'trilingual', query: '同位語' });
  assert.ok(detail);
  assert.equal(detail.totalMatched, 1);
  assert.equal(detail.units[0].witnesses.length, 3);
});
