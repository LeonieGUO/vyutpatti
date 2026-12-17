import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Globe } from 'lucide-react';
import type { AppLanguage } from './types';

const STORAGE_KEY = 'vyutpatti_app_language';

function readInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'zh';
}

interface I18nContextValue {
  lang: AppLanguage;
  isEn: boolean;
  setLang: (next: AppLanguage) => void;
  t: (zh: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'zh',
  isEn: false,
  setLang: () => undefined,
  t: (zh) => zh,
});

export function I18nProvider({
  children,
  externalLang,
  onPersistLang,
}: {
  children: ReactNode;
  externalLang?: AppLanguage;
  onPersistLang?: (next: AppLanguage) => void;
}) {
  const [lang, setLangState] = useState<AppLanguage>(readInitialLanguage);

  useEffect(() => {
    if (externalLang === 'en' || externalLang === 'zh') {
      setLangState(externalLang);
      try {
        localStorage.setItem(STORAGE_KEY, externalLang);
      } catch {
        // ignore
      }
    }
  }, [externalLang]);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant';
    document.title =
      lang === 'en'
        ? 'Vyutpatti · Philological Reader & Tangut Workbench'
        : 'Vyutpatti · 語文學雙語閱讀器與西夏語工作台';
  }, [lang]);

  const setLang = useCallback(
    (next: AppLanguage) => {
      setLangState(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore
      }
      onPersistLang?.(next);
    },
    [onPersistLang],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      isEn: lang === 'en',
      setLang,
      t: (zh: string, en: string) => (lang === 'en' ? en : zh),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function LanguageSwitcher({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      className={`apple-segmented inline-flex items-center shrink-0 ${className}`}
      role="group"
      aria-label={t('切換系統與翻譯語言', 'Switch Interface & Translation Language')}
      title={t(
        '切換全站介面與 AI 翻譯／標註目標語言（中文 ↔ English）',
        'Switch full UI & AI translation/gloss target language (Chinese ↔ English)',
      )}
    >
      {!compact && <Globe className="w-3 h-3 ml-1.5 mr-0.5 opacity-60 shrink-0" />}
      <button
        type="button"
        onClick={() => setLang('zh')}
        data-active={lang === 'zh'}
        className="apple-segmented-item px-2 py-0.5 text-[11px] font-medium cursor-pointer"
      >
        中文
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        data-active={lang === 'en'}
        className="apple-segmented-item px-2 py-0.5 text-[11px] font-medium cursor-pointer"
      >
        EN
      </button>
    </div>
  );
}
