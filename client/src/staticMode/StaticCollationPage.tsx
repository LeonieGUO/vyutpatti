import { BookMarked, ExternalLink, ScrollText, Terminal } from 'lucide-react';
import { useI18n } from '../i18n';

export function StaticCollationPage({ onOpenClassics }: { onOpenClassics: () => void }) {
  const { t } = useI18n();

  const capabilities = [
    {
      zh: '寫本與刻本高解析原件圖版檢視（支援縮放、拖曳、墨跡增強與多葉快速切換）',
      en: 'High-resolution manuscript & woodblock plate viewer with zoom, pan, ink enhancement & folio navigation',
    },
    {
      zh: '右起逐列豎排原典即時編校，直接寫回本機 Vyutpatti SQLite FTS5 語料庫',
      en: 'Right-to-left vertical column transcription & editing written atomically back to local SQLite FTS5 corpus',
    },
    {
      zh: '下方同步對齊萊比錫逐詞標註（Leipzig Gloss）與本機 OCR v6.0 / Tangut-4B v3.1 聯動',
      en: 'Synchronized Leipzig interlinear glossing below the plate with local OCR v6.0 & Tangut-4B v3.1 integration',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto py-4 space-y-5">
      <div
        className="rounded-2xl p-6 sm:p-7 border space-y-5"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b' }}
            >
              <ScrollText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                {t('圖版對校工作台', 'Plate Collation Workbench')}
              </h1>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '寫本／刻本高解析圖版 · Vyutpatti 逐列豎排 · 下方萊比錫標註聯動',
                  'High-Res Manuscript & Woodblock Plates · Vyutpatti Vertical Edition · Synced Leipzig Glosses',
                )}
              </p>
            </div>
          </div>
          <span
            className="px-2.5 py-1 rounded-full text-[11px] font-medium border"
            style={{
              color: '#fbbf24',
              borderColor: 'rgba(245, 158, 11, 0.35)',
              backgroundColor: 'rgba(245, 158, 11, 0.1)',
            }}
          >
            {t('本機安裝限定功能', 'Local Desktop Feature')}
          </span>
        </div>

        <div
          className="rounded-xl p-4 border space-y-2"
          style={{ borderColor: 'var(--border-accent)', backgroundColor: 'var(--accent-soft)' }}
        >
          <p className="m-0 text-sm font-medium leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            {t(
              '「圖版對校」功能需要安裝並運行本機版 Vyutpatti 工作台方可使用。',
              'The Plate Collation Workbench requires installing and running Vyutpatti locally on your computer.',
            )}
          </p>
          <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {t(
              '因圖版對校涉及本地大體積高解析寫本與刻本掃描圖版（PDF／圖檔）、原件版權保護、逐列校錄即時寫回本機語料庫及離線萊比錫標註檢索，此模組僅於本機工作台完整提供。線上版可先前往「西夏語語料庫」瀏覽已校錄的豎排刻本與〈居庸關〉拓片對讀。',
              'Because plate collation involves large local high-res manuscript/woodblock scans, rights protection, atomic corpus writes, and offline Leipzig gloss lookup, it is delivered in the local desktop workbench. Online users can explore published vertical woodblock editions & Juyongguan rubbing collation in the Corpus view.',
            )}
          </p>
        </div>

        <ul className="space-y-2 m-0 pl-4 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {capabilities.map((item, idx) => (
            <li key={idx}>{t(item.zh, item.en)}</li>
          ))}
        </ul>

        <div
          className="rounded-xl p-3.5 border space-y-1.5"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--accent)' }}>
            <Terminal className="w-3.5 h-3.5" />
            <span>{t('本機快速啟動', 'Quick Local Setup')}</span>
          </div>
          <pre
            className="m-0 text-xs font-mono overflow-x-auto"
            style={{ color: 'var(--text-primary)' }}
          >{`git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti && npm run install:all && npm run dev`}</pre>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://github.com/LeonieGUO/vyutpatti#quick-start"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border no-underline"
            style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
          >
            <span>{t('前往 GitHub 下載本機版 Vyutpatti', 'Install Local Vyutpatti on GitHub')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={onOpenClassics}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>{t('先瀏覽線上豎排刻本與拓片對讀 →', 'Explore Online Vertical Classics & Rubbings →')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
