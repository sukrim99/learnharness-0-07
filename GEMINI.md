# LearnHarness (Local Antigravity CLI + CodeGraph Rebuild)

Desktop learning workbench in Python 3 + Tkinter + Pillow under `app/`. Ignore stale `"stack": "Rust + egui (eframe)"` metadata in `craft.json`; the live application is Python.

## Workspace Boundaries

- **Editable application root:** `app/` (`main.py`, `core/`, `engine/`, `store/`, `ui/`, `tests/`, `MECHANICS.md`, `mechanics.json`).
- **Read-only harness artifacts:** Treat `capture/`, `checks/`, `inbox/`, `investigation.cany/`, `pinned/`, `reference/`, `craft.json`, `feed.json`, `usage.json`, and `build-activity.log` as immutable Craft Anything outputs.

## Context Pointers (Read Before Touching)

- **Design tokens, clamps, layout physics, phase/DAG/quiz/graph contracts:** Read `app/MECHANICS.md` and `app/mechanics.json` before changing colors, fonts, settings bounds, render ladders, force layout, or domain rules. Keep both files synchronized with any constant change.
- **Local AI (`agy`) streaming & `lh-tool` protocol:** Inspect `app/engine/agy_client.py` and `app/engine/orchestrator.py` (via CodeGraph) before changing model discovery, quota parsing, NDJSON streaming, or Prober/Teacher/Extractor prompts.
- **CodeGraph integration & fallback scan:** Inspect `app/engine/codegraph_bridge.py` before modifying symbol queries, repo exploration, or non-indexed fallback behavior.

## Architecture & Runtime Invariants

- **Import root (`app/`):** `app/main.py` and `app/tests/test_core.py` prepend `app/` to `sys.path`. Use `core.*`, `engine.*`, `store.*`, and `ui.*` imports rather than `app.*`.
- **Persistence single owner:** Route all reads/writes of `app/data/` (`chats/*.json`, `graph/*.jsonl`, `positions.json`, `settings.json`, `render-settings.json`) through `AppStorage` (`app/store/fs_store.py`), which enforces `RLock` and atomic `.tmp` + `os.replace`.
- **Data isolation in tests:** `AppStorage` auto-seeds `app/data/` when empty and honors `LH_DATA_DIR`. Pass a `tempfile.TemporaryDirectory()` as `data_dir` in tests so live `app/data/` stays clean.
- **Tkinter thread safety:** Marshal every background worker callback (`agy` probes, streaming turns, CodeGraph queries) onto the main thread via `root.after(...)` and check `widget.winfo_exists()` before mutating any widget (dialogs may close mid-flight).
- **Local engine contract:** Keep AI execution bound to local `agy` CLI subscription (`agy_client.py`) and codebase queries bound to `codegraph_bridge.py` with read-only scan fallback when `.codegraph/` is absent.

## Verification & Commands

WindowsApps `python.exe` in `PATH` fails with `os error 1920` inside the sandbox. Use uv's CPython (`C:\Users\darma\.local\bin\python.exe`, includes stdlib + `tkinter`, no `PIL`) for sandbox checks:

1. **Syntax/compile gate (sandbox-safe):**
   ```powershell
   & 'C:\Users\darma\.local\bin\python.exe' -m compileall -q -f app
   ```
2. **Unit test suite (sandbox-safe, no Pillow required):**
   ```powershell
   & 'C:\Users\darma\.local\bin\python.exe' -m unittest discover -s app/tests -v
   ```
3. **Unfocused UI screenshot check (requires Pillow — run with Windows Store Python 3.12 outside sandbox or an env with `PIL`):**
   ```powershell
   python app/main.py --screenshot app/shots/verify.png --view graph --frames 120
   ```
   `--view` accepts `graph`, `session`, or `practice`; capture uses Win32 `PrintWindow` (`WS_EX_NOACTIVATE`) and exits non-zero if the frame is blank.

**Done bar:** Every code change in `app/` must pass `compileall` with 0 errors and `unittest` with all tests `OK`. UI changes under `app/ui/` also require a non-blank `--screenshot` check (or an explicit note if Pillow/outside-sandbox capture could not run).

## Git & GitHub Sync

- **Remote:** `origin` -> `https://github.com/sukrim99/learnharness-0-4-0-x64-setup.git` (default branch `main`, `core.hooksPath = .githooks`).
- **Branch policy:** Never commit or push updates directly to `main`. Always create/use a dedicated non-`main` branch (e.g. `feat/*`, `fix/*`, `chore/*`, `docs/*`) and merge into `main` only via PR or explicit user request.
- **After every verified change:** Stage relevant changes on your non-`main` branch, commit with a concise English message, and verify `origin/<branch>` is updated. `.githooks/post-commit` auto-pushes non-`main` branches outside the sandbox and skips `main`/`master`.
- **Manual sync:** Users can run `.\scripts\sync_github.ps1 "commit message"` on a non-`main` branch to stage, commit, and push in one command.

<!-- CODEGRAPH_START -->

## CodeGraph

This repository is indexed by CodeGraph (`.codegraph/` exists at repo root). Reach for it BEFORE grep/find or reading files when locating or tracing code:

- **MCP tool:** `codegraph_explore` returns verbatim line-numbered source plus call paths (including dynamic dispatch) in one call.
- **Shell fallback:** `codegraph explore "<symbol names or question>"`.

<!-- CODEGRAPH_END -->
