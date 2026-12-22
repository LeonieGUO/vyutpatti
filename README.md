<div align="center">

<h1>Vyutpatti · ཚིག་དོན་རིག་པ།</h1>

<p>
  <strong>Multilingual Philological Reading &amp; NotebookLM-Style Knowledge Base for Tangut Buddhist Studies and Linguistics</strong><br />
  <strong>面向西夏佛教研究與歷史比較語言學的多語語文學閱讀與 NotebookLM 式知識庫工作台</strong>
</p>

<p>
  <a href="https://doi.org/10.5281/zenodo.25386035"><img src="https://zenodo.org/badge/DOI/10.5281/zenodo.25386035.svg" alt="DOI 10.5281/zenodo.25386035" /></a>
  <a href="https://leonieguo.github.io/vyutpatti/"><img src="https://img.shields.io/badge/Website-leonieguo.github.io%2Fvyutpatti-d4a853" alt="Project Website" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white" alt="Node.js 22.13+" /></a>
  <a href="https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1"><img src="https://img.shields.io/badge/Data%20Pack-dict--data--v1-2563eb" alt="Data Pack dict-data-v1" /></a>
  <img src="https://img.shields.io/badge/Scripts-Tangut%20%C2%B7%20Tibetan%20%C2%B7%20Sanskrit-8b5cf6" alt="Scripts: Tangut, Tibetan, Sanskrit" />
  <img src="https://img.shields.io/badge/Standard-HMST%202026%20%26%20Leipzig-b45309" alt="Standard: HMST 2026 & Leipzig" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4c1" alt="License: MIT" /></a>
</p>

<p>
  <a href="#overview"><strong>English</strong></a> | <a href="#概述"><strong>繁體中文</strong></a>
</p>

</div>

---

## Overview

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

**Vyutpatti** is an open-source philological reading workbench, automated Leipzig interlinear glossing suite, multi-encoding Tangut font converter, and NotebookLM-style structured corpus & knowledge base built for **Sanskrit**, **Classical Tibetan**, and **Tangut** Buddhist Studies and Historical-Comparative Linguistics.

Its editorial, transliteration, and bibliographical conventions strictly follow Dorji Wangchuk, *Hamburg Manual of Style for Tibetology (HMST)*, version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).

