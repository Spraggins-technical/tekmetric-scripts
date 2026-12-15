// ==UserScript==
// @name         Tekmetric - Tire Lookup (U.S. AutoForce + NTW)
// @namespace    spraggins-auto-repair
// @version      1.2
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
  - On an RO click "🛞 Tires" (bottom-left; drag it by "⠿").
  - The size box fills itself if the size is written anywhere on the RO (like a tire finding "225/65R17"),
    or if you looked this vehicle up before. Otherwise type it: 225/65R17, 2256517 or LT265/70R17 all work.
  - Click "U.S. AutoForce", "NTW" or "Both". The size is copied (paste with Ctrl+V) and the site opens in a new tab.
    If the tire site's size/search box can be found, the size is typed into it for you.
  - You still need to be signed in to each site in this Chrome.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS = ['10130'];   // Longview only for now
  const SITES = { usaf: { name: 'U.S. AutoForce', url: 'https://shop.usautoforce.com/' }, ntw: { name: 'NTW', url: 'https://order.ntw.com/' } };
  // ======================================

  const SIZE_RE = /\b(P|LT)?\s?(\d{3})\s?\/\s?(\d{2})\s?Z?R\s?(\d{2}(?:\.\d)?)\b/i;
  function parseSize(s) {
    s = String(s || '').trim().toUpperCase();
    let m = s.match(SIZE_RE);
    if (m) return { pre: (m[1] || '').toUpperCase(), w: m[2], a: m[3], r: m[4] };
    m = s.replace(/\s/g, '').match(/^(P|LT)?(\d{3})(\d{2})(\d{2})$/);       // 2256517
    if (m) return { pre: m[1] || '', w: m[2], a: m[3], r: m[4] };
    return null;
  }
  const pretty = (z) => `${z.pre}${z.w}/${z.a}R${z.r}`;
  const compact = (z) => `${z.w}${z.a}${z.r.replace('.', '')}`;

  // ---------- on the tire sites: fill the size box if we came from Tekmetric ----------
  if (/usautoforce\.com|ntw\.com/.test(location.hostname)) {
    const z = parseSize(decodeURIComponent((location.hash.match(/jtire=([^&]+)/) || [])[1] || ''));
    if (!z) return;
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (Date.now() - t0 > 20000) return clearInterval(iv);
      const inputs = [...document.querySelectorAll('input[type=text],input[type=search],input:not([type])')].filter((i) => i.offsetParent && !i.value);
      const box = inputs.find((i) => /size|tire/i.test([i.placeholder, i.name, i.id, i.getAttribute('aria-label')].join(' '))) ||
                  inputs.find((i) => /search|keyword|part/i.test([i.placeholder, i.name, i.id, i.getAttribute('aria-label')].join(' ')));
      if (!box) return;
      clearInterval(iv);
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
  function guessSize() {
    const v = vin(); const saved = v && mem()[v];
    if (saved) return { size: saved, from: 'used last time for this vehicle' };
    const texts = [...document.querySelectorAll('textarea')].map((t) => t.value).concat(T(document.querySelector('main')));
    for (const t of texts) { const m = String(t).match(SIZE_RE); if (m) return { size: pretty(parseSize(m[0])), from: 'found on this RO' }; }
    return { size: '', from: '' };
  }

  const css = document.createElement('style');
  css.textContent = `
    #jtl-btn { position: fixed; left: 18px; bottom: 114px; z-index: 1200; display: flex; align-items: center; gap: 4px; }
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
  wrap.innerHTML = '<span class="grip" title="Drag to move · double-click to put back">⠿</span><button class="go">🛞 Tires</button>';
  document.body.appendChild(wrap);
  wrap.querySelector('.go').onclick = openPop;
  setInterval(() => { wrap.style.display = onRO() ? '' : 'none'; if (!onRO()) { const p = document.getElementById('jtl-pop'); if (p) p.remove(); } }, 800);

  function openPop() {
    let p = document.getElementById('jtl-pop');
    if (p) { p.remove(); return; }
    const g = guessSize(), b = wrap.getBoundingClientRect();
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
        const z = parseSize($('.sz').value);
        if (!z) { $('.src').textContent = '⚠ That doesn\'t look like a tire size — try 225/65R17.'; return; }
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

  const POS_KEY = 'jtl-btn-pos';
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
