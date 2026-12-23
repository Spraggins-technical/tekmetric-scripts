// ==UserScript==
// @name         Tekmetric - RO Status Announcer (Job Board)
// @namespace    spraggins-auto-repair
// @version      2.0
// @description  Watches the Job Board and plays a soft chime when an RO's label changes: one tone for Ready For Q/C, two tones for Finished checking. No voice.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-status-announcer.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-status-announcer.user.js
// ==/UserScript==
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
