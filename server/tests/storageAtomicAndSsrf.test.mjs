import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { writeFileAtomic, writeJsonAtomic } from '../dist/storage.js';
import { assertSafeExternalUrl, isBlockedSsrfIp } from '../dist/security.js';

test('writeFileAtomic and writeJsonAtomic write cleanly with zero leftover temp files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-atomic-'));
  try {
    const jsonPath = path.join(tmpDir, 'nested', 'doc.json');
    writeJsonAtomic(jsonPath, { id: 'doc-1', title: 'Test', count: 1 });
    assert.deepEqual(JSON.parse(fs.readFileSync(jsonPath, 'utf-8')), {
      id: 'doc-1',
      title: 'Test',
      count: 1,
    });

    // Overwrite atomically
    writeJsonAtomic(jsonPath, { id: 'doc-1', title: 'Updated', count: 2 });
    assert.deepEqual(JSON.parse(fs.readFileSync(jsonPath, 'utf-8')), {
      id: 'doc-1',
      title: 'Updated',
      count: 2,
    });

    // Binary write
    const binPath = path.join(tmpDir, 'nested', 'sample.bin');
    writeFileAtomic(binPath, Buffer.from([1, 2, 3, 4]));
    assert.deepEqual(Array.from(fs.readFileSync(binPath)), [1, 2, 3, 4]);

    // Zero leftover .tmp.* files
    const entries = fs.readdirSync(path.join(tmpDir, 'nested'));
    assert.equal(entries.some((n) => n.includes('.tmp.')), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('isBlockedSsrfIp and assertSafeExternalUrl block loopback, private, and cloud metadata targets', async () => {
  const blockedIps = [
    '127.0.0.1',
    '127.0.0.9',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.254',
    '100.64.0.1',
    '169.254.169.254',
    '0.0.0.0',
    '::1',
    '::',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
  ];
  for (const ip of blockedIps) {
    assert.equal(isBlockedSsrfIp(ip), true, `Expected ${ip} to be blocked`);
  }

  assert.equal(isBlockedSsrfIp('93.184.216.34'), false);
  assert.equal(isBlockedSsrfIp('2606:2800:220:1:248:1893:25c8:1946'), false);

  const blockedUrls = [
    'http://127.0.0.1:3188/api/settings',
    'http://localhost:8765/health',
    'http://169.254.169.254/computeMetadata/v1/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://10.0.0.5/internal',
    'http://[::1]:3188/',
    'file:///etc/passwd',
    'ftp://example.com/file',
    'https://user:pass@example.com/',
  ];
  for (const u of blockedUrls) {
    await assert.rejects(() => assertSafeExternalUrl(u), /SSRF|僅支援|不允許/);
  }

  // Public literal IPv4 passes without DNS
  const ok = await assertSafeExternalUrl('https://93.184.216.34/article');
  assert.equal(ok.hostname, '93.184.216.34');
});

test('docs/app.js uses escJsAttr or dataset attributes for all inline onclick arguments', () => {
  const appJsPath = path.resolve(import.meta.dirname, '../../docs/app.js');
  const src = fs.readFileSync(appJsPath, 'utf-8');
  assert.ok(src.includes('function escJsAttr('), 'docs/app.js must define escJsAttr');
  assert.ok(src.includes(".replace(/'/g, '&#39;')"), 'docs/app.js esc() must escape single quotes');

  // Verify zero raw `'${esc(` inside onclick="..." attributes remain
  const badLines = [];
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const onclickMatches = line.match(/onclick="[^"]*"/g) || [];
    for (const attr of onclickMatches) {
      if (attr.includes("'${esc(")) {
        badLines.push(`${i + 1}: ${attr}`);
      }
    }
  }
  assert.deepEqual(badLines, [], `Found unsafe onclick string interpolations: ${badLines.join('; ')}`);
});
