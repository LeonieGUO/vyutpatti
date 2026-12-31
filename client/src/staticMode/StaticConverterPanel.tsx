import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Loader2 } from 'lucide-react';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';

interface FontMapsJson {
  version?: string;
  jysToUni: Record<string, string>;
  uniToJys: Record<string, string>;
  twTangutToUni: Record<string, string>;
  uniToTwTangut: Record<string, string>;
  twXmxhToUni: Record<string, string>;
  uniToTwXmxh: Record<string, string>;
  lidToUni: Record<string, string>;
  uniToLid: Record<string, string>;
}

type Scheme = 'unicode' | 'jys' | 'tw_tangut' | 'tw_xmxh' | 'lid';

let cachedMaps: FontMapsJson | null = null;

function convertText(input: string, src: Scheme, dst: Scheme, maps: FontMapsJson): string {
  if (!input || src === dst) return input;

  let uni = input;
  if (src === 'lid') {
    uni = input.replace(/L08-(\d{4})/gi, (m, digits: string) => maps.lidToUni[`L08-${digits}`] || m);
  } else if (src !== 'unicode') {
    const table =
      src === 'jys'
        ? maps.jysToUni
        : src === 'tw_tangut'
          ? maps.twTangutToUni
          : maps.twXmxhToUni;
    uni = Array.from(input)
      .map((ch) => table[ch] || ch)
      .join('');
  }

  if (dst === 'unicode') return uni;

  if (dst === 'lid') {
    return Array.from(uni)
      .map((ch) => maps.uniToLid[ch] || ch)
      .join(' ');
  }
  const outTable =
    dst === 'jys'
      ? maps.uniToJys
      : dst === 'tw_tangut'
        ? maps.uniToTwTangut
        : maps.uniToTwXmxh;
  return Array.from(uni)
    .map((ch) => outTable[ch] || ch)
    .join('');
}

