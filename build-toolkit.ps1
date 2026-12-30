<#
  Builds spraggins-toolkit.user.js from the separate tekmetric-*.user.js scripts.

  Run it after changing any separate script (from this folder, in PowerShell):
      powershell -ExecutionPolicy Bypass -File .\build-toolkit.ps1
  It raises the toolkit's @version by 0.1 each time (or pass -Version 2.0).
  Each feature's code is copied in unchanged, in its own section, and only runs when it's ticked
  in "Toolkit settings" (Tampermonkey icon) on that computer.
#>
param([string]$Version = '')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$out  = Join-Path $root 'spraggins-toolkit.user.js'
$raw  = 'https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/spraggins-toolkit.user.js'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# id, file, name shown in settings, where it can run (admin = /admin/shop/ pages, tek = any Tekmetric page, tires = also the tire sites)
# with = also on whenever that other feature is ticked (so a computer set up before the feature existed gets it)
$features = @(
  @{ id='followup';   file='tekmetric-follow-up.user.js';             name='Follow Up';             where='admin' },
  @{ id='review';     file='tekmetric-review-request.user.js';        name='Review';                where='admin' },
  @{ id='tires';      file='tekmetric-tire-lookup.user.js';           name='Tires';                 where='tires' },
  @{ id='tire2est';   file='tekmetric-tire-to-estimate.user.js';      name='Tire to Estimate (on with Tires)'; where='tires'; with='tires' },
  @{ id='bglpp';      file='tekmetric-bg-lpp.user.js';                name='BG LPP';                where='admin' },
  @{ id='oil';        file='tekmetric-oil-sticker.user.js';           name='Oil Sticker – send button (any PC)'; where='admin' },
  @{ id='printer';    file='tekmetric-sticker-printer.user.js';       name='Oil Sticker – PRINTER (DYMO PC only)'; where='tek' },
  @{ id='alignment';  file='tekmetric-alignment.user.js';            name='Alignment button (Hunter PC)'; where='admin' },
  @{ id='nudges';     file='tekmetric-advisor-nudges.user.js';        name='Advisor Nudges';        where='admin' },
  @{ id='techhours';  file='tekmetric-tech-board-hours.user.js';      name='Tech Board Hours';      where='admin' },
  @{ id='inspection'; file='tekmetric-inspection-helper.user.js';     name='Inspection Helper';     where='admin' },
  @{ id='tvmode';     file='tekmetric-tv-mode.user.js';               name='TV Mode';               where='admin' },
  @{ id='announcer';  file='tekmetric-new-vehicle-announcer.user.js'; name='New Vehicle Announcer'; where='admin' },
  @{ id='sheetann';   file='tekmetric-sheet-announcer.user.js';       name='Sheet Announcer';       where='tek'   },
  @{ id='statusann';  file='tekmetric-status-announcer.user.js';      name='RO Status Announcer (Q/C, Finished checking)'; where='admin' },
  @{ id='apptrem';    file='tekmetric-appt-reminders.user.js';        name='Appointment Reminders (on with Follow Up)'; where='admin'; with='followup' },
  @{ id='payroll';    file='tekmetric-payroll-tally.user.js';         name='Payroll Tally';         where='admin' }
)

# ---- version ----
if (-not $Version) {
  $Version = '1.0'
  if (Test-Path $out) {
    $m = [regex]::Match([IO.File]::ReadAllText($out), '//\s*@version\s+(\d+)\.(\d+)')
    if ($m.Success) { $Version = "$($m.Groups[1].Value).$([int]$m.Groups[2].Value + 1)" }
  }
}

# ---- read each script, split header / body, collect @grant @connect @require ----
$grants = New-Object System.Collections.Generic.List[string]
$connects = New-Object System.Collections.Generic.List[string]
$requires = New-Object System.Collections.Generic.List[string]
$grants.Add('GM_registerMenuCommand')
$sections = New-Object System.Text.StringBuilder
foreach ($f in $features) {
  $text = [IO.File]::ReadAllText((Join-Path $root $f.file), $utf8) -replace "`r`n", "`n"
  $hm = [regex]::Match($text, '(?s)// ==UserScript==\n(.*?)// ==/UserScript==\n')
  if (-not $hm.Success) { throw "No ==UserScript== header in $($f.file)" }
  $head = $hm.Groups[1].Value
  $body = $text.Substring($hm.Index + $hm.Length).TrimEnd()
  $ver = [regex]::Match($head, '@version\s+(\S+)').Groups[1].Value
  foreach ($line in $head -split "`n") {
    $lm = [regex]::Match($line, '^//\s*@(grant|connect|require)\s+(\S+)')
    if (-not $lm.Success) { continue }
    $list = @{ grant = $grants; connect = $connects; require = $requires }[$lm.Groups[1].Value]
    $v = $lm.Groups[2].Value
    if ($v -ne 'none' -and -not $list.Contains($v)) { $list.Add($v) }
  }
  [void]$sections.Append(@"


// #############################################################################################
// ##  $($f.name)  —  from $($f.file) v$ver (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('$($f.id)', function () {
$body
});
"@)
}

