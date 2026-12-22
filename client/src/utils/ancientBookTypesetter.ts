import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  AncientBookLayoutConfig,
} from '../types';

export const DEFAULT_ANCIENT_LAYOUT: AncientBookLayoutConfig = {
  paperTheme: 'xuan_black',
  borderStyle: 'double_outer',
  fishtailStyle: 'double',
  showGridLines: true,
  hasCenterSpine: true,
  banxinWidthPx: 44,
  fontSizeRem: 1.38,
  letterSpacingEm: 0.14,
  colMinWidthPx: 46,
  marginTopPx: 18,
  marginBottomPx: 18,
  lineMode: 'preserve_lines',
  punctuationMode: 'keep',
  enableVrainMarkup: true,
  pageNumberStyle: 'chinese',
  headerNote: '',
};

export interface AncientBookPreset {
  id: string;
  label: string;
  desc: string;
  columnsPerHalfPage: number;
  charsPerColumn: number;
  layout: AncientBookLayoutConfig;
}

export const ANCIENT_BOOK_PRESETS: AncientBookPreset[] = [
  {
    id: 'khara_khoto',
    label: '黑水城西夏刻本（烏絲欄）',
    desc: '半葉 6 行 × 16 字 · 宣紙黑欄 · 雙黑魚尾',
    columnsPerHalfPage: 6,
    charsPerColumn: 16,
    layout: { ...DEFAULT_ANCIENT_LAYOUT },
  },
  {
    id: 'song_red',
    label: '宋刻朱絲欄（紅欄珍本）',
    desc: '半葉 8 行 × 18 字 · 朱紅界欄 · 四周雙邊',
    columnsPerHalfPage: 8,
    charsPerColumn: 18,
    layout: {
      ...DEFAULT_ANCIENT_LAYOUT,
      paperTheme: 'xuan_red',
      borderStyle: 'double_outer',
      fishtailStyle: 'double',
      fontSizeRem: 1.24,
      letterSpacingEm: 0.11,
      colMinWidthPx: 40,
    },
  },
  {
    id: 'suijin_couplet',
    label: '《碎金》五字聯句（大字疏朗）',
    desc: '半葉 5 行 × 11 字 · 宣紙大字 · 單魚尾',
    columnsPerHalfPage: 5,
    charsPerColumn: 11,
    layout: {
      ...DEFAULT_ANCIENT_LAYOUT,
      fishtailStyle: 'single',
      fontSizeRem: 1.56,
      letterSpacingEm: 0.18,
      colMinWidthPx: 54,
      marginTopPx: 22,
      marginBottomPx: 22,
    },
  },
  {
    id: 'accordion_sutra',
    label: '經折佛經寫本（無版心）',
    desc: '半葉 6 行 × 20 字 · 無中縫版心 · 單邊細欄',
    columnsPerHalfPage: 6,
    charsPerColumn: 20,
    layout: {
      ...DEFAULT_ANCIENT_LAYOUT,
      hasCenterSpine: false,
      borderStyle: 'single',
      fishtailStyle: 'none',
      fontSizeRem: 1.22,
      letterSpacingEm: 0.09,
      colMinWidthPx: 42,
    },
  },
  {
    id: 'bamboo_green',
    label: '青絲欄清雅本（竹青界欄）',
    desc: '半葉 7 行 × 16 字 · 青綠烏絲 · 白魚尾',
    columnsPerHalfPage: 7,
    charsPerColumn: 16,
    layout: {
      ...DEFAULT_ANCIENT_LAYOUT,
      paperTheme: 'bamboo_green',
      borderStyle: 'left_right_double',
      fishtailStyle: 'white',
      fontSizeRem: 1.32,
      letterSpacingEm: 0.12,
      colMinWidthPx: 44,
    },
  },
  {
    id: 'dark_scholar',
    label: '墨箋金欄（暗色夜間校勘）',
    desc: '半葉 6 行 × 16 字 · 墨箋暗底 · 金砂界欄',
    columnsPerHalfPage: 6,
    charsPerColumn: 16,
    layout: {
      ...DEFAULT_ANCIENT_LAYOUT,
      paperTheme: 'dark_gold',
      borderStyle: 'double_outer',
      fishtailStyle: 'double',
    },
  },
];

export interface AncientBookSample {
  id: string;
  label: string;
  title: string;
  tangutTitle: string;
  runningTitle: string;
  citation: string;
  presetId: string;
  text: string;
}

