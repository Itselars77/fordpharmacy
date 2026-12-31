@echo off
rem Run once, on the shop computer
cd /d "%~dp0server"
if not exist .env (echo Create server\.env first. & pause & exit /b 1)
call npm install || goto failed
call npm run setup || goto failed
call npx prisma generate || goto failed
cd /d "%~dp0client"
call npm install || goto failed
call npx vite build || goto failed
echo Installed. Now double-click start.bat
pause
exit /b
:failed
echo Something failed. Take a photo of this window.
pause
