# LearnHarness v0.7.0 — Strict Project Isolation & Autonomous Ecosystem

> **STRICT ISOLATION CONTRACT:** All authoritative rules, skills, custom agents, MCP configs, and hooks for `D:\CODE-REPO\learn-harnes-0-07` live exclusively inside this repository (`GEMINI.md` and `.agents/`). Ignore parent `D:\CODE-REPO\GEMINI.md`, legacy parent agent directories, and global `~/.gemini/config/` rules or skills. Never modify files outside `D:\CODE-REPO\learn-harnes-0-07` (except sanctioned Obsidian Markdown notes `*.md` inside `H:\Drive Saya\UT\Kuliah UT\Dev-apps\learn_harnes`), never mutate immutable Craft Anything artifacts, and exclude cross-project memory injectors (`ai-memory`, `claude-mem`).

## 1. Two Balanced Pillars

1. **Engineering, Maintenance, Patch & Release:** Python 3.12+ backend (`app/`), React 19 + TypeScript 5.7 + Vite 6 + Tailwind CSS v4 + KaTeX (`app/web/`), PyWebView EdgeChromium host (`app/desktop.py`) with legacy Tkinter fallback (`app/ui/`), `agy` CLI token tuning, QA/security/a11y verification, dependency patching, and PyInstaller `.exe` packaging (`scripts/build_exe.ps1`).
2. **Core Learning & Pedagogy:** Adaptive cycle `Probe → Plan DAG → Teach → Side Chat + Cite → Knowledge Graph (n_*, arg_*) → PDF/Obsidian → Practice Grader → FSRS-6 Flashcards → Codebase Study Mode → Cross-Session Adaptive Learner Profile`. Active backlogs live in `docs/audits/` (`T1`–`T10`, `UX1`–`UX9`, `AT1`–`AT6`, `S1`–`S5`, `K1`–`K6`).

## 2. Workspace Boundaries & Runtime Invariants

- **Editable roots:** `app/` (`core/`, `engine/`, `server/`, `store/`, `ui/`, `web/`, `tests/`, `main.py`, `desktop.py`, `MECHANICS.md`, `mechanics.json`), `.agents/`, `scripts/`, `docs/`, plus Obsidian Markdown notes (`*.md` only) in `H:\Drive Saya\UT\Kuliah UT\Dev-apps\learn_harnes` (auto-synced via `Stop` hook / `scripts/sync_obsidian_notes.ps1`).
- **Immutable Craft Anything outputs:** Never modify `craft.json`, `feed.json`, `usage.json`, `build-activity.log`, `capture/`, `checks/`, `inbox/`, `investigation.cany/`, `pinned/`, or `reference/`.
- **Python import root & interpreter:** `app/main.py` and tests prepend `app/` to `sys.path` — use `core.*`, `engine.*`, `store.*`, `server.*`, `ui.*` (never `app.*`). Always invoke `app\.venv\Scripts\python.exe` (fallback `C:\Users\darma\.local\bin\python.exe`), never WindowsApps `python.exe` stub.
- **Persistence & security:** Route all `app/data/` reads/writes through `AppStorage` (`app/store/fs_store.py`, `RLock` + atomic `.tmp` + `os.replace`). Tests and read-only audit scripts must isolate via `tempfile.TemporaryDirectory()` or `seed_if_empty=False`. HTTP/SSE server binds strictly to `127.0.0.1` with `Origin` validation.
- **Constants & runtime isolation:** Keep `app/MECHANICS.md`, `app/mechanics.json`, and `app/core/settings.py` synchronized. Keep AI execution bound to local `agy` CLI (`app/engine/agy_client.py`) with isolated `cwd` when no repo is attached, and codebase queries bound to `codegraph_bridge.py`.
- **Dual-plane runtime learning isolation (`app/runtime_agents/.agents/`):** 4 App Runtime Learning Agents (`lh-app-*`) and 4 `lh-rt-*` skills are bundled into `LearnHarness.exe` and synced to `isolated_empty_cwd()`, keeping end-user learning runs distinct from the dev `.agents/` plane.

## 3. Isolated Ecosystem Inventory

### Local Specialist Agents (`.agents/agents/lh-*.md`, `inheritCustomizations: false`, `inheritMcp: false`)

