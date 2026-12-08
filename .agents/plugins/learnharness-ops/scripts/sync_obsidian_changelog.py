"""Automatic Obsidian workspace changelog sync for LearnHarness."""

from __future__ import annotations

import argparse
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from typing import Any

DEFAULT_VAULT_DIR = Path(r"H:\Drive Saya\UT\Kuliah UT\Dev-apps\learn_harnes")
AUTO_LOG_FILENAME = "99 - Auto Log Perubahan Workspace LearnHarness.md"
STATE_REL_PATH = Path(".git") / "lh_obsidian_sync_state.json"
MAX_LOG_ENTRIES = 50

_SKIP_PREFIXES = (
    "dist/",
    "build/",
    "app/web/dist/",
    "app/web/node_modules/",
    "app/.venv/",
    "app/__pycache__/",
)
_MARKER_START = "<!-- LH_AUTO_LOG_ENTRIES_START -->"


def _win_subprocess_kwargs() -> dict[str, Any]:
    if sys.platform != "win32":
        return {}
    si = subprocess.STARTUPINFO()
    si.dwFlags |= getattr(subprocess, "STARTF_USESHOWWINDOW", 1)
    si.wShowWindow = getattr(subprocess, "SW_HIDE", 0)
    return {
        "creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0),
        "startupinfo": si,
    }


