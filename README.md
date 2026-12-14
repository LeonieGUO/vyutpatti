<p align="center">
  <img src="client/public/vyutpatti-cover.jpg" alt="Vyutpatti" width="120" style="border-radius: 20px;" />
</p>

<h1 align="center">Vyutpatti · व्युत्पत्ति · ངེས་ཚིག</h1>

<p align="center">
  <strong>Philological Reading Environment, Leipzig Interlinear Glossing Workbench &amp; Research Corpus for Indology, Tibetology, Tangutology &amp; Historical-Comparative Linguistics</strong><br/>
  面向梵語、古典藏語、西夏語文獻學、佛教研究與歷史比較語言學的雙語對照閱讀與語法標註工具<br/>
  <sub>Version <strong>1.24.0</strong> · MIT License</sub>
</p>

---

## Scope & Philological Design

*Vyutpatti* (Skt. *vyutpatti*, Tib. *nges tshig* / *sbyar ba*, "etymological derivation and grammatical analysis") is a local-first, cloud-syncable reading and annotation environment designed for working with primary sources and secondary scholarship in **Sanskrit**, **Classical Tibetan**, and **Tangut (西夏語)** within Buddhist Studies, Tibetology, Indology, and Sino-Tibetan / Indo-European historical linguistics.

Rather than treating academic PDFs and Word manuscripts as flat text, Vyutpatti preserves **paragraph-level source–translation correspondence**, **original page foliation/pagination (`p. N`)**, **synchronized footnote/endnote apparatus**, **strict Leipzig Interlinear Glossing**, and **Hamburg Manual of Style for Tibetology (HMST)** orthographic and bibliographic conventions.

---

## 1. Leipzig Interlinear Glossing (Sanskrit · Classical Tibetan · Tangut)

All primary-text glosses embedded in papers or generated in the dedicated **Leipzig Gloss Studio** conform strictly to the **Leipzig Glossing Rules** (Comrie, Haspelmath & Bickel), maintaining verified 1:1 token alignment across original script (`\gla`), transliteration or phonological reconstruction (`\glb`), morphological gloss (`\glc`), and idiomatic translation (`\ft`).

### Script & Philological Conventions

| Language / Script | Orthographic & Transliteration Representation | Morphological & Reconstruction Layer |
| :--- | :--- | :--- |
| **Classical Tibetan** (`U+0F00–U+0FFF`) | EWTS (Extended Wylie Transliteration Scheme) ↔ space-free Unicode Tibetan with standard *tsheg* (`་`) and clause-final *shad* (`།`); zero dotted-circle rendering defects via `Kailasa` / `Qomolangma-Betsu.ttf`. | Hyphenated word-level EWTS (`rab-tu-byung-ba'i`), case enclitics (`GEN`, `ERG`, `DAT`, `LOC`, `ABL`, `TERM`), nominalizers (`NP`), topic/focus (`TOP`, `FOC`), converbs (`CVB`), auxiliaries (`AUX`), and sentence-final particles (`SFP`). |
| **Sanskrit** (`U+0900–U+097F` & IAST) | Devanāgarī and IAST with full diacritics (`ā ī ū ṛ ṝ ḷ ṃ ḥ ṅ ñ ṭ ḍ ṇ ś ṣ`). | External/internal *sandhi* resolution, nominal compound (*samāsa*) segmentation (*tatpuruṣa*, *bahuvrīhi*, *karmadhāraya*, *dvandva*), and verbal root/voice/tense-mood morphology. |
| **Tangut / 西夏語** (`U+17000–U+187FF`) | Unicode Tangut rendered with bundled `Tangut_N4694_V17.ttf`; compatible with local Tangut lexicon lookup and Tibetan–Tangut–Chinese parallel collation. | Phonological reconstructions following Gong Xun (`GX2024.11`) / Gong Hwang-cherng (`GHC`), directional verbal prefixes, agreement suffixes, and grammatical postpositions. |

### One-Click Export to LaTeX, Obsidian & Typst

Every rendered interlinear gloss block includes single-click copy targets for standard linguistic typesetting and note-taking pipelines:

#### 1) Obsidian (`obsidian-ling-gloss` fenced `gloss` block)