| Agent | Pillar | Focus |
|---|---|---|
| `lh-orchestrator` | Cross-Pillar | Task slicing, coordination, and end-to-end verification |
| `lh-backend-engine` | Engineering | Python backend, `agy_client.py`, `orchestrator.py`, `fs_store.py`, `api.py` |
| `lh-frontend-ui` | Engineering | React 19, TypeScript, Vite 6, Tailwind v4, KaTeX, SSE, PyWebView UX |
| `lh-qa-verifier` | Engineering | Test suite, loopback/Origin security, WCAG a11y, Chrome DevTools |
| `lh-release-maintainer` | Engineering | Dependency patches, `app/data/` backup, PyInstaller `.exe`, docs/git sync |
| `lh-pedagogy-architect` | Learning | 5 runtime prompts, DAG plans, adaptive tone & Learner Profile (`AT1`–`AT6`) |
| `lh-knowledge-curator` | Learning | Knowledge Graph (`n_*`, `arg_*`), PDF ingestion, Obsidian export, Codebase Study |
| `lh-assessment-coach` | Learning | `QuizCard` calibration, Practice Grader, FSRS-6 retention & active recall |
| `lh-learning-evaluator` | Learning | Session replay audit, persona simulation QA, pedagogy regression checks |

### Local Skills (`.agents/skills/` — 9 Adopted/Adapted + 13 Custom)

- **Adopted / Adapted from Open-Source:**
  - `react-best-practices` (`vercel-labs/agent-skills`)
  - `web-design-guidelines` (`vercel-labs/agent-skills`)
  - `systematic-debugging` (`obra/superpowers`)
  - `verification-before-completion` (`obra/superpowers`)
  - `exam-prep-active-recall` (`ZeKaiNie/universal-examprep-skill`)
  - `design-md`, `stitch-design`, `stitch-react-components`, `stitch-taste-design` (`google-labs-code/stitch-skills`)
- **Custom Engineering (7):** `lh-dev-bootstrap`, `lh-patch-cycle`, `lh-agy-token-tuning`, `lh-ui-verify`, `lh-build-release`, `lh-maintenance-audit`, `lh-docs-sync`
- **Custom Learning & Pedagogy (6):** `lh-pedagogy-prompt-lab`, `lh-learner-profile-engine`, `lh-kg-pdf-obsidian`, `lh-practice-fsrs-tuning`, `lh-codebase-study-mode`, `lh-session-replay-audit`

### Local MCP Servers (`.agents/mcp_config.json`) & Fallback Policy

- **Local (`lh-*` prefix to avoid global collisions):** `lh-codegraph`, `lh-chrome-devtools`, `lh-context7`, `lh-pdf-docling`, `lh-obsidian-vault`, `lh-fetch-docs`.
- **Controlled global fallback:** `github` and `graphify` may be used only as documented fallback when needed.
- **Explicitly excluded:** `ai-memory` and `claude-mem` (cross-project memory contamination). Discovery manifests (`.agents/plugins.json`, `.agents/skills.json`, `.agents/agents.json`) suppress non-LearnHarness global plugins, skills, and agents while loading local plugin skills into isolated sessions.
- **Local Plugins (`.agents/plugins/`):**
  - `learnharness-ops` — `guard_isolation.py` hook + 4 audit scripts (`check_mechanics_sync.py`, `validate_prompts_contract.py`, `check_kg_integrity.py`, `audit_learning_sessions.py`).
  - `lh-superpowers` (`obra/superpowers` v7.0.1) — 15 engineering workflow skills + rule (`brainstorming`, `writing-plans`, `executing-plans`, `test-driven-development`, `subagent-driven-development`, etc.).
  - `lh-ponytail` (`DietrichGebert/ponytail` v5.3.3) — 6 minimal-diff discipline skills + rule (`ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`).
  - `impeccable` (v4.10.0) — UI routing rule + local `impeccable` skill/detector for `app/web/`.
- **Additional local skills:** `karpathy-guidelines`, `typescript-pro`, `api-design-principles`, `react-modernization`, `writing-for-agents`, `skill-creator` — routed by `.agents/rules/06-skill-routing.md`.

## 4. Verification, Maintenance & Git Policy

- **Isolation & standards audit:** `.\scripts\audit_isolation.ps1`
- **Engineering verification gate:** `.\scripts\verify_all.ps1` (`compileall` with `-x` exclusion, `unittest`, `npm run build`, `check_mechanics_sync.py`)
- **Learning pipeline evaluation:** `.\scripts\eval_learning_pipeline.ps1`
- **Maintenance & dev session:** `.\scripts\maintenance_patch.ps1 [-CheckOnly|-BackupData]` and `.\scripts\dev_session.ps1 [-Mode dev|desktop|agy]` (`-Mode agy` launches `agy --agent lh-orchestrator` cleanly isolated)
- **Git branch policy:** Never commit or push directly to `main`. Work on a dedicated non-`main` branch (`feat/*`, `fix/*`, `chore/*`, `docs/*`) and never auto-push without user review.

<!-- CODEGRAPH_START -->
 CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
