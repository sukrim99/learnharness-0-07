---
name: lh-dev-bootstrap
description: "Bootstrap, check toolchains, or launch LearnHarness on Windows 11 across hot-reload dev, PyWebView desktop, isolated agy agent mode, emergency Tkinter fallback, or clean temporary LH_DATA_DIR sessions."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), Node 20+, agy CLI, codegraph CLI"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Dev Bootstrap

Launches and verifies the local Windows 11 LearnHarness environment without touching WindowsApps Python stubs or polluting personal data in `app/data/`.

## Pick Your Entry Point

- **Pre-flight toolchain check:** Verify `.\app\.venv\Scripts\python.exe --version`, `agy --version`, `codegraph status --no-color`, `app/web/node_modules`, and `desktop.webview_available()`.
- **Launcher script:** Inspect `Get-Help .\scripts\dev_session.ps1` first, then run `-Mode dev`, `-Mode desktop`, or `-Mode agy` (launches `agy --agent lh-orchestrator`).
- **Vite hot-reload dev (2 terminals):** Run `.\app\.venv\Scripts\python.exe app/main.py --serve-only --port 18421` alongside `npm run dev` in `app/web/` (`5173` proxies `/api` to `18421`).
- **Desktop or Tkinter fallback:** Build `app/web/` (`npm run build`) then launch `.\app\.venv\Scripts\python.exe app/main.py` (or `--legacy-tk` for frozen fallback).

## Why These Habits Matter

- **Isolate manual QA with `LH_DATA_DIR`:** `AppStorage` defaults to `app/data/`. Setting `$env:LH_DATA_DIR = "$env:TEMP\lh-dev-data"` keeps exploratory chats and test nodes out of personal history (remember to clear it afterward).
- **Build `app/web/dist/index.html` before desktop launch:** `app/main.py` falls back silently to legacy Tkinter when `dist/index.html` is absent or EdgeChromium WebView2 is unavailable.
- **Keep `app/` as import root:** Always invoke `.\app\.venv\Scripts\python.exe` so `core.*`, `engine.*`, `store.*`, and `server.*` resolve cleanly.

## Quick Verify & Composes With

- Confirm `http://127.0.0.1:18421/api/health` (`ok: true`) or `http://127.0.0.1:5173/` responds `200`, and `git status --short app/data` stays clean.
- Composes with `lh-ui-verify` (live Chrome QA), `lh-maintenance-audit` (deps & backups), and `lh-build-release` (Windows `.exe` packaging).
