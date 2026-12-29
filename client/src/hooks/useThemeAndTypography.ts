import { useEffect } from 'react';
import type { AppSettings } from '../types';

/**
 * Applies Vyutpatti theme (`obsidian` / `ivory` / `sepia`), reader font size,
 * line height, and unicode-range-scoped philological font stacks onto `:root`.
 */
export function useThemeAndTypography(settings: AppSettings): void {
  useEffect(() => {
    const activeTheme =
      settings.theme === 'ivory' || settings.theme === 'sepia' ? settings.theme : 'obsidian';
    document.documentElement.setAttribute('data-theme', activeTheme);
    const root = document.documentElement.style;
    root.setProperty('--reader-font-size', `${settings.fontSize || 17}px`);
    root.setProperty('--reader-line-height', String(settings.lineHeight || 1.85));
    const f = settings.customFonts;
    if (f) {
      // Always place unicode-range-scoped Tibetan, Devanagari & Tangut fonts first so complex script shaping is never hijacked
      const tib =
        f.tibetan.replace(/['"]?Noto Serif Tibetan['"]?\s*,?\s*/gi, '').trim() ||
        "'Kailasa', 'QomolangmaUme'";
      root.setProperty(
        '--font-source-stack',
        `'VyutpattiTibetan', 'VyutpattiDevanagari', 'TangutN4694', ${f.latin}, ${f.devanagari}, ${tib}, ${f.tangut}, ${f.cjk}, serif`,
      );
      root.setProperty(
        '--font-zh-stack',
        `'VyutpattiTibetan', 'VyutpattiDevanagari', 'TangutN4694', ${f.cjk}, ${f.latin}, ${f.devanagari}, ${tib}, ${f.tangut}, serif`,
      );
    }
  }, [settings]);
}
