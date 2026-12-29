import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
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
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  checkLocalTangutGlosserHealthApi,
  fetchFlagrainStatusApi,
  fetchStorageInfo,
  pullWebDavApi,
  purgeCompletedPdfs,
  pushWebDavApi,
  switchStorageDirectory,
  testAiProviderApi,
  testVoxFiguraApi,
  testWebDavApi,
  updateFlagrainModelApi,
  updateSettings,
} from '../api';
import { useModalEscape } from '../hooks/useModalEscape';
import { SettingsScanImportCard } from './settings/SettingsScanImportCard';
import { useI18n } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import { tangutSynth } from '../utils/tangutSynth';
import type { AiProviderId, AppLanguage, AppSettings, FlagrainModelStatus, StorageInfo, VoxFiguraStatus } from '../types';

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
  const confirm = useConfirm();
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(settings.appLanguage || lang);
  const [aiProvider, setAiProvider] = useState<AiProviderId>(settings.aiProvider || 'gemini');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [openaiApiKeyInput, setOpenaiApiKeyInput] = useState('');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(settings.openaiBaseUrl || '');
  const [openaiModel, setOpenaiModel] = useState(settings.openaiModel || 'deepseek-flash');
  const [openaiTranslationModel, setOpenaiTranslationModel] = useState(
    settings.openaiTranslationModel || settings.openaiModel || 'deepseek-flash',
  );
  const [testingProvider, setTestingProvider] = useState(false);
  const [providerTestMsg, setProviderTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [webdavEnabled, setWebdavEnabled] = useState(Boolean(settings.webdavEnabled));
  const [webdavUrl, setWebdavUrl] = useState(settings.webdavUrl || '');
  const [webdavUsername, setWebdavUsername] = useState(settings.webdavUsername || '');
  const [webdavPasswordInput, setWebdavPasswordInput] = useState('');
  const [githubMirrorUrl, setGithubMirrorUrl] = useState(settings.githubMirrorUrl || '');
  const [webdavBusy, setWebdavBusy] = useState<'test' | 'push' | 'pull' | null>(null);
  const [webdavStatusMsg, setWebdavStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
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
  const [voxfiguraEnabled, setVoxfiguraEnabled] = useState(Boolean(settings.voxfiguraEnabled));
  const [voxfiguraUrl, setVoxfiguraUrl] = useState(
    settings.voxfiguraUrl || 'http://127.0.0.1:8766',
  );
  const [voxfiguraTokenInput, setVoxfiguraTokenInput] = useState('');
  const [voxfiguraSynthMode, setVoxfiguraSynthMode] = useState<'neural' | 'physical'>(
    settings.voxfiguraSynthMode === 'physical' ? 'physical' : 'neural',
  );
  const [testingVoxfigura, setTestingVoxfigura] = useState(false);
  const [voxfiguraStatus, setVoxfiguraStatus] = useState<VoxFiguraStatus | null>(null);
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
    setAiProvider(settings.aiProvider || 'gemini');
    setApiKeyInput('');
    setOpenaiApiKeyInput('');
    setOpenaiBaseUrl(settings.openaiBaseUrl || '');
    setOpenaiModel(settings.openaiModel || 'deepseek-flash');
    setOpenaiTranslationModel(settings.openaiTranslationModel || settings.openaiModel || 'deepseek-flash');
    setProviderTestMsg(null);
    setWebdavEnabled(Boolean(settings.webdavEnabled));
    setWebdavUrl(settings.webdavUrl || '');
    setWebdavUsername(settings.webdavUsername || '');
    setWebdavPasswordInput('');
    setGithubMirrorUrl(settings.githubMirrorUrl || '');
    setWebdavStatusMsg(null);
    setDefaultModel(settings.defaultModel);
    setTranslationModel(settings.translationModel);
    setThinkingLevel(settings.defaultThinkingLevel);
    setAdaptiveThinking(settings.adaptiveThinking !== false);
    setEcoTokenMode(settings.ecoTokenMode !== false);
    setLocalTangutEnabled(Boolean(settings.localTangutGlosserEnabled));
    setLocalTangutUrl(settings.localTangutGlosserUrl || 'http://127.0.0.1:8765');
    setVoxfiguraEnabled(Boolean(settings.voxfiguraEnabled));
    setVoxfiguraUrl(settings.voxfiguraUrl || 'http://127.0.0.1:8766');
    setVoxfiguraTokenInput('');
    setVoxfiguraSynthMode(settings.voxfiguraSynthMode === 'physical' ? 'physical' : 'neural');
    setVoxfiguraStatus(null);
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
  }, [open, settings, lang]);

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

  const [exportingBackup, setExportingBackup] = useState(false);

  const handleDownloadBackupSnapshot = async () => {
    if (exportingBackup) return;
    setExportingBackup(true);
    setDirError('');
    setPurgeMsg('');
    try {
      const res = await fetch('/api/storage/backup-snapshot', { credentials: 'include' });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const cd = res.headers.get('content-disposition') || '';
      const fnMatch = cd.match(/filename="([^"]+)"/);
      const filename = fnMatch ? fnMatch[1] : 'vyutpatti-library-backup.zip';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const fileCount = res.headers.get('x-vyutpatti-backup-files') || '';
      setPurgeMsg(
        t(
          `✓ 已匯出書庫快照備份 ${filename}${fileCount ? `（含 ${fileCount} 個檔案，API 金鑰與密碼已自動遮罩）` : ''}`,
          `✓ Exported library snapshot ${filename}${fileCount ? ` (${fileCount} files; API keys & passwords redacted)` : ''}`,
        ),
      );
    } catch (err) {
      setDirError(
        err instanceof Error
          ? err.message
          : t('匯出書庫備份失敗。', 'Failed to export library backup snapshot.'),
      );
    } finally {
      setExportingBackup(false);
    }
  };

  const handleRestoreBackupFile = async (file: File) => {
    if (restoringBackup) return;
    setRestoringBackup(true);
    setDirError('');
    setPurgeMsg('');
    try {
      const previewFd = new FormData();
      previewFd.append('file', file);
      const previewRes = await fetch('/api/storage/restore-snapshot?dryRun=1', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Vyutpatti-Admin': '1' },
        body: previewFd,
      });
      const previewData = await previewRes.json().catch(() => ({}));
      if (!previewRes.ok) {
        throw new Error(previewData.error || `HTTP ${previewRes.status}`);
      }
      const ok = await confirm({
        title: t('確認從備份快照還原書庫', 'Restore Library from Backup Snapshot'),
        message: t(
          `即將從「${file.name}」還原 ${previewData.restoredCount ?? 0} 個書庫檔案（現有本機 API 金鑰與密碼將自動保留，不被覆蓋）。確定繼續嗎？`,
          `Restore ${previewData.restoredCount ?? 0} library files from "${file.name}"? Your existing local API keys and passwords will be preserved. Continue?`,
        ),
        confirmLabel: t('開始還原', 'Restore'),
        danger: false,
      });
      if (!ok) return;

      const applyFd = new FormData();
      applyFd.append('file', file);
      const applyRes = await fetch('/api/storage/restore-snapshot', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Vyutpatti-Admin': '1' },
        body: applyFd,
      });
      const applyData = await applyRes.json().catch(() => ({}));
      if (!applyRes.ok) {
        throw new Error(applyData.error || `HTTP ${applyRes.status}`);
      }
      await reloadStorageInfo();
      onStorageSwitched?.();
      setPurgeMsg(
        t(
          `✓ 已從備份快照成功還原 ${applyData.restoredCount ?? 0} 個檔案（現有 API 金鑰已安全保留）`,
          `✓ Restored ${applyData.restoredCount ?? 0} files from backup snapshot (existing API keys preserved)`,
        ),
      );
    } catch (err) {
      setDirError(
        err instanceof Error
          ? err.message
          : t('還原書庫備份失敗。', 'Failed to restore library backup snapshot.'),
      );
    } finally {
      setRestoringBackup(false);
      if (restoreFileInputRef.current) restoreFileInputRef.current.value = '';
    }
  };

  useModalEscape(open, onClose);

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
      const patch: Partial<AppSettings> & {
        apiKey?: string;
        openaiApiKey?: string;
        webdavPassword?: string;
        voxfiguraToken?: string;
      } = {
        appLanguage,
        aiProvider,
        openaiBaseUrl: openaiBaseUrl.trim(),
        openaiModel: openaiModel.trim(),
        openaiTranslationModel: openaiTranslationModel.trim() || openaiModel.trim(),
        webdavEnabled,
        webdavUrl: webdavUrl.trim(),
        webdavUsername: webdavUsername.trim(),
        githubMirrorUrl: githubMirrorUrl.trim(),
        defaultModel,
        translationModel,
        defaultThinkingLevel: thinkingLevel,
        adaptiveThinking,
        ecoTokenMode,
        localTangutGlosserEnabled: localTangutEnabled,
        localTangutGlosserUrl: localTangutUrl.trim() || 'http://127.0.0.1:8765',
        voxfiguraEnabled,
        voxfiguraUrl: voxfiguraUrl.trim() || 'http://127.0.0.1:8766',
        voxfiguraSynthMode,
        theme,
        fontSize,
        lineHeight,
        customFonts: fonts,
      };
      if (apiKeyInput.trim()) {
        patch.apiKey = apiKeyInput.trim();
      }
      if (openaiApiKeyInput.trim()) {
        patch.openaiApiKey = openaiApiKeyInput.trim();
      }
      if (webdavPasswordInput.trim()) {
        patch.webdavPassword = webdavPasswordInput.trim();
      }
      if (voxfiguraTokenInput.trim()) {
        patch.voxfiguraToken = voxfiguraTokenInput.trim();
      }
      const next = await updateSettings(patch);
      tangutSynth.invalidateVoxFiguraCache();
      onSaved(next);
      setApiKeyInput('');
      setOpenaiApiKeyInput('');
      setWebdavPasswordInput('');
      setVoxfiguraTokenInput('');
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
        role="dialog"
        aria-modal="true"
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

          {/* API Key & Models (Global Gemini + Mainland China OpenAI-Compatible Providers) */}
          <section className="space-y-3">
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <KeyRound className="w-3.5 h-3.5" />
              {t('AI 介面供應商與模型配置', 'AI Provider & Model Configuration')}
            </h3>

            {/* Provider Selector Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(
                settings.aiProviders || [
                  { id: 'gemini' as const, label: 'Google Gemini（官方）', region: 'global' as const, defaultBaseUrl: '', defaultModel: 'gemini-4-neon', models: [], consoleUrl: 'https://aistudio.google.com/apikey', consoleLabel: 'AI Studio', currency: 'USD' as const, labelEn: 'Google Gemini' },
                  { id: 'deepseek' as const, label: 'DeepSeek 深度求索', region: 'china' as const, defaultBaseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-flash', models: [], consoleUrl: 'https://platform.deepseek.com/usage', consoleLabel: 'DeepSeek', currency: 'CNY' as const, labelEn: 'DeepSeek' },
                  { id: 'qwen' as const, label: '阿里雲百煉 Qwen', region: 'china' as const, defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-plus', models: [], consoleUrl: 'https://bailian.console.aliyun.com/', consoleLabel: '百煉', currency: 'CNY' as const, labelEn: 'Qwen' },
                  { id: 'zhipu' as const, label: '智譜清言 GLM', region: 'china' as const, defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4', defaultModel: 'glm-4-plus', models: [], consoleUrl: 'https://open.bigmodel.cn/finance/overview', consoleLabel: '智譜', currency: 'CNY' as const, labelEn: 'Zhipu GLM' },
                  { id: 'moonshot' as const, label: 'Kimi / Moonshot', region: 'china' as const, defaultBaseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'kimi-k2-0711-preview', models: [], consoleUrl: 'https://platform.moonshot.cn/console/account', consoleLabel: 'Moonshot', currency: 'CNY' as const, labelEn: 'Kimi' },
                  { id: 'volcengine' as const, label: '火山方舟 · 豆包', region: 'china' as const, defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3', defaultModel: 'doubao-1-5-pro-32k-250115', models: [], consoleUrl: 'https://console.volcengine.com/ark', consoleLabel: '火山方舟', currency: 'CNY' as const, labelEn: 'Doubao' },
                  { id: 'custom_openai' as const, label: '自訂 OpenAI / Ollama', region: 'custom' as const, defaultBaseUrl: 'http://127.0.0.1:11434/v1', defaultModel: 'gemma4:e2b-it-q4_K_M', models: [], consoleUrl: '', consoleLabel: '自訂', currency: 'CNY' as const, labelEn: 'Custom OpenAI' },
                ]
              ).map((p) => {
                const active = aiProvider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setAiProvider(p.id);
                      setProviderTestMsg(null);
                      if (p.id !== 'gemini') {
                        setOpenaiBaseUrl(p.defaultBaseUrl);
                        setOpenaiModel(p.defaultModel);
                        setOpenaiTranslationModel(p.defaultModel);
                      }
                    }}
                    className="text-left rounded-xl border px-2.5 py-2 transition cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    <div
                      className="text-[11.5px] font-semibold flex items-center justify-between gap-1"
                      style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                    >
                      <span className="truncate">{p.label.replace(/（.*?）/g, '')}</span>
                      {p.region === 'china' && (
                        <span
                          className="shrink-0 px-1 py-0.2 rounded text-[9px]"
                          style={{ backgroundColor: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7' }}
                        >
                          直連
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {aiProvider !== 'gemini' ? (
              (() => {
                const activePreset = (settings.aiProviders || []).find((x) => x.id === aiProvider);
                return (
                  <div
                    className="rounded-xl border p-3.5 space-y-2.5"
                    style={{
                      backgroundColor: 'rgba(52, 211, 153, 0.04)',
                      borderColor: 'rgba(52, 211, 153, 0.25)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold" style={{ color: '#6ee7b7' }}>
                        {activePreset?.label || aiProvider} · 支援論文翻譯、PDF 自動抽字翻譯、助教、知識庫、文獻綜述與 Gloss
                      </span>
                      {activePreset?.consoleUrl && (
                        <a
                          href={activePreset.consoleUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          <span>取得 Key / 檢視帳單</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                        API Key（僅儲存在本機 settings.json，本地 Ollama 可留空）
                      </label>
                      <input
                        type="password"
                        value={openaiApiKeyInput}
                        onChange={(e) => setOpenaiApiKeyInput(e.target.value)}
                        placeholder={
                          settings.hasStoredOpenAiKey
                            ? `已保存 (${settings.maskedOpenAiKey})，留空表示維持不變`
                            : '請貼上 sk-... API Key…'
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

                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                        介面位址 Base URL（相容 OpenAI `/chat/completions`）
                      </label>
                      <input
                        type="text"
                        value={openaiBaseUrl}
                        onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                        placeholder={activePreset?.defaultBaseUrl || 'https://api.deepseek.com/v1'}
                        className="w-full rounded-lg border px-3 py-1.5 text-xs focus:outline-none font-mono"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                          問答／綜述／Gloss 模型 ID
                        </label>
                        {activePreset && activePreset.models.length > 0 && aiProvider !== 'custom_openai' && (
                          <select
                            value={activePreset.models.some((m) => m.id === openaiModel) ? openaiModel : '__custom__'}
                            onChange={(e) => {
                              if (e.target.value !== '__custom__') setOpenaiModel(e.target.value);
                            }}
                            className="w-full rounded-lg border px-2 py-1.5 text-xs mb-1.5"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {activePreset.models.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.label}
                              </option>
                            ))}
                            <option value="__custom__">手動填寫自訂模型 / Endpoint ID…</option>
                          </select>
                        )}
                        <input
                          type="text"
                          value={openaiModel}
                          onChange={(e) => setOpenaiModel(e.target.value)}
                          placeholder="如 deepseek-flash / qwen-plus / ep-xxxx"
                          className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                          論文翻譯專用模型 ID
                        </label>
                        {activePreset && activePreset.models.length > 0 && aiProvider !== 'custom_openai' && (
                          <select
                            value={
                              activePreset.models.some((m) => m.id === openaiTranslationModel)
                                ? openaiTranslationModel
                                : '__custom__'
                            }
                            onChange={(e) => {
                              if (e.target.value !== '__custom__') setOpenaiTranslationModel(e.target.value);
                            }}
                            className="w-full rounded-lg border px-2 py-1.5 text-xs mb-1.5"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {activePreset.models.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.label}
                              </option>
                            ))}
                            <option value="__custom__">手動填寫自訂模型 / Endpoint ID…</option>
                          </select>
                        )}
                        <input
                          type="text"
                          value={openaiTranslationModel}
                          onChange={(e) => setOpenaiTranslationModel(e.target.value)}
                          placeholder="留空則與主力模型相同"
                          className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={testingProvider}
                        onClick={async () => {
                          setTestingProvider(true);
                          setProviderTestMsg(null);
                          try {
                            const res = await testAiProviderApi({
                              provider: aiProvider,
                              baseUrl: openaiBaseUrl,
                              apiKey: openaiApiKeyInput || undefined,
                              model: openaiModel,
                            });
                            setProviderTestMsg({ ok: res.ok, text: res.message });
                          } catch (err) {
                            setProviderTestMsg({
                              ok: false,
                              text: err instanceof Error ? err.message : '測試失敗',
                            });
                          } finally {
                            setTestingProvider(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: 'rgba(52, 211, 153, 0.16)',
                          color: '#6ee7b7',
                        }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${testingProvider ? 'animate-spin' : ''}`} />
                        <span>{testingProvider ? '測試中…' : '測試介面連通性'}</span>
                      </button>
                      {providerTestMsg && (
                        <span
                          className="text-[11px]"
                          style={{ color: providerTestMsg.ok ? '#6ee7b7' : '#fca5a5' }}
                        >
                          {providerTestMsg.ok ? '✓ ' : '✗ '}
                          {providerTestMsg.text}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <>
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
              </>
            )}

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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {t(
                  '西夏語自動萊比錫標註本機模型（Vyutpatti-Tangut-4B / tangut-glosser · 0 Token）',
                  'Local Tangut Leipzig Glossing Engine (Vyutpatti-Tangut-4B / tangut-glosser · 0 Token)',
                )}
              </h3>
              <a
                href="https://github.com/LeonieGUO/vyutpatti-tangut"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-mono underline"
                style={{ color: 'var(--accent)' }}
              >
                vyutpatti-tangut ↗
              </a>
            </div>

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
                  優先呼叫本機西夏語大模型服務進行自動標註（0 API Token）
                </div>
                <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  開啟後，標註西夏文段落時會優先透過 Apple Silicon MLX 本機引擎（支援開源西夏原生模型 Vyutpatti-Tangut-4B 4-bit MLX 與詞典增強 tangut-glosser V5-Distill／V4／V3，整合 GX2024.11、韓／李辭書與個人 grammar_kb 規則）生成 1 對 1 萊比錫標註；若本機服務未啟動則自動回退至雲端模型。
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
                {t(
                  'FlagRain 西夏文混合 OCR 本地引擎（自動同步上游模型）',
                  'FlagRain Local Tangut Hybrid OCR Engine (Auto-Sync Upstream)',
                )}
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
                  {flagrainStatus.cursiveModel?.installed && (
                    <div
                      className="text-[10.5px] pt-1 mt-1 border-t flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono"
                      style={{ borderColor: 'var(--border-subtle)', color: '#c4b5fd' }}
                    >
                      <span>✦ 草書辨識擴展：{flagrainStatus.cursiveModel.version}</span>
                      <span>
                        BabelStone {flagrainStatus.cursiveModel.uniqueCharacters} 字／
                        {flagrainStatus.cursiveModel.totalGlyphExamples} 草書字例
                      </span>
                      {typeof flagrainStatus.cursiveModel.loocvTop1 === 'number' &&
                        typeof flagrainStatus.cursiveModel.baselineTop1 === 'number' && (
                          <span style={{ color: 'var(--emerald)' }}>
                            LOOCV Top-1 {(flagrainStatus.cursiveModel.baselineTop1 * 100).toFixed(1)}% →{' '}
                            {(flagrainStatus.cursiveModel.loocvTop1 * 100).toFixed(1)}%
                            {typeof flagrainStatus.cursiveModel.loocvTop5 === 'number'
                              ? ` · Top-5 ${(flagrainStatus.cursiveModel.loocvTop5 * 100).toFixed(1)}%`
                              : ''}
                          </span>
                        )}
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

          {/* Local VoxFigura Neural Speech Engine Bridge (Optional External Sidecar) */}
          <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <Volume2 className="w-3.5 h-3.5" />
              {t(
                '西夏語高音質本機發音引擎（VoxFigura 外部橋接 · 選用）',
                'Local High-Quality Tangut Voice Engine (VoxFigura Bridge · Optional)',
              )}
            </h3>

            <div
              className="rounded-xl border p-3 space-y-2.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <p className="m-0 leading-relaxed text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                透過本機 HTTP 介面串接您自行安裝的官方{' '}
                <a
                  href="https://github.com/Nephelium/VoxFigura"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                  style={{ color: 'var(--accent)' }}
                >
                  VoxFigura
                </a>{' '}
                引擎（<code>IPA2Tract-Lite + Tract2Vox-Lite</code> 24 kHz 神經聲碼器）。Vyutpatti 保留自有{' '}
                <code>GX202411 / GHC</code> 與龔勳 (2025)「首平最高」調型前端；未啟動 VoxFigura 時將自動秒回退至內建 CHIMERA WASM。
              </p>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={voxfiguraEnabled}
                  onChange={(e) => setVoxfiguraEnabled(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                  在「自動」模式下優先使用本機 VoxFigura 神經人聲引擎
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                    VoxFigura 本機引擎位址（建議 <code>http://127.0.0.1:8766</code>，避開 8765 的 MLX 標註服務）
                  </label>
                  <input
                    type="text"
                    value={voxfiguraUrl}
                    onChange={(e) => setVoxfiguraUrl(e.target.value)}
                    placeholder="http://127.0.0.1:8766"
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                    選用引擎令牌（<code>X-VoxFigura-Engine-Token</code>，若未啟用可留空）
                  </label>
                  <input
                    type="password"
                    value={voxfiguraTokenInput}
                    onChange={(e) => setVoxfiguraTokenInput(e.target.value)}
                    placeholder={settings.hasVoxFiguraToken ? '已儲存令牌（留空維持不變）' : '留空或貼上 .cache/local-engine.token'}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="inline-flex items-center gap-1">
                  {(
                    [
                      { id: 'neural' as const, label: 'Tract2Vox-Lite 神經人聲' },
                      { id: 'physical' as const, label: 'VTL 2.4 物理聲道' },
                    ]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setVoxfiguraSynthMode(m.id)}
                      className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer transition"
                      style={
                        voxfiguraSynthMode === m.id
                          ? {
                              backgroundColor: 'rgba(231, 201, 138, 0.16)',
                              borderColor: 'var(--accent)',
                              color: 'var(--accent)',
                              fontWeight: 500,
                            }
                          : {
                              backgroundColor: 'transparent',
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-muted)',
                            }
                      }
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={testingVoxfigura}
                  onClick={async () => {
                    setTestingVoxfigura(true);
                    setVoxfiguraStatus(null);
                    try {
                      const st = await testVoxFiguraApi({
                        url: voxfiguraUrl.trim() || 'http://127.0.0.1:8766',
                        token: voxfiguraTokenInput.trim() || undefined,
                      });
                      setVoxfiguraStatus(st);
                    } catch (err) {
                      setVoxfiguraStatus({
                        reachable: false,
                        enabled: voxfiguraEnabled,
                        url: voxfiguraUrl.trim() || 'http://127.0.0.1:8766',
                        synthMode: voxfiguraSynthMode,
                        neuralReady: false,
                        physicalReady: false,
                        latencyMs: 0,
                        error: err instanceof Error ? err.message : '連線測試失敗',
                      });
                    } finally {
                      setTestingVoxfigura(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: 'var(--accent)',
                    backgroundColor: 'rgba(231, 201, 138, 0.08)',
                  }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingVoxfigura ? 'animate-spin' : ''}`} />
                  {testingVoxfigura ? '偵測中…' : '測試本機連線'}
                </button>
              </div>

              {voxfiguraStatus && (
                <div
                  className="rounded-lg px-2.5 py-2 text-[11.5px] leading-relaxed"
                  style={{
                    backgroundColor: voxfiguraStatus.reachable
                      ? 'rgba(52, 211, 153, 0.12)'
                      : 'rgba(245, 158, 11, 0.10)',
                    color: voxfiguraStatus.reachable ? '#6ee7b7' : '#fcd34d',
                    border: `1px solid ${
                      voxfiguraStatus.reachable
                        ? 'rgba(52, 211, 153, 0.30)'
                        : 'rgba(245, 158, 11, 0.28)'
                    }`,
                  }}
                >
                  {voxfiguraStatus.reachable ? (
                    <>
                      ✓ 已連線至本機 VoxFigura（{voxfiguraStatus.service || 'vocalcut-engine'} ·{' '}
                      {voxfiguraStatus.latencyMs} ms）｜神經人聲：
                      {voxfiguraStatus.neuralReady ? '就緒' : '未載入'} · VTL 物理：
                      {voxfiguraStatus.physicalReady ? '就緒' : '未載入'}
                    </>
                  ) : (
                    <>
                      尚未偵測到本機 VoxFigura（{voxfiguraStatus.error || '未啟動'}）。
                      {voxfiguraStatus.hint || '請先於本機啟動 VoxFigura 引擎（npm run engine 或桌面版），未啟動時朗讀會自動使用內建 CHIMERA WASM。'}
                    </>
                  )}
                </div>
              )}

              <p className="m-0 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                提示：若您同時啟用本機 MLX 西夏語解讀伺服器（同為 8765 埠），可在啟動 VoxFigura 時改用其他埠號（如 8766）並填入上方欄位。
              </p>
            </div>
          </section>

          {/* Theme & Reading Typography */}
          <section className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 m-0"
              style={{ color: 'var(--accent)' }}
            >
              <Palette className="w-3.5 h-3.5" />
              {t('閱讀外觀與字級', 'Reader Theme & Typography')}
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'obsidian', label: t('曜石流金 (VākBod)', 'Obsidian Gold'), bg: '#09090b', fg: '#e7c98a' },
                  { id: 'ivory', label: t('宣紙象牙', 'Ivory Paper'), bg: '#f7f4ee', fg: '#211d18' },
                  { id: 'sepia', label: t('古籍羊皮', 'Archival Sepia'), bg: '#efe6d5', fg: '#2c2319' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: item.bg,
                    color: item.fg,
                    borderColor: theme === item.id ? 'var(--accent)' : 'var(--border-strong)',
                    boxShadow: theme === item.id ? '0 0 0 2px var(--accent)' : 'none',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span style={{ color: 'var(--text-secondary)' }}>{t('正文字體大小', 'Body Font Size')}</span>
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
                  <span style={{ color: 'var(--text-secondary)' }}>{t('段落行高', 'Line Height')}</span>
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
              {t(
                '多語古文字字體設定（支援本機字體如 Kailasa / QomolangmaUme / TangutN4694）',
                'Philological Script Fonts (Supports Local Kailasa / QomolangmaUme / TangutN4694)',
              )}
            </h3>

            {(
              [
                { key: 'latin', label: t('拉丁 / IAST 梵文轉寫字體', 'Latin / IAST Transliteration Font') },
                { key: 'cjk', label: t('繁體中文正文字體', 'Chinese Body Font') },
                { key: 'devanagari', label: t('梵文天城體 (Devanagari)', 'Sanskrit Devanagari Font') },
                { key: 'tibetan', label: t('古典藏文字體 (Tibetan)', 'Classical Tibetan Font') },
                { key: 'tangut', label: t('西夏文字體 (Tangut)', 'Tangut Script Font') },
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
                {t('儲存位置與 Google 雲端託管', 'Library Storage & Cloud Sync')}
              </h3>

              <div
                className="rounded-xl border p-3 text-xs space-y-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span style={{ color: 'var(--text-muted)' }}>{t('本機資料目錄：', 'Local Data Directory:')}</span>
                  <code className="text-[11px] break-all">{storageInfo.dataDir}</code>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{t('目前總佔用', 'Total Usage')}</div>
                    <div className="font-mono font-semibold mt-0.5">{formatBytes(storageInfo.totalBytes)}</div>
                  </div>
                  <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{t('純雙語與筆記', 'Texts & Notes')}</div>
                    <div className="font-mono font-semibold mt-0.5">{formatBytes(storageInfo.textAndNotesBytes)}</div>
                  </div>
                  <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{t(`原始 PDF (${storageInfo.pdfCount})`, `Source PDFs (${storageInfo.pdfCount})`)}</div>
                    <div className="font-mono font-semibold mt-0.5">{formatBytes(storageInfo.pdfBytes)}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={exportingBackup}
                    onClick={() => void handleDownloadBackupSnapshot()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer hover:opacity-85 disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>
                      {exportingBackup
                        ? t('打包快照中…', 'Packing snapshot…')
                        : t('匯出書庫備份 (.zip)', 'Export Snapshot (.zip)')}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={restoringBackup}
                    onClick={() => restoreFileInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer hover:opacity-85 disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>
                      {restoringBackup
                        ? t('還原快照中…', 'Restoring snapshot…')
                        : t('從備份還原 (.zip)', 'Restore Snapshot (.zip)')}
                    </span>
                  </button>
                  <input
                    ref={restoreFileInputRef}
                    type="file"
                    accept=".zip,application/zip"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleRestoreBackupFile(f);
                    }}
                  />
                </div>

                <SettingsScanImportCard />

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
                        ? t('清理中…', 'Purging…')
                        : t(
                            `釋放本機空間：刪除 ${storageInfo.completedPdfCount} 份已譯完的原始 PDF`,
                            `Free Disk Space: Delete ${storageInfo.completedPdfCount} Completed Source PDF(s)`,
                          )}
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
                      {t('一鍵託管整座書庫至 Google Drive / 雲端硬碟', 'Bind Library to Google Drive / Cloud Storage')}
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
                      <span>{t('重新掃描', 'Rescan')}</span>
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
                  ) : storageInfo.lanEnabled ? (
                    <p className="text-[11px] m-0" style={{ color: 'var(--text-muted)' }}>
                      服務已監聽 <code>{storageInfo.bindHost || '0.0.0.0'}:3188</code>，連上 Wi-Fi 後此處將自動顯示區網存取網址（須同時設定 <code>VYUTPATTI_ACCESS_PASSWORD</code>）。
                    </p>
                  ) : (
                    <p className="text-[11px] m-0" style={{ color: 'var(--text-muted)' }}>
                      為保護私人書庫安全，本機預設僅綁定 <code>127.0.0.1:3188</code>（隔絕公共 Wi-Fi 區網存取）。如需在家庭 Wi-Fi 或 Tailscale 讓 iPad／手機連線，請設定 <code>VYUTPATTI_ALLOW_LAN=1</code> 與 <code>VYUTPATTI_ACCESS_PASSWORD</code> 後重啟。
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

                {/* Mainland China Cloud Sync: WebDAV (Nutstore 堅果雲 / Alist / Nextcloud / NAS) */}
                <div
                  className="rounded-xl border p-3.5 space-y-2.5 mt-3"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                      <Cloud className="w-3.5 h-3.5" />
                      <span>WebDAV 雲端書庫同步（堅果雲 / Alist / Nextcloud / NAS）</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setWebdavEnabled(true);
                        setWebdavUrl('https://dav.jianguoyun.com/dav/Vyutpatti-Library/');
                      }}
                      className="px-2 py-0.5 rounded-md text-[10.5px] border cursor-pointer hover:opacity-85"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                    >
                      填入堅果雲範例
                    </button>
                  </div>
                  <p className="text-[11px] m-0 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    無需 Google Drive 或海外雲端：綁定堅果雲（或 Alist / 群暉 NAS / Nextcloud）WebDAV 後，可跨電腦一鍵上傳與拉取論文、筆記、標籤與西夏語語料庫。
                  </p>
                  <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={webdavEnabled}
                      onChange={(e) => setWebdavEnabled(e.target.checked)}
                    />
                    <span>啟用 WebDAV 雲端同步</span>
                    {settings.webdavLastSyncAt && (
                      <span className="ml-auto font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        上次同步：{new Date(settings.webdavLastSyncAt).toLocaleString()}
                      </span>
                    )}
                  </label>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={webdavUrl}
                      onChange={(e) => setWebdavUrl(e.target.value)}
                      placeholder="WebDAV 目錄位址，如 https://dav.jianguoyun.com/dav/Vyutpatti-Library/"
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={webdavUsername}
                        onChange={(e) => setWebdavUsername(e.target.value)}
                        placeholder="帳號 / 註冊信箱"
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <input
                        type="password"
                        value={webdavPasswordInput}
                        onChange={(e) => setWebdavPasswordInput(e.target.value)}
                        placeholder={
                          settings.hasWebDavPassword
                            ? '已保存應用密碼（留空不變更）'
                            : '第三方應用密碼（堅果雲安全選項產生）'
                        }
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={webdavBusy !== null}
                      onClick={async () => {
                        setWebdavBusy('test');
                        setWebdavStatusMsg(null);
                        try {
                          const r = await testWebDavApi({
                            url: webdavUrl,
                            username: webdavUsername,
                            password: webdavPasswordInput || undefined,
                          });
                          setWebdavStatusMsg({ ok: r.ok, text: r.message });
                        } catch (err) {
                          setWebdavStatusMsg({ ok: false, text: err instanceof Error ? err.message : '測試失敗' });
                        } finally {
                          setWebdavBusy(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer disabled:opacity-50"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    >
                      {webdavBusy === 'test' ? '測試中…' : '測試連線'}
                    </button>
                    <button
                      type="button"
                      disabled={webdavBusy !== null}
                      onClick={async () => {
                        setWebdavBusy('push');
                        setWebdavStatusMsg(null);
                        try {
                          const r = await pushWebDavApi({
                            url: webdavUrl || undefined,
                            username: webdavUsername || undefined,
                            password: webdavPasswordInput || undefined,
                          });
                          setWebdavStatusMsg({
                            ok: true,
                            text: `已上傳 ${r.uploadedCount} 個檔案（${formatBytes(r.totalBytes)}）至 WebDAV`,
                          });
                        } catch (err) {
                          setWebdavStatusMsg({ ok: false, text: err instanceof Error ? err.message : '上傳失敗' });
                        } finally {
                          setWebdavBusy(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7' }}
                    >
                      {webdavBusy === 'push' ? '上傳中…' : '上傳書庫至 WebDAV'}
                    </button>
                    <button
                      type="button"
                      disabled={webdavBusy !== null}
                      onClick={async () => {
                        setWebdavBusy('pull');
                        setWebdavStatusMsg(null);
                        try {
                          const r = await pullWebDavApi({
                            url: webdavUrl || undefined,
                            username: webdavUsername || undefined,
                            password: webdavPasswordInput || undefined,
                          });
                          setWebdavStatusMsg({
                            ok: true,
                            text: `已從 WebDAV 拉取 ${r.downloadedCount} 個檔案（${formatBytes(r.totalBytes)}）`,
                          });
                          onStorageSwitched?.();
                        } catch (err) {
                          setWebdavStatusMsg({ ok: false, text: err instanceof Error ? err.message : '拉取失敗' });
                        } finally {
                          setWebdavBusy(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc' }}
                    >
                      {webdavBusy === 'pull' ? '拉取中…' : '從 WebDAV 拉取書庫'}
                    </button>
                  </div>
                  {webdavStatusMsg && (
                    <div
                      className="text-[11px]"
                      style={{ color: webdavStatusMsg.ok ? '#6ee7b7' : '#fca5a5' }}
                    >
                      {webdavStatusMsg.ok ? '✓ ' : '✗ '}
                      {webdavStatusMsg.text}
                    </div>
                  )}

                  {/* Optional GitHub Release Mirror for Tangut Dictionary Downloads in China */}
                  <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                    <label className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      中國大陸詞典包下載加速鏡像（選填，例如自建 GitHub Release 代理前綴）
                    </label>
                    <input
                      type="text"
                      value={githubMirrorUrl}
                      onChange={(e) => setGithubMirrorUrl(e.target.value)}
                      placeholder="留空則直連 GitHub Releases（例：https://ghfast.top/）"
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        <div
          className="flex items-center justify-between px-5 py-3.5 border-t shrink-0"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <span className="text-xs" style={{ color: 'var(--gold)' }}>
            {savedToast ? t('✓ 設定已儲存並即時套用', '✓ Settings saved and applied') : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border text-xs cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
            >
              {t('關閉', 'Close')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              {savedToast ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              <span>{saving ? t('儲存中…', 'Saving…') : t('儲存設定', 'Save Settings')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
