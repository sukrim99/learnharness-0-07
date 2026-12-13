<#
.SYNOPSIS
    Check dependency health or back up LearnHarness user data.
.PARAMETER CheckOnly
    Run read-only dependency and CodeGraph status checks (default when no switch is given).
.PARAMETER BackupData
    Copy app/data/ to backups/data_<yyyyMMdd_HHmmss>/.
#>
[CmdletBinding()]
param(
    [switch]$CheckOnly,
    [switch]$BackupData
)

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

if (-not $CheckOnly -and -not $BackupData) {
    $CheckOnly = $true
}

$Py = Resolve-LhPython -Root $RepoRoot

if ($BackupData) {
    $DataDir = Join-Path $RepoRoot "app\data"
    if (-not (Test-Path $DataDir)) {
        Write-Host "No app/data directory found at '$DataDir'; skipping backup." -ForegroundColor Yellow
    }
    else {
        $Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
        $BackupDir = Join-Path $RepoRoot ("backups\data_" + $Stamp)
        New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
        Copy-Item -Path (Join-Path $DataDir "*") -Destination $BackupDir -Recurse -Force -ErrorAction SilentlyContinue
        Write-Host "Backed up app/data/ to '$BackupDir'." -ForegroundColor Green
    }
}

if ($CheckOnly) {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        Write-Host "[1/4] Checking outdated Python packages..." -ForegroundColor Cyan
        $pipOut = & $Py -m pip list --outdated --retries 0 --timeout 5 2>&1
        $pipExit = $LASTEXITCODE
        if ($pipOut) { $pipOut | ForEach-Object { Write-Host $_ } }
        Write-Host "pip list --outdated exited with code $pipExit." -ForegroundColor DarkGray

        $WebDir = Join-Path $RepoRoot "app\web"
        Push-Location $WebDir
        try {
            Write-Host "[2/4] Checking outdated npm packages..." -ForegroundColor Cyan
            $npmOutdated = cmd /c "npm outdated 2>&1"
            $outdatedExit = $LASTEXITCODE
            if ($npmOutdated) { $npmOutdated | ForEach-Object { Write-Host $_ } }
            else { Write-Host "All npm packages up to date." -ForegroundColor Green }
            Write-Host "npm outdated exited with code $outdatedExit." -ForegroundColor DarkGray

            Write-Host "[3/4] Running npm audit --omit=dev..." -ForegroundColor Cyan
            $npmAudit = cmd /c "npm audit --omit=dev 2>&1"
            $auditExit = $LASTEXITCODE
            if ($npmAudit) { $npmAudit | ForEach-Object { Write-Host $_ } }
            Write-Host "npm audit exited with code $auditExit." -ForegroundColor DarkGray
        }
        finally {
            Pop-Location
        }

        Write-Host "[4/4] Checking CodeGraph status..." -ForegroundColor Cyan
        Push-Location $RepoRoot
        try {
            codegraph status --no-color
            if ($LASTEXITCODE -ne 0) {
                Write-Host "codegraph status exited with code $LASTEXITCODE." -ForegroundColor Yellow
            }
        }
        finally {
            Pop-Location
        }
    }
    finally {
        $ErrorActionPreference = $prevPref
    }
}

exit 0
