import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { getTangutDictReadOnlyDb } from './tangutDictService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TANGUT_CHAR_RE = /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/gu;
const POS_COMP_RE = /(左|右|上|下|中|内|外|围|全|边|角)([\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}])/gu;

export type TangutImeMode = 'cangjie' | 'four_corner' | 'xhzd_no' | 'phonetic' | 'chinese' | 'auto';

interface RawImeEntry {
  t: string; // Tangut glyph
  n: string; // Li Fanwen XHZD serial (0001..6090)
  c: string; // 6-digit Four-Corner code
  g?: string; // Gong Hwang-cherng reading
  x?: string; // GX2024.11 reading
  r?: string; // Wenhai rhyme
}

interface RawImeFile {
  version: string;
  source: string;
  count: number;
  entries: RawImeEntry[];
}

export interface TangutImeCandidate {
  tangut: string;
  xhzdNo: string;
  fourCorner: string;
  matchedPrefix?: string;
  remainingCode?: string;
  cangjieCode?: string;
  nearMatch?: boolean;
  gongReading: string;
  gxReading: string;
  rhyme: string;
  glossSummary: string;
  englishGloss?: string;
  strokes: string;
  radical: string;
}

interface RawCangjieFile {
  version: string;
  source: string;
  count: number;
  chars: number;
  roots: Record<string, string[]>;
  pairs: Array<[string, string]>;
}

export interface TangutRadicalInfo {
  glyph: string;
  count: number;
  positions: Record<string, number>;
}

export interface TangutCharProfile {
  headword: string;
  xhzdNo: string;
  fourCorner: string;
  fourCornerDigits: string;
  gongReading: string;
  gxReading: string;
  reading: string;
  rhyme: string;
  strokesNum: number;
  strokes: string;
  radical: string;
  components: string[];
  positionedComponents: Array<{ pos: string; comp: string }>;
  glossSummary: string;
  senses: string[];
  liChineseGloss: string;
  liEnglishGloss: string;
  exampleCount: number;
  paleoRefs: Set<string>;
}

export interface SimilarGlyphMatch {
  headword: string;
  score: number;
  reasons: string[];
  gongReading: string;
  glossSummary: string;
  strokes: string;
  fourCorner: string;
  xhzdNo: string;
  radical: string;
}

export interface ChineseMeaningMatch {
  headword: string;
  score: number;
  matchedGloss: string;
  gongReading: string;
  gxReading: string;
  fourCorner: string;
  xhzdNo: string;
  strokes: string;
  radical: string;
  liEnglishGloss: string;
  exampleCount: number;
}

let cachedImeFile: RawImeFile | null | undefined;
let cachedCangjieFile: RawCangjieFile | null | undefined;
let cachedCangjieByChar: Map<string, string[]> | null = null;
let cachedWebCharsGloss: Map<string, { en: string; cn: string }> | null | undefined;

function loadImeTable(): RawImeFile {
  if (cachedImeFile !== undefined && cachedImeFile !== null) return cachedImeFile;
  const candidates = [
    path.resolve(__dirname, '../philology/tangut_ime_table.json'),
    path.resolve(__dirname, '../../server/philology/tangut_ime_table.json'),
    path.resolve(process.cwd(), 'server/philology/tangut_ime_table.json'),
    path.resolve(process.cwd(), 'philology/tangut_ime_table.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      cachedImeFile = JSON.parse(fs.readFileSync(p, 'utf-8')) as RawImeFile;
      return cachedImeFile;
    }
  }
  cachedImeFile = { version: '0', source: '', count: 0, entries: [] };
  return cachedImeFile;
}

function loadCangjieTable(): RawCangjieFile {
  if (cachedCangjieFile !== undefined && cachedCangjieFile !== null) return cachedCangjieFile;
  const candidates = [
    path.resolve(__dirname, '../philology/tangut_cangjie.json.gz'),
    path.resolve(__dirname, '../../server/philology/tangut_cangjie.json.gz'),
    path.resolve(process.cwd(), 'server/philology/tangut_cangjie.json.gz'),
    path.resolve(process.cwd(), 'philology/tangut_cangjie.json.gz'),
    path.resolve(__dirname, '../../docs/webdata/tangut_cangjie.json.gz'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const raw = zlib.gunzipSync(fs.readFileSync(p)).toString('utf-8');
      cachedCangjieFile = JSON.parse(raw) as RawCangjieFile;
      return cachedCangjieFile;
    }
  }
  cachedCangjieFile = { version: '0', source: '', count: 0, chars: 0, roots: {}, pairs: [] };
  return cachedCangjieFile;
}

function getCangjieByChar(): Map<string, string[]> {
  if (cachedCangjieByChar) return cachedCangjieByChar;
  const cj = loadCangjieTable();
  const map = new Map<string, string[]>();
  for (const [code, ch] of cj.pairs) {
    let list = map.get(ch);
    if (!list) {
      list = [];
      map.set(ch, list);
    }
    list.push(code);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.length - b.length || a.localeCompare(b));
  }
  cachedCangjieByChar = map;
  return map;
}

function loadWebCharsGloss(): Map<string, { en: string; cn: string }> {
  if (cachedWebCharsGloss !== undefined && cachedWebCharsGloss !== null) return cachedWebCharsGloss;
  const map = new Map<string, { en: string; cn: string }>();
  const candidates = [
    path.resolve(__dirname, '../../docs/webdata/tangut_chars.json'),
    path.resolve(__dirname, '../../client/dist/webdata/tangut_chars.json'),
    path.resolve(process.cwd(), 'docs/webdata/tangut_chars.json'),
    path.resolve(process.cwd(), 'client/dist/webdata/tangut_chars.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        const rows = JSON.parse(fs.readFileSync(p, 'utf-8')) as unknown[];
        for (const r of rows) {
          if (Array.isArray(r) && typeof r[0] === 'string') {
            map.set(r[0], {
              en: typeof r[7] === 'string' ? r[7] : '',
              cn: typeof r[8] === 'string' ? r[8] : '',
            });
          }
        }
        break;
      } catch {
        // ignore malformed fallback
      }
    }
  }
  cachedWebCharsGloss = map;
  return map;
}

