import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  ExternalLink,
  GitCommitHorizontal,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { applyAppUpdateApi, fetchAppUpdateStatus } from '../api';
import { useModalEscape } from '../hooks/useModalEscape';
import { useI18n } from '../i18n';
import type { AppUpdateStatus } from '../types';

interface AppUpdateModalProps {
  open: boolean;
  status: AppUpdateStatus | null;
  onStatusChange: (next: AppUpdateStatus) => void;
  onClose: () => void;
}

export function AppUpdateModal({
  open,
  status,
  onStatusChange,
  onClose,
}: AppUpdateModalProps) {
  const { t } = useI18n();
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [stageMessage, setStageMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
  }, [open]);

  // Poll live server stage while update is running
  useEffect(() => {
    if (!updating || restarting) return;
    const timer = window.setInterval(async () => {
      try {
        const live = await fetchAppUpdateStatus(false);
        if (live.updateMessage) setStageMessage(live.updateMessage);
      } catch {
        // Server may already be restarting
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [updating, restarting]);

  useModalEscape(open, onClose, updating || restarting);

  if (!open) return null;

  const handleCheckNow = async () => {
    setChecking(true);
    setError(null);
    try {
      const fresh = await fetchAppUpdateStatus(true);
      onStatusChange(fresh);
      if (fresh.error) setError(fresh.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('無法連線至 GitHub 檢查更新。', 'Failed to check GitHub for updates.'));
    } finally {
      setChecking(false);
    }
  };

  const waitForRestartAndReload = () => {
    setRestarting(true);
    setStageMessage(t('更新已完成，正在重啟本機服務並自動重新整理…', 'Update applied! Restarting local server and reloading…'));
    let attempts = 0;
    const poll = window.setInterval(async () => {
      attempts += 1;
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok && attempts >= 2) {
          window.clearInterval(poll);
          window.location.reload();
        }
      } catch {
        // Expected while server restarts
      }
      if (attempts >= 45) {
        window.clearInterval(poll);
        setRestarting(false);
        setUpdating(false);
        setError(
          t(
            '服務重啟時間較長，請手動重新整理頁面（Cmd+R / F5）。',
            'Restart took longer than expected — please refresh the page manually.',
          ),
        );
      }
    }, 1000);
  };

  const handleApplyUpdate = async () => {
    if (updating || restarting) return;
    setUpdating(true);
    setError(null);
    setStageMessage(t('正在從 GitHub 拉取最新程式碼並編譯…', 'Pulling latest code from GitHub and rebuilding…'));
    try {
      const res = await applyAppUpdateApi();
      if (res.status) onStatusChange(res.status);
      if (!res.ok) {
        setError(res.error || t('更新失敗，請稍後再試。', 'Update failed.'));
        setUpdating(false);
        return;
      }
      if (res.willRestart) {
        waitForRestartAndReload();
      } else {
        setUpdating(false);
        setStageMessage(t('更新完成！', 'Update complete!'));
      }
    } catch (err) {
      // If connection dropped right after server initiated restart, wait for reload
      const msg = err instanceof Error ? err.message : '';
      if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
        waitForRestartAndReload();
        return;
      }
      setError(msg || t('更新過程發生錯誤。', 'An error occurred during update.'));
      setUpdating(false);
    }
  };

  const busy = updating || restarting;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.58)', backdropFilter: 'blur(6px)' }}
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: status?.hasUpdate ? 'var(--emerald-soft, rgba(16,185,129,0.14))' : 'var(--accent-soft)',
                color: status?.hasUpdate ? 'var(--emerald)' : 'var(--accent)',
              }}
            >
              <ArrowUpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold leading-tight">
                {status?.hasUpdate
                  ? t(`發現 Vyutpatti 新版本（+${status.behindCount} 項更新）`, `Vyutpatti Update Available (+${status.behindCount})`)
                  : t('Vyutpatti 本機版更新', 'Vyutpatti Local Update')}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                v{status?.currentVersion || '—'}
                {status?.localSha ? ` · ${status.localSha}` : ''}
                {status?.hasUpdate && status?.remoteSha ? ` → ${status.remoteSha}` : ''}
                {status?.branch ? ` (${status.branch})` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="ghost-btn p-1.5 rounded-lg cursor-pointer disabled:opacity-40"
            title={t('關閉', 'Close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status banner */}
        {busy ? (
          <div
            className="rounded-xl border px-3.5 py-3 flex items-center gap-3 text-xs"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--text-primary)',
            }}
          >
            <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
            <div className="space-y-0.5">
              <div className="font-medium">{stageMessage || t('正在更新中…', 'Updating…')}</div>
              <div style={{ color: 'var(--text-muted)' }}>
                {t('更新完成後將自動重啟並重新整理頁面，不會影響您的文獻書庫。', 'The app will restart and reload automatically; your library data is untouched.')}
              </div>
            </div>
          </div>
        ) : status?.hasUpdate ? (
          <div className="space-y-2">
            <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t('GitHub 最新更新內容：', 'Latest commits on GitHub:')}
            </div>
            <div
              className="rounded-xl border divide-y max-h-48 overflow-y-auto text-xs"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {status.commits.map((c) => (
                <div
                  key={c.sha}
                  className="px-3 py-2 flex items-start gap-2"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <GitCommitHorizontal className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-60" />
                  <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--accent)' }}>
                    {c.sha}
                  </span>
                  <span className="flex-1 leading-snug break-words">{c.message}</span>
                </div>
              ))}
            </div>
            {status.dirtyTrackedFiles > 0 && (
              <div
                className="rounded-lg px-3 py-2 text-[11.5px] flex items-start gap-2"
                style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
              >
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  {t(
                    `偵測到 ${status.dirtyTrackedFiles} 個本機修改檔案，更新時將自動暫存（autostash）並合併。`,
                    `${status.dirtyTrackedFiles} locally modified file(s) detected — will autostash safely during update.`,
                  )}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div
            className="rounded-xl border px-3.5 py-3 flex items-center gap-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--emerald)' }} />
            <span>
              {t(
                '您的本機版 Vyutpatti 已是 GitHub 最新版本。',
                'Your local Vyutpatti is already up to date with GitHub.',
              )}
            </span>
          </div>
        )}

        {error && (
          <div
            className="rounded-xl border px-3 py-2 text-xs break-words"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              borderColor: 'rgba(239, 68, 68, 0.35)',
              color: '#f87171',
            }}
          >
            {error}
          </div>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <a
            href={status?.repoUrl || 'https://github.com/LeonieGUO/vyutpatti'}
            target="_blank"
            rel="noreferrer"
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>GitHub</span>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={checking || busy}
              onClick={() => void handleCheckNow()}
              className="ghost-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? t('檢查中…', 'Checking…') : t('立即檢查', 'Check Now')}</span>
            </button>

            {status?.hasUpdate && status?.canOneClickUpdate && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleApplyUpdate()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--emerald)',
                  color: '#08130e',
                }}
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                )}
                <span>{busy ? t('更新中…', 'Updating…') : t('一鍵更新並重啟', 'Update & Restart')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
