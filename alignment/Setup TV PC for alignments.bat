@echo off
REM ============================================================
REM  Spraggins - set up the TV computer for Hunter alignments
REM  Double-click this on the TV computer (from the USB drive is fine).
REM  Keep tv-alignment-helper.ps1 in the same folder as this file.
REM  It does README "TV computer" steps 1-4 for you:
REM    - makes C:\AlignInbox and shares it as "AlignInbox"
REM    - copies the helper to C:\Spraggins
REM    - starts the helper with Windows, and starts it now
REM    - checks it is running and shows this computer's name
REM ============================================================

REM --- needs "Run as administrator" to share the folder: ask for it ---
net session >nul 2>&1
if errorlevel 1 (
  echo Asking Windows for permission to set things up...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

if not exist "%~dp0tv-alignment-helper.ps1" (
  echo.
  echo  tv-alignment-helper.ps1 is missing. It must be in the same folder as this file.
  echo.
  pause
  exit /b 1
)

echo.
echo [1/5] Making the folders...
if not exist "C:\AlignInbox" mkdir "C:\AlignInbox"
if not exist "C:\Spraggins" mkdir "C:\Spraggins"

echo [2/5] Sharing C:\AlignInbox as \\%COMPUTERNAME%\AlignInbox ...
icacls "C:\AlignInbox" /grant "*S-1-1-0:(OI)(CI)M" >nul
net share AlignInbox /delete /y >nul 2>&1
net share AlignInbox=C:\AlignInbox /GRANT:Everyone,CHANGE >nul
if errorlevel 1 (echo     !! Could not share the folder.) else (echo     Shared.)
REM file sharing through the firewall, on private (shop) networks only
netsh advfirewall firewall set rule group="File and Printer Sharing" profile=private new enable=Yes >nul 2>&1

echo [3/5] Copying the helper to C:\Spraggins ...
REM stop an older copy that may be running so it can be replaced
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like '*tv-alignment-helper.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
copy /y "%~dp0tv-alignment-helper.ps1" "C:\Spraggins\tv-alignment-helper.ps1" >nul

echo [4/5] Starting the helper with Windows, and starting it now...
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('C:\ProgramData\Microsoft\Windows\Start Menu\Programs\StartUp\Alignment helper.lnk'); $s.TargetPath='powershell.exe'; $s.Arguments='-WindowStyle Hidden -ExecutionPolicy Bypass -File \"C:\Spraggins\tv-alignment-helper.ps1\"'; $s.WindowStyle=7; $s.Save()"
start "" /min powershell.exe -WindowStyle Hidden -ExecutionPolicy Bypass -File "C:\Spraggins\tv-alignment-helper.ps1"
timeout /t 4 /nobreak >nul

echo [5/5] Checking...
powershell -NoProfile -Command "try { $r = Invoke-RestMethod http://127.0.0.1:8770/ping -TimeoutSec 5; if ($r.ok) { Write-Host '    Helper is running.' -ForegroundColor Green } } catch { Write-Host '    !! Helper did not answer. Restart the computer and open http://127.0.0.1:8770/ping in Chrome.' -ForegroundColor Red }"
powershell -NoProfile -Command "Get-NetConnectionProfile | ForEach-Object { if ($_.NetworkCategory -eq 'Public') { Write-Host ('    !! The network \"' + $_.Name + '\" is set to Public, so the Hunter computer cannot reach the folder.') -ForegroundColor Yellow; Write-Host '       Fix: Settings > Network and internet > (your network) > Properties > Private network.' -ForegroundColor Yellow } }"

echo.
echo ============================================================
echo  DONE.  This computer's name is:   %COMPUTERNAME%
echo  On the Hunter computer the inbox is:   \\%COMPUTERNAME%\AlignInbox
echo  (write that down - it goes in "Send alignment to Tekmetric.bat")
echo.
echo  Still to do by hand on this computer:
echo   1. Tampermonkey icon - Toolkit settings - tick "Alignment results (TV PC only)"
echo      (or pick the TV PC preset) - Save and reload.
echo   2. Open a SECOND Chrome tab at:
echo      https://shop.tekmetric.com/admin/shop/10130/repair-orders#alignment-tab
echo      (Tyler: 12649 instead of 10130). Leave it open behind the TV tab.
echo   3. chrome://settings/performance - "Always keep these sites active"
echo      - Add - shop.tekmetric.com
echo ============================================================
echo.
pause
