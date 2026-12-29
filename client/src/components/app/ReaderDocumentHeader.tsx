import {
  AlignLeft,
  BookCheck,
  Check,
  Copy,
  ExternalLink,
  Languages,
  Loader2,
  MoreHorizontal,
  Pencil,
  Sparkles,
  Star,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { getTagStyle, type DocumentRecord, type StyleGuideRecord, type TagRecord } from '../../types';

interface ReaderDocumentHeaderProps {
  activeDoc: DocumentRecord;
  tags: TagRecord[];
  styleGuide: StyleGuideRecord | null;
  editingHeaderTitle: boolean;
  headerTitleDraft: string;
  docTagPickerOpen: boolean;
  quickTagDraft: string;
  showPhoneticOverlay: boolean;
  copiedCitation: boolean;
  docToolsMenuOpen: boolean;
  formattingHmst: boolean;
  optimizingLayout: boolean;
  layoutOptimizeToast: string | null;
  onStartEditTitle: () => void;
  onHeaderTitleDraftChange: (v: string) => void;
  onSaveHeaderTitle: () => void;
  onCancelEditTitle: () => void;
  onToggleDocTag: (tagName: string) => void;
  onToggleDocTagPicker: () => void;
  onCloseDocTagPicker: () => void;
  onQuickTagDraftChange: (v: string) => void;
  onQuickCreateDocTag: () => void;
  onOpenTagManager: () => void;
  onOpenStyleGuide: () => void;
  onTogglePhoneticOverlay: () => void;
  onCopyCitation: () => void;
  onToggleDocToolsMenu: () => void;
  onCloseDocToolsMenu: () => void;
  onFormatHmst: () => void;
  onOptimizeLayout: () => void;
  onOpenPhoneticModal: () => void;
  onOpenZeroTokenBridge: () => void;
}

export function ReaderDocumentHeader({
  activeDoc,
  tags,
  styleGuide,
  editingHeaderTitle,
  headerTitleDraft,
  docTagPickerOpen,
  quickTagDraft,
  showPhoneticOverlay,
  copiedCitation,
  docToolsMenuOpen,
  formattingHmst,
  optimizingLayout,
  layoutOptimizeToast,
  onStartEditTitle,
  onHeaderTitleDraftChange,
  onSaveHeaderTitle,
  onCancelEditTitle,
  onToggleDocTag,
  onToggleDocTagPicker,
  onCloseDocTagPicker,
  onQuickTagDraftChange,
  onQuickCreateDocTag,
  onOpenTagManager,
  onOpenStyleGuide,
  onTogglePhoneticOverlay,
  onCopyCitation,
  onToggleDocToolsMenu,
  onCloseDocToolsMenu,
  onFormatHmst,
  onOptimizeLayout,
  onOpenPhoneticModal,
  onOpenZeroTokenBridge,
}: ReaderDocumentHeaderProps) {
  const { t } = useI18n();

  return (
    <div
      className="pb-4 mb-2 border-b space-y-2.5"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      {/* Editable Document Title / HMST Citation */}
      {editingHeaderTitle ? (
        <div className="flex items-start gap-2">
          <textarea
            autoFocus
            rows={2}
            value={headerTitleDraft}
            onChange={(e) => onHeaderTitleDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSaveHeaderTitle();
              }
              if (e.key === 'Escape') onCancelEditTitle();
            }}
            className="flex-1 rounded-xl border px-3 py-2 text-sm font-medium leading-snug focus:outline-none resize-none"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--accent)',
              color: 'var(--text-primary)',
            }}
            placeholder="輸入自訂標題或 HMST 學術引著…"
          />
          <div className="flex flex-col gap-1 shrink-0">
            <button
              type="button"
              onClick={onSaveHeaderTitle}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Check className="w-3.5 h-3.5" />
              儲存
            </button>
            <button
              type="button"
              onClick={onCancelEditTitle}
              className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-full border text-xs cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-muted)',
              }}
            >
              <X className="w-3.5 h-3.5" />
              取消
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3 group/title">
          <h2
            onClick={onStartEditTitle}
            className="text-[15px] sm:text-[17px] font-semibold leading-snug m-0 cursor-pointer hover:opacity-85 transition script-safe inline-flex items-baseline gap-2"
            style={{ color: 'var(--text-primary)' }}
            title={t('點擊直接編輯文獻標題／引著', 'Click to edit document title / citation')}
          >
            <span>{activeDoc.title}</span>
            <Pencil
              className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover/title:opacity-60 transition-opacity"
              style={{ color: 'var(--accent)' }}
            />
          </h2>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          {/* User Custom Tags Row */}
          <div
            className="flex flex-wrap items-center gap-1.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            {(activeDoc.tags || []).map((tagName) => {
              const matched = tags.find((tg) => tg.name === tagName);
              const st = getTagStyle(matched?.color);
              return (
                <span
                  key={tagName}
                  className="dot-tag inline-flex items-center gap-1.5 px-2 py-0.5 font-medium"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: st.text }}
                  />
                  <span>{tagName}</span>
                  <button
                    type="button"
                    onClick={() => onToggleDocTag(tagName)}
                    className="opacity-55 hover:opacity-100 cursor-pointer"
                    title={`移除「#${tagName}」標籤`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              );
            })}

            {/* Inline Custom Tag Picker Trigger */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={onToggleDocTagPicker}
                className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer"
                title="為本文獻新增或選擇您的自訂研究標籤"
              >
                <Tag className="w-2.5 h-2.5" />
                <span>＋ 標籤</span>
              </button>

              {docTagPickerOpen && (
                <div
                  className="glass-panel absolute left-0 mt-1.5 w-64 rounded-2xl border p-2.5 z-40 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={quickTagDraft}
                      onChange={(e) => onQuickTagDraftChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onQuickCreateDocTag();
                        if (e.key === 'Escape') onCloseDocTagPicker();
                      }}
                      placeholder="輸入新標籤按 Enter…"
                      className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-[11px] bg-transparent focus:outline-none"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      disabled={!quickTagDraft.trim()}
                      onClick={onQuickCreateDocTag}
                      className="px-2 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer disabled:opacity-40"
                      style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                    >
                      新增
                    </button>
                  </div>

                  <div className="max-h-44 overflow-y-auto space-y-1">
                    {tags.map((tg) => {
                      const st = getTagStyle(tg.color);
                      const attached = (activeDoc.tags || []).includes(tg.name);
                      return (
                        <button
                          key={tg.id}
                          type="button"
                          onClick={() => onToggleDocTag(tg.name)}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[11px] transition cursor-pointer hover:opacity-90"
                          style={{
                            backgroundColor: attached ? st.bg : 'transparent',
                            color: attached ? st.text : 'var(--text-secondary)',
                          }}
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            {tg.starred && (
                              <Star
                                className="w-2.5 h-2.5 shrink-0"
                                fill="currentColor"
                                style={{ color: 'var(--gold)' }}
                              />
                            )}
                            <span className="truncate">#{tg.name}</span>
                          </span>
                          {attached && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="pt-1.5 border-t flex justify-between items-center text-[10.5px]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onCloseDocTagPicker();
                        onOpenTagManager();
                      }}
                      className="hover:underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      管理／收藏我的標籤庫…
                    </button>
                    <button
                      type="button"
                      onClick={onCloseDocTagPicker}
                      className="cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      關閉
                    </button>
                  </div>
                </div>
              )}
            </div>

            {styleGuide?.linkedDocId === activeDoc.id && (
              <button
                type="button"
                onClick={onOpenStyleGuide}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--border-accent)',
                  color: 'var(--accent)',
                }}
                title="此文件為全站現行 HMST 最高優先標準，點擊檢視規則或上傳新版 PDF 更新"
              >
                <BookCheck className="w-2.5 h-2.5" />
                <span>現行 HMST 標準 · v. {styleGuide.versionLabel}</span>
              </button>
            )}

            <span>{t(`· 共 ${activeDoc.paragraphs.length} 段`, `· ${activeDoc.paragraphs.length} paragraphs`)}</span>
            {activeDoc.pdfInfo && (
              <span>
                {t(
                  `· PDF ${activeDoc.pdfInfo.translatedUntilPage}/${activeDoc.pdfInfo.totalPages} 頁`,
                  `· PDF ${activeDoc.pdfInfo.translatedUntilPage}/${activeDoc.pdfInfo.totalPages} pp.`,
                )}
              </span>
            )}
            {activeDoc.authors && <span>· {activeDoc.authors}</span>}
            {activeDoc.sourceUrl && (
              <a
                href={activeDoc.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border no-underline hover:opacity-80"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--accent)',
                }}
                title={activeDoc.sourceUrl}
              >
                <span>
                  {/\.pdf(\?|$)/i.test(activeDoc.sourceUrl)
                    ? t('開源原文 PDF 下載', 'Open Access PDF')
                    : t('原網頁連結', 'Source Link')}
                </span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {(activeDoc.phoneticGlossary?.length || 0) > 0 && (
            <button
              type="button"
              onClick={onTogglePhoneticOverlay}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                backgroundColor: showPhoneticOverlay
                  ? 'var(--status-verified-bg)'
                  : 'var(--bg-subtle)',
                borderColor: showPhoneticOverlay
                  ? 'var(--status-verified-border)'
                  : 'var(--border-hairline)',
                color: showPhoneticOverlay
                  ? 'var(--status-verified-fg)'
                  : 'var(--text-muted)',
              }}
              title={t('切換段落下方即時顯示「音寫還原 (HMST)」對照條', 'Toggle inline phonetic → HMST Wylie restoration strip')}
            >
              <Languages className="w-3 h-3" />
              <span>
                {showPhoneticOverlay
                  ? t(`音寫還原：開 (${activeDoc.phoneticGlossary?.length})`, `Phonetic: On (${activeDoc.phoneticGlossary?.length})`)
                  : t('音寫還原：關', 'Phonetic: Off')}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onCopyCitation}
            className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: copiedCitation ? 'var(--status-verified-fg)' : 'var(--text-secondary)',
            }}
            title={t('複製目前文獻的 HMST 引著格式標題', 'Copy HMST formatted citation title')}
          >
            {copiedCitation ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedCitation ? t('已複製引著', 'Copied') : t('複製引著', 'Cite')}</span>
          </button>

          {/* Consolidated Document Maintenance & AI Tools Menu */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={onToggleDocToolsMenu}
              data-active={docToolsMenuOpen}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                backgroundColor: layoutOptimizeToast
                  ? 'var(--status-verified-bg)'
                  : 'var(--bg-subtle)',
                borderColor: layoutOptimizeToast
                  ? 'var(--status-verified-border)'
                  : 'var(--border-hairline)',
                color: layoutOptimizeToast
                  ? 'var(--status-verified-fg)'
                  : 'var(--text-secondary)',
              }}
              title={t('文獻整理工具（HMST 標題、排版對齊、零 Token 處理、音寫對照表）', 'Document tools (HMST format, layout optimizer, zero-token bridge, phonetic glossary)')}
            >
              {formattingHmst || optimizingLayout ? (
                <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent)' }} />
              ) : (
                <MoreHorizontal className="w-3.5 h-3.5" />
              )}
              <span>
                {formattingHmst
                  ? t('HMST 整理中…', 'Formatting…')
                  : optimizingLayout
                    ? t('排版整理中…', 'Optimizing…')
                    : layoutOptimizeToast || t('文獻工具', 'Tools')}
              </span>
            </button>

            {docToolsMenuOpen && (
              <div
                className="chrome-surface absolute right-0 mt-1.5 w-64 rounded-xl border p-1.5 z-40 space-y-0.5 text-left"
                style={{
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <button
                  type="button"
                  disabled={formattingHmst}
                  onClick={() => {
                    onCloseDocToolsMenu();
                    onFormatHmst();
                  }}
                  className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      {t('AI 按 HMST 整理標題', 'Format Title (HMST)')}
                    </div>
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t('依漢堡藏學體例自動規範引著格式', 'Standardize citation via HMST')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={optimizingLayout}
                  onClick={() => {
                    onCloseDocToolsMenu();
                    onOptimizeLayout();
                  }}
                  className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer disabled:opacity-50"
                >
                  <AlignLeft className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      {t('整理排版／表格對齊', 'Optimize Layout & Tables')}
                    </div>
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t('零 Token 自動修復斷行與表格排版', 'Zero-token table & line-break cleanup')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseDocToolsMenu();
                    onOpenPhoneticModal();
                  }}
                  className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      {t('音寫 ↔ Wylie 對照表', 'Phonetic ↔ Wylie Glossary')}
                      {(activeDoc.phoneticGlossary?.length || 0) > 0
                        ? ` (${activeDoc.phoneticGlossary?.length})`
                        : ''}
                    </div>
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t('掃描附錄音寫表並於譯文即時還原', 'Scan appendix glossary for live restoration')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onCloseDocToolsMenu();
                    onOpenZeroTokenBridge();
                  }}
                  className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--status-verified-fg)' }} />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      {t('零 Token 處理 (@Gemini)', 'Zero-Token Process')}
                    </div>
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t('透過 Antigravity 或網頁版 $0 計費翻譯', 'Translate with $0 API billing')}
                    </div>
                  </div>
                </button>

                <div
                  className="my-1 border-t"
                  style={{ borderColor: 'var(--border-hairline)' }}
                />

                <button
                  type="button"
                  onClick={() => {
                    onCloseDocToolsMenu();
                    onStartEditTitle();
                  }}
                  className="nav-row w-full flex items-center gap-2.5 px-2.5 py-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    {t('重命名文獻標題', 'Rename Document')}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
