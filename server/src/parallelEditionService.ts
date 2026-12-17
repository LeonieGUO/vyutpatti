import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ParallelLang, ParallelWitness } from './grammarKbService.js';
import { getDataDir } from './storage.js';
import { searchUdTreebank } from './udSyntaxService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ParallelEditionUnit {
  id: string;
  index: number;
  section?: string;
  witnesses: ParallelWitness[];
  notes?: string[];
  languages: ParallelLang[];
}

export interface ParallelEditionRecord {
  id: string;
  title: string;
  subtitle?: string;
  languages: ParallelLang[];
  citation?: string;
  description?: string;
  curator?: string;
  updatedAt: string;
  unitCount: number;
  collatedUnitCount: number;
  trilingualUnitCount: number;
  units: ParallelEditionUnit[];
  referenceAppendices?: Array<{
    id: string;
    title: string;
    language: ParallelLang;
    citation?: string;
    content: string;
  }>;
}

export type ParallelEditionSummary = Omit<ParallelEditionRecord, 'units' | 'referenceAppendices'> & {
  appendixCount: number;
};

function getParallelEditionsPath(): string {
  return path.join(getDataDir(), 'parallel_editions.json');
}

function loadUserParallelEditions(): ParallelEditionRecord[] {
  const filePath = getParallelEditionsPath();
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    if (Array.isArray(raw)) return raw as ParallelEditionRecord[];
    if (raw && Array.isArray(raw.editions)) return raw.editions as ParallelEditionRecord[];
    return [];
  } catch {
    return [];
  }
}

let cachedUdEditions: ParallelEditionRecord[] | null = null;

function buildUdParallelEditions(): ParallelEditionRecord[] {
  if (cachedUdEditions) return cachedUdEditions;
  const out: ParallelEditionRecord[] = [];
  const defs = [
    {
      id: 'ud_lotus_sutra_parallel',
      tbId: 'txg_lotus',
      title: '西夏《法華經》第二十五品〈普門品〉（夏・漢・英平行對勘）',
      subtitle: 'Lotus Sūtra Ch. 25 (Samantamukha) · Tangut–Classical Chinese–English',
      citation: 'UD_Tangut-MiCA (陳炳應 1985 圖解本寫本轉錄 / Tak Wai Wong UD)',
      description: '收錄《法華經・觀世音菩薩普門品》84 句西夏文與鳩摩羅什漢譯及英譯逐句平行對勘。',
    },
    {
      id: 'ud_avatamsaka_sutra_parallel',
      tbId: 'txg_avatamsaka',
      title: '西夏《華嚴經》卷七十七（夏・漢・英平行對勘）',
      subtitle: 'Avataṃsaka Sūtra Fasc. 77 · Tangut–Classical Chinese–English',
      citation: 'UD_Tangut-MiCA (荒川慎太郎 2011 普林斯頓藏寫本轉錄)',
      description: '收錄《華嚴經》卷七十七 419 句西夏文與實叉難陀漢譯及英譯逐句平行對勘。',
    },
  ];

  for (const def of defs) {
    try {
      const res = searchUdTreebank({ treebankId: def.tbId, limit: 200 });
      if (!res.matches.length) continue;
      // Load full set by raising limit via chunked or direct search
      const fullRes = searchUdTreebank({ treebankId: def.tbId, limit: 500 });
      const units: ParallelEditionUnit[] = [];
      let collated = 0;
      let trilingual = 0;

      fullRes.matches.forEach((m, idx) => {
        const witnesses: ParallelWitness[] = [];
        const langs = new Set<ParallelLang>();
        witnesses.push({
          lang: 'tangut',
          label: m.sentId,
          text: m.text,
          glossMarkdown: [
            '```gloss',
            `\\num ${idx + 1}`,
            `\\ex ${m.text}`,
            `\\gla ${m.tokens.map((t) => t.form).join(' ')}`,
            `\\glb ${m.tokens.map((t) => t.translit || '—').join(' ')}`,
            `\\glc ${m.tokens.map((t) => (t.gloss || t.upos).split(/[;,]/)[0].replace(/\s+/g, '.')).join(' ')}`,
            m.textLzh ? `\\ft ${m.textLzh}` : '',
            '```',
          ]
            .filter(Boolean)
            .join('\n'),
        });
        langs.add('tangut');

        if (m.textLzh) {
          witnesses.push({
            lang: 'chinese',
            label: '漢譯',
            text: m.textLzh,
          });
          langs.add('chinese');
        }
        if (m.textEn) {
          witnesses.push({
            lang: 'english',
            label: 'English',
            text: m.textEn,
          });
          langs.add('english');
        }

        if (langs.size >= 2) collated++;
        if (langs.size >= 3) trilingual++;
        units.push({
          id: m.sentId,
          index: idx,
          witnesses,
          languages: Array.from(langs),
        });
      });

      out.push({
        id: def.id,
        title: def.title,
        subtitle: def.subtitle,
        languages: ['tangut', 'chinese', 'english'],
        citation: def.citation,
        description: def.description,
        curator: 'Universal Dependencies · UD_Tangut-MiCA',
        updatedAt: '2026-12-17T00:00:00.000Z',
        unitCount: units.length,
        collatedUnitCount: collated,
        trilingualUnitCount: trilingual,
        units,
      });
    } catch {
      // ignore if treebank missing
    }
  }

  cachedUdEditions = out;
  return out;
}

