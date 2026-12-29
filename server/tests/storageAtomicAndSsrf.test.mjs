import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { writeFileAtomic, writeJsonAtomic, withFileWriteLock } from '../dist/storage.js';
import {
  assertSafeExternalUrl,
  createSecurityHeadersMiddleware,
  createSlidingWindowRateLimiter,
  isBlockedSsrfIp,
} from '../dist/security.js';
import express from 'express';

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

test('withFileWriteLock serializes concurrent async read-modify-write calls without lost updates', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-lock-'));
  const target = path.join(dir, 'counter.json');
  writeJsonAtomic(target, { count: 0 });
  try {
    await Promise.all(
      Array.from({ length: 12 }, (_, idx) =>
        withFileWriteLock(target, async () => {
          const cur = JSON.parse(fs.readFileSync(target, 'utf-8'));
          await new Promise((r) => setTimeout(r, (idx % 3) * 2));
          writeJsonAtomic(target, { count: cur.count + 1 });
        }),
      ),
    );
    const final = JSON.parse(fs.readFileSync(target, 'utf-8'));
    assert.equal(final.count, 12);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('createSecurityHeadersMiddleware and createSlidingWindowRateLimiter enforce headers and 429 throttling', async () => {
  const app = express();
  app.use(createSecurityHeadersMiddleware());
  app.get(
    '/api/expensive',
    createSlidingWindowRateLimiter({ windowMs: 10_000, maxRequests: 2, errorMessage: 'too fast' }),
    (_req, res) => res.json({ ok: true }),
  );
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  try {
    const r1 = await fetch(`http://127.0.0.1:${port}/api/expensive`);
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r1.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(r1.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(r1.headers.get('x-permitted-cross-domain-policies'), 'none');
    const csp = r1.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("default-src 'self'"), 'Should emit default-src self CSP');
    assert.ok(csp.includes("object-src 'none'"), 'Should disallow object embeds in CSP');
    assert.ok(csp.includes("frame-ancestors 'self'"), 'Should protect against clickjacking in CSP');

    const r2 = await fetch(`http://127.0.0.1:${port}/api/expensive`);
    assert.equal(r2.status, 200);

    const r3 = await fetch(`http://127.0.0.1:${port}/api/expensive`);
    assert.equal(r3.status, 429);
    assert.ok(Number(r3.headers.get('retry-after')) >= 1);
  } finally {
    await new Promise((r) => server.close(() => r(undefined)));
  }
});

test('createTieredJsonBodyParser enforces strict default limit while allowing large import paths, and validation helpers reject bad types', async () => {
  const { default: express } = await import('express');
  const {
    createTieredJsonBodyParser,
    isLargeJsonPath,
    requireString,
    optionalEnum,
    optionalNumber,
    ValidationError,
  } = await import('../dist/validation.js');

  assert.equal(isLargeJsonPath('/api/settings'), false);
  assert.equal(isLargeJsonPath('/api/import/text'), true);
  assert.equal(isLargeJsonPath('/api/collation/manuscripts/1/columns-batch'), true);

  assert.equal(requireString({ name: '  Vyutpatti  ' }, 'name'), 'Vyutpatti');
  assert.throws(() => requireString({ name: '' }, 'name'), ValidationError);
  assert.throws(() => optionalEnum({ status: 'unknown' }, 'status', ['verified', 'draft']), ValidationError);
  assert.equal(optionalEnum({ status: 'verified' }, 'status', ['verified', 'draft']), 'verified');
  assert.throws(() => optionalNumber({ seconds: 99999 }, 'seconds', { min: 0, max: 3600 }), ValidationError);

  const app = express();
  app.use(createTieredJsonBodyParser({ defaultLimit: '1kb', largeLimit: '100kb' }));
  app.post('/api/settings', (req, res) => res.json({ size: String(req.body?.payload || '').length }));
  app.post('/api/import/text', (req, res) => res.json({ size: String(req.body?.payload || '').length }));

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const body2kb = JSON.stringify({ payload: 'x'.repeat(2048) });
  try {
    const smallRouteRes = await fetch(`http://127.0.0.1:${port}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body2kb,
    });
    assert.equal(smallRouteRes.status, 413, 'Default route should reject payloads exceeding defaultLimit');

    const largeRouteRes = await fetch(`http://127.0.0.1:${port}/api/import/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body2kb,
    });
    assert.equal(largeRouteRes.status, 200, 'Large-import route should accept larger payloads');
    const data = await largeRouteRes.json();
    assert.equal(data.size, 2048);
  } finally {
    await new Promise((r) => server.close(() => r(undefined)));
  }
});
