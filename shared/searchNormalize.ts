/**
 * Single Source of Truth for diacritic-insensitive + Traditional/Simplified Chinese-folding
 * text normalization, query tokenization, offset mapping, and highlight segmentation across
 * both client and server (Sanskrit IAST, Tibetan Wylie, Pinyin, CJK, Tangut).
 */

// 1-to-1 Traditional -> Simplified pairs (same length, curated for Buddhist/Tangut/Tibetology/Sinology)
const TRAD_CHARS =
  '峽經論傳譯國語學漢廣書類義聖賢顯觀嚴護寶蓮華禪師門錄鈔韻雜說釋註記對勘標詞彙綴體實與為從來無雙萬龍馬張孫陳劉趙黃楊謝許鄧葉蘇盧羅鄭韓馮蔣沈蔡賈鄒熊陸顧錢戴龔賴齊魯晉衛慶統歷圖館講讀寫畫問題頭點節條頁冊卷續編輯補總綱目檔資料庫究導討證據舉頓漸圓融滅覺淨樂輪頂壇燈願業緣識蘊處界諦薩彌勒陀維詰達賴瑪寧格派剛鈴杵儀軌場懺禮讚頌偈詩賦銘號稱變異簡繁殘缺脫衍誤訛偽佚關聯係階級層次數質氣風雲雨電聲響聽見聞視覽開閉間時歲載紀當親眾會團區域邊遠近東南內裡後發髮復覆複乾幹曆準劃鐘鍾範餘臺檯灣嶺嶽島嶼澤淵滿黨項回鶻遼鮮麗歐亞洲德俄奧維納堡頓京銀煌額濟涼肅陝吳鄭陳楚越秦齊魯燕趙魏衛韓書畫藝衛醫藥術歷農工商兵政法刑律令詔奏議傳記鈔官職軍戶帳契曆卦方經史子集藏顯密續疏論頌儀軌懺讚咒真言大手印道果舊譯新譯圓明心義燈錄語錄頌古評唱公案機緣偈頌語法詞彙音韻構擬聲調前綴後綴名詞動詞形容副介連助語氣詞格標記主格賓屬與工具處從比較作格通格名物化趨向重疊應用態使動被動領屬一致話題焦點疑問反問否定命令祈使完成未完進行經驗傳聞據素語料庫文獻學版本校勘輯佚目錄學裝幀蝴蝶經折寫本刻本殘卷圖版錄文釋讀考釋對勘研究論文專著學位碩士博士導師指導教師學院大學研究所圖書館博物館收藏編號館藏英藏俄藏法藏日藏美藏民間拍賣目錄題記尾題序言跋語附錄參考文獻致謝摘要關鍵詞標題章節段落註腳腳註頁碼行數雙行小字異寫異體通假借字會意形聲象形指事轉注反切字母正字法駢文對仗典故史源底本親緣流傳致用價值影響互動交流融和中華民族歷史文化宗教哲學邏輯因明量論中觀唯識如來藏般若華嚴法華涅槃寶積大集阿含本緣經集律部毗曇瑜伽淨土禪宗曹洞臨濟洪州默照看話蓮花生寂天阿底峽龍樹無著世親陳那法稱月稱清辨靜命蓮花戒馬鳴提婆玄奘鳩摩羅什真諦不空施護義淨法藏宗密澄觀慧能神秀德慧智廣羅福萇羅福成王靜如聶歷山克恰諾夫克平索羅寧西田龍雄荒川慎太郎龔煌城李范文史金波聶鴻音孫伯君韓小忙彭向前段玉泉張永富馬洲洋姬越張恩輔虎恩博喻曉剛王若賓';

