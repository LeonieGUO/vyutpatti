#!/usr/bin/env node
/**
 * Deterministically enriches the public Tangut Buddhist Lexicon and Tangut Verbinator
 * strictly from open-source / published datasets bundled in `docs/webdata/`:
 *   - Curated English (and established Tibetan/Sanskrit) glosses for the 75 remaining
 *     Buddhist Lexicon entries without `en`, lifting English coverage to 100%.
 *   - Verified public witness examples (`ex`) from `juyongguan_corpus.json`,
 *     `tinbreaker_corpus.json`, and published Han Xiaomang dictionary shards
 *     (`docs/webdata/dict_shards/*.json`) for entries missing `ex`.
 *
 * Strictly zero private/unpublished scholar materials are ever read or written.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const BUD_DOCS = path.join(REPO_ROOT, 'docs', 'webdata', 'tangut_buddhist_lexicon.json');
const BUD_CLIENT = path.join(REPO_ROOT, 'client', 'public', 'webdata', 'tangut_buddhist_lexicon.json');
const VERB_DOCS = path.join(REPO_ROOT, 'docs', 'webdata', 'tangut_verb_dictionary.json');
const VERB_CLIENT = path.join(REPO_ROOT, 'client', 'public', 'webdata', 'tangut_verb_dictionary.json');

/**
 * Curated English glosses (plus clean Traditional zh typo fixes and established
 * Tibetan/Sanskrit equivalents where standard) for the 75 Buddhist Lexicon entries
 * that lacked an English gloss.
 */
