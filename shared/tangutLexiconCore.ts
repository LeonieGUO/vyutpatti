/**
 * Shared canonical Tangut lexicon normalization, status metadata & filtering/ranking core.
 * Consumed directly by `client/` (Vite/React) and bundled into `docs/tangut-lexicon-core.js`
 * for the GitHub Pages online workbench (`docs/app.js`).
 */

export type LexiconVerificationStatus = 'verified' | 'scholarly' | 'draft';

export const LEXICON_STATUS_META: Record<
  LexiconVerificationStatus,
  { zh: string; en: string; fg: string; bg: string; border: string }
> = {
  verified: {
    zh: '已審定',
    en: 'Verified',
    fg: 'var(--status-verified-fg)',
    bg: 'var(--status-verified-bg)',
    border: 'var(--status-verified-border)',
  },
  scholarly: {
    zh: '文獻引證',
    en: 'Scholarly',
    fg: 'var(--status-info-fg)',
    bg: 'var(--status-info-bg)',
    border: 'var(--status-info-border)',
  },
  draft: {
    zh: '待核初稿',
    en: 'Draft',
    fg: 'var(--status-warn-fg)',
    bg: 'var(--status-warn-bg)',
    border: 'var(--status-warn-border)',
  },
};

export const SIMP_TO_TRAD: Record<string, string> = {
  萨: '薩', 来: '來', 觉: '覺', 刚: '剛', 须: '須', 弥: '彌', 罗: '羅', 刹: '剎', 药: '藥',
  紧: '緊', 楼: '樓', 叶: '葉', 护: '護', 夺: '奪', 坏: '壞', 满: '滿', 蕴: '蘊', 胜: '勝',
  论: '論', 属: '屬', 义: '義', 圆: '圓', 净: '淨', 灭: '滅', 恼: '惱', 烦: '煩', 众: '眾',
  门: '門', 经: '經', 语: '語', 顶: '頂', 礼: '禮', 养: '養', 脱: '脫', 严: '嚴', 无: '無',
  圣: '聖', 观: '觀', 师: '師', 国: '國', 实: '實', 诸: '諸', 虚: '虛', 续: '續', 诀: '訣',
  导: '導', 识: '識', 汉: '漢', 译: '譯', 词: '詞', 汇: '彙', 狱: '獄', 饿: '餓',
  轮: '輪', 业: '業', 禅: '禪', 华: '華', 莲: '蓮', 宝: '寶', 仪: '儀',
  轨: '軌', 坛: '壇', 释: '釋', 卢: '盧', 贤: '賢', 闻: '聞',
  独: '獨', 缘: '緣', 谛: '諦', 执: '執', 颠: '顛', 戏: '戲', 忏: '懺', 随: '隨', 资: '資',
  粮: '糧', 显: '顯', 边: '邊', 尽: '盡', 进: '進', 转: '轉', 归: '歸',
  现: '現', 证: '證', 应: '應', 体: '體', 阴: '陰', 迁: '遷', 气: '氣', 脉: '脈', 点: '點',
  开: '開', 变: '變', 灵: '靈', 验: '驗', 悯: '憫', 赞: '讚', 叹: '歎', 颂: '頌',
  称: '稱', 说: '說', 听: '聽', 读: '讀', 诵: '誦', 书: '書', 写: '寫', 愿: '願', 请: '請',
  济: '濟', 团: '團', 蓝: '藍', 庙: '廟', 斋: '齋', 锡: '錫', 璎: '瓔', 盖: '蓋',
  狮: '獅', 鸟: '鳥', 龙: '龍', 鹏: '鵬', 碍: '礙', 难: '難', 钵: '缽', 筹: '籌',
  头: '頭', 脑: '腦', 颅: '顱', 铃: '鈴', 达: '達', 阁: '閣', 广: '廣',
  总: '總', 诃: '訶', 呐: '吶', 啰: '囉', 哒: '噠',
};

export const TANGUT_IDEOGRAPH_RE = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u;

export function normalizeChineseQuery(s: string): string {
  let out = '';
  for (const ch of String(s || '')) {
    out += SIMP_TO_TRAD[ch] || ch;
  }
  return out.toLowerCase().trim();
}

export function normalizeAsciiPhon(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¹²⁰'’`·ˑ\-_.,;:()[\]{}]/g, '')
    .replace(/ŋ/g, 'ng')
    .replace(/ś/g, 's')
    .replace(/ź/g, 'z')
    .replace(/ɣ/g, 'g')
    .replace(/ɨ/g, 'i')
    .replace(/ə/g, 'e')
    .replace(/ɛ/g, 'e')
    .replace(/ɔ/g, 'o')
    .toLowerCase()
    .trim();
}

export interface BuddhistIndexEntryLike {
  t: string;
  zh: string;
  lit?: string;
  st: string;
  cat: string;
  status?: string;
  freq?: number;
  ma2022?: boolean;
  inHan?: boolean;
}

export interface BuddhistFilterOptions {
  query: string;
  style?: string;
  status?: string;
  cat?: string;
  len?: string;
}

