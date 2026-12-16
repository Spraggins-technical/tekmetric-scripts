// ==UserScript==
// @name         Tekmetric - Ask for a Review
// @namespace    spraggins-auto-repair
// @version      1.6
// @description  Adds a "⭐ Review" button to every RO. It opens the RO's Chat and types a friendly thank-you text with the client's first name and our Google review link. Nothing is sent until the advisor reads it and presses Send.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-review-request.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-review-request.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - On an RO (best when the car is ready or just picked up), click "⭐ Review" (in the "⠿ Tools" box, bottom-left).
  - The Chat opens with the message typed in. Read it, change anything you like, then press Send in the Chat.
  - The button shows "⭐ Review ✓" on ROs you've already used it on (on this computer), so a client doesn't get asked twice.
  - To change the wording, edit MESSAGE below ({first} = client's first name, {link} = that shop's review link). Works at Longview (SAR1) and Tyler (SAR2).
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  // Google's short review link for each shop (Tekmetric shop id → link)
  const REVIEW_LINKS = {
    '10130': 'https://g.page/r/CRC5CY81vgGyEAE/review',   // SAR1 — Longview
    '12649': 'https://g.page/r/CToGf0mceUNvEAE/review',   // SAR2 — Tyler
  };
  const SHOPS = Object.keys(REVIEW_LINKS);
  const MESSAGE = 'Thanks for choosing Spraggins Auto Repair, {first}! Questions or concerns? Just reply here, we\'re happy to help. We\'d also be grateful for a Google review: {link}';
  // ======================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const roId = () => (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1] || '';
  const onRO = () => SHOPS.includes(shopId()) && !!roId();
  async function waitFor(fn, ms = 8000, step = 200) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await sleep(step); }
    return null;
  }
  const ASKED = 'jrr-asked';
  const asked = () => { try { return JSON.parse(localStorage.getItem(ASKED) || '{}'); } catch { return {}; } };

  function firstName() {
    const m = document.title.match(/RO #\d+:\s*(.*?)'s\s/);
    let n = m ? m[1].trim() : '';
    n = n.split(/\s+/)[0] || '';
    if (!n || /^(mr|mrs|ms|dr)\.?$/i.test(n)) return '';   // no usable first name: the message leaves the name out
    return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
  }
  function toast(msg, bad) {
    const t = document.createElement('div');
    t.textContent = msg;
    Object.assign(t.style, { position: 'fixed', left: '50%', bottom: '80px', transform: 'translateX(-50%)', zIndex: 1400, background: bad ? '#c62828' : '#263238', color: '#fff',
      padding: '10px 16px', borderRadius: '8px', font: '600 14px Inter, Roboto, sans-serif', boxShadow: '0 4px 16px rgba(0,0,0,.3)', maxWidth: '520px', textAlign: 'center' });
    document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
  }

  async function ask() {
    const chatBtn = document.querySelector('[data-testid="ro-sidebar-chat-button"]');
    const findBox = () => [...document.querySelectorAll('textarea')].find((t) => /type a message/i.test(t.placeholder || '') && t.offsetParent);
    let box = findBox();
    if (!box) {
      if (!chatBtn) { toast("Couldn't find the Chat button on this RO (is the sidebar open?).", true); return; }
      chatBtn.click();
      box = await waitFor(findBox);
    }
    if (!box) { toast("The Chat didn't open — click Chat yourself and try again.", true); return; }
    if (box.value.trim()) { toast('The chat box already has text in it — clear it first so nothing gets mixed together.', true); box.focus(); return; }
    const first = firstName();
    // no name: drop "{first}" and the comma/space before it ("…Auto Repair, {first}!" → "…Auto Repair!")
    const msg = (first ? MESSAGE.replace(/\{first\}/g, first) : MESSAGE.replace(/,?\s*\{first\}/g, '')).replace(/\{link\}/g, REVIEW_LINKS[shopId()]);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, msg);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.focus(); box.setSelectionRange(0, 0); box.scrollTop = 0;
    const a = asked(); a[roId()] = Date.now();
    try { localStorage.setItem(ASKED, JSON.stringify(a)); } catch {}
    refresh();
    toast('⭐ Review text is ready in the Chat — read it over, then press Send.');
  }

  // ---------- button ----------
  const css = document.createElement('style');
  css.textContent = `
    #jrr-btn { display: flex; align-items: center; gap: 4px; }
    #jrr-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #f9a825; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jrr-btn .go.done { background: #9e9e9e; }
    #jrr-btn .grip { cursor: grab; padding: 8px 4px; color: #f9a825; font: 700 14px sans-serif; user-select: none; touch-action: none; }`;
  document.head.appendChild(css);
  const wrap = document.createElement('div');
  wrap.id = 'jrr-btn';
  wrap.innerHTML = '<button class="go" title="Type a review request into this RO\'s Chat">⭐ Review</button>';
  sarDock(wrap, 4);
  const go = wrap.querySelector('.go');
  go.onclick = ask;
  function refresh() {
    wrap.style.display = onRO() ? '' : 'none';
    const done = onRO() && asked()[roId()];
    go.classList.toggle('done', !!done);
    go.textContent = done ? '⭐ Review ✓' : '⭐ Review';
  }
  setInterval(refresh, 800); refresh();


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
