<#
.SYNOPSIS
    Sinkronisasi otomatis catatan perubahan workspace LearnHarness ke folder Obsidian.
.PARAMETER Force
    Paksa tulis entri log baru meskipun fingerprint perubahan sama.
#>
[CmdletBinding()]
param(
    [switch]$Force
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
$SyncScript = Join-Path $RepoRoot ".agents\plugins\learnharness-ops\scripts\sync_obsidian_changelog.py"
$ArgsList = @($SyncScript, "--repo-root", $RepoRoot)
if ($Force) {
    $ArgsList += "--force"
}

& $Py @ArgsList
exit $LASTEXITCODE
