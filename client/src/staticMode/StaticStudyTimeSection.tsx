import { useEffect, useMemo, useState } from 'react';
import { LibraryContextMeter } from '../components/LibraryContextMeter';
import { StudyTimeStackedCard } from '../components/StudyTimeStackedCard';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';
import type {
  LibraryCompositionSummary,
  LibraryMeterSegment,
  StackedSeriesBar,
  StudyBucketKey,
  StudyTimeSummary,
} from '../types';

const STORAGE_KEY = 'vyutpatti_online_study_time_v1';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface LocalStudyStore {
  version: number;
  days: Record<string, Partial<Record<StudyBucketKey, number>>>;
}

function formatYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatMd(d: Date): string {
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function loadLocalStudyStore(): LocalStudyStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalStudyStore;
      if (parsed && typeof parsed === 'object' && parsed.days) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return { version: 1, days: {} };
}

export function recordOnlineStudyTick(bucket: StudyBucketKey, deltaSec: number): void {
  if (typeof window === 'undefined' || deltaSec <= 0) return;
  const store = loadLocalStudyStore();
  const key = formatYmd(new Date());
  const day = store.days[key] || {};
  day[bucket] = (day[bucket] || 0) + deltaSec;
  store.days[key] = day;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota
  }
}

function buildOnlineStudySummary(store: LocalStudyStore): StudyTimeSummary {
  const now = new Date();
  const todayDate = formatYmd(now);
  const allDays = Object.entries(store.days);
  const bucketTotals: Record<StudyBucketKey, number> = {
    reader: 0,
    lexicon: 0,
    corpus: 0,
    gloss_syntax: 0,
    kb_notes: 0,
    tools: 0,
  };

  let allTimeSeconds = 0;
  let activeDaysTotal = 0;
  for (const [, buckets] of allDays) {
    let daySum = 0;
    for (const [k, v] of Object.entries(buckets)) {
      const sec = Number(v || 0);
      if (sec > 0 && k in bucketTotals) {
        bucketTotals[k as StudyBucketKey] += sec;
        daySum += sec;
      }
    }
    if (daySum > 0) {
      activeDaysTotal += 1;
      allTimeSeconds += daySum;
    }
  }

  const bars: StackedSeriesBar[] = [];
  let periodDayTotal = 0;
  let thisWeekSeconds = 0;
  for (let i = 19; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = formatYmd(d);
    const entry = store.days[k] || {};
    const segs: Record<string, number> = {};
    let above = 0;
    for (const bk of ['reader', 'lexicon', 'corpus', 'gloss_syntax', 'kb_notes'] as StudyBucketKey[]) {
      const s = Number(entry[bk] || 0);
      if (s > 0) {
        segs[bk] = s;
        above += s;
      }
    }
    const below = Number(entry.tools || 0);
    const sum = above + below;
    periodDayTotal += sum;
    if (i < 7) thisWeekSeconds += sum;
    bars.push({
      id: k,
      label: formatMd(d),
      shortLabel: String(d.getDate()),
      totalSeconds: sum,
      segments: segs,
      belowSeconds: below,
    });
  }

  let streakDays = 0;
  for (let i = 0; i < 365; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const entry = store.days[formatYmd(d)];
    const sum = entry ? Object.values(entry).reduce((a, b) => a + Number(b || 0), 0) : 0;
    if (sum > 0) streakDays += 1;
    else if (i > 0) break;
  }

  const todayEntry = store.days[todayDate] || {};
  const todaySeconds = Object.values(todayEntry).reduce((a, b) => a + Number(b || 0), 0);

  const emptyDocBars = bars.map((b) => ({ ...b, totalSeconds: 0, segments: {}, belowSeconds: 0 }));
  const modules = (Object.keys(bucketTotals) as StudyBucketKey[]).map((key) => ({
    key,
    totalSeconds: bucketTotals[key],
    periodDaySeconds: bucketTotals[key],
    periodWeekSeconds: bucketTotals[key],
    sharePct: allTimeSeconds > 0 ? (bucketTotals[key] / allTimeSeconds) * 100 : 0,
    belowBaseline: key === 'tools',
  }));

  return {
    updatedAt: now.toISOString(),
    todayDate,
    todaySeconds,
    thisWeekSeconds,
    allTimeSeconds,
    streakDays,
    activeDaysTotal,
    moduleSeries: {
      day: { totalSeconds: periodDayTotal, startLabel: bars[0]?.label || '', endLabel: bars[bars.length - 1]?.label || '', bars },
      week: { totalSeconds: periodDayTotal, startLabel: bars[0]?.label || '', endLabel: bars[bars.length - 1]?.label || '', bars },
    },
    docSeries: {
      topDocIds: [],
      topDocLabels: {},
      day: { totalSeconds: 0, startLabel: bars[0]?.label || '', endLabel: bars[bars.length - 1]?.label || '', bars: emptyDocBars },
      week: { totalSeconds: 0, startLabel: bars[0]?.label || '', endLabel: bars[bars.length - 1]?.label || '', bars: emptyDocBars },
    },
    modules,
    documents: [],
  };
}