> **Zero-Install Online Web App ([leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/))**: Try six browser-native, zero-token tools immediately with no installation—**Bilingual Reader Test Page (`#reader`, Zhouyang Ma 2025 Open Access with 171 aligned bilingual paragraphs, 94 synced footnotes, 38 inline Leipzig glosses & CHIMERA audio)**, **Tangut Lexicon Lookup with Sticky Entry Outline Sidebar (`條目導航`), 38,769 `Qwen2.5-3B` V4 MLX Pre-Glossed Dictionary Examples, 5,979-Character English Translations (`C27Ezx/TangutTranslator` / `tangut.info`), 6-Scholar Reconstructions & Dictionary IDs (`Abinius/Tangut`), *Wenhai* (《文海》) 3,070-Entry Woodblock Facsimile Lookup & 97-Rhyme Browser (`#lexicon?tab=wenhai`), Handwriting Lookup, Fanqie Chains, Rhyme Chart & CHIMERA Physical Vocal-Tract Pronunciation** (`#lexicon`), **Online Unicode Tangut IME (Auto-first multi-mode search featuring Four-Corner, LFW IDs, GX/GHC, CN/EN Gloss Search & KAWASAKI Keigo Tangut Cangjie with 11,792 codes, 26-key live dead-key keyboard & 768 components via `rime_tangutcjkk` & `mkpoli/tangut-input`)** (`#ime`), **Multi-Encoding Font Converter V1.5.1** (`#converter`), **Automated Tangut Leipzig Glosser Showcase & Corpus** (`#corpus` — featuring Traditional Vertical Woodblock editions of ***Suijin* (`《碎金》`, 12 folios + 116 GX2024.11 Leipzig entries)** and ***Ezang 15 · Mahāprajñāpāramitā Sūtra* (`《俄藏15》`, 7 folios + 69 curated entries)** at `#corpus?tab=ancient`—machine-OCR'd from *Ecang Heishuicheng Wenxian* and machine-glossed without human proofreading as an end-to-end workflow demonstration—alongside the **Juyongguan East-Wall Corpus & 4-Language Parallels with CAFA High-Res Rubbing Reference** and **1,814 primary Tangut texts from `tinbreaker/tangut-text`**), and **Extant Tangut Manuscript Search (`#catalog`, 27,058 unified entries across 9 catalogs: Zhang Enfu 2024, Gorbacheva & Kyčanov 1963, Nishida 1977, Kyčanov 1999, Hui & Duan 2015, and Andrew West / BabelStone IOM & BL EAP140 concordances)**. Install the local desktop app below to unlock full offline capabilities, the **Interactive Ancient Book Vertical Typesetter Studio (`vRain`-inspired, with multi-format import and manuscript/Tibetan gutter gloss rendering)**, Nishida's *Story of Tangut Script* in the local Reader, custom PDF/DOCX/PPT import, auto-aligned tables & slide layouts, inline corpus editing, personal Knowledge Base & *Forschungsgeschichte* queries, the UD syntax workbench, and local `tangut-glosser` fine-tuning.

---

## Core Architecture & Modules

### 1. Multilingual Philological Reading Workbench with Automated OCR, Inline Glossing & Live Corpus Sync
- **Automated OCR, Inline Leipzig Glossing & Full-Site Live Synchronization**: Directly inside the reading workflow, Vyutpatti recognizes and extracts **Tangut**, **Sanskrit**, and **Classical Tibetan** passages embedded within academic monographs and journal articles (via built-in OCR pipelines and embedded PDF/OOXML font-table decoding) and renders strict **Leipzig Glossing Rules** interlinear blocks (`\num`, `\ex`, `\gla`, `\glb`, `\glc`, `\ft`) directly beneath each paragraph. Scholars can edit transcriptions (`source`) or Leipzig gloss blocks inline inside the Reader—automatically synchronizing updates across the **Tangut Corpus**, **Morpheme Concordance Index**, **Lexicon Lookup**, **Terminology & Grammar Knowledge Base (`grammar_kb.json`)**, and local gloss memory while cleanly migrating modified keys and promoting human-proofread edits to **`Verified`** status.
- **Appendix Phonetic Transcription ↔ HMST Tibetan Wylie Restoration**: Tibetology papers often employ phonetic transcriptions in running prose (e.g., *Khenpo Wangchuk Sönam*, *Nyingma*, *Sakya*, *Yasel*, *Lama*) and relegate Tibetan Wylie equivalents to an appendix or glossary table. Vyutpatti provides:
  - **Zero-Token Heuristic Scanner & Optional AI Extractor**: Automatically parses appendix tables, glossary lists, and inline `Phonetic (Wylie)` definitions into an editable per-document glossary normalized to HMST orthography.
  - **Live Paragraph Restoration Bar & 0-Token Retroactive Annotation**: Displays an unobtrusive HMST restoration strip beneath matching paragraphs (with one-click Markdown copy), injects matched glossary pairs into live translation prompts, and supports one-click idempotent zero-token retroactive annotation across already-translated paragraphs.
- **Strict HMST Orthography Enforcement**: Enforces *Hamburg Manual of Style for Tibetology* typography across translations, literature reviews, citations, and Q&A—strictly distinguishing roman hyphenated proper nouns with root-letter (*ming gzhi*) capitalization (`mKhan-po dBang-phyug-bsod-nams`, `rNying-ma`, `Sa-skya`, `bKa’-brgyud`, `dGe-lugs`, `sDe-dge`, `rDzogs-chen`), italicized space-separated Tibetan book titles with initial root-letter capitalization and preserved `g.y` dot (`*g.Ya’ sel*`, `*bKa’ ’gyur*`, `*bsTan ’gyur*`), italicized lowercase common terms and textual citations (`*bla ma*`, `*gter ma*`, `*snang sog gong gsum zhes pa ma gtogs*`), curly apostrophes `’` (`U+2019`), and full Sanskrit IAST conventions.
- **Bilingual Interface & Adaptive Target Translation Language (`中文` / `English`)**: Features a one-click **`中文 / EN`** switcher across the Home Portal, Top Bar, Login Gate, and **Settings** that instantaneously switches both the entire web interface AND the target language of every AI workflow (Reader paper translation, Leipzig interlinear gloss `\glc`/`\ft`, Gemini Academic Tutor, Cross-Document Knowledge Base Q&A, AI hierarchical outlines, phonetic-to-Wylie annotations, and *Forschungsgeschichte* literature reviews). In **Chinese (`zh`)** mode, foreign scholarship (English, French, German, Russian, Japanese, Tibetan, Sanskrit, Tangut) translates into academic Chinese while preserving Simplified or Traditional Chinese originals verbatim without forced script conversion; in **English (`en`)** mode, non-English scholarship (Chinese, German, French, Russian, Japanese, Tibetan, Sanskrit, Tangut) translates into rigorous scholarly English while preserving English originals verbatim.
- **Paragraph-Aligned Bilingual Reading, Auto-Aligned Tables, PPT / Messy-Layout Auto-Optimization & Inline Editing**: Supports drag-and-drop import of PDFs (automatic internal batch slicing with exact source page tagging and automatic line-by-line list formatting of journal/monograph Table of Contents pages), PPT/Slide PDFs, Word (`.docx`) documents, and bilingual Markdown, and can also automatically fetch, process, and read scholarly blog and web articles.
  - **Auto-Aligned Tables & Multi-Script Responsive Rendering**: Automatically detects and formats ragged GFM Markdown tables, morphological slot templates, and captioned/tab/multi-space paradigm tables into cleanly column-aligned GFM tables (auto-inferring numeric right-alignment, short-code centering, and multi-script display widths) rendered inside horizontally scrollable, theme-matched scholarly table cards (`tabular-nums`, sticky tinted headers, subtle zebra striping, and zero letter-spacing for Tangut/Tibetan/Devanagari/IPA fidelity).
  - **PPT / Slide PDF & Messy-Layout Optimization**: Automatically repairs mid-sentence PDF/PPT hard line wraps and hyphenated splits while preserving intentional multi-line typography (mastheads, stanzas, trilingual parallels, interlinear gloss blocks, bullets, numbered linguistic examples, and bottom-of-slide citations), converts Unicode bullets & bibliography slides into structured Markdown lists, fixes misclassified numbered-example headings, and provides a zero-token one-click **Optimize Layout & Tables** button (`POST /api/documents/:id/optimize-layout`) directly in the Reader header alongside inline paragraph editing and two-step deletion.
- **Tri-Theme Manuscript Aesthetic (`Obsidian` · `Ivory` · `Sepia`)**: Unified visual design across both the local desktop workbench and the online web app (`leonieguo.github.io/vyutpatti`), pairing all three themes—**Obsidian** (midnight slate + antique gold), **Ivory** (museum Xuan-paper silk + cinnabar bronze), and **Sepia** (Khara-Khoto antique parchment + lacquer vermilion)—with the bundled calligraphic manuscript backdrop (inverted archival ink watermark on light themes), translucent frosted silk/vellum glass cards, and archival mineral-pigment badges.
- **Unified Reader Library & Global Full-Text Keyword Search (`⌘K` / `Ctrl+K`)**: Instant search across the entire reading library directly from the left sidebar (`Library` tab) or via the global **`⌘K`** search modal (`GET /api/reader/search`). Filter **papers and monographs** by **author, title, citation, tags, or section outline headings**, or run **full-text keyword search** across all imported source paragraphs, translations, Leipzig glosses, and personal/AI study notes—grouped by document with hit counts, highlighted snippets, and one-click jump directly to the matched paragraph (`§N`). Automatically supports **IAST/Wylie diacritic-insensitive matching** (e.g., `Atisa` ↔ `Atiśa` / `Atīśa`, `Santideva` ↔ `Śāntideva`) and **Traditional ↔ Simplified Chinese folding** (e.g., `阿底峽` ↔ `阿底峡`, `十二國` ↔ `十二国`).
- **Cross-Document Knowledge Base & Historiographic Literature Review**: Full-text retrieval and synthesis across imported monographs, journal articles, blogs, and study notes, generating chronological research histories (*Forschungsgeschichte*) and doctrinal/linguistic lineage reviews adhering strictly to HMST citation and bibliography standards.

### 2. Automated Leipzig Interlinear Glossing & Local Fine-Tuned Tangut NLP Model
All primary-language citations—whether rendered inline inside the reader or authored in the dedicated Gloss Studio—strictly conform to the **Leipzig Glossing Rules** with deterministic 1-to-1 token alignment validation:
- **Local Fine-Tuned Tangut NLP Auto-Glosser (`tangut-glosser` V3/V4 · Unified Leipzig Standard)**: Supports a dedicated locally fine-tuned QLoRA model (trained via Apple Silicon MLX or PyTorch on curated interlinear grammars, annotated editions, `UD_Tangut-MiCA`, and `GX2024.11` phonological tables from `semakosa/tangut-tools`) anchored strictly to a unified morphological segmentation and Leipzig glossing standard (independent prefix tokens with trailing `-`, suffix/enclitic tokens with leading `-`, multi-character lexical compounds joined by `.` in `GX2024.11`, crisp modern idiomatic translations for non-Buddhist prose without pseudo-archaic glosses like `之.GEN`, and explicit verb volitionality/transitivity distinctions such as non-volitional `𗔘` *hear* corresponding to Tibetan *thos*), enriched with offline **Han Xiaomang** & **Li Fanwen** lexicon candidates, gold-standard upsampling, immediate injection & deterministic enforcement of user-verified terminology overrides from `grammar_kb.json` and `Verified` corpus entries, and dual in-domain + out-of-domain cross-genre benchmarks. All **38,769 dictionary example sentences** across Han Xiaomang and Li Fanwen have been re-inferred with the `Qwen2.5-3B` V4 MLX model (with functional-morpheme gold highlighting across `-LOC`, `-TOP`, `NEG-`, etc., and full English glosses in English mode) and published across both local storage and 256 online pregloss shards. Scholars can toggle and test the local inference endpoint (`http://127.0.0.1:8765`) directly inside **Settings** for zero-API-token automated Tangut Leipzig glossing, with seamless fallback to Gemini when offline.
- **Self-Contained Philological Engine, Auto-Updating Local FlagRain Tangut OCR & BabelStone Cursive Tangut Extension (`mixocr-v4.9-cursive-v1`)**: Built-in local preprocessing handles space-free Classical Tibetan Unicode ↔ hyphenated EWTS Wylie conversion, Devanagari ↔ IAST transliteration, offline Tangut lexical and phonological lookup (`GX2024.11` & Gong Hwang-cherng reconstructions), and pure OCR bridges—running **FlagRain `tangut-mixocr`** (`mixocr-v4.9`, ONNX Runtime) locally on CPU with automatic 12-hour GitHub upstream model checks and one-click updates in **Settings** (seamlessly falling back to `ocr.flagrain.cn` on stateless cloud deployments), alongside DharmaMitra OCR for Sanskrit/Tibetan without invoking external dictionary billing APIs. On top of `mixocr-v4.9`, Vyutpatti now integrates a zero-forgetting **Local Cursive Tangut OCR Adapter (`mixocr-v4.9-cursive-v1`)** trained on **BabelStone's Cursive Tangut datasets** ([`CursiveExamples.html`](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) & [`CursiveTangut.html`](https://www.babelstone.co.uk/Tangut/CursiveTangut.html): 108 Unicode Tangut characters, 210 real cursive manuscript glyph examples from Arakawa Shintaro & Ono Hiroko 2016 *Hàinián Xīnfǎ* 亥年新法, Baisigou Square Pagoda manuscripts, and G31, plus Kolokolov & Kyčanov 1966 cursive component plates and Baisigou `F027` scroll plates)—doubling unseen real-manuscript Leave-One-Out Top-1 accuracy from **30.64% → 61.27%** (**Top-5: 47.40% → 82.66%**, **Top-24: 65.90% → 89.02%**) while maintaining **100.00% zero regression** on held-out printed and degraded woodblock Tangut glyphs, and supporting both automatic manuscript-line enhancement (`cursiveMode: auto | cursive`) and dedicated single-character cursive lookup (`POST /api/flagrain/glyph`).
- **Publication-Grade Multi-Script, Rare CJK Ext B–I & Full-Coverage IPA Typography**: Bundles complete, unsubsetted **Charis SIL** (`Regular` & `Italic`) with OpenType `ccmp`/`mark`/`mkmk` positioning for full IPA and combining-diacritic fidelity (e.g., `ɨ̣`, `mji̠j¹`, `ə̱`, `ˑ`, `ɣ`, `ŋ`, `dź`, `ś`, superscript tone numerals), **Tiro Devanagari Sanskrit** (`Regular` & `Italic`) for classical Sanskrit Devanagari typography across the entire site, **Qomolangma Ume** for Tibetan, **Tangut N4694** (`U+17000–U+18D7F`), **Plangothic P1 & P2 (`V2.9.5795`, SIL OFL)** covering all 70,000+ rare CJK Unified Ideographs Extensions B–I (`U+20000–U+323AF`, rendering graphs such as `𠯿`, `𰈒` cleanly on both local and online editions without tofu), and the bundled manuscript background artwork (`client/public/manuscript-bg.jpg`) so every cloned installation renders identically out of the box.
- **Publication-Ready 1-Click Exports**:
  - **LaTeX (`ExPex`)**: Compiles directly to `\ex ... \begingl \gla ... \glb ... \glc ... \endgl \xe` with `\textsc{...}` small-caps morphological abbreviations.
  - **Obsidian (`obsidian-ling-gloss`)**: Outputs clean fenced ```` ```gloss ```` blocks ready for immediate rendering inside Obsidian research vaults.
  - **Typst (`typst.app` / `@preview/leipzig-glossing:0.5.0`)**: Exports ready-to-compile `#example((...))` calls with `#smallcaps[...]` grammatical tags.

### 3. Built-In Tangut Font Converter (`V1.5` Engine) & Online Unicode Tangut Input Method
Legacy Tangut scholarship frequently encodes Tangut graphs in incompatible non-Unicode CJK or PUA typefaces, while cross-device research often lacks a locally installed Rime/Tangut IME. Vyutpatti integrates both suites directly on the 3-column home portal at zero API token cost:
- **Online Unicode Tangut Input Method (Tangut Cangjie · Four-Corner · XHZD · Phonetic · CN/EN · Zero-Token Offline)**: Type standard Unicode Tangut directly in the browser across both the local desktop app and the live web app (both in a dedicated **Online Tangut IME** workspace and via an inline IME bar inside Lexicon Lookup):
  - **Tangut Cangjie (西夏倉頡 · KAWASAKI Keigo Scheme)**: Powered by **11,792 Cangjie code mappings covering 7,058 glyphs** (all 6,175 Unicode Tangut ideographs + 768 Tangut Components via `p`-prefix entry, unified from `Hulenkius/rime_tangutcjkk` & `mkpoli/tangut-input`), featuring binary-search exact/prefix matching (`1–5` / `Space` / `Enter` commit, `[`/`]` paging), an **interactive 26-key QWERTY Tangut radical keyboard** that displays each key's authentic `TangutN4694` component glyphs and continuation counts while **dynamically dimming dead keys**, and **1-edit fuzzy near-match fallback** for misread keys.
  - **Auto-First Multi-Mode Entry**: Defaults to **Auto** smart detection and seamlessly switches across **Four-Corner Codes** (`tangut_xhzd` 6,090-glyph table, `a–e` selection keys, remaining-code highlighting, and Four-Corner reference cheatsheet), **Li Fanwen *Xia-Han Zidian* serial numbers (`0001–6090`)**, **fuzzy Gong Hwang-cherng / GX2024.11 phonological readings**, **Chinese & English semantic keywords** (powered by `C27Ezx/TangutTranslator` + dictionary glosses), and **Tangut Cangjie**—with one-click handoff to Lexicon Lookup, Leipzig Gloss Studio, or the Font Converter.
- **Bidirectional Font Encoding Conversion (`V1.5.1` + Vyutpatti Errata)**: Converts losslessly across **Jing Yongshi (JYS / `Xixia Ziti`, 5,992 glyphs)**, **Taiwan `tangut` font (5,736 glyphs, including V1.5.1 errata fixes such as `喔→𗄊`, `瑋→𗷽`, `嗀→𗸋`, `潼→𘕻`)**, **Taiwan XMXH PUA font (`Xin Mingxihei`, 5,777 glyphs)**, **Li Fanwen *Xia-Han Zidian* indices (`L08-xxxx`, 6,006 entries)**, and **Standard Unicode Tangut (`U+17000–U+18D7F`)** (with automatic fallback to tracked `docs/webdata/font_maps.json` on fresh clones and an optional scoped `XXZT` glyph preview toggle when a local `XXZT_JYS.ttf` is placed in `client/public/fonts/`).
- **Paste Text or Drag-and-Drop Word (`.docx`) / PDF / Text**:
  - **Layout-Preserving `.docx` Conversion**: Parses OOXML runs (`w:r` / `w:rFonts`) across `document.xml`, `footnotes.xml`, `endnotes.xml`, headers, and footers, converting *only* runs tagged with legacy Tangut fonts so regular Chinese/Latin prose stays completely untouched, while preserving tables, highlights, and footnotes in the downloadable converted `.docx`.
  - **PDF & Plain-Text Support**: Extracts text from dragged `.pdf`, `.txt`, `.md`, or `.csv` files, converts instantaneously at zero token cost, and allows one-click handoff to the Leipzig Gloss Studio.

### 4. Tangut Corpus, Philological Apparatus, Morpheme Concordance & Private Dictionary Suite
- **Three-State Philological Isolation (`Verified` / `Imported` / `Draft`)**: Eliminates AI error propagation by strictly separating temporary AI responses (`gloss_runtime_cache.json`) from the permanent curated corpus (`gloss_cache.json`, with zero silent eviction). Every corpus record carries an explicit curation state:
  - **`Verified` (Human-Verified Gold)**: Highest priority for prompt terminology memory, local model overrides, and fine-tuning datasets; protected against accidental downgrade; automatically assigned when a scholar edits and saves a Leipzig gloss inline in the Reader or Corpus editor.
  - **`Imported` (Scholarly Reference)**: Curated interlinear examples from reference grammars, monographs, annotated editions, and `UD_Tangut-MiCA` (tagged cleanly by primary source, e.g., *Lotus Sūtra* Ch. 25 and *Avataṃsaka Sūtra* Fasc. 77).
  - **`Draft` (Unverified AI Draft)**: Automatically quarantined from prompt few-shot hints, Morpheme Concordance aggregation, and NLP training sets until a scholar proofreads and promotes the entry via the inline editor.
- **Active-Learning Gold Review Queue (Unified Leipzig Standard)**: Built directly into the Tangut Corpus workspace (`Active Review` tab / `GET /api/corpus/review-queue`), automatically scoring and prioritizing unverified entries containing high-ambiguity functional morphemes (e.g., `𗗙` `-OBJ`/`-GEN`, `𘂆` `FOC`/`-2DU`/`CONC`, `𗫂` `TOP`, directional prefixes `DIR1-`/`DIR2-`), legacy non-canonical tags, glued affixes, or uncertain tokens, with live canonical auto-normalization previews and one-click promotion to `Verified` gold training data.
- **Zero-Dependency SQLite + FTS5 Indexing, Categorized Corpus Directory & Atomic JSON Sync**: Powered by Node's built-in `node:sqlite` + FTS5 full-text search (with off-thread `worker_threads` diff-sync, automatic local SSD mirroring to prevent cloud-mount locking on Google Drive or Cloud Run GCS FUSE, atomic JSON write-back for portability, a categorized **Corpus Source Directory** replacing flat tag clutter for instant manuscript/monograph browsing, and automated regression tests covering isolation, active-learning review prioritization, HMST orthography, phonetic restoration, and live Reader-to-Corpus sync).
- **Traditional Vertical Woodblock Ancient-Book Layout (`古籍豎排` / *Tongziye* 筒子頁) & Automated Tangut Glosser Showcase (*Suijin* `《碎金》` & *Ezang 15* `《俄藏15》`)**: Identical across both the local desktop workbench (`Vertical Classics` tab & inline corpus source view) and the live web app ([`#corpus?tab=ancient`](https://leonieguo.github.io/vyutpatti/#corpus?tab=ancient)). Preserves authentic right-to-left vertical woodblock typography (`writing-mode: vertical-rl`, `Tangut N4694`) with double outer borders (*sizhou shuangbian*), vertical column rules (*wusilan*), conditional central fold (*banxin* 版心, rendered only when present in the source woodblock and omitted for manuscripts without a *banxin*) bearing upper/lower fishtail marks (*yuwei*), running title, and traditional Chinese folio numerals, calligraphic cover title leaves, **Xuan Paper (`宣紙古刻`) / Dark Ink (`墨箋暗色`)** themes, and **Folio Pager / Full-Book Scroll** modes with a multi-book switcher. Clicking any vertical column highlights it and jumps directly to its corresponding **Leipzig Interlinear Gloss** directly underneath—showcasing both ***Suijin* (`《碎金》` / *Xinji Suijin Zhizhangwen*, 12 folios + 116 GX2024.11 Leipzig entries)** and ***Ezang 15 · Mahāprajñāpāramitā Sūtra* (`《俄藏15·大般若波羅蜜多經》`, 7 folios + 69 curated opening/color-plate Leipzig entries)**, with a transparent notice that these demo corpora are machine-OCR'd from *Ecang Heishuicheng Wenxian* (`《俄藏黑水城文獻》`) and machine-glossed without human proofreading solely to demonstrate the automated workflow, plus 1-click Obsidian / LaTeX / Typst export.
- **Local Interactive Ancient Book Vertical Typesetter & Live Layout Studio (`vRain`-Inspired)**: Built directly into the local desktop **Vertical Classics** workspace (`AncientBookTypesetterStudio.tsx`), allowing scholars without CLI/Python familiarity to paste or drag-and-drop **`.txt`, `.md`, `.docx`, `.doc`, `.pdf`, `.csv`, `.tsv`, or `.json`** Tangut transcriptions (`POST /api/ancient-books/extract-text`), live-tune woodblock geometry (columns per half-folio, characters per column, font size, margins, border style, *banxin* running title, and *yuwei* fishtails), save custom editions persistently, and render authentic Tangut manuscript & epigraphic markup—including **lacuna boxes (`□`)**, **ink/vermilion double-column *warichu* (`【】` / `【硃：】`)**, **vermilion rubrication (`⟪⟫`)**, **editorial emendations (`〖〗`)**, **scribal deletions (`~~`)**, **collation numerals (`①`–`⑳`)**, **text-critical marks (`※△◎●○ˇ`)**, and **interlinear gutter Tibetan glosses (`〔藏：〕` / `〔藏硃：〕` / `{bo:}`)** rendered sideways in bundled `Qomolangma Ume`.
- **Bundled Multilingual Sample Corpus (*Juyongguan Cloud Platform* / 居庸關雲台東壁〈造塔功德記〉), Open Primary Corpus (`tinbreaker/tangut-text`, 1,814 Entries), Multi-Lingual Parallel Text Collation (`Tangut` · `Classical Tibetan` · `Classical Chinese` · `Old Uyghur`) & Open-Access High-Res Rubbing Reference**: Ships out of the box on every fresh clone (and live online at `#corpus`) with **177 `Verified` Leipzig-glossed Tangut corpus entries**, the full **264-unit multilingual parallel edition** of the *Juyongguan Cloud Platform East-Wall Inscription* (*Zaota Gongdeji* / 造塔功德記), and **1,814 searchable primary Tangut text entries from `tinbreaker/tangut-text`** (*Leilin* 《類林》, *Sāgara-nāgarāja-paripṛcchā* 《佛為海龍王說法印經》, *Wanbingsan* 《萬病散》, three witnesses of the *Lotus Heart Sūtra* 《妙法蓮華心經》, and *Xinji Suijin Zhizhangwen* 《新集碎金置掌文》), alongside built-in `UD_Tangut-MiCA` *Lotus Sūtra* and *Avataṃsaka Sūtra* parallel editions. Supports both **Side-by-Side Multi-Column Collation** and **Stacked Interlinear Gloss** modes, language-track visibility toggles, FTS5 cross-language search, and an integrated **Open-Access East-Wall Rubbing Collation Card** linking directly to the Central Academy of Fine Arts (CAFA) Library digital viewer ([`dlib.cafa.edu.cn/viewer/5216`](http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=)) with an inline zoomable (`50%–400%`) collation panel.
- **Physical Vocal-Tract Tangut Reconstructed Pronunciation (`CHIMERA WASM` · `GX2024.11` & `GHC` · Zero-Token Browser-Native)**: Available across both the local desktop app and the live web app on every dictionary single-glyph card, compound entry, and example sentence. Driven by the MIT-licensed Rust/WebAssembly **CHIMERA** articulatory vocal-tract synthesizer paired with `semakosa/tangut-pronunciation-db` (`20250507.tsv`, 100% coverage of all 2,043 `GX2024.11` and 2,013 `GHC` syllable types), it physically models uvulars (`q, qʰ, ɢ, ʁ, ɴ`), lateral fricatives (`ɬ, ɮ`), prenasalized initials (`mp-/nt-/ŋk-`), Grade-II `ʕayn` medials, uvularized RTR vowels, apical retroflex vowels (`r-...-r`), nasal codas (`-ṃ [-w̃]`), tense vowels (`-h`), and **Gong Xun (2025) *Tone values of Tangut*** citation (`HL`/`M`) and polysyllabic **"First-Ping-Highest" (首平最高) + enclitic lowering** pitch contours—with Male/Female voices, speed toggles, and live strict IPA display so scholars can intuitively hear Tangut transcriptions of Indian/Tibetan masters' names, toponyms, and Buddhist terms.
- **Multi-Scholar Philological Apparatus (Competing Interpretations)**: Attach unlimited structured scholarly interpretations directly beneath any canonical Leipzig gloss block—recording scholar name, HMST citation/page/footnote, target morpheme, proposed phonological or syntactic reading, epistemic stance (`Consensus`, `Alternative`, `Critique`, or `Personal Note`), and commentary—all indexed by FTS5.
- **Cross-Monograph Morpheme Concordance Index**: Aggregates all trusted (`Verified` & `Imported`) tokens by headword to display attested `GX2024.11` reconstructions, competing gloss distributions across monographs, source breakdowns, linked scholarly apparatus, and expandable KWIC context examples—with a one-click filter spotlighting morphemes with cross-monograph analytical divergences.
- **Unified Tangut Lexicon, Entry Outline Sidebar (`條目導航`), English Translations, 6-Scholar Reconstructions, Handwriting Lookup, *Wenhai* (《文海》) Facsimile & Fanqie Chains, Tangut Rhyme Chart, Radicals, Similar Glyphs, Inline Gloss Editing & Grammatical Phenomenon Lookup**: Dedicated dictionary workspace featuring an embedded inline Tangut IME (with Tangut Cangjie), a collapsible **Sticky Entry Outline Sidebar (`條目導航`)** with live scroll-spy highlighting across both local and online editions—mapping Han Xiaomang (`形` Form · `音` Phonology · `義` numbered Senses · `詞` Compounds · `按` Notes), Li Fanwen (`L`-numbered entries), Related Compounds, and the **Multi-System Phonology & Glyph-Code Card** positioned cleanly at the end of the dictionary entry with **six individual clickable sub-headings (`English Gloss` · `6-Scholar Reconstructions` · `Dictionary IDs` · `Tongyin` · `Wenhai Baoyun` · `Tangut Cangjie`)**—and eight interactive discovery modes: **(a) General Exact & Fuzzy Lookup** (diacritic/tone-stripped phonological matching, multi-character decomposition, Chinese & English glosses, Cangjie/four-corner codes, and `Kxxxx`/`Lxxxx`/`Sxxxx`/Nishida/Tongyin indices), **(b) Tangut Handwriting Lookup** (client-side 32×32 multi-font Chamfer + 8-direction + 4×4 block-histogram matcher adapted from `mkpoli/tangut-input` / `tangut.mkpo.li/draw`, with stroke-count soft weighting and component toggle), **(c) Radical & Component Decomposition Lookup** (742 Tangut components with positional `Left`/`Right`/`Top` filters, stroke filtering, and multi-component intersection), **(d) Visually Similar / Confusable Glyph Comparison**, **(e) Chinese-to-Tangut Semantic Jump**, **(f) *Wenhai* (《文海》 / *Sea of Writing*) Lookup & Rhyme Browser** (3,070 attested entries, 209 surviving woodblock folios, all 97 Level Tone rhymes + 11 Mixed Category initial classes with 3-way Unicode / Li Fanwen 2008 / `L56.161`–`M10.131` lookup and BabelStone 7-column woodblock facsimile alignment, plus one-click `《文海》` jump badges on dictionary cards), **(g) *Wenhai* Fanqie Chains** (173 initial chains, 321 rhyme chains, cross-class/cross-rhyme junctions, direct fanqie links, and unresolved sets from *The Digital Wenhai*), and **(h) Tangut Rhyme Chart** (Rhyme × 9 *Tongyin* initial classes with Tibetan & Chinese transcriptions, plus paginated Fanqie Upper × Lower spelling grid)—plus a sticky **Segmented Section Switcher Bar**. Primary entries come from Han Xiaomang's *Xixiawen Cidian* and **Li Fanwen's *Jianming Xia-Han Zidian*** (with **38,769 V4 MLX pre-glossed Leipzig interlinear examples**, **one-click inline gloss editing & verification directly on dictionary example cards**, and clickable original scanned pages across all 730 + 4,872 pages), followed by the **Multi-System Phonology & Code Card** combining **5,979-character English translations, keywords, parts of speech, and phonetic classes** (`C27Ezx/TangutTranslator` / Alan Downes `tangut.info`), **six-scholar reconstructions** (GX, GHC, Kychanov 2006, Miyake 2019, Nishida 1966, Sofronov 1968), **dictionary IDs** (`Kxxxx`, `Sxxxx`, Nishida 1966, Han Xiaomang locator), **clickable New/Old *Tongyin* (《同音》) homophone groups (1,320 groups)**, *Wenhai Baoyun* & *Hebian* fanqie, clickable Tangut Cangjie codes, IDS, N4522 stroke codes, and 4-system radicals (`Abinius/Tangut`, plus 251 supplementary compounds), alongside **automatic grammatical-particle & linguistic-rule detection** cross-referenced against `grammar_kb.json` and stratified whole-corpus Leipzig examples (`Verified` / `Imported` vs. `Draft`).
- **Complete Included Tangut Dictionary Data Pack (Auto-Downloaded from GitHub Releases)**: Every cloned installation automatically receives the complete pre-built Tangut lexicographical data pack—hosted directly on this repository's [`dict-data-v1` GitHub Release](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) and downloaded automatically into `~/.vyutpatti-dictionaries/` on first `npm start` (or manually via `npm run download-dicts`, with `--text-only` for a fast 38 MB text-only install):
  - **`tangut_dict_text.sqlite.gz` (~38 MB compressed)**: Full **Han Xiaomang *Xixiawen Cidian*** (25,209 rich entries, 21,651 primary examples, 742 positional components/radicals) + **Li Fanwen *Jianming Xia-Han Zidian*** (4,505 FlagRain `mixocr-v4.9` OCR entries and 10,883 examples) + pre-glossed Leipzig interlinear alignments (with full 38,769-entry `Qwen2.5-3B` V4 MLX re-glossing synced across local and online editions).
  - **`li_fanwen_pages.sqlite` (~137 MB) & `han_xiaomang_pages.sqlite` (~388 MB)**: All **730** clickable original scanned pages of Li Fanwen's *Jianming Xia-Han Zidian* and all **4,872** clickable original scanned pages of Han Xiaomang's *Xixiawen Cidian* (for non-commercial academic study and philological research).
- **Extant Tangut Manuscript Search (`存世西夏文獻檢索` · 27,058 Unified Entries Across 9 Catalogs)**: Available across both local SQLite + FTS5 (`scripts/build_tangut_unified_catalog.py`) and the online web app (`#catalog`, powered by compressed `tangut_catalog_extra.json.gz`), unifying **9 major international Tangut manuscript catalogs and concordances**—**Zhang Enfu (張恩輔, 2024)** *General Catalog of Extant Tangut and Khara-Khoto Manuscripts* (815 pages, 21 global collections, 19,974 entries), **Gorbacheva & Kyčanov (1963)** *Тангутские рукописи и ксилографы*, **Tatsuo Nishida (1977)** *Catalogue of Tangut Buddhist Sūtras*, **E. I. Kyčanov (1999)** *Catalogue of Tangut Buddhist Texts* (with `ТАНГ` / `Tang` special collection numbers), **Hui Fuping & Duan Yuquan (2015)** *Annotated Catalogue of Tangut Manuscripts*, and **Andrew West / BabelStone** concordances (**IOM Pressmarks**, **IOM Inventory Numbers**, **Tangut Titles**, and **British Library EAP140**)—with catalog-source filtering and automatic **Cyrillic ↔ Latin homoglyph and Roman-numeral normalization** (so Latin queries like `TK106`, `Tang 79`, or `Inv.5522` transparently match Russian shelfmarks `ТК106`, `ТАНГ 79`, and `Инв.No.5522`).
- **Targeted Grammar Rule Injection & Zero-Token Verified Gloss Memory**: Stores hundreds of structured grammatical, phonological, lexical, textual-criticism, and auto-synced user-verified terminology rules in `grammar_kb.json`. User-verified terminology rules receive top priority alongside morpheme-matched grammar rules, while exact clause hits return instantaneously at zero token cost.

### 5. Universal Dependencies Syntax Search, Statistics, Tree Visualization & Cross-Linguistic Typology
Accessible directly from both the Home Portal and the Tangut Corpus workspace, Vyutpatti embeds a zero-dependency Universal Dependencies (CoNLL-U) syntactic workbench:
- **Grew-match Pattern Query Engine**: Supports full `pattern { ... }` and `without { ... }` structural queries (matching node `upos`, `lemma`, `form`, `deprel`, `FEATS`, `Gloss`, `LTranslit` regexes, directed dependency edges `H -[obj|obl]-> D`, and linear precedence `A < B` / `A << B`), paired with one-click linguistic presets and live head-final vs. head-initial ratios.
- **Dual-Sūtra & Subcorpus Statistical Comparison**: Compares *Lotus Sūtra* Ch. 25 (84 sentences) vs. *Avataṃsaka Sūtra* Fasc. 77 (419 sentences) in `UD_Tangut-MiCA`—or any two treebanks—across sentence length, Mean Dependency Distance (MDD), head-final rate, non-projectivity, 8-dimension word-order profiles, high-frequency case markers, verb argument frames, and clickable UPOS/DEPREL divergence tables (`Δ%`).
- **Publication-Grade Interactive SVG Dependency Tree Visualizer & Round-Trip CoNLL-U I/O**: Renders non-overlapping Bézier dependency arcs with multi-script typography (`Tangut N4694`, `Tiro Devanagari Sanskrit`, `Qomolangma Ume`, `Charis SIL` IPA), white-paper publication mode vs. dark mode, 10-column token inspection, custom `.conllu` upload, and one-click exports to **vector `.svg`**, **2× Retina `.png`**, **LaTeX `tikz-dependency`**, and standard **`.conllu`** (interoperable with **ArboratorGrew**, **ConlluEditor**, and **Grew-match Web**).
- **Cross-Linguistic Sino-Tibetan & Buddhist Indic UD Comparison**: Bundles official Universal Dependencies reference treebanks—**Tangut (`UD_Tangut-MiCA`)**, **Classical Chinese (`UD_Classical_Chinese-Kyoto`)**, **Modern Chinese (`UD_Chinese-GSD`)**, **Sanskrit (`UD_Sanskrit-UFAL`)**, and **Pāli (`UD_Pali-PaliCanon`)**—into a unified 8-parameter typological comparison matrix (`OV`, `SV`, `Postp N-ADP`, `Adj-N`, `Gen-N`, `Dem-N`, `Rel-N`, `V-Aux`).

### 6. Cross-Platform Runtime, Multi-Channel Execution, Sync & Quota Governance
- **Native Cross-Platform Desktop Support & Instant Local Startup (macOS · Windows 10/11 · Linux)**: Zero C++ compilation (`node:sqlite` built into Node.js 22.13+), off-thread `worker_threads` corpus diff-sync (`corpusSyncWorker.ts`), non-blocking stale-while-revalidate CLI probes, cached `/api/home/summary` and metadata loaders, non-render-blocking async font loading, automatic pure-JS `unpdf` zero-token local PDF page extraction on Windows/Linux (paired with macOS PDFKit + `unpdf` fallback on macOS), cross-platform Python venv/CLI resolution, Windows-safe SQLite mirroring, and automatic detection of macOS and Windows cloud-drive mounts.
- **Multi-Channel AI Execution**: Supports **Google Gemini** (`Gemini 4 Neon` primary with adaptive thinking depth), zero-API-billing execution via the locally fine-tuned `tangut-glosser` NLP engine and local Antigravity CLI (`agy`), and native OpenAI-compatible streaming adapters for **DeepSeek**, **Alibaba Cloud DashScope Qwen**, **Zhipu GLM BigModel**, **Moonshot Kimi**, **Volcengine Ark Doubao**, and **Custom OpenAI-Compatible / Local Ollama** endpoints.
- **Cloud-Backed Library & Direct WebDAV Sync**: Persists all data as inspectable JSON and Markdown in a user-selected directory (auto-detecting **Nutstore / 堅果雲**, **OneDrive**, **Baidu Netdisk**, **Aliyun Drive**, **Google Drive**, and **iCloud Drive**), with native zero-dependency **WebDAV Push/Pull Sync**, optional GitHub Release mirror (`VYUTPATTI_GITHUB_MIRROR`), and bidirectional Google Cloud Storage / Cloud Run deployment.

---

## Quick Start

Vyutpatti runs natively on **macOS, Windows (10/11), and Linux** with zero native C++ build steps.

### Prerequisites
- **Node.js `>= 22.13` (LTS or Node 24+)** — required for the built-in `node:sqlite` + FTS5 engine powering the Tangut dictionary databases, scanned-page stores, and corpus index (no C++ compiler or `node-gyp` needed on Windows).
- **Python 3** (optional — only needed for local transliteration helpers, FlagRain ONNX OCR, or local MLX/dictionary scripts).

### Local Setup (macOS / Windows PowerShell / Linux)
```bash
git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client install
npm --prefix server install
npm run build
npm start
```

Open `http://127.0.0.1:3188` in your browser (or launch `Vyutpatti.app` / `python3 start_vyutpatti.py` on macOS).

> **Cross-Platform Notes**:
> - **PDF & Word Import**: Local zero-token PDF page extraction automatically uses pure-JS `unpdf` on Windows/Linux (and macOS PDFKit + `unpdf` fallback on macOS). Modern `.docx` files with footnotes and endnotes are parsed natively via `mammoth`.
> - **Included Dictionary, Sample Paper & Corpus Data**: On first launch, Vyutpatti automatically seeds the open-access sample reading paper **Zhouyang Ma, *“Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources”*** (*JAOS* 145.1, 2025; [OEAW Open Access PDF](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf)), Dr. Tatsuo Nishida's *The Story of Tangut Script* (《西夏文字の話》 via `patrick-llgc/Learning-Tangut`, local reader only), the bundled ***Suijin* (`《碎金》`, 12 folios + 116 GX2024.11 Leipzig entries)** and ***Ezang 15* (`《俄藏15》`, 7 folios + 69 curated Leipzig entries)** vertical woodblock ancient-book corpora, the **1,814-entry `tinbreaker/tangut-text`** open Tangut corpus, the bundled **Juyongguan Cloud Platform (居庸關雲台東壁〈造塔功德記〉)** trilingual starter corpus (177 verified Leipzig entries + 264 multilingual parallel units), and automatically downloads the complete Tangut dictionary data pack from [`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) into `~/.vyutpatti-dictionaries/`. Use `npm run download-dicts -- --text-only` for the compact 38 MB text + gloss pack without scan images, or set `VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD=1` to skip auto-download.
> - **Cloud Run Deployment**: See [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md) for container deployment with access-password protection and Google Cloud Storage persistence.

---

## Project Structure

```text
vyutpatti/
├── start_vyutpatti.py          # Cross-platform launcher & local setup helper
├── package.json                # Root workspace scripts (build, start, download-dicts, test)
├── MODEL_CARD.md               # Tangut Leipzig Glosser V3 benchmarks, specs & data governance
├── THIRD_PARTY_LICENSES.md     # Third-party treebank, font, WASM & dictionary attributions
├── CLOUD_DEPLOY.md             # Docker / Google Cloud Run + GCS deployment guide
├── Dockerfile                  # Production multi-stage container build
├── docs/                       # Zero-install GitHub Pages static web app (leonieguo.github.io/vyutpatti)
│   ├── index.html & app.js     # Online Lexicon (+Outline Sidebar, EN gloss, 6-scholar card, Wenhai), IME, Converter, Vertical Classics, Juyongguan, tinbreaker & 9-Catalog Manuscript Search
│   ├── mkpoli-tools.js         # Client-side Handwriting Lookup, Wenhai Fanqie Chains & Tangut Rhyme Chart
│   ├── ancient-books/          # Calligraphic cover title leaves for 《碎金》 vertical ancient-book edition
│   ├── tangut-synth.js         # GX2024.11 / GHC Tangut phonology & Gong 2025 tone contour engine
│   ├── wasm/                   # Bundled CHIMERA WASM physical vocal-tract synth (MIT)
│   ├── fonts/                  # Bundled Tangut N4694, Plangothic P1/P2 (CJK Ext B–I), Charis SIL & Tibetan reference fonts
│   └── webdata/                # Sharded dict & 256 V4 MLX pregloss shards, tangut_philology_ext.json.gz, tangut_cangjie.json.gz, tinbreaker_corpus.json, wenhai_index.json, Suijin/Ezang 15 & 9-catalog index (tangut_catalog_extra.json.gz)
├── client/                     # React + TypeScript + Vite philological workbench UI
│   ├── public/
│   │   ├── ancient-books/      # Calligraphic cover title leaves for local 《碎金》 vertical woodblock viewer
│   │   ├── fonts/              # Bundled Charis SIL, Tiro Devanagari, Qomolangma, Tangut N4694 & Plangothic P1/P2 (CJK Ext B–I)
│   │   ├── wasm/               # CHIMERA WASM engine & 5,878-glyph GX2024.11/GHC pronunciation map
│   │   ├── webdata/            # Bundled tangut_philology_ext.json.gz, tangut_cangjie.json.gz, tangut_chars.json, mkpoli/* & wenhai_index.json
│   │   └── manuscript-bg.jpg   # Bundled manuscript backdrop & cover artwork
│   └── src/
│       ├── components/         # Reader, ⌘K Search, Gloss Studio, Corpus (+Directory & AncientBookTypesetterStudio), Dict (+Outline Sidebar, TangutPhilologyExtCard, Handwriting/Chains/Chart & Wenhai), IME, UD Tree
│       ├── utils/              # Tangut CHIMERA synth, PhilologyExt loader, AncientBook typesetter, Wenhai index loader, search normalization & HMST helpers
│       └── i18n.tsx            # Live 中文 / EN interface & translation-target switcher
├── server/                     # Node.js 22+ Express API & zero-dependency node:sqlite + FTS5 engine
│   ├── src/                    # Corpus store & corpusSyncWorker, AncientBookService, Reader search, Layout/Table optimizer, TangutImeService, Gloss/KB, OCR, WebDAV
│   ├── philology/
│   │   ├── src/                # Offline Tibetan/Sanskrit translit, Tangut lookup & OCR bridges
│   │   ├── starter-data/       # Bundled Atiśa & Nishida local reader texts, Suijin & Ezang 15 vertical books, tinbreaker corpus & Juyongguan corpus
│   │   ├── ud-treebanks/       # Bundled Tangut (MiCA), Classical/Modern Chinese, Sanskrit & Pāli UD
│   │   ├── tangut_cangjie.json.gz # 11,792-code Tangut Cangjie table & 26-key component roots (7,058 glyphs)
│   │   └── tangut_ime_table.json  # 6,090-glyph Four-Corner & Xia-Han Zidian IME table
│   └── tests/                  # Automated regression suite (45 tests: Cangjie/EN IME, Typesetter, isolation, HMST, search & sync)
└── scripts/                    # Dictionary download, unified 9-catalog SQLite builder, TangutTranslator/Cangjie/Abinius/tinbreaker/Suijin/Ezang 15 importers & Wenhai builders
```

---

## Training

Local training for Vyutpatti's companion Tangut Leipzig auto-glosser (`tangut-glosser` V3 · Unified Leipzig Standard) runs on **Apple Silicon via MLX** (or on NVIDIA GPUs via PyTorch QLoRA). On a **16 GB Apple M4**, fine-tuning the default `Qwen2.5-3B-Instruct-4bit` adapter (`rank=24`, `14` layers, `500` steps) completes in approximately **20 minutes** with zero memory swap.

```bash
# Install Apple Silicon MLX training & inference dependencies
python3 -m venv .venv-mlx
.venv-mlx/bin/pip install mlx mlx-lm

# Build canonical V3 splits & run In-Domain / OOD dictionary baseline evaluation
bash scripts/run_pipeline.sh

# Fine-tune QLoRA adapter on 16 GB Apple Silicon (swap-free)
.venv-mlx/bin/python -m tangut_glosser.train_mlx --config configs/mlx_lora_m4_v3.yaml

# Evaluate In-Domain & Out-of-Domain generalization
.venv-mlx/bin/python -m tangut_glosser.predict_mlx \
  --test data/splits_v3/test.jsonl --out data/mlx_v3_indomain_preds.jsonl
.venv-mlx/bin/python -m tangut_glosser.evaluate \
  --test data/splits_v3/test.jsonl --pred-jsonl data/mlx_v3_indomain_preds.jsonl

# Launch local zero-token inference endpoint for Vyutpatti (Settings → Local Glosser)
.venv-mlx/bin/python -m tangut_glosser.serve_api --port 8765
```

<details>
<summary>Full <code>tangut-glosser</code> V3 reproduction pipeline &amp; active-learning flywheel</summary>

1. **Data Quarantine & Canonical Normalization**: `scripts/run_pipeline.sh` extracts only human-verified (`Verified`, 2× upsampled) and validated scholarly (`Imported`) Leipzig examples from your authorized local `Vyutpatti-Library` alongside open resources (`UD_Tangut-MiCA`, `semakosa/tangut-tools` `GX2024.11`, and the bundled *Juyongguan* starter corpus), strictly quarantining all unverified `draft` records and normalizing affixes/tags to a unified canonical Leipzig standard.
2. **Lexicon-Augmented Prompting**: Each training and inference sample is enriched offline with `GX2024.11` phonological readings, closed-class functional candidates, and **Han Xiaomang** / **Li Fanwen** dictionary glosses so the adapter focuses capacity on contextual word segmentation and functional disambiguation.
3. **Optional 7B Scale-Up**: Machines with 24 GB+ unified memory or VRAM can switch to `--config configs/mlx_lora_m4_v3_7b.yaml` (`Qwen2.5-7B-Instruct-4bit`).
4. **Human-in-the-Loop Flywheel**: Proofreading ambiguous morphemes in Vyutpatti's **Active Review** queue or inline Reader gloss editor immediately promotes entries to `Verified` and syncs custom terminology to `grammar_kb.json` (deterministically enforced at inference time and fed back into the next V3.x training cycle).

</details>

Full V3 training splits and fine-tuned adapter weights depend on local personal libraries, copyrighted scholarly monographs, and intermediate artifacts and are not distributed in this repository. Cross-genre monograph benchmarks, data quarantine rules, and full model details are documented in [MODEL_CARD.md](MODEL_CARD.md).

### Local Cursive Tangut OCR Adapter (`mixocr-v4.9-cursive-v1`)

To extend FlagRain's `mixocr-v4.9` ONNX engine to cursive Tangut manuscripts (*caoshu* 草書) without degrading printed or woodblock accuracy—and without being overwritten by 12-hour upstream `tangut-mixocr` auto-updates—Vyutpatti ships a reproducible zero-forgetting **Dual-Stream Cursive Residual Adapter** (`scripts/train_tangut_cursive_ocr.py` + `server/philology/src/flagrain_cursive_ocr.py`):

- **Training & Reference Sources**: Automatically fetches and indexes Andrew West's **BabelStone Cursive Tangut** collections ([`CursiveExamples.html`](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) & [`CursiveTangut.html`](https://www.babelstone.co.uk/Tangut/CursiveTangut.html)), covering **108 Unicode Tangut characters** (**210 real cursive glyph examples** from Arakawa Shintaro & Ono Hiroko 2016 *Hàinián Xīnfǎ* 亥年新法, Baisigou Square Pagoda `F056`/`F065`, and `G31`), alongside **24 reference plates** (7 Kolokolov & Kyčanov 1966 cursive component tables, 12 Baisigou `F027` cursive scroll plates, and 5 Arakawa 2016 appendix plates).
- **Zero-Forgetting Hybrid Architecture**: Losslessly exposes `glyph.onnx`'s dual 512-dim L2-normalized visual embeddings (`/base/Div_output_0` + `/expert/Div_output_0`, 1,024-dim total, `0.0` score diff) into `~/.vyutpatti-flagrain/cursive-model/glyph_embed.onnx`, then trains an L2-regularized residual linear adapter + cursive-vs-printed domain detector (`2,100` calligraphic brush augmentations + `774` printed/degraded `Tangut N4694` & `Noto Serif Tangut` negative controls) fused with an augmented multi-prototype cosine bank and a confidence-calibrated domain gate (`cursive_adapter.npz`, ~2.3 MB).
- **Verified Benchmarks** (strict zero-leakage Leave-One-Out Cross-Validation on 173 unseen real cursive forms across 71 multi-form characters + 387 unseen printed/degraded holdout glyphs):

| Benchmark Split | Samples | Baseline `mixocr-v4.9` | `mixocr-v4.9-cursive-v1` | Gain (Δ) |
|---|---:|---:|---:|---:|
| **Unseen Real Cursive Manuscript (LOOCV Top-1)** | 173 | 30.64% | **61.27%** | **+30.63%** |
| **Unseen Real Cursive Manuscript (LOOCV Top-5)** | 173 | 47.40% | **82.66%** | **+35.26%** |
| **Unseen Real Cursive Manuscript (LOOCV Top-24)** | 173 | 65.90% | **89.02%** | **+23.12%** |
| **All 108 Chars Calligraphic Distortion Stress-Test (Top-1)** | 210 | 30.95% | **100.00%** | **+69.05%** |
| **Unseen Printed & Degraded Woodblock Holdout (Top-1)** | 387 | 100.00% | **100.00%** | **0.00% (Zero Regression)** |

```bash
# Train / rebuild the local BabelStone Cursive Tangut OCR adapter (~1 min on CPU)
~/.vyutpatti-flagrain/.venv/bin/python scripts/train_tangut_cursive_ocr.py

# Single cursive glyph recognition API (returns Top-24 Unicode candidates + BabelStone atlas metadata)
curl -F "file=@cursive_char.jpg" -F "cursiveMode=auto" http://127.0.0.1:3001/api/flagrain/glyph
```

---

## Acknowledgments

The continuous refinement of Vyutpatti owes a deep debt of gratitude to the open philological resources, digital humanities platforms, linguistic corpora, and font infrastructures created by the academic and open-source communities:

- **My Teacher, Prof. Dorji Wangchuk (Universität Hamburg)**: For the *Hamburg Manual of Style for Tibetology (HMST)*, which serves as Vyutpatti's living reference for transliteration, citations, and academic formatting.
- **My Teacher, Prof. Zhouyang Ma (馬洲洋), & Colleagues in the Tangut Language Course**: Warmest gratitude to my Tangut teacher, Prof. Zhouyang Ma—who has taught me Tangut since 2023, and whose open-access study *“Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources”* (*JAOS* 145.1, 2025) also serves as Vyutpatti's bundled sample reading paper—as well as to the teachers and classmates with whom I have studied Tangut over the past three years, who gave me the inspiration and motivation to build this application.
- **Dr. Sun Yida (孫禕達博士)**: Grateful thanks to Dr. Sun Yida for contributing primary textual materials to Vyutpatti's test corpus.
- **Andrew West (魏安老師 / BabelStone, [babelstone.co.uk/Tangut/Wenhai.html](https://www.babelstone.co.uk/Tangut/Wenhai.html) · [CursiveTangut.html](https://www.babelstone.co.uk/Tangut/CursiveTangut.html) · [CursiveExamples.html](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) · [IOM_Pressmarks.html](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html))**: Warmest gratitude to Andrew West—on 22 June 2024 I had the privilege of corresponding with him by email regarding numerous details of Tangut numismatics/coins, and he has always generously shared his knowledge and materials with me, alongside his foundational Unicode Tangut / N4694 work, BabelStone Tangut fonts, the open [*Wenhai* (《文海》) Lookup & Rhyme Index](https://www.babelstone.co.uk/Tangut/Wenhai.html) (based on Shi Jinbo, Bai Bin & Huang Zhenhua's *Wenhai Yanjiu*, 1983), his open **Tangut Manuscript Catalog Concordances** ([`1999_Catalog.html`](https://www.babelstone.co.uk/Tangut/1999_Catalog.html), [`IOM_Pressmarks.html`](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html), [`IOM_Inv_Nos.html`](https://www.babelstone.co.uk/Tangut/IOM_Inv_Nos.html), [`TangutTitles.html`](https://www.babelstone.co.uk/Tangut/TangutTitles.html), and [`EAP140.html`](https://www.babelstone.co.uk/Tangut/EAP140.html)), and the curated **Cursive Tangut** reference collections ([`CursiveTangut.html`](https://www.babelstone.co.uk/Tangut/CursiveTangut.html) & [`CursiveExamples.html`](https://www.babelstone.co.uk/Tangut/CursiveExamples.html), incorporating Arakawa Shintaro & Ono Hiroko 2016, Kolokolov & Kyčanov 1966, and Baisigou Square Pagoda manuscripts) powering Vyutpatti's local cursive Tangut OCR adapter.
- **`Abinius/Tangut` — *Tangut Dictionary · 番漢合時掌中珠* ([voue.cn](https://voue.cn) · [github.com/Abinius/Tangut](https://github.com/Abinius/Tangut))**: Warmest gratitude to **Abin Cheung (張斌 / voue.cn)** for sharing the 75-field Tangut philological dataset under free non-commercial academic terms (`Copyright (c) 2026 Abin Cheung / voue.cn`)—contributing six-scholar phonological reconstructions (Kychanov 2006, Miyake 2019, Nishida 1966, Sofronov 1968 alongside GX & GHC), cross-dictionary concordance IDs (`Kxxxx`, `Sxxxx`, Nishida 1966), New/Old *Tongyin* (《同音》) homophone groupings, *Wenhai Baoyun* (《文海寶韻》) & *Hebian* (《合編》) fanqie references, syllable structural breakdowns, IDS/component/Cangjie/N4522 stroke codes, four-system radical mappings, and 251 supplementary Tangut compounds across both Vyutpatti's online web app and local desktop lexicon.
- **`C27Ezx/TangutTranslator` ([github.com/C27Ezx/TangutTranslator](https://github.com/C27Ezx/TangutTranslator)) & Alan Downes ([tangut.info](https://tangut.info/))**: Sincere thanks to **C27Ezx (`SomeArchUser`)** for open-sourcing `TangutTranslator` (MIT License) and to **Alan Downes** for the underlying `tangut.info` lexicon, contributing structured English translations, short keywords, parts of speech (`N`, `V`, `ADJ`, `ADV`, `T`, etc.), and phonetic classes for 5,979 Tangut characters across Vyutpatti's online and local lexicons and IME.
- **`Hulenkius/rime_tangutcjkk` ([github.com/Hulenkius/rime_tangutcjkk](https://github.com/Hulenkius/rime_tangutcjkk)) & KAWASAKI Keigo (河崎啓剛)**: Warmest thanks to **KAWASAKI Keigo** (2016 *A suggestion for encoding Tangut glyphs*), **hulenkius**, and **Xiaoxuan You** for developing and maintaining the Tangut Cangjie (西夏文倉頡) RIME code table (11,792 code-to-glyph mappings covering 6,175 Tangut ideographs and 768 Unicode Tangut Components via `p`-prefix entry), which powers Vyutpatti's Tangut Cangjie IME across both the local desktop app and the online web app.
- **Gu-Jin Wenzi Jicheng (古今文字集成, [ccamc.org](http://ccamc.org)) & Jerry You (`tangut_xhzd`)**: For foundational digital lexical indexing, Tangut glyph-to-reconstruction references, and the 6,090-entry Four-Corner and *Xia-Han Zidian* serial input tables (`tangutUnicode2023` / `tangut_xhzd`).
- **Tangut Script Annotation Tool ([tinbreaker.github.io/Tangut-Script-Annotation-Tool](https://tinbreaker.github.io/Tangut-Script-Annotation-Tool/)) & `tinbreaker/tangut-text` ([github.com/tinbreaker/tangut-text](https://github.com/tinbreaker/tangut-text))**: Warmest gratitude to **tinbreaker** for open Tangut textual annotation workflows, lexicographical reference resources, and the open-source Tangut primary-text corpus (`tinbreaker/tangut-text`)—bringing together *Leilin* (《類林》, derived from Guillaume Jacques's *Leilin database* aligned to *Russian Khara-Khoto Vol. 11*), *Sāgara-nāgarāja-paripṛcchā* (《佛為海龍王說法印經》, T599, via BabelStone), *Wanbingsan* (《萬病散》, via BabelStone), three witnesses of the *Lotus Heart Sūtra* (《妙法蓮華心經》, edited by Sun Bojun), and *Xinji Suijin Zhizhangwen* (《新集碎金置掌文》, consulting Odaka Yūji, Nie Hongyin & Shi Jinbo)—now integrated into Vyutpatti's searchable Tangut corpus.
- **`patrick-llgc/Learning-Tangut` ([github.com/patrick-llgc/Learning-Tangut](https://github.com/patrick-llgc/Learning-Tangut))**: Grateful thanks to **patrick-llgc** for compiling and sharing the Chinese translation of Dr. Tatsuo Nishida's (西田龍雄, 1989) classic introduction *The Story of Tangut Script* (《西夏文字の話》), included in Vyutpatti's Text Reader.
- **Universal Dependencies — `UD_Tangut-MiCA` ([github.com/UniversalDependencies/UD_Tangut-MiCA](https://github.com/UniversalDependencies/UD_Tangut-MiCA)) & Comparative UD Treebanks (`UD_Classical_Chinese-Kyoto`, `UD_Chinese-GSD`, `UD_Sanskrit-UFAL`, `UD_Pali-PaliCanon`)**: For the annotated Tangut CoNLL-U dependency treebank and official Sino-Tibetan and Indic reference treebanks.
- **Grew / ArboratorGrew & ConlluEditor Ecosystem ([grew.fr](https://grew.fr), [arborator.grew.fr](https://arborator.grew.fr))**: For CoNLL-U pattern-matching query conventions and collaborative dependency-tree annotation standards.
- **`semakosa/tangut-tools` ([github.com/semakosa/tangut-tools](https://github.com/semakosa/tangut-tools))**: Developed by Xun Gong (University of Vienna) and collaborators, providing the `tgtortho` library and `GX2024.11` phonological dataset.
- **DharmaMitra ([dharmamitra.org](https://dharmamitra.org))**: For high-accuracy OCR infrastructure for Sanskrit and Classical Tibetan philological materials.
- **FlagRain Tangut OCR (`FlagRain/tangut-mixocr`, [github.com/FlagRain/tangut-mixocr](https://github.com/FlagRain/tangut-mixocr) · [ocr.flagrain.cn](https://ocr.flagrain.cn))**: For the open-source mixed Tangut–Chinese ONNX line-level OCR engine (`mixocr-v4.9`) and proofreading web platform.
- **Tangut Converter V1.5 Contributors**: For compiling and maintaining the cross-encoding mapping tables bridging Jing Yongshi (`JYS`), Taiwan `tangut`, Taiwan XMXH, Li Fanwen *Xia-Han Zidian* indices (`L08`), and Unicode Tangut.
- **`mkpoli/tangut-input` ([github.com/mkpoli/tangut-input](https://github.com/mkpoli/tangut-input) · [tangut.mkpo.li](https://tangut.mkpo.li/))**: Warmest thanks to **mkpoli** for creating and open-sourcing `tangut-input` (MIT License), whose Tangut Cangjie interactive dead-key keyboard, prefix/1-edit fuzzy lookup design ([`tangut.mkpo.li/cangjie`](https://tangut.mkpo.li/cangjie)), client-side 32×32 multi-font Chamfer/direction-field handwriting recognition engine and templates ([`tangut.mkpo.li/draw`](https://tangut.mkpo.li/draw)), *Digital Wenhai* fanqie chain explorer ([`tangut.mkpo.li/chains`](https://tangut.mkpo.li/chains), built on Mathieu Beaudouin's *The Digital Wenhai* 2026, CC BY 4.0), and Tangut Rhyme Chart & Fanqie Upper×Lower spelling grid ([`tangut.mkpo.li/chart`](https://tangut.mkpo.li/chart), incorporating Gong Hwang-cherng, Li Fanwen, Guo Shuyuan & Sun Bojun) directly power Vyutpatti's Tangut Cangjie IME, Handwriting Lookup, Fanqie Chains, and Rhyme Chart modules across both the local desktop app and the online web app.
- **CHIMERA Vocal Synth ([jamesondh/chimera-vocal-synth](https://github.com/jamesondh/chimera-vocal-synth))**: MIT-licensed Rust/WebAssembly physical vocal-tract synthesizer powering Vyutpatti's zero-token browser-native Tangut reconstructed pronunciation (`GX2024.11` with Gong Xun 2025 tone prosody & `GHC`).
- **Tangut Phonology, Lexicography & Unicode Font Pioneers**: **Gong Xun** ([`semakosa/tangut-pronunciation-db`](https://github.com/semakosa/tangut-pronunciation-db), `GX2024.11` & *Tone values of Tangut* 2025), **Hwang-cherng Gong** (GHC reconstructions), **Li Fanwen** (*Xia-Han Zidian* numbering), **Andrew West** (**BabelStone Tangut**, Unicode Tangut encoding / N4694, and the open [*Wenhai* (《文海》) Lookup & Rhyme Index](https://www.babelstone.co.uk/Tangut/Wenhai.html) based on Shi Jinbo, Bai Bin & Huang Zhenhua's *Wenhai Yanjiu* 1983), and the **Tangut Unicode / Mojikyo** research community.
- **Central Academy of Fine Arts (CAFA) Library Self-Built Digital Resources ([`dlib.cafa.edu.cn/viewer/5216`](http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=))**: For open-access preservation and online display of the high-resolution rubbing of the *Hexaglot Inscriptions on the East Wall of the Cloud Platform at Juyongguan*.
- **Zhang Enfu (張恩輔) & International Tangut Manuscript Catalog Compilers**: Warmest thanks to **Zhang Enfu** for compiling the 815-page [*General Catalog of Extant Tangut and Khara-Khoto Manuscripts* (2024 Edition)](https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_), alongside the foundational manuscript catalogs integrated into Vyutpatti's unified **Extant Tangut Manuscript Search**—**Z. I. Gorbacheva & E. I. Kyčanov (1963)** *Тангутские рукописи и ксилографы*, **Tatsuo Nishida (1977)** *Catalogue of Tangut Buddhist Sūtras*, **E. I. Kyčanov (1999)** *Catalogue of Tangut Buddhist Texts*, **Hui Fuping & Duan Yuquan (2015)** *Annotated Catalogue of Tangut Manuscripts*, and **Andrew West (BabelStone)** IOM & British Library EAP140 concordances.
- **`vRain` ([github.com/shanleiguang/vRain](https://github.com/shanleiguang/vRain))**: Warmest gratitude to **shanleiguang** (兀雨書屋) for creating and open-sourcing **vRain** (MIT License), whose two-level classical Chinese woodblock layout design (canvas/paper geometry + book/typography parameters) and inline markup conventions (double-column warichu `【】`, folio/half-leaf breaks `%`/`$`, end-of-folio colophons `&`, wavy booklines `《》`, decorative frames `〔〕`/`〈〉`, side annotations, and non-occupying punctuation) directly inspired Vyutpatti's local interactive Tangut Ancient Book Vertical Typesetter & Live Layout Studio.
- **SIL International & Tiro Typeworks**: For the open-licensed **Charis SIL**, **Gentium Plus**, and **Tiro Devanagari Sanskrit** typefaces.
- **Google AI Ultra**: Grateful thanks to Google AI Ultra for coding assistance throughout the development of Vyutpatti, as well as for drafting the README documentation—both the Chinese and English introductions to this website were written by it.

---

## Postscript

The purpose of building this small web application is to connect a single end-to-end philological workflow: reading journal articles and monographs → automatically collecting the textual data one needs while reading (including, but not limited to, cited primary passages and footnotes) → consulting dictionaries → and comparing them against related Sanskrit, Tibetan, Tangut, and Chinese textual witnesses.

Within the broader academic community, Tangut Buddhist studies—both Tibetan and Chinese Buddhist traditions preserved in Tangut—often feels like a massive black box. On the one hand, Tangut graphs are visually intricate, legacy font encodings remain mutually incompatible, and existing scholarship is scattered across journals and monographs in English, Russian, Japanese, German, and Chinese. On the other hand, many scholars working on Indian Buddhism, Tibetan Buddhism, Chinese Buddhist history, or Central Asian history—even while recognizing that the Khara-Khoto and Tangut corpora preserve crucial early parallel texts, biographies of Buddhist masters, and ritual literature—still find it difficult to engage directly with this material because of the steep entry barrier of the Tangut script. Yet scholarship has much to fear from insularity: if researchers outside Tangut studies cannot read or engage with these publications, Tangut studies loses valuable opportunities for substantive interdisciplinary dialogue and constructive criticism.

The initial impetus for developing this tool arose from my desire to read the French-language linguistic descriptions of Tangut produced by Prof. Guillaume Jacques and his research group, as well as earlier Russian-language monographs on Tangut philology. While writing my undergraduate thesis in 2026, reading Alexander Zorin's Russian monographs also became an immediate practical necessity. Because this coincided with a period of intensive preparation for German examinations, I had no time to undertake systematic study of French or other modern research languages, and had previously relied on teachers and friends fluent in French and Russian to help read this scholarship. Today, however, with the assistance of advanced artificial intelligence, Vyutpatti grew directly out of that practical research need.

In the course of research, I have repeatedly felt the need to systematically collect new insights into the semantics and syntactic functions of individual Tangut graphs scattered across monographs, journal articles, and footnotes. Within existing scholarship, even an article of modest overall quality may conceal an incisive footnote; conversely, a study may cite an invaluable primary example while offering a questionable interpretation of it. Following the spirit of Prof. Nathan Hill's Tibetan verb lexicon, aggregating these dispersed clues into a searchable philological reference would be of immense scholarly value.

Accordingly, my original design was for the system, in its initial stage, to automatically generate preliminary grammatical glosses and ingest them into a personal corpus—prior to refinement and fine-tuning against my own rigorous philological collations—relying primarily on the underlying model's linguistic competence together with embedded reference rules. *(Update: Since writing this postscript, Vyutpatti has progressively begun learning from human-verified texts, knowledge-base terminology rules, and iterative local QLoRA fine-tuning via `tangut-glosser` V3.)* From a technical standpoint, whereas Handwritten Text Recognition (HTR) for Tangut manuscripts remains genuinely difficult, Optical Character Recognition (OCR) for standardized computer Tangut fonts such as **Tangut N4694** and common digital typefaces is comparatively tractable: comprehensive recognition and entry extraction can readily yield new lexical inventories. The primary technical bottleneck still to be overcome lies in mixed-script OCR where Tangut graphs are typeset alongside Chinese, German, French, English, Japanese, and the International Phonetic Alphabet (IPA). Yet as artificial intelligence continues to mature, the technical threshold for mixed-script philological recognition is steadily falling, and robust, reliable solutions are becoming increasingly feasible.

---

## Contact

For academic inquiries, philological feedback, bug reports, or collaboration, please feel free to reach out via email at [xiajie.guo@studium.uni-hamburg.de](mailto:xiajie.guo@studium.uni-hamburg.de) or open an issue on [GitHub Issues](https://github.com/LeonieGUO/vyutpatti/issues).

---

## License

MIT License. See [LICENSE](LICENSE) for Vyutpatti's source code, and [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for bundled linguistic treebanks, fonts, and third-party data attributions.

---

<div align="center">
  <p><a href="#overview">↑ Back to English</a></p>
</div>

## 概述

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

**Vyutpatti（ཚིག་དོན་རིག་པ།）**是一套面向**梵語**、**古典藏語**與**西夏語**佛教研究及歷史比較語言學的開源多語語文學閱讀工作台、自動化萊比錫逐詞標註系統、多編碼西夏字體轉換器，以及 NotebookLM 式結構化語料庫與知識庫環境。

本專案的編輯體例、轉寫規範與書目引著嚴格遵循多傑旺秋（Dorji Wangchuk）教授所編《漢堡藏學體例手冊》（*Hamburg Manual of Style for Tibetology, HMST*，2026 年 11 月 3 日版，漢堡大學）。

> **免安裝線上版（[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)）**：無需下載與配置環境，打開瀏覽器即可零 Token 即時體驗六大模組——**文本閱讀器測試用頁（`#reader`，收錄馬洲洋 2025 開放取用論文全文 171 段雙語、94 條同步腳註與 38 處段內萊比錫標注＋CHIMERA 擬音朗讀）**、**西夏語辭書查詢（具備側邊「條目導航」大綱、38,769 條 `Qwen2.5-3B` V4 MLX 詞典例句預標註、整合 `C27Ezx/TangutTranslator` 5,979 字英文釋義與詞性、`Abinius/Tangut` 六家擬音與多辭書編號、《文海》3,070 條刻本影印查字與平聲 97 韻總覽 [`#lexicon?tab=wenhai`](https://leonieguo.github.io/vyutpatti/#lexicon?tab=wenhai)、手寫查字、反切鏈、西夏韻圖與 CHIMERA 物理聲道擬音朗讀）**（`#lexicon`）、**西夏文在線輸入法（預設智慧自動辨識，整合四角號碼、夏漢序號、擬音、中英詞義反查與河崎啓剛西夏倉頡 11,792 碼／26 鍵動態死鍵字根鍵盤／768 部件直輸）**（`#ime`）、**多編碼西夏字體轉碼器 V1.5.1**（`#converter`）、**西夏語自動萊比錫標注法成果展示與語料庫**（`#corpus`——於 [`#corpus?tab=ancient`](https://leonieguo.github.io/vyutpatti/#corpus?tab=ancient) 展示與本機介面一致之**《碎金》（新集碎金置掌文，12 葉豎排＋116 條）**與**《俄藏15·大般若波羅蜜多經》（7 葉豎排＋69 條精選）**，皆 OCR 自《俄藏黑水城文獻》並由機器自動標註、未經人工校對，僅作工作流效果展示；另附**《居庸關雲台東壁〈造塔功德記〉》四語平行對勘＋中央美院高清拓片對讀**與 **`tinbreaker/tangut-text` 1,814 條西夏原典語料**），以及**「存世西夏文獻檢索」（`#catalog`，統合 9 大中外編目共 27,058 條館藏記錄，涵蓋張恩輔 2024 總目、戈爾巴切娃與克恰諾夫 1963、西田龍雄 1977、克恰諾夫 1999、惠富平與段玉泉 2015 及魏安 BabelStone 俄藏／英藏 EAP140 索引對照）**。本機端支援離線全部功能——如需使用**自訂西夏文古籍豎排與即時排版調試工作台（參考 `vRain`，支援多格式匯入與寫本夾注／藏文批注渲染）**、於閱讀器研讀西田龍雄《西夏文字の話》、自行匯入 PDF／PPT／Word、一鍵整理表格與簡報排版、詞典例句原地修訂入庫、個人知識庫與研究史綜述、UD 依存句法工作台及本機 `tangut-glosser` 模型訓練，請依下方指引安裝本機完整版。

---

## 核心架構與功能模組

### 1. 多語語文學閱讀工作台（內建 OCR、段內逐詞標註與全站即時連動）
- **自動 OCR、段內萊比錫標註與全站即時連動**：在閱讀學術專著與期刊論文的同時，Vyutpatti 可直接辨識並擷取文中夾雜的**西夏文**、**梵文**與**古典藏文**引文（結合內建 OCR 管線與 PDF／OOXML 內嵌字體編碼解碼），在段落下方即時渲染嚴格遵循**萊比錫語法標註規則**的四行對齊區塊（`\num`、`\ex`、`\gla`、`\glb`、`\glc`、`\ft`）。研究者可於閱讀器內直接修正原典錄文或逐詞標註，系統會自動將校定結果同步至**西夏語語料庫**、**詞素索引**、**辭書例句**、**語法與術語知識庫（`grammar_kb.json`）**及本機標註記憶，同時平滑遷移修改後的索引鍵，並自動升級為最高優先級的 **`Verified`（已審定）** 黃金語料。
- **附錄音譯 ↔ HMST 藏文威利轉寫自動還原**：藏學論文常於正文採用音譯拼寫（如 *Khenpo Wangchuk Sönam*、*Nyingma*、*Sakya*、*Yasel*、*Lama*），而將藏文威利轉寫置於文末附錄或詞表。Vyutpatti 內建：
  - **零 Token 啟發式掃描器與可選 AI 擷取器**：自動解析附錄表格、詞表與行內對照，整理為符合 HMST 正字法的可編輯文獻專名表。
  - **即時段落還原條與零 Token 批次補註**：於對應段落下方呈現 HMST 還原條（支援一鍵複製 Markdown），並同步注入即時翻譯提示詞，亦支援一鍵零 Token 補註已翻譯段落。
- **嚴格執行 HMST 藏學正字法規範**：在譯文、文獻綜述、引著與問答全流程貫徹《漢堡藏學體例手冊》排版體例——精確區分正體連字號專名與基字（*ming gzhi*）大寫（`mKhan-po dBang-phyug-bsod-nams`、`rNying-ma`、`Sa-skya`、`bKa’-brgyud`、`dGe-lugs`、`sDe-dge`、`rDzogs-chen`）、斜體分詞藏文書名與首音節基字大寫及 `g.y` 隔音點（`*g.Ya’ sel*`、`*bKa’ ’gyur*`、`*bsTan ’gyur*`）、斜體小寫普通術語與引文（`*bla ma*`、`*gter ma*`）、彎撇號 `’`（`U+2019`），以及完整的梵文 IAST 轉寫體例。
- **中英雙語介面與自適應翻譯目標語（`中文` / `English`）**：首頁、頂部導覽列、登入閘道與**設定**均提供一鍵 **`中文 / EN`** 切換，即時聯動全站介面與所有 AI 工作流（論文翻譯、萊比錫逐詞標註 `\glc`/`\ft`、學術導師問答、跨文獻知識庫檢索、AI 層級大綱、專名還原與研究史綜述）。在**中文模式**下，外文文獻自動譯為學術中文並保留中文原文繁簡原貌；在**英文模式**下，非英文文獻自動譯為嚴謹學術英文。
- **段落對照雙語閱讀、表格自動對齊、PPT／雜亂排版自動優化與行內編修**：支援拖曳匯入 PDF（自動分批切頁、精確標註原文頁碼與期刊目錄逐條排版）、PPT／投影片 PDF、Word（`.docx`）與雙語 Markdown，亦可自動擷取、處理並閱讀學術部落格與網頁文章。
  - **表格自動對齊與多文字響應式渲染**：自動偵測並整理參差不齊的 Markdown 表格、動詞槽位模板（slot template）與帶表題／定位點／多空格之語法範式表，補齊對齊欄寬並智慧推斷數值右對齊與短代碼置中；閱讀器端以具水平捲動、表頭高亮、等寬數字與多文字零字距保護的出版級表格卡片呈現（完整相容西夏文、藏文、天城體與 IPA）。
  - **PPT／投影片與雜亂版面一鍵優化**：自動修復 PDF／PPT 句中不自然斷行與連字號斷詞，同時嚴格保留刊頭、偈頌、三語對照、萊比錫 `gloss` 區塊、項目符號、編號例句與頁底參考文獻之結構層次，自動將符號列表與參考文獻投影片規整為標準 Markdown 列表並修正誤判為標題的編號例句；除匯入時自動生效外，閱讀器頂部亦提供零 Token 一鍵「**整理排版／表格對齊**」按鈕（`POST /api/documents/:id/optimize-layout`），並搭配行內編修、二段確認刪段、自動重排段號與雲端同步。
- **三主題寫本美學體系（黑曜石 `Obsidian` · 象牙宣紙 `Ivory` · 羊皮古卷 `Sepia`）**：本機工作台與線上版全面統一視覺語言——三套主題均融合手稿書法底圖（淺色主題自動反色轉化為溫潤古墨宣紙／羊皮水印）、半透明磨砂絹紙／羊皮毛玻璃卡片與礦物顏料色票（黑曜古金、象牙硃砂銅、黑水城漆朱），兼顧長時間精讀的護眼度與典雅語文學質感。
- **閱讀器論文／專著檢索與全庫全文關鍵詞檢索（`⌘K` / `Ctrl+K`）**：於左側「書庫」側邊欄與頂部導覽列內建即時雙軌檢索系統（`GET /api/reader/search`）。支援依**作者、篇名、書目、標籤與章節標題**快速篩選論文與專著，並可跨全站所有文獻之原文、譯文、萊比錫標註與個人／AI 筆記進行**全庫全文關鍵詞檢索**，結果依文獻自動分組顯示命中次數與關鍵詞高亮片段，點擊即可一鍵開啟文獻並精確跳轉至命中段落（`§N`）。內建**拉丁／梵藏變音符號容錯**（如輸入 `Atisa` 自動命中 `Atiśa` / `Atīśa`、`Santideva` 命中 `Śāntideva`）與**繁簡中文自動互通**（如輸入 `阿底峽` 同時檢出 `阿底峡`、`十二國` 同時檢出 `十二国`）。
- **跨文獻 NotebookLM 式知識庫與研究史綜述**：跨已匯入的專著、期刊論文、學術部落格與個人讀書筆記進行全文檢索與綜合分析，自動梳理按年代推進的學術研究史（*Forschungsgeschichte*）與教義／語言學脈絡綜述，並嚴格套用 HMST 引著與參考文獻格式。

### 2. 自動化萊比錫逐詞標註與本地微調西夏語 NLP 模型
所有原典語料引文——無論於閱讀器段落下方即時生成，或在獨立的萊比錫標註工作台編撰——均嚴格遵循**萊比錫語法標註規則**，並經過確定性的逐詞 1 對 1 對齊校驗：
- **本地微調西夏語 NLP 自動標註引擎（`tangut-glosser` V3/V4 · 統一萊比錫標準）**：支援以 Apple Silicon MLX 或 PyTorch 在本機微調的專屬 QLoRA 模型（訓練集整合審校語法書、標註本、`UD_Tangut-MiCA` 與 `semakosa/tangut-tools` 的 `GX2024.11` 擬音表），嚴格遵循統一的詞法切分與萊比錫標註體例（前綴獨立帶尾連字號 `-`、後綴／附著成分帶首連字號 `-`、多字複合詞擬音以 `.` 連接；無佛教術語時採用流暢明白之現代漢語並嚴格忠於西夏句法，杜絕「之.GEN」等仿古雜糅表記，並區分動詞意願性與及物性如非意願動詞 `𗔘`「聽聞」對應藏語 `ཐོས་`），融合離線**韓小忙**與**李範文**詞典候選、黃金語料過採樣、雙重同域／跨域基準評測，並於推論與後處理階段即時套用使用者在 `grammar_kb.json` 與 `Verified` 語料中審定的專屬詞彙規則。全數 **38,769 條詞典例句**（韓小忙＋李範文）皆已完成 `Qwen2.5-3B` V4 MLX 神經模型逐句重新推論（含 `-LOC`、`-TOP`、`NEG-` 等功能詞素金色高亮與英文模式全英文標註），並同步發佈至本機與線上 256 個預標註分片。研究者可在**設定**中一鍵啟用本機端點（`http://127.0.0.1:8765`），達成零 API Token 自動標註，離線時自動無縫回退至 Gemini。
- **內建離線語文學引擎、自動更新本機 FlagRain 西夏 OCR 與 BabelStone 西夏草書辨識擴展（`mixocr-v4.9-cursive-v1`）**：無需外部付費 API 即可完成無空格古典藏文 Unicode ↔ 連字號 EWTS 威利互轉、天城體 ↔ IAST 轉寫、離線西夏字形與擬音檢索（`GX2024.11` 與龔煌城擬音），並於本機 CPU 直接運行 **FlagRain `tangut-mixocr`**（`mixocr-v4.9`，ONNX Runtime），每 12 小時自動檢查 GitHub 上游模型更新並支援於**設定**一鍵升級（雲端無狀態部署時自動回退至 `ocr.flagrain.cn`），同時銜接 DharmaMitra 進行梵藏純 OCR 擷取。在 `mixocr-v4.9` 基礎上，Vyutpatti 新增零遺忘**本機西夏草書 OCR 擴展適配器（`mixocr-v4.9-cursive-v1`）**，系統學習 **BabelStone 西夏文草書資料集**（[`CursiveExamples.html`](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) 與 [`CursiveTangut.html`](https://www.babelstone.co.uk/Tangut/CursiveTangut.html)，涵蓋荒川慎太郎・小野裕子 2016《亥年新法》、拜寺溝方塔寫本與 G31 等 108 個 Unicode 西夏字、210 張真實草書字例，以及 Колоколов & Кычанов 1966 草書構件表與拜寺溝 `F027` 卷子圖版），於嚴格未見真實寫本 Leave-One-Out 交叉驗證中將 Top-1 準確率由 **30.64% 倍增至 61.27%**（**Top-5：47.40% → 82.66%**、**Top-24：65.90% → 89.02%**），同時在未見標準印刷體與退化刻本測試集上維持 **100.00% 零退化**，並支援整頁／行級自動草書增強（`cursiveMode: auto | cursive`）與專屬草書單字辨識端點（`POST /api/flagrain/glyph`）。
- **出版級多文字、生僻漢字（CJK 擴展 B–I）與全覆蓋國際音標（IPA）排版**：完整內嵌未裁剪的 **Charis SIL**（支援 OpenType `ccmp`/`mark`/`mkmk` 精確定位，無缺字呈現 `ɨ̣`、`mji̠j¹`、`ə̱`、`ˑ`、`ɣ`、`ŋ`、`dź`、`ś` 與上標聲調數字）、全站古典梵文 **Tiro Devanagari Sanskrit**、藏文 **Qomolangma Ume**、西夏文 **Tangut N4694**（`U+17000–U+18D7F`）、**遍黑體 Plangothic P1 & P2（`V2.9.5795`，SIL OFL）**（覆蓋逾七萬字 CJK 擴展 B–I 區 `U+20000–U+323AF`，使本機版與線上版皆可清晰顯示如 `𠯿`、`𰈒` 等極罕見漢字，杜絕豆腐塊缺字）與手稿背景底圖。
- **出版級一鍵匯出**：
  - **LaTeX（`ExPex`）**：直接編譯為 `\ex ... \begingl \gla ... \glb ... \glc ... \endgl \xe` 與 `\textsc{...}` 小型大寫語法標籤。
  - **Obsidian（`obsidian-ling-gloss`）**：輸出標準 ```` ```gloss ```` 代碼塊，於 Obsidian 筆記庫即時渲染。
  - **Typst（`@preview/leipzig-glossing:0.5.0`）**：匯出可直接編譯的 `#example((...))` 與 `#smallcaps[...]` 語法。

### 3. 內建西夏字體轉碼器（V1.5 引擎）與線上 Unicode 西夏文輸入法
早期西夏學文獻普遍採用彼此不相容的非 Unicode 舊字體（CJK 映射或私用區 PUA），而跨裝置研究時又常缺乏本機西夏輸入法。Vyutpatti 在首頁三欄入口直接整合兩套零 Token 離線工具：
- **線上 Unicode 西夏文輸入法（西夏倉頡 · 四角號碼 · 夏漢序號 · 擬音 · 中英詞義 · 離線零 Token）**：免安裝系統輸入法，同步內建於本機完整版與線上靜態版（支援獨立輸入法工作台與辭書內嵌工具列）：
  - **西夏倉頡（河崎啓剛方案）**：整合 `Hulenkius/rime_tangutcjkk` 與 `mkpoli/tangut-input` 共 **11,792 條倉頡碼、涵蓋 7,058 字元**（全部 6,175 個 Unicode 西夏文字＋768 個 `p` 前綴直輸西夏文部件），具備二分搜尋精確與前綴高亮匹配（`1–5`／空白鍵／`Enter` 上屏、`[`/`]` 翻頁）、**互動式 26 鍵西夏倉頡字根鍵盤**（每鍵以 `TangutN4694` 呈現對應西夏部件字根與可續碼數，並隨鍵入前綴**動態反灰無續碼之死鍵**）與 **1 鍵容錯近似候選**。
  - **自動優先多模式自由切換**：預設「自動」智慧辨識輸入類型，並可一鍵切換**四角號碼**（`tangut_xhzd` 6,090 字碼表、`a–e` 選字、剩餘碼高亮與四角口訣速查表）、**李範文《夏漢字典》序號（`0001–6090`）**、**龔煌城／GX2024.11 模糊擬音**、**中英文詞義反查**（整合 `C27Ezx/TangutTranslator` 英文釋義）與**西夏倉頡**，並可一鍵送往辭書檢索、萊比錫標註或字體轉碼器。
- **多編碼雙向無損互轉（`V1.5.1`＋Vyutpatti 勘誤表）**：支援**景永時西夏字體（JYS / `XXZT`，5,992 字）**、**台灣 `tangut` 字體（5,736 字，已修訂 `喔→𗄊`、`瑋→𗷽`、`嗀→𗸋`、`潼→𘕻` 等勘誤）**、**台灣新明細黑 PUA 字體（XMXH，5,777 字）**、**李範文《夏漢字典》編號（`L08-xxxx`，6,006 條）**與**標準 Unicode 西夏文（`U+17000–U+18D7F`）**雙向無損轉換（全新克隆自動備援載入 `docs/webdata/font_maps.json`；若於本機 `client/public/fonts/` 放入 `XXZT_JYS.ttf`，另可切換局部舊字體字形預覽）。
- **保留版面之 Word（`.docx`）／PDF／純文字轉碼**：
  - **`.docx` 版面無損轉碼**：精準解析 OOXML 內文、腳註、尾註、頁首與頁尾的字體標籤（`w:rFonts`），僅轉換標記為舊西夏字體的片段，絕不誤傷正常漢字與拉丁文，同時完整保留表格、螢光標記與註腳。
  - **PDF 與純文字支援**：支援拖曳 `.pdf`、`.txt`、`.md`、`.csv` 零 Token 即時擷取、轉換並一鍵送入萊比錫標註工作台。

### 4. 西夏語語料庫、校勘考異、詞素索引與全功能辭書系統
- **三態語料隔離機制（`Verified` / `Imported` / `Draft`）**：嚴格區隔暫存 AI 回應（`gloss_runtime_cache.json`）與永久典藏語料庫（`gloss_cache.json`，永不靜默淘汰），杜絕 AI 幻覺自我污染：
  - **`Verified`（人工審定黃金語料）**：最高優先級，自動回饋至標註記憶、本地模型覆寫與微調訓練集，並受防降級保護；於閱讀器或語料庫編修儲存時自動賦予。
  - **`Imported`（學界文獻匯入）**：收錄權威語法書、專著、標註本與 `UD_Tangut-MiCA`（如《法華經・普門品》與《華嚴經》卷七十七）。
  - **`Draft`（未校對初稿）**：在人工審定前嚴格隔離，不參與詞素彙總、提示詞回饋與模型訓練。
- **主動學習黃金審校佇列（統一萊比錫標準）**：內建於西夏語語料庫「主動審校」分頁，自動為高歧義虛詞與功能詞素（如 `𗗙`、`𘂆`、`𗫂`、趨向前綴 `DIR1-`/`DIR2-`）、待統一舊標籤、黏連詞綴或存疑詞項評分排序，提供即時統一標準自動正規化預覽與一鍵升級為 `Verified` 黃金訓練語料。
- **零外部依賴 SQLite + FTS5 索引、分類語料目錄頁與原子 JSON 同步**：基於 Node.js 內建 `node:sqlite` 與 FTS5 全文檢索，採用背景 `worker_threads` 非同步差分載入，自動將索引鏡像至本機 SSD 以避免 Google Drive 或 Cloud Run GCS FUSE 雲端掛載鎖檔，並於語料庫內提供**結構化來源目錄頁**取代雜亂標籤列，方便一鍵點選目標典籍／專著語料，同時以原子寫回維持可攜式 JSON 同步。
- **傳統豎排古籍版式（筒子頁）與西夏語自動萊比錫標注法成果展示（《碎金》＋《俄藏15》）**：本機完整版（「古籍豎排」分頁與來源篩選連動）與線上版（[`#corpus?tab=ancient`](https://leonieguo.github.io/vyutpatti/#corpus?tab=ancient)）採完全一致之古籍排版與多典籍切換介面。嚴格遵循傳統線裝刻本右起豎排規格（`writing-mode: vertical-rl`、`Tangut N4694`），具**四周雙邊**、**烏絲欄**行格、依原件有無智慧呈現之中縫**版心**（原刻有版心時完整呈現上下魚尾、書名與傳統漢字葉碼；無版心之寫本則不生造版心）、書法封面題頁，支援**宣紙古刻／墨箋暗色**雙配色與**逐葉翻閱／展開全書**切換；上方先展示古籍豎排原文，下方緊接標準**萊比錫逐詞標註（Leipzig Glossing）**，點擊任一豎欄即可高亮並即時定位下方對應條目，支援一鍵 Obsidian / LaTeX / Typst 匯出。內建兩部展示語料——**《碎金》（新集碎金置掌文，12 葉＋116 條 GX2024.11 標註）**與**《俄藏15·大般若波羅蜜多經》（精選卷首與彩版，7 葉＋69 條 GX2024.11 標註）**，均明確標註 OCR 自《俄藏黑水城文獻》，所有 OCR 與萊比錫標註皆為機器自動識別生成、未經人工校對，僅作為端對端工作流之效果展示。
- **本機自訂西夏文古籍豎排與即時排版調試工作台（參考 `vRain`）**：內建於本機完整版「古籍豎排」模組（`AncientBookTypesetterStudio.tsx`），讓不熟悉命令列的研究者免執行 Python 腳本，即可直接貼上或拖曳匯入 **`.txt`、`.md`、`.docx`、`.doc`、`.pdf`、`.csv`、`.tsv`、`.json`** 等多格式西夏文錄文（`POST /api/ancient-books/extract-text`），即時微調半葉行數、每行字數、字號、邊框版心、魚尾與宣紙／墨箋配色並保存為個人古籍書目；原生支援寫本與刻本特殊標記渲染——涵蓋**殘缺字框（`□`）**、**墨筆／硃筆雙行小注（`【】`／`【硃：】`）**、**硃批紅字（`⟪⟫`）**、**校改補字（`〖〗`）**、**刪削符號（`~~`）**、**校記編號（`①`–`⑳`）**、**校勘標記（`※△◎●○ˇ`）**，以及**夾縫藏語批注（`〔藏：〕`／`〔藏硃：〕`／`{bo:}`）**（採用內嵌珠穆朗瑪體 `Qomolangma Ume` 側置渲染於西夏文行間夾縫）。
- **開箱即用多語範例語料（居庸關雲台東壁〈造塔功德記〉）、開源西夏原典語料（`tinbreaker/tangut-text` 1,814 條）、四語平行對勘（西夏文・藏文・漢文・回鶻文）與 Open Access 高清拓片對讀**：每次全新克隆（與線上版 `#corpus`）即可開箱瀏覽 **177 條已審定西夏文萊比錫語料**、完整的 **264 單元〈居庸關雲台東壁造塔功德記〉多語平行對勘本**，以及源自 **`tinbreaker/tangut-text` 的 1,814 條可檢索西夏原典語料**（含《類林》、《佛為海龍王說法印經》、《萬病散》、三種《妙法蓮華心經》寫本與《新集碎金置掌文》；另附 `UD_Tangut-MiCA` 佛經對勘本），支援**多欄並排對勘**與**上下疊排逐詞標註**視圖、語種軌道開關、FTS5 跨語全文檢索，並內建**中央美術學院圖書館自建數字資源（Open Access）**《居庸關雲台券洞六種文字石刻（東側石壁）》高清拓片檢視連結（[`dlib.cafa.edu.cn/viewer/5216`](http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=)）與頁內可縮放（`50%–400%`）拓片對讀面板。
- **物理聲道西夏語構擬發音朗讀（`CHIMERA WASM` · `GX2024.11` 與 `GHC` · 瀏覽器離線零 Token）**：同步內建於本機版與線上版辭書的每張單字卡、複音詞條與例句卡片。採用 MIT 授權之 Rust／WebAssembly 物理聲道建模引擎 **CHIMERA**，結合 `semakosa/tangut-pronunciation-db`（`20250507.tsv`，100% 覆蓋全部 2,043 種 `GX2024.11` 與 2,013 種 `GHC` 音節），直接以聲道物理參數還原小舌音（`q, qʰ, ɢ, ʁ, ɴ`）、清濁邊擦音（`ɬ, ɮ`）、鼻冠音（`mp-/nt-/ŋk-`）、二等 `ʕayn` 介音、小舌化舌根後縮元音、真捲舌元音（`r-...-r`）、鼻韻尾（`-ṃ [-w̃]`）、緊元音（`-h`），以及**龔勳（2025）*Tone values of Tangut*** 單字調（平聲高降 `HL`／上聲中平 `M`）與多音節「**首平最高**」＋附著成分輕讀調型，提供男／女聲、三段語速與即時嚴式 IPA 顯示，讓學者能直觀聽出西夏文對音之印度／西藏論師名號、西域地名與佛教術語。
- **多學者校勘考異（Apparatus）與跨專著詞素索引（Morpheme Concordance）**：可在任一標準萊比錫語料下方無限附加結構化異說考釋（學者姓名、HMST 出處、目標詞素、擬音／句法見解、立場標籤「共識／異說／商榷／個人按語」與考釋正文）；詞素索引則按字頭彙總所有可信語料，呈現 `GX2024.11` 擬音、跨專著釋義分佈、語境引例（KWIC）與一鍵篩選「學界歧義詞素」。
- **統合西夏辭書、側邊「條目導航」、英文釋義、六家擬音、手寫查字、《文海》查字與反切鏈、西夏韻圖、構件部首、形近字對比、例句原地編修與語法現象偵測**：內嵌西夏輸入法（含西夏倉頡）、可收合之**吸頂側邊「條目導航」大綱**（本機與線上 1:1 同步，具捲動高亮與行動端摺疊欄，完整涵蓋韓小忙《西夏文詞典》之「形／音／義各條／詞／按」、李範文《簡明夏漢字典》L 編號詞條、關聯複詞，以及置於條目最末之**「多維音韻與字碼」六項獨立小標題——英文釋義、六家擬音、多辭書編號、《同音》、《文海寶韻》、西夏倉頡**）與八大查字與音韻探索模式——**(a) 綜合精確與模糊檢索**（支援去變音符號擬音、多字拆解、中英文義、西夏倉頡／四角號碼、Kychanov `Kxxxx`／Sofronov `Sxxxx`／西田 1966 號與《同音》組號）、**(b) 手寫查字**（移植自 `mkpoli/tangut-input` / `tangut.mkpo.li/draw` 的純瀏覽器端多字體 32×32 Chamfer 輪廓＋方向場辨識引擎，支援筆畫數軟加權與部件切換）、**(c) 742 構件與方位部首拆字檢索**、**(d) 形近易混西夏字對比排行**、**(e) 漢義反查西夏字跳轉**、**(f) 《文海》查字與平聲 97 韻＋雜類 11 部總覽**（收錄現存 3,070 條字頭、209 葉西夏刻本影印頁，支援 Unicode 字頭／李範文 2008 編號／《文海》卷葉欄號三向定位、自右向左 7 欄原刻影印對位與翻葉，並於綜合辭書詞條卡片提供一鍵《文海》跳轉徽章）、**(g) 《文海》反切鏈**（173 條聲母鏈、321 條韻母鏈、跨聲類／跨韻目交會節點與直接反切聯結，資料源自 *The Digital Wenhai*）與 **(h) 西夏韻圖**（韻類 × 《同音》九聲類韻圖附藏漢對音，以及反切上字 × 下字拼切矩陣）——並配備吸頂分段切換列。查字結果先呈現主辭書條目：(1) 韓小忙《西夏文詞典》與李範文《簡明夏漢字典》精確主條目（附 **38,769 條 V4 MLX 預標註萊比錫例句**、**卡片內一鍵「編輯」原地修訂並同步寫入語料庫／FTS5 索引**，以及 730 + 4,872 頁可點擊原書掃描頁），條目最末緊接**多維音韻與字碼卡片**，依序彙整 **`C27Ezx/TangutTranslator`（據 `tangut.info`）5,979 字結構化英文釋義、詞性與語音類別**、**`Abinius/Tangut` 六大名家擬音**（龔勳 GX、龔煌城 GHC、克恰諾夫 2006、三宅英雄 2019、西田龍雄 1966、索弗羅諾夫 1968）、多辭書編號、**可展開之《同音》新舊版 1,320 個同音小類組**、《文海寶韻》／《合編》反切、可點擊試打之西夏倉頡碼、IDS、N4522 筆畫碼、四體系部首與 251 條增補複詞；(2) 自動交叉比對 `grammar_kb.json` 的**虛詞／語法與個人術語規則偵測**；(3) 分層全站語料例句。
- **內附完整西夏辭書數據包（自動自 GitHub Releases 下載）**：首次執行 `npm start` 即自動從本倉庫 [`dict-data-v1` Release](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) 下載預建辭書包至 `~/.vyutpatti-dictionaries/`（亦可用 `npm run download-dicts` 手動下載，或加 `--text-only` 僅下載 38 MB 純文字與例句精簡包）：
  - **`tangut_dict_text.sqlite.gz`（約 38 MB 壓縮）**：完整收錄韓小忙《西夏文詞典》（25,209 條、21,651 主例句、742 構件）+ 李範文《簡明夏漢字典》（4,505 條 FlagRain `mixocr-v4.9` OCR 條目、10,883 例句）+ 預標註萊比錫對齊例句（本機與線上已同步更新為 38,769 條 `Qwen2.5-3B` V4 MLX 重新推論版本）。
  - **`li_fanwen_pages.sqlite`（約 137 MB）與 `han_xiaomang_pages.sqlite`（約 388 MB）**：收錄李範文 730 頁與韓小忙 4,872 頁可點擊原書掃描頁（僅供非商業學術研究與語文學對勘使用）。
- **「存世西夏文獻檢索」（統合 9 大中外編目・27,058 條館藏記錄）**：本機 SQLite + FTS5（`scripts/build_tangut_unified_catalog.py`）與線上靜態版（`#catalog`，由壓縮索引 `tangut_catalog_extra.json.gz` 驅動）同步升級，整合**九套核心西夏文獻目錄與館藏對照表**——**張恩輔《存世西夏及黑水城文獻總目録（2024 年版）》**（815 頁、全球 21 大館藏 19,974 條）、**戈爾巴切娃與克恰諾夫（1963）《西夏文寫本與刊本》**（*Тангутские рукописи и ксилографы*）、**西田龍雄（1977）《西夏譯佛典目錄》**、**克恰諾夫（1999）《西夏文佛典目錄》**（含 `ТАНГ`／`Tang` 特藏號）、**惠富平與段玉泉（2015）《西夏文獻解題目錄》**，以及**魏安（Andrew West / BabelStone）**編纂之 **IOM 館藏排架號（Pressmarks）、IOM 庫存號（Inv. Nos.）、西夏文題名總表與大英圖書館 EAP140 索引**；支援依編目來源即時篩選，並具備**西里爾字母 ↔ 拉丁字母同形異碼與羅馬數字自動正規化**（輸入 `TK106`、`Tang 79` 或 `Inv.5522` 可直接命中俄藏 `ТК106`、`ТАНГ 79` 與 `Инв.No.5522`）。
- **按需精準語法／術語規則注入與零 Token 審定記憶**：於 `grammar_kb.json` 典藏數百條結構化語法、音韻、詞彙、校勘與人工校定自動同步的個人術語規則；標註時優先注入命中的個人審定術語與當句相關規則，大幅提升形態學準確率並節省 Token。

### 5. Universal Dependencies 句法檢索、統計、樹狀圖可視化與跨語言類型學
從首頁與西夏語語料庫皆可直接進入零外部依賴的 Universal Dependencies（CoNLL-U）句法工作台：
- **Grew-match 結構模式檢索引擎**：完整支援 `pattern { ... }` 與 `without { ... }` 句法結構查詢（涵蓋節點屬性正則、有向依存邊 `H -[obj|obl]-> D` 與線性語序 `A < B` / `A << B`），內建語言學常用預設查詢並即時計算中心語後置／前置比例。
- **雙經文與子語料庫句法統計對比**：即時對比 `UD_Tangut-MiCA` 所收西夏文《法華經・普門品》（84 句）與《華嚴經》卷七十七（419 句）——或任意兩套樹庫——之句長、平均依存距離（MDD）、中心語後置率、非投射率、八維語序畫像、高頻格助詞、動詞論元框架與可點擊之詞性／依存關係差異表（`Δ%`）。
- **出版級互動 SVG 依存樹繪圖與標準 CoNLL-U 雙向互通**：繪製無重疊貝茲曲線依存弧，支援多文字與 IPA 排版、白底論文出版模式／深色閱讀模式切換、十欄詞元詳查、自訂 `.conllu` 樹庫上傳，並一鍵匯出**向量 `.svg`**、**2× 高清 `.png`**、**LaTeX `tikz-dependency`** 與標準 **`.conllu`**（與 **ArboratorGrew**、**ConlluEditor** 及 **Grew-match Web** 完全互通）。
- **跨漢藏與佛教印度語系 UD 類型學矩陣**：內建**西夏語（`UD_Tangut-MiCA`）**、**古漢語（`UD_Classical_Chinese-Kyoto`）**、**現代漢語（`UD_Chinese-GSD`）**、**梵語（`UD_Sanskrit-UFAL`）**與**巴利語（`UD_Pali-PaliCanon`）**五套官方參考樹庫，在統一的八項語序參數矩陣與句法複雜度儀表板中進行跨語量化比較。

### 6. 跨平台運行環境、多通道模型執行、雲端同步與額度治理
- **原生跨平台桌面支援與本機秒開優化（macOS · Windows 10/11 · Linux）**：全程免 C++ 編譯（Node.js 22.13+ 內建 `node:sqlite`），採用背景 `worker_threads` 語料庫差分同步（`corpusSyncWorker.ts`）、非阻塞式背景 CLI 探測、首頁 `/api/home/summary` 與語法／目錄中繼資料記憶體快取、以及非阻塞非同步字體載入大幅縮短本機冷啟動與首頁回應時間；Windows／Linux 自動以純 JS `unpdf` 零 Token 擷取 PDF 頁面（macOS 併用 PDFKit 與 `unpdf` 備援），跨平台解析 Python 虛擬環境與 CLI 路徑，具備 Windows 安全 SQLite 鏡像與雙平台雲端硬碟掛載自動偵測。
- **支援多通道 AI 執行**，支援 **Google Gemini**（`Gemini 4 Neon` 搭配自適應思考深度）、零 API 費用的本機微調 `tangut-glosser` 模型與本機 Antigravity CLI（`agy`），並原生內建 OpenAI 相容串流轉接器，直連 **DeepSeek**、**阿里雲百煉 Qwen**、**智譜 GLM**、**月之暗面 Kimi**、**火山引擎豆包**以及**自訂 OpenAI 相容／本機 Ollama** 端點。
- **可讀純文字書庫與直連 WebDAV 同步**：所有文獻、註腳、專名表、筆記、HMST 體例、語法規則與語料庫皆以可檢視的 JSON 與 Markdown 儲存於自選資料夾（自動偵測**堅果雲**、**OneDrive**、**百度網盤**、**阿里雲盤**、**Google Drive** 與 **iCloud Drive**），內建零依賴 **WebDAV 推拉同步**（堅果雲／Alist／Nextcloud／群暉 NAS）、GitHub Release 鏡像變數（`VYUTPATTI_GITHUB_MIRROR`）與 Google Cloud Storage / Cloud Run 雲端雙向部署。

---

## 快速開始

Vyutpatti 可於 **macOS、Windows（10/11）與 Linux** 原生運行，無需任何本機 C++ 編譯步驟。

### 環境需求
- **Node.js `>= 22.13`（LTS 或 Node 24+）**：用於啟用內建 `node:sqlite` + FTS5 引擎，驅動西夏辭書資料庫、掃描頁存儲與語料庫全文索引（Windows 無需安裝 C++ 編譯器或 `node-gyp`）。
- **Python 3（選裝）**：僅於需要本機轉寫輔助、FlagRain ONNX 本機西夏 OCR 或本機 MLX／辭書重建腳本時使用。

### 本機安裝與啟動（macOS / Windows PowerShell / Linux）
```bash
git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client install
npm --prefix server install
npm run build
npm start
```

啟動後於瀏覽器開啟 `http://127.0.0.1:3188` 即可使用（macOS 亦可直接開啟 `Vyutpatti.app` 或執行 `python3 start_vyutpatti.py`）。

> **跨平台與內建資料說明**：
> - **PDF 與 Word 匯入**：Windows／Linux 自動以純 JS `unpdf` 進行本機零 Token PDF 擷取（macOS 優先使用 PDFKit 並以 `unpdf` 備援）；現代 `.docx`（含腳註與尾註）全平台透過 `mammoth` 原生解析。
> - **內建辭書、範例論文與語料**：首次啟動會自動置入開放取用範例論文**馬洲洋（Zhouyang Ma）《*Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources*》**（*JAOS* 145.1, 2025；[OEAW 開放取用 PDF](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf)）、西田龍雄《西夏文字の話》中文選譯（源自 `patrick-llgc/Learning-Tangut`，僅本機閱讀器）、**《碎金》（12 葉＋116 條）**與**《俄藏15》（7 葉＋69 條精選）**豎排古籍語料、**`tinbreaker/tangut-text` 1,814 條原典語料**，與**〈居庸關雲台東壁造塔功德記〉**多語範例語料（177 條審定萊比錫語料 + 264 單元多語平行對勘），並自動從 [`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) 下載完整西夏辭書數據包至 `~/.vyutpatti-dictionaries/`。可執行 `npm run download-dicts -- --text-only` 僅下載 38 MB 純文字精簡包，或設定 `VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD=1` 停用自動下載。
> - **Cloud Run 雲端部署**：如需具存取密碼保護與 Google Cloud Storage 持久化儲存之容器化部署，請參閱 [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md)。

---

## 專案結構

```text
vyutpatti/
├── start_vyutpatti.py          # 跨平台啟動腳本與本機環境初始化入口
├── package.json                # 根目錄指令腳本（build、start、download-dicts、test）
├── MODEL_CARD.md               # 西夏語自動萊比錫標註模型（V3）評測數據與資料治理說明
├── THIRD_PARTY_LICENSES.md     # 第三方樹庫、字體、WASM 引擎與辭書資料授權聲明
├── CLOUD_DEPLOY.md             # Docker / Google Cloud Run + GCS 雲端部署指南
├── Dockerfile                  # 多階段容器建置檔
├── docs/                       # 免安裝 GitHub Pages 靜態線上版（leonieguo.github.io/vyutpatti）
│   ├── index.html & app.js     # 線上辭書（含條目導航、英文釋義、六家擬音、《文海》）、輸入法、轉碼器、古籍豎排、居庸關、tinbreaker 與 9 大編目文獻檢索
│   ├── mkpoli-tools.js         # 純瀏覽器端手寫查字、《文海》反切鏈與西夏韻圖模組
│   ├── ancient-books/          # 《碎金》古籍豎排題頁書法圖檔
│   ├── tangut-synth.js         # GX2024.11 / GHC 西夏音韻與龔勳 2025 調型合成前端
│   ├── wasm/                   # 內嵌 CHIMERA WASM 物理聲道合成引擎（MIT）
│   ├── fonts/                  # 內嵌 Tangut N4694、Plangothic P1/P2（CJK 擴展 B–I）、Charis SIL 與藏文參考字體
│   └── webdata/                # 辭書與 256 份 V4 MLX 預標註分片、tangut_philology_ext.json.gz、tangut_cangjie.json.gz、tinbreaker_corpus.json、wenhai_index.json、《碎金》／《俄藏15》與 9 大編目索引（tangut_catalog_extra.json.gz）
├── client/                     # React + TypeScript + Vite 多語語文學前端工作台
│   ├── public/
│   │   ├── ancient-books/      # 本機版《碎金》古籍豎排題頁書法圖檔
│   │   ├── fonts/              # 內嵌 Charis SIL、Tiro Devanagari、Qomolangma、Tangut N4694 與 Plangothic P1/P2（CJK 擴展 B–I）
│   │   ├── wasm/               # CHIMERA WASM 引擎與 5,878 字 GX2024.11/GHC 擬音對照表
│   │   ├── webdata/            # 內嵌 tangut_philology_ext.json.gz、tangut_cangjie.json.gz、tangut_chars.json、mkpoli/* 與 wenhai_index.json
│   │   └── manuscript-bg.jpg   # 內嵌手稿背景與封面素材
│   └── src/
│       ├── components/         # 閱讀器、⌘K 全站檢索、標註工作台、語料庫（含來源目錄與 AncientBookTypesetterStudio）、辭書（含條目導航、TangutPhilologyExtCard、手寫／反切鏈／韻圖與《文海》）、輸入法、UD 樹圖
│       ├── utils/              # 西夏語 CHIMERA 語音引擎、語文學擴充載入器、古籍豎排引擎、《文海》索引引擎、檢索正規化與 HMST 工具
│       └── i18n.tsx            # 全站 中文 / EN 介面與翻譯目標語即時切換
├── server/                     # Node.js 22+ Express API 與零依賴 node:sqlite + FTS5 引擎
│   ├── src/                    # 語料庫與 corpusSyncWorker、AncientBookService、書庫檢索、TangutImeService、標註／知識庫服務、FlagRain OCR、WebDAV 同步
│   ├── philology/
│   │   ├── src/                # 離線梵藏轉寫、西夏字形擬音查詢與 OCR 橋接腳本
│   │   ├── starter-data/       # 內附阿底峽與西田範例讀本、《碎金》與《俄藏15》豎排古籍、tinbreaker 語料與居庸關雲台多語範例語料
│   │   ├── ud-treebanks/       # 內附西夏（MiCA）、古漢、現代漢、梵語與巴利語 UD 樹庫
│   │   ├── tangut_cangjie.json.gz # 11,792 碼西夏倉頡碼表與 26 鍵部件字根（涵蓋 7,058 字元）
│   │   └── tangut_ime_table.json  # 6,090 字四角號碼與《夏漢字典》序號西夏輸入法碼表
│   └── tests/                  # 自動化回歸測試（45 項：西夏倉頡／英文輸入、古籍排版、三態隔離、HMST、檢索與同步）
└── scripts/                    # 辭書自動下載、9 大編目 SQLite 建置、TangutTranslator／倉頡／Abinius／tinbreaker／《文海》／《碎金》匯入腳本
```

---

## 模型訓練

Vyutpatti 配套之本機西夏語自動萊比錫標註模型（`tangut-glosser` V3 · 統一萊比錫標準）支援於 **Apple Silicon 透過 MLX**（或於 NVIDIA GPU 透過 PyTorch QLoRA）進行本機微調。在 **16 GB Apple M4** 上，微調預設的 `Qwen2.5-3B-Instruct-4bit` 適配器（`rank=24`、`14` 層、`500` 步）約需 **20 分鐘**，全程無記憶體置換。

```bash
# 安裝 Apple Silicon MLX 訓練與推論依賴
python3 -m venv .venv-mlx
.venv-mlx/bin/pip install mlx mlx-lm

# 建置統一標準 V3 資料集切分，並執行同域／跨域詞典基準評測
bash scripts/run_pipeline.sh

# 於 16 GB Apple Silicon 執行 QLoRA 微調（零記憶體置換）
.venv-mlx/bin/python -m tangut_glosser.train_mlx --config configs/mlx_lora_m4_v3.yaml

# 執行同域與跨域專著泛化能力評測
.venv-mlx/bin/python -m tangut_glosser.predict_mlx \
  --test data/splits_v3/test.jsonl --out data/mlx_v3_indomain_preds.jsonl
.venv-mlx/bin/python -m tangut_glosser.evaluate \
  --test data/splits_v3/test.jsonl --pred-jsonl data/mlx_v3_indomain_preds.jsonl

# 啟動本機零 Token 推論服務供 Vyutpatti 連線（設定 → 本機自動標註模型）
.venv-mlx/bin/python -m tangut_glosser.serve_api --port 8765
```

<details>
<summary>完整 <code>tangut-glosser</code> V3 復現管線與主動學習迭代流程</summary>

1. **未校對初稿隔離與標準統一**：`scripts/run_pipeline.sh` 僅從研究者本機合法持有的 `Vyutpatti-Library` 中提取人工審定（`Verified`，享有 2× 過採樣權重）與經嚴格校驗之學界標註語料（`Imported`），並結合開源資料（`UD_Tangut-MiCA`、`semakosa/tangut-tools` 的 `GX2024.11` 與內附〈居庸關〉範例語料），嚴格隔離所有未校對 `draft` 條目，並統一正規化至標準詞法切分與萊比錫標籤體系。
2. **離線辭書增強提示**：每條訓練與推論樣本皆離線注入 `GX2024.11` 擬音、閉合類虛詞候選以及**韓小忙**／**李範文**詞典釋義候選，使 QLoRA 參數專注於語境分詞與高歧義虛詞消歧。
3. **可選 7B 進階配置**：具備 24 GB 以上統一記憶體或顯存之設備，可改用 `--config configs/mlx_lora_m4_v3_7b.yaml`（`Qwen2.5-7B-Instruct-4bit`）。
4. **人機協作主動學習飛輪**：透過 Vyutpatti 的**「主動審校」佇列**或閱讀器段內萊比錫編輯器修正高歧義詞素後，條目將即時升級為 `Verified` 黃金語料，並自動同步專屬術語規則至 `grammar_kb.json`（於推論時確定性強制生效，並於下輪 V3.x 微調中持續回饋強化）。

</details>

V3 完整訓練語料切分與微調後權重仰賴本機個人書庫、受版權保護之學術專著及中間建置產物，均不隨本公開倉庫分發。同域／跨域專著等其他評測數據、資料隔離規範及詳細說明見 [MODEL_CARD.md](MODEL_CARD.md)。

### 本機西夏草書 OCR 擴展適配器（`mixocr-v4.9-cursive-v1`）

為在不損傷標準刻本／印刷體辨識率、且不被每 12 小時上游 `tangut-mixocr` 自動更新覆蓋的前提下擴展西夏草書寫本辨識能力，Vyutpatti 內建可完全復現的**零遺忘雙流草書殘差適配器**（`scripts/train_tangut_cursive_ocr.py` 與 `server/philology/src/flagrain_cursive_ocr.py`）：

- **訓練與參照語料來源**：自動擷取並索引魏安（Andrew West / BabelStone）整理之西夏文草書資料（[`CursiveExamples.html`](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) 與 [`CursiveTangut.html`](https://www.babelstone.co.uk/Tangut/CursiveTangut.html)），包含 **108 個 Unicode 西夏字、210 張真實草書寫本字例**（荒川慎太郎與小野裕子 2016《亥年新法》、拜寺溝方塔 `F056`/`F065`、`G31` 等），並同步收錄 **24 張草書圖版**（Kolokolov & Kyčanov 1966 草書構件表 7 頁、拜寺溝方塔 `F027` 草書佛經卷子 12 葉與荒川 2016 附錄 5 頁）。
- **零遺忘混合架構**：以無損方式導出 `glyph.onnx` 內部的雙流 512 維 L2 正規化視覺嵌入（`/base/Div_output_0`＋`/expert/Div_output_0`，合計 1,024 維，原分數誤差 `0.0`）為 `~/.vyutpatti-flagrain/cursive-model/glyph_embed.onnx`，結合 **2,100 張毛筆形變增廣樣本**（旋轉、草書傾斜、筆畫粗細膨脹／腐蝕、長寬比拉伸與模糊）與 **774 張標準印刷體／退化刻本負樣本**（`Tangut N4694` 與 `Noto Serif Tangut`），訓練 L2 正規化殘差線性分類器與草書／印刷域偵測器，並融合增廣多原型餘弦記憶庫與置信度門控機制（`cursive_adapter.npz`，僅約 2.3 MB）。
- **嚴格驗證基準**（71 個多寫本異體字共 173 張真實草書圖之零洩漏 Leave-One-Out 交叉驗證 ＋ 387 張未見印刷／退化刻本留出驗證）：

| 評測項目 | 樣本數 | 原版 `mixocr-v4.9` | `mixocr-v4.9-cursive-v1` | 提升幅度 (Δ) |
|---|---:|---:|---:|---:|
| **未見真實草書寫本（LOOCV Top-1）** | 173 | 30.64% | **61.27%** | **+30.63%** |
| **未見真實草書寫本（LOOCV Top-5）** | 173 | 47.40% | **82.66%** | **+35.26%** |
| **未見真實草書寫本（LOOCV Top-24）** | 173 | 65.90% | **89.02%** | **+23.12%** |
| **全 108 字毛筆形變壓力測試（Top-1）** | 210 | 30.95% | **100.00%** | **+69.05%** |
| **未見印刷體與退化刻本對照（Top-1）** | 387 | 100.00% | **100.00%** | **0.00%（零退化）** |

```bash
# 於本機重建／訓練 BabelStone 西夏草書 OCR 擴展適配器（CPU 約 1 分鐘）
~/.vyutpatti-flagrain/.venv/bin/python scripts/train_tangut_cursive_ocr.py

# 單字草書辨識 API（回傳 Top-24 Unicode 候選與 BabelStone 草書字譜出處）
curl -F "file=@cursive_char.jpg" -F "cursiveMode=auto" http://127.0.0.1:3001/api/flagrain/glyph
```

---

## 致謝

Vyutpatti 程序得以不斷完善，需感謝學術界與開源社群所打造的開放語文學資源、數字人文平台、語言學語料集與字體基礎設施，謹此致以誠摯謝意：

- **我的老師多傑旺秋（Prof. Dorji Wangchuk，漢堡大學）**：感謝其編纂的《漢堡藏學體例手冊》（*HMST*），作為 Vyutpatti 轉寫、引著與學術排版體例的核心準繩。
- **我的老師馬洲洋（Prof. Zhouyang Ma），與西夏語課堂同學**：由衷感謝我的西夏語老師馬洲洋——自 2023 年起教授我西夏語，在本程序中，其開放取用論文《*Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources*》（*JAOS* 145.1, 2025）亦作為 Vyutpatti 內附的範例閱讀文獻；以及這三年一同修習西夏語的師友們亦給予我開發這套應用程式的靈感與動力。
- **孫禕達博士（Dr. Sun Yida）**：誠摯感謝孫禕達博士對本專案測試用語料庫的材料貢獻。
- **魏安老師（Andrew West / BabelStone，[babelstone.co.uk/Tangut/Wenhai.html](https://www.babelstone.co.uk/Tangut/Wenhai.html) · [CursiveTangut.html](https://www.babelstone.co.uk/Tangut/CursiveTangut.html) · [CursiveExamples.html](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) · [IOM_Pressmarks.html](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html)）**：誠摯感謝魏安老師——在 2024 年 6 月 22 日曾與老師郵件溝通許多關於西夏語錢幣的相關細節，老師總是慷慨地給予我知識和材料，並無私公開 BabelStone 西夏文字體、Unicode 西夏文編碼／N4694、[《文海》查字索引與刻本影印對位](https://www.babelstone.co.uk/Tangut/Wenhai.html)（底本據史金波等《文海研究》1983）、**西夏文獻館藏編號對照目錄**（[`1999_Catalog.html`](https://www.babelstone.co.uk/Tangut/1999_Catalog.html)、[`IOM_Pressmarks.html`](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html)、[`IOM_Inv_Nos.html`](https://www.babelstone.co.uk/Tangut/IOM_Inv_Nos.html)、[`TangutTitles.html`](https://www.babelstone.co.uk/Tangut/TangutTitles.html) 與 [`EAP140.html`](https://www.babelstone.co.uk/Tangut/EAP140.html)），以及匯編荒川慎太郎・小野裕子（2016）、Kolokolov & Kyčanov（1966）與拜寺溝方塔寫本之[**西夏文草書字例與構件資料庫**](https://www.babelstone.co.uk/Tangut/CursiveExamples.html)，成為 Vyutpatti 本機西夏草書 OCR 擴展模型的核心訓練語料。
- **`Abinius/Tangut` — 番漢合時掌中珠（[voue.cn](https://voue.cn) · [github.com/Abinius/Tangut](https://github.com/Abinius/Tangut)）**：誠摯感謝 **張斌（Abin Cheung / voue.cn）** 以免費非商業學術研究條款公開 75 欄位西夏文語文學綜合數據（`Copyright (c) 2026 Abin Cheung / voue.cn`），為 Vyutpatti 線上版與本機版查字系統補齊**六大名家擬音對照**（克恰諾夫 2006、三宅英雄 2019、西田龍雄 1966、索弗羅諾夫 1968 併同龔勳 GX、龔煌城 GHC）、**多辭書編號**（Kychanov `Kxxxx`、Sofronov `Sxxxx`、西田 1966 號）、**《同音》新舊兩版 1,320 個同音小類組**與《文海寶韻》／《合編》反切定位、音節結構拆解、IDS 構字式、倉頡碼、N4522 筆畫碼、四體系部首對照及 251 條增補西夏語複詞。
- **`C27Ezx/TangutTranslator`（[github.com/C27Ezx/TangutTranslator](https://github.com/C27Ezx/TangutTranslator)）與 Alan Downes（[tangut.info](https://tangut.info/)）**：誠摯感謝 **C27Ezx（`SomeArchUser`）** 以 MIT 協議開源 `TangutTranslator` 專案，並感謝 **Alan Downes** 編纂之 `tangut.info` 基礎數據，為 Vyutpatti 本機版與線上版補齊 5,979 個西夏單字之結構化英文釋義、簡明關鍵詞（Keyword）、詞性標記（Part of Speech）與語音類別（Phonetic Class）。
- **`Hulenkius/rime_tangutcjkk`（[github.com/Hulenkius/rime_tangutcjkk](https://github.com/Hulenkius/rime_tangutcjkk)）與河崎啓剛（KAWASAKI Keigo）**：誠摯感謝日本學者 **河崎啓剛**（2016 年 *A suggestion for encoding Tangut glyphs* 西夏倉頡方案）、**hulenkius** 與 **Xiaoxuan You** 整理並持續維護西夏文倉頡 RIME 碼表（11,792 筆編碼，涵蓋 6,175 個西夏文字與 768 個 Unicode 西夏文部件 `p` 鍵直輸），為 Vyutpatti 線上版與本機版西夏倉頡輸入法提供完整碼表基礎。
- **古今文字集成（[ccamc.org](http://ccamc.org)）與 Jerry You（`tangut_xhzd`）**：提供西夏文字數位索引、字形與擬音對照資料，以及驅動本系統線上西夏輸入法與離線查字的 6,090 字四角號碼及《夏漢字典》序號碼表。
- **Tangut Script Annotation Tool（[tinbreaker.github.io/Tangut-Script-Annotation-Tool](https://tinbreaker.github.io/Tangut-Script-Annotation-Tool/)）與 `tinbreaker/tangut-text`（[github.com/tinbreaker/tangut-text](https://github.com/tinbreaker/tangut-text)）**：誠摯感謝 **tinbreaker** 提供開放的西夏文獻標註流程、辭書參考資源，以及開源西夏文原典語料專案 `tinbreaker/tangut-text`——彙整《類林》（據向柏霖 Guillaume Jacques《Leilin database》對照《俄藏黑水城文獻 11》整理）、《佛為海龍王說法印經》（T599，據 BabelStone）、山嘴溝醫方《萬病散》（據 BabelStone）、《妙法蓮華心經》三種館藏寫本（俄藏 Инв.№4072、天理大學藏殘片 26-16、英藏 No.3862，據孫伯君考釋）與《新集碎金置掌文》（參考小高裕次、聶鴻音、史金波校本）——現已完整收錄至 Vyutpatti 西夏語語料庫。
- **`patrick-llgc/Learning-Tangut`（[github.com/patrick-llgc/Learning-Tangut](https://github.com/patrick-llgc/Learning-Tangut)）**：感謝 **patrick-llgc** 翻譯並開源分享西田龍雄（Tatsuo Nishida，1989）西夏文字入門經典《西夏文字の話》中文選譯，現已收錄至 Vyutpatti 文本閱讀器。
- **Universal Dependencies — `UD_Tangut-MiCA`（[github.com/UniversalDependencies/UD_Tangut-MiCA](https://github.com/UniversalDependencies/UD_Tangut-MiCA)）及對照語種樹庫（`UD_Classical_Chinese-Kyoto`、`UD_Chinese-GSD`、`UD_Sanskrit-UFAL`、`UD_Pali-PaliCanon`）**：提供西夏文 CoNLL-U 依存樹庫與漢藏／印度官方參考樹庫。
- **Grew / ArboratorGrew 與 ConlluEditor 生態系（[grew.fr](https://grew.fr)、[arborator.grew.fr](https://arborator.grew.fr)）**：奠定本系統句法工作台所互通之 CoNLL-U 結構查詢語法與協作式依存樹標註標準。
- **`semakosa/tangut-tools`（[github.com/semakosa/tangut-tools](https://github.com/semakosa/tangut-tools)）**：由維也納大學龔勳（Xun Gong）與合作者開發，提供 `tgtortho` 有限狀態音韻庫及 `GX2024.11` 擬音數據集。
- **DharmaMitra（[dharmamitra.org](https://dharmamitra.org)）**：提供高精度梵文與古典藏文語文學 OCR 基礎設施。
- **FlagRain 西夏文 OCR（`FlagRain/tangut-mixocr`，[github.com/FlagRain/tangut-mixocr](https://github.com/FlagRain/tangut-mixocr) · [ocr.flagrain.cn](https://ocr.flagrain.cn)）**：提供開源的西夏—漢字混合行級 ONNX OCR 引擎（`mixocr-v4.9`）與線上校對平台。
- **西夏字體轉碼器 V1.5 貢獻者**：編纂並維護銜接景永時（`JYS`）、台灣 `tangut`、台灣新明細黑（XMXH）、李範文《夏漢字典》編號（`L08`）與 Unicode 西夏文的跨編碼對照表。
- **`mkpoli/tangut-input`（[github.com/mkpoli/tangut-input](https://github.com/mkpoli/tangut-input) · [tangut.mkpo.li](https://tangut.mkpo.li/)）**：誠摯感謝 **mkpoli** 開發並以 MIT 協議開源 `tangut-input` 專案，其西夏倉頡互動字根鍵盤、動態死鍵提示與 1 鍵容錯檢索設計（[`tangut.mkpo.li/cangjie`](https://tangut.mkpo.li/cangjie)）、純瀏覽器端多字體 32×32 Chamfer 距離場與方向場手寫辨識引擎及模板（[`tangut.mkpo.li/draw`](https://tangut.mkpo.li/draw)）、《數位文海》反切鏈探索工具（[`tangut.mkpo.li/chains`](https://tangut.mkpo.li/chains)，底本據 Mathieu Beaudouin *The Digital Wenhai* 2026，CC BY 4.0）以及西夏韻圖與反切上下字拼切矩陣（[`tangut.mkpo.li/chart`](https://tangut.mkpo.li/chart)，整合龔煌城、李範文、郭抒遠、孫伯君等學者音韻對照資料），直接賦能 Vyutpatti 本機版與線上版的「西夏倉頡輸入法」、「手寫查字」、「反切鏈」與「西夏韻圖」四大模組。
- **CHIMERA 物理聲道語音合成引擎（[jamesondh/chimera-vocal-synth](https://github.com/jamesondh/chimera-vocal-synth)）**：MIT 授權之 Rust／WebAssembly 物理聲道模擬引擎，驅動 Vyutpatti 零 Token、純瀏覽器運行的西夏語構擬發音朗讀（支援 `GX2024.11` 含龔勳 2025 調型規則與 `GHC` 擬音）。
- **西夏音韻學、辭書學與 Unicode 字體先驅**：感謝**龔勳**（[`semakosa/tangut-pronunciation-db`](https://github.com/semakosa/tangut-pronunciation-db)、`GX2024.11` 與 2025 西夏語聲調研究）、**龔煌城**（GHC 擬音）、**李範文**（《夏漢字典》編號體系）、**魏安（Andrew West）**（**BabelStone Tangut**、Unicode 西夏文編碼／N4694 與公開之 [《文海》查字索引與刻本影印對位](https://www.babelstone.co.uk/Tangut/Wenhai.html)，底本據史金波等《文海研究》1983），以及西夏文 Unicode 與文字鏡（Mojikyo）研究社群。
- **中央美術學院圖書館自建數字資源（[`dlib.cafa.edu.cn/viewer/5216`](http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=)）**：提供開放取用（Open Access）之《居庸關雲台券洞六種文字石刻（東側石壁）》高清拓片影像資源。
- **張恩輔與中外西夏文獻編目編纂學者**：感謝**張恩輔**編纂涵蓋全球 21 大館藏 815 頁之[《存世西夏及黑水城文獻總目録（2024 年版）》](https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_)，並謹向統合收錄於「存世西夏文獻檢索」中之歷代經典編目致敬——**戈爾巴切娃、克恰諾夫（1963）**《西夏文寫本與刊本》（*Тангутские рукописи и ксилографы*）、**西田龍雄（1977）**《西夏譯佛典目錄》、**克恰諾夫（1999）**《西夏文佛典目錄》、**惠富平、段玉泉（2015）**《西夏文獻解題目錄》，以及**魏安（Andrew West / BabelStone）**俄藏 IOM 與大英圖書館 EAP140 館藏索引對照表。
- **`vRain` 兀雨古籍刻本直排電子書製作工具（[github.com/shanleiguang/vRain](https://github.com/shanleiguang/vRain)）**：誠摯感謝 **shanleiguang（兀雨書屋）** 開發並以 MIT 協議開源 **vRain**，其「畫布級＋書籍級」兩級古籍刻本版式設計與文本排版標記體系（雙行夾註 `【】`、換葉／換半葉 `%`/`$`、居葉末 `&`、書名波浪線 `《》`、圓角方框 `〔〕`、朱批圈點與不佔字位標點等），直接啟發了 Vyutpatti 本機版「自訂西夏文古籍豎排印坊」之即時排版與調試模組。
- **SIL International 與 Tiro Typeworks**：提供開源授權的 **Charis SIL**、**Gentium Plus** 與 **Tiro Devanagari Sanskrit** 字體。
- **Google AI Ultra**：感謝 Google AI Ultra 提供的代碼幫助，也感謝它協助撰寫本專案的 README 說明——本網站的中英文介紹均由它撰寫完成。

---

## 後記

做這個小網站的目的在於打通一個工作流：讀論文／專著 → 隨著閱讀自動收集自己需要的語料（包括但不限於作者的引文、腳註等）→ 查辭書 → 與相關梵、藏、夏、漢的文本群進行比較。

筆者感覺西夏學中的藏傳佛教、漢傳佛教研究在整個學界多少像一個大黑箱：一方面西夏字形繁複、舊字體編碼不統一，相關研究又散見於英、俄、日、德、漢多種語言的期刊與專著之中；另一方面許多從事印度佛教、藏傳佛教、漢傳佛教史或中亞史的學者，即使知道黑水城與西夏文獻裡藏著極為關鍵的早期平行文本、論師傳記、儀軌等等材料，也因為西夏文字的門檻太高而難以真正走進去。但學術研究是非常懼怕封閉的——如果非西夏學背景的學者讀不到、讀不進這些文章，西夏學研究能獲得跨學科有效批評與實質對話的機會也就少了。

最初動念開發這套工具，是出於閱讀向柏霖（Guillaume Jacques）老師及其研究團隊以法語撰寫的西夏語語言學描寫，以及更早之前俄語西夏語文學專著。在 2026 年做本科畢業論文時，閱讀亞歷山大·佐林（Alexander Zorin）的俄文專著也成了我的切身需求。當時正值密集備考德語階段，無暇系統學習法語等其它現代語言，以往只能仰賴精通法、俄語的師友協助閱讀這些研究，然而現在有了發達的人工智能的幫助——Vyutpatti 正是從這份實際的研究需求中生長出來的。

在研究過程中，筆者時常感到有必要將散落於各類專著、期刊論文與腳註之中、關於個別西夏字詞義與句法功能的新見解系統性地蒐集起來。在既有的學術文獻裡，即便整體水準平平的文章也可能在某條腳註藏有精闢洞見；反之某篇論著或許引用了極為珍貴的原典例句，卻給出了值得商榷的詮釋。如果能效法內藤丘（Nathan Hill）老師編纂藏語動詞詞典的精神，將這些零散線索匯聚成可檢索的語文學參照庫，對學界必具有極大的參考價值。

因此我的設想是：在最初階段系統會自動生成初步的語法標註並匯入個人語料庫，當時尚未以個人的精確校勘進行修正微調，輸出仍主要依賴底層模型的語言能力與內建參考規則。*（更新：自撰寫此段後記以來，Vyutpatti 已陸續學習人工校定後的文本、知識庫術語規則，以及透過 `tangut-glosser` V3 展開的本機 QLoRA 迭代微調。）*從技術層面來看，西夏寫本的手寫體辨識（HTR）確實依然艱鉅，但針對 **Tangut N4694** 等標準電腦西夏字體與常見數位印刷字體的光學字元辨識（OCR）已相當可行：透過全面辨識與條目擷取，便能迅速建構新的詞彙索引。當前仍待突破的主要技術瓶頸，在於西夏字與漢、德、法、英、日文及國際音標（IPA）混排時的多文字混合 OCR。然而隨著 AI 技術日趨成熟，語文學混排辨識的技術門檻不斷降低，穩健可靠的解決方案也將觸手可及。

---

## 聯絡方式

如有學術交流、語文學標注回饋、問題回報或合作意向，歡迎寄信至 [xiajie.guo@studium.uni-hamburg.de](mailto:xiajie.guo@studium.uni-hamburg.de)，或於 [GitHub Issues](https://github.com/LeonieGUO/vyutpatti/issues) 提交討論。

---

## 授權協議

程式碼採用 MIT 授權條款，詳見 [LICENSE](LICENSE)；內附之第三方語料樹庫、字體與開放資料授權歸屬請見 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
