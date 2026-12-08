---
name: skill-creator
description: Create new skills, modify and improve existing skills, measure skill performance, and dynamically scaffold or delegate specialized custom agents and sub-agents in Google Antigravity CLI. Use when users want to create a skill from scratch, edit or optimize an existing skill, run evals or benchmarks to test a skill, optimize a skill's description for better triggering accuracy, or design and spawn a specialized custom agent / sub-agent (Agent Builder) for complex tasks.
disable-model-invocation: true
---

# Skill Creator & Dynamic Agent Builder (Google Antigravity CLI Edition)

A comprehensive toolkit for creating, validating, evaluating, and iteratively improving **Antigravity CLI Skills**, plus **Dynamic Agent & Sub-Agent Scaffolding (`Agent Builder`)** for designing, registering, and delegating specialized task agents on the fly.

---

## 1. Antigravity CLI Environment & Directory Conventions

When creating skills or agents on this system, always use native Antigravity CLI paths and tools:

- **Global Skills Directory**: `~/.gemini/config/skills/<skill-name>/SKILL.md` (`C:/Users/darma/.gemini/config/skills/<skill-name>/SKILL.md`)
- **Workspace Skills Directory**: `<workspace>/.agents/skills/<skill-name>/SKILL.md`
- **Global Plugins Directory**: `~/.gemini/config/plugins/<plugin-name>/` (bundles `skills/`, `agents/`, `rules/AGENTS.md`, `hooks.json`, `mcp_config.json`)
- **Workspace Agents Directory**: `<workspace>/.agents/agents/<agent-name>.md`
- **Bundled Skill Agents**: `<skill-dir>/agents/<agent-name>.md`
- **Native Antigravity Tools**:
  - File I/O: `read_file`, `write_file`, `edit_file`
  - Shell Execution: `run_command` (always try `BypassSandbox: false` first)
  - User Interaction: `ask_question` (structured multiple-choice clarification)
  - Sub-Agent Orchestration: `define_subagent`, `invoke_subagent`, `send_message`, `manage_subagents`

---

## 2. Mode A: Creating, Evaluating, and Improving a Skill

At a high level, the process of creating or improving a skill goes like this:

1. **Capture Intent**: Understand what the user wants the skill to do and how it should be triggered.
2. **Scaffold & Draft the Skill**: Use `scripts/init_skill.py` and write `SKILL.md` + bundled `scripts/`, `references/`, `assets/`, or `agents/`.
3. **Validate Structure**: Run `scripts/quick_validate.py <skill-dir>` to verify YAML frontmatter and naming compliance.
4. **Test & Evaluate**: Design realistic test prompts (`evals/evals.json`) and run `with_skill` vs `without_skill` comparisons using `invoke_subagent`.
5. **Review & Benchmark**: Grade runs with `agents/grader.md`, aggregate metrics via `scripts/aggregate_benchmark.py`, and launch the HTML viewer via `eval-viewer/generate_review.py`.
6. **Iterate & Package**: Refine the skill, optimize trigger descriptions (`scripts/run_loop.py`), and optionally package into `.skill` (`scripts/package_skill.py`).

### Step 2.1: Capture Intent & Interview

1. **Extract context from the conversation first**: If the user says "turn this workflow into a skill", extract the tools used, sequence of steps, corrections made, and input/output formats from the session history before asking questions.
2. **Clarify open questions** (via `ask_question` or concise prose):
   - What should this skill enable the agent to do?
   - When should this skill trigger? (what user phrases/contexts)
   - Where should it live? (Workspace `.agents/skills/` vs Global `~/.gemini/config/skills/`)
   - What is the expected output format, and should we set up test cases (`evals`)?

### Step 2.2: Scaffold & Write the Skill

Run `scripts/init_skill.py` to scaffold a clean directory structure:

```powershell
python ".agents/skills/skill-creator/scripts/init_skill.py" <skill-name> `
  --description "<What it does and when to use it>" `
  [--global | --path <custom-dir>] `
  [--with-scripts] [--with-references] [--with-assets] [--with-agents]
