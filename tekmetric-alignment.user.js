// ==UserScript==
// @name         Tekmetric - Alignment Results (Hunter computer)
// @namespace    spraggins-auto-repair
// @version      2.5
// @description  Install on the Hunter alignment computer. "📐 Alignment" button on an open RO: pick the WinAlign printout (PDF) and it adds a Customer Concern "Alignment results" with a plain-English description and the PDF attached.
// @match        https://shop.tekmetric.com/admin/shop/*
// @require      https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js
// @require      https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-alignment.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-alignment.user.js
// ==/UserScript==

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
