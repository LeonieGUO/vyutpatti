import type { RefObject } from 'react';
import { ArrowUpRight, FolderUp, Image as ImageIcon, ScrollText, Search, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { CollationManuscriptSummary } from '../../types';
import { classifyTangutCorpusTier } from '../../utils/tangutCorpusTier';
import { TangutCorpusTierBadge } from '../TangutCorpusTierBadge';

interface CollationCatalogDirectoryProps {
  manuscripts: CollationManuscriptSummary[];
  directoryData: {
    filtered: CollationManuscriptSummary[];
    bound: CollationManuscriptSummary[];
    unbound: CollationManuscriptSummary[];
    totalBoundCount: number;
    totalUnboundCount: number;
    totalPlatesAll: number;
  };
  dirSearch: string;
  onDirSearchChange: (val: string) => void;
  dirPlateFilter: 'all' | 'bound' | 'unbound';
  onDirPlateFilterChange: (val: 'all' | 'bound' | 'unbound') => void;
  uploadError: string | null;
  onClearUploadError: () => void;
  uploadingPlates: boolean;
  uploadInputRef: RefObject<HTMLInputElement | null>;
  onUploadPlates: (files: FileList | null) => void;
  onSelectBook: (bookId: string) => void;
  onTriggerPlateUploadForBook: (bookId: string) => void;
}

export function CollationCatalogDirectory({
  manuscripts,
  directoryData,
  dirSearch,
  onDirSearchChange,
  dirPlateFilter,
  onDirPlateFilterChange,
  uploadError,
  onClearUploadError,
  uploadingPlates,
  uploadInputRef,
  onUploadPlates,
  onSelectBook,
  onTriggerPlateUploadForBook,
}: CollationCatalogDirectoryProps) {
  const { t } = useI18n();

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-12">
      <input
        ref={uploadInputRef}
        type="file"
        accept=".pdf,image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => onUploadPlates(e.target.files)}
      />

      {/* Directory Header & Search */}
      <div
        className="rounded-2xl p-5 border space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-hairline)',
          backdropFilter: 'blur(var(--glass-blur))',
          WebkitBackdropFilter: 'blur(var(--glass-blur))',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' }}
            >
              <ScrollText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[17px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  {t('圖版對校 · 典籍目錄', 'Plate Collation · Edition Directory')}
                </h1>
                <span
                  className="text-[10.5px] font-mono px-2 py-0.5 rounded-md"
                  style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
                >
                  {t('本機圖版 · 寫本／刻本通用', 'Local Plates · Manuscripts & Prints')}
                </span>
              </div>
              <p className="text-[12px] mt-1 mb-0" style={{ color: 'var(--text-muted)' }}>
                {t(
                  `共 ${manuscripts.length} 部古籍豎排典籍 · ${directoryData.totalBoundCount} 部已綁定原件圖版（共 ${directoryData.totalPlatesAll} 幅高解析圖版）。點選任一典籍即可進入三欄圖版對校與下方萊比錫標註。`,
                  `${manuscripts.length} vertical editions · ${directoryData.totalBoundCount} with local plates (${directoryData.totalPlatesAll} high-res plates). Select any edition to open the 3-pane collation workbench.`,
                )}
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              value={dirSearch}
              onChange={(e) => onDirSearchChange(e.target.value)}
              placeholder={t('篩選典籍名稱、特藏號或西夏題名…', 'Filter editions, shelfmarks, or Tangut titles…')}
              className="w-full rounded-xl pl-8 pr-3 py-2 text-[12px] border outline-none"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: t('全部典籍', 'All Editions'), count: manuscripts.length, dot: 'var(--accent)' },
              { id: 'bound', label: t('已綁定原件圖版', 'Plates Bound'), count: directoryData.totalBoundCount, dot: '#34d399' },
              { id: 'unbound', label: t('待綁定圖版', 'Awaiting Plates'), count: directoryData.totalUnboundCount, dot: '#a1a1aa' },
            ] as const
          ).map((tab) => {
            const active = dirPlateFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onDirPlateFilterChange(tab.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                style={
                  active
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                    : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                }
              >
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: tab.dot }} />
                <span>{tab.label}</span>
                <span className="font-mono opacity-75">{tab.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {uploadError && (
        <div
          className="rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#fca5a5',
          }}
        >
          <span>{uploadError}</span>
          <button type="button" onClick={onClearUploadError} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {directoryData.filtered.length === 0 ? (
        <div
          className="rounded-2xl p-10 text-center text-xs border"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          {t(`找不到名稱符合「${dirSearch}」的典籍。`, `No editions match "${dirSearch}".`)}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Shelf 1: Bound with High-Res Plates */}
          {directoryData.bound.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#34d399' }} />
                  <h2 className="text-[13.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                    {t('已綁定原件圖版（開卷即校）', 'Ready for Plate Collation (Plates Bound)')}
                  </h2>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {t('高解析圖版已與葉次逐一對應', 'High-resolution plates aligned folio-by-folio')}
                  </span>
                </div>
                <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {directoryData.bound.length} {t('部', 'editions')}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {directoryData.bound.map((m) => {
                  const tier = classifyTangutCorpusTier({ bookId: m.id, sourceDoc: `${m.title} ${m.sourceDoc || ''}` });
                  return (
                    <div
                      key={m.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectBook(m.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectBook(m.id);
                        }
                      }}
                      className="group rounded-2xl p-4 border flex gap-4 cursor-pointer transition-all hover:-translate-y-[1px]"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'rgba(231, 201, 138, 0.28)',
                        boxShadow: 'var(--shadow-card)',
                      }}
                    >
                      {/* Plate Thumbnail Preview */}
                      <div
                        className="w-24 sm:w-28 h-32 rounded-xl overflow-hidden shrink-0 border flex items-center justify-center"
                        style={{
                          backgroundColor: '#ebe5d8',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        {m.coverPlateUrl ? (
                          <img
                            src={m.coverPlateUrl}
                            alt={m.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            loading="lazy"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 opacity-40" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3
                              className="text-[14px] font-semibold leading-snug m-0 script-safe group-hover:underline"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {m.title}
                            </h3>
                            <ArrowUpRight
                              className="w-4 h-4 shrink-0 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                              style={{ color: 'var(--accent)' }}
                            />
                          </div>
                          {m.tangutTitle && (
                            <div
                              className="text-[14px] script-safe"
                              style={{ fontFamily: '"TangutN4694", serif', color: 'var(--accent)' }}
                            >
                              {m.tangutTitle}
                            </div>
                          )}
                          {m.subtitle && (
                            <p
                              className="text-[11.5px] leading-relaxed line-clamp-2 m-0"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {m.subtitle}
                            </p>
                          )}
                        </div>

                        <div
                          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[10.5px]"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="inline-flex items-center gap-1 font-mono font-semibold px-2 py-0.5 rounded"
                              style={{ backgroundColor: 'rgba(52, 211, 153, 0.15)', color: '#6ee7b7' }}
                            >
                              <ImageIcon className="w-3 h-3" />
                              <span>{m.plateCount} 幅圖版</span>
                            </span>
                            <span
                              className="font-mono px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
                            >
                              {m.folioCount} 葉 · {m.columnCount} 列
                            </span>
                            {m.entryCount > 0 && (
                              <span
                                className="font-mono px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                              >
                                {m.entryCount} 條標註
                              </span>
                            )}
                            <TangutCorpusTierBadge tier={tier} compact />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Shelf 2: Corpus Vertical Editions Awaiting Plates */}
          {directoryData.unbound.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--accent)' }} />
                  <h2 className="text-[13.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                    {t('語料庫豎排典籍（待匯入圖版）', 'Corpus Vertical Editions (Awaiting Plates)')}
                  </h2>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {t('已有豎排錄文與萊比錫標註，可隨時匯入本機 PDF／掃描圖版綁定對校', 'Vertical text & glosses ready; import local PDF or plate images anytime')}
                  </span>
                </div>
                <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {directoryData.unbound.length} {t('部', 'editions')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {directoryData.unbound.map((m) => {
                  const tier = classifyTangutCorpusTier({ bookId: m.id, sourceDoc: `${m.title} ${m.sourceDoc || ''}` });
                  return (
                    <div
                      key={m.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectBook(m.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectBook(m.id);
                        }
                      }}
                      className="group rounded-xl p-4 border flex flex-col justify-between gap-3 cursor-pointer transition hover:-translate-y-[1px]"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.026)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            className="text-[13px] font-semibold leading-snug line-clamp-2 m-0 script-safe group-hover:underline"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {m.title}
                          </h3>
                          <ArrowUpRight
                            className="w-3.5 h-3.5 shrink-0 opacity-35 group-hover:opacity-90 transition mt-0.5"
                            style={{ color: 'var(--accent)' }}
                          />
                        </div>
                        {m.tangutTitle && (
                          <div
                            className="text-[13.5px] truncate script-safe"
                            style={{ fontFamily: '"TangutN4694", serif', color: 'var(--accent)' }}
                          >
                            {m.tangutTitle}
                          </div>
                        )}
                        {m.subtitle && (
                          <p
                            className="text-[11px] leading-relaxed line-clamp-2 m-0"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {m.subtitle}
                          </p>
                        )}
                      </div>

                      <div
                        className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t text-[10.5px]"
                        style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TangutCorpusTierBadge tier={tier} compact />
                          <span
                            className="font-mono px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
                          >
                            {m.folioCount} 葉 · {m.columnCount} 列
                          </span>
                          {m.entryCount > 0 && (
                            <span
                              className="font-mono px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: 'rgba(231, 201, 138, 0.12)', color: 'var(--accent)' }}
                            >
                              {m.entryCount} 條
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={uploadingPlates}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTriggerPlateUploadForBook(m.id);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition hover:opacity-100 opacity-85"
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.06)',
                            color: 'var(--text-primary)',
                          }}
                          title={t('為此典籍匯入本機 PDF 或掃描圖版', 'Import local PDF or plate images for this edition')}
                        >
                          <FolderUp className="w-3 h-3" />
                          <span>{t('匯入圖版', 'Import')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
