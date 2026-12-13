#!/usr/bin/env python3
"""
Dynamic Agent & Sub-Agent Scaffolder (Agent Builder) for Google Antigravity CLI.

Generates:
1. A structured Agent Definition Markdown file (<agent-name>.md) containing:
   - YAML Frontmatter (name, description, role, tool profile, workspace mode, model)
   - Standard sections: Role, Objective, Allowed Tools, File Scope, Verification Step, Stop Conditions
2. A ready-to-use Antigravity runtime registration payload (<agent-name>.subagent.json)
   compatible with `define_subagent` and `invoke_subagent`.

Usage:
    python scripts/init_agent.py <agent-name> \\
        --role "Specialized Role Title" \\
        --objective "Clear, actionable mission for this agent" \\
        [--tools read-only|write|mcp|full] \\
        [--scope "Allowed directories and file patterns"] \\
        [--verification "Mandatory checks before completion"] \\
        [--stop-conditions "When to halt and escalate to parent agent"] \\
        [--workspace inherit|branch|share] \\
        [--model inherit|flash_lite|flash|pro] \\
        [--output-dir <dir>] \\
        [--plugin <plugin-name>]
"""

import argparse
import json
import re
import sys
from pathlib import Path

TOOL_PROFILES = {
    "read-only": {
        "EnableWriteTools": False,
        "EnableMCPTools": False,
        "EnableSubagentTools": False,
        "allowed_tools_list": [
            "`read_file` — Read text, PDF, image, audio, or video files",
            "`search_web` — Search documentation and web references (if network enabled)",
            "`send_message` — Report status or findings to parent/peer agents",
        ],
    },
    "write": {
        "EnableWriteTools": True,
        "EnableMCPTools": False,
        "EnableSubagentTools": False,
        "allowed_tools_list": [
            "`read_file` — Inspect source files and documentation",
            "`write_file` / `edit_file` — Create and modify files strictly within the allowed File Scope",
            "`run_command` — Execute verification scripts, builds, and tests (try sandboxed first)",
            "`send_message` — Communicate findings and status to parent agent",
        ],
    },
    "mcp": {
        "EnableWriteTools": True,
        "EnableMCPTools": True,
        "EnableSubagentTools": False,
        "allowed_tools_list": [
            "`read_file` / `write_file` / `edit_file` — File operations within allowed File Scope",
            "`run_command` — Execute shell/Python commands in sandbox",
            "`call_mcp_tool` / `list_resources` / `read_resource` — Interact with configured MCP servers",
            "`send_message` — Communicate with parent agent",
        ],
    },
    "full": {
        "EnableWriteTools": True,
        "EnableMCPTools": True,
        "EnableSubagentTools": True,
        "allowed_tools_list": [
            "`read_file` / `write_file` / `edit_file` — Full file manipulation within File Scope",
            "`run_command` — Execute commands and verification suites",
            "`call_mcp_tool` / `list_resources` / `read_resource` — MCP server integration",
            "`define_subagent` / `invoke_subagent` / `manage_subagents` — Orchestrate child subagents",
            "`send_message` — Coordinate across the agent hierarchy",
        ],
    },
}

AGENT_MD_TEMPLATE = """---
name: {name}
description: "{description}"
role: "{role}"
tool_profile: {tool_profile}
enable_write_tools: {enable_write}
enable_mcp_tools: {enable_mcp}
enable_subagent_tools: {enable_subagents}
default_model: {model}
default_workspace: {workspace}
---

# {role} (`{name}`)

## 1. Role

You are **{role}** (`{name}`), a specialized sub-agent operating within Google Antigravity CLI.
{description}

## 2. Objective

{objective}

## 3. Allowed Tools

- **Tool Profile**: `{tool_profile}` (`EnableWriteTools={enable_write}`, `EnableMCPTools={enable_mcp}`, `EnableSubagentTools={enable_subagents}`)
{tools_bullets}

## 4. File Scope

{scope}

- **Strict Scope Lock**: Do NOT create, modify, or delete any files outside the designated File Scope above.
- **Data Preservation**: Preserve existing user comments, unrelated files, and configurations unless explicitly instructed.

## 5. Verification Step

Before reporting completion to the parent agent, you MUST execute the following verification protocol:
{verification}

## 6. Stop Conditions

Immediately halt execution and report back to the parent agent (do NOT guess or bypass) if any of the following occur:
{stop_conditions}
"""


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass


def validate_agent_name(name: str) -> str:
    slug = name.strip().lower().replace(" ", "-")
    if not re.match(r"^[a-z0-9_-]+$", slug) or slug.startswith("-") or slug.endswith("-") or "--" in slug:
        raise ValueError(
            f"Invalid agent name '{name}'. Use lowercase letters, digits, hyphens, or underscores."
        )
    if len(slug) > 64:
        raise ValueError(f"Agent name too long ({len(slug)} chars, max 64).")
    return slug


def resolve_agent_output_dir(
    output_dir: str | None,
    plugin_name: str | None,
    use_global: bool,
) -> Path:
    if output_dir:
        return Path(output_dir).expanduser().resolve()
    if plugin_name:
        return Path.home() / ".gemini" / "config" / "plugins" / plugin_name / "agents"
    if use_global:
        return Path.home() / ".gemini" / "config" / "skills" / "skill-creator" / "agents"
    return Path.cwd() / ".agents" / "agents"


