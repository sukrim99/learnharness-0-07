"""Local Antigravity CLI (`agy`) subscription bridge."""

from __future__ import annotations

from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Callable


FALLBACK_AGY_MODELS: list[dict[str, str]] = [
    {"id": "gemini-4-neon-xhigh", "label": "Gemini 4 Neon (XHigh)"},
    {"id": "gemini-4-neon-high", "label": "Gemini 4 Neon (High)"},
    {"id": "gemini-4-neon-medium", "label": "Gemini 4 Neon (Medium)"},
    {"id": "gemini-4-neon-low", "label": "Gemini 4 Neon (Low)"},
    {"id": "gemini-4-carbon-high", "label": "Gemini 4 Carbon (High)"},
    {"id": "gemini-4-carbon-medium", "label": "Gemini 4 Carbon (Medium)"},
    {"id": "gemini-4-carbon-low", "label": "Gemini 4 Carbon (Low)"},
    {"id": "gemini-4-hydrogen-xhigh", "label": "Gemini 4 Hydrogen (XHigh)"},
    {"id": "gemini-4-hydrogen-high", "label": "Gemini 4 Hydrogen (High)"},
    {"id": "gemini-4-hydrogen-medium", "label": "Gemini 4 Hydrogen (Medium)"},
    {"id": "gemini-4-hydrogen-low", "label": "Gemini 4 Hydrogen (Low)"},
    {"id": "gemini-pro-orchestrator-neon", "label": "Orchestrator (Neon)"},
    {"id": "gemini-pro-orchestrator", "label": "Orchestrator (Carbon)"},
    {"id": "gemini-pro-orchestrator-argon", "label": "Orchestrator (Argon)"},
    {"id": "claude-sonnet-5-5-high", "label": "Claude Sonnet 5.5 (High)"},
    {"id": "claude-sonnet-5-5-medium", "label": "Claude Sonnet 5.5 (Medium)"},
    {"id": "claude-sonnet-5-5-low", "label": "Claude Sonnet 5.5 (Low)"},
    {"id": "claude-opus-5-5-high", "label": "Claude Opus 5.5 (High)"},
    {"id": "claude-opus-5-5-medium", "label": "Claude Opus 5.5 (Medium)"},
    {"id": "claude-opus-5-5-low", "label": "Claude Opus 5.5 (Low)"},
]

_TOOL_FENCE_RE = re.compile(r"```lh-tool\s*\n(.*?)\n```", re.DOTALL)

RUNTIME_AGENTS_ROLES = ("lh-app-prober", "lh-app-teacher", "lh-app-coach", "lh-app-kg-worker")
_RUNTIME_PREFIXES = ("lh-rt-", "lh-app-")
_WORKSPACE_LOCK = threading.Lock()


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


def find_agy_binary() -> str | None:
    """Locate the local `agy` CLI executable."""
    found = shutil.which("agy") or shutil.which("agy.EXE")
    if found:
        return found
    local_app = os.environ.get("LOCALAPPDATA", "")
    candidates = [
        Path(local_app) / "agy" / "bin" / "agy.EXE" if local_app else None,
        Path(local_app) / "agy" / "bin" / "agy.exe" if local_app else None,
        Path.home() / "AppData" / "Local" / "agy" / "bin" / "agy.EXE",
    ]
    for c in candidates:
        if c and c.is_file():
            return str(c)
    return None


def parse_models_output(raw: str) -> list[dict[str, str]]:
    """Parse `agy models` stdout lines (`<id>\\t<label>`)."""
    models: list[dict[str, str]] = []
    seen: set[str] = set()
    for line in raw.splitlines():
        s = line.strip()
        if not s or s.lower().startswith("fetching available"):
            continue
        if "\t" in s:
            mid, label = s.split("\t", 1)
        else:
            parts = s.split(None, 1)
            mid = parts[0]
            label = parts[1] if len(parts) > 1 else parts[0]
        mid = mid.strip()
        label = label.strip()
        if mid and mid not in seen:
            seen.add(mid)
            models.append({"id": mid, "label": label or mid})
    return models


def parse_usage_output(raw: str) -> list[dict[str, str]]:
    """Parse `agy usage` tab-separated quota rows."""
    rows: list[dict[str, str]] = []
    for line in raw.splitlines():
        s = line.strip()
        if not s or "\t" not in s:
            continue
        parts = [p.strip() for p in s.split("\t")]
        if len(parts) >= 3:
            rows.append({
                "pool": parts[0],
                "window": parts[1],
                "remaining": parts[2],
                "resetAt": parts[3] if len(parts) > 3 else "",
            })
    return rows


