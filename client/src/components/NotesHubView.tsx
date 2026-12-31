import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Check,
  Copy,
  Database,
  Download,
  Loader2,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  createStandaloneNote,
  deleteStandaloneNote,
  fetchNotesHub,
  getNotesHubExportUrl,
  updateParagraph,
  updateStandaloneNote,
} from '../api';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import type { NotesHubResponse, ParagraphNoteSummary, StandaloneNote } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface NotesHubViewProps {
  syncRevision?: number;
  onJumpToParagraph: (docId: string, paragraphId: string) => void;
  onOpenKnowledgeBase: () => void;
  onNotesChanged: () => void;
}

type HubFilter = 'all' | 'user' | 'standalone' | 'bookmarks' | 'gemini';

export function NotesHubView({
  syncRevision = 0,
  onJumpToParagraph,
  onOpenKnowledgeBase,
  onNotesChanged,
}: NotesHubViewProps) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const [data, setData] = useState<NotesHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<HubFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Create / Edit Standalone Note
  const [creating, setCreating] = useState(false);
  const [editingStandaloneId, setEditingStandaloneId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftTags, setDraftTags] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline edit paragraph note directly inside Notes Hub
  const [editingParaKey, setEditingParaKey] = useState<string | null>(null);
  const [paraNoteDraft, setParaNoteDraft] = useState('');
  const [paraTagsDraft, setParaTagsDraft] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetchNotesHub();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [syncRevision]);

  const allTags = useMemo(() => {
    if (!data) return [];
    const counts = new Map<string, number>();
    for (const sn of data.standaloneNotes) {
      for (const tag of sn.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    for (const pn of data.paragraphNotes) {
      for (const tag of pn.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return Array.from(counts.entries()).toSorted((a, b) => b[1] - a[1]);
  }, [data]);

  const parseTags = (raw: string) =>
    raw
      .split(/[,，\s#]+/)
      .map((tag) => tag.trim())
      .filter(Boolean);

  const handleSaveStandalone = async () => {
    if (!draftTitle.trim() && !draftContent.trim()) return;
    setSaving(true);
    try {
      if (editingStandaloneId) {
        await updateStandaloneNote(editingStandaloneId, {
          title: draftTitle.trim() || '未命名研讀筆記',
          content: draftContent,
          tags: parseTags(draftTags),
        });
      } else {
        await createStandaloneNote({
          title: draftTitle.trim() || '未命名研讀筆記',
          content: draftContent,
          tags: parseTags(draftTags),
        });
      }
      setCreating(false);
      setEditingStandaloneId(null);
      setDraftTitle('');
      setDraftContent('');
      setDraftTags('');
      await load();
      onNotesChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleEditStandalone = (note: StandaloneNote) => {
    setEditingStandaloneId(note.id);
    setCreating(true);
    setDraftTitle(note.title);
    setDraftContent(note.content);
    setDraftTags(note.tags.join(', '));
  };

  const handleDeleteStandalone = async (note: StandaloneNote) => {
    if (
      !(await confirm({
        title: t('刪除獨立筆記', 'Delete Standalone Note'),
        message: t(`確定要刪除獨立筆記《${note.title}》嗎？`, `Delete standalone note "${note.title}"?`),
        confirmLabel: t('刪除', 'Delete'),
      }))
    ) {
      return;
    }
    await deleteStandaloneNote(note.id);
    await load();
    onNotesChanged();
  };

  const handleSaveParaNote = async (item: ParagraphNoteSummary) => {
    setSaving(true);
    try {
      await updateParagraph(item.docId, item.paragraphId, {
        userNote: paraNoteDraft.trim(),
        tags: parseTags(paraTagsDraft),
      });
      setEditingParaKey(null);
      await load();
      onNotesChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBookmark = async (item: ParagraphNoteSummary) => {
    await updateParagraph(item.docId, item.paragraphId, {
      bookmarked: !item.bookmarked,
    });
    await load();
    onNotesChanged();
  };

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const qLower = query.trim().toLowerCase();

  const filteredStandalone = useMemo(() => {
    if (!data) return [];
    if (filter !== 'all' && filter !== 'standalone') return [];
    return data.standaloneNotes.filter((n) => {
      if (selectedTag && !n.tags.includes(selectedTag)) return false;
      if (qLower) {
        return (
          n.title.toLowerCase().includes(qLower) ||
          n.content.toLowerCase().includes(qLower) ||
          n.tags.some((tag) => tag.toLowerCase().includes(qLower))
        );
      }
      return true;
    });
  }, [data, filter, selectedTag, qLower]);

  const filteredParagraphNotes = useMemo(() => {
    if (!data) return [];
    if (filter === 'standalone') return [];
    return data.paragraphNotes.filter((p) => {
      if (filter === 'user' && !p.userNote.trim()) return false;
      if (filter === 'bookmarks' && !p.bookmarked) return false;
      if (filter === 'gemini' && p.geminiReplyCount === 0) return false;
      if (selectedTag && !p.tags.includes(selectedTag)) return false;
      if (qLower) {
        return (
          p.docTitle.toLowerCase().includes(qLower) ||
          p.userNote.toLowerCase().includes(qLower) ||
          p.source.toLowerCase().includes(qLower) ||
          p.translation.toLowerCase().includes(qLower) ||
          p.tags.some((tag) => tag.toLowerCase().includes(qLower))
        );
      }
      return true;
    });
  }, [data, filter, selectedTag, qLower]);

  return (
    <div className="max-w-[960px] mx-auto space-y-5 pb-20">
      {/* Header Card */}
      <div
        className="glass-panel rounded-2xl border p-5 sm:p-6 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent)' }}>
              <StickyNote className="w-4 h-4" />
              <span>{t('我的筆記與書籤資料夾 · 同步納入可溯源知識庫', 'Personal Notes & Bookmarks Hub · Indexed in Knowledge Base')}</span>
            </div>
            <h1
              className="text-2xl sm:text-3xl font-semibold m-0 vyutpatti-hero-title"
              style={{ fontFamily: 'var(--font-editorial)' }}
            >
              {t('研讀筆記與書籤集', 'Study Notes & Bookmarks')}
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed m-0 max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
              {t(
                '集中存放您在各篇論文中打下的重點書籤、手寫段落筆記與獨立研究心得。所有筆記會自動參與全書庫全文檢索、跨文獻溯源問答與 Google 雲端語義索引。',
                'Centralized folder for paragraph bookmarks, handwritten annotations, and standalone research notes—automatically indexed for library search and cross-document Knowledge Base synthesis.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingStandaloneId(null);
                setDraftTitle('');
                setDraftContent('');
                setDraftTags('');
                setCreating((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('新建獨立筆記', 'New Note')}</span>
            </button>
            <button
              type="button"
              onClick={onOpenKnowledgeBase}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'rgba(231, 201, 138, 0.3)',
                color: 'var(--accent)',
              }}
            >
              <Database className="w-3.5 h-3.5" />
              <span>用知識庫綜合提問</span>
            </button>
            <a
              href={getNotesHubExportUrl()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-medium no-underline hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>匯出全部筆記 .md</span>
            </a>
          </div>
        </div>
      </div>

      {/* Create / Edit Standalone Note Composer */}
      {creating && (
        <div
          className="glass-panel rounded-2xl border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--accent)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold m-0" style={{ color: 'var(--accent)' }}>
              {editingStandaloneId ? '編輯獨立研讀筆記' : '新建獨立研讀筆記'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditingStandaloneId(null);
              }}
              className="p-1 rounded hover:opacity-75 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            autoFocus
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="筆記標題（例：月稱與清辨對 pratītyasamutpāda 詞源釋義對比）"
            className="w-full rounded-xl border px-3.5 py-2 text-sm font-medium focus:outline-none script-safe"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
          <textarea
            rows={6}
            value={draftContent}
            onChange={(e) => setDraftContent(e.target.value)}
            placeholder="支援完整 Markdown、```gloss 區塊、梵文 IAST、藏文 Unicode 與西夏文…"
            className="w-full rounded-xl border p-3.5 text-sm leading-relaxed focus:outline-none script-safe"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border flex-1 max-w-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <Tag className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={draftTags}
                onChange={(e) => setDraftTags(e.target.value)}
                placeholder="標籤（逗號隔開，如：中觀, HMST, 藏譯對勘）"
                className="w-full bg-transparent text-xs focus:outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setEditingStandaloneId(null);
                }}
                className="px-4 py-1.5 rounded-full border text-xs cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveStandalone()}
                className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? '儲存中…' : '儲存並同步至知識庫'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap items-center p-1 rounded-full border text-xs gap-1"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                { id: 'all', label: `全部 (${data?.counts.total || 0})` },
                { id: 'user', label: `手寫段落筆記 (${data?.counts.userNotes || 0})` },
                { id: 'standalone', label: `獨立筆記 (${data?.counts.standalone || 0})` },
                { id: 'bookmarks', label: `書籤重點 ★ (${data?.counts.bookmarks || 0})` },
                { id: 'gemini', label: `Gemini 助教筆記 (${data?.counts.geminiNotes || 0})` },
              ] as const
            ).map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className="px-3 py-1 rounded-full font-medium transition cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--cta-bg)' : 'transparent',
                    color: active ? 'var(--cta-fg)' : 'var(--text-muted)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border min-w-[220px]"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋筆記內容、標籤或出處…"
              className="flex-1 bg-transparent text-xs focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
        </div>

        {/* Tag Filter Pills */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span style={{ color: 'var(--text-muted)' }}>標籤篩選：</span>
            {selectedTag && (
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className="px-2 py-0.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
              >
                清除篩選 ×
              </button>
            )}
            {allTags.map(([tag, count]) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(active ? null : tag)}
                  className="px-2.5 py-0.5 rounded-full border cursor-pointer transition"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? '#09090b' : 'var(--accent)',
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  #{tag} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Content Lists */}
      {loading ? (
        <div
          className="glass-panel rounded-2xl border p-12 flex items-center justify-center gap-2 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>正在彙整您的筆記與書籤…</span>
        </div>
      ) : filteredStandalone.length === 0 && filteredParagraphNotes.length === 0 ? (
        <div
          className="glass-panel rounded-2xl border p-10 text-center space-y-2.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <StickyNote className="w-8 h-8 mx-auto opacity-45" style={{ color: 'var(--accent)' }} />
          <p className="text-sm m-0" style={{ color: 'var(--text-secondary)' }}>
            目前沒有符合條件的筆記或書籤。
          </p>
          <p className="text-xs m-0" style={{ color: 'var(--text-muted)' }}>
            在閱讀任一篇論文時，點段落右上角的 <strong>「記筆記」</strong> 或 <strong>「書籤」</strong>，或點上方 <strong>「+ 新建獨立筆記」</strong>，所有內容都會自動收錄於此並納入知識庫！
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Standalone Notes */}
          {filteredStandalone.map((note) => (
            <article
              key={note.id}
              className="glass-panel rounded-2xl border p-4 sm:p-5 space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'rgba(231, 201, 138, 0.28)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className="px-2 py-0.5 rounded-full font-medium"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      獨立研讀筆記
                    </span>
                    {note.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-full text-[10px]"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent)' }}
                      >
                        #{tag}
                      </span>
                    ))}
                    <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {new Date(note.updatedAt).toLocaleDateString('zh-Hant')}
                    </span>
                  </div>
                  <h3 className="text-base font-bold m-0 script-safe" style={{ color: 'var(--text-primary)' }}>
                    {note.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(note.id, `# ${note.title}\n\n${note.content}`)}
                    className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="複製筆記 Markdown"
                  >
                    {copiedKey === note.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEditStandalone(note)}
                    className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                    title="編輯此筆記"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteStandalone(note)}
                    className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="刪除此筆記"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                <MarkdownRenderer content={note.content} />
              </div>
            </article>
          ))}

          {/* Paragraph Notes & Bookmarks */}
          {filteredParagraphNotes.map((item) => {
            const pKey = `${item.docId}:${item.paragraphId}`;
            const isEditing = editingParaKey === pKey;

            return (
              <article
                key={pKey}
                className="glass-panel rounded-2xl border p-4 sm:p-5 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: item.bookmarked
                    ? 'rgba(251, 191, 36, 0.32)'
                    : 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className="font-mono px-1.5 py-0.5 rounded font-semibold"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
                      >
                        §{item.paragraphIndex + 1}
                      </span>
                      {item.bookmarked && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium"
                          style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
                        >
                          <Bookmark className="w-3 h-3" fill="currentColor" />
                          書籤重點
                        </span>
                      )}
                      {item.geminiReplyCount > 0 && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                        >
                          <MessageSquareText className="w-3 h-3" />
                          Gemini {item.geminiReplyCount} 則
                        </span>
                      )}
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full text-[10px]"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <div
                      className="text-xs font-semibold truncate script-safe"
                      style={{ color: 'var(--accent)' }}
                      title={item.docTitle}
                    >
                      {item.docTitle}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleBookmark(item)}
                      className="p-1.5 rounded-full border hover:opacity-85 cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: item.bookmarked ? 'var(--gold)' : 'var(--text-muted)',
                      }}
                      title={item.bookmarked ? '取消書籤' : '加入書籤'}
                    >
                      <Bookmark className="w-3.5 h-3.5" fill={item.bookmarked ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingParaKey(isEditing ? null : pKey);
                        setParaNoteDraft(item.userNote);
                        setParaTagsDraft(item.tags.join(', '));
                      }}
                      className="p-1.5 rounded-full border hover:opacity-85 cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
                      title="編輯此段手寫筆記"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToParagraph(item.docId, item.paragraphId)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>跳轉至 §{item.paragraphIndex + 1}</span>
                    </button>
                  </div>
                </div>

                {/* Source & Translation Quote */}
                <div
                  className="rounded-xl px-3.5 py-2.5 border-l-2 space-y-1 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderLeftColor: 'var(--border-strong)',
                  }}
                >
                  {item.source && (
                    <p className="m-0 line-clamp-2 script-safe" style={{ color: 'var(--text-primary)' }}>
                      {item.source}
                    </p>
                  )}
                  {item.translation && (
                    <p className="m-0 line-clamp-2 script-safe" style={{ color: 'var(--text-secondary)' }}>
                      {item.translation}
                    </p>
                  )}
                </div>

                {/* Personal Note Content or Inline Editor */}
                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      value={paraNoteDraft}
                      onChange={(e) => setParaNoteDraft(e.target.value)}
                      className="w-full rounded-xl border p-2.5 text-xs sm:text-sm focus:outline-none script-safe"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--accent)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={paraTagsDraft}
                        onChange={(e) => setParaTagsDraft(e.target.value)}
                        placeholder="標籤（逗號分隔）"
                        className="rounded-full border px-3 py-1 text-xs focus:outline-none"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingParaKey(null)}
                          className="px-3 py-1 rounded-full border text-xs cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveParaNote(item)}
                          className="px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                        >
                          儲存筆記
                        </button>
                      </div>
                    </div>
                  </div>
                ) : item.userNote.trim() ? (
                  <div
                    className="rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'rgba(231, 201, 138, 0.28)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <MarkdownRenderer content={item.userNote} />
                  </div>
                ) : item.geminiPreview ? (
                  <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    <strong>Gemini 筆記摘錄：</strong>
                    {item.geminiPreview}…
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
