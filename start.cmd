@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  "%ProgramFiles%\nodejs\node.exe" src\server.js
) else (
  node.exe src\server.js
)
