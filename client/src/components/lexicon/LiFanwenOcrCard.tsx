import { useState } from 'react';
import { ChevronDown, ChevronUp, FileImage, ScrollText } from 'lucide-react';
import type { LiFanwenOcrEntry } from '../../types';
import type { WenhaiEntry } from '../../utils/wenhaiIndex';
import { TangutSpeakButton } from '../TangutSpeakButton';
import { CopyCitationButton } from '../CopyCitationButton';
import { DictExampleItem } from './DictExampleItem';
import type { ActiveScanState } from './lexiconShared';

export interface LiFanwenOcrCardProps {
  entry: LiFanwenOcrEntry;
  verifyingKey: string | null;
  onVerify: (key: string) => void;
  onSendToGloss: (tangutText: string) => void;
  onOpenScan: (scan: ActiveScanState) => void;
  onOpenWenhai?: (ch: string) => void;
  wenhaiEntry?: WenhaiEntry | null;
  anchorId?: string;
}

export function LiFanwenOcrCard({
  entry: li,
  verifyingKey,
  onVerify,
  onSendToGloss,
  onOpenScan,
  onOpenWenhai,
  wenhaiEntry,
  anchorId,
}: LiFanwenOcrCardProps) {
  const [showAllExamples, setShowAllExamples] = useState(false);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const examples = li.examples || [];
  const visible = showAllExamples ? examples : examples.slice(0, 6);
  const hiddenCount = examples.length - visible.length;

  return (
    <div
      id={anchorId}
      className="rounded-xl p-4 space-y-3 scroll-mt-6"
      style={{
        backgroundColor: 'rgba(56, 189, 248, 0.032)',
        border: '1px solid rgba(56, 189, 248, 0.22)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="text-3xl leading-none script-safe"
            style={{
              fontFamily: "'TangutN4694', 'BabelStone Tangut', serif",
              color: 'var(--text-primary)',
            }}
          >
            {li.headword}
          </span>
          <TangutSpeakButton text={li.headword} compact label="朗讀" />
          <span
            className="px-2 py-0.5 rounded text-[10.5px] font-medium"
            style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
          >
            李範文《簡明夏漢字典》
          </span>
          {li.liNumber && (
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              L{li.liNumber}
            </span>
          )}
          {li.fourCorner && (
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              四角 {li.fourCorner}
            </span>
          )}
          <span
            className="px-1.5 py-0.5 rounded font-mono text-[10px] font-medium"
            style={{
              backgroundColor: 'var(--status-warn-bg)',
              color: 'var(--status-warn-fg)',
              border: '1px solid var(--status-warn-border)',
            }}
            title="機器 OCR 辨識文本（未經逐條人工校對；請以原書頁碼為準）"
          >
            Machine · {li.ocrModel || 'mixocr-v4.9'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <CopyCitationButton
            kind="li"
            headword={li.headword}
            entryId={li.liNumber ? `L${li.liNumber}` : li.headword}
            page={li.pageId || ''}
          />
          {wenhaiEntry && onOpenWenhai && (
            <button
              type="button"
              onClick={() => onOpenWenhai(wenhaiEntry.char)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }}
              title={`於《文海》西夏刻本原書影印定位「${wenhaiEntry.char}」（${wenhaiEntry.ref} · ${wenhaiEntry.lfwFormatted}）`}
            >
              <ScrollText className="w-3 h-3" />
              <span>文海 {wenhaiEntry.ref}</span>
            </button>
          )}
          {li.pageId && (
            <button
              type="button"
              onClick={() =>
                onOpenScan({
                  dict: 'li',
                  pageId: li.pageId,
                  label: li.pageId,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90 shrink-0"
              style={{ backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc' }}
              title={`查看李範文《簡明夏漢字典》原書掃描頁 ${li.pageId}`}
            >
              <FileImage className="w-3 h-3" />
              <span>李範文原書頁 {li.pageId}</span>
            </button>
          )}
        </div>
      </div>

      {li.phonLine && (
        <div className="text-[12px] font-mono script-safe" style={{ color: 'var(--accent)' }}>
          {li.phonLine}
        </div>
      )}

      {(li.englishGloss || li.chineseGloss) && (
        <div className="space-y-1 text-[13px]">
          {li.englishGloss && (
            <div className="italic" style={{ color: '#bae6fd' }}>
              {li.englishGloss}
            </div>
          )}
          {li.chineseGloss && (
            <div className="font-medium script-safe" style={{ color: 'var(--text-primary)' }}>
              {li.chineseGloss}
            </div>
          )}
        </div>
      )}

      {visible.length > 0 && (
        <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.06)' }}>
          <div className="text-[11.5px] font-semibold" style={{ color: '#7dd3fc' }}>
            收錄詞語與例句（{examples.length} 條 · 行內自動對齊萊比錫標註）
          </div>
          <div className="space-y-2">
            {visible.map((ex, idx) => (
              <DictExampleItem
                key={`li-ex-${li.id}-${idx}`}
                ex={ex}
                verifyingKey={verifyingKey}
                onVerify={onVerify}
                onSendToGloss={onSendToGloss}
              />
            ))}
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllExamples(true)}
                className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] cursor-pointer"
                style={{ color: '#7dd3fc' }}
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>展開其餘 {hiddenCount} 條李範文例句（共 {examples.length} 條）</span>
              </button>
            )}
          </div>
        </div>
      )}

      {li.rawOcrText && (
        <div className="pt-1 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.05)' }}>
          <button
            type="button"
            onClick={() => setShowRawOcr((v) => !v)}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            {showRawOcr ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>{showRawOcr ? '收合 FlagRain OCR 原文錄文' : '查看 FlagRain OCR 原文錄文'}</span>
          </button>
          {showRawOcr && (
            <pre
              className="mt-2 p-2.5 rounded-lg text-[11.5px] leading-relaxed whitespace-pre-wrap script-safe overflow-x-auto"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.25)',
                color: 'var(--text-secondary)',
                fontFamily: "var(--font-sans), 'TangutN4694', sans-serif",
              }}
            >
              {li.rawOcrText}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
