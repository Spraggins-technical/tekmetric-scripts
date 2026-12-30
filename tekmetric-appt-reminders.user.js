// ==UserScript==
// @name         Tekmetric - Appointment Reminders (advisor texts tomorrow's clients)
// @namespace    spraggins-auto-repair
// @version      1.7
// @description  Every weekday afternoon (2:00 PM by default) a banner reminds the advisors to text tomorrow's clients. "Send reminders" opens tomorrow on the Appointments calendar, lists who to text, and "Text" opens Tekmetric's own texting box with the reminder typed in — the advisor presses Send. A shared lock in the Shop TV Board sheet keeps two advisors from working the list at the same time or texting anyone twice.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @connect      docs.google.com
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-appt-reminders.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-appt-reminders.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW TO USE
  - From 2:00 PM on weekdays (Options page: time, days, wording) every Tekmetric tab shows a banner at the top:
      "Tomorrow's appointment reminders haven't been sent. [Send reminders]"
    The "📨 Reminders" button in the "⠿ Tools" box opens the same list any time.
  - Click "Send reminders". This tab opens tomorrow on the Appointments calendar (Friday: Monday, see Options)
    and lists each appointment: time, client first name, vehicle, and to send / sent by … / skipped (why).
  - "Text" opens Tekmetric's texting box for that client with the reminder typed in. Read it, press Tekmetric's Send.
    The line turns "sent" when the message shows up in the thread. If it doesn't, click "Mark sent".
    NOTHING is ever sent by this script.
  - Only one advisor can work the list. The first one to click "Send reminders" gets it, everybody else sees
    "Christian already started these". If that advisor stops for 15 minutes, anyone can "Take over" and finish the rest.
  - Skipped: arrived, canceled and no-show appointments, and clients with no phone number that has texting on.
  - Which number: the one the client was last texted at (from the thread), else the only number with texting on.
    Two or more numbers and no texts yet: the line shows a "Text …1234" button for each, the advisor picks.
  - The Shop TV Board sheet ("Reminders" tab) only gets appointment ID numbers, the shop, the date, the advisor's first
    name and the time. Client names and phone numbers never leave Tekmetric.
*/

