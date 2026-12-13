---
name: exam-prep-active-recall
description: "Design, tune, and evaluate active-recall coaching, diagnostic quizzing, variant practice generation, cross-session confusion/mistake tracking, and FSRS-6 spaced repetition retention in LearnHarness. Use when calibrating QuizCard (YOUR THINKING, confidence 0..100%), PracticeWorkspace AI Grader, Knowledge Graph n_* recall links, or FSRS-6 flashcards (app/core/flashcards.py). Do NOT use for agy CLI token optimization (use lh-agy-token-tuning) or React styling audits (use web-design-guidelines)."
compatibility: "Windows 11, Python 3.12 (app/.venv), React 19 (QuizCard, PracticeWorkspace, FlashcardsWorkspace)"
metadata:
  version: "1.0.0"
  origin: "adapted"
  source: "https://github.com/ZeKaiNie/universal-examprep-skill"
---

# Active Recall & Mastery Coaching — LearnHarness

Adapts active-recall coaching, variant problem generation, structured misconception tracking, and final mastery sweeps to LearnHarness's learning pipeline.

## When to Use

- Tuning diagnostic/check questions in `QuizCard` (`app/web/src/components/QuizCard.tsx`, `app/core/question_core.py`, `app/core/prompts.py`).
- Improving `PracticeWorkspace.tsx` problem generation, hints, model solutions, and rubric grading (`generate_practice_set`, `grade_practice_answer` in `app/engine/orchestrator.py`).
- Calibrating FSRS-6 spaced repetition intervals, card generation from `n_*` nodes, and fast review UX (`app/core/flashcards.py`, `FlashcardsWorkspace.tsx`).
- Tracking recurring learner misconceptions (`incorrect` + high `confidence`) across sessions (`AT1`–`AT6`, `UX4`, `UX8`).

## When NOT to Use

- Tuning `agy` process invocation, `cwd` isolation, or `chat.usage` accounting (use `lh-agy-token-tuning`).
- Debugging HTTP/SSE transport or PyWebView startup issues (use `systematic-debugging`).
- Refactoring React component hooks unrelated to quiz/practice/flashcard pedagogy (use `react-best-practices`).

## Step-by-Step Procedure

1. **Enforce Active-Recall Question Hygiene (`QuizCard.tsx`, `app/core/prompts.py`)**
   - Require every Prober/Teacher `quiz` to test prediction, causal reasoning, or edge-case transfer (`kind="PREDICTION"` etc.) rather than rote trivia, at most 1 interactive question per turn.
   - Keep options deterministically shuffled by `toolCallId` (`seededShuffle`) and always support `"I don't know yet"` (`dontKnow`) plus the `YOUR THINKING` rationale input.
   - Ensure confidence slider (`0%..100%`) is disabled/zeroed when `dontKnow` is selected (`UX4`) so calibration data stays clean.

2. **Log & Classify Misconceptions Across Sessions (`AT2`, `AT3`)**
   - Treat `incorrect` with `confidence >= 75%` as a **high-confidence misconception** (priority target for Socratic counter-examples and variant drills).
   - Treat `2+` consecutive `dont_know` verdicts as a foundation gap (`UX3`): stop probing immediately via `probe_done`, drop jargon density, and anchor explanations on concrete intuition.
   - Preserve `YOUR THINKING` notes and practice grading gaps (`score < maxScore`) as structured confusion signals linked to Knowledge Graph `n_*` node IDs.

3. **Generate Variant Practice Sets (`PracticeWorkspace.tsx`, `orchestrator.py`)**
   - Target specific Knowledge Graph clusters or `n_*` nodes via `generate_practice_set(title, propositions)`.
   - Produce open-ended reasoning variants that vary surface numbers, boundary conditions, or framing so learners cannot rely on memorized phrasing; include collapsible `Show Hint` and `Model Solution` disclosures.
   - Calibrate `grade_practice_answer` to award partial credit (`score / maxScore`), name the exact missing logical step, and reference the linked `n_*` proposition.