function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < short.length && j < long.length) {
    if (short[i] === long[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (short.length === long.length) {
      i += 1;
      j += 1;
    } else {
      j += 1;
    }
  }
  return edits + (long.length - j) + (short.length - i) <= 1;
}

export function getTangutCangjieRoots(): {
  version: string;
  source: string;
  count: number;
  chars: number;
  roots: Record<string, string[]>;
} {
  const cj = loadCangjieTable();
  return {
    version: cj.version,
    source: cj.source,
    count: cj.count,
    chars: cj.chars,
    roots: cj.roots,
  };
}

function normalizePhonFuzzy(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰ʰˑ·\-=.,;:'"`]/g, '')
    .replace(/ŋ/g, 'ng')
    .replace(/ɣ|ġ/g, 'g')
    .replace(/ə|ɨ/g, 'e')
    .replace(/ś|š/g, 's')
    .replace(/ź|ž/g, 'z')
    .replace(/ʔ/g, '')
    .toLowerCase()
    .trim();
}

// Common Traditional <-> Simplified pairs for frequent philological query terms
const TRAD_TO_SIMP: Record<string, string> = {
  佛: '佛', 國: '国', 語: '语', 經: '经', 學: '学', 習: '习', 義: '义', 禮: '礼',
  聲: '声', 聽: '听', 見: '见', 觀: '观', 說: '说', 話: '话', 問: '问', 開: '开',
  關: '关', 門: '门', 頭: '头', 體: '体', 淚: '泪', 漢: '汉', 藏: '藏', 華: '华',
  嚴: '严', 蓮: '莲', 寶: '宝', 財: '财', 賞: '赏', 賜: '赐', 貧: '贫', 窮: '穷',
  貴: '贵', 賤: '贱', 買: '买', 賣: '卖', 殺: '杀', 戰: '战', 軍: '军', 將: '将',
  帥: '帅', 勝: '胜', 敗: '败', 惡: '恶', 業: '业', 報: '报', 願: '愿', 禪: '禅',
  淨: '净', 穢: '秽', 離: '离', 斷: '断', 滅: '灭', 證: '证', 覺: '觉', 悟: '悟',
  眾: '众', 衆: '众', 龍: '龙', 鳥: '鸟', 魚: '鱼', 馬: '马', 獸: '兽', 樹: '树',
  葉: '叶', 雲: '云', 風: '风', 電: '电', 陽: '阳', 陰: '阴', 晝: '昼', 歲: '岁',
  時: '时', 節: '节', 歷: '历', 數: '数', 萬: '万', 億: '亿', 雙: '双', 兩: '两',
  來: '来', 歸: '归', 還: '还', 進: '进', 過: '过', 遠: '远', 運: '运', 動: '动',
  飛: '飞', 飲: '饮', 飯: '饭', 飽: '饱', 飢: '饥', 餓: '饿', 傷: '伤', 痛: '痛',
  醫: '医', 藥: '药', 療: '疗', 樂: '乐', 歡: '欢', 憂: '忧', 懼: '惧', 驚: '惊',
  愛: '爱', 憐: '怜', 憫: '悯', 怨: '怨', 怒: '怒', 罵: '骂', 讚: '赞', 稱: '称',
  榮: '荣', 恥: '耻', 謙: '谦', 驕: '骄', 賢: '贤', 聖: '圣', 師: '师', 長: '长',
  親: '亲', 孫: '孙', 婦: '妇', 兒: '儿', 僕: '仆', 賓: '宾', 鄰: '邻', 鄉: '乡',
  縣: '县', 邊: '边', 疆: '疆', 橋: '桥', 樓: '楼', 殿: '殿', 廟: '庙', 壇: '坛',
  塔: '塔', 鐘: '钟', 鼓: '鼓', 鏡: '镜', 劍: '剑', 槍: '枪', 箭: '箭', 鎧: '铠',
  車: '车', 輪: '轮', 船: '船', 網: '网', 絲: '丝', 錦: '锦', 繡: '绣', 織: '织',
  縫: '缝', 紙: '纸', 筆: '笔', 畫: '画', 書: '书', 記: '记', 錄: '录', 譯: '译',
  詩: '诗', 詞: '词', 賦: '赋', 論: '论', 傳: '传', 釋: '释', 註: '注', 寫: '写',
  讀: '读', 誦: '诵', 講: '讲', 議: '议', 辯: '辩', 決: '决', 審: '审', 罰: '罚',
  罪: '罪', 獄: '狱', 盜: '盗', 賊: '贼', 騙: '骗', 偽: '伪', 實: '实', 真: '真',
  虛: '虚', 無: '无', 盡: '尽', 窮盡: '穷尽', 廣: '广', 狹: '狭', 圓: '圆', 彎: '弯',
  輕: '轻', 緩: '缓', 遲: '迟', 鈍: '钝', 銳: '锐', 堅: '坚', 軟: '软', 濕: '湿',
  乾: '干', 溫: '温', 涼: '凉', 熱: '热', 燒: '烧', 煙: '烟', 燈: '灯', 燭: '烛',
  紅: '红', 綠: '绿', 藍: '蓝', 黃: '黄', 銀: '银', 銅: '铜', 鐵: '铁', 錫: '锡',
  鉛: '铅', 鹽: '盐', 麥: '麦', 穀: '谷', 稻: '稻', 麵: '面', 餅: '饼', 酒: '酒',
  醬: '酱', 醋: '醋', 蔥: '葱', 薑: '姜', 棗: '枣', 桃: '桃', 蘋果: '苹果', 園: '园',
  農: '农', 耕: '耕', 穫: '获', 獵: '猎', 漁: '渔', 牧: '牧', 養: '养', 護: '护',
  救: '救', 濟: '济', 助: '助', 幫: '帮', 給: '给', 與: '与', 為: '为', 從: '从',
  對: '对', 向: '向', 處: '处', 裏: '里', 裡: '里', 內: '内', 間: '间', 後: '后',
  個: '个', 條: '条', 種: '种', 類: '类', 樣: '样', 們: '们', 麼: '么', 誰: '谁',
  這: '这', 那: '那', 幾: '几', 餘: '余', 總: '总', 僅: '仅', 獨: '独', 並: '并',
  雖: '虽', 然: '然', 卻: '却', 則: '则', 況: '况', 寧: '宁', 豈: '岂', 嗎: '吗',
  嘆: '叹', 喚: '唤', 哭: '哭', 泣: '泣',
};

function toSimpSearch(raw: string): string {
  let out = '';
  for (const ch of raw) {
    out += TRAD_TO_SIMP[ch] || ch;
  }
  return out;
}

interface BuiltIndex {
  signature: string;
  profilesByChar: Map<string, TangutCharProfile>;
  allProfiles: TangutCharProfile[];
  radicals: TangutRadicalInfo[];
  compToChars: Map<string, Set<string>>;
}

let cachedIndex: BuiltIndex | null = null;

function getCharacterIndex(): BuiltIndex {
  const dbWrap = getTangutDictReadOnlyDb();
  const sig = dbWrap ? dbWrap.signature : 'ime-only';
  if (cachedIndex && cachedIndex.signature === sig) {
    return cachedIndex;
  }

  const imeFile = loadImeTable();
  const profilesByChar = new Map<string, TangutCharProfile>();

  // 1. Seed from open bundled IME table (6,090 chars) + enriched English/Chinese glosses
  const webGlossMap = loadWebCharsGloss();
  for (const e of imeFile.entries) {
    if (!profilesByChar.has(e.t)) {
      const digits = (e.c || '').replace(/\D/g, '');
      const fcFmt = digits.length === 6 ? `${digits.slice(0, 4)}/${digits.slice(4)}` : e.c || '';
      const wg = webGlossMap.get(e.t);
      profilesByChar.set(e.t, {
        headword: e.t,
        xhzdNo: e.n || '',
        fourCorner: fcFmt,
        fourCornerDigits: digits,
        gongReading: e.g || '',
        gxReading: e.x || e.g || '',
        reading: e.g || '',
        rhyme: e.r || '',
        strokesNum: 0,
        strokes: '',
        radical: '',
        components: [],
        positionedComponents: [],
        glossSummary: wg?.cn || '',
        senses: [],
        liChineseGloss: wg?.cn || '',
        liEnglishGloss: wg?.en || '',
        exampleCount: 0,
        paleoRefs: new Set<string>(),
      });
    }
  }

  // 2. Enrich with Han Xiaomang & Li Fanwen dictionary data when available
  if (dbWrap) {
    const db = dbWrap.db;
    const cols = db.prepare('PRAGMA table_info(han_entries)').all();
    const hasRich = cols.some((c) => String(c.name) === 'rich_detail_json');
    const hanRows = db
      .prepare(
        `SELECT headword, reading, gong_reading, rhyme, kls_code, four_corner, strokes,
                gloss_summary, shape_note, example_count${hasRich ? ', rich_detail_json' : ''}
         FROM han_entries
         WHERE entry_type = 'head'`,
      )
      .all();

    for (const r of hanRows) {
      const hw = String(r.headword || '');
      if (!hw) continue;
      const fcRaw = String(r.four_corner || '');
      const fcDigits = fcRaw.replace(/\D/g, '');
      const strokesStr = String(r.strokes || '');
      const strokesNum = Number.parseInt(strokesStr, 10) || 0;
      const kls = String(r.kls_code || '');
      // Extract L-number from "5391 / 0985 / 5256" if needed
      let lNo = '';
      const klsParts = kls.split('/').map((s) => s.trim());
      if (klsParts.length >= 2 && /^\d{4}$/.test(klsParts[1])) {
        lNo = klsParts[1];
      }

      let radical = '';
      const senses: string[] = [];
      const paleoRefs = new Set<string>();
      const shapeNote = String(r.shape_note || '');
      for (const m of shapeNote.matchAll(TANGUT_CHAR_RE)) {
        if (m[0] !== hw) paleoRefs.add(m[0]);
      }

      if (hasRich && r.rich_detail_json) {
        try {
          const rd = JSON.parse(String(r.rich_detail_json)) as {
            radical?: string;
            senses?: Array<{ text?: string }>;
            editorNotes?: string[];
          };
          radical = String(rd.radical || '').trim();
          for (const s of rd.senses || []) {
            if (s?.text) senses.push(s.text);
          }
          for (const note of rd.editorNotes || []) {
            for (const m of note.matchAll(TANGUT_CHAR_RE)) {
              if (m[0] !== hw) paleoRefs.add(m[0]);
            }
          }
        } catch {
          // ignore
        }
      }

      const positionedComponents: Array<{ pos: string; comp: string }> = [];
      const compSet = new Set<string>();
      if (radical) {
        for (const m of radical.matchAll(POS_COMP_RE)) {
          positionedComponents.push({ pos: m[1], comp: m[2] });
          compSet.add(m[2]);
        }
        for (const m of radical.matchAll(TANGUT_CHAR_RE)) {
          compSet.add(m[0]);
        }
      }

      const existing = profilesByChar.get(hw);
      if (existing) {
        if (!existing.xhzdNo && lNo) existing.xhzdNo = lNo;
        if (fcRaw && !existing.fourCorner) existing.fourCorner = fcRaw;
        if (fcDigits && !existing.fourCornerDigits) existing.fourCornerDigits = fcDigits;
        if (r.gong_reading) existing.gongReading = String(r.gong_reading);
        if (r.reading) existing.reading = String(r.reading);
        if (r.rhyme) existing.rhyme = String(r.rhyme);
        existing.strokes = strokesStr;
        existing.strokesNum = strokesNum;
        existing.radical = radical;
        existing.components = Array.from(compSet);
        existing.positionedComponents = positionedComponents;
        existing.glossSummary = String(r.gloss_summary || '');
        existing.senses = senses;
        existing.exampleCount = Number(r.example_count || 0);
        existing.paleoRefs = paleoRefs;
      } else {
        profilesByChar.set(hw, {
          headword: hw,
          xhzdNo: lNo,
          fourCorner: fcRaw,
          fourCornerDigits: fcDigits,
          gongReading: String(r.gong_reading || ''),
          gxReading: String(r.gong_reading || ''),
          reading: String(r.reading || ''),
          rhyme: String(r.rhyme || ''),
          strokesNum,
          strokes: strokesStr,
          radical,
          components: Array.from(compSet),
          positionedComponents,
          glossSummary: String(r.gloss_summary || ''),
          senses,
          liChineseGloss: '',
          liEnglishGloss: '',
          exampleCount: Number(r.example_count || 0),
          paleoRefs,
        });
      }
    }

    // Merge Li Fanwen OCR glosses when `li_entries` table exists
    try {
      const hasLi = Boolean(
        db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'li_entries'").get()?.name,
      );
      if (hasLi) {
        const liRows = db
          .prepare('SELECT headword, li_number, chinese_gloss, english_gloss FROM li_entries')
          .all();
        for (const lr of liRows) {
          const hw = String(lr.headword || '');
          const prof = profilesByChar.get(hw);
          if (!prof) continue;
          if (!prof.xhzdNo && lr.li_number) prof.xhzdNo = String(lr.li_number);
          if (lr.chinese_gloss && !prof.liChineseGloss) prof.liChineseGloss = String(lr.chinese_gloss);
          if (lr.english_gloss && !prof.liEnglishGloss) prof.liEnglishGloss = String(lr.english_gloss);
        }
      }
    } catch {
      // ignore
    }
  }

  // 2b. Backfill enriched TangutTranslator / tangut_chars English & Chinese glosses for any char missing them
  for (const [ch, wg] of webGlossMap.entries()) {
    const prof = profilesByChar.get(ch);
    if (!prof) continue;
    if (!prof.liEnglishGloss && wg.en) prof.liEnglishGloss = wg.en;
    if (!prof.glossSummary && wg.cn) prof.glossSummary = wg.cn;
    if (!prof.liChineseGloss && wg.cn) prof.liChineseGloss = wg.cn;
  }

  // 3. Build radical frequency & inverted component index
  const radMap = new Map<string, { count: number; positions: Record<string, number> }>();
  const compToChars = new Map<string, Set<string>>();
  for (const prof of profilesByChar.values()) {
    for (const c of prof.components) {
      let set = compToChars.get(c);
      if (!set) {
        set = new Set<string>();
        compToChars.set(c, set);
      }
      set.add(prof.headword);
      const rec = radMap.get(c) || { count: 0, positions: {} };
      rec.count += 1;
      radMap.set(c, rec);
    }
    for (const pc of prof.positionedComponents) {
      const rec = radMap.get(pc.comp);
      if (rec) {
        rec.positions[pc.pos] = (rec.positions[pc.pos] || 0) + 1;
      }
    }
  }

  const radicals: TangutRadicalInfo[] = Array.from(radMap.entries())
    .map(([glyph, info]) => ({ glyph, count: info.count, positions: info.positions }))
    .toSorted((a, b) => b.count - a.count);

  cachedIndex = {
    signature: sig,
    profilesByChar,
    allProfiles: Array.from(profilesByChar.values()),
    radicals,
    compToChars,
  };
  return cachedIndex;
}

export function queryTangutIme(params: {
  mode?: TangutImeMode;
  q: string;
  page?: number;
  pageSize?: number;
}): {
  mode: TangutImeMode;
  resolvedMode: Exclude<TangutImeMode, 'auto'>;
  query: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  nearMatch?: boolean;
  nextKeys?: Record<string, number>;
  candidates: TangutImeCandidate[];
} {
  const q = (params.q || '').trim();
  const mode: TangutImeMode = params.mode || 'auto';
  const pageSize = Math.min(25, Math.max(5, Number(params.pageSize) || 5));
  const page = Math.max(1, Number(params.page) || 1);

  let resolvedMode: Exclude<TangutImeMode, 'auto'>;
  if (mode !== 'auto') {
    resolvedMode = mode;
  } else if (/^\d+$/.test(q)) {
    resolvedMode = 'four_corner';
  } else if (/[\u4e00-\u9fff]/.test(q)) {
    resolvedMode = 'chinese';
  } else {
    resolvedMode = 'phonetic';
  }

  if (!q) {
    let nextKeys: Record<string, number> | undefined;
    if (resolvedMode === 'cangjie') {
      const cj = loadCangjieTable();
      nextKeys = {};
      for (const [code] of cj.pairs) {
        const letter = code[0];
        if (letter) nextKeys[letter] = (nextKeys[letter] || 0) + 1;
      }
    }
    return { mode, resolvedMode, query: '', page: 1, pageSize, total: 0, totalPages: 0, nextKeys, candidates: [] };
  }

  const imeFile = loadImeTable();
  const idx = getCharacterIndex();
  const cjByChar = getCangjieByChar();
  const candidates: TangutImeCandidate[] = [];
  const seen = new Set<string>();
  let nearMatch = false;
  let nextKeys: Record<string, number> | undefined;

  const toCandidate = (
    t: string,
    matchedPrefix?: string,
    remainingCode?: string,
    rawEntry?: RawImeEntry,
    extra?: { cangjieCode?: string; nearMatch?: boolean },
  ): TangutImeCandidate => {
    const prof = idx.profilesByChar.get(t);
    const digits = rawEntry?.c || prof?.fourCornerDigits || '';
    const fcDisplay =
      prof?.fourCorner || (digits.length === 6 ? `${digits.slice(0, 4)}/${digits.slice(4)}` : digits);
    const defaultCj = cjByChar.get(t)?.[0];
    return {
      tangut: t,
      xhzdNo: rawEntry?.n || prof?.xhzdNo || '',
      fourCorner: fcDisplay,
      matchedPrefix,
      remainingCode,
      cangjieCode: extra?.cangjieCode || defaultCj || undefined,
      nearMatch: extra?.nearMatch || undefined,
      gongReading: prof?.gongReading || rawEntry?.g || '',
      gxReading: prof?.gxReading || rawEntry?.x || rawEntry?.g || '',
      rhyme: prof?.rhyme || rawEntry?.r || '',
      glossSummary: prof?.glossSummary || prof?.liChineseGloss || '',
      englishGloss: prof?.liEnglishGloss || '',
      strokes: prof?.strokes || '',
      radical: prof?.radical || '',
    };
  };

  if (resolvedMode === 'cangjie') {
    const typed = q.toLowerCase().replace(/[^a-z]/g, '');
    const cj = loadCangjieTable();
    const pairs = cj.pairs;
    nextKeys = {};

    if (typed && pairs.length > 0) {
      // Binary search for lower bound of prefix `typed`
      let low = 0;
      let high = pairs.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (pairs[mid][0] < typed) low = mid + 1;
        else high = mid;
      }

      const rankCode = (code: string) => (code === typed ? 0 : 1000) + code.length;
      const bestByChar = new Map<string, string>();
      for (let i = low; i < pairs.length && pairs[i][0].startsWith(typed); i += 1) {
        const [code, ch] = pairs[i];
        if (code.length > typed.length) {
          const nextLetter = code[typed.length];
          nextKeys[nextLetter] = (nextKeys[nextLetter] || 0) + 1;
        }
        const prev = bestByChar.get(ch);
        if (prev === undefined || rankCode(code) < rankCode(prev)) {
          bestByChar.set(ch, code);
        }
      }

      if (bestByChar.size > 0) {
        const hits = Array.from(bestByChar.entries()).toSorted(([chA, codeA], [chB, codeB]) => {
          const rDiff = rankCode(codeA) - rankCode(codeB);
          if (rDiff !== 0) return rDiff;
          const fA = idx.profilesByChar.get(chA)?.exampleCount || 0;
          const fB = idx.profilesByChar.get(chB)?.exampleCount || 0;
          if (fA !== fB) return fB - fA;
          const cDiff = codeA.localeCompare(codeB);
          if (cDiff !== 0) return cDiff;
          return (chA.codePointAt(0) || 0) - (chB.codePointAt(0) || 0);
        });
        for (const [ch, code] of hits) {
          candidates.push(
            toCandidate(ch, typed, code.slice(typed.length), undefined, {
              cangjieCode: code,
              nearMatch: false,
            }),
          );
        }
      } else if (typed.length >= 2) {
        // 1-edit fuzzy fallback inspired by mkpoli/tangut-input
        const nearByChar = new Map<string, string>();
        for (const [code, ch] of pairs) {
          if (Math.abs(code.length - typed.length) > 1) continue;
          if (!withinOneEdit(code, typed)) continue;
          const prev = nearByChar.get(ch);
          if (prev === undefined || code.length < prev.length) {
            nearByChar.set(ch, code);
          }
        }
        if (nearByChar.size > 0) {
          nearMatch = true;
          const hits = Array.from(nearByChar.entries()).toSorted(([chA, codeA], [chB, codeB]) => {
            if (codeA.length !== codeB.length) return codeA.length - codeB.length;
            const fA = idx.profilesByChar.get(chA)?.exampleCount || 0;
            const fB = idx.profilesByChar.get(chB)?.exampleCount || 0;
            if (fA !== fB) return fB - fA;
            return codeA.localeCompare(codeB);
          });
          for (const [ch, code] of hits.slice(0, 60)) {
            candidates.push(
              toCandidate(ch, '', code, undefined, {
                cangjieCode: code,
                nearMatch: true,
              }),
            );
          }
        }
      }
    }
  } else if (resolvedMode === 'four_corner') {
    const cleanDigits = q.replace(/\D/g, '');
    if (cleanDigits) {
      for (const e of imeFile.entries) {
        if (e.c.startsWith(cleanDigits) && !seen.has(e.t)) {
          seen.add(e.t);
          candidates.push(toCandidate(e.t, cleanDigits, e.c.slice(cleanDigits.length), e));
        }
      }
      // Also check Han Xiaomang four-corner digits in case a glyph has an alternate 4-corner code
      for (const prof of idx.allProfiles) {
        if (prof.fourCornerDigits.startsWith(cleanDigits) && !seen.has(prof.headword)) {
          seen.add(prof.headword);
          candidates.push(
            toCandidate(prof.headword, cleanDigits, prof.fourCornerDigits.slice(cleanDigits.length)),
          );
        }
      }
    }
  } else if (resolvedMode === 'xhzd_no') {
    const cleanDigits = q.replace(/\D/g, '');
    if (cleanDigits) {
      const padded = cleanDigits.padStart(4, '0');
      // Exact 4-digit match first, then prefix matches, then substring matches
      const exact: RawImeEntry[] = [];
      const prefix: RawImeEntry[] = [];
      const sub: RawImeEntry[] = [];
      for (const e of imeFile.entries) {
        if (e.n === padded || e.n === cleanDigits) exact.push(e);
        else if (e.n.startsWith(cleanDigits)) prefix.push(e);
        else if (e.n.includes(cleanDigits)) sub.push(e);
      }
      for (const e of [...exact, ...prefix, ...sub]) {
        if (!seen.has(e.t)) {
          seen.add(e.t);
          const pref = e.n.startsWith(cleanDigits) ? cleanDigits : '';
          candidates.push(toCandidate(e.t, pref, pref ? e.n.slice(pref.length) : e.n, e));
        }
      }
    }
  } else if (resolvedMode === 'phonetic') {
    const qFuz = normalizePhonFuzzy(q);
    if (qFuz) {
      const scored: Array<{ prof: TangutCharProfile; score: number }> = [];
      for (const prof of idx.allProfiles) {
        const gFuz = normalizePhonFuzzy(prof.gongReading);
        const xFuz = normalizePhonFuzzy(prof.gxReading);
        const rFuz = normalizePhonFuzzy(prof.reading);
        let score = 0;
        if (gFuz === qFuz || xFuz === qFuz || rFuz === qFuz) score = 100;
        else if (gFuz.startsWith(qFuz) || xFuz.startsWith(qFuz) || rFuz.startsWith(qFuz)) score = 60;
        else if (qFuz.length >= 3 && (gFuz.includes(qFuz) || xFuz.includes(qFuz))) score = 30;
        if (score > 0) {
          score += Math.min(20, Math.log2(prof.exampleCount + 1) * 3);
          scored.push({ prof, score });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      for (const { prof } of scored.slice(0, 120)) {
        candidates.push(toCandidate(prof.headword));
      }
    }
  } else if (resolvedMode === 'chinese') {
    const sem = searchTangutByChineseMeaning({ q, limit: 80 });
    for (const m of sem.matches) {
      candidates.push(toCandidate(m.headword));
    }
  }

  const total = candidates.length;
  const totalPages = Math.ceil(total / pageSize);
  const safePage = totalPages > 0 ? Math.min(page, totalPages) : 1;
  const start = (safePage - 1) * pageSize;

  return {
    mode,
    resolvedMode,
    query: q,
    page: safePage,
    pageSize,
    total,
    totalPages,
    ...(nearMatch ? { nearMatch: true } : {}),
    ...(nextKeys ? { nextKeys } : {}),
    candidates: candidates.slice(start, start + pageSize),
  };
}

export function listTangutRadicals(params?: {
  position?: string;
  limit?: number;
}): {
  totalRadicals: number;
  radicals: TangutRadicalInfo[];
} {
  const idx = getCharacterIndex();
  const pos = (params?.position || '').trim();
  const limit = Math.min(800, Math.max(20, Number(params?.limit) || 120));

  let list = idx.radicals;
  if (pos && pos !== 'all') {
    list = list
      .filter((r) => (r.positions[pos] || 0) > 0)
      .toSorted((a, b) => (b.positions[pos] || 0) - (a.positions[pos] || 0));
  }

  return {
    totalRadicals: list.length,
    radicals: list.slice(0, limit),
  };
}

export function searchTangutByRadicals(params: {
  components: string[];
  position?: string;
  strokes?: number;
  limit?: number;
}): {
  components: string[];
  position: string;
  total: number;
  matches: Array<{
    headword: string;
    gongReading: string;
    glossSummary: string;
    strokes: string;
    fourCorner: string;
    xhzdNo: string;
    radical: string;
    exampleCount: number;
  }>;
} {
  const idx = getCharacterIndex();
  const comps = (params.components || []).map((c) => c.trim()).filter(Boolean);
  const pos = (params.position || '').trim();
  const strokesFilter = Number(params.strokes) || 0;
  const limit = Math.min(200, Math.max(10, Number(params.limit) || 80));

  if (comps.length === 0) {
    return { components: [], position: pos, total: 0, matches: [] };
  }

  // Intersect character sets for all selected components
  let pool: Set<string> | null = null;
  for (const c of comps) {
    const s = idx.compToChars.get(c);
    if (!s || s.size === 0) {
      return { components: comps, position: pos, total: 0, matches: [] };
    }
    if (pool === null) {
      pool = new Set(s);
    } else {
      const next = new Set<string>();
      for (const ch of pool) {
        if (s.has(ch)) next.add(ch);
      }
      pool = next;
    }
  }

  const results: TangutCharProfile[] = [];
  for (const ch of pool || []) {
    const prof = idx.profilesByChar.get(ch);
    if (!prof) continue;
    if (strokesFilter > 0 && prof.strokesNum !== strokesFilter) continue;
    if (pos && pos !== 'all') {
      const hasPosMatch = comps.every((c) =>
        prof.positionedComponents.some((pc) => pc.comp === c && pc.pos === pos),
      );
      if (!hasPosMatch) continue;
    }
    results.push(prof);
  }

  results.sort((a, b) => {
    if (a.strokesNum !== b.strokesNum && a.strokesNum > 0 && b.strokesNum > 0) {
      return a.strokesNum - b.strokesNum;
    }
    return b.exampleCount - a.exampleCount;
  });

  return {
    components: comps,
    position: pos,
    total: results.length,
    matches: results.slice(0, limit).map((p) => ({
      headword: p.headword,
      gongReading: p.gongReading,
      glossSummary: p.glossSummary || p.liChineseGloss,
      strokes: p.strokes,
      fourCorner: p.fourCorner,
      xhzdNo: p.xhzdNo,
      radical: p.radical,
      exampleCount: p.exampleCount,
    })),
  };
}

export function findSimilarTangutGlyphs(params: {
  char: string;
  limit?: number;
}): {
  target: string;
  targetInfo: {
    headword: string;
    gongReading: string;
    glossSummary: string;
    strokes: string;
    fourCorner: string;
    xhzdNo: string;
    radical: string;
  } | null;
  similar: SimilarGlyphMatch[];
} {
  const rawChars = Array.from((params.char || '').match(TANGUT_CHAR_RE) || []);
  const target = rawChars[0] || '';
  const limit = Math.min(48, Math.max(6, Number(params.limit) || 24));
  if (!target) {
    return { target: '', targetInfo: null, similar: [] };
  }

  const idx = getCharacterIndex();
  const tp = idx.profilesByChar.get(target);
  if (!tp) {
    return { target, targetInfo: null, similar: [] };
  }

  const targetInfo = {
    headword: tp.headword,
    gongReading: tp.gongReading,
    glossSummary: tp.glossSummary || tp.liChineseGloss,
    strokes: tp.strokes,
    fourCorner: tp.fourCorner,
    xhzdNo: tp.xhzdNo,
    radical: tp.radical,
  };

  const targetCompSet = new Set(tp.components);
  const targetPosSet = new Set(tp.positionedComponents.map((pc) => `${pc.pos}:${pc.comp}`));
  const tFc = tp.fourCornerDigits;

  const scored: Array<SimilarGlyphMatch & { _rawScore: number }> = [];

  for (const cand of idx.allProfiles) {
    if (cand.headword === target) continue;
    let score = 0;
    const reasons: string[] = [];

    // 1. Same-position & shared component overlap
    let samePosCount = 0;
    const sharedSamePos: string[] = [];
    const sharedOtherPos: string[] = [];
    for (const pc of cand.positionedComponents) {
      const key = `${pc.pos}:${pc.comp}`;
      if (targetPosSet.has(key)) {
        samePosCount += 1;
        if (!sharedSamePos.includes(`${pc.pos}${pc.comp}`)) {
          sharedSamePos.push(`${pc.pos}${pc.comp}`);
        }
      } else if (targetCompSet.has(pc.comp)) {
        if (!sharedOtherPos.includes(pc.comp)) {
          sharedOtherPos.push(pc.comp);
        }
      }
    }
    if (samePosCount > 0) {
      score += samePosCount * 36;
      reasons.push(`同位部件 ${sharedSamePos.slice(0, 3).join(' ')}`);
    }
    if (sharedOtherPos.length > 0) {
      score += sharedOtherPos.length * 20;
      reasons.push(`共有部件 ${sharedOtherPos.slice(0, 3).join(' ')}`);
    }
    // Bonus when exact same set of non-empty components
    if (
      targetCompSet.size >= 2 &&
      cand.components.length === targetCompSet.size &&
      cand.components.every((c) => targetCompSet.has(c))
    ) {
      score += 22;
      reasons.push('部件組成相同');
    }

    // 2. Four-corner code similarity (crucial for visually confusable Tangut characters!)
    const cFc = cand.fourCornerDigits;
    if (tFc.length >= 4 && cFc.length >= 4) {
      let mainMatches = 0;
      for (let i = 0; i < 4; i += 1) {
        if (tFc[i] === cFc[i]) mainMatches += 1;
      }
      let extraMatches = 0;
      if (tFc.length >= 6 && cFc.length >= 6) {
        for (let i = 4; i < 6; i += 1) {
          if (tFc[i] === cFc[i]) extraMatches += 1;
        }
      }
      const totalFcMatches = mainMatches + extraMatches;
      if (tFc.length === 6 && cFc.length === 6 && tFc === cFc) {
        score += 42;
        reasons.push(`四角完全相同 ${cand.fourCorner}`);
      } else if (mainMatches === 4) {
        score += 32 + extraMatches * 5;
        reasons.push(`前四碼相同 ${cand.fourCorner}`);
      } else if (totalFcMatches >= 4) {
        score += totalFcMatches * 5;
        reasons.push(`四角相近 ${cand.fourCorner}`);
      } else if (mainMatches === 3 && score > 0) {
        score += 14;
        reasons.push(`四角三碼相同 ${cand.fourCorner}`);
      }
    }

    // 3. Explicit paleographic / ★按 cross-reference in Han Xiaomang
    if (tp.paleoRefs.has(cand.headword) || cand.paleoRefs.has(target)) {
      score += 28;
      reasons.push('詞典字形／按語互見');
    }

    if (score < 28) continue;

    // 4. Stroke count proximity tie-breaker & refinement
    if (tp.strokesNum > 0 && cand.strokesNum > 0) {
      const diff = Math.abs(tp.strokesNum - cand.strokesNum);
      if (diff === 0) {
        score += 10;
        reasons.push(`同筆畫 ${cand.strokesNum}畫`);
      } else if (diff === 1) {
        score += 6;
      } else if (diff === 2) {
        score += 2;
      }
    }

    scored.push({
      headword: cand.headword,
      score: Math.min(100, Math.round(score)),
      _rawScore: score,
      reasons,
      gongReading: cand.gongReading,
      glossSummary: cand.glossSummary || cand.liChineseGloss,
      strokes: cand.strokes,
      fourCorner: cand.fourCorner,
      xhzdNo: cand.xhzdNo,
      radical: cand.radical,
    });
  }

  scored.sort((a, b) => b._rawScore - a._rawScore);
  return {
    target,
    targetInfo,
    similar: scored.slice(0, limit).map(({ _rawScore: _ignored, ...rest }) => rest),
  };
}

export function searchTangutByChineseMeaning(params: {
  q: string;
  limit?: number;
}): {
  query: string;
  normalizedQuery: string;
  total: number;
  matches: ChineseMeaningMatch[];
} {
  const rawQ = (params.q || '').trim();
  const limit = Math.min(80, Math.max(8, Number(params.limit) || 36));
  if (!rawQ) {
    return { query: '', normalizedQuery: '', total: 0, matches: [] };
  }

  const simpQ = toSimpSearch(rawQ);
  const queries = Array.from(new Set([rawQ, simpQ].filter(Boolean)));
  const qLower = rawQ.toLowerCase();
  const idx = getCharacterIndex();

  const scored: ChineseMeaningMatch[] = [];

  for (const prof of idx.allProfiles) {
    let score = 0;
    let matchedGloss = '';

    // 1. Check Han Xiaomang structured 〔义〕 senses (highest semantic precision!)
    for (const s of prof.senses) {
      const cleanSense = s.replace(/[（(][^）)]*[）)]/g, '').replace(/[。；;，,、]/g, ' ').trim();
      const tokens = cleanSense.split(/\s+/).filter(Boolean);
      for (const qv of queries) {
        if (tokens.includes(qv)) {
          if (score < 100) {
            score = 100;
            matchedGloss = s;
          }
        } else if (cleanSense.startsWith(qv)) {
          if (score < 85) {
            score = 85;
            matchedGloss = s;
          }
        } else if (s.includes(qv)) {
          if (score < 62) {
            score = 62;
            matchedGloss = s;
          }
        }
      }
    }

    // 2. Check Han Xiaomang glossSummary
    if (prof.glossSummary) {
      const parts = prof.glossSummary.split(/[；;、，,]/).map((x) => x.trim()).filter(Boolean);
      for (const qv of queries) {
        if (parts.includes(qv)) {
          if (score < 92) {
            score = 92;
            matchedGloss = matchedGloss || prof.glossSummary;
          }
        } else if (prof.glossSummary.includes(qv)) {
          if (score < 48) {
            score = 48;
            matchedGloss = matchedGloss || prof.glossSummary;
          }
        }
      }
    }

    // 3. Check Li Fanwen Chinese & English glosses
    if (prof.liChineseGloss) {
      const cleanLi = prof.liChineseGloss
        .replace(/[①②③④⑤⑥⑦⑧⑨⑩（(][^）)]*[）)]/g, '')
        .replace(/[也。；;，,、]/g, ' ')
        .trim();
      const liTokens = cleanLi.split(/\s+/).filter(Boolean);
      for (const qv of queries) {
        if (liTokens.includes(qv)) {
          if (score < 95) {
            score = 95;
            matchedGloss = matchedGloss || prof.liChineseGloss;
          }
        } else if (prof.liChineseGloss.includes(qv)) {
          if (score < 54) {
            score = 54;
            matchedGloss = matchedGloss || prof.liChineseGloss;
          }
        }
      }
    }

    if (prof.liEnglishGloss && /^[a-zA-Z\s-]+$/.test(rawQ) && rawQ.length >= 2) {
      const engLow = prof.liEnglishGloss.toLowerCase();
      if (engLow.split(/[;,\s]+/).includes(qLower)) {
        if (score < 90) {
          score = 90;
          matchedGloss = matchedGloss || `${prof.liEnglishGloss} · ${prof.liChineseGloss}`;
        }
      } else if (engLow.includes(qLower)) {
        if (score < 55) {
          score = 55;
          matchedGloss = matchedGloss || `${prof.liEnglishGloss} · ${prof.liChineseGloss}`;
        }
      }
    }

    // 4. Multi-character Chinese fallback (if 2+ char word like "哭泣" or "智慧", partial character overlap)
    if (score === 0 && simpQ.length >= 2 && /^[\u4e00-\u9fff]+$/.test(simpQ)) {
      const chars = Array.from(simpQ);
      const hay = `${prof.senses.join(' ')} ${prof.glossSummary} ${prof.liChineseGloss}`;
      const hitCount = chars.filter((c) => hay.includes(c)).length;
      if (hitCount === chars.length) {
        score = 38;
        matchedGloss = prof.senses[0] || prof.glossSummary || prof.liChineseGloss;
      }
    }

    if (score > 0) {
      // Frequency tie-breaker
      const freqBonus = Math.min(12, Math.log2(prof.exampleCount + 1) * 2);
      scored.push({
        headword: prof.headword,
        score: Math.round(score + freqBonus),
        matchedGloss: (matchedGloss || prof.glossSummary || prof.liChineseGloss).slice(0, 90),
        gongReading: prof.gongReading,
        gxReading: prof.gxReading,
        fourCorner: prof.fourCorner,
        xhzdNo: prof.xhzdNo,
        strokes: prof.strokes,
        radical: prof.radical,
        liEnglishGloss: prof.liEnglishGloss,
        exampleCount: prof.exampleCount,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.exampleCount - a.exampleCount);
  return {
    query: rawQ,
    normalizedQuery: simpQ,
    total: scored.length,
    matches: scored.slice(0, limit),
  };
}
