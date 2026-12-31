import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BUNDLE_DIR = process.env.VYUTPATTI_CLIENT_TEST_BUNDLE_DIR;
assert.ok(BUNDLE_DIR, 'VYUTPATTI_CLIENT_TEST_BUNDLE_DIR must be set by run_client_tests.mjs');

const { MODULE_TIERS, isExperimentalModule, listModulesByTier } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'featureTiers.mjs')).href,
);
const { useWorkspaceUiStore } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'useWorkspaceUiStore.mjs')).href,
);
const { INITIAL_COLLATION_STATE, collationViewReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'collationReducer.mjs')).href,
);
const { buildInitialLexiconState, lexiconLookupReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'lexiconLookupReducer.mjs')).href,
);
const { buildInitialSyntaxState, SYNTAX_STATE_KEYS, syntaxWorkbenchReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'syntaxWorkbenchReducer.mjs')).href,
);
const { buildInitialFloatingKbState, FLOATING_KB_STATE_KEYS, floatingKbReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'floatingKbReducer.mjs')).href,
);
const { buildInitialBridgeState, BRIDGE_STATE_KEYS, zeroTokenBridgeReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'zeroTokenBridgeReducer.mjs')).href,
);
const { INITIAL_CORPUS_STATE, CORPUS_STATE_KEYS, tangutCorpusReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'tangutCorpusReducer.mjs')).href,
);
const { INITIAL_APP_WORKSPACE_STATE, APP_WORKSPACE_STATE_KEYS, appWorkspaceReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'appWorkspaceReducer.mjs')).href,
);

test('featureTiers separates core Tangut philology modules from experimental/optional modules', () => {
  const core = listModulesByTier('core').map((m) => m.id);
  const exp = listModulesByTier('experimental').map((m) => m.id);

  for (const id of ['lexicon', 'corpus', 'catalog', 'collation', 'reader', 'ime', 'converter']) {
    assert.ok(core.includes(id), `Expected ${id} to be a core module`);
    assert.equal(isExperimentalModule(id), false);
  }
  for (const id of ['syntax', 'kb', 'notes', 'review', 'dw-blogs']) {
    assert.ok(exp.includes(id), `Expected ${id} to be an experimental module`);
    assert.equal(isExperimentalModule(id), true);
  }
  assert.equal(Object.keys(MODULE_TIERS).length, core.length + exp.length);
});

test('useWorkspaceUiStore manages modals, navigation, layout & experimental module toggle cleanly', () => {
  const s0 = useWorkspaceUiStore.getState();
  assert.equal(s0.mainView, 'home');
  assert.equal(s0.settingsOpen, false);

  s0.setMainView('lexicon');
  s0.setSettingsOpen(true);
  s0.setShowExperimentalModules(false);

  const s1 = useWorkspaceUiStore.getState();
  assert.equal(s1.mainView, 'lexicon');
  assert.equal(s1.settingsOpen, true);
  assert.equal(s1.showExperimentalModules, false);

  s1.toggleExperimentalModules();
  assert.equal(useWorkspaceUiStore.getState().showExperimentalModules, true);
});

test('collationViewReducer and lexiconLookupReducer handle SET, functional updaters & resets cleanly', () => {
  const c1 = collationViewReducer(INITIAL_COLLATION_STATE, { type: 'SET', key: 'zoomScale', value: 1.5 });
  assert.equal(c1.zoomScale, 1.5);
  const c2 = collationViewReducer(c1, { type: 'SET', key: 'zoomScale', value: (v) => v + 0.5 });
  assert.equal(c2.zoomScale, 2.0);
  const c3 = collationViewReducer(c2, { type: 'START_BOOK_LOAD' });
  assert.equal(c3.loadingDetail, true);
  assert.equal(c3.editingCol, false);

  const l0 = buildInitialLexiconState('𗫂', ['𗫂']);
  assert.equal(l0.query, '𗫂');
  const l1 = lexiconLookupReducer(l0, { type: 'SET', key: 'mobileTocOpen', value: true });
  assert.equal(l1.mobileTocOpen, true);
  const l2 = lexiconLookupReducer(l1, { type: 'RESET_TOC_ON_QUERY' });
  assert.equal(l2.mobileTocOpen, false);
  assert.equal(l2.activeAnchorId, '');
});

test('Phase 6 feature reducers preserve identity on no-op, support functional updates & cover all state keys', () => {
  const s0 = buildInitialSyntaxState('pattern { X [upos=NOUN] }');
  const s1 = syntaxWorkbenchReducer(s0, { type: 'SET', key: 'grewQuery', value: 'pattern { X [upos=VERB] }' });
  assert.equal(s1.grewQuery, 'pattern { X [upos=VERB] }');
  assert.equal(syntaxWorkbenchReducer(s1, { type: 'SET', key: 'grewQuery', value: 'pattern { X [upos=VERB] }' }), s1);
  assert.equal(SYNTAX_STATE_KEYS.length, Object.keys(s0).length);

  const kb0 = buildInitialFloatingKbState({ width: 420, height: 600, right: 20, bottom: 20 }, 'gemini-4-hydrogen', false);
  const kb1 = floatingKbReducer(kb0, { type: 'SET', key: 'input', value: '𗫂' });
  const kb2 = floatingKbReducer(kb1, { type: 'SET', key: 'input', value: (v) => `${v} 佛` });
  assert.equal(kb2.input, '𗫂 佛');
  assert.equal(FLOATING_KB_STATE_KEYS.length, Object.keys(kb0).length);

  const b0 = buildInitialBridgeState('Default instruction');
  const b1 = zeroTokenBridgeReducer(b0, { type: 'SET', key: 'bridgeEngine', value: 'agy-cli' });
  assert.equal(b1.bridgeEngine, 'agy-cli');
  assert.equal(BRIDGE_STATE_KEYS.length, Object.keys(b0).length);

  const tc1 = tangutCorpusReducer(INITIAL_CORPUS_STATE, { type: 'SET', key: 'limit', value: (n) => n + 30 });
  assert.equal(tc1.limit, 60);
  assert.equal(CORPUS_STATE_KEYS.length, Object.keys(INITIAL_CORPUS_STATE).length);

  const ws1 = appWorkspaceReducer(INITIAL_APP_WORKSPACE_STATE, { type: 'SET', key: 'navIndex', value: (n) => n + 1 });
  assert.equal(ws1.navIndex, 1);
  assert.equal(appWorkspaceReducer(ws1, { type: 'SET', key: 'navIndex', value: 1 }), ws1);
  assert.equal(APP_WORKSPACE_STATE_KEYS.length, Object.keys(INITIAL_APP_WORKSPACE_STATE).length);
});
