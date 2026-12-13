<#
.SYNOPSIS
    Run the LearnHarness engineering verification gate.
.DESCRIPTION
    Executes Python bytecode compilation (excluding .venv/node_modules/dist/__pycache__),
    the unittest suite, the React/Vite production build, and mechanics synchronization checks.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function Resolve-LhPython {
    param([Parameter(Mandatory = $true)][string]$Root)
    $venvPy = Join-Path $Root "app\.venv\Scripts\python.exe"
    if (Test-Path $venvPy) {
        return $venvPy
    }
    $fallbackPy = "C:\Users\darma\.local\bin\python.exe"
    if (Test-Path $fallbackPy) {
        return $fallbackPy
    }
    throw "Python interpreter not found at '$venvPy' or '$fallbackPy'."
}

$Py = Resolve-LhPython -Root $RepoRoot

Write-Host "[1/4] Python compileall..." -ForegroundColor Cyan
& $Py -m compileall -q -f -x "(\.venv|node_modules|dist|__pycache__)" (Join-Path $RepoRoot "app")
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "[2/4] Python unittest suite..." -ForegroundColor Cyan
& $Py -m unittest discover -s (Join-Path $RepoRoot "app\tests") -v
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "[3/4] Frontend Vite production build..." -ForegroundColor Cyan
$WebDir = Join-Path $RepoRoot "app\web"
Push-Location $WebDir
try {
    npm run build
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
}
finally {
    Pop-Location
}

Write-Host "[4/4] Mechanics synchronization check..." -ForegroundColor Cyan
& $Py (Join-Path $RepoRoot ".agents\plugins\learnharness-ops\scripts\check_mechanics_sync.py")
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "verify_all.ps1 PASSED." -ForegroundColor Green
exit 0
