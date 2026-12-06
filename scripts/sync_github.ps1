param(
    [string]$Message = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RepoRoot

$status = git status --porcelain
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to check git status."
    exit $LASTEXITCODE
}

if ([string]::IsNullOrWhiteSpace(($status -join ""))) {
    $ahead = (git rev-list --count "@{u}..HEAD" 2>$null)
    if ($LASTEXITCODE -eq 0 -and [int]$ahead -gt 0) {
        Write-Host "Pushing $ahead unpushed commit(s) to origin..."
        git push origin HEAD
        exit $LASTEXITCODE
    }
    Write-Host "Repository is already synced with GitHub."
    exit 0
}

Write-Host "Uncommitted changes:"
git status --short

if ([string]::IsNullOrWhiteSpace($Message)) {
    $Message = "chore: sync changes $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
}

git add -A
if ($LASTEXITCODE -ne 0) {
    Write-Error "git add failed."
    exit $LASTEXITCODE
}

$prevSkip = $env:LH_SKIP_AUTO_PUSH
$env:LH_SKIP_AUTO_PUSH = "1"
try {
    git commit -m $Message
    $commitExit = $LASTEXITCODE
}
finally {
    if ($null -eq $prevSkip) {
        Remove-Item Env:LH_SKIP_AUTO_PUSH -ErrorAction SilentlyContinue
    }
    else {
        $env:LH_SKIP_AUTO_PUSH = $prevSkip
    }
}

if ($commitExit -ne 0) {
    Write-Error "git commit failed."
    exit $commitExit
}

git push origin HEAD
if ($LASTEXITCODE -ne 0) {
    Write-Error "git push failed."
    exit $LASTEXITCODE
}

Write-Host "Synced with GitHub successfully."
exit 0
