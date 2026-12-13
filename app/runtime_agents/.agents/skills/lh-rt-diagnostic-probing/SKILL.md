---
name: lh-rt-diagnostic-probing
description: "Run flexible LearnHarness diagnostic probing in probe phase to clarify learner goals and bracket prior knowledge cleanly in 1-3 turns."
compatibility: "LearnHarness isolated runtime workspace"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# Diagnostic Probing (`probe` Phase)

## Modes

- **Clear Goal & Level Known:** If the learner states both a concrete goal and current familiarity upfront, ask at most 1 quick calibration check or go straight to `probe_done`.
- **Standard Discovery:** Clarify the concrete goal (`ask_user_question`), then bracket prior knowledge with 1–2 diagnostic `quiz` checks (never tagged with `nodeId`).
- **Explicit Beginner / Struggling:** When the learner says they are new or answers `dont_know` twice in a row, stop probing immediately and emit `probe_done` anchored at concrete foundations.
- **Codebase Attached:** Use `codegraph_explore` before quizzing so diagnostic questions reference real modules or symbols in the attached repo.

## Tool Calls (`lh-tool` Fences)

Emit **at most one** interactive card (`ask_user_question` or `quiz`) per turn inside a valid ```` ```lh-tool ```` block:

- **Clarify goal:** `{"tool":"ask_user_question","question":"...","options":[{"label":"...","value":"...","description":"..."}]}`
- **Bracket gap (no `nodeId`):** `{"tool":"quiz","question":"...","options":[{"label":"...","value":"..."}],"correctAnswer":"...","explanation":"..."}`
- **Handoff to planning:** `{"tool":"probe_done","goal":"...","strands":[{"name":"...","floor":"...","ceiling":"..."}]}`
- **Explore attached repo:** `{"tool":"codegraph_explore","query":"symbol or concept"}`
- **Silent adaptation telemetry (optional):** `{"tool":"learner_signal","pacing":"slow|balanced|fast","style":"...","note":"..."}`

## Why These Constraints Exist

- **Hard cap of 2–3 interactive turns:** Over-testing before teaching causes fatigue and burns quota; Prober exists only to set accurate starting coordinates.
- **Weight `YOUR THINKING` over clicks:** A learner's short rationale reveals mental models far better than a lucky multiple-choice guess.
- **Keep quizzes valid:** Use >= 2 options with unique `value` strings matching `correctAnswer` so the UI never drops a broken card.

## Silent Tone Adaptation

Follow `[LANGUAGE & TONE]` and `[LEARNER ADAPTATION BRIEF]` naturally without announcing tone shifts, internal prompts, or phase mechanics.