export const ANCIENT_BOOK_SAMPLES: AncientBookSample[] = [
  {
    id: 'tangut_tibetan_ms_demo',
    label: '西夏寫本殘卷（殘缺□＋雙行小注＋硃批校記＋夾縫藏語批注）',
    title: '俄藏西夏密教寫本殘卷（含夾縫藏語批注與硃批校記）',
    tangutTitle: '𗢳𗹙𗤶𗖰𗚩',
    runningTitle: '𗢳𗹙殘卷',
    citation: '西夏文寫本語文學排印示範：展示殘缺字框（□）、墨筆／硃筆雙行小注、硃批科判（⟪⟫）、擬補字（〖〗）、衍文刪削（~~）、校記號（①②）與夾縫藏語批注（〔藏：〕／〔藏硃：〕）。',
    presetId: 'khara_khoto',
    text: `# ⟪《𗢳𗗚𗵃𘟙𗗙𗹙𘟩𘒣𗖰𗚩》⟫
𘌽𗍊𗔘𗧓〔藏：འདི་སྐད་བདག་གིས་ཐོས་པ།〕：【如是我聞】𘃞𗿳𗣧𘀺𗏆𘜶𗗚𗵃𘟙𗎭𗅁𗫻，
𘜶𗁡𗳷𗫔𗡞𗍫𘊝𗏁𗰗𘓐，𗅉𗱕𘏞𗢈〔藏硃：བྱང་ཆུབ་སེམས་དཔའ།〕𗓚𗄽𗢈𗫔𗄭。
𗉘𘝨𗦗𘀺𗓽𗵃𘟙①𗶠𗏚𗈪𗢵，𗢳𗺌𗗙𗍺𘐔，𗢳𗗙𘒣𘘥：
「𗯨𗖻〔藏：བཅོམ་ལྡན་འདས།〕！𘓊𗰣𗹙𗒐𗧯𘔼，𗮅𗧸𗼕𗱱𗈪𗉘𘜘？」𘘣
⟪※科判：佛答四殊勝法⟫【硃：此下明四法印總持功德】
𗥃𘋠𗠁𗍳𗹙𗟣，𘎤𗓱𗒐𗧯、𗗈𘆖、𗧘𗖵𗄻𗥤𗌭，
𘟏𗪺𘙌𘜶□□〖𗠁〗𗢼②，𗮅𗼕~~𗣼~~𗣼𘜘，
｛𗱕𘝦𗅋𗏹｝〔藏：འདུ་བྱེད་ཐམས་ཅད་མི་རྟག་པ།〕、｛𗄑𗄑𗄊𘍔｝、｛𗱕𗹙𗧓𗤋｝、｛𗘺𗈞𗴴𗨻｝。
$
𗉘𘝨𗯨𗖻□𗥃𗣃𗹙𘟩𗖰𗚩𘎪，□□□𗓁、𘜶𘋢𗥤𗫔，
𗅉𘓱𗵃𘉋𗴮、𗠝𗏱𗓽、𘀺□□□，□□□□，□□𗡶𗭍。
&⟪〔𗢳𗗚𗵃𘟙𗗙𗹙𘟩𘎪𗖰𗚩〕@𘃪⟫〔藏硃：རྫོགས་སོ།།〕`,
  },
  {
    id: 'dragon_king_demo',
    label: '《佛為海龍王說法印經》（含雙行夾註示範）',
    title: '佛為海龍王說法印經（西夏文豎排校本）',
    tangutTitle: '𗢳𗗚𗵃𘟙𗗙𗹙𘟩𘒣𗖰𗚩',
    runningTitle: '𗵃𘟙𗹙𘟩',
    citation: '底本據 BabelStone / tinbreaker/tangut-text《佛為海龍王說法印經》（T599），附雙行夾註排印示範。',
    presetId: 'khara_khoto',
    text: `# 《𗢳𗗚𗵃𘟙𗗙𗹙𘟩𘒣𗖰𗚩》
𘌽𗍊𗔘𗧓：【如是我聞】𘃞𗿳𗣧𘀺𗏆𘜶𗗚𗵃𘟙𗎭𗅁𗫻，
𘜶𗁡𗳷𗫔𗡞𗍫𘊝𗏁𗰗𘓐，𗅉𗱕𘏞𗢈𗓚𘄽𗢈𗫔𗄭。
𗉘𘝨𗦗𘀺𗓽𗵃𘟙𗶠𗏚𗈪𗢵，𗢳𗺌𗗙𗍺𘐔，𗢳𗗙𘒣𘘥：
「𗯨𗖻！𘓊𗰣𗹙𗒐𗧯𘔼，𗮅𗧸𗼕𗱱𗈪𗉘𘜘？」𘘣
𗢳𗗚𗵃𘟙𗗙𘘥：「𗥃𘋠𗠁𗍳𗹙𗟣，𘎤𗓱𗒐𗧯、𗗈𘆖、𗧘𗖵𗄻𗥤𗌭，
𘟏𗪺𘙌𘜶□□𗢼，𗮅𗼕𗣼𘜘，𘉋𗕑𗥃𗡞𗹙𗔇𗗈𘆖𗣼𘉐𗑠𗈪𗅲𗅋𘁟。」
𗥃𗫂𘓇𘙌𘟂？𘌽𗫂：
｛𗱕𘝦𗅋𗏹｝、｛𗄑𗄑𗄊𘍔｝、｛𗱕𗹙𗧓𗤋｝、｛𗘺𗈞𗴴𗨻｝。【四法印：諸行無常、一切皆苦、諸法無我、寂滅為樂】
$
𗆫𘆖𗦇𗵃𘟙！𘌽𗫂𗥃𘋠𗠁𘍳𗹙𘟂，
𘏞𗢈𗓚𘄽𗢈𘌽𘕾𗅋𗋃𗹙𘄡𘜘，𗉮𘃛𘎳𗤋𘕥，𘜤𗍞𗘺𘕿𗫡，
𘌽𘔼𗍳𘆄𗏹𗆫𘆖𗦇。
𗉘𘝨𗯨𗖻□𗥃𗣃𗹙𘟩𗖰𗚩𘎪，□□□𗓁、𘜶𘋢𗥤𗫔，
𗅉𘓱𗵃𘉋𗴮、𗠝𗏱𗓽、𘀺□□□，□□□□，□□□□，□□𗡶𗭍。
&〔𗢳𗗚𗵃𘟙𗗙𗹙𘟩𘎪𗖰𗚩〕@𘃪`,
  },
  {
    id: 'suijin_demo',
    label: '《新集碎金置掌文》選錄（五字聯句）',
    title: '新集碎金置掌文（選錄排印）',
    tangutTitle: '𗆧𗰖𗵒𗭧𘃎𘐏𘝞',
    runningTitle: '𗵒𗭧',
    citation: '底本據小高裕次、聶鴻音・史金波校本及 tinbreaker/tangut-text 錄文。',
    presetId: 'suijin_couplet',
    text: `# 𗆧𗰖𗵒𗭧𘃎𘐏𘝞𗈪𗺉
𗹦𗼻𗯨𗐯𗂥@𗾔𗼑𗉘𘝨𗜓
𗭼𗤼𗂈𗼛𘚢@𗉅𗎒𗨁𗤢𗖠
𘋠𘔮𗼴𗵆𗩱@𘊡𗑝𘐅𗖵𗣲
𗸴𗧐𗱈𗍍𗵃@𗴲𘞶𗀋𘆽𘍂
𘌞𗫴𘂶𗿼𗗻@𗈋𗓀𘘅𘋇𗵊
𗟱𗫈𘛺𘋐𘃂@𗾓𘆂𗇮𗹑𗑛
𘋔𗪠𘋏𗀎𗂰@𗽷𗱨𘈝𗇡𗈇
𗧣𘌫𗪘𗷝𗦎@𗾥𗨋𗏡𘙇𗄼
&@𗵒𗭧𘁨𗈪𘐳@𘃪`,
  },
  {
    id: 'leilin_demo',
    label: '《類林》卷三〈實信篇〉（宋刻朱絲欄示範）',
    title: '類林卷第三（實信篇第十）',
    tangutTitle: '𗴮𘊳𘕕𗡪𗱊',
    runningTitle: '𗴮𘊳三',
    citation: '底本據俄藏黑水城文獻第 11 冊・向柏霖（Guillaume Jacques）Leilin database。',
    presetId: 'song_red',
    text: `# 〔𗴮𘊳𘕕𗡪𗱊〕
@@〔𘞌𘓟𘄿𗰗〕【實信篇第十】
@𗔬𗩇𗺹@𘅰𗒯@𘅧𗲁@𗪨𘕘@𘃣𗻼
@𗦆𗩇𘓖@𘝻𗎉@𗏆𗷅
𗔬𗩇𗺹𗼻𗹬𗑠𗌹𗭍𗥩𘙇𘃡𗭒𗓓𗗟𘅍【魏文侯期獵於野】
𗼮𘴈𗱢𗆐𗅉𗀚𘓐𘆄𗋚𗗎𘅇𗶷𘉞𘘣𗩇
𗺹𘒣𘓐𗑠𗥩𗷳𘙇𘃡𘓟𘇄𘏚𗰓𗁁𘘣𗼮
𗃡𘐏𗳒𘙇𗶹𗤁𗂧𗤀𘓐𘟂
𘅰𗒯𗑟𘎆𗑠𗠇𗠰𗥩𘃡𗑟𗷝𗆐𘌽𗏣𘅰
𗒯𗠇𗅋𗠰𗠰𗾞𗑟𗆐𗋸𗅉𗦬𗋚𗠰𗤁𗂧
𗤀𘓐𘟂`,
  },
];

