// Toolbar pop-up = the old Tampermonkey menu: "Toolkit settings" plus any menu items the open page added
// (GM_registerMenuCommand, e.g. "Print a test sticker" on the DYMO PC).
'use strict';
document.getElementById('settings').onclick = () => { chrome.runtime.openOptionsPage(); window.close(); };

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: 'menu-list' }, (names) => {
    if (chrome.runtime.lastError || !Array.isArray(names)) return;   // not a Tekmetric/tire page
    names.forEach((name, i) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => chrome.tabs.sendMessage(tab.id, { type: 'menu-run', i }, () => { void chrome.runtime.lastError; window.close(); });
      document.getElementById('cmds').append(b);
    });
  });
});
