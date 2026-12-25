import * as fs from 'node:fs';
import * as path from 'node:path';
import { getDataDir } from './storage.js';

export type StudyModuleId =
  | 'reader'
  | 'lexicon'
  | 'corpus'
  | 'collation'
  | 'gloss'
  | 'syntax'
  | 'kb'
  | 'notes'
  | 'review'
  | 'dw-blogs'
  | 'ime'
  | 'converter'
  | 'catalog';

export type StudyBucketKey =
  | 'reader'
  | 'lexicon'
  | 'corpus'
  | 'gloss_syntax'
  | 'kb_notes'
  | 'tools';

export interface StudyTimeDayRecord {
  date: string; // YYYY-MM-DD (local date sent by client)
  modules: Record<string, number>; // moduleId -> seconds
  docs: Record<string, number>; // docId -> seconds
  pulses: number;
}

export interface StudyTimeDocMeta {
  title: string;
  author?: string;
  lastReadAt: string;
}

export interface StudyTimeStoreFile {
  version: 1;
  updatedAt: string;
  days: Record<string, StudyTimeDayRecord>;
  docMeta: Record<string, StudyTimeDocMeta>;
}

export interface StudyTimeHeartbeatInput {
  date?: string; // YYYY-MM-DD
  module: string;
  seconds: number;
  docId?: string;
  docTitle?: string;
  docAuthor?: string;
}

export interface StackedSeriesBar {
  id: string;
  label: string;
  shortLabel: string;
  totalSeconds: number;
  /** Above-baseline stacked segments keyed by series id */
  segments: Record<string, number>;
  /** Below-baseline segment (tools in module view, or other docs in paper view) */
  belowSeconds: number;
  belowLabel?: string;
}

export interface StudyModuleSummaryRow {
  key: StudyBucketKey;
  totalSeconds: number;
  periodDaySeconds: number;
  periodWeekSeconds: number;
  sharePct: number;
  belowBaseline?: boolean;
}

export interface StudyDocSummaryRow {
  docId: string;
  title: string;
  author?: string;
  totalSeconds: number;
  periodDaySeconds: number;
  periodWeekSeconds: number;
  lastReadAt: string;
  sharePct: number;
}

export interface StudyTimeSummary {
  updatedAt: string;
  todayDate: string;
  todaySeconds: number;
  thisWeekSeconds: number;
  allTimeSeconds: number;
  streakDays: number;
  activeDaysTotal: number;
  /** 20-day and 20-week stacked bar datasets by module bucket */
  moduleSeries: {
    day: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
    week: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
  };
  /** 20-day and 20-week stacked bar datasets by top documents */
  docSeries: {
    topDocIds: string[];
    topDocLabels: Record<string, string>;
    day: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
    week: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
  };
  modules: StudyModuleSummaryRow[];
  documents: StudyDocSummaryRow[];
}

const VALID_MODULES = new Set<string>([
  'reader',
  'lexicon',
  'corpus',
  'collation',
  'gloss',
  'syntax',
  'kb',
  'notes',
  'review',
  'dw-blogs',
  'ime',
  'converter',
  'catalog',
]);

const MAX_HEARTBEAT_SECONDS = 120;
const BAR_COUNT = 20;

let cachedDataDir: string | null = null;
let storeCache: StudyTimeStoreFile | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function getStudyTimePath(): string {
  return path.join(getDataDir(), 'study_time.json');
}

