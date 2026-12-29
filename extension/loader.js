/*
  Spraggins Shop Tools — decides which features run on this computer (same rules as the Toolkit userscript).
  The ticked features are saved in chrome.storage.local "sar-toolkit-features" (this Chrome profile only) and are
  changed on the extension's Options page. Hand-written; features.js (the list + presets) and toolkit.js (the features)
  are made by build-extension.ps1.
*/
const SAR_TOOLKIT = (function () {
  'use strict';
  const KEY = 'sar-toolkit-features';
  const FEATURES = SAR_FEATURES;
  const PRESETS = SAR_PRESETS;

  const top = window.top === window;
  const onTek = location.hostname === 'shop.tekmetric.com';
  const onAdmin = onTek && /^\/admin\/shop\//.test(location.pathname);
  const onTireSite = /(^|\.)usautoforce\.com$|(^|\.)ntw\.com$/.test(location.hostname);

  let ticked = [];
  const ready = SAR_GM.ready.then((all) => {
    let v = all[KEY];
    if (!Array.isArray(v) && top && onTek) {
      // This computer used the Tampermonkey Toolkit before: take its choice over (it was saved in the page's localStorage).
      try {
        const old = JSON.parse(localStorage.getItem(KEY));
        if (Array.isArray(old)) { v = old; chrome.storage.local.set({ [KEY]: old }); }
      } catch {}
    }
    if (Array.isArray(v)) ticked = v;
    else if (top && onAdmin) { try { chrome.runtime.sendMessage({ type: 'open-options' }); } catch {} }   // first time: pick features
  });

  function allowed(id) {
    const f = FEATURES.find((x) => x.id === id);
    if (!f || !top) return false;
    if (f.where === 'tires' && onTireSite) return true;   // only fills the size box when opened from the Tires button
    if (!ticked.includes(id) && !(f.with && ticked.includes(f.with))) return false;
    return f.where === 'tek' ? onTek : onAdmin;
  }

  function run(id, fn) {
    ready.then(() => {
      if (!allowed(id)) return;
      try { fn(); } catch (e) { console.error('[Spraggins Tools] ' + id + ' stopped:', e); }
    });
  }

  function openSettings() { try { chrome.runtime.sendMessage({ type: 'open-options' }); } catch {} }

  return { run, openSettings, get ticked() { return ticked; }, FEATURES, PRESETS };
})();
