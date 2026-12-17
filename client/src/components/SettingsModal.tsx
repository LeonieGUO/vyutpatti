import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  ExternalLink,
  FolderSync,
  Globe,
  HardDrive,
  KeyRound,
  Palette,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  checkLocalTangutGlosserHealthApi,
  fetchFlagrainStatusApi,
  fetchStorageInfo,
  purgeCompletedPdfs,
  switchStorageDirectory,
  updateFlagrainModelApi,
  updateSettings,
} from '../api';
import { useI18n } from '../i18n';
import type { AppLanguage, AppSettings, FlagrainModelStatus, StorageInfo } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSaved: (next: AppSettings) => void;
  onStorageSwitched?: () => void;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onSaved,
  onStorageSwitched,
}: SettingsModalProps) {
  const { lang, setLang, t } = useI18n();
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(settings.appLanguage || lang);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [defaultModel, setDefaultModel] = useState(settings.defaultModel);
  const [translationModel, setTranslationModel] = useState(settings.translationModel);
  const [thinkingLevel, setThinkingLevel] = useState(settings.defaultThinkingLevel);
  const [adaptiveThinking, setAdaptiveThinking] = useState(settings.adaptiveThinking !== false);
  const [ecoTokenMode, setEcoTokenMode] = useState(settings.ecoTokenMode !== false);
  const [localTangutEnabled, setLocalTangutEnabled] = useState(Boolean(settings.localTangutGlosserEnabled));
  const [localTangutUrl, setLocalTangutUrl] = useState(
    settings.localTangutGlosserUrl || 'http://127.0.0.1:8765',
  );
  const [testingLocalGlosser, setTestingLocalGlosser] = useState(false);
  const [localGlosserStatus, setLocalGlosserStatus] = useState<{
    ok: boolean;
    engine?: string;
    model?: string;
    error?: string;
  } | null>(null);
  const [flagrainStatus, setFlagrainStatus] = useState<FlagrainModelStatus | null>(null);
  const [updatingFlagrain, setUpdatingFlagrain] = useState(false);
  const [flagrainMsg, setFlagrainMsg] = useState('');
  const [theme, setTheme] = useState(settings.theme);
  const [fontSize, setFontSize] = useState(settings.fontSize);
  const [lineHeight, setLineHeight] = useState(settings.lineHeight);
  const [fonts, setFonts] = useState(settings.customFonts);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [purging, setPurging] = useState(false);
  const [purgeMsg, setPurgeMsg] = useState('');
  const [customDataDir, setCustomDataDir] = useState('');
  const [cleanOldLocal, setCleanOldLocal] = useState(false);
  const [switchingDir, setSwitchingDir] = useState(false);
  const [scanningDrives, setScanningDrives] = useState(false);
  const [dirError, setDirError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const reloadStorageInfo = async () => {
    setScanningDrives(true);
    try {
      const info = await fetchStorageInfo();
      setStorageInfo(info);
    } catch {
      // ignore
    } finally {
      setScanningDrives(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setAppLanguage(settings.appLanguage || lang);
    setApiKeyInput('');
    setDefaultModel(settings.defaultModel);
    setTranslationModel(settings.translationModel);
    setThinkingLevel(settings.defaultThinkingLevel);
    setAdaptiveThinking(settings.adaptiveThinking !== false);
    setEcoTokenMode(settings.ecoTokenMode !== false);
    setLocalTangutEnabled(Boolean(settings.localTangutGlosserEnabled));
    setLocalTangutUrl(settings.localTangutGlosserUrl || 'http://127.0.0.1:8765');
    setLocalGlosserStatus(null);
    setFlagrainMsg('');
    if (open) {
      void fetchFlagrainStatusApi()
        .then(setFlagrainStatus)
        .catch(() => null);
    }
    setTheme(settings.theme);
    setFontSize(settings.fontSize);
    setLineHeight(settings.lineHeight);
    setFonts(settings.customFonts);
    setSavedToast(false);
    setPurgeMsg('');
    setDirError('');
    setCustomDataDir('');
    void reloadStorageInfo();
  }, [open, settings]);

  const handleSwitchDir = async (targetDir: string) => {
    const cleanTarget = targetDir.trim();
    if (!cleanTarget) return;
    setSwitchingDir(true);
    setDirError('');
    setPurgeMsg('');
    try {
      const res = await switchStorageDirectory({
        targetDir: cleanTarget,
        migrateExisting: true,
        cleanOldLocalPdfs: cleanOldLocal,
      });
      setStorageInfo(res.storageInfo);
      setCustomDataDir('');
      setPurgeMsg(
        `✓ 書庫已成功遷移並綁定至：${res.currentDir}（以後所有論文、PDF 與筆記皆自動存入此雲端目錄）`,
      );
      onStorageSwitched?.();
    } catch (err) {
      setDirError(err instanceof Error ? err.message : '切換目錄失敗。');
    } finally {
      setSwitchingDir(false);
    }
  };

  if (!open) return null;

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handlePurgePdfs = async () => {
    setPurging(true);
    setPurgeMsg('');
    try {
      const res = await purgeCompletedPdfs();
      setStorageInfo((prev) => (prev ? { ...prev, ...res.stats } : null));
      setPurgeMsg(`✓ 已清理 ${res.purgedCount} 份已譯完的原始 PDF（雙語譯文與所有筆記均完整保留）`);
    } finally {
      setPurging(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const patch: Partial<AppSettings> & { apiKey?: string } = {
        appLanguage,
        defaultModel,
        translationModel,
        defaultThinkingLevel: thinkingLevel,
        adaptiveThinking,
        ecoTokenMode,
        localTangutGlosserEnabled: localTangutEnabled,
        localTangutGlosserUrl: localTangutUrl.trim() || 'http://127.0.0.1:8765',
        theme,
        fontSize,
        lineHeight,
        customFonts: fonts,
      };
      if (apiKeyInput.trim()) {
        patch.apiKey = apiKeyInput.trim();
      }
      const next = await updateSettings(patch);
      onSaved(next);
      setApiKeyInput('');
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-base font-bold m-0" style={{ color: 'var(--text-primary)' }}>
            {t('Vyutpatti 閱讀器與 Gemini API 設定', 'Vyutpatti Reader & Gemini API Settings')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* System UI & Translation Target Language */}
          <section
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <h3
              className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t('系統語言與翻譯目標語言', 'System Interface & Translation Language')}</span>
            </h3>
            <p className="text-[11.5px] leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
              {t(
                '切換後全站介面、閱讀器翻譯目標語言、萊比錫 Gloss 譯文、Gemini 助教、跨文獻知識庫與文獻綜述將同步切換。',
                'Switches the entire web interface AND the target language for paper translations, Leipzig glosses, Gemini Tutor, Knowledge Base Q&A, outlines, and literature reviews.',
              )}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'zh' as const,
                    title: '中文（繁體／原簡體直留）',
                    desc: '全站中文介面 · 外語論文譯為中文（中文原文原樣保留）',
                  },
                  {
                    id: 'en' as const,
                    title: 'English',
                    desc: 'Full English UI · Non-English papers translated into scholarly English',
                  },
                ]
              ).map((opt) => {
                const active = appLanguage === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAppLanguage(opt.id);
                      setLang(opt.id);
                    }}
                    className="text-left rounded-xl border p-2.5 transition cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    <div
                      className="text-xs font-semibold flex items-center justify-between"
                      style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                    >
                      <span>{opt.title}</span>
                      {active && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div className="text-[10.5px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* API Key & Models */}
          <section className="space-y-3">
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Gemini API 與模型配置
            </h3>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                Gemini API Key（僅保存在本機 data/settings.json）
              </label>
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  settings.hasStoredApiKey
                    ? `已保存 (${settings.maskedApiKey})，留空表示維持不變`
                    : settings.hasEnvApiKey
                      ? '已偵測到環境變數 GEMINI_API_KEY（可在此覆寫）'
                      : '請貼上 AI Studio 的 Gemini API Key…'
                }
                className="w-full rounded-lg border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-mono)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  預設問答模型（段落解析與知識庫）
                </label>
                <select
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value)}
                  className="w-full rounded-lg border px-2.5 py-2 text-xs cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {(settings.models || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  論文翻譯模型（PDF / 分節轉譯）
                </label>
                <select
                  value={translationModel}
                  onChange={(e) => setTranslationModel(e.target.value)}
                  className="w-full rounded-lg border px-2.5 py-2 text-xs cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {(settings.models || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                手動基準思考深度（關閉「智慧自適應」時生效）
              </label>
              <select
                value={thinkingLevel}
                onChange={(e) =>
                  setThinkingLevel(e.target.value as 'minimal' | 'low' | 'medium' | 'high')
                }
                className="w-full rounded-lg border px-2.5 py-2 text-xs cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="low">低（Low · 最省 Token）</option>
                <option value="medium">中（Medium · 均衡）</option>
                <option value="high">高（High · 最深推理）</option>
              </select>
            </div>

            <div className="space-y-2 pt-1">
              <label
                className="flex items-start gap-2.5 p-2.5 rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <input
                  type="checkbox"
                  checked={adaptiveThinking}
                  onChange={(e) => setAdaptiveThinking(e.target.checked)}
                  className="mt-0.5 accent-[var(--accent)]"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    智慧難度自適應思考（預設開啟 · 優先 Gemini 4 Neon）
                  </div>
                  <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    自動辨識段落難度：一般英文／法文散文與書目採「低」思考大幅省 Token；含藏梵西夏術語採「中」；高密度原典校勘與深度輔導自動升至「高」。
                  </div>
                </div>
              </label>

              <label
                className="flex items-start gap-2.5 p-2.5 rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <input
                  type="checkbox"
                  checked={ecoTokenMode}
                  onChange={(e) => setEcoTokenMode(e.target.checked)}
                  className="mt-0.5 accent-[var(--accent)]"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    省 Token 精簡模式（為 90 天免費額度後長期低費使用優化）
                  </div>
                  <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    自動精簡前後文與 HMST 規則注入體積、低思考時關閉額外思考摘要輸出，每次請求平均節省 35%–60% Token；長文仍建議優先用「零 Token 橋接」。
                  </div>
                </div>
              </label>
            </div>
          </section>

          {/* Local Fine-Tuned Tangut NLP Auto-Glosser */}
          <section className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              本地微調西夏語自動萊比錫標註模型（Tangut Glosser · 0 Token）
            </h3>

            <label
              className="flex items-start gap-2.5 p-2.5 rounded-lg cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <input
                type="checkbox"
                checked={localTangutEnabled}
                onChange={(e) => setLocalTangutEnabled(e.target.checked)}
                className="mt-0.5 accent-[var(--accent)]"
              />
              <div className="min-w-0">
                <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  優先呼叫本機微調西夏語 NLP 模型進行自動標註（0 API Token）
                </div>
                <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  開啟後，標註西夏文段落時會優先透過 Apple Silicon MLX 本地微調的 QLoRA 模型（整合 GX2024.11、UD_Tangut-MiCA 與個人語料庫）生成 1-to-1 萊比錫標註；若本地服務未啟動則自動回退至 Gemini。
                </div>
              </div>
            </label>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={localTangutUrl}
                onChange={(e) => setLocalTangutUrl(e.target.value)}
                placeholder="http://127.0.0.1:8765"
                className="flex-1 rounded-lg px-3 py-2 text-xs font-mono border outline-none"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                disabled={testingLocalGlosser}
                onClick={async () => {
                  setTestingLocalGlosser(true);
                  try {
                    const st = await checkLocalTangutGlosserHealthApi(localTangutUrl);
                    setLocalGlosserStatus(st);
                  } catch (err) {
                    setLocalGlosserStatus({
                      ok: false,
                      error: err instanceof Error ? err.message : '連線測試失敗',
                    });
                  } finally {
                    setTestingLocalGlosser(false);
                  }
                }}
                className="px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer shrink-0 disabled:opacity-50"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                {testingLocalGlosser ? '測試中…' : '測試連線'}
              </button>
            </div>

            {localGlosserStatus && (
              <div
                className="text-[11px] px-3 py-2 rounded-lg font-mono"
                style={{
                  backgroundColor: localGlosserStatus.ok
                    ? 'rgba(52, 211, 153, 0.12)'
                    : 'rgba(239, 68, 68, 0.10)',
                  color: localGlosserStatus.ok ? 'var(--emerald)' : '#fca5a5',
                }}
              >
                {localGlosserStatus.ok
                  ? `✓ 已連線本地引擎：${localGlosserStatus.engine || 'tangut-glosser'}${localGlosserStatus.model ? ` (${localGlosserStatus.model})` : ''}`
                  : `✗ 無法連線本地服務（${localGlosserStatus.error || '請確認已啟動 serve_api'}）`}
              </div>
            )}

            <div className="text-[10.5px] leading-relaxed font-mono px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
              本機啟動指令：cd tangut-glosser && .venv-mlx/bin/python -m tangut_glosser.serve_api --port 8765
            </div>
          </section>

          {/* Local FlagRain Tangut MixOCR Engine & Auto-Updater */}
          <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
                style={{ color: '#7dd3fc' }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                FlagRain 西夏文混合 OCR 本地引擎（自動同步上游模型）
              </h3>
              <button
                type="button"
                disabled={updatingFlagrain}
                onClick={async () => {
                  setUpdatingFlagrain(true);
                  setFlagrainMsg('');
                  try {
                    const res = await updateFlagrainModelApi(true);
                    setFlagrainStatus(res.status);
                    setFlagrainMsg(
                      res.updated
                        ? `✓ 已自動更新至最新模型 ${res.status.activeModel}（${res.status.localCommit}）`
                        : `✓ 已是最新上游版本（${res.status.activeModel || '雲端模式'} · ${res.status.localCommit || 'ocr.flagrain.cn'}）`,
                    );
                  } catch (err) {
                    setFlagrainMsg(err instanceof Error ? err.message : '檢查更新失敗');
                  } finally {
                    setUpdatingFlagrain(false);
                  }
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <RefreshCw className={`w-3 h-3 ${updatingFlagrain ? 'animate-spin' : ''}`} />
                <span>{updatingFlagrain ? '檢查更新中…' : '立即檢查並更新模型'}</span>
              </button>
            </div>

            <div
              className="rounded-lg px-3 py-2 text-[11px] space-y-1"
              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              {flagrainStatus?.installed ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <span style={{ color: 'var(--emerald)' }}>● 本地 ONNX 就緒</span>
                    <span>模型：{flagrainStatus.activeModel || 'mixocr-latest'}</span>
                    {flagrainStatus.localCommit && <span>Commit：{flagrainStatus.localCommit}</span>}
                    <span style={{ color: 'var(--text-muted)' }}>· 每 12 小時自動檢查 GitHub 更新</span>
                  </div>
                  {flagrainStatus.localCommitMessage && (
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      最新更新：{flagrainStatus.localCommitMessage}
                    </div>
                  )}
                </>
              ) : (
                <div>
                  雲端備援模式（ocr.flagrain.cn）；本機 Mac 啟動後將自動使用本地 ONNX 引擎並追蹤 FlagRain/tangut-mixocr 最新模型。
                </div>
              )}
              {flagrainMsg && (
                <div className="font-mono pt-1" style={{ color: 'var(--accent)' }}>
                  {flagrainMsg}
                </div>
              )}
            </div>
          </section>

          {/* Theme & Reading Typography */}
          <section className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <Palette className="w-3.5 h-3.5" />
              閱讀外觀與字級
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'obsidian', label: '曜石流金 (VākBod)', bg: '#09090b', fg: '#e7c98a' },
                  { id: 'ivory', label: '宣紙象牙', bg: '#f7f4ee', fg: '#211d18' },
                  { id: 'sepia', label: '古籍羊皮', bg: '#efe6d5', fg: '#2c2319' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: t.bg,
                    color: t.fg,
                    borderColor: theme === t.id ? 'var(--accent)' : 'var(--border-strong)',
                    boxShadow: theme === t.id ? '0 0 0 2px var(--accent)' : 'none',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span style={{ color: 'var(--text-secondary)' }}>正文字體大小</span>
                  <span className="font-mono" style={{ color: 'var(--text-primary)' }}>
                    {fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={24}
                  step={1}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span style={{ color: 'var(--text-secondary)' }}>段落行高</span>
                  <span className="font-mono" style={{ color: 'var(--text-primary)' }}>
                    {lineHeight.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={1.45}
                  max={2.3}
                  step={0.05}
                  value={lineHeight}
                  onChange={(e) => setLineHeight(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </div>
          </section>

          {/* Multilingual Philology Font Stacks */}
          <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <Type className="w-3.5 h-3.5" />
              多語古文字字體設定（支援本機字體如 Kailasa / QomolangmaUme / TangutN4694）
            </h3>

            {(
              [
                { key: 'latin', label: '拉丁 / IAST 梵文轉寫字體' },
                { key: 'cjk', label: '繁體中文正文字體' },
                { key: 'devanagari', label: '梵文天城體 (Devanagari)' },
                { key: 'tibetan', label: '古典藏文字體 (Tibetan)' },
                { key: 'tangut', label: '西夏文字體 (Tangut)' },
              ] as const
            ).map((item) => (
              <div key={item.key}>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  {item.label}
                </label>
                <input
                  type="text"
                  value={fonts[item.key]}
                  onChange={(e) => setFonts((prev) => ({ ...prev, [item.key]: e.target.value }))}
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-mono)',
                  }}
                />
              </div>
            ))}
          </section>

          {/* Storage & Google Cloud Hosting Info */}
          {storageInfo && (
            <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3
                className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
                style={{ color: 'var(--accent)' }}
              >
                <HardDrive className="w-3.5 h-3.5" />
                儲存位置與 Google 雲端託管
              </h3>

              <div
                className="rounded-xl border p-3 text-xs space-y-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span style={{ color: 'var(--text-muted)' }}>本機資料目錄：</span>
                  <code className="text-[11px] break-all">{storageInfo.dataDir}</code>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>目前總佔用</div>
                    <div className="font-mono font-semibold mt-0.5">{formatBytes(storageInfo.totalBytes)}</div>
                  </div>
                  <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>純雙語與筆記</div>
                    <div className="font-mono font-semibold mt-0.5">{formatBytes(storageInfo.textAndNotesBytes)}</div>
                  </div>
                  <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>原始 PDF ({storageInfo.pdfCount})</div>
                    <div className="font-mono font-semibold mt-0.5">{formatBytes(storageInfo.pdfBytes)}</div>
                  </div>
                </div>

                {storageInfo.completedPdfCount > 0 && (
                  <button
                    type="button"
                    disabled={purging}
                    onClick={() => void handlePurgePdfs()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer hover:opacity-85 disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'rgba(231, 201, 138, 0.3)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {purging
                        ? '清理中…'
                        : `釋放本機空間：刪除 ${storageInfo.completedPdfCount} 份已譯完的原始 PDF`}
                    </span>
                  </button>
                )}

                {/* Detected Cloud Drives (Google Drive / iCloud Drive) + One-Click Bind */}
                <div
                  className="pt-2.5 border-t space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                      <FolderSync className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      一鍵託管整座書庫至 Google Drive / 雲端硬碟
                    </span>
                    <button
                      type="button"
                      disabled={scanningDrives}
                      onClick={() => void reloadStorageInfo()}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] cursor-pointer hover:opacity-80"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <RefreshCw className={`w-3 h-3 ${scanningDrives ? 'animate-spin' : ''}`} />
                      <span>重新掃描</span>
                    </button>
                  </div>

                  {(() => {
                    const drives = storageInfo.detectedCloudDrives || [];
                    const hasGDrive = drives.some((d) => d.provider === 'google-drive');
                    return (
                      <div className="space-y-2">
                        {!hasGDrive && (
                          <div
                            className="rounded-lg p-2.5 text-[11px] leading-relaxed border space-y-1"
                            style={{
                              backgroundColor: 'var(--gold-soft)',
                              borderColor: 'rgba(251, 191, 36, 0.28)',
                              color: 'var(--gold)',
                            }}
                          >
                            <div>
                              尚未偵測到 <strong>Google Drive 桌面版</strong>掛載目錄。
                            </div>
                            <div>
                              請先安裝{' '}
                              <a
                                href="https://www.google.com/drive/download/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline inline-flex items-center gap-0.5 font-semibold"
                                style={{ color: 'var(--gold)' }}
                              >
                                Google Drive for Desktop
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              ，登入並開啟「串流檔案（Stream files）」模式後，點上方「重新掃描」即可一鍵遷移！
                            </div>
                          </div>
                        )}

                        {drives.map((drive) => {
                          const alreadyBound = storageInfo.dataDir === drive.suggestedPath;
                          return (
                            <div
                              key={drive.suggestedPath}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-lg border"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: alreadyBound
                                  ? 'rgba(52, 211, 153, 0.4)'
                                  : 'var(--border-subtle)',
                              }}
                            >
                              <div className="min-w-0">
                                <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                                  {drive.provider === 'google-drive' ? '☁️ ' : '🍎 '}
                                  {drive.label}
                                </div>
                                <div
                                  className="text-[10px] truncate mt-0.5 font-mono"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {drive.suggestedPath}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={switchingDir || alreadyBound}
                                onClick={() => void handleSwitchDir(drive.suggestedPath)}
                                className="px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                                style={
                                  alreadyBound
                                    ? {
                                        backgroundColor: 'rgba(52, 211, 153, 0.14)',
                                        color: 'var(--emerald)',
                                      }
                                    : {
                                        backgroundColor: 'var(--cta-bg)',
                                        color: 'var(--cta-fg)',
                                      }
                                }
                              >
                                {alreadyBound
                                  ? '✓ 已綁定使用中'
                                  : switchingDir
                                    ? '遷移中…'
                                    : '一鍵遷移並綁定'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Custom Cloud Folder Path */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={customDataDir}
                        onChange={(e) => setCustomDataDir(e.target.value)}
                        placeholder="或貼上自訂雲端資料夾路徑（macOS 如 ~/Library/CloudStorage/.../Vyutpatti-Library；Windows 如 G:\My Drive\Vyutpatti-Library）"
                        className="flex-1 rounded-lg border px-2.5 py-1.5 text-[11px] focus:outline-none"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      />
                      <button
                        type="button"
                        disabled={switchingDir || !customDataDir.trim()}
                        onClick={() => void handleSwitchDir(customDataDir)}
                        className="px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        遷移切換
                      </button>
                    </div>
                    <label
                      className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <input
                        type="checkbox"
                        checked={cleanOldLocal}
                        onChange={(e) => setCleanOldLocal(e.target.checked)}
                        className="accent-[#e7c98a]"
                      />
                      <span>遷移完成後同步移除舊本機副本（徹底釋放 Mac 本機空間）</span>
                    </label>
                  </div>
                </div>

                <div
                  className="pt-2 border-t flex items-start gap-2 text-[11px] leading-relaxed"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <Cloud className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--emerald)' }} />
                  <div className="space-y-1">
                    <div>
                      <strong>自動掃描功能（已全時啟用）：</strong>
                      每 45 秒自動掃描投遞匣 <code>{storageInfo.inboxDir || 'inbox/'}</code>（放入 PDF / .md 自動匯入並套用 HMST 標題）；每 6 小時自動同步 DW&apos;s Blogs 新文章；並自動偵測新掛載的 Google Drive。
                    </div>
                    <div>
                      <strong>Google 雲端語義索引（Gemini File Search）：</strong>
                      {storageInfo.cloudFileSearchStoreName
                        ? `已連結 (${storageInfo.cloudFileSearchStoreName})`
                        : '尚未同步（可於「知識庫」頁一鍵同步至 Google 雲端向量庫）'}
                    </div>
                  </div>
                </div>

                {/* Multi-device LAN Access */}
                <div
                  className="pt-2.5 border-t space-y-2"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <Smartphone className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>在其他設備使用 Vyutpatti（iPad / 手機 / 另一台電腦）</span>
                  </div>
                  {storageInfo.lanUrls && storageInfo.lanUrls.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] m-0" style={{ color: 'var(--text-muted)' }}>
                        同一 Wi-Fi 下，直接用 iPad／手機瀏覽器打開以下網址即可同步閱讀、翻譯與問 Gemini：
                      </p>
                      {storageInfo.lanUrls.map((url) => (
                        <div
                          key={url}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <code className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                            {url}
                          </code>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(url);
                              setCopiedUrl(url);
                              setTimeout(() => setCopiedUrl(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border cursor-pointer"
                            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                          >
                            {copiedUrl === url ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedUrl === url ? '已複製' : '複製網址'}</span>
                          </button>
                        </div>
                      ))}
                      <p className="text-[10.5px] m-0" style={{ color: 'var(--text-muted)' }}>
                        外出跨網路使用：在 Mac 與 iPad／手機安裝免費的 Tailscale，即可隨時隨地加密連回本機使用。
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] m-0" style={{ color: 'var(--text-muted)' }}>
                      服務已監聽 <code>0.0.0.0:3188</code>，連上 Wi-Fi 後此處將自動顯示區網存取網址。
                    </p>
                  )}
                </div>

                {dirError && (
                  <div className="text-[11px]" style={{ color: 'var(--accent)' }}>
                    {dirError}
                  </div>
                )}

                {purgeMsg && (
                  <div className="text-[11px]" style={{ color: 'var(--emerald)' }}>
                    {purgeMsg}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <div
          className="flex items-center justify-between px-5 py-3.5 border-t shrink-0"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <span className="text-xs" style={{ color: 'var(--gold)' }}>
            {savedToast ? '✓ 設定已儲存並即時套用' : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border text-xs cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
            >
              關閉
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              {savedToast ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              <span>{saving ? '儲存中…' : '儲存設定'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
