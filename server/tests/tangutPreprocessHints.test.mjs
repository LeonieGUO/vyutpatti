import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { getGlossCapabilities, preprocessWithVakbod } from '../dist/glossService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PHILOLOGY_ROOT = path.resolve(__dirname, '../philology');

test('TangutDatabase loads both WORD_DATA and CHARACTER_DATA and emits token/pron/cn fields', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-tangut-test-'));
  const dbPath = path.join(tmpDir, 'tgt_data.db');
  const tsvPath = path.join(tmpDir, 'pron.tsv');
  try {
    fs.writeFileSync(
      tsvPath,
      [
        'unicode\tli\tGHC\tGX202411\tGX202404\tGX2021\thomophones\tsea',
        '𗿻\t2267\tku¹\tqu̱¹\t\t\t5\t1.04',
        '𘜾\t0264\tkiej¹\tqae̱¹\t\t\t5\t1.34',
        '𗿼\t2262\tdźjwow¹\tdźwoṃ¹\t\t\t7\t杂平7',
      ].join('\n'),
      'utf-8',
    );

    const pyCode = `
import json, sqlite3, sys
from pathlib import Path
from src.tangut import TangutDatabase

db_path, tsv_path = Path(sys.argv[1]), Path(sys.argv[2])
con = sqlite3.connect(str(db_path))
con.execute('CREATE TABLE WORD_DATA (word TEXT, GX TEXT, GHC TEXT, explanationEN TEXT, explanationCN TEXT)')
con.execute('CREATE TABLE CHARACTER_DATA (character TEXT, GX TEXT, GHC TEXT, explanationEN TEXT, explanationCN TEXT)')
con.execute('INSERT INTO WORD_DATA VALUES ("𗿻𘜾", "qu̱¹.qae̱¹", "ku¹.kiej¹", "phoenix", "凤凰")')
con.execute('INSERT INTO CHARACTER_DATA VALUES ("𗿼", "dźwoṃ¹", "dźjwow¹", "bird", "鸟禽、飞腾")')
con.commit()
con.close()

tdb = TangutDatabase(pron_tsv=tsv_path, lexicon_db=db_path)
ann = tdb.segment_and_annotate("𗿻𘜾𗿼", system="GX")
print(json.dumps(ann, ensure_ascii=False))
`;
    const out = execFileSync('python3', ['-c', pyCode, dbPath, tsvPath], {
      cwd: PHILOLOGY_ROOT,
      encoding: 'utf-8',
    }).trim();
    const ann = JSON.parse(out);
    assert.equal(ann.tokens.length, 2);
    assert.equal(ann.tokens[0].token, '𗿻𘜾');
    assert.equal(ann.tokens[0].pron, 'qu̱¹-qae̱¹');
    assert.equal(ann.tokens[0].cn, '凤凰');
    assert.equal(ann.tokens[1].token, '𗿼');
    assert.equal(ann.tokens[1].pron, 'dźwoṃ¹');
    assert.match(ann.tokens[1].cn, /鸟/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Tangut preprocessWithVakbod populates GX2024.11 hints when local tgt_data.db is installed', async (t) => {
  const caps = getGlossCapabilities();
  if (!caps.hasTangutLocalDb) {
    t.skip('Optional local tgt_data.db is not bundled in CI checkout');
    return;
  }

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
