# Vyutpatti · ཚིག་དོན་རིག་པ།

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

**Vyutpatti** is an open-source philological reading workbench, automated Leipzig interlinear glossing suite, multi-encoding Tangut font converter, and structured corpus environment built for **Sanskrit**, **Classical Tibetan**, and **Tangut** Buddhist Studies and Historical-Comparative Linguistics.

Its editorial, transliteration, and bibliographical conventions strictly follow Dorji Wangchuk, *Hamburg Manual of Style for Tibetology (HMST)*, version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).

---

## Core Architecture & Modules

### 1. Philological Bilingual Reader with Automated OCR, Inline Glossing & Live Corpus Sync
- **Automated OCR, Inline Leipzig Glossing & Full-Site Live Synchronization**: Directly inside the reading workflow, Vyutpatti recognizes and extracts **Tangut**, **Sanskrit**, and **Classical Tibetan** passages embedded within academic monographs and journal articles (via built-in OCR pipelines and embedded PDF/OOXML font-table decoding) and renders strict **Leipzig Glossing Rules** interlinear blocks (`\num`, `\ex`, `\gla`, `\glb`, `\glc`, `\ft`) directly beneath each paragraph. Scholars can edit transcriptions (`source`) or Leipzig gloss blocks inline inside the Reader—automatically synchronizing updates across the **Tangut Corpus**, **Morpheme Concordance Index**, **Lexicon Lookup**, and local gloss memory while cleanly migrating modified keys and promoting human-proofread edits to **`Verified`** status.
- **Appendix Phonetic Transcription ↔ HMST Tibetan Wylie Restoration**: Tibetology papers often employ phonetic transcriptions in running prose (e.g., *Khenpo Wangchuk Sönam*, *Nyingma*, *Sakya*, *Yasel*, *Lama*) and relegate Tibetan Wylie equivalents to an appendix or glossary table. Vyutpatti provides:
  - **Zero-Token Heuristic Scanner & Optional AI Extractor**: Automatically parses appendix tables, glossary lists, and inline `Phonetic (Wylie)` definitions into an editable per-document glossary normalized to HMST orthography.
  - **Live Paragraph Restoration Bar & 0-Token Retroactive Annotation**: Displays an unobtrusive HMST restoration strip beneath matching paragraphs (with one-click Markdown copy), injects matched glossary pairs into live translation prompts, and supports one-click idempotent zero-token retroactive annotation across already-translated paragraphs.
- **Strict HMST Orthography Enforcement**: Enforces *Hamburg Manual of Style for Tibetology* typography across translations, literature reviews, citations, and Q&A—strictly distinguishing roman hyphenated proper nouns with root-letter (*ming gzhi*) capitalization (`mKhan-po dBang-phyug-bsod-nams`, `rNying-ma`, `Sa-skya`, `bKa’-brgyud`, `dGe-lugs`, `sDe-dge`, `rDzogs-chen`), italicized space-separated Tibetan book titles with initial root-letter capitalization and preserved `g.y` dot (`*g.Ya’ sel*`, `*bKa’ ’gyur*`, `*bsTan ’gyur*`), italicized lowercase common terms and textual citations (`*bla ma*`, `*gter ma*`, `*snang sog gong gsum zhes pa ma gtogs*`), curly apostrophes `’` (`U+2019`), and full Sanskrit IAST conventions.
- **Paragraph-Aligned Bilingual Reading & Multi-Format Ingestion**: Supports drag-and-drop import of PDFs (automatic internal batch slicing with exact source page tagging), Word (`.docx`) documents, and bilingual Markdown, and can also automatically fetch, process, and read scholarly blog and web articles. Pairs foreign-language scholarship (English, French, German, Russian, Japanese) with academic Chinese translation while preserving original Simplified or Traditional Chinese papers verbatim without forced script conversion.
- **Cross-Document Knowledge Base & Historiographic Literature Review**: Full-text retrieval and synthesis across imported monographs, journal articles, blogs, and study notes, generating chronological research histories (*Forschungsgeschichte*) and doctrinal/linguistic lineage reviews adhering strictly to HMST citation and bibliography standards.

