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

### 2. Clean-Room Tangut OCR Suite (`Vyutpatti-Tangut-OCR v4.7`) & Flagship `DocVLM-7B-v3`

- **Repository (MIT)**: [github.com/LeonieGUO/vyutpatti-tangut-ocr](https://github.com/LeonieGUO/vyutpatti-tangut-ocr)
- **Pure-CPU INT8 ONNX (~314.5 MB, ~0.35 s cold load)**: [XiajieGuo/vyutpatti-tangut-ocr](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)
- **Whole-Page GPU DocVLM-7B**: [XiajieGuo/vyutpatti-tangut-docvlm-7b-v3](https://huggingface.co/XiajieGuo/vyutpatti-tangut-docvlm-7b-v3)

Trained 100% from scratch with zero third-party Tangut OCR dependencies. **`v4.7`** uses a frame-aligned character-level weak-column expert-fusion 3-stage cascade (`Line-Historical-V-v4.7` + `Line-Manuscript-V-v4.7` + `Line-H-v4.7` + class-balanced `HanGlyph-v4.4` + `Glyph-v4.2` + historical/modern Chinese 5-gram LM + `Line-v3.3`), integrated into Vyutpatti's Gloss Studio and Plate Collation Workbench alongside an optional **Dual-Engine Machine Collation Workbench** (`Vyutpatti v4.7 × tangut-mixocr`):

| Clean-Room Component / Benchmark | Spec / Holdout Split | Result |
| --- | --- | ---: |
| **`Vyutpatti-Line-Historical-V-v4.7` + `Line-Manuscript-V-v4.7` + `Line-H-v4.7` + `HanGlyph-v4.4`** | Full `FlagRain/TangutOCR-Bench` (**8,675 rows**, 6,176 Tangut + 11,700 Han + Cyrillic + editorial marks) | **Overall CER `10.20%`** (`-3.40 pts` vs v4.6) · **Exact Line `70.21%`** · **Vertical Macro `92.57%`** · **Merged Han `82.77%`** · **`zzz_typeset 3.52% CER (82.6% exact)`** · **Border FPR `0.00%`** |
| **`Vyutpatti-Glyph-v4.2`** (73.5 MB INT8 ONNX, 6,176 Tangut + 402 IDS, 12.8k real 12th-c. woodblock glyphs) | Unseen 12th-c. woodblock folios (1,355 glyphs) · Blind `Tang. 5116` (848 glyphs, CPU) | **Unseen Woodblock `93.58%` Top-1 / `99.41%` Top-24** · **Blind `Tang. 5116` `60.73%` Top-1 / `89.27%` Top-24** |
| **`Vyutpatti-Line-v3.3`** (19.5 MB INT8 ONNX, 7-modality Real-PDF SVTR-CTC) | Academic Real-PDFs & Border-Robust Negative Rejection (8–32 ms CPU) | **0.00% Rhyme / 0.06% IAST / 1.08% IPA CER** · **0.42% Neg FPR** |
| **`Vyutpatti-BiLM-v4`** (26.9 MB CPU: 6L 13.08M INT8 + 5-gram, 652k leak-filtered corpus) | Validation Perplexity & Native Lacuna (`□`) Restoration | **PPL `35.07`** (down from `40.18`) · **3-Stage Cascade + 2-pass Cloze** |
| **`Vyutpatti-Tangut-DocVLM-7B-v3`** (`Qwen2.5-VL-7B` ViT+LLM LoRA `r=64` + `--docvlm-hybrid`) | Held-Out Degraded Academic PDFs (36 pages, 6 layouts) | **6.07% Overall CER** (`1.97%` CASS4 · `1.32%` Dhāraṇī3 · `0.86%` IPA/IAST) |
| **Dual-Engine Machine Collation & Flywheel** (`GlossStudioView` + `vyutpatti-feedback`) | Unified `layout_v3` (±6° auto-deskew) + Needleman-Wunsch + `BiLM-v4` Top-5 | **4-way adjudication + XeLaTeX export + privacy-scoped flywheel** |

### 3. Open-Source Tangut-Native Base & Reasoning LLM (`Vyutpatti-Tangut-4B v3.0`)

- **Repository (Apache-2.0)**: [github.com/LeonieGUO/vyutpatti-tangut](https://github.com/LeonieGUO/vyutpatti-tangut)
- **Hugging Face Collection**: [Vyutpatti Tangut Philology Suite](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f) — [`rlvr-v3` (Flagship)](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) · [`sft-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3) · [`rlvr-v2`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v2) · [`base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base)

Built on `Qwen/Qwen3-4B` with **+6,176 atomic Unicode Tangut tokens** (`-74.84%` compression) using strictly public-domain historical texts and CC BY-SA 4.0 datasets (`UD_Tangut-MiCA`, `FlagRain/Tangut-dictionary v1.0.0`, `semakosa` `GX2024.11`). **`v3.0`** refreshes CPT (`unfreeze_embed=True`, `49.3%` Buddhist chars, `cpt_train_loss = 0.6753`) + dual-mode RAG/zero-shot SFT (`10,337` train / `327` valid, `sft_eval_loss = 0.2980`) + **7-verifier anti-hallucination GRPO** (`grpo_loss = 0.0017`), paired with deterministic `[詞典與佛學參考卡片]` RAG grounding & `GX2024.11` `\glb` repair (`server/src/tangutRagGrounding.ts`):

| Evaluation Benchmark (`v3_0_summary.json` · NVIDIA A100-40GB) | `rlvr-v2` (v2.0) | **`sft-v3` (v3.0 SFT)** | **`rlvr-v3` (v3.0 Flagship)** |
| --- | ---: | ---: | ---: |
| **40-Item Anti-Hallucination Score ↑** | 25.13% | 96.50% | **98.25% (+73.12 pts)** |
| **Hallucination / Fabrication Rate ↓** | 70.00% | 5.00% | **2.50% (-67.50 pts)** |
| **Fake `U+1792D` Catalog-ID Rate ↓ / Calibrated Abstention ↑** | 47.50% / 0.00% | **0.00% / 100.0%** | **0.00% / 100.0%** |
| **80-Item Multi-Genre Buddhist Running-Text (Zero-Shot)** | 52.01% | **54.49% (+2.48)** | 54.11% (`0.00%` RAG fabrication) |
| **Held-Out Buddhist Lexicon v2.3 (60) & Verb Morphology v3.2 (40)** | 52.65% / 58.53% (`55.59%`) | **61.63% / 61.25% (`61.44%`, +5.85)** | 61.28% / **61.25%** (`61.27%`) |

### Local & CLI Commands

**Local `tangut-glosser` V3/V4 (Apple Silicon MLX, ~20 min swap-free on 16 GB M4):**
```bash
python3 -m venv .venv-mlx && .venv-mlx/bin/pip install mlx mlx-lm
bash scripts/run_pipeline.sh
.venv-mlx/bin/python -m tangut_glosser.train_mlx --config configs/mlx_lora_m4_v3.yaml
.venv-mlx/bin/python -m tangut_glosser.serve_api --port 8765
```

**Clean-Room `Vyutpatti-Tangut-OCR v4.7` & Dual-Engine Machine Collation (Pure CPU / Optional Hybrid `DocVLM-7B`):**
```bash
pip install vyutpatti-tangut-ocr
vyutpatti-ocr-download                                        # INT8 ONNX -> ~/.vyutpatti-ocr/
vyutpatti-ocr folio.png --mode page --out folio.json          # 3-stage cascade, ±6° auto-deskew & lacuna □ restore
vyutpatti-table-ocr --pdf monograph.pdf --format gloss        # Bordered / three-line / borderless CASS tables & XeLaTeX
# Dual-Engine Machine Collation API (Vyutpatti v4.7 x optional local tangut-mixocr):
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

### 2. 純自研西夏文 OCR 套件（`Vyutpatti-Tangut-OCR v4.7`）與旗艦 `DocVLM-7B-v3`

獨立 MIT 開源倉庫：**[github.com/LeonieGUO/vyutpatti-tangut-ocr](https://github.com/LeonieGUO/vyutpatti-tangut-ocr)** · **純 CPU INT8 ONNX 權重（~314.5 MB，~0.35 秒冷啟動）**：**[XiajieGuo/vyutpatti-tangut-ocr](https://huggingface.co/XiajieGuo/vyutpatti-tangut-ocr)** · **整頁 GPU DocVLM-7B**：**[XiajieGuo/vyutpatti-tangut-docvlm-7b-v3](https://huggingface.co/XiajieGuo/vyutpatti-tangut-docvlm-7b-v3)**。

| 純自研模組／功能 | 規格與留出盲測集 | 實測結果 |
| --- | --- | ---: |
| **`Vyutpatti-Line-Historical-V-v4.7` + `Line-Manuscript-V-v4.7` + `Line-H-v4.7` + `HanGlyph-v4.4`** | `FlagRain/TangutOCR-Bench` **全集 8,675 行**無幀移字級專家融合三級級聯（6,176 西夏＋11,700 刻本漢字＋西里爾＋檢索符號） | **全集 8,675 行總 CER `10.20%`**（`-3.40 pts` vs v4.6） · **整行完全一致 `70.21%`** · **豎排西夏宏平均 `92.57%`** · **合併漢字 `82.77%`** · **`zzz_typeset 3.52% CER (82.6% 精確)` / `jinglu 97.86%` / `jingang 96.63%`** · **邊框誤報 `0.00%`** |
| **`Vyutpatti-Glyph-v4.2`**（73.5 MB INT8 ONNX，6,176 字＋402 IDS，12.8k 真實 12 世紀西夏雕版實訓） | 未見 12 世紀雕版葉（1,355 字）· 盲測 `Tang. 5116`（848 字，純視覺 CPU） | **未見雕版 `93.58%` Top-1 / `99.41%` Top-24** · **盲測 `Tang. 5116` `60.73%` Top-1 / `89.27%` Top-24** |
| **`Vyutpatti-Line-v3.3`**（19.5 MB INT8 ONNX，7 模態 Real-PDF SVTR-CTC） | 學術論文 PDF 與抗框線負樣本拒識（CPU 8–32 ms） | **韻部 0.00% / IAST 0.06% / IPA 1.08% CER** · **負樣本誤報 0.42%** |
| **`Vyutpatti-BiLM-v4`**（26.9 MB CPU：6 層 13.08M INT8＋5-gram，65.2 萬字零洩漏語料） | 驗證困惑度與原生殘字 `□` 補全 | **PPL `35.07`**（原 `40.18`）· **三級級聯＋雙輪完形重排** |
| **`Vyutpatti-Tangut-DocVLM-7B-v3`**（`Qwen2.5-VL-7B` ViT+LLM LoRA `r=64`＋`--docvlm-hybrid`） | 退化學術 PDF 留出盲測（36 頁、6 種版面） | **整體 CER `6.07%`**（社科院四行 `1.97%` · 密咒三行 `1.32%` · IPA/IAST `0.86%`） |
| **雙引擎機器校勘台與主動學習飛輪**（`GlossStudioView`＋`vyutpatti-feedback`） | 統一 `layout_v3`（±6° 自動糾偏）＋Needleman-Wunsch＋`BiLM-v4` Top-5 | **原圖四選一裁決＋獨立 XeLaTeX 匯出＋隱私隔離飛輪** |

### 3. 開源西夏語原生基座與推理大模型（`Vyutpatti-Tangut-4B v3.0`）

獨立 Apache-2.0 開源倉庫：**[github.com/LeonieGUO/vyutpatti-tangut](https://github.com/LeonieGUO/vyutpatti-tangut)** · **Hugging Face 旗艦權重**（[精選合集](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f)）：[`rlvr-v3`（旗艦）](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3) · [`sft-v3`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3) · [`rlvr-v2`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v2) · [`base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base)。

| 評測基準（`v3_0_summary.json` · NVIDIA A100-40GB） | `rlvr-v2` (v2.0) | **`sft-v3`（v3.0 SFT）** | **`rlvr-v3`（v3.0 旗艦）** |
| --- | ---: | ---: | ---: |
| **40 題反幻覺綜合分 ↑** | 25.13% | 96.50% | **98.25%（+73.12 pts）** |
| **編造／幻覺率 ↓** | 70.00% | 5.00% | **2.50%（-67.50 pts）** |
| **假 `U+1792D` 虛構率 ↓ ／ 誠實拒答率 ↑** | 47.50% / 0.00% | **0.00% / 100.0%** | **0.00% / 100.0%** |
| **80 句跨文體佛典實測（零樣本）** | 52.01% | **54.49%（+2.48）** | 54.11%（RAG 編造率 `0.00%`） |
| **佛教詞庫 v2.3（60）／動詞形態 v3.2（40）留出集** | 52.65% / 58.53%（`55.59%`） | **61.63% / 61.25%（`61.44%`，+5.85）** | 61.28% / **61.25%**（`61.27%`） |
