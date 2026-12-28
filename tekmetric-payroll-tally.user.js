// ==UserScript==
// @name         Tekmetric - Payroll Hours Tally
// @namespace    spraggins-auto-repair
// @version      1.3
// @description  Adds a "Payroll Tally" button to the Technician Hours report: total vs. billed (client-paid) hours per tech, $0 hours, labor $, weekly bonus and shop lunch goal — with Print, Copy for Excel and CSV.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-payroll-tally.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-payroll-tally.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW IT WORKS
  - Open Reports > Technician Hours and pick the pay period with the date picker (This week, Last week, Custom...).
  - Click "Payroll Tally" (bottom-right). It opens each tech's detailed report in the background and adds up:
      Total hrs   = all hours credited to the tech (Tekmetric's "Billed Time" column)
      Billed hrs  = hours on jobs where the client was charged labor ($ > 0)
      $0 hrs      = hours on jobs with $0 labor (diag, N/C, warranty...), by category
  - Weeks run Sunday-Saturday (same as Tekmetric's "This week"). Bonus = 40+ billed hrs in a week,
    shop lunch = 160+ billed hrs in a week. Hours are counted by RO completed date, like Tekmetric's report.
  - Nothing in Tekmetric is changed. It only reads the reports you can already open.
*/

(function () {
  'use strict';
  if (window.top !== window) return; // don't run inside the hidden report frames

  // ================= SETTINGS =================
  const TECH_BONUS_HRS = 40;   // billed hrs per tech per week for the bonus
  const SHOP_LUNCH_HRS = 160;  // shop billed hrs per week for Monday lunch
  // ============================================

  const isSummary = () => /\/reports\/employee\/tech-hours\/?$/.test(location.pathname);
  const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const num = (t) => parseFloat((t || '').replace(/[^\d.-]/g, '')) || 0;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const h2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
  const money = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rangeOf = (doc) => [...doc.querySelectorAll('main button')].map(txt).find((t) => /\w{3} \d{1,2}, \d{4}\s*-/.test(t)) || '';

  // ---------- styles ----------
  const css = document.createElement('style');
  css.textContent = `
    #jpt-btn { position: fixed; right: 18px; bottom: 18px; z-index: 9999; padding: 12px 18px; border: 0; border-radius: 10px;
      background: #1e2a30; color: #fff; font: 700 15px Inter, Roboto, sans-serif; box-shadow: 0 4px 12px rgba(0,0,0,.25); cursor: pointer; }
    #jpt-btn:hover { background: #2f80ed; }
    #jpt { position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,.45); display: flex; align-items: flex-start; justify-content: center;
      padding: 30px; overflow: auto; font-family: Inter, Roboto, sans-serif; color: #1e2a30; }
    #jpt .box { background: #fff; border-radius: 12px; padding: 24px 28px; width: min(1200px, 100%); box-shadow: 0 10px 30px rgba(0,0,0,.3); }
    #jpt h2 { margin: 0 0 4px; font-size: 24px; } #jpt .sub { color: #5b6b73; margin-bottom: 16px; font-size: 15px; }
    #jpt .bar { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
    #jpt .bar button { padding: 8px 14px; border: 0; border-radius: 6px; background: #1e2a30; color: #fff; font-weight: 600; cursor: pointer; }
    #jpt .bar button.light { background: #e3e9ec; color: #1e2a30; }
    #jpt table { width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px; }
    #jpt th, #jpt td { border: 1px solid #d5dde1; padding: 6px 8px; text-align: right; vertical-align: top; }
    #jpt th { background: #f1f4f6; font-weight: 700; }
    #jpt td:first-child, #jpt th:first-child { text-align: left; }
    #jpt tr.tot td { font-weight: 800; background: #f7f9fa; }
    #jpt .yes { color: #1e8449; font-weight: 800; } #jpt .no { color: #8696a0; }
    #jpt .zc { font-size: 12px; color: #5b6b73; }
    #jpt .warn { background: #fff4e5; border: 1px solid #f5c06b; padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; font-size: 14px; }
    #jpt .prog { font-size: 15px; color: #37474f; margin: 10px 0; }
    #jpt details { margin: 6px 0 10px; font-size: 13px; } #jpt summary { cursor: pointer; font-weight: 700; }
    #jpt details table { font-size: 12px; }
    #jpt h3 { margin: 18px 0 8px; font-size: 17px; }
    @media print {
      body > *:not(#jpt) { display: none !important; }
      #jpt { position: static; background: none; padding: 0; overflow: visible; }
      #jpt .box { box-shadow: none; width: 100%; padding: 0; }
      #jpt .bar, #jpt-btn { display: none !important; }
      #jpt details { display: block; } #jpt details > summary { list-style: none; }
      #jpt details:not([open]) > *:not(summary) { display: block; }
    }
  `;
  document.head.appendChild(css);

  // ---------- button on the Technician Hours report ----------
  const btn = document.createElement('button');
  btn.id = 'jpt-btn';
  btn.textContent = '🧾 Payroll Tally';
  btn.onclick = () => run();
  document.body.appendChild(btn);
  const showBtn = () => { btn.style.display = isSummary() ? '' : 'none'; };
  showBtn();
  new MutationObserver(showBtn).observe(document.querySelector('title') || document.head, { childList: true, subtree: true, characterData: true });
  setInterval(showBtn, 1500);

  // ---------- read the summary table on this page ----------
  function readSummary() {
    const table = document.querySelector('main table');
    if (!table || !table.querySelector('tr')) return null;
    const head = [...table.querySelector('tr').children].map((c) => txt(c).toLowerCase());
    const col = (n) => head.findIndex((h) => h.startsWith(n));
    const iJobs = col('jobs'), iTotal = col('billed'), iSales = col('labor sales');
    const techs = [...table.querySelectorAll('tr')].slice(1)
      .map((r) => ({ cells: [...r.children].map(txt), a: r.querySelector('a') }))
      .filter((r) => r.cells.length > 1 && r.cells[0] && !/^(TOTAL|Unassigned)$/i.test(r.cells[0]))   // a 1-cell row = "We couldn't find any data" (no hours yet this week)
      .map((r) => ({ name: r.cells[0], jobs: num(r.cells[iJobs]), total: num(r.cells[iTotal]),
                     sales: iSales >= 0 ? num(r.cells[iSales]) : 0, href: r.a ? withDates(r.a.href) : null }));
    return { range: rangeOf(document), techs };
  }
  // The date range you pick lives in this page's address (?start=…&end=…); pass it on to each tech's report
  function withDates(href) {
    const here = new URLSearchParams(location.search);
    if (!here.get('start') || !here.get('end')) return href;
    const u = new URL(href, location.origin);
    u.searchParams.set('start', here.get('start'));
    u.searchParams.set('end', here.get('end'));
    return u.toString();
  }

  // ---------- read one tech's detailed report (all pages) in a hidden frame ----------
  function readDetail(href, wantJobs, wantRange) {
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1400px;height:900px;visibility:hidden';
      f.src = href;
      document.body.appendChild(f);
      const done = (r) => { f.remove(); resolve(r); };
      (async () => {
        const t0 = Date.now();
        const jobs = []; let range = '', lastFirst = '', shownJobs = -1, wrongSince = 0;
        while (Date.now() - t0 < 90000) {
          await sleep(600);
          let d; try { d = f.contentDocument; } catch { continue; }
          const rows = d ? [...d.querySelectorAll('main table tr')] : [];
          if (rows.length < 2) continue;
          const head = [...rows[0].children].map(txt);
          const iDate = head.findIndex((h) => /completed/i.test(h)), iTitle = head.indexOf('Job Title'),
                iH = head.indexOf('Billed Time'), iS = head.indexOf('Labor Sales'), iRO = head.indexOf('RO #'),
                iCV = head.findIndex((h) => /customer/i.test(h)), iC = head.indexOf('Category');
          if (iH < 0 || iS < 0) continue;
          const r0 = rangeOf(d);
          if (wantRange && r0 && r0 !== wantRange) {                   // report opened with different dates
            wrongSince = wrongSince || Date.now();
            if (Date.now() - wrongSince > 8000) return done({ jobs: [], range: r0, wrongRange: true });
            continue;
          }
          wrongSince = 0;
          shownJobs = num((txt(rows[1]).match(/(\d+)\s*jobs?/) || [])[1]);
          if (shownJobs !== wantJobs) continue;                       // report not loaded yet
          const page = rows.slice(2).map((r) => [...r.children].map(txt)).filter((c) => c.length > iS);
          if (!page.length && wantJobs) continue;
          const first = JSON.stringify(page[0] || []);
          if (first === lastFirst) continue;                           // still showing the previous page
          lastFirst = first;
          range = rangeOf(d);
          page.forEach((c) => jobs.push({
            date: (c[iDate] || '').slice(0, 10), title: c[iTitle] || '', hrs: num(c[iH]), sales: num(c[iS]),
            ro: c[iRO] || '', cust: c[iCV] || '', cat: (c[iC] || '').split(' - ')[0] || 'Other',
          }));
          if (jobs.length >= wantJobs) return done({ jobs, range });
          const next = [...d.querySelectorAll('main button')].find((b) => txt(b) === 'Next');
          if (!next || next.disabled) return done({ jobs, range });
          next.click();                                                 // next page of jobs
        }
        done(jobs.length ? { jobs, range, timedOut: true } : null);
      })();
    });
  }

  // Sunday that starts the week of a MM/DD/YYYY date
  function weekOf(mmddyyyy) {
    const m = mmddyyyy.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) return 'unknown';
    const d = new Date(+m[3], +m[1] - 1, +m[2]);
    d.setDate(d.getDate() - d.getDay());
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  }
  const weekLabel = (w) => {
    if (w === 'unknown') return 'Unknown week';
    const [mo, da, yr] = w.split('/').map(Number);
    const s = new Date(yr, mo - 1, da), e = new Date(yr, mo - 1, da + 6);
    const f = (x) => x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `Week of ${f(s)} – ${f(e)}`;
  };

  // ---------- run the tally ----------
  let result = null;
  async function run() {
    const sum = readSummary();
    const ui = openUI();
    if (!sum || !sum.range) { ui.body.innerHTML = '<div class="warn">Wait for the Technician Hours report to finish loading, then click Payroll Tally again.</div>'; return; }
    const techs = sum.techs.filter((t) => t.href && t.jobs > 0);
    ui.title.textContent = 'Payroll Hours Tally';
    ui.sub.textContent = sum.range;
    ui.body.innerHTML = `<div class="prog">Tallying ${techs.length} techs… 0 done</div>`;
    const PS = 'tek-report-page-size';
    const oldPS = localStorage.getItem(PS);
    try { localStorage.setItem(PS, '100'); } catch {}
    const out = []; const warns = [];
    let n = 0;
    const queue = techs.slice();
    const worker = async () => {
      while (queue.length) {
        const t = queue.shift();
        const r = await readDetail(t.href, t.jobs, sum.range);
        n++;
        const p = ui.body.querySelector('.prog'); if (p) p.textContent = `Tallying ${techs.length} techs… ${n} done`;
        if (!r) { warns.push(`${t.name}: couldn’t load the detailed report — try again.`); continue; }
        if (r.wrongRange) { warns.push(`${t.name}: the detailed report opened for ${r.range} instead of ${sum.range}, so this tech was skipped. Pick the dates again and click Run again.`); continue; }
        if (r.range && r.range !== sum.range) warns.push(`${t.name}: detailed report showed ${r.range}, not ${sum.range}. Re-pick the date range and run again.`);
        if (r.timedOut || r.jobs.length !== t.jobs) warns.push(`${t.name}: read ${r.jobs.length} of ${t.jobs} jobs — totals for this tech may be short.`);
        out.push({ ...t, jobs: r.jobs });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    try { if (oldPS === null) localStorage.removeItem(PS); else localStorage.setItem(PS, oldPS); } catch {}

    // totals
    const weeks = new Set();
    out.forEach((t) => {
      t.billed = 0; t.zero = 0; t.zcat = {}; t.byWeek = {}; t.totalRead = 0; t.salesRead = 0;
      t.jobs.forEach((j) => {
        const w = weekOf(j.date); weeks.add(w);
        t.byWeek[w] = t.byWeek[w] || { billed: 0, total: 0 };
        t.byWeek[w].total += j.hrs; t.totalRead += j.hrs; t.salesRead += j.sales;
        if (j.sales > 0) { t.billed += j.hrs; t.byWeek[w].billed += j.hrs; }
        else if (j.hrs > 0) { t.zero += j.hrs; t.zcat[j.cat] = (t.zcat[j.cat] || 0) + j.hrs; }
      });
      if (Math.abs(t.totalRead - t.total) > 0.05) warns.push(`${t.name}: jobs add up to ${h2(t.totalRead)} hrs but the report total is ${h2(t.total)} hrs.`);
    });
    out.sort((a, b) => a.name.localeCompare(b.name));
    const wk = [...weeks].filter((w) => w !== 'unknown').sort((a, b) => new Date(a) - new Date(b));
    if (weeks.has('unknown')) wk.push('unknown');
    result = { range: sum.range, techs: out, weeks: wk, warns };
    render();
  }

  // ---------- show results ----------
  function render() {
    const { range, techs, weeks, warns } = result;
    const ui = openUI();
    ui.title.textContent = 'Payroll Hours Tally';
    ui.sub.textContent = `${range} · Tallied ${new Date().toLocaleString()}`;
    const tot = techs.reduce((a, t) => ({ jobs: a.jobs + t.jobs.length, total: a.total + t.total, billed: a.billed + t.billed, zero: a.zero + t.zero, sales: a.sales + t.sales }),
      { jobs: 0, total: 0, billed: 0, zero: 0, sales: 0 });
    const zc = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ${h2(v)}`).join(', ');
    let html = warns.length ? `<div class="warn">⚠ ${warns.map(esc).join('<br>⚠ ')}</div>` : '';
    html += `<h3>Summary</h3><table><tr><th>Tech</th><th>Jobs</th><th>Total hrs</th><th>Billed hrs</th><th>$0 hrs</th><th>Labor $</th></tr>`;
    techs.forEach((t) => {
      html += `<tr><td>${esc(t.name)}</td><td>${t.jobs.length}</td><td>${h2(t.total)}</td><td><b>${h2(t.billed)}</b></td>
        <td>${h2(t.zero)}${t.zero ? `<div class="zc">${zc(t.zcat)}</div>` : ''}</td><td>${money(t.sales)}</td></tr>`;
    });
    html += `<tr class="tot"><td>Shop total</td><td>${tot.jobs}</td><td>${h2(tot.total)}</td><td>${h2(tot.billed)}</td><td>${h2(tot.zero)}</td><td>${money(tot.sales)}</td></tr></table>`;

    // a week that starts before or ends after the chosen dates only has some of its days
    const [rs, re] = range.split(/\s+-\s+/).map((x) => new Date(x));
    const partial = (w) => {
      if (w === 'unknown' || isNaN(rs) || isNaN(re)) return '';
      const [mo, da, yr] = w.split('/').map(Number);
      const ws = new Date(yr, mo - 1, da), we = new Date(yr, mo - 1, da + 6);
      if (ws >= rs && we <= re) return '';
      const f = (x) => x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return ` <span style="color:#b26a00;font-size:14px">(partial week — only ${f(ws < rs ? rs : ws)}–${f(we > re ? re : we)} is in the dates you picked; bonus/lunch may not be final)</span>`;
    };
    weeks.forEach((w) => {
      const shopB = techs.reduce((a, t) => a + (t.byWeek[w] ? t.byWeek[w].billed : 0), 0);
      const shopT = techs.reduce((a, t) => a + (t.byWeek[w] ? t.byWeek[w].total : 0), 0);
      html += `<h3>${weekLabel(w)}${partial(w)}</h3><table><tr><th>Tech</th><th>Total hrs</th><th>Billed hrs</th><th>Bonus (${TECH_BONUS_HRS}+ billed)</th></tr>`;
      techs.forEach((t) => {
        const b = t.byWeek[w] || { billed: 0, total: 0 };
        html += `<tr><td>${esc(t.name)}</td><td>${h2(b.total)}</td><td><b>${h2(b.billed)}</b></td>
          <td>${b.billed >= TECH_BONUS_HRS ? '<span class="yes">✔ YES</span>' : `<span class="no">No — ${h2(TECH_BONUS_HRS - b.billed)} short</span>`}</td></tr>`;
      });
      html += `<tr class="tot"><td>Shop</td><td>${h2(shopT)}</td><td>${h2(shopB)}</td>
        <td>${shopB >= SHOP_LUNCH_HRS ? `<span class="yes">✔ Lunch earned (${SHOP_LUNCH_HRS}+)</span>` : `<span class="no">Lunch: ${h2(SHOP_LUNCH_HRS - shopB)} short</span>`}</td></tr></table>`;
    });

    html += `<h3>Job detail (to double-check)</h3>`;
    techs.forEach((t) => {
      html += `<details><summary>${esc(t.name)} — ${t.jobs.length} jobs</summary><table>
        <tr><th>Completed</th><th>RO #</th><th>Job</th><th>Category</th><th>Hrs</th><th>Labor $</th><th>Counts as</th></tr>
        ${t.jobs.map((j) => `<tr><td>${esc(j.date)}</td><td>${esc(j.ro)}</td><td style="text-align:left">${esc(j.title.slice(0, 80))}</td><td style="text-align:left">${esc(j.cat)}</td>
          <td>${h2(j.hrs)}</td><td>${money(j.sales)}</td><td>${j.sales > 0 ? 'Billed' : '$0'}</td></tr>`).join('')}</table></details>`;
    });
    ui.body.innerHTML = html;
  }

  // ---------- export ----------
  function rowsForExport() {
    const { range, techs, weeks } = result;
    const rows = [['Payroll Hours Tally', range], [], ['Tech', 'Jobs', 'Total hrs', 'Billed hrs', '$0 hrs', 'Labor $']];
    techs.forEach((t) => rows.push([t.name, t.jobs.length, h2(t.total), h2(t.billed), h2(t.zero), t.sales.toFixed(2)]));
    weeks.forEach((w) => {
      rows.push([], [weekLabel(w)], ['Tech', 'Total hrs', 'Billed hrs', `Bonus (${TECH_BONUS_HRS}+)`]);
      let sb = 0, st = 0;
      techs.forEach((t) => { const b = t.byWeek[w] || { billed: 0, total: 0 }; sb += b.billed; st += b.total;
        rows.push([t.name, h2(b.total), h2(b.billed), b.billed >= TECH_BONUS_HRS ? 'YES' : 'no']); });
      rows.push(['Shop', h2(st), h2(sb), sb >= SHOP_LUNCH_HRS ? 'Lunch earned' : 'no']);
    });
    rows.push([], ['Job detail'], ['Tech', 'Completed', 'RO #', 'Job', 'Category', 'Hrs', 'Labor $', 'Counts as']);
    techs.forEach((t) => t.jobs.forEach((j) => rows.push([t.name, j.date, j.ro, j.title, j.cat, h2(j.hrs), j.sales.toFixed(2), j.sales > 0 ? 'Billed' : '$0'])));
    return rows;
  }
  function copyExcel(b) {
    const tsv = rowsForExport().map((r) => r.map((c) => String(c).replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
    navigator.clipboard.writeText(tsv).then(() => { b.textContent = '✔ Copied — paste into Excel'; setTimeout(() => (b.textContent = 'Copy for Excel'), 2500); });
  }
  function downloadCSV() {
    const csv = rowsForExport().map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `Payroll hours ${result.range.replace(/[^\w -]/g, '').replace(/\s+/g, ' ')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // ---------- popup ----------
  function openUI() {
    let w = document.getElementById('jpt');
    if (!w) {
      w = document.createElement('div');
      w.id = 'jpt';
      w.innerHTML = `<div class="box"><h2></h2><div class="sub"></div>
        <div class="bar"><button class="p">Print</button><button class="c">Copy for Excel</button><button class="d">Download CSV</button>
        <button class="light r">Run again</button><button class="light x">Close</button></div><div class="body"></div></div>`;
      w.querySelector('.p').onclick = () => { if (result) { w.querySelectorAll('details').forEach((d) => (d.open = true)); window.print(); } };
      w.querySelector('.c').onclick = (e) => result && copyExcel(e.target);
      w.querySelector('.d').onclick = () => result && downloadCSV();
      w.querySelector('.r').onclick = () => run();
      w.querySelector('.x').onclick = () => w.remove();
      w.addEventListener('click', (e) => { if (e.target === w) w.remove(); });
      document.body.appendChild(w);
    }
    return { title: w.querySelector('h2'), sub: w.querySelector('.sub'), body: w.querySelector('.body') };
  }
})();
