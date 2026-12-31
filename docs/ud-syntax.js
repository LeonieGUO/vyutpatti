/* ============================================================================
 * Vyutpatti Online — Universal Dependencies Syntax & Dependency Tree Workbench
 * 1:1 browser port of SyntaxWorkbenchView.tsx, DependencyTreeSvg.tsx &
 * server/src/udSyntaxService.ts:
 *   - 4 full tabs: Grew-match Search | Subcorpus Compare | Dependency Tree | Cross-Linguistic
 *   - 7 builtin treebanks/subcorpora (Tangut MiCA / Lotus / Avatamsaka, Classical Chinese
 *     Kyoto, Modern Chinese GSD, Sanskrit UFAL, Pali Canon) + custom .conllu upload
 *   - Full Grew-match pattern/without/edge/order/regex subgraph matcher
 *   - 8-dimensional Word-Order Profile, MDD, Head-Final, Non-Projectivity, Case & Verb Frames
 *   - Publication-grade interactive SVG, 2x PNG, LaTeX tikz-dependency & CoNLL-U export
 * ============================================================================ */
(function () {
  'use strict';

  const TREEBANK_DEFS = [
    {
      id: 'txg_mica',
      file: './webdata/ud/txg_mica.conllu.gz',
      name: '西夏語 UD_Tangut-MiCA（全集）',
      nameEn: 'Tangut UD_Tangut-MiCA (Full)',
      shortName: '西夏語 (MiCA)',
      shortEn: 'Tangut (MiCA)',
      language: 'Tangut',
      languageCode: 'txg',
      family: 'Sino-Tibetan / Tangut',
      description: '收錄《法華經》第二十五品〈普門品〉（84 句）與《華嚴經》卷七十七（419 句）共 503 句完整 UD 依存樹。',
      source: 'builtin',
      expectedCount: 503,
    },
    {
      id: 'txg_lotus',
      parentId: 'txg_mica',
      subcorpusKey: 'lotus_sutra',
      name: '西夏《法華經》第二十五品〈普門品〉',
      nameEn: 'Tangut Lotus Sūtra Ch. 25',
      shortName: '西夏《法華經》',
      shortEn: 'Tangut Lotus',
      language: 'Tangut',
      languageCode: 'txg',
      family: 'Sino-Tibetan / Tangut',
      description: '據陳炳應（1985）圖解本寫本轉錄，整合 Tak Wai Wong UD 標註（lotus_sutra_*）。',
      source: 'subcorpus',
      expectedCount: 84,
    },
    {
      id: 'txg_avatamsaka',
      parentId: 'txg_mica',
      subcorpusKey: 'avatamsaka_sutra',
      name: '西夏《華嚴經》卷七十七',
      nameEn: 'Tangut Avataṃsaka Sūtra Fasc. 77',
      shortName: '西夏《華嚴經》',
      shortEn: 'Tangut Avataṃsaka',
      language: 'Tangut',
      languageCode: 'txg',
      family: 'Sino-Tibetan / Tangut',
      description: '據荒川慎太郎（2011）普林斯頓大學藏寫本轉錄（avatamsaka_sutra_*）。',
      source: 'subcorpus',
      expectedCount: 419,
    },
    {
      id: 'lzh_kyoto',
      file: './webdata/ud/lzh_kyoto.conllu.gz',
      name: '古漢語 UD_Classical_Chinese-Kyoto',
      nameEn: 'Classical Chinese UD_Kyoto',
      shortName: '古漢語 (Kyoto)',
      shortEn: 'Classical Zh (Kyoto)',
      language: 'Classical Chinese',
      languageCode: 'lzh',
      family: 'Sino-Tibetan / Sinitic',
      description: '京都大學古漢語 Universal Dependencies 樹庫（測試集），適合與西夏譯經對照漢藏語序差異。',
      source: 'builtin',
      expectedCount: 5528,
    },
    {
      id: 'zh_gsd',
      file: './webdata/ud/zh_gsd.conllu.gz',
      name: '現代漢語 UD_Chinese-GSD',
      nameEn: 'Modern Chinese UD_GSD',
      shortName: '現代漢語 (GSD)',
      shortEn: 'Modern Zh (GSD)',
      language: 'Modern Chinese',
      languageCode: 'zh',
      family: 'Sino-Tibetan / Sinitic',
      description: '現代標準漢語 UD 樹庫（SVO 參照基準）。',
      source: 'builtin',
      expectedCount: 500,
    },
    {
      id: 'sa_ufal',
      file: './webdata/ud/sa_ufal.conllu.gz',
      name: '梵語 UD_Sanskrit-UFAL',
      nameEn: 'Sanskrit UD_UFAL',
      shortName: '梵語 (UFAL)',
      shortEn: 'Sanskrit (UFAL)',
      language: 'Sanskrit',
      languageCode: 'sa',
      family: 'Indo-European / Indo-Aryan',
      description: '古典梵語 UD 樹庫，提供印度佛教原典 SOV 與格變系統跨語言參照。',
      source: 'builtin',
      expectedCount: 230,
    },
    {
      id: 'pi_palicanon',
      file: './webdata/ud/pi_palicanon.conllu.gz',
      name: '巴利語 UD_Pali-PaliCanon',
      nameEn: 'Pāli UD_PaliCanon',
      shortName: '巴利語 (PaliCanon)',
      shortEn: 'Pāli (PaliCanon)',
      language: 'Pāli',
      languageCode: 'pi',
      family: 'Indo-European / Indo-Aryan',
      description: '巴利三藏 UD 樹庫，便於佛教經典跨語系句法對照。',
      source: 'builtin',
      expectedCount: 225,
    },
  ];

  const GREW_PRESETS = [
    {
      labelZh: 'OV 動詞論元 (obj)',
      labelEn: 'OV Object (obj)',
      desc: '搜尋所有動詞與直接賓語依存關係，統計賓前／賓後比例',
      query: 'pattern { H [upos=VERB]; D [upos=NOUN|PRON]; H -[obj]-> D }',
    },
    {
      labelZh: '後置格標記 (N-ADP)',
      labelEn: 'Postposition (N-ADP)',
      desc: '搜尋名詞／代詞所附帶的格助詞與後置詞 (case)',
      query: 'pattern { N [upos=NOUN|PRON]; P [upos=ADP]; N -[case]-> P }',
    },
    {
      labelZh: '形容詞修飾語序 (amod)',
      labelEn: 'Adj-N Order (amod)',
      desc: '檢索名詞與形容詞定語的前置／後置語序分布',
      query: 'pattern { N [upos=NOUN]; A [upos=ADJ]; N -[amod]-> A }',
    },
    {
      labelZh: '領屬修飾 (nmod)',
      labelEn: 'Genitive (nmod)',
      desc: '檢索名詞領屬與限定修飾結構 (nmod)',
      query: 'pattern { H [upos=NOUN]; M [upos=NOUN|PRON]; H -[nmod]-> M }',
    },
    {
      labelZh: '斜格論元 + 格標記',
      labelEn: 'Oblique + Case',
      desc: '動詞支配斜格論元 (obl) 且該論元帶有格標記 (case)',
      query: 'pattern { V [upos=VERB]; O [upos=NOUN|PRON]; C [upos=ADP]; V -[obl]-> O; O -[case]-> C }',
    },
    {
      labelZh: '副詞從句 (advcl)',
      labelEn: 'Adv Clause (advcl)',
      desc: '檢索主句動詞與副詞性連帶從句結構',
      query: 'pattern { V [upos=VERB]; S [upos=VERB]; V -[advcl]-> S }',
    },
    {
      labelZh: '關係子句 (acl)',
      labelEn: 'Rel Clause (acl)',
      desc: '檢索修飾名詞的動詞性關係子句 (acl)',
      query: 'pattern { N [upos=NOUN]; V [upos=VERB]; N -[acl]-> V }',
    },
    {
      labelZh: '指示詞語序 (det)',
      labelEn: 'Determiner (det)',
      desc: '檢索指示代詞／限定詞修飾名詞之語序',
      query: 'pattern { N [upos=NOUN]; D [upos=DET]; N -[det]-> D }',
    },
  ];

  const UPOS_OPTIONS = ['VERB', 'NOUN', 'PROPN', 'ADJ', 'ADP', 'ADV', 'PRON', 'DET', 'AUX', 'PART', 'NUM', 'CCONJ', 'SCONJ'];
  const DEPREL_OPTIONS = ['nsubj', 'obj', 'iobj', 'obl', 'case', 'amod', 'nmod', 'det', 'advcl', 'acl', 'ccomp', 'xcomp', 'aux', 'mark', 'advmod', 'compound', 'conj', 'vocative'];

  const UPOS_COLORS = {
    VERB: { dark: '#f59e0b', light: '#b45309' },
    NOUN: { dark: '#60a5fa', light: '#1d4ed8' },
    PROPN: { dark: '#38bdf8', light: '#0369a1' },
    ADJ: { dark: '#c084fc', light: '#7e22ce' },
    ADP: { dark: '#34d399', light: '#047857' },
    ADV: { dark: '#f472b6', light: '#be185d' },
    PRON: { dark: '#2dd4bf', light: '#0f766e' },
    DET: { dark: '#a78bfa', light: '#6d28d9' },
    AUX: { dark: '#fb923c', light: '#c2410c' },
    PART: { dark: '#facc15', light: '#a16207' },
    NUM: { dark: '#818cf8', light: '#4338ca' },
    CCONJ: { dark: '#fb7185', light: '#be123c' },
    SCONJ: { dark: '#fb7185', light: '#be123c' },
    PUNCT: { dark: '#71717a', light: '#71717a' },
  };

  const CACHE_SENTENCES = new Map();
  const CACHE_STATS = new Map();
  const CUSTOM_DEFS = [];

  const STATE = {
    initialized: false,
    tab: 'search', // 'search' | 'compare' | 'tree' | 'cross'
    selectedTb: 'txg_mica',
    grewQuery: GREW_PRESETS[0].query,
    headUpos: '',
    deprel: '',
    depUpos: '',
    orderFilter: 'any',
    keyword: '',
    searching: false,
    searchError: '',
    searchResult: null,
    // Compare tab
    compareA: 'txg_lotus',
    compareB: 'txg_avatamsaka',
    comparing: false,
    compareData: null,
    // Tree tab
    treePool: [],
    treeIdx: 0,
    activeSentence: null,
    activeHighlights: {},
    paperMode: false,
    showTranslit: true,
    showGloss: true,
    showPunctArcs: false,
    selectedTokenId: null,
    showRawConllu: false,
    uploadOpen: false,
    uploadName: '',
    uploadLang: '',
    uploadFamily: '',
    uploadText: '',
    uploadFeedback: '',
    // Cross-linguistic tab
    crossLoading: false,
    crossProgress: '',
    crossData: null,
  };

  function isEn() {
    return document.documentElement.getAttribute('data-lang') === 'en';
  }
  function t(zh, en) {
    return isEn() ? en : zh;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function hasTangut(s) {
    return /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(String(s || ''));
  }

  function allTreebankDefs() {
    return TREEBANK_DEFS.concat(CUSTOM_DEFS);
  }
  function findDef(id) {
    return allTreebankDefs().find((d) => d.id === id) || TREEBANK_DEFS[0];
  }
  function defDotColor(def) {
    if (def.languageCode === 'txg') return '#34d399';
    if (def.languageCode === 'lzh' || def.languageCode === 'zh') return '#60a5fa';
    if (def.source === 'custom') return '#f472b6';
    return '#f59e0b';
  }
  function defSentenceCount(def) {
    const cached = CACHE_SENTENCES.get(def.id);
    return cached ? cached.length : def.expectedCount;
  }

  /* ==================== CoNLL-U Loader & Parser ==================== */

  function parseKvField(raw) {
    const out = {};
    if (!raw || raw === '_') return out;
    const parts = raw.split('|');
    for (let i = 0; i < parts.length; i++) {
      const eq = parts[i].indexOf('=');
      if (eq > 0) out[parts[i].slice(0, eq).trim()] = parts[i].slice(eq + 1).trim();
    }
    return out;
  }

  function inferTangutSubcorpus(sentId) {
    if (/^lotus_sutra/i.test(sentId)) return 'lotus_sutra';
    if (/^avatamsaka_sutra/i.test(sentId)) return 'avatamsaka_sutra';
    return undefined;
  }

  function parseConllu(content, treebankId) {
    const sentences = [];
    const blocks = String(content || '').replace(/\r\n/g, '\n').split(/\n\n+/);
    let autoIdx = 0;
    for (let bi = 0; bi < blocks.length; bi++) {
      const trimmed = blocks[bi].trim();
      if (!trimmed) continue;
      const lines = trimmed.split('\n');
      let sentId = '';
      let text = '';
      let textLzh;
      let textEn;
      let textZh;
      const tokens = [];

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        if (!line.trim()) continue;
        if (line.startsWith('#')) {
          const m = line.match(/^#\s*([a-zA-Z0-9_.-]+)\s*=\s*(.*)$/);
          if (m) {
            const k = m[1].toLowerCase();
            const v = m[2].trim();
            if (k === 'sent_id') sentId = v;
            else if (k === 'text') text = v;
            else if (k === 'text_lzh') textLzh = v;
            else if (k === 'text_en') textEn = v;
            else if (k === 'text_zh' || k === 'text_zh_hant' || k === 'text_zh_hans') textZh = v;
          }
          continue;
        }
        const cols = line.split('\t');
        if (cols.length < 10) continue;
        const idStr = cols[0].trim();
        if (!/^\d+$/.test(idStr)) continue;
        const id = Number(idStr);
        const head = /^\d+$/.test(cols[6].trim()) ? Number(cols[6].trim()) : 0;
        const deprel = cols[7].trim() || 'dep';
        const baseDeprel = deprel.split(':')[0];
        const feats = parseKvField(cols[5]);
        const misc = parseKvField(cols[9]);
        tokens.push({
          id,
          form: cols[1],
          lemma: cols[2],
          upos: cols[3],
          xpos: cols[4],
          feats,
          featsRaw: cols[5],
          head,
          deprel,
          baseDeprel,
          deps: cols[8],
          misc,
          miscRaw: cols[9],
          gloss: misc.Gloss || misc.gloss || '',
          translit: misc.LTranslit || misc.Translit || misc.translit || '',
        });
      }
      if (!tokens.length) continue;
      autoIdx++;
      if (!sentId) sentId = `${treebankId}_s${String(autoIdx).padStart(4, '0')}`;
      if (!text) text = tokens.map((x) => x.form).join('');
      sentences.push({
        sentId,
        treebankId,
        subcorpus: treebankId === 'txg_mica' ? inferTangutSubcorpus(sentId) : undefined,
        text,
        textLzh,
        textEn,
        textZh,
        tokens,
        rawConllu: trimmed,
      });
    }
    return sentences;
  }

  async function fetchGzText(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    if (typeof DecompressionStream !== 'undefined' && res.body) {
      const ds = new DecompressionStream('gzip');
      const stream = res.body.pipeThrough(ds);
      return await new Response(stream).text();
    }
    return await res.text();
  }

  async function loadTreebank(tbId) {
    if (CACHE_SENTENCES.has(tbId)) return CACHE_SENTENCES.get(tbId);
    const def = findDef(tbId);
    if (def.parentId) {
      const parent = await loadTreebank(def.parentId);
      const sub = parent
        .filter((s) => s.subcorpus === def.subcorpusKey)
        .map((s) => Object.assign({}, s, { treebankId: tbId }));
      CACHE_SENTENCES.set(tbId, sub);
      return sub;
    }
    const raw = await fetchGzText(def.file);
    const sents = parseConllu(raw, tbId);
    CACHE_SENTENCES.set(tbId, sents);
    if (tbId === 'txg_mica') {
      CACHE_SENTENCES.set('txg_lotus', sents.filter((s) => s.subcorpus === 'lotus_sutra').map((s) => Object.assign({}, s, { treebankId: 'txg_lotus' })));
      CACHE_SENTENCES.set('txg_avatamsaka', sents.filter((s) => s.subcorpus === 'avatamsaka_sutra').map((s) => Object.assign({}, s, { treebankId: 'txg_avatamsaka' })));
    }
    return sents;
  }

  /* ==================== Full Grew-match Compiler & Matcher ==================== */

  function parseSingleGrewClause(body) {
    const vars = new Set();
    const nodeConstraints = new Map();
    const edges = [];
    const orders = [];
    const ensureVar = (v) => {
      vars.add(v);
      if (!nodeConstraints.has(v)) nodeConstraints.set(v, []);
    };
    const rawStmts = body
      .split(/[;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('%') && !s.startsWith('//'));

    for (let i = 0; i < rawStmts.length; i++) {
      const stmt = rawStmts[i];
      const edgeMatch = stmt.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*-(?:\[([^\]]+)\])?->\s*([A-Za-z_][A-Za-z0-9_]*)$/);
      if (edgeMatch) {
        const headVar = edgeMatch[1];
        const relSpec = (edgeMatch[2] || '').trim();
        const depVar = edgeMatch[3];
        ensureVar(headVar);
        ensureVar(depVar);
        let deprels;
        let negated = false;
        if (relSpec && relSpec !== '*') {
          let cleaned = relSpec;
          if (cleaned.startsWith('^') || cleaned.startsWith('!')) {
            negated = true;
            cleaned = cleaned.slice(1).trim();
          }
          deprels = cleaned.split('|').map((r) => r.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
        }
        edges.push({ headVar, depVar, deprels, negated });
        continue;
      }

      const ordMatch = stmt.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(<<|<|>>|>)\s*([A-Za-z_][A-Za-z0-9_]*)$/);
      if (ordMatch) {
        const a = ordMatch[1];
        const op = ordMatch[2];
        const b = ordMatch[3];
        ensureVar(a);
        ensureVar(b);
        if (op === '<' || op === '<<') orders.push({ leftVar: a, rightVar: b, immediate: op === '<' });
        else orders.push({ leftVar: b, rightVar: a, immediate: op === '>' });
        continue;
      }

      const nodeMatch = stmt.match(/^([A-Za-z_][A-Za-z0-9_]*)(?:\s*\[([^\]]*)\])?$/);
      if (nodeMatch) {
        const varName = nodeMatch[1];
        ensureVar(varName);
        const attrBody = (nodeMatch[2] || '').trim();
        if (attrBody) {
          const parts = attrBody.split(',').map((p) => p.trim()).filter(Boolean);
          const list = nodeConstraints.get(varName);
          for (let pi = 0; pi < parts.length; pi++) {
            const p = parts[pi];
            const kv = p.match(/^([A-Za-z_][A-Za-z0-9_.]*)\s*(<>|!=|=~|!~|=)\s*(.+)$/);
            if (!kv) {
              list.push({ field: p, op: '!=', values: [''] });
              continue;
            }
            const field = kv[1].trim();
            const rawOp = kv[2];
            let rawVal = kv[3].trim();
            const isNeg = rawOp === '<>' || rawOp === '!=' || rawOp === '!~';
            if (rawVal.startsWith('/') && rawVal.lastIndexOf('/') > 0) {
              const lastSlash = rawVal.lastIndexOf('/');
              const pattern = rawVal.slice(1, lastSlash);
              const flags = rawVal.slice(lastSlash + 1) || 'iu';
              list.push({ field, op: isNeg ? '!~' : '~', values: [pattern], regex: new RegExp(pattern, flags) });
            } else {
              rawVal = rawVal.replace(/^["']|["']$/g, '');
              const values = rawVal.split('|').map((v) => v.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
              list.push({ field, op: isNeg ? '!=' : '=', values });
            }
          }
        }
        continue;
      }

      throw new Error(t(`無法解析 Grew 語句：「${stmt}」。請確認格式如 H [upos=VERB]; H -[obj]-> D; D << H`, `Cannot parse Grew statement: "${stmt}"`));
    }
    return { vars, nodeConstraints, edges, orders };
  }

  function parseGrewQuery(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) throw new Error(t('請輸入 Grew-match 檢索式', 'Enter a Grew-match pattern'));
    let positiveBody = '';
    const withoutBodies = [];
    const patternRe = /pattern\s*\{([^}]*)\}/gi;
    const withoutRe = /without\s*\{([^}]*)\}/gi;
    let m;
    while ((m = patternRe.exec(q)) !== null) positiveBody += '\n' + m[1];
    while ((m = withoutRe.exec(q)) !== null) withoutBodies.push(m[1]);
    if (!positiveBody.trim()) positiveBody = q.replace(withoutRe, '');
    const positive = parseSingleGrewClause(positiveBody);
    if (!positive.vars.size) throw new Error(t('檢索式中至少需要一個節點變數（如 H [upos=VERB]）。', 'At least one node variable is required.'));
    const withoutClauses = withoutBodies.map(parseSingleGrewClause).filter((c) => c.vars.size > 0);
    return { positive, withoutClauses };
  }

  function getTokenFieldValue(tok, field) {
    const low = field.toLowerCase();
    if (low === 'form') return tok.form;
    if (low === 'lemma') return tok.lemma;
    if (low === 'upos' || low === 'pos') return tok.upos;
    if (low === 'xpos') return tok.xpos;
    if (low === 'deprel') return tok.deprel;
    if (low === 'basedeprel') return tok.baseDeprel;
    if (low === 'head') return String(tok.head);
    if (low === 'id') return String(tok.id);
    if (low === 'gloss') return tok.gloss || '';
    if (low === 'translit' || low === 'ltranslit') return tok.translit || '';
    if (low === 'feats') return tok.featsRaw;
    if (low === 'misc') return tok.miscRaw;
    if (tok.feats[field] !== undefined) return tok.feats[field];
    if (tok.misc[field] !== undefined) return tok.misc[field];
    return '';
  }

  function tokenMatchesConstraints(tok, constraints) {
    for (let i = 0; i < constraints.length; i++) {
      const c = constraints[i];
      const val = getTokenFieldValue(tok, c.field);
      if (c.op === '~' && c.regex) {
        if (!c.regex.test(val)) return false;
      } else if (c.op === '!~' && c.regex) {
        if (c.regex.test(val)) return false;
      } else if (c.op === '=') {
        const matched = c.values.some((v) => {
          const fl = c.field.toLowerCase();
          if (fl === 'deprel') return val === v || tok.baseDeprel === v;
          if (fl === 'gloss' || fl === 'translit') return val.toLowerCase().includes(v.toLowerCase());
          return val === v;
        });
        if (!matched) return false;
      } else if (c.op === '!=') {
        const matched = c.values.some((v) => (c.field.toLowerCase() === 'deprel' ? val === v || tok.baseDeprel === v : val === v));
        if (matched) return false;
      }
    }
    return true;
  }

  function edgeMatches(headTok, depTok, edge) {
    if (depTok.head !== headTok.id) return false;
    if (!edge.deprels || !edge.deprels.length) return true;
    const hit = edge.deprels.some((r) => depTok.deprel === r || depTok.baseDeprel === r);
    return edge.negated ? !hit : hit;
  }

  function findClauseBindings(sent, clause, fixedBindings, maxMatches) {
    const fixed = fixedBindings || {};
    const limit = maxMatches || 20;
    const varList = Array.from(clause.vars).filter((v) => !(v in fixed));

    for (const [v, tok] of Object.entries(fixed)) {
      const cList = clause.nodeConstraints.get(v);
      if (cList && !tokenMatchesConstraints(tok, cList)) return [];
    }

    const candidates = new Map();
    for (let i = 0; i < varList.length; i++) {
      const v = varList[i];
      const cList = clause.nodeConstraints.get(v) || [];
      const cands = sent.tokens.filter((tok) => tokenMatchesConstraints(tok, cList));
      if (!cands.length) return [];
      candidates.set(v, cands);
    }
    varList.sort((a, b) => candidates.get(a).length - candidates.get(b).length);

    const results = [];
    const current = Object.assign({}, fixed);
    const usedIds = new Set(Object.values(fixed).map((tok) => tok.id));

    const isConsistentPartial = (assignedVar) => {
      for (let i = 0; i < clause.edges.length; i++) {
        const e = clause.edges[i];
        if (e.headVar === assignedVar || e.depVar === assignedVar) {
          const h = current[e.headVar];
          const d = current[e.depVar];
          if (h && d && !edgeMatches(h, d, e)) return false;
        }
      }
      for (let i = 0; i < clause.orders.length; i++) {
        const o = clause.orders[i];
        if (o.leftVar === assignedVar || o.rightVar === assignedVar) {
          const l = current[o.leftVar];
          const r = current[o.rightVar];
          if (l && r && (o.immediate ? r.id !== l.id + 1 : l.id >= r.id)) return false;
        }
      }
      return true;
    };

    if (!varList.length) {
      const okE = clause.edges.every((e) => current[e.headVar] && current[e.depVar] && edgeMatches(current[e.headVar], current[e.depVar], e));
      const okO = clause.orders.every((o) => current[o.leftVar] && current[o.rightVar] && (o.immediate ? current[o.rightVar].id === current[o.leftVar].id + 1 : current[o.leftVar].id < current[o.rightVar].id));
      return okE && okO ? [Object.assign({}, current)] : [];
    }

    const backtrack = (idx) => {
      if (results.length >= limit) return;
      if (idx === varList.length) {
        results.push(Object.assign({}, current));
        return;
      }
      const v = varList[idx];
      const list = candidates.get(v);
      for (let i = 0; i < list.length; i++) {
        const tok = list[i];
        if (usedIds.has(tok.id)) continue;
        current[v] = tok;
        usedIds.add(tok.id);
        if (isConsistentPartial(v)) backtrack(idx + 1);
        delete current[v];
        usedIds.delete(tok.id);
        if (results.length >= limit) return;
      }
    };
    backtrack(0);
    return results;
  }

  function searchSentences(sentences, params) {
    const limit = Math.min(Math.max(Number(params.limit) || 80, 1), 200);
    const keyword = (params.keyword || '').trim().toLowerCase();
    let effectiveQuery = (params.grewQuery || '').trim();
    if (!effectiveQuery) {
      const hasArc = Boolean(params.headUpos || params.depUpos || params.deprel || (params.order && params.order !== 'any'));
      if (hasArc) {
        const stmts = [
          params.headUpos ? `H [upos=${params.headUpos}]` : 'H',
          params.depUpos ? `D [upos=${params.depUpos}]` : 'D',
          params.deprel ? `H -[${params.deprel}]-> D` : 'H -> D',
        ];
        if (params.order === 'dep_before_head') stmts.push('D << H');
        if (params.order === 'head_before_dep') stmts.push('H << D');
        effectiveQuery = `pattern { ${stmts.join('; ')} }`;
      }
    }

    let parsed = null;
    if (effectiveQuery) {
      try {
        parsed = parseGrewQuery(effectiveQuery);
      } catch (err) {
        return {
          totalSentencesScanned: sentences.length,
          matchedSentenceCount: 0,
          totalMatchInstances: 0,
          matches: [],
          parseError: err && err.message ? err.message : t('Grew-match 語法解析失敗。', 'Failed to parse Grew-match query.'),
        };
      }
    }

    let matchedSentenceCount = 0;
    let totalMatchInstances = 0;
    let depBeforeHead = 0;
    let headBeforeDep = 0;
    const matches = [];
    const primaryEdge = parsed && parsed.positive.edges[0];

    for (let si = 0; si < sentences.length; si++) {
      const sent = sentences[si];
      if (keyword) {
        const hay = [
          sent.sentId,
          sent.text,
          sent.textLzh || '',
          sent.textEn || '',
          sent.textZh || '',
          sent.tokens.map((x) => `${x.form} ${x.lemma} ${x.gloss || ''} ${x.translit || ''}`).join(' '),
        ].join(' ').toLowerCase();
        if (!hay.includes(keyword)) continue;
      }

      if (!parsed) {
        matchedSentenceCount++;
        totalMatchInstances++;
        if (matches.length < limit) {
          matches.push(Object.assign({}, sent, { highlightedTokenIds: {} }));
        }
        continue;
      }

      const posBindings = findClauseBindings(sent, parsed.positive, {}, 30);
      if (!posBindings.length) continue;

      const validBindings = !parsed.withoutClauses.length
        ? posBindings
        : posBindings.filter((binding) =>
            parsed.withoutClauses.every((wc) => {
              const fixed = {};
              wc.vars.forEach((v) => {
                if (binding[v]) fixed[v] = binding[v];
              });
              return findClauseBindings(sent, wc, fixed, 1).length === 0;
            })
          );

      if (!validBindings.length) continue;
      matchedSentenceCount++;
      totalMatchInstances += validBindings.length;

      if (primaryEdge) {
        for (let bi = 0; bi < validBindings.length; bi++) {
          const h = validBindings[bi][primaryEdge.headVar];
          const d = validBindings[bi][primaryEdge.depVar];
          if (h && d) {
            if (d.id < h.id) depBeforeHead++;
            else if (d.id > h.id) headBeforeDep++;
          }
        }
      }

      if (matches.length < limit) {
        const highlightedTokenIds = {};
        for (let bi = 0; bi < validBindings.length; bi++) {
          for (const [varName, tok] of Object.entries(validBindings[bi])) {
            if (!highlightedTokenIds[tok.id]) highlightedTokenIds[tok.id] = varName;
          }
        }
        matches.push(Object.assign({}, sent, { highlightedTokenIds }));
      }
    }

    const orderTotal = depBeforeHead + headBeforeDep;
    return {
      totalSentencesScanned: sentences.length,
      matchedSentenceCount,
      totalMatchInstances,
      orderSummary: orderTotal > 0
        ? {
            depBeforeHead,
            headBeforeDep,
            depBeforeHeadPct: Math.round((depBeforeHead / orderTotal) * 1000) / 10,
          }
        : null,
      matches,
    };
  }

  /* ==================== Typological & Comparative Statistics Engine ==================== */

  function isSentenceNonProjective(tokens) {
    const arcs = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.head === 0 || tok.upos === 'PUNCT') continue;
      const a = Math.min(tok.id, tok.head);
      const b = Math.max(tok.id, tok.head);
      if (b - a > 1) arcs.push([a, b]);
    }
    for (let i = 0; i < arcs.length; i++) {
      const [a1, b1] = arcs[i];
      for (let j = i + 1; j < arcs.length; j++) {
        const [a2, b2] = arcs[j];
        if ((a1 < a2 && a2 < b1 && b1 < b2) || (a2 < a1 && a1 < b2 && b2 < b1)) return true;
      }
    }
    return false;
  }

  function mkMetric(key, label, shortLabel, leftLabel, rightLabel, pair, featureSide, featureName) {
    const [leftCount, rightCount] = pair;
    const total = leftCount + rightCount;
    const leftPct = total > 0 ? Math.round((leftCount / total) * 1000) / 10 : 0;
    const rightPct = total > 0 ? Math.round((rightCount / total) * 1000) / 10 : 0;
    return {
      key,
      label,
      shortLabel,
      leftLabel,
      rightLabel,
      leftCount,
      rightCount,
      total,
      leftPct,
      featurePct: featureSide === 'left' ? leftPct : rightPct,
      featureName,
    };
  }

  async function computeStats(tbId) {
    if (CACHE_STATS.has(tbId)) return CACHE_STATS.get(tbId);
    const sentences = await loadTreebank(tbId);
    const def = findDef(tbId);

    let tokenCount = 0;
    let lexicalTokenCount = 0;
    let totalDepDist = 0;
    let depArcCount = 0;
    let headFinalArcs = 0;
    let nonProjectiveCount = 0;

    const uposCounts = new Map();
    const deprelCounts = new Map();
    const caseMarkerMap = new Map();
    const verbFrameCounts = new Map();
    const wo = { ov: [0, 0], sv: [0, 0], adp: [0, 0], amod: [0, 0], nmod: [0, 0], det: [0, 0], acl: [0, 0], aux: [0, 0] };

    for (let si = 0; si < sentences.length; si++) {
      const sent = sentences[si];
      tokenCount += sent.tokens.length;
      if (isSentenceNonProjective(sent.tokens)) nonProjectiveCount++;
      const byId = new Map();
      for (let ti = 0; ti < sent.tokens.length; ti++) byId.set(sent.tokens[ti].id, sent.tokens[ti]);
      const verbArgs = new Map();

      for (let ti = 0; ti < sent.tokens.length; ti++) {
        const tok = sent.tokens[ti];
        uposCounts.set(tok.upos, (uposCounts.get(tok.upos) || 0) + 1);
        if (tok.upos !== 'PUNCT') {
          lexicalTokenCount++;
          deprelCounts.set(tok.baseDeprel, (deprelCounts.get(tok.baseDeprel) || 0) + 1);
        }
        if (tok.head > 0 && tok.upos !== 'PUNCT') {
          const headTok = byId.get(tok.head);
          if (headTok) {
            totalDepDist += Math.abs(tok.id - headTok.id);
            depArcCount++;
            const depBeforeHead = tok.id < headTok.id;
            if (depBeforeHead) headFinalArcs++;
            const rel = tok.baseDeprel;
            const hPos = headTok.upos;
            if (rel === 'obj' && hPos === 'VERB') wo.ov[depBeforeHead ? 0 : 1]++;
            else if (rel === 'nsubj' && (hPos === 'VERB' || hPos === 'ADJ')) wo.sv[depBeforeHead ? 0 : 1]++;
            else if (rel === 'case' && (hPos === 'NOUN' || hPos === 'PRON' || hPos === 'PROPN')) wo.adp[depBeforeHead ? 0 : 1]++;
            else if (rel === 'amod' && hPos === 'NOUN') wo.amod[depBeforeHead ? 0 : 1]++;
            else if (rel === 'nmod' && hPos === 'NOUN') wo.nmod[depBeforeHead ? 0 : 1]++;
            else if (rel === 'det' && hPos === 'NOUN') wo.det[depBeforeHead ? 0 : 1]++;
            else if (rel === 'acl' && hPos === 'NOUN') wo.acl[depBeforeHead ? 0 : 1]++;
            else if (rel === 'aux' && hPos === 'VERB') wo.aux[depBeforeHead ? 0 : 1]++;

            if (rel === 'case') {
              const prev = caseMarkerMap.get(tok.form);
              if (prev) prev.count++;
              else caseMarkerMap.set(tok.form, { form: tok.form, translit: tok.translit, gloss: tok.gloss, count: 1 });
            }
            if (hPos === 'VERB' && ['nsubj', 'obj', 'iobj', 'obl', 'xcomp', 'ccomp', 'advcl'].includes(rel)) {
              if (!verbArgs.has(headTok.id)) verbArgs.set(headTok.id, new Set());
              verbArgs.get(headTok.id).add(rel);
            }
          }
        }
      }
      verbArgs.forEach((argSet) => {
        const frame = Array.from(argSet).sort().join(' + ');
        verbFrameCounts.set(frame, (verbFrameCounts.get(frame) || 0) + 1);
      });
    }

    const totalUpos = Math.max(tokenCount, 1);
    const totalDeprel = Math.max(lexicalTokenCount, 1);
    const totalCase = Array.from(caseMarkerMap.values()).reduce((s, c) => s + c.count, 0) || 1;
    const totalVF = Array.from(verbFrameCounts.values()).reduce((s, c) => s + c, 0) || 1;

    const stats = {
      treebankId: tbId,
      name: def.name,
      shortName: def.shortName,
      shortEn: def.shortEn || def.shortName,
      language: def.language,
      family: def.family,
      sentenceCount: sentences.length,
      tokenCount,
      lexicalTokenCount,
      avgSentenceLength: sentences.length ? Math.round((tokenCount / sentences.length) * 10) / 10 : 0,
      meanDependencyDistance: depArcCount ? Math.round((totalDepDist / depArcCount) * 100) / 100 : 0,
      headFinalRatio: depArcCount ? Math.round((headFinalArcs / depArcCount) * 1000) / 10 : 0,
      nonProjectiveRatio: sentences.length ? Math.round((nonProjectiveCount / sentences.length) * 1000) / 10 : 0,
      uposDistribution: Array.from(uposCounts.entries())
        .map(([tag, count]) => ({ tag, count, pct: Math.round((count / totalUpos) * 1000) / 10 }))
        .sort((a, b) => b.count - a.count),
      deprelDistribution: Array.from(deprelCounts.entries())
        .map(([tag, count]) => ({ tag, count, pct: Math.round((count / totalDeprel) * 1000) / 10 }))
        .sort((a, b) => b.count - a.count),
      wordOrder: [
        mkMetric('ov', '賓動語序 (obj ↔ VERB)', 'OV', 'OV (賓前動後)', 'VO (動前賓後)', wo.ov, 'left', 'OV'),
        mkMetric('sv', '主謂語序 (nsubj ↔ VERB)', 'SV', 'SV (主前謂後)', 'VS (謂前主後)', wo.sv, 'left', 'SV'),
        mkMetric('adp', '介詞／格標記位置 (case ↔ NOUN)', '後置詞', 'Prep (前置詞)', 'Postp (後置格標記)', wo.adp, 'right', 'Postp (N-ADP)'),
        mkMetric('amod', '形容詞定語語序 (amod ↔ NOUN)', 'Adj-N', 'Adj-N (前修飾)', 'N-Adj (後修飾)', wo.amod, 'left', 'Adj-N'),
        mkMetric('nmod', '領屬名詞修飾語序 (nmod ↔ NOUN)', 'Gen-N', 'Gen-N (前修飾)', 'N-Gen (後修飾)', wo.nmod, 'left', 'Gen-N'),
        mkMetric('det', '指示詞語序 (det ↔ NOUN)', 'Dem-N', 'Dem-N (前修飾)', 'N-Dem (後修飾)', wo.det, 'left', 'Dem-N'),
        mkMetric('acl', '關係子句語序 (acl ↔ NOUN)', 'Rel-N', 'Rel-N (前修飾)', 'N-Rel (後修飾)', wo.acl, 'left', 'Rel-N'),
        mkMetric('aux', '助動詞語序 (aux ↔ VERB)', 'V-Aux', 'Aux-V (助動在前)', 'V-Aux (助動在後)', wo.aux, 'right', 'V-Aux'),
      ],
      topCaseMarkers: Array.from(caseMarkerMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 12)
        .map((c) => Object.assign({}, c, { pct: Math.round((c.count / totalCase) * 1000) / 10 })),
      topVerbFrames: Array.from(verbFrameCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([frame, count]) => ({ frame, count, pct: Math.round((count / totalVF) * 1000) / 10 })),
    };

    CACHE_STATS.set(tbId, stats);
    return stats;
  }

  function diffDistributions(distA, distB) {
    const keys = Array.from(new Set(distA.map((x) => x.tag).concat(distB.map((x) => x.tag))));
    const mapA = new Map(distA.map((x) => [x.tag, x]));
    const mapB = new Map(distB.map((x) => [x.tag, x]));
    return keys
      .map((tag) => {
        const va = mapA.get(tag) || { count: 0, pct: 0 };
        const vb = mapB.get(tag) || { count: 0, pct: 0 };
        return {
          tag,
          countA: va.count,
          pctA: va.pct,
          countB: vb.count,
          pctB: vb.pct,
          deltaPct: Math.round((va.pct - vb.pct) * 10) / 10,
        };
      })
      .sort((x, y) => Math.max(y.pctA, y.pctB) - Math.max(x.pctA, x.pctB));
  }

  /* ==================== Publication-Grade SVG & LaTeX TikZ ==================== */

  function getDeprelColor(baseDeprel, paperMode) {
    if (baseDeprel === 'root') return paperMode ? '#b45309' : '#f59e0b';
    if (baseDeprel === 'nsubj' || baseDeprel === 'csubj') return paperMode ? '#1d4ed8' : '#60a5fa';
    if (baseDeprel === 'obj' || baseDeprel === 'iobj') return paperMode ? '#047857' : '#34d399';
    if (baseDeprel === 'obl' || baseDeprel === 'case') return paperMode ? '#0f766e' : '#2dd4bf';
    if (baseDeprel === 'amod' || baseDeprel === 'nmod' || baseDeprel === 'det') return paperMode ? '#7e22ce' : '#c084fc';
    if (['advcl', 'acl', 'ccomp', 'xcomp'].includes(baseDeprel)) return paperMode ? '#be185d' : '#f472b6';
    if (baseDeprel === 'punct') return paperMode ? '#a1a1aa' : '#52525b';
    return paperMode ? '#475569' : '#94a3b8';
  }

  function truncateGloss(gloss, maxLen) {
    if (!gloss) return '';
    const first = gloss.split(/[;]/)[0].trim();
    return first.length > maxLen ? first.slice(0, maxLen - 1) + '…' : first;
  }

  function escapeLatex(str) {
    return String(str || '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([#$%&_{}])/g, '\\$1')
      .replace(/\^/g, '\\textasciicircum{}')
      .replace(/~/g, '\\textasciitilde{}');
  }

  function generateTikzDependency(sent) {
    const forms = sent.tokens.map((x) => escapeLatex(x.form)).join(' \\& ');
    const translits = sent.tokens.map((x) => escapeLatex(x.translit || x.upos)).join(' \\& ');
    const glosses = sent.tokens.map((x) => escapeLatex((x.gloss || x.upos).split(/[;,]/)[0].slice(0, 18))).join(' \\& ');
    const rootTok = sent.tokens.find((x) => x.head === 0);
    const edges = sent.tokens
      .filter((x) => x.head > 0)
      .map((x) => `  \\depedge{${x.head}}{${x.id}}{${escapeLatex(x.deprel)}}`)
      .join('\n');
    return [
      `% Vyutpatti UD Dependency Tree Export · ${sent.sentId}`,
      '% Requires: \\usepackage{tikz-dependency}',
      '\\begin{dependency}[theme=simple]',
      '  \\begin{deptext}[column sep=0.7em, row sep=0.25em]',
      `    ${forms} \\\\`,
      `    ${translits} \\\\`,
      `    ${glosses} \\\\`,
      '  \\end{deptext}',
      rootTok ? `  \\deproot{${rootTok.id}}{root}` : '',
      edges,
      '\\end{dependency}',
    ].filter(Boolean).join('\n');
  }

  function buildDependencySvg(sent, highlights) {
    const tokens = sent.tokens;
    const paper = STATE.paperMode;
    const bgFill = paper ? '#ffffff' : '#111115';
    const textPrimary = paper ? '#111827' : '#f4f4f5';
    const textSecondary = paper ? '#4b5563' : '#a1a1aa';
    const textMuted = paper ? '#9ca3af' : '#71717a';
    const pillBg = paper ? '#ffffff' : '#18181d';

    const colWidths = tokens.map((tok) => {
      const formW = Math.max(Array.from(tok.form).length * 20, 38);
      const transW = STATE.showTranslit && tok.translit ? tok.translit.length * 7.2 : 0;
      const glossW = STATE.showGloss && tok.gloss ? truncateGloss(tok.gloss, 13).length * 6.5 : 0;
      return Math.min(Math.max(formW, transW, glossW, 66), 120);
    });

    const gap = 14;
    const padX = 36;
    const centers = [];
    let x = padX;
    for (let i = 0; i < tokens.length; i++) {
      centers.push(x + colWidths[i] / 2);
      x += colWidths[i] + gap;
    }
    const totalWidth = Math.max(x - gap + padX, 480);

    const idToIdx = new Map();
    tokens.forEach((tok, idx) => idToIdx.set(tok.id, idx));

    const rawArcs = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.head === 0) continue;
      if (!STATE.showPunctArcs && tok.baseDeprel === 'punct') continue;
      const headIdx = idToIdx.get(tok.head);
      if (headIdx === undefined) continue;
      rawArcs.push({ tok, fromIdx: headIdx, toIdx: i, span: Math.abs(i - headIdx), level: 1 });
    }
    rawArcs.sort((a, b) => a.span - b.span || Math.min(a.fromIdx, a.toIdx) - Math.min(b.fromIdx, b.toIdx));

    const levelIntervals = [];
    for (let i = 0; i < rawArcs.length; i++) {
      const arc = rawArcs[i];
      const lo = Math.min(arc.fromIdx, arc.toIdx);
      const hi = Math.max(arc.fromIdx, arc.toIdx);
      let assigned = -1;
      for (let lvl = 0; lvl < levelIntervals.length; lvl++) {
        if (!levelIntervals[lvl].some(([a, b]) => !(hi <= a || lo >= b))) {
          assigned = lvl;
          break;
        }
      }
      if (assigned < 0) {
        assigned = levelIntervals.length;
        levelIntervals.push([]);
      }
      levelIntervals[assigned].push([lo, hi]);
      arc.level = assigned + 1;
    }

    const maxLevel = rawArcs.reduce((m, a) => Math.max(m, a.level), 1);
    const levelHeight = 34;
    const baselineY = Math.max(maxLevel * levelHeight + 52, 110);
    const rowCount = 2 + (STATE.showTranslit ? 1 : 0) + (STATE.showGloss ? 1 : 0);
    const totalHeight = baselineY + 34 + rowCount * 22 + 16;

    const parts = [];
    parts.push(`<svg id="ud-active-svg" xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}" style="display:block;margin:0 auto;">`);
    parts.push(`<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="${bgFill}"/>`);

    // Root drop lines
    tokens.filter((tok) => tok.head === 0).forEach((rootTok) => {
      const idx = idToIdx.get(rootTok.id);
      if (idx === undefined) return;
      const cx = centers[idx];
      const col = getDeprelColor('root', paper);
      parts.push(`<g>
        <line x1="${cx}" y1="16" x2="${cx}" y2="${baselineY - 6}" stroke="${col}" stroke-width="1.8" stroke-dasharray="4 3"/>
        <polygon points="${cx},${baselineY - 2} ${cx - 4.5},${baselineY - 10} ${cx + 4.5},${baselineY - 10}" fill="${col}"/>
        <rect x="${cx - 22}" y="6" width="44" height="18" rx="9" fill="${pillBg}" stroke="${col}" stroke-width="1.2"/>
        <text x="${cx}" y="18.5" text-anchor="middle" font-size="10.5" font-weight="700" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" fill="${col}">ROOT</text>
      </g>`);
    });

    // Arcs
    const activeId = STATE.selectedTokenId;
    rawArcs.forEach((arc) => {
      const x1 = centers[arc.fromIdx];
      const x2 = centers[arc.toIdx];
      const yTop = baselineY - arc.level * levelHeight;
      const isRelated = activeId !== null && (arc.tok.id === activeId || arc.tok.head === activeId);
      const opacity = activeId !== null && !isRelated ? 0.2 : 1;
      const col = getDeprelColor(arc.tok.baseDeprel, paper);
      const midX = (x1 + x2) / 2;
      const ctrlY = yTop - 6;
      const dir = x2 > x1 ? -1 : 1;
      const labelW = Math.max(arc.tok.deprel.length * 6.5 + 10, 28);
      parts.push(`<g opacity="${opacity}">
        <path d="M ${x1} ${baselineY - 2} C ${x1} ${ctrlY}, ${x2} ${ctrlY}, ${x2} ${baselineY - 6}" fill="none" stroke="${col}" stroke-width="${isRelated ? 2.2 : 1.35}"/>
        <polygon points="${x2},${baselineY - 2} ${x2 - 4 + dir},${baselineY - 10} ${x2 + 4 + dir},${baselineY - 10}" fill="${col}"/>
        <rect x="${midX - labelW / 2}" y="${yTop - 10}" width="${labelW}" height="16" rx="4" fill="${pillBg}"${isRelated ? ` stroke="${col}" stroke-width="1"` : ''}/>
        <text x="${midX}" y="${yTop + 1.5}" text-anchor="middle" font-size="10" font-weight="${isRelated ? 700 : 600}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" fill="${col}">${esc(arc.tok.deprel)}</text>
      </g>`);
    });

    // Token Columns
    tokens.forEach((tok, idx) => {
      const cx = centers[idx];
      const colW = colWidths[idx];
      const uposCol = (UPOS_COLORS[tok.upos] || { dark: '#a1a1aa', light: '#475569' })[paper ? 'light' : 'dark'];
      const matchRole = highlights && highlights[tok.id];
      const isSelected = STATE.selectedTokenId === tok.id;
      const yForm = baselineY + 24;
      const yUpos = yForm + 20;
      const yTranslit = yUpos + 19;
      const yGloss = STATE.showTranslit ? yTranslit + 18 : yUpos + 19;

      const boxRect = (isSelected || matchRole)
        ? `<rect x="${cx - colW / 2}" y="${baselineY + 2}" width="${colW}" height="${totalHeight - baselineY - 12}" rx="8" fill="${matchRole ? (paper ? 'rgba(217,119,6,0.12)' : 'rgba(231,201,138,0.14)') : (paper ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.07)')}" stroke="${matchRole ? (paper ? '#d97706' : '#e7c98a') : uposCol}" stroke-width="1.2"/>`
        : '';

      parts.push(`<g style="cursor:pointer;" onclick="window.VyutpattiUd.selectToken(${tok.id})">
        ${boxRect}
        <text x="${cx}" y="${baselineY + 10}" text-anchor="middle" font-size="9" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" fill="${matchRole ? (paper ? '#b45309' : '#e7c98a') : textMuted}">${esc(matchRole ? `${tok.id}·${matchRole}` : tok.id)}</text>
        <text x="${cx}" y="${yForm + 4}" text-anchor="middle" font-size="19" font-family="'Tangut N4694','Noto Serif Tangut','Tiro Devanagari Sanskrit','Qomolangma-Betsu','Charis SIL',serif" fill="${textPrimary}">${esc(tok.form)}</text>
        <text x="${cx}" y="${yUpos + 4}" text-anchor="middle" font-size="10" font-weight="700" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" fill="${uposCol}">${esc(tok.upos)}</text>
        ${STATE.showTranslit ? `<text x="${cx}" y="${yTranslit + 4}" text-anchor="middle" font-size="11.5" font-family="'Charis SIL','Gentium Plus',serif" fill="${textSecondary}">${esc(tok.translit || (tok.lemma !== tok.form ? tok.lemma : ''))}</text>` : ''}
        ${STATE.showGloss ? `<text x="${cx}" y="${yGloss + 4}" text-anchor="middle" font-size="10.5" font-family="'Charis SIL',system-ui,sans-serif" fill="${textMuted}">${esc(truncateGloss(tok.gloss, 13))}</text>` : ''}
      </g>`);
    });

    parts.push('</svg>');
    return { svg: parts.join(''), width: totalWidth, height: totalHeight };
  }

  /* ==================== Tab Renderers ==================== */

  function renderSearchTab() {
    const defs = allTreebankDefs();
    const presetsHtml = GREW_PRESETS.map((p, idx) => {
      const active = STATE.grewQuery.trim() === p.query;
      return `<button type="button" class="ud-preset-btn${active ? ' is-active' : ''}" onclick="window.VyutpattiUd.applyPreset(${idx})" title="${esc(p.desc)}">${esc(t(p.labelZh, p.labelEn))}</button>`;
    }).join('');

    const tbOptions = defs.map((d) => `<option value="${d.id}"${STATE.selectedTb === d.id ? ' selected' : ''}>${esc(t(d.name, d.nameEn || d.name))} (${defSentenceCount(d)} ${esc(t('句', 'sents'))})</option>`).join('');

    const uposHeadOpts = `<option value="">${esc(t('支配詞 UPOS（全部）', 'Head UPOS (All)'))}</option>` + UPOS_OPTIONS.map((u) => `<option value="${u}"${STATE.headUpos === u ? ' selected' : ''}>Head: ${u}</option>`).join('');
    const deprelOpts = `<option value="">${esc(t('依存關係 DEPREL（全部）', 'DEPREL (All)'))}</option>` + DEPREL_OPTIONS.map((r) => `<option value="${r}"${STATE.deprel === r ? ' selected' : ''}>Rel: ${r}</option>`).join('');
    const uposDepOpts = `<option value="">${esc(t('從屬詞 UPOS（全部）', 'Dep UPOS (All)'))}</option>` + UPOS_OPTIONS.map((u) => `<option value="${u}"${STATE.depUpos === u ? ' selected' : ''}>Dep: ${u}</option>`).join('');

    let summaryHtml = '';
    if (STATE.searchResult && !STATE.searchResult.parseError) {
      const r = STATE.searchResult;
      const os = r.orderSummary;
      const headPct = os ? (100 - os.depBeforeHeadPct).toFixed(1) : '0.0';
      summaryHtml = `
        <div class="ud-summary-bar">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
            <span>${esc(t('掃描 ', 'Scanned '))}<strong style="color:var(--text-primary);">${r.totalSentencesScanned.toLocaleString()}</strong>${esc(t(' 句', ' sents'))}</span>
            <span style="opacity:0.4;">·</span>
            <span>${esc(t('命中 ', 'Matched '))}<strong style="color:var(--accent);">${r.matchedSentenceCount.toLocaleString()}</strong>${esc(t(' 句（共 ', ' sents ('))}<strong style="color:#34d399;">${r.totalMatchInstances.toLocaleString()}</strong>${esc(t(' 處實例）', ' hits)'))}</span>
          </div>
          ${os ? `
            <div class="ud-order-bar">
              <span style="color:#34d399;white-space:nowrap;">Dep ≺ Head ${os.depBeforeHeadPct}% (${os.depBeforeHead})</span>
              <div class="ud-order-track"><div class="ud-order-fill" style="width:${os.depBeforeHeadPct}%;"></div></div>
              <span style="color:#7dd3fc;white-space:nowrap;">Head ≺ Dep ${headPct}% (${os.headBeforeDep})</span>
            </div>` : ''}
        </div>`;
    }

    let cardsHtml = '';
    if (STATE.searching) {
      cardsHtml = `<div class="empty-state">${esc(t('正在載入樹庫並執行 Grew-match 句法檢索…', 'Loading treebank & running Grew-match query…'))}</div>`;
    } else if (STATE.searchError) {
      cardsHtml = `<div class="conv-error-banner">${esc(STATE.searchError)}</div>`;
    } else if (STATE.searchResult && STATE.searchResult.matches.length === 0) {
      cardsHtml = `<div class="empty-state">${esc(t('此檢索條件下無命中句法樹，請調整 Grew-match 模式或切換目標樹庫。', 'No matching syntax trees found. Adjust your Grew-match pattern or switch treebank.'))}</div>`;
    } else if (STATE.searchResult) {
      cardsHtml = STATE.searchResult.matches.map((m, idx) => {
        const subBadge = m.subcorpus
          ? `<span class="ud-sub-badge ${m.subcorpus === 'lotus_sutra' ? 'is-lotus' : 'is-avata'}">${esc(m.subcorpus === 'lotus_sutra' ? '《法華經》〈普門品〉' : '《華嚴經》卷七十七')}</span>`
          : '';
        const ribbonHtml = m.tokens.map((tok) => {
          const role = m.highlightedTokenIds && m.highlightedTokenIds[tok.id];
          const isHead = role === 'H' || role === 'V' || role === 'N';
          const cls = role ? (isHead ? 'ud-tok-box is-head' : 'ud-tok-box is-dep') : 'ud-tok-box';
          const clickAttr = hasTangut(tok.form) ? ` onclick="window.VyutpattiWeb && window.VyutpattiWeb.lookup('${esc(tok.form).replace(/'/g, "\\'")}')" style="cursor:pointer;"` : '';
          const tip = `#${tok.id} ${tok.form} | ${tok.upos} | head:#${tok.head} (${tok.deprel})${tok.translit ? ' | ' + tok.translit : ''}${tok.gloss ? ' | ' + tok.gloss : ''}`;
          return `<span class="${cls}" title="${esc(tip)}"${clickAttr}>
            ${role ? `<span class="ud-tok-role">${esc(role)}·${esc(tok.deprel)}</span>` : ''}
            <span class="ud-tok-form txg">${esc(tok.form)}</span>
            <span class="ud-tok-upos">${esc(tok.upos)}</span>
          </span>`;
        }).join('');
        const parHtml = (m.textLzh || m.textEn || m.textZh)
          ? `<div class="ud-sent-par">
              ${m.textLzh ? `<div><span class="ud-par-lbl">漢文：</span>${esc(m.textLzh)}</div>` : ''}
              ${m.textZh && !m.textLzh ? `<div><span class="ud-par-lbl">ZH：</span>${esc(m.textZh)}</div>` : ''}
              ${m.textEn ? `<div style="color:var(--text-muted);font-size:11.5px;margin-top:2px;">${esc(m.textEn)}</div>` : ''}
            </div>`
          : '';
        return `
          <div class="ud-sent-card">
            <div class="ud-sent-card-head">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                <span class="micro-badge" style="font-family:var(--font-mono);color:var(--text-primary);">${esc(m.sentId)}</span>
                ${subBadge}
                <span style="font-size:11px;color:var(--text-muted);">${m.tokens.length} tokens</span>
              </div>
              <button type="button" class="ud-draw-btn" onclick="window.VyutpattiUd.inspectTree(${idx})">
                ⑂ ${esc(t('繪製依存句法樹', 'Draw Dependency Tree'))}
              </button>
            </div>
            <div class="ud-token-ribbon">${ribbonHtml}</div>
            ${parHtml}
          </div>`;
      }).join('');
    }

    return `
      <div class="glass-box ud-query-card">
        <div class="ud-presets-row">
          <span style="font-size:11.5px;color:var(--text-muted);margin-right:4px;">${esc(t('常用句法模板：', 'Presets:'))}</span>
          ${presetsHtml}
        </div>

        <div class="ud-editor-grid">
          <div>
            <label class="conv-field-lbl" for="ud-grew-input">${t('Grew-match 模式檢索式（支援 <code>pattern { ... }</code>、<code>without { ... }</code>、<code>H -[obj|obl]-&gt; D</code>、<code>D &lt;&lt; H</code>、<code>gloss=/.../</code>）', 'Grew-match Pattern Query (<code>pattern { ... }</code>, <code>without { ... }</code>, <code>H -[obj|obl]-&gt; D</code>, <code>D &lt;&lt; H</code>, <code>gloss=/.../</code>)')}</label>
            <textarea id="ud-grew-input" class="glass-textarea" style="min-height:66px;font-family:var(--font-mono);font-size:12.5px;" placeholder="pattern { H [upos=VERB]; D [upos=NOUN]; H -[obj]-> D; D << H }" oninput="window.VyutpattiUd.onGrewInput(this.value)" onkeydown="if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();window.VyutpattiUd.runSearch();}">${esc(STATE.grewQuery)}</textarea>
          </div>
          <div style="display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
            <div>
              <label class="conv-field-lbl" for="ud-tb-select">${esc(t('目標 UD 樹庫', 'Target UD Treebank'))}</label>
              <select id="ud-tb-select" class="glass-select" style="width:100%;" onchange="window.VyutpattiUd.selectTreebank(this.value)">${tbOptions}</select>
            </div>
            <button type="button" class="btn-glass primary" style="width:100%;justify-content:center;" onclick="window.VyutpattiUd.runSearch()">
              ▷ ${esc(t('執行句法檢索 (⌘↵)', 'Run Syntax Search (⌘↵)'))}
            </button>
          </div>
        </div>

        <div class="ud-filters-grid">
          <select class="glass-select" style="font-size:11.5px;" onchange="window.VyutpattiUd.setFilter('headUpos', this.value)">${uposHeadOpts}</select>
          <select class="glass-select" style="font-size:11.5px;" onchange="window.VyutpattiUd.setFilter('deprel', this.value)">${deprelOpts}</select>
          <select class="glass-select" style="font-size:11.5px;" onchange="window.VyutpattiUd.setFilter('depUpos', this.value)">${uposDepOpts}</select>
          <select class="glass-select" style="font-size:11.5px;" onchange="window.VyutpattiUd.setFilter('orderFilter', this.value)">
            <option value="any"${STATE.orderFilter === 'any' ? ' selected' : ''}>${esc(t('線性語序（不限）', 'Linear Order (Any)'))}</option>
            <option value="dep_before_head"${STATE.orderFilter === 'dep_before_head' ? ' selected' : ''}>${esc(t('從屬詞在前 (Dep ≺ Head)', 'Dep ≺ Head'))}</option>
            <option value="head_before_dep"${STATE.orderFilter === 'head_before_dep' ? ' selected' : ''}>${esc(t('支配詞在前 (Head ≺ Dep)', 'Head ≺ Dep'))}</option>
          </select>
          <input id="ud-text-filter" class="glass-input txg" style="padding:6px 10px;font-size:12px;" type="search" value="${esc(STATE.keyword)}" placeholder="${esc(t('字詞／擬音／漢文對照篩選…', 'Filter by form / gloss / translation…'))}" oninput="window.VyutpattiUd.setKeyword(this.value)" onkeydown="if(event.key==='Enter')window.VyutpattiUd.runSearch()" />
        </div>
      </div>

      ${summaryHtml}
      <div class="ud-sent-list">${cardsHtml}</div>`;
  }

  function renderCompareTab() {
    const defs = allTreebankDefs();
    const optsA = defs.map((d) => `<option value="${d.id}"${STATE.compareA === d.id ? ' selected' : ''}>A · ${esc(t(d.name, d.nameEn || d.name))} (${defSentenceCount(d)} ${esc(t('句', 's'))})</option>`).join('');
    const optsB = defs.map((d) => `<option value="${d.id}"${STATE.compareB === d.id ? ' selected' : ''}>B · ${esc(t(d.name, d.nameEn || d.name))} (${defSentenceCount(d)} ${esc(t('句', 's'))})</option>`).join('');

    let bodyHtml = '';
    if (STATE.comparing || !STATE.compareData) {
      bodyHtml = `<div class="empty-state">${esc(t('正在載入雙樹庫並計算句法統計指標…', 'Loading treebanks & computing comparative syntax metrics…'))}</div>`;
    } else {
      const { a, b, deprelDiff, uposDiff } = STATE.compareData;
      const kpis = [
        { lbl: t('句數 (Sentences)', 'Sentences'), va: a.sentenceCount.toLocaleString(), vb: b.sentenceCount.toLocaleString() },
        { lbl: t('詞次 (Tokens)', 'Tokens'), va: a.tokenCount.toLocaleString(), vb: b.tokenCount.toLocaleString() },
        { lbl: t('平均句長 (Tokens/Sent)', 'Avg Length'), va: String(a.avgSentenceLength), vb: String(b.avgSentenceLength) },
        { lbl: t('平均依存距離 (MDD)', 'Mean Dep Dist (MDD)'), va: String(a.meanDependencyDistance), vb: String(b.meanDependencyDistance) },
        { lbl: t('中心語後置率 (Head-Final)', 'Head-Final Ratio'), va: a.headFinalRatio + '%', vb: b.headFinalRatio + '%' },
      ];
      const woHtml = a.wordOrder.map((woA, idx) => {
        const woB = b.wordOrder[idx];
        return `
          <div style="display:flex;flex-direction:column;gap:5px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;">
              <span style="color:var(--text-primary);font-weight:500;">${esc(woA.label)}</span>
              <span style="font-size:11px;font-family:var(--font-mono);color:var(--text-muted);">${esc(woA.featureName)}</span>
            </div>
            <div class="ud-wo-bar-row">
              <span style="width:52px;font-family:var(--font-mono);color:#fcd34d;">${woA.total ? woA.featurePct + '%' : 'n=0'}</span>
              <div class="ud-wo-track"><div style="width:${woA.featurePct}%;height:100%;background:#f59e0b;border-radius:999px;"></div></div>
              <span style="width:48px;text-align:right;font-family:var(--font-mono);color:var(--text-muted);">n=${woA.total}</span>
            </div>
            <div class="ud-wo-bar-row">
              <span style="width:52px;font-family:var(--font-mono);color:#7dd3fc;">${woB && woB.total ? woB.featurePct + '%' : 'n=0'}</span>
              <div class="ud-wo-track"><div style="width:${woB ? woB.featurePct : 0}%;height:100%;background:#38bdf8;border-radius:999px;"></div></div>
              <span style="width:48px;text-align:right;font-family:var(--font-mono);color:var(--text-muted);">n=${woB ? woB.total : 0}</span>
            </div>
          </div>`;
      }).join('');

      const renderCaseCol = (title, list, color) => `
        <div style="display:flex;flex-direction:column;gap:5px;">
          <div style="font-size:11.5px;font-weight:600;color:${color};">${esc(title)}</div>
          ${list.slice(0, 10).map((cm) => `
            <div class="ud-mini-row">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                <span class="txg" style="font-size:14px;color:var(--text-primary);margin-right:5px;">${esc(cm.form)}</span>
                ${cm.translit ? `<span class="ipa" style="font-size:10.5px;color:var(--text-muted);margin-right:4px;">${esc(cm.translit)}</span>` : ''}
                ${cm.gloss ? `<span style="font-size:10.5px;color:var(--text-muted);">${esc(cm.gloss.split(/[;,]/)[0].slice(0, 12))}</span>` : ''}
              </span>
              <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted);flex-shrink:0;">${cm.count} (${cm.pct}%)</span>
            </div>`).join('') || `<div style="font-size:11px;color:var(--text-muted);">—</div>`}
        </div>`;

      const renderFrameCol = (title, list, color) => `
        <div style="display:flex;flex-direction:column;gap:5px;">
          <div style="font-size:11.5px;font-weight:600;color:${color};">${esc(title)}</div>
          ${list.slice(0, 10).map((vf) => `
            <div class="ud-mini-row">
              <code style="font-size:11px;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(vf.frame)}</code>
              <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted);flex-shrink:0;">${vf.count} (${vf.pct}%)</span>
            </div>`).join('') || `<div style="font-size:11px;color:var(--text-muted);">—</div>`}
        </div>`;

      const renderDiffRow = (row, clickable) => {
        const dCol = row.deltaPct > 0 ? '#34d399' : row.deltaPct < 0 ? '#fb7185' : 'var(--text-muted)';
        const deltaStr = row.deltaPct > 0 ? '+' + row.deltaPct + '%' : row.deltaPct + '%';
        const inner = `
          <code style="font-weight:600;color:var(--text-primary);">${esc(row.tag)}</code>
          <span style="font-family:var(--font-mono);font-size:11px;color:#fcd34d;">${row.pctA}% <span style="color:var(--text-muted);">(${row.countA})</span></span>
          <span style="font-family:var(--font-mono);font-size:11px;color:#7dd3fc;">${row.pctB}% <span style="color:var(--text-muted);">(${row.countB})</span></span>
          <span style="font-family:var(--font-mono);font-size:11px;text-align:right;color:${dCol};">${deltaStr}</span>`;
        return clickable
          ? `<button type="button" class="ud-diff-row is-clickable" onclick="window.VyutpattiUd.jumpDeprel('${esc(a.treebankId)}','${esc(row.tag)}')">${inner}</button>`
          : `<div class="ud-diff-row">${inner}</div>`;
      };

      bodyHtml = `
        <div class="ud-kpi-grid">
          ${kpis.map((k) => `
            <div class="glass-box" style="padding:12px 14px;">
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px;">${esc(k.lbl)}</div>
              <div style="display:flex;align-items:baseline;justify-content:space-between;font-family:var(--font-mono);">
                <span style="font-size:14px;font-weight:600;color:#fcd34d;">${k.va}</span>
                <span style="font-size:10px;color:var(--text-muted);">vs</span>
                <span style="font-size:14px;font-weight:600;color:#7dd3fc;">${k.vb}</span>
              </div>
            </div>`).join('')}
        </div>

        <div class="glass-box" style="margin-top:14px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
            <strong style="font-size:13.5px;color:var(--text-primary);">${esc(t('八維語序類型學對比（Word-Order Profile）', '8-Dimensional Word-Order Profile'))}</strong>
            <div style="display:flex;gap:14px;font-size:11.5px;">
              <span style="color:#fcd34d;">■ ${esc(t(a.shortName, a.shortEn))}</span>
              <span style="color:#7dd3fc;">■ ${esc(t(b.shortName, b.shortEn))}</span>
            </div>
          </div>
          <div class="two-col" style="gap:16px;">${woHtml}</div>
        </div>

        <div class="two-col" style="margin-top:14px;gap:14px;">
          <div class="glass-box">
            <div style="font-size:12.5px;font-weight:600;color:var(--text-primary);margin-bottom:10px;">${esc(t('高頻格標記／介詞分布（deprel = case）', 'Top Case Markers / Adpositions (deprel = case)'))}</div>
            <div class="two-col" style="gap:12px;">
              ${renderCaseCol(t(a.shortName, a.shortEn), a.topCaseMarkers, '#fcd34d')}
              ${renderCaseCol(t(b.shortName, b.shortEn), b.topCaseMarkers, '#7dd3fc')}
            </div>
          </div>
          <div class="glass-box">
            <div style="font-size:12.5px;font-weight:600;color:var(--text-primary);margin-bottom:10px;">${esc(t('高頻動詞論元結構框架（Verb Argument Frames）', 'Top Verb Argument Frames'))}</div>
            <div class="two-col" style="gap:12px;">
              ${renderFrameCol(t(a.shortName, a.shortEn), a.topVerbFrames, '#fcd34d')}
              ${renderFrameCol(t(b.shortName, b.shortEn), b.topVerbFrames, '#7dd3fc')}
            </div>
          </div>
        </div>

        <div class="two-col" style="margin-top:14px;gap:14px;">
          <div class="glass-box">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
              <strong style="font-size:12.5px;color:var(--text-primary);">${esc(t('依存關係分布對比 (DEPREL · 點擊即檢索)', 'DEPREL Distribution (Click to Search)'))}</strong>
              <span style="font-size:10.5px;color:var(--text-muted);">Δ = A − B</span>
            </div>
            <div style="max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;">
              ${deprelDiff.map((r) => renderDiffRow(r, true)).join('')}
            </div>
          </div>
          <div class="glass-box">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
              <strong style="font-size:12.5px;color:var(--text-primary);">${esc(t('詞性分布對比 (UPOS)', 'UPOS Distribution'))}</strong>
              <span style="font-size:10.5px;color:var(--text-muted);">Δ = A − B</span>
            </div>
            <div style="max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;">
              ${uposDiff.map((r) => renderDiffRow(r, false)).join('')}
            </div>
          </div>
        </div>`;
    }

    return `
      <div class="glass-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;flex:1;">
          <select class="glass-select" style="min-width:210px;border-color:rgba(245,158,11,0.4);color:#fde68a;" onchange="window.VyutpattiUd.setComparePair(this.value, null)">${optsA}</select>
          <span style="color:var(--text-muted);">⇄</span>
          <select class="glass-select" style="min-width:210px;border-color:rgba(56,189,248,0.4);color:#bae6fd;" onchange="window.VyutpattiUd.setComparePair(null, this.value)">${optsB}</select>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <button type="button" class="mini-act" onclick="window.VyutpattiUd.setComparePair('txg_lotus','txg_avatamsaka')">${esc(t('法華經 vs. 華嚴經', 'Lotus vs. Avataṃsaka'))}</button>
          <button type="button" class="mini-act" onclick="window.VyutpattiUd.setComparePair('txg_mica','lzh_kyoto')">${esc(t('西夏語 vs. 古漢語', 'Tangut vs. Classical Zh'))}</button>
          <button type="button" class="mini-act" onclick="window.VyutpattiUd.setComparePair('txg_mica','sa_ufal')">${esc(t('西夏語 vs. 梵語', 'Tangut vs. Sanskrit'))}</button>
        </div>
      </div>
      ${bodyHtml}`;
  }

  function renderTreeTab() {
    const sent = STATE.activeSentence;
    const poolLen = Math.max(STATE.treePool.length, 1);

    const uploadPanelHtml = STATE.uploadOpen
      ? `<div class="glass-box" style="margin-bottom:14px;border-color:var(--border-accent);background:rgba(231,201,138,0.045);display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:12.5px;color:var(--accent);">${esc(t('匯入自訂 Universal Dependencies (.conllu) 樹庫（如古典藏語、嘉絨語或 ArboratorGrew 校勘結果）', 'Import Custom Universal Dependencies (.conllu) Treebank'))}</strong>
            <label class="mini-act" style="cursor:pointer;">
              ↥ ${esc(t('選擇 .conllu 檔案', 'Choose .conllu File'))}
              <input type="file" accept=".conllu,.txt" style="display:none;" onchange="window.VyutpattiUd.onUploadConlluFile(this)" />
            </label>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;">
            <input id="ud-up-name" class="glass-input" style="padding:6px 10px;font-size:12px;" value="${esc(STATE.uploadName)}" placeholder="${esc(t('樹庫名稱（如：古典藏語 UD 樹庫）', 'Treebank name'))}" oninput="window.VyutpattiUd.setUploadField('uploadName', this.value)" />
            <input id="ud-up-lang" class="glass-input" style="padding:6px 10px;font-size:12px;" value="${esc(STATE.uploadLang)}" placeholder="${esc(t('語言（如：Classical Tibetan）', 'Language'))}" oninput="window.VyutpattiUd.setUploadField('uploadLang', this.value)" />
            <input id="ud-up-fam" class="glass-input" style="padding:6px 10px;font-size:12px;" value="${esc(STATE.uploadFamily)}" placeholder="${esc(t('語系（如：Sino-Tibetan / Tibetic）', 'Family'))}" oninput="window.VyutpattiUd.setUploadField('uploadFamily', this.value)" />
          </div>
          <textarea id="ud-up-text" class="glass-textarea" style="min-height:90px;font-family:var(--font-mono);font-size:11.5px;" placeholder="${esc(t('或直接貼上標準 10 欄 CoNLL-U 句法樹內容…', 'Or paste standard 10-column CoNLL-U content…'))}" oninput="window.VyutpattiUd.setUploadField('uploadText', this.value)">${esc(STATE.uploadText)}</textarea>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:11.5px;color:var(--text-secondary);">${esc(STATE.uploadFeedback)}</span>
            <button type="button" class="btn-glass primary" onclick="window.VyutpattiUd.submitCustomTreebank()">↥ ${esc(t('解析並加入句法庫', 'Parse & Add Treebank'))}</button>
          </div>
        </div>`
      : '';

    let treeBodyHtml = '';
    if (!sent) {
      treeBodyHtml = `<div class="empty-state">${esc(t('請先於「Grew-match 檢索」分頁點選任一句子的「繪製依存句法樹」。', 'Select any sentence in Grew-match Search to render its dependency tree.'))}</div>`;
    } else {
      const rendered = buildDependencySvg(sent, STATE.activeHighlights);
      const selTok = sent.tokens.find((x) => x.id === STATE.selectedTokenId) || null;
      const inspectorHtml = selTok
        ? `<div style="margin-top:12px;border-radius:10px;padding:10px 14px;background:rgba(231,201,138,0.07);border:1px solid var(--border-accent);display:flex;flex-wrap:wrap;align-items:center;gap:14px;font-size:12px;">
            <strong class="txg" style="color:var(--accent);font-size:16px;">#${selTok.id} ${esc(selTok.form)}</strong>
            <span><strong style="color:var(--text-muted);">UPOS:</strong> ${esc(selTok.upos)}</span>
            <span><strong style="color:var(--text-muted);">HEAD → DEPREL:</strong> #${selTok.head} — <code style="color:#34d399;">${esc(selTok.deprel)}</code></span>
            ${selTok.translit ? `<span><strong style="color:var(--text-muted);">LTranslit:</strong> <span class="ipa">${esc(selTok.translit)}</span></span>` : ''}
            ${selTok.gloss ? `<span><strong style="color:var(--text-muted);">Gloss:</strong> ${esc(selTok.gloss)}</span>` : ''}
            ${selTok.featsRaw && selTok.featsRaw !== '_' ? `<span><strong style="color:var(--text-muted);">FEATS:</strong> <code style="color:#c084fc;">${esc(selTok.featsRaw)}</code></span>` : ''}
            ${hasTangut(selTok.form) ? `<button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiWeb && window.VyutpattiWeb.lookup('${esc(selTok.form).replace(/'/g, "\\'")}')">${esc(t('查辭書 →', 'Look up →'))}</button>` : ''}
          </div>`
        : '';

      const parallelHtml = (sent.textLzh || sent.textEn || sent.textZh)
        ? `<div style="margin-top:12px;border-radius:10px;padding:10px 14px;background:rgba(255,255,255,0.03);border:1px solid var(--border-hairline);font-size:12px;display:flex;flex-direction:column;gap:4px;">
            ${sent.textLzh ? `<div><span class="micro-badge" style="color:#fcd34d;margin-right:6px;">漢文平行對照</span><span>${esc(sent.textLzh)}</span></div>` : ''}
            ${sent.textEn ? `<div><span class="micro-badge" style="color:#7dd3fc;margin-right:6px;">EN</span><span style="color:var(--text-secondary);">${esc(sent.textEn)}</span></div>` : ''}
            ${sent.textZh ? `<div><span class="micro-badge" style="color:#34d399;margin-right:6px;">ZH</span><span style="color:var(--text-secondary);">${esc(sent.textZh)}</span></div>` : ''}
          </div>`
        : '';

      treeBodyHtml = `
        <div class="glass-box">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:11.5px;">
              <button type="button" class="mini-act ${STATE.paperMode ? 'is-active' : ''}" onclick="window.VyutpattiUd.toggleTreeOpt('paperMode')">
                ${STATE.paperMode ? '☀ ' + esc(t('論文白底模式', 'Paper White Mode')) : '☾ ' + esc(t('暗黑閱讀模式', 'Dark Reading Mode'))}
              </button>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:var(--text-secondary);">
                <input type="checkbox"${STATE.showTranslit ? ' checked' : ''} onchange="window.VyutpattiUd.toggleTreeOpt('showTranslit')" /> ${esc(t('擬音 (LTranslit)', 'Translit'))}
              </label>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:var(--text-secondary);">
                <input type="checkbox"${STATE.showGloss ? ' checked' : ''} onchange="window.VyutpattiUd.toggleTreeOpt('showGloss')" /> ${esc(t('詞義 (Gloss)', 'Gloss'))}
              </label>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:var(--text-secondary);">
                <input type="checkbox"${STATE.showPunctArcs ? ' checked' : ''} onchange="window.VyutpattiUd.toggleTreeOpt('showPunctArcs')" /> ${esc(t('標點弧線', 'Punct Arcs'))}
              </label>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
              <button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiUd.downloadSvg()">↓ ${esc(t('匯出 SVG', 'Export SVG'))}</button>
              <button type="button" class="mini-act" style="color:#60a5fa;" onclick="window.VyutpattiUd.downloadPng()">↓ ${esc(t('匯出 PNG (2×)', 'Export PNG'))}</button>
              <button type="button" class="mini-act" style="color:#c084fc;" onclick="window.VyutpattiUd.copyLatex(this)">LaTeX tikz</button>
              <button type="button" class="mini-act" style="color:#34d399;" onclick="window.VyutpattiUd.copyConllu(this)">${esc(t('複製 CoNLL-U', 'Copy CoNLL-U'))}</button>
              <a class="mini-act" href="https://arborator.grew.fr/" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">ArboratorGrew ↗</a>
            </div>
          </div>

          <div style="width:100%;overflow-x:auto;border-radius:12px;border:1px solid ${STATE.paperMode ? '#e5e7eb' : 'var(--border-hairline)'};background:${STATE.paperMode ? '#ffffff' : '#111115'};">
            ${rendered.svg}
          </div>

          ${parallelHtml}
          ${inspectorHtml}

          <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-hairline);">
            <button type="button" class="mini-act" onclick="window.VyutpattiUd.toggleTreeOpt('showRawConllu')">
              ${STATE.showRawConllu ? esc(t('▾ 隱藏原始 CoNLL-U 十欄資料', '▾ Hide Raw CoNLL-U')) : esc(t('▸ 展開原始 CoNLL-U 十欄資料（相容 ConlluEditor / ArboratorGrew）', '▸ Show Raw 10-Col CoNLL-U'))}
            </button>
            ${STATE.showRawConllu ? `<pre class="ud-raw-conllu">${esc(sent.rawConllu)}</pre>` : ''}
          </div>
        </div>`;
    }

    return `
      <div class="glass-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="mini-act" ${STATE.treePool.length <= 1 ? 'disabled' : ''} onclick="window.VyutpattiUd.navigateTree(-1)">←</button>
          <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-primary);">${sent ? esc(`${sent.sentId} (${STATE.treeIdx + 1} / ${poolLen})`) : esc(t('尚未選擇句子', 'No sentence selected'))}</span>
          <button type="button" class="mini-act" ${STATE.treePool.length <= 1 ? 'disabled' : ''} onclick="window.VyutpattiUd.navigateTree(1)">→</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiUd.exportTreebankConllu()">↓ ${esc(t('匯出整庫 .conllu', 'Export Treebank .conllu'))}</button>
          <button type="button" class="mini-act ${STATE.uploadOpen ? 'is-active' : ''}" onclick="window.VyutpattiUd.toggleUpload()">↥ ${esc(t('匯入自訂 .conllu 樹庫', 'Import Custom .conllu'))}</button>
          <a class="mini-act" href="https://universal.grew.fr/" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Grew-match Web ↗</a>
        </div>
      </div>
      ${uploadPanelHtml}
      ${treeBodyHtml}`;
  }

  function renderCrossTab() {
    if (STATE.crossLoading || !STATE.crossData) {
      return `<div class="empty-state">${esc(STATE.crossProgress || t('正在彙算全語系 Universal Dependencies 句法類型學矩陣…', 'Computing cross-linguistic UD typology matrix across all treebanks…'))}</div>`;
    }
    const { metrics, treebanks } = STATE.crossData;
    const rowsHtml = treebanks.map((tb) => {
      const isTxg = tb.treebankId === 'txg_mica';
      const cells = tb.wordOrder.map((wo) => {
        if (!wo.total) return `<td style="text-align:center;color:var(--text-muted);font-family:var(--font-mono);">—</td>`;
        const col = wo.featurePct >= 75 ? '#34d399' : wo.featurePct >= 40 ? '#e7c98a' : '#60a5fa';
        return `<td style="text-align:center;">
          <div style="font-family:var(--font-mono);font-size:11.5px;font-weight:600;color:var(--text-primary);">${wo.featurePct}%</div>
          <div style="width:52px;height:5px;border-radius:999px;background:rgba(255,255,255,0.1);margin:3px auto 0;overflow:hidden;">
            <div style="width:${wo.featurePct}%;height:100%;background:${col};border-radius:999px;"></div>
          </div>
        </td>`;
      }).join('');
      return `<tr${isTxg ? ' style="background:rgba(231,201,138,0.06);"' : ''}>
        <td><div style="font-weight:600;color:var(--text-primary);">${esc(t(tb.shortName, tb.shortEn))}</div><div style="font-size:10.5px;color:var(--text-muted);">${esc(tb.family)}</div></td>
        <td style="text-align:right;font-family:var(--font-mono);color:var(--text-muted);">${tb.sentenceCount.toLocaleString()}</td>
        ${cells}
        <td style="text-align:right;">${!isTxg ? `<button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiUd.compareAgainstTangut('${esc(tb.treebankId)}')">${esc(t('與西夏對比', 'vs Tangut'))}</button>` : ''}</td>
      </tr>`;
    }).join('');

    const cardsHtml = treebanks.map((tb) => `
      <div class="glass-box" style="padding:12px 14px;display:flex;flex-direction:column;gap:6px;">
        <div style="font-size:12.5px;font-weight:600;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(t(tb.shortName, tb.shortEn))}</div>
        <div class="ud-mini-row"><span>${esc(t('平均句長', 'Avg Len'))}</span><span style="font-family:var(--font-mono);color:var(--text-primary);">${tb.avgSentenceLength} ${esc(t('詞', 'tok'))}</span></div>
        <div class="ud-mini-row"><span>${esc(t('平均依存距離 (MDD)', 'MDD'))}</span><span style="font-family:var(--font-mono);color:#fcd34d;">${tb.meanDependencyDistance}</span></div>
        <div class="ud-mini-row"><span>${esc(t('中心語後置率', 'Head-Final'))}</span><span style="font-family:var(--font-mono);color:#34d399;">${tb.headFinalRatio}%</span></div>
        <div class="ud-mini-row"><span>${esc(t('非投射句比例', 'Non-Proj.'))}</span><span style="font-family:var(--font-mono);color:#7dd3fc;">${tb.nonProjectiveRatio}%</span></div>
      </div>`).join('');

    return `
      <div class="glass-box" style="margin-bottom:14px;">
        <div style="margin-bottom:12px;">
          <strong style="font-size:14px;color:var(--text-primary);">${esc(t('跨語言 Universal Dependencies 語序類型學矩陣', 'Cross-Linguistic Universal Dependencies Word-Order Matrix'))}</strong>
          <p style="margin:4px 0 0;font-size:11.5px;color:var(--text-muted);">${esc(t('統一採用 UD 標籤集（UPOS / DEPREL），直接量化西夏語、古漢語、現代漢語、梵語、巴利語及自訂藏語／漢藏樹庫之語序傾向（數值為該類型學特徵之占比 %）。', 'Quantifies syntactic word-order profiles uniformly across Tangut, Classical Chinese, Modern Chinese, Sanskrit, Pāli, and custom uploaded treebanks.'))}</p>
        </div>
        <div class="table-scroll">
          <table class="bench-table" style="min-width:740px;">
            <thead>
              <tr>
                <th>${esc(t('語言／樹庫', 'Language / Treebank'))}</th>
                <th style="text-align:right;">${esc(t('句數', 'Sents'))}</th>
                ${metrics.map((m) => `<th style="text-align:center;">${esc(m.featureName)}</th>`).join('')}
                <th style="text-align:right;">${esc(t('操作', 'Action'))}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>

      <div class="glass-box">
        <strong style="font-size:13.5px;color:var(--text-primary);display:block;margin-bottom:12px;">${esc(t('句法結構複雜度與中心語方向對照', 'Structural Complexity & Head-Directionality'))}</strong>
        <div class="ud-kpi-grid">${cardsHtml}</div>
      </div>`;
  }

  /* ==================== Main Shell Renderer ==================== */

  function render() {
    const root = document.getElementById('ud-workbench-root');
    if (!root) return;
    const defs = allTreebankDefs();

    const pillsHtml = defs.map((def) => {
      const active = STATE.selectedTb === def.id && STATE.tab === 'search';
      return `<span class="ud-tb-pill${active ? ' is-active' : ''}">
        <button type="button" onclick="window.VyutpattiUd.clickPill('${def.id}')" title="${esc(def.description)}">
          <span class="ud-tb-dot" style="background:${defDotColor(def)};"></span>
          <span>${esc(t(def.shortName, def.shortEn || def.shortName))}</span>
          <span class="ud-tb-cnt">${defSentenceCount(def)}${esc(t('句', ''))}</span>
        </button>
        ${def.source === 'custom' ? `<button type="button" class="ud-tb-del" onclick="window.VyutpattiUd.deleteCustom('${def.id}')" title="${esc(t('移除自訂樹庫', 'Remove'))}">✕</button>` : ''}
      </span>`;
    }).join('');

    let tabBody = '';
    if (STATE.tab === 'search') tabBody = renderSearchTab();
    else if (STATE.tab === 'compare') tabBody = renderCompareTab();
    else if (STATE.tab === 'tree') tabBody = renderTreeTab();
    else if (STATE.tab === 'cross') tabBody = renderCrossTab();

    root.innerHTML = `
      <div class="conv-header">
        <div>
          <div class="conv-eyebrow">
            <span>⑂ UNIVERSAL DEPENDENCIES · GREW-MATCH · COMPARATIVE SINO-TIBETAN SYNTAX</span>
          </div>
          <h2 class="ws-title" style="margin:4px 0 4px;">${esc(t('句法檢索、統計與依存樹視覺化', 'UD Syntax Search, Statistics & Dependency Trees'))}</h2>
          <p class="ws-sub" style="margin:0;">${esc(t('支援 Grew-match 模式檢索、西夏兩部佛經句法差異統計、論文級 SVG／LaTeX 依存句法樹繪製，以及漢藏語系與梵巴經典跨語言 UD 類型學比對。', 'Grew-match structural search, dual-sūtra syntactic divergence statistics, publication-grade SVG/LaTeX dependency trees, and cross-linguistic Sino-Tibetan / Indic UD typology.'))}</p>
        </div>

        <div class="lang-seg" role="tablist" aria-label="UD Workbench Tabs">
          <button type="button" class="${STATE.tab === 'search' ? 'is-active' : ''}" onclick="window.VyutpattiUd.setTab('search')">${esc(t('Grew-match 檢索', 'Grew-match'))}</button>
          <button type="button" class="${STATE.tab === 'compare' ? 'is-active' : ''}" onclick="window.VyutpattiUd.setTab('compare')">${esc(t('佛經對比統計', 'Compare'))}</button>
          <button type="button" class="${STATE.tab === 'tree' ? 'is-active' : ''}" onclick="window.VyutpattiUd.setTab('tree')">${esc(t('依存樹視覺化', 'Tree'))}</button>
          <button type="button" class="${STATE.tab === 'cross' ? 'is-active' : ''}" onclick="window.VyutpattiUd.setTab('cross')">${esc(t('跨語言比對', 'Cross-Ling'))}</button>
        </div>
      </div>

      <div class="ud-tb-strip">
        ${pillsHtml}
        <button type="button" class="ud-import-pill" onclick="window.VyutpattiUd.openUpload()">↥ ${esc(t('匯入 .conllu 樹庫', 'Import .conllu'))}</button>
      </div>

      ${tabBody}`;
  }

  /* ==================== Async Controllers ==================== */

  async function runSearch() {
    STATE.searching = true;
    STATE.searchError = '';
    render();
    try {
      const sents = await loadTreebank(STATE.selectedTb);
      const res = searchSentences(sents, {
        grewQuery: STATE.grewQuery,
        headUpos: STATE.headUpos,
        depUpos: STATE.depUpos,
        deprel: STATE.deprel,
        order: STATE.orderFilter,
        keyword: STATE.keyword,
        limit: 80,
      });
      STATE.searchResult = res;
      if (res.parseError) STATE.searchError = res.parseError;
      if (res.matches.length) {
        STATE.treePool = res.matches;
        if (!STATE.activeSentence || STATE.activeSentence.treebankId !== STATE.selectedTb) {
          STATE.activeSentence = res.matches[0];
          STATE.activeHighlights = res.matches[0].highlightedTokenIds || {};
          STATE.treeIdx = 0;
          STATE.selectedTokenId = null;
        }
      }
    } catch (err) {
      STATE.searchError = t('載入樹庫失敗：', 'Failed to load treebank: ') + (err && err.message ? err.message : err);
    } finally {
      STATE.searching = false;
      render();
    }
  }

  async function runCompare(aId, bId) {
    STATE.compareA = aId || STATE.compareA;
    STATE.compareB = bId || STATE.compareB;
    STATE.comparing = true;
    STATE.compareData = null;
    render();
    try {
      const [a, b] = await Promise.all([computeStats(STATE.compareA), computeStats(STATE.compareB)]);
      STATE.compareData = {
        a,
        b,
        deprelDiff: diffDistributions(a.deprelDistribution, b.deprelDistribution),
        uposDiff: diffDistributions(a.uposDistribution, b.uposDistribution),
      };
    } catch (err) {
      STATE.searchError = String(err && err.message ? err.message : err);
    } finally {
      STATE.comparing = false;
      render();
    }
  }

  async function loadCrossLinguistic() {
    STATE.crossLoading = true;
    STATE.crossProgress = t('正在載入五語 UD 樹庫（西夏語、古漢語、現代漢語、梵語、巴利語）…', 'Loading 5 UD treebanks (Tangut, Classical Zh, Modern Zh, Sanskrit, Pāli)…');
    render();
    try {
      const ids = ['txg_mica', 'lzh_kyoto', 'zh_gsd', 'sa_ufal', 'pi_palicanon'].concat(CUSTOM_DEFS.map((d) => d.id));
      const treebanks = [];
      for (let i = 0; i < ids.length; i++) {
        const def = findDef(ids[i]);
        STATE.crossProgress = t(`正在計算 (${i + 1}/${ids.length})：${def.shortName}…`, `Computing (${i + 1}/${ids.length}): ${def.shortEn || def.shortName}…`);
        render();
        treebanks.push(await computeStats(ids[i]));
      }
      STATE.crossData = {
        metrics: treebanks[0].wordOrder.map((m) => ({ key: m.key, featureName: m.featureName })),
        treebanks,
      };
    } finally {
      STATE.crossLoading = false;
      render();
    }
  }

  async function init() {
    if (!STATE.initialized) {
      STATE.initialized = true;
      await runSearch();
    } else {
      render();
    }
  }

  window.VyutpattiUd = {
    init,
    render,
    setTab(next) {
      STATE.tab = next;
      render();
      if (next === 'compare' && !STATE.compareData) void runCompare();
      else if (next === 'cross' && !STATE.crossData) void loadCrossLinguistic();
    },
    clickPill(tbId) {
      STATE.selectedTb = tbId;
      if (STATE.tab !== 'search') STATE.tab = 'search';
      void runSearch();
    },
    selectTreebank(tbId) {
      STATE.selectedTb = tbId;
      void runSearch();
    },
    applyPreset(idx) {
      const p = GREW_PRESETS[idx];
      if (!p) return;
      STATE.grewQuery = p.query;
      STATE.headUpos = '';
      STATE.depUpos = '';
      STATE.deprel = '';
      STATE.orderFilter = 'any';
      void runSearch();
    },
    onGrewInput(val) {
      STATE.grewQuery = val;
    },
    setFilter(key, val) {
      STATE[key] = val;
      STATE.grewQuery = '';
      void runSearch();
    },
    setKeyword(val) {
      STATE.keyword = val;
    },
    runSearch,
    inspectTree(idx) {
      const m = STATE.searchResult && STATE.searchResult.matches[idx];
      if (!m) return;
      STATE.activeSentence = m;
      STATE.activeHighlights = m.highlightedTokenIds || {};
      STATE.treeIdx = idx;
      STATE.selectedTokenId = null;
      STATE.tab = 'tree';
      render();
    },
    navigateTree(delta) {
      if (STATE.treePool.length <= 1) return;
      const nextIdx = (STATE.treeIdx + delta + STATE.treePool.length) % STATE.treePool.length;
      const item = STATE.treePool[nextIdx];
      STATE.treeIdx = nextIdx;
      STATE.activeSentence = item;
      STATE.activeHighlights = item.highlightedTokenIds || {};
      STATE.selectedTokenId = null;
      render();
    },
    selectToken(tokId) {
      STATE.selectedTokenId = STATE.selectedTokenId === tokId ? null : tokId;
      render();
    },
    toggleTreeOpt(key) {
      STATE[key] = !STATE[key];
      render();
    },
    setComparePair(a, b) {
      void runCompare(a || STATE.compareA, b || STATE.compareB);
    },
    compareAgainstTangut(tbId) {
      STATE.tab = 'compare';
      void runCompare('txg_mica', tbId);
    },
    jumpDeprel(tbId, rel) {
      STATE.selectedTb = tbId;
      STATE.grewQuery = `pattern { H; D; H -[${rel}]-> D }`;
      STATE.deprel = rel;
      STATE.tab = 'search';
      void runSearch();
    },
    openUpload() {
      STATE.tab = 'tree';
      STATE.uploadOpen = true;
      render();
    },
    toggleUpload() {
      STATE.uploadOpen = !STATE.uploadOpen;
      render();
    },
    setUploadField(key, val) {
      STATE[key] = val;
    },
    async onUploadConlluFile(inp) {
      const f = inp && inp.files && inp.files[0];
      if (!f) return;
      STATE.uploadText = await f.text();
      if (!STATE.uploadName.trim()) STATE.uploadName = f.name.replace(/\.conllu$/i, '');
      render();
    },
    submitCustomTreebank() {
      const name = STATE.uploadName.trim();
      const text = STATE.uploadText.trim();
      if (!name || !text) {
        STATE.uploadFeedback = t('✗ 請填寫樹庫名稱並提供 CoNLL-U 內容。', '✗ Please provide a name and CoNLL-U content.');
        render();
        return;
      }
      const id = 'custom_' + Date.now().toString(36);
      const sents = parseConllu(text, id);
      if (!sents.length) {
        STATE.uploadFeedback = t('✗ 無法解析有效的 CoNLL-U 句法樹（需標準 10 欄 Tab 分隔格式）。', '✗ Could not parse valid 10-column CoNLL-U sentences.');
        render();
        return;
      }
      const def = {
        id,
        name,
        shortName: name.slice(0, 22),
        shortEn: name.slice(0, 22),
        language: STATE.uploadLang.trim() || 'Custom',
        languageCode: 'und',
        family: STATE.uploadFamily.trim() || 'Custom / User Treebank',
        description: `使用者匯入自訂樹庫（${sents.length} 句）`,
        source: 'custom',
        expectedCount: sents.length,
      };
      CUSTOM_DEFS.push(def);
      CACHE_SENTENCES.set(id, sents);
      STATE.crossData = null;
      STATE.selectedTb = id;
      STATE.uploadFeedback = t(`✓ 已匯入「${name}」（${sents.length} 句），已加入檢索與跨語言比對！`, `✓ Imported "${name}" (${sents.length} sentences)!`);
      STATE.uploadName = '';
      STATE.uploadText = '';
      STATE.grewQuery = '';
      void runSearch();
    },
    deleteCustom(id) {
      const idx = CUSTOM_DEFS.findIndex((d) => d.id === id);
      if (idx >= 0) CUSTOM_DEFS.splice(idx, 1);
      CACHE_SENTENCES.delete(id);
      CACHE_STATS.delete(id);
      STATE.crossData = null;
      if (STATE.selectedTb === id) STATE.selectedTb = 'txg_mica';
      render();
    },
    async exportTreebankConllu() {
      const sents = await loadTreebank(STATE.selectedTb);
      const content = sents.map((s) => s.rawConllu).join('\n\n') + '\n';
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${STATE.selectedTb}.conllu`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    downloadSvg() {
      const svg = document.getElementById('ud-active-svg');
      if (!svg || !STATE.activeSentence) return;
      const src = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${src}`], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${STATE.activeSentence.sentId}-tree.svg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    downloadPng() {
      const svg = document.getElementById('ud-active-svg');
      if (!svg || !STATE.activeSentence) return;
      const w = Number(svg.getAttribute('width')) || 800;
      const h = Number(svg.getAttribute('height')) || 300;
      const src = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([src], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.scale(scale, scale);
          ctx.fillStyle = STATE.paperMode ? '#ffffff' : '#111115';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0);
          const a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = `${STATE.activeSentence.sentId}-tree-2x.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        URL.revokeObjectURL(url);
      };
      img.src = url;
    },
    copyLatex(btn) {
      if (!STATE.activeSentence || !window.VyutpattiWeb) return;
      window.VyutpattiWeb.copy(generateTikzDependency(STATE.activeSentence), btn);
    },
    copyConllu(btn) {
      if (!STATE.activeSentence || !window.VyutpattiWeb) return;
      window.VyutpattiWeb.copy(STATE.activeSentence.rawConllu, btn);
    },
  };
})();
