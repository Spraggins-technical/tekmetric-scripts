/*
  Spraggins Shop Tools — background service worker.
  Does the network calls the scripts used to make with GM_xmlhttpRequest (Google Sheet + Form, DYMO Connect on
  this computer). Chrome only lets it reach the sites listed in manifest.json "host_permissions"; the blank BG sheets
  come from inside the extension (see BUNDLED below). Also opens tabs (GM_openInTab) and the settings page.
*/
'use strict';

const OUR_PAGES = ['https://shop.tekmetric.com/*', 'https://shop.usautoforce.com/*', 'https://order.ntw.com/*'];

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// The blank BG delivery sheets are inside the extension (extension/bg, copied from the repo's bg/ by
// build-extension.ps1), so BG LPP's download from GitHub is answered from there and GitHub needs no permission.
const BUNDLED = 'https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/bg/';

async function doRequest(m) {
  if (String(m.url).startsWith(BUNDLED) && /^[\w.-]+\.pdf$/.test(m.url.slice(BUNDLED.length))) {
    m = Object.assign({}, m, { url: chrome.runtime.getURL('bg/' + m.url.slice(BUNDLED.length)), anonymous: true });
  }
  const ac = new AbortController();
  let timedOut = false;
  const timer = m.timeout > 0 ? setTimeout(() => { timedOut = true; ac.abort(); }, m.timeout) : null;
  try {
    const init = { method: m.method || 'GET', headers: m.headers || {}, signal: ac.signal, redirect: 'follow',
      credentials: m.anonymous ? 'omit' : 'include', cache: 'no-store' };
    if (m.body != null && !/^(GET|HEAD)$/.test(init.method)) init.body = m.b64 ? fromB64(m.body) : m.body;
    const r = await fetch(m.url, init);
    const buf = new Uint8Array(await r.arrayBuffer());
    const out = { ok: true, status: r.status, statusText: r.statusText, finalUrl: r.url,
      responseHeaders: [...r.headers].map(([k, v]) => `${k}: ${v}`).join('\r\n') };
    if (m.responseType === 'arraybuffer' || m.responseType === 'blob') { out.b64 = toB64(buf); out.contentType = r.headers.get('content-type') || ''; }
    else out.text = new TextDecoder().decode(buf);
    return out;
  } catch (e) {
    return { ok: false, timeout: timedOut, error: String((e && e.message) || e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Several tabs opened at once from one page go next to it, in order (like Tampermonkey's "insert").
let lastOpen = { tab: -1, at: 0, n: 0 };
async function openTab(m, tab) {
  const props = { url: m.url, active: !!m.active };
  if (tab) {
    props.windowId = tab.windowId;
    if (m.setParent) props.openerTabId = tab.id;
    if (m.insert) {
      const now = Date.now();
      lastOpen = lastOpen.tab === tab.id && now - lastOpen.at < 3000 ? { tab: tab.id, at: now, n: lastOpen.n + 1 } : { tab: tab.id, at: now, n: 0 };
      props.index = tab.index + 1 + lastOpen.n;
    }
  }
  try { await chrome.tabs.create(props); }
  catch (e) { delete props.index; delete props.openerTabId; await chrome.tabs.create(props); }
}

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!m || !m.type) return;
  if (m.type === 'gm-xhr') { doRequest(m).then(reply); return true; }
  if (m.type === 'open-tab') { openTab(m, sender.tab).then(() => reply(true), () => reply(false)); return true; }
  if (m.type === 'open-options') { chrome.runtime.openOptionsPage(); reply(true); return; }
  if (m.type === 'reload-pages') {   // after "Save and reload" on the settings page
    chrome.tabs.query({ url: OUR_PAGES }).then((tabs) => { tabs.forEach((t) => chrome.tabs.reload(t.id)); reply(tabs.length); });
    return true;
  }
});

// First install: open the settings so this computer's features can be picked.
chrome.runtime.onInstalled.addListener((d) => { if (d.reason === 'install') chrome.runtime.openOptionsPage(); });
