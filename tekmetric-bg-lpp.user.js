// ==UserScript==
// @name         Tekmetric - BG LPP Delivery Sheet
// @namespace    spraggins-auto-repair
// @version      1.8
// @description  Adds a "🛡 BG LPP" button to every RO. It finds today's BG services on the RO, works out Plan 1 / Plan 2 from the first BG service in our Job History, fills in the BG "LPP Active Delivery Sheet" (gas or diesel) ready to print, and logs the plan to the "BG Plans" tab. "📋 BG Plans" lists the BG plan vehicles coming due so advisors can call or text the client, and an RO for a BG plan vehicle shows what's due at the top.
// @match        https://shop.tekmetric.com/admin/shop/*
// @require      https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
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
