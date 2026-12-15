@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul 2>&1

set "PACKAGE_NAME=@loviusc/sa-spec"
set "SCRIPT_DIR=%~dp0"

echo [sa-spec] 開始解除安裝 (Windows)...

where npm >nul 2>&1
if %errorlevel% neq 0 (
    echo [錯誤] 未偵測到 npm，無法解除安裝 %PACKAGE_NAME%。
    pause
    exit /b 1
)

if exist "%SCRIPT_DIR%package.json" (
    findstr /R /C:"\"name\"[ \t]*:[ \t]*\"@loviusc/sa-spec\"" "%SCRIPT_DIR%package.json" >nul 2>&1
    if !errorlevel! equ 0 (
        pushd "%SCRIPT_DIR%"
        call npm unlink -g >nul 2>&1
        popd
    )
)

call npm uninstall -g %PACKAGE_NAME%
if errorlevel 1 (
    echo [錯誤] npm uninstall -g %PACKAGE_NAME% 執行失敗，請確認權限。
    pause
    exit /b 1
)

echo [完成] 已解除安裝 sa-spec！
pause
exit /b 0
