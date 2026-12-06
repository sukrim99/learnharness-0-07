<#
.SYNOPSIS
    Build LearnHarness (v0.7.0 Local AGY Rebuild) menjadi 1 file standalone LearnHarness.exe.
.EXAMPLE
    Set-ExecutionPolicy -Scope Process Bypass
    .\build_exe.ps1
#>

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RepoRoot

Write-Host "`n[1/5] Memastikan main.py & fs_store.py siap untuk mode .exe (PyInstaller frozen)..." -ForegroundColor Cyan

# Patch aman (idempoten): saat dijalankan sebagai .exe (--onefile):
# - static web/dist dibaca dari sys._MEIPASS
# - data chat/graph/flashcards disimpan permanen di %APPDATA%\LearnHarness\data (bukan folder temp)
$PatchScript = @'
from pathlib import Path

p_main = Path("app/main.py")
m = p_main.read_text(encoding="utf-8")
old_dir = "APP_DIR = Path(__file__).resolve().parent"
new_dir = 'APP_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))'
if "_MEIPASS" not in m and old_dir in m:
    p_main.write_text(m.replace(old_dir, new_dir, 1), encoding="utf-8")
    print("  -> Patched app/main.py untuk sys._MEIPASS")

p_store = Path("app/store/fs_store.py")
s = p_store.read_text(encoding="utf-8")
old_fn = '''def default_data_dir() -> Path:
    env_dir = os.environ.get("LH_DATA_DIR", "").strip()
    if env_dir:
        return Path(env_dir)
    return Path(__file__).resolve().parent.parent / "data"'''
new_fn = '''def default_data_dir() -> Path:
    import sys
    env_dir = os.environ.get("LH_DATA_DIR", "").strip()
    if env_dir:
        return Path(env_dir)
    if getattr(sys, "frozen", False):
        appdata = os.environ.get("APPDATA", "").strip()
        base = Path(appdata) / "LearnHarness" if appdata else Path(sys.executable).resolve().parent
        return base / "data"
    return Path(__file__).resolve().parent.parent / "data"'''
if 'getattr(sys, "frozen"' not in s and old_fn in s:
    p_store.write_text(s.replace(old_fn, new_fn, 1), encoding="utf-8")
    print("  -> Patched app/store/fs_store.py untuk data permanen di %APPDATA%\\LearnHarness\\data")
'@

# Cari Python untuk patch + venv
$VenvPy = Join-Path $RepoRoot "app\.venv\Scripts\python.exe"
if (-not (Test-Path $VenvPy)) {
    Write-Host "  -> Membuat virtualenv baru di app\.venv..." -ForegroundColor Yellow
    python -m venv (Join-Path $RepoRoot "app\.venv")
}
$PatchScript | & $VenvPy -

Write-Host "`n[2/5] Build frontend Web UI (React + Tailwind v4)..." -ForegroundColor Cyan
Push-Location (Join-Path $RepoRoot "app\web")
if (-not (Test-Path "node_modules")) {
    npm ci
}
npm run build
Pop-Location

if (-not (Test-Path (Join-Path $RepoRoot "app\web\dist\index.html"))) {
    throw "Gagal: app\web\dist\index.html tidak ditemukan setelah npm run build."
}

Write-Host "`n[3/5] Menginstal PyInstaller, PyWebView, dan pypdf di app\.venv..." -ForegroundColor Cyan
$VenvPip = Join-Path $RepoRoot "app\.venv\Scripts\pip.exe"
& $VenvPip install --upgrade pyinstaller pywebview pypdf

Write-Host "`n[4/5] Menjalankan unit test cepat sebelum build .exe..." -ForegroundColor Cyan
& $VenvPy -m unittest discover -s app/tests -v

Write-Host "`n[5/5] Membungkus menjadi 1 file LearnHarness.exe (tanpa jendela konsol)..." -ForegroundColor Cyan
$PyInstaller = Join-Path $RepoRoot "app\.venv\Scripts\pyinstaller.exe"

& $PyInstaller `
    --noconfirm `
    --clean `
    --onefile `
    --windowed `
    --specpath "build" `
    --name "LearnHarness" `
    --paths "app" `
    --add-data "app\web\dist;web/dist" `
    --collect-all "webview" `
    --hidden-import "pypdf" `
    --hidden-import "clr" `
    "app\main.py"

$ExePath = Join-Path $RepoRoot "dist\LearnHarness.exe"
if (Test-Path $ExePath) {
    $SizeMB = [math]::Round((Get-Item $ExePath).Length / 1MB, 1)
    Write-Host "`nSUKSES! File siap dijalankan: $ExePath ($SizeMB MB)" -ForegroundColor Green
    Write-Host "Data sesi, knowledge graph, dan flashcards tersimpan permanen di: $env:APPDATA\LearnHarness\data" -ForegroundColor Gray
    Write-Host "Engine AI tetap memakai agy.EXE lokal di komputer kamu." -ForegroundColor Gray
} else {
    throw "Build selesai tetapi dist\LearnHarness.exe tidak ditemukan."
}
