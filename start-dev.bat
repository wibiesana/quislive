@echo off
title QuisLive Dev Launcher
echo Starting QuisLive Backend and Frontend...

start "QuisLive Backend (Port 8085)" cmd /k "cd /d "%~dp0backend" && padiBase.exe serve"
start "QuisLive Frontend (Vite Dev)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo Both servers launched in separate windows.
