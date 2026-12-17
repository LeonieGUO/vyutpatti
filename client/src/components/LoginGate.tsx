import { useState, type FormEvent } from 'react';
import { Lock, Loader2, ArrowRight } from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../i18n';

interface LoginGateProps {
  onAuthenticated: () => void;
}

export function LoginGate({ onAuthenticated }: LoginGateProps) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || t('密碼驗證失敗', 'Invalid password'));
      }
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('登入失敗', 'Sign-in failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen w-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* VākBod Atmospheric Background */}
      <div className="bg-stage" aria-hidden="true">
        <div className="bg-manuscript" />
        <div className="bg-aurora" />
      </div>

      <div
        className="glass-panel relative z-10 w-full max-w-md rounded-3xl border p-8 text-center space-y-6"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex justify-end -mt-2 -mr-2">
          <LanguageSwitcher compact />
        </div>
        <div className="flex flex-col items-center space-y-3">
          <div
            className="w-24 h-24 rounded-2xl overflow-hidden border shadow-2xl"
            style={{ borderColor: 'rgba(231, 201, 138, 0.38)' }}
          >
            <img
              src="/vyutpatti-cover.jpg"
              alt="Vyutpatti"
              className="w-full h-full object-cover"
            />
          </div>
          <div
            className="text-xl script-safe"
            style={{
              fontFamily: '"QomolangmaUme", "VyutpattiTibetan", "Kailasa", serif',
              color: 'var(--accent)',
            }}
          >
            བརྡ་དག་རིག་པའི་གླེགས་བམ།
          </div>
          <h1 className="text-3xl font-semibold m-0 vyutpatti-hero-title">Vyutpatti</h1>
          <p className="text-xs m-0" style={{ color: 'var(--text-muted)' }}>
            {t(
              '私人雲端雙語學術閱讀與知識庫 · 請輸入存取密碼',
              'Private Cloud Philological Reader & Knowledge Base · Enter Access Password',
            )}
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-left">
          <div
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-full border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <Lock className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('輸入您的 Vyutpatti 存取密碼…', 'Enter your Vyutpatti access password...')}
              className="flex-1 bg-transparent text-sm focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>

          {error && (
            <div className="text-xs text-center" style={{ color: '#fb7185' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-sm font-semibold cursor-pointer transition hover:opacity-90 disabled:opacity-45"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            <span>{loading ? t('驗證中…', 'Verifying...') : t('進入雲端書庫', 'Enter Cloud Library')}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