function emptyStore(): StudyTimeStoreFile {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    days: {},
    docMeta: {},
  };
}

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYmd(ymd: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtMonthDay(d: Date): string {
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
}

function fmtWeekRange(start: Date, end: Date): string {
  if (start.getMonth() === end.getMonth()) {
    return `${MONTHS_SHORT[start.getMonth()]} ${start.getDate()}–${end.getDate()}`;
  }
  return `${MONTHS_SHORT[start.getMonth()]} ${start.getDate()} – ${MONTHS_SHORT[end.getMonth()]} ${end.getDate()}`;
}

function getMonday(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = out.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  out.setDate(out.getDate() + diff);
  return out;
}

export function mapModuleToBucket(moduleId: string): StudyBucketKey {
  switch (moduleId) {
    case 'reader':
      return 'reader';
    case 'lexicon':
      return 'lexicon';
    case 'corpus':
    case 'collation':
      return 'corpus';
    case 'gloss':
    case 'syntax':
      return 'gloss_syntax';
    case 'kb':
    case 'notes':
    case 'review':
    case 'dw-blogs':
      return 'kb_notes';
    case 'ime':
    case 'converter':
    case 'catalog':
    default:
      return 'tools';
  }
}

function loadStore(): StudyTimeStoreFile {
  const dir = getDataDir();
  if (storeCache && cachedDataDir === dir) return storeCache;
  cachedDataDir = dir;
  const p = getStudyTimePath();
  if (!fs.existsSync(p)) {
    storeCache = emptyStore();
    return storeCache;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as Partial<StudyTimeStoreFile>;
    storeCache = {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
      docMeta: parsed.docMeta && typeof parsed.docMeta === 'object' ? parsed.docMeta : {},
    };
    return storeCache;
  } catch {
    storeCache = emptyStore();
    return storeCache;
  }
}

function writeStoreNow(store: StudyTimeStoreFile): void {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const p = getStudyTimePath();
  const tmp = `${p}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmp, p);
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    if (storeCache) {
      try {
        writeStoreNow(storeCache);
      } catch {
        // ignore transient write error
      }
    }
  }, 1500);
}

export function flushStudyTimeStore(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (storeCache) {
    writeStoreNow(storeCache);
  }
}

export function recordStudyTimeHeartbeat(input: StudyTimeHeartbeatInput): {
  ok: true;
  date: string;
  recordedSeconds: number;
} {
  const store = loadStore();
  const rawModule = String(input.module || '').trim();
  const moduleId = VALID_MODULES.has(rawModule) ? rawModule : 'reader';
  const clamped = Math.max(0, Math.min(MAX_HEARTBEAT_SECONDS, Math.round(Number(input.seconds) || 0)));
  const dateStr =
    typeof input.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.date)
      ? input.date
      : formatLocalDate(new Date());

  if (clamped <= 0) {
    return { ok: true, date: dateStr, recordedSeconds: 0 };
  }

  let day = store.days[dateStr];
  if (!day) {
    day = { date: dateStr, modules: {}, docs: {}, pulses: 0 };
    store.days[dateStr] = day;
  }
  day.modules[moduleId] = (day.modules[moduleId] || 0) + clamped;
  day.pulses = (day.pulses || 0) + 1;

  const docId = typeof input.docId === 'string' ? input.docId.trim() : '';
  if (docId) {
    day.docs[docId] = (day.docs[docId] || 0) + clamped;
    const prevMeta = store.docMeta[docId];
    const cleanTitle =
      typeof input.docTitle === 'string' && input.docTitle.trim()
        ? input.docTitle.trim().slice(0, 180)
        : prevMeta?.title || docId;
    const cleanAuthor =
      typeof input.docAuthor === 'string' && input.docAuthor.trim()
        ? input.docAuthor.trim().slice(0, 120)
        : prevMeta?.author;
    store.docMeta[docId] = {
      title: cleanTitle,
      ...(cleanAuthor ? { author: cleanAuthor } : {}),
      lastReadAt: new Date().toISOString(),
    };
  }

  store.updatedAt = new Date().toISOString();
  scheduleFlush();
  return { ok: true, date: dateStr, recordedSeconds: clamped };
}

export function resetStudyTimeStore(): StudyTimeSummary {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  cachedDataDir = getDataDir();
  storeCache = emptyStore();
  writeStoreNow(storeCache);
  return getStudyTimeSummary();
}

export function getStudyTimeSummary(referenceDateStr?: string): StudyTimeSummary {
  const store = loadStore();
  const today =
    typeof referenceDateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateStr)
      ? parseYmd(referenceDateStr)
      : new Date();
  const todayStr = formatLocalDate(today);

  // Build 20-day window ending today
  const dayDates: Date[] = [];
  for (let i = BAR_COUNT - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    dayDates.push(d);
  }
  const dayDateSet = new Set(dayDates.map(formatLocalDate));

  // Build 20-week window ending the week of today (Monday..Sunday)
  const thisMonday = getMonday(today);
  const weekStarts: Date[] = [];
  for (let i = BAR_COUNT - 1; i >= 0; i--) {
    const w = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - i * 7);
    weekStarts.push(w);
  }
  const weekStartStrs = weekStarts.map(formatLocalDate);
  const weekRangeSet = new Set<string>();
  const dateToWeekIdx = new Map<string, number>();
  for (let wi = 0; wi < weekStarts.length; wi++) {
    const ws = weekStarts[wi];
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + offset);
      const ds = formatLocalDate(d);
      weekRangeSet.add(ds);
      dateToWeekIdx.set(ds, wi);
    }
  }

  // Aggregate all-time totals & per-bucket / per-doc totals
  let allTimeSeconds = 0;
  let activeDaysTotal = 0;
  const allModuleTotals: Record<StudyBucketKey, number> = {
    reader: 0,
    lexicon: 0,
    corpus: 0,
    gloss_syntax: 0,
    kb_notes: 0,
    tools: 0,
  };
  const dayModuleTotals: Record<StudyBucketKey, number> = {
    reader: 0,
    lexicon: 0,
    corpus: 0,
    gloss_syntax: 0,
    kb_notes: 0,
    tools: 0,
  };
  const weekModuleTotals: Record<StudyBucketKey, number> = {
    reader: 0,
    lexicon: 0,
    corpus: 0,
    gloss_syntax: 0,
    kb_notes: 0,
    tools: 0,
  };

  const allDocTotals = new Map<string, number>();
  const dayDocTotals = new Map<string, number>();
  const weekDocTotals = new Map<string, number>();

  for (const [ds, rec] of Object.entries(store.days)) {
    let daySum = 0;
    for (const [mod, sec] of Object.entries(rec.modules || {})) {
      const s = Number(sec) || 0;
      if (s <= 0) continue;
      daySum += s;
      const bk = mapModuleToBucket(mod);
      allModuleTotals[bk] += s;
      if (dayDateSet.has(ds)) dayModuleTotals[bk] += s;
      if (weekRangeSet.has(ds)) weekModuleTotals[bk] += s;
    }
    if (daySum > 0) {
      allTimeSeconds += daySum;
      activeDaysTotal += 1;
    }
    for (const [docId, sec] of Object.entries(rec.docs || {})) {
      const s = Number(sec) || 0;
      if (s <= 0) continue;
      allDocTotals.set(docId, (allDocTotals.get(docId) || 0) + s);
      if (dayDateSet.has(ds)) dayDocTotals.set(docId, (dayDocTotals.get(docId) || 0) + s);
      if (weekRangeSet.has(ds)) weekDocTotals.set(docId, (weekDocTotals.get(docId) || 0) + s);
    }
  }

  // Compute current streak ending today (or yesterday if today not started yet)
  let streakDays = 0;
  const hasActivity = (ds: string) => {
    const rec = store.days[ds];
    if (!rec) return false;
    return Object.values(rec.modules || {}).reduce((acc, v) => acc + (Number(v) || 0), 0) > 0;
  };
  const startOffset = hasActivity(todayStr) ? 0 : 1;
  for (let i = startOffset; i < 3650; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    if (hasActivity(formatLocalDate(d))) streakDays++;
    else break;
  }

  // Today & this week totals
  const todayRec = store.days[todayStr];
  const todaySeconds = todayRec
    ? Object.values(todayRec.modules || {}).reduce((a, b) => a + (Number(b) || 0), 0)
    : 0;
  let thisWeekSeconds = 0;
  for (let offset = 0; offset < 7; offset++) {
    const d = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() + offset);
    const rec = store.days[formatLocalDate(d)];
    if (!rec) continue;
    thisWeekSeconds += Object.values(rec.modules || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  }

  // Helper to build module-bucket stacked bars
  const ABOVE_BUCKETS: StudyBucketKey[] = ['reader', 'lexicon', 'corpus', 'gloss_syntax', 'kb_notes'];

  const moduleDayBars: StackedSeriesBar[] = dayDates.map((d) => {
    const ds = formatLocalDate(d);
    const rec = store.days[ds];
    const segs: Record<string, number> = {
      reader: 0,
      lexicon: 0,
      corpus: 0,
      gloss_syntax: 0,
      kb_notes: 0,
    };
    let below = 0;
    if (rec) {
      for (const [mod, sec] of Object.entries(rec.modules || {})) {
        const s = Number(sec) || 0;
        if (s <= 0) continue;
        const bk = mapModuleToBucket(mod);
        if (bk === 'tools') below += s;
        else segs[bk] += s;
      }
    }
    const total = ABOVE_BUCKETS.reduce((a, k) => a + segs[k], 0) + below;
    return {
      id: ds,
      label: fmtMonthDay(d),
      shortLabel: fmtMonthDay(d),
      totalSeconds: total,
      segments: segs,
      belowSeconds: below,
    };
  });

  const moduleWeekBars: StackedSeriesBar[] = weekStarts.map((ws, wi) => {
    const we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6);
    const segs: Record<string, number> = {
      reader: 0,
      lexicon: 0,
      corpus: 0,
      gloss_syntax: 0,
      kb_notes: 0,
    };
    let below = 0;
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + offset);
      const rec = store.days[formatLocalDate(d)];
      if (!rec) continue;
      for (const [mod, sec] of Object.entries(rec.modules || {})) {
        const s = Number(sec) || 0;
        if (s <= 0) continue;
        const bk = mapModuleToBucket(mod);
        if (bk === 'tools') below += s;
        else segs[bk] += s;
      }
    }
    const total = ABOVE_BUCKETS.reduce((a, k) => a + segs[k], 0) + below;
    return {
      id: weekStartStrs[wi],
      label: fmtWeekRange(ws, we),
      shortLabel: fmtMonthDay(ws),
      totalSeconds: total,
      segments: segs,
      belowSeconds: below,
    };
  });

  // Rank top 4 documents for stacked paper bars (ranked by 20-week seconds, fallback all-time)
  const rankedDocs = [...allDocTotals.entries()].sort((a, b) => {
    const wa = weekDocTotals.get(a[0]) || 0;
    const wb = weekDocTotals.get(b[0]) || 0;
    if (wb !== wa) return wb - wa;
    return b[1] - a[1];
  });
  const topDocIds = rankedDocs.slice(0, 4).map(([id]) => id);
  const topDocSet = new Set(topDocIds);
  const topDocLabels: Record<string, string> = {};
  for (const id of topDocIds) {
    topDocLabels[id] = store.docMeta[id]?.title || id;
  }

  const docDayBars: StackedSeriesBar[] = dayDates.map((d) => {
    const ds = formatLocalDate(d);
    const rec = store.days[ds];
    const segs: Record<string, number> = {};
    for (const id of topDocIds) segs[id] = 0;
    let below = 0;
    if (rec) {
      for (const [docId, sec] of Object.entries(rec.docs || {})) {
        const s = Number(sec) || 0;
        if (s <= 0) continue;
        if (topDocSet.has(docId)) segs[docId] += s;
        else below += s;
      }
    }
    const total = topDocIds.reduce((a, id) => a + segs[id], 0) + below;
    return {
      id: ds,
      label: fmtMonthDay(d),
      shortLabel: fmtMonthDay(d),
      totalSeconds: total,
      segments: segs,
      belowSeconds: below,
    };
  });

  const docWeekBars: StackedSeriesBar[] = weekStarts.map((ws, wi) => {
    const we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6);
    const segs: Record<string, number> = {};
    for (const id of topDocIds) segs[id] = 0;
    let below = 0;
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + offset);
      const rec = store.days[formatLocalDate(d)];
      if (!rec) continue;
      for (const [docId, sec] of Object.entries(rec.docs || {})) {
        const s = Number(sec) || 0;
        if (s <= 0) continue;
        if (topDocSet.has(docId)) segs[docId] += s;
        else below += s;
      }
    }
    const total = topDocIds.reduce((a, id) => a + segs[id], 0) + below;
    return {
      id: weekStartStrs[wi],
      label: fmtWeekRange(ws, we),
      shortLabel: fmtMonthDay(ws),
      totalSeconds: total,
      segments: segs,
      belowSeconds: below,
    };
  });

  const ALL_BUCKETS: StudyBucketKey[] = [
    'reader',
    'lexicon',
    'corpus',
    'gloss_syntax',
    'kb_notes',
    'tools',
  ];
  const modules: StudyModuleSummaryRow[] = ALL_BUCKETS.map((key) => ({
    key,
    totalSeconds: allModuleTotals[key],
    periodDaySeconds: dayModuleTotals[key],
    periodWeekSeconds: weekModuleTotals[key],
    sharePct: allTimeSeconds > 0 ? Math.round((allModuleTotals[key] / allTimeSeconds) * 1000) / 10 : 0,
    ...(key === 'tools' ? { belowBaseline: true } : {}),
  })).sort((a, b) => b.periodWeekSeconds - a.periodWeekSeconds || b.totalSeconds - a.totalSeconds);

  const allDocTotalSum = [...allDocTotals.values()].reduce((a, b) => a + b, 0);
  const documents: StudyDocSummaryRow[] = rankedDocs.slice(0, 25).map(([docId, total]) => ({
    docId,
    title: store.docMeta[docId]?.title || docId,
    author: store.docMeta[docId]?.author,
    totalSeconds: total,
    periodDaySeconds: dayDocTotals.get(docId) || 0,
    periodWeekSeconds: weekDocTotals.get(docId) || 0,
    lastReadAt: store.docMeta[docId]?.lastReadAt || store.updatedAt,
    sharePct: allDocTotalSum > 0 ? Math.round((total / allDocTotalSum) * 1000) / 10 : 0,
  }));

  return {
    updatedAt: store.updatedAt,
    todayDate: todayStr,
    todaySeconds,
    thisWeekSeconds,
    allTimeSeconds,
    streakDays,
    activeDaysTotal,
    moduleSeries: {
      day: {
        totalSeconds: moduleDayBars.reduce((a, b) => a + b.totalSeconds, 0),
        startLabel: moduleDayBars[0]?.shortLabel || '',
        endLabel: moduleDayBars[moduleDayBars.length - 1]?.shortLabel || '',
        bars: moduleDayBars,
      },
      week: {
        totalSeconds: moduleWeekBars.reduce((a, b) => a + b.totalSeconds, 0),
        startLabel: moduleWeekBars[0]?.shortLabel || '',
        endLabel: moduleWeekBars[moduleWeekBars.length - 1]?.shortLabel || '',
        bars: moduleWeekBars,
      },
    },
    docSeries: {
      topDocIds,
      topDocLabels,
      day: {
        totalSeconds: docDayBars.reduce((a, b) => a + b.totalSeconds, 0),
        startLabel: docDayBars[0]?.shortLabel || '',
        endLabel: docDayBars[docDayBars.length - 1]?.shortLabel || '',
        bars: docDayBars,
      },
      week: {
        totalSeconds: docWeekBars.reduce((a, b) => a + b.totalSeconds, 0),
        startLabel: docWeekBars[0]?.shortLabel || '',
        endLabel: docWeekBars[docWeekBars.length - 1]?.shortLabel || '',
        bars: docWeekBars,
      },
    },
    modules,
    documents,
  };
}
