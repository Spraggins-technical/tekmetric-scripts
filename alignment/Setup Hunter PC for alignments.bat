@echo off
REM ============================================================
REM  Spraggins - set up the Hunter (WinAlign) computer for alignments
REM  Run "Setup TV PC for alignments" on the TV computer FIRST - it shows the TV computer's name.
REM  Then double-click this on the Hunter computer (from the USB drive is fine).
REM  Keep "Send alignment to Tekmetric.bat" in the same folder as this file.
REM  No administrator rights needed. It:
REM    - asks for the TV computer's name
REM    - makes C:\Alignments (where WinAlign PDFs are saved)
REM    - copies the send button to C:\Spraggins, pointed at \\<TV name>\AlignInbox
REM    - puts "Send alignment to Tekmetric" on the desktop
REM    - checks this computer can reach the TV computer's folder
REM ============================================================
setlocal
title Set up the Hunter computer for alignments

if not exist "%~dp0Send alignment to Tekmetric.bat" (
  echo.
  echo  "Send alignment to Tekmetric.bat" is missing. It must be in the same folder as this file.
  echo.
  pause
  exit /b 1
)

echo.
echo  Type the TV computer's name. The TV setup showed it at the end,
echo  for example  SHOP-TV   or   \\SHOP-TV\AlignInbox
echo.
set "TV="
set /p "TV=TV computer name: "
if not defined TV (echo  No name typed - nothing was changed. & pause & exit /b 1)
REM accept "\\NAME\AlignInbox", "\\NAME" or "NAME"
for /f "tokens=1 delims=\" %%A in ("%TV%") do set "TV=%%A"
set "TV=%TV: =%"
set "SHARE=\\%TV%\AlignInbox"

echo.
echo [1/4] Making the folders...
if not exist "C:\Alignments" mkdir "C:\Alignments"
if not exist "C:\Alignments\Sent" mkdir "C:\Alignments\Sent"
if not exist "C:\Spraggins" mkdir "C:\Spraggins"

echo [2/4] Copying the send button (sends to %SHARE%)...
set "SAR_SHARE=%SHARE%"
powershell -NoProfile -Command "$t = Get-Content -LiteralPath '%~dp0Send alignment to Tekmetric.bat'; $t = $t -replace '^set \"DEST=.*\"$', ('set \"DEST=' + $env:SAR_SHARE + '\"'); Set-Content -LiteralPath 'C:\Spraggins\Send alignment to Tekmetric.bat' -Value $t -Encoding ASCII; if (-not (Select-String -LiteralPath 'C:\Spraggins\Send alignment to Tekmetric.bat' -SimpleMatch -Pattern ('set \"DEST=' + $env:SAR_SHARE + '\"'))) { exit 1 }"
if errorlevel 1 (echo     !! Could not set the TV computer's name in the send button. & pause & exit /b 1)

echo [3/4] Putting "Send alignment to Tekmetric" on the desktop...
powershell -NoProfile -Command "$d = [Environment]::GetFolderPath('Desktop'); $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d 'Send alignment to Tekmetric.lnk')); $s.TargetPath = 'C:\Spraggins\Send alignment to Tekmetric.bat'; $s.WorkingDirectory = 'C:\Spraggins'; $s.IconLocation = 'shell32.dll,146'; $s.Save()"

echo [4/4] Checking this computer can reach %SHARE% ...
call :test
if not errorlevel 1 goto ok
echo.
echo     Can't reach it yet. A folder window will open now.
echo     If Windows asks for a username and password, type the TV computer's
echo     Windows login (user name like  %TV%\name ) and tick "Remember my credentials".
echo     If it says the computer can't be found: check the TV computer is on, that the
echo     TV setup finished, and that both computers' network is set to Private.
start "" explorer "%SHARE%"
echo.
echo     When the folder has opened (or you've fixed it), press a key to check again.
pause >nul
call :test
if not errorlevel 1 goto ok
echo.
echo     !! Still can't send to %SHARE%.
echo        The button is set up; it will work once the TV computer's folder can be reached.
goto end

:ok
echo     OK - this computer can send to the TV computer.

:end
echo.
echo ============================================================
echo  DONE.  Every alignment from now on:
echo   1. In WinAlign print the Before / Current measurements page to
echo      "Microsoft Print to PDF" and save it in  C:\Alignments
echo      (the first time, browse to C:\Alignments - Windows remembers it after that)
echo   2. Double-click "Send alignment to Tekmetric" on the desktop.
echo   3. Watch the shop TV for "Alignment added to RO ...".
echo ============================================================
echo.
pause
exit /b 0

REM --- can we write to the TV computer's folder? (a .txt test file; the TV ignores anything but PDFs) ---
:test
if not exist "%SHARE%\" exit /b 1
echo test> "%SHARE%\setup-test-%COMPUTERNAME%.txt" 2>nul || exit /b 1
del "%SHARE%\setup-test-%COMPUTERNAME%.txt" >nul 2>&1
exit /b 0