$pad = { param($k) ('// @' + $k).PadRight(18) }
$meta = New-Object System.Text.StringBuilder
foreach ($r in $requires) { [void]$meta.Append((& $pad 'require') + $r + "`n") }
foreach ($g in $grants)   { [void]$meta.Append((& $pad 'grant')   + $g + "`n") }
foreach ($c in $connects) { [void]$meta.Append((& $pad 'connect') + $c + "`n") }

$featJs = ($features | ForEach-Object { "    { id: '$($_.id)', name: '$($_.name)', where: '$($_.where)'$(if ($_.with) { ", with: '$($_.with)'" }) }" }) -join ",`n"

$loader = @'
// ==UserScript==
// @name          Spraggins Toolkit (all Tekmetric add-ons in one)
// @namespace     spraggins-auto-repair
// @version       __VERSION__
// @description   Every Spraggins Tekmetric add-on in one script. Tampermonkey icon -> "Toolkit settings" to tick which ones this computer uses (Advisor, Tech, TV PC, Announcer PC, Payroll presets).
// @match         https://shop.tekmetric.com/*
// @match         https://shop.usautoforce.com/*
// @match         https://order.ntw.com/*
__META__// @run-at        document-idle
// @updateURL     __RAW__
// @downloadURL   __RAW__
// ==/UserScript==

/*
  SPRAGGINS TOOLKIT — how to use
  - Install this ONE script instead of the separate ones. Then remove (or turn off) the separate scripts on that
    computer for anything ticked here, or that feature runs twice.
  - Tampermonkey icon -> "Toolkit settings": tick the features this computer uses, or click a preset
    (Advisor, Tech, TV PC, Announcer PC, Payroll), then "Save and reload". The first time, the settings open by themselves.
  - The choice is saved on this computer only (this Chrome profile).
  - Each feature below is a copy of its separate script, unchanged. DON'T edit the sections here:
    change the separate tekmetric-*.user.js script (raise its @version), then run build-toolkit.ps1,
    which rebuilds this file and raises its version.

  UPDATES:
  - 1.0  First version: all 13 scripts in one, with "Toolkit settings" and role presets.
  - 1.2  Added "Alignment results (TV PC only)" (also in the TV PC preset).
  - 1.4  Alignment is now a "📐 Alignment" button on the Hunter PC (new "Hunter PC" preset; no longer in TV PC).
  - 1.5  Added "Tire to Estimate" (Advisor preset).
  - 1.7  "Tire to Estimate" turns on by itself wherever "Tires" is ticked.
  - 1.9  Added "RO Status Announcer" (its own checkbox, not in any preset).
  - later versions: rebuilt from the separate scripts (see each section's "from ... vX" line).
*/

