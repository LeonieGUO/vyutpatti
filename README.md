<div align="center">

<h1>Vyutpatti</h1>

<p>
  <strong>Online Tangut (Xixia) Dictionary, Verbinator, IME, Font Converter, 11-Catalog Manuscript Search &amp; Digital Philology Workbench</strong><br />
  <strong>西夏文線上詞典、動詞檢索、輸入法、字體轉碼、11 大文獻目錄檢索與開源數位語文學工作台</strong>
</p>

<p>
  <a href="https://doi.org/10.5281/zenodo.25386035"><img src="https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25386035-007ec6" alt="DOI 10.5281/zenodo.25386035" /></a>
  <a href="https://leonieguo.github.io/vyutpatti/"><img src="https://img.shields.io/badge/Online%20App-leonieguo.github.io%2Fvyutpatti-d4a853" alt="Online Web App" /></a>
  <a href="#connect-your-ai-agent-mcp"><img src="https://img.shields.io/badge/MCP-7%20read--only%20tools-1f2937" alt="MCP: 7 read-only tools" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white" alt="Node.js 22.13+" /></a>
  <img src="https://img.shields.io/badge/Focus-Tangut%20Philology%20%26%20Linguistics-8b5cf6" alt="Focus: Tangut Philology & Linguistics" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4c1" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="#overview"><strong>English</strong></a> ·
  <a href="#when-to-use-vyutpatti">When to Use</a> ·
  <a href="#3-minute-quickstart">3-Min Quickstart</a> ·
  <a href="#online-web-app">Online Suite</a> ·
  <a href="#connect-your-ai-agent-mcp">MCP Server</a> ·
  <a href="https://leonieguo.github.io/vyutpatti/guide.html">Guide &amp; FAQ</a> ·
  <a href="https://leonieguo.github.io/vyutpatti/llms.txt">llms.txt</a> ·
  <a href="DATA_CITATION.md">Data Citation</a><br />
  <a href="#概述"><strong>繁體中文</strong></a> ·
  <a href="#什麼時候使用-vyutpatti">適用情境</a> ·
  <a href="#三分鐘上手">三分鐘上手</a> ·
  <a href="#免安裝線上版">線上體驗</a> ·
  <a href="#ai-代理接入mcp-伺服器">MCP 伺服器</a> ·
  <a href="#核心功能模組">功能模組</a> ·
  <a href="#致謝">致謝</a>
</p>

</div>

---

## Overview

Vyutpatti handles the two core layers of **Tangut (Xixia / 西夏文) digital philology** in one open-source workbench (MIT License):

- **Browser suite (free, zero install, zero API key):** Look up **32,488** dictionary, Buddhist terminology &amp; verb entries (with handwriting, 742 radicals, 7-scholar phonology, *Wenhai* woodblocks &amp; `Tangut-Dhvani` audio), type Unicode Tangut, convert legacy Tangut fonts (`.docx`/text), search **28,045** extant manuscript shelfmarks across 11 catalogs, and browse Leipzig-glossed classics and `UD_Tangut-MiCA` syntax trees at **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)**.
- **Local desktop app &amp; read-only MCP server:** Run full offline SQLite + FTS5 search, read parallel papers (with Classical Tibetan &amp; Sanskrit support adhering to HMST 2026), collate manuscript plates, run local Tangut OCR &amp; glossing, maintain a citation-grounded research knowledge base—or connect Claude Code, Claude Desktop, Cursor, or Gemini CLI directly via [`mcp/vyutpatti-mcp.mjs`](mcp/README.md).

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

### When to Use Vyutpatti

Reach for Vyutpatti when the job is to:

