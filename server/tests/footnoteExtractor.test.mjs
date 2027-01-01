import assert from 'node:assert/strict';
import test from 'node:test';
import { extractDocumentFootnotes } from '../dist/footnoteExtractor.js';
import { optimizeDocumentLayout } from '../dist/layoutOptimizer.js';

function makeDoc(paragraphs) {
  return {
    id: 'test-doc',
    title: 'Test Paper',
    createdAt: '2027-01-01T00:00:00Z',
    updatedAt: '2027-01-01T00:00:00Z',
    paragraphs: paragraphs.map((p, i) => ({
      id: p.id || `p-${i}`,
      index: i,
      kind: p.kind || 'paragraph',
      pageRange: p.pageRange || 'p. 1',
      source: p.source || '',
      translation: p.translation ?? '',
      bookmarked: p.bookmarked,
      userNote: p.userNote,
    })),
  };
}

test('extractDocumentFootnotes separates circled footnotes and rejoins broken inline markers', () => {
  const doc = makeDoc([
    {
      id: 'p-body',
      pageRange: 'p. 16',
      source:
        '宿白先生认为，最早汉译是《佛顶咒经并功能》。\n①\n可\n惜此本亡佚不传。\n① 详见宿白：《敦煌莫高窟密教遗迹札记（上）》，《文物》1989 年第9 期。\n② 详见（唐）智昇撰：《开元释教录》，第970 页。',
      translation:
        '宿白先生认为，最早汉译是《佛顶咒经并功能》。\n①\n可\n惜此本亡佚不传。\n① 详见宿白：《敦煌莫高窟密教遗迹札记（上）》，《文物》1989 年第9 期。\n② 详见（唐）智昇撰：《开元释教录》，第970 页。',
      userNote: 'preserve-me',
    },
  ]);

  const res = extractDocumentFootnotes(doc);
  assert.equal(res.extractedCount, 2);
  assert.equal(res.paragraphs.length, 3);
  assert.equal(res.paragraphs[0].id, 'p-body');
  assert.equal(res.paragraphs[0].userNote, 'preserve-me');
  assert.equal(res.paragraphs[0].kind, 'paragraph');
  assert.ok(res.paragraphs[0].source.includes('。①可'));
  assert.ok(!res.paragraphs[0].source.includes('详见宿白'));
  assert.equal(res.paragraphs[1].kind, 'footnote');
  assert.equal(res.paragraphs[1].noteId, '1');
  assert.ok(res.paragraphs[1].source.startsWith('[^1]: 详见宿白'));
  assert.equal(res.paragraphs[2].kind, 'footnote');
  assert.equal(res.paragraphs[2].noteId, '2');
});

test('extractDocumentFootnotes handles mid-sentence glued circled footnotes without losing prose', () => {
  const doc = makeDoc([
    {
      pageRange: 'p. 16',
      source:
        '之後聶歷山在《西夏文字與西夏 ① 俄羅斯科學院編：《俄藏黑水城文獻》第 11 冊。\n② 惠宏、段玉泉編：《西夏文獻解題目錄》，第 16 頁。',
      translation: '',
    },
  ]);

  const res = extractDocumentFootnotes(doc);
  assert.equal(res.extractedCount, 2);
  assert.equal(res.paragraphs[0].source, '之後聶歷山在《西夏文字與西夏');
  assert.equal(res.paragraphs[1].kind, 'footnote');
  assert.equal(res.paragraphs[1].noteId, '1');
  assert.equal(res.paragraphs[2].kind, 'footnote');
  assert.equal(res.paragraphs[2].noteId, '2');
});

test('extractDocumentFootnotes separates bilingual numbered footnotes, U+FFFC, Springer and running headers', () => {
  const doc = makeDoc([
    { pageRange: 'p. 2', source: '779 Z.Ma\nIntro paragraph one.', translation: '779 Z.Ma\n引言第一段。' },
    { pageRange: 'p. 3', source: '\uFFFC\n780 Z.Ma\nBody paragraph two.', translation: '780 Z.Ma\n正文第二段。' },
    {
      id: 'p-mixed',
      pageRange: 'p. 5',
      source:
        'Nishida ignores the internal logic of Tangut.\n4 For example, in Tang. 768, a Tangut translation is used (Nie, 2005, pp. 27-28).\nSpringer\n782 Z.Ma\nThe Fragments of the Nyayabindu in Tangut.',
      translation:
        'Nishida 忽略了西夏佛典語言的內在邏輯。\n⁴ 例如，在 Tang. 768 中即以此翻譯（Nie 2005，頁 27–28）。\nSpringer\n782 Z.Ma\n西夏文《正理滴論》殘片。',
    },
  ]);

  const res = extractDocumentFootnotes(doc);
  assert.equal(res.extractedCount, 1);
  const body = res.paragraphs.find((p) => p.id === 'p-mixed');
  const fn = res.paragraphs.find((p) => p.kind === 'footnote');
  assert.ok(body);
  assert.ok(fn);
  assert.ok(!body.source.includes('Springer'));
  assert.ok(!body.source.includes('782 Z.Ma'));
  assert.ok(!body.source.includes('For example'));
  assert.ok(body.source.includes('The Fragments of the Nyayabindu'));
  assert.equal(fn.noteId, '4');
  assert.ok(fn.source.startsWith('[^4]: For example'));
  assert.ok(fn.translation.startsWith('[^4]: 例如'));
});

test('extractDocumentFootnotes separates sandwiched Chinese footnote runs and preserves headings/TOCs/glosses', () => {
  const doc = makeDoc([
    {
      pageRange: 'p. 6',
      source:
        '第一章 绪论\n1 参见 Elliot Sperling, 2004.\n2 参见沈卫荣：《西夏佛教文献与历史研究》，2018 年。\n第一节 选题\n近年来，黑水城出土藏传佛教文献的研究越来越受到重视。',
      translation:
        '第一章 绪论\n1 参见 Elliot Sperling, 2004.\n2 参见沈卫荣：《西夏佛教文献与历史研究》，2018 年。\n第一节 选题\n近年来，黑水城出土藏传佛教文献的研究越来越受到重视。',
    },
    {
      id: 'p-toc',
      pageRange: 'p. 4',
      source: '1. 前言\n4.2.6 The stanza of keeping the precepts ..................... 104',
      translation: '',
    },
    {
      id: 'p-gloss',
      kind: 'gloss',
      source: '```gloss\n\\ex 𗀀\n\\gla do¹\n\\glb poison\n\\ft 毒\n```',
      translation: '',
    },
  ]);

  const res = optimizeDocumentLayout(doc);
  assert.equal(res.footnotesExtracted, 2);
  const toc = res.document.paragraphs.find((p) => p.id === 'p-toc');
  const gloss = res.document.paragraphs.find((p) => p.id === 'p-gloss');
  assert.equal(toc?.kind, 'paragraph');
  assert.ok(toc?.source.includes('1. 前言'));
  assert.equal(gloss?.kind, 'gloss');
});
