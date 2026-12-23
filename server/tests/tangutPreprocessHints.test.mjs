import assert from 'node:assert/strict';
import test from 'node:test';
import { preprocessWithVakbod } from '../dist/glossService.js';

test('Tangut preprocessWithVakbod populates GX2024.11 compound and single-char dictionary hints', async () => {
  const sample = '𗿻𘜾𗲠𘇂𗿼𗋚𗍊\n𗀘𗤋𘓁𗅉𗰖𗨨𗤋';
  const pre = await preprocessWithVakbod(sample, 'tangut');

  assert.equal(pre.script, 'tangut');
  assert.equal(pre.usedVakbod, true);
  assert.ok(pre.tangutHints && pre.tangutHints.length > 0, 'tangutHints must not be empty');
  assert.match(pre.tangutHints, /𗿻𘜾=qu̱¹-qae̱¹\(凤凰\)/, 'compound 𗿻𘜾 must include 凤凰 hint');
  assert.match(pre.tangutHints, /𗲠𘇂=ŋa̱¹-ġu̱²\(空中\)/, 'compound 𗲠𘇂 must include 空中 hint');
  assert.match(pre.tangutHints, /𗿼=dźwoṃ¹\([^)]*鸟/, 'single char 𗿼 must include CHARACTER_DATA bird/fly hint');
  assert.match(pre.tangutHints, /𗀘=thwə¹\([^)]*遇/, 'single char 𗀘 must include CHARACTER_DATA hint');
});
