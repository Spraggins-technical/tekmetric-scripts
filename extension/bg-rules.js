// Made by build-extension.ps1 from tekmetric-bg-lpp.user.js (the "BG plan rules" block) - don't edit here.
// Used by the Options page (Import BG plans) and tests/bg-plans-test.html.
'use strict';
  // build-extension.ps1 copies this block, unchanged, into extension/bg-rules.js for the Options page (Import BG plans).
  // Keep it self-contained: no page, GM_ or DOM calls in here.
  const BGP = (function () {
    // From the BG LPP certificate R37 (revised January 1, 2027). Mileage only, no time limit. Each system has its own clock.
    // When BG revises the certificate, change this table only.
    //   sys   = which coverage clock the service keeps going
    //   miles = service interval { gas, diesel }; ext = longer interval when one of those BG oils is on the RO
    //   need  = the part combos that make the service { gas: [...], diesel: [...] }; each combo is a list of slots,
    //           each slot = the BG part numbers that can fill it. A part used by one service isn't used again.
    //   Checked top to bottom, at most one service per system per RO, so the bigger services come first.
    const F208 = ['208', '19435370', 'PM44A'];          // PN 19435370 or PM-44-A can be used in place of BG 208
    const both = (x) => ({ gas: x, diesel: x });
    const BG_INTERVALS = [
      { k: 'der',     name: 'Dynamic Engine Restoration',   sys: 'engine', miles: { gas: 10000 }, entry: true,
        need: { gas: [[['103'], ['PE04'], ['115'], F208]] } },          // entry service: next engine service 10,000 later
      { k: 'plat',    name: 'Platinum Fuel System Service', sys: 'fuel',   miles: { gas: 15000 },
        need: { gas: [[['261'], ['261'], F208]] } },
      { k: 'fuel',    name: 'Fuel System Service',          sys: 'fuel',   miles: { gas: 15000 },   // our KF65 kit = 261 + 208
        need: { gas: [[F208, ['206'], ['211']], [F208, ['206'], ['210']], [F208, ['206'], ['206']], [['201'], ['260'], F208], [['260'], ['260'], F208], [['261'], F208]] } },
      { k: 'eps',     name: 'Engine Performance Service',   sys: 'engine', miles: both(10000),
        ext: { miles: 12500, gas: ['737', '729'], diesel: ['716', '737'] },
        need: { gas: [[['115'], ['109'], F208]], diesel: [[['112'], ['109'], ['245', 'PD15']]] } },
      { k: 'engplus', name: 'Engine Plus Service',          sys: 'engine', miles: both(10000),
        need: { gas: [[['115'], ['109']]], diesel: [[['112'], ['109']]] } },
      { k: 'engfuel', name: 'Engine & Fuel Service',        sys: 'engine', miles: { gas: 10000, diesel: 7500 },
        need: { gas: [[['115'], ['203', '213', ...F208]]], diesel: [[['112'], ['245', 'PD15']]] } },
      { k: 'engine',  name: 'Engine Service',               sys: 'engine', miles: { gas: 10000, diesel: 7500 },
        need: { gas: [[['115']]], diesel: [[['112']]] } },
      { k: 'cleaner', name: 'Fuel System Cleaner',          sys: 'fuel',   miles: { gas: 7500 },
        need: { gas: [[F208]] } },
      { k: 'cvt',     name: 'CVT Service',                  sys: 'trans',  miles: both(30000), minYear: 2014,
        need: both([[['106'], ['303'], ['318', '315']]]) },
      { k: 'trans',   name: 'Transmission Service',         sys: 'trans',  miles: both(30000),
        need: both([[['106'], ['310']], [['106'], ['3106']]]) },
      { k: 'cooling', name: 'Cooling System Service',       sys: 'cooling', miles: both(30000),
        need: both([[['540', 'PC09FMPD'], ['546']]]) },
      { k: 'ps',      name: 'Power Steering Service',       sys: 'ps',     miles: both(30000),
        need: both([[['108'], ['332', '334']]]) },
      { k: 'dl',      name: 'Driveline Service',            sys: 'dl',     miles: both(30000),
        need: both([[['750', '751', '752', '753', '792', 'PG01', 'PG02']]]) },
      { k: 'brake',   name: 'Brake Service',                sys: 'brake',  miles: both(30000),
        need: both([[['835', '840', '841', '842', '850', '851']]]) },
    ];
    // Kits we buy as one part number → the BG products inside (counted like separate parts).
    const BG_KITS = {
      KF65: ['261', '208'],          // BGKF65-N1TD induction kit = 261 + 44K (208) = Fuel System Service
      6600: ['106', '310'],          // BG6600 "Transmission kit (cleaner/conditioner)" — check with BG that it's 106 + 310
    };
    const SYS_NAME = { engine: 'Engine', fuel: 'Fuel system', trans: 'Transmission', cooling: 'Cooling system', ps: 'Power steering', dl: 'Driveline', brake: 'Brake' };
    const GRACE = 500, PLAN2_DELAY = 1000;               // 500-mile grace; Plan 2 starts 1,000 miles after the first BG service
    const PLAN1_MAX = 50000, PLAN2_MAX = 75000, DER_MAX = 125000, MAX_AGE = 20;
    const DEFAULTS = { milesPerMonth: 1000, comingDue: 1500, hideCalledDays: 14, lapsedShow: 3000 };
    const DAY = 86400000;

    // ---- part numbers ----
    const KNOWN = [...new Set(BG_INTERVALS.flatMap((s) => Object.values(s.need).flat(3).concat(s.ext ? [...s.ext.gas, ...s.ext.diesel] : []))
      .concat(Object.keys(BG_KITS)))].sort((a, b) => b.length - a.length);
    // "BG115", "BG 75132", "BG31553R", "PE04-N1GA", "BGKF65-N1TD", "pm-44-a" → the BG base number (115, 751, 315, PE04, KF65, PM44A).
    // BG adds a size code after the base (75132 = 751 in the 32 oz size), so a known base plus up to 3 digits (and a letter)
    // counts. Unknown parts come back as typed.
    function normPart(raw) {
      let s = String(raw || '').toUpperCase().replace(/[\s.\-_]/g, '');
      s = s.replace(/^BG(?=[A-Z0-9])/, '');
      if (!s) return '';
      for (const b of KNOWN) {
        if (s === b) return b;
        if (s.startsWith(b) && (/^\d+$/.test(b) ? /^\d{1,3}[A-Z]?$/ : /^[A-Z0-9]{1,6}$/).test(s.slice(b.length))) return b;
      }
      return s;
    }
    // "115 109 208, 261x2" / "261*2" / "2x261" → [{ pn, qty }]
    function parseParts(text) {
      const list = Array.isArray(text) ? text : String(text || '').split(/[\s,;+\/|&]+/);
      const out = [];
      list.forEach((t) => {
        if (t && typeof t === 'object') { if (t.pn) out.push({ pn: normPart(t.pn), qty: +t.qty || 1 }); return; }
        const s = String(t); let pn = s, q = 1, m;
        if ((m = s.match(/^(\d{1,2})[x*](.+)$/i))) { q = +m[1]; pn = m[2]; }
        else if ((m = s.match(/^(.+?)[x*](\d{1,2})$/i))) { pn = m[1]; q = +m[2]; }
        const n = normPart(pn); if (n) out.push({ pn: n, qty: q });
      });
      return out;
    }
    const partsText = (parts) => parts.map((p) => (p.qty > 1 ? `${p.pn}x${p.qty}` : p.pn)).join(' ');

    // ---- which BG services these parts make ----
    // opts: { diesel, year }. Returns [{ k, name, sys, miles, entry }]
    function matchServices(parts, opts) {
      opts = opts || {};
      const fuel = opts.diesel ? 'diesel' : 'gas';
      const have = {};
      parseParts(parts).forEach((p) => {
        const n = Math.max(1, Math.ceil(p.qty || 1));
        (BG_KITS[p.pn] || [p.pn]).forEach((pn) => { have[pn] = (have[pn] || 0) + n; });
      });
      const start = { ...have }, done = {}, out = [];
      for (const s of BG_INTERVALS) {
        const combos = s.need[fuel];
        if (!combos || done[s.sys]) continue;
        if (s.minYear && opts.year && opts.year < s.minYear) continue;
        for (const combo of combos) {
          const left = { ...have };
          const ok = combo.every((slot) => { const pn = slot.find((x) => left[x] > 0); if (!pn) return false; left[pn]--; return true; });
          if (!ok) continue;
          Object.assign(have, left);
          done[s.sys] = true;
          let miles = s.miles[fuel];
          if (s.ext && s.ext[fuel].some((x) => start[x] > 0)) miles = s.ext.miles;
          out.push({ k: s.k, name: s.name, sys: s.sys, miles, entry: !!s.entry });
          break;
        }
      }
      return out;
    }
    const byKey = (k) => BG_INTERVALS.find((s) => s.k === k);

    // ---- plan level, from the FIRST BG service in that system ----
    function planFor(firstOdo, o) {
      if (!firstOdo) return { plan: '', why: 'mileage unknown' };
      if (o.year && o.firstYear && o.firstYear - o.year > MAX_AGE) return { plan: 'none', why: `over ${MAX_AGE} years old at the first BG service` };
      if (firstOdo <= PLAN1_MAX) return { plan: '1', why: '' };
      if (firstOdo <= PLAN2_MAX) return { plan: '2', why: '' };
      if (!o.diesel && o.der && (o.sys === 'engine' || o.sys === 'fuel') && firstOdo <= DER_MAX) return { plan: '2', why: 'Dynamic Engine Restoration' };
      return { plan: 'none', why: `first BG service at ${Math.round(firstOdo).toLocaleString('en-US')} mi` };
    }

    // ---- rows from the "BG Plans" tab → one entry per vehicle ----
    const ymdToDate = (s) => { const m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]); const d = new Date(s); return isNaN(d) ? null : d; };
    const normV = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    // rows: parsed JSON records (type bgplan, lpp or bgcall). opts: { now, open: { veh, vin, odo }, ...DEFAULTS }
    function vehicles(rows, opts) {
      const o = { ...DEFAULTS, ...(opts || {}) };
      const now = o.now ? new Date(o.now) : new Date();
      const plans = [], calls = [];
      rows.forEach((r) => { if (!r || r.test) return; if (r.type === 'bgcall') calls.push(r); else if (r.type === 'bgplan' || r.type === 'lpp') plans.push(r); });
      // same RO logged twice (button run again) → keep the newest
      const seen = {};
      plans.sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach((r) => { seen[`${r.shop}|${r.ro}|${r.type}|${r.src || ''}`] = r; });
      const uniq = Object.values(seen);
      // one key per vehicle: Tekmetric vehicle id, else VIN, else shop + year/make/model (imports without a VIN)
      const vinToVeh = {};
      uniq.forEach((r) => { if (r.veh && r.vin) vinToVeh[r.vin] = 'v' + r.veh; });
      const keyOf = (r) => (r.veh ? 'v' + r.veh : r.vin ? vinToVeh[r.vin] || 'vin:' + r.vin : `x:${r.shop}:${normV(r.ymm)}`);
      const groups = {};
      uniq.forEach((r) => { (groups[keyOf(r)] = groups[keyOf(r)] || []).push(r); });

      return Object.entries(groups).map(([key, list]) => {
        list.forEach((r) => { r._d = ymdToDate(r.date) || (r.ts ? new Date(r.ts) : null); });
        list.sort((a, b) => ((a._d || 0) - (b._d || 0)) || ((a.odo || 0) - (b.odo || 0)));
        const pick = (f) => { for (let i = list.length - 1; i >= 0; i--) if (list[i][f]) return list[i][f]; return ''; };
        const last = list[list.length - 1];
        const diesel = list.some((r) => r.fuel === 'diesel');
        const year = +pick('year') || +(String(pick('ymm')).match(/^(19|20)\d\d/) || [0])[0] || 0;
        const v = { key, shop: last.shop, ymm: pick('ymm'), vin: pick('vin'), veh: pick('veh'), cust: pick('cust'), roId: last.roId || '',
          lastRo: last.ro, lastDate: last._d, diesel, year, systems: [] };
        // odometer readings → miles per day from the two most recent (different days, going up)
        const reads = list.filter((r) => r.odo > 0 && r._d).map((r) => ({ d: r._d, odo: +r.odo }));
        const lastRead = reads[reads.length - 1];
        let rate = 0;
        for (let i = reads.length - 2; i >= 0 && lastRead; i--) {
          const days = (lastRead.d - reads[i].d) / DAY;
          if (days >= 1) { if (lastRead.odo > reads[i].odo) rate = (lastRead.odo - reads[i].odo) / days; break; }
        }
        v.rateSrc = rate ? 'history' : 'default';
        if (!rate) rate = o.milesPerMonth * 12 / 365;
        v.rate = rate;
        const open = o.open && ((o.open.veh && String(o.open.veh) === String(v.veh)) || (o.open.vin && o.open.vin === v.vin)) && o.open.odo > 0 ? o.open : null;
        if (open) { v.est = +open.odo; v.estSrc = 'ro'; }
        else if (lastRead) { v.est = Math.round(lastRead.odo + rate * Math.max(0, (now - lastRead.d) / DAY)); v.estSrc = 'est'; }
        else { v.est = 0; v.estSrc = 'none'; }
        // each system's clock
        const sys = {};
        list.forEach((r) => {
          let svcs;
          if (r.type === 'bgplan' && r.parts && r.parts.length) svcs = matchServices(r.parts, { diesel, year });
          if (!svcs || !svcs.length) svcs = (r.svcs || []).map((x) => { const s = byKey(x.k); return s && { k: s.k, name: s.name, sys: s.sys, miles: s.miles[diesel ? 'diesel' : 'gas'] || s.miles.gas, entry: !!s.entry }; }).filter(Boolean);
          const der = svcs.some((s) => s.k === 'der');
          svcs.forEach((s) => {
            const st = sys[s.sys] = sys[s.sys] || { sys: s.sys };
            if (r.odo > 0 && (!st.first || r._d < st.first.d)) st.first = { odo: +r.odo, d: r._d, der };
            st.last = { k: s.k, name: s.name, odo: +r.odo || 0, d: r._d, ro: r.ro, miles: s.miles };
          });
          // the BG LPP button also saves the first BG service it found in our Job History per system
          Object.entries(r.first || {}).forEach(([g, f]) => {
            const st = sys[g]; const d = ymdToDate(f.date);
            if (st && f.miles > 0 && (!st.first || (d && d < st.first.d))) st.first = { odo: +f.miles, d, der: st.first ? st.first.der : false };
          });
        });
        Object.values(sys).forEach((st) => {
          if (!st.last || !st.last.odo) return;
          const f = st.first || { odo: st.last.odo, d: st.last.d };
          const p = planFor(f.odo, { diesel, year, firstYear: f.d ? f.d.getFullYear() : 0, der: f.der, sys: st.sys });
          const dueAt = st.last.odo + st.last.miles, lastChance = dueAt + GRACE;
          const x = { sys: st.sys, sysName: SYS_NAME[st.sys], k: st.last.k, svc: st.last.name, lastOdo: st.last.odo, lastRo: st.last.ro,
            next: byKey(st.last.k).entry ? 'Engine Service' : st.last.name,    // after the one-time entry service, any engine service keeps it going
            interval: st.last.miles, dueAt, lastChance, plan: p.plan, planWhy: p.why, firstOdo: f.odo };
          if (p.plan === '2') x.startsAt = f.odo + PLAN2_DELAY;
          if (p.plan === 'none') x.status = 'none';
          else if (!v.est) x.status = 'unknown';
          else if (v.est > lastChance) x.status = 'lapsed';
          else if (v.est > dueAt) x.status = 'due';
          else if (v.est >= dueAt - o.comingDue) x.status = 'soon';
          else x.status = 'ok';
          x.left = dueAt - v.est;
          v.systems.push(x);
        });
        v.systems.sort((a, b) => a.dueAt - b.dueAt);
        // shared "Mark called" notes
        const c = calls.filter((x) => x.key === key).sort((a, b) => b.ts - a.ts)[0];
        if (c) { v.call = { by: c.by || '', ts: c.ts, ro: c.ro }; v.hidden = now - c.ts < o.hideCalledDays * DAY; }
        return v;
      });
    }

    // The BG Plans list: vehicles with something coming due, due now or recently lapsed.
    // Order: due now, then coming due, then recently lapsed (lapsed = no more than lapsedShow miles past the last chance).
    const RANK = { due: 0, soon: 1, lapsed: 2 };
    function reminders(vs, opts) {
      const o = { ...DEFAULTS, ...(opts || {}) };
      return vs.map((v) => {
        const show = v.systems.filter((s) => s.status === 'due' || s.status === 'soon' || (s.status === 'lapsed' && v.est - s.lastChance <= o.lapsedShow))
          .sort((a, b) => (RANK[a.status] - RANK[b.status]) || (a.dueAt - b.dueAt));
        if (!show.length) return null;
        const rank = Math.min(...show.map((s) => RANK[s.status]));
        return { ...v, show, rank, dueMiles: Math.min(...show.filter((s) => RANK[s.status] === rank).map((s) => s.dueAt)), urgency: Math.min(...show.filter((s) => RANK[s.status] === rank).map((s) => s.left)) };
      }).filter(Boolean)
        .filter((v) => !o.shop || o.shop === 'both' || String(v.shop) === String(o.shop))
        .filter((v) => o.showCalled || !v.hidden)
        .sort((a, b) => (a.rank - b.rank) || (a.rank === 2 ? b.urgency - a.urgency : a.urgency - b.urgency));
    }

    const fmt = (n) => Math.round(n).toLocaleString('en-US');
    // Text the advisor copies and sends. {first} stays as typed unless the client's first name is known.
    const MESSAGE = 'Hi {first}, this is Spraggins Auto Repair. Your {vehicle} is coming due for its BG Lifetime Protection service ({services}) around {miles} miles. Staying on schedule keeps your coverage active. Reply here or call us to set up a time.';
    function message(v, first) {
      const svcs = [...new Set(v.show.map((s) => s.next))];
      const list = svcs.length > 1 ? svcs.slice(0, -1).join(', ') + ' and ' + svcs[svcs.length - 1] : svcs[0];
      return MESSAGE.replace('{first}', first || '{first}').replace('{vehicle}', v.ymm || 'vehicle')
        .replace('{services}', list).replace('{miles}', fmt(v.dueMiles));
    }
    // "BG LPP: Transmission due at 92,000 (car at 91,400). Engine due at 94,200."
    function bannerText(v) {
      const parts = v.systems.filter((s) => s.status !== 'none').map((s, i) => {
        let t = s.status === 'lapsed' ? `${s.sysName} lapsed (was due at ${fmt(s.dueAt)}, last chance ${fmt(s.lastChance)})`
          : `${s.sysName} due at ${fmt(s.dueAt)}`;
        if (i === 0 && v.est) t += ` (car at ${fmt(v.est)}${v.estSrc === 'est' ? ' est.' : ''})`;
        if (s.startsAt && v.est < s.startsAt) t += `, Plan 2 coverage starts at ${fmt(s.startsAt)}`;
        return t;
      });
      return parts.length ? 'BG LPP: ' + parts.join('. ') + '.' : '';
    }

    return { BG_INTERVALS, BG_KITS, SYS_NAME, DEFAULTS, GRACE, normPart, parseParts, partsText, matchServices, planFor, vehicles, reminders, message, bannerText, fmt };
  })();
