import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  buildParagraphContextPrompt,
  buildTranslationSystemPrompt,
  buildTutorSystemPrompt,
} from '../dist/prompts.js';
import { buildLiteratureReviewSystemPrompt } from '../dist/literatureReviewService.js';
import { buildPhoneticGlossaryPromptBlock } from '../dist/phoneticGlossaryService.js';
import { getSettings, saveSettings } from '../dist/storage.js';

test('buildTranslationSystemPrompt switches cleanly between Chinese and scholarly English target languages', () => {
  const zhPrompt = buildTranslationSystemPrompt('buddhist_philology', 'zh');
  assert.match(zhPrompt, /繁體中文/);
  assert.match(zhPrompt, /絕不要將簡體轉換為繁體中文/);

  const enPrompt = buildTranslationSystemPrompt('buddhist_philology', 'en');
  assert.match(enPrompt, /scholarly English/i);
  assert.match(enPrompt, /already written in English/i);
  assert.match(enPrompt, /mKhan-po dBang-phyug-bsod-nams/);
});

test('buildTutorSystemPrompt, buildParagraphContextPrompt, LiteratureReview, and PhoneticGlossary support English mode', () => {
  const tutorEn = buildTutorSystemPrompt('etymology', 'linguistics', 'en');
  assert.match(tutorEn, /entirely in scholarly English/i);
  assert.match(tutorEn, /Active Mode: Philology & Historical-Comparative Etymology/);

  const ctxEn = buildParagraphContextPrompt({
    paperTitle: 'Test Paper',
    paragraphIndex: 2,
    paragraphSource: 'Source text',
    paragraphTranslation: 'Translated text',
    userQuestion: 'Explain this verb.',
    targetLang: 'en',
  });
  assert.match(ctxEn, /\[Focused Paragraph §3\]/);
  assert.match(ctxEn, /\[User Question \/ Instruction\]/);

  const reviewEn = buildLiteratureReviewSystemPrompt({
    organizationMode: 'both',
    discipline: 'buddhist_studies',
    useGoogleSearch: false,
    targetLang: 'en',
  });
  assert.match(reviewEn, /rigorous academic English/i);
  assert.match(reviewEn, /Evidential Strength/);

  const glossaryEn = buildPhoneticGlossaryPromptBlock(
    [
      {
        id: 'g1',
        phonetic: 'Nyingma',
        wylie: 'rNying-ma',
        category: 'proper_noun',
      },
    ],
    'The Nyingma tradition preserved these texts.',
    'en',
  );
  assert.match(glossaryEn, /English translation/);
  assert.match(glossaryEn, /Nyingma → rNying-ma/);
});

test('appLanguage persists cleanly in settings.json without clobbering other fields', () => {
  const prevDir = process.env.VYUTPATTI_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-i18n-settings-'));
  process.env.VYUTPATTI_DATA_DIR = tmpDir;
  try {
    const initial = getSettings();
    assert.equal(initial.appLanguage, 'zh');

    const updated = saveSettings({ appLanguage: 'en' });
    assert.equal(updated.appLanguage, 'en');
    assert.equal(getSettings().appLanguage, 'en');

    const reverted = saveSettings({ appLanguage: 'zh' });
    assert.equal(reverted.appLanguage, 'zh');
  } finally {
    if (prevDir === undefined) delete process.env.VYUTPATTI_DATA_DIR;
    else process.env.VYUTPATTI_DATA_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
