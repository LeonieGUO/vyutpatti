export interface ParsedGlossFenceBlock {
  numLabel: string;
  exText: string;
  ft: string;
  tiers: Array<{ tag: string; tokens: string[] }>;
}

export function splitGlossTokens(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let braceDepth = 0;
  let bracketDepth = 0;
  for (const ch of raw.trim()) {
    if (ch === '{') { braceDepth += 1; current += ch; }
    else if (ch === '}') { braceDepth = Math.max(0, braceDepth - 1); current += ch; }
    else if (ch === '[') { bracketDepth += 1; current += ch; }
    else if (ch === ']') { bracketDepth = Math.max(0, bracketDepth - 1); current += ch; }
    else if (/\s/.test(ch) && braceDepth === 0 && bracketDepth === 0) {
      if (current) { tokens.push(current); current = ''; }
    } else { current += ch; }
  }
  if (current) tokens.push(current);
  return tokens;
}

export function unwrapPlainGlossToken(tok: string): string {
  const trimmed = (tok || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']')))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseGlossFenceBlocks(
  glossMarkdown: string,
  unwrapTokens = false,
): ParsedGlossFenceBlock[] {
  const parsed: ParsedGlossFenceBlock[] = [];
  const fenceRe = /```gloss\s*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(glossMarkdown || '')) !== null) {
    const rawLines = m[1].split('\n').map((l) => l.trim()).filter(Boolean);
    const tiers: Array<{ tag: string; tokens: string[] }> = [];
    let numLabel = '';
    let exText = '';
    let ft = '';
    for (const ln of rawLines) {
      const mNum = ln.match(/^\\num(?:\s+(.*))?$/);
      if (mNum) { numLabel = (mNum[1] || '').trim(); continue; }
      const mEx = ln.match(/^\\ex(?:\s+(.*))?$/);
      if (mEx) { exText = (mEx[1] || '').trim(); continue; }
      const mFt = ln.match(/^\\(?:ft|glft)\s+(.*)$/);
      if (mFt) { ft = mFt[1].trim().replace(/\s*\/\/\s*$/, ''); continue; }
      const mTier = ln.match(/^\\(gla|glb|glc|gld)\s+(.*)$/);
      if (mTier) {
        const cleaned = mTier[2].trim().replace(/\s*\/\/\s*$/, '');
        const rawToks = splitGlossTokens(cleaned);
        const toks = unwrapTokens ? rawToks.map(unwrapPlainGlossToken) : rawToks;
        if (toks.length > 0) tiers.push({ tag: mTier[1], tokens: toks });
      }
    }
    parsed.push({ numLabel, exText, ft, tiers });
  }
  return parsed;
}
