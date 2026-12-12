import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import mammoth from 'mammoth';
import { isChineseText, splitMarkdownBlocks } from './bilingualParser.js';
import { htmlToAcademicMarkdown } from './dwBlogsService.js';

function convertLegacyDocWithTextutil(buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const tmpFile = path.join(os.tmpdir(), `vyutpatti_doc_${Date.now()}_${Math.random().toString(36).slice(2)}.doc`);
    fs.writeFileSync(tmpFile, buffer);
    execFile(
      '/usr/bin/textutil',
      ['-convert', 'html', '-stdout', tmpFile],
      { maxBuffer: 25 * 1024 * 1024 },
      (err, stdout) => {
        try {
          fs.unlinkSync(tmpFile);
        } catch {
          // ignore
        }
        if (err) {
          reject(
            new Error(
              '舊版 .doc 解析失敗（建議在 Word 中另存為 .docx 後再拖拽匯入）。',
            ),
          );
        } else {
          resolve(stdout);
        }
      },
    );
  });
}

export async function extractWordToAcademicMarkdown(
  buffer: Buffer,
  filename: string,
): Promise<{ markdown: string; isLikelyBilingual: boolean }> {
  const lower = filename.toLowerCase();
  let html = '';

  if (lower.endsWith('.docx')) {
    const result = await mammoth.convertToHtml({ buffer });
    html = result.value || '';
  } else if (lower.endsWith('.doc')) {
    html = await convertLegacyDocWithTextutil(buffer);
  } else {
    throw new Error('僅支援 Word .docx 或 .doc 檔案。');
  }

  const markdown = htmlToAcademicMarkdown(html);
  if (!markdown || markdown.trim().length < 5) {
    throw new Error('未能從此 Word 檔案擷取到文字內容（請確認檔案未受密碼保護或非純掃描圖片）。');
  }

  // Heuristic: detect if the Word document already contains alternating foreign & Chinese blocks
  const blocks = splitMarkdownBlocks(markdown);
  let zhCount = 0;
  let foreignCount = 0;
  for (const b of blocks) {
    if (isChineseText(b)) zhCount += 1;
    else foreignCount += 1;
  }
  const isLikelyBilingual =
    zhCount >= 2 &&
    foreignCount >= 2 &&
    Math.min(zhCount, foreignCount) / Math.max(zhCount, foreignCount) >= 0.35;

  return { markdown, isLikelyBilingual };
}