export function filterAndRankBuddhistEntries<T extends BuddhistIndexEntryLike>(
  searchIndex: Array<{ entry: T; zhNorm: string; phonNorm: string }>,
  opts: BuddhistFilterOptions,
): T[] {
  const q = String(opts.query || '').trim();
  const style = opts.style || 'all';
  const status = opts.status || 'all';
  const cat = opts.cat || 'all';
  const len = opts.len || 'all';
  const hasActive = Boolean(q || style !== 'all' || status !== 'all' || cat !== 'all' || len !== 'all');
  if (!hasActive) return [];

  const qZh = normalizeChineseQuery(q);
  const qPhon = normalizeAsciiPhon(q);
  const isTgt = TANGUT_IDEOGRAPH_RE.test(q);
  const matched: Array<{ entry: T; score: number }> = [];

  for (const item of searchIndex) {
    const e = item.entry;
    if (style !== 'all' && e.st !== style) continue;
    if (status !== 'all' && (e.status || 'draft') !== status) continue;
    if (cat !== 'all' && e.cat !== cat) continue;
    const cLen = Array.from(e.t).length;
    if (len === '2' && cLen !== 2) continue;
    if (len === '3' && cLen !== 3) continue;
    if (len === '4+' && cLen < 4) continue;

    let score: number;
    if (!q) {
      score = (e.st === 'bilingual-pair' || e.ma2022 ? 500 : 0) + (!e.inHan ? 40 : 0) + Math.min(e.freq || 1, 100);
    } else if (e.t === q) {
      score = 2000;
    } else if (isTgt && e.t.includes(q)) {
      score = 1200 + (e.t.startsWith(q) ? 100 : 0);
    } else if (isTgt && q.includes(e.t)) {
      score = 900;
    } else if (qZh && item.zhNorm.includes(qZh)) {
      const zhHead = normalizeChineseQuery(`${e.zh} ${e.lit || ''}`);
      score = zhHead.includes(qZh) ? 1000 : 600;
    } else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) {
      score = 700;
    } else {
      continue;
    }
    matched.push({ entry: e, score });
  }

  if (q) matched.sort((a, b) => b.score - a.score);
  return matched.map((x) => x.entry);
}

export interface VerbIndexEntryLike {
  a: string;
  b?: string;
  zh: string;
  vol: string;
  tr: string;
  cls: string;
  frame: string;
  tplSlot?: string;
  dirFlex?: string;
  curated?: boolean;
  status?: string;
  freq?: number;
}

export interface VerbFilterOptions {
  query: string;
  vol?: string;
  tr?: string;
  status?: string;
  cls?: string;
  frame?: string;
  dirFlex?: string;
}

export function filterAndRankVerbEntries<T extends VerbIndexEntryLike>(
  searchIndex: Array<{ entry: T; zhNorm: string; phonNorm: string }>,
  opts: VerbFilterOptions,
): T[] {
  const q = String(opts.query || '').trim();
  const vol = opts.vol || 'all';
  const tr = opts.tr || 'all';
  const status = opts.status || 'all';
  const cls = opts.cls || 'all';
  const frame = opts.frame || 'all';
  const dirFlex = opts.dirFlex || 'all';
  const hasActive = Boolean(
    q || vol !== 'all' || tr !== 'all' || status !== 'all' || cls !== 'all' || frame !== 'all' || dirFlex !== 'all',
  );
  if (!hasActive) return [];

  const qZh = normalizeChineseQuery(q);
  const qPhon = normalizeAsciiPhon(q);
  const isTgt = TANGUT_IDEOGRAPH_RE.test(q);
  const matched: Array<{ entry: T; score: number }> = [];

  for (const item of searchIndex) {
    const e = item.entry;
    if (status !== 'all' && (e.status || (e.curated ? 'verified' : 'draft')) !== status) continue;
    if (vol !== 'all' && e.vol !== vol) continue;
    if (tr !== 'all' && e.tr !== tr) continue;
    if (cls === 'curated' && !e.curated) continue;
    if (cls === 'alternating' && !e.b) continue;
    if (!['all', 'curated', 'alternating'].includes(cls) && e.cls !== cls) continue;
    if (frame !== 'all' && e.frame !== frame) continue;
    if (dirFlex === 'tpl_suffix') {
      if (!e.tplSlot || !['deriv_1', 'deriv_2', 'deriv_3', 'deriv_4', 'infl_6', 'infl_7', 'tame_prefix'].includes(e.tplSlot)) {
        continue;
      }
    } else if (dirFlex === 'aux_true') {
      if (e.tplSlot !== 'aux_true') continue;
    } else if (dirFlex === 'clause_matrix') {
      if (e.tplSlot !== 'clause_matrix') continue;
    } else if (dirFlex !== 'all' && e.dirFlex !== dirFlex) {
      continue;
    }

    let score: number;
    if (!q) {
      score = (e.curated ? 500 : 0) + (e.b ? 80 : 0) + Math.min(e.freq || 0, 150);
    } else if (e.a === q || e.b === q) {
      score = 3000;
    } else if (isTgt && (q.includes(e.a) || (e.b && q.includes(e.b)))) {
      score = 1800;
    } else if (qZh && item.zhNorm.includes(qZh)) {
      score = normalizeChineseQuery(e.zh).includes(qZh) ? 1100 : 600;
    } else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) {
      score = 750;
    } else {
      continue;
    }
    matched.push({ entry: e, score });
  }

  if (q) matched.sort((a, b) => b.score - a.score);
  return matched.map((x) => x.entry);
}
