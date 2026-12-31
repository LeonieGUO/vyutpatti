import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Sparkles, X } from 'lucide-react';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import {
  loadTangutBuddhistLexicon,
  type TangutBuddhistStore,
} from '../utils/tangutBuddhistLexicon';
import { loadTangutVerbDict, type TangutVerbStore } from '../utils/tangutVerbDict';
import { loadTangutWords, type TangutWordTuple } from './StaticRadicalLookupPanel';

export function StaticDictLinkedCards({
  headword,
  onSelectQuery,
  onOpenBuddhist,
  onOpenVerbs,
}: {
  headword: string;
  onSelectQuery: (q: string) => void;
  onOpenBuddhist?: (q: string) => void;
  onOpenVerbs?: (q: string) => void;
}) {
  const { t } = useI18n();
  const [words, setWords] = useState<TangutWordTuple[] | null>(null);
  const [verbStore, setVerbStore] = useState<TangutVerbStore | null>(null);
  const [buddhistStore, setBuddhistStore] = useState<TangutBuddhistStore | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([loadTangutWords(), loadTangutVerbDict(), loadTangutBuddhistLexicon()])
      .then(([w, v, b]) => {
        if (!alive) return;
        setWords(w);
        setVerbStore(v);
        setBuddhistStore(b);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const linkedVerbs = useMemo(() => {
    if (!verbStore || !headword) return [];
    return verbStore.entries.filter((e) => e.a === headword || e.b === headword || (headword.length > 1 && headword.includes(e.a))).slice(0, 4);
  }, [verbStore, headword]);

  const linkedBuddhist = useMemo(() => {
    if (!buddhistStore || !headword) return [];
    return buddhistStore.entries.filter((e) => e.t === headword || e.t.includes(headword)).slice(0, 5);
  }, [buddhistStore, headword]);

  const linkedCompounds = useMemo(() => {
    if (!words || !headword) return [];
    return words.filter((w) => w[0] !== headword && w[0].includes(headword)).slice(0, 16);
  }, [words, headword]);

  if (!linkedVerbs.length && !linkedBuddhist.length && !linkedCompounds.length) return null;

  return (
    <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
      {/* Sticky quick-anchor pills */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span style={{ color: 'var(--text-muted)' }}>{t('詞條聯動導覽：', 'Linked Sections:')}</span>
        {linkedVerbs.length > 0 && (
          <a href="#lex-anchor-verbs" className="px-2 py-0.5 rounded border no-underline" style={{ borderColor: 'var(--border-hairline)', color: '#c084fc' }}>
            {t(`動詞 (${linkedVerbs.length})`, `Verbs (${linkedVerbs.length})`)}
          </a>
        )}
        {linkedBuddhist.length > 0 && (
          <a href="#lex-anchor-buddhist" className="px-2 py-0.5 rounded border no-underline" style={{ borderColor: 'var(--border-hairline)', color: '#f59e0b' }}>
            {t(`佛教詞彙 (${linkedBuddhist.length})`, `Buddhist (${linkedBuddhist.length})`)}
          </a>
        )}
        {linkedCompounds.length > 0 && (
          <a href="#lex-anchor-compounds" className="px-2 py-0.5 rounded border no-underline" style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}>
            {t(`相關複詞 (${linkedCompounds.length})`, `Compounds (${linkedCompounds.length})`)}
          </a>
        )}
      </div>

      {linkedVerbs.length > 0 && (
        <div id="lex-anchor-verbs" className="rounded-xl p-3 border space-y-1.5 text-xs" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1" style={{ color: '#c084fc' }}>
              <Sparkles className="w-3.5 h-3.5" />
              {t('西夏語動詞檢索 Verbinator 聯動', 'Linked Tangut Verbinator')}
            </span>
            {onOpenVerbs && (
              <button
                type="button"
                onClick={() => onOpenVerbs(headword)}
                className="text-[11px] bg-transparent border-0 cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {t('在動詞庫開啟 →', 'Open in Verbinator →')}
              </button>
            )}
          </div>
          {linkedVerbs.map((v, idx) => (
            <div key={`${v.a}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base script-safe font-semibold">{v.a}{v.b ? ` / ${v.b}` : ''}</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>{v.gxA}{v.gxB ? ` / ${v.gxB}` : ''}</span>
                <span className="px-1.5 py-0.5 rounded text-[10px]" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
                  {v.tr} · {v.vol} · {v.frame}
                </span>
                <span style={{ color: 'var(--text-primary)' }}>{v.zh}</span>
              </div>
              <TangutSpeakButton text={v.a} reading={v.gxA} compact />
            </div>
          ))}
        </div>
      )}

      {linkedBuddhist.length > 0 && (
        <div id="lex-anchor-buddhist" className="rounded-xl p-3 border space-y-1.5 text-xs" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold" style={{ color: '#f59e0b' }}>
              {t('《西夏語佛教詞彙庫》聯動', 'Linked Tangut Buddhist Lexicon')}
            </span>
            {onOpenBuddhist && (
              <button
                type="button"
                onClick={() => onOpenBuddhist(headword)}
                className="text-[11px] bg-transparent border-0 cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {t('在佛教詞彙庫開啟 →', 'Open in Buddhist Lexicon →')}
              </button>
            )}
          </div>
          {linkedBuddhist.map((b, idx) => (
            <div key={`${b.t}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectQuery(b.t)}
                    className="text-base script-safe font-semibold bg-transparent border-0 p-0 cursor-pointer"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {b.t}
                  </button>
                  <span style={{ color: 'var(--accent)' }}>{b.zh}</span>
                  {b.skt && <span className="italic" style={{ color: 'var(--text-secondary)' }}>Skt. {b.skt}</span>}
                  {b.tib && <span className="script-safe" style={{ color: 'var(--text-secondary)' }}>Tib. {b.tib}</span>}
                </div>
              </div>
              <TangutSpeakButton text={b.t} reading={b.gx} compact />
            </div>
          ))}
        </div>
      )}

      {linkedCompounds.length > 0 && (
        <div id="lex-anchor-compounds" className="space-y-1.5">
          <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            {t(`含「${headword}」之相關複音詞（tangut_words · ${linkedCompounds.length} 條）`, `Related Compounds (${linkedCompounds.length})`)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {linkedCompounds.map(([word, gx, , en, cn], idx) => (
              <button
                key={`${word}-${idx}`}
                type="button"
                onClick={() => onSelectQuery(word)}
                className="inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                title={`${gx} — ${cn || en}`}
              >
                <span className="text-sm script-safe font-medium" style={{ color: 'var(--text-primary)' }}>{word}</span>
                <span className="max-w-[110px] truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>{cn || en}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function StaticMiniImePopover({
  onInsert,
  onClose,
}: {
  onInsert: (glyph: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [input, setInput] = useState('');
  const [chars, setChars] = useState<Array<[string, string, string, string, string, string, string, string, string]> | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch(webdataUrl('tangut_chars.json'))
      .then((r) => r.json())
      .then((d) => {
        if (alive) setChars(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const hits = useMemo(() => {
    if (!chars) return [];
    const q = input.trim().toLowerCase();
    if (!q) return chars.slice(0, 18);
    return chars
      .filter((r) => r[1].includes(q) || r[2].startsWith(q) || r[3].toLowerCase().includes(q) || r[8].includes(q) || r[7].toLowerCase().includes(q))
      .slice(0, 24);
  }, [chars, input]);

  return (
    <div className="rounded-xl p-3 border space-y-2" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-accent)' }}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
          <Keyboard className="w-3.5 h-3.5" />
          {t('內嵌快查輸入法（四角／擬音／釋義 → 點字插入檢索）', 'Inline Mini-IME (Four-Corner / Reading / Gloss)')}
        </span>
        <button type="button" onClick={onClose} className="p-0.5 bg-transparent border-0 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={t('輸入四角號碼（如 1010）、擬音（tja）或漢義（佛）…', 'Type Four-Corner, reading, or gloss…')}
        className="w-full rounded-lg px-2.5 py-1.5 text-xs border focus:outline-none"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
      />
      <div className="flex flex-wrap gap-1">
        {hits.map((r) => (
          <button
            key={`${r[0]}-${r[1]}`}
            type="button"
            onClick={() => onInsert(r[0])}
            className="inline-flex items-baseline gap-1 px-2 py-1 rounded border text-xs cursor-pointer"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
            title={`${r[3]} · ${r[8] || r[7]}`}
          >
            <span className="text-base script-safe" style={{ color: 'var(--text-primary)' }}>{r[0]}</span>
            <span className="text-[10px] font-mono" style={{ color: 'var(--accent)' }}>{r[3] || r[2]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
