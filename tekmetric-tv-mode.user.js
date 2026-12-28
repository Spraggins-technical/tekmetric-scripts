// ==UserScript==
// @name         Tekmetric - TV Mode (Job Board, Tech Board + Hours)
// @namespace    spraggins-auto-repair
// @version      3.19
// @description  Big, clean Job Board or Tech Board for a shop TV: hides menus, prices and phone numbers, auto-scrolls and auto-refreshes. Buttons bottom-left, or Alt+T.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        GM_xmlhttpRequest
// @connect      docs.google.com
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tv-mode.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tv-mode.user.js
// ==/UserScript==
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
