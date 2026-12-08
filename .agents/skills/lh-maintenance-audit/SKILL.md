---
name: lh-maintenance-audit
description: "Run non-destructive LearnHarness repo hygiene, dependency checks, app/data backups, CodeGraph index sync, strict isolation audits (audit_isolation.ps1, quick_validate.py, validate_agy.py), and Craft Anything artifact verification."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), Node 20+, codegraph, agy"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Maintenance & Isolation Audit

Performs non-destructive health, backup, index sync, and workspace isolation checks across `D:\CODE-REPO\learn-harnes-0-07`.

## Pick Your Audit Check

- **Dependencies & runtime health:** Run `.\scripts\maintenance_patch.ps1 -CheckOnly` (inspect `Get-Help .\scripts\maintenance_patch.ps1` first) or check `pip list --outdated` / `npm outdated` read-only. Never auto-upgrade breaking dependencies without user approval.
- **Backup live `app/data/`:** Run `.\scripts\maintenance_patch.ps1 -BackupData` before risky schema changes or migrations, and confirm backups stay outside tracked Git files.
- **CodeGraph index refresh:** Run `codegraph status --no-color`, then `codegraph sync` when source files changed significantly.
- **Isolation & skill/agent schema gates:** Run `.\scripts\audit_isolation.ps1`, `.agents\skills\skill-creator\scripts\quick_validate.py` on touched skills, and `validate_agy.py --type workspace --strict --json` on `.` and `app\runtime_agents`.
- **Boundary check:** Confirm `git status --short` shows zero edits to `craft.json`, `feed.json`, `usage.json`, `build-activity.log`, `capture/`, `checks/`, `inbox/`, `investigation.cany/`, `pinned/`, or `reference/`.

## Quick Reference

Always inspect script flags (`Get-Help` / `-?`) first, run external-command PowerShell checks cleanly (watch `$LASTEXITCODE`), and keep `compileall` scoped with `-x "(\.venv|node_modules|dist|__pycache__)"`.

## Composes With

- `lh-patch-cycle` (for implementing approved fixes), `lh-docs-sync` (for updating inventory docs), and `verification-before-completion`.
