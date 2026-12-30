// Checks the BG plan rules (BG_INTERVALS + due math) in tekmetric-bg-lpp.user.js with sample rows.
// Run:  open tests/bg-plans-test.html in Chrome (after build-extension.ps1, which makes extension/bg-rules.js),
//   or  node tests/bg-plans-test.js  (if Node.js is installed).
// Nothing here talks to Tekmetric or Google.
'use strict';
(function () {
let R = typeof globalThis.SAR_BGP !== 'undefined' ? globalThis.SAR_BGP : null;
try { if (!R) R = (0, eval)('typeof BGP !== "undefined" ? BGP : null'); } catch {}
if (!R && typeof require === 'function') {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'tekmetric-bg-lpp.user.js'), 'utf8');
  const m = src.match(/\/\/ ===== BG plan rules[^\n]*\n([\s\S]*?)\n[ \t]*\/\/ ===== end BG plan rules =====/);
  if (!m) throw new Error('BG plan rules block not found');
  R = new Function(m[1] + '\nreturn BGP;')();
}
const BGP = R;
const out = typeof document !== 'undefined' ? document.getElementById('out') : null;
const console = { log: (s) => { if (out) out.textContent += s + '\n'; else globalThis.console.log(s); } };

let fails = 0;
const eq = (what, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : `  (want ${JSON.stringify(want)})`}`);
};
const ks = (parts, o) => BGP.matchServices(parts, o).map((s) => `${s.k}:${s.miles}`);

console.log('--- part numbers ---');
eq('BG115', BGP.normPart('BG115'), '115');
eq('BG75132 (751, 32 oz)', BGP.normPart('BG75132'), '751');
eq('PE04-N1GA', BGP.normPart('PE04-N1GA'), 'PE04');
eq('pm-44-a', BGP.normPart('pm-44-a'), 'PM44A');
eq('BG 103192', BGP.normPart('BG 103192'), '103');
eq('31064 (3106 before 310)', BGP.normPart('31064'), '3106');
eq('261x2', BGP.parseParts('261x2'), [{ pn: '261', qty: 2 }]);
eq('2x261', BGP.parseParts('2x261'), [{ pn: '261', qty: 2 }]);

console.log('--- services from parts ---');
eq('115 alone, gas', ks('115'), ['engine:10000']);
eq('112 alone, diesel', ks('112', { diesel: true }), ['engine:7500']);
eq('115+109', ks('115 109'), ['engplus:10000']);
eq('112+109 diesel (certificate: 10,000)', ks('112 109', { diesel: true }), ['engplus:10000']);
eq('115+208 = Engine & Fuel', ks('115 208'), ['engfuel:10000']);
eq('112+245 diesel Engine & Fuel', ks('112 245', { diesel: true }), ['engfuel:7500']);
eq('115+109+208 = Engine Performance', ks('115 109 208'), ['eps:10000']);
eq('115+109+208+737 oil = 12,500', ks('115 109 208 737'), ['eps:12500']);
eq('diesel 112+109+245+716 = 12,500', ks('112 109 245 716', { diesel: true }), ['eps:12500']);
eq('KF65 (261+208) + 115/109/208', ks('BG261 BG208 BG115 BG109 BG208'), ['fuel:15000', 'eps:10000']);
eq('KF65 + 115/109, one 208 only', ks('261 208 115 109'), ['fuel:15000', 'engplus:10000']);
eq('Platinum 261x2+208', ks('261x2 208'), ['plat:15000']);
eq('208 alone = Fuel System Cleaner', ks('208'), ['cleaner:7500']);
eq('DER 103+PE04+115+208', ks('103 PE04 115 208'), ['der:10000']);
eq('106+310 transmission', ks('106 310'), ['trans:30000']);
eq('CVT 2016', ks('106 303 318', { year: 2016 }), ['cvt:30000']);
eq('CVT 2012 (not eligible)', ks('106 303 318', { year: 2012 }), []);
eq('cooling 540+546, brake 840, driveline 75132', ks('540 546 840 BG75132'), ['cooling:30000', 'dl:30000', 'brake:30000']);
eq('diesel: no gas-only fuel services', ks('261 208', { diesel: true }), []);
eq('BG31553R → 315', BGP.normPart('BG31553R'), '315');
eq('BGKF65-N1TD → KF65 kit', BGP.normPart('BGKF65-N1TD'), 'KF65');
eq('BG7083 Frigi-Fresh (not a plan part)', BGP.normPart('BG7083'), '7083');
// real approved jobs on RO #42565 (2023 Tahoe): Frigi-Fresh, brake fluid, KF65 + 201, trans kit + fluid, PG01 x2 x2, 792 x2
eq('RO #42565 parts', ks(['BG7083', 'BG84032', 'BGKF65-N1TD', 'BG201', 'BG31553Rx16', 'BG6600', 'BGPG01-N1Q1x2', 'BGPG01-N1Q1x2', 'BG79232x2'], { year: 2023 }),
  ['fuel:15000', 'trans:30000', 'dl:30000', 'brake:30000']);

console.log('--- due math (today = 12/30/2026) ---');
const NOW = new Date(2026, 11, 30);
const rows = [
  // A: Plan 1 gas car, two visits (rate from history), Engine Performance with BG oil 737 → 12,500
  { type: 'bgplan', shop: '10130', ro: '41000', veh: 1, ymm: '2019 Toyota Camry', fuel: 'gas', date: '2026-06-30', odo: 30000, parts: ['115', '109', '208', '737', '106', '310'], ts: 1 },
  { type: 'bgplan', shop: '10130', ro: '42000', veh: 1, ymm: '2019 Toyota Camry', fuel: 'gas', date: '2026-10-01', odo: 33000, parts: ['115', '109', '208', '737'], ts: 2 },
  // B: Plan 2 car, first BG service at 60,000 last month, one reading only (default 1,000 mi/month)
  { type: 'bgplan', shop: '12649', ro: '9000', veh: 2, ymm: '2017 Honda Accord', fuel: 'gas', date: '2026-11-30', odo: 60000, parts: ['115', '261', '208'], ts: 3 },
  // C: diesel, engine service 112 (7,500) — due now. Now at 80,000, but its first BG service (Job History) was at 45,000 → Plan 1
  { type: 'bgplan', shop: '10130', ro: '41500', veh: 3, ymm: '2018 Ford F-250 Super Duty', fuel: 'diesel', date: '2026-05-01', odo: 80000, parts: ['BG112', 'BG84032'], first: { engine: { date: '2024-01-10', miles: 45000 }, brake: { date: '2024-01-10', miles: 45000 } }, ts: 4 },
  // D: brake lapsed (done at 38,000), cooling due now (40,000), readings 40,000 → 64,000 over 2 years
  { type: 'bgplan', shop: '10130', ro: '37000', veh: 4, ymm: '2016 Chevrolet Malibu', fuel: 'gas', date: '2024-03-01', odo: 38000, parts: ['840'], ts: 5 },
  { type: 'bgplan', shop: '10130', ro: '38000', veh: 4, ymm: '2016 Chevrolet Malibu', fuel: 'gas', date: '2024-06-30', odo: 40000, parts: ['540', '546'], ts: 6 },
  { type: 'bgplan', shop: '10130', ro: '41800', veh: 4, ymm: '2016 Chevrolet Malibu', fuel: 'gas', date: '2026-06-30', odo: 64000, parts: ['115'], ts: 7 },
  // E: import (no vehicle id) — Platinum fuel, Plan 2 via Dynamic Engine Restoration at 90,000 → engine coming due
  { type: 'bgplan', src: 'import', shop: '10130', ro: '35000', ymm: '2014 Nissan Altima', date: '2026-04-01', odo: 90000, parts: ['103', 'PE04', '115', '208', '261x2', '208'], ts: 8 },
  // F: lapsed long ago (more than 3,000 past the last chance) → left off the list
  { type: 'bgplan', shop: '10130', ro: '30000', veh: 6, ymm: '2015 Ford Explorer', fuel: 'gas', date: '2024-01-01', odo: 30000, parts: ['106', '310'], ts: 9 },
  // G: Tyler, engine lapsed recently (about 2,800 past the last chance)
  { type: 'bgplan', shop: '12649', ro: '8000', veh: 7, ymm: '2012 Toyota Tacoma', fuel: 'gas', date: '2025-11-20', odo: 40000, parts: ['115'], ts: 10 },
  // the same RO logged twice: only the newest counts
  { type: 'bgplan', shop: '12649', ro: '8000', veh: 7, ymm: '2012 Toyota Tacoma', fuel: 'gas', date: '2025-11-20', odo: 40000, parts: ['115'], ts: 11 },
  // called note for car C, 2 days ago
  { type: 'bgcall', shop: '10130', key: 'v3', ro: '41500', by: 'Christian', ts: NOW - 2 * 86400000 },
];
const vs = BGP.vehicles(rows, { now: NOW });
vs.forEach((v) => {
  console.log(`\n${v.ymm} [${v.key}] est ${BGP.fmt(v.est)} (${v.estSrc}, ${v.rate.toFixed(1)} mi/day from ${v.rateSrc})${v.call ? ` — called by ${v.call.by}${v.hidden ? ', hidden' : ''}` : ''}`);
  v.systems.forEach((s) => console.log(`   ${s.sysName.padEnd(15)} ${s.svc.padEnd(30)} last ${BGP.fmt(s.lastOdo).padStart(7)} +${BGP.fmt(s.interval).padStart(6)} → due ${BGP.fmt(s.dueAt).padStart(7)}, last chance ${BGP.fmt(s.lastChance).padStart(7)}  Plan ${s.plan || '?'}${s.startsAt ? ` (coverage starts ${BGP.fmt(s.startsAt)})` : ''}  → ${s.status}`));
  console.log('   banner: ' + BGP.bannerText(v));
});
const sys = (key, s) => vs.find((v) => v.key === key).systems.find((x) => x.sys === s);
console.log('');
eq('A rate (3,000 mi / 93 days)', +vs.find((v) => v.key === 'v1').rate.toFixed(2), 32.26);
eq('A engine due 33,000 + 12,500', sys('v1', 'engine').dueAt, 45500);
eq('A transmission due (30,000 + 30,000)', sys('v1', 'trans').dueAt, 60000);
eq('B Plan 2, starts at 61,000', [sys('v2', 'engine').plan, sys('v2', 'engine').startsAt], ['2', 61000]);
eq('B est (1,000 mi/month, 30 days)', vs.find((v) => v.key === 'v2').est, 60986);
eq('C diesel engine due 87,500, status', [sys('v3', 'engine').dueAt, sys('v3', 'engine').status], [87500, 'due']);
eq('C plan from Job History first service (45,000)', sys('v3', 'engine').plan, '1');
eq('D brake lapsed (due 68,000, last chance 68,500)', [sys('v4', 'brake').dueAt, sys('v4', 'brake').status], [68000, 'lapsed']);
eq('D cooling due 70,000, status', [sys('v4', 'cooling').dueAt, sys('v4', 'cooling').status], [70000, 'due']);
eq('E DER Plan 2 at 90,000 (gas)', [sys('x:10130:2014 nissan altima', 'engine').plan, sys('x:10130:2014 nissan altima', 'fuel').svc], ['2', 'Platinum Fuel System Service']);
eq('E engine coming due', sys('x:10130:2014 nissan altima', 'engine').status, 'soon');
eq('G one RO logged twice counts once', vs.filter((v) => v.key === 'v7').length, 1);

// open RO odometer beats the estimate
const withRo = BGP.vehicles(rows, { now: NOW, open: { veh: 1, odo: 44200 } }).find((v) => v.key === 'v1');
eq('open RO odometer used', [withRo.est, withRo.estSrc, withRo.systems.find((s) => s.sys === 'engine').status], [44200, 'ro', 'soon']);

console.log('\n--- BG Plans list (Both shops) ---');
const list = BGP.reminders(vs, { shop: 'both' });
list.forEach((v) => console.log(`${['DUE NOW', 'COMING DUE', 'LAPSED'][v.rank].padEnd(10)} ${v.ymm.padEnd(28)} est ${BGP.fmt(v.est).padStart(7)}  ${v.show.map((s) => `${s.sysName} ${s.status} @${BGP.fmt(s.dueAt)}`).join('; ')}  last BG RO #${v.lastRo}`));
eq('list order: due now, coming due, recently lapsed', list.map((v) => v.key), ['v4', 'x:10130:2014 nissan altima', 'v7']);
eq('called car hidden for 14 days', list.some((v) => v.key === 'v3'), false);
eq('Show called brings it back', BGP.reminders(vs, { shop: 'both', showCalled: true }).map((v) => v.key), ['v3', 'v4', 'x:10130:2014 nissan altima', 'v7']);
eq('Tyler only', BGP.reminders(vs, { shop: '12649' }).map((v) => v.key), ['v7']);
eq('Longview only', BGP.reminders(vs, { shop: '10130' }).map((v) => v.key), ['v4', 'x:10130:2014 nissan altima']);
eq('called 14 days ago shows again', BGP.vehicles(rows, { now: +NOW + 13 * 86400000 }).find((v) => v.key === 'v3').hidden, false);
eq('D line: due now first, then lapsed; text says 70,000', [list[0].show.map((s) => s.status), list[0].dueMiles], [['due', 'lapsed'], 70000]);
console.log('\nmessage: ' + BGP.message(list[0]));
console.log('message: ' + BGP.message(list[1]));
console.log('message (RO open): ' + BGP.message(list[1], 'Pat'));

console.log(fails ? `\n${fails} FAILED` : '\nAll passed.');
if (out) document.title = fails ? `${fails} FAILED` : 'All passed';
else if (typeof process !== 'undefined') process.exit(fails ? 1 : 0);
})();