export function toChineseFolioNumber(n: number): string {
  if (n <= 0) return String(n);
  const digits = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n < 10) return digits[n];
  if (n === 10) return '十';
  if (n < 20) return `十${digits[n % 10]}`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return `${digits[tens]}十${ones ? digits[ones] : ''}`;
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    if (rem === 0) return `${digits[hundreds]}百`;
    if (rem < 10) return `${digits[hundreds]}百〇${digits[rem]}`;
    return `${digits[hundreds]}百${toChineseFolioNumber(rem)}`;
  }
  return String(n);
}

const PUNCT_ALL_RE = /[，,、；;：:！？!?\u3002。．.「」『』“”‘’'"（）()《》〈〉—…·•]/g;
const PUNCT_TO_PERIOD_RE = /[，,、；;：:！？!?]/g;
const FLOATING_PUNCT_SET = new Set(['，', '。', '、', '；', '：', '！', '？', ',', '.', ';', ':']);
const LACUNA_CHAR_SET = new Set(['□', '▢', '▫']);
const COLLATION_NUM_RE = /^[\u2460-\u2473]$/; // ①..⑳
const CRIT_MARK_SET = new Set(['※', '△', '◎', '●', '○', 'ˇ']);

function isTibetanCodePoint(cp: number): boolean {
  return cp >= 0x0f00 && cp <= 0x0fff;
}

export function hasTibetanChars(text: string): boolean {
  for (const ch of text) {
    if (isTibetanCodePoint(ch.codePointAt(0) || 0)) return true;
  }
  return false;
}

export interface VrainInlineSegment {
  type:
    | 'text'
    | 'lacuna' // □ 殘缺字框
    | 'warichu' // 【雙行夾註】
    | 'warichu_red' // 【硃：雙行硃批】
    | 'vermilion' // ⟪硃批正文⟫
    | 'emend' // 〖校勘擬補字〗
    | 'deletion' // ~~衍文刪削~~
    | 'collation_num' // ①..⑳ 懸浮校記編號
    | 'crit_mark' // ※ △ ◎ ● ○ ˇ 硃筆校記符號
    | 'tibetan_gutter' // 〔藏：...〕 / {bo:...} 夾縫藏語批注（墨筆）
    | 'tibetan_gutter_red' // 〔藏硃：...〕 / {bo-red:...} 夾縫藏語批注（硃筆）
    | 'tibetan_inline' // 正文中直接出現之藏文（自動橫轉保疊字）
    | 'bookline' // 《書名波浪線》
    | 'rectframe' // 〔圓角方框〕
    | 'circleframe' // 〈圓形框〉
    | 'circlenote' // ｛右側圈註｝
    | 'pointnote' // ＜右側點註＞
    | 'linenote' // ［右側線註］
    | 'float_punct'; // 不佔字位標點
  text: string;
}

const VRAIN_TAG_MAP: Record<string, { close: string; type: VrainInlineSegment['type'] }> = {
  '【': { close: '】', type: 'warichu' },
  '⟪': { close: '⟫', type: 'vermilion' },
  '〖': { close: '〗', type: 'emend' },
  '《': { close: '》', type: 'bookline' },
  '〔': { close: '〕', type: 'rectframe' },
  '〈': { close: '〉', type: 'circleframe' },
  '｛': { close: '｝', type: 'circlenote' },
  '＜': { close: '＞', type: 'pointnote' },
  '［': { close: '］', type: 'linenote' },
};

function classifyBracketTag(
  open: string,
  inner: string,
): { type: VrainInlineSegment['type']; text: string } {
  if (open === '【') {
    const redMatch = inner.match(/^(?:硃|朱|紅|红)[:：]\s*(.+)$/);
    if (redMatch) return { type: 'warichu_red', text: redMatch[1] };
    return { type: 'warichu', text: inner };
  }
  if (open === '〔') {
    const boRedMatch = inner.match(/^(?:藏硃|藏朱|藏紅|藏红|硃藏|朱藏)[:：]\s*(.+)$/);
    if (boRedMatch) return { type: 'tibetan_gutter_red', text: boRedMatch[1] };
    const boMatch = inner.match(/^(?:藏|藏批|藏注|藏註|藏語)[:：]\s*(.+)$/);
    if (boMatch) return { type: 'tibetan_gutter', text: boMatch[1] };
    return { type: 'rectframe', text: inner };
  }
  return { type: VRAIN_TAG_MAP[open].type, text: inner };
}

/**
 * Splits a single column's text into structured woodblock/manuscript inline segments:
 * lacuna boxes (`□`), ink & vermilion warichu (`【】` / `【硃：】`), vermilion rubrication (`⟪⟫`),
 * editorial emendations (`〖〗`), scribal deletions (`~~...~~`), floating collation numbers (`①`–`⑳`),
 * text-critical marks (`※△◎●○ˇ`), interlinear gutter Tibetan glosses (`〔藏：...〕` / `{bo:...}`),
 * inline Tibetan script runs, vRain decorative frames/notes, and floating punctuation.
 */
export function parseVrainInlineSegments(
  rawText: string,
  enableVrainMarkup: boolean,
  punctuationMode: AncientBookLayoutConfig['punctuationMode'],
): VrainInlineSegment[] {
  const chars = Array.from(rawText || '');
  const out: VrainInlineSegment[] = [];
  let buf: string[] = [];

  const flushText = () => {
    if (buf.length === 0) return;
    out.push({ type: 'text', text: buf.join('') });
    buf = [];
  };

  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];

    // 1. Lacuna box `□` / `▢` / `▫` (always rendered cleanly even when vRain tags are off)
    if (LACUNA_CHAR_SET.has(ch)) {
      flushText();
      out.push({ type: 'lacuna', text: ch });
      i += 1;
      continue;
    }

    // 2. Circled collation numbers ①..⑳
    if (COLLATION_NUM_RE.test(ch)) {
      flushText();
      out.push({ type: 'collation_num', text: ch });
      i += 1;
      continue;
    }

    // 3. Manuscript deletion `~~...~~`
    if (enableVrainMarkup && ch === '~' && chars[i + 1] === '~') {
      let j = i + 2;
      while (j + 1 < chars.length && !(chars[j] === '~' && chars[j + 1] === '~')) j += 1;
      if (j + 1 < chars.length && j > i + 2) {
        flushText();
        out.push({ type: 'deletion', text: chars.slice(i + 2, j).join('') });
        i = j + 2;
        continue;
      }
    }

    // 4. ASCII shorthand for interlinear Tibetan gloss: `{bo:...}` or `{bo-red:...}`
    if (enableVrainMarkup && ch === '{') {
      const rest = chars.slice(i, i + 9).join('').toLowerCase();
      if (rest.startsWith('{bo-red:') || rest.startsWith('{bo:')) {
        const isRed = rest.startsWith('{bo-red:');
        const prefixLen = isRed ? 8 : 4;
        let j = i + prefixLen;
        while (j < chars.length && chars[j] !== '}') j += 1;
        if (j < chars.length && j > i + prefixLen) {
          flushText();
          out.push({
            type: isRed ? 'tibetan_gutter_red' : 'tibetan_gutter',
            text: chars.slice(i + prefixLen, j).join('').trim(),
          });
          i = j + 1;
          continue;
        }
      }
    }

    // 5. Bracketed vRain / manuscript tags (【】, ⟪⟫, 〖〗, 〔〕, 《》, 〈〉, ｛｝, ＜＞, ［］)
    if (enableVrainMarkup && ch in VRAIN_TAG_MAP) {
      const spec = VRAIN_TAG_MAP[ch];
      let j = i + 1;
      while (j < chars.length && chars[j] !== spec.close) j += 1;
      if (j < chars.length && j > i + 1) {
        flushText();
        const inner = chars.slice(i + 1, j).join('');
        const classified = classifyBracketTag(ch, inner);
        out.push(classified);
        i = j + 1;
        continue;
      }
    }

    // 6. Text-critical vermilion marks (※ △ ◎ ● ○ ˇ)
    if (enableVrainMarkup && CRIT_MARK_SET.has(ch)) {
      flushText();
      out.push({ type: 'crit_mark', text: ch });
      i += 1;
      continue;
    }

    // 7. Raw inline Tibetan Unicode runs (auto-preserve stacked syllables with sideways orientation)
    if (isTibetanCodePoint(ch.codePointAt(0) || 0)) {
      flushText();
      let j = i + 1;
      while (
        j < chars.length &&
        (isTibetanCodePoint(chars[j].codePointAt(0) || 0) || chars[j] === ' ')
      ) {
        j += 1;
      }
      out.push({ type: 'tibetan_inline', text: chars.slice(i, j).join('') });
      i = j;
      continue;
    }

    // 8. Floating non-occupying punctuation
    if (punctuationMode === 'floating' && FLOATING_PUNCT_SET.has(ch)) {
      flushText();
      out.push({ type: 'float_punct', text: ch });
      i += 1;
      continue;
    }

    buf.push(ch);
    i += 1;
  }

  flushText();
  return out;
}