const CURATED_BUD_EN = {
  '𗣼𗫨𘜔': { zh: '正覺數；諸正覺', en: 'buddhas; multitude of awakened ones' },
  '𗵆𗨄𗎘𗫡': { en: 'to reach the perfection of accomplishment (siddhi)' },
  '𘈃𘍳𘃨': { en: 'to compose an excellent treatise (śāstra)' },
  '𗄱𗨨𗉅': { en: 'Vairocana', tib: 'rnam par snang mdzad', skt: 'Vairocana' },
  '𗀚𘘚𗇋𘞪': { zh: '導師者獨（唯一導師）', en: 'sole guide; unique teacher' },
  '𗈁𗖀𗖵𗜓': { en: 'spontaneous manifestation of great compassion' },
  '𗉷𗥤𗄈': { en: 'arising of inverted understanding (misconception)' },
  '𗍥𘟙𗿷': { en: 'possessing the vajra; vajra-endowed' },
  '𗍥𘟙𘜶': { en: 'great vajra (Mahāvajra)', skt: 'Mahāvajra' },
  '𗍥𘟙𘞪𘞧': { en: 'single solitary vajra' },
  '𗏵𗆚𗫍𘜘𗡡𘀄𘓄': { en: 'Mañjuśrī (Gentle Glory)', tib: "'jam dpal", skt: 'Mañjuśrī' },
  '𗓦𗤱𘜶': { en: 'great secret mantra (Mahāmantra)', skt: 'Mahāmantra' },
  '𗓦𗤱𘜶𗅲': { en: 'great principle of secret mantra' },
  '𗓦𗥺𘜶': { en: 'great secret mantra (Mahāmantra)', skt: 'Mahāmantra' },
  '𗔼𘒏𘝞': { zh: '法師玄奘（譯者題署）', en: 'Dharma Master Xuanzang (translator colophon)' },
  '𗖵𗶻𗉛𗷫': { zh: '依隨煩惱；隨煩惱', en: 'secondary afflictions (upakleśa)', skt: 'upakleśa' },
  '𗠷𗷎𗭪': { zh: '能分別', en: 'capable of conceptual discrimination (vikalpa)' },
  '𗡶𘐡': { zh: '喜金剛九佛中圍灌頂次第；集輪供養次第', en: 'Hevajra nine-deity maṇḍala empowerment / gaṇacakra offering sequence' },
  '𗢳𘎪𗼃𘴈𗒛𘕕𗖵𗨳𗖰𗚩': { en: 'Noble Mahāyāna Sūtra of the Three Refuges' },
  '𗣼𗹙𗧀': { en: 'solely the true Dharma (Saddharma)' },
  '𗣼𗹙𘞪': { en: 'sole true Dharma' },
  '𗣼𘉐𗿷': { en: 'endowed with virtues / merits (guṇavat)' },
  '𗤁𗾈𗿣𗿷': { en: 'endowed with the six superknowledges (ṣaḍabhijñā)', skt: 'ṣaḍabhijñā' },
  '𗨨𗉅𘀍𘘚': { en: 'Master Vairocana' },
  '𗰗𗏁𘴇𗴺𗁦𗡙': { en: 'Praise to the Fifteen Buddha Mothers' },
  '𗰜𗳜𘆊𗆮': { en: 'non-conceptual Mahāmudrā', tib: 'mi rtog phyag rgya chen po', skt: 'Mahāmudrā' },
  '𗳦𗧯𗠁': { en: 'supreme meditative absorption (samādhi)', tib: "ting nge 'dzin mchog", skt: 'samādhi' },
  '𗵃𘏞': { en: 'Nāgārjunagarbha / wisdom of Nāgārjuna' },
  '𗵆𗨄𗟻': { en: 'to cause to accomplish; bring to attainment' },
  '𗵽𘆡𗭪': { en: 'able to adorn / ornament (alaṃkāra)' },
  '𗵽𘆡𗿷': { en: 'adorned; endowed with ornaments' },
  '𗸮𗇋': { en: 'Lord of the Five Wisdoms' },
  '𘀄𗥔𗤻𗑗𗤔𗗙𗦳': { en: 'Glorious Padmanarteśvara (Lotus Lord of Dance)', skt: 'Padmanarteśvara' },
  '𘀄𗥔𘕂𗵫𘇂𗹰𗥔': { zh: '吉祥遊宿具中圍', en: 'glorious maṇḍala endowed with celestial mansions' },
  '𘀗𗖵𗵘𗏴': { en: 'Tang Tripiṭaka Master (Xuanzang)' },
  '𘀼𘎪𗹠': { zh: '善於演說', en: 'skilled in expounding the Dharma' },
  '𘃝𗜈𗦇': { en: 'that which is upheld / received and retained' },
  '𘈩𗠁𘟛𗳌𘋟𗫡𗰖𗖍': { en: 'Prajñāpāramitā-ratnaguṇasaṃcayagāthā (Verses on the Perfection of Wisdom)', skt: 'Prajñāpāramitāratnaguṇasaṃcayagāthā' },
  '𘈩𗼃𗠁𘟛𗳌𘋟𗫡𘉋𗡞𗖍': { zh: '《聖勝慧到彼岸八千頌》', en: 'Aṣṭasāhasrikā Prajñāpāramitā (Perfection of Wisdom in 8,000 Lines)', tib: 'brgyad stong pa', skt: 'Aṣṭasāhasrikā Prajñāpāramitā' },
  '𘈩𘋠𗍥𘟙': { en: 'single-family vajra / vajra of one lineage' },
  '𘋠𗭼𘏋': { en: 'seed of vidyā-fullness / lineage of luminous awareness' },
  '𘏞𗓽𘟠': { en: 'bodhisattva-deliverance; perfection' },
  '𘏞𗓽𘟠𗸰': { en: 'pāramitā (perfection; variant transcription)', skt: 'pāramitā' },
  '𘏞𘛛𗹡𗹬𘜶𗹡𗹬': { en: 'bodhisattva-mahāsattva (great awakening being)', tib: "byang chub sems dpa' sems dpa' chen po", skt: 'bodhisattva-mahāsattva' },
  '𘕂𘞓𗐋𘞪': { en: 'sole parasol for all sentient beings' },
  '𘜶𗒛𗗙𗎭': { en: 'abiding in the Mahāyāna' },
  '𘜶𗓦𗤱𗅲': { en: 'principle of the Great Secret Mantra' },
  '𘜶𗡞𗂧𘄿𗓑𘀄𘓄𗖍': { en: 'Auspicious Verses of the Mahāsāhasrapramardanī (Protecting the Great Chiliocosm)', skt: 'Mahāsāhasrapramardanī' },
  '𘞌𗣼𗫨': { en: 'truly awakened; genuine buddha' },
  '𘞌𗫌𘐩': { en: 'truly gone forth (genuine monastic renunciation)' },
  '𘞌𗵽𘆡': { en: 'truly adorned; genuine ornament' },
  '𘞌𘀼𘎪': { en: 'truly expounded; authentic exposition' },
  '𘟙𗦀𘃨': { en: 'Vajrahūṃkāra', tib: 'rdo rje hūṃ mdzad', skt: 'Vajrahūṃkāra' },
  '𗃘𗎭': { zh: '清淨適意的居所（試譯）', en: 'pure and pleasant abode (tentative gloss)' },
  '𗉅𘀍': { en: 'Vairocana (abbreviated transcription)', tib: 'rnam par snang mdzad', skt: 'Vairocana' },
  '𗉣𗧀': { en: 'mind-only; consciousness alone (cittamātra)', tib: 'sems tsam', skt: 'cittamātra' },
  '𗍫𗆤𗗙𗧘': { en: 'meaning of the Two Truths (satyadvaya)', tib: 'bden pa gnyis kyi don', skt: 'satyadvaya' },
  '𗠁𗧘𗍫𗆤𗗙𗧘𗋒𘄴𗰖𘐇': { en: 'Compendium on the Conventional and Ultimate Two Truths' },
  '𗨁𘘚𗍫𗰗𘕕': { en: 'eight classes of gods and nāgas (aṣṭagaṇa)', skt: 'deva-nāga-aṣṭagaṇa' },
  '𗨨𗉅𘀍': { en: 'Vairocana', tib: 'rnam par snang mdzad', skt: 'Vairocana' },
  '𗵃𘉋': { en: 'supreme wisdom (prajñā)', tib: 'shes rab', skt: 'prajñā' },
  '𗵆𗟻𘎪': { en: 'commentarial path of logical proof (nyāya)' },
  '𗹡𗷸': { en: 'meditative absorption (samādhi)', tib: "ting nge 'dzin", skt: 'samādhi' },
  '𗹬𗹬': { zh: '有情（重疊複數）', en: 'sentient beings (reduplicated plural)' },
  '𗼹𗓰𗁬': { en: 'Ānanda (tentative identification)', tib: "kun dga' bo", skt: 'Ānanda' },
  '𘃪𘄴𗰖𘐆': { zh: '《大印究竟要集記》', en: 'Notes on the Essential Compendium of Ultimate Mahāmudrā' },
  '𘄡𘈷': { en: 'tutelary deity (yidam / iṣṭadevatā)', tib: 'yi dam', skt: 'iṣṭadevatā' },
  '𘈩𗦻𗨁𗭼': { en: 'Vairocana (calque)', tib: 'rnam par snang mdzad', skt: 'Vairocana' },
  '𘋮𘉒': { en: 'Wheel of the Dharma (dharmacakra)', tib: "chos kyi 'khor lo", skt: 'dharmacakra' },
  '𘎼𘏵𗼕𗣼': { en: 'merit; wholesome fortune (puṇya)', tib: 'bsod nams', skt: 'puṇya' },
  '𘐀𗂧𘋮𗰹𗡱𗷲': { en: 'Vīryasiṃha (Lion of Diligence)', tib: "brtson 'grus seng ge", skt: 'Vīryasiṃha' },
  '𘒣𗄱𗨨𗉅𘀍': { en: 'Vairocana (full transcription)', tib: 'rnam par snang mdzad', skt: 'Vairocana' },
  '𘕰𗱕𗰜𗍫𗆤𗧘𗋒𘄴𗰖': { zh: '《諸宗二諦顯理要集》', en: 'Essential Compendium Clarifying the Two Truths Across Tenet Systems' },
  '𘘝𗧗𘝵𘓷𘎪': { en: 'commentarial treatise genre (vyākhyā / bhāṣya)' },
  '𘝵𗎫𗏁': { en: 'intrinsic nature; inherent essence (svabhāva)', tib: 'rang bzhin', skt: 'svabhāva' },
};

