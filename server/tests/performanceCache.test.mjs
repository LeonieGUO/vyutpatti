import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  deleteDocument,
  getDocument,
  invalidateStorageCaches,
  listDocuments,
  saveDocument,
  saveNotes,
} from '../dist/storage.js';

test('documents_index.json persists metadata and stays consistent across saves/deletes', () => {
  const prevDir = process.env.VYUTPATTI_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-perf-test-'));
  process.env.VYUTPATTI_DATA_DIR = tmpDir;
  invalidateStorageCaches();

  try {
    const now = new Date().toISOString();
    saveDocument({
      id: 'perf-doc-1',
      title: 'Test Paper One',
      sourceLang: 'en',
      domain: 'buddhism',
      tags: ['西夏佛教'],
      paragraphs: [
        {
          id: 'p-1',
          index: 0,
          source: 'Hello',
          translation: '你好',
          bookmarked: true,
          userNote: 'Key note',
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    const list1 = listDocuments();
    assert.equal(list1.length, 1);
    assert.equal(list1[0].id, 'perf-doc-1');
    assert.equal(list1[0].bookmarkCount, 1);
    assert.equal(list1[0].userNoteCount, 1);

    const idxPath = path.join(tmpDir, 'documents_index.json');
    assert.equal(fs.existsSync(idxPath), true);
    const idxJson = JSON.parse(fs.readFileSync(idxPath, 'utf-8'));
    assert.equal(idxJson.version, 1);
    assert.equal(idxJson.entries['perf-doc-1'].summary.title, 'Test Paper One');

    // Notes update refreshes index automatically
    saveNotes('perf-doc-1', {
      'p-1': {
        paragraphId: 'p-1',
        messages: [
          { id: 'm1', role: 'user', content: 'Q', createdAt: now },
          { id: 'm2', role: 'assistant', content: 'A', createdAt: now },
        ],
      },
    });
    const list2 = listDocuments();
    assert.equal(list2[0].noteCount, 1);

    // Cold reload from disk index
    invalidateStorageCaches();
    const list3 = listDocuments();
    assert.equal(list3.length, 1);
    assert.equal(list3[0].noteCount, 1);

    // Delete removes from index
    assert.equal(deleteDocument('perf-doc-1'), true);
    assert.equal(getDocument('perf-doc-1'), null);
    assert.equal(listDocuments().length, 0);
  } finally {
    if (prevDir === undefined) delete process.env.VYUTPATTI_DATA_DIR;
    else process.env.VYUTPATTI_DATA_DIR = prevDir;
    invalidateStorageCaches();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