function buildPublicLibraryComposition(): LibraryCompositionSummary {
  const c = PROJECT_STATS.counts;
  const lexTotal = c.hanEntries + 4505 + c.buddhistEntries + c.verbEntries + c.wordEntries;
  const corpusTotal = c.leilinEntries + c.suijinEntries + c.ezang15Entries + c.tinbreakerEntries + c.juyongguanGlossEntries + c.juyongguanParallelEntries + 503;
  const rawRecords: Array<Omit<LibraryMeterSegment, 'sharePct'>> = [
    { id: 'lexicon', labelZh: '西夏辭書與詞彙', labelEn: 'Lexicons & Compounds', value: lexTotal, detailZh: '韓小忙・李範文・佛教・動詞・複詞', detailEn: 'Han · Li · Buddhist · Verbs · Compounds', navTarget: 'lexicon' },
    { id: 'catalog', labelZh: '存世西夏文獻目錄', labelEn: 'Extant Catalogs', value: c.catalogTotalEntries, detailZh: '11 大中外館藏編目', detailEn: '11 international catalogs', navTarget: 'catalog' },
    { id: 'pregloss', labelZh: '辭書預標註例句', labelEn: 'Pre-Glossed Examples', value: 38769, detailZh: '38,769 條萊比錫預標註', detailEn: '38,769 Leipzig pre-glosses', navTarget: 'lexicon' },
    { id: 'corpus', labelZh: '古籍原典與 UD 樹庫', labelEn: 'Classics, Corpus & UD', value: corpusTotal, detailZh: '豎排刻本・居庸關・tinbreaker・UD', detailEn: 'Woodblocks · JYG · tinbreaker · UD', navTarget: 'corpus' },
    { id: 'ime', labelZh: '倉頡碼表與《文海》', labelEn: 'Cangjie & Wenhai', value: 11792 + c.wenhaiEntries, detailZh: '11,792 倉頡碼・3,070 文海條目', detailEn: '11,792 Cangjie · 3,070 Wenhai', navTarget: 'ime' },
  ];
  const totalRec = rawRecords.reduce((a, b) => a + b.value, 0);
  const rawStorage: Array<Omit<LibraryMeterSegment, 'sharePct'>> = [
    { id: 'lexicon', labelZh: '公開辭書分片', labelEn: 'Lexicon Shards', value: 14_800_000, detailZh: '韓・李・佛教・動詞・七家擬音', detailEn: 'Han · Li · Buddhist · Verbs · 7-Scholar', navTarget: 'lexicon' },
    { id: 'corpus', labelZh: '古籍與 UD 樹庫', labelEn: 'Classics & UD Trees', value: 8_200_000, detailZh: '類林・碎金・俄藏15・居庸關・UD', detailEn: 'Woodblocks · JYG · tinbreaker · UD', navTarget: 'corpus' },
    { id: 'fonts', labelZh: '西夏字體與手寫模板', labelEn: 'Fonts & Handwriting v2', value: 8_600_000, detailZh: 'Tangut N4694・4 模態手寫・CHIMERA WASM', detailEn: 'Tangut N4694 · 4-face shapes · WASM', navTarget: 'ime' },
    { id: 'catalog', labelZh: '11 大文獻目錄', labelEn: '11 Catalogs', value: 2_250_000, detailZh: '張恩輔 2024 + 10 套國際目錄', detailEn: 'Zhang 2024 + 10 international catalogs', navTarget: 'catalog' },
    { id: 'reader', labelZh: '雙語示範論文', labelEn: 'Bilingual Demo', value: 410_000, detailZh: 'Ma 2025 JAOS (OA)', detailEn: 'Ma 2025 JAOS (OA)', navTarget: 'reader' },
  ];
  const totalBytes = rawStorage.reduce((a, b) => a + b.value, 0);

  return {
    updatedAt: new Date().toISOString(),
    dataDir: 'Public Static Webdata (Zero Private Data)',
    records: { total: totalRec, segments: rawRecords.map((s) => ({ ...s, sharePct: (s.value / totalRec) * 100 })) },
    storage: { totalBytes, segments: rawStorage.map((s) => ({ ...s, sharePct: (s.value / totalBytes) * 100 })) },
  };
}

export function StaticStudyTimeSection({
  onNavigateBucket,
  onNavigateTarget,
}: {
  onNavigateBucket: (bucket: StudyBucketKey) => void;
  onNavigateTarget: (target: NonNullable<LibraryMeterSegment['navTarget']>) => void;
}) {
  const { t } = useI18n();
  const [summary, setSummary] = useState<StudyTimeSummary>(() => buildOnlineStudySummary(loadLocalStudyStore()));
  const composition = useMemo(() => buildPublicLibraryComposition(), []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSummary(buildOnlineStudySummary(loadLocalStudyStore()));
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  const handleReset = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setSummary(buildOnlineStudySummary({ version: 1, days: {} }));
  };

  return (
    <section id="study-time" className="space-y-3">
      <div className="px-1 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {t('研讀時間與公開資料庫統計', 'Study Time & Public Library Composition')}
        </div>
        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {t('研讀計時僅存於您本機瀏覽器 localStorage · 不含任何私人資料', 'Timer stored locally in your browser only · 100% public catalog metrics')}
        </div>
      </div>
      <StudyTimeStackedCard
        summary={summary}
        compact
        onNavigateModule={onNavigateBucket}
        onReset={handleReset}
      />
      <LibraryContextMeter summary={composition} onNavigate={onNavigateTarget} />
    </section>
  );
}
