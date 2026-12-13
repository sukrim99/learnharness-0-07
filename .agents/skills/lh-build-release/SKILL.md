---
name: lh-build-release
description: "Package and smoke-test the LearnHarness Windows executable via scripts/build_exe.py or scripts/build_exe.ps1 (--onedir default vs --onefile, bundling app/web/dist and app/runtime_agents), and verify frozen serve-only startup safely."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), PyInstaller, PyWebView, Node 20+"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Build & Release

Packages LearnHarness for Windows (`--onedir` fast daily folder by default, or `-OneFile` / `--onefile` standalone binary) and smoke-tests frozen execution without touching live user data.

## Pick Your Packaging Mode

- **Standard `--onedir` (recommended per `S4`):** Run `.\app\.venv\Scripts\python.exe scripts\build_exe.py` or `.\scripts\build_exe.ps1` -> produces `dist\LearnHarness\LearnHarness.exe` + `_internal\{web\dist, runtime_agents}` with fast startup.
- **Single-file `--onefile`:** Pass `--onefile` to `build_exe.py` or `-OneFile` to `build_exe.ps1` -> produces `dist\LearnHarness.exe` (adds 2–5s temp unpack overhead).
- **Offline / already-installed venv deps:** If `pip install --upgrade` inside the wrapper scripts is blocked or slow and `PyInstaller`, `pywebview`, and `pypdf` are already present in `app\.venv`, invoke `.\app\.venv\Scripts\pyinstaller.exe` directly using absolute `--paths`, `--add-data "...;web/dist"`, and `--add-data "...;runtime_agents"` paths.

## Critical Build Gotchas

- **Specpath relative path trap:** Because both scripts pass `--specpath build`, `--add-data` MUST receive absolute paths (`ROOT / 'app' / ...` or `Join-Path $RepoRoot ...`); relative paths resolve inside `build\` and fail.
- **Runtime isolation bundle (`Wave 1`):** Always verify `dist\LearnHarness\_internal\runtime_agents\.agents\agents\lh-app-prober.md` alongside `_internal\web\dist\index.html` so frozen `.exe` sessions never fall back to dev workspaces.
- **Data path safety (`LH_DATA_DIR`):** Frozen builds store data under `%APPDATA%\LearnHarness\data` unless `LH_DATA_DIR` overrides it; always set a temp `$env:LH_DATA_DIR` when smoke-testing `LearnHarness.exe --serve-only`.
- Note: `scripts/build_exe.py` immediately builds without parsing `--help`.

## Verification Gate

1. Run `.\scripts\verify_all.ps1` beforehand.
2. Confirm `LearnHarness.exe`, `web\dist\index.html`, and `runtime_agents` bundled cleanly.
3. Smoke-test `LearnHarness.exe --serve-only --port 18766` with temp `LH_DATA_DIR` (`/api/health` -> `ok: true, webDistReady: true`, `/api/learner-profile` -> `200`), then stop the process and remove temp artifacts.