def list_models(timeout: int = 15) -> tuple[list[dict[str, str]], bool, str]:
    """Fetch available models from local `agy models`; returns (models, live_ok, error)."""
    binary = find_agy_binary()
    if not binary:
        return list(FALLBACK_AGY_MODELS), False, "agy binary not found"
    try:
        res = subprocess.run(
            [binary, "models"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            **_win_subprocess_kwargs(),
        )
        combined = f"{res.stdout}\n{res.stderr}"
        parsed = parse_models_output(combined)
        if parsed:
            return parsed, True, ""
        return list(FALLBACK_AGY_MODELS), False, (res.stderr or "No models returned").strip()
    except Exception as exc:
        return list(FALLBACK_AGY_MODELS), False, str(exc)


def get_usage(timeout: int = 15) -> tuple[list[dict[str, str]], bool, str]:
    """Fetch local subscription quota usage via `agy usage`."""
    binary = find_agy_binary()
    if not binary:
        return [], False, "agy binary not found"
    try:
        res = subprocess.run(
            [binary, "usage"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            **_win_subprocess_kwargs(),
        )
        rows = parse_usage_output(f"{res.stdout}\n{res.stderr}")
        if rows:
            return rows, True, ""
        return [], False, (res.stderr or res.stdout or "No usage rows returned").strip()
    except Exception as exc:
        return [], False, str(exc)


def parse_stream_json_line(line: str) -> dict[str, Any] | None:
    """Parse one NDJSON line emitted by `agy --output-format stream-json`."""
    s = line.strip()
    if not s or not s.startswith("{"):
        return None
    try:
        obj = json.loads(s)
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None


def parse_tool_blocks(text: str) -> tuple[str, list[dict[str, Any]]]:
    """Extract ```lh-tool ... ``` JSON blocks and return (clean_prose, tool_calls)."""
    calls: list[dict[str, Any]] = []

    def _repl(match: re.Match[str]) -> str:
        body = match.group(1).strip()
        try:
            obj = json.loads(body)
            if isinstance(obj, dict) and isinstance(obj.get("tool"), str):
                calls.append(obj)
                return ""
        except Exception:
            pass
        return match.group(0)

    cleaned = _TOOL_FENCE_RE.sub(_repl, text)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned, calls



def _bundled_runtime_agents_dir() -> Path:
    """Locate bundled `.agents/` directory for runtime learning agents."""
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent)) / "runtime_agents" / ".agents"


def _is_runtime_name(name: str) -> bool:
    return name.startswith(_RUNTIME_PREFIXES)


def _scan_dir_names(base: Path, *, files_stem: bool = False) -> set[str]:
    names: set[str] = set()
    try:
        if not base.is_dir():
            return names
        for entry in base.iterdir():
            try:
                if files_stem:
                    if entry.is_file() and entry.suffix.lower() == ".md":
                        stem = entry.stem
                        if stem and not _is_runtime_name(stem):
                            names.add(stem)
                elif entry.is_dir():
                    if entry.name and not _is_runtime_name(entry.name):
                        names.add(entry.name)
            except OSError:
                continue
    except OSError:
        return names
    return names


def _discover_global_exclusions() -> tuple[list[str], list[str], list[str]]:
    """Scan ONLY dir/stem names under user global config dirs so runtime agents stay isolated."""
    home = Path.home()
    plugins = sorted(_scan_dir_names(home / ".gemini" / "config" / "plugins"))
    skills = sorted(
        _scan_dir_names(home / ".gemini" / "config" / "skills")
        | _scan_dir_names(home / ".agents" / "skills")
    )
    agents = sorted(_scan_dir_names(home / ".gemini" / "config" / "agents", files_stem=True))
    return plugins, skills, agents


def _format_teacher_mcp_block(docs_lookup: bool, obsidian_read_only: bool, obsidian_vault_path: str) -> list[str]:
    servers: list[list[str]] = []
    if docs_lookup:
        servers.append([
            "  - name: lh-context7",
            "    command: npx.cmd",
            '    args: ["-y", "@upstash/context7-mcp@latest"]',
        ])
        servers.append([
            "  - name: lh-fetch-docs",
            "    command: uvx",
            '    args: ["mcp-server-fetch>=0.6.0"]',
        ])
    if obsidian_read_only and obsidian_vault_path:
        servers.append([
            "  - name: lh-obsidian-vault",
            "    command: uvx",
            '    args: ["--from", "trsdn-obsidian-mcp>=0.1.0", "obsidian-mcp"]',
            "    env:",
            f"      OBSIDIAN_VAULT_PATH: {json.dumps(obsidian_vault_path)}",
            '      OBSIDIAN_READ_ONLY: "1"',
        ])
    if not servers:
        return []
    lines = ["mcpServers:"]
    for entry in servers:
        lines.extend(entry)
    return lines


