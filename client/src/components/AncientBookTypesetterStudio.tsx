import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  FileUp,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { extractAncientBookTextApi, saveAncientBookApi } from '../api';
import type {
  AncientBookEdition,
  AncientBookLayoutConfig,
  AncientBookSummary,
} from '../types';
import {
  ANCIENT_BOOK_PRESETS,
  ANCIENT_BOOK_SAMPLES,
  DEFAULT_ANCIENT_LAYOUT,
  buildPrintableAncientBookHtml,
  typesetAncientBook,
} from '../utils/ancientBookTypesetter';
import { AncientBookVerticalViewer } from './AncientBookVerticalViewer';

interface AncientBookTypesetterStudioProps {
  initialBook?: AncientBookEdition | null;
  onSaved: (saved: AncientBookEdition, updatedBooks: AncientBookSummary[]) => void;
  onClose: () => void;
}

const MARKUP_SNIPPETS: Array<{ label: string; insert: string; tip: string; accent?: 'red' | 'tibetan' }> = [
  { label: '□ 殘缺字框', insert: '□', tip: '插入標準等寬殘缺字框（漫漶／缺字）' },
  { label: '【雙行小注】', insert: '【雙行小注】', tip: '插入墨筆雙行小字夾批（vRain 樣式）' },
  { label: '【硃：雙行硃批】', insert: '【硃：雙行硃批】', tip: '插入紅筆雙行小字夾批', accent: 'red' },
  { label: '⟪硃批正文⟫', insert: '⟪硃批⟫', tip: '紅筆正文／經題／真言／科判硃批', accent: 'red' },
  { label: '〔藏：夾縫藏批〕', insert: '〔藏：བྱང་ཆུབ་སེམས་དཔའ།〕', tip: '插入行間夾縫藏語批注（不佔正文行格，沿右縫縱向排布）', accent: 'tibetan' },
  { label: '〔藏硃：硃筆藏批〕', insert: '〔藏硃：རྫོགས་སོ།།〕', tip: '插入硃筆行間夾縫藏語批注', accent: 'red' },
  { label: '〖擬補字〗', insert: '〖補字〗', tip: '校勘據他本擬補之殘字（虛線細框）' },
  { label: '~~衍文~~', insert: '~~衍文~~', tip: '原卷衍文／書手塗乙刪削線', accent: 'red' },
  { label: '① 校記號', insert: '①', tip: '插入不佔字位之上標硃色校記編號（支援 ①–⑳）', accent: 'red' },
  { label: '※ 校記符', insert: '※', tip: '插入硃筆校勘符號（亦支援 △ ◎ ● ○ ˇ）', accent: 'red' },
  { label: '《書名線》', insert: '《書名》', tip: '左側波浪書名線' },
  { label: '〔方框〕', insert: '〔篇題〕', tip: '圓角方框標記' },
  { label: '〈圓框〉', insert: '〈序號〉', tip: '圓形框標記' },
  { label: '｛朱圈｝', insert: '｛重點｝', tip: '正文右側朱色圈註', accent: 'red' },
  { label: '＜朱點＞', insert: '＜重點＞', tip: '正文右側朱色密點', accent: 'red' },
  { label: '@ 空格', insert: '@', tip: '抬頭／留白一字格' },
  { label: '$ 換半葉', insert: '\n$\n', tip: '強制換至下一半葉' },
  { label: '% 換整葉', insert: '\n%\n', tip: '強制換至下一筒子頁' },
  { label: '& 居葉末', insert: '\n&', tip: '本行推至當前葉最後一列（尾題／題記）' },
];

