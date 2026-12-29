import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from '../i18n';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export interface ConfirmDialogViewProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialogView({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmDialogViewProps) {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4"
        style={{
          background: 'var(--bg-elevated, var(--bg-surface))',
          border: '1px solid var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              background: danger
                ? 'var(--status-danger-bg, rgba(239,68,68,0.14))'
                : 'var(--accent-soft, rgba(180,130,60,0.14))',
              color: danger ? 'var(--status-danger-fg, #f87171)' : 'var(--accent)',
            }}
          >
            <AlertTriangle className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id={titleId} className="text-[15px] font-semibold leading-snug">
              {title}
            </h3>
            <p
              id={descId}
              className="mt-1.5 text-[13px] leading-relaxed whitespace-pre-wrap"
              style={{ color: 'var(--text-secondary)' }}
            >
              {message}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer transition-opacity hover:opacity-85"
            style={{
              background: 'var(--bg-subtle)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={
              danger
                ? {
                    background: '#dc2626',
                    color: '#ffffff',
                    border: '1px solid #ef4444',
                  }
                : {
                    background: 'var(--accent)',
                    color: '#ffffff',
                    border: '1px solid var(--accent)',
                  }
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((input) => {
    const options: ConfirmOptions = typeof input === 'string' ? { message: input } : input;
    return new Promise<boolean>((resolve) => {
      if (resolverRef.current) {
        resolverRef.current(false);
      }
      resolverRef.current = resolve;
      setPending({ options, resolve });
    });
  }, []);

  const settle = useCallback((result: boolean) => {
    const r = resolverRef.current;
    resolverRef.current = null;
    setPending(null);
    if (r) r(result);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialogView
        open={Boolean(pending)}
        title={pending?.options.title || t('確認操作', 'Confirm Action')}
        message={pending?.options.message || ''}
        confirmLabel={
          pending?.options.confirmLabel ||
          (pending?.options.danger === false ? t('確認', 'Confirm') : t('確定刪除／執行', 'Confirm'))
        }
        cancelLabel={pending?.options.cancelLabel || t('取消', 'Cancel')}
        danger={pending?.options.danger !== false}
        onConfirm={() => settle(true)}
        onCancel={() => settle(false)}
      />
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (ctx) return ctx;
  return async (input) => {
    const msg = typeof input === 'string' ? input : input.message;
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return window.confirm(msg);
    }
    return false;
  };
}
