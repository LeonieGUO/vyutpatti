<div align="center">

# Model Card — `Vyutpatti-Tangut-4B` & `tangut-glosser` V3

<p>
  <strong>Open-Source Tangut-Native Base/Reasoning LLM (<code>Vyutpatti-Tangut-4B</code>) &amp; Lexicon-Augmented Local QLoRA Auto-Glosser (<code>tangut-glosser</code> V3)</strong><br />
  <strong>開源西夏語原生基座／推理大模型（<code>Vyutpatti-Tangut-4B</code>）與詞典增強本機 QLoRA 自動標註模型（<code>tangut-glosser</code> V3）說明書</strong>
</p>

<p>
  <a href="#english"><strong>English</strong></a> | <a href="#繁體中文"><strong>繁體中文</strong></a> | <a href="README.md"><strong>← Back to README</strong></a>
</p>

</div>

---

## English

### 1. Model Overview

`tangut-glosser` V3 is an optional, locally fine-tuned companion NLP adapter designed for zero-API-token Tangut interlinear Leipzig glossing inside **Vyutpatti** (served locally at `http://127.0.0.1:8765/gloss`, with seamless fallback to Gemini when offline).

| Item | Specification |
|---|---|
| **Base Model** | `mlx-community/Qwen2.5-3B-Instruct-4bit` (default, swap-free on 16 GB Apple Silicon) · optional `Qwen2.5-7B-Instruct-4bit` (24 GB+ RAM) |
| **Fine-Tuning Method** | 4-bit QLoRA via Apple `mlx-lm` (`num_layers=14`, `rank=24`, `scale=24.0`, `dropout=0.05`, `lr=7e-5`, `max_seq_length=896`, `500` iterations, `mask_prompt=true`) |
| **Glossing Standard** | Unified canonical morphological segmentation & Leipzig tagset (`GX2024.11` phonological transcription) |
| **Inference Augmentation** | Offline **Han Xiaomang** & **Li Fanwen** lexical candidates + `GX2024.11` readings + closed-class functional candidates + live user-verified overrides from `grammar_kb.json` and `Verified` corpus entries |
| **Target Task** | Contextual word segmentation, functional morpheme disambiguation, 1-to-1 aligned `\gla`/`\glb`/`\glc` Leipzig gloss generation, and scholarly translation (`\ft`) |

---

### 2. Canonical Segmentation & Unified Leipzig Standard

To prevent multi-monograph tag fragmentation, all training and evaluation splits are normalized to a single canonical segmentation and Leipzig glossing standard:

- **Lexical compounds**: Kept grouped as a single token with `.` joining `GX2024.11` syllables (e.g., `𗰗𗍫` → `ġha̱h².nnə¹`).
- **Prefixes**: Split as independent tokens with a trailing hyphen `-` (`DIR1-`, `DIR2-`, `NEG-`, `PROH-`, `POT-`, `PL-`).
- **Suffixes & enclitics**: Split as independent tokens with a leading hyphen `-` (`-OBJ`, `-GEN`, `-ERG`, `-LOC`, `-INE`, `-SUPE`, `-SUBE`, `-INS`, `-COM`, `-NMLZ`, `-PL`, `-INDF`, `-CAUS`, `-APPL`, `-PRF`, `-FUT`, `-PROG`, `-1SG`, `-2SG`, `-1PL`).
- **Free discourse & clause particles**: Unmarked without hyphens (`TOP`, `FOC`, `QUOT`, `SFP`, `COP`, `COND`, `CONC`, `1SG`, `2SG`).
- **Deterministic Post-Processing**: Strict 1-to-1 token alignment validation between `\gla`, `\glb`, and `\glc`, plus deterministic greedy (1–4 token) enforcement of user-verified terminology rules stored in `grammar_kb.json`.

---

### 3. Benchmark Evaluation (In-Domain & Out-of-Domain Cross-Genre)

