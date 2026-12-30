// Options page, "BG plan reminders" box: the settings BG LPP reads (GM_getValue 'bgplans-settings' = chrome.storage.local
// 'gm:bgplans-settings') and a one-time "Import BG plans" for plans sold before the BG Plans tab existed.
// The service rules come from bg-rules.js (copied from tekmetric-bg-lpp.user.js by build-extension.ps1).
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = 'gm:bgplans-settings';
  const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD = 'entry.1398448748';
  const FIELDS = ['milesPerMonth', 'comingDue', 'hideCalledDays', 'lapsedShow'];
  const store = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');

  // ---- settings ----
  const usable = (s, f) => s && s[f] !== '' && Number.isFinite(+s[f]) && (+s[f] > 0 || (f === 'lapsedShow' && +s[f] === 0));
  const show = (s) => FIELDS.forEach((f) => { $('bg-' + f).value = usable(s, f) ? +s[f] : BGP.DEFAULTS[f]; });
  if (store) store.get(KEY, (all) => show(all[KEY])); else show(null);
  $('bg-save').onclick = () => {
    const s = {};
    FIELDS.forEach((f) => { const n = Math.round(+$('bg-' + f).value); s[f] = n >= 0 ? n : BGP.DEFAULTS[f]; });
    if (s.milesPerMonth < 1) s.milesPerMonth = BGP.DEFAULTS.milesPerMonth;
    if (s.hideCalledDays < 1) s.hideCalledDays = BGP.DEFAULTS.hideCalledDays;
    if (store) store.set({ [KEY]: s }, () => { $('bg-msg').textContent = '✔ Saved. Open Tekmetric pages use it from the next refresh of the list.'; });
  };

  // ---- import ----
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function parseDate(s) {
    s = String(s || '').trim();
    let y, mo, d, m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
    else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/))) { [mo, d, y] = [+m[1], +m[2], +m[3]]; if (y < 100) y += 2000; }
    else return null;
    const dt = new Date(y, mo - 1, d);
    if (dt.getMonth() !== mo - 1 || dt.getDate() !== d || dt > new Date()) return null;   // 13/45 or a future date
    return dt;
  }
  // tab- or comma-separated; with commas, "48,200" stays one number (a 3-digit piece after a number joins it)
  function splitLine(line) {
    if (line.includes('\t')) return line.split('\t').map((s) => s.trim());
    const t = line.split(',').map((s) => s.trim());
    const out = [t[0], t[1]];
    let i = 2, miles = t[2] || '';
    while (/^\d{3}$/.test(t[i + 1] || '') && /^\d{1,3}$/.test(miles.split(',').pop())) { miles += ',' + t[i + 1]; i++; }
    out.push(miles);
    return out.concat(t.slice(i + 1));
  }
  let rows = [];
  $('bg-check').onclick = () => {
    const shop = document.querySelector('input[name=bg-shop]:checked').value;
    rows = $('bg-paste').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line, n) => {
      const c = splitLine(line);
      const problems = [];
      const ro = (c[0] || '').replace(/^#|^RO\s*#?/i, '').trim();
      if (!/^\d+$/.test(ro)) problems.push('RO# should be a number');
      const d = parseDate(c[1]);
      if (!d) problems.push('date (use 3/15/2026)');
      const odo = +String(c[2] || '').replace(/[^\d]/g, '');
      if (!odo) problems.push('miles');
      const partsArr = BGP.parseParts(c[3] || '');
      let rest = c.slice(4).join(' ').trim(), vin = '';
      const vm = rest.match(/\b([A-HJ-NPR-Z0-9]{17})\b\s*$/i);
      if (vm) { vin = vm[1].toUpperCase(); rest = rest.slice(0, vm.index).replace(/[,\s]+$/, ''); }
      const ymm = rest;
      if (!ymm) problems.push('vehicle');
      const year = +(ymm.match(/\b(19|20)\d\d\b/) || [0])[0];
      const pns = partsArr.map((p) => p.pn);
      const diesel = /diesel|duramax|power ?stroke|cummins|\btdi\b/i.test(ymm) || (pns.includes('112') && !pns.includes('115'));
      const found = BGP.matchServices(partsArr, { diesel, year });
      if (!found.length) problems.push('no BG service matches these part numbers');
      return { n: n + 1, line, problems, rec: {
        type: 'bgplan', src: 'import', shop, ro, date: d ? ymd(d) : '', odo, ymm, year, vin, fuel: diesel ? 'diesel' : 'gas',
        parts: partsArr.map((p) => (p.qty > 1 ? `${p.pn}x${p.qty}` : p.pn)), services: found.map((s) => s.name).join('; '),
        svcs: found.map((s) => ({ k: s.k, plan: '', next: odo + s.miles })), adv: 'import' } };
    });
    const good = rows.filter((r) => !r.problems.length);
    $('bg-preview').innerHTML = rows.length ? `<table class="pv"><tr><th>#</th><th>RO</th><th>Date</th><th>Miles</th><th>Vehicle</th><th>BG parts</th><th>Services → next due</th></tr>` +
      rows.map((r) => `<tr class="${r.problems.length ? 'bad' : ''}"><td>${r.n}</td><td>${esc(r.rec.ro)}</td><td>${esc(r.rec.date)}</td><td>${r.rec.odo ? fmt(r.rec.odo) : ''}</td>
        <td>${esc(r.rec.ymm)}${r.rec.vin ? '<br>' + esc(r.rec.vin) : ''}${r.rec.fuel === 'diesel' ? ' (diesel)' : ''}</td><td>${esc(r.rec.parts.join(' '))}</td>
        <td>${r.rec.svcs.map((s, i) => esc(r.rec.services.split('; ')[i]) + ' → ' + fmt(s.next)).join('<br>')}${r.problems.length ? `<div class="err">⚠ ${esc(r.problems.join(', '))}</div>` : ''}</td></tr>`).join('') + '</table>' : '';
    $('bg-send').disabled = !good.length;
    $('bg-send').textContent = `Send ${good.length} to BG Plans`;
    $('bg-imsg').textContent = rows.length ? `${good.length} of ${rows.length} line${rows.length === 1 ? '' : 's'} ready${good.length < rows.length ? ' — fix the orange ones or they are skipped' : ''}.` : 'Paste some lines first.';
  };
  $('bg-send').onclick = async () => {
    const good = rows.filter((r) => !r.problems.length);
    if (!good.length) return;
    $('bg-send').disabled = true;
    let ok = 0, bad = 0;
    for (let i = 0; i < good.length; i++) {
      $('bg-imsg').textContent = `Sending ${i + 1} of ${good.length}…`;
      const rec = { ...good[i].rec, ts: Date.now() };
      try {
        const r = await fetch(FORM_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(rec))}` });
        if (r.status < 400) ok++; else bad++;
      } catch { bad++; }
      await new Promise((res) => setTimeout(res, 400));
    }
    $('bg-imsg').textContent = `✔ Sent ${ok}${bad ? ` · ⚠ ${bad} didn't go through (check the internet and send those again)` : ''}. They show in the BG Plans tab in a minute.`;
    if (!bad) { $('bg-paste').value = ''; rows = []; }
  };
})();
