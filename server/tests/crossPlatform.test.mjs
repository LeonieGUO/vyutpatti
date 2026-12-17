import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

import {
  execNeedsShell,
  findExecutable,
  getVenvPythonCandidates,
  safeMirrorCopyFile,
} from '../dist/platformUtils.js';
import {
  extractPdfPagesWithUnpdf,
  getBridgeCapabilities,
} from '../dist/bridgeService.js';
import { getFlagrainPythonBin } from '../dist/flagrainOcrService.js';

test('getVenvPythonCandidates resolves Windows Scripts/python.exe and POSIX bin/python3', () => {
  const winCands = getVenvPythonCandidates('/fake/.venv', 'win32');
  assert.ok(winCands[0].endsWith(path.join('Scripts', 'python.exe')));

  const macCands = getVenvPythonCandidates('/fake/.venv', 'darwin');
  assert.ok(macCands[0].endsWith(path.join('bin', 'python3')));

  const flagrainWin = getFlagrainPythonBin('win32');
  assert.ok(flagrainWin.endsWith(path.join('Scripts', 'python.exe')));
});

test('execNeedsShell only enables shell for .cmd/.bat on win32', () => {
  assert.equal(execNeedsShell('C:\\Program Files\\Google\\gcloud.cmd', 'win32'), true);
  assert.equal(execNeedsShell('C:\\Users\\demo\\tool.BAT', 'win32'), true);
  assert.equal(execNeedsShell('C:\\Python312\\python.exe', 'win32'), false);
  assert.equal(execNeedsShell('/usr/local/bin/gcloud.cmd', 'darwin'), false);
  assert.equal(execNeedsShell('/usr/local/bin/gcloud', 'linux'), false);
});

test('findExecutable resolves .cmd shims on win32 without X_OK check', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-win-bin-'));
  try {
    const cmdFile = path.join(tmpDir, 'gcloud.cmd');
    fs.writeFileSync(cmdFile, '@echo off\r\necho ok\r\n', 'utf-8');
    const found = findExecutable(['gcloud'], [path.join(tmpDir, 'gcloud')], 'win32');
    assert.equal(found, cmdFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('safeMirrorCopyFile mirrors and reuses unchanged files cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-mirror-'));
  try {
    const src = path.join(tmpDir, 'source.sqlite');
    const dst = path.join(tmpDir, 'mirrored.sqlite');
    fs.writeFileSync(src, 'SQLite test payload v1', 'utf-8');

    const p1 = safeMirrorCopyFile(src, dst);
    assert.equal(p1, dst);
    assert.equal(fs.readFileSync(dst, 'utf-8'), 'SQLite test payload v1');

    // Second call with unchanged source reuses target immediately
    const p2 = safeMirrorCopyFile(src, dst);
    assert.equal(p2, dst);

    // Updating source refreshes mirrored target
    fs.writeFileSync(src, 'SQLite test payload v2 longer', 'utf-8');
    const p3 = safeMirrorCopyFile(src, dst);
    assert.equal(fs.readFileSync(p3, 'utf-8'), 'SQLite test payload v2 longer');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('cross-platform unpdf local PDF page extraction works without macOS PDFKit', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-unpdf-'));
  try {
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const page1 = pdfDoc.addPage([400, 300]);
    page1.drawText('Vyutpatti Cross-Platform Page One', { x: 24, y: 240, size: 14, font });

    const page2 = pdfDoc.addPage([400, 300]);
    page2.drawText('Tangut Philology Page Two', { x: 24, y: 240, size: 14, font });

    const pdfPath = path.join(tmpDir, 'sample.pdf');
    fs.writeFileSync(pdfPath, await pdfDoc.save());

    const pages = await extractPdfPagesWithUnpdf(pdfPath);
    assert.equal(pages.length, 2);
    assert.equal(pages[0].page, 1);
    assert.match(pages[0].text, /Cross-Platform Page One/);
    assert.equal(pages[1].page, 2);
    assert.match(pages[1].text, /Page Two/);

    const caps = getBridgeCapabilities();
    assert.equal(caps.localPdfExtractSupported, true);
    assert.ok(caps.localPdfExtractor.includes('unpdf'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
