@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul 2>&1

set "PACKAGE_NAME=@loviusc/sa-spec"
set "SCRIPT_DIR=%~dp0"

echo [sa-spec] 開始更新 (Windows)...

where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [錯誤] 未偵測到 Node.js，請先執行 install.bat。
    pause
    exit /b 1
)

where npm >nul 2>&1
if %errorlevel% neq 0 (
    echo [錯誤] 未偵測到 npm，請確認 Node.js 安裝是否完整。
    pause
    exit /b 1
)

set "IS_SOURCE=0"
if exist "%SCRIPT_DIR%package.json" (
    findstr /R /C:"\"name\"[ \t]*:[ \t]*\"@loviusc/sa-spec\"" "%SCRIPT_DIR%package.json" >nul 2>&1
    if !errorlevel! equ 0 set "IS_SOURCE=1"
)

if "%IS_SOURCE%"=="1" (
    echo [更新] 偵測到 sa-spec 原始碼目錄...
    pushd "%SCRIPT_DIR%"
    if exist ".git" (
        where git >nul 2>&1
        if !errorlevel! equ 0 (
            git remote | findstr /r "." >nul 2>&1
            if !errorlevel! equ 0 (
                echo [Git] 正在拉取最新原始碼 ^(git pull --ff-only^)...
                git pull --ff-only
                if errorlevel 1 echo [提示] git pull 略過，請確認本地是否有未提交修改。
            )
        )
    )
    call npm install
    if errorlevel 1 (
        echo [錯誤] npm install 執行失敗。
        popd
        pause
        exit /b 1
    )
    call npm link
    if errorlevel 1 (
        echo [錯誤] npm link 執行失敗。
        popd
        pause
        exit /b 1
    )
    popd
) else (
    echo [更新] 從 npm 更新 %PACKAGE_NAME%@latest...
    call npm install -g %PACKAGE_NAME%@latest
    if errorlevel 1 (
        echo [錯誤] npm install -g 更新失敗，請確認網路連線或權限。
        pause
        exit /b 1
    )
)

echo [完成] sa-spec 已更新至最新版本！
call sa-spec --version 2>nul
pause
exit /b 0
