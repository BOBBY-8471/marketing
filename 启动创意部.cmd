@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 24.14 or newer is required.
  pause
  exit /b 1
)
if not exist "node_modules\tsx\dist\cli.mjs" (
  call npm.cmd ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node scripts\launch.mjs
if errorlevel 1 pause
