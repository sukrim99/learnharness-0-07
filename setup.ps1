<#
.SYNOPSIS
    Installer satu langkah untuk semua dependensi LearnHarness (Python venv + Frontend React/Vite).
.EXAMPLE
    .\setup.ps1
    .\setup.ps1 -Run
    .\setup.ps1 -CheckOnly
    .\setup.ps1 -SkipFrontend
#>

param(
    [switch]$Run,
    [switch]$SkipFrontend,
    [switch]$CheckOnly
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDir = Join-Path $RepoRoot "app"
$VenvDir = Join-Path $AppDir ".venv"
$VenvPy = Join-Path $VenvDir "Scripts\python.exe"
$ReqFile = Join-Path $AppDir "requirements.txt"
$WebDir = Join-Path $AppDir "web"
$WebIndex = Join-Path $WebDir "dist\index.html"
$LauncherCmd = Join-Path $AppDir "run_learnharness.cmd"

function Write-Status {
    param(
        [string]$Tag,
        [string]$Message,
        [string]$Color = "Gray"
    )
    Write-Host ("  [{0}] {1}" -f $Tag, $Message) -ForegroundColor $Color
}

function Test-SafePath {
    param([string]$Path)
    if ([string]::IsNullOrWhiteSpace($Path)) {
        return $false
    }
    try {
        return (Test-Path -LiteralPath $Path -ErrorAction Stop)
    }
    catch {
        return $false
    }
}

function Get-SafeCommandSource {
    param(
        [string]$Name,
        [switch]$SkipWindowsApps
    )
    try {
        $cmds = Get-Command -Name $Name -All -ErrorAction SilentlyContinue
        foreach ($c in $cmds) {
            $src = $c.Source
            if ([string]::IsNullOrWhiteSpace($src)) {
                continue
            }
            if ($SkipWindowsApps -and ($src -like "*\WindowsApps\*")) {
                continue
            }
            if (Test-SafePath $src) {
                return $src
            }
        }
    }
    catch {
        # Abaikan PATH yang tidak bisa diakses (mis. WindowsApps di sandbox)
    }
    return $null
}

function Find-Uv {
    $fromPath = Get-SafeCommandSource -Name "uv"
    if ($fromPath) {
        return $fromPath
    }
    $localUv = Join-Path $env:USERPROFILE ".local\bin\uv.exe"
    if (Test-SafePath $localUv) {
        return $localUv
    }
    return $null
}

function Test-Python312Exe {
    param([string]$PyPath)
    if ([string]::IsNullOrWhiteSpace($PyPath)) {
        return $false
    }
    if ($PyPath -like "*\WindowsApps\*") {
        return $false
    }
    if (-not (Test-SafePath $PyPath)) {
        return $false
    }
    try {
        & $PyPath -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)" 2>$null
        return ($LASTEXITCODE -eq 0)
    }
    catch {
        return $false
    }
}

function Find-Python312 {
    $candidates = New-Object System.Collections.Generic.List[string]

    $localPy = Join-Path $env:USERPROFILE ".local\bin\python.exe"
    if (Test-SafePath $localPy) {
        $candidates.Add($localPy)
    }

    $pyLauncher = Get-SafeCommandSource -Name "py" -SkipWindowsApps
    if ($pyLauncher) {
        try {
            $resolved = & $pyLauncher -3 -c "import sys; print(sys.executable)" 2>$null
            if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($resolved)) {
                $candidates.Add($resolved.Trim())
            }
        }
        catch {
        }
    }

    foreach ($cmdName in @("python", "python3")) {
        $found = Get-SafeCommandSource -Name $cmdName -SkipWindowsApps
        if ($found) {
            $candidates.Add($found)
        }
    }

    foreach ($cand in $candidates) {
        if (Test-Python312Exe -PyPath $cand) {
            return $cand
        }
    }
    return $null
}

function Find-Npm {
    foreach ($cmdName in @("npm.cmd", "npm")) {
        $found = Get-SafeCommandSource -Name $cmdName
        if ($found) {
            return $found
        }
    }
    if (-not [string]::IsNullOrWhiteSpace($env:ProgramFiles)) {
        $programFilesNpm = Join-Path $env:ProgramFiles "nodejs\npm.cmd"
        if (Test-SafePath $programFilesNpm) {
            return $programFilesNpm
        }
    }
    return $null
}