let cachedStarterEditions: ParallelEditionRecord[] | null = null;

function loadBundledStarterParallelEditions(): ParallelEditionRecord[] {
  if (cachedStarterEditions) return cachedStarterEditions;
  const candidates = [
    path.resolve(__dirname, '../philology/starter-data/juyongguan_parallel_editions.json'),
    path.resolve(__dirname, '../../server/philology/starter-data/juyongguan_parallel_editions.json'),
  ];
  for (const fp of candidates) {
    if (!fs.existsSync(fp)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(fp, 'utf-8'));
      const list = Array.isArray(raw)
        ? (raw as ParallelEditionRecord[])
        : raw && Array.isArray(raw.editions)
          ? (raw.editions as ParallelEditionRecord[])
          : [];
      cachedStarterEditions = list;
      return list;
    } catch {
      // ignore corrupted starter file
    }
  }
  cachedStarterEditions = [];
  return [];
}

function getAllParallelEditions(): ParallelEditionRecord[] {
  const userEditions = loadUserParallelEditions();
  const seenIds = new Set(userEditions.map((e) => e.id));
  const combined: ParallelEditionRecord[] = [...userEditions];

  for (const starter of loadBundledStarterParallelEditions()) {
    if (!seenIds.has(starter.id)) {
      seenIds.add(starter.id);
      combined.push(starter);
    }
  }
  for (const ud of buildUdParallelEditions()) {
    if (!seenIds.has(ud.id)) {
      seenIds.add(ud.id);
      combined.push(ud);
    }
  }
  return combined;
}

export function listParallelEditions(): ParallelEditionSummary[] {
  const combined = getAllParallelEditions();

  return combined.map((e) => ({
    id: e.id,
    title: e.title,
    subtitle: e.subtitle,
    languages: e.languages,
    citation: e.citation,
    description: e.description,
    curator: e.curator,
    updatedAt: e.updatedAt,
    unitCount: e.unitCount,
    collatedUnitCount: e.collatedUnitCount,
    trilingualUnitCount: e.trilingualUnitCount,
    appendixCount: e.referenceAppendices?.length || 0,
  }));
}

export function getParallelEdition(
  id: string,
  params?: {
    query?: string;
    filter?: 'all' | 'collated' | 'trilingual' | 'notes';
    section?: string;
    limit?: number;
    offset?: number;
  },
): {
  edition: ParallelEditionSummary;
  sections: Array<{ name: string; count: number }>;
  totalMatched: number;
  units: ParallelEditionUnit[];
  referenceAppendices: NonNullable<ParallelEditionRecord['referenceAppendices']>;
} | null {
  const all = getAllParallelEditions();
  const found = all.find((e) => e.id === id);
  if (!found) return null;

  const sectionCounts = new Map<string, number>();
  for (const u of found.units) {
    const sec = u.section || '正文';
    sectionCounts.set(sec, (sectionCounts.get(sec) || 0) + 1);
  }

  const q = (params?.query || '').trim().toLowerCase();
  const filter = params?.filter || 'all';
  const sectionFilter = (params?.section || '').trim();
  const offset = Math.max(0, Number(params?.offset) || 0);
  const limit = Math.min(300, Math.max(1, Number(params?.limit) || 80));

  let list = found.units;
  if (filter === 'collated') {
    list = list.filter((u) => u.languages.length >= 2);
  } else if (filter === 'trilingual') {
    list = list.filter((u) => u.languages.length >= 3);
  } else if (filter === 'notes') {
    list = list.filter((u) => Array.isArray(u.notes) && u.notes.length > 0);
  }

  if (sectionFilter && sectionFilter !== 'all') {
    list = list.filter((u) => (u.section || '正文') === sectionFilter);
  }

  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    list = list.filter((u) => {
      const hay = [
        u.id,
        u.section || '',
        ...(u.notes || []),
        ...u.witnesses.map((w) => `${w.label} ${w.text} ${w.translation || ''} ${w.glossMarkdown || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  const summary: ParallelEditionSummary = {
    id: found.id,
    title: found.title,
    subtitle: found.subtitle,
    languages: found.languages,
    citation: found.citation,
    description: found.description,
    curator: found.curator,
    updatedAt: found.updatedAt,
    unitCount: found.unitCount,
    collatedUnitCount: found.collatedUnitCount,
    trilingualUnitCount: found.trilingualUnitCount,
    appendixCount: found.referenceAppendices?.length || 0,
  };

  return {
    edition: summary,
    sections: Array.from(sectionCounts.entries()).map(([name, count]) => ({ name, count })),
    totalMatched: list.length,
    units: list.slice(offset, offset + limit),
    referenceAppendices: found.referenceAppendices || [],
  };
}