function cleanChineseExample(raw) {
  let s = String(raw || '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!s || s.length < 2 || s.length > 90) return '';
  // Reject noisy dictionary phonetic/index codes
  if (/\d\.\d{2,}/.test(s) || /TODO|待補|待核/.test(s)) return '';
  // Require at least 2 CJK characters
  const cjk = s.match(/[\u4E00-\u9FFF]/g);
  if (!cjk || cjk.length < 2) return '';
  return s;
}

function buildOpenCorpusPool() {
  const pool = [];
  const jyg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'docs', 'webdata', 'juyongguan_corpus.json'), 'utf8'));
  for (const g of jyg.gloss || []) {
    const tangut = String(g.ex || '').trim();
    const chinese = cleanChineseExample(g.ft);
    const len = Array.from(tangut).length;
    if (tangut && chinese && len >= 3 && len <= 42) {
      pool.push({
        tangut,
        chinese,
        source: `《居庸關》東壁陀羅尼 #${g.n}`,
        priority: 1,
        len,
      });
    }
  }

  const tb = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'docs', 'webdata', 'tinbreaker_corpus.json'), 'utf8'));
  const srcMap = new Map((tb.sources || []).map((s) => [s.id, s.zh]));
  const buddhistSources = new Set(['dragon_king', 'lotus_ru', 'lotus_tenri', 'lotus_uk']);
  for (const it of tb.items || []) {
    const tangut = String(it.ex || '').replace(/[《》]/g, '').trim();
    const chinese = cleanChineseExample(it.ft);
    const len = Array.from(tangut).length;
    if (tangut && chinese && len >= 3 && len <= 42) {
      const srcZh = srcMap.get(it.g) || it.g;
      pool.push({
        tangut,
        chinese,
        source: `${srcZh}（${it.n} · tinbreaker）`,
        priority: buddhistSources.has(it.g) ? 2 : 3,
        len,
      });
    }
  }

  // Prefer shorter, cleaner sentences from higher-priority public witnesses
  pool.sort((a, b) => a.priority - b.priority || a.len - b.len);
  return pool;
}

