@echo off
setlocal
chcp 65001 >nul 2>&1

where node >nul 2>nul
if errorlevel 1 (
  echo [Error] Node.js is not installed. Node.js ^>= 18 is required.
  echo Please install Node.js LTS:
  echo   - Download: https://nodejs.org/
  echo   - Winget:   winget install OpenJS.NodeJS.LTS
  goto :fail
)

set NODE_MAJOR=0
for /f "delims=." %%v in ('node -p "process.versions.node" 2^>nul') do set NODE_MAJOR=%%v
echo %NODE_MAJOR%| findstr /r "^[0-9][0-9]*$" >nul || set NODE_MAJOR=0
if %NODE_MAJOR% LSS 18 (
  echo [Error] Node.js ^>= 18 is required. Please upgrade from https://nodejs.org/
  goto :fail
)

if exist "%~dp0bin\sa-spec.js" (
  node "%~dp0bin\sa-spec.js" ui %*
  set EXIT_CODE=%errorlevel%
) else (
  where sa-spec >nul 2>nul
  if errorlevel 1 (
    echo [Error] sa-spec CLI not found. Please run: npm install -g @loviusc/sa-spec
    goto :fail
  )
  sa-spec ui %*
  set EXIT_CODE=%errorlevel%
)
if not "%EXIT_CODE%"=="0" goto :fail
exit /b 0

:fail
echo %CMDCMDLINE% | find /i "/c" >nul && pause
exit /b 1
