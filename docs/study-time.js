/* Vyutpatti Online — Bencho-Style Stacked Bars Study Time Tracker & Visualizer
 * Tracks active time across online workspace modules in localStorage (idle- & visibility-aware).
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'vyutpatti_online_study_time_v1';
  const BAR_COUNT = 20;
  const CH = 110;
  const BH = 22;
  const LIFT = 2;
  const SEG_GAP = 2;
  const TIP_W = 166;
  const IDLE_MS = 120000;

  const MODULES = [
    { key: 'reader', zh: '文本閱讀器', en: 'Reader', color: '#6b8eb8', mono: 100 },
    { key: 'lexicon', zh: '西夏辭書', en: 'Lexicon', color: '#a584b8', mono: 78 },
    { key: 'corpus', zh: '語料與古籍', en: 'Corpus', color: '#c98055', mono: 60 },
    { key: 'catalog', zh: '存世文獻', en: 'Catalog', color: '#d4a857', mono: 44 },
    { key: 'tools', zh: '輸入法與轉碼', en: 'IME & Conv', color: '#b85c58', mono: 100, below: true },
  ];
  const ABOVE_KEYS = ['reader', 'lexicon', 'corpus', 'catalog'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const isEn = () => document.documentElement.getAttribute('data-lang') === 'en';
  const t = (zh, en) => (isEn() ? en : zh);
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function ymd(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function fmtMD(d) {
    return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  }
  function fmtWeekRange(a, b) {
    if (a.getMonth() === b.getMonth()) return `${MONTHS[a.getMonth()]} ${a.getDate()}–${b.getDate()}`;
    return `${MONTHS[a.getMonth()]} ${a.getDate()} – ${MONTHS[b.getMonth()]} ${b.getDate()}`;
  }
  function getMonday(d) {
    const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = out.getDay();
    out.setDate(out.getDate() + (day === 0 ? -6 : 1 - day));
    return out;
  }
  function fmtDur(sec) {
    const s = Math.max(0, Math.round(sec));
    if (s === 0) return isEn() ? '0m' : '0 分';
    if (s < 60) return isEn() ? `${s}s` : `${s} 秒`;
    const m = Math.floor(s / 60);
    if (m < 60) return isEn() ? `${m}m` : `${m} 分`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    if (rm === 0) return isEn() ? `${h}h` : `${h} 時`;
    return isEn() ? `${h}h ${rm}m` : `${h}時${rm}分`;
  }
  function fmtHero(sec) {
    const s = Math.max(0, Math.round(sec));
    if (s < 60) return { val: String(s), unit: isEn() ? 'sec' : '秒' };
    if (s < 3600) return { val: String(Math.round(s / 60)), unit: isEn() ? 'min' : '分鐘' };
    const hrs = s / 3600;
    return { val: hrs >= 100 ? Math.round(hrs).toLocaleString() : hrs.toFixed(1), unit: isEn() ? 'hours' : '小時' };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.days) return parsed;
      }
    } catch {
      // ignore
    }
    return { version: 1, days: {} };
  }

  function saveStore(store) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore quota error
    }
  }

  function mapViewToBucket(view) {
    if (view === 'reader' || view === 'lexicon' || view === 'corpus' || view === 'catalog') return view;
    if (view === 'ime' || view === 'converter') return 'tools';
    return null;
  }

  function detectActiveView() {
    const views = ['home', 'reader', 'lexicon', 'ime', 'converter', 'corpus', 'catalog'];
    for (const v of views) {
      const el = document.getElementById('view-' + v);
      if (el && !el.hidden && el.style.display !== 'none') return v;
    }
    const h = (location.hash || '').replace(/^#/, '').split('?')[0];
    return views.includes(h) ? h : 'home';
  }

  // Active time ticker
  let lastActivityMs = Date.now();
  let accSec = 0;
  let lastBucket = null;

  function flushTime() {
    if (accSec <= 0 || !lastBucket) {
      accSec = 0;
      return;
    }
    const store = loadStore();
    const ds = ymd(new Date());
    if (!store.days[ds]) store.days[ds] = {};
    store.days[ds][lastBucket] = (store.days[ds][lastBucket] || 0) + accSec;
    accSec = 0;
    saveStore(store);
  }

  const markActive = () => {
    lastActivityMs = Date.now();
  };
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'].forEach((ev) => {
    window.addEventListener(ev, markActive, { passive: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushTime();
    else lastActivityMs = Date.now();
  });
  window.addEventListener('pagehide', flushTime);

  window.setInterval(() => {
    const view = detectActiveView();
    const bucket = mapViewToBucket(view);
    if (bucket !== lastBucket) {
      flushTime();
      lastBucket = bucket;
      if (view === 'home') renderWidget();
    }
    if (!bucket) return;
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - lastActivityMs > IDLE_MS) return;
    accSec += 1;
    if (accSec >= 10) flushTime();
  }, 1000);

  // Widget state
  let period = 'day';
  let colourMode = 'on';
  let hoveredIdx = null;
  let cachedCols = [];
  let cachedBw = 8;
  let cachedGap = 6;
  let cachedPitch = 14;
  let cachedPlotW = 360;

  function buildData() {
    const store = loadStore();
    const today = new Date();
    const todayStr = ymd(today);

    const dayDates = [];
    for (let i = BAR_COUNT - 1; i >= 0; i--) {
      dayDates.push(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i));
    }
    const thisMon = getMonday(today);
    const weekStarts = [];
    for (let i = BAR_COUNT - 1; i >= 0; i--) {
      weekStarts.push(new Date(thisMon.getFullYear(), thisMon.getMonth(), thisMon.getDate() - i * 7));
    }

    let allTotal = 0;
    const modTotals = { reader: 0, lexicon: 0, corpus: 0, catalog: 0, tools: 0 };
    for (const rec of Object.values(store.days || {})) {
      for (const [k, v] of Object.entries(rec || {})) {
        const s = Number(v) || 0;
        if (s > 0 && k in modTotals) {
          allTotal += s;
        }
      }
    }

    const todayRec = store.days[todayStr] || {};
    const todaySec = Object.values(todayRec).reduce((a, b) => a + (Number(b) || 0), 0);

    // Streak
    let streak = 0;
    const hasDay = (ds) => {
      const r = store.days[ds];
      return r && Object.values(r).reduce((a, b) => a + (Number(b) || 0), 0) > 0;
    };
    const startOff = hasDay(todayStr) ? 0 : 1;
    for (let i = startOff; i < 3650; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      if (hasDay(ymd(d))) streak++;
      else break;
    }

    const bars =
      period === 'day'
        ? dayDates.map((d) => {
            const rec = store.days[ymd(d)] || {};
            const segs = {};
            for (const k of ABOVE_KEYS) {
              segs[k] = Number(rec[k]) || 0;
              modTotals[k] += segs[k];
            }
            const below = Number(rec.tools) || 0;
            modTotals.tools += below;
            const total = ABOVE_KEYS.reduce((a, k) => a + segs[k], 0) + below;
            return { id: ymd(d), label: fmtMD(d), shortLabel: fmtMD(d), segments: segs, below, total };
          })
        : weekStarts.map((ws) => {
            const we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6);
            const segs = { reader: 0, lexicon: 0, corpus: 0, catalog: 0 };
            let below = 0;
            for (let off = 0; off < 7; off++) {
              const d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + off);
              const rec = store.days[ymd(d)] || {};
              for (const k of ABOVE_KEYS) segs[k] += Number(rec[k]) || 0;
              below += Number(rec.tools) || 0;
            }
            for (const k of ABOVE_KEYS) modTotals[k] += segs[k];
            modTotals.tools += below;
            const total = ABOVE_KEYS.reduce((a, k) => a + segs[k], 0) + below;
            return { id: ymd(ws), label: fmtWeekRange(ws, we), shortLabel: fmtMD(ws), segments: segs, below, total };
          });

    const periodTotal = bars.reduce((a, b) => a + b.total, 0);
    return {
      bars,
      periodTotal,
      allTotal,
      todaySec,
      streak,
      modTotals,
      startLabel: bars[0]?.shortLabel || '',
      endLabel: bars[bars.length - 1]?.shortLabel || '',
    };
  }

  function updateHoverUI(root) {
    const plot = root.querySelector('.stb-plot');
    const ring = root.querySelector('.stb-ring');
    const tip = root.querySelector('.stb-tip');
    if (!plot || !ring || !tip) return;

    if (hoveredIdx === null || !cachedCols[hoveredIdx]) {
      root.removeAttribute('data-scrub');
      plot.querySelectorAll('.stb-col[data-on="true"]').forEach((c) => c.removeAttribute('data-on'));
      ring.style.opacity = '0';
      tip.style.opacity = '0';
      return;
    }

    root.setAttribute('data-scrub', '');
    plot.querySelectorAll('.stb-col').forEach((c, i) => {
      if (i === hoveredIdx) c.setAttribute('data-on', 'true');
      else c.removeAttribute('data-on');
    });

    const col = cachedCols[hoveredIdx];
    ring.style.opacity = '1';
    ring.style.width = `${cachedBw + 6}px`;
    ring.style.height = `${col.ringHeight}px`;
    ring.style.transform = `translate3d(${col.left - 3}px, ${col.ringTop}px, 0)`;

    const preferRight = col.left + cachedBw + 10;
    const tipLeft = preferRight + TIP_W <= cachedPlotW + 4 ? preferRight : Math.max(0, col.left - 10 - TIP_W);
    tip.style.opacity = '1';
    tip.style.transform = `translate3d(${tipLeft}px, 4px, 0)`;

    const rows = col.placed
      .slice()
      .sort((a, b) => b.sec - a.sec)
      .slice(0, 3)
      .map((s) => {
        const meta = MODULES.find((m) => m.key === s.key);
        return `<div class="stb-tip-row"><span class="stb-swatch" style="--c:${meta.color};--mono:${meta.mono}%;"></span><span class="stb-tip-name">${esc(isEn() ? meta.en : meta.zh)}</span><b>${esc(fmtDur(s.sec))}</b></div>`;
      });
    if (col.bar.below > 0) {
      const meta = MODULES.find((m) => m.key === 'tools');
      rows.push(
        `<div class="stb-tip-row"><span class="stb-swatch ${colourMode === 'off' ? 'is-hatch' : ''}" style="--c:${meta.color};--mono:100%;"></span><span class="stb-tip-name">${esc(isEn() ? meta.en : meta.zh)}</span><b>${esc(fmtDur(col.bar.below))}</b></div>`,
      );
    }

    tip.innerHTML =
      `<div class="stb-tip-head"><span>${esc(col.bar.label)}</span><b>${esc(fmtDur(col.bar.total))}</b></div>` +
      (rows.length ? `<div class="stb-tip-rows">${rows.join('')}</div>` : `<div style="font-size:11px;opacity:.6;">${esc(t('當日暫無記錄', 'No activity'))}</div>`);
  }

  function renderWidget() {
    const mount = document.getElementById('vy-study-time-mount');
    if (!mount) return;
    const data = buildData();
    const hero = fmtHero(data.periodTotal);
    const plotElPrev = mount.querySelector('.stb-plot');
    const plotW = plotElPrev && plotElPrev.clientWidth > 120 ? plotElPrev.clientWidth : Math.min(540, Math.max(260, mount.clientWidth - 40));
    cachedPlotW = plotW;

    const n = data.bars.length;
    const gap = Math.max(2, Math.min(6, (plotW - 3 * n) / Math.max(1, n - 1)));
    const bw = Math.max(3, (plotW - gap * (n - 1)) / n);
    const pitch = bw + gap;
    const radius = Math.min(2.5, bw / 2);
    cachedBw = bw;
    cachedGap = gap;
    cachedPitch = pitch;

    let maxAbove = 60;
    let maxBelow = 30;
    for (const b of data.bars) {
      const sa = ABOVE_KEYS.reduce((a, k) => a + (b.segments[k] || 0), 0);
      if (sa > maxAbove) maxAbove = sa;
      if (b.below > maxBelow) maxBelow = b.below;
    }

    const usableAbove = CH - LIFT - 4;
    const usableBelow = BH - LIFT;
    cachedCols = data.bars.map((bar, idx) => {
      const active = ABOVE_KEYS.map((k) => ({ key: k, sec: bar.segments[k] || 0 })).filter((x) => x.sec > 0);
      const gaps = active.length > 1 ? (active.length - 1) * SEG_GAP : 0;
      const sumAbove = active.reduce((a, x) => a + x.sec, 0);
      const rawH = sumAbove > 0 ? Math.max(4, (sumAbove / maxAbove) * (usableAbove - gaps)) : 0;
      let cur = LIFT;
      const placed = active.map((s) => {
        const h = Math.max(2.5, (s.sec / Math.max(1, sumAbove)) * rawH);
        const item = { key: s.key, sec: s.sec, bottom: cur, height: h };
        cur += h + SEG_GAP;
        return item;
      });
      const stackTop = active.length ? cur - SEG_GAP : 0;
      const belowH = bar.below > 0 ? Math.max(3.5, Math.min(usableBelow, (bar.below / maxBelow) * usableBelow)) : 0;
      const left = idx * pitch;
      const topY = stackTop > 0 ? Math.max(0, CH - stackTop) : CH - 3;
      const botY = belowH > 0 ? CH + 1 + LIFT + belowH : CH + 4;
      return {
        bar,
        idx,
        left,
        placed,
        belowH,
        hasAny: stackTop > 0 || belowH > 0,
        ringTop: Math.max(0, topY - 3),
        ringHeight: Math.max(14, botY - topY + 6),
      };
    });

    const colsHtml = cachedCols
      .map((col) => {
        const segsHtml = col.placed
          .map((seg) => {
            const meta = MODULES.find((m) => m.key === seg.key);
            return `<div class="stb-bar" style="bottom:${BH + 1 + seg.bottom}px;height:${seg.height.toFixed(1)}px;--c:${meta.color};--mono:${meta.mono}%;"></div>`;
          })
          .join('');
        const idleHtml = col.hasAny
          ? ''
          : `<div class="stb-idle-tick" style="bottom:${BH + 1 + LIFT}px;height:2.5px;"></div>`;
        const escHtml =
          col.belowH > 0
            ? `<div class="stb-esc" style="top:${CH + 1 + LIFT}px;height:${col.belowH.toFixed(1)}px;--c:#b85c58;"></div>`
            : '';
        return `<div class="stb-col" style="left:${col.left.toFixed(1)}px;width:${bw.toFixed(1)}px;height:${CH + 1 + BH}px;--i:${col.idx};">${idleHtml}${segsHtml}${escHtml}</div>`;
      })
      .join('');

    const digitsHtml = hero.val
      .split('')
      .map((ch, idx) => `<span class="stb-digit" style="--i:${idx};">${esc(ch)}</span>`)
      .join('');

    const modPeriodSum = Math.max(1, Object.values(data.modTotals).reduce((a, b) => a + b, 0));
    const breakdownHtml = MODULES.slice()
      .sort((a, b) => (data.modTotals[b.key] || 0) - (data.modTotals[a.key] || 0))
      .map((m) => {
        const sec = data.modTotals[m.key] || 0;
        const pct = Math.min(100, (sec / modPeriodSum) * 100);
        const navTarget = m.key === 'tools' ? 'ime' : m.key;
        const fill =
          colourMode === 'on'
            ? m.color
            : `color-mix(in srgb, var(--text-primary) ${m.mono}%, transparent)`;
        return `<button type="button" class="stb-bd-row" data-nav="${navTarget}">
          <span class="stb-swatch ${m.below && colourMode === 'off' ? 'is-hatch' : ''}" style="--c:${m.color};--mono:${m.mono}%;"></span>
          <div class="stb-bd-main">
            <div class="stb-bd-top">
              <span>${esc(isEn() ? m.en : m.zh)}</span>
              <b>${esc(fmtDur(sec))}</b>
            </div>
            <div class="stb-bd-track"><div class="stb-bd-fill" style="width:${pct.toFixed(1)}%;background:${fill};"></div></div>
          </div>
        </button>`;
      })
      .join('');

    mount.innerHTML = `
      <div class="stb-shell" data-colour="${colourMode}">
        <div class="stb-grid">
          <div class="stb-card stb-card-main">
            <div class="stb-head">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                <span class="stb-title">${esc(t('研讀時間', 'Study Time'))}</span>
                ${data.streak > 0 ? `<span class="stb-streak">${esc(isEn() ? `${data.streak}d streak` : `連續 ${data.streak} 天`)}</span>` : ''}
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <div class="stb-seg-ctl" role="tablist">
                  <div class="stb-thumb" style="transform:translateX(${period === 'week' ? '100%' : '0%'});"></div>
                  <button type="button" class="stb-tab" data-period="day" aria-selected="${period === 'day'}">${esc(t('按日', 'Day'))}</button>
                  <button type="button" class="stb-tab" data-period="week" aria-selected="${period === 'week'}">${esc(t('按週', 'Week'))}</button>
                </div>
                <button type="button" class="stb-icon-btn" data-toggle-colour title="${esc(colourMode === 'on' ? t('切換為單色水墨', 'Monochrome') : t('切換為彩色', 'Colour'))}">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
                </button>
              </div>
            </div>

            <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;">
              <div class="stb-figure">
                <span class="stb-num">${digitsHtml}</span>
                <span class="stb-unit">${esc(hero.unit)} <span style="opacity:.7;">· ${esc(period === 'day' ? t('近 20 日', '20d') : t('近 20 週', '20w'))}</span></span>
              </div>
              <div style="font-size:11px;font-family:var(--font-mono);font-variant-numeric:tabular-nums;color:var(--text-muted);padding-bottom:2px;">
                ${esc(t('今日', 'Today'))} <span style="color:var(--text-primary);font-weight:500;">${esc(fmtDur(data.todaySec))}</span>
              </div>
            </div>

            <div class="stb-plot" style="height:${CH + 1 + BH}px;--stb-r:${radius.toFixed(2)}px;--stb-rr:${(radius + 3).toFixed(2)}px;">
              <div class="stb-base" style="top:${CH}px;"></div>
              ${colsHtml}
              <div class="stb-ring" style="opacity:0;"></div>
              <div class="stb-tip" style="width:${TIP_W}px;opacity:0;"></div>
            </div>

            <div class="stb-axis">
              <span>${esc(data.startLabel || '—')}</span>
              ${data.periodTotal === 0 ? `<span style="font-size:10.5px;opacity:.75;">${esc(t('體驗線上模組時將自動記錄於本機瀏覽器', 'Tracks active module time in browser'))}</span>` : ''}
              <span>${esc(data.endLabel || '—')}</span>
            </div>
          </div>

          <div class="stb-card stb-card-side">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span style="font-size:13px;font-weight:500;color:var(--text-primary);">${esc(t('各板塊分佈', 'By Module'))}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <span style="font-size:11px;font-family:var(--font-mono);color:var(--text-muted);">${esc(t('累計', 'Total'))} ${esc(fmtDur(data.allTotal))}</span>
                ${data.allTotal > 0 ? `<button type="button" class="stb-reset-btn" data-reset title="${esc(t('清空紀錄', 'Reset'))}">↺</button>` : ''}
              </div>
            </div>
            <div class="stb-bd-list">${breakdownHtml}</div>
          </div>
        </div>
      </div>
    `;

    const shell = mount.querySelector('.stb-shell');
    const plot = mount.querySelector('.stb-plot');

    mount.querySelectorAll('.stb-tab[data-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        period = btn.getAttribute('data-period') === 'week' ? 'week' : 'day';
        hoveredIdx = null;
        renderWidget();
      });
    });

    const colBtn = mount.querySelector('[data-toggle-colour]');
    if (colBtn) {
      colBtn.addEventListener('click', () => {
        colourMode = colourMode === 'on' ? 'off' : 'on';
        renderWidget();
      });
    }

    const resetBtn = mount.querySelector('[data-reset]');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (!window.confirm(t('確定要清空本機瀏覽器記錄的研讀時間嗎？', 'Reset browser study time log?'))) return;
        saveStore({ version: 1, days: {} });
        hoveredIdx = null;
        renderWidget();
      });
    }

    mount.querySelectorAll('.stb-bd-row[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-nav');
        if (target && window.VyutpattiWeb && typeof window.VyutpattiWeb.show === 'function') {
          window.VyutpattiWeb.show(target);
        }
      });
    });

    if (plot && shell) {
      const onPtr = (e) => {
        const rect = plot.getBoundingClientRect();
        const x = e.clientX - rect.left;
        hoveredIdx = Math.max(0, Math.min(cachedCols.length - 1, Math.floor((x + cachedGap / 2) / cachedPitch)));
        updateHoverUI(shell);
      };
      plot.addEventListener('pointerdown', onPtr);
      plot.addEventListener('pointermove', onPtr);
      plot.addEventListener('pointerleave', () => {
        hoveredIdx = null;
        updateHoverUI(shell);
      });
    }
  }

  // =========================================================================
  // Bencho-Style Context Meter — Vyutpatti Online Library Composition
  // =========================================================================
  const CTX_COLORS = ['#6b8eb8', '#a584b8', '#c98055', '#d4a857', '#6da688'];
  const CTX_MONO = [36, 54, 76, 100, 22];
  const ONLINE_LIBRARY_DATA = {
    records: {
      total: 120751,
      segments: [
        {
          id: 'lexicon',
          zh: '西夏辭書與預標註例句',
          en: 'Lexicon & Examples',
          value: 71553,
          nav: 'lexicon',
          detailZh: '韓小忙 25,209 · 李範文 4,505 · V4 MLX 預標註例句 38,769 · 《文海》3,070',
          detailEn: 'Han 25,209 · Li 4,505 · V4 MLX Pre-Glossed 38,769 · Wenhai 3,070',
        },
        {
          id: 'catalog',
          zh: '存世西夏文獻編目',
          en: 'Manuscript Catalogs',
          value: 27058,
          nav: 'catalog',
          detailZh: '統合 9 大中外館藏編目 · 27,058 筆館藏記錄',
          detailEn: '9 unified Tangut manuscript catalogs · 27,058 shelfmarks',
        },
        {
          id: 'ime_shapes',
          zh: '倉頡・手寫模板・音韻庫',
          en: 'IME, Shapes & Phonology',
          value: 19660,
          nav: 'ime',
          detailZh: '西夏倉頡 11,792 · Vyutpatti v2 手寫模板 6,913 · 英文六家音韻 5,979（去重核心）',
          detailEn: 'Cangjie 11,792 · Vyutpatti v2 templates 6,913 · EN/6-scholar phonology 5,979',
        },
        {
          id: 'corpus',
          zh: '原典與古籍豎排語料',
          en: 'Primary & Vertical Corpora',
          value: 2215,
          nav: 'corpus',
          detailZh: 'tinbreaker 原典 1,814 · 居庸關 264 · 《碎金》116 · 《俄藏15》69',
          detailEn: 'tinbreaker 1,814 · Juyongguan 264 · Suijin 116 · Ezang 15 69',
        },
        {
          id: 'reader',
          zh: '示範雙語閱讀與註腳',
          en: 'Reader Demo & Notes',
          value: 265,
          nav: 'reader',
          detailZh: '馬洲洋 2025 開放取用論文 171 段雙語 ＋ 94 條同步腳註',
          detailEn: 'Zhouyang Ma 2025 Open Access: 171 aligned paragraphs + 94 synced footnotes',
        },
      ],
    },
    storage: {
      totalBytes: 88.2 * 1024 * 1024,
      segments: [
        {
          id: 'dict_shards',
          zh: '線上辭書分片索引',
          en: 'Dictionary Shards',
          value: 57.2 * 1024 * 1024,
          nav: 'lexicon',
          detailZh: 'dict_shards（55 MB）＋ han_index.json（2.2 MB）',
          detailEn: 'dict_shards (55 MB) + han_index.json (2.2 MB)',
        },
        {
          id: 'pregloss_shards',
          zh: 'V4 萊比錫預標註分片',
          en: 'V4 Pre-Gloss Shards',
          value: 18.0 * 1024 * 1024,
          nav: 'lexicon',
          detailZh: '256 份 Qwen2.5-3B V4 MLX 萊比錫預標註分片（18.0 MB）',
          detailEn: '256 Qwen2.5-3B V4 MLX Leipzig pre-gloss shards (18.0 MB)',
        },
        {
          id: 'catalog_lex',
          zh: '文獻總目・詞彙與音韻',
          en: 'Catalogs & Phonology',
          value: 5.5 * 1024 * 1024,
          nav: 'catalog',
          detailZh: '9 大文獻編目（2.0 MB）＋ 英文/六家音韻、詞表與轉碼表（3.5 MB）',
          detailEn: '9 catalogs (2.0 MB) + EN/6-scholar ext, wordlists & font maps (3.5 MB)',
        },
        {
          id: 'shapes_wasm',
          zh: '手寫骨架模板與字體',
          en: 'Shapes, WASM & Fonts',
          value: 5.0 * 1024 * 1024,
          nav: 'lexicon',
          detailZh: 'Vyutpatti v2 Inverse-NLN 四模態模板（2.0 MB）＋ CHIMERA WASM 與字體',
          detailEn: 'Vyutpatti v2 Inverse-NLN templates (2.0 MB) + CHIMERA WASM & bundled fonts',
        },
        {
          id: 'corpora_reader',
          zh: '原典語料・古籍與閱讀器',
          en: 'Corpora & Reader',
          value: 2.5 * 1024 * 1024,
          nav: 'corpus',
          detailZh: 'tinbreaker、居庸關、《碎金》、《俄藏15》與馬洲洋雙語閱讀器數據（2.5 MB）',
          detailEn: 'tinbreaker, Juyongguan, Suijin, Ezang 15 & Ma 2025 reader bundle (2.5 MB)',
        },
      ],
    },
  };

  let ctxMetric = 'records';
  let ctxStyle = 'bar';
  let ctxMono = false;
  let ctxHot = null;
  let ctxWave = 'a';

  function fmtCount(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
    if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
    if (n >= 1000) return `${(n / 1000).toFixed(2)}K`;
    return String(Math.round(n));
  }
  function fmtBytes(b) {
    if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(2)} GB`;
    if (b >= 1024 ** 2) return `${(b / 1024 ** 2).toFixed(1)} MB`;
    if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${Math.round(b)} B`;
  }
  function allocDots200(segs, total) {
    const exact = segs.map((s) => (s.value / total) * 200);
    const cnts = segs.map((s, i) => (s.value > 0 ? Math.max(1, Math.floor(exact[i])) : 0));
    let used = cnts.reduce((a, b) => a + b, 0);
    const order = segs.map((_, i) => i).sort((a, b) => (exact[b] - Math.floor(exact[b])) - (exact[a] - Math.floor(exact[a])));
    let p = 0;
    while (used < 200) { cnts[order[p++ % order.length]]++; used++; }
    while (used > 200) {
      const idx = cnts.indexOf(Math.max(...cnts));
      if (cnts[idx] > 1) { cnts[idx]--; used--; } else break;
    }
    const out = [];
    for (let i = 0; i < cnts.length; i++) for (let k = 0; k < cnts[i]; k++) out.push(i);
    return out;
  }

  function renderContextMeter() {
    const mount = document.getElementById('vy-context-meter-mount');
    if (!mount) return;
    const slice = ctxMetric === 'records' ? ONLINE_LIBRARY_DATA.records : ONLINE_LIBRARY_DATA.storage;
    const total = ctxMetric === 'records' ? slice.total : slice.totalBytes;
    const segs = slice.segments;
    const hotSeg = ctxHot ? segs.find((s) => s.id === ctxHot) : null;
    const pctOf = (v) => ((v / total) * 100).toFixed(1);
    const heroNum = hotSeg
      ? (ctxMetric === 'records' ? fmtCount(hotSeg.value) : fmtBytes(hotSeg.value))
      : (ctxMetric === 'records' ? fmtCount(total) : fmtBytes(total));
    const heroOf = hotSeg
      ? `${isEn() ? hotSeg.en : hotSeg.zh} · ${pctOf(hotSeg.value)}%`
      : (ctxMetric === 'records' ? t('線上庫總條目', 'online records') : t('線上靜態庫體積', 'static library size'));

    const digitsHtml = heroNum
      .split('')
      .map((ch, i) => `<span class="ctx-digit" style="--i:${i};">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`)
      .join('');

    let trackHtml = '';
    if (ctxStyle === 'bar') {
      trackHtml =
        `<div class="ctx-bar">` +
        segs
          .map((seg, i) => {
            const r = i === 0 ? '6px 2px 2px 6px' : i === segs.length - 1 ? '2px 6px 6px 2px' : '2px';
            const dim = ctxHot && ctxHot !== seg.id ? ' data-dim="true"' : '';
            return `<button type="button" class="ctx-seg" data-seg="${seg.id}" data-nav="${seg.nav}"${dim} style="flex-grow:${Math.max(0.015, seg.value / total).toFixed(4)};border-radius:${r};--c:${CTX_COLORS[i % CTX_COLORS.length]};--mono:${CTX_MONO[i % CTX_MONO.length]}%;--n:${i};"></button>`;
          })
          .join('') +
        `</div>`;
    } else {
      const owners = allocDots200(segs, total);
      trackHtml =
        `<div class="ctx-grid">` +
        owners
          .map((oi, di) => {
            const seg = segs[oi];
            const dim = ctxHot && ctxHot !== seg.id ? ' data-dim="true"' : '';
            return `<div class="ctx-dot" data-seg="${seg.id}" data-nav="${seg.nav}"${dim} style="--c:${CTX_COLORS[oi % CTX_COLORS.length]};--mono:${CTX_MONO[oi % CTX_MONO.length]}%;--d:${(di % 20) * 8}ms;"></div>`;
          })
          .join('') +
        `</div>`;
    }

    const chipsHtml = segs
      .map((seg, i) => {
        const on = ctxHot === seg.id ? ' data-on="true"' : '';
        const rawPct = (seg.value / total) * 100;
        const pctLabel = rawPct > 0 && rawPct < 1 ? '<1%' : `${rawPct.toFixed(0)}%`;
        return `<button type="button" class="ctx-chip" data-seg="${seg.id}" data-nav="${seg.nav}"${on}><span class="ctx-swatch" style="--c:${CTX_COLORS[i % CTX_COLORS.length]};--mono:${CTX_MONO[i % CTX_MONO.length]}%;"></span><span>${esc(isEn() ? seg.en : seg.zh)}</span><span class="ctx-chip-pct">${pctLabel}</span></button>`;
      })
      .join('');

    const footText = hotSeg
      ? (isEn() ? hotSeg.detailEn : hotSeg.detailZh)
      : (ctxMetric === 'records'
          ? t('懸停色條或分類膠囊檢視線上各數據庫明細；點擊右上「看體積」切換磁碟佔比。', 'Hover any segment or chip for dataset details; click Storage for static bundle size.')
          : t('統計 docs/webdata 全站線上辭書分片、V4 預標註、編目、自研手寫模板與原典語料體積。', 'Breakdown of online dictionary shards, V4 pregloss, catalogs, Vyutpatti v2 shapes & corpora.'));

    mount.innerHTML = `
      <div class="ctx-card" data-mono="${ctxMono ? 'true' : 'false'}" data-wave="${ctxWave}">
        <div class="ctx-head">
          <span class="ctx-title">${esc(t('資料庫數據佔比', 'Library Composition'))}</span>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="ctx-icon-btn" data-ctx-style title="${esc(ctxStyle === 'bar' ? t('切換為 20×10 點陣（Field）', 'Dot Field') : t('切換為比例條（Bar）', 'Segmented Bar'))}">
              ${ctxStyle === 'bar'
                ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>'
                : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>'}
            </button>
            <button type="button" class="ctx-icon-btn" data-ctx-mono title="${esc(ctxMono ? t('彩色模式', 'Colour') : t('單色水墨', 'Mono'))}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
            </button>
            <button type="button" class="ctx-act" data-ctx-metric data-quiet="${ctxMetric === 'storage' ? 'true' : 'false'}">${esc(ctxMetric === 'records' ? t('看體積', 'Storage') : t('看條目', 'Records'))}</button>
          </div>
        </div>
        <div class="ctx-figure" aria-live="polite">
          <span class="ctx-num">${digitsHtml}</span>
          <span class="ctx-of">${esc(heroOf)}</span>
        </div>
        ${trackHtml}
        <div class="ctx-chips">${chipsHtml}</div>
        <div class="ctx-footnote">${esc(footText)}</div>
      </div>
    `;

    mount.querySelector('[data-ctx-style]')?.addEventListener('click', () => {
      ctxStyle = ctxStyle === 'bar' ? 'field' : 'bar';
      ctxHot = null;
      renderContextMeter();
    });
    mount.querySelector('[data-ctx-mono]')?.addEventListener('click', () => {
      ctxMono = !ctxMono;
      renderContextMeter();
    });
    mount.querySelector('[data-ctx-metric]')?.addEventListener('click', () => {
      ctxMetric = ctxMetric === 'records' ? 'storage' : 'records';
      ctxWave = ctxWave === 'a' ? 'b' : 'a';
      ctxHot = null;
      renderContextMeter();
    });

    const updateCtxHot = (nextId) => {
      if (ctxHot === nextId) return;
      ctxHot = nextId;
      const card = mount.querySelector('.ctx-card');
      if (!card) return;
      const seg = ctxHot ? segs.find((s) => s.id === ctxHot) : null;
      const numStr = seg
        ? (ctxMetric === 'records' ? fmtCount(seg.value) : fmtBytes(seg.value))
        : (ctxMetric === 'records' ? fmtCount(total) : fmtBytes(total));
      const ofStr = seg
        ? `${isEn() ? seg.en : seg.zh} · ${pctOf(seg.value)}%`
        : (ctxMetric === 'records' ? t('線上庫總條目', 'online records') : t('線上靜態庫體積', 'static library size'));
      const numEl = card.querySelector('.ctx-num');
      const ofEl = card.querySelector('.ctx-of');
      const fnEl = card.querySelector('.ctx-footnote');
      if (numEl) {
        numEl.innerHTML = numStr
          .split('')
          .map((ch, i) => `<span class="ctx-digit" style="--i:${i};">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`)
          .join('');
      }
      if (ofEl) ofEl.textContent = ofStr;
      if (fnEl) {
        fnEl.textContent = seg
          ? (isEn() ? seg.detailEn : seg.detailZh)
          : (ctxMetric === 'records'
              ? t('懸停色條或分類膠囊檢視線上各數據庫明細；點擊右上「看體積」切換磁碟佔比。', 'Hover any segment or chip for dataset details; click Storage for static bundle size.')
              : t('統計 docs/webdata 全站線上辭書分片、V4 預標註、編目、自研手寫模板與原典語料體積。', 'Breakdown of online dictionary shards, V4 pregloss, catalogs, Vyutpatti v2 shapes & corpora.'));
      }
      card.querySelectorAll('.ctx-seg, .ctx-dot').forEach((el) => {
        const id = el.getAttribute('data-seg');
        if (ctxHot && id !== ctxHot) el.setAttribute('data-dim', 'true');
        else el.removeAttribute('data-dim');
      });
      card.querySelectorAll('.ctx-chip').forEach((el) => {
        const id = el.getAttribute('data-seg');
        if (ctxHot && id === ctxHot) el.setAttribute('data-on', 'true');
        else el.removeAttribute('data-on');
      });
    };

    mount.querySelectorAll('[data-seg]').forEach((el) => {
      const id = el.getAttribute('data-seg');
      const nav = el.getAttribute('data-nav');
      el.addEventListener('pointerenter', () => updateCtxHot(id));
      el.addEventListener('focus', () => updateCtxHot(id));
      el.addEventListener('blur', () => updateCtxHot(null));
      el.addEventListener('click', () => {
        if (nav && window.VyutpattiWeb && typeof window.VyutpattiWeb.show === 'function') {
          window.VyutpattiWeb.show(nav);
        }
      });
    });
    mount.querySelector('.ctx-bar, .ctx-grid')?.addEventListener('pointerleave', () => updateCtxHot(null));
    mount.querySelector('.ctx-chips')?.addEventListener('pointerleave', () => updateCtxHot(null));
  }

  // Re-render on language change, hash change, or resize
  const obs = new MutationObserver(() => {
    renderWidget();
    renderContextMeter();
  });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lang', 'data-theme'] });
  window.addEventListener('hashchange', () => {
    flushTime();
    if (detectActiveView() === 'home') {
      renderWidget();
      renderContextMeter();
    }
  });
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (detectActiveView() === 'home') renderWidget();
    }, 150);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      renderWidget();
      renderContextMeter();
    });
  } else {
    renderWidget();
    renderContextMeter();
  }

  window.VyutpattiStudyTime = { render: renderWidget, renderMeter: renderContextMeter, flush: flushTime };
})();
