export type TangutCorpusTier = 3 | 2 | 1 | 'mixed';

export interface TangutCorpusTierMeta {
  tier: TangutCorpusTier;
  rankLabelZh: string;
  rankLabelEn: string;
  shortLabelZh: string;
  shortLabelEn: string;
  fullLabelZh: string;
  fullLabelEn: string;
  priorityZh: string;
  priorityEn: string;
  descZh: string;
  descEn: string;
  cautionZh: string;
  cautionEn: string;
  fg: string;
  bg: string;
  border: string;
  dot: string;
}

export const TANGUT_CORPUS_TIER_META: Record<TangutCorpusTier, TangutCorpusTierMeta> = {
  3: {
    tier: 3,
    rankLabelZh: '三類語料',
    rankLabelEn: 'Tier 3',
    shortLabelZh: '三類 · 平行文本',
    shortLabelEn: 'Tier 3 · Parallel',
    fullLabelZh: '三類語料 · 平行文本（最高可驗性）',
    fullLabelEn: 'Tier 3 · Parallel Text (Highest Verifiability)',
    priorityZh: '詞彙（尤重雙音節詞）與語法考證之首要依據',
    priorityEn: 'Primary evidence for lexical (esp. disyllabic) & grammatical verification',
    descZh:
      '具嚴密他語言平行底本（藏、梵、漢對譯佛教典籍，《番漢合時掌中珠》及多語石刻碑文等）。雙音節詞彙與語法範疇具備最高可證偽性與跨語言核驗效力。',
    descEn:
      'Texts with tight cross-linguistic parallels (Tibetan/Sanskrit/Chinese Buddhist translations, Pearl in the Palm, multilingual steles). Highest verifiability for disyllabic lexicon and morphosyntax.',
    cautionZh: '核驗雙音節詞義與句法結構時應以此類語料為基準，同時留意個別譯經直譯腔並以本土文獻交叉複核。',
    cautionEn: 'Anchor lexical and syntactic analyses here first, while cross-checking against native texts to filter translationese.',
    fg: '#34d399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.30)',
    dot: '#34d399',
  },
  2: {
    tier: 2,
    rankLabelZh: '二類語料',
    rankLabelEn: 'Tier 2',
    shortLabelZh: '二類 · 近似文本',
    shortLabelEn: 'Tier 2 · Near-Parallel',
    fullLabelZh: '二類語料 · 近似文本（中等可驗性）',
    fullLabelEn: 'Tier 2 · Near-Parallel (Moderate Verifiability)',
    priorityZh: '可作語義參照，不宜單獨作為詞彙與語法範疇的根本依據',
    priorityEn: 'Useful semantic reference; not primary bedrock for fine-grained grammar or lexicon',
    descZh:
      '存在漢語近似文本但版本差距過大或改寫成分較多（如《類林》《孫子》《論語》《孟子》《三略》《六韜》《孝子傳》《十二國》等夏譯漢籍，以及少數異文懸殊之佛譯）。',
    descEn:
      'Tangut translations of Chinese classics (Leilin, Sunzi, Analects, Mencius, etc.) and divergent Buddhist witnesses where recensional gaps prevent strict word-for-word verification.',
    cautionZh: '由於版本異文與意譯差距較大，涉及精細詞義（特別是雙音節詞）與語法功能立論時，須以三類平行語料覆核。',
    cautionEn: 'Because of recensional divergence and paraphrase, fine-grained lexical or grammatical claims should be corroborated with Tier 3 parallels.',
    fg: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.30)',
    dot: '#38bdf8',
  },
  1: {
    tier: 1,
    rankLabelZh: '一類語料',
    rankLabelEn: 'Tier 1',
    shortLabelZh: '一類 · 無平行文本',
    shortLabelEn: 'Tier 1 · No Parallel',
    fullLabelZh: '一類語料 · 無平行文本（低可驗性／待驗）',
    fullLabelEn: 'Tier 1 · No External Parallel (Low Verifiability)',
    priorityZh: '缺乏他語言核驗途徑；雙音節詞與虛詞釋義多屬語境推擬',
    priorityEn: 'No external parallel verification; disyllabic & functional glosses often rely on inference',
    descZh:
      '黨項本土創作且無他語言平行或近似文本（詩歌、格言《碎金》、法典《天盛律令》《新法》、本土辭書《文海》《同音》《雜字》與醫方占卜文書等）。',
    descEn:
      'Indigenous Tangut compositions without external parallels (odes, proverbs like Suijin, Tiansheng Code, New Laws, Wenhai, medical & divinatory texts).',
    cautionZh: '此類文獻中未經三類語料證實的詞典釋義（尤以雙音節詞與疊詞為甚）可能出於編者望文生義或語境猜測，請審慎甄別並優先尋求三類佛典平行例證。',
    cautionEn: 'Dictionary glosses attested only in Tier 1 texts (especially disyllabic words & reduplications) may reflect contextual guesswork; verify against Tier 3 Buddhist parallels whenever possible.',
    fg: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.15)',
    border: 'rgba(245, 158, 11, 0.32)',
    dot: '#f59e0b',
  },
  mixed: {
    tier: 'mixed',
    rankLabelZh: '跨類綜合',
    rankLabelEn: 'Mixed',
    shortLabelZh: '跨類綜合 · 須辨原典',
    shortLabelEn: 'Mixed · Check Source',
    fullLabelZh: '跨類綜合文獻／語法研究（請核對原始出處所屬語料等級）',
    fullLabelEn: 'Mixed Secondary Compilation / Grammar (Check Underlying Text Tier)',
    priorityZh: '彙編或二手語言學文獻，引用前請確認每條例句所屬之三／二／一類原典',
    priorityEn: 'Secondary compilation or grammar study; check each example’s underlying primary text tier',
    descZh:
      '語法專著、論文摘錄、辭書彙編或個人工作台筆記，其內部例句可能同時涵蓋三類、二類與一類文獻。',
    descEn:
      'Grammar monographs, linguistic papers, lexical compilations, or workbench notes that may draw examples from Tiers 1, 2, and 3.',
    cautionZh: '使用其中的詞彙與語法結論時，請追查該例句出自哪一類原典（三類平行文本優先）。',
    cautionEn: 'Trace individual examples back to their primary text tier (preferring Tier 3 parallels).',
    fg: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.13)',
    border: 'rgba(192, 132, 252, 0.28)',
    dot: '#c084fc',
  },
};

