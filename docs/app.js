/* ============================================================================
   Vyutpatti Online Interactive Suite (Zero-Backend Static Web App)
   - Tangut Lexicon & Compound Lookup (6,175 chars + 19,932 words + KWIC)
   - Online Unicode Tangut IME (Four-Corner, LFW ID, GX2024.11/GHC, CN/EN)
   - Tangut Font Converter V1.5 (JYS, TW Tangut, XMXH, L08 <-> Unicode)
   - Juyongguan Verified Leipzig Corpus (177) & 4-Language Parallel Edition (264)
   ============================================================================ */
(function () {
  'use strict';

  /* @generated-project-stats:start */
  const PROJECT_STATS = {"dataVer":"7785adcfca","counts":{"hanEntries":25209,"radicals":742,"charEntries":6175,"wordEntries":19797,"buddhistEntries":1901,"buddhistWithTibetan":1448,"buddhistWithSanskrit":809,"verbEntries":834,"wenhaiEntries":3070,"catalogBaseEntries":19974,"catalogExtraEntries":8071,"catalogTotalEntries":28045,"juyongguanGlossEntries":177,"juyongguanParallelEntries":264,"tinbreakerEntries":3170,"suijinEntries":116,"leilinEntries":2985,"ezang15Entries":69},"hashes":{"tangut_chars.json":"6be6fb868b","tangut_words.json":"f38e280ccb","han_index.json":"447d9b48b0","tangut_radicals.json":"3901973656","font_maps.json":"b18dde2dc6","juyongguan_corpus.json":"427daf8619","tinbreaker_corpus.json":"62f2175b1c","wenhai_index.json":"bad18d4894","suijin_ancient_book.json":"b991880dbd","leilin_ancient_book.json":"31b21bb2b2","ezang15_ancient_book.json":"d65c49a087","tangut_catalog_2024.json":"a58b20dad8","tangut_catalog_extra.json.gz":"7d29c0b0da","tangut_verb_dictionary.json":"84d0c526dc","tangut_buddhist_lexicon.json":"54a155d143","tangut_buddhist_fewshot_bank.json":"d7c2c59e6c","tangut_philology_ext.json.gz":"ced1fab687","tangut_cangjie.json.gz":"e9e27a65bb","reader_ma_2025.json":"cdcf9bf922","mkpoli/tangut-strokes.json.gz":"9978fe926c","mkpoli/tangut-wenhai.json.gz":"0b770ad386","mkpoli/tangut-rhymes.json.gz":"0fb0c40e31","mkpoli/tangut-gong-rhymes.json":"bf68459786","mkpoli/tangut-chinese-rhymes.json":"43536d7436","mkpoli/tangut-tibetan-rhymes.json":"cc69476975"}};
  const DATA_VER = PROJECT_STATS.dataVer;
  function webdataUrl(relPath) {
    const clean = String(relPath || '').replace(/^\.\//, '').replace(/^\/+/, '').replace(/^webdata\//, '');
    const ver = (PROJECT_STATS.hashes && PROJECT_STATS.hashes[clean]) || DATA_VER;
    return './webdata/' + clean + '?v=' + ver;
  }
  /* @generated-project-stats:end */

  const STATE = {
    view: 'home', // 'home' | 'reader' | 'lexicon' | 'ime' | 'converter' | 'corpus' | 'catalog'
    lexMode: 'general', // 'general' | 'radical' | 'similar' | 'chinese' | 'wenhai'
    lexSection: 'dict', // 'dict' | 'grammar' | 'corpus' | 'all'
    lexFuzzy: true,
    lexTocOpen: true,
    inlineImeOpen: false,
    miniImeMode: 'four_corner',
    miniImePage: 0,
    miniImeCands: [],
    selectedRadicals: [],
    radPosFilter: 'all', // 'all' | '左' | '右' | '上'
    wenhai: {
      subTab: 'lookup', // 'lookup' | 'rhymes'
      rhymeVol: 'level', // 'level' | 'mixed'
      rhymeFilter: '',
      activeSectionId: 'Ping_01',
      unicodeVal: '𗀀',
      lfwVal: '8',
      refVal: 'L56.161',
      multiChars: [],
      selection: null,
      error: '',
      zoomPct: 100,
    },
    corpusTab: 'ancient', // 'ancient' | 'gloss' | 'parallel' | 'tinbreaker'
    tinbreakerSource: 'all',
    tinbreakerTier: 'all', // 'all' | '3' | '2' | '1'
    suijin: {
      bookId: 'suijin', // 'suijin' | 'leilin' | 'ezang15'
      folioIndex: 0,
      paperMode: 'paper', // 'paper' | 'dark'
      viewMode: 'paged', // 'paged' | 'all'
      glossScope: 'folio', // 'folio' | 'all'
      selectedColId: null,
      showRawKeys: new Set(),
    },
    imeMode: 'four_corner', // 'four_corner' | 'xhzd_no' | 'phonetic' | 'chinese' | 'cangjie'
    imeShowKb: true,
    imePage: 0,
    imeCandidates: [],
    imeNearMatch: false,
    imeNextKeys: null,
    catalogSource: 'all',
    catalogCol: -1,
    catalogLimit: 50,
    readerMode: 'vertical', // 'vertical' | 'split' | 'source' | 'translation'
    readerOnlyGloss: false,
    readerOutlineOpen: typeof window !== 'undefined' ? window.innerWidth > 1120 : true,
    readerNotesOpen: typeof window !== 'undefined' ? window.innerWidth > 1120 : true,
    readerActiveNote: null,
    voiceBarOpen: false,
    parallelLangs: { tangut: true, tibetan: true, chinese: true, uyghur: true },
    cache: {
      chars: null,
      charMap: null,
      words: null,
      hanIndex: null,
      hanByHw: null,
      radicals: null,
      shards: new Map(),
      preglossShards: new Map(),
      fontMaps: null,
      cangjie: null,
      corpus: null,
      tinbreaker: null,
      suijin: null,
      ezang15: null,
      catalog: null,
      readerDoc: null,
      wenhai: null,
      philExt: null,
    },
  };

  /* -------------------- Utilities -------------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Escapes a dynamic value for safe single-quoted JS string literals inside HTML attributes. */
  function escJsAttr(s) {
    const jsSafe = String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    return esc(jsSafe);
  }

  function safeHttpUrl(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    try {
      const u = new URL(s);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch {
      // ignore invalid URLs
    }
    return '';
  }

  function sliceChars(s, maxLen, addEllipsis) {
    const arr = Array.from(String(s == null ? '' : s));
    if (arr.length <= maxLen) return arr.join('');
    return arr.slice(0, maxLen).join('') + (addEllipsis ? '…' : '');
  }

  /* -------------------- Tangut 3-Tier Verifiability Classification -------------------- */
  const CORPUS_TIER_META = {
    3: {
      cls: 'tier-3',
      rankZh: '三類語料',
      rankEn: 'Tier 3',
      shortZh: '三類 · 平行文本',
      shortEn: 'Tier 3 · Parallel',
      fullZh: '三類語料 · 平行文本（最高可驗性）',
      fullEn: 'Tier 3 · Parallel Text (Highest Verifiability)',
      tipZh: '具嚴密他語言平行底本（藏/梵/漢佛典對譯、《掌中珠》、多語碑刻等），為詞彙（尤重雙音節詞）與語法考證之首要依據。',
      tipEn: 'Tight cross-linguistic parallel witness (Buddhist translations, Pearl in the Palm, multilingual steles). Highest evidential priority for lexical & grammatical verification.',
    },
    2: {
      cls: 'tier-2',
      rankZh: '二類語料',
      rankEn: 'Tier 2',
      shortZh: '二類 · 近似文本',
      shortEn: 'Tier 2 · Near-Parallel',
      fullZh: '二類語料 · 近似文本（中等可驗性）',
      fullEn: 'Tier 2 · Near-Parallel (Moderate Verifiability)',
      tipZh: '存在漢語近似文本但版本差距較大（如《類林》《孫子》《論語》《孟子》等夏譯漢籍），可作語義參照，不宜單獨作詞彙與語法範疇的根本依據。',
      tipEn: 'Near-parallel Chinese exemplar with substantial recensional divergence (Tangut translations of Chinese classics). Useful semantic reference, not primary bedrock for fine-grained grammar or lexicon.',
    },
    1: {
      cls: 'tier-1',
      rankZh: '一類語料',
      rankEn: 'Tier 1',
      shortZh: '一類 · 無平行文本',
      shortEn: 'Tier 1 · No Parallel',
      fullZh: '一類語料 · 無平行文本（低可驗性／待驗）',
      fullEn: 'Tier 1 · No External Parallel (Low Verifiability)',
      tipZh: '黨項本土創作且無他語言平行文本（詩歌、格言《碎金》、法典《天盛律令》《新法》、本土辭書《文海》及醫方等）；未經三類語料證實的雙音節詞釋義多屬語境推擬，請審慎甄別。',
      tipEn: 'Indigenous Tangut text with no external parallel (odes, proverbs like Suijin, Tiansheng Code, New Laws, Wenhai, medical recipes). Unverified disyllabic glosses may rely on inference; cross-check with Tier 3.',
    },
    mixed: {
      cls: 'tier-mixed',
      rankZh: '跨類綜合',
      rankEn: 'Mixed',
      shortZh: '跨類綜合 · 須辨原典',
      shortEn: 'Mixed · Check Source',
      fullZh: '跨類綜合文獻（請核對原始出處所屬等級）',
      fullEn: 'Mixed Source (Check Primary Text Tier)',
      tipZh: '彙編或二手文獻，請核對各條例句所屬之三／二／一類原典。',
      tipEn: 'Compilation or secondary literature; check the underlying primary text tier.',
    },
  };

  const RE_TIER_3_EXPLICIT = /掌中珠|番漢合時|番汉合时|居庸關|居庸关|juyongguan|造塔功德記|造塔功德记|涼州|凉州|感通塔|護國寺|护国寺|dragon_king|lotus_|ezang15|俄藏\s*15|T\s*599|T\s*262|T\s*220/i;
  const RE_TIER_2 = /類林|类林|leilin|孫子|孙子|sunzi|論語|论语|analects|孟子|mencius|孝經|孝经|孝子傳|孝子传|慈孝傳|慈孝传|三略|六韜|六韬|十二國|十二国|貞觀政要|贞观政要|雜抄|杂抄|太公家教|德行集|蒙求/i;
  const RE_TIER_1 = /天盛|律令|新法|文海|同音|音同|同義|同义|合編|合编|雜字|杂字|名略|碎金|suijin|諺語|谚语|錦合辭|锦合辞|宮廷詩|宫廷诗|月月樂詩|月月乐诗|聿斯歌|聖立義海|圣立义海|醫方|医方|萬病散|万病散|wanbingsan|卦書|卦书|占卜|番姓|契據|契据|戶籍|户籍|官階|官阶|軍抄|军抄|頌詩|颂诗|詩歌|诗歌|格言|人名|地名|植物|藥名|药名/i;
  const RE_TIER_3_BUDDHIST = /佛|般若|法華|法华|華嚴|华严|金剛|金刚|維摩|维摩|涅槃|勝相|胜相|真實名|真实名|大寶積|大宝积|海龍王|海龙王|妙法|吉祥遍至|大乘|菩薩|菩萨|如來|如来|禪|禅|懺|忏|發願|发愿|阿彌陀|阿弥陀|藥師|药师|地藏|楞伽|楞嚴|楞严|圓覺|圆觉|俱舍|唯識|唯识|中觀|中观|因明|心經|心经|千手|大悲|孔雀|佛母|金光明|無量壽|无量寿|觀音|观音|普賢|普贤|文殊|彌勒|弥勒|陀羅尼|陀罗尼|密教|密續|密续|藏傳|藏传|儀軌|仪轨|灌頂|灌顶|戒本|律藏|經|经|續|续|咒|s[uū]tra|tantra|praj[nñ]|lotus|avata|vimalak|mah[aā]|buddhis/i;

  function classifyTangutTier(text, hasParallels) {
    const raw = String(text || '').trim();
    if (!raw) return hasParallels ? 3 : 'mixed';
    if (RE_TIER_3_EXPLICIT.test(raw)) return 3;
    if (RE_TIER_2.test(raw)) return 2;
    if (RE_TIER_1.test(raw)) return 1;
    if (RE_TIER_3_BUDDHIST.test(raw)) return 3;
    if (hasParallels) return 3;
    if (/[詩诗]/.test(raw)) return 1;
    return 'mixed';
  }

  function renderTierBadgeHtml(tier, compact) {
    const m = CORPUS_TIER_META[tier] || CORPUS_TIER_META.mixed;
    const label = compact ? t(m.rankZh, m.rankEn) : t(m.shortZh, m.shortEn);
    const tip = t(m.fullZh + '：' + m.tipZh, m.fullEn + ': ' + m.tipEn);
    return `<span class="tier-badge ${m.cls}" title="${esc(tip)}"><span class="tier-dot"></span>${esc(label)}</span>`;
  }

  function renderTierNoticeBarHtml(tier, sourceLabel) {
    const m = CORPUS_TIER_META[tier] || CORPUS_TIER_META.mixed;
    return `
      <div class="tier-notice-bar ${m.cls}">
        <span class="tier-badge ${m.cls}" style="border:none;background:transparent;padding:0;font-size:12px;"><span class="tier-dot"></span>${esc(t(m.fullZh, m.fullEn))}${sourceLabel ? ' — ' + esc(sourceLabel) : ''}</span>
        <div style="width:100%;font-size:11.5px;color:var(--text-secondary);">${esc(t(m.tipZh, m.tipEn))}</div>
      </div>`;
  }

  /* -------------------- Vyutpatti Lucide SVG Icon Library -------------------- */
  const ICONS = {
    volume: '<svg class="ui-ico ico-vol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>',
    stop: '<svg class="ui-ico ui-ico-sm ico-stop" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="5" y="5" rx="2"/></svg>',
    loader: '<svg class="ui-ico ui-spin ico-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
    alert: '<svg class="ui-ico ui-ico-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
    fileImage: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><circle cx="10" cy="12" r="2"/><path d="m20 17-1.296-1.296a2.41 2.41 0 0 0-3.408 0L9 22"/></svg>',
    image: '<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
    bookOpen: '<svg class="ui-ico ui-ico-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    shapes: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/></svg>',
    checkCircle: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
    scroll: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/></svg>',
    sparkles: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/></svg>',
    listTree: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/></svg>',
    panelClose: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="m16 15-3-3 3-3"/></svg>',
    panelOpen: '<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="m14 9 3 3-3 3"/></svg>',
  };

  /* -------------------- Tangut Speech Synthesizer (Chimera WASM) -------------------- */
  function renderSpeakBtnHtml(text, reading, opts) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return '';
    const compact = opts && opts.compact;
    const label = opts && opts.label != null ? opts.label : t('朗讀', 'Speak');
    const title = t('西夏語擬音物理聲道朗讀（GX202411 / GHC · CHIMERA WASM v2 + 母帶人聲潤飾）', 'Play reconstructed Tangut pronunciation (GX202411 / GHC · CHIMERA WASM v2 + Vocal DSP)');
    return `<button type="button" class="speak-btn${compact ? ' compact' : ''}" data-speak-text="${esc(cleanText)}" data-speak-reading="${esc(reading || '')}" title="${esc(title)}" onclick="window.VyutpattiWeb.speakBtn(this)">${ICONS.volume}${ICONS.loader}${ICONS.stop}${label ? `<span>${esc(label)}</span>` : ''}</button>`;
  }

  function syncSynthBarUi() {
    if (!window.VyutpattiSynth) return;
    const p = window.VyutpattiSynth.getPrefs();
    document.getElementById('syn-sys-gx')?.classList.toggle('is-active', p.system === 'gx202411');
    document.getElementById('syn-sys-ghc')?.classList.toggle('is-active', p.system === 'ghc');
    document.getElementById('syn-v-male')?.classList.toggle('is-active', p.voice === 'male');
    document.getElementById('syn-v-female')?.classList.toggle('is-active', p.voice === 'female');
    document.getElementById('syn-r-slow')?.classList.toggle('is-active', Math.abs(p.rate - 0.72) < 0.05);
    document.getElementById('syn-r-norm')?.classList.toggle('is-active', Math.abs(p.rate - 0.92) < 0.05);
    document.getElementById('syn-r-fast')?.classList.toggle('is-active', Math.abs(p.rate - 1.08) < 0.05);
    const sumEl = document.getElementById('lex-voice-summary');
    if (sumEl) {
      const sys = p.system === 'ghc' ? 'GHC' : 'GX';
      const vZh = p.voice === 'female' ? '女聲' : '男聲';
      const vEn = p.voice === 'female' ? 'F' : 'M';
      sumEl.innerHTML = `<span class="zh-only">朗讀 · ${esc(sys)} ${esc(vZh)}</span><span class="en-only">Audio · ${esc(sys)} ${esc(vEn)}</span>`;
    }
  }

  function initSynthUi() {
    if (!window.VyutpattiSynth) return;
    window.VyutpattiSynth.setDefaultLookup(function (ch) {
      const m = STATE.cache.charMap;
      return m ? m.get(ch) || null : null;
    });
    syncSynthBarUi();
    window.VyutpattiSynth.subscribe(function (st) {
      const toast = document.getElementById('synth-live-toast');
      const titleEl = document.getElementById('synth-live-title');
      const ipaEl = document.getElementById('synth-live-ipa');
      const dotEl = document.getElementById('synth-live-dot');
      if (!toast || !titleEl || !ipaEl) return;
      if (st.status === 'loading') {
        toast.classList.add('is-open');
        if (dotEl) dotEl.innerHTML = ICONS.loader;
        titleEl.textContent = sliceChars(st.text || '', 24, true);
        const stepTag = st.compareTotal ? ` (${(st.compareIndex || 0) + 1}/${st.compareTotal})` : '';
        ipaEl.textContent = st.scholarLabel
          ? `${st.scholarLabel}${stepTag} · ${t('合成中…', 'Synthesizing…')}`
          : t('正在物理聲道合成西夏語擬音…', 'Synthesizing Tangut vocal tract…');
      } else if (st.status === 'playing') {
        toast.classList.add('is-open');
        if (dotEl) dotEl.innerHTML = ICONS.volume;
        titleEl.textContent = sliceChars(st.text || '', 24, true);
        const stepTag = st.compareTotal ? ` (${(st.compareIndex || 0) + 1}/${st.compareTotal})` : '';
        const sysLbl = st.scholarLabel ? `${st.scholarLabel}${stepTag}` : (st.system === 'ghc' ? 'GHC' : 'GX202411');
        ipaEl.textContent = `${st.ipa || ''} · ${sysLbl}`;
      } else if (st.status === 'error') {
        toast.classList.add('is-open');
        if (dotEl) dotEl.innerHTML = ICONS.alert;
        titleEl.textContent = t('無法朗讀此條目', 'Cannot synthesize entry');
        ipaEl.textContent = st.error || '';
        setTimeout(() => { toast.classList.remove('is-open'); }, 3200);
      } else if (st.status === 'idle') {
        toast.classList.remove('is-open');
      }
    });
  }

  async function speakFromButton(btn) {
    if (!window.VyutpattiSynth || !btn) return;
    const text = btn.getAttribute('data-speak-text') || '';
    const reading = btn.getAttribute('data-speak-reading') || '';
    if (!STATE.cache.charMap) {
      await Promise.all([loadChars(), loadPhilologyExt()]);
    }
    try {
      await window.VyutpattiSynth.speak({ text, reading }, { button: btn });
    } catch (err) {
      console.warn('[VyutpattiSynth]', err);
    }
  }

  async function speakScholarCard(btn) {
    if (!window.VyutpattiSynth || !btn) return;
    const char = btn.getAttribute('data-char') || '';
    const reading = btn.getAttribute('data-reading') || '';
    const scholar = btn.getAttribute('data-scholar') || 'gx202411';
    const scholarLabel = btn.getAttribute('data-label') || scholar;
    if (!reading) return;
    try {
      await window.VyutpattiSynth.speakScholar({ char, reading, scholar, scholarLabel }, { button: btn });
    } catch (err) {
      console.warn('[VyutpattiSynth]', err);
    }
  }

  async function speakCompareAll(btn) {
    if (!window.VyutpattiSynth || !btn) return;
    const cardBox = btn.closest('[data-philology-card]');
    if (!cardBox) return;
    const char = btn.getAttribute('data-char') || '';
    const cards = Array.from(cardBox.querySelectorAll('.recon-card[data-reading]'));
    const items = cards
      .map((el) => ({
        scholar: el.getAttribute('data-scholar') || '',
        label: el.getAttribute('data-label') || '',
        reading: el.getAttribute('data-reading') || '',
      }))
      .filter((x) => x.scholar && x.reading);
    if (!items.length) return;
    try {
      await window.VyutpattiSynth.speakCompareSequence(
        { char, items },
        {
          button: btn,
          getCardEl: (sch) => cardBox.querySelector(`.recon-card[data-scholar="${sch}"]`),
        },
      );
    } catch (err) {
      console.warn('[VyutpattiSynth]', err);
    }
  }

  function isTangutChar(ch) {
    if (!ch) return false;
    const cp = ch.codePointAt(0);
    return (cp >= 0x17000 && cp <= 0x187ff) || (cp >= 0x18800 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f);
  }

  function extractTangutChars(str) {
    const out = [];
    const seen = new Set();
    for (const ch of Array.from(str || '')) {
      if (isTangutChar(ch) && !seen.has(ch)) {
        seen.add(ch);
        out.push(ch);
      }
    }
    return out;
  }

  function codePointHex(ch) {
    return 'U+' + ch.codePointAt(0).toString(16).toUpperCase();
  }

  // Traditional -> Simplified Chinese folding map so queries like 種/濾/勝幢/口訣 match Simplified entries seamlessly
  const T2S_TRAD =
    '種濾勝訣峽經論傳譯國語學漢廣書類義聖賢顯觀嚴護寶蓮華禪師門錄鈔韻雜說釋註記對勘標詞彙綴體實與為從來無雙萬龍馬鳥魚獸蟲樹葉穀麥麵飲飯餓飽養飾錢銀銅鐵錦織紅綠藍車輪軍戰劍牆橋樓廟壇燈燒熱溫濕乾陰陽雲霧電風飛頭臉鬚齒腦腸臟腳藥醫殺傷愛懼驚憂樂歡願聽見聞視覽問談講讀寫畫開閉關進還遠邊過運動變滅淨覺諦薩彌詰達賴瑪寧鈴儀軌場懺禮讚頌號稱親眾會團區處內裡後發髮復覆複數質氣聲響時歲載紀當長專單獨純細絲線網結斷絕續總統紀級階層點條節頁冊補歸獻賜賞贈貴賤貧貨買賣貿貸費財賦資敗責罰獄獲獵獅貓豬雞鴨鵝鷹鶴鳳龜齊齋齡黨項回鶻遼滿麗歐亞蘇盧鄭韓張孫陳劉趙楊謝許鄧葉馮蔣顧戴慶歷圖館題證據舉頓漸圓頂業緣識蘊殘誤偽聯係間';
  const T2S_SIMP =
    '种滤胜诀峡经论传译国语学汉广书类义圣贤显观严护宝莲华禅师门录钞韵杂说释注记对勘标词汇缀体实与为从来无双万龙马鸟鱼兽虫树叶谷麦面饮饭饿饱养饰钱银铜铁锦织红绿蓝车轮军战剑墙桥楼庙坛灯烧热温湿干阴阳云雾电风飞头脸须齿脑肠脏脚药医杀伤爱惧惊忧乐欢愿听见闻视览问谈讲读写画开闭关进还远边过运动变灭净觉谛萨弥诘达赖玛宁铃仪轨场忏礼赞颂号称亲众会团区处内里后发发复复复数质气声响时岁载纪当长专单独纯细丝线网结断绝续总统纪级阶层点条节页册补归献赐赏赠贵贱贫货买卖贸贷费财赋资败责罚狱获猎狮猫猪鸡鸭鹅鹰鹤凤龟齐斋龄党项回鹘辽满丽欧亚苏卢郑韩张孙陈刘赵杨谢许邓叶冯蒋顾戴庆历图馆题证据举顿渐圆顶业缘识蕴残误伪联系间';
  const T2S_MAP = new Map();
  {
    const ta = Array.from(T2S_TRAD);
    const sa = Array.from(T2S_SIMP);
    for (let i = 0; i < Math.min(ta.length, sa.length); i++) {
      if (ta[i] !== sa[i]) T2S_MAP.set(ta[i], sa[i]);
    }
  }

  function foldZh(s) {
    let out = '';
    for (const ch of String(s || '').toLowerCase()) {
      out += T2S_MAP.get(ch) || ch;
    }
    return out;
  }

  // Strip diacritics, tone superscripts, and punctuation for fuzzy phonetic lookup
  function normPhon(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[¹²³⁴⁵⁰12345·.\-–—\s\/(),;]/g, '')
      .replace(/ŋ/g, 'ng')
      .replace(/ɲ/g, 'ny')
      .replace(/ɣ/g, 'g')
      .replace(/ʁ/g, 'r')
      .replace(/ə/g, 'e')
      .replace(/ɨ/g, 'i')
      .replace(/ɛ/g, 'e')
      .replace(/ɔ/g, 'o')
      .replace(/ɑ/g, 'a')
      .replace(/ɕ/g, 's')
      .replace(/ʑ/g, 'z')
      .replace(/ʂ/g, 's')
      .replace(/ʐ/g, 'r')
      .replace(/ʔ/g, '')
      .toLowerCase();
  }

  function getLang() {
    return document.documentElement.getAttribute('data-lang') || 'zh';
  }

  function t(zh, en) {
    return getLang() === 'en' ? en : zh;
  }

  function toastCopy(btn, label) {
    if (!btn) return;
    const prev = btn.textContent;
    btn.textContent = label || (getLang() === 'en' ? 'Copied ✓' : '已複製 ✓');
    setTimeout(() => {
      btn.textContent = prev;
    }, 1500);
  }

  function copyText(text, btn) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toastCopy(btn));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      toastCopy(btn);
    }
  }

  /* -------------------- Network Helper (Timeout + Transient Retry) -------------------- */
  async function fetchWithTimeout(url, opts, timeoutMs, retries) {
    const limit = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 25000;
    const maxRetries = typeof retries === 'number' && retries >= 0 ? retries : 1;
    let lastErr;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), limit) : null;
      try {
        const mergedOpts = controller ? Object.assign({}, opts || {}, { signal: controller.signal }) : opts;
        const res = await fetch(url, mergedOpts);
        if (res.ok || (res.status >= 400 && res.status < 500)) {
          return res;
        }
        lastErr = new Error('HTTP ' + res.status);
      } catch (err) {
        lastErr = err;
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
    throw lastErr || new Error('Network request failed: ' + url);
  }

  /* -------------------- Lazy Data Loaders -------------------- */
  async function loadChars() {
    if (STATE.cache.chars) return STATE.cache.chars;
    const res = await fetchWithTimeout(webdataUrl('tangut_chars.json'));
    if (!res.ok) throw new Error('Failed to load tangut_chars.json');
    const raw = await res.json();
    // [ch, lfw, four, gx, ghc, sea, hom, en, cn]
    const map = new Map();
    const list = raw.map((r) => {
      const obj = {
        ch: r[0] || '',
        lfw: r[1] || '',
        four: r[2] || '',
        gx: r[3] || '',
        ghc: r[4] || '',
        sea: r[5] || '',
        hom: r[6] || '',
        en: r[7] || '',
        cn: r[8] || '',
        gxNorm: normPhon(r[3] || ''),
        ghcNorm: normPhon(r[4] || ''),
        enLow: (r[7] || '').toLowerCase(),
        cnLow: foldZh(r[8] || ''),
      };
      map.set(obj.ch, obj);
      return obj;
    });
    STATE.cache.chars = list;
    STATE.cache.charMap = map;
    return list;
  }

  async function loadWords() {
    if (STATE.cache.words) return STATE.cache.words;
    const res = await fetchWithTimeout(webdataUrl('tangut_words.json'));
    if (!res.ok) throw new Error('Failed to load tangut_words.json');
    const raw = await res.json();
    // [word, gx, ghc, en, cn]
    STATE.cache.words = raw.map((r) => ({
      w: r[0] || '',
      gx: r[1] || '',
      ghc: r[2] || '',
      en: r[3] || '',
      cn: r[4] || '',
      gxNorm: normPhon(r[1] || ''),
      ghcNorm: normPhon(r[2] || ''),
      enLow: (r[3] || '').toLowerCase(),
      cnLow: foldZh(r[4] || ''),
    }));
    return STATE.cache.words;
  }

  async function loadFontMaps() {
    if (STATE.cache.fontMaps) return STATE.cache.fontMaps;
    const res = await fetchWithTimeout(webdataUrl('font_maps.json'));
    if (!res.ok) throw new Error('Failed to load font_maps.json');
    STATE.cache.fontMaps = await res.json();
    return STATE.cache.fontMaps;
  }

  async function loadHanIndex() {
    if (STATE.cache.hanIndex) return STATE.cache.hanIndex;
    const res = await fetchWithTimeout(webdataUrl('han_index.json'));
    if (!res.ok) throw new Error('Failed to load han_index.json');
    const raw = await res.json();
    // [hw, type(0=head,1=comp), reading, gong, kls, four, strokes, ctrans, gsum, radical, sid]
    const byHw = new Map();
    const list = raw.map((r) => {
      const obj = {
        hw: r[0] || '',
        isHead: r[1] === 0,
        rd: r[2] || '',
        gx: r[3] || '',
        kls: r[4] || '',
        fc: r[5] || '',
        st: r[6] || '',
        ct: r[7] || '',
        gs: r[8] || '',
        rad: r[9] || '',
        sid: r[10] || '00',
        rdNorm: normPhon(r[2] || ''),
        gxNorm: normPhon(r[3] || ''),
        gsFold: foldZh((r[8] || '') + ' ' + (r[7] || '')),
        klsLow: (r[4] || '').toLowerCase(),
      };
      if (!byHw.has(obj.hw)) byHw.set(obj.hw, obj);
      return obj;
    });
    STATE.cache.hanIndex = list;
    STATE.cache.hanByHw = byHw;
    return list;
  }

  async function loadRadicals() {
    if (STATE.cache.radicals) return STATE.cache.radicals;
    const res = await fetchWithTimeout(webdataUrl('tangut_radicals.json'));
    if (!res.ok) throw new Error('Failed to load tangut_radicals.json');
    // [radChar, total, left, right, top]
    STATE.cache.radicals = await res.json();
    return STATE.cache.radicals;
  }

  async function loadDictShard(sid) {
    if (STATE.cache.shards.has(sid)) return STATE.cache.shards.get(sid);
    const res = await fetchWithTimeout('./webdata/dict_shards/' + sid + '.json?v=' + DATA_VER);
    if (!res.ok) throw new Error('Failed to load dict shard ' + sid);
    const data = await res.json();
    STATE.cache.shards.set(sid, data);
    return data;
  }

  function preglossSid(s) {
    let h = 2166136261;
    for (const ch of String(s || '')) {
      h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
    }
    return (h % 256).toString(16).padStart(2, '0');
  }

  async function loadPreglossShard(sid) {
    if (STATE.cache.preglossShards.has(sid)) return STATE.cache.preglossShards.get(sid);
    const res = await fetchWithTimeout('./webdata/pregloss_shards/' + sid + '.json?v=' + DATA_VER);
    if (!res.ok) return {};
    const data = await res.json();
    STATE.cache.preglossShards.set(sid, data);
    return data;
  }

  function lookupPregloss(et, fallbackGmap) {
    if (!et) return null;
    const sid = preglossSid(et);
    const ps = STATE.cache.preglossShards.get(sid);
    if (ps && ps[et]) return ps[et];
    return fallbackGmap ? fallbackGmap[et] || null : null;
  }

  function collectPrimaryExampleSids(primaryList) {
    const sids = new Set();
    const addEt = (ex) => {
      const et = (ex && (ex.et || ex.tangut) || '').trim();
      if (et) sids.add(preglossSid(et));
    };
    for (const h of primaryList) {
      const shard = STATE.cache.shards.get(h.sid);
      if (!shard) continue;
      for (const rec of shard.h[h.hw] || []) {
        const d = rec.d || {};
        for (const sn of d.sn || []) {
          for (const ex of sn.examples || []) addEt(ex);
        }
        for (const cp of d.cp || []) {
          for (const s of cp.senses || []) {
            for (const ex of s.examples || []) addEt(ex);
          }
          for (const ex of cp.examples || []) addEt(ex);
        }
      }
      for (const li of shard.l[h.hw] || []) {
        for (const ex of li.ex || []) addEt(ex);
      }
    }
    return Array.from(sids);
  }

  function repairSplitBracketGloss(g) {
    if (!g || !Array.isArray(g.t) || !g.t.length) return g;
    const rawGlb = g.t.map((tk) => String(tk[1] == null ? '' : tk[1]));
    const hasSplit = rawGlb.some((v, i) => v === '[' && (rawGlb[i + 1] === ']' || (rawGlb[i + 1] || '').startsWith(']')));
    if (!hasSplit) return g;
    const fixedGlb = [];
    for (let i = 0; i < rawGlb.length; i++) {
      const cur = rawGlb[i];
      const nxt = rawGlb[i + 1];
      if (cur === '[' && nxt === ']') {
        fixedGlb.push('[ ]');
        i += 1;
      } else if (cur === '[' && typeof nxt === 'string' && nxt.startsWith(']') && nxt.length > 1) {
        fixedGlb.push('[ ]');
        rawGlb[i + 1] = nxt.slice(1);
      } else {
        fixedGlb.push(cur);
      }
    }
    const rows = g.t.map((tk, i) => [tk[0], fixedGlb[i] != null ? fixedGlb[i] : (String(tk[0]).includes('□') ? '[ ]' : '—'), tk[2]]);
    while (rows.length > 1 && rows[rows.length - 1][0] === '—' && rows[rows.length - 1][2] === '—' && (rows[rows.length - 1][1] === '—' || rows[rows.length - 1][1] === '')) {
      rows.pop();
    }
    return Object.assign({}, g, { t: rows });
  }

  async function loadCorpus() {
    if (STATE.cache.corpus) return STATE.cache.corpus;
    const res = await fetchWithTimeout(webdataUrl('juyongguan_corpus.json'));
    if (!res.ok) throw new Error('Failed to load juyongguan_corpus.json');
    const data = await res.json();
    if (data && Array.isArray(data.gloss)) {
      data.gloss = data.gloss.map(repairSplitBracketGloss);
    }
    STATE.cache.corpus = data;
    return STATE.cache.corpus;
  }

  async function loadTinbreakerCorpus() {
    if (STATE.cache.tinbreaker) return STATE.cache.tinbreaker;
    const res = await fetchWithTimeout(webdataUrl('tinbreaker_corpus.json'));
    if (!res.ok) throw new Error('Failed to load tinbreaker_corpus.json');
    STATE.cache.tinbreaker = await res.json();
    return STATE.cache.tinbreaker;
  }

  function formatWenhaiLfw(num) {
    return 'L' + String(num).padStart(4, '0');
  }

  function formatWenhaiPage(page) {
    const vol = page[0] === 'M' ? 'M' : 'L';
    const folio = page.slice(1, 3);
    const half = page[4] === '2' ? '2' : '1';
    const letter = half === '1' ? 'A' : 'B';
    return {
      vol: vol,
      folio: folio,
      half: half,
      letter: letter,
      code: vol + folio + letter,
      volZh: vol === 'L' ? '《文海·平聲》' : '《文海·雜類》',
      volEn: vol === 'L' ? 'Wenhai Level Tone' : 'Wenhai Mixed Category',
      sideZh: half === '1' ? '正面 (A)' : '背面 (B)',
      sideEn: half === '1' ? 'Recto (A)' : 'Verso (B)',
    };
  }

  async function loadWenhai() {
    if (STATE.cache.wenhai) return STATE.cache.wenhai;
    const res = await fetchWithTimeout(webdataUrl('wenhai_index.json'));
    if (!res.ok) throw new Error('Failed to load wenhai_index.json');
    const raw = await res.json();
    const byChar = new Map();
    const byLfw = new Map();
    const byRef = new Map();
    const byPage = new Map();
    const bySection = new Map();
    const rhymeMap = new Map();
    const mixedMap = new Map();
    const pageIndexMap = new Map();
    raw.rhymes.forEach((r) => rhymeMap.set(r.id, r));
    raw.mixed.forEach((m) => mixedMap.set(m.id, m));
    raw.pages.forEach((p, idx) => pageIndexMap.set(p, idx));
    const entries = raw.entries.map((row) => {
      const ch = row[0];
      const lfw = row[1];
      const ref = row[2];
      const sectionId = row[3];
      const altRef = row[4] || '';
      const altSectionId = row[5] || '';
      const ucode = (ch.codePointAt(0) || 0).toString(16).toUpperCase();
      const page = ref.slice(0, 5);
      const col = parseInt(ref[5], 10);
      const pos = parseInt(ref[6], 10);
      const entry = {
        char: ch,
        ucode: ucode,
        lfw: lfw,
        lfwFormatted: formatWenhaiLfw(lfw),
        ref: ref,
        page: page,
        col: col,
        pos: pos,
        sectionId: sectionId,
        altRef: altRef,
        altSectionId: altSectionId,
      };
      byChar.set(ch, entry);
      byLfw.set(lfw, entry);
      byRef.set(ref, { entry: entry, ref: ref, page: page, col: col, pos: pos, sectionId: sectionId });
      if (!byPage.has(page)) byPage.set(page, []);
      byPage.get(page).push({ entry: entry, ref: ref, col: col, pos: pos, isAlt: false });
      if (!bySection.has(sectionId)) bySection.set(sectionId, []);
      bySection.get(sectionId).push(entry);
      if (altRef) {
        const altPage = altRef.slice(0, 5);
        const altCol = parseInt(altRef[5], 10);
        const altPos = parseInt(altRef[6], 10);
        const altSec = altSectionId || sectionId;
        byRef.set(altRef, { entry: entry, ref: altRef, page: altPage, col: altCol, pos: altPos, sectionId: altSec });
        if (!byPage.has(altPage)) byPage.set(altPage, []);
        byPage.get(altPage).push({ entry: entry, ref: altRef, col: altCol, pos: altPos, isAlt: true });
      }
      return entry;
    });
    byPage.forEach((arr) => arr.sort((a, b) => a.col - b.col || a.pos - b.pos || a.entry.lfw - b.entry.lfw));
    STATE.cache.wenhai = {
      meta: raw.meta,
      rhymes: raw.rhymes,
      mixed: raw.mixed,
      pages: raw.pages,
      pageIndexMap: pageIndexMap,
      entries: entries,
      byChar: byChar,
      byLfw: byLfw,
      byRef: byRef,
      byPage: byPage,
      bySection: bySection,
      rhymeMap: rhymeMap,
      mixedMap: mixedMap,
    };
    return STATE.cache.wenhai;
  }

  const ANCIENT_BOOK_CATALOG = [
    { id: 'suijin', labelZh: '《碎金》（新集碎金置掌文）(116)', labelEn: 'Suijin · Woodblock (116)', url: webdataUrl('suijin_ancient_book.json') },
    { id: 'leilin', labelZh: '《類林》（卷二至卷十）(2,985)', labelEn: 'Leilin · Woodblock (Vols. 2–10 · 2,985)', url: webdataUrl('leilin_ancient_book.json') },
    { id: 'ezang15', labelZh: '《俄藏15·大般若波羅蜜多經》(69)', labelEn: 'Ezang 15 · Mahāprajñāpāramitā (69)', url: webdataUrl('ezang15_ancient_book.json') },
  ];

  async function loadAncientBook(bookId) {
    const meta = ANCIENT_BOOK_CATALOG.find((b) => b.id === bookId) || ANCIENT_BOOK_CATALOG[0];
    const id = meta.id;
    if (STATE.cache[id]) return STATE.cache[id];
    const res = await fetchWithTimeout(meta.url);
    if (!res.ok) throw new Error('Failed to load ' + meta.url);
    STATE.cache[id] = await res.json();
    return STATE.cache[id];
  }

  // Cyrillic <-> Latin homoglyph + Roman numeral + Traditional/Simplified normalization for Khara-Khoto shelfmarks
  const CYR_MAP = {
    А: 'a', а: 'a', В: 'b', в: 'b', Е: 'e', е: 'e', К: 'k', к: 'k', М: 'm', м: 'm',
    Н: 'h', н: 'h', О: 'o', о: 'o', Р: 'p', р: 'p', С: 'c', с: 'c', Т: 't', т: 't',
    Х: 'x', х: 'x', Ф: 'f', ф: 'f', Д: 'd', д: 'd', И: 'i', и: 'i', Г: 'g', г: 'g',
    '№': 'no.', 'Ⅰ': 'i', 'Ⅱ': 'ii', 'Ⅲ': 'iii', 'Ⅳ': 'iv', 'Ⅴ': 'v',
    'Ⅵ': 'vi', 'Ⅶ': 'vii', 'Ⅷ': 'viii', 'Ⅸ': 'ix', 'Ⅹ': 'x',
  };

  function normCatalog(raw) {
    const s = String(raw || '')
      .replace(/Инв\.?\s*(?:No\.?|№)?/gi, 'inv.no.')
      .replace(/Inv\.?\s*(?:No\.?|№)?/gi, 'inv.no.')
      .replace(/(?:ТАНГ|Танг)\.?\s*/gi, 'tang.')
      .replace(/Tang\.?\s*/gi, 'tang.')
      .replace(/特藏號?\s*/g, 'tang.')
      .replace(/西田(?:錄|录|號|号)?\s*/g, 'nishida ')
      .replace(/Дх/g, 'dx')
      .replace(/ТК/g, 'tk')
      .replace(/ТФ/g, 'tf');
    let out = '';
    for (const ch of s) {
      out += CYR_MAP[ch] || T2S_MAP.get(ch) || ch.toLowerCase();
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function normCallTight(raw) {
    return normCatalog(raw).replace(/inv\.no\./g, 'inv').replace(/[\s.\-_:：/()（）,，;；]/g, '');
  }

  async function fetchGzJson(url) {
    const res = await fetchWithTimeout(url);
    if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + url);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const plain = new Uint8Array(await new Response(stream).arrayBuffer());
      return JSON.parse(new TextDecoder().decode(plain));
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  async function loadCatalog() {
    if (STATE.cache.catalog) return STATE.cache.catalog;
    const [res2024, extra] = await Promise.all([
      fetchWithTimeout(webdataUrl('tangut_catalog_2024.json')),
      fetchGzJson(webdataUrl('tangut_catalog_extra.json.gz')).catch(() => null),
    ]);
    if (!res2024.ok) throw new Error('Failed to load tangut_catalog_2024.json');
    const raw = await res2024.json();
    const cols = (raw.collections || []).slice();
    const zhangColCount = cols.length;
    const secs = (raw.sections || []).slice();
    const colNorms = cols.map(normCatalog);
    const secNorms = secs.map(normCatalog);
    const invConc = (extra && extra.invConcordance) || {};

    // [colIdx, secIdx, call_number, title, volume_page, catalog_page]
    const items = (raw.entries || []).map((r) => {
      const call = r[2] || '';
      const colName = cols[r[0]] || '';
      let xref = '';
      let tTitle = '';
      let extUrl = '';
      let idpUrl = '';
      let eapUrl = '';
      if (colName.includes('俄藏')) {
        const mInv = call.match(/(?:Инв|Inv)\.?\s*(?:No\.?|№)?\s*0*(\d+[A-Za-zа-яА-Я]?)/i);
        if (mInv && invConc[mInv[1]]) {
          const c = invConc[mInv[1]];
          xref = c[0] || '';
          tTitle = c[1] || '';
          extUrl = c[2] || '';
          idpUrl = c[3] || '';
          eapUrl = c[4] || '';
        }
      }
      return {
        src: 'zhang2024',
        ci: r[0],
        colName: colName,
        sec: secs[r[1]] || '',
        call: call,
        title: r[3] || '',
        tTitle: tTitle,
        vpg: r[4] || '',
        cpg: r[5] != null ? String(r[5]) : '',
        xref: xref,
        desc: '',
        extUrl: extUrl,
        idpUrl: idpUrl,
        eapUrl: eapUrl,
        callTight: normCallTight(call),
        blob: normCatalog(call + ' ' + (r[3] || '') + ' ' + tTitle + ' ' + xref) + ' ' + colNorms[r[0]] + ' ' + secNorms[r[1]],
      };
    });

    if (extra && Array.isArray(extra.rows)) {
      const extraCols = extra.collections || [];
      for (const row of extra.rows) {
        const src = row[0] || 'extra';
        const colName = extraCols[row[1]] || '';
        const sec = row[2] || '';
        const call = row[3] || '';
        const title = row[4] || '';
        const tTitle = row[5] || '';
        const vpg = row[6] || '';
        const cpg = row[7] ? String(row[7]) : '';
        const xref = row[8] || '';
        const desc = row[9] || '';
        items.push({
          src: src,
          ci: -1,
          colName: colName,
          sec: sec,
          call: call,
          title: title,
          tTitle: tTitle,
          vpg: vpg,
          cpg: cpg,
          xref: xref,
          desc: desc,
          extUrl: row[10] || '',
          idpUrl: row[11] || '',
          eapUrl: row[12] || '',
          callTight: normCallTight(call),
          blob: normCatalog(call + ' ' + title + ' ' + tTitle + ' ' + xref + ' ' + desc + ' ' + colName + ' ' + sec),
        });
      }
    }

    const srcCounts = {};
    const zhangColCounts = new Array(zhangColCount).fill(0);
    for (const it of items) {
      srcCounts[it.src] = (srcCounts[it.src] || 0) + 1;
      if (it.src === 'zhang2024' && it.ci >= 0) zhangColCounts[it.ci]++;
    }

    STATE.cache.catalog = {
      title: '存世西夏文獻檢索',
      editor: '張恩輔（2024《總目録》）· 戈爾巴切娃／克恰諾夫（1963）· 西田龍雄（1977）· 克恰諾夫（1999）· 惠宏／段玉泉（2015）· 魏安 BabelStone',
      academiaUrl: raw.academiaUrl || '',
      zhangCollections: cols,
      zhangColCounts: zhangColCounts,
      srcCounts: srcCounts,
      items: items,
    };
    return STATE.cache.catalog;
  }

  /* -------------------- View Router & Navigation History (← → / Alt+← / Alt+→) -------------------- */
  const NAV_HISTORY = [];
  let NAV_INDEX = -1;
  let isReplayingNav = false;

  function makeNavSnapshot(view, opts) {
    return {
      view: view,
      tab: (opts && opts.tab) || undefined,
      book: (opts && opts.book) || undefined,
      q: (opts && opts.q) || undefined,
    };
  }

  function sameNavSnapshot(a, b) {
    return Boolean(a && b && a.view === b.view && a.tab === b.tab && a.book === b.book && a.q === b.q);
  }

  function syncNavHistoryButtons() {
    const backBtn = document.getElementById('btn-nav-back');
    const fwdBtn = document.getElementById('btn-nav-forward');
    if (backBtn) backBtn.disabled = NAV_INDEX <= 0;
    if (fwdBtn) fwdBtn.disabled = NAV_INDEX < 0 || NAV_INDEX >= NAV_HISTORY.length - 1;
  }

  function pushNavSnapshot(snap) {
    if (isReplayingNav) return;
    const cur = NAV_HISTORY[NAV_INDEX];
    if (sameNavSnapshot(cur, snap)) {
      syncNavHistoryButtons();
      return;
    }
    NAV_HISTORY.splice(NAV_INDEX + 1);
    NAV_HISTORY.push(snap);
    if (NAV_HISTORY.length > 60) NAV_HISTORY.shift();
    NAV_INDEX = NAV_HISTORY.length - 1;
    syncNavHistoryButtons();
  }

  function replayNavAt(idx) {
    if (idx < 0 || idx >= NAV_HISTORY.length) return;
    NAV_INDEX = idx;
    syncNavHistoryButtons();
    const snap = NAV_HISTORY[idx];
    isReplayingNav = true;
    try {
      showView(snap.view, { tab: snap.tab, book: snap.book, q: snap.q, replaceHash: true });
    } finally {
      isReplayingNav = false;
    }
  }

  function navBack() {
    if (NAV_INDEX > 0) replayNavAt(NAV_INDEX - 1);
  }

  function navForward() {
    if (NAV_INDEX >= 0 && NAV_INDEX < NAV_HISTORY.length - 1) replayNavAt(NAV_INDEX + 1);
  }

  function showView(view, opts) {
    const valid = ['home', 'reader', 'lexicon', 'ime', 'converter', 'corpus', 'collation', 'catalog', 'syntax'];
    if (!valid.includes(view)) view = 'home';
    STATE.view = view;
    document.body.classList.toggle('is-reader-view', view === 'reader');

    valid.forEach((v) => {
      const el = document.getElementById('view-' + v);
      if (el) el.style.display = v === view ? '' : 'none';
      const nav = document.getElementById('nav-' + v);
      if (nav) nav.classList.toggle('active', v === view);
    });

    pushNavSnapshot(makeNavSnapshot(view, opts));

    if (!opts || !opts.skipHash) {
      const qs = [];
      if (opts && opts.tab) qs.push('tab=' + encodeURIComponent(opts.tab));
      if (opts && opts.book) qs.push('book=' + encodeURIComponent(opts.book));
      if (opts && opts.q) qs.push('q=' + encodeURIComponent(opts.q));
      const hash = view === 'home' ? '#top' : '#' + view + (qs.length ? '?' + qs.join('&') : '');
      if (window.location.hash !== hash) {
        if (opts && opts.replaceHash) {
          history.replaceState(null, '', hash);
        } else {
          history.pushState(null, '', hash);
        }
      }
    }

    if (view !== 'home') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    if (view === 'reader') {
      initReader(opts && opts.q);
    } else if (view === 'lexicon') {
      initLexicon(opts && opts.q, opts && opts.tab);
    } else if (view === 'ime') {
      initIme(opts && opts.tab, opts && opts.q);
    } else if (view === 'converter') {
      initConverter(opts && opts.text);
    } else if (view === 'corpus') {
      initCorpus(opts && opts.q, opts && opts.tab, opts && opts.book);
    } else if (view === 'catalog') {
      initCatalog(opts && opts.q);
    } else if (view === 'syntax' && window.VyutpattiUd && typeof window.VyutpattiUd.init === 'function') {
      window.VyutpattiUd.init(opts && opts.q);
    }
  }

  /* -------------------- 1. Tangut Lexicon Lookup (Authentic Vyutpatti Han + Li UI) -------------------- */
  let lexReady = false;
  let lexSearchSeq = 0;

  function updateReadyStatusText() {
    const lexStatus = document.getElementById('lex-status');
    if (lexStatus && lexReady) {
      lexStatus.textContent = t(
        '已就緒：韓小忙 25,209 詞條 · 李範文 4,505 詞條 · 《文海》3,070 條（97 平聲韻＋11 雜類）· 742 部件（純前端按需載入）',
        'Ready: Han Xiaomang 25,209 · Li Fanwen 4,505 · Wenhai 3,070 (97 rhymes + 11 mixed) · 742 radicals (instant sharded lookup)'
      );
    }
    const imeStatus = document.getElementById('ime-status');
    if (imeStatus && imeReady) {
      imeStatus.textContent = t(
        '就緒：輸入四角號碼（1–6 位數，按 a–e 快捷上屏）、夏漢序號、擬音或中英文義；按 [ / ] 翻頁',
        'Ready: Type Four-Corner digits (press a–e to commit), LFW ID, phonetic reading, or meaning; [ / ] to page'
      );
    }
    const convStatus = document.getElementById('conv-status');
    if (convStatus && convReady) {
      convStatus.textContent = t(
        '就緒：支援景永時 (JYS/XXZT)、台灣 tangut、台灣新明細黑 (XMXH)、李範文 L08 與 Unicode 無損互轉',
        'Ready: Lossless conversion across JYS (XXZT), TW tangut, XMXH PUA, Li Fanwen L08 & Unicode Tangut'
      );
    }
    const corpusStatus = document.getElementById('corpus-status');
    if (corpusStatus && corpusReady) {
      corpusStatus.textContent = t(
        '已載入：《居庸關雲台東壁〈造塔功德記〉》177 條人工審定萊比錫語料 · 264 條夏藏漢回鶻四語勘同',
        'Loaded: Juyongguan Cloud Platform East-Wall Inscription · 177 verified Leipzig clauses · 264 4-language parallel units'
      );
    }
  }

  const ALL_LEX_MODES = ['general', 'buddhist', 'verbs', 'draw', 'radical', 'similar', 'chinese', 'wenhai', 'chains', 'chart'];
  const SELF_CONTAINED_MODES = ['buddhist', 'verbs', 'wenhai', 'draw', 'chains', 'chart'];

  /* --- Shared Recent Lookups (localStorage, max 8 per bucket) --- */
  function loadRecent(bucket) {
    try {
      const raw = window.localStorage.getItem('vyutpatti_recent_lookups_' + bucket);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x.trim()).slice(0, 8) : [];
    } catch (_) {
      return [];
    }
  }
  const recentDebounceTimers = {};
  function pushRecentDebounced(bucket, q, onDone) {
    if (recentDebounceTimers[bucket]) clearTimeout(recentDebounceTimers[bucket]);
    const s = String(q || '').trim();
    if (!s) return;
    recentDebounceTimers[bucket] = setTimeout(() => {
      pushRecent(bucket, s);
      if (onDone) onDone();
    }, 800);
  }
  function pushRecent(bucket, q) {
    const s = String(q || '').trim();
    if (!s) return loadRecent(bucket);
    const next = [s, ...loadRecent(bucket).filter((x) => x !== s)].slice(0, 8);
    try {
      window.localStorage.setItem('vyutpatti_recent_lookups_' + bucket, JSON.stringify(next));
    } catch (_) {}
    return next;
  }
  function clearRecent(bucket) {
    try {
      window.localStorage.removeItem('vyutpatti_recent_lookups_' + bucket);
    } catch (_) {}
    return [];
  }
  function renderRecentStripHtml(bucket, onClickFn) {
    const items = loadRecent(bucket);
    if (!items.length) return '';
    return `<div class="recent-row">
      <span>${esc(t('最近查詢：', 'Recent:'))}</span>
      ${items.map((rq) => `<button type="button" class="recent-chip txg" data-rq="${esc(rq)}" onclick="${onClickFn}(this.dataset.rq)">${esc(rq)}</button>`).join('')}
      <button type="button" style="background:none;border:0;color:var(--text-muted);font-size:10.5px;cursor:pointer;padding:0 4px;" onclick="window.VyutpattiWeb.clearRecent('${escJsAttr(bucket)}')">${esc(t('清除', 'Clear'))}</button>
    </div>`;
  }
  function syncGeneralRecentBar() {
    const el = document.getElementById('lex-recent-bar');
    if (!el) return;
    const items = loadRecent('general');
    if (!items.length) {
      el.style.display = 'none';
      el.innerHTML = '';
      return;
    }
    el.style.display = 'flex';
    el.innerHTML = `<span>${esc(t('最近查詢：', 'Recent:'))}</span>` +
      items.map((rq) => `<button type="button" class="recent-chip txg" data-rq="${esc(rq)}" onclick="window.VyutpattiWeb.lookup(this.dataset.rq)">${esc(rq)}</button>`).join('') +
      `<button type="button" style="background:none;border:0;color:var(--text-muted);font-size:10.5px;cursor:pointer;padding:0 4px;" onclick="window.VyutpattiWeb.clearRecent('general')">${esc(t('清除', 'Clear'))}</button>`;
  }

  const VERB_VOL_META = {
    autonomous: { zh: '自主 Autonomous', en: 'Autonomous', color: 'var(--status-verified-fg)', bg: 'var(--status-verified-bg)', border: 'var(--status-verified-border)' },
    heteronomous: { zh: '非自主 Heteronomous', en: 'Heteronomous', color: 'var(--tone-rose-fg)', bg: 'var(--tone-rose-bg)', border: 'var(--tone-rose-border)' },
    both: { zh: '雙向 Both', en: 'Both', color: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)', border: 'var(--status-warn-border)' },
  };
  const VERB_TR_META = {
    vt: { zh: '及物 vt', en: 'vt', color: 'var(--status-info-fg)', bg: 'var(--status-info-bg)', border: 'var(--status-info-border)' },
    vdt: { zh: '雙及物 vdt', en: 'vdt', color: 'var(--tone-violet-fg)', bg: 'var(--tone-violet-bg)', border: 'var(--tone-violet-border)' },
    vi: { zh: '不及物 vi', en: 'vi', color: 'var(--tone-teal-fg)', bg: 'var(--tone-teal-bg)', border: 'var(--tone-teal-border)' },
    'vi/vt': { zh: '雙用 vi/vt', en: 'vi/vt', color: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)', border: 'var(--status-warn-border)' },
    aux: { zh: '助動/繫詞', en: 'aux', color: 'var(--accent)', bg: 'var(--accent-soft)', border: 'var(--border-accent)' },
  };
  const VERB_CLS_META = {
    class1: { zh: 'Class I (i/e→o 人稱)', en: 'Class I' },
    class2: { zh: 'Class II (u→o 人稱)', en: 'Class II' },
    class3: { zh: 'Class III (時制 Σ₂/Σ₁)', en: 'Class III' },
    class4: { zh: 'Class IV (jij→ji 人稱)', en: 'Class IV' },
    class5: { zh: 'Class V / 不規則', en: 'Class V' },
    voicing: { zh: '清濁交替 §41', en: 'Voicing §41' },
    tense_vowel: { zh: '緊元音增價 §45', en: 'Tense-Vowel §45' },
    invariant: { zh: '無交替弱動詞', en: 'Invariant' },
  };
  const VERB_FRAME_META = {
    'ERG-ABS/AntiERG': { zh: 'ERG-ABS / ABS-AntiERG(𗗙)' },
    'ERG/ABS-DAT-ABS': { zh: 'ERG/ABS-DAT(𗗙)-ABS 次位格' },
    'EXP-ABS/AntiERG': { zh: 'EXP(ABS)-ABS/AntiERG 經歷者' },
    'ABS-LOC/ALL': { zh: 'ABS-LOC/ALL 位移處所' },
    'ABS-COM': { zh: 'ABS-COM(𗑠) 伴隨格' },
    ABS: { zh: 'ABS 純通格一價' },
    'CAUS/APPL': { zh: '派生增價／助動詞' },
    'COP/EQU': { zh: 'ABS-ABS 判斷繫詞' },
  };
  const VERB_DIR_FLEX_META = {
    orientable_motion: { zh: '空間位移趨向可易', en: 'Orientable Motion' },
    coexpression: { zh: '協同表意（前綴換義）', en: 'Co-expression' },
    aspectual_dja2: { zh: 'PFV / IPFV 𗞞 交替', en: 'PFV/IPFV dja²-' },
    non_strict: { zh: '非嚴格詞彙化', en: 'Non-strict Lex.' },
    lexical_virtual: { zh: '虛擬位移詞彙化', en: 'Fictive Motion Lex.' },
    lexical_opaque: { zh: '不透明特質詞彙化', en: 'Opaque Lex.' },
  };
  const VERB_TPL_SLOT_META = {
    deriv_1: { zh: '槽位 +1 派生施用 APPL', en: 'Slot +1 APPL' },
    deriv_2: { zh: '槽位 +2 伴隨運動 AM', en: 'Slot +2 AM' },
    deriv_3: { zh: '槽位 +3 派生使役 CAUS', en: 'Slot +3 CAUS' },
    deriv_4: { zh: '槽位 +4 派生應然 DEON', en: 'Slot +4 DEON' },
    infl_6: { zh: '槽位 +6 屈折將來 FUT', en: 'Slot +6 FUT' },
    infl_7: { zh: '槽位 +7 屈折 TAME', en: 'Slot +7 TAME' },
    aux_true: { zh: '模板外助動詞（屈折後移）', en: 'Migrating Aux' },
    clause_matrix: { zh: '子句論元動詞', en: 'Clause-taking V' },
    tame_prefix: { zh: '槽位 -3/-2 TAME 前綴', en: 'Slot -3/-2 TAME' },
  };
  const LEX_CORE = typeof window !== 'undefined' && window.VyutpattiLexiconCore ? window.VyutpattiLexiconCore : null;
  const LEX_STATUS_META = (LEX_CORE && LEX_CORE.LEXICON_STATUS_META) || {
    verified: { zh: '已審定', en: 'Verified', fg: 'var(--status-verified-fg)', bg: 'var(--status-verified-bg)', border: 'var(--status-verified-border)' },
    scholarly: { zh: '文獻引證', en: 'Scholarly', fg: 'var(--status-info-fg)', bg: 'var(--status-info-bg)', border: 'var(--status-info-border)' },
    draft: { zh: '待核初稿', en: 'Draft', fg: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)', border: 'var(--status-warn-border)' },
  };
  function normLexZh(s) {
    return LEX_CORE ? LEX_CORE.normalizeChineseQuery(s) : foldZh(s);
  }
  const VERB_STATE = { query: '', vol: 'all', tr: 'all', status: 'all', cls: 'all', frame: 'all', dirFlex: 'all', showTemplate: false, showAdvanced: false, visible: 32 };

  async function loadVerbDict() {
    if (STATE.cache.verbs) return STATE.cache.verbs;
    try {
      const res = await fetchWithTimeout(webdataUrl('tangut_verb_dictionary.json'));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const raw = await res.json();
      const entries = Array.isArray(raw.entries) ? raw.entries : [];
      const byStem = new Map();
      const searchIndex = entries.map((e) => {
        byStem.set(e.a, e);
        if (e.b) byStem.set(e.b, e);
        const allTxt = [e.a, e.b || '', e.zh, e.en, e.tib || '', e.frame, e.frameDetail, e.trigger || '', e.note || '', e.dirNote || '', (e.deriv && e.deriv.rel) || ''].join(' ');
        return {
          entry: e,
          zhNorm: normLexZh(allTxt),
          phonNorm: normBudPhon([e.gxA, e.ghcA, e.gxB || '', e.ghcB || '', e.en, e.tib || '', e.frame].join(' ')),
        };
      });
      STATE.cache.verbs = { meta: raw, entries, byStem, searchIndex };
      return STATE.cache.verbs;
    } catch (err) {
      console.warn('Verb dictionary optional load failed:', err);
      return null;
    }
  }

  function searchVerbsWeb(q, limit) {
    const store = STATE.cache.verbs;
    if (!store || !q) return [];
    const rawQ = String(q).trim();
    if (!rawQ) return [];
    const qZh = normLexZh(rawQ);
    const qPhon = normBudPhon(rawQ);
    const isTgt = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(rawQ);
    const scored = [];
    for (const item of store.searchIndex) {
      const e = item.entry;
      let sc = 0;
      if (e.a === rawQ || e.b === rawQ) sc = 2000;
      else if (isTgt) {
        if (e.deriv && e.deriv.ch === rawQ) sc = 1500;
        else if (rawQ.includes(e.a) || (e.b && rawQ.includes(e.b))) sc = 1200;
      } else {
        const zhHead = normLexZh(e.zh);
        if (qZh && zhHead === qZh) sc = 950;
        else if (qZh && zhHead.includes(qZh)) sc = 600;
        else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) sc = 420;
        else if (qZh && item.zhNorm.includes(qZh)) sc = 260;
      }
      if (sc > 0) {
        if (e.curated) sc += 80;
        if (e.b) sc += 30;
        sc += Math.min(e.freq || 0, 50);
        scored.push({ e, sc });
      }
    }
    scored.sort((a, b) => b.sc - a.sc);
    return scored.slice(0, limit || 4).map((x) => x.e);
  }

  function renderVerbCardWeb(e, opts) {
    const compact = Boolean(opts && opts.compact);
    const vm = VERB_VOL_META[e.vol] || VERB_VOL_META.both;
    const tm = VERB_TR_META[e.tr] || VERB_TR_META.vi;
    const cm = VERB_CLS_META[e.cls] || VERB_CLS_META.invariant;
    const fm = VERB_FRAME_META[e.frame] || VERB_FRAME_META.ABS;
    const tpm = e.tplSlot ? VERB_TPL_SLOT_META[e.tplSlot] : null;
    const dfm = e.dirFlex ? VERB_DIR_FLEX_META[e.dirFlex] : null;
    const borderCol = e.b ? 'var(--status-warn-border)' : e.curated ? 'var(--status-verified-border)' : 'var(--border-hairline)';

    const stemBHtml = e.b
      ? `<span style="color:var(--text-muted);font-family:var(--font-mono);font-size:12px;">/</span>
         <span style="padding:1px 5px;border-radius:4px;font-size:9.5px;font-weight:600;font-family:var(--font-mono);background:var(--tone-violet-bg);color:var(--tone-violet-fg);">${e.cls === 'class3' ? 'Σ₁/B' : 'B'}</span>
         <span class="txg" style="font-size:${compact ? '24px' : '27px'};line-height:1;color:var(--tone-violet-fg);">${esc(e.b)}</span>
         ${renderSpeakBtnHtml(e.b, e.ghcB || e.gxB || '', { compact: true, label: '' })}`
      : '';

    const dirsHtml =
      (e.dirs && e.dirs.length) || (e.negs && e.negs.length) || (e.agrAtt && e.agrAtt.length)
        ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:10.5px;">
             ${e.dirs && e.dirs.length ? `<span style="color:var(--text-muted);">${esc(t('趨向：', 'DIR:'))}</span>` + e.dirs.slice(0, 6).map((d) => `<span style="padding:1px 6px;border-radius:4px;background:var(--accent-soft);color:var(--accent);font-family:var(--font-mono);">${esc(d)}</span>`).join('') : ''}
             ${e.negs && e.negs.length ? `<span style="color:var(--text-muted);margin-left:4px;">${esc(t('否定：', 'NEG:'))}</span>` + e.negs.map((n) => `<span style="padding:1px 6px;border-radius:4px;background:var(--status-danger-bg);color:var(--status-danger-fg);font-family:var(--font-mono);">${esc(n)}</span>`).join('') : ''}
             ${e.agrAtt && e.agrAtt.length ? `<span style="color:var(--text-muted);margin-left:4px;">${esc(t('一致：', 'AGR:'))}</span>` + e.agrAtt.map((a) => `<span style="padding:1px 6px;border-radius:4px;background:var(--tone-violet-bg);color:var(--tone-violet-fg);font-family:var(--font-mono);">${esc(a)}</span>`).join('') : ''}
           </div>`
        : '';

    const derivHtml = e.deriv
      ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-top:6px;border-top:1px solid var(--border-hairline);font-size:11.5px;">
           <span style="color:var(--tone-teal-fg);">⇄ ${esc(t('派生／對立配對：', 'Contrast / Deriv:'))}</span>
           <button type="button" class="mini-act" style="display:inline-flex;align-items:center;gap:5px;border-color:var(--tone-teal-border);background:var(--tone-teal-bg);" onclick="${compact ? `window.VyutpattiWeb.lookup('${escJsAttr(e.deriv.ch)}')` : `window.VyutpattiWeb.setVerbQuery('${escJsAttr(e.deriv.ch)}')`}">
             <span class="txg" style="font-size:15px;color:var(--text-primary);">${esc(e.deriv.ch)}</span>
             <span style="color:var(--text-secondary);font-size:11px;">${esc(e.deriv.rel)}</span>
           </button>
         </div>`
      : '';

    const hasDetails = !compact && Boolean(e.frameDetail || e.trigger || e.agr || dirsHtml || derivHtml || e.dirNote || e.note || e.ex);
    const detailsMetaHint = (e.dirs && e.dirs.length ? `DIR×${e.dirs.length}` : '') + (e.ex ? (e.dirs && e.dirs.length ? ' · ' : '') + t('例句', 'ex') : '');
    const detailsHtml = hasDetails
      ? `<details class="entry-details">
           <summary>${esc(t('展開語法考辨、趨向前綴與例句 ▾', 'Grammar details, prefixes & examples ▾'))}${detailsMetaHint ? ` <span style="font-family:var(--font-mono);font-size:10px;opacity:.8;">(${esc(detailsMetaHint)})</span>` : ''}</summary>
           <div style="display:flex;flex-direction:column;gap:7px;font-size:11.5px;">
             ${e.frameDetail ? `<div style="border-radius:8px;padding:6px 9px;background:var(--status-info-bg);border:1px solid var(--status-info-border);color:var(--text-secondary);line-height:1.5;"><strong style="color:var(--status-info-fg);">${esc(t('句法論元：', 'Frame: '))}</strong>${esc(e.frameDetail)}</div>` : ''}
             ${e.trigger ? `<div style="color:var(--text-secondary);"><strong style="color:var(--status-warn-fg);">${esc(t('詞幹交替條件：', 'Trigger: '))}</strong>${esc(e.trigger)}</div>` : ''}
             ${e.agr ? `<div style="color:var(--text-secondary);"><strong style="color:var(--tone-violet-fg);">${esc(t('人稱一致／變位：', 'Agreement: '))}</strong>${esc(e.agr)}</div>` : ''}
             ${dirsHtml}
             ${derivHtml}
             ${e.dirNote ? `<div style="border-radius:8px;padding:6px 9px;background:var(--status-info-bg);border:1px solid var(--status-info-border);color:var(--text-secondary);line-height:1.55;"><strong style="color:var(--status-info-fg);">${esc(t('趨向／模板行為：', 'DIR / Template: '))}</strong>${esc(e.dirNote)}</div>` : ''}
             ${e.note ? `<div style="border-radius:8px;padding:6px 9px;background:var(--accent-soft);border:1px solid var(--border-accent);color:var(--text-secondary);line-height:1.55;">${esc(e.note)}</div>` : ''}
             ${e.ex ? `<div style="border-radius:8px;padding:6px 9px;background:var(--bg-inset);border:1px solid var(--border-hairline);"><div class="txg" style="font-size:14.5px;color:var(--text-primary);">${esc(e.ex.tangut)}</div><div style="color:var(--text-secondary);margin-top:2px;">${esc(e.ex.chinese)}</div>${e.ex.source ? `<div style="color:var(--text-muted);font-size:10.5px;margin-top:3px;">${esc(t('公開語料出處：', 'Public witness: '))}<span style="color:var(--accent);">${esc(e.ex.source)}</span></div>` : ''}</div>` : ''}
           </div>
         </details>`
      : '';

    const metaParts = [t(cm.zh, cm.en), tpm ? t(tpm.zh, tpm.en) : '', dfm ? t(dfm.zh, dfm.en) : '', e.freq > 0 ? `${e.freq}${t('例', '')}` : ''].filter(Boolean);
    const vSt = LEX_STATUS_META[e.status || (e.curated ? 'verified' : '')] || null;
    const vStHtml = vSt ? `<span style="padding:2px 6px;border-radius:5px;font-size:10px;font-weight:500;background:${vSt.bg};color:${vSt.fg};border:1px solid ${vSt.border};" title="${esc(t('公開版脫敏審定層級', 'Public neutral verification tier'))}">${esc(t(vSt.zh, vSt.en))}</span>` : '';

    return `
      <div style="border-radius:12px;padding:12px 14px;background:var(--bg-card);border:1px solid ${borderCol};display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;">
            ${e.b ? `<span style="padding:1px 5px;border-radius:4px;font-size:9.5px;font-weight:600;font-family:var(--font-mono);background:var(--status-warn-bg);color:var(--status-warn-fg);">${e.cls === 'class3' ? 'Σ₂/A' : 'A'}</span>` : ''}
            <span class="txg" style="font-size:${compact ? '24px' : '27px'};line-height:1;color:var(--text-primary);">${esc(e.a)}</span>
            ${renderSpeakBtnHtml(e.a, e.ghcA || e.gxA || '', { compact: true, label: '' })}
            ${stemBHtml}
            ${vStHtml}
            <span style="padding:2px 6px;border-radius:5px;font-size:10px;font-weight:600;background:${vm.bg};color:${vm.color};border:1px solid ${vm.border};">${esc(t(vm.zh, vm.en))}</span>
            <span style="padding:2px 6px;border-radius:5px;font-size:10px;font-weight:600;background:${tm.bg};color:${tm.color};border:1px solid ${tm.border};">${esc(t(tm.zh, tm.en))}</span>
          </div>
          <div style="display:inline-flex;gap:4px;flex-shrink:0;">
            ${renderCiteBtnHtml({ kind: 'verb', headword: e.b ? `${e.a}/${e.b}` : e.a })}
            <button type="button" class="mini-act" style="color:var(--accent);" data-vaction="lookup" data-varg="${esc(e.a)}">${esc(t('查辭書', 'Dict'))}</button>
            <button type="button" class="mini-act" data-vaction="copy" data-varg="${esc(e.a)}">${esc(t('複製', 'Copy'))}</button>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:11.5px;font-family:var(--font-mono);">
          <span><span style="color:var(--text-muted);">${e.b ? 'A ' : ''}GX </span><span style="color:var(--accent);">${esc(e.gxA || '—')}</span>${e.ghcA ? `<span style="color:var(--text-muted);"> (${esc(e.ghcA)})</span>` : ''}</span>
          ${e.b ? `<span><span style="color:var(--text-muted);">B </span><span style="color:var(--tone-violet-fg);">${esc(e.gxB || '—')}</span>${e.ghcB ? `<span style="color:var(--text-muted);"> (${esc(e.ghcB)})</span>` : ''}</span>` : ''}
          <span style="font-family:var(--font-sans);color:var(--text-muted);font-size:10.5px;">· ${esc(metaParts.join(' · '))}</span>
        </div>
        <div>
          <span style="font-size:13.5px;font-weight:500;color:var(--text-primary);">${esc(e.zh)}</span>
          ${e.en ? `<span style="font-size:11.5px;font-style:italic;color:var(--text-secondary);margin-left:7px;">${esc(e.en)}</span>` : ''}
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:5px;font-size:11px;">
            <span style="padding:1px 7px;border-radius:5px;background:var(--status-info-bg);border:1px solid var(--status-info-border);color:var(--status-info-fg);font-family:var(--font-mono);"><span style="font-family:var(--font-sans);font-size:10px;opacity:.8;margin-right:4px;">${esc(t('格框', 'Frame'))}</span>${esc(fm.zh)}</span>
            ${e.tib ? `<span style="padding:1px 7px;border-radius:5px;background:var(--status-verified-bg);border:1px solid var(--status-verified-border);color:var(--status-verified-fg);font-family:var(--font-mono);"><span style="font-family:var(--font-sans);font-size:10px;opacity:.8;margin-right:4px;">藏</span>${esc(e.tib)}</span>` : ''}
            ${compact && e.dirs && e.dirs.length ? `<span style="color:var(--text-muted);font-family:var(--font-mono);font-size:10.5px;">DIR: ${esc(e.dirs.slice(0, 2).join(' '))}</span>` : ''}
          </div>
        </div>
        ${detailsHtml}
      </div>`;
  }

  function renderVerbWorkspace(outEl) {
    const store = STATE.cache.verbs;
    if (!store) {
      outEl.innerHTML = `<div class="empty-state">${esc(t('正在載入「西夏語動詞檢索 Verbinator」…', 'Loading Tangut Verbinator…'))}</div>`;
      loadVerbDict().then(() => {
        if (STATE.lexMode === 'verbs') renderVerbWorkspace(outEl);
      });
      return;
    }
    const meta = store.meta;
    const q = VERB_STATE.query.trim();
    const hasActiveSearch = Boolean(
      q ||
        VERB_STATE.vol !== 'all' ||
        VERB_STATE.tr !== 'all' ||
        VERB_STATE.status !== 'all' ||
        VERB_STATE.cls !== 'all' ||
        VERB_STATE.frame !== 'all' ||
        VERB_STATE.dirFlex !== 'all'
    );
    const list = hasActiveSearch && LEX_CORE
      ? LEX_CORE.filterAndRankVerbEntries(store.searchIndex, {
          query: q,
          vol: VERB_STATE.vol,
          tr: VERB_STATE.tr,
          status: VERB_STATE.status,
          cls: VERB_STATE.cls,
          frame: VERB_STATE.frame,
          dirFlex: VERB_STATE.dirFlex,
        })
      : [];
    const visible = list.slice(0, VERB_STATE.visible);

    const quads = [
      ['① 及物自主 (Trans. Autonomous)', 'ERG-ABS / AntiERG(𗗙) · 𘃡/𗣬 𗡅/𗠈 𘕎/𗨉 𗧤', (meta.quadrants && meta.quadrants.tr_auto) || 0, 'autonomous', 'vt', '#34d399', 'rgba(52,211,153,0.1)'],
      ['② 及物非自主 (Trans. Heteronomous)', 'EXP-ABS/𗗙 · 𗓁/𗔘(thos) 𘟀/𗐵(mthong) 𘜘/𗵲', (meta.quadrants && meta.quadrants.tr_het) || 0, 'heteronomous', 'vt', '#f472b6', 'rgba(244,114,182,0.1)'],
      ['③ 不及物自主 (Intrans. Autonomous)', 'ABS-LOC/ALL · 𗶹/𗶷(去) 𗆐/𗄼(來) 𗍴(入) 𘕂(行)', (meta.quadrants && meta.quadrants.intr_auto) || 0, 'autonomous', 'vi', '#38bdf8', 'rgba(56,189,248,0.1)'],
      ['④ 不及物非自主 (Intrans. Heteronomous)', '純 ABS · 𗢏/𗈶(死) 𗍣(自斷) 𗧐(自解) 𗈞(滅)', (meta.quadrants && meta.quadrants.intr_het) || 0, 'heteronomous', 'vi', '#c084fc', 'rgba(192,132,252,0.1)'],
    ];
    const quickV = [
      ['𗓁/𗔘 聽聞(非自主)', '𗓁'],
      ['𘕎/𗨉 傾聽(自主)', '𘕎'],
      ['𘟀/𗐵 看見(非自主)', '𘟀'],
      ['𘃡/𗣬 +1 施用 APPL', '𘃡'],
      ['𗟻/𗠔 +3 使役 CAUS', '𗟻'],
      ['𗩱 模板外助動詞', '𗩱'],
      ['𘐉 釋放/派遣(協同表意)', '𘐉'],
      ['𗏰 抱(PFV/IPFV 𗞞)', '𗏰'],
      ['𗢏/𗈶 死(時制)', '𗢏'],
      ['𗶹/𗶷 +2 伴隨運動', '𗶹'],
      ['𘓯/𘎾 給(三價次位格)', '𘓯'],
      ['𗍣↔𗧤 清濁交替', '𗍣'],
    ];
    const tplSlots = [
      ['-6, -5', '#93c5fd', 'rgba(59,130,246,0.08)', '方向/TAME (13前綴可連用)', '𗈪/𗭊 𗱢/𘀆 𘙌/𘊐 𗋚/𗘯 𗌽/𘗐 𗞞/𘗐 𘙇/𗏺', []],
      ['-4', '#93c5fd', 'rgba(59,130,246,0.08)', '疑問 𗈪 / 四否定', '𗈪(INT) · 𗅋 𘖑 𗷝 𘅇', []],
      ['-3', '#93c5fd', 'rgba(59,130,246,0.08)', 'TAME 前綴', '𗉘 tśhə¹-', []],
      ['-2', '#93c5fd', 'rgba(59,130,246,0.08)', 'TAME 前綴', '𘓁 𘙌（未定位 𗋸 𘗐 𘂆）', ['𗋸']],
      ['-1', '#fde68a', 'rgba(251,191,36,0.1)', '併入名詞 / 重疊', '𗞞𗤶𘅎 · 𗫻𗫻 · 𗓂𗹬', ['𘅎', '𗹬']],
      ['0', '#fde68a', 'rgba(251,191,36,0.1)', '動詞詞幹', 'ΣA / ΣB', []],
      ['+1', '#34d399', 'rgba(52,211,153,0.09)', '派生施用 APPL', '-𘃡 / -𗣬', ['𘃡']],
      ['+2', '#34d399', 'rgba(52,211,153,0.09)', '派生伴隨運動 AM', '-𗶷/-𗶹 · -𗄼/-𗆐', ['𗶹', '𗆐']],
      ['+3', '#34d399', 'rgba(52,211,153,0.09)', '派生使役 CAUS', '-𗟻 / -𗠔', ['𗟻']],
      ['+4', '#34d399', 'rgba(52,211,153,0.09)', '派生應然 DEON', '-𗦇', ['𗦇']],
      ['+5', '#c084fc', 'rgba(192,132,252,0.09)', '屈折人稱一致', '-𗧓 -𘉞 -𘙌/-𗖌 -𘂆 -𗐱', []],
      ['+6', '#c084fc', 'rgba(192,132,252,0.09)', '屈折將來時 FUT', '-𗗟', ['𗗟']],
      ['+7', '#c084fc', 'rgba(192,132,252,0.09)', '屈折 TAME 後綴', '-𗭪', ['𗭪']],
    ];
    const dfc = meta.dirFlexCounts || {};
    const tsc = meta.tplSlotCounts || {};
    const dirFlexTabs = [
      ['all', '全部'],
      ['orientable_motion', `空間位移可易 (${dfc.orientable_motion || 0})`],
      ['coexpression', `協同表意 (${dfc.coexpression || 0})`],
      ['aspectual_dja2', `PFV/IPFV 𗞞 (${dfc.aspectual_dja2 || 0})`],
      ['non_strict', `非嚴格詞彙化 (${dfc.non_strict || 0})`],
      ['lexical_virtual', `虛擬位移詞彙化 (${dfc.lexical_virtual || 0})`],
      ['lexical_opaque', `不透明詞彙化 (${dfc.lexical_opaque || 0})`],
      ['tpl_suffix', '模板詞綴 (+1..+7/-3)'],
      ['aux_true', `模板外助動詞 (${tsc.aux_true || 0})`],
      ['clause_matrix', `子句論元動詞 (${tsc.clause_matrix || 0})`],
    ];
    const clsTabs = [
      ['all', '全部'],
      ['curated', `精校核心 (${meta.curatedCount})`],
      ['alternating', `詞幹交替 (${meta.alternatingCount})`],
      ['class1', 'Class I (i/e→o)'],
      ['class2', 'Class II (u→o)'],
      ['class3', 'Class III (時制 Σ₂/Σ₁)'],
      ['class4', 'Class IV (jij→ji)'],
      ['class5', 'Class V / 不規則'],
      ['voicing', '清濁交替 §41'],
      ['tense_vowel', '緊元音增價 §45'],
      ['invariant', '無交替弱動詞'],
    ];

    const verbAdvCount = (VERB_STATE.cls !== 'all' ? 1 : 0) + (VERB_STATE.frame !== 'all' ? 1 : 0) + (VERB_STATE.dirFlex !== 'all' ? 1 : 0);

    const html = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span style="font-size:14.5px;font-weight:600;color:var(--status-verified-fg);">${esc(t('西夏語動詞檢索 Verbinator', 'Tangut Verbinator'))}</span>
            <span class="micro-badge" style="color:var(--text-secondary);">${meta.totalEntries} ${esc(t('動詞', 'verbs'))} · ${esc(t('交替', 'alt.'))} ${meta.alternatingCount} · ${esc(t('精校', 'curated'))} ${meta.curatedCount}</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <button type="button" class="mini-act ${VERB_STATE.showTemplate ? 'is-active' : ''}" onclick="window.VyutpattiWeb.toggleVerbTemplate()">${esc(t('十四槽位模板 (-6..+7)', '14-Slot Template'))} ${VERB_STATE.showTemplate ? '▴' : '▾'}</button>
            <details class="info-inline-details" style="margin:0;">
              <summary>${esc(t('ⓘ 編纂說明 ▾', 'ⓘ About ▾'))}</summary>
              <div class="info-inline-body">${t(
                `參考 Nathan W. Hill (2010) <em>A Lexicon of Tibetan Verb Stems</em> 架構，收錄 ${Number(meta.totalEntries || 0).toLocaleString()} 個西夏語動詞，涵蓋時體態示證（TAME）、意願性、及物性、詞幹交替、趨向前綴、十四槽位模板與支配句法格框。`,
                `Inspired by Nathan W. Hill (2010), <em>A Lexicon of Tibetan Verb Stems</em>, indexing ${Number(meta.totalEntries || 0).toLocaleString()} Tangut verbs across TAME, volitionality, transitivity, stem alternations, directional prefixes, 14-slot templates, and syntactic case frames.`
              )}${meta.freqBasis ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border-hairline);color:var(--text-muted);font-size:11px;">${esc(t(meta.freqBasis.zh, meta.freqBasis.en))}</div>` : ''}</div>
            </details>
          </div>
        </div>

        ${VERB_STATE.showTemplate ? `
        <div style="border-radius:11px;padding:11px 12px;background:var(--bg-inset);border:1px solid var(--status-warn-border);display:flex;flex-direction:column;gap:8px;font-size:11px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;">
            <strong style="color:var(--status-warn-fg);">${esc(t('西夏語十四槽位動詞模板（屈折 vs. 派生嚴格二分）', '14-Slot Tangut Verbal Template (Inflectional vs. Derivational)'))}</strong>
            <span style="font-size:10px;display:flex;flex-wrap:wrap;gap:8px;">
              <span style="color:var(--status-info-fg);">■ 屈折前綴 (-6..-2)</span>
              <span style="color:var(--status-warn-fg);">■ 詞幹區 (-1, 0)</span>
              <span style="color:var(--status-verified-fg);">■ 派生後綴 (+1..+4)</span>
              <span style="color:var(--tone-violet-fg);">■ 屈折後綴 (+5..+7)</span>
            </span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:6px;">
            ${tplSlots.map(([sl, , , zh, gl, cl]) => `<div style="border-radius:7px;padding:6px 8px;background:var(--bg-card);border:1px solid var(--border-hairline);">
              <div style="display:flex;justify-content:space-between;gap:4px;"><span style="font-family:var(--font-mono);font-weight:700;color:var(--accent);">${esc(sl)}</span><span style="color:var(--text-primary);font-size:10px;">${esc(zh)}</span></div>
              <div class="txg" style="font-family:var(--font-mono);color:var(--text-secondary);margin-top:2px;">${esc(gl)}</div>
              ${cl.length ? `<div style="display:flex;gap:4px;margin-top:4px;">${cl.map((g) => `<button type="button" class="mini-act txg" style="padding:1px 5px;font-size:10px;" onclick="window.VyutpattiWeb.setVerbQuery('${escJsAttr(g)}')">查 ${esc(g)}</button>`).join('')}</div>` : ''}
            </div>`).join('')}
          </div>
          <div class="txg" style="border-radius:7px;padding:7px 9px;background:var(--tone-rose-bg);border:1px solid var(--tone-rose-border);color:var(--text-secondary);display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
            <strong style="color:var(--tone-rose-fg);">模板外助動詞屈折遷移規律：</strong>
            <code style="font-family:var(--font-mono);color:var(--text-primary);">[主動詞 + (+1..+4 派生)] + [(-6..-2 屈折前綴) + 助動詞 + (+5..+7 屈折後綴)]</code>
            ${['𗩱', '𗟭', '𗰁', '𗬬', '𘘭'].map((ax) => `<button type="button" class="mini-act txg" style="padding:1px 6px;color:var(--tone-rose-fg);" onclick="window.VyutpattiWeb.setVerbQuery('${ax}')">${ax}</button>`).join('')}
          </div>
        </div>` : ''}

        <div class="lex-search-card" style="display:block;">
          <div class="lex-input-shell" style="display:flex;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--status-verified-fg);flex-shrink:0;"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="verb-search-input" class="txg" type="search" value="${esc(VERB_STATE.query)}" placeholder="${esc(t('檢索西夏動詞 A/B 詞幹（如 𗓁、𗔘、𘃡、𗣬、𗶹）、漢英釋義（聽見、傾聽、斷、給）、藏語平行詞（thos, nyan, mthong）或擬音…', 'Search Tangut verb Stem A/B, CN/EN gloss, Tibetan parallel (thos, nyan, mthong), or GX/GHC reading…'))}" oninput="window.VyutpattiWeb.setVerbQuery(this.value, true)" />
            ${q ? `<button type="button" class="mini-act" onclick="window.VyutpattiWeb.setVerbQuery('')">✕</button>` : ''}
          </div>
          <div class="quick-row" style="display:flex;margin-top:8px;">
            <span>${esc(t('經典範例：', 'Examples:'))}</span>
            ${quickV.slice(0, 8).map(([lb, qv]) => `<button type="button" class="quick-chip txg" onclick="window.VyutpattiWeb.setVerbQuery('${escJsAttr(qv)}')">${esc(lb)}</button>`).join('')}
          </div>
          ${renderRecentStripHtml('verbs', 'window.VyutpattiWeb.setVerbQuery')}
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;font-size:11px;">
            <div style="display:flex;flex-wrap:wrap;gap:10px;">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;">
                <span style="color:var(--text-muted);">意願性：</span>
                ${[['all', '全部'], ['autonomous', '自主'], ['heteronomous', '非自主'], ['both', '雙向']].map(([id, lb]) => `<button type="button" class="mini-act ${VERB_STATE.vol === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setVerbVol('${id}')">${esc(lb)}</button>`).join('')}
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;">
                <span style="color:var(--text-muted);">及物性：</span>
                ${[['all', '全部'], ['vt', '及物 vt'], ['vdt', '雙及物'], ['vi', '不及物 vi'], ['vi/vt', '雙用'], ['aux', '助動']].map(([id, lb]) => `<button type="button" class="mini-act ${VERB_STATE.tr === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setVerbTr('${id}')">${esc(lb)}</button>`).join('')}
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;">
                <span style="color:var(--text-muted);">${esc(t('審定：', 'Status:'))}</span>
                ${[
                  ['all', t('全部', 'All')],
                  ['verified', `${t('已審定', 'Verified')}${meta.statusCounts ? ` (${meta.statusCounts.verified})` : ''}`],
                  ['scholarly', `${t('文獻引證', 'Scholarly')}${meta.statusCounts ? ` (${meta.statusCounts.scholarly})` : ''}`],
                  ...(meta.statusCounts && meta.statusCounts.draft > 0 ? [['draft', `${t('待核初稿', 'Draft')} (${meta.statusCounts.draft})`]] : []),
                ].map(([id, lb]) => `<button type="button" class="mini-act ${VERB_STATE.status === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setVerbStatus('${id}')">${esc(lb)}</button>`).join('')}
              </div>
            </div>
            <button type="button" class="mini-act ${VERB_STATE.showAdvanced || verbAdvCount > 0 ? 'is-active' : ''}" onclick="window.VyutpattiWeb.toggleVerbAdv()">${esc(t('進階篩選（四象限・形態・格框・趨向）', 'Advanced Filters'))}${verbAdvCount > 0 ? ` (${verbAdvCount})` : ''} ${VERB_STATE.showAdvanced ? '▴' : '▾'}</button>
          </div>
          ${VERB_STATE.showAdvanced ? `
          <div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:9px;font-size:11px;">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:7px;">
              ${quads
                .map(([title, sub, cnt, vol, tr]) => {
                  const act = VERB_STATE.vol === vol && VERB_STATE.tr === tr;
                  return `<button type="button" onclick="window.VyutpattiWeb.setVerbQuad('${vol}','${tr}')" style="text-align:left;padding:7px 9px;border-radius:8px;cursor:pointer;background:${act ? 'var(--accent-soft)' : 'var(--bg-card)'};border:1px solid ${act ? 'var(--border-accent)' : 'var(--border-hairline)'};">
                    <div style="display:flex;justify-content:space-between;gap:6px;font-size:11px;font-weight:600;color:${act ? 'var(--accent)' : 'var(--text-primary)'};"><span>${esc(title)}</span><span style="font-family:var(--font-mono);">${cnt}</span></div>
                    <div class="txg" style="font-size:10px;color:var(--text-muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sub)}</div>
                  </button>`;
                })
                .join('')}
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;">
              <span style="color:var(--text-muted);">詞幹交替／形態類：</span>
              ${clsTabs.map(([id, lb]) => `<button type="button" class="mini-act ${VERB_STATE.cls === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setVerbCls('${id}')">${esc(lb)}</button>`).join('')}
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;">
              <span style="color:var(--text-muted);">支配句法格框：</span>
              <button type="button" class="mini-act ${VERB_STATE.frame === 'all' ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setVerbFrame('all')">全部格框</button>
              ${Object.keys(VERB_FRAME_META)
                .filter((k) => (meta.frames && meta.frames[k]) > 0)
                .map((k) => `<button type="button" class="mini-act ${VERB_STATE.frame === k ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setVerbFrame('${escJsAttr(k)}')">${esc(VERB_FRAME_META[k].zh)} (${meta.frames[k]})</button>`)
                .join('')}
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px;">
              <span style="color:var(--text-muted);">趨向可易性／模板槽位：</span>
              ${dirFlexTabs.map(([id, lb]) => `<button type="button" class="mini-act ${VERB_STATE.dirFlex === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setVerbDirFlex('${id}')">${esc(lb)}</button>`).join('')}
            </div>
          </div>` : ''}
        </div>

        ${
          hasActiveSearch
            ? `
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--text-muted);">
          <span>${esc(t(`符合條件的西夏語動詞：${list.length} 條`, `Matching Tangut verbs: ${list.length}`))}</span>
          <button type="button" class="mini-act" style="color:var(--status-verified-fg);" onclick="window.VyutpattiWeb.verbReset()">${esc(t('重設全部篩選', 'Reset'))}</button>
        </div>

        ${
          visible.length === 0
            ? `<div class="empty-state">${esc(t('查無符合條件的西夏語動詞。', 'No matching Tangut verbs found.'))}</div>`
            : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:12px;">${visible.map((e) => renderVerbCardWeb(e, { compact: false })).join('')}</div>`
        }

        ${
          list.length > visible.length
            ? `<div style="text-align:center;padding-top:6px;"><button type="button" class="btn-glass" onclick="window.VyutpattiWeb.verbMore()">${esc(t(`載入更多動詞（已顯示 ${visible.length} / ${list.length}）`, `Load more (${visible.length} / ${list.length})`))}</button></div>`
            : ''
        }`
            : ''
        }
      </div>`;

    outEl.innerHTML = html;
  }

  const BUD_CAT_META = {
    tantra: { zh: '密教', en: 'Tantra', color: '#f472b6', bg: 'rgba(244,114,182,0.13)' },
    madhyamaka: { zh: '中觀', en: 'Madhyamaka', color: '#34d399', bg: 'rgba(52,211,153,0.13)' },
    pramana: { zh: '因明量論', en: 'Pramāṇa', color: '#2dd4bf', bg: 'rgba(45,212,191,0.13)' },
    yogacara: { zh: '唯識法相', en: 'Yogācāra & Abhidharma', color: '#a78bfa', bg: 'rgba(167,139,250,0.13)' },
    vinaya: { zh: '戒律', en: 'Vinaya', color: '#fb923c', bg: 'rgba(251,146,60,0.13)' },
    meditation: { zh: '禪定', en: 'Meditation', color: '#38bdf8', bg: 'rgba(56,189,248,0.13)' },
    terms: { zh: '基本名相', en: 'Basic Terms', color: '#fbbf24', bg: 'rgba(251,191,36,0.13)' },
    texts: { zh: '經論', en: 'Scriptures', color: '#60a5fa', bg: 'rgba(96,165,250,0.13)' },
    common: { zh: '佛典常用詞', en: 'General Usage', color: '#94a3b8', bg: 'rgba(148,163,184,0.13)' },
  };
  const BUD_STYLE_META = {
    'bilingual-pair': { zh: '漢藏雙譯對照', en: 'Sino-Tibetan Pair', color: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)', border: 'var(--status-warn-border)' },
    'tibetan-calque': { zh: '藏式意譯詞', en: 'Tibetan Calque', color: 'var(--status-verified-fg)', bg: 'var(--status-verified-bg)', border: 'var(--status-verified-border)' },
    'sinitic-loan': { zh: '漢式音譯·直譯', en: 'Sinitic-Based', color: 'var(--status-info-fg)', bg: 'var(--status-info-bg)', border: 'var(--status-info-border)' },
    general: { zh: '佛教複合詞', en: 'Buddhist Compound', color: 'var(--tone-violet-fg)', bg: 'var(--tone-violet-bg)', border: 'var(--tone-violet-border)' },
  };
  const BUD_STATE = { query: '', style: 'all', status: 'all', cat: 'all', len: 'all', showAdvanced: false, visible: 36 };

  function normBudPhon(s) {
    if (LEX_CORE) return LEX_CORE.normalizeAsciiPhon(s);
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
      .toLowerCase()
      .trim();
  }

  async function loadBuddhistLexicon() {
    if (STATE.cache.buddhist) return STATE.cache.buddhist;
    try {
      const res = await fetchWithTimeout(webdataUrl('tangut_buddhist_lexicon.json'));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const raw = await res.json();
      const entries = Array.isArray(raw.entries) ? raw.entries : [];
      const byTangut = new Map();
      const searchIndex = entries.map((e) => {
        byTangut.set(e.t, e);
        const rawAll = [e.t, e.zh, e.lit || '', e.tib || '', e.skt || '', e.en || '', e.note || '', ...(e.src || [])].join(' ');
        return {
          entry: e,
          zhNorm: normLexZh(rawAll),
          phonNorm: normBudPhon([e.gx, e.ghc, e.tib || '', e.skt || '', e.en || ''].join(' ')),
        };
      });
      STATE.cache.buddhist = { meta: raw, entries, byTangut, searchIndex };
      return STATE.cache.buddhist;
    } catch (err) {
      console.warn('Buddhist lexicon optional load failed:', err);
      return null;
    }
  }

  function searchBuddhistWeb(q, limit) {
    const store = STATE.cache.buddhist;
    if (!store || !q) return [];
    const rawQ = String(q).trim();
    if (!rawQ) return [];
    const qZh = normLexZh(rawQ);
    const qPhon = normBudPhon(rawQ);
    const isTgt = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(rawQ);
    const scored = [];
    for (const item of store.searchIndex) {
      const e = item.entry;
      let sc = 0;
      if (e.t === rawQ) sc = 1000;
      else if (isTgt) {
        if (e.t.includes(rawQ)) sc = 600 + (e.t.startsWith(rawQ) ? 80 : 0) - Array.from(e.t).length * 4;
        else if (rawQ.includes(e.t)) sc = 480 + Array.from(e.t).length * 20;
      } else {
        const zhHead = normLexZh(e.zh + ' ' + (e.lit || ''));
        if (qZh && zhHead === qZh) sc = 900;
        else if (qZh && zhHead.includes(qZh)) sc = 520 + (zhHead.startsWith(qZh) ? 60 : 0);
        else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) sc = 380;
        else if (qZh && item.zhNorm.includes(qZh)) sc = 220;
      }
      if (sc > 0) {
        if (e.ma2022) sc += 25;
        if (!e.inHan) sc += 15;
        sc += Math.min(e.freq || 1, 40);
        scored.push({ e, sc });
      }
    }
    scored.sort((a, b) => b.sc - a.sc);
    return scored.slice(0, limit || 8).map((x) => x.e);
  }

  function renderBuddhistCardWeb(e, opts) {
    const compact = Boolean(opts && opts.compact);
    const store = STATE.cache.buddhist;
    const cm = BUD_CAT_META[e.cat] || BUD_CAT_META.common;
    const sm = BUD_STYLE_META[e.st] || BUD_STYLE_META.general;
    const cLen = Array.from(e.t).length;
    const borderCol = e.st === 'bilingual-pair' ? 'var(--status-warn-border)' : 'var(--border-hairline)';
    const bgCol = e.st === 'bilingual-pair' ? 'var(--status-warn-bg)' : 'var(--bg-card)';

    const pairHtml =
      e.pair && e.pair.length
        ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-top:6px;margin-top:2px;border-top:1px solid var(--border-hairline);font-size:11.5px;">
            <span style="color:var(--status-warn-fg);">⇄ ${esc(t('漢藏對照異譯：', 'Paired Variant:'))}</span>
            ${e.pair
              .map((pt) => {
                const pe = store && store.byTangut.get(pt);
                const sub = pe ? (pe.lit || pe.zh.split('；')[0]) : '';
                const fn = compact ? `window.VyutpattiWeb.lookup('${escJsAttr(pt)}')` : `window.VyutpattiWeb.setBudQuery('${escJsAttr(pt)}')`;
                return `<button type="button" class="mini-act" style="display:inline-flex;align-items:center;gap:5px;border-color:var(--status-warn-border);background:var(--status-warn-bg);" onclick="${fn}"><span class="txg" style="font-size:15px;color:var(--text-primary);">${esc(pt)}</span>${sub ? `<span style="color:var(--text-secondary);font-size:11px;">${esc(sub)}</span>` : ''}</button>`;
              })
              .join('')}
          </div>`
        : '';

    const tibSktHtml =
      e.tib || e.skt || e.en
        ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:5px;font-size:11.5px;">
            ${e.tib ? `<span style="padding:1px 7px;border-radius:6px;background:var(--status-verified-bg);border:1px solid var(--status-verified-border);color:var(--status-verified-fg);font-family:var(--font-mono);"><span style="font-family:var(--font-sans);font-size:10px;opacity:.8;margin-right:4px;">藏</span>${esc(e.tib)}</span>` : ''}
            ${e.skt ? `<span style="padding:1px 7px;border-radius:6px;background:var(--tone-violet-bg);border:1px solid var(--tone-violet-border);color:var(--tone-violet-fg);font-style:italic;"><span style="font-style:normal;font-size:10px;opacity:.8;margin-right:4px;">梵</span>${esc(e.skt)}</span>` : ''}
            ${e.en ? `<span style="color:var(--text-secondary);">${esc(e.en)}</span>` : ''}
          </div>`
        : '';

    const hasDetails = !compact && Boolean(e.note || e.ex);
    const detailsLabel = e.note && e.ex
      ? t('展開語文學註記與語料例句 ▾', 'Philological note & corpus example ▾')
      : e.note
        ? t('展開語文學註記 ▾', 'Philological note ▾')
        : t('展開語料例句 ▾', 'Corpus example ▾');
    const detailsHtml = hasDetails
      ? `<details class="entry-details">
           <summary>${esc(detailsLabel)}</summary>
           <div style="display:flex;flex-direction:column;gap:7px;font-size:11.5px;">
             ${e.note ? `<div style="border-radius:8px;padding:6px 9px;background:var(--accent-soft);border:1px solid var(--border-accent);color:var(--text-secondary);line-height:1.55;">${esc(e.note)}</div>` : ''}
             ${e.ex ? `<div style="border-radius:8px;padding:6px 9px;background:var(--bg-inset);border:1px solid var(--border-hairline);"><div class="txg" style="font-size:14.5px;color:var(--text-primary);margin-bottom:2px;">${esc(e.ex.tangut)}</div><div style="color:var(--text-secondary);">${esc(e.ex.chinese)}</div>${e.ex.source ? `<div style="color:var(--text-muted);font-size:10.5px;margin-top:3px;">${esc(t('出處：', 'Source: '))}<span style="color:var(--accent);">${esc(e.ex.source)}</span></div>` : ''}</div>` : ''}
           </div>
         </details>`
      : '';

    const bSt = LEX_STATUS_META[e.status || ''] || null;
    const bStHtml = bSt ? `<span style="padding:2px 6px;border-radius:5px;font-size:10px;font-weight:500;background:${bSt.bg};color:${bSt.fg};border:1px solid ${bSt.border};" title="${esc(t('公開版脫敏審定層級', 'Public neutral verification tier'))}">${esc(t(bSt.zh, bSt.en))}</span>` : '';

    return `
      <div style="border-radius:12px;padding:12px 14px;background:${bgCol};border:1px solid ${borderCol};display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;min-width:0;">
            <span class="txg" style="font-size:${compact ? '23px' : '26px'};line-height:1.05;color:var(--text-primary);">${esc(e.t)}</span>
            ${renderSpeakBtnHtml(e.t, e.ghc || e.gx || '', { compact: true, label: '' })}
            ${bStHtml}
            <span style="padding:2px 6px;border-radius:5px;font-size:10px;font-weight:500;background:${sm.bg};color:${sm.color};border:1px solid ${sm.border};">${esc(t(sm.zh, sm.en))}</span>
            <span style="padding:2px 6px;border-radius:5px;font-size:10px;background:var(--bg-subtle);color:var(--text-secondary);border:1px solid var(--border-hairline);">${esc(t(cm.zh, cm.en))}</span>
            <span style="font-size:10px;font-family:var(--font-mono);color:var(--text-muted);">${cLen}${esc(t('音節', ' syl'))}</span>
          </div>
          <div style="display:inline-flex;gap:4px;flex-shrink:0;">
            ${renderCiteBtnHtml({ kind: 'buddhist', headword: e.t })}
            <button type="button" class="mini-act" style="color:var(--accent);" data-vaction="lookup" data-varg="${esc(e.t)}">${esc(t('查辭書', 'Dict'))}</button>
            <button type="button" class="mini-act" data-vaction="copy" data-varg="${esc(e.t)}">${esc(t('複製', 'Copy'))}</button>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;font-family:var(--font-mono-philology);">
          ${e.gx ? `<span><span style="color:var(--text-muted);">GX </span><span class="ipa" style="color:var(--accent);">${esc(e.gx)}</span></span>` : ''}
          ${e.ghc ? `<span><span style="color:var(--text-muted);">GHC </span><span class="ipa" style="color:var(--text-secondary);">${esc(e.ghc)}</span></span>` : ''}
          ${e.lit ? `<span style="font-family:var(--font-sans);color:var(--status-warn-fg);">${esc(t('字面：', 'Lit: '))}${esc(e.lit)}</span>` : ''}
        </div>
        <div>
          <div style="font-size:13.5px;font-weight:500;color:var(--text-primary);line-height:1.5;">${esc(e.zh)}</div>
          ${tibSktHtml}
        </div>
        ${pairHtml}
        ${detailsHtml}
      </div>`;
  }

  function renderBuddhistWorkspace(outEl) {
    const store = STATE.cache.buddhist;
    if (!store) {
      outEl.innerHTML = `<div class="empty-state">${esc(t('正在載入《西夏語佛教詞彙庫》…', 'Loading Tangut Buddhist Lexicon…'))}</div>`;
      loadBuddhistLexicon().then(() => {
        if (STATE.lexMode === 'buddhist') renderBuddhistWorkspace(outEl);
      });
      return;
    }
    const meta = store.meta;
    const q = BUD_STATE.query.trim();
    const hasActiveSearch = Boolean(
      q || BUD_STATE.style !== 'all' || BUD_STATE.status !== 'all' || BUD_STATE.cat !== 'all' || BUD_STATE.len !== 'all'
    );
    const list = hasActiveSearch && LEX_CORE
      ? LEX_CORE.filterAndRankBuddhistEntries(store.searchIndex, {
          query: q,
          style: BUD_STATE.style,
          status: BUD_STATE.status,
          cat: BUD_STATE.cat,
          len: BUD_STATE.len,
        })
      : [];
    const visible = list.slice(0, BUD_STATE.visible);

    const styleTabs = [
      ['all', t(`全部 (${meta.totalEntries})`, `All (${meta.totalEntries})`)],
      ['bilingual-pair', t('漢藏雙譯對照', 'Sino-Tibetan Pairs')],
      ['tibetan-calque', t('藏式意譯詞', 'Tibetan Calques')],
      ['sinitic-loan', t('漢式音譯·直譯', 'Sinitic-Based')],
      ['general', t('佛教複合詞', 'Buddhist Compounds')],
    ];
    const quickChips = [
      ['出有壞 𗯵𘟣𗰛', '𗯵𘟣𗰛'],
      ['金剛 𗍥𘟙', '金剛'],
      ['比丘 𗩴𗄈', '比丘'],
      ['阿修羅', '阿修羅'],
      ['空行母', '空行'],
      ['秘密主', '秘密主'],
      ['正理 tshad ma', '正理'],
      ['明滿 𗭼𘏋', '明滿'],
    ];
    const catsHtml = Object.keys(BUD_CAT_META)
      .filter((k) => (meta.categories && meta.categories[k]) > 0)
      .map((k) => {
        const cm = BUD_CAT_META[k];
        const act = BUD_STATE.cat === k;
        return `<button type="button" class="mini-act ${act ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setBudCat('${escJsAttr(k)}')">${esc(t(cm.zh, cm.en))} (${meta.categories[k]})</button>`;
      })
      .join('');
    const budAdvCount = (BUD_STATE.cat !== 'all' ? 1 : 0) + (BUD_STATE.len !== 'all' ? 1 : 0);

    const html = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span style="font-size:14.5px;font-weight:600;color:var(--accent);">${esc(t('《西夏語佛教詞彙庫》', 'Tangut Buddhist Lexicon'))}</span>
            <span class="micro-badge" style="color:var(--text-secondary);">${meta.totalEntries} ${esc(t('詞條', 'terms'))} · ${esc(t('藏', 'Tib'))} ${meta.withTibetan} · ${esc(t('梵', 'Skt'))} ${meta.withSanskrit}</span>
          </div>
          <details class="info-inline-details" style="margin:0;">
            <summary>${esc(t('ⓘ 編纂說明 ▾', 'ⓘ About ▾'))}</summary>
            <div class="info-inline-body">${esc(t(`針對目前公開出版的西夏文辭書多以世俗文獻為主、佛教術語與多音節複合詞收錄偏少的檢索困境而編製。現收錄 ${Number(meta.totalEntries || 0).toLocaleString()} 條西夏語佛教詞彙，涵蓋密教、中觀、因明量論、唯識法相、戒律、禪定與基本名相等，附 GX/GHC 擬音及藏文 Wylie／梵文 IAST 對照。`, `Compiled to address the limited coverage of Buddhist terminology and polysyllabic compounds in existing published Tangut dictionaries. Indexes ${Number(meta.totalEntries || 0).toLocaleString()} Tangut Buddhist terms across Tantra, Madhyamaka, Pramāṇa, Yogācāra, Vinaya, Meditation, and basic terms, with GX/GHC readings and Tibetan Wylie / Sanskrit IAST equivalents.`))}${meta.freqBasis ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border-hairline);color:var(--text-muted);font-size:11px;">${esc(t(meta.freqBasis.zh, meta.freqBasis.en))}</div>` : ''}</div>
          </details>
        </div>

        <div class="lex-search-card" style="display:block;">
          <div class="lex-input-shell" style="display:flex;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--accent);flex-shrink:0;"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="bud-search-input" class="txg" type="search" value="${esc(BUD_STATE.query)}" placeholder="${esc(t('檢索西夏文佛教複合詞（如 𗯵𘟣𗰛、𗍥𘟙）、漢文術語（如 出有壞、空行母、秘密主）、藏文 Wylie（如 bcom ldan、rdo rje）、梵文（如 vajra）或擬音…', 'Search Tangut Buddhist compounds, Chinese terms, Tibetan Wylie, Sanskrit IAST, or GX/GHC readings…'))}" oninput="window.VyutpattiWeb.setBudQuery(this.value, true)" />
            ${q ? `<button type="button" class="mini-act" onclick="window.VyutpattiWeb.setBudQuery('')">✕</button>` : ''}
          </div>
          <div class="quick-row" style="display:flex;margin-top:8px;">
            <span>${esc(t('常用檢索：', 'Quick:'))}</span>
            ${quickChips.map(([lb, qv]) => `<button type="button" class="quick-chip txg" onclick="window.VyutpattiWeb.setBudQuery('${escJsAttr(qv)}')">${esc(lb)}</button>`).join('')}
          </div>
          ${renderRecentStripHtml('buddhist', 'window.VyutpattiWeb.setBudQuery')}
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;font-size:11.5px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
              <span style="color:var(--text-muted);">${esc(t('譯經體系：', 'Tradition:'))}</span>
              ${styleTabs.map(([id, lb]) => `<button type="button" class="mini-act ${BUD_STATE.style === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setBudStyle('${id}')">${esc(id === 'all' ? t('全部', 'All') : lb)}</button>`).join('')}
              <span style="color:var(--text-muted);margin-left:6px;">${esc(t('審定：', 'Status:'))}</span>
              ${[
                ['all', t('全部', 'All')],
                ['verified', `${t('已審定', 'Verified')}${meta.statusCounts ? ` (${meta.statusCounts.verified})` : ''}`],
                ['scholarly', `${t('文獻引證', 'Scholarly')}${meta.statusCounts ? ` (${meta.statusCounts.scholarly})` : ''}`],
                ['draft', `${t('待核初稿', 'Draft')}${meta.statusCounts ? ` (${meta.statusCounts.draft})` : ''}`],
              ].map(([id, lb]) => `<button type="button" class="mini-act ${BUD_STATE.status === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setBudStatus('${id}')">${esc(lb)}</button>`).join('')}
            </div>
            <button type="button" class="mini-act ${BUD_STATE.showAdvanced || budAdvCount > 0 ? 'is-active' : ''}" onclick="window.VyutpattiWeb.toggleBudAdv()">${esc(t('進階篩選', 'Filters'))}${budAdvCount > 0 ? ` (${budAdvCount})` : ''} ${BUD_STATE.showAdvanced ? '▴' : '▾'}</button>
          </div>
          ${BUD_STATE.showAdvanced ? `
          <div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:8px;font-size:11px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;">
              <span style="color:var(--text-muted);">${esc(t('佛學門類：', 'Domain:'))}</span>
              <button type="button" class="mini-act ${BUD_STATE.cat === 'all' ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setBudCat('all')">${esc(t('全部門類', 'All'))}</button>
              ${catsHtml}
            </div>
            <div style="display:inline-flex;align-items:center;gap:4px;">
              <span style="color:var(--text-muted);">${esc(t('字長：', 'Length:'))}</span>
              ${[['all', t('全部', 'All')], ['2', t('2字', '2')], ['3', t('3字', '3')], ['4+', t('4+字', '4+')]].map(([id, lb]) => `<button type="button" class="mini-act ${BUD_STATE.len === id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setBudLen('${id}')">${esc(lb)}</button>`).join('')}
            </div>
          </div>` : ''}
        </div>

        ${
          hasActiveSearch
            ? `
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--text-muted);">
          <span>${esc(t(`符合條件的佛教詞條：${list.length} 條`, `Matching Buddhist entries: ${list.length}`))}</span>
          <button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiWeb.budReset()">${esc(t('重設篩選', 'Reset'))}</button>
        </div>

        ${
          visible.length === 0
            ? `<div class="empty-state">${esc(t('查無符合條件的西夏語佛教詞條，請更換關鍵字或重設篩選。', 'No matching Buddhist entries found.'))}</div>`
            : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:12px;">${visible.map((e) => renderBuddhistCardWeb(e, { compact: false })).join('')}</div>`
        }

        ${
          list.length > visible.length
            ? `<div style="text-align:center;padding-top:6px;"><button type="button" class="btn-glass" onclick="window.VyutpattiWeb.budMore()">${esc(t(`載入更多佛教詞條（已顯示 ${visible.length} / ${list.length}）`, `Load more (${visible.length} / ${list.length})`))}</button></div>`
            : ''
        }`
            : ''
        }
      </div>`;

    outEl.innerHTML = html;
  }

  async function loadPhilologyExt() {
    if (STATE.cache.philExt) return STATE.cache.philExt;
    try {
      const raw = await fetchGzJson(webdataUrl('tangut_philology_ext.json.gz'));
      const byChar = new Map();
      const byId = new Map();
      const byCangjie = new Map();
      const byTongyin = new Map();
      const byPolyPinyin = new Map();
      const cMap = (raw && raw.c) || {};
      const xiazangTib = (raw && raw.xiazangTib) || {};
      const gongExamples = (raw && raw.gong2025 && raw.gong2025.r21_aw && raw.gong2025.r21_aw.examples) || {};
      for (const ch of Object.keys(cMap)) {
        const arr = cMap[ch];
        if (!Array.isArray(arr) || arr.length < 6) continue;
        const [recons, ids, rhymes, syl, glyph, rads, enMeta = []] = arr;
        const rec = {
          ch,
          gx: recons[0] || '',
          ghc: recons[1] || '',
          kyc: recons[2] || '',
          miyake: recons[3] || '',
          nishida: recons[4] || '',
          sof: recons[5] || '',
          poly: recons[6] || '',
          polyPinyin: recons[7] || '',
          lfw: ids[0] || '',
          kycId: ids[1] || '',
          sofId: ids[2] || '',
          nisId: ids[3] || '',
          hanLoc: ids[4] || '',
          tyGroup: rhymes[0] || '',
          newTy: rhymes[1] || '',
          oldTy: rhymes[2] || '',
          wh: rhymes[3] || '',
          whFq: rhymes[4] || '',
          whby: rhymes[5] || '',
          hb: rhymes[6] || '',
          hbFq: rhymes[7] || '',
          cp: syl[0] || '',
          ci: syl[1] || '',
          cm: syl[2] || '',
          v1: syl[3] || '',
          v2: syl[4] || '',
          cf: syl[5] || '',
          grade: syl[6] || '',
          tense: syl[7] || '',
          tone: syl[8] || '',
          rhymeCls: syl[9] || '',
          xiaoyun: syl[10] || '',
          ids: glyph[0] || '',
          comp: glyph[1] || '',
          cangjie: glyph[2] || '',
          n4522: glyph[3] || '',
          strokes: glyph[4] || '',
          four: glyph[5] || '',
          radUnicode: rads[0] || '',
          radXiaHan: rads[1] || '',
          radKyc: rads[2] || '',
          radHan: rads[3] || '',
          enMeaning: enMeta[0] || '',
          enKeyword: enMeta[1] || '',
          enPos: enMeta[2] || '',
          enPhonClass: enMeta[3] || '',
          tibSenses: (xiazangTib[ch] && Array.isArray(xiazangTib[ch].s)) ? xiazangTib[ch].s : [],
          gong2025Note: gongExamples[ch] || '',
        };
        byChar.set(ch, rec);
        for (const idVal of [rec.kycId, rec.sofId, rec.nisId]) {
          if (idVal) byId.set(idVal.toUpperCase(), ch);
        }
        if (rec.cangjie) {
          for (const part of rec.cangjie.toLowerCase().split('/')) {
            const p = part.trim();
            if (!p) continue;
            if (!byCangjie.has(p)) byCangjie.set(p, []);
            byCangjie.get(p).push(ch);
          }
        }
        if (rec.tyGroup) {
          if (!byTongyin.has(rec.tyGroup)) byTongyin.set(rec.tyGroup, []);
          byTongyin.get(rec.tyGroup).push(ch);
        }
        if (rec.polyPinyin) {
          for (const part of rec.polyPinyin.split('/')) {
            const p = part.trim().toLowerCase();
            if (!p) continue;
            if (!byPolyPinyin.has(p)) byPolyPinyin.set(p, []);
            byPolyPinyin.get(p).push(ch);
          }
        }
      }
      STATE.cache.philExt = { byChar, byId, byCangjie, byTongyin, byPolyPinyin, totalChars: byChar.size };
      return STATE.cache.philExt;
    } catch {
      return null;
    }
  }

  async function loadCangjieTable() {
    if (STATE.cache.cangjie) return STATE.cache.cangjie;
    try {
      const raw = await fetchGzJson(webdataUrl('tangut_cangjie.json.gz'));
      const pairs = Array.isArray(raw && raw.pairs) ? raw.pairs : [];
      const roots = (raw && raw.roots) || {};
      const byChar = new Map();
      for (const [code, ch] of pairs) {
        if (!byChar.has(ch)) byChar.set(ch, []);
        byChar.get(ch).push(code);
      }
      for (const list of byChar.values()) {
        list.sort((a, b) => a.length - b.length || a.localeCompare(b));
      }
      STATE.cache.cangjie = {
        version: (raw && raw.version) || '',
        count: pairs.length,
        chars: (raw && raw.chars) || byChar.size,
        roots,
        pairs,
        byChar,
      };
      return STATE.cache.cangjie;
    } catch {
      return null;
    }
  }

  const EN_POS_LABELS = {
    N: 'N 名詞',
    V: 'V 動詞',
    ADJ: 'ADJ 形容詞',
    ADV: 'ADV 副詞',
    T: 'T 音譯字',
    NUM: 'NUM 數詞',
    PRO: 'PRO 代詞',
    AUX: 'AUX 虛詞',
    MEAS: 'MEAS 量詞',
    P: 'P 介詞',
    GEN: 'GEN 屬格',
    CONJ: 'CONJ 連詞',
  };

  function getPhilologyExtTocMeta(ch, prefix) {
    const ext = STATE.cache.philExt;
    if (!ext) return null;
    const r = ext.byChar.get(ch);
    if (!r) return null;
    const charRec = STATE.cache.charMap ? STATE.cache.charMap.get(ch) : null;
    const enMain = r.enMeaning || (charRec && charRec.en) || '';
    const reconCount = [r.gx, r.poly || r.polyPinyin, r.ghc, r.kyc, r.miyake, r.nishida, r.sof].filter(Boolean).length;
    const idCount = [r.lfw, r.kycId, r.sofId, r.nisId, r.hanLoc].filter(Boolean).length;
    const cjCodes = r.cangjie ? r.cangjie.split('/').map((x) => x.trim()).filter(Boolean) : [];
    return {
      ch,
      prefix,
      hasEn: Boolean(enMain || r.enPos || r.enKeyword),
      enPreview: enMain || r.enKeyword || '',
      reconCount,
      idCount,
      hasTongyin: Boolean(r.tyGroup || r.newTy || r.oldTy),
      tyPreview: r.tyGroup || r.newTy || r.oldTy || '',
      hasWenhai: Boolean(r.wh || r.whby || r.hb),
      whPreview: r.whby || r.wh || r.hb || '',
      hasCangjie: cjCodes.length > 0,
      cjPreview: cjCodes[0] || '',
    };
  }

  function renderPhilologyExtCard(ch, anchorPrefix) {
    const ext = STATE.cache.philExt;
    if (!ext) return '';
    const r = ext.byChar.get(ch);
    if (!r) return '';
    const pfx = anchorPrefix || '';

    const charRec = STATE.cache.charMap ? STATE.cache.charMap.get(ch) : null;
    const enMain = r.enMeaning || (charRec && charRec.en) || '';
    const posText = r.enPos ? (STATE.lang === 'en' ? r.enPos : EN_POS_LABELS[r.enPos] || r.enPos) : '';

    const reconItems = [
      { sch: 'gx202411', lbl: '龔勳 GX', val: r.gx, speakVal: r.gx },
      {
        sch: 'poly',
        lbl: '嚴實 poly 2026',
        val: r.poly || (r.polyPinyin ? `<${r.polyPinyin}>` : ''),
        speakVal: r.poly || '',
        sub: r.poly && r.polyPinyin ? `<${r.polyPinyin}>` : '',
        title: '嚴實（polyhedron）2026.11.12 党項語擬音與拼音（ngiam.cn）',
      },
      { sch: 'ghc', lbl: '龔煌城 GHC', val: r.ghc, speakVal: r.ghc },
      { sch: 'kyc', lbl: '克恰諾夫 2006', val: r.kyc, speakVal: r.kyc },
      { sch: 'miyake', lbl: '三宅英雄 2019', val: r.miyake, speakVal: r.miyake },
      { sch: 'nishida', lbl: '西田龍雄 1966', val: r.nishida, speakVal: r.nishida },
      { sch: 'sof', lbl: '索弗羅諾夫 1968', val: r.sof, speakVal: r.sof },
    ].filter((x) => x.val);
    const speakableCount = reconItems.filter((x) => x.speakVal && !/^\W*\?+\W*$/.test(x.speakVal)).length;

    const idItems = [
      ['LFW', r.lfw],
      ['Kychanov 2006', r.kycId],
      ['Sofronov 1968', r.sofId],
      ['西田 1966', r.nisId],
      ['韓小忙定位', r.hanLoc],
    ].filter(([, v]) => v);

    const sylParts = [
      r.cp ? `Cₚ=${r.cp}` : '',
      r.ci ? `Cᵢ=${r.ci}` : '',
      r.cm ? `Cₘ=${r.cm}` : '',
      r.v1 ? `V₁=${r.v1}` : '',
      r.v2 ? `V₂=${r.v2}` : '',
      r.cf ? `Cf=${r.cf}` : '',
      r.grade ? `${r.grade}等` : '',
      r.tense ? r.tense : '',
      r.tone ? `${r.tone}聲` : '',
      r.rhymeCls ? `韻類${r.rhymeCls}` : '',
      r.xiaoyun ? `小韻${r.xiaoyun}` : '',
    ].filter(Boolean);

    const tyPeers = r.tyGroup && ext.byTongyin.get(r.tyGroup) ? ext.byTongyin.get(r.tyGroup) : [];
    const tongyinItems = [
      r.tyGroup
        ? `<button type="button" class="quick-chip" style="padding:2px 8px;font-size:11.5px;border-color:rgba(231,201,138,0.4);color:var(--accent);" onclick="window.VyutpattiWeb.lookup('${escJsAttr(r.tyGroup)}')" title="${esc(t('點擊展開該《同音》小類全部同音字', 'Click to browse all homophones in this Tongyin group'))}">同音 ${esc(r.tyGroup)} (${tyPeers.length})</button>`
        : '',
      r.newTy ? `<span class="micro-badge">新版同音 ${esc(r.newTy)}</span>` : '',
      r.oldTy ? `<span class="micro-badge">舊版同音 ${esc(r.oldTy)}</span>` : '',
    ].filter(Boolean);

    const wenhaiItems = [
      r.wh ? `<span class="micro-badge">文海 ${esc(r.wh)}${r.whFq ? ' · ' + esc(r.whFq) : ''}</span>` : '',
      r.whby ? `<span class="micro-badge">文海寶韻 ${esc(r.whby)}</span>` : '',
      r.hb ? `<span class="micro-badge">合編 ${esc(r.hb)}${r.hbFq ? ' · ' + esc(r.hbFq) : ''}</span>` : '',
    ].filter(Boolean);

    const radItems = [
      r.radUnicode ? `Unicode ${r.radUnicode}` : '',
      r.radXiaHan ? `夏漢 ${r.radXiaHan}` : '',
      r.radKyc ? `夏俄英漢 ${r.radKyc}` : '',
      r.radHan ? `韓詞典 ${r.radHan}` : '',
    ].filter(Boolean);

    const cjCodes = r.cangjie ? r.cangjie.split('/').map((x) => x.trim()).filter(Boolean) : [];
    const cjRowHtml = cjCodes.length
      ? `<div${pfx ? ` id="${esc(pfx)}-cangjie"` : ''} class="lex-anchor" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;"><span style="font-size:11.5px;color:var(--text-muted);">${esc(t('西夏倉頡：', 'Tangut Cangjie: '))}</span>${cjCodes
          .map(
            (code) =>
              `<button type="button" class="quick-chip" style="padding:1px 7px;font-size:11px;font-family:ui-monospace,SFMono-Regular,monospace;" onclick="window.VyutpattiWeb.openCangjie('${escJsAttr(code)}')" title="${esc(t('點擊在西夏倉頡輸入法中試打此碼', 'Open in Tangut Cangjie IME'))}">${esc(code)}</button>`,
          )
          .join('')}</div>`
      : '';

    const enBannerHtml =
      enMain || r.enPos || r.enKeyword
        ? `<div${pfx ? ` id="${esc(pfx)}-en"` : ''} class="en-gloss-banner lex-anchor">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
              <span style="font-size:11px;font-weight:600;color:#7dd3fc;">${esc(t('英文釋義 EN', 'English Gloss'))}</span>
              ${enMain ? `<span style="font-size:13.5px;font-weight:500;color:var(--text-primary);">${esc(enMain)}</span>` : ''}
              ${posText ? `<span class="micro-badge" style="background:rgba(125,211,252,0.14);color:#7dd3fc;border-color:rgba(125,211,252,0.28);">${esc(posText)}</span>` : ''}
              ${r.enKeyword && r.enKeyword.toLowerCase() !== enMain.toLowerCase() ? `<span class="micro-badge">key: ${esc(r.enKeyword)}</span>` : ''}
              ${r.enPhonClass ? `<span style="font-size:11px;color:var(--text-muted);">· ${esc(r.enPhonClass)}</span>` : ''}
            </div>
            <a href="https://github.com/C27Ezx/TangutTranslator" target="_blank" rel="noopener noreferrer" style="font-size:10.5px;color:var(--text-muted);text-decoration:none;">
              TangutTranslator (tangut.info) ↗
            </a>
          </div>`
        : '';

    const tibBannerHtml =
      r.tibSenses && r.tibSenses.length
        ? `<div class="en-gloss-banner" style="margin-top:6px;background:rgba(167,139,250,0.07);border-color:rgba(167,139,250,0.24);">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
              <span style="font-size:11px;font-weight:600;color:#c4b5fd;">${esc(t('夏藏佛典單字對譯', 'Tibetan Gloss (Xiazang)'))}</span>
              ${r.tibSenses.slice(0, 6).map((s) => `<span class="micro-badge" style="background:rgba(167,139,250,0.12);color:var(--text-primary);border-color:rgba(167,139,250,0.26);">${s.w ? `<code style="color:#c4b5fd;">${esc(s.w)}</code>` : ''}${s.w && s.z ? ' · ' : ''}${s.z ? esc(s.z) : ''}</span>`).join('')}
            </div>
          </div>`
        : '';

    const gongNoteHtml = r.gong2025Note
      ? `<div style="font-size:11.5px;color:#fcd34d;margin:6px 0 8px;"><strong>${esc(t('龔勳 (2025) R.21 考證：', 'Gong (2025) R.21 Note: '))}</strong>${esc(r.gong2025Note)}</div>`
      : '';

    const otherGlyphMeta = [
      r.ids ? `<span><strong style="color:var(--text-muted);font-weight:500;">IDS：</strong><span class="txg" style="font-size:14px;">${esc(r.ids)}</span></span>` : '',
      r.comp ? `<span><strong style="color:var(--text-muted);font-weight:500;">${esc(t('部件：', 'Parts: '))}</strong><span class="txg" style="font-size:14px;">${esc(r.comp)}</span></span>` : '',
      r.n4522 ? `<span><strong style="color:var(--text-muted);font-weight:500;">N4522：</strong><code>${esc(r.n4522)}</code></span>` : '',
      r.strokes ? `<span><strong style="color:var(--text-muted);font-weight:500;">${esc(t('筆畫：', 'Strokes: '))}</strong>${esc(r.strokes)}</span>` : '',
      radItems.length ? `<span><strong style="color:var(--text-muted);font-weight:500;">${esc(t('四體系部首：', 'Radicals: '))}</strong><span class="txg">${esc(radItems.join(' · '))}</span></span>` : '',
    ].filter(Boolean);

    return `
      <div${pfx ? ` id="${esc(pfx)}"` : ''} data-philology-card="1" class="glass-box lex-anchor" style="margin:14px 0 0;padding:14px 16px;border-color:rgba(231,201,138,0.22);background:rgba(231,201,138,0.03);">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--accent);">
            <span class="txg" style="font-size:20px;color:var(--text-primary);">${esc(ch)}</span>
            <span>${esc(t('音韻快速導覽', 'Phonology Quick Guide'))}</span>
            ${speakableCount >= 2 ? `<button type="button" class="speak-btn compact" data-char="${esc(ch)}" title="${esc(t('依序朗讀各家擬音，直觀對比發音差異（點擊單一卡片亦可單獨試聽）', 'Play all scholars sequentially to compare pronunciations (or click any card)'))}" onclick="window.VyutpattiWeb.speakCompareAll(this)">${ICONS.volume}${ICONS.loader}${ICONS.stop}<span class="compare-lbl-idle">${esc(t('逐家對比朗讀', 'Compare Audio'))}</span><span class="compare-lbl-stop">${esc(t('停止對比', 'Stop'))}</span></button>` : ''}
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
            <a href="https://www.ngiam.cn/tangut/tangut_phone20260416.html" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:var(--text-muted);text-decoration:none;">
              ${esc(t('嚴實 (polyhedron · ngiam.cn) ↗', 'Yan Shi (polyhedron · ngiam.cn) ↗'))}
            </a>
            <a href="https://voue.cn" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:var(--text-muted);text-decoration:none;">
              ${esc(t('Abinius/Tangut (voue.cn) ↗', 'Abinius/Tangut (voue.cn) ↗'))}
            </a>
          </div>
        </div>
        ${enBannerHtml}
        ${tibBannerHtml}
        ${gongNoteHtml}
        ${reconItems.length ? `<div${pfx ? ` id="${esc(pfx)}-recon"` : ''} class="lex-anchor" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:6px;margin-bottom:10px;">
          ${reconItems.map((item) => {
            const canSpeak = Boolean(item.speakVal && !/^\W*\?+\W*$/.test(item.speakVal));
            const baseTitle = item.title || (item.lbl + ': ' + item.val);
            const tip = canSpeak ? `${baseTitle} — ${t('點擊朗讀此家擬音', 'Click to hear this reconstruction')}` : baseTitle;
            return `<button type="button" class="recon-card${canSpeak ? '' : ' is-disabled'}"${canSpeak ? ` data-scholar="${esc(item.sch)}" data-char="${esc(ch)}" data-reading="${esc(item.speakVal)}" data-label="${esc(item.lbl)}" onclick="window.VyutpattiWeb.speakScholarCard(this)"` : ' disabled'} title="${esc(tip)}"><div class="recon-card-head"><span class="recon-card-lbl">${esc(item.lbl)}</span>${canSpeak ? `<span class="recon-card-ico">${ICONS.volume}${ICONS.loader}${ICONS.stop}</span>` : ''}</div><div style="display:flex;align-items:baseline;gap:5px;flex-wrap:wrap;"><span class="ipa" style="font-size:13px;color:var(--text-primary);font-weight:500;">${esc(item.val)}</span>${item.sub ? `<span style="font-size:10.5px;font-family:ui-monospace,SFMono-Regular,monospace;color:var(--text-muted);">${esc(item.sub)}</span>` : ''}</div></button>`;
          }).join('')}
        </div>` : ''}
        ${sylParts.length ? `<div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:8px;"><strong style="color:var(--text-muted);font-weight:500;">${esc(t('音節結構：', 'Syllable: '))}</strong><span class="ipa">${esc(sylParts.join(' · '))}</span></div>` : ''}
        ${idItems.length ? `<div${pfx ? ` id="${esc(pfx)}-ids"` : ''} class="lex-anchor" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;"><span style="font-size:11.5px;color:var(--text-muted);">${esc(t('編號：', 'IDs: '))}</span>${idItems.map(([k, v]) => `<span class="micro-badge">${esc(k)}: <strong>${esc(v)}</strong></span>`).join('')}</div>` : ''}
        ${tongyinItems.length ? `<div${pfx ? ` id="${esc(pfx)}-tongyin"` : ''} class="lex-anchor" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;"><span style="font-size:11.5px;color:var(--text-muted);">${esc(t('《同音》：', 'Tongyin: '))}</span>${tongyinItems.join('')}</div>` : ''}
        ${wenhaiItems.length ? `<div${pfx ? ` id="${esc(pfx)}-wenhai"` : ''} class="lex-anchor" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;"><span style="font-size:11.5px;color:var(--text-muted);">${esc(t('《文海寶韻》：', 'Wenhai Baoyun: '))}</span>${wenhaiItems.join('')}</div>` : ''}
        ${cjRowHtml}
        ${otherGlyphMeta.length ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:11.5px;color:var(--text-secondary);">${otherGlyphMeta.join('')}</div>` : ''}
      </div>`;
  }

  const DICT_ASSIST_MODES = ['general', 'draw', 'radical', 'similar', 'chinese'];
  function syncLexModeButtons(mode) {
    ALL_LEX_MODES.forEach((m) => {
      const active = m === mode || (m === 'general' && DICT_ASSIST_MODES.includes(mode));
      document.getElementById('lmode-' + m)?.classList.toggle('is-active', active);
    });
    document.getElementById('lmode-general-assist')?.classList.toggle('is-active', mode === 'general');
  }

  async function initLexicon(presetQuery, presetMode) {
    const statusEl = document.getElementById('lex-status');
    const inputEl = document.getElementById('lex-input');
    if (presetMode && ALL_LEX_MODES.includes(presetMode)) {
      STATE.lexMode = presetMode;
      syncLexModeButtons(presetMode);
    }
    if (presetQuery !== undefined && inputEl && !SELF_CONTAINED_MODES.includes(STATE.lexMode)) {
      inputEl.value = presetQuery;
    }

    if (!lexReady) {
      if (statusEl) {
        statusEl.textContent = t('正在載入韓小忙《西夏文詞典》（25,209 詞條）、李範文《簡明夏漢字典》、《文海》索引與 742 部件…', 'Loading Han Xiaomang (25,209), Li Fanwen, Wenhai (3,070) & 742-radical index…');
      }
      try {
        await Promise.all([loadHanIndex(), loadRadicals(), loadChars(), loadWords(), loadCorpus(), loadWenhai(), loadPhilologyExt(), loadBuddhistLexicon(), loadVerbDict()]);
        lexReady = true;
        updateReadyStatusText();
      } catch (err) {
        if (statusEl) statusEl.textContent = 'Error: ' + err.message;
        return;
      }
    }

    if (STATE.lexMode === 'wenhai' && presetQuery) {
      const q = String(presetQuery).trim();
      if (/^[LlPpMmZz平雜杂]\d{1,2}(?:\.[12]|[AaBb])/.test(q)) wenhaiApplyRef(q);
      else if (/^[Ll]?\d{1,4}$/.test(q)) wenhaiApplyLfw(q);
      else wenhaiApplyChar(q);
    }

    runLexiconSearch();
    if (inputEl && !presetQuery && !SELF_CONTAINED_MODES.includes(STATE.lexMode)) inputEl.focus();
  }

  function buildOnlineCitationText(opts) {
    if (window.VyutpattiCitation && typeof window.VyutpattiCitation.buildEntryCitation === 'function') {
      const res = window.VyutpattiCitation.buildEntryCitation({
        ...opts,
        appVersion: (PROJECT_STATS && PROJECT_STATS.appVersion) || '1.55.0',
      });
      return {
        stableId: res.stableId,
        text: getLang() === 'en' ? res.plainTextEn : res.plainTextZh,
      };
    }
    const label = [opts.headword, opts.title, opts.entryId, opts.page].filter(Boolean).join(' · ');
    return {
      stableId: `vyutpatti:${opts.kind || 'entry'}`,
      text: `${label} — Vyutpatti (DOI: 10.5281/zenodo.25386035)`,
    };
  }

  function renderCiteBtnHtml(opts) {
    const c = buildOnlineCitationText(opts);
    const errHref =
      window.VyutpattiCitation && typeof window.VyutpattiCitation.buildErratumUrl === 'function'
        ? safeHttpUrl(window.VyutpattiCitation.buildErratumUrl(opts))
        : '';
    return (
      `<button type="button" class="mini-act" title="${esc(t('複製條目引文', 'Copy entry citation') + ' · ' + c.stableId)}" onclick="window.VyutpattiWeb.copy('${escJsAttr(c.text)}', this)">${esc(t('複製引文', 'Cite'))}</button>` +
      (errHref
        ? `<a class="mini-act" style="text-decoration:none;opacity:0.78;" href="${esc(errHref)}" target="_blank" rel="noopener noreferrer" title="${esc(t('回報此條目勘誤', 'Report erratum') + ' · ' + c.stableId)}">${esc(t('勘誤', 'Erratum'))}</a>`
        : '')
    );
  }

  function showScanToast(label) {
    const el = document.getElementById('lex-scan-toast');
    if (!el) return;
    el.style.display = 'block';
    el.innerHTML = `
      <div class="scan-toast">
        <span>${esc(t('原書掃描頁（' + label + '）受出版物版權保護，Vyutpatti 不公開分發掃描圖檔。若您合法持有原書並已自製本機 SQLite 掃描庫，請於本機完整版「設定 → 儲存空間」自行匯入查閱。', 'Original scanned pages (' + label + ') are copyright-protected and not distributed by Vyutpatti. Users who own legal copies may import their own local SQLite scan pack via Settings → Storage in the desktop app.'))}</span>
        <span style="display:inline-flex;gap:8px;align-items:center;">
          <a class="mini-act" style="color:var(--accent);" href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener">${esc(t('本機安裝 →', 'Local Setup →'))}</a>
          <button type="button" class="mini-act" onclick="document.getElementById('lex-scan-toast').style.display='none'">✕</button>
        </span>
      </div>`;
  }

  function showLocalReviewToast(actionLabel) {
    const el = document.getElementById('lex-scan-toast');
    if (!el) return;
    el.style.display = 'block';
    el.innerHTML = `
      <div class="scan-toast">
        <span>${esc(t('「' + actionLabel + '」為本機完整版專屬功能：下載並安裝本機版 Vyutpatti，即可自行審校修訂「詞典預標註 Draft」、重新標註並一鍵寫入您的個人西夏語語料庫與 grammar_kb.json 知識庫。', '"' + actionLabel + '" requires the local Vyutpatti desktop app: install locally to proofread Draft glosses, re-gloss, and save human-verified entries into your own corpus & grammar KB.'))}</span>
        <span style="display:inline-flex;gap:8px;align-items:center;">
          <a class="mini-act" style="color:var(--accent);" href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener">${esc(t('下載本機版 →', 'Install Local App →'))}</a>
          <button type="button" class="mini-act" onclick="document.getElementById('lex-scan-toast').style.display='none'">✕</button>
        </span>
      </div>`;
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  let DICT_GLOSS_SEQ = 0;
  const DICT_GLOSS_STORE = new Map();

  function renderDictExampleItem(ex, gmap, ezLabel) {
    const et = (ex.et || ex.tangut || '').trim();
    const ez = (ex.ez || ex.chinese || '').trim();
    const cit = (ex.citation || ex.book || '').trim();
    const pre = lookupPregloss(et, gmap); // [tokens, ft]

    if (pre && Array.isArray(pre[0]) && pre[0].length) {
      const gid = 'dg_' + (++DICT_GLOSS_SEQ);
      const gObj = { n: '', ex: et, t: pre[0], ft: pre[1] || ez };
      DICT_GLOSS_STORE.set(gid, gObj);
      const toks = gObj.t
        .map(
          (tk) => `
          <div class="gloss-tok">
            <button type="button" class="tok-btn txg" style="font-size:18px;" title="${esc(t('點擊查詞', 'Look up'))}" onclick="window.VyutpattiWeb.lookup('${escJsAttr(tk[0])}')">${esc(tk[0])}</button>
            <span class="t-phon ipa" style="font-size:12.5px;">${esc(tk[1])}</span>
            <span class="t-gl" style="font-size:11.5px;">${renderAbLeipzigText(tk[2])}</span>
          </div>`
        )
        .join('');
      return `
        <div class="han-ex-card">
          <div class="han-ex-top">
            <span style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:7px;">
              <span class="draft-badge" title="${esc(t('機器自動預標註初稿（V4 MLX），尚未經人工語文學審定，引用前請人工核校', 'Machine-generated pre-gloss draft (V4 MLX); not human-verified'))}">${esc(t('機器預標註 Machine · V4 MLX', 'Machine · V4 MLX'))}</span>
              <span style="font-size:11px;color:var(--text-muted);">${esc(t('自動模型初稿，尚未經人工語文學審定；下載本機版可自行校訂入庫', 'Machine draft, not human-verified; install desktop app to proofread & commit'))}</span>
              ${cit ? `<span style="font-family:ui-monospace,SFMono-Regular,monospace;">${esc(cit)}</span>${renderTierBadgeHtml(classifyTangutTier(cit, false), true)}` : ''}
            </span>
            <span style="display:inline-flex;align-items:center;gap:4px;">
              ${renderSpeakBtnHtml(et, '', { compact: true, label: t('朗讀', 'Speak') })}
              <button type="button" class="ex-act-verify" title="${esc(t('需本機安裝版審定入庫', 'Requires local app to verify'))}" onclick="window.VyutpattiWeb.promptLocalReview('${escJsAttr(t('審定並入庫', 'Verify to Corpus'))}')">${ICONS.checkCircle}<span>${esc(t('審定', 'Verify'))}</span></button>
              <button type="button" class="ex-act-regloss" title="${esc(t('需本機安裝版重新標註', 'Requires local app to re-gloss'))}" onclick="window.VyutpattiWeb.promptLocalReview('${escJsAttr(t('重新標註', 'Re-gloss'))}')">${ICONS.sparkles}<span>${esc(t('重標', 'Re-gloss'))}</span></button>
            </span>
          </div>
          <div class="dict-gloss-box">
            <div class="dict-gloss-bar">
              <span>${esc(t('文A Leipzig Gloss（自動初稿）', 'Leipzig Gloss (Unverified Draft)'))}</span>
              <span style="display:inline-flex;flex-wrap:wrap;gap:5px;">
                <button type="button" class="mini-act" onclick="window.VyutpattiWeb.toggleDictRaw('${gid}')">&lt;/&gt; ${esc(t('原始碼', 'Raw'))}</button>
                <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportDictGloss('${gid}','obsidian',this)">Obsidian</button>
                <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportDictGloss('${gid}','latex',this)">LaTeX</button>
                <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportDictGloss('${gid}','typst',this)">Typst</button>
                <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportDictGloss('${gid}','txt',this)">TXT</button>
              </span>
            </div>
            <div class="han-ex-et txg" style="font-size:16.5px;">${esc(et)}</div>
            <div class="gloss-row" style="padding:2px 0 6px;gap:16px;">${toks}</div>
            ${gObj.ft ? `<div style="font-size:12.5px;font-style:italic;color:var(--text-secondary);">“${esc(gObj.ft)}”</div>` : ''}
            <pre id="raw-${gid}" class="dict-gloss-raw" style="display:none;"></pre>
          </div>
          ${ez ? `<div class="han-ex-ez"><span style="color:var(--text-muted);margin-right:6px;">${esc(ezLabel)}</span>${esc(ez)}</div>` : ''}
        </div>`;
    }

    return `
      <div class="han-ex-card">
        <div class="han-ex-top">
          <span style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;">
            <span style="font-family:ui-monospace,SFMono-Regular,monospace;">${esc(cit)}</span>
            ${cit ? renderTierBadgeHtml(classifyTangutTier(cit, false), true) : ''}
          </span>
          <span style="display:inline-flex;align-items:center;gap:5px;">
            ${et ? renderSpeakBtnHtml(et, '', { compact: true, label: t('朗讀', 'Speak') }) : ''}
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.copy('${escJsAttr(et)}', this)">${esc(t('複製原句', 'Copy'))}</button>
          </span>
        </div>
        ${et ? `<div class="han-ex-et txg">${esc(et)}</div>` : ''}
        ${ez ? `<div class="han-ex-ez"><span style="color:var(--text-muted);margin-right:6px;">${esc(ezLabel)}</span>${esc(ez)}</div>` : ''}
      </div>`;
  }

  function renderHanEntryCard(hw, rec, gmap, anchorPrefix) {
    const d = rec.d || {};
    const vbs = d.vb || [];
    const hanScan = (rec.hs && rec.hs[0]) ? rec.hs[0][0] : '';
    const hanExtra = rec.hs && rec.hs.length > 1 ? ` +${rec.hs.length - 1}` : '';
    const liScan = rec.ls || '';
    const isHead = rec.t === 'head';
    const pfx = anchorPrefix || '';

    // Build ONLY non-empty metadata items (100% identical to native HanDictEntryCard)
    const metaItems = [];
    if (d.ic) metaItems.push({ k: t('声类·序号', 'Initial / No.'), v: d.ic, mono: true });
    if (rec.rh) metaItems.push({ k: t('韵', 'Rhyme'), v: rec.rh, mono: true });
    if (rec.rd || rec.gx) {
      const val =
        rec.rd && rec.gx && rec.rd !== rec.gx
          ? `${rec.rd}${t('（拟音表 ' + rec.gx + '）', ' (GX ' + rec.gx + ')')}`
          : rec.gx || rec.rd;
      metaItems.push({ k: t('拟音', 'Reading'), v: val, accent: true, ipa: true });
    }
    if (rec.ct) metaItems.push({ k: t('汉字对音', 'Chin. Transcr.'), v: rec.ct });
    if (rec.st) metaItems.push({ k: t('笔画', 'Strokes'), v: rec.st, mono: true });
    if (rec.fc) metaItems.push({ k: t('四角号码', 'Four-Corner'), v: rec.fc, mono: true });
    if (rec.kls && rec.kls !== '— / — / —') metaItems.push({ k: 'K / L / S', v: rec.kls, mono: true });
    if (d.rad) metaItems.push({ k: t('偏旁', 'Radicals'), v: String(d.rad).replace(/\?(?=[左右上下中全])/g, ' · '), txg: true });

    const metaGridHtml = metaItems.length
      ? `<div class="han-meta-grid">${metaItems
          .map(
            (m) =>
              `<div class="han-meta-item"><span class="han-meta-k">${esc(m.k)}</span><span class="han-meta-v${m.ipa ? ' ipa' : ''}${m.txg ? ' txg' : ''}" style="${m.accent ? 'color:var(--accent);' : ''}${m.mono ? 'font-family:ui-monospace,SFMono-Regular,monospace;' : ''}">${esc(m.v)}</span></div>`
          )
          .join('')}</div>`
      : '';

    const hanEzLbl = t('韓氏釋文：', 'Han gloss: ');
    const sensesHtml = (d.sn || [])
      .map((sn, sIdx) => {
        const exs = (sn.examples || [])
          .map((ex) => renderDictExampleItem(ex, gmap, hanEzLbl))
          .join('');
        return `
          <div${pfx ? ` id="${esc(pfx)}-sense-${sIdx}"` : ''} class="han-sense-blk lex-anchor">
            <div class="han-sense-head"><span style="color:var(--accent);margin-right:5px;">${esc(sn.num || '')}</span>${esc(sn.text || '')}</div>
            ${exs}
          </div>`;
      })
      .join('');

    const comps = d.cp || [];
    const compsHtml = comps.length
      ? `<div${pfx ? ` id="${esc(pfx)}-compounds"` : ''} class="lex-anchor" style="display:flex;flex-direction:column;gap:10px;padding-top:10px;border-top:1px solid var(--border-hairline);">
          <div class="han-note-line"><span class="han-note-lab">${esc(t('词（收錄複詞 ' + comps.length + ' 條）', 'Compounds (' + comps.length + ')'))}</span></div>
          ${comps
            .map((cp, cIdx) => {
              const cpHw = cp.headword || cp.word || '';
              const cpSenses = (cp.senses || [])
                .map((s) => {
                  const cexs = (s.examples || [])
                    .map((ex) => renderDictExampleItem(ex, gmap, hanEzLbl))
                    .join('');
                  return `
                    <div class="han-sense-blk">
                      ${s.text ? `<div class="han-sense-head" style="font-size:12.5px;"><span style="color:var(--accent);margin-right:4px;">${esc(s.num || '')}</span>${esc(s.text)}</div>` : ''}
                      ${cexs}
                    </div>`;
                })
                .join('');
              const flatExs =
                !cpSenses && (cp.examples || []).length
                  ? (cp.examples || []).map((ex) => renderDictExampleItem(ex, gmap, hanEzLbl)).join('')
                  : '';
              return `
                <div${pfx ? ` id="${esc(pfx)}-comp-${cIdx}"` : ''} class="han-comp-card lex-anchor">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:4px;">
                    ${cpHw ? `<button type="button" class="tok-btn txg" style="font-size:18px;" onclick="window.VyutpattiWeb.lookup('${escJsAttr(cpHw)}')">【${esc(cpHw)}】</button>` : ''}
                    ${cpHw ? renderSpeakBtnHtml(cpHw, cp.gongReading || '', { compact: true, label: '' }) : ''}
                    ${cp.reading ? `<span class="ipa" style="color:var(--text-secondary);font-size:12.5px;">${esc(cp.reading)}</span>` : ''}
                    ${cp.gongReading ? `<span class="ipa" style="color:var(--accent);font-size:12px;">${esc(t('拟音表 ', 'GX '))}${esc(cp.gongReading)}</span>` : ''}
                    ${cp.gloss ? `<span style="font-size:12.5px;color:var(--text-secondary);">${esc(cp.gloss)}</span>` : ''}
                  </div>
                  ${cpSenses}${flatExs}
                </div>`;
            })
            .join('')}
        </div>`
      : '';

    const edNotesHtml = (d.en || []).length
      ? `<div${pfx ? ` id="${esc(pfx)}-notes"` : ''} class="lex-anchor">${d.en.map((n) => `<div class="han-note-line" style="color:var(--text-muted);font-size:12px;">${esc(n)}</div>`).join('')}</div>`
      : '';

    const typeStyle = isHead
      ? 'background:rgba(231,201,138,0.14);color:var(--accent);'
      : 'background:rgba(129,140,248,0.14);color:#a5b4fc;';

    return `
      <div${pfx ? ` id="${esc(pfx)}"` : ''} class="han-card lex-anchor">
        <div class="han-card-head">
          <div class="han-head-left">
            <button type="button" class="han-glyph txg" title="${esc(t('點擊複製', 'Click to copy'))}" onclick="window.VyutpattiWeb.copy('${escJsAttr(hw)}', this)">${esc(hw)}</button>
            ${renderSpeakBtnHtml(hw, rec.gx || '', { label: t('朗讀', 'Speak') })}
            <span class="han-type-badge" style="${typeStyle}">${esc(isHead ? t('單字', 'Glyph') : t('複詞', 'Compound'))}</span>
            ${vbs.map((b) => `<span class="han-verify-badge">${esc(b)}</span>`).join('')}
          </div>
          <div class="han-head-btns">
            ${renderCiteBtnHtml({ kind: 'han', headword: hw, entryId: rec.kls || hw, page: rec.sp || hanScan || '' })}
            ${isHead ? `<button type="button" class="pill-sim" onclick="window.VyutpattiWeb.findSimilar('${escJsAttr(hw)}')">${ICONS.shapes}<span>${esc(t('形近字', 'Similar'))}</span></button>` : ''}
            ${isHead && STATE.cache.wenhai && STATE.cache.wenhai.byChar.has(hw) ? `<button type="button" class="pill-wenhai" onclick="window.VyutpattiWeb.openWenhai('${escJsAttr(hw)}')" title="${esc(t('於《文海》刻本影印定位此字', 'Open in Wenhai facsimile viewer'))}">${ICONS.scroll}<span>${esc(t('文海 ', 'Wenhai '))}${esc(STATE.cache.wenhai.byChar.get(hw).ref)}</span></button>` : ''}
            ${hanScan ? `<button type="button" class="pill-han" onclick="window.VyutpattiWeb.showScan('${escJsAttr(t('韓小忙 ', 'Han '))}${esc(hanScan)}')">${ICONS.fileImage}<span>${esc(t('韓小忙 ', 'Han '))}${esc(hanScan + hanExtra)}</span></button>` : ''}
            ${liScan ? `<button type="button" class="pill-li" onclick="window.VyutpattiWeb.showScan('${escJsAttr(t('李範文 ', 'Li '))}${esc(liScan)}')">${ICONS.fileImage}<span>${esc(t('李範文 ', 'Li '))}${esc(liScan)}</span></button>` : ''}
          </div>
        </div>

        ${metaGridHtml}

        ${rec.sh ? `<div${pfx ? ` id="${esc(pfx)}-shape"` : ''} class="han-note-line lex-anchor"><span class="han-note-lab">${esc(t('〔形〕', '[Form]'))}</span><span class="txg">${esc(rec.sh)}</span></div>` : ''}
        ${rec.ph ? `<div${pfx ? ` id="${esc(pfx)}-phon"` : ''} class="han-note-line lex-anchor"><span class="han-note-lab">${esc(t('〔音〕', '[Phon.]'))}</span><span class="txg ipa">${esc(rec.ph)}</span></div>` : ''}
        ${sensesHtml ? `<div${pfx ? ` id="${esc(pfx)}-senses"` : ''} class="lex-anchor" style="display:flex;flex-direction:column;gap:10px;"><div class="han-note-line"><span class="han-note-lab">${esc(t('〔义〕', '[Gloss]'))}</span></div>${sensesHtml}</div>` : rec.gs ? `<div${pfx ? ` id="${esc(pfx)}-senses"` : ''} class="han-note-line lex-anchor"><span class="han-note-lab">${esc(t('〔义〕', '[Gloss]'))}</span>${esc(rec.gs)}</div>` : ''}
        ${compsHtml}
        ${edNotesHtml}
        ${rec.sp ? `<div style="font-size:11px;color:var(--text-muted);text-align:right;font-family:ui-monospace,monospace;">${esc(rec.sp)}</div>` : ''}
      </div>`;
  }

  function renderLiEntryCard(hw, li, gmap, anchorId) {
    const liEzLbl = t('李氏釋文：', 'Li gloss: ');
    const exs = (li.ex || [])
      .map((ex) => renderDictExampleItem(ex, gmap, liEzLbl))
      .join('');
    return `
      <div${anchorId ? ` id="${esc(anchorId)}"` : ''} class="li-card lex-anchor">
        <div class="han-card-head">
          <div class="han-head-left">
            <span class="han-glyph txg" style="font-size:28px;">${esc(hw)}</span>
            ${renderSpeakBtnHtml(hw, '', { compact: true, label: t('朗讀', 'Speak') })}
            ${li.ln ? `<span class="micro-badge">LFW ${esc(li.ln)}</span>` : ''}
            ${li.fc ? `<span class="micro-badge">${esc(t('四角', '4C'))} ${esc(li.fc)}</span>` : ''}
            <span class="draft-badge" title="${esc(t('機器 OCR 辨識文本（未經逐條人工校對；請以原書頁碼為準）', 'Machine OCR transcription (mixocr-v4.9); not human-proofread'))}">Machine · mixocr-v4.9</span>
          </div>
          <div class="han-head-btns">
            ${renderCiteBtnHtml({ kind: 'li', headword: hw, entryId: li.ln ? 'L' + li.ln : hw, page: li.pg || '' })}
            ${STATE.cache.wenhai && STATE.cache.wenhai.byChar.has(hw) ? `<button type="button" class="pill-wenhai" onclick="window.VyutpattiWeb.openWenhai('${escJsAttr(hw)}')" title="${esc(t('於《文海》刻本影印定位此字', 'Open in Wenhai facsimile viewer'))}">${ICONS.scroll}<span>${esc(t('文海 ', 'Wenhai '))}${esc(STATE.cache.wenhai.byChar.get(hw).ref)}</span></button>` : ''}
            ${li.pg ? `<button type="button" class="pill-li" onclick="window.VyutpattiWeb.showScan('${escJsAttr(t('李範文 ', 'Li '))}${esc(li.pg)}')">${ICONS.fileImage}<span>${esc(t('李範文 ', 'Li '))}${esc(li.pg)}</span></button>` : ''}
          </div>
        </div>
        ${li.ph ? `<div class="han-note-line ipa" style="color:#7dd3fc;">${esc(li.ph)}</div>` : ''}
        ${li.cn ? `<div class="han-note-line" style="color:var(--text-primary);">${esc(li.cn)}</div>` : ''}
        ${li.en ? `<div class="han-note-line" style="color:var(--text-secondary);">${esc(li.en)}</div>` : ''}
        ${exs}
      </div>`;
  }

  function setLexBadge(id, count) {
    const el = document.getElementById(id);
    if (!el) return;
    if (count > 0) {
      el.style.display = '';
      el.textContent = String(count);
    } else {
      el.style.display = 'none';
    }
  }

  function renderLocalInstallCard(kind) {
    if (kind === 'grammar') {
      return `
        <div class="local-install-notice">
          <div style="font-size:14.5px;margin-bottom:6px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;"><strong>${esc(t('語法功能與語言學現象', 'Grammatical Functions & Linguistic Rules'))}</strong><span class="demo-pill">● ${esc(t('需安裝本機版', 'Desktop Local Only'))}</span></div>
          <div>${esc(t('本機完整版會自動比對您個人維護的 grammar_kb.json 語法規則（趨向前綴、動詞詞幹交替、人稱一致、格標記、連詞及閱讀器人工校定術語）。線上公開版不含個人語法知識庫，請下載本機版自行匯入專著與筆記。', 'The full local app cross-references your personal grammar_kb.json rules (directional prefixes, verb stem alternations, person agreement, case markers & reader-verified terms). Install locally to build your own grammar KB.'))}</div>
          <div style="margin-top:12px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            <a class="btn-glass primary" href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener">${esc(t('查看本機安裝方式 →', 'Local Setup Guide →'))}</a>
            <button type="button" class="btn-glass" onclick="window.VyutpattiWeb.setLexSection('dict')">${esc(t('返回辭書讀音與釋義', 'Back to Lexicon'))}</button>
          </div>
        </div>`;
    }
    return `
      <div class="local-install-notice" style="margin-bottom:14px;">
        <div style="font-size:14px;margin-bottom:4px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;"><strong>${esc(t('全語料庫對齊例句', 'Full Corpus Aligned Examples'))}</strong><span class="demo-pill">● ${esc(t('需安裝本機版', 'Desktop Local Only'))}</span></div>
        <div>${esc(t('完整跨專著與論文全語料庫檢索需安裝本機版並匯入您個人合法持有的文獻與筆記；線上版下方僅提供公開內附之《居庸關雲台東壁〈造塔功德記〉》（177 條審定萊比錫語料）作為範例展示。', 'Full cross-monograph corpus search requires local installation with your own imported scholarship. Below are live matches from the bundled open starter corpus (Juyongguan Inscription, 177 verified Leipzig clauses).'))}</div>
        <div style="margin-top:10px;">
          <a class="mini-act" href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener">${esc(t('本機安裝教學 →', 'Install Desktop App →'))}</a>
        </div>
      </div>`;
  }

  function renderCharCardsHtml(list, limit) {
    let html = '<div class="char-grid">';
    for (const c of list.slice(0, limit || 48)) {
      const cp = codePointHex(c.ch);
      html += `
        <div class="char-card">
          <div class="char-card-top">
            <button type="button" class="char-glyph txg" title="${esc(t('點擊複製西夏字', 'Click to copy glyph'))}" onclick="window.VyutpattiWeb.copy('${escJsAttr(c.ch)}', this)">${esc(c.ch)}</button>
            <div class="char-meta">
              <div class="char-phon">
                <span class="ipa" style="color:var(--accent)">${esc(c.gx || '—')}</span>
                ${c.ghc ? `<span class="ipa" style="color:var(--text-muted);font-size:12px;">GHC ${esc(c.ghc)}</span>` : ''}
                ${c._simScore ? `<span class="micro-badge" style="color:var(--emerald);">${esc(t('相似度', 'Sim'))} ${c._simScore}/6</span>` : ''}
              </div>
              <div class="char-ids">
                ${c.lfw ? `<span class="micro-badge">LFW ${esc(c.lfw)}</span>` : ''}
                ${c.four ? `<span class="micro-badge">${esc(t('四角', '4C'))} ${esc(c.four)}</span>` : ''}
                ${c.sea ? `<span class="micro-badge">${esc(t('韻', 'Rhyme'))} ${esc(c.sea)}</span>` : ''}
                <span class="micro-badge">${esc(cp)}</span>
              </div>
            </div>
          </div>
          <div class="char-glosses">
            ${c.cn ? `<div class="gl-cn">${esc(c.cn)}</div>` : ''}
            ${c.en ? `<div class="gl-en">${esc(c.en)}</div>` : ''}
          </div>
          <div class="char-actions">
            ${renderSpeakBtnHtml(c.ch, c.gx || '', { compact: true, label: t('朗讀', 'Speak') })}
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.lookup('${escJsAttr(c.ch)}')">${esc(t('綜合查詞', 'Lookup'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.findSimilar('${escJsAttr(c.ch)}')">${esc(t('找形近字', 'Similar'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.copy('${escJsAttr(c.ch)}', this)">${esc(t('複製', 'Copy'))}</button>
          </div>
        </div>`;
    }
    html += '</div>';
    return html;
  }

  async function runLexiconSearch() {
    if (!lexReady) return;
    const mySeq = ++lexSearchSeq;
    const inputEl = document.getElementById('lex-input');
    const outEl = document.getElementById('lex-results');
    const secBar = document.getElementById('lex-section-bar');
    if (!inputEl || !outEl) return;

    const rawQ = inputEl.value.trim();
    const hanIndex = STATE.cache.hanIndex;
    const hanByHw = STATE.cache.hanByHw;
    const radicals = STATE.cache.radicals;
    const chars = STATE.cache.chars;
    const charMap = STATE.cache.charMap;
    const words = STATE.cache.words;
    const corpus = STATE.cache.corpus;

    if (secBar) secBar.style.display = 'none';
    if (STATE.lexMode === 'general') syncGeneralRecentBar();
    const searchCard = document.querySelector('#view-lexicon .lex-search-card');
    const inputShell = document.querySelector('#view-lexicon .lex-input-shell');
    const quickRow = document.querySelector('#view-lexicon .quick-row');
    const hideWholeCard = ['buddhist', 'verbs', 'wenhai', 'chains', 'chart'].includes(STATE.lexMode);
    const hideSearch = SELF_CONTAINED_MODES.includes(STATE.lexMode);
    if (searchCard) searchCard.style.display = hideWholeCard ? 'none' : '';
    if (inputShell) inputShell.style.display = hideSearch ? 'none' : '';
    if (quickRow) quickRow.style.display = hideSearch ? 'none' : '';

    /* --- Mode 1b: 《西夏語佛教詞彙庫》 Tangut Buddhist Lexicon --- */
    if (STATE.lexMode === 'buddhist') {
      renderBuddhistWorkspace(outEl);
      return;
    }

    /* --- Mode 1c: 《西夏語動詞詞典》 Tangut Multi-Dimensional Verb Dictionary --- */
    if (STATE.lexMode === 'verbs') {
      renderVerbWorkspace(outEl);
      return;
    }

    /* --- Mode 5: Wenhai (《文海》) Facsimile Lookup & 97-Rhyme Browser --- */
    if (STATE.lexMode === 'wenhai') {
      renderWenhaiWorkspace(outEl);
      return;
    }

    /* --- Mode 6: Tangut Handwriting Lookup (mkpoli/tangut-input) --- */
    if (STATE.lexMode === 'draw' && window.VyutpattiMkpoli) {
      window.VyutpattiMkpoli.renderDraw(outEl, charMap);
      return;
    }

    /* --- Mode 7: Digital Wenhai Fanqie Chains --- */
    if (STATE.lexMode === 'chains' && window.VyutpattiMkpoli) {
      window.VyutpattiMkpoli.renderChains(outEl, charMap);
      return;
    }

    /* --- Mode 8: Tangut Rhyme Chart --- */
    if (STATE.lexMode === 'chart' && window.VyutpattiMkpoli) {
      window.VyutpattiMkpoli.renderChart(outEl, charMap);
      return;
    }

    /* --- Mode 2: Real 742-Radical & Component Lookup --- */
    if (STATE.lexMode === 'radical') {
      const posBtns = [
        { id: 'all', lb: t('全部位置', 'All') },
        { id: '左', lb: t('左偏旁', 'Left') },
        { id: '右', lb: t('右偏旁', 'Right') },
        { id: '上', lb: t('上偏旁', 'Top') },
      ];
      const filteredRads = radicals.filter((r) => {
        if (STATE.radPosFilter === '左') return r[2] > 0;
        if (STATE.radPosFilter === '右') return r[3] > 0;
        if (STATE.radPosFilter === '上') return r[4] > 0;
        return true;
      });
      const selRads = STATE.selectedRadicals;
      const radBar =
        `<div class="fc-keypad">` +
        posBtns.map((p) => `<button type="button" class="mini-act ${STATE.radPosFilter === p.id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setRadPos('${escJsAttr(p.id)}')">${esc(p.lb)}</button>`).join('') +
        (selRads.length ? `<span style="font-size:12px;color:var(--accent);">${esc(t('已選部件：', 'Selected:'))} <span class="txg" style="font-size:16px;">${esc(selRads.join(' '))}</span></span><button type="button" class="mini-act" onclick="window.VyutpattiWeb.clearRadicals()">${esc(t('清除部件', 'Clear'))}</button>` : `<span style="font-size:11.5px;color:var(--text-muted);">${esc(t('點擊下方 742 個西夏部件（可多選取交集），亦可於上方搜尋欄輸入四角號碼篩選：', 'Click any of the 742 Tangut radicals below (multi-select intersects):'))}</span>`) +
        `</div>` +
        `<div class="rad-grid">` +
        filteredRads
          .slice(0, 260)
          .map((r) => {
            const active = selRads.includes(r[0]);
            const cnt = STATE.radPosFilter === '左' ? r[2] : STATE.radPosFilter === '右' ? r[3] : STATE.radPosFilter === '上' ? r[4] : r[1];
            return `<button type="button" class="rad-btn txg ${active ? 'is-active' : ''}" onclick="window.VyutpattiWeb.toggleRadical('${escJsAttr(r[0])}')">${esc(r[0])}<span class="rc">${cnt}</span></button>`;
          })
          .join('') +
        `</div>`;

      const digits = rawQ.replace(/\D/g, '').slice(0, 6);
      const matches = hanIndex.filter((h) => {
        if (!h.isHead) return false;
        if (digits && !h.fc.replace('/', '').startsWith(digits)) return false;
        if (selRads.length) {
          for (const rc of selRads) {
            if (STATE.radPosFilter !== 'all') {
              if (!h.rad.includes(STATE.radPosFilter + rc) && !h.rad.includes(rc)) return false;
            } else if (!h.rad.includes(rc)) {
              return false;
            }
          }
        }
        return selRads.length > 0 || digits.length > 0;
      });

      const cards = matches.slice(0, 60).map((h) => {
        const c = charMap.get(h.hw);
        return {
          ch: h.hw,
          lfw: (h.kls.split('/')[1] || '').trim() || (c ? c.lfw : ''),
          four: h.fc || (c ? c.four : ''),
          gx: h.gx || h.rd || (c ? c.gx : ''),
          ghc: c ? c.ghc : '',
          sea: '',
          cn: h.gs || (c ? c.cn : ''),
          en: c ? c.en : '',
        };
      });
      outEl.innerHTML =
        radBar +
        (selRads.length || digits
          ? `<div class="res-section-title">${esc(t('符合部件條件之西夏字', 'Matching Tangut Glyphs'))} <span class="count-pill">${matches.length}</span></div>` +
            (cards.length ? renderCharCardsHtml(cards, 60) : `<div class="empty-state">${esc(t('無同時包含所選部件的西夏字', 'No glyphs contain all selected radicals'))}</div>`)
          : `<div class="empty-state">${esc(t('請點擊上方任一部件（例如 𘡅、𘠈、𘣘）即可列出所有含該部件的西夏字。', 'Click any radical above to list all matching Tangut glyphs.'))}</div>`);
      return;
    }

    /* --- Mode 3: Visual Similar Glyphs (Shared Radicals + Four-Corner Overlap) --- */
    if (STATE.lexMode === 'similar') {
      const tChars = extractTangutChars(rawQ);
      if (!tChars.length) {
        outEl.innerHTML = `<div class="empty-state">${esc(t('請輸入或透過右上角「在線西夏文輸入法」輸入 1 個西夏字（如 𗃣、𗫂、𘄴），系統將綜合「偏旁部件重疊」與「四角號碼」即時比對形近易混字。', 'Enter a Tangut glyph (e.g. 𗃣, 𗫂, 𘄴) to find visually similar glyphs by shared radicals & Four-Corner overlap.'))}</div>`;
        return;
      }
      const targetHw = tChars[0];
      const th = hanByHw.get(targetHw);
      const tc = charMap.get(targetHw);
      const targetFc = (th ? th.fc : tc ? tc.four : '').replace('/', '');
      const targetRads = new Set(extractTangutChars(th ? th.rad : ''));

      const scored = [];
      for (const h of hanIndex) {
        if (!h.isHead || h.hw === targetHw) continue;
        let score = 0;
        if (targetRads.size && h.rad) {
          for (const rc of extractTangutChars(h.rad)) {
            if (targetRads.has(rc)) score += 3;
          }
        }
        const hfc = (h.fc || '').replace('/', '');
        if (targetFc && hfc) {
          for (let i = 0; i < Math.min(targetFc.length, hfc.length, 6); i++) {
            if (targetFc[i] === hfc[i]) score += 1;
          }
        }
        if (score >= 4) {
          const c = charMap.get(h.hw);
          scored.push({
            ch: h.hw,
            lfw: (h.kls.split('/')[1] || '').trim() || (c ? c.lfw : ''),
            four: h.fc || (c ? c.four : ''),
            gx: h.gx || h.rd || (c ? c.gx : ''),
            ghc: c ? c.ghc : '',
            sea: '',
            cn: h.gs || (c ? c.cn : ''),
            en: c ? c.en : '',
            _simScore: Math.min(6, Math.round(score / 1.5)),
            _rawScore: score,
          });
        }
      }
      scored.sort((a, b) => b._rawScore - a._rawScore);
      const targetCard = {
        ch: targetHw,
        lfw: th ? (th.kls.split('/')[1] || '').trim() : tc ? tc.lfw : '',
        four: th ? th.fc : tc ? tc.four : '',
        gx: th ? th.gx || th.rd : tc ? tc.gx : '',
        ghc: tc ? tc.ghc : '',
        sea: '',
        cn: th ? th.gs : tc ? tc.cn : '',
        en: tc ? tc.en : '',
      };
      outEl.innerHTML =
        `<div class="res-section-title">${esc(t('目標字形', 'Target Glyph'))}</div>` +
        renderCharCardsHtml([targetCard], 1) +
        `<div class="res-section-title" style="margin-top:20px;">${esc(t('形近／易混西夏字（偏旁部件 ＋ 四角結構綜合比對）', 'Visually Similar / Confusable Tangut Glyphs'))} <span class="count-pill">${scored.length}</span></div>` +
        (scored.length ? renderCharCardsHtml(scored, 48) : `<div class="empty-state">${esc(t('未找到高度形近字。', 'No close structural matches found.'))}</div>`);
      return;
    }

    /* --- Mode 4: Chinese Semantic Jump --- */
    if (STATE.lexMode === 'chinese') {
      if (!rawQ) {
        outEl.innerHTML = `
          <div class="empty-state">
            <p style="margin:0 0 12px;color:var(--text-secondary);">${esc(t(`輸入任意繁體或簡體漢字詞義（如：佛、智慧、勝幢、口訣、消、遺），直接反查韓小忙《西夏文詞典》與 ${(PROJECT_STATS.counts.wordEntries || 19932).toLocaleString('en-US')} 複音詞：`, 'Enter any Traditional or Simplified Chinese meaning to jump directly to matching Tangut glyphs & compounds:'))}</p>
            <div class="chip-row">
              ${['佛', '智慧', '口訣', '勝幢', '法華', '天', '王', '善'].map((s) => `<button type="button" class="chip-btn" onclick="document.getElementById('lex-input').value='${s}';window.VyutpattiWeb.runLexicon();">${s}</button>`).join('')}
            </div>
          </div>`;
        return;
      }
      const qZh = foldZh(rawQ);
      const hitHan = hanIndex.filter((h) => h.isHead && h.gsFold.includes(qZh)).slice(0, 48);
      const cards = hitHan.map((h) => {
        const c = charMap.get(h.hw);
        return {
          ch: h.hw,
          lfw: (h.kls.split('/')[1] || '').trim() || (c ? c.lfw : ''),
          four: h.fc || (c ? c.four : ''),
          gx: h.gx || h.rd || (c ? c.gx : ''),
          ghc: c ? c.ghc : '',
          sea: '',
          cn: h.gs || (c ? c.cn : ''),
          en: c ? c.en : '',
        };
      });
      const hitWords = words.filter((w) => w.cnLow && w.cnLow.includes(qZh));
      let html = '';
      if (cards.length) {
        html += `<div class="res-section-title">${esc(t('對應西夏單字（韓小忙詞典）', 'Matching Tangut Glyphs'))} <span class="count-pill">${cards.length}</span></div>` + renderCharCardsHtml(cards, 48);
      }
      if (hitWords.length) {
        html += `<div class="res-section-title" style="margin-top:22px;">${esc(t('對應西夏複音詞', 'Matching Tangut Compounds'))} <span class="count-pill">${hitWords.length}</span></div><div class="word-list">`;
        for (const w of hitWords.slice(0, 40)) {
          html += `<div class="word-row"><button type="button" class="word-head txg" onclick="window.VyutpattiWeb.lookup('${escJsAttr(w.w)}')">${esc(w.w)}</button><div class="word-body"><div class="word-phon"><span class="ipa" style="color:var(--accent)">${esc(w.gx || '—')}</span>${w.ghc ? `<span class="ipa" style="color:var(--text-muted);font-size:12px;">GHC ${esc(w.ghc)}</span>` : ''}</div><div class="word-gloss"><span class="gl-cn">${esc(w.cn)}</span><span class="gl-en">${esc(w.en)}</span></div></div><span style="display:inline-flex;align-items:center;gap:6px;">${renderSpeakBtnHtml(w.w, w.gx || '', { compact: true, label: t('朗讀', 'Speak') })}<button type="button" class="mini-act" onclick="window.VyutpattiWeb.copy('${escJsAttr(w.w)}', this)">${esc(t('複製', 'Copy'))}</button></span></div>`;
        }
        html += '</div>';
      }
      outEl.innerHTML = html || `<div class="empty-state">${esc(t('未找到包含「' + rawQ + '」的西夏語詞條。', 'No Tangut entries found for "' + rawQ + '".'))}</div>`;
      return;
    }

    /* --- Mode 1: General Unified Lookup (Full-Width Han Xiaomang + Li Fanwen Cards!) --- */
    if (!rawQ) {
      setLexBadge('lsec-dict-cnt', 0);
      setLexBadge('lsec-corpus-cnt', 0);
      outEl.innerHTML = '';
      return;
    }
    pushRecentDebounced('general', rawQ, syncGeneralRecentBar);

    const tangutChars = extractTangutChars(rawQ);
    const qNoSpace = rawQ.replace(/\s+/g, '');
    const qLow = foldZh(rawQ);
    const qPhon = normPhon(rawQ);
    const digitsOnly = /^\d{1,6}$/.test(rawQ);
    const lfwMatch = rawQ.match(/^(?:l08[-:]?|lfw[-:]?|l|k|s)?(\d{3,4})$/i);

    const exactHan = [];
    const relatedHan = [];
    const matchedKwic = [];
    const philExt = STATE.cache.philExt;

    // 0. Direct Tongyin homophone group lookup (e.g. Ⅵ-101, Ⅸ-164)
    if (philExt && philExt.byTongyin.has(qNoSpace)) {
      const groupChars = philExt.byTongyin.get(qNoSpace) || [];
      const cards = groupChars.map((ch) => {
        const h = hanByHw.get(ch);
        const c = charMap.get(ch);
        const r = philExt.byChar.get(ch);
        return {
          ch,
          lfw: (r && r.lfw) || (c ? c.lfw : ''),
          four: (r && r.four) || (h ? h.fc : c ? c.four : ''),
          gx: (r && r.gx) || (h ? h.gx || h.rd : c ? c.gx : ''),
          ghc: (r && r.ghc) || (c ? c.ghc : ''),
          sea: r && r.newTy ? `新版 ${r.newTy}` : '',
          cn: (h && h.gs) || (c ? c.cn : ''),
          en: c ? c.en : '',
        };
      });
      setLexBadge('lsec-dict-cnt', cards.length);
      setLexBadge('lsec-corpus-cnt', 0);
      outEl.innerHTML =
        `<div class="res-section-title">${esc(t('《同音》同音小類：' + qNoSpace, 'Tongyin Homophone Group: ' + qNoSpace))} <span class="count-pill">${cards.length} ${esc(t('字', 'glyphs'))}</span></div>` +
        renderCharCardsHtml(cards, 120) +
        `<p class="table-note" style="margin-top:10px;">${esc(t('點擊任一西夏字即可檢視完整辭書釋義與七家擬音。數據來源：Abinius/Tangut (voue.cn) 與嚴實 (polyhedron · ngiam.cn)。', 'Click any Tangut glyph to open its full dictionary & 7-scholar reconstruction entry. Sources: Abinius/Tangut (voue.cn) & Yan Shi (polyhedron · ngiam.cn).'))}</p>`;
      return;
    }

    // 0b. Cross-dictionary ID (K0069 / S0392 / 306-001), Cangjie code, & Yan Shi <poly拼音> lookup
    if (tangutChars.length === 0 && philExt) {
      const upperQ = qNoSpace.toUpperCase();
      const polyExplicit =
        (qNoSpace.match(/^<([A-Za-z']+)>$/) && qNoSpace.match(/^<([A-Za-z']+)>$/)[1]) ||
        (qNoSpace.match(/^poly:([A-Za-z']+)$/i) && qNoSpace.match(/^poly:([A-Za-z']+)$/i)[1]);
      const idHitChar = philExt.byId.get(upperQ);
      if (polyExplicit) {
        const polyHits = philExt.byPolyPinyin.get(polyExplicit.toLowerCase());
        if (polyHits && polyHits.length) {
          for (const ch of polyHits.slice(0, 30)) {
            const h = hanByHw.get(ch);
            if (h) exactHan.push(h);
          }
        }
      } else if (idHitChar) {
        const h = hanByHw.get(idHitChar);
        if (h) exactHan.push(h);
      } else if (/^[a-z]{2,10}$/i.test(qNoSpace)) {
        const cjHits = philExt.byCangjie.get(qNoSpace.toLowerCase());
        if (cjHits && cjHits.length) {
          for (const ch of cjHits) {
            const h = hanByHw.get(ch);
            if (h) exactHan.push(h);
          }
        }
      }
    }

    if (tangutChars.length > 0) {
      for (const h of hanIndex) {
        if (h.hw === qNoSpace) exactHan.push(h);
        else if (tangutChars.length > 1 && tangutChars.includes(h.hw)) exactHan.push(h);
        else if (STATE.lexFuzzy && h.hw.includes(qNoSpace)) relatedHan.push(h);
      }
      if (corpus && corpus.gloss) {
        for (const g of corpus.gloss) {
          if (g.ex.includes(qNoSpace) || tangutChars.some((ch) => g.ex.includes(ch))) {
            matchedKwic.push(g);
            if (matchedKwic.length >= 16) break;
          }
        }
      }
    } else if (lfwMatch || digitsOnly) {
      const code = lfwMatch ? lfwMatch[1] : rawQ;
      for (const h of hanIndex) {
        const fcClean = h.fc.replace('/', '');
        if (h.klsLow.includes(code) || fcClean === rawQ || h.fc === rawQ) exactHan.push(h);
        else if (STATE.lexFuzzy && fcClean.startsWith(rawQ)) relatedHan.push(h);
        if (exactHan.length + relatedHan.length >= 30) break;
      }
    } else {
      const isAscii = /^[\x00-\x7F]+$/.test(rawQ);
      for (const h of hanIndex) {
        const hitExact = (qPhon && (h.gxNorm === qPhon || h.rdNorm === qPhon)) || (h.gsFold && h.gsFold === qLow);
        const hitSub =
          STATE.lexFuzzy &&
          ((h.gsFold && h.gsFold.includes(qLow)) ||
            (isAscii && qPhon.length >= 2 && (h.gxNorm.startsWith(qPhon) || h.rdNorm.startsWith(qPhon))));
        if (hitExact) exactHan.push(h);
        else if (hitSub) relatedHan.push(h);
        if (exactHan.length + relatedHan.length >= 30) break;
      }
      if (corpus && corpus.gloss) {
        for (const g of corpus.gloss) {
          if (foldZh(g.ft).includes(qLow) || g.t.some((tk) => normPhon(tk[1]) === qPhon || foldZh(tk[2]).includes(qLow))) {
            matchedKwic.push(g);
            if (matchedKwic.length >= 12) break;
          }
        }
      }
    }

    // Deduplicate by headword (preferring 'head' entries over redundant 1-char 'word' cross-ref stubs)
    const seenPrimaryHw = new Set();
    const dedupExact = [];
    for (const h of exactHan) {
      if (!seenPrimaryHw.has(h.hw)) {
        seenPrimaryHw.add(h.hw);
        dedupExact.push(h);
      }
    }
    const dedupRelated = [];
    for (const h of relatedHan) {
      if (!seenPrimaryHw.has(h.hw)) {
        seenPrimaryHw.add(h.hw);
        dedupRelated.push(h);
      }
    }

    const primaryList = (dedupExact.length ? dedupExact : dedupRelated).slice(0, 6);
    const compChips = (dedupExact.length ? dedupRelated : dedupRelated.slice(6)).slice(0, 36);
    const totalDictHits = dedupExact.length + dedupRelated.length;

    setLexBadge('lsec-dict-cnt', totalDictHits);
    setLexBadge('lsec-corpus-cnt', matchedKwic.length);

    // Fetch required dict shards + deduplicated pregloss shards on demand
    const neededSids = Array.from(new Set(primaryList.map((h) => h.sid)));
    if (neededSids.length) {
      outEl.innerHTML = `<div class="empty-state">${esc(t('正在載入韓小忙《西夏文詞典》與李範文《簡明夏漢字典》完整詞條…', 'Loading full Han Xiaomang & Li Fanwen dictionary entries…'))}</div>`;
      try {
        await Promise.all(neededSids.map(loadDictShard));
        if (mySeq !== lexSearchSeq) return;
        const neededPreSids = collectPrimaryExampleSids(primaryList);
        if (neededPreSids.length) {
          await Promise.all(neededPreSids.map(loadPreglossShard));
        }
      } catch (err) {
        outEl.innerHTML = `<div class="empty-state">Error: ${esc(err.message)}</div>`;
        return;
      }
      if (mySeq !== lexSearchSeq) return; // stale async lookup
    }

    let html = '';
    const showDict = STATE.lexSection === 'dict' || STATE.lexSection === 'all';
    const showGram = STATE.lexSection === 'grammar' || STATE.lexSection === 'all';
    const showCorp = STATE.lexSection === 'corpus' || STATE.lexSection === 'all';

    const tocHanMeta = [];
    const tocLiMeta = [];
    const tocExtMeta = [];
    let tocVerbCount = 0;
    let tocBudCount = 0;
    let hasDictOutline = false;

    if (showDict) {
      const verbHits = searchVerbsWeb(rawQ, 4);
      tocVerbCount = verbHits.length;
      const verbBoxHtml = verbHits.length
        ? `
          <div id="lex-verb-section" class="lex-anchor" style="border-radius:14px;padding:13px 14px;margin-bottom:16px;background:rgba(52,211,153,0.045);border:1px solid rgba(52,211,153,0.26);">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
              <div style="font-size:13px;font-weight:600;color:#6ee7b7;">⑂ ${esc(t(`西夏語動詞檢索 Verbinator 多維剖析（${verbHits.length} 條：意願性・及物性・詞幹交替・格框）`, `Tangut Verbinator Profile (${verbHits.length})`))}</div>
              <button type="button" class="mini-act" style="color:#6ee7b7;" onclick="window.VyutpattiWeb.openVerbsWith('${escJsAttr(rawQ)}')">${esc(t('在「西夏語動詞檢索 Verbinator」中檢索更多 →', 'Open in Tangut Verbinator →'))}</button>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:10px;">
              ${verbHits.map((v) => renderVerbCardWeb(v, { compact: true })).join('')}
            </div>
          </div>`
        : '';
      const budHits = searchBuddhistWeb(rawQ, 6);
      tocBudCount = budHits.length;
      const budBoxHtml = budHits.length
        ? `
          <div id="lex-buddhist-section" class="lex-anchor" style="border-radius:14px;padding:13px 14px;margin-bottom:16px;background:rgba(245,158,11,0.045);border:1px solid rgba(245,158,11,0.26);">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
              <div style="font-size:13px;font-weight:600;color:#fbbf24;">✦ ${esc(t(`《西夏語佛教詞彙庫》匹配（${budHits.length} 條佛教複合詞／漢藏雙譯）`, `Tangut Buddhist Lexicon Matches (${budHits.length})`))}</div>
              <button type="button" class="mini-act" style="color:#fbbf24;" onclick="window.VyutpattiWeb.openBuddhistWith('${escJsAttr(rawQ)}')">${esc(t('在《西夏語佛教詞彙庫》中檢索更多 →', 'Explore in Buddhist Lexicon →'))}</button>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:10px;">
              ${budHits.map((b) => renderBuddhistCardWeb(b, { compact: true })).join('')}
            </div>
          </div>`
        : '';
      const hanCards = [];
      const liCards = [];
      let topHanScan = '';
      let topLiScan = '';

      DICT_GLOSS_STORE.clear();
      for (const h of primaryList) {
        const shard = STATE.cache.shards.get(h.sid);
        if (!shard) continue;
        const gmap = shard.g || {};
        const rawRecs = shard.h[h.hw] || [];
        // If a real single-character 'head' entry exists, drop redundant 1-char 'word' cross-reference stubs (e.g. 见字头 ...)
        const hasHeadRec = rawRecs.some((r) => r.t === 'head');
        const hRecs = hasHeadRec ? rawRecs.filter((r) => r.t === 'head') : rawRecs;
        for (const rec of hRecs) {
          if (!topHanScan && rec.hs && rec.hs[0]) topHanScan = rec.hs[0][0];
          if (!topLiScan && rec.ls) topLiScan = rec.ls;
          const hIdx = hanCards.length;
          const prefix = 'lex-han-' + hIdx;
          hanCards.push(renderHanEntryCard(h.hw, rec, gmap, prefix));
          tocHanMeta.push({ hw: h.hw, rec: rec, prefix: prefix, idx: hIdx });
        }
        const lRecs = shard.l[h.hw] || [];
        for (const li of lRecs) {
          if (!topLiScan && li.pg) topLiScan = li.pg;
          const lIdx = liCards.length;
          const lid = 'lex-li-' + lIdx;
          liCards.push(renderLiEntryCard(h.hw, li, gmap, lid));
          tocLiMeta.push({ hw: h.hw, li: li, id: lid, idx: lIdx });
        }
      }

      if (hanCards.length || liCards.length) {
        hasDictOutline = true;
        const singleCharsToShow = Array.from(
          new Set(
            primaryList
              .map((h) => h.hw)
              .filter((hw) => Array.from(hw).length === 1 && STATE.cache.philExt && STATE.cache.philExt.byChar.has(hw)),
          ),
        ).slice(0, 2);
        const extCardsHtml = singleCharsToShow
          .map((ch, extIdx) => {
            const pfx = 'lex-ext-' + extIdx;
            const meta = getPhilologyExtTocMeta(ch, pfx);
            if (meta) tocExtMeta.push(meta);
            return renderPhilologyExtCard(ch, pfx);
          })
          .filter(Boolean)
          .join('');
        // 1. Always render 音韻快速導覽 FIRST, then Verbinator & Buddhist Lexicon below it
        if (extCardsHtml) {
          html += `<div style="margin-bottom:14px;">${extCardsHtml}</div>`;
        }
        if (verbBoxHtml) html += verbBoxHtml;
        if (budBoxHtml) html += budBoxHtml;
        html += `
          <div class="draft-tip-bar">
            <span><span class="draft-badge" style="margin-right:6px;">${esc(t('詞典預標註 Draft', 'Auto-Pre-Gloss Draft'))}</span>${esc(t('下方例句萊比錫標註為自動規則／詞典對齊初稿（Draft），尚未經人工語文學審定（有別於「居庸關西夏語語料庫」的人工審定的語料）。線上支援一鍵複製 Obsidian / LaTeX / Typst；如需自行審校修訂並寫入個人語料庫，請下載本機版 Vyutpatti。', 'Dictionary example glosses below are automated rule-based Drafts (not human-verified; compare human-verified clauses in the Juyongguan Tangut Corpus). Copy Obsidian / LaTeX / Typst online, or install the local desktop app to proofread and save verified entries into your own corpus.'))}</span>
            <a class="mini-act" style="color:var(--accent);" href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener">${esc(t('下載本機版 →', 'Desktop App →'))}</a>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;color:var(--text-primary);">
              <span style="color:var(--accent);display:inline-flex;align-items:center;">${ICONS.bookOpen}</span>
              <span>${esc(t('辭書讀音與釋義（韓小忙《西夏文詞典》＋ 李範文《簡明夏漢字典》）', 'Lexicon Readings & Definitions (Han Xiaomang + Li Fanwen)'))}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${topHanScan ? `<button type="button" class="pill-han" onclick="window.VyutpattiWeb.showScan('${escJsAttr(t('韓小忙 ', 'Han '))}${esc(topHanScan)}')">${ICONS.fileImage}<span>${esc(t('韓小忙原書頁 ', 'Han Scan '))}${esc(topHanScan)}</span></button>` : ''}
              ${topLiScan ? `<button type="button" class="pill-li" onclick="window.VyutpattiWeb.showScan('${escJsAttr(t('李範文 ', 'Li '))}${esc(topLiScan)}')">${ICONS.fileImage}<span>${esc(t('李範文原書頁 ', 'Li Scan '))}${esc(topLiScan)}</span></button>` : ''}
            </div>
          </div>`;

        if (hanCards.length) {
          html += `<div style="display:flex;flex-direction:column;gap:14px;">${hanCards.join('')}</div>`;
        }
        if (liCards.length) {
          html += `<div id="lex-li-section" class="res-section-title lex-anchor" style="margin-top:20px;color:#7dd3fc;">${esc(t('李範文《簡明夏漢字典》詞條與例句', 'Li Fanwen Concise Xia-Han Dictionary'))} <span class="count-pill">${liCards.length}</span></div>`;
          html += `<div style="display:flex;flex-direction:column;gap:12px;">${liCards.join('')}</div>`;
        }
        html += `
          <div style="margin-top:16px;padding:10px 14px;border-radius:10px;background:rgba(255,255,255,0.02);border:1px dashed var(--border-subtle);font-size:12px;color:var(--text-muted);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
            <span>${esc(t('其他字頭〔形〕／〔音〕／釋義提及「' + rawQ + '」的相關詞條（反切系聯、構字互證等全詞典 FTS5 反向檢索）：線上靜態版未開放，請安裝本機完整版 Vyutpatti 使用。', 'Reverse full-text mentions of "' + rawQ + '" in other headwords’ 〔形〕/〔音〕/glosses (fanqie & structural cross-references) require local SQLite FTS5 — available in the desktop Vyutpatti app.'))}</span>
            <a class="mini-act" style="color:var(--accent);" href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener">${esc(t('下載本機版 →', 'Desktop App →'))}</a>
          </div>`;
        const hasGlossHeadings = compChips.some((c) => c.hw && c.hw.endsWith('𗫂') && /者[：:]/.test(c.gs || ''));
        if (compChips.length) {
          const formatChipGloss = (gs) => {
            const s = sliceChars(gs || '', 16, true).trim();
            if (!s) return '';
            return /^[（(].*[）)]$/.test(s) ? s : `（${s}）`;
          };
          html += `<div id="lex-related-compounds" class="lex-anchor" style="margin-top:18px;">
            <div style="font-size:12px;color:var(--text-muted);margin-bottom:${hasGlossHeadings ? '6px' : '8px'};">${esc(
              hasGlossHeadings
                ? t('《合編》／《文海》「X𗫂」訓釋標題與關聯詞條（點擊可切換查詢）：', 'Hebian / Wenhai Gloss Headings ("X + 𗫂") & Related Entries (click to inspect):')
                : t('關聯構詞與複詞詞條（點擊可切換查詢）：', 'Related compounds & entries (click to inspect):')
            )}</div>
            ${
              hasGlossHeadings
                ? `<div style="font-size:11.5px;line-height:1.55;color:var(--text-secondary);background:rgba(212,168,83,0.06);border:1px solid rgba(212,168,83,0.22);border-radius:8px;padding:7px 10px;margin-bottom:10px;">${esc(
                    t(
                      '註：下列「X＋𗫂」詞條源自韓小忙《西夏文詞典》轉錄《合編》／《文海》的西夏文訓釋標題（仿漢文「X 者，Y 之謂也」釋義句式，𗫂 為主題標記 TOP），並非一般構詞意義上的複合詞；括號內為對應中文釋義。',
                      'Note: "X + 𗫂" entries below are Tangut gloss-definition headings ("X-TOP [means] ...") excerpted from the Hebian / Wenhai in Han Xiaomang’s dictionary (where 𗫂 is the topic marker =TOP), not lexical compounds; Chinese meanings are shown in parentheses.'
                    )
                  )}</div>`
                : ''
            }
            <div style="display:flex;flex-wrap:wrap;gap:7px;">
              ${compChips
                .map(
                  (c) => `<button type="button" class="quick-chip" title="${esc(c.gs || c.hw)}" style="padding:5px 11px;display:inline-flex;align-items:center;gap:5px;" onclick="window.VyutpattiWeb.lookup('${escJsAttr(c.hw)}')"><span class="txg" style="font-size:16px;color:var(--text-primary);">${esc(c.hw)}</span>${c.gs ? `<span style="color:var(--text-muted);font-size:11px;">${esc(formatChipGloss(c.gs))}</span>` : ''}</button>`
                )
                .join('')}
            </div>
          </div>`;
        }
      } else {
        if (verbBoxHtml) html += verbBoxHtml;
        if (budBoxHtml) html += budBoxHtml;
        // Fallback to tgt_data.db words if query was an English gloss
        const enChars = chars.filter((c) => c.enLow && c.enLow.includes(qLow)).slice(0, 24);
        const enWords = words.filter((w) => w.enLow && w.enLow.includes(qLow)).slice(0, 24);
        if (enChars.length || enWords.length) {
          if (enChars.length) html += `<div class="res-section-title">${esc(t('英文釋義對應單字', 'English Gloss Matches'))} <span class="count-pill">${enChars.length}</span></div>` + renderCharCardsHtml(enChars, 24);
          if (enWords.length) {
            html += `<div class="res-section-title" style="margin-top:18px;">${esc(t('英文釋義對應複詞', 'Compound Matches'))} <span class="count-pill">${enWords.length}</span></div><div class="word-list">`;
            for (const w of enWords) {
              html += `<div class="word-row"><button type="button" class="word-head txg" onclick="window.VyutpattiWeb.lookup('${escJsAttr(w.w)}')">${esc(w.w)}</button><div class="word-body"><div class="word-phon"><span class="ipa" style="color:var(--accent)">${esc(w.gx || '—')}</span></div><div class="word-gloss"><span class="gl-cn">${esc(w.cn)}</span><span class="gl-en">${esc(w.en)}</span></div></div>${renderSpeakBtnHtml(w.w, w.gx || '', { compact: true, label: t('朗讀', 'Speak') })}</div>`;
            }
            html += '</div>';
          }
        } else if (!verbBoxHtml && !budBoxHtml) {
          html += `<div class="empty-state">${esc(t('詞典中未找到「' + rawQ + '」的直接詞條。', 'No direct dictionary entry found for "' + rawQ + '".'))}</div>`;
        }
      }
    }

    if (html && !showGram && !showCorp) {
      html += `<div class="local-hint-foot">
        <span>${esc(t('需要原書高清掃描頁（5,602 頁）、個人語法規則庫與全語料庫對齊例句？', 'Need 5,602 original dictionary scan pages, personal grammar KB & full corpus KWIC?'))}</span>
        <a href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener" style="color:var(--accent);font-weight:500;">${esc(t('安裝本機完整版 ↗', 'Install Desktop Edition ↗'))}</a>
      </div>`;
    }

    if (showGram) {
      html += `<div id="lex-sec-grammar" class="lex-anchor" style="${html ? 'margin-top:24px;' : ''}">${renderLocalInstallCard('grammar')}</div>`;
    }

    if (showCorp) {
      html += `<div id="lex-sec-corpus" class="lex-anchor" style="${html ? 'margin-top:24px;' : ''}">${renderLocalInstallCard('corpus')}</div>`;
      if (matchedKwic.length) {
        html += `<div class="res-section-title">${esc(t('《居庸關》西夏語語料庫命中（KWIC）', 'Juyongguan Tangut Corpus Matches (KWIC)'))} <span class="count-pill">${matchedKwic.length}</span></div>`;
        html += '<div class="corpus-list">' + matchedKwic.map((g) => renderGlossCard(g, 3)).join('') + '</div>';
      }
    }

    if (hasDictOutline) {
      const tocInfo = buildLexTocHtml({
        hanMeta: tocHanMeta,
        liMeta: tocLiMeta,
        compChipsCount: compChips.length,
        hasGlossHeadings: compChips.some((c) => c.hw && c.hw.endsWith('𗫂') && /者[：:]/.test(c.gs || '')),
        extMeta: tocExtMeta,
        verbCount: tocVerbCount,
        buddhistCount: tocBudCount,
        showAllSections: STATE.lexSection === 'all',
        kwicCount: matchedKwic.length,
      });
      const collapsedClass = STATE.lexTocOpen ? '' : ' is-collapsed';
      const asideInner = STATE.lexTocOpen
        ? `<div class="lex-toc-head">
             <span class="lex-toc-head-title">${ICONS.listTree}<span>${esc(t('條目導航', 'Entry Outline'))}</span></span>
             <button type="button" class="lex-toc-icon-btn" title="${esc(t('收合側邊導航欄', 'Collapse outline sidebar'))}" onclick="window.VyutpattiWeb.toggleLexToc()">${ICONS.panelClose}</button>
           </div>
           ${tocInfo.treeHtml}`
        : `<button type="button" class="lex-toc-reopen" title="${esc(t('展開條目側邊導航欄', 'Expand entry outline sidebar'))}" onclick="window.VyutpattiWeb.toggleLexToc()">
             ${ICONS.panelOpen}
             <span style="writing-mode:vertical-rl;">${esc(t('導航', 'TOC'))}</span>
           </button>`;
      outEl.innerHTML = `
        <div class="lex-dict-layout">
          <div class="lex-toc-mobile-wrap">
            <button type="button" class="lex-toc-mobile-btn" onclick="window.VyutpattiWeb.toggleLexMobileToc()">
              <span class="lex-toc-head-title">${ICONS.listTree}<span>${esc(t('條目快速導航（音韻快速導覽 · 韓小忙 · 李範文）', 'Entry Outline (Phonology Quick Guide · Han · Li)'))}</span></span>
              <span id="lex-toc-mob-chev">▾</span>
            </button>
            <div id="lex-toc-mob-body" class="lex-toc-mobile-body" style="display:none;">${tocInfo.treeHtml}</div>
          </div>
          <aside id="lex-toc-aside" class="lex-toc-aside${collapsedClass}" aria-label="${esc(t('辭書條目導航', 'Lexicon Entry Outline'))}">${asideInner}</aside>
          <div class="lex-dict-main">${html}</div>
        </div>`;
      window._lexLastTocInfo = tocInfo;
      attachLexTocSpy(tocInfo.anchorIds);
    } else {
      disconnectLexTocSpy();
      outEl.innerHTML = html;
    }
  }

  let lexTocObserver = null;

  function disconnectLexTocSpy() {
    if (lexTocObserver) {
      lexTocObserver.disconnect();
      lexTocObserver = null;
    }
  }

  function trimLexPreview(text, maxLen) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    return sliceChars(s, maxLen, true);
  }

  function setLexTocActive(anchorId) {
    document.querySelectorAll('.lex-toc-btn[data-target]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-target') === anchorId);
    });
  }

  function attachLexTocSpy(anchorIds) {
    disconnectLexTocSpy();
    if (!anchorIds || !anchorIds.length || typeof IntersectionObserver === 'undefined') return;
    const targets = anchorIds.map((id) => document.getElementById(id)).filter(Boolean);
    if (!targets.length) return;
    lexTocObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length && visible[0].target && visible[0].target.id) {
          setLexTocActive(visible[0].target.id);
        }
      },
      { rootMargin: '-70px 0px -70% 0px', threshold: 0 }
    );
    targets.forEach((el) => lexTocObserver.observe(el));
  }

  function buildLexTocHtml(opts) {
    const anchorIds = [];
    let tree = '<div class="lex-toc-tree">';

    // 1. Phonology Quick Guide (音韻快速導覽) — Heading only (no nested sub-items)
    (opts.extMeta || []).forEach((item, extIdx) => {
      const p = item.prefix;
      anchorIds.push(p);
      tree += `<div class="lex-toc-group${extIdx > 0 ? ' lex-toc-sep' : ''}">`;
      tree += `<button type="button" class="lex-toc-btn is-root" data-target="${esc(p)}" style="color:var(--accent);" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(p)}')">
        <span class="lex-toc-trunc">${esc(t('音韻快速導覽', 'Phonology Quick Guide'))}</span>
        <span class="txg" style="font-size:15px;line-height:1;flex-shrink:0;">${esc(item.ch)}</span>
      </button>`;
      tree += `</div>`;
    });

    // 1b. Verbinator & Tangut Buddhist Lexicon (right below 音韻快速導覽)
    const hasExtBefore = (opts.extMeta || []).length > 0;
    if (opts.verbCount > 0) {
      anchorIds.push('lex-verb-section');
      tree += `<div class="lex-toc-group${hasExtBefore ? ' lex-toc-sep' : ''}">
        <button type="button" class="lex-toc-btn is-root" data-target="lex-verb-section" style="color:#6ee7b7;" onclick="window.VyutpattiWeb.lexJump('lex-verb-section')">
          <span class="lex-toc-trunc">${esc(t('西夏語動詞檢索 Verbinator', 'Tangut Verbinator'))}</span>
          <span class="lex-toc-cnt">${opts.verbCount}</span>
        </button>
      </div>`;
    }
    if (opts.buddhistCount > 0) {
      anchorIds.push('lex-buddhist-section');
      tree += `<div class="lex-toc-group${hasExtBefore || opts.verbCount > 0 ? ' lex-toc-sep' : ''}">
        <button type="button" class="lex-toc-btn is-root" data-target="lex-buddhist-section" style="color:#fbbf24;" onclick="window.VyutpattiWeb.lexJump('lex-buddhist-section')">
          <span class="lex-toc-trunc">${esc(t('《西夏語佛教詞彙庫》', 'Tangut Buddhist Lexicon'))}</span>
          <span class="lex-toc-cnt">${opts.buddhistCount}</span>
        </button>
      </div>`;
    }

    // 2. Han Xiaomang entries
    const hasExtBeforeHan = hasExtBefore || opts.verbCount > 0 || opts.buddhistCount > 0;
    (opts.hanMeta || []).forEach((item, hIdx) => {
      const p = item.prefix;
      const rec = item.rec || {};
      const d = rec.d || {};
      const senses = d.sn || [];
      const comps = d.cp || [];
      const edNotes = d.en || [];
      anchorIds.push(p);

      tree += `<div class="lex-toc-group${hasExtBeforeHan || hIdx > 0 ? ' lex-toc-sep' : ''}">`;
      tree += `<button type="button" class="lex-toc-btn is-root" data-target="${esc(p)}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(p)}')">
        <span class="lex-toc-trunc">${esc(t('韓小忙《西夏文詞典》', 'Han Xiaomang Dict.'))}</span>
        <span class="txg" style="font-size:15px;line-height:1;color:var(--accent);flex-shrink:0;">${esc(item.hw)}</span>
      </button>`;

      tree += `<div class="lex-toc-branch">`;
      if (rec.sh) {
        const sid = p + '-shape';
        anchorIds.push(sid);
        tree += `<button type="button" class="lex-toc-btn" data-target="${esc(sid)}" title="${esc(rec.sh)}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(sid)}')">
          <span class="lex-toc-lbl"><span class="lex-toc-key">${esc(t('形', 'Form'))}</span><span class="lex-toc-trunc" style="opacity:0.82;">${esc(trimLexPreview(rec.sh, 10))}</span></span>
        </button>`;
      }
      if (rec.ph) {
        const pid = p + '-phon';
        anchorIds.push(pid);
        tree += `<button type="button" class="lex-toc-btn" data-target="${esc(pid)}" title="${esc(rec.ph)}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(pid)}')">
          <span class="lex-toc-lbl"><span class="lex-toc-key">${esc(t('音', 'Phon'))}</span><span class="lex-toc-trunc" style="opacity:0.82;">${esc(trimLexPreview(rec.ph, 10))}</span></span>
        </button>`;
      }
      if (senses.length || rec.gs) {
        const snId = p + '-senses';
        anchorIds.push(snId);
        tree += `<button type="button" class="lex-toc-btn" data-target="${esc(snId)}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(snId)}')">
          <span class="lex-toc-lbl"><span class="lex-toc-key">${esc(t('義', 'Gloss'))}</span>${!senses.length && rec.gs ? `<span class="lex-toc-trunc" style="opacity:0.82;">${esc(trimLexPreview(rec.gs, 10))}</span>` : ''}</span>
          ${senses.length ? `<span class="lex-toc-cnt">${senses.length}</span>` : ''}
        </button>`;
        if (senses.length) {
          tree += `<div class="lex-toc-subbranch">`;
          senses.forEach((sn, sIdx) => {
            const oneId = p + '-sense-' + sIdx;
            anchorIds.push(oneId);
            const num = sn.num || (sIdx + 1) + '.';
            const prev = trimLexPreview(sn.text || '', 12) || t('第 ' + (sIdx + 1) + ' 條', 'Sense ' + (sIdx + 1));
            tree += `<button type="button" class="lex-toc-btn is-sense" data-target="${esc(oneId)}" title="${esc((num + ' ' + (sn.text || '')).trim())}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(oneId)}')">
              <span style="color:var(--accent);font-family:ui-monospace,monospace;flex-shrink:0;">${esc(num)}</span>
              <span class="lex-toc-trunc">${esc(prev)}</span>
            </button>`;
          });
          tree += `</div>`;
        }
      }
      if (comps.length) {
        const cSecId = p + '-compounds';
        anchorIds.push(cSecId);
        tree += `<button type="button" class="lex-toc-btn" data-target="${esc(cSecId)}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(cSecId)}')">
          <span class="lex-toc-key">${esc(t('詞（複詞）', 'Compounds'))}</span>
          <span class="lex-toc-cnt">${comps.length}</span>
        </button>`;
        tree += `<div class="lex-toc-subbranch">`;
        comps.forEach((cp, cIdx) => {
          const cid = p + '-comp-' + cIdx;
          anchorIds.push(cid);
          const cpHw = cp.headword || cp.word || '#' + (cIdx + 1);
          const firstGloss = (cp.senses && cp.senses[0] && cp.senses[0].text) || cp.gloss || '';
          const hiddenAttr = cIdx >= 8 ? ` data-lex-toc-extra="${esc(p)}" style="display:none;"` : '';
          tree += `<button type="button" class="lex-toc-btn is-sense" data-target="${esc(cid)}"${hiddenAttr} title="${esc((cpHw + ' ' + firstGloss).trim())}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(cid)}')">
            <span class="txg" style="font-size:13.5px;line-height:1;flex-shrink:0;">${esc(cpHw)}</span>
            ${firstGloss ? `<span class="lex-toc-trunc" style="opacity:0.75;">${esc(trimLexPreview(firstGloss, 8))}</span>` : ''}
          </button>`;
        });
        if (comps.length > 8) {
          tree += `<button type="button" class="lex-toc-more" data-lex-more="${esc(p)}" data-total="${comps.length}" onclick="window.VyutpattiWeb.toggleLexTocComps('${escJsAttr(p)}', this)">${esc(t('展開全部 ' + comps.length + ' 條複詞…', 'Show all ' + comps.length + ' compounds…'))}</button>`;
        }
        tree += `</div>`;
      }
      if (edNotes.length) {
        const nid = p + '-notes';
        anchorIds.push(nid);
        tree += `<button type="button" class="lex-toc-btn" data-target="${esc(nid)}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(nid)}')">
          <span class="lex-toc-lbl"><span class="lex-toc-key" style="color:#fde68a;">${esc(t('按', 'Note'))}</span><span class="lex-toc-trunc" style="opacity:0.8;">${esc(t('按語與校記', 'Editorial Notes'))}</span></span>
        </button>`;
      }
      tree += `</div></div>`;
    });

    // 2. Li Fanwen entries
    if ((opts.liMeta || []).length) {
      anchorIds.push('lex-li-section');
      tree += `<div class="lex-toc-group lex-toc-sep">`;
      tree += `<button type="button" class="lex-toc-btn is-root-li" data-target="lex-li-section" onclick="window.VyutpattiWeb.lexJump('lex-li-section')">
        <span class="lex-toc-trunc">${esc(t('李範文《簡明夏漢字典》', 'Li Fanwen Dict.'))}</span>
        <span class="lex-toc-cnt">${opts.liMeta.length}</span>
      </button>`;
      tree += `<div class="lex-toc-branch is-li">`;
      opts.liMeta.forEach((item) => {
        anchorIds.push(item.id);
        const li = item.li || {};
        const exLen = (li.ex || []).length;
        const prev = trimLexPreview(li.cn || li.en || '', 9);
        tree += `<button type="button" class="lex-toc-btn" data-target="${esc(item.id)}" title="${esc((item.hw + ' ' + (li.ln ? 'LFW ' + li.ln : '') + ' ' + (li.cn || '')).trim())}" onclick="window.VyutpattiWeb.lexJump('${escJsAttr(item.id)}')">
          <span class="lex-toc-lbl">
            <span class="txg" style="font-size:13.5px;line-height:1;flex-shrink:0;">${esc(item.hw)}</span>
            ${li.ln ? `<span class="lex-toc-cnt">L${esc(li.ln)}</span>` : ''}
            ${prev ? `<span class="lex-toc-trunc" style="opacity:0.78;">${esc(prev)}</span>` : ''}
          </span>
          ${exLen ? `<span class="lex-toc-cnt">${exLen}${esc(t('例', 'ex'))}</span>` : ''}
        </button>`;
      });
      tree += `</div></div>`;
    }

    // 3. Related compound chips
    if (opts.compChipsCount > 0) {
      anchorIds.push('lex-related-compounds');
      tree += `<div class="lex-toc-group lex-toc-sep">
        <button type="button" class="lex-toc-btn" data-target="lex-related-compounds" onclick="window.VyutpattiWeb.lexJump('lex-related-compounds')">
          <span class="lex-toc-trunc">${esc(opts.hasGlossHeadings ? t('詞 · 訓釋標題與關聯詞', 'Gloss Headings & Related') : t('詞 · 關聯構詞與複詞', 'Related Compounds'))}</span>
          <span class="lex-toc-cnt">${opts.compChipsCount}</span>
        </button>
      </div>`;
    }

    // 5. Grammar & Corpus when viewing "All"
    if (opts.showAllSections) {
      anchorIds.push('lex-sec-grammar', 'lex-sec-corpus');
      tree += `<div class="lex-toc-group lex-toc-sep">
        <button type="button" class="lex-toc-btn" data-target="lex-sec-grammar" onclick="window.VyutpattiWeb.lexJump('lex-sec-grammar')">
          <span class="lex-toc-trunc">${esc(t('語法功能與規則', 'Grammar Rules'))}</span>
        </button>
        <button type="button" class="lex-toc-btn" data-target="lex-sec-corpus" onclick="window.VyutpattiWeb.lexJump('lex-sec-corpus')">
          <span class="lex-toc-trunc">${esc(t('語料庫例句', 'Corpus Examples'))}</span>
          ${opts.kwicCount ? `<span class="lex-toc-cnt">${opts.kwicCount}</span>` : ''}
        </button>
      </div>`;
    }

    tree += '</div>';
    return { treeHtml: tree, anchorIds: anchorIds };
  }

  /* --- Inline 5-Mode Mini-IME inside Lexicon Search Card --- */
  function queryImeByMode(mode, rawQ) {
    const q = (rawQ || '').trim();
    const chars = STATE.cache.chars || [];
    const qLow = foldZh(q);
    const qPhon = normPhon(q);
    if (mode === 'cangjie') {
      const cjRes = searchCangjieCodes(q);
      const items = q
        ? cjRes.items
        : chars.slice(0, 40).map((c) => {
            const codes = STATE.cache.cangjie && STATE.cache.cangjie.byChar.get(c.ch);
            return Object.assign({}, c, { _cjCode: codes ? codes[0] : '' });
          });
      return { items, near: cjRes.near, nextKeys: cjRes.nextKeys };
    }
    if (mode === 'four_corner') {
      const cleanD = q.replace(/\D/g, '');
      if (!cleanD) return { items: [], near: false, nextKeys: null };
      const exact = [];
      const prefix = [];
      for (const c of chars) {
        if (c.four === cleanD) exact.push(c);
        else if (c.four && c.four.startsWith(cleanD)) prefix.push(c);
      }
      return { items: exact.concat(prefix), near: false, nextKeys: null };
    }
    if (mode === 'xhzd_no') {
      const cleanD = q.replace(/\D/g, '');
      if (!cleanD) return { items: [], near: false, nextKeys: null };
      const exact = [];
      const prefix = [];
      const cleanInt = cleanD.replace(/^0+/, '') || '0';
      for (const c of chars) {
        const lfwInt = (c.lfw || '').replace(/^0+/, '') || '';
        if (c.lfw === cleanD || lfwInt === cleanInt) exact.push(c);
        else if ((c.lfw && c.lfw.startsWith(cleanD)) || (lfwInt && lfwInt.startsWith(cleanInt))) prefix.push(c);
      }
      return { items: exact.concat(prefix), near: false, nextKeys: null };
    }
    if (mode === 'phonetic') {
      if (!qPhon) return { items: [], near: false, nextKeys: null };
      const exact = [];
      const prefix = [];
      const sub = [];
      for (const c of chars) {
        if (c.gxNorm === qPhon || c.ghcNorm === qPhon) exact.push(c);
        else if (c.gxNorm.startsWith(qPhon) || c.ghcNorm.startsWith(qPhon)) prefix.push(c);
        else if (qPhon.length >= 2 && (c.gxNorm.includes(qPhon) || c.ghcNorm.includes(qPhon))) sub.push(c);
      }
      return { items: exact.concat(prefix, sub), near: false, nextKeys: null };
    }
    if (mode === 'chinese') {
      if (!qLow) return { items: [], near: false, nextKeys: null };
      const exact = [];
      const sub = [];
      for (const c of chars) {
        if (c.cnLow === qLow || c.enLow === qLow) exact.push(c);
        else if ((c.cnLow && c.cnLow.includes(qLow)) || (c.enLow && c.enLow.includes(qLow))) sub.push(c);
      }
      return { items: exact.concat(sub), near: false, nextKeys: null };
    }
    return { items: [], near: false, nextKeys: null };
  }

  function updateMiniImeUi() {
    ['four_corner', 'xhzd_no', 'phonetic', 'chinese', 'cangjie'].forEach((m) => {
      document.getElementById('mime-' + m)?.classList.toggle('is-active', STATE.miniImeMode === m);
    });
    const qEl = document.getElementById('lex-mini-ime-q');
    if (qEl) {
      const phMap = {
        four_corner: ['輸入四角號碼（1–6位，如 122161），按 a–e 選字，[ / ] 翻頁…', 'Type Four-Corner (1–6 digits), a–e to commit, [ / ] to page…'],
        xhzd_no: ['輸入李範文《夏漢字典》序號（如 0985），按 a–e 選字…', 'Type Li Fanwen XHZD serial (e.g. 0985), a–e to commit…'],
        phonetic: ['輸入龔煌城／簡化擬音（如 tshji、tja、ngwu），按 1–5 選字…', 'Type GHC/GX reading (e.g. tshji, ngwu), 1–5 to commit…'],
        chinese: ['輸入中英文詞義（如 泣、佛、water、sky），按 1–5 選字…', 'Type CN/EN gloss (e.g. 佛, water, sky), 1–5 to commit…'],
        cangjie: ['輸入西夏倉頡碼（如 msbu、pa 輸部件），按 1–5 / 空白鍵選字…', 'Type Tangut Cangjie code (e.g. msbu), 1–5 / Space to commit…'],
      };
      const ph = phMap[STATE.miniImeMode] || phMap.four_corner;
      qEl.placeholder = t(ph[0], ph[1]);
    }
  }

  function renderMiniImeCandidates() {
    const box = document.getElementById('lex-mini-ime-cands');
    const pager = document.getElementById('lex-mini-ime-pager');
    if (!box) return;
    const perPage = 5;
    const total = STATE.miniImeCands.length;
    const totalPages = Math.ceil(total / perPage);
    if (totalPages > 0 && STATE.miniImePage >= totalPages) STATE.miniImePage = totalPages - 1;
    if (STATE.miniImePage < 0) STATE.miniImePage = 0;
    if (pager) pager.textContent = totalPages > 0 ? `${STATE.miniImePage + 1}/${totalPages}` : '0/0';
    const slice = STATE.miniImeCands.slice(STATE.miniImePage * perPage, (STATE.miniImePage + 1) * perPage);
    const isNum = STATE.miniImeMode === 'four_corner' || STATE.miniImeMode === 'xhzd_no';
    const keys = isNum ? ['a', 'b', 'c', 'd', 'e'] : ['1', '2', '3', '4', '5'];
    if (!slice.length) {
      box.innerHTML = `<span style="font-size:11.5px;color:var(--text-muted);">${esc(t('快捷鍵：' + (isNum ? 'a–e' : '1–5') + ' 選字上屏 · Enter / 空白鍵選首字 · [ / ] 翻頁', 'Shortcuts: ' + (isNum ? 'a–e' : '1–5') + ' commit · Enter/Space top · [ / ] page'))}</span>`;
      return;
    }
    box.innerHTML = slice
      .map((c, idx) => `<button type="button" class="quick-chip" style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;" onclick="window.VyutpattiWeb.miniImePick(${idx})"><span style="color:var(--accent);font-weight:600;font-family:var(--font-mono);">${keys[idx]}</span><span class="txg" style="font-size:18px;color:var(--text-primary);">${esc(c.ch)}</span><span class="ipa" style="color:var(--text-muted);font-size:11px;">${esc(c._cjCode || c.gx || c.four || '')}</span>${c.cn ? `<span style="color:var(--text-secondary);font-size:10.5px;">${esc(sliceChars(c.cn, 8, true))}</span>` : ''}</button>`)
      .join('');
  }

  async function runMiniIme() {
    if (!lexReady) return;
    if (STATE.miniImeMode === 'cangjie' && !STATE.cache.cangjie) {
      await loadCangjieTable();
    }
    const qEl = document.getElementById('lex-mini-ime-q');
    if (!qEl) return;
    const raw = STATE.miniImeMode === 'cangjie' ? qEl.value.toLowerCase().replace(/[^a-z]/g, '') : qEl.value;
    if (STATE.miniImeMode === 'cangjie' && raw !== qEl.value) qEl.value = raw;
    const res = queryImeByMode(STATE.miniImeMode, raw);
    STATE.miniImeCands = res.items;
    STATE.miniImePage = 0;
    updateMiniImeUi();
    renderMiniImeCandidates();
  }

  function miniImePick(idxOnPage) {
    const c = STATE.miniImeCands[STATE.miniImePage * 5 + idxOnPage];
    if (!c) return;
    if (STATE.lexMode === 'wenhai') {
      wenhaiApplyChar(c.ch);
    } else if (STATE.lexMode === 'chains' && window.VyutpattiMkpoli) {
      window.VyutpattiMkpoli.openChainChar(c.ch);
    } else {
      const inputEl = document.getElementById('lex-input');
      if (inputEl) {
        inputEl.value = STATE.lexMode === 'similar' ? c.ch : inputEl.value + c.ch;
        runLexiconSearch();
      }
    }
    const qEl = document.getElementById('lex-mini-ime-q');
    if (qEl) {
      qEl.value = '';
      void runMiniIme();
      qEl.focus();
    }
  }

  /* -------------------- 1B. Wenhai (《文海》) Facsimile Lookup & Rhyme Browser -------------------- */
  function wenhaiSetSelection(sel) {
    STATE.wenhai.selection = sel;
    STATE.wenhai.error = '';
    STATE.wenhai.refVal = sel.ref;
    if (sel.entry) {
      STATE.wenhai.unicodeVal = sel.entry.char;
      STATE.wenhai.lfwVal = String(sel.entry.lfw);
      STATE.wenhai.activeSectionId = sel.sectionId || sel.entry.sectionId;
    } else {
      STATE.wenhai.unicodeVal = '';
      STATE.wenhai.lfwVal = '';
    }
  }

  function wenhaiApplyChar(raw) {
    const store = STATE.cache.wenhai;
    if (!store) return;
    const trimmed = String(raw || '').trim();
    STATE.wenhai.unicodeVal = trimmed;
    const chars = extractTangutChars(trimmed);
    STATE.wenhai.multiChars = chars.length > 1 ? chars : [];
    let target;
    const hexM = trimmed.match(/^(?:U\+)?(1[78][0-9A-Fa-f]{3})$/i);
    if (hexM) {
      target = String.fromCodePoint(parseInt(hexM[1], 16));
    } else if (chars.length > 0) {
      target = chars[0];
    } else {
      STATE.wenhai.error = t('「' + trimmed + '」不是 Unicode 西夏文字（U+17000–U+187FF）。', '"' + trimmed + '" is not a Unicode Tangut ideograph.');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    const entry = store.byChar.get(target);
    if (!entry) {
      const cpHex = (target.codePointAt(0) || 0).toString(16).toUpperCase();
      STATE.wenhai.error = t(
        '現存《文海》（平聲卷及雜類卷）未收錄「' + target + '」（U+' + cpHex + '）；此字多屬已佚之《文海·上聲》卷或未見於現存葉片。',
        '"' + target + '" (U+' + cpHex + ') is not attested in the extant Wenhai (Level Tone & Mixed Category).'
      );
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    STATE.wenhai.subTab = 'lookup';
    wenhaiSetSelection({
      page: entry.page,
      col: entry.col,
      pos: entry.pos,
      ref: entry.ref,
      entry: entry,
      sectionId: entry.sectionId,
      isAltRef: false,
    });
    renderWenhaiWorkspace(document.getElementById('lex-results'));
  }

  function wenhaiApplyLfw(raw) {
    const store = STATE.cache.wenhai;
    if (!store) return;
    const trimmed = String(raw || '').trim();
    STATE.wenhai.lfwVal = trimmed;
    STATE.wenhai.multiChars = [];
    const cleaned = trimmed.replace(/^[Ll]/, '');
    if (!/^\d+$/.test(cleaned)) {
      STATE.wenhai.error = t('請輸入李範文（2008）編號（1–6074，如 8、0008 或 L0008）。', 'Enter a Li Fanwen (2008) index between 1 and 6074.');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    const num = parseInt(cleaned, 10);
    if (num < 1 || num > 6074) {
      STATE.wenhai.error = t('李範文編號 ' + num + ' 超出範圍（1–6074）。', 'Li Fanwen number ' + num + ' is out of range (1–6074).');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    const entry = store.byLfw.get(num);
    if (!entry) {
      STATE.wenhai.error = t('李範文編號 ' + formatWenhaiLfw(num) + ' 未見於現存《文海》。', formatWenhaiLfw(num) + ' has no entry in the extant Wenhai.');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    STATE.wenhai.subTab = 'lookup';
    wenhaiSetSelection({
      page: entry.page,
      col: entry.col,
      pos: entry.pos,
      ref: entry.ref,
      entry: entry,
      sectionId: entry.sectionId,
      isAltRef: false,
    });
    renderWenhaiWorkspace(document.getElementById('lex-results'));
  }

  function wenhaiApplyRef(raw) {
    const store = STATE.cache.wenhai;
    if (!store) return;
    const trimmed = String(raw || '').trim().replace(/\s+/g, '');
    STATE.wenhai.refVal = trimmed;
    STATE.wenhai.multiChars = [];
    if (!trimmed) {
      STATE.wenhai.error = t('請輸入《文海》葉欄號（如 L56.161、平56.161、M10.131、雜10.131 或 L56A）。', 'Enter a Wenhai reference (e.g. L56.161, M10.131, L56A).');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    const head = trimmed[0].toUpperCase();
    let vol = '';
    if (head === 'L' || head === 'P' || trimmed[0] === '平') vol = 'L';
    else if (head === 'M' || head === 'Z' || trimmed[0] === '雜' || trimmed[0] === '杂') vol = 'M';
    if (!vol) {
      STATE.wenhai.error = t('前綴須為 L / P / 平（平聲）或 M / Z / 雜（雜類）。', 'Prefix must be L / P / 平 (Level) or M / Z / 雜 (Mixed).');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    const rest = trimmed.slice(1).toUpperCase();
    const abM = rest.match(/^(\d{1,2})([AB])$/);
    const dotM = rest.match(/^(\d{1,2})\.([12])([1-7])?([0-4])?$/);
    let folioNum, half, colStr = '', posStr = '';
    if (abM) {
      folioNum = abM[1].padStart(2, '0');
      half = abM[2] === 'A' ? '1' : '2';
    } else if (dotM) {
      folioNum = dotM[1].padStart(2, '0');
      half = dotM[2];
      colStr = dotM[3] || '';
      posStr = dotM[4] || '';
    } else {
      STATE.wenhai.error = t('《文海》編號格式無效：「' + trimmed + '」。範例：L56.161、L56.16、L56.1、L56A、M10.131。', 'Invalid Wenhai reference format: "' + trimmed + '".');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    const page = vol + folioNum + '.' + half;
    if (!store.pageIndexMap.has(page)) {
      const pi = formatWenhaiPage(page);
      STATE.wenhai.error = t(pi.volZh + '第 ' + pi.folio + pi.letter + ' 葉（' + page + '）現已殘佚不存。', pi.volEn + ' folio ' + pi.folio + pi.letter + ' does not survive.');
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      return;
    }
    STATE.wenhai.subTab = 'lookup';
    if (colStr && posStr) {
      const fullRef = page + colStr + posStr;
      const hit = store.byRef.get(fullRef);
      if (!hit) {
        STATE.wenhai.error = t('查無《文海》條目「' + fullRef + '」。', 'Wenhai entry "' + fullRef + '" not found.');
        renderWenhaiWorkspace(document.getElementById('lex-results'));
        return;
      }
      wenhaiSetSelection({
        page: hit.page,
        col: hit.col,
        pos: hit.pos,
        ref: hit.ref,
        entry: hit.entry,
        sectionId: hit.sectionId,
        isAltRef: hit.ref !== hit.entry.ref,
      });
    } else {
      wenhaiSetSelection({
        page: page,
        col: colStr ? parseInt(colStr, 10) : null,
        pos: null,
        ref: colStr ? page + colStr : page,
        entry: null,
        sectionId: null,
        isAltRef: false,
      });
    }
    renderWenhaiWorkspace(document.getElementById('lex-results'));
  }

  function renderWenhaiWorkspace(outEl) {
    if (!outEl) return;
    const store = STATE.cache.wenhai;
    if (!store) {
      outEl.innerHTML = `<div class="empty-state">${esc(t('正在載入《文海》3,070 條檢索索引…', 'Loading Wenhai index…'))}</div>`;
      loadWenhai().then(() => renderWenhaiWorkspace(outEl)).catch((err) => {
        outEl.innerHTML = `<div class="empty-state">Error: ${esc(err.message)}</div>`;
      });
      return;
    }
    const wh = STATE.wenhai;
    if (!wh.selection) {
      const initEntry = store.byChar.get('𗀀') || store.entries[0];
      if (initEntry) {
        wenhaiSetSelection({
          page: initEntry.page,
          col: initEntry.col,
          pos: initEntry.pos,
          ref: initEntry.ref,
          entry: initEntry,
          sectionId: initEntry.sectionId,
          isAltRef: false,
        });
      }
    }

    const sel = wh.selection;
    const pInfo = sel ? formatWenhaiPage(sel.page) : null;
    const pageStem = sel ? sel.page.slice(1) : '';
    const pageIdx = sel ? (store.pageIndexMap.get(sel.page) ?? -1) : -1;
    const imgUrl = pInfo ? store.meta.imageBaseUrl + 'Wenhai_' + pInfo.code + '.jpg' : '';

    let secChipHtml = '';
    if (sel && sel.sectionId) {
      const r = store.rhymeMap.get(sel.sectionId);
      const m = store.mixedMap.get(sel.sectionId);
      if (r) {
        const noteStr = r.note ? (r.note === 'missing end' ? t('（缺尾）', ' (missing end)') : t('（缺首）', ' (missing start)')) : '';
        secChipHtml = `<button type="button" class="pill-wenhai txg" onclick="window.VyutpattiWeb.whOpenSection('level','${escJsAttr(r.id)}')">${esc(t('平聲第 ' + r.num + ' 韻〔' + r.headword + '〕' + noteStr + ' →', 'Level Rhyme ' + r.num + ' [' + r.headword + ']' + noteStr + ' →'))}</button>`;
      } else if (m) {
        secChipHtml = `<button type="button" class="pill-wenhai" onclick="window.VyutpattiWeb.whOpenSection('mixed','${escJsAttr(m.id)}')">${esc(t('雜類·' + m.toneZh + '·聲類 ' + m.initial + ' ' + m.nameZh + ' →', 'Mixed · ' + m.toneEn + ' · Initial ' + m.initial + ' →'))}</button>`;
      }
    }

    const quickExs = [
      { l: '𗀀 (L0008 · L56.161)', fn: "window.VyutpattiWeb.whLookupChar('𗀀')" },
      { l: t('𘁨 (第1韻頭 · L05.162)', '𘁨 (Rhyme 1 · L05.162)'), fn: "window.VyutpattiWeb.whLookupChar('𘁨')" },
      { l: '𗫂 (TOP · L28.212)', fn: "window.VyutpattiWeb.whLookupChar('𗫂')" },
      { l: t('𗦨 (雜類首字 · M02.110)', '𗦨 (Mixed · M02.110)'), fn: "window.VyutpattiWeb.whLookupChar('𗦨')" },
      { l: t('𗭹 (L5528 · 兩處重出)', '𗭹 (L5528 · Dual)'), fn: "window.VyutpattiWeb.whLookupChar('𗭹')" },
      { l: t('L04.2 (平聲卷首殘葉)', 'L04.2 (Opening Folio)'), fn: "window.VyutpattiWeb.whLookupRef('L04.2')" },
    ];

    let multiHtml = '';
    if (wh.multiChars.length > 1) {
      multiHtml = `<div class="quick-row" style="margin-top:-4px;"><span>${esc(t('輸入串含多字，點擊切換：', 'Pick character:'))}</span>` +
        wh.multiChars.map((ch) => {
          const hit = store.byChar.get(ch);
          return `<button type="button" class="quick-chip txg" onclick="window.VyutpattiWeb.whLookupChar('${escJsAttr(ch)}')">${esc(ch)} <span style="opacity:.75;font-size:10.5px;">${esc(hit ? hit.ref : t('未收', 'N/A'))}</span></button>`;
        }).join('') + `</div>`;
    }

    let bodyHtml;
    if (wh.subTab === 'lookup' && sel && pInfo) {
      const pageItems = store.byPage.get(sel.page) || [];
      let folioColsHtml;
      if (pageItems.length === 0) {
        folioColsHtml = `<div style="font-size:12px;color:var(--text-muted);">${esc(t('本葉為卷首序目／題簽或未收正文立目字頭。', 'Prefatory / heading folio with no indexed headwords.'))}</div>`;
      } else {
        folioColsHtml = '<div class="wh-folio-cols">';
        for (let c = 1; c <= 7; c++) {
          const colItems = pageItems.filter((it) => it.col === c);
          if (!colItems.length) continue;
          const colAct = sel.col === c ? ' is-active' : '';
          folioColsHtml += `<div class="wh-folio-col-card${colAct}"><div style="display:flex;justify-content:space-between;font-size:10.5px;font-family:ui-monospace,monospace;color:${sel.col === c ? '#93c5fd' : 'var(--text-muted)'};"><span>${esc(t('第 ' + c + ' 欄', 'Col ' + c))} (${esc(pageStem + c)})</span><span>${colItems.length}</span></div><div style="display:flex;flex-wrap:wrap;gap:5px;">`;
          for (const it of colItems) {
            const isSel = sel.ref === it.ref ? ' is-selected' : '';
            folioColsHtml += `<button type="button" class="wh-char-chip${isSel}" title="${esc(it.entry.char + ' · ' + it.ref + ' · ' + it.entry.lfwFormatted)}" onclick="window.VyutpattiWeb.whLookupRef('${escJsAttr(it.ref)}')"><span class="txg" style="font-size:20px;line-height:1;">${esc(it.entry.char)}</span><span style="font-family:ui-monospace,monospace;font-size:10px;color:${sel.ref === it.ref ? 'var(--accent)' : 'var(--text-muted)'};">.${it.pos}</span></button>`;
          }
          folioColsHtml += '</div></div>';
        }
        folioColsHtml += '</div>';
      }

      const headerHeadHtml = sel.entry
        ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;">
             <span class="txg" style="font-size:48px;line-height:1;color:var(--text-primary);" title="${esc(sel.entry.lfwFormatted + ' = U+' + sel.entry.ucode)}">${esc(sel.entry.char)}</span>
             <div style="display:flex;flex-direction:column;gap:6px;">
               <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                 <strong style="font-size:14.5px;color:var(--accent);">${esc(t(pInfo.volZh + ' · 第 ' + pInfo.folio + ' 葉' + pInfo.sideZh, pInfo.volEn + ' · Folio ' + pInfo.folio + pInfo.letter))}</strong>
                 <span class="micro-badge" style="color:var(--accent);border-color:rgba(231,201,138,0.35);">${esc(sel.ref)}</span>
                 <span style="font-size:12px;color:var(--text-secondary);">${esc(t('第 ' + sel.col + ' 欄 · 第 ' + sel.pos + ' 字', 'Col ' + sel.col + ' · Pos ' + sel.pos))}</span>
               </div>
               <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                 <span class="micro-badge" style="color:#7dd3fc;">${esc(sel.entry.lfwFormatted)}</span>
                 <span class="micro-badge">U+${esc(sel.entry.ucode)}</span>
                 ${secChipHtml}
                 ${sel.entry.altRef ? `<button type="button" class="pill-sim" onclick="window.VyutpattiWeb.whLookupRef('${escJsAttr(sel.isAltRef ? sel.entry.ref : sel.entry.altRef)}')">${esc(t('亦見 ', 'See also ') + (sel.isAltRef ? sel.entry.ref : sel.entry.altRef))}</button>` : ''}
               </div>
             </div>
           </div>`
        : `<div style="display:flex;flex-direction:column;gap:4px;">
             <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
               <strong style="font-size:15px;color:var(--accent);">${esc(t(pInfo.volZh + ' · 第 ' + pInfo.folio + ' 葉' + pInfo.sideZh, pInfo.volEn + ' · Folio ' + pInfo.folio + pInfo.letter))}</strong>
               <span class="micro-badge" style="color:var(--accent);">${esc(sel.ref)}</span>
               ${sel.col ? `<span style="font-size:12px;color:var(--text-secondary);">${esc(t('第 ' + sel.col + ' 欄', 'Col ' + sel.col))}</span>` : ''}
             </div>
             <div style="font-size:12px;color:var(--text-muted);">${esc(t('點擊下方本葉收字清單或 7 欄標題，即可定位單字並同步檢索辭書。', 'Click any character below or a column header to highlight its entry.'))}</div>
           </div>`;

      const rightActsHtml = `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
        ${sel.entry ? renderSpeakBtnHtml(sel.entry.char, '', { compact: true, label: t('朗讀', 'Speak') }) : ''}
        ${sel.entry ? renderCiteBtnHtml({ kind: 'wenhai', headword: sel.entry.char, entryId: sel.ref, page: sel.ref }) : ''}
        ${sel.entry ? `<button type="button" class="pill-han" onclick="window.VyutpattiWeb.lookup('${escJsAttr(sel.entry.char)}')">${esc(t('查綜合詞典 →', 'Open in Lexicon →'))}</button>` : ''}
        <a class="mini-act" style="text-decoration:none;" href="https://www.babelstone.co.uk/Tangut/WenhaiLookup.html?wh=${encodeURIComponent(sel.ref)}" target="_blank" rel="noopener noreferrer">BabelStone 文海 ↗</a>
        ${sel.entry ? `<a class="mini-act" style="text-decoration:none;" href="https://www.babelstone.co.uk/Tangut/TongyinLookup.html?lfw=${sel.entry.lfw}" target="_blank" rel="noopener noreferrer">BabelStone 同音 ↗</a>` : ''}
      </div>`;

      const rtlHeaderBtns = [7, 6, 5, 4, 3, 2, 1]
        .map((c) => `<button type="button" class="wh-col-cell${sel.col === c ? ' is-active' : ''}" title="${esc(t('點擊標示第 ' + c + ' 欄', 'Highlight column ' + c))}" onclick="window.VyutpattiWeb.whLookupRef('${escJsAttr(sel.page + c)}')">${esc(pageStem + c)}</button>`)
        .join('');

      bodyHtml = `
        <div class="wh-viewer-card">
          <div style="display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:12px;">
            ${headerHeadHtml}
            ${rightActsHtml}
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid var(--border-hairline);">
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="mini-act" ${pageIdx <= 0 ? 'disabled style="opacity:.35;cursor:not-allowed;"' : ''} onclick="window.VyutpattiWeb.whStepFolio(-1)">← ${esc(t('上一葉', 'Prev Folio'))}</button>
              <span class="micro-badge" style="font-size:11.5px;">${esc(pInfo.code)} · ${pageIdx + 1} / ${store.pages.length}</span>
              <button type="button" class="mini-act" ${pageIdx < 0 || pageIdx >= store.pages.length - 1 ? 'disabled style="opacity:.35;cursor:not-allowed;"' : ''} onclick="window.VyutpattiWeb.whStepFolio(1)">${esc(t('下一葉', 'Next Folio'))} →</button>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="mini-act" onclick="window.VyutpattiWeb.whZoom(-15)">−</button>
              <button type="button" class="mini-act" onclick="window.VyutpattiWeb.whZoom(0)">${wh.zoomPct}%</button>
              <button type="button" class="mini-act" onclick="window.VyutpattiWeb.whZoom(15)">+</button>
              <a class="mini-act" style="text-decoration:none;" href="${esc(imgUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('原圖 ↗', 'Image ↗'))}</a>
            </div>
          </div>

          <div style="overflow-x:auto;padding-bottom:4px;">
            <div style="margin:0 auto;width:${wh.zoomPct}%;max-width:${wh.zoomPct <= 100 ? '760px' : '1360px'};min-width:340px;">
              <div class="wh-col-header">${rtlHeaderBtns}</div>
              <div class="wh-img-box">
                <img src="${esc(imgUrl)}" alt="Wenhai ${esc(pInfo.code)}" loading="eager" onerror="this.outerHTML='<div style=\\'padding:24px;text-align:center;color:var(--text-muted);font-size:12.5px;\\'>${esc(t('未能載入原書影印頁（可能離線或網路受限）：', 'Failed to load facsimile: '))}<a style=\\'color:var(--accent);\\' href=\\'${esc(imgUrl)}\\' target=\\'_blank\\' rel=\\'noopener\\'>${esc(imgUrl)}</a></div>'" />
              </div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid var(--border-hairline);">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;font-size:12px;">
              <strong style="color:var(--text-primary);">${esc(t('本葉（' + pInfo.code + '）收錄字表（共 ' + pageItems.length + ' 字 · 按第 1–7 欄排列）', 'Characters on Folio ' + pInfo.code + ' (' + pageItems.length + ' entries, Cols 1–7)'))}</strong>
              <span style="font-size:11px;color:var(--text-muted);">${esc(t('點擊任一西夏字即時切換欄高亮', 'Click any glyph to highlight its column'))}</span>
            </div>
            ${folioColsHtml}
          </div>
        </div>`;
    } else {
      // Sub-tab 2: 97 Level Rhymes + 11 Mixed Classes
      const filterLow = (wh.rhymeFilter || '').trim().toLowerCase();
      let selectorHtml;
      if (wh.rhymeVol === 'level') {
        const list = store.rhymes.filter((r) => !filterLow || String(r.num) === filterLow || r.headword.includes(filterLow) || r.startPage.toLowerCase().includes(filterLow));
        selectorHtml = `<div class="wh-rhyme-grid">` + list.map((r) => {
          const act = wh.activeSectionId === r.id ? ' is-active' : '';
          const noteTag = r.note ? `<span style="font-size:9.5px;color:#fcd34d;">${esc(r.note === 'missing end' ? t('缺尾', 'end?') : t('缺首', 'start?'))}</span>` : '';
          return `<button type="button" class="wh-rhyme-btn${act}" onclick="window.VyutpattiWeb.whSelectSection('${escJsAttr(r.id)}')" title="${esc('平聲第 ' + r.num + ' 韻 · ' + r.headword + ' · ' + r.startRef)}"><div style="display:flex;justify-content:space-between;font-size:10px;font-family:ui-monospace,monospace;color:${act ? 'var(--accent)' : 'var(--text-muted)'};"><span>#${r.num}</span><span>${r.count}</span></div><div style="display:flex;align-items:baseline;justify-content:space-between;margin-top:2px;"><span class="txg" style="font-size:21px;line-height:1;">${esc(r.headword)}</span>${noteTag}</div></button>`;
        }).join('') + `</div>`;
      } else {
        selectorHtml = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;">` + store.mixed.map((m) => {
          const act = wh.activeSectionId === m.id ? ' is-active' : '';
          return `<button type="button" class="wh-rhyme-btn${act}" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;" onclick="window.VyutpattiWeb.whSelectSection('${escJsAttr(m.id)}')"><div><div style="font-size:12.5px;font-weight:600;color:${act ? 'var(--accent)' : 'var(--text-primary)'};">${esc(t(m.toneZh + ' · 聲類 ' + m.initial + '（' + m.nameZh + '）', m.toneEn + ' · Initial ' + m.initial + ' (' + m.nameEn + ')'))}</div><div style="font-size:10.5px;font-family:ui-monospace,monospace;color:var(--text-muted);margin-top:2px;">${esc(t('起自 ', 'Starts ') + m.startRef)}</div></div><span class="micro-badge">${m.count}</span></button>`;
        }).join('') + `</div>`;
      }

      const secEntries = store.bySection.get(wh.activeSectionId) || [];
      const curR = store.rhymeMap.get(wh.activeSectionId);
      const curM = store.mixedMap.get(wh.activeSectionId);
      const secTitle = curR
        ? t('《文海·平聲》第 ' + curR.num + ' 韻〔' + curR.headword + '〕· 起自 ' + curR.startRef + ' · 收 ' + secEntries.length + ' 字', 'Level Tone Rhyme ' + curR.num + ' [' + curR.headword + '] · Starts ' + curR.startRef + ' · ' + secEntries.length + ' chars')
        : curM
          ? t('《文海·雜類》' + curM.toneZh + '·聲類 ' + curM.initial + '（' + curM.nameZh + '）· 起自 ' + curM.startRef + ' · 收 ' + secEntries.length + ' 字', 'Mixed · ' + curM.toneEn + ' · Initial ' + curM.initial + ' · ' + secEntries.length + ' chars')
          : wh.activeSectionId;

      bodyHtml = `
        <div class="wh-viewer-card">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div class="apple-seg">
              <button type="button" class="${wh.rhymeVol === 'level' ? 'is-active' : ''}" onclick="window.VyutpattiWeb.whSetRhymeVol('level')">${esc(t('《文海·平聲》97 韻（2,582 字）', 'Level Tone · 97 Rhymes (2,582)'))}</button>
              <button type="button" class="${wh.rhymeVol === 'mixed' ? 'is-active' : ''}" onclick="window.VyutpattiWeb.whSetRhymeVol('mixed')">${esc(t('《文海·雜類》11 聲類部（488 字）', 'Mixed · 11 Initial Classes (488)'))}</button>
            </div>
            ${wh.rhymeVol === 'level' ? `<input type="text" class="glass-input" style="padding:5px 10px;font-size:12px;width:210px;" value="${esc(wh.rhymeFilter)}" placeholder="${esc(t('篩選韻號 / 韻頭字 / 葉碼…', 'Filter rhyme # / glyph…'))}" oninput="window.VyutpattiWeb.whFilterRhyme(this.value)" />` : ''}
          </div>
          ${selectorHtml}
          <div style="padding-top:10px;border-top:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;align-items:center;">
              <strong class="txg" style="font-size:13.5px;color:var(--accent);">${esc(secTitle)}</strong>
              <span style="font-size:11px;color:var(--text-muted);">${esc(t('點擊任一西夏字直接跳轉西夏刻本影印頁', 'Click any glyph to open its woodblock facsimile'))}</span>
            </div>
            <div class="wh-sec-chars">
              ${secEntries.map((e) => `<button type="button" class="wh-sec-char-btn" title="${esc(e.char + ' · ' + e.ref + ' · ' + e.lfwFormatted)}" onclick="window.VyutpattiWeb.whLookupRef('${escJsAttr(e.ref)}')"><div class="txg" style="font-size:23px;line-height:1.15;">${esc(e.char)}</div><div style="font-family:ui-monospace,monospace;font-size:9.5px;color:var(--accent);">${esc(e.ref)}</div><div style="font-family:ui-monospace,monospace;font-size:9px;color:var(--text-muted);">${esc(e.lfwFormatted)}</div></button>`).join('')}
            </div>
          </div>
        </div>`;
    }

    outEl.innerHTML = `
      <div class="wh-shell">
        <div class="wh-banner">
          <div style="display:flex;flex-direction:column;gap:4px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              <span class="txg" style="font-size:20px;color:var(--accent);line-height:1;">𘝞𗗚</span>
              <strong style="font-size:14px;color:var(--text-primary);">${esc(t('《文海》檢索與平聲韻部總覽（BabelStone 影印對照）', 'Wenhai (Sea of Writing) Facsimile Lookup & Rhyme Browser'))}</strong>
              <span class="micro-badge" style="color:var(--accent);">${store.meta.entryCount.toLocaleString()} ${esc(t('字', 'entries'))} · ${store.meta.folioCount} ${esc(t('存葉', 'folios'))} · 97 ${esc(t('平聲韻', 'rhymes'))} + 11 ${esc(t('雜類', 'mixed'))}</span>
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);">${esc(t('支援三向精準定位：Unicode 西夏字頭、李範文（2008）編號（1–6074）、《文海》卷葉欄號（L56.161 / 平56.161 / M10.131 / 雜10.131），同步定位西夏刻本 7 欄原書影印頁。', '3-way instant lookup by Unicode Tangut character, Li Fanwen (2008) index (1–6074), or Wenhai folio/column reference with 7-column woodblock facsimile viewer.'))}</div>
          </div>
          <div class="apple-seg">
            <button type="button" class="${wh.subTab === 'lookup' ? 'is-active' : ''}" onclick="window.VyutpattiWeb.whSetSubTab('lookup')">${esc(t('文海查字與原刻影印', 'Facsimile Lookup'))}</button>
            <button type="button" class="${wh.subTab === 'rhymes' ? 'is-active' : ''}" onclick="window.VyutpattiWeb.whSetSubTab('rhymes')">${esc(t('平聲 97 韻 ＋ 雜類 11 部', '97 Rhymes + 11 Mixed'))}</button>
          </div>
        </div>

        <div class="wh-inputs-grid">
          <form class="wh-input-box" onsubmit="event.preventDefault();window.VyutpattiWeb.whLookupChar(document.getElementById('wh-in-uni').value)">
            <label for="wh-in-uni">${esc(t('① Unicode 西夏字（或 U+17000 碼位）', '1. Unicode Tangut Character / Code Point'))}</label>
            <div class="wh-input-row">
              <input id="wh-in-uni" class="txg" style="font-size:18px;" type="text" value="${esc(wh.unicodeVal)}" placeholder="𗀀 / U+17000" />
              <button type="submit" class="pill-han">${esc(t('查詢', 'Go'))}</button>
            </div>
          </form>
          <form class="wh-input-box" onsubmit="event.preventDefault();window.VyutpattiWeb.whLookupLfw(document.getElementById('wh-in-lfw').value)">
            <label for="wh-in-lfw">${esc(t('② 李範文（2008）編號（1–6074）', '2. Li Fanwen 2008 Index (1–6074)'))}</label>
            <div class="wh-input-row">
              <input id="wh-in-lfw" style="font-family:ui-monospace,monospace;font-size:14px;" type="text" value="${esc(wh.lfwVal)}" placeholder="8 / L0008 / 5528" />
              <button type="submit" class="pill-li">${esc(t('查詢', 'Go'))}</button>
            </div>
          </form>
          <form class="wh-input-box" onsubmit="event.preventDefault();window.VyutpattiWeb.whLookupRef(document.getElementById('wh-in-ref').value)">
            <label for="wh-in-ref">${esc(t('③ 《文海》葉欄號（L/平 或 M/雜）', '3. Wenhai Reference (L/P/平 or M/Z/雜)'))}</label>
            <div class="wh-input-row">
              <input id="wh-in-ref" style="font-family:ui-monospace,monospace;font-size:14px;" type="text" value="${esc(wh.refVal)}" placeholder="L56.161 / M10.131 / L56A" />
              <button type="submit" class="pill-wenhai">${esc(t('定位', 'Go'))}</button>
            </div>
          </form>
        </div>

        ${multiHtml}

        <div class="quick-row" style="margin-top:-2px;">
          <span>${esc(t('快速範例：', 'Quick examples:'))}</span>
          ${quickExs.map((x) => `<button type="button" class="quick-chip txg" onclick="${x.fn}">${esc(x.l)}</button>`).join('')}
        </div>

        ${wh.error ? `<div style="padding:10px 14px;border-radius:11px;font-size:12.5px;background:rgba(245,158,11,0.10);border:1px solid rgba(245,158,11,0.32);color:#fcd34d;">${esc(wh.error)}</div>` : ''}

        ${bodyHtml}

        <div class="wh-attr-foot" style="background:rgba(231,201,138,0.04);border-color:rgba(231,201,138,0.22);">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <strong style="color:var(--accent);font-size:12px;">${esc(t('友情鏈接 · 魏安（Andrew West / BabelStone）', 'Friendly Links · Andrew West (BabelStone)'))}</strong>
            <a class="pill-han" style="text-decoration:none;" href="https://www.babelstone.co.uk/Tangut/Wenhai.html" target="_blank" rel="noopener noreferrer">${esc(t('BabelStone 《文海》主頁（Wenhai.html） ↗', 'BabelStone Wenhai Home (Wenhai.html) ↗'))}</a>
            <a class="mini-act" style="text-decoration:none;" href="https://www.babelstone.co.uk/Tangut/WenhaiLookup.html" target="_blank" rel="noopener noreferrer">${esc(t('原版《文海》查字（WenhaiLookup.html） ↗', 'Original WenhaiLookup.html ↗'))}</a>
          </div>
        </div>
      </div>`;
  }

  /* -------------------- 2. Online Tangut IME (with Tangut Cangjie) -------------------- */
  let imeReady = false;
  const CJ_QWERTY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

  function cjWithinOneEdit(a, b) {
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

  function searchCangjieCodes(typedRaw) {
    const cj = STATE.cache.cangjie;
    const charMap = STATE.cache.charMap;
    const typed = (typedRaw || '').toLowerCase().replace(/[^a-z]/g, '');
    const nextKeys = {};
    if (!cj || !cj.pairs.length) return { items: [], near: false, nextKeys };
    const pairs = cj.pairs;

    if (!typed) {
      for (const [code] of pairs) {
        const k = code[0];
        if (k) nextKeys[k] = (nextKeys[k] || 0) + 1;
      }
      return { items: [], near: false, nextKeys };
    }

    let low = 0;
    let high = pairs.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (pairs[mid][0] < typed) low = mid + 1;
      else high = mid;
    }

    const rankCode = (code) => (code === typed ? 0 : 1000) + code.length;
    const best = new Map();
    for (let i = low; i < pairs.length && pairs[i][0].startsWith(typed); i += 1) {
      const [code, ch] = pairs[i];
      if (code.length > typed.length) {
        const nk = code[typed.length];
        nextKeys[nk] = (nextKeys[nk] || 0) + 1;
      }
      const prev = best.get(ch);
      if (prev === undefined || rankCode(code) < rankCode(prev)) best.set(ch, code);
    }

    const toItem = (ch, code, isNear) => {
      const base = charMap && charMap.get(ch);
      return {
        ch,
        lfw: base ? base.lfw : '',
        four: base ? base.four : '',
        gx: base ? base.gx : '',
        cn: base ? base.cn : code.startsWith('p') ? t('西夏文部件', 'Tangut Component') : '',
        en: base ? base.en : '',
        _cjCode: code,
        _cjPrefix: isNear ? '' : typed,
        _cjRest: isNear ? code : code.slice(typed.length),
        _cjNear: isNear,
      };
    };

    if (best.size > 0) {
      const sorted = Array.from(best.entries()).sort(([chA, codeA], [chB, codeB]) => {
        const rDiff = rankCode(codeA) - rankCode(codeB);
        if (rDiff !== 0) return rDiff;
        const cDiff = codeA.localeCompare(codeB);
        if (cDiff !== 0) return cDiff;
        return (chA.codePointAt(0) || 0) - (chB.codePointAt(0) || 0);
      });
      return { items: sorted.map(([ch, code]) => toItem(ch, code, false)), near: false, nextKeys };
    }

    if (typed.length >= 2) {
      const nearMap = new Map();
      for (const [code, ch] of pairs) {
        if (Math.abs(code.length - typed.length) > 1) continue;
        if (!cjWithinOneEdit(code, typed)) continue;
        const prev = nearMap.get(ch);
        if (prev === undefined || code.length < prev.length) nearMap.set(ch, code);
      }
      if (nearMap.size > 0) {
        const sorted = Array.from(nearMap.entries()).sort(([, a], [, b]) => a.length - b.length || a.localeCompare(b));
        return { items: sorted.slice(0, 60).map(([ch, code]) => toItem(ch, code, true)), near: true, nextKeys };
      }
    }

    return { items: [], near: false, nextKeys };
  }

  const IME_VALID_MODES = ['four_corner', 'xhzd_no', 'phonetic', 'chinese', 'cangjie'];

  function normalizeImeMode(mode) {
    if (IME_VALID_MODES.includes(mode)) return mode;
    if (mode === 'four' || mode === 'auto') return 'four_corner';
    if (mode === 'gloss') return 'phonetic';
    return 'four_corner';
  }

  function imeSyncMeta() {
    const buf = document.getElementById('ime-buffer');
    const cnt = document.getElementById('ime-char-count');
    if (buf && cnt) {
      const n = Array.from(buf.value || '').length;
      cnt.textContent = t(n + ' 字', n + ' chars');
    }
  }

  function updateImeModeUI() {
    const mode = normalizeImeMode(STATE.imeMode);
    STATE.imeMode = mode;
    IME_VALID_MODES.forEach((m) => {
      const btn = document.getElementById('imemode-' + m);
      if (btn) btn.classList.toggle('is-active', mode === m);
    });
    const kbToggle = document.getElementById('ime-kb-toggle');
    if (kbToggle) {
      kbToggle.style.display = mode === 'cangjie' ? '' : 'none';
      kbToggle.innerHTML = STATE.imeShowKb
        ? `<span class="zh-only">隱字根盤</span><span class="en-only">Hide Keys</span>`
        : `<span class="zh-only">字根鍵盤</span><span class="en-only">Key Chart</span>`;
    }
    const qEl = document.getElementById('ime-query');
    const statusEl = document.getElementById('ime-status');
    const placeholders = {
      four_corner: [
        '輸入四角號碼（1–6位，如 122161），按 a–e 選字，[ / ] 翻頁…',
        'Type Four-Corner (1–6 digits, e.g. 122161), a–e to pick, [ / ] to page…',
      ],
      xhzd_no: [
        '輸入李範文《夏漢字典》序號（如 0985），按 a–e 選字…',
        'Type Li Fanwen XHZD serial (e.g. 0985), a–e to pick…',
      ],
      phonetic: [
        '輸入龔煌城／簡化擬音（如 tshji、tja、ngwu），按 1–5 選字…',
        'Type GHC/GX reading (e.g. tshji, tja, ngwu), 1–5 to pick…',
      ],
      chinese: [
        '輸入中英文詞義（如 泣、佛、water、sky），按 1–5 選字…',
        'Type CN/EN gloss (e.g. 泣, 佛, water, sky), 1–5 to pick…',
      ],
      cangjie: [
        '輸入西夏倉頡碼（如 msbu、pa 輸部件），按 1–5 / 空白鍵選字，[ / ] 翻頁…',
        'Type Tangut Cangjie code (e.g. msbu, pa for parts), 1–5 / Space to pick, [ / ] to page…',
      ],
    };
    const ph = placeholders[mode] || placeholders.four_corner;
    if (qEl) qEl.placeholder = t(ph[0], ph[1]);
    if (statusEl && imeReady) {
      const isNum = mode === 'four_corner' || mode === 'xhzd_no';
      statusEl.textContent = t(
        `快捷鍵：${isNum ? 'a / b / c / d / e 選字上屏' : '1–5 選字上屏'} · Enter / 空白鍵選首字 · [ / ] 翻頁${mode === 'cangjie' ? ' · 鍵入 p + 字母可直接輸入 768 個西夏文部件' : ''}`,
        `Shortcuts: ${isNum ? 'a–e to commit' : '1–5 to commit'} · Enter / Space picks top · [ / ] to page${mode === 'cangjie' ? ' · Type p + letter for 768 Tangut components' : ''}`,
      );
    }
  }

  function setImeMode(mode, presetQuery) {
    STATE.imeMode = normalizeImeMode(mode);
    const qEl = document.getElementById('ime-query');
    if (qEl) {
      if (presetQuery !== undefined) qEl.value = presetQuery;
      else qEl.value = '';
    }
    updateImeModeUI();
    runImeSearch();
    if (qEl) qEl.focus();
  }

  function renderCangjieKeyboard() {
    const kbEl = document.getElementById('ime-cj-keyboard');
    if (!kbEl) return;
    const cj = STATE.cache.cangjie;
    if (STATE.imeMode !== 'cangjie' || !STATE.imeShowKb || !cj || !cj.roots) {
      kbEl.style.display = 'none';
      return;
    }
    kbEl.style.display = 'block';
    const qEl = document.getElementById('ime-query');
    const typed = (qEl ? qEl.value : '').trim().toLowerCase().replace(/[^a-z]/g, '');
    const nextKeys = STATE.imeNextKeys || {};
    const topCand = STATE.imeCandidates[0];

    const rowsHtml = CJ_QWERTY_ROWS.map((row, rowIdx) => {
      const padStyle = rowIdx === 1 ? 'padding-left:14px;' : rowIdx === 2 ? 'padding-left:28px;' : '';
      const keysHtml = Array.from(row)
        .map((letter) => {
          const glyphs = (cj.roots[letter] || []).slice(0, 3).join('');
          const cnt = nextKeys[letter] || 0;
          const isDead = typed.length > 0 && cnt === 0;
          const title = isDead
            ? t(`${letter.toUpperCase()}（當前前綴無續碼）`, `${letter.toUpperCase()} (no continuation)`)
            : t(`${letter.toUpperCase()}：${(cj.roots[letter] || []).join(' ')}（可續 ${cnt} 碼）`, `${letter.toUpperCase()}: ${(cj.roots[letter] || []).join(' ')} (${cnt} continuations)`);
          return `<button type="button" class="cj-key${isDead ? ' is-dead' : ''}" onclick="window.VyutpattiWeb.imePressKey('${letter}')" title="${esc(title)}">
            <span class="cj-key-top"><span class="cj-key-letter">${letter}</span>${cnt ? `<span class="cj-key-cnt">${cnt}</span>` : ''}</span>
            <span class="cj-key-glyphs txg">${esc(glyphs || '·')}</span>
          </button>`;
        })
        .join('');
      return `<div class="cj-key-row" style="${padStyle}">${keysHtml}</div>`;
    }).join('');

    kbEl.innerHTML = `
      <div class="cj-kb-head">
        <span>${esc(t('西夏倉頡字根鍵盤（河崎啓剛方案 · 亮鍵表示可續拼，灰鍵無續碼；按 p 輸部件）', 'Tangut Cangjie Key Chart (KAWASAKI Keigo · dimmed keys have no continuation; type p for parts)'))}</span>
        <span style="display:inline-flex;flex-wrap:wrap;gap:6px;">
          <button type="button" class="mini-act" style="${typed.startsWith('p') ? 'color:var(--accent);border-color:var(--border-accent);' : ''}" onclick="window.VyutpattiWeb.imePressKey('p_prefix')">${esc(t('p 部件直輸', 'p Components'))}</button>
          <button type="button" class="mini-act" onclick="window.VyutpattiWeb.imePressKey('back')">⌫ ${esc(t('退格', 'Back'))}</button>
          <button type="button" class="mini-act" onclick="window.VyutpattiWeb.imePressKey('clear')">${esc(t('清除', 'Clear'))}</button>
          ${topCand && typed ? `<button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiWeb.imePick(0)">Space → <span class="txg">${esc(topCand.ch)}</span></button>` : ''}
        </span>
      </div>
      ${rowsHtml}`;
  }

  function imePressKey(key) {
    const qEl = document.getElementById('ime-query');
    if (!qEl) return;
    if (key === 'clear') {
      qEl.value = '';
    } else if (key === 'back') {
      qEl.value = qEl.value.slice(0, -1);
    } else if (key === 'p_prefix') {
      qEl.value = 'p';
    } else {
      qEl.value = (qEl.value + key).toLowerCase().replace(/[^a-z]/g, '').slice(0, 12);
    }
    runImeSearch();
    qEl.focus();
  }

  async function initIme(presetMode, presetQuery) {
    const statusEl = document.getElementById('ime-status');
    if (presetMode) {
      STATE.imeMode = normalizeImeMode(presetMode);
    }
    if (!imeReady) {
      if (statusEl) statusEl.textContent = t('正在載入西夏倉頡（11,792 碼）與 7,058 字碼表…', 'Loading Tangut Cangjie (11,792 codes) & 7,058-glyph table…');
      await Promise.all([loadChars(), loadPhilologyExt(), loadCangjieTable()]);
      imeReady = true;
    }
    const qEl = document.getElementById('ime-query');
    if (presetQuery !== undefined && qEl) qEl.value = presetQuery;
    updateImeModeUI();
    imeSyncMeta();
    runImeSearch();
    if (qEl) qEl.focus();
  }

  function runImeSearch() {
    if (!imeReady) return;
    const qEl = document.getElementById('ime-query');
    let q = (qEl ? qEl.value : '').trim();
    if (STATE.imeMode === 'cangjie' && qEl) {
      const cleaned = qEl.value.toLowerCase().replace(/[^a-z]/g, '');
      if (cleaned !== qEl.value) qEl.value = cleaned;
      q = cleaned;
    }
    const noticeEl = document.getElementById('ime-cj-notice');
    const res = queryImeByMode(STATE.imeMode, q);

    STATE.imeNearMatch = res.near;
    STATE.imeNextKeys = res.nextKeys;

    if (noticeEl) {
      if (STATE.imeNearMatch && q) {
        noticeEl.style.display = 'block';
        noticeEl.textContent = t(
          `未見以「${q}」開頭的精確倉頡碼，以下顯示相差 1 鍵之近似字形候選（參考 mkpoli/tangut-input 容錯演算法）：`,
          `No exact Cangjie code starts with "${q}" — showing near matches within 1 key edit (mkpoli/tangut-input):`,
        );
      } else {
        noticeEl.style.display = 'none';
      }
    }

    STATE.imeCandidates = res.items;
    STATE.imePage = 0;
    renderImeCandidates();
    renderCangjieKeyboard();
  }

  function renderImeCandidates() {
    const grid = document.getElementById('ime-candidates');
    const ind = document.getElementById('ime-page-indicator');
    const prevBtn = document.getElementById('ime-prev-btn');
    const nextBtn = document.getElementById('ime-next-btn');
    if (!grid) return;

    const perPage = 5;
    const total = STATE.imeCandidates.length;
    const totalPages = Math.ceil(total / perPage);
    if (totalPages > 0 && STATE.imePage >= totalPages) STATE.imePage = totalPages - 1;
    if (STATE.imePage < 0) STATE.imePage = 0;

    if (ind) ind.textContent = totalPages > 0 ? `${STATE.imePage + 1}/${totalPages}` : '0/0';
    if (prevBtn) prevBtn.disabled = totalPages === 0 || STATE.imePage <= 0;
    if (nextBtn) nextBtn.disabled = totalPages === 0 || STATE.imePage >= totalPages - 1;

    const slice = STATE.imeCandidates.slice(STATE.imePage * perPage, (STATE.imePage + 1) * perPage);
    const qEl = document.getElementById('ime-query');
    const q = (qEl ? qEl.value : '').trim();
    const isNum = STATE.imeMode === 'four_corner' || STATE.imeMode === 'xhzd_no';
    const keys = isNum ? ['a', 'b', 'c', 'd', 'e'] : ['1', '2', '3', '4', '5'];

    if (!slice.length) {
      grid.innerHTML = q
        ? `<div style="font-size:12px;color:var(--text-muted);padding:4px 2px;">${esc(t(`找不到符合「${q}」的西夏文候選字。`, `No matching Tangut candidates for "${q}".`))}</div>`
        : '';
      return;
    }

    grid.innerHTML = slice
      .map((c, idx) => {
        const k = keys[idx] || '';
        const topMeta = c._cjCode
          ? (c._cjPrefix
              ? `<span style="color:var(--text-secondary);">${esc(c._cjPrefix)}</span><span style="color:#f87171;">${esc(c._cjRest || '')}</span>`
              : `<span style="color:var(--accent);">${esc(c._cjCode)}</span>`)
          : `<span style="color:var(--accent);">${esc(c.gx || c.four || '')}</span>`;
        const lfwSpan = c.lfw ? `<span style="color:var(--text-muted);margin-left:4px;">#${esc(c.lfw)}</span>` : '';
        return `
          <button type="button" class="ime-cand${idx === 0 ? ' is-first' : ''}" onclick="window.VyutpattiWeb.imePick(${idx})">
            <span class="ime-key">${esc(k)}</span>
            <span class="ime-glyph txg">${esc(c.ch)}</span>
            <span class="ime-info">
              <span class="ime-sub">${topMeta}${lfwSpan}</span>
              ${c.cn ? `<span class="ime-gl">${esc(c.cn)}</span>` : (c.four ? `<span class="ime-gl">${esc(c.four)}</span>` : '')}
              ${c.en ? `<span class="ime-en">${esc(c.en)}</span>` : ''}
            </span>
          </button>`;
      })
      .join('');
  }

  function imePick(idxOnPage) {
    const perPage = 5;
    const item = STATE.imeCandidates[STATE.imePage * perPage + idxOnPage];
    if (!item) return;
    const buf = document.getElementById('ime-buffer');
    if (buf) {
      const start = buf.selectionStart != null ? buf.selectionStart : buf.value.length;
      const end = buf.selectionEnd != null ? buf.selectionEnd : buf.value.length;
      buf.value = buf.value.slice(0, start) + item.ch + buf.value.slice(end);
      buf.selectionStart = buf.selectionEnd = start + item.ch.length;
      imeSyncMeta();
    }
    const qEl = document.getElementById('ime-query');
    if (qEl) {
      qEl.value = '';
      runImeSearch();
      qEl.focus();
    }
  }

  function handleImeKeydown(e) {
    const q = (e.target.value || '').trim();
    if (e.key === 'Escape' && q) {
      e.preventDefault();
      e.target.value = '';
      runImeSearch();
      return;
    }
    if (!STATE.imeCandidates.length) return;
    if (e.key === '[' || e.key === '-' || e.key === 'PageUp') {
      e.preventDefault();
      STATE.imePage = Math.max(0, STATE.imePage - 1);
      renderImeCandidates();
      return;
    }
    if (e.key === ']' || e.key === '=' || e.key === 'PageDown') {
      e.preventDefault();
      STATE.imePage += 1;
      renderImeCandidates();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      imePick(0);
      return;
    }
    const isNum = STATE.imeMode === 'four_corner' || STATE.imeMode === 'xhzd_no';
    const keys = isNum ? ['a', 'b', 'c', 'd', 'e'] : ['1', '2', '3', '4', '5'];
    const idx = keys.indexOf(e.key.toLowerCase());
    if (idx >= 0) {
      e.preventDefault();
      imePick(idx);
    }
  }

  /* -------------------- 3. Tangut Font Converter V1.5.1 (Delegated to docs/tangut-converter.js) -------------------- */
  async function initConverter(presetText) {
    if (window.VyutpattiConv && typeof window.VyutpattiConv.init === 'function') {
      await window.VyutpattiConv.init(presetText);
    }
  }

  function runConvert() {
    if (window.VyutpattiConv && typeof window.VyutpattiConv.render === 'function') {
      window.VyutpattiConv.render();
    }
  }

  /* -------------------- 4. Corpus, Vertical Ancient Book (《碎金》) & Parallel Browser -------------------- */
  let corpusReady = false;
  let suijinReady = false;

  const AB_LEIPZIG_TAGS =
    '1SG|2SG|3SG|1PL|2PL|3PL|1DU|2DU|3DU|DIR1|DIR2|DIR|NOM|ACC|GEN|DAT|LOC|ABL|ALL|ERG|ABS|OBL|OBJ|INSTR|INST|INS|INE|SUPE|SUBE|VOC|TERM|TOP|FOC|CAUS|APPL|APPR|IMP|IND|INDF|OPT|SUBJ|POT|PRS|PST|FUT|PFV|IPFV|IMPF|AOR|PRF|PROG|DUR|ACT|MID|PASS|PPP|PTCP|CVB|CONV|INF|AUX|COP|EXV|EX|SFP|FNL|COORD|CONJ|COND|CONC|DISJ|CMPR|COMP|NegP|NEG|PROH|NP|DEM|PROX|DIST|POSS|HON|ADV|ADJ|PART|CLF|PL|SG|DU|M|F|N|Q|AntiERG|QUOT|NMLZ|COM|ORD|NVOL|VOL|INTR|TR|RECP|RCP|REFL|AGR|NEC|MOD|LV|PN|TMP|REL|REDUP|RED|ITR|DISTR|INT';

  const AB_LEIPZIG_RE = new RegExp(
    '(^|[\\s(\\[（,;；/·])([-=.~]?(?:' + AB_LEIPZIG_TAGS + ')(?:[-.:=~](?:' + AB_LEIPZIG_TAGS + '))*[-=~]?)(?=$|[\\s)\\]）,:;；/·（(])' +
      '|(^|[\\s(\\[（,;；/·])((?:' + AB_LEIPZIG_TAGS + ')(?:[-.:=~](?:' + AB_LEIPZIG_TAGS + '))*[-=~])(?=[^\\s\\-=~])' +
      '|([-=.~](?:' + AB_LEIPZIG_TAGS + ')(?:[-.:=~](?:' + AB_LEIPZIG_TAGS + '))*)(?=$|[\\s)\\]）,:;；/·（(\\-=.~])',
    'g'
  );

  function renderAbLeipzigText(raw) {
    if (!raw) return '—';
    const str = String(raw);
    let out = '';
    let last = 0;
    AB_LEIPZIG_RE.lastIndex = 0;
    let m;
    while ((m = AB_LEIPZIG_RE.exec(str)) !== null) {
      const prefix = m[1] || m[3] || '';
      const abbr = m[2] || m[4] || m[5] || '';
      if (!abbr) continue;
      const start = m.index + prefix.length;
      if (start > last) out += esc(str.slice(last, start));
      out += '<span class="ab-leipzig-tag">' + esc(abbr) + '</span>';
      last = start + abbr.length;
    }
    if (last < str.length) out += esc(str.slice(last));
    return out || esc(str);
  }

  function syncCorpusTabButtons() {
    const isAncient = STATE.corpusTab === 'ancient';
    const isTb = STATE.corpusTab === 'tinbreaker';
    const bid = STATE.suijin.bookId || 'suijin';

    document.getElementById('cshelf-suijin')?.classList.toggle('is-active', isAncient && bid === 'suijin');
    document.getElementById('cshelf-ezang15')?.classList.toggle('is-active', isAncient && bid === 'ezang15');
    document.getElementById('cshelf-leilin')?.classList.toggle('is-active', isAncient && bid === 'leilin');
    document.getElementById('cshelf-gloss')?.classList.toggle('is-active', STATE.corpusTab === 'gloss');
    document.getElementById('cshelf-parallel')?.classList.toggle('is-active', STATE.corpusTab === 'parallel');
    document.getElementById('cshelf-tinbreaker')?.classList.toggle('is-active', isTb);

    const titleEl = document.getElementById('corpus-view-title');
    const subEl = document.getElementById('corpus-view-sub');
    if (titleEl) {
      titleEl.innerHTML =
        '<span class="zh-only">西夏語語料庫 · 萊比錫標註與古籍豎排</span><span class="en-only">Tangut Corpus · Leipzig Glosses &amp; Vertical Classics</span>';
    }
    if (subEl) {
      subEl.innerHTML = isAncient
        ? '<span class="zh-only">古籍豎排筒子頁與逐列對齊之 GX2024.11 萊比錫標註（點選任一豎列可即時定位下方標註，點選任一西夏字可線上查詞）</span><span class="en-only">Vertical woodblock spreads aligned column-by-column with GX2024.11 Leipzig glosses (click any column to focus its gloss, or click any Tangut word to look up live)</span>'
        : isTb
          ? '<span class="zh-only">跨文獻開源語料檢索（《類林》《海龍王經》《妙法蓮華心經》《萬病散》《碎金》）· 致謝 <a href="https://github.com/tinbreaker/tangut-text" target="_blank" rel="noopener" style="color:var(--accent);">tinbreaker/tangut-text ↗</a></span><span class="en-only">Multi-text open Tangut corpus (Leilin, Dragon King Sūtra, Lotus Heart Sūtra, Wanbingsan, Suijin) · Thanks to <a href="https://github.com/tinbreaker/tangut-text" target="_blank" rel="noopener" style="color:var(--accent);">tinbreaker/tangut-text ↗</a></span>'
          : '<span class="zh-only">《居庸關雲台東壁〈造塔功德記〉》· 177 條人工審定萊比錫語料 · 264 條夏藏漢回鶻四語平行勘同</span><span class="en-only">Juyongguan Cloud Platform East-Wall Inscription · 177 Verified Leipzig Clauses · 264 4-Language Parallel Units</span>';
    }
  }

  async function initCorpus(presetQuery, presetTab, presetBook) {
    const statusEl = document.getElementById('corpus-status');
    const qEl = document.getElementById('corpus-input');
    if (presetQuery !== undefined && qEl) qEl.value = presetQuery;
    if (presetTab && ['ancient', 'gloss', 'parallel', 'tinbreaker'].includes(presetTab)) {
      STATE.corpusTab = presetTab;
    }
    if (presetBook && ANCIENT_BOOK_CATALOG.some((b) => b.id === presetBook)) {
      if (STATE.suijin.bookId !== presetBook) {
        STATE.suijin.bookId = presetBook;
        STATE.suijin.folioIndex = 0;
        STATE.suijin.selectedColId = null;
      }
    }
    syncCorpusTabButtons();

    if (STATE.corpusTab === 'tinbreaker') {
      if (!STATE.cache.tinbreaker) {
        if (statusEl) statusEl.textContent = t('正在載入西夏開源古籍語料（3,170 條）…', 'Loading open Tangut corpus (3,170 entries)…');
        await loadTinbreakerCorpus();
      }
      const tb = STATE.cache.tinbreaker;
      if (statusEl && tb) {
        statusEl.textContent = t(
          '已載入：共 ' + tb.items.length.toLocaleString() + ' 條語料（含《類林》卷二至卷十 2,985 行［OCR 自史金波等《類林研究》刻本圖版］、《佛為海龍王說法印經》26 句、《妙法蓮華心經》三寫本、《萬病散》、《新集碎金置掌文》）',
          'Loaded: ' + tb.items.length.toLocaleString() + ' entries (Leilin Vols. 2–10 [2,985 lines, OCR’d from Shi Jinbo et al. 1993 woodblock plates], Dragon King Sūtra, Lotus Heart Sūtra, Wanbingsan, Suijin)'
        );
      }
      renderCorpus();
      return;
    }

    if (STATE.corpusTab === 'ancient') {
      const bid = STATE.suijin.bookId || 'suijin';
      if (!STATE.cache[bid]) {
        if (statusEl) statusEl.textContent = t('正在載入古籍豎排與萊比錫語料…', 'Loading vertical woodblock edition & Leipzig glosses…');
        await loadAncientBook(bid);
      }
      suijinReady = true;
      const loaded = STATE.cache[bid];
      if (statusEl && loaded && loaded.book) {
        statusEl.textContent = t(
          '已載入：' + loaded.book.title + ' · ' + loaded.book.folios.length + ' 葉豎排古籍 · ' + loaded.entries.length + ' 條 GX2024.11 萊比錫逐詞標註',
          'Loaded: ' + loaded.book.title + ' · ' + loaded.book.folios.length + ' vertical folios · ' + loaded.entries.length + ' GX2024.11 Leipzig glosses'
        );
      }
      renderCorpus();
      return;
    }

    if (!corpusReady) {
      if (statusEl) statusEl.textContent = t('正在載入居庸關西夏語語料庫…', 'Loading Juyongguan Tangut corpus…');
      await loadCorpus();
      corpusReady = true;
    }
    if (statusEl) {
      statusEl.textContent = t(
        '已載入：《居庸關雲台東壁〈造塔功德記〉》177 條人工審定萊比錫語料 · 264 條夏藏漢回鶻四語勘同',
        'Loaded: Juyongguan Cloud Platform East-Wall Inscription · 177 verified Leipzig clauses · 264 4-language parallel units'
      );
    }
    renderCorpus();
  }

  function renderFishtailSvg(inverted) {
    return `<svg width="22" height="12" viewBox="0 0 22 12" style="flex-shrink:0;color:var(--ab-border);${inverted ? 'transform:rotate(180deg);' : ''}" aria-hidden="true"><path d="M1 1 H21 V11 L11 6.5 L1 11 Z" fill="currentColor" opacity="0.88"/></svg>`;
  }

  function renderWoodblockFolioHtml(book, folio) {
    const colsPerHalf = book.columnsPerHalfPage || 5;
    const padHalf = (cols) => {
      const arr = cols.slice();
      while (arr.length < colsPerHalf) arr.push(null);
      return arr;
    };
    const renderCol = (col) => {
      if (!col) return '<div class="ancient-col" aria-hidden="true"></div>';
      const active = STATE.suijin.selectedColId === col.id;
      const interactive = Array.isArray(col.entryKeys) && col.entryKeys.length > 0;
      const isEn = getLang() === 'en';
      const colLbl = isEn ? (col.labelEn || col.label) : col.label;
      const titleTip = [colLbl, col.folioRef, interactive ? t('點擊檢視下方萊比錫標註', 'Click to jump to Leipzig gloss below') : ''].filter(Boolean).join(' · ');
      const isDense = (book.charsPerColumn || 11) > 14;
      const colStyleParts = [];
      if (col.kind === 'preface_title' || col.kind === 'main_title') colStyleParts.push('font-weight:500;');
      if (isDense) colStyleParts.push('font-size:1.22rem;letter-spacing:0.1em;');
      const weightStyle = colStyleParts.length ? ` style="${colStyleParts.join('')}"` : '';
      return `
        <div class="ancient-col${interactive ? ' ancient-col-interactive' : ''}${active ? ' ancient-col-active' : ''}"
             title="${esc(titleTip)}"
             ${interactive ? `role="button" tabindex="0" onclick="window.VyutpattiWeb.selectSuijinCol('${escJsAttr(col.id)}', ${folio.folioNumber - 1})"` : ''}>
          <div class="ancient-vertical-text"${weightStyle}>${esc(col.text)}</div>
          ${col.subText ? `<div class="ancient-vertical-subtext">${esc(col.subText)}</div>` : ''}
          ${colLbl ? `<span class="ancient-col-badge">${esc(colLbl)}</span>` : ''}
        </div>`;
    };
    const leftHtml = padHalf(folio.leftHalf || []).map(renderCol).join('');
    const rightHtml = padHalf(folio.rightHalf || []).map(renderCol).join('');
    const showBanxin =
      book.hasCenterSpine !== undefined
        ? Boolean(book.hasCenterSpine)
        : Boolean(book.runningTitle && String(book.runningTitle).trim().length > 0);
    const hasRight = (folio.rightHalf || []).length > 0;
    const hasLeft = (folio.leftHalf || []).length > 0;
    const singleHalfOnly = !showBanxin && (hasRight !== hasLeft);
    const innerCls = showBanxin
      ? 'ancient-folio-inner'
      : singleHalfOnly
        ? 'ancient-folio-inner ancient-folio-inner-single'
        : 'ancient-folio-inner ancient-folio-inner-nobanxin';
    const banxinHtml = showBanxin
      ? `<div class="ancient-banxin">
            <div class="ancient-banxin-group">
              ${renderFishtailSvg(false)}
              <div class="ancient-banxin-title">${esc(book.runningTitle || '')}</div>
            </div>
            <div class="ancient-banxin-group">
              <div class="ancient-banxin-num">${esc(folio.folioLabel)}</div>
              ${renderFishtailSvg(true)}
            </div>
          </div>`
      : '';
    const denseCls = colsPerHalf >= 7 ? ' ancient-folio-dense' : '';
    return `
      <div class="ancient-folio-outer${denseCls}">
        <div class="${innerCls}">
          ${showBanxin || hasLeft || !hasRight ? `<div class="ancient-half-leaf">${leftHtml}</div>` : ''}
          ${banxinHtml}
          ${showBanxin || hasRight ? `<div class="ancient-half-leaf">${rightHtml}</div>` : ''}
        </div>
      </div>`;
  }

  function renderWoodblockCoverHtml(book) {
    const cov = book.coverImages || {};
    const isEn = getLang() === 'en';
    const bTitle = isEn ? (book.titleEn || book.title) : book.title;
    const cap = isEn
      ? (cov.captionEn || bTitle + ' · Vertical Woodblock Title Leaves')
      : (cov.caption || book.title + ' · 古籍豎排題頁');
    return `
      <div class="ancient-folio-outer">
        <div class="ab-cover-inner">
          ${
            cov.main
              ? `<div class="ab-cover-imgs">
                   <img class="ab-cover-main" src="${esc(cov.main)}" alt="${esc(bTitle)}" />
                   ${cov.sub ? `<img class="ab-cover-sub" src="${esc(cov.sub)}" alt="${esc(t('副題', 'Subtitle leaf'))}" />` : ''}
                 </div>`
              : `<div class="ancient-vertical-text" style="font-size:2rem;">${esc(book.tangutTitle || bTitle)}</div>`
          }
          <div style="font-size:11.5px;letter-spacing:0.06em;color:var(--ab-ink-muted);">${esc(cap)}</div>
        </div>
      </div>`;
  }

  function renderSuijinGlossCard(entry) {
    const isEn = getLang() === 'en';
    const s = (entry.sentences && entry.sentences[0]) || { num: '', ex: entry.textSnippet || '', tokens: [], ft: '' };
    const dispNum = isEn ? (s.numEn || s.num || '') : (s.num || entry.sourceDoc || '');
    const dispFt = isEn ? (s.ftEn || s.ft || '') : (s.ft || '');
    const storeId = 'suijin:' + entry.key;
    const fmtTokOut = (val) => (String(val || '').includes(' ') ? '[' + val + ']' : String(val || ''));
    const glossAdapter = {
      n: dispNum || entry.key,
      ex: s.ex,
      ft: dispFt,
      t: (s.tokens || []).map((tk) => [tk.gla, tk.glb, fmtTokOut(isEn ? (tk.glcEn || tk.glc) : tk.glc)]),
    };
    GLOSS_STORE.set(storeId, glossAdapter);
    const showRaw = STATE.suijin.showRawKeys.has(entry.key);
    const rawMd = isEn ? (entry.markdownEn || formatObsidian(glossAdapter)) : (entry.markdown || formatObsidian(glossAdapter));
    const toksHtml = (s.tokens || [])
      .map(
        (tk) => {
          const glcVal = isEn ? (tk.glcEn || tk.glc) : tk.glc;
          return `
        <div class="gloss-tok">
          <button type="button" class="tok-btn txg" title="${esc(t('點擊查詞', 'Look up in Lexicon'))}" onclick="window.VyutpattiWeb.lookup('${escJsAttr(tk.gla)}')">${esc(tk.gla)}</button>
          <span class="t-phon ipa">${esc(tk.glb)}</span>
          <span class="t-gl">${renderAbLeipzigText(glcVal)}</span>
        </div>`;
        }
      )
      .join('');

    const prov =
      window.VyutpattiCitation && typeof window.VyutpattiCitation.classifyExampleProvenance === 'function'
        ? window.VyutpattiCitation.classifyExampleProvenance({
            status: entry.status || 'draft',
            model: entry.engine || 'V4 MLX',
          })
        : null;
    const provBadgeHtml = prov
      ? `<span class="draft-badge" style="${prov.tier === 'verified' ? 'color:#6ee7b7;border-color:rgba(52,211,153,0.35);background:rgba(52,211,153,0.12);' : ''}" title="${esc(isEn ? prov.tooltipEn : prov.tooltipZh)}">${esc(isEn ? prov.labelEn : prov.labelZh)}</span>`
      : '';

    return `
      <div class="ab-gloss-entry">
        <div class="ab-entry-meta">
          <div class="ab-entry-meta-left">
            <span class="ab-entry-num">${esc(dispNum)}</span>
            ${provBadgeHtml}
            ${!isEn && entry.reviewerNote ? `<span class="ab-entry-rev">· ${esc(entry.reviewerNote)}</span>` : ''}
          </div>
          <span class="export-btns">
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.toggleSuijinRaw('${escJsAttr(entry.key)}')">${esc(showRaw ? t('排版', 'Formatted') : t('原始碼', 'Raw'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(storeId)}','obsidian',this)">Obsidian</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(storeId)}','latex',this)">LaTeX</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(storeId)}','typst',this)">Typst</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(storeId)}','txt',this)">TXT</button>
          </span>
        </div>
        ${
          showRaw
            ? `<pre class="ab-raw-pre">${esc(rawMd)}</pre>`
            : `
              <div class="txg" style="font-size:1.18rem;color:var(--text-primary);line-height:1.5;">${esc(s.ex)}</div>
              <div class="gloss-row" style="padding:2px 0 8px;">${toksHtml}</div>
              <div class="gloss-ft" style="padding-top:10px;">
                <span>${esc(dispFt)}</span>
              </div>
            `
        }
      </div>`;
  }

  function renderSuijinAncientBook(outEl, q) {
    const bid = STATE.suijin.bookId || 'suijin';
    const payload = STATE.cache[bid];
    if (!payload || !payload.book) {
      outEl.innerHTML = `<div class="empty-state">${esc(t('正在載入豎排古籍…', 'Loading vertical ancient book…'))}</div>`;
      return;
    }
    const book = payload.book;
    const allEntries = payload.entries || [];
    const st = STATE.suijin;
    const isEn = getLang() === 'en';

    const bookSwitcherHtml = renderTierNoticeBarHtml(
      classifyTangutTier(bid + ' ' + (book.title || ''), false),
      isEn ? (book.titleEn || book.title) : book.title
    );
    const hasCover = Boolean(book.coverImages && book.coverImages.main);
    const minIdx = hasCover ? -1 : 0;
    const maxIdx = Math.max(0, (book.folios || []).length - 1);
    const curIdx = Math.max(minIdx, Math.min(maxIdx, st.folioIndex));
    const curFolio = curIdx >= 0 ? book.folios[curIdx] : null;

    // Locate selected column metadata if any
    let selectedColInfo = null;
    if (st.selectedColId) {
      for (const f of book.folios) {
        for (const col of (f.rightHalf || []).concat(f.leftHalf || [])) {
          if (col.id === st.selectedColId) {
            selectedColInfo = { col, folio: f };
            break;
          }
        }
        if (selectedColInfo) break;
      }
    }

    // Folio nav pills
    const bTitle = isEn ? (book.titleEn || book.title) : book.title;
    const bSub = isEn ? (book.subtitleEn || book.subtitle || '') : (book.subtitle || '');
    const bCit = isEn ? (book.citationEn || book.citation || '') : (book.citation || '');
    const folioLabelStr = (f) => (isEn ? 'Folio ' + f.folioNumber : '第 ' + f.folioLabel + ' 葉');
    const folioSecStr = (f) => (isEn ? (f.sectionEn || f.section) : f.section);
    // Volume quick-jump bar for multi-volume woodblock books (e.g. Leilin Vols. 2–10)
    const volumes = [];
    for (let i = 0; i < book.folios.length; i++) {
      const f = book.folios[i];
      if (f.volume && (!volumes.length || volumes[volumes.length - 1].zh !== f.volume)) {
        volumes.push({ zh: f.volume, en: f.volumeEn || f.volume, startIdx: i, endIdx: i });
      } else if (volumes.length && f.volume === volumes[volumes.length - 1].zh) {
        volumes[volumes.length - 1].endIdx = i;
      }
    }
    const activeVol = volumes.length > 1
      ? (volumes.find((v) => curIdx >= v.startIdx && curIdx <= v.endIdx) || volumes[0])
      : null;
    const volJumpHtml = volumes.length > 1
      ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px;">
           ${volumes.map((v) => {
             const act = activeVol && activeVol.zh === v.zh;
             const count = v.endIdx - v.startIdx + 1;
             return `<button type="button" class="ab-folio-pill${act ? ' is-active' : ''}" onclick="window.VyutpattiWeb.setSuijinFolio(${v.startIdx})">${esc(isEn ? v.en : v.zh.replace('類林', ''))} (${count})</button>`;
           }).join('')}
         </div>`
      : '';
    const visibleFolios = activeVol
      ? book.folios.map((f, idx) => ({ f, idx })).slice(activeVol.startIdx, activeVol.endIdx + 1)
      : book.folios.map((f, idx) => ({ f, idx }));
    const pillsHtml =
      (hasCover
        ? `<button type="button" class="ab-folio-pill${curIdx === -1 ? ' is-active' : ''}" onclick="window.VyutpattiWeb.setSuijinFolio(-1)">${esc(t('封面題頁', 'Cover'))}</button>`
        : '') +
      visibleFolios
        .map(
          ({ f, idx }) =>
            `<button type="button" class="ab-folio-pill${curIdx === idx ? ' is-active' : ''}" title="${esc(folioLabelStr(f) + ' · ' + folioSecStr(f))}" onclick="window.VyutpattiWeb.setSuijinFolio(${idx})">${esc(isEn ? 'F.' + f.folioNumber : '葉' + f.folioLabel)}</button>`
        )
        .join('');

    // Canvas HTML (paged vs all — for multi-volume books, 'all' expands the active volume cleanly)
    let canvasInner;
    if (st.viewMode === 'paged') {
      canvasInner = `<div class="ab-canvas-min">${curIdx === -1 ? renderWoodblockCoverHtml(book) : curFolio ? renderWoodblockFolioHtml(book, curFolio) : ''}</div>`;
    } else {
      const expandList = activeVol ? book.folios.slice(activeVol.startIdx, activeVol.endIdx + 1) : book.folios;
      canvasInner =
        `<div class="ab-canvas-min" style="display:flex;flex-direction:column;gap:24px;">` +
        (hasCover && !activeVol ? renderWoodblockCoverHtml(book) : '') +
        expandList
          .map(
            (f) => `
              <div>
                <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);margin-bottom:6px;">
                  <span>${esc(folioLabelStr(f))} · ${esc(folioSecStr(f))}</span>
                  <span>${esc(t('右起豎排（右半葉 → 左半葉）', 'Vertical RTL (Right Half → Left Half)'))}</span>
                </div>
                ${renderWoodblockFolioHtml(book, f)}
              </div>`
          )
          .join('') +
        `</div>`;
    }

    const viewerHtml = `
      <div class="ab-viewer-card">
        <div class="ab-head">
          <div>
            <div class="ab-title-row">
              <svg class="ui-ico ui-ico-md" style="color:var(--accent);" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 12h-5"/><path d="M15 8h-5"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/></svg>
              <h3>${esc(bTitle)}</h3>
              ${book.tangutTitle ? `<span class="ab-txg-badge">${esc(book.tangutTitle)}</span>` : ''}
              <span class="draft-badge" title="${esc(bid === 'leilin' ? t('機器預標註數位展演本（V4 + 現代漢語，部分行目尚未經逐字人工審定）', 'Machine-glossed vertical edition (V4 + Modern Chinese); verify against primary witness before citing') : t('本豎排古籍由機器 OCR + 自動萊比錫預標註生成，尚未經人工語文學審校，僅供流程展示', 'Machine-OCR & Machine-glossed showcase edition (not human-proofread)'))}">${esc(bid === 'leilin' ? t('機器預標註 Machine · V4 Draft', 'Machine · V4 Draft') : t('機器辨識與預標註 Machine · OCR + V4 Draft', 'Machine · OCR + V4 Draft'))}</span>
              <span class="ab-meta-badge">${esc(t('右起豎排 · 筒子頁古籍版式 · 共 ' + book.folios.length + ' 葉', 'Vertical RTL Woodblock Spread · ' + book.folios.length + ' Folios'))}</span>
            </div>
            <p class="ab-sub">${esc(bSub)}${isEn ? ' (' : '（'}${esc(t('點擊任一豎欄即可定位下方對應之萊比錫標註', 'Click any vertical column to focus its Leipzig gloss below'))}${isEn ? ')' : '）'}</p>
          </div>
          <div class="ab-actions">
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.toggleSuijinViewMode()">${esc(st.viewMode === 'paged' ? t(activeVol ? '展開本卷' : '展開全書', activeVol ? 'Full Vol.' : 'Full Book') : t('逐葉翻閱', 'Paged'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.toggleSuijinPaperMode()">${esc(st.paperMode === 'paper' ? t('墨箋暗色', 'Dark Ink') : t('宣紙古刻', 'Xuan Paper'))}</button>
          </div>
        </div>
        ${volJumpHtml}
        ${
          st.viewMode === 'paged'
            ? `<div class="ab-nav-row">
                 <div class="ab-folio-pills">${pillsHtml}</div>
                 <div class="ab-pager">
                   <button type="button" class="mini-act" ${curIdx <= minIdx ? 'disabled style="opacity:0.35;pointer-events:none;"' : ''} onclick="window.VyutpattiWeb.setSuijinFolio(${Math.max(minIdx, curIdx - 1)})">← ${esc(t('上一葉', 'Prev'))}</button>
                   <span class="ab-pager-label">${curIdx === -1 ? esc(t('封面', 'Cover')) : esc((curFolio ? folioLabelStr(curFolio) : '') + ' · ' + (curFolio ? folioSecStr(curFolio) : ''))}</span>
                   <button type="button" class="mini-act" ${curIdx >= maxIdx ? 'disabled style="opacity:0.35;pointer-events:none;"' : ''} onclick="window.VyutpattiWeb.setSuijinFolio(${Math.min(maxIdx, curIdx + 1)})">${esc(t('下一葉', 'Next'))} →</button>
                 </div>
               </div>`
            : ''
        }
        <div class="ab-canvas-wrap ${st.paperMode === 'paper' ? 'ancient-folio-paper' : 'ancient-folio-dark'}">
          ${canvasInner}
        </div>
        ${bCit ? `<div class="ab-citation">${esc(bCit)}</div>` : ''}
      </div>`;

    // Filter Leipzig gloss entries below
    let displayed = allEntries;
    if (selectedColInfo && selectedColInfo.col.entryKeys.length > 0) {
      const kset = new Set(selectedColInfo.col.entryKeys);
      displayed = displayed.filter((e) => kset.has(e.key));
    } else if (st.glossScope === 'folio' && curFolio) {
      const fset = new Set();
      for (const col of (curFolio.rightHalf || []).concat(curFolio.leftHalf || [])) {
        for (const k of col.entryKeys || []) fset.add(k);
      }
      if (fset.size > 0) displayed = displayed.filter((e) => fset.has(e.key));
    }

    if (q) {
      const terms = q.split(/\s+/).filter(Boolean);
      displayed = displayed.filter((e) => {
        const s0 = (e.sentences && e.sentences[0]) || {};
        const blob = foldZh(
          [
            e.textSnippet || '',
            e.syntaxNote || '',
            e.reviewerNote || '',
            s0.num || '',
            s0.numEn || '',
            s0.ex || '',
            s0.ft || '',
            s0.ftEn || '',
            ...(s0.tokens || []).flatMap((tk) => [tk.gla, normPhon(tk.glb), tk.glc, tk.glcEn || '']),
          ].join(' ')
        );
        return terms.every((term) => blob.includes(term) || blob.includes(normPhon(term)));
      });
    }

    const maxCards = 120;
    const renderList = displayed.length > maxCards ? displayed.slice(0, maxCards) : displayed;
    const truncHintHtml =
      displayed.length > maxCards
        ? `<div style="margin-top:12px;font-size:12px;color:var(--text-muted);text-align:center;">${esc(t('已顯示前 ' + maxCards + ' 條（共 ' + displayed.length + ' 條），請使用上方檢索欄篩選或切換「當前葉標註」精準檢視。', 'Showing first ' + maxCards + ' of ' + displayed.length + ' entries. Use search above or switch to "Current Folio" to browse precisely.'))}</div>`
        : '';

    const glossSectionHtml = `
      <div id="suijin-gloss-anchor">
        <div class="ab-gloss-bar">
          <div class="ab-gloss-bar-left">
            <svg class="ui-ico ui-ico-md" style="color:var(--accent);" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
            <h3>${esc(t('萊比錫逐詞標註（Leipzig Interlinear Glossing）', 'Leipzig Interlinear Glossing'))}</h3>
            <span class="count-pill">${displayed.length} / ${allEntries.length}</span>
            ${
              selectedColInfo
                ? `<button type="button" class="ab-focus-pill" onclick="window.VyutpattiWeb.clearSuijinCol()">
                     <span>${esc(t('已定位：葉' + selectedColInfo.folio.folioLabel + ' · ' + (selectedColInfo.col.label || selectedColInfo.col.id), 'Focused: Folio ' + selectedColInfo.folio.folioNumber + ' · ' + (selectedColInfo.col.labelEn || selectedColInfo.col.label || selectedColInfo.col.id)))}</span>
                     <span>×</span>
                   </button>`
                : ''
            }
          </div>
          <div class="ab-scope-btns">
            <button type="button" class="ab-scope-btn${!selectedColInfo && st.glossScope === 'folio' ? ' is-active' : ''}" onclick="window.VyutpattiWeb.setSuijinScope('folio')">${esc(t('當前葉標註', 'Current Folio'))}</button>
            <button type="button" class="ab-scope-btn${!selectedColInfo && st.glossScope === 'all' ? ' is-active' : ''}" onclick="window.VyutpattiWeb.setSuijinScope('all')">${esc(t('全書全部標註 (' + allEntries.length + ')', 'All Glosses (' + allEntries.length + ')'))}</button>
          </div>
        </div>
        ${
          displayed.length === 0
            ? `<div class="empty-state">${esc(t('此條件下尚無對應之萊比錫標註條目。', 'No matching Leipzig gloss entries.'))}</div>`
            : `<div class="corpus-list">${renderList.map(renderSuijinGlossCard).join('')}</div>${truncHintHtml}`
        }
      </div>`;

    outEl.innerHTML = bookSwitcherHtml + viewerHtml + glossSectionHtml;
  }

  function formatObsidian(g) {
    const gla = g.t.map((x) => x[0]).join(' ');
    const glb = g.t.map((x) => x[1]).join(' ');
    const glc = g.t.map((x) => x[2]).join(' ');
    return '```gloss\n\\num ' + g.n + '\n\\ex ' + g.ex + '\n\\gla ' + gla + '\n\\glb ' + glb + '\n\\glc ' + glc + '\n\\ft ' + g.ft + '\n```';
  }

  function formatLatex(g) {
    const tagSc = (s) => s.replace(/\b([A-Z]{2,}[0-9]*)\b/g, '\\textsc{$1}');
    const gla = g.t.map((x) => x[0]).join(' ');
    const glb = g.t.map((x) => x[1]).join(' ');
    const glc = g.t.map((x) => tagSc(x[2])).join(' ');
    return '\\ex\n\\begingl\n\\gla ' + gla + '//\n\\glb ' + glb + '//\n\\glc ' + glc + '//\n\\glft `' + g.ft + "'//\n\\endgl\n\\xe";
  }

  function formatTypst(g) {
    const q = (arr) => arr.map((s) => '"' + String(s).replace(/"/g, '\\"') + '"').join(', ');
    return '#example((\n  source: (' + q(g.t.map((x) => x[0])) + '),\n  transliteration: (' + q(g.t.map((x) => x[1])) + '),\n  gloss: (' + q(g.t.map((x) => x[2])) + '),\n  translation: "' + String(g.ft).replace(/"/g, '\\"') + '",\n))';
  }

  function visualWidthTxt(str) {
    let w = 0;
    for (const ch of String(str || '')) {
      if (/^[\p{Mn}\p{Me}\p{Cf}]$/u.test(ch)) continue;
      const cp = ch.codePointAt(0) || 0;
      if (cp === 0x0f71 || (cp >= 0x0f72 && cp <= 0x0f84) || cp === 0x0f86 || cp === 0x0f87 || (cp >= 0x0f90 && cp <= 0x0fbc)) continue;
      const wide =
        (cp >= 0x17000 && cp <= 0x18aff) ||
        (cp >= 0x18d00 && cp <= 0x18d7f) ||
        cp === 0x16fe0 ||
        (cp >= 0x2e80 && cp <= 0x303e) ||
        (cp >= 0x3040 && cp <= 0xa4cf) ||
        (cp >= 0xac00 && cp <= 0xd7a3) ||
        (cp >= 0xf900 && cp <= 0xfaff) ||
        (cp >= 0xff01 && cp <= 0xff60) ||
        (cp >= 0x20000 && cp <= 0x3fffd);
      w += wide ? 2 : 1;
    }
    return w;
  }

  function formatAlignedTxt(g) {
    const toks = g.t || [];
    const tiers = [
      toks.map((x) => String(x[0] || '')),
      toks.map((x) => String(x[1] || '')),
      toks.map((x) => String(x[2] || '').replace(/^\[(.*)\]$/, '$1')),
    ];
    const colWidths = toks.map((_, i) =>
      Math.max(visualWidthTxt(tiers[0][i]), visualWidthTxt(tiers[1][i]), visualWidthTxt(tiers[2][i]))
    );
    const pad = (s, w) => {
      const dw = visualWidthTxt(s);
      return dw >= w ? s : s + ' '.repeat(w - dw);
    };
    const lines = [];
    if (g.n) lines.push('[' + g.n + ']');
    lines.push(g.ex || tiers[0].join(''));
    for (const row of tiers) {
      lines.push(colWidths.map((w, i) => pad(row[i] || '', w)).join('  ').trimEnd());
    }
    if (g.ft) lines.push('譯文：' + g.ft);
    return lines.join('\n');
  }

  const GLOSS_STORE = new Map();

  function renderGlossCard(g, forcedTier) {
    const isEn = getLang() === 'en';
    const dispFt = isEn ? (g.ftEn || g.ft) : g.ft;
    const fmtTokOut = (val) => (String(val || '').includes(' ') ? '[' + val + ']' : String(val || ''));
    const exportObj = isEn
      ? {
          n: g.n,
          ex: g.ex,
          ft: dispFt,
          t: (g.t || []).map((tk, idx) => [tk[0], tk[1], fmtTokOut((g.te && g.te[idx]) || tk[2])]),
        }
      : g;
    GLOSS_STORE.set(g.n, exportObj);
    const validForced = forcedTier === 3 || forcedTier === 2 || forcedTier === 1 || forcedTier === 'mixed' ? forcedTier : null;
    const tier = validForced || classifyTangutTier((g.g || '') + ' ' + (g.n || ''), (g.p || []).length > 0);
    const parallels = (g.p || [])
      .map((p) => `<span class="par-chip"><strong>${esc(p[1] || p[0])}</strong> ${esc(p[2])}</span>`)
      .join('');
    const toks = (g.t || [])
      .map(
        (tk, idx) => {
          const glcVal = isEn ? ((g.te && g.te[idx]) || tk[2]) : tk[2];
          return `
        <div class="gloss-tok">
          <button type="button" class="tok-btn txg" title="${esc(t('點擊查詞', 'Look up in Lexicon'))}" onclick="window.VyutpattiWeb.lookup('${escJsAttr(tk[0])}')">${esc(tk[0])}</button>
          <span class="t-phon ipa">${esc(tk[1])}</span>
          <span class="t-gl">${renderAbLeipzigText(glcVal)}</span>
        </div>`;
        }
      )
      .join('');
    return `
      <div class="glass-box corpus-card">
        <div class="gloss-header">
          <span style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;">${renderTierBadgeHtml(tier, true)}<strong>#${esc(g.n)}</strong> · <span class="txg" style="color:var(--text-primary);font-size:15px;">${esc(g.ex)}</span></span>
          <span class="export-btns">
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(g.n)}','obsidian',this)">Obsidian</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(g.n)}','latex',this)">LaTeX</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(g.n)}','typst',this)">Typst</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${escJsAttr(g.n)}','txt',this)">TXT</button>
          </span>
        </div>
        <div class="gloss-row">${toks}</div>
        <div class="gloss-ft">
          <span>${esc(dispFt)}</span>
          ${parallels ? `<span class="par-row">${parallels}</span>` : ''}
        </div>
      </div>`;
  }

  function renderCorpus() {
    const outEl = document.getElementById('corpus-results');
    const qEl = document.getElementById('corpus-input');
    const parControls = document.getElementById('parallel-controls');
    const tbControls = document.getElementById('tinbreaker-controls');
    const rubbingCard = document.getElementById('jyg-rubbing-card');
    if (!outEl) return;

    const q = foldZh((qEl ? qEl.value : '').trim());

    if (rubbingCard) {
      rubbingCard.style.display = STATE.corpusTab === 'ancient' || STATE.corpusTab === 'tinbreaker' ? 'none' : '';
    }
    if (parControls) {
      parControls.style.display = STATE.corpusTab === 'parallel' ? 'flex' : 'none';
    }
    if (tbControls) {
      tbControls.style.display = STATE.corpusTab === 'tinbreaker' ? 'flex' : 'none';
    }

    if (STATE.corpusTab === 'tinbreaker') {
      if (!STATE.cache.tinbreaker) {
        void initCorpus(undefined, 'tinbreaker');
        return;
      }
      const tb = STATE.cache.tinbreaker;
      const isEn = getLang() === 'en';
      const srcTierMap = new Map();
      const tierItemCounts = { all: (tb.items || []).length, 3: 0, 2: 0, 1: 0 };
      for (const s of tb.sources || []) {
        const sTier = classifyTangutTier(s.id + ' ' + s.zh + ' ' + s.en, false);
        srcTierMap.set(s.id, sTier);
        if (sTier === 3 || sTier === 2 || sTier === 1) tierItemCounts[sTier] += s.count || 0;
      }
      if (tbControls) {
        const tierBar = `
          <div class="tier-filter-row">
            <span style="font-size:11px;color:var(--text-muted);margin-right:2px;">${esc(t('可驗性等級：', 'Verifiability Tier:'))}</span>
            <button type="button" class="mini-act${STATE.tinbreakerTier === 'all' ? ' is-active' : ''}" onclick="window.VyutpattiWeb.setTinbreakerTier('all')">${esc(t('全部等級', 'All Tiers'))} (${tierItemCounts.all})</button>
            ${[3, 2, 1].map((tn) => {
              const m = CORPUS_TIER_META[tn];
              return `<button type="button" class="mini-act${STATE.tinbreakerTier === String(tn) ? ' is-active' : ''}" onclick="window.VyutpattiWeb.setTinbreakerTier('${tn}')"><span class="tier-badge ${m.cls}" style="border:none;background:transparent;padding:0;"><span class="tier-dot"></span>${esc(t(m.shortZh, m.shortEn))}</span> (${tierItemCounts[tn]})</button>`;
            }).join('')}
          </div>`;
        const visibleSources = (tb.sources || []).filter(
          (s) => STATE.tinbreakerTier === 'all' || String(srcTierMap.get(s.id)) === STATE.tinbreakerTier
        );
        const allBtn = `<button type="button" class="mini-act${STATE.tinbreakerSource === 'all' ? ' is-active' : ''}" onclick="window.VyutpattiWeb.setTinbreakerSource('all')">${esc(t('當前層級全部', 'All in Tier'))}</button>`;
        const srcBtns = visibleSources
          .map((s) => {
            const st = srcTierMap.get(s.id) || 'mixed';
            return `<button type="button" class="mini-act${STATE.tinbreakerSource === s.id ? ' is-active' : ''}" style="display:inline-flex;align-items:center;gap:5px;" onclick="window.VyutpattiWeb.setTinbreakerSource('${escJsAttr(s.id)}')">${renderTierBadgeHtml(st, true)}<span>${esc(isEn ? s.en : s.zh)} (${s.count})</span></button>`;
          })
          .join('');
        tbControls.innerHTML = tierBar + allBtn + srcBtns;
      }
      const items = (tb.items || []).filter((g) => {
        const gTier = srcTierMap.get(g.g) || classifyTangutTier(g.g || '', (g.p || []).length > 0);
        if (STATE.tinbreakerTier !== 'all' && String(gTier) !== STATE.tinbreakerTier) return false;
        if (STATE.tinbreakerSource !== 'all' && g.g !== STATE.tinbreakerSource) return false;
        if (!q) return true;
        if (foldZh(g.n || '').includes(q) || foldZh(g.ex || '').includes(q) || foldZh(g.ft || '').includes(q)) return true;
        if ((g.t || []).some((tk) => tk[0].includes(q) || normPhon(tk[1]).includes(normPhon(q)) || foldZh(tk[2]).includes(q))) return true;
        return (g.p || []).some((p) => foldZh(p[2] || '').includes(q));
      });
      if (!items.length) {
        outEl.innerHTML = `<div class="empty-state">${esc(t('無符合語料句', 'No matching clauses'))}</div>`;
        return;
      }
      const activeSrcObj = (tb.sources || []).find((s) => s.id === STATE.tinbreakerSource);
      const noticeHtml = activeSrcObj
        ? renderTierNoticeBarHtml(srcTierMap.get(activeSrcObj.id) || 'mixed', isEn ? activeSrcObj.en : activeSrcObj.zh)
        : STATE.tinbreakerTier !== 'all'
        ? renderTierNoticeBarHtml(Number(STATE.tinbreakerTier), '')
        : '';
      outEl.innerHTML =
        noticeHtml +
        `<div class="res-section-title">${esc(t('tinbreaker/tangut-text 符合語料句', 'Matching tinbreaker/tangut-text Clauses'))} <span class="count-pill">${items.length} / ${tb.items.length}</span></div>` +
        `<div class="corpus-list">${items.slice(0, 40).map((g) => renderGlossCard(g, srcTierMap.get(g.g))).join('')}</div>` +
        (items.length > 40
          ? `<p class="table-note" style="text-align:center;">${esc(t('僅顯示前 40 條，請輸入關鍵詞或切換上方文獻分類縮小範圍。', 'Showing first 40 clauses. Enter a keyword or pick a text filter above to narrow results.'))}</p>`
          : '');
      return;
    }

    if (STATE.corpusTab === 'ancient') {
      const bid = STATE.suijin.bookId || 'suijin';
      if (!STATE.cache[bid]) {
        void initCorpus(undefined, 'ancient', bid);
        return;
      }
      renderSuijinAncientBook(outEl, q);
      return;
    }

    if (!corpusReady) {
      void initCorpus();
      return;
    }
    const data = STATE.cache.corpus;

    if (STATE.corpusTab === 'gloss') {
      const items = data.gloss.filter((g) => {
        if (!q) return true;
        if (foldZh(g.ex).includes(q) || foldZh(g.ft).includes(q) || foldZh(g.ftEn || '').includes(q)) return true;
        if (g.t.some((tk, idx) => tk[0].includes(q) || normPhon(tk[1]).includes(normPhon(q)) || foldZh(tk[2]).includes(q) || foldZh((g.te && g.te[idx]) || '').includes(q))) return true;
        return (g.p || []).some((p) => foldZh(p[2] || '').includes(q));
      });
      if (!items.length) {
        outEl.innerHTML = `<div class="empty-state">${esc(t('無符合語料句', 'No matching clauses'))}</div>`;
        return;
      }
      outEl.innerHTML =
        renderTierNoticeBarHtml(3, t('《居庸關雲台東壁〈造塔功德記〉》（夏・藏・漢・回鶻多語石刻平行文本）', 'Juyongguan East-Wall Inscription (Tangut–Tibetan–Chinese–Old Uyghur Multilingual Parallel)')) +
        `<div class="res-section-title">${esc(t('符合語料句', 'Matching Clauses'))} <span class="count-pill">${items.length} / ${data.gloss.length}</span></div>` +
        `<div class="corpus-list">${items.slice(0, 40).map((g) => renderGlossCard(g, 3)).join('')}</div>` +
        (items.length > 40
          ? `<p class="table-note" style="text-align:center;">${esc(t('僅顯示前 40 條，請輸入關鍵詞縮小檢索範圍。', 'Showing first 40 clauses. Enter a keyword to narrow results.'))}</p>`
          : '');
    } else {
      const units = data.parallel.filter((u) => {
        if (!q) return true;
        return foldZh(u.sec).includes(q) || u.w.some((w) => foldZh(w.tx || '').includes(q) || foldZh(w.tr || '').includes(q));
      });
      if (!units.length) {
        outEl.innerHTML = `<div class="empty-state">${esc(t('無符合平行勘同單元', 'No matching parallel units'))}</div>`;
        return;
      }
      const langNames = { tangut: '西夏 Tangut', tibetan: '藏文 Tibetan', chinese: '漢文 Chinese', uyghur: '回鶻 Old Uyghur' };
      const rows = units
        .slice(0, 50)
        .map((u) => {
          const cols = u.w
            .filter((w) => STATE.parallelLangs[w.l] !== false)
            .map((w) => {
              const cls = w.l === 'tangut' ? 'txg' : w.l === 'tibetan' ? 'bo' : '';
              return `
                <div class="par-witness">
                  <div class="par-w-head"><span class="micro-badge">${esc(w.lb || langNames[w.l] || w.l)}</span></div>
                  <div class="par-w-text ${cls}" ${w.l === 'tibetan' ? 'lang="bo"' : ''}>${esc(w.tx)}</div>
                  ${w.tr ? `<div class="par-w-tr">${esc(w.tr)}</div>` : ''}
                </div>`;
            })
            .join('');
          if (!cols) return '';
          return `
            <div class="glass-box par-unit-card">
              <div class="par-unit-meta"><strong>${esc(u.id)}</strong> · ${esc(u.sec)}</div>
              <div class="par-unit-grid">${cols}</div>
            </div>`;
        })
        .join('');
      outEl.innerHTML =
        renderTierNoticeBarHtml(3, t('《居庸關》四語平行勘同單元', 'Juyongguan 4-Language Parallel Units')) +
        `<div class="res-section-title">${esc(t('平行勘同單元', 'Parallel Witness Units'))} <span class="count-pill">${units.length} / ${data.parallel.length}</span></div>` +
        `<div class="corpus-list">${rows}</div>`;
    }
  }

  /* -------------------- 5. Extant Tangut & Khara-Khoto Catalog 2024 (Exact TangutCatalogView UI) -------------------- */
  let catalogReady = false;

  const CAT_SOURCES = [
    { id: 'all', zh: '全部目錄體系', en: 'All Catalogs', shortZh: '全部', shortEn: 'All' },
    { id: 'zhang2024', zh: '張恩輔 2024《存世西夏及黑水城文獻總目録》', en: 'Zhang Enfu 2024: General Catalog', shortZh: '張恩輔 2024《總目録》', shortEn: 'Zhang Enfu 2024' },
    { id: 'gorbacheva1963', zh: '戈爾巴切娃・克恰諾夫 1963《西夏文寫本與刊本》', en: 'Gorbacheva & Kyčanov 1963: Tangut MSS & Prints', shortZh: '戈爾巴切娃・克恰諾夫 1963', shortEn: 'Gorbacheva & Kyčanov 1963' },
    { id: 'grinstead1971', zh: '葛林斯泰 1971《西夏文大藏經》', en: 'Grinstead 1971: The Tangut Tripiṭaka', shortZh: '葛林斯泰 1971《西夏文大藏經》', shortEn: 'Grinstead 1971' },
    { id: 'nishida1977', zh: '西田龍雄 1977《西夏譯佛典目錄》', en: 'Nishida Tatsuo 1977: Tangut Buddhist Catalog', shortZh: '西田龍雄 1977《西夏譯佛典目錄》', shortEn: 'Nishida 1977' },
    { id: 'kychanov1999', zh: '克恰諾夫 1999《西夏文佛典目錄》書目總表', en: 'Kyčanov 1999: Buddhist Catalog (Table of Titles)', shortZh: '克恰諾夫 1999《西夏文佛典目錄》總表', shortEn: 'Kyčanov 1999 (Titles)' },
    { id: 'kychanov1999_entries', zh: '克恰諾夫 1999《西夏文佛典目錄》逐條詳目', en: 'Kyčanov 1999: Buddhist Catalog (Full Entries)', shortZh: '克恰諾夫 1999《西夏文佛典目錄》詳目', shortEn: 'Kyčanov 1999 (Entries)' },
    { id: 'jieti2015', zh: '惠宏・段玉泉 2015《西夏文獻解題目錄》', en: 'Hui Hong & Duan Yuquan 2015: Annotated Catalog', shortZh: '惠宏・段玉泉 2015《解題目錄》', shortEn: 'Hui & Duan 2015' },
    { id: 'iom_pressmarks', zh: '魏安 BabelStone・俄藏 Tang. 特藏號索引', en: 'Andrew West: IOM RAS Tang. Pressmarks', shortZh: '魏安・俄藏 Tang. 特藏號', shortEn: 'West: IOM Tang.' },
    { id: 'iom_inv', zh: '魏安 BabelStone・俄藏 Inv. 入藏號索引', en: 'Andrew West: IOM RAS Inv. Nos.', shortZh: '魏安・俄藏 Inv. 入藏號', shortEn: 'West: IOM Inv.' },
    { id: 'tangut_titles', zh: '魏安 BabelStone・西夏文書題總索引', en: 'Andrew West: General Index of Tangut Titles', shortZh: '魏安・西夏文書題總索引', shortEn: 'West: Tangut Titles' },
    { id: 'eap140', zh: '大英圖書館 EAP140 數位寫本目錄', en: 'British Library EAP140: Digitized MSS', shortZh: '大英圖書館 EAP140', shortEn: 'BL EAP140' },
  ];
  const CAT_SRC_MAP = new Map(CAT_SOURCES.map((s) => [s.id, s]));

  function renderCatalogPills() {
    const box = document.getElementById('cat-pills');
    const subBox = document.getElementById('cat-sub-pills');
    if (!box || !catalogReady) return;
    const cat = STATE.cache.catalog;
    let html = '';
    for (const s of CAT_SOURCES) {
      const cnt = s.id === 'all' ? cat.items.length : (cat.srcCounts[s.id] || 0);
      if (s.id !== 'all' && cnt === 0) continue;
      html += `<button type="button" class="cat-pill ${STATE.catalogSource === s.id ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setCatalogSource('${escJsAttr(s.id)}')">${esc(t(s.zh, s.en))} (${cnt.toLocaleString()})</button>`;
    }
    box.innerHTML = html;

    if (subBox) {
      if (STATE.catalogSource === 'zhang2024') {
        const counts = cat.zhangColCounts;
        let sub = `<div class="cat-sub-box"><button type="button" class="cat-pill ${STATE.catalogCol === -1 ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setCatalogCol(-1)">${esc(t('張恩輔 2024 全部 21 館藏', 'All 21 Holdings'))} (${(cat.srcCounts.zhang2024 || 0).toLocaleString()})</button>`;
        cat.zhangCollections.forEach((col, idx) => {
          const shortName = col
            .replace(/總目録$/, '')
            .replace(/^Tibetan Texts from Khara-khoto in The Stein Collection of the British Library\s*/, '');
          sub += `<button type="button" class="cat-pill ${STATE.catalogCol === idx ? 'is-active' : ''}" title="${esc(col)}" onclick="window.VyutpattiWeb.setCatalogCol(${idx})">${esc(shortName)} (${(counts[idx] || 0).toLocaleString()})</button>`;
        });
        sub += '</div>';
        subBox.innerHTML = sub;
      } else {
        subBox.innerHTML = '';
      }
    }
  }

  async function initCatalog(presetQuery) {
    const statusEl = document.getElementById('cat-status');
    const qEl = document.getElementById('cat-input');
    if (presetQuery !== undefined && qEl) qEl.value = presetQuery;

    if (!catalogReady) {
      if (statusEl) statusEl.textContent = t('正在載入 11 大西夏文獻目錄體系（28,045 條）…', 'Loading 11 extant Tangut manuscript catalogs (28,045 entries)…');
      try {
        await loadCatalog();
        catalogReady = true;
      } catch (err) {
        if (statusEl) statusEl.textContent = 'Error: ' + err.message;
        return;
      }
    }
    renderCatalogPills();
    STATE.catalogLimit = 50;
    runCatalogSearch();
    if (qEl && !presetQuery) qEl.focus();
  }

  function runCatalogSearch(keepLimit) {
    if (!catalogReady) return;
    if (!keepLimit) STATE.catalogLimit = 50;
    const qEl = document.getElementById('cat-input');
    const clearBtn = document.getElementById('cat-clear-btn');
    const statusEl = document.getElementById('cat-status');
    const outEl = document.getElementById('cat-results');
    if (!outEl) return;

    const cat = STATE.cache.catalog;
    const rawQ = (qEl ? qEl.value : '').trim();
    if (clearBtn) clearBtn.style.display = rawQ ? '' : 'none';

    const srcFilter = STATE.catalogSource || 'all';
    const colFilter = srcFilter === 'zhang2024' ? STATE.catalogCol : -1;
    if (!rawQ && srcFilter === 'all' && colFilter === -1) {
      if (statusEl) statusEl.textContent = '';
      outEl.innerHTML = '';
      return;
    }
    const qNorm = normCatalog(rawQ);
    const qTight = normCallTight(rawQ);
    const terms = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

    const exact = [];
    const prefix = [];
    const rest = [];

    for (const item of cat.items) {
      if (srcFilter !== 'all' && item.src !== srcFilter) continue;
      if (colFilter !== -1 && item.ci !== colFilter) continue;
      if (!terms.length) {
        rest.push(item);
        continue;
      }
      if (qTight && item.callTight === qTight) {
        exact.push(item);
      } else if (qTight && qTight.length >= 2 && item.callTight.startsWith(qTight)) {
        prefix.push(item);
      } else if (terms.every((tm) => item.blob.includes(tm) || (qTight.length >= 3 && item.callTight.includes(qTight)))) {
        rest.push(item);
      }
    }

    const all = exact.concat(prefix, rest);
    if (!all.length) {
      if (statusEl) statusEl.textContent = '';
      outEl.innerHTML = `<div class="empty-state">${esc(t('找不到符合「' + rawQ + '」的文獻目錄條目。', 'No matching catalog entries for "' + rawQ + '".'))}</div>`;
      return;
    }

    const shown = all.slice(0, STATE.catalogLimit);
    if (statusEl) {
      statusEl.textContent = t(
        `顯示 ${shown.length} / ${all.length.toLocaleString()} 條跨目錄紀錄（點擊右側按鈕可複製帶出處引著，含 IDP／EAP／BabelStone 直連）`,
        `Showing ${shown.length} / ${all.length.toLocaleString()} cross-catalog entries (click Copy Citation on the right)`
      );
    }

    const lacunaTip = t(
      '原目錄文獻殘缺／未釋字記號（非字體缺字）',
      'Editorial lacuna / unidentified character in source catalog (not a missing font)',
    );
    const fmtCatText = (raw) =>
      esc(raw).replace(/□+/g, (m) => `<span class="cat-lacuna" title="${esc(lacunaTip)}">${m}</span>`);

    const rows = shown
      .map((item) => {
        const srcInfo = CAT_SRC_MAP.get(item.src);
        const srcBadge = srcInfo ? `<span class="cat-src-badge">${esc(t(srcInfo.shortZh, srcInfo.shortEn))}</span>` : '';
        const citParts = [item.call, item.tTitle, item.title].filter(Boolean).join(' ');
        const metaParts = [item.colName, item.vpg, item.xref, item.src === 'zhang2024' && item.cpg ? '張恩輔《存世西夏及黑水城文獻總目録》2024版 p. ' + item.cpg : ''].filter(Boolean);
        const catCite = buildOnlineCitationText({
          kind: 'catalog',
          entryId: item.call || item.id,
          title: item.title || item.tTitle || item.call,
          page: item.cpg ? String(item.cpg) : item.vpg || '',
          sourceLabel: item.colName,
        });
        const cit = `${citParts}（${metaParts.join('；')}） [${catCite.stableId}]`;
        const idpHref = safeHttpUrl(item.idpUrl);
        const eapHref = safeHttpUrl(item.eapUrl);
        const extHref = safeHttpUrl(item.extUrl);
        const linksHtml = [
          idpHref ? `<a class="cat-out-link" href="${esc(idpHref)}" target="_blank" rel="noopener noreferrer">IDP ↗</a>` : '',
          eapHref ? `<a class="cat-out-link" href="${esc(eapHref)}" target="_blank" rel="noopener noreferrer">EAP140 ↗</a>` : '',
          extHref ? `<a class="cat-out-link" href="${esc(extHref)}" target="_blank" rel="noopener noreferrer">BabelStone ↗</a>` : '',
        ].filter(Boolean).join(' ');

        return `
          <div class="cat-entry-card">
            <div style="min-width:0;flex:1;">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin-bottom:4px;">
                ${srcBadge}
                ${item.call ? `<span class="cat-call-pill">${esc(item.call)}</span>` : ''}
                ${item.tTitle ? `<span class="txg" style="font-size:17px;color:var(--text-primary);">${fmtCatText(item.tTitle)}</span>` : ''}
                <span style="font-size:13.5px;font-weight:500;color:var(--text-primary);">${fmtCatText(item.title || '（無題）')}</span>
              </div>
              ${item.xref ? `<div class="cat-xref-bar"><strong style="color:var(--accent);margin-right:5px;">${esc(t('跨目錄對照：', 'Cross-refs:'))}</strong><span style="font-family:var(--font-mono-philology);">${fmtCatText(item.xref)}</span></div>` : ''}
              ${item.desc ? `<p class="cat-desc">${fmtCatText(item.desc)}</p>` : ''}
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;font-size:11px;color:var(--text-muted);margin-top:4px;">
                <span style="color:var(--text-secondary);">${esc(item.colName)}</span>
                ${item.sec ? `<span style="opacity:0.4;">·</span><span>${esc(item.sec)}</span>` : ''}
                ${item.vpg ? `<span style="opacity:0.4;">·</span><span style="font-family:var(--font-mono-philology);">${esc(item.src === 'zhang2024' ? t('原冊頁碼 ', 'Vol. p. ') + item.vpg : item.vpg)}</span>` : ''}
                ${item.src === 'zhang2024' && item.cpg ? `<span style="opacity:0.4;">·</span><span style="font-family:var(--font-mono-philology);">${esc(t('張恩輔 2024 p.', 'Zhang 2024 p.'))}${esc(item.cpg)}</span>` : ''}
                ${linksHtml}
              </div>
            </div>
            <button type="button" class="mini-act" style="padding:4px 10px;font-size:11px;flex-shrink:0;" onclick="window.VyutpattiWeb.copy('${escJsAttr(cit)}', this)">${esc(t('複製引著', 'Copy Citation'))}</button>
          </div>`;
      })
      .join('');

    const moreBtn =
      all.length > shown.length
        ? `<div style="text-align:center;margin-top:16px;"><button type="button" class="btn-glass" onclick="window.VyutpattiWeb.moreCatalog()">${esc(t('載入更多目錄（尚餘 ' + (all.length - shown.length).toLocaleString() + ' 條）', 'Load more (' + (all.length - shown.length).toLocaleString() + ' remaining)'))}</button></div>`
        : '';

    outEl.innerHTML = `<div class="word-list">${rows}</div>${moreBtn}`;
  }

  /* -------------------- 6. Online Bilingual Reader Test Page (Ma 2025 Open Access) -------------------- */
  let readerReady = false;
  const READER_GLOSS_STORE = new Map();

  async function loadReaderDoc() {
    if (STATE.cache.readerDoc) return STATE.cache.readerDoc;
    const res = await fetchWithTimeout(webdataUrl('reader_ma_2025.json'));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const raw = await res.json();
    STATE.cache.readerDoc = raw;
    return raw;
  }

  function formatReaderPageLabel(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const m = s.match(/^(?:pp?\.?\s*)?(\d+)\s*[-–—]\s*(\d+)$/i);
    if (m) return getLang() === 'en' ? `pp. ${m[1]}–${m[2]}` : `原文 第 ${m[1]}–${m[2]} 頁`;
    const m1 = s.match(/^(?:pp?\.?\s*)?(\d+)$/i);
    if (m1) return getLang() === 'en' ? `p. ${m1[1]}` : `原文 第 ${m1[1]} 頁`;
    return getLang() === 'en' ? s : (s.startsWith('原文') ? s : `原文 ${s}`);
  }

  function normReaderSearch(str) {
    return foldZh(String(str || ''))
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  const READER_SUP_MAP = { '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9' };
  const READER_CIRC_MAP = {
    '①':'1','②':'2','③':'3','④':'4','⑤':'5','⑥':'6','⑦':'7','⑧':'8','⑨':'9','⑩':'10',
    '⑪':'11','⑫':'12','⑬':'13','⑭':'14','⑮':'15','⑯':'16','⑰':'17','⑱':'18','⑲':'19','⑳':'20'
  };
  const READER_ABBREV_DOT_RE =
    /(?:^|[\s(\[「『（])(?:pp?|vols?|nos?|ch|chap|figs?|pls?|inv|fols?|ff?|vs?|mss?|nn?|ss?|ll?|ed|ser|pt|fasc|sect|art|par|ca|cf|st|dr|mr|ms|mt|no|nr|bd|hrsg|s|t)\.$/i;
  const READER_BARE_PUNCT_FN_RE =
    /(?<=[.,;:?!\u201d\u2019\)\]。，；：？！？」』）\*])(\d{1,3})(?=(?:\s|$|[.,;:?!，。；：、\u201d\u2019」』）\)\]]))/g;

  function isSafeBareReaderFnMatch(text, digitStart, digitEnd, num, knownIds) {
    if (!knownIds || !knownIds.has(num)) return false;
    if (digitStart < 1) return false;
    const punct = text[digitStart - 1];
    const nextChar = digitEnd < text.length ? text[digitEnd] : '';
    if (nextChar && /[-–—/:]/.test(nextChar)) return false;
    const prevBeforePunct = digitStart >= 2 ? text[digitStart - 2] : '';
    if (punct === '.') {
      if (/\d/.test(prevBeforePunct)) return false;
      const lookbehind = text.slice(Math.max(0, digitStart - 14), digitStart);
      if (READER_ABBREV_DOT_RE.test(lookbehind)) return false;
    } else if (punct === ',') {
      if (/\d/.test(prevBeforePunct) && num.length === 3) return false;
    } else if (punct === ':') {
      if (/\d/.test(prevBeforePunct)) return false;
    }
    return true;
  }

  function makeReaderFnBadge(id) {
    const sel = STATE.readerActiveNote === id ? ' is-selected' : '';
    return `<button type="button" class="reader-fn-badge${sel}" title="${esc(t('點擊在右側同步檢視頁下注 [' + id + ']', 'Jump to synced footnote [' + id + ']'))}" onclick="event.stopPropagation();window.VyutpattiWeb.focusReaderNote('${escJsAttr(id)}')">${esc(id)}</button>`;
  }

  function findReaderReferencedFnIds(text, knownFnSet) {
    if (!text || !knownFnSet || knownFnSet.size === 0) return [];
    const found = [];
    const add = (id) => { if (id && knownFnSet.has(id) && !found.includes(id)) found.push(id); };
    let m;
    const re1 = /\[\^([A-Za-z0-9_*†‡-]+)\](?!:)/g;
    while ((m = re1.exec(text)) !== null) add(m[1]);
    const re2 = /(?<!\[)\^([A-Za-z]?\d{1,3})\b/g;
    while ((m = re2.exec(text)) !== null) add(m[1]);
    const re3 = /(?<!\[)\[(\d{1,3})\](?![(:])/g;
    while ((m = re3.exec(text)) !== null) add(m[1]);
    const re4 = /[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}/g;
    while ((m = re4.exec(text)) !== null) {
      const ascii = Array.from(m[0]).map((c) => READER_SUP_MAP[c] || '').join('');
      add(ascii);
    }
    const re5 = /[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g;
    while ((m = re5.exec(text)) !== null) add(READER_CIRC_MAP[m[0]]);
    READER_BARE_PUNCT_FN_RE.lastIndex = 0;
    while ((m = READER_BARE_PUNCT_FN_RE.exec(text)) !== null) {
      if (isSafeBareReaderFnMatch(text, m.index, m.index + m[1].length, m[1], knownFnSet)) {
        add(m[1]);
      }
    }
    return found;
  }

  function renderReaderInlineMd(raw, knownFnSet) {
    // 1. Replace footnote markers on raw text using safe sentinel tokens BEFORE HTML/Markdown formatting
    let src = String(raw || '');
    const tokens = [];
    const stash = (id) => {
      const key = `\uE000FN${tokens.length}\uE001`;
      tokens.push(makeReaderFnBadge(id));
      return key;
    };

    if (knownFnSet && knownFnSet.size > 0) {
      src = src.replace(/\[\^([A-Za-z0-9_*†‡-]+)\](?!:)/g, (m, id) => (knownFnSet.has(id) ? stash(id) : m));
      src = src.replace(/(?<!\[)\^([A-Za-z]?\d{1,3})\b/g, (m, id) => (knownFnSet.has(id) ? stash(id) : m));
      src = src.replace(/(?<!\[)\[(\d{1,3})\](?![(:])/g, (m, num) => (knownFnSet.has(num) ? stash(num) : m));
      src = src.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}/g, (m) => {
        const ascii = Array.from(m).map((c) => READER_SUP_MAP[c] || '').join('');
        return ascii && knownFnSet.has(ascii) ? stash(ascii) : m;
      });
      src = src.replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, (ch) => {
        const ascii = READER_CIRC_MAP[ch];
        return ascii && knownFnSet.has(ascii) ? stash(ascii) : ch;
      });
      // Punctuation-attached bare PDF footnote digits (e.g. `。30`, `.1`, `”2`, `,3`)
      src = src.replace(READER_BARE_PUNCT_FN_RE, (m, num, offset, full) => {
        return isSafeBareReaderFnMatch(full, offset, offset + num.length, num, knownFnSet) ? stash(num) : m;
      });
    }

    let s = esc(src);
    s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    // Restore clickable golden footnote badges
    s = s.replace(/\uE000FN(\d+)\uE001/g, (_m, idx) => tokens[Number(idx)] || '');
    return s;
  }

  function renderReaderMd(raw, knownFnSet) {
    if (!raw) return '';
    const blocks = String(raw).replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
    const out = [];
    for (const blk of blocks) {
      const lines = blk.split('\n');
      const trimmed0 = (lines[0] || '').trim();
      if (lines.length >= 2 && trimmed0.includes('|') && /^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test((lines[1] || '').trim())) {
        const splitRow = (ln) => ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
        const headers = splitRow(lines[0]);
        const bodyRows = lines.slice(2).filter((l) => l.includes('|')).map(splitRow);
        const ths = headers.map((h) => `<th>${renderReaderInlineMd(h, knownFnSet)}</th>`).join('');
        const trs = bodyRows
          .map((r) => `<tr>${r.map((c) => `<td>${renderReaderInlineMd(c, knownFnSet)}</td>`).join('')}</tr>`)
          .join('');
        out.push(`<div class="scholar-table-wrap"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
        continue;
      }
      if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
        const lis = lines
          .map((l) => `<li>${renderReaderInlineMd(l.replace(/^\s*[-*•]\s+/, ''), knownFnSet)}</li>`)
          .join('');
        out.push(`<ul>${lis}</ul>`);
        continue;
      }
      if (lines.every((l) => /^\s*>/.test(l))) {
        const body = lines.map((l) => renderReaderInlineMd(l.replace(/^\s*>\s?/, ''), knownFnSet)).join('<br/>');
        out.push(`<blockquote>${body}</blockquote>`);
        continue;
      }
      if (lines.length === 1 && /^!\[([^\]]*)\]\((https?:\/\/[^)]+)\)$/.test(trimmed0)) {
        const im = trimmed0.match(/^!\[([^\]]*)\]\((https?:\/\/[^)]+)\)$/);
        if (im) {
          out.push(`<figure style="margin:12px 0;text-align:center;"><img src="${esc(im[2])}" alt="${esc(im[1])}" loading="lazy" style="max-width:100%;max-height:420px;border-radius:10px;border:1px solid var(--border-subtle);" />${im[1] ? `<figcaption style="font-size:11.5px;color:var(--text-muted);margin-top:6px;">${esc(im[1])}</figcaption>` : ''}</figure>`);
          continue;
        }
      }
      const htmlLines = lines.map((l) => renderReaderInlineMd(l, knownFnSet)).join('<br/>');
      out.push(`<p>${htmlLines}</p>`);
    }
    return `<div class="reader-md">${out.join('')}</div>`;
  }

  function parseGlossMarkdownBlocks(md) {
    if (!md) return [];
    const blocks = [];
    const re = /```gloss\s*([\s\S]*?)```/gi;
    let m;
    while ((m = re.exec(md)) !== null) {
      const body = m[1].trim();
      const lines = body.split('\n');
      let num = '', ex = '', gla = '', glb = '', glc = '', ft = '';
      for (const ln of lines) {
        const tln = ln.trim();
        if (tln.startsWith('\\num ')) num = tln.slice(5).trim();
        else if (tln.startsWith('\\ex ')) ex = tln.slice(4).trim();
        else if (tln.startsWith('\\gla ')) gla = tln.slice(5).trim();
        else if (tln.startsWith('\\glb ')) glb = tln.slice(5).trim();
        else if (tln.startsWith('\\glc ')) glc = tln.slice(5).trim();
        else if (tln.startsWith('\\ft ')) ft = tln.slice(4).trim();
      }
      const aToks = gla ? gla.split(/\s+/) : [];
      const bToks = glb ? glb.split(/\s+/) : [];
      const cToks = glc ? glc.split(/\s+/) : [];
      const len = Math.max(aToks.length, bToks.length, cToks.length);
      const tokens = [];
      for (let i = 0; i < len; i++) {
        tokens.push([aToks[i] || '', bToks[i] || '', cToks[i] || '']);
      }
      if (ex || tokens.length > 0) {
        blocks.push({ n: num || String(blocks.length + 1), ex: ex || gla.replace(/\s+/g, ''), t: tokens, ft, raw: '```gloss\n' + body + '\n```' });
      }
    }
    return blocks;
  }

  function formatGlcTagsHtml(glc) {
    return renderAbLeipzigText(glc);
  }

  function hasTangutChar(s) {
    return /[\u{17000}-\u{187FF}\u{18800}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(String(s || ''));
  }

  function renderReaderGlossHtml(glossMd, keyPrefix) {
    const blocks = parseGlossMarkdownBlocks(glossMd);
    if (!blocks.length) return '';
    const cardsHtml = blocks
      .map((g, bi) => {
        const gid = `${keyPrefix}-g${bi}`;
        READER_GLOSS_STORE.set(gid, g);
        const exText = g.ex || g.t.map((x) => x[0]).join('');
        const readingText = g.t.map((x) => x[1]).filter(Boolean).join(' ');
        const speakHtml = hasTangutChar(exText) ? renderSpeakBtnHtml(exText, readingText, { compact: true }) : '';
        const toks = g.t
          .map((tk) => {
            const headHtml = hasTangutChar(tk[0])
              ? `<button type="button" class="tok-btn phil-script" title="${esc(t('點擊於西夏辭書查詞', 'Look up in Tangut Lexicon'))}" onclick="event.stopPropagation();window.VyutpattiWeb.lookup('${escJsAttr(tk[0])}')">${esc(tk[0])}</button>`
              : `<span class="t-orig phil-script">${esc(tk[0])}</span>`;
            return `
            <div class="gloss-tok">
              ${headHtml}
              <span class="t-phon ipa">${esc(tk[1])}</span>
              <span class="t-gl">${formatGlcTagsHtml(tk[2])}</span>
            </div>`;
          })
          .join('');
        return `
          <div class="reader-gloss-wrap">
            <div class="gloss-header" style="margin-bottom:4px;">
              <span style="font-size:13px;font-weight:500;color:var(--text-secondary);">${esc(g.n)}</span>
              <span class="export-btns">
                ${speakHtml}
                <button type="button" class="mini-act" onclick="event.stopPropagation();window.VyutpattiWeb.toggleReaderGlossRaw('${escJsAttr(gid)}')">${esc(t('原始碼', 'Raw'))}</button>
                <button type="button" class="mini-act" onclick="event.stopPropagation();window.VyutpattiWeb.exportReaderGloss('${escJsAttr(gid)}','obsidian',this)">Obsidian</button>
                <button type="button" class="mini-act" onclick="event.stopPropagation();window.VyutpattiWeb.exportReaderGloss('${escJsAttr(gid)}','latex',this)">LaTeX</button>
                <button type="button" class="mini-act" onclick="event.stopPropagation();window.VyutpattiWeb.exportReaderGloss('${escJsAttr(gid)}','typst',this)">Typst</button>
                <button type="button" class="mini-act" onclick="event.stopPropagation();window.VyutpattiWeb.exportReaderGloss('${escJsAttr(gid)}','txt',this)">TXT</button>
              </span>
            </div>
            <div class="reader-gloss-ex phil-script">${esc(exText)}</div>
            <div class="gloss-row">${toks}</div>
            ${g.ft ? `<div class="gloss-ft" style="font-style:italic;"><span>${esc(g.ft)}</span></div>` : ''}
            <pre id="rgl-raw-${esc(gid)}" class="reader-gloss-raw" style="display:none;">${esc(g.raw || '')}</pre>
          </div>`;
      })
      .join('');
    return `
      <div class="reader-gloss-section">
        <div class="reader-gloss-sec-head">
          <span style="display:inline-flex;align-items:center;gap:6px;">
            <span style="width:6px;height:6px;border-radius:999px;background:var(--accent);display:inline-block;"></span>
            <span>${esc(t('本段萊比錫標註（本機版編輯將自動同步語料庫）', 'Paragraph Leipzig Gloss (live corpus sync in Desktop App)'))}</span>
          </span>
        </div>
        ${cardsHtml}
      </div>`;
  }

  function syncReaderPaneClasses() {
    const oPane = document.getElementById('reader-outline-pane');
    const nPane = document.getElementById('reader-notes-pane');
    const backdrop = document.getElementById('vr-pane-backdrop');
    const centerInner = document.getElementById('reader-center-inner');
    if (oPane) oPane.style.display = STATE.readerOutlineOpen ? '' : 'none';
    if (nPane) nPane.style.display = STATE.readerNotesOpen ? '' : 'none';
    if (backdrop) {
      const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 1120;
      backdrop.classList.toggle('is-open', isNarrow && (STATE.readerOutlineOpen || STATE.readerNotesOpen));
    }
    if (centerInner) centerInner.classList.toggle('is-split', STATE.readerMode === 'split');
    document.getElementById('rtog-outline')?.classList.toggle('is-active', STATE.readerOutlineOpen);
    document.getElementById('rtog-notes')?.classList.toggle('is-active', STATE.readerNotesOpen);
    ['vertical', 'split', 'source', 'translation'].forEach((m) => {
      document.getElementById('rmode-' + m)?.classList.toggle('is-active', STATE.readerMode === m);
    });
    document.getElementById('rfilter-gloss')?.classList.toggle('is-accent', STATE.readerOnlyGloss);
  }

  function updateReaderProgress(secNum) {
    const doc = STATE.cache.readerDoc;
    if (!doc) return;
    const total = (doc.stats && doc.stats.totalCount) || 276;
    const cur = Math.min(total, Math.max(1, Number(secNum) || 1));
    const txt = document.getElementById('reader-prog-text');
    const fill = document.getElementById('reader-prog-fill');
    if (txt) txt.textContent = `${cur} / ${total}`;
    if (fill) fill.style.width = `${Math.max(2, Math.round((cur / total) * 100))}%`;
  }

  function renderReaderOutline(doc) {
    const el = document.getElementById('reader-outline');
    const cnt = document.getElementById('reader-outline-count');
    if (!el) return;
    if (cnt) cnt.textContent = String((doc.outline || []).length);
    const isEn = getLang() === 'en';
    el.innerHTML = (doc.outline || [])
      .map((item, idx) => {
        const primary = isEn ? item.title : (item.titleZh || item.title);
        const secondary = isEn ? (item.titleZh || '') : item.title;
        const cleanTip = String(item.title || '').replace(/\*/g, '');
        const lvl = item.level <= 1 ? 'lvl-1' : item.level >= 3 ? 'lvl-3' : 'lvl-2';
        const isActive = STATE.readerActiveOutlineId ? STATE.readerActiveOutlineId === item.id : idx === 0;
        const secNumSafe = Number(item.secNum) || 1;
        return `
          <button type="button" class="reader-outline-btn ${lvl}${isActive ? ' is-active' : ''}" title="${esc(cleanTip)}" onclick="window.VyutpattiWeb.jumpReaderPara('${escJsAttr(item.id)}', ${secNumSafe})">
            <span style="min-width:0;flex:1;">
              <span class="reader-outline-zh">${renderReaderInlineMd(primary)}</span>
              ${secondary && secondary !== primary ? `<span class="reader-outline-en">${renderReaderInlineMd(secondary)}</span>` : ''}
            </span>
            <span class="reader-outline-sec">§${esc(item.secNum || '')}</span>
          </button>`;
      })
      .join('');
  }

  function renderReaderFootnotes(docArg) {
    const doc = docArg || STATE.cache.readerDoc;
    if (!doc) return;
    const el = document.getElementById('reader-footnotes');
    const cnt = document.getElementById('reader-notes-count');
    const fnQEl = document.getElementById('reader-fn-search');
    if (!el) return;
    const rawQ = (fnQEl ? fnQEl.value : '').trim();
    const normQ = normReaderSearch(rawQ);
    const allList = doc.footnoteList || [];
    const list = normQ
      ? allList.filter((fn) => normReaderSearch(`${fn.id} ${fn.source} ${fn.translation}`).includes(normQ))
      : allList;
    if (cnt) cnt.textContent = String(list.length);
    const mode = STATE.readerMode;
    el.innerHTML = list
      .map((fn) => {
        const isActive = STATE.readerActiveNote === fn.id;
        const badgeLabel = getLang() === 'en' ? (fn.id === '*' ? 'Note *' : `Fn ${fn.id}`) : `註 ${fn.id}`;
        const showSrc = mode !== 'translation';
        const showTr = mode !== 'source' && fn.translation;
        const backBtn = fn.citedParaId && fn.citedSecNum
          ? `<button type="button" class="mini-act" style="padding:1px 6px;font-size:10.5px;" title="${esc(t('跳回正文 §' + fn.citedSecNum, 'Jump to paragraph §' + fn.citedSecNum))}" onclick="window.VyutpattiWeb.jumpReaderPara('${escJsAttr(fn.citedParaId)}', ${fn.citedSecNum})">↳ §${fn.citedSecNum}</button>`
          : '';
        return `
          <div id="rfn-${esc(fn.id)}" class="reader-fn-item${isActive ? ' is-active' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
              <span style="display:inline-flex;align-items:center;gap:6px;">
                <span class="reader-badge" style="color:var(--accent);border-color:var(--border-accent);">${esc(badgeLabel)}</span>
                ${fn.pageRange ? `<span style="font-size:10.5px;color:var(--text-muted);">${esc(fn.pageRange)}</span>` : ''}
              </span>
              ${backBtn}
            </div>
            ${showSrc ? `<div class="reader-src" style="font-size:12.5px;line-height:1.65;">${renderReaderMd(fn.source)}</div>` : ''}
            ${showTr ? `<div class="reader-fn-tr reader-zh">${renderReaderMd(fn.translation)}</div>` : ''}
            ${fn.glossMarkdown ? renderReaderGlossHtml(fn.glossMarkdown, 'fn-' + fn.id) : ''}
          </div>`;
      })
      .join('');
  }

  function renderReader() {
    if (!readerReady || !STATE.cache.readerDoc) return;
    const doc = STATE.cache.readerDoc;
    syncReaderPaneClasses();
    const bodyEl = document.getElementById('reader-body');
    const statusEl = document.getElementById('reader-status');
    const qEl = document.getElementById('reader-search');
    if (!bodyEl) return;

    const rawQ = (qEl ? qEl.value : '').trim();
    const normQ = normReaderSearch(rawQ);
    const knownFnSet = new Set(Object.keys(doc.footnotes || {}));
    const mode = STATE.readerMode;

    const filtered = (doc.body || []).filter((p) => {
      if (STATE.readerOnlyGloss && !p.glossMarkdown) return false;
      if (!normQ) return true;
      const hay = normReaderSearch((p.source || '') + '\n' + (p.translation || '') + '\n' + (p.glossMarkdown || ''));
      return hay.includes(normQ);
    });

    if (statusEl) {
      statusEl.style.display = rawQ || STATE.readerOnlyGloss ? '' : 'none';
      if (rawQ || STATE.readerOnlyGloss) {
        statusEl.textContent = t(
          `篩選結果：顯示 ${filtered.length} / ${doc.body.length} 段正文${rawQ ? `（關鍵詞：「${rawQ}」）` : ''}${STATE.readerOnlyGloss ? ' · 僅顯示含萊比錫標注段落' : ''}`,
          `Filtered: ${filtered.length} of ${doc.body.length} paragraphs${rawQ ? ` matching "${rawQ}"` : ''}${STATE.readerOnlyGloss ? ' · With Leipzig gloss only' : ''}`
        );
      }
    }

    if (!filtered.length) {
      bodyEl.innerHTML = `<div class="reader-card" style="text-align:center;color:var(--text-muted);padding:32px 18px;">${esc(t('未找到符合條件的段落，請嘗試更換關鍵詞或取消篩選。', 'No matching paragraphs found. Try clearing the search or filter.'))}</div>`;
      return;
    }

    bodyEl.innerHTML = filtered
      .map((p) => {
        const isHeading = p.kind === 'heading';
        const hCls = p.headingLevel === 1 ? 'h1' : p.headingLevel === 3 ? 'h3' : 'h2';
        const pageBadge = formatReaderPageLabel(p.pageRange);
        const refFnIds = findReaderReferencedFnIds((p.source || '') + '\n' + (p.translation || ''), knownFnSet);
        const fnPills = refFnIds
          .map((fid) => {
            const sel = STATE.readerActiveNote === fid ? ' is-selected' : '';
            const lbl = getLang() === 'en' ? `Fn ${fid}` : `註 ${fid}`;
            return `<button type="button" class="reader-meta-fn-pill${sel}" onclick="event.stopPropagation();window.VyutpattiWeb.focusReaderNote('${escJsAttr(fid)}')">${esc(lbl)}</button>`;
          })
          .join('');
        const pSecNumSafe = Number(p.secNum) || (p.idx + 1);
        const metaRow = `
          <div class="reader-meta-row">
            <span style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="reader-badge">§${esc(pSecNumSafe)}</span>
              ${pageBadge ? `<span class="reader-badge">${esc(pageBadge)}</span>` : ''}
              ${fnPills}
              ${!isHeading ? `<span style="font-size:11px;color:var(--text-muted);">${esc(t('原文 / 譯文', 'Source / Translation'))}</span>` : ''}
            </span>
          </div>`;

        let innerHtml;
        if (isHeading) {
          innerHtml = `
            ${mode !== 'translation' ? `<div class="reader-heading-src ${hCls}">${renderReaderMd(p.source, knownFnSet)}</div>` : ''}
            ${mode !== 'source' && p.translation ? `<div class="reader-heading-zh">${renderReaderMd(p.translation, knownFnSet)}</div>` : ''}`;
        } else if (mode === 'split') {
          innerHtml = `
            <div class="reader-split">
              <div class="reader-src">${renderReaderMd(p.source, knownFnSet)}</div>
              <div class="reader-split-right reader-zh">${renderReaderMd(p.translation, knownFnSet)}</div>
            </div>`;
        } else if (mode === 'source') {
          innerHtml = `<div class="reader-src">${renderReaderMd(p.source, knownFnSet)}</div>`;
        } else if (mode === 'translation') {
          innerHtml = `<div class="reader-zh">${renderReaderMd(p.translation || p.source, knownFnSet)}</div>`;
        } else {
          innerHtml = `
            <div class="reader-src">${renderReaderMd(p.source, knownFnSet)}</div>
            ${p.translation ? `<div class="reader-tr-box reader-zh">${renderReaderMd(p.translation, knownFnSet)}</div>` : ''}`;
        }

        const glossHtml = p.glossMarkdown ? renderReaderGlossHtml(p.glossMarkdown, 'p-' + p.id) : '';
        return `<article id="rpara-${esc(p.id)}" class="reader-card" onclick="window.VyutpattiWeb.selectReaderPara(${pSecNumSafe})">${metaRow}${innerHtml}${glossHtml}</article>`;
      })
      .join('');
  }

  async function initReader(initialQuery) {
    const statusEl = document.getElementById('reader-status');
    const qEl = document.getElementById('reader-search');
    if (initialQuery && qEl) qEl.value = initialQuery;
    if (!readerReady) {
      if (statusEl) statusEl.textContent = t('正在載入馬洲洋（2025）《阿底峽西夏文傳記》雙語測試文獻…', 'Loading Zhouyang Ma (2025) open-access bilingual sample paper…');
      try {
        const doc = await loadReaderDoc();
        readerReady = true;
        renderReaderOutline(doc);
        renderReaderFootnotes(doc);
      } catch (err) {
        if (statusEl) statusEl.textContent = t('文獻載入失敗：', 'Failed to load paper: ') + err.message;
        return;
      }
    }
    renderReader();
  }

  /* -------------------- Public API & Hash Boot -------------------- */
  window.VyutpattiWeb = {
    show: showView,
    navBack: navBack,
    navForward: navForward,
    lookup: function (q) {
      STATE.lexMode = 'general';
      syncLexModeButtons('general');
      showView('lexicon', { q: q });
    },
    setLexMode: function (mode) {
      STATE.lexMode = mode;
      syncLexModeButtons(mode);
      runLexiconSearch();
    },
    openBuddhistWith: function (q) {
      BUD_STATE.query = String(q || '');
      BUD_STATE.style = 'all';
      BUD_STATE.cat = 'all';
      BUD_STATE.len = 'all';
      BUD_STATE.visible = 36;
      STATE.lexMode = 'buddhist';
      syncLexModeButtons('buddhist');
      runLexiconSearch();
    },
    setBudQuery: function (q, keepFocus) {
      BUD_STATE.query = String(q || '');
      BUD_STATE.visible = 36;
      if (keepFocus) {
        pushRecentDebounced('buddhist', BUD_STATE.query);
      } else if (BUD_STATE.query.trim()) {
        pushRecent('buddhist', BUD_STATE.query);
      }
      const outEl = document.getElementById('lex-results');
      if (outEl) {
        renderBuddhistWorkspace(outEl);
        if (keepFocus) {
          const inp = document.getElementById('bud-search-input');
          if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
          }
        }
      }
    },
    toggleBudAdv: function () {
      BUD_STATE.showAdvanced = !BUD_STATE.showAdvanced;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderBuddhistWorkspace(outEl);
    },
    setBudStyle: function (st) {
      BUD_STATE.style = st;
      BUD_STATE.visible = 36;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderBuddhistWorkspace(outEl);
    },
    setBudStatus: function (st) {
      BUD_STATE.status = st;
      BUD_STATE.visible = 36;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderBuddhistWorkspace(outEl);
    },
    setBudCat: function (cat) {
      BUD_STATE.cat = cat;
      BUD_STATE.visible = 36;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderBuddhistWorkspace(outEl);
    },
    setBudLen: function (len) {
      BUD_STATE.len = len;
      BUD_STATE.visible = 36;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderBuddhistWorkspace(outEl);
    },
    budMore: function () {
      BUD_STATE.visible += 40;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderBuddhistWorkspace(outEl);
    },
    budReset: function () {
      BUD_STATE.query = '';
      BUD_STATE.style = 'all';
      BUD_STATE.status = 'all';
      BUD_STATE.cat = 'all';
      BUD_STATE.len = 'all';
      BUD_STATE.visible = 36;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderBuddhistWorkspace(outEl);
    },
    openVerbsWith: function (q) {
      VERB_STATE.query = String(q || '');
      VERB_STATE.vol = 'all';
      VERB_STATE.tr = 'all';
      VERB_STATE.status = 'all';
      VERB_STATE.cls = 'all';
      VERB_STATE.frame = 'all';
      VERB_STATE.dirFlex = 'all';
      VERB_STATE.visible = 32;
      STATE.lexMode = 'verbs';
      syncLexModeButtons('verbs');
      runLexiconSearch();
    },
    setVerbQuery: function (q, keepFocus) {
      VERB_STATE.query = String(q || '');
      VERB_STATE.visible = 32;
      if (keepFocus) {
        pushRecentDebounced('verbs', VERB_STATE.query);
      } else if (VERB_STATE.query.trim()) {
        pushRecent('verbs', VERB_STATE.query);
      }
      const outEl = document.getElementById('lex-results');
      if (outEl) {
        renderVerbWorkspace(outEl);
        if (keepFocus) {
          const inp = document.getElementById('verb-search-input');
          if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
          }
        }
      }
    },
    toggleVerbAdv: function () {
      VERB_STATE.showAdvanced = !VERB_STATE.showAdvanced;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    clearRecent: function (bucket) {
      clearRecent(bucket);
      if (bucket === 'general') {
        syncGeneralRecentBar();
      } else {
        const outEl = document.getElementById('lex-results');
        if (!outEl) return;
        if (bucket === 'buddhist') renderBuddhistWorkspace(outEl);
        if (bucket === 'verbs') renderVerbWorkspace(outEl);
      }
    },
    setVerbQuad: function (vol, tr) {
      if (VERB_STATE.vol === vol && VERB_STATE.tr === tr) {
        VERB_STATE.vol = 'all';
        VERB_STATE.tr = 'all';
      } else {
        VERB_STATE.vol = vol;
        VERB_STATE.tr = tr;
      }
      VERB_STATE.cls = 'all';
      VERB_STATE.frame = 'all';
      VERB_STATE.dirFlex = 'all';
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    setVerbVol: function (v) {
      VERB_STATE.vol = v;
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    setVerbTr: function (tr) {
      VERB_STATE.tr = tr;
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    setVerbStatus: function (st) {
      VERB_STATE.status = st;
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    setVerbCls: function (cls) {
      VERB_STATE.cls = cls;
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    setVerbFrame: function (fr) {
      VERB_STATE.frame = fr;
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    setVerbDirFlex: function (df) {
      VERB_STATE.dirFlex = df;
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    toggleVerbTemplate: function () {
      VERB_STATE.showTemplate = !VERB_STATE.showTemplate;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    verbMore: function () {
      VERB_STATE.visible += 40;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    verbReset: function () {
      VERB_STATE.query = '';
      VERB_STATE.vol = 'all';
      VERB_STATE.tr = 'all';
      VERB_STATE.status = 'all';
      VERB_STATE.cls = 'all';
      VERB_STATE.frame = 'all';
      VERB_STATE.dirFlex = 'all';
      VERB_STATE.visible = 32;
      const outEl = document.getElementById('lex-results');
      if (outEl) renderVerbWorkspace(outEl);
    },
    setLexSection: function (sec) {
      STATE.lexSection = sec;
      ['dict', 'grammar', 'corpus', 'all'].forEach((s) => {
        document.getElementById('lsec-' + s)?.classList.toggle('is-active', s === sec);
      });
      runLexiconSearch();
    },
    toggleFuzzy: function () {
      STATE.lexFuzzy = !STATE.lexFuzzy;
      const btn = document.getElementById('lex-fuzzy-btn');
      const lbl = document.getElementById('lex-fuzzy-label');
      if (btn) btn.classList.toggle('is-off', !STATE.lexFuzzy);
      if (lbl) {
        lbl.innerHTML = STATE.lexFuzzy
          ? '<span class="zh-only">模糊查詢：開</span><span class="en-only">Fuzzy: ON</span>'
          : '<span class="zh-only">精確查詢</span><span class="en-only">Exact</span>';
      }
      runLexiconSearch();
    },
    toggleVoiceBar: function () {
      STATE.voiceBarOpen = !STATE.voiceBarOpen;
      const bar = document.getElementById('lex-voice-bar');
      const btn = document.getElementById('lex-voice-toggle');
      if (bar) bar.style.display = STATE.voiceBarOpen ? '' : 'none';
      if (btn) btn.classList.toggle('is-active', STATE.voiceBarOpen);
    },
    toggleInlineIme: function () {
      STATE.inlineImeOpen = !STATE.inlineImeOpen;
      const box = document.getElementById('lex-inline-ime');
      const btn = document.getElementById('lex-inline-ime-btn');
      if (box) box.style.display = STATE.inlineImeOpen ? 'block' : 'none';
      if (btn) btn.classList.toggle('is-active', STATE.inlineImeOpen);
      if (STATE.inlineImeOpen) {
        runMiniIme();
        document.getElementById('lex-mini-ime-q')?.focus();
      }
    },
    runMiniIme: runMiniIme,
    setMiniImeMode: function (mode) {
      STATE.miniImeMode = normalizeImeMode(mode);
      const qEl = document.getElementById('lex-mini-ime-q');
      if (qEl) qEl.value = '';
      void runMiniIme();
      if (qEl) qEl.focus();
    },
    miniImePage: function (delta) {
      STATE.miniImePage += delta;
      renderMiniImeCandidates();
    },
    miniImePick: miniImePick,
    miniImeKeydown: function (e) {
      if (!STATE.miniImeCands.length) return;
      if (e.key === '[' || e.key === '-') {
        e.preventDefault();
        STATE.miniImePage = Math.max(0, STATE.miniImePage - 1);
        renderMiniImeCandidates();
        return;
      }
      if (e.key === ']' || e.key === '=') {
        e.preventDefault();
        STATE.miniImePage += 1;
        renderMiniImeCandidates();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        miniImePick(0);
        return;
      }
      const isNum = STATE.miniImeMode === 'four_corner' || STATE.miniImeMode === 'xhzd_no';
      const keys = isNum ? ['a', 'b', 'c', 'd', 'e'] : ['1', '2', '3', '4', '5'];
      const idx = keys.indexOf(e.key.toLowerCase());
      if (idx >= 0) {
        e.preventDefault();
        miniImePick(idx);
      }
    },
    appendLex: function (ch) {
      const el = document.getElementById('lex-input');
      if (el) {
        el.value = (el.value || '') + ch;
        runLexiconSearch();
      }
    },
    backspaceLex: function () {
      const el = document.getElementById('lex-input');
      if (el) {
        const arr = Array.from(el.value || '');
        arr.pop();
        el.value = arr.join('');
        runLexiconSearch();
      }
    },
    findSimilar: function (ch) {
      STATE.lexMode = 'similar';
      syncLexModeButtons('similar');
      const el = document.getElementById('lex-input');
      if (el) el.value = ch;
      runLexiconSearch();
    },
    openWenhai: function (target) {
      STATE.lexMode = 'wenhai';
      syncLexModeButtons('wenhai');
      if (STATE.view !== 'lexicon') {
        showView('lexicon');
      }
      loadWenhai().then(() => {
        if (target) wenhaiApplyChar(target);
        runLexiconSearch();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    },
    whLookupChar: wenhaiApplyChar,
    whLookupLfw: wenhaiApplyLfw,
    whLookupRef: wenhaiApplyRef,
    whSetSubTab: function (tab) {
      STATE.wenhai.subTab = tab === 'rhymes' ? 'rhymes' : 'lookup';
      renderWenhaiWorkspace(document.getElementById('lex-results'));
    },
    whSetRhymeVol: function (vol) {
      STATE.wenhai.rhymeVol = vol === 'mixed' ? 'mixed' : 'level';
      if (STATE.wenhai.rhymeVol === 'level' && !STATE.wenhai.activeSectionId.startsWith('Ping_')) {
        STATE.wenhai.activeSectionId = 'Ping_01';
      } else if (STATE.wenhai.rhymeVol === 'mixed' && !STATE.wenhai.activeSectionId.startsWith('Za_')) {
        STATE.wenhai.activeSectionId = 'Za_Ping_IV';
      }
      renderWenhaiWorkspace(document.getElementById('lex-results'));
    },
    whFilterRhyme: function (val) {
      STATE.wenhai.rhymeFilter = val || '';
      renderWenhaiWorkspace(document.getElementById('lex-results'));
      const inp = document.querySelector('#lex-results input[placeholder*="篩選"], #lex-results input[placeholder*="Filter"]');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    },
    whSelectSection: function (secId) {
      STATE.wenhai.activeSectionId = secId;
      renderWenhaiWorkspace(document.getElementById('lex-results'));
    },
    whOpenSection: function (vol, secId) {
      STATE.wenhai.rhymeVol = vol === 'mixed' ? 'mixed' : 'level';
      STATE.wenhai.activeSectionId = secId;
      STATE.wenhai.subTab = 'rhymes';
      renderWenhaiWorkspace(document.getElementById('lex-results'));
    },
    whStepFolio: function (delta) {
      const store = STATE.cache.wenhai;
      if (!store || !STATE.wenhai.selection) return;
      const idx = store.pageIndexMap.get(STATE.wenhai.selection.page);
      if (idx == null) return;
      const next = idx + delta;
      if (next < 0 || next >= store.pages.length) return;
      wenhaiApplyRef(store.pages[next]);
    },
    whZoom: function (delta) {
      STATE.wenhai.zoomPct = delta === 0 ? 100 : Math.min(180, Math.max(70, STATE.wenhai.zoomPct + delta));
      renderWenhaiWorkspace(document.getElementById('lex-results'));
    },
    showScan: showScanToast,
    promptLocalReview: showLocalReviewToast,
    toggleDictRaw: function (gid) {
      const pre = document.getElementById('raw-' + gid);
      const g = DICT_GLOSS_STORE.get(gid);
      if (!pre || !g) return;
      if (pre.style.display === 'none') {
        pre.textContent = formatObsidian(g);
        pre.style.display = 'block';
      } else {
        pre.style.display = 'none';
      }
    },
    exportDictGloss: function (gid, fmt, btn) {
      const g = DICT_GLOSS_STORE.get(gid);
      if (!g) return;
      const out = fmt === 'latex' ? formatLatex(g) : fmt === 'typst' ? formatTypst(g) : fmt === 'txt' ? formatAlignedTxt(g) : formatObsidian(g);
      copyText(out, btn);
    },
    setRadPos: function (pos) {
      STATE.radPosFilter = pos;
      runLexiconSearch();
    },
    toggleRadical: function (rc) {
      const idx = STATE.selectedRadicals.indexOf(rc);
      if (idx >= 0) STATE.selectedRadicals.splice(idx, 1);
      else STATE.selectedRadicals.push(rc);
      runLexiconSearch();
    },
    clearRadicals: function () {
      STATE.selectedRadicals = [];
      runLexiconSearch();
    },
    runLexicon: runLexiconSearch,
    runIme: runImeSearch,
    setImeMode: setImeMode,
    imePressKey: imePressKey,
    openCangjie: function (code) {
      showView('ime', { tab: 'cangjie', q: code || '' });
    },
    imePick: imePick,
    imePage: function (delta) {
      STATE.imePage += delta;
      renderImeCandidates();
    },
    imeKeydown: handleImeKeydown,
    imeSyncMeta: imeSyncMeta,
    imeSetFontSize: function (val) {
      const n = Math.min(56, Math.max(20, Number(val) || 32));
      const buf = document.getElementById('ime-buffer');
      const lbl = document.getElementById('ime-font-val');
      if (buf) buf.style.fontSize = n + 'px';
      if (lbl) lbl.textContent = String(n);
    },
    imeToggleKb: function () {
      STATE.imeShowKb = !STATE.imeShowKb;
      updateImeModeUI();
      renderCangjieKeyboard();
    },
    imeBackspace: function () {
      const buf = document.getElementById('ime-buffer');
      if (!buf || !buf.value) return;
      const arr = Array.from(buf.value);
      arr.pop();
      buf.value = arr.join('');
      imeSyncMeta();
    },
    imeCopy: function (btn) {
      const buf = document.getElementById('ime-buffer');
      if (buf && buf.value) copyText(buf.value, btn);
    },
    imeToLexicon: function () {
      const buf = document.getElementById('ime-buffer');
      showView('lexicon', { q: buf ? buf.value.trim() : '' });
    },
    imeToCorpus: function () {
      const buf = document.getElementById('ime-buffer');
      showView('corpus', { q: buf ? buf.value.trim() : '', tab: 'tinbreaker' });
    },
    imeToConverter: function () {
      const buf = document.getElementById('ime-buffer');
      showView('converter', { text: buf ? buf.value : '' });
    },
    imeClear: function () {
      const buf = document.getElementById('ime-buffer');
      if (buf) buf.value = '';
      imeSyncMeta();
    },
    runConvert: runConvert,
    swapConvert: function () {
      if (window.VyutpattiConv) window.VyutpattiConv.swap();
    },
    convSample: function () {
      if (window.VyutpattiConv) window.VyutpattiConv.loadSample();
    },
    convCopy: function (btn) {
      if (window.VyutpattiConv) window.VyutpattiConv.copyOutput(btn);
    },
    convImportTxt: function (inputEl) {
      if (window.VyutpattiConv) window.VyutpattiConv.onFileInput(inputEl);
    },
    convDownloadTxt: function () {
      if (window.VyutpattiConv) window.VyutpattiConv.downloadTxt();
    },
    convToLexicon: function () {
      if (window.VyutpattiConv) window.VyutpattiConv.toLexicon();
    },
    setCorpusTab: function (tab) {
      STATE.corpusTab = tab;
      syncCorpusTabButtons();
      const bookId = tab === 'ancient' ? (STATE.suijin.bookId || 'suijin') : undefined;
      pushNavSnapshot(makeNavSnapshot('corpus', { tab: tab, book: bookId }));
      const nextHash = tab === 'ancient'
        ? '#corpus?tab=ancient&book=' + encodeURIComponent(bookId)
        : '#corpus?tab=' + encodeURIComponent(tab);
      if (window.location.hash !== nextHash) history.pushState(null, '', nextHash);
      void initCorpus(undefined, tab);
    },
    selectAncientBook: function (bookId) {
      const meta = ANCIENT_BOOK_CATALOG.find((b) => b.id === bookId) || ANCIENT_BOOK_CATALOG[0];
      STATE.corpusTab = 'ancient';
      STATE.suijin.bookId = meta.id;
      STATE.suijin.folioIndex = 0;
      STATE.suijin.selectedColId = null;
      if (meta.id === 'leilin') STATE.suijin.glossScope = 'folio';
      syncCorpusTabButtons();
      pushNavSnapshot(makeNavSnapshot('corpus', { tab: 'ancient', book: meta.id }));
      const nextHash = '#corpus?tab=ancient&book=' + encodeURIComponent(meta.id);
      if (window.location.hash !== nextHash) history.pushState(null, '', nextHash);
      void initCorpus(undefined, 'ancient', STATE.suijin.bookId);
    },
    setSuijinFolio: function (idx) {
      STATE.suijin.folioIndex = idx;
      STATE.suijin.selectedColId = null;
      renderCorpus();
    },
    toggleSuijinPaperMode: function () {
      STATE.suijin.paperMode = STATE.suijin.paperMode === 'paper' ? 'dark' : 'paper';
      renderCorpus();
    },
    toggleSuijinViewMode: function () {
      STATE.suijin.viewMode = STATE.suijin.viewMode === 'paged' ? 'all' : 'paged';
      renderCorpus();
    },
    setSuijinScope: function (scope) {
      STATE.suijin.selectedColId = null;
      STATE.suijin.glossScope = scope;
      renderCorpus();
    },
    selectSuijinCol: function (colId, folioIdx) {
      if (STATE.suijin.selectedColId === colId) {
        STATE.suijin.selectedColId = null;
      } else {
        STATE.suijin.selectedColId = colId;
        if (typeof folioIdx === 'number' && folioIdx >= 0) {
          STATE.suijin.folioIndex = folioIdx;
        }
      }
      renderCorpus();
      if (STATE.suijin.selectedColId) {
        window.setTimeout(() => {
          document.getElementById('suijin-gloss-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
    },
    clearSuijinCol: function () {
      STATE.suijin.selectedColId = null;
      renderCorpus();
    },
    toggleSuijinRaw: function (key) {
      if (STATE.suijin.showRawKeys.has(key)) STATE.suijin.showRawKeys.delete(key);
      else STATE.suijin.showRawKeys.add(key);
      renderCorpus();
    },
    toggleParallelLang: function (lang, btn) {
      STATE.parallelLangs[lang] = !STATE.parallelLangs[lang];
      if (btn) btn.classList.toggle('is-active', STATE.parallelLangs[lang]);
      renderCorpus();
    },
    setTinbreakerSource: function (srcId) {
      STATE.tinbreakerSource = srcId || 'all';
      renderCorpus();
    },
    setTinbreakerTier: function (tierVal) {
      STATE.tinbreakerTier = tierVal || 'all';
      STATE.tinbreakerSource = 'all';
      renderCorpus();
    },
    runCorpus: renderCorpus,
    exportGloss: function (num, fmt, btn) {
      const g = GLOSS_STORE.get(num);
      if (!g) return;
      const out = fmt === 'latex' ? formatLatex(g) : fmt === 'typst' ? formatTypst(g) : fmt === 'txt' ? formatAlignedTxt(g) : formatObsidian(g);
      copyText(out, btn);
    },
    searchCatalog: function (q) {
      showView('catalog', { q: q });
    },
    setCatalogQuery: function (q) {
      const el = document.getElementById('cat-input');
      if (el) el.value = q;
      runCatalogSearch(false);
    },
    setCatalogSource: function (src) {
      STATE.catalogSource = src;
      STATE.catalogCol = -1;
      renderCatalogPills();
      runCatalogSearch(false);
    },
    setCatalogCol: function (idx) {
      STATE.catalogCol = idx;
      renderCatalogPills();
      runCatalogSearch(false);
    },
    runCatalog: function () {
      runCatalogSearch(false);
    },
    moreCatalog: function () {
      STATE.catalogLimit += 50;
      runCatalogSearch(true);
    },
    copy: copyText,
    setReaderMode: function (mode) {
      STATE.readerMode = mode;
      renderReader();
      if (STATE.cache.readerDoc) renderReaderFootnotes(STATE.cache.readerDoc);
    },
    toggleReaderGlossOnly: function () {
      STATE.readerOnlyGloss = !STATE.readerOnlyGloss;
      renderReader();
    },
    toggleReaderPane: function (which) {
      const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 1120;
      if (which === 'outline') {
        STATE.readerOutlineOpen = !STATE.readerOutlineOpen;
        if (isNarrow && STATE.readerOutlineOpen) STATE.readerNotesOpen = false;
      }
      if (which === 'notes') {
        STATE.readerNotesOpen = !STATE.readerNotesOpen;
        if (isNarrow && STATE.readerNotesOpen) STATE.readerOutlineOpen = false;
      }
      syncReaderPaneClasses();
    },
    closeMobileReaderPanes: function () {
      STATE.readerOutlineOpen = false;
      STATE.readerNotesOpen = false;
      syncReaderPaneClasses();
    },
    renderReader: renderReader,
    renderReaderFootnotes: function () {
      if (STATE.cache.readerDoc) renderReaderFootnotes(STATE.cache.readerDoc);
    },
    selectReaderPara: function (secNum) {
      updateReaderProgress(secNum);
    },
    copyReaderCitation: function (btn) {
      const cit = (STATE.cache.readerDoc && STATE.cache.readerDoc.citation) ||
        'Ma, Zhouyang. 2025. “Two Early Biographical Accounts of Atiśa Preserved in Tangut Sources.” Journal of the American Oriental Society 145(1): 65–88.';
      copyText(cit, btn);
    },
    jumpReaderPara: function (paraId, secNum) {
      const qEl = document.getElementById('reader-search');
      if (qEl && qEl.value) {
        qEl.value = '';
        STATE.readerOnlyGloss = false;
        renderReader();
      }
      STATE.readerActiveOutlineId = paraId;
      if (secNum) updateReaderProgress(secNum);
      if (typeof window !== 'undefined' && window.innerWidth <= 1120 && STATE.readerOutlineOpen) {
        STATE.readerOutlineOpen = false;
        syncReaderPaneClasses();
      }
      if (STATE.cache.readerDoc) renderReaderOutline(STATE.cache.readerDoc);
      const el = document.getElementById('rpara-' + paraId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.add('is-active');
        setTimeout(() => el.classList.remove('is-active'), 1800);
      }
    },
    focusReaderNote: function (noteId) {
      STATE.readerActiveNote = String(noteId);
      const fnQ = document.getElementById('reader-fn-search');
      if (fnQ && fnQ.value) fnQ.value = '';
      if (!STATE.readerNotesOpen) {
        STATE.readerNotesOpen = true;
        syncReaderPaneClasses();
      }
      if (STATE.cache.readerDoc) {
        renderReaderFootnotes(STATE.cache.readerDoc);
        // Update active gold highlight on inline badges and meta pills without losing scroll position
        document.querySelectorAll('.reader-fn-badge.is-selected, .reader-meta-fn-pill.is-selected').forEach((el) => el.classList.remove('is-selected'));
        document.querySelectorAll(`.reader-fn-badge[onclick*="'${noteId}'"], .reader-meta-fn-pill[onclick*="'${noteId}'"]`).forEach((el) => el.classList.add('is-selected'));
      }
      const el = document.getElementById('rfn-' + noteId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },
    toggleReaderGlossRaw: function (gid) {
      const el = document.getElementById('rgl-raw-' + gid);
      if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
    },
    exportReaderGloss: function (gid, fmt, btn) {
      const g = READER_GLOSS_STORE.get(gid);
      if (!g) return;
      const out = fmt === 'latex' ? formatLatex(g) : fmt === 'typst' ? formatTypst(g) : fmt === 'txt' ? formatAlignedTxt(g) : g.raw || formatObsidian(g);
      copyText(out, btn);
    },
    speakBtn: speakFromButton,
    speakScholarCard: speakScholarCard,
    speakCompareAll: speakCompareAll,
    stopSpeak: function () {
      if (window.VyutpattiSynth) window.VyutpattiSynth.stop();
    },
    setSynthPref: function (patch) {
      if (!window.VyutpattiSynth) return;
      window.VyutpattiSynth.setPrefs(patch || {});
      syncSynthBarUi();
    },
    toggleRubbingViewer: function () {
      const stage = document.getElementById('jyg-rubbing-stage');
      const body = document.getElementById('jyg-rubbing-body');
      const btn = document.getElementById('jyg-rubbing-toggle');
      if (!stage || !body) return;
      const open = stage.style.display === 'none';
      stage.style.display = open ? 'block' : 'none';
      if (btn) {
        btn.innerHTML = open
          ? `${ICONS.image}<span class="zh-only">收合拓片對讀面板</span><span class="en-only">Hide Collation Panel</span>`
          : `${ICONS.image}<span class="zh-only">展開拓片對讀面板</span><span class="en-only">Inline Collation Panel</span>`;
      }
      if (open && !body.dataset.inited) {
        body.dataset.inited = '1';
        const cafaUrl = safeHttpUrl('http://dlib.cafa.edu.cn/viewer/5216/#page=1&viewer=picture&o=&n=0&q=');
        if (window.location.protocol === 'http:' && cafaUrl) {
          body.innerHTML = `<iframe src="${esc(cafaUrl)}" title="CAFA Juyongguan East Wall Rubbing" style="width:100%;height:540px;border:0;background:#090a0d;"></iframe>`;
        } else {
          body.innerHTML = `
            <div style="padding:26px 18px;text-align:center;color:var(--text-secondary);font-size:12.5px;display:flex;flex-direction:column;align-items:center;gap:10px;">
              <div>${esc(t('中央美術學院圖書館自建數字資源：《居庸關雲台券洞六種文字石刻（東側石壁）》', 'CAFA Library Digital Collection: Hexaglot Inscriptions on the East Wall of Juyongguan Cloud Platform'))}</div>
              <div style="font-family:ui-monospace,SFMono-Regular,monospace;font-size:11.5px;color:var(--text-muted);word-break:break-all;">${esc(cafaUrl)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:4px;">
                <a class="btn-glass primary" style="text-decoration:none;font-size:12px;" href="${esc(cafaUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('於新分頁開啟中央美院高清拓片 ↗', 'Open CAFA High-Res Rubbing in New Tab ↗'))}</a>
              </div>
            </div>`;
        }
      }
    },
    loadLocalRubbing: function (inputEl) {
      const file = inputEl && inputEl.files && inputEl.files[0];
      const body = document.getElementById('jyg-rubbing-body');
      if (!file || !body || (file.type && !file.type.startsWith('image/'))) return;
      const url = URL.createObjectURL(file);
      STATE._rubbingZoom = 100;
      body.dataset.inited = '1';
      body.textContent = '';
      const vp = document.createElement('div');
      vp.className = 'rubbing-viewport';
      const img = document.createElement('img');
      img.id = 'jyg-rubbing-img';
      img.src = url;
      img.alt = '居庸關雲台券洞六種文字石刻（東側石壁）高清拓片';
      img.style.width = '100%';
      vp.appendChild(img);
      body.appendChild(vp);
      ['jyg-zoom-out', 'jyg-zoom-reset', 'jyg-zoom-in'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.display = '';
      });
      const resetBtn = document.getElementById('jyg-zoom-reset');
      if (resetBtn) resetBtn.textContent = '100%';
    },
    zoomRubbing: function (delta) {
      const img = document.getElementById('jyg-rubbing-img');
      const resetBtn = document.getElementById('jyg-zoom-reset');
      if (!img) return;
      STATE._rubbingZoom = delta === 0 ? 100 : Math.min(400, Math.max(50, (STATE._rubbingZoom || 100) + delta));
      img.style.width = STATE._rubbingZoom + '%';
      if (resetBtn) resetBtn.textContent = STATE._rubbingZoom + '%';
    },
    lexJump: function (anchorId) {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setLexTocActive(anchorId);
      }
      const mob = document.getElementById('lex-toc-mob-body');
      const chev = document.getElementById('lex-toc-mob-chev');
      if (mob && mob.style.display !== 'none') {
        mob.style.display = 'none';
        if (chev) chev.textContent = '▾';
      }
    },
    toggleLexToc: function () {
      STATE.lexTocOpen = !STATE.lexTocOpen;
      const aside = document.getElementById('lex-toc-aside');
      const tocInfo = window._lexLastTocInfo;
      if (!aside || !tocInfo) return;
      aside.classList.toggle('is-collapsed', !STATE.lexTocOpen);
      aside.innerHTML = STATE.lexTocOpen
        ? `<div class="lex-toc-head">
             <span class="lex-toc-head-title">${ICONS.listTree}<span>${esc(t('條目導航', 'Entry Outline'))}</span></span>
             <button type="button" class="lex-toc-icon-btn" title="${esc(t('收合側邊導航欄', 'Collapse outline sidebar'))}" onclick="window.VyutpattiWeb.toggleLexToc()">${ICONS.panelClose}</button>
           </div>
           ${tocInfo.treeHtml}`
        : `<button type="button" class="lex-toc-reopen" title="${esc(t('展開條目側邊導航欄', 'Expand entry outline sidebar'))}" onclick="window.VyutpattiWeb.toggleLexToc()">
             ${ICONS.panelOpen}
             <span style="writing-mode:vertical-rl;">${esc(t('導航', 'TOC'))}</span>
           </button>`;
    },
    toggleLexMobileToc: function () {
      const mob = document.getElementById('lex-toc-mob-body');
      const chev = document.getElementById('lex-toc-mob-chev');
      if (!mob) return;
      const open = mob.style.display === 'none';
      mob.style.display = open ? 'block' : 'none';
      if (chev) chev.textContent = open ? '▴' : '▾';
    },
    toggleLexTocComps: function (prefix, btn) {
      const extras = document.querySelectorAll('[data-lex-toc-extra="' + prefix + '"]');
      if (!extras.length) return;
      const willShow = extras[0].style.display === 'none';
      extras.forEach((el) => {
        el.style.display = willShow ? '' : 'none';
      });
      const total = btn ? btn.getAttribute('data-total') || '' : '';
      document.querySelectorAll('[data-lex-more="' + prefix + '"]').forEach((b) => {
        b.textContent = willShow
          ? t('收合複詞清單', 'Collapse compounds')
          : t('展開全部 ' + total + ' 條複詞…', 'Show all ' + total + ' compounds…');
      });
    },
    onLangChanged: function () {
      updateReadyStatusText();
      if (STATE.view === 'reader' && readerReady && STATE.cache.readerDoc) {
        renderReaderOutline(STATE.cache.readerDoc);
        renderReaderFootnotes(STATE.cache.readerDoc);
        renderReader();
      }
      if (STATE.view === 'lexicon' && lexReady) runLexiconSearch();
      if (STATE.view === 'ime' && imeReady) {
        updateImeModeUI();
        renderImeCandidates();
        renderCangjieKeyboard();
      }
      if (STATE.view === 'converter' && window.VyutpattiConv) window.VyutpattiConv.render();
      if (STATE.view === 'corpus' && (corpusReady || suijinReady)) renderCorpus();
      if (STATE.view === 'catalog' && catalogReady) {
        renderCatalogPills();
        runCatalogSearch(true);
      }
      if (STATE.view === 'syntax' && window.VyutpattiUd && typeof window.VyutpattiUd.render === 'function') {
        window.VyutpattiUd.render();
      }
    },
  };

  function routeFromHash() {
    const h = (window.location.hash || '').replace(/^#/, '');
    if (!h || h === 'top' || h === 'modules' || h === 'glosser' || h === 'quickstart' || h === 'citation') {
      showView('home', { skipHash: true });
      return;
    }
    const parts = h.split('?');
    const view = parts[0];
    const params = new URLSearchParams(parts[1] || '');
    const q = params.get('q') || undefined;
    const tab = params.get('tab') || undefined;
    const book = params.get('book') || undefined;
    if (['reader', 'lexicon', 'ime', 'converter', 'corpus', 'collation', 'catalog', 'syntax'].includes(view)) {
      showView(view, { q: q, tab: tab, book: book, skipHash: true });
    }
  }

  // Unified document-level event delegation dispatcher for `[data-vaction]` controls
  document.addEventListener('click', function (ev) {
    const el = ev.target && ev.target.closest ? ev.target.closest('[data-vaction]') : null;
    if (!el || !window.VyutpattiWeb) return;
    const action = el.getAttribute('data-vaction');
    if (!action || typeof window.VyutpattiWeb[action] !== 'function') return;
    const arg1 = el.getAttribute('data-varg');
    const arg2 = el.getAttribute('data-varg2');
    if (action === 'copy') {
      window.VyutpattiWeb.copy(arg1 || '', el);
    } else if (arg2 !== null) {
      window.VyutpattiWeb[action](arg1, arg2);
    } else if (arg1 !== null) {
      window.VyutpattiWeb[action](arg1);
    } else {
      window.VyutpattiWeb[action]();
    }
  });

  window.addEventListener('hashchange', routeFromHash);
  window.addEventListener('popstate', routeFromHash);
  window.addEventListener('keydown', function (e) {
    if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navForward();
      }
    }
  });
  window.addEventListener('DOMContentLoaded', function () {
    initSynthUi();
    routeFromHash();
    syncNavHistoryButtons();
  });
  window.addEventListener('load', function () {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' || window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ) {
      navigator.serviceWorker.register('./sw.js').catch(function () {
        // Offline cache is optional progressive enhancement
      });
    }
  });
})();