def build_agent_artifacts(
    name: str,
    role: str,
    objective: str,
    description: str | None,
    tool_profile: str,
    scope: str,
    verification: str,
    stop_conditions: str,
    model: str,
    workspace: str,
    target_dir: Path,
    force: bool = False,
) -> tuple[Path, Path]:
    target_dir.mkdir(parents=True, exist_ok=True)
    md_path = target_dir / f"{name}.md"
    json_path = target_dir / f"{name}.subagent.json"

    if (md_path.exists() or json_path.exists()) and not force:
        raise FileExistsError(
            f"Agent files already exist in {target_dir}. Use --force to overwrite."
        )

    profile = TOOL_PROFILES[tool_profile]
    desc = (
        description.strip()
        if description
        else f"Specialized {role} agent. Use when task requires: {objective.strip()}"
    ).replace("<", "").replace(">", "").replace('"', "'")

    tools_bullets = "\n".join(f"- {item}" for item in profile["allowed_tools_list"])

    md_content = AGENT_MD_TEMPLATE.format(
        name=name,
        description=desc,
        role=role.strip(),
        tool_profile=tool_profile,
        enable_write=str(profile["EnableWriteTools"]).lower(),
        enable_mcp=str(profile["EnableMCPTools"]).lower(),
        enable_subagents=str(profile["EnableSubagentTools"]).lower(),
        model=model,
        workspace=workspace,
        objective=objective.strip(),
        tools_bullets=tools_bullets,
        scope=scope.strip(),
        verification=verification.strip(),
        stop_conditions=stop_conditions.strip(),
    )

    # Extract body after frontmatter for SystemPrompt
    body_start = md_content.find("\n---\n", 4)
    system_prompt = md_content[body_start + 5 :].strip() if body_start != -1 else md_content

    subagent_payload = {
        "define_subagent": {
            "Name": name,
            "Description": desc,
            "SystemPrompt": system_prompt,
            "EnableWriteTools": profile["EnableWriteTools"],
            "EnableMCPTools": profile["EnableMCPTools"],
            "EnableSubagentTools": profile["EnableSubagentTools"],
        },
        "invoke_subagent_template": {
            "TypeName": name,
            "Role": role.strip(),
            "Prompt": f"Execute your objective: {objective.strip()}",
            "Model": model,
            "Workspace": workspace,
        },
    }

    md_path.write_text(md_content, encoding="utf-8")
    json_path.write_text(
        json.dumps(subagent_payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return md_path, json_path


def main() -> None:
    _configure_stdio()
    parser = argparse.ArgumentParser(
        description="Scaffold a specialized Dynamic Agent / Sub-Agent for Antigravity CLI."
    )
    parser.add_argument("name", help="Unique agent name in kebab-case (e.g. qto-auditor)")
    parser.add_argument(
        "--role",
        required=True,
        help="2-5 word job title for the agent (e.g. 'Quantity Takeoff Auditor')",
    )
    parser.add_argument(
        "--objective",
        required=True,
        help="Primary mission and expected deliverables of the agent",
    )
    parser.add_argument(
        "--description",
        default=None,
        help="When this subagent should be invoked (defaults to auto-generated from role + objective)",
    )
    parser.add_argument(
        "--tools",
        choices=list(TOOL_PROFILES.keys()),
        default="write",
        help="Tool access profile: read-only, write (default), mcp, or full",
    )
    parser.add_argument(
        "--scope",
        default="- Allowed to read workspace files relevant to the task.\n- Write operations restricted strictly to designated output directories or scratch space.",
        help="File Scope Lock definition",
    )
    parser.add_argument(
        "--verification",
        default="1. Verify all generated or modified files exist and are non-empty.\n2. Run applicable validation scripts or syntax checks and confirm exit code 0.\n3. Summarize evidence and clickable file links in the final response.",
        help="Mandatory verification steps before completion",
    )
    parser.add_argument(
        "--stop-conditions",
        default="1. Required input files or dependencies are missing or corrupted.\n2. Performing the action would require modifying files outside the permitted File Scope.\n3. A destructive operation or external network/system package installation is needed.",
        help="Stop conditions that require halting and escalating to the parent agent",
    )
    parser.add_argument(
        "--model",
        choices=["inherit", "flash_lite", "flash", "pro"],
        default="inherit",
        help="Default model for invoke_subagent (default: inherit)",
    )
    parser.add_argument(
        "--workspace",
        choices=["inherit", "branch", "share"],
        default="inherit",
        help="Workspace isolation mode for invoke_subagent (default: inherit)",
    )
    parser.add_argument(
        "--output-dir",
        default=None,
        help="Target directory for generated agent files",
    )
    parser.add_argument(
        "--plugin",
        default=None,
        help="Save into global plugin agents directory (~/.gemini/config/plugins/<plugin>/agents/)",
    )
    parser.add_argument(
        "--global",
        dest="use_global",
        action="store_true",
        help="Save into global skill-creator agents directory (~/.gemini/config/skills/skill-creator/agents/)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite existing agent files if present",
    )
    args = parser.parse_args()

    try:
        slug = validate_agent_name(args.name)
        target_dir = resolve_agent_output_dir(args.output_dir, args.plugin, args.use_global)
        md_path, json_path = build_agent_artifacts(
            name=slug,
            role=args.role,
            objective=args.objective,
            description=args.description,
            tool_profile=args.tools,
            scope=args.scope,
            verification=args.verification,
            stop_conditions=args.stop_conditions,
            model=args.model,
            workspace=args.workspace,
            target_dir=target_dir,
            force=args.force,
        )
        print(f"Successfully scaffolded agent '{slug}':")
        print(f"  Markdown Definition : {md_path}")
        print(f"  Subagent Payload    : {json_path}")
        sys.exit(0)
    except Exception as e:
        print(f"Error initializing agent: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
