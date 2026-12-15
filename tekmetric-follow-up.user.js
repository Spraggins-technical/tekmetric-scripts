// ==UserScript==
// @name         Tekmetric - Follow Up (declined work call list)
// @namespace    spraggins-auto-repair
// @version      1.2
// @description  Adds a "📞 Follow Up" button (off the RO screens). It reads Tekmetric's Declined Jobs report for a date range and turns it into a call list: one card per client/RO, biggest dollars first, with the phone number, the declined jobs, and a "Called" checkbox + note that every shop computer sees.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        GM_xmlhttpRequest
// @connect      docs.google.com
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-follow-up.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-follow-up.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - From the Job Board (or any screen that isn't an RO), click "📞 Follow Up" (bottom-left; drag it by "⠿").
  - Pick which declined work to call about (default: declined 3 to 30 days ago) and click "Load".
    It reads Tekmetric's Declined Jobs report (Marketable tab) in the background — nothing gets changed.
  - Each card = one RO: client, vehicle, what was declined and the total. Biggest dollars first.
  - "📞 Phone" looks up the number. "RO" opens the RO in a new tab.
  - Tick "Called" and type a short note (left voicemail, booked for Tuesday, not interested…), then "Save".
    Saved calls show on every shop computer (they're stored in the "Shop TV Board" Google Sheet).
  - "Hide called" hides the ones somebody already called.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS       = ['10130', '12649'];          // Longview (SAR1) + Tyler (SAR2)
  const SHEET_ID    = '1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g';   // "Shop TV Board"
  const SHEET_TAB   = 'Sticker Requests'; // the Google Form's response tab (shared with the oil sticker)
  const FORM_URL    = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD  = 'entry.1398448748';
  const RANGES = [                          // [label, from days ago, to days ago]
    ['Declined 3–30 days ago', 30, 3],
    ['Declined 1–14 days ago', 14, 1],
    ['Declined 30–90 days ago', 90, 30],
    ['Declined 90–180 days ago', 180, 90],
    ['Declined today', 0, 0],
  ];
  // ======================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const num = (t) => parseFloat(String(t || '').replace(/[^\d.-]/g, '')) || 0;
  const money = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const showHere = () => SHOPS.includes(shopId()) && !/\/repair-orders\/\d+/.test(location.pathname);
  const gm = (o) => new Promise((res) => GM_xmlhttpRequest({ timeout: 12000, ...o, onload: res, onerror: () => res(null), ontimeout: () => res(null) }));
  async function waitFor(fn, ms = 10000, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await sleep(step); }
    return null;
  }
  // "2026-11-01T00:00:00.000-05:00" — the format Tekmetric's report puts in its own address bar
  function isoLocal(d, endOfDay) {
    const x = new Date(d); if (endOfDay) x.setHours(23, 59, 59, 999); else x.setHours(0, 0, 0, 0);
    const off = -x.getTimezoneOffset(), sign = off >= 0 ? '+' : '-', a = Math.abs(off);
    const p = (n, l = 2) => String(n).padStart(l, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}:${p(x.getSeconds())}.${p(x.getMilliseconds(), 3)}${sign}${p(Math.floor(a / 60))}:${p(a % 60)}`;
  }
  function parseCSV(t) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // ---------- shared "called" notes (Google Form → sheet; no "id" field, so the sticker printer ignores them) ----------
  const LOCAL = 'jfu-calls';
  const loadLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL) || '{}'); } catch { return {}; } };
  async function loadCalls() {
    const calls = loadLocal();
    const r = await gm({ method: 'GET', url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET_TAB)}&headers=1&_=${Date.now()}` });
    if (r && r.status === 200 && !/^\s*</.test(r.responseText || '')) {
      parseCSV(r.responseText).slice(1).forEach((c) => {
        let x; try { x = JSON.parse(c[1] || ''); } catch { return; }
        if (!x || x.type !== 'followup' || !x.ro || x.shop !== shopId()) return;
        if (!calls[x.ro] || (x.ts || 0) >= (calls[x.ro].ts || 0)) calls[x.ro] = x;
      });
    }
    try { localStorage.setItem(LOCAL, JSON.stringify(calls)); } catch {}
    return calls;
  }
  function saveCall(rec) {
    const calls = loadLocal(); calls[rec.ro] = rec;
    try { localStorage.setItem(LOCAL, JSON.stringify(calls)); } catch {}
    return gm({ method: 'POST', url: FORM_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(rec))}` });
  }

  // ---------- read the Declined Jobs report in a hidden frame (view only) ----------
  let frame = null, frameUrl = '', framePage = -1, frameRange = '';
  function reportUrl(from, to, page) {
    return `/admin/shop/${shopId()}/reports/customer/declined-jobs?start=${encodeURIComponent(isoLocal(from))}&end=${encodeURIComponent(isoLocal(to, true))}&page=${page || 0}`;
  }
  async function openFrame(url) {
    if (!frame) {
      frame = document.createElement('iframe');
      Object.assign(frame.style, { position: 'fixed', left: '-3000px', top: '0', width: '1500px', height: '1000px', border: '0', visibility: 'hidden' });
      document.body.appendChild(frame);
    }
    frameUrl = url; framePage = +(url.match(/page=(\d+)/) || [0, 0])[1]; frameRange = url.replace(/&page=\d+/, '');
    frame.src = url;
    await sleep(800);
    const ready = await waitFor(() => {
      const d = frame.contentDocument; if (!d || !d.querySelector('main')) return null;
      const m = T(d.querySelector('main'));
      return (/No Declined Jobs/.test(m) || (/\d+\s*-\s*\d+ of \d+/.test(m) && d.querySelector('main table tbody tr a[href*="repair-orders"]'))) ? d : null;
    }, 60000, 400);
    if (ready) await sleep(600);
    return ready;
  }
  function pageRows(d, page) {
    const table = d.querySelector('main table'); if (!table) return [];
    const head = [...table.querySelectorAll('thead th')].map((h) => T(h).toLowerCase());
    const ix = (k) => head.findIndex((h) => h.startsWith(k));
    const iR = ix('ro'), iD = ix('date'), iC = ix('customer'), iO = ix('odometer'), iCat = ix('category'), iJ = ix('job'), iS = ix('subtotal');
    return [...table.querySelectorAll('tbody tr')].map((tr) => {
      const td = [...tr.children]; if (td.length < 7) return null;
      const a = td[iR] && td[iR].querySelector('a'); if (!a) return null;
      const cust = td[iC], veh = cust && cust.querySelector('span');
      const client = cust ? T(cust).replace(veh ? T(veh) : '', '').trim() : '';
      return { ro: T(a), href: a.getAttribute('href'), date: T(td[iD]), client, vehicle: veh ? T(veh) : '', odo: T(td[iO]),
        cat: T(td[iCat]).replace(/^\w+ - /, ''), job: T(td[iJ]), amt: num(T(td[iS])), page };
    }).filter(Boolean);
  }
  const pagText = (d) => (T(d.querySelector('main')).match(/\d+\s*-\s*\d+ of \d+/) || [''])[0];
  async function nextPage(d) {               // the report's own ">" button — much quicker than reloading the page
    const before = pagText(d);
    const lab = [...d.querySelectorAll('main *')].find((e) => /^\d+\s*-\s*\d+ of \d+$/.test(T(e)) && ![...e.children].some((c) => /of \d+/.test(T(c))));
    let box = lab; for (let i = 0; i < 5 && box && box.querySelectorAll('button').length < 2; i++) box = box.parentElement;
    const bs = box ? [...box.querySelectorAll('button')] : [];
    const nxt = bs[bs.length - 1];
    if (!nxt || nxt.disabled) return false;
    nxt.click();
    return !!(await waitFor(() => pagText(d) && pagText(d) !== before && d.querySelector('main table tbody tr a[href*="repair-orders"]'), 60000, 300));
  }
  async function loadReport(from, to, status) {
    const rows = [];
    status('Reading declined jobs… (the report takes a few seconds per page)');
    const d = await openFrame(reportUrl(from, to, 0));
    if (!d) throw new Error("the Declined Jobs report didn't load");
    for (let page = 0; page < 40; page++) {
      if (/No Declined Jobs/.test(T(d.querySelector('main')))) break;
      await sleep(400);
      framePage = page;
      rows.push(...pageRows(d, page));
      const m = pagText(d).match(/(\d+)\s*-\s*(\d+) of (\d+)/);
      if (!m || +m[2] >= +m[3]) break;
      status(`Reading declined jobs… ${m[2]} of ${m[3]}`);
      if (!(await nextPage(d))) break;
    }
    const by = {};
    rows.forEach((r) => {
      const g = by[r.href] || (by[r.href] = { ro: r.ro, href: r.href, client: r.client, vehicle: r.vehicle, date: r.date, odo: r.odo, page: r.page, jobs: [], total: 0 });
      g.jobs.push(r); g.total += r.amt;
    });
    return Object.values(by).sort((a, b) => b.total - a.total);
  }
  const phones = {};
  let lock = Promise.resolve();
  function lookupPhone(g, from, to) {              // one at a time — they share the hidden frame
    const run = lock.then(() => lookupPhoneNow(g, from, to));
    lock = run.catch(() => {});
    return run;
  }
  async function lookupPhoneNow(g, from, to) {
    if (phones[g.href]) return phones[g.href];
    await sleep(300);
    const url = reportUrl(from, to, g.page);
    let d = frame && framePage === g.page && frameRange === url.replace(/&page=\d+/, '') ? frame.contentDocument : null;
    if (!d || !d.querySelector('main table tbody tr a[href*="repair-orders"]')) d = await openFrame(url);
    if (!d) return '';
    const a = [...d.querySelectorAll('main table tbody tr a[href*="repair-orders"]')].find((x) => x.getAttribute('href') === g.href);
    const tr = a && a.closest('tr');
    const head = [...d.querySelectorAll('main table thead th')].map((h) => T(h));
    const btn = tr && tr.children[head.findIndex((h) => /Contact/.test(h))] && tr.children[head.findIndex((h) => /Contact/.test(h))].querySelector('button');
    if (!btn) return '';
    const before = new Set(d.querySelectorAll('.MuiPopover-paper'));
    btn.click();
    const pop = await waitFor(() => [...d.querySelectorAll('.MuiPopover-paper')].reverse().find((p) => /\(\d{3}\) \d{3}-\d{4}/.test(T(p)) && (!before.has(p) || p.offsetParent)), 5000);
    const txt = pop ? T(pop) : '';
    const bd = d.querySelector('.MuiPopover-root .MuiBackdrop-root'); if (bd) bd.click();
    d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const list = [...new Set((txt.match(/\(\d{3}\) \d{3}-\d{4}[^\n]*/g) || []).map((s) => s.trim()))];
    phones[g.href] = list.join('\n') || '(no phone on file)';
    return phones[g.href];
  }

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
    #jfu-btn { position: fixed; left: 18px; bottom: 18px; z-index: 1200; display: flex; align-items: center; gap: 4px; }
    #jfu-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #2e7d32; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jfu-btn .grip { cursor: grab; padding: 8px 4px; color: #2e7d32; font: 700 14px sans-serif; user-select: none; touch-action: none; }
    #jfu-pan { position: fixed; z-index: 1300; right: 16px; top: 70px; bottom: 16px; width: 520px; background: #f5f7f8; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.35);
      font: 14px Inter, Roboto, sans-serif; color: #1e2a30; display: flex; flex-direction: column; overflow: hidden; }
    #jfu-pan .hd { background: #2e7d32; color: #fff; padding: 10px 14px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    #jfu-pan .hd b { font-size: 16px; flex: 1; }
    #jfu-pan .hd select, #jfu-pan .hd button { font: 13px Inter, Roboto, sans-serif; border-radius: 6px; border: 0; padding: 6px 8px; }
    #jfu-pan .hd .x { background: none; color: #fff; font-size: 18px; cursor: pointer; }
    #jfu-pan .bar { padding: 6px 14px; font-size: 13px; color: #455a64; display: flex; gap: 12px; align-items: center; border-bottom: 1px solid #dde3e6; }
    #jfu-pan .list { overflow: auto; padding: 10px; flex: 1; }
    #jfu-pan .card { background: #fff; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; box-shadow: 0 1px 3px rgba(0,0,0,.12); border-left: 5px solid #ffa000; }
    #jfu-pan .card.done { border-left-color: #43a047; opacity: .75; }
    #jfu-pan .top { display: flex; justify-content: space-between; gap: 8px; }
    #jfu-pan .who { font-weight: 700; font-size: 15px; } #jfu-pan .tot { font-weight: 800; font-size: 15px; color: #c62828; white-space: nowrap; }
    #jfu-pan .sub { font-size: 12px; color: #607d8b; margin: 2px 0 6px; }
    #jfu-pan ul { margin: 0 0 6px; padding-left: 18px; font-size: 13px; } #jfu-pan li span { color: #607d8b; }
    #jfu-pan .act { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    #jfu-pan .act button, #jfu-pan .act a { font: 600 12px Inter, Roboto, sans-serif; border: 1px solid #cfd8dc; background: #fff; border-radius: 6px; padding: 5px 8px; cursor: pointer; color: #1e2a30; text-decoration: none; }
    #jfu-pan .act input[type=text] { flex: 1; min-width: 140px; padding: 5px 7px; border: 1px solid #cfd8dc; border-radius: 6px; font-size: 12px; }
    #jfu-pan .ph { font-weight: 700; white-space: pre-line; font-size: 13px; color: #1565c0; }
    #jfu-pan .was { font-size: 12px; color: #2e7d32; margin-top: 4px; }
    #jfu-pan .msg { padding: 30px; text-align: center; color: #607d8b; }
  `;
  document.head.appendChild(css);

  const wrap = document.createElement('div');
  wrap.id = 'jfu-btn';
  wrap.innerHTML = '<span class="grip" title="Drag to move · double-click to put back">⠿</span><button class="go">📞 Follow Up</button>';
  document.body.appendChild(wrap);
  wrap.querySelector('.go').onclick = togglePanel;
  setInterval(() => { wrap.style.display = showHere() ? '' : 'none'; }, 800);

  const POS_KEY = 'jfu-btn-pos';
  const place = (x, y) => { const r = wrap.getBoundingClientRect();
    Object.assign(wrap.style, { left: Math.max(4, Math.min(innerWidth - r.width - 4, x)) + 'px', top: Math.max(4, Math.min(innerHeight - r.height - 4, y)) + 'px', bottom: 'auto' }); };
  try { const p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); if (p) requestAnimationFrame(() => place(p.x, p.y)); } catch {}
  const grip = wrap.querySelector('.grip');
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const r = wrap.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    grip.setPointerCapture(e.pointerId);
    const mv = (ev) => place(ev.clientX - dx, ev.clientY - dy);
    const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up);
      const b = wrap.getBoundingClientRect(); try { localStorage.setItem(POS_KEY, JSON.stringify({ x: b.left, y: b.top })); } catch {} };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
  });
  grip.addEventListener('dblclick', () => { try { localStorage.removeItem(POS_KEY); } catch {} Object.assign(wrap.style, { left: '', top: '', bottom: '' }); });

  let state = { groups: [], calls: {}, from: null, to: null, hide: localStorage.getItem('jfu-hide') === '1' };
  function togglePanel() {
    let p = document.getElementById('jfu-pan');
    if (p) { p.remove(); if (frame) { frame.remove(); frame = null; } return; }
    p = document.createElement('div');
    p.id = 'jfu-pan';
    const saved = +(localStorage.getItem('jfu-range') || 0);
    p.innerHTML = `<div class="hd"><b>📞 Follow Up — declined work</b>
        <select class="rng">${RANGES.map((r, i) => `<option value="${i}" ${i === saved ? 'selected' : ''}>${esc(r[0])}</option>`).join('')}</select>
        <button class="load">Load</button><button class="x" title="Close">✕</button></div>
      <div class="bar"><span class="sum">Pick a range and click Load.</span><label style="margin-left:auto"><input type="checkbox" class="hide" ${state.hide ? 'checked' : ''}> Hide called</label></div>
      <div class="list"></div>`;
    document.body.appendChild(p);
    const $ = (s) => p.querySelector(s);
    $('.x').onclick = togglePanel;
    $('.hide').onchange = (e) => { state.hide = e.target.checked; localStorage.setItem('jfu-hide', state.hide ? '1' : '0'); render(); };
    $('.load').onclick = async () => {
      const i = +$('.rng').value; localStorage.setItem('jfu-range', String(i));
      const [, fromDays, toDays] = RANGES[i];
      const now = new Date();
      state.from = new Date(now.getTime() - fromDays * 86400000); state.to = new Date(now.getTime() - toDays * 86400000);
      $('.load').disabled = true;
      $('.list').innerHTML = '<div class="msg">Loading…</div>';
      try {
        const [groups, calls] = await Promise.all([loadReport(state.from, state.to, (t) => { $('.sum').textContent = t; }), loadCalls()]);
        state.groups = groups; state.calls = calls;
        render();
      } catch (e) {
        $('.list').innerHTML = `<div class="msg">⚠ Couldn't read the report: ${esc(e.message)}. Try again.</div>`;
      } finally { $('.load').disabled = false; }
    };
    if (state.groups.length) render();
  }
  function render() {
    const p = document.getElementById('jfu-pan'); if (!p) return;
    const $ = (s) => p.querySelector(s);
    const list = state.groups.filter((g) => !(state.hide && state.calls[g.ro] && state.calls[g.ro].called));
    const called = state.groups.filter((g) => state.calls[g.ro] && state.calls[g.ro].called).length;
    $('.sum').textContent = `${state.groups.length} ROs · ${money(state.groups.reduce((s, g) => s + g.total, 0))} declined · ${called} called`;
    if (!list.length) { $('.list').innerHTML = `<div class="msg">${state.groups.length ? 'Everyone in this range has been called. 👍' : 'No declined work in this range.'}</div>`; return; }
    $('.list').innerHTML = list.map((g, i) => {
      const c = state.calls[g.ro] || {};
      const jobs = g.jobs.sort((a, b) => b.amt - a.amt);
      return `<div class="card ${c.called ? 'done' : ''}" data-i="${state.groups.indexOf(g)}">
        <div class="top"><div class="who">${esc(g.client)}</div><div class="tot">${money(g.total)}</div></div>
        <div class="sub">${esc(g.vehicle)} · RO #${esc(g.ro)} · declined ${esc(g.date)} · ${esc(g.odo)} mi</div>
        <ul>${jobs.slice(0, 8).map((j) => `<li>${esc(j.job)} <span>— ${money(j.amt)}</span></li>`).join('')}${jobs.length > 8 ? `<li><span>+ ${jobs.length - 8} more</span></li>` : ''}</ul>
        <div class="act"><button class="ph-b">📞 Phone</button><a href="${esc(g.href)}" target="_blank">RO ↗</a>
          <label><input type="checkbox" class="cl" ${c.called ? 'checked' : ''}> Called</label>
          <input type="text" class="nt" placeholder="Note (voicemail, booked Tue, not interested…)" value="${esc(c.note || '')}"><button class="sv">Save</button></div>
        <div class="ph">${esc(phones[g.href] || '')}</div>
        ${c.ts ? `<div class="was">${c.called ? '✔ Called' : 'Note'} ${esc(new Date(c.ts).toLocaleDateString())}${c.note ? ' — ' + esc(c.note) : ''}</div>` : ''}
      </div>`;
    }).join('');
    p.querySelectorAll('.card').forEach((card) => {
      const g = state.groups[+card.dataset.i];
      card.querySelector('.ph-b').onclick = async (e) => {
        e.target.disabled = true; card.querySelector('.ph').textContent = 'Looking up…';
        card.querySelector('.ph').textContent = await lookupPhone(g, state.from, state.to).catch(() => '') || '(couldn\'t read it — open the RO)';
        e.target.disabled = false;
      };
      card.querySelector('.sv').onclick = async (e) => {
        const rec = { type: 'followup', shop: shopId(), ro: g.ro, called: card.querySelector('.cl').checked, note: card.querySelector('.nt').value.trim().slice(0, 200), ts: Date.now() };
        e.target.disabled = true; e.target.textContent = 'Saving…';
        const r = await saveCall(rec);
        state.calls[g.ro] = rec;
        e.target.textContent = r && r.status < 400 ? 'Saved ✔' : 'Saved here only';
        setTimeout(render, 900);
      };
    });
  }
})();
