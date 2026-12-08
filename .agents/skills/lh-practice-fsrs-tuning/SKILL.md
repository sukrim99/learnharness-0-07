---
name: lh-practice-fsrs-tuning
description: "Tune LearnHarness QuizCard signals (UX4), server-authoritative quiz grading (S2), open-ended Practice generation and grading (lh-app-coach), and pure-Python FSRS-6 spaced repetition (21 weights, 0 LLM tokens, UX8 Undo)."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), React 19 + TypeScript"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Practice, QuizCard & FSRS-6 Tuning

Maintains active-recall quizzing, open-ended Practice grading, and FSRS-6 spaced repetition while preserving `K3` (zero-LLM offline FSRS-6) and `S2` (Python SSOT).

## Pick Your Tuning Surface

- **Diagnostic & inline quizzes (`question_core.py`, `api.py`, `QuizCard.tsx`):** Keep `dontKnow` locking the confidence slider to `0` (`UX4`), keep `[1]`–`[9]` shortcuts scoped cleanly outside form inputs, and preserve Python SSOT `grade_quiz()` execution inside `POST /api/chats/<id>/answer` (`S2`).
- **Open-ended Practice (`orchestrator.py`, `PracticeWorkspace.tsx`):** `generate_practice_set()` (`strong`) and `grade_practice_answer()` (`cheap`, rubric `0..10` + `justification` + `modelSolution`) run via `lh-app-coach` in `isolated_empty_cwd()`, feeding practice score signals back into `learner_profile`.
- **FSRS-6 Flashcards (`flashcards.py`, `api.py`, `FlashcardsWorkspace.tsx`):** Keep all 21 `FSRS6_WEIGHTS`, `REQUESTED_RETENTION = 0.9`, `MAX_INTERVAL_DAYS = 36500`, `prevReviewSnapshot` single-step `/undo` (`UX8`), `Space` / `1`–`4` review shortcuts, and **zero LLM calls** on review/undo/preview.

## Key Gotchas

- Never change the 21-float `FSRS6_WEIGHTS` length silently without updating FSRS regression expectations in `app/tests/test_core.py`.
- Keep keyboard shortcut focus guards intact (`ctrlKey`/`metaKey`/`altKey` or `INPUT`/`TEXTAREA`/`SELECT`/`isContentEditable`) across `QuizCard` and `FlashcardsWorkspace`.
- Always feed FSRS review ratings (`record_flashcard_review_signal`) into `learner_profile` so Rating `1` (`Again`) tracks `weakNodeIds` for adaptive teaching.

## Quick Verify & Composes With

- Run `.\app\.venv\Scripts\python.exe -m unittest app/tests/test_core.py app/tests/test_api.py app/tests/test_wave4_ssot_and_personas.py -v` and `.\scripts\eval_learning_pipeline.ps1`.
- Composes with `exam-prep-active-recall`, `lh-learner-profile-engine`, and `lh-ui-verify`.
