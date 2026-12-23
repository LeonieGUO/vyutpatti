import {
  Activity,
  ArrowUpCircle,
  BookCheck,
  BookOpenText,
  Columns2,
  ListTree,
  LogOut,
  Maximize2,
  Minimize2,
  Moon,
  Quote,
  RefreshCw,
  Rows3,
  ScrollText,
  Settings,
  Sun,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { AppSettings, AppUpdateStatus, StyleGuideRecord } from '../types';

interface BottomUtilityBarProps {
  isReaderWithDoc: boolean;
  isReaderView: boolean;
  outlineSidebarOpen: boolean;
  footnotePanelOpen: boolean;
  panelOpen: boolean;
  focusMode: boolean;
  footnoteCount: number;
  settings: AppSettings;
  syncState: 'connected' | 'syncing' | 'reconnecting';
  styleGuide: StyleGuideRecord | null;
  authRequired: boolean;
  appUpdateStatus?: AppUpdateStatus | null;
  onToggleOutline: () => void;
  onToggleFootnotes: () => void;
  onToggleFocusMode: () => void;
  onLayoutChange: (layout: AppSettings['layout']) => void;
  onCycleTheme: () => void;
  onManualSyncNow: () => void;
  onOpenStyleGuide: () => void;
  onOpenBridge: () => void;
  onOpenUsage: () => void;
  onOpenUpdate?: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export function BottomUtilityBar({
  isReaderWithDoc,
  isReaderView,
  outlineSidebarOpen,
  footnotePanelOpen,
  panelOpen,
  focusMode,
  footnoteCount,
  settings,
  syncState,
  styleGuide,
  authRequired,
  appUpdateStatus,
  onToggleOutline,
  onToggleFootnotes,
  onToggleFocusMode,
  onLayoutChange,
  onCycleTheme,
  onManualSyncNow,
  onOpenStyleGuide,
  onOpenBridge,
  onOpenUsage,
  onOpenUpdate,
  onOpenSettings,
  onLogout,
}: BottomUtilityBarProps) {
  const { t } = useI18n();
  return (
    <footer
      className="chrome-surface h-11 px-3 sm:px-4 border-t flex items-center justify-between gap-3 shrink-0 z-20 text-[11.5px]"
      style={{
        borderColor: 'var(--border-hairline)',
        color: 'var(--text-secondary)',
      }}
    >
      {/* Bottom-Left: Borderless Ghost Reader Auxiliary Toggles */}
      <div className="flex items-center gap-1 min-w-0">
        {isReaderWithDoc ? (
          <>
            <button
              type="button"
              onClick={onToggleOutline}
              data-active={outlineSidebarOpen}
              className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
              title={
                outlineSidebarOpen
                  ? t('收合左側目錄與書籤欄', 'Collapse Outline & Bookmarks')
                  : t('展開左側目錄與書籤欄', 'Expand Outline & Bookmarks')
              }
            >
              <ListTree
                className="w-3.5 h-3.5"
                style={{ color: outlineSidebarOpen ? 'var(--accent)' : 'currentColor' }}
              />
              <span>{t('目錄書籤', 'Outline')}</span>
            </button>

            <button
              type="button"
              onClick={onToggleFootnotes}
              data-active={footnotePanelOpen && !panelOpen}
              className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
              title={t('開啟／關閉右側頁下注與尾注同步欄', 'Toggle Synchronized Footnotes & Endnotes Panel')}
            >
              <Quote
                className="w-3.5 h-3.5"
                style={{
                  color: footnotePanelOpen && !panelOpen ? 'var(--accent)' : 'currentColor',
                }}
              />
              <span>{t('腳註', 'Notes')}</span>
              {footnoteCount > 0 && (
                <span className="font-mono text-[10.5px] opacity-65">{footnoteCount}</span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleFocusMode}
              data-active={focusMode}
              className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
              title={t('切換專注精讀模式（隱藏側欄與工具列，快捷鍵 ⌘. / Ctrl+.）', 'Toggle Focus Reading Mode (⌘. / Ctrl+.)')}
            >
              {focusMode ? (
                <Minimize2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 opacity-80" />
              )}
              <span className="hidden lg:inline">{t('專注', 'Focus')}</span>
            </button>
          </>
        ) : (
          <span className="text-[11px] opacity-55 px-1" style={{ color: 'var(--text-muted)' }}>
            {t('Vyutpatti · ཚིག་དོན་རིག་པ།', 'Vyutpatti · Philological Suite')}
          </span>
        )}
      </div>

      {/* Bottom-Center: Apple Segmented Control for Reading Layout */}
      {isReaderView && (
        <div className="apple-segmented hidden md:flex items-center text-[11.5px]">
          {(
            [
              { id: 'vertical', label: t('一段一譯', 'Interleaved'), icon: Rows3 },
              { id: 'split', label: t('左右雙欄', 'Split'), icon: Columns2 },
              { id: 'source', label: t('僅原文', 'Source'), icon: ScrollText },
              { id: 'translation', label: t('僅譯文', 'Translation'), icon: BookOpenText },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = settings.layout === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onLayoutChange(item.id)}
                data-active={active}
                className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
              >
                <Icon className="w-3 h-3 opacity-80" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom-Right: Borderless Ghost System Utilities */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onCycleTheme}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title={t(
            `切換閱讀主題（目前：${settings.theme === 'obsidian' ? '曜石流金' : settings.theme === 'ivory' ? '宣紙象牙' : '古籍羊皮'}）`,
            `Switch reading theme (Current: ${settings.theme === 'obsidian' ? 'Obsidian' : settings.theme === 'ivory' ? 'Ivory' : 'Sepia'})`,
          )}
        >
          {settings.theme === 'obsidian' ? (
            <Sun className="w-3.5 h-3.5 opacity-75" />
          ) : (
            <Moon className="w-3.5 h-3.5 opacity-75" />
          )}
          <span className="hidden xl:inline">
            {settings.theme === 'obsidian'
              ? t('曜石', 'Obsidian')
              : settings.theme === 'ivory'
                ? t('象牙', 'Ivory')
                : t('羊皮', 'Sepia')}
          </span>
        </button>

        <button
          type="button"
          onClick={onManualSyncNow}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title={t('即時跨設備同步狀態（點擊立即手動同步）', 'Live multi-device sync status (click to sync now)')}
        >
          {syncState === 'syncing' ? (
            <RefreshCw className="w-3 h-3 animate-spin" style={{ color: 'var(--accent)' }} />
          ) : (
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                backgroundColor:
                  syncState === 'reconnecting' ? 'var(--gold)' : 'var(--emerald)',
              }}
            />
          )}
          <span className="hidden sm:inline">
            {syncState === 'syncing'
              ? t('同步中', 'Syncing')
              : syncState === 'reconnecting'
                ? t('重連中', 'Reconnecting')
                : t('已同步', 'Synced')}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenStyleGuide}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title={t(
            `HMST 動態學術規範標準（現行版本：${styleGuide?.versionLabel || 'HMST'}，點擊檢視規則或上傳新版 PDF）`,
            `HMST Living Style Standard (${styleGuide?.versionLabel || 'HMST'} — click to view rules or upload updated PDF)`,
          )}
        >
          <BookCheck
            className="w-3.5 h-3.5"
            style={{
              color: styleGuide?.enabled !== false ? 'var(--accent)' : 'currentColor',
              opacity: styleGuide?.enabled !== false ? 0.9 : 0.65,
            }}
          />
          <span className="hidden md:inline">HMST</span>
        </button>

        <button
          type="button"
          onClick={onOpenBridge}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title={t(
            '@Gemini 帳號直連自動處理：使用您的 Google / Gemini 帳號自動翻譯與生成萊比錫 Gloss（$0 API 計費）',
            '@Gemini Direct Account Processing: translate & gloss with your Google/Gemini account ($0 API billing)',
          )}
        >
          <Zap className="w-3.5 h-3.5 opacity-80" style={{ color: 'var(--emerald)' }} />
          <span className="hidden sm:inline">@Gemini</span>
        </button>

        <button
          type="button"
          onClick={onOpenUsage}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title={t('查看 Google Cloud 帳單、免費額度與 Gemini API 即時用量', 'Monitor Google AI plan, Cloud billing & API usage')}
        >
          <Activity className="w-3.5 h-3.5 opacity-75" />
          <span className="hidden lg:inline">{t('用量', 'Usage')}</span>
        </button>

        {appUpdateStatus?.supported && onOpenUpdate && (
          <button
            type="button"
            onClick={onOpenUpdate}
            className={
              appUpdateStatus.hasUpdate
                ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90'
                : 'ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer'
            }
            style={
              appUpdateStatus.hasUpdate
                ? {
                    backgroundColor: 'rgba(16, 185, 129, 0.16)',
                    color: 'var(--emerald)',
                    border: '1px solid rgba(16, 185, 129, 0.42)',
                  }
                : undefined
            }
            title={
              appUpdateStatus.hasUpdate
                ? t(
                    `GitHub 有 ${appUpdateStatus.behindCount} 項新更新，點擊立即更新並重啟`,
                    `${appUpdateStatus.behindCount} new update(s) on GitHub — click to update & restart`,
                  )
                : t(
                    `檢查 GitHub 最新版本（目前：v${appUpdateStatus.currentVersion}）`,
                    `Check GitHub for updates (Current: v${appUpdateStatus.currentVersion})`,
                  )
            }
          >
            <ArrowUpCircle
              className={`w-3.5 h-3.5 ${appUpdateStatus.hasUpdate ? '' : 'opacity-70'}`}
              style={appUpdateStatus.hasUpdate ? { color: 'var(--emerald)' } : undefined}
            />
            {appUpdateStatus.hasUpdate ? (
              <span>
                {t(`有新版 +${appUpdateStatus.behindCount}`, `Update +${appUpdateStatus.behindCount}`)}
              </span>
            ) : (
              <span className="hidden xl:inline">{t('更新', 'Updates')}</span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          className="ghost-btn relative inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title={t('設定語言、Gemini API Key、模型與字體', 'Settings: Language, Gemini API Key, Models & Fonts')}
        >
          <Settings className="w-3.5 h-3.5 opacity-75" />
          <span className="hidden sm:inline">{t('設定', 'Settings')}</span>
          {settings.hasApiKey === false && (
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: 'var(--gold)' }}
            />
          )}
        </button>

        {authRequired && (
          <button
            type="button"
            onClick={onLogout}
            className="ghost-btn p-1.5 cursor-pointer"
            title={t('鎖定並登出雲端書庫', 'Lock & Sign Out')}
          >
            <LogOut className="w-3.5 h-3.5 opacity-70" />
          </button>
        )}
      </div>
    </footer>
  );
}