export function StaticConverterPanel({
  initialInput = '',
  onLookupText,
}: {
  initialInput?: string;
  onLookupText?: (text: string) => void;
}) {
  const { t } = useI18n();
  const [maps, setMaps] = useState<FontMapsJson | null>(cachedMaps);
  const [src, setSrc] = useState<Scheme>(initialInput ? 'unicode' : 'lid');
  const [dst, setDst] = useState<Scheme>(initialInput ? 'lid' : 'unicode');
  const [input, setInput] = useState(initialInput);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialInput) {
      setSrc('unicode');
      setDst('lid');
      setInput(initialInput);
    }
  }, [initialInput]);

  useEffect(() => {
    if (cachedMaps) return;
    let alive = true;
    void fetch(webdataUrl('font_maps.json'))
      .then((r) => r.json() as Promise<FontMapsJson>)
      .then((data) => {
        cachedMaps = data;
        if (alive) setMaps(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const output = useMemo(() => {
    if (!maps || !input) return '';
    return convertText(input, src, dst, maps);
  }, [maps, input, src, dst]);

  const stats = useMemo(() => {
    const inChars = Array.from(input);
    const outChars = Array.from(output);
    const tangutOut = outChars.filter((ch) => {
      const cp = ch.codePointAt(0) || 0;
      return (cp >= 0x17000 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f);
    }).length;
    return { inLen: inChars.length, outLen: outChars.length, tangutOut };
  }, [input, output]);

  const schemes: Array<{ id: Scheme; zh: string; en: string }> = [
    { id: 'unicode', zh: 'Unicode 西夏文', en: 'Unicode Tangut' },
    { id: 'jys', zh: '景永時 JYS / XXZT', en: 'Jing Yongshi (JYS)' },
    { id: 'tw_tangut', zh: '台灣 tangut', en: 'Taiwan tangut' },
    { id: 'tw_xmxh', zh: '台灣新明細黑 PUA', en: 'Taiwan XMXH PUA' },
    { id: 'lid', zh: '李範文 L08-xxxx', en: 'Li Fanwen L08-xxxx' },
  ];

  const samples: Array<{ labelZh: string; labelEn: string; src: Scheme; dst: Scheme; text: string }> = [
    { labelZh: '示例：L08 → Unicode', labelEn: 'Sample: L08 → Unicode', src: 'lid', dst: 'unicode', text: 'L08-0001 L08-0002 L08-0003' },
    { labelZh: '示例：Unicode → L08', labelEn: 'Sample: Unicode → L08', src: 'unicode', dst: 'lid', text: '𗫂𗃣𘄴𗑾' },
    { labelZh: '示例：Unicode → 景永時 JYS', labelEn: 'Sample: Unicode → JYS', src: 'unicode', dst: 'jys', text: '𗢳𗗚𗵃𘟙' },
  ];

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (!maps) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入西夏字體對照表中…', 'Loading Tangut font maps…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
            {t('西夏語字體雙向轉碼器（純靜態離線）', 'Tangut Font Converter (Zero-Backend)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t('支援景永時、台灣 tangut、XMXH PUA、L08 與 Unicode 西夏文無損互轉', 'Lossless conversion across JYS, Taiwan tangut, XMXH PUA, L08 & Unicode Tangut')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={src}
            onChange={(e) => setSrc(e.target.value as Scheme)}
            className="rounded-lg px-2.5 py-1.5 border"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            {schemes.map((s) => (
              <option key={s.id} value={s.id}>{t(s.zh, s.en)}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setSrc(dst);
              setDst(src);
            }}
            className="ghost-btn p-1.5 cursor-pointer"
            title={t('交換方向', 'Swap direction')}
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
          <select
            value={dst}
            onChange={(e) => setDst(e.target.value as Scheme)}
            className="rounded-lg px-2.5 py-1.5 border"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            {schemes.map((s) => (
              <option key={s.id} value={s.id}>{t(s.zh, s.en)}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {samples.map((s) => (
          <button
            key={s.labelEn}
            type="button"
            onClick={() => {
              setSrc(s.src);
              setDst(s.dst);
              setInput(s.text);
            }}
            className="px-2.5 py-1 rounded-lg border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            {t(s.labelZh, s.labelEn)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={7}
          placeholder={t('貼上待轉換文字（例如：L08-0001 或 𗫂𗃣𘄴𗑾）…', 'Paste Tangut text to convert (e.g. L08-0001 or 𗫂𗃣𘄴𗑾)…')}
          className="w-full rounded-xl p-3 text-base border focus:outline-none script-safe"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
            fontFamily: "'TangutN4694', serif",
          }}
        />
        <div className="relative">
          <textarea
            readOnly
            value={output}
            rows={7}
            placeholder={t('即時轉換結果…', 'Converted output…')}
            className="w-full rounded-xl p-3 text-base border focus:outline-none script-safe"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
              fontFamily: "'TangutN4694', serif",
            }}
          />
          {output && (
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
              {onLookupText && stats.tangutOut > 0 && (
                <button
                  type="button"
                  onClick={() => onLookupText(output)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-accent)', color: 'var(--accent)' }}
                >
                  <span>{t('查詞 →', 'Lookup →')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--accent)' }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1" style={{ color: 'var(--text-muted)' }}>
        <span>
          {t(
            '純瀏覽器版提供即時雙向純文字轉碼；需保留表格／註腳版面的 .docx 與 PDF 批次轉檔請使用本機桌面版。',
            'Online edition performs instant offline text conversion; use the local Desktop edition for layout-preserving .docx / PDF batch conversion.',
          )}
        </span>
        {input && (
          <span className="font-mono" style={{ color: 'var(--accent)' }}>
            {t(`輸入 ${stats.inLen} 字 → 輸出 ${stats.outLen} 字（含 Unicode 西夏字 ${stats.tangutOut}）`, `${stats.inLen} in → ${stats.outLen} out (${stats.tangutOut} Tangut)`)}
          </span>
        )}
      </div>
    </div>
  );
}