const SIMP_CHARS =
  '峡经论传译国语学汉广书类义圣贤显观严护宝莲华禅师门录钞韵杂说释注记对勘标词汇缀体实与为从来无双万龙马张孙陈刘赵黄杨谢许邓叶苏卢罗郑韩冯蒋沈蔡贾邹熊陆顾钱戴龚赖齐鲁晋卫庆统历图馆讲读写画问题头点节条页册卷续编辑补总纲目档资料库究导讨证据举顿渐圆融灭觉净乐轮顶坛灯愿业缘识蕴处界谛萨弥勒陀维诘达赖玛宁格派刚铃杵仪轨场忏礼赞颂偈诗赋铭号称变异简繁残缺脱衍误讹伪佚关联系阶级层次数质气风云雨电声响听见闻视览开闭间时岁载纪当亲众会团区域边远近东南内里后发发复复复干干历准划钟钟范余台台湾岭岳岛屿泽渊满党项回鹘辽鲜丽欧亚洲德俄奥维纳堡顿京银煌额济凉肃陕吴郑陈楚越秦齐鲁燕赵魏卫韩书画艺卫医药术历农工商兵政法刑律令诏奏议传记钞官职军户帐契历卦方经史子集藏显密续疏论颂仪轨忏赞咒真言大手印道果旧译新译圆明心义灯录语录颂古评唱公案机缘偈颂语法词汇音韵构拟声调前缀后缀名词动词形容副介连助语气词格标记主格宾属与工具处从比较作格通格名物化趋向重叠应用态使动被动领属一致话题焦点疑问反问否定命令祈使完成未完进行经验传闻据素语料库文献学版本校勘辑佚目录学装帧蝴蝶经折写本刻本残卷图版录文释读考释对勘研究论文专著学位硕士博士导师指导教师学院大学研究所图书馆博物馆收藏编号馆藏英藏俄藏法藏日藏美藏民间拍卖目录题记尾题序言跋语附录参考文献致谢摘要关键词标题章节段落注脚脚注页码行数双行小字异写异体通假借字会意形声象形指事转注反切字母正字法骈文对仗典故史源底本亲缘流传致用价值影响互动交流融和中华民族历史文化宗教哲学逻辑因明量论中观唯识如来藏般若华严法华涅槃宝积大集阿含本缘经集律部毗昙瑜伽净土禅宗曹洞临济洪州默照看话莲花生寂天阿底峡龙树无著世亲陈那法称月称清辨静命莲花戒马鸣提婆玄奘鸠摩罗什真谛不空施护义净法藏宗密澄观慧能神秀德慧智广罗福苌罗福成王静如聂历山克恰诺夫克平索罗宁西田龙雄荒川慎太郎龚煌城李范文史金波聂鸿音孙伯君韩小忙彭向前段玉泉张永富马洲洋姬越张恩辅虎恩博喻晓刚王若宾';

const T2S_MAP = new Map<string, string>();
{
  const tArr = [...TRAD_CHARS];
  const sArr = [...SIMP_CHARS];
  const len = Math.min(tArr.length, sArr.length);
  for (let i = 0; i < len; i++) {
    if (tArr[i] !== sArr[i] && !T2S_MAP.has(tArr[i])) {
      T2S_MAP.set(tArr[i], sArr[i]);
    }
  }
}

const SPECIAL_LATIN_MAP: Record<string, string> = {
  ł: 'l',
  đ: 'd',
  ð: 'd',
  ø: 'o',
  ß: 'ss',
  œ: 'oe',
  æ: 'ae',
  '’': "'",
  '‘': "'",
  'ʻ': "'",
  'ʼ': "'",
};

/**
 * Normalize text for accent-insensitive, case-insensitive, Traditional/Simplified-unified search.
 */
export function normalizeForSearch(input: unknown): string {
  if (!input) return '';
  const text = Array.isArray(input)
    ? input.map(String).join(' ')
    : typeof input === 'string'
      ? input
      : String(input);
  if (!text) return '';
  const stripped = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff]/g, '')
    .toLowerCase();
  let out = '';
  for (const ch of stripped) {
    out += T2S_MAP.get(ch) ?? SPECIAL_LATIN_MAP[ch] ?? ch;
  }
  return out;
}

/**
 * Split query into normalized tokens (preserving multi-script terms).
 */