export const TANGUT_TIER_ORDER: Array<3 | 2 | 1> = [3, 2, 1];

// Tier 2: Tangut translations of Chinese classics / secular historiography with substantial recensional divergence
const TIER_2_PATTERN =
  /類林|类林|leilin|孫子|孙子|sunzi|論語|论语|analects|孟子|mencius|孝經|孝经|xiaojing|孝子傳|孝子传|慈孝傳|慈孝传|三略|sanl[uü]e|六韜|六韬|liutao|十二國|十二国|twelve\s*kingdoms|貞觀政要|贞观政要|雜抄|杂抄|太公家教|德行集|史記|史记|漢書|汉书|戰國策|战国策|蒙求/i;

// Tier 3: Bilingual glossaries, multilingual steles, and Buddhist translated canon with tight parallel witnesses
const TIER_3_EXPLICIT_PATTERN =
  /掌中珠|番漢合時|番汉合时|居庸關|居庸关|juyongguan|造塔功德記|造塔功德记|涼州|凉州|感通塔|護國寺|护国寺|dragon_king|lotus_|俄藏\s*15|T\s*599|T\s*262|T\s*220|T\s*235|T\s*278|T\s*279/i;

const TIER_3_BUDDHIST_PATTERN =
  /佛|般若|法華|法华|華嚴|华严|金剛|金刚|維摩|维摩|涅槃|勝相|胜相|真實名|真实名|大寶積|大宝积|海龍王|海龙王|妙法|吉祥遍至|大乘|菩薩|菩萨|如來|如来|禪|禅|懺|忏|發願|发愿|阿彌陀|阿弥陀|藥師|药师|地藏|楞伽|楞嚴|楞严|圓覺|圆觉|俱舍|唯識|唯识|中觀|中观|因明|心經|心经|千手|大悲|孔雀|佛母|金光明|無量壽|无量寿|觀音|观音|普賢|普贤|文殊|彌勒|弥勒|陀羅尼|陀罗尼|密教|密續|密续|藏傳|藏传|儀軌|仪轨|灌頂|灌顶|本續|本续|戒本|律藏|高王|大藏|經|经|續|续|咒|s[uū]tra|tantra|praj[nñ][aā]|lotus|avata[mṃ]saka|saddharma|vimalak[iī]rti|mah[aā]y[aā]na|mah[aā]praj|buddhis|dharani|dh[aā]ra[nṇ][iī]|stotra|tibet.*tangut|藏夏|梵藏夏|漢夏對勘|汉夏对勘/i;

