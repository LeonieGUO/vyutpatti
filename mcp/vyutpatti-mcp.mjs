#!/usr/bin/env node
/**
 * Vyutpatti Read-Only MCP Server (Model Context Protocol, JSON-RPC 2.0 over stdio).
 *
 * Zero external dependencies — requires only Node.js >= 22.13.
 * Operates 100% locally and read-only on Vyutpatti's open philological datasets in `docs/webdata/`.
 *
 * Usage:
 *   node mcp/vyutpatti-mcp.mjs
 *   npm run mcp
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const WEBDATA_DIR = path.join(DOCS_DIR, 'webdata');

const BASE_WEB_URL = 'https://leonieguo.github.io/vyutpatti/';
const REPO_URL = 'https://github.com/LeonieGUO/vyutpatti';
const SOFTWARE_DOI = '10.5281/zenodo.25386035';
const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'];

const cache = new Map();

function readJsonCached(relPath) {
  if (cache.has(relPath)) return cache.get(relPath);
  const full = path.join(WEBDATA_DIR, relPath);
  const raw = relPath.endsWith('.gz')
    ? zlib.gunzipSync(fs.readFileSync(full)).toString('utf8')
    : fs.readFileSync(full, 'utf8');
  const parsed = JSON.parse(raw);
  cache.set(relPath, parsed);
  return parsed;
}

function getStats() {
  return readJsonCached('project_stats.json');
}

function normalizeQuery(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, '')
    .toLowerCase()
    .trim();
}

const CYR_TO_LAT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function normalizeShelfmark(str) {
  let out = '';
  for (const ch of normalizeQuery(str)) {
    out += CYR_TO_LAT[ch] ?? ch;
  }
  return out
    .replace(/\bkh\b/g, 'x')
    .replace(/kh/g, 'x')
    .replace(/[\s._\-–—·/:;,()[\]]+/g, '');
}

function clampLimit(val, fallback = 10, max = 30) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

function slugifyIdPart(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'unknown';
  const cp = s.codePointAt(0);
  if (cp !== undefined && cp >= 0x17000 && cp <= 0x18fff) {
    return Array.from(s)
      .slice(0, 6)
      .map((ch) => 'U+' + (ch.codePointAt(0) || 0).toString(16).toUpperCase())
      .join('_');
  }
  return s.replace(/\s+/g, '-').replace(/[^A-Za-z0-9._+-]/g, '').slice(0, 48) || 'entry';
}

function buildCitation(args) {
  const stats = getStats();
  const kind = String(args?.kind || 'han').trim();
  const headword = String(args?.headword || '').trim();
  const entryId = args?.entryId !== undefined && args?.entryId !== null ? String(args.entryId).trim() : '';
  const page = String(args?.page || '').trim();
  const title = String(args?.title || '').trim();
  const appVersion = stats.appVersion || '1.55.0';
  const accessDate = new Date().toISOString().slice(0, 10);

  const validKinds = new Set(['han', 'li', 'buddhist', 'verb', 'wenhai', 'catalog', 'ancient-book']);
  if (!validKinds.has(kind)) {
    throw new Error(`Invalid citation kind "${kind}". Expected one of: ${Array.from(validKinds).join(', ')}`);
  }

  const idCore = slugifyIdPart(entryId || headword || title);
  const stableId = `vyutpatti:${kind === 'ancient-book' ? 'edition' : kind}:${idCore}`;

  const hashByKind = {
    han: '#lexicon',
    li: '#lexicon',
    buddhist: '#lexicon',
    verb: '#lexicon',
    wenhai: '#lexicon',
    catalog: '#catalog',
    'ancient-book': '#corpus',
  };
  const resourceMeta = {
    han: { en: "Han Xiaomang's Xixiawen Cidian (2021) via Vyutpatti", zh: '韓小忙《西夏文詞典》（2021），引自 Vyutpatti', dsVer: stats.dataVer },
    li: { en: "Li Fanwen's Jianming Xia-Han Zidian (2012) via Vyutpatti", zh: '李範文《簡明夏漢字典》（2012），引自 Vyutpatti', dsVer: stats.dataVer },
    buddhist: { en: 'Vyutpatti Tangut Buddhist Lexicon', zh: 'Vyutpatti《西夏語佛教詞彙庫》', dsVer: stats.versions?.buddhistLexicon || appVersion },
    verb: { en: 'Vyutpatti Tangut Verbinator', zh: 'Vyutpatti《西夏語動詞檢索 Verbinator》', dsVer: stats.versions?.verbDictionary || appVersion },
    wenhai: { en: 'Wenhai (《文海》) Index via Vyutpatti', zh: '《文海》索引，引自 Vyutpatti', dsVer: stats.dataVer },
    catalog: { en: 'Vyutpatti Unified 11-Catalog Tangut Manuscript Search', zh: 'Vyutpatti 存世西夏文獻十一大目錄統合檢索', dsVer: stats.versions?.catalogExtra || appVersion },
    'ancient-book': { en: 'Vyutpatti Vertical Woodblock Digital Editions', zh: 'Vyutpatti 西夏古籍豎排數位整理本', dsVer: appVersion },
  };
  const meta = resourceMeta[kind];
  const label = headword || title || entryId || idCore;
  const pageNote = page ? `, p. ${page}` : '';
  const permalink = `${BASE_WEB_URL}${hashByKind[kind]}`;

  const plainTextEn = `Guo, Xiajie. Vyutpatti (v${appVersion}, dataset ${meta.dsVer}): ${meta.en}, entry "${label}" [${stableId}${pageNote}]. DOI: ${SOFTWARE_DOI}. Available at: ${permalink} (accessed ${accessDate}).`;
  const plainTextZh = `郭夏婕：Vyutpatti（v${appVersion}，數據版本 ${meta.dsVer}），${meta.zh}，詞條／條目「${label}」［${stableId}${page ? `，頁 ${page}` : ''}］，DOI：${SOFTWARE_DOI}，網址：${permalink}（檢索日期：${accessDate}）。`;
  const bibKey = `vyutpatti_${kind}_${idCore.replace(/[^A-Za-z0-9]/g, '_').slice(0, 24)}`;
  const bibtex = [
    `@misc{${bibKey},`,
    `  author = {Guo, Xiajie},`,
    `  title = {{Vyutpatti: ${meta.en} — ${label}}},`,
    `  howpublished = {\\url{${permalink}}},`,
    `  version = {${appVersion}},`,
    `  doi = {${SOFTWARE_DOI}},`,
    `  note = {Stable ID: ${stableId}; dataset ${meta.dsVer}; accessed ${accessDate}}`,
    `}`,
  ].join('\n');

  return { stableId, permalink, doi: SOFTWARE_DOI, appVersion, datasetVersion: meta.dsVer, plainTextEn, plainTextZh, bibtex };
}

function handleOverview() {
  const stats = getStats();
  return {
    name: 'Vyutpatti',
    subtitle: 'Open-Source Digital Philology Workbench for Tangut (Xixia) Studies & Linguistics',
    appVersion: stats.appVersion,
    doi: `https://doi.org/${SOFTWARE_DOI}`,
    webAppUrl: BASE_WEB_URL,
    repositoryUrl: REPO_URL,
    guideUrl: `${BASE_WEB_URL}guide.html`,
    llmsTxtUrl: `${BASE_WEB_URL}llms.txt`,
    counts: stats.counts,
    versions: stats.versions,
    modules: {
      lexicon: `${BASE_WEB_URL}#lexicon`,
      ime: `${BASE_WEB_URL}#ime`,
      converter: `${BASE_WEB_URL}#converter`,
      catalog: `${BASE_WEB_URL}#catalog`,
      corpus: `${BASE_WEB_URL}#corpus`,
      syntax: `${BASE_WEB_URL}#syntax`,
      reader: `${BASE_WEB_URL}#reader`,
    },
    provenancePolicy: 'Distinguishes Verified (human-audited), Scholar-cited (published literature), and Machine (automated draft; must proofread before citing).',
  };
}

function handleLookupLexicon(args) {
  const rawQuery = String(args?.query || '').trim();
  if (!rawQuery) throw new Error('Parameter "query" is required and must be non-empty.');
  const limit = clampLimit(args?.limit, 10, 25);
  const qNorm = normalizeQuery(rawQuery);
  const isTangutQuery = /[\u{17000}-\u{18FFF}]/u.test(rawQuery);

  const han = readJsonCached('han_index.json');
  const chars = readJsonCached('tangut_chars.json');
  const words = readJsonCached('tangut_words.json');

  const hanMatches = [];
  for (const row of han) {
    const [hw, isComp, gxBare, gxTone, ids, fourCorner, strokes, radical, gloss] = row;
    let score = 0;
    if (hw === rawQuery) score = 100;
    else if (isTangutQuery && hw.includes(rawQuery)) score = 75;
    else if (normalizeQuery(gxBare) === qNorm || normalizeQuery(gxTone) === qNorm) score = 85;
    else if (String(ids || '').includes(rawQuery) || String(fourCorner || '').startsWith(rawQuery)) score = 70;
    else if (normalizeQuery(gloss).includes(qNorm)) score = 45;
    if (score > 0) {
      hanMatches.push({
        score,
        headword: hw,
        isCompound: Boolean(isComp),
        gx: gxTone || gxBare,
        ids,
        fourCorner,
        strokes,
        radical,
        gloss,
        citationId: `vyutpatti:han:${slugifyIdPart(hw)}`,
        url: `${BASE_WEB_URL}#lexicon`,
      });
    }
  }
  hanMatches.sort((a, b) => b.score - a.score || a.headword.length - b.headword.length);

  const charMatches = [];
  for (const row of chars) {
    const [ch, lfwId, fourCorner, gx, ghc, rhyme, strokes, en, zh] = row;
    let score = 0;
    if (ch === rawQuery) score = 100;
    else if (lfwId === rawQuery || lfwId === rawQuery.replace(/^L0?8?-?/i, '')) score = 95;
    else if (normalizeQuery(gx) === qNorm || normalizeQuery(ghc) === qNorm) score = 85;
    else if (fourCorner === rawQuery) score = 80;
    else if (normalizeQuery(zh).includes(qNorm) || normalizeQuery(en).includes(qNorm)) score = 50;
    if (score > 0) {
      charMatches.push({
        score,
        char: ch,
        lfwId: `L${lfwId}`,
        fourCorner,
        gx,
        ghc,
        rhyme,
        strokes,
        en,
        zh,
        citationId: `vyutpatti:li:L${lfwId}`,
      });
    }
  }
  charMatches.sort((a, b) => b.score - a.score);

  const wordMatches = [];
  for (const row of words) {
    const [w, gx, ghc, en, zh] = row;
    let score = 0;
    if (w === rawQuery) score = 100;
    else if (isTangutQuery && w.includes(rawQuery)) score = 75;
    else if (normalizeQuery(gx).includes(qNorm) || normalizeQuery(ghc).includes(qNorm)) score = 65;
    else if (normalizeQuery(zh).includes(qNorm) || normalizeQuery(en).includes(qNorm)) score = 50;
    if (score > 0) {
      wordMatches.push({ score, word: w, gx, ghc, en, zh });
    }
  }
  wordMatches.sort((a, b) => b.score - a.score || a.word.length - b.word.length);

  return {
    query: rawQuery,
    hanTotalMatches: hanMatches.length,
    charTotalMatches: charMatches.length,
    wordTotalMatches: wordMatches.length,
    hanEntries: hanMatches.slice(0, limit).map(({ score: _s, ...rest }) => rest),
    characters: charMatches.slice(0, limit).map(({ score: _s, ...rest }) => rest),
    compounds: wordMatches.slice(0, limit).map(({ score: _s, ...rest }) => rest),
    webLink: `${BASE_WEB_URL}#lexicon`,
  };
}

function handleSearchBuddhist(args) {
  const rawQuery = String(args?.query || '').trim();
  const category = String(args?.category || '').trim().toLowerCase();
  const style = String(args?.style || '').trim().toLowerCase();
  const limit = clampLimit(args?.limit, 10, 25);
  const qNorm = normalizeQuery(rawQuery);

  if (!rawQuery && !category && !style) {
    throw new Error('Provide at least one filter: "query", "category", or "style".');
  }

  const data = readJsonCached('tangut_buddhist_lexicon.json');
  const matches = [];
  for (const e of data.entries || []) {
    if (category && String(e.cat || '').toLowerCase() !== category) continue;
    if (style && String(e.st || '').toLowerCase() !== style) continue;

    let score = 10;
    if (rawQuery) {
      const t = String(e.t || '');
      const hay = normalizeQuery([e.zh, e.en, e.tib, e.skt, e.gx, e.ghc, e.lit].filter(Boolean).join(' '));
      if (t === rawQuery) score = 100;
      else if (t.includes(rawQuery)) score = 80;
      else if (normalizeQuery(e.zh) === qNorm || normalizeQuery(e.tib) === qNorm || normalizeQuery(e.skt) === qNorm) score = 90;
      else if (hay.includes(qNorm)) score = 55;
      else continue;
    }

    matches.push({
      score,
      tangut: e.t,
      gx: e.gx,
      ghc: e.ghc,
      chinese: e.zh,
      english: e.en,
      tibetan: e.tib,
      sanskrit: e.skt,
      category: e.cat,
      translationStyle: e.st,
      literal: e.lit,
      sources: e.src,
      status: e.status || 'verified',
      example: e.ex || null,
      citationId: `vyutpatti:buddhist:${slugifyIdPart(e.t)}`,
    });
  }
  matches.sort((a, b) => b.score - a.score);

  return {
    version: data.version,
    totalLexiconEntries: data.totalEntries,
    totalMatches: matches.length,
    categories: data.categories,
    entries: matches.slice(0, limit).map(({ score: _s, ...rest }) => rest),
    webLink: `${BASE_WEB_URL}#lexicon`,
  };
}

function handleSearchVerbs(args) {
  const rawQuery = String(args?.query || '').trim();
  const volitionality = String(args?.volitionality || '').trim().toLowerCase();
  const transitivity = String(args?.transitivity || '').trim().toLowerCase();
  const alternatingOnly = Boolean(args?.alternatingOnly);
  const limit = clampLimit(args?.limit, 10, 25);
  const qNorm = normalizeQuery(rawQuery);

  if (!rawQuery && !volitionality && !transitivity && !alternatingOnly) {
    throw new Error('Provide at least one filter: "query", "volitionality", "transitivity", or "alternatingOnly".');
  }

  const data = readJsonCached('tangut_verb_dictionary.json');
  const matches = [];
  for (const e of data.entries || []) {
    if (volitionality && String(e.vol || '').toLowerCase() !== volitionality) continue;
    if (transitivity && String(e.tr || '').toLowerCase() !== transitivity) continue;
    if (alternatingOnly && !e.b) continue;

    let score = e.curated ? 20 : 10;
    if (rawQuery) {
      const a = String(e.a || '');
      const b = String(e.b || '');
      const hay = normalizeQuery([e.zh, e.en, e.tib, e.gxA, e.ghcA, e.gxB, e.ghcB, e.frame, e.note].filter(Boolean).join(' '));
      if (a === rawQuery || b === rawQuery) score = 100;
      else if (normalizeQuery(e.gxA) === qNorm || normalizeQuery(e.ghcA) === qNorm) score = 85;
      else if (hay.includes(qNorm)) score = e.curated ? 65 : 50;
      else continue;
    }

    matches.push({
      score,
      stemA: e.a,
      stemB: e.b || null,
      gxA: e.gxA,
      ghcA: e.ghcA,
      gxB: e.gxB || null,
      ghcB: e.ghcB || null,
      chinese: e.zh,
      english: e.en,
      volitionality: e.vol,
      transitivity: e.tr,
      stemClass: e.cls || null,
      caseFrame: e.frame || null,
      frameDetail: e.frameDetail || null,
      directionalPrefixes: e.dirs || [],
      negationPrefixes: e.negs || [],
      tibetanParallel: e.tib || null,
      curated: Boolean(e.curated),
      status: e.status || (e.curated ? 'verified' : 'scholar-cited'),
      example: e.ex || null,
      citationId: `vyutpatti:verb:${slugifyIdPart(e.a)}`,
    });
  }
  matches.sort((a, b) => b.score - a.score);

  return {
    version: data.version,
    totalVerbEntries: data.totalEntries,
    totalMatches: matches.length,
    entries: matches.slice(0, limit).map(({ score: _s, ...rest }) => rest),
    webLink: `${BASE_WEB_URL}#lexicon`,
  };
}

function handleSearchCatalogs(args) {
  const rawQuery = String(args?.query || '').trim();
  if (!rawQuery) throw new Error('Parameter "query" is required and must be non-empty.');
  const limit = clampLimit(args?.limit, 12, 30);
  const qNorm = normalizeQuery(rawQuery);
  const qShelf = normalizeShelfmark(rawQuery);

  const cat24 = readJsonCached('tangut_catalog_2024.json');
  const catExtra = readJsonCached('tangut_catalog_extra.json.gz');

  const matches = [];

  for (const row of cat24.entries || []) {
    const [colIdx, secIdx, shelfmark, title, volInfo] = row;
    const shelfNorm = normalizeShelfmark(shelfmark);
    const titleNorm = normalizeQuery(title);
    let score = 0;
    if (qShelf && shelfNorm === qShelf) score = 100;
    else if (qShelf && shelfNorm.includes(qShelf)) score = 80;
    else if (titleNorm.includes(qNorm)) score = 55;
    if (score > 0) {
      matches.push({
        score,
        source: 'Zhang Enfu (2024)',
        collection: cat24.collections?.[colIdx] || '',
        section: cat24.sections?.[secIdx] || '',
        shelfmark,
        title,
        volumeOrPage: volInfo || '',
        citationId: `vyutpatti:catalog:${slugifyIdPart(shelfmark)}`,
      });
    }
  }

  for (const row of catExtra.rows || []) {
    const [sourceKey, colIdx, section, shelfmark, title, tangutTitle, itemNo, _p, refs, note, url] = row;
    const shelfNorm = normalizeShelfmark([shelfmark, itemNo, refs].filter(Boolean).join(' '));
    const textNorm = normalizeQuery([title, tangutTitle, refs, note, section].filter(Boolean).join(' '));
    let score = 0;
    if (qShelf && normalizeShelfmark(shelfmark) === qShelf) score = 100;
    else if (qShelf && shelfNorm.includes(qShelf)) score = 82;
    else if (textNorm.includes(qNorm) || String(tangutTitle || '').includes(rawQuery)) score = 60;
    if (score > 0) {
      matches.push({
        score,
        source: sourceKey,
        collection: catExtra.collections?.[String(colIdx)] || '',
        section: section || '',
        shelfmark: shelfmark || itemNo || '',
        title: title || '',
        tangutTitle: tangutTitle || '',
        crossRefs: refs || '',
        note: note || '',
        externalUrl: url || '',
        citationId: `vyutpatti:catalog:${slugifyIdPart(shelfmark || itemNo || title)}`,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);

  return {
    query: rawQuery,
    normalizedShelfmarkQuery: qShelf,
    totalCatalogEntries: (cat24.entries?.length || 0) + (catExtra.rows?.length || 0),
    totalMatches: matches.length,
    entries: matches.slice(0, limit).map(({ score: _s, ...rest }) => rest),
    webLink: `${BASE_WEB_URL}#catalog`,
  };
}

function handleConvertFont(args) {
  const text = String(args?.text || '');
  const encoding = String(args?.encoding || 'jys').trim().toLowerCase();
  const direction = String(args?.direction || 'to_unicode').trim().toLowerCase();

  if (!text) throw new Error('Parameter "text" is required.');
  if (direction !== 'to_unicode' && direction !== 'from_unicode') {
    throw new Error('Parameter "direction" must be "to_unicode" or "from_unicode".');
  }

  const maps = readJsonCached('font_maps.json');
  const mapByPair = {
    jys: { to_unicode: maps.jysToUni, from_unicode: maps.uniToJys },
    tw_tangut: { to_unicode: maps.twTangutToUni, from_unicode: maps.uniToTwTangut },
    xmxh: { to_unicode: maps.twXmxhToUni, from_unicode: maps.uniToTwXmxh },
    lid: { to_unicode: maps.lidToUni, from_unicode: maps.uniToLid },
  };
  const table = mapByPair[encoding]?.[direction];
  if (!table) {
    throw new Error(`Unsupported encoding "${encoding}". Supported: jys, tw_tangut, xmxh, lid.`);
  }

  let convertedCount = 0;
  let output;

  if (encoding === 'lid' && direction === 'to_unicode') {
    output = text.replace(/\b(?:L08-|L)?0*(\d{1,4})\b/gi, (full, num) => {
      const hit = table[`L08-${num}`] || table[num] || table[`L${num}`];
      if (hit) {
        convertedCount++;
        return hit;
      }
      return full;
    });
  } else {
    const chars = Array.from(text);
    const outParts = [];
    for (const ch of chars) {
      const hit = table[ch];
      if (hit !== undefined) {
        convertedCount++;
        outParts.push(hit);
      } else {
        outParts.push(ch);
      }
    }
    output = outParts.join(encoding === 'lid' && direction === 'from_unicode' ? ' ' : '');
  }

  return {
    version: maps.version,
    encoding,
    direction,
    convertedCount,
    input: text,
    output,
    webLink: `${BASE_WEB_URL}#converter`,
  };
}

const TOOLS = [
  {
    name: 'vyutpatti_overview',
    description: 'Return live dataset counts, versions, Zenodo DOI (10.5281/zenodo.25386035), provenance rules, and direct URLs for all Vyutpatti online Tangut philology modules.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'lookup_tangut_lexicon',
    description: "Search Vyutpatti's Tangut lexicon across Han Xiaomang (25,209), Tangut characters with GX/GHC phonology & English glosses (6,175), and compounds (19,850) by Tangut glyph, Chinese, English, phonology, or LFW/Four-Corner ID.",
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Tangut glyph/word, Chinese gloss, English meaning, GX/GHC reading, Four-Corner code, or Li Fanwen ID.' },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Maximum matches per dictionary section (default 10).' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'search_buddhist_lexicon',
    description: 'Search the Vyutpatti Tangut Buddhist Lexicon (1,937 entries) with Tibetan Wylie and Sanskrit IAST equivalents, categories, Sino-Tibetan translation styles, and attested examples.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Tangut term, Chinese, English, Tibetan Wylie, Sanskrit IAST, or GX/GHC reading.' },
        category: { type: 'string', description: 'Optional category filter: tantra, madhyamaka, pramana, yogacara, vinaya, meditation, terms, texts, common.' },
        style: { type: 'string', description: 'Optional translation style filter, e.g. tibetan-calque or sinitic-loan.' },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Maximum entries to return (default 10).' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'search_tangut_verbs',
    description: 'Search Tangut Verbinator (837 verbs) for Stem A/B alternations, volitionality, transitivity/valency, directional prefixes, case frames, and Tibetan verb parallels.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Tangut verb glyph, Chinese/English gloss, Tibetan parallel, or GX/GHC phonology.' },
        volitionality: { type: 'string', enum: ['autonomous', 'heteronomous', 'both'], description: 'Optional volitionality filter.' },
        transitivity: { type: 'string', enum: ['vt', 'vdt', 'vi', 'vi/vt', 'aux'], description: 'Optional transitivity filter.' },
        alternatingOnly: { type: 'boolean', description: 'If true, return only Stem A/B alternating verb pairs.' },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Maximum entries to return (default 10).' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'search_manuscript_catalogs',
    description: 'Search 28,045 extant Tangut and Khara-Khoto manuscript shelfmarks across 11 international catalogs (Zhang Enfu 2024, Gorbacheva-Kycanov 1963, Grinstead 1971, Nishida 1977, Kycanov 1999, Hui-Duan 2015, BabelStone IOM/BL) with Cyrillic-Latin normalization.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Shelfmark (e.g. Tang. 165, Танг. 2892, Инв. 4160, Or.12380, TK1) or title in Chinese, Tangut, Russian, Japanese, English, Tibetan, or Sanskrit.' },
        limit: { type: 'integer', minimum: 1, maximum: 30, description: 'Maximum catalog records to return (default 12).' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'convert_tangut_font',
    description: 'Losslessly convert text between legacy Tangut encodings (jys/XXZT, tw_tangut, xmxh PUA, lid/L08) and standard Unicode Tangut using Vyutpatti Font Converter V1.5.1 tables.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Input text to convert.' },
        encoding: { type: 'string', enum: ['jys', 'tw_tangut', 'xmxh', 'lid'], description: 'Legacy Tangut encoding.' },
        direction: { type: 'string', enum: ['to_unicode', 'from_unicode'], description: 'Conversion direction (default to_unicode).' },
      },
      required: ['text', 'encoding'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'generate_citation',
    description: 'Generate canonical English, Chinese, and BibTeX scholarly citations with stable Vyutpatti entry IDs (vyutpatti:<kind>:<id>), permalink, and Zenodo DOI.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['han', 'li', 'buddhist', 'verb', 'wenhai', 'catalog', 'ancient-book'], description: 'Vyutpatti resource kind.' },
        headword: { type: 'string', description: 'Tangut headword or shelfmark.' },
        entryId: { type: 'string', description: 'Optional explicit entry ID (e.g. L0001, Tang.2892).' },
        page: { type: 'string', description: 'Optional printed page reference.' },
        title: { type: 'string', description: 'Optional entry or edition title.' },
      },
      required: ['kind'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
];

const RESOURCES = [
  {
    uri: 'vyutpatti://llms.txt',
    name: 'Vyutpatti llms.txt',
    description: 'Curated overview of Vyutpatti modules, data counts, and when to cite Vyutpatti.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'vyutpatti://stats',
    name: 'Vyutpatti Project Stats',
    description: 'Canonical live counts and dataset version hashes from docs/webdata/project_stats.json.',
    mimeType: 'application/json',
  },
  {
    uri: 'vyutpatti://citation-guide',
    name: 'Vyutpatti Data Citation Guide',
    description: 'Stable entry ID specification, provenance tiers, and Zenodo DOI policy (DATA_CITATION.md).',
    mimeType: 'text/markdown',
  },
];

function readResourceByUri(uri) {
  if (uri === 'vyutpatti://llms.txt') {
    return { uri, mimeType: 'text/markdown', text: fs.readFileSync(path.join(DOCS_DIR, 'llms.txt'), 'utf8') };
  }
  if (uri === 'vyutpatti://stats') {
    return { uri, mimeType: 'application/json', text: fs.readFileSync(path.join(WEBDATA_DIR, 'project_stats.json'), 'utf8') };
  }
  if (uri === 'vyutpatti://citation-guide') {
    return { uri, mimeType: 'text/markdown', text: fs.readFileSync(path.join(REPO_ROOT, 'DATA_CITATION.md'), 'utf8') };
  }
  return null;
}

function callTool(name, args) {
  switch (name) {
    case 'vyutpatti_overview': return handleOverview();
    case 'lookup_tangut_lexicon': return handleLookupLexicon(args);
    case 'search_buddhist_lexicon': return handleSearchBuddhist(args);
    case 'search_tangut_verbs': return handleSearchVerbs(args);
    case 'search_manuscript_catalogs': return handleSearchCatalogs(args);
    case 'convert_tangut_font': return handleConvertFont(args);
    case 'generate_citation': return buildCitation(args);
    default: return null;
  }
}

function writeMessage(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function sendResult(id, result) {
  writeMessage({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message) {
  writeMessage({ jsonrpc: '2.0', id, error: { code, message } });
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;

  // Notifications have no id and expect no response.
  if (id === undefined || id === null) return;

  if (method === 'initialize') {
    const requested = params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
      ? requested
      : SUPPORTED_PROTOCOL_VERSIONS[0];
    const stats = getStats();
    sendResult(id, {
      protocolVersion,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
      },
      serverInfo: {
        name: 'vyutpatti-mcp',
        version: stats.appVersion || '1.55.0',
      },
      instructions:
        'Vyutpatti read-only MCP server for Tangut (Xixia) philology. Always preserve provenance tiers (Verified vs Scholar-cited vs Machine) and include stable vyutpatti:<kind>:<id> citations when quoting entries.',
    });
    return;
  }

  if (method === 'ping') {
    sendResult(id, {});
    return;
  }

  if (method === 'tools/list') {
    sendResult(id, { tools: TOOLS });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    try {
      const data = callTool(toolName, toolArgs);
      if (data === null) {
        sendError(id, -32602, `Unknown tool: ${toolName}`);
        return;
      }
      sendResult(id, {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        isError: false,
      });
    } catch (err) {
      sendResult(id, {
        content: [{ type: 'text', text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      });
    }
    return;
  }

  if (method === 'resources/list') {
    sendResult(id, { resources: RESOURCES });
    return;
  }

  if (method === 'resources/read') {
    const uri = params?.uri;
    const item = readResourceByUri(uri);
    if (!item) {
      sendError(id, -32602, `Unknown resource URI: ${uri}`);
      return;
    }
    sendResult(id, { contents: [item] });
    return;
  }

  sendError(id, -32601, `Method not found: ${method}`);
}

// Dual framing parser: supports standard MCP newline-delimited JSON and LSP Content-Length frames.
let buffer = Buffer.alloc(0);

function drainBuffer() {
  while (buffer.length > 0) {
    // Trim leading CR/LF between newline-delimited messages
    let start = 0;
    while (start < buffer.length && (buffer[start] === 0x0a || buffer[start] === 0x0d)) start++;
    if (start > 0) buffer = buffer.subarray(start);
    if (buffer.length === 0) return;

    const headAscii = buffer.subarray(0, Math.min(32, buffer.length)).toString('ascii');
    if (/^content-length:/i.test(headAscii)) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) return;
      const headerText = buffer.subarray(0, headerEnd).toString('ascii');
      const m = /content-length:\s*(\d+)/i.exec(headerText);
      if (!m) {
        buffer = buffer.subarray(headerEnd + 4);
        continue;
      }
      const len = Number(m[1]);
      const bodyStart = headerEnd + 4;
      if (buffer.length < bodyStart + len) return;
      const body = buffer.subarray(bodyStart, bodyStart + len).toString('utf8');
      buffer = buffer.subarray(bodyStart + len);
      try {
        handleMessage(JSON.parse(body));
      } catch (err) {
        sendError(null, -32700, `Parse error: ${err instanceof Error ? err.message : String(err)}`);
      }
      continue;
    }

    const nl = buffer.indexOf(0x0a);
    if (nl === -1) return;
    const line = buffer.subarray(0, nl).toString('utf8').trim();
    buffer = buffer.subarray(nl + 1);
    if (!line) continue;
    try {
      handleMessage(JSON.parse(line));
    } catch (err) {
      sendError(null, -32700, `Parse error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  drainBuffer();
});

process.stdin.on('end', () => {
  if (buffer.length > 0) {
    const rest = buffer.toString('utf8').trim();
    if (rest.startsWith('{')) {
      try {
        handleMessage(JSON.parse(rest));
      } catch {
        // ignore trailing partial frame on EOF
      }
    }
  }
});
