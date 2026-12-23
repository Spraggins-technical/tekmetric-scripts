// ==UserScript==
// @name         Tekmetric - Tire Lookup (U.S. AutoForce + NTW)
// @namespace    spraggins-auto-repair
// @version      1.7
// @description  Adds a "🛞 Tires" button to every RO. Type (or confirm) the tire size once, then one click copies it and opens U.S. AutoForce and/or NTW. The size is remembered for that vehicle, and it fills the size box on the tire site when it can.
// @match        https://shop.tekmetric.com/admin/shop/*
// @match        https://shop.usautoforce.com/*
// @match        https://order.ntw.com/*
// @grant        GM_openInTab
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-lookup.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-lookup.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - On an RO click "🛞 Tires" (in the "⠿ Tools" box, bottom-left).
  - The size box fills itself if the tech typed it in the inspection (Inspection Helper > Measurements > Tire size),
    if it is written anywhere on the RO (like a tire finding "225/65R17"),
    or if you looked this vehicle up before. Otherwise type it: 225/65R17, 2256517 or LT265/70R17 all work.
  - Click "U.S. AutoForce", "NTW" or "Both". The size is copied (paste with Ctrl+V) and the site opens in a new tab.
    If the tire site's size/search box can be found, the size is typed into it for you.
  - If the site asks you to sign in first, sign in: the size is kept (15 min) and typed in once the search page shows.
    Let Chrome save the password so signing in is one click.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS = ['10130', '12649'];   // Longview (SAR1) + Tyler (SAR2)
  const SITES = { usaf: { name: 'U.S. AutoForce', url: 'https://shop.usautoforce.com/' }, ntw: { name: 'NTW', url: 'https://order.ntw.com/' } };
  // ======================================

  // Metric: 225/65R17, P215/55ZR17, LT265/70R17, 265/70R17LT, 245/75/16, 245-75-16, 245 75 16, 2256517
  // Flotation: 35x12.50R20LT, 33X12.5-15, 31x10.50R15, 37 x 13.50 R 22
  const METRIC_RE = /\b(P|LT|ST|T)?\s?([1-3]\d{2})\s?[\/\s-]\s?([2-9][05])\s?(?:Z?R|[\/\s-])\s?(1\d|2[0-6])(\.5)?\s?(LT)?(?!\d|\.\d)/i;
  const FLOAT_RE  = /\b(2[6-9]|3\d|4[0-4])\s?[xX×]\s?(\d{1,2}(?:\.\d{1,2})?)\s?(?:Z?R|-|\/|\s)\s?(1[4-9]|2\d)(\.5)?\s?(LT)?(?!\d|\.\d)/;
  const COMPACT_RE = /^(P|LT)?([1-3]\d{2})([2-9][05])(1\d|2[0-6])(LT)?$/i;
  function parseSize(s) {
    s = String(s || '').trim();
    let m = s.match(FLOAT_RE);
    if (m) { let w = m[2]; if (/^\d+\.\d$/.test(w)) w += '0'; return { kind: 'float', d: m[1], w, r: m[3] + (m[4] || '') }; }
    m = s.match(METRIC_RE);
    if (m) return { kind: 'metric', pre: (m[1] || '').toUpperCase(), w: m[2], a: m[3], r: m[4] + (m[5] || ''), suf: m[6] ? 'LT' : '' };
    m = s.replace(/\s/g, '').match(COMPACT_RE);
    if (m) return { kind: 'metric', pre: (m[1] || '').toUpperCase(), w: m[2], a: m[3], r: m[4], suf: m[5] ? 'LT' : '' };
    return null;
  }
  const findSize = (text) => { const t = String(text || ''); const m = t.match(FLOAT_RE) || t.match(METRIC_RE); return m ? parseSize(m[0]) : null; };
  const pretty = (z) => z.raw ? z.raw : z.kind === 'float' ? `${z.d}X${z.w}R${z.r}LT` : `${z.pre}${z.w}/${z.a}R${z.r}${z.suf && !z.pre ? 'LT' : ''}`;
  const compact = (z) => z.raw ? z.raw : z.kind === 'float' ? `${z.d}${z.w.replace('.', '')}${z.r.replace('.', '')}` : `${z.w}${z.a}${z.r.replace('.', '')}`;

  // ---------- on the tire sites: fill the size box if we came from Tekmetric ----------
  if (/usautoforce\.com|ntw\.com/.test(location.hostname)) {
    // The size rides in the link (#jtire=...). A sign-in page drops it, so it's also kept in this tab's sessionStorage
    // for 15 minutes and filled in once the search page shows up after you sign in.
    const KEEP = 'jtl-size-wait';
    const fromHash = decodeURIComponent((location.hash.match(/jtire=([^&]+)/) || [])[1] || '');
    if (fromHash) try { sessionStorage.setItem(KEEP, JSON.stringify({ size: fromHash, ts: Date.now() })); } catch {}
    let kept = null; try { kept = JSON.parse(sessionStorage.getItem(KEEP) || 'null'); } catch {}
    if (kept && Date.now() - kept.ts > 15 * 60e3) { try { sessionStorage.removeItem(KEEP); } catch {} kept = null; }
    const z = parseSize(fromHash || (kept && kept.size));
    if (!z) return;
    const signIn = () => [...document.querySelectorAll('input[type=password]')].some((i) => i.offsetParent);
    let t0 = Date.now();
    const iv = setInterval(() => {
      if (signIn()) { t0 = Date.now(); return; }   // still on the sign-in page: wait, keep the size for the next page
      if (Date.now() - t0 > 20000) return clearInterval(iv);
      const inputs = [...document.querySelectorAll('input[type=text],input[type=search],input:not([type])')].filter((i) => i.offsetParent && !i.value);
      const box = inputs.find((i) => /size|tire/i.test([i.placeholder, i.name, i.id, i.getAttribute('aria-label')].join(' '))) ||
                  inputs.find((i) => /search|keyword|part/i.test([i.placeholder, i.name, i.id, i.getAttribute('aria-label')].join(' ')));
      if (!box) return;
      clearInterval(iv);
      try { sessionStorage.removeItem(KEEP); } catch {}
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, compact(z));
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
      box.focus();
    }, 700);
    return;
  }

  // ---------- Tekmetric ----------
  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const onRO = () => SHOPS.includes(shopId()) && /\/repair-orders\/\d+/.test(location.pathname);
  function sidebarValue(label) {
    const lab = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && T(e) === label);
    if (!lab) return '';
    for (let box = lab.parentElement, i = 0; box && i < 3; box = box.parentElement, i++) {
      const rest = T(box).replace(label, '').trim();
      if (rest && rest.length < 40) return rest.split('\n')[0].trim();
    }
    return '';
  }
  const vin = () => (sidebarValue('VIN').match(/[A-HJ-NPR-Z0-9]{17}/i) || [''])[0].toUpperCase();
  const MEM = 'jtl-sizes';
  const mem = () => { try { return JSON.parse(localStorage.getItem(MEM) || '{}'); } catch { return {}; } };
  const roId = () => (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1] || '';
  const RO_MEM = 'jtl-ro-sizes';
  function scanPage() {           // tire size written anywhere on the tab you're looking at (findings, concerns, notes)
    const texts = [...document.querySelectorAll('textarea, input[type=text]')].map((t) => t.value).concat(T(document.querySelector('main')));
    for (const t of texts) { const z = findSize(t); if (z) return z; }
    return null;
  }
  function rememberFromPage() {   // runs in the background, so a size seen on the Inspections tab is known on every tab
    if (!onRO()) return;
    const z = scanPage(); if (!z) return;
    try { const m = JSON.parse(localStorage.getItem(RO_MEM) || '{}'); if (m[roId()] !== pretty(z)) { m[roId()] = pretty(z); localStorage.setItem(RO_MEM, JSON.stringify(m)); } } catch {}
  }
  setInterval(rememberFromPage, 3000);
  async function readInspection() {   // the tech's "Tire size: 225/65R17." (Inspection Helper > Measurements) — read only, no tab switching
    try {
      const r = await fetch(`/api/shop/${shopId()}/repair-orders/${roId()}/inspections`, { credentials: 'include' });
      if (!r.ok) return null;
      const tasks = [];
      for (const ins of await r.json()) for (const g of ins.inspectionTasks || []) for (const t of g.tasks || []) if (t.finding) tasks.push(t);
      tasks.sort((a, b) => (/tire/i.test(b.name) ? 1 : 0) - (/tire/i.test(a.name) ? 1 : 0));   // the Tires line first
      for (const t of tasks) {
        const tag = String(t.finding).match(/Tire size:\s*([^\n]+)/i);
        const z = (tag && findSize(tag[1])) || findSize(t.finding);
        if (z) return z;
      }
    } catch {}
    return null;
  }
  async function guessSize() {
    const z = scanPage();
    if (z) return { size: pretty(z), from: 'found on this RO' };
    const zi = await readInspection();
    if (zi) return { size: pretty(zi), from: 'from the tech\'s inspection' };
    try { const s = JSON.parse(localStorage.getItem(RO_MEM) || '{}')[roId()]; if (s) return { size: s, from: 'found on this RO' }; } catch {}
    const v = vin(); const saved = v && mem()[v];
    if (saved) return { size: saved, from: 'used last time for this vehicle' };
    return { size: '', from: '' };
  }

  const css = document.createElement('style');
  css.textContent = `
    #jtl-btn { display: flex; align-items: center; gap: 4px; }
    #jtl-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #455a64; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jtl-btn .grip { cursor: grab; padding: 8px 4px; color: #455a64; font: 700 14px sans-serif; user-select: none; touch-action: none; }
    #jtl-pop { position: fixed; z-index: 1300; width: 300px; background: #fff; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px Inter, Roboto, sans-serif; color: #1e2a30; padding: 14px 16px; }
    #jtl-pop h3 { margin: 0 0 8px; font-size: 16px; display: flex; justify-content: space-between; } #jtl-pop h3 button { border: 0; background: none; font-size: 18px; cursor: pointer; }
    #jtl-pop input { width: 100%; box-sizing: border-box; padding: 8px; border: 1px solid #cfd8dc; border-radius: 6px; font: 700 20px Inter, Roboto, sans-serif; }
    #jtl-pop .src { font-size: 12px; color: #607d8b; margin: 4px 0 8px; min-height: 15px; }
    #jtl-pop .b { display: flex; gap: 6px; } #jtl-pop .b button { flex: 1; border: 0; border-radius: 8px; padding: 9px 4px; font-weight: 700; color: #fff; background: #1565c0; cursor: pointer; }
    #jtl-pop .b .both { background: #2e7d32; }`;
  document.head.appendChild(css);
  const wrap = document.createElement('div');
  wrap.id = 'jtl-btn';
  wrap.innerHTML = '<button class="go">🛞 Tires</button>';
  sarDock(wrap, 3);
  wrap.querySelector('.go').onclick = openPop;
  setInterval(() => { wrap.style.display = onRO() ? '' : 'none'; if (!onRO()) { const p = document.getElementById('jtl-pop'); if (p) p.remove(); } }, 800);

  async function openPop() {
    let p = document.getElementById('jtl-pop');
    if (p) { p.remove(); return; }
    const g = await guessSize(), b = wrap.getBoundingClientRect();
    p = document.createElement('div');
    p.id = 'jtl-pop';
    p.style.left = Math.min(innerWidth - 320, Math.max(8, b.left)) + 'px';
    p.style.bottom = Math.max(8, innerHeight - b.top + 8) + 'px';
    p.innerHTML = `<h3>🛞 Tire lookup <button title="Close">✕</button></h3>
      <input class="sz" placeholder="225/65R17" value="${esc(g.size)}">
      <div class="src">${g.from ? 'Size ' + esc(g.from) + '. Check it against the tire.' : 'Type the size from the tire sidewall.'}</div>
      <div class="b"><button data-s="usaf">U.S. AutoForce</button><button data-s="ntw">NTW</button><button class="both" data-s="both">Both</button></div>`;
    document.body.appendChild(p);
    const $ = (s) => p.querySelector(s);
    $('h3 button').onclick = () => p.remove();
    $('.sz').focus(); $('.sz').select();
    $('.sz').onkeydown = (e) => { if (e.key === 'Enter') $('.both').click(); };
    p.querySelectorAll('.b button').forEach((btn) => {
      btn.onclick = () => {
        const typed = $('.sz').value.trim();
        if (!typed) { $('.src').textContent = 'Type the tire size first.'; return; }
        const z = parseSize(typed) || { raw: typed.toUpperCase().replace(/\s+/g, '') };   // anything else is sent exactly as typed
        $('.sz').value = pretty(z);
        const v = vin(); if (v) { const m = mem(); m[v] = pretty(z); try { localStorage.setItem(MEM, JSON.stringify(m)); } catch {} }
        try { navigator.clipboard.writeText(compact(z)); } catch {}
        const which = btn.dataset.s === 'both' ? ['usaf', 'ntw'] : [btn.dataset.s];
        // Tampermonkey's own tab opener — Chrome's pop-up blocker only lets a page open ONE tab per click
        which.forEach((k) => GM_openInTab(SITES[k].url + '#jtire=' + encodeURIComponent(pretty(z)), { active: k === which[0], insert: true, setParent: true }));
        $('.src').textContent = `✔ ${compact(z)} copied — paste with Ctrl+V if the site doesn't fill it in.`;
      };
    });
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