function Test-WebView2 {
    $wv2Guid = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
    $regPaths = @(
        "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$wv2Guid",
        "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$wv2Guid",
        "HKCU:\Software\Microsoft\EdgeUpdate\Clients\$wv2Guid"
    )
    foreach ($regPath in $regPaths) {
        try {
            if (Test-SafePath $regPath) {
                $props = Get-ItemProperty -Path $regPath -ErrorAction SilentlyContinue
                if ($props -and -not [string]::IsNullOrWhiteSpace($props.pv)) {
                    return $props.pv
                }
            }
        }
        catch {
        }
    }
    return $null
}

function Find-Agy {
    foreach ($cmdName in @("agy", "agy.EXE")) {
        $found = Get-SafeCommandSource -Name $cmdName
        if ($found) {
            return $found
        }
    }
    if (-not [string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
        $localAgy = Join-Path $env:LOCALAPPDATA "agy\bin\agy.EXE"
        if (Test-SafePath $localAgy) {
            return $localAgy
        }
    }
    return $null
}

function Find-CodeGraph {
    foreach ($cmdName in @("codegraph", "codegraph.cmd")) {
        $found = Get-SafeCommandSource -Name $cmdName
        if ($found) {
            return $found
        }
    }
    if (-not [string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
        $localCg = Join-Path $env:LOCALAPPDATA "codegraph\current\bin\codegraph.cmd"
        if (Test-SafePath $localCg) {
            return $localCg
        }
    }
    return $null
}

function Test-VenvPackages {
    param([string]$PythonExe)
    if (-not (Test-Path $PythonExe)) {
        return $false
    }
    try {
        & $PythonExe -c "import webview, pypdf, PIL" 2>$null
        return ($LASTEXITCODE -eq 0)
    }
    catch {
        return $false
    }
}

$UvExe = Find-Uv
$Py312Exe = Find-Python312
$NpmCmd = Find-Npm
$Wv2Version = Test-WebView2
$AgyExe = Find-Agy
$CodeGraphExe = Find-CodeGraph

if ($CheckOnly) {
    Write-Host "`n=== LearnHarness Environment Check ===" -ForegroundColor Cyan
    $ready = $true

    if ($UvExe) {
        Write-Status -Tag "OK" -Message "uv: $UvExe" -Color "Green"
    }
    else {
        Write-Status -Tag "INFO" -Message "uv tidak ditemukan (akan memakai Python venv/pip jika tersedia)." -Color "DarkGray"
    }

    if ($Py312Exe) {
        Write-Status -Tag "OK" -Message "Python 3.12+: $Py312Exe" -Color "Green"
    }
    elseif ($UvExe) {
        Write-Status -Tag "INFO" -Message "Python 3.12+ global tidak ditemukan (uv bisa menyediakan Python)." -Color "DarkGray"
    }
    else {
        Write-Status -Tag "MISSING" -Message "Python 3.12+ atau uv belum terinstal." -Color "Red"
    }

    if (-not $SkipFrontend) {
        if ($NpmCmd) {
            Write-Status -Tag "OK" -Message "npm: $NpmCmd" -Color "Green"
        }
        else {
            Write-Status -Tag "MISSING" -Message "npm (Node.js 20+) belum ditemukan di PATH." -Color "Red"
        }
    }

    if (Test-Path $VenvPy) {
        Write-Status -Tag "OK" -Message "Virtualenv app\.venv tersedia." -Color "Green"
        if (Test-VenvPackages -PythonExe $VenvPy) {
            Write-Status -Tag "OK" -Message "Paket Python (webview, pypdf, PIL) siap." -Color "Green"
        }
        else {
            Write-Status -Tag "MISSING" -Message "Paket Python (webview, pypdf, PIL) belum lengkap di app\.venv." -Color "Red"
            $ready = $false
        }
    }
    else {
        Write-Status -Tag "MISSING" -Message "Virtualenv app\.venv belum ada." -Color "Red"
        $ready = $false
    }

    if (-not $SkipFrontend) {
        if (Test-Path $WebIndex) {
            Write-Status -Tag "OK" -Message "Frontend build app\web\dist\index.html tersedia." -Color "Green"
        }
        else {
            Write-Status -Tag "MISSING" -Message "Frontend build app\web\dist\index.html belum ada." -Color "Red"
            $ready = $false
        }
    }

    if ($Wv2Version) {
        Write-Status -Tag "OK" -Message "Microsoft Edge WebView2 Runtime v$Wv2Version." -Color "Green"
    }
    else {
        Write-Status -Tag "WARN" -Message "WebView2 Runtime tidak terdeteksi di registry (PyWebView EdgeChromium membutuhkannya)." -Color "Yellow"
    }

    if ($AgyExe) {
        Write-Status -Tag "OK" -Message "Antigravity CLI (agy): $AgyExe" -Color "Green"
    }
    else {
        Write-Status -Tag "WARN" -Message "Antigravity CLI (agy) belum ditemukan; sesi AI live membutuhkan agy yang sudah login." -Color "Yellow"
    }

    if ($CodeGraphExe) {
        Write-Status -Tag "OK" -Message "CodeGraph CLI: $CodeGraphExe" -Color "Green"
    }
    else {
        Write-Status -Tag "INFO" -Message "CodeGraph CLI belum terpasang (mode fallback-scan tetap berjalan otomatis)." -Color "DarkGray"
    }

    if ($ready) {
        Write-Host "`nStatus: SIAP dijalankan dengan .\app\run_learnharness.cmd" -ForegroundColor Green
        exit 0
    }
    else {
        Write-Host "`nStatus: BELUM SIAP. Jalankan .\setup.ps1 atau .\setup.cmd untuk menginstal dependensi." -ForegroundColor Yellow
        exit 1
    }
}

Write-Host "`n=== LearnHarness Setup (Python + Frontend) ===" -ForegroundColor Cyan

# [1/4] Cek prasyarat toolchain
Write-Host "`n[1/4] Memeriksa prasyarat (Python 3.12+ / uv, Node.js / npm)..." -ForegroundColor Cyan

if (-not $UvExe -and -not $Py312Exe) {
    Write-Status -Tag "GAGAL" -Message "Python 3.12+ maupun uv tidak ditemukan." -Color "Red"
    Write-Host "  Instal salah satu terlebih dahulu:" -ForegroundColor Yellow
    Write-Host "    winget install Astral-sh.uv" -ForegroundColor Gray
    Write-Host "    winget install Python.Python.3.12" -ForegroundColor Gray
    exit 1
}

if (-not (Test-Path $ReqFile)) {
    throw "File $ReqFile tidak ditemukan."
}

if (-not $SkipFrontend -and -not $NpmCmd) {
    Write-Status -Tag "GAGAL" -Message "npm (Node.js 20+) tidak ditemukan di PATH." -Color "Red"
    Write-Host "  Instal Node.js LTS terlebih dahulu:" -ForegroundColor Yellow
    Write-Host "    winget install OpenJS.NodeJS.LTS" -ForegroundColor Gray
    Write-Host "  Atau jalankan .\setup.ps1 -SkipFrontend jika hanya ingin menyiapkan backend Python." -ForegroundColor DarkGray
    exit 1
}

if ($UvExe) {
    Write-Status -Tag "OK" -Message "Menggunakan uv: $UvExe" -Color "Green"
}
else {
    Write-Status -Tag "OK" -Message "Menggunakan Python: $Py312Exe" -Color "Green"
}
if (-not $SkipFrontend) {
    Write-Status -Tag "OK" -Message "Menggunakan npm: $NpmCmd" -Color "Green"
}

# [2/4] Virtualenv & dependensi Python di app\.venv
Write-Host "`n[2/4] Menyiapkan virtualenv app\.venv & dependensi Python..." -ForegroundColor Cyan

if (-not (Test-Path $VenvPy)) {
    if ($UvExe) {
        & $UvExe venv --python ">=3.12" $VenvDir
        if ($LASTEXITCODE -ne 0) {
            Write-Status -Tag "WARN" -Message "uv venv dengan constraint '>=3.12' gagal, mencoba uv venv default..." -Color "Yellow"
            & $UvExe venv $VenvDir
            if ($LASTEXITCODE -ne 0) {
                throw "Gagal membuat virtualenv di $VenvDir menggunakan uv."
            }
        }
    }
    else {
        & $Py312Exe -m venv $VenvDir
        if ($LASTEXITCODE -ne 0) {
            throw "Gagal membuat virtualenv di $VenvDir menggunakan python -m venv."
        }
    }
}
else {
    Write-Status -Tag "OK" -Message "Virtualenv app\.venv sudah ada." -Color "Green"
}

if (-not (Test-Path $VenvPy)) {
    throw "Virtualenv tidak memiliki $VenvPy setelah dibuat."
}

if ($UvExe) {
    & $UvExe pip install --python $VenvPy -r $ReqFile
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal menginstal dependensi Python dari $ReqFile via uv pip."
    }
}
else {
    & $VenvPy -m pip install --upgrade pip
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal memperbarui pip di app\.venv."
    }
    & $VenvPy -m pip install -r $ReqFile
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal menginstal dependensi Python dari $ReqFile via pip."
    }
}

