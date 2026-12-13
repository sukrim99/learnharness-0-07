---
name: lh-agy-token-tuning
description: "Audit or optimize agy CLI token usage, isolated runtime workspaces, T2 persistent stream-json worker pools, --effort compatibility clamping, phase routing, delta prompts, auto-compaction, and usage accounting."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), agy CLI"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness `agy` Token & Worker Tuning

Maintains and tunes token efficiency (`T1`–`T10`) and worker lifecycle across `app/engine/agy_client.py`, `app/engine/orchestrator.py`, `app/core/settings.py`, and `app/runtime_agents/`.

## Pick Your Tuning Surface

- **Runtime workspace isolation (`T1`, Wave 1):** `prepare_runtime_workspace()` and `isolated_empty_cwd()` sync `app/runtime_agents/.agents/` (`lh-app-prober`, `lh-app-teacher`, `lh-app-coach`, `lh-app-kg-worker`) into `%TEMP%\learnharness_empty_cwd` with `.agents/{plugins,skills,agents}.json` exclusions and toggleable `learningTools` MCPs, cutting per-turn baseline from `~21.5K` to `~2.9K` input tokens.
- **Persistent warm worker pool (`T2`, Wave 2):** `_PersistentWorkerPool` in `agy_client.py` keeps per-key (`chat:{id}`, `side:{id}`) `agy --input-format stream-json --output-format stream-json` processes warm, cuts multi-turn latency via prompt caching, exposes `evict_worker()` / `shutdown_workers()`, and falls back transparently to one-shot `--print=` on errors.
- **CLI compatibility & phase routing (`T3`–`T4`):** `_normalize_cli_effort()` maps `"off"` / `"minimal"` -> `"low"` when invoking `agy` (keeping `"off"`/`"minimal"` in `settings.THINKING_LEVELS` for mechanics parity). `orchestrator.py` routes `probe`/`side`/background jobs to `cheap` and sends delta prompts across active `conv_id` hops while aggregating `cg_snippets`.
- **Background jobs, compaction & meters (`T5`–`T7`, `AT4`):** Pre-filter duplicate KG candidates via `_find_similar_nodes()`, trigger compaction at `compaction.thresholdTokens`, track `contextTokens` separately from cumulative counters, and never inject conversational tone briefs into neutral `Extractor`/`Auditor` calls (`worker_key=None`).

## Key Gotchas

- Windows `CreateProcess` caps command lines at ~32 KB (`20_000`-char guard on `--print=`); persistent workers avoid CLI length growth on multi-turn chats.
- Never let a warm worker leak past chat deletion, stale conversation retry, compaction reset, or server shutdown—always call `evict_worker()` or `shutdown_workers()`.
- Use `lh-codegraph:codegraph_explore` on `agy_client.py` / `orchestrator.py` before editing worker or usage logic.

## Quick Verify & Composes With

- Run `.\app\.venv\Scripts\python.exe -m unittest app/tests/test_runtime_agents.py app/tests/test_wave2_adaptive_and_worker.py app/tests/test_audit_v071.py -v` and `.\scripts\verify_all.ps1`.
- Optional live check: 2-turn `run_prompt_stream(..., worker_key="...", agent="lh-app-prober", effort="minimal")` verifying warm PID reuse and `shutdown_workers()`.
- Composes with `lh-learner-profile-engine` (delta `AT6` brief budget) and `lh-codebase-study-mode`.
