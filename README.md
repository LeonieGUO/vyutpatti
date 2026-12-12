<p align="center">
  <img src="client/public/vyutpatti-cover.jpg" alt="Vyutpatti" width="140" style="border-radius: 24px;" />
</p>

<h1 align="center">Vyutpatti (व्युत्पत्ति)</h1>

<p align="center">
  <strong>Bilingual Academic Reader &amp; NotebookLM-Style Knowledge Base for Buddhist Studies, Tibetology, Indology &amp; Historical Linguistics</strong><br/>
  專為梵語、古典藏語、西夏語佛教研究與歷史比較語言學打造的雙語學術閱讀器與知識庫（由 Gemini API 驅動）
</p>

---

## ✨ Core Features / 核心功能

- **Strict Paragraph-by-Paragraph Bilingual Reading (嚴格一段原文、一段繁體中文)**
  - Vertical alternating layout by default, with 1-click toggle to Side-by-Side (左右雙欄), Source Only, or Translation Only.
  - Inline editing of both source & translation with automatic Markdown sync.
  - Obsidian-glass dark aesthetic (inspired by *VākBod*) + optional Ivory & Sepia paper themes.
- **Native Complex-Script Philological Typography (梵／藏／西夏古文字排版與逐詞對照)**
  - Exact `unicode-range` routing & zero-letter-spacing shaping for **Classical Tibetan** (`Kailasa` / bundled `Qomolangma-Betsu.ttf`), **Sanskrit Devanagari & IAST**, and **Tangut** (bundled `Tangut_N4694_V17.ttf`) — zero dotted-circle rendering glitches.
  - Built-in renderer for ` ```gloss ` fenced interlinear gloss blocks (`\ex`, `\gla`, `\glb`, `\glc`, `\ft`) with token-alignment verification and 1-click Obsidian copy.
- **Multi-Format Drag-and-Drop Import & Section-by-Section Translation (全格式拖拽匯入與分節轉譯)**
  - Drag and drop **PDF (`.pdf`)**, **Word (`.docx` / `.doc`)**, **Bilingual Markdown (`.md`)**, or **Foreign Plain Text (`.txt`)** directly onto the window.
  - Automatic PDF page-slice batching (`pdf-lib`) & chunked text translation so long academic papers are translated faithfully with zero omissions.
  - **HMST Academic Citation Auto-Titling**: AI automatically formats imported papers following Dorji Wangchuk’s *Hamburg Manual of Style for Tibetology (HMST)*, with manual inline renaming anytime.
  - Built-in **DW's Blogs** RSS/JSON feed reader & 1-click bilingual translator (*Sudharma Blog* & *Philologia Tibetica*).
- **5 Specialized Gemini Scholar Tutor Modes (五大 Gemini 學術助教模式)**
  - Click any paragraph or highlight any Sanskrit/Tibetan/Tangut phrase to ask Gemini with automatic surrounding context:
    1. **快速段落解惑 (Quick Breakdown)**
    2. **語文學與詞源剖析 (Philology & Historical-Comparative Etymology)**
    3. **深度學術輔導模式 (Exhaustive Graduate-Seminar Exposition)**
    4. **原典逐詞 Gloss (Strict 5-line ` ```gloss ` + Syntactic Analysis)**
    5. **聯網學術溯源 (Google Search Grounding with verifiable citations)**
- **Bookmarks, Handwritten Notes & Dedicated Notes Folder (書籤、手寫筆記與筆記資料夾)**
  - Bookmark & annotate any paragraph with Markdown + `#tags`, or write standalone synthesis notes inside the dedicated **「我的筆記與書籤」** folder.
  - Export clean bilingual `.md` or Obsidian-compatible study notes `.md` with `> [!tip]` and `> [!note]-` callouts.
- **NotebookLM-Style Cross-Document Knowledge Base (全書庫知識庫與檢索)**
  - Multi-document source checkboxes (including your personal notes & standalone notes!), cross-paper AI synthesis with `[S1 §4]` inline source links, instant full-text search across Sanskrit/Tibetan/Tangut/Chinese/notes, and optional 1-click sync to **Google Cloud Gemini File Search Store** (`models/gemini-embedding-2`).
- **Cloud Storage, Real-Time Multi-Device Sync & Usage Monitor (雲端託管、即時同步與用量監控)**
  - Real-time SSE sync (`/api/events`) across all devices + automatic `inbox/` drop-folder scanning + macOS Google Drive / iCloud Drive 1-click library binding.
  - Built-in **Google Cloud & Gemini API Usage Monitor** tracking per-call tokens and estimated cost.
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
