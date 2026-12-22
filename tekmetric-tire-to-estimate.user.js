// ==UserScript==
// @name         Tekmetric - Tire to Estimate (U.S. AutoForce + NTW)
// @namespace    spraggins-auto-repair
// @version      1.0
// @description  On U.S. AutoForce and NTW, a "➕ Add to Tekmetric" button on each tire. Back on the RO it fills a Tires line in the job you have open (brand, model, part #, size, load/speed, UTQG, warranty, qty, cost). Fill only: the advisor clicks SAVE.
// @match        https://shop.tekmetric.com/admin/shop/*
// @match        https://shop.usautoforce.com/*
// @match        https://order.ntw.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-to-estimate.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-to-estimate.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  1. On the RO click "🛞 Tires" and pick U.S. AutoForce / NTW (needs the Tire Lookup script or the Toolkit's "Tires").
     This script remembers which RO you came from.
  2. On the tire site, click "➕ Add to Tekmetric" under the tire you want, check the qty (4 unless you change it), click "Send".
     Nothing is ordered or put in the cart.
  3. Go back to the RO's Estimate tab. Open the job for the tires (pencil). The tire goes into an empty Tires line
     (ADD PART → Add part manually → type: Tires), or into a new Tires line if the job's name has "tire" in it,
     or click "Put it in this job" in the ⠿ Tools box. Until then it waits (the ⠿ Tools box shows "🛞 Tire waiting").
  4. Check the line and click SAVE yourself. The parts matrix sets the price. Labor, fees and FET are left to you.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS = ['10130', '12649'];   // Longview (SAR1) + Tyler (SAR2)
  const DEFAULT_QTY = 4;
  const RO_KEY = 'tte-ro';             // the RO the 🛞 Tires button was last used on
  const PEND_KEY = 'tte-pending';      // the tire waiting to go into that RO
  const MAX_AGE = 3 * 24 * 3600e3;     // a waiting tire is dropped after 3 days
  // ======================================

  const T = (e) => (e ? (e.innerText || e.textContent || '') : '').replace(/[ \t]+/g, ' ').trim();
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const money = (s) => { const m = String(s || '').replace(/,/g, '').match(/\$?\s*(\d+(?:\.\d+)?)/); return m ? +m[1] : 0; };

  // 225/65R17, P215/55ZR17, LT285/75R18, 265/70R17LT, 35X12.50R20LT
  function splitSize(s) {
    s = String(s || '').toUpperCase().replace(/\s+/g, '');
    let m = s.match(/(\d{2})X(\d{1,2}(?:\.\d{1,2})?)(Z?R|-|B|D)?(\d{2}(?:\.5)?)/);
    if (m) return { w: m[1] + 'X', a: String(+m[2]), d: m[4], cons: m[3] === '-' || m[3] === 'B' ? 'B' : m[3] === 'D' ? 'D' : 'R', kind: /^ST/.test(s) ? 'ST' : 'LT' };
    m = s.match(/(P|LT|ST|T)?(\d{3})\/(\d{2})(Z?R|-|B|D)?(\d{2}(?:\.5)?)(LT)?/);
    if (m) return { w: m[2], a: m[3], d: m[5], cons: m[4] === '-' || m[4] === 'B' ? 'B' : m[4] === 'D' ? 'D' : 'R', kind: m[1] === 'LT' || m[6] ? 'LT' : m[1] === 'ST' ? 'ST' : 'P' };
    return null;
  }
  // UTQG "620BA" / "420 A A" / "500AAA" -> treadwear, traction, temperature
  function utqg(s) {
    const m = String(s || '').toUpperCase().replace(/\s+/g, '').match(/^(\d{2,4})(AA|A|B|C)(A|B|C)$/);
    return m ? { tw: m[1], tr: m[2], te: m[3] } : null;
  }
  const RANGE = ['LL', 'SL', 'XL', 'B', 'C', 'D', 'E', 'F'];
  const loadRange = (s) => { s = String(s || '').toUpperCase().trim(); if (RANGE.includes(s)) return s; const ply = { 4: 'B', 6: 'C', 8: 'D', 10: 'E', 12: 'F' }[parseInt(s, 10)]; return ply || ''; };

  // =====================================================================================
  //  TIRE SITES
  // =====================================================================================
  if (/usautoforce\.com$|ntw\.com$/.test(location.hostname)) {
    const site = /usautoforce/.test(location.hostname) ? 'U.S. AutoForce' : 'NTW';
    const css = document.createElement('style');
    css.textContent = `
      .tte-add { display: block; width: 100%; margin-top: 6px; border: 0; border-radius: 6px; padding: 7px 8px; background: #2e7d32; color: #fff;
        font: 700 13px Arial, sans-serif; cursor: pointer; }
      .tte-add:hover { background: #1b5e20; }
      #tte-pop { position: fixed; z-index: 2147483000; left: 50%; top: 80px; transform: translateX(-50%); width: 400px; background: #fff; border-radius: 12px;
        box-shadow: 0 10px 40px rgba(0,0,0,.4); font: 14px/1.4 Arial, sans-serif; color: #1e2a30; }
      #tte-pop .hd { background: #2e7d32; color: #fff; padding: 9px 14px; border-radius: 12px 12px 0 0; font-weight: 700; display: flex; justify-content: space-between; }
      #tte-pop .hd button { border: 0; background: none; color: #fff; font-size: 18px; cursor: pointer; }
      #tte-pop .bd { padding: 12px 14px; }
      #tte-pop table { width: 100%; border-collapse: collapse; font-size: 13px; } #tte-pop td { padding: 2px 4px; vertical-align: top; } #tte-pop td:first-child { color: #607d8b; width: 110px; }
      #tte-pop input { width: 60px; padding: 5px; font: 700 16px Arial; border: 1px solid #b0bec5; border-radius: 6px; }
      #tte-pop .ro { margin: 10px 0 8px; padding: 6px 8px; background: #e8f5e9; border-radius: 6px; } #tte-pop .ro.warn { background: #fff3e0; color: #8a4b00; }
      #tte-pop .go { width: 100%; border: 0; border-radius: 8px; padding: 10px; background: #2e7d32; color: #fff; font: 700 15px Arial; cursor: pointer; }
      #tte-pop .go:disabled { background: #9e9e9e; } #tte-pop .msg { margin-top: 8px; font-weight: 700; }`;
    document.head.appendChild(css);

    // ---------- read one tire ----------
    function readUsaf(box, p) {
      const g = (s) => box.querySelector('#' + p + '_' + s) || document.getElementById(p + '_' + s);
      const specs = T(g('SpecsBlock'));
      const f = (re) => (specs.match(re) || [])[1] || '';
      const size = T(g('SizeBlock')) || f(/Size:\s*(\S+)/);
      const qb = g('txtQuantity');
      return {
        site, brand: (g('BrandBlock') && (g('BrandBlock').querySelector('img') || {}).alt) || '',
        model: T(g('NameBlock')), size, category: T(g('TypeBlock')),
        partNumber: T(g('PartNumBlock')).replace(/^Part\s*#:?\s*/i, ''),
        cost: money(T(g('Cost'))), fet: money(T(g('FET'))),
        qty: (qb && +qb.value) || DEFAULT_QTY,
        load: f(/Load(?: Rating)?:\s*([\d/]+)/i), speed: f(/Speed(?: Rating)?:\s*([A-Z]{1,2})\b/i),
        range: loadRange(f(/Ply(?: Rating)?:\s*(\w+)/i)), utqg: f(/UTQG:\s*(\w+)/i),
        warranty: f(/(?:Mileage )?Warranty:\s*([\d,]+)/i).replace(/,/g, ''), sidewall: f(/Sidewall(?: Color)?:\s*(\w+)/i), runFlat: '',
      };
    }
    function ntwBrands() {
      return [...new Set([...document.querySelectorAll('select option')].map((o) => o.text.replace(/\s*\(\d+\)\s*$/, '').trim()).filter((t) => t && t.length < 30 && !/select|all|any/i.test(t)))]
        .sort((a, b) => b.length - a.length);
    }
    function readNtw(row) {
      const text = T(row), lines = text.split('\n').map((s) => s.trim()).filter(Boolean);
      const name = T(row.querySelector('strong.bs-tooltip')) || lines[1] || '';
      const brand = ntwBrands().find((b) => name.toUpperCase().startsWith(b.toUpperCase() + ' ')) || name.split(' ')[0];
      const sizeLine = lines.find((l) => splitSize(l) && /\d{2,3}[/X]\d/i.test(l)) || '';
      // size line: "225/65R17 102H" or "LT285/75R18 129/126Q E" (load index / speed / load range); "SD:" further down can say 0Q
      const sl = sizeLine.match(/^\S+\s+(\d{2,3}(?:\/\d{2,3})?)([A-Z]{1,2})\b\s*(SL|XL|[B-F])?/) || [];
      const sd0 = text.match(/SD:\s*(\d{2,3}(?:\/\d{2,3})?)\s*([A-Z]{1,2})\b/) || [];
      const sd = sl[1] ? sl : sd0;
      const qb = row.querySelector('input[placeholder="Qty"]') || row.querySelector('input[type=text]');
      return {
        site, brand, model: name.slice(brand.length).trim(), size: sizeLine.split(/\s+/)[0], category: '',
        partNumber: lines.find((l) => /^[A-Z0-9]{2,6}-[A-Z0-9-]+$/i.test(l)) || '',
        cost: money((text.match(/Cost\s*\$\s*[\d,.]+/) || [])[0]), fet: money((text.match(/FET\s*\$\s*[\d,.]+/) || [])[0]),
        qty: (qb && +qb.value) || DEFAULT_QTY,
        load: sd[1] || '', speed: sd[2] || '',
        range: loadRange(sl[3] || (text.match(/\b(?:LR|Load Range|Ply):\s*(\w+)/i) || [])[1]),
        utqg: (text.match(/UTQG:\s*([0-9]+\s*[A-C]{1,2}\s*[A-C])/) || [])[1] || '',
        warranty: ((text.match(/Wty:\s*([\d,]+)/) || [])[1] || '').replace(/,/g, ''),
        sidewall: (text.match(/SW:\s*(\w+)/) || [])[1] || '', runFlat: (text.match(/RF:\s*(Yes|No)/i) || [])[1] || '',
      };
    }

    // ---------- the pop-up ----------
    function openPop(t) {
      const old = document.getElementById('tte-pop'); if (old) old.remove();
      const ro = GM_getValue(RO_KEY, null);
      const fresh = ro && Date.now() - ro.ts < 12 * 3600e3;
      const p = document.createElement('div');
      p.id = 'tte-pop';
      const row = (k, v) => (v ? `<tr><td>${k}</td><td>${esc(v)}</td></tr>` : '');
      p.innerHTML = `<div class="hd">➕ Add to Tekmetric <button title="Close">✕</button></div><div class="bd">
        <table>${row('Tire', t.brand + ' ' + t.model)}${row('Size', t.size)}${row('Part #', t.partNumber)}
        ${row('Our cost', '$' + t.cost.toFixed(2) + ' ea.')}${row('FET', t.fet ? '$' + t.fet.toFixed(2) + ' ea. (not filled — add it yourself)' : '$0.00')}
        ${row('Load / speed', [t.load, t.speed].filter(Boolean).join(' '))}${row('Load range', t.range)}${row('UTQG', t.utqg)}${row('Warranty', t.warranty && Number(t.warranty).toLocaleString() + ' mi')}
        <tr><td>Qty</td><td><input class="q" type="number" min="1" max="20" value="${t.qty}"></td></tr></table>
        <div class="ro ${ro ? (fresh ? '' : 'warn') : 'warn'}">${ro ? `Goes to <b>${esc(ro.label)}</b>${fresh ? '' : ' (from ' + new Date(ro.ts).toLocaleString() + ' — make sure that is the right RO)'}`
          : 'No RO yet. It will go into the next RO where you open a job. (Next time start from the 🛞 Tires button on the RO.)'}</div>
        <button class="go">Send to Tekmetric</button><div class="msg"></div></div>`;
      document.body.appendChild(p);
      p.querySelector('.hd button').onclick = () => p.remove();
      p.querySelector('.go').onclick = () => {
        const qty = Math.max(1, Math.min(20, parseInt(p.querySelector('.q').value, 10) || DEFAULT_QTY));
        GM_setValue(PEND_KEY, { tire: { ...t, qty }, ro: ro || null, ts: Date.now(), id: Math.random().toString(36).slice(2) });
        p.querySelector('.go').disabled = true;
        p.querySelector('.msg').innerHTML = '✔ Sent. Go back to the Tekmetric tab and open the tire job (pencil) on the Estimate tab.';
      };
    }

    // ---------- buttons on every tire ----------
    function mkBtn(read) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tte-add'; b.textContent = '➕ Add to Tekmetric';
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); try { openPop(read()); } catch (err) { b.textContent = "⚠ Couldn't read this tire"; console.error('[Tire to Estimate]', err); } }, true);
      return b;
    }
    function scan() {
      if (site === 'U.S. AutoForce') {
        document.querySelectorAll('[id$="_PurchaseBlock"]').forEach((pb) => {
          if (pb.querySelector('.tte-add')) return;
          const p = pb.id.replace(/_PurchaseBlock$/, '');
          const box = pb.closest('.product') || pb.closest('[id^="productDetails_"]') || document;
          pb.appendChild(mkBtn(() => readUsaf(box, p)));
        });
      } else {
        document.querySelectorAll('.itemrow').forEach((row) => {
          if (row.querySelector('.tte-add') || !row.querySelector('strong.bs-tooltip') || !/Cost\s*\$/.test(T(row))) return;   // tire rows only
          const spot = row.querySelector('.srp-action-buttons') || row;
          spot.appendChild(mkBtn(() => readNtw(row)));
        });
      }
    }
    setInterval(scan, 1500); scan();
    return;
  }

  // =====================================================================================
  //  TEKMETRIC
  // =====================================================================================
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const roId = () => (location.pathname.match(/\/repair-orders\/(\d+)/) || [])[1] || '';
  const onRO = () => SHOPS.includes(shopId()) && !!roId();
  const roLabel = () => { const m = document.title.match(/RO\s*#?(\d+):\s*(.*?)(?:\s+-\s+\w[\w-]*)?$/); if (!m) return 'RO ' + roId(); const veh = (m[2].match(/'s\s+(.*)$/) || [])[1] || ''; return `RO #${m[1]}${veh ? ' · ' + veh : ''}`; };

  // 1) remember the RO when the 🛞 Tires pop-up opens a tire site
  document.addEventListener('click', (e) => {
    if (!onRO() || !e.target.closest || !e.target.closest('#jtl-pop .b button')) return;
    GM_setValue(RO_KEY, { shop: shopId(), id: roId(), label: roLabel(), ts: Date.now() });
  }, true);

  // 2) fill a Tires line
  const setInput = (el, v) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch {} await nap(150); } return null; };
  const listItems = () => [...document.querySelectorAll('.MuiListItemButton-root, [role=option]')].filter((e) => e.getBoundingClientRect().width > 0);
  const shown = (sel) => [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().width > 0);   // menus stay in the page hidden, so only the visible copy counts
  const escKey = (el) => (el || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));

  async function pickFromList(input, val) {     // the brand / tire type / load range boxes: type, then click the match in the list
    input.focus(); input.click();
    setInput(input, val);
    const hit = await until(() => listItems().find((e) => T(e).toUpperCase() === String(val).toUpperCase()), 1500);
    if (hit) { hit.click(); await nap(250); } else escKey(input);
    input.blur();
  }
  async function pickGrid(row, kind, val) {     // W / A.R / D buttons open a grid of sizes
    const btn = row.querySelector(`[data-testid="grid-dropdown-${kind}-button"]`);
    if (!btn || !val) return false;
    btn.click();
    const pop = await until(() => [...document.querySelectorAll('.MuiPopover-root:not(.MuiModal-hidden)')].pop(), 2000);
    const b = pop && [...pop.querySelectorAll('button')].find((x) => T(x) === String(val));
    if (b) b.click(); else escKey(pop);
    await nap(300);
    return T(btn) === String(val);
  }
  const rowOf = (brandInput) => { const n = brandInput.dataset.testid.split('-').pop(); let r = brandInput; while (r && !r.querySelector(`[data-testid="part-remove-${n}"]`)) r = r.parentElement; return { r, n }; };
  const editors = () => [...document.querySelectorAll('[data-testid="add-part"]')].map((b) => { let e = b; while (e && !e.querySelector('[data-testid="textarea-name"]')) e = e.parentElement; return e; }).filter(Boolean);
  const emptyTireRow = (ed) => [...ed.querySelectorAll('[data-testid^="tire-brand-"]')].find((i) => !i.value && !((rowOf(i).r || ed).querySelector('[data-testid^="tire-model-"]') || {}).value);

  async function addTireRow(ed) {
    const before = ed.querySelectorAll('[data-testid^="part-type-picker"]').length;
    ed.querySelector('[data-testid="add-part"]').click();
    const man = await until(() => shown('[data-testid="add-part-manually"]'), 3000);
    if (!man) return null;
    man.click();
    await until(() => ed.querySelectorAll('[data-testid^="part-type-picker"]').length > before, 3000);
    [...ed.querySelectorAll('[data-testid^="part-type-picker"]')].pop().click();
    const opt = await until(() => shown('[data-testid="option-tire"]'), 3000);
    if (!opt) return null;
    opt.click();
    return until(() => emptyTireRow(ed), 3000);
  }

  async function fillRow(brandInput, t) {
    const { r, n } = rowOf(brandInput);
    if (!r) throw new Error("couldn't find the tire line");
    const q = (id) => r.querySelector(`[data-testid="${id}"]`);
    const missed = [];
    const z = splitSize(t.size) || {};
    const u = utqg(t.utqg) || {};
    await pickFromList(brandInput, t.brand);
    if (q(`tire-model-${n}`)) setInput(q(`tire-model-${n}`), t.model);
    if (t.partNumber && q('text-field-partNumber')) setInput(q('text-field-partNumber'), t.partNumber);
    if (z.kind && q('autocomplete-tireType')) await pickFromList(q('autocomplete-tireType'), z.kind);
    for (const [kind, v, name] of [['width', z.w, 'width'], ['ratio', z.a, 'aspect'], ['diameter', z.d, 'rim']]) if (!(await pickGrid(r, kind, v))) missed.push(name);
    if (z.cons && q('text-field-constructionType')) setInput(q('text-field-constructionType'), z.cons);
    if (t.load && q('text-field-loadIndex')) setInput(q('text-field-loadIndex'), t.load);
    if (t.speed && q('text-field-speedRating')) setInput(q('text-field-speedRating'), t.speed);
    const qty = q('number-field-quantity'); if (qty) setInput(qty, t.qty);
    const cost = q(`part-cost-${n}`); if (cost) { setInput(cost, t.cost.toFixed(2)); cost.dispatchEvent(new Event('blur', { bubbles: true })); }
    // "See More" boxes
    const more = [...r.querySelectorAll('button')].find((b) => /^See More$/i.test(T(b)));
    if (more) { more.click(); await until(() => q('text-field-mileageWarranty'), 2000); }
    if (t.warranty && q('text-field-mileageWarranty')) setInput(q('text-field-mileageWarranty'), t.warranty);
    if (t.range && q('autocomplete-loadRange')) await pickFromList(q('autocomplete-loadRange'), t.range);
    if (t.category && q('text-field-tireCategory')) setInput(q('text-field-tireCategory'), t.category);
    if (t.sidewall && q('text-field-sideWallStyle')) setInput(q('text-field-sideWallStyle'), t.sidewall);
    if (u.tw && q('text-field-treadwear')) { setInput(q('text-field-treadwear'), u.tw); setInput(q('text-field-traction'), u.tr); setInput(q('text-field-temperature'), u.te); }
    if (t.runFlat && q('select-runFlat')) setInput(q('select-runFlat'), /yes/i.test(t.runFlat) ? 'true' : 'false');
    return missed;
  }

  // 3) the "🛞 Tire waiting" card in the ⠿ Tools box
  const css = document.createElement('style');
  css.textContent = `
    #tte-card { display: flex; flex-direction: column; gap: 4px; max-width: 230px; padding: 6px 8px; border-radius: 10px; background: #e8f5e9; border: 2px solid #2e7d32;
      font: 12px/1.3 Inter, Roboto, sans-serif; color: #1b5e20; white-space: normal; }
    #tte-card b { font-size: 13px; } #tte-card .t { white-space: normal; }
    #tte-card .row { display: flex; gap: 4px; } #tte-card button { border: 0; border-radius: 6px; padding: 5px 8px; font: 700 12px Inter, Roboto, sans-serif; cursor: pointer; }
    #tte-card .put { flex: 1; background: #2e7d32; color: #fff; } #tte-card .drop { background: #cfd8dc; color: #37474f; }
    #sar-dock .sar-items #tte-card button { width: auto; }`;
  document.head.appendChild(css);
  const card = document.createElement('div');
  card.id = 'tte-card';
  card.style.display = 'none';
  sarDock(card, 3);
  let busy = false, note = '', noteUntil = 0, lastId = '';

  const pending = () => { const p = GM_getValue(PEND_KEY, null); if (p && Date.now() - p.ts > MAX_AGE) { GM_deleteValue(PEND_KEY); return null; } return p; };
  const forThisRO = (p) => p && onRO() && (!p.ro || (p.ro.id === roId() && p.ro.shop === shopId()));

  async function put(p, ed, row) {
    if (busy) return;
    busy = true;
    try {
      row = row || emptyTireRow(ed) || (await addTireRow(ed));
      if (!row) throw new Error("couldn't add a Tires line — use ADD PART → Add part manually → Tires, then click again");
      const missed = await fillRow(row, p.tire);
      if (pending() && pending().id === p.id) GM_deleteValue(PEND_KEY);
      note = `✔ ${p.tire.brand} ${p.tire.model} filled in.${missed.length ? ' Check the ' + missed.join(' / ') + ' box.' : ''}${p.tire.fet ? ` FET $${p.tire.fet.toFixed(2)} ea. not filled.` : ''} Check it, then click SAVE.`;
      noteUntil = Date.now() + 20000;
    } catch (e) {
      note = '⚠ ' + e.message; noteUntil = Date.now() + 15000;
    } finally { busy = false; draw(); }
  }

  function draw() {
    const p = pending();
    const showNote = Date.now() < noteUntil;
    if (!onRO() || (!forThisRO(p) && !showNote)) { card.style.display = 'none'; return; }
    card.style.display = '';
    const eds = editors();
    const sig = [p && p.id, eds.length, showNote && note].join('|');
    if (sig === card.dataset.sig) return;
    card.dataset.sig = sig;
    if (!forThisRO(p)) { card.innerHTML = `<span class="t">${esc(note)}</span>`; return; }
    const t = p.tire;
    card.innerHTML = `<b>🛞 Tire waiting</b><span class="t">${esc(t.qty)} × ${esc(t.brand)} ${esc(t.model)} ${esc(t.size)} — $${t.cost.toFixed(2)} ea. (${esc(t.site)})</span>
      <span class="t">${eds.length ? 'Click "Put it in this job", or add an empty Tires line.' : 'Open the tire job on the Estimate tab (pencil) — it fills in there.'}</span>
      ${showNote ? `<span class="t">${esc(note)}</span>` : ''}
      <div class="row">${eds.length ? '<button class="put">Put it in this job</button>' : ''}<button class="drop" title="Throw this tire away">✕</button></div>`;
    const pb = card.querySelector('.put'); if (pb) pb.onclick = () => put(p, editors()[0]);
    card.querySelector('.drop').onclick = () => { GM_deleteValue(PEND_KEY); card.dataset.sig = ''; draw(); };
  }

  // 4) watch: fill by itself when an empty Tires line is open, or the open job's name says "tire"
  setInterval(() => {
    draw();
    const p = pending();
    if (busy || !forThisRO(p)) return;
    for (const ed of editors()) {
      const row = emptyTireRow(ed);
      const title = (ed.querySelector('[data-testid="textarea-name"]') || {}).value || '';
      if (row || (/tire/i.test(title) && lastId !== p.id)) { lastId = p.id; put(p, ed, row); return; }
    }
  }, 1000);
  if (typeof GM_addValueChangeListener === 'function') GM_addValueChangeListener(PEND_KEY, () => { card.dataset.sig = ''; draw(); });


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
