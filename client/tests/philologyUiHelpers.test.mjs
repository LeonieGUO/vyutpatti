import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BUNDLE_DIR = process.env.VYUTPATTI_CLIENT_TEST_BUNDLE_DIR;
assert.ok(BUNDLE_DIR, 'VYUTPATTI_CLIENT_TEST_BUNDLE_DIR must be set by run_client_tests.mjs');

const { applyFieldReducerAction } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'useReducerSetters.mjs')).href,
);
const {
  parseGlcTokens,
  parseGlossContent,
  parseGlossContentAll,
  toAlignedPlainText,
  toLatexExpex,
  toTypstLeipzig,
  visualDisplayWidth,
} = await import(pathToFileURL(path.join(BUNDLE_DIR, 'glossBlock.mjs')).href);
const {
  DEFAULT_ANCIENT_LAYOUT,
  hasTibetanChars,
  parseVrainInlineSegments,
  toChineseFolioNumber,
  typesetAncientBook,
} = await import(pathToFileURL(path.join(BUNDLE_DIR, 'ancientBookTypesetter.mjs')).href);
const { computeQuickTypology, parseConllu, runStaticGrewSearch } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'staticUdEngine.mjs')).href,
);
const { formatGlossExport } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'staticGlossExportBar.mjs')).href,
);

test('applyFieldReducerAction handles SET, functional updaters, PATCH, and Object.is no-ops', () => {
  const s0 = { count: 1, label: 'init', open: false };
  assert.equal(applyFieldReducerAction(s0, { type: 'SET', key: 'count', value: 1 }), s0);

  const s1 = applyFieldReducerAction(s0, { type: 'SET', key: 'count', value: (v) => v + 2 });
  assert.equal(s1.count, 3);
  assert.equal(s1.label, 'init');

  const s2 = applyFieldReducerAction(s1, { type: 'PATCH', patch: { label: 'ready', open: true } });
  assert.deepEqual(s2, { count: 3, label: 'ready', open: true });
});

test('parseGlcTokens unwraps bracketed phrases and splits whitespace-delimited gloss tokens', () => {
  assert.deepEqual(parseGlcTokens('[金剛] [智] =TOP 說.PFV'), ['金剛', '智', '=TOP', '說.PFV']);
  assert.deepEqual(parseGlcTokens('buddha [智慧 光明] -OBJ'), ['buddha', '智慧 光明', '-OBJ']);
});

test('parseGlossContent and parseGlossContentAll parse single and multi-sentence Leipzig blocks', () => {
  const single = [
    '\\num (1)',
    '\\ex 𗍥𘟙 𗫂',
    '\\gla 𗍥𘟙 𗫂',
    '\\glb dźjij¹-tsja¹ tja¹',
    '\\glc 金剛 =TOP',
    '\\ft 金剛（話題標記）',
  ].join('\n');
  const parsed = parseGlossContent(single);
  assert.equal(parsed.num, '(1)');
  assert.equal(parsed.aligned, true);
  assert.deepEqual(parsed.glaTokens, ['𗍥𘟙', '𗫂']);
  assert.deepEqual(parsed.glbTokens, ['dźjij¹-tsja¹', 'tja¹']);
  assert.deepEqual(parsed.glcTokens, ['金剛', '=TOP']);
  assert.equal(parsed.ft, '金剛（話題標記）');

  const multi = `${single}\n\n\\ex 𗃣\n\\gla 𗃣\n\\glb bju²\n\\glc 佛\n\\ft 佛`;
  const all = parseGlossContentAll(multi);
  assert.equal(all.length, 2);
  assert.deepEqual(all[1].glaTokens, ['𗃣']);
});

