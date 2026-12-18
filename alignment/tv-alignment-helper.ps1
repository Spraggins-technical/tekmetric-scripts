<#
  Spraggins - TV computer alignment helper                                            version 1.0
  Runs in the background on the TV computer (started from the Windows Startup folder).
  - Watches C:\AlignInbox (shared on the network as "AlignInbox"; the Hunter computer drops PDFs there).
  - Lets the Tampermonkey script "Tekmetric - Alignment Results" read those PDFs, on this computer only:
      http://127.0.0.1:8770/list                     -> the waiting PDFs (JSON)
      http://127.0.0.1:8770/file?name=<file>         -> one PDF
      http://127.0.0.1:8770/done?name=<file>&result=ok|problem&note=<text>
                                                     -> moves it to C:\AlignInbox\Done or \Problem and logs it
  Nothing outside this computer can reach it (127.0.0.1 only). Log: C:\AlignInbox\helper.log
#>
param([string]$Inbox = 'C:\AlignInbox', [int]$Port = 8770)
$ErrorActionPreference = 'Continue'

foreach ($d in @($Inbox, "$Inbox\Done", "$Inbox\Problem")) { if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d | Out-Null } }
$Log = Join-Path $Inbox 'helper.log'
function Write-Log($t) { try { Add-Content -Path $Log -Value ("{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $t) } catch {} }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
try { $listener.Start() } catch { Write-Log "Could not start on port $Port (already running?): $($_.Exception.Message)"; exit 1 }
Write-Log "Helper started"

function Send-Reply($ctx, [int]$code, [string]$type, [byte[]]$bytes) {
  try {
    $ctx.Response.StatusCode = $code
    $ctx.Response.ContentType = $type
    $ctx.Response.Headers['Cache-Control'] = 'no-store'
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } catch {} finally { try { $ctx.Response.Close() } catch {} }
}
function Send-Json($ctx, [int]$code, $obj) {
  Send-Reply $ctx $code 'application/json; charset=utf-8' ([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $obj -Depth 4 -Compress)))
}
# a file name from the request, only if it is a PDF sitting right in the inbox (no folders, no tricks)
function Get-InboxFile($name) {
  if (-not $name) { return $null }
  $leaf = [IO.Path]::GetFileName($name)
  if ($leaf -ne $name -or $leaf -notmatch '\.pdf$') { return $null }
  $p = Join-Path $Inbox $leaf
  if (Test-Path -LiteralPath $p -PathType Leaf) { return $p } else { return $null }
}

while ($listener.IsListening) {
  try { $ctx = $listener.GetContext() } catch { break }
  try {
    $q = $ctx.Request.QueryString
    switch ($ctx.Request.Url.AbsolutePath) {
      '/list' {
        $files = @(Get-ChildItem -Path $Inbox -Filter *.pdf -File | Sort-Object LastWriteTime |
          ForEach-Object { [pscustomobject]@{ name = $_.Name; size = $_.Length; time = $_.LastWriteTime.ToString('s') } })
        Send-Json $ctx 200 @{ ok = $true; files = $files }
      }
      '/file' {
        $p = Get-InboxFile $q['name']
        if ($p) { Send-Reply $ctx 200 'application/pdf' ([IO.File]::ReadAllBytes($p)) } else { Send-Json $ctx 404 @{ ok = $false; error = 'not found' } }
      }
      '/done' {
        $p = Get-InboxFile $q['name']
        if (-not $p) { Send-Json $ctx 404 @{ ok = $false; error = 'not found' }; break }
        $to = if ($q['result'] -eq 'ok') { "$Inbox\Done" } else { "$Inbox\Problem" }
        $dest = Join-Path $to ([IO.Path]::GetFileName($p))
        if (Test-Path -LiteralPath $dest) { $dest = Join-Path $to ("{0:yyyyMMdd-HHmmss}_{1}" -f (Get-Date), [IO.Path]::GetFileName($p)) }
        Move-Item -LiteralPath $p -Destination $dest -Force
        Write-Log ("{0}  {1}  {2}" -f $q['result'], [IO.Path]::GetFileName($p), $q['note'])
        Send-Json $ctx 200 @{ ok = $true }
      }
      '/ping' { Send-Json $ctx 200 @{ ok = $true; version = '1.0' } }
      default { Send-Json $ctx 404 @{ ok = $false; error = 'unknown' } }
    }
  } catch {
    Write-Log "Error: $($_.Exception.Message)"
    try { Send-Json $ctx 500 @{ ok = $false; error = 'helper error' } } catch {}
  }
}
