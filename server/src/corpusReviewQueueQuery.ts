import type { CorpusVerificationStatus, GlossCacheEntry } from './corpusTypes.js';
import type { CorpusQueryDb } from './corpusConcordanceQuery.js';
import {
  buildYueJiNormalizedMarkdown,
  HIGH_AMBIGUITY_YUEJI_PARTICLES,
  LEGACY_TO_YUEJI_TAG_MAP,
} from './corpusYueJiNormalizer.js';

export interface ActiveReviewQueueItem {
  entry: GlossCacheEntry;
  priorityScore: number;
  reasons: string[];
  ambiguousParticles: string[];
  legacyTags: string[];
  hasGluedAffix: boolean;
  hasUncertainToken: boolean;
  yuejiNormalizedMarkdown: string;
  changedByYuejiNorm: boolean;
}

export interface ActiveReviewQueueResult {
  standard: string;
  verifiedCount: number;
  importedCount: number;
  draftCount: number;
  nextMilestone: number;
  totalCandidates: number;
  items: ActiveReviewQueueItem[];
  storageEngine: 'sqlite-fts5' | 'memory-index';
}

export function executeActiveReviewQueueQuery(
  access: {
    getSqliteDb: () => CorpusQueryDb | null;
    loadRawJsonMap: () => Record<string, GlossCacheEntry>;
    rowToEntry: (row: Record<string, unknown>) => GlossCacheEntry;
    resolveStatus: (e: GlossCacheEntry) => CorpusVerificationStatus;
  },
  params?: {
    scope?: 'imported' | 'draft' | 'all';
    focus?: 'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain';
    source?: string;
    limit?: number;
  },
): ActiveReviewQueueResult {
  const scope = params?.scope || 'imported';
  const focus = params?.focus || 'all';
  const sourceFilter = (params?.source || 'all').trim();
  const limit = Math.max(1, Math.min(params?.limit || 25, 100));

  const db = access.getSqliteDb();
  let allEntries: GlossCacheEntry[];
  let storageEngine: 'sqlite-fts5' | 'memory-index' = 'memory-index';
  let verifiedCount = 0;
  let importedCount = 0;
  let draftCount = 0;

  if (db) {
    storageEngine = 'sqlite-fts5';
    const counts = db
      .prepare(`SELECT status, COUNT(*) as c FROM corpus_entries WHERE lang = 'tangut' GROUP BY status`)
      .all();
    for (const r of counts) {
      if (r.status === 'verified') verifiedCount = Number(r.c || 0);
      else if (r.status === 'imported') importedCount = Number(r.c || 0);
      else if (r.status === 'draft') draftCount = Number(r.c || 0);
    }

    const where: string[] = [`lang = 'tangut'`];
    const binds: unknown[] = [];
    if (scope === 'imported') where.push(`status = 'imported'`);
    else if (scope === 'draft') where.push(`status = 'draft'`);
    else where.push(`status IN ('imported', 'draft')`);

    if (sourceFilter && sourceFilter !== 'all') {
      where.push(`source_doc = ?`);
      binds.push(sourceFilter);
    }

    const scanLimit = scope === 'draft' ? 2500 : 4500;
    const rows = db
      .prepare(
        `SELECT * FROM corpus_entries WHERE ${where.join(' AND ')} ORDER BY CASE status WHEN 'imported' THEN 0 ELSE 1 END, sentence_count DESC LIMIT ?`,
      )
      .all(...binds, scanLimit);
    allEntries = rows.map(access.rowToEntry);
  } else {
    const raw = Object.values(access.loadRawJsonMap()).filter((e) => (e.lang || 'tangut') === 'tangut');
    for (const e of raw) {
      const st = access.resolveStatus(e);
      if (st === 'verified') verifiedCount += 1;
      else if (st === 'imported') importedCount += 1;
      else draftCount += 1;
    }
    allEntries = raw
      .filter((e) => {
        const st = access.resolveStatus(e);
        if (st === 'verified') return false;
        if (scope === 'imported' && st !== 'imported') return false;
        if (scope === 'draft' && st !== 'draft') return false;
        if (sourceFilter && sourceFilter !== 'all' && (e.sourceDoc || '') !== sourceFilter) return false;
        return true;
      })
      .slice(0, 3500);
  }

  const scored: ActiveReviewQueueItem[] = [];

  for (const entry of allEntries) {
    const sents = entry.sentences || [];
    if (!sents.length) continue;

    const ambigSet = new Set<string>();
    const legacySet = new Set<string>();
    let hasGluedAffix = false;
    let hasUncertainToken = false;
    let totalTokens = 0;
    let hasFt = false;

    for (const s of sents) {
      if ((s.ft || '').trim().length >= 4) hasFt = true;
      const toks = s.tokens || [];
      totalTokens += toks.length;
      for (const tok of toks) {
        const gla = String(tok.gla || '').trim();
        const glc = String(tok.glc || '').trim();
        const tangutChars = Array.from(gla).filter((ch) => {
          const cp = ch.codePointAt(0) || 0;
          return (cp >= 0x17000 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f);
        });
        if (tangutChars.length === 0) continue;
        const tStr = tangutChars.join('');

        if (HIGH_AMBIGUITY_YUEJI_PARTICLES[tStr]) {
          ambigSet.add(`${tStr} (${HIGH_AMBIGUITY_YUEJI_PARTICLES[tStr]})`);
        }
        if (tangutChars.length >= 2 && /[=\-]/.test(glc)) {
          hasGluedAffix = true;
        }
        const bare = glc.replace(/^\[|\]$/g, '').replace(/^-+|-+$/g, '').toUpperCase();
        if (LEGACY_TO_YUEJI_TAG_MAP[bare]) {
          legacySet.add(`${bare}→${LEGACY_TO_YUEJI_TAG_MAP[bare]}`);
        }
        if (glc === '?' || glc === '△' || /\[[AB]$/.test(glc) || /\[\?\]/.test(gla)) {
          hasUncertainToken = true;
        }
      }
    }

    if (totalTokens < 3) continue;
    if (focus === 'ambiguous_particles' && ambigSet.size === 0) continue;
    if (focus === 'non_yueji_tags' && legacySet.size === 0) continue;
    if (focus === 'glued_affixes' && !hasGluedAffix) continue;
    if (focus === 'uncertain' && !hasUncertainToken) continue;

    let score = 0;
    const reasons: string[] = [];

    if (ambigSet.size > 0) {
      score += Math.min(36, ambigSet.size * 12);
      reasons.push(`高歧義虛詞 ${ambigSet.size} 個`);
    }
    if (legacySet.size > 0) {
      score += Math.min(28, 16 + legacySet.size * 4);
      reasons.push(`含待統一舊標籤（${Array.from(legacySet).slice(0, 2).join('、')}）`);
    }
    if (hasGluedAffix) {
      score += 18;
      reasons.push('含黏連詞綴（待依統一標準切分）');
    }
    if (hasUncertainToken) {
      score += 20;
      reasons.push('含待核查標記（?/△/殘括號）');
    }
    if (totalTokens >= 4 && totalTokens <= 18 && hasFt) {
      score += 10;
      reasons.push('黃金長度＋完整譯文');
    }
    if ((entry.sourceDoc || '').includes('Yue Ji') || (entry.sourceDoc || '').includes('姬越')) {
      score += 8;
      reasons.push('基準語法教材例句');
    }

    if (score < 12) continue;

    const { markdown: yuejiNormalizedMarkdown, changed: changedByYuejiNorm } =
      buildYueJiNormalizedMarkdown(entry);

    scored.push({
      entry,
      priorityScore: Math.min(100, score),
      reasons,
      ambiguousParticles: Array.from(ambigSet).slice(0, 6),
      legacyTags: Array.from(legacySet).slice(0, 5),
      hasGluedAffix,
      hasUncertainToken,
      yuejiNormalizedMarkdown,
      changedByYuejiNorm,
    });
  }

  const sorted = scored.toSorted((a, b) => b.priorityScore - a.priorityScore);
  const milestones = [250, 500, 1000, 2000, 5000];
  const nextMilestone = milestones.find((m) => m > verifiedCount) || verifiedCount + 500;

  return {
    standard: 'Unified Leipzig + GX2024.11',
    verifiedCount,
    importedCount,
    draftCount,
    nextMilestone,
    totalCandidates: sorted.length,
    items: sorted.slice(0, limit),
    storageEngine,
  };
}