const SAR_TOOLKIT = (function () {
  'use strict';
  const KEY = 'sar-toolkit-features';
  const FEATURES = [
__FEATURES__
  ];
  const PRESETS = [
    { name: 'Advisor',      ids: ['followup', 'review', 'tires', 'tire2est', 'bglpp', 'oil', 'nudges', 'techhours', 'apptrem'] },
    { name: 'Tech',         ids: ['inspection', 'oil'] },
    { name: 'TV PC',        ids: ['tvmode', 'printer'] },
    { name: 'Hunter PC',    ids: ['alignment'] },
    { name: 'Announcer PC', ids: ['announcer', 'sheetann'] },
    { name: 'Payroll',      ids: ['payroll'] },
  ];

  const top = window.top === window;
  const onTek = location.hostname === 'shop.tekmetric.com';
  const onAdmin = onTek && /^\/admin\/shop\//.test(location.pathname);
  const onTireSite = /(^|\.)usautoforce\.com$|(^|\.)ntw\.com$/.test(location.hostname);

  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : null; } catch { return null; } };
  const ticked = load() || [];

  function allowed(id) {
    const f = FEATURES.find((x) => x.id === id);
    if (!f || !top) return false;
    if (f.where === 'tires' && onTireSite) return true;   // only fills the size box when opened from the Tires button
    if (!ticked.includes(id) && !(f.with && ticked.includes(f.with))) return false;
    return f.where === 'tek' ? onTek : onAdmin;
  }

  function run(id, fn) {
    if (!allowed(id)) return;
    try { fn(); } catch (e) { console.error('[Spraggins Toolkit] ' + id + ' stopped:', e); }
  }

  // ---------- settings window ----------
  function openSettings() {
    if (document.getElementById('sar-tk-settings')) return;
    const css = `
      #sar-tk-settings { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.45);
        display: flex; align-items: center; justify-content: center; font: 14px/1.4 Arial, sans-serif; color: #222; }
      #sar-tk-settings .box { background: #fff; border-radius: 10px; padding: 18px 20px; width: 380px; max-height: 90vh;
        overflow: auto; box-shadow: 0 10px 40px rgba(0,0,0,.35); }
      #sar-tk-settings h2 { margin: 0 0 4px; font-size: 18px; }
      #sar-tk-settings .sub { color: #666; font-size: 12px; margin-bottom: 12px; }
      #sar-tk-settings .presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
      #sar-tk-settings button { border: 1px solid #bbb; background: #f4f4f4; border-radius: 6px; padding: 5px 10px;
        cursor: pointer; font: inherit; color: #222; }
      #sar-tk-settings button:hover { background: #e8e8e8; }
      #sar-tk-settings button.go { background: #1565c0; border-color: #1565c0; color: #fff; }
      #sar-tk-settings label { display: flex; align-items: center; gap: 8px; padding: 3px 0; cursor: pointer; }
      #sar-tk-settings .row { display: flex; justify-content: space-between; gap: 8px; margin-top: 14px; }
      #sar-tk-settings .note { font-size: 12px; color: #8a4b00; background: #fff4e0; border-radius: 6px; padding: 6px 8px; margin-top: 10px; }`;
    const wrap = document.createElement('div');
    wrap.id = 'sar-tk-settings';
    wrap.innerHTML = `<style>${css}</style><div class="box">
      <h2>Spraggins Toolkit</h2>
      <div class="sub">Pick what this computer uses. Saved on this computer only.</div>
      <div class="presets">${PRESETS.map((p, i) => `<button data-p="${i}" title="Tick only: ${p.ids.map((id) => FEATURES.find((f) => f.id === id).name).join(', ')}">${p.name}</button>`).join('')}</div>
      <div class="list">${FEATURES.map((f) => `<label><input type="checkbox" value="${f.id}"${ticked.includes(f.id) || (f.with && ticked.includes(f.with)) ? ' checked' : ''}> ${f.name}</label>`).join('')}</div>
      <div class="note">If this computer still has the old separate script for a ticked feature, remove it in Tampermonkey, or that feature runs twice.</div>
      <div class="row"><button data-a="none">Untick all</button><span><button data-a="cancel">Cancel</button> <button class="go" data-a="save">Save and reload</button></span></div>
    </div>`;
    const boxes = () => [...wrap.querySelectorAll('input[type=checkbox]')];
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === wrap) { wrap.remove(); return; }
      if (!b) return;
      if (b.dataset.p) { const ids = PRESETS[+b.dataset.p].ids; boxes().forEach((c) => { c.checked = ids.includes(c.value); }); return; }
      if (b.dataset.a === 'none') boxes().forEach((c) => { c.checked = false; });
      if (b.dataset.a === 'cancel') wrap.remove();
      if (b.dataset.a === 'save') {
        localStorage.setItem(KEY, JSON.stringify(boxes().filter((c) => c.checked).map((c) => c.value)));
        location.reload();
      }
    });
    document.body.appendChild(wrap);
  }

  if (top && onTek) {
    if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('Toolkit settings', openSettings);
    if (!load() && onAdmin) openSettings();   // first time on this computer: ask which features to use
  }

  return { run, openSettings, ticked, FEATURES, PRESETS };
})();
'@

$loader = $loader.Replace('__VERSION__', $Version).Replace('__META__', $meta.ToString()).Replace('__RAW__', $raw).Replace('__FEATURES__', $featJs)
$all = ($loader + $sections.ToString() + "`n") -replace "`n", "`r`n"
[IO.File]::WriteAllText($out, $all, $utf8)
Write-Host "Built spraggins-toolkit.user.js  v$Version  ($($features.Count) features)"
