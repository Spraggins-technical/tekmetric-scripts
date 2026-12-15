// ==UserScript==
// @name         Tekmetric - Sheet Announcer (Shop TV Board → "Announce" / "Announce Tyler" tab)
// @namespace    spraggins-auto-repair
// @version      1.2
// @description  Reads out loud anything typed in a new row of that shop's "Announce" tab ("Announce" = Longview, "Announce Tyler" = Tyler) in the Shop TV Board Google Sheet — same 3-tone chime and Google US English voice as the new-vehicle announcements.
// @match        https://shop.tekmetric.com/*
// @grant        GM_xmlhttpRequest
// @connect      docs.google.com
// @connect      googleusercontent.com
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-sheet-announcer.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-sheet-announcer.user.js
// ==/UserScript==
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
