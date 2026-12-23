// ==UserScript==
// @name         Tekmetric - RO Status Announcer (Job Board)
// @namespace    spraggins-auto-repair
// @version      1.3
// @description  Watches the Job Board and says "Repair order 42557 is ready for quality control." or "Repair order 42563 is finished checking." when an RO's label changes to Ready For Q/C or Finished checking.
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
  - When an RO's label (on the Job Board card) changes to:
      Ready For Q/C       → "Repair order 42557 is ready for quality control."
      Finished checking   → "Repair order 42563 is finished checking."
  - When the page first opens, or after it has been closed 30+ minutes, it just learns the board — no flood.
  - "🔊 RO test" (bottom-right, on the Tech Board / Job Board) plays a sample.
  - Chrome blocks the voice until the page is clicked once. If that happens an orange
    "Click once to turn on announcements" button appears; click it and the missed announcements play.
  - It is quiet on purpose (one soft tone, natural voice at low volume) for the office. Louder: raise VOICE_VOLUME and CHIME_VOLUME.
  - Takes turns with the New Vehicle and Sheet Announcers, so they never talk over each other.
  - Read only: it never changes an RO.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  // Label on the Job Board card (matched without caring about capitals/spaces) → what to say. {ro} = the RO number.
  const WATCH = [
    { re: /ready\s*for\s*q\s*\/?\s*c\b/i, say: 'Repair order {ro} is ready for quality control.' },
    { re: /finished\s*checking/i,         say: 'Repair order {ro} is finished checking.' },
  ];
  const SAY_DIGITS   = false;  // true = "four two five five seven"; false = "forty-two thousand ..."
  // Made for a quiet office: one soft tone and a hushed voice. Chrome's voices can't truly whisper, so it is
  // kept quiet by VOLUME only: changing the pitch or speed far from 1 makes the Google voice sound robotic.
  const VOICE_NAME   = 'Google US English';   // Chrome's most natural voice (online). Falls back to UK Female, then any English
  const CHIME        = true;   // one soft tone before the words (false = words only)
  const CHIME_VOLUME = 0.2;    // 0 to 1 (the New Vehicle Announcer's chime is 0.6)
  const VOICE_RATE   = 0.95;   // 1 = normal; keep between 0.9 and 1.1 so it stays natural
  const VOICE_PITCH  = 1;      // 1 = natural; lower or higher sounds robotic
  const VOICE_VOLUME = 0.2;    // 0 to 1 (the speakers' volume still applies)
  const QUIET_BEFORE = 7;      // no announcements before 7 AM ...
  const QUIET_AFTER  = 19;     // ... or after 7 PM
  const REFRESH_MIN  = 1;      // check the Job Board every X minutes
  // ============================================

  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const isTechBoard = () => /\/tech-board\/?$/.test(location.pathname);
  const isJobBoard = () => /\/repair-orders\/?$/.test(location.pathname) && /view=column/.test(location.search);
  const watching = () => !!shopId() && (isTechBoard() || isJobBoard());
  const boardUrl = () => `/admin/shop/${shopId()}/repair-orders?view=column&board=ACTIVE&page=0`;
  const txt = (el) => (el.innerText || el.textContent || '');

  // ---------- sound (same voice as the New Vehicle Announcer) ----------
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
  function chime() {                // one soft, low "bong" that fades out gently (the new-vehicle chime is 3 loud rising tones)
    if (!CHIME) return Promise.resolve();
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch { return Promise.resolve(); }
    return new Promise((res) => {
      const t = audioCtx.currentTime + 0.05, len = 1.4;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 659.3;   // E5, a mellow pitch
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(CHIME_VOLUME, t + 0.08);   // soft start, no click
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + len + 0.05);
      setTimeout(res, 1300);
    });
  }
  function pickVoice() {
    const v = speechSynthesis.getVoices();
    return v.find((x) => x.name === VOICE_NAME) || v.find((x) => x.name.toLowerCase().includes(VOICE_NAME.toLowerCase())) ||
           v.find((x) => x.name === 'Google UK English Female') || v.find((x) => /^en/i.test(x.lang)) || null;
  }
  async function say(text) {        // 'ok' or 'blocked' (Chrome wants a click first)
    await voicesReady();
    let blocked = false;
    const once = () => new Promise((res) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
        u.rate = VOICE_RATE; u.pitch = VOICE_PITCH; u.volume = VOICE_VOLUME;
        u.onend = () => res(true);
        u.onerror = (e) => { if (e && e.error === 'not-allowed') { blocked = true; return res(true); } res(e && e.error === 'interrupted'); };
        speechSynthesis.resume();
        speechSynthesis.speak(u);
        setTimeout(() => res(true), 15000);
      } catch { res(true); }
    });
    if (!(await once())) { await new Promise((r) => setTimeout(r, 700)); await once(); }
    return blocked ? 'blocked' : 'ok';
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
        for (let i = 0; i < 40 && lockBusy(); i++) await new Promise((r) => setTimeout(r, 1000));
        const t = queue.shift();
        lock();
        await chime();
        const r = await say(t);
        unlock();
        if (r === 'blocked') { held.push(t); held.splice(0, held.length - 5); showSoundButton(); }
        await new Promise((r) => setTimeout(r, 600));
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
  const spokenRo = (ro) => SAY_DIGITS ? ro.split('').join(' ') : ro;
  function announce(ro, w, force) {
    const h = new Date().getHours();
    if (!force && (h < QUIET_BEFORE || h >= QUIET_AFTER)) return;
    queue.push(w.say.replace('{ro}', spokenRo(ro)));
    run();
  }

  // ---------- Test button ----------
  const test = document.createElement('button');
  test.textContent = '🔊 RO test';
  test.title = 'Play a sample RO status announcement';
  test.style.cssText = 'position:fixed;z-index:100001;right:90px;bottom:14px;padding:7px 12px;border:0;border-radius:8px;background:#1e2a30;color:#fff;font:600 13px Inter,Roboto,sans-serif;opacity:.6;cursor:pointer';
  test.onclick = () => { unlockSound(); announce('42557', WATCH[0], true); };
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
