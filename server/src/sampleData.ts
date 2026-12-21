import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DocumentRecord, NotesMap } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SAMPLE_DOC_ID = 'sample-ma-2025-atisa';
export const SAMPLE_OPEN_ACCESS_PDF_URL = 'https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf';
export const NISHIDA_STARTER_DOC_ID = 'nishida-1989-seika-moji';

export function createNishidaSampleDocument(): { doc: DocumentRecord; notes: NotesMap } | null {
  const now = new Date().toISOString();
  const candidates = [
    path.resolve(__dirname, '../philology/starter-data/nishida_1989_seika_moji.json'),
    path.resolve(__dirname, '../../server/philology/starter-data/nishida_1989_seika_moji.json'),
  ];
  for (const fp of candidates) {
    if (!fs.existsSync(fp)) continue;
    try {
      const loaded = JSON.parse(fs.readFileSync(fp, 'utf-8')) as DocumentRecord;
      const doc: DocumentRecord = {
        ...loaded,
        id: NISHIDA_STARTER_DOC_ID,
        createdAt: loaded.createdAt || now,
        updatedAt: loaded.updatedAt || now,
      };
      return { doc, notes: {} };
    } catch {
      // ignore corrupted starter json
    }
  }
  return null;
}

export function createSampleDocument(): { doc: DocumentRecord; notes: NotesMap } {
  const now = new Date().toISOString();

  const candidates = [
    path.resolve(__dirname, '../philology/starter-data/ma_2025_atisa_sample.json'),
    path.resolve(__dirname, '../../server/philology/starter-data/ma_2025_atisa_sample.json'),
  ];

  for (const fp of candidates) {
    if (!fs.existsSync(fp)) continue;
    try {
      const loaded = JSON.parse(fs.readFileSync(fp, 'utf-8')) as DocumentRecord;
      const doc: DocumentRecord = {
        ...loaded,
        id: SAMPLE_DOC_ID,
        sourceUrl: loaded.sourceUrl || SAMPLE_OPEN_ACCESS_PDF_URL,
        createdAt: loaded.createdAt || now,
        updatedAt: now,
      };
      return { doc, notes: {} };
    } catch {
      // fall through to minimal fallback below
    }
  }

  // Minimal fallback if starter JSON is absent
  const fallbackDoc: DocumentRecord = {
    id: SAMPLE_DOC_ID,
    title: 'Ma_2025_Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources',
    authors: 'Zhouyang Ma (馬洲洋)',
    citation:
      'Zhouyang Ma, “Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources,” Journal of the American Oriental Society 145, no. 1 (2025): 65–90.',
    sourceUrl: SAMPLE_OPEN_ACCESS_PDF_URL,
    folderId: 'folder-tangut-studies',
    tags: ['西夏佛教', 'Tangut Linguistics'],
    sourceLang: 'en',
    domain: 'buddhist_philology',
    createdAt: now,
    updatedAt: now,
    originType: 'markdown',
    paragraphs: [
      {
        id: 'sample-ma-p-1',
        index: 0,
        kind: 'heading',
        headingLevel: 1,
        source: 'Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources',
        translation: '西夏文獻中所保存的兩篇早期阿底峽（Atiśa）傳記',
      },
      {
        id: 'sample-ma-p-2',
        index: 1,
        kind: 'paragraph',
        source:
          'Open Access PDF (Austrian Academy of Sciences Press): https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf',
        translation:
          '開源論文原檔下載（奧地利科學院出版社 OEAW）：https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf',
      },
    ],
  };

  return { doc: fallbackDoc, notes: {} };
}
