<#
  Builds spraggins-tools.zip (in the repo folder) to upload to the Chrome Web Store.
      powershell -ExecutionPolicy Bypass -File .\extension\make-zip.ps1
  It runs build-extension.ps1 first, so the zip always has the latest scripts.
  Only the files the extension needs go in (not the .ps1 scripts or PRIVACY.md).
  The store needs a higher version than the last upload: build-extension.ps1 raises it when a script changed,
  or pass -Version 1.2.0 to set it.
#>
param([string]$Version = '')
$ErrorActionPreference = 'Stop'
$ext  = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $ext
$zip  = Join-Path $root 'spraggins-tools.zip'

& (Join-Path $ext 'build-extension.ps1') -Version $Version

$files = @('manifest.json', 'background.js', 'gm-shim.js', 'features.js', 'loader.js', 'toolkit.js', 'bg-rules.js',
  'options.html', 'options.js', 'options-bg.js', 'options-reminders.js', 'page-reader.js', 'options.css', 'popup.html', 'popup.js', 'privacy.html',
  'lib/pdf-lib.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js',
  'bg/BG_LPP_Gas_Delivery_Sheet.pdf', 'bg/BG_LPP_Diesel_Delivery_Sheet.pdf',
  'icon-16.png', 'icon-48.png', 'icon-128.png')
foreach ($f in $files) { if (-not (Test-Path (Join-Path $ext $f))) { throw "Missing extension\$f" } }

Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
if (Test-Path $zip) { Remove-Item $zip -Force }
$z = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  # forward slashes inside the zip (Windows PowerShell's Compress-Archive writes backslashes, which the store rejects)
  foreach ($f in $files) { [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, (Join-Path $ext $f), $f, 'Optimal') }
} finally { $z.Dispose() }
Write-Host ("Made {0}  ({1:N0} KB, {2} files)" -f $zip, ((Get-Item $zip).Length / 1KB), $files.Count)