test('toLatexExpex, toTypstLeipzig, toAlignedPlainText, and visualDisplayWidth format glosses cleanly', () => {
  const parsed = parseGlossContent(
    '\\ex 𗍥𘟙 𗫂\n\\gla 𗍥𘟙 𗫂\n\\glb dźjij¹-tsja¹ tja¹\n\\glc 金剛 =TOP\n\\ft 金剛',
  );
  const latex = toLatexExpex(parsed);
  assert.match(latex, /\\begingl/);
  assert.match(latex, /\\glc 金剛 =TOP/);

  const typst = toTypstLeipzig(parsed, false);
  assert.match(typst, /#example\(/);
  assert.match(typst, /\[𗍥𘟙\]/);
  assert.match(typst, /#smallcaps\[=top\]/);

  const plain = toAlignedPlainText(parsed);
  assert.ok(plain.includes('𗍥𘟙'));
  assert.ok(plain.includes('金剛'));

  assert.equal(visualDisplayWidth('abc'), 3);
  assert.equal(visualDisplayWidth('𗍥𘟙'), 4);
});

test('toChineseFolioNumber and hasTibetanChars handle classical folio numerals and script detection', () => {
  assert.equal(toChineseFolioNumber(1), '一');
  assert.equal(toChineseFolioNumber(10), '十');
  assert.equal(toChineseFolioNumber(23), '二十三');
  assert.equal(hasTibetanChars('རྡོ་རྗེ'), true);
  assert.equal(hasTibetanChars('𗍥𘟙 金剛'), false);
});

test('parseVrainInlineSegments parses normal text, lacunae, and warichu interlinear notes', () => {
  const segs = parseVrainInlineSegments('𗍥𘟙【小字雙行夾注】□𗫂', {
    ...DEFAULT_ANCIENT_LAYOUT,
    enableMarkup: true,
  });
  assert.ok(segs.length >= 3);
  assert.ok(segs.some((s) => s.type === 'warichu'));
  assert.ok(segs.some((s) => s.type === 'lacuna'));
});

test('typesetAncientBook paginates lines into right-to-left woodblock folios with page breaks', () => {
  const edition = typesetAncientBook({
    title: '測試刻本',
    rawText: '𗍥𘟙𗫂𗃣\n𗫂𗃣𗍥𘟙\n%\n𗃣𗍥𘟙',
    columnsPerHalfPage: 4,
    charsPerColumn: 12,
    layout: DEFAULT_ANCIENT_LAYOUT,
  });
  assert.equal(edition.title, '測試刻本');
  assert.ok(edition.folios.length >= 2);
  assert.ok(edition.folios[0].rightHalf.length >= 2);
});

test('staticUdEngine parses CoNLL-U, runs Grew-match queries, and computes OV/postposition typology', () => {
  const conllu = [
    '# sent_id = test-01',
    '# text = 𗍥𘟙 𗗙 𗋽',
    '1\t𗍥𘟙\t𗍥𘟙\tNOUN\t_\t_\t3\tobj\t_\tTranslit=dźjij-tsja|Gloss=diamond',
    '2\t𗗙\t𗗙\tADP\t_\t_\t1\tcase\t_\tTranslit=jij|Gloss=OBJ',
    '3\t𗋽\t𗋽\tVERB\t_\t_\t0\troot\t_\tTranslit=tsji|Gloss=say',
  ].join('\n');

  const sentences = parseConllu(conllu, 'txg_mica');
  assert.equal(sentences.length, 1);
  assert.equal(sentences[0].tokens.length, 3);

  const search = runStaticGrewSearch(
    sentences,
    'pattern { H [upos=VERB]; D [upos=NOUN|PRON]; H -[obj]-> D }',
    '',
  );
  assert.equal(search.matches.length, 1);
  assert.equal(search.orderSummary?.pct, 100);

  const typo = computeQuickTypology(sentences);
  assert.equal(typo.ovPct, 100);
  assert.equal(typo.postpPct, 100);
});

test('formatGlossExport generates Obsidian, LaTeX, Typst, and aligned TXT outputs', () => {
  const sample = {
    num: '1',
    ex: '𗍥𘟙 𗫂',
    tokens: [
      ['𗍥𘟙', 'dźjij¹-tsja¹', '金剛'],
      ['𗫂', 'tja¹', '=TOP'],
    ],
    ft: '金剛',
  };
  assert.match(formatGlossExport(sample, 'obsidian'), /^```gloss/);
  assert.match(formatGlossExport(sample, 'latex'), /\\textsc\{TOP\}/);
  assert.match(formatGlossExport(sample, 'typst'), /#example\(\(/);
  assert.match(formatGlossExport(sample, 'txt'), /譯文：金剛/);
});