def _configure_teacher_mcp(teacher_md: Path, learning_tools: dict[str, Any] | None) -> None:
    if not teacher_md.is_file():
        return
    lt = learning_tools if isinstance(learning_tools, dict) else {}
    docs_lookup = bool(lt.get("docsLookup", True))
    obsidian_ro = bool(lt.get("obsidianReadOnly", False))
    obsidian_vault = str(lt.get("obsidianVaultPath") or "").strip()
    new_block = _format_teacher_mcp_block(docs_lookup, obsidian_ro, obsidian_vault)

    raw = teacher_md.read_text(encoding="utf-8")
    eol = "\r\n" if "\r\n" in raw else "\n"
    lines = raw.splitlines()
    if not lines or lines[0].strip() != "---":
        return

    end_idx = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
    if end_idx is None:
        return

    fm_lines = lines[1:end_idx]
    cleaned_fm: list[str] = []
    insert_at: int | None = None
    skipping = False
    for line in fm_lines:
        if not skipping and re.match(r"^mcpServers\s*:", line):
            insert_at = len(cleaned_fm)
            skipping = True
            continue
        if skipping:
            if not line.strip() or line[0] in (" ", "\t", "-"):
                continue
            skipping = False
        cleaned_fm.append(line)

    if new_block:
        pos = insert_at if insert_at is not None else len(cleaned_fm)
        cleaned_fm[pos:pos] = new_block

    updated = eol.join(["---", *cleaned_fm, "---", *lines[end_idx + 1 :]])
    if raw.endswith(("\n", "\r\n")):
        updated += eol
    teacher_md.write_text(updated, encoding="utf-8")


def prepare_runtime_workspace(
    learning_tools: dict[str, Any] | None = None,
    base_dir: Path | None = None,
) -> Path:
    """Prepare isolated runtime workspace with .git sentinel, bundled agents/skills, and exclusion lists."""
    root = base_dir or (Path(tempfile.gettempdir()) / "learnharness_empty_cwd")
    bundled = _bundled_runtime_agents_dir()
    with _WORKSPACE_LOCK:
        (root / ".git").mkdir(parents=True, exist_ok=True)
        git_head = root / ".git" / "HEAD"
        if not git_head.is_file():
            git_head.write_text("ref: refs/heads/main\n", encoding="utf-8")
        dot_agents = root / ".agents"
        dot_agents.mkdir(parents=True, exist_ok=True)

        for sub in ("agents", "skills"):
            src_sub = bundled / sub
            dst_sub = dot_agents / sub
            if src_sub.is_dir():
                if dst_sub.exists():
                    shutil.rmtree(dst_sub)
                shutil.copytree(src_sub, dst_sub)

        plugins_ex, skills_ex, agents_ex = _discover_global_exclusions()
        for fname, items in (
            ("plugins.json", plugins_ex),
            ("skills.json", skills_ex),
            ("agents.json", agents_ex),
        ):
            (dot_agents / fname).write_text(
                json.dumps({"exclude": items}, indent=2) + "\n",
                encoding="utf-8",
            )

        _configure_teacher_mcp(dot_agents / "agents" / "lh-app-teacher.md", learning_tools)
    return root


def isolated_empty_cwd(learning_tools: dict[str, Any] | None = None) -> str:
    """Return a dedicated isolated directory so agy calls never inherit repo GEMINI.md or user customizations."""
    return str(prepare_runtime_workspace(learning_tools=learning_tools))


@dataclass
class AgyTurnResult:
    ok: bool
    response: str = ""
    conversation_id: str | None = None
    usage: dict[str, Any] = field(default_factory=dict)
    duration_seconds: float = 0.0
    error: str = ""
    aborted: bool = False


def _is_unsupported_agent_error(error_text: str) -> bool:
    low = error_text.lower()
    return any(tok in low for tok in ("agent", "unknown flag", "not found"))


_EFFORT_LEVELS = ("xhigh", "high", "medium", "low", "max")


def extract_model_embedded_effort(model_id: str) -> str | None:
    """Return embedded effort suffix (`low`..`max`) when `model_id` encodes it."""
    low = (model_id or "").strip().lower()
    for lvl in _EFFORT_LEVELS:
        if low.endswith(f"-{lvl}"):
            return lvl
    return None