````markdown
```gloss
\num 第 1 句
\ex རབ་ཏུ་བྱུང་བའི་ཆོས་ནི་བདུད་ཀྱི་འཁོར་མེད་པར་བྱེད་ཅིང་།
\gla རབ་ཏུ་བྱུང་བའི་ ཆོས་ ནི་ བདུད་ ཀྱི་ འཁོར་ མེད་པར་ བྱེད་ ཅིང་།
\glb rab-tu-byung-ba'i chos ni bdud kyi 'khor med-par byed cing/
\glc 出家(pra-vraj)-GEN 法 -TOP 魔羅 -GEN 眷屬 無-NP-TERM 作 -CVB
\ft “出家之法能令魔羅眷屬消滅，”
```
````

#### 2) LaTeX (`ExPex` package)

```latex
\ex
% རབ་ཏུ་བྱུང་བའི་ཆོས་ནི་བདུད་ཀྱི་འཁོར་མེད་པར་བྱེད་ཅིང་།
\begingl
\gla རབ་ཏུ་བྱུང་བའི་ ཆོས་ ནི་ བདུད་ ཀྱི་ འཁོར་ མེད་པར་ བྱེད་ ཅིང་། //
\glb rab-tu-byung-ba'i chos ni bdud kyi 'khor med-par byed cing/ //
\glc 出家(pra-vraj)-GEN 法 -TOP 魔羅 -GEN 眷屬 無-NP-TERM 作 -CVB //
\glft 「出家之法能令魔羅眷屬消滅，」 //
\endgl
\xe
```

#### 3) Typst (`typst.app` & local Typst via `@preview/leipzig-glossing:0.5.0`)

```typst
#import "@preview/leipzig-glossing:0.5.0": example

#example((
  header: [第 1 句: རབ་ཏུ་བྱུང་བའི་ཆོས་ནི་བདུད་ཀྱི་འཁོར་མེད་པར་བྱེད་ཅིང་།],
  source: ([རབ་ཏུ་བྱུང་བའི་], [ཆོས་], [ནི་], [བདུད་], [ཀྱི་], [འཁོར་], [མེད་པར་], [བྱེད་], [ཅིང་།]),
  transliteration: ([rab-tu-byung-ba'i], [chos], [ni], [bdud], [kyi], ['khor], [med-par], [byed], [cing/]),
  morphemes: ([出家(pra-vraj)-#smallcaps[gen]], [法], [-#smallcaps[top]], [魔羅], [-#smallcaps[gen]], [眷屬], [無-#smallcaps[np]-#smallcaps[term]], [作], [-#smallcaps[cvb]]),
  translation: [“出家之法能令魔羅眷屬消滅，”],
))
```

*(Multi-clause passages automatically split into numbered gloss units and can be exported individually per clause or batched across an entire passage from Gloss Studio.)*

---

## 2. HMST Style Enforcement (Hamburg Manual of Style for Tibetology)

Vyutpatti maintains a structured, editable style sheet (`style_guide.json`) derived from Dorji Wangchuk's *Hamburg Manual of Style for Tibetology (HMST)* and enforces it as the primary normative reference across:

- **Citation & Title Formatting**: Imported monographs, articles, and blog essays are titled in HMST bibliographic style, with inline manual override.
- **Transliteration & Orthography**: Enforces HMST conventions for Tibetan EWTS capitalization, Sanskrit IAST, text titles, primary-source sigla, and critical apparatus notation.
- **Periodic In-Place Updates**: Newer revisions of the HMST PDF can be uploaded in place (`replace-pdf`) without losing existing bookmarks, notes, or cross-references, automatically refreshing extracted rules.

---

## 3. Textual Apparatus, Pagination & Reading Interface

- **Strict Paragraph-by-Paragraph Alignment**: Alternating vertical layout (`vertical`) with instant switching to side-by-side (`split`), source-only, or translation-only views, plus inline editing synchronized to `bilingual.md`.
- **Exact Source Pagination**: Retains original `原文 第 N 頁` page badges on each paragraph for both PDF documents and native OOXML `.docx` manuscripts (parsing Word explicit/rendered page breaks).
- **Synchronized Footnotes & Endnotes Panel**: Extracts OOXML `word/footnotes.xml` and `word/endnotes.xml` as well as PDF page-bottom notes into a right-hand synchronized apparatus column linked bi-directionally to inline markers (`[^1]`, `[^e1]`).
- **Outline Navigation & Reading State**: Collapsible left outline panel supporting AI structural heading detection with manual hierarchical editing, bookmark index, and per-document reading position persistence.
- **Complex-Script Typography**: Isolated `unicode-range` font routing with zero letter-spacing for Indic, Tibetan, and Tangut clusters (`Gentium Plus`, `Noto Serif TC`, `Kailasa` / `Qomolangma-Betsu.ttf`, `Kohinoor Devanagari`, `Tangut_N4694_V17.ttf`).

