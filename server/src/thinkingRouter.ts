import { getSettings } from './storage.js';
import type { DomainFocus, TutorMode } from './types.js';

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface AdaptiveThinkingDecision {
  thinkingLevel: ThinkingLevel;
  difficulty: 'easy' | 'moderate' | 'hard';
  reason: string;
}

export const PREFERRED_GEMINI_MODEL = 'gemini-4-neon';

/**
 * Gemini 4 models (gemini-4-neon, gemini-4-hydrogen, gemini-4-carbon) do NOT support
 * thinking_level: "minimal" (API returns HTTP 400 INVALID_ARGUMENT).
 * Coerces "minimal" -> "low" automatically on any Gemini 4 model.
 */
export function sanitizeThinkingLevelForModel(
  model: string,
  level: ThinkingLevel,
): ThinkingLevel {
  if (level === 'minimal' && /^gemini-4/i.test(model || '')) {
    return 'low';
  }
  return level;
}

/**
 * Deterministic, zero-token difficulty estimator for Sanskrit, Classical Tibetan,
 * Tangut, and historical-comparative linguistics texts.
 * Picks 'low' | 'medium' | 'high' thinking_level to maximize quality while
 * minimizing billed thinking tokens (crucial after the 90-day $300 free credit).
 */
export function selectAdaptiveThinkingLevel(params: {
  task: 'pdf_translate' | 'text_translate' | 'tutor' | 'kb' | 'literature_review';
  text?: string;
  domain?: DomainFocus;
  tutorMode?: TutorMode;
  requestedLevel?: ThinkingLevel;
  forceManual?: boolean;
}): AdaptiveThinkingDecision {
  const settings = getSettings();
  const adaptiveEnabled = settings.adaptiveThinking !== false && !params.forceManual;
  const ecoMode = settings.ecoTokenMode !== false;

  if (!adaptiveEnabled) {
    const manual = params.requestedLevel || settings.defaultThinkingLevel || 'medium';
    return {
      thinkingLevel: manual,
      difficulty: manual === 'high' ? 'hard' : manual === 'medium' ? 'moderate' : 'easy',
      reason: `手動指定思考深度（${manual}）`,
    };
  }

  // Tutor modes have strong task-specific signal
  if (params.task === 'tutor') {
    if (params.tutorMode === 'quick') {
      return {
        thinkingLevel: 'low',
        difficulty: 'easy',
        reason: '快速解惑模式：採低思考深度以節省 Token',
      };
    }
    if (params.tutorMode === 'gloss') {
      return {
        thinkingLevel: ecoMode ? 'low' : 'medium',
        difficulty: 'moderate',
        reason: '逐詞 Gloss 模式：採精簡思考以壓低 Token 消耗',
      };
    }
    if (params.tutorMode === 'deep_seminar') {
      return {
        thinkingLevel: 'high',
        difficulty: 'hard',
        reason: '深度學術輔導模式：啟用高思考深度',
      };
    }
    if (params.tutorMode === 'etymology' || params.tutorMode === 'sourcing') {
      const score = estimatePhilologicalDifficulty(params.text || '');
      if (score >= 0.55) {
        return {
          thinkingLevel: 'high',
          difficulty: 'hard',
          reason: '古語原典／詞源密集：自動升至高思考深度',
        };
      }
      return {
        thinkingLevel: 'medium',
        difficulty: 'moderate',
        reason: '語文學／溯源分析：採中思考深度',
      };
    }
  }

  if (params.task === 'literature_review' || params.task === 'kb') {
    return {
      thinkingLevel: 'medium',
      difficulty: 'moderate',
      reason: '跨文獻綜述／知識庫綜合：採中思考深度兼顧品質與費用',
    };
  }

  // Translation tasks (PDF or Text)
  const sample = (params.text || '').trim();
  if (!sample) {
    // No text preview available (e.g. image-only PDF slice) — use domain heuristic
    if (params.domain === 'buddhist_philology' || params.domain === 'linguistics') {
      return {
        thinkingLevel: ecoMode ? 'low' : 'medium',
        difficulty: 'moderate',
        reason: ecoMode
          ? 'PDF 翻譯省 Token 預設：採低思考深度'
          : '佛學／語言學 PDF：採中思考深度',
      };
    }
    return {
      thinkingLevel: 'low',
      difficulty: 'easy',
      reason: '一般學術文檔翻譯：採低思考深度省 Token',
    };
  }

  // Detect bibliography / reference list / abbreviation list (always easy -> low!)
  const lines = sample.split('\n').filter((l) => l.trim().length > 0);
  const bibLikeLines = lines.filter((l) =>
    /\b(19\d\d|20[0-2]\d)\b.*\b(pp\.|Press|Verlag|University|Journal|BDRC)\b/i.test(l),
  ).length;
  if (lines.length >= 4 && bibLikeLines / lines.length >= 0.45) {
    return {
      thinkingLevel: 'low',
      difficulty: 'easy',
      reason: '參考書目／條目列表：自動降至低思考深度省 Token',
    };
  }

  const difficultyScore = estimatePhilologicalDifficulty(sample);
  if (difficultyScore >= 0.62) {
    return {
      thinkingLevel: 'high',
      difficulty: 'hard',
      reason: '高密度藏／梵／西夏原典或校勘對勘：自動啟用高思考深度',
    };
  }
  if (difficultyScore >= 0.25) {
    return {
      thinkingLevel: 'medium',
      difficulty: 'moderate',
      reason: '含藏梵西夏術語或語言學擬音：自動採中思考深度',
    };
  }
  return {
    thinkingLevel: 'low',
    difficulty: 'easy',
    reason: '一般現代學術散文：自動採低思考深度以節省 Token',
  };
}

