import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileImage, FolderOpen, Loader2, ShieldAlert, Upload } from 'lucide-react';
import {
  fetchTangutDictBootstrapStatusApi,
  importTangutScanDbApi,
  type TangutDictBootstrapStatus,
} from '../../api/tangutAndSyntax';
import { useI18n } from '../../i18n';

export function SettingsScanImportCard() {
  const { t } = useI18n();
  const [status, setStatus] = useState<TangutDictBootstrapStatus | null>(null);
  const [importing, setImporting] = useState<'han' | 'li' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const hanFileRef = useRef<HTMLInputElement | null>(null);
  const liFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void fetchTangutDictBootstrapStatusApi()
      .then((s) => setStatus(s))
      .catch(() => undefined);
  }, []);

  const handleImportFile = async (dict: 'han' | 'li', file: File) => {
    setImporting(dict);
    setMessage(null);
    try {
      const res = await importTangutScanDbApi(dict, file);
      setStatus(res.status);
      setMessage({
        ok: true,
        text: t(
          `已成功匯入本機掃描庫 ${res.targetFile}（共 ${res.pageCount.toLocaleString()} 頁，${(res.sizeBytes / (1024 * 1024)).toFixed(1)} MB）。`,
          `Imported local scan pack ${res.targetFile} (${res.pageCount.toLocaleString()} pages, ${(res.sizeBytes / (1024 * 1024)).toFixed(1)} MB).`,
        ),
      });
    } catch (err) {
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : t('匯入失敗', 'Import failed'),
      });
    } finally {
      setImporting(null);
    }
  };

  return (
    <div
      className="rounded-xl p-3.5 space-y-2.5"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileImage className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <div>
            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {t('本機自備辭書掃描圖庫（版權合規匯入）', 'User-Supplied Dictionary Scan Packs (Local Only)')}
            </div>
            <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t(
                '為遵守出版物版權規範，Vyutpatti 不公開分發原書掃描頁。若您合法持有原書並已自製本機 SQLite 掃描圖庫，可在此匯入至 ~/.vyutpatti-dictionaries/ 供本機離線查閱。',
                'To respect publisher copyrights, scanned dictionary pages are not distributed by Vyutpatti. Import your own locally prepared SQLite scan packs into ~/.vyutpatti-dictionaries/ for offline viewing.',
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <div
          className="rounded-lg p-2.5 flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
        >
          <div className="min-w-0">
            <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
              {t('韓小忙《西夏文詞典》掃描庫', 'Han Xiaomang Scan Pack')}
            </div>
            <div className="font-mono text-[10px] mt-0.5 flex items-center gap-1">
              {status?.hanPagesReady ? (
                <span style={{ color: 'var(--status-verified-fg)' }} className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  {t('本機已就緒', 'Local pack ready')}
                </span>
              ) : (
                <span style={{ color: 'var(--text-muted)' }} className="inline-flex items-center gap-1">
                  <FolderOpen className="w-3 h-3" />
                  han_xiaomang_pages.sqlite
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={importing !== null}
            onClick={() => hanFileRef.current?.click()}
            className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
            style={{ color: 'var(--accent)' }}
          >
            {importing === 'han' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            <span>{status?.hanPagesReady ? t('更換', 'Replace') : t('匯入 .sqlite', 'Import')}</span>
          </button>
          <input
            ref={hanFileRef}
            type="file"
            accept=".sqlite,.db"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile('han', f);
              e.target.value = '';
            }}
          />
        </div>

        <div
          className="rounded-lg p-2.5 flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
        >
          <div className="min-w-0">
            <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
              {t('李範文《簡明夏漢字典》掃描庫', 'Li Fanwen Scan Pack')}
            </div>
            <div className="font-mono text-[10px] mt-0.5 flex items-center gap-1">
              {status?.liPagesReady ? (
                <span style={{ color: 'var(--status-verified-fg)' }} className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  {t('本機已就緒', 'Local pack ready')}
                </span>
              ) : (
                <span style={{ color: 'var(--text-muted)' }} className="inline-flex items-center gap-1">
                  <FolderOpen className="w-3 h-3" />
                  li_fanwen_pages.sqlite
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={importing !== null}
            onClick={() => liFileRef.current?.click()}
            className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
            style={{ color: '#7dd3fc' }}
          >
            {importing === 'li' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            <span>{status?.liPagesReady ? t('更換', 'Replace') : t('匯入 .sqlite', 'Import')}</span>
          </button>
          <input
            ref={liFileRef}
            type="file"
            accept=".sqlite,.db"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile('li', f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {message && (
        <div
          className="rounded-lg px-2.5 py-1.5 text-[11px] flex items-start gap-1.5"
          style={{
            backgroundColor: message.ok ? 'var(--status-verified-bg)' : 'rgba(239, 68, 68, 0.12)',
            color: message.ok ? 'var(--status-verified-fg)' : '#fca5a5',
          }}
        >
          {message.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
          <span>{message.text}</span>
        </div>
      )}
    </div>
  );
}