### 2. Automated Leipzig Interlinear Glossing & Local Fine-Tuned Tangut NLP Model
All primary-language citations—whether rendered inline inside the reader or authored in the dedicated Gloss Studio—strictly conform to the **Leipzig Glossing Rules** with deterministic 1-to-1 token alignment validation:
- **Local Fine-Tuned Tangut NLP Auto-Glosser (`tangut-glosser`)**: Supports a dedicated locally fine-tuned QLoRA model (trained via Apple Silicon MLX or PyTorch on curated interlinear grammars, annotated editions, `UD_Tangut-MiCA`, and `GX2024.11` phonological tables from `semakosa/tangut-tools`) using dictionary- and grammar-augmented token-by-token prompting. Scholars can toggle and test the local inference endpoint (`http://127.0.0.1:8765`) directly inside **Settings** for zero-API-token automated Tangut Leipzig glossing, with seamless fallback to Gemini when offline.
- **Self-Contained Philological Engine**: Built-in local preprocessing handles space-free Classical Tibetan Unicode ↔ hyphenated EWTS Wylie conversion, Devanagari ↔ IAST transliteration, offline Tangut lexical and phonological lookup (`GX2024.11` & Gong Hwang-cherng reconstructions), and pure OCR bridges (DharmaMitra OCR for Sanskrit/Tibetan; FlagRain OCR for Tangut) without invoking external dictionary billing APIs.
- **Publication-Grade Multi-Script & Full-Coverage IPA Typography**: Bundles complete, unsubsetted **Charis SIL** (`Regular` & `Italic`) with OpenType `ccmp`/`mark`/`mkmk` positioning for full IPA and combining-diacritic fidelity (e.g., `ɨ̣`, `mji̠j¹`, `ə̱`, `ˑ`, `ɣ`, `ŋ`, `dź`, `ś`, superscript tone numerals), **Tiro Devanagari Sanskrit** (`Regular` & `Italic`) for classical Sanskrit Devanagari typography across the entire site, **Qomolangma Ume** for Tibetan, **Tangut N4694** (`U+17000–U+18D7F`), and the bundled manuscript background artwork (`client/public/manuscript-bg.jpg`) so every cloned installation renders identically out of the box.
- **Publication-Ready 1-Click Exports**:
  - **LaTeX (`ExPex`)**: Compiles directly to `\ex ... \begingl \gla ... \glb ... \glc ... \endgl \xe` with `\textsc{...}` small-caps morphological abbreviations.
  - **Obsidian (`obsidian-ling-gloss`)**: Outputs clean fenced ```` ```gloss ```` blocks ready for immediate rendering inside Obsidian research vaults.
  - **Typst (`typst.app` / `@preview/leipzig-glossing:0.5.0`)**: Exports ready-to-compile `#example((...))` calls with `#smallcaps[...]` grammatical tags.

### 3. Built-In Tangut Font Converter (`V1.5` Engine · Zero-Token Offline)
Legacy Tangut scholarship frequently encodes Tangut graphs in incompatible non-Unicode CJK or PUA typefaces. Vyutpatti integrates a full bidirectional font-encoding conversion suite accessible directly from the home portal:
- **Bidirectional Encoding Coverage**: Converts losslessly across **Jing Yongshi (JYS / `Xixia Ziti`, 5,992 glyphs)**, **Taiwan `tangut` font (5,735 glyphs)**, **Taiwan XMXH PUA font (`Xin Mingxihei`, 5,778 glyphs)**, **Li Fanwen *Xia-Han Zidian* indices (`L08-xxxx`, 6,006 entries)**, and **Standard Unicode Tangut (`U+17000–U+18D7F`)**.
- **Paste Text or Drag-and-Drop Word (`.docx`) / PDF / Text**:
  - **Layout-Preserving `.docx` Conversion**: Parses OOXML runs (`w:r` / `w:rFonts`) across `document.xml`, `footnotes.xml`, `endnotes.xml`, headers, and footers, converting *only* runs tagged with legacy Tangut fonts so regular Chinese/Latin prose stays completely untouched, while preserving tables, highlights, and footnotes in the downloadable converted `.docx`.
  - **PDF & Plain-Text Support**: Extracts text from dragged `.pdf`, `.txt`, `.md`, or `.csv` files, converts instantaneously at zero token cost, and allows one-click handoff to the Leipzig Gloss Studio.

