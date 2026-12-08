@echo off
setlocal
set "REPO_ROOT=%~dp0..\..\..\.."
if exist "%REPO_ROOT%\app\.venv\Scripts\python.exe" (
  "%REPO_ROOT%\app\.venv\Scripts\python.exe" -X utf8 "%~dp0guard_isolation.py" %*
  exit /b %errorlevel%
)
if exist "C:\Users\darma\.local\bin\python.exe" (
  "C:\Users\darma\.local\bin\python.exe" -X utf8 "%~dp0guard_isolation.py" %*
  exit /b %errorlevel%
)
echo {"decision":"allow"}
exit /b 0