4. **Reinforce Long-Term Retention via FSRS-6 (`app/core/flashcards.py`, `K3`, `UX8`)**
   - Keep `schedule_fsrs6` (`21` `FSRS6_WEIGHTS`, `REQUESTED_RETENTION = 0.9`, ratings `1=Again`, `2=Hard`, `3=Good`, `4=Easy`) 100% pure-Python with `0` LLM calls during card review.
   - Generate concise atomic recall cards from Knowledge Graph `n_*` nodes (`generate_flashcards_from_graph`), and support keyboard review (`Space` flip, `1`–`4` rating, 1-step `Undo`, inline edit, deck filter) in `FlashcardsWorkspace.tsx`.

5. **Run Final Mastery Sweep**
   - Before marking a `planTree` topic cluster mastered, verify due FSRS-6 cards are cleared (`isDue === false`), high-confidence misconceptions were re-tested with a variant `quiz` or `PracticeProblem`, and `n_*` coverage reflects the session.

## Input / Output Contract

| Subsystem | Source File & Contract | Key Invariant |
|---|---|---|
| Diagnostic / Check Quiz | `QuizCard.tsx`, `app/core/question_core.py` | `seededShuffle(..., toolCallId)`; `confidence` zeroed on `dontKnow` |
| Practice Reasoning | `PracticeWorkspace.tsx`, `orchestrator.py` | `generate_practice_set` + `grade_practice_answer` (`score`/`maxScore`) |
| Knowledge Graph Links | `app/core/graph.py` | Proposition IDs `n_<12hex>`, chains `arg_<12hex>`, `provenance` |
| Spaced Repetition | `app/core/flashcards.py`, `FlashcardsWorkspace.tsx` | 21 `FSRS6_WEIGHTS`, `REQUESTED_RETENTION = 0.9`, `0` LLM calls |
| Misconception Signals | `docs/audits/ux-and-adaptive-tone-audit.md` | `incorrect` + `confidence >= 75%` triggers Socratic counter-example |

- **Inputs:** Target pedagogy file(s) (`prompts.py`, `question_core.py`, `flashcards.py`, `orchestrator.py`, `QuizCard.tsx`, `PracticeWorkspace.tsx`, `FlashcardsWorkspace.tsx`) and target learning metric (`UX3`, `UX4`, `UX8`, `AT2`, `K3`).
- **Outputs:** Calibrated prompts, grading/calibration logic, or FSRS-6 UI/core updates preserving zero-LLM review and deterministic grading.

## Edge Cases & Gotchas

- Never leak `correctAnswer` or `explanation` inside live streaming prose before `QuizCard` renders (`UX2`: handled by `stripStreamingToolFences`).
- Never alter `FSRS6_WEIGHTS` or break `REQUESTED_RETENTION = 0.9` without updating unit tests in `app/tests/test_v070_parity.py`.
- Keep `side` conversations strictly forbidden from emitting `lh-tool` quiz blocks or mutating `planTree`.
- Ensure `QuizCard.tsx` keyboard shortcuts (`[1]`–`[9]`) and `FlashcardsWorkspace.tsx` (`Space`, `1`–`4`) ignore keypresses when focus is inside `<input>`, `<textarea>`, `<select>`, or `contentEditable`.
- In `PracticeWorkspace.tsx`, preserve `problem.id` dependency resets on `answer` state so switching practice problems never carries stale text into the next card.

## Verification Gate

1. Run `.\app\.venv\Scripts\python.exe -m unittest app/tests/test_core.py app/tests/test_v070_parity.py app/tests/test_audit_v071.py -v`.
2. Run `.\scripts\eval_learning_pipeline.ps1` (check `--help` / `-?` first).
3. If `QuizCard.tsx`, `PracticeWorkspace.tsx`, or `FlashcardsWorkspace.tsx` changed, verify `npm run build` in `app/web/` and live interaction via `lh-ui-verify`.
4. Confirm zero LLM calls occur during FSRS-6 card review (`schedule_fsrs6`).
5. Confirm `seededShuffle` in `app/core/question_core.py` and `QuizCard.tsx` remains deterministic for a given `toolCallId`.
6. Confirm `"I don't know yet"` submissions transmit disabled/zeroed confidence so misconception calibration stays unpolluted (`UX4`).