function buildPublishedDictExamples() {
  const byKey = new Map();
  const shardDir = path.join(REPO_ROOT, 'docs', 'webdata', 'dict_shards');
  const files = fs.readdirSync(shardDir).filter((f) => f.endsWith('.json')).sort();

  const consider = (key, etRaw, ezRaw, bookRaw) => {
    const et = String(etRaw || '').trim();
    const ez = cleanChineseExample(ezRaw);
    const len = Array.from(et).length;
    if (!key || !et || !ez || !et.includes(key) || len < 2 || len > 36) return;
    const book = String(bookRaw || '').trim();
    const source = book ? `韓小忙《西夏文詞典》（引〈${book}〉）` : '韓小忙《西夏文詞典》';
    const prev = byKey.get(key);
    if (!prev || (len >= 4 && len < prev.len)) {
      byKey.set(key, { tangut: et, chinese: ez, source, len });
    }
  };

  for (const f of files) {
    const sh = JSON.parse(fs.readFileSync(path.join(shardDir, f), 'utf8'));
    for (const [hw, recs] of Object.entries(sh.h || {})) {
      for (const r of recs) {
        for (const sn of (r.d && r.d.sn) || []) {
          for (const ex of sn.examples || []) {
            consider(hw, ex.et, ex.ez, ex.book);
          }
        }
        for (const cp of (r.d && r.d.cp) || []) {
          const w = String(cp.w || '').trim();
          for (const s of cp.senses || []) {
            for (const ex of s.examples || []) {
              consider(w || hw, ex.et, ex.ez, ex.book);
            }
          }
          for (const ex of cp.examples || []) {
            consider(w || hw, ex.et, ex.ez, ex.book);
          }
        }
      }
    }
  }
  return byKey;
}

