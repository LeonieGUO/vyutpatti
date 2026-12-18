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
    view: 'home', // 'home' | 'lexicon' | 'ime' | 'converter' | 'corpus'
    corpusTab: 'gloss', // 'gloss' | 'parallel'
    imePage: 0,
    imeCandidates: [],
    parallelLangs: { tangut: true, tibetan: true, chinese: true, uyghur: true },
    cache: {
      chars: null,
      charMap: null,
      words: null,
      fontMaps: null,
      corpus: null,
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

  /* -------------------- View Router -------------------- */
  function showView(view, opts) {
    const valid = ['home', 'lexicon', 'ime', 'converter', 'corpus'];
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

  function runLexiconSearch() {
    if (!lexReady) return;
    const inputEl = document.getElementById('lex-input');
    const outEl = document.getElementById('lex-results');
    if (!inputEl || !outEl) return;

    const rawQ = inputEl.value.trim();
    if (!rawQ) {
      outEl.innerHTML = renderLexiconEmpty();
      return;
    }

    const chars = STATE.cache.chars;
    const charMap = STATE.cache.charMap;
    const words = STATE.cache.words;
    const corpus = STATE.cache.corpus;

    const tangutChars = extractTangutChars(rawQ);
    const qLow = foldZh(rawQ);
    const qPhon = normPhon(rawQ);
    const digitsOnly = /^\d{1,6}$/.test(rawQ);
    const lfwMatch = rawQ.match(/^(?:l08[-:]?|lfw[-:]?)?(\d{4})$/i);

    const matchedChars = [];
    const matchedWords = [];
    const matchedKwic = [];

    if (tangutChars.length > 0) {
      // Exact Tangut compound(s) first
      const qNoSpace = rawQ.replace(/\s+/g, '');
      for (const w of words) {
        if (w.w === qNoSpace) matchedWords.unshift(w);
        else if (w.w.includes(qNoSpace)) matchedWords.push(w);
      }
      // Single character breakdown
      for (const ch of tangutChars) {
        const c = charMap.get(ch);
        if (c) matchedChars.push(c);
      }
      // If single char and few compounds, also find compounds containing it
      if (matchedWords.length < 30 && tangutChars.length === 1) {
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
      // KWIC in Juyongguan corpus
      if (corpus && corpus.gloss) {
        for (const g of corpus.gloss) {
          if (g.ex.includes(qNoSpace) || tangutChars.some((ch) => g.ex.includes(ch))) {
            matchedKwic.push(g);
            if (matchedKwic.length >= 12) break;
          }
        }
      }
    } else if (lfwMatch || digitsOnly) {
      const code = lfwMatch ? lfwMatch[1] : rawQ;
      for (const c of chars) {
        if (c.lfw === code || c.four === rawQ) matchedChars.unshift(c);
        else if (c.four.startsWith(rawQ) || c.lfw.startsWith(code)) matchedChars.push(c);
        if (matchedChars.length >= 60) break;
      }
    } else {
      // Semantic (CN/EN) + Fuzzy Phonetic (GX2024.11 / GHC)
      const isAscii = /^[\x00-\x7F]+$/.test(rawQ);
      for (const c of chars) {
        const hitExact =
          (c.cnLow && c.cnLow === qLow) ||
          (c.enLow && c.enLow === qLow) ||
          (qPhon && (c.gxNorm === qPhon || c.ghcNorm === qPhon));
        const hitSub =
          (c.cnLow && c.cnLow.includes(qLow)) ||
          (c.enLow && c.enLow.includes(qLow)) ||
          (isAscii && qPhon.length >= 2 && (c.gxNorm.startsWith(qPhon) || c.ghcNorm.startsWith(qPhon)));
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
          (w.cnLow && w.cnLow.includes(qLow)) ||
          (w.enLow && w.enLow.includes(qLow)) ||
          (isAscii && qPhon.length >= 3 && (w.gxNorm.includes(qPhon) || w.ghcNorm.includes(qPhon)));
        if (hitExact) matchedWords.unshift(w);
        else if (hitSub) matchedWords.push(w);
        if (matchedWords.length >= 45) break;
      }
    }

    if (!matchedChars.length && !matchedWords.length && !matchedKwic.length) {
      outEl.innerHTML =
        '<div class="empty-state">' +
        esc(t('未找到符合「' + rawQ + '」的詞條，請嘗試切換西夏字、四角號碼、李範文編號或模糊擬音。', 'No matching entries for "' + rawQ + '". Try Tangut Unicode, Four-Corner code, LFW ID, phonetic reading, or English/Chinese gloss.')) +
        '</div>';
      return;
    }

    let html = '';

    // 1. Single Character Cards
    if (matchedChars.length) {
      html += `<div class="res-section-title">${esc(t('單字條目', 'Characters'))} <span class="count-pill">${matchedChars.length}${matchedChars.length >= 60 ? '+' : ''}</span></div>`;
      html += '<div class="char-grid">';
      for (const c of matchedChars.slice(0, 48)) {
        const cp = codePointHex(c.ch);
        html += `
          <div class="char-card">
            <div class="char-card-top">
              <button type="button" class="char-glyph txg" title="${esc(t('點擊複製西夏字', 'Click to copy glyph'))}" onclick="window.VyutpattiWeb.copy('${esc(c.ch)}', this)">${esc(c.ch)}</button>
              <div class="char-meta">
                <div class="char-phon">
                  <span class="ipa" style="color:var(--accent)">${esc(c.gx || '—')}</span>
                  ${c.ghc ? `<span class="ipa" style="color:var(--text-muted);font-size:12px;">GHC ${esc(c.ghc)}</span>` : ''}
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
              <button type="button" class="mini-act" onclick="window.VyutpattiWeb.lookup('${esc(c.ch)}')">${esc(t('查複音詞與例句', 'Compounds & KWIC'))}</button>
              <button type="button" class="mini-act" onclick="window.VyutpattiWeb.copy('${esc(c.ch)}', this)">${esc(t('複製字形', 'Copy'))}</button>
            </div>
          </div>`;
      }
      html += '</div>';
    }

    // 2. Multi-character Compounds
    if (matchedWords.length) {
      html += `<div class="res-section-title" style="margin-top:26px;">${esc(t('複音詞條（18,043 詞庫）', 'Tangut Compounds (18,043 Lexicon)'))} <span class="count-pill">${matchedWords.length}${matchedWords.length >= 45 ? '+' : ''}</span></div>`;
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

    // 3. Juyongguan Corpus KWIC
    if (matchedKwic.length) {
      html += `<div class="res-section-title" style="margin-top:26px;">${esc(t('《居庸關》黃金萊比錫語料例句（KWIC）', 'Verified Juyongguan Leipzig Examples (KWIC)'))} <span class="count-pill">${matchedKwic.length}</span></div>`;
      html += '<div class="corpus-list">';
      for (const g of matchedKwic) {
        html += renderGlossCard(g);
      }
      html += '</div>';
    }

    outEl.innerHTML = html;
  }

  function renderLexiconEmpty() {
    const samples = ['𘄴𗑾', '𗰜𗷣', '𗹫𗣀', '口訣', 'Buddha', '101000', '0001', 'nga'];
    return `
      <div class="empty-state">
        <p style="margin:0 0 12px;color:var(--text-secondary);">
          ${esc(t('支援直接輸入西夏字、四角號碼、李範文《夏漢字典》編號、龔勳 GX2024.11／龔煌城 GHC 模糊擬音或中英文釋義：', 'Search by Tangut Unicode, Four-Corner code, Li Fanwen ID, fuzzy GX2024.11/GHC phonetic reading, or Chinese/English meaning:'))}
        </p>
        <div class="chip-row">
          ${samples.map((s) => `<button type="button" class="chip-btn ${extractTangutChars(s).length ? 'txg' : ''}" onclick="window.VyutpattiWeb.lookup('${esc(s)}')">${esc(s)}</button>`).join('')}
        </div>
      </div>`;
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

  /* -------------------- Public API & Hash Boot -------------------- */
  window.VyutpattiWeb = {
    show: showView,
    lookup: function (q) {
      showView('lexicon', { q: q });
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
    copy: copyText,
    onLangChanged: function () {
      if (STATE.view === 'lexicon' && lexReady) runLexiconSearch();
      if (STATE.view === 'ime' && imeReady) renderImeCandidates();
      if (STATE.view === 'converter' && convReady) runConvert();
      if (STATE.view === 'corpus' && corpusReady) renderCorpus();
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
    if (['lexicon', 'ime', 'converter', 'corpus'].includes(view)) {
      showView(view, { q: q, skipHash: true });
    }
  }

  window.addEventListener('hashchange', routeFromHash);
  window.addEventListener('DOMContentLoaded', routeFromHash);
})();
