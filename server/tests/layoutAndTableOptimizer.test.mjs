import test from 'node:test';
import assert from 'node:assert/strict';

import {
  alignExistingMarkdownTable,
  optimizeAcademicLayout,
  optimizeDocumentLayout,
} from '../dist/layoutOptimizer.js';
import { parseGeminiPairOutput } from '../dist/bilingualParser.js';

test('alignExistingMarkdownTable aligns ragged multi-script GFM tables and infers numeric/code alignment', () => {
  const ragged = [
    '| Series | Tangut | Count | Meaning |',
    '| --- | --- | --- | --- |',
    '| I | 𗈪 ja⁰- | 12 | upward |',
    '| II | 𘙌 kjɨ¹- | 104 | here, inside |',
  ];
  const aligned = alignExistingMarkdownTable(ragged);
  assert.equal(aligned.length, 4);
  assert.match(aligned[1], /^\| :[-]+: \| :[-]+ \| [-]+: \| :[-]+ \|$/);
  // All pipe columns align vertically
  assert.ok(aligned[0].startsWith('| ') && aligned[0].endsWith(' |'));
  assert.ok(aligned[2].includes('12'));
  assert.ok(aligned[3].includes('104'));
  // Idempotent
  assert.deepEqual(alignExistingMarkdownTable(aligned), aligned);
});

test('optimizeAcademicLayout converts morphological slot templates into centered Markdown tables', () => {
  const slideEn = [
    '• The Tangut verbs are characterised by their templatic morphology, as is the case of other Gyalrongic',
    'languages. Although no consensus has been fully reached on the complete template, it is agreed that',
    'there are three preverbal slots:',
    '(1) ‑3 ‑2 ‑1 0 ...',
    'directional negative modal (?) stem',
  ].join('\n');

  const outEn = optimizeAcademicLayout(slideEn, { isSlide: true });
  assert.ok(outEn.startsWith('- The Tangut verbs are characterised by their templatic morphology, as is the case of other Gyalrongic languages.'));
  assert.match(outEn, /\|\s+\|\s+‑3\s+\|\s+‑2\s+\|\s+‑1\s+\|\s+0\s+\|\s+\.\.\.\s+\|/);
  assert.ok(outEn.includes('directional'));
  assert.ok(outEn.includes('modal (?)'));
  assert.ok(outEn.includes('stem'));
  assert.match(outEn, /\| :-+: \| :-+: \|/);
  // Idempotent
  assert.equal(optimizeAcademicLayout(outEn, { isSlide: true }), outEn);

  const slideZh = [
    '• 與其他嘉絨語支語言一樣，動詞前有三個槽位：',
    '(1) ‑3\u3000\u3000\u3000‑2\u3000\u3000\u3000‑1\u3000\u3000\u30000\u3000...',
    '\u3000趨向前綴\u3000否定\u3000情態（？）\u3000詞幹',
  ].join('\n');
  const outZh = optimizeAcademicLayout(slideZh, { isSlide: true });
  assert.ok(outZh.includes('趨向前綴'));
  assert.ok(outZh.includes('情態（？）'));
  assert.match(outZh, /\| :-+: \| :-+: \|/);
});

test('optimizeAcademicLayout converts captioned PDF directional prefix table (with merged Roman series) to aligned GFM table', () => {
  const slide4En = [
    '• According to the received theory, there are two series of directional prefixes contrasting in perfective',
    'and optative.',
    'Table: Tangut directional prefixes',
    'DiR1:PFV DiR2:OPT Direction',
    '𗈪 ja⁰‑ 𗭊 ˑjij¹‑ upward',
    'I',
    '𗱢 nja¹‑ 𘀆 njij²‑ downward',
    '𘙌 kjɨ¹‑ 𘊐 kjij¹‑ here, inside',
    'II',
    '𗋚 wjɨ²‑ 𗘯 wjij²‑ there, outside',
    'IV 𘙇 rjɨr²‑ 𗏺 rjijr²‑ neutral',
  ].join('\n');

  const outEn = optimizeAcademicLayout(slide4En, { isSlide: true });
  assert.ok(outEn.includes('**Table: Tangut directional prefixes**'));
  assert.ok(outEn.includes('| Series'));
  assert.ok(outEn.includes('𗈪 ja⁰‑'));
  assert.match(outEn, /\|\s+I\s+\|/);
  assert.match(outEn, /\|\s+II\s+\|/);
  assert.match(outEn, /\|\s+IV\s+\|/);
  assert.equal(optimizeAcademicLayout(outEn, { isSlide: true }), outEn);

  const slide4Zh = [
    '• 依據傳統學說，趨向前綴分為兩個系列。',
    '表：西夏語趨向前綴',
    '\u3000\u3000DIR1:PFV\u3000\u3000DIR2:OPT\u3000\u3000方向',
    'I\u3000𗈪 ja⁰‑\u3000\u3000𗭊 ˑjij¹‑\u3000\u3000向上',
    '\u3000\u3000𗱢 nja¹‑\u3000\u3000𘀆 njij²‑\u3000\u3000向下',
    'II\u3000𘙌 kjɨ¹‑\u3000\u3000𘊐 kjij¹‑\u3000\u3000此處、向內',
  ].join('\n');

  const outZh = optimizeAcademicLayout(slide4Zh, { isSlide: true });
  assert.ok(outZh.includes('**表：西夏語趨向前綴**'));
  assert.ok(outZh.includes('|     | DIR1:PFV'));
  assert.ok(outZh.includes('此處、向內'));
  assert.equal(optimizeAcademicLayout(outZh, { isSlide: true }), outZh);
});