def _model_disallows_effort(model_id: str) -> bool:
    return "orchestrator" in (model_id or "").strip().lower()


def _normalize_cli_effort(effort: str) -> str:
    raw = (effort or "").strip().lower()
    if raw in ("off", "minimal"):
        return "low"
    if raw in ("low", "medium", "high", "xhigh", "max"):
        return raw
    return "medium"


def _resolve_cli_effort(model: str, effort: str) -> str | None:
    """Resolve the CLI `--effort` flag value compatible with `model`."""
    if _model_disallows_effort(model):
        return None
    if (embedded := extract_model_embedded_effort(model)) is not None:
        return embedded
    return _normalize_cli_effort(effort)


def _is_effort_flag_error(error_text: str) -> bool:
    low = (error_text or "").lower()
    return "conflicts with --effort" in low or "--effort is not supported" in low


class _PersistentWorker:
    """Long-lived interactive `agy --input-format stream-json --output-format stream-json` process."""

    def __init__(
        self,
        worker_key: str,
        binary: str,
        model: str,
        effort: str | None,
        cwd: str,
        agent: str | None,
        conversation_id: str | None,
    ) -> None:
        self.worker_key = worker_key
        self.model = model
        self.effort = effort
        self.cwd = cwd
        self.agent = agent
        self.conversation_id = conversation_id
        self.lock = threading.Lock()
        self._close_lock = threading.Lock()
        self.last_used = time.monotonic()
        self.busy = False
        self.dead = False
        self.stderr_chunks: list[str] = []
        self.start_error = ""
        self.proc: subprocess.Popen[str] | None = None
        self._stderr_thread: threading.Thread | None = None

        cmd = [
            binary,
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--model",
            model,
            "--disable-slash-commands",
        ]
        if effort:
            cmd.extend(["--effort", effort])
        if agent:
            cmd.extend(["--agent", agent])
        if conversation_id:
            cmd.extend(["--conversation", conversation_id])

        try:
            self.proc = subprocess.Popen(
                cmd,
                cwd=cwd or None,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
                **_win_subprocess_kwargs(),
            )
            self._stderr_thread = threading.Thread(target=self._drain_stderr, daemon=True)
            self._stderr_thread.start()
        except Exception as exc:
            self.dead = True
            self.start_error = f"Failed to launch agy worker: {exc}"
            self.proc = None

    def _drain_stderr(self) -> None:
        proc = self.proc
        if proc is None or proc.stderr is None:
            return
        try:
            readline = getattr(proc.stderr, "readline", None)
            if callable(readline):
                while True:
                    line = readline()
                    if not line:
                        break
                    self.stderr_chunks.append(line)
            else:
                for line in proc.stderr:
                    self.stderr_chunks.append(line)
        except Exception:
            pass

    def is_alive(self) -> bool:
        proc = self.proc
        return (
            not self.dead
            and proc is not None
            and proc.poll() is None
            and proc.stdin is not None
            and proc.stdout is not None
        )

    def matches(self, model: str, effort: str | None, cwd: str, agent: str | None) -> bool:
        return (self.model, self.effort, self.cwd, self.agent) == (model, effort, cwd, agent)

    def run_turn(
        self,
        prompt: str,
        on_delta: Callable[[str], None] | None = None,
        on_init: Callable[[str], None] | None = None,
        cancel_event: threading.Event | None = None,
        timeout_seconds: int = 180,
    ) -> AgyTurnResult:
        proc = self.proc
        if not self.is_alive() or proc is None or proc.stdin is None or proc.stdout is None:
            self.dead = True
            return AgyTurnResult(
                ok=False,
                conversation_id=self.conversation_id,
                error=self.start_error or "Persistent agy worker is not running.",
            )

        if cancel_event is not None and cancel_event.is_set():
            self.close()
            return AgyTurnResult(
                ok=False,
                conversation_id=self.conversation_id,
                aborted=True,
                error="Aborted by user.",
            )

        safe_prompt = prompt if isinstance(prompt, str) else str(prompt)
        payload = json.dumps({"event": "user", "message": {"content": safe_prompt}}, ensure_ascii=False) + "\n"
        try:
            proc.stdin.write(payload)
            proc.stdin.flush()
        except Exception as exc:
            self.close()
            return AgyTurnResult(
                ok=False,
                conversation_id=self.conversation_id,
                error=f"Failed to send prompt to worker: {exc}",
            )

        conv_id = self.conversation_id
        chunks: list[str] = []
        final_response = ""
        final_usage: dict[str, Any] = {}
        duration = 0.0
        aborted = False
        done_event = threading.Event()
        timed_out = threading.Event()

        def _terminate_proc() -> None:
            self.dead = True
            if proc.poll() is None:
                try:
                    proc.terminate()
                    proc.wait(timeout=2)
                except Exception:
                    try:
                        proc.kill()
                        proc.wait(timeout=1)
                    except Exception:
                        pass

        def _watchdog() -> None:
            deadline = time.monotonic() + max(1.0, float(timeout_seconds))
            while not done_event.is_set():
                if cancel_event is not None and cancel_event.is_set():
                    _terminate_proc()
                    return
                if time.monotonic() >= deadline:
                    timed_out.set()
                    _terminate_proc()
                    return
                done_event.wait(0.25)

        wd = threading.Thread(target=_watchdog, daemon=True)
        wd.start()

        try:
            stdout = proc.stdout
            readline = getattr(stdout, "readline", None)
            while True:
                if cancel_event is not None and cancel_event.is_set():
                    aborted = True
                    self.close()
                    break
                if timed_out.is_set():
                    break
                if callable(readline):
                    raw_line = readline()
                    if not raw_line:
                        break
                else:
                    try:
                        raw_line = next(stdout)
                    except StopIteration:
                        break
                if cancel_event is not None and cancel_event.is_set():
                    aborted = True
                    self.close()
                    break
                if timed_out.is_set():
                    break
                ev = parse_stream_json_line(raw_line)
                if not ev:
                    continue
                etype = ev.get("event")
                if etype == "init":
                    cid = ev.get("conversation_id")
                    if isinstance(cid, str) and cid:
                        conv_id = cid
                        self.conversation_id = cid
                        if on_init:
                            on_init(cid)
                elif etype == "step_update":
                    su = ev.get("step_update")
                    if isinstance(su, dict) and su.get("step_type") == "agent_response":
                        delta = su.get("text_delta")
                        if isinstance(delta, str) and delta:
                            chunks.append(delta)
                            if on_delta:
                                on_delta(delta)
                        if isinstance(su.get("usage"), dict):
                            final_usage = su["usage"]
                elif etype == "result":
                    res_obj = ev.get("result")
                    if isinstance(res_obj, dict):
                        if isinstance(res_obj.get("conversation_id"), str) and res_obj["conversation_id"]:
                            conv_id = res_obj["conversation_id"]
                            self.conversation_id = conv_id
                        if isinstance(res_obj.get("response"), str):
                            final_response = res_obj["response"]
                        if isinstance(res_obj.get("usage"), dict):
                            final_usage = res_obj["usage"]
                        if isinstance(res_obj.get("duration_seconds"), (int, float)):
                            duration = float(res_obj["duration_seconds"])
                        self.last_used = time.monotonic()
                        if res_obj.get("status") not in (None, "SUCCESS"):
                            err = str(res_obj.get("error") or res_obj.get("status"))
                            return AgyTurnResult(
                                ok=False,
                                response=final_response or "".join(chunks),
                                conversation_id=conv_id,
                                usage=final_usage,
                                duration_seconds=duration,
                                error=err,
                            )
                        text_out = (final_response or "".join(chunks)).strip()
                        return AgyTurnResult(
                            ok=True,
                            response=text_out,
                            conversation_id=conv_id,
                            usage=final_usage,
                            duration_seconds=duration,
                        )
        except Exception as exc:
            self.close()
            if aborted or (cancel_event is not None and cancel_event.is_set()):
                return AgyTurnResult(
                    ok=False,
                    response=final_response or "".join(chunks),
                    conversation_id=conv_id,
                    usage=final_usage,
                    aborted=True,
                    error="Aborted by user.",
                )
            if timed_out.is_set():
                return AgyTurnResult(
                    ok=False,
                    response=final_response or "".join(chunks),
                    conversation_id=conv_id,
                    usage=final_usage,
                    error=f"Antigravity CLI timed out after {timeout_seconds}s.",
                )
            return AgyTurnResult(ok=False, conversation_id=conv_id, error=str(exc))
        finally:
            done_event.set()
            self.last_used = time.monotonic()

        self.close()
        if aborted or (cancel_event is not None and cancel_event.is_set()):
            return AgyTurnResult(
                ok=False,
                response=final_response or "".join(chunks),
                conversation_id=conv_id,
                usage=final_usage,
                aborted=True,
                error="Aborted by user.",
            )
        if timed_out.is_set():
            return AgyTurnResult(
                ok=False,
                response=final_response or "".join(chunks),
                conversation_id=conv_id,
                usage=final_usage,
                error=f"Antigravity CLI timed out after {timeout_seconds}s.",
            )
        stderr_text = "".join(self.stderr_chunks).strip()
        return AgyTurnResult(
            ok=False,
            response=final_response or "".join(chunks),
            conversation_id=conv_id,
            usage=final_usage,
            error=stderr_text or "Persistent agy worker exited before returning result.",
        )

    def close(self) -> None:
        with self._close_lock:
            self.dead = True
            proc = self.proc
            if proc is None:
                return
            for pipe_name in ("stdin",):
                pipe = getattr(proc, pipe_name, None)
                if pipe is not None:
                    try:
                        pipe.close()
                    except Exception:
                        pass
            if proc.poll() is None:
                try:
                    proc.terminate()
                    proc.wait(timeout=2)
                except Exception:
                    try:
                        proc.kill()
                        proc.wait(timeout=1)
                    except Exception:
                        pass
            for pipe_name in ("stdout", "stderr"):
                pipe = getattr(proc, pipe_name, None)
                if pipe is not None:
                    try:
                        pipe.close()
                    except Exception:
                        pass


