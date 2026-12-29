<div align="center">

<h1>Vyutpatti</h1>

<p>
  <strong>An Open-Source Digital Philology Workbench for Tangut (Xixia) Studies &amp; Linguistics</strong><br />
  <strong>以西夏語文學與佛教文獻研究為核心的開源數位語文學工作台</strong>
</p>

<p>
  <a href="https://doi.org/10.5281/zenodo.25386035"><img src="https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25386035-007ec6" alt="DOI 10.5281/zenodo.25386035" /></a>
  <a href="https://leonieguo.github.io/vyutpatti/"><img src="https://img.shields.io/badge/Online%20App-leonieguo.github.io%2Fvyutpatti-d4a853" alt="Online Web App" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white" alt="Node.js 22.13+" /></a>
  <img src="https://img.shields.io/badge/Focus-Tangut%20Philology%20%26%20Linguistics-8b5cf6" alt="Focus: Tangut Philology & Linguistics" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4c1" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="#overview"><strong>English</strong></a> ·
  <a href="#online-web-app">Online Suite</a> ·
  <a href="#core-modules">Modules</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#training--benchmarks">Benchmarks</a> ·
  <a href="#acknowledgments">Acknowledgments</a><br />
  <a href="#概述"><strong>繁體中文</strong></a> ·
  <a href="#免安裝線上版">線上體驗</a> ·
  <a href="#核心功能模組">功能模組</a> ·
  <a href="#快速開始">快速開始</a> ·
  <a href="#模型訓練與評測">訓練與評測</a> ·
  <a href="#致謝">致謝</a>
</p>

</div>

---

## Overview

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

**Vyutpatti** is an open-source digital philology workbench centered on **Tangut (Xixia) linguistics, lexicography, manuscript cataloging, and Buddhist textual studies**—combining a zero-install browser toolset with a local scholarly reader, automated Leipzig interlinear glossing, and a **citation-grounded research knowledge base**.

Its reading, transliteration, and comparative glossing pipeline also supports **Classical Tibetan** and **Sanskrit** parallel witnesses, strictly adhering to Dorji Wangchuk, *Hamburg Manual of Style for Tibetology (HMST)*, version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).

<details>
<summary><strong>Table of Contents (English)</strong></summary>