/**
 * Splits a line of text into atomic typographic units (so `【雙行夾註】`, `〔藏：...〕`,
 * `⟪硃批⟫`, `〖補字〗`, `~~衍文~~`, or tagged spans are measured accurately by vertical cell occupancy).
 */
interface AtomicUnit {
  raw: string;
  cells: number;
}

function tokenizeLineToUnits(
  line: string,
  enableVrainMarkup: boolean,
  punctuationMode: AncientBookLayoutConfig['punctuationMode'],
): AtomicUnit[] {
  const chars = Array.from(line);
  const units: AtomicUnit[] = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    // Circled collation number ①..⑳ -> 0 vertical cells (floats at upper-right)
    if (COLLATION_NUM_RE.test(ch)) {
      units.push({ raw: ch, cells: 0 });
      i += 1;
      continue;
    }

    // Deletion `~~...~~`
    if (enableVrainMarkup && ch === '~' && chars[i + 1] === '~') {
      let j = i + 2;
      while (j + 1 < chars.length && !(chars[j] === '~' && chars[j + 1] === '~')) j += 1;
      if (j + 1 < chars.length && j > i + 2) {
        const inner = chars.slice(i + 2, j);
        units.push({ raw: chars.slice(i, j + 2).join(''), cells: Math.max(1, inner.length) });
        i = j + 2;
        continue;
      }
    }

    // Interlinear gutter Tibetan `{bo:...}` / `{bo-red:...}` -> 0 vertical body cells!
    if (enableVrainMarkup && ch === '{') {
      const rest = chars.slice(i, i + 9).join('').toLowerCase();
      if (rest.startsWith('{bo-red:') || rest.startsWith('{bo:')) {
        const prefixLen = rest.startsWith('{bo-red:') ? 8 : 4;
        let j = i + prefixLen;
        while (j < chars.length && chars[j] !== '}') j += 1;
        if (j < chars.length && j > i + prefixLen) {
          units.push({ raw: chars.slice(i, j + 1).join(''), cells: 0 });
          i = j + 1;
          continue;
        }
      }
    }

    if (enableVrainMarkup && ch in VRAIN_TAG_MAP) {
      const spec = VRAIN_TAG_MAP[ch];
      let j = i + 1;
      while (j < chars.length && chars[j] !== spec.close) j += 1;
      if (j < chars.length && j > i + 1) {
        const innerStr = chars.slice(i + 1, j).join('');
        const classified = classifyBracketTag(ch, innerStr);
        const raw = chars.slice(i, j + 1).join('');
        let cells: number;
        if (classified.type === 'tibetan_gutter' || classified.type === 'tibetan_gutter_red') {
          // Interlinear gutter Tibetan gloss sits in the vertical margin between columns (0 body cells!)
          cells = 0;
        } else if (classified.type === 'warichu' || classified.type === 'warichu_red') {
          cells = Math.max(1, Math.ceil(Array.from(classified.text).length / 2));
        } else {
          cells = Math.max(1, Array.from(classified.text).length);
        }
        units.push({ raw, cells });
        i = j + 1;
        continue;
      }
    }

    // Raw inline Tibetan run -> keep syllable cluster intact (~0.55 cell per Tibetan codepoint)
    if (isTibetanCodePoint(ch.codePointAt(0) || 0)) {
      let j = i + 1;
      while (
        j < chars.length &&
        (isTibetanCodePoint(chars[j].codePointAt(0) || 0) || chars[j] === ' ')
      ) {
        j += 1;
      }
      const len = j - i;
      units.push({ raw: chars.slice(i, j).join(''), cells: Math.max(1, Math.ceil(len * 0.45)) });
      i = j;
      continue;
    }

    if (punctuationMode === 'floating' && FLOATING_PUNCT_SET.has(ch)) {
      units.push({ raw: ch, cells: 0 });
      i += 1;
      continue;
    }

    units.push({ raw: ch, cells: 1 });
    i += 1;
  }

  return units;
}