Evaluated on an **Apple M4 (16 GB Unified Memory)** using dual splits:
- **In-Domain Test (`test.jsonl`)**: Stratified held-out split across reference grammars, Buddhist sūtras, and historical/secular translations.
- **Cross-Genre Out-of-Domain Test (`test_ood.jsonl`)**: Contiguous held-out unseen monograph split to measure true generalization beyond memorized sentence patterns.

| Metric | V2 (Pre-Unification) | V3 Dictionary Baseline (In-Domain / OOD) | **V3 MLX QLoRA (In-Domain / OOD)** |
|---|---:|---:|---:|
| **Strict 1-to-1 Token Alignment** | 100.0% | 100.0% / 100.0% | **100.0% / 100.0%** |
| **Word Segmentation F1** | 0.7637 | 0.7504 / 0.7411 | **0.7901 / 0.7968** |
| **Unseen Grammar Seg F1 (Beaudoin 2024)** | 0.3656 | 0.7206 / — | **0.6537** (+28.8 pts vs. V2) |
| **Canonical Grammatical Tag F1** | 0.4732 | 0.7311 / 0.6348 | **0.6924 / 0.6386** (+21.9 pts vs. V2) |
| **Lexical Gloss Recall** | 0.4883 *(CJK-only)* | 0.3958 / 0.2612 | **0.4521 / 0.3112** *(exceeds baseline on both)* |
| **Validation Loss** | — | — | **1.502 → 0.692** *(no overfitting observed)* |

> **Interpretation**: Because the offline lexicon prompt already supplies strong dictionary candidates for single-sense characters, the QLoRA adapter delivers its largest gains on **contextual word segmentation (+4.0 to +5.6 F1 over dictionary baseline, especially OOD 0.7968)** and **contextual lexical gloss recall (+5.0 to +5.6 pts on both In-Domain and OOD)**, while maintaining **100.0%** strict alignment.
>
> **V3 Full-Split Refresh (`qwen25-3b-tangut-v3`, 2026-12-21, 500 iters on 4,371 clean unique sentences)**: Retrained on 3,848 upsampled training rows (`val_loss = 0.748`) and evaluated on the **complete** held-out splits (**416 In-Domain / 205 OOD**): **100.0% / 100.0%** strict 1-to-1 alignment, **85.35% / 75.63%** word segmentation F1 (+6.34 pts In-Domain), **70.75% / 57.48%** canonical grammatical tag F1, **75.54% / 76.67%** function-word exact accuracy, and **86.67% / 91.33%** affix-hyphen convention accuracy.
>
> **V4 Refresh (`qwen25-3b-tangut-v4`, 550 iters)**: Retrained cleanly on 4,353 unique authoritative sentences (3,834 upsampled training rows, incorporating the full 177 verified Juyongguan gold clauses while strictly excluding machine-generated workflow demo corpora such as *Suijin* & *Ezang 15* and all `draft` records). Validation loss converged smoothly from **1.594 → 0.701** (`train_loss 0.569`), achieving **100.0%** strict 1-to-1 alignment, **0.7033** In-Domain canonical grammatical tag F1 (+1.1 pts vs. V3), **71.05% / 74.21%** exact function-word disambiguation accuracy (In-Domain / OOD), and **73.33% / 85.53%** affix-hyphen convention accuracy.

---

### 3B. Open-Source Tangut-Native Base & Reasoning LLM (`Vyutpatti-Tangut-4B` · A100 BF16)

> **Standalone Open-Source Repository (Apache-2.0)**: **[`github.com/LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut)** — open-source Tangut-native base and reasoning LLM pipeline for Tangut philology (training scripts, open-licensed datasets, Colab notebooks, and `Tangut-Bench` evaluation reports).  
> **Hugging Face Model Weights** ([Flagship Collection](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f)): [`XiajieGuo/vyutpatti-tangut-4b-sft-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1) *(Recommended)* · [`XiajieGuo/vyutpatti-tangut-4b-rlvr-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3.1) · [`XiajieGuo/vyutpatti-tangut-4b-rlvr-v3-mlx-4bit`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3-mlx-4bit) *(Apple Silicon 4-bit MLX)* · [`XiajieGuo/vyutpatti-tangut-4b-base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base) · [`XiajieGuo/vyutpatti-tangut-8b-sft`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-sft) *(Experimental)* · [`XiajieGuo/vyutpatti-tangut-8b-rlvr`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-rlvr)

