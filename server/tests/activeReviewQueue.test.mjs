import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';

import { queryActiveReviewQueueFromStore, upsertCorpusEntries } from '../dist/corpusStore.js';

test('Active Review Queue ranks ambiguous & legacy-tag Tangut entries and suggests Yue Ji normalization', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-active-review-'));
  const corpusPath = path.join(tmpDir, 'gloss_cache.json');
  try {
    upsertCorpusEntries(corpusPath, [
      {
        key: 'verified-1',
        lang: 'tangut',
        sourceDoc: '《居庸關》',
        status: 'verified',
        textSnippet: '𗧓𗗙𗞞𗷼',
        markdown: '```gloss\n\\ex 𗧓𗗙𗞞𗷼\n\\gla 𗧓𗗙 𗞞𗷼\n\\glb ŋa²=ye¹ da²-nji¹\n\\glc 1SG=OBJ DIR1-敗\n\\ft 勝之。\n```',
        sentences: [
          {
            ex: '𗧓𗗙𗞞𗷼',
            ft: '勝之。',
            tokens: [
              { gla: '𗧓𗗙', glb: 'ŋa²=ye¹', glc: '1SG=OBJ' },
              { gla: '𗞞𗷼', glb: 'da²-nji¹', glc: 'DIR1-敗' },
            ],
          },
        ],
        updatedAt: new Date().toISOString(),
      },
      {
        key: 'high-value-legacy',
        lang: 'tangut',
        sourceDoc: 'Beaudoin (2024)',
        status: 'imported',
        textSnippet: '𗧓𗗙𗫂𗞞𗷼𘂆',
        markdown: '```gloss\n\\ex 𗧓𗗙𗫂𗞞𗷼𘂆\n\\gla 𗧓 𗗙 𗫂 𗞞 𗷼 𘂆\n\\glb ŋa² ye¹ ta¹ da² nji¹ tsə¹\n\\glc 1SG ANTIERG TOP PFV:IN 敗 FOC\n\\ft 我亦勝之。\n```',
        sentences: [
          {
            ex: '𗧓𗗙𗫂𗞞𗷼𘂆',
            ft: '我亦勝之。',
            tokens: [
              { gla: '𗧓', glb: 'ŋa²', glc: '1SG' },
              { gla: '𗗙', glb: 'ye¹', glc: 'ANTIERG' },
              { gla: '𗫂', glb: 'ta¹', glc: 'TOP' },
              { gla: '𗞞', glb: 'da²', glc: 'PFV:IN' },
              { gla: '𗷼', glb: 'nji¹', glc: '敗' },
              { gla: '𘂆', glb: 'tsə¹', glc: 'FOC' },
            ],
          },
        ],
        updatedAt: new Date().toISOString(),
      },
      {
        key: 'low-value-simple',
        lang: 'tangut',
        sourceDoc: 'Simple',
        status: 'imported',
        textSnippet: '𗂧𘟙𗖰𗚩',
        markdown: '```gloss\n\\ex 𗂧𘟙𗖰𗚩\n\\gla 𗂧 𘟙 𗖰 𗚩\n\\glb lhji² ŋwu² rlwər² rer²\n\\glc 國 王 經 典\n\\ft 國王經典。\n```',
        sentences: [
          {
            ex: '𗂧𘟙𗖰𗚩',
            ft: '國王經典。',
            tokens: [
              { gla: '𗂧', glb: 'lhji²', glc: '國' },
              { gla: '𘟙', glb: 'ŋwu²', glc: '王' },
              { gla: '𗖰', glb: 'rlwər²', glc: '經' },
              { gla: '𗚩', glb: 'rer²', glc: '典' },
            ],
          },
        ],
        updatedAt: new Date().toISOString(),
      },
    ]);

    const res = queryActiveReviewQueueFromStore(corpusPath, { scope: 'imported', limit: 10 });
    assert.equal(res.verifiedCount, 1);
    assert.equal(res.importedCount, 2);
    assert.ok(res.items.length >= 1);
    assert.equal(res.items[0].entry.key, 'high-value-legacy');
    assert.equal(res.items[0].changedByYuejiNorm, true);
    assert.ok(res.items[0].yuejiNormalizedMarkdown.includes('=OBJ'));
    assert.ok(res.items[0].yuejiNormalizedMarkdown.includes('=TOP'));
    assert.ok(res.items[0].yuejiNormalizedMarkdown.includes('=FOC'));
    assert.ok(res.items[0].yuejiNormalizedMarkdown.includes('DIR1-'));
    assert.ok(res.items[0].yuejiNormalizedMarkdown.includes('=ye¹'));
    assert.ok(res.items[0].yuejiNormalizedMarkdown.includes('da²-'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
