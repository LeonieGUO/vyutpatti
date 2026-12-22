# Third-Party Licenses & Data Attribution

Vyutpatti's original source code (TypeScript, JavaScript, Python, CSS, and documentation) is licensed under the **MIT License** (see [LICENSE](LICENSE)).

> **Important Scope Notice**: The **MIT License applies solely to Vyutpatti's original source code and software documentation**. Third-party datasets, lexical reference indexes, bundled fonts, and optional dictionary data packs listed below are **not** covered by the MIT License and remain governed strictly by their respective authors', publishers', and upstream licenses.

---

## 1. Linguistic Treebanks & Datasets

| Asset / Path | Upstream Project & Authors | License / Terms |
| --- | --- | --- |
| `server/philology/ud-treebanks/txg_mica-ud-test.conllu` | **UD_Tangut-MiCA** ([UniversalDependencies/UD_Tangut-MiCA](https://github.com/UniversalDependencies/UD_Tangut-MiCA)) | **CC BY-SA 4.0** |
| `server/philology/ud-treebanks/lzh_kyoto-ud-test.conllu` | **UD_Classical_Chinese-Kyoto** ([UniversalDependencies/UD_Classical_Chinese-Kyoto](https://github.com/UniversalDependencies/UD_Classical_Chinese-Kyoto)) | **CC BY-SA 4.0** |
| `server/philology/ud-treebanks/zh_gsd-ud-test.conllu` | **UD_Chinese-GSD** ([UniversalDependencies/UD_Chinese-GSD](https://github.com/UniversalDependencies/UD_Chinese-GSD)) | **CC BY-SA 4.0** |
| `server/philology/ud-treebanks/sa_ufal-ud-test.conllu` | **UD_Sanskrit-UFAL** ([UniversalDependencies/UD_Sanskrit-UFAL](https://github.com/UniversalDependencies/UD_Sanskrit-UFAL)) | **CC BY-SA 4.0** |
| `server/philology/ud-treebanks/pi_palicanon-ud-test.conllu` | **UD_Pali-PaliCanon** ([UniversalDependencies/UD_Pali-PaliCanon](https://github.com/UniversalDependencies/UD_Pali-PaliCanon)) | **CC BY-SA 4.0** |
| `server/philology/data/tangut/pronunciation_20250507.tsv` | **`semakosa/tangut-tools` (`GX2024.11`)** — Xun Gong (University of Vienna) & contributors ([github.com/semakosa/tangut-tools](https://github.com/semakosa/tangut-tools)) | Upstream open-source license |
| `server/philology/tangut_ime_table.json` | **`tangut_xhzd` / Gu-Jin Wenzi Jicheng** — Jerry You & [ccamc.org](http://ccamc.org) | Open scholarly IME data |
| `server/philology/data/tangut/tgt_data.db` & `docs/webdata/tangut_*.json` | Derived from open Tangut lexical/phonological tables ([tinbreaker/Tangut-Script-Annotation-Tool](https://tinbreaker.github.io/Tangut-Script-Annotation-Tool/), `GX2024.11`, GHC, and `ccamc.org`) | Non-commercial scholarly attribution |
| `server/philology/data/tangut/font_maps.json` & `docs/webdata/font_maps.json` | **Tangut Font Converter V1.5** cross-encoding tables (JYS, TW `tangut`, XMXH, `L08`, Unicode) | Community open mapping tables |
| `docs/webdata/han_index.json`, `docs/webdata/dict_shards/*.json`, `docs/webdata/pregloss_shards/*.json` | Structured online lookup index & automated rule-based Draft pre-glosses referencing Han Xiaomang (韓小忙), *Xixiawen Cidian* (《西夏文詞典》, 2021) and Li Fanwen (李範文), *Jianming Xia-Han Zidian* (《簡明夏漢字典》, 2012) | **Excluded from MIT License.** Provided strictly for non-commercial academic philological reference & lookup; underlying dictionary copyrights belong exclusively to their respective authors and publishers. Automated `Draft` glosses are unverified machine-generated aids. Rights holders with any concern may contact [xiajie.guo@studium.uni-hamburg.de](mailto:xiajie.guo@studium.uni-hamburg.de) for immediate review or removal |
| `client/public/webdata/wenhai_index.json` & `docs/webdata/wenhai_index.json` | **Andrew West (BabelStone)** — *Sea of Writing (Wenhai 《文海》)* index & 97-rhyme / 11-mixed-class structure ([`Wenhai.html`](https://www.babelstone.co.uk/Tangut/Wenhai.html), [`WenhaiLookup.html`](https://www.babelstone.co.uk/Tangut/WenhaiLookup.html)), based on Shi Jinbo, Bai Bin & Huang Zhenhua, *Wenhai Yanjiu* (《文海研究》, Beijing, 1983) | **Excluded from MIT License.** Scholarly lookup index with full attribution; woodblock facsimile images are referenced directly from BabelStone (`babelstone.co.uk/Tangut/Wenhai/`) and are not redistributed inside this repository |
| `client/public/webdata/mkpoli/*` & `docs/webdata/mkpoli/*` | **`mkpoli/tangut-input`** ([github.com/mkpoli/tangut-input](https://github.com/mkpoli/tangut-input), Copyright (c) 2026 mkpoli) — 32×32 multi-font handwriting shape masks (`tangut-shapes*.bin.gz`), stroke counts, *The Digital Wenhai* fanqie chains (`tangut-wenhai.json.gz`, Mathieu Beaudouin 2026, **CC BY 4.0**), and Tangut rhyme/transcription tables (`tangut-rhymes.json.gz`, `tangut-gong-rhymes.json`, `tangut-chinese-rhymes.json`, `tangut-tibetan-rhymes.json`) | **MIT License** (code & shape matcher); upstream datasets retain their respective licenses (**CC BY 4.0** for *The Digital Wenhai*; scholarly attribution for phonological/transcription tables) |
| `docs/webdata/tangut_catalog_2024.json` | Zhang Enfu (張恩輔), *General Catalog of Extant Tangut and Khara-Khoto Manuscripts (2024 Edition)* ([Academia.edu](https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_)) | Online searchable index included with direct authorization from the author; original catalog copyright belongs to Zhang Enfu |
| `server/philology/starter-data/ma_2025_atisa_sample.json` | Zhouyang Ma, *"Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources"*, *JAOS* 145.1 (2025), [OEAW Open Access](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf) | Open-access scholarly sample; original copyright belongs to the author / publisher |
| `server/philology/starter-data/tinbreaker_tangut_text_corpus.json` & `docs/webdata/tinbreaker_corpus.json` | **`tinbreaker/tangut-text`** ([github.com/tinbreaker/tangut-text](https://github.com/tinbreaker/tangut-text)) — compiling *Leilin* (Guillaume Jacques's *Leilin database*), *Sāgara-nāgarāja-paripṛcchā* (T599, BabelStone), *Wanbingsan* (BabelStone), *Lotus Heart Sūtra* three witnesses (Sun Bojun), and *Xinji Suijin Zhizhangwen* (Odaka Yūji / Nie Hongyin & Shi Jinbo) | Non-commercial scholarly attribution; upstream textual scholarship belongs to respective authors |
| `server/philology/starter-data/nishida_1989_seika_moji.json` | **`patrick-llgc/Learning-Tangut`** ([github.com/patrick-llgc/Learning-Tangut](https://github.com/patrick-llgc/Learning-Tangut)) — Unofficial Chinese translation of Dr. Tatsuo Nishida (西田龍雄, 1989), *The Story of Tangut Script* (《西夏文字の話》) | Excluded from MIT License; non-commercial scholarly reading reference for local desktop reader with attribution to author & translator |

---

## 2. Bundled Fonts

| Font File(s) | Upstream Source | License |
| --- | --- | --- |
| `CharisSIL-Regular.woff2`, `CharisSIL-Italic.woff2` | **SIL International** — Charis SIL | **SIL Open Font License 1.1 (OFL-1.1)** |
| `TiroDevanagariSanskrit-Regular.woff2`, `TiroDevanagariSanskrit-Italic.woff2` | **Tiro Typeworks** — Tiro Devanagari Sanskrit | **SIL Open Font License 1.1 (OFL-1.1)** |
| `Qomolangma-Betsu.woff2` | **China Tibetology Research Center (Qomolangma Tibetan Fonts)** | Open academic/free redistribution |
| `client/public/fonts/Tangut_N4694_V17.woff2`, `docs/fonts/Tangut_N4694_V17.woff2` | **Tangut Unicode / N4694 & BabelStone community** (Andrew West et al.) | Open Unicode Tangut reference font |
| `client/public/fonts/PlangothicP1-Regular.woff2`, `PlangothicP2-Regular.woff2` (& `docs/fonts/`) | **Plangothic Project** (`V2.9.5795`, [Fitzgerald-Porthmouth-Koenigsegg/Plangothic_Project](https://github.com/Fitzgerald-Porthmouth-Koenigsegg/Plangothic_Project)) — Full CJK Unified Ideographs Extensions B–I (`U+20000–U+323AF`) | **SIL Open Font License 1.1 (OFL-1.1)** |

---

## 3. External Optional Integrations & Tools

- **vRain (`shanleiguang/vRain`)** ([github.com/shanleiguang/vRain](https://github.com/shanleiguang/vRain), Copyright (c) 2025 shanleiguang): **MIT License**. Design and typographic inspiration for Vyutpatti's local browser-based Tangut Ancient Book Vertical Typesetter & Live Layout Studio (`client/src/utils/ancientBookTypesetter.ts`, `client/src/components/AncientBookTypesetterStudio.tsx`), re-implemented cleanly in TypeScript/CSS without redistributing Perl/PDF::Builder code or third-party fonts.
- **CHIMERA Vocal Synth (`chimera.wasm`)** ([github.com/jamesondh/chimera-vocal-synth](https://github.com/jamesondh/chimera-vocal-synth), Copyright (c) 2026 Jameson Hodge): **MIT License** (see `docs/wasm/LICENSE-CHIMERA.txt` and `client/public/wasm/LICENSE-CHIMERA.txt`). Bundled as a self-contained WebAssembly physical vocal-tract synthesizer for Tangut reconstructed pronunciation (`GX2024.11` & `GHC`).
- **FlagRain `tangut-mixocr`** (`mixocr-v4.9`, [github.com/FlagRain/tangut-mixocr](https://github.com/FlagRain/tangut-mixocr)): **MIT License** (downloaded on demand when local OCR is enabled).
- **Central Academy of Fine Arts (CAFA) Library Self-Built Digital Resources** ([`dlib.cafa.edu.cn/viewer/5216`](http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=)): Open-access high-resolution rubbing of *Hexaglot Inscriptions of the Cloud Platform Archway at Juyongguan (East Wall)* (《居庸關雲台券洞六種文字石刻（東側石壁）》), linked externally from the Juyongguan corpus & parallel edition views.
- **DharmaMitra** ([dharmamitra.org](https://dharmamitra.org)): External web OCR service for Sanskrit and Classical Tibetan.
- **Hamburg Manual of Style for Tibetology (HMST)**: Editorial and transliteration standard by Prof. Dorji Wangchuk (Universität Hamburg).
- **Optional Dictionary Data Pack (`dict-data-v1`)**: Provided separately via GitHub Releases solely for non-commercial academic philological study; underlying dictionary copyrights belong strictly to their respective authors and publishers. If you are a rights holder and have any concern, please contact [xiajie.guo@studium.uni-hamburg.de](mailto:xiajie.guo@studium.uni-hamburg.de).