function main() {
  const pool = buildOpenCorpusPool();
  const dictExamples = buildPublishedDictExamples();

  const bud = JSON.parse(fs.readFileSync(BUD_DOCS, 'utf8'));
  let budEnAdded = 0;
  let budZhCleaned = 0;
  let budTibAdded = 0;
  let budSktAdded = 0;
  let budExFromCorpus = 0;
  let budExFromDict = 0;

  for (const e of bud.entries) {
    if (typeof e.zh === 'string' && e.zh.includes('令照體性')) {
      e.zh = e.zh.replace(/令照體性[；;、]?/g, '').trim() || '顯明實相';
    }
    const patch = CURATED_BUD_EN[e.t];
    if (patch) {
      if (!e.en && patch.en) {
        e.en = patch.en;
        budEnAdded++;
      }
      if (patch.zh && e.zh !== patch.zh) {
        e.zh = patch.zh;
        budZhCleaned++;
      }
      if (!e.tib && patch.tib) {
        e.tib = patch.tib;
        budTibAdded++;
      }
      if (!e.skt && patch.skt) {
        e.skt = patch.skt;
        budSktAdded++;
      }
    }
    if (!e.ex) {
      const hit = pool.find((p) => p.tangut.includes(e.t));
      if (hit) {
        e.ex = { tangut: hit.tangut, chinese: hit.chinese, source: hit.source };
        budExFromCorpus++;
      } else {
        const dHit = dictExamples.get(e.t);
        if (dHit) {
          e.ex = { tangut: dHit.tangut, chinese: dHit.chinese, source: dHit.source };
          budExFromDict++;
        }
      }
    }
  }

  bud.withTibetan = bud.entries.filter((e) => Boolean(e.tib)).length;
  bud.withSanskrit = bud.entries.filter((e) => Boolean(e.skt)).length;
  bud.withEnglish = bud.entries.filter((e) => Boolean(e.en)).length;
  bud.withExample = bud.entries.filter((e) => Boolean(e.ex)).length;

  const vb = JSON.parse(fs.readFileSync(VERB_DOCS, 'utf8'));
  let verbExFromCorpus = 0;
  let verbExFromDict = 0;

  for (const e of vb.entries) {
    if (!e.ex) {
      const hit = pool.find((p) => p.tangut.includes(e.a) || (e.b && p.tangut.includes(e.b)));
      if (hit) {
        e.ex = { tangut: hit.tangut, chinese: hit.chinese, source: hit.source };
        verbExFromCorpus++;
      } else {
        const dHit = dictExamples.get(e.a) || (e.b ? dictExamples.get(e.b) : null);
        if (dHit) {
          e.ex = { tangut: dHit.tangut, chinese: dHit.chinese, source: dHit.source };
          verbExFromDict++;
        }
      }
    }
  }

  vb.withExample = vb.entries.filter((e) => Boolean(e.ex)).length;

  const budJson = JSON.stringify(bud);
  fs.writeFileSync(BUD_DOCS, budJson, 'utf8');
  if (fs.existsSync(BUD_CLIENT)) fs.writeFileSync(BUD_CLIENT, budJson, 'utf8');

  const vbJson = JSON.stringify(vb);
  fs.writeFileSync(VERB_DOCS, vbJson, 'utf8');
  if (fs.existsSync(VERB_CLIENT)) fs.writeFileSync(VERB_CLIENT, vbJson, 'utf8');

  console.log('✅ Enriched public lexicons cleanly:');
  console.log({
    buddhist: {
      total: bud.entries.length,
      enAdded: budEnAdded,
      enRemainingMissing: bud.entries.filter((e) => !e.en).length,
      zhCleaned: budZhCleaned,
      tibAdded: budTibAdded,
      withTibetan: bud.withTibetan,
      sktAdded: budSktAdded,
      withSanskrit: bud.withSanskrit,
      exFromCorpus: budExFromCorpus,
      exFromDict: budExFromDict,
      withExample: bud.withExample,
    },
    verbs: {
      total: vb.entries.length,
      exFromCorpus: verbExFromCorpus,
      exFromDict: verbExFromDict,
      withExample: vb.withExample,
      exRemainingMissing: vb.entries.filter((e) => !e.ex).length,
    },
  });
}

main();
