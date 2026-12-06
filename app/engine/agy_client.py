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
    {"id": "gemini-4-neon-high", "label": "Gemini 4 Neon (High)"},
    {"id": "gemini-4-neon-medium", "label": "Gemini 4 Neon (Medium)"},
    {"id": "gemini-4-neon-low", "label": "Gemini 4 Neon (Low)"},
    {"id": "gemini-4-carbon-high", "label": "Gemini 4 Carbon (High)"},
    {"id": "gemini-4-carbon-medium", "label": "Gemini 4 Carbon (Medium)"},
    {"id": "gemini-4-carbon-low", "label": "Gemini 4 Carbon (Low)"},
    {"id": "gemini-4-hydrogen-high", "label": "Gemini 4 Hydrogen (High)"},
    {"id": "claude-sonnet-5-5-high", "label": "Claude Sonnet 5.5 (High)"},
    {"id": "claude-sonnet-5-5-medium", "label": "Claude Sonnet 5.5 (Medium)"},
    {"id": "claude-opus-5-5-high", "label": "Claude Opus 5.5 (High)"},
]

_TOOL_FENCE_RE = re.compile(r"```lh-tool\s*\n(.*?)\n```", re.DOTALL)


def _win_no_window_flags() -> int:
    return getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0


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
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            creationflags=_win_no_window_flags(),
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
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            creationflags=_win_no_window_flags(),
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



def isolated_empty_cwd() -> str:
    """Return a dedicated empty directory so non-repo agy calls never inherit repo GEMINI.md."""
    d = Path(tempfile.gettempdir()) / "learnharness_empty_cwd"
    d.mkdir(parents=True, exist_ok=True)
    return str(d)


@dataclass
class AgyTurnResult:
    ok: bool
    response: str = ""
    conversation_id: str | None = None
    usage: dict[str, Any] = field(default_factory=dict)
    duration_seconds: float = 0.0
    error: str = ""
    aborted: bool = False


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
) -> AgyTurnResult:
    """
    Execute a non-interactive prompt via local Antigravity CLI subscription:
      agy --output-format stream-json --model <m> --effort <e> --disable-slash-commands --print=<prompt>
    """
    binary = find_agy_binary()
    if not binary:
        return AgyTurnResult(ok=False, error="Antigravity CLI (agy.EXE) was not found on this device.")

    # Guard Windows CreateProcess 32k command-line limit
    safe_prompt = prompt if len(prompt) <= 20_000 else (prompt[:19_900] + "\n...[truncated]")
    safe_effort = "minimal" if effort == "off" else (effort if effort in ("minimal", "low", "medium", "high", "xhigh", "max") else "medium")

    cmd = [
        binary,
        "--output-format",
        "stream-json",
        "--model",
        model or "gemini-4-neon-high",
        "--effort",
        safe_effort,
        "--disable-slash-commands",
    ]
    if conversation_id:
        cmd.extend(["--conversation", conversation_id])
    # IMPORTANT: prompt must be attached with '=' so flags aren't swallowed as prompt text.
    cmd.append(f"--print={safe_prompt}")

    try:
        proc = subprocess.Popen(
            cmd,
            cwd=cwd or None,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=_win_no_window_flags(),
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