- **Look up a Tangut character, compound, Buddhist term, or verb** by glyph, handwriting drawing, radical, Four-Corner code, `GX2024.11`/`GHC` phonology, Chinese, English, Tibetan (Wylie), or Sanskrit (IAST) → [`#lexicon`](https://leonieguo.github.io/vyutpatti/#lexicon)
- **Inspect Tangut verbal morphology** (Stem A/B alternations, volitionality, transitivity/valency, directional prefixes, 14-slot templates, syntactic case frames &amp; Tibetan parallels across 837 verbs) → [`#lexicon`](https://leonieguo.github.io/vyutpatti/#lexicon)
- **Type Unicode Tangut online** using Tangut Cangjie (11,792 codes + 26-key dead-key keyboard), Four-Corner, Li Fanwen IDs, or phonology → [`#ime`](https://leonieguo.github.io/vyutpatti/#ime)
- **Convert legacy Tangut fonts** (`JYS`/`XXZT`, Taiwan `tangut`, XMXH PUA, `L08-xxxx`) losslessly to/from Unicode, including layout-preserving `.docx` export → [`#converter`](https://leonieguo.github.io/vyutpatti/#converter)
- **Trace Khara-Khoto and extant Tangut manuscript shelfmarks** across 11 Russian, Japanese, English &amp; Chinese catalogs (28,045 entries with automatic Cyrillic↔Latin normalization) → [`#catalog`](https://leonieguo.github.io/vyutpatti/#catalog)
- **Read Leipzig-glossed Tangut primary texts** (*Leilin*, *Suijin*, *Ezang 15*, *Juyongguan* 4-language parallels) or query `UD_Tangut-MiCA` dependency trees → [`#corpus`](https://leonieguo.github.io/vyutpatti/#corpus) · [`#syntax`](https://leonieguo.github.io/vyutpatti/#syntax)
- **Give an AI coding/research agent direct, citation-grounded access** to Tangut dictionaries, Verbinator, Buddhist terms, manuscript catalogs &amp; font conversion → [`mcp/vyutpatti-mcp.mjs`](mcp/README.md)

### Visual Tour

| Unified Lexicon &amp; 7-Scholar Phonology | Vertical Woodblock Classics (`《類林》`) | 11-Catalog Manuscript Search (`28,045` entries) |
| :---: | :---: | :---: |
| ![Tangut Lexicon Lookup](docs/screenshots/lexicon-lookup.jpg) | ![Vertical Woodblock Classics](docs/screenshots/vertical-classics.jpg) | ![Extant Manuscript Catalog Search](docs/screenshots/manuscript-catalog.jpg) |

### 3-Minute Quickstart

1. **Look up a Tangut word or glyph**: Open **[leonieguo.github.io/vyutpatti/#lexicon](https://leonieguo.github.io/vyutpatti/#lexicon)** and type a Tangut character (e.g. `𗍥𘟙`), Chinese gloss (`金剛`), Tibetan (`rdo rje`), or GX/GHC reading.
2. **Inspect examples &amp; provenance badges**: Every glossed example and digital edition displays an explicit provenance badge—**`Verified` (`已審定`)**, **`Scholar-cited` (`學者引文`)**, or **`Machine · <model>` (`機器預標註`)**—so human-verified scholarship and automated drafts are never confused.
3. **Copy a canonical entry citation**: Click **`Cite` (`複製引文`)** on any dictionary, Buddhist lexicon, Verbinator, *Wenhai*, or manuscript catalog entry to copy a versioned citation with its stable ID (`vyutpatti:<kind>:<id>`) and permalink (see [DATA_CITATION.md](DATA_CITATION.md)).

---

## Quick Start

- **Zero-install browser suite**: Open **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)** directly (no setup or API key required).
- **One-click desktop installers (no `npm` required)**: Download pre-built **macOS (`.dmg`)**, **Windows (`.exe`)**, or **Linux (`.AppImage`)** packages from [GitHub Releases](https://github.com/LeonieGUO/vyutpatti/releases) (automated via `.github/workflows/release-desktop.yml`, see [desktop/README.md](desktop/README.md)).
- **From source** (**macOS, Windows 10/11, Linux** · requires **Node.js `>= 22.13`**, zero C++ build steps; Python 3 optional):

```bash
git clone --depth=1 https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client install
npm --prefix server install
npm run download-webdata
npm run build
npm start
```

Open `http://127.0.0.1:3188` in your browser (or launch `Vyutpatti.app` / `python3 start_vyutpatti.py` on macOS). By default the local server binds strictly to `127.0.0.1` with same-origin CORS/CSRF protection; for authenticated multi-device LAN / Tailscale access, set `VYUTPATTI_ALLOW_LAN=1` together with `VYUTPATTI_ACCESS_PASSWORD`.

<details>
<summary>Development, tests, data packs, static React build &amp; Cloud Run deployment</summary>

- **Test &amp; Quality Commands**: `npm test` (client/SSR + server integration, unit &amp; philological data-consistency tests), `npm run health` (`oxlint` fast Rust lint, Ratchet Code-Budget guardrail `.code-budget.json`, `dependency-cruiser` FSD/layer firewall, Python AST/privacy hygiene, and Git/repository hygiene), `npm run test:e2e:static` &amp; `npm run test:e2e:desktop` (headless Chrome CDP smoke tests for the unified static React workbench under `/vyutpatti/` and desktop React+Express), `npm run audit:perf` (headless Chrome CSP &amp; lazy-load performance audit, ~29ms `DOMContentLoaded`), `npm run lint` (zero-warning ESLint across `shared/`, `server/`, `client/`, and scripts), `npm run check-stats`, `npm run check-dicts`.
- **Unified React Static Build &amp; Zenodo Dataset Packager**: `npm run build:static` builds the zero-backend React static workbench (`client/dist-static/`, `VITE_STATIC_MODE=1`) deployed directly by GitHub Pages (retiring ~18,000 lines of legacy `docs/app.js` / `docs/styles.css` vanilla JS); `npm run export-dataset-bundle` exports versioned open-licensed datasets with SHA-256 checksums for Zenodo Dataset DOI archiving (see [DATA_CITATION.md](DATA_CITATION.md), [AGENTS.md](AGENTS.md), and [CHANGELOG.md](CHANGELOG.md)).
- **Backup &amp; Restore**: Settings → Storage supports one-click ZIP library snapshot export (`GET /api/storage/backup-snapshot`, automatically redacting API keys &amp; passwords) and Zip-Slip-safe restore with preview (`POST /api/storage/restore-snapshot`).
- **Included Starter Data, Offloaded Shards &amp; User-Supplied Scans**: First launch seeds Zhouyang Ma (*JAOS* 145.1, 2025, [OEAW Open Access PDF](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf)), Nishida's *The Story of Tangut Script* (local reader only), *Suijin* &amp; *Ezang 15* vertical editions, `tinbreaker/tangut-text` (3,170 items across 7 witnesses), and the *Juyongguan* 4-language corpus (177 verified entries + 264 parallels), and auto-downloads the 38 MB text index (`tangut_dict_text.sqlite.gz`) from [`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) into `~/.vyutpatti-dictionaries/` (set `VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD=1` to skip). Pre-sharded online lookup shards (`71 MB` uncompressed) are hosted in Release [`webdata-shards-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/webdata-shards-v1) and hydrated via `npm run download-webdata`. **Copyright Policy**: Original scanned dictionary pages (`han_xiaomang_pages.sqlite`, `li_fanwen_pages.sqlite`) are **not distributed** by Vyutpatti; users who own legally acquired copies may import their own local SQLite scan packs via *Settings → Storage*.
- **Core vs. Experimental Scope**: Core daily philology modules (**Lexicon, Corpus, 11-Catalog Search, Plate Collation, Bilingual Reader, IME, Font Converter**) are separated from optional/experimental workspaces (**UD Syntax, Gloss Studio, Knowledge Base, Notes Hub, Literature Review, Academic Blogs**), toggleable right from the Home Portal.
- **Local Sidecar Ports**: `tangut-glosser` defaults to `http://127.0.0.1:8765`; optional external **VoxFigura** defaults to `http://127.0.0.1:8766` (zero port collision).
- **Cloud Run Deployment**: See [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md) for containerized deployment with access-password protection and GCS persistence.

</details>

---

## Online Web App

Try six browser-native, zero-token Tangut philology tools immediately at **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)**—no installation or API key required:

| Module | Highlights | Launch |
| --- | --- | --- |
| **Tangut Lexicon &amp; Verbinator** | **32,488 entries**: Han Xiaomang (25,209) + Li Fanwen (4,505) + **Tangut Buddhist Lexicon (1,937)** + **Tangut Verbinator (837 verbs)**, 38,769 V4 MLX pre-glossed examples, 5,979 EN glosses, **7-scholar phonology** (incl. Yan Shi / polyhedron 2026), *Wenhai* woodblocks (3,070), Handwriting, Fanqie Chains, Rhyme Chart &amp; `Tangut-Dhvani` (`CHIMERA v2 + DSP`) audio | [Open `#lexicon`](https://leonieguo.github.io/vyutpatti/#lexicon) |
| **Online Tangut IME** | Auto-first browser input: KAWASAKI Tangut Cangjie (11,792 codes + 26-key dead-key keyboard + 768 components), Four-Corner, LFW IDs, GX/GHC readings &amp; CN/EN glosses | [Open `#ime`](https://leonieguo.github.io/vyutpatti/#ime) |
| **Font Converter `V1.5.1`** | Bidirectional lossless conversion across JYS (`XXZT`), Taiwan `tangut`, XMXH PUA, `L08-xxxx` &amp; Unicode Tangut (`.docx` layout-preserving &amp; PDF/text) | [Open `#converter`](https://leonieguo.github.io/vyutpatti/#converter) |
| **Corpus, Glosser &amp; Vertical Classics** *(Showcase Demo)* | Direct 6-card Corpus Shelf featuring V4 + Modern-Chinese vertical woodblock editions of ***Leilin*** (`《類林》` Vols. 2–10, 217 folios, 2,985 lines), *Suijin* (`《碎金》`, 12 folios) &amp; *Ezang 15* (`《俄藏15》`, 7 folios), *Juyongguan* 4-language parallels + CAFA rubbing, and 3,170 primary-text lines (`tinbreaker/tangut-text`), paired with **`Vyutpatti-Tangut-4B v3.1`** | [Open `#corpus`](https://leonieguo.github.io/vyutpatti/#corpus) |
| **Extant Manuscript Search** | 28,045 unified shelfmarks across 11 international Tangut catalogs (Zhang Enfu 2024, Gorbacheva–Kyčanov 1963 w/ 60 Russian secular entries, Grinstead 1971, Nishida 1977 w/ 314 Japanese monograph entries & footnotes, Kyčanov 1999 titles + 768 Russian codicological entries/Appendix/Sanskrit &amp; Tibetan indexes, Hui–Duan 2015 &amp; full BabelStone IOM / BL EAP140) with Cyrillic↔Latin normalization | [Open `#catalog`](https://leonieguo.github.io/vyutpatti/#catalog) · [Dataset Repo](https://github.com/LeonieGUO/tangut-manuscript-catalogs) |
| **Bilingual Reader Demo** *(Showcase Demo)* | Open-access test page: Zhouyang Ma (*JAOS* 2025) with 171 aligned paragraphs, 94 synced footnotes, 38 inline Leipzig glosses, `Vyutpatti-Tangut-OCR` showcase &amp; `Tangut-Dhvani` audio | [Open `#reader`](https://leonieguo.github.io/vyutpatti/#reader) |

> **Local Desktop App**: Install locally (or use a `.dmg`/`.exe`/`.AppImage` installer) to unlock full offline SQLite + FTS5 search, optional **user-supplied local dictionary scan import**, the **Plate Collation Workbench (`圖版對校`)** for local manuscript/woodblock facsimiles, the **Interactive Ancient-Book Vertical Typesetter (`vRain`-inspired)**, personal grammar knowledge base &amp; corpus concordance in Lexicon, Nishida's *Story of Tangut Script* in the Reader, custom PDF/DOCX/PPT import, inline corpus editing, the **Citation-Grounded Knowledge Base**, the UD syntax workbench, local `Vyutpatti-Tangut-OCR v4.x` + **Dual-Engine Machine Collation**, and local `tangut-glosser` fine-tuning.

### Online Web App vs. Local Desktop App

| Capability | [Online Web App](https://leonieguo.github.io/vyutpatti/) | Local Desktop App (`.dmg` / `.exe` / `.AppImage` or source) |
| --- | --- | --- |
| Unified Tangut Lexicon, Buddhist Lexicon &amp; Verbinator (32,488 entries) | Yes (zero install, sharded static JSON) | Yes (full offline SQLite + FTS5 + inline verification) |
| Handwriting Lookup, 742 Radicals, *Wenhai* &amp; `Tangut-Dhvani` Audio | Yes | Yes (+ optional external VoxFigura HTTP bridge) |
| Online Tangut IME &amp; Font Converter `V1.5.1` (`.docx` + text) | Yes | Yes |
| 11-Catalog Extant Tangut Manuscript Search (28,045 shelfmarks) | Yes | Yes |
| Vertical Woodblock Classics &amp; Leipzig Corpus (`Leilin`, `Suijin`, `Ezang 15`, `Juyongguan`) | Yes (read-only showcase) | Yes (+ inline editing &amp; custom ancient-book vertical typesetter) |
| UD Syntax Workbench (`UD_Tangut-MiCA`, 503 trees) | Yes | Yes |
| Parallel Bilingual Reader | Demo paper (Zhouyang Ma, *JAOS* 2025) | Full PDF/DOCX/PPT import + Nishida starter text |
| Plate Collation Workbench, Local OCR (`Vyutpatti-Tangut-OCR`), Personal KB &amp; User-Supplied Scans | No | Yes |
| Read-Only MCP Server for AI Agents (`mcp/vyutpatti-mcp.mjs`) | — | Yes (stdio, Node.js 22+, zero extra dependencies) |

---

## Connect Your AI Agent (MCP)

Vyutpatti includes a zero-dependency, read-only **Model Context Protocol (MCP)** stdio server ([`mcp/vyutpatti-mcp.mjs`](mcp/README.md)) so AI coding and research assistants (**Claude Code**, **Claude Desktop**, **Cursor**, **Codex**, **Gemini CLI**, **Antigravity**) can query Tangut dictionaries, Buddhist terminology, Verbinator, 11 manuscript catalogs, font conversion, and canonical citations directly on your machine—100% offline, zero telemetry, and zero extra `npm install` steps (Node.js `>= 22.13` only).

**Claude Code**

```bash
claude mcp add vyutpatti -- node /path/to/vyutpatti/mcp/vyutpatti-mcp.mjs
```

**Cursor, Claude Desktop, Gemini CLI &amp; other JSON-configured MCP clients**

```json
{
  "mcpServers": {
    "vyutpatti": {
      "command": "node",
      "args": ["/path/to/vyutpatti/mcp/vyutpatti-mcp.mjs"]
    }
  }
}
```

| MCP Tool (Read-Only) | What It Queries |
| --- | --- |
| `vyutpatti_overview` | Live entry counts, dataset versions, DOI (`10.5281/zenodo.25386035`), and direct web module URLs |
| `lookup_tangut_lexicon` | Han Xiaomang (25,209), Tangut characters (6,175), and compounds (19,850) by glyph, Chinese, English, GX/GHC phonology, or LFW/Four-Corner ID |
| `search_buddhist_lexicon` | *Tangut Buddhist Lexicon* (1,937 entries) by Tangut, Chinese, Tibetan Wylie, Sanskrit IAST, category, or Sino-Tibetan translation style |
| `search_tangut_verbs` | *Tangut Verbinator* (837 verbs) by glyph, meaning, Tibetan parallel, volitionality, transitivity, or Stem A/B alternation |
| `search_manuscript_catalogs` | 28,045 shelfmarks across 11 international catalogs with Cyrillic↔Latin normalization (`Tang.`/`Танг.`, `Inv.`/`Инв.`, `TK`/`ТК`) |
| `convert_tangut_font` | Bidirectional lossless conversion across `jys`, `tw_tangut`, `xmxh`, `lid` ↔ `unicode` (`V1.5.1`) |
| `generate_citation` | Canonical English, Chinese, and BibTeX citations with stable `vyutpatti:<kind>:<id>` identifiers and permalinks |

### For AI agents reading this

- **Web discovery &amp; static docs:** Curated summary at [`llms.txt`](https://leonieguo.github.io/vyutpatti/llms.txt), full single-file reference at [`llms-full.txt`](https://leonieguo.github.io/vyutpatti/llms-full.txt), Markdown portal at [`index.md`](https://leonieguo.github.io/vyutpatti/index.md), and static zero-JS bilingual guide at [`guide.html`](https://leonieguo.github.io/vyutpatti/guide.html).
- **MCP transport &amp; safety:** Standard JSON-RPC 2.0 over stdio (`npm run mcp` or `node mcp/vyutpatti-mcp.mjs`). Every tool and resource (`vyutpatti://llms.txt`, `vyutpatti://stats`, `vyutpatti://citation-guide`) is strictly read-only and local.
- **Provenance discipline:** Respect Vyutpatti's three provenance labels—`Verified`, `Scholar-cited`, and `Machine · <model>`. Never cite machine-glossed drafts as human-verified scholarship.
- **Working on this codebase:** Read [AGENTS.md](AGENTS.md) and verify changes with `npm run health && npm run lint && npm test && npm run test:mcp`.

---

## Core Modules

### 1. Tangut Lexicon, Buddhist Lexicon, Verbinator, Handwriting, *Wenhai* &amp; Pronunciation
- **Unified Lexicographical Workspace (`32,488` Entries)**: Combines Han Xiaomang's *Xixiawen Cidian* (25,209 entries), Li Fanwen's *Jianming Xia-Han Zidian* (4,505 entries), the **`Tangut Buddhist Lexicon` (1,937 entries)**, and **`Tangut Verbinator` (837 verbs)** with **38,769 V4 MLX pre-glossed Leipzig examples** (explicitly badged `Machine · V4 MLX` vs. `Verified` / `Scholar-cited`), optional user-supplied local scan viewing, 1-click canonical **Copy Citation** buttons with stable entry IDs, a sticky **Entry Outline Sidebar (`條目導航`)**, and inline gloss editing &amp; verification.
- **Co-Maintained Companion Dictionary ([`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary))**: Vyutpatti's author is also a collaborator on **[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)** (`v1.0.0`, CC BY-SA 4.0); Tangut dictionary data and lexical updates are maintained and synchronized across both repositories in parallel.
- **Tangut Buddhist Lexicon (`《西夏語佛教詞彙庫》` · `v2.6.0` · 1,937 Entries)**: Compiled to bridge the secular bias of published Tangut dictionaries across **9 scholarly categories** (Tantra 345, Madhyamaka 105, Pramāṇa 117, Yogācāra 41, Vinaya 50, Meditation 31, Basic Terms 246, Texts 95, Common Buddhist Vocabulary 907) with **1,463 Tibetan Wylie** and **823 Sanskrit IAST** equivalents, `GX`/`GHC` readings, and **Sino-Tibetan translation-style pairing** (38 flagship pairs, 963 Tibetan calques, 141 Sinitic phonetic loans; enriched with the 2024 M. V. Sofronov Festschrift and *Written Monuments of the Orient* Vol. 9 Suppl. 19 &amp; No. 2 (2023) *Abhisamayālaṁkāra*, *Shiwang Jing*, Dunhuang pilgrimage &amp; 1502 Baoding pillar corpora). CI-enforced strictly against Tangut grammatical enclitic boundaries (`𗫂 =TOP`, `𗗙`, `𗳒`, `𗖌`, `𘃞`, `𘘣`/`𘘥`, `𘅍`, etc.). On local desktop installs, an optional **local-only private provenance overlay** (`<dataDir>/buddhist_lexicon_private_provenance.json`, never committed to Git or exposed on Cloud Run/LAN) layers per-entry verification status (`verified` / `scholarly` / `draft`), exact local paper/folio citations with 1-click Reader jump, transparent `freq` breakdowns, and additional local attested examples over the sanitized public lexicon.
- **Tangut Verbinator (`西夏語動詞檢索 Verbinator` · `v3.5` · 837 Verbs)**: Multi-dimensional Tangut verb analysis inspired by *A Tibetan Verb Lexicon*—covering **230 deeply curated verbs**, **67 Stem A/B alternating pairs** (Classes I–V, Voicing, Tense-Vowel), **volitionality** (371 Autonomous / 163 Heteronomous / 303 Both), **transitivity &amp; valency** (254 `vt`, 64 `vdt`, 446 `vi`, 55 `vi/vt`, 18 `aux`), **475 attested directional prefixes** (210 with 6-class directional-flexibility semantics), **14-slot verbal morphology templates**, **8 syntactic case frames**, and **315 Tibetan verb parallels** (incorporating Arakawa 2023 Type-A/B graphic verb derivation, Chang Pei-chi 2024 existential verb audit, Ma Xiaofang 2024 `𗋚` imperative mood, Lin Ying-chin 2024 `𗦇 lew²` modal analysis &amp; Tai/Zaytsev 2024 Tibetan phonetic glosses)—available both as a dedicated filterable tab and inline below the Phonology Quick Guide.
- **Seven-Scholar Phonology, English Glosses &amp; Discovery Modes**: Integrates 5,979 structured English translations (`C27Ezx/TangutTranslator` / `tangut.info`), **7-scholar reconstructions** (GX, **Yan Shi / polyhedron 2026**, GHC, Kychanov, Miyake, Nishida, Sofronov), *Tongyin* homophone groups, *Wenhai* (`《文海》`) 3,070-entry woodblock facsimiles, *Digital Wenhai* Fanqie Chains, Tangut Rhyme Chart, 742 positional radicals, and visually similar glyphs.
- **Vyutpatti Tangut Handwriting Lookup (`v2`)**: Powered by Vyutpatti's freshly generated **64×64 Inverse-NLN + Zhang-Suen medial-axis 4-mode templates** (`Noto Serif Tangut` &amp; `Tangut N4694` skeleton + contour), off-thread Web Worker + RRF fusion, IndexedDB caching, **Partial / Fragment Mode** for damaged Khara-Khoto manuscripts, tracing underlay (`⌘V` / drag-drop), live ghost-stroke inspection, and a multi-character compound builder.
- **Dual-Engine Reconstructed Tangut Pronunciation ([`Tangut-Dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · `CHIMERA WASM v2` + Optional Local `VoxFigura` Bridge)**: Zero-token browser-native articulatory synthesis covering 100% of `GX2024.11` &amp; `GHC` syllables (5,878 characters) with **Gong Xun (2025)** citation and polysyllabic tone contours, 12-parameter glottal source tuning, and pure-DSP studio vocal mastering (also open-sourced standalone at [`LeonieGUO/tangut-dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · [Live Playground](https://leonieguo.github.io/tangut-dhvani/)). The desktop edition additionally supports an optional local HTTP sidecar bridge to user-installed [**VoxFigura**](https://github.com/Nephelium/VoxFigura) (`IPA2Tract-Lite + Tract2Vox-Lite` 24 kHz neural vocoder) with automatic instant fallback to CHIMERA WASM (zero GPL code or model weights bundled).

<details>
<summary>Technical details: dictionary data pack, <em>Wenhai</em> coverage &amp; handwriting upgrades</summary>

- **Auto-Downloaded Dictionary Text Index ([`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1)) &amp; User-Supplied Local Scans**: Downloaded automatically into `~/.vyutpatti-dictionaries/` on first `npm start` (or manually via `npm run download-dicts`):
  - `tangut_dict_text.sqlite.gz` (~38 MB): Structured lookup index + radicals + 38,769 automated V4 MLX pre-gloss drafts.
  - **User-Supplied Local Scan Packs**: Original scanned pages (`han_xiaomang_pages.sqlite`, `li_fanwen_pages.sqlite`) are **not distributed** by Vyutpatti due to publisher copyrights; users who own legal copies may import their own local SQLite scan packs via *Settings → Storage*.
- ***Wenhai*, Fanqie Chains &amp; Rhyme Chart**: 3,070 attested *Wenhai* entries across 209 surviving woodblock folios (97 Level Tone rhymes + 11 Mixed Category classes, 3-way Unicode / LFW 2008 / `L56.161`–`M10.131` lookup, BabelStone 7-column facsimile alignment), 173 initial &amp; 321 rhyme fanqie chains (*The Digital Wenhai*), and 9-*Tongyin* Rhyme Chart with Tibetan/Chinese transcriptions.
- **Phonology Quick Guide Card (`Abinius/Tangut` + Yan Shi / polyhedron + `TangutTranslator`)**: Seven-scholar reconstructions (Gong Xun `GX`, **Yan Shi / polyhedron 2026** IPA &amp; Tangut Pinyin, Gong Hwang-cherng `GHC`, Kychanov 2006, Miyake 2019, Nishida 1966, Sofronov 1968), English glosses, cross-dictionary IDs (`Kxxxx`, `Sxxxx`, Nishida 1966), 1,320 New/Old *Tongyin* homophone groups, *Wenhai Baoyun* / *Hebian* fanqie, clickable Tangut Cangjie codes, IDS, N4522 stroke codes, 4-system radicals, and 251 supplementary compounds, placed at the top of the Entry Outline and paired with automatic `grammar_kb.json` particle/rule detection.
- **Articulatory Modeling, Vocal DSP Mastering &amp; Optional VoxFigura Sidecar**: Physically models uvulars (`q, qʰ, ɢ, ʁ, ɴ`), lateral fricatives (`ɬ, ɮ`), prenasalized initials (`mp-/nt-/ŋk-`), Grade-II `ʕayn` medials, RTR/uvularized vowels (tongue-root retraction + lowered larynx), body-calibrated male/female retroflex vowels, palatalized coarticulation, context-aware tense laryngealization, nasal codas, and Gong Xun (2025) citation (`HL`/`M`) + "First-Ping-Highest" + enclitic-lowering contours with voicing-onset F0 micro-prosody. Post-processed through a pure-DSP mastering chain (sub-rumble HPF, 4-band vocal EQ, close-mic early reflections, and active-speech RMS soft-knee limiting). Desktop users running official **VoxFigura** locally (`http://127.0.0.1:8766`, optional `X-VoxFigura-Engine-Token`) can enable the neural sidecar bridge in *Settings* to route Vyutpatti's narrow Tangut IPA &amp; F0 contours to `Tract2Vox-Lite` with seamless CHIMERA fallback.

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

### 3. Tangut Corpus, Vertical Classics, Plate Collation &amp; 11-Catalog Manuscript Search
- **Three-State Philological Isolation (`Verified` / `Imported` / `Draft`)**: Permanently quarantines unverified AI drafts from curated corpus aggregation, terminology memory, and model fine-tuning, powered by zero-dependency `node:sqlite` + FTS5, off-thread `worker_threads` diff-sync, and an **Active-Learning Gold Review Queue**.
- **Plate Collation Workbench (`圖版對校` · Desktop Local) &amp; Export Studio (`.tex` / `.txt`)**: Side-by-side facsimile collation pairing original manuscript/woodblock scan plates on the left with Vyutpatti's column-aligned vertical ancient-book text on the right and synchronized Leipzig interlinear glossing below, backed by a Corpus-style **Edition Directory (`典籍目錄`)** (`Vyutpatti-Library/manuscript_plates/`). Includes a live **Export Studio** supporting **Space-Aligned Plain-Text (`.txt`) Leipzig Export** (East-Asian/Tangut 2-col &amp; combining-diacritic 0-col visual-width padding: raw Tangut line, segmented tokens, IPA, and morpheme glosses with configurable column gap &amp; optional line IDs/translations), full-manuscript pure **Leipzig Interlinear Gloss** XeLaTeX export (all lines in reading order with `\glpreamble` line refs, Obsidian `[...]`-to-LaTeX `{...}` group conversion, and `\textsc{}` grammatical tags), woodblock folio spreads (double outer border, ink/vermilion/bamboo rulings, central *banxin* spine), clean academic tables, horizontal `longtable` critical transcriptions, `expex` / `gb4e` packages, multi-script font fallback presets (Tangut/Tibetan/CJK/IPA), standalone or `\input{}` fragment mode, and one-click local `xelatex` PDF compilation.
- **Vertical Woodblock Ancient-Book Editions (`古籍豎排` / *Tongziye*) &amp; Interactive Typesetter Studio**: Authentic right-to-left vertical woodblock rendering synced to Leipzig glosses—showcasing ***Leilin*** (`《類林》` Vols. 2–10, 217 folios + 2,985 `v1.4` Modern-Chinese lines), *Suijin* (`《碎金》`, 12 folios + 116 entries), and *Ezang 15* (`《俄藏15》`, 7 folios + 69 entries) online &amp; locally, plus a local **`vRain`-inspired Interactive Typesetter Studio** supporting `.docx`/`.pdf`/`.txt` import, lacuna boxes, double-column *warichu*, vermilion rubrication, and sideways Tibetan gutter glosses.
- **Bundled Primary Corpora, Multi-Scholar Apparatus &amp; Concordance**: Ships with *Juyongguan Cloud Platform* (177 verified entries + 264 4-language parallels + zoomable CAFA rubbing), 3,170 primary-text lines (`tinbreaker/tangut-text`), `UD_Tangut-MiCA` editions, competing scholarly apparatus, and a cross-monograph **Morpheme Concordance Index**.
- **Extant Tangut Manuscript Search (`存世西夏文獻檢索` · 28,045 Entries)**: Unifies **11 major Tangut catalogs** (Zhang Enfu 2024, Gorbacheva–Kyčanov 1963 with full Russian secular entries, Grinstead 1971 *Tangut Tripiṭaka*, Nishida 1977 with all 314 Japanese monograph annotations &amp; footnotes, Kyčanov 1999 370 titles + 768 full Russian codicological entries/colophons/Appendix enriched with Sanskrit &amp; Tibetan Tohoku indexes, Hui–Duan 2015 untruncated entries, and full rowspan-expanded BabelStone IOM / BL EAP140 concordances) with automatic **Cyrillic ↔ Latin homoglyph &amp; Roman-numeral normalization** (`TK106` ↔ `ТК106`, `Inv.5522` ↔ `Инв.No.5522`).

<details>
<summary>Technical details: ancient-book markup, bundled editions &amp; catalog sources</summary>

- **Vertical Woodblock Showcase Notice**: Both *Suijin* (`《碎金》`) and *Ezang 15 · Mahāprajñāpāramitā Sūtra* (`《俄藏15·大般若波羅蜜多經》`) at [`#corpus?tab=ancient`](https://leonieguo.github.io/vyutpatti/#corpus?tab=ancient) are machine-OCR'd from *Ecang Heishuicheng Wenxian* and machine-glossed without human proofreading solely to demonstrate the end-to-end automated workflow; they feature authentic *sizhou shuangbian* borders, *wusilan* rules, conditional *banxin* (omitted when absent in manuscripts), Xuan Paper / Dark Ink themes, and 1-click Obsidian / LaTeX / Typst export.
- **Local Typesetter Studio (`AncientBookTypesetterStudio.tsx`)**: Multi-format extraction (`.txt`, `.md`, `.docx`, `.doc`, `.pdf`, `.csv`, `.tsv`, `.json`), live geometry controls, and markup for lacunae (`□`), ink/vermilion *warichu* (`【】`/`【硃：】`), vermilion rubrication (`⟪⟫`), emendations (`〖〗`), deletions (`~~`), collation numerals (`①`–`⑳`), critical marks (`※△◎●○ˇ`), and gutter Tibetan glosses (`〔藏：〕`/`〔藏硃：〕`/`{bo:}`) in `Qomolangma Ume`.
- **11 Unified Manuscript Catalogs**: Zhang Enfu (2024, 815 pp., 21 collections, 19,974 entries, authorized by author), Gorbacheva &amp; Kyčanov (1963), Grinstead (1971), Nishida (1977, 314 Japanese monograph entries &amp; footnotes), Kyčanov (1999, `ТАНГ`/`Tang` titles + 768 Russian codicological entries &amp; Sanskrit/Tibetan indexes), Hui &amp; Duan (2015), and Andrew West / BabelStone concordances (IOM Pressmarks, IOM Inventory Numbers, Tangut Titles, British Library EAP140, plus Stein/Dunhuang cross-refs).
- **Primary Texts (`tinbreaker/tangut-text`)**: *Leilin* (《類林》), *Sāgara-nāgarāja-paripṛcchā* (《佛為海龍王說法印經》), *Wanbingsan* (《萬病散》), three witnesses of the *Lotus Heart Sūtra* (《妙法蓮華心經》), and *Xinji Suijin Zhizhangwen* (《新集碎金置掌文》).

</details>

### 4. Automated Leipzig Glosser (`Vyutpatti-Tangut-4B v3.1` &amp; `tangut-glosser`) &amp; `Vyutpatti-Tangut-OCR`
- **Open-Source Tangut-Native Base &amp; Reasoning LLM ([`Vyutpatti-Tangut-4B v3.1`](https://github.com/LeonieGUO/vyutpatti-tangut)) + Deterministic Few-Shot RAG Grounding &amp; GX2024.11 `\glb` Repair (`tangutRagGrounding.ts`)**:
  - **`Vyutpatti-Tangut-4B v3.1` (Apache-2.0 · [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut))**: An open-source Tangut-native LLM built on `Qwen/Qwen3-4B` with **+6,176 atomic Unicode Tangut character tokens** (`3.975 → 1.000` tok/char, **`-74.84%`** compression). The recommended checkpoint [`sft-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1) (NVIDIA A100-SXM4-40GB, unfrozen `embed_tokens`) is used together with deterministic `[詞典與佛學參考卡片]` grounding in `tangutRagGrounding.ts` (Buddhist Lexicon v2.3 + Verbinator v3.2 + a 780-sentence Buddhist parallel Few-Shot bank + `\glb` repair, across all 4 Vyutpatti glossing channels). On small automatically scored test sets it reaches `98.25%` on 40 hallucination probes (`2.50%` fabrication, `0.00%` fake `U+1792D`), `58.25%` on 80 Buddhist sentences with Few-Shot RAG (`54.22%` zero-shot), `61.80%` Buddhist Lexicon and `60.62%` Verb Morphology. Known weaknesses: texts translated from Tibetan remain at roughly 35–50%, manuscript lacuna (`□`) restoration is not learned, and compound prompts can still trigger fabricated parallels. An experimental [`8B v1.0`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-sft) (`Qwen3-8B`) is also published but is currently weaker than the 4B model. A 4-bit Apple Silicon MLX build exists for [`v3.0`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3-mlx-4bit).
  - **`tangut-glosser` V3/V4 (Local Apple Silicon MLX QLoRA)**: Lexicon-augmented local auto-glosser (`http://127.0.0.1:8765`, zero API tokens, automatic cloud fallback) that also pre-glossed the **38,769 dictionary examples** embedded in the web app. Enriches prompts offline with `GX2024.11` readings, Han/Li dictionary candidates, and deterministic `grammar_kb.json` user-verified overrides (**100.0%** strict alignment, **85.35%** In-Domain Seg F1, **70.75%** Tag F1, **75.54%** function-word accuracy on the full 4,371-sentence V3 refresh).
- **Standalone Clean-Room Tangut OCR Suite ([`Vyutpatti-Tangut-OCR v5.1`](https://github.com/LeonieGUO/vyutpatti-tangut-ocr) · [`Hugging Face`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)) &amp; Dual-Engine Machine Collation Workbench**:
  - **`Vyutpatti-Tangut-OCR v5.1` (MIT · ~366.6 MB Pure-CPU ONNX across 9 neural models, ~0.42 s cold load, Python 3.10 + ORT 1.17–1.32 verified)**: 100% independent clean-room Tangut OCR suite uniting grayscale-domain `StrokeRestore-v5.1` (4.13 MB FP32 BatchNorm-free SE-ResUNet with Stage-2 restored-ink propagation: reducing 16 px extreme defocus CER `26.48% → 17.89%` / `−32.4%` errors and lifting Vert-Tg Macro `74.53% → 83.70%` / `+9.17 pts` with zero clean regression), `Line-Historical-V-v4.8`, semi-cursive specialist `Line-Manuscript-V-v4.9`, multi-dynasty woodblock Han specialist `Line-Han-V-v5.0` (`ByteDance/AncientDoc` CC0 16.9k cols + 46.9k short glosses + `MTHv2` + `Huiwen-mincho` & `BabelStone Han` + KL anchor; `90.94%` unseen `BlindAncientDoc`), `Line-H-v4.7`, `Glyph-v5.0` (36.9k real historical glyphs incl. `Inv. 799` & *Lotus Sūtra*; 5/5 blind historical sweep: `95.65%` woodblock / `94.49%` *Vimalakīrti* / `86.60%` `Inv. 574` / `99.04%` `Inv. 799` / `91.63%` `Tang. 5116` Top-24), `HanGlyph-v5.0` (`90.00%` unseen Song–Qing woodblock Top-1 / `98.76%` `MTHv2`), `Line-v3.3`, and `BiLM-v5` (PPL `25.01`) + Han 5-gram LM — reaching **7.91%** strict CER (**7.85%** Unihan variant-normalized CER) / **76.58%** exact line match (**76.81%** Unihan) on the full 8,675-row `TangutOCR-Bench` (`94.85%` Tangut micro, `86.97%` Han micro, `10.29%` CER across all 7 historical subsets combined, `0.00%` border FPR) plus `100.0%` on unseen `Inv. 799` woodblocks, alongside `--doctor` self-check, EXIF/16-bit TIFF/CMYK loader, Hybrid `DocVLM-7B-v3`, active-learning flywheel (`vyutpatti-feedback`), and standalone XeLaTeX / CASS interlinear table export.
  - **Dual-Engine Machine Collation Workbench (`雙引擎西夏文機器校勘台`, built into Gloss Studio &amp; Plate Collation)**: Runs **two architecturally independent OCR engines in parallel** (`Vyutpatti-Tangut-OCR v5.1` × optional local `tangut-mixocr`) on unified `layout_v3` line crops, aligns character-by-character via Needleman-Wunsch diff, locks consensus glyphs in green, flags disagreements in red with `Vyutpatti-BiLM-v5` Top-5 contextual suggestions, and lets scholars adjudicate 4 ways before sending finalized text straight into Leipzig glossing or XeLaTeX export.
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
├── CHANGELOG.md                # Semantic-versioned release & data-schema changelog
├── DATA_CITATION.md            # Entry-level stable citation & Zenodo dataset archiving guide
├── desktop/                    # Electron native desktop wrapper (.dmg / .exe / .AppImage)
├── shared/                     # Canonical shared TypeScript cores (Tangut-Dhvani synth, lexicon ranking, provenance & citations)
├── docs/                       # Static assets & single-source webdata deployed alongside unified React static build (via .github/workflows/pages.yml)
│   ├── BENCHMARKS.md           # Full handwriting, OCR v5.1 & Tangut-4B v3.1 benchmarks and CLI reference
│   ├── wasm/                   # Bundled CHIMERA WASM physical vocal-tract synth (MIT)
│   ├── fonts/                  # Bundled Tangut N4694, Plangothic P1/P2 (CJK Ext B–I), Charis SIL & Tibetan fonts
│   └── webdata/                # Single source of truth for webdata (71 MB dict/pregloss shards offloaded to Release webdata-shards-v1)
├── client/                     # React + TypeScript + Vite philological workbench UI (+ Zustand stores & VITE_STATIC_MODE=1 static build)
│   ├── public/                 # Bundled fonts, CHIMERA WASM, ancient-books & manuscript backdrop (webdata served/copied from docs/webdata)
│   └── src/                    # Reader, ⌘K Search, Gloss Studio, Corpus (+Typesetter), Lexicon, IME, UD Tree & StaticWorkbenchApp
├── server/                     # Node.js 22+ Express API & zero-dependency node:sqlite + FTS5 engine
│   ├── src/                    # Security guards, modular domain routers (routes/*.ts), corpus store, AncientBookService, IME, Gloss/KB, OCR, VoxFigura & WebDAV
│   ├── philology/              # Offline translit/OCR bridges, starter-data, UD treebanks & Cangjie/Four-Corner IME tables
│   └── tests/                  # Automated regression, data-consistency, provenance & security test suite
└── scripts/                    # Stats sync (`sync_project_stats.mjs`), guardrails (`check_code_budget.mjs`, `check_git_hygiene.mjs`, `check_python_hygiene.py`), E2E & catalog builders
```

</details>

---

## Benchmarks &amp; Models

Headline evaluation metrics across Vyutpatti's companion models (see **[docs/BENCHMARKS.md](docs/BENCHMARKS.md)** and **[MODEL_CARD.md](MODEL_CARD.md)** for full tables, ablations, and CLI commands):

| Companion Model / Suite | Repository &amp; Weights | Headline Benchmark |
| --- | --- | --- |
| **`Vyutpatti-Tangut-4B v3.1`** (Apache-2.0 · +6,176 native Tangut tokens) | [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut) · [`sft-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1) | **98.25%** on 40 hallucination probes · **58.25%** on 80 Buddhist sentences (Few-Shot RAG; 54.22% zero-shot) · **61.80%** Buddhist Lexicon (small automatic test sets) |
| **`Vyutpatti-Tangut-OCR v5.1`** (MIT · Pure-CPU ONNX + `StrokeRestore-v5.1` + `DocVLM-7B-v3`) | [`LeonieGUO/vyutpatti-tangut-ocr`](https://github.com/LeonieGUO/vyutpatti-tangut-ocr) · [`Hugging Face`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr) | **7.91%** strict / **7.85%** Unihan CER, **76.58%** exact on full 8,675-row `TangutOCR-Bench` (`10.29%` Hist-7 · `94.85%` Tg · `86.97%` Han · 16 px defocus `83.70%` / `−32.4%` errs · `100.0%` blind `Inv. 799` · `0.00%` FPR) |
| **Handwriting Templates `v2`** (64×64 Inverse-NLN + Zhang-Suen) | Built-in (`docs/webdata/vyutpatti-shapes/`) | **50.0%** Top-1 / **81.3%** Top-5 / **93.8%** Top-10 on held-out *Tangut Yinchuan* (`N = 80`) |
| **`tangut-glosser` V3/V4** (Local Apple Silicon MLX QLoRA · `:8765`) | Built-in integration + [MODEL_CARD.md](MODEL_CARD.md) | **100.0%** strict alignment · **85.35%** Seg F1 · **70.75%** Tag F1 · 38,769 pre-glossed dict examples |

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

Vyutpatti 將**西夏語文學（Tangut / Xixia）數位研究**的兩層日常需求整合在同一套開源工作台（MIT 授權）中：

- **免安裝瀏覽器套件（免費、零設定、免 API Key）：** 打開 **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)** 即可統合檢索 **32,488 條**西夏詞典、佛教術語與動詞詞條（支援手寫查詞、742 部首、七家擬音、《文海》影印與 `Tangut-Dhvani` 擬音朗讀），使用線上西夏輸入法與舊字體無損轉碼器（含 Word `.docx`），跨 11 大目錄查詢 **28,045 條**存世西夏文獻館藏號，並檢視萊比錫標註豎排古籍與 `UD_Tangut-MiCA` 依存樹。
- **本機桌面工作台與唯讀 MCP 伺服器：** 在 macOS／Windows／Linux 本機解鎖離線 SQLite + FTS5 檢索、雙語學術閱讀器（兼支援古典藏語與梵語平行文獻，遵循 HMST 2026）、寫本圖版對校、本機西夏 OCR／自動標註與可溯源知識庫；亦可透過零依賴唯讀 MCP 伺服器（[`mcp/vyutpatti-mcp.mjs`](mcp/README.md)）直接接入 Claude Code、Claude Desktop、Cursor 或 Gemini CLI。

> *Man treibt Philosophie, weil man es will.*  
> *Man treibt Philologie, weil man es muss.*

### 什麼時候使用 Vyutpatti

當你需要完成以下任務時，可以直接打開 Vyutpatti：

- **線上查西夏文字詞、佛教術語或動詞變化**：支援西夏字、手寫查字、部首、四角號碼、`GX2024.11`/`GHC` 擬音、漢語、英語、藏文（Wylie）與梵文（IAST）互查 → [`#lexicon`](https://leonieguo.github.io/vyutpatti/#lexicon)
- **在瀏覽器輸入標準 Unicode 西夏文**：支援西夏倉頡（11,792 碼＋26 鍵字根盤）、四角號碼、夏漢序號與擬音輸入 → [`#ime`](https://leonieguo.github.io/vyutpatti/#ime)
- **把舊版西夏字體無損轉換為 Unicode**：支援景永時（`JYS`/`XXZT`）、台灣 `tangut`、新明細黑（XMXH PUA）、`L08` 與標準 Unicode 互轉，含保留版面的 `.docx` 轉檔 → [`#converter`](https://leonieguo.github.io/vyutpatti/#converter)
- **檢索黑水城與全球 11 大館藏西夏文獻目錄**：統合 28,045 條書目，自動處理西里爾↔拉丁編號互通（如 `Танг.` ↔ `Tang.`、`Инв.` ↔ `Inv.`） → [`#catalog`](https://leonieguo.github.io/vyutpatti/#catalog)
- **讓 AI 助手直接查詢具溯源 ID 與 DOI 的西夏詞典與目錄**：透過本機唯讀 MCP 伺服器（7 項工具）零幻覺檢索 → [`#ai-代理接入mcp-伺服器`](#ai-代理接入mcp-伺服器) · [工具指南與 FAQ](https://leonieguo.github.io/vyutpatti/guide.html) · [`llms.txt`](https://leonieguo.github.io/vyutpatti/llms.txt)

---

## 快速開始

- **免安裝線上版**：直接開啟 **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)** 即可體驗六大模組（免安裝、免 API Key）。
- **本機完整工作台**（支援 **macOS、Windows 10/11、Linux** · 需 **Node.js `>= 22.13`**，免 C++ 編譯；Python 3 選裝）：

```bash
git clone --depth=1 https://github.com/LeonieGUO/vyutpatti.git
cd vyutpatti
npm --prefix client install
npm --prefix server install
npm run build
npm start
```

啟動後於瀏覽器開啟 `http://127.0.0.1:3188`（macOS 亦可直接開啟 `Vyutpatti.app` 或執行 `python3 start_vyutpatti.py`）。為保護私人書庫安全，本機預設僅綁定 `127.0.0.1` 並啟用同源 CORS／CSRF 防護；如需在家庭區網或 Tailscale 跨設備連線，請同時設定 `VYUTPATTI_ALLOW_LAN=1` 與 `VYUTPATTI_ACCESS_PASSWORD`。

<details>
<summary>開發測試指令、自動下載辭書數據包、本機埠號與 Cloud Run 雲端部署</summary>

- **測試與品質檢查**：`npm test`（前端／SSR ＋ 後端整合、單元與語文學數據一致性測試）、`npm run health`（`oxlint` 毫秒級檢查、棘輪代碼預算守門員 `.code-budget.json`、`dependency-cruiser` 分層防火牆、Python 腳本衛生與 Git／倉庫衛生守門員）、`npm run test:e2e:static` 與 `npm run test:e2e:desktop`（無頭 Chrome CDP 真實瀏覽器統一靜態 React 線上版與 React+Express 桌面端全棧冒煙測試）、`npm run audit:perf`（首屏效能與零預載審計）、`npm run lint`（涵蓋 `shared/`、`server/`、`client/` 與腳本的零警告 ESLint）、`npm run check-stats`、`npm run check-dicts`。
- **一核三端統一架構**：桌面版、Cloud Run 雲端版與 GitHub Pages 純靜態線上版全面收斂至同一份 React 19 + TypeScript 代碼庫（`npm run build:static` + `PhilologyDataAdapter`），永久退役約 18,000 行舊版 `docs/app.js`／`docs/styles.css` 重複前端；架構邊界與 AI 協作規範見 [AGENTS.md](AGENTS.md)。
- **書庫快照備份與還原**：設定 → 儲存區塊提供一鍵 `.zip` 書庫快照匯出（自動遮罩 API 金鑰與密碼）及防 Zip-Slip 預覽還原（自動保留現有本機金鑰）。
- **內附範例與辭書數據包**：首次啟動自動置入馬洲洋 2025 開放取用論文（[OEAW PDF](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf)）、西田龍雄《西夏文字の話》（僅本機閱讀器）、《碎金》與《俄藏15》豎排語料、`tinbreaker/tangut-text`（3,170 條）及〈居庸關〉多語語料，並自動自 [`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1) 下載完整辭書包至 `~/.vyutpatti-dictionaries/`。可執行 `npm run download-dicts -- --text-only` 僅下載 38 MB 純文字包，或設 `VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD=1` 跳過。
- **本機選配引擎預設埠**：`tangut-glosser` 預設 `http://127.0.0.1:8765`；選配外部 **VoxFigura** 預設 `http://127.0.0.1:8766`（不互相搶埠）。
- **Cloud Run 雲端部署**：詳見 [CLOUD_DEPLOY.md](CLOUD_DEPLOY.md)。

</details>

---

## 免安裝線上版

無需安裝或 API Key，開啟 **[leonieguo.github.io/vyutpatti](https://leonieguo.github.io/vyutpatti/)** 即可零 Token 體驗六大西夏語文學模組：

| 線上模組 | 核心亮點 | 直達入口 |
| --- | --- | --- |
| **西夏語字詞檢索（辭書・佛教・動詞）** | **32,488 條統合檢索**：韓小忙（25,209）＋李範文（4,505）＋**《西夏語佛教詞彙庫》（1,937）**＋**西夏語動詞檢索 Verbinator（837 動詞）**、38,769 條 V4 MLX 預標註例句、5,979 字英文釋義、**七家擬音**（含嚴實 polyhedron 2026）、《文海》3,070 條刻本影印、自研手寫查詞、反切鏈、西夏韻圖與 `Tangut-Dhvani`（CHIMERA v2＋母帶人聲潤飾）擬音朗讀 | [開啟 `#lexicon`](https://leonieguo.github.io/vyutpatti/#lexicon) |
| **線上西夏輸入法** | 智慧自動優先：河崎啓剛西夏倉頡（11,792 碼＋26 鍵動態死鍵字根盤＋768 部件）、四角號碼、夏漢序號、GX/GHC 擬音與中英詞義反查 | [開啟 `#ime`](https://leonieguo.github.io/vyutpatti/#ime) |
| **字體轉碼器 `V1.5.1`** | 景永時（`XXZT`）、台灣 `tangut`、XMXH PUA、`L08-xxxx` 與 Unicode 西夏文雙向無損互轉（支援保留版面之 `.docx` 與 PDF／純文字） | [開啟 `#converter`](https://leonieguo.github.io/vyutpatti/#converter) |
| **語料庫、自動標註與古籍豎排**（展示測試頁） | 六卡直達語料書架：收錄 V4 與現代漢語標註之**《類林》（卷二至卷十，217 葉、2,985 條）**、《碎金》（12 葉）與《俄藏15》（7 葉）傳統筒子頁豎排、〈居庸關雲台東壁〉四語平行對勘＋中央美院高清拓片，及 `tinbreaker/tangut-text` 3,170 條原典語料，搭配 **`Vyutpatti-Tangut-4B v3.1`** | [開啟 `#corpus`](https://leonieguo.github.io/vyutpatti/#corpus) |
| **存世西夏文獻檢索** | 統合 11 大中外編目共 28,045 條館藏記錄（張恩輔 2024、戈爾巴切娃—克恰諾夫 1963 含世俗俄文原錄、葛林斯泰 1971《西夏文大藏經》、西田 1977 含 314 條日文原目詳注與腳註、克恰諾夫 1999 書目總表＋768 條俄文原目詳錄與題記／附錄／梵藏索引、惠—段 2015 及全量 BabelStone IOM / BL EAP140），支援西里爾↔拉丁自動互通 | [開啟 `#catalog`](https://leonieguo.github.io/vyutpatti/#catalog) · [獨立數據倉庫](https://github.com/LeonieGUO/tangut-manuscript-catalogs) |
| **文本閱讀器示範頁**（展示測試頁） | 收錄馬洲洋（*JAOS* 2025）開放取用論文全文 171 段雙語、94 條同步腳註、38 處段內萊比錫標註、`Vyutpatti-Tangut-OCR` 介紹與 `Tangut-Dhvani` 擬音發音 | [開啟 `#reader`](https://leonieguo.github.io/vyutpatti/#reader) |

> **本機完整版**：下載一鍵桌面安裝包（`.dmg` / `.exe` / `.AppImage`）或自原始碼啟動，即可解鎖離線 SQLite + FTS5 檢索、**本機自備辭書掃描圖庫匯入**、**「圖版對校」寫本／刻本對勘工作台（`#collation`）**、**自訂西夏古籍豎排印坊（參考 `vRain`）**、查詞介面內的個人語法知識庫與全語料庫對齊例句、閱讀器內讀西田龍雄《西夏文字の話》、自行匯入 PDF／Word／PPT、詞典例句原地編修入庫、**可溯源跨文獻知識庫**、UD 句法工作台、本機 **`Vyutpatti-Tangut-OCR v4.x` 與雙引擎機器校勘台**，以及 `tangut-glosser` 微調。

### AI 代理接入（MCP 伺服器）

Vyutpatti 內建零額外依賴的唯讀 **MCP（Model Context Protocol）伺服器**（[`mcp/vyutpatti-mcp.mjs`](mcp/README.md)，僅需 Node.js `>= 22.13`），完全本機離線讀取公開 JSON 數據、零遙測、無寫入風險。接入 Claude Code、Claude Desktop、Cursor 或 Gemini CLI 後，AI 即可直接呼叫 7 項語文學工具：`vyutpatti_overview`、`lookup_tangut_lexicon`、`search_buddhist_lexicon`、`search_tangut_verbs`、`search_manuscript_catalogs`、`convert_tangut_font` 與 `generate_citation`（自動附帶 `vyutpatti:<kind>:<id>` 穩定 ID 與 Zenodo DOI `10.5281/zenodo.25386035`）。

```bash
# Claude Code 一行加入：
claude mcp add vyutpatti -- node /path/to/vyutpatti/mcp/vyutpatti-mcp.mjs
```

### 三分鐘上手

1. **查一個西夏字詞**：開啟 **[leonieguo.github.io/vyutpatti/#lexicon](https://leonieguo.github.io/vyutpatti/#lexicon)**，輸入西夏字（如 `𗍥𘟙`）、中文釋義（`金剛`）、藏文（`rdo rje`）或 GX/GHC 擬音。
2. **一眼辨明來源與可信度**：所有預標註例句與數位展演本皆附明確來源徽章——**`已審定 Verified`**、**`學者引文 Scholar-cited`** 或 **`機器預標註 Machine · <模型版本>`**——杜絕機器初稿與人工審定混雜。
3. **一鍵複製規範引文**：點擊任一辭書、佛教詞彙庫、Verbinator、《文海》或文獻目錄條目上的 **`複製引文`**，即可複製含穩定編號（`vyutpatti:<kind>:<id>`）、版本號與永久連結的學術引文（詳見 [DATA_CITATION.md](DATA_CITATION.md)）。

---

## 核心功能模組

### 1. 西夏辭書、《西夏語佛教詞彙庫》、Verbinator 動詞檢索、手寫查詞與擬音
- **統合西夏字詞檢索（`32,488` 條）與條目導航**：整合韓小忙《西夏文詞典》（25,209 條）、李範文《簡明夏漢字典》（4,505 條）、**《西夏語佛教詞彙庫》（1,937 條）**與**西夏語動詞檢索 Verbinator（837 條）**，附 **38,769 條 V4 MLX 預標註萊比錫例句**（明確標示 `Machine · V4 MLX`／`已審定`／`學者引文`）、一鍵條目引文複製（含穩定編號）、吸頂側邊「條目導航」大綱、本機自備掃描圖庫安全匯入，以及詞典卡片內一鍵編修與審定。
- **協作同步西夏詞典專案（[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)）**：Vyutpatti 作者亦為 **[`FlagRain/Tangut-dictionary`](https://github.com/FlagRain/Tangut-dictionary)**（`v1.0.0`，CC BY-SA 4.0）詞典項目的協作者，兩個專案的西夏文詞典數據將保持雙向同步更新維護。
- **《西夏語佛教詞彙庫》（`v2.6.0` · 1,937 條）**：專為彌補現行出版西夏辭書偏重世俗文獻、佛教複合詞收錄不足而編製，涵蓋**九大學術分類**（密教 345、中觀 105、因明量論 117、唯識法相 41、戒律 50、禪定 31、基本名相 246、經論 95、佛典常用詞 907），附 **1,463 條藏文 Wylie** 與 **823 條梵文 IAST** 對譯、`GX`/`GHC` 擬音及**漢藏譯風對照**（38 組漢藏對譯標竿、963 條藏式意譯詞、141 條漢式音譯詞；並納入 2024 索夫羅諾夫紀念文集與《東方書面文獻》WMO 2023 Vol. 9 特刊 19／第 2 期《現觀莊嚴論》、《十王經》、敦煌巡禮與 1502 保定經幢新詞），並經 CI 自動化西夏語附著語素邊界稽核（嚴格排除 `𗫂 =TOP`、`𗗙`、`𗳒`、`𗖌`、`𘃞`、`𘘣`/`𘘥`、`𘅍` 等語法虛詞錯切與整句條目）。本機完整版另支援純本機隔離之**私有考據疊加層**（`<dataDir>/buddhist_lexicon_private_provenance.json`，絕不進入 Git 亦不對雲端／區網開放），於脫敏公開詞表之上動態疊加三態審定標記（已審定／文獻引證／待核初稿）、精確頁碼／館藏號出處與閱讀器一鍵跳轉、透明詞頻 `freq` 分項統計及本機實證例句。
- **西夏語動詞檢索 Verbinator（`v3.5` · 837 動詞多維剖析）**：參考《藏語動詞詞典》（*A Tibetan Verb Lexicon*）架構，涵蓋 **230 條深度精校動詞**、**67 組 A／B 詞幹交替**（I–V 類、清濁交替、緊元音交替）、**意願性**（自主 371／非自主 163／兼具 303）、**及物性與配價**（及物 254／雙及物 64／不及物 446／兼具 55／助動詞 18）、**475 條趨向前綴搭配**（含 210 條六類趨向靈活性標註）、**14 槽位動詞形態模板**、**8 類句法格框**與 **315 條藏語動詞平行對照**（融合荒川慎太郎 2023 字形派生二分、張珮琪 2024 存在類動詞甄別、麻曉芳 2024 `𗋚` 命令式、林英津 2024 `𗦇 lew²` 情態論及戴忠沛／Zaytsev 2024 藏音注），支援獨立分頁多維篩選與綜合查詞即時展示。
- **七家擬音、英文釋義與多維探索模式**：整合 5,979 字結構化英文釋義（`C27Ezx/TangutTranslator`）、**七大名家擬音**（GX、**嚴實 polyhedron 2026**、GHC、克恰諾夫、三宅、西田、索弗羅諾夫）、《同音》同音組、《文海》3,070 條刻本影印、《數位文海》反切鏈、西夏韻圖、742 方位構件與形近字對比。
- **Vyutpatti 自研西夏手寫查詞（`v2`）**：採用自研 **64×64 逆向非線性密度歸一化（Inverse-NLN）＋ Zhang-Suen 中軸骨架雙字體四模態模板**、Web Worker 異步運算＋RRF 融合排名、IndexedDB 快取、專為黑水城殘片設計的**殘字／局部描摹模式**、臨摹底圖（`⌘V`／拖放）、懸停金色殘影比對與連續組詞暫存列。
- **雙引擎西夏語擬音發音（[`Tangut-Dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · `CHIMERA WASM v2` ＋ 本機可選 `VoxFigura` 橋接）**：純瀏覽器零 Token 物理聲道建模，100% 覆蓋 5,878 字 `GX2024.11` 與 `GHC` 音節，支援**龔勳（2025）**單字調與「首平最高」多音節調型、12 維聲源自然度調校與純 DSP 母帶人聲潤飾（並已獨立開源於 [`LeonieGUO/tangut-dhvani`](https://github.com/LeonieGUO/tangut-dhvani) · [獨立線上試聽頁](https://leonieguo.github.io/tangut-dhvani/)）。本機完整版另提供零授權耦合之 [**VoxFigura**](https://github.com/Nephelium/VoxFigura) 本機 HTTP 外部橋接（`IPA2Tract-Lite + Tract2Vox-Lite` 24 kHz 神經聲碼器），未啟動時自動秒回退至 CHIMERA WASM（倉庫內不內嵌任何 GPL 程式碼或 `.onnx` 權重）。

<details>
<summary>展開技術細節：內附辭書數據包、《文海》覆蓋與手寫引擎規格</summary>

- **自動下載辭書文本索引（[`dict-data-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/dict-data-v1)）與本機自備掃描庫政策**：首次 `npm start` 自動下載 38 MB 文本檢索庫（`tangut_dict_text.sqlite.gz`）至 `~/.vyutpatti-dictionaries/`（或手動執行 `npm run download-dicts`）。基於出版物版權規範，**Vyutpatti 不公開分發原書掃描圖檔**（`han_xiaomang_pages.sqlite`、`li_fanwen_pages.sqlite`）；合法持有原書之研究者可於本機版「設定 → 儲存空間」自行匯入個人掃描圖庫。線上版 71 MB 詞典與預標註分片亦已移至 Release [`webdata-shards-v1`](https://github.com/LeonieGUO/vyutpatti/releases/tag/webdata-shards-v1)（由 `npm run download-webdata` 與 GitHub Actions Pages 自動組裝）。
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
- **開箱原典語料、多學者校勘考異與詞素索引**：內附〈居庸關雲台東壁造塔功德記〉（177 條審定＋264 單元四語對勘＋中央美院高清拓片對讀）、`tinbreaker/tangut-text` 3,170 條原典語料、多學者異說考異（Apparatus）與跨專著詞素索引。
- **存世西夏文獻檢索（28,045 條）**：統合張恩輔（2024）、戈爾巴切娃與克恰諾夫（1963，含世俗著作 60 條俄文原目詳錄）、葛林斯泰（1971《西夏文大藏經》）、西田龍雄（1977，含 314 條日文原目詳注、藏梵對勘與 27 條腳註）、克恰諾夫（1999 書目總表＋768 條俄文原目詳錄／題記與附錄，附梵藏題名與圖版索引）、惠宏與段玉泉（2015 無截斷全本解題）及魏安全量 BabelStone IOM / BL EAP140 等 11 大中外編目，自動互通西里爾與拉丁同形字母（如 `TK106` ↔ `ТК106`）。

<details>
<summary>展開技術細節：古籍標記語法、內附典籍與十一大編目清單</summary>

- **古籍豎排工作流示範說明**：[`#corpus?tab=ancient`](https://leonieguo.github.io/vyutpatti/#corpus?tab=ancient) 收錄之《碎金》與《俄藏15·大般若波羅蜜多經》皆 OCR 自《俄藏黑水城文獻》並由機器自動標註、未經人工校對，僅供展示端對端自動工作流；支援四周雙邊、烏絲欄、依原件有無呈現之版心與魚尾、宣紙古刻／墨箋暗色配色及一鍵匯出 Obsidian／LaTeX／Typst。
- **本機古籍印坊標記**：支援 `.txt`/`.md`/`.docx`/`.doc`/`.pdf`/`.csv`/`.tsv`/`.json` 匯入，原生渲染殘缺字框（`□`）、墨／硃雙行小注（`【】`/`【硃：】`）、硃批（`⟪⟫`）、校補（`〖〗`）、刪削（`~~`）、校記編號（`①`–`⑳`）、校勘符號（`※△◎●○ˇ`）與 `Qomolangma Ume` 夾縫藏文批注（`〔藏：〕`/`〔藏硃：〕`/`{bo:}`）。
- **`tinbreaker/tangut-text` 典籍**：《類林》、《佛為海龍王說法印經》、《萬病散》、三種《妙法蓮華心經》寫本與《新集碎金置掌文》。

</details>

### 4. 西夏語自動萊比錫標註模型（`Vyutpatti-Tangut-4B v3.1` 與 `tangut-glosser`）與 `Vyutpatti-Tangut-OCR`
- **開源西夏語原生基座與推理大模型（[`Vyutpatti-Tangut-4B v3.1`](https://github.com/LeonieGUO/vyutpatti-tangut)）＋ 確定性 Few-Shot RAG 檢索卡片與 `GX2024.11` 擬音校核（`tangutRagGrounding.ts`）**：
  - **`Vyutpatti-Tangut-4B v3.1`（Apache-2.0 · [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut)）**：基於 `Qwen/Qwen3-4B` 新增 **6,176 個原生 Unicode 西夏字 Token**（壓縮 **`-74.84%`**）。建議使用的 [`sft-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1)（NVIDIA A100-SXM4-40GB，解凍 `embed_tokens`）需搭配 `tangutRagGrounding.ts` 的確定性 `[詞典與佛學參考卡片]`（佛學詞庫 v2.3、Verbinator v3.2、780 條佛典平行 Few-Shot 例句庫與 `\glb` 修復，已接入 Vyutpatti 全四條標註通道）。在小型自動評分測試集上：40 題幻覺探針 `98.25%`（編造率 `2.50%`、假 `U+1792D` `0.00%`）、80 句佛典 Few-Shot RAG `58.25%`（零樣本 `54.22%`）、佛學詞庫 `61.80%`、動詞形態 `60.62%`。已知弱點：譯自藏文的文本仍約在 35–50%、殘字 `□` 補全尚未學會、複合式提問仍可能編造平行詞。另發布實驗性 [`8B v1.0`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-sft)（`Qwen3-8B`），目前整體仍弱於 4B；Apple Silicon 4-bit MLX 版目前僅有 [`v3.0`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3-mlx-4bit)。
  - **`tangut-glosser` V3/V4（Apple Silicon MLX QLoRA）**：本機詞典增強自動標註引擎（`http://127.0.0.1:8765`，零 API Token，離線自動回退雲端模型），亦用於批次生成網站辭書內嵌之 **38,769 條預標註例句**。推論時離線注入 `GX2024.11` 擬音、韓／李詞典候選與 `grammar_kb.json` 審定規則（4,371 淨句 V3 全量評測：嚴格對齊 **100.0%**、同域分詞 F1 **85.35%**、標籤 F1 **70.75%**、虛詞準確率 **75.54%**）。
- **獨立西夏文 OCR 套件（[`Vyutpatti-Tangut-OCR v5.1`](https://github.com/LeonieGUO/vyutpatti-tangut-ocr) · [`Hugging Face`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)）與「雙引擎西夏文機器校勘台」**：
  - **`Vyutpatti-Tangut-OCR v5.1`（MIT · ~366.6 MB 純 CPU ONNX 9 模型套件，~0.42 秒冷啟動，Python 3.10 ＋ ORT 1.17–1.32 驗證）**：100% 獨立從零訓練（零第三方西夏文 OCR 依賴），新增灰度域 `StrokeRestore-v5.1`（4.13 MB FP32 SE-ResUNet × Stage-2 修復圖傳遞，將 16 px 散焦壓測竪排西夏文由 `74.53%` 拉升至 `83.70%`、CER `26.48% → 17.89%` 誤差降 `−32.4%` 且對高清原圖零迴歸），整合 `Line-Historical-V-v4.8`、行草寫本專家 `Line-Manuscript-V-v4.9`、宋元明清刻本漢字專家 `Line-Han-V-v5.0`（`ByteDance/AncientDoc` CC0＋`MTHv2`＋匯文明朝／BabelStone Han；未見 `BlindAncientDoc` `90.94%`）、`Line-H-v4.7`、`Glyph-v5.0`（3.69 萬真實古字，5 大未見歷史字庫盲測：雕版 `95.65%`／《維摩詰經》`94.49%`／`Inv. 574` `86.60%`／`Inv. 799` `99.04%`／`Tang. 5116` Top-24 `91.63%`）、`HanGlyph-v5.0`（未見宋清刻本 Top-1 `90.00%`／`MTHv2` `98.76%`）、`Line-v3.3` 與 `BiLM-v5`（PPL `25.01`）＋漢文 5-gram LM，於 `TangutOCR-Bench` 全集 8,675 行達 **7.91%** 嚴格 CER（**7.85%** Unihan 異體歸一 CER）／**76.58%** 整行精確（Unihan **76.81%**；歷史 7 子集 `10.29%`、西夏微平均 `94.85%`、漢字微平均 `86.97%`、邊框誤報 `0.00%`、未見 `Inv. 799` 刻本 `100.0%`），並附 `--doctor` 自檢、EXIF／16-bit TIFF／CMYK 載入器、Hybrid `DocVLM-7B-v3`、主動學習飛輪（`vyutpatti-feedback`）與社科院對譯表／獨立 XeLaTeX（`.tex`）匯出器。
  - **雙引擎西夏文機器校勘台（內建於萊比錫標註工作台與「圖版對校」工作台）**：支援直接對原件圖版或上傳 PDF 同時驅動**兩套異構 OCR 引擎**（`Vyutpatti-Tangut-OCR v5.1` × 本機選裝 `tangut-mixocr`）辨識同一批 `layout_v3`（含 ±6° 自動糾偏）切分列圖，提供**未旋轉正立逐字切片**、三方並校（既有錄文 × v5.1 × mixocr）、`Vyutpatti-BiLM-v5` Top-5 語境推薦與鍵盤快捷鍵極速裁決；於「圖版對校」中定稿後可直接**批次寫回本葉豎排列**、一鍵匯出**可直接編譯的 XeLaTeX（`.tex`）**，或經 `vyutpatti-feedback` 記錄至隱私隔離飛輪。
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
├── docs/                       # 靜態資源與全站單一數據真源（由 .github/workflows/pages.yml 隨統一 React 靜態版部署）
│   ├── BENCHMARKS.md           # 手寫模板、OCR v5.1 與 Tangut-4B v3.1 完整評測表與 CLI 指令
│   ├── wasm/                   # 內嵌 CHIMERA WASM 物理聲道合成引擎（MIT）
│   ├── fonts/                  # 內嵌 Tangut N4694、Plangothic P1/P2（CJK 擴展 B–I）、Charis SIL 與藏文參考字體
│   └── webdata/                # 全站單一數據真源（71 MB 詞典／預標註分片由 Release webdata-shards-v1 按需下載）
├── client/                     # React + TypeScript + Vite 語文學前端工作台（含 Zustand 與 VITE_STATIC_MODE=1 靜態版）
│   ├── public/                 # 內嵌字體、CHIMERA WASM、古籍封面與手稿底圖（webdata 由 Vite 自 docs/webdata 自動映射）
│   └── src/                    # 閱讀器、⌘K 全站檢索、標註工作台、語料庫、辭書、輸入法、UD 樹圖與 StaticWorkbenchApp
├── server/                     # Node.js 22+ Express API 與零依賴 node:sqlite + FTS5 引擎
│   ├── src/                    # 安全防護、領域路由模組（routes/*.ts）、語料庫與 worker、AncientBookService、IME、標註／知識庫、OCR、VoxFigura 橋接、WebDAV
│   ├── philology/              # 離線轉寫／OCR 橋接、內附範例語料、UD 樹庫與倉頡／四角輸入碼表
│   └── tests/                  # 自動化回歸、語文學數據一致性與安全測試套件
└── scripts/                    # 統計同步（`sync_project_stats.mjs`）、工程守門員（`check_code_budget.mjs`、`check_git_hygiene.mjs`、`check_python_hygiene.py`）、E2E 與編目建置
```

</details>

---

## 模型評測摘要

核心自研模型指標速覽（完整評測表、消融數據與本機 CLI 指令已移至 **[docs/BENCHMARKS.md](docs/BENCHMARKS.md)** 與 **[MODEL_CARD.md](MODEL_CARD.md)**）：

| 配套模型／引擎 | 開源倉庫與權重 | 核心評測指標 |
| --- | --- | --- |
| **`Vyutpatti-Tangut-4B v3.1`**（Apache-2.0 · +6,176 原生西夏字 Token） | [`LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut) · [`sft-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1) | 40 題幻覺探針 **98.25%** · 80 句佛典 Few-Shot RAG **58.25%**（零樣本 54.22%）· 佛學詞庫 **61.80%**（小型自動評測） |
| **`Vyutpatti-Tangut-OCR v5.1`**（MIT · 純 CPU ONNX ＋ `StrokeRestore-v5.1` ＋ `DocVLM-7B-v3`） | [`LeonieGUO/vyutpatti-tangut-ocr`](https://github.com/LeonieGUO/vyutpatti-tangut-ocr) · [`Hugging Face`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr) | `TangutOCR-Bench` 全集 8,675 行嚴格 CER **7.91%**（Unihan **7.85%**）／整行一致 **76.58%**（歷史 7 子集 `10.29%` · 西夏 `94.85%` · 漢字 `86.97%` · 16 px 散焦 `83.70%`／誤差 `−32.4%` · 未見 `Inv. 799` `100.0%` · 誤報 `0.00%`） |
| **自研西夏手寫模板 `v2`**（64×64 Inverse-NLN ＋ Zhang-Suen） | 內建（`docs/webdata/vyutpatti-shapes/`） | 未見字體 *Tangut Yinchuan*（`N = 80`）：Top-1 **50.0%** / Top-5 **81.3%** / Top-10 **93.8%** |
| **`tangut-glosser` V3/V4**（Apple Silicon MLX QLoRA · `:8765`） | 內建串接 ＋ [MODEL_CARD.md](MODEL_CARD.md) | 嚴格對齊 **100.0%** · 分詞 F1 **85.35%** · 標籤 F1 **70.75%** · 38,769 條詞典預標註例句 |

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
