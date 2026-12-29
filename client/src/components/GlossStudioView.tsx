import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BookPlus,
  Check,
  Copy,
  Database,
  Download,
  FileText,
  FileUp,
  GitCompareArrows,
  Languages,
  Loader2,
  ScanText,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  fetchGlossCapabilities,
  importMarkdownDocument,
  runTangutDualCollateApi,
  runVakbodOcrApi,
  saveGlossToCorpusApi,
  streamLeipzigGlossApi,
  translitWithVakbodApi,
} from '../api';
import { useI18n } from '../i18n';
import type {
  AppSettings,
  DocumentRecord,
  DualCollateResult,
  GlossCapabilities,
  GlossLang,
  LeipzigGlossResult,
  TangutOcrEngineMode,
} from '../types';
import { resolveViewModelOptions } from '../utils/aiProviderModels';
import { parseGlossContent, toAlignedPlainText, toLatexExpex, toTypstLeipzig } from './GlossBlock';
import { MarkdownRenderer } from './MarkdownRenderer';
import { TangutOcrCollationModal } from './TangutOcrCollationModal';

interface GlossStudioViewProps {
  settings: AppSettings;
  initialLang?: GlossLang;
  initialText?: string;
  presetMode?: 'tangut' | 'other';
  onOpenSettings: () => void;
  onImportedDoc: (doc: DocumentRecord) => Promise<void>;
}

const LANG_OPTIONS: Array<{ id: GlossLang; label: string; ocrHint: string }> = [
  { id: 'auto', label: '自動偵測', ocrHint: 'DharmaMitra 自動 OCR' },
  { id: 'tibetan', label: '古典藏語', ocrHint: 'MITRA BDRC 藏文 OCR' },
  { id: 'sanskrit', label: '梵語天城文', ocrHint: 'MITRA Surya 梵文 OCR' },
  { id: 'tangut', label: '西夏語', ocrHint: 'Vyutpatti v4.0 × tangut-mixocr 雙引擎機器校勘' },
];

