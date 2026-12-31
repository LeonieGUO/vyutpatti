import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ExternalLink, Image, RotateCcw, Upload, ZoomIn, ZoomOut } from 'lucide-react';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { useI18n } from '../i18n';

export interface JuyongguanParallelWitness {
  l: string;
  lb: string;
  tx: string;
  tr?: string;
}

export interface JuyongguanParallelUnit {
  id: string;
  sec: string;
  w: JuyongguanParallelWitness[];
}

const CAFA_RUBBING_URL = 'http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=';

const LANG_META: Record<string, { zh: string; en: string; color: string }> = {
  chinese: { zh: '漢文', en: 'Chinese', color: '#f59e0b' },
  tangut: { zh: '西夏文', en: 'Tangut', color: '#e7c98a' },
  tibetan: { zh: '藏文', en: 'Tibetan', color: '#60a5fa' },
  uyghur: { zh: '回鶻文', en: 'Old Uyghur', color: '#34d399' },
  sanskrit: { zh: '梵文', en: 'Sanskrit', color: '#c084fc' },
  phagspa: { zh: '八思巴文', en: 'Phags-pa', color: '#fb7185' },
};

export function StaticCafaRubbingViewer() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    return () => {
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [localUrl]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || (file.type && !file.type.startsWith('image/'))) return;
    if (localUrl) URL.revokeObjectURL(localUrl);
    setLocalUrl(URL.createObjectURL(file));
    setZoom(100);
    setOpen(true);
  };

  const isHttp = typeof window !== 'undefined' && window.location.protocol === 'http:';

  return (
    <div
      className="rounded-xl border p-3 space-y-2.5"
      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Image className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
            {t('中央美院高清拓片對讀檢視器（居庸關東壁六體石刻）', 'CAFA High-Res Rubbing Viewer (Juyongguan East Wall)')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            data-cafa-toggle="1"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
            style={{
              backgroundColor: open ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              borderColor: open ? 'var(--border-accent)' : 'var(--border-hairline)',
              color: open ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Image className="w-3.5 h-3.5" />
            <span>{open ? t('收合拓片對讀面板', 'Hide Rubbing Panel') : t('展開拓片對讀面板', 'Show Rubbing Panel')}</span>
          </button>
          <label
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t('載入本機拓片圖檔', 'Load Local Rubbing')}</span>
            <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
          </label>
          <a
            href={CAFA_RUBBING_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
          >
            <span>{t('中央美院 OA 原圖', 'CAFA OA Viewer')}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {open && (
        <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          {localUrl ? (
            <>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(50, z - 25))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(100)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border font-mono cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{zoom}%</span>
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(400, z + 25))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="overflow-auto max-h-[520px] rounded-lg border p-2" style={{ borderColor: 'var(--border-hairline)', backgroundColor: '#090a0d' }}>
                <img
                  src={localUrl}
                  alt={t('居庸關雲台券洞六種文字石刻（東側石壁）高清拓片', 'Juyongguan East Wall High-Res Rubbing')}
                  style={{ width: `${zoom}%`, maxWidth: 'none' }}
                />
              </div>
            </>
          ) : isHttp ? (
            <iframe
              src={CAFA_RUBBING_URL}
              title="CAFA Juyongguan East Wall Rubbing"
              className="w-full h-[520px] rounded-lg border-0"
              style={{ backgroundColor: '#090a0d' }}
            />
          ) : (
            <div className="p-5 text-center space-y-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <div>
                {t(
                  '中央美術學院圖書館自建數字資源：《居庸關雲台券洞六種文字石刻（東側石壁）》',
                  'CAFA Library Digital Collection: Hexaglot Inscriptions on the East Wall of Juyongguan Cloud Platform',
                )}
              </div>
              <div className="font-mono text-[11px] break-all" style={{ color: 'var(--text-muted)' }}>
                {CAFA_RUBBING_URL}
              </div>
              <div className="pt-1 flex flex-wrap justify-center gap-2">
                <a
                  href={CAFA_RUBBING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
                >
                  <span>{t('於新分頁開啟中央美院高清拓片 ↗', 'Open CAFA High-Res Rubbing in New Tab ↗')}</span>
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function StaticJuyongguanParallelList({
  units,
  query,
  limit,
  onShowMore,
}: {
  units: JuyongguanParallelUnit[];
  query: string;
  limit: number;
  onShowMore: () => void;
}) {
  const { t } = useI18n();
  const [section, setSection] = useState('all');
  const [hiddenLangs, setHiddenLangs] = useState<string[]>([]);

  const sections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of units) counts.set(u.sec, (counts.get(u.sec) || 0) + 1);
    return Array.from(counts.entries());
  }, [units]);

  const availableLangs = useMemo(() => {
    const set = new Set<string>();
    for (const u of units) for (const w of u.w) set.add(w.l);
    return Array.from(set);
  }, [units]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((u) => {
      if (section !== 'all' && u.sec !== section) return false;
      if (!q) return true;
      return `${u.id} ${u.sec} ${u.w.map((w) => `${w.lb} ${w.tx} ${w.tr || ''}`).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [units, section, query]);

  const toggleLang = (langKey: string) => {
    setHiddenLangs((prev) => (prev.includes(langKey) ? prev.filter((x) => x !== langKey) : [...prev, langKey]));
  };

  return (
    <div className="space-y-3">
      <StaticCafaRubbingViewer />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="rounded-lg px-2.5 py-1.5 text-xs border"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        >
          <option value="all">{t(`全部分段 (${units.length} 組)`, `All sections (${units.length} units)`)}</option>
          {sections.map(([sec, cnt]) => (
            <option key={sec} value={sec}>
              {sec} ({cnt})
            </option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {availableLangs.map((lk) => {
            const meta = LANG_META[lk] || { zh: lk, en: lk, color: 'var(--accent)' };
            const active = !hiddenLangs.includes(lk);
            return (
              <button
                key={lk}
                type="button"
                onClick={() => toggleLang(lk)}
                className="px-2 py-0.5 rounded-md border cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: active ? meta.color : 'var(--text-muted)',
                }}
              >
                {t(meta.zh, meta.en)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5">
        {filtered.slice(0, limit).map((unit) => {
          const visibleW = unit.w.filter((w) => !hiddenLangs.includes(w.l));
          return (
            <div
              key={unit.id}
              className="rounded-xl p-3.5 border space-y-2"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  {unit.id}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>{unit.sec}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {visibleW.map((w, idx) => {
                  const meta = LANG_META[w.l] || { zh: w.l, en: w.l, color: 'var(--accent)' };
                  return (
                    <div
                      key={`${unit.id}-${idx}`}
                      className="rounded-lg p-2.5 border space-y-1"
                      style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium" style={{ color: meta.color }}>
                          {t(meta.zh, meta.en)} · {w.lb}
                        </span>
                        {w.l === 'tangut' && <TangutSpeakButton text={w.tx} compact />}
                      </div>
                      <div className="text-sm script-safe leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        {w.tx}
                      </div>
                      {w.tr && (
                        <div className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {w.tr}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length > limit && (
        <button
          type="button"
          onClick={onShowMore}
          className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
        >
          {t(`載入更多對勘單元（尚餘 ${filtered.length - limit} 組）`, `Load more (${filtered.length - limit} remaining)`)}
        </button>
      )}
    </div>
  );
}