(function () {
  'use strict';
  if (window.top !== window) return;

  // ============== SETTINGS ==============
  const SHOPS       = ['10130', '12649'];          // Longview (SAR1) + Tyler (SAR2)
  const CITY        = { 10130: 'Longview', 12649: 'Tyler' };
  const SHEET_ID    = '1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g';   // "Shop TV Board"
  const REM_TAB     = 'Reminders';                 // formula tab: the claim/sent/done rows out of "Sticker Requests"
  const FORM_URL    = 'https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse';
  const FORM_FIELD  = 'entry.1398448748';
  const EXPIRE_MS   = 15 * 60000;                  // a claim with no activity for this long can be taken over
  const TZ          = 'America/Chicago';           // both shops
  // Options page (chrome.storage 'gm:reminders-settings'); in Tampermonkey these defaults apply.
  const DEFAULTS = {
    time: '14:00',              // banner shows from this time
    days: [1, 2, 3, 4, 5],      // Mon–Fri (0 = Sunday)
    friSat: false,              // on Friday also include Saturday (off: we're closed Saturdays, owner 12/30)
    friMon: true,               // on Friday include Monday
    message: 'Hi {first}, this is Spraggins Auto Repair in {city}. Reminder: your {vehicle} is scheduled with us {day} at {time}. Reply here if you need to reschedule. See you then!',
  };
  // ======================================

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shopId = () => (location.pathname.match(/\/shop\/(\d+)/) || [])[1] || '';
  const inShop = () => SHOPS.includes(shopId());
  const onAppts = () => /\/admin\/shop\/\d+\/appointments/.test(location.pathname);
  const gm = (o) => new Promise((res) => GM_xmlhttpRequest({ timeout: 15000, ...o, onload: res, onerror: () => res(null), ontimeout: () => res(null) }));
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromYmd = (s) => { const m = String(s).match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const clock = (ms) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(new Date(ms)).replace(/\s?([AP]M)/, ' $1');
  const clockShort = (ms) => clock(ms).replace(/ [AP]M$/, '');
  const shortDay = (s) => { const d = fromYmd(s); return `${DOW[d.getDay()].slice(0, 3)} ${d.getMonth() + 1}/${d.getDate()}`; };
  const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const nameCase = (s) => { s = String(s || '').trim(); return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])\S/g, (c) => c.toUpperCase()) : s; };

  function settings() {
    let s = null;
    try { if (typeof GM_getValue === 'function') s = GM_getValue('reminders-settings', null); } catch {}
    const o = { ...DEFAULTS };
    if (s && /^\d{1,2}:\d\d$/.test(s.time || '')) o.time = s.time;
    if (s && Array.isArray(s.days)) o.days = s.days.map(Number).filter((n) => n >= 0 && n <= 6);
    if (s && typeof s.friSat === 'boolean') o.friSat = s.friSat;
    if (s && typeof s.friMon === 'boolean') o.friMon = s.friMon;
    if (s && typeof s.message === 'string' && s.message.trim()) o.message = s.message.trim();
    return o;
  }

  // ---- which days does today's batch cover? ----
  // forDate (the batch's name in the sheet) = the next day after today, skipping Sunday. Same on every PC.
  // days = the appointment days on the list: Mon–Thu = tomorrow; Friday = Monday (+ Saturday if ticked in Options); Saturday = Monday.
  function batchFor(now, set) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let next = addDays(today, 1);
    if (next.getDay() === 0) next = addDays(next, 1);
    let days = [next];
    if (today.getDay() === 5) {
      days = [];
      if (set.friSat) days.push(addDays(today, 1));
      if (set.friMon || !set.friSat) days.push(addDays(today, 3));
    }
    let tag = ''; try { tag = TEST ? localStorage.getItem('sar-rem-testrun') || '' : ''; } catch {}
    return { forDate: ymd(next) + (tag ? '#' + tag : ''), days: days.map(ymd) };
  }
  const batchLabel = (b) => {
    const t = ymd(addDays(new Date(), 1));
    if (b.days.length === 1 && b.days[0] === t) return 'Tomorrow';
    return b.days.map((d) => DOW[fromYmd(d).getDay()]).join(' & ');
  };
  function reminderDue(now, set) {
    if (!set.days.includes(now.getDay())) return false;
    const [h, m] = set.time.split(':').map(Number);
    return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
  }

  // Test mode (localStorage 'sar-rem-test' = '1' on a test PC): rows get test:true and only test rows are read,
  // so a test never shows up as "claimed" or "sent" on the shop's real PCs.
  const TEST = (() => { try { return localStorage.getItem('sar-rem-test') === '1'; } catch { return false; } })();

  // ---- this computer (Chrome profile) ----
  // A random id, so two windows signed in as the same person still count as two senders.
  const PC = (() => {
    let id = '';
    try { id = (TEST && sessionStorage.getItem('sar-rem-pc')) || localStorage.getItem('sar-rem-pc') || ''; } catch {}
    if (!id) { id = Math.random().toString(36).slice(2, 10); try { localStorage.setItem('sar-rem-pc', id); } catch {} }
    return id;
  })();
  let me = null;
  async function whoAmI() {
    if (me) return me;
    try { const r = await fetch('/api/profile', { credentials: 'include' }); const p = r.ok ? await r.json() : null; me = (p && (p.firstName || p.fullName)) || ''; } catch { me = ''; }
    return me;
  }

  // ================= THE SHARED LOCK (Reminders tab of the Shop TV Board sheet) =================
  // Rows (through the Google Form, no client names or phone numbers):
  //   {type:'claim', shop, forDate, days, advisor, pc, time}   "I'm sending these"
  //   {type:'sent',  shop, forDate, appointmentId, advisor, pc, time}
  //   {type:'done',  shop, forDate, advisor, pc, time, sent, total}
  // The tab lists them in the order Google got them, so the first claim for a shop + date wins, even in the same second.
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
  // Form timestamp "12/30/2026 14:05:03" (the sheet's own clock) → ms
  function formTime(s) {
    const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d\d):(\d\d)/);
    return m ? new Date(+m[3], +m[1] - 1, +m[2], +m[4], +m[5], +m[6]).getTime() : 0;
  }
  const LOCAL = 'sar-rem-local';     // rows this computer sent that the sheet may not show yet
  const localRows = () => { try { return JSON.parse(localStorage.getItem(LOCAL) || '[]'); } catch { return []; } };
  let sheetCache = null, sheetAt = 0;
  async function readSheet(fresh) {
    if (!fresh && sheetCache && Date.now() - sheetAt < 45000) return sheetCache;
    const r = await gm({ method: 'GET', url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(REM_TAB)}&headers=1&_=${Date.now()}` });
    const ok = !!(r && r.status === 200 && !/^\s*</.test(r.responseText || ''));
    const rows = [];
    if (ok) {
      parseCSV(r.responseText).slice(1).forEach((c) => {
        try { const x = JSON.parse(c[1] || ''); if (x && /^(claim|sent|done)$/.test(x.type) && !!x.test === TEST) { x.fts = +x.time || formTime(c[0]) || 0; rows.push(x); } } catch {}
      });
    } else if (sheetCache) return sheetCache;
    rows.ok = ok;
    sheetCache = rows; sheetAt = Date.now();
    return rows;
  }
  async function post(rec) {
    if (TEST) rec.test = true;
    try { const a = localRows().filter((x) => Date.now() - x.time < 2 * 86400000); a.push(rec); localStorage.setItem(LOCAL, JSON.stringify(a.slice(-300))); } catch {}
    sheetCache = null;
    const r = await gm({ method: 'POST', url: FORM_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: `${FORM_FIELD}=${encodeURIComponent(JSON.stringify(rec))}` });
    return !!(r && r.status < 400);
  }
  const sameRow = (a, b) => a.type === b.type && a.pc === b.pc && +a.time === +b.time;

  // Who owns the batch, what's been sent. Claims only count once the sheet shows them (so every PC agrees);
  // this computer's own "sent" rows count right away.
  function batchState(rows, shop, forDate, now) {
    const mine = rows.filter((x) => String(x.shop) === String(shop) && x.forDate === forDate);
    localRows().filter((x) => !!x.test === TEST && String(x.shop) === String(shop) && x.forDate === forDate && x.type === 'sent' && !mine.some((y) => sameRow(x, y)))
      .forEach((x) => mine.push({ ...x, fts: +x.time, local: true }));
    let owner = null, last = 0, done = null, started = 0;
    const sent = {};
    mine.forEach((r) => {
      if (r.type === 'claim') {
        if (!owner) { owner = r; last = r.fts; started = r.fts; }
        else if (r.pc === owner.pc) last = Math.max(last, r.fts);
        else if (r.fts - last > EXPIRE_MS && !done) { owner = r; last = r.fts; started = r.fts; }   // took over a stopped batch
        else if (r.takeover && r.advisor && r.advisor === owner.advisor && !done) { owner = r; last = r.fts; }   // same advisor, other computer
      } else if (r.type === 'sent') {
        const id = String(r.appointmentId);
        if (!sent[id]) sent[id] = r;
        if (owner && r.pc === owner.pc) last = Math.max(last, r.fts);
      // "done, 0 of 0" counts only when an advisor clicked "Nothing to send" (how:'nothing'). Versions up to 1.3 couldn't read
      // the calendar and posted 0-of-0 by themselves (12/30), so those rows are ignored.
      } else if (r.type === 'done' && owner && r.pc === owner.pc && (+r.total > 0 || r.how === 'nothing')) done = r;
    });
    const status = done ? 'done' : !owner ? 'none' : now - last > EXPIRE_MS ? 'stale' : 'active';
    return { status, owner, last, started, sent, done, sentCount: Object.keys(sent).length, ok: rows.ok !== false };
  }
  const iOwn = (st) => !!(st.owner && st.owner.pc === PC && st.status === 'active');
  // the claim is in this advisor's own name but from another computer/browser (or this browser lost its id)
  const mineElsewhere = (st) => !!(st.owner && st.owner.pc !== PC && me && st.owner.advisor === me && st.status === 'active');

  // ================= READ THE APPOINTMENTS ON THE CALENDAR (display only) =================
  // Each calendar box (.rbc-event) carries Tekmetric's own appointment record (React props): id, startTime, status,
  // customer {firstName, phone[] {number, textable}}, vehicle {year, make, model}. Boxes with no client = blocked time.
  // Those props live in the PAGE's JavaScript. The Chrome extension and Tampermonkey run this script walled off from it
  // (they see the page, not its JavaScript objects), so a tiny reader is put into the page itself (a <script> tag;
  // Tekmetric has no CSP). It tags each box with data-sar-appt="<id>" and hands back only what the list needs, as text.
  function PAGE_READER(key) {
    const out = [];
    document.querySelectorAll('.rbc-event').forEach((el) => {
      const k = Object.keys(el).find((x) => x.startsWith('__reactFiber'));
      let f = k && el[k], ev = null;
      for (let i = 0; f && i < 15; i++, f = f.return) { const p = f.memoizedProps; if (p && p.event && p.event.id) { ev = p.event; break; } }
      if (!ev) return;
      el.setAttribute('data-sar-appt', String(ev.id));
      const c = ev.customer, v = ev.vehicle || {};
      out.push({ id: String(ev.id), startTime: ev.startTime, status: ev.status, title: ev.title,
        customer: c ? { firstName: c.firstName, contactFirstName: c.contactFirstName, phone: (c.phone || []).map((p) => ({ number: p.number, textable: p.textable })) } : null,
        vehicle: { year: v.year, make: v.make, model: v.model } });
    });
    document.dispatchEvent(new CustomEvent(key, { detail: JSON.stringify(out) }));
  }
  function pageRecords() {
    return new Promise((res) => {
      const key = 'sar-rem-read-' + Math.random().toString(36).slice(2);
      const t = setTimeout(() => res(null), 3000);
      document.addEventListener(key, (e) => { clearTimeout(t); try { res(JSON.parse(e.detail || '[]')); } catch { res(null); } }, { once: true });
      // Chrome extension: its page-reader.js runs inside the page and runs the reader for us (a <script> tag added
      // from the extension doesn't run, 12/30). Tampermonkey: a <script> tag.
      if (document.documentElement.hasAttribute('data-sar-page-run')) {
        document.dispatchEvent(new CustomEvent('sar-page-run', { detail: JSON.stringify({ key, code: PAGE_READER.toString() }) }));
        return;
      }
      const s = document.createElement('script');
      s.textContent = `(${PAGE_READER.toString()})(${JSON.stringify(key)});`;
      (document.head || document.documentElement).appendChild(s);
      s.remove();
    });
  }
  const dayUrl = (shop, day) => `/admin/shop/${shop}/appointments?view=day&dayViewResource=DEFAULT&date=${day}`;
  const pageDate = () => (new URLSearchParams(location.search).get('date') || '').slice(0, 10);
  const calLabelOk = (day) => {
    const d = fromYmd(day);
    const want = `${DOW[d.getDay()]} ${d.toLocaleString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2, '0')}`.toLowerCase();
    return [...document.querySelectorAll('button')].some((b) => (b.textContent || '').trim().toLowerCase() === want);
  };
  async function readDay(day) {
    for (let i = 0; i < 60 && !calLabelOk(day); i++) await sleep(250);
    if (!calLabelOk(day)) return null;
    // wait for the boxes to load and settle: at least 3 s, then the same count twice in a row. The calendar can take
    // over 10 s to draw its boxes, so an empty-looking day waits up to 25 s before it counts as empty.
    let n = -1;
    for (let i = 0; i < 36; i++) {
      await sleep(700);
      const c = document.querySelectorAll('.rbc-event').length;
      if (c === n && i >= 4 && (c > 0 || i >= 35)) break;
      n = c;
    }
    const recs = await pageRecords();
    // boxes on screen but no records read = the reader didn't work: say so instead of "no appointments"
    if (!recs || (!recs.length && document.querySelectorAll('.rbc-event').length)) return null;
    const seen = new Set(), out = [];
    recs.forEach((e) => {
      if (!e || seen.has(e.id)) return;
      seen.add(e.id);
      const start = new Date(e.startTime);
      if (isNaN(start) || ymd(start) !== day || !e.customer) return;       // other days / blocked time
      const c = e.customer, v = e.vehicle || {};
      const st = String(e.status || '').toUpperCase();
      // the numbers with texting on (last 4 digits). Which one gets the text is decided when the box opens (openText):
      // the number we last texted, else the only one, else the advisor picks. "Primary" isn't trusted (owner 12/30).
      const ok = (c.phone || []).filter((p) => p && p.textable && String(p.number || '').replace(/\D/g, '').length >= 10);
      const nums = [...new Set(ok.map((p) => String(p.number).replace(/\D/g, '').slice(-4)))];
      const textable = nums.length > 0;
      let skip = '';
      if (st === 'ARRIVED') skip = 'arrived';
      else if (/CANCEL/.test(st)) skip = 'canceled';
      else if (st === 'NO_SHOW') skip = 'no-show';
      else if (!textable) skip = 'no number with texting on';
      out.push({ id: String(e.id), day, start: start.getTime(), first: nameCase(c.firstName || c.contactFirstName || ''),
        vehicle: [v.year, v.make, v.model].filter(Boolean).join(' ') || (String(e.title || '').match(/'s\s+(.+)$/) || ['', ''])[1].trim(), skip, nums });
    });
    return out.sort((a, b) => a.start - b.start);
  }

  // ================= THE RUN (survives the page loads between days, this tab only) =================
  // sessionStorage 'sar-rem-run' = {shop, forDate, days, appts:{day:[…]}, pending}. Client first names stay in this tab.
  const RUN = 'sar-rem-run';
  const getRun = () => { try { return JSON.parse(sessionStorage.getItem(RUN) || 'null'); } catch { return null; } };
  const setRun = (r) => { try { if (r) sessionStorage.setItem(RUN, JSON.stringify(r)); else sessionStorage.removeItem(RUN); } catch {} };

  function message(a, set, run) {
    const t = ymd(addDays(new Date(), 1));
    const day = a.day === t ? 'tomorrow' : DOW[fromYmd(a.day).getDay()];
    return set.message.replace(/\{first\}/g, a.first || 'there').replace(/\{city\}/g, CITY[run.shop] || '')
      .replace(/\{vehicle\}/g, a.vehicle || 'vehicle').replace(/\{day\}/g, day).replace(/\{time\}/g, clock(a.start));
  }

  // "Send reminders" / "Take over" clicked
  async function startRun(takeover) {
    const shop = shopId(), set = settings(), b = batchFor(new Date(), set);
    await whoAmI();
    const rows = await readSheet(true);
    const st = batchState(rows, shop, b.forDate, Date.now());
    if (st.status === 'active' && st.owner.pc !== PC && !(takeover && mineElsewhere(st))) { flash(`${st.owner.advisor || 'Another advisor'} already started these (${clock(st.started)}).`); refreshBanner(true); return; }
    if (st.status === 'stale' && !takeover && st.owner.pc !== PC) { refreshBanner(true); return; }
    if (st.status === 'done' && !takeover) { flash(`Reminders were already sent by ${st.done.advisor || 'another advisor'} at ${clock(st.done.fts)}.`); refreshBanner(true); return; }
    const advisor = await whoAmI();
    const claim = { type: 'claim', shop, forDate: b.forDate, days: b.days, advisor, pc: PC, time: Date.now() };
    if (takeover) claim.takeover = true;
    const okPost = await post(claim);
    if (!okPost) { flash('⚠ Couldn\'t reach Google. Check the internet and try again.'); return; }
    setRun({ shop, forDate: b.forDate, days: b.days, claimTime: claim.time, appts: {}, pending: null });
    continueRun();
  }

  // read each day on the calendar (one page load per day), then show the list
  async function continueRun() {
    const run = getRun();
    if (!run || run.shop !== shopId()) return;
    const todo = run.days.find((d) => !run.appts[d]);
    if (todo) {
      if (!onAppts() || pageDate() !== todo) { location.assign(dayUrl(run.shop, todo)); return; }
      showPanel(`Reading ${shortDay(todo)} on the calendar…`);
      const list = await readDay(todo);
      if (!list) { showPanel(`⚠ Couldn't read the appointments for ${shortDay(todo)} on the calendar. <button class="retry">Try again</button>`); return; }
      const r2 = getRun(); if (!r2) return;
      r2.appts[todo] = list; setRun(r2);
      return continueRun();
    }
    if (run.pending && run.pending.text) {
      const a = allAppts(run).find((x) => x.id === run.pending.text);
      if (a && onAppts() && pageDate() === a.day) { const to = run.pending.to; run.pending = null; setRun(run); drawPanel(); openText(a, to); return; }
      if (a && (!onAppts() || pageDate() !== a.day)) { location.assign(dayUrl(run.shop, a.day)); return; }
      run.pending = null; setRun(run);
    }
    drawPanel();
  }
  const allAppts = (run) => run.days.flatMap((d) => run.appts[d] || []);

  // ================= THE LIST PANEL =================
  let panelState = null;   // {st, confirmed, watching:{id}, marked:Set}
  function panelEl() {
    let p = document.getElementById('sar-rem-pan');
    if (!p) {
      p = document.createElement('div');
      p.id = 'sar-rem-pan';
      p.innerHTML = '<div class="hd"><span class="tt">📨 Appointment reminders</span><span><button class="mn" title="Make smaller">–</button><button class="cl" title="Close (the list stays claimed for 15 minutes)">✕</button></span></div><div class="bd"></div>';
      document.body.appendChild(p);
      p.querySelector('.cl').onclick = () => { setRun(null); p.remove(); panelState = null; refreshBanner(true); };
      p.querySelector('.mn').onclick = () => p.classList.toggle('min');
    }
    return p;
  }
  function showPanel(html) {
    const p = panelEl();
    p.querySelector('.bd').innerHTML = `<div class="msg">${html}</div>`;
    const rt = p.querySelector('.retry'); if (rt) rt.onclick = () => { const r = getRun(); if (r) { r.appts = {}; setRun(r); } continueRun(); };
  }

  // Wait for this computer's claim to show in the sheet; until then every Text button stays off.
  async function confirmClaim(run) {
    for (let i = 0; i < 25; i++) {
      const rows = await readSheet(true);
      const st = batchState(rows, run.shop, run.forDate, Date.now());
      const seen = rows.some((x) => x.type === 'claim' && x.pc === PC && x.forDate === run.forDate && String(x.shop) === String(run.shop));
      if (seen || st.status === 'done') return st;
      await sleep(i < 10 ? 2000 : 4000);
    }
    return null;
  }

  let drawing = false;
  async function drawPanel(fresh) {
    const run = getRun();
    if (!run) return;
    if (drawing) return;
    drawing = true;
    try {
      const p = panelEl();
      if (!panelState || panelState.forDate !== run.forDate) panelState = { forDate: run.forDate, st: null, confirmed: false, watching: null, marked: new Set(), choose: new Set() };
      if (!panelState.confirmed) {
        p.querySelector('.bd').innerHTML = '<div class="msg">Checking with the Shop TV Board sheet that nobody else started these… (Text buttons are off until then)</div>';
        const st = await confirmClaim(run);
        if (!st) { showPanel('⚠ Couldn\'t confirm with the Google sheet. <button class="retry2">Try again</button>'); const b = p.querySelector('.retry2'); if (b) b.onclick = () => drawPanel(true); return; }
        panelState.confirmed = true; panelState.st = st;
      } else {
        panelState.st = batchState(await readSheet(fresh), run.shop, run.forDate, Date.now());
      }
      render();
    } finally { drawing = false; }
  }

  function render() {
    const run = getRun(), p = document.getElementById('sar-rem-pan');
    if (!run || !p || !panelState || !panelState.st) return;
    const st = panelState.st, own = iOwn(st), set = settings();
    const list = allAppts(run);
    const toSend = list.filter((a) => !a.skip);
    const nSent = toSend.filter((a) => st.sent[a.id]).length;
    let head = '';
    if (st.status === 'done') head = `<div class="st ok">✔ Reminders sent by ${esc(st.done.advisor || '?')} at ${clock(st.done.fts)} (${st.done.sent} of ${st.done.total}). Read only.</div>`;
    else if (own) head = `<div class="st me">You're sending these · ${nSent} of ${toSend.length} sent</div>`;
    else if (mineElsewhere(st)) head = `<div class="st lock">You started these at ${clock(st.started)} on another computer or browser. <button class="tk">Continue here</button></div>`;
    else if (st.owner && st.status === 'active') head = `<div class="st lock">🔒 ${esc(st.owner.advisor || 'Another advisor')} already started these (${clock(st.started)}). Read only.</div>`;
    else if (st.owner) head = `<div class="st lock">${esc(st.owner.advisor || 'Another advisor')} stopped at ${clock(st.last)} (${nSent} of ${toSend.length} sent). <button class="tk">Take over</button></div>`;
    const lines = run.days.map((d) => {
      const day = (run.appts[d] || []);
      return `<div class="dy">${esc(shortDay(d))}${day.length ? '' : ' — no appointments'}</div>` + day.map((a) => {
        const s = st.sent[a.id];
        const stat = s ? `<span class="sn">✔ sent by ${esc(s.advisor || '?')} ${clockShort(s.fts)}</span>` : a.skip ? `<span class="sk">skipped — ${esc(a.skip)}</span>` : '<span class="ts">to send</span>';
        const can = own && !s && !a.skip;
        const watching = panelState.watching && panelState.watching.id === a.id;
        return `<div class="ln${s ? ' done' : ''}${a.skip ? ' skip' : ''}" data-id="${esc(a.id)}">
          <span class="tm">${clock(a.start)}</span><span class="nm">${esc(a.first || '?')}</span><span class="vh">${esc(a.vehicle)}${a.skip ? '' : `<span class="to">${a.used ? 'to …' + esc(a.used) : (a.nums || []).length > 1 ? (a.nums.length) + ' numbers' : (a.nums || []).length ? 'to …' + esc(a.nums[0]) : ''}</span>`}</span>${stat}
          <span class="bt">${can && panelState.choose.has(a.id) ? a.nums.map((n) => `<button class="tx" data-to="${esc(n)}">Text …${esc(n)}</button>`).join('') : can ? `<button class="tx">${watching ? 'Text again' : 'Text'}</button>` : ''}${can && (watching || panelState.marked.has(a.id)) ? '<button class="mk">Mark sent</button>' : ''}</span></div>`;
      }).join('');
    }).join('');
    const left = toSend.filter((a) => !st.sent[a.id]).length;
    p.querySelector('.bd').innerHTML = head + lines +
      (own ? `<div class="ft">${left ? `<button class="fin">I'm finished (${left} not sent)</button>` : ''}${!list.length ? '<button class="rd">Read the calendar again</button>' : ''}${!toSend.length ? '<button class="fin">Nothing to send</button>' : ''}<span class="note">Nothing is sent by this list: press Send in Tekmetric's texting box. Message wording: extension Options.</span></div>` : '');
    p.querySelectorAll('.ln').forEach((ln) => {
      const a = list.find((x) => x.id === ln.dataset.id);
      const mk = ln.querySelector('.mk');
      ln.querySelectorAll('.tx').forEach((tx) => { tx.onclick = () => textClicked(a, tx.dataset.to || a.used || ''); });
      if (mk) mk.onclick = () => markSent(a, 'button');
    });
    const tk = p.querySelector('.tk'); if (tk) tk.onclick = () => { panelState = null; startRun(true); };
    const fin = p.querySelector('.fin'); if (fin) fin.onclick = () => finish(true);
    const rd = p.querySelector('.rd'); if (rd) rd.onclick = () => { const r = getRun(); if (r) { r.appts = {}; setRun(r); } panelState = null; continueRun(); };
    // all sent → done by itself. An EMPTY list never finishes by itself (a calendar that hadn't loaded would otherwise
    // mark the day done on every PC): the advisor clicks "Nothing to send".
    if (own && list.length && toSend.length && !left && st.status !== 'done' && !panelState.doneSent) finish(false);
  }

  let finishing = false;
  async function finish(early) {
    const run = getRun(); if (!run || finishing) return;
    const st = panelState && panelState.st; if (!st || !iOwn(st)) return;
    const toSend = allAppts(run).filter((a) => !a.skip);
    const sent = toSend.filter((a) => st.sent[a.id]).length;
    if (early && !confirm(toSend.length ? `Finish with ${toSend.length - sent} not sent? Nobody will be reminded about those.`
      : 'No appointments to text were found. Mark these reminders as done for everyone?')) return;
    finishing = true; panelState.doneSent = true;
    const rec = { type: 'done', shop: run.shop, forDate: run.forDate, advisor: await whoAmI(), pc: PC, time: Date.now(), sent, total: toSend.length };
    if (!toSend.length) rec.how = 'nothing';
    await post(rec);
    finishing = false;
    await drawPanel(true);
    refreshBanner(true);
  }

  // ================= TEXT: open Tekmetric's texting box with the reminder typed in =================
  async function textClicked(a, to) {
    const run = getRun(); if (!run) return;
    // check the lock again right before anything is typed
    panelState.st = batchState(await readSheet(true), run.shop, run.forDate, Date.now());
    if (!iOwn(panelState.st) || panelState.st.sent[a.id]) { render(); flash(panelState.st.sent[a.id] ? 'Already sent.' : 'This list isn\'t yours any more — read only.'); return; }
    if (!onAppts() || pageDate() !== a.day) { run.pending = { text: a.id, to }; setRun(run); location.assign(dayUrl(run.shop, a.day)); return; }
    openText(a, to);
  }
  // remember which number this appointment's text went to (shown on the line, used by "Text again")
  function setUsed(a, to) {
    a.used = to;
    const run = getRun(); if (!run) return;
    (run.appts[a.day] || []).forEach((x) => { if (x.id === a.id) x.used = to; });
    setRun(run);
  }
  const chatBox = () => [...document.querySelectorAll('textarea')].find((t) => /type a message/i.test(t.placeholder || ''));
  const chatPanel = (ta) => ta && (ta.closest('.fixed') || ta.parentElement);
  const bubbles = (panel) => [...panel.querySelectorAll('.whitespace-pre-wrap.break-words')].map((b) => norm(b.textContent));
  async function openText(a, to) {
    const run = getRun(), set = settings();
    if (!run) return;
    await pageRecords();     // (re)tags the boxes with data-sar-appt
    const card = [...document.querySelectorAll('.rbc-event[data-sar-appt]')].find((el) => el.getAttribute('data-sar-appt') === a.id);
    if (!card) { flash('⚠ Couldn\'t find that appointment on the calendar.'); return; }
    // close any open texting box first, so we never type into the wrong client's thread
    const old = chatBox(); if (old) { const x = chatPanel(old).querySelector('svg[data-testid=CloseIcon]'); if (x) x.closest('button').click(); await sleep(500); }
    card.click();
    let msgBtn = null;
    for (let i = 0; i < 20 && !msgBtn; i++) { await sleep(200); msgBtn = [...document.querySelectorAll('.MuiPopover-paper button[aria-label=Message]')].pop(); }
    if (!msgBtn) { flash('⚠ The appointment pop-up has no Message button (no phone number?). Text this client by hand.'); return; }
    msgBtn.click();
    let ta = null;
    for (let i = 0; i < 25 && !ta; i++) { await sleep(200); ta = chatBox(); }
    if (!ta) { flash('⚠ Tekmetric\'s texting box didn\'t open.'); return; }
    const panel = chatPanel(ta);
    await sleep(600);
    if (a.first && !norm(panel.innerText).includes(norm(a.first))) { flash(`⚠ The texting box isn't for ${a.first}. Nothing typed.`); return; }
    // Which number: the one the advisor picked, else the one we last texted (the newest "To: (903) 555-1234" in the
    // "All Messages" thread), else the only number with texting on. Two or more and no history: the advisor picks.
    const nums = a.nums || [];
    if (!to) {
      const last = [...panel.textContent.matchAll(/To:\s*\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*(\d{4})/g)].map((m) => m[1]).pop() || '';
      if (last && nums.includes(last)) to = last;
      else if (nums.length === 1) to = nums[0];
    }
    if (!to) {
      if (panelState) { panelState.choose.add(a.id); render(); }
      flash(`${a.first || 'This client'} has ${nums.length} numbers with texting on and no texts yet. Pick the number on the list. Nothing typed.`);
      return;
    }
    // Tekmetric opens the thread on "All Messages"; switch it to that number (the arrow next to the client's name),
    // so the text goes there. Picking a number only changes the view.
    a.to4 = to;
    {
      const arrow = panel.querySelector('svg[data-testid=KeyboardArrowDownIcon]');
      if (arrow) { (arrow.closest('button') || arrow.parentElement).click(); await sleep(700); }
      const menu = [...document.querySelectorAll('.MuiPopover-paper, .MuiMenu-paper')].pop();
      const item = menu && [...menu.querySelectorAll('[role=menuitem], li')].find((li) => li.textContent.replace(/\D/g, '').endsWith(a.to4));
      if (!item) { if (menu) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); flash(`⚠ Couldn't pick the number ending ${a.to4} in the texting box. Nothing typed.`); return; }
      item.click();
      await sleep(1200);
      if (!panel.isConnected || !panel.textContent.replace(/\D/g, '').includes(a.to4)) { flash(`⚠ The texting box didn't switch to …${a.to4}. Nothing typed.`); return; }
    }
    ta = chatBox() || ta;
    setUsed(a, to);
    if (panelState) panelState.choose.delete(a.id);
    const text = message(a, set, run);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, text);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
    watchSend(a, chatPanel(ta) || panel, ta, text);
  }

  // The line turns "sent" when the message appears in the thread after the advisor presses Send.
  let watchTimer = null;
  function watchSend(a, panel, ta, text) {
    clearInterval(watchTimer);
    panelState.watching = { id: a.id };
    panelState.marked.add(a.id);
    render();
    const want = norm(text).slice(0, 60);
    const before = bubbles(panel);
    const countBefore = before.filter((t) => t.includes(want)).length;
    const t0 = Date.now();
    watchTimer = setInterval(() => {
      const box = chatBox();
      if (!panel.isConnected || !box || Date.now() - t0 > 20 * 60000) { clearInterval(watchTimer); return; }   // closed: "Mark sent" stays
      const now = bubbles(panel);
      const same = now.filter((t) => t.includes(want)).length > countBefore;
      const edited = !box.value.trim() && now.length > before.length && now[now.length - 1] !== before[before.length - 1];
      if (same || edited) { clearInterval(watchTimer); markSent(a, same ? 'seen' : 'seen-edited'); }
    }, 500);
  }
  async function markSent(a, how) {
    const run = getRun(); if (!run) return;
    if (panelState.st.sent[a.id]) return;
    const rec = { type: 'sent', shop: run.shop, forDate: run.forDate, appointmentId: a.id, advisor: await whoAmI(), pc: PC, time: Date.now() };
    if (how === 'button') rec.how = 'marked';
    panelState.st.sent[a.id] = { ...rec, fts: rec.time };     // shows right away on this computer
    if (panelState.watching && panelState.watching.id === a.id) panelState.watching = null;
    render();
    const ok = await post(rec);
    if (!ok) flash('⚠ Couldn\'t reach Google — saved on this computer; it goes to the sheet with the next one.');
    setTimeout(() => drawPanel(true), 4000);
  }
  // re-check the lock every 20 s while the list is open (another advisor's takeover makes it read only)
  setInterval(() => { if (document.getElementById('sar-rem-pan') && panelState && panelState.confirmed && getRun()) drawPanel(true); }, 20000);

  // ================= THE BANNER (every Tekmetric tab at this shop, from the set time) =================
  // A plain clock check in the page once a minute — no background alarms, and it reads only the Reminders tab.
  const HIDE = 'sar-rem-hide';
  async function refreshBanner(fresh) {
    await whoAmI();
    const set = settings(), now = new Date();
    const old = document.getElementById('sar-rem-ban');
    if (!inShop() || !reminderDue(now, set)) { if (old) old.remove(); return; }
    const b = batchFor(now, set);
    let hide = null; try { hide = JSON.parse(localStorage.getItem(HIDE) || 'null'); } catch {}
    const st = batchState(await readSheet(fresh), shopId(), b.forDate, Date.now());
    const key = `${shopId()}:${b.forDate}:${st.status}`;
    if (hide && hide.key === key && Date.now() < hide.until) { if (old) old.remove(); return; }
    let cls = 'todo', html = '';
    const who = (r) => esc((r && r.advisor) || 'Another advisor');
    if (!st.ok && st.status === 'none') { if (old) old.remove(); return; }    // sheet unreachable: say nothing rather than something wrong
    if (st.status === 'done') { cls = 'ok'; html = st.done.total ? `✔ Reminders sent by ${who(st.done)} at ${clock(st.done.fts)} (${st.done.sent} of ${st.done.total})` : `✔ No reminders to send (checked by ${who(st.done)} at ${clock(st.done.fts)})`; }
    else if (st.status === 'active' && st.owner.pc === PC) { cls = 'busy'; html = `You're sending reminders (started ${clock(st.started)}) <button class="go">Open the list</button>`; }
    else if (mineElsewhere(st)) { cls = 'busy'; html = `You started reminders at ${clock(st.started)} on another computer or browser <button class="tk">Continue here</button>`; }
    else if (st.status === 'active') { cls = 'busy'; html = `${who(st.owner)} is sending reminders (started ${clock(st.started)})`; }
    else if (st.status === 'stale') { cls = 'todo'; html = `${who(st.owner)} started reminders at ${clock(st.started)} but stopped (${st.sentCount} sent) <button class="tk">Take over</button>`; }
    else html = `${esc(batchLabel(b))}'s appointment reminders haven't been sent. <button class="go">Send reminders</button>`;
    let ban = old;
    if (!ban) { ban = document.createElement('div'); ban.id = 'sar-rem-ban'; document.body.appendChild(ban); }
    if (ban.dataset.key === key && ban.dataset.html === html) return;
    ban.dataset.key = key; ban.dataset.html = html;
    ban.className = cls;
    ban.innerHTML = `<span>📨 ${html}</span><button class="x" title="Hide for 30 minutes">✕</button>`;
    const go = ban.querySelector('.go');
    if (go) go.onclick = () => (getRun() && st.status === 'active' && st.owner.pc === PC ? continueRun() : startRun(false));
    const tk = ban.querySelector('.tk'); if (tk) tk.onclick = () => startRun(true);
    ban.querySelector('.x').onclick = () => { try { localStorage.setItem(HIDE, JSON.stringify({ key, until: Date.now() + 30 * 60000 })); } catch {} ban.remove(); };
  }
  function flash(t) {
    let f = document.getElementById('sar-rem-flash');
    if (!f) { f = document.createElement('div'); f.id = 'sar-rem-flash'; document.body.appendChild(f); }
    f.textContent = t; f.style.display = '';
    clearTimeout(f._t); f._t = setTimeout(() => { f.style.display = 'none'; }, 6000);
  }

  // ================= PAGE BITS =================
  const css = document.createElement('style');
  css.textContent = `
    #sar-rem-ban { position: fixed; z-index: 1150; top: 52px; left: 50%; transform: translateX(-50%); max-width: 60vw; display: flex; align-items: center; gap: 8px;
      background: #fff8e1; border: 1px solid #ffe082; border-left: 5px solid #fb8c00; border-radius: 8px; padding: 4px 6px 4px 10px;
      font: 13px/1.35 Inter, Roboto, sans-serif; color: #1e2a30; box-shadow: 0 2px 8px rgba(0,0,0,.2); }
    #sar-rem-ban.busy { background: #e3f2fd; border-color: #90caf9; border-left-color: #1e88e5; }
    #sar-rem-ban.ok { background: #f1f8e9; border-color: #c5e1a5; border-left-color: #43a047; }
    #sar-rem-ban button.go, #sar-rem-ban button.tk { border: 0; border-radius: 6px; padding: 4px 10px; margin-left: 6px; font: 700 12px Inter, Roboto, sans-serif; color: #fff; background: #00897b; cursor: pointer; }
    #sar-rem-ban .x { border: 0; background: none; cursor: pointer; font-size: 13px; color: #607d8b; padding: 0 3px; }
    #sar-rem-flash { position: fixed; z-index: 1400; top: 92px; left: 50%; transform: translateX(-50%); background: #263238; color: #fff; border-radius: 8px; padding: 8px 14px; font: 13px Inter, Roboto, sans-serif; box-shadow: 0 4px 14px rgba(0,0,0,.3); }
    #sar-rem-pan { position: fixed; z-index: 1250; top: 96px; left: 50%; transform: translateX(-50%); width: 600px; max-height: calc(100vh - 140px); overflow: auto; background: #fff; border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 13px Inter, Roboto, sans-serif; color: #1e2a30; }
    #sar-rem-pan.min .bd { display: none; }
    #sar-rem-pan .hd { background: #00897b; color: #fff; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 15px; position: sticky; top: 0; }
    #sar-rem-pan .hd button { border: 0; background: none; color: #fff; font-size: 17px; cursor: pointer; margin-left: 6px; }
    #sar-rem-pan .bd { padding: 6px 12px 10px; } #sar-rem-pan .msg { padding: 10px 0; }
    #sar-rem-pan .st { margin: 4px 0 6px; padding: 6px 8px; border-radius: 6px; background: #e0f2f1; font-weight: 600; }
    #sar-rem-pan .st.lock { background: #fff3e0; } #sar-rem-pan .st.ok { background: #e8f5e9; color: #2e7d32; }
    #sar-rem-pan .st button { border: 0; border-radius: 6px; padding: 3px 10px; margin-left: 6px; color: #fff; background: #ef6c00; cursor: pointer; font-weight: 700; }
    #sar-rem-pan .dy { margin: 8px 0 2px; font-weight: 700; color: #00695c; }
    #sar-rem-pan .ln { display: flex; align-items: center; gap: 8px; padding: 5px 4px; border-bottom: 1px solid #eef2f3; }
    #sar-rem-pan .ln .tm { width: 66px; color: #455a64; } #sar-rem-pan .ln .nm { width: 90px; font-weight: 600; } #sar-rem-pan .ln .vh { flex: 1; }
    #sar-rem-pan .ln .ts { color: #ef6c00; font-weight: 600; } #sar-rem-pan .ln .sn { color: #2e7d32; font-weight: 600; } #sar-rem-pan .ln .sk { color: #78909c; font-size: 12px; }
    #sar-rem-pan .ln.done, #sar-rem-pan .ln.skip { opacity: .7; }
    #sar-rem-pan .ln .to { margin-left: 6px; font-size: 11px; color: #78909c; }
    #sar-rem-pan .ln .bt { display: flex; gap: 4px; }
    #sar-rem-pan .ln button { border: 1px solid #80cbc4; background: #fff; border-radius: 6px; padding: 3px 10px; cursor: pointer; font-size: 12px; font-weight: 600; }
    #sar-rem-pan .ln button.tx { background: #00897b; color: #fff; border-color: #00897b; }
    #sar-rem-pan .ft { margin-top: 8px; display: flex; gap: 10px; align-items: center; } #sar-rem-pan .ft button { border: 1px solid #b0bec5; background: #fff; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
    #sar-rem-pan .note { font-size: 11px; color: #78909c; }
    #sar-rem-btn { display: flex; }
    #sar-rem-btn .go { border: 0; border-radius: 10px; padding: 10px 14px; font: 700 14px Inter, Roboto, sans-serif; color: #fff; background: #00897b; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.25); }`;
  document.head.appendChild(css);

  // "📨 Reminders" in the Tools box: open the list any time (same as the banner's button)
  const wrap = document.createElement('div');
  wrap.id = 'sar-rem-btn';
  wrap.innerHTML = '<button class="go">📨 Reminders</button>';
  sarDock(wrap, 8);
  wrap.querySelector('.go').onclick = async () => {
    await whoAmI();
    if (document.getElementById('sar-rem-pan')) { document.getElementById('sar-rem-pan').classList.remove('min'); return; }
    const set = settings(), b = batchFor(new Date(), set);
    const st = batchState(await readSheet(true), shopId(), b.forDate, Date.now());
    if (st.status === 'active' && st.owner.pc === PC && getRun()) return continueRun();
    if (mineElsewhere(st)) return startRun(true);
    if (st.status === 'active' && st.owner.pc !== PC) return flash(`${st.owner.advisor || 'Another advisor'} already started these (${clock(st.started)}).`);
    if (st.status === 'stale' && st.owner.pc !== PC) { if (confirm(`${st.owner.advisor || 'Another advisor'} started these at ${clock(st.started)} and stopped. Take over?`)) startRun(true); return; }
    if (st.status === 'done') return flash(`✔ Reminders for ${batchLabel(b)} were sent by ${st.done.advisor || '?'} at ${clock(st.done.fts)} (${st.done.sent} of ${st.done.total}).`);
    if (confirm(`Send ${batchLabel(b).toLowerCase() === 'tomorrow' ? "tomorrow's" : batchLabel(b) + "'s"} appointment reminders now? This tab opens the calendar.`)) startRun(st.status === 'stale');
  };

  setInterval(() => { wrap.style.display = inShop() ? '' : 'none'; if (!inShop()) { const p = document.getElementById('sar-rem-pan'); if (p) p.remove(); } }, 800);
  refreshBanner();
  setInterval(() => refreshBanner(), 60000);
  if (getRun()) continueRun();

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
