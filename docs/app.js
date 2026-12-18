/* ============================================================================
   Vyutpatti Online Interactive Suite (Zero-Backend Static Web App)
   - Tangut Lexicon & Compound Lookup (6,175 chars + 18,043 words + KWIC)
   - Online Unicode Tangut IME (Four-Corner, LFW ID, GX2024.11/GHC, CN/EN)
   - Tangut Font Converter V1.5 (JYS, TW Tangut, XMXH, L08 <-> Unicode)
   - Juyongguan Verified Leipzig Corpus (177) & 4-Language Parallel Edition (264)
   ============================================================================ */
(function () {
  'use strict';

  const STATE = {
    view: 'home', // 'home' | 'lexicon' | 'ime' | 'converter' | 'corpus' | 'catalog'
    lexMode: 'general', // 'general' | 'radical' | 'similar' | 'chinese'
    lexSection: 'dict', // 'dict' | 'grammar' | 'corpus' | 'all'
    lexFuzzy: true,
    inlineImeOpen: false,
    miniImeCands: [],
    corpusTab: 'gloss', // 'gloss' | 'parallel'
    imePage: 0,
    imeCandidates: [],
    catalogCol: -1,
    catalogLimit: 50,
    parallelLangs: { tangut: true, tibetan: true, chinese: true, uyghur: true },
    cache: {
      chars: null,
      charMap: null,
      words: null,
      fontMaps: null,
      corpus: null,
      catalog: null,
    },
  };

  /* -------------------- Utilities -------------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  /* -------------------- Lazy Data Loaders -------------------- */
  async function loadChars() {
    if (STATE.cache.chars) return STATE.cache.chars;
    const res = await fetch('./webdata/tangut_chars.json');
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
    const res = await fetch('./webdata/tangut_words.json');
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
    const res = await fetch('./webdata/font_maps.json');
    if (!res.ok) throw new Error('Failed to load font_maps.json');
    STATE.cache.fontMaps = await res.json();
    return STATE.cache.fontMaps;
  }

  async function loadCorpus() {
    if (STATE.cache.corpus) return STATE.cache.corpus;
    const res = await fetch('./webdata/juyongguan_corpus.json');
    if (!res.ok) throw new Error('Failed to load juyongguan_corpus.json');
    STATE.cache.corpus = await res.json();
    return STATE.cache.corpus;
  }

  // Cyrillic <-> Latin homoglyph + Roman numeral + Traditional/Simplified normalization for Khara-Khoto shelfmarks
  const CYR_MAP = {
    А: 'a', а: 'a', В: 'b', в: 'b', Е: 'e', е: 'e', К: 'k', к: 'k', М: 'm', м: 'm',
    Н: 'h', н: 'h', О: 'o', о: 'o', Р: 'p', р: 'p', С: 'c', с: 'c', Т: 't', т: 't',
    Х: 'x', х: 'x', Ф: 'f', ф: 'f', Д: 'd', д: 'd', И: 'i', и: 'i',
    '№': 'no.', 'Ⅰ': 'i', 'Ⅱ': 'ii', 'Ⅲ': 'iii', 'Ⅳ': 'iv', 'Ⅴ': 'v',
    'Ⅵ': 'vi', 'Ⅶ': 'vii', 'Ⅷ': 'viii', 'Ⅸ': 'ix', 'Ⅹ': 'x',
  };

  function normCatalog(raw) {
    let s = String(raw || '')
      .replace(/Инв\.?\s*(?:No\.?|№)?/gi, 'inv.no.')
      .replace(/Inv\.?\s*(?:No\.?|№)?/gi, 'inv.no.')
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

  async function loadCatalog() {
    if (STATE.cache.catalog) return STATE.cache.catalog;
    const res = await fetch('./webdata/tangut_catalog_2024.json');
    if (!res.ok) throw new Error('Failed to load tangut_catalog_2024.json');
    const raw = await res.json();
    const cols = raw.collections || [];
    const secs = raw.sections || [];
    const colNorms = cols.map(normCatalog);
    const secNorms = secs.map(normCatalog);
    // [colIdx, secIdx, call_number, title, volume_page, catalog_page]
    const items = (raw.entries || []).map((r) => ({
      ci: r[0],
      si: r[1],
      call: r[2] || '',
      title: r[3] || '',
      vpg: r[4] || '',
      cpg: r[5] != null ? String(r[5]) : '',
      callTight: normCallTight(r[2] || ''),
      blob: normCatalog((r[2] || '') + ' ' + (r[3] || '')) + ' ' + colNorms[r[0]] + ' ' + secNorms[r[1]],
    }));
    STATE.cache.catalog = {
      title: raw.title || '存世西夏及黑水城文獻總目録（2024年版）',
      editor: raw.editor || '張恩輔 (Zhang Enfu)',
      academiaUrl: raw.academiaUrl || '',
      collections: cols,
      sections: secs,
      items: items,
    };
    return STATE.cache.catalog;
  }

  /* -------------------- View Router -------------------- */
  function showView(view, opts) {
    const valid = ['home', 'lexicon', 'ime', 'converter', 'corpus', 'catalog'];
    if (!valid.includes(view)) view = 'home';
    STATE.view = view;

    valid.forEach((v) => {
      const el = document.getElementById('view-' + v);
      if (el) el.style.display = v === view ? '' : 'none';
      const nav = document.getElementById('nav-' + v);
      if (nav) nav.classList.toggle('active', v === view);
    });

    if (!opts || !opts.skipHash) {
      const hash = view === 'home' ? '#top' : '#' + view + (opts && opts.q ? '?q=' + encodeURIComponent(opts.q) : '');
      if (window.location.hash !== hash) {
        history.replaceState(null, '', hash);
      }
    }

    if (view !== 'home') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    if (view === 'lexicon') {
      initLexicon(opts && opts.q);
    } else if (view === 'ime') {
      initIme();
    } else if (view === 'converter') {
      initConverter(opts && opts.text);
    } else if (view === 'corpus') {
      initCorpus(opts && opts.q);
    } else if (view === 'catalog') {
      initCatalog(opts && opts.q);
    }
  }

  /* -------------------- 1. Tangut Lexicon Lookup -------------------- */
  let lexReady = false;
  async function initLexicon(presetQuery) {
    const statusEl = document.getElementById('lex-status');
    const inputEl = document.getElementById('lex-input');
    if (presetQuery !== undefined && inputEl) {
      inputEl.value = presetQuery;
    }

    if (!lexReady) {
      if (statusEl) {
        statusEl.textContent = t('正在載入 6,175 單字與 18,043 複音詞條索引…', 'Loading 6,175 glyphs & 18,043 compounds…');
      }
      try {
        await Promise.all([loadChars(), loadWords(), loadCorpus()]);
        lexReady = true;
        if (statusEl) {
          statusEl.textContent = t(
            '已就緒：6,175 單字 · 18,043 複音詞 · 177 條居庸關萊比錫例句（純前端即時檢索）',
            'Ready: 6,175 glyphs · 18,043 compounds · 177 verified Juyongguan Leipzig examples'
          );
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = 'Error: ' + err.message;
        return;
      }
    }

    runLexiconSearch();
    if (inputEl && !presetQuery) inputEl.focus();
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
          <div style="font-size:14.5px;margin-bottom:6px;"><strong>${esc(t('語法功能與語言學現象（本機安裝自己加入）', 'Grammatical Functions & Linguistic Rules (Local Install Required)'))}</strong></div>
          <div>${esc(t('本機完整版會自動比對您個人維護的 grammar_kb.json 語法規則（趨向前綴、動詞詞幹交替、人稱一致、格標記、連詞及閱讀器人工校定術語）。線上公開版不含個人語法知識庫，請下載本機版自行匯入專著與筆記。', 'The full local app cross-references your personal grammar_kb.json rules (directional prefixes, verb stem alternations, person agreement, case markers & reader-verified terms). Install locally to build your own grammar KB.'))}</div>
          <div style="margin-top:12px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            <a class="btn-glass primary" href="https://github.com/LeonieGUO/vyutpatti#quick-start" target="_blank" rel="noopener">${esc(t('查看本機安裝方式 →', 'Local Setup Guide →'))}</a>
            <button type="button" class="btn-glass" onclick="window.VyutpattiWeb.setLexSection('dict')">${esc(t('返回辭書讀音與釋義', 'Back to Lexicon'))}</button>
          </div>
        </div>`;
    }
    return `
      <div class="local-install-notice" style="margin-bottom:14px;">
        <div style="font-size:14px;margin-bottom:4px;"><strong>${esc(t('全語料庫對齊例句（本機安裝自己加入）', 'Full Corpus Aligned Examples (Local Install Required)'))}</strong></div>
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
            <button type="button" class="char-glyph txg" title="${esc(t('點擊複製西夏字', 'Click to copy glyph'))}" onclick="window.VyutpattiWeb.copy('${esc(c.ch)}', this)">${esc(c.ch)}</button>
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
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.lookup('${esc(c.ch)}')">${esc(t('綜合查詞', 'Lookup'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.findSimilar('${esc(c.ch)}')">${esc(t('找形近字', 'Similar'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.copy('${esc(c.ch)}', this)">${esc(t('複製', 'Copy'))}</button>
          </div>
        </div>`;
    }
    html += '</div>';
    return html;
  }

  function runLexiconSearch() {
    if (!lexReady) return;
    const inputEl = document.getElementById('lex-input');
    const outEl = document.getElementById('lex-results');
    const secBar = document.getElementById('lex-section-bar');
    if (!inputEl || !outEl) return;

    const rawQ = inputEl.value.trim();
    const chars = STATE.cache.chars;
    const charMap = STATE.cache.charMap;
    const words = STATE.cache.words;
    const corpus = STATE.cache.corpus;

    if (secBar) secBar.style.display = STATE.lexMode === 'general' ? 'flex' : 'none';

    /* --- Mode 2: Four-Corner / Radical Lookup --- */
    if (STATE.lexMode === 'radical') {
      const digits = rawQ.replace(/\D/g, '').slice(0, 6);
      const labels = ['0 頭', '1 橫', '2 垂', '3 點', '4 叉', '5 插', '6 方', '7 角', '8 八', '9 小'];
      const keypad =
        `<div class="fc-keypad">` +
        `<span style="font-size:11.5px;color:var(--text-muted);">${esc(t('點選四角筆形數字累加篩選：', 'Click Four-Corner digits:'))}</span>` +
        labels.map((lb, d) => `<button type="button" class="quick-chip" onclick="window.VyutpattiWeb.appendLex('${d}')">${esc(lb)}</button>`).join('') +
        (digits ? `<button type="button" class="mini-act" onclick="window.VyutpattiWeb.backspaceLex()">⌫</button><button type="button" class="mini-act" onclick="document.getElementById('lex-input').value='';window.VyutpattiWeb.runLexicon();">${esc(t('清空', 'Clear'))}</button>` : '') +
        `</div>`;
      const list = digits ? chars.filter((c) => c.four.startsWith(digits)) : chars.slice(0, 48);
      outEl.innerHTML =
        keypad +
        `<div class="res-section-title">${esc(digits ? t('四角碼「' + digits + '」開頭西夏字', 'Glyphs starting with ' + digits) : t('全部西夏字（輸入四角數字即時篩選）', 'All Glyphs (type Four-Corner digits to filter)'))} <span class="count-pill">${digits ? list.length : chars.length}</span></div>` +
        (list.length ? renderCharCardsHtml(list, 60) : `<div class="empty-state">${esc(t('無符合四角號碼之西夏字', 'No glyphs match this Four-Corner prefix'))}</div>`);
      return;
    }

    /* --- Mode 3: Visual Similar Glyphs (Four-Corner Positional Overlap) --- */
    if (STATE.lexMode === 'similar') {
      const tChars = extractTangutChars(rawQ);
      if (!tChars.length) {
        outEl.innerHTML = `<div class="empty-state">${esc(t('請輸入或透過右上角「在線西夏文輸入法」輸入 1 個西夏字（如 𗫂、𘄴），系統將以四角結構位置即時比對形近易混西夏字。', 'Enter a Tangut glyph (e.g. 𗫂, 𘄴) to find visually similar/confusable glyphs by Four-Corner positional overlap.'))}</div>`;
        return;
      }
      const target = charMap.get(tChars[0]);
      if (!target || !target.four) {
        outEl.innerHTML = `<div class="empty-state">${esc(t('找不到該字的四角結構資料。', 'No Four-Corner structural data for this glyph.'))}</div>`;
        return;
      }
      const fc = target.four;
      const scored = [];
      for (const c of chars) {
        if (c.ch === target.ch || !c.four) continue;
        let score = 0;
        const n = Math.min(fc.length, c.four.length, 6);
        for (let i = 0; i < n; i++) {
          if (fc[i] === c.four[i]) score++;
        }
        if (score >= 4) {
          scored.push(Object.assign({}, c, { _simScore: score }));
        }
      }
      scored.sort((a, b) => b._simScore - a._simScore || (a.lfw || '').localeCompare(b.lfw || ''));
      outEl.innerHTML =
        `<div class="res-section-title">${esc(t('目標字形', 'Target Glyph'))}</div>` +
        renderCharCardsHtml([target], 1) +
        `<div class="res-section-title" style="margin-top:20px;">${esc(t('形近／易混西夏字（四角結構高度重疊）', 'Visually Similar / Confusable Tangut Glyphs'))} <span class="count-pill">${scored.length}</span></div>` +
        (scored.length ? renderCharCardsHtml(scored, 48) : `<div class="empty-state">${esc(t('未找到高度形近字。', 'No close structural matches found.'))}</div>`);
      return;
    }

    /* --- Mode 4: Chinese Semantic Jump --- */
    if (STATE.lexMode === 'chinese') {
      if (!rawQ) {
        outEl.innerHTML = `
          <div class="empty-state">
            <p style="margin:0 0 12px;color:var(--text-secondary);">${esc(t('輸入任意繁體或簡體漢字詞義（如：佛、智慧、勝幢、口訣、國、王），直接反查對應西夏單字與複音詞：', 'Enter any Traditional or Simplified Chinese meaning to jump directly to matching Tangut glyphs & compounds:'))}</p>
            <div class="chip-row">
              ${['佛', '智慧', '口訣', '勝幢', '法華', '天', '王', '善'].map((s) => `<button type="button" class="chip-btn" onclick="document.getElementById('lex-input').value='${s}';window.VyutpattiWeb.runLexicon();">${s}</button>`).join('')}
            </div>
          </div>`;
        return;
      }
      const qZh = foldZh(rawQ);
      const hitChars = chars.filter((c) => c.cnLow && c.cnLow.includes(qZh));
      const hitWords = words.filter((w) => w.cnLow && w.cnLow.includes(qZh));
      let html = '';
      if (hitChars.length) {
        html += `<div class="res-section-title">${esc(t('對應西夏單字', 'Matching Tangut Glyphs'))} <span class="count-pill">${hitChars.length}</span></div>` + renderCharCardsHtml(hitChars, 48);
      }
      if (hitWords.length) {
        html += `<div class="res-section-title" style="margin-top:22px;">${esc(t('對應西夏複音詞', 'Matching Tangut Compounds'))} <span class="count-pill">${hitWords.length}</span></div><div class="word-list">`;
        for (const w of hitWords.slice(0, 40)) {
          html += `<div class="word-row"><button type="button" class="word-head txg" onclick="window.VyutpattiWeb.lookup('${esc(w.w)}')">${esc(w.w)}</button><div class="word-body"><div class="word-phon"><span class="ipa" style="color:var(--accent)">${esc(w.gx || '—')}</span>${w.ghc ? `<span class="ipa" style="color:var(--text-muted);font-size:12px;">GHC ${esc(w.ghc)}</span>` : ''}</div><div class="word-gloss"><span class="gl-cn">${esc(w.cn)}</span><span class="gl-en">${esc(w.en)}</span></div></div><button type="button" class="mini-act" onclick="window.VyutpattiWeb.copy('${esc(w.w)}', this)">${esc(t('複製', 'Copy'))}</button></div>`;
        }
        html += '</div>';
      }
      outEl.innerHTML = html || `<div class="empty-state">${esc(t('未找到包含「' + rawQ + '」的西夏語詞條。', 'No Tangut entries found for "' + rawQ + '".'))}</div>`;
      return;
    }

    /* --- Mode 1: General Unified Lookup (with 3-Section Switcher!) --- */
    if (!rawQ) {
      setLexBadge('lsec-dict-cnt', 0);
      setLexBadge('lsec-corpus-cnt', 0);
      if (STATE.lexSection === 'grammar') {
        outEl.innerHTML = renderLocalInstallCard('grammar');
      } else if (STATE.lexSection === 'corpus') {
        outEl.innerHTML = renderLocalInstallCard('corpus');
      } else {
        outEl.innerHTML = renderLexiconEmpty();
      }
      return;
    }

    const tangutChars = extractTangutChars(rawQ);
    const qLow = foldZh(rawQ);
    const qPhon = normPhon(rawQ);
    const digitsOnly = /^\d{1,6}$/.test(rawQ);
    const lfwMatch = rawQ.match(/^(?:l08[-:]?|lfw[-:]?)?(\d{4})$/i);

    const matchedChars = [];
    const matchedWords = [];
    const matchedKwic = [];

    if (tangutChars.length > 0) {
      const qNoSpace = rawQ.replace(/\s+/g, '');
      for (const w of words) {
        if (w.w === qNoSpace) matchedWords.unshift(w);
        else if (STATE.lexFuzzy && w.w.includes(qNoSpace)) matchedWords.push(w);
      }
      for (const ch of tangutChars) {
        const c = charMap.get(ch);
        if (c) matchedChars.push(c);
      }
      if (STATE.lexFuzzy && matchedWords.length < 30 && tangutChars.length === 1) {
        const ch = tangutChars[0];
        const seenW = new Set(matchedWords.map((x) => x.w));
        for (const w of words) {
          if (w.w.includes(ch) && !seenW.has(w.w)) {
            matchedWords.push(w);
            seenW.add(w.w);
            if (matchedWords.length >= 40) break;
          }
        }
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
      for (const c of chars) {
        if (c.lfw === code || c.four === rawQ) matchedChars.unshift(c);
        else if (STATE.lexFuzzy && (c.four.startsWith(rawQ) || c.lfw.startsWith(code))) matchedChars.push(c);
        if (matchedChars.length >= 60) break;
      }
    } else {
      const isAscii = /^[\x00-\x7F]+$/.test(rawQ);
      for (const c of chars) {
        const hitExact =
          (c.cnLow && c.cnLow === qLow) ||
          (c.enLow && c.enLow === qLow) ||
          (qPhon && (c.gxNorm === qPhon || c.ghcNorm === qPhon));
        const hitSub =
          STATE.lexFuzzy &&
          ((c.cnLow && c.cnLow.includes(qLow)) ||
            (c.enLow && c.enLow.includes(qLow)) ||
            (isAscii && qPhon.length >= 2 && (c.gxNorm.startsWith(qPhon) || c.ghcNorm.startsWith(qPhon))));
        if (hitExact) matchedChars.unshift(c);
        else if (hitSub) matchedChars.push(c);
        if (matchedChars.length >= 60) break;
      }
      for (const w of words) {
        const hitExact =
          (w.cnLow && w.cnLow === qLow) ||
          (w.enLow && w.enLow === qLow) ||
          (qPhon && (w.gxNorm === qPhon || w.ghcNorm === qPhon));
        const hitSub =
          STATE.lexFuzzy &&
          ((w.cnLow && w.cnLow.includes(qLow)) ||
            (w.enLow && w.enLow.includes(qLow)) ||
            (isAscii && qPhon.length >= 3 && (w.gxNorm.includes(qPhon) || w.ghcNorm.includes(qPhon))));
        if (hitExact) matchedWords.unshift(w);
        else if (hitSub) matchedWords.push(w);
        if (matchedWords.length >= 45) break;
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

    setLexBadge('lsec-dict-cnt', matchedChars.length + matchedWords.length);
    setLexBadge('lsec-corpus-cnt', matchedKwic.length);

    let html = '';
    const showDict = STATE.lexSection === 'dict' || STATE.lexSection === 'all';
    const showGram = STATE.lexSection === 'grammar' || STATE.lexSection === 'all';
    const showCorp = STATE.lexSection === 'corpus' || STATE.lexSection === 'all';

    if (showDict) {
      if (matchedChars.length) {
        html += `<div class="res-section-title">${esc(t('單字條目', 'Characters'))} <span class="count-pill">${matchedChars.length}${matchedChars.length >= 60 ? '+' : ''}</span></div>`;
        html += renderCharCardsHtml(matchedChars, 48);
      }
      if (matchedWords.length) {
        html += `<div class="res-section-title" style="margin-top:22px;">${esc(t('複音詞條（18,043 詞庫）', 'Tangut Compounds (18,043 Lexicon)'))} <span class="count-pill">${matchedWords.length}${matchedWords.length >= 45 ? '+' : ''}</span></div>`;
        html += '<div class="word-list">';
        for (const w of matchedWords.slice(0, 40)) {
          html += `
            <div class="word-row">
              <button type="button" class="word-head txg" onclick="window.VyutpattiWeb.lookup('${esc(w.w)}')">${esc(w.w)}</button>
              <div class="word-body">
                <div class="word-phon">
                  <span class="ipa" style="color:var(--accent)">${esc(w.gx || '—')}</span>
                  ${w.ghc ? `<span class="ipa" style="color:var(--text-muted);font-size:12px;">GHC ${esc(w.ghc)}</span>` : ''}
                </div>
                <div class="word-gloss">
                  ${w.cn ? `<span class="gl-cn">${esc(w.cn)}</span>` : ''}
                  ${w.en ? `<span class="gl-en">${esc(w.en)}</span>` : ''}
                </div>
              </div>
              <button type="button" class="mini-act" onclick="window.VyutpattiWeb.copy('${esc(w.w)}', this)">${esc(t('複製', 'Copy'))}</button>
            </div>`;
        }
        html += '</div>';
      }
      if (!matchedChars.length && !matchedWords.length) {
        html +=
          '<div class="empty-state">' +
          esc(t('辭書中未找到符合「' + rawQ + '」的詞條，請嘗試開啟模糊查詢或切換西夏字／四角號碼／擬音。', 'No lexicon entries for "' + rawQ + '".')) +
          '</div>';
      }
    }

    if (showGram) {
      html += `<div style="${html ? 'margin-top:24px;' : ''}">${renderLocalInstallCard('grammar')}</div>`;
    }

    if (showCorp) {
      html += `<div style="${html ? 'margin-top:24px;' : ''}">${renderLocalInstallCard('corpus')}</div>`;
      if (matchedKwic.length) {
        html += `<div class="res-section-title">${esc(t('《居庸關》公開範例語料命中（KWIC）', 'Starter Juyongguan Leipzig Matches (KWIC)'))} <span class="count-pill">${matchedKwic.length}</span></div>`;
        html += '<div class="corpus-list">' + matchedKwic.map(renderGlossCard).join('') + '</div>';
      }
    }

    outEl.innerHTML = html;
  }

  function renderLexiconEmpty() {
    return `
      <div class="empty-state" style="padding:44px 22px;">
        <div style="font-size:13.5px;color:var(--text-secondary);margin-bottom:8px;">
          ${esc(t('輸入任意西夏字、詞組、模糊讀音或漢字釋義開始查詢', 'Enter any Tangut glyph, compound, fuzzy phonetic reading, or Chinese/English gloss to begin'))}
        </div>
        <div style="font-size:11.5px;color:var(--text-muted);">
          ${esc(t('系統將同步檢索：① 西夏單字與 18,043 複音詞典釋義（GX2024.11／GHC） ② 語法功能規則（本機安裝自己加入） ③ 全語料庫對齊例句（本機安裝自己加入，線上附居庸關範例）。', 'Simultaneously indexes: (1) 6,175 glyphs & 18,043 compounds (GX2024.11 / GHC), (2) Grammatical rules (local install), (3) Full corpus examples (local install; Juyongguan starter included online).'))}
        </div>
      </div>`;
  }

  /* --- Inline Mini-IME inside Lexicon Search Card --- */
  function runMiniIme() {
    if (!lexReady) return;
    const qEl = document.getElementById('lex-mini-ime-q');
    const box = document.getElementById('lex-mini-ime-cands');
    if (!qEl || !box) return;
    const q = qEl.value.trim();
    const chars = STATE.cache.chars;
    const digitsOnly = /^\d{1,6}$/.test(q);
    const qLow = foldZh(q);
    const qPhon = normPhon(q);
    let list = [];
    if (!q) {
      list = chars.slice(0, 12);
    } else if (digitsOnly) {
      list = chars.filter((c) => c.four === q || c.lfw === q).concat(chars.filter((c) => (c.four.startsWith(q) || c.lfw.startsWith(q)) && c.four !== q && c.lfw !== q));
    } else {
      list = chars.filter((c) => (c.cnLow && c.cnLow.includes(qLow)) || (c.enLow && c.enLow.includes(qLow)) || (qPhon.length >= 2 && (c.gxNorm.startsWith(qPhon) || c.ghcNorm.startsWith(qPhon))));
    }
    STATE.miniImeCands = list.slice(0, 12);
    const keys = ['a', 'b', 'c', 'd', 'e'];
    box.innerHTML = STATE.miniImeCands
      .map((c, idx) => `<button type="button" class="quick-chip" style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;" onclick="window.VyutpattiWeb.miniImePick(${idx})">${keys[idx] ? `<span style="color:var(--accent);font-weight:600;">${keys[idx]}</span>` : ''}<span class="txg" style="font-size:17px;color:var(--text-primary);">${esc(c.ch)}</span><span class="ipa" style="color:var(--text-muted);font-size:11px;">${esc(c.gx || '')}</span></button>`)
      .join('');
  }

  function miniImePick(idx) {
    const c = STATE.miniImeCands[idx];
    if (!c) return;
    const inputEl = document.getElementById('lex-input');
    if (inputEl) {
      inputEl.value = STATE.lexMode === 'similar' ? c.ch : inputEl.value + c.ch;
      runLexiconSearch();
    }
    const qEl = document.getElementById('lex-mini-ime-q');
    if (qEl && /^\d+$/.test(qEl.value.trim())) {
      qEl.value = '';
      runMiniIme();
    }
  }

  /* -------------------- 2. Online Tangut IME -------------------- */
  let imeReady = false;
  async function initIme() {
    const statusEl = document.getElementById('ime-status');
    if (!imeReady) {
      if (statusEl) statusEl.textContent = t('正在載入 6,175 字碼表…', 'Loading 6,175-glyph IME table…');
      await loadChars();
      imeReady = true;
      if (statusEl) {
        statusEl.textContent = t(
          '就緒：輸入四角號碼（1–6 位數，按 a–e 快捷上屏）、夏漢序號、擬音或中英文義；按 [ / ] 翻頁',
          'Ready: Type Four-Corner digits (press a–e to commit), LFW ID, phonetic reading, or meaning; [ / ] to page'
        );
      }
    }
    runImeSearch();
    const qEl = document.getElementById('ime-query');
    if (qEl) qEl.focus();
  }

  function runImeSearch() {
    if (!imeReady) return;
    const qEl = document.getElementById('ime-query');
    const q = (qEl ? qEl.value : '').trim();
    const chars = STATE.cache.chars;
    const digitsOnly = /^\d{1,6}$/.test(q);
    const qLow = foldZh(q);
    const qPhon = normPhon(q);

    let res = [];
    if (!q) {
      res = chars.slice(0, 60);
    } else if (digitsOnly) {
      const exact = [];
      const prefix = [];
      for (const c of chars) {
        if (c.four === q || c.lfw === q) exact.push(c);
        else if (c.four.startsWith(q) || c.lfw.startsWith(q)) prefix.push(c);
      }
      res = exact.concat(prefix);
    } else {
      const exact = [];
      const partial = [];
      for (const c of chars) {
        if (c.cnLow === qLow || c.enLow === qLow || (qPhon && (c.gxNorm === qPhon || c.ghcNorm === qPhon))) {
          exact.push(c);
        } else if (
          (c.cnLow && c.cnLow.includes(qLow)) ||
          (c.enLow && c.enLow.includes(qLow)) ||
          (qPhon.length >= 2 && (c.gxNorm.startsWith(qPhon) || c.ghcNorm.startsWith(qPhon)))
        ) {
          partial.push(c);
        }
      }
      res = exact.concat(partial);
    }

    STATE.imeCandidates = res;
    STATE.imePage = 0;
    renderImeCandidates();
  }

  function renderImeCandidates() {
    const grid = document.getElementById('ime-candidates');
    const pager = document.getElementById('ime-pager');
    if (!grid) return;

    const perPage = 10;
    const total = STATE.imeCandidates.length;
    const maxPage = Math.max(0, Math.ceil(total / perPage) - 1);
    if (STATE.imePage > maxPage) STATE.imePage = maxPage;
    if (STATE.imePage < 0) STATE.imePage = 0;

    const slice = STATE.imeCandidates.slice(STATE.imePage * perPage, (STATE.imePage + 1) * perPage);
    const keys = ['a', 'b', 'c', 'd', 'e', '1', '2', '3', '4', '5'];

    if (!slice.length) {
      grid.innerHTML = `<div class="empty-state">${esc(t('無符合候選字', 'No matching candidates'))}</div>`;
    } else {
      grid.innerHTML = slice
        .map((c, idx) => {
          const k = keys[idx] || '';
          return `
            <button type="button" class="ime-cand" onclick="window.VyutpattiWeb.imePick(${idx})">
              <span class="ime-key">${esc(k)}</span>
              <span class="ime-glyph txg">${esc(c.ch)}</span>
              <span class="ime-info">
                <span class="ipa" style="color:var(--accent)">${esc(c.gx || '—')}</span>
                <span class="ime-sub">${esc(c.four || '')}${c.lfw ? ' · L' + esc(c.lfw) : ''}</span>
                <span class="ime-gl">${esc(c.cn || c.en || '')}</span>
              </span>
            </button>`;
        })
        .join('');
    }

    if (pager) {
      pager.innerHTML = `
        <span>${esc(t('共 ' + total + ' 候選 · 第 ' + (STATE.imePage + 1) + ' / ' + (maxPage + 1) + ' 頁', total + ' candidates · Page ' + (STATE.imePage + 1) + ' / ' + (maxPage + 1)))}</span>
        <span style="display:inline-flex;gap:6px;">
          <button type="button" class="mini-act" ${STATE.imePage <= 0 ? 'disabled' : ''} onclick="window.VyutpattiWeb.imePage(-1)">← [</button>
          <button type="button" class="mini-act" ${STATE.imePage >= maxPage ? 'disabled' : ''} onclick="window.VyutpattiWeb.imePage(1)">] →</button>
        </span>`;
    }
  }

  function imePick(idxOnPage) {
    const perPage = 10;
    const item = STATE.imeCandidates[STATE.imePage * perPage + idxOnPage];
    if (!item) return;
    const buf = document.getElementById('ime-buffer');
    if (buf) {
      const start = buf.selectionStart != null ? buf.selectionStart : buf.value.length;
      const end = buf.selectionEnd != null ? buf.selectionEnd : buf.value.length;
      buf.value = buf.value.slice(0, start) + item.ch + buf.value.slice(end);
      buf.selectionStart = buf.selectionEnd = start + item.ch.length;
    }
    const qEl = document.getElementById('ime-query');
    if (qEl && /^\d+$/.test(qEl.value.trim())) {
      qEl.value = '';
      runImeSearch();
    }
  }

  function handleImeKeydown(e) {
    if (e.key === '[') {
      e.preventDefault();
      STATE.imePage = Math.max(0, STATE.imePage - 1);
      renderImeCandidates();
      return;
    }
    if (e.key === ']') {
      e.preventDefault();
      STATE.imePage += 1;
      renderImeCandidates();
      return;
    }
    const q = (e.target.value || '').trim();
    if (/^\d{1,6}$/.test(q)) {
      const idx = ['a', 'b', 'c', 'd', 'e'].indexOf(e.key.toLowerCase());
      if (idx >= 0) {
        e.preventDefault();
        imePick(idx);
      }
    }
  }

  /* -------------------- 3. Tangut Font Converter V1.5 -------------------- */
  let convReady = false;
  async function initConverter(presetText) {
    const statusEl = document.getElementById('conv-status');
    const inEl = document.getElementById('conv-input');
    if (presetText !== undefined && inEl) inEl.value = presetText;

    if (!convReady) {
      if (statusEl) statusEl.textContent = t('正在載入 V1.5 跨編碼對照表…', 'Loading V1.5 cross-encoding tables…');
      await loadFontMaps();
      convReady = true;
      if (statusEl) {
        statusEl.textContent = t(
          '就緒：支援景永時 (JYS/XXZT)、台灣 tangut、台灣新明細黑 (XMXH)、李範文 L08 與 Unicode 無損互轉',
          'Ready: Lossless conversion across JYS (XXZT), TW tangut, XMXH PUA, Li Fanwen L08 & Unicode Tangut'
        );
      }
    }
    runConvert();
  }

  function convertToUnicode(text, src, fm) {
    let converted = 0;
    if (src === 'unicode') return { text, converted: 0 };
    if (src === 'l08') {
      const out = text.replace(/(?:L08[-:]?|L)?(\d{4})/gi, (m, num) => {
        const key1 = 'L08-' + num;
        const hit = fm.lidToUni[key1] || fm.lidToUni[num];
        if (hit) {
          converted++;
          return hit;
        }
        return m;
      });
      return { text: out, converted };
    }
    const table =
      src === 'jys' ? fm.jysToUni : src === 'tw' ? fm.twTangutToUni : src === 'xmxh' ? fm.twXmxhToUni : null;
    if (!table) return { text, converted: 0 };
    let out = '';
    for (const ch of Array.from(text)) {
      if (table[ch]) {
        out += table[ch];
        converted++;
      } else {
        out += ch;
      }
    }
    return { text: out, converted };
  }

  function convertFromUnicode(text, dst, fm) {
    let converted = 0;
    if (dst === 'unicode') return { text, converted: 0 };
    const table =
      dst === 'jys'
        ? fm.uniToJys
        : dst === 'tw'
          ? fm.uniToTwTangut
          : dst === 'xmxh'
            ? fm.uniToTwXmxh
            : dst === 'l08'
              ? fm.uniToLid
              : null;
    if (!table) return { text, converted: 0 };
    let out = '';
    for (const ch of Array.from(text)) {
      if (table[ch]) {
        out += dst === 'l08' ? table[ch] + ' ' : table[ch];
        converted++;
      } else {
        out += ch;
      }
    }
    return { text: dst === 'l08' ? out.trim() : out, converted };
  }

  function runConvert() {
    if (!convReady) return;
    const inEl = document.getElementById('conv-input');
    const outEl = document.getElementById('conv-output');
    const srcEl = document.getElementById('conv-src');
    const dstEl = document.getElementById('conv-dst');
    const statEl = document.getElementById('conv-count');
    if (!inEl || !outEl || !srcEl || !dstEl) return;

    const fm = STATE.cache.fontMaps;
    const src = srcEl.value;
    const dst = dstEl.value;
    const raw = inEl.value;

    const step1 = convertToUnicode(raw, src, fm);
    const step2 = convertFromUnicode(step1.text, dst, fm);
    outEl.value = step2.text;
    const cnt = Math.max(step1.converted, step2.converted);
    if (statEl) {
      statEl.textContent = t(`已轉換 ${cnt} 字`, `${cnt} characters converted`);
    }
  }

  /* -------------------- 4. Juyongguan Corpus & Parallel Browser -------------------- */
  let corpusReady = false;
  async function initCorpus(presetQuery) {
    const statusEl = document.getElementById('corpus-status');
    const qEl = document.getElementById('corpus-input');
    if (presetQuery !== undefined && qEl) qEl.value = presetQuery;

    if (!corpusReady) {
      if (statusEl) statusEl.textContent = t('正在載入居庸關黃金語料庫…', 'Loading Juyongguan starter corpus…');
      await loadCorpus();
      corpusReady = true;
      if (statusEl) {
        statusEl.textContent = t(
          '已載入：《居庸關雲台東壁〈造塔功德記〉》177 條人工審定萊比錫語料 · 264 條夏藏漢回鶻四語勘同',
          'Loaded: Juyongguan Cloud Platform East-Wall Inscription · 177 verified Leipzig clauses · 264 4-language parallel units'
        );
      }
    }
    renderCorpus();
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

  const GLOSS_STORE = new Map();

  function renderGlossCard(g) {
    GLOSS_STORE.set(g.n, g);
    const parallels = (g.p || [])
      .map((p) => `<span class="par-chip"><strong>${esc(p[1] || p[0])}</strong> ${esc(p[2])}</span>`)
      .join('');
    const toks = (g.t || [])
      .map(
        (tk) => `
        <div class="gloss-tok">
          <button type="button" class="tok-btn txg" title="${esc(t('點擊查詞', 'Look up in Lexicon'))}" onclick="window.VyutpattiWeb.lookup('${esc(tk[0])}')">${esc(tk[0])}</button>
          <span class="t-phon ipa">${esc(tk[1])}</span>
          <span class="t-gl">${esc(tk[2])}</span>
        </div>`
      )
      .join('');
    return `
      <div class="glass-box corpus-card">
        <div class="gloss-header">
          <span><strong>#${esc(g.n)}</strong> · <span class="txg" style="color:var(--text-primary);font-size:15px;">${esc(g.ex)}</span></span>
          <span class="export-btns">
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${esc(g.n)}','obsidian',this)">Obsidian</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${esc(g.n)}','latex',this)">LaTeX</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiWeb.exportGloss('${esc(g.n)}','typst',this)">Typst</button>
          </span>
        </div>
        <div class="gloss-row">${toks}</div>
        <div class="gloss-ft">
          <span>${esc(g.ft)}</span>
          ${parallels ? `<span class="par-row">${parallels}</span>` : ''}
        </div>
      </div>`;
  }

  function renderCorpus() {
    if (!corpusReady) return;
    const outEl = document.getElementById('corpus-results');
    const qEl = document.getElementById('corpus-input');
    const parControls = document.getElementById('parallel-controls');
    if (!outEl) return;

    const q = foldZh((qEl ? qEl.value : '').trim());
    const data = STATE.cache.corpus;

    if (parControls) {
      parControls.style.display = STATE.corpusTab === 'parallel' ? 'flex' : 'none';
    }

    if (STATE.corpusTab === 'gloss') {
      const items = data.gloss.filter((g) => {
        if (!q) return true;
        if (foldZh(g.ex).includes(q) || foldZh(g.ft).includes(q)) return true;
        if (g.t.some((tk) => tk[0].includes(q) || normPhon(tk[1]).includes(normPhon(q)) || foldZh(tk[2]).includes(q))) return true;
        return (g.p || []).some((p) => foldZh(p[2] || '').includes(q));
      });
      if (!items.length) {
        outEl.innerHTML = `<div class="empty-state">${esc(t('無符合語料句', 'No matching clauses'))}</div>`;
        return;
      }
      outEl.innerHTML =
        `<div class="res-section-title">${esc(t('符合語料句', 'Matching Clauses'))} <span class="count-pill">${items.length} / ${data.gloss.length}</span></div>` +
        `<div class="corpus-list">${items.slice(0, 40).map(renderGlossCard).join('')}</div>` +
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
        `<div class="res-section-title">${esc(t('平行勘同單元', 'Parallel Witness Units'))} <span class="count-pill">${units.length} / ${data.parallel.length}</span></div>` +
        `<div class="corpus-list">${rows}</div>`;
    }
  }

  /* -------------------- 5. Extant Tangut & Khara-Khoto Catalog 2024 (Exact TangutCatalogView UI) -------------------- */
  let catalogReady = false;

  function renderCatalogPills() {
    const box = document.getElementById('cat-pills');
    if (!box || !catalogReady) return;
    const cat = STATE.cache.catalog;
    const counts = cat.colCounts;
    let html = `<button type="button" class="cat-pill ${STATE.catalogCol === -1 ? 'is-active' : ''}" onclick="window.VyutpattiWeb.setCatalogCol(-1)">${esc(t('全部 ' + cat.collections.length + ' 種書目', 'All ' + cat.collections.length + ' Collections'))} (${cat.items.length.toLocaleString()})</button>`;
    cat.collections.forEach((col, idx) => {
      const shortName = col
        .replace(/總目録$/, '')
        .replace(/^Tibetan Texts from Khara-khoto in The Stein Collection of the British Library\s*/, '');
      html += `<button type="button" class="cat-pill ${STATE.catalogCol === idx ? 'is-active' : ''}" title="${esc(col)}" onclick="window.VyutpattiWeb.setCatalogCol(${idx})">${esc(shortName)} (${(counts[idx] || 0).toLocaleString()})</button>`;
    });
    box.innerHTML = html;
  }

  async function initCatalog(presetQuery) {
    const statusEl = document.getElementById('cat-status');
    const qEl = document.getElementById('cat-input');
    if (presetQuery !== undefined && qEl) qEl.value = presetQuery;

    if (!catalogReady) {
      if (statusEl) statusEl.textContent = t('檢索《存世西夏及黑水城文獻總目録》…', 'Loading General Catalog of Extant Tangut & Khara-Khoto Manuscripts…');
      try {
        const cat = await loadCatalog();
        const colCounts = new Array(cat.collections.length).fill(0);
        for (const it of cat.items) colCounts[it.ci] = (colCounts[it.ci] || 0) + 1;
        cat.colCounts = colCounts;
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

    const colFilter = STATE.catalogCol;
    const qNorm = normCatalog(rawQ);
    const qTight = normCallTight(rawQ);
    const terms = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

    const exact = [];
    const prefix = [];
    const rest = [];

    for (const item of cat.items) {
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
        `顯示 ${shown.length} / ${all.length.toLocaleString()} 條文獻目錄紀錄（點擊右側按鈕可一鍵複製帶出處頁碼的引文）`,
        `Showing ${shown.length} / ${all.length.toLocaleString()} catalog entries (click Copy Citation on the right)`
      );
    }

    const rows = shown
      .map((item) => {
        const col = cat.collections[item.ci] || '';
        const sec = cat.sections[item.si] || '';
        const cit = item.call
          ? `${item.call} ${item.title}（${col}${item.vpg ? ', p. ' + item.vpg : ''}；《存世西夏及黑水城文獻總目録》2024版 p. ${item.cpg}）`
          : `${item.title}（${col}；《總目録》2024版 p. ${item.cpg}）`;
        return `
          <div class="cat-entry-card">
            <div style="min-width:0;flex:1;">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:5px;">
                ${item.call ? `<span class="cat-call-pill">${esc(item.call)}</span>` : ''}
                <span style="font-size:13.5px;font-weight:500;color:var(--text-primary);">${esc(item.title || '（無題）')}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;font-size:11px;color:var(--text-muted);">
                <span style="color:var(--text-secondary);">${esc(col)}</span>
                ${sec ? `<span style="opacity:0.4;">·</span><span>${esc(sec)}</span>` : ''}
                ${item.vpg ? `<span style="opacity:0.4;">·</span><span style="font-family:ui-monospace,SFMono-Regular,monospace;">${esc(t('原冊頁碼', 'Vol. p.'))} ${esc(item.vpg)}</span>` : ''}
                ${item.cpg ? `<span style="opacity:0.4;">·</span><span style="font-family:ui-monospace,SFMono-Regular,monospace;">${esc(t('總目録', 'Cat.'))} p.${esc(item.cpg)}</span>` : ''}
              </div>
            </div>
            <button type="button" class="mini-act" style="padding:4px 10px;font-size:11px;flex-shrink:0;" onclick="window.VyutpattiWeb.copy('${esc(cit)}', this)">${esc(t('複製引著', 'Copy Citation'))}</button>
          </div>`;
      })
      .join('');

    const moreBtn =
      all.length > shown.length
        ? `<div style="text-align:center;margin-top:16px;"><button type="button" class="btn-glass" onclick="window.VyutpattiWeb.moreCatalog()">${esc(t('載入更多目錄（尚餘 ' + (all.length - shown.length).toLocaleString() + ' 條）', 'Load more (' + (all.length - shown.length).toLocaleString() + ' remaining)'))}</button></div>`
        : '';

    outEl.innerHTML = `<div class="word-list">${rows}</div>${moreBtn}`;
  }

  /* -------------------- Public API & Hash Boot -------------------- */
  window.VyutpattiWeb = {
    show: showView,
    lookup: function (q) {
      STATE.lexMode = 'general';
      ['general', 'radical', 'similar', 'chinese'].forEach((m) => {
        document.getElementById('lmode-' + m)?.classList.toggle('is-active', m === 'general');
      });
      showView('lexicon', { q: q });
    },
    setLexMode: function (mode) {
      STATE.lexMode = mode;
      ['general', 'radical', 'similar', 'chinese'].forEach((m) => {
        document.getElementById('lmode-' + m)?.classList.toggle('is-active', m === mode);
      });
      runLexiconSearch();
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
    miniImePick: miniImePick,
    miniImeKeydown: function (e) {
      const q = (e.target.value || '').trim();
      if (/^\d{1,6}$/.test(q)) {
        const idx = ['a', 'b', 'c', 'd', 'e'].indexOf(e.key.toLowerCase());
        if (idx >= 0) {
          e.preventDefault();
          miniImePick(idx);
        }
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
        el.value = (el.value || '').slice(0, -1);
        runLexiconSearch();
      }
    },
    findSimilar: function (ch) {
      STATE.lexMode = 'similar';
      ['general', 'radical', 'similar', 'chinese'].forEach((m) => {
        document.getElementById('lmode-' + m)?.classList.toggle('is-active', m === 'similar');
      });
      const el = document.getElementById('lex-input');
      if (el) el.value = ch;
      runLexiconSearch();
    },
    runLexicon: runLexiconSearch,
    runIme: runImeSearch,
    imePick: imePick,
    imePage: function (delta) {
      STATE.imePage += delta;
      renderImeCandidates();
    },
    imeKeydown: handleImeKeydown,
    imeCopy: function (btn) {
      const buf = document.getElementById('ime-buffer');
      if (buf && buf.value) copyText(buf.value, btn);
    },
    imeToLexicon: function () {
      const buf = document.getElementById('ime-buffer');
      showView('lexicon', { q: buf ? buf.value.trim() : '' });
    },
    imeToConverter: function () {
      const buf = document.getElementById('ime-buffer');
      const srcEl = document.getElementById('conv-src');
      const dstEl = document.getElementById('conv-dst');
      if (srcEl) srcEl.value = 'unicode';
      if (dstEl) dstEl.value = 'jys';
      showView('converter', { text: buf ? buf.value : '' });
    },
    imeClear: function () {
      const buf = document.getElementById('ime-buffer');
      if (buf) buf.value = '';
    },
    runConvert: runConvert,
    swapConvert: function () {
      const srcEl = document.getElementById('conv-src');
      const dstEl = document.getElementById('conv-dst');
      const inEl = document.getElementById('conv-input');
      const outEl = document.getElementById('conv-output');
      if (!srcEl || !dstEl) return;
      const tmp = srcEl.value;
      srcEl.value = dstEl.value;
      dstEl.value = tmp;
      if (inEl && outEl && outEl.value) inEl.value = outEl.value;
      runConvert();
    },
    convSample: function () {
      const srcEl = document.getElementById('conv-src');
      const dstEl = document.getElementById('conv-dst');
      const inEl = document.getElementById('conv-input');
      if (srcEl) srcEl.value = 'l08';
      if (dstEl) dstEl.value = 'unicode';
      if (inEl) inEl.value = 'L08-0001 L08-0002 L08-0003';
      runConvert();
    },
    convCopy: function (btn) {
      const outEl = document.getElementById('conv-output');
      if (outEl && outEl.value) copyText(outEl.value, btn);
    },
    convToLexicon: function () {
      const outEl = document.getElementById('conv-output');
      showView('lexicon', { q: outEl ? outEl.value.trim() : '' });
    },
    setCorpusTab: function (tab) {
      STATE.corpusTab = tab;
      document.getElementById('ctab-gloss')?.classList.toggle('is-active', tab === 'gloss');
      document.getElementById('ctab-parallel')?.classList.toggle('is-active', tab === 'parallel');
      renderCorpus();
    },
    toggleParallelLang: function (lang, btn) {
      STATE.parallelLangs[lang] = !STATE.parallelLangs[lang];
      if (btn) btn.classList.toggle('is-active', STATE.parallelLangs[lang]);
      renderCorpus();
    },
    runCorpus: renderCorpus,
    exportGloss: function (num, fmt, btn) {
      const g = GLOSS_STORE.get(num);
      if (!g) return;
      const out = fmt === 'latex' ? formatLatex(g) : fmt === 'typst' ? formatTypst(g) : formatObsidian(g);
      copyText(out, btn);
    },
    searchCatalog: function (q) {
      showView('catalog', { q: q });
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
    onLangChanged: function () {
      if (STATE.view === 'lexicon' && lexReady) runLexiconSearch();
      if (STATE.view === 'ime' && imeReady) renderImeCandidates();
      if (STATE.view === 'converter' && convReady) runConvert();
      if (STATE.view === 'corpus' && corpusReady) renderCorpus();
      if (STATE.view === 'catalog' && catalogReady) {
        renderCatalogPills();
        runCatalogSearch(true);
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
    if (['lexicon', 'ime', 'converter', 'corpus', 'catalog'].includes(view)) {
      showView(view, { q: q, skipHash: true });
    }
  }

  window.addEventListener('hashchange', routeFromHash);
  window.addEventListener('DOMContentLoaded', routeFromHash);
})();
