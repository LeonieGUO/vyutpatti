import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  scopeLabel?: string;
  onResetHome?: () => void;
  resetKey?: string | number;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * React Error Boundary isolating runtime rendering crashes inside individual workspace
 * modules or the root shell so a malformed record never white-screens the entire workbench.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : String(error || 'Unknown error');
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Vyutpatti ErrorBoundary]', this.props.scopeLabel || 'root', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[280px] h-full w-full flex items-center justify-center p-6">
        <div
          className="max-w-lg w-full rounded-2xl border p-6 space-y-4"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--status-danger-bg, rgba(239, 68, 68, 0.14))',
                color: 'var(--status-danger-fg, #f87171)',
              }}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-[15px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                {this.props.scopeLabel
                  ? `「${this.props.scopeLabel}」模組渲染時發生錯誤`
                  : '工作台畫面渲染時發生未預期錯誤'}
              </h2>
              <p className="text-[12px] leading-relaxed m-0" style={{ color: 'var(--text-muted)' }}>
                您的本機書庫與詞庫資料均不受影響。可嘗試重新載入此模組，或返回首頁繼續其他工作。
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <details className="text-[11px]">
              <summary className="cursor-pointer select-none" style={{ color: 'var(--text-secondary)' }}>
                檢視技術錯誤訊息
              </summary>
              <pre
                className="mt-2 p-2.5 rounded-lg overflow-auto max-h-36 text-[11px] font-mono whitespace-pre-wrap break-words m-0"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {this.state.errorMessage}
              </pre>
            </details>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重新載入此模組</span>
            </button>
            {this.props.onResetHome && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '' });
                  this.props.onResetHome?.();
                }}
                className="ghost-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs cursor-pointer"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Home className="w-3.5 h-3.5" />
                <span>返回首頁</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
