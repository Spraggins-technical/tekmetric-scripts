// ==UserScript==
// @name         Tekmetric - BG LPP Delivery Sheet
// @namespace    spraggins-auto-repair
// @version      1.7
// @description  Adds a "🛡 BG LPP" button to every RO. It finds today's BG services on the RO, works out Plan 1 / Plan 2 from the first BG service in our Job History, fills in the BG "LPP Active Delivery Sheet" (gas or diesel) ready to print, and remembers the next-due mileage so a "BG LPP due" note shows the next time the vehicle is in.
// @match        https://shop.tekmetric.com/admin/shop/*
// @require      https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js
// @grant        GM_xmlhttpRequest
// @connect      docs.google.com
// @connect      raw.githubusercontent.com
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-bg-lpp.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-bg-lpp.user.js
// ==/UserScript==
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
  - The services + next-due miles are saved to the "Shop TV Board" Google Sheet (VIN, RO #, mileage and services —
    never the client's name). The name is only on the printed sheet. Next time this vehicle (same VIN)
    has an RO open, a "🛡 BG LPP" note shows what's coming due.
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
  const SHEET_TAB   = 'Sticker Requests';
  const FORM_URL    = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD  = 'entry.1398448748';
  const ENGINE_MI   = { gas: 5000, diesel: 7500 };   // "suggested service interval" for engine services (our oil change interval)
  const FUEL_MI     = 15000, MAINT_MI = 30000;
  const DUE_WINDOW  = 2000;                          // banner turns orange when a service is due within this many miles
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

  // ================= SAVED LPP RECORDS (Google Sheet) =================
  let recCache = null, recAt = 0;
  async function loadRecords() {
    if (recCache && Date.now() - recAt < 5 * 60000) return recCache;
    const r = await gm({ method: 'GET', url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET_TAB)}&headers=1&_=${Date.now()}` });
    const out = [];
    if (r && r.status === 200 && !/^\s*</.test(r.responseText || '')) {
      parseCSV(r.responseText).slice(1).forEach((c) => { try { const x = JSON.parse(c[1] || ''); if (x && x.type === 'lpp' && x.vin) out.push(x); } catch {} });
    }
    try {
      const local = JSON.parse(localStorage.getItem('jlpp-recs') || '[]');
      if (local.some((x) => x && 'client' in x)) {           // older versions kept the client's name: take it out
        local.forEach((x) => { if (x) delete x.client; });
        localStorage.setItem('jlpp-recs', JSON.stringify(local));
      }
      local.forEach((x) => { if (!out.some((y) => y.ts === x.ts && y.vin === x.vin)) out.push(x); });
    } catch {}
    out.forEach((x) => { delete x.client; });               // never keep names from older Google Sheet rows either
    recCache = out; recAt = Date.now();
    return out;
  }
  function saveRecord(rec) {
    try { const a = JSON.parse(localStorage.getItem('jlpp-recs') || '[]'); a.push(rec); localStorage.setItem('jlpp-recs', JSON.stringify(a.slice(-300))); } catch {}
    recCache = null;
    return gm({ method: 'POST', url: FORM_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(rec))}` });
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
    #jlpp-due { position: fixed; z-index: 1190; right: 16px; bottom: 76px; max-width: 360px; background: #fff; border-left: 6px solid #43a047; border-radius: 10px; box-shadow: 0 4px 18px rgba(0,0,0,.25);
      font: 13px Inter, Roboto, sans-serif; color: #1e2a30; padding: 10px 30px 10px 12px; }
    #jlpp-due.soon { border-left-color: #fb8c00; } #jlpp-due.over { border-left-color: #e53935; }
    #jlpp-due b { display: block; margin-bottom: 4px; } #jlpp-due .x { position: absolute; right: 6px; top: 4px; border: 0; background: none; font-size: 16px; cursor: pointer; }
    #jlpp-due div { margin: 2px 0; }`;
  document.head.appendChild(css);

  const wrap = document.createElement('div');
  wrap.id = 'jlpp-btn';
  wrap.innerHTML = '<button class="go">🛡 BG LPP</button>';
  sarDock(wrap, 2);
  wrap.querySelector('.go').onclick = openPanel;

  let lastRo = '';
  setInterval(() => {
    const on = onRO();
    wrap.style.display = on ? '' : 'none';
    if (!on) { ['jlpp-pan', 'jlpp-due'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); }); lastRo = ''; return; }
    if (roId() !== lastRo) { lastRo = roId(); showDue(); }
  }, 800);

  // ---- "coming due" note when an RO opens ----
  async function showDue() {
    const ro = roId();
    const old = document.getElementById('jlpp-due'); if (old) old.remove();
    const vin = await waitFor(() => vehicleInfo().vin, 10000);
    if (!vin || roId() !== ro) return;
    const v = vehicleInfo();
    const recs = await loadRecords();
    const due = dueByGroup(recs, vin);
    const keys = Object.keys(due);
    if (!keys.length || roId() !== ro) return;
    if (sessionStorage.getItem('jlpp-hide-' + ro)) return;
    let worst = '';
    const lines = keys.map((g) => {
      const d = due[g], left = v.odo ? d.next - v.odo : null;
      const st = left == null ? '' : left < 0 ? 'over' : left <= DUE_WINDOW ? 'soon' : '';
      if (st === 'over' || (st === 'soon' && worst !== 'over')) worst = st;
      return `<div>${st === 'over' ? '🔴' : st === 'soon' ? '🟠' : '🟢'} ${esc(svc(d.k).label)}${d.plan && d.plan !== 'none' ? ` (Plan ${esc(d.plan)})` : ''} — due by <b style="display:inline">${fmt(d.next)}</b>${left == null ? '' : left < 0 ? ` · <span style="color:#c62828">${fmt(-left)} mi past</span>` : ` · ${fmt(left)} mi left`}</div>`;
    });
    const box = document.createElement('div');
    box.id = 'jlpp-due'; if (worst) box.className = worst;
    box.innerHTML = `<button class="x" title="Hide for this RO">✕</button><b>🛡 BG LPP on file</b>${lines.join('')}<div style="color:#607d8b;font-size:11px;margin-top:4px">Grace period: 500 miles. Keep coverage by doing these services by the miles shown.</div>`;
    box.querySelector('.x').onclick = () => { sessionStorage.setItem('jlpp-hide-' + ro, '1'); box.remove(); };
    document.body.appendChild(box);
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
          const r = await saveRecord({ type: 'lpp', shop: shopId(), vin: v.vin, ro: v.ro, date: ymd(new Date()), odo: num(head.odo),
            first: firstSave, svcs: rows.map((x) => ({ k: x.k, plan: x.plan, next: num(x.next) })), ts: Date.now() });
          const done = `✔ Sheet opened in a new tab — print it with Ctrl+P.${r && r.status < 400 ? ' Next-due miles saved for next visit.' : ' (Couldn\'t reach Google to save the next-due miles — saved on this computer only.)'}`;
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
