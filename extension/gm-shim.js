/*
  Spraggins Shop Tools — stand-ins for the Tampermonkey functions the scripts use, so every script runs unchanged.

  GM_xmlhttpRequest        -> background.js (fetch, allowed by host_permissions in manifest.json)
  GM_openInTab             -> background.js (chrome.tabs.create)
  GM_getValue / GM_setValue / GM_deleteValue / GM_addValueChangeListener -> chrome.storage.local (keys start with "gm:")
  GM_registerMenuCommand   -> listed in the extension's toolbar pop-up (puzzle-piece / pinned icon)
  GM_info                  -> extension name + version

  Hand-written (not built). build-extension.ps1 only rebuilds features.js and toolkit.js.
*/
(function () {
  'use strict';
  const P = 'gm:';
  const VALUES = Object.create(null);
  const listeners = Object.create(null);   // key -> [fn]
  const localWrites = Object.create(null); // key -> count of our own writes not seen in onChanged yet
  const menu = [];
  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

  // GM_getValue has to answer right away (Tampermonkey's does), so read everything once before any feature runs.
  const ready = new Promise((res) => {
    try {
      chrome.storage.local.get(null, (all) => {
        all = all || {};
        for (const k in all) if (k.startsWith(P)) VALUES[k.slice(P.length)] = all[k];
        res(all);
      });
    } catch (e) { console.error('[Spraggins Tools] storage not available:', e); res({}); }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const k in changes) {
      if (!k.startsWith(P)) continue;
      const key = k.slice(P.length), { oldValue, newValue } = changes[k];
      if (newValue === undefined) delete VALUES[key]; else VALUES[key] = newValue;
      let remote = true;
      if (localWrites[key] > 0) { localWrites[key]--; remote = false; }
      (listeners[key] || []).forEach((fn) => { try { fn(key, oldValue, newValue, remote); } catch (e) { console.error(e); } });
    }
  });

  function GM_getValue(key, def) { return key in VALUES ? clone(VALUES[key]) : def; }
  function GM_setValue(key, value) {
    VALUES[key] = clone(value);
    localWrites[key] = (localWrites[key] || 0) + 1;
    chrome.storage.local.set({ [P + key]: clone(value) });
  }
  function GM_deleteValue(key) {
    if (!(key in VALUES)) return;
    delete VALUES[key];
    localWrites[key] = (localWrites[key] || 0) + 1;
    chrome.storage.local.remove(P + key);
  }
  function GM_listValues() { return Object.keys(VALUES); }
  function GM_addValueChangeListener(key, fn) { (listeners[key] = listeners[key] || []).push(fn); return key + ':' + listeners[key].length; }

  // ---------- network ----------
  function toB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(b64) {
    const s = atob(b64), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out.buffer;
  }
  // Messages to the background can only carry text, so turn the request body into text (or base64 for bytes).
  async function packBody(data, headers) {
    if (data == null) return { body: null };
    const hasType = Object.keys(headers).some((h) => h.toLowerCase() === 'content-type');
    if (typeof data === 'string') return { body: data };
    if (data instanceof URLSearchParams) {
      if (!hasType) headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
      return { body: data.toString() };
    }
    if (data instanceof Blob) {
      if (!hasType && data.type) headers['Content-Type'] = data.type;
      return { body: toB64(new Uint8Array(await data.arrayBuffer())), b64: true };
    }
    if (data instanceof ArrayBuffer) return { body: toB64(new Uint8Array(data)), b64: true };
    if (ArrayBuffer.isView(data)) return { body: toB64(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)), b64: true };
    if (data instanceof FormData) {   // not used by the scripts today; sent as a normal form
      if (!hasType) headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
      return { body: new URLSearchParams([...data].filter(([, v]) => typeof v === 'string')).toString() };
    }
    return { body: String(data) };
  }

  function GM_xmlhttpRequest(o) {
    let finished = false;
    const call = (name, arg) => { if (finished) return; finished = true; const fn = o[name]; if (typeof fn === 'function') { try { fn(arg); } catch (e) { console.error(e); } } if (typeof o.onloadend === 'function') { try { o.onloadend(arg); } catch (e) { console.error(e); } } };
    (async () => {
      const headers = Object.assign({}, o.headers || {});
      let packed;
      try { packed = await packBody(o.data, headers); } catch (e) { call('onerror', { status: 0, error: String(e), responseText: '' }); return; }
      const msg = { type: 'gm-xhr', method: (o.method || 'GET').toUpperCase(), url: String(o.url), headers, body: packed.body, b64: !!packed.b64,
        responseType: o.responseType || '', timeout: +o.timeout || 0, anonymous: !!o.anonymous };
      try {
        chrome.runtime.sendMessage(msg, (r) => {
          if (chrome.runtime.lastError || !r) { call('onerror', { status: 0, error: chrome.runtime.lastError ? chrome.runtime.lastError.message : 'no answer', responseText: '', readyState: 4 }); return; }
          if (!r.ok) { call(r.timeout ? 'ontimeout' : 'onerror', { status: 0, error: r.error, responseText: '', readyState: 4, finalUrl: msg.url }); return; }
          const resp = { status: r.status, statusText: r.statusText, readyState: 4, finalUrl: r.finalUrl, responseHeaders: r.responseHeaders, responseText: '', response: null };
          if (r.b64 != null) {
            const buf = fromB64(r.b64);
            resp.response = o.responseType === 'blob' ? new Blob([buf], { type: r.contentType || '' }) : buf;
          } else {
            resp.responseText = r.text;
            if (o.responseType === 'json') { try { resp.response = JSON.parse(r.text); } catch { resp.response = null; } }
            else resp.response = r.text;
          }
          call('onload', resp);
        });
      } catch (e) {   // e.g. the extension was reloaded and this page wasn't — reload the page to fix
        call('onerror', { status: 0, error: String(e && e.message || e), responseText: '', readyState: 4 });
      }
    })();
    return { abort() { if (!finished) { finished = true; if (typeof o.onabort === 'function') o.onabort(); } } };
  }

  function GM_openInTab(url, opts) {
    if (typeof opts === 'boolean') opts = { active: !opts };   // old form: GM_openInTab(url, loadInBackground)
    opts = opts || {};
    try { chrome.runtime.sendMessage({ type: 'open-tab', url: new URL(url, location.href).href, active: !!opts.active, insert: opts.insert !== false, setParent: !!opts.setParent }); }
    catch (e) { window.open(url, '_blank'); }
    return { close() {}, closed: false };
  }

  // ---------- menu (shown in the toolbar pop-up) ----------
  function GM_registerMenuCommand(name, fn) { menu.push({ name: String(name), fn }); return menu.length - 1; }
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (!m || window.top !== window) return;
    if (m.type === 'menu-list') reply(menu.map((x) => x.name));
    if (m.type === 'menu-run' && menu[m.i]) { reply(true); try { menu[m.i].fn(); } catch (e) { console.error(e); } }
  });

  const mf = chrome.runtime.getManifest();
  const GM_info = { script: { name: mf.name, version: mf.version, namespace: 'spraggins-auto-repair' }, scriptHandler: 'Chrome extension', version: mf.version };

  Object.assign(globalThis, {
    GM_getValue, GM_setValue, GM_deleteValue, GM_listValues, GM_addValueChangeListener,
    GM_xmlhttpRequest, GM_openInTab, GM_registerMenuCommand, GM_info,
    SAR_GM: { ready },
  });
})();
