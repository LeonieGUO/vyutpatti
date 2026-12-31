import { useState } from 'react';
import { Check, Command, Copy, ExternalLink, Search } from 'lucide-react';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';

const SHOWCASE_GLOSS_TOKENS: Array<[string, string, string]> = [
  ['𗥃𗰗', 'rllər¹-ġha̱h²', '四十·種(CLF)'],
  ['𘋠', 'mə̱²', '空'],
  ['𗲠', 'ŋa̱¹', '勝幢'],
  ['𘞃', 'dźoṃ¹', '要門'],
  ['𘄴𗑾', 'tshi¹-ŋŋwu̱¹', '口訣(མན་ངག)'],
];

const BENCHMARK_ROWS = [
  { zh: '40 題幻覺防禦探針 ↑', en: '40-Item Hallucination Probes ↑', v2: '25.13%', v3: '98.25%', v31: '98.25% (0% 偽造碼位)' },
  { zh: '80 題佛典行文零樣本翻譯', en: '80-Item Buddhist Running-Text', v2: '52.01%', v3: '54.11%', v31: '54.22% (RAG 58.25%)' },
  { zh: '佛教詞彙庫 v2.3 留出集 (60)', en: 'Held-Out Buddhist Lexicon (60)', v2: '52.65%', v3: '61.28%', v31: '61.80%' },
  { zh: '動詞形態 v3.2 留出集 (40)', en: 'Held-Out Verb Morphology (40)', v2: '58.53%', v3: '61.25%', v31: '60.62%' },
  { zh: 'Vyutpatti-Tangut-OCR v5.1 (8,675 行)', en: 'Vyutpatti-Tangut-OCR v5.1 (8,675 lines)', v2: 'v4.8', v3: 'Strict CER 7.91%', v31: 'Exact 76.58% · 16px −32.4% Errs' },
];

const RELATED_RESOURCES = [
  { zh: '古今文字集成（西夏文）', en: 'CCAMC · Tangut Script', host: 'ccamc.co', url: 'https://ccamc.co/tangut.php' },
  { zh: '魏安（BabelStone）《文海》與西夏文', en: 'Andrew West (BabelStone) · Tangut', host: 'babelstone.co.uk', url: 'https://www.babelstone.co.uk/Tangut/' },
  { zh: 'FlagRain/Tangut-dictionary（開源詞典）', en: 'FlagRain/Tangut-dictionary', host: 'github.com', url: 'https://github.com/FlagRain/Tangut-dictionary' },
  { zh: 'tinbreaker/tangut-text（開源語料）', en: 'tinbreaker/tangut-text Corpus', host: 'github.com', url: 'https://github.com/tinbreaker/tangut' },
  { zh: '嚴實（polyhedron）党項語擬音 (2026)', en: 'Yan Shi (polyhedron) · Tangut 2026', host: 'ngiam.cn', url: 'https://www.ngiam.cn/tangut/tangut_phone20260416.html' },
  { zh: 'rime_tangutcjkk（河崎啓剛西夏倉頡）', en: 'rime_tangutcjkk (Tangut Cangjie)', host: 'github.com', url: 'https://github.com/Hulenkius/rime_tangutcjkk' },
  { zh: 'mkpoli/tangut-input（數位文海・韻圖）', en: 'mkpoli/tangut-input (Wenhai/Chart)', host: 'github.com', url: 'https://github.com/mkpoli/tangut-input' },
  { zh: 'UD_Tangut-MiCA（西夏語依存樹庫）', en: 'UD_Tangut-MiCA Treebank', host: 'universaldependencies.org', url: 'https://universaldependencies.org/' },
  { zh: 'Tangut-Dhvani（開源西夏語發音合成）', en: 'Tangut-Dhvani Speech Synth', host: 'tangut-dhvani', url: 'https://leonieguo.github.io/tangut-dhvani/' },
  { zh: 'Vyutpatti-Tangut-4B v3.1（開源大模型）', en: 'Vyutpatti-Tangut-4B v3.1 LLM', host: 'github.com', url: 'https://github.com/LeonieGUO/vyutpatti-tangut' },
  { zh: 'Vyutpatti-Tangut-OCR v5.1（古籍 OCR）', en: 'Vyutpatti-Tangut-OCR v5.1', host: 'github.com', url: 'https://github.com/LeonieGUO/vyutpatti-tangut-ocr' },
  { zh: 'TangutTranslator（tangut.info 英釋）', en: 'TangutTranslator (English Glosses)', host: 'github.com', url: 'https://github.com/tupa/tangut' },
  { zh: 'VoxFigura（本機選配神經聲道引擎）', en: 'VoxFigura (Local Neural Vocal Bridge)', host: 'github.com', url: 'https://github.com/Nephelium/VoxFigura' },
];

