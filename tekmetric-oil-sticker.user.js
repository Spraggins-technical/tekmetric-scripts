// ==UserScript==
// @name         Tekmetric - Oil Sticker (send to sticker printer)
// @namespace    spraggins-auto-repair
// @version      1.1
// @description  Adds a "🖨 Oil Sticker" button to every RO. It fills in the next oil change date (+6 months) and mileage (+5,000, or +7,500 for diesels) and sends the sticker to the DYMO printer on the shop TV computer.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        GM_xmlhttpRequest
// @connect      docs.google.com
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-oil-sticker.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-oil-sticker.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE (any shop computer)
  - Open an RO. Click "🖨 Oil Sticker" (bottom-left; drag it by "⠿" to move it, double-click "⠿" to put it back).
  - Check the date and mileage (you can change them), then click "Send to sticker printer".
  - The sticker prints on the DYMO at the shop TV computer within about 10 seconds.
  - With "Add a note to Technician Concerns" ticked (default), it also adds a Technician Concern on the RO's
    Estimate (Checked & Okay): "Next oil change due" — "Next oil change due 06/2027 or at 113,524 miles,
    whichever comes first." If that concern is already on the RO it isn't added twice.
  - Mileage comes from the RO's "In" odometer. Diesel engines get +7,500; everything else +5,000.
  - How it travels: the request goes through the "Sticker Requests" Google Form (Shop TV Board sheet).
    Nobody needs to sign in to Google.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ================= SETTINGS =================
  const MONTHS      = 6;       // date on the sticker = today + this many months
  const MILES_GAS   = 5000;
  const MILES_DIESEL = 7500;
  const FORM_URL    = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD  = 'entry.1398448748';
  // ============================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const num = (t) => parseFloat(String(t || '').replace(/[^\d.]/g, '')) || 0;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const onRO = () => /\/repair-orders\/\d+/.test(location.pathname);
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function roInfo() {
    const m = document.title.match(/RO #(\d+):\s*(.*?)'s\s+((?:19|20)\d\d)\s+(.*?)\s+-\s+\w/);
    const engine = T([...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /\d\.\dL \d+Cyl/.test(e.textContent)));
    const odoBtn = [...document.querySelectorAll('main button')].find((b) => /In:/.test(T(b)));
    const odo = odoBtn ? num((T(odoBtn).match(/In:\s*([\d,]+)/) || [])[1]) : 0;
    return { ro: m ? m[1] : '', vehicle: m ? `${m[3]} ${m[4]}` : '', engine, odo, diesel: /diesel/i.test(engine) };
  }
  function nextDate() {
    const d = new Date(); d.setMonth(d.getMonth() + MONTHS);
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
  }

  // ---------- add a Technician Concern on the RO's Estimate (rating + task + finding + optional files) ----------
  // Same steps as clicking "Add Concern" under Technician Concerns by hand. Returns { ok, msg }.
  async function addTechConcern({ task, finding, rating = 'Checked & Okay', files = [], skipIfExists = true }) {
    const T2 = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/\s+/g, ' ').trim();
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (fn, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await nap(200); } return null; };
    const setVal = (el, val) => {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const tabs = [...document.querySelectorAll('[role=tab]')];
    const was = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
    const est = tabs.find((t) => T2(t).split(' ')[0] === 'Estimate');
    if (est && est !== was) est.click();
    const vi = await until(() => document.querySelector('[data-testid="vehicle-issues-tab"]'), 10000);
    if (vi && !document.querySelector('[data-testid="add-technician-concern"]')) vi.click();
    const add = await until(() => document.querySelector('[data-testid="add-technician-concern"]'), 8000);
    const back = () => { if (was && was !== est) was.click(); };
    if (!add) { back(); return { ok: false, msg: "couldn't add a Technician Concern (is the RO posted / locked?)" }; }
    if (skipIfExists) {
      let sec = add; for (let i = 0; i < 6 && sec && !/Technician Concerns/.test(T2(sec)); i++) sec = sec.parentElement;
      if (sec && T2(sec).toLowerCase().includes(task.toLowerCase())) { back(); return { ok: true, msg: 'already on the RO', existed: true }; }
    }
    add.click();
    const dlg = await until(() => { const d = [...document.querySelectorAll('[role=dialog]')].find((x) => x.querySelector('textarea[name=inspectionTask]')); return d; }, 8000);
    if (!dlg) { back(); return { ok: false, msg: "the Technician Concern box didn't open" }; }
    // rating
    const cb = dlg.querySelector('[role=combobox]');
    if (cb) {
      cb.click();
      const opt = await until(() => [...document.querySelectorAll('[role=option]')].find((o) => T2(o) === rating), 4000);
      if (opt) opt.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nap(300);
    }
    setVal(dlg.querySelector('textarea[name=inspectionTask]'), task);
    if (finding) setVal(dlg.querySelector('textarea[name=finding]'), finding);
    // media
    if (files.length) {
      const inp = dlg.querySelector('input[type=file]');
      if (inp) {
        const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        // each attached file shows as an 80x80 tile under the drop box
        await until(() => dlg.querySelectorAll('.h-20.w-20').length >= files.length, 15000);
        await nap(1500);
      }
    }
    const save = [...dlg.querySelectorAll('button')].find((b) => T2(b) === 'Save');
    await until(() => save && !save.disabled, 30000);   // waits for the upload to finish
    if (!save || save.disabled) { return { ok: false, msg: 'Save never became clickable — finish it by hand in the open box' }; }
    save.click();
    const closed = await until(() => !dlg.isConnected || !dlg.offsetParent, 30000);
    back();
    return closed ? { ok: true, msg: 'added to Technician Concerns' } : { ok: false, msg: 'the box is still open — check it and click Save' };
  }

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
    #jos-btn { position: fixed; left: 18px; bottom: 18px; z-index: 1200; display: flex; align-items: center; gap: 4px; }
    #jos-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #37474f; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }
    #jos-btn .grip { cursor: grab; padding: 8px 4px; color: #37474f; font: 700 14px sans-serif; user-select: none; touch-action: none; }
    #jos-pop { position: fixed; z-index: 1300; left: 18px; bottom: 70px; width: 300px; background: #fff; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.35);
      font: 14px Inter, Roboto, sans-serif; color: #1e2a30; padding: 14px 16px; }
    #jos-pop h3 { margin: 0 0 10px; font-size: 16px; display: flex; justify-content: space-between; }
    #jos-pop h3 button { border: 0; background: none; font-size: 18px; cursor: pointer; }
    #jos-pop label { display: block; font-size: 12px; color: #607d8b; margin-top: 8px; }
    #jos-pop input { width: 100%; box-sizing: border-box; padding: 8px; border: 1px solid #cfd8dc; border-radius: 6px; font: 700 18px Inter, Roboto, sans-serif; }
    #jos-pop .row { display: flex; gap: 10px; } #jos-pop .row > div { flex: 1; }
    #jos-pop .kind { display: flex; gap: 12px; margin-top: 8px; font-size: 13px; }
    #jos-pop .send { margin-top: 12px; width: 100%; border: 0; border-radius: 8px; padding: 10px; font-weight: 700; font-size: 15px; color: #fff; background: #1565c0; cursor: pointer; }
    #jos-pop .send:disabled { background: #90a4ae; }
    #jos-pop .msg { margin-top: 8px; font-size: 13px; min-height: 18px; }
    #jos-pop .src { font-size: 12px; color: #607d8b; }
  `;
  document.head.appendChild(css);

  const wrap = document.createElement('div');
  wrap.id = 'jos-btn';
  wrap.innerHTML = '<span class="grip" title="Drag to move · double-click to put back">⠿</span><button class="go">🖨 Oil Sticker</button>';
  document.body.appendChild(wrap);
  wrap.querySelector('.go').onclick = openPop;
  setInterval(() => { wrap.style.display = onRO() ? '' : 'none'; if (!onRO()) { const p = document.getElementById('jos-pop'); if (p) p.remove(); } }, 800);

  // drag by the ⠿ handle (remembered on this computer)
  const POS_KEY = 'jos-btn-pos';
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

  function openPop() {
    let p = document.getElementById('jos-pop');
    if (p) { p.remove(); return; }
    const v = roInfo();
    const b = wrap.getBoundingClientRect();
    p = document.createElement('div');
    p.id = 'jos-pop';
    p.style.left = Math.min(innerWidth - 320, Math.max(8, b.left)) + 'px';
    p.style.bottom = Math.max(8, innerHeight - b.top + 8) + 'px';
    p.innerHTML = `
      <h3>🖨 Oil change sticker <button title="Close">✕</button></h3>
      <div class="src">RO #${esc(v.ro)} · ${esc(v.vehicle)}${v.engine ? ' · ' + esc(v.engine) : ''}</div>
      <div class="kind"><label style="margin:0;color:#1e2a30"><input type="radio" name="jos-k" value="${MILES_GAS}" ${v.diesel ? '' : 'checked'} style="width:auto"> Gas +${fmt(MILES_GAS)}</label>
        <label style="margin:0;color:#1e2a30"><input type="radio" name="jos-k" value="${MILES_DIESEL}" ${v.diesel ? 'checked' : ''} style="width:auto"> Diesel +${fmt(MILES_DIESEL)}</label></div>
      <label>Current mileage${v.odo ? ' (from the RO)' : ' — type it in'}</label><input class="odo" value="${v.odo ? fmt(v.odo) : ''}" inputmode="numeric">
      <div class="row"><div><label>Date on sticker</label><input class="date" value="${nextDate()}"></div>
        <div><label>Mileage on sticker</label><input class="miles" value=""></div></div>
      <label style="color:#1e2a30;font-size:13px;margin-top:10px"><input type="checkbox" class="note" checked style="width:auto"> Add a note to Technician Concerns</label>
      <button class="send">Send to sticker printer</button>
      <div class="msg"></div>`;
    document.body.appendChild(p);
    const $ = (s) => p.querySelector(s);
    const calc = () => { const o = num($('.odo').value), add = +p.querySelector('input[name=jos-k]:checked').value; $('.miles').value = o ? fmt(o + add) : ''; };
    calc();
    $('.odo').oninput = calc;
    p.querySelectorAll('input[name=jos-k]').forEach((r) => { r.onchange = calc; });
    $('h3 button').onclick = () => p.remove();
    $('.send').onclick = () => {
      const date = $('.date').value.trim(), miles = $('.miles').value.trim();
      if (!/^\d{1,2}\/\d{2}$/.test(date)) { $('.msg').textContent = '⚠ Date should look like 06/27'; return; }
      if (!num(miles)) { $('.msg').textContent = '⚠ Type the mileage first'; return; }
      const payload = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ts: Date.now(), shop: shopId(), ro: v.ro, date, miles: fmt(num(miles)) };
      $('.send').disabled = true; $('.msg').textContent = 'Sending…';
      GM_xmlhttpRequest({
        method: 'POST', url: FORM_URL,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        data: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(payload))}`,
        timeout: 15000,
        onload: (r) => {
          if (r.status >= 200 && r.status < 400) {
            const sent = `✔ Sent — the sticker (${esc(date)} · ${esc(payload.miles)}) prints at the TV computer in a few seconds.`;
            $('.msg').innerHTML = sent;
            if (!$('.note').checked) { setTimeout(() => p.remove(), 6000); return; }
            $('.msg').innerHTML = sent + '<br>Adding the note to Technician Concerns…';
            const [mm, yy] = date.split('/');
            addTechConcern({ task: 'Next oil change due', finding: `Next oil change due ${mm.padStart(2, '0')}/20${yy} or at ${payload.miles} miles, whichever comes first.` })
              .then((res) => { $('.msg').innerHTML = sent + `<br>${res.ok ? '✔' : '⚠'} Technician Concern: ${esc(res.msg)}.`; if (res.ok) setTimeout(() => p.remove(), 6000); })
              .catch((e) => { $('.msg').innerHTML = sent + `<br>⚠ Couldn't add the Technician Concern: ${esc(e.message)}`; });
          }
          else { $('.msg').textContent = `⚠ Didn't go through (error ${r.status}). Try again.`; $('.send').disabled = false; }
        },
        onerror: () => { $('.msg').textContent = '⚠ No connection to Google — try again.'; $('.send').disabled = false; },
        ontimeout: () => { $('.msg').textContent = '⚠ Timed out — try again.'; $('.send').disabled = false; },
      });
    };
  }
})();
