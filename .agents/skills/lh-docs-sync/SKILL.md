---
name: lh-docs-sync
description: "Synchronize LearnHarness technical docs, API references, audit checklists (docs/audits/), DESIGN.md, GEMINI.md, and mechanics contracts (app/MECHANICS.md, app/mechanics.json, app/core/settings.py) strictly from verified code."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv)"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Documentation & Mechanics Sync

Keeps technical docs, audit logs, and mechanics invariants aligned with actual verified code in the repo.

## Pick Your Sync Scope

- **Mechanics & settings constants:** When changing ladders, floors, palette tokens, or physics constants in `app/core/settings.py` or `app/core/layout.py`, run `check_mechanics_sync.py --help` then run the script to keep `app/MECHANICS.md`, `app/mechanics.json`, `settings.py`, and `layout.py` in lockstep (34 invariants).
- **API, SSE & data model docs (`docs/03`–`05`):** Use `lh-codegraph:codegraph_explore` on `app/server/api.py`, `app/store/fs_store.py`, or `app/engine/` to confirm exact route paths, SSE event names (`learner_profile_updated`, `turn_status`), and enriched `S2` response fields before editing `docs/04-api-and-data-model.md`.
- **Audit registers (`docs/audits/`):** Check off `[x]` in `token-usage-audit.md`, `ux-and-adaptive-tone-audit.md`, or `app-effectiveness-efficiency-audit.md` only when corresponding tests and gates pass.
- **Agent customizations (`GEMINI.md`, `.agents/`):** Follow `writing-for-agents` (`SKILL.md` + `SKILL-MECHANICS.md`) and keep skill descriptions free of `<`/`>` and broken `../` links.

## Guardrails

- Derive every symbol name, file path, flag, and benchmark metric directly from observed code or fresh tool output—never from memory.
- Preserve existing comments and unrelated sections; update only what changed.

## Quick Verify & Composes With

- Run `.\app\.venv\Scripts\python.exe .agents\plugins\learnharness-ops\scripts\check_mechanics_sync.py` -> `OK: 34 mechanics invariants synchronized.`
- Run `.\scripts\verify_all.ps1` and `.\scripts\audit_isolation.ps1`.
- Composes with `writing-for-agents`, `skill-creator`, and `verification-before-completion`.
