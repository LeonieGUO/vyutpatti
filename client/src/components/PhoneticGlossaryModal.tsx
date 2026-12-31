import { useEffect } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  Check,
  Languages,
  Loader2,
  Plus,
  ScanSearch,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  applyPhoneticGlossaryApi,
  extractPhoneticGlossaryApi,
  savePhoneticGlossaryApi,
} from '../api';
import { useModalEscape } from '../hooks/useModalEscape';
import type {
  DocumentRecord,
  PhoneticGlossaryCategory,
  PhoneticGlossaryEntry,
} from '../types';

interface PhoneticGlossaryModalProps {
  open: boolean;
  document: DocumentRecord;
  defaultModel?: string;
  onClose: () => void;
  onDocumentUpdated: (doc: DocumentRecord) => void;
}

const CATEGORY_LABELS: Record<
  PhoneticGlossaryCategory,
  { label: string; hint: string; badgeColor: string }
> = {
  proper_noun: {
    label: '專名（正體連字）',
    hint: '如 mKhan-po dBang-phyug-bsod-nams、rNying-ma、Sa-skya',
    badgeColor: '#e7c98a',
  },
  title: {
    label: '書名（斜體首基字大寫）',
    hint: '如 g.Ya’ sel、bKa’ ’gyur',
    badgeColor: '#93c5fd',
  },
  term: {
    label: '術語／引文（全小寫斜體）',
    hint: '如 bla ma、snang sog gong gsum zhes pa ma gtogs',
    badgeColor: '#a7f3d0',
  },
};

