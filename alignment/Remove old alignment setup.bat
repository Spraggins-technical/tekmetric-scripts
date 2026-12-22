@echo off
REM ============================================================
REM  Spraggins - remove the OLD alignment setup (version 1: shared folder + helper)
REM  The alignment is now a "Alignment" button in Tekmetric on the Hunter computer,
REM  so none of this is needed any more. Run this on the TV computer AND on the
REM  Hunter computer if "Setup ... for alignments" was run there. Safe to run twice.
REM  It removes:
REM    - the "AlignInbox" network share and the helper (TV computer)
REM    - the "Alignment helper" startup shortcut and C:\Spraggins\tv-alignment-helper.ps1
REM    - the "Send alignment to Tekmetric" desktop button and C:\Spraggins copy (Hunter computer)
REM  It KEEPS C:\Alignments (the Hunter computer still saves printouts there) and
REM  C:\AlignInbox if it still has files in it.
REM ============================================================

net session >nul 2>&1
if errorlevel 1 (
  echo Asking Windows for permission...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo.
echo Stopping the old helper (if running)...
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like '*tv-alignment-helper.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"

echo Removing the AlignInbox share (if there)...
net share AlignInbox /delete /y >nul 2>&1

echo Removing the startup shortcut and old files...
del /q "C:\ProgramData\Microsoft\Windows\Start Menu\Programs\StartUp\Alignment helper.lnk" >nul 2>&1
del /q "C:\Spraggins\tv-alignment-helper.ps1" >nul 2>&1
del /q "C:\Spraggins\Send alignment to Tekmetric.bat" >nul 2>&1
powershell -NoProfile -Command "foreach ($d in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'))) { Remove-Item -LiteralPath (Join-Path $d 'Send alignment to Tekmetric.lnk') -ErrorAction SilentlyContinue }"
REM remove folders only when they are empty
powershell -NoProfile -Command "foreach ($d in 'C:\AlignInbox','C:\Spraggins') { if ((Test-Path $d) -and -not (Get-ChildItem $d -Recurse -File -ErrorAction SilentlyContinue)) { Remove-Item $d -Recurse -Force } elseif (Test-Path $d) { Write-Host ('    Kept ' + $d + ' - it still has files in it.') } }"

echo.
echo  DONE. The old alignment setup is removed from this computer.
echo  (C:\Alignments was kept - the Hunter computer still saves printouts there.)
echo.
pause
