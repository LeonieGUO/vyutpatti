import { Check, Copy, Database, Loader2, Mic, Square, Wand2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import {
  formatDuration,
  type AssistantTab,
  type DictationEntry,
  type SavedPrefs,
} from './kbAssistantHelpers';

export interface KbDictateTabProps {
  recording: boolean;
  recordingTarget: AssistantTab | null;
  recordingSeconds: number;
  audioLevel: number;
  transcribing: boolean;
  polishing: boolean;
  useLocalOllama: boolean;
  activeOllamaModel: string;
  prefs: SavedPrefs;
  dictationDraft: string;
  dictationHistory: DictationEntry[];
  copiedId: string | null;
  onUpdatePrefs: (patch: Partial<SavedPrefs>) => void;
  onToggleRecord: (target: AssistantTab) => void;
  onChangeDraft: (next: string) => void;
  onManualPolish: () => void;
  onAskKb: (text: string) => void;
  onCopy: (text: string, id: string) => void;
}

export function KbDictateTab({
  recording,
  recordingTarget,
  recordingSeconds,
  audioLevel,
  transcribing,
  polishing,
  useLocalOllama,
  activeOllamaModel,
  prefs,
  dictationDraft,
  dictationHistory,
  copiedId,
  onUpdatePrefs,
  onToggleRecord,
  onChangeDraft,
  onManualPolish,
  onAskKb,
  onCopy,
}: KbDictateTabProps) {
  const { t } = useI18n();
  const isRecordingHere = recording && recordingTarget === 'dictate';

  return (
    <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
      <div
        className="rounded-2xl border p-4 flex flex-col items-center gap-2.5 text-center"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: isRecordingHere ? '#dc2626' : 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          disabled={transcribing || polishing}
          onClick={() => onToggleRecord('dictate')}
          className="w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95 shadow-lg disabled:opacity-50"
          style={{
            backgroundColor: isRecordingHere ? '#dc2626' : 'var(--cta-bg)',
            color: isRecordingHere ? '#ffffff' : 'var(--cta-fg)',
            transform: isRecordingHere ? `scale(${1 + audioLevel * 0.16})` : undefined,
          }}
          title={
            isRecordingHere
              ? t('點擊停止並進行去口癖潤飾', 'Stop & polish')
              : t('點擊開始口述', 'Click to start dictating')
          }
        >
          {transcribing || polishing ? (
            <Loader2 className="w-7 h-7 animate-spin" />
          ) : isRecordingHere ? (
            <Square className="w-6 h-6" />
          ) : (
            <Mic className="w-7 h-7" />
          )}
        </button>

        <div className="space-y-0.5">
          <div className="text-xs font-semibold">
            {transcribing || polishing
              ? useLocalOllama
                ? t(`本機免費模型 (${activeOllamaModel}) 正在去口癖潤飾…`, 'Polishing locally…')
                : t('AI 正在轉寫與學術潤飾…', 'Transcribing & polishing…')
              : isRecordingHere
                ? `${t('正在聆聽中…', 'Listening…')} ${formatDuration(recordingSeconds)}`
                : t('點擊開始語音輸入（去口癖・自動標點）', 'Click to Dictate (Auto-Clean & Punctuate)')}
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {useLocalOllama && prefs.voiceEngine === 'browser'
              ? t(
                  '全程 0 Token 免費：瀏覽器免費聽寫 → 本機 Ollama 自動去口癖潤飾並複製。',
                  '100% Free: Browser STT → Local Ollama Typeless polish & auto-copy.',
                )
              : t(
                  '支援中英混說、梵文 IAST／藏文／西夏學術詞彙；彈出置頂小窗即可邊寫 Word / Obsidian 邊用。',
                  'Supports bilingual speech & philological terms. Pop out PiP to dictate over any app.',
                )}
          </div>
        </div>

        <div
          className="flex items-center flex-wrap justify-center gap-3 text-[11px] pt-0.5"
          style={{ color: 'var(--text-secondary)' }}
        >
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={prefs.autoCopyDictation}
              onChange={(e) => onUpdatePrefs({ autoCopyDictation: e.target.checked })}
            />
            <span>{t('自動複製', 'Auto-copy')}</span>
          </label>
          {prefs.voiceEngine === 'browser' && (
            <>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.autoPolishBrowserVoice}
                  onChange={(e) => onUpdatePrefs({ autoPolishBrowserVoice: e.target.checked })}
                />
                <span>{t('自動 AI 去口癖', 'Auto AI polish')}</span>
              </label>
              <select
                value={prefs.speechLang}
                onChange={(e) => onUpdatePrefs({ speechLang: e.target.value })}
                className="text-[11px] rounded-md px-1.5 py-0.5 border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <option value="zh-TW">繁體中文</option>
                <option value="zh-CN">简体中文</option>
                <option value="en-US">English</option>
              </select>
            </>
          )}
        </div>
      </div>

      {/* Editable Output / Polish Box */}
      <div
        className="rounded-xl border p-2.5 space-y-2"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <textarea
          value={dictationDraft}
          onChange={(e) => onChangeDraft(e.target.value)}
          rows={4}
          placeholder={t(
            '潤飾後的文字會出現在這裡，也可直接貼入雜亂口述稿按「AI 潤飾」…',
            'Polished dictation appears here, or paste rough notes to polish…',
          )}
          className="w-full resize-none bg-transparent text-xs leading-relaxed focus:outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
        <div
          className="flex items-center justify-between gap-1.5 pt-1.5 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!dictationDraft.trim() || polishing}
              onClick={onManualPolish}
              className="px-2.5 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--accent)',
                backgroundColor: 'var(--accent-soft)',
              }}
            >
              {polishing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Wand2 className="w-3 h-3" />
              )}
              <span>{useLocalOllama ? t('免費本地潤飾', 'Free Polish') : t('AI 潤飾', 'AI Polish')}</span>
            </button>
            <button
              type="button"
              disabled={!dictationDraft.trim()}
              onClick={() => {
                const text = dictationDraft.trim();
                if (text) onAskKb(text);
              }}
              className="px-2.5 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Database className="w-3 h-3" />
              <span>{t('轉問知識庫', 'Ask KB')}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            {dictationDraft && (
              <button
                type="button"
                onClick={() => onChangeDraft('')}
                className="px-2 py-1 rounded-lg text-[11px] cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {t('清空', 'Clear')}
              </button>
            )}
            <button
              type="button"
              disabled={!dictationDraft.trim()}
              onClick={() => onCopy(dictationDraft.trim(), 'draft')}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              {copiedId === 'draft' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedId === 'draft' ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
            </button>
          </div>
        </div>
      </div>

      {dictationHistory.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium px-0.5" style={{ color: 'var(--text-muted)' }}>
            {t('本次聽寫紀錄', 'Recent Dictations')}
          </div>
          {dictationHistory.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border p-2.5 text-xs space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="leading-relaxed whitespace-pre-wrap">{item.text}</div>
              <div
                className="flex items-center justify-between text-[10.5px]"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="truncate max-w-[180px]">
                  {item.engine} ·{' '}
                  {new Date(item.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAskKb(item.text)}
                    className="hover:opacity-85 cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    {t('問知識庫', 'Ask KB')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopy(item.text, item.id)}
                    className="inline-flex items-center gap-1 hover:opacity-85 cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === item.id ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
