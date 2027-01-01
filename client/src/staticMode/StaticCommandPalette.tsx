import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Command, Search, X } from 'lucide-react';
import { useI18n } from '../i18n';
import type { LexiconModeId } from './StaticLexiconWorkspace';
import type { StaticTabId } from './StaticOverviewPanel';

export interface CommandPaletteAction {
  id: string;
  zh: string;
  en: string;
  hint: string;
  run: () => void;
}

export function StaticCommandPalette({
  open,
  onClose,
  onOpenTab,
  onOpenLexMode,
  onQuickLookup,
}: {
  open: boolean;
  onClose: () => void;
  onOpenTab: (tab: StaticTabId) => void;
  onOpenLexMode: (mode: LexiconModeId) => void;
  onQuickLookup: (query: string) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    requestAnimationFrame(() => inputRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const actions = useMemo<CommandPaletteAction[]>(
    () => [
      { id: 'overview', zh: '首頁總覽工作台', en: 'Home Portal Overview', hint: 'View', run: () => onOpenTab('overview') },
      { id: 'lex-general', zh: '西夏語字詞檢索 · 綜合辭書', en: 'Tangut Lexicon · General Lookup', hint: 'Lexicon', run: () => onOpenLexMode('general') },
      { id: 'lex-buddhist', zh: '《西夏語佛教詞彙庫》 (1,937)', en: 'Tangut Buddhist Lexicon (1,937)', hint: 'Lexicon', run: () => onOpenLexMode('buddhist') },
      { id: 'lex-verbs', zh: '西夏語動詞檢索 Verbinator (837)', en: 'Tangut Verbinator (837)', hint: 'Lexicon', run: () => onOpenLexMode('verbs') },
      { id: 'lex-wenhai', zh: '《文海》刻本查字與韻部', en: 'Wenhai Woodblock Lookup', hint: 'Lexicon', run: () => onOpenLexMode('wenhai') },
      { id: 'lex-chains', zh: '《數位文海》反切系聯圖譜', en: 'Wenhai Fanqie Chains', hint: 'Lexicon', run: () => onOpenLexMode('chains') },
      { id: 'lex-rhymes', zh: '西夏語 105 韻圖', en: 'Tangut 105-Rhyme Chart', hint: 'Lexicon', run: () => onOpenLexMode('rhymes') },
      { id: 'lex-draw', zh: '手寫查字 v2 (WebWorker)', en: 'Tangut Handwriting Lookup v2', hint: 'Lexicon', run: () => onOpenLexMode('draw') },
      { id: 'lex-radical', zh: '742 方位構件查字', en: '742 Positional Radicals Lookup', hint: 'Lexicon', run: () => onOpenLexMode('radical') },
      { id: 'lex-similar', zh: '形近易混字檢索', en: 'Visually Similar Glyphs', hint: 'Lexicon', run: () => onOpenLexMode('similar') },
      { id: 'lex-chinese', zh: '漢義反查（含 19,850 複詞）', en: 'Chinese/English Reverse Lookup', hint: 'Lexicon', run: () => onOpenLexMode('chinese') },
      { id: 'classics', zh: '西夏古籍豎排與〈居庸關〉四語對勘', en: 'Vertical Classics & Juyongguan Corpus', hint: 'Corpus', run: () => onOpenTab('classics') },
      { id: 'syntax', zh: 'UD 依存句法與 Grew-match (UD_Tangut-MiCA 503)', en: 'UD Syntax & Grew-match (503 trees)', hint: 'UD', run: () => onOpenTab('syntax') },
      { id: 'catalog', zh: '存世西夏文獻目錄（11 大編目 28,045 條）', en: 'Extant Tangut Catalogs (28,045)', hint: 'Catalog', run: () => onOpenTab('catalog') },
      { id: 'ime', zh: '西夏文在線輸入法（河崎西夏倉頡）', en: 'Online Tangut IME (Cangjie)', hint: 'Tool', run: () => onOpenTab('ime') },
      { id: 'converter', zh: '西夏語字體雙向轉碼器', en: 'Tangut Font Converter', hint: 'Tool', run: () => onOpenTab('converter') },
      { id: 'reader', zh: '雙語學術閱讀器（Ma 2025 JAOS）', en: 'Bilingual Paper Reader (Ma 2025)', hint: 'Reader', run: () => onOpenTab('reader') },
      { id: 'collation', zh: '圖版對校工作台（本機安裝說明）', en: 'Plate Collation Workbench (Desktop)', hint: 'Desktop', run: () => onOpenTab('collation') },
    ],
    [onOpenTab, onOpenLexMode],
  );

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return actions;
    return actions.filter((a) => `${a.zh} ${a.en} ${a.hint} ${a.id}`.toLowerCase().includes(q));
  }, [actions, q]);

  if (!open) return null;

  const exec = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('全局指令與快速跳轉面板', 'Global Command Palette')}
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.58)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border overflow-hidden"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-accent)', boxShadow: 'var(--shadow-card)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3.5 py-2.5 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (filtered.length > 0 && !/[\u{17000}-\u{18AFF}]/u.test(query)) {
                  exec(filtered[0].run);
                } else if (query.trim()) {
                  exec(() => onQuickLookup(query.trim()));
                }
              }
            }}
            placeholder={t('跳轉任一工作台／詞典模式，或直接輸入西夏字、擬音、釋義檢索…', 'Jump to any workspace/mode, or type a Tangut glyph, reading, or gloss…')}
            className="flex-1 bg-transparent border-0 text-sm focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <button type="button" onClick={onClose} className="p-1 bg-transparent border-0 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {query.trim() && (
            <button
              type="button"
              onClick={() => exec(() => onQuickLookup(query.trim()))}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs cursor-pointer border"
              style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
            >
              <span className="script-safe">
                {t(`直接在綜合詞典檢索：「${query.trim()}」`, `Search in General Lexicon: "${query.trim()}"`)}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => exec(item.run)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs cursor-pointer border border-transparent hover:border-[var(--border-hairline)]"
              style={{ backgroundColor: 'transparent', color: 'var(--text-primary)' }}
            >
              <span>{t(item.zh, item.en)}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                {item.hint}
              </span>
            </button>
          ))}
        </div>

        <div className="px-3.5 py-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
          <span className="inline-flex items-center gap-1">
            <Command className="w-3 h-3" />
            <span>⌘K / Ctrl+K</span>
          </span>
          <span>{t('Enter 確認 · Esc 關閉', 'Enter to open · Esc to close')}</span>
        </div>
      </div>
    </div>
  );
}
