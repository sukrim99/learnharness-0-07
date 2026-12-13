---
trigger: glob
globs: "app/core/prompts.py, app/core/flashcards.py, app/core/graph.py, app/core/question_core.py, app/core/plan_tree.py, app/engine/orchestrator.py, docs/01-vision-and-pedagogy.md"
description: "Pedagogy quality rules across the 5 runtime roles, FSRS-6 zero-LLM review, and adaptive learner profiling."
---

# Learning & Pedagogy Quality

- Maintain the 5 runtime roles (`prober`, `teacher`, `extractor`, `auditor`, `side`) in `app/core/prompts.py` and keep `lh-tool` JSON schemas valid (`validate_prompts_contract.py`).
- Enforce probing guardrails (`UX3`, `T3`): max 2–3 interactive probe turns; bail out immediately to `probe_done` on 2 consecutive `dont_know` answers or explicit beginner declaration.
- Keep `DEFAULT_TEACHER_PROMPT` anchored on Principle I (caveat-free core truths first) and Principle II (motivate every step), and trigger auto-handoff on `probe_done` (`UX1`).
- Keep `side` strictly forbidden from emitting `lh-tool` blocks or mutating `planTree`.
- Keep FSRS-6 (`app/core/flashcards.py`, 21 `FSRS6_WEIGHTS`, `REQUESTED_RETENTION = 0.9`) pure-Python with 0 LLM tokens during card review.
- Keep language/tone adaptation deterministic (`0` extra LLM calls via `detect_language_and_tone_brief` and planned `AT1`–`AT6` Cross-Session Adaptive Learner Profile).
