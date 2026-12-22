import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-study-time-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const {
  flushStudyTimeStore,
  getStudyTimeSummary,
  recordStudyTimeHeartbeat,
  resetStudyTimeStore,
} = await import('../dist/studyTimeService.js');

test('studyTimeService records clamped heartbeats, aggregates 20-day/20-week stacked bars and ranks papers', () => {
  resetStudyTimeStore();

  // Clamp check: 999s pulse should be clamped to 120s
  const r1 = recordStudyTimeHeartbeat({
    date: '2026-12-22',
    module: 'reader',
    seconds: 999,
    docId: 'doc-ma-2025',
    docTitle: 'Two Early Biographical Accounts of Atiśa',
    docAuthor: 'Zhouyang Ma',
  });
  assert.equal(r1.recordedSeconds, 120);

  recordStudyTimeHeartbeat({
    date: '2026-12-22',
    module: 'lexicon',
    seconds: 60,
  });
  recordStudyTimeHeartbeat({
    date: '2026-12-22',
    module: 'ime',
    seconds: 45,
  });
  recordStudyTimeHeartbeat({
    date: '2026-12-21',
    module: 'reader',
    seconds: 90,
    docId: 'doc-nishida',
    docTitle: '西夏文字の話',
    docAuthor: 'Tatsuo Nishida',
  });
  recordStudyTimeHeartbeat({
    date: '2026-12-21',
    module: 'corpus',
    seconds: 30,
  });
  flushStudyTimeStore();

  const summary = getStudyTimeSummary('2026-12-22');
  assert.equal(summary.todaySeconds, 225);
  assert.equal(summary.allTimeSeconds, 345);
  assert.equal(summary.streakDays, 2);
  assert.equal(summary.moduleSeries.day.bars.length, 20);
  assert.equal(summary.moduleSeries.week.bars.length, 20);

  const lastDayBar = summary.moduleSeries.day.bars[19];
  assert.equal(lastDayBar.id, '2026-12-22');
  assert.equal(lastDayBar.segments.reader, 120);
  assert.equal(lastDayBar.segments.lexicon, 60);
  assert.equal(lastDayBar.belowSeconds, 45); // ime mapped to below-baseline tools

  assert.equal(summary.documents.length, 2);
  assert.equal(summary.documents[0].docId, 'doc-ma-2025');
  assert.equal(summary.documents[0].totalSeconds, 120);
  assert.equal(summary.documents[1].docId, 'doc-nishida');
  assert.equal(summary.documents[1].totalSeconds, 90);

  // Verify persistence file written
  assert.equal(fs.existsSync(path.join(tmpDir, 'study_time.json')), true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
