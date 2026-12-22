import { useMemo, useState, type MouseEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Database,
  Edit3,
  Languages,
  Loader2,
  MessageSquareText,
  MoreHorizontal,
  RefreshCw,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { saveGlossToCorpusApi } from '../api';
import { useI18n } from '../i18n';
import type { ParagraphItem, PhoneticGlossaryEntry } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

const ANCIENT_SCRIPT_RE = /[\u0F00-\u0FFF\u0900-\u097F\u{17000}-\u{187FF}\u{18800}-\u{18AFF}\u{18D00}-\u{18D7F}āīūṛṝḷṃḥśṣṇṭḍñṅ]/u;

function escapeRegExpClient(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchPhoneticGlossary(
  sourceText: string,
  glossary?: PhoneticGlossaryEntry[],
): Array<{ entry: PhoneticGlossaryEntry; hmstMarkdown: string; isItalic: boolean }> {
  if (!sourceText || !glossary || glossary.length === 0) return [];
  const sorted = [...glossary].sort((a, b) => b.phonetic.length - a.phonetic.length);
  const hits: Array<{ entry: PhoneticGlossaryEntry; hmstMarkdown: string; isItalic: boolean }> = [];
  const seen = new Set<string>();
  for (const entry of sorted) {
    const p = entry.phonetic.trim();
    if (p.length < 2) continue;
    try {
      const re = new RegExp(`(?<![\\p{L}])${escapeRegExpClient(p)}(?![\\p{L}])`, 'iu');
      if (re.test(sourceText)) {
        const key = entry.wylie.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          const isItalic = entry.category !== 'proper_noun';
          const hmstMarkdown = isItalic ? `*${entry.wylie}*` : entry.wylie;
          hits.push({ entry, hmstMarkdown, isItalic });
        }
      }
    } catch {
      // Ignore invalid pattern edge cases
    }
  }
  return hits;
}

function formatOriginalPageBadge(raw?: string, isEn = false): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (!t) return null;
  const slideM = t.match(/^Slide\s*(\d+(?:\s*[-–—]\s*\d+)?)$/i);
  if (slideM) {
    return isEn ? `Slide ${slideM[1]}` : `投影片 ${slideM[1]}`;
  }
  const zhNumM = t.match(/^(?:原文\s*)?(約)?第\s*(\d+)(?:\s*[-–—]\s*(\d+))?\s*頁?$/);
  if (zhNumM) {
    if (isEn) {
      const approx = zhNumM[1] ? 'ca. ' : '';
      return zhNumM[3] && zhNumM[3] !== zhNumM[2]
        ? `${approx}pp. ${zhNumM[2]}–${zhNumM[3]}`
        : `${approx}p. ${zhNumM[2]}`;
    }
    return t.startsWith('原文') ? t : `原文 ${t}`;
  }
  const rangeM = t.match(/^(?:pp?\.?\s*)?(\d+)\s*[-–—]\s*(\d+)$/i);
  if (rangeM) {
    if (isEn) {
      return rangeM[1] === rangeM[2] ? `p. ${rangeM[1]}` : `pp. ${rangeM[1]}–${rangeM[2]}`;
    }
    return rangeM[1] === rangeM[2]
      ? `原文 第 ${rangeM[1]} 頁`
      : `原文 第 ${rangeM[1]}–${rangeM[2]} 頁`;
  }
  const singleM = t.match(/^(?:pp?\.?\s*)?(\d+)$/i);
  if (singleM) {
    return isEn ? `p. ${singleM[1]}` : `原文 第 ${singleM[1]} 頁`;
  }
  return isEn ? t : `原文 ${t}`;
}

interface ParagraphCardProps {
  paragraph: ParagraphItem;
  documentTitle?: string;
  phoneticGlossary?: PhoneticGlossaryEntry[];
  showPhoneticOverlay?: boolean;
  layout: 'vertical' | 'split' | 'source' | 'translation';
  isActive: boolean;
  noteCount: number;
  glossing?: boolean;
  knownNoteIds?: Set<string>;
  activeNoteId?: string | null;
  referencedNoteIds?: string[];
  onFootnoteClick?: (noteId: string) => void;
  onSelectParagraph: (id: string, openPanel?: boolean) => void;
  onToggleBookmark: (id: string, nextValue: boolean) => void;
  onSaveUserNote: (
    id: string,
    userNote: string,
    tags: string[],
    bookmarked?: boolean,
  ) => Promise<void>;
  onSaveEdit: (
    id: string,
    source: string,
    translation: string,
    syncCorpus?: boolean,
    pageRange?: string,
  ) => Promise<{ syncedCount?: number } | void>;
  onDeleteParagraph?: (id: string) => Promise<void>;
  onSaveGlossEdit?: (
    id: string,
    glossMarkdown: string,
    syncCorpus: boolean,
    verifyGloss?: boolean,
  ) => Promise<{ syncedCount?: number; syncedTermsCount?: number; syncedTerms?: string[] } | void>;
  onGenerateParagraphGloss: (id: string, selectedText?: string, replace?: boolean) => Promise<void>;
  onClearParagraphGloss: (id: string) => Promise<void>;
  onTextSelected: (paragraphId: string, text: string, rect: DOMRect) => void;
}