### 4. Tangut Corpus, Philological Apparatus, Morpheme Concordance & Private Dictionary Suite
- **Three-State Philological Isolation (`Verified` / `Imported` / `Draft`)**: Eliminates AI error propagation by strictly separating temporary AI responses (`gloss_runtime_cache.json`) from the permanent curated corpus (`gloss_cache.json`, with zero silent eviction). Every corpus record carries an explicit curation state:
  - **`Verified` (Human-Verified Gold)**: Highest priority for prompt terminology memory and fine-tuning datasets; protected against accidental downgrade; automatically assigned when a scholar edits and saves a Leipzig gloss inline in the Reader or Corpus editor.
  - **`Imported` (Scholarly Reference)**: Curated interlinear examples from reference grammars, monographs, annotated editions, and `UD_Tangut-MiCA` (tagged cleanly by primary source, e.g., *Lotus Sūtra* Ch. 25 and *Avataṃsaka Sūtra* Fasc. 77).
  - **`Draft` (Unverified AI Draft)**: Automatically quarantined from prompt few-shot hints, Morpheme Concordance aggregation, and NLP training sets until a scholar proofreads and promotes the entry via the inline editor.
- **Zero-Dependency SQLite + FTS5 Indexing & Atomic JSON Sync**: Powered by Node's built-in `node:sqlite` + FTS5 full-text search (with automatic local SSD mirroring to prevent cloud-mount locking on Google Drive or Cloud Run GCS FUSE, atomic JSON write-back for portability, and automated regression tests covering isolation, HMST orthography, phonetic restoration, and live Reader-to-Corpus sync).
- **Multi-Lingual Parallel Text Collation (`Tangut` · `Classical Tibetan` · `Classical Chinese` · `Old Uyghur`)**: Supports structured cross-script parallel editions inside the Corpus (with both **Side-by-Side Multi-Column Collation** and **Stacked Interlinear Gloss** modes, language-track visibility toggles, reference appendices, and FTS5 cross-language search across aligned witnesses such as the Juyongguan Cloud Platform multilingual inscriptions and parallel sūtra translations).
- **Multi-Scholar Philological Apparatus (Competing Interpretations)**: Attach unlimited structured scholarly interpretations directly beneath any canonical Leipzig gloss block—recording scholar name, HMST citation/page/footnote, target morpheme, proposed phonological or syntactic reading, epistemic stance (`Consensus`, `Alternative`, `Critique`, or `Personal Note`), and commentary—all indexed by FTS5.
- **Cross-Monograph Morpheme Concordance Index**: Aggregates all trusted (`Verified` & `Imported`) tokens by headword to display attested `GX2024.11` reconstructions, competing gloss distributions across monographs, source breakdowns, linked scholarly apparatus, and expandable KWIC context examples—with a one-click filter spotlighting morphemes with cross-monograph analytical divergences.
- **Unified Tangut Lexicon & Grammatical Phenomenon Lookup**: Dedicated dictionary workspace supporting both exact and **fuzzy lookup** (diacritic/tone-stripped phonological matching, multi-character decomposition, Chinese glosses, four-corner codes, and K/L/S indices), paired with a sticky, zero-scroll **Segmented Section Switcher Bar** beneath the search input (displaying live hit counts for instant one-click switching between Dictionary Definitions, Grammatical Phenomena, Whole-Corpus Examples, or an Expanded All-Sections view). Results are organized across three structured panels: (1) complete structured entries from Han Xiaomang's *Xixiawen Cidian*—including verification badges, initial class & rhyme, Gong Hwang-cherng and Han reconstructions, Chinese transcriptional counterparts, stroke counts, four-corner & K/L/S codes, radicals, graphic (`〔形〕`) and phonological (`〔音〕`) analyses, full numbered senses (`〔义〕`), nested compound sub-entries (`词`) with their attested primary examples rendered inline via pre-glossed **Leipzig interlinear blocks**, editorial/paleographic notes (`★按`), and clickable original scanned pages across both Han Xiaomang's *Xixiawen Cidian* (4,872 pages across 8 volumes with multi-page jumping) and Li Fanwen's *Jianming Xia-Han Zidian* (730 pages); (2) **automatic grammatical-particle & linguistic-rule detection** cross-referenced against the embedded grammar knowledge base (e.g., `TOP`, `AntiERG`, `FOC/-2DU/-CONC`, directional prefixes, and converbs); and (3) stratified whole-corpus Leipzig examples (`Verified` / `Imported` vs. `Draft`).
- **Private Local Dictionary & Primary-Source Example Suite (BYOD MDX/MDD)**: Includes a reusable local ingestion pipeline (`scripts/build_tangut_dictionaries.py`) that builds an isolated, read-only SQLite + FTS5 dictionary database from a scholar's own local GoldenDict (`.mdx`/`.mdd`) resources—displaying pre-glossed Leipzig alignments inline directly inside the dictionary example browser while keeping AI drafts strictly quarantined in the **`Draft`** tab until verified.
- **Extant Tangut & Khara-Khoto Manuscript Catalog (2024 Edition)**: Includes a local SQLite + FTS5 catalog indexing pipeline (`scripts/build_tangut_catalog_2024.mjs`) for Zhang Enfu's *General Catalog of Extant Tangut and Khara-Khoto Manuscripts (2024 Edition)* (815 pages, 21 major global collections, nearly 20,000 call-number entries), featuring automatic **Cyrillic ↔ Latin homoglyph and Roman-numeral normalization** (so Latin queries like `TK106` or `Inv.5522` transparently match Russian shelfmarks `ТК106` and `Инв.No.5522`).
- **Targeted Grammar Rule Injection**: Stores hundreds of structured grammatical, phonological, lexical, and textual-criticism rules (directional prefixes, verb stem A/B alternation, hierarchical person agreement, inclusory constructions, case postpositions, converbs, Tibetan-Tangut calques, and manuscript variants) in `grammar_kb.json`. When glossing a passage, only rules matching morphemes present in the target sentence are injected, improving morphological accuracy while keeping token consumption minimal.
- **Zero-Token Verified Gloss Memory**: Exact clause hits return instantaneously at zero token cost, and recurring lexical items reuse only **`Verified`** and **`Imported`** corpus conventions (never unreviewed AI drafts).

