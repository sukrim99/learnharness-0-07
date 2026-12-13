<#
.SYNOPSIS
    Run the LearnHarness learning and pedagogy verification pipeline.
.DESCRIPTION
    Validates 5-role prompt contracts, checks Knowledge Graph integrity read-only,
    audits learning sessions & FSRS-6 flashcards read-only, and runs pedagogy/parity unit tests.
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
$PluginScripts = Join-Path $RepoRoot ".agents\plugins\learnharness-ops\scripts"

Write-Host "[1/4] Prompt contract validation..." -ForegroundColor Cyan
& $Py (Join-Path $PluginScripts "validate_prompts_contract.py")
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "[2/4] Knowledge Graph integrity check (read-only)..." -ForegroundColor Cyan
& $Py (Join-Path $PluginScripts "check_kg_integrity.py")
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "[3/4] Learning sessions & FSRS-6 audit (read-only)..." -ForegroundColor Cyan
& $Py (Join-Path $PluginScripts "audit_learning_sessions.py")
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "[4/4] Targeted pedagogy & parity tests..." -ForegroundColor Cyan
$PrevPythonPath = $env:PYTHONPATH
$env:PYTHONPATH = "$(Join-Path $RepoRoot 'app\tests');$(Join-Path $RepoRoot 'app')"
try {
    & $Py -m unittest test_core test_v070_parity test_audit_v071 -v
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
}
finally {
    if ($null -eq $PrevPythonPath) {
        Remove-Item Env:PYTHONPATH -ErrorAction SilentlyContinue
    }
    else {
        $env:PYTHONPATH = $PrevPythonPath
    }
}

Write-Host "eval_learning_pipeline.ps1 PASSED." -ForegroundColor Green
exit 0
