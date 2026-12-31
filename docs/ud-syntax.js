/* ============================================================================
   Vyutpatti Online UD Syntax & Dependency Tree Workbench (Zero-Backend)
   - Lazy-loads 5 open-source Universal Dependencies CoNLL-U treebanks (.gz):
     UD_Tangut-MiCA (503), Classical Chinese (Kyoto), Modern Chinese (GSD),
     Sanskrit (UFAL), and Pali (PaliCanon).
   - Supports Grew-match structural pattern queries, keyword/subcorpus filtering,
     word-order typology metrics, clickable SVG dependency trees, and 1-click
     CoNLL-U / SVG export.
   ============================================================================ */
(function () {
  'use strict';

  const TREEBANKS = [
    { id: 'txg_mica', file: 'ud/txg_mica.conllu.gz', zh: '西夏語 UD_Tangut-MiCA (503)', en: 'Tangut UD_Tangut-MiCA (503)' },
    { id: 'lzh_kyoto', file: 'ud/lzh_kyoto.conllu.gz', zh: '古漢語 UD_Classical_Chinese', en: 'Classical Chinese (Kyoto)' },
    { id: 'zh_gsd', file: 'ud/zh_gsd.conllu.gz', zh: '現代漢語 UD_Chinese-GSD', en: 'Modern Chinese (GSD)' },
    { id: 'sa_ufal', file: 'ud/sa_ufal.conllu.gz', zh: '梵語 UD_Sanskrit-UFAL', en: 'Sanskrit (UFAL)' },
    { id: 'pi_palicanon', file: 'ud/pi_palicanon.conllu.gz', zh: '巴利語 UD_Pali-PaliCanon', en: 'Pāli (PaliCanon)' },
  ];

  const PRESETS = [
    { zh: 'OV 動詞論元 (obj)', en: 'OV Direct Object', query: 'pattern { H [upos=VERB]; D [upos=NOUN|PRON]; H -[obj]-> D }' },
    { zh: '後置格標記 (N-ADP)', en: 'Postpositional Case', query: 'pattern { N [upos=NOUN|PRON]; P [upos=ADP]; N -[case]-> P }' },
    { zh: '形容詞修飾 (amod)', en: 'Adjectival Mod', query: 'pattern { N [upos=NOUN]; A [upos=ADJ]; N -[amod]-> A }' },
    { zh: '領屬修飾 (nmod)', en: 'Nominal Mod (nmod)', query: 'pattern { H [upos=NOUN]; M [upos=NOUN|PRON]; H -[nmod]-> M }' },
    { zh: '斜格＋格標記', en: 'Oblique + Case', query: 'pattern { V [upos=VERB]; O [upos=NOUN|PRON]; C [upos=ADP]; V -[obl]-> O; O -[case]-> C }' },
    { zh: '副詞從句 (advcl)', en: 'Adverbial Clause', query: 'pattern { V [upos=VERB]; S [upos=VERB]; V -[advcl]-> S }' },
    { zh: '關係子句 (acl)', en: 'Relative Clause', query: 'pattern { N [upos=NOUN]; V [upos=VERB]; N -[acl]-> V }' },
    { zh: '指示詞語序 (det)', en: 'Determiner Order', query: 'pattern { N [upos=NOUN]; D [upos=DET]; N -[det]-> D }' },
  ];

  const UPOS_COLORS = {
    VERB: '#e7c98a',
    NOUN: '#60a5fa',
    PROPN: '#38bdf8',
    PRON: '#a78bfa',
    ADP: '#34d399',
    ADJ: '#f472b6',
    ADV: '#fb923c',
    AUX: '#facc15',
    PART: '#2dd4bf',
    CCONJ: '#c084fc',
    SCONJ: '#c084fc',
    DET: '#818cf8',
    NUM: '#fbbf24',
    PUNCT: '#71717a',
  };

  const UD_STATE = {
    tbId: 'txg_mica',
    subcorpus: 'all',
    grewQuery: '',
    textFilter: '',
    selectedIdx: 0,
    visibleLimit: 30,
    cache: new Map(),
    lastMatches: [],
    lastOrder: null,
    lastTypology: null,
    loading: false,
    inited: false,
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
    return /[\u{17000}-\u{18D7F}]/u.test(String(s || ''));
  }

  function parseKv(raw) {
    if (!raw || raw === '_') return {};
    const out = {};
    const parts = raw.split('|');
    for (let i = 0; i < parts.length; i++) {
      const eq = parts[i].indexOf('=');
      if (eq > 0) out[parts[i].slice(0, eq)] = parts[i].slice(eq + 1);
    }
    return out;
  }

  function parseConllu(content, tbId) {
    const blocks = content.replace(/\r\n/g, '\n').split(/\n\s*\n/);
    const sentences = [];
    let seq = 0;
    for (let b = 0; b < blocks.length; b++) {
      const rawBlock = blocks[b];
      const lines = rawBlock.split('\n').filter(function (l) { return l.trim().length > 0; });
      if (!lines.length) continue;
      seq += 1;
      let sentId = tbId + '#' + seq;
      let text = '';
      let textLzh = '';
      let textEn = '';
      let textZh = '';
      const tokens = [];
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.charAt(0) === '#') {
          const m = line.match(/^#\s*([A-Za-z0-9_.-]+)\s*=\s*(.*)$/);
          if (!m) continue;
          const k = m[1].toLowerCase();
          const v = m[2].trim();
          if (k === 'sent_id') sentId = v;
          else if (k === 'text') text = v;
          else if (k === 'text_lzh' || k === 'text_zh_lzh') textLzh = v;
          else if (k === 'text_en') textEn = v;
          else if (k === 'text_zh') textZh = v;
          continue;
        }
        const cols = line.split('\t');
        if (cols.length < 10 || !/^\d+$/.test(cols[0])) continue;
        const id = Number(cols[0]);
        const head = /^\d+$/.test(cols[6]) ? Number(cols[6]) : 0;
        const misc = parseKv(cols[9]);
        tokens.push({
          id: id,
          form: cols[1],
          lemma: cols[2],
          upos: cols[3],
          xpos: cols[4],
          feats: parseKv(cols[5]),
          head: head,
          deprel: cols[7],
          baseDeprel: cols[7].split(':')[0],
          translit: misc.Translit || misc.LTranslit || '',
          gloss: misc.Gloss || misc.GlossEn || '',
        });
      }
      if (!tokens.length) continue;
      if (!text) text = tokens.map(function (tk) { return tk.form; }).join(' ');
      const subcorpus = tbId === 'txg_mica'
        ? (/lotus|fahuajing|pumen/i.test(sentId) ? 'pumen' : 'huayan')
        : '';
      sentences.push({
        sentId: sentId,
        tbId: tbId,
        subcorpus: subcorpus,
        text: text,
        textLzh: textLzh,
        textEn: textEn,
        textZh: textZh,
        tokens: tokens,
        rawConllu: rawBlock.trim(),
      });
    }
    return sentences;
  }

  async function loadTreebank(tbId) {
    if (UD_STATE.cache.has(tbId)) return UD_STATE.cache.get(tbId);
    const meta = TREEBANKS.find(function (x) { return x.id === tbId; }) || TREEBANKS[0];
    const url = './webdata/' + meta.file;
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + meta.file);
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let text;
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      text = await new Response(stream).text();
    } else {
      text = new TextDecoder().decode(bytes);
    }
    const parsed = parseConllu(text, meta.id);
    UD_STATE.cache.set(meta.id, parsed);
    return parsed;
  }

  function parseClause(body) {
    const nodes = {};
    const edges = [];
    const stmts = body.split(';').map(function (s) { return s.trim(); }).filter(Boolean);
    for (let i = 0; i < stmts.length; i++) {
      const stmt = stmts[i];
      const edgeM = stmt.match(/^([A-Za-z_]\w*)\s*-\[\s*([^\]]*)\s*\]->\s*([A-Za-z_]\w*)$/);
      if (edgeM) {
        const rels = edgeM[2].trim() ? edgeM[2].split('|').map(function (r) { return r.trim(); }) : [];
        edges.push({ headVar: edgeM[1], depVar: edgeM[3], rels: rels });
        if (!nodes[edgeM[1]]) nodes[edgeM[1]] = [];
        if (!nodes[edgeM[3]]) nodes[edgeM[3]] = [];
        continue;
      }
      const nodeM = stmt.match(/^([A-Za-z_]\w*)\s*\[\s*([^\]]*)\s*\]$/);
      if (nodeM) {
        const list = nodes[nodeM[1]] || [];
        const exprs = nodeM[2].split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        for (let j = 0; j < exprs.length; j++) {
          const cm = exprs[j].match(/^([A-Za-z_][\w.]*)\s*(!?=)\s*(.+)$/);
          if (cm) {
            list.push({
              field: cm[1].toLowerCase(),
              negated: cm[2] === '!=',
              values: cm[3].split('|').map(function (v) { return v.trim().replace(/^["']|["']$/g, ''); }),
            });
          }
        }
        nodes[nodeM[1]] = list;
      }
    }
    return { nodes: nodes, edges: edges };
  }

  function tokMatches(tok, cs) {
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      const val = c.field === 'upos' ? tok.upos
        : c.field === 'lemma' ? tok.lemma
        : c.field === 'form' ? tok.form
        : c.field === 'deprel' ? tok.baseDeprel
        : (tok.feats[c.field] || '');
      const hit = c.values.indexOf(val) !== -1;
      if (c.negated ? hit : !hit) return false;
    }
    return true;
  }

  function findBindings(tokens, clause) {
    const vars = Object.keys(clause.nodes);
    if (!vars.length) return [];
    const results = [];
    const cur = {};
    function backtrack(idx) {
      if (results.length >= 6) return;
      if (idx === vars.length) {
        for (let i = 0; i < clause.edges.length; i++) {
          const e = clause.edges[i];
          const h = cur[e.headVar];
          const d = cur[e.depVar];
          if (!h || !d || d.head !== h.id) return;
          if (e.rels.length && e.rels.indexOf(d.baseDeprel) === -1 && e.rels.indexOf(d.deprel) === -1) return;
        }
        results.push(Object.assign({}, cur));
        return;
      }
      const v = vars[idx];
      const cs = clause.nodes[v];
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (!tokMatches(tok, cs)) continue;
        let used = false;
        for (const k in cur) {
          if (cur[k].id === tok.id) { used = true; break; }
        }
        if (used) continue;
        cur[v] = tok;
        backtrack(idx + 1);
        delete cur[v];
      }
    }
    backtrack(0);
    return results;
  }

  function computeTypology(sentences) {
    let tokens = 0, ov = 0, vo = 0, postp = 0, prep = 0, adjN = 0, nAdj = 0;
    for (let i = 0; i < sentences.length; i++) {
      const s = sentences[i];
      tokens += s.tokens.length;
      const byId = new Map();
      for (let j = 0; j < s.tokens.length; j++) byId.set(s.tokens[j].id, s.tokens[j]);
      for (let j = 0; j < s.tokens.length; j++) {
        const tk = s.tokens[j];
        const h = byId.get(tk.head);
        if (!h) continue;
        if (tk.baseDeprel === 'obj' && h.upos === 'VERB') {
          if (tk.id < h.id) ov++; else vo++;
        } else if (tk.baseDeprel === 'case' && tk.upos === 'ADP') {
          if (tk.id > h.id) postp++; else prep++;
        } else if (tk.baseDeprel === 'amod' && tk.upos === 'ADJ') {
          if (tk.id < h.id) adjN++; else nAdj++;
        }
      }
    }
    const pct = function (a, b) { return a + b > 0 ? Math.round((a / (a + b)) * 100) : 0; };
    return {
      sentences: sentences.length,
      tokens: tokens,
      ovPct: pct(ov, vo), ovTotal: ov + vo,
      postpPct: pct(postp, prep), postpTotal: postp + prep,
      adjNPct: pct(adjN, nAdj), adjNTotal: adjN + nAdj,
    };
  }

  function runSearch(sentences) {
    const q = (UD_STATE.grewQuery || '').trim();
    const patM = q.match(/pattern\s*\{([^}]*)\}/i);
    const clause = patM ? parseClause(patM[1]) : null;
    const tf = (UD_STATE.textFilter || '').trim().toLowerCase();
    const sub = UD_STATE.tbId === 'txg_mica' ? UD_STATE.subcorpus : 'all';
    const matches = [];
    let depBefore = 0, headBefore = 0;

    for (let i = 0; i < sentences.length; i++) {
      const s = sentences[i];
      if (sub !== 'all' && s.subcorpus !== sub) continue;
      if (tf) {
        const blob = (s.sentId + ' ' + s.text + ' ' + s.textZh + ' ' + s.textLzh + ' ' + s.textEn).toLowerCase();
        if (blob.indexOf(tf) === -1) continue;
      }
      if (!clause || !Object.keys(clause.nodes).length) {
        matches.push({ sentence: s, highlighted: {} });
        continue;
      }
      const bindings = findBindings(s.tokens, clause);
      if (!bindings.length) continue;
      const hi = {};
      for (const k in bindings[0]) hi[bindings[0][k].id] = k;
      for (let b = 0; b < bindings.length; b++) {
        for (let e = 0; e < clause.edges.length; e++) {
          const edge = clause.edges[e];
          const h = bindings[b][edge.headVar];
          const d = bindings[b][edge.depVar];
          if (h && d) {
            if (d.id < h.id) depBefore++; else headBefore++;
          }
        }
      }
      matches.push({ sentence: s, highlighted: hi });
    }
    const total = depBefore + headBefore;
    UD_STATE.lastMatches = matches;
    UD_STATE.lastOrder = total > 0 ? { depBefore: depBefore, headBefore: headBefore, pct: Math.round((depBefore / total) * 100) } : null;
    if (UD_STATE.selectedIdx >= matches.length) UD_STATE.selectedIdx = 0;
  }

  function renderSvgTree(match) {
    const s = match.sentence;
    const hi = match.highlighted || {};
    const toks = s.tokens;
    const colW = 86;
    const padX = 28;
    const maxSpan = toks.reduce(function (m, tk) {
      return tk.head > 0 ? Math.max(m, Math.abs(tk.id - tk.head)) : m;
    }, 1);
    const arcH = Math.min(220, Math.max(66, maxSpan * 24 + 28));
    const baseY = arcH + 26;
    const svgW = Math.max(360, toks.length * colW + padX * 2);
    const svgH = baseY + 86;

    const posX = {};
    for (let i = 0; i < toks.length; i++) {
      posX[toks[i].id] = padX + i * colW + colW / 2;
    }

    let arcs = '';
    for (let i = 0; i < toks.length; i++) {
      const tk = toks[i];
      const x2 = posX[tk.id];
      if (tk.head === 0) {
        arcs += '<line x1="' + x2 + '" y1="14" x2="' + x2 + '" y2="' + (baseY - 12) + '" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.75"/>' +
          '<text x="' + x2 + '" y="11" text-anchor="middle" font-size="9.5" fill="var(--accent)" font-family="ui-monospace,monospace">root</text>';
        continue;
      }
      const x1 = posX[tk.head];
      if (x1 == null) continue;
      const dist = Math.abs(x2 - x1);
      const h = Math.min(arcH - 8, 22 + dist * 0.28);
      const midX = (x1 + x2) / 2;
      const ctrlY = baseY - 14 - h;
      const labelY = baseY - 14 - h * 0.62;
      const isHi = Boolean(hi[tk.id] && hi[tk.head]);
      const stroke = isHi ? 'var(--accent)' : 'rgba(148,163,184,0.58)';
      const sw = isHi ? '1.9' : '1.15';
      arcs += '<path d="M ' + x1 + ' ' + (baseY - 14) + ' Q ' + midX + ' ' + ctrlY + ' ' + x2 + ' ' + (baseY - 14) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"/>' +
        '<polygon points="' + x2 + ',' + (baseY - 12) + ' ' + (x2 - 3.2) + ',' + (baseY - 19) + ' ' + (x2 + 3.2) + ',' + (baseY - 19) + '" fill="' + stroke + '"/>' +
        '<rect x="' + (midX - 24) + '" y="' + (labelY - 9) + '" width="48" height="13" rx="4" fill="var(--bg-elevated)" opacity="0.9"/>' +
        '<text x="' + midX + '" y="' + (labelY + 1) + '" text-anchor="middle" font-size="9.5" fill="' + (isHi ? 'var(--accent)' : 'var(--text-secondary)') + '" font-family="ui-monospace,monospace">' + esc(tk.deprel) + '</text>';
    }

    let nodes = '';
    for (let i = 0; i < toks.length; i++) {
      const tk = toks[i];
      const x = posX[tk.id];
      const col = UPOS_COLORS[tk.upos] || '#94a3b8';
      const varBadge = hi[tk.id];
      const clickable = hasTangut(tk.form);
      const clickAttr = clickable
        ? ' style="cursor:pointer;" onclick="window.VyutpattiWeb.lookup(\'' + esc(tk.form).replace(/'/g, "\\'") + '\')"'
        : '';
      nodes += '<g' + clickAttr + '>' +
        (varBadge
          ? '<rect x="' + (x - 36) + '" y="' + (baseY - 9) + '" width="72" height="58" rx="8" fill="rgba(231,201,138,0.12)" stroke="var(--accent)" stroke-width="1"/>'
          : '') +
        '<text x="' + x + '" y="' + (baseY + 8) + '" text-anchor="middle" font-size="' + (clickable ? '17' : '14') + '" class="' + (clickable ? 'txg' : '') + '" fill="var(--text-primary)">' + esc(tk.form) + '</text>' +
        '<text x="' + x + '" y="' + (baseY + 25) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="' + col + '" font-family="ui-monospace,monospace">' + esc(tk.upos) + (varBadge ? ' · ' + esc(varBadge) : '') + '</text>' +
        (tk.translit
          ? '<text x="' + x + '" y="' + (baseY + 39) + '" text-anchor="middle" font-size="9" fill="var(--text-muted)">' + esc(tk.translit.slice(0, 14)) + '</text>'
          : '') +
        (tk.gloss
          ? '<text x="' + x + '" y="' + (baseY + 53) + '" text-anchor="middle" font-size="9.5" fill="var(--text-secondary)">' + esc(tk.gloss.slice(0, 12)) + '</text>'
          : '') +
        '</g>';
    }

    return '<svg id="ud-active-svg" xmlns="http://www.w3.org/2000/svg" width="' + svgW + '" height="' + svgH + '" viewBox="0 0 ' + svgW + ' ' + svgH + '" style="display:block;min-width:' + svgW + 'px;">' + arcs + nodes + '</svg>';
  }

  function renderUI() {
    const tbBar = document.getElementById('ud-tb-tabs');
    if (tbBar) {
      tbBar.innerHTML = TREEBANKS.map(function (tb) {
        const active = tb.id === UD_STATE.tbId;
        return '<button type="button" class="mini-act ' + (active ? 'is-active' : '') + '" onclick="window.VyutpattiUd.selectTreebank(\'' + tb.id + '\')">' + esc(t(tb.zh, tb.en)) + '</button>';
      }).join('');
    }

    const subBar = document.getElementById('ud-subcorpus-bar');
    if (subBar) {
      if (UD_STATE.tbId === 'txg_mica') {
        subBar.style.display = 'flex';
        const subs = [
          { id: 'all', zh: '全部佛經 (503)', en: 'All Sūtras (503)' },
          { id: 'huayan', zh: '《華嚴經·卷七十七》', en: 'Avataṃsaka Ch. 77' },
          { id: 'pumen', zh: '《法華經·普門品》', en: 'Lotus Sūtra Ch. 25' },
        ];
        subBar.innerHTML = subs.map(function (sb) {
          return '<button type="button" class="mini-act ' + (UD_STATE.subcorpus === sb.id ? 'is-active' : '') + '" onclick="window.VyutpattiUd.setSubcorpus(\'' + sb.id + '\')">' + esc(t(sb.zh, sb.en)) + '</button>';
        }).join('');
      } else {
        subBar.style.display = 'none';
      }
    }

    const presetsEl = document.getElementById('ud-presets');
    if (presetsEl && !presetsEl.dataset.ready) {
      presetsEl.dataset.ready = '1';
      presetsEl.innerHTML = PRESETS.map(function (p, i) {
        return '<button type="button" class="mini-act" onclick="window.VyutpattiUd.applyPreset(' + i + ')">' + esc(t(p.zh, p.en)) + '</button>';
      }).join('') +
        '<button type="button" class="mini-act" onclick="window.VyutpattiUd.clearQuery()">' + esc(t('清除條件', 'Clear')) + '</button>';
    } else if (presetsEl) {
      presetsEl.innerHTML = PRESETS.map(function (p, i) {
        return '<button type="button" class="mini-act" onclick="window.VyutpattiUd.applyPreset(' + i + ')">' + esc(t(p.zh, p.en)) + '</button>';
      }).join('') +
        '<button type="button" class="mini-act" onclick="window.VyutpattiUd.clearQuery()">' + esc(t('清除條件', 'Clear')) + '</button>';
    }

    const statsEl = document.getElementById('ud-stats');
    const typ = UD_STATE.lastTypology;
    if (statsEl && typ) {
      const ord = UD_STATE.lastOrder;
      statsEl.innerHTML =
        '<span class="micro-badge">' + esc(t('總句數', 'Sentences')) + ': <strong>' + typ.sentences.toLocaleString() + '</strong></span>' +
        '<span class="micro-badge">' + esc(t('總詞次', 'Tokens')) + ': <strong>' + typ.tokens.toLocaleString() + '</strong></span>' +
        '<span class="micro-badge">OV: <strong>' + typ.ovPct + '%</strong> (' + typ.ovTotal + ')</span>' +
        '<span class="micro-badge">' + esc(t('後置詞', 'Postp')) + ': <strong>' + typ.postpPct + '%</strong> (' + typ.postpTotal + ')</span>' +
        '<span class="micro-badge">Adj-N: <strong>' + typ.adjNPct + '%</strong> (' + typ.adjNTotal + ')</span>' +
        '<span class="micro-badge" style="color:var(--accent);border-color:var(--border-accent);">' + esc(t('命中句數', 'Matches')) + ': <strong>' + UD_STATE.lastMatches.length.toLocaleString() + '</strong></span>' +
        (ord ? '<span class="micro-badge" style="color:#6ee7b7;border-color:rgba(52,211,153,0.35);">' + esc(t('從屬在核心前', 'Dep < Head')) + ': <strong>' + ord.pct + '%</strong> (' + ord.depBefore + '/' + (ord.depBefore + ord.headBefore) + ')</span>' : '');
    }

    const treeWrap = document.getElementById('ud-tree-wrap');
    const listWrap = document.getElementById('ud-sent-list');
    const matches = UD_STATE.lastMatches;
    if (!matches.length) {
      if (treeWrap) treeWrap.innerHTML = '<div style="padding:24px;text-align:center;font-size:13px;color:var(--text-muted);">' + esc(t('無符合此句法條件的例句，請嘗試其他 Grew-match 模式或清除過濾詞。', 'No matching sentences found. Try another Grew-match pattern or clear filters.')) + '</div>';
      if (listWrap) listWrap.innerHTML = '';
      return;
    }

    const cur = matches[UD_STATE.selectedIdx] || matches[0];
    const s = cur.sentence;
    if (treeWrap) {
      treeWrap.innerHTML =
        '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '<span class="micro-badge" style="color:var(--accent);border-color:var(--border-accent);">' + esc(s.sentId) + '</span>' +
            '<span style="font-size:12px;color:var(--text-muted);">' + (UD_STATE.selectedIdx + 1) + ' / ' + matches.length + '</span>' +
            (hasTangut(s.text) ? '<span style="font-size:11.5px;color:var(--text-muted);">· ' + esc(t('點擊樹上任一西夏詞可直查辭書', 'Click any Tangut token to look up in Lexicon')) + '</span>' : '') +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button type="button" class="mini-act" ' + (UD_STATE.selectedIdx <= 0 ? 'disabled' : '') + ' onclick="window.VyutpattiUd.step(-1)">← ' + esc(t('上一句', 'Prev')) + '</button>' +
            '<button type="button" class="mini-act" ' + (UD_STATE.selectedIdx >= matches.length - 1 ? 'disabled' : '') + ' onclick="window.VyutpattiUd.step(1)">' + esc(t('下一句', 'Next')) + ' →</button>' +
            '<button type="button" class="mini-act" onclick="window.VyutpattiUd.copyConllu(this)">' + esc(t('複製 CoNLL-U', 'Copy CoNLL-U')) + '</button>' +
            '<button type="button" class="mini-act" onclick="window.VyutpattiUd.downloadSvg()">' + esc(t('下載 SVG', 'Download SVG')) + '</button>' +
          '</div>' +
        '</div>' +
        '<div style="margin-bottom:10px;padding:10px 12px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border-hairline);">' +
          '<div class="' + (hasTangut(s.text) ? 'txg' : '') + '" style="font-size:' + (hasTangut(s.text) ? '19px' : '15px') + ';color:var(--text-primary);line-height:1.6;">' + esc(s.text) + '</div>' +
          (s.textLzh ? '<div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;"><strong>' + esc(t('漢譯平行：', 'Chinese Parallel: ')) + '</strong>' + esc(s.textLzh) + '</div>' : '') +
          (s.textZh ? '<div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;"><strong>' + esc(t('中文譯文：', 'Chinese: ')) + '</strong>' + esc(s.textZh) + '</div>' : '') +
          (s.textEn ? '<div style="font-size:12px;color:var(--text-muted);margin-top:3px;">' + esc(s.textEn) + '</div>' : '') +
        '</div>' +
        '<div style="overflow-x:auto;padding:8px 4px 4px;border-radius:10px;background:rgba(0,0,0,0.16);border:1px solid var(--border-hairline);">' + renderSvgTree(cur) + '</div>';
    }

    if (listWrap) {
      const slice = matches.slice(0, UD_STATE.visibleLimit);
      let rowsHtml = slice.map(function (m, idx) {
        const active = idx === UD_STATE.selectedIdx;
        const sent = m.sentence;
        return '<button type="button" class="mini-act" style="width:100%;text-align:left;display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:8px 11px;border-radius:9px;' +
          (active ? 'border-color:var(--border-accent);background:var(--accent-soft);' : '') +
          '" onclick="window.VyutpattiUd.selectSentence(' + idx + ')">' +
            '<span class="' + (hasTangut(sent.text) ? 'txg' : '') + '" style="font-size:' + (hasTangut(sent.text) ? '15px' : '13px') + ';color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(sent.text) + '</span>' +
            '<span style="font-size:11px;color:var(--text-muted);flex-shrink:0;font-family:ui-monospace,monospace;">' + esc(sent.sentId) + '</span>' +
          '</button>';
      }).join('');
      if (matches.length > UD_STATE.visibleLimit) {
        rowsHtml += '<button type="button" class="btn-glass" style="width:100%;margin-top:6px;justify-content:center;" onclick="window.VyutpattiUd.showMore()">' +
          esc(t('載入更多例句（尚餘 ' + (matches.length - UD_STATE.visibleLimit) + ' 句）', 'Show more (' + (matches.length - UD_STATE.visibleLimit) + ' remaining)')) + '</button>';
      }
      listWrap.innerHTML = rowsHtml;
    }
  }

  async function refresh(resetIdx) {
    const st = document.getElementById('ud-status');
    if (st) st.textContent = t('正在按需載入 Universal Dependencies 樹庫…', 'Loading Universal Dependencies treebank on demand…');
    try {
      const sents = await loadTreebank(UD_STATE.tbId);
      UD_STATE.lastTypology = computeTypology(sents);
      if (resetIdx) {
        UD_STATE.selectedIdx = 0;
        UD_STATE.visibleLimit = 30;
      }
      runSearch(sents);
      if (st) {
        const meta = TREEBANKS.find(function (x) { return x.id === UD_STATE.tbId; }) || TREEBANKS[0];
        st.textContent = t(
          '已就緒：' + meta.zh + '（純瀏覽器零後端解析，支援 Grew-match 句法模式與 SVG 依存樹）',
          'Ready: ' + meta.en + ' (client-side CoNLL-U & Grew-match engine with interactive SVG trees)'
        );
      }
      renderUI();
    } catch (err) {
      if (st) st.textContent = t('載入樹庫失敗：', 'Failed to load treebank: ') + (err && err.message ? err.message : String(err));
    }
  }

  window.VyutpattiUd = {
    init: function (q) {
      if (typeof q === 'string' && q.trim()) {
        const tfEl = document.getElementById('ud-text-filter');
        if (tfEl) tfEl.value = q.trim();
        UD_STATE.textFilter = q.trim();
      }
      UD_STATE.inited = true;
      void refresh(false);
    },
    selectTreebank: function (tbId) {
      UD_STATE.tbId = tbId;
      UD_STATE.subcorpus = 'all';
      void refresh(true);
    },
    setSubcorpus: function (sub) {
      UD_STATE.subcorpus = sub;
      void refresh(true);
    },
    applyPreset: function (idx) {
      const p = PRESETS[idx];
      if (!p) return;
      UD_STATE.grewQuery = p.query;
      const gEl = document.getElementById('ud-grew-input');
      if (gEl) gEl.value = p.query;
      void refresh(true);
    },
    clearQuery: function () {
      UD_STATE.grewQuery = '';
      UD_STATE.textFilter = '';
      const gEl = document.getElementById('ud-grew-input');
      const tEl = document.getElementById('ud-text-filter');
      if (gEl) gEl.value = '';
      if (tEl) tEl.value = '';
      void refresh(true);
    },
    runFromInputs: function () {
      const gEl = document.getElementById('ud-grew-input');
      const tEl = document.getElementById('ud-text-filter');
      UD_STATE.grewQuery = gEl ? gEl.value : '';
      UD_STATE.textFilter = tEl ? tEl.value : '';
      void refresh(true);
    },
    selectSentence: function (idx) {
      UD_STATE.selectedIdx = idx;
      renderUI();
    },
    step: function (delta) {
      const next = UD_STATE.selectedIdx + delta;
      if (next >= 0 && next < UD_STATE.lastMatches.length) {
        UD_STATE.selectedIdx = next;
        renderUI();
      }
    },
    showMore: function () {
      UD_STATE.visibleLimit += 40;
      renderUI();
    },
    copyConllu: function (btn) {
      const cur = UD_STATE.lastMatches[UD_STATE.selectedIdx];
      if (!cur || !navigator.clipboard) return;
      navigator.clipboard.writeText(cur.sentence.rawConllu).then(function () {
        if (!btn) return;
        const orig = btn.textContent;
        btn.textContent = t('已複製 ✓', 'Copied ✓');
        setTimeout(function () { btn.textContent = orig; }, 1400);
      }).catch(function () {});
    },
    downloadSvg: function () {
      const svg = document.getElementById('ud-active-svg');
      const cur = UD_STATE.lastMatches[UD_STATE.selectedIdx];
      if (!svg || !cur) return;
      const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (cur.sentence.sentId || 'ud-tree').replace(/[^A-Za-z0-9_.-]+/g, '_') + '.svg';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    },
    onLangChanged: function () {
      if (UD_STATE.inited && UD_STATE.cache.has(UD_STATE.tbId)) renderUI();
    },
  };
})();
