#!/usr/bin/env python3
"""
Initialize/scaffold a new Antigravity CLI Skill directory.

Usage:
    python scripts/init_skill.py <skill-name> [options]

Examples:
    python scripts/init_skill.py pdf-extractor --description "Use when extracting structured tables from PDF files."
    python scripts/init_skill.py api-auditor --global --with-scripts --with-references
"""

import argparse
import re
import sys
from pathlib import Path

SKILL_MD_TEMPLATE = """---
name: {name}
description: "{description}"
---

# {title}

## Overview

{overview}

## Workflow

1. **Inspect Context**: Read relevant files using `read_file` and check project constraints.
2. **Execute Core Task**: Perform the specialized workflow steps below.
3. **Verify Output**: Validate deliverables before reporting completion.

## Instructions

- Keep intermediate steps reproducible and concise.
- Prefer bundled scripts in `scripts/` for deterministic operations.
- Consult `references/` only when detailed domain schemas or edge cases are needed.
"""


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass


def validate_name(name: str) -> str:
    slug = name.strip().lower().replace(" ", "-")
    if not re.match(r"^[a-z0-9_-]+$", slug) or slug.startswith("-") or slug.endswith("-") or "--" in slug:
        raise ValueError(
            f"Invalid skill name '{name}'. Must use lowercase letters, digits, and single hyphens."
        )
    if len(slug) > 64:
        raise ValueError(f"Skill name too long ({len(slug)} chars, max 64).")
    return slug


def resolve_target_dir(
    skill_name: str,
    custom_path: str | None,
    use_global: bool,
) -> Path:
    if custom_path:
        base = Path(custom_path).expanduser().resolve()
        return base if base.name == skill_name else base / skill_name
    if use_global:
        return Path.home() / ".gemini" / "config" / "skills" / skill_name
    return Path.cwd() / ".agents" / "skills" / skill_name


def init_skill(
    name: str,
    description: str,
    target_dir: Path,
    with_scripts: bool = False,
    with_references: bool = False,
    with_assets: bool = False,
    with_agents: bool = False,
    force: bool = False,
) -> Path:
    skill_md_path = target_dir / "SKILL.md"
    if skill_md_path.exists() and not force:
        raise FileExistsError(
            f"Skill already exists at {target_dir}. Pass --force to overwrite."
        )

    target_dir.mkdir(parents=True, exist_ok=True)

    title = " ".join(word.capitalize() for word in name.replace("_", "-").split("-"))
    clean_desc = description.strip().replace("<", "").replace(">", "").replace('"', "'")
    overview = f"Provides reusable workflows and domain guidance for **{title}** in Antigravity CLI."

    content = SKILL_MD_TEMPLATE.format(
        name=name,
        description=clean_desc,
        title=title,
        overview=overview,
    )
    skill_md_path.write_text(content, encoding="utf-8")

    if with_scripts:
        scripts_dir = target_dir / "scripts"
        scripts_dir.mkdir(exist_ok=True)
        (scripts_dir / "__init__.py").write_text("", encoding="utf-8")

    if with_references:
        refs_dir = target_dir / "references"
        refs_dir.mkdir(exist_ok=True)
        (refs_dir / "reference.md").write_text(
            f"# {title} — Reference Guide\n\nDetailed reference material for `{name}`.\n",
            encoding="utf-8",
        )

    if with_assets:
        (target_dir / "assets").mkdir(exist_ok=True)

    if with_agents:
        (target_dir / "agents").mkdir(exist_ok=True)

    return target_dir


def main() -> None:
    _configure_stdio()
    parser = argparse.ArgumentParser(
        description="Scaffold a new Antigravity CLI Skill directory."
    )
    parser.add_argument("name", help="Skill name in kebab-case (e.g. my-new-skill)")
    parser.add_argument(
        "--description",
        default="Use when performing specialized tasks related to this domain or when the user asks for this workflow.",
        help="Skill trigger description (what it does and when to trigger it)",
    )
    parser.add_argument(
        "--path",
        default=None,
        help="Explicit output directory (defaults to .agents/skills/<name> or ~/.gemini/config/skills/<name> with --global)",
    )
    parser.add_argument(
        "--global",
        dest="use_global",
        action="store_true",
        help="Install into global Antigravity skills directory (~/.gemini/config/skills/<name>)",
    )
    parser.add_argument(
        "--with-scripts",
        action="store_true",
        help="Create scripts/ subdirectory",
    )
    parser.add_argument(
        "--with-references",
        action="store_true",
        help="Create references/ subdirectory",
    )
    parser.add_argument(
        "--with-assets",
        action="store_true",
        help="Create assets/ subdirectory",
    )
    parser.add_argument(
        "--with-agents",
        action="store_true",
        help="Create agents/ subdirectory for bundled subagents",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite existing SKILL.md if present",
    )
    args = parser.parse_args()

    try:
        slug = validate_name(args.name)
        target_dir = resolve_target_dir(slug, args.path, args.use_global)
        created = init_skill(
            name=slug,
            description=args.description,
            target_dir=target_dir,
            with_scripts=args.with_scripts,
            with_references=args.with_references,
            with_assets=args.with_assets,
            with_agents=args.with_agents,
            force=args.force,
        )
        print(f"Successfully scaffolded skill '{slug}' at: {created}")
        sys.exit(0)
    except Exception as e:
        print(f"Error initializing skill: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
