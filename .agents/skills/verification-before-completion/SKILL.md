---
name: verification-before-completion
description: "Enforce the Iron Law of verification before claiming any LearnHarness task, fix, refactor, or build complete. Runs fresh verification gates (verify_all.ps1, eval_learning_pipeline.ps1, audit_isolation.ps1, compileall, unittest, npm run build, and lh-chrome-devtools) and requires reading actual exit codes and output. Use at the end of every implementation or audit task. Do NOT use as a substitute for debugging failing checks (use systematic-debugging)."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), Node 20+ / npm, lh-chrome-devtools"
metadata:
  version: "1.0.0"
  origin: "adapted"
  source: "https://github.com/obra/superpowers"
---

# Verification Before Completion — LearnHarness

**Iron Law:** NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE RUN AFTER THE FINAL EDIT.

## When to Use

- Before reporting that any code edit, bug fix, refactor, documentation sync, or isolation change is complete or passing.
- Before creating a commit on a feature/fix branch (`feat/*`, `fix/*`, `chore/*`, `docs/*`).
- After editing `.agents/` rules, skills, agents, hooks, or plugins.

## When NOT to Use

- Mid-investigation when tests are known to be failing and root cause is unknown (use `systematic-debugging`).
- While running periodic repo health/dependency audits without pending code changes (use `lh-maintenance-audit`).

## Step-by-Step Procedure

Apply the 5-step **Gate Function** for every claim:

1. **IDENTIFY** which exact checks prove your specific change works:
   - **Python backend / core / server / store:** `.\scripts\verify_all.ps1` (or `compileall` + `unittest` + `check_mechanics_sync.py`).
   - **React frontend (`app/web/`):** `npm run build` (`tsc -b && vite build`) + live `lh-chrome-devtools` check (`lh-ui-verify`).
   - **Pedagogy / prompts / KG / FSRS-6 / learner profile:** `.\scripts\eval_learning_pipeline.ps1`.
   - **`.agents/`, `GEMINI.md`, rules, skills, agents, hooks, plugin:** `.\scripts\audit_isolation.ps1`.
2. **INSPECT BLACK-BOX SCRIPTS FIRST:** Before running any helper script in `scripts/` or `.agents/plugins/learnharness-ops/scripts/`, check its CLI flags with `--help` (Python) or `Get-Help` / `-?` (PowerShell), except `scripts/build_exe.py` which launches immediately without `--help`.
3. **RUN** the exact verification commands fresh **after** your final edit:
   - Engineering gate:
     `.\scripts\verify_all.ps1`
   - Individual Python checks (always exclude `.venv`, `node_modules`, `dist`, `__pycache__`):
     `app\.venv\Scripts\python.exe -m compileall -q -f -x "(\.venv|node_modules|dist|__pycache__)" app`
     `app\.venv\Scripts\python.exe -m unittest discover -s app/tests -v`
   - Frontend check (inside `app/web/`):
     `npm run build`
   - Learning pipeline gate:
     `.\scripts\eval_learning_pipeline.ps1`
   - Isolation & `agentskills.io` gate:
     `.\scripts\audit_isolation.ps1`
4. **READ** the full stdout/stderr, exit code (`$LASTEXITCODE`), test count, and error/skip count. Never extrapolate from cached results, partial runs, or edits made after the last test run.
5. **STATE** in your final report only commands actually executed, exact scopes (e.g., mocked `agy_client`), counts observed, and any unverified areas or residual risks.

## Input / Output Contract

| Change Scope | Mandatory Verification Command(s) | Required Observed Outcome |
|---|---|---|
| Python backend (`app/`) | `.\scripts\verify_all.ps1` (or `compileall` + `unittest`) | Exit `0`, all test cases pass, `0` skipped |
| React frontend (`app/web/`) | `npm run build` + `lh-ui-verify` (`lh-chrome-devtools`) | Exit `0`, `0` console & network errors |
| Learning / Pedagogy / KG / FSRS | `.\scripts\eval_learning_pipeline.ps1` | Exit `0`, prompt/KG/session checks pass |
| Isolation / `.agents/` / `GEMINI.md` | `.\scripts\audit_isolation.ps1` | Exit `0`, zero schema/link/rule violations |
| Mechanics / Settings constants | `check_mechanics_sync.py` (`--help` first) | Exit `0`, triad parity confirmed |

- **Inputs:** Completed set of file edits and scope description (engineering, UI, learning pipeline, or `.agents/` isolation).
- **Outputs:** Fresh command execution evidence (command string, exit code `0`, pass counts, and `0` console/network errors for UI changes) before any "done" or "passing" claim.

## Edge Cases & Gotchas

- Running `compileall` without `-x "(\.venv|node_modules|dist|__pycache__)"` scans thousands of third-party files and wastes time or trips on vendor bytecode.
- Do not confuse mocked `unittest` passes (`patch("engine.agy_client.run_prompt_stream")`) with live `agy.EXE` CLI integration — always label mocked runs explicitly.
- Never claim `dist/LearnHarness.exe` works just because `unittest` passed; frozen PyInstaller binaries (`sys._MEIPASS`, `%APPDATA%\LearnHarness\data`) require explicit smoke verification (`lh-build-release`).
- Watch out for WindowsApps `python.exe` stub; always invoke `.\app\.venv\Scripts\python.exe`.
- Never report a file path, symbol name, or test count from memory; state only outputs observed after your final edit.
- If a check requires live `agy.EXE` or a browser UI session that was not launched, state the exact unverified gap explicitly instead of claiming full verification.

## Verification Gate

1. Every applicable gate command above exited with code `0` after the final edit.
2. `git status --short` confirms only intended files within `D:\CODE-REPO\learn-harnes-0-07` were modified (no `app/data/` pollution, no immutable Craft Anything edits, and never on `main` without explicit review).
3. All file paths, symbol names, and counts reported match observed tool output verbatim.
4. No skipped tests, suppressed warnings, or weakened assertions were introduced to force a green exit code.
5. Any mocked `agy_client` scope is explicitly distinguished from live `agy.EXE` CLI integration.
6. Any frozen `.exe` claims are backed by an isolated `LH_DATA_DIR` smoke run on the newly built binary.
7. Companion scripts (`scripts/*.ps1`, `.agents/plugins/learnharness-ops/scripts/*.py`) were checked via `--help` / `Get-Help` before execution.