function preprocessPunctuation(
  text: string,
  punctuationMode: AncientBookLayoutConfig['punctuationMode'],
  enableVrainMarkup: boolean,
): string {
  // Replace vRain `@` space marker with ideographic space `　`
  const s = text.replace(/@/g, '\u3000');

  if (punctuationMode === 'keep' || punctuationMode === 'floating') {
    return s;
  }

  // Preserve bracketed tags, Tibetan glosses, and manuscript symbols untouched while normalizing body punctuation
  if (enableVrainMarkup) {
    const transform = (str: string) =>
      punctuationMode === 'strip'
        ? str.replace(PUNCT_ALL_RE, '')
        : str.replace(PUNCT_TO_PERIOD_RE, '。');
    const tokens = tokenizeLineToUnits(s, true, 'keep');
    return tokens
      .map((u) => {
        const first = Array.from(u.raw)[0] || '';
        if (
          first in VRAIN_TAG_MAP ||
          u.raw.startsWith('{bo:') ||
          u.raw.startsWith('{bo-red:') ||
          u.raw.startsWith('~~') ||
          isTibetanCodePoint(first.codePointAt(0) || 0) ||
          LACUNA_CHAR_SET.has(first) ||
          COLLATION_NUM_RE.test(first) ||
          CRIT_MARK_SET.has(first)
        ) {
          return u.raw;
        }
        return transform(u.raw);
      })
      .join('');
  }

  return punctuationMode === 'strip'
    ? s.replace(PUNCT_ALL_RE, '')
    : s.replace(PUNCT_TO_PERIOD_RE, '。');
}

function wrapUnitsIntoColumns(units: AtomicUnit[], maxCells: number): string[] {
  const cols: string[] = [];
  let cur: string[] = [];
  let used = 0;

  for (const u of units) {
    // Allow trailing 0-cell floating punctuation to stay attached to the end of the current column
    if (u.cells === 0) {
      cur.push(u.raw);
      continue;
    }

    // If a single tagged unit (e.g. long warichu) exceeds remaining space and cur is non-empty, wrap first
    if (used + u.cells > maxCells && cur.length > 0) {
      cols.push(cur.join(''));
      cur = [];
      used = 0;
    }

    // If a single warichu/tag itself is longer than maxCells, keep it intact in its own column
    cur.push(u.raw);
    used += u.cells;

    if (used >= maxCells) {
      cols.push(cur.join(''));
      cur = [];
      used = 0;
    }
  }

  if (cur.length > 0) {
    cols.push(cur.join(''));
  }
  return cols;
}

export interface TypesetAncientBookParams {
  id?: string;
  title: string;
  tangutTitle?: string;
  runningTitle?: string;
  citation?: string;
  rawText: string;
  columnsPerHalfPage: number;
  charsPerColumn: number;
  layout: AncientBookLayoutConfig;
}

/**
 * Pure client-side woodblock vertical typesetter (inspired by shanleiguang/vRain).
 * Runs synchronously in < 5ms for real-time interactive layout debugging.
 */