export function ParagraphCard({
  paragraph,
  documentTitle,
  phoneticGlossary,
  showPhoneticOverlay = true,
  layout,
  isActive,
  noteCount,
  glossing = false,
  knownNoteIds,
  activeNoteId,
  referencedNoteIds = [],
  onFootnoteClick,
  onSelectParagraph,
  onToggleBookmark,
  onSaveUserNote,
  onSaveEdit,
  onDeleteParagraph,
  onSaveGlossEdit,
  onGenerateParagraphGloss,
  onClearParagraphGloss,
  onTextSelected,
}: ParagraphCardProps) {
  const { t, isEn } = useI18n();
  const [editing, setEditing] = useState(false);
  const [editBilingual, setEditBilingual] = useState(false);
  const [draftSource, setDraftSource] = useState(paragraph.source);
  const [draftTranslation, setDraftTranslation] = useState(paragraph.translation);
  const [draftPageRange, setDraftPageRange] = useState(paragraph.pageRange || '');
  const [syncCorpusOnEdit, setSyncCorpusOnEdit] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Inline Leipzig Gloss editor (with live full-site Corpus sync)
  const [editingGloss, setEditingGloss] = useState(false);
  const [draftGloss, setDraftGloss] = useState('');
  const [syncCorpusOnGlossEdit, setSyncCorpusOnGlossEdit] = useState(true);
  const [savingGlossEdit, setSavingGlossEdit] = useState(false);
  const [corpusSyncToast, setCorpusSyncToast] = useState('');
  const [copiedHmstKey, setCopiedHmstKey] = useState<string | null>(null);

  // Inline personal study note editor
  const [editingNote, setEditingNote] = useState(false);
  const [draftNote, setDraftNote] = useState(paragraph.userNote || '');
  const [draftTags, setDraftTags] = useState((paragraph.tags || []).join(', '));
  const [alsoBookmark, setAlsoBookmark] = useState(Boolean(paragraph.bookmarked));
  const [savingNote, setSavingNote] = useState(false);

  const handleMouseUp = (e: MouseEvent<HTMLElement>) => {
    if (editing) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().trim();
    if (text.length < 2 || text.length > 400) return;

    // Ensure selection is inside this card
    const target = e.currentTarget;
    if (sel.anchorNode && !target.contains(sel.anchorNode)) return;

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      onTextSelected(paragraph.id, text, rect);
    }
  };

  const handleOpenEdit = (e: MouseEvent) => {
    e.stopPropagation();
    const initiallyBilingual = Boolean(
      paragraph.translation?.trim() &&
        paragraph.source?.replace(/\s+/g, '') !== paragraph.translation.replace(/\s+/g, ''),
    );
    setEditBilingual(initiallyBilingual);
    setDraftSource(paragraph.source);
    setDraftTranslation(paragraph.translation);
    setDraftPageRange(paragraph.pageRange || '');
    setConfirmingDelete(false);
    setEditing(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const nextTranslation = editBilingual ? draftTranslation : draftSource;
      const res = await onSaveEdit(
        paragraph.id,
        draftSource,
        nextTranslation,
        syncCorpusOnEdit,
        draftPageRange.trim(),
      );
      setEditing(false);
      if (res && typeof res.syncedCount === 'number' && res.syncedCount > 0) {
        setCorpusSyncToast(`已連動更新全站語料庫（${res.syncedCount} 筆 · 已審定 Verified）`);
        setTimeout(() => setCorpusSyncToast(''), 3600);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!onDeleteParagraph || deleting) return;
    setDeleting(true);
    try {
      await onDeleteParagraph(paragraph.id);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  const handleOpenGlossEdit = () => {
    setDraftGloss(effectiveGlossMarkdown);
    setSyncCorpusOnGlossEdit(true);
    setEditingGloss(true);
  };

  const handleSaveGlossEdit = async () => {
    if (!onSaveGlossEdit) return;
    setSavingGlossEdit(true);
    try {
      const res = await onSaveGlossEdit(paragraph.id, draftGloss, syncCorpusOnGlossEdit, false);
      setEditingGloss(false);
      if (res && typeof res.syncedCount === 'number' && res.syncedCount > 0) {
        const termSuffix =
          res.syncedTermsCount && res.syncedTermsCount > 0
            ? `，並自動收錄 ${res.syncedTermsCount} 條術語進知識庫${
                res.syncedTerms?.length ? `（${res.syncedTerms.slice(0, 4).join('、')}）` : ''
              }`
            : '';
        setCorpusSyncToast(
          `已連動更新全站語料庫（${res.syncedCount} 筆 · 已審定 Verified）${termSuffix}`,
        );
        setTimeout(() => setCorpusSyncToast(''), 5200);
      }
    } finally {
      setSavingGlossEdit(false);
    }
  };

  const [verifyingGloss, setVerifyingGloss] = useState(false);
  const handleQuickVerifyGloss = async () => {
    if (!onSaveGlossEdit || !effectiveGlossMarkdown || verifyingGloss) return;
    setVerifyingGloss(true);
    try {
      const res = await onSaveGlossEdit(paragraph.id, effectiveGlossMarkdown, true, true);
      if (res && typeof res.syncedCount === 'number' && res.syncedCount > 0) {
        const termSuffix =
          res.syncedTermsCount && res.syncedTermsCount > 0
            ? `，並收錄 ${res.syncedTermsCount} 條術語進知識庫${
                res.syncedTerms?.length ? `（${res.syncedTerms.slice(0, 4).join('、')}）` : ''
              }`
            : '';
        setCorpusSyncToast(
          `已審定入庫（${res.syncedCount} 筆 · Verified）${termSuffix}`,
        );
        setTimeout(() => setCorpusSyncToast(''), 5200);
      }
    } finally {
      setVerifyingGloss(false);
    }
  };

  const handleOpenNoteEditor = (e: MouseEvent) => {
    e.stopPropagation();
    setDraftNote(paragraph.userNote || '');
    setDraftTags((paragraph.tags || []).join(', '));
    setAlsoBookmark(Boolean(paragraph.bookmarked) || !paragraph.userNote);
    setEditingNote((v) => !v);
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      const parsedTags = draftTags
        .split(/[,，\s#]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      await onSaveUserNote(paragraph.id, draftNote.trim(), parsedTags, alsoBookmark);
      setEditingNote(false);
    } finally {
      setSavingNote(false);
    }
  };

  const [savingToCorpus, setSavingToCorpus] = useState(false);
  const [savedToCorpus, setSavedToCorpus] = useState(false);
  const hasUserNote = Boolean(paragraph.userNote?.trim());
  const effectiveGlossMarkdown = (
    paragraph.glossMarkdown ||
    ((paragraph as unknown as { gloss?: string }).gloss ?? '')
  ).trim();
  const hasSavedGloss = Boolean(effectiveGlossMarkdown);

  const handleSaveGlossToCorpus = async () => {
    if (!effectiveGlossMarkdown || savingToCorpus) return;
    setSavingToCorpus(true);
    try {
      await saveGlossToCorpusApi({
        markdown: effectiveGlossMarkdown,
        sourceDoc: documentTitle || '個人閱讀器標註語料',
        status: 'draft',
      });
      setSavedToCorpus(true);
      setTimeout(() => setSavedToCorpus(false), 2400);
    } finally {
      setSavingToCorpus(false);
    }
  };
  const hasAncientScript = ANCIENT_SCRIPT_RE.test(paragraph.source || '');
  const formattedPageBadge = formatOriginalPageBadge(paragraph.pageRange, isEn);
  const phoneticHits = useMemo(
    () => (showPhoneticOverlay ? matchPhoneticGlossary(paragraph.source || '', phoneticGlossary) : []),
    [showPhoneticOverlay, paragraph.source, phoneticGlossary],
  );

  const isHeading = paragraph.kind === 'heading';
  const isGloss = paragraph.kind === 'gloss';
  const hasDistinctTranslation = Boolean(
    paragraph.translation?.trim() &&
      paragraph.source?.replace(/\s+/g, '') !== paragraph.translation.replace(/\s+/g, ''),
  );
  const headingSizeClass =
    paragraph.headingLevel === 1
      ? 'text-2xl sm:text-[1.65rem] font-bold'
      : paragraph.headingLevel === 2
        ? 'text-xl font-bold'
        : 'text-lg font-semibold';

  return (
    <article
      id={`para-${paragraph.id}`}
      data-para-id={paragraph.id}
      data-para-index={paragraph.index}
      data-active={isActive}
      onMouseUp={handleMouseUp}
      onClick={() => {
        if (moreMenuOpen) setMoreMenuOpen(false);
        onSelectParagraph(paragraph.id, false);
      }}
      className="editorial-para group"
    >
      {/* Top Meta / Action Bar */}
      <div
        className="flex items-center justify-between px-4 sm:px-5 pt-2.5 pb-1 text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="font-mono text-[11px] px-1.5 py-0.5 rounded font-medium"
            style={{
              backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
              color: isActive ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            §{paragraph.index + 1}
          </span>
          {paragraph.bookmarked && (
            <span
              className="inline-flex items-center gap-1 text-[10.5px] font-medium"
              style={{ color: 'var(--gold)' }}
              title={t('已標記重點書籤', 'Bookmarked')}
            >
              <Bookmark className="w-3 h-3" fill="currentColor" />
            </span>
          )}
          {formattedPageBadge && (
            <span
              className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-md"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-muted)',
              }}
              title={t('此段落於原始 PDF／Word 文檔中的頁碼', 'Original page number in source PDF / Word document')}
            >
              <BookOpen className="w-2.5 h-2.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{formattedPageBadge}</span>
            </span>
          )}
          {referencedNoteIds.length > 0 && onFootnoteClick && (
            <div className="inline-flex items-center gap-1 flex-wrap">
              {referencedNoteIds.map((nid) => {
                const isEnd = /^e\d+/i.test(nid);
                const label = isEnd ? (isEn ? `e${nid.slice(1)}` : `尾${nid.slice(1)}`) : (isEn ? `fn. ${nid}` : `註 ${nid}`);
                const selected = activeNoteId === nid;
                return (
                  <button
                    key={nid}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onFootnoteClick(nid);
                    }}
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold border transition cursor-pointer"
                    style={
                      selected
                        ? {
                            backgroundColor: 'var(--accent)',
                            borderColor: 'var(--accent)',
                            color: '#09090b',
                          }
                        : {
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--border-accent)',
                            color: 'var(--accent)',
                          }
                    }
                    title={t(`點擊於右側同步檢視 ${label}`, `Click to view ${label} in side panel`)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {paragraph.kind === 'footnote' && (
            <span className="text-[11px] opacity-80">{t('腳註', 'Footnote')}</span>
          )}
          {paragraph.kind === 'blockquote' && (
            <span className="text-[11px] opacity-80">{t('原典／引文', 'Quotation')}</span>
          )}
          {noteCount > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectParagraph(paragraph.id, true);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium transition cursor-pointer"
              style={{
                backgroundColor: 'var(--gold-soft)',
                color: 'var(--gold)',
              }}
              title={t('檢視此段 Gemini 研讀筆記', 'View Gemini study notes for this paragraph')}
            >
              <MessageSquareText className="w-3 h-3" />
              <span>{t(`${noteCount} 則筆記`, `${noteCount} notes`)}</span>
            </button>
          )}
        </div>

        {/* Quiet Hover / Active Controls (Maintenance actions collapsed under ⋯) */}
        <div
          className={`flex items-center gap-0.5 transition-opacity ${
            isActive || editingNote || glossing || moreMenuOpen
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(paragraph.id, !paragraph.bookmarked);
            }}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
            style={{
              color: paragraph.bookmarked ? 'var(--gold)' : 'var(--text-muted)',
              backgroundColor: paragraph.bookmarked ? 'var(--gold-soft)' : undefined,
            }}
            title={paragraph.bookmarked ? t('取消書籤', 'Remove bookmark') : t('打上重點書籤', 'Bookmark paragraph')}
          >
            <Bookmark className="w-3.5 h-3.5" fill={paragraph.bookmarked ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={handleOpenNoteEditor}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer"
            style={{
              color: hasUserNote || editingNote ? 'var(--accent)' : 'var(--text-muted)',
              backgroundColor: hasUserNote || editingNote ? 'var(--accent-soft)' : undefined,
            }}
            title={t('記手寫筆記（自動收錄至「我的筆記」資料夾與知識庫）', 'Write study note (saved to Notes Hub & Knowledge Base)')}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{hasUserNote ? t('筆記', 'Note') : t('記筆記', 'Note')}</span>
          </button>

          <button
            type="button"
            disabled={glossing}
            onClick={(e) => {
              e.stopPropagation();
              void onGenerateParagraphGloss(paragraph.id, undefined, true);
            }}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
            style={{
              color: hasSavedGloss || hasAncientScript ? 'var(--accent)' : 'var(--text-muted)',
              backgroundColor: hasSavedGloss ? 'var(--accent-soft)' : undefined,
            }}
            title={t('省 Token 萊比錫逐詞語法標註（支援梵語／藏語／西夏語，結果自動儲存於本段）', 'Generate Leipzig interlinear gloss (Sanskrit / Classical Tibetan / Tangut)')}
          >
            {glossing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Languages className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{glossing ? t('標註中…', 'Glossing…') : 'Gloss'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectParagraph(paragraph.id, true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ml-0.5"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('問 Gemini', 'Ask')}</span>
          </button>

          {/* Overflow Menu for Edit / Delete */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              data-active={moreMenuOpen}
              className="ghost-btn p-1.5 cursor-pointer"
              title={t('更多段落操作（編輯／刪除）', 'More paragraph actions (Edit / Delete)')}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {moreMenuOpen && (
              <div
                className="chrome-surface absolute right-0 mt-1 w-40 rounded-xl border p-1 z-30 space-y-0.5 text-left"
                style={{
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    setMoreMenuOpen(false);
                    handleOpenEdit(e);
                  }}
                  className="nav-row w-full flex items-center gap-2 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Edit3 className="w-3.5 h-3.5 opacity-75" />
                  <span>{t('編輯原文與譯文', 'Edit Paragraph')}</span>
                </button>
                {onDeleteParagraph && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMoreMenuOpen(false);
                      setConfirmingDelete(true);
                    }}
                    className="nav-row w-full flex items-center gap-2 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
                    style={{ color: 'var(--status-danger-fg)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('刪除此段', 'Delete Paragraph')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Delete Confirmation Bar (Theme-safe high contrast) */}
      {confirmingDelete && onDeleteParagraph && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mx-4 sm:mx-5 mb-2 px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            borderColor: 'var(--status-danger-border)',
            color: 'var(--status-danger-fg)',
          }}
        >
          <span className="text-[12px]">
            {t(
              `確定刪除 §${paragraph.index + 1}？（刪除後段落編號將自動重排並同步雲端）`,
              `Delete §${paragraph.index + 1}? Paragraph numbers will re-index automatically.`,
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setConfirmingDelete(false);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              {t('取消', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={(e) => void handleConfirmDelete(e)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold bg-red-600 hover:bg-red-500 text-white cursor-pointer disabled:opacity-50"
            >
              {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
              {deleting ? t('刪除中…', 'Deleting…') : t('確認刪除', 'Confirm Delete')}
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="px-4 sm:px-6 pb-4 sm:pb-5 pt-1">
        {editing ? (
          <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  原始頁碼（選填）
                </label>
                <input
                  type="text"
                  value={draftPageRange}
                  onChange={(e) => setDraftPageRange(e.target.value)}
                  placeholder="如：第 3 頁 或 pp. 65–66"
                  className="w-44 rounded-lg border px-2.5 py-1 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                按 Enter 換行將完整保留逐行排版
              </span>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  {editBilingual ? t('原文 (Source)', 'Source') : t('段落正文（單語原文，儲存時不會自動產生重複譯文）', 'Paragraph Text (Monolingual)')}
                </label>
                {!editBilingual && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTranslation('');
                      setEditBilingual(true);
                    }}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    {t('＋ 新增對照譯文', '+ Add Translation')}
                  </button>
                )}
              </div>
              <textarea
                value={draftSource}
                onChange={(e) => setDraftSource(e.target.value)}
                rows={editBilingual ? 5 : 8}
                className="w-full rounded-xl border p-3 text-sm leading-relaxed focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-source-stack)',
                }}
              />
            </div>
            {editBilingual && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    {t('繁體中文譯文 (Translation)', 'Translation')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTranslation(draftSource);
                      setEditBilingual(false);
                    }}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title={t('移除獨立譯文框，恢復為單語中文顯示', 'Remove separate translation box and return to monolingual mode')}
                  >
                    {t('合併為單語（移除譯文框）', 'Merge to Monolingual')}
                  </button>
                </div>
                <textarea
                  value={draftTranslation}
                  onChange={(e) => setDraftTranslation(e.target.value)}
                  rows={5}
                  className="w-full rounded-xl border p-3 text-sm leading-relaxed focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-zh-stack)',
                  }}
                />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label
                  className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <input
                    type="checkbox"
                    checked={syncCorpusOnEdit}
                    onChange={(e) => setSyncCorpusOnEdit(e.target.checked)}
                    className="accent-[#e7c98a]"
                  />
                  <span>若本段含錄文或萊比錫標註，同步更新全站語料庫並標記為「已審定 Verified」</span>
                </label>
                {onDeleteParagraph && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setConfirmingDelete(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] text-red-400 hover:bg-red-500/15 transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    刪除此段
                  </button>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                >
                  <X className="w-3.5 h-3.5" />
                  取消
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? '儲存中…' : '儲存並全站同步'}
                </button>
              </div>
            </div>
          </div>
        ) : isGloss ? (
          <MarkdownRenderer content={paragraph.source} />
        ) : layout === 'split' && hasDistinctTranslation ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-7">
            <div className="min-w-0">
              {paragraph.source ? (
                isHeading ? (
                  <div
                    className={`${headingSizeClass} leading-snug`}
                    style={{ fontFamily: 'var(--font-source-stack)', color: 'var(--text-primary)' }}
                  >
                  <MarkdownRenderer
                    content={paragraph.source}
                    knownNoteIds={knownNoteIds}
                    activeNoteId={activeNoteId}
                    onFootnoteClick={onFootnoteClick}
                  />
                </div>
              ) : (
                <MarkdownRenderer
                  content={paragraph.source}
                  className="reader-source-text"
                  knownNoteIds={knownNoteIds}
                  activeNoteId={activeNoteId}
                  onFootnoteClick={onFootnoteClick}
                />
              )
            ) : (
              <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                （無對應原文）
              </span>
            )}
          </div>
          <div
            className="min-w-0 lg:border-l lg:pl-6"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {paragraph.translation ? (
              isHeading ? (
                <div
                  className={`${headingSizeClass} leading-snug`}
                  style={{ fontFamily: 'var(--font-zh-stack)', color: 'var(--text-primary)' }}
                >
                  <MarkdownRenderer
                    content={paragraph.translation}
                    knownNoteIds={knownNoteIds}
                    activeNoteId={activeNoteId}
                    onFootnoteClick={onFootnoteClick}
                  />
                </div>
              ) : (
                <MarkdownRenderer
                  content={paragraph.translation}
                  className="reader-zh-text"
                  knownNoteIds={knownNoteIds}
                  activeNoteId={activeNoteId}
                  onFootnoteClick={onFootnoteClick}
                />
              )
            ) : (
              <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                （尚無譯文）
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Vertical alternating (Default), Source Only, Translation Only, or Native Chinese Single-Text */
        <div className="space-y-3">
          {(layout !== 'translation' || !hasDistinctTranslation) && paragraph.source && (
            <div>
              {isHeading ? (
                <div
                  className={`${headingSizeClass} leading-snug`}
                  style={{ fontFamily: 'var(--font-source-stack)', color: 'var(--text-primary)' }}
                >
                  <MarkdownRenderer
                    content={paragraph.source}
                    knownNoteIds={knownNoteIds}
                    activeNoteId={activeNoteId}
                    onFootnoteClick={onFootnoteClick}
                  />
                </div>
              ) : (
                <MarkdownRenderer
                  content={paragraph.source}
                  className="reader-source-text"
                  knownNoteIds={knownNoteIds}
                  activeNoteId={activeNoteId}
                  onFootnoteClick={onFootnoteClick}
                />
              )}
            </div>
          )}

          {layout !== 'source' && hasDistinctTranslation && paragraph.translation && (
            <div
              className={
                layout === 'vertical' && paragraph.source
                  ? isHeading
                    ? 'pt-1.5'
                    : 'rounded-xl px-4 py-3 border-l-2'
                  : ''
              }
              style={
                layout === 'vertical' && paragraph.source && !isHeading
                  ? {
                      backgroundColor: 'var(--bg-translation)',
                      borderLeftColor: 'var(--accent)',
                    }
                  : undefined
              }
            >
              {isHeading ? (
                <div
                  className={
                    paragraph.headingLevel === 1
                      ? 'text-xl font-semibold leading-snug'
                      : 'text-lg font-medium leading-snug'
                  }
                  style={{ fontFamily: 'var(--font-zh-stack)', color: 'var(--accent)' }}
                >
                  <MarkdownRenderer
                    content={paragraph.translation}
                    knownNoteIds={knownNoteIds}
                    activeNoteId={activeNoteId}
                    onFootnoteClick={onFootnoteClick}
                  />
                </div>
              ) : (
                <MarkdownRenderer
                  content={paragraph.translation}
                  className="reader-zh-text"
                  knownNoteIds={knownNoteIds}
                  activeNoteId={activeNoteId}
                  onFootnoteClick={onFootnoteClick}
                />
              )}
              </div>
            )}
          </div>
        )}

        {/* Live Phonetic Transcription → HMST Wylie Restoration Strip */}
        {phoneticHits.length > 0 && !editing && (
          <div
            className="mt-2.5 px-3 py-2 rounded-xl border flex flex-wrap items-center gap-1.5 text-[11px]"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="inline-flex items-center gap-1 font-medium mr-1"
              style={{ color: 'var(--accent)' }}
              title="依本文附錄音寫對照表即時還原 HMST 藏文威利轉寫（點擊任一詞條可複製 Markdown）"
            >
              <Languages className="w-3 h-3" />
              <span>{t('音寫還原 (HMST)：', 'Phonetic → HMST:')}</span>
            </span>
            {phoneticHits.map(({ entry, hmstMarkdown, isItalic }) => {
              const copied = copiedHmstKey === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(hmstMarkdown);
                    setCopiedHmstKey(entry.id);
                    setTimeout(() => setCopiedHmstKey((k) => (k === entry.id ? null : k)), 1400);
                  }}
                  className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                  title={`點擊複製 HMST 格式：${hmstMarkdown}${entry.note ? `（${entry.note}）` : ''}`}
                >
                  <span style={{ color: 'var(--text-muted)' }}>{entry.phonetic}</span>
                  <span style={{ color: 'var(--text-muted)' }}>→</span>
                  <span
                    className={isItalic ? 'italic' : ''}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {entry.wylie}
                  </span>
                  {copied ? (
                    <Check className="w-2.5 h-2.5" style={{ color: 'var(--status-verified-fg)' }} />
                  ) : (
                    <Copy className="w-2.5 h-2.5 opacity-40" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Full-site Corpus Sync Confirmation Toast */}
        {corpusSyncToast && (
          <div
            className="mt-2.5 px-3 py-1.5 rounded-lg text-[11px] flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--status-verified-bg)',
              color: 'var(--status-verified-fg)',
            }}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{corpusSyncToast}</span>
          </div>
        )}

        {/* Inline Saved Leipzig Interlinear Gloss */}
        {hasSavedGloss && !editing && (
          <div className="mt-3.5 space-y-1.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--accent)' }}>
                  <Languages className="w-3 h-3" />
                  <span>本段萊比錫標註（修正後自動連動語料庫與知識庫）</span>
                </span>
                {paragraph.glossVerified && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium"
                    style={{
                      backgroundColor: 'var(--status-verified-bg)',
                      color: 'var(--status-verified-fg)',
                    }}
                    title="此段標註已人工審定並寫入全站黃金語料庫與術語知識庫，往後自動標註會優先套用"
                  >
                    <Check className="w-2.5 h-2.5" />
                    <span>已審定 Verified</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {onSaveGlossEdit && !editingGloss && (
                  <button
                    type="button"
                    onClick={handleOpenGlossEdit}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full hover:opacity-85 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    title="直接修改本段萊比錫標註（儲存後自動同步更新全站語料庫、詞素索引與術語知識庫，並升為已審定 Verified）"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                    <span>編輯 Gloss</span>
                  </button>
                )}
                {onSaveGlossEdit && !editingGloss && !paragraph.glossVerified && (
                  <button
                    type="button"
                    disabled={verifyingGloss}
                    onClick={() => void handleQuickVerifyGloss()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full hover:opacity-85 cursor-pointer disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--status-verified-bg)',
                      color: 'var(--status-verified-fg)',
                    }}
                    title="確認無誤並直接標記為「已審定 Verified」，同步寫入黃金語料庫與術語知識庫"
                  >
                    <Check className="w-2.5 h-2.5" />
                    <span>{verifyingGloss ? '審定中…' : '標記為已審定'}</span>
                  </button>
                )}
                {!paragraph.glossVerified && (
                  <button
                    type="button"
                    disabled={savingToCorpus}
                    onClick={() => void handleSaveGlossToCorpus()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full hover:opacity-85 cursor-pointer disabled:opacity-40"
                    style={{
                      backgroundColor: savedToCorpus ? 'rgba(52, 211, 153, 0.16)' : 'var(--bg-subtle)',
                      color: savedToCorpus ? 'var(--emerald)' : 'var(--accent)',
                    }}
                    title="以「未校對 Draft」狀態暫存進待校清單，人工審定前不會回流 Prompt 與模型訓練"
                  >
                    {savedToCorpus ? (
                      <Check className="w-2.5 h-2.5" />
                    ) : (
                      <Database className="w-2.5 h-2.5" />
                    )}
                    <span>{savedToCorpus ? '已存待校草稿' : '存入語料庫 (待校)'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={glossing}
                  onClick={() => void onGenerateParagraphGloss(paragraph.id, undefined, true)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full hover:opacity-80 cursor-pointer disabled:opacity-40"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                  title="重新用 Gemini 生成萊比錫標註"
                >
                  <RefreshCw className={`w-2.5 h-2.5 ${glossing ? 'animate-spin' : ''}`} />
                  <span>重標</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onClearParagraphGloss(paragraph.id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full hover:opacity-80 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                  title="移除此段萊比錫標註"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                  <span>清除</span>
                </button>
              </div>
            </div>

            {editingGloss ? (
              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'rgba(231, 201, 138, 0.38)',
                }}
              >
                <textarea
                  rows={8}
                  value={draftGloss}
                  onChange={(e) => setDraftGloss(e.target.value)}
                  className="w-full rounded-lg border p-2.5 text-xs font-mono leading-relaxed focus:outline-none script-safe"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <input
                      type="checkbox"
                      checked={syncCorpusOnGlossEdit}
                      onChange={(e) => setSyncCorpusOnGlossEdit(e.target.checked)}
                      className="accent-[#e7c98a]"
                    />
                    <span>同步更新全站語料庫、詞素索引、辭書例句與術語知識庫（自動標記為「已審定 Verified」）</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingGloss(false)}
                      className="px-3 py-1 rounded-lg border text-xs cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={savingGlossEdit}
                      onClick={() => void handleSaveGlossEdit()}
                      className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingGlossEdit ? '同步中…' : '儲存並連動全站'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <MarkdownRenderer content={effectiveGlossMarkdown} />
            )}
          </div>
        )}

        {/* Inline Personal Study Note Display or Editor */}
        {editingNote ? (
          <div
            className="mt-3.5 rounded-xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'rgba(231, 201, 138, 0.38)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--accent)' }}>
                <StickyNote className="w-3.5 h-3.5" />
                我的段落筆記 · §{paragraph.index + 1}（支援 Markdown / 梵藏西夏，自動納入知識庫）
              </span>
            </div>
            <textarea
              autoFocus
              rows={3}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="記下您的讀書心得、對勘備註、詞源線索或論文引用想法…"
              className="w-full rounded-xl border p-2.5 text-xs sm:text-sm leading-relaxed focus:outline-none script-safe"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                <div
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border flex-1 max-w-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Tag className="w-3 h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={draftTags}
                    onChange={(e) => setDraftTags(e.target.value)}
                    placeholder="標籤（逗號隔開，如：中觀, 詞源, 待查）"
                    className="w-full bg-transparent text-[11px] focus:outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </div>
                <label
                  className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <input
                    type="checkbox"
                    checked={alsoBookmark}
                    onChange={(e) => setAlsoBookmark(e.target.checked)}
                    className="accent-[#fbbf24]"
                  />
                  <span>同時打上重點書籤</span>
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingNote(false)}
                  className="px-3 py-1 rounded-full border text-xs cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={() => void handleSaveNote()}
                  className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingNote ? '儲存中…' : '儲存筆記'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : hasUserNote ? (
          <div
            onClick={handleOpenNoteEditor}
            className="mt-3.5 rounded-xl border px-3.5 py-2.5 cursor-pointer transition hover:opacity-95 space-y-1.5"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'rgba(231, 201, 138, 0.28)',
            }}
            title="點擊編輯此段手寫筆記"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--accent)' }}>
                <StickyNote className="w-3.5 h-3.5" />
                我的筆記
              </span>
              {paragraph.tags && paragraph.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {paragraph.tags.map((t) => (
                    <span
                      key={t}
                      className="px-1.5 py-0.5 rounded-full text-[10px]"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--accent)',
                      }}
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
              <MarkdownRenderer content={paragraph.userNote || ''} />
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}
