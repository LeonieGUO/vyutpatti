import type { DocumentRecord, NotesMap } from './types.js';

export const SAMPLE_DOC_ID = 'sample-buddhist-philology-01';

export function createSampleDocument(): { doc: DocumentRecord; notes: NotesMap } {
  const now = new Date().toISOString();

  const doc: DocumentRecord = {
    id: SAMPLE_DOC_ID,
    title: 'Trans-Himalayan Buddhist Philology: Sanskrit, Classical Tibetan, and Tangut Witnesses of Dependent Origination',
    authors: '示範論文（Vyutpatti 內建樣例）',
    sourceLang: 'mixed',
    domain: 'buddhist_philology',
    createdAt: now,
    updatedAt: now,
    originType: 'markdown',
    paragraphs: [
      {
        id: 'sample-p-1',
        index: 0,
        kind: 'heading',
        headingLevel: 1,
        source:
          'Trans-Himalayan Buddhist Philology: Sanskrit, Classical Tibetan, and Tangut Witnesses of Dependent Origination',
        translation: '跨喜馬拉雅佛教語文學：緣起論在梵文、古典藏文與西夏文寫本中的平行見證',
      },
      {
        id: 'sample-p-2',
        index: 1,
        kind: 'paragraph',
        source:
          'In the study of Indian Mahāyāna scholasticism, the compound *pratītyasamutpāda* (Skt. प्रतीत्यसमुत्पाद; Tib. *rten cing ’brel bar ’byung ba*, རྟེན་ཅིང་འབྲེལ་བར་འབྱུང་བ།) stands at the intersection of grammatical analysis and ontological critique. As Candrakīrti famously demonstrates in the opening chapter of the *Prasannapadā*, the etymological parsing of the absolutive *pratītya* (< *prati* + √*i* + *-tya*) directly determines whether causation is construed as a real production between discrete entities (*svabhāva*) or merely as reciprocal conceptual dependence (*parasparāpekṣā*).',
        translation:
          '在印度大乘經院哲學的研究中，複合詞 *pratītyasamutpāda*（梵文 प्रतीत्यसमुत्पाद；藏文 *rten cing ’brel bar ’byung ba*，རྟེན་ཅིང་འབྲེལ་བར་འབྱུང་བ།）正位於語法分析與本體論批判的交匯點。正如月稱（Candrakīrti）在《明句論》（*Prasannapadā*）首品中所著名論證的，對獨立分詞 *pratītya*（源自 *prati* + 詞根 √*i* + 後綴 *-tya*）的詞源切分，直接決定了因果關係究竟被理解為離散實體（自性 *svabhāva*）之間的真實生起，抑或僅僅是相互觀待的概念依存（*parasparāpekṣā*）。',
        bookmarked: true,
      },
      {
        id: 'sample-p-3',
        index: 2,
        kind: 'heading',
        headingLevel: 2,
        source: '1. Sanskrit Grammatical Exegesis and Tibetan Translation Strategies',
        translation: '一、梵語語法釋義與藏譯策略',
      },
      {
        id: 'sample-p-4',
        index: 3,
        kind: 'paragraph',
        source:
          'When Tibetan *lotsāwas* (ལོ་ཙཱ་བ།) rendered Nāgārjuna’s *Mūlamadhyamakakārikā* (MMK 24.18) under the imperial standardization rules of the *sGra sbyor bam po gnyis pa* (སྒྲ་སྦྱོར་བམ་པོ་གཉིས་པ།), they deliberately preserved the syntactic rhythm of the Sanskrit verse while disambiguating its morphological economy through analytical case particles and nominalizers.',
        translation:
          '當吐蕃譯師（*lotsāwa*，ལོ་ཙཱ་བ།）依循《翻譯名義大集》附屬的《語合二卷》（*sGra sbyor bam po gnyis pa*，སྒྲ་སྦྱོར་བམ་པོ་གཉིས་པ།）所制定之欽定譯經規範翻譯龍樹《中論頌》（MMK 24.18）時，他們刻意保留了梵文偈頌的句法節奏，同時藉助分析性的格助詞與名物化標記，消除了梵語形態精簡所帶來的歧義。',
      },
      {
        id: 'sample-p-5',
        index: 4,
        kind: 'gloss',
        source: `\`\`\`gloss
\\ex རྟེན་ཅིང་འབྲེལ་བར་འབྱུང་བ་གང་། དེ་ནི་སྟོང་པ་ཉིད་དུ་བཤད།
\\gla རྟེན་ ཅིང་ འབྲེལ་བར་ འབྱུང་བ་ གང་། དེ་ ནི་ སྟོང་པ་ཉིད་ དུ་ བཤད།
\\glb rten cing 'brel-bar 'byung-ba gang/ de ni stong-pa-nyid du bshad/
\\glc [依賴.V] [連詞.CONV] [關聯-NP-TERM] [生起-NP] [凡是.REL] [彼.DEM] [主題標記.TOP] [空性-ABS] [-TERM] [宣說.V.PFV]
\\ft 凡是因緣和合而生起者，彼即宣說為空性。（《中論頌》24.18ab 藏譯本）
\`\`\``,
        translation: '',
      },
      {
        id: 'sample-p-6',
        index: 5,
        kind: 'heading',
        headingLevel: 2,
        source: '2. Tangut (Xixia) Philological Bridges Between Tibetan and Chinese Canons',
        translation: '二、西夏語文獻作為藏漢佛典之間的語文學橋梁',
      },
      {
        id: 'sample-p-7',
        index: 6,
        kind: 'paragraph',
        source:
          'Recent excavations from Khara-Khoto (黑水城) and Baisigou Square Pagoda (拜寺溝方塔) reveal that twelfth-century Tangut Buddhist translations did not merely calque Chinese exegetical idioms; rather, Tangut redactors systematically cross-checked Tibetan tantric and Madhyamaka commentarial glosses, yielding hybrid calques such as 𗗙𗦇 (GHC *dʑji¹-dʑjɨj¹*, "dependent arising") alongside directional verbal prefixes that mirror Tibetan aspectual distinctions.',
        translation:
          '近年來黑水城（Khara-Khoto）與拜寺溝方塔的出土文獻表明，十二世紀的西夏佛教譯經並非單純仿譯漢地註疏的慣用語；相反地，西夏校勘者系統性地核對了藏文密續與中觀註疏的釋義，從而造就了諸如 𗗙𗦇（龔煌城擬音 *dʑji¹-dʑjɨj¹*，「緣起」）之類的混合仿譯詞，並輔以呼應藏語體貌區分的西夏語動詞趨向前綴。',
      },
    ],
  };

  const notes: NotesMap = {
    'sample-p-2': {
      paragraphId: 'sample-p-2',
      messages: [
        {
          id: 'sample-msg-1',
          role: 'user',
          mode: 'etymology',
          selectedText: 'pratītyasamutpāda',
          content: '請從印歐歷史比較語言學角度剖析 pratītyasamutpāda 的構詞法與月稱的釋義重點。',
          createdAt: now,
        },
        {
          id: 'sample-msg-2',
          role: 'assistant',
          mode: 'etymology',
          model: 'gemini-4-neon',
          content: `### *pratītyasamutpāda* (प्रतीत्यसमुत्पाद) 的語文學與印歐詞源剖析

#### 1. 詞素切分與構詞結構
本詞由兩大核心構件組成：獨立分詞（absolutive / gerund）***pratītya*** 與陽性抽象名詞 ***samutpāda***：

- ***pratītya*** = 前綴 *prati-*（「朝向、相對於、返向」，源自 PIE \`*proti-\`，與希臘語 *prós* 同源）+ 動詞詞根 **√*i***（「行、去、到達」，PIE \`*h₁ey-\`，弱級零度 \`*h₁i-\`）+ 複合動詞獨立分詞後綴 ***-tya***（當詞根以短元音結尾且帶前綴時，Pāṇini 語法規定附加 *-t-* 增音形成 *-tya*，與 *prati* 末尾的 *-i* 發生元音同化連音 *savarṇadīrgha sandhi*，合成長元音 *-ī-*）。
- ***samutpāda*** = *sam-*（「共同、聚合」，PIE \`*som-\`）+ *ud-*（「向上、湧出」，在清塞音 *p* 前清化為 *ut-*）+ 詞根 **√*pad***（「踏步、落入、達成」，PIE \`*ped-\`）的強化級（*vṛddhi*）派生詞 ***-pāda***（「生起、呈現」）。

#### 2. 月稱《明句論》的語法—哲學辯難
在《明句論》（*Prasannapadā*）首品中，月稱反駁清辨（Bhāviveka）與說一切有部將 *prati* 僅訓為「各別到達（*prati prati ityā*）」的實體化讀法，轉而主張 *prati* 加上 √*i*（表示「觀待、依賴」*apekṣā*）乃指「**觀待彼而後有此**」（*asmin satīdaṃ bhavati*）。因此藏譯 *rten cing ’brel bar ’byung ba*（依賴並且關聯而生起）精準捕捉了這種「非實有自性、純屬相互觀待」的中觀詮釋。`,
          createdAt: now,
        },
      ],
    },
  };

  return { doc, notes };
}
