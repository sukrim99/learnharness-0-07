---
name: systematic-debugging
description: "Diagnose LearnHarness bugs across agy NDJSON streaming, SSE /api/events, PyWebView EdgeChromium, AppStorage JSON/JSONL, and React UI using the 4-phase root-cause discipline (no fixes without root cause). Use when encountering test failures, hangs, leaks, stale state, or unexpected runtime behavior. Do NOT use for planned greenfield feature builds or routine backlog patches with known root causes (use lh-patch-cycle)."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), Node 20+, PyWebView, agy CLI"
metadata:
  version: "1.0.0"
  origin: "adapted"
  source: "https://github.com/obra/superpowers"
---

# Systematic Debugging — LearnHarness

**Iron Law:** NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST. Guessing and stacking patches creates cascading regressions.

## When to Use

- Failing `unittest` cases in `app/tests/` or broken TypeScript/Vite builds in `app/web/`.
- Runtime bugs in `agy` NDJSON streaming (`app/engine/agy_client.py`), turn orchestration (`app/engine/orchestrator.py`), SSE `/api/events` (`app/server/api.py`), `AppStorage` (`app/store/fs_store.py`), PyWebView (`app/desktop.py`), or React state (`app/web/src/`).
- Intermittent Windows path, encoding, process lifecycle, or `Origin`/loopback errors.

## When NOT to Use

- Implementing well-specified audit items where root cause is already documented in `docs/audits/` (use `lh-patch-cycle`).
- Optimizing `agy` token budgets without a functional defect (use `lh-agy-token-tuning`).
- Performing final completion checks after fixes are written (use `verification-before-completion`).

## Step-by-Step Procedure

### Phase 1: Root Cause Investigation (Mandatory Before Any Edit)
1. **Locate symbols first with CodeGraph:** Call `lh-codegraph` (`codegraph_explore`) or `codegraph explore --no-color "<symbol>"` before bulk-reading files.
2. **Read the exact failure evidence:** Capture full Python tracebacks, `agy_client.py` `stderr`/`rc`, SSE event payloads, or `lh-chrome-devtools` `list_console_messages` / `list_network_requests`.
3. **Reproduce deterministically in isolation:**
   - Python: reproduce in a `unittest` using `tempfile.TemporaryDirectory()` and `AppStorage(data_dir=..., seed_if_empty=False)` so live `app/data/` is never touched.
   - Domain-specific checks:
     - **`agy` NDJSON (`agy_client.py`):** Check `cmd` (`--print=<prompt>` uses `=`), `cwd` (`isolated_empty_cwd()`), `conversation_id`, `parse_stream_json_line` (`init`, `step_update`, `result`), and 32k CreateProcess command-line truncation (`20_000` char guard).
     - **SSE `/api/events` (`api.py`):** Check `127.0.0.1` binding, `Origin` header validation, `_SSE_HEARTBEAT_SECONDS` (`15.0`s), and client `EventSource` reconnect handling.
     - **PyWebView (`desktop.py` / `main.py`):** Compare `--serve-only --port 18421` + browser vs `webview.start(gui="edgechromium")` vs `--legacy-tk` to isolate EdgeChromium host issues from API/UI bugs.
     - **`AppStorage` (`fs_store.py`):** Check `RLock`, `.tmp` + `os.replace`, `LH_DATA_DIR`, and `_invalidate_cache` after mutations.
     - **React UI (`app/web/src/`):** Check `stripStreamingToolFences`, `useEffect` deps, and `types/api.ts` payload alignment.

### Phase 2: Pattern Analysis
1. Compare the failing path against passing tests in `app/tests/test_core.py`, `test_api.py`, `test_v070_parity.py`, and `test_audit_v071.py`.
2. Inspect recent edits (`git diff`, `git log -n 5`) to identify what changed immediately before the symptom appeared.

### Phase 3: Hypothesis & Minimal Reproduction Test
1. Formulate one specific hypothesis: `"X fails because Y in <file>:<symbol> causes Z."`
2. Write a minimal failing test (red) or diagnostic probe mocking `agy_client.run_prompt_stream` — do not modify production code until the reproduction fails for the predicted reason.

### Phase 4: Single Surgical Fix & Escalation Rule
1. Fix the root cause in one place (never suppress exceptions or relax test assertions).
2. Re-run the failing test + full verification gate.
3. **3-Fix Circuit Breaker:** If 3 consecutive fix attempts fail, STOP patching immediately. Re-evaluate the architecture (`K1`–`K6`, `T1`–`T10`, or `agy` CLI contract) and report findings before trying again.

## Input / Output Contract

| Failure Domain | Primary File / Symbol | First Diagnostic Check |
|---|---|---|
| `agy` NDJSON stall/error | `app/engine/agy_client.py` (`run_prompt_stream`) | Inspect `cmd` (`--print=`), `cwd`, `rc`, `stderr`, 20K guard |
| Turn phase / loop hang | `app/engine/orchestrator.py` (`run_chat_turn`) | Check `hop` loop, `can_use_delta`, `cancel_ev`, `conv_id` |
| SSE disconnect / 403 | `app/server/api.py` (`LearnHarnessServer`, `_handle_sse`) | Verify `127.0.0.1`, `Origin` header, `15.0s` heartbeat |
| Persistence / stale cache | `app/store/fs_store.py` (`AppStorage`) | Check `LH_DATA_DIR`, `RLock`, `_invalidate_cache`, `os.replace` |
| PyWebView launch failure | `app/desktop.py` / `app/main.py` | Compare `--serve-only` vs `--legacy-tk` vs `web/dist/index.html` |
| Streaming spoiler / state | `app/web/src/App.tsx`, `QuizCard.tsx` | Inspect `stripStreamingToolFences`, `useEffect` deps, console |

- **Inputs:** Error message, traceback, failing test name, or reproducible UI/SSE/CLI symptom.
- **Outputs:** Verified root-cause statement citing exact `file:line` + symbol, minimal regression test, surgical fix, and clean verification output.

## Edge Cases & Gotchas

- Never invoke WindowsApps `python.exe`; always use `app\.venv\Scripts\python.exe` (fallback `C:\Users\darma\.local\bin\python.exe`).
- Never leave subprocesses (`agy.EXE`, `--serve-only` servers) orphaned after reproduction tests; always shut down servers (`with LearnHarnessServer(...)`) and join worker threads.
- If `app/main.py` behaves differently when frozen (`sys._MEIPASS`, `getattr(sys, "frozen", False)`), reproduce against frozen path rules explicitly.

## Verification Gate

1. Confirm the new minimal regression test passes under `.\app\.venv\Scripts\python.exe -m unittest <test_module> -v`.
2. Run `.\scripts\verify_all.ps1` (check `--help` / `-?` first) or `compileall` (`-x "(\.venv|node_modules|dist|__pycache__)"`) + full `unittest` + `npm run build` (`app/web/`).
3. For UI/SSE/PyWebView bugs, verify `0` console/network errors via `lh-chrome-devtools`.
4. Confirm `git status --short` shows no stray changes in `app/data/` or immutable Craft Anything directories.
5. Verify no orphaned `--serve-only` or `agy.EXE` child processes remain running after the reproduction pass.
