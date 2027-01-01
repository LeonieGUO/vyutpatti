# Vyutpatti — Training & Benchmarks · 模型訓練與評測

Detailed evaluation metrics, model architectures, and local CLI commands for Vyutpatti's handwriting, OCR, and Tangut-native LLM components. See also [MODEL_CARD.md](../MODEL_CARD.md) for `tangut-glosser` V3/V4 monograph benchmarks and data governance.

---

## English

### 1. Vyutpatti Tangut Handwriting Templates (`v2` · 64×64 Inverse-NLN + Zhang-Suen)

Rebuilt from scratch via `scripts/build_vyutpatti_tangut_shapes.m` (macOS CoreText 128×128 supersampling → 64×64 backward-mapped Yamada Nonlinear Density Normalization → Zhang-Suen medial-axis skeletonization & hybrid contours across `Tangut N4694` and `Noto Serif Tangut`), eliminating the horizontal blank-row artifacts of 32×32 forward warping:

| Cross-Font Noisy Handwriting Benchmark (Held-Out *Tangut Yinchuan*, `N = 80`) | Top-1 | Top-5 | Top-10 |
| --- | ---: | ---: | ---: |
| Legacy 32×32 forward-warped templates (3 held-out faces) | 26.3% | 53.8% | 68.8% |
| **Vyutpatti `v2` Inverse-NLN + Zhang-Suen (4 faces + RRF)** | **50.0%** | **81.3%** | **93.8%** |

### 2. Clean-Room Tangut OCR Suite (`Vyutpatti-Tangut-OCR v6.0`) & Flagship `DocVLM-7B-v3`