# [3/4] Frontend Web UI (React + Vite)
if (-not $SkipFrontend) {
    Write-Host "`n[3/4] Menginstal dependensi frontend & build app\web..." -ForegroundColor Cyan
    Push-Location $WebDir
    try {
        if (Test-Path (Join-Path $WebDir "package-lock.json")) {
            & $NpmCmd ci
            if ($LASTEXITCODE -ne 0) {
                Write-Status -Tag "WARN" -Message "npm ci gagal, mencoba fallback npm install..." -Color "Yellow"
                & $NpmCmd install
                if ($LASTEXITCODE -ne 0) {
                    throw "Gagal menginstal dependensi npm di app\web."
                }
            }
        }
        else {
            & $NpmCmd install
            if ($LASTEXITCODE -ne 0) {
                throw "Gagal menginstal dependensi npm di app\web."
            }
        }

        & $NpmCmd run build
        if ($LASTEXITCODE -ne 0) {
            throw "Gagal menjalankan npm run build di app\web."
        }
    }
    finally {
        Pop-Location
    }

    if (-not (Test-Path $WebIndex)) {
        throw "Build selesai tetapi $WebIndex tidak ditemukan."
    }
}
else {
    Write-Host "`n[3/4] Melewati build frontend (-SkipFrontend)." -ForegroundColor DarkGray
}

