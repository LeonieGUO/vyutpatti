import test from 'node:test';
import assert from 'node:assert/strict';
import {
  visualDisplayWidth,
  formatAlignedGlossMarkdownToTxt,
  buildManuscriptCollationTxtWithMeta,
} from '../dist/manuscriptCollationService.js';

test('visualDisplayWidth handles Tangut, CJK, ASCII, and combining diacritics accurately', () => {
  assert.equal(visualDisplayWidth('vi¹'), 3);
  assert.equal(visualDisplayWidth('𗉅𘉑𘆨'), 6); // 3 Tangut chars * 2 cols
  assert.equal(visualDisplayWidth('像身'), 4); // 2 CJK chars * 2 cols
  // Combining macron below (U+0331) must contribute 0 width
  assert.equal(visualDisplayWidth('swu̱²-lluh²'), 10);
  assert.equal(visualDisplayWidth('Caṇḍī(tsam-ti)'), 14);
});

test('formatAlignedGlossMarkdownToTxt aligns 4 lines (raw, gla, glb, glc) by exact visual column', () => {
  const md = [
    '```gloss',
    '\\num 俄31·6776 1b2',
    '\\ex 𗉅𘉑𘆨𗴭𘛽𗣼𘉐𘆄𗡙𘅝𘃡',
    '\\gla 𗉅𘉑𘆨 𗴭𘛽 𗣼𘉐𘆄 𗡙𘅝 𘃡',
    '\\glb tsa¹-mə¹-ti² swu̱²-lluh² tśha²-yuo¹=nə² yoṃ²-lwu² vi¹',
    '\\glc Caṇḍī(tsam-ti) 像身 功德=PL 讚慶 AUX',
    '\\ft 讚慶 Caṇḍī（tsam-ti）像身的諸多功德。',
    '```',
  ].join('\n');

  const { txt, count } = formatAlignedGlossMarkdownToTxt(md, {
    showExampleHeader: true,
    includeTranslation: true,
    columnGap: 2,
  });

  assert.equal(count, 1);
  const lines = txt.split('\n');
  assert.equal(lines.length, 6);
  assert.equal(lines[0], '[俄31·6776 1b2]');
  assert.equal(lines[1], '𗉅𘉑𘆨𗴭𘛽𗣼𘉐𘆄𗡙𘅝𘃡');
  assert.equal(lines[5], '譯文：讚慶 Caṇḍī（tsam-ti）像身的諸多功德。');

  // Verify every column starts at identical visual offset across gla, glb, glc
  const [glaLine, glbLine, glcLine] = [lines[2], lines[3], lines[4]];
  const tokensA = ['𗉅𘉑𘆨', '𗴭𘛽', '𗣼𘉐𘆄', '𗡙𘅝', '𘃡'];
  const tokensB = ['tsa¹-mə¹-ti²', 'swu̱²-lluh²', 'tśha²-yuo¹=nə²', 'yoṃ²-lwu²', 'vi¹'];
  const tokensC = ['Caṇḍī(tsam-ti)', '像身', '功德=PL', '讚慶', 'AUX'];

  const startVisualCol = (line, token) => {
    const idx = line.indexOf(token);
    assert.ok(idx >= 0, `Token ${token} not found in line: ${line}`);
    return visualDisplayWidth(line.slice(0, idx));
  };

  for (let i = 0; i < tokensA.length; i += 1) {
    const colA = startVisualCol(glaLine, tokensA[i]);
    const colB = startVisualCol(glbLine, tokensB[i]);
    const colC = startVisualCol(glcLine, tokensC[i]);
    assert.equal(colA, colB, `Column ${i} gla vs glb visual start mismatch`);
    assert.equal(colB, colC, `Column ${i} glb vs glc visual start mismatch`);
  }

  // Test strict 4-line mode (no header, no translation)
  const fourLine = formatAlignedGlossMarkdownToTxt(md, {
    showExampleHeader: false,
    includeTranslation: false,
    columnGap: 2,
  });
  assert.equal(fourLine.txt.split('\n').length, 4);
});

test('buildManuscriptCollationTxtWithMeta exports full book and single folio cleanly', () => {
  const sampleBook = {
    id: 'test6776',
    title: '《測試寫本》',
    tangutTitle: '𗉅𘉑𘆨',
    sourceDoc: '測試寫本',
    columnsPerHalfPage: 4,
    charsPerColumn: 12,
    folios: [
      {
        folioNumber: 1,
        folioLabel: '一',
        section: '卷首',
        rightHalf: [
          {
            id: 'c1',
            kind: 'main_title',
            text: '𗉅𘉑𘆨𗗙𗹢𘐡',
            label: '1b1',
            entryKeys: ['k1'],
          },
        ],
        leftHalf: [],
      },
      {
        folioNumber: 2,
        folioLabel: '二',
        section: '正文',
        rightHalf: [
          {
            id: 'c2',
            kind: 'couplet',
            text: '𘓱𗴺𗩨',
            label: '2a1',
            entryKeys: ['k2'],
          },
        ],
        leftHalf: [],
      },
    ],
  };

  const glossEntries = [
    {
      key: 'k1',
      glossMarkdown: [
        '```gloss',
        '\\num 1b1',
        '\\ex 𗉅𘉑𘆨𗗙𗹢𘐡',
        '\\gla 𗉅𘉑𘆨𗗙 𗹢𘐡',
        '\\glb tsa¹-mə¹-ti²=ye¹ doh²-ntśə¹',
        '\\glc Caṇḍī=GEN 修習次第',
        '\\ft Caṇḍī 的修習次第。',
        '```',
      ].join('\n'),
    },
  ];

  const fullRes = buildManuscriptCollationTxtWithMeta({
    book: sampleBook,
    scope: 'book',
    glossEntries,
  });
  assert.equal(fullRes.stats.folioCount, 2);
  assert.equal(fullRes.stats.glossCount, 1);
  assert.ok(fullRes.txt.includes('=== 第 一 葉 · 卷首 ==='));
  assert.ok(fullRes.txt.includes('=== 第 二 葉 · 正文 ==='));
  assert.ok(fullRes.txt.includes('𘓱𗴺𗩨')); // Un-glossed column still preserved

  const folioRes = buildManuscriptCollationTxtWithMeta({
    book: sampleBook,
    scope: 'folio',
    folioNumber: 1,
    includeTranslation: false,
    includeFolioHeaders: false,
    glossEntries,
  });
  assert.equal(folioRes.stats.folioCount, 1);
  assert.ok(!folioRes.txt.includes('譯文：'));
  assert.ok(!folioRes.txt.includes('=== 第 一 葉'));
});