export function AncientBookTypesetterStudio({
  initialBook,
  onSaved,
  onClose,
}: AncientBookTypesetterStudioProps) {
  const defaultSample = ANCIENT_BOOK_SAMPLES[0];

  const [editingId] = useState<string | undefined>(
    initialBook?.isCustom ? initialBook.id : undefined,
  );
  const [title, setTitle] = useState<string>(initialBook?.title || defaultSample.title);
  const [tangutTitle, setTangutTitle] = useState<string>(
    initialBook?.tangutTitle || defaultSample.tangutTitle,
  );
  const [runningTitle, setRunningTitle] = useState<string>(
    initialBook?.runningTitle ?? defaultSample.runningTitle,
  );
  const [citation, setCitation] = useState<string>(
    initialBook?.citation || defaultSample.citation,
  );
  const [rawText, setRawText] = useState<string>(() => {
    if (initialBook?.rawSourceText) return initialBook.rawSourceText;
    if (initialBook?.folios?.length) {
      return initialBook.folios
        .map((f) => [...f.rightHalf, ...f.leftHalf].map((c) => c.text).filter(Boolean).join('\n'))
        .join('\n%\n');
    }
    return defaultSample.text;
  });

  const [columnsPerHalfPage, setColumnsPerHalfPage] = useState<number>(
    initialBook?.columnsPerHalfPage || 6,
  );
  const [charsPerColumn, setCharsPerColumn] = useState<number>(
    initialBook?.charsPerColumn || 16,
  );
  const [layout, setLayout] = useState<AncientBookLayoutConfig>({
    ...DEFAULT_ANCIENT_LAYOUT,
    ...(initialBook?.layoutConfig || {}),
  });

  const [activeFolioIndex, setActiveFolioIndex] = useState<number>(0);
  const [importingFile, setImportingFile] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const updateLayout = <K extends keyof AncientBookLayoutConfig>(
    key: K,
    value: AncientBookLayoutConfig[K],
  ) => {
    setLayout((prev) => ({ ...prev, [key]: value }));
  };

  const applyPreset = (presetId: string) => {
    const preset = ANCIENT_BOOK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setColumnsPerHalfPage(preset.columnsPerHalfPage);
    setCharsPerColumn(preset.charsPerColumn);
    setLayout({ ...preset.layout });
  };

  const applySample = (sampleId: string) => {
    const sample = ANCIENT_BOOK_SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;
    setTitle(sample.title);
    setTangutTitle(sample.tangutTitle);
    setRunningTitle(sample.runningTitle);
    setCitation(sample.citation);
    setRawText(sample.text);
    applyPreset(sample.presetId);
    setActiveFolioIndex(0);
    setImportNotice(`已載入示範錄文：${sample.label}`);
    setError('');
  };

  // Real-time synchronous woodblock typesetting (< 5ms)
  const previewBook = useMemo<AncientBookEdition>(() => {
    return typesetAncientBook({
      id: editingId || `custom-book-${title.slice(0, 12) || 'draft'}`,
      title,
      tangutTitle,
      runningTitle,
      citation,
      rawText,
      columnsPerHalfPage,
      charsPerColumn,
      layout,
    });
  }, [
    editingId,
    title,
    tangutTitle,
    runningTitle,
    citation,
    rawText,
    columnsPerHalfPage,
    charsPerColumn,
    layout,
  ]);

  const stats = useMemo(() => {
    const chars = Array.from(rawText.replace(/\s+/g, ''));
    let tangutCount = 0;
    for (const c of chars) {
      const cp = c.codePointAt(0) || 0;
      if (cp >= 0x17000 && cp <= 0x18dff) tangutCount += 1;
    }
    const colCount = previewBook.folios.reduce(
      (sum, f) =>
        sum +
        f.rightHalf.filter((c) => c.text).length +
        f.leftHalf.filter((c) => c.text).length,
      0,
    );
    return {
      totalChars: chars.length,
      tangutCount,
      folioCount: previewBook.folios.length,
      colCount,
    };
  }, [rawText, previewBook.folios]);

  const handleImportFile = async (file: File) => {
    setError('');
    setImportNotice('');
    setImportingFile(true);
    try {
      const res = await extractAncientBookTextApi(file);
      setRawText(res.text);
      if (res.suggestedTitle && (!title || title === defaultSample.title)) {
        setTitle(res.suggestedTitle);
      }
      setActiveFolioIndex(0);
      setImportNotice(
        `已從「${res.filename}」（${res.ext}）提取 ${res.lineCount} 行 · ${res.charCount.toLocaleString()} 字（含西夏字 ${res.tangutCharCount.toLocaleString()} 字）`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯入檔案失敗。');
    } finally {
      setImportingFile(false);
    }
  };

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setRawText((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? rawText.length;
    const end = el.selectionEnd ?? rawText.length;
    const selected = rawText.slice(start, end);
    let inserted = snippet;
    // Wrap selected text cleanly if user highlighted characters before clicking a pair tag
    if (selected && snippet.length >= 2 && !snippet.includes('\n') && snippet !== '@' && snippet !== '□' && snippet !== '①' && snippet !== '※') {
      if (snippet.startsWith('~~') && snippet.endsWith('~~')) {
        inserted = `~~${selected}~~`;
      } else if (snippet.startsWith('【硃：') && snippet.endsWith('】')) {
        inserted = `【硃：${selected}】`;
      } else if (snippet.startsWith('〔藏：') && snippet.endsWith('〕')) {
        inserted = `〔藏：${selected}〕`;
      } else if (snippet.startsWith('〔藏硃：') && snippet.endsWith('〕')) {
        inserted = `〔藏硃：${selected}〕`;
      } else {
        const chars = Array.from(snippet);
        inserted = `${chars[0]}${selected}${chars[chars.length - 1]}`;
      }
    }
    const next = rawText.slice(0, start) + inserted + rawText.slice(end);
    setRawText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + inserted.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSaveToLibrary = async () => {
    if (!rawText.trim() || saving) return;
    setError('');
    setSaving(true);
    try {
      const toSave: AncientBookEdition = {
        ...previewBook,
        id: editingId || `custom-${Date.now()}`,
      };
      const res = await saveAncientBookApi(toSave);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
      onSaved(res.book, res.books);
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存古籍排印本失敗。');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPrintPdf = () => {
    const html = buildPrintableAncientBookHtml(previewBook);
    const win = window.open('', '_blank', 'width=1180,height=820');
    if (!win) {
      setError('瀏覽器攔截了列印視窗，請允許本機頁面彈出視窗後再試。');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(previewBook, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'ancient-book').replace(/[\\/:*?"<>|]/g, '_')}.ancient-book.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div
        className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: 'rgba(231, 201, 138, 0.05)',
          border: '1px solid rgba(231, 201, 138, 0.22)',
        }}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>返回古籍書庫</span>
            </button>
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-[14.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
              自訂西夏文古籍豎排印坊 · 即時排版調試
            </h2>
          </div>
          <p className="text-[11.5px] m-0" style={{ color: 'var(--text-muted)' }}>
            免終端機、免執行指令：直接貼上錄文或拖入 .txt / .md / .docx / .doc / .pdf / .csv，即時調校刻本版式並儲存或列印 PDF（參考開源專案 vRain 兩級版式體系）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.markdown,.docx,.doc,.pdf,.csv,.tsv,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={importingFile}
            onClick={() => fileInputRef.current?.click()}
            className="ghost-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] cursor-pointer"
          >
            {importingFile ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileUp className="w-3.5 h-3.5" />
            )}
            <span>匯入檔案 (.md/.docx/.pdf/.txt)</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
            title="匯出本排印本 JSON（含版式設定與原始錄文）"
          >
            <Download className="w-3.5 h-3.5" />
            <span>匯出 JSON</span>
          </button>

          <button
            type="button"
            onClick={handleExportPrintPdf}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
            title="開啟橫向古籍刻本列印視窗，可直接另存向量 PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>列印 / 另存 PDF</span>
          </button>

          <button
            type="button"
            disabled={saving || !rawText.trim()}
            onClick={() => void handleSaveToLibrary()}
            className="soft-cta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer disabled:opacity-45"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : savedToast ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{savedToast ? '已儲存至古籍書庫' : '儲存至本地古籍書庫'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Editor + Live Layout Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 7 cols: Metadata + Transcription Input + Markup Helper */}
        <div
          className="lg:col-span-7 rounded-xl p-4 space-y-3"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.025)',
            border: draggingOver
              ? '1.5px dashed var(--accent)'
              : '1px solid var(--border-hairline)',
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDraggingOver(true);
          }}
          onDragLeave={() => setDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleImportFile(f);
          }}
        >
          {/* Metadata Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10.5px] mb-1" style={{ color: 'var(--text-muted)' }}>
                書名（顯示於書庫列表）
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="如：西夏文《佛為海龍王說法印經》"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="block text-[10.5px] mb-1" style={{ color: 'var(--text-muted)' }}>
                西夏原題（選填）
              </label>
              <input
                type="text"
                value={tangutTitle}
                onChange={(e) => setTangutTitle(e.target.value)}
                placeholder="如：𗢳𗗚𗵃𘟙…"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none script-safe"
                style={{
                  fontFamily: '"TangutN4694", serif',
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="block text-[10.5px] mb-1" style={{ color: 'var(--text-muted)' }}>
                版心書名（中縫短題）
              </label>
              <input
                type="text"
                value={runningTitle}
                onChange={(e) => setRunningTitle(e.target.value)}
                placeholder="如：𗵒𗭧 或 類林三"
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none script-safe"
                style={{
                  fontFamily: '"TangutN4694", "Noto Serif TC", serif',
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>

          {/* Sample Loader + Quick Markup Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10.5px] mr-1" style={{ color: 'var(--text-muted)' }}>
                示範錄文：
              </span>
              {ANCIENT_BOOK_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => applySample(s.id)}
                  className="px-2 py-0.5 rounded-md text-[10.5px] cursor-pointer transition"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className="text-[10.5px] mr-1" style={{ color: 'var(--accent)' }}>
              插入寫本／vRain 標記：
            </span>
            {MARKUP_SNIPPETS.map((m) => (
              <button
                key={m.label}
                type="button"
                title={m.tip}
                onClick={() => insertSnippet(m.insert)}
                className="px-2 py-0.5 rounded border text-[10.5px] cursor-pointer hover:opacity-90"
                style={
                  m.accent === 'red'
                    ? {
                        backgroundColor: 'rgba(220, 68, 55, 0.1)',
                        borderColor: 'rgba(220, 68, 55, 0.3)',
                        color: '#fca5a5',
                      }
                    : m.accent === 'tibetan'
                      ? {
                          backgroundColor: 'rgba(52, 211, 153, 0.1)',
                          borderColor: 'rgba(52, 211, 153, 0.3)',
                          color: '#6ee7b7',
                        }
                      : {
                          backgroundColor: 'rgba(231, 201, 138, 0.08)',
                          borderColor: 'rgba(231, 201, 138, 0.25)',
                          color: 'var(--accent)',
                        }
                }
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Raw Transcription Textarea */}
          <textarea
            ref={textareaRef}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={12}
            placeholder="在此輸入或貼上西夏文／漢文錄文，或直接將 .txt / .md / .docx / .pdf / .csv 檔案拖曳至此處…&#10;&#10;支援標記：□ 殘缺字框、【雙行小注】、【硃：雙行硃批】、⟪硃批正文⟫、〔藏：夾縫藏語批注〕、〔藏硃：硃筆藏批〕、〖擬補字〗、~~衍文~~、① 校記號、# 卷題、@ 空格、$ 換半葉、% 換整葉、& 居葉末"
            className="w-full rounded-xl border p-3 text-[14px] leading-relaxed focus:outline-none script-safe resize-y"
            style={{
              fontFamily: '"TangutN4694", "VyutpattiCJKExt", "Noto Serif TC", serif',
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />

          {/* Citation + Live Stats Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <input
              type="text"
              value={citation}
              onChange={(e) => setCitation(e.target.value)}
              placeholder="版本出處／底本附註（選填）"
              className="flex-1 min-w-[220px] rounded-lg border px-2.5 py-1 text-[11px] focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            />
            <span className="font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
              共 {stats.totalChars.toLocaleString()} 字（西夏 {stats.tangutCount.toLocaleString()}）·{' '}
              {stats.folioCount} 葉 {stats.colCount} 列
            </span>
          </div>

          {importNotice && (
            <div
              className="rounded-lg px-3 py-1.5 text-[11.5px]"
              style={{
                backgroundColor: 'rgba(52, 211, 153, 0.1)',
                color: '#6ee7b7',
              }}
            >
              ✓ {importNotice}
            </div>
          )}
          {error && (
            <div
              className="rounded-lg px-3 py-1.5 text-[11.5px]"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                color: '#fca5a5',
              }}
            >
              {error}
            </div>
          )}
        </div>

        {/* Right 5 cols: vRain Two-Level Interactive Layout Tuner */}
        <div
          className="lg:col-span-5 rounded-xl p-4 space-y-3.5"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sliders className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-[13px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                版式即時調試（畫布級 ＋ 書籍級參數）
              </h3>
            </div>
            <button
              type="button"
              onClick={() => applyPreset('khara_khoto')}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] cursor-pointer"
              title="重設為預設黑水城西夏刻本參數"
            >
              <RotateCcw className="w-3 h-3" />
              <span>重設</span>
            </button>
          </div>

          {/* One-click Presets */}
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
              一鍵套用刻本樣式預設
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ANCIENT_BOOK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className="text-left rounded-lg border px-2.5 py-1.5 cursor-pointer transition hover:opacity-90"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.03)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="text-[11px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                    {p.label}
                  </div>
                  <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {p.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Grid & Typography Sliders */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>每半葉行數</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {columnsPerHalfPage} 行
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                value={columnsPerHalfPage}
                onChange={(e) => setColumnsPerHalfPage(Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>每行字數</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {charsPerColumn} 字
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={28}
                value={charsPerColumn}
                onChange={(e) => setCharsPerColumn(Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>正文字號</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {layout.fontSizeRem.toFixed(2)} rem
                </span>
              </div>
              <input
                type="range"
                min={0.95}
                max={2.1}
                step={0.05}
                value={layout.fontSizeRem}
                onChange={(e) => updateLayout('fontSizeRem', Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>字距微調</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {layout.letterSpacingEm.toFixed(2)} em
                </span>
              </div>
              <input
                type="range"
                min={0.02}
                max={0.34}
                step={0.02}
                value={layout.letterSpacingEm}
                onChange={(e) => updateLayout('letterSpacingEm', Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>列寬／夾縫距</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {layout.colMinWidthPx} px
                </span>
              </div>
              <input
                type="range"
                min={34}
                max={86}
                step={2}
                value={layout.colMinWidthPx}
                onChange={(e) => updateLayout('colMinWidthPx', Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>中縫版心寬</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {layout.banxinWidthPx} px
                </span>
              </div>
              <input
                type="range"
                min={32}
                max={72}
                step={2}
                value={layout.banxinWidthPx}
                onChange={(e) => updateLayout('banxinWidthPx', Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>天頭留白</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {layout.marginTopPx} px
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={56}
                step={2}
                value={layout.marginTopPx}
                onChange={(e) => updateLayout('marginTopPx', Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>地腳留白</span>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {layout.marginBottomPx} px
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={56}
                step={2}
                value={layout.marginBottomPx}
                onChange={(e) => updateLayout('marginBottomPx', Number(e.target.value))}
                className="w-full accent-[#e7c98a]"
              />
            </label>
          </div>

          {/* Paper Theme, Border, Fishtail, Line & Punctuation Selectors */}
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="space-y-1">
              <span style={{ color: 'var(--text-muted)' }}>紙色與界欄</span>
              <select
                value={layout.paperTheme}
                onChange={(e) =>
                  updateLayout('paperTheme', e.target.value as AncientBookLayoutConfig['paperTheme'])
                }
                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="xuan_black">宣紙烏絲欄（黑欄）</option>
                <option value="xuan_red">宋刻朱絲欄（紅欄）</option>
                <option value="bamboo_green">竹青青絲欄（青欄）</option>
                <option value="dark_gold">墨箋金欄（暗色）</option>
              </select>
            </label>

            <label className="space-y-1">
              <span style={{ color: 'var(--text-muted)' }}>邊框樣式</span>
              <select
                value={layout.borderStyle}
                onChange={(e) =>
                  updateLayout('borderStyle', e.target.value as AncientBookLayoutConfig['borderStyle'])
                }
                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="double_outer">四周雙邊（刻本）</option>
                <option value="left_right_double">左右雙邊</option>
                <option value="single">四周單邊（寫本）</option>
              </select>
            </label>

            <label className="space-y-1">
              <span style={{ color: 'var(--text-muted)' }}>版心魚尾</span>
              <select
                value={layout.fishtailStyle}
                onChange={(e) =>
                  updateLayout(
                    'fishtailStyle',
                    e.target.value as AncientBookLayoutConfig['fishtailStyle'],
                  )
                }
                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="double">雙黑魚尾</option>
                <option value="single">單黑魚尾（上）</option>
                <option value="white">雙白魚尾（空心）</option>
                <option value="none">無魚尾</option>
              </select>
            </label>

            <label className="space-y-1">
              <span style={{ color: 'var(--text-muted)' }}>分行折列模式</span>
              <select
                value={layout.lineMode}
                onChange={(e) =>
                  updateLayout('lineMode', e.target.value as AncientBookLayoutConfig['lineMode'])
                }
                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="preserve_lines">按原行排印（逐行對位）</option>
                <option value="flow_wrap">自動流式連排（滿字折列）</option>
              </select>
            </label>

            <label className="space-y-1">
              <span style={{ color: 'var(--text-muted)' }}>標點符號處理</span>
              <select
                value={layout.punctuationMode}
                onChange={(e) =>
                  updateLayout(
                    'punctuationMode',
                    e.target.value as AncientBookLayoutConfig['punctuationMode'],
                  )
                }
                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="keep">保留原標點</option>
                <option value="floating">不佔字位側置（vRain 推薦）</option>
                <option value="period_only">統一歸一為句讀「。」</option>
                <option value="strip">去除所有標點（純古刻）</option>
              </select>
            </label>

            <label className="space-y-1">
              <span style={{ color: 'var(--text-muted)' }}>版心葉碼</span>
              <select
                value={layout.pageNumberStyle}
                onChange={(e) =>
                  updateLayout(
                    'pageNumberStyle',
                    e.target.value as AncientBookLayoutConfig['pageNumberStyle'],
                  )
                }
                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="chinese">中文數字（一、二、三…）</option>
                <option value="arabic">阿拉伯數字（1、2、3…）</option>
              </select>
            </label>
          </div>

          {/* Toggle Checkboxes */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] pt-1">
            <label className="inline-flex items-center gap-1.5 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={layout.hasCenterSpine}
                onChange={(e) => updateLayout('hasCenterSpine', e.target.checked)}
                className="accent-[#e7c98a]"
              />
              <span>顯示中縫版心</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={layout.showGridLines}
                onChange={(e) => updateLayout('showGridLines', e.target.checked)}
                className="accent-[#e7c98a]"
              />
              <span>顯示列間界欄</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={layout.enableVrainMarkup}
                onChange={(e) => updateLayout('enableVrainMarkup', e.target.checked)}
                className="accent-[#e7c98a]"
              />
              <span>啟用 vRain 標記（雙行夾註等）</span>
            </label>
          </div>
        </div>
      </div>

      {/* Real-time Woodblock Preview */}
      <AncientBookVerticalViewer
        book={previewBook}
        activeFolioIndex={Math.min(activeFolioIndex, Math.max(0, previewBook.folios.length - 1))}
        onChangeFolioIndex={setActiveFolioIndex}
      />
    </div>
  );
}