- **Repository (MIT)**: [github.com/LeonieGUO/vyutpatti-tangut-ocr](https://github.com/LeonieGUO/vyutpatti-tangut-ocr)
- **Pure-CPU ONNX (9 models, ~366.6 MB, ~0.42 s cold load)**: [XiajieGuo/vyutpatti-tangut-ocr](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)
- **Whole-Page GPU DocVLM-7B**: [XiajieGuo/vyutpatti-tangut-docvlm-7b-v3](https://huggingface.co/XiajieGuo/vyutpatti-tangut-docvlm-7b-v3)

Trained 100% from scratch with zero third-party Tangut OCR dependencies. **`v6.0`** unites disagreement-arbitrated vertical Tangut fusion (`Line-Historical-V-v4.8` × `Line-Manuscript-V-v4.9`), grayscale-domain `StrokeRestore-v5.1` (4.13 MB FP32 BatchNorm-free SE-ResUNet) with Stage-2 restored-ink propagation into blur-robust `Glyph-v6.0`, multi-dynasty woodblock Han specialist `Line-Han-V-v5.0` + `HanGlyph-v5.0`, `Line-H-v4.7`, `Line-v3.3`, and 8-layer `BiLM-v6.1` + Tangut & Han 5-gram LMs, integrated into Vyutpatti's Gloss Studio and Plate Collation Workbench alongside an optional **Dual-Engine Machine Collation Workbench** (`Vyutpatti v6.0 × tangut-mixocr`):

| Clean-Room Component / Benchmark | Spec / Holdout Split | Result |
| --- | --- | ---: |
| **`Vyutpatti-Tangut-OCR v6.0` Full Cascade** (`StrokeRestore-v5.1` + `Line-Historical-V-v4.8` × `Line-Manuscript-V-v4.9` + `Line-Han-V-v5.0` + `Line-H-v4.7` + `Glyph-v6.0` + `HanGlyph-v5.0` + `BiLM-v6.1`) | Full `FlagRain/TangutOCR-Bench` (**8,675 rows**, 6,176 Tangut + 11,700 Han + Cyrillic + editorial marks) | **Strict CER `7.54%`** (`7.22%` Unihan) · **Exact Line `77.74%`** (`78.82%` Unihan) · **Hist-7 `9.72%`** · **Tangut Micro `95.61%`** · **Vert-Tg Macro `95.09%`** · **Han Micro `86.97%`** (`87.94%` Unihan) · **Border FPR `0.00%`** |
| **`Vyutpatti-StrokeRestore-v5.1` × `Glyph-v6.0`** (4.13 MB FP32 SE-ResUNet + Stage-2 Restored-Ink Propagation) | 576-Row Simulated 16 px Extreme Defocus Stress-Test | **Vert-Tg `84.86%`** · **CER `26.48% → 17.31%` (`−34.6%` errs vs v5.0)** · **0.00% clean regression** |
| **`Vyutpatti-Glyph-v5.0`** (INT8 ONNX, 6,176 Tangut + 402 IDS, 36.9k real historical glyphs incl. `Inv. 799` & *Lotus Sūtra*) | 5/5 blind historical glyph sweep (woodblock / *Vimalakīrti* / `Inv. 574` / `Inv. 799` / `Tang. 5116`) | **Woodblock `95.65%`** · ***Vimalakīrti* `94.49%`** · **`Inv. 574` `86.60%`** · **`Inv. 799` `99.04%`** · **`Tang. 5116` `91.63%` Top-24** |
| **`Vyutpatti-HanGlyph-v5.0` & `Line-Han-V-v5.0`** (`ByteDance/AncientDoc` CC0 + `MTHv2` + `Huiwen-mincho` & `BabelStone Han`) | Unseen Song–Qing woodblocks & `BlindAncientDoc` / `MTHv2` | **`Line-Han-V-v5.0` `90.94%` unseen `BlindAncientDoc`** · **`HanGlyph-v5.0` `90.00%` Top-1 / `98.76%` `MTHv2`** |
| **`Vyutpatti-Line-v3.3`** (19.5 MB INT8 ONNX, 7-modality Real-PDF SVTR-CTC) | Academic Real-PDFs & Border-Robust Negative Rejection (8–32 ms CPU) | **0.00% Rhyme / 0.06% IAST / 1.08% IPA CER** · **0.42% Neg FPR** |
| **`Vyutpatti-BiLM-v5`** (CPU INT8 + Han 5-gram LM) | Validation Perplexity & Native Lacuna (`□`) Restoration | **PPL `25.01`** · **3-Stage Cascade + 2-pass Cloze** |
| **`Vyutpatti-Tangut-DocVLM-7B-v3`** (`Qwen2.5-VL-7B` ViT+LLM LoRA `r=64` + `--docvlm-hybrid`) | Held-Out Degraded Academic PDFs (36 pages, 6 layouts) | **6.07% Overall CER** (`1.97%` CASS4 · `1.32%` Dhāraṇī3 · `0.86%` IPA/IAST) |
| **Dual-Engine Machine Collation & Flywheel** (`GlossStudioView` + `vyutpatti-feedback`) | Unified `layout_v3` (±6° auto-deskew) + Needleman-Wunsch + `BiLM-v5` Top-5 | **4-way adjudication + XeLaTeX export + privacy-scoped flywheel** |

### 3. Open-Source Tangut-Native Base & Reasoning LLM (`Vyutpatti-Tangut-4B v3.1`)

- **Repository (Apache-2.0)**: [github.com/LeonieGUO/vyutpatti-tangut](https://github.com/LeonieGUO/vyutpatti-tangut)
- **Hugging Face Collection**: [Vyutpatti Tangut Philology Suite](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f) — [`sft-v3.1` (Recommended)](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1) · [`rlvr-v3` (v3.0)](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) · [`8B v1.0` (Experimental)](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-sft) · [`base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base)

Built on `Qwen/Qwen3-4B` with **+6,176 atomic Unicode Tangut tokens** (`-74.84%` compression) using strictly public-domain historical texts and CC BY-SA 4.0 datasets (`UD_Tangut-MiCA`, `FlagRain/Tangut-dictionary v1.0.0`, `semakosa` `GX2024.11`). Recommended checkpoint **`sft-v3.1`** (NVIDIA A100-SXM4-40GB, unfrozen `embed_tokens`) is paired with deterministic `[詞典與佛學參考卡片]` RAG grounding (Buddhist Lexicon v2.3 + Verbinator v3.2 + 780-sentence Buddhist parallel Few-Shot bank) and `GX2024.11` `\glb` repair (`server/src/tangutRagGrounding.ts`):

| Small Automatic Test Set (NVIDIA A100-40GB) | `rlvr-v2` (v2.0) | `rlvr-v3` (v3.0) | **`sft-v3.1` (v3.1 Recommended)** |
| --- | ---: | ---: | ---: |
| **40-Item Hallucination Probes ↑** | 25.13% | **98.25%** | **98.25%** (`2.50%` fabrication, `0.00%` fake `U+1792D`) |
| **80-Item Buddhist Running-Text (Zero-Shot)** | 52.01% | 54.11% | **54.22%** (`58.25%` with Few-Shot RAG) |
| **Held-Out Buddhist Lexicon v2.3 (60)** | 52.65% | 61.28% | **61.80%** |
| **Held-Out Verb Morphology v3.2 (40)** | 58.53% | **61.25%** | 60.62% |

> **Known limitations**: Texts translated from Tibetan remain around 35–50%, manuscript lacuna (`□`) restoration is not learned, compound prompts can still trigger fabricated parallels, and the experimental `8B v1.0` (`Qwen3-8B`) checkpoint currently underperforms the 4B model. An Apple Silicon 4-bit MLX build is available for `v3.0` (`vyutpatti-tangut-4b-rlvr-v3-mlx-4bit`).

### Local & CLI Commands

**Local `tangut-glosser` V3/V4 (Apple Silicon MLX, ~20 min swap-free on 16 GB M4):**
```bash
python3 -m venv .venv-mlx && .venv-mlx/bin/pip install mlx mlx-lm
bash scripts/run_pipeline.sh
.venv-mlx/bin/python -m tangut_glosser.train_mlx --config configs/mlx_lora_m4_v3.yaml
.venv-mlx/bin/python -m tangut_glosser.serve_api --port 8765
```

**Clean-Room `Vyutpatti-Tangut-OCR v6.0` & Dual-Engine Machine Collation (Pure CPU / Optional Hybrid `DocVLM-7B`):**
```bash
pip install vyutpatti-tangut-ocr
vyutpatti-ocr-download                                        # Pure-CPU ONNX -> ~/.vyutpatti-ocr/
vyutpatti-ocr --doctor                                        # Verify ORT, models & image codecs
vyutpatti-ocr folio.png --mode page --out folio.json          # 3-stage cascade, StrokeRestore-v5.1, ±6° deskew & □ restore
vyutpatti-table-ocr --pdf monograph.pdf --format gloss        # Bordered / three-line / borderless CASS tables & XeLaTeX
# Dual-Engine Machine Collation API (Vyutpatti v6.0 x optional local tangut-mixocr):
curl -F "file=@folio.png" -F "mode=dual" http://127.0.0.1:3188/api/gloss/ocr-collate
```

---

## 繁體中文

### 1. Vyutpatti 自研西夏手寫模板（`v2` · 64×64 Inverse-NLN ＋ Zhang-Suen）

由 `scripts/build_vyutpatti_tangut_shapes.m` 從開源字體（`Tangut N4694` 與 `Noto Serif Tangut`）以 128×128 超採樣渲染，經 **64×64 逆向非線性密度歸一化（Inverse-NLN）** 與 **Zhang-Suen 中軸骨架化**重建，根除低解析度正向拉伸的橫向斷裂帶：

| 跨字體雜訊手寫基準測試（未見第三字體 *Tangut Yinchuan*，`N = 80`） | Top-1 | Top-5 | Top-10 |
| --- | ---: | ---: | ---: |
| 舊版 32×32 正向拉伸模板（3 留一字體） | 26.3% | 53.8% | 68.8% |
| **Vyutpatti `v2` Inverse-NLN＋中軸骨架（四模態＋RRF）** | **50.0%** | **81.3%** | **93.8%** |

### 2. 西夏文 OCR 套件（`Vyutpatti-Tangut-OCR v6.0`）與旗艦 `DocVLM-7B-v3`

獨立 MIT 開源倉庫：**[github.com/LeonieGUO/vyutpatti-tangut-ocr](https://github.com/LeonieGUO/vyutpatti-tangut-ocr)** · **純 CPU ONNX 權重（9 模型 ~366.6 MB，~0.42 秒冷啟動）**：**[XiajieGuo/vyutpatti-tangut-ocr](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)** · **整頁 GPU DocVLM-7B**：**[XiajieGuo/vyutpatti-tangut-docvlm-7b-v3](https://huggingface.co/XiajieGuo/vyutpatti-tangut-docvlm-7b-v3)**。

| 模組／功能 | 規格與留出盲測集 | 實測結果 |
| --- | --- | ---: |
| **`Vyutpatti-Tangut-OCR v6.0` 完整級聯**（`StrokeRestore-v5.1`＋`Line-Historical-V-v4.8` × `Line-Manuscript-V-v4.9`＋`Line-Han-V-v5.0`＋`Line-H-v4.7`＋`Glyph-v6.0`＋`HanGlyph-v5.0`＋`BiLM-v6.1`） | `FlagRain/TangutOCR-Bench` **全集 8,675 行**（6,176 西夏＋11,700 刻本漢字＋西里爾＋檢索符號） | **嚴格 CER `7.54%`**（Unihan 異體歸一 `7.22%`）· **整行一致 `77.74%`**（Unihan `78.82%`）· **歷史 7 子集 `9.72%`** · **西夏微平均 `95.61%`** · **直排西夏宏平均 `95.09%`** · **漢字微平均 `86.97%`**（Unihan `87.94%`）· **邊框誤報 `0.00%`** |
| **`Vyutpatti-StrokeRestore-v5.1` × `Glyph-v6.0`**（4.13 MB FP32 SE-ResUNet＋Stage-2 修復圖傳遞） | 576 行 16 px 極限散焦壓測 | **竪排西夏 `84.86%`** · **CER `26.48% → 17.31%`（較 v5.0 誤差 `−34.6%`）** · **高清零迴歸** |
| **`Vyutpatti-Glyph-v5.0`**（INT8 ONNX，6,176 字＋402 IDS，3.69 萬真實古字含 `Inv. 799` 與《法華經》） | 5 大未見歷史字庫盲測（雕版／《維摩詰經》／`Inv. 574`／`Inv. 799`／`Tang. 5116`） | **雕版 `95.65%`** · **《維摩詰經》`94.49%`** · **`Inv. 574` `86.60%`** · **`Inv. 799` `99.04%`** · **`Tang. 5116` `91.63%` Top-24** |
| **`Vyutpatti-HanGlyph-v5.0` 與 `Line-Han-V-v5.0`**（`ByteDance/AncientDoc` CC0＋`MTHv2`＋匯文明朝／BabelStone Han） | 未見宋元明清刻本與 `BlindAncientDoc`／`MTHv2` | **`Line-Han-V-v5.0` 未見 `BlindAncientDoc` `90.94%`** · **`HanGlyph-v5.0` 宋清刻本 Top-1 `90.00%` / `MTHv2` `98.76%`** |
| **`Vyutpatti-Line-v3.3`**（19.5 MB INT8 ONNX，7 模態 Real-PDF SVTR-CTC） | 學術論文 PDF 與抗框線負樣本拒識（CPU 8–32 ms） | **韻部 0.00% / IAST 0.06% / IPA 1.08% CER** · **負樣本誤報 0.42%** |
| **`Vyutpatti-BiLM-v5`**（純 CPU INT8 ＋ 漢文 5-gram LM） | 驗證困惑度與原生殘字 `□` 補全 | **PPL `25.01`** · **三級級聯＋雙輪完形重排** |
| **`Vyutpatti-Tangut-DocVLM-7B-v3`**（`Qwen2.5-VL-7B` ViT+LLM LoRA `r=64`＋`--docvlm-hybrid`） | 退化學術 PDF 留出盲測（36 頁、6 種版面） | **整體 CER `6.07%`**（社科院四行 `1.97%` · 密咒三行 `1.32%` · IPA/IAST `0.86%`） |
| **雙引擎機器校勘台與主動學習飛輪**（`GlossStudioView`＋`vyutpatti-feedback`） | 統一 `layout_v3`（±6° 自動糾偏）＋Needleman-Wunsch＋`BiLM-v5` Top-5 | **原圖四選一裁決＋獨立 XeLaTeX 匯出＋隱私隔離飛輪** |

### 3. 開源西夏語原生基座與推理大模型（`Vyutpatti-Tangut-4B v3.1`）

獨立 Apache-2.0 開源倉庫：**[github.com/LeonieGUO/vyutpatti-tangut](https://github.com/LeonieGUO/vyutpatti-tangut)** · **Hugging Face 權重**（[精選合集](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f)）：[`sft-v3.1`（建議使用）](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1) · [`rlvr-v3`（v3.0）](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) · [`8B v1.0`（實驗性）](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-sft) · [`base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base)。

| 小型自動評分測試集（NVIDIA A100-40GB） | `rlvr-v2` (v2.0) | `rlvr-v3` (v3.0) | **`sft-v3.1`（v3.1 建議使用）** |
| --- | ---: | ---: | ---: |
| **40 題幻覺探針 ↑** | 25.13% | **98.25%** | **98.25%**（編造率 `2.50%`、假 `U+1792D` `0.00%`） |
| **80 句跨文體佛典實測（零樣本）** | 52.01% | 54.11% | **54.22%**（搭配 Few-Shot RAG 達 **58.25%**） |
| **佛教詞庫 v2.3（60 題）留出集** | 52.65% | 61.28% | **61.80%** |
| **動詞形態 v3.2（40 題）留出集** | 58.53% | **61.25%** | 60.62% |

> **已知弱點**：譯自藏文的文本仍約在 35–50%、殘字 `□` 補全尚未學會、複合式提問仍可能編造平行詞；實驗性 `8B v1.0`（`Qwen3-8B`）目前整體仍弱於 4B。Apple Silicon 4-bit MLX 版目前僅提供 `v3.0`（`vyutpatti-tangut-4b-rlvr-v3-mlx-4bit`）。