---

## 4. Philological Querying, Exegetical History & Research Corpus

- **Paragraph-Level Analysis**: Five domain-specific query modes with surrounding paragraph context:
  1. **Quick Breakdown** — syntactic and argumentative structure.
  2. **Philology & Historical-Comparative Etymology** — root/stem derivation, *Mahāvyutpatti* Sanskrit–Tibetan equivalences, and Tangut–Tibetan–Chinese cognate comparison.
  3. **Seminar Commentary** — exhaustive conceptual and doxographical exposition.
  4. **Interlinear Gloss** — on-demand 5-line Leipzig ```` ```gloss ```` generation.
  5. **Grounded Verification** — citation and secondary-literature verification via Google Search grounding.
- **Exegetical History & Literature Review Studio (考釋史與文獻綜述)**: Compiles chronological and thematic syntheses across selected papers (translation studies, philology, doctrinal analysis, or historical linguistics), summarizing each scholar's core thesis, objects of critique, evidentiary weight, and consensus vs. open debates, with standard `中文通行譯名（Original Name）` author formatting and HMST bibliography.
- **Corpus Indexing, Notes & Custom Taxonomy**: User-defined disciplinary tag library (e.g., `西夏佛教`, `藏地聲明學`, `嘉絨語語言學`, `藏語語言學`, `藏傳佛教-寧瑪派`), paragraph bookmarks and Markdown notes, standalone research notes, full-text corpus search, and optional Google Gemini File Search Store synchronization.
- **Direct `@Gemini` Account Execution**: Connects directly to your Google/Gemini account via official `@google/gemini-cli` OAuth (or Antigravity CLI `agy`), prioritizing Gemini models at zero API token billing for full-document translation and batch Leipzig glossing, with optional fallback to the Gemini Interactions API (`gemini-4-neon`) and adaptive thinking depth (`low` / `medium` / `high`).

---

## 5. Installation & Usage

### Prerequisites

- **Node.js** `>= 20`
- Either:
  - **Direct Google / Gemini Account (Zero API Billing)**: Official [`@google/gemini-cli`](https://github.com/google-gemini/gemini-cli) signed in via Google OAuth (`npm install -g @google/gemini-cli && gemini`), **or**
  - **Gemini API Key**: Obtain a key from [Google AI Studio](https://aistudio.google.com/) and enter it in Settings (or `.env` as `GEMINI_API_KEY`).

### Local Build & Run

```bash
git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti

npm install
npm --prefix server install
npm --prefix client install

npm run build
npm start
```

Open `http://localhost:3188` in your browser. For hot-reload development (`http://localhost:5173`):

```bash
npm run dev
```

### Multi-Device Storage & Cloud Deployment

- **Local / Cloud Drive Sync**: Bind the library directory (`Vyutpatti-Library/`) to Google Drive, iCloud Drive, or a local folder; supports automatic `inbox/` folder scanning, real-time SSE synchronization (`/api/events`), and timestamp-aware bidirectional Google Cloud Storage sync with downgrade protection.
- **Google Cloud Run**: Deploy a passcode-protected (`VYUTPATTI_ACCESS_PASSWORD`) instance backed by a GCS bucket; see [CLOUD_DEPLOY.md](./CLOUD_DEPLOY.md).

---

## Technical Architecture

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `react-markdown`, `remark-gfm`, `lucide-react`
- **Backend**: Node.js, Express, TypeScript, `@google/genai` (Interactions API, Search Grounding, File Search Stores), `@google/gemini-cli` OAuth runner, `pdf-lib`, `mammoth` + native OOXML XML parser (`word/document.xml`, `word/footnotes.xml`, `word/endnotes.xml`)

---

## License & Font Attribution

- Source code: [MIT License](./LICENSE)
- Bundled open philological fonts (`client/public/fonts/`):
  - `Qomolangma-Betsu.ttf` (Tibetan Umê script)
  - `Tangut_N4694_V17.ttf` (Tangut Unicode script)
