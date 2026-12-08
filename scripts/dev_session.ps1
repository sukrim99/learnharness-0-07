<#
.SYNOPSIS
    Launch a LearnHarness development, desktop, or Antigravity CLI session.
.PARAMETER Mode
    Session mode: 'dev' (API + Vite), 'desktop' (PyWebView host), or 'agy' (Antigravity CLI).
.PARAMETER Port
    Local API port for dev mode (default 18421).
.PARAMETER Agent
    Custom agent to launch in 'agy' mode (default 'lh-orchestrator').
#>
[CmdletBinding()]
param(
    [ValidateSet("dev", "desktop", "agy")]
    [string]$Mode = "dev",
    [int]$Port = 18421,
    [string]$Agent = "lh-orchestrator"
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

$Py = Resolve-LhPython -Root $RepoRoot

$env:LH_OBSIDIAN_VAULT_PATH = Join-Path $RepoRoot "app\data\obsidian_export"
$env:LH_OBSIDIAN_READ_ONLY = "1"

switch ($Mode) {
    "dev" {
        Write-Host "Starting LearnHarness API on 127.0.0.1:$Port and Vite dev server..." -ForegroundColor Cyan
        $MainPy = Join-Path $RepoRoot "app\main.py"
        $apiProc = Start-Process -FilePath $Py -ArgumentList @($MainPy, "--serve-only", "--port", "$Port") -WorkingDirectory $RepoRoot -PassThru -NoNewWindow
        $WebDir = Join-Path $RepoRoot "app\web"
        Push-Location $WebDir
        try {
            npm run dev
        }
        finally {
            Pop-Location
            if ($apiProc -and -not $apiProc.HasExited) {
                Stop-Process -Id $apiProc.Id -Force -ErrorAction SilentlyContinue
            }
        }
    }
    "desktop" {
        Write-Host "Starting LearnHarness desktop host..." -ForegroundColor Cyan
        & $Py (Join-Path $RepoRoot "app\main.py")
        exit $LASTEXITCODE
    }
    "agy" {
        Write-Host "Starting isolated Antigravity CLI (--agent $Agent) from $RepoRoot..." -ForegroundColor Cyan
        Push-Location $RepoRoot
        try {
            agy --agent $Agent
            exit $LASTEXITCODE
        }
        finally {
            Pop-Location
        }
    }
}
