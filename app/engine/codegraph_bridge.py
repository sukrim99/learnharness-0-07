"""CodeGraph CLI bridge for codebase symbol search, exploration, and verbatim source reading."""

from __future__ import annotations

from dataclasses import dataclass, field
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from typing import Any


_ANSI_RE = re.compile(r"\x1b\[[0-9;]*[mK]")
_FILE_REF_RE = re.compile(r"([A-Za-z0-9_./\\-]+\.(?:py|ts|tsx|js|jsx|rs|go|java|c|cpp|h|hpp|md|json))(?::(\d+))?")
_SOURCE_EXTS = {".py", ".ts", ".tsx", ".js", ".jsx", ".rs", ".go", ".java", ".c", ".cpp", ".h", ".md"}
_SKIP_DIRS = {".git", "node_modules", ".next", "dist", "target", "__pycache__", ".venv", "venv", ".codegraph"}


@dataclass
class CodeGraphResult:
    ok: bool
    mode: str  # "codegraph" | "fallback-scan" | "error"
    repo_path: str
    query: str
    output: str
    files_referenced: list[str] = field(default_factory=list)
    error: str = ""


def _win_no_window_flags() -> int:
    return getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0


def _win_subprocess_kwargs() -> dict[str, Any]:
    """Return Windows subprocess kwargs that suppress transient console windows."""
    if sys.platform != "win32":
        return {}
    si = subprocess.STARTUPINFO()
    si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    si.wShowWindow = subprocess.SW_HIDE
    return {
        "creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0),
        "startupinfo": si,
    }


def find_codegraph_binary() -> str | None:
    found = shutil.which("codegraph") or shutil.which("codegraph.cmd")
    if found:
        return found
    local_app = os.environ.get("LOCALAPPDATA", "")
    candidates = [
        Path(local_app) / "codegraph" / "current" / "bin" / "codegraph.cmd" if local_app else None,
        Path.home() / "AppData" / "Local" / "codegraph" / "current" / "bin" / "codegraph.cmd",
    ]
    for c in candidates:
        if c and c.is_file():
            return str(c)
    return None


def has_codegraph_index(repo_path: str | Path) -> bool:
    p = Path(repo_path)
    return (p / ".codegraph").is_dir()


def _strip_ansi(text: str) -> str:
    return _ANSI_RE.sub("", text)


def _extract_file_refs(text: str) -> list[str]:
    refs: list[str] = []
    seen: set[str] = set()
    for m in _FILE_REF_RE.finditer(text):
        path = m.group(1).replace("\\", "/")
        if path not in seen:
            seen.add(path)
            refs.append(path)
    return refs


def _run_cg(args: list[str], repo_path: str, timeout: int = 30) -> tuple[int, str, str]:
    binary = find_codegraph_binary()
    if not binary:
        return -1, "", "codegraph binary not found"
    res = subprocess.run(
        [binary, *args],
        cwd=repo_path,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        **_win_subprocess_kwargs(),
    )
    return res.returncode, _strip_ansi(res.stdout), _strip_ansi(res.stderr)


def get_status(repo_path: str) -> dict[str, str | bool]:
    p = Path(repo_path)
    if not p.is_dir():
        return {"ok": False, "indexed": False, "summary": "Directory does not exist."}
    indexed = has_codegraph_index(p)
    binary = find_codegraph_binary()
    if not indexed or not binary:
        return {
            "ok": True,
            "indexed": indexed,
            "summary": "Not indexed (.codegraph/ absent)" if not indexed else "codegraph CLI missing",
        }
    try:
        rc, out, err = _run_cg(["status", "--no-color"], str(p), timeout=15)
        txt = (out or err).strip()
        return {"ok": rc == 0, "indexed": indexed, "summary": txt}
    except Exception as exc:
        return {"ok": False, "indexed": indexed, "summary": str(exc)}


def init_index(repo_path: str, timeout: int = 120) -> CodeGraphResult:
    p = Path(repo_path)
    if not p.is_dir():
        return CodeGraphResult(ok=False, mode="error", repo_path=repo_path, query="init", output="", error="Invalid directory")
    try:
        rc, out, err = _run_cg(["init", "--no-color"], str(p), timeout=timeout)
        txt = (out + ("\n" + err if err else "")).strip()
        return CodeGraphResult(
            ok=rc == 0,
            mode="codegraph",
            repo_path=str(p),
            query="init",
            output=txt,
            error="" if rc == 0 else (err or f"codegraph init exited {rc}"),
        )
    except Exception as exc:
        return CodeGraphResult(ok=False, mode="error", repo_path=str(p), query="init", output="", error=str(exc))


def sync_index(repo_path: str, timeout: int = 60) -> CodeGraphResult:
    p = Path(repo_path)
    if not has_codegraph_index(p):
        return init_index(repo_path, timeout=timeout)
    try:
        rc, out, err = _run_cg(["sync", "--no-color"], str(p), timeout=timeout)
        txt = (out + ("\n" + err if err else "")).strip()
        return CodeGraphResult(
            ok=rc == 0,
            mode="codegraph",
            repo_path=str(p),
            query="sync",
            output=txt,
            error="" if rc == 0 else (err or f"codegraph sync exited {rc}"),
        )
    except Exception as exc:
        return CodeGraphResult(ok=False, mode="error", repo_path=str(p), query="sync", output="", error=str(exc))


