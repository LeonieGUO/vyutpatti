import React, { useEffect, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  BookCheck,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  fetchStyleGuide,
  refreshStyleGuideApi,
  replaceDocumentPdfApi,
  updateStyleGuideApi,
} from '../api';
import { useModalEscape } from '../hooks/useModalEscape';
import { useI18n } from '../i18n';
import type { BridgeTaskRecord, DocumentSummary, StyleGuideRecord } from '../types';

interface StyleGuideModalProps {
  open: boolean;
  onClose: () => void;
  documents: DocumentSummary[];
  onOpenDocument: (docId: string) => void;
  onOpenBridgeWithTask?: (task: BridgeTaskRecord) => void;
  onStyleGuideChanged?: (guide: StyleGuideRecord) => void;
}

const SECTION_LABELS: Array<{
  key: keyof StyleGuideRecord['sections'];
  zh: string;
  en: string;
}> = [
  { key: 'bibliographyAndReferences', zh: '參考書目與引著標題 (§16)', en: 'Bibliography & Reference Titles (§16)' },
  { key: 'secondaryCitations', zh: '二手文獻簡稱引文 (§15)', en: 'Secondary Literature Citations (§15)' },
  { key: 'primarySourcesAndTextualCriticism', zh: '一手原典引用與校勘 (§13–14)', en: 'Primary Sources & Textual Criticism (§13–14)' },
  { key: 'tibetanTransliterationAndNames', zh: '藏文威利轉寫與專名宗派 (§7–8)', en: 'Tibetan Wylie Transliteration & Names (§7–8)' },
  { key: 'sanskritAndOtherScripts', zh: '梵文 IAST 與古文字 (§9)', en: 'Sanskrit IAST & Ancient Scripts (§9)' },
  { key: 'titlesAndTranslations', zh: '典籍書名與譯例 (§11–12)', en: 'Text Titles & Translation Conventions (§11–12)' },
  { key: 'structureAndFootnotes', zh: '文章結構與腳註規範 (§2, §5)', en: 'Structure & Footnote Rules (§2, §5)' },
  { key: 'punctuationAndQuotations', zh: '標點與引文格式 (§6)', en: 'Punctuation & Quotations (§6)' },
  { key: 'generalAndProse', zh: '行文拼寫與頁葉碼 (§3–4)', en: 'Prose Spelling & Folio References (§3–4)' },
  { key: 'abbreviationsAndSigla', zh: '大藏經與工具書縮略代號 (§17 & Part Two)', en: 'Canon & Reference Sigla (§17 & Part Two)' },
];

