import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-ud-syntax-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const {
  listUdTreebanks,
  searchUdTreebank,
  compareUdTreebanks,
  getCrossLinguisticUdMatrix,
  uploadCustomUdTreebank,
  exportUdTreebankConllu,
  deleteCustomUdTreebank,
} = await import('../dist/udSyntaxService.js');

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Loads all bundled UD treebanks including Tangut subcorpora and comparative languages', () => {
  const tbs = listUdTreebanks();
  const byId = Object.fromEntries(tbs.map((t) => [t.id, t]));

  assert.equal(byId.txg_mica.sentenceCount, 503);
  assert.equal(byId.txg_lotus.sentenceCount, 84);
  assert.equal(byId.txg_avatamsaka.sentenceCount, 419);
  assert.ok(byId.lzh_kyoto.sentenceCount > 1000);
  assert.ok(byId.zh_gsd.sentenceCount >= 500);
  assert.ok(byId.sa_ufal.sentenceCount >= 200);
  assert.ok(byId.pi_palicanon.sentenceCount >= 200);
});

test('Grew-match engine accurately matches verb-object, case postpositions, precedence, and without clauses', () => {
  // 1. Verb-object query on Tangut MiCA
  const ovRes = searchUdTreebank({
    treebankId: 'txg_mica',
    grewQuery: 'pattern { H [upos=VERB]; D [upos=NOUN|PRON]; H -[obj]-> D }',
    limit: 20,
  });
  assert.equal(ovRes.parseError, undefined);
  assert.ok(ovRes.matchedSentenceCount > 100);
  assert.ok(ovRes.orderSummary);
  // Tangut is strongly OV (obj before VERB > 90%)
  assert.ok(ovRes.orderSummary.depBeforeHeadPct > 90);

  // 2. Postpositional case markers: NOUN << ADP
  const postpRes = searchUdTreebank({
    treebankId: 'txg_mica',
    grewQuery: 'pattern { N [upos=NOUN|PRON]; P [upos=ADP]; N -[case]-> P; N << P }',
    limit: 10,
  });
  assert.ok(postpRes.matchedSentenceCount > 50);
  assert.equal(postpRes.orderSummary?.depBeforeHead, 0);
  assert.ok((postpRes.orderSummary?.headBeforeDep || 0) > 50);

  // 3. `without` negative constraint filters out verbs with explicit subjects
  const allObj = searchUdTreebank({
    treebankId: 'txg_lotus',
    grewQuery: 'pattern { V [upos=VERB]; O [upos=NOUN]; V -[obj]-> O }',
  });
  const noSubjObj = searchUdTreebank({
    treebankId: 'txg_lotus',
    grewQuery: 'pattern { V [upos=VERB]; O [upos=NOUN]; V -[obj]-> O } without { S; V -[nsubj]-> S }',
  });
  assert.ok(allObj.totalMatchInstances > noSubjObj.totalMatchInstances);
  assert.ok(noSubjObj.totalMatchInstances > 0);
});

test('Dual-sutra comparison & cross-linguistic UD typology produce valid linguistic profiles', () => {
  const cmp = compareUdTreebanks('txg_lotus', 'txg_avatamsaka');
  assert.equal(cmp.a.sentenceCount, 84);
  assert.equal(cmp.b.sentenceCount, 419);
  assert.ok(cmp.a.topCaseMarkers.length > 0);
  assert.ok(cmp.b.topVerbFrames.length > 0);
  assert.ok(cmp.deprelDiff.length > 10);

  const matrix = getCrossLinguisticUdMatrix();
  const byId = Object.fromEntries(matrix.treebanks.map((t) => [t.treebankId, t]));
  const getMetric = (tbId, key) => byId[tbId].wordOrder.find((w) => w.key === key)?.featurePct;

  // Typological sanity check: Tangut is overwhelmingly OV & postpositional; Classical Chinese is predominantly VO
  assert.ok(getMetric('txg_mica', 'ov') > 90);
  assert.ok(getMetric('txg_mica', 'adp') > 90);
  assert.ok(getMetric('lzh_kyoto', 'ov') < 30);
  assert.ok(getMetric('zh_gsd', 'ov') < 20);
});

test('Custom .conllu treebank upload, search, export, and deletion work end-to-end', () => {
  const sampleTibetanConllu = [
    '# sent_id = tib_sample_0001',
    '# text = སངས་རྒྱས་ཀྱིས་ཆོས་བསྟན་ཏོ།',
    '# text_en = The Buddha taught the Dharma.',
    '1\tསངས་རྒྱས་\tསངས་རྒྱས་\tNOUN\t_\t_\t4\tnsubj\t_\tLTranslit=sangs-rgyas|Gloss=Buddha',
    '2\tཀྱིས་\tཀྱིས་\tADP\t_\tCase=Erg\t1\tcase\t_\tLTranslit=kyis|Gloss=ERG',
    '3\tཆོས་\tཆོས་\tNOUN\t_\t_\t4\tobj\t_\tLTranslit=chos|Gloss=Dharma',
    '4\tབསྟན་\tསྟོན་\tVERB\t_\t_\t0\troot\t_\tLTranslit=bstan|Gloss=teach.PST',
    '5\tཏོ།\tཏོ\tPART\t_\t_\t4\tdiscourse\t_\tLTranslit=to|Gloss=SFP',
  ].join('\n');

  const created = uploadCustomUdTreebank({
    name: 'Classical Tibetan Sample',
    language: 'Classical Tibetan',
    languageCode: 'xct',
    family: 'Sino-Tibetan / Tibetic',
    conlluContent: sampleTibetanConllu,
  });

  assert.equal(created.sentenceCount, 1);
  assert.equal(created.tokenCount, 5);

  const searchRes = searchUdTreebank({
    treebankId: created.id,
    grewQuery: 'pattern { N [upos=NOUN]; P [upos=ADP, Case=Erg]; N -[case]-> P; N << P }',
  });
  assert.equal(searchRes.matchedSentenceCount, 1);

  const exported = exportUdTreebankConllu(created.id);
  assert.ok(exported?.content.includes('tib_sample_0001'));

  assert.equal(deleteCustomUdTreebank(created.id), true);
  assert.equal(listUdTreebanks().some((t) => t.id === created.id), false);
});