To provide an open-source (Apache-2.0) Tangut-native model trained exclusively on public-domain historical texts and open-licensed resources (excluding copyrighted modern monographs), `Vyutpatti-Tangut-4B` extends `Qwen/Qwen3-4B` through four stages on a single **NVIDIA A100-SXM4-40GB (BF16)**:

| Stage | Specification & Verified Metrics |
|---|---|
| **Stage 1 · Tokenizer Expansion** | Added **6,176 atomic Unicode Tangut tokens** (`151,669 → 157,845`, padded `157,888`; total expanded parameters `4.574B`); `6,073` tokens initialized from `GX2024.11` & bilingual glosses; Tangut encoding compressed **`3.975 → 1.000` tok/char (`-74.84%`)** |
| **Stage 2 · Continual Pretraining (`vyutpatti-tangut-4b-base`)** | **10,051 open documents** (`2,315` packed 1,024-token blocks × 3 epochs = `7.11M` tokens; `124,865` Tangut characters across *Leilin*, *Suijin*, *Ezang 15*, *Juyongguan* 1345 CE, *Wenhai* 97 rhymes + 11 mixed classes, `UD_Tangut-MiCA`, `semakosa` `GX2024.11`, and open lexicons); unfrozen `embed_tokens` + LoRA `r=64` (`536.3M` trainable params / `11.73%`); **`cpt_train_loss = 0.9464`** (`36.2 min`) |
| **Stage 3 · 7-Task Multi-Task SFT (`vyutpatti-tangut-4b-sft`)** | **13,756 train / 723 valid** open examples across 7 philological tasks; **`sft_train_loss = 0.2114`**, **`sft_eval_loss = 0.1989`** (`2h 34m`) |
| **Stage 4 · Verifiable RLVR / GRPO (`vyutpatti-tangut-4b-rlvr`)** | **320 balanced prompts** × 4 rollouts scored by 4 deterministic Python verifiers (1-to-1 Leipzig alignment, `GX2024.11` table lookup, manuscript `□` restoration, single-root CoNLL-U validity); **`grpo_loss = 0.0003`** (`51.1 min`) |
| **v1.4 Continual SFT · Modern-Chinese Tangut-Syntax Edition (`vyutpatti-tangut-4b-sft-v1.4`)** | Retrained cleanly from `v1.2` on **NVIDIA A100-SXM4-80GB (BF16)** (`5,193` train / `206` valid, LoRA `r=32`, 2 epochs) using clear, fluent, Tangut-syntax-faithful **Modern Chinese** translations across *Leilin* (Vols. 2–10 OCR’d from Shi Jinbo, Huang Zhenhua & Nie Hongyin, *Leilin yanjiu*, 1993), Buddhist sutras (preserving Buddhist terminology), and *Suijin*, eliminating both legacy `逐字釋讀` boilerplate and pseudo-classical/archaic Chinese prose; **`sft_train_loss = 0.3176`**, **`sft_eval_loss = 0.3259`** (`26.9 min`); held-out 30-item *Leilin* boilerplate **`0.0%`**, archaic style **`0.0%`**, valid gloss **`100%`**, exact 1:1 alignment **`93.33%`**; `Tangut-Bench` Macro **`42.36%`** (`+0.32 pts` over v1.3, Translation **`54.54%`**) |

