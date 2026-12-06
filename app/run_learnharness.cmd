@echo off
setlocal
if not exist "%~dp0.venv\Scripts\python.exe" (
    echo [LearnHarness] Virtualenv app\.venv belum tersedia.
    echo Jalankan setup.cmd atau .\setup.ps1 -Run di folder root terlebih dahulu.
    exit /b 1
)
"%~dp0.venv\Scripts\python.exe" -X utf8 "%~dp0main.py" %*
