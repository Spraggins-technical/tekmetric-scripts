// ==UserScript==
// @name         Tekmetric - Tech Board Hours (desktop)
// @namespace    spraggins-auto-repair
// @version      1.3
// @description  Shows this week's billed / total hours on the normal Tech Board — shop total in the empty space beside the filters, each tech's hours in the empty space beside their name. Updates when the page loads or you come back to the Tech Board.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tech-board-hours.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tech-board-hours.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  WHAT IT SHOWS (Tech Board only, nothing else on the page moves)
  - Beside the search / filter buttons: Shop billed / total hours this week, a bar toward the
    160-hour Monday lunch goal, and how many billed hours are left.
  - Beside each tech's name: billed / total hours this week, with a thin bar under the name toward
    their 40-hour bonus (turns green with a ✔ when they hit it). Hover for the details.

  HOW IT GETS THE NUMBERS
  - Same way as the TV script: reads the Technician Hours report ("This week", Sunday–Saturday) and each
    tech's detail report in hidden frames. Billed = hours on jobs with labor $ charged; Total = all hours.
  - Runs once each time the Tech Board opens (refresh the tab or come back to the Tech Board for new numbers).
    Saved numbers show right away while it checks; only techs whose numbers changed get re-tallied.
  - Your Reports date-range setting is put back the way it was when it finishes.
  - If the Shop TV script is in TV mode in this same browser, this script stays out of the way.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  const WEEKLY_GOAL_HRS = 40;    // billed hours for a tech's bonus
  const TECH_GOALS      = {};    // per-tech exceptions, e.g. { 'Sam Spraggins': 32 }
  const SHOP_GOAL_HRS   = 160;   // billed hours for Monday lunch
  // ============================================

  const isTechBoard = () => /\/tech-board\/?$/.test(location.pathname);
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1];
  const hoursUrl = () => `/admin/shop/${shopId()}/reports/employee/tech-hours`;
  const tvOn = () => { try { return localStorage.getItem('jms-tv-mode') === '1'; } catch { return false; } };
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const num = (t) => parseFloat((t || '').replace(/[^\d.-]/g, '')) || 0;
  const f1 = (n) => n.toFixed(1);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- styles ----------
  const css = document.createElement('style');
  css.textContent = `
    #jtb-shop { margin-left: auto; align-self: center; display: flex; align-items: center; gap: 10px; white-space: nowrap;
      font: 500 13px Inter, Roboto, sans-serif; color: #455a64; padding: 0 6px; }
    #jtb-shop b { color: #1e2a30; font-weight: 700; }
    #jtb-shop .bw { width: 140px; height: 8px; border-radius: 4px; background: #e3e8eb; overflow: hidden; }
    #jtb-shop .bw > div { height: 100%; background: #1976d2; border-radius: 4px; transition: width .6s; }
    #jtb-shop.win .bw > div { background: #2e7d32; }
    #jtb-shop.win .m { color: #2e7d32; font-weight: 700; }
    #jtb-shop .m { color: #607d8b; }
    .jtb-head { position: relative; }
    .jtb-h { flex: none; margin-left: 6px; font: 500 12px Inter, Roboto, sans-serif; color: #78909c; white-space: nowrap; cursor: default; }
    .jtb-h b { color: #1565c0; font-weight: 700; }
    .jtb-h.done b { color: #2e7d32; }
    .jtb-bar { position: absolute; left: 0; right: 0; bottom: -1px; height: 3px; background: transparent; pointer-events: none; }
    .jtb-bar > div { height: 100%; background: #64b5f6; transition: width .6s; }
    .jtb-bar.done > div { background: #43a047; }
  `;
  document.head.appendChild(css);

  // ---------- saved numbers (shared with the TV script, same format) ----------
  // one saved tally per shop (Longview and Tyler never mix), shared with the other hours script
  const cacheKey = () => 'jms-tv-hours-cache3-' + (shopId() || '');
  const emptyCache = () => ({ week: '', shop: shopId() || '', techs: {} });
  function syncShop() {        // the page moved to the other shop: load that shop's own saved tally
    if (cache.shop === (shopId() || '')) return;
    let c = null; try { c = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); } catch {}
    cache = c && c.techs && c.shop === (shopId() || '') ? c : emptyCache();
  }
  let cache = { week: '', shop: null, techs: {} };
  syncShop();
  const saveCache = () => { if (cache.shop === (shopId() || '')) { try { localStorage.setItem(cacheKey(), JSON.stringify(cache)); } catch {} } };
  const sig = (t) => `${t.jobs}|${t.paid.toFixed(2)}|${t.sales.toFixed(2)}`;
  const weekOf = (range) => range.split('-')[0].trim();

  // ---------- Reports date range: force "This week" while tallying, then put it back ----------
  const PREF = 'report-duration-preference', SAVED = 'jtb-saved-report-pref', PS = 'tek-report-page-size', SAVED_PS = 'jtb-saved-page-size';
  function forcePrefs() {
    try {
      if (localStorage.getItem(SAVED) === null) localStorage.setItem(SAVED, localStorage.getItem(PREF) || '');
      if (localStorage.getItem(SAVED_PS) === null) localStorage.setItem(SAVED_PS, localStorage.getItem(PS) || '');
      localStorage.setItem(PREF, 'THIS_WEEK');
      localStorage.setItem(PS, '100');
    } catch {}
  }
  function restorePrefs() {
    if (tvOn()) { try { localStorage.removeItem(SAVED); localStorage.removeItem(SAVED_PS); } catch {} return; }   // TV mode wants This week
    try {
      const p = localStorage.getItem(SAVED), s = localStorage.getItem(SAVED_PS);
      if (p !== null) { if (p) localStorage.setItem(PREF, p); else localStorage.removeItem(PREF); localStorage.removeItem(SAVED); }
      if (s !== null) { if (s) localStorage.setItem(PS, s); else localStorage.removeItem(PS); localStorage.removeItem(SAVED_PS); }
    } catch {}
  }
  restorePrefs();                                   // left over from a tally that got cut off
  window.addEventListener('pagehide', restorePrefs);

  // ---------- hidden-frame readers ----------
  function frame(src) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1400px;height:900px;visibility:hidden;border:0';
    f.src = src;
    document.body.appendChild(f);
    return f;
  }
  function readSummary() {
    return new Promise((resolve) => {
      const f = frame(hoursUrl());
      const t0 = Date.now(); let last = '', same = 0;
      const done = (r) => { clearInterval(iv); f.remove(); resolve(r); };
      const iv = setInterval(() => {
        try {
          const d = f.contentDocument, table = d && d.querySelector('main table');
          if (table && table.querySelectorAll('tr').length > 1) {
            const head = [...table.querySelector('tr').children].map((c) => txt(c).toLowerCase());
            const iJobs = head.findIndex((h) => h.startsWith('jobs'));
            const iPaid = head.findIndex((h) => h.startsWith('billed'));
            const iSales = head.findIndex((h) => h.startsWith('labor sales'));
            const range = [...d.querySelectorAll('main button')].map(txt).find((t) => /\w{3} \d{1,2}, \d{4}\s*-/.test(t)) || '';
            const techs = [...table.querySelectorAll('tr')].slice(1)
              .map((r) => ({ cells: [...r.children].map(txt), a: r.querySelector('a') }))
              .filter((r) => r.cells.length > 1 && r.cells[0] && !/^(TOTAL|Unassigned)$/i.test(r.cells[0]))   // a 1-cell row = "We couldn't find any data" (no hours yet this week)
              .map((r) => ({ name: r.cells[0], paid: num(r.cells[iPaid]), jobs: iJobs >= 0 ? num(r.cells[iJobs]) : 0,
                             sales: iSales >= 0 ? num(r.cells[iSales]) : 0, href: r.a ? r.a.href : null }));
            const key = JSON.stringify([range, techs]);
            if (iPaid >= 0 && range) { same = key === last ? same + 1 : 0; last = key; }
            if (same >= 2) { done({ range, techs }); return; }      // unchanged for ~1.5 s = fully loaded
          }
        } catch {}
        if (Date.now() - t0 > 30000) done(null);
      }, 700);
    });
  }
  function readDetail(href, wantJobs) {
    return new Promise((resolve) => {
      const f = frame(href);
      const t0 = Date.now();
      const done = (r) => { clearInterval(iv); f.remove(); resolve(r); };
      const iv = setInterval(() => {
        try {
          const rows = [...(f.contentDocument ? f.contentDocument.querySelectorAll('main table tr') : [])];
          if (rows.length >= 2) {
            const head = [...rows[0].children].map(txt);
            const iH = head.indexOf('Billed Time'), iS = head.indexOf('Labor Sales'), iC = head.indexOf('Category');
            const shown = num((txt(rows[1]).match(/(\d+)\s*jobs?/) || [])[1]);
            const expect = Math.min(100, wantJobs);
            const jobs = rows.slice(2).map((r) => [...r.children].map(txt)).filter((c) => c.length > iS);
            if (iH >= 0 && iS >= 0 && shown === wantJobs && jobs.length >= expect) {   // report finished loading
              let charged = 0, zero = 0; const zcat = {};
              jobs.forEach((c) => {
                const h = num(c[iH]);
                if (num(c[iS]) > 0) charged += h;
                else if (h > 0) { zero += h; const k = (c[iC] || 'Other').split(' - ')[0]; zcat[k] = (zcat[k] || 0) + h; }
              });
              done({ charged, zero, zcat, capped: expect >= 100 });
              return;
            }
          }
        } catch {}
        if (Date.now() - t0 > 30000) done(null);
      }, 700);
    });
  }

  // ---------- tally (once per visit to the Tech Board) ----------
  let tallying = false, status = '';
  async function tally() {
    if (tallying) return;
    syncShop();
    tallying = true; status = 'Checking hours…'; render();
    forcePrefs();
    try {
      const sum = await readSummary();
      if (!sum || !sum.range) { status = 'Couldn’t read the hours report'; return; }
      const week = weekOf(sum.range);
      if (cache.week !== week || cache.shop !== (shopId() || '')) cache = { ...emptyCache(), week };       // new week: start fresh
      cache.summary = { range: sum.range, techs: sum.techs };
      cache.ts = Date.now(); saveCache(); render();
      const fresh = (t) => cache.techs[t.name] && cache.techs[t.name].sig === sig(t);
      sum.techs.filter((t) => !t.href).forEach((t) => { cache.techs[t.name] = { charged: 0, zero: 0, zcat: {}, sig: sig(t) }; });   // no detail link = no jobs to read
      const queue = sum.techs.filter((t) => t.href && !fresh(t));
      const worker = async () => {
        while (queue.length) {
          const t = queue.shift();
          const r = await readDetail(t.href, t.jobs);
          if (r) { cache.techs[t.name] = { ...r, sig: sig(t) }; saveCache(); render(); }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      status = '';
    } finally {
      restorePrefs();
      tallying = false; render();
    }
  }

  // ---------- drawing into the empty spaces ----------
  function render() {
    syncShop();
    if (!isTechBoard() || tvOn()) return;
    const s = cache.summary;
    const techs = s ? s.techs.map((t) => ({ ...t, d: cache.techs[t.name] || null })) : [];
    const allIn = !!s && techs.every((t) => t.d);   // no techs on the report yet (start of the week) = nothing to wait for
    const billed = techs.reduce((a, t) => a + (t.d ? t.d.charged : 0), 0);
    const total = techs.reduce((a, t) => a + t.paid, 0);

    // shop total: right end of the search / filter row
    const search = document.querySelector('input[placeholder*="Search tech board"]');
    const bar = search && search.closest('.flex.w-full');
    if (bar) {
      let box = document.getElementById('jtb-shop');
      if (!box || box.parentElement !== bar) { if (box) box.remove(); box = document.createElement('div'); box.id = 'jtb-shop'; bar.appendChild(box); }
      const win = allIn && billed >= SHOP_GOAL_HRS;
      const html = !s ? `<span class="m">${esc(status || 'Hours: loading…')}</span>`
        : `<span>Shop this week: Billed <b>${allIn ? f1(billed) : '…'}</b> / Total <b>${f1(total)}</b></span>
           <div class="bw" title="${SHOP_GOAL_HRS} billed hrs = Monday lunch"><div style="width:${allIn ? Math.min(100, billed / SHOP_GOAL_HRS * 100) : 0}%"></div></div>
           <span class="m">${!allIn ? 'tallying…' : win ? `🎉 ${SHOP_GOAL_HRS} hrs — Monday lunch is on!` : `${f1(SHOP_GOAL_HRS - billed)} to Monday lunch`}${status && allIn ? ' · ' + esc(status) : ''}</span>`;
      if (box.dataset.k !== html) { box.dataset.k = html; box.innerHTML = html; box.className = win ? 'win' : ''; }
      box.title = s ? `Week of ${s.range} · Billed = hours with labor charged · Total = all hours credited` : '';
    }

    // each tech: right side of the name row + thin bar along its bottom edge
    const strip = document.querySelector('main .horizontalScrollGradient');
    if (!strip) return;
    const byName = {};
    techs.forEach((t) => { byName[t.name.toLowerCase()] = t; });
    [...strip.children].forEach((col) => {
      const head = col.firstElementChild;
      const nameEl = head && head.querySelector('.flex-grow');
      if (!nameEl) return;
      const nm = txt(nameEl);
      // a tech on the board with no hours on the report yet this week shows 0.0 / 0.0
      const t = byName[nm.toLowerCase()] || (s && nm && !/^No Tech Assigned/i.test(nm)
        ? { name: nm, paid: 0, d: { charged: 0, zero: 0, zcat: {} } } : null);
      let h = head.querySelector(':scope > .jtb-h'), b = head.querySelector(':scope > .jtb-bar');
      if (!t) { if (h) h.remove(); if (b) b.remove(); return; }
      head.classList.add('jtb-head');
      if (!h) { h = document.createElement('span'); h.className = 'jtb-h'; head.appendChild(h); }
      if (!b) { b = document.createElement('div'); b.className = 'jtb-bar'; b.innerHTML = '<div></div>'; head.appendChild(b); }
      const goal = TECH_GOALS[t.name] || WEEKLY_GOAL_HRS;
      const c = t.d ? t.d.charged : null;
      const hit = c != null && c >= goal;
      const html = `${hit ? '✔ ' : ''}<b>${c != null ? f1(c) : '…'}</b> / ${f1(t.paid)}`;
      if (h.dataset.k !== html) { h.dataset.k = html; h.innerHTML = html; }
      h.classList.toggle('done', hit); b.classList.toggle('done', hit);
      b.firstElementChild.style.width = (c != null ? Math.min(100, c / goal * 100) : 0) + '%';
      const zero = t.d && t.d.zero > 0
        ? `\n$0 hours: ${f1(t.d.zero)} (${Object.entries(t.d.zcat).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${f1(v)}`).join(', ')})` : '';
      h.title = `This week — Billed ${c != null ? f1(c) : '…'} · Total ${f1(t.paid)}` +
        (c == null ? '' : hit ? `\n✔ Bonus hit (${goal} billed hrs)` : `\n${f1(goal - c)} billed hrs to bonus (${goal})`) + zero +
        (t.d && t.d.capped ? '\n(first 100 jobs only)' : '');
    });
  }

  // ---------- run once per visit; redraw if Tekmetric re-renders the board ----------
  let visited = false, pending = null;
  function tick() {
    if (!isTechBoard() || tvOn()) { visited = false; return; }
    if (!document.querySelector('main .horizontalScrollGradient')) return;
    if (!visited) { visited = true; render(); tally(); return; }
    const strip = document.querySelector('main .horizontalScrollGradient');
    const missing = !document.getElementById('jtb-shop') ||
      [...strip.children].some((c) => c.firstElementChild && !c.firstElementChild.querySelector(':scope > .jtb-h') && cache.summary &&
        cache.summary.techs.some((t) => t.name.toLowerCase() === txt(c.firstElementChild.querySelector('.flex-grow') || c).toLowerCase()));
    if (missing) render();
  }
  new MutationObserver((muts) => {
    if (pending) return;
    if (muts.every((m) => { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; return !e || !!e.closest('#jtb-shop,.jtb-h,.jtb-bar'); })) return;
    pending = setTimeout(() => { pending = null; tick(); }, 400);
  }).observe(document.body, { childList: true, subtree: true });
  tick();
})();
