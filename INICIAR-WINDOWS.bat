@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Instale o Node.js 24 LTS em https://nodejs.org/
 pause
 exit /b
)
echo Mantenha esta janela aberta. Abra http://localhost:3000/ceo
if exist .env (
 node --env-file-if-exists=.env server.js
) else (
 node server.js
)
pause
