import test from 'node:test';
import assert from 'node:assert/strict';

import {
  detectAndFormatJournalToc,
  normalizeExtractedPdfTocText,
  parseBilingualMarkdown,
  parseGeminiPairOutput,
} from '../dist/bilingualParser.js';

const COLLAPSED_JAOS_EN =
  'Uriel Simonsohn, Exploring the Liminal Characteristics of Muslim Converts: An Analysis of Rabbinic and Ecclesiastical Legal References from the Early Islamic to Abbasid Periods . . . . . . . . 1 ' +
  'Stefan Kamola, The First Draft of the First World History: Rashīd al-Dīn’s Initial Proposal for *Jāmiʿ al-tawārīkh* . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 19 ' +
  'Manasicha Akepiyapornchai, Translating Tamil God into Sanskrit in Vedāntadeśika’s *Dramiḍopaniṣattātparyaratnāvalī* . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 43 ' +
  'Zhouyang Ma, Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources . . . . . . . . . . . 65 ' +
  'Jie Shi, A Normal Anomaly: Yang Ningshi’s *Chive Flowers Letter* and the Tampered Narrative of Chinese Calligraphy . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 91 ' +
  'Reviews . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . 191';

const COLLAPSED_JAOS_ZH =
  '烏里埃爾·西蒙松（Uriel Simonsohn），〈探索穆斯林改宗者的閾限特徵〉 . . . . . . . . 1 ' +
  '史蒂芬·卡莫拉（Stefan Kamola），〈第一部世界史的初稿〉 . . . . . . . . . . . . 19 ' +
  '瑪納西查·阿凱皮亞蓬猜（Manasicha Akepiyapornchai），〈在吠檀多·德希卡的作品中將泰米爾神祇譯為梵語〉 . . . . . . . . 43 ' +
  '馬洲洋（Zhouyang Ma），〈西夏文獻中所保存的兩篇早期阿底峽（Atiśa）傳記〉 . . . . . . . . 65 ' +
  '施傑（Jie Shi），〈正常的異常：楊凝式的《韭花帖》〉 . . . . . . . . . . 91 ' +
  '書評 . . . . . . . . . . . . . . . . . 191';

test('detectAndFormatJournalToc splits collapsed single-line JAOS TOC into clean Markdown list', () => {
  const resEn = detectAndFormatJournalToc(COLLAPSED_JAOS_EN);
  assert.equal(resEn.isToc, true);
  const linesEn = resEn.formatted.split('\n');
  assert.equal(linesEn.length, 6);
  assert.match(linesEn[0], /^- Uriel Simonsohn, .* · \*\*p\. 1\*\*$/);
  assert.match(linesEn[3], /^- Zhouyang Ma, Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources · \*\*p\. 65\*\*$/);
  assert.equal(linesEn[5], '- Reviews · **p. 191**');
  assert.ok(!resEn.formatted.includes('. . . .'), 'No noisy repeating dot-leaders should remain');

  const resZh = detectAndFormatJournalToc(COLLAPSED_JAOS_ZH);
  assert.equal(resZh.isToc, true);
  const linesZh = resZh.formatted.split('\n');
  assert.equal(linesZh.length, 6);
  assert.match(linesZh[4], /^- 施傑（Jie Shi），〈正常的異常：楊凝式的《韭花帖》〉 · \*\*p\. 91\*\*$/);
});

test('detectAndFormatJournalToc leaves ordinary academic prose with ellipses untouched', () => {
  const prose =
    'In the Tangut version we read: “If one asks about conduct and faculty……” (v. 186a), and later “all of these arise from the earth……” (v. 246b).';
  const res = detectAndFormatJournalToc(prose);
  assert.equal(res.isToc, false);
  assert.equal(res.formatted, prose);
});

test('parseGeminiPairOutput automatically upgrades collapsed journal TOC paragraphs to list items', () => {
  const geminiOut = `<<<PAIR kind="paragraph" page="1">>>
<<<SOURCE>>>
${COLLAPSED_JAOS_EN}
<<<TRANSLATION>>>
${COLLAPSED_JAOS_ZH}
<<<END>>>`;

  const parsed = parseGeminiPairOutput(geminiOut, 0, '1');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].kind, 'list');
  assert.equal(parsed[0].source.split('\n').length, 6);
  assert.equal(parsed[0].translation.split('\n').length, 6);
  assert.ok(parsed[0].source.includes('· **p. 65**'));
  assert.ok(parsed[0].translation.includes('施傑（Jie Shi）'));
});

test('parseBilingualMarkdown automatically formats multi-line dot-leader TOC blocks', () => {
  const md = `Uriel Simonsohn, Muslim Converts . . . . . 1
Zhouyang Ma, Two Early Biographies of Atiśa . . . . . 65

烏里埃爾·西蒙松，〈穆斯林改宗者〉 . . . . . 1
馬洲洋，〈兩篇早期阿底峽傳記〉 . . . . . 65`;

  const parsed = parseBilingualMarkdown(md);
  assert.equal(parsed.paragraphs.length, 1);
  assert.equal(parsed.paragraphs[0].kind, 'list');
  assert.equal(parsed.paragraphs[0].source.split('\n').length, 2);
  assert.equal(parsed.paragraphs[0].translation.split('\n').length, 2);
});

test('normalizeExtractedPdfTocText separates collapsed PDFKit TOC lines cleanly', () => {
  const normalized = normalizeExtractedPdfTocText(COLLAPSED_JAOS_EN);
  const lines = normalized.split('\n').filter(Boolean);
  assert.equal(lines.length, 6);
  assert.ok(lines[3].includes('Zhouyang Ma'));
});