export function tokenizeSearchQuery(query: string): string[] {
  return normalizeForSearch(query)
    .split(/[\s,，。、;；:：?!？！/\\|()（）\[\]【】《》“”"']+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 1);
}

/**
 * Find the first match offset in the ORIGINAL string corresponding to any normalized term,
 * so snippets center accurately even when diacritics or Traditional/Simplified differ.
 */
export function findNormalizedMatchOffset(original: string, normalizedTerms: string[]): number {
  if (!original || normalizedTerms.length === 0) return -1;
  const origOffsets: number[] = [];
  let norm = '';
  for (let i = 0; i < original.length; ) {
    const cp = original.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    const piece = normalizeForSearch(original.slice(i, i + step));
    for (let k = 0; k < piece.length; k++) {
      origOffsets.push(i);
    }
    norm += piece;
    i += step;
  }

  let bestNormPos = -1;
  for (const term of normalizedTerms) {
    if (!term) continue;
    const idx = norm.indexOf(term);
    if (idx !== -1 && (bestNormPos === -1 || idx < bestNormPos)) {
      bestNormPos = idx;
    }
  }
  if (bestNormPos === -1) return -1;
  return origOffsets[bestNormPos] ?? 0;
}

/**
 * Count total non-overlapping occurrences of a normalized query or terms in normalized text.
 */
export function countNormalizedOccurrences(
  normText: string,
  normFull: string,
  normTerms: string[],
): number {
  if (!normText || !normFull) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = normText.indexOf(normFull, pos)) !== -1) {
    count++;
    pos += normFull.length;
  }
  if (count > 0) return count;
  const primary = normTerms.find((t) => t.length >= 2) || normTerms[0];
  if (!primary) return 0;
  pos = 0;
  while ((pos = normText.indexOf(primary, pos)) !== -1) {
    count++;
    pos += primary.length;
  }
  return count;
}

/**
 * Splits `text` into plain / highlighted segments matching any normalized term
 * (preserving original diacritics & Traditional/Simplified glyphs).
 */
export function splitHighlightSegments(
  text: string,
  normalizedTerms: string[],
): { text: string; highlight: boolean }[] {
  if (!text || normalizedTerms.length === 0) {
    return [{ text, highlight: false }];
  }
  const origStarts: number[] = [];
  const origEnds: number[] = [];
  let norm = '';
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    let end = i + step;
    while (end < text.length) {
      const ncp = text.codePointAt(end)!;
      if (
        (ncp >= 0x0300 && ncp <= 0x036f) ||
        (ncp >= 0x1ab0 && ncp <= 0x1aff) ||
        (ncp >= 0x1dc0 && ncp <= 0x1dff)
      ) {
        end += ncp > 0xffff ? 2 : 1;
      } else {
        break;
      }
    }
    const piece = normalizeForSearch(text.slice(i, end));
    for (let k = 0; k < piece.length; k++) {
      origStarts.push(i);
      origEnds.push(end);
    }
    norm += piece;
    i = end;
  }

  const ranges: [number, number][] = [];
  for (const term of normalizedTerms) {
    if (!term) continue;
    let pos = 0;
    while ((pos = norm.indexOf(term, pos)) !== -1) {
      const s = origStarts[pos];
      const e = origEnds[pos + term.length - 1];
      if (s !== undefined && e !== undefined && e > s) {
        ranges.push([s, e]);
      }
      pos += term.length;
    }
  }
  if (ranges.length === 0) {
    return [{ text, highlight: false }];
  }

  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: [number, number][] = [];
  for (const [s, e] of ranges) {
    if (merged.length === 0 || s > merged[merged.length - 1][1]) {
      merged.push([s, e]);
    } else if (e > merged[merged.length - 1][1]) {
      merged[merged.length - 1][1] = e;
    }
  }

  const result: { text: string; highlight: boolean }[] = [];
  let cursor = 0;
  for (const [s, e] of merged) {
    if (s > cursor) {
      result.push({ text: text.slice(cursor, s), highlight: false });
    }
    result.push({ text: text.slice(s, e), highlight: true });
    cursor = e;
  }
  if (cursor < text.length) {
    result.push({ text: text.slice(cursor), highlight: false });
  }
  return result;
}