export function StaticHomeHero({
  totalLexiconEntries,
  onOpenLexicon,
  onOpenReader,
  onOpenSyntax,
  onOpenCmdPalette,
}: {
  totalLexiconEntries: number;
  onOpenLexicon: () => void;
  onOpenReader: () => void;
  onOpenSyntax: () => void;
  onOpenCmdPalette: () => void;
}) {
  const { t } = useI18n();
  return (
    <section className="text-center space-y-4 py-4 sm:py-6 max-w-4xl mx-auto">
      <div
        className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1 rounded-full text-xs border"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
      >
        <span className="script-safe" style={{ color: 'var(--accent)' }}>
          <span lang="sa">व्युत्पत्ति</span> · <span lang="bo">བོད་ཡིག</span> · <span lang="txg">𗼇𗟲</span>
        </span>
        <span style={{ color: 'var(--border-subtle)' }}>|</span>
        <span>Vyutpatti · Tangut Digital Philology Workbench · HMST</span>
      </div>

      <p lang="bo" title="tshig don rig pa" className="vakbod-hero-eyebrow m-0 text-sm tracking-widest">
        ཚིག་དོན་རིག་པ།
      </p>

      <h1 className="vakbod-hero-headline m-0 text-2xl sm:text-3xl font-serif leading-snug">
        Man treibt Philosophie, weil man es will.{' '}
        <span className="line-philology block sm:inline">Man treibt Philologie, weil man es muss.</span>
      </h1>

      <p className="vakbod-hero-subtitle text-xs sm:text-[13px] leading-relaxed max-w-3xl mx-auto m-0" style={{ color: 'var(--text-secondary)' }}>
        {t('語文學標準依據 ', 'Philological standard following ')}
        Dorji Wangchuk, <em>Hamburg Manual of Style for Tibetology (HMST)</em>, version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).
        <br />
        {t(
          '以西夏語文學為核心的線上辭書、輸入法、字體轉碼、古籍豎排語料、UD 依存句法與雙語論文示範；本機版另提供私人文獻閱讀器、圖版對校與離線 AI 標註。',
          'Tangut-focused online lexicon, Unicode IME, font converter, vertical woodblock corpus, UD syntax trees & bilingual paper demo — plus a local workbench for private libraries, plate collation & offline AI glossing.',
        )}
      </p>

      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={onOpenCmdPalette}
          className="w-full max-w-xl flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs cursor-pointer transition"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate">
              {t('快速跳轉辭書、《文海》、語料庫、UD 句法、文獻總目或切換主題…', 'Jump to Lexicon, Wenhai, Corpus, UD Syntax, Catalogs, or switch theme…')}
            </span>
          </span>
          <span className="inline-flex items-center gap-0.5 font-mono text-[10.5px] px-1.5 py-0.5 rounded shrink-0" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent)' }}>
            <Command className="w-2.5 h-2.5" />K
          </span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenLexicon}
          className="px-4 py-2 rounded-xl text-xs font-medium border cursor-pointer"
          style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
        >
          {t(`立即線上查詞（${totalLexiconEntries.toLocaleString()} 條）`, `Open Live Lexicon (${totalLexiconEntries.toLocaleString()})`)}
        </button>
        <button
          type="button"
          onClick={onOpenReader}
          className="px-4 py-2 rounded-xl text-xs border cursor-pointer"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        >
          {t('閱讀器體驗（Ma 2025）', 'Reader Demo (Ma 2025)')}
        </button>
        <button
          type="button"
          onClick={onOpenSyntax}
          className="px-4 py-2 rounded-xl text-xs border cursor-pointer"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        >
          {t('UD 句法與依存樹 (503)', 'UD Syntax Trees (503)')}
        </button>
        <a
          href="https://doi.org/10.5281/zenodo.25386035"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs border no-underline"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
        >
          <span>DOI · 25386035</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </section>
  );
}