# [4/4] Verifikasi akhir & status runtime lokal
Write-Host "`n[4/4] Memverifikasi instalasi..." -ForegroundColor Cyan

$verifyOut = & $VenvPy -c "import webview, pypdf, PIL; print('OK: webview, pypdf, PIL')" 2>&1
if ($LASTEXITCODE -ne 0) {
    throw "Verifikasi import Python gagal: $verifyOut"
}
Write-Status -Tag "OK" -Message "$verifyOut" -Color "Green"

if ($Wv2Version) {
    Write-Status -Tag "OK" -Message "WebView2 Runtime v$Wv2Version terdeteksi." -Color "Green"
}
else {
    Write-Status -Tag "WARN" -Message "WebView2 Runtime belum terdeteksi; jika jendela gagal terbuka, instal Microsoft Edge WebView2 Runtime." -Color "Yellow"
}

if ($AgyExe) {
    Write-Status -Tag "OK" -Message "Antigravity CLI (agy): $AgyExe" -Color "Green"
}
else {
    Write-Status -Tag "WARN" -Message "Antigravity CLI (agy) belum ditemukan; pastikan agy sudah terinstal dan login untuk sesi AI live." -Color "Yellow"
}

if ($CodeGraphExe) {
    Write-Status -Tag "OK" -Message "CodeGraph CLI: $CodeGraphExe" -Color "Green"
}
else {
    Write-Status -Tag "INFO" -Message "CodeGraph CLI tidak terpasang (mode fallback-scan aktif otomatis)." -Color "DarkGray"
}

Write-Host "`nSetup selesai! Jalankan aplikasi dengan:" -ForegroundColor Green
Write-Host "  .\app\run_learnharness.cmd" -ForegroundColor White

if ($Run) {
    Write-Host "`nMenjalankan LearnHarness..." -ForegroundColor Cyan
    & $LauncherCmd
    exit $LASTEXITCODE
}

exit 0
