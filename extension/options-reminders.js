// Options page, "Appointment reminders" box: the settings tekmetric-appt-reminders reads
// (GM_getValue 'reminders-settings' = chrome.storage.local 'gm:reminders-settings'). Keep DEFAULTS the same as the script's.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = 'gm:reminders-settings';
  const DEFAULTS = {
    time: '14:00', days: [1, 2, 3, 4, 5], friSat: true, friMon: true,
    message: 'Hi {first}, this is Spraggins Auto Repair in {city}. Reminder: your {vehicle} is scheduled with us {day} at {time}. Reply here if you need to reschedule. See you then!',
  };
  const store = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const dayBoxes = () => [...document.querySelectorAll('#rm-days input[type=checkbox]')];

  function show(s) {
    const o = { ...DEFAULTS, ...(s || {}) };
    $('rm-time').value = /^\d{1,2}:\d\d$/.test(o.time) ? o.time.padStart(5, '0') : DEFAULTS.time;
    dayBoxes().forEach((c) => { c.checked = (Array.isArray(o.days) ? o.days : DEFAULTS.days).map(Number).includes(+c.value); });
    $('rm-friSat').checked = o.friSat !== false;
    $('rm-friMon').checked = o.friMon !== false;
    $('rm-message').value = o.message || DEFAULTS.message;
  }
  if (store) store.get(KEY, (all) => show(all[KEY])); else show(null);

  $('rm-reset').onclick = () => { $('rm-message').value = DEFAULTS.message; };
  $('rm-save').onclick = () => {
    const message = $('rm-message').value.trim() || DEFAULTS.message;
    if (/customer/i.test(message)) { $('rm-msg').textContent = '⚠ Say "client", not "customer".'; return; }
    if (!$('rm-friSat').checked && !$('rm-friMon').checked) $('rm-friMon').checked = true;
    const s = { time: $('rm-time').value || DEFAULTS.time, days: dayBoxes().filter((c) => c.checked).map((c) => +c.value),
      friSat: $('rm-friSat').checked, friMon: $('rm-friMon').checked, message };
    if (store) store.set({ [KEY]: s }, () => { $('rm-msg').textContent = '✔ Saved. Open Tekmetric tabs use it within a minute.'; });
  };
})();