def _run_git(repo_root: Path, *args: str) -> str:
    try:
        res = subprocess.run(
            ["git", "-C", str(repo_root), *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            stdin=subprocess.DEVNULL,
            timeout=10,
            **_win_subprocess_kwargs(),
        )
        if res.returncode == 0:
            return res.stdout
    except Exception:
        pass
    return ""


def _should_skip_path(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/").lstrip("./")
    if any(norm.startswith(p) for p in _SKIP_PREFIXES):
        return True
    if "/__pycache__/" in norm or norm.endswith(".pyc"):
        return True
    return False


def _parse_porcelain_paths(status_raw: str) -> list[tuple[str, str]]:
    entries: list[tuple[str, str]] = []
    for line in status_raw.splitlines():
        if len(line) < 4:
            continue
        code = line[:2].strip() or "M"
        path_part = line[3:].strip()
        if " -> " in path_part:
            path_part = path_part.split(" -> ", 1)[1].strip()
        path_part = path_part.strip('"').replace("\\", "/")
        if not path_part or _should_skip_path(path_part):
            continue
        entries.append((code, path_part))
    return entries


def _categorize_path(rel_path: str) -> str:
    low = rel_path.lower()
    if low.startswith("app/tests/"):
        return "Tests"
    if low.startswith("app/web/"):
        return "Frontend Web UI"
    if low.startswith("app/") and low.endswith(".py"):
        return "Backend Python"
    if low.startswith(".agents/") or low == "gemini.md" or low.startswith("app/runtime_agents/"):
        return "Agents & Rules"
    if low.startswith("scripts/") or low.startswith("docs/") or low.endswith(".md"):
        return "Scripts & Docs"
    return "Lainnya"


def _compute_fingerprint(
    repo_root: Path,
    branch: str,
    head_line: str,
    entries: list[tuple[str, str]],
) -> str:
    h = hashlib.sha256()
    h.update(f"branch:{branch}\nhead:{head_line}\n".encode("utf-8"))
    for code, rel in sorted(entries, key=lambda item: item[1]):
        target = repo_root / rel
        size = -1
        mtime_ns = -1
        try:
            if target.is_file():
                st = target.stat()
                size = st.st_size
                mtime_ns = st.st_mtime_ns
        except OSError:
            pass
        h.update(f"{code}|{rel}|{size}|{mtime_ns}\n".encode("utf-8"))
    return h.hexdigest()


def _discover_related_notes(vault_dir: Path) -> list[str]:
    notes: list[str] = []
    try:
        for fp in sorted(vault_dir.glob("*.md"), key=lambda p: p.name.lower()):
            if fp.name == AUTO_LOG_FILENAME:
                continue
            notes.append(fp.stem)
    except OSError:
        return []
    return notes


def _render_auto_log_document(
    *,
    today_date: str,
    related_notes: list[str],
    entries_markdown: list[str],
) -> str:
    links_lines = [f"- [[{stem}]]" for stem in related_notes]
    if not links_lines:
        links_lines = ["- _(Belum ada catatan lain di folder ini)_"]

    body_entries = "\n\n".join(entries_markdown).strip()
    return (
        "---\n"
        "proyek: learn_harnes\n"
        'sumber: "Repo D:\\\\CODE-REPO\\\\learn-harnes-0-07"\n'
        "tags:\n"
        "  - learn_harnes\n"
        "  - dev-apps\n"
        "  - changelog\n"
        "  - auto-log\n"
        f"diperbarui: {today_date}\n"
        "---\n\n"
        "# Auto Log Perubahan Workspace — learn_harnes\n\n"
        "Catatan ini diperbarui otomatis oleh hook `Stop` (`guard_isolation.py` → `sync_obsidian_changelog.py`) "
        "atau skrip `scripts/sync_obsidian_notes.ps1` setiap kali terdapat perubahan di `D:\\CODE-REPO\\learn-harnes-0-07`.\n\n"
        "## Catatan Terkait\n"
        + "\n".join(links_lines)
        + "\n\n"
        "## Riwayat Perubahan Otomatis\n\n"
        f"{_MARKER_START}\n\n"
        + (body_entries + "\n" if body_entries else "")
    )


def _extract_existing_entries(existing_text: str) -> list[str]:
    if _MARKER_START not in existing_text:
        return []
    tail = existing_text.split(_MARKER_START, 1)[1].strip()
    if not tail:
        return []
    chunks = [c.strip() for c in tail.split("\n### [") if c.strip()]
    out: list[str] = []
    for idx, ch in enumerate(chunks):
        if idx == 0 and ch.startswith("### ["):
            out.append(ch)
        elif ch.startswith("### ["):
            out.append(ch)
        else:
            out.append("### [" + ch)
    return out


def _atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def sync_workspace_changelog(
    repo_root: Path,
    vault_dir: Path | None = None,
    *,
    state_file: Path | None = None,
    force: bool = False,
) -> dict[str, Any]:
    """Sync workspace git changes into the Obsidian auto-changelog note."""
    root = repo_root.resolve()
    target_vault = (vault_dir or DEFAULT_VAULT_DIR)
    if not target_vault.is_dir():
        return {"updated": False, "reason": "vault_unavailable", "vault": str(target_vault)}

    branch = _run_git(root, "rev-parse", "--abbrev-ref", "HEAD").strip() or "unknown"
    head_line = _run_git(root, "log", "-1", "--format=%h %s").strip() or "no-commit"
    status_raw = _run_git(root, "status", "--porcelain")
    entries = _parse_porcelain_paths(status_raw)

    fingerprint = _compute_fingerprint(root, branch, head_line, entries)
    state_path = state_file or (root / STATE_REL_PATH)
    log_path = target_vault / AUTO_LOG_FILENAME

    prev_fp = ""
    if state_path.is_file():
        try:
            prev_data = json.loads(state_path.read_text(encoding="utf-8"))
            if isinstance(prev_data, dict):
                prev_fp = str(prev_data.get("fingerprint") or "")
        except Exception:
            prev_fp = ""

    if not force and prev_fp == fingerprint and log_path.is_file():
        return {"updated": False, "reason": "no_changes", "path": str(log_path)}

    now = datetime.now()
    today_date = now.strftime("%Y-%m-%d")
    stamp = now.strftime("%Y-%m-%d %H:%M")

    grouped: dict[str, list[str]] = {}
    for code, rel in entries:
        cat = _categorize_path(rel)
        grouped.setdefault(cat, []).append(f"`{rel}` (`{code}`)")

    cat_order = ("Backend Python", "Frontend Web UI", "Tests", "Agents & Rules", "Scripts & Docs", "Lainnya")
    summary_lines = [
        f"### [{stamp}] Branch `{branch}` (`{len(entries)}` file berubah)",
        f"- **HEAD terakhir:** `{head_line}`",
    ]
    if entries:
        for cat in cat_order:
            items = grouped.get(cat)
            if not items:
                continue
            shown = ", ".join(items[:15])
            if len(items) > 15:
                shown += f", _(+{len(items) - 15} lainnya)_"
            summary_lines.append(f"- **{cat}:** {shown}")
    else:
        summary_lines.append("- **Working tree:** bersih (sinkronisasi commit HEAD terbaru)")

    new_entry = "\n".join(summary_lines)
    existing_entries = _extract_existing_entries(log_path.read_text(encoding="utf-8")) if log_path.is_file() else []
    combined_entries = [new_entry, *existing_entries][:MAX_LOG_ENTRIES]

    related_notes = _discover_related_notes(target_vault)
    doc = _render_auto_log_document(
        today_date=today_date,
        related_notes=related_notes,
        entries_markdown=combined_entries,
    )
    _atomic_write_text(log_path, doc)
    _atomic_write_text(
        state_path,
        json.dumps(
            {
                "fingerprint": fingerprint,
                "branch": branch,
                "head": head_line,
                "changedCount": len(entries),
                "updatedAt": stamp,
            },
            indent=2,
            ensure_ascii=False,
        ) + "\n",
    )
    return {"updated": True, "path": str(log_path), "changedCount": len(entries)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Sync LearnHarness workspace changes to Obsidian changelog.")
    parser.add_argument("--repo-root", default=None, help="Path to LearnHarness repository root.")
    parser.add_argument("--vault-dir", default=None, help="Override Obsidian target folder.")
    parser.add_argument("--force", action="store_true", help="Force writing a new log entry even if unchanged.")
    args = parser.parse_args(argv)

    repo_root = (
        Path(args.repo_root).resolve()
        if args.repo_root
        else Path(__file__).resolve().parents[4]
    )
    vault_dir = Path(args.vault_dir) if args.vault_dir else None
    result = sync_workspace_changelog(repo_root, vault_dir=vault_dir, force=bool(args.force))
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
