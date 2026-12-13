---
name: lh-codebase-study-mode
description: "Maintain or tune LearnHarness Codebase Study Mode across app/engine/codegraph_bridge.py (CLI and read-only _fallback_scan), multi-hop codegraph_explore aggregation in orchestrator.py (T4), and CodeGraphModal.tsx."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), codegraph CLI / lh-codegraph MCP"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Codebase Study Mode

Maintains symbol exploration, multi-hop call-path context injection, and unindexed repository resilience (`K5`) when learners study real repositories inside LearnHarness.

## Pick Your Entry Point

- **`codegraph_bridge.py` (`explore`, `query_symbols`, `sync_index`, `_fallback_scan`):** Use `codegraph explore --no-color <query>` when `.codegraph/` is present and productive, and fall back transparently to read-only `_fallback_scan()` (`250_000` bytes / `1500` files / `max_files=8`, skipping `.git`/`node_modules`/`.venv`/`.codegraph`) whenever `.codegraph/` is absent or returns empty.
- **Orchestrator multi-hop loop (`orchestrator.py`):** Accumulate multiple `codegraph_explore` results within `for hop in range(3)` into `cg_snippets` joined by `"\n\n---\n\n"` (`T4`, never overwrite earlier snippets), emit `turn_status` `"codegraph"` (`UX6`), and cap `extra_cg[:4500]`.
- **UI & API (`CodeGraphModal.tsx`, `api.py`):** Support repository status checks, index sync (`codegraph init`/`sync`), session `Attach for Teaching`, and `Extract to Graph` (`kind="codegraph-import"`).

## Key Gotchas

- Never attach `D:\CODE-REPO\learn-harnes-0-07` as `defaultRepo` in non-coding math/theory tests, or local repo context leaks into unrelated prompts (`T1`).
- Keep `_strip_ansi()` and forward-slash normalization active so `filesReferenced` stays platform-clean, and pass `CREATE_NO_WINDOW` in Windows subprocess calls.
- When validating LearnHarness codebase exploration quality, cross-check output against `lh-codegraph:codegraph_explore` on the repo.

## Quick Verify & Composes With

- Run `.\app\.venv\Scripts\python.exe -m unittest app/tests/test_api.py app/tests/test_audit_v071.py -v` and `.\scripts\verify_all.ps1`.
- Composes with `lh-agy-token-tuning`, `lh-kg-pdf-obsidian`, and `lh-ui-verify`.