### 5. Universal Dependencies Syntax Search, Statistics, Tree Visualization & Cross-Linguistic Typology
Accessible directly from both the Home Portal and the Tangut Corpus workspace, Vyutpatti embeds a zero-dependency Universal Dependencies (CoNLL-U) syntactic workbench:
- **Grew-match Pattern Query Engine**: Supports full `pattern { ... }` and `without { ... }` structural queries (matching node `upos`, `lemma`, `form`, `deprel`, `FEATS`, `Gloss`, `LTranslit` regexes, directed dependency edges `H -[obj|obl]-> D`, and linear precedence `A < B` / `A << B`), paired with one-click linguistic presets (OV/VO argument order, postpositional case markers `N-ADP`, adjectival `amod`, genitive `nmod`, oblique `obl+case`, `advcl`, `acl`, and `det`) and live head-final vs. head-initial ratios.
- **Dual-Sūtra & Subcorpus Statistical Comparison**: Compares the two Tangut Buddhist sūtras in `UD_Tangut-MiCA`—*Lotus Sūtra* Ch. 25 (*Guanyin* / *Samantamukha*, 84 sentences) vs. *Avataṃsaka Sūtra* Fasc. 77 (419 sentences)—or any two treebanks across sentence length, Mean Dependency Distance (MDD), head-final rate, non-projectivity, 8-dimension word-order profiles, high-frequency case markers (`deprel=case`), verb argument frames, and clickable UPOS/DEPREL divergence tables (`Δ%`).
- **Publication-Grade Interactive SVG Dependency Tree Visualizer & Round-Trip CoNLL-U I/O**: Renders non-overlapping Bézier dependency arcs with multi-script typography (`Tangut N4694`, `Tiro Devanagari Sanskrit`, `Qomolangma Ume`, `Charis SIL` IPA), light white-paper publication mode vs. dark mode, 10-column token inspection, and one-click exports to **vector `.svg`**, **2× Retina `.png`**, **LaTeX `tikz-dependency`**, and standard **`.conllu`** (fully interoperable with **ArboratorGrew**, **ConlluEditor**, and **Grew-match Web**). Scholars can also upload custom `.conllu` treebanks (e.g., Classical Tibetan, rGyalrong, or externally edited files) directly into the workbench.
- **Cross-Linguistic Sino-Tibetan & Buddhist Indic UD Comparison**: Bundles official Universal Dependencies reference treebanks—**Tangut (`UD_Tangut-MiCA`)**, **Classical Chinese (`UD_Classical_Chinese-Kyoto`)**, **Modern Chinese (`UD_Chinese-GSD`)**, **Sanskrit (`UD_Sanskrit-UFAL`)**, and **Pāli (`UD_Pali-PaliCanon`)**—plus any user-uploaded treebank into a unified 8-parameter typological comparison matrix (`OV`, `SV`, `Postp N-ADP`, `Adj-N`, `Gen-N`, `Dem-N`, `Rel-N`, `V-Aux`) and syntactic complexity dashboard.

