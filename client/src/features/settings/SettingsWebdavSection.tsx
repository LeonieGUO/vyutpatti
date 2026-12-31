import { useState } from 'react';
import { Cloud } from 'lucide-react';
import { pullWebDavApi, pushWebDavApi, testWebDavApi } from '../../api';
import type { AppSettings } from '../../types';

interface SettingsWebdavSectionProps {
  settings: AppSettings;
  webdavEnabled: boolean;
  webdavUrl: string;
  webdavUsername: string;
  webdavPasswordInput: string;
  githubMirrorUrl: string;
  formatBytes: (bytes: number) => string;
  onWebdavEnabledChange: (val: boolean) => void;
  onWebdavUrlChange: (val: string) => void;
  onWebdavUsernameChange: (val: string) => void;
  onWebdavPasswordChange: (val: string) => void;
  onGithubMirrorUrlChange: (val: string) => void;
  onStorageSwitched?: () => void;
}

export function SettingsWebdavSection({
  settings,
  webdavEnabled,
  webdavUrl,
  webdavUsername,
  webdavPasswordInput,
  githubMirrorUrl,
  formatBytes,
  onWebdavEnabledChange,
  onWebdavUrlChange,
  onWebdavUsernameChange,
  onWebdavPasswordChange,
  onGithubMirrorUrlChange,
  onStorageSwitched,
}: SettingsWebdavSectionProps) {
  const [webdavBusy, setWebdavBusy] = useState<'test' | 'push' | 'pull' | null>(null);
  const [webdavStatusMsg, setWebdavStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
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
            onWebdavEnabledChange(true);
            onWebdavUrlChange('https://dav.jianguoyun.com/dav/Vyutpatti-Library/');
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
          onChange={(e) => onWebdavEnabledChange(e.target.checked)}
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
          onChange={(e) => onWebdavUrlChange(e.target.value)}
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
            onChange={(e) => onWebdavUsernameChange(e.target.value)}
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
            onChange={(e) => onWebdavPasswordChange(e.target.value)}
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
        <div className="text-[11px]" style={{ color: webdavStatusMsg.ok ? '#6ee7b7' : '#fca5a5' }}>
          {webdavStatusMsg.ok ? '✓ ' : '✗ '}
          {webdavStatusMsg.text}
        </div>
      )}

      <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
        <label className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
          中國大陸詞典包下載加速鏡像（選填，例如自建 GitHub Release 代理前綴）
        </label>
        <input
          type="text"
          value={githubMirrorUrl}
          onChange={(e) => onGithubMirrorUrlChange(e.target.value)}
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
  );
}
