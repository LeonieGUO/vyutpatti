import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-lib-meter-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const { getLibraryCompositionSummary } = await import('../dist/libraryMeterService.js');

test('libraryMeterService returns sorted records and storage composition totaling ~100%', () => {
  const summary = getLibraryCompositionSummary(true);
  assert.ok(summary.records.total > 0);
  assert.equal(summary.records.segments.length, 5);
  assert.equal(summary.storage.segments.length, 5);

  // Verify descending sort order
  for (let i = 1; i < summary.records.segments.length; i++) {
    assert.ok(summary.records.segments[i - 1].value >= summary.records.segments[i].value);
  }
  for (let i = 1; i < summary.storage.segments.length; i++) {
    assert.ok(summary.storage.segments[i - 1].value >= summary.storage.segments[i].value);
  }

  const pctSum = summary.records.segments.reduce((acc, s) => acc + s.sharePct, 0);
  assert.ok(pctSum >= 99.5 && pctSum <= 100.5, `Expected ~100% sum, got ${pctSum}`);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