export const StyleGuideModal: React.FC<StyleGuideModalProps> = ({
  open,
  onClose,
  documents,
  onOpenDocument,
  onOpenBridgeWithTask,
  onStyleGuideChanged,
}) => {
  const { t } = useI18n();
  const [st, setters] = useFieldState({
    guide: null as StyleGuideRecord | null, loading: false, saving: false, refreshing: false,
    uploading: false, error: null as string | null, toast: null as string | null,
    expandedSection: 'bibliographyAndReferences', customAddendum: '', activeTab: 'rules' as 'rules' | 'update' | 'history',
  });
  const { guide, loading, saving, refreshing, uploading, error, toast, expandedSection, customAddendum, activeTab } = st;
  const { setGuide, setLoading, setSaving, setRefreshing, setUploading, setError, setToast, setExpandedSection, setCustomAddendum, setActiveTab } = setters;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const onStyleGuideChangedRef = useRef(onStyleGuideChanged);
  onStyleGuideChangedRef.current = onStyleGuideChanged;

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    fetchStyleGuide()
      .then((g) => {
        setGuide(g);
        setCustomAddendum(g.customAddendum || '');
        onStyleGuideChangedRef.current?.(g);
      })
      .catch((err) => setError(err instanceof Error ? err.message : '無法讀取 HMST 規範。'))
      .finally(() => setLoading(false));
  }, [open, setCustomAddendum, setError, setGuide, setLoading]);

  useModalEscape(open, onClose);

  if (!open) return null;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleToggleEnabled = async () => {
    if (!guide) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await updateStyleGuideApi({ enabled: !guide.enabled });
      setGuide(saved);
      onStyleGuideChanged?.(saved);
      showToast(saved.enabled ? '已啟用 HMST 最高優先標準' : '已暫停 HMST 優先注入');
    } catch (err) {
      setError(err instanceof Error ? err.message : '切換狀態失敗。');
    } finally {
      setSaving(false);
    }
  };

  const handleLinkDocChange = async (docId: string) => {
    if (!guide) return;
    const found = documents.find((d) => d.id === docId);
    setSaving(true);
    try {
      const saved = await updateStyleGuideApi({
        linkedDocId: docId || '',
        linkedDocTitle: found?.title || '',
      });
      setGuide(saved);
      onStyleGuideChanged?.(saved);
      showToast('已更新綁定的 HMST 標準文檔');
    } catch (err) {
      setError(err instanceof Error ? err.message : '綁定文檔失敗。');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAddendum = async () => {
    if (!guide) return;
    setSaving(true);
    try {
      const saved = await updateStyleGuideApi({ customAddendum });
      setGuide(saved);
      onStyleGuideChanged?.(saved);
      showToast('已儲存附加規範修訂並即時套用至全站 AI');
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗。');
    } finally {
      setSaving(false);
    }
  };

  const handleApiRefresh = async () => {
    if (!guide?.linkedDocId) {
      setError('請先綁定書庫中的 HMST 文檔。');
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const saved = await refreshStyleGuideApi(guide.linkedDocId);
      setGuide(saved);
      onStyleGuideChanged?.(saved);
      showToast(`已從《${saved.linkedDocTitle || 'HMST'}》重新萃取規範（${saved.versionLabel}）`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '重新萃取失敗。');
    } finally {
      setRefreshing(false);
    }
  };

  const handleUploadNewHmstPdf = async (file: File) => {
    if (!guide?.linkedDocId) {
      setError('請先在下方選擇書庫中的 HMST 文檔再上傳新版 PDF。');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const res = await replaceDocumentPdfApi(guide.linkedDocId, file, { zeroToken: true });
      showToast(
        `已原地更新新版 HMST PDF（共 ${res.totalPages} 頁${res.detectedVersion ? ` · 版本 ${res.detectedVersion}` : ''}），書籤與筆記已完整保留！`,
      );
      if (res.bridgeTask && onOpenBridgeWithTask) {
        onClose();
        onOpenBridgeWithTask(res.bridgeTask);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '上傳新版 HMST PDF 失敗。');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const totalRuleCount = guide
    ? Object.values(guide.sections).reduce((acc, list) => acc + (list?.length || 0), 0)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                border: '1px solid var(--border-accent)',
              }}
            >
              <BookCheck className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[15px] font-semibold tracking-tight">
                  {t('HMST 動態學術規範標準', 'HMST Dynamic Style Standard')}
                </h2>
                {guide && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--border-accent)',
                    }}
                  >
                    v. {guide.versionLabel} · {totalRuleCount} {t('條規則', 'rules')}
                  </span>
                )}
              </div>
              <p className="text-[12px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '文獻綜述、格式書寫、引著標題、參考文獻、藏梵轉寫與問答一律優先遵循 HMST',
                  'Literature reviews, citations, bibliography, Tibetan/Sanskrit transliteration & Q&A prioritize HMST',
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Bar + Tabs */}
        {guide && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          >
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'rules', label: t('規範細則檢視', 'Style Rules') },
                  { id: 'update', label: t('定期更新新版 HMST', 'Update HMST') },
                  { id: 'history', label: t(`更新歷程 (${guide.history?.length || 0})`, `History (${guide.history?.length || 0})`) },
                ] as const
              ).map((tabItem) => (
                <button
                  key={tabItem.id}
                  onClick={() => setActiveTab(tabItem.id)}
                  className="px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors"
                  style={
                    activeTab === tabItem.id
                      ? {
                          background: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          border: '1px solid var(--border-accent)',
                        }
                      : { color: 'var(--text-muted)', border: '1px solid transparent' }
                  }
                >
                  {tabItem.label}
                </button>
              ))}
            </div>

            <button
              onClick={handleToggleEnabled}
              disabled={saving}
              className="flex items-center gap-2 px-3 py-1 rounded-full text-[12px] font-medium transition-all border"
              style={
                guide.enabled
                  ? {
                      background: 'rgba(16, 185, 129, 0.14)',
                      borderColor: 'rgba(16, 185, 129, 0.4)',
                      color: '#34d399',
                    }
                  : {
                      background: 'var(--bg-card)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }
              }
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ background: guide.enabled ? '#34d399' : '#71717a' }}
              />
              {guide.enabled
                ? t('HMST 最高優先：已啟用', 'HMST Priority: Active')
                : t('HMST 優先：已暫停', 'HMST Priority: Paused')}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="p-3 rounded-xl text-[12.5px] bg-red-500/10 border border-red-500/30 text-red-300">
              {error}
            </div>
          )}
          {toast && (
            <div className="p-3 rounded-xl text-[12.5px] bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              {toast}
            </div>
          )}

          {loading || !guide ? (
            <div className="py-12 flex items-center justify-center gap-2 text-[13px]" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" /> 載入 HMST 規範庫…
            </div>
          ) : activeTab === 'rules' ? (
            <>
              {/* Scope coverage banner */}
              <div
                className="p-3.5 rounded-xl border text-[12.5px] leading-relaxed"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div className="font-medium mb-1" style={{ color: 'var(--accent)' }}>
                  {t(
                    '全站自動套用範圍（凡 HMST 有明文規定者一律最高優先）',
                    'Workspace-wide automatic scope (HMST rules take top priority everywhere)',
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {[
                    t('文獻綜述（引文＋參考文獻＋轉寫）', 'Literature reviews (citations, bibliography & transliteration)'),
                    t('論文匯入 HMST 引著自動命名', 'HMST auto-citation naming on import'),
                    t('全文雙語翻譯與格式排版', 'Bilingual translation & formatting'),
                    t('Gemini 學術助教問答', 'Gemini Academic Tutor Q&A'),
                    t('可溯源知識庫回答', 'Citation-grounded Knowledge Base answers'),
                  ].map((item) => (
                    <span
                      key={item}
                      className="px-2 py-0.5 rounded-md text-[11px] border"
                      style={{
                        background: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      ✓ {item}
                    </span>
                  ))}
                </div>
              </div>

              {/* Linked document bar */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="text-[12px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {t('綁定標準文檔：', 'Linked Manual:')}
                  </span>
                  <select
                    value={guide.linkedDocId || ''}
                    onChange={(e) => handleLinkDocChange(e.target.value)}
                    className="flex-1 min-w-0 text-[12.5px] rounded-lg px-2.5 py-1.5 border bg-transparent outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="">{t('（尚未綁定文檔）', '(No linked document)')}</option>
                    {documents.map((d) => (
                      <option key={d.id} value={d.id} style={{ background: '#111114', color: '#f4f4f5' }}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
                {guide.linkedDocId && (
                  <button
                    onClick={() => {
                      onOpenDocument(guide.linkedDocId!);
                      onClose();
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] border hover:bg-white/5 transition-colors"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> {t('閱讀 HMST 全文', 'Open HMST Manual')}
                  </button>
                )}
              </div>

              {/* Structured Rules Accordion */}
              <div className="space-y-2">
                {SECTION_LABELS.map(({ key, zh, en }) => {
                  const rules = guide.sections[key] || [];
                  const isOpen = expandedSection === key;
                  return (
                    <div
                      key={key}
                      className="rounded-xl border overflow-hidden"
                      style={{
                        background: 'var(--bg-card)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <button
                        onClick={() => setExpandedSection(isOpen ? '' : key)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                          )}
                          <span className="text-[13px] font-medium">{t(zh, en)}</span>
                        </div>
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {rules.length} {t('條', 'rules')}
                        </span>
                      </button>
                      {isOpen && rules.length > 0 && (
                        <div
                          className="px-3.5 pb-3 pt-1 space-y-2 border-t"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          {rules.map((r, idx) => (
                            <div
                              key={`${r.ref}-${idx}`}
                              className="p-2.5 rounded-lg text-[12.5px] leading-relaxed"
                              style={{ background: 'var(--bg-subtle)' }}
                            >
                              <div className="flex items-baseline gap-2">
                                <span
                                  className="text-[11px] font-mono px-1.5 py-0.5 rounded shrink-0"
                                  style={{
                                    background: 'var(--accent-soft)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  {r.ref}
                                </span>
                                <span style={{ color: 'var(--text-primary)' }}>{r.rule}</span>
                              </div>
                              {r.examples && (
                                <div
                                  className="mt-1.5 pl-2 border-l-2 text-[11.5px] font-mono whitespace-pre-wrap"
                                  style={{
                                    borderColor: 'var(--border-accent)',
                                    color: 'var(--text-muted)',
                                  }}
                                >
                                  {r.examples}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Custom addendum */}
              <div
                className="p-3.5 rounded-xl border space-y-2"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between">
                  <label className="text-[12.5px] font-medium">
                    {t('附加個人體例補充（選填，隨 HMST 一起注入）', 'Custom Style Addendum (optional, injected alongside HMST)')}
                  </label>
                  <button
                    onClick={handleSaveAddendum}
                    disabled={saving}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-medium transition-colors"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--border-accent)',
                    }}
                  >
                    <Save className="w-3.5 h-3.5" /> {t('儲存補充', 'Save Addendum')}
                  </button>
                </div>
                <textarea
                  value={customAddendum}
                  onChange={(e) => setCustomAddendum(e.target.value)}
                  rows={3}
                  placeholder="例如：西夏語文獻擬音優先標註 GX2024.11 與 GHC；若導師課堂有新增臨時體例要求也可寫於此處…"
                  className="w-full rounded-lg p-2.5 text-[12.5px] border bg-transparent outline-none resize-y"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </>
          ) : activeTab === 'update' ? (
            <div className="space-y-4">
              <div
                className="p-4 rounded-xl border space-y-3"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border-accent)',
                }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="p-2 rounded-lg shrink-0"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Upload className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <h3 className="text-[13.5px] font-semibold">
                      定期上傳新版 HMST PDF（原地更新，不丟失書籤與筆記）
                    </h3>
                    <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      當 Dorji Wangchuk 教授發布新版 HMST 時，直接上傳新版 PDF：系統會保留原檔案 ID、書籤與您的全部筆記，自動偵測新版日期並建立一份
                      <strong style={{ color: 'var(--accent)' }}>零 Token Antigravity 更新任務</strong>
                      ，處理完成後全站的文獻綜述、引著標題與格式規則會自動升級到最新版！
                    </p>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadNewHmstPdf(f);
                  }}
                />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading || !guide.linkedDocId}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-medium transition-all"
                    style={{
                      background: 'var(--accent)',
                      color: '#09090b',
                    }}
                  >
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Zap className="w-4 h-4" />
                    )}
                    上傳新版 HMST PDF 並建立零 Token 更新任務
                  </button>

                  <button
                    onClick={handleApiRefresh}
                    disabled={refreshing || !guide.linkedDocId}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12.5px] border hover:bg-white/5 transition-colors"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {refreshing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    從現行文檔用 Gemini API 重新萃取規範
                  </button>
                </div>
              </div>

              <div
                className="p-3.5 rounded-xl border text-[12px] leading-relaxed space-y-1.5"
                style={{
                  background: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <div className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  為什麼做成「動態活文件」？
                </div>
                <p>
                  所有 AI 提示詞不再把 HMST 規則寫死在程式碼裡，而是即時讀取書庫中的
                  <code className="px-1 mx-0.5 rounded bg-white/5">style_guide.json</code>
                  （同步存於您的 Google Drive／雲端書庫）。每次您更新 HMST，全站立即同步生效，所有設備一致！
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {(guide.history || []).map((h, idx) => (
                <div
                  key={`${h.updatedAt}-${idx}`}
                  className="p-3 rounded-xl border flex items-start justify-between gap-3"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <History className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      <span className="text-[13px] font-medium">版本：{h.versionLabel}</span>
                      <span
                        className="text-[10.5px] px-1.5 py-0.5 rounded uppercase"
                        style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                      >
                        {h.source}
                      </span>
                    </div>
                    <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {h.note}
                    </p>
                  </div>
                  <span className="text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {new Date(h.updatedAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
