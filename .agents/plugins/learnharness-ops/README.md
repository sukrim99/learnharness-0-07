# LearnHarness Ops (`learnharness-ops`)

Self-contained operational plugin for `D:\CODE-REPO\learn-harnes-0-07` providing workspace isolation guards, mechanics synchronization checks, prompt contract validation, Knowledge Graph integrity checks, and read-only learning session audits.

## Scripts (`--help` First)

Every script supports `--help` and uses the repository's `app\.venv\Scripts\python.exe` interpreter (fallback `C:\Users\darma\.local\bin\python.exe`). When invoked via Antigravity plugin contexts, paths can be referenced via `${PLUGIN_ROOT}/scripts/<script>.py` (note: `.agents/hooks.json` uses explicit repo-relative paths for direct CLI execution).

1. **Isolation Hook Guard**
   ```powershell
   .\app\.venv\Scripts\python.exe "${PLUGIN_ROOT}/scripts/guard_isolation.py" --help
   ```
   Enforces `PreToolUse` / `PostToolUse` / `Stop` boundaries: blocks writes outside the repository root, blocks edits to immutable Craft Anything artifacts, and blocks destructive shell commands targeting `app/data/` or `main`/`master` force pushes.

2. **Mechanics Sync Verifier**
   ```powershell
   .\app\.venv\Scripts\python.exe .\.agents\plugins\learnharness-ops\scripts\check_mechanics_sync.py --help
   ```
   Verifies `app/mechanics.json`, `app/core/settings.py`, `app/core/layout.py`, and `app/MECHANICS.md` stay synchronized.

3. **Prompt Contract Validator**
   ```powershell
   .\app\.venv\Scripts\python.exe .\.agents\plugins\learnharness-ops\scripts\validate_prompts_contract.py --help
   ```
   Validates all 5 `PROMPT_ROLES`, ` ```lh-tool ` JSON blocks, `side` tool exclusion, `extractor`/`auditor` JSON schemas, and deterministic `detect_language_and_tone_brief` output.

4. **Knowledge Graph Integrity Checker (Read-Only)**
   ```powershell
   .\app\.venv\Scripts\python.exe .\.agents\plugins\learnharness-ops\scripts\check_kg_integrity.py --help
   ```
   Reads `app/data/graph/nodes.jsonl` and `chains.jsonl` without creating or mutating files, validates `n_*`/`arg_*` IDs, checks for dangling endpoints, self-loops, duplicate `chain_key`s, and tests `export_graph_to_markdown` in memory.

5. **Learning Session & FSRS Auditor (Read-Only)**
   ```powershell
   .\app\.venv\Scripts\python.exe .\.agents\plugins\learnharness-ops\scripts\audit_learning_sessions.py --help
   ```
   Reads `app/data/chats/*.json` and `app/data/flashcards/cards.json` without mutating files, reporting probe turn counts, `dont_know` anomalies, `thinking` rationale usage, UX1 handoff anomalies, token usage, and FSRS-6 flashcard stats.
