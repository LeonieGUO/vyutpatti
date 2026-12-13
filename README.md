<p align="center">
  <img src="client/public/vyutpatti-cover.jpg" alt="Vyutpatti" width="140" style="border-radius: 24px;" />
</p>

<h1 align="center">Vyutpatti (व्युत्पत्ति)</h1>

<p align="center">
  <strong>Bilingual Academic Reader &amp; NotebookLM-Style Knowledge Base for Buddhist Studies, Tibetology, Indology &amp; Historical Linguistics</strong><br/>
  專為梵語、古典藏語、西夏語佛教研究與歷史比較語言學打造的學術閱讀器與知識庫（由 Gemini API 驅動）<br/>
  <sub>Latest Release: <strong>v1.20.0</strong></sub>
</p>

---

## ✨ Core Features / 核心功能

- **Strict Paragraph-by-Paragraph Bilingual Reading & Minimalist Dual-Bar UI (嚴格一段一譯與清爽雙工具列)**
  - Vertical alternating layout by default, with 1-click toggle to Side-by-Side (左右雙欄), Source Only, or Translation Only in the sleek **Bottom Reading Control & System Utility Bar** — keeping the top header calm and distraction-free.
  - Inline editing of both source & translation with automatic Markdown sync, plus **Obsidian-glass dark** (*VākBod* aesthetic), **Ivory**, and **Sepia** paper themes.
- **Reader Outline Sidebar, Manual TOC Editing & Reading Position Memory (章節目錄側欄、人工校訂與閱讀進度記憶)**
  - Collapsible left Reader Sidebar with AI hierarchical chapter/subsection recognition (with smart auto-retry & full manual editing/reordering), bookmark list tab, and automatic per-document reading position memory.
  - Drag-and-drop reordering for folders and documents in the library sidebar.
- **Living HMST Priority Style Guide Engine (動態 HMST 最高優先學術體例標準)**
  - Links directly to your living *Hamburg Manual of Style for Tibetology (HMST)* document (`style_guide.json`) and automatically enforces HMST as the #1 priority standard across Literature Reviews, bibliography generation, citation titling, Sanskrit/Tibetan transliteration, footnotes, and Q&A.
  - Supports **periodic in-place PDF updates**: upload a newer HMST version without losing bookmarks/notes, auto-detect the new release date, and refresh all rules across every synced device.
- **Zero-Token Bridge: Antigravity × Gemini Web (零 API Token 處理橋接中心)**
  - Extracts PDF pages (macOS native PDFKit) and Word `.docx` text completely locally at $0 API cost.
  - Hand off full monographs or custom instructions to **Antigravity** (parallel zero-token processing + direct library write-back) or copy pre-packed HMST-aware prompts to **Gemini Web (`gemini.google.com`)** and paste replies straight back into Vyutpatti for automatic bilingual parsing.
- **Custom User Tag Library & Starred Collections (自訂學術標籤庫與收藏管理)**
  - Replace generic auto-labels with your own curated taxonomy (e.g., `西夏佛教`, `藏地聲明學`, `嘉絨語語言學`, `藏語語言學`, `藏傳佛教-寧瑪派`) with ★ starred pinning, 6 scholarly color tones, global rename synchronization, inline paper tagging, and instant sidebar filtering.
- **Synchronized Footnotes & Endnotes Box + Exact Original Page Numbers (右側同步腳註／尾注與原始頁碼)**
  - Dedicated right-side synchronized Footnotes & Endnotes panel with clickable inline superscript badges and bidirectional body ↔ note scrolling.
  - Automatic `原文 第 N 頁` page badges on every paragraph for both **PDF** and native **OOXML `.docx`** (parsing native page breaks, `footnotes.xml`, and `endnotes.xml`).