// Tier 1: Indigenous Tangut compositions with no external parallel witness
const TIER_1_PATTERN =
  /天盛|律令|新法|文海|同音|音同|同義|同义|合編|合编|雜字|杂字|名略|碎金|suijin|諺語|谚语|錦合辭|锦合辞|宮廷詩|宫廷诗|月月樂詩|月月乐诗|聿斯歌|聖立義海|圣立义海|醫方|医方|萬病散|万病散|wanbingsan|卦書|卦书|占卜|番姓|契據|契据|買賣|买卖|借貸|借贷|戶籍|户籍|官階|官阶|官印|軍抄|军抄|頌詩|颂诗|詩歌|诗歌|格言|人名|地名|植物|藥名|药名|五音切韻|五音切韵|文海雜類|文海杂类/i;

// Secondary / mixed compilation sources (when no single primary work is named)
const MIXED_SECONDARY_PATTERN =
  /Grammaire|Tangut Primer|西夏文初[階阶]|西夏語語法|西夏语语法|applicative|Question Particle|Rime|Xun Gong|龔勳|龚勋|Yue Ji|姬越|Beaudoin|韓小忙|韩小忙|李範文|李范文|工作台即時標註|個人閱讀器標註/i;

export interface TierClassifyInput {
  sourceDoc?: string;
  citation?: string;
  hasParallels?: boolean;
  parallelLangs?: string[];
  bookId?: string;
}

/**
 * Classifies a Tangut corpus source, ancient book, or dictionary citation
 * into the 3-tier evidential verifiability hierarchy:
 *   Tier 3: Parallel texts (Buddhist translations, Pearl in the Palm, bilingual steles) — highest verifiability
 *   Tier 2: Near-parallel texts (Tangut translations of Chinese classics, divergent exemplars) — moderate
 *   Tier 1: Indigenous texts with no external parallel (law codes, odes, proverbs, Wenhai, medical recipes) — lowest
 *   'mixed': Multi-source grammar/lexicon compilations without a single primary source
 */
export function classifyTangutCorpusTier(input: TierClassifyInput): TangutCorpusTier {
  const raw = [input.bookId || '', input.citation || '', input.sourceDoc || '']
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');

  if (!raw) {
    return input.hasParallels ? 3 : 'mixed';
  }

  // 1. Explicit Tier 3 parallels (Pearl in the Palm, Juyongguan, Ezang 15, named sūtras)
  if (TIER_3_EXPLICIT_PATTERN.test(raw)) {
    return 3;
  }

  // 2. Explicit Tier 2 Chinese classics (must precede generic 經/論 matching so 孝經/論語 stay Tier 2)
  if (TIER_2_PATTERN.test(raw)) {
    return 2;
  }

  // 3. Explicit Tier 1 indigenous works (law codes, indigenous dictionaries, proverbs, odes, medical recipes)
  // Check before Buddhist regex so 聖立義海 / 律令 / 碎金 are never caught by stray characters
  if (TIER_1_PATTERN.test(raw)) {
    return 1;
  }

  // 4. Buddhist canonical & commentarial literature (Tier 3)
  if (TIER_3_BUDDHIST_PATTERN.test(raw)) {
    return 3;
  }

  // 5. Entries explicitly attested with cross-linguistic parallels (Tibetan, Sanskrit, Uyghur, etc.)
  if (input.hasParallels) {
    return 3;
  }
  if (
    input.parallelLangs &&
    input.parallelLangs.some((l) => /tib|bo|skt|san|uyg|uig|zh|chi/i.test(l))
  ) {
    return 3;
  }

  // 6. General grammar monographs / dictionary compilations / personal notes without a single primary title
  if (MIXED_SECONDARY_PATTERN.test(raw)) {
    return 'mixed';
  }

  // 7. Generic Tangut poetry/odes fallback (e.g. 詩)
  if (/[詩诗]|俄藏|Инв\./i.test(raw)) {
    return 1;
  }

  return 'mixed';
}

export function getTangutTierMeta(tier: TangutCorpusTier): TangutCorpusTierMeta {
  return TANGUT_CORPUS_TIER_META[tier];
}
