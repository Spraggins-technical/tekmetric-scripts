// Options page = the Toolkit's old "Toolkit settings" window (same presets, same checkboxes).
'use strict';
const KEY = 'sar-toolkit-features';
const $ = (id) => document.getElementById(id);
const nameOf = (id) => (SAR_FEATURES.find((f) => f.id === id) || { name: id }).name;

function el(tag, props, kids) {
  const e = Object.assign(document.createElement(tag), props || {});
  (kids || []).forEach((k) => e.append(k));
  return e;
}

SAR_PRESETS.forEach((p) => {
  $('presets').append(el('button', { textContent: p.name, title: 'Tick only: ' + p.ids.map(nameOf).join(', '),
    onclick: () => boxes().forEach((c) => { c.checked = p.ids.includes(c.value); }) }));
});
SAR_FEATURES.forEach((f) => {
  $('list').append(el('label', {}, [el('input', { type: 'checkbox', value: f.id }), ' ' + f.name]));
});
const boxes = () => [...document.querySelectorAll('#list input[type=checkbox]')];

$('ver').textContent = chrome.runtime.getManifest().version;

chrome.storage.local.get(KEY, (all) => {
  const ticked = Array.isArray(all[KEY]) ? all[KEY] : null;
  $('first').hidden = !!ticked;
  const t = ticked || [];
  boxes().forEach((c) => {
    const f = SAR_FEATURES.find((x) => x.id === c.value);
    c.checked = t.includes(f.id) || !!(f.with && t.includes(f.with));
  });
});

$('none').onclick = () => boxes().forEach((c) => { c.checked = false; });
$('save').onclick = () => {
  const ids = boxes().filter((c) => c.checked).map((c) => c.value);
  chrome.storage.local.set({ [KEY]: ids }, () => {
    $('first').hidden = true;
    chrome.runtime.sendMessage({ type: 'reload-pages' }, (n) => {
      $('msg').textContent = `✔ Saved${n ? ` — ${n} Tekmetric/tire tab${n === 1 ? '' : 's'} reloaded` : ''}.`;
    });
  });
};