const GLOSS_MODELS = [
  { id: 'gemini-4-neon', label: 'Gemini API · Gemini 4 Neon（優先主力）' },
  { id: 'gemini-4-hydrogen', label: 'Gemini API · Gemini 4 Hydrogen（快速輕量）' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini API · Gemini 3.5 Flash-Lite（極致省 Token）' },
  { id: 'agy:gemini-4-neon-low', label: 'Antigravity · Gemini 4 Neon Low（$0 API 費）' },
  { id: 'agy:gemini-4-neon-medium', label: 'Antigravity · Gemini 4 Neon Medium（$0 API 費）' },
];

export function GlossStudioView({
  settings,
  initialLang,
  initialText,
  presetMode,
  onOpenSettings,
  onImportedDoc,
}: GlossStudioViewProps) {
  const { t } = useI18n();
  const [caps, setCaps] = useState<GlossCapabilities | null>(null);
  const [lang, setLang] = useState<GlossLang>(
    initialLang || (presetMode === 'tangut' ? 'tangut' : 'auto'),
  );
  const baseModels = settings.localTangutGlosserEnabled
    ? [
        ...GLOSS_MODELS,
        { id: 'local:tangut-mlx', label: '本地西夏語 MLX 模型（$0 · 離線）' },
      ]
    : GLOSS_MODELS;
  const modelConfig = resolveViewModelOptions(settings, baseModels, 'agy:gemini-4-neon-low');
  const modelOptionIdsKey = modelConfig.options.map((o) => o.id).join('|');
  const [model, setModel] = useState<string>(modelConfig.defaultModel);

  useEffect(() => {
    const validIds = new Set(modelOptionIdsKey.split('|'));
    setModel((prev) => (validIds.has(prev) ? prev : modelConfig.defaultModel));
  }, [modelConfig.providerId, modelConfig.defaultModel, modelOptionIdsKey]);

  useEffect(() => {
    if (initialLang) setLang(initialLang);
    else if (presetMode === 'tangut') setLang('tangut');
    else if (presetMode === 'other') setLang('auto');
  }, [initialLang, presetMode]);
  const [includeSyntaxNote, setIncludeSyntaxNote] = useState(false);
  const [startNum, setStartNum] = useState(1);

  const [inputText, setInputText] = useState(initialText || '');

  useEffect(() => {
    if (initialText && initialText.trim()) {
      setInputText(initialText);
    }
  }, [initialText]);
  const [translitPreview, setTranslitPreview] = useState('');
  const [tangutOcrMode, setTangutOcrMode] = useState<TangutOcrEngineMode>('dual');
  const [collationData, setCollationData] = useState<DualCollateResult | null>(null);
  const [collationSourceName, setCollationSourceName] = useState('');
  const [collationOpen, setCollationOpen] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState('');
  const [translitRunning, setTranslitRunning] = useState(false);

  const [glossing, setGlossing] = useState(false);
  const [glossStatus, setGlossStatus] = useState('');
  const [streamPreview, setStreamPreview] = useState('');
  const [result, setResult] = useState<LeipzigGlossResult | null>(null);
  const [error, setError] = useState('');
  const [copiedAll, setCopiedAll] = useState<'obsidian' | 'latex' | 'typst' | 'txt' | null>(null);
  const [savingToLib, setSavingToLib] = useState(false);
  const [savingToCorpus, setSavingToCorpus] = useState(false);
  const [savedToCorpus, setSavedToCorpus] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Instant zero-token live preview when user pastes an existing ```gloss or \gla/\glc block
  const instantGlossMarkdown = (() => {
    const trimmed = inputText.trim();
    if (!trimmed || !/\\gla\b/.test(trimmed) || !/\\glc\b/.test(trimmed)) return '';
    return trimmed.includes('```gloss') ? trimmed : `\`\`\`gloss\n${trimmed}\n\`\`\``;
  })();

  useEffect(() => {
    void fetchGlossCapabilities()
      .then(setCaps)
      .catch(() => {});
  }, []);

  const handleOcrFile = async (file: File) => {
    setError('');
    setOcrRunning(true);
    if (lang === 'tangut' && tangutOcrMode === 'dual') {
      setOcrStatus(`正在並行執行雙引擎機器校勘（Vyutpatti v4.0 × tangut-mixocr）辨識「${file.name}」…`);
      try {
        const res = await runTangutDualCollateApi(file, { mode: 'dual', direction: 'auto', script: 'tangut' });
        if (!res.lines.length) {
          setError('雙引擎 OCR 完成但未擷取到西夏文行，請確認圖片清晰度。');
          setOcrStatus('');
        } else {
          setCollationData(res);
          setCollationSourceName(file.name);
          setCollationOpen(true);
          setOcrStatus(
            `✓ ${res.engine} 完成：共 ${res.summary.totalChars} 字（共識 ${Math.round(res.summary.agreementRate * 100)}%，分歧 ${res.summary.diffChars} 字待校勘）`,
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '雙引擎西夏文機器校勘失敗。');
        setOcrStatus('');
      } finally {
        setOcrRunning(false);
      }
      return;
    }

    setOcrStatus(
      lang === 'tangut'
        ? `正在呼叫 ${tangutOcrMode === 'vyutpatti' ? 'Vyutpatti-Tangut-OCR v4.0' : 'tangut-mixocr'} 辨識「${file.name}」…`
        : `正在呼叫內建 DharmaMitra 純 OCR 辨識「${file.name}」（僅執行 OCR，不查詢詞典）…`,
    );
    try {
      const res = await runVakbodOcrApi(file, lang, tangutOcrMode);
      if (!res.text) {
        setError('OCR 完成但未擷取到文字，請確認圖片清晰度或切換語言模型。');
      } else {
        setInputText(res.text);
        setOcrStatus(
          `✓ ${res.engine} 完成` +
            (res.uncertainCount ? `（含 ${res.uncertainCount} 個待複查西夏字）` : ''),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '內建 OCR 執行失敗。');
      setOcrStatus('');
    } finally {
      setOcrRunning(false);
    }
  };

  const handleLocalTranslit = async () => {
    if (!inputText.trim()) return;
    setError('');
    setTranslitRunning(true);
    try {
      const res = await translitWithVakbodApi(inputText, lang);
      if (res.normalized) setInputText(res.normalized);
      setTranslitPreview(res.transliteration || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : '本機轉寫失敗。');
    } finally {
      setTranslitRunning(false);
    }
  };

  const handleRunGloss = async (forceRefresh = false) => {
    if (!inputText.trim() || glossing) return;
    setError('');
    setGlossing(true);
    setGlossStatus(forceRefresh ? '正在略過快取重新生成萊比錫標註…' : '正在啟動萊比錫串流標註…');
    setStreamPreview('');

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => {
      controller.abort();
      setError('請求超過 90 秒未回應，已自動中止；請檢查網路或嘗試縮短單次輸入段落。');
    }, 90_000);

    try {
      await streamLeipzigGlossApi(
        {
          text: inputText,
          lang,
          model,
          includeSyntaxNote,
          exampleStartNum: startNum,
          forceRefresh,
        },
        (eventName, data) => {
          const payload = data as Record<string, unknown>;
          if (eventName === 'status' && typeof payload.message === 'string') {
            setGlossStatus(payload.message);
          } else if (eventName === 'delta' && typeof payload.text === 'string') {
            setStreamPreview((prev) => prev + payload.text);
          } else if (eventName === 'done') {
            setResult(data as LeipzigGlossResult);
            setStreamPreview('');
            setGlossStatus('');
          } else if (eventName === 'error' && typeof payload.error === 'string') {
            setError(payload.error);
          }
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : '萊比錫標註失敗。');
      }
    } finally {
      window.clearTimeout(timeoutId);
      abortRef.current = null;
      setGlossing(false);
      setGlossStatus('');
    }
  };

  const handleAbortGloss = () => {
    abortRef.current?.abort();
    setGlossing(false);
    setGlossStatus('');
  };

  const extractAllGlossBlocks = (md: string): string[] => {
    const blocks: string[] = [];
    const re = /```gloss\s*\n([\s\S]*?)```/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(md)) !== null) {
      if (m[1]?.trim()) blocks.push(m[1].trim());
    }
    return blocks;
  };

  const handleCopyAll = async (format: 'obsidian' | 'latex' | 'typst' | 'txt') => {
    if (!result?.markdown) return;
    let text = result.markdown;
    if (format === 'latex') {
      const blocks = extractAllGlossBlocks(result.markdown);
      text = blocks.map((b) => toLatexExpex(parseGlossContent(b))).join('\n\n');
    } else if (format === 'typst') {
      const blocks = extractAllGlossBlocks(result.markdown);
      const header = '#import "@preview/leipzig-glossing:0.5.0": example\n\n';
      text = header + blocks.map((b) => toTypstLeipzig(parseGlossContent(b), false)).join('\n\n');
    } else if (format === 'txt') {
      const blocks = extractAllGlossBlocks(result.markdown);
      text = blocks.map((b) => toAlignedPlainText(parseGlossContent(b))).join('\n\n');
    }
    await navigator.clipboard.writeText(text);
    setCopiedAll(format);
    setTimeout(() => setCopiedAll(null), 1800);
  };

  const handleDownloadAlignedTxt = () => {
    if (!result?.markdown) return;
    const blocks = extractAllGlossBlocks(result.markdown);
    if (blocks.length === 0) return;
    const text = blocks.map((b) => toAlignedPlainText(parseGlossContent(b))).join('\n\n') + '\n';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leipzig_gloss_${lang}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveToCorpusDraft = async () => {
    if (!result?.markdown || savingToCorpus) return;
    setSavingToCorpus(true);
    try {
      await saveGlossToCorpusApi({
        markdown: result.markdown,
        sourceDoc: '工作台即時標註',
        lang:
          lang !== 'auto'
            ? lang
            : result.detectedScript.includes('tangut')
              ? 'tangut'
              : result.detectedScript.includes('tibetan')
                ? 'tibetan'
                : 'sanskrit',
        status: 'draft',
        engine: result.engineUsed,
      });
      setSavedToCorpus(true);
      setTimeout(() => setSavedToCorpus(false), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : '存入語料庫草稿失敗。');
    } finally {
      setSavingToCorpus(false);
    }
  };

  const handleSaveAsDocument = async () => {
    if (!result?.markdown || savingToLib) return;
    setSavingToLib(true);
    try {
      const firstEx = result.sentences[0]?.ex?.slice(0, 36) || '萊比錫逐詞標註';
      const doc = await importMarkdownDocument({
        markdown: result.markdown,
        title: `萊比錫標註：${firstEx}`,
        sourceLang: lang === 'auto' ? result.detectedScript : lang,
        domain: 'buddhist_philology',
        autoHmst: false,
      });
      await onImportedDoc(doc);
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯入書庫失敗。');
    } finally {
      setSavingToLib(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-20">
      {/* Header Banner */}
      <div
        className="glass-panel rounded-2xl border p-5 space-y-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Languages className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <h1 className="text-lg font-bold m-0" style={{ color: 'var(--text-primary)' }}>
                {presetMode === 'tangut'
                  ? t('西夏語自動萊比錫標注法 · Tangut Leipzig Gloss Studio', 'Automated Tangut Leipzig Gloss Studio')
                  : presetMode === 'other'
                    ? t('佛教語文學常用語言文字自動萊比錫標注法 · Sanskrit & Tibetan Gloss', 'Sanskrit & Classical Tibetan Leipzig Gloss Studio')
                    : t('萊比錫逐詞標註工作台 · Leipzig Gloss Studio', 'Leipzig Interlinear Gloss Studio')}
              </h1>
            </div>
            <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
              {presetMode === 'tangut' || lang === 'tangut'
                ? t(
                    '整合開源西夏原生大模型 Vyutpatti-Tangut-4B（+6,176 原生西夏字詞表）與本機零 Token MLX 引擎（tangut-glosser，注入 GX2024.11 擬音、韓／李辭書與 grammar_kb 規則），並支援 FlagRain 西夏文 OCR 與自動回退雲端模型。',
                    'Powered by open-source Vyutpatti-Tangut-4B (+6,176 native Tangut tokens) and the local zero-token MLX engine (tangut-glosser with offline GX2024.11, Han/Li lexicons & grammar_kb rules), plus FlagRain Tangut OCR and automatic cloud fallback.',
                  )
                : t(
                    '內建 Vyutpatti 語文學引擎：支援純 OCR 擷取（梵／藏 DharmaMitra OCR、西夏 FlagRain OCR，不呼叫 DharmaMitra 查詢 API）與本機零 Token 轉寫／西夏擬音庫，再由本機模型或雲端模型完成標準萊比錫語法標註。',
                    'Built-in Vyutpatti Philology Engine: pure OCR (DharmaMitra for Sanskrit/Tibetan, FlagRain ONNX for Tangut) + offline transliteration & GX2024.11 phonology, generating strict Leipzig glosses exportable to LaTeX, Obsidian & Typst.',
                  )}
            </p>
            {(presetMode === 'tangut' || lang === 'tangut') && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 mt-2 px-3 py-2 rounded-xl border text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>
                  {t(
                    '開源西夏原生基座與推理管線 Vyutpatti-Tangut-4B v2.0（Apache-2.0 · +6,176 西夏字 · V4 萊比錫 + 動詞/佛學詞庫 + 6 驗證器 GRPO · Tangut-Bench 43.73%）已上線，可量化為 MLX 4-bit 於本機推論。',
                    'Open-source Tangut-native LLM Vyutpatti-Tangut-4B v2.0 (Apache-2.0 · +6,176 Tangut tokens · V4 Leipzig + Verbinator/Buddhist Lexicon + 6-Verifier GRPO · 43.73% Tangut-Bench) is live and convertible to 4-bit MLX for local inference.',
                  )}
                </span>
                <a
                  href="https://github.com/LeonieGUO/vyutpatti-tangut"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono font-medium shrink-0 underline"
                  style={{ color: 'var(--accent)' }}
                >
                  LeonieGUO/vyutpatti-tangut ↗
                </a>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-medium"
              style={{
                backgroundColor: 'rgba(52, 211, 153, 0.1)',
                borderColor: 'rgba(52, 211, 153, 0.3)',
                color: 'var(--emerald)',
              }}
            >
              <Zap className="w-3 h-3" />
              <span>{t('極簡思維省 Token 模式', 'Eco-Token Mode')}</span>
            </span>
            {caps?.vakbodAvailable && (
              <span
                className="px-2.5 py-1 rounded-full border"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'rgba(231, 201, 138, 0.32)',
                  color: 'var(--accent)',
                }}
              >
                {t(
                  `✓ Vyutpatti 內建引擎就緒${caps.hasTangutLocalDb ? ' · 西夏 GX2024.11 離線庫' : ''}`,
                  `✓ Philology Engine Ready${caps.hasTangutLocalDb ? ' · Offline GX2024.11 DB' : ''}`,
                )}
              </span>
            )}
          </div>
        </div>

        {/* Language Selector + OCR Upload */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {LANG_OPTIONS.map((opt) => {
              const active = lang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLang(opt.id)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--cta-bg)',
                          borderColor: 'var(--cta-bg)',
                          color: 'var(--cta-fg)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                  title={opt.ocrHint}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lang === 'tangut' && (
              <div
                className="inline-flex items-center rounded-full border p-0.5 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
                title="選擇西夏文 OCR 執行模式：雙引擎校勘會同時執行 Vyutpatti v4.0 與 tangut-mixocr 並標示異同供人工裁決"
              >
                {(
                  [
                    { id: 'dual', label: '雙引擎校勘' },
                    { id: 'vyutpatti', label: 'Vyutpatti v4.0' },
                    { id: 'mixocr', label: 'tangut-mixocr' },
                  ] as Array<{ id: TangutOcrEngineMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTangutOcrMode(m.id)}
                    className="px-2.5 py-1 rounded-full font-medium cursor-pointer transition"
                    style={
                      tangutOcrMode === m.id
                        ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleOcrFile(file);
              }}
            />
            <button
              type="button"
              disabled={ocrRunning}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer hover:opacity-85 disabled:opacity-50 transition"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'rgba(231, 201, 138, 0.38)',
                color: 'var(--accent)',
              }}
              title="呼叫 Vyutpatti 內建純 OCR 擷取 PDF 或圖片中的梵文、藏文或西夏文"
            >
              {ocrRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : lang === 'tangut' && tangutOcrMode === 'dual' ? (
                <GitCompareArrows className="w-3.5 h-3.5" />
              ) : (
                <ScanText className="w-3.5 h-3.5" />
              )}
              <span>
                {ocrRunning
                  ? lang === 'tangut' && tangutOcrMode === 'dual'
                    ? '雙引擎機器校勘中…'
                    : '內建 OCR 辨識中…'
                  : lang === 'tangut' && tangutOcrMode === 'dual'
                    ? '上傳圖片 / PDF（雙引擎校勘）'
                    : '上傳圖片 / PDF（純 OCR）'}
              </span>
            </button>
          </div>
        </div>

        {ocrStatus && (
          <div
            className="text-xs px-3 py-1.5 rounded-xl border flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            <span>{ocrStatus}</span>
            {collationData && (
              <button
                type="button"
                onClick={() => setCollationOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'rgba(231, 201, 138, 0.45)',
                  color: 'var(--accent)',
                }}
              >
                <GitCompareArrows className="w-3 h-3" />
                <span>重新開啟校勘台</span>
              </button>
            )}
          </div>
        )}
      </div>

      <TangutOcrCollationModal
        open={collationOpen}
        sourceName={collationSourceName}
        data={collationData}
        onClose={() => setCollationOpen(false)}
        onConfirm={(finalText, stats) => {
          setInputText(finalText);
          setCollationOpen(false);
          setOcrStatus(
            `✓ 雙引擎機器校勘已定稿（共 ${stats.totalChars} 字，共識 ${stats.agreeChars} 字，已裁決 ${stats.resolvedDiffs} 處分歧` +
              (stats.savedFeedback ? `，並存 ${stats.savedFeedback} 行至本機私密校對集` : '') +
              '）',
          );
        }}
      />

      {/* Input & Controls Card */}
      <div
        className="glass-panel rounded-2xl border p-5 space-y-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types || []).includes('Files')) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDrop={(e) => {
          const file = e.dataTransfer?.files?.[0];
          if (file) {
            e.preventDefault();
            e.stopPropagation();
            void handleOcrFile(file);
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            輸入或校對原典文本（支援藏文 Unicode / Wylie、梵文天城文 / IAST、西夏文，或直接拖曳圖片至此處 OCR）
          </span>
          <button
            type="button"
            disabled={translitRunning || !inputText.trim()}
            onClick={() => void handleLocalTranslit()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer hover:opacity-85 disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title="呼叫內建本地轉寫規則：Wylie 自動轉無空格藏文 Unicode、天城文↔IAST、西夏文查詢離線 GX2024.11 擬音庫（完全 0 Token）"
          >
            {translitRunning ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <ArrowRightLeft className="w-3 h-3" style={{ color: 'var(--accent)' }} />
            )}
            <span>本機轉寫與正規化（0 Token）</span>
          </button>
        </div>

        <textarea
          rows={5}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="貼上藏文（如：རབ་ཏུ་བྱུང་བའི་ཆོས་ནི་བདུད་ཀྱི་འཁོར་མེད་པར་བྱེད་ཅིང་...）、Wylie、梵文天城體／IAST 或西夏文…"
          className="w-full rounded-xl border p-3.5 text-base leading-relaxed focus:outline-none script-safe resize-y"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        />

        {translitPreview && (
          <div
            className="rounded-xl border px-3.5 py-2 text-xs script-safe"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="font-semibold mr-2" style={{ color: 'var(--accent)' }}>
              本機轉寫參考：
            </span>
            {translitPreview}
          </div>
        )}

        {/* Controls Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-full px-3 py-1.5 text-xs border focus:outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {modelConfig.options.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <label
              className="inline-flex items-center gap-1.5 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>起始編號</span>
              <input
                type="number"
                min={1}
                value={startNum}
                onChange={(e) => setStartNum(Math.max(1, Number(e.target.value) || 1))}
                className="w-12 rounded-lg border px-1.5 py-0.5 text-center font-mono text-xs bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
            </label>

            <label
              className="inline-flex items-center gap-1.5 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              title="關閉可進一步節省輸出 Token"
            >
              <input
                type="checkbox"
                checked={includeSyntaxNote}
                onChange={(e) => setIncludeSyntaxNote(e.target.checked)}
                className="accent-[#e7c98a]"
              />
              <span>附簡要句法備註</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            {glossing && (
              <button
                type="button"
                onClick={handleAbortGloss}
                className="ghost-btn px-3 py-2 text-xs font-medium cursor-pointer"
              >
                停止
              </button>
            )}
            <button
              type="button"
              disabled={glossing || !inputText.trim()}
              onClick={() => void handleRunGloss()}
              className="soft-cta inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45 transition"
            >
              {glossing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{glossing ? (glossStatus || '串流標註中…') : '產生萊比錫逐詞標註'}</span>
            </button>
          </div>
        </div>

        {/* Live streaming preview while generating */}
        {glossing && streamPreview && (
          <div
            className="rounded-xl border p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--accent)' }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>即時接收萊比錫標註串流…</span>
            </div>
            <pre
              className="text-xs whitespace-pre-wrap break-words m-0 leading-relaxed max-h-56 overflow-y-auto"
              style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}
            >
              {streamPreview}
            </pre>
          </div>
        )}

        {!settings.hasApiKey && (
          <div className="text-xs" style={{ color: 'var(--gold)' }}>
            尚未設定 {modelConfig.providerLabel} API Key，
            <button
              type="button"
              onClick={onOpenSettings}
              className="underline font-semibold cursor-pointer ml-1"
              style={{ color: 'var(--accent)' }}
            >
              點此前往設定
            </button>
          </div>
        )}

        {error && (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              borderColor: 'rgba(239, 68, 68, 0.35)',
              color: '#fca5a5',
            }}
          >
            {error}
          </div>
        )}
      </div>

      {/* Instant Zero-Token Live Preview if user pasted raw ```gloss syntax */}
      {instantGlossMarkdown && !result && !glossing && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1 text-xs">
            <span className="font-semibold" style={{ color: 'var(--accent)' }}>
              即時 LaTeX 風格行間注釋預覽（0 Token 本地渲染）
            </span>
          </div>
          <MarkdownRenderer content={instantGlossMarkdown} />
        </div>
      )}

      {/* Rendered Publication-Grade Leipzig Gloss Output */}
      {result && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                標註結果（共 {result.sentences.length} 句）
              </span>
              {result.tokenUsage.totalTokens === 0 && result.engineUsed && (
                <span
                  className="px-2 py-0.5 rounded-full font-mono text-[11px]"
                  style={{
                    backgroundColor: 'rgba(52, 211, 153, 0.14)',
                    color: 'var(--emerald)',
                  }}
                >
                  {result.engineUsed === 'cache'
                    ? '0 Token · 命中本機快取／語料庫'
                    : result.engineUsed === 'local-tangut-glosser'
                      ? '0 Token · 本地西夏語 MLX 模型'
                      : result.engineUsed === 'gemini-cli' || result.engineUsed === 'agy-cli'
                        ? '0 API Token · @Gemini 帳號直連'
                        : '0 Token · 本機直接渲染'}
                </span>
              )}
              {result.engineUsed === 'cache' && (
                <button
                  type="button"
                  disabled={glossing}
                  onClick={() => void handleRunGloss(true)}
                  className="px-2.5 py-0.5 rounded-full border text-[11px] font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                  title="略過本機快取並重新呼叫模型生成"
                >
                  重新生成
                </button>
              )}
              {result.tokenUsage.totalTokens > 0 && (
                <span
                  className="px-2 py-0.5 rounded-full font-mono text-[11px]"
                  style={{
                    backgroundColor: 'rgba(52, 211, 153, 0.12)',
                    color: 'var(--emerald)',
                  }}
                  title={`輸入 ${result.tokenUsage.inputTokens} / 輸出 ${result.tokenUsage.outputTokens} / 思考 ${result.tokenUsage.thoughtTokens}`}
                >
                  本次僅耗 {result.tokenUsage.totalTokens.toLocaleString()} tokens
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyAll('obsidian')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {copiedAll === 'obsidian' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedAll === 'obsidian' ? '已複製' : 'Obsidian'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyAll('latex')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                title="複製全部為 LaTeX ExPex 語法"
              >
                {copiedAll === 'latex' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedAll === 'latex' ? '已複製' : 'LaTeX'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyAll('typst')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                title="複製全部為 Typst (@preview/leipzig-glossing) 語法，可直接貼入 typst.app"
              >
                {copiedAll === 'typst' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedAll === 'typst' ? '已複製' : 'Typst'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyAll('txt')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                title="複製全部為空格排版對齊純文字（原文／分詞／IPA／字義）"
              >
                {copiedAll === 'txt' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                <span>{copiedAll === 'txt' ? '已複製' : '對齊 TXT'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadAlignedTxt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                title="下載空格排版對齊純文字檔 (.txt)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>下載 .txt</span>
              </button>
              <button
                type="button"
                disabled={savingToCorpus}
                onClick={() => void handleSaveToCorpusDraft()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
                style={{
                  backgroundColor: savedToCorpus ? 'rgba(52, 211, 153, 0.14)' : 'var(--bg-subtle)',
                  borderColor: savedToCorpus ? 'rgba(52, 211, 153, 0.4)' : 'var(--border-subtle)',
                  color: savedToCorpus ? 'var(--emerald)' : 'var(--accent)',
                }}
                title="以「未校對 Draft」狀態存入個人語料庫（人工審定前不會回流 Prompt 或模型訓練）"
              >
                {savedToCorpus ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Database className="w-3.5 h-3.5" />
                )}
                <span>{savedToCorpus ? '已存入待校草稿' : '存入語料庫 (待校)'}</span>
              </button>
              <button
                type="button"
                disabled={savingToLib}
                onClick={() => void handleSaveAsDocument()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                {savingToLib ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookPlus className="w-3.5 h-3.5" />
                )}
                <span>存入文獻書庫</span>
              </button>
            </div>
          </div>

          <MarkdownRenderer content={result.markdown} />
        </div>
      )}

      {!result && !inputText && (
        <div
          className="rounded-2xl border border-dashed p-8 text-center space-y-2"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          <FileUp className="w-7 h-7 mx-auto opacity-55" style={{ color: 'var(--accent)' }} />
          <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            貼上梵語／藏語／西夏語段落，或直接拖曳古籍掃描圖／PDF 進行純 OCR ＋ 省 Token 萊比錫標註
          </div>
          <div className="text-[11px] opacity-80">
            在閱讀論文時，也可直接點擊任一段落右上角的「萊比錫 Gloss」或圈選原典句子一鍵內嵌標註。
          </div>
        </div>
      )}
    </div>
  );
}