```

#### Anatomy of a High-Performing Skill
```text
skill-name/
├── SKILL.md              # Required: YAML frontmatter (name, description) + core instructions (<500 lines)
├── scripts/              # Optional: Deterministic Python/PowerShell helpers
├── references/           # Optional: Detailed docs/schemas loaded on-demand via read_file
├── assets/               # Optional: Templates, HTML viewers, static assets
└── agents/               # Optional: Specialized sub-agent definitions (.md / .subagent.json)
```

#### Progressive Disclosure & Writing Principles
1. **Metadata (`name` + `description`)**: Always in context (~100 words). Make the `description` slightly "pushy" and explicit about both what the skill does and specific user contexts/keywords that should trigger it. Never use `<` or `>` in `description`.
2. **Core `SKILL.md` body**: Keep under **500 lines**. Tell the agent clearly when to read files in `references/` or execute scripts in `scripts/`.
3. **Explain the "Why"**: Explain the reasoning behind important steps rather than relying on brittle, all-caps `ALWAYS`/`NEVER` rules without context.
4. **Validate immediately**:
   ```powershell
   python ".agents/skills/skill-creator/scripts/quick_validate.py" "<path/to/skill>"
   ```

### Step 2.3: Running Test Cases & Sub-Agent Evaluation

When testing a skill on evaluation prompts (`evals/evals.json`):

1. **Spawn Parallel Runs (`with_skill` and `without_skill`)**:
   Use `invoke_subagent` (with `TypeName: "self"` or a dedicated executor subagent) to run each test prompt with the skill loaded and as a baseline without the skill.
   Organize results in `<skill-name>-workspace/iteration-<N>/eval-<ID>/<with_skill|without_skill>/run-<K>/outputs/`.
2. **Draft Assertions & Capture Timing**:
   Save `eval_metadata.json` (`eval_id`, `eval_name`, `prompt`, `assertions`) and `timing.json` (`total_tokens`, `duration_ms`, `total_duration_seconds`).
3. **Grade Runs via `agents/grader.md`**:
   Read [`agents/grader.md`](agents/grader.md) and spawn a grading subagent (`define_subagent` / `invoke_subagent`) to evaluate assertions against transcripts and output files, producing `grading.json` with exact keys `text`, `passed`, `evidence`.
4. **Aggregate Benchmark & Launch Viewer**:
   ```powershell
   python ".agents/skills/skill-creator/scripts/aggregate_benchmark.py" "<workspace>/iteration-1" --skill-name "<skill-name>"
   python ".agents/skills/skill-creator/eval-viewer/generate_review.py" "<workspace>/iteration-1" --skill-name "<skill-name>" --benchmark "<workspace>/iteration-1/benchmark.json" --static "<workspace>/iteration-1/eval_review.html"
   ```
   *(Note: Use `--static <output.html>` in sandboxed environments or when a standalone HTML file is preferred over a live local HTTP server.)*
5. **Blind Comparison & Deep Analysis (Optional)**:
   Use [`agents/comparator.md`](agents/comparator.md) for blind A/B grading and [`agents/analyzer.md`](agents/analyzer.md) to surface why one version won. See [`references/schemas.md`](references/schemas.md) for exact JSON schemas.

### Step 2.4: Description Optimization & Packaging

- **Package into `.skill` archive**:
  ```powershell
  python ".agents/skills/skill-creator/scripts/package_skill.py" "<path/to/skill-folder>" "[output-dir]"
  ```
- **Automated Description Optimization**:
  Use `scripts/run_eval.py`, `scripts/improve_description.py`, `scripts/run_loop.py`, and `scripts/generate_report.py` to test 20 should-trigger / should-not-trigger queries and iteratively refine the skill's `description`.

---

## 3. Mode B: Dynamic Agent & Sub-Agent Scaffolding (`Agent Builder`)

Whenever a user asks to create a custom agent/sub-agent, OR when a complex multi-stage task benefits from delegating work to a specialized agent with strict boundaries, follow the **Agent Builder Protocol** (detailed in [`references/agent-builder.md`](references/agent-builder.md)).

### Step 3.1: Design the 6-Part Agent Specification

Every specialized agent MUST define these 6 core sections:
1. **Role**: Concise 2–5 word specialist title (e.g. `"BIM Quantity Extractor"`, `"Contract Risk Auditor"`).
2. **Objective**: Specific, verifiable mission and expected output deliverables.
3. **Allowed Tools**: Minimal required privilege profile (`read-only`, `write`, `mcp`, or `full`).
4. **File Scope**: Explicit `Scope Lock` defining which directories/files may be read or modified.
5. **Verification Step**: Mandatory checks (validation scripts, exit code 0, file checks) before completion.
6. **Stop Conditions**: Conditions under which the agent must immediately halt and escalate to the parent agent.

### Step 3.2: Scaffold the Agent Definition via `scripts/init_agent.py`

Run `scripts/init_agent.py` to automatically generate both the Markdown definition (`<agent-name>.md`) and the runtime subagent payload (`<agent-name>.subagent.json`):

```powershell
python ".agents/skills/skill-creator/scripts/init_agent.py" <agent-name> `
  --role "<2-5 Word Role>" `
  --objective "<Clear actionable objective>" `
  --tools <read-only|write|mcp|full> `
  --scope "<Permitted read/write paths>" `
  --verification "<Verification steps before reporting done>" `
  --stop-conditions "<When to stop and ask/escalate>" `
  --model <inherit|flash_lite|flash|pro> `
  --workspace <inherit|branch|share> `
  [--output-dir <dir> | --plugin <plugin-name> | --global]
```

