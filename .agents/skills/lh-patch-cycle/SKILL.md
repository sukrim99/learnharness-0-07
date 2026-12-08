---
name: lh-patch-cycle
description: "Implement LearnHarness bug fixes, audit backlog items (T1-T10, UX1-UX10, AT1-AT6, S1-S5, UI1-UI2), or scoped backend/frontend features with TDD, Python SSOT alignment, and branch isolation."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), Node 20+, React 19, Git"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Patch Cycle

Executes surgical backend, frontend, or cross-pillar changes while preserving LearnHarness keepers (`K1`–`K6`, `S1`–`S2`, `UI1`).

## Pick Your Workflow Scale

- **Small local fix (`<= 2` files):** Read the target slice directly (or query `lh-codegraph` for callers), write or extend one targeted `unittest` case, apply the minimal diff, and run affected checks.
- **TDD audit/feature patch:** Inspect the spec in `docs/audits/`, trace cross-file blast radius with `lh-codegraph:codegraph_explore`, add a failing test in `app/tests/` using `tempfile.TemporaryDirectory()` + `AppStorage(..., seed_if_empty=False)`, implement the fix, then run `.\scripts\verify_all.ps1`.
- **Cross-pillar feature (`API` + `React`):** Keep derived session/plan/quiz rules in Python SSOT (`S2`, `app/server/api.py` + `app/core/`), mirror types cleanly in `app/web/src/types/api.ts`, and keep React state modular (`useLearnHarnessApp`, `components/settings/*`, `components/graph/*`).

## Non-Negotiable Invariants

- **Navigation discipline:** Reach for `lh-codegraph` first on `.py`/`.ts`/`.tsx` cross-file flows and edit directly from its verbatim output; use narrow `read_file` ranges for small known spots and non-code files.
- **Security & persistence:** Route every data read/write through `AppStorage` (`RLock` + `.tmp` + `os.replace`) and keep `LearnHarnessServer` bound strictly to `127.0.0.1` with `Origin` validation on mutations (plus `_drain_unread_body()` for keep-alive HTTP/1.1 safety).
- **Non-`main` Git hygiene:** Never commit or push directly to `main`, never touch `app/data/` or Craft Anything artifacts, and watch `.githooks/post-commit` (`LH_SKIP_AUTO_PUSH=1` when holding commits for review).

## Quick Verify & Composes With

- Engineering gate: `.\scripts\verify_all.ps1` (`compileall -x "(\.venv|node_modules|dist|__pycache__)"`, `unittest`, `tsc -b && vite build`, `check_mechanics_sync.py`).
- Composes with `systematic-debugging` (unknown failures), `lh-agy-token-tuning`, `lh-ui-verify`, `lh-docs-sync`, and `verification-before-completion`.
