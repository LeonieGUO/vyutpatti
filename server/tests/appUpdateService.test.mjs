import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';
import {
  checkAppUpdate,
  hashFileIfExists,
  parseGitHubRepoUrl,
  parseGitLogOutput,
  shouldInstallDeps,
} from '../dist/appUpdateService.js';

test('parseGitLogOutput parses tab-separated git log lines cleanly', () => {
  const sample = [
    '07cd3e6\ttest(ci): use self-contained SQLite fixture\t2026-12-23T20:21:00+01:00',
    'd2a41f2\tfix(gloss): split multi-line local Tangut MLX\t2026-12-23T20:16:00+01:00',
    '',
  ].join('\n');

  const commits = parseGitLogOutput(sample);
  assert.equal(commits.length, 2);
  assert.deepEqual(commits[0], {
    sha: '07cd3e6',
    message: 'test(ci): use self-contained SQLite fixture',
    date: '2026-12-23T20:21:00+01:00',
  });
  assert.equal(commits[1].sha, 'd2a41f2');
});

test('parseGitHubRepoUrl supports HTTPS and SSH GitHub remotes', () => {
  assert.deepEqual(parseGitHubRepoUrl('https://github.com/LeonieGUO/vyutpatti.git'), {
    owner: 'LeonieGUO',
    repo: 'vyutpatti',
    webUrl: 'https://github.com/LeonieGUO/vyutpatti',
  });
  assert.deepEqual(parseGitHubRepoUrl('git@github.com:LeonieGUO/vyutpatti.git'), {
    owner: 'LeonieGUO',
    repo: 'vyutpatti',
    webUrl: 'https://github.com/LeonieGUO/vyutpatti',
  });
});

test('hashFileIfExists and shouldInstallDeps detect package-lock changes', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-upd-test-'));
  const f = path.join(tmp, 'package-lock.json');
  try {
    assert.equal(hashFileIfExists(f), '');
    fs.writeFileSync(f, '{"lockfileVersion":3,"a":1}', 'utf-8');
    const h1 = hashFileIfExists(f);
    assert.ok(h1.length === 64);
    assert.equal(shouldInstallDeps(h1, h1), false);
    fs.writeFileSync(f, '{"lockfileVersion":3,"a":2}', 'utf-8');
    const h2 = hashFileIfExists(f);
    assert.equal(shouldInstallDeps(h1, h2), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('checkAppUpdate disables self-update cleanly in Cloud Run environment', async () => {
  const prev = process.env.K_SERVICE;
  process.env.K_SERVICE = 'vyutpatti-cloud-test';
  try {
    const st = await checkAppUpdate(true);
    assert.equal(st.supported, false);
    assert.equal(st.canOneClickUpdate, false);
    assert.equal(st.hasUpdate, false);
  } finally {
    if (prev === undefined) delete process.env.K_SERVICE;
    else process.env.K_SERVICE = prev;
  }
});
