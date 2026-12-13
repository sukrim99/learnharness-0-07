#!/usr/bin/env python3
"""
Quick validation script for Antigravity CLI Skills and Dynamic Agents.

Usage:
    python scripts/quick_validate.py <skill_directory>
    python scripts/quick_validate.py --agent <agent_md_or_json_path>
"""

import argparse
import json
import re
import sys
from pathlib import Path

try:
    import yaml
except ImportError:
    yaml = None

ALLOWED_SKILL_PROPERTIES = {
    "name",
    "description",
    "license",
    "allowed-tools",
    "metadata",
    "compatibility",
    "version",
    "core_max_lines",
}

REQUIRED_AGENT_SECTIONS = [
    "Role",
    "Objective",
    "Allowed Tools",
    "File Scope",
    "Verification Step",
    "Stop Conditions",
]


def _configure_stdio() -> None:
    """Ensure UTF-8 output on Windows consoles."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass


def _parse_yaml_fallback(frontmatter_text: str) -> dict:
    """Minimal YAML frontmatter parser when PyYAML is unavailable."""
    result: dict = {}
    lines = frontmatter_text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            i += 1
            continue
        if ":" in line and not line.startswith((" ", "\t")):
            key, val = line.split(":", 1)
            key = key.strip()
            val = val.strip()
            if val in (">", "|", ">-", "|-", ""):
                cont = []
                i += 1
                while i < len(lines) and (
                    lines[i].startswith("  ") or lines[i].startswith("\t")
                ):
                    cont.append(lines[i].strip())
                    i += 1
                result[key] = " ".join(cont) if val else cont
                continue
            result[key] = val.strip('"').strip("'")
        i += 1
    return result


def _load_frontmatter(frontmatter_text: str) -> dict:
    if yaml is not None:
        parsed = yaml.safe_load(frontmatter_text)
        if not isinstance(parsed, dict):
            raise ValueError("Frontmatter must be a YAML dictionary")
        return parsed
    return _parse_yaml_fallback(frontmatter_text)


def validate_skill(skill_path: str | Path) -> tuple[bool, str]:
    """Validate an Antigravity CLI skill directory."""
    skill_path = Path(skill_path)

    skill_md = skill_path / "SKILL.md"
    if not skill_md.exists():
        return False, "SKILL.md not found"

    content = skill_md.read_text(encoding="utf-8").replace("\r\n", "\n")
    if not content.startswith("---"):
        return False, "No YAML frontmatter found"

    match = re.match(r"^---\n(.*?)\n---", content, re.DOTALL)
    if not match:
        return False, "Invalid frontmatter format"

    frontmatter_text = match.group(1)

    try:
        frontmatter = _load_frontmatter(frontmatter_text)
    except Exception as e:
        return False, f"Invalid YAML in frontmatter: {e}"

    unexpected_keys = set(frontmatter.keys()) - ALLOWED_SKILL_PROPERTIES
    if unexpected_keys:
        return (
            False,
            f"Unexpected key(s) in SKILL.md frontmatter: {', '.join(sorted(unexpected_keys))}. "
            f"Allowed properties are: {', '.join(sorted(ALLOWED_SKILL_PROPERTIES))}",
        )

    if "name" not in frontmatter:
        return False, "Missing 'name' in frontmatter"
    if "description" not in frontmatter:
        return False, "Missing 'description' in frontmatter"

    name = frontmatter.get("name", "")
    if not isinstance(name, str):
        return False, f"Name must be a string, got {type(name).__name__}"
    name = name.strip()
    if not name:
        return False, "Name cannot be empty"

    if not re.match(r"^[a-z0-9_-]+$", name):
        return (
            False,
            f"Name '{name}' should be kebab-case or snake_case (lowercase letters, digits, hyphens, underscores only)",
        )
    if name.startswith("-") or name.endswith("-") or "--" in name:
        return (
            False,
            f"Name '{name}' cannot start/end with hyphen or contain consecutive hyphens",
        )
    if len(name) > 64:
        return (
            False,
            f"Name is too long ({len(name)} characters). Maximum is 64 characters.",
        )

    description = frontmatter.get("description", "")
    if not isinstance(description, str):
        return False, f"Description must be a string, got {type(description).__name__}"
    description = description.strip()
    if not description:
        return False, "Description cannot be empty"
    if "<" in description or ">" in description:
        return False, "Description cannot contain angle brackets (< or >)"
    if len(description) > 1024:
        return (
            False,
            f"Description is too long ({len(description)} characters). Maximum is 1024 characters.",
        )

    compatibility = frontmatter.get("compatibility", "")
    if compatibility:
        if not isinstance(compatibility, str):
            return (
                False,
                f"Compatibility must be a string, got {type(compatibility).__name__}",
            )
        if len(compatibility) > 500:
            return (
                False,
                f"Compatibility is too long ({len(compatibility)} characters). Maximum is 500 characters.",
            )

    return True, "Skill is valid!"


def validate_agent(agent_path: str | Path) -> tuple[bool, str]:
    """Validate an Antigravity CLI Dynamic Agent / Sub-Agent definition (.md or .json)."""
    path = Path(agent_path)
    if not path.exists():
        return False, f"Agent definition not found: {path}"

    if path.suffix.lower() == ".json":
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except Exception as e:
            return False, f"Invalid JSON in {path.name}: {e}"

        define_args = data.get("define_subagent", data)
        required_keys = {"Name", "Description", "SystemPrompt"}
        missing = required_keys - set(define_args.keys())
        if missing:
            return (
                False,
                f"Missing required define_subagent key(s): {', '.join(sorted(missing))}",
            )

        sys_prompt = define_args.get("SystemPrompt", "")
        missing_sections = [
            sec for sec in REQUIRED_AGENT_SECTIONS if sec.lower() not in sys_prompt.lower()
        ]
        if missing_sections:
            return (
                False,
                f"SystemPrompt missing required standard section(s): {', '.join(missing_sections)}",
            )
        return True, "Agent JSON payload is valid!"

    # Markdown agent validation
    content = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    if content.startswith("---"):
        match = re.match(r"^---\n(.*?)\n---", content, re.DOTALL)
        if not match:
            return False, "Invalid YAML frontmatter in agent markdown"
        try:
            fm = _load_frontmatter(match.group(1))
        except Exception as e:
            return False, f"Invalid YAML in agent frontmatter: {e}"
        if not fm.get("name") or not fm.get("description"):
            return False, "Agent frontmatter must include 'name' and 'description'"

    missing_sections = [
        sec for sec in REQUIRED_AGENT_SECTIONS if sec.lower() not in content.lower()
    ]
    if missing_sections:
        return (
            False,
            f"Agent markdown missing required section(s): {', '.join(missing_sections)}",
        )

    return True, "Agent definition is valid!"


def main() -> None:
    _configure_stdio()
    parser = argparse.ArgumentParser(
        description="Validate an Antigravity CLI Skill directory or Agent definition."
    )
    parser.add_argument(
        "target",
        help="Path to the skill directory (or agent file when --agent is set)",
    )
    parser.add_argument(
        "--agent",
        action="store_true",
        help="Validate a Dynamic Agent / Sub-Agent definition (.md or .subagent.json)",
    )
    args = parser.parse_args()

    if args.agent:
        valid, message = validate_agent(args.target)
    else:
        valid, message = validate_skill(args.target)

    print(message)
    sys.exit(0 if valid else 1)


if __name__ == "__main__":
    main()
