// ==UserScript==
// @name         Tekmetric - Ask for a Review
// @namespace    spraggins-auto-repair
// @version      1.5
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
  - On an RO (best when the car is ready or just picked up), click "⭐ Review" (bottom-left; drag it by "⠿").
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
    #jrr-btn { position: fixed; left: 18px; bottom: 66px; z-index: 1200; display: flex; align-items: center; gap: 4px; }
    #jrr-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #f9a825; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jrr-btn .go.done { background: #9e9e9e; }
    #jrr-btn .grip { cursor: grab; padding: 8px 4px; color: #f9a825; font: 700 14px sans-serif; user-select: none; touch-action: none; }`;
  document.head.appendChild(css);
  const wrap = document.createElement('div');
  wrap.id = 'jrr-btn';
  wrap.innerHTML = '<span class="grip" title="Drag to move · double-click to put back">⠿</span><button class="go" title="Type a review request into this RO\'s Chat">⭐ Review</button>';
  document.body.appendChild(wrap);
  const go = wrap.querySelector('.go');
  go.onclick = ask;
  function refresh() {
    wrap.style.display = onRO() ? '' : 'none';
    const done = onRO() && asked()[roId()];
    go.classList.toggle('done', !!done);
    go.textContent = done ? '⭐ Review ✓' : '⭐ Review';
  }
  setInterval(refresh, 800); refresh();

  const POS_KEY = 'jrr-btn-pos';
  const place = (x, y) => { const r = wrap.getBoundingClientRect();
    Object.assign(wrap.style, { left: Math.max(4, Math.min(innerWidth - r.width - 4, x)) + 'px', top: Math.max(4, Math.min(innerHeight - r.height - 4, y)) + 'px', bottom: 'auto' }); };
  try { const p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); if (p) requestAnimationFrame(() => place(p.x, p.y)); } catch {}
  const grip = wrap.querySelector('.grip');
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const r = wrap.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    grip.setPointerCapture(e.pointerId);
    const mv = (ev) => place(ev.clientX - dx, ev.clientY - dy);
    const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up);
      const b = wrap.getBoundingClientRect(); try { localStorage.setItem(POS_KEY, JSON.stringify({ x: b.left, y: b.top })); } catch {} };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
  });
  grip.addEventListener('dblclick', () => { try { localStorage.removeItem(POS_KEY); } catch {} Object.assign(wrap.style, { left: '', top: '', bottom: '' }); });
})();