def query_symbols(repo_path: str, search: str, timeout: int = 25) -> CodeGraphResult:
    p = Path(repo_path)
    if not p.is_dir():
        return CodeGraphResult(ok=False, mode="error", repo_path=repo_path, query=search, output="", error="Invalid directory")
    if has_codegraph_index(p) and find_codegraph_binary():
        try:
            rc, out, err = _run_cg(["query", "--no-color", search], str(p), timeout=timeout)
            text = out.strip()
            if rc == 0 and text:
                return CodeGraphResult(
                    ok=True,
                    mode="codegraph",
                    repo_path=str(p),
                    query=search,
                    output=text,
                    files_referenced=_extract_file_refs(text),
                )
        except Exception:
            pass
    return _fallback_scan(str(p), search)


def explore(repo_path: str, query: str, timeout: int = 30) -> CodeGraphResult:
    """
    Explore codebase area with `codegraph explore --no-color <query>`.
    Falls back cleanly to line-numbered source search if `.codegraph/` is missing or empty.
    """
    p = Path(repo_path)
    if not p.is_dir():
        return CodeGraphResult(ok=False, mode="error", repo_path=repo_path, query=query, output="", error="Repository folder not found.")

    if has_codegraph_index(p) and find_codegraph_binary():
        try:
            rc, out, err = _run_cg(["explore", "--no-color", query], str(p), timeout=timeout)
            text = out.strip()
            # If codegraph returned rich symbol/call-path output (and not an empty-index message), use it
            if rc == 0 and text and "0 files" not in text.lower() and "no symbols found" not in text.lower():
                return CodeGraphResult(
                    ok=True,
                    mode="codegraph",
                    repo_path=str(p),
                    query=query,
                    output=text,
                    files_referenced=_extract_file_refs(text),
                )
        except Exception:
            pass

    return _fallback_scan(str(p), query)


def _fallback_scan(repo_path: str, query: str, max_files: int = 8, max_snippets: int = 18) -> CodeGraphResult:
    """Read-only line-numbered source scan when `.codegraph/` is absent or unindexed."""
    root = Path(repo_path)
    terms = [t.lower() for t in re.findall(r"[A-Za-z0-9_]{2,}", query)]
    if not terms:
        terms = [query.strip().lower()] if query.strip() else []

    scored_files: list[tuple[int, Path, list[tuple[int, str]]]] = []
    files_checked = 0

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in _SKIP_DIRS]
        for fname in filenames:
            fpath = Path(dirpath) / fname
            if fpath.suffix.lower() not in _SOURCE_EXTS:
                continue
            files_checked += 1
            if files_checked > 1500:
                break
            try:
                if fpath.stat().st_size > 250_000:
                    continue
                content = fpath.read_text(encoding="utf-8", errors="replace")
            except Exception:
                continue

            lines = content.splitlines()
            rel = str(fpath.relative_to(root)).replace("\\", "/")
            rel_low = rel.lower()
            hits: list[tuple[int, str]] = []
            score = sum(3 for t in terms if t in rel_low)

            for idx, line in enumerate(lines, start=1):
                low = line.lower()
                m = sum(1 for t in terms if t in low)
                if m > 0:
                    score += m
                    if len(hits) < 6:
                        hits.append((idx, line[:160]))
            if score > 0:
                scored_files.append((score, fpath, hits))

    scored_files.sort(key=lambda item: item[0], reverse=True)
    out_lines: list[str] = [
        f"[Fallback Source Scan — {root}] (index via CodeGraph for full call-path graph)",
        f"Query: {query}",
        "",
    ]
    refs: list[str] = []
    snippets_emitted = 0

    for _score, fpath, hits in scored_files[:max_files]:
        rel = str(fpath.relative_to(root)).replace("\\", "/")
        refs.append(rel)
        out_lines.append(f"=== {rel} ===")
        try:
            all_lines = fpath.read_text(encoding="utf-8", errors="replace").splitlines()
        except Exception:
            continue
        if hits:
            shown_ranges: set[int] = set()
            for line_no, _ in hits:
                if snippets_emitted >= max_snippets:
                    break
                lo = max(1, line_no - 3)
                hi = min(len(all_lines), line_no + 8)
                for ln in range(lo, hi + 1):
                    if ln not in shown_ranges:
                        shown_ranges.add(ln)
                        out_lines.append(f"  {ln:4d} | {all_lines[ln - 1]}")
                out_lines.append("")
                snippets_emitted += 1
        else:
            for ln in range(1, min(len(all_lines), 25) + 1):
                out_lines.append(f"  {ln:4d} | {all_lines[ln - 1]}")
            out_lines.append("")

    if not refs:
        out_lines.append("No matching source lines found.")

    return CodeGraphResult(
        ok=True,
        mode="fallback-scan",
        repo_path=str(root),
        query=query,
        output="\n".join(out_lines),
        files_referenced=refs,
    )


def extract_code_context_snippet(result: CodeGraphResult, max_chars: int = 4500) -> str:
    txt = result.output.strip()
    if len(txt) <= max_chars:
        return txt
    return txt[:max_chars] + "\n...[CodeGraph output truncated]"
