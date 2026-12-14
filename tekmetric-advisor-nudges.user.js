// ==UserScript==
// @name         Tekmetric - Advisor Nudges (flashing reminders)
// @namespace    spraggins-auto-repair
// @version      2.3
// @description  Flashes Job Board cards when a client hasn't answered an estimate, so the advisor knows to call.
// @match        https://shop.tekmetric.com/admin/shop/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-advisor-nudges.user.js
// @downloadURL  https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-advisor-nudges.user.js
// ==/UserScript==
// UPDATES: this script updates itself from GitHub (Spraggins-technical/tekmetric-scripts).
//   To push a change: raise @version above, then upload the file to the repository (same name).

/*
  HOW IT DECIDES
  - Estimates column (nothing approved yet): estimate chip says "Sent" or "Viewed"
      -> waiting on the client. Stops when approved (card moves to WIP) or declined.
  - Work-In-Progress (diag approved, repair proposal sent): RO label is "Waiting on Customer"
      -> waiting on the client. Stops when the advisor changes the label.
  - Timing uses Tekmetric's own "Sent X ago" / "Viewed X ago" time when the card shows it.
    If there's no Sent/Viewed time, it times how long the label has been on (this computer).
*/

(function () {
  'use strict';
  if (window.top !== window) return; // skip hidden report frames used by TV mode

  // ================= SETTINGS (minutes) =================
  const SENT_NOT_VIEWED_MIN  = 60;  // sent, client hasn't opened it yet
  const VIEWED_NO_ANSWER_MIN = 30;  // client opened it, no approve/decline yet
  const LABEL_ONLY_MIN       = 60;  // "Waiting on Customer" with no Sent/Viewed time on the card
  const WAITING_LABEL_TEXT   = 'Waiting on Customer';
  // =====================================================

  const STORE_KEY = 'jms-ro-label-timer';
  const CHECK_EVERY_MS = 15000;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes jmsFlash { 0%,100% { opacity: 1; } 50% { opacity: .15; } }
    .jms-flash { animation: jmsFlash 1s ease-in-out infinite !important;
                 box-shadow: 0 0 0 2px #e00 !important; }
  `;
  document.head.appendChild(style);

  const load = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } };
  const save = (d) => { try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch {} };
  const fmt = (min) => { const h = Math.floor(min / 60); return h ? `${h}h ${Math.round(min % 60)}m` : `${Math.round(min)}m`; };

  // "Sent 2h ago" / "Viewed 26m ago" / "Viewed 1d ago" -> minutes
  function minutesAgo(text) {
    if (/just now/i.test(text)) return 0;
    const m = text.match(/(\d+)\s*(s|m|h|d|w|M|y)\s*ago/);
    if (!m) return null;
    const n = +m[1];
    return { s: n / 60, m: n, h: n * 60, d: n * 1440, w: n * 10080, M: n * 43200, y: n * 525600 }[m[2]];
  }

  function flash(el, on, tip) {
    if (!el) return;
    el.classList.toggle('jms-flash', on);
    if (on && tip) el.title = tip;
    else if (!on && el.title && el.title.startsWith('⚠')) el.title = '';
  }

  function scan() {
    const timers = load();
    const now = Date.now();
    const seen = new Set();

    document.querySelectorAll('div[data-testid^="ro-card-"]').forEach((card) => {
      const m = card.getAttribute('data-testid').match(/^ro-card-(\d+)-([A-Z]+)$/);
      if (!m) return;
      const [, roId, column] = m;
      const labelBtn = card.querySelector('[data-testid="repair-order-label"]');
      const chip = card.querySelector('[data-testid="ro-card-auth-options"]');
      const label = labelBtn ? labelBtn.textContent.trim().toLowerCase() : '';
      const chipText = chip ? chip.innerText.replace(/\s+/g, ' ').trim() : '';
      const sent = /^Sent\b/i.test(chipText);
      const viewed = /^Viewed\b/i.test(chipText);
      const declined = /declin/i.test(card.innerText);
      const hasLabel = label === WAITING_LABEL_TEXT.toLowerCase();

      // Is this RO waiting on the client?
      const waiting = !declined && (
        (column === 'ESTIMATE' && (sent || viewed)) ||
        (column !== 'ESTIMATE' && hasLabel)
      );

      if (!waiting) {
        delete timers[roId];
        flash(chip, false); flash(labelBtn, false);
        return;
      }
      seen.add(roId);

      let mins, limit, tip;
      const chipMins = (sent || viewed) ? minutesAgo(chipText) : null;

      if (chipMins != null) {
        mins = chipMins;
        limit = viewed ? VIEWED_NO_ANSWER_MIN : SENT_NOT_VIEWED_MIN;
        tip = viewed
          ? `⚠ Client viewed the estimate ${fmt(mins)} ago and hasn't answered - give them a call`
          : `⚠ Estimate sent ${fmt(mins)} ago and not opened yet - give them a call`;
      } else {
        if (!timers[roId]) timers[roId] = now;
        mins = (now - timers[roId]) / 60000;
        limit = LABEL_ONLY_MIN;
        tip = `⚠ ${WAITING_LABEL_TEXT} for ${fmt(mins)} (timed on this computer) - follow up`;
      }

      const on = mins >= limit;
      flash(chip, on && !!chip && (sent || viewed), tip);
      flash(labelBtn, on && hasLabel, tip);
      // Estimates-column card with no label set: flash the chip only (handled above)
    });

    for (const id in timers) if (!seen.has(id) && now - timers[id] > 7 * 86400000) delete timers[id];
    save(timers);
  }

  let pending = null;
  new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; scan(); }, 500);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  setInterval(scan, CHECK_EVERY_MS);
  scan();
})();
