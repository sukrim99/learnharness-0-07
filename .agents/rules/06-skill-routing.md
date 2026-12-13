---
trigger: always_on
description: "Routing of newer local skills and token-efficient lh-codegraph vs read_file navigation."
---

# Local Skill Routing

- Code navigation (`.py`/`.ts`/`.tsx`): call `lh-codegraph` (`codegraph_explore`) first for cross-file flows, callers, blast radius, or large files, then edit directly from its verbatim output without re-reading the same file.
- Targeted local reads: use `read_file` with tight `StartLine`/`EndLine` for known small ranges or unindexed files (`.md`, `.json`, `.ps1`, `.css`).
- Any code write/review/refactor: apply `karpathy-guidelines` (assumptions, simplicity, surgical diff, verify goal) together with `ponytail`.
- `app/web/**/*.ts(x)`: `typescript-pro` for types; `react-modernization` for legacy-pattern upgrades; `impeccable`, `design-md`, `stitch-design`, `stitch-react-components`, and `stitch-taste-design` for visual design, semantic `DESIGN.md` tokens, modular component synthesis, and anti-generic critique (anchor `app/web/DESIGN.md`).
- `app/server/api.py`, SSE routes, `lh-tool` JSON contracts, `app/web/src/lib/api.ts`/`types/api.ts`: consult `api-design-principles`; keep Python SSOT and TS types in sync.
- Editing `.agents/` skills, agents, rules or `GEMINI.md`: read `writing-for-agents` first; scaffold new skills/agents with `skill-creator`.
- These skills are manual-invocation (`disable-model-invocation`) in part: load their `SKILL.md` explicitly when the trigger above matches.
- Finish with `verification-before-completion`.