- **Native Complex-Script Typography, VākBod OCR & Low-Token Leipzig Gloss (古文字排版、OCR 與萊比錫語法標註)**
  - Exact `unicode-range` routing & zero-letter-spacing shaping for **Classical Tibetan** (`Kailasa` / bundled `Qomolangma-Betsu.ttf`), **Sanskrit Devanagari & IAST**, and **Tangut** (bundled `Tangut_N4694_V17.ttf`) — zero dotted-circle rendering glitches.
  - Publication-grade borderless auto-wrapping **Leipzig Interlinear Gloss** (` ```gloss ` with `\ex`, `\gla`, `\glb`, `\glc`, `\ft`), integrating OCR-only pipelines (MITRA BDRC / Surya / FlagRain Tangut OCR), local zero-token transliteration + offline Tangut lexicon lookup, and ultra-low-token Gemini morphological glossing right inside any paragraph or in the dedicated **Gloss Studio**.
- **Seamless Auto-Continue Full-Document Import & Translation (全格式拖拽匯入與內部自動續譯)**
  - Drag and drop **PDF (`.pdf`)**, **Word (`.docx` / `.doc`)**, **Bilingual Markdown (`.md`)**, or **Foreign Plain Text (`.txt`)** directly onto the window.
  - Internal automatic 5-page PDF batch continuation (`pdf-lib`) and chunked Word/Text/URL translation — translates an entire academic monograph end-to-end without manual clicking.
  - **HMST Academic Citation Auto-Titling**: AI formats imported papers following Dorji Wangchuk’s *Hamburg Manual of Style for Tibetology (HMST)*, with manual inline renaming anytime.
  - Built-in **DW's Blogs** RSS/JSON feed reader & 1-click bilingual translator (*Sudharma Blog* & *Philologia Tibetica*).
- **Literature Review & Exegetical History Studio (文獻綜述與考釋史工作台)**
  - Select any subset of papers or folders to generate a chronological exegetical history (考釋史), academic genealogy (學術譜系), scholar-by-scholar core arguments (what they critique vs. emphasize), consensus vs. divergences, evidence strength, and thematic classifications (Buddhist Studies / Linguistics) with standard `中文通行譯名（外文原名）` naming.
- **5 Specialized Gemini Scholar Tutor Modes (五大 Gemini 學術助教模式)**
  - Click any paragraph or highlight any Sanskrit/Tibetan/Tangut phrase to ask Gemini with automatic surrounding context:
    1. **快速段落解惑 (Quick Breakdown)**
    2. **語文學與詞源剖析 (Philology & Historical-Comparative Etymology)**
    3. **深度學術輔導模式 (Exhaustive Graduate-Seminar Exposition)**
    4. **原典逐詞 Gloss (Strict 5-line ` ```gloss ` + Syntactic Analysis)**
    5. **聯網學術溯源 (Google Search Grounding with verifiable citations)**
- **Bookmarks, Handwritten Notes & NotebookLM-Style Knowledge Base (書籤筆記與全書庫知識庫)**
  - Bookmark & annotate any paragraph with Markdown + `#tags`, write standalone notes inside **「我的筆記與書籤」**, and export clean bilingual `.md` or Obsidian study notes.
  - Multi-document NotebookLM-style synthesis with `[S1 §4]` inline source links, instant full-text search across Sanskrit/Tibetan/Tangut/Chinese/notes, and optional 1-click sync to **Google Cloud Gemini File Search Store** (`models/gemini-embedding-2`).
- **Cloud Storage, Real-Time Sync & Smart Billing/Quota Monitor (雲端託管、即時同步與帳單額度監控)**
  - Real-time SSE sync (`/api/events`) across all devices + automatic `inbox/` drop-folder scanning + macOS Google Drive / iCloud Drive 1-click library binding.
  - Built-in **Google Cloud & Gemini API Usage Monitor** with runtime `gcloud` billing auto-detection, monthly free-credit / budget progress bar, and post-credit overage calculation.
  - Production **Dockerfile** & 1-click **Google Cloud Run** deployment with passcode protection (`VYUTPATTI_ACCESS_PASSWORD`) and persistent GCS volume mount (see [CLOUD_DEPLOY.md](./CLOUD_DEPLOY.md)).

---

## 🚀 Quick Start / 本地啟動

### Prerequisites
- Node.js >= 20
- A Google Gemini API Key from [Google AI Studio](https://aistudio.google.com/)

### Install & Run

```bash
git clone https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti

npm install
npm --prefix server install
npm --prefix client install

# Build & Start (http://localhost:3188)
npm run build
npm start
```

For development with hot reload (`http://localhost:5173`):
```bash
npm run dev
```

Open `http://localhost:3188`, click the **Settings (⚙️)** icon in the top right, and enter your **Gemini API Key** (or set `GEMINI_API_KEY` in `.env`).

---

## ☁️ 24/7 Cloud Deployment (Google Cloud Run)

Deploy your own password-protected 24/7 cloud instance accessible from iPad, iPhone, and any browser — backed by a persistent Google Cloud Storage bucket:

See [CLOUD_DEPLOY.md](./CLOUD_DEPLOY.md) for the 3-minute setup with `./deploy_cloud_run.sh`.

---

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `react-markdown`, `remark-gfm`, `lucide-react`
- **Backend**: Node.js, Express, TypeScript, `@google/genai` (Interactions API + Google Search Grounding + File Search Stores), `pdf-lib`, `mammoth`

## 📄 License & Font Attribution

- Source code is licensed under the [MIT License](./LICENSE).
- Bundled open philological fonts under `client/public/fonts/`:
  - `Qomolangma-Betsu.ttf` (Tibetan Umê script)
  - `Tangut_N4694_V17.ttf` (Tangut Unicode script)
