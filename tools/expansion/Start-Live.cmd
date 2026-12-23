@echo off
setlocal
if not exist "%~dp0parasite-eve-pc.exe" (
 echo Copy Start-Live.cmd beside parasite-eve-pc.exe in your mod-enabled PC port, then run it there.
 pause
 exit /b 1
)
set "PE_DEBUG_CONTROL=%USERPROFILE%\.pe-studio-live"
if not exist "%PE_DEBUG_CONTROL%" mkdir "%PE_DEBUG_CONTROL%"
cd /d "%~dp0"
"parasite-eve-pc.exe"
