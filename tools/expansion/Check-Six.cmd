@echo off
setlocal
cd /d "%~dp0"
if not exist "Studio-Content\Studio-NPCs.tsv" (
 echo Install Station-Live.json in Game content first.
 pause
 exit /b 1
)
if "%~1"=="" (
 echo Drag the North American Disc 1 BIN onto Check-Six.cmd.
 echo Requires Python 3.10 or later with the py launcher.
 pause
 exit /b 1
)
set "PE_STUDIO_TEST_EXE=%CD%\parasite-eve-pc.exe"
set "PE_TEST_STATION_SLOPE=1"
set "RUN=Six-Test-%RANDOM%-%RANDOM%"
py -3 checks\studio_arena_fresh.py "%~f1" Studio-Content "%RUN%" 6
set "RESULT=%ERRORLEVEL%"
echo Test exit code %RESULT%. Logs are in %RUN%\play.
pause
exit /b %RESULT%
