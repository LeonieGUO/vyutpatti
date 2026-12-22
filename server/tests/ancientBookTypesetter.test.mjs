import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';

import {
  deleteCustomAncientBook,
  extractTextForAncientBook,
  getAncientBookById,
  listAncientBooks,
  saveCustomAncientBook,
} from '../dist/ancientBookService.js';

test('Custom ancient book CRUD and multi-format transcription extraction work cleanly', async () => {
  const prevEnv = process.env.VYUTPATTI_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-ancient-typesetter-'));
  try {
    process.env.VYUTPATTI_DATA_DIR = tmpDir;

    // 1. Multi-format extraction: .md / .txt / Leilin-style .csv / .json
    const mdExtracted = await extractTextForAncientBook(
      Buffer.from('# 《𗢳𗗚𗵃𘟙》\n𘌽𗍊𗔘𗧓：【如是我聞】\n', 'utf-8'),
      'dragon_king.md',
    );
    assert.equal(mdExtracted.ext, '.md');
    assert.equal(mdExtracted.suggestedTitle, 'dragon_king');
    assert.ok(mdExtracted.tangutCharCount >= 8);

    const csvRaw = [
      'No,LFW,character,GHC,GX,rhyme,meaning,page number,character number',
      '1,3017,𗴮,djịj¹,deh¹,1.61,類,03.01A.1,1',
      '2,3890,𘊳,bo¹,bo̱¹,1.49,林,03.01A.1,2',
      '3,0902,𘞌,źjɨr¹,rźər¹,1.86,實,03.01A.2,1',
    ].join('\n');
    const csvExtracted = await extractTextForAncientBook(Buffer.from(csvRaw, 'utf-8'), 'leilin.csv');
    assert.equal(csvExtracted.text, '𗴮𘊳\n𘞌');
    assert.equal(csvExtracted.tangutCharCount, 3);

    const jsonExtracted = await extractTextForAncientBook(
      Buffer.from(JSON.stringify({ rawSourceText: '𗹦𗼻𗯨𗐯𗂥@𗾔𗼑𗉘𘝨𗜓' }), 'utf-8'),
      'suijin.json',
    );
    assert.equal(jsonExtracted.tangutCharCount, 10);

    // 2. Save, retrieve, list, and delete custom ancient book
    const saved = saveCustomAncientBook({
      id: 'custom-test-edition',
      title: '測試西夏文豎排本',
      tangutTitle: '𗢳𗗚𗵃𘟙',
      runningTitle: '𗵃𘟙',
      hasCenterSpine: true,
      sourceDoc: '測試西夏文豎排本',
      isCustom: true,
      rawSourceText: '𘌽𗍊𗔘𗧓【如是我聞】',
      columnsPerHalfPage: 6,
      charsPerColumn: 16,
      folios: [
        {
          folioNumber: 1,
          folioLabel: '一',
          section: '卷第一',
          rightHalf: [
            {
              id: 'c1',
              kind: 'couplet',
              text: '𘌽𗍊𗔘𗧓【如是我聞】',
              entryKeys: [],
            },
          ],
          leftHalf: [],
        },
      ],
      updatedAt: new Date().toISOString(),
    });

    assert.equal(saved.id, 'custom-test-edition');
    assert.equal(saved.isCustom, true);

    const loaded = getAncientBookById('custom-test-edition');
    assert.ok(loaded);
    assert.equal(loaded.title, '測試西夏文豎排本');
    assert.equal(loaded.rawSourceText, '𘌽𗍊𗔘𗧓【如是我聞】');

    const listed = listAncientBooks();
    assert.ok(listed.some((b) => b.id === 'custom-test-edition'));

    const del = deleteCustomAncientBook('custom-test-edition');
    assert.equal(del.deleted, true);
    assert.equal(getAncientBookById('custom-test-edition'), null);
  } finally {
    if (prevEnv === undefined) delete process.env.VYUTPATTI_DATA_DIR;
    else process.env.VYUTPATTI_DATA_DIR = prevEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
