// ==UserScript==
// @name         Tekmetric - Alignment Results (TV computer)
// @namespace    spraggins-auto-repair
// @version      1.0
// @description  Install ONLY on the TV computer. Takes each Hunter alignment printout (PDF) sent from the alignment machine, finds the vehicle's open RO by VIN, and adds a Customer Concern "Alignment results" with a plain-English description and the PDF attached. Shows "Alignment added to RO …" on the TV.
// @match        https://shop.tekmetric.com/admin/shop/*
// @require      https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js
// @require      https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      127.0.0.1
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-alignment.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-alignment.user.js
// ==/UserScript==

/*
  HOW IT WORKS
  - Hunter computer: print the alignment to "Microsoft Print to PDF" into C:\Alignments, then double-click
    "Send alignment to Tekmetric" (alignment\Send alignment to Tekmetric.bat). The PDF lands in C:\AlignInbox on the TV computer.
  - TV computer: alignment\tv-alignment-helper.ps1 runs in the background and hands those PDFs to this script.
  - This script works in a SECOND Tekmetric tab on the TV computer (the "alignment tab"), so the TV screen tab is never touched.
    To make a tab the alignment tab: open https://shop.tekmetric.com/admin/shop/10130/repair-orders#alignment-tab
    (Tyler: 12649), or Tampermonkey icon -> "Make this tab the alignment tab". A small "Alignment tab" tag shows bottom-right.
  - For each new printout it reads the VIN and every Before / Current reading, writes the description with fixed rules
    (no AI), finds the vehicle by VIN, and only goes ahead when that vehicle has exactly ONE open (not posted) RO.
    Then it adds a Customer Concern:  "Alignment results (<printout date>)" + the description, with the PDF attached.
  - It never guesses: no VIN, no open RO, more than one open RO, or a posted/locked RO -> a red alert on the TV
    and nothing is attached. The PDF is moved to C:\AlignInbox\Problem (done ones go to C:\AlignInbox\Done).
  - Messages show on EVERY Tekmetric tab on this computer (so the TV shows them): green for 2 minutes,
    red until clicked (or 30 minutes).

  DESCRIPTION RULES (ALIGN_RULES below)
  - Toe = total toe. "Adjusted" when it moved more than 0.05°; camber when it moved more than 0.2°.
  - Out of spec before and in spec after = "was out of spec at X and was adjusted to Y (spec …)".
  - A single wheel's toe that was out gets a short mention even if the total was fine.
  - Still out after: flagged; caster and rear camber are treated as not adjustable ("may indicate worn or damaged
    suspension components"). Angles with no factory spec ("....." on the printout) are left out.
  - The steering wheel (steer ahead) is never mentioned. Says "client", never "customer".

  UPDATES:
  - 1.0  First version (VIN matching only; RO number from the printout to be added once a sample with it exists).
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS = ['10130', '12649'];          // Longview (SAR1) + Tyler (SAR2)
  const HELPER = 'http://127.0.0.1:8770';    // tv-alignment-helper.ps1
  const POLL_MS = 20000;                     // how often the alignment tab checks for new printouts
  const OPEN_STATUSES = '1,2,3';             // Estimate, Work-In-Progress, Complete = not posted yet
  const CONCERN_TITLE = 'Alignment results';
  const ALIGN_RULES = { toeAdjusted: 0.05, camberAdjusted: 0.2, eps: 0.0001 };
  // ======================================

  const TAB_KEY = 'sar-align-tab';     // sessionStorage: this tab is the alignment tab
  const JOB_KEY = 'sar-align-job';     // sessionStorage: the printout being added (survives the page change to the RO)
  const MSG_KEY = 'sar-align-msg';     // localStorage: the last message, shown on every Tekmetric tab
  const LOCK_KEY = 'sar-align-lock';   // localStorage: only one alignment tab works at a time

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/\s+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const enc = encodeURIComponent;
  async function until(fn, ms = 10000, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await sleep(step); }
    return null;
  }
  const gm = (o) => new Promise((res) => GM_xmlhttpRequest({ timeout: 20000, ...o, onload: res, onerror: () => res(null), ontimeout: () => res(null) }));
  async function helper(path, type) {
    const r = await gm({ method: 'GET', url: HELPER + path, responseType: type || 'text' });
    if (!r || r.status !== 200) return null;
    if (type === 'arraybuffer') return r.response;
    try { return JSON.parse(r.responseText); } catch { return null; }
  }
  async function api(path) {
    const r = await fetch(path, { credentials: 'include', headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(`Tekmetric answered ${r.status}`);
    return r.json();
  }

  // ================= MESSAGES ON THE TV (every Tekmetric tab) =================
  function showMsg(m) {
    if (!m || !m.text) return;
    const age = Date.now() - (m.ts || 0);
    const life = m.kind === 'ok' ? 2 * 60000 : 30 * 60000;
    if (age > life) return;
    let box = document.getElementById('sar-align-msgs');
    if (!box) {
      box = document.createElement('div');
      box.id = 'sar-align-msgs';
      box.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483646;display:flex;flex-direction:column;gap:8px;max-width:80vw';
      document.body.appendChild(box);
    }
    if (box.querySelector(`[data-id="${m.id}"]`)) return;
    const el = document.createElement('div');
    el.dataset.id = m.id;
    el.style.cssText = `font:600 26px/1.3 Arial,sans-serif;color:#fff;padding:14px 22px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer;background:${m.kind === 'ok' ? '#2e7d32' : '#c62828'}`;
    el.innerHTML = (m.kind === 'ok' ? '✔ ' : '⚠ ') + esc(m.text) + (m.kind === 'ok' ? '' : '<div style="font:400 15px Arial;margin-top:4px;opacity:.9">Nothing was attached — add it by hand. Click to close.</div>');
    el.title = 'Click to close';
    el.addEventListener('click', () => el.remove());
    box.appendChild(el);
    while (box.children.length > 3) box.firstElementChild.remove();   // keep the TV readable: newest 3 only
    setTimeout(() => el.remove(), life - age);
  }
  function announce(kind, text) {
    const m = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), kind, text, ts: Date.now() };
    try { localStorage.setItem(MSG_KEY, JSON.stringify(m)); } catch {}
    showMsg(m);   // the storage event only reaches the OTHER tabs
  }
  window.addEventListener('storage', (e) => { if (e.key === MSG_KEY && e.newValue) { try { showMsg(JSON.parse(e.newValue)); } catch {} } });
  try { showMsg(JSON.parse(localStorage.getItem(MSG_KEY) || 'null')); } catch {}

  // ================= WHICH TAB DOES THE WORK =================
  if (/#alignment-tab\b/.test(location.href)) sessionStorage.setItem(TAB_KEY, '1');
  GM_registerMenuCommand('Make this tab the alignment tab', () => { sessionStorage.setItem(TAB_KEY, '1'); location.reload(); });
  GM_registerMenuCommand('Stop using this tab for alignments', () => { sessionStorage.removeItem(TAB_KEY); sessionStorage.removeItem(JOB_KEY); location.reload(); });
  if (sessionStorage.getItem(TAB_KEY) !== '1' || !SHOPS.includes(shopId())) return;

  const tabId = sessionStorage.getItem('sar-align-tabid') || (Date.now() + '-' + Math.random().toString(36).slice(2, 7));
  sessionStorage.setItem('sar-align-tabid', tabId);
  function haveLock() {
    let l = null; try { l = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null'); } catch {}
    if (l && l.id !== tabId && Date.now() - l.ts < 60000) return false;
    localStorage.setItem(LOCK_KEY, JSON.stringify({ id: tabId, ts: Date.now() }));
    return true;
  }

  const tag = document.createElement('div');
  tag.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:2147483645;font:12px Arial,sans-serif;background:#37474f;color:#fff;padding:5px 9px;border-radius:6px;opacity:.85';
  const setTag = (t) => { tag.textContent = '📐 Alignment tab — ' + t; };
  setTag('starting…');
  document.body.appendChild(tag);

  // ================= READ THE PRINTOUT =================
  async function pdfLines(buf) {
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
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
  // VIN -> the vehicle(s) with that VIN -> each owner's ROs that aren't posted -> the ones for that vehicle.
  // Exactly one = go. None or more than one = stop and say so.
  // (RO number typed on the printout: to be added once a sample printout with it exists.)
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  async function findRO(d) {
    const shop = shopId();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(d.vin)) return { ok: false, msg: 'There is no VIN on the alignment printout' };
    const s = await api(`/api/search/shop/${shop}?q=${enc(d.vin)}&size=20`);
    const vehicles = [];
    const custs = [...((s.entities && s.entities.customers && s.entities.customers.items) || []), ...(s.top || []).filter((x) => x.type === 'customers')];
    for (const c of custs) for (const v of (c.vehicles || [])) {
      if (String((v.vin && v.vin.value) || '').toUpperCase() !== d.vin) continue;
      if (vehicles.some((x) => x.vehId === v.id && x.customerId === c.id)) continue;
      vehicles.push({ vehId: v.id, ymme: (v.ymme && v.ymme.value) || '', customerId: c.id, customer: (c.name && c.name.value) || '' });
    }
    if (!vehicles.length) return { ok: false, msg: `No vehicle with VIN ${d.vin} was found in Tekmetric` };
    const open = [];
    for (const cid of [...new Set(vehicles.map((v) => v.customerId))]) {
      const list = await api(`/api/shop/${shop}/repair-orders?tab=0&customerId=${cid}&repairOrderStatus=${OPEN_STATUSES}&size=100`);
      for (const ro of (list.content || [])) {
        if (ro.postedDate || ro.deletedDate || ro.archivedDate) continue;
        if (vehicles.some((v) => v.customerId === cid && norm(v.ymme) === norm(ro.vehicleDescription))) open.push(ro);
      }
    }
    const what = vehicles[0].ymme || d.vehicle;
    if (!open.length) return { ok: false, msg: `No open RO was found for the ${what} (VIN ${d.vin})` };
    if (open.length > 1) return { ok: false, msg: `The ${what} has ${open.length} open ROs (${open.map((r) => r.repairOrderNumber).join(', ')}) — not sure which one` };
    return { ok: true, roId: open[0].id, roNumber: open[0].repairOrderNumber, vehicle: open[0].vehicleDescription || what };
  }

  // ---------- add a Customer Concern on the RO's Estimate (same steps as BG LPP / Oil Sticker) ----------
  async function addConcern({ concern, files = [], dupKey }) {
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
    setVal(dlg.querySelector('textarea[name=concern]'), concern);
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
    if (!save || save.disabled) return { ok: false, msg: 'Save never became clickable — the concern box is still open on the alignment tab' };
    save.click();
    const closed = await until(() => !dlg.isConnected || !dlg.offsetParent, 30000);
    return closed ? { ok: true, msg: 'added' } : { ok: false, msg: 'the concern box is still open on the alignment tab — check it and click Save' };
  }

  // ================= THE WORK =================
  const boardUrl = () => `/admin/shop/${shopId()}/repair-orders`;
  const done = (name, result, note) => helper(`/done?name=${enc(name)}&result=${result}&note=${enc(note || '')}`);
  const short = (v) => String(v || '').split(' ').slice(0, 3).join(' ');   // "2009 Subaru Forester"

  async function processFile(name) {
    setTag('reading ' + name);
    const buf = await helper('/file?name=' + enc(name), 'arraybuffer');
    if (!buf) return;   // gone already / helper busy: try again next round
    let d;
    try { d = parseAlignmentText(await pdfLines(buf)); } catch (e) { d = { ok: false, error: 'the PDF could not be opened' }; }
    if (!d.ok) { announce('alert', `Alignment printout could not be read: ${d.error}.`); await done(name, 'problem', d.error); return; }
    let found;
    try { found = await findRO(d); } catch (e) { found = { ok: false, msg: `Tekmetric search failed (${e.message})`, retry: true }; }
    if (!found.ok) {
      if (found.retry) { setTag('Tekmetric search failed — will retry'); return; }
      announce('alert', `Alignment for ${d.vehicle || 'a vehicle'}: ${found.msg}.`);
      await done(name, 'problem', found.msg);
      return;
    }
    const concern = `${CONCERN_TITLE}${d.date ? ` (${d.date})` : ''}\n${describeAlignment(d)}`;
    sessionStorage.setItem(JOB_KEY, JSON.stringify({ name, concern, dupKey: concern.split('\n')[0], roId: found.roId, roNumber: found.roNumber, vehicle: found.vehicle, tries: 0 }));
    setTag(`opening RO ${found.roNumber}`);
    location.href = `/admin/shop/${shopId()}/repair-orders/${found.roId}`;
  }

  async function finishJob(job) {
    job.tries = (job.tries || 0) + 1;
    sessionStorage.setItem(JOB_KEY, JSON.stringify(job));
    const finishUp = async (kind, text, result, note) => {
      sessionStorage.removeItem(JOB_KEY);
      announce(kind, text);
      await done(job.name, result, note);
      await sleep(3000);
      location.href = boardUrl();
    };
    if (job.tries > 2) return finishUp('alert', `Alignment for RO ${job.roNumber} (${short(job.vehicle)}) could not be added after 2 tries.`, 'problem', 'gave up after 2 tries');
    setTag(`adding to RO ${job.roNumber}`);
    if (!new RegExp(`/repair-orders/${job.roId}\\b`).test(location.pathname)) { location.href = `/admin/shop/${shopId()}/repair-orders/${job.roId}`; return; }
    await until(() => document.querySelector('[role=tab]'), 30000);
    await sleep(1500);
    const buf = await helper('/file?name=' + enc(job.name), 'arraybuffer');
    if (!buf) return finishUp('alert', `Alignment for RO ${job.roNumber}: the PDF is no longer in the inbox.`, 'problem', 'pdf missing');
    const res = await addConcern({ concern: job.concern, dupKey: job.dupKey, files: [new File([buf], job.name.replace(/^\d+_/, ''), { type: 'application/pdf' })] });
    if (res.ok) return finishUp('ok', `Alignment ${res.existed ? 'was already on' : 'added to'} RO ${job.roNumber} – ${short(job.vehicle)}`, 'ok', `RO ${job.roNumber}`);
    if (/still open/.test(res.msg)) {   // don't leave the page with a half-filled box: show it and stop here
      sessionStorage.removeItem(JOB_KEY);
      paused = true;
      setTag('PAUSED — finish the open concern box, then reload this tab');
      announce('alert', `Alignment for RO ${job.roNumber}: ${res.msg}.`);
      await done(job.name, 'problem', res.msg);
      return;
    }
    return finishUp('alert', `Alignment for RO ${job.roNumber} (${short(job.vehicle)}): ${res.msg}.`, 'problem', res.msg);
  }

  let busy = false, paused = false;
  async function tick() {
    if (busy || paused) return;
    if (!haveLock()) { setTag('another tab is the alignment tab'); return; }
    busy = true;
    try {
      const job = (() => { try { return JSON.parse(sessionStorage.getItem(JOB_KEY) || 'null'); } catch { return null; } })();
      if (job) { await finishJob(job); return; }
      const l = await helper('/list');
      if (!l) { setTag('can’t reach the helper on this computer (tv-alignment-helper.ps1)'); return; }
      const files = (l.files || []).map((f) => f.name);
      if (!files.length) { setTag('waiting for printouts'); return; }
      await processFile(files[0]);   // one at a time; the page changes to the RO
    } catch (e) {
      setTag('error: ' + e.message);
    } finally { busy = false; }
  }
  setTimeout(tick, 4000);
  setInterval(tick, POLL_MS);
})();