/**
 * Scores text philological translation difficulty in [0, 1] using zero-cost local heuristics.
 */
export function estimatePhilologicalDifficulty(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  const len = Math.max(clean.length, 1);

  // Ancient scripts: Tibetan, Devanagari, Tangut
  const tibetan = (clean.match(/[\u0F00-\u0FFF]/g) || []).length;
  const devanagari = (clean.match(/[\u0900-\u097F]/g) || []).length;
  const tangut = (clean.match(/[\u{17000}-\u{18AFF}]/gu) || []).length;
  const ancientChars = tibetan + devanagari + tangut;
  const ancientRatio = ancientChars / len;

  // Sanskrit IAST diacritics & IPA / historical linguistics markers
  const iastCount = (clean.match(/[āīūṛṝḷṃḥśṣṭḍṇṅñĀĪŪṚṜḶṂḤŚṢṬḌṆṄÑ]/g) || []).length;
  const wylieClusters = (clean.match(/\b(?:bs|br|bg|bd|bm|gz|gn|gt|gs|sp|sk|st|sg|sb|rdz|rgy|sgr|’[a-z])/g) || []).length;
  const apparatusMarkers = (clean.match(/\b(?:fol\.|fols\.|ms\.|mss\.|var\.|em\.|conj\.|cf\.|s\.v\.|BDRC|Skt\.|Tib\.)/gi) || []).length;
  const ipaOrProto = (clean.match(/(?:\*[a-zA-Zəɛɔŋɲʈɖʂʐʑɕʔʁɦ]+|\/[^/\s]{2,14}\/)/g) || []).length;

  let score = 0;
  if (ancientRatio >= 0.22) score += 0.65;
  else if (ancientRatio >= 0.08) score += 0.38;
  else if (ancientChars >= 12) score += 0.2;

  const per1k = (n: number) => (n * 1000) / len;
  if (per1k(iastCount) >= 18) score += 0.28;
  else if (per1k(iastCount) >= 6) score += 0.14;

  if (per1k(wylieClusters) >= 10) score += 0.22;
  else if (per1k(wylieClusters) >= 3) score += 0.1;

  if (per1k(apparatusMarkers) >= 6) score += 0.2;
  else if (per1k(apparatusMarkers) >= 2) score += 0.08;

  if (per1k(ipaOrProto) >= 8) score += 0.25;
  else if (per1k(ipaOrProto) >= 2) score += 0.12;

  return Math.min(1, score);
}
