import { useMemo, useReducer } from 'react';
import { Check, Pencil, Plus, Star, Tag, Trash2, X } from 'lucide-react';
import { useModalEscape } from '../hooks/useModalEscape';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import { TAG_COLORS, getTagStyle, type DocumentSummary, type TagRecord } from '../types';

interface TagManagerModalProps {
  open: boolean;
  tags: TagRecord[];
  documents: DocumentSummary[];
  onClose: () => void;
  onCreateTag: (payload: { name: string; starred?: boolean; color?: string }) => Promise<void>;
  onUpdateTag: (id: string, patch: { name?: string; starred?: boolean; color?: string }) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
}

const COLOR_KEYS = Object.keys(TAG_COLORS);

interface TagModalState {
  newName: string;
  newColor: string;
  newStarred: boolean;
  creating: boolean;
  editingId: string | null;
  editDraftName: string;
  editDraftColor: string;
}

const INITIAL_TAG_MODAL_STATE: TagModalState = {
  newName: '',
  newColor: 'gold',
  newStarred: true,
  creating: false,
  editingId: null,
  editDraftName: '',
  editDraftColor: 'gold',
};

function tagModalReducer(state: TagModalState, patch: Partial<TagModalState>): TagModalState {
  return { ...state, ...patch };
}

export function TagManagerModal({
  open,
  tags,
  documents,
  onClose,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
}: TagManagerModalProps) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const [st, patch] = useReducer(tagModalReducer, INITIAL_TAG_MODAL_STATE);

  useModalEscape(open, onClose, st.editingId !== null);

  const docCountByTag = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      for (const tag of d.tags || []) {
        map.set(tag, (map.get(tag) || 0) + 1);
      }
    }
    return map;
  }, [documents]);

  if (!open) return null;

  const handleCreate = async () => {
    const trimmed = st.newName.replace(/^#+/, '').trim();
    if (!trimmed || st.creating) return;
    patch({ creating: true });
    try {
      await onCreateTag({ name: trimmed, starred: st.newStarred, color: st.newColor });
      patch({ newName: '' });
    } finally {
      patch({ creating: false });
    }
  };

  const startEdit = (tag: TagRecord) =>
    patch({ editingId: tag.id, editDraftName: tag.name, editDraftColor: tag.color || 'gold' });

  const commitEdit = async (id: string) => {
    const trimmed = st.editDraftName.replace(/^#+/, '').trim();
    if (!trimmed) {
      patch({ editingId: null });
      return;
    }
    await onUpdateTag(id, { name: trimmed, color: st.editDraftColor });
    patch({ editingId: null });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-2xl border overflow-hidden"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-float)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold m-0" style={{ color: 'var(--text-primary)' }}>
                {t('我的學術標籤庫', 'Research Tag Library')}
              </h2>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '自由新增、收藏（★ 置頂）、改色與重命名專屬研究標籤；重命名將自動同步至所有文獻',
                  'Create, star (★ pin), color-code, and rename research tags; renames sync automatically across all documents',
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className="px-5 py-3.5 border-b space-y-2.5 shrink-0"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={st.newName}
              onChange={(e) => patch({ newName: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreate();
              }}
              placeholder={t(
                '輸入新標籤（如：西夏佛教、藏地聲明學、嘉絨語語言學…）',
                'New tag name (e.g., Tangut Buddhism, Tibetan Grammar, rGyalrong…)',
              )}
              className="flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            <button
              type="button"
              disabled={!st.newName.trim() || st.creating}
              onClick={() => void handleCreate()}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-45 shrink-0"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('新增標籤', 'Add Tag')}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span style={{ color: 'var(--text-muted)' }}>{t('標籤色調：', 'Color:')}</span>
              {COLOR_KEYS.map((key) => {
                const colorStyle = TAG_COLORS[key];
                const selected = st.newColor === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => patch({ newColor: key })}
                    className="px-2 py-0.5 rounded-full border text-[10.5px] cursor-pointer transition"
                    style={{
                      backgroundColor: colorStyle.bg,
                      borderColor: selected ? colorStyle.text : colorStyle.border,
                      color: colorStyle.text,
                      boxShadow: selected ? `0 0 0 1px ${colorStyle.text}` : undefined,
                    }}
                  >
                    {colorStyle.label}
                  </button>
                );
              })}
            </div>
            <label
              className="inline-flex items-center gap-1.5 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <input
                type="checkbox"
                checked={st.newStarred}
                onChange={(e) => patch({ newStarred: e.target.checked })}
                className="accent-[#e7c98a]"
              />
              <span>{t('加入收藏（★ 置頂）', 'Star (★ pin to top)')}</span>
            </label>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-2">
          {tags.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {t('尚無自訂標籤，請在上方新增您的研究領域標籤。', 'No custom tags yet. Add a research tag above.')}
            </div>
          ) : (
            tags.map((tag) => {
              const colorStyle = getTagStyle(tag.color);
              const count = docCountByTag.get(tag.name) || 0;
              const isEditing = st.editingId === tag.id;
              return (
                <div
                  key={tag.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  {isEditing ? (
                    <div className="flex-1 flex flex-wrap items-center gap-2 min-w-0">
                      <input
                        type="text"
                        autoFocus
                        value={st.editDraftName}
                        onChange={(e) => patch({ editDraftName: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitEdit(tag.id);
                          if (e.key === 'Escape') patch({ editingId: null });
                        }}
                        className="flex-1 min-w-[140px] rounded-lg border px-2.5 py-1 text-xs focus:outline-none"
                        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--accent)', color: 'var(--text-primary)' }}
                      />
                      <div className="flex items-center gap-1">
                        {COLOR_KEYS.map((ck) => {
                          const cs = TAG_COLORS[ck];
                          return (
                            <button
                              key={ck}
                              type="button"
                              onClick={() => patch({ editDraftColor: ck })}
                              className="w-4 h-4 rounded-full border cursor-pointer"
                              style={{
                                backgroundColor: cs.text,
                                borderColor: st.editDraftColor === ck ? '#ffffff' : 'transparent',
                                opacity: st.editDraftColor === ck ? 1 : 0.45,
                              }}
                              title={cs.label}
                            />
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => void commitEdit(tag.id)}
                        className="p-1 rounded-md cursor-pointer"
                        style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => patch({ editingId: null })}
                        className="p-1 rounded-md cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => void onUpdateTag(tag.id, { starred: !tag.starred })}
                          className="p-1 rounded hover:opacity-80 cursor-pointer shrink-0"
                          style={{ color: tag.starred ? 'var(--gold)' : 'var(--text-muted)' }}
                          title={tag.starred ? t('取消收藏置頂', 'Unpin tag') : t('收藏此標籤（置頂顯示）', 'Pin tag to top')}
                        >
                          <Star className="w-3.5 h-3.5" fill={tag.starred ? 'currentColor' : 'none'} />
                        </button>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-medium border truncate"
                          style={{ backgroundColor: colorStyle.bg, borderColor: colorStyle.border, color: colorStyle.text }}
                        >
                          #{tag.name}
                        </span>
                        <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                          {t(`${count} 篇`, `${count} doc${count === 1 ? '' : 's'}`)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(tag)}
                          className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                          title={t('重命名或更改色調', 'Rename or change color')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const msg =
                              count > 0
                                ? t(
                                    `標籤「#${tag.name}」目前套用於 ${count} 篇文獻，確定要刪除並一併從文獻移除嗎？`,
                                    `Tag "#${tag.name}" is currently applied to ${count} document(s). Delete it and remove it from them?`,
                                  )
                                : t(`確定要刪除標籤「#${tag.name}」嗎？`, `Delete tag "#${tag.name}"?`);
                            if (await confirm({ title: t('刪除標籤', 'Delete Tag'), message: msg, confirmLabel: t('刪除', 'Delete') })) {
                              void onDeleteTag(tag.id);
                            }
                          }}
                          className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                          title={t('刪除此標籤', 'Delete tag')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
