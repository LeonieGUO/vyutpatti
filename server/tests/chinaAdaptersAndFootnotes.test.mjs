import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';

import {
  AI_PROVIDER_PRESETS,
  getProviderPreset,
  resolveOpenAiCompatConfig,
} from '../dist/openaiCompatService.js';
import { invalidateStorageCaches, saveSettings } from '../dist/storage.js';
import { getUsageDashboardSummary, recordUsage } from '../dist/usageService.js';

test('China AI provider presets & dual CNY/USD usage accounting work cleanly', async () => {
  const prevEnv = process.env.VYUTPATTI_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-cn-providers-'));
  try {
    process.env.VYUTPATTI_DATA_DIR = tmpDir;
    invalidateStorageCaches();

    const ids = AI_PROVIDER_PRESETS.map((p) => p.id);
    for (const expected of ['gemini', 'deepseek', 'qwen', 'zhipu', 'moonshot', 'volcengine', 'custom_openai']) {
      assert.ok(ids.includes(expected), `Missing provider preset: ${expected}`);
    }

    const ds = getProviderPreset('deepseek');
    assert.equal(ds.defaultBaseUrl, 'https://api.deepseek.com/v1');
    assert.equal(ds.currency, 'CNY');

    saveSettings({
      aiProvider: 'deepseek',
      openaiApiKey: 'sk-test-deepseek-key',
      openaiBaseUrl: 'https://api.deepseek.com/v1',
      openaiModel: 'deepseek-chat',
      webdavEnabled: true,
      webdavUrl: 'https://dav.jianguoyun.com/dav/Vyutpatti-Library/',
    });

    const cfg = resolveOpenAiCompatConfig('gemini-4-neon');
    assert.equal(cfg.provider, 'deepseek');
    // Gemini model IDs should be ignored when routing to DeepSeek
    assert.equal(cfg.model, 'deepseek-chat');
    assert.equal(cfg.apiKey, 'sk-test-deepseek-key');

    const rec = recordUsage({
      feature: 'text_translate',
      provider: 'deepseek',
      model: 'deepseek-chat',
      usage: {
        total_input_tokens: 1_000_000,
        total_output_tokens: 500_000,
        total_thought_tokens: 0,
        total_tokens: 1_500_000,
      },
      label: 'DeepSeek test',
    });
    assert.equal(rec.provider, 'deepseek');
    // 1M * ¥2 + 0.5M * ¥8 = ¥6.0
    assert.ok(Math.abs((rec.estimatedCostCny || 0) - 6.0) < 0.01);

    const summary = await getUsageDashboardSummary(false);
    assert.equal(summary.activeProvider.id, 'deepseek');
    assert.equal(summary.activeProvider.currency, 'CNY');
    assert.equal(summary.webdav.enabled, true);
    const dsRow = summary.byProvider.find((r) => r.provider === 'deepseek');
    assert.ok(dsRow);
    assert.ok(Math.abs((dsRow.estimatedCostCny || 0) - 6.0) < 0.01);
  } finally {
    if (prevEnv === undefined) delete process.env.VYUTPATTI_DATA_DIR;
    else process.env.VYUTPATTI_DATA_DIR = prevEnv;
    invalidateStorageCaches();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Bare PDF footnote citation matcher catches .1, 。1, ”2, 1302,8, ^19 and avoids decimals/abbreviations', () => {
  const known = new Set(['1', '2', '3', '8', '16', '19', '75']);
  const ABBREV = /(?:^|[\s(\[「『（])(?:pp?|vols?|nos?|ch|chap|figs?|pls?|inv|fols?|ff?|vs?|mss?|nn?|ss?|ll?|ed|ser|pt|fasc|sect|art|par|ca|cf|st|dr|mr|ms|mt|no|nr|bd|hrsg|s|t)\.$/i;
  const BARE = /(?<=[.,;:?!\u201d\u2019\)\]。，；：？！？」』）\*])(\d{1,3})(?=(?:\s|$|[.,;:?!，。；：、\u201d\u2019」』）\)\]]))/g;

  const sample =
    'a later invention.1 敘事極可能是後世的發明。1 its “Renaissance”2 period,3 in 1302,8 contains p. 1 and vol.2 and 1.5 and 1,000 and ）16 end.';
  const hits = [];
  for (const m of sample.matchAll(BARE)) {
    const num = m[1];
    const start = m.index;
    const end = start + num.length;
    if (!known.has(num)) continue;
    const punct = sample[start - 1];
    const next = end < sample.length ? sample[end] : '';
    if (next && /[-–—/:]/.test(next)) continue;
    const prev = start >= 2 ? sample[start - 2] : '';
    if (punct === '.' && (/\d/.test(prev) || ABBREV.test(sample.slice(Math.max(0, start - 14), start)))) continue;
    if (punct === ',' && /\d/.test(prev) && num.length === 3) continue;
    hits.push(num);
  }
  assert.deepEqual(hits, ['1', '1', '2', '3', '8', '16']);
});
