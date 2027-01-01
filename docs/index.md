# Vyutpatti (`ཚིག་དོན་རིག་པ།`)

**Open-source online Tangut (Xixia) dictionary, Verbinator, IME, font converter, 11-catalog manuscript search & digital philology workbench.**  
**以西夏語文學與佛教文獻研究為核心的開源數位語文學工作台。**

- **Live Web App:** https://leonieguo.github.io/vyutpatti/
- **Tool Guide & Bilingual FAQ:** https://leonieguo.github.io/vyutpatti/guide.html
- **AI / LLM Index:** https://leonieguo.github.io/vyutpatti/llms.txt · https://leonieguo.github.io/vyutpatti/llms-full.txt
- **Source & Desktop Installers:** https://github.com/LeonieGUO/vyutpatti
- **Software DOI:** https://doi.org/10.5281/zenodo.25386035

---

## Core Browser Tools (Free, Zero Install, Zero API Key)

| Module | What It Does | Direct Link |
| --- | --- | --- |
| **Tangut Lexicon & Verbinator** (`西夏語字詞檢索`) | Unified lookup across **32,488 entries**: Han Xiaomang (25,209), Li Fanwen (4,505), *Tangut Buddhist Lexicon* (1,937 entries w/ 1,463 Tibetan & 823 Sanskrit equivalents), and *Tangut Verbinator* (837 verbs w/ Stem A/B alternations, volitionality, valency & directional prefixes), plus 7-scholar phonology, handwriting lookup, 742 radicals, *Wenhai* (3,070) & `Tangut-Dhvani` audio. | https://leonieguo.github.io/vyutpatti/#lexicon |
| **Online Tangut IME** (`西夏文在線輸入法`) | Browser Unicode Tangut input via KAWASAKI Tangut Cangjie (11,792 codes + 26-key dead-key keyboard), Four-Corner, Li Fanwen IDs, GX2024.11/GHC readings, and Chinese/English glosses. | https://leonieguo.github.io/vyutpatti/#ime |
| **Tangut Font Converter `V1.5.1`** (`西夏語字體轉換器`) | Bidirectional lossless conversion across JYS (`XXZT`), Taiwan `tangut`, XMXH PUA, `L08-xxxx`, and Unicode Tangut, including browser-side layout-preserving `.docx` export. | https://leonieguo.github.io/vyutpatti/#converter |
| **Extant Tangut Manuscript Search** (`存世西夏文獻檢索`) | Search **28,045 shelfmarks** across 11 international catalogs (Zhang Enfu 2024, Gorbacheva–Kyčanov 1963, Grinstead 1971, Nishida 1977, Kyčanov 1999, Hui–Duan 2015, BabelStone IOM RAS & BL EAP140) with Cyrillic↔Latin normalization. | https://leonieguo.github.io/vyutpatti/#catalog |
| **Corpus & Vertical Classics** (`語料庫與古籍豎排`) | Vertical woodblock editions of *Leilin* (`《類林》`, 2,985 lines), *Suijin* (`《碎金》`, 116), and *Ezang 15* (`《俄藏15》`, 69), *Juyongguan* 4-language parallels (177 verified + 264 parallels), and 3,170 `tinbreaker/tangut-text` lines. | https://leonieguo.github.io/vyutpatti/#corpus |
| **UD Syntax Workbench** (`UD 句法與依存樹`) | Grew-match pattern queries, 5-language UD word-order statistics, and interactive SVG dependency trees for `UD_Tangut-MiCA` (503 trees). | https://leonieguo.github.io/vyutpatti/#syntax |
| **Bilingual Reader Demo** (`雙語學術閱讀器`) | Open-access parallel philological reading showcase (Zhouyang Ma, *JAOS* 2025) with 171 aligned paragraphs, 94 synced footnotes, and 38 inline Leipzig glosses. | https://leonieguo.github.io/vyutpatti/#reader |

---

## Local Desktop App & Read-Only MCP Server

- **Desktop Installers (macOS `.dmg` / Windows `.exe` / Linux `.AppImage`):** Unlock offline SQLite + FTS5 search, optional user-supplied dictionary scan import, the Plate Collation Workbench (`圖版對校`), Interactive Ancient-Book Vertical Typesetter, custom PDF/DOCX/PPT import, Citation-Grounded Research Knowledge Base, local `Vyutpatti-Tangut-OCR`, and local `tangut-glosser`. Download from https://github.com/LeonieGUO/vyutpatti/releases.
- **Read-Only MCP Server (`mcp/vyutpatti-mcp.mjs`):** Connect Claude Code, Claude Desktop, Cursor, Codex, or Gemini CLI directly to Vyutpatti's local Tangut lexicon, Buddhist terminology, Verbinator, 11-catalog manuscript index, font converter, and citation generator using Node.js >= 22 (zero extra dependencies). See https://github.com/LeonieGUO/vyutpatti/blob/main/mcp/README.md.