function normalizeApostrophe(s: string): string {
  return s.replace(/['‘ʼ`´]/g, '’').trim();
}

export function PhoneticGlossaryModal({
  open,
  document: doc,
  defaultModel = 'gemini-4-hydrogen',
  onClose,
  onDocumentUpdated,
}: PhoneticGlossaryModalProps) {
  const [st, setters] = useFieldState(() => ({
    entries: (doc.phoneticGlossary || []) as PhoneticGlossaryEntry[],
    newPhonetic: '', newWylie: '', newCategory: 'proper_noun' as PhoneticGlossaryCategory,
    newNote: '', filterText: '', scanning: false, aiExtracting: false, applying: false,
    saving: false, statusMsg: '', errorMsg: '', dirty: false,
  }));
  const { entries, newPhonetic, newWylie, newCategory, newNote, filterText, scanning, aiExtracting, applying, saving, statusMsg, errorMsg, dirty } = st;
  const { setEntries, setNewPhonetic, setNewWylie, setNewCategory, setNewNote, setFilterText, setScanning, setAiExtracting, setApplying, setSaving, setStatusMsg, setErrorMsg, setDirty } = setters;

  useEffect(() => {
    if (open) {
      setEntries(doc.phoneticGlossary || []);
      setDirty(false);
      setStatusMsg('');
      setErrorMsg('');
    }
  }, [open, doc.id, doc.phoneticGlossary, setDirty, setEntries, setErrorMsg, setStatusMsg]);

  useModalEscape(open, onClose);

  if (!open) return null;

  const handleExtract = async (useAi: boolean) => {
    setErrorMsg('');
    setStatusMsg('');
    if (useAi) setAiExtracting(true);
    else setScanning(true);
    try {
      const res = await extractPhoneticGlossaryApi(doc.id, {
        useAi,
        model: defaultModel,
        merge: true,
      });
      setEntries(res.document.phoneticGlossary || []);
      setDirty(false);
      onDocumentUpdated(res.document);
      setStatusMsg(
        res.extractedCount > 0
          ? `✓ ${useAi ? 'AI 深度擷取' : '0 Token 附錄掃描'}完成：新識別 ${res.extractedCount} 筆，目前共 ${res.totalCount} 條音寫↔Wylie 對照。`
          : `已完成${useAi ? ' AI ' : ' 0 Token '}掃描，未發現新的對照表條目（可嘗試「AI 深度擷取附錄」或於下方手動新增）。`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '附錄音寫表擷取失敗。');
    } finally {
      setScanning(false);
      setAiExtracting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await savePhoneticGlossaryApi(doc.id, entries);
      setEntries(res.document.phoneticGlossary || []);
      setDirty(false);
      onDocumentUpdated(res.document);
      setStatusMsg(`✓ 已儲存 ${res.totalCount} 條對照表（已依 HMST 規則正規化彎撇號 ’ 與正／斜體分類）。`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '儲存對照表失敗。');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyToTranslations = async () => {
    setApplying(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      // Save unsaved edits first so apply uses the latest glossary
      if (dirty) {
        const saved = await savePhoneticGlossaryApi(doc.id, entries);
        onDocumentUpdated(saved.document);
        setDirty(false);
      }
      const res = await applyPhoneticGlossaryApi(doc.id);
      onDocumentUpdated(res.document);
      setStatusMsg(
        res.annotatedParagraphs > 0
          ? `✓ 0 Token 全篇譯文補註完成：共更新 ${res.annotatedParagraphs} 個段落、還原 ${res.annotatedMatches} 處 HMST 威利轉寫（重複執行不會疊加）。`
          : '全篇譯文中所有已匹配之音寫均已包含對應 HMST 威利轉寫，無需重複補註。',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '全篇譯文補註失敗。');
    } finally {
      setApplying(false);
    }
  };

  const handleAddRow = () => {
    const p = newPhonetic.trim();
    const w = normalizeApostrophe(newWylie);
    if (!p || !w) return;
    const item: PhoneticGlossaryEntry = {
      id: `pg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      phonetic: p,
      wylie: newCategory === 'term' ? w.toLowerCase() : w,
      category: newCategory,
      note: newNote.trim() || undefined,
    };
    setEntries((prev) => [item, ...prev]);
    setNewPhonetic('');
    setNewWylie('');
    setNewNote('');
    setDirty(true);
  };

  const handleUpdateRow = (id: string, patch: Partial<PhoneticGlossaryEntry>) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    setDirty(true);
  };

  const handleDeleteRow = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setDirty(true);
  };

  const filtered = filterText.trim()
    ? entries.filter((e) => {
        const q = filterText.toLowerCase();
        return (
          e.phonetic.toLowerCase().includes(q) ||
          e.wylie.toLowerCase().includes(q) ||
          (e.note || '').toLowerCase().includes(q)
        );
      })
    : entries;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.72)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'rgba(18, 18, 22, 0.96)',
          borderColor: 'rgba(255, 255, 255, 0.1)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: 'rgba(255, 255, 255, 0.08)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm sm:text-base font-semibold truncate">
                附錄藏語音寫 ↔ HMST 威利轉寫對照表
              </h2>
              <span
                className="text-[11px] font-mono px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'rgba(255,255,255,0.08)', color: 'var(--text-secondary)' }}
              >
                {entries.length} 條
              </span>
            </div>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
              自動識別附錄音寫表或行內對照，於閱讀器即時還原藏文原詞（嚴格遵守 HMST：專名正體連字、書名斜體首基字大寫、術語全小寫斜體）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            borderColor: 'rgba(255, 255, 255, 0.06)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanning || aiExtracting}
              onClick={() => void handleExtract(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition hover:bg-white/10 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                color: 'var(--text-primary)',
              }}
              title="純本機正則演算法，0 Token 掃描附錄表格、Glossary 與行內 Phonetic (Wylie) 定義"
            >
              {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanSearch className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
              <span>0 Token 掃描附錄</span>
            </button>

            <button
              type="button"
              disabled={scanning || aiExtracting}
              onClick={() => void handleExtract(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition hover:bg-white/10 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                color: 'var(--text-primary)',
              }}
              title="若附錄格式不規則，由 Gemini 輕量模型深度萃取並自動轉為 HMST 正字法"
            >
              {aiExtracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
              <span>AI 深度擷取附錄</span>
            </button>

            <button
              type="button"
              disabled={applying || entries.length === 0}
              onClick={() => void handleApplyToTranslations()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition hover:opacity-90 cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: 'rgba(231, 201, 138, 0.14)',
                color: 'var(--accent)',
              }}
              title="不消耗任何 Token，將對照表中的 HMST 原詞直接補註進本文已翻譯好的每段譯文中"
            >
              {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              <span>一鍵寫入全篇譯文 (0 Token)</span>
            </button>
          </div>

          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="篩選音寫或 Wylie…"
            className="px-3 py-1.5 rounded-lg text-xs border focus:outline-none w-44"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.04)',
              borderColor: 'rgba(255, 255, 255, 0.08)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        {(statusMsg || errorMsg) && (
          <div className="px-5 pt-2.5">
            {statusMsg && (
              <div
                className="text-xs px-3 py-2 rounded-lg"
                style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: '#6ee7b7' }}
              >
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div
                className="text-xs px-3 py-2 rounded-lg"
                style={{ backgroundColor: 'rgba(248, 113, 113, 0.14)', color: '#fca5a5' }}
              >
                {errorMsg}
              </div>
            )}
          </div>
        )}

        {/* Quick Add Form */}
        <div
          className="px-5 py-3 border-b"
          style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <input
              type="text"
              value={newPhonetic}
              onChange={(e) => setNewPhonetic(e.target.value)}
              placeholder="論文音寫，如 Khenpo Wangchuk Sönam"
              className="sm:col-span-3 px-2.5 py-1.5 rounded-lg text-xs border focus:outline-none"
              style={{
                backgroundColor: 'rgba(255,255,255,0.04)',
                borderColor: 'rgba(255,255,255,0.08)',
                color: 'var(--text-primary)',
              }}
            />
            <input
              type="text"
              value={newWylie}
              onChange={(e) => setNewWylie(e.target.value)}
              placeholder="HMST Wylie，如 mKhan-po dBang-phyug-bsod-nams"
              className="sm:col-span-4 px-2.5 py-1.5 rounded-lg text-xs border focus:outline-none font-mono"
              style={{
                backgroundColor: 'rgba(255,255,255,0.04)',
                borderColor: 'rgba(255,255,255,0.08)',
                color: 'var(--text-primary)',
              }}
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as PhoneticGlossaryCategory)}
              className="sm:col-span-3 px-2 py-1.5 rounded-lg text-xs border focus:outline-none"
              style={{
                backgroundColor: 'rgba(24, 24, 28, 0.96)',
                borderColor: 'rgba(255,255,255,0.08)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="proper_noun">專名（正體連字）</option>
              <option value="title">書名（斜體首基字大寫）</option>
              <option value="term">術語／引文（全小寫斜體）</option>
            </select>
            <button
              type="button"
              onClick={handleAddRow}
              disabled={!newPhonetic.trim() || !newWylie.trim()}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增</span>
            </button>
          </div>
          <div className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            HMST 範例：專名正體 <span className="text-zinc-200">mKhan-po dBang-phyug-bsod-nams</span>、<span className="text-zinc-200">rNying-ma</span>、<span className="text-zinc-200">Sa-skya</span> · 書名斜體 <em className="text-zinc-200">g.Ya’ sel</em> · 術語／引文斜體 <em className="text-zinc-200">bla ma</em>、<em className="text-zinc-200">snang sog gong gsum zhes pa ma gtogs</em>
          </div>
        </div>

        {/* Entries List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs space-y-2" style={{ color: 'var(--text-muted)' }}>
              <p>尚無附錄音寫 ↔ Wylie 對照條目。</p>
              <p>點擊上方「0 Token 掃描附錄」即可自動偵測論文附錄表格與行內括號對照，或在上方手動新增。</p>
            </div>
          ) : (
            filtered.map((item) => {
              const isItalic = item.category !== 'proper_noun';
              const meta = CATEGORY_LABELS[item.category] || CATEGORY_LABELS.term;
              return (
                <div
                  key={item.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center px-3 py-2 rounded-lg transition hover:bg-white/[0.04]"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.02)' }}
                >
                  <input
                    type="text"
                    value={item.phonetic}
                    onChange={(e) => handleUpdateRow(item.id, { phonetic: e.target.value })}
                    className="sm:col-span-3 bg-transparent text-xs px-1.5 py-1 rounded border border-transparent focus:border-white/15 focus:outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={item.wylie}
                    onChange={(e) => handleUpdateRow(item.id, { wylie: e.target.value })}
                    className={`sm:col-span-4 bg-transparent text-xs px-1.5 py-1 rounded border border-transparent focus:border-white/15 focus:outline-none ${isItalic ? 'italic' : ''}`}
                    style={{ color: meta.badgeColor }}
                  />
                  <select
                    value={item.category}
                    onChange={(e) =>
                      handleUpdateRow(item.id, {
                        category: e.target.value as PhoneticGlossaryCategory,
                      })
                    }
                    className="sm:col-span-3 text-[11px] px-2 py-1 rounded border focus:outline-none"
                    style={{
                      backgroundColor: 'rgba(24, 24, 28, 0.9)',
                      borderColor: 'rgba(255, 255, 255, 0.08)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <option value="proper_noun">專名（正體）</option>
                    <option value="title">書名（斜體）</option>
                    <option value="term">術語（小寫斜體）</option>
                  </select>
                  <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                    <span
                      className={`text-[11px] truncate max-w-[110px] ${isItalic ? 'italic' : ''}`}
                      style={{ color: 'var(--text-muted)' }}
                      title={`HMST 顯示預覽：${item.wylie}`}
                    >
                      {item.wylie}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(item.id)}
                      className="p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-300 cursor-pointer"
                      title="刪除此對照條目"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between px-5 py-3 border-t text-xs"
          style={{
            borderColor: 'rgba(255, 255, 255, 0.08)',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
          }}
        >
          <span style={{ color: 'var(--text-muted)' }}>
            提示：後續對此文獻執行 AI 翻譯時，亦會自動帶入此對照表於譯文中標註 HMST 原詞。
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              關閉
            </button>
            <button
              type="button"
              disabled={saving || !dirty}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-medium cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{saving ? '儲存中…' : '儲存對照表'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