Validate the generated agent with `quick_validate.py --agent`:

```powershell
python ".agents/skills/skill-creator/scripts/quick_validate.py" --agent "<path/to/agent.md>"
```

### Step 3.3: Register & Delegate at Runtime (`define_subagent` + `invoke_subagent`)

To immediately deploy the newly created agent in the active Antigravity session:

1. **Register with `define_subagent`**:
   Pass `Name`, `Description`, `SystemPrompt` (the 6-section Markdown body), `EnableWriteTools`, `EnableMCPTools`, and `EnableSubagentTools` from `<agent-name>.subagent.json`.
2. **Launch with `invoke_subagent`**:
   Pass `TypeName` (`<agent-name>`), `Role`, `Prompt` (specific task + file paths), `Model` (`inherit`), and `Workspace` (`inherit`, `branch`, or `share`).
3. **Await Reactive Notification**:
   Do not poll in a loop—Antigravity automatically wakes you when the sub-agent completes its work and reports back.

---

## 4. Bundled Reference & Script Inventory

- [`scripts/init_skill.py`](scripts/init_skill.py) — Scaffold a new Antigravity Skill directory (`SKILL.md` + optional subfolders).
- [`scripts/init_agent.py`](scripts/init_agent.py) — Scaffold a specialized Dynamic Agent / Sub-Agent (`.md` + `.subagent.json`).
- [`scripts/quick_validate.py`](scripts/quick_validate.py) — Validate a Skill directory or an Agent definition (`--agent`).
- [`scripts/package_skill.py`](scripts/package_skill.py) — Package a validated skill into a distributable `.skill` zip archive.
- [`scripts/aggregate_benchmark.py`](scripts/aggregate_benchmark.py) — Aggregate evaluation runs into `benchmark.json` and `benchmark.md`.
- [`scripts/run_eval.py`](scripts/run_eval.py) & [`scripts/run_loop.py`](scripts/run_loop.py) — Evaluate and iteratively optimize skill trigger descriptions.
- [`eval-viewer/generate_review.py`](eval-viewer/generate_review.py) — Generate interactive HTML evaluation review pages.
- [`references/agent-builder.md`](references/agent-builder.md) — Complete guide for Dynamic Agent & Sub-Agent Scaffolding.
- [`references/schemas.md`](references/schemas.md) — JSON schemas for `evals.json`, `grading.json`, `benchmark.json`, and `comparison.json`.
- [`agents/grader.md`](agents/grader.md), [`agents/comparator.md`](agents/comparator.md), [`agents/analyzer.md`](agents/analyzer.md) — Specialized evaluation sub-agents.
