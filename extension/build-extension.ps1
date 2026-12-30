<#
  Builds the Chrome extension's features.js and toolkit.js from the separate tekmetric-*.user.js scripts.

  Run it after changing any separate script (from the repo folder, in PowerShell):
      powershell -ExecutionPolicy Bypass -File .\extension\build-extension.ps1
  The feature list and presets are read from build-toolkit.ps1, so there is one list for both.
  Each feature's code is copied in unchanged, like the Toolkit userscript. When anything changed, the
  extension's version in manifest.json goes up by one (or pass -Version 1.2.0).
#>
param([string]$Version = '')

$ErrorActionPreference = 'Stop'
$ext  = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $ext
$utf8 = New-Object System.Text.UTF8Encoding($false)
$q = { param($s) "'" + ($s -replace '\\', '\\' -replace "'", "\'") + "'" }

# ---- feature list + presets, taken from build-toolkit.ps1 ----
$tk = [IO.File]::ReadAllText((Join-Path $root 'build-toolkit.ps1'), $utf8)
$features = @([regex]::Matches($tk, "@\{\s*id='([^']+)';\s*file='([^']+)';\s*name='([^']+)';\s*where='([^']+)'(?:;\s*with='([^']+)')?\s*\}") | ForEach-Object {
  @{ id = $_.Groups[1].Value; file = $_.Groups[2].Value; name = $_.Groups[3].Value; where = $_.Groups[4].Value; with = $_.Groups[5].Value }
})
$presets = @([regex]::Matches($tk, "\{\s*name:\s*'([^']+)',\s*ids:\s*\[([^\]]*)\]\s*\}") | ForEach-Object {
  @{ name = $_.Groups[1].Value; ids = @([regex]::Matches($_.Groups[2].Value, "'([^']+)'") | ForEach-Object { $_.Groups[1].Value }) }
})
if ($features.Count -lt 1) { throw 'No features found in build-toolkit.ps1' }
if ($presets.Count -lt 1)  { throw 'No presets found in build-toolkit.ps1' }

$featJs = ($features | ForEach-Object {
  "  { id: $(& $q $_.id), name: $(& $q $_.name), where: $(& $q $_.where)$(if ($_.with) { ", with: $(& $q $_.with)" }) }" }) -join ",`n"
$presetJs = ($presets | ForEach-Object { "  { name: $(& $q $_.name), ids: [$(($_.ids | ForEach-Object { & $q $_ }) -join ', ')] }" }) -join ",`n"
$featuresFile = @"
// Made by build-extension.ps1 from build-toolkit.ps1 - don't edit here.
// Used by the content scripts (loader.js) and the Options page.
const SAR_FEATURES = [
$featJs
];
const SAR_PRESETS = [
$presetJs
];
"@

