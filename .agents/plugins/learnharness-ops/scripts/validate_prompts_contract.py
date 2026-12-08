"""Validate LearnHarness runtime prompt contracts and deterministic tone detection."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sys
from typing import Any

_LH_TOOL_BLOCK_RE = re.compile(r"^```lh-tool[ \t]*\r?\n(.*?)\r?\n```", re.DOTALL | re.MULTILINE)
_JSON_OBJECT_RE = re.compile(r"\{.*\}", re.DOTALL)


def _detect_repo_root(explicit: str | None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    script_path = Path(__file__).resolve()
    if len(script_path.parents) >= 5:
        candidate = script_path.parents[4]
        if (candidate / "app" / "core" / "prompts.py").exists():
            return candidate.resolve()
    return Path.cwd().resolve()


def validate_prompts(repo_root: Path) -> dict[str, Any]:
    app_dir = repo_root / "app"
    if str(app_dir) not in sys.path:
        sys.path.insert(0, str(app_dir))

    from core import prompts  # type: ignore

    errors: list[str] = []
    expected_roles = ("prober", "teacher", "extractor", "auditor", "side")
    if tuple(prompts.PROMPT_ROLES) != expected_roles:
        errors.append(f"PROMPT_ROLES mismatch: {prompts.PROMPT_ROLES!r} != {expected_roles!r}")

    for role in expected_roles:
        text = prompts.DEFAULT_PROMPTS.get(role, "")
        if not isinstance(text, str) or not text.strip():
            errors.append(f"Prompt for role '{role}' is empty.")

    tool_blocks_checked = 0
    for role_name, prompt_text in (
        ("prober", prompts.DEFAULT_PROBER_PROMPT),
        ("teacher", prompts.DEFAULT_TEACHER_PROMPT),
    ):
        blocks = _LH_TOOL_BLOCK_RE.findall(prompt_text)
        if not blocks:
            errors.append(f"{role_name} prompt contains zero ```lh-tool blocks.")
        for idx, block in enumerate(blocks):
            tool_blocks_checked += 1
            try:
                parsed = json.loads(block)
            except json.JSONDecodeError as exc:
                errors.append(f"{role_name} lh-tool block #{idx + 1} invalid JSON: {exc}")
                continue
            if not isinstance(parsed, dict) or not isinstance(parsed.get("tool"), str) or not parsed["tool"].strip():
                errors.append(f"{role_name} lh-tool block #{idx + 1} missing non-empty 'tool' key.")

    side_prompt = prompts.DEFAULT_SIDE_PROMPT
    if _LH_TOOL_BLOCK_RE.search(side_prompt):
        errors.append("DEFAULT_SIDE_PROMPT must not contain ```lh-tool blocks.")
    if "lh-tool" not in side_prompt or ("without" not in side_prompt.lower() and "never" not in side_prompt.lower()):
        errors.append("DEFAULT_SIDE_PROMPT must explicitly instruct not emitting lh-tool blocks.")

    for role_name, prompt_text, required_keys in (
        ("extractor", prompts.DEFAULT_EXTRACTOR_PROMPT, ("propositions", "chains")),
        ("auditor", prompts.DEFAULT_AUDITOR_PROMPT, ("links",)),
    ):
        match = _JSON_OBJECT_RE.search(prompt_text)
        if not match:
            errors.append(f"{role_name} prompt missing JSON schema example.")
            continue
        try:
            obj = json.loads(match.group(0))
        except json.JSONDecodeError as exc:
            errors.append(f"{role_name} JSON schema example invalid: {exc}")
            continue
        for key in required_keys:
            if key not in obj:
                errors.append(f"{role_name} JSON schema example missing key '{key}'.")

    id_msgs = [{"role": "user", "parts": [{"type": "text", "text": "aku mau belajar turunan fungsi dong"}]}]
    en_msgs = [{"role": "user", "parts": [{"type": "text", "text": "Can you explain Bayes theorem?"}]}]
    id_brief_1 = prompts.detect_language_and_tone_brief(id_msgs, "auto")
    id_brief_2 = prompts.detect_language_and_tone_brief(id_msgs, "auto")
    en_brief_1 = prompts.detect_language_and_tone_brief(en_msgs, "technical")
    en_brief_2 = prompts.detect_language_and_tone_brief(en_msgs, "technical")

    if id_brief_1 != id_brief_2 or "Language: Indonesian" not in id_brief_1:
        errors.append(f"Indonesian tone brief check failed: {id_brief_1!r}")
    if en_brief_1 != en_brief_2 or "match learner's latest message language" not in en_brief_1:
        errors.append(f"English tone brief check failed: {en_brief_1!r}")

    return {
        "ok": len(errors) == 0,
        "roles_checked": len(expected_roles),
        "tool_blocks_checked": tool_blocks_checked,
        "errors": errors,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Validate LearnHarness 5-role prompt contracts and tone brief determinism."
    )
    parser.add_argument("--json", action="store_true", help="Print structured JSON output.")
    parser.add_argument("--repo-root", default=None, help="Repository root path.")
    args = parser.parse_args()

    result = validate_prompts(_detect_repo_root(args.repo_root))
    if args.json:
        sys.stdout.write(json.dumps(result, indent=2) + "\n")
    else:
        if result["ok"]:
            sys.stdout.write(
                f"OK: {result['roles_checked']} prompt roles and {result['tool_blocks_checked']} lh-tool blocks validated.\n"
            )
        else:
            sys.stdout.write(f"FAIL: {len(result['errors'])} prompt contract violation(s):\n")
            for err in result["errors"]:
                sys.stdout.write(f"  - {err}\n")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
