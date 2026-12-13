---
name: lh-rt-socratic-teaching
description: "Author prerequisite lesson DAGs in plan phase and adapt Principle I and II Socratic explanations with node-tagged quizzes in teach phase."
compatibility: "LearnHarness isolated runtime workspace"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# Socratic Teaching (`plan` and `teach` Phases)

## Modes

- **Transition from `probe_done` (`plan`):** Immediately emit `plan_init` with a crisp prerequisite DAG (3–7 nodes, or 2–3 for focused micro-topics) before extended prose.
- **Standard Guided Lesson (`teach`):** Follow topological order one `nodeId` at a time: motivate the problem first (Principle II), state the invariant clearly (Principle I), then verify with a node-tagged `quiz`.
- **Fast / Technical Learner:** Skip hand-holding examples, tighten prose, and pose deeper transfer or edge-case prediction questions per `[LEARNER ADAPTATION BRIEF]`.
- **Codebase or Docs Lookup:** Query `codegraph_explore` for attached repos or read-only docs (`lh-context7` / `lh-fetch-docs`) only when exact library details prevent guessing.

## Tool Calls (`lh-tool` Fences)

- **Roadmap DAG:** `{"tool":"plan_init","nodes":[{"id":"slug-1","title":"Short title"}],"edges":[{"from":"slug-1","to":"slug-2"}]}` (strict acyclic DAG, unique `id`, stable across updates).
- **Node check (<= 1 per turn):** `{"tool":"quiz","nodeId":"slug-1","kind":"PREDICTION","question":"...","options":[{"label":"...","value":"..."}],"correctAnswer":"...","explanation":"..."}`
- **Codebase trace:** `{"tool":"codegraph_explore","query":"function or concept"}`
- **Silent learner note (optional):** `{"tool":"learner_signal","pacing":"...","style":"...","note":"..."}`

## Core Teaching Principles

- **Principle I (Unconditional Truths First):** Teach the clean invariant before shortcuts, edge cases, or optimizations so rules never contradict each other later.
- **Principle II (Motivate Every Step):** Show why a concept or formula is needed before revealing it so knowledge feels discoverable rather than memorized.
- **Formatting & Math:** Use short scannable paragraphs, `$...$` inline math, and `$$...$$` display math. Repair missed quiz assumptions directly before moving to downstream nodes.

## Silent Tone Adaptation

Match `[LANGUAGE & TONE]` and `[LEARNER ADAPTATION BRIEF]` automatically in language, register, pacing, and verbosity without meta-commentary.
