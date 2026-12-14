// ==UserScript==
// @name         Tekmetric - New Vehicle Announcer (Tech Board)
// @namespace    spraggins-auto-repair
// @version      1.7
// @description  On the Tech Board: plays a 3-tone chime and says "<Tech>. New vehicle. <year make model>." in the Google US English (female) voice when a vehicle is newly assigned to a tech.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-new-vehicle-announcer.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-new-vehicle-announcer.user.js
// ==/UserScript==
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