class _PersistentWorkerPool:
    """Thread-safe pool of warm `agy` stream-json workers keyed by session/role."""

    def __init__(self, max_workers: int = 6, idle_ttl: float = 180.0) -> None:
        self.max_workers = max_workers
        self.idle_ttl = idle_ttl
        self._lock = threading.RLock()
        self._workers: dict[str, _PersistentWorker] = {}
        self._reaper_thread: threading.Thread | None = None

    def _reap_locked(self) -> None:
        now = time.monotonic()
        stale_keys = [
            key
            for key, w in self._workers.items()
            if not w.busy and (not w.is_alive() or (now - w.last_used) >= self.idle_ttl)
        ]
        for key in stale_keys:
            w = self._workers.pop(key, None)
            if w is not None:
                w.close()

    def _ensure_reaper_locked(self) -> None:
        if self._reaper_thread is not None and self._reaper_thread.is_alive():
            return

        def _reap_loop() -> None:
            while True:
                time.sleep(15.0)
                with self._lock:
                    self._reap_locked()
                    if not self._workers:
                        self._reaper_thread = None
                        return

        self._reaper_thread = threading.Thread(target=_reap_loop, daemon=True)
        self._reaper_thread.start()

    def acquire(
        self,
        worker_key: str,
        binary: str,
        model: str,
        effort: str | None,
        cwd: str,
        agent: str | None,
        conversation_id: str | None,
    ) -> _PersistentWorker | None:
        with self._lock:
            self._reap_locked()
            existing = self._workers.get(worker_key)
            if existing is not None:
                if existing.busy:
                    return None
                conv_mismatch = conversation_id is not None and existing.conversation_id != conversation_id
                if existing.is_alive() and existing.matches(model, effort, cwd, agent) and not conv_mismatch:
                    existing.busy = True
                    existing.last_used = time.monotonic()
                    return existing
                carry_conv = conversation_id
                if carry_conv is None and existing.is_alive() and not existing.matches(model, effort, cwd, agent):
                    carry_conv = existing.conversation_id
                self._workers.pop(worker_key, None)
                existing.close()
                conversation_id = carry_conv

            if len(self._workers) >= self.max_workers:
                lru_candidates = [(w.last_used, k) for k, w in self._workers.items() if not w.busy]
                if lru_candidates:
                    _, oldest_key = min(lru_candidates)
                    oldest = self._workers.pop(oldest_key, None)
                    if oldest is not None:
                        oldest.close()

            worker = _PersistentWorker(
                worker_key=worker_key,
                binary=binary,
                model=model,
                effort=effort,
                cwd=cwd,
                agent=agent,
                conversation_id=conversation_id,
            )
            if not worker.is_alive():
                return worker
            worker.busy = True
            worker.last_used = time.monotonic()
            self._workers[worker_key] = worker
            self._ensure_reaper_locked()
            return worker

    def release(self, worker_key: str, worker: _PersistentWorker) -> None:
        with self._lock:
            worker.busy = False
            worker.last_used = time.monotonic()
            if not worker.is_alive():
                if self._workers.get(worker_key) is worker:
                    self._workers.pop(worker_key, None)
                worker.close()

    def evict(self, worker_key: str) -> None:
        with self._lock:
            w = self._workers.pop(worker_key, None)
            if w is not None:
                w.close()

    def shutdown(self) -> None:
        with self._lock:
            workers = list(self._workers.values())
            self._workers.clear()
        for w in workers:
            w.close()


