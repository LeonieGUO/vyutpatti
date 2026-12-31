import type { DocumentRecord, OutlineItem } from './types.js';

export function cleanHeadingText(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: string;
    outputs?: Array<{ type?: string; text?: string; content?: string }>;
  };

  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }

  if (Array.isArray(obj.outputs)) {
    const parts = obj.outputs
      .map((o) => {
        if (typeof o?.text === 'string') return o.text;
        if (typeof o?.content === 'string') return o.content;
        return '';
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join('\n').trim();
  }
  return '';
}

/**
 * Resilient JSON extractor: supports `{ items: [...] }`, `[...]`, fenced code blocks,
 * and truncated JSON recovery (salvages all complete objects if output hit token limit).
 */
export function parseOutlineJsonPayload(raw: string): unknown[] {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('AI 未回傳任何目錄文字。');
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();

  try {
    const direct = JSON.parse(candidate);
    if (Array.isArray(direct)) return direct;
    if (direct && typeof direct === 'object' && Array.isArray((direct as { items?: unknown[] }).items)) {
      return (direct as { items: unknown[] }).items;
    }
  } catch {
    // Fall through to bracket extraction & recovery
  }

  const firstBracket = candidate.indexOf('[');
  const lastBracket = candidate.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    try {
      const sliced = JSON.parse(candidate.slice(firstBracket, lastBracket + 1));
      if (Array.isArray(sliced)) return sliced;
    } catch {
      // Fall through to object salvage
    }
  }

  const scanSource = firstBracket !== -1 ? candidate.slice(firstBracket + 1) : candidate;
  const salvaged: unknown[] = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  let objStart = -1;

  for (let i = 0; i < scanSource.length; i++) {
    const ch = scanSource[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && objStart !== -1) {
        const chunk = scanSource.slice(objStart, i + 1);
        try {
          const parsed = JSON.parse(chunk) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed.items)) {
              salvaged.push(...parsed.items);
            } else if ('paragraphIndex' in parsed || 'title' in parsed) {
              salvaged.push(parsed);
            }
          }
        } catch {
          // ignore malformed fragment
        }
        objStart = -1;
      }
    }
  }

  if (salvaged.length > 0) {
    return salvaged;
  }

  throw new Error('AI 未回傳有效的章節結構 JSON，將稍後自動重試。');
}

export const OUTLINE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          paragraphIndex: { type: 'integer' },
          level: { type: 'integer' },
          title: { type: 'string' },
          sourceTitle: { type: 'string' },
          summary: { type: 'string' },
        },
        required: ['paragraphIndex', 'level', 'title'],
      },
    },
  },
  required: ['items'],
};

export function validateRawOutlineItems(doc: DocumentRecord, rawItems: unknown[]): OutlineItem[] {
  const seenParaIds = new Set<string>();
  const validated: OutlineItem[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawIdxNum =
      typeof rec.paragraphIndex === 'number'
        ? rec.paragraphIndex
        : typeof rec.paragraphIndex === 'string'
          ? Number(rec.paragraphIndex)
          : -1;
    const rawIdx = Number.isFinite(rawIdxNum) ? Math.round(rawIdxNum) : -1;
    if (rawIdx < 0 || rawIdx >= doc.paragraphs.length) continue;

    const para = doc.paragraphs[rawIdx];
    if (!para || seenParaIds.has(para.id)) continue;
    seenParaIds.add(para.id);

    const rawLevelNum =
      typeof rec.level === 'number'
        ? rec.level
        : typeof rec.level === 'string'
          ? Number(rec.level)
          : 1;
    const level = Math.min(Math.max(Number.isFinite(rawLevelNum) ? Math.round(rawLevelNum) : 1, 1), 4) as
      | 1
      | 2
      | 3
      | 4;
    const title =
      cleanHeadingText(String(rec.title || '')) ||
      cleanHeadingText(para.translation || para.source).slice(0, 48);
    if (!title) continue;

    const sourceTitle = rec.sourceTitle ? cleanHeadingText(String(rec.sourceTitle)) : undefined;
    const summary = rec.summary
      ? String(rec.summary).replace(/\s+/g, ' ').trim().slice(0, 80)
      : undefined;

    validated.push({
      id: `ai-ol-${para.id}`,
      paragraphId: para.id,
      paragraphIndex: para.index,
      title,
      sourceTitle: sourceTitle && sourceTitle !== title ? sourceTitle : undefined,
      level,
      summary: summary || undefined,
      source: 'ai',
    });
  }

  validated.sort((a, b) => a.paragraphIndex - b.paragraphIndex);

  if (validated.length > 0) {
    const minLevel = Math.min(...validated.map((v) => v.level));
    if (minLevel > 1) {
      const shift = minLevel - 1;
      for (const v of validated) {
        v.level = Math.max(1, v.level - shift) as 1 | 2 | 3 | 4;
      }
    }
  }

  return validated;
}
