@echo off
rem Double-click to start the whole project. All logic is in scripts/start-local.mjs.
title IT LIVE ACADEMY 3D
cd /d "%~dp0"
where node >nul 2>nul || (
  echo XATO: Node.js topilmadi. Node.js 26 LTS ni ornating: https://nodejs.org
  pause
  exit /b 1
)
node scripts\start-local.mjs %*
if errorlevel 1 pause
