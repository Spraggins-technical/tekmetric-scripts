// Spraggins Shop Tools — runs in the Tekmetric page's own JavaScript (manifest content_scripts "world": "MAIN").
// The toolkit runs walled off from the page and can't see Tekmetric's React data (e.g. the appointment behind each
// calendar box), and a <script> tag it adds doesn't run from there. So a script that needs that data sends its own
// small reader function here as text (event "sar-page-run", detail = JSON {key, code}); the reader answers with a
// CustomEvent named <key>. Nothing here talks to the network or stores anything.
(function () {
  if (window.top !== window) return;
  document.addEventListener('sar-page-run', (e) => {
    let d = null;
    try { d = JSON.parse(e.detail); } catch { return; }
    if (!d || typeof d.key !== 'string' || typeof d.code !== 'string') return;
    try { (new Function('return (' + d.code + ')'))()(d.key); }
    catch { document.dispatchEvent(new CustomEvent(d.key, { detail: 'null' })); }
  });
  document.documentElement.setAttribute('data-sar-page-run', '1');
})();
