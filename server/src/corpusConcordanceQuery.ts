import type {
  CorpusInterpretation,
  CorpusVerificationStatus,
  GlossCacheEntry,
  InterpretationStance,
} from './corpusTypes.js';

export interface CorpusQueryDb {
  prepare(sql: string): {
    all(...params: unknown[]): Array<Record<string, unknown>>;
  };
}

export interface MorphemeConcordanceItem {
  headword: string;
  totalOccurrences: number;
  verifiedOccurrences: number;
  sourceCount: number;
  readings: Array<{ glb: string; count: number }>;
  glossDistribution: Array<{ glc: string; count: number }>;
  sources: Array<{ name: string; count: number }>;
  apparatusNotes: Array<{
    entryKey: string;
    sourceDoc: string;
    scholar: string;
    citation?: string;
    stance: InterpretationStance;
    reading?: string;
    commentary: string;
  }>;
  examples: Array<{
    entryKey: string;
    sourceDoc: string;
    status: CorpusVerificationStatus;
    ex: string;
    ft: string;
    glb: string;
    glc: string;
  }>;
}

export function executeMorphemeConcordanceQuery(
  access: {
    getSqliteDb: () => CorpusQueryDb | null;
    getMemoryMap: () => Record<string, GlossCacheEntry>;
    resolveStatus: (e: GlossCacheEntry) => CorpusVerificationStatus;
  },
  params?: {
    lang?: string;
    query?: string;
    minCount?: number;
    divergentOnly?: boolean;
    limit?: number;
    offset?: number;
  },
): {
  totalHeadwords: number;
  filteredHeadwords: number;
  totalTokensIndexed: number;
  items: MorphemeConcordanceItem[];
  storageEngine: 'sqlite-fts5' | 'memory-index';
} {
  const langFilter = (params?.lang || 'tangut').trim().toLowerCase();
  const q = (params?.query || '').trim().toLowerCase();
  const minCount = Math.max(1, Number(params?.minCount) || 1);
  const divergentOnly = Boolean(params?.divergentOnly);
  const offset = Math.max(0, Number(params?.offset) || 0);
  const limit = Math.min(100, Math.max(1, Number(params?.limit) || 30));

  interface Acc {
    headword: string;
    totalOccurrences: number;
    verifiedOccurrences: number;
    readings: Map<string, number>;
    glosses: Map<string, number>;
    sources: Map<string, number>;
    examples: MorphemeConcordanceItem['examples'];
    seenExampleKeys: Set<string>;
  }

  const accMap = new Map<string, Acc>();
  const apparatusByForm: Array<{
    entryKey: string;
    sourceDoc: string;
    targetForm: string;
    scholar: string;
    citation?: string;
    stance: InterpretationStance;
    reading?: string;
    commentary: string;
  }> = [];
  let totalTokensIndexed = 0;
  let storageEngine: 'sqlite-fts5' | 'memory-index' = 'memory-index';

  const pushToken = (t: {
    entryKey: string;
    sourceDoc: string;
    statusRank: number;
    glaNorm: string;
    glb: string;
    glc: string;
    exText: string;
    ftText: string;
  }) => {
    totalTokensIndexed += 1;
    let acc = accMap.get(t.glaNorm);
    if (!acc) {
      acc = {
        headword: t.glaNorm,
        totalOccurrences: 0,
        verifiedOccurrences: 0,
        readings: new Map(),
        glosses: new Map(),
        sources: new Map(),
        examples: [],
        seenExampleKeys: new Set(),
      };
      accMap.set(t.glaNorm, acc);
    }
    acc.totalOccurrences += 1;
    if (t.statusRank === 0) acc.verifiedOccurrences += 1;
    if (t.glb && t.glb !== '—') acc.readings.set(t.glb, (acc.readings.get(t.glb) || 0) + 1);
    if (t.glc && t.glc !== '—') acc.glosses.set(t.glc, (acc.glosses.get(t.glc) || 0) + 1);
    acc.sources.set(t.sourceDoc, (acc.sources.get(t.sourceDoc) || 0) + 1);
    if (acc.examples.length < 6 && !acc.seenExampleKeys.has(t.entryKey)) {
      acc.seenExampleKeys.add(t.entryKey);
      acc.examples.push({
        entryKey: t.entryKey,
        sourceDoc: t.sourceDoc,
        status: t.statusRank === 0 ? 'verified' : 'imported',
        ex: t.exText,
        ft: t.ftText,
        glb: t.glb,
        glc: t.glc,
      });
    }
  };

  const db = access.getSqliteDb();
  if (db) {
    storageEngine = 'sqlite-fts5';
    const langClause = langFilter && langFilter !== 'all' ? 'WHERE INSTR(lang, ?) > 0' : '';
    const langArgs = langFilter && langFilter !== 'all' ? [langFilter] : [];
    const tokenRows = db
      .prepare(
        `SELECT entry_key, source_doc, status_rank, gla_norm, glb, glc, ex_text, ft_text
         FROM corpus_tokens ${langClause}
         ORDER BY status_rank ASC, updated_at DESC`,
      )
      .all(...langArgs);
    for (const r of tokenRows) {
      pushToken({
        entryKey: String(r.entry_key),
        sourceDoc: String(r.source_doc || '未知文獻'),
        statusRank: Number(r.status_rank),
        glaNorm: String(r.gla_norm),
        glb: String(r.glb || ''),
        glc: String(r.glc || ''),
        exText: String(r.ex_text || ''),
        ftText: String(r.ft_text || ''),
      });
    }
    const interpRows = db
      .prepare(
        `SELECT key, source_doc, interpretations_json
         FROM corpus_entries
         WHERE interpretation_count > 0 ${langFilter && langFilter !== 'all' ? 'AND INSTR(lang, ?) > 0' : ''}`,
      )
      .all(...langArgs);
    for (const r of interpRows) {
      try {
        const list = JSON.parse(String(r.interpretations_json || '[]')) as CorpusInterpretation[];
        for (const item of list) {
          if (item.targetForm?.trim()) {
            apparatusByForm.push({
              entryKey: String(r.key),
              sourceDoc: String(r.source_doc || ''),
              targetForm: item.targetForm.trim(),
              scholar: item.scholar,
              citation: item.citation,
              stance: item.stance,
              reading: item.reading,
              commentary: item.commentary,
            });
          }
        }
      } catch {
        // ignore
      }
    }
  } else {
    const map = access.getMemoryMap();
    for (const e of Object.values(map)) {
      const st = access.resolveStatus(e);
      if (st === 'draft') continue;
      const lang = (e.lang || e.detectedScript || 'tangut').toLowerCase();
      if (langFilter && langFilter !== 'all' && !lang.includes(langFilter)) continue;
      const src = (e.sourceDoc || '未知文獻').trim();
      for (const s of e.sentences || []) {
        for (const tok of s.tokens || []) {
          const form = tok.gla?.replace(/[།༎।॥,.;:，。；：]+$/g, '').trim();
          if (!form || form.length < 2 || !tok.glc || tok.glc === '—') continue;
          pushToken({
            entryKey: e.key,
            sourceDoc: src,
            statusRank: st === 'verified' ? 0 : 1,
            glaNorm: form,
            glb: String(tok.glb || '').trim(),
            glc: tok.glc.trim(),
            exText: String(s.ex || ''),
            ftText: String(s.ft || ''),
          });
        }
      }
      for (const item of e.interpretations || []) {
        if (item.targetForm?.trim()) {
          apparatusByForm.push({
            entryKey: e.key,
            sourceDoc: src,
            targetForm: item.targetForm.trim(),
            scholar: item.scholar,
            citation: item.citation,
            stance: item.stance,
            reading: item.reading,
            commentary: item.commentary,
          });
        }
      }
    }
  }

  const allItems: MorphemeConcordanceItem[] = Array.from(accMap.values()).map((acc) => {
    const notes = apparatusByForm
      .filter(
        (a) =>
          a.targetForm === acc.headword ||
          a.targetForm.includes(acc.headword) ||
          acc.headword.includes(a.targetForm),
      )
      .map(({ targetForm: _tf, ...rest }) => rest);
    return {
      headword: acc.headword,
      totalOccurrences: acc.totalOccurrences,
      verifiedOccurrences: acc.verifiedOccurrences,
      sourceCount: acc.sources.size,
      readings: Array.from(acc.readings.entries())
        .map(([glb, count]) => ({ glb, count }))
        .toSorted((a, b) => b.count - a.count)
        .slice(0, 6),
      glossDistribution: Array.from(acc.glosses.entries())
        .map(([glc, count]) => ({ glc, count }))
        .toSorted((a, b) => b.count - a.count)
        .slice(0, 12),
      sources: Array.from(acc.sources.entries())
        .map(([name, count]) => ({ name, count }))
        .toSorted((a, b) => b.count - a.count),
      apparatusNotes: notes,
      examples: acc.examples,
    };
  });

  let filtered = allItems.filter((it) => it.totalOccurrences >= minCount);
  if (divergentOnly) {
    filtered = filtered.filter(
      (it) =>
        it.apparatusNotes.length > 0 ||
        (it.sourceCount >= 2 && it.glossDistribution.length >= 2),
    );
  }
  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    filtered = filtered.filter((it) => {
      const hay = [
        it.headword,
        ...it.readings.map((r) => r.glb),
        ...it.glossDistribution.map((g) => g.glc),
        ...it.sources.map((s) => s.name),
        ...it.apparatusNotes.map((n) => `${n.scholar} ${n.reading || ''} ${n.commentary}`),
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  const sorted = filtered.toSorted((a, b) => {
    if (q) {
      const aExact = a.headword.toLowerCase() === q ? 1 : 0;
      const bExact = b.headword.toLowerCase() === q ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
    }
    if (b.apparatusNotes.length !== a.apparatusNotes.length && divergentOnly) {
      return b.apparatusNotes.length - a.apparatusNotes.length;
    }
    return b.totalOccurrences - a.totalOccurrences;
  });

  return {
    totalHeadwords: allItems.length,
    filteredHeadwords: sorted.length,
    totalTokensIndexed,
    items: sorted.slice(offset, offset + limit),
    storageEngine,
  };
}
