---
name: lh-learner-profile-engine
description: "Maintain or tune LearnHarness Cross-Session Adaptive Learner Profile (app/core/learner_profile.py, AT1-AT6), zero-LLM signal extractors, EMA decay, delta-only briefs, and /api/learner-profile endpoints and UI controls."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv)"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Adaptive Learner Profile Engine

Tunes zero-LLM cross-session personalization (`AT1`–`AT6`) across `app/core/learner_profile.py`, `AppStorage`, `LearningOrchestrator`, `/api/learner-profile`, and React `LearningToneTab` / `SessionWorkspace`.

## Architecture & Entry Points

- **Dual-layer schema (`AT1`):** Global `learner-profile.json` (`AppStorage.get/save/reset_learner_profile`) + per-session `chat["learnerState"]` tracking 6 adaptive dimensions (`language`/`formality`, `masteryLevel`/`jargonDensity`, `learningStyle`, `pacing`/`verbosity`, `feedbackStyle`, `momentum`/`confidenceScore`). `confidenceScore` is clamped `<= 0.92` so adaptation never freezes.
- **Zero-LLM signal extractors (`AT2`):** Tune `extract_text_signals()` (ID/EN casual vs formal markers + explicit overrides like *"lebih sederhana"*, *"pakai analogi"*, *"lebih cepat"*, *"lebih teknis"*), `apply_quiz_verdict_signal()` (`dont_know` streaks, high-confidence `>= 75%` wrong misconceptions -> `socratic`, high-confidence `>= 80%` right -> `accelerating`), `apply_practice_grade_signal()`, `apply_flashcard_review_signal()` (`weakNodeIds`), `apply_abort_signal()`, `apply_micro_feedback()`, `apply_quick_preset()`, and optional `apply_learner_signal_tool()`.
- **Delta-only injection (`AT3`, `AT4`, `AT6`):** `render_adaptation_brief()` builds a compact `<= 480`-char `[LEARNER ADAPTATION BRIEF]` + 12-char SHA1 fingerprint so active `conv_id` turns only re-inject when phase or fingerprint shifts (`Prober`, `Teacher`, `Side`, `Practice` only—keep `Extractor`/`Auditor` neutral).
- **UI & API controls (`AT5`):** Exposed via `GET/PATCH /api/learner-profile`, `POST /api/learner-profile/reset`, SSE `learner_profile_updated`, `SessionWorkspace` Active Tone popover + micro-feedback chips, and `SettingsModal` `LearningToneTab.tsx`.

## Key Guardrails

- Never spend extra LLM calls solely for tone classification (`AT6`).
- Always ignore slider `confidence` when `verdict == "dont_know"` (`UX4`).
- Test exclusively with `tempfile.TemporaryDirectory()` and `seed_if_empty=False`; never mutate `app/data/`.

## Quick Verify & Composes With

- Run `.\app\.venv\Scripts\python.exe -m unittest app/tests/test_wave2_adaptive_and_worker.py app/tests/test_wave4_ssot_and_personas.py -v` and `.\scripts\eval_learning_pipeline.ps1`.
- Composes with `lh-pedagogy-prompt-lab`, `lh-session-replay-audit`, and `lh-ui-verify`.
