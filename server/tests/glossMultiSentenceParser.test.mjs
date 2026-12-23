import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasSufficientScriptCoverage,
  parseGlossBlocksFromOutput,
} from '../dist/glossService.js';

const THREE_LINE_TANGUT = [
  '𗿻𘜾𗲠𘇂𗿼𗋚𗍊',
  '𗀘𗤋𘓁𗅉𗰖𗨨𗤋',
  '𘐩𗳆𗅋𗆼𘎟𗦇𗤋',
].join('\n');

test('parseGlossBlocksFromOutput parses multiple sentences inside ONE single ```gloss block', () => {
  const singleFenceOutput = [
    '```gloss',
    '\\num 第 1 句',
    '\\ex 𗿻𘜾𗲠𘇂𗿼𗋚𗍊',
    '\\gla 𗿻𘜾 𗲠𘇂 𗿼 𗋚 𗍊',
    '\\glb a b c d e',
    '\\glc 詞1 詞2 詞3 DIR- 動詞1',
    '\\ft "第一句譯文。"',
    '',
    '\\num 第 2 句',
    '\\ex 𗀘𗤋𘓁𗅉𗰖𗨨𗤋',
    '\\gla 𗀘𗤋 𘓁𗅉 𗰖 𗨨𗤋',
    '\\glb f g h i',
    '\\glc 詞4 詞5 詞6 詞7',
    '\\ft "第二句譯文。"',
    '',
    '\\num 第 3 句',
    '\\ex 𘐩𗳆𗅋𗆼',
    '\\gla 𘐩𗳆 𗅋 𗆼',
    '\\glb j k l',
    '\\glc 詞8 NEG- 動詞2',
    '\\ft "第三句譯文。"',
    '',
    '\\num 第 4 句',
    '\\ex 𘎟𗦇𗤋',
    '\\gla 𘎟 𗦇𗤋',
    '\\glb nṣaa̱² lli̱w²-me¹',
    '\\glc 祈願 NMLZ.PAT-NEG.EXIST',
    '\\ft "也沒有什麼可祈願的。"',
    '```',
  ].join('\n');

  const parsed = parseGlossBlocksFromOutput(singleFenceOutput);
  assert.equal(parsed.sentences.length, 4);
  assert.equal(parsed.sentences[0].num, '第 1 句');
  assert.equal(parsed.sentences[0].ex, '𗿻𘜾𗲠𘇂𗿼𗋚𗍊');
  assert.equal(parsed.sentences[1].num, '第 2 句');
  assert.equal(parsed.sentences[2].num, '第 3 句');
  assert.equal(parsed.sentences[3].num, '第 4 句');
  assert.equal(parsed.sentences[3].ex, '𘎟𗦇𗤋');
  assert.equal(hasSufficientScriptCoverage(THREE_LINE_TANGUT, parsed.sentences, 'tangut'), true);
});

test('parseGlossBlocksFromOutput parses separate ```gloss blocks and unfenced multi-sentence output', () => {
  const unfenced = [
    '\\ex 𗿻𘜾𗲠𘇂𗿼𗋚𗍊',
    '\\gla 𗿻𘜾 𗲠𘇂 𗿼 𗋚 𗍊',
    '\\glb a b c d e',
    '\\glc 詞1 詞2 詞3 DIR- 動詞1',
    '\\ft "句一"',
    '',
    '\\ex 𗀘𗤋𘓁𗅉𗰖𗨨𗤋',
    '\\gla 𗀘𗤋 𘓁𗅉 𗰖 𗨨𗤋',
    '\\glb f g h i',
    '\\glc 詞4 詞5 詞6 詞7',
    '\\ft "句二"',
  ].join('\n');

  const parsed = parseGlossBlocksFromOutput(unfenced);
  assert.equal(parsed.sentences.length, 2);
  assert.equal(parsed.sentences[0].ex, '𗿻𘜾𗲠𘇂𗿼𗋚𗍊');
  assert.equal(parsed.sentences[1].ex, '𗀘𗤋𘓁𗅉𗰖𗨨𗤋');
});

test('hasSufficientScriptCoverage rejects severely truncated Tangut gloss output', () => {
  const truncated = parseGlossBlocksFromOutput(
    '```gloss\n\\num 第 4 句\n\\ex 𘎟𗦇𗤋\n\\gla 𘎟 𗦇𗤋\n\\glb nṣaa̱² lli̱w²-me¹\n\\glc 祈願 NMLZ.PAT-NEG.EXIST\n\\ft "也沒有什麼可祈願的。"\n```',
  );
  assert.equal(truncated.sentences.length, 1);
  assert.equal(
    hasSufficientScriptCoverage(THREE_LINE_TANGUT, truncated.sentences, 'tangut'),
    false,
  );
});

test('parseGlossBlocksFromOutput preserves multi-line \\ex continuations instead of dropping lines 2..N', () => {
  const multilineEx = [
    '```gloss',
    '\\ex 𗿻𘜾𗲠𘇂𗿼𗋚𗍊',
    '𗀘𗤋𘓁𗅉𗰖𗨨𗤋',
    '𘐩𗳆𗅋𗆼𘎟𗦇𗤋',
    '\\gla 𗿻𘜾 𗲠𘇂',
    '\\glb qu̱¹-qae̱¹ ŋa̱¹-ġu̱²',
    '\\glc 鳳凰 空中',
    '\\ft "測試"',
    '```',
  ].join('\n');

  const parsed = parseGlossBlocksFromOutput(multilineEx);
  assert.equal(parsed.sentences.length, 1);
  assert.equal(
    parsed.sentences[0].ex,
    '𗿻𘜾𗲠𘇂𗿼𗋚𗍊 𗀘𗤋𘓁𗅉𗰖𗨨𗤋 𘐩𗳆𗅋𗆼𘎟𗦇𗤋',
  );
});
