import * as path from 'node:path';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { extractWordToAcademicMarkdown } from './wordParser.js';
import type { AncientBookFolio } from '../../shared/dist/contracts/syntaxAndClassicsContracts.js';

function countTangutChars(text: string): number {
  let n = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    if (cp >= 0x17000 && cp <= 0x18dff) n += 1;
  }
  return n;
}

function parseCsvLinesToText(raw: string): string {
  const rows = raw.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim());
  if (rows.length < 2) return raw;
  const delim = rows[0].includes('\t') ? '\t' : ',';
  const splitLine = (ln: string) => ln.split(delim).map((c) => c.trim().replace(/^"|"$/g, ''));
  const headers = splitLine(rows[0]).map((h) => h.toLowerCase());

  // Support Guillaume Jacques / tinbreaker Leilin character-per-row CSV (`character` + `page number`)
  const chIdx = headers.findIndex((h) => h === 'character' || h === 'char' || h === '字');
  const pgIdx = headers.findIndex((h) => h === 'page number' || h === 'page' || h === 'line' || h === '行號');
  if (chIdx >= 0 && pgIdx >= 0) {
    const grouped = new Map<string, string[]>();
    const order: string[] = [];
    for (const r of rows.slice(1)) {
      const cols = splitLine(r);
      const ch = cols[chIdx] || '';
      const pg = cols[pgIdx] || '';
      if (!ch || !pg) continue;
      if (!grouped.has(pg)) {
        grouped.set(pg, []);
        order.push(pg);
      }
      grouped.get(pg)!.push(ch);
    }
    if (order.length > 0) {
      return order.map((pg) => grouped.get(pg)!.join('')).join('\n');
    }
  }

  const textIdx = headers.findIndex((h) =>
    ['tangut', 'ex', 'text', '原文', '錄文', '西夏文', 'content'].includes(h),
  );
  if (textIdx >= 0) {
    return rows
      .slice(1)
      .map((r) => splitLine(r)[textIdx] || '')
      .filter(Boolean)
      .join('\n');
  }
  return raw;
}

export async function extractTextForAncientBook(
  buffer: Buffer,
  originalName: string,
): Promise<{
  text: string;
  filename: string;
  ext: string;
  suggestedTitle: string;
  charCount: number;
  tangutCharCount: number;
  lineCount: number;
}> {
  const safeName = originalName || 'transcription.txt';
  const ext = path.extname(safeName).toLowerCase();
  const suggestedTitle = path.basename(safeName, ext).trim() || '未命名西夏古籍排印本';
  let text: string;

  if (ext === '.docx' || ext === '.doc') {
    try {
      const rawRes = await mammoth.extractRawText({ buffer });
      text = (rawRes.value || '').trim();
    } catch {
      const fallback = await extractWordToAcademicMarkdown(buffer, safeName);
      text = (fallback.markdown || '').trim();
    }
  } else if (ext === '.pdf') {
    const extracted = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || '')];
    text = pages
      .map((p) => String(p || '').trim())
      .filter(Boolean)
      .join('\n%\n');
  } else if (ext === '.csv' || ext === '.tsv') {
    text = parseCsvLinesToText(buffer.toString('utf-8'));
  } else if (ext === '.json') {
    const raw = buffer.toString('utf-8');
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.rawSourceText === 'string' && parsed.rawSourceText.trim()) {
        text = parsed.rawSourceText;
      } else if (Array.isArray(parsed.folios)) {
        const lines: string[] = [];
        for (const f of parsed.folios as AncientBookFolio[]) {
          for (const col of [...(f.rightHalf || []), ...(f.leftHalf || [])]) {
            if (col.text) lines.push(col.text);
          }
          lines.push('%');
        }
        text = lines.join('\n');
      } else if (Array.isArray(parsed.paragraphs)) {
        text = (parsed.paragraphs as Array<{ source?: string; translation?: string }>)
          .map((p) => (p.source || p.translation || '').trim())
          .filter(Boolean)
          .join('\n');
      } else {
        text = raw;
      }
    } catch {
      text = raw;
    }
  } else {
    text = buffer.toString('utf-8');
  }

  text = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  const lines = text ? text.split('\n').filter((l) => l.trim().length > 0) : [];

  return {
    text,
    filename: safeName,
    ext: ext || '.txt',
    suggestedTitle,
    charCount: Array.from(text.replace(/\s+/g, '')).length,
    tangutCharCount: countTangutChars(text),
    lineCount: lines.length,
  };
}
