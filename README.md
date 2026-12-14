# Vyutpatti (*vyutpatti* · ཚིག་དོན་རིག་པ།)

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

**Vyutpatti** is an open-source philological reading workbench, automated Leipzig interlinear glossing suite, and structured corpus environment for **Sanskrit**, **Classical Tibetan**, and **Tangut** Buddhist Studies and Historical-Comparative Linguistics.

Its editorial, transliteration, and bibliographical conventions prioritize Dorji Wangchuk, *Hamburg Manual of Style for Tibetology (HMST)*, version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).

---

## Core Architecture & Modules

### 1. Philological Bilingual Reader
- **Paragraph-Aligned Reading**: Pairs source scholarly prose (English, French, German, Russian, Japanese, or Classical Chinese) with Traditional Chinese translation, preserving all Sanskrit IAST diacritics, Classical Tibetan Unicode / EWTS Wylie, and Tangut Unicode (`Tangut N4694`) without script corruption.
- **Synchronized Apparatus & Pagination**: Extracts OOXML Word (`footnotes.xml` / `endnotes.xml`) and PDF footnotes/endnotes into a synchronized side apparatus pane (`[^n]`) while tagging every paragraph with its exact source page number.
- **Hierarchical Navigation & Personal Apparatus**: AI-assisted and manually editable section outlines, automatic last-read position restoration, paragraph bookmarks, inline annotations, nested folders, and custom research tags.
- **Cross-Document Knowledge Base & Literature Review**: Full-text retrieval and synthesis across imported monographs, journal articles, blogs, and personal notes, organizing research history chronologically and thematically in accordance with HMST conventions.

### 2. Automated Leipzig Interlinear Glossing (`Sanskrit · Classical Tibetan · Tangut`)
All primary-language citations—whether glossed inline inside a paper or processed in the dedicated Gloss Studio—strictly adhere to the **Leipzig Glossing Rules** (`\num`, `\ex`, `\gla`, `\glb`, `\glc`, `\ft`) with deterministic 1-to-1 token alignment validation:
- **Self-Contained Philological Engine**: Built-in local preprocessing handles space-free Classical Tibetan Unicode ↔ hyphenated EWTS Wylie conversion, Devanagari ↔ IAST transliteration, offline Tangut reconstruction lookup (`GX2024.11` / Gong Hwang-cherng readings), and pure OCR bridges (DharmaMitra OCR for Sanskrit/Tibetan; FlagRain OCR for Tangut) without invoking external dictionary billing APIs.
- **Publication-Ready 1-Click Exports**:
  - **LaTeX (`ExPex`)**: Compiles directly to `\ex ... \begingl \gla ... \glb ... \glc ... \endgl \xe` with `\textsc{...}` small-caps morphological abbreviations.
  - **Obsidian (`obsidian-ling-gloss`)**: Outputs clean fenced ```` ```gloss ```` blocks ready for immediate rendering inside Obsidian research vaults.
  - **Typst (`typst.app` / `@preview/leipzig-glossing:0.5.0`)**: Exports ready-to-compile `#example((...))` calls with `#smallcaps[...]` grammatical tags.

### 3. Tangut Corpus & Embedded Grammar Knowledge Base
- **Searchable Tangut Corpus**: Indexes aligned Leipzig interlinear sentences extracted from reference grammars and philological articles, searchable by Tangut character, phonological reconstruction, grammatical abbreviation (`PFV`, `ERG`, `CVB`, `NMLZ`, etc.), translation, or source publication.
- **Targeted Grammar Rule Injection**: Stores structured grammatical descriptions (directional prefixes, verb stem A/B alternation, hierarchical person agreement, case postpositions, converbs, and syntactic particles) in `grammar_kb.json`. When glossing a passage, only the rules matching morphemes present in the target sentence are injected, improving morphological accuracy while keeping token consumption minimal.
- **Zero-Token Local Gloss Memory**: Previously glossed clauses return instantaneously at zero token cost, and recurring lexical items reuse established corpus conventions.

### 4. Execution Channels, Multi-Device Sync & Quota Governance
- **Dual-Channel Execution**: Supports zero-API-billing execution via the local Antigravity CLI (`agy`, Google AI Ultra / Pro account quota) alongside optional direct Gemini API calls with adaptive thinking depth (`low` / `medium` / `high`).
- **Unified Quota & Billing Monitor**: Periodically checks subscription status and live model quota alongside separate tracking of Gemini API Key token spend and Google Cloud Storage usage.
- **Cloud-Backed Library**: Stores all documents, footnotes, notes, HMST rules, grammar rules, and gloss corpora as inspectable JSON and Markdown files in a user-selected directory (Google Drive / iCloud / local disk), with optional bidirectional Google Cloud Storage sync and Cloud Run deployment for cross-device access.

---

## Quick Start

### Prerequisites
- **Node.js** `>= 20`
- **Python 3** (for built-in local transliteration, offline Tangut reconstruction lookup, and OCR helpers)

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
See [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md) for container deployment with password protection and Google Cloud Storage persistence.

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
