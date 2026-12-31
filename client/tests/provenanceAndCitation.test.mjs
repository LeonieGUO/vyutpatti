import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BUNDLE_DIR = process.env.VYUTPATTI_CLIENT_TEST_BUNDLE_DIR;
assert.ok(BUNDLE_DIR, 'VYUTPATTI_CLIENT_TEST_BUNDLE_DIR must be set by run_client_tests.mjs');

const {
  classifyExampleProvenance,
  buildEntryCitation,
  buildErratumUrl,
} = await import(pathToFileURL(path.join(BUNDLE_DIR, 'provenanceAndCitation.mjs')).href);

test('classifyExampleProvenance distinguishes verified, scholar-cited, and machine drafts with model tags', () => {
  const verified = classifyExampleProvenance({ status: 'verified' });
  assert.equal(verified.tier, 'verified');
  assert.match(verified.labelZh, /已審定/);

  const scholar = classifyExampleProvenance({ status: 'imported', source: 'JAOS 2025' });
  assert.equal(scholar.tier, 'scholar-cited');
  assert.equal(scholar.modelTag, 'JAOS 2025');

  const machineDefault = classifyExampleProvenance({ status: 'draft', isMachineGenerated: true });
  assert.equal(machineDefault.tier, 'machine');
  assert.equal(machineDefault.modelTag, 'V4 MLX');
  assert.match(machineDefault.labelEn, /Machine · V4 MLX/);

  const machineOcr = classifyExampleProvenance({
    status: 'draft',
    model: 'mixocr-v4.9',
    isMachineGenerated: true,
  });
  assert.equal(machineOcr.tier, 'machine');
  assert.match(machineOcr.labelZh, /mixocr-v4\.9/);

  // Regression guard: machine-generated ancient books marked `imported` must still classify as `machine`, never `scholar-cited`
  const importedLeilinLlm = classifyExampleProvenance({
    status: 'imported',
    model: 'vyutpatti-tangut-4b-sft-v1.4-modern-zh',
  });
  assert.equal(importedLeilinLlm.tier, 'machine');
  assert.equal(importedLeilinLlm.modelTag, 'vyutpatti-tangut-4b-sft-v1.4-modern-zh');

  const importedMlx = classifyExampleProvenance({
    status: 'imported',
    model: 'mlx-lora:qwen25-3b-tangut-v4',
  });
  assert.equal(importedMlx.tier, 'machine');
});

test('buildEntryCitation generates stable IDs, permalinks, plain text & BibTeX across all resource kinds', () => {
  const han = buildEntryCitation({
    kind: 'han',
    headword: '𗫂',
    entryId: '0001',
    page: '第 1 冊第 12 頁',
    appVersion: '1.55.0',
    accessDate: '2026-12-29',
  });
  assert.equal(han.stableId, 'vyutpatti:han:0001');
  assert.ok(han.permalink.includes('#lexicon?q='));
  assert.match(han.plainTextEn, /10\.5281\/zenodo\.25386035/);
  assert.match(han.plainTextZh, /vyutpatti:han:0001/);
  assert.match(han.bibtex, /@misc\{vyutpatti_han_/);

  const bud = buildEntryCitation({
    kind: 'buddhist',
    headword: '𗍥𘟙',
    datasetVersion: 'v2.4.0',
    accessDate: '2026-12-29',
  });
  assert.equal(bud.stableId, 'vyutpatti:buddhist:U+17365_U+187D9');
  assert.match(bud.plainTextEn, /v2\.4\.0/);

  const cat = buildEntryCitation({
    kind: 'catalog',
    entryId: 'Tang. 2892',
    title: 'Mahāprajñāpāramitā',
    sourceLabel: 'IOM RAS',
    accessDate: '2026-12-29',
  });
  assert.equal(cat.stableId, 'vyutpatti:catalog:Tang.-2892');
  assert.ok(cat.permalink.includes('#catalog?q='));

  const wenhai = buildEntryCitation({
    kind: 'wenhai',
    headword: '𗫂',
    entryId: 'L56.161',
    page: 'L56.161',
    accessDate: '2026-12-29',
  });
  assert.equal(wenhai.stableId, 'vyutpatti:wenhai:L56.161');

  const errUrl = buildErratumUrl({
    kind: 'buddhist',
    headword: '𗍥𘟙',
  });
  assert.ok(errUrl.startsWith('https://github.com/LeonieGUO/vyutpatti/issues/new?'));
  assert.ok(errUrl.includes('template=lexicon-erratum.yml'));
  assert.ok(errUrl.includes('vyutpatti%3Abuddhist%3AU%2B17365_U%2B187D9'));
});
