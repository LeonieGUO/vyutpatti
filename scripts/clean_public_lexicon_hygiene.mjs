#!/usr/bin/env node
/**
 * Public Lexicon Data Hygiene & Deterministic English Backfill:
 * 1. Removes malformed `ex: []` entries in `docs/webdata/tangut_verb_dictionary.json`.
 * 2. Backfills missing English glosses (`en`) in `docs/webdata/tangut_buddhist_lexicon.json`
 *    deterministically from curated `docs/webdata/tangut_words.json` (zero LLM fabrication).
 * 3. Collapses multi-space alignment artifacts in `ex.chinese`.
 * 4. Normalizes unambiguous Simplified Chinese characters to consistent Traditional Chinese.
 * 5. Tightens overly long / unclosed-paren / stray-pinyin `zh` headword glosses.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEBDATA_DIR = path.resolve(__dirname, '../docs/webdata');

const BUDDHIST_PATH = path.join(WEBDATA_DIR, 'tangut_buddhist_lexicon.json');
const VERB_PATH = path.join(WEBDATA_DIR, 'tangut_verb_dictionary.json');
const WORDS_PATH = path.join(WEBDATA_DIR, 'tangut_words.json');

// Strict 1-to-1 unambiguous Simplified -> Traditional character map (excludes context-dependent chars like 后/发/干/面/复/只/台/里)
const S2T_MAP = {
  门: '門', 们: '們', 观: '觀', 说: '說', 将: '將', 实: '實', 为: '為', 这: '這',
  国: '國', 无: '無', 与: '與', 从: '從', 经: '經', 论: '論', 义: '義', 语: '語',
  证: '證', 圣: '聖', 贤: '賢', 师: '師', 萨: '薩', 现: '現', 显: '顯', 种: '種',
  总: '總', 对: '對', 应: '應', 归: '歸', 胜: '勝', 净: '淨', 觉: '覺', 坛: '壇',
  开: '開', 见: '見', 闻: '聞', 灭: '滅', 乐: '樂', 断: '斷', 离: '離', 处: '處',
  时: '時', 众: '眾', 变: '變', 体: '體', 礼: '禮', 仪: '儀', 轨: '軌', 摄: '攝',
  护: '護', 习: '習', 业: '業', 报: '報', 转: '轉', 轮: '輪', 宝: '寶', 禅: '禪',
  识: '識', 谛: '諦', 边: '邊', 尘: '塵', 恼: '惱', 贪: '貪', 莲: '蓮', 华: '華',
  严: '嚴', 顶: '頂', 额: '額', 头: '頭', 续: '續', 记: '記', 释: '釋', 传: '傳',
  录: '錄', 汉: '漢', 译: '譯', 异: '異', 双: '雙', 单: '單', 类: '類', 数: '數',
  称: '稱', 谓: '謂', 诚: '誠', 请: '請', 问: '問', 则: '則', 虽: '雖', 犹: '猶',
  尽: '盡', 穷: '窮', 极: '極', 广: '廣', 满: '滿', 圆: '圓', 顿: '頓', 渐: '漸',
  权: '權', 爱: '愛', 恶: '惡', 顺: '順', 违: '違', 过: '過', 还: '還', 进: '進',
  达: '達', 远: '遠', 难: '難', 亲: '親', 敌: '敵', 动: '動', 静: '靜', 杂: '雜',
  纯: '純', 细: '細', 轻: '輕', 强: '強', 长: '長', 兴: '興', 荣: '榮', 贫: '貧',
  贵: '貴', 贱: '賤', 欢: '歡', 忧: '憂', 惧: '懼', 惊: '驚', 叹: '歎', 赞: '讚',
  毁: '毀', 誉: '譽', 讥: '譏', 讽: '諷', 议: '議', 辩: '辯', 争: '爭', 战: '戰',
  杀: '殺', 伤: '傷', 残: '殘', 损: '損', 坏: '壞', 学: '學', 飞: '飛', 鸟: '鳥',
  兽: '獸', 鱼: '魚', 龙: '龍', 马: '馬', 狮: '獅', 风: '風', 云: '雲', 电: '電',
  雾: '霧', 渊: '淵', 岛: '島', 岭: '嶺', 阳: '陽', 阴: '陰', 昼: '晝', 岁: '歲',
  节: '節', 气: '氣', 机: '機', 缘: '緣', 网: '網', 罗: '羅', 纲: '綱', 纪: '紀',
  结: '結', 缚: '縛', 脱: '脫', 属: '屬', 统: '統', 维: '維', 织: '織', 绘: '繪',
  画: '畫', 书: '書', 图: '圖', 声: '聲', 响: '響', 听: '聽', 视: '視', 触: '觸',
  尝: '嘗', 梦: '夢', 镜: '鏡', 灯: '燈', 烛: '燭', 炉: '爐', 烧: '燒', 炽: '熾',
  热: '熱', 温: '溫', 凉: '涼', 湿: '濕', 泽: '澤', 润: '潤', 浇: '澆', 洒: '灑',
  涤: '滌', 浊: '濁', 铁: '鐵', 铜: '銅', 银: '銀', 锡: '錫', 铅: '鉛', 锋: '鋒',
  锐: '銳', 剑: '劍', 枪: '槍', 车: '車', 舆: '輿', 轿: '轎', 桥: '橋', 径: '徑',
  关: '關', 墙: '牆', 楼: '樓', 阁: '閣', 庙: '廟', 盖: '蓋', 伞: '傘', 带: '帶',
  袜: '襪', 缨: '纓', 环: '環', 钏: '釧', 琼: '瓊', 玛: '瑪', 砗: '硨', 树: '樹',
  叶: '葉', 茎: '莖', 药: '藥', 医: '醫', 疗: '療', 疮: '瘡', 疡: '瘍', 聋: '聾',
  哑: '啞', 癫: '癲', 钝: '鈍', 聪: '聰', 颠: '顛', 错: '錯', 误: '誤', 谬: '謬',
  虚: '虛', 伪: '偽', 诈: '詐', 骗: '騙', 盗: '盜', 贼: '賊', 抢: '搶', 夺: '奪',
  悭: '慳', 贡: '貢', 谦: '謙', 养: '養', 愿: '願', 忏: '懺', 随: '隨', 间: '間',
  刹: '剎', 秽: '穢', 庄: '莊', 读: '讀', 诵: '誦', 写: '寫', 扬: '揚', 咏: '詠',
  颂: '頌', 优: '優', 弥: '彌', 独: '獨', 诃: '訶', 来: '來', 调: '調', 卢: '盧',
  刚: '剛', 阎: '閻', 闼: '闥', 紧: '緊', 饿: '餓', 狱: '獄', 个: '個', 给: '給',
  让: '讓', 并: '並', 却: '卻', 颇: '頗', 仅: '僅', 决: '決', 须: '須', 当: '當',
  该: '該', 会: '會', 觅: '覓', 寻: '尋', 获: '獲', 堕: '墮', 驰: '馳', 驱: '驅',
  赶: '趕', 弃: '棄', 掷: '擲', 设: '設', 筑: '築', 办: '辦', 济: '濟', 帮: '幫',
  卫: '衛', 遗: '遺', 终: '終', 绝: '絕', 荡: '蕩', 扫: '掃', 迁: '遷', 换: '換',
  继: '繼', 嘱: '囑', 赠: '贈', 赐: '賜', 赏: '賞', 罚: '罰', 责: '責', 谴: '譴',
  骂: '罵', 谤: '謗', 乱: '亂', 扰: '擾', 摇: '搖', 颤: '顫', 骇: '駭', 悦: '悅',
  恋: '戀', 执: '執', 厌: '厭', 愤: '憤', 词: '詞', 汇: '彙', 训: '訓', 诂: '詁',
  订: '訂', 编: '編', 辑: '輯', 钞: '鈔', 纸: '紙', 笔: '筆', 砚: '硯', 简: '簡',
  韵: '韻', 拟: '擬', 构: '構', 册: '冊', 页: '頁', 栏: '欄', 条: '條', 项: '項',
  标: '標', 签: '籤', 题: '題', 铭: '銘', 诀: '訣', 脉: '脈', 点: '點', 运: '運',
  蕴: '蘊', 资: '資', 粮: '糧',
};

const S2T_RE = new RegExp(`[${Object.keys(S2T_MAP).join('')}]`, 'g');

function toTraditionalSafe(s) {
  if (typeof s !== 'string' || !s) return s;
  return s.replace(S2T_RE, (ch) => S2T_MAP[ch] || ch);
}

function collapseSpacesInExample(s) {
  if (typeof s !== 'string' || !s) return s;
  // Collapse runs of 2+ spaces/tabs between CJK/punctuation into a single space, and trim
  return s
    .replace(/([\u3400-\u9fff\u3000-\u303f\uff00-\uffef])[ \t]{2,}([\u3400-\u9fff\u3000-\u303f\uff00-\uffef])/g, '$1 $2')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// Curated fixes for overly long / noisy headword `zh` entries (moving commentary to `note`)
const BUDDHIST_ZH_CLEANUPS = {
  '𗫡𗾈': { zh: '普賢' },
  '𗆟𗥰𗓁𘟠': { zh: '米拉聞喜（密勒日巴）', appendNote: '藏文 mi la thos pa dga\'，西夏文獻亦見「俄二師共傳米拉聞喜」。' },
  '𘝳𗥔𗇋': { zh: '瑜伽行者；瑜伽士；默有者' },
  '𗴺𗰜𗺓': { zh: '母本續；父本續／母本續' },
  '𘏞𗢈𗓚𘄽𗢈': { zh: '菩薩摩訶薩' },
  '𗣼𘟛': { zh: '德慧（論師）', appendNote: '梵 Guṇamati / 藏 Yon tan blo gros，西夏文獻亦稱「國師蘭山沙門德慧」。' },
  '𗧘𗦬': { zh: '共相；義總（義共相）' },
  '𗱕𗰜': { zh: '諸宗', appendNote: '見《入二諦論》與俄藏 Инв. № 5878。' },
  '𗹬𗏴𗮔': { zh: '顯明智識；顯明識' },
  '𗆟𗥰𘃜𗸹𗴟𘘚': { zh: '密勒日巴上師（銘𠼪囉悉巴上師）' },
  '𗍫𘗠': { zh: '二門（上門解脫道與下門大樂道）' },
  '𗯨𗪙𗆤': { zh: '世俗諦' },
  '𗱕𘜶𘋢𗥤': { zh: '諸大菩薩；一切大菩薩' },
  '𗲠𘞃': { zh: '虛空幢；虛幢' },
  '𘃽𗦫': { zh: '趣入緣由；名言趨入因' },
  '𘋠𗅢𗹬': { zh: '分別識' },
};

function dedupeSemicolonZh(zh) {
  const parts = zh
    .split(/[；;]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    if (seen.has(p)) continue;
    seen.add(p);
    out.push(p);
  }
  return out.join('；') || zh;
}

function main() {
  // Load curated English gloss map from docs/webdata/tangut_words.json
  const words = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf8'));
  const wordEnMap = new Map();
  for (const row of words) {
    if (Array.isArray(row) && typeof row[0] === 'string' && typeof row[3] === 'string') {
      const en = row[3].trim();
      if (en && !/[\u4e00-\u9fff]/.test(en)) {
        wordEnMap.set(row[0], en);
      }
    }
  }

  // 1. Clean tangut_verb_dictionary.json
  const verbDoc = JSON.parse(fs.readFileSync(VERB_PATH, 'utf8'));
  let fixedVerbEx = 0;
  let verbWithEx = 0;
  let verbWithWitness = 0;
  for (const e of verbDoc.entries) {
    if (e.ex !== undefined) {
      if (Array.isArray(e.ex) || typeof e.ex !== 'object' || !e.ex || !String(e.ex.tangut || '').trim()) {
        delete e.ex;
        fixedVerbEx++;
      } else {
        if (e.ex.chinese) {
          e.ex.chinese = collapseSpacesInExample(e.ex.chinese);
        }
        verbWithEx++;
        if (e.ex.source && String(e.ex.source).trim()) verbWithWitness++;
      }
    }
  }
  verbDoc.withExample = verbWithEx;
  verbDoc.withPublicWitness = verbWithWitness;
  fs.writeFileSync(VERB_PATH, JSON.stringify(verbDoc), 'utf8');

  // 2. Clean tangut_buddhist_lexicon.json
  const budDoc = JSON.parse(fs.readFileSync(BUDDHIST_PATH, 'utf8'));
  let filledEn = 0;
  let cleanedSpaces = 0;
  let normalizedS2T = 0;
  let tightenedZh = 0;

  for (const e of budDoc.entries) {
    // 2a. Explicit curated headword cleanups
    const fix = BUDDHIST_ZH_CLEANUPS[e.t];
    if (fix) {
      if (e.zh !== fix.zh) {
        e.zh = fix.zh;
        tightenedZh++;
      }
      if (fix.appendNote && (!e.note || !e.note.includes(fix.appendNote))) {
        e.note = e.note ? `${e.note} ${fix.appendNote}` : fix.appendNote;
      }
    }

    // 2b. S2T normalization + semicolon dedupe on zh
    const nextZh = dedupeSemicolonZh(toTraditionalSafe(e.zh));
    if (nextZh !== e.zh) {
      e.zh = nextZh;
      normalizedS2T++;
    }

    // 2c. S2T & space collapse on ex.chinese
    if (e.ex !== undefined) {
      if (Array.isArray(e.ex) || typeof e.ex !== 'object' || !e.ex || !String(e.ex.tangut || '').trim()) {
        delete e.ex;
      } else if (typeof e.ex.chinese === 'string') {
        const before = e.ex.chinese;
        const after = toTraditionalSafe(collapseSpacesInExample(before));
        if (after !== before) {
          if (/[ \t]{2,}/.test(before)) cleanedSpaces++;
          e.ex.chinese = after;
        }
      }
    }

    // 2d. Backfill English gloss from curated tangut_words.json
    if (!e.en || !String(e.en).trim()) {
      const candidate = wordEnMap.get(e.t);
      if (candidate) {
        e.en = candidate;
        filledEn++;
      }
    }
  }

  const withEn = budDoc.entries.filter((e) => typeof e.en === 'string' && e.en.trim()).length;
  budDoc.withEnglish = withEn;
  budDoc.withExample = budDoc.entries.filter((e) => e.ex && e.ex.tangut).length;
  fs.writeFileSync(BUDDHIST_PATH, JSON.stringify(budDoc), 'utf8');

  console.log(`✅ Verbinator hygiene: removed ${fixedVerbEx} malformed ex arrays (withExample=${verbWithEx}, withPublicWitness=${verbWithWitness})`);
  console.log(
    `✅ Buddhist Lexicon hygiene: filledEn=+${filledEn} (total withEnglish=${withEn}/${budDoc.entries.length}), cleanedSpaces=${cleanedSpaces}, normalizedS2T=${normalizedS2T}, tightenedZh=${tightenedZh}`,
  );
}

main();
