@echo off
rem ============================================================================================
rem  Spraggins - "Send alignment to Tekmetric"  (Hunter / WinAlign computer)       version 1.0
rem  Put a shortcut to this file on the desktop. After an alignment:
rem    1. In WinAlign, print the Before / Current measurements page to "Microsoft Print to PDF"
rem       and save it in C:\Alignments (any file name).
rem    2. Double-click "Send alignment to Tekmetric".
rem  Every PDF waiting in C:\Alignments is copied to the TV computer's AlignInbox folder, then
rem  moved to C:\Alignments\Sent so it is never sent twice. The TV computer does the rest.
rem ============================================================================================
setlocal EnableDelayedExpansion

rem ---------------- SETTINGS (change TV-PC to the TV computer's name) ----------------
set "SRC=C:\Alignments"
set "DEST=\\TV-PC\AlignInbox"
rem ------------------------------------------------------------------------------------

title Send alignment to Tekmetric
if not exist "%SRC%" mkdir "%SRC%"
if not exist "%SRC%\Sent" mkdir "%SRC%\Sent"

if not exist "%DEST%\" (
  echo.
  echo  Can't reach the TV computer folder:  %DEST%
  echo  Check the TV computer is on, then try again.
  echo.
  pause
  exit /b 1
)

set /a n=0
for %%F in ("%SRC%\*.pdf") do (
  set "stamp=%RANDOM%%RANDOM%"
  copy /y "%%~fF" "%DEST%\!stamp!_%%~nxF" >nul
  if errorlevel 1 (
    echo  Could not send %%~nxF
  ) else (
    move /y "%%~fF" "%SRC%\Sent\" >nul
    echo  Sent  %%~nxF
    set /a n+=1
  )
)

echo.
if %n%==0 (
  echo  No new alignment PDFs in %SRC%.
  echo  Print the alignment to "Microsoft Print to PDF" and save it there first.
  echo.
  pause
  exit /b 0
)
echo  Done - %n% alignment(s) sent. Watch the shop TV for "Alignment added to RO ...".
timeout /t 6 >nul
