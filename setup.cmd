@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
set "EXITCODE=%ERRORLEVEL%"
if not "%EXITCODE%"=="0" (
    echo %* | find /I "-CheckOnly" >nul || (
        echo.
        echo [GAGAL] Setup berhenti dengan kode error %EXITCODE%.
    )
)
if "%LH_NO_PAUSE%"=="" (
    echo %CMDCMDLINE% | find /I "/c" >nul && echo %CMDCMDLINE% | find /I "%~nx0" >nul && pause
)
exit /b %EXITCODE%
