@echo off
title FORD PHARMACY - keep this window open
cd /d "%~dp0server"
set HOST=127.0.0.1
start "" /min cmd /c "timeout /t 4 >nul & start http://localhost:4000"
node --env-file=.env src/server.js
pause
