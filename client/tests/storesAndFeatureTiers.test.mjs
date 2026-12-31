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
const {
  buildInitialLiteratureReviewState,
  LITERATURE_REVIEW_STATE_KEYS,
  literatureReviewReducer,
} = await import(pathToFileURL(path.join(BUNDLE_DIR, 'literatureReviewReducer.mjs')).href);
const { buildInitialGlossStudioState, GLOSS_STUDIO_STATE_KEYS, glossStudioReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'glossStudioReducer.mjs')).href,
);
const { buildInitialParagraphCardState, PARAGRAPH_CARD_STATE_KEYS, paragraphCardReducer } =
  await import(pathToFileURL(path.join(BUNDLE_DIR, 'paragraphCardReducer.mjs')).href);
const { buildInitialHandwritingState, HANDWRITING_STATE_KEYS, handwritingReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'handwritingReducer.mjs')).href,
);
const { buildInitialKnowledgeBaseState, KNOWLEDGE_BASE_STATE_KEYS, knowledgeBaseReducer } =
  await import(pathToFileURL(path.join(BUNDLE_DIR, 'knowledgeBaseReducer.mjs')).href);
const { buildInitialImportModalState, IMPORT_MODAL_STATE_KEYS, importModalReducer } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'importModalReducer.mjs')).href,
);
const { allocateDots, DOT_TOTAL, formatByteSize, formatRecordCount } = await import(
  pathToFileURL(path.join(BUNDLE_DIR, 'libraryMeterHelpers.mjs')).href,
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

test('Phase 7 feature reducers & libraryMeterHelpers work cleanly across all keys and edge cases', () => {
  const lr0 = buildInitialLiteratureReviewState(['doc-1'], 'gemini-4-neon');
  const lr1 = literatureReviewReducer(lr0, { type: 'SET', key: 'topic', value: '西夏佛典' });
  assert.equal(lr1.topic, '西夏佛典');
  assert.equal(LITERATURE_REVIEW_STATE_KEYS.length, Object.keys(lr0).length);

  const gs0 = buildInitialGlossStudioState('tangut', 'agy:gemini-4-neon-low', '𗫂');
  const gs1 = glossStudioReducer(gs0, { type: 'SET', key: 'startNum', value: (n) => n + 4 });
  assert.equal(gs1.startNum, 5);
  assert.equal(GLOSS_STUDIO_STATE_KEYS.length, Object.keys(gs0).length);

  const pc0 = buildInitialParagraphCardState({ source: 'src', translation: 'tr', tags: ['a'] });
  const pc1 = paragraphCardReducer(pc0, { type: 'SET', key: 'editing', value: true });
  assert.equal(pc1.editing, true);
  assert.equal(PARAGRAPH_CARD_STATE_KEYS.length, Object.keys(pc0).length);

  const hw0 = buildInitialHandwritingState(['𗀀']);
  const hw1 = handwritingReducer(hw0, { type: 'SET', key: 'strokeCount', value: (n) => n + 3 });
  assert.equal(hw1.strokeCount, 3);
  assert.equal(HANDWRITING_STATE_KEYS.length, Object.keys(hw0).length);

  const kb0 = buildInitialKnowledgeBaseState({
    selectedDocIds: ['__standalone_notes__'],
    defaultModel: 'gemini-4-neon',
    defaultThinkingLevel: 'medium',
    useCloudStore: false,
  });
  const kb1 = knowledgeBaseReducer(kb0, { type: 'SET', key: 'subTab', value: 'search' });
  assert.equal(kb1.subTab, 'search');
  assert.equal(KNOWLEDGE_BASE_STATE_KEYS.length, Object.keys(kb0).length);

  const im0 = buildInitialImportModalState('folder-1');
  const im1 = importModalReducer(im0, { type: 'SET', key: 'tab', value: 'pdf' });
  assert.equal(im1.tab, 'pdf');
  assert.equal(im1.folderId, 'folder-1');
  assert.equal(IMPORT_MODAL_STATE_KEYS.length, Object.keys(im0).length);

  const dots = allocateDots(
    [
      { id: 'a', labelZh: 'A', labelEn: 'A', value: 1, sharePct: 0.1, detailZh: '', detailEn: '' },
      { id: 'b', labelZh: 'B', labelEn: 'B', value: 999, sharePct: 99.9, detailZh: '', detailEn: '' },
    ],
    1000,
  );
  assert.equal(dots.length, DOT_TOTAL);
  assert.equal(dots.filter((d) => d === 0).length, 1);
  assert.equal(dots.filter((d) => d === 1).length, DOT_TOTAL - 1);
  assert.equal(formatRecordCount(28045), '28.0K');
  assert.equal(formatByteSize(1024 * 1024 * 2.5), '2.5 MB');
});