test('optimizeAcademicLayout reflows messy Slide 6 wraps while separating bullets, quotes, and citations', () => {
  const slide6 = [
    '• Fortunately, not all of such examples are two real directional prefixes. For the case of 𘙇𗋚 rjɨr²‑wjɨ²‑,',
    'JACQUES (2014) proposed that 𗋚 wjɨ²‑ is, in fact, a reduplicated syllable of the verb 𘃡 wji¹ ‘to do’.',
    '(5) Tous les exemples présentent la forme 𘙇𗋚𘃡 rjɨr²‑wjɨ²‑wji¹ avec le verbe 5113 𘃡 wji¹ (1.10) “faire”.',
    'Le préfixe directionnel habituel de ce verbe est 0795 𘙇 rjɨr² (2.77) comme l’illustrent les exemples',
    '131 p.175 et 33 p.63.',
    'Guillaume JACQUES 2014: Esquisse de phonologie et de morphologie historique du tangoute. (= Languages of',
    'Asia 12). Leiden, 271',
  ].join('\n');

  const out = optimizeAcademicLayout(slide6, { isSlide: true });
  assert.ok(out.includes('- Fortunately, not all of such examples are two real directional prefixes. For the case of 𘙇𗋚 rjɨr²‑wjɨ²‑, JACQUES (2014)'));
  assert.ok(out.includes('\n\n(5) Tous les exemples'));
  assert.ok(out.includes('comme l’illustrent les exemples 131 p.175 et 33 p.63.'));
  assert.ok(out.includes('\n\nGuillaume JACQUES 2014: Esquisse de phonologie et de morphologie historique du tangoute. (= Languages of Asia 12). Leiden, 271'));
});

test('optimizeAcademicLayout strictly preserves fenced ```gloss blocks and 3-line interlinear examples', () => {
  const glossDoc = [
    '```gloss',
    '\\ex 𗫂𘒣𗡼',
    '\\gla 𗫂 𘒣 𗡼',
    '\\glb ta¹ da̱h² ber²',
    '\\glc TOP =QUOT 助',
    '\\ft 「者」是語助詞。',
    '```',
  ].join('\n');
  assert.equal(optimizeAcademicLayout(glossDoc), glossDoc);

  const interlinear = [
    '(3) 𗏁𗰗 𗑱 𗣫 𘙌 𗋚 𗦎。',
    'ŋwə¹.ɣạ² kja² tsəj¹ kjɨ¹‑ wjɨ²‑ rar²',
    'five‑ten kalpa small DiR1:PFV‑ DiR1:OUTSiDE‑ pass',
    '‘Fifty small kalpas passed.’ (Saddharmapuṇḍarīka)',
  ].join('\n');
  assert.equal(optimizeAcademicLayout(interlinear, { isSlide: true }), interlinear);

  // Multi-space-aligned interlinear IPA + gloss transcription lines (e.g. docx-wulei-fajie) must NEVER become GFM tables
  const multiSpaceIpa = [
    '𗋕𗹙𘎟𗡶𗫂𗦫𗫴𘍞𗋅𗄭𘃪𘀼𘎪。',
    'tha¹ rtser¹ nṣaa̱²=śe¹    =ta¹    yiw¹ mma¹ wo̱h¹ lwu̱¹ dzəh² dźwa¹ ni̱h¹ ntshe¹',
    'so̱ṃh¹ do̱¹ ŋwə̱¹ do̱¹ ŋwə̱¹ qae̱h²=nə² mi¹-rdźər¹    śwo² tsheh²=si² vwi̱²',
    'DEM= 大圆满   CONJ 有情 利益=CAUS',
  ].join('\n');
  const outIpa = optimizeAcademicLayout(multiSpaceIpa);
  assert.ok(!outIpa.includes('| :---'), 'Interlinear IPA/gloss lines must never be converted to Markdown tables');
});

test('optimizeDocumentLayout fixes misclassified numbered-example slide headings while preserving IDs and notes', () => {
  const doc = {
    id: 'test-slide-doc',
    title: 'Test Slides',
    sourceLang: 'en',
    domain: 'linguistics',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    paragraphs: [
      {
        id: 'p-1',
        index: 0,
        kind: 'heading',
        headingLevel: 2,
        pageRange: 'Slide 13',
        source: '(14) 𗖏 [𗾖𗸱]A [𗸅𗊛𘝞]P 𘙇 𗋚 𘃡 𘝨，',
        translation: '(14) 𗖏 [𗾖𗸱]A [𗸅𗊛𘝞]P 𘙇 𗋚 𘃡 𘝨，',
        userNote: 'Important note to keep',
        bookmarked: true,
      },
    ],
  };

  const res = optimizeDocumentLayout(doc);
  assert.equal(res.changedCount, 1);
  assert.equal(res.document.paragraphs[0].id, 'p-1');
  assert.equal(res.document.paragraphs[0].kind, 'paragraph');
  assert.equal(res.document.paragraphs[0].userNote, 'Important note to keep');
  assert.equal(res.document.paragraphs[0].bookmarked, true);
});

test('parseGeminiPairOutput auto-aligns tables emitted during PDF/PPT translation', () => {
  const gemini = `<<<PAIR kind="paragraph" page="Slide 4">>>
<<<SOURCE>>>
Table: Prefixes
| Series | Form |
| --- | --- |
| I | 𗈪 ja⁰- |
<<<TRANSLATION>>>
表：前綴
| 組別 | 形式 |
| --- | --- |
| I | 𗈪 ja⁰- |
<<<END>>>`;

  const items = parseGeminiPairOutput(gemini, 0, 'Slide 4');
  assert.equal(items.length, 1);
  assert.match(items[0].source, /\| :-+: \| :---+ \|/);
  assert.match(items[0].translation, /\| :-+: \| :---+ \|/);
});