- [Online Web App (Zero-Install)](#online-web-app)
- [Core Modules](#core-modules)
  - [1. Tangut Lexicon, Buddhist Lexicon, Verbinator, Handwriting, *Wenhai* &amp; Pronunciation](#1-tangut-lexicon-buddhist-lexicon-verbinator-handwriting-wenhai--pronunciation)
  - [2. Online Unicode Tangut IME &amp; Legacy Font Converter](#2-online-unicode-tangut-ime--legacy-font-converter)
  - [3. Tangut Corpus, Vertical Classics, Plate Collation &amp; 9-Catalog Manuscript Search](#3-tangut-corpus-vertical-classics-plate-collation--9-catalog-manuscript-search)
  - [4. Automated Leipzig Glosser (`Vyutpatti-Tangut-4B v3.0` &amp; `tangut-glosser`) &amp; `Vyutpatti-Tangut-OCR`](#4-automated-leipzig-glosser-vyutpatti-tangut-4b-v30--tangut-glosser--vyutpatti-tangut-ocr)
  - [5. Universal Dependencies (`Grew-match`) Syntax &amp; Typology Workbench](#5-universal-dependencies-grew-match-syntax--typology-workbench)
  - [6. Philological Reader, Citation-Grounded Knowledge Base &amp; Cross-Platform Runtime](#6-philological-reader-citation-grounded-knowledge-base--cross-platform-runtime)
- [Quick Start](#quick-start)
- [Project Structure](#project-structure)
- [Training &amp; Benchmarks](#training--benchmarks)
- [Acknowledgments](#acknowledgments)
- [Postscript](#postscript)
- [Contact](#contact) &amp; [License](#license)

</details>

---

## Online Web App

Try six browser-native, zero-token Tangut philology tools immediately at **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)**—no installation or API key required:

| Module | Highlights | Launch |
| --- | --- | --- |
| **Tangut Lexicon &amp; Verbinator** | **32,707 entries**: Han Xiaomang (25,209) + Li Fanwen (4,505) + **Tangut Buddhist Lexicon (2,162)** + **Tangut Verbinator (831 verbs)**, 38,769 V4 MLX pre-glossed examples, 5,979 EN glosses, **7-scholar phonology** (incl. Yan Shi / polyhedron 2026), *Wenhai* woodblocks (3,070), Handwriting, Fanqie Chains, Rhyme Chart &amp; `Tangut-Dhvani` (`CHIMERA v2 + DSP`) audio | [Open `#lexicon`](https://leonieguo.github.io/vyutpatti/#lexicon) |
| **Online Tangut IME** | Auto-first browser input: KAWASAKI Tangut Cangjie (11,792 codes + 26-key dead-key keyboard + 768 components), Four-Corner, LFW IDs, GX/GHC readings &amp; CN/EN glosses | [Open `#ime`](https://leonieguo.github.io/vyutpatti/#ime) |
| **Font Converter `V1.5.1`** | Bidirectional lossless conversion across JYS (`XXZT`), Taiwan `tangut`, XMXH PUA, `L08-xxxx` &amp; Unicode Tangut (`.docx` layout-preserving &amp; PDF/text) | [Open `#converter`](https://leonieguo.github.io/vyutpatti/#converter) |
| **Corpus, Glosser &amp; Vertical Classics** *(Showcase Demo)* | Direct 6-card Corpus Shelf featuring V4 + Modern-Chinese vertical woodblock editions of ***Leilin*** (`《類林》` Vols. 2–10, 217 folios, 2,985 lines), *Suijin* (`《碎金》`, 12 folios) &amp; *Ezang 15* (`《俄藏15》`, 7 folios), *Juyongguan* 4-language parallels + CAFA rubbing, and 1,814 primary texts (`tinbreaker/tangut-text`), paired with **`Vyutpatti-Tangut-4B v3.0`** | [Open `#corpus`](https://leonieguo.github.io/vyutpatti/#corpus) |
| **Extant Manuscript Search** | 27,058 unified shelfmarks across 9 international Tangut catalogs (Zhang Enfu 2024, Gorbacheva–Kyčanov, Nishida, Kyčanov, Hui–Duan &amp; BabelStone IOM / BL EAP140) with Cyrillic↔Latin normalization | [Open `#catalog`](https://leonieguo.github.io/vyutpatti/#catalog) |
| **Bilingual Reader Demo** *(Showcase Demo)* | Open-access test page: Zhouyang Ma (*JAOS* 2025) with 171 aligned paragraphs, 94 synced footnotes, 38 inline Leipzig glosses, `Vyutpatti-Tangut-OCR` showcase &amp; `Tangut-Dhvani` audio | [Open `#reader`](https://leonieguo.github.io/vyutpatti/#reader) |

> **Local Desktop App**: Install locally below to unlock full offline SQLite + FTS5 search, scanned dictionary pages (5,602 pages), the **Plate Collation Workbench (`圖版對校`)** for local manuscript/woodblock facsimiles, the **Interactive Ancient-Book Vertical Typesetter (`vRain`-inspired)**, personal grammar knowledge base &amp; corpus concordance in Lexicon, Nishida's *Story of Tangut Script* in the Reader, custom PDF/DOCX/PPT import, inline corpus editing, the **Citation-Grounded Knowledge Base**, the UD syntax workbench, local `Vyutpatti-Tangut-OCR v4.0` + **Dual-Engine Machine Collation**, and local `tangut-glosser` fine-tuning.

---

## Core Modules

### 1. Tangut Lexicon, Buddhist Lexicon, Verbinator, Handwriting, *Wenhai* &amp; Pronunciation
- **Unified Lexicographical Workspace (`32,707` Entries)**: Combines Han Xiaomang's *Xixiawen Cidian* (25,209 entries), Li Fanwen's *Jianming Xia-Han Zidian* (4,505 entries), the **`Tangut Buddhist Lexicon` (2,162 entries)**, and **`Tangut Verbinator` (831 verbs)** with **38,769 V4 MLX pre-glossed Leipzig examples**, clickable original scan pages (730 + 4,872 pages locally), a sticky **Entry Outline Sidebar (`條目導航`)** linking directly to the Phonology Quick Guide, Verbinator, Buddhist Lexicon, and Han/Li entries, and one-click inline gloss editing &amp; verification.
- **Co-Maintained Companion Dictionary ([`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary))**: Vyutpatti's author is also a collaborator on **[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)** (`v1.0.0`, CC BY-SA 4.0); Tangut dictionary data and lexical updates are maintained and synchronized across both repositories in parallel.
- **Tangut Buddhist Lexicon (`《西夏語佛教詞彙庫》` · `v2.4.0` · 2,162 Entries)**: Compiled to bridge the secular bias of published Tangut dictionaries across **9 scholarly categories** (Tantra 338, Madhyamaka 122, Pramāṇa 192, Yogācāra 44, Vinaya 47, Meditation 28, Basic Terms 247, Texts 80, Common Buddhist Vocabulary 1,064) with **1,644 Tibetan Wylie** and **764 Sanskrit IAST** equivalents, `GX`/`GHC` readings, and **Sino-Tibetan translation-style pairing** (37 flagship pairs, 1,174 Tibetan calques, 136 Sinitic phonetic loans). Audited strictly against Tangut grammatical enclitic boundaries (`𗫂 =TOP`, `𗗙`, `𘂤`, `𘋩`, `𗳒`, `𗑠`, `𗖌`, `𘃞`, etc.).
- **Tangut Verbinator (`西夏語動詞檢索 Verbinator` · 831 Verbs)**: Multi-dimensional Tangut verb analysis inspired by *A Tibetan Verb Lexicon*—covering **222 deeply curated verbs**, **67 Stem A/B alternating pairs** (Classes I–V, Voicing, Tense-Vowel), **volitionality** (366 Autonomous / 163 Heteronomous / 300 Both), **transitivity &amp; valency** (249 `vt`, 64 `vdt`, 445 `vi`, 53 `vi/vt`, 18 `aux`), **474 attested directional prefixes** (210 with 6-class directional-flexibility semantics), **14-slot verbal morphology templates**, **8 syntactic case frames**, and **315 Tibetan verb parallels**—available both as a dedicated filterable tab and inline below the Phonology Quick Guide.
- **Seven-Scholar Phonology, English Glosses &amp; Discovery Modes**: Integrates 5,979 structured English translations (`C27Ezx/TangutTranslator` / `tangut.info`), **7-scholar reconstructions** (GX, **Yan Shi / polyhedron 2026**, GHC, Kychanov, Miyake, Nishida, Sofronov), *Tongyin* homophone groups, *Wenhai* (`《文海》`) 3,070-entry woodblock facsimiles, *Digital Wenhai* Fanqie Chains, Tangut Rhyme Chart, 742 positional radicals, and visually similar glyphs.
- **Vyutpatti Tangut Handwriting Lookup (`v2`)**: Powered by Vyutpatti's freshly generated **64×64 Inverse-NLN + Zhang-Suen medial-axis 4-mode templates** (`Noto Serif Tangut` &amp; `Tangut N4694` skeleton + contour), off-thread Web Worker + RRF fusion, IndexedDB caching, **Partial / Fragment Mode** for damaged Khara-Khoto manuscripts, tracing underlay (`⌘V` / drag-drop), live ghost-stroke inspection, and a multi-character compound builder.
- **Dual-Engine Reconstructed Tangut Pronunciation ([`Tangut-Dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · `CHIMERA WASM v2` + Optional Local `VoxFigura` Bridge)**: Zero-token browser-native articulatory synthesis covering 100% of `GX2024.11` &amp; `GHC` syllables (5,878 characters) with **Gong Xun (2025)** citation and polysyllabic tone contours, 12-parameter glottal source tuning, and pure-DSP studio vocal mastering (also open-sourced standalone at [`LeonieGUO/tangut-dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · [Live Playground](https://leonieguo.github.io/tangut-dhvani/)). The desktop edition additionally supports an optional local HTTP sidecar bridge to user-installed [**VoxFigura**](https://github.com/Nephelium/VoxFigura) (`IPA2Tract-Lite + Tract2Vox-Lite` 24 kHz neural vocoder) with automatic instant fallback to CHIMERA WASM (zero GPL code or model weights bundled).

<details>
<summary>Technical details: dictionary data pack, <em>Wenhai</em> coverage &amp; handwriting upgrades</summary>

- **Auto-Downloaded Dictionary Data Pack ([`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1))**: Downloaded automatically into `~/.vyutpatti-dictionaries/` on first `npm start` (or manually via `npm run download-dicts`; pass `--text-only` for the compact 38 MB text+gloss pack):
  - `tangut_dict_text.sqlite.gz` (~38 MB): Han Xiaomang (25,209 entries, 21,651 examples, 742 components) + Li Fanwen (4,505 FlagRain `mixocr-v4.9` entries, 10,883 examples) + 38,769 V4 MLX Leipzig pre-glosses.
  - `li_fanwen_pages.sqlite` (~137 MB, 730 pages) &amp; `han_xiaomang_pages.sqlite` (~388 MB, 4,872 pages): Clickable original dictionary scan pages for non-commercial philological study.
- ***Wenhai*, Fanqie Chains &amp; Rhyme Chart**: 3,070 attested *Wenhai* entries across 209 surviving woodblock folios (97 Level Tone rhymes + 11 Mixed Category classes, 3-way Unicode / LFW 2008 / `L56.161`–`M10.131` lookup, BabelStone 7-column facsimile alignment), 173 initial &amp; 321 rhyme fanqie chains (*The Digital Wenhai*), and 9-*Tongyin* Rhyme Chart with Tibetan/Chinese transcriptions.
- **Phonology Quick Guide Card (`Abinius/Tangut` + Yan Shi / polyhedron + `TangutTranslator`)**: Seven-scholar reconstructions (Gong Xun `GX`, **Yan Shi / polyhedron 2026** IPA &amp; Tangut Pinyin, Gong Hwang-cherng `GHC`, Kychanov 2006, Miyake 2019, Nishida 1966, Sofronov 1968), English glosses, cross-dictionary IDs (`Kxxxx`, `Sxxxx`, Nishida 1966), 1,320 New/Old *Tongyin* homophone groups, *Wenhai Baoyun* / *Hebian* fanqie, clickable Tangut Cangjie codes, IDS, N4522 stroke codes, 4-system radicals, and 251 supplementary compounds, placed at the top of the Entry Outline and paired with automatic `grammar_kb.json` particle/rule detection.
- **Articulatory Modeling, Vocal DSP Mastering &amp; Optional VoxFigura Sidecar**: Physically models uvulars (`q, qʰ, ɢ, ʁ, ɴ`), lateral fricatives (`ɬ, ɮ`), prenasalized initials (`mp-/nt-/ŋk-`), Grade-II `ʕayn` medials, RTR/uvularized vowels (tongue-root retraction + lowered larynx), body-calibrated male/female retroflex vowels, palatalized coarticulation, context-aware tense laryngealization, nasal codas, and Gong Xun (2025) citation (`HL`/`M`) + "First-Ping-Highest" + enclitic-lowering contours with voicing-onset F0 micro-prosody. Post-processed through a pure-DSP mastering chain (sub-rumble HPF, 4-band vocal EQ, close-mic early reflections, and active-speech RMS soft-knee limiting). Desktop users running official **VoxFigura** locally (`http://127.0.0.1:8765`, optional `X-VoxFigura-Engine-Token`) can enable the neural sidecar bridge in *Settings* to route Vyutpatti's narrow Tangut IPA &amp; F0 contours to `Tract2Vox-Lite` with seamless CHIMERA fallback.

</details>

### 2. Online Unicode Tangut IME &amp; Legacy Font Converter
- **Online Unicode Tangut IME**: Zero-token browser input across both desktop and web editions, defaulting to **Auto** smart detection across **Tangut Cangjie** (KAWASAKI Keigo scheme, 11,792 codes covering 7,058 glyphs + interactive 26-key dead-key radical keyboard + 1-edit fuzzy fallback), **Four-Corner** (6,090 glyphs), **Li Fanwen IDs (`0001–6090`)**, **GX/GHC readings**, and **CN/EN semantic keywords**.
- **Bidirectional Font Converter (`V1.5.1` + Vyutpatti Errata)**: Lossless conversion across **Jing Yongshi (`JYS` / `XXZT`, 5,992)**, **Taiwan `tangut` (5,736 + errata fixes)**, **Taiwan XMXH PUA (5,777)**, **`L08-xxxx` (6,006)**, and **Unicode Tangut (`U+17000–U+18D7F`)**.
- **Layout-Preserving `.docx` &amp; PDF Conversion**: Parses OOXML `w:rFonts` across body, footnotes, endnotes, headers, and footers—converting *only* legacy Tangut font runs while leaving Chinese/Latin text, tables, and notes untouched.

<details>
<summary>Technical details: errata fixes, Cangjie tables &amp; fallback maps</summary>

- **Tangut Cangjie**: Unifies `Hulenkius/rime_tangutcjkk` &amp; `mkpoli/tangut-input` (6,175 ideographs + 768 Unicode Tangut Components via `p`-prefix entry), binary-search prefix matching (`1–5`/`Space`/`Enter`, `[`/`]` paging), dynamic dead-key dimming, and one-click handoff to Lexicon, Gloss Studio, or Converter.
- **Converter V1.5.1 Errata &amp; Offline Resilience**: Includes Vyutpatti errata fixes (e.g., `喔→𗄊`, `瑋→𗷽`, `嗀→𗸋`, `潼→𘕻`), falls back automatically to tracked `docs/webdata/font_maps.json` on fresh clones, and supports scoped `XXZT` glyph previews when a local `XXZT_JYS.ttf` is placed in `client/public/fonts/`.

</details>

### 3. Tangut Corpus, Vertical Classics, Plate Collation &amp; 9-Catalog Manuscript Search
- **Three-State Philological Isolation (`Verified` / `Imported` / `Draft`)**: Permanently quarantines unverified AI drafts from curated corpus aggregation, terminology memory, and model fine-tuning, powered by zero-dependency `node:sqlite` + FTS5, off-thread `worker_threads` diff-sync, and an **Active-Learning Gold Review Queue**.
- **Plate Collation Workbench (`圖版對校` · Desktop Local) &amp; Export Studio (`.tex` / `.txt`)**: Side-by-side facsimile collation pairing original manuscript/woodblock scan plates on the left with Vyutpatti's column-aligned vertical ancient-book text on the right and synchronized Leipzig interlinear glossing below, backed by a Corpus-style **Edition Directory (`典籍目錄`)** (`Vyutpatti-Library/manuscript_plates/`). Includes a live **Export Studio** supporting **Space-Aligned Plain-Text (`.txt`) Leipzig Export** (East-Asian/Tangut 2-col &amp; combining-diacritic 0-col visual-width padding: raw Tangut line, segmented tokens, IPA, and morpheme glosses with configurable column gap &amp; optional line IDs/translations), full-manuscript pure **Leipzig Interlinear Gloss** XeLaTeX export (all lines in reading order with `\glpreamble` line refs, Obsidian `[...]`-to-LaTeX `{...}` group conversion, and `\textsc{}` grammatical tags), woodblock folio spreads (double outer border, ink/vermilion/bamboo rulings, central *banxin* spine), clean academic tables, horizontal `longtable` critical transcriptions, `expex` / `gb4e` packages, multi-script font fallback presets (Tangut/Tibetan/CJK/IPA), standalone or `\input{}` fragment mode, and one-click local `xelatex` PDF compilation.
- **Vertical Woodblock Ancient-Book Editions (`古籍豎排` / *Tongziye*) &amp; Interactive Typesetter Studio**: Authentic right-to-left vertical woodblock rendering synced to Leipzig glosses—showcasing ***Leilin*** (`《類林》` Vols. 2–10, 217 folios + 2,985 `v1.4` Modern-Chinese lines), *Suijin* (`《碎金》`, 12 folios + 116 entries), and *Ezang 15* (`《俄藏15》`, 7 folios + 69 entries) online &amp; locally, plus a local **`vRain`-inspired Interactive Typesetter Studio** supporting `.docx`/`.pdf`/`.txt` import, lacuna boxes, double-column *warichu*, vermilion rubrication, and sideways Tibetan gutter glosses.
- **Bundled Primary Corpora, Multi-Scholar Apparatus &amp; Concordance**: Ships with *Juyongguan Cloud Platform* (177 verified entries + 264 4-language parallels + zoomable CAFA rubbing), 1,814 primary texts (`tinbreaker/tangut-text`), `UD_Tangut-MiCA` editions, competing scholarly apparatus, and a cross-monograph **Morpheme Concordance Index**.
- **Extant Tangut Manuscript Search (`存世西夏文獻檢索` · 27,058 Entries)**: Unifies **9 major Tangut catalogs** (Zhang Enfu 2024, Gorbacheva–Kyčanov 1963, Nishida 1977, Kyčanov 1999, Hui–Duan 2015, and BabelStone IOM / BL EAP140 concordances) with automatic **Cyrillic ↔ Latin homoglyph &amp; Roman-numeral normalization** (`TK106` ↔ `ТК106`, `Inv.5522` ↔ `Инв.No.5522`).

<details>
<summary>Technical details: ancient-book markup, bundled editions &amp; catalog sources</summary>

- **Vertical Woodblock Showcase Notice**: Both *Suijin* (`《碎金》`) and *Ezang 15 · Mahāprajñāpāramitā Sūtra* (`《俄藏15·大般若波羅蜜多經》`) at [`#corpus?tab=ancient`](https://leonieguo.github.io/vyutpatti/#corpus?tab=ancient) are machine-OCR'd from *Ecang Heishuicheng Wenxian* and machine-glossed without human proofreading solely to demonstrate the end-to-end automated workflow; they feature authentic *sizhou shuangbian* borders, *wusilan* rules, conditional *banxin* (omitted when absent in manuscripts), Xuan Paper / Dark Ink themes, and 1-click Obsidian / LaTeX / Typst export.
- **Local Typesetter Studio (`AncientBookTypesetterStudio.tsx`)**: Multi-format extraction (`.txt`, `.md`, `.docx`, `.doc`, `.pdf`, `.csv`, `.tsv`, `.json`), live geometry controls, and markup for lacunae (`□`), ink/vermilion *warichu* (`【】`/`【硃：】`), vermilion rubrication (`⟪⟫`), emendations (`〖〗`), deletions (`~~`), collation numerals (`①`–`⑳`), critical marks (`※△◎●○ˇ`), and gutter Tibetan glosses (`〔藏：〕`/`〔藏硃：〕`/`{bo:}`) in `Qomolangma Ume`.
- **9 Unified Manuscript Catalogs**: Zhang Enfu (2024, 815 pp., 21 collections, 19,974 entries), Gorbacheva &amp; Kyčanov (1963), Nishida (1977), Kyčanov (1999, `ТАНГ`/`Tang`), Hui &amp; Duan (2015), and Andrew West / BabelStone concordances (IOM Pressmarks, IOM Inventory Numbers, Tangut Titles, British Library EAP140).
- **Primary Texts (`tinbreaker/tangut-text`)**: *Leilin* (《類林》), *Sāgara-nāgarāja-paripṛcchā* (《佛為海龍王說法印經》), *Wanbingsan* (《萬病散》), three witnesses of the *Lotus Heart Sūtra* (《妙法蓮華心經》), and *Xinji Suijin Zhizhangwen* (《新集碎金置掌文》).

</details>

### 4. Automated Leipzig Glosser (`Vyutpatti-Tangut-4B v3.0` &amp; `tangut-glosser`) &amp; `Vyutpatti-Tangut-OCR`
- **Open-Source Tangut-Native Base &amp; Reasoning LLM ([`Vyutpatti-Tangut-4B v3.0`](https://github.com/LeonieGUO/vyutpatti-tangut)) + Deterministic RAG Grounding &amp; GX2024.11 `\glb` Repair (`tangutRagGrounding.ts`)**:
  - **`Vyutpatti-Tangut-4B v3.0` (Apache-2.0 · [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut))**: An open-source Tangut-native LLM pipeline built on `Qwen/Qwen3-4B` with **+6,176 atomic Unicode Tangut character tokens** (`3.975 → 1.000` tok/char, **`-74.84%`** compression). The flagship **`v3.0`** release ([`rlvr-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) &amp; [`sft-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3), trained on **NVIDIA A100-SXM4-40GB** with unfrozen `embed_tokens`) refreshes CPT with **3.35× Buddhist running text** (`49.3%` Buddhist chars, `cpt_train_loss = 0.6753`), pairs deterministic `[詞典與佛學參考卡片]` RAG grounding (Buddhist Lexicon v2.3 + Verbinator v3.2 + **803-sentence verified Buddhist parallel Few-Shot bank** + `\glb` repair in `tangutRagGrounding.ts`, integrated across all 4 Vyutpatti glossing channels) with dual-mode SFT (`10,337` open-safe examples, `sft_eval_loss = 0.2980`) and **7-verifier anti-hallucination GRPO** (`grpo_loss = 0.0017`): slashing hallucination/fabrication **`70.00% → 2.50%` (`-67.50 pts`)**, eliminating `U+1792D` catalog-ID fabrication (**`47.50% → 0.00%`**), hitting **`98.25%`** anti-hallucination (**`100%`** calibrated abstention), lifting **Buddhist Lexicon v2.3 (`52.65% → 61.63%`, `+8.98 pts`)**, **Verb Morphology (`58.53% → 61.25%`)**, and 80-item multi-genre Buddhist translation (`52.01% → 54.49%`, `0.00%` RAG fabrication).
  - **`tangut-glosser` V3/V4 (Local Apple Silicon MLX QLoRA)**: Lexicon-augmented local auto-glosser (`http://127.0.0.1:8765`, zero API tokens, automatic cloud fallback) that also pre-glossed the **38,769 dictionary examples** embedded in the web app. Enriches prompts offline with `GX2024.11` readings, Han/Li dictionary candidates, and deterministic `grammar_kb.json` user-verified overrides (**100.0%** strict alignment, **85.35%** In-Domain Seg F1, **70.75%** Tag F1, **75.54%** function-word accuracy on the full 4,371-sentence V3 refresh).
- **Standalone Clean-Room Tangut OCR Suite ([`Vyutpatti-Tangut-OCR v4.1`](https://github.com/LeonieGUO/vyutpatti-tangut-ocr) · [`Hugging Face`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)) &amp; Dual-Engine Machine Collation Workbench**:
  - **`Vyutpatti-Tangut-OCR v4.1` (MIT · ~131 MB Pure-CPU INT8 ONNX, 0.22 s cold load)**: 100% independent clean-room Tangut OCR suite combining `Vyutpatti-Line-Historical-V-v4.1` (96px Stride-4 TextBand 3-strip BiLSTM+Transformer+EMA trained with 44.9k real MTHv2 Tripitaka columns &amp; 54k real woodblock Han glyphs across all 6,176 Unicode 16.0 Tangut + 10,500 Historical Han, `0.00%` border FPR, `+25.59 pts` Vertical Tangut / `-25.25 pts` CER on strictly zero-leakage `TangutOCR-Bench`, `luo_preface` `91.53%`, `jingang` `81.57%`), `Vyutpatti-Glyph-v3.1` (Radical-Aware ConvNeXt + ArcFace + 402 IDS radicals), `Vyutpatti-Line-v3.3` (7-modality Real-PDF SVTR-CTC), `Vyutpatti-BiLM-v4` (6-layer 13.08M bidirectional masked Transformer + 5-gram, 652k leak-filtered corpus, PPL `35.07`), 3-stage cascade decoding, ±6° auto-deskew layout, Hybrid `DocVLM-7B` (`--docvlm-hybrid`), active-learning flywheel (`vyutpatti-feedback`), and standalone XeLaTeX / CASS interlinear table export.
  - **Dual-Engine Machine Collation Workbench (`雙引擎西夏文機器校勘台`, built into Gloss Studio)**: When uploading a Tangut manuscript image or PDF in Gloss Studio, Vyutpatti can run **two architecturally independent OCR engines in parallel** (`Vyutpatti-Tangut-OCR v4.1` × optional local `tangut-mixocr`) on identical unified `layout_v3` line crops, align results character-by-character via Needleman-Wunsch diff, lock consensus glyphs in green, flag disagreements in red alongside cropped line thumbnails and `Vyutpatti-BiLM-v4` Top-5 contextual suggestions, and let scholars adjudicate 4 ways (**Vyutpatti v4.1** / **tangut-mixocr** / **BiLM-v4 Top-5** / **manual edit, `□`, or delete**) before sending finalized text straight into Leipzig glossing (with optional privacy-scoped local feedback capture via `vyutpatti-feedback`).
- **Publication-Grade Typography &amp; 1-Click Exports**: Bundles unsubsetted **Tangut N4694**, **Plangothic P1 &amp; P2** (70,000+ CJK Ext B–I), **Charis SIL** (full IPA/diacritics), **Tiro Devanagari Sanskrit**, and **Qomolangma Ume**; exports 1-click to **LaTeX (`ExPex`)**, **Obsidian (`obsidian-ling-gloss`)**, **Typst (`@preview/leipzig-glossing`)**, and **Space-Aligned Plain Text (`.txt`)**.

### 5. Universal Dependencies (`Grew-match`) Syntax &amp; Typology Workbench
- **Grew-match Pattern Query Engine**: Zero-dependency CoNLL-U search supporting `pattern { ... }` / `without { ... }`, node/feature regexes, directed edges (`H -[obj|obl]-> D`), and linear precedence (`A < B` / `A << B`).
- **Dual-Sūtra Statistics &amp; Cross-Linguistic Matrix**: Compares *Lotus Sūtra* Ch. 25 vs. *Avataṃsaka Sūtra* Fasc. 77 (`UD_Tangut-MiCA`) and bundles official UD reference treebanks (**Tangut**, **Classical Chinese**, **Modern Chinese**, **Sanskrit**, **Pāli**) in a unified 8-parameter word-order typology matrix.
- **Interactive SVG Dependency Trees &amp; Round-Trip CoNLL-U**: Publication/dark modes, custom `.conllu` upload, and 1-click export to **vector `.svg`**, **2× `.png`**, **LaTeX `tikz-dependency`**, and **`.conllu`** (interoperable with ArboratorGrew &amp; ConlluEditor).

### 6. Philological Reader, Citation-Grounded Knowledge Base &amp; Cross-Platform Runtime
- **Paragraph-Aligned Reader with Live Corpus Sync**: Drag-and-drop PDF, PPT/Slide PDF, `.docx`, Markdown, and scholarly blogs with automatic page tagging, layout/table auto-optimization, inline Leipzig glossing (automatically syncing verified edits back into the Tangut Corpus and `grammar_kb.json`), and **`⌘K` global full-text search** (diacritic-insensitive IAST/Wylie &amp; Traditional↔Simplified folding).
- **Comparative Classical Tibetan &amp; Sanskrit Support (HMST)**: Built-in offline Tibetan Unicode↔EWTS Wylie &amp; Devanagari↔IAST converters, DharmaMitra pure-OCR bridge, **Appendix Phonetic → HMST Wylie auto-restoration**, and strict HMST orthography enforcement across translations, citations, and literature reviews.
- **Citation-Grounded Research Knowledge Base**: Cross-document retrieval, Q&amp;A with clickable inline paragraph citations (`[S1 §4]`), personal study notes/bookmarks hub, and chronological *Forschungsgeschichte* literature reviews.
- **Cross-Platform Runtime, Multi-Channel AI &amp; Sync**: Runs natively on **macOS, Windows 10/11, and Linux** (`node:sqlite`, zero C++ build steps), with tri-theme manuscript UI (`Obsidian` · `Ivory` · `Sepia`), instant `中文 / EN` UI &amp; target-language switching, multi-provider AI support (Gemini, local MLX, DeepSeek, Qwen, GLM, Kimi, Doubao, Ollama), and inspectable JSON/Markdown storage with **WebDAV / Cloud Run GCS sync**.

---

## Quick Start

Vyutpatti runs natively on **macOS, Windows (10/11), and Linux** with zero native C++ build steps.

### Prerequisites
- **Node.js `>= 22.13`** (LTS or Node 24+) — provides built-in `node:sqlite` + FTS5 (no C++ compiler or `node-gyp` needed).
- **Python 3** *(optional)* — only needed for local transliteration helpers, `Vyutpatti-Tangut-OCR v4.7` / Dual-Engine Collation ONNX runtime, or local MLX/dictionary scripts.

### Local Setup
```bash
git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client install
npm --prefix server install
npm run build
npm start
```

Open `http://127.0.0.1:3188` in your browser (or launch `Vyutpatti.app` / `python3 start_vyutpatti.py` on macOS). By default the local server binds strictly to `127.0.0.1` with same-origin CORS/CSRF protection; to enable multi-device LAN / Tailscale access, set `VYUTPATTI_ALLOW_LAN=1` together with `VYUTPATTI_ACCESS_PASSWORD`.

<details>
<summary>Cross-platform notes, auto-downloaded dictionary pack &amp; Cloud Run deployment</summary>

- **PDF &amp; Word Import**: Zero-token local PDF page extraction uses pure-JS `unpdf` on Windows/Linux (and macOS PDFKit + `unpdf` fallback on macOS). `.docx` files with footnotes and endnotes are parsed natively via `mammoth`.
- **Included Starter Data &amp; Dictionary Pack**: First launch seeds Zhouyang Ma (*JAOS* 145.1, 2025, [OEAW Open Access PDF](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf)), Tatsuo Nishida's *The Story of Tangut Script* (local reader only), *Suijin* &amp; *Ezang 15* vertical editions, `tinbreaker/tangut-text` (1,814 entries), and the *Juyongguan* 4-language corpus (177 verified entries + 264 parallels), and auto-downloads the dictionary pack from [`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) into `~/.vyutpatti-dictionaries/`. Use `npm run download-dicts -- --text-only` for the 38 MB text-only pack, or set `VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD=1` to skip auto-download.
- **Cloud Run Deployment**: See [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md) for containerized deployment with access-password protection and GCS persistence.

</details>

---

## Project Structure

<details>
<summary>Expand directory tree (<code>docs/</code>, <code>client/</code>, <code>server/</code>, <code>scripts/</code>)</summary>

```text
vyutpatti/
├── start_vyutpatti.py          # Cross-platform launcher & local setup helper
├── package.json                # Root workspace scripts (build, start, download-dicts, test)
├── MODEL_CARD.md               # Tangut Leipzig Glosser V3 benchmarks, specs & data governance
├── THIRD_PARTY_LICENSES.md     # Third-party treebank, font, WASM & dictionary attributions
├── CLOUD_DEPLOY.md             # Docker / Google Cloud Run + GCS deployment guide
├── Dockerfile                  # Production multi-stage container build
├── shared/                     # Canonical shared TypeScript core (Tangut-Dhvani phonology, prosody & CHIMERA DSP) compiled to client/ & docs/
├── docs/                       # Zero-install GitHub Pages static web app (leonieguo.github.io/vyutpatti)
│   ├── index.html & app.js     # Online Lexicon, IME, Converter, Vertical Classics, Juyongguan, tinbreaker & 9-Catalog Search
│   ├── mkpoli-tools.js         # Browser Handwriting Lookup (v2), Wenhai Fanqie Chains & Tangut Rhyme Chart
│   ├── tangut-synth.js         # Auto-built from shared/tangutSynthCore.ts (Tangut-Dhvani GX2024.11 / GHC + Gong 2025 tones)
│   ├── wasm/                   # Bundled CHIMERA WASM physical vocal-tract synth (MIT)
│   ├── fonts/                  # Bundled Tangut N4694, Plangothic P1/P2 (CJK Ext B–I), Charis SIL & Tibetan fonts
│   └── webdata/                # Single source of truth for webdata, dict/pregloss shards, project_stats.json, Cangjie, Wenhai & 9-catalog index
├── client/                     # React + TypeScript + Vite philological workbench UI
│   ├── public/                 # Bundled fonts, CHIMERA WASM, ancient-books & manuscript backdrop (webdata served/copied from docs/webdata)
│   └── src/                    # Reader, ⌘K Search, Gloss Studio, Corpus (+Typesetter), Lexicon (components/lexicon/*), IME, UD Tree
├── server/                     # Node.js 22+ Express API & zero-dependency node:sqlite + FTS5 engine
│   ├── src/                    # Security guards, modular domain routers (routes/*.ts), corpus store, AncientBookService, IME, Gloss/KB, OCR, VoxFigura & WebDAV
│   ├── philology/              # Offline translit/OCR bridges, starter-data, UD treebanks & Cangjie/Four-Corner IME tables
│   └── tests/                  # Automated regression & security test suite (72 tests)
└── scripts/                    # Stats & bundle sync (`sync_project_stats.mjs`, `build_shared_docs_bundles.mjs`), shape generator, dict downloader & catalog builders
```

</details>

---

## Training &amp; Benchmarks

### 1. Vyutpatti Tangut Handwriting Templates (`v2` · 64×64 Inverse-NLN + Zhang-Suen)
Rebuilt from scratch via `scripts/build_vyutpatti_tangut_shapes.m` (macOS CoreText 128×128 supersampling → 64×64 backward-mapped Yamada Nonlinear Density Normalization → Zhang-Suen medial-axis skeletonization &amp; hybrid contours across `Tangut N4694` and `Noto Serif Tangut`), eliminating the horizontal blank-row artifacts of 32×32 forward warping:

| Cross-Font Noisy Handwriting Benchmark (Held-Out *Tangut Yinchuan*, `N = 80`) | Top-1 | Top-5 | Top-10 |
| --- | ---: | ---: | ---: |
| Legacy 32×32 forward-warped templates (3 held-out faces) | 26.3% | 53.8% | 68.8% |
| **Vyutpatti `v2` Inverse-NLN + Zhang-Suen (4 faces + RRF)** | **50.0%** | **81.3%** | **93.8%** |

### 2. Clean-Room Tangut OCR Suite (`Vyutpatti-Tangut-OCR v4.0`) &amp; Flagship `DocVLM-7B-v3`
Standalone MIT-licensed repository: **[github.com/LeonieGUO/vyutpatti-tangut-ocr](https://github.com/LeonieGUO/vyutpatti-tangut-ocr)** · **Pure-CPU INT8 ONNX (~131 MB, 0.24 s cold load)**: **[XiajieGuo/vyutpatti-tangut-ocr](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)** · **Whole-Page GPU DocVLM-7B**: **[XiajieGuo/vyutpatti-tangut-docvlm-7b-v3](https://huggingface.co/XiajieGuo/vyutpatti-tangut-docvlm-7b-v3)**. Trained 100% from scratch with zero third-party Tangut OCR dependencies — upgraded in **v4.0** with a dedicated 96 px vertical historical branch (`Line-Historical-V-v4`), 3-stage cascade decoding, 6-layer `BiLM-v4` (PPL `35.07`), ±6° auto-deskew layout, Hybrid `DocVLM-7B` (`--docvlm-hybrid`), and active-learning flywheel (`vyutpatti-feedback`) — and integrated into Vyutpatti Gloss Studio &amp; Plate Collation Workbench alongside an optional **Dual-Engine Machine Collation Workbench** (`Vyutpatti v4.0 × tangut-mixocr`):

| Clean-Room Component / Benchmark | Spec / Holdout Split | Result |
| --- | --- | ---: |
| **`Vyutpatti-Line-Historical-V-v4`** (48.7 MB INT8 ONNX, 96 px 3-strip BiLSTM+Transformer) | Strictly Zero-Leakage `FlagRain/TangutOCR-Bench` (6,176 Tangut + 10,500 Han) | **`59.24%` Vertical Macro (+16.85 pts)** · **`0.00%` Border FPR** · **`100.0%` `zzz_typeset`** |
| **`Vyutpatti-Glyph-v3.1`** (28.3 MB INT8 ONNX, 6,176 Tangut + 402 IDS) | Printed / Woodblock · Unseen Cursive · Blind `Tang. 5116` (raw CPU) | **99.2–100.0%** · **53.52% / 67.61%** · **51.77% Top-1 / 86.20% Top-24** |
| **`Vyutpatti-Line-v3.3`** (19.5 MB INT8 ONNX, 7-modality Real-PDF SVTR-CTC) | Academic Real-PDFs &amp; Border-Robust Negative Rejection (8–32 ms CPU) | **0.00% Rhyme / 0.06% IAST / 1.08% IPA CER** · **0.42% Neg FPR** |
| **`Vyutpatti-BiLM-v4`** (26.9 MB CPU: 6L 13.08M INT8 + 5-gram, 652k leak-filtered corpus) | Validation Perplexity &amp; Native Lacuna (`□`) Restoration | **PPL `35.07`** (down from `40.18`) · **3-Stage Cascade + 2-pass Cloze** |
| **`Vyutpatti-Tangut-DocVLM-7B-v3`** (`Qwen2.5-VL-7B` ViT+LLM LoRA `r=64` + `--docvlm-hybrid`) | Held-Out Degraded Academic PDFs (36 pages, 6 layouts) | **6.07% Overall CER** (`1.97%` CASS4 · `1.32%` Dhāraṇī3 · `0.86%` IPA/IAST) |
| **Dual-Engine Machine Collation &amp; Flywheel** (`GlossStudioView` + `vyutpatti-feedback`) | Unified `layout_v3` (±6° auto-deskew) + Needleman-Wunsch + `BiLM-v4` Top-5 | **4-way adjudication + XeLaTeX export + privacy-scoped flywheel** |

### 3. Open-Source Tangut-Native Base &amp; Reasoning LLM (`Vyutpatti-Tangut-4B v3.0` · [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut))
Standalone Apache-2.0 repository: **[github.com/LeonieGUO/vyutpatti-tangut](https://github.com/LeonieGUO/vyutpatti-tangut)** (RAG grounding engine, open-licensed datasets, A100 Colab notebooks, and evaluation reports) · **Hugging Face Flagship Weights** ([Collection](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f)): [`rlvr-v3` (Flagship)](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) · [`sft-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3) · [`rlvr-v2`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v2) · [`base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base). Built on `Qwen/Qwen3-4B` with **+6,176 atomic Unicode Tangut tokens** (`-74.84%` compression) using strictly public-domain historical texts and CC BY-SA 4.0 datasets (`UD_Tangut-MiCA`, `FlagRain/Tangut-dictionary v1.0.0`, `semakosa` `GX2024.11`). **`v3.0`** refreshes CPT (`unfreeze_embed=True`, `49.3%` Buddhist chars, `cpt_train_loss = 0.6753`) + dual-mode RAG/zero-shot SFT (`10,337` train / `327` valid, `sft_eval_loss = 0.2980`) + **7-verifier anti-hallucination GRPO** (`grpo_loss = 0.0017`), paired with deterministic `[詞典與佛學參考卡片]` RAG grounding &amp; `GX2024.11` `\glb` repair in Vyutpatti (`server/src/tangutRagGrounding.ts`):

| Evaluation Benchmark (`v3_0_summary.json` · NVIDIA A100-40GB) | `rlvr-v2` (v2.0) | **`sft-v3` (v3.0 SFT)** | **`rlvr-v3` (v3.0 Flagship)** |
| --- | ---: | ---: | ---: |
| **40-Item Anti-Hallucination Score ↑** | 25.13% | 96.50% | **98.25% (+73.12 pts)** |
| **Hallucination / Fabrication Rate ↓** | 70.00% | 5.00% | **2.50% (-67.50 pts)** |
| **Fake `U+1792D` Catalog-ID Rate ↓ / Calibrated Abstention ↑** | 47.50% / 0.00% | **0.00% / 100.0%** | **0.00% / 100.0%** |
| **80-Item Multi-Genre Buddhist Running-Text (Zero-Shot)** | 52.01% | **54.49% (+2.48)** | 54.11% (`0.00%` RAG fabrication) |
| **Held-Out Buddhist Lexicon v2.3 (60) &amp; Verb Morphology v3.2 (40)** | 52.65% / 58.53% (`55.59%`) | **61.63% / 61.25% (`61.44%`, +5.85)** | 61.28% / **61.25%** (`61.27%`) |

<details>
<summary>Local &amp; CLI commands: <code>Vyutpatti-Tangut-4B v3.0</code>, <code>tangut-glosser</code> V3/V4 (MLX QLoRA) &amp; <code>Vyutpatti-Tangut-OCR v4.7</code> / Dual-Engine Collation</summary>

**Local `tangut-glosser` V3/V4 (Apple Silicon MLX, ~20 min swap-free on 16 GB M4):**
```bash
python3 -m venv .venv-mlx && .venv-mlx/bin/pip install mlx mlx-lm
bash scripts/run_pipeline.sh
.venv-mlx/bin/python -m tangut_glosser.train_mlx --config configs/mlx_lora_m4_v3.yaml
.venv-mlx/bin/python -m tangut_glosser.serve_api --port 8765
```
Full V3/V4 cross-genre monograph benchmarks, data quarantine rules, and model specs are documented in [MODEL_CARD.md](MODEL_CARD.md).

**Clean-Room `Vyutpatti-Tangut-OCR v4.0` &amp; Dual-Engine Machine Collation (Pure CPU / Optional Hybrid `DocVLM-7B`):**
```bash
pip install vyutpatti-tangut-ocr
vyutpatti-ocr-download                                        # ~131 MB INT8 ONNX -> ~/.vyutpatti-ocr/
vyutpatti-ocr folio.png --mode page --out folio.json          # 3-stage cascade, ±6° auto-deskew & lacuna □ restore
vyutpatti-table-ocr --pdf monograph.pdf --format gloss        # Bordered / three-line / borderless CASS tables & XeLaTeX
# Dual-Engine Machine Collation API (Vyutpatti v4.0 x optional local tangut-mixocr):
curl -F "file=@folio.png" -F "mode=dual" http://127.0.0.1:3188/api/gloss/ocr-collate
```

</details>

---

## Acknowledgments

The continuous refinement of Vyutpatti owes a deep debt of gratitude to the open philological resources, digital humanities platforms, linguistic corpora, and font infrastructures created by the academic and open-source communities:

- **My Teacher, Prof. Dorji Wangchuk (Universität Hamburg)**: For the *Hamburg Manual of Style for Tibetology (HMST)*, which serves as Vyutpatti's living reference for transliteration, citations, and academic formatting.
- **My Teacher, Prof. Zhouyang Ma (馬洲洋), &amp; Colleagues in the Tangut Language Course**: Warmest gratitude to my Tangut teacher, Prof. Zhouyang Ma—who has taught me Tangut since 2023, and whose open-access study *“Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources”* (*JAOS* 145.1, 2025) also serves as Vyutpatti's bundled sample reading paper—as well as to the teachers and classmates with whom I have studied Tangut over the past three years, who gave me the inspiration and motivation to build this application.
- **Dr. Sun Yida (孫禕達博士)**: Grateful thanks to Dr. Sun Yida for contributing primary textual materials to Vyutpatti's test corpus.
- **Yang Haoxing (楊昊興, PhD Candidate, Renmin University of China)**: Grateful thanks to Yang Haoxing for insightful methodological advice on Tangut corpus construction (including the three-tier corpus verifiability hierarchy) and Leipzig interlinear glossing.
- **Andrew West (魏安老師 / BabelStone, [babelstone.co.uk/Tangut/Wenhai.html](https://www.babelstone.co.uk/Tangut/Wenhai.html) · [CursiveTangut.html](https://www.babelstone.co.uk/Tangut/CursiveTangut.html) · [CursiveExamples.html](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) · [IOM_Pressmarks.html](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html))**: Warmest gratitude to Andrew West—on 22 June 2024 I had the privilege of corresponding with him by email regarding numerous details of Tangut numismatics/coins, and he has always generously shared his knowledge and materials with me, alongside his foundational Unicode Tangut / N4694 work, BabelStone Tangut fonts, the open [*Wenhai* (《文海》) Lookup &amp; Rhyme Index](https://www.babelstone.co.uk/Tangut/Wenhai.html) (based on Shi Jinbo, Bai Bin &amp; Huang Zhenhua's *Wenhai Yanjiu*, 1983), his open **Tangut Manuscript Catalog Concordances** ([`1999_Catalog.html`](https://www.babelstone.co.uk/Tangut/1999_Catalog.html), [`IOM_Pressmarks.html`](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html), [`IOM_Inv_Nos.html`](https://www.babelstone.co.uk/Tangut/IOM_Inv_Nos.html), [`TangutTitles.html`](https://www.babelstone.co.uk/Tangut/TangutTitles.html), and [`EAP140.html`](https://www.babelstone.co.uk/Tangut/EAP140.html)), and the curated **Cursive Tangut** reference collections ([`CursiveTangut.html`](https://www.babelstone.co.uk/Tangut/CursiveTangut.html) &amp; [`CursiveExamples.html`](https://www.babelstone.co.uk/Tangut/CursiveExamples.html), incorporating Arakawa Shintaro &amp; Ono Hiroko 2016, Kolokolov &amp; Kyčanov 1966, and Baisigou Square Pagoda manuscripts) powering Vyutpatti's local cursive Tangut OCR adapter.
- **Yan Shi (嚴實老師 / polyhedron, [ngiam.cn/tangut/tangut_phone20260416.html](https://www.ngiam.cn/tangut/tangut_phone20260416.html))**: Warmest gratitude to **Yan Shi (polyhedron)** for his open Tangut phonology website and ongoing *Tangut Pinyin and Phonological Reconstruction* project (*党項語拼音和擬音說明*, 2026.04.16 release &amp; 2026.11.12 update distinguishing level-tone *a/b* classes)—generously sharing the clean character-level IPA and pinyin tables (5,694 characters), rhyme tables, *Tongyin* / *Wenhai* collations, and rime charts that now power Vyutpatti's seven-scholar **Phonology Quick Guide** card and `<poly-pinyin>` lookup across both the online web app and desktop/cloud editions.
- **`Abinius/Tangut` — *Tangut Dictionary · 番漢合時掌中珠* ([voue.cn](https://voue.cn) · [github.com/Abinius/Tangut](https://github.com/Abinius/Tangut))**: Warmest gratitude to **Abin Cheung (張斌 / voue.cn)** for sharing the 75-field Tangut philological dataset under free non-commercial academic terms (`Copyright (c) 2026 Abin Cheung / voue.cn`)—contributing six-scholar phonological reconstructions (Kychanov 2006, Miyake 2019, Nishida 1966, Sofronov 1968 alongside GX &amp; GHC), cross-dictionary concordance IDs (`Kxxxx`, `Sxxxx`, Nishida 1966), New/Old *Tongyin* (《同音》) homophone groupings, *Wenhai Baoyun* (《文海寶韻》) &amp; *Hebian* (《合編》) fanqie references, syllable structural breakdowns, IDS/component/Cangjie/N4522 stroke codes, four-system radical mappings, and 251 supplementary Tangut compounds across both Vyutpatti's online web app and local desktop lexicon.
- **`C27Ezx/TangutTranslator` ([github.com/C27Ezx/TangutTranslator](https://github.com/C27Ezx/TangutTranslator)) &amp; Alan Downes ([tangut.info](https://tangut.info/))**: Sincere thanks to **C27Ezx (`SomeArchUser`)** for open-sourcing `TangutTranslator` (MIT License) and to **Alan Downes** for the underlying `tangut.info` lexicon, contributing structured English translations, short keywords, parts of speech (`N`, `V`, `ADJ`, `ADV`, `T`, etc.), and phonetic classes for 5,979 Tangut characters across Vyutpatti's online and local lexicons and IME.
- **`Hulenkius/rime_tangutcjkk` ([github.com/Hulenkius/rime_tangutcjkk](https://github.com/Hulenkius/rime_tangutcjkk)) &amp; KAWASAKI Keigo (河崎啓剛)**: Warmest thanks to **KAWASAKI Keigo** (2016 *A suggestion for encoding Tangut glyphs*), **hulenkius**, and **Xiaoxuan You** for developing and maintaining the Tangut Cangjie (西夏文倉頡) RIME code table (11,792 code-to-glyph mappings covering 6,175 Tangut ideographs and 768 Unicode Tangut Components via `p`-prefix entry), which powers Vyutpatti's Tangut Cangjie IME across both the local desktop app and the online web app.
- **Gu-Jin Wenzi Jicheng (古今文字集成, [ccamc.org](http://ccamc.org)) &amp; Jerry You (`tangut_xhzd`)**: For foundational digital lexical indexing, Tangut glyph-to-reconstruction references, and the 6,090-entry Four-Corner and *Xia-Han Zidian* serial input tables (`tangutUnicode2023` / `tangut_xhzd`).
- **Tangut Script Annotation Tool ([tinbreaker.github.io/Tangut-Script-Annotation-Tool](https://tinbreaker.github.io/Tangut-Script-Annotation-Tool/)) &amp; `tinbreaker/tangut-text` ([github.com/tinbreaker/tangut-text](https://github.com/tinbreaker/tangut-text))**: Warmest gratitude to **tinbreaker** for open Tangut textual annotation workflows, lexicographical reference resources, and the open-source Tangut primary-text corpus (`tinbreaker/tangut-text`)—bringing together *Leilin* (《類林》, derived from Guillaume Jacques's *Leilin database* aligned to *Russian Khara-Khoto Vol. 11*), *Sāgara-nāgarāja-paripṛcchā* (《佛為海龍王說法印經》, T599, via BabelStone), *Wanbingsan* (《萬病散》, via BabelStone), three witnesses of the *Lotus Heart Sūtra* (《妙法蓮華心經》, edited by Sun Bojun), and *Xinji Suijin Zhizhangwen* (《新集碎金置掌文》, consulting Odaka Yūji, Nie Hongyin &amp; Shi Jinbo)—now integrated into Vyutpatti's searchable Tangut corpus.
- **`patrick-llgc/Learning-Tangut` ([github.com/patrick-llgc/Learning-Tangut](https://github.com/patrick-llgc/Learning-Tangut))**: Grateful thanks to **patrick-llgc** for compiling and sharing the Chinese translation of Dr. Tatsuo Nishida's (西田龍雄, 1989) classic introduction *The Story of Tangut Script* (《西夏文字の話》), included in Vyutpatti's Text Reader.
- **Universal Dependencies — `UD_Tangut-MiCA` ([github.com/UniversalDependencies/UD_Tangut-MiCA](https://github.com/UniversalDependencies/UD_Tangut-MiCA)) &amp; Comparative UD Treebanks (`UD_Classical_Chinese-Kyoto`, `UD_Chinese-GSD`, `UD_Sanskrit-UFAL`, `UD_Pali-PaliCanon`)**: For the annotated Tangut CoNLL-U dependency treebank and official Sino-Tibetan and Indic reference treebanks.
- **Grew / ArboratorGrew &amp; ConlluEditor Ecosystem ([grew.fr](https://grew.fr), [arborator.grew.fr](https://arborator.grew.fr))**: For CoNLL-U pattern-matching query conventions and collaborative dependency-tree annotation standards.
- **`semakosa/tangut-tools` ([github.com/semakosa/tangut-tools](https://github.com/semakosa/tangut-tools))**: Developed by Xun Gong (University of Vienna) and collaborators, providing the `tgtortho` library and `GX2024.11` phonological dataset.
- **DharmaMitra ([dharmamitra.org](https://dharmamitra.org))**: For high-accuracy OCR infrastructure for Sanskrit and Classical Tibetan philological materials.
- **FlagRain Tangut OCR &amp; Companion Dictionary (`FlagRain/tangut-mixocr`, [github.com/FlagRain/tangut-mixocr](https://github.com/FlagRain/tangut-mixocr) · [ocr.flagrain.cn](https://ocr.flagrain.cn) · [`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary))**: For the open-source mixed Tangut–Chinese ONNX line-level OCR engine (`mixocr-v4.9`), proofreading web platform, and our co-maintained **[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)** repository (where Vyutpatti's author is also a collaborator and dictionary data updates are kept in sync across both projects).
- **Tangut Converter V1.5 Contributors**: For compiling and maintaining the cross-encoding mapping tables bridging Jing Yongshi (`JYS`), Taiwan `tangut`, Taiwan XMXH, Li Fanwen *Xia-Han Zidian* indices (`L08`), and Unicode Tangut.
- **`mkpoli/tangut-input` ([github.com/mkpoli/tangut-input](https://github.com/mkpoli/tangut-input) · [tangut.mkpo.li](https://tangut.mkpo.li/))**: Warmest thanks to **mkpoli** for creating and open-sourcing `tangut-input` (MIT License), whose Tangut Cangjie interactive dead-key keyboard and 1-edit fuzzy lookup design ([`tangut.mkpo.li/cangjie`](https://tangut.mkpo.li/cangjie)), *Digital Wenhai* fanqie chain explorer ([`tangut.mkpo.li/chains`](https://tangut.mkpo.li/chains), built on Mathieu Beaudouin's *The Digital Wenhai* 2026, CC BY 4.0), Tangut Rhyme Chart &amp; Fanqie Upper×Lower spelling grid ([`tangut.mkpo.li/chart`](https://tangut.mkpo.li/chart), incorporating Gong Hwang-cherng, Li Fanwen, Guo Shuyuan &amp; Sun Bojun), and client-side Chamfer/direction-field handwriting matcher architecture ([`tangut.mkpo.li/draw`](https://tangut.mkpo.li/draw), upon which Vyutpatti built its Web Worker RRF engine and 64×64 Inverse-NLN + Zhang-Suen templates) enrich Vyutpatti across both desktop and online editions.
- **CHIMERA Vocal Synth ([jamesondh/chimera-vocal-synth](https://github.com/jamesondh/chimera-vocal-synth))**: MIT-licensed Rust/WebAssembly physical vocal-tract synthesizer powering Vyutpatti's zero-token browser-native Tangut reconstructed pronunciation (`GX2024.11` with Gong Xun 2025 tone prosody &amp; `GHC`), also open-sourced standalone as **[`Tangut-Dhvani`](https://github.com/LeonieGUO/tangut-dhvani)**.
- **VoxFigura ([Nephelium/VoxFigura](https://github.com/Nephelium/VoxFigura))**: GPL-3.0-or-later physical vocal-tract &amp; neural vocoder workbench supported purely as an **optional external local HTTP sidecar bridge** in Vyutpatti's desktop edition (zero VoxFigura source code or model weights are bundled or redistributed).
- **Tangut Phonology, Lexicography &amp; Unicode Font Pioneers**: **Gong Xun** ([`semakosa/tangut-pronunciation-db`](https://github.com/semakosa/tangut-pronunciation-db), `GX2024.11` &amp; *Tone values of Tangut* 2025), **Hwang-cherng Gong** (GHC reconstructions), **Li Fanwen** (*Xia-Han Zidian* numbering), **Andrew West** (**BabelStone Tangut**, Unicode Tangut encoding / N4694, and the open [*Wenhai* (《文海》) Lookup &amp; Rhyme Index](https://www.babelstone.co.uk/Tangut/Wenhai.html) based on Shi Jinbo, Bai Bin &amp; Huang Zhenhua's *Wenhai Yanjiu* 1983), and the **Tangut Unicode / Mojikyo** research community.
- **Central Academy of Fine Arts (CAFA) Library Self-Built Digital Resources ([`dlib.cafa.edu.cn/viewer/5216`](http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=))**: For open-access preservation and online display of the high-resolution rubbing of the *Hexaglot Inscriptions on the East Wall of the Cloud Platform at Juyongguan*.
- **Zhang Enfu (張恩輔) &amp; International Tangut Manuscript Catalog Compilers**: Warmest thanks to **Zhang Enfu** for compiling the 815-page [*General Catalog of Extant Tangut and Khara-Khoto Manuscripts* (2024 Edition)](https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_), alongside the foundational manuscript catalogs integrated into Vyutpatti's unified **Extant Tangut Manuscript Search**—**Z. I. Gorbacheva &amp; E. I. Kyčanov (1963)** *Тангутские рукописи и ксилографы*, **Tatsuo Nishida (1977)** *Catalogue of Tangut Buddhist Sūtras*, **E. I. Kyčanov (1999)** *Catalogue of Tangut Buddhist Texts*, **Hui Fuping &amp; Duan Yuquan (2015)** *Annotated Catalogue of Tangut Manuscripts*, and **Andrew West (BabelStone)** IOM &amp; British Library EAP140 concordances.
- **`vRain` ([github.com/shanleiguang/vRain](https://github.com/shanleiguang/vRain))**: Warmest gratitude to **shanleiguang** (兀雨書屋) for creating and open-sourcing **vRain** (MIT License), whose two-level classical Chinese woodblock layout design (canvas/paper geometry + book/typography parameters) and inline markup conventions directly inspired Vyutpatti's local interactive Tangut Ancient Book Vertical Typesetter &amp; Live Layout Studio.
- **SIL International, Google Noto &amp; Tiro Typeworks**: For the open-licensed **Noto Serif Tangut**, **Charis SIL**, **Gentium Plus**, and **Tiro Devanagari Sanskrit** typefaces.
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

## License

MIT License. See [LICENSE](LICENSE) for Vyutpatti's source code, and [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for bundled linguistic treebanks, fonts, and third-party data attributions.

---

<div align="center">
  <p><a href="#overview">↑ Back to English</a></p>
</div>

## 概述

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

**Vyutpatti** 是一套以**西夏語文學、詞典學、存世文獻編目與西夏佛教研究**為核心的開源數位語文學工作台，整合免安裝線上西夏工具套件與本機學術閱讀器、自動化萊比錫逐詞標註，以及**可溯源跨文獻研究知識庫**。

其閱讀、轉寫與比較標註管線亦兼支援**古典藏語**與**梵語**平行文獻對讀，並嚴格遵循多傑旺秋（Dorji Wangchuk）教授所編《漢堡藏學體例手冊》（*Hamburg Manual of Style for Tibetology, HMST*，2026 年 11 月 3 日版，漢堡大學）。

<details>
<summary><strong>目錄（繁體中文）</strong></summary>

- [免安裝線上版（六大模組速覽）](#免安裝線上版)
- [核心功能模組](#核心功能模組)
  - [1. 西夏辭書、《西夏語佛教詞彙庫》、Verbinator 動詞檢索、手寫查詞與擬音](#1-西夏辭書西夏語佛教詞彙庫verbinator-動詞檢索手寫查詞與擬音)
  - [2. 線上 Unicode 西夏文輸入法與舊字體轉碼器](#2-線上-unicode-西夏文輸入法與舊字體轉碼器)
  - [3. 西夏語語料庫、古籍豎排、圖版對校與存世西夏文獻檢索](#3-西夏語語料庫古籍豎排圖版對校與存世西夏文獻檢索)
  - [4. 西夏語自動萊比錫標註模型（`Vyutpatti-Tangut-4B v3.0` 與 `tangut-glosser`）與 `Vyutpatti-Tangut-OCR`](#4-西夏語自動萊比錫標註模型vyutpatti-tangut-4b-v30-與-tangut-glosser與-vyutpatti-tangut-ocr)
  - [5. Universal Dependencies 依存句法與類型學工作台](#5-universal-dependencies-依存句法與類型學工作台)
  - [6. 文本閱讀器、可溯源知識庫與跨平台運行環境](#6-文本閱讀器可溯源知識庫與跨平台運行環境)
- [快速開始](#快速開始)
- [專案結構](#專案結構)
- [模型訓練與評測](#模型訓練與評測)
- [致謝](#致謝)
- [後記](#後記)
- [聯絡方式](#聯絡方式) 與 [授權協議](#授權協議)

</details>

---

## 免安裝線上版

無需安裝或 API Key，開啟 **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)** 即可零 Token 體驗六大西夏語文學模組：

| 線上模組 | 核心亮點 | 直達入口 |
| --- | --- | --- |
| **西夏語字詞檢索（辭書・佛教・動詞）** | **32,707 條統合檢索**：韓小忙（25,209）＋李範文（4,505）＋**《西夏語佛教詞彙庫》（2,162）**＋**西夏語動詞檢索 Verbinator（831 動詞）**、38,769 條 V4 MLX 預標註例句、5,979 字英文釋義、**七家擬音**（含嚴實 polyhedron 2026）、《文海》3,070 條刻本影印、自研手寫查詞、反切鏈、西夏韻圖與 `Tangut-Dhvani`（CHIMERA v2＋母帶人聲潤飾）擬音朗讀 | [開啟 `#lexicon`](https://leonieguo.github.io/vyutpatti/#lexicon) |
| **線上西夏輸入法** | 智慧自動優先：河崎啓剛西夏倉頡（11,792 碼＋26 鍵動態死鍵字根盤＋768 部件）、四角號碼、夏漢序號、GX/GHC 擬音與中英詞義反查 | [開啟 `#ime`](https://leonieguo.github.io/vyutpatti/#ime) |
| **字體轉碼器 `V1.5.1`** | 景永時（`XXZT`）、台灣 `tangut`、XMXH PUA、`L08-xxxx` 與 Unicode 西夏文雙向無損互轉（支援保留版面之 `.docx` 與 PDF／純文字） | [開啟 `#converter`](https://leonieguo.github.io/vyutpatti/#converter) |
| **語料庫、自動標註與古籍豎排**（展示測試頁） | 六卡直達語料書架：收錄 V4 與現代漢語標註之**《類林》（卷二至卷十，217 葉、2,985 條）**、《碎金》（12 葉）與《俄藏15》（7 葉）傳統筒子頁豎排、〈居庸關雲台東壁〉四語平行對勘＋中央美院高清拓片，及 `tinbreaker/tangut-text` 1,814 條原典語料，搭配 **`Vyutpatti-Tangut-4B v3.0`** | [開啟 `#corpus`](https://leonieguo.github.io/vyutpatti/#corpus) |
| **存世西夏文獻檢索** | 統合 9 大中外編目共 27,058 條館藏記錄（張恩輔 2024、戈爾巴切娃—克恰諾夫、西田、克恰諾夫、惠—段及 BabelStone IOM / BL EAP140），支援西里爾↔拉丁自動互通 | [開啟 `#catalog`](https://leonieguo.github.io/vyutpatti/#catalog) |
| **文本閱讀器示範頁**（展示測試頁） | 收錄馬洲洋（*JAOS* 2025）開放取用論文全文 171 段雙語、94 條同步腳註、38 處段內萊比錫標註、`Vyutpatti-Tangut-OCR` 介紹與 `Tangut-Dhvani` 擬音發音 | [開啟 `#reader`](https://leonieguo.github.io/vyutpatti/#reader) |

> **本機完整版**：依下方指引安裝本機版，即可解鎖離線 SQLite + FTS5 檢索、5,602 頁辭書原書掃描頁、**「圖版對校」寫本／刻本對勘工作台（`#collation`）**、**自訂西夏古籍豎排印坊（參考 `vRain`）**、查詞介面內的個人語法知識庫與全語料庫對齊例句、閱讀器內讀西田龍雄《西夏文字の話》、自行匯入 PDF／Word／PPT、詞典例句原地編修入庫、**可溯源跨文獻知識庫**、UD 句法工作台、本機 **`Vyutpatti-Tangut-OCR v4.0` 與雙引擎機器校勘台**，以及 `tangut-glosser` 微調。

---

## 核心功能模組

### 1. 西夏辭書、《西夏語佛教詞彙庫》、Verbinator 動詞檢索、手寫查詞與擬音
- **統合西夏字詞檢索（`32,707` 條）與條目導航**：整合韓小忙《西夏文詞典》（25,209 條）、李範文《簡明夏漢字典》（4,505 條）、**《西夏語佛教詞彙庫》（2,162 條）**與**西夏語動詞檢索 Verbinator（831 條）**，附 **38,769 條 V4 MLX 預標註萊比錫例句**、吸頂側邊「條目導航」大綱（直達音韻快速導覽、Verbinator、佛教詞彙庫及韓／李條目）、本機 5,602 頁原書掃描頁點擊對照，以及詞典卡片內一鍵編修與審定。
- **協作同步西夏詞典專案（[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)）**：Vyutpatti 作者亦為 **[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)**（`v1.0.0`，CC BY-SA 4.0）詞典項目的協作者，兩個專案的西夏文詞典數據將保持雙向同步更新維護。
- **《西夏語佛教詞彙庫》（`v2.4.0` · 2,162 條）**：專為彌補現行出版西夏辭書偏重世俗文獻、佛教複合詞收錄不足而編製，涵蓋**九大學術分類**（密教 338、中觀 122、因明量論 192、唯識法相 44、戒律 47、禪定 28、基本名相 247、經論 80、佛典常用詞 1,064），附 **1,644 條藏文 Wylie** 與 **764 條梵文 IAST** 對譯、`GX`/`GHC` 擬音及**漢藏譯風對照**（37 組漢藏對譯標竿、1,174 條藏式意譯詞、136 條漢式音譯詞），並經嚴格西夏語附著語素邊界稽核（排除 `𗫂 =TOP`、`𗗙`、`𘂤`、`𘋩`、`𗳒`、`𗑠`、`𗖌`、`𘃞` 等跨界錯切）。
- **西夏語動詞檢索 Verbinator（831 動詞多維剖析）**：參考《藏語動詞詞典》（*A Tibetan Verb Lexicon*）架構，涵蓋 **222 條深度精校動詞**、**67 組 A／B 詞幹交替**（I–V 類、清濁交替、緊元音交替）、**意願性**（自主 366／非自主 163／兼具 300）、**及物性與配價**（及物 249／雙及物 64／不及物 445／兼具 53／助動詞 18）、**474 條趨向前綴搭配**（含 210 條六類趨向靈活性標註）、**14 槽位動詞形態模板**、**8 類句法格框**與 **315 條藏語動詞平行對照**，支援獨立分頁多維篩選與綜合查詞即時展示。
- **七家擬音、英文釋義與多維探索模式**：整合 5,979 字結構化英文釋義（`C27Ezx/TangutTranslator`）、**七大名家擬音**（GX、**嚴實 polyhedron 2026**、GHC、克恰諾夫、三宅、西田、索弗羅諾夫）、《同音》同音組、《文海》3,070 條刻本影印、《數位文海》反切鏈、西夏韻圖、742 方位構件與形近字對比。
- **Vyutpatti 自研西夏手寫查詞（`v2`）**：採用自研 **64×64 逆向非線性密度歸一化（Inverse-NLN）＋ Zhang-Suen 中軸骨架雙字體四模態模板**、Web Worker 異步運算＋RRF 融合排名、IndexedDB 快取、專為黑水城殘片設計的**殘字／局部描摹模式**、臨摹底圖（`⌘V`／拖放）、懸停金色殘影比對與連續組詞暫存列。
- **雙引擎西夏語擬音發音（[`Tangut-Dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · `CHIMERA WASM v2` ＋ 本機可選 `VoxFigura` 橋接）**：純瀏覽器零 Token 物理聲道建模，100% 覆蓋 5,878 字 `GX2024.11` 與 `GHC` 音節，支援**龔勳（2025）**單字調與「首平最高」多音節調型、12 維聲源自然度調校與純 DSP 母帶人聲潤飾（並已獨立開源於 [`LeonieGUO/tangut-dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · [獨立線上試聽頁](https://leonieguo.github.io/tangut-dhvani/)）。本機完整版另提供零授權耦合之 [**VoxFigura**](https://github.com/Nephelium/VoxFigura) 本機 HTTP 外部橋接（`IPA2Tract-Lite + Tract2Vox-Lite` 24 kHz 神經聲碼器），未啟動時自動秒回退至 CHIMERA WASM（倉庫內不內嵌任何 GPL 程式碼或 `.onnx` 權重）。

<details>
<summary>展開技術細節：內附辭書數據包、《文海》覆蓋與手寫引擎規格</summary>

- **自動下載完整西夏辭書包（[`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1)）**：首次 `npm start` 自動下載至 `~/.vyutpatti-dictionaries/`（或執行 `npm run download-dicts`，加 `--text-only` 僅下載 38 MB 純文字精簡包）：
  - `tangut_dict_text.sqlite.gz`（約 38 MB）：韓小忙（25,209 條、21,651 主例句、742 構件）＋李範文（4,505 條 FlagRain `mixocr-v4.9` 條目、10,883 例句）＋38,769 條 V4 MLX 預標註例句。
  - `li_fanwen_pages.sqlite`（約 137 MB，730 頁）與 `han_xiaomang_pages.sqlite`（約 388 MB，4,872 頁）：供非商業學術對勘之原書掃描頁。
- **《文海》、反切鏈與韻圖**：收錄《文海》3,070 字頭與 209 葉刻本影印（平聲 97 韻＋雜類 11 部、Unicode／李範文 2008／卷葉欄號三向查詢、BabelStone 7 欄影印對位）、173 條聲母鏈與 321 條韻母鏈（*The Digital Wenhai*），以及《同音》九聲類西夏韻圖（附藏漢對音）。
- **音韻快速導覽卡片（`Abinius/Tangut` ＋ 嚴實 polyhedron ＋ `TangutTranslator`）**：置於條目導航第一欄，整合**七家擬音**（龔勳 `GX`、**嚴實 polyhedron 2026** IPA 擬音與党項語拼音、龔煌城 `GHC`、克恰諾夫 2006、三宅英雄 2019、西田龍雄 1966、索弗羅諾夫 1968）、英文釋義、多辭書編號（`Kxxxx`、`Sxxxx`、西田 1966）、新舊《同音》1,320 組、《文海寶韻》／《合編》反切、西夏倉頡碼、IDS、N4522 筆畫碼、四體系部首與 251 條增補複詞，並聯動 `grammar_kb.json` 虛詞規則偵測。

</details>

### 2. 線上 Unicode 西夏文輸入法與舊字體轉碼器
- **線上 Unicode 西夏文輸入法**：本機版與線上版零 Token 離線運作，預設「自動」辨識，涵蓋**西夏倉頡**（河崎啓剛方案 11,792 碼／7,058 字元＋26 鍵動態死鍵字根盤＋1 鍵容錯）、**四角號碼**（6,090 字）、**夏漢字典序號（`0001–6090`）**、**GX/GHC 擬音**與**中英詞義反查**。
- **多編碼雙向無損轉碼器（`V1.5.1`＋Vyutpatti 勘誤）**：涵蓋景永時（`JYS`／`XXZT`，5,992 字）、台灣 `tangut`（5,736 字＋勘誤修訂）、台灣新明細黑 PUA（5,777 字）、`L08-xxxx`（6,006 條）與標準 Unicode 西夏文。
- **`.docx` 版面無損轉碼與 PDF 支援**：精準解析 OOXML `w:rFonts`，僅轉換舊西夏字體片段，絕不誤傷正常漢字、拉丁文、表格與註腳。

### 3. 西夏語語料庫、古籍豎排、圖版對校與存世西夏文獻檢索
- **三態語料隔離（`Verified` / `Imported` / `Draft`）**：嚴格隔離未審定初稿與黃金語料，以零依賴 `node:sqlite` + FTS5、背景 `worker_threads` 同步與**主動學習黃金審校佇列**驅動。
- **「圖版對校」寫本／刻本對勘工作台（本機完整版）與多格式匯出工坊（`.tex`／`.txt`）**：左圖右文對校架構——左側檢視本機寫本／刻本原件圖版（支援縮放、翻葉與行位對照），右側直接調用 Vyutpatti 豎排與古籍原文逐列精準對位，最下方同步聯動萊比錫逐詞標註，並配備語料庫式**「典籍目錄」**管理本機私有圖版（存放於 Git 倉庫外之 `Vyutpatti-Library/manuscript_plates/`）。內建**互動式匯出工坊**，支援**空格對齊純文字（`.txt`）匯出**（精確依西夏文／漢字全形 2 欄與 GX2024.11 組合變音符 0 欄字寬補齊空格：一行西夏原文、一行分詞、一行 IPA、一行字義，支援全書／單葉、欄距與譯文／標題即時切換）、**全書所有行純萊比錫標註 XeLaTeX 匯出**（依葉次逐行輸出全部標註、`\glpreamble` 行號原句、自動將 Obsidian `[...]` 群組轉為 LaTeX `{...}` 並套用 `\textsc{}` 語法小寫大字）、古籍版心豎排（四周雙邊、烏絲欄／硃絲欄／竹青欄、中央魚尾版心）、學術表格豎排、論文橫排 `longtable` 校錄、`expex`／`gb4e` 切換、西夏／藏／漢／IPA 多語字體自動回退預設、完整獨立文檔或 `\input{}` 片段匯出，以及一鍵呼叫本機 `xelatex` 安全編譯並下載 PDF。
- **古籍豎排筒子頁（`古籍豎排`）與自訂排版印坊**：右起豎排刻本版式與下方萊比錫標註即時連動，線上與本機同款展示**《類林》（卷二至卷十，217 葉＋2,985 條 `v1.4` 現代漢語標註）**、**《碎金》（12 葉＋116 條）**與**《俄藏15》（7 葉＋69 條）**；本機另附參考 `vRain` 之**互動式古籍豎排印坊**，支援多格式匯入、殘框、墨／硃雙行小注、硃批與行間夾縫藏文批注。
- **開箱原典語料、多學者校勘考異與詞素索引**：內附〈居庸關雲台東壁造塔功德記〉（177 條審定＋264 單元四語對勘＋中央美院高清拓片對讀）、`tinbreaker/tangut-text` 1,814 條原典語料、多學者異說考異（Apparatus）與跨專著詞素索引。
- **存世西夏文獻檢索（27,058 條）**：統合張恩輔（2024）、戈爾巴切娃與克恰諾夫（1963）、西田龍雄（1977）、克恰諾夫（1999）、惠富平與段玉泉（2015）及魏安 BabelStone IOM / BL EAP140 等 9 大中外編目，自動互通西里爾與拉丁同形字母（如 `TK106` ↔ `ТК106`）。

<details>
<summary>展開技術細節：古籍標記語法、內附典籍與九大編目清單</summary>

- **古籍豎排工作流示範說明**：[`#corpus?tab=ancient`](https://leonieguo.github.io/vyutpatti/#corpus?tab=ancient) 收錄之《碎金》與《俄藏15·大般若波羅蜜多經》皆 OCR 自《俄藏黑水城文獻》並由機器自動標註、未經人工校對，僅供展示端對端自動工作流；支援四周雙邊、烏絲欄、依原件有無呈現之版心與魚尾、宣紙古刻／墨箋暗色配色及一鍵匯出 Obsidian／LaTeX／Typst。
- **本機古籍印坊標記**：支援 `.txt`/`.md`/`.docx`/`.doc`/`.pdf`/`.csv`/`.tsv`/`.json` 匯入，原生渲染殘缺字框（`□`）、墨／硃雙行小注（`【】`/`【硃：】`）、硃批（`⟪⟫`）、校補（`〖〗`）、刪削（`~~`）、校記編號（`①`–`⑳`）、校勘符號（`※△◎●○ˇ`）與 `Qomolangma Ume` 夾縫藏文批注（`〔藏：〕`/`〔藏硃：〕`/`{bo:}`）。
- **`tinbreaker/tangut-text` 典籍**：《類林》、《佛為海龍王說法印經》、《萬病散》、三種《妙法蓮華心經》寫本與《新集碎金置掌文》。

</details>

### 4. 西夏語自動萊比錫標註模型（`Vyutpatti-Tangut-4B v3.0` 與 `tangut-glosser`）與 `Vyutpatti-Tangut-OCR`
- **開源西夏語原生基座與推理大模型（[`Vyutpatti-Tangut-4B v3.0`](https://github.com/LeonieGUO/vyutpatti-tangut)）＋ 確定性 RAG 檢索卡片與 `GX2024.11` 擬音校核（`tangutRagGrounding.ts`）**：
  - **`Vyutpatti-Tangut-4B v3.0`（Apache-2.0 · [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut)）**：基於 `Qwen/Qwen3-4B` 新增 **6,176 個原生 Unicode 西夏字 Token**（壓縮 **`-74.84%`**）。最新旗艦 **`v3.0`**（[`rlvr-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) 與 [`sft-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3)，於 **NVIDIA A100-SXM4-40GB** 全程解凍 `embed_tokens` 訓練）以 **3.35× 佛典連貫 CPT**（49.3% 佛典字，`cpt_train_loss = 0.6753`）接續雙模式 RAG／零樣本 SFT（10,337 筆，`sft_eval_loss = 0.2980`）與 **七驗證器反幻覺 GRPO**（`grpo_loss = 0.0017`），並於 Vyutpatti 全四條標註通道接入確定性 `[詞典與佛學參考卡片]` 與 `GX2024.11` `\glb` 修復：40 題幻覺編造率自 **`70.00% → 2.50%`（`-67.50 pts`）**、假 `U+1792D` 歸零至 **`0.00%`**、反幻覺綜合分達 **`98.25%`**（誠實拒答 **`100%`**）、佛學詞庫 v2.3 躍升 **`+8.98 pts → 61.63%`**、動詞形態 **`61.25%`**、80 句跨文體佛典實測升至 **`54.49%`**（RAG 編造率 **`0.00%`**）。
  - **`tangut-glosser` V3/V4（Apple Silicon MLX QLoRA）**：本機詞典增強自動標註引擎（`http://127.0.0.1:8765`，零 API Token，離線自動回退雲端模型），亦用於批次生成網站辭書內嵌之 **38,769 條預標註例句**。推論時離線注入 `GX2024.11` 擬音、韓／李詞典候選與 `grammar_kb.json` 審定規則（4,371 淨句 V3 全量評測：嚴格對齊 **100.0%**、同域分詞 F1 **85.35%**、標籤 F1 **70.75%**、虛詞準確率 **75.54%**）。
- **獨立純自研西夏文 OCR 套件（[`Vyutpatti-Tangut-OCR v4.0`](https://github.com/LeonieGUO/vyutpatti-tangut-ocr) · [`Hugging Face`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)）與「雙引擎西夏文機器校勘台」**：
  - **`Vyutpatti-Tangut-OCR v4.0`（MIT · ~131 MB 純 CPU INT8 ONNX，0.24 秒冷啟動）**：100% 獨立從零訓練（零第三方西夏文 OCR 依賴），整合 `Vyutpatti-Line-Historical-V-v4`（96px 三段空間池化 BiLSTM+Transformer，覆蓋全 Unicode 16.0 6,176 西夏字＋10,500 古籍漢字，邊框負樣本誤報 **`0.00%`**，零洩漏 `FlagRain/TangutOCR-Bench` 豎排西夏準確率飆升 **`+16.85 pts`**）、`Vyutpatti-Glyph-v3.1`（Radical-Aware ConvNeXt + ArcFace + 402 IDS 部件）、`Vyutpatti-Line-v3.3`（7 模態 Real-PDF SVTR-CTC）、`Vyutpatti-BiLM-v4`（6 層 13.08M 雙向掩碼 Transformer＋5-gram，65.2 萬字零洩漏語料，驗證困惑度 **`35.07`**，原生支援殘字 `□` 補全）、三級級聯解碼、±6° 自動糾偏、Hybrid `DocVLM-7B`（`--docvlm-hybrid`）、主動學習飛輪（`vyutpatti-feedback`）與獨立 XeLaTeX（`.tex`）匯出器。
  - **雙引擎西夏文機器校勘台（內建於萊比錫標註工作台與「圖版對校」工作台）**：支援直接對原件圖版或上傳 PDF 同時驅動**兩套異構 OCR 引擎**（`Vyutpatti-Tangut-OCR v4.0` × 本機選裝 `tangut-mixocr`）辨識同一批 `layout_v3`（含 ±6° 自動糾偏）切分列圖，提供**未旋轉正立逐字切片**、三方並校（既有錄文 × v4.0 × mixocr）、`Vyutpatti-BiLM-v4` Top-5 語境推薦與鍵盤快捷鍵極速裁決；於「圖版對校」中定稿後可直接**批次寫回本葉豎排列**、一鍵匯出**可直接編譯的 XeLaTeX（`.tex`）**，或經 `vyutpatti-feedback` 記錄至隱私隔離飛輪。
- **出版級多文字字體與一鍵匯出**：完整內嵌 **Tangut N4694**、**遍黑體 Plangothic P1/P2**（70,000+ 生僻漢字 CJK 擴展 B–I）、**Charis SIL**（全覆蓋 IPA）、**Tiro Devanagari Sanskrit** 與 **Qomolangma Ume**；一鍵匯出 **LaTeX（`ExPex`）**、**Obsidian（`obsidian-ling-gloss`）**、**Typst** 與**空格對齊純文字（`.txt`）**。

### 5. Universal Dependencies 依存句法與類型學工作台
- **Grew-match 結構檢索**：零依賴 CoNLL-U 查詢引擎，完整支援 `pattern { ... }` / `without { ... }`、屬性正則、依存邊與線性語序。
- **雙經文統計與跨語類型學矩陣**：即時比較《法華經・普門品》與《華嚴經》卷七十七（`UD_Tangut-MiCA`），並內建**西夏語、古漢語、現代漢語、梵語、巴利語**五套官方 UD 樹庫進行八維語序對比。
- **互動 SVG 依存樹**：支援白底出版／深色模式、自訂 `.conllu` 上傳，一鍵匯出 `.svg`、2× `.png`、LaTeX `tikz-dependency` 與 `.conllu`。

### 6. 文本閱讀器、可溯源知識庫與跨平台運行環境
- **段落對照閱讀器與全站即時連動**：支援拖曳匯入 PDF、PPT／投影片 PDF、`.docx`、Markdown 與學術部落格，自動分頁標頁碼、一鍵整理表格與簡報版面；段內編修萊比錫標註自動同步至西夏語料庫並升級為 `Verified`，搭配 **`⌘K` 全庫檢索**（變音符號容錯＋繁簡互通）。
- **兼支援古典藏語與梵語平行文獻（HMST）**：內建離線藏文 Unicode↔EWTS 威利與天城體↔IAST 互轉、DharmaMitra 純 OCR 橋接、**附錄音譯 ↔ HMST 威利自動還原條**，並全流程貫徹 HMST 正字法。
- **可溯源跨文獻研究知識庫**：跨勾選論文、筆記與書籤進行綜合檢索與問答（每條論點附可點擊定位的 `[S1 §4]` 來源編號），並支援按年代梳理研究史綜述（*Forschungsgeschichte*）。
- **跨平台桌面支援、多模型通道與雲端同步**：原生支援 **macOS、Windows 10/11、Linux**（免 C++ 編譯），統一三套寫本美學主題（`Obsidian` · `Ivory` · `Sepia`）、一鍵 `中文 / EN` 介面與翻譯目標語切換、支援 Gemini／本機 MLX／DeepSeek／Qwen／GLM／Kimi／豆包／Ollama，並提供純文字書庫與 **WebDAV／Cloud Run GCS 同步**。

---

## 快速開始

Vyutpatti 原生支援 **macOS、Windows（10/11）與 Linux**，無需任何 C++ 編譯步驟。

### 環境需求
- **Node.js `>= 22.13`**（LTS 或 Node 24+）：啟用內建 `node:sqlite` + FTS5（Windows 免裝 `node-gyp` 或 C++ 編譯器）。
- **Python 3**（選裝）：僅於本機轉寫輔助、`Vyutpatti-Tangut-OCR v4.0`／雙引擎校勘 ONNX 引擎或本機 MLX 腳本時需要。

### 本機安裝與啟動
```bash
git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client install
npm --prefix server install
npm run build
npm start
```

啟動後於瀏覽器開啟 `http://127.0.0.1:3188`（macOS 亦可直接開啟 `Vyutpatti.app` 或執行 `python3 start_vyutpatti.py`）。為保護私人書庫安全，本機預設僅綁定 `127.0.0.1` 並啟用同源 CORS／CSRF 防護；如需在家庭區網或 Tailscale 跨設備連線，請同時設定 `VYUTPATTI_ALLOW_LAN=1` 與 `VYUTPATTI_ACCESS_PASSWORD`。

<details>
<summary>跨平台說明、自動下載辭書數據包與 Cloud Run 雲端部署</summary>

- **PDF 與 Word 匯入**：Windows／Linux 自動使用純 JS `unpdf` 零 Token 擷取 PDF（macOS 優先 PDFKit 並以 `unpdf` 備援）；`.docx` 含腳註與尾註全平台以 `mammoth` 原生解析。
- **內附範例與辭書數據包**：首次啟動自動置入馬洲洋 2025 開放取用論文（[OEAW PDF](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf)）、西田龍雄《西夏文字の話》（僅本機閱讀器）、《碎金》與《俄藏15》豎排語料、`tinbreaker/tangut-text`（1,814 條）及〈居庸關〉多語語料，並自動自 [`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) 下載完整辭書包至 `~/.vyutpatti-dictionaries/`。可執行 `npm run download-dicts -- --text-only` 僅下載 38 MB 純文字包，或設 `VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD=1` 跳過。
- **Cloud Run 雲端部署**：詳見 [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md)。

</details>

---

## 專案結構

<details>
<summary>展開完整目錄樹（<code>docs/</code>、<code>client/</code>、<code>server/</code>、<code>scripts/</code>）</summary>

```text
vyutpatti/
├── start_vyutpatti.py          # 跨平台啟動腳本與本機環境初始化入口
├── package.json                # 根目錄指令腳本（build、start、download-dicts、test）
├── MODEL_CARD.md               # 西夏語自動萊比錫標註模型（V3）評測數據與資料治理說明
├── THIRD_PARTY_LICENSES.md     # 第三方樹庫、字體、WASM 引擎與辭書資料授權聲明
├── CLOUD_DEPLOY.md             # Docker / Google Cloud Run + GCS 雲端部署指南
├── Dockerfile                  # 多階段容器建置檔
├── shared/                     # 跨端共用 TypeScript 核心（Tangut-Dhvani 音韻、調型與 CHIMERA 聲道 DSP），同步編譯至 client/ 與 docs/
├── docs/                       # 免安裝 GitHub Pages 靜態線上版（leonieguo.github.io/vyutpatti）
│   ├── index.html & app.js     # 線上辭書、輸入法、轉碼器、古籍豎排、居庸關、tinbreaker 與 9 大編目文獻檢索
│   ├── mkpoli-tools.js         # 純瀏覽器端手寫查字（v2）、《文海》反切鏈與西夏韻圖模組
│   ├── tangut-synth.js         # 由 shared/tangutSynthCore.ts 自動編譯（Tangut-Dhvani GX2024.11 / GHC 與龔勳 2025 調型）
│   ├── wasm/                   # 內嵌 CHIMERA WASM 物理聲道合成引擎（MIT）
│   ├── fonts/                  # 內嵌 Tangut N4694、Plangothic P1/P2（CJK 擴展 B–I）、Charis SIL 與藏文參考字體
│   └── webdata/                # 全站單一數據真源（辭書與預標註分片、project_stats.json、倉頡、《文海》與 9 大編目索引）
├── client/                     # React + TypeScript + Vite 語文學前端工作台
│   ├── public/                 # 內嵌字體、CHIMERA WASM、古籍封面與手稿底圖（webdata 由 Vite 自 docs/webdata 自動映射）
│   └── src/                    # 閱讀器、⌘K 全站檢索、標註工作台、語料庫、辭書（components/lexicon/*）、輸入法、UD 樹圖
├── server/                     # Node.js 22+ Express API 與零依賴 node:sqlite + FTS5 引擎
│   ├── src/                    # 安全防護、領域路由模組（routes/*.ts）、語料庫與 worker、AncientBookService、IME、標註／知識庫、OCR、VoxFigura 橋接、WebDAV
│   ├── philology/              # 離線轉寫／OCR 橋接、內附範例語料、UD 樹庫與倉頡／四角輸入碼表
│   └── tests/                  # 自動化回歸與安全測試（72 項）
└── scripts/                    # 統計與共用核心編譯腳本（`sync_project_stats.mjs`、`build_shared_docs_bundles.mjs`）、手寫模板、辭書下載與編目建置
```

</details>

---

## 模型訓練與評測

### 1. Vyutpatti 自研西夏手寫模板（`v2` · 64×64 Inverse-NLN ＋ Zhang-Suen）
由 `scripts/build_vyutpatti_tangut_shapes.m` 從開源字體（`Tangut N4694` 與 `Noto Serif Tangut`）以 128×128 超採樣渲染，經 **64×64 逆向非線性密度歸一化（Inverse-NLN）** 與 **Zhang-Suen 中軸骨架化**重建，根除低解析度正向拉伸的橫向斷裂帶：

| 跨字體雜訊手寫基準測試（未見第三字體 *Tangut Yinchuan*，`N = 80`） | Top-1 | Top-5 | Top-10 |
| --- | ---: | ---: | ---: |
| 舊版 32×32 正向拉伸模板（3 留一字體） | 26.3% | 53.8% | 68.8% |
| **Vyutpatti `v2` Inverse-NLN＋中軸骨架（四模態＋RRF）** | **50.0%** | **81.3%** | **93.8%** |

### 2. 純自研西夏文 OCR 套件（`Vyutpatti-Tangut-OCR v4.7`）與旗艦 `DocVLM-7B-v3`
獨立 MIT 開源倉庫：**[github.com/LeonieGUO/vyutpatti-tangut-ocr](https://github.com/LeonieGUO/vyutpatti-tangut-ocr)** · **純 CPU INT8 ONNX 權重（~314.5 MB，~0.35 秒冷啟動）**：**[XiajieGuo/vyutpatti-tangut-ocr](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)** · **整頁 GPU DocVLM-7B**：**[XiajieGuo/vyutpatti-tangut-docvlm-7b-v3](https://huggingface.co/XiajieGuo/vyutpatti-tangut-docvlm-7b-v3)**。100% 從零訓練、零第三方西夏文 OCR 依賴，**v4.7** 採用**無幀移字級弱列專家融合**三級級聯架構與同形字語境校準：升級 17,913 詞表豎排歷史刻本 **`Line-Historical-V-v4.7`**＋弱列細筆寫本復讀 **`Line-Manuscript-V-v4.7`**＋學術檢索橫排 **`Line-H-v4.7`**（補齊 `/`、`①–⑩`、`·`、`□`、`○` 與西里爾／拉丁分離，`zzz_typeset` 全 1,085 行 CER **`3.52%`** / 整行精確 **`82.58%`**），搭配類別平衡 **`HanGlyph-v4.4`**（11,700 刻本漢字，真實 MTHv2 Top-1 **`99.12%`**）、**`Glyph-v4.2`**（`T=0.90`）、古今漢語 5-gram LM 與 **`Line-v3.3`**（7 模態零退化），於 Vyutpatti 標註工作台與「圖版對校」內建**雙引擎西夏文機器校勘台**（`Vyutpatti v4.7 × tangut-mixocr`）：

| 純自研模組／功能 | 規格與留出盲測集 | 實測結果 |
| --- | --- | ---: |
| **`Vyutpatti-Line-Historical-V-v4.7` + `Line-Manuscript-V-v4.7` + `Line-H-v4.7` + `HanGlyph-v4.4`**（49.2 + 48.7 + 45.9 + 38.5 MB INT8 ONNX + 4.3 MB 古今漢語 5-gram LM） | `FlagRain/TangutOCR-Bench` **全集 8,675 行**無幀移字級專家融合三級級聯（6,176 西夏＋11,700 刻本漢字＋西里爾＋檢索符號） | **全集 8,675 行總 CER `10.20%`**（`-3.40 pts` vs v4.6） · **整行完全一致 `70.21%`** · **豎排西夏宏平均 `92.57%`** · **合併漢字 `82.77%`** · **`zzz_typeset 3.52% CER (82.6% 精確)` / `jinglu 97.86%` / `jingang 96.63%` / `zzz_wb 90.36%夏 73.94%漢` / `luo_glossary 92.41%夏 72.32%漢` / `gaowang 88.95%` / `suijin741 87.05%`** · **邊框誤報 `0.00%`** |
| **`Vyutpatti-Glyph-v4.2`**（73.5 MB INT8 ONNX，6,176 字＋402 IDS，12.8k 真實 12 世紀西夏雕版實訓） | 未見 12 世紀雕版葉（1,355 字）· 盲測 `Tang. 5116`（848 字，純視覺 CPU） | **未見雕版 `93.58%` Top-1 / `99.41%` Top-24** · **盲測 `Tang. 5116` `60.73%` Top-1 / `89.27%` Top-24** |
| **`Vyutpatti-Line-v3.3`**（19.5 MB INT8 ONNX，7 模態 Real-PDF SVTR-CTC） | 學術論文 PDF 與抗框線負樣本拒識（CPU 8–32 ms） | **韻部 0.00% / IAST 0.06% / IPA 1.08% CER** · **負樣本誤報 0.42%** |
| **`Vyutpatti-BiLM-v4`**（26.9 MB CPU：6 層 13.08M INT8＋5-gram，65.2 萬字零洩漏語料） | 驗證困惑度與原生殘字 `□` 補全 | **PPL `35.07`**（原 `40.18`）· **三級級聯＋雙輪完形重排** |
| **`Vyutpatti-Tangut-DocVLM-7B-v3`**（`Qwen2.5-VL-7B` ViT+LLM LoRA `r=64`＋`--docvlm-hybrid`） | 退化學術 PDF 留出盲測（36 頁、6 種版面） | **整體 CER `6.07%`**（社科院四行 `1.97%` · 密咒三行 `1.32%` · IPA/IAST `0.86%`） |
| **雙引擎機器校勘台與主動學習飛輪**（`GlossStudioView`＋`vyutpatti-feedback`） | 統一 `layout_v3`（±6° 自動糾偏）＋Needleman-Wunsch＋`BiLM-v4` Top-5 | **原圖四選一裁決＋獨立 XeLaTeX 匯出＋隱私隔離飛輪** |

### 3. 開源西夏語原生基座與推理大模型（`Vyutpatti-Tangut-4B v3.0` · [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut)）
獨立 Apache-2.0 開源倉庫：**[github.com/LeonieGUO/vyutpatti-tangut](https://github.com/LeonieGUO/vyutpatti-tangut)** · **Hugging Face 旗艦權重**（[精選合集](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f)）：[`rlvr-v3`（旗艦）](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) · [`sft-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3) · [`rlvr-v2`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v2) · [`base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base)。基於 `Qwen/Qwen3-4B` 新增 **+6,176 原生西夏字 Token**（壓縮 `-74.84%`），全程僅採用公版歷史文獻與 CC BY-SA 4.0 開放語言學資源。**`v3.0`** 於 **NVIDIA A100-40GB** 全程解凍 `embed_tokens` 完成 3.35× 佛典 CPT（`cpt_train_loss = 0.6753`）＋ 雙模式 RAG／零樣本 SFT（`10,337` 筆，`sft_eval_loss = 0.2980`）＋ **七驗證器反幻覺 GRPO**（`grpo_loss = 0.0017`），並搭配工作台確定性 `[詞典與佛學參考卡片]` 與 `GX2024.11` `\glb` 修復（`server/src/tangutRagGrounding.ts`）：

| 評測基準（`v3_0_summary.json` · NVIDIA A100-40GB） | `rlvr-v2` (v2.0) | **`sft-v3`（v3.0 SFT）** | **`rlvr-v3`（v3.0 旗艦）** |
| --- | ---: | ---: | ---: |
| **40 題反幻覺綜合分 ↑** | 25.13% | 96.50% | **98.25%（+73.12 pts）** |
| **編造／幻覺率 ↓** | 70.00% | 5.00% | **2.50%（-67.50 pts）** |
| **假 `U+1792D` 虛構率 ↓ ／ 誠實拒答率 ↑** | 47.50% / 0.00% | **0.00% / 100.0%** | **0.00% / 100.0%** |
| **80 句跨文體佛典實測（零樣本）** | 52.01% | **54.49%（+2.48）** | 54.11%（RAG 編造率 `0.00%`） |
| **佛教詞庫 v2.3（60）／動詞形態 v3.2（40）留出集** | 52.65% / 58.53%（`55.59%`） | **61.63% / 61.25%（`61.44%`，+5.85）** | 61.28% / **61.25%**（`61.27%`） |

<details>
<summary>展開本機與 CLI 指令：<code>Vyutpatti-Tangut-4B v3.0</code>、<code>tangut-glosser</code> V3/V4（MLX QLoRA）與 <code>Vyutpatti-Tangut-OCR v4.7</code>／雙引擎機器校勘</summary>

**本機 `tangut-glosser` V3/V4（16 GB Apple M4 約 20 分鐘，零記憶體置換）：**
```bash
python3 -m venv .venv-mlx && .venv-mlx/bin/pip install mlx mlx-lm
bash scripts/run_pipeline.sh
.venv-mlx/bin/python -m tangut_glosser.train_mlx --config configs/mlx_lora_m4_v3.yaml
.venv-mlx/bin/python -m tangut_glosser.serve_api --port 8765
```
完整跨域專著評測與資料隔離規範請見 [MODEL_CARD.md](MODEL_CARD.md)。

**純自研 `Vyutpatti-Tangut-OCR v4.0` 與雙引擎機器校勘（純 CPU／選配 Hybrid `DocVLM-7B`）：**
```bash
pip install vyutpatti-tangut-ocr
vyutpatti-ocr-download                                        # ~131 MB INT8 ONNX -> ~/.vyutpatti-ocr/
vyutpatti-ocr folio.png --mode page --out folio.json          # 三級級聯、±6° 自動糾偏與殘文 □ 補全
vyutpatti-table-ocr --pdf monograph.pdf --format gloss        # 有框線／三線／無框線社科院對譯表與 XeLaTeX
# 雙引擎機器校勘 API（Vyutpatti v4.0 × 本機選裝 tangut-mixocr）：
curl -F "file=@folio.png" -F "mode=dual" http://127.0.0.1:3188/api/gloss/ocr-collate
```

</details>

---

## 致謝

Vyutpatti 程序得以不斷完善，需感謝學術界與開源社群所打造的開放語文學資源、數字人文平台、語言學語料集與字體基礎設施，謹此致以誠摯謝意：

- **我的老師多傑旺秋（Prof. Dorji Wangchuk，漢堡大學）**：感謝其編纂的《漢堡藏學體例手冊》（*HMST*），作為 Vyutpatti 轉寫、引著與學術排版體例的核心準繩。
- **我的老師馬洲洋（Prof. Zhouyang Ma），與西夏語課堂同學**：由衷感謝我的西夏語老師馬洲洋——自 2023 年起教授我西夏語，在本程序中，其開放取用論文《*Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources*》（*JAOS* 145.1, 2025）亦作為 Vyutpatti 內附的範例閱讀文獻；以及這三年一同修習西夏語的師友們亦給予我開發這套應用程式的靈感與動力。
- **孫禕達博士（Dr. Sun Yida）**：誠摯感謝孫禕達博士對本專案測試用語料庫的材料貢獻。
- **楊昊興（中國人民大學博士生）**：誠摯感謝中國人民大學博士生楊昊興就西夏語語料庫建構（含語料可驗性分層體系）、萊比錫標註法（Leipzig Interlinear Glossing）等方法論問題所提出的寶貴建議。
- **魏安老師（Andrew West / BabelStone，[babelstone.co.uk/Tangut/Wenhai.html](https://www.babelstone.co.uk/Tangut/Wenhai.html) · [CursiveTangut.html](https://www.babelstone.co.uk/Tangut/CursiveTangut.html) · [CursiveExamples.html](https://www.babelstone.co.uk/Tangut/CursiveExamples.html) · [IOM_Pressmarks.html](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html)）**：誠摯感謝魏安老師——在 2024 年 6 月 22 日曾與老師郵件溝通許多關於西夏語錢幣的相關細節，老師總是慷慨地給予我知識和材料，並無私公開 BabelStone 西夏文字體、Unicode 西夏文編碼／N4694、[《文海》查字索引與刻本影印對位](https://www.babelstone.co.uk/Tangut/Wenhai.html)（底本據史金波等《文海研究》1983）、**西夏文獻館藏編號對照目錄**（[`1999_Catalog.html`](https://www.babelstone.co.uk/Tangut/1999_Catalog.html)、[`IOM_Pressmarks.html`](https://www.babelstone.co.uk/Tangut/IOM_Pressmarks.html)、[`IOM_Inv_Nos.html`](https://www.babelstone.co.uk/Tangut/IOM_Inv_Nos.html)、[`TangutTitles.html`](https://www.babelstone.co.uk/Tangut/TangutTitles.html) 與 [`EAP140.html`](https://www.babelstone.co.uk/Tangut/EAP140.html)），以及匯編荒川慎太郎・小野裕子（2016）、Kolokolov &amp; Kyčanov（1966）與拜寺溝方塔寫本之[**西夏文草書字例與構件資料庫**](https://www.babelstone.co.uk/Tangut/CursiveExamples.html)，成為 Vyutpatti 本機西夏草書 OCR 擴展模型的核心訓練語料。
- **嚴實老師（polyhedron，[ngiam.cn/tangut/tangut_phone20260416.html](https://www.ngiam.cn/tangut/tangut_phone20260416.html)）**：誠摯感謝 **嚴實老師（polyhedron）** 建設並公開分享其西夏（党項）音韻學網站與《党項語拼音和擬音說明》研究項目（2026.04.16 公開版暨 2026.11.12 區分平聲 a/b 類更新版），無私釋出涵蓋 5,694 個西夏字的拼音與國際音標擬音淨表、韻母表、《音同》／《文海》整理表及聲韻圖，為 Vyutpatti 線上版、本機版與雲端版的「音韻快速導覽」補齊七家擬音對照與 `<拼音>` 反查功能。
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
- **FlagRain 西夏文 OCR 與協作詞典專案（`FlagRain/tangut-mixocr`，[github.com/FlagRain/tangut-mixocr](https://github.com/FlagRain/tangut-mixocr) · [ocr.flagrain.cn](https://ocr.flagrain.cn) · [`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)）**：提供開源的西夏—漢字混合行級 ONNX OCR 引擎（`mixocr-v4.9`）與線上校對平台；同時 Vyutpatti 作者亦為 **[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)** 之協作者，雙方將同步更新維護西夏詞典數據。
- **西夏字體轉碼器 V1.5 貢獻者**：編纂並維護銜接景永時（`JYS`）、台灣 `tangut`、台灣新明細黑（XMXH）、李範文《夏漢字典》編號（`L08`）與 Unicode 西夏文的跨編碼對照表。
- **`mkpoli/tangut-input`（[github.com/mkpoli/tangut-input](https://github.com/mkpoli/tangut-input) · [tangut.mkpo.li](https://tangut.mkpo.li/)）**：誠摯感謝 **mkpoli** 開發並以 MIT 協議開源 `tangut-input` 專案，其西夏倉頡互動字根鍵盤、動態死鍵提示與 1 鍵容錯檢索設計（[`tangut.mkpo.li/cangjie`](https://tangut.mkpo.li/cangjie)）、《數位文海》反切鏈探索工具（[`tangut.mkpo.li/chains`](https://tangut.mkpo.li/chains)，底本據 Mathieu Beaudouin *The Digital Wenhai* 2026，CC BY 4.0）、西夏韻圖與反切上下字拼切矩陣（[`tangut.mkpo.li/chart`](https://tangut.mkpo.li/chart)，整合龔煌城、李範文、郭抒遠、孫伯君等學者音韻對照資料），以及 Chamfer 距離場與方向場手寫比對架構（[`tangut.mkpo.li/draw`](https://tangut.mkpo.li/draw)，Vyutpatti 在此基礎上進一步建構了 Web Worker RRF 引擎與自研 64×64 Inverse-NLN＋Zhang-Suen 模板），為本專案多項西夏語文學模組提供重要基石。
- **CHIMERA 物理聲道語音合成引擎（[jamesondh/chimera-vocal-synth](https://github.com/jamesondh/chimera-vocal-synth)）**：MIT 授權之 Rust／WebAssembly 物理聲道模擬引擎，驅動 Vyutpatti 零 Token、純瀏覽器運行的西夏語構擬發音朗讀（支援 `GX2024.11` 含龔勳 2025 調型規則與 `GHC` 擬音），現亦獨立開源為 **[`Tangut-Dhvani`](https://github.com/LeonieGUO/tangut-dhvani)**。
- **VoxFigura（[Nephelium/VoxFigura](https://github.com/Nephelium/VoxFigura)）**：GPL-3.0-or-later 物理聲道與神經聲碼器工作台，於 Vyutpatti 本機完整版僅以**可選外部本機 HTTP 橋接（Sidecar）**方式支援（倉庫零內嵌其原始碼或 `.onnx` 模型權重）。
- **西夏音韻學、辭書學與 Unicode 字體先驅**：感謝**龔勳**（[`semakosa/tangut-pronunciation-db`](https://github.com/semakosa/tangut-pronunciation-db)、`GX2024.11` 與 2025 西夏語聲調研究）、**龔煌城**（GHC 擬音）、**李範文**（《夏漢字典》編號體系）、**魏安（Andrew West）**（**BabelStone Tangut**、Unicode 西夏文編碼／N4694 與公開之 [《文海》查字索引與刻本影印對位](https://www.babelstone.co.uk/Tangut/Wenhai.html)，底本據史金波等《文海研究》1983），以及西夏文 Unicode 與文字鏡（Mojikyo）研究社群。
- **中央美術學院圖書館自建數字資源（[`dlib.cafa.edu.cn/viewer/5216`](http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=)）**：提供開放取用（Open Access）之《居庸關雲台券洞六種文字石刻（東側石壁）》高清拓片影像資源。
- **張恩輔與中外西夏文獻編目編纂學者**：感謝**張恩輔**編纂涵蓋全球 21 大館藏 815 頁之[《存世西夏及黑水城文獻總目録（2024 年版）》](https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_)，並謹向統合收錄於「存世西夏文獻檢索」中之歷代經典編目致敬——**戈爾巴切娃、克恰諾夫（1963）**《西夏文寫本與刊本》（*Тангутские рукописи и ксилографы*）、**西田龍雄（1977）**《西夏譯佛典目錄》、**克恰諾夫（1999）**《西夏文佛典目錄》、**惠富平、段玉泉（2015）**《西夏文獻解題目錄》，以及**魏安（Andrew West / BabelStone）**俄藏 IOM 與大英圖書館 EAP140 館藏索引對照表。
- **`vRain` 兀雨古籍刻本直排電子書製作工具（[github.com/shanleiguang/vRain](https://github.com/shanleiguang/vRain)）**：誠摯感謝 **shanleiguang（兀雨書屋）** 開發並以 MIT 協議開源 **vRain**，其「畫布級＋書籍級」兩級古籍刻本版式設計與文本排版標記體系直接啟發了 Vyutpatti 本機版「自訂西夏文古籍豎排印坊」之即時排版與調試模組。
- **SIL International、Google Noto 與 Tiro Typeworks**：提供開源授權的 **Noto Serif Tangut**、**Charis SIL**、**Gentium Plus** 與 **Tiro Devanagari Sanskrit** 字體。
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

## 授權協議

程式碼採用 MIT 授權條款，詳見 [LICENSE](LICENSE)；內附之第三方語料樹庫、字體與開放資料授權歸屬請見 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