# ---- the features themselves ----
$sections = New-Object System.Text.StringBuilder
[void]$sections.Append("// Made by build-extension.ps1 from the separate tekmetric-*.user.js scripts - don't edit here.`n")
[void]$sections.Append("// Each section is its script copied unchanged; SAR_TOOLKIT.run (loader.js) only runs it where it's ticked.`n")
foreach ($f in $features) {
  $text = [IO.File]::ReadAllText((Join-Path $root $f.file), $utf8) -replace "`r`n", "`n"
  $hm = [regex]::Match($text, '(?s)// ==UserScript==\n(.*?)// ==/UserScript==\n')
  if (-not $hm.Success) { throw "No ==UserScript== header in $($f.file)" }
  $ver = [regex]::Match($hm.Groups[1].Value, '@version\s+(\S+)').Groups[1].Value
  foreach ($req in [regex]::Matches($hm.Groups[1].Value, '@require\s+(\S+)')) {
    $u = $req.Groups[1].Value
    if ($u -notmatch 'pdf-lib@1\.17\.1/dist/pdf-lib\.min\.js$|pdfjs-dist@3\.11\.174/build/pdf(\.worker)?\.min\.js$') {
      throw "$($f.file) needs $u - download it into extension\lib and add it to manifest.json (no remote code in the extension)."
    }
  }
  $body = $text.Substring($hm.Index + $hm.Length).TrimEnd()
  [void]$sections.Append(@"


// #############################################################################################
// ##  $($f.name)  -  from $($f.file) v$ver (copied unchanged)
// #############################################################################################
SAR_TOOLKIT.run('$($f.id)', function () {
$body
});
"@)
}
$toolkitFile = $sections.ToString() + "`n"

# ---- BG plan rules for the Options page ("Import BG plans"), copied unchanged from tekmetric-bg-lpp.user.js ----
$lppText = [IO.File]::ReadAllText((Join-Path $root 'tekmetric-bg-lpp.user.js'), $utf8) -replace "`r`n", "`n"
$rm = [regex]::Match($lppText, '(?s)\n[ \t]*// ===== BG plan rules[^\n]*\n(.*?)\n[ \t]*// ===== end BG plan rules =====')
if (-not $rm.Success) { throw 'No "BG plan rules" block in tekmetric-bg-lpp.user.js' }
$rulesFile = "// Made by build-extension.ps1 from tekmetric-bg-lpp.user.js (the `"BG plan rules`" block) - don't edit here.`n" +
  "// Used by the Options page (Import BG plans) and tests/bg-plans-test.html.`n'use strict';`n" + $rm.Groups[1].Value + "`n"

# ---- blank BG sheets go inside the extension (background.js answers BG LPP's GitHub download from these) ----
$bgOut = Join-Path $ext 'bg'
New-Item -ItemType Directory -Force $bgOut | Out-Null
$changed = $false
foreach ($pdf in Get-ChildItem (Join-Path $root 'bg') -Filter *.pdf) {
  $dest = Join-Path $bgOut $pdf.Name
  if (-not (Test-Path $dest) -or (Get-FileHash $dest).Hash -ne (Get-FileHash $pdf.FullName).Hash) { Copy-Item $pdf.FullName $dest -Force; $changed = $true }
}

# ---- every site a script talks to (@connect) must be allowed in manifest.json ----
$mfText = [IO.File]::ReadAllText((Join-Path $ext 'manifest.json'), $utf8)
$allowedHosts = @([regex]::Matches($mfText, '"https?://([^/"]+)/\*"') | ForEach-Object { $_.Groups[1].Value })
$notNeeded = @('raw.githubusercontent.com', 'googleusercontent.com')   # BG sheets are bundled; the sheet reads don't redirect there
foreach ($f in $features) {
  $head = [regex]::Match(([IO.File]::ReadAllText((Join-Path $root $f.file), $utf8)), '(?s)// ==UserScript==(.*?)// ==/UserScript==').Groups[1].Value
  foreach ($c in [regex]::Matches($head, '@connect\s+(\S+)')) {
    $h = $c.Groups[1].Value
    if ($notNeeded -notcontains $h -and $allowedHosts -notcontains $h) {
      Write-Warning "$($f.file) talks to $h, which manifest.json host_permissions doesn't allow. Add it (and to PRIVACY.md) or that feature can't reach it."
    }
  }
}

# ---- write, and raise the version if anything changed ----
foreach ($pair in @(@('features.js', $featuresFile), @('toolkit.js', $toolkitFile), @('bg-rules.js', $rulesFile))) {
  $p = Join-Path $ext $pair[0]
  $new = $pair[1] -replace "`r`n", "`n"
  $old = if (Test-Path $p) { [IO.File]::ReadAllText($p, $utf8) } else { '' }
  if ($old -ne $new) { [IO.File]::WriteAllText($p, $new, $utf8); $changed = $true }
}
$mfPath = Join-Path $ext 'manifest.json'
$mf = [IO.File]::ReadAllText($mfPath, $utf8)
$vm = [regex]::Match($mf, '"version"\s*:\s*"(\d+)\.(\d+)\.(\d+)"')
if (-not $vm.Success) { throw 'No "version": "x.y.z" in manifest.json' }
$cur = "$($vm.Groups[1].Value).$($vm.Groups[2].Value).$($vm.Groups[3].Value)"
if (-not $Version -and $changed) { $Version = "$($vm.Groups[1].Value).$($vm.Groups[2].Value).$([int]$vm.Groups[3].Value + 1)" }
if ($Version -and $Version -ne $cur) {
  $mf = $mf.Substring(0, $vm.Index) + "`"version`": `"$Version`"" + $mf.Substring($vm.Index + $vm.Length)
  [IO.File]::WriteAllText($mfPath, $mf, $utf8)
  $cur = $Version
}
Write-Host "Extension built: v$cur  ($($features.Count) features, $($presets.Count) presets)$(if (-not $changed) { ' - nothing changed' })"