_WORKER_POOL = _PersistentWorkerPool()


def evict_worker(worker_key: str) -> None:
    """Close and evict a persistent warm worker by key."""
    if worker_key:
        _WORKER_POOL.evict(worker_key)


def shutdown_workers() -> None:
    """Close all active persistent warm workers."""
    _WORKER_POOL.shutdown()


def run_prompt_stream(
    prompt: str,
    model: str = "gemini-4-neon-high",
    effort: str = "medium",
    conversation_id: str | None = None,
    cwd: str | None = None,
    on_delta: Callable[[str], None] | None = None,
    on_init: Callable[[str], None] | None = None,
    cancel_event: threading.Event | None = None,
    timeout_seconds: int = 180,
    agent: str | None = None,
    worker_key: str | None = None,
    use_persistent_worker: bool = True,
) -> AgyTurnResult:
    """
    Execute a non-interactive prompt via local Antigravity CLI subscription:
      agy --output-format stream-json --model <m> --effort <e> --disable-slash-commands [--agent <a>] --print=<prompt>
    """
    binary = find_agy_binary()
    if not binary:
        return AgyTurnResult(ok=False, error="Antigravity CLI (agy.EXE) was not found on this device.")

    # Guard Windows CreateProcess 32k command-line limit
    safe_prompt = prompt if len(prompt) <= 20_000 else (prompt[:19_900] + "\n...[truncated]")
    safe_model = model or "gemini-4-neon-high"
    safe_effort = _resolve_cli_effort(safe_model, effort)
    use_agent = bool(
        agent
        and cwd
        and (Path(cwd) / ".agents" / "agents" / f"{agent}.md").is_file()
    )
    effective_agent = agent if use_agent else None
    worker_err = ""

    if worker_key and use_persistent_worker:
        worker = _WORKER_POOL.acquire(
            worker_key=worker_key,
            binary=binary,
            model=safe_model,
            effort=safe_effort,
            cwd=cwd or "",
            agent=effective_agent,
            conversation_id=conversation_id,
        )
        if worker is not None:
            saw_delta = False

            def _tracked_delta(chunk: str) -> None:
                nonlocal saw_delta
                if chunk:
                    saw_delta = True
                if on_delta is not None:
                    on_delta(chunk)

            try:
                with worker.lock:
                    res = worker.run_turn(
                        prompt=prompt,
                        on_delta=_tracked_delta,
                        on_init=on_init,
                        cancel_event=cancel_event,
                        timeout_seconds=timeout_seconds,
                    )
            finally:
                _WORKER_POOL.release(worker_key, worker)

            if res.ok or res.aborted or saw_delta or res.response.strip():
                if not res.ok:
                    evict_worker(worker_key)
                return res
            worker_err = res.error
            evict_worker(worker_key)

    def _run_once(pass_agent: bool, pass_effort: bool = True) -> AgyTurnResult:
        cmd = [
            binary,
            "--output-format",
            "stream-json",
            "--model",
            safe_model,
            "--disable-slash-commands",
        ]
        if pass_effort and safe_effort:
            cmd.extend(["--effort", safe_effort])
        if conversation_id:
            cmd.extend(["--conversation", conversation_id])
        if pass_agent and agent:
            cmd.extend(["--agent", agent])
        # IMPORTANT: prompt must be attached with '=' so flags aren't swallowed as prompt text.
        cmd.append(f"--print={safe_prompt}")

        try:
            proc = subprocess.Popen(
                cmd,
                cwd=cwd or None,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                **_win_subprocess_kwargs(),
            )
        except Exception as exc:
            return AgyTurnResult(ok=False, error=f"Failed to launch agy CLI: {exc}")

        conv_id = conversation_id
        chunks: list[str] = []
        stderr_chunks: list[str] = []
        final_response = ""
        final_usage: dict[str, Any] = {}
        duration = 0.0
        aborted = False
        done_event = threading.Event()
        timed_out = threading.Event()

        def _drain_stderr() -> None:
            if proc.stderr is None:
                return
            try:
                for line in proc.stderr:
                    stderr_chunks.append(line)
            except Exception:
                pass

        def _kill_proc() -> None:
            if proc.poll() is not None:
                return
            try:
                proc.terminate()
                proc.wait(timeout=2)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass

        def _watchdog() -> None:
            deadline = time.monotonic() + max(1.0, float(timeout_seconds))
            while not done_event.is_set():
                if cancel_event is not None and cancel_event.is_set():
                    _kill_proc()
                    return
                if time.monotonic() >= deadline:
                    timed_out.set()
                    _kill_proc()
                    return
                done_event.wait(0.25)

        stderr_thread = threading.Thread(target=_drain_stderr, daemon=True)
        stderr_thread.start()
        wd = threading.Thread(target=_watchdog, daemon=True)
        wd.start()

        try:
            assert proc.stdout is not None
            for raw_line in proc.stdout:
                if cancel_event is not None and cancel_event.is_set():
                    aborted = True
                    _kill_proc()
                    break
                if timed_out.is_set():
                    break
                ev = parse_stream_json_line(raw_line)
                if not ev:
                    continue
                etype = ev.get("event")
                if etype == "init":
                    cid = ev.get("conversation_id")
                    if isinstance(cid, str) and cid:
                        conv_id = cid
                        if on_init:
                            on_init(cid)
                elif etype == "step_update":
                    su = ev.get("step_update")
                    if isinstance(su, dict) and su.get("step_type") == "agent_response":
                        delta = su.get("text_delta")
                        if isinstance(delta, str) and delta:
                            chunks.append(delta)
                            if on_delta:
                                on_delta(delta)
                        if isinstance(su.get("usage"), dict):
                            final_usage = su["usage"]
                elif etype == "result":
                    res_obj = ev.get("result")
                    if isinstance(res_obj, dict):
                        if isinstance(res_obj.get("conversation_id"), str):
                            conv_id = res_obj["conversation_id"]
                        if isinstance(res_obj.get("response"), str):
                            final_response = res_obj["response"]
                        if isinstance(res_obj.get("usage"), dict):
                            final_usage = res_obj["usage"]
                        if isinstance(res_obj.get("duration_seconds"), (int, float)):
                            duration = float(res_obj["duration_seconds"])
                        if res_obj.get("status") not in (None, "SUCCESS"):
                            err = str(res_obj.get("error") or res_obj.get("status"))
                            done_event.set()
                            stderr_thread.join(timeout=2.0)
                            proc.wait(timeout=5)
                            return AgyTurnResult(
                                ok=False,
                                response=final_response or "".join(chunks),
                                conversation_id=conv_id,
                                usage=final_usage,
                                duration_seconds=duration,
                                error=err,
                            )

            stderr_thread.join(timeout=2.0)
            stderr_text = "".join(stderr_chunks).strip()
            rc = proc.wait(timeout=10)
        except Exception as exc:
            _kill_proc()
            return AgyTurnResult(ok=False, error=str(exc), conversation_id=conv_id)
        finally:
            done_event.set()
            stderr_thread.join(timeout=0.5)
            for pipe in (proc.stdout, proc.stderr):
                if pipe is not None:
                    try:
                        pipe.close()
                    except Exception:
                        pass

        if aborted or (cancel_event is not None and cancel_event.is_set()):
            return AgyTurnResult(
                ok=False,
                response=final_response or "".join(chunks),
                conversation_id=conv_id,
                usage=final_usage,
                aborted=True,
                error="Aborted by user.",
            )

        if timed_out.is_set():
            return AgyTurnResult(
                ok=False,
                response=final_response or "".join(chunks),
                conversation_id=conv_id,
                usage=final_usage,
                error=f"Antigravity CLI timed out after {timeout_seconds}s.",
            )

        text_out = (final_response or "".join(chunks)).strip()
        if rc != 0 and not text_out:
            err_msg = stderr_text or f"agy exited with code {rc}"
            low_err = err_msg.lower()
            if "unauthorized" in low_err or "login" in low_err or "auth" in low_err:
                err_msg = f"Antigravity CLI authentication required — run `agy login` or check session. ({err_msg})"
            elif "quota" in low_err or "rate limit" in low_err or "429" in low_err:
                err_msg = f"Antigravity CLI quota/rate limit reached — try another model or wait for reset. ({err_msg})"
            return AgyTurnResult(
                ok=False,
                conversation_id=conv_id,
                error=err_msg,
            )

        return AgyTurnResult(
            ok=True,
            response=text_out,
            conversation_id=conv_id,
            usage=final_usage,
            duration_seconds=duration,
        )

    pass_agent = use_agent
    pass_effort = bool(safe_effort) and not (worker_err and _is_effort_flag_error(worker_err))
    while True:
        res = _run_once(pass_agent, pass_effort)
        if res.ok or res.aborted:
            return res
        if pass_agent and _is_unsupported_agent_error(res.error):
            pass_agent = False
            continue
        if pass_effort and _is_effort_flag_error(res.error):
            pass_effort = False
            continue
        return res
