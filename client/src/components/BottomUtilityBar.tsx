import {
  Activity,
  BookCheck,
  BookOpenText,
  Columns2,
  ListTree,
  LogOut,
  Moon,
  Quote,
  RefreshCw,
  Rows3,
  ScrollText,
  Settings,
  Sun,
  Tag,
  Zap,
} from 'lucide-react';
import type { AppSettings, StyleGuideRecord } from '../types';

interface BottomUtilityBarProps {
  isReaderWithDoc: boolean;
  isReaderView: boolean;
  outlineSidebarOpen: boolean;
  footnotePanelOpen: boolean;
  panelOpen: boolean;
  footnoteCount: number;
  settings: AppSettings;
  syncState: 'connected' | 'syncing' | 'reconnecting';
  styleGuide: StyleGuideRecord | null;
  authRequired: boolean;
  onToggleOutline: () => void;
  onToggleFootnotes: () => void;
  onLayoutChange: (layout: AppSettings['layout']) => void;
  onCycleTheme: () => void;
  onManualSyncNow: () => void;
  onOpenStyleGuide: () => void;
  onOpenBridge: () => void;
  onOpenUsage: () => void;
  onOpenTagManager: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export function BottomUtilityBar({
  isReaderWithDoc,
  isReaderView,
  outlineSidebarOpen,
  footnotePanelOpen,
  panelOpen,
  footnoteCount,
  settings,
  syncState,
  styleGuide,
  authRequired,
  onToggleOutline,
  onToggleFootnotes,
  onLayoutChange,
  onCycleTheme,
  onManualSyncNow,
  onOpenStyleGuide,
  onOpenBridge,
  onOpenUsage,
  onOpenTagManager,
  onOpenSettings,
  onLogout,
}: BottomUtilityBarProps) {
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
              title={outlineSidebarOpen ? '收合左側目錄與書籤欄' : '展開左側目錄與書籤欄'}
            >
              <ListTree
                className="w-3.5 h-3.5"
                style={{ color: outlineSidebarOpen ? 'var(--accent)' : 'currentColor' }}
              />
              <span>目錄書籤</span>
            </button>

            <button
              type="button"
              onClick={onToggleFootnotes}
              data-active={footnotePanelOpen && !panelOpen}
              className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
              title="開啟／關閉右側頁下注與尾注同步欄"
            >
              <Quote
                className="w-3.5 h-3.5"
                style={{
                  color: footnotePanelOpen && !panelOpen ? 'var(--accent)' : 'currentColor',
                }}
              />
              <span>腳註</span>
              {footnoteCount > 0 && (
                <span className="font-mono text-[10.5px] opacity-65">{footnoteCount}</span>
              )}
            </button>
          </>
        ) : (
          <span className="text-[11px] opacity-55 px-1" style={{ color: 'var(--text-muted)' }}>
            Vyutpatti · 語文學雙語研讀空間
          </span>
        )}
      </div>

      {/* Bottom-Center: Apple Segmented Control for Reading Layout */}
      {isReaderView && (
        <div className="apple-segmented hidden md:flex items-center text-[11.5px]">
          {(
            [
              { id: 'vertical', label: '一段一譯', icon: Rows3 },
              { id: 'split', label: '左右雙欄', icon: Columns2 },
              { id: 'source', label: '僅原文', icon: ScrollText },
              { id: 'translation', label: '僅譯文', icon: BookOpenText },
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
          title={`切換閱讀主題（目前：${settings.theme === 'obsidian' ? '曜石流金' : settings.theme === 'ivory' ? '宣紙象牙' : '古籍羊皮'}）`}
        >
          {settings.theme === 'obsidian' ? (
            <Sun className="w-3.5 h-3.5 opacity-75" />
          ) : (
            <Moon className="w-3.5 h-3.5 opacity-75" />
          )}
          <span className="hidden xl:inline">
            {settings.theme === 'obsidian' ? '曜石' : settings.theme === 'ivory' ? '象牙' : '羊皮'}
          </span>
        </button>

        <button
          type="button"
          onClick={onManualSyncNow}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title="即時跨設備同步狀態（點擊立即手動同步）"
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
              ? '同步中'
              : syncState === 'reconnecting'
                ? '重連中'
                : '已同步'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenStyleGuide}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title={`HMST 動態學術規範標準（現行版本：${styleGuide?.versionLabel || 'HMST'}，點擊檢視規則或上傳新版 PDF）`}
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
          title="@Gemini 帳號直連自動處理：使用您的 Google / Gemini 帳號自動翻譯與生成萊比錫 Gloss（$0 API 計費）"
        >
          <Zap className="w-3.5 h-3.5 opacity-80" style={{ color: 'var(--emerald)' }} />
          <span className="hidden sm:inline">@Gemini</span>
        </button>

        <button
          type="button"
          onClick={onOpenUsage}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title="查看 Google Cloud 帳單、免費額度與 Gemini API 即時用量"
        >
          <Activity className="w-3.5 h-3.5 opacity-75" />
          <span className="hidden lg:inline">用量</span>
        </button>

        <button
          type="button"
          onClick={onOpenTagManager}
          className="ghost-btn inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title="管理與收藏我的自訂標籤庫"
        >
          <Tag className="w-3.5 h-3.5 opacity-75" />
          <span className="hidden xl:inline">標籤</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="ghost-btn relative inline-flex items-center gap-1.5 px-2 py-1 cursor-pointer"
          title="設定 Gemini API Key、模型與字體"
        >
          <Settings className="w-3.5 h-3.5 opacity-75" />
          <span className="hidden sm:inline">設定</span>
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
            title="鎖定並登出雲端書庫"
          >
            <LogOut className="w-3.5 h-3.5 opacity-70" />
          </button>
        )}
      </div>
    </footer>
  );
}
