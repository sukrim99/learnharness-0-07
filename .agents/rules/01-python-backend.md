---
trigger: glob
globs: "app/**/*.py"
description: "Python backend invariants: app/ import root, AppStorage single owner, loopback security, and agy cwd isolation."
---

# Python Backend Invariants

- Prepend `app/` to `sys.path` in entrypoints/tests and import via `core.*`, `engine.*`, `store.*`, `server.*`, `ui.*` (never `app.*`).
- Route all `app/data/` persistence through `AppStorage` (`app/store/fs_store.py`) using its `RLock` and atomic `.tmp` + `os.replace` writes.
- Keep `app/server/api.py` bound strictly to `127.0.0.1` with explicit `Origin` validation on mutating requests.
- Keep `app/engine/agy_client.py` bound to local `agy` CLI (`--output-format stream-json`); isolate `cwd` to a neutral temp/data directory whenever no repo path is attached and for background/stateless jobs (`T1`).
- Use `app\.venv\Scripts\python.exe` (fallback `C:\Users\darma\.local\bin\python.exe`), never the WindowsApps `python.exe` stub.
- If touching legacy `app/ui/` fallback code, marshal worker callbacks onto the Tkinter thread via `root.after(...)` and verify `widget.winfo_exists()`.
