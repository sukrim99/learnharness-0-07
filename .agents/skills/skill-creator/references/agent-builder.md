# Dynamic Agent & Sub-Agent Scaffolding (`Agent Builder`) — Reference Guide

This document defines the standard architecture, templates, CLI tooling, and runtime delegation protocols for creating and invoking **Specialized Task Agents / Sub-Agents** in Google Antigravity CLI.

---

## 1. When to Create a Skill vs. a Specialized Agent

| Dimension | Antigravity Skill (`SKILL.md`) | Specialized Agent / Sub-Agent (`AGENT.md` + `define_subagent`) |
|-----------|-------------------------------|----------------------------------------------------------------|
| **Primary Purpose** | Reusable domain instructions, scripts, and templates loaded on-demand into an agent's context | Isolated execution worker with its own context window, tool restrictions, and scope lock |
| **Execution Context** | Runs inline inside the current conversation | Runs asynchronously in an isolated sub-conversation (`inherit`, `branch`, or `share` workspace) |
| **Best Used When** | You want consistent domain procedures, deterministic scripts, or file templates across sessions | A complex task requires parallel execution, heavy context isolation, strict read/write boundaries, or multi-agent verification |
| **Persistence** | Global (`~/.gemini/config/skills/<name>/SKILL.md`) or Workspace (`.agents/skills/<name>/SKILL.md`) | Runtime (`define_subagent` + `invoke_subagent`) AND/OR Persistent Markdown (`~/.gemini/config/plugins/<plugin>/agents/<name>.md`, `.agents/agents/<name>.md`, or `<skill>/agents/<name>.md`) |

---

## 2. Standard 6-Part Agent Definition Schema

Every specialized agent created by `skill-creator` MUST include these 6 mandatory sections (enforced by `scripts/quick_validate.py --agent`):

1. **Role**: A 2–5 word job title and identity (`e.g., "Quantity Takeoff Auditor"`, `"Security & Schema Validator"`).
2. **Objective**: Clear, measurable mission and exact deliverables expected from the agent.
3. **Allowed Tools**: Explicit tool profile mapping to Antigravity's native subagent capabilities:
   - `read-only`: `EnableWriteTools=false`, `EnableMCPTools=false`, `EnableSubagentTools=false` (`read_file`, `search_web`, `send_message`)
   - `write`: `EnableWriteTools=true`, `EnableMCPTools=false`, `EnableSubagentTools=false` (`read_file`, `write_file`, `edit_file`, `run_command`, `send_message`)
   - `mcp`: `EnableWriteTools=true`, `EnableMCPTools=true`, `EnableSubagentTools=false` (adds `call_mcp_tool`, `list_resources`, `read_resource`)
   - `full`: `EnableWriteTools=true`, `EnableMCPTools=true`, `EnableSubagentTools=true` (adds child subagent orchestration)
4. **File Scope**: Strict directory/file whitelist (`Scope Lock`). The subagent must never write or delete outside this scope.
5. **Verification Step**: Deterministic checks (exit codes, schema validation, file existence) the agent must run before reporting completion.
6. **Stop Conditions**: Explicit triggers that require the subagent to halt immediately and escalate to the parent agent rather than guessing.

---

## 3. Automated Scaffolding via `scripts/init_agent.py`

Run `init_agent.py` to generate both the persistent Markdown definition (`<name>.md`) and the ready-to-call Antigravity tool payload (`<name>.subagent.json`):

```powershell
python "C:/Users/darma/.gemini/config/skills/skill-creator/scripts/init_agent.py" <agent-name> `
  --role "<2-5 Word Role Title>" `
  --objective "<Detailed actionable objective>" `
  --tools <read-only|write|mcp|full> `
  --scope "<Allowed read/write paths>" `
  --verification "<Verification checklist>" `
  --stop-conditions "<Escalation triggers>" `
  --model <inherit|flash_lite|flash|pro> `
  --workspace <inherit|branch|share> `
  [--output-dir <path> | --plugin <plugin-name> | --global]
```

### Validate the Generated Agent

```powershell
python "C:/Users/darma/.gemini/config/skills/skill-creator/scripts/quick_validate.py" --agent "<path/to/agent.md>"
python "C:/Users/darma/.gemini/config/skills/skill-creator/scripts/quick_validate.py" --agent "<path/to/agent.subagent.json>"
```

---

## 4. Runtime Registration & Delegation in Antigravity CLI

Once an agent definition is designed or scaffolded, register and launch it dynamically using Antigravity's native tools:

### Step A: Register the Sub-Agent Type (`define_subagent`)
Call `define_subagent` using the fields generated in `<name>.subagent.json`:
- `Name`: `"<agent-name>"`
- `Description`: `"<when to use this specialized agent>"`
- `SystemPrompt`: `"<full 6-section Markdown body from <name>.md>"`
- `EnableWriteTools`: `true` or `false`
- `EnableMCPTools`: `true` or `false`
- `EnableSubagentTools`: `true` or `false`

### Step B: Dispatch the Sub-Agent (`invoke_subagent`)
Call `invoke_subagent` to launch one or more instances in the background:
- `TypeName`: `"<agent-name>"`
- `Role`: `"<2-5 Word Role Title>"`
- `Prompt`: `"<Task-specific instructions, input file paths, and expected output path>"`
- `Model`: `"inherit"` (default), `"flash_lite"`, `"flash"`, or `"pro"`
- `Workspace`:
  - `"inherit"`: Shares the current workspace directory (use when writing to disjoint files/folders).
  - `"branch"`: Creates an isolated branched workspace clone (ideal for risky edits or parallel A/B experiments).
  - `"share"`: Creates a lightweight shared-repo worktree.

### Step C: Reactive Wakeup (No Polling)
Antigravity automatically wakes the parent agent when a subagent completes or sends a message via `send_message`. Do **not** poll `manage_subagents` in a loop; either continue independent work or end your turn to wait for the subagent's completion notification.
