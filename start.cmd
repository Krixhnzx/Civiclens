@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Error: Node.js 24 or newer is required.
  echo Install Node.js and reopen this window.
  pause
  exit /b 1
)

where python >nul 2>nul
if errorlevel 1 (
  if not defined CIVIC_PYTHON (
    echo Warning: Python was not found. Image quality checks will be unavailable.
  )
) else (
  set "CIVIC_PYTHON=python"
)

if not exist "frontend\dist\index.html" (
  echo Building CivicLens frontend...
  call npm.cmd ci --prefix frontend
  if errorlevel 1 (
    echo Error: Frontend dependencies could not be installed.
    pause
    exit /b 1
  )
  call npm.cmd --prefix frontend run build
  if errorlevel 1 (
    echo Error: Frontend build failed.
    pause
    exit /b 1
  )
)

echo Starting CivicLens at http://127.0.0.1:3000
node server.mjs
pause
