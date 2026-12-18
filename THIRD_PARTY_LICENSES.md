# Third-Party Licenses & Data Attribution

Vyutpatti's original source code (TypeScript, JavaScript, Python, CSS, and documentation) is licensed under the **MIT License** (see [LICENSE](LICENSE)).

Bundled third-party linguistic treebanks, philological reference tables, fonts, and open-access sample materials remain governed by their respective upstream licenses and attributions below:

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
| `docs/webdata/tangut_catalog_2024.json` | Zhang Enfu (張恩輔), *General Catalog of Extant Tangut and Khara-Khoto Manuscripts (2024 Edition)* ([Academia.edu](https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_)) | Online searchable index included with direct authorization from the author; original catalog copyright belongs to Zhang Enfu |
| `server/philology/starter-data/ma_2025_atisa_sample.json` | Zhouyang Ma, *"Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources"*, *JAOS* 145.1 (2025), [OEAW Open Access](https://epub.oeaw.ac.at/0xc1aa5572_0x00402c68.pdf) | Open-access scholarly sample; original copyright belongs to the author / publisher |

---

## 2. Bundled Fonts

| Font File(s) | Upstream Source | License |
| --- | --- | --- |
| `CharisSIL-Regular.woff2`, `CharisSIL-Italic.woff2` | **SIL International** — Charis SIL | **SIL Open Font License 1.1 (OFL-1.1)** |
| `TiroDevanagariSanskrit-Regular.woff2`, `TiroDevanagariSanskrit-Italic.woff2` | **Tiro Typeworks** — Tiro Devanagari Sanskrit | **SIL Open Font License 1.1 (OFL-1.1)** |
| `Qomolangma-Betsu.woff2` | **China Tibetology Research Center (Qomolangma Tibetan Fonts)** | Open academic/free redistribution |
| `Tangut_N4694_V17.woff2` | **Tangut Unicode / N4694 & BabelStone community** (Andrew West et al.) | Open Unicode Tangut reference font |

---

## 3. External Optional Integrations & Tools

- **FlagRain `tangut-mixocr`** (`mixocr-v4.9`, [github.com/FlagRain/tangut-mixocr](https://github.com/FlagRain/tangut-mixocr)): **MIT License** (downloaded on demand when local OCR is enabled).
- **DharmaMitra** ([dharmamitra.org](https://dharmamitra.org)): External web OCR service for Sanskrit and Classical Tibetan.
- **Hamburg Manual of Style for Tibetology (HMST)**: Editorial and transliteration standard by Prof. Dorji Wangchuk (Universität Hamburg).
- **Optional Dictionary Data Pack (`dict-data-v1`)**: Provided separately via GitHub Releases solely for non-commercial academic philological study; underlying dictionary copyrights belong strictly to their respective authors and publishers. If you are a rights holder and have any concern, please contact [xiajie.guo@studium.uni-hamburg.de](mailto:xiajie.guo@studium.uni-hamburg.de).