export function typesetAncientBook(params: TypesetAncientBookParams): AncientBookEdition {
  const colsPerHalf = Math.max(2, Math.min(14, Math.round(params.columnsPerHalfPage || 6)));
  const charsPerCol = Math.max(4, Math.min(32, Math.round(params.charsPerColumn || 16)));
  const layout: AncientBookLayoutConfig = { ...DEFAULT_ANCIENT_LAYOUT, ...params.layout };
  const colsPerFolio = colsPerHalf * 2;

  const normalizedRaw = (params.rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const rawLines = normalizedRaw.split('\n');

  interface PendingSlot {
    type: 'column' | 'break_folio' | 'break_half' | 'colophon_end';
    kind?: AncientBookColumn['kind'];
    text?: string;
    section?: string;
  }

  const slots: PendingSlot[] = [];
  let currentSection = params.title?.trim() || '卷第一';
  let flowBuffer: string[] = [];

  const flushFlowBuffer = () => {
    if (flowBuffer.length === 0) return;
    const joined = flowBuffer.join('');
    flowBuffer = [];
    const processed = preprocessPunctuation(joined, layout.punctuationMode, layout.enableVrainMarkup);
    const units = tokenizeLineToUnits(processed, layout.enableVrainMarkup, layout.punctuationMode);
    for (const colText of wrapUnitsIntoColumns(units, charsPerCol)) {
      slots.push({ type: 'column', kind: 'couplet', text: colText, section: currentSection });
    }
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushFlowBuffer();
      continue;
    }

    // Whole-folio break `%` (vRain)
    if (trimmed === '%' || /^---+$/.test(trimmed)) {
      flushFlowBuffer();
      slots.push({ type: 'break_folio' });
      continue;
    }

    // Half-leaf break `$` (vRain)
    if (trimmed === '$') {
      flushFlowBuffer();
      slots.push({ type: 'break_half' });
      continue;
    }

    // Markdown heading -> section title + main_title column
    const hm = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (hm) {
      flushFlowBuffer();
      const titleBody = hm[1].trim();
      currentSection = titleBody.replace(/[〔〕《》〈〉【】]/g, '').slice(0, 28) || currentSection;
      const processed = preprocessPunctuation(titleBody, layout.punctuationMode, layout.enableVrainMarkup);
      const units = tokenizeLineToUnits(processed, layout.enableVrainMarkup, layout.punctuationMode);
      for (const colText of wrapUnitsIntoColumns(units, charsPerCol)) {
        slots.push({ type: 'column', kind: 'main_title', text: colText, section: currentSection });
      }
      continue;
    }

    // End-of-folio colophon `&...` (vRain)
    if (trimmed.startsWith('&')) {
      flushFlowBuffer();
      const body = trimmed.slice(1).trim();
      if (body) {
        const processed = preprocessPunctuation(body, layout.punctuationMode, layout.enableVrainMarkup);
        const units = tokenizeLineToUnits(processed, layout.enableVrainMarkup, layout.punctuationMode);
        const wrapped = wrapUnitsIntoColumns(units, charsPerCol);
        wrapped.forEach((colText, idx) => {
          slots.push({
            type: idx === 0 ? 'colophon_end' : 'column',
            kind: 'colophon',
            text: colText,
            section: currentSection,
          });
        });
      }
      continue;
    }

    if (layout.lineMode === 'flow_wrap') {
      flowBuffer.push(trimmed);
    } else {
      // Preserve each input line as its own column (wrapping only when exceeding charsPerCol)
      const processed = preprocessPunctuation(trimmed, layout.punctuationMode, layout.enableVrainMarkup);
      const units = tokenizeLineToUnits(processed, layout.enableVrainMarkup, layout.punctuationMode);
      for (const colText of wrapUnitsIntoColumns(units, charsPerCol)) {
        slots.push({ type: 'column', kind: 'couplet', text: colText, section: currentSection });
      }
    }
  }
  flushFlowBuffer();

  // Paginate columns into rightHalf (a面) + leftHalf (b面) double-leaf folios
  const folios: AncientBookFolio[] = [];
  let curCols: Array<AncientBookColumn | null> = [];
  let curFolioSection = currentSection;
  let globalColNum = 0;

  const commitFolio = () => {
    if (curCols.length === 0) return;
    const folioNum = folios.length + 1;
    const rightHalf: AncientBookColumn[] = [];
    const leftHalf: AncientBookColumn[] = [];
    for (let i = 0; i < curCols.length; i += 1) {
      const col = curCols[i];
      const safeCol: AncientBookColumn = col || {
        id: `pad-f${folioNum}-${i}`,
        kind: 'preface_line',
        text: '',
        entryKeys: [],
      };
      if (i < colsPerHalf) {
        rightHalf.push(safeCol);
      } else {
        leftHalf.push(safeCol);
      }
    }
    folios.push({
      folioNumber: folioNum,
      folioLabel:
        layout.pageNumberStyle === 'arabic' ? String(folioNum) : toChineseFolioNumber(folioNum),
      section: curFolioSection || '卷第一',
      rightHalf,
      leftHalf,
    });
    curCols = [];
  };

  for (const slot of slots) {
    if (slot.type === 'break_folio') {
      commitFolio();
      continue;
    }

    if (slot.type === 'break_half') {
      if (curCols.length === 0) continue;
      if (curCols.length < colsPerHalf) {
        while (curCols.length < colsPerHalf) curCols.push(null);
      } else {
        commitFolio();
      }
      continue;
    }

    if (slot.type === 'colophon_end') {
      if (curCols.length >= colsPerFolio) {
        commitFolio();
      }
      while (curCols.length < colsPerFolio - 1) {
        curCols.push(null);
      }
    }

    if (curCols.length >= colsPerFolio) {
      commitFolio();
    }

    if (curCols.length === 0 && slot.section) {
      curFolioSection = slot.section;
    }

    globalColNum += 1;
    const folioIdx = folios.length + 1;
    const posInFolio = curCols.length;
    const side = posInFolio < colsPerHalf ? 'a' : 'b';
    const colInHalf = (posInFolio % colsPerHalf) + 1;

    curCols.push({
      id: `custom-c-${globalColNum}`,
      kind: slot.kind || 'couplet',
      text: slot.text || '',
      label: `${folioIdx}${side}·${colInHalf}`,
      folioRef: `第${folioIdx}葉${side === 'a' ? '右半葉' : '左半葉'}第${colInHalf}行`,
      entryKeys: [],
    });
  }

  commitFolio();

  // Always keep at least one blank demo leaf so the preview canvas never collapses
  if (folios.length === 0) {
    folios.push({
      folioNumber: 1,
      folioLabel: layout.pageNumberStyle === 'arabic' ? '1' : '一',
      section: params.title?.trim() || '預覽頁',
      rightHalf: [],
      leftHalf: [],
    });
  }

  const cleanTitle = (params.title || '自訂西夏古籍排印本').trim();
  const runningTitle =
    params.runningTitle !== undefined
      ? params.runningTitle.trim()
      : (params.tangutTitle || cleanTitle).slice(0, 6);

  return {
    id: params.id || `custom-book-${Date.now()}`,
    title: cleanTitle,
    tangutTitle: params.tangutTitle?.trim() || undefined,
    runningTitle: runningTitle || undefined,
    hasCenterSpine: layout.hasCenterSpine,
    subtitle: `自訂古籍豎排 · 半葉 ${colsPerHalf} 行 × 每行 ${charsPerCol} 字 · 共 ${folios.length} 葉 ${globalColNum} 列`,
    sourceDoc: cleanTitle,
    citation:
      params.citation?.trim() ||
      '由 Vyutpatti 古籍豎排印坊（參考 shanleiguang/vRain 刻本版式系統）即時排印生成。',
    isCustom: true,
    rawSourceText: params.rawText,
    layoutConfig: layout,
    columnsPerHalfPage: colsPerHalf,
    charsPerColumn: charsPerCol,
    folios,
    updatedAt: new Date().toISOString(),
  };
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPrintableSegmentsHtml(
  text: string,
  layout: AncientBookLayoutConfig,
): string {
  const segs = parseVrainInlineSegments(text, layout.enableVrainMarkup, layout.punctuationMode);
  return segs
    .map((seg) => {
      if (seg.type === 'lacuna') {
        return `<span class="ab-lacuna" aria-label="殘缺字框"></span>`;
      }
      if (seg.type === 'warichu' || seg.type === 'warichu_red') {
        const arr = Array.from(seg.text);
        const half = Math.ceil(arr.length / 2);
        const rightTrack = arr.slice(0, half).join('');
        const leftTrack = arr.slice(half).join('');
        const redCls = seg.type === 'warichu_red' ? ' ab-vermilion' : '';
        const boCls = hasTibetanChars(seg.text) ? ' ab-tibetan-run' : '';
        return `<span class="ab-warichu${redCls}"><span class="ab-warichu-track${boCls}">${escapeHtml(rightTrack)}</span><span class="ab-warichu-track${boCls}">${escapeHtml(leftTrack)}</span></span>`;
      }
      if (seg.type === 'vermilion') {
        return `<span class="ab-vermilion">${renderPrintableSegmentsHtml(seg.text, layout)}</span>`;
      }
      if (seg.type === 'emend') return `<span class="ab-emend">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'deletion') return `<span class="ab-del">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'collation_num') return `<span class="ab-collation-num">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'crit_mark') return `<span class="ab-crit-mark">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'tibetan_gutter' || seg.type === 'tibetan_gutter_red') {
        const redCls = seg.type === 'tibetan_gutter_red' ? ' ab-vermilion' : '';
        return `<span class="ab-tibetan-anchor"><span class="ab-tibetan-gutter${redCls}" lang="bo">${escapeHtml(seg.text)}</span></span>`;
      }
      if (seg.type === 'tibetan_inline') {
        return `<span class="ab-tibetan-inline" lang="bo">${escapeHtml(seg.text)}</span>`;
      }
      if (seg.type === 'bookline') return `<span class="ab-bookline">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'rectframe') return `<span class="ab-rectframe">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'circleframe') return `<span class="ab-circleframe">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'circlenote') return `<span class="ab-circlenote">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'pointnote') return `<span class="ab-pointnote">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'linenote') return `<span class="ab-linenote">${escapeHtml(seg.text)}</span>`;
      if (seg.type === 'float_punct') return `<span class="ab-float-punct">${escapeHtml(seg.text)}</span>`;
      return escapeHtml(seg.text);
    })
    .join('');
}

/**
 * Generates a standalone print-ready / Save-as-PDF landscape woodblock HTML document
 * using Vyutpatti's local Tangut N4694 & Plangothic webfonts.
 */
export function buildPrintableAncientBookHtml(book: AncientBookEdition): string {
  const layout: AncientBookLayoutConfig = {
    ...DEFAULT_ANCIENT_LAYOUT,
    ...(book.layoutConfig || {}),
  };
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const themeMap: Record<
    AncientBookLayoutConfig['paperTheme'],
    { bg: string; inner: string; ink: string; muted: string; border: string; grid: string; banxin: string; accent: string }
  > = {
    xuan_black: { bg: '#f6efe0', inner: '#faf4e8', ink: '#1d1814', muted: '#6b5d4d', border: '#2c231b', grid: 'rgba(44,35,27,0.34)', banxin: 'rgba(160,134,96,0.08)', accent: '#a82c1d' },
    xuan_red: { bg: '#f8f1e4', inner: '#fcf7ee', ink: '#1e1613', muted: '#8a392b', border: '#a82c1d', grid: 'rgba(168,44,29,0.42)', banxin: 'rgba(168,44,29,0.06)', accent: '#a82c1d' },
    bamboo_green: { bg: '#eef3ea', inner: '#f5f8f2', ink: '#18241d', muted: '#4c6656', border: '#2e5d45', grid: 'rgba(46,93,69,0.36)', banxin: 'rgba(46,93,69,0.07)', accent: '#9f2f1e' },
    dark_gold: { bg: '#171512', inner: '#1d1a16', ink: '#f3ead8', muted: '#a69882', border: '#c7a461', grid: 'rgba(231,201,138,0.28)', banxin: 'rgba(231,201,138,0.06)', accent: '#e07a5f' },
  };
  const pal = themeMap[layout.paperTheme] || themeMap.xuan_black;
  const colsPerHalf = book.columnsPerHalfPage || 6;
  const showBanxin = layout.hasCenterSpine;

  const fishtailSvg = (inv: boolean) => {
    if (layout.fishtailStyle === 'none') return '';
    if (layout.fishtailStyle === 'single' && inv) return '';
    const fill = layout.fishtailStyle === 'white' ? 'none' : pal.border;
    const stroke = layout.fishtailStyle === 'white' ? `stroke="${pal.border}" stroke-width="1.6"` : '';
    return `<svg width="22" height="12" viewBox="0 0 22 12" style="${inv ? 'transform:rotate(180deg);' : ''}"><path d="M1 1 H21 V11 L11 6.5 L1 11 Z" fill="${fill}" ${stroke}/></svg>`;
  };

  const foliosHtml = book.folios
    .map((folio) => {
      const padHalf = (arr: AncientBookColumn[]) => {
        const out: Array<AncientBookColumn | null> = [...arr];
        while (out.length < colsPerHalf) out.push(null);
        return out;
      };
      const renderCol = (c: AncientBookColumn | null) => {
        if (!c || !c.text) return `<div class="col"></div>`;
        const wt = c.kind === 'main_title' || c.kind === 'preface_title' ? 'font-weight:600;' : '';
        return `<div class="col"><div class="vtext" style="${wt}">${renderPrintableSegmentsHtml(c.text, layout)}</div></div>`;
      };
      const leftCols = padHalf(folio.leftHalf || []).map(renderCol).join('');
      const rightCols = padHalf(folio.rightHalf || []).map(renderCol).join('');
      const banxin = showBanxin
        ? `<div class="banxin">
            <div class="bx-group">${fishtailSvg(false)}<div class="bx-title">${escapeHtml(book.runningTitle || '')}</div></div>
            <div class="bx-group"><div class="bx-num">${escapeHtml(folio.folioLabel)}</div>${fishtailSvg(true)}</div>
          </div>`
        : '';
      return `
        <section class="folio-page">
          <div class="folio-outer">
            <div class="folio-inner">
              <div class="half">${leftCols}</div>
              ${banxin}
              <div class="half">${rightCols}</div>
            </div>
          </div>
        </section>`;
    })
    .join('\n');

  const outerBorderCss =
    layout.borderStyle === 'single'
      ? `border: 1.5px solid ${pal.border}; padding: 0;`
      : layout.borderStyle === 'left_right_double'
        ? `border-top: 1.5px solid ${pal.border}; border-bottom: 1.5px solid ${pal.border}; border-left: 3px double ${pal.border}; border-right: 3px double ${pal.border}; padding: 3px;`
        : `border: 2.5px solid ${pal.border}; padding: 4px;`;

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(book.title)}</title>
  <style>
    @font-face { font-family: "TangutN4694"; src: url("${origin}/fonts/Tangut_N4694_V17.woff2") format("woff2"); }
    @font-face { font-family: "VyutpattiCJKExt"; src: url("${origin}/fonts/PlangothicP1-Regular.woff2") format("woff2"); }
    @font-face { font-family: "QomolangmaUme"; src: url("${origin}/fonts/Qomolangma-Betsu.woff2") format("woff2"); }
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; background: ${pal.bg}; color: ${pal.ink}; font-family: "TangutN4694", "VyutpattiCJKExt", "Noto Serif TC", "Songti TC", serif; }
    .folio-page { page-break-after: always; break-after: page; margin-bottom: 24px; }
    .folio-page:last-child { page-break-after: auto; break-after: auto; }
    .folio-outer { background: ${pal.bg}; ${outerBorderCss} }
    .folio-inner {
      background: ${pal.inner};
      border: 1px solid ${pal.border};
      display: grid;
      grid-template-columns: ${showBanxin ? `1fr ${layout.banxinWidthPx}px 1fr` : '1fr 1fr'};
      min-height: 175mm;
    }
    .half { display: flex; flex-direction: row-reverse; align-items: stretch; }
    .col {
      flex: 1 1 0;
      border-left: ${layout.showGridLines ? `1px solid ${pal.grid}` : 'none'};
      padding: ${layout.marginTopPx}px 4px ${layout.marginBottomPx}px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
    }
    .half .col:last-child { border-left: none; }
    .vtext {
      writing-mode: vertical-rl;
      text-orientation: upright;
      font-size: ${layout.fontSizeRem}rem;
      line-height: 1.18;
      letter-spacing: ${layout.letterSpacingEm}em;
      white-space: pre;
    }
    .banxin {
      border-left: 1.5px solid ${pal.border};
      border-right: 1.5px solid ${pal.border};
      background: ${pal.banxin};
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 14px 2px;
    }
    .bx-group { display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .bx-title { writing-mode: vertical-rl; text-orientation: upright; font-size: 1rem; letter-spacing: 0.2em; }
    .bx-num { writing-mode: vertical-rl; text-orientation: upright; font-size: 0.85rem; color: ${pal.muted}; }
    .ab-warichu { display: inline-flex; flex-direction: column; gap: 0.08em; vertical-align: middle; margin: 0.08em 0; }
    .ab-warichu-track { font-size: 0.52em; line-height: 1.05; letter-spacing: 0.04em; color: ${pal.muted}; }
    .ab-vermilion, .ab-vermilion .ab-warichu-track { color: ${pal.accent} !important; }
    .ab-lacuna { display: inline-block; width: 0.88em; height: 0.88em; border: 1.25px dashed ${pal.muted}; border-radius: 1.5px; background: rgba(160,134,96,0.12); vertical-align: middle; margin: 0.06em 0; }
    .ab-emend { border: 1px dotted ${pal.accent}; border-radius: 2px; padding: 1px 0; color: ${pal.muted}; }
    .ab-del { text-decoration: line-through ${pal.accent} 1.4px; opacity: 0.72; }
    .ab-collation-num { display: inline-block; font-size: 0.56em; width: 0; height: 0; overflow: visible; color: ${pal.accent}; transform: translate(0.55em, -0.35em); font-weight: 600; }
    .ab-crit-mark { color: ${pal.accent}; font-weight: 600; }
    .ab-tibetan-anchor { display: inline-block; position: relative; width: 0; height: 0; overflow: visible; vertical-align: top; }
    .ab-tibetan-gutter {
      position: absolute;
      top: 0;
      left: 0.78em;
      writing-mode: vertical-rl;
      text-orientation: sideways;
      font-family: "QomolangmaUme", "Kailasa", "Noto Serif Tibetan", serif;
      font-size: 0.54em;
      line-height: 1.1;
      letter-spacing: 0;
      color: ${pal.muted};
      white-space: nowrap;
      opacity: 0.92;
    }
    .ab-tibetan-inline, .ab-tibetan-run {
      text-orientation: sideways;
      font-family: "QomolangmaUme", "Kailasa", "Noto Serif Tibetan", serif;
      letter-spacing: 0;
    }
    .ab-bookline { text-decoration: underline wavy ${pal.accent}; text-underline-offset: 0.22em; }
    .ab-rectframe { border: 1px solid ${pal.border}; border-radius: 3px; padding: 2px 1px; }
    .ab-circleframe { border: 1px solid ${pal.accent}; border-radius: 999px; padding: 2px 1px; }
    .ab-circlenote { text-emphasis: open circle ${pal.accent}; text-emphasis-position: over right; }
    .ab-pointnote { text-emphasis: filled dot ${pal.accent}; text-emphasis-position: over right; }
    .ab-linenote { border-right: 1.5px solid ${pal.accent}; padding-right: 2px; }
    .ab-float-punct { display: inline-block; font-size: 0.65em; width: 0; height: 0; overflow: visible; color: ${pal.accent}; transform: translate(0.45em, 0.25em); }
    @media print { body { padding: 0; background: #fff; } .folio-page { margin-bottom: 0; } }
  </style>
</head>
<body>
  ${foliosHtml}
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 350); };</script>
</body>
</html>`;
}