| **v2.0 Unified SFT &amp; 6-Verifier V4 GRPO (`sft-v2` &amp; `rlvr-v2`)** | Clean retrain from pre-drift `sft` (`19,356` train / `704` valid across 12 Open-Safe tasks; `sft_train_loss = 0.3066`, `sft_eval_loss = 0.3076`) unifying V4 Rgyalrongic-adapted Leipzig boundaries (`-`/`=`/`~`), Modern-Chinese syntax (`0%` boilerplate &amp; archaic prose), 829 Verbinator v3.2 verbs, and 1,791 Buddhist terms (1,282 Tibetan / 591 Sanskrit), followed by 6-verifier V4 GRPO/RLVR (`240` balanced prompts, `grpo_loss = -0.008`): lifts `Tangut-Bench` to **`43.73%`** (`phonology_wenhai` **`80.67%`**, `translation` **`55.49%`**, `ud_parse` **`23.55%`**), cuts legacy V3 tags from **`46.67% → 0.00%`** (**`97.50%`** V4 compliance, up to **`96.67%`** 1:1 alignment), and surges on Verb Morphology (**`58.53%`, `+16.61 pts`**) &amp; Buddhist Lexicon (**`52.65%`, `+4.25 pts`**) |

**`Tangut-Bench` &amp; V4 / Lexicon Evaluation (`v2_0_summary.json`)**:

| Task / Evaluation Suite | Stock `Qwen/Qwen3-4B` | `v1.4` (Modern-ZH) | **`sft-v2` (V4 Unified)** | **`rlvr-v2` (V4 + 6-Verifier GRPO)** |
|---|---:|---:|---:|---:|
| **`GX2024.11` &amp; *Wenhai* Phonology** (zero-leakage) | 0.00% | 72.00% | **80.67%** | **80.67%** |
| **Parallel Translation (Txg → Zh/En)** | 3.92% | 54.54% | 55.40% | **55.49%** |
| **UD Syntax (CoNLL-U) / Manuscript Cloze (`□`)** | 0.00% / 6.00% | 23.24% / 18.67% | 22.36% / 15.50% | **23.55% / 18.67%** |
| **`Tangut-Bench` 5-Task Macro Average (150 items)** | **1.98%** | 42.36% | 42.84% | **43.73% (+1.37)** |
| **Held-Out V4 *Leilin* (30 · Legacy V3 ↓ / V4 Compliance / 1:1 Align)** | — | 46.67% / 80.67% / 86.67% | **0.00% / 97.50% / 96.67%** | **0.00% / 97.50% / 93.33%** |
| **Held-Out Verb Morphology (40) &amp; Buddhist Lexicon (60)** | — | 41.92% / 48.40% (`45.16%`) | 57.11% / 52.15% (`54.63%`) | **58.53% / 52.65% (`55.59%`, +10.43)** |

---

### 4. Data Governance, Copyright Scope & Non-Distribution Notice

