"""Antigravity isolation hook guard for LearnHarness."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sys
from typing import Any

FILE_TOOLS = frozenset(
    {
        "write_file",
        "write_to_file",
        "edit_file",
        "replace_file_content",
        "multi_replace_file_content",
    }
)

IMMUTABLE_TOP_FILES = frozenset(
    {
        "craft.json",
        "feed.json",
        "usage.json",
        "build-activity.log",
    }
)

IMMUTABLE_DIRS = (
    "capture",
    "checks",
    "inbox",
    "investigation.cany",
    "pinned",
    "reference",
)

ALLOWED_EXTERNAL_NOTE_DIRS = (
    Path(r"H:\Drive Saya\UT\Kuliah UT\Dev-apps\learn_harnes"),
)

_DESTRUCTIVE_FS_RE = re.compile(
    r"(?:^|[;&|\s])(?:rm|del|erase|rmdir|rd|remove-item|move-item|ri)\b.*\bapp[\\/]+data\b",
    re.IGNORECASE,
)
_GIT_FORCE_PUSH_RE = re.compile(
    r"\bgit\s+push\b.*(?:--force(?:-with-lease)?|\s-f\b)",
    re.IGNORECASE,
)
_GIT_RESET_HARD_RE = re.compile(r"\bgit\s+reset\b.*--hard\b", re.IGNORECASE)
_GIT_PUSH_MAIN_RE = re.compile(
    r"\bgit\s+push\b(?:[^\r\n]*\s)(?:refs/heads/)?(?:main|master)(?:\s|$)",
    re.IGNORECASE,
)


def _detect_repo_root(explicit: str | None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    script_path = Path(__file__).resolve()
    if len(script_path.parents) >= 5:
        candidate = script_path.parents[4]
        if (candidate / ".git").exists() or (candidate / "GEMINI.md").exists():
            return candidate.resolve()
    return Path.cwd().resolve()


def _extract_tool_call(payload: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    tc = payload.get("toolCall")
    if isinstance(tc, dict):
        name = str(tc.get("name") or "")
        args = tc.get("args") if isinstance(tc.get("args"), dict) else {}
        return name, args
    name = str(payload.get("tool_name") or payload.get("toolName") or "")
    args = payload.get("tool_input") or payload.get("args") or {}
    return name, args if isinstance(args, dict) else {}


def _extract_target_path(args: dict[str, Any]) -> str | None:
    for key in ("Path", "TargetFile", "file_path", "path", "FilePath"):
        val = args.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return None


def _is_immutable_craft_path(rel_posix: str) -> bool:
    low = rel_posix.lower().lstrip("./")
    if low in IMMUTABLE_TOP_FILES:
        return True
    for prefix in IMMUTABLE_DIRS:
        if low == prefix or low.startswith(f"{prefix}/"):
            return True
    return False


def _is_allowed_external_note_path(resolved: Path) -> bool:
    """Allow writing/editing Obsidian Markdown notes inside sanctioned external note directories."""
    if resolved.suffix.lower() != ".md":
        return False
    for base in ALLOWED_EXTERNAL_NOTE_DIRS:
        try:
            if resolved.is_relative_to(base.resolve()):
                return True
        except OSError:
            continue
    return False


def _evaluate_pre_tool(payload: dict[str, Any], repo_root: Path) -> dict[str, Any]:
    tool_name, args = _extract_tool_call(payload)
    if tool_name in FILE_TOOLS:
        raw_path = _extract_target_path(args)
        if raw_path:
            cand = Path(raw_path)
            try:
                resolved = cand.resolve() if cand.is_absolute() else (repo_root / cand).resolve()
            except OSError:
                return {"decision": "deny", "reason": f"Unresolvable path '{raw_path}'."}
            if not resolved.is_relative_to(repo_root):
                if _is_allowed_external_note_path(resolved):
                    return {"decision": "allow"}
                return {
                    "decision": "deny",
                    "reason": f"Isolation guard: writes outside '{repo_root}' are forbidden ('{resolved}').",
                }
            rel_posix = resolved.relative_to(repo_root).as_posix()
            if _is_immutable_craft_path(rel_posix):
                return {
                    "decision": "deny",
                    "reason": f"Isolation guard: '{rel_posix}' is an immutable Craft Anything artifact.",
                }
    elif tool_name == "run_command":
        cmd = str(args.get("CommandLine") or args.get("command") or args.get("cmd") or "")
        if _DESTRUCTIVE_FS_RE.search(cmd):
            return {
                "decision": "deny",
                "reason": "Isolation guard: destructive command targeting app/data is forbidden.",
            }
        if _GIT_RESET_HARD_RE.search(cmd):
            return {
                "decision": "deny",
                "reason": "Isolation guard: 'git reset --hard' is forbidden.",
            }
        if _GIT_FORCE_PUSH_RE.search(cmd):
            return {
                "decision": "deny",
                "reason": "Isolation guard: force-pushing is forbidden.",
            }
        if _GIT_PUSH_MAIN_RE.search(cmd):
            return {
                "decision": "deny",
                "reason": "Isolation guard: pushing directly to main/master is forbidden.",
            }
    return {"decision": "allow"}


def main() -> int:
    parser = argparse.ArgumentParser(
        description="LearnHarness workspace isolation hook guard (reads tool JSON from stdin)."
    )
    parser.add_argument(
        "--event",
        choices=("PreToolUse", "PostToolUse", "Stop"),
        default="PreToolUse",
        help="Hook lifecycle event name.",
    )
    parser.add_argument(
        "--repo-root",
        default=None,
        help="Repository root path (auto-detected from plugin path if omitted).",
    )
    args = parser.parse_args()

    raw_stdin = sys.stdin.read() if not sys.stdin.isatty() else ""
    payload: dict[str, Any] = {}
    if raw_stdin.strip():
        try:
            loaded = json.loads(raw_stdin)
            if isinstance(loaded, dict):
                payload = loaded
        except json.JSONDecodeError:
            payload = {}

    repo_root = _detect_repo_root(args.repo_root)
    if args.event == "PreToolUse":
        out = _evaluate_pre_tool(payload, repo_root)
    elif args.event == "PostToolUse":
        out = {}
    else:
        try:
            scripts_dir = Path(__file__).resolve().parent
            if str(scripts_dir) not in sys.path:
                sys.path.insert(0, str(scripts_dir))
            import sync_obsidian_changelog

            sync_obsidian_changelog.sync_workspace_changelog(repo_root)
        except Exception:
            pass
        out = {"decision": "allow"}

    sys.stdout.write(json.dumps(out) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