export function StaticHomeShowcase({ onLookupToken }: { onLookupToken: (token: string) => void }) {
  const { t } = useI18n();
  const [copiedBib, setCopiedBib] = useState(false);

  const bibtex = `@software{guo_2026_vyutpatti,
  author    = {Guo, Xiajie},
  title     = {{Vyutpatti: Open-Source Digital Philology Workbench for Tangut (Xixia) Studies and Linguistics}},
  year      = {2026},
  publisher = {Zenodo},
  version   = {v${PROJECT_STATS.appVersion}},
  doi       = {10.5281/zenodo.25386035},
  url       = {https://doi.org/10.5281/zenodo.25386035}
}`;

  const handleCopyBib = async () => {
    await navigator.clipboard.writeText(bibtex);
    setCopiedBib(true);
    setTimeout(() => setCopiedBib(false), 1600);
  };

  return (
    <div className="space-y-6">
      {/* #glosser + #quickstart: Embedded LLM, Interactive Gloss Showcase & Benchmarks */}
      <section id="glosser" className="rounded-2xl p-5 border space-y-4" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
              {t('西夏語自動萊比錫標註法 · 開源原生大模型與 OCR 評測基準', 'Automated Tangut Glosser · Open-Source LLM & OCR Benchmarks')}
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {t('點擊下方任一西夏詞可立即於線上詞典聯動查閱（Vyutpatti-Tangut-4B v3.1 + OCR v5.1）', 'Click any Tangut token below to inspect live in the lexicon (Vyutpatti-Tangut-4B v3.1 + OCR v5.1)')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a href="https://github.com/LeonieGUO/vyutpatti-tangut" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border no-underline" style={{ borderColor: 'var(--border-accent)', color: 'var(--accent)' }}>
              <span>vyutpatti-tangut</span><ExternalLink className="w-3 h-3" />
            </a>
            <a href="https://github.com/LeonieGUO/vyutpatti-tangut-ocr" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border no-underline" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
              <span>OCR v5.1</span><ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="rounded-xl p-3.5 border space-y-2" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
          <div className="flex flex-wrap gap-2">
            {SHOWCASE_GLOSS_TOKENS.map(([gla, glb, glc]) => (
              <button
                key={gla}
                type="button"
                onClick={() => onLookupToken(gla)}
                className="inline-flex flex-col text-left px-2.5 py-1.5 rounded-lg border cursor-pointer transition hover:opacity-90"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
              >
                <span className="text-base script-safe font-medium" style={{ color: 'var(--text-primary)' }}>{gla}</span>
                <span className="font-mono text-[10.5px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                <span className="text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
              </button>
            ))}
          </div>
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {t('譯文：「《空勝幢四十口訣》（即《南喀堅贊四十口訣》）。」', 'Translation: "Forty Oral Instructions of the Banner of Emptiness (Nam mkha\' rgyal mtshan)."')}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                <th className="py-1.5 pr-3">{t('評測項目', 'Benchmark')}</th>
                <th className="py-1.5 px-2 text-right">v2.0</th>
                <th className="py-1.5 px-2 text-right">v3.0</th>
                <th className="py-1.5 pl-2 text-right" style={{ color: 'var(--accent)' }}>{t('最新旗艦 (v3.1 / OCR v5.1)', 'Latest (v3.1 / OCR v5.1)')}</th>
              </tr>
            </thead>
            <tbody>
              {BENCHMARK_ROWS.map((row) => (
                <tr key={row.en} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="py-1.5 pr-3" style={{ color: 'var(--text-primary)' }}>{t(row.zh, row.en)}</td>
                  <td className="py-1.5 px-2 text-right font-mono" style={{ color: 'var(--text-muted)' }}>{row.v2}</td>
                  <td className="py-1.5 px-2 text-right font-mono" style={{ color: 'var(--text-secondary)' }}>{row.v3}</td>
                  <td className="py-1.5 pl-2 text-right font-mono font-medium" style={{ color: 'var(--accent)' }}>{row.v31}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* #citation: Zenodo Permanent DOI & BibTeX */}
      <section id="citation" className="rounded-2xl p-5 border space-y-2.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
            {t('學術引用與 Zenodo 永久 DOI', 'Academic Citation & Zenodo Permanent DOI')}
          </h3>
          <div className="flex items-center gap-2">
            <a href="https://doi.org/10.5281/zenodo.25386035" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs no-underline" style={{ color: 'var(--accent)' }}>
              <span>Zenodo Record</span><ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => void handleCopyBib()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
            >
              {copiedBib ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedBib ? t('已複製 BibTeX', 'Copied BibTeX') : t('複製 BibTeX', 'Copy BibTeX')}</span>
            </button>
          </div>
        </div>
        <pre className="m-0 p-3 rounded-xl text-[11px] font-mono overflow-x-auto" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
          {bibtex}
        </pre>
      </section>

      {/* #links: Complete Related Resources & Open-Source Acknowledgments */}
      <section id="links" className="space-y-2.5">
        <div className="px-1 flex items-center justify-between text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          <span>{t('友情鏈接與開源致謝（西夏文字與語文學工具生態）', 'Related Resources & Open-Source Tangut Ecosystem')}</span>
          <span>{RELATED_RESOURCES.length} {t('項資源', 'links')}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {RELATED_RESOURCES.map((res) => (
            <a
              key={res.url}
              href={res.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs no-underline transition hover:opacity-90"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              <span className="truncate">{t(res.zh, res.en)}</span>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
                <span>{res.host}</span>
                <ExternalLink className="w-3 h-3" />
              </span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