- **Strict Draft Quarantine**: All unverified AI-generated `draft` records (including bulk dictionary-glossed or lacuna-containing texts) are strictly quarantined and **excluded** from supervised fine-tuning. Only human-verified (`Verified`) entries and verified scholarly interlinear sources (`Imported`) are eligible for training, with human-verified gold anchors upsampled 2×.
- **No Copyrighted Corpora or Private Weights Distributed**: The full V3 training splits and fine-tuned adapter checkpoints depend on local personal research libraries (`Vyutpatti-Library`), copyrighted scholarly monographs/dissertations, and intermediate artifacts. Accordingly, **private training datasets and fine-tuned weights are NOT distributed in this public repository**.
- **Open & Reproducible Path**: Any researcher can build and train a personal adapter locally using their own authorized `Vyutpatti-Library` combined with openly licensed datasets:
  - [`UniversalDependencies/UD_Tangut-MiCA`](https://github.com/UniversalDependencies/UD_Tangut-MiCA)
  - [`semakosa/tangut-tools`](https://github.com/semakosa/tangut-tools) (`GX2024.11`)
  - The bundled *Juyongguan Cloud Platform* starter corpus included with Vyutpatti.

---

### 5. Limitations & Recommended Philological Workflow

- **Not a Substitute for Philological Verification**: Automated Leipzig glosses—even when lexicon-augmented—remain preliminary analytical drafts. Rare Buddhist technical terms, idiomatic compounds, damaged manuscripts with lacunae (`□`), and disputed grammatical particles require human verification.
- **Human-in-the-Loop Active Learning**: Use Vyutpatti's **Active Review** queue and inline Reader gloss editor to proofread high-ambiguity morphemes (`𗗙`, `𘂆`, `𗫂`, directional prefixes) and promote verified sentences to `Verified` gold status. Verified terminology automatically syncs to `grammar_kb.json` and takes deterministic precedence over model predictions on subsequent runs.
- **Intended Use**: Non-commercial academic philology, historical-comparative linguistics, and personal research workflows.

---

## 繁體中文

### 1. 模型概覽

`tangut-glosser` V3 是搭配 **Vyutpatti** 使用的可選本機微調西夏語 NLP 適配器，專為零 API Token 的西夏語自動化萊比錫逐詞標註而設計（於本機 `http://127.0.0.1:8765/gloss` 提供推論服務，離線時自動回退至 Gemini）。

| 項目 | 規格說明 |
|---|---|
| **基礎模型** | `mlx-community/Qwen2.5-3B-Instruct-4bit`（預設，可於 16 GB Apple Silicon 無置換流暢訓練）· 可選 `Qwen2.5-7B-Instruct-4bit`（24 GB+ 記憶體） |
| **微調方法** | 透過 Apple `mlx-lm` 進行 4-bit QLoRA 微調（`num_layers=14`、`rank=24`、`scale=24.0`、`dropout=0.05`、`lr=7e-5`、`max_seq_length=896`、`500` 步、`mask_prompt=true`） |
| **標註體系** | 統一詞法切分與萊比錫標籤體系（搭配 `GX2024.11` 擬音） |
| **推論增強機制** | 離線注入**韓小忙**與**李範文**詞典候選義項、`GX2024.11` 擬音、閉合類虛詞候選，以及使用者於 `grammar_kb.json` 與 `Verified` 語料庫中審定的個人術語覆寫規則 |
| **核心任務** | 語境分詞、功能虛詞消歧、嚴格 1 對 1 對齊之 `\gla`/`\glb`/`\glc` 萊比錫標註與學術語譯（`\ft`） |

---

### 2. 統一詞法切分與萊比錫標註體系（V3）

為避免不同專著標籤體系混雜導致模型分歧，所有訓練與評測集均統一正規化至單一標準體系：

- **實詞複合詞**：保留為單一詞項，多音節 `GX2024.11` 擬音以 `.` 連接（如 `𗰗𗍫` → `ġha̱h².nnə¹`）。
- **前綴**：獨立成詞並附尾連字號 `-`（`DIR1-`、`DIR2-`、`NEG-`、`PROH-`、`POT-`、`PL-`）。
- **後綴與附著成分**：獨立成詞並附首連字號 `-`（`-OBJ`、`-GEN`、`-ERG`、`-LOC`、`-INE`、`-SUPE`、`-SUBE`、`-INS`、`-COM`、`-NMLZ`、`-PL`、`-INDF`、`-CAUS`、`-APPL`、`-PRF`、`-FUT`、`-PROG`、`-1SG`、`-2SG`、`-1PL`）。
- **獨立話語／從句助詞**：不加連字號（`TOP`、`FOC`、`QUOT`、`SFP`、`COP`、`COND`、`CONC`、`1SG`、`2SG`）。
- **確定性後處理**：強制校驗 `\gla`/`\glb`/`\glc` 逐詞 1 對 1 對齊，並以 1–4 詞貪婪比對即時強制套用使用者於 `grammar_kb.json` 中審定的專屬術語規則。

---

### 3. 評測基準（同域 In-Domain 與跨域專著 Out-of-Domain）

於 **Apple M4（16 GB 統一記憶體）** 進行雙軌評測：
- **同域測試集（`test.jsonl`）**：涵蓋語法書、佛經與世俗史書譯本之分層保留測試集。
- **跨域專著測試集（`test_ood.jsonl`）**：獨立保留未見過之連續專著章節，檢驗模型跨體裁泛化能力。

| 評測指標 | V2（統一標籤前） | V3 詞典基準（同域 / 跨域 OOD） | **V3 MLX QLoRA（同域 / 跨域 OOD）** |
|---|---:|---:|---:|
| **嚴格 1 對 1 詞項對齊率** | 100.0% | 100.0% / 100.0% | **100.0% / 100.0%** |
| **分詞 F1（Word Segmentation）** | 0.7637 | 0.7504 / 0.7411 | **0.7901 / 0.7968** |
| **專著語法分詞 F1（Beaudoin 2024）** | 0.3656 | 0.7206 / — | **0.6537**（較 V2 +28.8%） |
| **統一語法標籤 F1（Canonical Tag）** | 0.4732 | 0.7311 / 0.6348 | **0.6924 / 0.6386**（較 V2 +21.9%） |
| **實詞釋義召回率（Lexical Recall）** | 0.4883 *（僅漢字）* | 0.3958 / 0.2612 | **0.4521 / 0.3112** *（同域與跨域雙雙超越基準）* |
| **驗證集損失（Validation Loss）** | — | — | **1.502 → 0.692** *（無過擬合）* |

> **結果判讀**：在詞典增強提示已為單義字提供高準確候選的前提下，QLoRA 微調模型的最大增益體現在**語境分詞（跨域 OOD 達 0.7968，超越基準 +5.6 個百分點）**與**語境實詞消歧召回率（同域與跨域均提升 5 個百分點以上）**，同時維持 **100.0%** 嚴格對齊率。
>
> **V3 全量重訓更新（`qwen25-3b-tangut-v3` · 2026-12-21 · 4,371 淨句）**：於 3,848 條過採樣訓練句完成 500 步重訓（`val_loss = 0.748`），並在**完整**保留測試集（**416 句同域 / 205 句跨域 OOD**）實測：嚴格 1 對 1 對齊 **100.0% / 100.0%**、分詞 F1 **85.35% / 75.63%**（同域 +6.34 個百分點）、統一語法標籤 F1 **70.75% / 57.48%**、虛詞準確率 **75.54% / 76.67%**、詞綴連字號規範準確率 **86.67% / 91.33%**。
>
> **V4 重訓更新（`qwen25-3b-tangut-v4` · 550 步）**：採用 4,353 條乾淨權威語料重新訓練（含完整 177 條居庸關人工審定黃金語料 2× 過採樣，訓練樣本 3,834 條，嚴格排除《碎金》與《俄藏15》等未校對機器展示語料及全部 `draft`）。驗證集損失平滑收斂 **1.594 → 0.701**（`train_loss 0.569`），達成 **100.0%** 嚴格 1 對 1 對齊、同域統一語法標籤 F1 **0.7033**（較 V3 提升 +1.1 個百分點）、虛詞精確消歧準確率 **71.05% / 74.21%**（同域 / 跨域 OOD），以及詞綴連字號規範準確率 **73.33% / 85.53%**。

---

### 3B. 開源西夏語原生基座與推理大模型（`Vyutpatti-Tangut-4B` · A100 BF16）

> **獨立開源專案倉庫（Apache-2.0）**：**[`github.com/LeonieGUO/vyutpatti-tangut`](https://github.com/LeonieGUO/vyutpatti-tangut)** — 面向西夏語文學的開源西夏原生基座與推理大模型管線（含訓練程式碼、開放授權語料、Colab 筆記本與 `Tangut-Bench` 評測報告）。  
> **Hugging Face 公開權重**（[精選合集](https://huggingface.co/collections/XiajieGuo/vyutpatti-tangut-philology-suite-6b2f81106960db7e8e54f00f)）：[`XiajieGuo/vyutpatti-tangut-4b-sft-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-sft-v3.1)（推薦主力） · [`XiajieGuo/vyutpatti-tangut-4b-rlvr-v3.1`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3.1) · [`XiajieGuo/vyutpatti-tangut-4b-rlvr-v3-mlx-4bit`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-rlvr-v3-mlx-4bit)（Apple Silicon 4-bit MLX） · [`XiajieGuo/vyutpatti-tangut-4b-base`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-4b-base) · [`XiajieGuo/vyutpatti-tangut-8b-sft`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-sft)（實驗性） · [`XiajieGuo/vyutpatti-tangut-8b-rlvr`](https://huggingface.co/XiajieGuo/vyutpatti-tangut-8b-rlvr)

為提供可合規以 **Apache-2.0 開源（僅使用公版古籍與開放授權資源、排除受版權保護之現代專著）** 的西夏語原生模型，`Vyutpatti-Tangut-4B` 於單張 **NVIDIA A100-SXM4-40GB（BF16）** 在 `Qwen/Qwen3-4B` 上完成四階段訓練：

| 訓練階段 | 規格與實測結果 |
|---|---|
| **第一階段 · 西夏原生詞表擴充** | 新增 **6,176 個原生 Unicode 西夏字 Token**（`151,669 → 157,845`，對齊至 `157,888`，擴充後總參數量 `4.574B`）；透過 `GX2024.11` 與雙語釋義為 **6,073 字**完成向量初始化；西夏字編碼壓縮 **`3.975 → 1.000` token/字（`-74.84%`）** |
| **第二階段 · 領域繼續預訓練（`vyutpatti-tangut-4b-base`）** | **10,051 篇開放授權／公版文獻**（`2,315` 個 1,024-token 打包序列 × 3 輪＝`711 萬` tokens，含 `124,865` 個西夏字；收錄《類林》《碎金》《俄藏15》《居庸關》1345 年刻石、《文海》平聲 97 韻與雜類 11 韻、`UD_Tangut-MiCA`、`semakosa` `GX2024.11` 及開放字詞表）；解凍 `embed_tokens`＋LoRA `r=64`（可訓練約 5.36 億參數／`11.73%`）；**`cpt_train_loss = 0.9464`**（36.2 分鐘） |
| **第三階段 · 七任務語文學 SFT（`vyutpatti-tangut-4b-sft`）** | **13,756 訓練／723 驗證**覆蓋七項西夏語文學任務；**`sft_train_loss = 0.2114`**、**`sft_eval_loss = 0.1989`**（2 小時 34 分鐘） |
| **第四階段 · 可驗證強化學習 / GRPO（`vyutpatti-tangut-4b-rlvr`）** | **320 題平衡題目** × 4 次採樣，以四組純 Python 確定性驗證器計分（1 對 1 萊比錫對齊、`GX2024.11` 查表、殘卷 `□` 補字、CoNLL-U 單根合法樹）；**`grpo_loss = 0.0003`**（51.1 分鐘） |
| **v1.4 現代漢語句法忠實版續訓（`vyutpatti-tangut-4b-sft-v1.4`）** | 自乾淨的 `v1.2` 檢查點起步，於 **NVIDIA A100-SXM4-80GB（BF16）** 以 **5,193 訓練／206 驗證**（LoRA `r=32`，2 epochs）全面重構為**曉暢明白、遵循西夏語句法的現代漢語**翻譯風格（涵蓋《類林》卷二至卷十、佛經與《碎金》；保留佛教術語與專有名詞，徹底消除偽文言「造古董」腔與舊版「逐字釋讀」套話）；**`sft_train_loss = 0.3176`**、**`sft_eval_loss = 0.3259`**（26.9 分鐘）；《類林》留出 30 題實測**套話率 `0.0%`、偽文言率 `0.0%`、四行格式合法率 `100%`、1 對 1 對齊率 `93.33%`**；`Tangut-Bench` 宏平均升至 **`42.36%`**（翻譯任務達 **`54.54%`**） |

| **v2.0 統一 V4 SFT 與六驗證器 GRPO（`sft-v2`／`rlvr-v2`）** | 自未漂移的 `sft` 乾淨重訓（19,356 訓練／704 驗證涵蓋 12 項 100% Open-Safe 任務，`sft_train_loss = 0.3066`，`sft_eval_loss = 0.3076`），統一融合 V4 嘉絨語支適配萊比錫語素邊界（`-`／`=`／`~`）、現代漢語譯文（套話與偽文言皆 `0.0%`）、829 條動詞 Verbinator v3.2 與 1,791 條藏梵對應佛教詞庫，接續六驗證器 V4 GRPO/RLVR（240 題平衡提示，`grpo_loss = -0.008`）：`Tangut-Bench` 升至 **`43.73%`**（零洩漏音韻拉回 **`80.67%`**、翻譯 **`55.49%`**、UD **`23.55%`**），《類林》舊版 V3 標籤自 **`46.67% → 0.00%`**（V4 合規 **`97.50%`**，1:1 對齊最高 **`96.67%`**），動詞形態飆升至 **`58.53%`（+16.61 pts）**、佛教詞彙達 **`52.65%`（+4.25 pts）** |

**`Tangut-Bench` 與 V4／詞彙留出評測（`v2_0_summary.json`）**：

| 評測項目 | 原版 `Qwen/Qwen3-4B` | `v1.4`（現代漢語） | **`sft-v2`（V4 統一 SFT）** | **`rlvr-v2`（V4 + 六驗證器 GRPO）** |
|---|---:|---:|---:|---:|
| **`GX2024.11` 音韻與《文海》韻類**（零洩漏） | 0.00% | 72.00% | **80.67%** | **80.67%** |
| **對勘翻譯（夏 → 漢／英）** | 3.92% | 54.54% | 55.40% | **55.49%** |
| **UD 依存句法（CoNLL-U）／殘卷缺字 `□` 補全** | 0.00% / 6.00% | 23.24% / 18.67% | 22.36% / 15.50% | **23.55% / 18.67%** |
| **`Tangut-Bench` 五任務宏平均（150 題）** | **1.98%** | 42.36% | 42.84% | **43.73%（+1.37）** |
| **V4《類林》留出（30 題 · 舊 V3 標籤 ↓ / V4 合規 / 1:1 對齊）** | — | 46.67% / 80.67% / 86.67% | **0.00% / 97.50% / 96.67%** | **0.00% / 97.50% / 93.33%** |
| **動詞形態（40 動詞）／佛教詞彙（60 術語）留出集** | — | 41.92% / 48.40%（`45.16%`） | 57.11% / 52.15%（`54.63%`） | **58.53% / 52.65%（`55.59%`，+10.43）** |

---

### 4. 資料治理、版權範圍與免責／不分發聲明

- **嚴格隔離未校對初稿（Draft Quarantine）**：所有未經人工審定之 AI 初稿、純逐字詞典初標及含殘缺方框（`□`）條目均強制標記為 `draft`，嚴格排除於監督式微調訓練之外；僅人工審定（`Verified`）與經嚴格 1 對 1 驗證之學界標註語料（`Imported`）可進入訓練集，且黃金審定語料享有 2× 過採樣權重。
- **版權資料與個人權重不分發聲明**：V3 完整訓練切分檔與微調後之 LoRA 適配器權重仰賴本機個人書庫（`Vyutpatti-Library`）、受版權保護之學術專著／學位論文及中間建置產物，**均不隨本公開倉庫分發**。
- **合法且可復現之本機訓練途徑**：任何研究者均可結合自身合法持有之 `Vyutpatti-Library` 審定語料與開源學術語料（[`UD_Tangut-MiCA`](https://github.com/UniversalDependencies/UD_Tangut-MiCA)、[`semakosa/tangut-tools`](https://github.com/semakosa/tangut-tools) 及本倉庫內附之〈居庸關雲台東壁造塔功德記〉範例語料）於本機自行訓練個人化適配器。

---

### 5. 已知限制與建議研究工作流

- **輔助工具定位**：即便結合離線辭書增強，自動生成的萊比錫標註仍屬輔助初稿；罕見佛學專名、特指複合詞、殘卷缺文及學界存疑虛詞仍須經研究者人工審校。
- **人機協作主動學習飛輪**：建議透過 Vyutpatti 的**「主動審校」佇列**與閱讀器段內標註編輯器，優先審校高歧義虛詞並升級為 `Verified` 黃金語料；每次人工校定皆會自動同步至 `grammar_kb.json`，於後續標註中確定性生效。
- **使用範圍**：本模型與評測架構僅供非商業性語文學、歷史比較語言學及個人學術研究使用。
