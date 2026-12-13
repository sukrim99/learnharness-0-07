---
name: lh-pedagogy-prompt-lab
description: "Author, calibrate, or validate LearnHarness runtime system prompts (prober, teacher, extractor, auditor, side) and lh-tool JSON schemas in app/core/prompts.py and app/runtime_agents/."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv)"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Pedagogy Prompt Lab

Tunes the 5 runtime system prompts, `lh-tool` fenced contracts, and silent adaptive-tone compliance across `app/core/prompts.py`, `app/engine/orchestrator.py`, and `app/runtime_agents/.agents/skills/lh-rt-*/`.

## Pick Your Prompt Focus

- **Prober calibration (`prober`):** Enforce 1 interactive card per turn (`ask_user_question` or `quiz` without `nodeId`), weight `YOUR THINKING` heavily, cap probing at 2–3 turns (`UX3`, `T3`), and trigger immediate `probe_done` auto-handoff (`UX1`) on 2 consecutive `dont_know` answers or explicit beginner signals.
- **Teacher calibration (`teacher`):** Author an acyclic DAG via `plan_init`, establish unconditional core truths first (Principle I), motivate every concept (Principle II), and pose `nodeId`-tagged `quiz` checks with `$...$` / `$$...$$` math.
- **Extractor / Auditor contracts (`extractor`, `auditor`):** Enforce single raw JSON output with zero markdown wrapper or learner-state contamination (`AT4` exempt from `[LEARNER ADAPTATION BRIEF]`).
- **Side Chat (`side`):** Concise cited-excerpt answers with zero ```` ```lh-tool ```` blocks and zero `planTree` mutation.
- **Runtime skill parity:** Sync prompt guidance smoothly with `app/runtime_agents/.agents/skills/lh-rt-{diagnostic-probing,socratic-teaching,active-recall-coach,kg-extraction}/SKILL.md` so live `lh-app-*` agents reinforce the same rules.

## Essential Contracts & Gotchas

- Preserve all 5 `PROMPT_ROLES` and all 7 `lh-tool` JSON schema examples in `app/core/prompts.py` (`validate_prompts_contract.py` checks them strictly).
- Never alter the exact ```` ```lh-tool ```` language fence tag—`agy_client._TOOL_FENCE_RE` and React's `stripStreamingToolFences` (`UX2`) depend on it to hide raw `correctAnswer` JSON during streaming.
- Runtime orchestration uses `resolve_prompts(cfg.get("prompts"))` (not legacy top-of-file constants in `orchestrator.py`), including inside `_extract_text_into_graph` (`T9`).

## Quick Verify & Composes With

- Run `.\app\.venv\Scripts\python.exe .agents\plugins\learnharness-ops\scripts\validate_prompts_contract.py --json` (`ok: true`, `5` roles, `7` tool blocks).
- Run `.\scripts\eval_learning_pipeline.ps1` and `.\scripts\verify_all.ps1`.
- Composes with `lh-learner-profile-engine`, `lh-session-replay-audit`, and `lh-agy-token-tuning`.
