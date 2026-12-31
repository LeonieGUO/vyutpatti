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
