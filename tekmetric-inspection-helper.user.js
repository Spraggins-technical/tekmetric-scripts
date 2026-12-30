// ==UserScript==
// @name         Tekmetric - Inspection Helper (History Checkover + Quick Measurements)
// @namespace    spraggins-auto-repair
// @version      2.21
// @description  On an RO's Inspections tab: "History Checkover" reads Carfax, the shop's Job History and Tekmetric's maintenance schedule and drafts client-friendly findings; "Measurements" turns tire tread, brake pad and spark plug gap readings into a rating + finding.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-inspection-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-inspection-helper.user.js
// ==/UserScript==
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