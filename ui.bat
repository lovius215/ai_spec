@echo off
setlocal

where node >nul 2>nul
if errorlevel 1 (
  echo [Error] Node.js is not installed. Node.js ^>= 18 is required.
  echo Please install Node.js LTS:
  echo   - Download: https://nodejs.org/
  echo   - Winget:   winget install OpenJS.NodeJS.LTS
  exit /b 1
)

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]" 2^>nul') do set NODE_MAJOR=%%v
if "%NODE_MAJOR%"=="" set NODE_MAJOR=0
if %NODE_MAJOR% LSS 18 (
  echo [Error] Node.js ^>= 18 is required. Please upgrade from https://nodejs.org/
  exit /b 1
)

node "%~dp0bin\sa-spec.js" ui %*
exit /b %errorlevel%
