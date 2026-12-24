@echo off
setlocal
if not exist "%~dp0parasite-eve-pc.exe" (
 echo Copy Start-Live.cmd beside parasite-eve-pc.exe in your mod-enabled PC port, then run it there.
 pause
 exit /b 1
)
if not defined PE_STUDIO_FIELDS if exist "%~dp0Studio-Content\fields\" set "PE_STUDIO_FIELDS=%~dp0Studio-Content\fields"
if not defined PE_STUDIO_ROOMS if exist "%~dp0Studio-Content\Studio-Rooms.tsv" set "PE_STUDIO_ROOMS=%~dp0Studio-Content\Studio-Rooms.tsv"
if not defined PE_STUDIO_NPCS if exist "%~dp0Studio-Content\Studio-NPCs.tsv" set "PE_STUDIO_NPCS=%~dp0Studio-Content\Studio-NPCs.tsv"
if not defined PE_STUDIO_DOORS if exist "%~dp0Studio-Content\Studio-Doors.tsv" set "PE_STUDIO_DOORS=%~dp0Studio-Content\Studio-Doors.tsv"
if not defined PE_STUDIO_ENEMIES if exist "%~dp0Studio-Content\Studio-Battles.tsv" set "PE_STUDIO_ENEMIES=%~dp0Studio-Content\Studio-Battles.tsv"
set "PE_DEBUG_CONTROL=%USERPROFILE%\.pe-studio-live"
if not exist "%PE_DEBUG_CONTROL%" mkdir "%PE_DEBUG_CONTROL%"
cd /d "%~dp0"
"parasite-eve-pc.exe"