### 6. Execution Channels, Multi-Device Sync & Quota Governance
- **Multi-Channel Execution**: Supports zero-API-billing execution via the locally fine-tuned `tangut-glosser` NLP engine and local Antigravity CLI (`agy`, Google AI Ultra / Pro account quota) alongside optional direct Gemini API calls (`Gemini 4 Neon` primary with adaptive `low` / `medium` / `high` thinking depth).
- **Unified Subscription & Billing Monitor**: Periodically monitors active Google AI subscription tier (e.g., Google AI Ultra) and live model quotas separately from direct Gemini API Key billing and Google Cloud Storage usage.
- **Cloud-Backed Library**: Persists all documents, footnotes, phonetic glossaries, notes, HMST rules, grammar rules, and gloss corpora as inspectable JSON and Markdown files in a user-selected directory (Google Drive / iCloud / local disk), with bidirectional Google Cloud Storage sync and Cloud Run deployment for 24/7 cross-device access.

---

## Quick Start

### Prerequisites
- **Node.js** `>= 22` (recommended for built-in `node:sqlite` + FTS5 indexing; gracefully falls back to an in-memory index on Node 20)
- **Python 3** (for local transliteration, offline Tangut reconstruction lookup, OCR helpers, and optional local MLX/dictionary scripts)

### Local Setup
```bash
git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client install
npm --prefix server install
npm run build
npm start
```

Open `http://127.0.0.1:3188` in your browser (or launch `Vyutpatti.app` / `python3 start_vyutpatti.py` on macOS).

### Cloud Run Deployment (Optional)
See [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md) for container deployment with access-password protection and Google Cloud Storage persistence.

---

## Acknowledgments

Vyutpatti builds upon and gratefully acknowledges the open scholarly resources, digital philology platforms, linguistic datasets, and font infrastructures created by the academic and open-source communities:

