---
name: lh-session-replay-audit
description: "Audit saved LearnHarness sessions in app/data/chats and flashcards read-only via audit_learning_sessions.py for probe bloat (UX3), dead-ends (UX1), quiz signals (UX4), token ratios (T1-T7), and persona evaluation."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv)"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Session Replay & Pedagogical Audit

Evaluates real session telemetry and synthetic learner personas strictly read-only without mutating `app/data/` or burning unnecessary `agy` quota.

## Pick Your Evaluation Mode

- **Read-only transcript & deck telemetry:** Inspect `--help` then run `.\app\.venv\Scripts\python.exe .agents\plugins\learnharness-ops\scripts\audit_learning_sessions.py` against `app/data/` to measure probe turns (`<= 3` target), consecutive `dont_know` streaks, `"YOUR THINKING"` fill rates, `confidence > 0` on `dont_know` anomalies, `probe_done` without populated `planTree` (`UX1`), token breakdowns (`contextTokens`, `cacheReadTokens`, `backgroundTokens`), and orphaned FSRS `sourceNodeId` references.
- **Deterministic persona QA (0 LLM tokens):** Run `.\app\.venv\Scripts\python.exe -m unittest app/tests/test_wave4_ssot_and_personas.py app/tests/test_wave2_adaptive_and_worker.py -v` covering beginner struggling (`dont_know` x2 -> `struggling`), overconfident misconception (`incorrect` @ >=75% -> `socratic`), and fast technical codebase learner signals.
- **Full pedagogy pipeline gate:** Run `.\scripts\eval_learning_pipeline.ps1` (prompts contract, KG integrity, session audit script, and 30 targeted learning tests).

## Safety & Accuracy Rules

- Never write to `app/data/` during audits; build any replay fixtures in memory or `tempfile.TemporaryDirectory()`.
- Distinguish legacy pre-fix sessions (such as `chat_40e7bc65a0.json`, created before `UX1`/`UX3`/`UX4` fixes) by checking `createdAt` / `updatedAt` timestamps so historical artifacts aren't misreported as regressions.

## Composes With

- `lh-pedagogy-prompt-lab`, `lh-learner-profile-engine`, `lh-practice-fsrs-tuning`, and `lh-agy-token-tuning`.
