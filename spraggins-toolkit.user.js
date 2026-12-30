// ==UserScript==
// @name          Spraggins Toolkit (all Tekmetric add-ons in one)
// @namespace     spraggins-auto-repair
// @version       1.35
// @description   Every Spraggins Tekmetric add-on in one script. Tampermonkey icon -> "Toolkit settings" to tick which ones this computer uses (Advisor, Tech, TV PC, Announcer PC, Payroll presets).
// @match         https://shop.tekmetric.com/*
// @match         https://shop.usautoforce.com/*
// @match         https://order.ntw.com/*
// @require       https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js
// @require       https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js
// @require       https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js
// @grant         GM_registerMenuCommand
// @grant         GM_xmlhttpRequest
// @grant         GM_openInTab
// @grant         GM_setValue
// @grant         GM_getValue
// @grant         GM_deleteValue
// @grant         GM_addValueChangeListener
// @connect       docs.google.com
// @connect       raw.githubusercontent.com
// @connect       127.0.0.1
// @connect       localhost
// @connect       googleusercontent.com
// @run-at        document-idle
// @updateURL     https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/spraggins-toolkit.user.js
// @downloadURL   https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/spraggins-toolkit.user.js
// ==/UserScript==

/*
  SPRAGGINS TOOLKIT — how to use
  - Install this ONE script instead of the separate ones. Then remove (or turn off) the separate scripts on that
    computer for anything ticked here, or that feature runs twice.
  - Tampermonkey icon -> "Toolkit settings": tick the features this computer uses, or click a preset
    (Advisor, Tech, TV PC, Announcer PC, Payroll), then "Save and reload". The first time, the settings open by themselves.
  - The choice is saved on this computer only (this Chrome profile).
  - Each feature below is a copy of its separate script, unchanged. DON'T edit the sections here:
    change the separate tekmetric-*.user.js script (raise its @version), then run build-toolkit.ps1,
    which rebuilds this file and raises its version.

  UPDATES:
  - 1.0  First version: all 13 scripts in one, with "Toolkit settings" and role presets.
  - 1.2  Added "Alignment results (TV PC only)" (also in the TV PC preset).
  - 1.4  Alignment is now a "📐 Alignment" button on the Hunter PC (new "Hunter PC" preset; no longer in TV PC).
  - 1.5  Added "Tire to Estimate" (Advisor preset).
  - 1.7  "Tire to Estimate" turns on by itself wherever "Tires" is ticked.
  - 1.9  Added "RO Status Announcer" (its own checkbox, not in any preset).
  - later versions: rebuilt from the separate scripts (see each section's "from ... vX" line).
*/

const SAR_TOOLKIT = (function () {
  'use strict';
  const KEY = 'sar-toolkit-features';
  const FEATURES = [
    { id: 'followup', name: 'Follow Up', where: 'admin' },
    { id: 'review', name: 'Review', where: 'admin' },
    { id: 'tires', name: 'Tires', where: 'tires' },
    { id: 'tire2est', name: 'Tire to Estimate (on with Tires)', where: 'tires', with: 'tires' },
    { id: 'bglpp', name: 'BG LPP', where: 'admin' },
    { id: 'oil', name: 'Oil Sticker – send button (any PC)', where: 'admin' },
    { id: 'printer', name: 'Oil Sticker – PRINTER (DYMO PC only)', where: 'tek' },
    { id: 'alignment', name: 'Alignment button (Hunter PC)', where: 'admin' },
    { id: 'nudges', name: 'Advisor Nudges', where: 'admin' },
    { id: 'techhours', name: 'Tech Board Hours', where: 'admin' },
    { id: 'inspection', name: 'Inspection Helper', where: 'admin' },
    { id: 'tvmode', name: 'TV Mode', where: 'admin' },
    { id: 'announcer', name: 'New Vehicle Announcer', where: 'admin' },
    { id: 'sheetann', name: 'Sheet Announcer', where: 'tek' },
    { id: 'statusann', name: 'RO Status Announcer (Q/C, Finished checking)', where: 'admin' },
    { id: 'apptrem', name: 'Appointment Reminders (on with Follow Up)', where: 'admin', with: 'followup' },
    { id: 'payroll', name: 'Payroll Tally', where: 'admin' }
  ];
  const PRESETS = [
    { name: 'Advisor',      ids: ['followup', 'review', 'tires', 'tire2est', 'bglpp', 'oil', 'nudges', 'techhours', 'apptrem'] },
    { name: 'Tech',         ids: ['inspection', 'oil'] },
    { name: 'TV PC',        ids: ['tvmode', 'printer'] },
    { name: 'Hunter PC',    ids: ['alignment'] },
    { name: 'Announcer PC', ids: ['announcer', 'sheetann'] },
    { name: 'Payroll',      ids: ['payroll'] },
  ];

  const top = window.top === window;
  const onTek = location.hostname === 'shop.tekmetric.com';
  const onAdmin = onTek && /^\/admin\/shop\//.test(location.pathname);
  const onTireSite = /(^|\.)usautoforce\.com$|(^|\.)ntw\.com$/.test(location.hostname);

  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : null; } catch { return null; } };
  const ticked = load() || [];

  function allowed(id) {
    const f = FEATURES.find((x) => x.id === id);
    if (!f || !top) return false;
    if (f.where === 'tires' && onTireSite) return true;   // only fills the size box when opened from the Tires button
    if (!ticked.includes(id) && !(f.with && ticked.includes(f.with))) return false;
    return f.where === 'tek' ? onTek : onAdmin;
  }

  function run(id, fn) {
    if (!allowed(id)) return;
    try { fn(); } catch (e) { console.error('[Spraggins Toolkit] ' + id + ' stopped:', e); }
  }

  // ---------- settings window ----------
  function openSettings() {
    if (document.getElementById('sar-tk-settings')) return;
    const css = `
      #sar-tk-settings { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.45);
        display: flex; align-items: center; justify-content: center; font: 14px/1.4 Arial, sans-serif; color: #222; }
      #sar-tk-settings .box { background: #fff; border-radius: 10px; padding: 18px 20px; width: 380px; max-height: 90vh;
        overflow: auto; box-shadow: 0 10px 40px rgba(0,0,0,.35); }
      #sar-tk-settings h2 { margin: 0 0 4px; font-size: 18px; }
      #sar-tk-settings .sub { color: #666; font-size: 12px; margin-bottom: 12px; }
      #sar-tk-settings .presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
      #sar-tk-settings button { border: 1px solid #bbb; background: #f4f4f4; border-radius: 6px; padding: 5px 10px;
        cursor: pointer; font: inherit; color: #222; }
      #sar-tk-settings button:hover { background: #e8e8e8; }
      #sar-tk-settings button.go { background: #1565c0; border-color: #1565c0; color: #fff; }
      #sar-tk-settings label { display: flex; align-items: center; gap: 8px; padding: 3px 0; cursor: pointer; }
      #sar-tk-settings .row { display: flex; justify-content: space-between; gap: 8px; margin-top: 14px; }
      #sar-tk-settings .note { font-size: 12px; color: #8a4b00; background: #fff4e0; border-radius: 6px; padding: 6px 8px; margin-top: 10px; }`;
    const wrap = document.createElement('div');
    wrap.id = 'sar-tk-settings';
    wrap.innerHTML = `<style>${css}</style><div class="box">
      <h2>Spraggins Toolkit</h2>
      <div class="sub">Pick what this computer uses. Saved on this computer only.</div>
      <div class="presets">${PRESETS.map((p, i) => `<button data-p="${i}" title="Tick only: ${p.ids.map((id) => FEATURES.find((f) => f.id === id).name).join(', ')}">${p.name}</button>`).join('')}</div>
      <div class="list">${FEATURES.map((f) => `<label><input type="checkbox" value="${f.id}"${ticked.includes(f.id) || (f.with && ticked.includes(f.with)) ? ' checked' : ''}> ${f.name}</label>`).join('')}</div>
      <div class="note">If this computer still has the old separate script for a ticked feature, remove it in Tampermonkey, or that feature runs twice.</div>
      <div class="row"><button data-a="none">Untick all</button><span><button data-a="cancel">Cancel</button> <button class="go" data-a="save">Save and reload</button></span></div>
    </div>`;
    const boxes = () => [...wrap.querySelectorAll('input[type=checkbox]')];
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === wrap) { wrap.remove(); return; }
      if (!b) return;
      if (b.dataset.p) { const ids = PRESETS[+b.dataset.p].ids; boxes().forEach((c) => { c.checked = ids.includes(c.value); }); return; }
      if (b.dataset.a === 'none') boxes().forEach((c) => { c.checked = false; });
      if (b.dataset.a === 'cancel') wrap.remove();
      if (b.dataset.a === 'save') {
        localStorage.setItem(KEY, JSON.stringify(boxes().filter((c) => c.checked).map((c) => c.value)));
        location.reload();
      }
    });
    document.body.appendChild(wrap);
  }

  if (top && onTek) {
    if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('Toolkit settings', openSettings);
    if (!load() && onAdmin) openSettings();   // first time on this computer: ask which features to use
  }

  return { run, openSettings, ticked, FEATURES, PRESETS };
})();

// #############################################################################################
// ##  Follow Up  —  from tekmetric-follow-up.user.js v1.2 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('followup', function () {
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
});

// #############################################################################################
// ##  Review  —  from tekmetric-review-request.user.js v1.7 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('review', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - On an RO (best when the car is ready or just picked up), click "⭐ Review" (in the "⠿ Tools" box, bottom-left).
  - On the Payment tab, a big glowing "⭐ Ask for a Review" card (same size as the payment buttons) sits under the
    Repair Order Summary. Drag it by ⠿ if you like; it's back under the summary every time the Payment tab is opened.
  - The Chat opens with the message typed in. Read it, change anything you like, then press Send in the Chat.
  - The button shows "⭐ Review ✓" on ROs you've already used it on (on this computer), so a client doesn't get asked twice.
  - To change the wording, edit MESSAGE below ({first} = client's first name, {link} = that shop's review link). Works at Longview (SAR1) and Tyler (SAR2).
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  // Google's short review link for each shop (Tekmetric shop id → link)
  const REVIEW_LINKS = {
    '10130': 'https://g.page/r/CRC5CY81vgGyEAE/review',   // SAR1 — Longview
    '12649': 'https://g.page/r/CToGf0mceUNvEAE/review',   // SAR2 — Tyler
  };
  const SHOPS = Object.keys(REVIEW_LINKS);
  const MESSAGE = 'Thanks for choosing Spraggins Auto Repair, {first}! Questions or concerns? Just reply here, we\'re happy to help. We\'d also be grateful for a Google review: {link}';
  // ======================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const roId = () => (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1] || '';
  const onRO = () => SHOPS.includes(shopId()) && !!roId();
  async function waitFor(fn, ms = 8000, step = 200) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await sleep(step); }
    return null;
  }
  const ASKED = 'jrr-asked';
  const asked = () => { try { return JSON.parse(localStorage.getItem(ASKED) || '{}'); } catch { return {}; } };

  function firstName() {
    const m = document.title.match(/RO #\d+:\s*(.*?)'s\s/);
    let n = m ? m[1].trim() : '';
    n = n.split(/\s+/)[0] || '';
    if (!n || /^(mr|mrs|ms|dr)\.?$/i.test(n)) return '';   // no usable first name: the message leaves the name out
    return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
  }
  function toast(msg, bad) {
    const t = document.createElement('div');
    t.textContent = msg;
    Object.assign(t.style, { position: 'fixed', left: '50%', bottom: '80px', transform: 'translateX(-50%)', zIndex: 1400, background: bad ? '#c62828' : '#263238', color: '#fff',
      padding: '10px 16px', borderRadius: '8px', font: '600 14px Inter, Roboto, sans-serif', boxShadow: '0 4px 16px rgba(0,0,0,.3)', maxWidth: '520px', textAlign: 'center' });
    document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
  }

  async function ask() {
    const chatBtn = document.querySelector('[data-testid="ro-sidebar-chat-button"]');
    const findBox = () => [...document.querySelectorAll('textarea')].find((t) => /type a message/i.test(t.placeholder || '') && t.offsetParent);
    let box = findBox();
    if (!box) {
      if (!chatBtn) { toast("Couldn't find the Chat button on this RO (is the sidebar open?).", true); return; }
      chatBtn.click();
      box = await waitFor(findBox);
    }
    if (!box) { toast("The Chat didn't open — click Chat yourself and try again.", true); return; }
    if (box.value.trim()) { toast('The chat box already has text in it — clear it first so nothing gets mixed together.', true); box.focus(); return; }
    const first = firstName();
    // no name: drop "{first}" and the comma/space before it ("…Auto Repair, {first}!" → "…Auto Repair!")
    const msg = (first ? MESSAGE.replace(/\{first\}/g, first) : MESSAGE.replace(/,?\s*\{first\}/g, '')).replace(/\{link\}/g, REVIEW_LINKS[shopId()]);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, msg);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.focus(); box.setSelectionRange(0, 0); box.scrollTop = 0;
    const a = asked(); a[roId()] = Date.now();
    try { localStorage.setItem(ASKED, JSON.stringify(a)); } catch {}
    refresh();
    toast('⭐ Review text is ready in the Chat — read it over, then press Send.');
  }

  // ---------- button ----------
  const css = document.createElement('style');
  css.textContent = `
    #jrr-btn { display: flex; align-items: center; gap: 4px; }
    #jrr-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #f9a825; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jrr-btn .go.done { background: #9e9e9e; }
    #jrr-btn .grip { cursor: grab; padding: 8px 4px; color: #f9a825; font: 700 14px sans-serif; user-select: none; touch-action: none; }`;
  document.head.appendChild(css);
  const wrap = document.createElement('div');
  wrap.id = 'jrr-btn';
  wrap.innerHTML = '<button class="go" title="Type a review request into this RO\'s Chat">⭐ Review</button>';
  sarDock(wrap, 4);
  const go = wrap.querySelector('.go');
  go.onclick = ask;
  function refresh() {
    wrap.style.display = onRO() ? '' : 'none';
    const done = onRO() && asked()[roId()];
    go.classList.toggle('done', !!done);
    go.textContent = done ? '⭐ Review ✓' : '⭐ Review';
    card.classList.toggle('done', !!done);
    card.querySelector('.lbl').textContent = done ? 'Review asked ✓' : 'Ask for a Review';
  }

  // ---------- big Review card under "Repair Order Summary" (Payment tab) ----------
  // On the Payment tab a card the size of the payment buttons (Cash Payment, Credit or Debit …) sits right under the
  // Repair Order Summary. It's part of the page (takes its own space), so it never covers anything, and payment
  // windows open on top of it like everything else. It glows slowly so advisors notice it. Drag it by ⠿ to move
  // it; it's back under the Repair Order Summary every time the Payment tab is opened.
  const pcss = document.createElement('style');
  pcss.textContent = `
    #jrr-pay { position: relative; z-index: 5; margin-top: 16px; }
    #jrr-pay.drag { opacity: .9; }
    #jrr-pay .card { width: 100%; height: 144px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
      border: 0; border-radius: 8px; color: #fff; background: #0d2c54; cursor: pointer; font: 600 18px Inter, Roboto, sans-serif;
      animation: jrr-glow 2.6s ease-in-out infinite; }
    #jrr-pay .card .ico { font-size: 26px; line-height: 1; letter-spacing: 3px; }
    #jrr-pay .card .sub { font: 500 12px Inter, Roboto, sans-serif; opacity: .9; }
    #jrr-pay .card.done { background: #78909c; animation: none; }
    #jrr-pay .grip { position: absolute; top: 6px; left: 8px; z-index: 1; padding: 2px 4px; color: #fff; font: 700 18px sans-serif;
      cursor: grab; user-select: none; touch-action: none; }
    #jrr-pay.drag .grip { cursor: grabbing; }
    @keyframes jrr-glow {
      0%, 100% { background: #0d2c54; box-shadow: 0 0 0 0 rgba(255,193,7,.75); transform: scale(1); }
      50%      { background: #1a4480; box-shadow: 0 0 0 10px rgba(255,193,7,0); transform: scale(1.02); }
    }`;
  document.head.appendChild(pcss);
  const pop = document.createElement('div');
  pop.id = 'jrr-pay';
  pop.innerHTML = '<span class="grip" title="Drag to move">⠿</span>'
    + '<button class="card" title="Type a review request into this RO\'s Chat"><span class="ico">⭐⭐⭐⭐⭐</span><span class="lbl">Ask for a Review</span>'
    + '<span class="sub">Types the review text into the Chat</span></button>';
  const card = pop.querySelector('.card');
  card.onclick = ask;
  let off = { x: 0, y: 0 };
  const onPay = () => onRO() && /\/payment(\/|$)/.test(location.pathname);
  const summaryCol = () => {
    const h = [...document.querySelectorAll('h4')].find((e) => T(e) === 'Repair Order Summary' && e.offsetParent);
    return h && h.parentElement;
  };
  setInterval(() => {
    const col = onPay() && summaryCol();
    if (!col) { if (pop.isConnected) pop.remove(); return; }
    if (pop.parentElement !== col) { off = { x: 0, y: 0 }; pop.style.translate = ''; col.appendChild(pop); }   // Payment tab (re)opened: back under the summary
    else if (col.lastElementChild !== pop) col.appendChild(pop);   // keep it last if Tekmetric adds something to the column
  }, 300);
  const pgrip = pop.querySelector('.grip');
  pgrip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const r = pop.getBoundingClientRect();
    const base = { l: r.left - off.x, t: r.top - off.y, w: r.width, h: r.height };   // where it sits with no move
    const sx = e.clientX - off.x, sy = e.clientY - off.y;
    pgrip.setPointerCapture(e.pointerId);
    pop.classList.add('drag');
    const mv = (ev) => {   // kept fully on screen
      off.x = Math.max(4 - base.l, Math.min(innerWidth - 4 - base.l - base.w, ev.clientX - sx));
      off.y = Math.max(4 - base.t, Math.min(innerHeight - 4 - base.t - base.h, ev.clientY - sy));
      pop.style.translate = off.x + 'px ' + off.y + 'px';
    };
    const up = () => { pgrip.removeEventListener('pointermove', mv); pgrip.removeEventListener('pointerup', up); pgrip.removeEventListener('pointercancel', up); pop.classList.remove('drag'); };
    pgrip.addEventListener('pointermove', mv); pgrip.addEventListener('pointerup', up); pgrip.addEventListener('pointercancel', up);
  });

  setInterval(refresh, 800); refresh();


  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  Tires  —  from tekmetric-tire-lookup.user.js v1.7 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('tires', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - On an RO click "🛞 Tires" (in the "⠿ Tools" box, bottom-left).
  - The size box fills itself if the tech typed it in the inspection (Inspection Helper > Measurements > Tire size),
    if it is written anywhere on the RO (like a tire finding "225/65R17"),
    or if you looked this vehicle up before. Otherwise type it: 225/65R17, 2256517 or LT265/70R17 all work.
  - Click "U.S. AutoForce", "NTW" or "Both". The size is copied (paste with Ctrl+V) and the site opens in a new tab.
    If the tire site's size/search box can be found, the size is typed into it for you.
  - If the site asks you to sign in first, sign in: the size is kept (15 min) and typed in once the search page shows.
    Let Chrome save the password so signing in is one click.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS = ['10130', '12649'];   // Longview (SAR1) + Tyler (SAR2)
  const SITES = { usaf: { name: 'U.S. AutoForce', url: 'https://shop.usautoforce.com/' }, ntw: { name: 'NTW', url: 'https://order.ntw.com/' } };
  // ======================================

  // Metric: 225/65R17, P215/55ZR17, LT265/70R17, 265/70R17LT, 245/75/16, 245-75-16, 245 75 16, 2256517
  // Flotation: 35x12.50R20LT, 33X12.5-15, 31x10.50R15, 37 x 13.50 R 22
  const METRIC_RE = /\b(P|LT|ST|T)?\s?([1-3]\d{2})\s?[\/\s-]\s?([2-9][05])\s?(?:Z?R|[\/\s-])\s?(1\d|2[0-6])(\.5)?\s?(LT)?(?!\d|\.\d)/i;
  const FLOAT_RE  = /\b(2[6-9]|3\d|4[0-4])\s?[xX×]\s?(\d{1,2}(?:\.\d{1,2})?)\s?(?:Z?R|-|\/|\s)\s?(1[4-9]|2\d)(\.5)?\s?(LT)?(?!\d|\.\d)/;
  const COMPACT_RE = /^(P|LT)?([1-3]\d{2})([2-9][05])(1\d|2[0-6])(LT)?$/i;
  function parseSize(s) {
    s = String(s || '').trim();
    let m = s.match(FLOAT_RE);
    if (m) { let w = m[2]; if (/^\d+\.\d$/.test(w)) w += '0'; return { kind: 'float', d: m[1], w, r: m[3] + (m[4] || '') }; }
    m = s.match(METRIC_RE);
    if (m) return { kind: 'metric', pre: (m[1] || '').toUpperCase(), w: m[2], a: m[3], r: m[4] + (m[5] || ''), suf: m[6] ? 'LT' : '' };
    m = s.replace(/\s/g, '').match(COMPACT_RE);
    if (m) return { kind: 'metric', pre: (m[1] || '').toUpperCase(), w: m[2], a: m[3], r: m[4], suf: m[5] ? 'LT' : '' };
    return null;
  }
  const findSize = (text) => { const t = String(text || ''); const m = t.match(FLOAT_RE) || t.match(METRIC_RE); return m ? parseSize(m[0]) : null; };
  const pretty = (z) => z.raw ? z.raw : z.kind === 'float' ? `${z.d}X${z.w}R${z.r}LT` : `${z.pre}${z.w}/${z.a}R${z.r}${z.suf && !z.pre ? 'LT' : ''}`;
  const compact = (z) => z.raw ? z.raw : z.kind === 'float' ? `${z.d}${z.w.replace('.', '')}${z.r.replace('.', '')}` : `${z.w}${z.a}${z.r.replace('.', '')}`;

  // ---------- on the tire sites: fill the size box if we came from Tekmetric ----------
  if (/usautoforce\.com|ntw\.com/.test(location.hostname)) {
    // The size rides in the link (#jtire=...). A sign-in page drops it, so it's also kept in this tab's sessionStorage
    // for 15 minutes and filled in once the search page shows up after you sign in.
    const KEEP = 'jtl-size-wait';
    const fromHash = decodeURIComponent((location.hash.match(/jtire=([^&]+)/) || [])[1] || '');
    if (fromHash) try { sessionStorage.setItem(KEEP, JSON.stringify({ size: fromHash, ts: Date.now() })); } catch {}
    let kept = null; try { kept = JSON.parse(sessionStorage.getItem(KEEP) || 'null'); } catch {}
    if (kept && Date.now() - kept.ts > 15 * 60e3) { try { sessionStorage.removeItem(KEEP); } catch {} kept = null; }
    const z = parseSize(fromHash || (kept && kept.size));
    if (!z) return;
    const signIn = () => [...document.querySelectorAll('input[type=password]')].some((i) => i.offsetParent);
    let t0 = Date.now();
    const iv = setInterval(() => {
      if (signIn()) { t0 = Date.now(); return; }   // still on the sign-in page: wait, keep the size for the next page
      if (Date.now() - t0 > 20000) return clearInterval(iv);
      const inputs = [...document.querySelectorAll('input[type=text],input[type=search],input:not([type])')].filter((i) => i.offsetParent && !i.value);
      const box = inputs.find((i) => /size|tire/i.test([i.placeholder, i.name, i.id, i.getAttribute('aria-label')].join(' '))) ||
                  inputs.find((i) => /search|keyword|part/i.test([i.placeholder, i.name, i.id, i.getAttribute('aria-label')].join(' ')));
      if (!box) return;
      clearInterval(iv);
      try { sessionStorage.removeItem(KEEP); } catch {}
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, compact(z));
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
      box.focus();
    }, 700);
    return;
  }

  // ---------- Tekmetric ----------
  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const onRO = () => SHOPS.includes(shopId()) && /\/repair-orders\/\d+/.test(location.pathname);
  function sidebarValue(label) {
    const lab = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && T(e) === label);
    if (!lab) return '';
    for (let box = lab.parentElement, i = 0; box && i < 3; box = box.parentElement, i++) {
      const rest = T(box).replace(label, '').trim();
      if (rest && rest.length < 40) return rest.split('\n')[0].trim();
    }
    return '';
  }
  const vin = () => (sidebarValue('VIN').match(/[A-HJ-NPR-Z0-9]{17}/i) || [''])[0].toUpperCase();
  const MEM = 'jtl-sizes';
  const mem = () => { try { return JSON.parse(localStorage.getItem(MEM) || '{}'); } catch { return {}; } };
  const roId = () => (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1] || '';
  const RO_MEM = 'jtl-ro-sizes';
  function scanPage() {           // tire size written anywhere on the tab you're looking at (findings, concerns, notes)
    const texts = [...document.querySelectorAll('textarea, input[type=text]')].map((t) => t.value).concat(T(document.querySelector('main')));
    for (const t of texts) { const z = findSize(t); if (z) return z; }
    return null;
  }
  function rememberFromPage() {   // runs in the background, so a size seen on the Inspections tab is known on every tab
    if (!onRO()) return;
    const z = scanPage(); if (!z) return;
    try { const m = JSON.parse(localStorage.getItem(RO_MEM) || '{}'); if (m[roId()] !== pretty(z)) { m[roId()] = pretty(z); localStorage.setItem(RO_MEM, JSON.stringify(m)); } } catch {}
  }
  setInterval(rememberFromPage, 3000);
  async function readInspection() {   // the tech's "Tire size: 225/65R17." (Inspection Helper > Measurements) — read only, no tab switching
    try {
      const r = await fetch(`/api/shop/${shopId()}/repair-orders/${roId()}/inspections`, { credentials: 'include' });
      if (!r.ok) return null;
      const tasks = [];
      for (const ins of await r.json()) for (const g of ins.inspectionTasks || []) for (const t of g.tasks || []) if (t.finding) tasks.push(t);
      tasks.sort((a, b) => (/tire/i.test(b.name) ? 1 : 0) - (/tire/i.test(a.name) ? 1 : 0));   // the Tires line first
      for (const t of tasks) {
        const tag = String(t.finding).match(/Tire size:\s*([^\n]+)/i);
        const z = (tag && findSize(tag[1])) || findSize(t.finding);
        if (z) return z;
      }
    } catch {}
    return null;
  }
  async function guessSize() {
    const z = scanPage();
    if (z) return { size: pretty(z), from: 'found on this RO' };
    const zi = await readInspection();
    if (zi) return { size: pretty(zi), from: 'from the tech\'s inspection' };
    try { const s = JSON.parse(localStorage.getItem(RO_MEM) || '{}')[roId()]; if (s) return { size: s, from: 'found on this RO' }; } catch {}
    const v = vin(); const saved = v && mem()[v];
    if (saved) return { size: saved, from: 'used last time for this vehicle' };
    return { size: '', from: '' };
  }

  const css = document.createElement('style');
  css.textContent = `
    #jtl-btn { display: flex; align-items: center; gap: 4px; }
    #jtl-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #455a64; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jtl-btn .grip { cursor: grab; padding: 8px 4px; color: #455a64; font: 700 14px sans-serif; user-select: none; touch-action: none; }
    #jtl-pop { position: fixed; z-index: 1300; width: 300px; background: #fff; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px Inter, Roboto, sans-serif; color: #1e2a30; padding: 14px 16px; }
    #jtl-pop h3 { margin: 0 0 8px; font-size: 16px; display: flex; justify-content: space-between; } #jtl-pop h3 button { border: 0; background: none; font-size: 18px; cursor: pointer; }
    #jtl-pop input { width: 100%; box-sizing: border-box; padding: 8px; border: 1px solid #cfd8dc; border-radius: 6px; font: 700 20px Inter, Roboto, sans-serif; }
    #jtl-pop .src { font-size: 12px; color: #607d8b; margin: 4px 0 8px; min-height: 15px; }
    #jtl-pop .b { display: flex; gap: 6px; } #jtl-pop .b button { flex: 1; border: 0; border-radius: 8px; padding: 9px 4px; font-weight: 700; color: #fff; background: #1565c0; cursor: pointer; }
    #jtl-pop .b .both { background: #2e7d32; }`;
  document.head.appendChild(css);
  const wrap = document.createElement('div');
  wrap.id = 'jtl-btn';
  wrap.innerHTML = '<button class="go">🛞 Tires</button>';
  sarDock(wrap, 3);
  wrap.querySelector('.go').onclick = openPop;
  setInterval(() => { wrap.style.display = onRO() ? '' : 'none'; if (!onRO()) { const p = document.getElementById('jtl-pop'); if (p) p.remove(); } }, 800);

  async function openPop() {
    let p = document.getElementById('jtl-pop');
    if (p) { p.remove(); return; }
    const g = await guessSize(), b = wrap.getBoundingClientRect();
    p = document.createElement('div');
    p.id = 'jtl-pop';
    p.style.left = Math.min(innerWidth - 320, Math.max(8, b.left)) + 'px';
    p.style.bottom = Math.max(8, innerHeight - b.top + 8) + 'px';
    p.innerHTML = `<h3>🛞 Tire lookup <button title="Close">✕</button></h3>
      <input class="sz" placeholder="225/65R17" value="${esc(g.size)}">
      <div class="src">${g.from ? 'Size ' + esc(g.from) + '. Check it against the tire.' : 'Type the size from the tire sidewall.'}</div>
      <div class="b"><button data-s="usaf">U.S. AutoForce</button><button data-s="ntw">NTW</button><button class="both" data-s="both">Both</button></div>`;
    document.body.appendChild(p);
    const $ = (s) => p.querySelector(s);
    $('h3 button').onclick = () => p.remove();
    $('.sz').focus(); $('.sz').select();
    $('.sz').onkeydown = (e) => { if (e.key === 'Enter') $('.both').click(); };
    p.querySelectorAll('.b button').forEach((btn) => {
      btn.onclick = () => {
        const typed = $('.sz').value.trim();
        if (!typed) { $('.src').textContent = 'Type the tire size first.'; return; }
        const z = parseSize(typed) || { raw: typed.toUpperCase().replace(/\s+/g, '') };   // anything else is sent exactly as typed
        $('.sz').value = pretty(z);
        const v = vin(); if (v) { const m = mem(); m[v] = pretty(z); try { localStorage.setItem(MEM, JSON.stringify(m)); } catch {} }
        try { navigator.clipboard.writeText(compact(z)); } catch {}
        const which = btn.dataset.s === 'both' ? ['usaf', 'ntw'] : [btn.dataset.s];
        // Tampermonkey's own tab opener — Chrome's pop-up blocker only lets a page open ONE tab per click
        which.forEach((k) => GM_openInTab(SITES[k].url + '#jtire=' + encodeURIComponent(pretty(z)), { active: k === which[0], insert: true, setParent: true }));
        $('.src').textContent = `✔ ${compact(z)} copied — paste with Ctrl+V if the site doesn't fill it in.`;
      };
    });
  }


  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  Tire to Estimate (on with Tires)  —  from tekmetric-tire-to-estimate.user.js v1.0 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('tire2est', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  1. On the RO click "🛞 Tires" and pick U.S. AutoForce / NTW (needs the Tire Lookup script or the Toolkit's "Tires").
     This script remembers which RO you came from.
  2. On the tire site, click "➕ Add to Tekmetric" under the tire you want, check the qty (4 unless you change it), click "Send".
     Nothing is ordered or put in the cart.
  3. Go back to the RO's Estimate tab. Open the job for the tires (pencil). The tire goes into an empty Tires line
     (ADD PART → Add part manually → type: Tires), or into a new Tires line if the job's name has "tire" in it,
     or click "Put it in this job" in the ⠿ Tools box. Until then it waits (the ⠿ Tools box shows "🛞 Tire waiting").
  4. Check the line and click SAVE yourself. The parts matrix sets the price. Labor, fees and FET are left to you.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS = ['10130', '12649'];   // Longview (SAR1) + Tyler (SAR2)
  const DEFAULT_QTY = 4;
  const RO_KEY = 'tte-ro';             // the RO the 🛞 Tires button was last used on
  const PEND_KEY = 'tte-pending';      // the tire waiting to go into that RO
  const MAX_AGE = 3 * 24 * 3600e3;     // a waiting tire is dropped after 3 days
  // ======================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const money = (s) => { const m = String(s || '').replace(/,/g, '').match(/\$?\s*(\d+(?:\.\d+)?)/); return m ? +m[1] : 0; };

  // 225/65R17, P215/55ZR17, LT285/75R18, 265/70R17LT, 35X12.50R20LT
  function splitSize(s) {
    s = String(s || '').toUpperCase().replace(/\s+/g, '');
    let m = s.match(/(\d{2})X(\d{1,2}(?:\.\d{1,2})?)(Z?R|-|B|D)?(\d{2}(?:\.5)?)/);
    if (m) return { w: m[1] + 'X', a: String(+m[2]), d: m[4], cons: m[3] === '-' || m[3] === 'B' ? 'B' : m[3] === 'D' ? 'D' : 'R', kind: /^ST/.test(s) ? 'ST' : 'LT' };
    m = s.match(/(P|LT|ST|T)?(\d{3})\/(\d{2})(Z?R|-|B|D)?(\d{2}(?:\.5)?)(LT)?/);
    if (m) return { w: m[2], a: m[3], d: m[5], cons: m[4] === '-' || m[4] === 'B' ? 'B' : m[4] === 'D' ? 'D' : 'R', kind: m[1] === 'LT' || m[6] ? 'LT' : m[1] === 'ST' ? 'ST' : 'P' };
    return null;
  }
  // UTQG "620BA" / "420 A A" / "500AAA" -> treadwear, traction, temperature
  function utqg(s) {
    const m = String(s || '').toUpperCase().replace(/\s+/g, '').match(/^(\d{2,4})(AA|A|B|C)(A|B|C)$/);
    return m ? { tw: m[1], tr: m[2], te: m[3] } : null;
  }
  const RANGE = ['LL', 'SL', 'XL', 'B', 'C', 'D', 'E', 'F'];
  const loadRange = (s) => { s = String(s || '').toUpperCase().trim(); if (RANGE.includes(s)) return s; const ply = { 4: 'B', 6: 'C', 8: 'D', 10: 'E', 12: 'F' }[parseInt(s, 10)]; return ply || ''; };

  // =====================================================================================
  //  TIRE SITES
  // =====================================================================================
  if (/usautoforce\.com$|ntw\.com$/.test(location.hostname)) {
    const site = /usautoforce/.test(location.hostname) ? 'U.S. AutoForce' : 'NTW';
    const css = document.createElement('style');
    css.textContent = `
      .tte-add { display: block; width: 100%; margin-top: 6px; border: 0; border-radius: 6px; padding: 7px 8px; background: #2e7d32; color: #fff;
        font: 700 13px Arial, sans-serif; cursor: pointer; }
      .tte-add:hover { background: #1b5e20; }
      #tte-pop { position: fixed; z-index: 2147483000; left: 50%; top: 80px; transform: translateX(-50%); width: 400px; background: #fff; border-radius: 12px;
        box-shadow: 0 10px 40px rgba(0,0,0,.4); font: 14px/1.4 Arial, sans-serif; color: #1e2a30; }
      #tte-pop .hd { background: #2e7d32; color: #fff; padding: 9px 14px; border-radius: 12px 12px 0 0; font-weight: 700; display: flex; justify-content: space-between; }
      #tte-pop .hd button { border: 0; background: none; color: #fff; font-size: 18px; cursor: pointer; }
      #tte-pop .bd { padding: 12px 14px; }
      #tte-pop table { width: 100%; border-collapse: collapse; font-size: 13px; } #tte-pop td { padding: 2px 4px; vertical-align: top; } #tte-pop td:first-child { color: #607d8b; width: 110px; }
      #tte-pop input { width: 60px; padding: 5px; font: 700 16px Arial; border: 1px solid #b0bec5; border-radius: 6px; }
      #tte-pop .ro { margin: 10px 0 8px; padding: 6px 8px; background: #e8f5e9; border-radius: 6px; } #tte-pop .ro.warn { background: #fff3e0; color: #8a4b00; }
      #tte-pop .go { width: 100%; border: 0; border-radius: 8px; padding: 10px; background: #2e7d32; color: #fff; font: 700 15px Arial; cursor: pointer; }
      #tte-pop .go:disabled { background: #9e9e9e; } #tte-pop .msg { margin-top: 8px; font-weight: 700; }`;
    document.head.appendChild(css);

    // ---------- read one tire ----------
    function readUsaf(box, p) {
      const g = (s) => box.querySelector('#' + p + '_' + s) || document.getElementById(p + '_' + s);
      const specs = T(g('SpecsBlock'));
      const f = (re) => (specs.match(re) || [])[1] || '';
      const size = T(g('SizeBlock')) || f(/Size:\s*(\S+)/);
      const qb = g('txtQuantity');
      return {
        site, brand: (g('BrandBlock') && (g('BrandBlock').querySelector('img') || {}).alt) || '',
        model: T(g('NameBlock')), size, category: T(g('TypeBlock')),
        partNumber: T(g('PartNumBlock')).replace(/^Part\s*#:?\s*/i, ''),
        cost: money(T(g('Cost'))), fet: money(T(g('FET'))),
        qty: (qb && +qb.value) || DEFAULT_QTY,
        load: f(/Load(?: Rating)?:\s*([\d/]+)/i), speed: f(/Speed(?: Rating)?:\s*([A-Z]{1,2})\b/i),
        range: loadRange(f(/Ply(?: Rating)?:\s*(\w+)/i)), utqg: f(/UTQG:\s*(\w+)/i),
        warranty: f(/(?:Mileage )?Warranty:\s*([\d,]+)/i).replace(/,/g, ''), sidewall: f(/Sidewall(?: Color)?:\s*(\w+)/i), runFlat: '',
      };
    }
    function ntwBrands() {
      return [...new Set([...document.querySelectorAll('select option')].map((o) => o.text.replace(/\s*\(\d+\)\s*$/, '').trim()).filter((t) => t && t.length < 30 && !/select|all|any/i.test(t)))]
        .sort((a, b) => b.length - a.length);
    }
    function readNtw(row) {
      const text = T(row), lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
      const name = T(row.querySelector('strong.bs-tooltip')) || lines[1] || '';
      const brand = ntwBrands().find((b) => name.toUpperCase().startsWith(b.toUpperCase() + ' ')) || name.split(' ')[0];
      const sizeLine = lines.find((l) => splitSize(l) && /\d{2,3}[/X]\d/i.test(l)) || '';
      // size line: "225/65R17 102H" or "LT285/75R18 129/126Q E" (load index / speed / load range); "SD:" further down can say 0Q
      const sl = sizeLine.match(/^\S+\s+(\d{2,3}(?:\/\d{2,3})?)([A-Z]{1,2})\b\s*(SL|XL|[B-F])?/) || [];
      const sd0 = text.match(/SD:\s*(\d{2,3}(?:\/\d{2,3})?)\s*([A-Z]{1,2})\b/) || [];
      const sd = sl[1] ? sl : sd0;
      const qb = row.querySelector('input[placeholder="Qty"]') || row.querySelector('input[type=text]');
      return {
        site, brand, model: name.slice(brand.length).trim(), size: sizeLine.split(/\s+/)[0], category: '',
        partNumber: lines.find((l) => /^[A-Z0-9]{2,6}-[A-Z0-9-]+$/i.test(l)) || '',
        cost: money((text.match(/Cost\s*\$\s*[\d,.]+/) || [])[0]), fet: money((text.match(/FET\s*\$\s*[\d,.]+/) || [])[0]),
        qty: (qb && +qb.value) || DEFAULT_QTY,
        load: sd[1] || '', speed: sd[2] || '',
        range: loadRange(sl[3] || (text.match(/\b(?:LR|Load Range|Ply):\s*(\w+)/i) || [])[1]),
        utqg: (text.match(/UTQG:\s*([0-9]+\s*[A-C]{1,2}\s*[A-C])/) || [])[1] || '',
        warranty: ((text.match(/Wty:\s*([\d,]+)/) || [])[1] || '').replace(/,/g, ''),
        sidewall: (text.match(/SW:\s*(\w+)/) || [])[1] || '', runFlat: (text.match(/RF:\s*(Yes|No)/i) || [])[1] || '',
      };
    }

    // ---------- the pop-up ----------
    function openPop(t) {
      const old = document.getElementById('tte-pop'); if (old) old.remove();
      const ro = GM_getValue(RO_KEY, null);
      const fresh = ro && Date.now() - ro.ts < 12 * 3600e3;
      const p = document.createElement('div');
      p.id = 'tte-pop';
      const row = (k, v) => (v ? `<tr><td>${k}</td><td>${esc(v)}</td></tr>` : '');
      p.innerHTML = `<div class="hd">➕ Add to Tekmetric <button title="Close">✕</button></div><div class="bd">
        <table>${row('Tire', t.brand + ' ' + t.model)}${row('Size', t.size)}${row('Part #', t.partNumber)}
        ${row('Our cost', '$' + t.cost.toFixed(2) + ' ea.')}${row('FET', t.fet ? '$' + t.fet.toFixed(2) + ' ea. (not filled — add it yourself)' : '$0.00')}
        ${row('Load / speed', [t.load, t.speed].filter(Boolean).join(' '))}${row('Load range', t.range)}${row('UTQG', t.utqg)}${row('Warranty', t.warranty && Number(t.warranty).toLocaleString() + ' mi')}
        <tr><td>Qty</td><td><input class="q" type="number" min="1" max="20" value="${t.qty}"></td></tr></table>
        <div class="ro ${ro ? (fresh ? '' : 'warn') : 'warn'}">${ro ? `Goes to <b>${esc(ro.label)}</b>${fresh ? '' : ' (from ' + new Date(ro.ts).toLocaleString() + ' — make sure that is the right RO)'}`
          : 'No RO yet. It will go into the next RO where you open a job. (Next time start from the 🛞 Tires button on the RO.)'}</div>
        <button class="go">Send to Tekmetric</button><div class="msg"></div></div>`;
      document.body.appendChild(p);
      p.querySelector('.hd button').onclick = () => p.remove();
      p.querySelector('.go').onclick = () => {
        const qty = Math.max(1, Math.min(20, parseInt(p.querySelector('.q').value, 10) || DEFAULT_QTY));
        GM_setValue(PEND_KEY, { tire: { ...t, qty }, ro: ro || null, ts: Date.now(), id: Math.random().toString(36).slice(2) });
        p.querySelector('.go').disabled = true;
        p.querySelector('.msg').innerHTML = '✔ Sent. Go back to the Tekmetric tab and open the tire job (pencil) on the Estimate tab.';
      };
    }

    // ---------- buttons on every tire ----------
    function mkBtn(read) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tte-add'; b.textContent = '➕ Add to Tekmetric';
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); try { openPop(read()); } catch (err) { b.textContent = "⚠ Couldn't read this tire"; console.error('[Tire to Estimate]', err); } }, true);
      return b;
    }
    function scan() {
      if (site === 'U.S. AutoForce') {
        document.querySelectorAll('[id$="_PurchaseBlock"]').forEach((pb) => {
          if (pb.querySelector('.tte-add')) return;
          const p = pb.id.replace(/_PurchaseBlock$/, '');
          const box = pb.closest('.product') || pb.closest('[id^="productDetails_"]') || document;
          pb.appendChild(mkBtn(() => readUsaf(box, p)));
        });
      } else {
        document.querySelectorAll('.itemrow').forEach((row) => {
          if (row.querySelector('.tte-add') || !row.querySelector('strong.bs-tooltip') || !/Cost\s*\$/.test(T(row))) return;   // tire rows only
          const spot = row.querySelector('.srp-action-buttons') || row;
          spot.appendChild(mkBtn(() => readNtw(row)));
        });
      }
    }
    setInterval(scan, 1500); scan();
    return;
  }

  // =====================================================================================
  //  TEKMETRIC
  // =====================================================================================
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const roId = () => (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1] || '';
  const onRO = () => SHOPS.includes(shopId()) && !!roId();
  const roLabel = () => { const m = document.title.match(/RO\s*#?(\d+):\s*(.*?)(?:\s+-\s+\w[\w-]*)?$/); if (!m) return 'RO ' + roId(); const veh = (m[2].match(/'s\s+(.*)$/) || [])[1] || ''; return `RO #${m[1]}${veh ? ' · ' + veh : ''}`; };

  // 1) remember the RO when the 🛞 Tires pop-up opens a tire site
  document.addEventListener('click', (e) => {
    if (!onRO() || !e.target.closest || !e.target.closest('#jtl-pop .b button')) return;
    GM_setValue(RO_KEY, { shop: shopId(), id: roId(), label: roLabel(), ts: Date.now() });
  }, true);

  // 2) fill a Tires line
  const setInput = (el, v) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await nap(150); } return null; };
  const listItems = () => [...document.querySelectorAll('.MuiListItemButton-root, [role=option]')].filter((e) => e.getBoundingClientRect().width > 0);
  const shown = (sel) => [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().width > 0);   // menus stay in the page hidden, so only the visible copy counts
  const escKey = (el) => (el || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));

  async function pickFromList(input, val) {     // the brand / tire type / load range boxes: type, then click the match in the list
    input.focus(); input.click();
    setInput(input, val);
    const hit = await until(() => listItems().find((e) => T(e).toUpperCase() === String(val).toUpperCase()), 1500);
    if (hit) { hit.click(); await nap(250); } else escKey(input);
    input.blur();
  }
  async function pickGrid(row, kind, val) {     // W / A.R / D buttons open a grid of sizes
    const btn = row.querySelector(`[data-testid="grid-dropdown-${kind}-button"]`);
    if (!btn || !val) return false;
    btn.click();
    const pop = await until(() => [...document.querySelectorAll('.MuiPopover-root:not(.MuiModal-hidden)')].pop(), 2000);
    const b = pop && [...pop.querySelectorAll('button')].find((x) => T(x) === String(val));
    if (b) b.click(); else escKey(pop);
    await nap(300);
    return T(btn) === String(val);
  }
  const rowOf = (brandInput) => { const n = brandInput.dataset.testid.split('-').pop(); let r = brandInput; while (r && !r.querySelector(`[data-testid="part-remove-${n}"]`)) r = r.parentElement; return { r, n }; };
  const editors = () => [...document.querySelectorAll('[data-testid="add-part"]')].map((b) => { let e = b; while (e && !e.querySelector('[data-testid="textarea-name"]')) e = e.parentElement; return e; }).filter(Boolean);
  const emptyTireRow = (ed) => [...ed.querySelectorAll('[data-testid^="tire-brand-"]')].find((i) => !i.value && !((rowOf(i).r || ed).querySelector('[data-testid^="tire-model-"]') || {}).value);

  async function addTireRow(ed) {
    const before = ed.querySelectorAll('[data-testid^="part-type-picker"]').length;
    ed.querySelector('[data-testid="add-part"]').click();
    const man = await until(() => shown('[data-testid="add-part-manually"]'), 3000);
    if (!man) return null;
    man.click();
    await until(() => ed.querySelectorAll('[data-testid^="part-type-picker"]').length > before, 3000);
    [...ed.querySelectorAll('[data-testid^="part-type-picker"]')].pop().click();
    const opt = await until(() => shown('[data-testid="option-tire"]'), 3000);
    if (!opt) return null;
    opt.click();
    return until(() => emptyTireRow(ed), 3000);
  }

  async function fillRow(brandInput, t) {
    const { r, n } = rowOf(brandInput);
    if (!r) throw new Error("couldn't find the tire line");
    const q = (id) => r.querySelector(`[data-testid="${id}"]`);
    const missed = [];
    const z = splitSize(t.size) || {};
    const u = utqg(t.utqg) || {};
    await pickFromList(brandInput, t.brand);
    if (q(`tire-model-${n}`)) setInput(q(`tire-model-${n}`), t.model);
    if (t.partNumber && q('text-field-partNumber')) setInput(q('text-field-partNumber'), t.partNumber);
    if (z.kind && q('autocomplete-tireType')) await pickFromList(q('autocomplete-tireType'), z.kind);
    for (const [kind, v, name] of [['width', z.w, 'width'], ['ratio', z.a, 'aspect'], ['diameter', z.d, 'rim']]) if (!(await pickGrid(r, kind, v))) missed.push(name);
    if (z.cons && q('text-field-constructionType')) setInput(q('text-field-constructionType'), z.cons);
    if (t.load && q('text-field-loadIndex')) setInput(q('text-field-loadIndex'), t.load);
    if (t.speed && q('text-field-speedRating')) setInput(q('text-field-speedRating'), t.speed);
    const qty = q('number-field-quantity'); if (qty) setInput(qty, t.qty);
    const cost = q(`part-cost-${n}`); if (cost) { setInput(cost, t.cost.toFixed(2)); cost.dispatchEvent(new Event('blur', { bubbles: true })); }
    // "See More" boxes
    const more = [...r.querySelectorAll('button')].find((b) => /^See More$/i.test(T(b)));
    if (more) { more.click(); await until(() => q('text-field-mileageWarranty'), 2000); }
    if (t.warranty && q('text-field-mileageWarranty')) setInput(q('text-field-mileageWarranty'), t.warranty);
    if (t.range && q('autocomplete-loadRange')) await pickFromList(q('autocomplete-loadRange'), t.range);
    if (t.category && q('text-field-tireCategory')) setInput(q('text-field-tireCategory'), t.category);
    if (t.sidewall && q('text-field-sideWallStyle')) setInput(q('text-field-sideWallStyle'), t.sidewall);
    if (u.tw && q('text-field-treadwear')) { setInput(q('text-field-treadwear'), u.tw); setInput(q('text-field-traction'), u.tr); setInput(q('text-field-temperature'), u.te); }
    if (t.runFlat && q('select-runFlat')) setInput(q('select-runFlat'), /yes/i.test(t.runFlat) ? 'true' : 'false');
    return missed;
  }

  // 3) the "🛞 Tire waiting" card in the ⠿ Tools box
  const css = document.createElement('style');
  css.textContent = `
    #tte-card { display: flex; flex-direction: column; gap: 4px; max-width: 230px; padding: 6px 8px; border-radius: 10px; background: #e8f5e9; border: 2px solid #2e7d32;
      font: 12px/1.3 Inter, Roboto, sans-serif; color: #1b5e20; white-space: normal; }
    #tte-card b { font-size: 13px; } #tte-card .t { white-space: normal; }
    #tte-card .row { display: flex; gap: 4px; } #tte-card button { border: 0; border-radius: 6px; padding: 5px 8px; font: 700 12px Inter, Roboto, sans-serif; cursor: pointer; }
    #tte-card .put { flex: 1; background: #2e7d32; color: #fff; } #tte-card .drop { background: #cfd8dc; color: #37474f; }
    #sar-dock .sar-items #tte-card button { width: auto; }`;
  document.head.appendChild(css);
  const card = document.createElement('div');
  card.id = 'tte-card';
  card.style.display = 'none';
  sarDock(card, 3);
  let busy = false, note = '', noteUntil = 0, lastId = '';

  const pending = () => { const p = GM_getValue(PEND_KEY, null); if (p && Date.now() - p.ts > MAX_AGE) { GM_deleteValue(PEND_KEY); return null; } return p; };
  const forThisRO = (p) => p && onRO() && (!p.ro || (p.ro.id === roId() && p.ro.shop === shopId()));

  async function put(p, ed, row) {
    if (busy) return;
    busy = true;
    try {
      row = row || emptyTireRow(ed) || (await addTireRow(ed));
      if (!row) throw new Error("couldn't add a Tires line — use ADD PART → Add part manually → Tires, then click again");
      const missed = await fillRow(row, p.tire);
      if (pending() && pending().id === p.id) GM_deleteValue(PEND_KEY);
      note = `✔ ${p.tire.brand} ${p.tire.model} filled in.${missed.length ? ' Check the ' + missed.join(' / ') + ' box.' : ''}${p.tire.fet ? ` FET $${p.tire.fet.toFixed(2)} ea. not filled.` : ''} Check it, then click SAVE.`;
      noteUntil = Date.now() + 20000;
    } catch (e) {
      note = '⚠ ' + e.message; noteUntil = Date.now() + 15000;
    } finally { busy = false; draw(); }
  }

  function draw() {
    const p = pending();
    const showNote = Date.now() < noteUntil;
    if (!onRO() || (!forThisRO(p) && !showNote)) { card.style.display = 'none'; return; }
    card.style.display = '';
    const eds = editors();
    const sig = [p && p.id, eds.length, showNote && note].join('|');
    if (sig === card.dataset.sig) return;
    card.dataset.sig = sig;
    if (!forThisRO(p)) { card.innerHTML = `<span class="t">${esc(note)}</span>`; return; }
    const t = p.tire;
    card.innerHTML = `<b>🛞 Tire waiting</b><span class="t">${esc(t.qty)} × ${esc(t.brand)} ${esc(t.model)} ${esc(t.size)} — $${t.cost.toFixed(2)} ea. (${esc(t.site)})</span>
      <span class="t">${eds.length ? 'Click "Put it in this job", or add an empty Tires line.' : 'Open the tire job on the Estimate tab (pencil) — it fills in there.'}</span>
      ${showNote ? `<span class="t">${esc(note)}</span>` : ''}
      <div class="row">${eds.length ? '<button class="put">Put it in this job</button>' : ''}<button class="drop" title="Throw this tire away">✕</button></div>`;
    const pb = card.querySelector('.put'); if (pb) pb.onclick = () => put(p, editors()[0]);
    card.querySelector('.drop').onclick = () => { GM_deleteValue(PEND_KEY); card.dataset.sig = ''; draw(); };
  }

  // 4) watch: fill by itself when an empty Tires line is open, or the open job's name says "tire"
  setInterval(() => {
    draw();
    const p = pending();
    if (busy || !forThisRO(p)) return;
    for (const ed of editors()) {
      const row = emptyTireRow(ed);
      const title = (ed.querySelector('[data-testid="textarea-name"]') || {}).value || '';
      if (row || (/tire/i.test(title) && lastId !== p.id)) { lastId = p.id; put(p, ed, row); return; }
    }
  }, 1000);
  if (typeof GM_addValueChangeListener === 'function') GM_addValueChangeListener(PEND_KEY, () => { card.dataset.sig = ''; draw(); });


  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  BG LPP  —  from tekmetric-bg-lpp.user.js v1.8 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('bglpp', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - On the RO, once the BG services are approved, click "🛡 BG LPP" (in the "⠿ Tools" box, bottom-left).
  - It reads (view only — nothing on the RO is changed):
      • today's approved jobs with "BG" in them → which services to tick on the sheet,
      • our Job History → the FIRST BG service for each system, which sets Plan 1 (≤50,000) or Plan 2 (≤75,000).
        Over 75,000 = not eligible (gas engines with a Dynamic Engine Restoration: Plan 2 up to 125,000, engine & fuel only).
  - Check the list (tick/untick, change plan or next-due miles), then "🖨 Make the sheet".
    The filled BG sheet opens in a new tab — print it from there (Ctrl+P) and give it to the client.
  - "🖨 Make the sheet" also logs one row to the "BG Plans" tab of the "Shop TV Board" Google Sheet (through the Google Form):
    shop, RO #, Tekmetric client id + vehicle id, VIN, year/make/model, engine, gas/diesel, date, odometer, the BG part numbers
    on the approved jobs, the services they make (BG_INTERVALS below) and the advisor — never the client's name, phone or email.
    The name is only on the printed sheet.
  - "📋 BG Plans" (Tools box, after Review) lists the BG plan vehicles with a system coming due, due now or recently lapsed,
    read from the BG Plans tab only. Open / Copy text (advisor sends it — nothing is sent automatically) / Mark called
    (shared with both shops through the Form; hides the line for 14 days).
  - An RO whose vehicle is in the BG Plans tab shows a small banner at the top: "BG LPP: Transmission due at 92,000 (car at 91,400)…".
    Display only: nothing is added to the RO.
  - Settings (miles per month, coming-due window, days hidden after a call) and "Import BG plans" are on the extension's
    Options page. Due math: due = odometer at the last BG service for that system + its interval; last chance = due + 500.
  - With "Save the sheet to Customer Concerns" ticked (default), it also adds a Customer Concern on the RO named "BG Lifetime Protection coverage", lists the services/plans/next due in the finding,
    and attaches the filled PDF as its media. If that concern is already on the RO it isn't added twice.
  - Next due: fuel services +15,000, other maintenance services +30,000, engine services +5,000 gas / +7,500 diesel.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS       = ['10130', '12649'];          // Longview (SAR1) + Tyler (SAR2)
  const PDF_URL     = { gas: 'https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/bg/BG_LPP_Gas_Delivery_Sheet.pdf',
                        diesel: 'https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/bg/BG_LPP_Diesel_Delivery_Sheet.pdf' };
  const SHEET_ID    = '1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g';   // "Shop TV Board"
  const PLANS_TAB   = 'BG Plans';                    // formula tab: the BG rows out of "Sticker Requests" (where the Form writes)
  const FORM_URL    = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD  = 'entry.1398448748';
  const ENGINE_MI   = { gas: 5000, diesel: 7500 };   // "suggested service interval" for engine services (our oil change interval)
  const FUEL_MI     = 15000, MAINT_MI = 30000;
  const PLAN1_MAX = 50000, PLAN2_MAX = 75000, DER_MAX = 125000, MAX_AGE_YRS = 20;
  // ======================================

  // Each line on the BG sheet. grp = which coverage it belongs to (plan level comes from the first BG service in that group).
  // match = how our job titles read. Checked top to bottom, so the specific ones come first.
  const SVCS = [
    { k: 'der',     label: 'Dynamic Engine Restoration', grp: 'engine', every: 'engine', gasOnly: true, match: /dynamic engine restoration|engine restoration|\bDER\b/i },
    { k: 'eps',     label: 'Engine Performance Service', grp: 'engine', every: 'engine', match: /engine performance(?! restoration)|\bEPS\b/i },
    { k: 'engplus', label: 'Engine Plus Service',        grp: 'engine', every: 'engine', match: /engine plus/i },
    { k: 'plat',    label: 'BG Platinum Fuel System',    grp: 'fuel',   every: 'fuel', gasOnly: true, match: /platinum/i },
    { k: 'engfuel', label: 'Engine & Fuel Service',      grp: 'engine', every: 'engine', match: /engine\s*(&|and|\+)\s*fuel/i },
    { k: 'fuel',    label: 'Fuel System Service',        grp: 'fuel',   every: 'fuel', gasOnly: true, match: /induction|fuel (system|service|injection|injector)|throttle body|\b44k\b|kf65|\b261\b/i },
    { k: 'dl',      label: 'Driveline Service',          grp: 'dl',     every: 'maint', match: /diff|axle|transfer case|drive ?line|\bPTU\b/i },
    { k: 'cvt',     label: 'CVT Service',                grp: 'trans',  every: 'maint', match: /\bCVT\b/i },
    { k: 'trans',   label: 'Transmission Service',       grp: 'trans',  every: 'maint', match: /trans|\bATF\b/i },
    { k: 'cooling', label: 'Cooling System Service',     grp: 'cooling', every: 'maint', match: /cool|antifreeze|radiator/i },
    { k: 'ps',      label: 'Power Steering Service',     grp: 'ps',     every: 'maint', match: /power steering|\bP\/S\b/i },
    { k: 'brake',   label: 'Brake Service',              grp: 'brake',  every: 'maint', match: /brake/i },
    { k: 'engine',  label: 'Engine Service',             grp: 'engine', every: 'engine', match: /oil|engine|\bMOA\b|\bEPR\b|\bLOF\b/i },
  ];
  // PDF form field names (from the BG R04 sheets). p1/p2 = Plan 1 / Plan 2 coverage boxes, next = NEXT SERVICE DUE box.
  const FIELDS = {
    gas: {
      engine:  { chk: 'Engine', p1: 'Engine box 1', p2: 'Engine box 2', next: 'engine services next service due' },
      engfuel: { chk: 'Engine Fuel', p1: 'Engine Fuel 1', p2: 'Engine Fuel 2', next: 'engine services next service due' },
      engplus: { chk: 'Engine Plus 1', p1: 'Engine Plus', p2: 'Engine plus 2', next: 'next service due2' },
      eps:     { chk: 'EPS', p1: 'EPS 1', p2: 'EPS 2', next: 'next service due2' },
      der:     { chk: 'Dynamic Engine Restoration Service', p2: 'DERS 3000 coverage_3', next: 'DERS next service interval' },
      fuel:    { chk: 'Fuel System Service', p1: 'Fuel 4000 coverage_3', p2: 'Fuel 2000 coverage_3', next: 'Fuel next service interval' },
      plat:    { chk: 'BG Platinum Fuel System Service', p1: 'Platinum 4000 coverage_4', p2: 'Platinum 2000 coverage_4', next: 'Platinum next service interval' },
    },
    diesel: {
      engine:  { chk: 'Engine Service', p1: 'Engine 4000 coverage', p2: 'Engine 2000 coverage', next: 'Engine 1 next service interval' },
      engfuel: { chk: 'Engine  Fuel Service', p1: 'Engine Fuel 4000 coverage_2', p2: 'Engine Fuel 2000 coverage_2', next: 'Engine 1 next service interval' },
      engplus: { chk: 'Engine Plus Service', p1: 'Engine Plus 6000 coverage_2', p2: 'Engine Plus 3000 coverage_2', next: 'Engine 2 next service interval' },
      eps:     { chk: 'Engine Performance Service', p1: 'Engine Perform 6000 coverage', p2: 'Engine Perform 3000 coverage', next: 'Engine 2 next service interval' },
    },
    both: {
      trans:   { chk: 'Transmission Service', p1: 'trans 2000 coverage', p2: 'trans 1000 coverage', next: 'transmission next service interval' },
      cvt:     { chk: 'CVT Service', p1: 'cvt 4000 coverage_5', p2: 'cvt 2000 coverage_5', next: 'cvt next service interval' },
      cooling: { chk: 'Cooling System Service', p1: 'cooling 4000 coverage_6', p2: 'cooling 2000 coverage_6', next: 'cooling next service interval' },
      ps:      { chk: 'Power Steering Service', p1: 'PS 4000 coverage_7', p2: 'PS 2000 coverage_7', next: 'PS next service interval' },
      dl:      { chk: 'Drive Line Service', p1: 'DL 4000 coverage_8', p2: 'DL 2000 coverage_8', next: 'DL next service interval' },
      brake:   { chk: 'Brake Service', p1: 'brake 4000 coverage_9', p2: 'brake 2000 coverage_9', next: 'brake next service interval' },
    },
  };
  const GRP_NAME = { engine: 'engine', fuel: 'fuel system', trans: 'transmission', cooling: 'cooling system', ps: 'power steering', dl: 'driveline', brake: 'brake' };

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const num = (t) => parseFloat(String(t || '').replace(/[^\d.]/g, '')) || 0;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const roId = () => (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1] || '';
  const onRO = () => SHOPS.includes(shopId()) && !!roId();
  const gm = (o) => new Promise((res) => GM_xmlhttpRequest({ timeout: 15000, ...o, onload: res, onerror: () => res(null), ontimeout: () => res(null) }));
  async function waitFor(fn, ms = 10000, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await sleep(step); }
    return null;
  }
  function parseDate(s) {
    const m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (m) { let y = +m[3]; if (y < 100) y += 2000; return new Date(y, +m[1] - 1, +m[2]); }
    const d = new Date(String(s).replace(/ at .*$/, ''));
    return isNaN(d) ? null : d;
  }
  const mdy = (d) => `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  // YYYY-MM-DD in local time (toISOString() is UTC, which is already tomorrow after about 6 PM here)
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
  // ===== BG plan rules (BG_INTERVALS + due math) =====
  // build-extension.ps1 copies this block, unchanged, into extension/bg-rules.js for the Options page (Import BG plans).
  // Keep it self-contained: no page, GM_ or DOM calls in here.
  const BGP = (function () {
    // From the BG LPP certificate R37 (revised January 1, 2027). Mileage only, no time limit. Each system has its own clock.
    // When BG revises the certificate, change this table only.
    //   sys   = which coverage clock the service keeps going
    //   miles = service interval { gas, diesel }; ext = longer interval when one of those BG oils is on the RO
    //   need  = the part combos that make the service { gas: [...], diesel: [...] }; each combo is a list of slots,
    //           each slot = the BG part numbers that can fill it. A part used by one service isn't used again.
    //   Checked top to bottom, at most one service per system per RO, so the bigger services come first.
    const F208 = ['208', '19435370', 'PM44A'];          // PN 19435370 or PM-44-A can be used in place of BG 208
    const both = (x) => ({ gas: x, diesel: x });
    const BG_INTERVALS = [
      { k: 'der',     name: 'Dynamic Engine Restoration',   sys: 'engine', miles: { gas: 10000 }, entry: true,
        need: { gas: [[['103'], ['PE04'], ['115'], F208]] } },          // entry service: next engine service 10,000 later
      { k: 'plat',    name: 'Platinum Fuel System Service', sys: 'fuel',   miles: { gas: 15000 },
        need: { gas: [[['261'], ['261'], F208]] } },
      { k: 'fuel',    name: 'Fuel System Service',          sys: 'fuel',   miles: { gas: 15000 },   // our KF65 kit = 261 + 208
        need: { gas: [[F208, ['206'], ['211']], [F208, ['206'], ['210']], [F208, ['206'], ['206']], [['201'], ['260'], F208], [['260'], ['260'], F208], [['261'], F208]] } },
      { k: 'eps',     name: 'Engine Performance Service',   sys: 'engine', miles: both(10000),
        ext: { miles: 12500, gas: ['737', '729'], diesel: ['716', '737'] },
        need: { gas: [[['115'], ['109'], F208]], diesel: [[['112'], ['109'], ['245', 'PD15']]] } },
      { k: 'engplus', name: 'Engine Plus Service',          sys: 'engine', miles: both(10000),
        need: { gas: [[['115'], ['109']]], diesel: [[['112'], ['109']]] } },
      { k: 'engfuel', name: 'Engine & Fuel Service',        sys: 'engine', miles: { gas: 10000, diesel: 7500 },
        need: { gas: [[['115'], ['203', '213', ...F208]]], diesel: [[['112'], ['245', 'PD15']]] } },
      { k: 'engine',  name: 'Engine Service',               sys: 'engine', miles: { gas: 10000, diesel: 7500 },
        need: { gas: [[['115']]], diesel: [[['112']]] } },
      { k: 'cleaner', name: 'Fuel System Cleaner',          sys: 'fuel',   miles: { gas: 7500 },
        need: { gas: [[F208]] } },
      { k: 'cvt',     name: 'CVT Service',                  sys: 'trans',  miles: both(30000), minYear: 2014,
        need: both([[['106'], ['303'], ['318', '315']]]) },
      { k: 'trans',   name: 'Transmission Service',         sys: 'trans',  miles: both(30000),
        need: both([[['106'], ['310']], [['106'], ['3106']]]) },
      { k: 'cooling', name: 'Cooling System Service',       sys: 'cooling', miles: both(30000),
        need: both([[['540', 'PC09FMPD'], ['546']]]) },
      { k: 'ps',      name: 'Power Steering Service',       sys: 'ps',     miles: both(30000),
        need: both([[['108'], ['332', '334']]]) },
      { k: 'dl',      name: 'Driveline Service',            sys: 'dl',     miles: both(30000),
        need: both([[['750', '751', '752', '753', '792', 'PG01', 'PG02']]]) },
      { k: 'brake',   name: 'Brake Service',                sys: 'brake',  miles: both(30000),
        need: both([[['835', '840', '841', '842', '850', '851']]]) },
    ];
    // Kits we buy as one part number → the BG products inside (counted like separate parts).
    const BG_KITS = {
      KF65: ['261', '208'],          // BGKF65-N1TD induction kit = 261 + 44K (208) = Fuel System Service
      6600: ['106', '310'],          // BG6600 "Transmission kit (cleaner/conditioner)" — check with BG that it's 106 + 310
    };
    const SYS_NAME = { engine: 'Engine', fuel: 'Fuel system', trans: 'Transmission', cooling: 'Cooling system', ps: 'Power steering', dl: 'Driveline', brake: 'Brake' };
    const GRACE = 500, PLAN2_DELAY = 1000;               // 500-mile grace; Plan 2 starts 1,000 miles after the first BG service
    const PLAN1_MAX = 50000, PLAN2_MAX = 75000, DER_MAX = 125000, MAX_AGE = 20;
    const DEFAULTS = { milesPerMonth: 1000, comingDue: 1500, hideCalledDays: 14, lapsedShow: 3000 };
    const DAY = 86400000;

    // ---- part numbers ----
    const KNOWN = [...new Set(BG_INTERVALS.flatMap((s) => Object.values(s.need).flat(3).concat(s.ext ? [...s.ext.gas, ...s.ext.diesel] : []))
      .concat(Object.keys(BG_KITS)))].sort((a, b) => b.length - a.length);
    // "BG115", "BG 75132", "BG31553R", "PE04-N1GA", "BGKF65-N1TD", "pm-44-a" → the BG base number (115, 751, 315, PE04, KF65, PM44A).
    // BG adds a size code after the base (75132 = 751 in the 32 oz size), so a known base plus up to 3 digits (and a letter)
    // counts. Unknown parts come back as typed.
    function normPart(raw) {
      let s = String(raw || '').toUpperCase().replace(/[\s.\-_]/g, '');
      s = s.replace(/^BG(?=[A-Z0-9])/, '');
      if (!s) return '';
      for (const b of KNOWN) {
        if (s === b) return b;
        if (s.startsWith(b) && (/^\d+$/.test(b) ? /^\d{1,3}[A-Z]?$/ : /^[A-Z0-9]{1,6}$/).test(s.slice(b.length))) return b;
      }
      return s;
    }
    // "115 109 208, 261x2" / "261*2" / "2x261" → [{ pn, qty }]
    function parseParts(text) {
      const list = Array.isArray(text) ? text : String(text || '').split(/[\s,;+\/|&]+/);
      const out = [];
      list.forEach((t) => {
        if (t && typeof t === 'object') { if (t.pn) out.push({ pn: normPart(t.pn), qty: +t.qty || 1 }); return; }
        const s = String(t); let pn = s, q = 1, m;
        if ((m = s.match(/^(\d{1,2})[x*](.+)$/i))) { q = +m[1]; pn = m[2]; }
        else if ((m = s.match(/^(.+?)[x*](\d{1,2})$/i))) { pn = m[1]; q = +m[2]; }
        const n = normPart(pn); if (n) out.push({ pn: n, qty: q });
      });
      return out;
    }
    const partsText = (parts) => parts.map((p) => (p.qty > 1 ? `${p.pn}x${p.qty}` : p.pn)).join(' ');

    // ---- which BG services these parts make ----
    // opts: { diesel, year }. Returns [{ k, name, sys, miles, entry }]
    function matchServices(parts, opts) {
      opts = opts || {};
      const fuel = opts.diesel ? 'diesel' : 'gas';
      const have = {};
      parseParts(parts).forEach((p) => {
        const n = Math.max(1, Math.ceil(p.qty || 1));
        (BG_KITS[p.pn] || [p.pn]).forEach((pn) => { have[pn] = (have[pn] || 0) + n; });
      });
      const start = { ...have }, done = {}, out = [];
      for (const s of BG_INTERVALS) {
        const combos = s.need[fuel];
        if (!combos || done[s.sys]) continue;
        if (s.minYear && opts.year && opts.year < s.minYear) continue;
        for (const combo of combos) {
          const left = { ...have };
          const ok = combo.every((slot) => { const pn = slot.find((x) => left[x] > 0); if (!pn) return false; left[pn]--; return true; });
          if (!ok) continue;
          Object.assign(have, left);
          done[s.sys] = true;
          let miles = s.miles[fuel];
          if (s.ext && s.ext[fuel].some((x) => start[x] > 0)) miles = s.ext.miles;
          out.push({ k: s.k, name: s.name, sys: s.sys, miles, entry: !!s.entry });
          break;
        }
      }
      return out;
    }
    const byKey = (k) => BG_INTERVALS.find((s) => s.k === k);

    // ---- plan level, from the FIRST BG service in that system ----
    function planFor(firstOdo, o) {
      if (!firstOdo) return { plan: '', why: 'mileage unknown' };
      if (o.year && o.firstYear && o.firstYear - o.year > MAX_AGE) return { plan: 'none', why: `over ${MAX_AGE} years old at the first BG service` };
      if (firstOdo <= PLAN1_MAX) return { plan: '1', why: '' };
      if (firstOdo <= PLAN2_MAX) return { plan: '2', why: '' };
      if (!o.diesel && o.der && (o.sys === 'engine' || o.sys === 'fuel') && firstOdo <= DER_MAX) return { plan: '2', why: 'Dynamic Engine Restoration' };
      return { plan: 'none', why: `first BG service at ${Math.round(firstOdo).toLocaleString('en-US')} mi` };
    }

    // ---- rows from the "BG Plans" tab → one entry per vehicle ----
    const ymdToDate = (s) => { const m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]); const d = new Date(s); return isNaN(d) ? null : d; };
    const normV = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    // rows: parsed JSON records (type bgplan, lpp or bgcall). opts: { now, open: { veh, vin, odo }, ...DEFAULTS }
    function vehicles(rows, opts) {
      const o = { ...DEFAULTS, ...(opts || {}) };
      const now = o.now ? new Date(o.now) : new Date();
      const plans = [], calls = [];
      rows.forEach((r) => { if (!r || r.test) return; if (r.type === 'bgcall') calls.push(r); else if (r.type === 'bgplan' || r.type === 'lpp') plans.push(r); });
      // same RO logged twice (button run again) → keep the newest
      const seen = {};
      plans.sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach((r) => { seen[`${r.shop}|${r.ro}|${r.type}|${r.src || ''}`] = r; });
      const uniq = Object.values(seen);
      // one key per vehicle: Tekmetric vehicle id, else VIN, else shop + year/make/model (imports without a VIN)
      const vinToVeh = {};
      uniq.forEach((r) => { if (r.veh && r.vin) vinToVeh[r.vin] = 'v' + r.veh; });
      const keyOf = (r) => (r.veh ? 'v' + r.veh : r.vin ? vinToVeh[r.vin] || 'vin:' + r.vin : `x:${r.shop}:${normV(r.ymm)}`);
      const groups = {};
      uniq.forEach((r) => { (groups[keyOf(r)] = groups[keyOf(r)] || []).push(r); });

      return Object.entries(groups).map(([key, list]) => {
        list.forEach((r) => { r._d = ymdToDate(r.date) || (r.ts ? new Date(r.ts) : null); });
        list.sort((a, b) => ((a._d || 0) - (b._d || 0)) || ((a.odo || 0) - (b.odo || 0)));
        const pick = (f) => { for (let i = list.length - 1; i >= 0; i--) if (list[i][f]) return list[i][f]; return ''; };
        const last = list[list.length - 1];
        const diesel = list.some((r) => r.fuel === 'diesel');
        const year = +pick('year') || +(String(pick('ymm')).match(/^(19|20)\d\d/) || [0])[0] || 0;
        const v = { key, shop: last.shop, ymm: pick('ymm'), vin: pick('vin'), veh: pick('veh'), cust: pick('cust'), roId: last.roId || '',
          lastRo: last.ro, lastDate: last._d, diesel, year, systems: [] };
        // odometer readings → miles per day from the two most recent (different days, going up)
        const reads = list.filter((r) => r.odo > 0 && r._d).map((r) => ({ d: r._d, odo: +r.odo }));
        const lastRead = reads[reads.length - 1];
        let rate = 0;
        for (let i = reads.length - 2; i >= 0 && lastRead; i--) {
          const days = (lastRead.d - reads[i].d) / DAY;
          if (days >= 1) { if (lastRead.odo > reads[i].odo) rate = (lastRead.odo - reads[i].odo) / days; break; }
        }
        v.rateSrc = rate ? 'history' : 'default';
        if (!rate) rate = o.milesPerMonth * 12 / 365;
        v.rate = rate;
        const open = o.open && ((o.open.veh && String(o.open.veh) === String(v.veh)) || (o.open.vin && o.open.vin === v.vin)) && o.open.odo > 0 ? o.open : null;
        if (open) { v.est = +open.odo; v.estSrc = 'ro'; }
        else if (lastRead) { v.est = Math.round(lastRead.odo + rate * Math.max(0, (now - lastRead.d) / DAY)); v.estSrc = 'est'; }
        else { v.est = 0; v.estSrc = 'none'; }
        // each system's clock
        const sys = {};
        list.forEach((r) => {
          let svcs;
          if (r.type === 'bgplan' && r.parts && r.parts.length) svcs = matchServices(r.parts, { diesel, year });
          if (!svcs || !svcs.length) svcs = (r.svcs || []).map((x) => { const s = byKey(x.k); return s && { k: s.k, name: s.name, sys: s.sys, miles: s.miles[diesel ? 'diesel' : 'gas'] || s.miles.gas, entry: !!s.entry }; }).filter(Boolean);
          const der = svcs.some((s) => s.k === 'der');
          svcs.forEach((s) => {
            const st = sys[s.sys] = sys[s.sys] || { sys: s.sys };
            if (r.odo > 0 && (!st.first || r._d < st.first.d)) st.first = { odo: +r.odo, d: r._d, der };
            st.last = { k: s.k, name: s.name, odo: +r.odo || 0, d: r._d, ro: r.ro, miles: s.miles };
          });
          // the BG LPP button also saves the first BG service it found in our Job History per system
          Object.entries(r.first || {}).forEach(([g, f]) => {
            const st = sys[g]; const d = ymdToDate(f.date);
            if (st && f.miles > 0 && (!st.first || (d && d < st.first.d))) st.first = { odo: +f.miles, d, der: st.first ? st.first.der : false };
          });
        });
        Object.values(sys).forEach((st) => {
          if (!st.last || !st.last.odo) return;
          const f = st.first || { odo: st.last.odo, d: st.last.d };
          const p = planFor(f.odo, { diesel, year, firstYear: f.d ? f.d.getFullYear() : 0, der: f.der, sys: st.sys });
          const dueAt = st.last.odo + st.last.miles, lastChance = dueAt + GRACE;
          const x = { sys: st.sys, sysName: SYS_NAME[st.sys], k: st.last.k, svc: st.last.name, lastOdo: st.last.odo, lastRo: st.last.ro,
            next: byKey(st.last.k).entry ? 'Engine Service' : st.last.name,    // after the one-time entry service, any engine service keeps it going
            interval: st.last.miles, dueAt, lastChance, plan: p.plan, planWhy: p.why, firstOdo: f.odo };
          if (p.plan === '2') x.startsAt = f.odo + PLAN2_DELAY;
          if (p.plan === 'none') x.status = 'none';
          else if (!v.est) x.status = 'unknown';
          else if (v.est > lastChance) x.status = 'lapsed';
          else if (v.est > dueAt) x.status = 'due';
          else if (v.est >= dueAt - o.comingDue) x.status = 'soon';
          else x.status = 'ok';
          x.left = dueAt - v.est;
          v.systems.push(x);
        });
        v.systems.sort((a, b) => a.dueAt - b.dueAt);
        // shared "Mark called" notes
        const c = calls.filter((x) => x.key === key).sort((a, b) => b.ts - a.ts)[0];
        if (c) { v.call = { by: c.by || '', ts: c.ts, ro: c.ro }; v.hidden = now - c.ts < o.hideCalledDays * DAY; }
        return v;
      });
    }

    // The BG Plans list: vehicles with something coming due, due now or recently lapsed.
    // Order: due now, then coming due, then recently lapsed (lapsed = no more than lapsedShow miles past the last chance).
    const RANK = { due: 0, soon: 1, lapsed: 2 };
    function reminders(vs, opts) {
      const o = { ...DEFAULTS, ...(opts || {}) };
      return vs.map((v) => {
        const show = v.systems.filter((s) => s.status === 'due' || s.status === 'soon' || (s.status === 'lapsed' && v.est - s.lastChance <= o.lapsedShow))
          .sort((a, b) => (RANK[a.status] - RANK[b.status]) || (a.dueAt - b.dueAt));
        if (!show.length) return null;
        const rank = Math.min(...show.map((s) => RANK[s.status]));
        return { ...v, show, rank, dueMiles: Math.min(...show.filter((s) => RANK[s.status] === rank).map((s) => s.dueAt)), urgency: Math.min(...show.filter((s) => RANK[s.status] === rank).map((s) => s.left)) };
      }).filter(Boolean)
        .filter((v) => !o.shop || o.shop === 'both' || String(v.shop) === String(o.shop))
        .filter((v) => o.showCalled || !v.hidden)
        .sort((a, b) => (a.rank - b.rank) || (a.rank === 2 ? b.urgency - a.urgency : a.urgency - b.urgency));
    }

    const fmt = (n) => Math.round(n).toLocaleString('en-US');
    // Text the advisor copies and sends. {first} stays as typed unless the client's first name is known.
    const MESSAGE = 'Hi {first}, this is Spraggins Auto Repair. Your {vehicle} is coming due for its BG Lifetime Protection service ({services}) around {miles} miles. Staying on schedule keeps your coverage active. Reply here or call us to set up a time.';
    function message(v, first) {
      const svcs = [...new Set(v.show.map((s) => s.next))];
      const list = svcs.length > 1 ? svcs.slice(0, -1).join(', ') + ' and ' + svcs[svcs.length - 1] : svcs[0];
      return MESSAGE.replace('{first}', first || '{first}').replace('{vehicle}', v.ymm || 'vehicle')
        .replace('{services}', list).replace('{miles}', fmt(v.dueMiles));
    }
    // "BG LPP: Transmission due at 92,000 (car at 91,400). Engine due at 94,200."
    function bannerText(v) {
      const parts = v.systems.filter((s) => s.status !== 'none').map((s, i) => {
        let t = s.status === 'lapsed' ? `${s.sysName} lapsed (was due at ${fmt(s.dueAt)}, last chance ${fmt(s.lastChance)})`
          : `${s.sysName} due at ${fmt(s.dueAt)}`;
        if (i === 0 && v.est) t += ` (car at ${fmt(v.est)}${v.estSrc === 'est' ? ' est.' : ''})`;
        if (s.startsAt && v.est < s.startsAt) t += `, Plan 2 coverage starts at ${fmt(s.startsAt)}`;
        return t;
      });
      return parts.length ? 'BG LPP: ' + parts.join('. ') + '.' : '';
    }

    return { BG_INTERVALS, BG_KITS, SYS_NAME, DEFAULTS, GRACE, normPart, parseParts, partsText, matchServices, planFor, vehicles, reminders, message, bannerText, fmt };
  })();
  // ===== end BG plan rules =====

  const classify = (text) => { const s = SVCS.find((x) => x.match.test(text)); return s ? s.k : null; };
  const svc = (k) => SVCS.find((x) => x.k === k);

  // ================= READ THE RO (view only) =================
  function sidebarValue(label) {
    const lab = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && T(e) === label);
    if (!lab) return '';
    for (let box = lab.parentElement, i = 0; box && i < 3; box = box.parentElement, i++) {
      const rest = T(box).replace(label, '').trim();
      if (rest && rest.length < 40) return rest.split('\n')[0].trim();
    }
    return '';
  }
  function vehicleInfo() {
    const m = document.title.match(/RO #(\d+):\s*(.*?)'s\s+((?:19|20)\d\d)\s+(.*?)\s+-\s+\w/);
    const engine = T([...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /\d\.\dL \d+Cyl/.test(e.textContent)));
    const odoBtn = [...document.querySelectorAll('main button')].find((b) => /In:/.test(T(b)));
    const odo = odoBtn ? num((T(odoBtn).match(/In:\s*([\d,]+)/) || [])[1]) : 0;
    const vin = (sidebarValue('VIN').match(/[A-HJ-NPR-Z0-9]{17}/i) || [''])[0].toUpperCase();
    return { ro: m ? m[1] : '', client: m ? m[2].trim() : '', year: m ? +m[3] : 0, vehicle: m ? `${m[3]} ${m[4]}` : '', engine, odo, vin, diesel: /diesel/i.test(engine) };
  }
  const clickTab = (name) => { const t = [...document.querySelectorAll('[role=tab]')].find((x) => T(x).split('\n')[0] === name); if (t) t.click(); return !!t; };
  // today's approved jobs on this RO's Estimate
  async function readTodayJobs() {
    clickTab('Estimate');
    const back = [...document.querySelectorAll('main button')].find((b) => /^Vehicle Issues/.test(T(b)));
    if (back && !document.querySelector('main [data-testid^="job-table-"]')) back.click();
    await waitFor(() => document.querySelector('main [data-testid^="job-table-"]'), 10000);
    await sleep(500);
    return [...document.querySelectorAll('main [data-testid^="job-table-"]')].filter((e) => /^job-table-\d+$/.test(e.getAttribute('data-testid'))).map((e) => {
      const lines = T(e).split('\n').map((s) => s.trim()).filter(Boolean);
      const st = lines.find((s) => /^(Approved|Declined)\b/i.test(s)) || '';
      return { title: lines[0] || '', text: lines.join(' '), approved: /^Approved/i.test(st) };
    });
  }
  async function readJobHistory() {
    const tab = await waitFor(() => [...document.querySelectorAll('main [role=tab], main button')].find((b) => /^Job History/.test(T(b))), 10000);
    if (!tab) return [];
    tab.click();
    const tbl = await waitFor(() => [...document.querySelectorAll('main table')].find((t) => /Date Posted/.test(T(t))), 8000);
    if (!tbl) return [];
    await sleep(1200);
    const jobs = [];
    for (let page = 0; page < 15; page++) {
      const table = [...document.querySelectorAll('main table')].find((t) => /Date Posted/.test(T(t)));
      if (!table) break;
      const head = [...table.querySelectorAll('tr')[0].children].map((c) => T(c).toLowerCase());
      const ix = (k) => head.findIndex((h) => h.startsWith(k));
      const iD = ix('date'), iO = ix('odom'), iJ = ix('job'), iS = ix('status');
      [...table.querySelectorAll('tr')].slice(1).forEach((tr) => {
        const c = [...tr.children].map(T);
        if (c.length < 4) return;
        jobs.push({ date: parseDate(c[iD]), miles: num(c[iO]), text: c[iJ] || '', status: c[iS] || '' });
      });
      let box = table; for (let i = 0; i < 6 && box && !/\d+\s*[-–]\s*\d+ of \d+/.test(T(box)); i++) box = box.parentElement;
      const m = box && T(box).match(/(\d+)\s*[-–]\s*(\d+) of (\d+)/);
      if (!m || +m[2] >= +m[3]) break;
      const btns = [...box.querySelectorAll('button')];
      const next = btns[btns.length - 1];
      if (!next || next.disabled) break;
      const before = T(table).slice(0, 200);
      next.click();
      await waitFor(() => { const t2 = [...document.querySelectorAll('main table')].find((t) => /Date Posted/.test(T(t))); return t2 && T(t2).slice(0, 200) !== before; }, 5000);
      await sleep(300);
    }
    const back = [...document.querySelectorAll('main button')].find((b) => /^Vehicle Issues/.test(T(b)));
    if (back) back.click();
    return jobs;
  }

  // ================= SAVED RECORDS (Google Sheet "BG Plans" tab) =================
  // Everything goes in through the Google Form (it lands in "Sticker Requests"); the "BG Plans" tab pulls out just the
  // BG rows (type lpp / bgplan / bgcall) with a formula, so we never download the whole sticker list.
  let allCache = null, allAt = 0;
  async function loadAll(fresh) {
    if (!fresh && allCache && Date.now() - allAt < 5 * 60000) return allCache;
    const r = await gm({ method: 'GET', url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(PLANS_TAB)}&headers=1&_=${Date.now()}` });
    const out = [];
    const ok = r && r.status === 200 && !/^\s*</.test(r.responseText || '');
    if (ok) {
      parseCSV(r.responseText).slice(1).forEach((c) => { try { const x = JSON.parse(c[1] || ''); if (x && /^(lpp|bgplan|bgcall)$/.test(x.type)) out.push(x); } catch {} });
    }
    // rows sent from this computer that the sheet may not show yet (the Form takes a moment)
    try {
      const local = JSON.parse(localStorage.getItem('jlpp-recs') || '[]');
      if (local.some((x) => x && 'client' in x)) {           // older versions kept the client's name: take it out
        local.forEach((x) => { if (x) delete x.client; });
        localStorage.setItem('jlpp-recs', JSON.stringify(local));
      }
      local.forEach((x) => { if (x && !out.some((y) => y.ts === x.ts && y.type === x.type)) out.push(x); });
    } catch {}
    out.forEach((x) => { delete x.client; });               // never keep names from older Google Sheet rows either
    allCache = out; allAt = Date.now(); allCache.ok = ok;
    return out;
  }
  async function loadRecords() {
    return (await loadAll()).filter((x) => (x.type === 'lpp' || x.type === 'bgplan') && x.vin);
  }
  function saveRecord(rec) {
    try { const a = JSON.parse(localStorage.getItem('jlpp-recs') || '[]'); a.push(rec); localStorage.setItem('jlpp-recs', JSON.stringify(a.slice(-300))); } catch {}
    allCache = null;
    return gm({ method: 'POST', url: FORM_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(rec))}` });
  }
  // Options page settings (extension: chrome.storage, Tampermonkey: its own storage). Defaults in BGP.DEFAULTS.
  function settings() {
    let s = null;
    try { if (typeof GM_getValue === 'function') s = GM_getValue('bgplans-settings', null); } catch {}
    const o = { ...BGP.DEFAULTS };
    Object.keys(o).forEach((k) => { if (s && s[k] !== '' && (+s[k] > 0 || (k === 'lapsedShow' && +s[k] === 0))) o[k] = +s[k]; });
    return o;
  }

  // ================= TEKMETRIC DATA (read only, the page's own login) =================
  const getJson = async (url) => { try { const r = await fetch(url, { credentials: 'include' }); return r.ok ? await r.json() : null; } catch { return null; } };
  let me = null;
  async function whoAmI() {
    if (!me) { const p = await getJson('/api/profile'); me = p ? { first: p.firstName || '', full: p.fullName || [p.firstName, p.lastName].filter(Boolean).join(' ') } : { first: '', full: '' }; }
    return me;
  }
  // the open RO: vehicle, ids, odometer, and the BG parts on its approved jobs
  async function roData() {
    const s = shopId(), id = roId();
    if (!id) return null;
    const [ro, est] = await Promise.all([getJson(`/api/shop/${s}/repair-order/${id}`), getJson(`/api/shop/${s}/repair-order/${id}/estimate`)]);
    if (!ro) return null;
    const v = ro.vehicle || {};
    const parts = [];
    ((est && est.jobs) || []).filter((j) => j.authorized === true).forEach((j) => (j.parts || []).forEach((p) => {
      const pn = String(p.partNumber || '').trim(), name = String(p.name || '');
      if (!/^BG/i.test(pn) && !/^BG\b/i.test(name) && !/^BG$/i.test(String(p.brand || '').trim())) return;
      if (!pn) return;
      parts.push({ pn: BGP.normPart(pn), qty: +p.quantity || 1 });
    }));
    const d = ro.postedDate || ro.completedDate;
    return { ro: String(ro.repairOrderNumber || ''), roId: String(ro.id || id), veh: v.id || '', cust: (ro.customer && ro.customer.id) || v.customerId || '',
      vin: String(v.vin || '').toUpperCase(), year: +v.year || 0, ymm: [v.year, v.make, v.model].filter(Boolean).join(' '),
      engine: v.engine || '', odo: +ro.milesIn || 0, date: d ? ymd(new Date(d)) : ymd(new Date()), parts };
  }
  // latest saved next-due per coverage group for a VIN
  function dueByGroup(recs, vin) {
    const out = {};
    recs.filter((r) => r.vin === vin).sort((a, b) => a.ts - b.ts).forEach((r) => (r.svcs || []).forEach((s) => {
      const g = (svc(s.k) || {}).grp; if (!g || !s.next) return;
      out[g] = { k: s.k, next: s.next, plan: s.plan, date: r.date, miles: r.odo, first: r.first && r.first[g] };
    }));
    return out;
  }

  // ================= PLAN LEVEL =================
  // Plan is set by the mileage at the FIRST BG service for that coverage. 75,000 is the cutoff for all of them;
  // a Dynamic Engine Restoration at that first service lets a gas engine in on Plan 2 up to 125,000 (engine & fuel only).
  function planFor(miles, date, v, der) {
    if (!miles) return { plan: '', why: 'mileage unknown — pick the plan' };
    const yr = (date || new Date()).getFullYear();
    if (v.year && yr - v.year > MAX_AGE_YRS) return { plan: 'none', why: `not eligible — vehicle over ${MAX_AGE_YRS} years old` };
    if (miles <= PLAN1_MAX) return { plan: '1', why: `first BG service at ${fmt(miles)} mi` };
    if (miles <= PLAN2_MAX) return { plan: '2', why: `first BG service at ${fmt(miles)} mi` };
    if (der && !v.diesel && miles <= DER_MAX) return { plan: '2', why: `first BG service at ${fmt(miles)} mi with a Dynamic Engine Restoration` };
    return { plan: 'none', why: `not eligible — first BG service at ${fmt(miles)} mi (over ${fmt(der && !v.diesel ? DER_MAX : PLAN2_MAX)})` };
  }
  function firstInGroup(grp, history, today, saved, v) {
    const isBg = (j) => /\bBG\b/i.test(j.text) && !/declin/i.test(j.status || '');
    const hits = history.filter((j) => isBg(j) && (svc(classify(j.text)) || {}).grp === grp)
      .concat(grp === 'fuel' ? history.filter((j) => isBg(j) && classify(j.text) === 'engfuel') : [])
      .concat(today.filter((j) => (svc(j.k) || {}).grp === grp || (grp === 'fuel' && j.k === 'engfuel')));
    const s = saved[grp] && saved[grp].first; if (s && s.miles) hits.push({ date: new Date(s.date + 'T00:00:00'), miles: s.miles, text: 'saved' });
    if (!hits.length) return null;
    hits.sort((a, b) => ((a.date || 0) - (b.date || 0)) || ((a.miles || 0) - (b.miles || 0)));
    const f = hits[0];
    if (!f.miles && f.date) { const near = history.find((j) => j.miles && j.date && Math.abs(j.date - f.date) < 4 * 86400000); if (near) f.miles = near.miles; }
    const der = (grp === 'engine' || grp === 'fuel') && [...history, ...today].some((j) => DER_RE.test(j.text || j.title || '') && j.date && f.date && Math.abs(j.date - f.date) < 4 * 86400000);
    return { date: f.date, miles: f.miles, ...planFor(f.miles, f.date, v, der) };
  }
  const DER_RE = /dynamic engine restoration|engine restoration|\bDER\b/i;
  function nextDue(k, odo, v) {
    const e = svc(k).every;
    return odo + (e === 'fuel' ? FUEL_MI : e === 'maint' ? MAINT_MI : (v.diesel ? ENGINE_MI.diesel : ENGINE_MI.gas));
  }

  // The row the BG LPP button logs (type bgplan). Services come from the BG part numbers on the approved jobs
  // (BG_INTERVALS); if none are found, from the lines ticked on the sheet. Old readers still find vin/svcs/first.
  async function bgPlanRecord(v, kd, head, rows, firstSave) {
    const [rd, who] = await Promise.all([roData().catch(() => null), whoAmI()]);
    const x = rd || {};
    const diesel = kd === 'diesel';
    const odo = num(head.odo) || x.odo || v.odo || 0;
    const parts = x.parts || [];
    const tickedPlan = {}; rows.forEach((t) => { const g = (svc(t.k) || {}).grp; if (g && !tickedPlan[g]) tickedPlan[g] = t.plan; });
    let found = BGP.matchServices(parts, { diesel, year: x.year || v.year });
    if (!found.length) found = rows.map((t) => BGP.BG_INTERVALS.find((s) => s.k === t.k)).filter(Boolean)
      .map((s) => ({ k: s.k, name: s.name, sys: s.sys, miles: s.miles[kd] || s.miles.gas }));
    const d = parseDate(head.date) || new Date();
    return { type: 'bgplan', shop: shopId(), ro: x.ro || v.ro, roId: x.roId || roId(), cust: x.cust || '', veh: x.veh || '', vin: x.vin || v.vin,
      ymm: x.ymm || v.vehicle, year: x.year || v.year, eng: x.engine || v.engine || '', fuel: kd, date: ymd(d), odo,
      parts: parts.map((p) => (p.qty > 1 ? `${p.pn}x${p.qty}` : p.pn)), services: found.map((s) => s.name).join('; '),
      svcs: found.map((s) => ({ k: s.k, plan: tickedPlan[s.sys] || '', next: odo ? odo + s.miles : 0 })),
      first: firstSave, adv: who.full || '', ts: Date.now() };
  }

  // ================= FILL THE PDF =================
  async function makePdf(kind, head, rows) {
    const r = await gm({ method: 'GET', url: PDF_URL[kind], responseType: 'arraybuffer', timeout: 30000 });
    if (!r || r.status !== 200) throw new Error("couldn't download the blank BG sheet");
    const { PDFDocument } = PDFLib;
    const doc = await PDFDocument.load(r.response);
    const form = doc.getForm();
    const setT = (n, t) => { try { form.getTextField(n).setText(String(t)); } catch {} };
    const tick = (n) => { try { if (n) form.getCheckBox(n).check(); } catch {} };
    setT('customer', head.client); setT('vehicle', head.vehicle); setT('date', head.date); setT('odometer', head.odo);
    const map = { ...FIELDS[kind], ...FIELDS.both };
    rows.forEach((x) => {
      const f = map[x.k]; if (!f) return;
      tick(f.chk);
      if (x.plan === '1') tick(f.p1); else if (x.plan === '2') tick(f.p2);
      if (x.next) setT(f.next, x.next);
    });
    doc.setTitle(`BG LPP - ${head.client} - ${head.date}`);
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }

  // ---------- add a Customer Concern on the RO's Estimate (concern + finding + optional files) ----------
  // Same steps as clicking "Add Concern" under Customer Concerns by hand. Returns { ok, msg }.
  async function addConcern({ concern, finding, files = [], skipIfExists = true }) {
    const T2 = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/\s+/g, ' ').trim();
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (fn, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await nap(200); } return null; };
    const setVal = (el, val) => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const tabs = [...document.querySelectorAll('[role=tab]')];
    const was = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
    const est = tabs.find((t) => T2(t).split(' ')[0] === 'Estimate');
    if (est && est !== was) est.click();
    const vi = await until(() => document.querySelector('[data-testid="vehicle-issues-tab"]'), 10000);
    if (vi && !document.querySelector('[data-testid="add-customer-concern"]')) vi.click();
    const add = await until(() => document.querySelector('[data-testid="add-customer-concern"]'), 8000);
    const back = () => { if (was && was !== est) was.click(); };
    if (!add) { back(); return { ok: false, msg: "couldn't add a Customer Concern (is the RO posted / locked?)" }; }
    if (skipIfExists) {
      let sec = add; for (let i = 0; i < 6 && sec && !/Customer Concerns/.test(T2(sec)); i++) sec = sec.parentElement;
      if (sec && T2(sec).toLowerCase().includes(concern.toLowerCase())) { back(); return { ok: true, msg: 'already on the RO', existed: true }; }
    }
    add.click();
    const dlg = await until(() => [...document.querySelectorAll('[role=dialog]')].find((x) => x.querySelector('textarea[name=concern]')), 8000);
    if (!dlg) { back(); return { ok: false, msg: "the Customer Concern box didn't open" }; }
    setVal(dlg.querySelector('textarea[name=concern]'), concern);
    const fb = dlg.querySelector('textarea[name=techComment]');
    if (finding && fb) setVal(fb, finding);
    if (files.length) {
      const inp = dlg.querySelector('input[type=file]');
      if (inp) {
        const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        // each attached file shows as an 80x80 tile under the drop box
        await until(() => dlg.querySelectorAll('.h-20.w-20').length >= files.length, 15000);
        await nap(1500);
      }
    }
    const save = [...dlg.querySelectorAll('button')].find((b) => T2(b) === 'Save');
    await until(() => save && !save.disabled, 30000);   // waits for the upload to finish
    if (!save || save.disabled) { return { ok: false, msg: 'Save never became clickable — finish it by hand in the open box' }; }
    save.click();
    const closed = await until(() => !dlg.isConnected || !dlg.offsetParent, 30000);
    back();
    return closed ? { ok: true, msg: 'added to Customer Concerns' } : { ok: false, msg: 'the box is still open — check it and click Save' };
  }

  // ================= UI =================
  const css = document.createElement('style');
  css.textContent = `
    #jlpp-btn { display: flex; align-items: center; gap: 4px; }
    #jlpp-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #c62828; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jlpp-btn .grip { cursor: grab; padding: 8px 4px; color: #c62828; font: 700 14px sans-serif; user-select: none; touch-action: none; }
    #jlpp-pan { position: fixed; z-index: 1300; left: 50%; top: 60px; transform: translateX(-50%); width: 640px; max-height: calc(100vh - 90px); overflow: auto; background: #fff; border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px Inter, Roboto, sans-serif; color: #1e2a30; }
    #jlpp-pan .hd { background: #c62828; color: #fff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 16px; position: sticky; top: 0; }
    #jlpp-pan .hd button { border: 0; background: none; color: #fff; font-size: 18px; cursor: pointer; }
    #jlpp-pan .bd { padding: 12px 14px; }
    #jlpp-pan .hdr { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; margin-bottom: 10px; }
    #jlpp-pan .hdr label { font-size: 11px; color: #607d8b; } #jlpp-pan input[type=text] { width: 100%; box-sizing: border-box; padding: 6px 7px; border: 1px solid #cfd8dc; border-radius: 6px; font-size: 13px; }
    #jlpp-pan table { width: 100%; border-collapse: collapse; font-size: 13px; }
    #jlpp-pan th { text-align: left; font-size: 11px; color: #607d8b; border-bottom: 1px solid #dde3e6; padding: 4px; }
    #jlpp-pan td { padding: 4px; border-bottom: 1px solid #eef2f3; vertical-align: middle; } #jlpp-pan td.why { font-size: 11px; color: #607d8b; }
    #jlpp-pan tr.on { background: #fff8e1; } #jlpp-pan select { padding: 4px; border-radius: 6px; border: 1px solid #cfd8dc; }
    #jlpp-pan td input.nx { width: 90px; }
    #jlpp-pan .kind { margin-bottom: 8px; font-size: 13px; } #jlpp-pan .note { font-size: 12px; color: #607d8b; margin: 8px 0; }
    #jlpp-pan .warn { font-size: 12px; color: #c62828; margin: 6px 0; }
    #jlpp-pan .make { width: 100%; border: 0; border-radius: 8px; padding: 11px; font-weight: 700; font-size: 15px; color: #fff; background: #1565c0; cursor: pointer; margin-top: 10px; }
    #jlpp-pan .make:disabled { background: #90a4ae; } #jlpp-pan .msg { margin-top: 8px; font-size: 13px; min-height: 18px; }
    #bgp-btn { display: flex; }
    #bgp-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #6a1b9a; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #bgp-banner { position: fixed; z-index: 1150; top: 60px; left: 50%; transform: translateX(-50%); max-width: 44vw; display: flex; align-items: flex-start; gap: 6px;
      background: #f1f8e9; border: 1px solid #c5e1a5; border-left: 5px solid #43a047; border-radius: 8px; padding: 3px 4px 3px 9px;
      font: 12px/1.35 Inter, Roboto, sans-serif; color: #1e2a30; box-shadow: 0 2px 8px rgba(0,0,0,.18); }
    #bgp-banner.soon { background: #fff8e1; border-color: #ffe082; border-left-color: #fb8c00; }
    #bgp-banner.due { background: #ffebee; border-color: #ef9a9a; border-left-color: #e53935; }
    #bgp-banner.lapsed { background: #eceff1; border-color: #cfd8dc; border-left-color: #546e7a; }
    #bgp-banner .x { border: 0; background: none; cursor: pointer; font-size: 13px; color: #607d8b; padding: 0 3px; }
    #bgp-pan { position: fixed; z-index: 1300; left: 50%; top: 60px; transform: translateX(-50%); width: 680px; max-height: calc(100vh - 90px); overflow: auto; background: #fff; border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 13px Inter, Roboto, sans-serif; color: #1e2a30; }
    #bgp-pan .hd { background: #6a1b9a; color: #fff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 16px; position: sticky; top: 0; z-index: 1; }
    #bgp-pan .hd button { border: 0; background: none; color: #fff; font-size: 18px; cursor: pointer; }
    #bgp-pan .bar { display: flex; gap: 12px; align-items: center; padding: 8px 14px; border-bottom: 1px solid #e0e0e0; background: #fafafa; position: sticky; top: 42px; z-index: 1; }
    #bgp-pan .bar .rf { border: 1px solid #cfd8dc; background: #fff; border-radius: 6px; cursor: pointer; padding: 2px 8px; }
    #bgp-pan .bd { padding: 8px 14px 12px; }
    #bgp-pan .ln { border: 1px solid #e0e0e0; border-left: 5px solid #fb8c00; border-radius: 8px; padding: 7px 10px; margin: 7px 0; }
    #bgp-pan .ln.r0 { border-left-color: #e53935; } #bgp-pan .ln.r2 { border-left-color: #546e7a; }
    #bgp-pan .top { display: flex; gap: 8px; align-items: baseline; } #bgp-pan .top .est { margin-left: auto; color: #455a64; }
    #bgp-pan .tag { font-size: 11px; background: #ede7f6; color: #4527a0; border-radius: 4px; padding: 0 5px; }
    #bgp-pan .sy { margin: 3px 0 0 2px; } #bgp-pan .meta { font-size: 11px; color: #607d8b; margin-top: 3px; } #bgp-pan .called { color: #2e7d32; font-weight: 600; }
    #bgp-pan .bt { display: flex; gap: 6px; align-items: center; margin-top: 6px; }
    #bgp-pan .bt button { border: 1px solid #b0bec5; background: #fff; border-radius: 6px; padding: 4px 10px; cursor: pointer; font-size: 12px; }
    #bgp-pan .bt button:hover { background: #f3e5f5; } #bgp-pan .ok { font-size: 12px; color: #2e7d32; }
    #bgp-pan .msg { padding: 10px 0; } #bgp-pan .warn { color: #c62828; } #bgp-pan .note { font-size: 11px; color: #78909c; margin-top: 10px; }`;
  document.head.appendChild(css);

  const wrap = document.createElement('div');
  wrap.id = 'jlpp-btn';
  wrap.innerHTML = '<button class="go">🛡 BG LPP</button>';
  sarDock(wrap, 2);
  wrap.querySelector('.go').onclick = openPanel;

  // "📋 BG Plans" list button, right after Review in the dock
  const listWrap = document.createElement('div');
  listWrap.id = 'bgp-btn';
  listWrap.innerHTML = '<button class="go">📋 BG Plans</button>';
  sarDock(listWrap, 5);
  listWrap.querySelector('.go').onclick = openList;

  let lastRo = '';
  setInterval(() => {
    const on = onRO(), inShop = SHOPS.includes(shopId());
    wrap.style.display = on ? '' : 'none';
    listWrap.style.display = inShop ? '' : 'none';
    if (!inShop) { const e = document.getElementById('bgp-pan'); if (e) e.remove(); }
    if (!on) { ['jlpp-pan', 'bgp-banner'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); }); lastRo = ''; return; }
    if (roId() !== lastRo) { lastRo = roId(); showBanner(); }
  }, 800);

  // ---- banner at the top of an RO whose vehicle is in the BG Plans tab (display only) ----
  // "BG LPP: Transmission due at 92,000 (car at 91,400). Engine due at 94,200."
  let roCache = { id: '', at: 0, data: null };
  async function openRoData() {
    if (!onRO()) return null;
    if (roCache.id === roId() && Date.now() - roCache.at < 60000) return roCache.data;
    const d = await roData().catch(() => null);
    roCache = { id: roId(), at: Date.now(), data: d };
    return d;
  }
  async function showBanner() {
    const ro = roId();
    const old = document.getElementById('bgp-banner'); if (old) old.remove();
    if (sessionStorage.getItem('bgp-hide-' + ro)) return;
    const [rd, all] = await Promise.all([openRoData(), loadAll()]);
    if (!rd || roId() !== ro) return;
    const vs = BGP.vehicles(all, { ...settings(), open: { veh: rd.veh, vin: rd.vin, odo: rd.odo } });
    const v = vs.find((x) => (rd.veh && String(x.veh) === String(rd.veh)) || (rd.vin && x.vin === rd.vin));
    const text = v && BGP.bannerText(v);
    if (!text || roId() !== ro || document.getElementById('bgp-banner')) return;
    const st = v.systems.map((s) => s.status);
    const box = document.createElement('div');
    box.id = 'bgp-banner';
    box.className = st.includes('due') ? 'due' : st.includes('soon') ? 'soon' : st.includes('lapsed') ? 'lapsed' : '';
    box.title = 'From the BG Plans tab (Shop TV Board sheet). Display only — nothing is added to the RO.';
    box.innerHTML = `<span>🛡 ${esc(text)}</span><button class="x" title="Hide for this RO">✕</button>`;
    box.querySelector('.x').onclick = () => { sessionStorage.setItem('bgp-hide-' + ro, '1'); box.remove(); };
    document.body.appendChild(box);
    placeBanner();
  }
  // sits in the empty strip under the RO tabs (Summary, Inspections, Estimate…), so it covers no buttons
  function placeBanner() {
    const box = document.getElementById('bgp-banner');
    const tl = document.querySelector('main [role=tablist]');
    if (!box || !tl) return;
    const r = tl.getBoundingClientRect();
    if (!r.width) return;
    Object.assign(box.style, { top: Math.round(r.bottom + 3) + 'px', left: Math.round(r.left) + 'px', transform: 'none',
      maxWidth: Math.max(320, Math.round(innerWidth - r.left - 400)) + 'px' });
  }
  setInterval(placeBanner, 800);
  addEventListener('resize', placeBanner);

  // ---- "📋 BG Plans" list: who's coming due (reads only the BG Plans tab) ----
  const SHOP_NAME = { 10130: 'Longview', 12649: 'Tyler' };
  const ST_LABEL = { due: 'Due now', soon: 'Coming due', lapsed: 'Lapsed' };
  const ST_ICON = { due: '🔴', soon: '🟠', lapsed: '⚫' };
  const listState = { shop: '', showCalled: false };
  async function openList() {
    let p = document.getElementById('bgp-pan');
    if (p) { p.remove(); return; }
    p = document.createElement('div');
    p.id = 'bgp-pan';
    listState.shop = shopId();
    p.innerHTML = `<div class="hd">📋 BG Plans — coming due <button class="cl" title="Close">✕</button></div>
      <div class="bar">
        <label><input type="radio" name="bgp-shop" value="10130"> Longview</label>
        <label><input type="radio" name="bgp-shop" value="12649"> Tyler</label>
        <label><input type="radio" name="bgp-shop" value="both"> Both</label>
        <label style="margin-left:auto"><input type="checkbox" class="sc"> Show called</label>
        <button class="rf" title="Read the BG Plans tab again">⟳</button>
      </div><div class="bd"><div class="msg">Reading the BG Plans tab…</div></div>`;
    document.body.appendChild(p);
    p.querySelector('.cl').onclick = () => p.remove();
    p.querySelectorAll('input[name=bgp-shop]').forEach((r) => { r.checked = r.value === listState.shop; r.onchange = () => { listState.shop = r.value; drawList(p); }; });
    p.querySelector('.sc').onchange = (e) => { listState.showCalled = e.target.checked; drawList(p); };
    p.querySelector('.rf').onclick = () => drawList(p, true);
    drawList(p);
  }
  async function drawList(p, fresh) {
    const bd = p.querySelector('.bd');
    const [all, rd] = await Promise.all([loadAll(fresh), openRoData()]);
    if (!p.isConnected) return;
    const set = settings();
    const vs = BGP.vehicles(all, { ...set, open: rd ? { veh: rd.veh, vin: rd.vin, odo: rd.odo } : null });
    const list = BGP.reminders(vs, { ...set, shop: listState.shop, showCalled: listState.showCalled });
    const onThis = (v) => rd && ((rd.veh && String(v.veh) === String(rd.veh)) || (rd.vin && v.vin === rd.vin));
    const day = (d) => (d ? mdy(new Date(d)) : '');
    if (!all.ok && !all.length) { bd.innerHTML = '<div class="msg warn">⚠ Couldn\'t read the BG Plans tab of the Shop TV Board sheet.</div>'; return; }
    bd.innerHTML = (list.length ? '' : `<div class="msg">Nothing coming due${listState.showCalled ? '' : ' (called in the last ' + set.hideCalledDays + ' days hidden)'}. 👍</div>`) +
      list.map((v, i) => `
      <div class="ln r${v.rank}" data-i="${i}">
        <div class="top"><b>${esc(v.ymm || (v.vin ? 'VIN …' + v.vin.slice(-6) : 'Vehicle'))}</b>
          <span class="tag">${esc(SHOP_NAME[v.shop] || v.shop)}</span>
          <span class="est">${v.estSrc === 'ro' ? 'on this RO' : 'est.'} ${fmt(v.est)} mi</span></div>
        ${v.show.map((s) => `<div class="sy">${ST_ICON[s.status]} <b>${esc(ST_LABEL[s.status])}</b> · ${esc(s.sysName)} (${esc(s.next)}) —
          ${s.status === 'lapsed' ? `was due at ${fmt(s.dueAt)}, last chance ${fmt(s.lastChance)}` : `due at ${fmt(s.dueAt)}${s.status === 'due' ? `, last chance ${fmt(s.lastChance)}` : ''}`}
          ${s.startsAt && v.est < s.startsAt ? ` · Plan 2 coverage starts at ${fmt(s.startsAt)}` : ''}</div>`).join('')}
        <div class="meta">Last BG RO #${esc(v.lastRo)}${v.lastDate ? ' · ' + day(v.lastDate) : ''}${v.call ? ` · <span class="called">called ${esc(day(v.call.ts).replace(/\/\d{4}$/, ''))}${v.call.by ? ' by ' + esc(v.call.by) : ''}</span>` : ''}</div>
        <div class="bt"><button class="op">Open</button><button class="cp">Copy text</button><button class="mc">Mark called</button><span class="ok"></span></div>
      </div>`).join('') +
      `<div class="note">Reads the BG Plans tab only. Est. miles = last BG visit + ${v0rate(set)} (or the car's own average from its last two BG visits).
        Coming due = within ${fmt(set.comingDue)} mi; due now = past due but inside the 500-mile grace; lapsed = past the grace (last ${fmt(set.lapsedShow)} mi shown).
        Nothing is sent: copy the text and send it yourself.</div>`;
    bd.querySelectorAll('.ln').forEach((ln) => {
      const v = list[+ln.dataset.i], ok = ln.querySelector('.ok');
      ln.querySelector('.op').onclick = () => openVehicle(v, ok);
      ln.querySelector('.cp').onclick = async () => {
        const first = onThis(v) ? (vehicleInfo().client || '').split(/\s+/)[0] : '';
        const text = BGP.message(v, first);
        ok.textContent = (await copyText(text)) ? '✔ Copied' + (first ? '' : ' — put the name in for {first}') : '⚠ Couldn\'t copy';
      };
      ln.querySelector('.mc').onclick = async (e) => {
        e.target.disabled = true; ok.textContent = 'Saving…';
        const who = await whoAmI();
        const r = await saveRecord({ type: 'bgcall', shop: v.shop, key: v.key, ro: v.lastRo, by: who.first || who.full || '', ts: Date.now() });
        ok.textContent = r && r.status < 400 ? `✔ Marked called — hidden for ${set.hideCalledDays} days` : '⚠ Couldn\'t reach Google (saved on this computer only)';
        setTimeout(() => drawList(p), 1500);
      };
    });
  }
  const v0rate = (set) => `${fmt(set.milesPerMonth)} mi/month`;
  async function openVehicle(v, ok) {
    let url = '';
    if (v.roId) url = `/admin/shop/${v.shop}/repair-orders/${v.roId}`;
    else if (v.cust) url = `/admin/shop/${v.shop}/customers/${v.cust}`;
    else if (v.lastRo) {      // imported / older rows only have the RO number: look it up (read only)
      ok.textContent = 'Finding RO…';
      const s = await getJson(`/api/search/shop/${v.shop}?q=${encodeURIComponent(v.lastRo)}&size=10`);
      const hit = s && s.entities && s.entities.repairOrders && (s.entities.repairOrders.items || []).find((x) => { const n = x.roNumber && typeof x.roNumber === 'object' ? x.roNumber.value : (x.roNumber || x.repairOrderNumber); return String(n) === String(v.lastRo); });
      if (hit) url = `/admin/shop/${v.shop}/repair-orders/${hit.id}`;
    }
    if (!url) { ok.textContent = `⚠ Couldn't find RO #${v.lastRo} in Tekmetric`; return; }
    ok.textContent = '';
    window.open(url, '_blank');
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch { return false; }
  }

  // ---- main panel ----
  async function openPanel() {
    let p = document.getElementById('jlpp-pan');
    if (p) { p.remove(); return; }
    p = document.createElement('div');
    p.id = 'jlpp-pan';
    p.innerHTML = '<div class="hd">🛡 BG Lifetime Protection — delivery sheet <button title="Close">✕</button></div><div class="bd"><div class="msg">Reading today\'s jobs and our Job History… (view only)</div></div>';
    document.body.appendChild(p);
    p.querySelector('.hd button').onclick = () => p.remove();
    const bd = p.querySelector('.bd');
    const v = vehicleInfo();
    let today = [], history = [], recs = [];
    try {
      today = (await readTodayJobs()).filter((j) => j.approved && /\bBG\b/i.test(j.text)).map((j) => { let k = classify(j.title) || classify(j.text); if (v.diesel && svc(k) && svc(k).gasOnly) k = k === 'der' ? 'engine' : 'engfuel'; return { ...j, k, date: new Date(), miles: v.odo }; });
      [history, recs] = await Promise.all([readJobHistory(), loadRecords()]);
    } catch (e) { bd.innerHTML = `<div class="warn">⚠ Couldn't read the RO: ${esc(e.message)}</div>`; return; }
    const saved = dueByGroup(recs, v.vin);
    render(p, v, today, history, saved);
  }

  function render(p, v, today, history, saved) {
    const kind = v.diesel ? 'diesel' : 'gas';
    const bd = p.querySelector('.bd');
    const picked = new Set(today.map((j) => j.k).filter(Boolean));
    const unknown = today.filter((j) => !j.k);
    const firsts = {};
    const rowsFor = (kd) => SVCS.filter((s) => !(kd === 'diesel' && s.gasOnly)).map((s) => s.k);
    const draw = (kd) => {
      const list = rowsFor(kd);
      bd.innerHTML = `
        <div class="kind">Sheet: <label><input type="radio" name="jlpp-k" value="gas" ${kd === 'gas' ? 'checked' : ''}> Gas</label>
          <label><input type="radio" name="jlpp-k" value="diesel" ${kd === 'diesel' ? 'checked' : ''}> Diesel</label>
          <span style="color:#607d8b">${esc(v.engine || '')}</span></div>
        <div class="hdr">
          <div><label>Customer</label><input type="text" class="h-client" value="${esc(v.client)}"></div>
          <div><label>Date</label><input type="text" class="h-date" value="${mdy(new Date())}"></div>
          <div><label>Vehicle</label><input type="text" class="h-vehicle" value="${esc(v.vehicle)}"></div>
          <div><label>Odometer</label><input type="text" class="h-odo" value="${v.odo ? fmt(v.odo) : ''}"></div>
        </div>
        ${picked.size ? '' : '<div class="warn">No approved BG jobs found on this RO — tick the services that were done.</div>'}
        ${unknown.length ? `<div class="warn">BG job(s) I couldn't match to a line on the sheet: ${unknown.map((j) => esc(j.title)).join(', ')} — tick the right one below.</div>` : ''}
        <table><tr><th></th><th>Service</th><th>Plan</th><th>Next due (mi)</th><th>Why this plan</th></tr>
        ${list.map((k) => {
          const s = svc(k), on = picked.has(k);
          const f = firsts[s.grp] || (firsts[s.grp] = firstInGroup(s.grp, history, today, saved, v) ||
            { date: new Date(), miles: v.odo, ...planFor(v.odo, new Date(), v, (s.grp === 'engine' || s.grp === 'fuel') && today.some((j) => j.k === 'der')), today: true });
          let plan = f.plan;
          if (k === 'der') plan = f.plan === 'none' ? 'none' : '2';
          const why = f.today && f.plan !== 'none' && v.odo ? `no earlier BG ${GRP_NAME[s.grp]} service — first one today at ${fmt(v.odo)} mi` : f.why;
          return `<tr data-k="${k}" class="${on ? 'on' : ''}"><td><input type="checkbox" class="c" ${on ? 'checked' : ''}></td><td>${esc(s.label)}</td>
            <td><select class="pl">${k === 'der' ? '' : `<option value="1" ${plan === '1' ? 'selected' : ''}>Plan 1</option>`}<option value="2" ${plan === '2' ? 'selected' : ''}>Plan 2</option><option value="none" ${plan === 'none' ? 'selected' : ''}>Not eligible</option><option value="" ${plan === '' ? 'selected' : ''}>—</option></select></td>
            <td><input type="text" class="nx" value="${v.odo ? fmt(nextDue(k, v.odo, { diesel: kd === 'diesel' })) : ''}"></td><td class="why">${esc(why)}</td></tr>`;
        }).join('')}</table>
        <div class="note">Plan comes from the first BG service in each coverage (our Job History${Object.keys(saved).length ? ' + saved sheets' : ''}). "Not eligible" lines are ticked on the sheet with no coverage box. Change anything before printing.</div>
        <label style="display:block;margin-top:8px;font-size:13px"><input type="checkbox" class="savecon" checked> Save the sheet to Customer Concerns (as media)</label>
        <button class="make">🖨 Make the sheet</button><div class="msg"></div>`;
      bd.querySelectorAll('input[name=jlpp-k]').forEach((r) => { r.onchange = () => draw(r.value); });
      bd.querySelectorAll('tr[data-k] .c').forEach((c) => { c.onchange = () => c.closest('tr').classList.toggle('on', c.checked); });
      const odoIn = bd.querySelector('.h-odo');
      odoIn.onchange = () => { const o = num(odoIn.value); if (o) bd.querySelectorAll('tr[data-k]').forEach((tr) => { tr.querySelector('.nx').value = fmt(nextDue(tr.dataset.k, o, { diesel: kd === 'diesel' })); }); };
      bd.querySelector('.make').onclick = async () => {
        const rows = [...bd.querySelectorAll('tr[data-k]')].filter((tr) => tr.querySelector('.c').checked)
          .map((tr) => ({ k: tr.dataset.k, plan: tr.querySelector('.pl').value, next: tr.querySelector('.nx').value.trim() }));
        const msg = bd.querySelector('.msg');
        if (!rows.length) { msg.textContent = '⚠ Tick at least one service.'; return; }
        const head = { client: bd.querySelector('.h-client').value.trim(), vehicle: bd.querySelector('.h-vehicle').value.trim(), date: bd.querySelector('.h-date').value.trim(), odo: bd.querySelector('.h-odo').value.trim() };
        const win = window.open('', '_blank');           // open now so the pop-up blocker allows it
        if (win) win.document.write('<p style="font:16px sans-serif;padding:30px">Making the BG sheet…</p>');
        bd.querySelector('.make').disabled = true; msg.textContent = 'Filling in the BG sheet…';
        try {
          const blob = await makePdf(kd, head, rows);
          const url = URL.createObjectURL(blob);
          if (win) win.location.href = url; else window.open(url, '_blank');
          const firstSave = {};
          rows.forEach((x) => { const g = svc(x.k).grp; const f = firsts[g]; if (f && f.miles) firstSave[g] = { date: ymd(f.date || new Date()), miles: f.miles }; });
          // one row in the "BG Plans" tab: RO, vehicle, mileage, BG part numbers and the services they make — no client name
          const rec = await bgPlanRecord(v, kd, head, rows, firstSave);
          const r = await saveRecord(rec);
          const done = `✔ Sheet opened in a new tab — print it with Ctrl+P.${r && r.status < 400 ? ` Saved to BG Plans (${esc(rec.services || 'no BG parts found')}).` : ' (Couldn\'t reach Google to save it to BG Plans — saved on this computer only.)'}`;
          msg.innerHTML = done;
          if (bd.querySelector('.savecon').checked) {
            msg.innerHTML = done + '<br>Saving the sheet to Customer Concerns…';
            const plan = (x) => (x.plan === '1' || x.plan === '2' ? `Plan ${x.plan}` : x.plan === 'none' ? 'not eligible' : 'plan not set');
            const finding = `BG Lifetime Protection Plan services performed ${head.date} at ${head.odo} miles: ` +
              rows.map((x) => `${svc(x.k).label} (${plan(x)}${x.next ? `, next due by ${x.next} mi` : ''})`).join('; ') +
              '. Return for each service by the mileage shown (500 mile grace) to keep coverage.';
            const fname = `BG LPP - ${head.client.replace(/[^\w .-]/g, '')} - ${head.date.replace(/\//g, '-')}.pdf`;
            const res = await addConcern({ concern: 'BG Lifetime Protection coverage', finding, files: [new File([blob], fname, { type: 'application/pdf' })] });
            msg.innerHTML = done + `<br>${res.ok ? '✔' : '⚠'} Customer Concern: ${esc(res.msg)}.`;
          }
        } catch (e) {
          if (win) win.close();
          msg.textContent = '⚠ ' + e.message;
        } finally { bd.querySelector('.make').disabled = false; }
      };
    };
    draw(kind);
  }


  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  Oil Sticker – send button (any PC)  —  from tekmetric-oil-sticker.user.js v1.5 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('oil', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE (Longview computers — the button is hidden at Tyler, which uses its own sticker system)
  - Open an RO. Click "🖨 Oil Sticker" (in the "⠿ Tools" box, bottom-left).
  - Check the date and mileage (you can change them), then click "Send to sticker printer".
  - The sticker prints on the DYMO at the shop TV computer within about 10 seconds.
  - With "Add a note to Customer Concerns" ticked (default), it also adds a Customer Concern on the RO's
    Estimate: "Next oil change due" — "Next oil change due 06/2027 or at 113,524 miles,
    whichever comes first." If that concern is already on the RO it isn't added twice.
  - Mileage comes from the RO's "In" odometer. Diesel engines get +7,500; everything else +5,000.
  - How it travels: the request goes through the "Sticker Requests" Google Form (Shop TV Board sheet).
    Nobody needs to sign in to Google.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  const MONTHS      = 6;       // date on the sticker = today + this many months
  const MILES_GAS   = 5000;
  const MILES_DIESEL = 7500;
  const FORM_URL    = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD  = 'entry.1398448748';
  const SHOPS       = ['10130'];   // Longview only — Tyler (12649) uses its own oil sticker system
  // ============================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const num = (t) => parseFloat(String(t || '').replace(/[^\d.]/g, '')) || 0;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const onRO = () => SHOPS.includes(shopId()) && /\/repair-orders\/\d+/.test(location.pathname);
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function roInfo() {
    const m = document.title.match(/RO #(\d+):\s*(.*?)'s\s+((?:19|20)\d\d)\s+(.*?)\s+-\s+\w/);
    const engine = T([...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /\d\.\dL \d+Cyl/.test(e.textContent)));
    const odoBtn = [...document.querySelectorAll('main button')].find((b) => /In:/.test(T(b)));
    const odo = odoBtn ? num((T(odoBtn).match(/In:\s*([\d,]+)/) || [])[1]) : 0;
    return { ro: m ? m[1] : '', vehicle: m ? `${m[3]} ${m[4]}` : '', engine, odo, diesel: /diesel/i.test(engine) };
  }
  function nextDate() {
    const d = new Date(); d.setMonth(d.getMonth() + MONTHS);
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
  }

  // ---------- add a Customer Concern on the RO's Estimate (concern + finding + optional files) ----------
  // Same steps as clicking "Add Concern" under Customer Concerns by hand. Returns { ok, msg }.
  async function addConcern({ concern, finding, files = [], skipIfExists = true }) {
    const T2 = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/\s+/g, ' ').trim();
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (fn, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await nap(200); } return null; };
    const setVal = (el, val) => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const tabs = [...document.querySelectorAll('[role=tab]')];
    const was = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
    const est = tabs.find((t) => T2(t).split(' ')[0] === 'Estimate');
    if (est && est !== was) est.click();
    const vi = await until(() => document.querySelector('[data-testid="vehicle-issues-tab"]'), 10000);
    if (vi && !document.querySelector('[data-testid="add-customer-concern"]')) vi.click();
    const add = await until(() => document.querySelector('[data-testid="add-customer-concern"]'), 8000);
    const back = () => { if (was && was !== est) was.click(); };
    if (!add) { back(); return { ok: false, msg: "couldn't add a Customer Concern (is the RO posted / locked?)" }; }
    if (skipIfExists) {
      let sec = add; for (let i = 0; i < 6 && sec && !/Customer Concerns/.test(T2(sec)); i++) sec = sec.parentElement;
      if (sec && T2(sec).toLowerCase().includes(concern.toLowerCase())) { back(); return { ok: true, msg: 'already on the RO', existed: true }; }
    }
    add.click();
    const dlg = await until(() => [...document.querySelectorAll('[role=dialog]')].find((x) => x.querySelector('textarea[name=concern]')), 8000);
    if (!dlg) { back(); return { ok: false, msg: "the Customer Concern box didn't open" }; }
    setVal(dlg.querySelector('textarea[name=concern]'), concern);
    const fb = dlg.querySelector('textarea[name=techComment]');
    if (finding && fb) setVal(fb, finding);
    if (files.length) {
      const inp = dlg.querySelector('input[type=file]');
      if (inp) {
        const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        // each attached file shows as an 80x80 tile under the drop box
        await until(() => dlg.querySelectorAll('.h-20.w-20').length >= files.length, 15000);
        await nap(1500);
      }
    }
    const save = [...dlg.querySelectorAll('button')].find((b) => T2(b) === 'Save');
    await until(() => save && !save.disabled, 30000);   // waits for the upload to finish
    if (!save || save.disabled) { return { ok: false, msg: 'Save never became clickable — finish it by hand in the open box' }; }
    save.click();
    const closed = await until(() => !dlg.isConnected || !dlg.offsetParent, 30000);
    back();
    return closed ? { ok: true, msg: 'added to Customer Concerns' } : { ok: false, msg: 'the box is still open — check it and click Save' };
  }

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
    #jos-btn { display: flex; align-items: center; gap: 4px; }
    #jos-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #37474f; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jos-btn .grip { cursor: grab; padding: 8px 4px; color: #37474f; font: 700 14px sans-serif; user-select: none; touch-action: none; }
    #jos-pop { position: fixed; z-index: 1300; left: 18px; bottom: 70px; width: 300px; background: #fff; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.35);
      font: 14px Inter, Roboto, sans-serif; color: #1e2a30; padding: 14px 16px; }
    #jos-pop h3 { margin: 0 0 10px; font-size: 16px; display: flex; justify-content: space-between; }
    #jos-pop h3 button { border: 0; background: none; font-size: 18px; cursor: pointer; }
    #jos-pop label { display: block; font-size: 12px; color: #607d8b; margin-top: 8px; }
    #jos-pop input { width: 100%; box-sizing: border-box; padding: 8px; border: 1px solid #cfd8dc; border-radius: 6px; font: 700 18px Inter, Roboto, sans-serif; }
    #jos-pop .row { display: flex; gap: 10px; } #jos-pop .row > div { flex: 1; }
    #jos-pop .kind { display: flex; gap: 12px; margin-top: 8px; font-size: 13px; }
    #jos-pop .send { margin-top: 12px; width: 100%; border: 0; border-radius: 8px; padding: 10px; font-weight: 700; font-size: 15px; color: #fff; background: #1565c0; cursor: pointer; }
    #jos-pop .send:disabled { background: #90a4ae; }
    #jos-pop .msg { margin-top: 8px; font-size: 13px; min-height: 18px; }
    #jos-pop .src { font-size: 12px; color: #607d8b; }
  `;
  document.head.appendChild(css);

  const wrap = document.createElement('div');
  wrap.id = 'jos-btn';
  wrap.innerHTML = '<button class="go">🖨 Oil Sticker</button>';
  sarDock(wrap, 6);   // dock order: after BG Plans (5)
  wrap.querySelector('.go').onclick = openPop;
  setInterval(() => { wrap.style.display = onRO() ? '' : 'none'; if (!onRO()) { const p = document.getElementById('jos-pop'); if (p) p.remove(); } }, 800);


  function openPop() {
    let p = document.getElementById('jos-pop');
    if (p) { p.remove(); return; }
    const v = roInfo();
    const b = wrap.getBoundingClientRect();
    p = document.createElement('div');
    p.id = 'jos-pop';
    p.style.left = Math.min(innerWidth - 320, Math.max(8, b.left)) + 'px';
    p.style.bottom = Math.max(8, innerHeight - b.top + 8) + 'px';
    p.innerHTML = `
      <h3>🖨 Oil change sticker <button title="Close">✕</button></h3>
      <div class="src">RO #${esc(v.ro)} · ${esc(v.vehicle)}${v.engine ? ' · ' + esc(v.engine) : ''}</div>
      <div class="kind"><label style="margin:0;color:#1e2a30"><input type="radio" name="jos-k" value="${MILES_GAS}" ${v.diesel ? '' : 'checked'} style="width:auto"> Gas +${fmt(MILES_GAS)}</label>
        <label style="margin:0;color:#1e2a30"><input type="radio" name="jos-k" value="${MILES_DIESEL}" ${v.diesel ? 'checked' : ''} style="width:auto"> Diesel +${fmt(MILES_DIESEL)}</label></div>
      <label>Current mileage${v.odo ? ' (from the RO)' : ' — type it in'}</label><input class="odo" value="${v.odo ? fmt(v.odo) : ''}" inputmode="numeric">
      <div class="row"><div><label>Date on sticker</label><input class="date" value="${nextDate()}"></div>
        <div><label>Mileage on sticker</label><input class="miles" value=""></div></div>
      <label style="color:#1e2a30;font-size:13px;margin-top:10px"><input type="checkbox" class="note" checked style="width:auto"> Add a note to Customer Concerns</label>
      <button class="send">Send to sticker printer</button>
      <div class="msg"></div>`;
    document.body.appendChild(p);
    const $ = (s) => p.querySelector(s);
    const calc = () => { const o = num($('.odo').value), add = +p.querySelector('input[name=jos-k]:checked').value; $('.miles').value = o ? fmt(o + add) : ''; };
    calc();
    $('.odo').oninput = calc;
    p.querySelectorAll('input[name=jos-k]').forEach((r) => { r.onchange = calc; });
    $('h3 button').onclick = () => p.remove();
    $('.send').onclick = () => {
      const date = $('.date').value.trim(), miles = $('.miles').value.trim();
      if (!/^\d{1,2}\/\d{2}$/.test(date)) { $('.msg').textContent = '⚠ Date should look like 06/27'; return; }
      if (!num(miles)) { $('.msg').textContent = '⚠ Type the mileage first'; return; }
      const payload = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ts: Date.now(), shop: shopId(), ro: v.ro, date, miles: fmt(num(miles)) };
      $('.send').disabled = true; $('.msg').textContent = 'Sending…';
      GM_xmlhttpRequest({
        method: 'POST', url: FORM_URL,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        data: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(payload))}`,
        timeout: 15000,
        onload: (r) => {
          if (r.status >= 200 && r.status < 400) {
            const sent = `✔ Sent — the sticker (${esc(date)} · ${esc(payload.miles)}) prints at the TV computer in a few seconds.`;
            $('.msg').innerHTML = sent;
            if (!$('.note').checked) { setTimeout(() => p.remove(), 6000); return; }
            $('.msg').innerHTML = sent + '<br>Adding the note to Customer Concerns…';
            const [mm, yy] = date.split('/');
            addConcern({ concern: 'Next oil change due', finding: `Next oil change due ${mm.padStart(2, '0')}/20${yy} or at ${payload.miles} miles, whichever comes first.` })
              .then((res) => { $('.msg').innerHTML = sent + `<br>${res.ok ? '✔' : '⚠'} Customer Concern: ${esc(res.msg)}.`; if (res.ok) setTimeout(() => p.remove(), 6000); })
              .catch((e) => { $('.msg').innerHTML = sent + `<br>⚠ Couldn't add the Customer Concern: ${esc(e.message)}`; });
          }
          else { $('.msg').textContent = `⚠ Didn't go through (error ${r.status}). Try again.`; $('.send').disabled = false; }
        },
        onerror: () => { $('.msg').textContent = '⚠ No connection to Google — try again.'; $('.send').disabled = false; },
        ontimeout: () => { $('.msg').textContent = '⚠ Timed out — try again.'; $('.send').disabled = false; },
      });
    };
  }

  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  Oil Sticker – PRINTER (DYMO PC only)  —  from tekmetric-sticker-printer.user.js v1.2 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('printer', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  WHAT IT DOES
  - Keep any Tekmetric page open on this computer (TV mode is fine). Every few seconds it checks the
    "Sticker Requests" tab of the Shop TV Board sheet for new stickers and prints each one once.
  - Printing, in this order:
      1. DYMO Connect (installed with the DYMO software) — prints your real "LUBE STICKER" label on the
         LabelWriter, silently, with the new date and mileage. Nothing pops up.
      2. Backup (OFF since 1.1 — it sent stickers to the normal printer): prints the same design through
         Chrome to this computer's DEFAULT printer. Turn it on only with METHOD = 'auto' below, and only if
         the DYMO is the default printer, set to 30334 labels.
  - If the DYMO can't be found, nothing prints and a red bar says why (DYMO software not running, or
    no LabelWriter plugged in).
  - Test: click the Tampermonkey icon → "Print a test sticker".
  - Only prints stickers sent from the shop set in PRINT_SHOP (so Tyler's stickers never print in Longview).
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  const PRINT_SHOP  = '10130';   // Tekmetric shop id whose stickers print here (10130 = SAR1 Longview). '' = any shop.
  const METHOD      = 'dymo';    // 'dymo' (DYMO only — never the normal printer), 'auto' (DYMO, then browser) or 'browser'
  const CHECK_SEC   = 8;         // how often to look for new stickers
  const MAX_AGE_MIN = 15;        // ignore requests older than this (e.g. sent while this computer was off)
  const SHEET_ID    = '1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g';
  const SHEET_TAB   = 'Sticker Requests';
  // ============================================

  // ---- the real DYMO label (saved from DYMO Connect: "LUBE STICKER", 30334 labels). Date = 03/27, mileage = 159,478 get replaced. ----
  const LABEL_XML = "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<DesktopLabel Version=\"1\">\n  <DYMOLabel Version=\"3\">\n    <Description>DYMO Label</Description>\n    <Orientation>Portrait</Orientation>\n    <LabelName>Small30334</LabelName>\n    <InitialLength>0</InitialLength>\n    <BorderStyle>SolidLine</BorderStyle>\n    <DYMORect>\n      <DYMOPoint>\n        <X>0.03999997</X>\n        <Y>0.06</Y>\n      </DYMOPoint>\n      <Size>\n        <Width>2.17</Width>\n        <Height>1.13</Height>\n      </Size>\n    </DYMORect>\n    <BorderColor>\n      <SolidColorBrush>\n        <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n      </SolidColorBrush>\n    </BorderColor>\n    <BorderThickness>1</BorderThickness>\n    <Show_Border>False</Show_Border>\n    <DynamicLayoutManager>\n      <RotationBehavior>ClearObjects</RotationBehavior>\n      <LabelObjects>\n        <ShapeObject>\n          <Name>ShapeObject0</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <StrokeWidth>1</StrokeWidth>\n          <DashPattern>SolidLine</DashPattern>\n          <ShapeType>RoundedRectangle</ShapeType>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>0.04218664</X>\n              <Y>0.4908386</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>2.150002</Width>\n              <Height>0.195211</Height>\n            </Size>\n          </ObjectLayout>\n        </ShapeObject>\n        <ImageObject>\n          <Name>ImageObject0</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <Data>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</Data>\n          <ScaleMode>Uniform</ScaleMode>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>0.04999997</X>\n              <Y>0.07</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>1.090223</Width>\n              <Height>0.3957346</Height>\n            </Size>\n          </ObjectLayout>\n        </ImageObject>\n        <TextObject>\n          <Name>TextObject0</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>www.spragginsautorepairtx.com</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>6.6</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>0.4505852</X>\n              <Y>1.059792</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>1.34883</Width>\n              <Height>0.1302084</Height>\n            </Size>\n          </ObjectLayout>\n        </TextObject>\n        <TextObject>\n          <Name>TextObject1</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>NEXT OIL CHANGE DUE</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>8.6</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>0.04999997</X>\n              <Y>0.4908386</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>2.157814</Width>\n              <Height>0.1601565</Height>\n            </Size>\n          </ObjectLayout>\n        </TextObject>\n        <AddressObject>\n          <Name>AddressObject0</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>1108 W Marshall Ave.</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>6.7</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>Longview \u2022 TX 75604</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>6.7</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>Call or Text (903)297-1401</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>6.7</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <BarcodePosition>None</BarcodePosition>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>1.125</X>\n              <Y>0.06</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>1.085</Width>\n              <Height>0.3748987</Height>\n            </Size>\n          </ObjectLayout>\n        </AddressObject>\n        <TextObject>\n          <Name>TextObject2</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>DATE</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>8.4</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>0.3064952</X>\n              <Y>0.9035417</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>0.2881799</Width>\n              <Height>0.1562501</Height>\n            </Size>\n          </ObjectLayout>\n        </TextObject>\n        <TextObject>\n          <Name>TextObject3</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>MILEAGE</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>7.3</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>1.591549</X>\n              <Y>0.9035417</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>0.4157304</Width>\n              <Height>0.1587508</Height>\n            </Size>\n          </ObjectLayout>\n        </TextObject>\n        <TextObject>\n          <Name>TextObject4</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>03/27</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>15.8</FontSize>\n                  <IsBold>True</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>0.2643979</X>\n              <Y>0.6685224</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>0.6536126</Width>\n              <Height>0.295617</Height>\n            </Size>\n          </ObjectLayout>\n        </TextObject>\n        <TextObject>\n          <Name>TextObject5</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text>159,478</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>14.5</FontSize>\n                  <IsBold>True</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>1.190101</X>\n              <Y>0.6685225</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>1.019899</Width>\n              <Height>0.2693829</Height>\n            </Size>\n          </ObjectLayout>\n        </TextObject>\n        <DateTimeObject>\n          <Name>DateTimeObject0</Name>\n          <Brushes>\n            <BackgroundBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BackgroundBrush>\n            <BorderBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </BorderBrush>\n            <StrokeBrush>\n              <SolidColorBrush>\n                <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </StrokeBrush>\n            <FillBrush>\n              <SolidColorBrush>\n                <Color A=\"0\" R=\"0\" G=\"0\" B=\"0\"></Color>\n              </SolidColorBrush>\n            </FillBrush>\n          </Brushes>\n          <Rotation>Rotation0</Rotation>\n          <OutlineThickness>1</OutlineThickness>\n          <IsOutlined>False</IsOutlined>\n          <BorderStyle>SolidLine</BorderStyle>\n          <Margin>\n            <DYMOThickness Left=\"0\" Top=\"0\" Right=\"0\" Bottom=\"0\" />\n          </Margin>\n          <HorizontalAlignment>Center</HorizontalAlignment>\n          <VerticalAlignment>Middle</VerticalAlignment>\n          <FitMode>AlwaysFit</FitMode>\n          <IsVertical>False</IsVertical>\n          <FormattedText>\n            <FitMode>AlwaysFit</FitMode>\n            <HorizontalAlignment>Center</HorizontalAlignment>\n            <VerticalAlignment>Middle</VerticalAlignment>\n            <IsVertical>False</IsVertical>\n            <LineTextSpan>\n              <TextSpan>\n                <Text />\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>2.9</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n              <FixedTextSpan>\n                <Text>12/14/2026 2:24 PM</Text>\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>2.9</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </FixedTextSpan>\n              <TextSpan>\n                <Text />\n                <FontInfo>\n                  <FontName>Segoe UI</FontName>\n                  <FontSize>2.9</FontSize>\n                  <IsBold>False</IsBold>\n                  <IsItalic>False</IsItalic>\n                  <IsUnderline>False</IsUnderline>\n                  <FontBrush>\n                    <SolidColorBrush>\n                      <Color A=\"1\" R=\"0\" G=\"0\" B=\"0\"></Color>\n                    </SolidColorBrush>\n                  </FontBrush>\n                </FontInfo>\n              </TextSpan>\n            </LineTextSpan>\n          </FormattedText>\n          <Prefix />\n          <Postfix />\n          <Format>ShortSystemDate</Format>\n          <Use24HourTime>False</Use24HourTime>\n          <TimeFormat>DateAndTime</TimeFormat>\n          <ObjectLayout>\n            <DYMOPoint>\n              <X>1.759963</X>\n              <Y>1.064321</Y>\n            </DYMOPoint>\n            <Size>\n              <Width>0.4390948</Width>\n              <Height>0.125</Height>\n            </Size>\n          </ObjectLayout>\n        </DateTimeObject>\n      </LabelObjects>\n    </DynamicLayoutManager>\n  </DYMOLabel>\n  <LabelApplication>Blank</LabelApplication>\n  <DataTable>\n    <Columns></Columns>\n    <Rows></Rows>\n  </DataTable>\n</DesktopLabel>";

  // ---- the shop logo, for the backup browser sticker ----
  const LOGO_PNG = 'data:image/png;base64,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';

  // Backup printing: the same sticker drawn as a web page (positions copied from the DYMO "LUBE STICKER" label, in inches).
  // Prints through Chrome to the default printer — needs Chrome started with --kiosk-printing on that PC.
  function stickerHtml(date, miles, stamp) {
    return `<!DOCTYPE html><html><head><style>
      @page { size: 2.25in 1.25in; margin: 0; }
      html, body { margin: 0; padding: 0; }
      body { width: 2.25in; height: 1.25in; position: relative; overflow: hidden; font-family: 'Segoe UI', Arial, sans-serif; color: #000; }
      .o { position: absolute; display: flex; align-items: center; justify-content: center; text-align: center; white-space: nowrap; line-height: 1.05; }
    </style></head><body>
      <img src="${LOGO_PNG}" style="position:absolute;left:.05in;top:.07in;width:1.09in;height:.396in;object-fit:contain;filter:grayscale(1) contrast(1.2)">
      <div class="o" style="left:1.125in;top:.06in;width:1.085in;height:.375in;flex-direction:column;font-size:6.7pt">
        <div>1108 W Marshall Ave.</div><div>Longview • TX 75604</div><div>Call or Text (903)297-1401</div></div>
      <div class="o" style="left:.042in;top:.491in;width:2.15in;height:.195in;border:1.5px solid #000;border-radius:.04in;box-sizing:border-box;font-size:8.6pt">NEXT OIL CHANGE DUE</div>
      <div class="o" style="left:.264in;top:.669in;width:.654in;height:.296in;font-size:15.8pt;font-weight:700">${date}</div>
      <div class="o" style="left:1.19in;top:.669in;width:1.02in;height:.269in;font-size:14.5pt;font-weight:700">${miles}</div>
      <div class="o" style="left:.306in;top:.904in;width:.288in;height:.156in;font-size:8.4pt">DATE</div>
      <div class="o" style="left:1.592in;top:.904in;width:.416in;height:.159in;font-size:7.3pt">MILEAGE</div>
      <div class="o" style="left:.451in;top:1.06in;width:1.349in;height:.13in;font-size:6.6pt">www.spragginsautorepairtx.com</div>
      <div class="o" style="left:1.76in;top:1.064in;width:.439in;height:.125in;font-size:2.9pt">${stamp}</div>
    </body></html>`;
  }

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const stampNow = () => new Date().toLocaleString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(',', '');
  const gm = (o) => new Promise((res) => GM_xmlhttpRequest({ timeout: 8000, ...o, onload: res, onerror: () => res(null), ontimeout: () => res(null) }));

  // ---------- one tab does the printing ----------
  const ME = Math.random().toString(36).slice(2), LEAD = 'jsp-leader';
  function isLeader() {
    try { const l = JSON.parse(localStorage.getItem(LEAD) || 'null');
      if (!l || l.id === ME || Date.now() - l.ts > 30000) { localStorage.setItem(LEAD, JSON.stringify({ id: ME, ts: Date.now() })); return true; } } catch { return true; }
    return false;
  }
  window.addEventListener('pagehide', () => { try { const l = JSON.parse(localStorage.getItem(LEAD) || 'null'); if (l && l.id === ME) localStorage.removeItem(LEAD); } catch {} });

  // ---------- on-screen note ----------
  function toast(text, bad) {
    const t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = `position:fixed;z-index:2147483000;right:16px;top:16px;max-width:420px;padding:12px 16px;border-radius:10px;font:700 16px Inter,Roboto,sans-serif;color:#fff;
      background:${bad ? '#c62828' : '#2e7d32'};box-shadow:0 6px 20px rgba(0,0,0,.35)`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), bad ? 20000 : 7000);
  }

  // ---------- 1. DYMO Connect web service ----------
  let dymo = null;   // { base, printer }
  let dymoWhy = '';
  async function findDymo() {
    if (dymo) return dymo;
    let service = false;
    for (const host of ['127.0.0.1', 'localhost']) {
      for (let port = 41951; port <= 41960; port++) {
        const base = `https://${host}:${port}/DYMO/DLS/Printing`;
        const st = await gm({ method: 'GET', url: `${base}/StatusConnected`, timeout: 1500 });
        if (!st || st.status !== 200 || !/true/i.test(st.responseText)) continue;
        service = true;
        const pr = await gm({ method: 'GET', url: `${base}/GetPrinters` });
        const xml = pr && pr.status === 200 ? pr.responseText.replace(/^"|"$/g, '').replace(/\\"/g, '"') : '';
        const printers = [...xml.matchAll(/<LabelWriterPrinter>([\s\S]*?)<\/LabelWriterPrinter>/g)].map((m) => ({
          name: ((m[1].match(/<Name>([^<]*)<\/Name>/) || [])[1] || '').trim(),
          on: /<IsConnected>\s*True/i.test(m[1]),
        })).filter((p) => p.name);
        const pick = printers.find((p) => p.on) || printers[0];
        if (pick) { dymo = { base, printer: pick.name }; return dymo; }
      }
    }
    dymoWhy = service ? 'the DYMO software is running, but no DYMO LabelWriter is plugged into this computer (or it is turned off)'
      : 'the DYMO Connect software is not running on this computer';
    return null;
  }
  async function printDymo(date, miles) {
    const d = await findDymo();
    if (!d) return dymoWhy;
    const xml = LABEL_XML.replace('<Text>03/27</Text>', `<Text>${esc(date)}</Text>`).replace('<Text>159,478</Text>', `<Text>${esc(miles)}</Text>`);
    const params = new URLSearchParams({ printerName: d.printer, printParamsXml: '', labelXml: xml, labelSetXml: '' });
    const body = params.toString(), url = `${d.base}/PrintLabel`, FORM = 'application/x-www-form-urlencoded';
    const good = (r) => r && r.status === 200 && !/false|error/i.test(r.responseText);
    // Some Tampermonkey versions drop the Content-Type header; then DYMO answers 400 "Invalid form collection".
    // So: 1) normal way, 2) same request with the type carried by the data itself, 3) straight from the page.
    const tries = [
      () => gm({ method: 'POST', url, headers: { 'Content-Type': FORM }, data: body, timeout: 20000 }),
      () => gm({ method: 'POST', url, headers: { 'Content-Type': FORM }, data: new Blob([body], { type: FORM }), timeout: 20000 }),
      async () => { try { const ac = new AbortController(); setTimeout(() => ac.abort(), 20000);
        const x = await fetch(url, { method: 'POST', body: params, signal: ac.signal });
        return { status: x.status, responseText: await x.text() }; } catch (e) { return { status: 0, responseText: 'page could not reach DYMO: ' + e.message }; } },
    ];
    let r = null;
    for (const t of tries) {
      r = await t();
      if (good(r)) return '';
      if (r && r.status === 200) break;   // DYMO took the request but said no (printer off, out of labels) — don't print twice
    }
    dymo = null;   // look again next time
    return `DYMO said: ${r ? (r.status + ' ' + (r.responseText || '').slice(0, 300)) : 'no answer'}`;
  }

  // ---------- 2. Browser printing (backup) ----------
  function printBrowser(date, miles) {
    return new Promise((res) => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;left:-10000px;top:0;width:2.25in;height:1.25in;border:0';
      f.srcdoc = stickerHtml(esc(date), esc(miles), stampNow());
      f.onload = () => {
        const img = f.contentDocument.querySelector('img');
        const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); res(''); } catch (e) { res('browser print failed: ' + e.message); } setTimeout(() => f.remove(), 60000); };
        if (img && !img.complete) img.onload = go; else go();
      };
      document.body.appendChild(f);
    });
  }

  async function printSticker(date, miles) {
    if (METHOD !== 'browser') {
      const e = await printDymo(date, miles);
      if (!e) return { ok: true, how: 'DYMO' };
      if (METHOD === 'dymo') return { ok: false, err: e };
      console.warn('[Sticker Printer] DYMO failed, using browser printing:', e);
    }
    const e2 = await printBrowser(date, miles);
    return e2 ? { ok: false, err: e2 } : { ok: true, how: 'browser' };
  }

  // ---------- watch the sheet ----------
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
  const DONE = 'jsp-done';
  const loadDone = () => { try { return JSON.parse(localStorage.getItem(DONE) || '[]'); } catch { return []; } };
  const saveDone = (a) => { try { localStorage.setItem(DONE, JSON.stringify(a.slice(-400))); } catch {} };
  let busy = false;
  async function check() {
    if (busy || !isLeader()) return;
    busy = true;
    try {
      const r = await gm({ method: 'GET', url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET_TAB)}&headers=1&_=${Date.now()}` });
      if (!r || r.status !== 200 || /^\s*</.test(r.responseText || '')) return;
      const reqs = parseCSV(r.responseText).slice(1).map((c) => { try { return JSON.parse(c[1] || ''); } catch { return null; } })
        .filter((x) => x && x.id && !x.test && (!PRINT_SHOP || !x.shop || x.shop === PRINT_SHOP));
      const done = loadDone();
      const fresh = reqs.filter((x) => !done.includes(x.id) && Date.now() - (x.ts || 0) < MAX_AGE_MIN * 60000);
      for (const x of fresh) {
        done.push(x.id); saveDone(done);          // mark first, so a crash never prints it twice
        const res = await printSticker(x.date, x.miles);
        if (res.ok) toast(`🖨 Oil sticker printed${x.ro ? ' — RO #' + x.ro : ''} · ${x.date} · ${x.miles}`);
        else toast(`⚠ Oil sticker${x.ro ? ' for RO #' + x.ro : ''} didn't print: ${res.err}`, true);
      }
    } finally { busy = false; }
  }
  setInterval(check, CHECK_SEC * 1000);
  setTimeout(check, 2500);

  GM_registerMenuCommand('Print a test sticker', async () => {
    const d = new Date(); d.setMonth(d.getMonth() + 6);
    const res = await printSticker(`${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`, '123,456');
    toast(res.ok ? `🖨 Test sticker sent (${res.how})` : `⚠ Test didn't print: ${res.err}`, !res.ok);
  });
})();
});

// #############################################################################################
// ##  Alignment button (Hunter PC)  —  from tekmetric-alignment.user.js v2.5 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('alignment', function () {

/*
  HOW IT WORKS (all on the Hunter computer, nothing on the network)
  - After the alignment, print the Before / Current measurements page in WinAlign to "Microsoft Print to PDF"
    and save it in C:\Alignments (any name).
  - In Tekmetric, open the vehicle's RO, click "📐 Alignment" in the ⠿ Tools box and pick the PDF.
    The button only shows on an RO. The printout goes on THAT RO — make sure it's the right vehicle.
  - It reads every Before / Current reading, writes the description with fixed rules (no AI) and adds a
    Customer Concern "Alignment results" with the description in its Finding box and the PDF attached, then shows
    a green "Alignment added to RO …".
  - A posted/locked RO or a printout it can't read -> a red message and nothing is attached. Add that one by hand.
  - Picking the same printout twice is safe: it sees that description is already there and doesn't add it again.

  DESCRIPTION RULES (ALIGN_RULES below)
  - Toe = total toe. "Adjusted" when it moved more than 0.05°; camber when it moved more than 0.2°.
  - Out of spec before and in spec after = "was out of spec at X and was adjusted to Y (spec …)".
  - A single wheel's toe that was out gets a short mention even if the total was fine.
  - Still out after: flagged; caster and rear camber are treated as not adjustable ("may indicate worn or damaged
    suspension components"). Angles with no factory spec ("....." on the printout) are left out.
  - The steering wheel (steer ahead) is never mentioned. Says "client", never "customer".

  UPDATES:
  - 2.4  Keeps its own PDF reader (pdf.js 3.11) apart from Tekmetric's (5.x). Fixes "The API version 5.1.91 does not
         match the Worker version 3.11.174", and stops this script from breaking Tekmetric's own PDF viewer.
  - 2.3  "The PDF could not be opened" now says why (PDF reader didn't load, empty file, or the reader's error) and the version.
  - 2.2  Concern is just "Alignment results" (no date/time); the description goes in the Finding box.
  - 2.1  Goes on the RO that's open on screen. No more VIN lookup (the WinAlign printout has no VIN).
  - 2.0  Runs on the Hunter computer with a "📐 Alignment" button (pick the PDF). No more TV computer helper,
         shared folder or send button.
  - 1.0  First version (TV computer + shared folder; VIN matching only).
*/

(function () {
  'use strict';
  // Our own pdf.js (the two @require lines), grabbed before anything else. Tekmetric loads its own, newer pdf.js (5.x)
  // on RO pages into the same window.pdfjsLib, and either reader breaks if it picks up the other one's worker
  // ("The API version … does not match the Worker version …"). So keep ours here, and take our worker off the page
  // so Tekmetric's PDF viewer never sees it; it's put back only while this script opens a printout.
  const PDFJS = typeof pdfjsLib !== 'undefined' && pdfjsLib && /^3\./.test(String(pdfjsLib.version)) ? pdfjsLib : null;
  const PDFJS_WORKER = typeof pdfjsWorker !== 'undefined' && pdfjsWorker ? pdfjsWorker : null;
  try {
    if (PDFJS_WORKER) {
      if (globalThis.pdfjsWorker === PDFJS_WORKER) delete globalThis.pdfjsWorker;
      if (globalThis['pdfjs-dist/build/pdf.worker'] === PDFJS_WORKER) delete globalThis['pdfjs-dist/build/pdf.worker'];
    }
  } catch {}
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS = ['10130', '12649'];          // Longview (SAR1) + Tyler (SAR2)
  const CONCERN_TITLE = 'Alignment results';
  const ALIGN_RULES = { toeAdjusted: 0.05, camberAdjusted: 0.2, eps: 0.0001 };
  // ======================================

  const QUEUE_KEY = 'sar-align-queue';  // sessionStorage: printouts matched to an RO, waiting to be added (survives opening the RO)
  const MSGS_KEY = 'sar-align-msgs';    // sessionStorage: messages still to show (survive the page change)

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/\s+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  async function until(fn, ms = 10000, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await sleep(step); }
    return null;
  }
  const ss = {
    get: (k, d) => { try { return JSON.parse(sessionStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };

  if (!SHOPS.includes(shopId())) return;

  // ================= MESSAGES =================
  const css = document.createElement('style');
  css.textContent = `
    #jal-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #6a1b9a; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jal-btn .go:disabled { background: #9e9e9e; cursor: wait; }
    #jal-msgs { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 2147483646; display: flex; flex-direction: column; gap: 8px; max-width: 80vw; }
    #jal-msgs > div { font: 600 20px/1.3 Inter, Roboto, Arial, sans-serif; color: #fff; padding: 12px 20px; border-radius: 12px; box-shadow: 0 6px 24px rgba(0,0,0,.35); cursor: pointer; }
    #jal-msgs .ok { background: #2e7d32; } #jal-msgs .alert { background: #c62828; } #jal-msgs .busy { background: #37474f; cursor: default; }
    #jal-msgs small { display: block; font: 400 14px Arial, sans-serif; margin-top: 4px; opacity: .9; }`;
  document.head.appendChild(css);
  function msgBox() {
    let box = document.getElementById('jal-msgs');
    if (!box) { box = document.createElement('div'); box.id = 'jal-msgs'; document.body.appendChild(box); }
    return box;
  }
  function showMsg(m) {
    const el = document.createElement('div');
    el.className = m.kind;
    el.dataset.text = m.text;
    el.innerHTML = (m.kind === 'ok' ? '✔ ' : '⚠ ') + esc(m.text) + (m.kind === 'ok' ? '' : '<small>Nothing was attached — add it by hand. Click to close.</small>');
    el.title = 'Click to close';
    el.addEventListener('click', () => el.remove());
    msgBox().appendChild(el);
    if (m.kind === 'ok') setTimeout(() => el.remove(), 60000);   // green goes away by itself; red stays until clicked
  }
  function say(kind, text) { showMsg({ kind, text }); }   // go() carries the messages over to the next page
  function flushSaved() { const ms = ss.get(MSGS_KEY, []); sessionStorage.removeItem(MSGS_KEY); ms.forEach(showMsg); }
  let busyEl = null;
  function busy(text) {
    if (!text) { if (busyEl) busyEl.remove(); busyEl = null; return; }
    if (!busyEl) { busyEl = document.createElement('div'); busyEl.className = 'busy'; msgBox().prepend(busyEl); }
    busyEl.textContent = '📐 ' + text;
  }

  // ================= READ THE PRINTOUT =================
  async function pdfLines(buf) {
    if (!PDFJS) throw new Error('our PDF reader (pdf.js 3.11) did not load');
    const had = Object.prototype.hasOwnProperty.call(globalThis, 'pdfjsWorker'), prev = globalThis.pdfjsWorker;
    if (PDFJS_WORKER) globalThis.pdfjsWorker = PDFJS_WORKER;      // our worker, only while ours opens the file
    let pdf;
    try { pdf = await PDFJS.getDocument({ data: new Uint8Array(buf) }).promise; }
    finally { if (PDFJS_WORKER) { if (had) globalThis.pdfjsWorker = prev; else delete globalThis.pdfjsWorker; } }
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const tc = await (await pdf.getPage(p)).getTextContent();
      tc.items.forEach((it) => { if (it.str && it.str.trim()) lines.push(it.str); });
    }
    return lines;
  }

  // The printout lists, in "Before Measurements" and again in "Current Measurements", these 14 gauges in this order.
  // Each gauge = its two spec-limit numbers (or "....." when there is no spec) followed by the reading.
  const ALIGN_GAUGES = [
    ['lfCamber', 'left front camber'], ['lfCaster', 'left front caster'], ['lfToe', 'left front toe'],
    ['rfCamber', 'right front camber'], ['rfCaster', 'right front caster'], ['rfToe', 'right front toe'],
    ['fToe', 'front toe'], ['steer', 'steering wheel'],
    ['lrCamber', 'left rear camber'], ['lrToe', 'left rear toe'],
    ['rrCamber', 'right rear camber'], ['rrToe', 'right rear toe'],
    ['rToe', 'rear toe'], ['thrust', 'thrust angle'],
  ];

  function parseAlignmentText(lines) {
    const t = lines.map((s) => String(s).trim()).filter(Boolean);
    const all = t.join('\n');
    const vin = ((all.match(/\b([A-HJ-NPR-Z0-9]{17})\b/) || [])[1] || '').toUpperCase();
    const iTitle = t.findIndex((s) => /ExpressAlign|Alignment$/i.test(s) && !/Measurements/i.test(s));
    const vehicle = iTitle > 0 ? t[iTitle - 1] : '';
    const date = (all.match(/\d{1,2}\/\d{1,2}\/\d{2,4} \d{1,2}:\d{2} [AP]M/) || [])[0] || '';
    const iB = t.findIndex((s) => /^Before Measurements$/i.test(s));
    const iC = t.findIndex((s) => /^Current Measurements$/i.test(s));
    if (iB < 0 || iC < 0) return { ok: false, error: 'it is not a Before / Current measurements printout', vin, vehicle };
    const tokens = (from, to) => {
      const out = [];
      for (const s of t.slice(from, to)) for (const p of s.split(/\s+/)) {
        if (/^-?\d+(\.\d+)?°$/.test(p)) out.push(p.replace('°', ''));
        else if (/^\.{3,}$/.test(p)) out.push(null);
      }
      return out;
    };
    const read = (tok) => {
      if (tok.length < ALIGN_GAUGES.length * 3) return null;
      const g = {};
      ALIGN_GAUGES.forEach(([k], i) => {
        const [a, b, v] = tok.slice(i * 3, i * 3 + 3);
        g[k] = { v: v == null ? null : parseFloat(v), vs: v,
                 spec: a == null || b == null ? null : { min: Math.min(+a, +b), max: Math.max(+a, +b), lo: +a <= +b ? a : b, hi: +a <= +b ? b : a } };
      });
      return g;
    };
    const before = read(tokens(iB + 1, iC)), after = read(tokens(iC + 1, t.length));
    if (!before || !after) return { ok: false, error: 'not every angle could be read (no readings?)', vin, vehicle };
    if (ALIGN_GAUGES.some(([k]) => after[k].v == null)) return { ok: false, error: 'some readings are blank', vin, vehicle };
    return { ok: true, vin, vehicle, date, before, after };
  }

  function describeAlignment(d) {
    const R = ALIGN_RULES, B = d.before, A = d.after, out = [];
    const inSpec = (g) => !g.spec || g.v == null ? null : g.v >= g.spec.min - R.eps && g.v <= g.spec.max + R.eps;
    const deg = (s) => s + '°';
    const decs = (s) => (String(s).split('.')[1] || '').length;
    const specTxt = (sp) => Math.abs(sp.min + sp.max) < 0.001
      ? `spec ${(0).toFixed(decs(sp.hi))}° ±${sp.hi}°`        // even around zero: "spec 0.00° ±0.25°"
      : `spec ${deg(sp.lo)} to ${deg(sp.hi)}`;               // otherwise: "spec -1.2° to 0.3°"
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const moved = (k) => Math.round(Math.abs(A[k].v - B[k].v) * 1000) / 1000;   // rounded so 0.2 is not 0.2000001
    const stillOut = [];

    function toe(k, wheels, label) {
      const b = B[k], a = A[k];
      if (!a.spec) return '';
      const wasOut = inSpec(b) === false;
      const wheelFixed = wheels.filter((w) => inSpec(B[w]) === false && inSpec(A[w]) !== false);
      if (inSpec(a) === false) { stillOut.push(k); return ''; }
      let s;
      if (wasOut) s = `${cap(label)} was out of spec at ${deg(b.vs)} and was adjusted to ${deg(a.vs)} (${specTxt(a.spec)})`;
      else if (moved(k) > R.toeAdjusted || wheelFixed.length) s = `${cap(label)} was adjusted to ${deg(a.vs)} (${specTxt(a.spec)})`;
      else s = `${cap(label)} was within spec at ${deg(a.vs)} (${specTxt(a.spec)})`;
      if (!wasOut && wheelFixed.length) s += `; the ${wheelFixed.map((w) => ALIGN_GAUGES.find((x) => x[0] === w)[1].replace(/ toe$/, '')).join(' and ')} toe had been out of spec`;
      return s + '.';
    }
    const f = toe('fToe', ['lfToe', 'rfToe'], 'front toe');
    if (f) out.push(f);
    for (const [k, name] of [['lfCamber', 'left front camber'], ['rfCamber', 'right front camber']]) {
      const b = B[k], a = A[k];
      if (inSpec(a) === false) { stillOut.push(k); continue; }
      if (inSpec(b) === false) out.push(`${cap(name)} was out of spec at ${deg(b.vs)} and was adjusted to ${deg(a.vs)} (${specTxt(a.spec)}).`);
      else if (moved(k) > R.camberAdjusted) out.push(`${cap(name)} was adjusted to ${deg(a.vs)}${a.spec ? ` (${specTxt(a.spec)})` : ''}.`);
    }
    const r = toe('rToe', ['lrToe', 'rrToe'], 'rear toe');
    if (r) out.push(r);

    const NON_ADJ = ['lfCaster', 'rfCaster', 'lrCamber', 'rrCamber'];
    for (const k of NON_ADJ) if (inSpec(A[k]) === false) stillOut.push(k);
    if (inSpec(A.thrust) === false) stillOut.push('thrust');
    if (inSpec(A.lfToe) === false && !stillOut.includes('fToe')) stillOut.push('lfToe');
    if (inSpec(A.rfToe) === false && !stillOut.includes('fToe')) stillOut.push('rfToe');
    if (inSpec(A.lrToe) === false && !stillOut.includes('rToe')) stillOut.push('lrToe');
    if (inSpec(A.rrToe) === false && !stillOut.includes('rToe')) stillOut.push('rrToe');
    for (const k of stillOut) {
      const a = A[k], name = ALIGN_GAUGES.find((x) => x[0] === k)[1];
      const base = `${cap(name)} measures ${deg(a.vs)} (${specTxt(a.spec)})`;
      if (NON_ADJ.includes(k)) out.push(`${base} and is not adjustable on this vehicle; this may indicate worn or damaged suspension components.`);
      else if (k === 'thrust') out.push(`${base}; this may indicate worn, bent or shifted rear suspension parts.`);
      else out.push(`${base} and could not be brought fully into spec; this may indicate worn or damaged suspension or steering components.`);
    }
    const anyOutBefore = ALIGN_GAUGES.some(([k]) => k !== 'steer' && inSpec(B[k]) === false);   // steering wheel is never mentioned
    const close = stillOut.length ? 'All other angles are within factory specifications.'
                : anyOutBefore ? 'All angles are now within factory specifications.' : 'All angles are within factory specifications.';
    return ['Alignment completed.', ...out, close].join(' ');
  }

  // ================= FIND THE RO (view only) =================
  // The printout goes on the RO that is open on screen (no VIN lookup — WinAlign's printout has no VIN).
  // RO number + vehicle come from the page title: "RO #42568: Client's 2015 GMC Acadia SLT - Estimate".
  function roHere() {
    const id = (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1];
    if (!id) return null;
    const m = document.title.match(/RO #(\d+):.*?'s\s+((?:19|20)\d\d\s+.*?)\s+-\s+\w[\w-]*\s*$/) || document.title.match(/RO #(\d+)/) || [];
    return { roId: id, roNumber: m[1] || id, vehicle: m[2] || '' };
  }

  // ---------- add a Customer Concern on the RO's Estimate (same steps as BG LPP / Oil Sticker) ----------
  async function addConcern({ concern, finding = '', files = [], dupKey }) {
    const setVal = (el, val) => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const tabs = [...document.querySelectorAll('[role=tab]')];
    const est = tabs.find((t) => T(t).split(' ')[0] === 'Estimate');
    if (est && est.getAttribute('aria-selected') !== 'true') est.click();
    const vi = await until(() => document.querySelector('[data-testid="vehicle-issues-tab"]'), 15000);
    if (vi && !document.querySelector('[data-testid="add-customer-concern"]')) vi.click();
    const add = await until(() => document.querySelector('[data-testid="add-customer-concern"]'), 10000);
    if (!add) return { ok: false, msg: "couldn't add a Customer Concern (is the RO posted / locked?)" };
    if (dupKey) {
      let sec = add; for (let i = 0; i < 6 && sec && !/Customer Concerns/.test(T(sec)); i++) sec = sec.parentElement;
      if (sec && T(sec).toLowerCase().includes(dupKey.toLowerCase())) return { ok: true, msg: 'already on the RO', existed: true };
    }
    add.click();
    const dlg = await until(() => [...document.querySelectorAll('[role=dialog]')].find((x) => x.querySelector('textarea[name=concern]')), 10000);
    if (!dlg) return { ok: false, msg: "the Customer Concern box didn't open" };
    const fb = dlg.querySelector('textarea[name=techComment]');      // the concern box's Finding
    setVal(dlg.querySelector('textarea[name=concern]'), fb || !finding ? concern : `${concern}\n${finding}`);   // no Finding box: keep it in the concern
    if (fb && finding) setVal(fb, finding);
    if (files.length) {
      const inp = dlg.querySelector('input[type=file]');
      if (!inp) return { ok: false, msg: 'no place to attach the PDF in the concern box' };
      const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f));
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      await until(() => dlg.querySelectorAll('.h-20.w-20').length >= files.length, 20000);   // each attached file shows as a tile
      await sleep(1500);
    }
    const save = [...dlg.querySelectorAll('button')].find((b) => T(b) === 'Save');
    await until(() => save && !save.disabled, 30000);   // waits for the upload to finish
    if (!save || save.disabled) return { ok: false, msg: 'Save never became clickable — the concern box is still open' };
    save.click();
    const closed = await until(() => !dlg.isConnected || !dlg.offsetParent, 30000);
    return closed ? { ok: true, msg: 'added' } : { ok: false, msg: 'the concern box is still open — check it and click Save' };
  }


  // ================= THE WORK =================
  const roUrl = (id) => `/admin/shop/${shopId()}/repair-orders/${id}`;
  const onRo = (id) => new RegExp(`/repair-orders/${id}(/|$)`).test(location.pathname);
  const short = (v) => String(v || '').split(' ').slice(0, 3).join(' ');   // "2009 Subaru Forester"
  const toB64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  // open another page, keeping the messages that are on screen
  function go(url) {
    const keep = [...msgBox().children].filter((e) => !e.classList.contains('busy'))
      .map((e) => ({ kind: e.classList.contains('ok') ? 'ok' : 'alert', text: e.dataset.text }));
    ss.set(MSGS_KEY, keep);
    location.href = url;
  }

  // Say why a PDF couldn't be read, so the red bar tells us what to fix on that computer
  function whyNotOpened(e, buf) {
    const ver = typeof GM_info !== 'undefined' && GM_info && GM_info.script ? ` [${GM_info.script.name.replace(/^Tekmetric - /, '')} ${GM_info.script.version}]` : '';
    if (!buf || !buf.byteLength) return `the PDF file is empty (0 bytes) — WinAlign may still be saving it. Wait a few seconds and pick it again${ver}`;
    if (!PDFJS) return `the PDF reader didn't load on this computer (Tampermonkey couldn't download it from cdn.jsdelivr.net). Reload the page and try again; if it keeps happening, this computer can't reach cdn.jsdelivr.net${ver}`;
    return `the PDF could not be opened (${(e && (e.name || 'Error')) || 'Error'}: ${(e && e.message) || e}) — Chrome ${(navigator.userAgent.match(/Chrome\/(\d+)/) || [])[1] || '?'}${ver}`;
  }

  // 1) read each picked PDF (nothing is changed yet); they all go on the RO that's open now
  async function pickFiles(files) {
    const here = roHere();
    if (!here) { say('alert', 'Open the RO for this vehicle first, then click 📐 Alignment.'); return; }
    btn.disabled = true;
    const jobs = [];
    try {
      for (const f of files) {
        if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { say('alert', `${f.name} is not a PDF.`); continue; }
        busy(`reading ${f.name}…`);
        const buf = await f.arrayBuffer();
        let d;
        try { d = parseAlignmentText(await pdfLines(buf.slice(0))); } catch (e) { console.error('[Alignment] PDF read failed', e); d = { ok: false, error: whyNotOpened(e, buf) }; }
        if (!d.ok) { say('alert', `${f.name}: ${d.error}.`); continue; }
        const finding = describeAlignment(d);
        jobs.push({ name: f.name, b64: toB64(buf), concern: CONCERN_TITLE, finding, dupKey: finding, roId: here.roId, roNumber: here.roNumber, vehicle: here.vehicle, tries: 0 });
      }
    } finally { busy(''); btn.disabled = false; }
    if (!jobs.length) return;
    if (!ss.set(QUEUE_KEY, [...ss.get(QUEUE_KEY, []), ...jobs])) { say('alert', 'Too many printouts at once — pick 3 or fewer and try again.'); return; }
    run();
  }

  // 2) open each RO and add the concern, one printout at a time
  let running = false;
  async function run() {
    if (running) return;
    const q = ss.get(QUEUE_KEY, []);
    if (!q.length) return;
    const job = q[0];
    if (!onRo(job.roId)) { busy(`opening RO ${job.roNumber}…`); go(roUrl(job.roId)); return; }
    running = true; btn.disabled = true;
    job.tries = (job.tries || 0) + 1;
    ss.set(QUEUE_KEY, q);
    const next = (kind, text) => { q.shift(); ss.set(QUEUE_KEY, q); say(kind, text); };
    try {
      if (job.tries > 2) next('alert', `Alignment for RO ${job.roNumber} (${short(job.vehicle)}) could not be added after 2 tries.`);
      else {
        busy(`adding the alignment to RO ${job.roNumber}… don't click anything`);
        await until(() => document.querySelector('[role=tab]'), 30000);
        await sleep(1500);
        const res = await addConcern({ concern: job.concern, finding: job.finding, dupKey: job.dupKey, files: [new File([fromB64(job.b64)], job.name, { type: 'application/pdf' })] });
        busy('');
        if (res.ok) next('ok', `Alignment ${res.existed ? 'was already on' : 'added to'} RO ${job.roNumber}${job.vehicle ? ' – ' + short(job.vehicle) : ''}`);
        else if (/still open/.test(res.msg)) {   // don't leave the page with a half-filled box: stop here
          const left = q.length - 1;
          sessionStorage.removeItem(QUEUE_KEY);
          say('alert', `RO ${job.roNumber}: ${res.msg}.${left ? ` The other ${left} printout(s) were not added — pick them again after.` : ''}`);
          return;
        } else next('alert', `Alignment for RO ${job.roNumber} (${short(job.vehicle)}): ${res.msg}.`);
      }
    } finally { busy(''); running = false; btn.disabled = false; }
    if (q.length) { await sleep(2000); run(); }
  }

  // ---------- the button ----------
  const wrap = document.createElement('div');
  wrap.id = 'jal-btn';
  wrap.innerHTML = '<button class="go" title="Pick the WinAlign printout (PDF) to add to this RO">📐 Alignment</button>'
    + '<input type="file" accept="application/pdf,.pdf" multiple style="display:none">';
  const btn = wrap.querySelector('.go'), input = wrap.querySelector('input');
  btn.onclick = () => { input.value = ''; input.click(); };
  input.onchange = () => { const fs = [...input.files]; if (fs.length) pickFiles(fs); };
  sarDock(wrap, 7);   // dock order: last
  // only on an RO page (the printout goes on the RO that's open)
  const showBtn = () => { wrap.style.display = roHere() ? '' : 'none'; };
  showBtn(); setInterval(showBtn, 800);

  flushSaved();
  if (ss.get(QUEUE_KEY, []).length) setTimeout(run, 1500);

  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  Advisor Nudges  —  from tekmetric-advisor-nudges.user.js v2.3 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('nudges', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW IT DECIDES
  - Estimates column (nothing approved yet): estimate chip says "Sent" or "Viewed"
      -> waiting on the client. Stops when approved (card moves to WIP) or declined.
  - Work-In-Progress (diag approved, repair proposal sent): RO label is "Waiting on Customer"
      -> waiting on the client. Stops when the advisor changes the label.
  - Timing uses Tekmetric's own "Sent X ago" / "Viewed X ago" time when the card shows it.
    If there's no Sent/Viewed time, it times how long the label has been on (this computer).
*/

(function () {
  'use strict';
  if (window.top !== window) return; // skip hidden report frames used by TV mode

  // ================= SETTINGS (minutes) =================
  const SENT_NOT_VIEWED_MIN  = 60;  // sent, client hasn't opened it yet
  const VIEWED_NO_ANSWER_MIN = 30;  // client opened it, no approve/decline yet
  const LABEL_ONLY_MIN       = 60;  // "Waiting on Customer" with no Sent/Viewed time on the card
  const WAITING_LABEL_TEXT   = 'Waiting on Customer';
  // =====================================================

  const STORE_KEY = 'jms-ro-label-timer';
  const CHECK_EVERY_MS = 15000;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes jmsFlash { 0%,100% { opacity: 1; } 50% { opacity: .15; } }
    .jms-flash { animation: jmsFlash 1s ease-in-out infinite !important;
                 box-shadow: 0 0 0 2px #e00 !important; }
  `;
  document.head.appendChild(style);

  const load = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } };
  const save = (d) => { try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch {} };
  const fmt = (min) => { const h = Math.floor(min / 60); return h ? `${h}h ${Math.round(min % 60)}m` : `${Math.round(min)}m`; };

  // "Sent 2h ago" / "Viewed 26m ago" / "Viewed 1d ago" -> minutes
  function minutesAgo(text) {
    if (/just now/i.test(text)) return 0;
    const m = text.match(/(\d+)\s*(s|m|h|d|w|M|y)\s*ago/);
    if (!m) return null;
    const n = +m[1];
    return { s: n / 60, m: n, h: n * 60, d: n * 1440, w: n * 10080, M: n * 43200, y: n * 525600 }[m[2]];
  }

  function flash(el, on, tip) {
    if (!el) return;
    el.classList.toggle('jms-flash', on);
    if (on && tip) el.title = tip;
    else if (!on && el.title && el.title.startsWith('⚠')) el.title = '';
  }

  function scan() {
    const timers = load();
    const now = Date.now();
    const seen = new Set();

    document.querySelectorAll('div[data-testid^="ro-card-"]').forEach((card) => {
      const m = card.getAttribute('data-testid').match(/^ro-card-(\d+)-([A-Z]+)$/);
      if (!m) return;
      const [, roId, column] = m;
      const labelBtn = card.querySelector('[data-testid="repair-order-label"]');
      const chip = card.querySelector('[data-testid="ro-card-auth-options"]');
      const label = labelBtn ? labelBtn.textContent.trim().toLowerCase() : '';
      const chipText = chip ? chip.innerText.replace(/\s+/g, ' ').trim() : '';
      const sent = /^Sent\b/i.test(chipText);
      const viewed = /^Viewed\b/i.test(chipText);
      const declined = /declin/i.test(card.innerText);
      const hasLabel = label === WAITING_LABEL_TEXT.toLowerCase();

      // Is this RO waiting on the client?
      const waiting = !declined && (
        (column === 'ESTIMATE' && (sent || viewed)) ||
        (column !== 'ESTIMATE' && hasLabel)
      );

      if (!waiting) {
        delete timers[roId];
        flash(chip, false); flash(labelBtn, false);
        return;
      }
      seen.add(roId);

      let mins, limit, tip;
      const chipMins = (sent || viewed) ? minutesAgo(chipText) : null;

      if (chipMins != null) {
        mins = chipMins;
        limit = viewed ? VIEWED_NO_ANSWER_MIN : SENT_NOT_VIEWED_MIN;
        tip = viewed
          ? `⚠ Client viewed the estimate ${fmt(mins)} ago and hasn't answered - give them a call`
          : `⚠ Estimate sent ${fmt(mins)} ago and not opened yet - give them a call`;
      } else {
        if (!timers[roId]) timers[roId] = now;
        mins = (now - timers[roId]) / 60000;
        limit = LABEL_ONLY_MIN;
        tip = `⚠ ${WAITING_LABEL_TEXT} for ${fmt(mins)} (timed on this computer) - follow up`;
      }

      const on = mins >= limit;
      flash(chip, on && !!chip && (sent || viewed), tip);
      flash(labelBtn, on && hasLabel, tip);
      // Estimates-column card with no label set: flash the chip only (handled above)
    });

    for (const id in timers) if (!seen.has(id) && now - timers[id] > 7 * 86400000) delete timers[id];
    save(timers);
  }

  let pending = null;
  new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; scan(); }, 500);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  setInterval(scan, CHECK_EVERY_MS);
  scan();
})();
});

// #############################################################################################
// ##  Tech Board Hours  —  from tekmetric-tech-board-hours.user.js v1.3 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('techhours', function () {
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
});

// #############################################################################################
// ##  Inspection Helper  —  from tekmetric-inspection-helper.user.js v2.21 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('inspection', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW IT WORKS
  - Open an RO and go to the Inspections tab. Two buttons appear in the "⠿ Tools" box (bottom-left):
      🔎 History Checkover   📏 Measurements
    Drag the box by "⠿ Tools" (remembered); double-click it to put it back; – / + minimizes it.
  - History Checkover (takes ~15 seconds — please don't click around while it runs):
      1. reads the Carfax report (sidebar: Vehicle History Report > View),
      2. reads the shop's own Job History for this vehicle (Estimate tab),
      3. reads Tekmetric's Maintenance schedule for this vehicle (Estimate tab > Maintenance),
      4. comes back to Inspections and shows a draft finding for each item.
    Nothing is written until you tick the drafts you want and click "Add to inspection".
    Items that already have a tech finding are NOT ticked by default; if you add one, the draft is
    added BELOW the tech's own words (their visual finding is kept), and their rating is left alone.
  - Open recalls from Carfax are listed in the History Checkover panel; ticked ones are added as Technician Concerns.
  - Measurements: type tire tread (32nds), brake pads (front/rear, mm) and spark plug gap. It shows the rating and
    wording, then "Add to inspection" fills Tires / Front Brakes / Rear Brakes / Spark Plugs.
  - Tekmetric auto-saves inspection edits, just like typing them yourself. Read the drafts before adding.

  The wording rules are in the WRITE-UPS section below. Cutoffs are in SETTINGS.

  v2.21 changes
  - Photo check: clicking "Mark Complete" on an inspection with a yellow or red line that has no picture is stopped,
    and a big flashing banner names each line. Add the pictures (the banner goes away by itself), or close the banner
    with ✕ and click "Mark Complete" again to complete it anyway. Green and N/A lines don't need a picture.

  v2.20 changes
  - Code comment only: the example RO title uses a made-up client name.

  v2.19 changes
  - A drain and fill is still a BG service: differential / transfer case "Drain and fill" and the over-150,000-mile
    transmission drain-and-fill now say "BG drain and fill". (Brake fluid on DOT 3 vehicles still leaves BG out.)
  - Lines with several bullets (Under-Hood Fluids, Driveline Fluids, Engine Air Filter + crankcase breather) list the
    items being recommended first and the ones that are "not due until …" after.

  v2.18 changes
  - Measurements: new "Tire size" box under the tire tread. It writes "Tire size: 225/65R17." on the Tires line, so the
    advisor's 🛞 Tires button already has the size (on any computer). Typing just the size keeps the tread write-up.

  v2.17 changes
  - Differentials: separate "Front differential" and "Rear differential" rows (BG service / Drain and fill) in the
    History Checkover panel, plus a "Transfer case" row on 4WD/AWD. Each is picked on its own, e.g. a BG service up
    front and a drain and fill in the rear. Leave them all blank for the standard wording. On 4WD/AWD a blank row
    keeps the BG service for that part; on two-wheel drive only the ticked differential is named.

  v2.15 changes
  - BG Lifetime Protection engine service: every 5,000 miles (7,500 diesel), to match the BG LPP delivery sheet (was 10,000).
  - Measurements: running it again replaces the earlier measurement write-up on a line instead of adding a second copy.
  - Two-word makes (Land Rover, Alfa Romeo, Aston Martin, Rolls-Royce) are read correctly from the RO title.

  v2.5 changes
  - Differentials / transfer case: never recommended more often than every 30,000 miles (DIFF_MIN_MI). A shorter
    factory interval (e.g. Toyota's 15,000-mile severe schedule) is raised to 30,000; a longer one is kept.

  v2.4 changes
  - BG fuel and air induction service is drafted for every vehicle by mileage (every 15,000 miles, set FUEL_IND_MI),
    not just vehicles on the Lifetime BG Protection Plan. Plan vehicles still get the coverage sentence added.

  v2.3 changes
  - Recalls: reads the open safety recalls on the Carfax report and drafts each one as a Technician Concern
    (yellow, "May Require Attention Soon") telling the client to schedule it at the dealer at no cost.
    Recalls Carfax shows as repaired are skipped, and a recall already on the RO isn't added twice.
    Carfax doesn't list every recall — for a full VIN check use the dealer or nhtsa.gov/recalls.

  v2.2 changes
  - Hybrids: drafts the hybrid battery intake/cooling filter on the "High Voltage Battery Compartment Air Filter" line
    whenever the vehicle's maintenance schedule (or its history) lists that filter.
  - No more doubled findings: if a line already holds an earlier History Checkover draft, re-running replaces it
    instead of adding a second copy below it. A tech's own finding is still kept, and the draft goes below it.

  v2.1 changes
  - Oil: time interval is 12 months (was 6). Never recommends an oil change by time until a year has passed.
  - Transmission: shop standard of every 30,000 miles is used even when the factory schedule allows longer
    (the note says what the factory allows, then "we recommend every 30,000"). Set TRANS_MAX_MI to change it.
  - Transmission note goes on the Driveline Fluids line (most transmissions have no dipstick). Set TRANS_ON_DRIVELINE = false to put it back on Under-Hood.
  - 4WD / AWD: the differential note covers the front and rear differentials and the transfer case, not just "the differential".
  - Fixed: Tires and Battery drafts could match the "TIRES" / "BATTERY" section headers instead of the real inspection line,
    so the tire rotation draft could fail to write. Lines are now matched by exact name first.
  - Wording: "We don't have a record of …" (not "there's no record"), and "Unless it has been serviced since then" (not "elsewhere").
  - Under-Hood and Driveline bullets are labeled, e.g. "• Coolant: …".
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  const TIRE_RED_32      = 2;     // tread at or below this (32nds) = replace (red)
  const TIRE_YELLOW_32   = 3;     // at or below this = yellow, still recommend replacement
  const TIRE_SOON_32     = 4;     // at or below this = yellow, getting low — plan to replace soon
  const PAD_RED_MM       = 2;     // pads at or below this (mm) = replace now (red)
  const PAD_YELLOW_MM    = 3;     // at or below this = yellow, still recommend replacement
  const PLUG_GAP_WORN_IN = 0.008; // gap this much (inches) over spec = worn, recommend plugs
  const DUE_WINDOW_MI    = 1000;  // "due" if within this many miles of the interval
  const TRANS_NO_FLUSH_MI = 150000; // over this with no trans service on record = drain-and-fill, never a flush
  const HOSE_YEARS = 10, HOSE_MILES = 100000;   // radiator hoses
  const BELT_MILES = 90000, BELT_MILES_MAX = 100000;   // drive (serpentine/accessory) belts: recommend at 90k, cite 90k–100k
  // Makes that use DOT4 brake fluid (gets the BG DOT4 brake flush). Everything else: plain brake fluid flush, no BG.
  const DOT4_MAKES = /audi|bmw|mercedes|volkswagen|\bvw\b|volvo|porsche|mini|jaguar|land rover|range rover|saab|fiat|alfa|maserati/i;
  // Oil changes: never stretch past these, even if the factory schedule allows longer
  const OIL_MAX_MI = 5000;
  const OIL_MAX_MO = 12;          // don't recommend an oil change by time until a year has passed
  // Transmission fluid: shop standard. Used even when the factory schedule allows longer.
  const TRANS_MAX_MI = 30000;
  // Differentials / transfer case: shortest interval we'll recommend. Shorter factory intervals are raised to this.
  const DIFF_MIN_MI = 30000;
  // BG fuel and air induction service (upper induction): recommended every this many miles
  const FUEL_IND_MI = 15000;
  const TRANS_ON_DRIVELINE = true; // put the transmission note on "Driveline Fluids" (false = "Under-Hood Fluids")
  // Fallback intervals when Tekmetric's schedule doesn't list the service (miles / months)
  const DEFAULTS = {
    oil:        { mi: 5000,   mo: 12 },
    rotation:   { mi: 6000 },
    engineAir:  { mi: 30000 },
    cabinAir:   { mi: 15000,  mo: 12 },
    trans:      { mi: 30000 },
    coolant:    { mi: 100000, mo: 60 },
    brakeFluid: { mi: 30000,  mo: 36 },
    plugs:      { mi: 100000 },
    fuelInd:    { mi: FUEL_IND_MI },
    diff:       { mi: DIFF_MIN_MI },
    fuelFilter: { mi: 15000 },          // used for diesels when the schedule doesn't list it
  };
  // Lifetime BG Protection Plan — BG's required service intervals (bgprod.com/lpp). Edit if BG changes them.
  //   job = how the shop's BG job reads in Job History (it must also contain "BG")
  const BG_LPP = {
    engine:  { label: 'Engine',            key: 'oil',        mi: 5000,  dieselMi: 7500, svc: 'BG engine service',             job: /oil|engine|moa|epr|lof/i },
    fuel:    { label: 'Fuel / induction',  key: 'fuelInd',    mi: 15000,                 svc: 'BG fuel and air induction service', job: /induction|fuel (system|injection)|throttle|platinum/i },
    trans:   { label: 'Transmission/CVT',  key: 'trans',      mi: 30000,                 svc: 'BG transmission service',       job: /trans|cvt|atf/i },
    cooling: { label: 'Cooling system',    key: 'coolant',    mi: 30000,                 svc: 'BG cooling system service',     job: /cool|antifreeze|radiator/i },
    brake:   { label: 'Brakes',            key: 'brakeFluid', mi: 30000,                 svc: 'BG brake service',              job: /brake fluid|brake flush|brake service/i },
    steer:   { label: 'Power steering',    key: 'psFluid',    mi: 30000,                 svc: 'BG power steering service',     job: /power steering/i },
    drive:   { label: 'Driveline',         key: 'diff',       mi: 30000,                 svc: 'BG driveline service',          job: /diff|axle|transfer case|driveline|drive line/i },
  };
  // Plan level is set by the mileage at the FIRST BG service for that system (bgprod.com/lpp):
  // 75,000 is the cutoff for every system. The only way in up to 125,000 is a BG Dynamic Engine Restoration
  // at the first service (gas engines only, Plan 2, engine & fuel coverage only).
  const LPP_PLAN1_MAX = 50000, LPP_PLAN2_MAX = 75000, LPP_DER_MAX = 125000, LPP_MAX_AGE_YRS = 20;
  const DER_JOB = /dynamic engine restoration|engine restoration|\bDER\b/i;
  // ============================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const num = (t) => parseFloat(String(t || '').replace(/[^\d.]/g, '')) || 0;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const onInspection = () => /\/repair-orders\/\d+\/inspection/.test(location.pathname);
  async function waitFor(fn, ms = 10000, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await sleep(step); }
    return null;
  }
  function parseDate(s) {           // "03/16/2026" or "12/30/25"
    const m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (!m) return null;
    let y = +m[3]; if (y < 100) y += 2000;
    return new Date(y, +m[1] - 1, +m[2]);
  }
  const fmtDate = (d) => d ? `${d.getMonth() + 1}/${d.getFullYear()}` : '';
  const monthsSince = (d) => d ? (Date.now() - d.getTime()) / (30.44 * 86400000) : null;

  // ================= READ THE RO =================
  function sidebarValue(label) {    // sidebar pairs like "Drivetrain" → "4WD"
    const lab = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && T(e) === label);
    if (!lab) return '';
    for (let box = lab.parentElement, i = 0; box && i < 3; box = box.parentElement, i++) {
      const rest = T(box).replace(label, '').trim();
      if (rest && rest.length < 40) return rest.split('\n')[0].trim();
    }
    return '';
  }
  function vehicleInfo() {
    const title = document.title;     // "RO #12345: Jane Sample's 2012 Toyota Camry LE - Estimate"
    const m = title.match(/RO #(\d+):\s*(.*?)'s\s+((?:19|20)\d\d)\s+((?:Land Rover|Alfa Romeo|Aston Martin|Rolls[- ]Royce|Mercedes[- ]Benz)\b|\S+)\s+(.*?)\s+-\s+\w/i);
    const engine = T([...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /\d\.\dL \d+Cyl/.test(e.textContent)));
    const odoBtn = [...document.querySelectorAll('main button')].find((b) => /In:/.test(T(b)));
    const odo = odoBtn ? num((T(odoBtn).match(/In:\s*([\d,]+)/) || [])[1]) : 0;
    const drivetrain = sidebarValue('Drivetrain');
    return m ? { ro: m[1], client: m[2], year: +m[3], make: m[4], model: m[5], engine, odo, drivetrain } : { year: 0, make: '', model: '', engine, odo, drivetrain };
  }
  // 'fourwd' (front + rear diffs + transfer case), 'awd' (diffs + transfer case/PTU), or 'two' (one drive axle)
  function driveType(v) {
    const d = (v.drivetrain || '') + ' ' + (v.model || '');
    if (/\b4WD\b|4x4|four.?wheel/i.test(d)) return 'fourwd';
    if (/\bAWD\b|all.?wheel|xdrive|4motion|quattro|4matic/i.test(d)) return 'awd';
    return 'two';
  }
  function clickTab(name) {
    const tab = [...document.querySelectorAll('[role=tab]')].find((t) => T(t).split('\n')[0] === name);
    if (tab) tab.click();
    return !!tab;
  }
  function closeDialog(dlg) {
    if (!dlg) return;
    const x = dlg.querySelector('[data-testid="close-dialog"]') || (dlg.querySelector('[data-testid="CloseIcon"]') || {}).parentElement ||
      [...dlg.querySelectorAll('button')].find((b) => !T(b) && b.getBoundingClientRect().top < dlg.getBoundingClientRect().top + 90);
    if (x) x.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }

  async function readCarfax() {
    const label = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && T(e) === 'Vehicle History Report');
    if (!label) return { ok: false, rows: [], all: [] };
    const view = [...label.parentElement.parentElement.querySelectorAll('*')].find((e) => e.children.length === 0 && T(e) === 'View');
    if (!view) return { ok: false, rows: [], all: [] };
    view.click();
    const dlg = await waitFor(() => [...document.querySelectorAll('[role=dialog]')].find((d) => /Vehicle History Report/i.test(T(d)) && d.querySelector('tr td')), 12000);
    if (!dlg) return { ok: false, rows: [], all: [] };
    await sleep(600);
    const all = [...dlg.querySelectorAll('tr')].slice(1).map((tr) => {
      const c = [...tr.children].map((td) => (td.innerText || '').trim());
      return { date: parseDate(c[0]), miles: num(c[1]), text: (c[2] || '').replace(/\n+/g, ' | ') };
    });
    const rows = all.filter((r) => r.date || r.miles);
    closeDialog(dlg);
    await waitFor(() => !document.querySelector('[role=dialog]'), 3000);
    return { ok: true, rows, all };
  }

  async function readJobHistory() {
    const tab = await waitFor(() => [...document.querySelectorAll('main [role=tab], main button')].find((b) => /^Job History/.test(T(b))), 10000);
    if (!tab) return [];
    tab.click();
    const tbl = await waitFor(() => [...document.querySelectorAll('main table')].find((t) => /Date Posted/.test(T(t))), 8000);
    if (!tbl) return [];
    await sleep(1200);
    const jobs = [];
    for (let page = 0; page < 15; page++) {
      const table = [...document.querySelectorAll('main table')].find((t) => /Date Posted/.test(T(t)));
      if (!table) break;
      const head = [...table.querySelectorAll('tr')[0].children].map((c) => T(c).toLowerCase());
      const ix = (k) => head.findIndex((h) => h.startsWith(k));
      const iD = ix('date'), iO = ix('odom'), iJ = ix('job'), iC = ix('category'), iS = ix('status');
      [...table.querySelectorAll('tr')].slice(1).forEach((tr) => {
        const c = [...tr.children].map(T);
        if (c.length < 4) return;
        jobs.push({ date: parseDate(c[iD]), miles: num(c[iO]), text: c[iJ] || '', cat: c[iC] || '', status: c[iS] || '' });
      });
      let box = table; for (let i = 0; i < 6 && box && !/\d+\s*[-–]\s*\d+ of \d+/.test(T(box)); i++) box = box.parentElement;
      const m = box && T(box).match(/(\d+)\s*[-–]\s*(\d+) of (\d+)/);
      if (!m || +m[2] >= +m[3]) break;
      const btns = [...box.querySelectorAll('button')];
      const next = btns[btns.length - 1];
      if (!next || next.disabled) break;
      const before = T(table).slice(0, 200);
      next.click();
      await waitFor(() => { const t2 = [...document.querySelectorAll('main table')].find((t) => /Date Posted/.test(T(t))); return t2 && T(t2).slice(0, 200) !== before; }, 5000);
      await sleep(300);
    }
    return jobs;
  }

  async function readSchedule() {
    const btn = [...document.querySelectorAll('main button')].find((b) => T(b) === 'Maintenance');
    if (!btn) return [];
    btn.click();
    const dlg = await waitFor(() => [...document.querySelectorAll('[role=dialog]')].find((d) => /Maintenance Schedule/.test(T(d))), 10000);
    if (!dlg) return [];
    const tb = [...dlg.querySelectorAll('button,[role=tab]')].find((b) => /^TEKMETRIC$/i.test(T(b)));
    if (tb) tb.click();
    const tbl = await waitFor(() => [...dlg.querySelectorAll('table')].find((t) => /(Every|1st)\s[\d,]+ miles/.test(T(t))), 10000);
    const out = [], seen = new Set();
    // Read whatever intervals are open right now. Each heading toggles open/closed and some start open,
    // so we read after every click and keep everything seen along the way.
    const collect = () => {
      let cur = '';
      for (const tr of tbl.querySelectorAll('tr')) {
        const c = [...tr.children].map(T);
        if (/^(Every|1st|At)[^|]*(miles|months)( \(Severe\))?$/i.test(c[0]) && c.length <= 2) { cur = c[0]; continue; }
        if (c.length >= 3 && /^(R&R|Replace|Drain|Flush|Rotate|Adjust|Clean)/i.test(c[1] || '') && cur) {
          const k = cur + '|' + c[0];
          if (!seen.has(k)) { seen.add(k); out.push({ interval: cur, service: c[0] }); }
        }
      }
    };
    if (tbl) {
      collect();
      const heads = () => [...dlg.querySelectorAll('*')].filter((e) => e.children.length === 0 && /^(Every|1st|At)\s[\d,]+\s(miles|months)( \(Severe\))?$/i.test(T(e)));
      const names = heads().map(T);
      for (let pass = 0; pass < 2; pass++) {          // two passes: anything closed by the first click opens on the second
        for (const name of names) {
          const h = heads().find((e) => T(e) === name);
          if (!h) continue;
          h.click(); await sleep(450); collect();
        }
      }
    }
    closeDialog(dlg);
    await waitFor(() => !document.querySelector('[role=dialog]'), 3000);
    return out;
  }

  // ================= SERVICES =================
  // carfax/job = what counts as "done" in Carfax wording / shop job names; sched = matching line in Tekmetric's schedule
  // verb = how the history line reads: "the engine air filter was last replaced" / "the oil change was last done"
  const VERB = { engineAir: 'replaced', cabinAir: 'replaced', fuelFilter: 'replaced', plugs: 'replaced', timing: 'replaced', hoses: 'replaced', ccv: 'replaced', belts: 'replaced', hvFilter: 'cleaned' };
  const SERVICES = {
    oil:        { name: 'oil change', carfax: /oil and filter changed|oil changed/i, job: /\boil\b.*(change|service)|\blof\b|oil & filter|oil and filter/i, sched: /engine oil/i },
    rotation:   { name: 'tire rotation', carfax: /tires? rotated/i, job: /rotat/i, sched: /rotate tire/i },
    engineAir:  { name: 'engine air filter', carfax: /(?<!cabin )air filter replaced|engine air filter/i, job: /engine air filter|^air filter/i, sched: /engine air filter/i },
    cabinAir:   { name: 'cabin air filter', carfax: /cabin air filter[^|]*replaced/i, job: /cabin/i, sched: /cabin air filter/i },
    fuelFilter: { name: 'fuel filter', carfax: /fuel filter[^|]*replaced/i, job: /fuel filter/i, sched: /fuel filter/i },
    trans:      { name: 'transmission fluid service', carfax: /transmission[^|]*(flushed|changed|serviced|replaced)/i, job: /trans(mission)? (fluid|flush|service|drain)|\bcvt\b.*(flush|fluid|drain)|atf/i, sched: /trans fluid/i },
    coolant:    { name: 'coolant service', carfax: /(antifreeze|coolant)[^|]*(flushed|changed|replaced|serviced)/i, job: /coolant|antifreeze|cooling system (flush|service)/i, sched: /engine coolant/i },
    brakeFluid: { name: 'brake fluid flush', carfax: /brake fluid[^|]*(flushed|changed|replaced)/i, job: /brake fluid/i, sched: /brake fluid/i },
    plugs:      { name: 'spark plugs', carfax: /spark plugs?[^|]*replaced|tune[- ]?up/i, job: /spark plug/i, sched: /spark plug/i },
    diff:       { name: 'differential fluid service', carfax: /(differential|transfer case)[^|]*(serviced|changed|replaced|flushed)/i, job: /differential|diff fluid|axle fluid|transfer case/i, sched: /drive axle|differential|transfer case/i },
    timing:     { name: 'timing belt', carfax: /timing belt[^|]*replaced/i, job: /timing belt/i, sched: /timing belt/i },
    psFluid:    { name: 'power steering fluid service', carfax: /power steering[^|]*(flushed|changed|replaced|serviced)/i, job: /power steering (fluid|flush|service)/i, sched: /power steering fluid/i },
    hvFilter:   { name: 'hybrid battery intake filter', carfax: /(hybrid|hv|traction) battery[^|]*filter|battery (cooling|intake) filter/i, job: /(hybrid|hv|traction) battery[^|]*filter|battery (cooling|intake) filter/i, sched: /(hybrid|hv|traction|high voltage) battery[^|]*filter|battery (cooling|intake) filter|^battery filter/i },
    fuelInd:    { name: 'fuel and air induction service', carfax: /fuel (system|injection)[^|]*clean|induction/i, job: /induction|fuel (system|injection)/i, sched: /^$/ },
    belts:      { name: 'drive belt', carfax: /(serpentine|drive|accessory|v-?ribbed|fan|alternator) belts?[^|]*replaced|(?<!timing )\bbelts?(\(s\))? replaced/i,
                  job: /^(?!.*inspect)(?=.*(serpentine|drive|accessory|v-?ribbed) belt)/i, sched: /drive belt|accessory belt|serpentine|v-?ribbed belt/i },
    ccv:        { name: 'crankcase breather filter', carfax: /(crankcase|ccv|breather)[^|]*filter[^|]*replaced|(crankcase|ccv) filter/i, job: /crankcase (vent|breather)|\bccv\b|breather filter/i, sched: /breather filter|crankcase (vent|breather)|\bccv\b/i },
    hoses:      { name: 'radiator hoses', carfax: /(radiator|coolant) hoses?[^|]*replaced/i, job: /radiator hose|coolant hose/i, sched: /cooling system hoses?$/i },
  };
  // the differential wording depends on the drivetrain
  function diffWords(v) {
    const t = driveType(v);
    if (t === 'fourwd') return { name: 'front and rear differential and transfer case fluid service', act: 'servicing the front and rear differential and transfer case fluids',
      rec: 'a BG driveline service on the front and rear differentials and the transfer case', drain: 'a BG drain and fill of the front and rear differential and transfer case fluids', why: 'protect the gears, bearings and chain in the four-wheel-drive system' };
    if (t === 'awd') return { name: 'differential and transfer case fluid service', act: 'servicing the differential and transfer case fluids',
      rec: 'a BG driveline service on the differentials and the transfer case', drain: 'a BG drain and fill of the differential and transfer case fluids', why: 'protect the gears and bearings in the all-wheel-drive system' };
    return { name: 'differential fluid service', act: 'servicing the differential fluid', rec: 'a BG differential fluid service', drain: 'a BG drain and fill of the differential fluid', why: 'protect the gears and bearings in the differential' };
  }
  // Front / rear differential (and transfer case on 4WD/AWD) are picked separately in the panel:
  // opts.diffF / diffR / diffT = '' (standard wording), 'full' (BG service) or 'drain' (drain and fill).
  // 4WD/AWD: a blank row keeps the standard BG service for that part. Two-wheel drive: only the ticked differential is named.
  const DIFF_PARTS = [['diffF', 'front differential'], ['diffR', 'rear differential'], ['diffT', 'transfer case']];
  const andList = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  function diffPicked(v) {
    const o = v.opts || {}, multi = driveType(v) !== 'two';
    if (!DIFF_PARTS.some(([k]) => o[k])) return null;                     // nothing ticked: standard wording
    const parts = DIFF_PARTS.filter(([k]) => multi || k !== 'diffT')
      .map(([k, n]) => ({ n, how: o[k] || (multi ? 'full' : '') })).filter((x) => x.how);
    const svc = parts.filter((x) => x.how === 'full').map((x) => x.n), drn = parts.filter((x) => x.how === 'drain').map((x) => x.n);
    const out = [];
    if (svc.length) out.push(svc.length === 1 && !multi ? `a BG ${svc[0]} fluid service` : `a BG driveline service on ${andList(svc.map((n) => 'the ' + n))}`);
    if (drn.length) out.push(`a BG drain and fill of the ${andList(drn)} fluid${drn.length > 1 ? 's' : ''}`);
    return { rec: out.join(', and '), names: parts.map((x) => x.n) };
  }
  const svcName = (key, v) => key === 'diff' ? diffWords(v).name : SERVICES[key].name;

  function intervalFromSchedule(key, sched) {
    const s = SERVICES[key];
    const hits = sched.filter((x) => s.sched.test(x.service) && !/^(inspect|clean|check)/i.test(x.service));
    if (!hits.length) return null;
    const parse = (iv) => {
      const m = iv.match(/(Every|1st|At)\s+([\d,]+)\s+(miles|months)/i);
      return m ? { kind: m[1].toLowerCase(), n: num(m[2]), unit: m[3].toLowerCase(), severe: /severe/i.test(iv) } : null;
    };
    const all = hits.map((h) => parse(h.interval)).filter(Boolean);
    const miles = all.filter((a) => a.unit === 'miles');
    const pick = (arr) => arr.filter((a) => !a.severe).sort((a, b) => a.n - b.n)[0] || arr.sort((a, b) => a.n - b.n)[0];
    const every = pick(miles.filter((a) => a.kind === 'every'));
    const first = pick(miles.filter((a) => a.kind !== 'every'));
    const mo = pick(all.filter((a) => a.unit === 'months'));
    return { mi: every ? every.n : null, first: first ? first.n : null, mo: mo ? mo.n : null, severe: !!(every && every.severe), src: 'schedule' };
  }

  function lastDone(key, carfax, jobs) {
    const s = SERVICES[key];
    const a = carfax.filter((r) => s.carfax.test(r.text)).map((r) => ({ ...r, from: 'Carfax' }));
    const b = jobs.filter((j) => s.job.test(j.text) && /approved|complete|posted/i.test(j.status || 'approved')).map((j) => ({ ...j, from: 'our shop' }));
    const all = [...a, ...b].sort((x, y) => ((y.date || 0) - (x.date || 0)) || ((y.miles || 0) - (x.miles || 0)));
    return { last: all[0] || null, count: all.length, all };
  }

  // ---- Odometer rollback / cluster swap ----
  // Carfax mileage that goes backward means the old readings can't be compared with today's odometer.
  // Returns the last drop of more than 1,000 miles (by date), or null.
  function findRollback(rows) {
    const list = rows.filter((r) => r.date && r.miles).sort((a, b) => a.date - b.date);
    let top = null, rb = null;
    for (const r of list) {
      if (top && r.miles < top.miles - 1000) { rb = { date: r.date, toMi: r.miles, fromMi: top.miles, fromDate: top.date }; top = r; }
      else if (!top || r.miles > top.miles) top = r;
    }
    return rb;
  }
  // Records from before a rollback (or above today's odometer) keep their date but lose their mileage, so they're judged by time.
  function trustedRows(rows, odo, rb) {
    return rows.map((r) => ((rb && r.date && r.date < rb.date) || (r.miles && odo && r.miles > odo + 1000)) ? { ...r, miles: null, oldMiles: r.miles } : r);
  }

  // ================= WRITE-UPS =================
  // Phrasing follows Spraggins' rules:
  //  - "We noticed … Unless it has been serviced since then, we recommend …" (direct "we recommend")
  //  - no record: "We don't have a record of …" (not "there's no record")
  //  - never "past due"/"overdue" — Carfax doesn't show everything
  //  - not due yet: "… is not due until …" (plus when it was last done, if we know)
  //  - call out good maintenance
  //  - cabin filter always includes BG Frigi-Fresh
  //  - over 150k with no trans service on record: drain-and-fill, never a flush
  //  - DOT3 vehicles: no BG DOT4 brake flush
  const BENEFIT = {
    oil: 'keep the engine protected and running clean',
    rotation: 'help the tires wear evenly and last longer',
    engineAir: 'keep clean air flowing to the engine for good performance and fuel economy',
    cabinAir: 'keep the air coming through the vents clean and fresh',
    fuelFilter: 'keep clean, steady fuel flowing to the engine',
    trans: 'help the transmission shift smoothly and last longer',
    coolant: 'protect the engine from overheating and the cooling system from corrosion',
    brakeFluid: 'keep the brakes responsive — brake fluid absorbs moisture over time, which lowers its boiling point and can corrode brake parts',
    plugs: 'keep the engine running smoothly and efficiently',
    timing: 'avoid the risk of the belt breaking, which can stop the engine and cause major engine damage',
    psFluid: 'keep the steering smooth and protect the pump',
    hvFilter: 'keep cooling air flowing to the hybrid battery — a clogged filter can make the battery run hot and shorten its life',
    fuelInd: 'clean carbon from the throttle body, intake and fuel injectors for smooth running and good fuel economy',
    ccv: 'keep oil vapor from the crankcase out of the intake, and keep crankcase pressure from building up and pushing out oil seals',
  };
  const benefit = (key, v) => key === 'diff' ? diffWords(v).why : BENEFIT[key];
  // Several "• Label: …" bullets on one line: the ones being recommended go first, the ones that
  // aren't due ("… is not due until …" / "The next one is not due until …") go after. Order is kept within each group.
  // items = [{ text, due }]
  const NOT_DUE = /\bnot due until\b/i;
  const joinBullets = (items) => {
    const later = (x) => !x.due && NOT_DUE.test(x.text);
    return [...items.filter((x) => !later(x)), ...items.filter(later)].map((x) => x.text).join('\n\n');
  };
  // bullet labels for the Under-Hood / Driveline lines
  const LABEL = { trans: 'Transmission fluid', coolant: 'Coolant', brakeFluid: 'Brake fluid', psFluid: 'Power steering fluid' };
  const diffLabel = (v) => {
    if (driveType(v) !== 'two') return 'Differentials and transfer case';
    const p = diffPicked(v);                                              // two-wheel drive: name the ticked one(s)
    return p && p.names.length ? andList(p.names).replace(/^./, (c) => c.toUpperCase()).replace(/differential and rear differential$/, 'and rear differentials') : 'Differential';
  };
  function recommendText(key, v) {
    if (key === 'cabinAir') return 'replacing the cabin air filter and treating the A/C and heating system with BG Frigi-Fresh';
    if (key === 'brakeFluid') return DOT4_MAKES.test(v.make + ' ' + v.model) ? 'a BG DOT4 brake fluid flush' : 'a brake fluid flush';
    if (key === 'trans') return v.odo > TRANS_NO_FLUSH_MI && !v.transHistory ? 'a BG transmission fluid drain-and-fill (not a full flush)' : ((v.opts || {}).trans ? 'a BG transmission fluid flush' : 'a BG transmission fluid service');
    if (key === 'coolant') return 'a BG cooling system service';
    if (key === 'oil') return 'an oil change';
    if (key === 'rotation') return 'a tire rotation';
    if (key === 'engineAir') return 'replacing the engine air filter';
    if (key === 'fuelFilter') return 'replacing the fuel filter';
    if (key === 'plugs') return 'replacing the spark plugs';
    if (key === 'diff') { const p = diffPicked(v); return p ? p.rec : diffWords(v).rec; }
    if (key === 'timing') return 'replacing the timing belt';
    if (key === 'psFluid') return 'a BG power steering fluid service';
    if (key === 'fuelInd') {
      const ind = (v.opts || {}).ind;
      if (ind === 'gdi') return 'a BG fuel and air induction service (cleaning from the throttle body back, cleaning the fuel injectors directly from the fuel rail, and adding BG 44K to the fuel tank)';
      if (ind === 'port') return 'a BG fuel and air induction service (cleaning from the throttle body back and adding BG 44K to the fuel tank)';
      return 'a BG fuel and air induction service';
    }
    if (key === 'hvFilter') return 'cleaning the hybrid battery intake filter';
    if (key === 'ccv') return 'replacing the crankcase breather filter';
    return 'this service';
  }
  const ACTION = {
    oil: 'an oil change', rotation: 'rotating the tires', engineAir: 'replacing the engine air filter', cabinAir: 'replacing the cabin air filter',
    fuelFilter: 'replacing the fuel filter', trans: 'servicing the transmission fluid', coolant: 'servicing the engine coolant',
    brakeFluid: 'flushing the brake fluid', plugs: 'replacing the spark plugs', diff: 'servicing the differential fluid',
    timing: 'replacing the timing belt', psFluid: 'servicing the power steering fluid', fuelInd: 'a fuel and air induction service', ccv: 'replacing the crankcase breather filter', hvFilter: 'cleaning the hybrid battery intake filter',
  };
  const action = (key, v) => key === 'diff' ? diffWords(v).act : ACTION[key];
  const span = (mo) => mo % 12 === 0 && mo >= 24 ? `${mo / 12} years` : `${mo} months`;
  // "Ford recommends replacing the engine air filter every 30,000 miles." — cites where each interval came from.
  // The maker gets credit only for what its schedule actually says; anything filled in from our standard intervals is "we recommend".
  function citeInterval(key, v, iv, every, first, ivMo) {
    const make = (v.make || '').replace(/^./, (c) => c.toUpperCase());
    const act = action(key, v);
    const maker = iv.src === 'schedule' && make;
    const sev = iv.severe ? ' under its severe-driving schedule (heat, towing, short trips and stop-and-go driving)' : '';
    const ours = (mi, mo) => [mi ? `every ${fmt(mi)} miles` : '', mo ? `${mi ? '' : 'every '}${span(mo)}` : ''].filter(Boolean).join(' or ');
    if (key === 'oil') {
      const base = `We recommend ${act} ${ours(every, ivMo)}`;
      return maker && iv.origMi && iv.origMi > every ? `${make}'s schedule allows up to ${fmt(iv.origMi)} miles, but ${base.charAt(0).toLowerCase() + base.slice(1)} for the best protection.` : base + '.';
    }
    if (key === 'trans' && iv.capped) {             // factory allows longer than the shop standard
      const base = `we recommend ${act} every ${fmt(TRANS_MAX_MI)} miles for the best protection.`;
      if (!maker) return base.charAt(0).toUpperCase() + base.slice(1);
      return `${make}'s schedule calls for it ${iv.origFirst && !iv.origMi ? `first at ${fmt(iv.origFirst)} miles` : `every ${fmt(iv.origMi)} miles`}${sev}, but ${base}`;
    }
    if (!maker) { const o = ours(every, ivMo); return o ? `We recommend ${act} ${o}.` : ''; }
    let out = '';
    if (iv.mi) {
      out = `${make} recommends ${act} ${ours(iv.mi, iv.mo)}${sev}.`;
      if (!iv.mo && ivMo) out += ` We also recommend doing it at least every ${span(ivMo)}, since it breaks down with age too.`;
    } else if (iv.first) {
      out = `${make} recommends the first ${svcName(key, v)} at ${fmt(iv.first)} miles${sev}.`;
      const o = ours(every, ivMo);
      if (o) out += ` After that, we recommend it ${o}.`;
    } else if (iv.mo) {
      out = `${make} recommends ${act} every ${span(iv.mo)}.`;
    }
    return out;
  }
  // ---- Lifetime BG Protection Plan ----
  const bgJobs = (sys, jobs) => jobs.filter((j) => /\bBG\b/i.test(j.text) && BG_LPP[sys].job.test(j.text) && /approved|complete|posted/i.test(j.status || 'approved'))
    .sort((a, b) => ((b.date || 0) - (a.date || 0)) || ((b.miles || 0) - (a.miles || 0)));
  const withMiles = (j, jobs, carfax) => {   // a BG job posted without an odometer borrows the mileage from a record within a few days
    if (!j || j.miles || !j.date) return j;
    const near = [...(carfax || []), ...jobs].filter((r) => r.miles && r.date && Math.abs(r.date - j.date) < 4 * 86400000)[0];
    return near ? { ...j, miles: near.miles } : j;
  };
  // Which plan a first BG service at this mileage/date puts the vehicle on
  function planFor(miles, date, v, der) {
    if (!miles) return { plan: '', label: 'mileage unknown' };
    const diesel = /diesel/i.test(v.engine || '');
    const yr = date ? date.getFullYear() : new Date().getFullYear();
    if (v.year && yr - v.year > LPP_MAX_AGE_YRS) return { plan: 'none', label: `not eligible (vehicle over ${LPP_MAX_AGE_YRS} years old)` };
    if (miles <= LPP_PLAN1_MAX) return { plan: '1', label: 'Plan 1' };
    if (miles <= LPP_PLAN2_MAX) return { plan: '2', label: 'Plan 2' };
    if (der && !diesel && miles <= LPP_DER_MAX) return { plan: '2', label: 'Plan 2 (started with a Dynamic Engine Restoration)' };
    return { plan: 'none', label: `not eligible (first BG service over ${fmt(der && !diesel ? LPP_DER_MAX : LPP_PLAN2_MAX)} miles)` };
  }
  function firstBg(sys, jobs, carfax, v) {
    const list = bgJobs(sys, jobs);
    if (!list.length) return null;
    const first = withMiles(list[list.length - 1], jobs, carfax);
    // a Dynamic Engine Restoration done with the first service opens Plan 2 up to 125k — engine & fuel only
    const der = (sys === 'engine' || sys === 'fuel') && jobs.some((j) => DER_JOB.test(j.text) && /approved|complete|posted/i.test(j.status || 'approved') &&
      j.date && first.date && Math.abs(j.date - first.date) < 4 * 86400000);
    return { ...first, ...planFor(first.miles, first.date, v, der) };
  }
  function detectLpp(jobs) {           // systems that have had a BG service at our shop
    return Object.keys(BG_LPP).filter((sys) => bgJobs(sys, jobs).length > 0);
  }
  // sentence about keeping BG coverage; due=true when the BG interval is up
  function lppLine(sys, v, jobs, carfax) {
    const b = BG_LPP[sys];
    const mi = sys === 'engine' && /diesel/i.test(v.engine || '') ? b.dieselMi : b.mi;
    const last = withMiles(bgJobs(sys, jobs)[0], jobs, carfax);
    const f = firstBg(sys, jobs, carfax, v);
    if (f && f.plan === 'none') return null;          // first BG service wasn't eligible — don't promise coverage
    const onPlan = f && /^[12]$/.test(f.plan) ? `on Plan ${f.plan} of the Lifetime BG Protection Plan` : 'on the Lifetime BG Protection Plan';
    if (last && !last.miles) return { due: true, text: `This vehicle is ${onPlan}, which requires a ${b.svc} every ${fmt(mi)} miles to keep coverage. Our records show the last ${b.svc} in ${fmtDate(last.date)}, but not the mileage — please check that it's still within ${fmt(mi)} miles.` };
    if (last && last.miles && v.odo) {
      const next = last.miles + mi, left = next - v.odo;
      if (left <= DUE_WINDOW_MI)
        return { due: true, text: `This vehicle is ${onPlan}, which requires a ${b.svc} every ${fmt(mi)} miles to keep coverage. Our records show the last ${b.svc} at ${fmt(last.miles)} miles, so it's due ${left >= 0 ? `by ${fmt(next)} miles` : 'now'}. We recommend the ${b.svc} to keep the coverage in place.` };
      return { due: false, text: `This vehicle is ${onPlan}, which requires a ${b.svc} every ${fmt(mi)} miles. Our records show the last one at ${fmt(last.miles)} miles, so the next one is due by ${fmt(next)} miles to keep coverage.` };
    }
    return { due: true, text: `This vehicle is ${onPlan}, which requires a ${b.svc} every ${fmt(mi)} miles to keep coverage. We don't see one in our records, so we recommend the ${b.svc} to keep the coverage in place.` };
  }
  // returns { status:'due'|'ok'|'unknown', text }
  function judge(key, v, carfax, jobs, sched) {
    const name = svcName(key, v);
    let iv = intervalFromSchedule(key, sched) || (DEFAULTS[key] ? { ...DEFAULTS[key], src: 'default' } : null);
    // oil: never longer than OIL_MAX_MI, and by time only once a year
    if (iv && key === 'oil') iv = { ...iv, origMi: iv.mi, mi: Math.min(iv.mi || OIL_MAX_MI, OIL_MAX_MI), mo: OIL_MAX_MO, severe: false };
    // transmission: shop standard every TRANS_MAX_MI, even when the factory allows longer
    if (iv && key === 'trans') {
      const factory = iv.mi || iv.first || null;
      if (!factory || factory > TRANS_MAX_MI) iv = { ...iv, origMi: iv.mi, origFirst: iv.first, capped: !!factory && iv.src === 'schedule', mi: TRANS_MAX_MI, first: null };
    }
    // differentials / transfer case: no more often than DIFF_MIN_MI (our interval, so the note says "we recommend")
    if (iv && key === 'diff') {
      const factory = iv.mi || iv.first || null;
      if (!factory || factory < DIFF_MIN_MI) iv = { ...iv, mi: DIFF_MIN_MI, first: null, mo: null, severe: false, src: 'default' };
    }
    if (!iv || (!iv.mi && !iv.first && !iv.mo)) return null;
    const { last, count, all } = lastDone(key, carfax, jobs);
    const every = iv.mi || (DEFAULTS[key] && DEFAULTS[key].mi) || null, first = iv.first || null;
    const rec = recommendText(key, v), b = benefit(key, v), why = b ? ` to ${b}` : '';
    const verb = VERB[key] || 'done';
    const was = /plugs|hoses/.test(name) ? 'were' : 'was';
    // long-life coolant (factory interval 100,000+ miles with no time limit listed): 10 years, not our 5-year default
    const ivMo = iv.mo || (key === 'coolant' && iv.src === 'schedule' && (iv.mi || 0) >= 100000 ? 120 : null) || (DEFAULTS[key] && DEFAULTS[key].mo) || null;
    const highMiTrans = key === 'trans' && v.odo > TRANS_NO_FLUSH_MI && !v.transHistory;
    const cite = citeInterval(key, v, iv, every, first, ivMo);
    const C = cite ? ' ' + cite : '';
    if (last && (last.miles || last.date)) {
      const since = last.miles && v.odo ? Math.max(0, v.odo - last.miles) : null;   // Carfax can show this visit a few miles higher
      const mo = monthsSince(last.date);
      const lastStr = last.miles ? `at ${fmt(last.miles)} miles${last.date ? ` (${fmtDate(last.date)})` : ''}` : `in ${fmtDate(last.date)}`;
      // no usable mileage on the last record and no time interval: estimate by time at about 1,000 miles a month
      const estMo = !last.miles && every && !ivMo ? Math.round(every / 1000) : null;
      const dueMi = every && since != null && since >= every - DUE_WINDOW_MI;
      const dueMo = (ivMo && mo != null && mo >= ivMo) || (estMo && mo != null && mo >= estMo);
      if (dueMi || dueMo) {
        const ago = mo == null ? '' : `, about ${Math.round(mo / 12) >= 2 ? Math.round(mo / 12) + ' years' : Math.round(mo) + ' months'} ago`;
        const when = dueMi ? lastStr : `${lastStr}${ago}`;
        return { status: 'due', count, all, text: `We noticed the ${name} ${was} last ${verb} ${dueMi ? lastStr : when}.${C} Unless it has been serviced since then, we recommend ${rec}${why}.` };
      }
      if (every && since != null) {
        const left = every - since;
        const byDate = ivMo && last.date ? new Date(last.date.getFullYear(), last.date.getMonth() + ivMo, 1) : null;
        const orDate = byDate ? ` or by ${fmtDate(byDate)}, whichever comes first` : '';
        return { status: 'ok', count, all, text: `The ${name} ${was} last ${verb} ${lastStr}.${C} The next one is not due until ${fmt(last.miles + every)} miles (about ${fmt(left)} miles from now)${orDate}.` };
      }
      if ((ivMo || estMo) && mo != null) {
        return { status: 'ok', count, all, text: `The ${name} ${was} last ${verb} ${lastStr}.${C} The next one is not due until ${fmtDate(new Date(last.date.getFullYear(), last.date.getMonth() + (ivMo || estMo), 1))} (about ${Math.max(1, Math.round((ivMo || estMo) - mo))} months from now).` };
      }
      return { status: 'ok', count, all, text: `The ${name} ${was} last ${verb} ${lastStr}.${C}` };
    }
    // no record
    const firstDue = first || every;
    const ageMo = v.year ? (new Date().getFullYear() - v.year) * 12 : 999;
    if (firstDue && v.odo && v.odo < firstDue - DUE_WINDOW_MI && (!ivMo || ageMo < ivMo)) {
      const is = /plugs|hoses/.test(name) ? 'are' : 'is';
      const byYear = ivMo && v.year ? ` or ${v.year + Math.round(ivMo / 12)}, whichever comes first` : '';
      return { status: 'ok', count: 0, all: [], text: `The ${name} ${is} not due until ${fmt(firstDue)} miles (about ${fmt(firstDue - v.odo)} miles from now)${byYear}.${C}` };
    }
    if (highMiTrans) return { status: 'due', count: 0, all: [], text: `We don't have a record of the transmission fluid being serviced.${C} With over ${fmt(TRANS_NO_FLUSH_MI)} miles and no service on record, we recommend a BG transmission fluid drain-and-fill rather than a full flush — a full flush on a high-mileage transmission that hasn't had regular maintenance can expose pre-existing issues.` };
    return { status: 'due', count: 0, all: [], text: `We don't have a record of the ${name} being ${verb}.${C} Unless it has been serviced since then, we recommend ${rec}${why}.` };
  }

  function oilPraise(carfax, jobs) {   // regular oil changes in the history = say so
    const { all } = lastDone('oil', carfax, jobs);
    const mi = [...new Set(all.map((x) => x.miles).filter(Boolean))].sort((a, b) => a - b);
    if (mi.length < 3) return null;
    const gaps = mi.slice(1).map((m, i) => m - mi[i]).slice(-5);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    return avg <= 7500 ? Math.round(avg / 500) * 500 : null;
  }

  // Build drafts per inspection item name
  function buildDrafts(v, carfax, jobs, sched, lpp) {
    v.transHistory = lastDone('trans', carfax, jobs).count > 0;
    const on = new Set(lpp || []);
    const sysOf = (k) => Object.keys(BG_LPP).find((sys) => BG_LPP[sys].key === k);
    const J = (k) => {
      let r = judge(k, v, carfax, jobs, sched);
      const o = v.opts || {};
      if (r && r.status === 'due' && k === 'trans' && o.trans === 'nodip')
        r = { ...r, text: r.text + ' This transmission has no dipstick, so the fluid level has to be set at a specific temperature through the fill plug after the service.' };
      if (r && r.status === 'due' && k === 'fuelInd' && o.ind === 'gdi')
        r = { ...r, text: r.text + ' This engine is direct-injected, which makes it especially prone to carbon buildup on the intake valves.' };
      const sys = sysOf(k);
      if (!r || !sys || !on.has(sys)) return r;
      const L = lppLine(sys, v, jobs, carfax);
      if (!L) return r;
      return { ...r, status: r.status === 'due' || L.due ? 'due' : r.status, text: r.text + ' ' + L.text };
    };
    const d = [];
    const add = (item, rating, text, note) => { if (text) d.push({ item, rating, text, note: note || '' }); };

    // Oil
    const oil = J('oil'), praise = oilPraise(carfax, jobs);
    if (oil) add('Oil Life Indicator', oil.status === 'due' ? 'may-rqr-attn' : 'good',
      (praise ? `Great job keeping up with maintenance on this vehicle! The oil has been changed about every ${fmt(praise)} miles. ` : '') + oil.text);

    // Under-hood fluids: one labeled bullet per fluid
    const hood = [];
    let hoodDue = false;
    const hoodKeys = TRANS_ON_DRIVELINE ? ['coolant', 'brakeFluid', 'psFluid'] : ['trans', 'coolant', 'brakeFluid', 'psFluid'];
    for (const k of hoodKeys) {
      const r = J(k);
      if (!r) continue;
      if (k === 'psFluid' && r.count === 0 && !intervalFromSchedule('psFluid', sched) && !on.has('steer')) continue;   // only when it's on the schedule or in the history
      hood.push({ text: `• ${LABEL[k]}: ${r.text}`, due: r.status === 'due' });
      if (r.status === 'due') hoodDue = true;
    }
    if (hood.length) add('Under-Hood Fluids: Level & Condition', hoodDue ? 'may-rqr-attn' : 'good', joinBullets(hood));

    const simple = [['engineAir', 'Engine Air Filter'], ['cabinAir', 'Cabin Air Filter'], ['plugs', 'Spark Plugs/Ignition Wires']]
      .filter(([k]) => !(k === 'plugs' && /diesel/i.test(v.engine || '')));   // diesels have no spark plugs
    for (const [k, item] of simple) { const r = J(k); if (r) add(item, r.status === 'due' ? 'may-rqr-attn' : 'good', r.text); }

    // Driveline fluids: transmission (if set to go here) + differentials/transfer case, as labeled bullets
    const drive = [];
    let driveDue = false;
    if (TRANS_ON_DRIVELINE) {
      const r = J('trans');
      if (r) { drive.push({ text: `• ${LABEL.trans}: ${r.text}`, due: r.status === 'due' }); if (r.status === 'due') driveDue = true; }
    }
    if (intervalFromSchedule('diff', sched) || lastDone('diff', carfax, jobs).count || on.has('drive') || driveType(v) !== 'two') {
      const r = J('diff');
      if (r) { drive.push({ text: `• ${diffLabel(v)}: ${r.text}`, due: r.status === 'due' }); if (r.status === 'due') driveDue = true; }
    }
    if (drive.length) add('Driveline Fluids: Level & Condition', driveDue ? 'may-rqr-attn' : 'good', joinBullets(drive));

    // Line names differ between inspection templates (the Diesel Vehicle Inspection uses its own names):
    // use the first name this inspection has, otherwise the first one listed.
    const pickRow = (names) => names.find((n) => findRow(n)) || names[0];
    const fuelItem = pickRow(['Fuel Filter', 'Fuel Filters & Water Separator', 'Fuel Filters']);

    // Only when the vehicle's schedule lists it (or it's in the history)
    for (const [k, item] of [['fuelFilter', fuelItem], ['timing', 'Timing Belt'], ['hvFilter', 'High Voltage Battery Compartment Air Filter']]) {
      const dieselFuel = k === 'fuelFilter' && /diesel/i.test(v.engine || '');   // diesels always get a fuel filter note
      if (!dieselFuel && !intervalFromSchedule(k, sched) && !lastDone(k, carfax, jobs).count) continue;
      const r = J(k); if (r) add(item, r.status === 'due' ? 'may-rqr-attn' : 'good', r.text);
    }

    // Crankcase breather (CCV) filter — mostly diesels; only when the schedule lists it or it's in the history.
    // Goes on its own line if the inspection has one, otherwise as a second bullet on the Engine Air Filter line.
    if (intervalFromSchedule('ccv', sched) || lastDone('ccv', carfax, jobs).count) {
      const r = J('ccv');
      if (r) {
        const own = ['Crankcase Ventilation (CCV) Filter', 'Crankcase Breather Filter', 'Crankcase Ventilation Filter', 'CCV Filter'].find((n) => findRow(n));
        if (own) add(own, r.status === 'due' ? 'may-rqr-attn' : 'good', r.text);
        else {
          const ea = d.find((x) => x.item === 'Engine Air Filter');
          if (ea) { ea.text = joinBullets([{ text: `• Engine air filter: ${ea.text}`, due: ea.rating !== 'good' }, { text: `• Crankcase breather filter: ${r.text}`, due: r.status === 'due' }]); if (r.status === 'due') ea.rating = 'may-rqr-attn'; }
          else add('Engine Air Filter', r.status === 'due' ? 'may-rqr-attn' : 'good', `• Crankcase breather filter: ${r.text}`);
        }
      }
    }

    // BG fuel and air induction service — by mileage for every gas vehicle (plan vehicles get the coverage sentence too)
    if (!/diesel/i.test(v.engine || '')) {
      const r = J('fuelInd');
      if (r) add('Throttle Body/Induction System', r.status === 'due' ? 'may-rqr-attn' : 'good', r.text);
    }

    // Tire rotation goes on the Tires line
    const rot = J('rotation');
    if (rot) add('Tires', rot.status === 'due' ? 'may-rqr-attn' : 'good', rot.text, 'rotation');

    // Radiator hoses: 10 years or 100,000 miles
    const age = v.year ? new Date().getFullYear() - v.year : 0;
    const hoseDone = lastDone('hoses', carfax, jobs).last;
    if (!hoseDone && (age >= HOSE_YEARS || v.odo >= HOSE_MILES)) {
      const why = age >= HOSE_YEARS && v.odo >= HOSE_MILES ? `${age} years old with ${fmt(v.odo)} miles` : age >= HOSE_YEARS ? `${age} years old` : `at ${fmt(v.odo)} miles`;
      add('Radiator Hoses', 'may-rqr-attn', `We don't have a record of the radiator hoses being replaced, and the vehicle is ${why}. We recommend replacing radiator hoses every ${HOSE_YEARS} years or ${fmt(HOSE_MILES)} miles, because rubber hoses break down from the inside over time and can burst without warning. Unless they have been replaced since then, we recommend replacing the radiator hoses to help prevent overheating.`);
    } else if (hoseDone) {
      add('Radiator Hoses', 'good', `The radiator hoses were last replaced ${hoseDone.miles ? 'at ' + fmt(hoseDone.miles) + ' miles' : 'in ' + fmtDate(hoseDone.date)}. We recommend replacing radiator hoses every ${HOSE_YEARS} years or ${fmt(HOSE_MILES)} miles.`);
    }

    // Drive belts (serpentine/accessory): the vehicle's own schedule if it lists a replacement interval, otherwise 90,000–100,000 miles
    {
      const make = (v.make || '').replace(/^./, (c) => c.toUpperCase());
      const iv = intervalFromSchedule('belts', sched);
      const every = iv && iv.mi ? iv.mi : BELT_MILES;
      const cite = iv && iv.mi && make ? `${make} recommends replacing the drive belt every ${fmt(every)} miles` : `We recommend replacing the drive belt every ${fmt(BELT_MILES)} to ${fmt(BELT_MILES_MAX)} miles`;
      const why = 'because the rubber cracks and stretches with age and miles, and if the belt breaks the vehicle can lose charging, power steering and engine cooling';
      const b = lastDone('belts', carfax, jobs).last;
      if (b && b.miles && v.odo) {
        const since = v.odo - b.miles;
        if (since >= every) add('Drive Belts', 'may-rqr-attn', `The drive belt was last replaced at ${fmt(b.miles)} miles${b.date ? ' (' + fmtDate(b.date) + ')' : ''}, ${fmt(since)} miles ago. ${cite}, ${why}. Unless it has been replaced since then, we recommend replacing the drive belt.`);
        else add('Drive Belts', 'good', `The drive belt was last replaced at ${fmt(b.miles)} miles${b.date ? ' (' + fmtDate(b.date) + ')' : ''}, ${fmt(since)} miles ago. ${cite}, so it is due again around ${fmt(b.miles + every)} miles.`);
      } else if (b) {
        add('Drive Belts', 'good', `The drive belt was last replaced in ${fmtDate(b.date)} (mileage at the time isn't on record). ${cite}.`);
      } else if (v.odo >= every) {
        add('Drive Belts', 'may-rqr-attn', `We don't have a record of the drive belt being replaced, and the vehicle is at ${fmt(v.odo)} miles. ${cite}, ${why}. Unless it has been replaced since then, we recommend replacing the drive belt.`);
      } else if (v.odo) {
        add('Drive Belts', 'good', `The drive belt is not due until ${fmt(every)} miles (about ${fmt(every - v.odo)} miles from now). ${cite}.`);
      }
    }
    return d;
  }

  // ================= WRITE INTO THE INSPECTION =================
  function taskRows() {
    const tbl = [...document.querySelectorAll('main table')].find((t) => /Inspection Task/.test(T(t)));
    return tbl ? [...tbl.querySelectorAll('tr')] : [];
  }
  // Exact (case-sensitive) name first, so "Tires" doesn't match the "TIRES" section header.
  // Falls back to a case-insensitive match that skips ALL-CAPS section headers.
  function findRow(item) {
    const rows = taskRows();
    const leafIs = (tr, test) => [...tr.querySelectorAll('*')].some((e) => e.children.length === 0 && test(T(e)));
    const exact = rows.find((tr) => leafIs(tr, (t) => t === item));
    if (exact) return exact;
    const want = item.toLowerCase();
    return rows.find((tr) => leafIs(tr, (t) => t.toLowerCase() === want && t !== t.toUpperCase()));
  }
  function currentFinding(item) {
    const tr = findRow(item);
    if (!tr) return null;
    const ta = tr.querySelector('textarea[name=finding]');
    if (ta) return ta.value.trim();
    const t = T(tr).replace(new RegExp('^' + item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), '').trim();
    return /^Add finding/.test(t) ? '' : t;
  }
  function currentRating(tr) {
    for (const id of ['good', 'may-rqr-attn', 'rqr-attn', 'na']) {
      const s = tr.querySelector(`svg[data-testid="${id}"]`);
      if (s) { const bg = getComputedStyle(s).backgroundColor; if (bg && !/220, 225, 228|rgba\(0, 0, 0, 0\)/.test(bg)) return id; }
    }
    return '';
  }
  async function enterEdit() {          // same as clicking "Add finding" yourself — opens the inspection's edit mode
    if (document.querySelector('main textarea[name=finding]')) return true;
    const pencil = document.querySelector('[data-testid="edit-inspection"]');
    if (pencil && pencil.disabled) return false;                       // inspection is marked Completed
    const add = taskRows().map((tr) => [...tr.querySelectorAll('*')].find((e) => e.children.length === 0 && T(e) === 'Add finding')).find(Boolean);
    if (add) add.click(); else if (pencil) pencil.click();
    if (await waitFor(() => document.querySelector('main textarea[name=finding]'), 5000)) return true;
    if (pencil && add) { pencil.click(); return !!(await waitFor(() => document.querySelector('main textarea[name=finding]'), 5000)); }
    return false;
  }
  function setTextarea(ta, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    ta.focus();
    setter.call(ta, value);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    ta.blur();
    ta.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }
  function clickRating(tr, id) {
    if (currentRating(tr) === id) return true;
    const s = tr.querySelector(`svg[data-testid="${id}"]`);
    if (!s) return false;
    const target = s.closest('button,[role=button]') || s.parentElement || s;
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  }
  const RANK = { '': 0, na: 0, good: 1, 'may-rqr-attn': 2, 'rqr-attn': 3 };
  // mode 'append' keeps the tech's words; rating only raised, never lowered, and never changed if the tech already rated it (append mode)
  async function writeItem(item, text, rating, mode) {
    const tr = findRow(item);
    if (!tr) return `“${item}” isn't on this inspection`;
    const ta = tr.querySelector('textarea[name=finding]');
    if (!ta) return `couldn't open “${item}” for editing`;
    const old = ta.value.trim();
    const val = mode === 'replace' || !old ? text : `${old}\n\n${text}`;
    setTextarea(ta, val);
    await sleep(400);
    const cur = currentRating(findRow(item) || tr);
    if (rating && (!cur || (mode === 'replace' && RANK[rating] > RANK[cur]))) clickRating(findRow(item) || tr, rating);
    await sleep(500);
    return '';
  }
  async function writeAll(list) {      // list: [{item,text,rating,mode}]
    if (!(await enterEdit())) return ['Couldn’t open the inspection for editing — if it’s marked Completed, un-complete it first.'];
    const errs = [];
    for (const x of list) { const e = await writeItem(x.item, x.text, x.rating, x.mode); if (e) errs.push(e); }
    await sleep(800);
    return errs;
  }

  // ================= RECALLS =================
  const normId = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cap = (x) => String(x || '').toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  function parseRecalls(rows) {
    const ids = (t) => ({
      nhtsa: ((t.match(/NHTSA\s*#?\s*([0-9]{2}[A-Z][-\s]?[0-9]{3,4})/i) || [])[1] || '').toUpperCase().replace(/\s/g, ''),
      num: ((t.match(/Recall\s*#\s*([A-Z0-9-]+)/i) || [])[1] || '').toUpperCase(),
    });
    // recalls Carfax reports as done
    const done = new Set();
    rows.filter((r) => /recall/i.test(r.text) && /(repaired|performed|completed|remedy (was )?(done|completed))/i.test(r.text) && !/remedy available/i.test(r.text))
      .forEach((r) => {
        const i = ids(r.text);
        if (i.nhtsa) done.add(normId(i.nhtsa));
        if (i.num) done.add(normId(i.num));
        const bare = r.text.match(/recall\s*#?\s*([0-9][A-Z0-9-]{2,}|[A-Z]{1,3}[0-9][A-Z0-9-]*)\b/i);   // "Safety recall 18S27 performed"
        if (bare) done.add(normId(bare[1]));
      });
    const out = [], seen = new Set();
    for (const r of rows) {
      if (!/recall/i.test(r.text) || !/(issued|status|remedy)/i.test(r.text)) continue;
      const { nhtsa, num } = ids(r.text);
      if (!nhtsa && !num) continue;
      const key = normId(nhtsa || num);
      if (seen.has(key) || done.has(normId(nhtsa)) || done.has(normId(num))) continue;
      const status = ((r.text.match(/Status:\s*([^|]+)/i) || [])[1] || '').trim();
      if (/repaired|complete|closed|performed/i.test(status)) continue;
      seen.add(key);
      // the recall title Carfax prints after "Recall #…"
      let desc = (r.text.split('|').find((p) => /Recall\s*#/i.test(p)) || '')
        .replace(/Recall\s*#\s*[A-Z0-9-]+/i, '').replace(/SAFETY RECALL\s*#?\s*[A-Z0-9-]*/ig, '')
        .replace(/MULTIPLE MODEL YEARS,?\s*MULTIPLE MODELS/ig, '').replace(/\b(19|20)\d\d\s*-\s*(19|20)\d\d\s*(MY)?\b/g, '')
        .replace(/\s+/g, ' ').trim().replace(/^[-–:,\s]+|[-–:,\s]+$/g, '');
      out.push({ nhtsa, num, status, desc, date: r.date });
    }
    return out;
  }
  function concernsText() {          // customer + technician concerns already on the RO
    const m = T(document.querySelector('main'));
    const a = m.indexOf('Customer Concerns'), b = m.indexOf('Add New Inspection');
    return a >= 0 ? m.slice(a, b > a ? b : undefined) : '';
  }
  function recallOnRO(rc) {
    const t = normId(concernsText());
    return (rc.nhtsa && t.includes(normId(rc.nhtsa))) || (rc.num && rc.num.length >= 3 && t.includes('RECALL' + normId(rc.num)));
  }
  function recallDraft(rc, v) {
    const make = cap(v.make || 'the manufacturer');
    const id = rc.num ? `${make} recall ${rc.num}` : 'a manufacturer safety recall';
    // drop a leading "RAM 1500 (DT)" style make/model tag from the Carfax title
    const mk = (v.make || '').replace(/[^A-Za-z -]/g, '');
    let desc = (rc.desc || '').trim();
    if (mk && new RegExp('^' + mk + '\\b', 'i').test(desc)) desc = (/^[^()]{0,30}\([^)]*\)\s*/.test(desc) ? desc.replace(/^[^()]{0,30}\([^)]*\)\s*/, '') : desc.replace(new RegExp('^' + mk + '\\s+\\S+\\s+', 'i'), '')).trim();
    const what = desc ? `, for the following issue: ${desc.toLowerCase()}` : '';
    const remedy = /not yet|no remedy|remedy not/i.test(rc.status)
      ? `The manufacturer has not released the repair yet, so the dealer can let you know when it is ready. `
      : /remedy available/i.test(rc.status) ? 'A remedy is available, and ' : '';
    const free = remedy.endsWith('and ') ? `recall repairs are performed at no cost to you by a ${make} dealer.` : `Recall repairs are performed at no cost to you by a ${make} dealer.`;
    return {
      task: `Open safety recall ${rc.num || rc.nhtsa}${desc ? ' - ' + desc.toLowerCase() : ''}`.slice(0, 240),
      text: `This vehicle has an open manufacturer safety recall, ${id}${rc.nhtsa ? ` (NHTSA #${rc.nhtsa})` : ''}${what}. ${remedy}${free} We recommend contacting your local ${make} dealer to schedule the recall repair.`,
    };
  }
  // Adds a Technician Concern through Tekmetric's own "Add Concern" window
  async function addTechConcern(task, finding, ratingLabel = 'May Require Attention Soon') {
    const hdr = [...document.querySelectorAll('main *')].find((e) => e.children.length === 0 && /^Technician Concerns/.test((e.textContent || '').trim()));
    let box = hdr;
    for (let i = 0; i < 8 && box && ![...box.querySelectorAll('button')].some((b) => /Add Concern/.test(T(b))); i++) box = box.parentElement;
    const btn = box && [...box.querySelectorAll('button')].find((b) => /Add Concern/.test(T(b)));
    if (!btn) return 'couldn’t find the Technician Concerns “Add Concern” button';
    btn.click();
    const d = await waitFor(() => [...document.querySelectorAll('[role=dialog]')].find((x) => /Technician Concern/.test(T(x)) && x.querySelector('textarea[name=inspectionTask]')), 6000);
    if (!d) return 'the Technician Concern window didn’t open';
    const fire = (el, t) => { const r = el.getBoundingClientRect(); const o = { bubbles: true, cancelable: true, button: 0, buttons: /down/.test(t) ? 1 : 0, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerType: 'mouse', pointerId: 1, isPrimary: true, detail: 1, view: window };
      el.dispatchEvent(t.startsWith('pointer') ? new PointerEvent(t, o) : new MouseEvent(t, o)); };
    const cb = d.querySelector('[role=combobox]');
    if (cb) {
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((t) => fire(cb, t));
      const opt = await waitFor(() => [...document.querySelectorAll('[role=option]')].find((o) => T(o) === ratingLabel), 3000);
      if (opt) {
        await sleep(400);                                                     // let the list finish opening
        ['pointerover', 'pointerenter', 'pointermove', 'mouseover', 'mousemove'].forEach((t) => fire(opt, t));   // highlight it first
        await sleep(300);
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((t) => fire(opt, t));
        await sleep(500);
        if (!T(cb).includes(ratingLabel)) {                                   // fallback: keyboard
          const o2 = [...document.querySelectorAll('[role=option]')].find((o) => T(o) === ratingLabel);
          if (o2) { o2.focus(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })); await sleep(500); }
        }
      }
    }
    setTextarea(d.querySelector('textarea[name=inspectionTask]'), task);
    setTextarea(d.querySelector('textarea[name=finding]'), finding);
    await sleep(300);
    if (cb && !T(cb).includes(ratingLabel)) return 'the recall is typed into the Technician Concern window — pick the rating and click Save';
    const save = [...d.querySelectorAll('button')].find((b) => T(b) === 'Save');
    if (!save) return 'couldn’t find Save on the Technician Concern window';
    save.click();
    if (!(await waitFor(() => !document.contains(d) || !T(d), 6000))) return 'the Technician Concern didn’t save — check the window';
    await sleep(800);
    return '';
  }

  // A finding written by an earlier History Checkover run (not a tech's own words) — re-running replaces it
  const SCRIPT_TEXT = /^(•\s*[A-Za-z ]+:\s*)?(We noticed|We don't have a record of|Great job keeping up|The [a-z ,]+ (was|were) last|[A-Z][a-z]+(-Benz)? recommends|[A-Z][a-z]+'s schedule|We recommend|This vehicle is on)/;
  const isScriptText = (t) => !!t && t.split(/\n\s*\n/).every((p) => SCRIPT_TEXT.test(p.trim()));

  // ================= UI =================
  const css = document.createElement('style');
  css.textContent = `
    #jih-btns { display: flex; flex-direction: column; gap: 6px; }
    #jih-btns button { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jih-btns .h { background: #1565c0; } #jih-btns .m { background: #2e7d32; }
    #jih-btns .grip { align-self: center; cursor: grab; padding: 2px 10px; border-radius: 8px; background: rgba(30,42,48,.75); color: #fff;
      font: 700 12px Inter, Roboto, sans-serif; letter-spacing: 2px; user-select: none; touch-action: none; }
    #jih-btns.dragging .grip { cursor: grabbing; } #jih-btns.dragging { opacity: .85; }
    #jih-panel { position: fixed; top: 64px; right: 18px; bottom: 18px; width: 560px; z-index: 1300; background: #fff; border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,.35); display: flex; flex-direction: column; font: 14px Inter, Roboto, sans-serif; color: #1e2a30; }
    #jih-panel header { padding: 14px 16px; background: #1e2a30; color: #fff; border-radius: 12px 12px 0 0; display: flex; align-items: center; gap: 10px; }
    #jih-panel header b { font-size: 16px; flex: 1; } #jih-panel header button { background: none; border: 0; color: #fff; font-size: 20px; cursor: pointer; }
    #jih-panel .body { padding: 12px 16px; overflow: auto; flex: 1; }
    #jih-panel .foot { padding: 12px 16px; border-top: 1px solid #e3e8eb; display: flex; gap: 10px; align-items: center; }
    #jih-panel .foot .go { background: #1565c0; color: #fff; border: 0; border-radius: 8px; padding: 10px 16px; font-weight: 700; cursor: pointer; }
    #jih-panel .foot .go:disabled { background: #90a4ae; }
    #jih-panel .foot .msg { flex: 1; color: #607d8b; font-size: 13px; }
    #jih-panel .src { font-size: 12px; color: #607d8b; margin-bottom: 10px; line-height: 1.5; }
    #jih-panel .d { border: 1px solid #e3e8eb; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; }
    #jih-panel .d.on { border-color: #1565c0; background: #f3f8fe; }
    #jih-panel .d label { display: flex; gap: 8px; align-items: center; font-weight: 700; cursor: pointer; }
    #jih-panel .d textarea { width: 100%; box-sizing: border-box; margin-top: 6px; font: 13px Inter, Roboto, sans-serif; border: 1px solid #cfd8dc; border-radius: 6px; padding: 6px; min-height: 54px; }
    #jih-panel .d .tech { font-size: 12px; color: #6d4c41; margin-top: 4px; }
    #jih-panel .dot { width: 12px; height: 12px; border-radius: 50%; flex: none; display: inline-block; }
    .jih-good { background: #43a047; } .jih-may-rqr-attn { background: #fcb70d; } .jih-rqr-attn { background: #e53935; }
    #jih-panel .grid { display: grid; grid-template-columns: 120px repeat(4, 1fr); gap: 6px 8px; align-items: center; margin: 6px 0 14px; }
    #jih-panel .grid input { width: 100%; box-sizing: border-box; padding: 7px; border: 1px solid #cfd8dc; border-radius: 6px; font: 600 15px Inter, Roboto, sans-serif; text-align: center; }
    #jih-panel .grid input.sz { grid-column: span 2; text-align: left; } #jih-panel .grid .szok { grid-column: span 2; font-size: 12px; color: #607d8b; }
    #jih-panel .grid .h { font-size: 12px; color: #607d8b; text-align: center; font-weight: 700; }
    #jih-panel h4 { margin: 10px 0 2px; font-size: 14px; }
    #jih-panel .opts { border: 1px solid #bbdefb; background: #e3f2fd; border-radius: 8px; padding: 6px 10px; margin-bottom: 10px; font-size: 13px; }
    #jih-panel .opts label { margin-left: 8px; white-space: nowrap; }
    #jih-panel .lpp { border: 1px solid #c8e6c9; background: #f1f8e9; border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; }
    #jih-panel .lpp .sys { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 6px 0 4px; font-size: 13px; }
    #jih-panel .lpp .found { font-size: 11px; color: #2e7d32; font-weight: 700; }
    #jih-panel .lpp .sys { flex-direction: column; }
    #jih-panel .lpp .src { margin: 2px 0 0; }
    #jih-panel .rc { border: 1px solid #e3e8eb; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; }
    #jih-panel .rc.on { border-color: #f9a825; background: #fffbea; }
    #jih-panel .rc label { display: flex; gap: 8px; align-items: center; font-weight: 700; cursor: pointer; }
    #jih-panel .rc input.task { width: 100%; box-sizing: border-box; margin-top: 6px; font: 13px Inter, Roboto, sans-serif; border: 1px solid #cfd8dc; border-radius: 6px; padding: 6px; }
    #jih-panel .rc textarea { width: 100%; box-sizing: border-box; margin-top: 6px; font: 13px Inter, Roboto, sans-serif; border: 1px solid #cfd8dc; border-radius: 6px; padding: 6px; min-height: 54px; }
    #jih-panel h5 { margin: 12px 0 6px; font-size: 14px; }
    #jih-panel .rots { margin: 4px 0 8px; font-size: 12px; } #jih-panel .rots .rot { margin-right: 6px; white-space: nowrap; }
    #jih-panel .warn { background: #fff4e0; border: 1px solid #f0b400; border-radius: 6px; padding: 6px 8px; margin: 6px 0; font-size: 12px; }
    #jih-panel .odo { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    #jih-panel .odo input { width: 120px; padding: 6px; border: 1px solid #cfd8dc; border-radius: 6px; font-weight: 700; }
  `;
  document.head.appendChild(css);

  const btns = document.createElement('div');
  btns.id = 'jih-btns';
  btns.innerHTML = '<button class="h">🔎 History Checkover</button><button class="m">📏 Measurements</button>';
  btns.querySelector('.h').onclick = runCheckover;
  btns.querySelector('.m').onclick = openMeasure;
  sarDock(btns, 1);

  setInterval(() => { btns.style.display = onInspection() && !document.getElementById('jih-panel') ? '' : 'none'; }, 800);

  function panel(title) {
    let p = document.getElementById('jih-panel');
    if (p) p.remove();
    p = document.createElement('div');
    p.id = 'jih-panel';
    p.innerHTML = `<header><b>${title}</b><button title="Close">✕</button></header><div class="body"></div><div class="foot"><span class="msg"></span></div>`;
    p.querySelector('header button').onclick = () => p.remove();
    document.body.appendChild(p);
    return p;
  }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- History Checkover ----------
  let busy = false;
  async function runCheckover() {
    if (busy) return;
    busy = true;
    const p = panel('🔎 History Checkover');
    const body = p.querySelector('.body'), msg = p.querySelector('.msg');
    const step = (t) => { body.innerHTML = `<p>⏳ ${esc(t)}</p><p class="src">Please don't click on the page until this finishes.</p>`; };
    try {
      const v = vehicleInfo();
      step('Reading the Carfax report…');
      const cf = await readCarfax();
      step('Reading our Job History for this vehicle…');
      clickTab('Estimate');
      await waitFor(() => [...document.querySelectorAll('main button')].some((b) => T(b) === 'Maintenance'), 10000);
      const jobs = await readJobHistory();
      step('Reading the maintenance schedule…');
      const sched = await readSchedule();
      step('Back to the inspection…');
      clickTab('Inspections');
      await waitFor(() => taskRows().length > 3, 10000);
      await sleep(800);

      const maxOdo = Math.max(0, ...cf.rows.map((r) => r.miles || 0), ...jobs.map((j) => j.miles || 0));
      const state = { v, cf, jobs, sched, odo: v.odo || maxOdo, odoGuess: !v.odo };
      drawDrafts(p, state);
    } catch (e) {
      body.innerHTML = `<p>Something went wrong: ${esc(e.message || e)}</p>`;
      clickTab('Inspections');
    } finally { busy = false; }
  }

  function drawDrafts(p, st) {
    const body = p.querySelector('.body'), foot = p.querySelector('.foot'), msg = p.querySelector('.msg');
    const v = { ...st.v, odo: st.odo };
    if (st.rollback === undefined) st.rollback = findRollback(st.cf.rows);
    const cfRows = trustedRows(st.cf.rows, st.odo, st.rollback);
    if (!st.lppSys) {           // tick the BG box only for systems whose first BG service made them eligible (Plan 1 or 2)
      st.lppFound = detectLpp(st.jobs);
      st.lppSys = st.lppFound.filter((k) => (firstBg(k, st.jobs, cfRows, v) || {}).plan !== 'none');
      st.lppOn = st.lppSys.length > 0;
    }
    st.opts = st.opts || { diffF: '', diffR: '', diffT: '', trans: '', ind: '' };
    v.opts = st.opts;
    const drafts = buildDrafts(v, cfRows, st.jobs, st.sched, st.lppOn ? st.lppSys : []);
    const has = (re) => drafts.some((d) => re.test(d.text));
    const optBox = (grp, val, label) => `<label><input type="checkbox" data-opt="${grp}" value="${val}" ${st.opts[grp] === val ? 'checked' : ''}> ${label}</label>`;
    const optsHtml = [
      ...(has(/differential|transfer case/i) ? DIFF_PARTS.filter(([k]) => k !== 'diffT' || driveType(v) !== 'two').map(([k, n]) =>
        `<div><b>${n.replace(/^./, (c) => c.toUpperCase())}:</b> ${optBox(k, 'full', 'BG service')} ${optBox(k, 'drain', 'Drain and fill')}</div>`) : []),
      has(/Transmission fluid|transmission fluid/) ? `<div><b>Transmission flush:</b> ${optBox('trans', 'dip', 'Dipstick')} ${optBox('trans', 'nodip', 'No dipstick')}</div>` : '',
      !/diesel/i.test(v.engine || '') && drafts.some((d) => d.item === 'Throttle Body/Induction System') ? `<div><b>Upper induction:</b> ${optBox('ind', 'gdi', 'GDI (direct injection)')} ${optBox('ind', 'port', 'Port injection')}</div>` : '',
    ].filter(Boolean).join('');
    if (!st.recalls) st.recalls = parseRecalls(st.cf.all || st.cf.rows).map((rc) => ({ ...rc, onRO: recallOnRO(rc) }));
    const recallHtml = `<h5>🔔 Open recalls (from Carfax)</h5>` + (st.recalls.length ? st.recalls.map((rc, i) => {
      const dr = recallDraft(rc, v);
      return `<div class="rc ${rc.onRO ? '' : 'on'}" data-r="${i}">
        <label><input type="checkbox" ${rc.onRO ? '' : 'checked'}><span class="dot jih-may-rqr-attn"></span>Recall ${esc(rc.num || '')}${rc.nhtsa ? ' · NHTSA ' + esc(rc.nhtsa) : ''} → Technician Concern</label>
        <div class="src">${rc.status ? 'Status: ' + esc(rc.status) : ''}${rc.onRO ? ' · ✔ already on this RO — not ticked' : ''}</div>
        <input class="task" value="${esc(dr.task)}"><textarea>${esc(dr.text)}</textarea></div>`;
    }).join('') : `<div class="src">${st.cf.ok ? 'No open recalls on the Carfax report.' : 'Carfax wasn’t available, so recalls weren’t checked.'}</div>`)
      + `<div class="src">Carfax doesn't list every recall. For a full VIN check, use the dealer or nhtsa.gov/recalls.</div><h5>Maintenance</h5>`;
    const schedCount = new Set(st.sched.map((s) => s.service)).size;
    body.innerHTML = `
      <div class="odo"><span>Mileage used:</span><input type="text" value="${st.odo ? fmt(st.odo) : ''}">
        <span class="src">${st.odoGuess ? '⚠ No odometer on the RO — using the last mileage on record. Type the real mileage and press Enter.' : 'from the RO odometer'}</span></div>
      <div class="src">${esc(v.year + ' ' + v.make + ' ' + v.model)} ${esc(v.engine || '')}${v.drivetrain ? ' · ' + esc(v.drivetrain) : ''}<br>
        Carfax: ${st.cf.ok ? st.cf.rows.length + ' records' : 'not available'} · Our Job History: ${st.jobs.length} jobs ·
        Maintenance schedule: ${schedCount ? schedCount + ' services' : 'not found — using standard intervals'}</div>
      ${st.rollback ? `<div class="warn">⚠ <b>Mileage went backward on the Carfax</b> — ${fmt(st.rollback.fromMi)} mi (${fmtDate(st.rollback.fromDate)}) → ${fmt(st.rollback.toMi)} mi (${fmtDate(st.rollback.date)}). Possible odometer rollback or cluster replacement. Services before ${fmtDate(st.rollback.date)} are judged by date, not miles — double-check these notes.</div>` : ''}
      <div class="lpp"><label><input type="checkbox" class="lpp-on" ${st.lppOn ? 'checked' : ''}> <b>Client is on the Lifetime BG Protection Plan</b></label>
        ${st.lppOn ? `<div class="sys">${Object.entries(BG_LPP).map(([k, b]) => `<label><input type="checkbox" data-sys="${k}" ${st.lppSys.includes(k) ? 'checked' : ''}> ${b.label}${(() => {
          const f = firstBg(k, st.jobs, cfRows, v);
          return f ? ` <span class="found">first BG ${f.miles ? 'at ' + fmt(f.miles) + ' mi' : ''} ${fmtDate(f.date)} → ${esc(f.label)}</span>` : '';
        })()}</label>`).join('')}</div>
        ${(() => {
          const t = planFor(v.odo, new Date(), v);
          const derOk = t.plan === 'none' && v.odo > LPP_PLAN2_MAX && v.odo <= LPP_DER_MAX && !/diesel/i.test(v.engine || '') && !(v.year && new Date().getFullYear() - v.year > LPP_MAX_AGE_YRS);
          return `<div class="src">A first BG service today at ${v.odo ? fmt(v.odo) + ' miles' : 'this mileage'} would start: <b>${esc(t.label)}</b>${derOk ? ' — unless it starts with a BG Dynamic Engine Restoration (engine & fuel coverage, Plan 2)' : ''}.
            Plan 1 = first service by ${fmt(LPP_PLAN1_MAX)} mi · Plan 2 = ${fmt(LPP_PLAN1_MAX + 1)}–${fmt(LPP_PLAN2_MAX)} mi · up to ${fmt(LPP_DER_MAX)} mi only with a Dynamic Engine Restoration (gas). We only see BG services done at our shop.</div>`; })()}
        <div class="src">Systems with a BG service in our Job History are ticked automatically. Untick any that aren't covered.</div>` : (st.lppFound.length ? (st.lppSys.length ? '' : '<div class="src">BG services found in our Job History, but the first ones were past the plan cutoffs, so this vehicle isn\'t eligible. Tick the box to see the details.</div>') : '<div class="src">No BG services found in our Job History.</div>')}</div>
      ${optsHtml ? `<div class="opts">${optsHtml}<div class="src">Tick one in each row to change the wording below. Leave a row blank for the standard wording.</div></div>` : ''}
      ${recallHtml}
      ${drafts.map((d, i) => {
        const found = currentFinding(d.item);
        const prior = isScriptText(found);
        const tech = prior ? '' : found;
        const on = !tech;
        return `<div class="d ${on ? 'on' : ''}" data-i="${i}">
          <label><input type="checkbox" ${on ? 'checked' : ''}><span class="dot jih-${d.rating}"></span>${esc(d.item)}${d.note === 'rotation' ? ' — rotation' : ''}</label>
          ${prior ? `<div class="tech">An earlier checkover draft is on this line — it will be replaced, not doubled.</div>` : ''}
          ${tech ? `<div class="tech">Tech's finding kept: “${esc(tech.slice(0, 140))}${tech.length > 140 ? '…' : ''}” — this draft would be added below it.</div>` : ''}
          <textarea>${esc(d.text)}</textarea></div>`;
      }).join('') || '<p>No history-based items to add.</p>'}`;
    body.querySelectorAll('.d input[type=checkbox]').forEach((cb) => { cb.onchange = () => cb.closest('.d').classList.toggle('on', cb.checked); });
    body.querySelectorAll('.rc input[type=checkbox]').forEach((cb) => { cb.onchange = () => cb.closest('.rc').classList.toggle('on', cb.checked); });
    body.querySelector('.lpp-on').onchange = (e) => { st.lppOn = e.target.checked; drawDrafts(p, st); };
    body.querySelectorAll('.opts [data-opt]').forEach((cb) => { cb.onchange = () => {   // one choice per row; unticking goes back to the standard wording
      st.opts[cb.dataset.opt] = cb.checked ? cb.value : ''; drawDrafts(p, st); }; });
    body.querySelectorAll('.lpp [data-sys]').forEach((cb) => { cb.onchange = () => {
      st.lppSys = [...body.querySelectorAll('.lpp [data-sys]')].filter((x) => x.checked).map((x) => x.dataset.sys); drawDrafts(p, st); }; });
    const odoIn = body.querySelector('.odo input');
    odoIn.onkeydown = (e) => { if (e.key === 'Enter') { st.odo = num(odoIn.value); st.odoGuess = false; drawDrafts(p, st); } };
    foot.innerHTML = '<span class="msg">Read each draft — you can edit the wording here first.</span><button class="go">Add to inspection</button>';
    foot.querySelector('.go').onclick = async () => {
      const list = [];
      body.querySelectorAll('.d').forEach((el) => {
        if (!el.querySelector('input').checked) return;
        const d = drafts[+el.dataset.i];
        const found = currentFinding(d.item);
        const tech = isScriptText(found) ? '' : found;
        list.push({ item: d.item, text: el.querySelector('textarea').value.trim(), rating: d.rating, mode: tech ? 'append' : 'replace' });
      });
      // two drafts for the same line (e.g. Tires) are joined
      const merged = [];
      list.forEach((x) => { const m = merged.find((y) => y.item === x.item); if (m) { m.text += '\n' + x.text; if (RANK[x.rating] > RANK[m.rating]) m.rating = x.rating; } else merged.push({ ...x }); });
      const recs = [...body.querySelectorAll('.rc')].filter((el) => el.querySelector('input[type=checkbox]').checked)
        .map((el) => ({ task: el.querySelector('input.task').value.trim(), text: el.querySelector('textarea').value.trim() }));
      if (!merged.length && !recs.length) return;
      const go = foot.querySelector('.go'); go.disabled = true; go.textContent = 'Adding…';
      const errs = merged.length ? await writeAll(merged) : [];
      let addedRec = 0;
      for (const r of recs) {
        const e = await addTechConcern(r.task, r.text);
        if (e) { errs.push('Recall: ' + e); break; } else addedRec++;
      }
      const parts = [merged.length ? `${merged.length} inspection item${merged.length > 1 ? 's' : ''}` : '', addedRec ? `${addedRec} recall concern${addedRec > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ');
      foot.querySelector('.msg').textContent = (errs.length ? '⚠ ' + errs.join(' · ') + (parts ? ` (added ${parts})` : '') : `✔ Added ${parts}. Tekmetric saves automatically — look them over, then click Done on the inspection.`);
      go.textContent = 'Done'; go.onclick = () => p.remove(); go.disabled = false;
    };
  }

  // ---------- Measurements ----------
  // A paragraph written by an earlier Measurements run (tires, pads, rotors, plug gap)
  const MEASURE_TEXT = /^(We measured the (tread depth|spark plug gap)|The (front|rear) brake pads measure|The (front|rear) rotors (should|need)|Tire size:)/;
  const keepNonMeasure = (t) => String(t || '').trim().split(/\n\s*\n/).filter((p) => p.trim() && !MEASURE_TEXT.test(p.trim())).join('\n\n');
  const dropSize = (t) => String(t || '').trim().split(/\n\s*\n/).filter((p) => p.trim() && !/^Tire size:/.test(p.trim())).join('\n\n');
  // Tire size the tech types ("2256517", "225/65R17", "LT265/70R17", "35x12.50R20") → written the way the 🛞 Tires button reads it
  function tireSize(s) {
    s = String(s || '').toUpperCase().replace(/\s+/g, '').replace(/×/g, 'X');
    if (!s) return { txt: '', ok: true };
    let m = s.match(/^(P|LT|ST)?([1-3]\d{2})[\/-]?([2-9][05])(?:Z?R|[\/-])?(1\d|2[0-6])(\.5)?(LT)?$/);
    if (m) return { txt: `${m[1] || ''}${m[2]}/${m[3]}R${m[4]}${m[5] || ''}${m[6] && !m[1] ? 'LT' : ''}`, ok: true };
    m = s.match(/^(2[6-9]|3\d|4[0-4])X(\d{1,2}(?:\.\d{1,2})?)(?:Z?R|-)?(1[4-9]|2\d)(\.5)?(LT)?$/);
    if (m) { let w = m[2]; if (/^\d+\.\d$/.test(w)) w += '0'; return { txt: `${m[1]}X${w}R${m[3]}${m[4] || ''}LT`, ok: true }; }
    return { txt: s, ok: false };
  }
  function judgeTires(t) {      // t: {LF,RF,LR,RR} in 32nds
    const pos = { LF: 'left front', RF: 'right front', LR: 'left rear', RR: 'right rear' };
    const have = Object.entries(t).filter(([, x]) => x !== null && !isNaN(x));
    if (!have.length) return null;
    const list = have.map(([k, x]) => `${k} ${x}/32"`).join(', ');
    const bad = have.filter(([, x]) => x <= TIRE_RED_32), low = have.filter(([, x]) => x > TIRE_RED_32 && x <= TIRE_YELLOW_32);
    const soon = have.filter(([, x]) => x > TIRE_YELLOW_32 && x <= TIRE_SOON_32);
    const soonTxt = () => soon.length ? ` ${names(soon).replace(/^./, (c) => c.toUpperCase())} ${soon.length > 1 ? 'are' : 'is'} at ${TIRE_SOON_32}/32" and getting low, so we recommend planning to replace ${soon.length > 1 ? 'them' : 'it'} soon.` : '';
    const names = (arr) => {
      const ks = arr.map(([k]) => k).sort().join(',');
      if (ks === 'LF,LR,RF,RR') return 'all four tires';
      if (ks === 'LF,RF') return 'both front tires';
      if (ks === 'LR,RR') return 'both rear tires';
      return arr.map(([k]) => 'the ' + pos[k] + ' tire').join(' and ');
    };
    let text, rating;
    if (bad.length) {
      rating = 'rqr-attn';
      text = `We measured the tread depth on your tires: ${list}. Tires at ${TIRE_RED_32}/32" or less are worn out — they don't grip well on wet roads and take longer to stop. We recommend replacing ${names(bad)}${low.length ? `, and ${names(low)} as well since ${low.length > 1 ? 'they are' : 'it is'} at ${TIRE_YELLOW_32}/32"` : ''}.${soonTxt()}`;
    } else if (low.length) {
      rating = 'may-rqr-attn';
      text = `We measured the tread depth on your tires: ${list}. At ${TIRE_YELLOW_32}/32", ${names(low)} ${low.length > 1 ? 'are' : 'is'} near the end of ${low.length > 1 ? 'their' : 'its'} life and won't grip as well on wet roads. We recommend replacing ${names(low)}.${soonTxt()}`;
    } else if (soon.length) {
      rating = 'may-rqr-attn';
      text = `We measured the tread depth on your tires: ${list}.${soonTxt()}`;
    } else {
      rating = 'good';
      text = `We measured the tread depth on your tires: ${list}. Your tires have good tread left.`;
    }
    const vals = have.map(([, x]) => x);
    if (Math.max(...vals) - Math.min(...vals) >= 3 && !bad.length) text += ' The tread is wearing unevenly, so we recommend a tire rotation to help them wear evenly.';
    return { item: 'Tires', rating, text };
  }
  // rotor: '' | 'resurface' | 'replace' — the tech's call from the Quick Measurements checkboxes
  function judgePads(axle, mm, rotor) {
    const hasMm = !(mm === null || mm === undefined || isNaN(mm));
    if (!hasMm && !rotor) return null;
    const item = axle === 'front' ? 'Front Brakes' : 'Rear Brakes';
    const rotWords = rotor === 'replace' ? 'replacing' : 'resurfacing';
    const why = (also) => rotor === 'replace'
      ? `The ${axle} rotors ${also ? 'also ' : ''}need to be replaced, so the brakes have a smooth, flat surface for quiet, even stopping.`
      : `The ${axle} rotors should ${also ? 'also ' : ''}be resurfaced, so the brakes have a smooth, flat surface for quiet, even stopping.`;
    const rotWhy = why(true);
    if (!hasMm) return { item, rating: 'may-rqr-attn', text: `${why(false)} We recommend ${rotWords} the ${axle} rotors.` };
    const shown = `${mm} mm`;
    const padsAnd = rotor === 'replace' ? `the ${axle} brake pads and rotors` : rotor ? `the ${axle} brake pads and resurfacing the ${axle} rotors` : `the ${axle} brake pads`;
    const extra = rotor ? ' ' + rotWhy : '';
    const newRotors = rotor === 'replace';   // rotors are being replaced anyway, so don't warn about damaging them
    if (mm <= PAD_RED_MM) return { item, rating: 'rqr-attn', text: `The ${axle} brake pads measure ${shown}. They are nearly worn through and can start grinding metal-on-metal at any time, which ${newRotors ? '' : 'damages the rotors and '}reduces stopping power.${extra} We recommend replacing ${padsAnd} right away.` };
    if (mm <= PAD_YELLOW_MM) return { item, rating: 'may-rqr-attn', text: `The ${axle} brake pads measure ${shown}. Pads this thin have very little life left${newRotors ? '' : ', and waiting too long can damage the rotors'}.${extra} We recommend replacing ${padsAnd}.` };
    if (rotor) return { item, rating: 'may-rqr-attn', text: `The ${axle} brake pads measure ${shown} and have good life left. ${rotWhy} We recommend ${rotWords} the ${axle} rotors.` };
    return { item, rating: 'good', text: `The ${axle} brake pads measure ${shown} and are in good shape.` };
  }
  function judgePlugs(gap, spec) {
    if (gap === null || isNaN(gap)) return null;
    if (spec && !isNaN(spec)) {
      const over = gap - spec;
      if (over >= PLUG_GAP_WORN_IN) return { item: 'Spark Plugs/Ignition Wires', rating: 'may-rqr-attn', text: `We measured the spark plug gap at ${gap.toFixed(3)}" — the spec is ${spec.toFixed(3)}". The gap grows as the plugs wear, which makes the ignition work harder and can cause misfires and lower fuel economy. We recommend replacing the spark plugs.` };
      return { item: 'Spark Plugs/Ignition Wires', rating: 'good', text: `We measured the spark plug gap at ${gap.toFixed(3)}" (spec ${spec.toFixed(3)}"), which is within spec.` };
    }
    return { item: 'Spark Plugs/Ignition Wires', rating: '', text: `We measured the spark plug gap at ${gap.toFixed(3)}".` };
  }

  function openMeasure() {
    const p = panel('📏 Quick Measurements');
    const body = p.querySelector('.body'), foot = p.querySelector('.foot');
    const saved = (() => { try { return JSON.parse(sessionStorage.getItem('jih-m-' + location.pathname) || '{}'); } catch { return {}; } })();
    const inp = (id, ph) => `<input id="${id}" inputmode="decimal" placeholder="${ph || ''}" value="${saved[id] ?? ''}">`;
    const cb = (id, label) => `<label class="rot"><input type="checkbox" id="${id}" ${saved[id] === true ? 'checked' : ''}> ${label}</label>`;
    body.innerHTML = `
      <h4>Tire tread (32nds)</h4>
      <div class="grid"><span></span><span class="h">LF</span><span class="h">RF</span><span class="h">LR</span><span class="h">RR</span>
        <span>Tread</span>${inp('tLF')}${inp('tRF')}${inp('tLR')}${inp('tRR')}
        <span>Tire size</span><input id="tSz" class="sz" placeholder="225/65R17" value="${esc(saved.tSz ?? '')}"><span class="szok"></span></div>
      <h4>Brake pads (mm)</h4>
      <div class="grid"><span></span><span class="h">Front</span><span class="h">Rear</span><span></span><span></span>
        <span>Pads</span>${inp('pF')}${inp('pR')}<span></span><span></span></div>
      <div class="rots"><b>Rotors:</b>
        Front ${cb('rFs', 'resurface')} ${cb('rFr', 'replace')} &nbsp;·&nbsp;
        Rear ${cb('rRs', 'resurface')} ${cb('rRr', 'replace')}</div>
      <h4>Spark plugs (inches)</h4>
      <div class="grid"><span></span><span class="h">Measured</span><span class="h">Spec</span><span></span><span></span>
        <span>Gap</span>${inp('gM', '.044')}${inp('gS', '.044')}<span></span><span></span></div>
      <div class="src">Tires: ${TIRE_RED_32}/32" or less = red, ${TIRE_YELLOW_32}/32" = yellow (both recommend replacement), ${TIRE_SOON_32}/32" = yellow (replace soon).
        Pads: ${PAD_RED_MM} mm or less = red (replace now), ${PAD_YELLOW_MM} mm = yellow (recommend replacement).
        Leave anything blank to skip it.</div>
      <div id="jih-prev"></div>`;
    const val = (id) => { const t = body.querySelector('#' + id).value.trim(); return t === '' ? null : parseFloat(t.replace(/^\./, '0.')); };
    let results = [];
    const preview = () => {
      const data = {}; body.querySelectorAll('input[id]').forEach((i) => { data[i.id] = i.type === 'checkbox' ? i.checked : i.value; });
      const rot = (axle) => body.querySelector(`#r${axle}r`).checked ? 'replace' : body.querySelector(`#r${axle}s`).checked ? 'resurface' : '';
      try { sessionStorage.setItem('jih-m-' + location.pathname, JSON.stringify(data)); } catch {}
      // tire size: goes on the Tires line ("Tire size: 225/65R17."), so the advisor's 🛞 Tires button finds it on any computer
      const sz = tireSize(body.querySelector('#tSz').value);
      body.querySelector('.szok').textContent = sz.txt ? (sz.ok ? '✔ ' + sz.txt : '⚠ check the size') : '';
      let tire = judgeTires({ LF: val('tLF'), RF: val('tRF'), LR: val('tLR'), RR: val('tRR') });
      if (sz.txt) {
        if (tire) tire.text += `\n\nTire size: ${sz.txt}.`;
        else tire = { item: 'Tires', rating: '', text: `Tire size: ${sz.txt}.`, sizeOnly: true };
      }
      results = [
        tire,
        judgePads('front', val('pF'), rot('F')),
        judgePads('rear', val('pR'), rot('R')),
        judgePlugs(val('gM'), val('gS')),
      ].filter(Boolean);
      body.querySelector('#jih-prev').innerHTML = results.map((r, i) => {
        const tech = (r.sizeOnly ? dropSize : keepNonMeasure)(currentFinding(r.item));
        return `<div class="d on" data-i="${i}"><label><input type="checkbox" checked><span class="dot jih-${r.rating}"></span>${esc(r.item)}</label>
          ${tech ? `<div class="tech">Tech's finding kept: “${esc(tech.slice(0, 120))}${tech.length > 120 ? '…' : ''}” — the measurement goes below it.</div>` : ''}
          <textarea>${esc(r.text)}</textarea></div>`;
      }).join('');
    };
    body.querySelectorAll('.grid input').forEach((i) => { i.oninput = preview; });
    // resurface / replace are either-or for each axle
    body.querySelectorAll('.rots input').forEach((i) => {
      i.onchange = () => {
        if (i.checked) { const other = body.querySelector('#' + i.id.slice(0, 2) + (i.id.endsWith('s') ? 'r' : 's')); if (other) other.checked = false; }
        preview();
      };
    });
    preview();
    foot.innerHTML = '<span class="msg">Ratings are set from the measurements.</span><button class="go">Add to inspection</button>';
    foot.querySelector('.go').onclick = async () => {
      const list = [];
      body.querySelectorAll('#jih-prev .d').forEach((el) => {
        if (!el.querySelector('input').checked) return;
        const r = results[+el.dataset.i];
        const keep = r.sizeOnly ? dropSize : keepNonMeasure;   // size only: keep an earlier tread write-up, just swap the size
        list.push({ item: r.item, text: el.querySelector('textarea').value.trim(), rating: r.rating, keep, mode: keep(currentFinding(r.item)) ? 'append' : 'replace' });
      });
      if (!list.length) return;
      list.forEach((x) => { if (x.rating) x.mode = x.mode === 'append' ? 'append-measure' : 'measure'; });
      const go = foot.querySelector('.go'); go.disabled = true; go.textContent = 'Adding…';
      if (!(await enterEdit())) { foot.querySelector('.msg').textContent = '⚠ Couldn’t open the inspection for editing — if it’s marked Completed, un-complete it first.'; go.disabled = false; go.textContent = 'Add to inspection'; return; }
      const errs = [];
      for (const x of list) {
        const tr = findRow(x.item);
        if (!tr) { errs.push(`“${x.item}” isn't on this inspection`); continue; }
        const ta = tr.querySelector('textarea[name=finding]');
        // drop an earlier Measurements write-up on this line, so running it again replaces it instead of doubling it
        const old = x.keep(ta ? ta.value : '');
        if (ta) setTextarea(ta, old && x.mode.startsWith('append') ? `${old}\n\n${x.text}` : x.text);
        await sleep(400);
        if (x.rating) clickRating(findRow(x.item) || tr, x.rating);     // the measurement decides the rating
        await sleep(500);
      }
      foot.querySelector('.msg').textContent = errs.length ? '⚠ ' + errs.join(' · ') : `✔ Added ${list.length} item${list.length > 1 ? 's' : ''}. Tekmetric saves automatically — click Done on the inspection when finished.`;
      go.textContent = 'Done'; go.onclick = () => p.remove(); go.disabled = false;
    };
  }

  // ================= PHOTO CHECK (v2.21) =================
  // When a tech clicks "Mark Complete" on an inspection, every line rated yellow or red must have a picture.
  // If one doesn't, the click is stopped and a big flashing banner names each line. Closing the banner (✕) is the
  // bypass: the next "Mark Complete" on that inspection goes through. Pure DOM check (works walled off from the page).
  const PHOTO_RATINGS = { 'may-rqr-attn': 'yellow', 'rqr-attn': 'red' };
  const photoBypass = new WeakSet();          // inspections whose banner the tech closed
  function rowRating(tr) {                    // view mode shows only the chosen rating; edit mode shows all four
    const svgs = [...tr.querySelectorAll('svg[data-testid="good"],svg[data-testid="may-rqr-attn"],svg[data-testid="rqr-attn"],svg[data-testid="na"]')];
    if (svgs.length === 1) return svgs[0].getAttribute('data-testid');
    return svgs.length ? currentRating(tr) : '';
  }
  function rowName(tr) {
    const td = tr.querySelector('td');
    return (T(td).split('\n').map((s) => s.trim()).find(Boolean) || 'An inspection line').replace(/\s*Add finding$/, '');
  }
  function rowHasPhoto(tr) {
    return !!tr.querySelector('[data-testid^="thumbnail-task-"], img[data-testid="s3-image"], video');
  }
  function missingPhotos(insp) {
    return [...insp.querySelectorAll('[data-testid^="inspection-task-row-"]')]
      .map((tr) => ({ tr, rating: rowRating(tr) }))
      .filter((x) => PHOTO_RATINGS[x.rating] && !rowHasPhoto(x.tr))
      .map((x) => ({ name: rowName(x.tr), color: PHOTO_RATINGS[x.rating] }));
  }
  function showPhotoBanner(insp, list) {
    let b = document.getElementById('jih-photo');
    if (!b) {
      if (!document.getElementById('jih-photo-css')) {
        const st = document.createElement('style'); st.id = 'jih-photo-css';
        st.textContent = `
          #jih-photo { position: fixed; top: 70px; left: 50%; transform: translateX(-50%); z-index: 2147483000; width: min(760px, 92vw);
            max-height: 70vh; overflow: auto; background: #d32f2f; color: #fff; border: 6px solid #ffeb3b; border-radius: 14px;
            box-shadow: 0 10px 40px rgba(0,0,0,.5); padding: 18px 54px 18px 22px; font: 700 20px/1.35 system-ui, sans-serif;
            animation: jih-flash 0.8s steps(1) infinite; }
          @keyframes jih-flash { 50% { background: #ffeb3b; color: #b71c1c; border-color: #d32f2f; } }
          #jih-photo h2 { margin: 0 0 10px; font-size: 28px; }
          #jih-photo ul { margin: 0 0 10px; padding-left: 24px; } #jih-photo li { margin: 4px 0; }
          #jih-photo .x { position: absolute; top: 8px; right: 10px; background: rgba(0,0,0,.35); color: #fff; border: 0;
            border-radius: 50%; width: 38px; height: 38px; font-size: 22px; cursor: pointer; }
          #jih-photo .note { font-size: 15px; font-weight: 500; }`;
        document.head.appendChild(st);
      }
      b = document.createElement('div'); b.id = 'jih-photo'; b.setAttribute('role', 'alert');
      document.body.appendChild(b);
    }
    b._insp = insp;
    b.innerHTML = `<button class="x" title="Close (then Mark Complete will go through)">✕</button>
      <h2>📷 Pictures missing!</h2>
      <ul>${list.map((x) => `<li>${esc(x.name)} (${x.color}) is missing a picture.</li>`).join('')}</ul>
      <div>Go back and add a picture before completing this inspection.</div>
      <div class="note">Every yellow or red line needs a picture. Closing this box (✕) lets you complete it anyway.</div>`;
    b.querySelector('.x').onclick = () => { photoBypass.add(insp); b.remove(); clearInterval(b._t); };
    clearInterval(b._t);
    b._t = setInterval(() => {               // photos added (or lines re-rated) → banner goes away by itself
      if (!document.body.contains(b)) return clearInterval(b._t);
      const left = b._insp && document.body.contains(b._insp) ? missingPhotos(b._insp) : [];
      if (!left.length) { b.remove(); clearInterval(b._t); return; }
      if (left.length !== list.length) showPhotoBanner(b._insp, left);
    }, 1000);
  }
  document.addEventListener('click', (e) => {
    if (!onInspection()) return;
    const btn = e.target.closest && e.target.closest('button');
    if (!btn || !/^\s*Mark Complete\s*$/i.test(T(btn))) return;
    const insp = btn.closest('[data-testid="inspection-table"]');
    if (!insp) return;
    if (photoBypass.has(insp)) { photoBypass.delete(insp); return; }   // tech closed the banner: let it through once
    const list = missingPhotos(insp);
    if (!list.length) return;                                         // all good: Tekmetric completes as usual
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    showPhotoBanner(insp, list);
  }, true);

  // exposed for testing in the console (read-only helpers)
  window.__jih = { missingPhotos, showPhotoBanner, parseRecalls, recallDraft, isScriptText, vehicleInfo, readCarfax, readJobHistory, readSchedule, buildDrafts, judgeTires, judgePads, judgePlugs, intervalFromSchedule, findRow, driveType, findRollback, trustedRows, drawDrafts, panel };

  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  TV Mode  —  from tekmetric-tv-mode.user.js v3.19 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('tvmode', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

(function () {
  'use strict';
  if (window.top !== window) return; // don't run inside the hidden report frames

  // ================= SETTINGS =================
  const JOB_ZOOM        = 1.3;   // Job Board size (1 = normal)
  const TECH_ZOOM_MAX   = 1.6;   // Tech Board: biggest size allowed (1 = normal). It auto-sizes to fit every column on screen.
  const TECH_COL_PX     = 235;   // room one column needs at normal size — lower = bigger text but tighter cards
  const HIDE_EMPTY_UNASSIGNED = true; // hide the "No Tech Assigned" column when it has no jobs
  const COMPACT_TILES   = true;  // TV: shorter two-column vehicle tiles (RO#, initials and plate on the right) so more fit on screen
  const HIDE_PRICES     = true;  // hide $ amounts on cards
  const HIDE_PHONES     = true;  // hide client phone numbers
  const AUTO_SCROLL_SEC = 8;     // scroll long columns every X seconds (0 = off)
  const REFRESH_MIN     = 5;     // reload the board every X minutes (0 = off)
  // Auto-flip: which screens to cycle through, and minutes on each. Remove a line to leave it out.
  // Set ROTATE = {} to turn auto-flip off.
  // The Tech Board now shows the hours too, so no flipping is needed (all 0).
  const ROTATE = {
    tech:  0,    // Tech Board (with hours)
    hours: 0,    // big Tech Hours screen
    // job: 2,   // Job Board
  };
  const CHECK_MIN       = 15;    // safety re-check of hours every X minutes (also re-checks when an RO leaves the Tech Board)
  const RO_LEFT_DELAY_SEC = 20;  // wait this long after an RO leaves the board before tallying (lets Tekmetric post it)
  const WEEKLY_GOAL_HRS = 40;    // billed hours per tech per week for the bonus
  const TECH_GOALS      = {};    // optional per-tech goals, e.g. { 'TJ SOOTS': 35 }
  const SHOP_GOAL_HRS   = 160;   // shop billed hours for the Monday lunch
  // Shop Board (sticky notes on the right of the TV Tech Board)
  const NOTES_SHEET_ID  = '1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g'; // Google Sheet "Shop TV Board"
  const NOTES_MIN       = 5;     // check the sheet for new notes every X minutes
  // Announcements: chime + say the tech's name when a new vehicle lands in their Tech Board column
  const ANNOUNCE        = true;  // false = no sound at all
  const SAY_VEHICLE     = true;  // also say the year/make/model
  const CHIME           = true;  // play the two-tone chime first
  const VOICE_RATE      = 0.95;  // speaking speed (1 = normal)
  const VOICE_NAME      = 'Google US English';  // Chrome's US female voice ('' = auto). Or part of a voice name: 'Google US English', 'Zira', 'David', 'Mark',
                                 // 'UK English Female', 'UK English Male'. The 🗣 Voice button on the TV overrides this.
  const VOICE_VOLUME    = 1;     // 0 to 1 (the TV's own volume still applies)
  const QUIET_BEFORE    = 7;     // no announcements before 7 AM ...
  const QUIET_AFTER     = 19;    // ... or after 7 PM (24-hour clock)
  const SHOP_NAMES      = { '10130': 'SAR1 · Longview', '12649': 'SAR2 · Tyler' }; // shop id -> name on the TV bar
  // ============================================

  const KEY = 'jms-tv-mode';
  const page = () => /\/tech-board/.test(location.pathname) ? 'tech'
                   : /\/repair-orders\/?$/.test(location.pathname) ? 'job'   // the Job Board only — not an open RO
                   : /\/reports\/employee\/tech-hours\/?$/.test(location.pathname) ? 'hours' : null;
  const NEXT = { job: 'tech', tech: 'hours', hours: 'job' };
  const NAMES = { job: 'Job Board', tech: 'Tech Board', hours: 'Tech Hours' };
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1];
  const urlFor = (p) => p === 'tech' ? `/admin/shop/${shopId()}/tech-board`
    : p === 'hours' ? `/admin/shop/${shopId()}/reports/employee/tech-hours`
    : `/admin/shop/${shopId()}/repair-orders?view=column&board=ACTIVE&page=0`;
  let on = localStorage.getItem(KEY) === '1';

  const css = document.createElement('style');
  css.textContent = `
    html.jms-tv header, html.jms-tv nav, html.jms-tv .jms-tv-hide,
    html.jms-tv [data-testid="job-board-header"],
    html.jms-tv [data-testid="ro-card-more-options"],
    html.jms-tv button.bg-v2-orange-500 { display: none !important; }
    html.jms-tv-job main  { zoom: ${JOB_ZOOM}; }
    html.jms-tv-tech main { zoom: var(--jms-tz, 1.25); }
    html.jms-tv .jms-tv-top { padding-top: 0 !important; height: calc(100vh - 34px) !important; }
    html.jms-tv .jms-tv-wide { width: 100% !important; max-width: none !important; height: calc((100vh - 34px) / var(--jms-tz, 1.25)) !important; }
    html.jms-tv .jms-tv-col { flex: 1 1 0 !important; min-width: 0 !important; }
    html.jms-tv .jms-tv-col .max-w-60 { max-width: none !important; }
    body.jms-tv-body { padding-top: 34px; }
    #jms-tv-ctl { position: fixed; z-index: 99999; left: 10px; bottom: 10px; display: flex; gap: 6px; opacity: .55; }
    #jms-tv-ctl:hover { opacity: 1; }
    #jms-tv-ctl button { padding: 6px 12px; border-radius: 8px; border: 0; background: #1e2a30; color: #fff;
      font: 600 13px sans-serif; cursor: pointer; }
    html.jms-tv-hours main { visibility: hidden !important; }
    #jms-hrs { display: none; }
    html.jms-tv-hours #jms-hrs { display: block; position: fixed; z-index: 99990; top: 34px; left: 0; right: 0; bottom: 0;
      background: #eef2f4; padding: 28px 40px; overflow: hidden; font-family: Inter, Roboto, sans-serif; color: #1e2a30; }
    #jms-hrs .hd { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 22px; }
    #jms-hrs .hd h1 { margin: 0; font-size: 44px; font-weight: 800; }
    #jms-hrs .hd .sub { font-size: 24px; color: #5b6b73; }
    #jms-hrs .grid { display: grid; gap: 22px; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); }
    #jms-hrs .card { background: #fff; border-radius: 16px; padding: 24px 28px; box-shadow: 0 2px 6px rgba(0,0,0,.08); }
    #jms-hrs .name { font-size: 30px; font-weight: 700; display: flex; justify-content: space-between; }
    #jms-hrs .rank { color: #e8642c; }
    #jms-hrs .big { font-size: 84px; font-weight: 800; line-height: 1.05; margin: 10px 0 4px; }
    #jms-hrs .big small { font-size: 30px; font-weight: 600; color: #5b6b73; }
    #jms-hrs .jobs { font-size: 22px; color: #5b6b73; }
    #jms-hrs .barw { height: 18px; background: #e3e9ec; border-radius: 9px; margin-top: 16px; overflow: hidden; }
    #jms-hrs .bar { height: 100%; border-radius: 9px; background: #2f80ed; }
    #jms-hrs .bar.done { background: #27ae60; }
    #jms-hrs .goal { font-size: 18px; color: #5b6b73; margin-top: 6px; }
    #jms-hrs .shop { background: #1e2a30; color: #fff; border-radius: 16px; padding: 18px 28px; margin-bottom: 22px; }
    #jms-hrs .shop .row { display: flex; justify-content: space-between; align-items: baseline; gap: 24px; }
    #jms-hrs .shop .lbl { font-size: 26px; font-weight: 700; }
    #jms-hrs .shop .nums { font-size: 26px; } #jms-hrs .shop .nums b { font-size: 44px; }
    #jms-hrs .shop .barw { background: #3a4a52; height: 22px; border-radius: 11px; }
    #jms-hrs .shop .msg { font-size: 24px; margin-top: 8px; font-weight: 600; }
    @keyframes jmsGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(39,174,96,.7); } 50% { box-shadow: 0 0 28px 8px rgba(39,174,96,.9); } }
    #jms-hrs .shop.win { background: linear-gradient(90deg, #1e8449, #27ae60, #1e8449); animation: jmsGlow 2s ease-in-out infinite; }
    #jms-hrs .shop.win .msg { font-size: 34px; font-weight: 800; }
    #jms-hrs .shop.win .barw { background: #1b6e3c; }
    #jms-hrs .shop.win .bar { background: #f7c948; }
    #jms-hrs .two { display: flex; gap: 28px; margin: 8px 0 2px; }
    #jms-hrs .two div { display: flex; flex-direction: column; }
    #jms-hrs .two b { font-size: 64px; font-weight: 800; line-height: 1.05; }
    #jms-hrs .two .tot2 b { color: #8696a0; }
    #jms-hrs .two span { font-size: 20px; color: #5b6b73; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
    #jms-hrs .zero { font-size: 19px; color: #5b6b73; }
    #jms-hrs .bonus { color: #27ae60; font-weight: 800; }
    #jms-hrs .wait { font-size: 18px; color: #8696a0; }
    /* Tech Board + hours */
    #jms-goal { display: none; }
    html.jms-tv-tech #jms-goal { display: flex; position: fixed; z-index: 99997; top: 34px; left: 0; right: 0; height: 46px;
      align-items: center; gap: 22px; padding: 0 18px; background: #263238; color: #fff; font: 700 21px Inter, Roboto, sans-serif; }
    #jms-goal .gb { flex: 1; height: 14px; background: #3a4a52; border-radius: 7px; overflow: hidden; }
    #jms-goal .gb div { height: 100%; background: #2f80ed; border-radius: 7px; }
    #jms-goal b { font-size: 26px; font-weight: 800; }
    #jms-goal .msg { white-space: nowrap; }
    html.jms-tv-tech #jms-goal.win { background: linear-gradient(90deg, #1e8449, #27ae60, #1e8449); animation: jmsGlow 2s ease-in-out infinite; }
    html.jms-tv-tech #jms-goal.win .gb { background: #1b6e3c; } html.jms-tv-tech #jms-goal.win .gb div { background: #f7c948; }
    html.jms-tv-tech body.jms-tv-body { padding-top: 80px; }
    html.jms-tv-tech .jms-tv-wide { height: calc((100vh - 80px) / var(--jms-tz, 1.25)) !important; }
    .jms-colhrs { padding: 6px 8px 8px; border-bottom: 1px solid #e3e9ec; background: #fff; font-family: Inter, Roboto, sans-serif; }
    .jms-colhrs .n { display: flex; gap: 14px; align-items: baseline; }
    .jms-colhrs .n b { font-size: 26px; font-weight: 800; color: #111; }
    .jms-colhrs .n .t b { color: #455a64; font-size: 21px; }
    .jms-colhrs .n span { font-size: 12px; color: #37474f; font-weight: 800; text-transform: uppercase; margin-left: 3px; }
    .jms-colhrs .cb { height: 7px; background: #e3e9ec; border-radius: 4px; margin-top: 5px; overflow: hidden; }
    .jms-colhrs .cb div { height: 100%; background: #2f80ed; }
    .jms-colhrs .cb div.done { background: #27ae60; }
    .jms-colhrs .g { font-size: 14px; color: #37474f; font-weight: 600; margin-top: 3px; }
    .jms-colhrs .g.bonus { color: #27ae60; font-weight: 800; }
    /* Shop Board: its own column on the Tech Board, same width as a tech column */
    .jms-notes-col { flex: 1 1 0 !important; min-width: 0; display: flex; flex-direction: column; height: 100%;
      background: #33414a; background-image: radial-gradient(rgba(255,255,255,.05) 1px, transparent 1px); background-size: 14px 14px;
      font-family: Inter, Roboto, sans-serif; border-left: 1px solid #263238; }
    .jms-notes-col .nh { flex: 0 0 32px; display: flex; align-items: center; padding: 0 8px; background: #263238; color: #fff;
      font-size: 15px; font-weight: 700; }
    .jms-notes-col .nl { flex: 1; overflow: hidden; padding: 14px 10px 10px; }
    .jms-notes-col .note { position: relative; border-radius: 4px; padding: 11px 12px 8px; margin-bottom: 12px; color: #1e2a30;
      box-shadow: 0 3px 8px rgba(0,0,0,.35); font-size: 18px; font-weight: 700; line-height: 1.3; white-space: pre-wrap; overflow-wrap: anywhere; }
    .jms-notes-col .note:nth-child(odd) { transform: rotate(-1deg); } .jms-notes-col .note:nth-child(even) { transform: rotate(1deg); }
    .jms-notes-col .pin { position: absolute; top: -6px; left: 50%; width: 11px; height: 11px; border-radius: 50%; background: #e53935; box-shadow: 0 2px 3px rgba(0,0,0,.4); }
    .jms-notes-col .ft { font-size: 12px; color: #37474f; font-weight: 700; margin-top: 6px; text-transform: uppercase; letter-spacing: .04em; }
    #jms-tv-msg { font-size: 14px; color: #ffd1d1; font-weight: 600; }
    /* Compact vehicle tiles on the TV Tech Board: two columns
       left = status label, client, vehicle      right = RO#, tech initials under it, plate/color on the vehicle line */
    html.jms-tv-tech.jms-compact main .max-w-60 > div { display: grid !important; grid-template-columns: minmax(0,1fr) auto; grid-template-areas: "lab ro" "cus ro" "veh veh" "chp chp";
      column-gap: 8px !important; row-gap: 3px !important; align-items: center; padding: 7px 10px !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(1) { grid-area: ro; width: auto !important; display: flex; flex-direction: column-reverse; align-items: flex-end; justify-content: center; gap: 3px; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(1) [class*="-space-x-1"] { margin-left: 0 !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(2) { grid-area: lab; width: auto !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(3) { grid-area: cus; min-width: 0; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(3) > button:not(:has(svg[class*="text-red"])) { display: none !important; }   /* keep the red chair (client waiting) */
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(3) > button { height: auto !important; width: auto !important; padding: 0 4px 0 0 !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(3) > div { font-weight: 700; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(4) { grid-area: veh; min-width: 0; width: 100%; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(4) > div { width: 100%; min-width: 0; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(4) svg { display: none !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(4) .whitespace-normal { display: flex !important; flex-wrap: wrap !important; justify-content: space-between; align-items: baseline;
      column-gap: 8px; row-gap: 0; width: 100%; max-width: 100%; white-space: normal !important; overflow: hidden !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(4) .whitespace-normal > div { flex: none; margin-left: auto; font-size: .85em; color: #455a64 !important;
      white-space: nowrap !important; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(4) .whitespace-normal > div:empty { display: none; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(5) { grid-area: chp; width: 100%; flex-wrap: wrap; gap: 6px !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(5) button { height: auto !important; min-height: 0 !important; padding: 2px 8px !important; }
    html.jms-tv-tech.jms-compact main .max-w-60 > div > div:nth-child(5) button div { flex-direction: row !important; align-items: baseline; gap: 4px; }
    html.jms-tv-tech.jms-compact main [class*="my-2"] { margin-top: 4px !important; margin-bottom: 4px !important; }
    /* TV readability: crisper, darker, bolder text in TV mode */
    html.jms-tv, html.jms-tv * { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
    html.jms-tv-tech main .text-v2-shade-300, html.jms-tv-tech main .text-v2-shade-400, html.jms-tv-tech main .text-shade-400,
    html.jms-tv-tech main .text-v2-shade-700 { color: #263238 !important; }
    html.jms-tv-tech main .max-w-60 { color: #111 !important; }
    html.jms-tv-tech main .max-w-60 .text-label-normal, html.jms-tv-tech main [data-testid="repair-order-label"] { font-weight: 700 !important; }
    html.jms-tv-tech main .horizontalScrollGradient > div:not(.jms-notes-col) > div:first-child { color: #111 !important; font-weight: 700 !important; }
    /* keep card buttons from getting cut off in narrower columns, and no sideways scrollbar */
    html.jms-tv-tech .jms-tv-col .max-w-60 .flex.gap-2 { flex-wrap: wrap; }
    html.jms-tv-tech body { overflow-x: hidden; }
    html.jms-tv-tech main .horizontalScrollGradient { overflow-x: hidden !important; }
    #jms-edit { position: fixed; inset: 0; z-index: 100000; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; font-family: Inter, Roboto, sans-serif; }
    #jms-edit .box { background: #fff; border-radius: 12px; padding: 22px; width: 560px; max-height: 80vh; overflow: auto; }
    #jms-edit h3 { margin: 0 0 6px; font-size: 22px; } #jms-edit p { margin: 0 0 14px; color: #5b6b73; font-size: 14px; }
    #jms-edit .row { display: flex; gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid #eee; font-size: 16px; }
    #jms-edit .row span { flex: 1; } #jms-edit .row small { color: #8696a0; }
    #jms-edit input[type=text] { flex: 1; font-size: 16px; padding: 8px; } #jms-edit input[type=date] { font-size: 15px; padding: 7px; }
    #jms-edit button { font-size: 15px; padding: 8px 14px; border-radius: 6px; border: 0; background: #1e2a30; color: #fff; cursor: pointer; }
    #jms-edit button.x { background: #e53935; padding: 4px 10px; }
    #jms-tv-bar { display: none; }
    html.jms-tv #jms-tv-bar { display: flex; position: fixed; z-index: 99998; top: 0; right: 0; left: 0;
      height: 34px; align-items: center; justify-content: space-between; padding: 0 16px;
      background: #1e2a30; color: #fff; font: 700 19px Inter, Roboto, sans-serif; }
  `;
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.id = 'jms-tv-bar';
  bar.innerHTML = '<span id="jms-tv-shop"></span><span id="jms-tv-msg"></span><span id="jms-tv-clock"></span>';
  document.body.appendChild(bar);

  const goal = document.createElement('div');
  goal.id = 'jms-goal';
  document.body.appendChild(goal);

  const notesEl = document.createElement('div');   // placed as the last column of the Tech Board when there are notes
  notesEl.id = 'jms-notes';
  notesEl.className = 'jms-notes-col';

  const hrs = document.createElement('div');
  hrs.id = 'jms-hrs';
  document.body.appendChild(hrs);

  const ctl = document.createElement('div');
  ctl.id = 'jms-tv-ctl';
  document.body.appendChild(ctl);
  const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };   // skip no-change writes
  const OURS = '#jms-tv-bar,#jms-goal,#jms-hrs,#jms-notes,#jms-tv-ctl,#jms-edit,#jms-sound,.jms-colhrs';

  // The Technician Hours report remembers its last date range (e.g. Year to date).
  // In TV mode, force it to "This week" and put the old setting back on Exit TV.
  const PREF = 'report-duration-preference', SAVED = 'jms-tv-saved-report-pref';
  function forceThisWeek() {
    try {
      const cur = localStorage.getItem(PREF);
      if (cur === 'THIS_WEEK') return false;
      if (localStorage.getItem(SAVED) === null) localStorage.setItem(SAVED, cur || '');
      localStorage.setItem(PREF, 'THIS_WEEK');
      return true;
    } catch { return false; }
  }
  function restoreReportPref() {
    try {
      const old = localStorage.getItem(SAVED);
      if (old === null) return;
      if (old) localStorage.setItem(PREF, old); else localStorage.removeItem(PREF);
      localStorage.removeItem(SAVED);
    } catch {}
  }
  function nav(p) { if (p === 'hours') forceThisWeek(); location.href = urlFor(p); }

  function go(p) {
    unlockSound();
    try { localStorage.setItem(KEY, '1'); } catch {}
    on = true;
    if (page() === p && p !== 'hours') apply(); else nav(p);
  }
  function exit() {
    on = false;
    try { localStorage.setItem(KEY, '0'); } catch {}
    restoreReportPref();
    notesEl.remove();
    const m = document.getElementById('jms-tv-msg'); if (m) m.textContent = '';
    document.querySelectorAll('.jms-tv-hide,.jms-tv-top,.jms-tv-wide,.jms-tv-col')
      .forEach((el) => el.classList.remove('jms-tv-hide', 'jms-tv-top', 'jms-tv-wide', 'jms-tv-col'));
    apply();
  }
  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 't' || e.key === 'T') && page()) { e.preventDefault(); on ? exit() : go(page()); }
  });

  function buttons() {
    const p = page();
    const want = !p ? '' : on ? `on-${p}` : 'off';
    if (ctl.dataset.state === want) return;
    ctl.dataset.state = want;
    ctl.innerHTML = '';
    const add = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; ctl.appendChild(b); };
    if (!p) return;
    if (on) {
      add('Exit TV', exit);
      add(NAMES[NEXT[p]] + ' ›', () => go(NEXT[p]));
      if (p === 'tech') { add('Edit board', openEditor); if (ANNOUNCE) { add('🔊 Test', () => { unlockSound(); announce('Josh', '2019 Volkswagen Atlas', true); }); add('🗣 Voice', nextVoice); } }
    } else {
      add('TV Job Board', () => go('job'));
      add('TV Tech Board', () => go('tech'));
      add('TV Tech Hours', () => go('hours'));
    }
  }

  function tidyCommon() {
    const main = document.querySelector('main');
    if (main && main.parentElement) main.parentElement.classList.add('jms-tv-top');
    document.querySelectorAll('main h2').forEach((h) => {
      if (/^(Job|Tech) Board$/.test(h.textContent.trim()) && h.parentElement) h.parentElement.classList.add('jms-tv-hide');
    });
  }

  function tidyJob() {
    document.querySelectorAll('[data-testid="job-board-column"] button').forEach((b) => {
      if (/^Sort by/i.test(b.innerText.trim())) b.classList.add('jms-tv-hide');
    });
    document.querySelectorAll('div[data-testid^="ro-card-"] *').forEach((el) => {
      if (el.children.length) return;
      const t = el.textContent.trim();
      if (HIDE_PRICES && /^-?\$[\d,]+(\.\d\d)?$/.test(t)) el.classList.add('jms-tv-hide');
      if (HIDE_PHONES && /^\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}$/.test(t)) {
        el.classList.add('jms-tv-hide');
        const dot = el.previousElementSibling;
        if (dot && dot.textContent.trim() === '•') dot.classList.add('jms-tv-hide');
      }
    });
  }

  function tidyTech() {
    const search = document.querySelector('input[placeholder*="Search tech board"]');
    if (search) {
      let row = search;
      for (let i = 0; i < 4 && row.parentElement; i++) row = row.parentElement; // the whole toolbar strip
      if (/border-b/.test(row.className)) row.classList.add('jms-tv-hide');
      const wrap = row.parentElement && row.parentElement.parentElement; // h-95vh w-screen container
      if (wrap) wrap.classList.add('jms-tv-wide');
    }
    const strip = document.querySelector('main .horizontalScrollGradient');
    if (!strip) return;
    [...strip.children].forEach((c) => c.classList.add('jms-tv-col'));
    // hide "No Tech Assigned" when it's empty, to give the techs more room
    const un = [...strip.children].find((c) => /^No Tech Assigned/.test(txt(c.firstElementChild || c)));
    if (un) un.classList.toggle('jms-tv-hide', HIDE_EMPTY_UNASSIGNED && /No Unassigned Jobs/.test(un.textContent));
    fitTech(strip);
  }
  // Size the Tech Board so every column fits the screen, as big as possible
  function fitTech(strip) {
    const cols = [...strip.children].filter((c) => !c.classList.contains('jms-tv-hide')).length;
    if (!cols) return;
    const z = Math.max(1, Math.min(TECH_ZOOM_MAX, window.innerWidth / (cols * TECH_COL_PX)));
    const v = z.toFixed(3);
    if (document.documentElement.style.getPropertyValue('--jms-tz') !== v) document.documentElement.style.setProperty('--jms-tz', v);
  }

  // Tech Hours: paid hours come from the summary table; charged hours come from each
  // tech's detail report (jobs with labor $ > 0), read in hidden frames in the background.
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim(); // works while the page is hidden
  const num = (t) => parseFloat((t || '').replace(/[^\d.-]/g, '')) || 0;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Saved tally per tech, kept for the current week. A tech is only re-tallied when
  // their job count, total hours or labor $ on the summary changed since last time.
  // one saved tally per shop (Longview and Tyler never mix), shared with the other hours script
  const cacheKey = () => 'jms-tv-hours-cache3-' + (shopId() || '');
  const emptyCache = () => ({ week: '', shop: shopId() || '', techs: {} });
  function syncShop() {        // the page moved to the other shop: load that shop's own saved tally
    if (cache.shop === (shopId() || '')) return;
    let c = null; try { c = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); } catch {}
    cache = c && c.techs && c.shop === (shopId() || '') ? c : emptyCache();
  }
  let cache = { week: '', shop: null, techs: {} }, loading = false, lastHrs = '';
  syncShop();
  const sig = (t) => `${t.jobs}|${t.paid.toFixed(2)}|${t.sales.toFixed(2)}`;
  const weekOf = (range) => range.split('-')[0].trim();   // "Nov 29, 2026"
  const saveCache = () => { if (cache.shop === (shopId() || '')) { try { localStorage.setItem(cacheKey(), JSON.stringify(cache)); } catch {} } };

  function readSummary() {
    const table = document.querySelector('main table');
    if (!table || !table.querySelector('tr')) return null;
    const head = [...table.querySelector('tr').children].map((c) => txt(c).toLowerCase());
    const iJobs = head.findIndex((h) => h.startsWith('jobs'));
    const iPaid = head.findIndex((h) => h.startsWith('billed'));
    const iSales = head.findIndex((h) => h.startsWith('labor sales'));
    if (iPaid < 0) return null;
    const techs = [...table.querySelectorAll('tr')].slice(1)
      .map((r) => ({ cells: [...r.children].map(txt), a: r.querySelector('a') }))
      .filter((r) => r.cells.length > 1 && r.cells[0] && !/^(TOTAL|Unassigned)$/i.test(r.cells[0]))   // a 1-cell row = "We couldn't find any data" (no hours yet this week)
      .map((r) => ({ name: r.cells[0], paid: num(r.cells[iPaid]), jobs: iJobs >= 0 ? num(r.cells[iJobs]) : 0,
                     sales: iSales >= 0 ? num(r.cells[iSales]) : 0, href: r.a ? r.a.href : null }));
    const range = [...document.querySelectorAll('main button')].map(txt)
      .find((t) => /\w{3} \d{1,2}, \d{4}\s*-/.test(t)) || '';
    return { techs, range };
  }

  function readDetail(href, wantJobs) {
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1400px;height:900px;visibility:hidden';
      f.src = href;
      document.body.appendChild(f);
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
            // wait until the report has loaded the same job count the summary shows
            if (iH >= 0 && iS >= 0 && shown === wantJobs && jobs.length >= expect) {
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

  // Re-tally only the techs whose summary numbers changed, a few at a time in parallel
  async function loadDetails(sum, todo) {
    if (loading || !todo.length) return;
    loading = true;
    const PS = 'tek-report-page-size';
    const oldPS = localStorage.getItem(PS);
    try { localStorage.setItem(PS, '100'); } catch {}
    const queue = todo.slice();
    const worker = async () => {
      while (queue.length) {
        const t = queue.shift();
        const r = await readDetail(t.href, t.jobs);
        if (r) { cache.techs[t.name] = { ...r, sig: sig(t) }; saveCache(); lastHrs = ''; renderAll(); }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    try { if (oldPS === null) localStorage.removeItem(PS); else localStorage.setItem(PS, oldPS); } catch {}
    loading = false; lastHrs = '';
    renderAll();
  }

  function renderHours() {
    syncShop();
    const sum = readSummary();
    if (!sum || !sum.range) return;
    const week = weekOf(sum.range);
    if (cache.week !== week || cache.shop !== (shopId() || '')) { cache = { ...emptyCache(), week }; saveCache(); }  // new week: start fresh
    cache.summary = { range: sum.range, techs: sum.techs }; cache.ts = Date.now(); saveCache();
    const fresh = (t) => cache.techs[t.name] && cache.techs[t.name].sig === sig(t);
    sum.techs.filter((t) => !t.href).forEach((t) => { cache.techs[t.name] = { charged: 0, zero: 0, zcat: {}, sig: sig(t) }; });   // no detail link = no jobs to read
    const todo = sum.techs.filter((t) => t.href && !fresh(t));
    if (todo.length && !loading) loadDetails(sum, todo);
    const have = true;
    const techs = sum.techs.map((t) => ({ ...t, d: cache.techs[t.name] || null, stale: !fresh(t) }))
      .sort((a, b) => (b.d ? b.d.charged : b.paid) - (a.d ? a.d.charged : a.paid));
    const key = JSON.stringify([techs, sum.range, have]);
    if (key === lastHrs) return;
    lastHrs = key;

    const f1 = (n) => n.toFixed(1);
    const shopPaid = techs.reduce((a, t) => a + t.paid, 0);
    const allIn = techs.every((t) => t.d);
    const shopCharged = techs.reduce((a, t) => a + (t.d ? t.d.charged : 0), 0);
    const shopPct = Math.min(100, (shopCharged / SHOP_GOAL_HRS) * 100);
    const shopMsg = !allIn ? 'Tallying billed hours…'
      : shopCharged >= SHOP_GOAL_HRS ? `🎉 ${SHOP_GOAL_HRS} HOURS — WE CRUSHED IT! Lunch Monday is a celebration! 🍔🏆`
      : `${f1(SHOP_GOAL_HRS - shopCharged)} billed hrs to go for Monday lunch`;

    hrs.innerHTML = `
      <div class="hd"><h1>Tech Hours This Week</h1><div class="sub">${esc(sum.range)}</div></div>
      <div class="shop${allIn && shopCharged >= SHOP_GOAL_HRS ? ' win' : ''}">
        <div class="row"><span class="lbl">Shop — Lunch Goal ${SHOP_GOAL_HRS} hrs</span>
          <span class="nums">Billed <b>${allIn ? f1(shopCharged) : '…'}</b> &nbsp; Total <b>${f1(shopPaid)}</b></span></div>
        <div class="barw"><div class="bar ${shopCharged >= SHOP_GOAL_HRS ? 'done' : ''}" style="width:${allIn ? shopPct : 0}%"></div></div>
        <div class="msg">${shopMsg}</div>
      </div>
      <div class="grid">${techs.map((t, i) => {
        const goal = TECH_GOALS[t.name] || WEEKLY_GOAL_HRS;
        const c = t.d ? t.d.charged : null;
        const pct = c != null ? Math.min(100, (c / goal) * 100) : 0;
        const zero = t.d && t.d.zero > 0
          ? `$0 hours: ${f1(t.d.zero)} (${Object.entries(t.d.zcat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ${f1(v)}`).join(', ')})`
          : t.d ? 'No $0 hours' : '';
        return `<div class="card">
          <div class="name"><span>${esc(t.name)}</span></div>
          <div class="two">
            <div><b>${c != null ? f1(c) : '…'}</b><span>Billed</span></div>
            <div class="tot2"><b>${f1(t.paid)}</b><span>Total</span></div>
          </div>
          <div class="zero">${zero}${t.d && t.d.capped ? ' · first 100 jobs only' : ''}${t.d && t.stale ? ' · <span class="wait">updating…</span>' : ''}</div>
          <div class="barw"><div class="bar ${c >= goal ? 'done' : ''}" style="width:${pct}%"></div></div>
          <div class="goal">${c == null ? '<span class="wait">Tallying…</span>'
            : c >= goal ? `<span class="bonus">✔ Bonus hit — ${goal} billed hrs!</span>`
            : `${f1(goal - c)} billed hrs to bonus (${goal})`}</div>
        </div>`;
      }).join('')}</div>`;
  }

  // ===== Tech Board + hours: tally in the background, show in each tech's column =====
  function renderAll() { if (page() === 'hours') renderHours(); else if (page() === 'tech') renderTechHours(); }

  // Read the Technician Hours summary in a hidden frame (forced to This week)
  function readSummaryFrame() {
    return new Promise((resolve) => {
      forceThisWeek();
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1400px;height:900px;visibility:hidden';
      f.src = urlFor('hours');
      document.body.appendChild(f);
      const t0 = Date.now(); let last = '', same = 0;
      const done = (r) => { clearInterval(iv); f.remove(); resolve(r); };
      const iv = setInterval(() => {
        try {
          const d = f.contentDocument;
          const table = d && d.querySelector('main table');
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
            if (same >= 2) { done({ range, techs }); return; }   // unchanged for ~1.5s = fully loaded
          }
        } catch {}
        if (Date.now() - t0 > 30000) done(null);
      }, 700);
    });
  }

  let tallying = false, tallyTimer = null;
  async function runTally() {
    if (tallying || loading) return;
    syncShop();
    tallying = true;
    try {
      const sum = await readSummaryFrame();
      if (sum && sum.range) {
        const week = weekOf(sum.range);
        if (cache.week !== week || cache.shop !== (shopId() || '')) cache = { ...emptyCache(), week };
        cache.summary = { range: sum.range, techs: sum.techs };
        cache.ts = Date.now();
        saveCache();
        const fresh = (t) => cache.techs[t.name] && cache.techs[t.name].sig === sig(t);
        sum.techs.filter((t) => !t.href).forEach((t) => { cache.techs[t.name] = { charged: 0, zero: 0, zcat: {}, sig: sig(t) }; });   // no detail link = no jobs to read
        const todo = sum.techs.filter((t) => t.href && !fresh(t));
        renderAll();
        if (todo.length) await loadDetails(sum, todo);
      }
    } finally { tallying = false; renderAll(); }
  }
  function scheduleTally(sec) {
    clearTimeout(tallyTimer);
    tallyTimer = setTimeout(runTally, sec * 1000);
  }

  // Watch the RO numbers on the Tech Board; when one leaves (completed), re-tally
  const RO_KEY = 'jms-tv-board-ros';
  function watchROs() {
    const ros = new Set([...document.querySelectorAll('main a')].map((a) => (txt(a).match(/^RO#\s*(\d+)/) || [])[1]).filter(Boolean));
    if (!ros.size) return;
    const k = [...ros].sort().join(',');
    if (k === watchROs.k) return;   // nothing came or went since last look
    watchROs.k = k;
    let prev = [];
    try { prev = JSON.parse(localStorage.getItem(RO_KEY) || '[]'); } catch {}
    const left = prev.filter((r) => !ros.has(r));
    try { localStorage.setItem(RO_KEY, JSON.stringify([...ros])); } catch {}
    if (left.length) scheduleTally(RO_LEFT_DELAY_SEC);
  }

  let lastTech = '';
  function renderTechHours() {
    syncShop();
    const s = cache.summary;
    const techs = s ? s.techs.map((t) => ({ ...t, d: cache.techs[t.name] || null })) : [];
    const allIn = !!s && techs.every((t) => t.d);   // no techs on the report yet (start of the week) = nothing to wait for
    const billed = techs.reduce((a, t) => a + (t.d ? t.d.charged : 0), 0);
    const total = techs.reduce((a, t) => a + t.paid, 0);
    const f1 = (n) => n.toFixed(1);

    // shop goal strip
    const win = allIn && billed >= SHOP_GOAL_HRS;
    const gkey = JSON.stringify([allIn, billed, total, tallying || loading]);
    if (goal.dataset.k !== gkey) {
      goal.dataset.k = gkey;
      goal.className = win ? 'win' : '';
      goal.innerHTML = !s ? '<span class="msg">Tallying this week’s hours…</span>'
        : `<span>Shop this week: Billed <b>${allIn ? f1(billed) : '…'}</b> · Total <b>${f1(total)}</b></span>
           <div class="gb"><div style="width:${allIn ? Math.min(100, billed / SHOP_GOAL_HRS * 100) : 0}%"></div></div>
           <span class="msg">${!allIn ? 'Tallying…' : win ? `🎉 ${SHOP_GOAL_HRS} HOURS — WE CRUSHED IT! Lunch Monday is a celebration! 🍔🏆`
             : `${f1(SHOP_GOAL_HRS - billed)} billed hrs to Monday lunch (${SHOP_GOAL_HRS})`}</span>`;
    }

    // per-tech block under each column's name
    const strip = document.querySelector('main .horizontalScrollGradient');
    if (!strip) return;
    const byName = {};
    techs.forEach((t) => { byName[t.name.toLowerCase()] = t; });
    [...strip.children].forEach((col) => {
      const head = col.firstElementChild;
      if (!head) return;
      const name = txt(head.querySelector('.flex-grow') || head).toLowerCase();
      const t = byName[name];
      let box = col.querySelector(':scope > .jms-colhrs');
      if (!t) { if (box) box.remove(); return; }
      if (!box) { box = document.createElement('div'); box.className = 'jms-colhrs'; head.after(box); }
      const goalH = TECH_GOALS[t.name] || WEEKLY_GOAL_HRS;
      const c = t.d ? t.d.charged : null;
      const k = JSON.stringify([c, t.paid, goalH]);
      if (box.dataset.k === k) return;
      box.dataset.k = k;
      box.innerHTML = `<div class="n"><div><b>${c != null ? f1(c) : '…'}</b><span>Billed</span></div>
          <div class="t"><b>${f1(t.paid)}</b><span>Total</span></div></div>
        <div class="cb"><div class="${c >= goalH ? 'done' : ''}" style="width:${c != null ? Math.min(100, c / goalH * 100) : 0}%"></div></div>
        <div class="g ${c >= goalH ? 'bonus' : ''}">${c == null ? 'Tallying…' : c >= goalH ? `✔ Bonus hit — ${goalH} billed hrs!` : `${f1(goalH - c)} billed hrs to bonus`}</div>`;
    });
  }

  // Safety re-check every CHECK_MIN minutes while the Tech Board is up
  setInterval(() => { if (on && page() === 'tech') runTally(); }, CHECK_MIN * 60000);

  // ===== Shop Board: notes from the Google Sheet + notes typed at the TV =====
  const SHEET_CACHE = 'jms-tv-sheet-notes', LOCAL_NOTES = 'jms-tv-local-notes';
  const COLORS = { yellow: '#fff3a3', blue: '#bfe3ff', pink: '#ffd1dc', green: '#c8f2c2', orange: '#ffd8a8' };
  const CYCLE = ['#fff3a3', '#bfe3ff', '#ffd1dc', '#c8f2c2', '#ffd8a8'];
  let sheetNotes = [], sheetErr = '';
  try { sheetNotes = JSON.parse(localStorage.getItem(SHEET_CACHE) || '[]'); } catch {}
  const localNotes = () => { try { return JSON.parse(localStorage.getItem(LOCAL_NOTES) || '[]'); } catch { return []; } };
  const saveLocal = (a) => { try { localStorage.setItem(LOCAL_NOTES, JSON.stringify(a)); } catch {} };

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
  // "2026-12-04", "12/4/2026" or "12/4" -> end of that day (ms); '' -> null
  function untilMs(v) {
    v = (v || '').trim(); if (!v) return null;
    let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/))) { mo = +m[1]; d = +m[2]; y = m[3] ? +m[3] : new Date().getFullYear(); if (y < 100) y += 2000; }
    else { const t = Date.parse(v); return isNaN(t) ? null : t + 86399999; }
    return new Date(y, mo - 1, d, 23, 59, 59).getTime();
  }
  function fetchSheetNotes() {
    if (!NOTES_SHEET_ID || typeof GM_xmlhttpRequest !== 'function') return;
    GM_xmlhttpRequest({
      method: 'GET',
      url: `https://docs.google.com/spreadsheets/d/${NOTES_SHEET_ID}/gviz/tq?tqx=out:csv&_=${Date.now()}`, // first tab as CSV
      timeout: 20000,
      onload: (r) => {
        if (r.status !== 200 || /^\s*</.test(r.responseText || '')) {
          sheetErr = 'Can’t read the Shop TV Board sheet — sign this computer into Google, or share the sheet “Anyone with the link: Viewer”.';
          renderNotes(); return;
        }
        sheetErr = '';
        sheetNotes = parseCSV(r.responseText).slice(1)
          .map((c) => ({ text: (c[0] || '').trim(), until: (c[1] || '').trim(), color: (c[2] || '').trim().toLowerCase(), shop: (c[3] || '').trim().toLowerCase() }))
          .filter((n) => n.text);
        try { localStorage.setItem(SHEET_CACHE, JSON.stringify(sheetNotes)); } catch {}
        renderNotes();
      },
      onerror: () => { sheetErr = 'Can’t reach Google Sheets right now — showing the last notes.'; renderNotes(); },
      ontimeout: () => { sheetErr = 'Google Sheets timed out — showing the last notes.'; renderNotes(); },
    });
  }
  function untilLabel(ms) {
    if (!ms) return '';
    const days = Math.floor((ms - Date.now()) / 86400000);
    const dt = new Date(ms);
    return days < 6 ? 'until ' + dt.toLocaleDateString([], { weekday: 'short' })
                    : 'until ' + dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  // Sheet column D "Shop": Longview, Tyler or Both (blank = Both)
  const NOTE_SHOPS = { longview: '10130', sar1: '10130', tyler: '12649', sar2: '12649' };
  const noteForHere = (n) => { const s = NOTE_SHOPS[n.shop || '']; return !s || s === shopId(); };
  function currentNotes() {
    const now = Date.now();
    return [...sheetNotes.filter(noteForHere), ...localNotes()]
      .map((n) => ({ ...n, ms: untilMs(n.until) }))
      .filter((n) => !n.ms || n.ms >= now);
  }
  function renderNotes() {
    const list = currentNotes();
    const msg = document.getElementById('jms-tv-msg');
    if (msg && !flashing) setText(msg, on && page() === 'tech' ? sheetErr : '');
    const strip = document.querySelector('main .horizontalScrollGradient');
    const show = on && page() === 'tech' && list.length > 0 && !!strip;
    if (!show) { if (notesEl.isConnected) { notesEl.remove(); if (strip) fitTech(strip); } return; }  // no notes: the column disappears
    if (notesEl.parentElement !== strip || strip.lastElementChild !== notesEl) { strip.appendChild(notesEl); fitTech(strip); }
    const k = JSON.stringify(list);
    if (notesEl.dataset.k === k) return;
    notesEl.dataset.k = k;
    notesEl.innerHTML = `<div class="nh">📌 Shop Board</div><div class="nl">` + list.map((n, i) =>
      `<div class="note" style="background:${COLORS[n.color] || CYCLE[i % CYCLE.length]}"><span class="pin"></span>${esc(n.text)}${n.ms ? `<div class="ft">${untilLabel(n.ms)}</div>` : ''}</div>`
    ).join('') + `</div>`;
  }
  // "Edit board" button: quick notes typed right at the TV (kept on this computer)
  function openEditor() {
    if (document.getElementById('jms-edit')) return;
    const wrap = document.createElement('div');
    wrap.id = 'jms-edit';
    const draw = () => {
      const a = localNotes();
      wrap.innerHTML = `<div class="box"><h3>Shop Board — quick notes</h3>
        <p>Notes typed here show only on this TV. For notes you can change from your phone, use the Google Sheet “Shop TV Board”.</p>
        ${a.map((n, i) => `<div class="row"><span>${esc(n.text)}</span><small>${n.until ? 'until ' + esc(n.until) : ''}</small><button class="x" data-i="${i}">✕</button></div>`).join('') || '<p>No quick notes yet.</p>'}
        <div class="row"><input type="text" placeholder="Type a note…" maxlength="200"><input type="date" title="Show until (optional)"><button class="add">Add</button></div>
        <div style="text-align:right;margin-top:12px"><button class="close">Done</button></div></div>`;
      const txtIn = wrap.querySelector('input[type=text]');
      txtIn.focus();
      const addNote = () => {
        const t = txtIn.value.trim(); if (!t) return;
        saveLocal([...localNotes(), { text: t, until: wrap.querySelector('input[type=date]').value }]);
        draw(); renderNotes();
      };
      wrap.querySelector('.add').onclick = addNote;
      txtIn.onkeydown = (e) => { if (e.key === 'Enter') addNote(); };
      wrap.querySelectorAll('.x').forEach((b) => { b.onclick = () => { const a2 = localNotes(); a2.splice(+b.dataset.i, 1); saveLocal(a2); draw(); renderNotes(); }; });
      wrap.querySelector('.close').onclick = () => wrap.remove();
    };
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') wrap.remove(); e.stopPropagation(); });
    draw();
    document.body.appendChild(wrap);
  }
  // check the sheet now and every NOTES_MIN minutes; scroll the panel if notes overflow
  if (on && page() === 'tech') fetchSheetNotes();
  setInterval(() => { if (on && page() === 'tech') fetchSheetNotes(); }, NOTES_MIN * 60000);
  setInterval(() => {
    const el = notesEl.isConnected && notesEl.querySelector('.nl');
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 10) { el.scrollTop = 0; return; }
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 5;
    el.scrollTo({ top: atEnd ? 0 : el.scrollTop + el.clientHeight * 0.7, behavior: 'smooth' });
  }, 10000);
  setInterval(renderNotes, 60000); // drop expired notes

  // ===== Announcements: chime + tech's name when a new vehicle is assigned to them =====
  let audioCtx = null, soundOK = false, flashing = false;
  function unlockSound() {                       // needs a click/keypress (or Chrome's autoplay flag)
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      soundOK = audioCtx.state === 'running' || soundOK;
    } catch {}
    try { speechSynthesis.getVoices(); } catch {}
    const b = document.getElementById('jms-sound'); if (soundOK && b) b.remove();
  }
  ['click', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, unlockSound, { capture: true }));
  function chime() {
    if (!CHIME || !audioCtx) return Promise.resolve();
    return new Promise((res) => {
      const t = audioCtx.currentTime + 0.05;
      // three rising tones (G5, C6, E6), each held a bit longer so it carries across the shop
      [[784, 0], [1046.5, 0.42], [1318.5, 0.84]].forEach(([f, d], i) => {
        const len = i === 2 ? 1.1 : 0.7;
        const o = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        o2.type = 'sine'; o2.frequency.value = f * 2;            // a little brightness on top
        const g2 = audioCtx.createGain(); g2.gain.value = 0.15;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.6, t + d + 0.03);
        g.gain.setValueAtTime(0.6, t + d + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(audioCtx.destination);
        o.start(t + d); o2.start(t + d); o.stop(t + d + len + 0.05); o2.stop(t + d + len + 0.05);
      });
      setTimeout(res, 2100);
    });
  }
  const VOICE_KEY = 'jms-tv-voice2';   // new key: an older 🗣 Voice pick no longer overrides Google US English
  // Chrome loads its voice list a moment after the page opens. Wait for it, or the first announcement
  // after a refresh comes out in the computer's default voice instead of Google US English.
  function voicesReady() {
    return new Promise((res) => {
      try { if (speechSynthesis.getVoices().length) return res(); } catch { return res(); }
      const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); clearTimeout(t); res(); };
      const t = setTimeout(done, 4000);
      speechSynthesis.addEventListener('voiceschanged', done);
    });
  }
  try { speechSynthesis.getVoices(); } catch {}
  const englishVoices = () => speechSynthesis.getVoices().filter((x) => /^en/i.test(x.lang));
  function pickVoice() {
    const v = speechSynthesis.getVoices();
    let want = ''; try { want = localStorage.getItem(VOICE_KEY) || ''; } catch {}
    want = want || VOICE_NAME;
    if (want) { const m = v.find((x) => x.name === want) || v.find((x) => x.name.toLowerCase().includes(want.toLowerCase())); if (m) return m; }
    return v.find((x) => x.name === 'Google US English') || v.find((x) => x.name === 'Google UK English Female') ||
           v.find((x) => /en-US/i.test(x.lang) && /Natural|Online/i.test(x.name)) ||
           v.find((x) => /en-US/i.test(x.lang) && /Google|Zira|Aria|Jenny|Guy|David/i.test(x.name)) ||
           v.find((x) => /^en/i.test(x.lang)) || null;
  }
  // 🗣 Voice button: each click switches to the next English voice, shows its name and says a sample
  function nextVoice() {
    unlockSound();
    const list = englishVoices();
    if (!list.length) { flashMsg('No voices found on this computer'); return; }
    const cur = pickVoice();
    const nxt = list[(Math.max(0, list.indexOf(cur)) + 1) % list.length];
    try { localStorage.setItem(VOICE_KEY, nxt.name); } catch {}
    flashMsg('Voice: ' + nxt.name.replace(/ - English.*$/, '') + (nxt.localService ? '' : ' (needs internet)'));
    speechSynthesis.cancel();
    announce('Josh', '2019 Volkswagen Atlas', true);
  }
  function flashMsg(t) {
    const m = document.getElementById('jms-tv-msg'); if (!m) return;
    flashing = true; m.textContent = t; m.style.color = '#fff';
    clearTimeout(flashMsg.t); flashMsg.t = setTimeout(() => { flashing = false; m.textContent = ''; m.style.color = ''; }, 6000);
  }
  async function say(text) {
    await voicesReady();
    const once = (retry) => new Promise((res) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
        u.rate = VOICE_RATE; u.volume = VOICE_VOLUME;
        u.onend = () => res(true);
        u.onerror = (e) => res(e && e.error === 'interrupted');   // Google's online voice can hiccup — try it once more
        speechSynthesis.resume();                                 // un-sticks Chrome's speech after a long idle
        speechSynthesis.speak(u);
        setTimeout(() => res(true), 15000);
      } catch { res(true); }
    });
    if (!(await once())) { await new Promise((r) => setTimeout(r, 700)); await once(); }
  }
  const sayQueue = []; let saying = false;
  function announce(firstName, vehicle, force, waiting) {
    if (!ANNOUNCE) return;
    const h = new Date().getHours();
    if (!force && (h < QUIET_BEFORE || h >= QUIET_AFTER)) return;
    sayQueue.push(`${firstName}. New vehicle.${waiting ? ' Client waiting.' : ''}${SAY_VEHICLE && vehicle ? ' ' + vehicle + '.' : ''}`);
    if (!soundOK) showSoundButton();
    if (!saying) (async () => {
      saying = true;
      while (sayQueue.length) { const t = sayQueue.shift(); await chime(); await say(t); await new Promise((r) => setTimeout(r, 600)); }
      saying = false;
    })();
  }
  function showSoundButton() {                   // shown only if Chrome is blocking sound on this page
    if (document.getElementById('jms-sound')) return;
    const b = document.createElement('button');
    b.id = 'jms-sound'; b.textContent = '🔇 Click once to turn on announcements';
    b.style.cssText = 'position:fixed;z-index:100002;right:14px;bottom:14px;padding:12px 18px;border:0;border-radius:10px;background:#e8642c;color:#fff;font:700 16px Inter,Roboto,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.3)';
    b.onclick = () => { unlockSound(); b.remove(); };
    document.body.appendChild(b);
  }
  // spoken name: first word, "TJ" stays "TJ", "JOSH" -> "Josh"
  const spokenName = (n) => { const w = (n || '').trim().split(/\s+/)[0] || ''; return /^[A-Z]{2,3}$/.test(w) && w.length <= 2 ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); };
  // year/make/model from a card: it's the loose text before the plate line ("2019 Volkswagen Atlas")
  // Red chair on the card = client is waiting
  const waitingOf = (card) => !!(card && card.querySelector('[data-testid="appointment-option-toggle"] svg[class*="text-red"]'));
  function vehicleOf(card) {
    const w = [...card.querySelectorAll('.whitespace-normal')].find((e) => /(19|20)\d\d/.test(e.textContent));
    let t = w ? [...w.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim() : '';
    if (!/^(19|20)\d\d\s/.test(t)) t = '';
    return t.replace(/\s*\(.*\)\s*$/, '').trim();
  }
  // Watch each tech column; a card whose RO wasn't in that column last time = new vehicle for that tech
  const ARR_KEY = 'jms-tv-ro-tech';
  const loadedAt = Date.now();
  let snap = '', snapAt = 0, snapTimer = null;
  function watchArrivals() {
    const strip = document.querySelector('main .horizontalScrollGradient');
    if (!strip) return;
    const now = {}, cars = {}, waits = {};
    [...strip.children].forEach((col) => {
      if (col === notesEl) return;
      const name = txt((col.firstElementChild && col.firstElementChild.querySelector('.flex-grow')) || col.firstElementChild || col);
      if (!name || /^No Tech Assigned/i.test(name)) return;
      col.querySelectorAll('a').forEach((a) => {
        const ro = (txt(a).match(/^RO#\s*(\d+)/) || [])[1];
        if (!ro) return;
        now[ro] = name;
        const card = a.closest('.max-w-60') || a.closest('.cursor-pointer') || col;
        cars[ro] = vehicleOf(card); waits[ro] = waitingOf(card);
      });
    });
    if (!Object.keys(now).length) return;
    // only act once the board has stopped changing (it fills in a bit at a time after loading)
    const k = JSON.stringify(now);
    if (k !== snap) { snap = k; snapAt = Date.now(); clearTimeout(snapTimer); snapTimer = setTimeout(watchArrivals, 3000); return; }
    if (Date.now() - snapAt < 2500 || Date.now() - loadedAt < 8000) { clearTimeout(snapTimer); snapTimer = setTimeout(watchArrivals, 3000); return; }
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(ARR_KEY) || 'null'); } catch {}
    const save = () => { try { localStorage.setItem(ARR_KEY, JSON.stringify({ ts: Date.now(), map: now })); } catch {} };
    // first look, or the TV was off for a while: just remember the board, don't announce everything
    if (!prev || !prev.map || Date.now() - prev.ts > 30 * 60000) { save(); return; }
    const fresh = Object.keys(now).filter((ro) => prev.map[ro] !== now[ro]);
    save();
    if (fresh.length > 6) return;                // something odd (board reshuffled) — stay quiet
    fresh.forEach((ro) => announce(spokenName(now[ro]), cars[ro], false, waits[ro]));
  }

  function apply() {
    const p = page();
    const active = on && !!p;
    const root = document.documentElement;
    root.classList.toggle('jms-tv', active);
    root.classList.toggle('jms-tv-job', active && p === 'job');
    root.classList.toggle('jms-tv-tech', active && p === 'tech');
    root.classList.toggle('jms-tv-hours', active && p === 'hours');
    root.classList.toggle('jms-compact', active && p === 'tech' && COMPACT_TILES);
    document.body.classList.toggle('jms-tv-body', active);
    buttons();
    if (typeof armFlip === 'function') armFlip();
    const id = shopId();
    setText(document.getElementById('jms-tv-shop'),
      'Spraggins Auto Repair' + (SHOP_NAMES[id] ? ' ' + SHOP_NAMES[id] : '') +
      ' — ' + (NAMES[p] || 'Job Board'));
    if (!active) return;
    if (p === 'hours') { renderHours(); return; }
    if (p === 'tech') { watchROs(); renderTechHours(); renderNotes(); watchArrivals(); }
    tidyCommon();
    if (p === 'job') tidyJob(); else tidyTech();
  }

  // Clock
  setInterval(() => {
    setText(document.getElementById('jms-tv-clock'), new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  }, 1000);

  // Slowly page through long columns so every card gets shown
  if (AUTO_SCROLL_SEC > 0) {
    setInterval(() => {
      if (!on || !page() || page() === 'hours') return;
      document.querySelectorAll('main div').forEach((d) => {
        if (d.scrollHeight <= d.clientHeight + 20 || getComputedStyle(d).overflowY !== 'auto') return;
        if (d.clientWidth > 700) return; // only card columns, not the whole page
        const atEnd = d.scrollTop + d.clientHeight >= d.scrollHeight - 5;
        d.scrollTo({ top: atEnd ? 0 : d.scrollTop + d.clientHeight * 0.8, behavior: 'smooth' });
      });
    }, AUTO_SCROLL_SEC * 1000);
  }

  // Refresh, or rotate between the two boards
  // Auto-flip between the screens in ROTATE (each flip also refreshes the data)
  const order = ['job', 'tech', 'hours'].filter((k) => ROTATE[k] > 0);
  let flipTimer = null, flipPage = null;
  function armFlip() {
    const cur = page();
    if (!on || !cur || order.length < 2 || !order.includes(cur)) { clearTimeout(flipTimer); flipTimer = null; return; }
    if (flipTimer && flipPage === cur) return;
    clearTimeout(flipTimer);
    flipPage = cur;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    const t0 = Date.now() + ROTATE[cur] * 60000;
    const tryFlip = () => {
      if (!on || page() !== cur) return;
      if (loading && Date.now() - t0 < 45000) { flipTimer = setTimeout(tryFlip, 2000); return; } // finish tallying first
      nav(next);
    };
    flipTimer = setTimeout(tryFlip, ROTATE[cur] * 60000);
  }
  // Screens not in the cycle just refresh now and then
  if (REFRESH_MIN > 0) {
    setInterval(() => { if (on && page() && !order.includes(page())) location.reload(); }, REFRESH_MIN * 60000);
  }

  window.addEventListener('resize', () => { const st = document.querySelector('main .horizontalScrollGradient'); if (st && on && page() === 'tech') fitTech(st); });

  let pending = null;
  new MutationObserver((muts) => {
    // react only to Tekmetric's own changes — our clock, notes and hours boxes updating shouldn't re-run everything
    if (pending || muts.every((m) => { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; return !e || !!e.closest(OURS); })) return;
    pending = setTimeout(() => { pending = null; apply(); }, 400);
  }).observe(document.body, { childList: true, subtree: true });

  // Landed on Tech Hours in TV mode with the wrong range (e.g. after a restart)? Fix it and reload once.
  if (on && page() === 'hours' && forceThisWeek()) {
    if (!sessionStorage.getItem('jms-tv-fixed-range')) {
      sessionStorage.setItem('jms-tv-fixed-range', '1');
      location.reload();
      return;
    }
  } else {
    sessionStorage.removeItem('jms-tv-fixed-range');
  }

  apply();
  if (on && page() === 'tech' && (!cache.ts || Date.now() - cache.ts > CHECK_MIN * 60000 || !cache.summary)) runTally();
})();
});

// #############################################################################################
// ##  New Vehicle Announcer  —  from tekmetric-new-vehicle-announcer.user.js v1.7 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('announcer', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - Install in Tampermonkey, then leave Tekmetric's Tech Board open (any size window, any computer with speakers).
  - When a new RO shows up in a tech's column (or an RO is moved to a tech), it chimes and announces it.
  - When the page first opens, or after it has been closed 30+ minutes, it just learns the board — no flood of announcements.
  - Buttons (bottom-right, Tech Board only): "🔊 Test" plays a sample.
  - Chrome blocks the voice until the page is clicked once. If that happens an orange
    "Click once to turn on announcements" button appears; click it and any missed announcements play.
    One click lasts all day: the page itself is NOT reloaded after that — new ROs are picked up by
    quietly loading the Tech Board in a hidden frame every few minutes.
    For a screen nobody touches, start Chrome with --autoplay-policy=no-user-gesture-required
    (see TV-SOUND-ON-STARTUP.txt) and no click is ever needed.
  - If the Shop TV script is also installed in this browser, set ANNOUNCE = false at the top of the TV script
    so you don't get two announcements.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  const VOICE_NAME   = 'Google US English';  // Chrome's US female voice. Falls back to 'Google UK English Female', then any English voice
  const SAY_VEHICLE  = true;   // also say year/make/model
  const CHIME        = true;   // 3-tone chime before the name
  const VOICE_RATE   = 0.95;   // speaking speed (1 = normal)
  const VOICE_VOLUME = 1;      // 0 to 1 (the speakers' volume still applies)
  const QUIET_BEFORE = 7;      // no announcements before 7 AM ...
  const QUIET_AFTER  = 19;     // ... or after 7 PM (24-hour clock)
  const REFRESH_MIN  = 3;      // check for new ROs every X minutes (0 = off)
  // ============================================

  const isTechBoard = () => /\/tech-board\/?$/.test(location.pathname);
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();

  // ---------- sound ----------
  let audioCtx = null, soundOK = false;
  function unlockSound() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      soundOK = audioCtx.state === 'running' || soundOK;
    } catch {}
    try { speechSynthesis.getVoices(); } catch {}
    const b = document.getElementById('jna-sound'); if (b) b.remove();
    if (held.length) { const h = held.splice(0); h.forEach((t) => queue.push(t)); run(); }   // play anything that was blocked
  }
  ['click', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, unlockSound, { capture: true }));
  try { speechSynthesis.getVoices(); } catch {}
  // Chrome loads its voice list a moment after the page opens. Wait for it, or the first announcement
  // after a refresh comes out in the computer's default voice instead of Google US English.
  function voicesReady() {
    return new Promise((res) => {
      try { if (speechSynthesis.getVoices().length) return res(); } catch { return res(); }
      const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); clearTimeout(t); res(); };
      const t = setTimeout(done, 4000);
      speechSynthesis.addEventListener('voiceschanged', done);
    });
  }

  function chime() {
    if (!CHIME) return Promise.resolve();
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch { return Promise.resolve(); }
    return new Promise((res) => {
      const t = audioCtx.currentTime + 0.05;
      [[784, 0], [1046.5, 0.42], [1318.5, 0.84]].forEach(([f, d], i) => {   // rising G5, C6, E6
        const len = i === 2 ? 1.1 : 0.7;
        const o = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), g = audioCtx.createGain(), g2 = audioCtx.createGain();
        o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2; g2.gain.value = 0.15;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.6, t + d + 0.03);
        g.gain.setValueAtTime(0.6, t + d + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(audioCtx.destination);
        o.start(t + d); o2.start(t + d); o.stop(t + d + len + 0.05); o2.stop(t + d + len + 0.05);
      });
      setTimeout(res, 2100);
    });
  }
  function pickVoice() {
    const v = speechSynthesis.getVoices();
    return v.find((x) => x.name === VOICE_NAME) ||
           v.find((x) => x.name.toLowerCase().includes(VOICE_NAME.toLowerCase())) ||
           v.find((x) => x.name === 'Google UK English Female') ||
           v.find((x) => /^en/i.test(x.lang)) || null;
  }
  async function say(text) {        // resolves 'ok' or 'blocked' (Chrome wants a click first)
    await voicesReady();
    let blocked = false;
    const once = () => new Promise((res) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
        u.rate = VOICE_RATE; u.volume = VOICE_VOLUME;
        u.onend = () => res(true);
        u.onerror = (e) => { if (e && e.error === 'not-allowed') { blocked = true; return res(true); } res(e && e.error === 'interrupted'); };   // Google's online voice can hiccup — try it once more
        speechSynthesis.resume();                                 // un-sticks Chrome's speech after a long idle
        speechSynthesis.speak(u);
        setTimeout(() => res(true), 15000);
      } catch { res(true); }
    });
    if (!(await once())) { await new Promise((r) => setTimeout(r, 700)); await once(); }
    return blocked ? 'blocked' : 'ok';
  }
  // take turns with the Sheet Announcer if it's on this PC too
  const SPEAK_LOCK = 'jms-speaking';
  const lockBusy = () => { try { const t = +localStorage.getItem(SPEAK_LOCK) || 0; return Date.now() - t < 25000; } catch { return false; } };
  const lock = () => { try { localStorage.setItem(SPEAK_LOCK, String(Date.now())); } catch {} };
  const unlock = () => { try { localStorage.removeItem(SPEAK_LOCK); } catch {} };
  const queue = [], held = []; let busy = false;
  function announce(firstName, vehicle, force, waiting) {
    const h = new Date().getHours();
    if (!force && (h < QUIET_BEFORE || h >= QUIET_AFTER)) return;
    queue.push(`${firstName}. New vehicle.${waiting ? ' Client waiting.' : ''}${SAY_VEHICLE && vehicle ? ' ' + vehicle + '.' : ''}`);
    run();
  }
  function run() {
    if (busy) return;
    (async () => {
      busy = true;
      while (queue.length) {
        for (let i = 0; i < 40 && lockBusy(); i++) await new Promise((r) => setTimeout(r, 1000));   // let the Sheet Announcer finish
        const t = queue.shift();
        lock();
        await chime();
        const r = await say(t);
        unlock();
        if (r === 'blocked') { held.push(t); held.splice(0, held.length - 5); showSoundButton(); }   // keep the last 5 for after the click
        await new Promise((r) => setTimeout(r, 600));
      }
      busy = false;
    })();
  }
  function showSoundButton() {
    if (document.getElementById('jna-sound')) return;
    const b = document.createElement('button');
    b.id = 'jna-sound'; b.textContent = '🔇 Click once to turn on announcements';
    b.style.cssText = 'position:fixed;z-index:100002;right:14px;bottom:60px;padding:12px 18px;border:0;border-radius:10px;background:#e8642c;color:#fff;font:700 16px Inter,Roboto,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.3)';
    b.onclick = () => { unlockSound(); b.remove(); };
    document.body.appendChild(b);
  }

  // ---------- Test button (Tech Board only) ----------
  const test = document.createElement('button');
  test.textContent = '🔊 Test';
  test.title = 'Play a sample announcement';
  test.style.cssText = 'position:fixed;z-index:100001;right:14px;bottom:14px;padding:7px 12px;border:0;border-radius:8px;background:#1e2a30;color:#fff;font:600 13px Inter,Roboto,sans-serif;opacity:.6;cursor:pointer';
  test.onclick = () => { unlockSound(); const v = pickVoice(); test.title = 'Voice: ' + (v ? v.name : 'default'); announce('Josh', '2019 Volkswagen Atlas', true); };
  document.body.appendChild(test);
  const showTest = () => { test.style.display = isTechBoard() ? '' : 'none'; };
  showTest(); setInterval(showTest, 3000);

  // ---------- watch the Tech Board ----------
  const spokenName = (n) => { const w = (n || '').trim().split(/\s+/)[0] || ''; return /^[A-Z]{2}$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); };
  // Red chair on the card = client is waiting
  const waitingOf = (card) => !!(card && card.querySelector('[data-testid="appointment-option-toggle"] svg[class*="text-red"]'));
  function vehicleOf(card) {     // the loose text before the plate line, e.g. "2019 Volkswagen Atlas"
    const w = [...card.querySelectorAll('.whitespace-normal')].find((e) => /(19|20)\d\d/.test(e.textContent));
    let t = w ? [...w.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim() : '';
    if (!/^(19|20)\d\d\s/.test(t)) t = '';
    return t.replace(/\s*\(.*\)\s*$/, '').trim();
  }
  const KEY = 'jna-ro-tech';
  const loadedAt = Date.now();
  let snap = '', snapAt = 0, timer = null;
  function readBoard(doc) {         // { ro: techName } and { ro: vehicle } from a Tech Board page
    const strip = doc.querySelector('main .horizontalScrollGradient');
    if (!strip) return null;
    const now = {}, cars = {}, waits = {};
    [...strip.children].forEach((col) => {
      const head = col.firstElementChild;
      const name = txt((head && head.querySelector('.flex-grow')) || head || col);
      if (!name || /^No Tech Assigned/i.test(name) || /Shop Board/.test(name)) return;
      col.querySelectorAll('a').forEach((a) => {
        const ro = (txt(a).match(/^RO#\s*(\d+)/) || [])[1];
        if (!ro) return;
        now[ro] = name;
        const card = a.closest('.max-w-60') || a.closest('.cursor-pointer');
        cars[ro] = vehicleOf(card || col); waits[ro] = waitingOf(card);
      });
    });
    return Object.keys(now).length ? { now, cars, waits } : null;
  }
  function compare(now, cars, waits = {}) {     // announce ROs that are new to a tech since the last look
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ts: Date.now(), map: now })); } catch {} };
    if (!prev || !prev.map || Date.now() - prev.ts > 30 * 60000) { save(); return; }   // first look / long gap: just learn the board
    const fresh = Object.keys(now).filter((ro) => prev.map[ro] !== now[ro]);
    save();
    if (fresh.length > 6) return;                // board reshuffled — stay quiet
    fresh.forEach((ro) => announce(spokenName(now[ro]), cars[ro], false, waits[ro]));
  }
  function check() {                // the visible page (catches changes Tekmetric shows live)
    if (!isTechBoard()) return;
    const b = readBoard(document);
    if (!b) return;
    const { now, cars, waits } = b;
    // wait until the board has stopped changing (it fills in a bit at a time after loading)
    const k = JSON.stringify(now);
    if (k !== snap || Date.now() - snapAt < 2500 || Date.now() - loadedAt < 8000) {
      if (k !== snap) { snap = k; snapAt = Date.now(); }
      clearTimeout(timer); timer = setTimeout(check, 3000); return;
    }
    compare(now, cars, waits);
  }
  // Every few minutes, load a fresh copy of the Tech Board in a hidden frame and read it.
  // (Reloading the page itself would undo the click Chrome needs before it lets the voice talk.)
  let frameBusy = false;
  function checkFresh() {
    if (!isTechBoard() || frameBusy) return;
    frameBusy = true;
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1600px;height:900px;visibility:hidden;border:0';
    f.src = location.href;
    document.body.appendChild(f);
    const t0 = Date.now(); let last = '', lastAt = 0;
    const iv = setInterval(() => {
      let b = null; try { b = f.contentDocument && readBoard(f.contentDocument); } catch {}
      const k = b ? JSON.stringify(b.now) : '';
      if (k && k !== last) { last = k; lastAt = Date.now(); }
      const stable = k && Date.now() - lastAt >= 3000;
      if (stable || Date.now() - t0 > 45000) {
        clearInterval(iv); f.remove(); frameBusy = false;
        if (stable) compare(b.now, b.cars, b.waits);
      }
    }, 1000);
  }
  let pending = null;
  new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; check(); }, 700);
  }).observe(document.body, { childList: true, subtree: true });
  setInterval(() => { save30(); }, 60000);
  function save30() {   // keep the "last seen" time fresh while the board stays open
    if (!isTechBoard()) return;
    try { const p = JSON.parse(localStorage.getItem(KEY) || 'null'); if (p) { p.ts = Date.now(); localStorage.setItem(KEY, JSON.stringify(p)); } } catch {}
  }
  if (REFRESH_MIN > 0) setInterval(() => {
    if (!isTechBoard()) return;
    const clicked = navigator.userActivation ? navigator.userActivation.hasBeenActive : soundOK;
    if (!clicked && !busy && !held.length) location.reload();   // nobody has clicked yet: a plain reload costs nothing
    else checkFresh();                                          // keep the click alive — check in a hidden frame instead
  }, REFRESH_MIN * 60000);
  check();
})();
});

// #############################################################################################
// ##  Sheet Announcer  —  from tekmetric-sheet-announcer.user.js v1.2 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('sheetann', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - Install on the announcement PC (NOT the TV computer). Keep any Tekmetric page open there
    (the Tech Board is fine). It works alongside the New Vehicle Announcer — they take turns.
  - In the "Shop TV Board" Google Sheet, open your shop's tab — "Announce" (Longview) or
    "Announce Tyler" (Tyler) — and type in a NEW row. Each shop only hears its own tab:
        A: what to say            e.g.  Lunch is here!
        B: times (optional 1–3)   e.g.  2
    Within about 20 seconds that PC chimes and reads it once (or the number of times in B).
  - Each row is read once. Changing a row's text reads it again. Old rows can be deleted any time.
    To repeat an old announcement, type it again in a new row.
  - When the PC first opens Tekmetric (or after it was off 30+ minutes) it just learns what's already
    in the sheet — it doesn't read the old rows.
  - Quiet before 7 AM and after 7 PM (same as the vehicle announcements). Change below.
  - Chrome blocks the voice until the page is clicked once. If that happens an orange
    "Click once to turn on announcements" button appears; click it and the missed ones play.
    (Or start Chrome with --autoplay-policy=no-user-gesture-required — see TV-SOUND-ON-STARTUP.txt.)
  - Several Tekmetric tabs open? Only one of them reads the sheet, so nothing is said twice.
  - First run: Tampermonkey may ask to let this script reach docs.google.com — click "Always allow".
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  const SHEET_ID     = '1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g';   // "Shop TV Board"
  const SHEET_TABS   = { '10130': 'Announce', '12649': 'Announce Tyler' };   // each shop reads its own tab (by the shop in the Tekmetric URL)
  const CHECK_SEC    = 20;     // how often to look at the sheet
  const VOICE_NAME   = 'Google US English';  // falls back to 'Google UK English Female', then any English voice
  const CHIME        = true;
  const VOICE_RATE   = 0.95;
  const VOICE_VOLUME = 1;
  const QUIET_BEFORE = 7;      // no announcements before 7 AM ...
  const QUIET_AFTER  = 19;     // ... or after 7 PM (24-hour clock). Set 0 and 24 for always.
  // ============================================

  // ---------- only one Tekmetric tab on this PC does the checking ----------
  const ME = Math.random().toString(36).slice(2);
  const LEAD = 'jsa-leader';
  function isLeader() {
    try {
      const l = JSON.parse(localStorage.getItem(LEAD) || 'null');
      if (!l || l.id === ME || Date.now() - l.ts > 45000) { localStorage.setItem(LEAD, JSON.stringify({ id: ME, ts: Date.now() })); return true; }
    } catch { return true; }
    return false;
  }
  window.addEventListener('pagehide', () => { try { const l = JSON.parse(localStorage.getItem(LEAD) || 'null'); if (l && l.id === ME) localStorage.removeItem(LEAD); } catch {} });

  // ---------- sound (same chime + voice as the vehicle announcer) ----------
  let audioCtx = null;
  function unlockSound() {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch {}
    try { speechSynthesis.getVoices(); } catch {}
    const b = document.getElementById('jsa-sound'); if (b) b.remove();
    if (held.length) { held.splice(0).forEach((t) => queue.push(t)); run(); }
  }
  ['click', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, unlockSound, { capture: true }));
  try { speechSynthesis.getVoices(); } catch {}
  function voicesReady() {
    return new Promise((res) => {
      try { if (speechSynthesis.getVoices().length) return res(); } catch { return res(); }
      const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); clearTimeout(t); res(); };
      const t = setTimeout(done, 4000);
      speechSynthesis.addEventListener('voiceschanged', done);
    });
  }
  function chime() {
    if (!CHIME) return Promise.resolve();
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch { return Promise.resolve(); }
    return new Promise((res) => {
      const t = audioCtx.currentTime + 0.05;
      [[784, 0], [1046.5, 0.42], [1318.5, 0.84]].forEach(([f, d], i) => {   // rising G5, C6, E6
        const len = i === 2 ? 1.1 : 0.7;
        const o = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), g = audioCtx.createGain(), g2 = audioCtx.createGain();
        o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2; g2.gain.value = 0.15;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.6, t + d + 0.03);
        g.gain.setValueAtTime(0.6, t + d + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(audioCtx.destination);
        o.start(t + d); o2.start(t + d); o.stop(t + d + len + 0.05); o2.stop(t + d + len + 0.05);
      });
      setTimeout(res, 2100);
    });
  }
  function pickVoice() {
    const v = speechSynthesis.getVoices();
    return v.find((x) => x.name === VOICE_NAME) ||
           v.find((x) => x.name.toLowerCase().includes(VOICE_NAME.toLowerCase())) ||
           v.find((x) => x.name === 'Google UK English Female') ||
           v.find((x) => /^en/i.test(x.lang)) || null;
  }
  async function say(text) {          // 'ok' or 'blocked' (Chrome wants a click first)
    await voicesReady();
    let blocked = false;
    const once = () => new Promise((res) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
        u.rate = VOICE_RATE; u.volume = VOICE_VOLUME;
        u.onend = () => res(true);
        u.onerror = (e) => { if (e && e.error === 'not-allowed') { blocked = true; return res(true); } res(e && e.error === 'interrupted'); };
        speechSynthesis.resume();
        speechSynthesis.speak(u);
        setTimeout(() => res(true), 30000);
      } catch { res(true); }
    });
    if (!(await once())) { await new Promise((r) => setTimeout(r, 700)); await once(); }
    return blocked ? 'blocked' : 'ok';
  }
  // take turns with the New Vehicle Announcer on this PC
  const SPEAK_LOCK = 'jms-speaking';
  const lockBusy = () => { try { const t = +localStorage.getItem(SPEAK_LOCK) || 0; return Date.now() - t < 25000; } catch { return false; } };
  const lock = () => { try { localStorage.setItem(SPEAK_LOCK, String(Date.now())); } catch {} };
  const unlock = () => { try { localStorage.removeItem(SPEAK_LOCK); } catch {} };

  const queue = [], held = []; let busy = false;
  function run() {
    if (busy) return;
    (async () => {
      busy = true;
      while (queue.length) {
        for (let i = 0; i < 40 && lockBusy(); i++) await new Promise((r) => setTimeout(r, 1000));   // wait for the other announcer
        const item = queue.shift();
        lock();
        await chime();
        let r = 'ok';
        for (let n = 0; n < item.times && r === 'ok'; n++) {
          lock();
          r = await say(item.text);
          if (n + 1 < item.times) await new Promise((res) => setTimeout(res, 900));
        }
        unlock();
        if (r === 'blocked') { held.push(item); held.splice(0, held.length - 5); showSoundButton(); }
        await new Promise((res) => setTimeout(res, 600));
      }
      busy = false;
    })();
  }
  function showSoundButton() {
    if (document.getElementById('jsa-sound')) return;
    const b = document.createElement('button');
    b.id = 'jsa-sound'; b.textContent = '🔇 Click once to turn on announcements';
    b.style.cssText = 'position:fixed;z-index:100002;right:14px;bottom:110px;padding:12px 18px;border:0;border-radius:10px;background:#e8642c;color:#fff;font:700 16px Inter,Roboto,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.3)';
    b.onclick = () => { unlockSound(); b.remove(); };
    document.body.appendChild(b);
  }

  // ---------- read the sheet ----------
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
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  // Longview keeps the old memory key so nothing already read gets read again
  const seenKey = (shop) => shop === '10130' ? 'jsa-seen' : 'jsa-seen-' + shop;
  let lastErr = '';
  function check() {
    if (!isLeader()) return;
    const shop = shopId(), SHEET_TAB = SHEET_TABS[shop], SEEN = seenKey(shop);
    if (!SHEET_TAB) return;   // not on a shop page (e.g. login screen) — wait until we know which shop this is
    GM_xmlhttpRequest({
      method: 'GET',
      url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET_TAB)}&headers=1&_=${Date.now()}`,
      timeout: 20000,
      onload: (r) => {
        if (r.status !== 200 || /^\s*</.test(r.responseText || '')) {
          if (!lastErr) console.warn('[Sheet Announcer] can’t read the sheet — share it “Anyone with the link: Viewer”.');
          lastErr = 'sheet'; return;
        }
        lastErr = '';
        // each row is known by its text (+ which copy of that text it is), so deleting old rows never re-reads the rest
        const count = {};
        const rows = parseCSV(r.responseText).slice(1)              // skip the header row
          .map((c) => ({ text: (c[0] || '').trim(), times: Math.max(1, Math.min(3, parseInt(c[1], 10) || 1)) }))
          .filter((x) => x.text)
          .map((x) => { const k = x.text.toLowerCase(); count[k] = (count[k] || 0) + 1; return { ...x, key: `${k}#${count[k]}` }; });
        let prev = null;
        try { prev = JSON.parse(localStorage.getItem(SEEN) || 'null'); } catch {}
        const save = () => { try { localStorage.setItem(SEEN, JSON.stringify({ ts: Date.now(), keys: rows.map((x) => x.key) })); } catch {} };
        if (!prev || !Array.isArray(prev.keys) || Date.now() - prev.ts > 30 * 60000) { save(); return; }   // first look / PC was off: just learn
        const known = new Set(prev.keys);
        const fresh = rows.filter((x) => !known.has(x.key));
        save();
        if (!fresh.length) return;
        const h = new Date().getHours();
        if (h < QUIET_BEFORE || h >= QUIET_AFTER) return;           // quiet hours: mark as read, say nothing
        fresh.slice(-5).forEach((x) => queue.push({ text: x.text, times: x.times }));   // at most 5 at once
        run();
      },
      onerror: () => { lastErr = 'net'; },
      ontimeout: () => { lastErr = 'net'; },
    });
  }
  // keep "last seen" fresh while this PC has Tekmetric open, so a short gap doesn't count as "was off"
  setInterval(() => { if (!isLeader() || !SHEET_TABS[shopId()]) return; const SEEN = seenKey(shopId()); try { const p = JSON.parse(localStorage.getItem(SEEN) || 'null'); if (p) { p.ts = Date.now(); localStorage.setItem(SEEN, JSON.stringify(p)); } } catch {} }, 60000);
  setInterval(check, CHECK_SEC * 1000);
  setTimeout(check, 3000);
})();
});

// #############################################################################################
// ##  RO Status Announcer (Q/C, Finished checking)  —  from tekmetric-status-announcer.user.js v2.0 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('statusann', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - Install in Tampermonkey (or tick it in Toolkit settings) on the office PC. Leave Tekmetric open on the
    Tech Board OR the Job Board. Nothing else is needed: it checks the Job Board every minute in a hidden frame.
  - Chime only, no voice. When an RO's label (on the Job Board card) changes to:
      Ready For Q/C       → one soft tone            "bong"
      Finished checking   → two soft rising tones    "bing-bong"
    Each RO that changes gets its own chime.
  - When the page first opens, or after it has been closed 30+ minutes, it just learns the board — no flood.
  - "🔔 RO chimes" (bottom-right, on the Tech Board / Job Board) plays both: first Ready For Q/C, then Finished checking.
  - Chrome blocks sound until the page is clicked once. If that happens an orange
    "Click once to turn on announcements" button appears; click it and the missed chimes play.
  - Same loudness as the New Vehicle Announcer's chime (CHIME_VOLUME), but soft-sounding tones.
  - Takes turns with the New Vehicle and Sheet Announcers, so they never play over each other.
  - Read only: it never changes an RO.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  // Label on the Job Board card (matched without caring about capitals/spaces) → which chime.
  // notes: [pitch in Hz, start in seconds]. Soft sine tones that fade out gently.
  const WATCH = [
    { re: /ready\s*for\s*q\s*\/?\s*c\b/i, name: 'Ready For Q/C',     notes: [[659.3, 0]] },                 // E5
    { re: /finished\s*checking/i,         name: 'Finished checking', notes: [[523.3, 0], [784.0, 0.45]] },  // C5 then G5
  ];
  const CHIME_VOLUME = 0.6;    // 0 to 1 — the same as the New Vehicle Announcer's chime
  const QUIET_BEFORE = 7;      // no chimes before 7 AM ...
  const QUIET_AFTER  = 19;     // ... or after 7 PM
  const REFRESH_MIN  = 1;      // check the Job Board every X minutes
  // ============================================

  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const isTechBoard = () => /\/tech-board\/?$/.test(location.pathname);
  const isJobBoard = () => /\/repair-orders\/?$/.test(location.pathname) && /view=column/.test(location.search);
  const watching = () => !!shopId() && (isTechBoard() || isJobBoard());
  const boardUrl = () => `/admin/shop/${shopId()}/repair-orders?view=column&board=ACTIVE&page=0`;
  const txt = (el) => (el.innerText || el.textContent || '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- sound ----------
  let audioCtx = null;
  function unlockSound() {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch {}
    const b = document.getElementById('jsa-sound'); if (b) b.remove();
    if (held.length) { held.splice(0).forEach((w) => queue.push(w)); run(); }
  }
  ['click', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, unlockSound, { capture: true }));
  async function chime(w) {          // 'ok' or 'blocked' (Chrome wants a click first)
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state !== 'running') await Promise.race([audioCtx.resume(), sleep(400)]);
      if (audioCtx.state !== 'running') return 'blocked';
    } catch { return 'blocked'; }
    const t = audioCtx.currentTime + 0.05, len = 1.4;
    w.notes.forEach(([f, d]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(CHIME_VOLUME, t + d + 0.08);   // soft start, no click
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t + d); o.stop(t + d + len + 0.05);
    });
    await sleep((Math.max(...w.notes.map((n) => n[1])) + len) * 1000);
    return 'ok';
  }
  // take turns with the New Vehicle / Sheet Announcers
  const SPEAK_LOCK = 'jms-speaking';
  const lockBusy = () => { try { return Date.now() - (+localStorage.getItem(SPEAK_LOCK) || 0) < 25000; } catch { return false; } };
  const lock = () => { try { localStorage.setItem(SPEAK_LOCK, String(Date.now())); } catch {} };
  const unlock = () => { try { localStorage.removeItem(SPEAK_LOCK); } catch {} };
  const queue = [], held = []; let busy = false;
  function run() {
    if (busy) return;
    (async () => {
      busy = true;
      while (queue.length) {
        for (let i = 0; i < 40 && lockBusy(); i++) await sleep(1000);
        const w = queue.shift();
        lock();
        const r = await chime(w);
        unlock();
        if (r === 'blocked') { held.push(w); held.splice(0, held.length - 5); showSoundButton(); }
        await sleep(800);
      }
      busy = false;
    })();
  }
  function showSoundButton() {
    if (document.getElementById('jsa-sound')) return;
    const b = document.createElement('button');
    b.id = 'jsa-sound'; b.textContent = '🔇 Click once to turn on announcements';
    b.style.cssText = 'position:fixed;z-index:100002;right:14px;bottom:110px;padding:12px 18px;border:0;border-radius:10px;background:#e8642c;color:#fff;font:700 16px Inter,Roboto,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.3)';
    b.onclick = () => { unlockSound(); b.remove(); };
    document.body.appendChild(b);
  }
  function announce(ro, w, force) {   // one chime per RO
    const h = new Date().getHours();
    if (!force && (h < QUIET_BEFORE || h >= QUIET_AFTER)) return;
    queue.push(w);
    run();
  }

  // ---------- Test button ----------
  const test = document.createElement('button');
  test.textContent = '🔔 RO chimes';
  test.title = 'Plays both chimes: first Ready For Q/C (one tone), then Finished checking (two tones)';
  test.style.cssText = 'position:fixed;z-index:100001;right:90px;bottom:14px;padding:7px 12px;border:0;border-radius:8px;background:#1e2a30;color:#fff;font:600 13px Inter,Roboto,sans-serif;opacity:.6;cursor:pointer';
  test.onclick = () => { unlockSound(); announce('', WATCH[0], true); announce('', WATCH[1], true); };
  document.body.appendChild(test);
  setInterval(() => { test.style.display = watching() ? '' : 'none'; }, 3000);
  test.style.display = watching() ? '' : 'none';

  // ---------- read the Job Board ----------
  // { ro: index into WATCH, or -1 for any other label }
  function readBoard(doc) {
    const links = [...doc.querySelectorAll('main a[href*="/repair-orders/"]')].filter((a) => /^RO#\s*\d+/.test(txt(a).trim()));
    if (!links.length) return null;
    const map = {};
    for (const a of links) {
      const ro = txt(a).trim().match(/^RO#\s*(\d+)/)[1];
      let card = a;   // climb to the card: the biggest box that still holds only this one RO
      while (card.parentElement && (txt(card.parentElement).match(/RO#\s*\d+/g) || []).length === 1) card = card.parentElement;
      const t = txt(card);
      map[ro] = WATCH.findIndex((w) => w.re.test(t));
    }
    return map;
  }
  const KEY = 'jsa-ro-status-' + shopId();
  function compare(now) {
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ts: Date.now(), map: now })); } catch {} };
    if (!prev || !prev.map || Date.now() - prev.ts > 30 * 60000) { save(); return; }   // first look / long gap: just learn
    const fresh = Object.keys(now).filter((ro) => now[ro] >= 0 && prev.map[ro] !== now[ro]);
    save();
    if (fresh.length > 6) return;   // something odd (board reshuffled) — stay quiet
    fresh.forEach((ro) => announce(ro, WATCH[now[ro]]));
  }

  // On the Job Board itself: read the page as it changes.
  const loadedAt = Date.now();
  let snap = '', snapAt = 0, timer = null;
  function check() {
    if (!isJobBoard()) return;
    const now = readBoard(document);
    if (!now) return;
    const k = JSON.stringify(now);
    if (k !== snap || Date.now() - snapAt < 2500 || Date.now() - loadedAt < 8000) {   // wait for the board to settle
      if (k !== snap) { snap = k; snapAt = Date.now(); }
      clearTimeout(timer); timer = setTimeout(check, 3000); return;
    }
    compare(now);
  }
  let pending = null;
  new MutationObserver(() => { if (!pending) pending = setTimeout(() => { pending = null; check(); }, 700); })
    .observe(document.body, { childList: true, subtree: true });

  // Every minute: load a fresh Job Board in a hidden frame and read it (works from the Tech Board too).
  let frameBusy = false;
  function checkFresh() {
    if (!watching() || frameBusy) return;
    frameBusy = true;
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1600px;height:900px;visibility:hidden;border:0';
    f.src = boardUrl();
    document.body.appendChild(f);
    const t0 = Date.now(); let last = '', lastAt = 0;
    const iv = setInterval(() => {
      let m = null; try { m = f.contentDocument && readBoard(f.contentDocument); } catch {}
      const k = m ? JSON.stringify(m) : '';
      if (k && k !== last) { last = k; lastAt = Date.now(); }
      const stable = k && Date.now() - lastAt >= 3000;
      if (stable || Date.now() - t0 > 45000) {
        clearInterval(iv); f.remove(); frameBusy = false;
        if (stable) compare(m);
      }
    }, 1000);
  }
  setInterval(checkFresh, REFRESH_MIN * 60000);
  setTimeout(checkFresh, 5000);
  check();

  window.__jsa = { readBoard, WATCH };   // for testing in the console
})();
});

// #############################################################################################
// ##  Appointment Reminders (on with Follow Up)  —  from tekmetric-appt-reminders.user.js v1.8 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('apptrem', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - From 2:00 PM on weekdays (Options page: time, days, wording) every Tekmetric tab shows a banner at the top:
      "Tomorrow's appointment reminders haven't been sent. [Send reminders]"
    The "📨 Reminders" button in the "⠿ Tools" box opens the same list any time.
  - Click "Send reminders". This tab opens tomorrow on the Appointments calendar (Friday: Monday, see Options)
    and lists each appointment: time, client first name, vehicle, and to send / sent by … / skipped (why).
  - "Text" opens Tekmetric's texting box for that client with the reminder typed in. Read it, press Tekmetric's Send.
    The line turns "sent" when the message shows up in the thread. If it doesn't, click "Mark sent".
    NOTHING is ever sent by this script.
  - Any advisor can open the list at any time (no lock, owner 12/30). Each line shows "sent · Christian 2:14" once
    anyone sent it (re-read every 20 s), and the top says who else has the list open right now.
  - Double check: before typing, Text looks at the client's conversation. If this reminder is already there, it types
    nothing and offers "Mark sent" or "Text anyway".
  - Skipped: arrived, canceled and no-show appointments, and clients with no phone number that has texting on.
  - Which number: the one the client was last texted at (from the thread), else the only number with texting on.
    Two or more numbers and no texts yet: the line shows a "Text …1234" button for each, the advisor picks.
  - The Shop TV Board sheet ("Reminders" tab) only gets appointment ID numbers, the shop, the date, the advisor's first
    name and the time. Client names and phone numbers never leave Tekmetric.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS       = ['10130', '12649'];          // Longview (SAR1) + Tyler (SAR2)
  const CITY        = { 10130: 'Longview', 12649: 'Tyler' };
  const SHEET_ID    = '1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g';   // "Shop TV Board"
  const REM_TAB     = 'Reminders';                 // formula tab: the claim/sent/done rows out of "Sticker Requests"
  const FORM_URL    = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD  = 'entry.1398448748';
  const HERE_MS     = 5 * 60000;                   // an "I'm in the list" check-in younger than this = that advisor is in it now
  const CHECKIN_MS  = 2 * 60000;                   // check in this often while the list is open
  const TZ          = 'America/Chicago';           // both shops
  // Options page (chrome.storage 'gm:reminders-settings'); in Tampermonkey these defaults apply.
  const DEFAULTS = {
    time: '14:00',              // banner shows from this time
    days: [1, 2, 3, 4, 5],      // Mon–Fri (0 = Sunday)
    friSat: false,              // on Friday also include Saturday (off: we're closed Saturdays, owner 12/30)
    friMon: true,               // on Friday include Monday
    message: 'Hi {first}, this is Spraggins Auto Repair in {city}. Reminder: your {vehicle} is scheduled with us {day} at {time}. Reply here if you need to reschedule. See you then!',
  };
  // ======================================

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const inShop = () => SHOPS.includes(shopId());
  const onAppts = () => /\/admin\/shop\/\d+\/appointments/.test(location.pathname);
  const gm = (o) => new Promise((res) => GM_xmlhttpRequest({ timeout: 15000, ...o, onload: res, onerror: () => res(null), ontimeout: () => res(null) }));
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromYmd = (s) => { const m = String(s).match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const clock = (ms) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(new Date(ms)).replace(/\s?([AP]M)/, ' $1');
  const clockShort = (ms) => clock(ms).replace(/ [AP]M$/, '');
  const shortDay = (s) => { const d = fromYmd(s); return `${DOW[d.getDay()].slice(0, 3)} ${d.getMonth() + 1}/${d.getDate()}`; };
  const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const nameCase = (s) => { s = String(s || '').trim(); return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])\S/g, (c) => c.toUpperCase()) : s; };

  function settings() {
    let s = null;
    try { if (typeof GM_getValue === 'function') s = GM_getValue('reminders-settings', null); } catch {}
    const o = { ...DEFAULTS };
    if (s && /^\d{1,2}:\d\d$/.test(s.time || '')) o.time = s.time;
    if (s && Array.isArray(s.days)) o.days = s.days.map(Number).filter((n) => n >= 0 && n <= 6);
    if (s && typeof s.friSat === 'boolean') o.friSat = s.friSat;
    if (s && typeof s.friMon === 'boolean') o.friMon = s.friMon;
    if (s && typeof s.message === 'string' && s.message.trim()) o.message = s.message.trim();
    return o;
  }

  // ---- which days does today's batch cover? ----
  // forDate (the batch's name in the sheet) = the next day after today, skipping Sunday. Same on every PC.
  // days = the appointment days on the list: Mon–Thu = tomorrow; Friday = Monday (+ Saturday if ticked in Options); Saturday = Monday.
  function batchFor(now, set) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let next = addDays(today, 1);
    if (next.getDay() === 0) next = addDays(next, 1);
    let days = [next];
    if (today.getDay() === 5) {
      days = [];
      if (set.friSat) days.push(addDays(today, 1));
      if (set.friMon || !set.friSat) days.push(addDays(today, 3));
    }
    let tag = ''; try { tag = TEST ? localStorage.getItem('sar-rem-testrun') || '' : ''; } catch {}
    return { forDate: ymd(next) + (tag ? '#' + tag : ''), days: days.map(ymd) };
  }
  const batchLabel = (b) => {
    const t = ymd(addDays(new Date(), 1));
    if (b.days.length === 1 && b.days[0] === t) return 'Tomorrow';
    return b.days.map((d) => DOW[fromYmd(d).getDay()]).join(' & ');
  };
  function reminderDue(now, set) {
    if (!set.days.includes(now.getDay())) return false;
    const [h, m] = set.time.split(':').map(Number);
    return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
  }

  // Test mode (localStorage 'sar-rem-test' = '1' on a test PC): rows get test:true and only test rows are read,
  // so a test never shows up as "claimed" or "sent" on the shop's real PCs.
  const TEST = (() => { try { return localStorage.getItem('sar-rem-test') === '1'; } catch { return false; } })();

  // ---- this computer (Chrome profile) ----
  // A random id, so two windows signed in as the same person still count as two senders.
  const PC = (() => {
    let id = '';
    try { id = (TEST && sessionStorage.getItem('sar-rem-pc')) || localStorage.getItem('sar-rem-pc') || ''; } catch {}
    if (!id) { id = Math.random().toString(36).slice(2, 10); try { localStorage.setItem('sar-rem-pc', id); } catch {} }
    return id;
  })();
  let me = null;
  async function whoAmI() {
    if (me) return me;
    try { const r = await fetch('/api/profile', { credentials: 'include' }); const p = r.ok ? await r.json() : null; me = (p && (p.firstName || p.fullName)) || ''; } catch { me = ''; }
    return me;
  }

  // ================= SHARED STATUS (Reminders tab of the Shop TV Board sheet) =================
  // Rows (through the Google Form, no client names or phone numbers):
  //   {type:'claim', shop, forDate, days, advisor, pc, time}   "I'm in the list" check-in (no lock since 1.8)
  //   {type:'sent',  shop, forDate, appointmentId, advisor, pc, time}
  //   {type:'done',  shop, forDate, advisor, pc, time, sent, total}
  // The tab lists them in the order Google got them.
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
  // Form timestamp "12/30/2026 14:05:03" (the sheet's own clock) → ms
  function formTime(s) {
    const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d\d):(\d\d)/);
    return m ? new Date(+m[3], +m[1] - 1, +m[2], +m[4], +m[5], +m[6]).getTime() : 0;
  }
  const LOCAL = 'sar-rem-local';     // rows this computer sent that the sheet may not show yet
  const localRows = () => { try { return JSON.parse(localStorage.getItem(LOCAL) || '[]'); } catch { return []; } };
  let sheetCache = null, sheetAt = 0;
  async function readSheet(fresh) {
    if (!fresh && sheetCache && Date.now() - sheetAt < 45000) return sheetCache;
    const r = await gm({ method: 'GET', url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(REM_TAB)}&headers=1&_=${Date.now()}` });
    const ok = !!(r && r.status === 200 && !/^\s*</.test(r.responseText || ''));
    const rows = [];
    if (ok) {
      parseCSV(r.responseText).slice(1).forEach((c) => {
        try { const x = JSON.parse(c[1] || ''); if (x && /^(claim|sent|done)$/.test(x.type) && !!x.test === TEST) { x.fts = +x.time || formTime(c[0]) || 0; rows.push(x); } } catch {}
      });
    } else if (sheetCache) return sheetCache;
    rows.ok = ok;
    sheetCache = rows; sheetAt = Date.now();
    return rows;
  }
  async function post(rec) {
    if (TEST) rec.test = true;
    try { const a = localRows().filter((x) => Date.now() - x.time < 2 * 86400000); a.push(rec); localStorage.setItem(LOCAL, JSON.stringify(a.slice(-300))); } catch {}
    sheetCache = null;
    const r = await gm({ method: 'POST', url: FORM_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(rec))}` });
    return !!(r && r.status < 400);
  }
  const sameRow = (a, b) => a.type === b.type && a.pc === b.pc && +a.time === +b.time;

  // No lock (owner 12/30: one office, anyone may work the list). What every PC sees:
  //   sent  = which appointments got their reminder, and by whom (this computer's own rows count right away)
  //   here  = who else has the list open now ("claim" rows are a "I'm in the list" check-in, posted on opening and
  //           every 2 minutes while the list is open; one younger than 5 minutes = still in)
  //   done  = everybody on the list got one ("done" row with total > 0), or an advisor clicked "Nothing to send"
  //           (how:'nothing'). Versions up to 1.3 posted 0-of-0 rows by themselves (12/30): those are ignored.
  function batchState(rows, shop, forDate, now) {
    const mine = rows.filter((x) => String(x.shop) === String(shop) && x.forDate === forDate);
    localRows().filter((x) => !!x.test === TEST && String(x.shop) === String(shop) && x.forDate === forDate && x.type === 'sent' && !mine.some((y) => sameRow(x, y)))
      .forEach((x) => mine.push({ ...x, fts: +x.time, local: true }));
    let done = null, first = 0;
    const sent = {}, here = {};
    mine.forEach((r) => {
      if (r.type === 'claim') {
        if (!first) first = r.fts;
        if (r.pc !== PC && now - r.fts < HERE_MS && (!here[r.pc] || here[r.pc].fts < r.fts)) here[r.pc] = r;
      } else if (r.type === 'sent') {
        const id = String(r.appointmentId);
        if (!sent[id]) sent[id] = r;
      } else if (r.type === 'done' && (+r.total > 0 || r.how === 'nothing')) done = r;
    });
    const others = [...new Set(Object.values(here).map((r) => r.advisor || 'Another advisor'))];
    return { done, sent, others, first, sentCount: Object.keys(sent).length, ok: rows.ok !== false };
  }

  // ================= READ THE APPOINTMENTS ON THE CALENDAR (display only) =================
  // Each calendar box (.rbc-event) carries Tekmetric's own appointment record (React props): id, startTime, status,
  // customer {firstName, phone[] {number, textable}}, vehicle {year, make, model}. Boxes with no client = blocked time.
  // Those props live in the PAGE's JavaScript. The Chrome extension and Tampermonkey run this script walled off from it
  // (they see the page, not its JavaScript objects), so a tiny reader is put into the page itself (a <script> tag;
  // Tekmetric has no CSP). It tags each box with data-sar-appt="<id>" and hands back only what the list needs, as text.
  function PAGE_READER(key) {
    const out = [];
    document.querySelectorAll('.rbc-event').forEach((el) => {
      const k = Object.keys(el).find((x) => x.startsWith('__reactFiber'));
      let f = k && el[k], ev = null;
      for (let i = 0; f && i < 15; i++, f = f.return) { const p = f.memoizedProps; if (p && p.event && p.event.id) { ev = p.event; break; } }
      if (!ev) return;
      el.setAttribute('data-sar-appt', String(ev.id));
      const c = ev.customer, v = ev.vehicle || {};
      out.push({ id: String(ev.id), startTime: ev.startTime, status: ev.status, title: ev.title,
        customer: c ? { firstName: c.firstName, contactFirstName: c.contactFirstName, phone: (c.phone || []).map((p) => ({ number: p.number, textable: p.textable })) } : null,
        vehicle: { year: v.year, make: v.make, model: v.model } });
    });
    document.dispatchEvent(new CustomEvent(key, { detail: JSON.stringify(out) }));
  }
  function pageRecords() {
    return new Promise((res) => {
      const key = 'sar-rem-read-' + Math.random().toString(36).slice(2);
      const t = setTimeout(() => res(null), 3000);
      document.addEventListener(key, (e) => { clearTimeout(t); try { res(JSON.parse(e.detail || '[]')); } catch { res(null); } }, { once: true });
      // Chrome extension: its page-reader.js runs inside the page and runs the reader for us (a <script> tag added
      // from the extension doesn't run, 12/30). Tampermonkey: a <script> tag.
      if (document.documentElement.hasAttribute('data-sar-page-run')) {
        document.dispatchEvent(new CustomEvent('sar-page-run', { detail: JSON.stringify({ key, code: PAGE_READER.toString() }) }));
        return;
      }
      const s = document.createElement('script');
      s.textContent = `(${PAGE_READER.toString()})(${JSON.stringify(key)});`;
      (document.head || document.documentElement).appendChild(s);
      s.remove();
    });
  }
  const dayUrl = (shop, day) => `/admin/shop/${shop}/appointments?view=day&dayViewResource=DEFAULT&date=${day}`;
  const pageDate = () => (new URLSearchParams(location.search).get('date') || '').slice(0, 10);
  const calLabelOk = (day) => {
    const d = fromYmd(day);
    const want = `${DOW[d.getDay()]} ${d.toLocaleString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2, '0')}`.toLowerCase();
    return [...document.querySelectorAll('button')].some((b) => (b.textContent || '').trim().toLowerCase() === want);
  };
  async function readDay(day) {
    for (let i = 0; i < 60 && !calLabelOk(day); i++) await sleep(250);
    if (!calLabelOk(day)) return null;
    // wait for the boxes to load and settle: at least 3 s, then the same count twice in a row. The calendar can take
    // over 10 s to draw its boxes, so an empty-looking day waits up to 25 s before it counts as empty.
    let n = -1;
    for (let i = 0; i < 36; i++) {
      await sleep(700);
      const c = document.querySelectorAll('.rbc-event').length;
      if (c === n && i >= 4 && (c > 0 || i >= 35)) break;
      n = c;
    }
    const recs = await pageRecords();
    // boxes on screen but no records read = the reader didn't work: say so instead of "no appointments"
    if (!recs || (!recs.length && document.querySelectorAll('.rbc-event').length)) return null;
    const seen = new Set(), out = [];
    recs.forEach((e) => {
      if (!e || seen.has(e.id)) return;
      seen.add(e.id);
      const start = new Date(e.startTime);
      if (isNaN(start) || ymd(start) !== day || !e.customer) return;       // other days / blocked time
      const c = e.customer, v = e.vehicle || {};
      const st = String(e.status || '').toUpperCase();
      // the numbers with texting on (last 4 digits). Which one gets the text is decided when the box opens (openText):
      // the number we last texted, else the only one, else the advisor picks. "Primary" isn't trusted (owner 12/30).
      const ok = (c.phone || []).filter((p) => p && p.textable && String(p.number || '').replace(/\D/g, '').length >= 10);
      const nums = [...new Set(ok.map((p) => String(p.number).replace(/\D/g, '').slice(-4)))];
      const textable = nums.length > 0;
      let skip = '';
      if (st === 'ARRIVED') skip = 'arrived';
      else if (/CANCEL/.test(st)) skip = 'canceled';
      else if (st === 'NO_SHOW') skip = 'no-show';
      else if (!textable) skip = 'no number with texting on';
      out.push({ id: String(e.id), day, start: start.getTime(), first: nameCase(c.firstName || c.contactFirstName || ''),
        vehicle: [v.year, v.make, v.model].filter(Boolean).join(' ') || (String(e.title || '').match(/'s\s+(.+)$/) || ['', ''])[1].trim(), skip, nums });
    });
    return out.sort((a, b) => a.start - b.start);
  }

  // ================= THE RUN (survives the page loads between days, this tab only) =================
  // sessionStorage 'sar-rem-run' = {shop, forDate, days, appts:{day:[…]}, pending}. Client first names stay in this tab.
  const RUN = 'sar-rem-run';
  const getRun = () => { try { return JSON.parse(sessionStorage.getItem(RUN) || 'null'); } catch { return null; } };
  const setRun = (r) => { try { if (r) sessionStorage.setItem(RUN, JSON.stringify(r)); else sessionStorage.removeItem(RUN); } catch {} };

  function message(a, set, run) {
    const t = ymd(addDays(new Date(), 1));
    const day = a.day === t ? 'tomorrow' : DOW[fromYmd(a.day).getDay()];
    return set.message.replace(/\{first\}/g, a.first || 'there').replace(/\{city\}/g, CITY[run.shop] || '')
      .replace(/\{vehicle\}/g, a.vehicle || 'vehicle').replace(/\{day\}/g, day).replace(/\{time\}/g, clock(a.start));
  }

  // "Send reminders" / "📨 Reminders" clicked: open the list (anyone, any time)
  async function startRun() {
    const shop = shopId(), set = settings(), b = batchFor(new Date(), set);
    const r = getRun();
    if (r && r.shop === shop && r.forDate === b.forDate) return continueRun();
    setRun({ shop, forDate: b.forDate, days: b.days, appts: {}, pending: null });
    await checkIn(true);
    continueRun();
  }
  // "I'm in the list" check-in (no client data), on opening and every 2 minutes while the list is open
  let lastCheckIn = 0;
  async function checkIn(force) {
    const run = getRun();
    if (!run || !document.getElementById('sar-rem-pan') && !force) return;
    if (!force && Date.now() - lastCheckIn < CHECKIN_MS) return;
    lastCheckIn = Date.now();
    await post({ type: 'claim', shop: run.shop, forDate: run.forDate, days: run.days, advisor: await whoAmI(), pc: PC, time: Date.now() });
  }

  // read each day on the calendar (one page load per day), then show the list
  async function continueRun() {
    const run = getRun();
    if (!run || run.shop !== shopId()) return;
    const todo = run.days.find((d) => !run.appts[d]);
    if (todo) {
      if (!onAppts() || pageDate() !== todo) { location.assign(dayUrl(run.shop, todo)); return; }
      showPanel(`Reading ${shortDay(todo)} on the calendar…`);
      const list = await readDay(todo);
      if (!list) { showPanel(`⚠ Couldn't read the appointments for ${shortDay(todo)} on the calendar. <button class="retry">Try again</button>`); return; }
      const r2 = getRun(); if (!r2) return;
      r2.appts[todo] = list; setRun(r2);
      return continueRun();
    }
    if (run.pending && run.pending.text) {
      const a = allAppts(run).find((x) => x.id === run.pending.text);
      if (a && onAppts() && pageDate() === a.day) { const to = run.pending.to, anyway = !!run.pending.anyway; run.pending = null; setRun(run); drawPanel(); openText(a, to, anyway); return; }
      if (a && (!onAppts() || pageDate() !== a.day)) { location.assign(dayUrl(run.shop, a.day)); return; }
      run.pending = null; setRun(run);
    }
    drawPanel();
  }
  const allAppts = (run) => run.days.flatMap((d) => run.appts[d] || []);

  // ================= THE LIST PANEL =================
  let panelState = null;   // {st, watching:{id}, marked:Set, choose:Set, inThread:Set}
  function panelEl() {
    let p = document.getElementById('sar-rem-pan');
    if (!p) {
      p = document.createElement('div');
      p.id = 'sar-rem-pan';
      p.innerHTML = '<div class="hd"><span class="tt">📨 Appointment reminders</span><span><button class="mn" title="Make smaller">–</button><button class="cl" title="Close">✕</button></span></div><div class="bd"></div>';
      document.body.appendChild(p);
      p.querySelector('.cl').onclick = () => { setRun(null); p.remove(); panelState = null; refreshBanner(true); };
      p.querySelector('.mn').onclick = () => p.classList.toggle('min');
    }
    return p;
  }
  function showPanel(html) {
    const p = panelEl();
    p.querySelector('.bd').innerHTML = `<div class="msg">${html}</div>`;
    const rt = p.querySelector('.retry'); if (rt) rt.onclick = () => { const r = getRun(); if (r) { r.appts = {}; setRun(r); } continueRun(); };
  }

  let drawing = false;
  async function drawPanel(fresh) {
    const run = getRun();
    if (!run) return;
    if (drawing) return;
    drawing = true;
    try {
      panelEl();
      if (!panelState || panelState.forDate !== run.forDate) panelState = { forDate: run.forDate, st: null, watching: null, marked: new Set(), choose: new Set(), inThread: new Set() };
      panelState.st = batchState(await readSheet(fresh), run.shop, run.forDate, Date.now());
      render();
    } finally { drawing = false; }
  }

  function render() {
    const run = getRun(), p = document.getElementById('sar-rem-pan');
    if (!run || !p || !panelState || !panelState.st) return;
    const st = panelState.st;
    const list = allAppts(run);
    const toSend = list.filter((a) => !a.skip);
    const nSent = toSend.filter((a) => st.sent[a.id]).length;
    let head = st.done && st.done.how === 'nothing' && !toSend.length
      ? `<div class="st ok">✔ Nothing to send (checked by ${esc(st.done.advisor || '?')} at ${clock(st.done.fts)}).</div>`
      : `<div class="st me">${nSent} of ${toSend.length} sent</div>`;
    // nobody is locked out: just say who else has the list open right now
    if (st.others.length) head += `<div class="st lock">👥 Also in the reminders now: ${esc(st.others.join(', '))}. Check the line says "to send" before you text.</div>`;
    const lines = run.days.map((d) => {
      const day = (run.appts[d] || []);
      return `<div class="dy">${esc(shortDay(d))}${day.length ? '' : ' — no appointments'}</div>` + day.map((a) => {
        const s = st.sent[a.id];
        const stat = s ? `<span class="sn">✔ ${s.how === 'thread' ? 'already in the conversation' : 'sent'} · ${esc(s.advisor || '?')} ${clockShort(s.fts)}</span>` : a.skip ? `<span class="sk">skipped — ${esc(a.skip)}</span>` : '<span class="ts">to send</span>';
        const dupe = panelState.inThread.has(a.id);
        const can = !s && !a.skip;
        const watching = panelState.watching && panelState.watching.id === a.id;
        return `<div class="ln${s ? ' done' : ''}${a.skip ? ' skip' : ''}" data-id="${esc(a.id)}">
          <span class="tm">${clock(a.start)}</span><span class="nm">${esc(a.first || '?')}</span><span class="vh">${esc(a.vehicle)}${a.skip ? '' : `<span class="to">${a.used ? 'to …' + esc(a.used) : (a.nums || []).length > 1 ? (a.nums.length) + ' numbers' : (a.nums || []).length ? 'to …' + esc(a.nums[0]) : ''}</span>`}</span>${stat}
          <span class="bt">${can && dupe ? '<button class="mk">Mark sent</button><button class="tx" data-anyway="1">Text anyway</button>'
            : can && panelState.choose.has(a.id) ? a.nums.map((n) => `<button class="tx" data-to="${esc(n)}">Text …${esc(n)}</button>`).join('')
            : can ? `<button class="tx">${watching ? 'Text again' : 'Text'}</button>${watching || panelState.marked.has(a.id) ? '<button class="mk">Mark sent</button>' : ''}` : ''}</span></div>`;
      }).join('');
    }).join('');
    p.querySelector('.bd').innerHTML = head + lines +
      `<div class="ft">${!list.length ? '<button class="rd">Read the calendar again</button>' : ''}${!toSend.length && !st.done ? '<button class="fin">Nothing to send</button>' : ''}<span class="note">Nothing is sent by this list: press Send in Tekmetric's texting box. Message wording: extension Options.</span></div>`;
    p.querySelectorAll('.ln').forEach((ln) => {
      const a = list.find((x) => x.id === ln.dataset.id);
      const mk = ln.querySelector('.mk');
      ln.querySelectorAll('.tx').forEach((tx) => { tx.onclick = () => textClicked(a, tx.dataset.to || a.used || '', !!tx.dataset.anyway); });
      if (mk) mk.onclick = () => markSent(a, panelState.inThread.has(a.id) ? 'thread' : 'button');
    });
    const fin = p.querySelector('.fin'); if (fin) fin.onclick = () => finish();
    const rd = p.querySelector('.rd'); if (rd) rd.onclick = () => { const r = getRun(); if (r) { r.appts = {}; setRun(r); } panelState = null; continueRun(); };
    // everybody on the list got one → "done" (so the banner turns green on every PC). An EMPTY list never finishes by
    // itself (a calendar that hadn't loaded would mark the day done everywhere): the advisor clicks "Nothing to send".
    if (toSend.length && nSent === toSend.length && !st.done && !panelState.doneSent) finish();
  }

  let finishing = false;
  async function finish() {
    const run = getRun(); if (!run || finishing) return;
    const st = panelState && panelState.st; if (!st) return;
    const toSend = allAppts(run).filter((a) => !a.skip);
    const sent = toSend.filter((a) => st.sent[a.id]).length;
    if (!toSend.length && !confirm('No appointments to text were found. Mark these reminders as done for everyone?')) return;
    finishing = true; panelState.doneSent = true;
    const rec = { type: 'done', shop: run.shop, forDate: run.forDate, advisor: await whoAmI(), pc: PC, time: Date.now(), sent, total: toSend.length };
    if (!toSend.length) rec.how = 'nothing';
    await post(rec);
    finishing = false;
    await drawPanel(true);
    refreshBanner(true);
  }

  // ================= TEXT: open Tekmetric's texting box with the reminder typed in =================
  async function textClicked(a, to, anyway) {
    const run = getRun(); if (!run) return;
    // read the sheet again right before anything is typed: someone else may have just sent it
    panelState.st = batchState(await readSheet(true), run.shop, run.forDate, Date.now());
    const s = panelState.st.sent[a.id];
    if (s) { render(); flash(`Already sent by ${s.advisor || 'another advisor'} at ${clock(s.fts)}.`); return; }
    if (anyway) panelState.inThread.delete(a.id);
    if (!onAppts() || pageDate() !== a.day) { run.pending = { text: a.id, to, anyway: !!anyway }; setRun(run); location.assign(dayUrl(run.shop, a.day)); return; }
    openText(a, to, !!anyway);
  }
  // remember which number this appointment's text went to (shown on the line, used by "Text again")
  function setUsed(a, to) {
    a.used = to;
    const run = getRun(); if (!run) return;
    (run.appts[a.day] || []).forEach((x) => { if (x.id === a.id) x.used = to; });
    setRun(run);
  }
  const chatBox = () => [...document.querySelectorAll('textarea')].find((t) => /type a message/i.test(t.placeholder || ''));
  const chatPanel = (ta) => ta && (ta.closest('.fixed') || ta.parentElement);
  const bubbles = (panel) => [...panel.querySelectorAll('.whitespace-pre-wrap.break-words')].map((b) => norm(b.textContent));
  async function openText(a, to, anyway) {
    const run = getRun(), set = settings();
    if (!run) return;
    await pageRecords();     // (re)tags the boxes with data-sar-appt
    const card = [...document.querySelectorAll('.rbc-event[data-sar-appt]')].find((el) => el.getAttribute('data-sar-appt') === a.id);
    if (!card) { flash('⚠ Couldn\'t find that appointment on the calendar.'); return; }
    // close any open texting box first, so we never type into the wrong client's thread
    const old = chatBox(); if (old) { const x = chatPanel(old).querySelector('svg[data-testid=CloseIcon]'); if (x) x.closest('button').click(); await sleep(500); }
    card.click();
    let msgBtn = null;
    for (let i = 0; i < 20 && !msgBtn; i++) { await sleep(200); msgBtn = [...document.querySelectorAll('.MuiPopover-paper button[aria-label=Message]')].pop(); }
    if (!msgBtn) { flash('⚠ The appointment pop-up has no Message button (no phone number?). Text this client by hand.'); return; }
    msgBtn.click();
    let ta = null;
    for (let i = 0; i < 25 && !ta; i++) { await sleep(200); ta = chatBox(); }
    if (!ta) { flash('⚠ Tekmetric\'s texting box didn\'t open.'); return; }
    const panel = chatPanel(ta);
    await sleep(600);
    if (a.first && !norm(panel.innerText).includes(norm(a.first))) { flash(`⚠ The texting box isn't for ${a.first}. Nothing typed.`); return; }
    // Double check (owner 12/30): is this reminder already in the conversation (sent from another PC, or by hand)?
    // Then type nothing; the line offers "Mark sent" or "Text anyway".
    if (!anyway) {
      for (let i = 0; i < 10 && !bubbles(panel).length; i++) await sleep(300);    // the thread can load a moment later
      const want = norm(message(a, set, run)), vh = norm(a.vehicle), tm = norm(clock(a.start));
      const hit = bubbles(panel).some((b) => b.includes(want) || (b.includes('scheduled with us') && b.includes(tm) && (!vh || b.includes(vh))));
      if (hit) {
        if (panelState) { panelState.inThread.add(a.id); render(); }
        flash(`This reminder is already in ${a.first || 'the client'}'s conversation. Nothing typed. Click "Mark sent", or "Text anyway" if that was an old one.`);
        return;
      }
    }
    // Which number: the one the advisor picked, else the one we last texted (the newest "To: (903) 555-1234" in the
    // "All Messages" thread), else the only number with texting on. Two or more and no history: the advisor picks.
    const nums = a.nums || [];
    if (!to) {
      const last = [...panel.textContent.matchAll(/To:\s*\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*(\d{4})/g)].map((m) => m[1]).pop() || '';
      if (last && nums.includes(last)) to = last;
      else if (nums.length === 1) to = nums[0];
    }
    if (!to) {
      if (panelState) { panelState.choose.add(a.id); render(); }
      flash(`${a.first || 'This client'} has ${nums.length} numbers with texting on and no texts yet. Pick the number on the list. Nothing typed.`);
      return;
    }
    // Tekmetric opens the thread on "All Messages"; switch it to that number (the arrow next to the client's name),
    // so the text goes there. Picking a number only changes the view.
    a.to4 = to;
    {
      const arrow = panel.querySelector('svg[data-testid=KeyboardArrowDownIcon]');
      if (arrow) { (arrow.closest('button') || arrow.parentElement).click(); await sleep(700); }
      const menu = [...document.querySelectorAll('.MuiPopover-paper, .MuiMenu-paper')].pop();
      const item = menu && [...menu.querySelectorAll('[role=menuitem], li')].find((li) => li.textContent.replace(/\D/g, '').endsWith(a.to4));
      if (!item) { if (menu) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); flash(`⚠ Couldn't pick the number ending ${a.to4} in the texting box. Nothing typed.`); return; }
      item.click();
      await sleep(1200);
      if (!panel.isConnected || !panel.textContent.replace(/\D/g, '').includes(a.to4)) { flash(`⚠ The texting box didn't switch to …${a.to4}. Nothing typed.`); return; }
    }
    ta = chatBox() || ta;
    setUsed(a, to);
    if (panelState) panelState.choose.delete(a.id);
    const text = message(a, set, run);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, text);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
    watchSend(a, chatPanel(ta) || panel, ta, text);
  }

  // The line turns "sent" when the message appears in the thread after the advisor presses Send.
  let watchTimer = null;
  function watchSend(a, panel, ta, text) {
    clearInterval(watchTimer);
    panelState.watching = { id: a.id };
    panelState.marked.add(a.id);
    render();
    const want = norm(text).slice(0, 60);
    const before = bubbles(panel);
    const countBefore = before.filter((t) => t.includes(want)).length;
    const t0 = Date.now();
    watchTimer = setInterval(() => {
      const box = chatBox();
      if (!panel.isConnected || !box || Date.now() - t0 > 20 * 60000) { clearInterval(watchTimer); return; }   // closed: "Mark sent" stays
      const now = bubbles(panel);
      const same = now.filter((t) => t.includes(want)).length > countBefore;
      const edited = !box.value.trim() && now.length > before.length && now[now.length - 1] !== before[before.length - 1];
      if (same || edited) { clearInterval(watchTimer); markSent(a, same ? 'seen' : 'seen-edited'); }
    }, 500);
  }
  async function markSent(a, how) {
    const run = getRun(); if (!run) return;
    if (panelState.st.sent[a.id]) return;
    const rec = { type: 'sent', shop: run.shop, forDate: run.forDate, appointmentId: a.id, advisor: await whoAmI(), pc: PC, time: Date.now() };
    if (how === 'button') rec.how = 'marked';
    if (how === 'thread') rec.how = 'thread';      // the reminder was already in the client's conversation
    panelState.st.sent[a.id] = { ...rec, fts: rec.time };     // shows right away on this computer
    if (panelState.watching && panelState.watching.id === a.id) panelState.watching = null;
    render();
    const ok = await post(rec);
    if (!ok) flash('⚠ Couldn\'t reach Google — saved on this computer; it goes to the sheet with the next one.');
    setTimeout(() => drawPanel(true), 4000);
  }
  // every 20 s while the list is open: read the sheet again (texts sent from other PCs, who else is in) + check in every 2 min
  setInterval(() => { if (document.getElementById('sar-rem-pan') && panelState && getRun()) { drawPanel(true); checkIn(false); } }, 20000);

  // ================= THE BANNER (every Tekmetric tab at this shop, from the set time) =================
  // A plain clock check in the page once a minute — no background alarms, and it reads only the Reminders tab.
  const HIDE = 'sar-rem-hide';
  async function refreshBanner(fresh) {
    await whoAmI();
    const set = settings(), now = new Date();
    const old = document.getElementById('sar-rem-ban');
    if (!inShop() || !reminderDue(now, set)) { if (old) old.remove(); return; }
    const b = batchFor(now, set);
    let hide = null; try { hide = JSON.parse(localStorage.getItem(HIDE) || 'null'); } catch {}
    const st = batchState(await readSheet(fresh), shopId(), b.forDate, Date.now());
    const status = st.done ? 'done' : st.others.length ? 'here' : st.sentCount ? 'some' : 'none';
    const key = `${shopId()}:${b.forDate}:${status}`;
    if (hide && hide.key === key && Date.now() < hide.until) { if (old) old.remove(); return; }
    let cls = 'todo', html = '';
    const who = (r) => esc((r && r.advisor) || 'Another advisor');
    if (!st.ok && status === 'none') { if (old) old.remove(); return; }    // sheet unreachable: say nothing rather than something wrong
    const label = esc(batchLabel(b)) + "'s";
    if (status === 'done') { cls = 'ok'; html = st.done.total ? `✔ ${label} reminders are all sent (${st.done.total}), last one by ${who(st.done)} at ${clock(st.done.fts)}` : `✔ No reminders to send (checked by ${who(st.done)} at ${clock(st.done.fts)})`; }
    else if (status === 'here') { cls = 'busy'; html = `${esc(st.others.join(', '))} ${st.others.length > 1 ? 'are' : 'is'} in the reminders now (${st.sentCount} sent) <button class="go">Open the list</button>`; }
    else if (status === 'some') html = `${label} appointment reminders aren't finished (${st.sentCount} sent so far). <button class="go">Open the list</button>`;
    else html = `${label} appointment reminders haven't been sent. <button class="go">Send reminders</button>`;
    let ban = old;
    if (!ban) { ban = document.createElement('div'); ban.id = 'sar-rem-ban'; document.body.appendChild(ban); }
    if (ban.dataset.key === key && ban.dataset.html === html) return;
    ban.dataset.key = key; ban.dataset.html = html;
    ban.className = cls;
    ban.innerHTML = `<span>📨 ${html}</span><button class="x" title="Hide for 30 minutes">✕</button>`;
    const go = ban.querySelector('.go');
    if (go) go.onclick = () => startRun();
    ban.querySelector('.x').onclick = () => { try { localStorage.setItem(HIDE, JSON.stringify({ key, until: Date.now() + 30 * 60000 })); } catch {} ban.remove(); };
  }
  function flash(t) {
    let f = document.getElementById('sar-rem-flash');
    if (!f) { f = document.createElement('div'); f.id = 'sar-rem-flash'; document.body.appendChild(f); }
    f.textContent = t; f.style.display = '';
    clearTimeout(f._t); f._t = setTimeout(() => { f.style.display = 'none'; }, 6000);
  }

  // ================= PAGE BITS =================
  const css = document.createElement('style');
  css.textContent = `
    #sar-rem-ban { position: fixed; z-index: 1150; top: 52px; left: 50%; transform: translateX(-50%); max-width: 60vw; display: flex; align-items: center; gap: 8px;
      background: #fff8e1; border: 1px solid #ffe082; border-left: 5px solid #fb8c00; border-radius: 8px; padding: 4px 6px 4px 10px;
      font: 13px/1.35 Inter, Roboto, sans-serif; color: #1e2a30; box-shadow: 0 2px 8px rgba(0,0,0,.2); }
    #sar-rem-ban.busy { background: #e3f2fd; border-color: #90caf9; border-left-color: #1e88e5; }
    #sar-rem-ban.ok { background: #f1f8e9; border-color: #c5e1a5; border-left-color: #43a047; }
    #sar-rem-ban button.go, #sar-rem-ban button.tk { border: 0; border-radius: 6px; padding: 4px 10px; margin-left: 6px; font: 700 12px Inter, Roboto, sans-serif; color: #fff; background: #00897b; cursor: pointer; }
    #sar-rem-ban .x { border: 0; background: none; cursor: pointer; font-size: 13px; color: #607d8b; padding: 0 3px; }
    #sar-rem-flash { position: fixed; z-index: 1400; top: 92px; left: 50%; transform: translateX(-50%); background: #263238; color: #fff; border-radius: 8px; padding: 8px 14px; font: 13px Inter, Roboto, sans-serif; box-shadow: 0 4px 14px rgba(0,0,0,.3); }
    #sar-rem-pan { position: fixed; z-index: 1250; top: 96px; left: 50%; transform: translateX(-50%); width: 600px; max-height: calc(100vh - 140px); overflow: auto; background: #fff; border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 13px Inter, Roboto, sans-serif; color: #1e2a30; }
    #sar-rem-pan.min .bd { display: none; }
    #sar-rem-pan .hd { background: #00897b; color: #fff; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 15px; position: sticky; top: 0; }
    #sar-rem-pan .hd button { border: 0; background: none; color: #fff; font-size: 17px; cursor: pointer; margin-left: 6px; }
    #sar-rem-pan .bd { padding: 6px 12px 10px; } #sar-rem-pan .msg { padding: 10px 0; }
    #sar-rem-pan .st { margin: 4px 0 6px; padding: 6px 8px; border-radius: 6px; background: #e0f2f1; font-weight: 600; }
    #sar-rem-pan .st.lock { background: #fff3e0; } #sar-rem-pan .st.ok { background: #e8f5e9; color: #2e7d32; }
    #sar-rem-pan .st button { border: 0; border-radius: 6px; padding: 3px 10px; margin-left: 6px; color: #fff; background: #ef6c00; cursor: pointer; font-weight: 700; }
    #sar-rem-pan .dy { margin: 8px 0 2px; font-weight: 700; color: #00695c; }
    #sar-rem-pan .ln { display: flex; align-items: center; gap: 8px; padding: 5px 4px; border-bottom: 1px solid #eef2f3; }
    #sar-rem-pan .ln .tm { width: 66px; color: #455a64; } #sar-rem-pan .ln .nm { width: 90px; font-weight: 600; } #sar-rem-pan .ln .vh { flex: 1; }
    #sar-rem-pan .ln .ts { color: #ef6c00; font-weight: 600; } #sar-rem-pan .ln .sn { color: #2e7d32; font-weight: 600; } #sar-rem-pan .ln .sk { color: #78909c; font-size: 12px; }
    #sar-rem-pan .ln.done, #sar-rem-pan .ln.skip { opacity: .7; }
    #sar-rem-pan .ln .to { margin-left: 6px; font-size: 11px; color: #78909c; }
    #sar-rem-pan .ln .bt { display: flex; gap: 4px; }
    #sar-rem-pan .ln button { border: 1px solid #80cbc4; background: #fff; border-radius: 6px; padding: 3px 10px; cursor: pointer; font-size: 12px; font-weight: 600; }
    #sar-rem-pan .ln button.tx { background: #00897b; color: #fff; border-color: #00897b; }
    #sar-rem-pan .ft { margin-top: 8px; display: flex; gap: 10px; align-items: center; } #sar-rem-pan .ft button { border: 1px solid #b0bec5; background: #fff; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
    #sar-rem-pan .note { font-size: 11px; color: #78909c; }
    #sar-rem-btn { display: flex; }
    #sar-rem-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #00897b; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }`;
  document.head.appendChild(css);

  // "📨 Reminders" in the Tools box: open the list any time (same as the banner's button)
  const wrap = document.createElement('div');
  wrap.id = 'sar-rem-btn';
  wrap.innerHTML = '<button class="go">📨 Reminders</button>';
  sarDock(wrap, 8);
  wrap.querySelector('.go').onclick = async () => {
    await whoAmI();
    if (document.getElementById('sar-rem-pan')) { document.getElementById('sar-rem-pan').classList.remove('min'); return; }
    const set = settings(), b = batchFor(new Date(), set);
    const st = batchState(await readSheet(true), shopId(), b.forDate, Date.now());
    if (getRun() && getRun().forDate === b.forDate) return startRun();      // this tab already has the list
    const lbl = batchLabel(b).toLowerCase() === 'tomorrow' ? "tomorrow's" : batchLabel(b) + "'s";
    const note = st.done ? (st.done.total ? ` (all ${st.done.total} are already sent)` : ' (marked "nothing to send")')
      : st.others.length ? ` (${st.others.join(', ')} ${st.others.length > 1 ? 'are' : 'is'} in it now)` : st.sentCount ? ` (${st.sentCount} sent so far)` : '';
    if (confirm(`Open ${lbl} appointment reminders${note}? This tab opens the calendar.`)) startRun();
  };

  setInterval(() => { wrap.style.display = inShop() ? '' : 'none'; if (!inShop()) { const p = document.getElementById('sar-rem-pan'); if (p) p.remove(); } }, 800);
  refreshBanner();
  setInterval(() => refreshBanner(), 60000);
  if (getRun()) continueRun();

  // ===== Shared tool dock (v1) — the SAME block is in every Spraggins Tekmetric script; whichever loads first builds it. =====
  // All the floating buttons (History Checkover, Measurements, BG LPP, Tires, Review, Oil Sticker) sit stacked in one box,
  // in a fixed order, so they can never land on top of each other. Drag the box by "⠿ Tools" (it remembers the corner
  // you put it in, so a different window size can't throw it off-screen), double-click "⠿ Tools" to put it back
  // bottom-left, and click – / + to minimize or show the buttons (remembered on this computer).
  function sarDock(el, order) {
    let d = document.getElementById('sar-dock');
    if (!d) {
      const KEY = 'sar-dock-pos', MIN = 'sar-dock-min', DEF = { h: 'left', x: 18, v: 'bottom', y: 18 };
      const st = document.createElement('style');
      st.textContent = `
        #sar-dock { position: fixed; z-index: 1200; display: flex; flex-direction: column; gap: 6px; padding: 6px; border-radius: 12px;
          background: rgba(255,255,255,.94); box-shadow: 0 3px 14px rgba(0,0,0,.28); font: 700 12px Inter, Roboto, sans-serif; }
        #sar-dock.empty { display: none !important; }
        #sar-dock .sar-bar { display: flex; align-items: center; gap: 4px; color: #455a64; user-select: none; }
        #sar-dock .sar-grip { flex: 1; cursor: grab; padding: 3px 6px; letter-spacing: .5px; touch-action: none; white-space: nowrap; }
        #sar-dock.drag { opacity: .85; } #sar-dock.drag .sar-grip { cursor: grabbing; }
        #sar-dock .sar-min { border: 0; border-radius: 6px; background: #eceff1; color: #37474f; font: 700 15px/1 sans-serif;
          width: 26px; height: 22px; padding: 0; cursor: pointer; box-shadow: none; }
        #sar-dock .sar-items { display: flex; flex-direction: column; gap: 6px; }
        #sar-dock.min .sar-items { display: none; }
        #sar-dock .sar-items > * { position: static !important; inset: auto !important; transform: none !important; display: flex; flex-direction: column; gap: 6px; }
        #sar-dock .sar-items .grip { display: none !important; }
        #sar-dock .sar-items button { width: 100%; text-align: left; white-space: nowrap; }`;
      document.head.appendChild(st);
      d = document.createElement('div');
      d.id = 'sar-dock';
      d.className = 'empty';
      d.innerHTML = '<div class="sar-bar"><span class="sar-grip" title="Drag to move · double-click to put back">⠿ Tools</span>'
        + '<button class="sar-min" title="Minimize">–</button></div><div class="sar-items"></div>';
      document.body.appendChild(d);
      const items = d.querySelector('.sar-items'), grip = d.querySelector('.sar-grip'), minB = d.querySelector('.sar-min');
      let pos = { ...DEF };
      try { pos = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
      // pos = which corner + distance from it; clamped every time so the box always stays fully on screen
      const apply = () => {
        const r = d.getBoundingClientRect();
        const x = Math.max(4, Math.min(innerWidth - r.width - 4, pos.x)), y = Math.max(4, Math.min(innerHeight - r.height - 4, pos.y));
        Object.assign(d.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
        d.style[pos.h === 'right' ? 'right' : 'left'] = x + 'px';
        d.style[pos.v === 'top' ? 'top' : 'bottom'] = y + 'px';
      };
      const fromRect = (L, T, w, h) => {
        const hs = L + w / 2 < innerWidth / 2 ? 'left' : 'right', vs = T + h / 2 < innerHeight / 2 ? 'top' : 'bottom';
        return { h: hs, x: Math.round(hs === 'left' ? L : innerWidth - L - w), v: vs, y: Math.round(vs === 'top' ? T : innerHeight - T - h) };
      };
      const setMin = (m, save) => {
        d.classList.toggle('min', m);
        minB.textContent = m ? '+' : '–';
        minB.title = m ? 'Show the buttons' : 'Minimize';
        if (save) try { localStorage.setItem(MIN, m ? '1' : ''); } catch {}
        apply();
      };
      let m0 = false; try { m0 = localStorage.getItem(MIN) === '1'; } catch {}
      setMin(m0, false);
      minB.onclick = () => setMin(!d.classList.contains('min'), true);
      grip.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const r = d.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        grip.setPointerCapture(e.pointerId);
        d.classList.add('drag');
        const mv = (ev) => { pos = fromRect(ev.clientX - dx, ev.clientY - dy, r.width, r.height); apply(); };
        const up = () => {
          grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
          d.classList.remove('drag');
          const b = d.getBoundingClientRect(); pos = fromRect(b.left, b.top, b.width, b.height);
          try { localStorage.setItem(KEY, JSON.stringify(pos)); } catch {}
        };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      });
      grip.addEventListener('dblclick', () => { pos = { ...DEF }; try { localStorage.removeItem(KEY); } catch {} apply(); });
      addEventListener('resize', apply);
      // hide the whole box when none of its buttons apply to this page; re-clamp as buttons come and go
      setInterval(() => {
        const any = [...items.children].some((c) => c.style.display !== 'none' && getComputedStyle(c).display !== 'none');
        d.classList.toggle('empty', !any);
        if (any) apply();
      }, 400);
      // the old one-button-at-a-time positions are no longer used
      try { ['jih-btns-pos', 'jlpp-btn-pos', 'jtl-btn-pos', 'jrr-btn-pos', 'jos-btn-pos'].forEach((k) => localStorage.removeItem(k)); } catch {}
    }
    el.style.order = order;
    d.querySelector('.sar-items').appendChild(el);
  }
  // ===== end shared tool dock =====
})();
});

// #############################################################################################
// ##  Payroll Tally  —  from tekmetric-payroll-tally.user.js v1.3 (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('payroll', function () {
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW IT WORKS
  - Open Reports > Technician Hours and pick the pay period with the date picker (This week, Last week, Custom...).
  - Click "Payroll Tally" (bottom-right). It opens each tech's detailed report in the background and adds up:
      Total hrs   = all hours credited to the tech (Tekmetric's "Billed Time" column)
      Billed hrs  = hours on jobs where the client was charged labor ($ > 0)
      $0 hrs      = hours on jobs with $0 labor (diag, N/C, warranty...), by category
  - Weeks run Sunday-Saturday (same as Tekmetric's "This week"). Bonus = 40+ billed hrs in a week,
    shop lunch = 160+ billed hrs in a week. Hours are counted by RO completed date, like Tekmetric's report.
  - Nothing in Tekmetric is changed. It only reads the reports you can already open.
*/

(function () {
  'use strict';
  if (window.top !== window) return; // don't run inside the hidden report frames

  // ================= SETTINGS =================
  const TECH_BONUS_HRS = 40;   // billed hrs per tech per week for the bonus
  const SHOP_LUNCH_HRS = 160;  // shop billed hrs per week for Monday lunch
  // ============================================

  const isSummary = () => /\/reports\/employee\/tech-hours\/?$/.test(location.pathname);
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const num = (t) => parseFloat((t || '').replace(/[^\d.-]/g, '')) || 0;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const h2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
  const money = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rangeOf = (doc) => [...doc.querySelectorAll('main button')].map(txt).find((t) => /\w{3} \d{1,2}, \d{4}\s*-/.test(t)) || '';

  // ---------- styles ----------
  const css = document.createElement('style');
  css.textContent = `
    #jpt-btn { position: fixed; right: 18px; bottom: 18px; z-index: 9999; padding: 12px 18px; border: 0; border-radius: 10px;
      background: #1e2a30; color: #fff; font: 700 15px Inter, Roboto, sans-serif; box-shadow: 0 4px 12px rgba(0,0,0,.25); cursor: pointer; }
    #jpt-btn:hover { background: #2f80ed; }
    #jpt { position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,.45); display: flex; align-items: flex-start; justify-content: center;
      padding: 30px; overflow: auto; font-family: Inter, Roboto, sans-serif; color: #1e2a30; }
    #jpt .box { background: #fff; border-radius: 12px; padding: 24px 28px; width: min(1200px, 100%); box-shadow: 0 10px 30px rgba(0,0,0,.3); }
    #jpt h2 { margin: 0 0 4px; font-size: 24px; } #jpt .sub { color: #5b6b73; margin-bottom: 16px; font-size: 15px; }
    #jpt .bar { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
    #jpt .bar button { padding: 8px 14px; border: 0; border-radius: 6px; background: #1e2a30; color: #fff; font-weight: 600; cursor: pointer; }
    #jpt .bar button.light { background: #e3e9ec; color: #1e2a30; }
    #jpt table { width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px; }
    #jpt th, #jpt td { border: 1px solid #d5dde1; padding: 6px 8px; text-align: right; vertical-align: top; }
    #jpt th { background: #f1f4f6; font-weight: 700; }
    #jpt td:first-child, #jpt th:first-child { text-align: left; }
    #jpt tr.tot td { font-weight: 800; background: #f7f9fa; }
    #jpt .yes { color: #1e8449; font-weight: 800; } #jpt .no { color: #8696a0; }
    #jpt .zc { font-size: 12px; color: #5b6b73; }
    #jpt .warn { background: #fff4e5; border: 1px solid #f5c06b; padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; font-size: 14px; }
    #jpt .prog { font-size: 15px; color: #37474f; margin: 10px 0; }
    #jpt details { margin: 6px 0 10px; font-size: 13px; } #jpt summary { cursor: pointer; font-weight: 700; }
    #jpt details table { font-size: 12px; }
    #jpt h3 { margin: 18px 0 8px; font-size: 17px; }
    @media print {
      body > *:not(#jpt) { display: none !important; }
      #jpt { position: static; background: none; padding: 0; overflow: visible; }
      #jpt .box { box-shadow: none; width: 100%; padding: 0; }
      #jpt .bar, #jpt-btn { display: none !important; }
      #jpt details { display: block; } #jpt details > summary { list-style: none; }
      #jpt details:not([open]) > *:not(summary) { display: block; }
    }
  `;
  document.head.appendChild(css);

  // ---------- button on the Technician Hours report ----------
  const btn = document.createElement('button');
  btn.id = 'jpt-btn';
  btn.textContent = '🧾 Payroll Tally';
  btn.onclick = () => run();
  document.body.appendChild(btn);
  const showBtn = () => { btn.style.display = isSummary() ? '' : 'none'; };
  showBtn();
  new MutationObserver(showBtn).observe(document.querySelector('title') || document.head, { childList: true, subtree: true, characterData: true });
  setInterval(showBtn, 1500);

  // ---------- read the summary table on this page ----------
  function readSummary() {
    const table = document.querySelector('main table');
    if (!table || !table.querySelector('tr')) return null;
    const head = [...table.querySelector('tr').children].map((c) => txt(c).toLowerCase());
    const col = (n) => head.findIndex((h) => h.startsWith(n));
    const iJobs = col('jobs'), iTotal = col('billed'), iSales = col('labor sales');
    const techs = [...table.querySelectorAll('tr')].slice(1)
      .map((r) => ({ cells: [...r.children].map(txt), a: r.querySelector('a') }))
      .filter((r) => r.cells.length > 1 && r.cells[0] && !/^(TOTAL|Unassigned)$/i.test(r.cells[0]))   // a 1-cell row = "We couldn't find any data" (no hours yet this week)
      .map((r) => ({ name: r.cells[0], jobs: num(r.cells[iJobs]), total: num(r.cells[iTotal]),
                     sales: iSales >= 0 ? num(r.cells[iSales]) : 0, href: r.a ? withDates(r.a.href) : null }));
    return { range: rangeOf(document), techs };
  }
  // The date range you pick lives in this page's address (?start=…&end=…); pass it on to each tech's report
  function withDates(href) {
    const here = new URLSearchParams(location.search);
    if (!here.get('start') || !here.get('end')) return href;
    const u = new URL(href, location.origin);
    u.searchParams.set('start', here.get('start'));
    u.searchParams.set('end', here.get('end'));
    return u.toString();
  }

  // ---------- read one tech's detailed report (all pages) in a hidden frame ----------
  function readDetail(href, wantJobs, wantRange) {
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1400px;height:900px;visibility:hidden';
      f.src = href;
      document.body.appendChild(f);
      const done = (r) => { f.remove(); resolve(r); };
      (async () => {
        const t0 = Date.now();
        const jobs = []; let range = '', lastFirst = '', shownJobs = -1, wrongSince = 0;
        while (Date.now() - t0 < 90000) {
          await sleep(600);
          let d; try { d = f.contentDocument; } catch { continue; }
          const rows = d ? [...d.querySelectorAll('main table tr')] : [];
          if (rows.length < 2) continue;
          const head = [...rows[0].children].map(txt);
          const iDate = head.findIndex((h) => /completed/i.test(h)), iTitle = head.indexOf('Job Title'),
                iH = head.indexOf('Billed Time'), iS = head.indexOf('Labor Sales'), iRO = head.indexOf('RO #'),
                iCV = head.findIndex((h) => /customer/i.test(h)), iC = head.indexOf('Category');
          if (iH < 0 || iS < 0) continue;
          const r0 = rangeOf(d);
          if (wantRange && r0 && r0 !== wantRange) {                   // report opened with different dates
            wrongSince = wrongSince || Date.now();
            if (Date.now() - wrongSince > 8000) return done({ jobs: [], range: r0, wrongRange: true });
            continue;
          }
          wrongSince = 0;
          shownJobs = num((txt(rows[1]).match(/(\d+)\s*jobs?/) || [])[1]);
          if (shownJobs !== wantJobs) continue;                       // report not loaded yet
          const page = rows.slice(2).map((r) => [...r.children].map(txt)).filter((c) => c.length > iS);
          if (!page.length && wantJobs) continue;
          const first = JSON.stringify(page[0] || []);
          if (first === lastFirst) continue;                           // still showing the previous page
          lastFirst = first;
          range = rangeOf(d);
          page.forEach((c) => jobs.push({
            date: (c[iDate] || '').slice(0, 10), title: c[iTitle] || '', hrs: num(c[iH]), sales: num(c[iS]),
            ro: c[iRO] || '', cust: c[iCV] || '', cat: (c[iC] || '').split(' - ')[0] || 'Other',
          }));
          if (jobs.length >= wantJobs) return done({ jobs, range });
          const next = [...d.querySelectorAll('main button')].find((b) => txt(b) === 'Next');
          if (!next || next.disabled) return done({ jobs, range });
          next.click();                                                 // next page of jobs
        }
        done(jobs.length ? { jobs, range, timedOut: true } : null);
      })();
    });
  }

  // Sunday that starts the week of a MM/DD/YYYY date
  function weekOf(mmddyyyy) {
    const m = mmddyyyy.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) return 'unknown';
    const d = new Date(+m[3], +m[1] - 1, +m[2]);
    d.setDate(d.getDate() - d.getDay());
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  }
  const weekLabel = (w) => {
    if (w === 'unknown') return 'Unknown week';
    const [mo, da, yr] = w.split('/').map(Number);
    const s = new Date(yr, mo - 1, da), e = new Date(yr, mo - 1, da + 6);
    const f = (x) => x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `Week of ${f(s)} – ${f(e)}`;
  };

  // ---------- run the tally ----------
  let result = null;
  async function run() {
    const sum = readSummary();
    const ui = openUI();
    if (!sum || !sum.range) { ui.body.innerHTML = '<div class="warn">Wait for the Technician Hours report to finish loading, then click Payroll Tally again.</div>'; return; }
    const techs = sum.techs.filter((t) => t.href && t.jobs > 0);
    ui.title.textContent = 'Payroll Hours Tally';
    ui.sub.textContent = sum.range;
    ui.body.innerHTML = `<div class="prog">Tallying ${techs.length} techs… 0 done</div>`;
    const PS = 'tek-report-page-size';
    const oldPS = localStorage.getItem(PS);
    try { localStorage.setItem(PS, '100'); } catch {}
    const out = []; const warns = [];
    let n = 0;
    const queue = techs.slice();
    const worker = async () => {
      while (queue.length) {
        const t = queue.shift();
        const r = await readDetail(t.href, t.jobs, sum.range);
        n++;
        const p = ui.body.querySelector('.prog'); if (p) p.textContent = `Tallying ${techs.length} techs… ${n} done`;
        if (!r) { warns.push(`${t.name}: couldn’t load the detailed report — try again.`); continue; }
        if (r.wrongRange) { warns.push(`${t.name}: the detailed report opened for ${r.range} instead of ${sum.range}, so this tech was skipped. Pick the dates again and click Run again.`); continue; }
        if (r.range && r.range !== sum.range) warns.push(`${t.name}: detailed report showed ${r.range}, not ${sum.range}. Re-pick the date range and run again.`);
        if (r.timedOut || r.jobs.length !== t.jobs) warns.push(`${t.name}: read ${r.jobs.length} of ${t.jobs} jobs — totals for this tech may be short.`);
        out.push({ ...t, jobs: r.jobs });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    try { if (oldPS === null) localStorage.removeItem(PS); else localStorage.setItem(PS, oldPS); } catch {}

    // totals
    const weeks = new Set();
    out.forEach((t) => {
      t.billed = 0; t.zero = 0; t.zcat = {}; t.byWeek = {}; t.totalRead = 0; t.salesRead = 0;
      t.jobs.forEach((j) => {
        const w = weekOf(j.date); weeks.add(w);
        t.byWeek[w] = t.byWeek[w] || { billed: 0, total: 0 };
        t.byWeek[w].total += j.hrs; t.totalRead += j.hrs; t.salesRead += j.sales;
        if (j.sales > 0) { t.billed += j.hrs; t.byWeek[w].billed += j.hrs; }
        else if (j.hrs > 0) { t.zero += j.hrs; t.zcat[j.cat] = (t.zcat[j.cat] || 0) + j.hrs; }
      });
      if (Math.abs(t.totalRead - t.total) > 0.05) warns.push(`${t.name}: jobs add up to ${h2(t.totalRead)} hrs but the report total is ${h2(t.total)} hrs.`);
    });
    out.sort((a, b) => a.name.localeCompare(b.name));
    const wk = [...weeks].filter((w) => w !== 'unknown').sort((a, b) => new Date(a) - new Date(b));
    if (weeks.has('unknown')) wk.push('unknown');
    result = { range: sum.range, techs: out, weeks: wk, warns };
    render();
  }

  // ---------- show results ----------
  function render() {
    const { range, techs, weeks, warns } = result;
    const ui = openUI();
    ui.title.textContent = 'Payroll Hours Tally';
    ui.sub.textContent = `${range} · Tallied ${new Date().toLocaleString()}`;
    const tot = techs.reduce((a, t) => ({ jobs: a.jobs + t.jobs.length, total: a.total + t.total, billed: a.billed + t.billed, zero: a.zero + t.zero, sales: a.sales + t.sales }),
      { jobs: 0, total: 0, billed: 0, zero: 0, sales: 0 });
    const zc = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ${h2(v)}`).join(', ');
    let html = warns.length ? `<div class="warn">⚠ ${warns.map(esc).join('<br>⚠ ')}</div>` : '';
    html += `<h3>Summary</h3><table><tr><th>Tech</th><th>Jobs</th><th>Total hrs</th><th>Billed hrs</th><th>$0 hrs</th><th>Labor $</th></tr>`;
    techs.forEach((t) => {
      html += `<tr><td>${esc(t.name)}</td><td>${t.jobs.length}</td><td>${h2(t.total)}</td><td><b>${h2(t.billed)}</b></td>
        <td>${h2(t.zero)}${t.zero ? `<div class="zc">${zc(t.zcat)}</div>` : ''}</td><td>${money(t.sales)}</td></tr>`;
    });
    html += `<tr class="tot"><td>Shop total</td><td>${tot.jobs}</td><td>${h2(tot.total)}</td><td>${h2(tot.billed)}</td><td>${h2(tot.zero)}</td><td>${money(tot.sales)}</td></tr></table>`;

    // a week that starts before or ends after the chosen dates only has some of its days
    const [rs, re] = range.split(/\s+-\s+/).map((x) => new Date(x));
    const partial = (w) => {
      if (w === 'unknown' || isNaN(rs) || isNaN(re)) return '';
      const [mo, da, yr] = w.split('/').map(Number);
      const ws = new Date(yr, mo - 1, da), we = new Date(yr, mo - 1, da + 6);
      if (ws >= rs && we <= re) return '';
      const f = (x) => x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return ` <span style="color:#b26a00;font-size:14px">(partial week — only ${f(ws < rs ? rs : ws)}–${f(we > re ? re : we)} is in the dates you picked; bonus/lunch may not be final)</span>`;
    };
    weeks.forEach((w) => {
      const shopB = techs.reduce((a, t) => a + (t.byWeek[w] ? t.byWeek[w].billed : 0), 0);
      const shopT = techs.reduce((a, t) => a + (t.byWeek[w] ? t.byWeek[w].total : 0), 0);
      html += `<h3>${weekLabel(w)}${partial(w)}</h3><table><tr><th>Tech</th><th>Total hrs</th><th>Billed hrs</th><th>Bonus (${TECH_BONUS_HRS}+ billed)</th></tr>`;
      techs.forEach((t) => {
        const b = t.byWeek[w] || { billed: 0, total: 0 };
        html += `<tr><td>${esc(t.name)}</td><td>${h2(b.total)}</td><td><b>${h2(b.billed)}</b></td>
          <td>${b.billed >= TECH_BONUS_HRS ? '<span class="yes">✔ YES</span>' : `<span class="no">No — ${h2(TECH_BONUS_HRS - b.billed)} short</span>`}</td></tr>`;
      });
      html += `<tr class="tot"><td>Shop</td><td>${h2(shopT)}</td><td>${h2(shopB)}</td>
        <td>${shopB >= SHOP_LUNCH_HRS ? `<span class="yes">✔ Lunch earned (${SHOP_LUNCH_HRS}+)</span>` : `<span class="no">Lunch: ${h2(SHOP_LUNCH_HRS - shopB)} short</span>`}</td></tr></table>`;
    });

    html += `<h3>Job detail (to double-check)</h3>`;
    techs.forEach((t) => {
      html += `<details><summary>${esc(t.name)} — ${t.jobs.length} jobs</summary><table>
        <tr><th>Completed</th><th>RO #</th><th>Job</th><th>Category</th><th>Hrs</th><th>Labor $</th><th>Counts as</th></tr>
        ${t.jobs.map((j) => `<tr><td>${esc(j.date)}</td><td>${esc(j.ro)}</td><td style="text-align:left">${esc(j.title.slice(0, 80))}</td><td style="text-align:left">${esc(j.cat)}</td>
          <td>${h2(j.hrs)}</td><td>${money(j.sales)}</td><td>${j.sales > 0 ? 'Billed' : '$0'}</td></tr>`).join('')}</table></details>`;
    });
    ui.body.innerHTML = html;
  }

  // ---------- export ----------
  function rowsForExport() {
    const { range, techs, weeks } = result;
    const rows = [['Payroll Hours Tally', range], [], ['Tech', 'Jobs', 'Total hrs', 'Billed hrs', '$0 hrs', 'Labor $']];
    techs.forEach((t) => rows.push([t.name, t.jobs.length, h2(t.total), h2(t.billed), h2(t.zero), t.sales.toFixed(2)]));
    weeks.forEach((w) => {
      rows.push([], [weekLabel(w)], ['Tech', 'Total hrs', 'Billed hrs', `Bonus (${TECH_BONUS_HRS}+)`]);
      let sb = 0, st = 0;
      techs.forEach((t) => { const b = t.byWeek[w] || { billed: 0, total: 0 }; sb += b.billed; st += b.total;
        rows.push([t.name, h2(b.total), h2(b.billed), b.billed >= TECH_BONUS_HRS ? 'YES' : 'no']); });
      rows.push(['Shop', h2(st), h2(sb), sb >= SHOP_LUNCH_HRS ? 'Lunch earned' : 'no']);
    });
    rows.push([], ['Job detail'], ['Tech', 'Completed', 'RO #', 'Job', 'Category', 'Hrs', 'Labor $', 'Counts as']);
    techs.forEach((t) => t.jobs.forEach((j) => rows.push([t.name, j.date, j.ro, j.title, j.cat, h2(j.hrs), j.sales.toFixed(2), j.sales > 0 ? 'Billed' : '$0'])));
    return rows;
  }
  function copyExcel(b) {
    const tsv = rowsForExport().map((r) => r.map((c) => String(c).replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
    navigator.clipboard.writeText(tsv).then(() => { b.textContent = '✔ Copied — paste into Excel'; setTimeout(() => (b.textContent = 'Copy for Excel'), 2500); });
  }
  function downloadCSV() {
    const csv = rowsForExport().map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `Payroll hours ${result.range.replace(/[^\w -]/g, '').replace(/\s+/g, ' ')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // ---------- popup ----------
  function openUI() {
    let w = document.getElementById('jpt');
    if (!w) {
      w = document.createElement('div');
      w.id = 'jpt';
      w.innerHTML = `<div class="box"><h2></h2><div class="sub"></div>
        <div class="bar"><button class="p">Print</button><button class="c">Copy for Excel</button><button class="d">Download CSV</button>
        <button class="light r">Run again</button><button class="light x">Close</button></div><div class="body"></div></div>`;
      w.querySelector('.p').onclick = () => { if (result) { w.querySelectorAll('details').forEach((d) => (d.open = true)); window.print(); } };
      w.querySelector('.c').onclick = (e) => result && copyExcel(e.target);
      w.querySelector('.d').onclick = () => result && downloadCSV();
      w.querySelector('.r').onclick = () => run();
      w.querySelector('.x').onclick = () => w.remove();
      w.addEventListener('click', (e) => { if (e.target === w) w.remove(); });
      document.body.appendChild(w);
    }
    return { title: w.querySelector('h2'), sub: w.querySelector('.sub'), body: w.querySelector('.body') };
  }
})();
});