- **Prof. Dorji Wangchuk (Universität Hamburg)**: For the *Hamburg Manual of Style for Tibetology (HMST)*, which serves as Vyutpatti's living reference for transliteration, citations, and academic formatting.
- **Gu-Jin Wenzi Jicheng (古今文字集成, [ccamc.org](http://ccamc.org))**: For foundational digital lexical indexing, Tangut glyph-to-reconstruction references, and historical phonological data that underpin offline lookup and verification.
- **Tangut Script Annotation Tool ([tinbreaker.github.io/Tangut-Script-Annotation-Tool](https://tinbreaker.github.io/Tangut-Script-Annotation-Tool/))**: For open Tangut textual annotation workflows and lexicographical reference resources.
- **Universal Dependencies — `UD_Tangut-MiCA` ([github.com/UniversalDependencies/UD_Tangut-MiCA](https://github.com/UniversalDependencies/UD_Tangut-MiCA)) & Comparative UD Treebanks (`UD_Classical_Chinese-Kyoto`, `UD_Chinese-GSD`, `UD_Sanskrit-UFAL`, `UD_Pali-PaliCanon`)**: For the annotated Tangut CoNLL-U dependency treebank and official Sino-Tibetan and Indic reference treebanks powering Vyutpatti's Grew-match syntactic search, SVG dependency tree visualization, cross-linguistic typology matrix, and local Tangut NLP training pipeline.
- **Grew / ArboratorGrew & ConlluEditor Ecosystem ([grew.fr](https://grew.fr), [arborator.grew.fr](https://arborator.grew.fr))**: For establishing the CoNLL-U pattern-matching query conventions and collaborative dependency-tree annotation standards that Vyutpatti's syntax workbench interoperates with.
- **`semakosa/tangut-tools` ([github.com/semakosa/tangut-tools](https://github.com/semakosa/tangut-tools))**: Developed by Xun Gong (University of Vienna) and collaborators, providing the `tgtortho` finite-state orthography/phonology library and `GX2024.11` phonological dataset used for unified phonological normalization and model training.
- **DharmaMitra ([dharmamitra.org](https://dharmamitra.org))**: For providing high-accuracy OCR infrastructure for Sanskrit and Classical Tibetan philological materials.
- **FlagRain Tangut OCR ([ocr.flagrain.cn](https://ocr.flagrain.cn))**: For dedicated Optical Character Recognition of typeset Tangut script.
- **Tangut Converter V1.5 Contributors**: For compiling and maintaining the cross-encoding mapping tables bridging Jing Yongshi (`JYS`), Taiwan `tangut`, Taiwan XMXH, Li Fanwen *Xia-Han Zidian* indices (`L08`), and Unicode Tangut.
- **Tangut Phonology, Lexicography & Unicode Font Pioneers**: **Gong Xun** (`GX2024.11` phonological dataset), **Hwang-cherng Gong** (GHC reconstructions), **Li Fanwen** (*Xia-Han Zidian* numbering), **Andrew West** (**BabelStone Tangut** & Unicode Tangut encoding / N4694), and the **Tangut Unicode / Mojikyo** research community.
- **Zhang Enfu (張恩輔) — *General Catalog of Extant Tangut and Khara-Khoto Manuscripts* (2024 Edition, [Academia.edu](https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_))**: For compiling the comprehensive 815-page international bibliography and shelfmark catalog of extant Tangut and Khara-Khoto collections (Russian, Chinese, British, French, Japanese, and global holdings) under the International Khara-Khoto Project.
- **SIL International & Tiro Typeworks**: For the open-licensed **Charis SIL**, **Gentium Plus**, and **Tiro Devanagari Sanskrit** typefaces that ensure complete, tofu-free rendering of IPA, philological combining diacritics, and classical Sanskrit Devanagari.

---

## Postscript

The core function of this reader is to perform automated interlinear annotation on primary textual materials cited within academic literature. Functionally, it embeds dedicated processing modules for Sanskrit, Classical Tibetan, and Tangut directly into the reading environment, paired with interactive philological consultation.

The initial impetus for developing this tool arose from my desire to engage deeply with the French-language linguistic descriptions of Tangut produced by Guillaume Jacques and his research group, early Russian-language monographs on Tangut philology, and Alexander Zorin's recent Russian monographs. Because this coincided with a period of intensive preparation for German examinations, I had no time to undertake systematic French study, and had previously relied on friends fluent in French and Russian to help read this scholarship. Vyutpatti grew directly out of that practical necessity.

At its current stage, the system automatically generates preliminary grammatical glosses and ingests them into a personal corpus. It has not yet been corrected or fine-tuned against my own meticulously annotated gold-standard database; the output still relies entirely on the underlying model's linguistic competence together with embedded reference rules.

In the course of research, I have repeatedly felt the need to systematically collect new insights into the semantics and syntactic functions of Tangut graphs scattered across monographs, journal articles, and footnotes. Within existing scholarship, even an article of modest overall quality may contain an incisive footnote; conversely, a study may cite an invaluable primary example while offering a flawed interpretation of it. Aggregating these dispersed clues into a searchable philological reference—modeled in spirit on Nathan Hill's Tibetan verb lexicon—would be of immense scholarly value.

From a technical standpoint, whereas Handwritten Text Recognition (HTR) for Tangut manuscripts remains genuinely difficult, Optical Character Recognition (OCR) for standardized computer Tangut fonts such as **Tangut N4694** and other common digital typefaces is comparatively tractable: comprehensive recognition and entry extraction can readily yield new lexical inventories. The primary technical bottleneck still to be overcome lies in mixed-script OCR where Tangut graphs are typeset alongside Chinese, German, French, English, Japanese, and the International Phonetic Alphabet (IPA). Yet as artificial intelligence continues to mature, the technical threshold for mixed-script philological recognition is steadily falling, and robust solutions are becoming increasingly feasible.

---

## License

MIT License. See [LICENSE](LICENSE).
