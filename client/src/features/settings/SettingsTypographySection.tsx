import { Palette, Type } from 'lucide-react';
import type { AppSettings } from '../../types';
import { useI18n } from '../../i18n';

interface SettingsTypographySectionProps {
  theme: AppSettings['theme'];
  fontSize: number;
  lineHeight: number;
  fonts: AppSettings['customFonts'];
  onThemeChange: (theme: AppSettings['theme']) => void;
  onFontSizeChange: (size: number) => void;
  onLineHeightChange: (lh: number) => void;
  onFontChange: (key: keyof AppSettings['customFonts'], value: string) => void;
}

export function SettingsTypographySection({
  theme,
  fontSize,
  lineHeight,
  fonts,
  onThemeChange,
  onFontSizeChange,
  onLineHeightChange,
  onFontChange,
}: SettingsTypographySectionProps) {
  const { t } = useI18n();

  return (
    <>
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
              onClick={() => onThemeChange(item.id)}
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
              onChange={(e) => onFontSizeChange(Number(e.target.value))}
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
              onChange={(e) => onLineHeightChange(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>
        </div>
      </section>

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
              onChange={(e) => onFontChange(item.key, e.target.value)}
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
    </>
  );
}
