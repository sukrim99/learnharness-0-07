"""Stdlib HTTP + SSE API server bound strictly to loopback 127.0.0.1."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import queue
import re
import threading
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from core.graph import derive_view
from core.flashcards import create_flashcard, is_card_due, preview_intervals, schedule_fsrs6
from core.pdf_obsidian import collect_extractable_files, export_graph_to_markdown, extract_text_from_file
from core.phases import phase_at3
from core.plan_tree import derive_plan_statuses, topological_order
from core.prompts import DEFAULT_PROMPTS, resolve_prompts, sanitize_prompt_overrides
from core.question_core import grade_quiz
from core.settings import THINKING_LEVELS
from engine import agy_client, codegraph_bridge
from engine.orchestrator import LearningOrchestrator, make_source_id_for_path
from store.fs_store import AppStorage


_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
_MAX_BODY_BYTES = 20 * 1024 * 1024  # 20 MiB
_SSE_HEARTBEAT_SECONDS = 15.0
_GRADE_TIMEOUT_SECONDS = 90.0

_MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ico": "image/x-icon",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _new_chat_id() -> str:
    return f"chat_{os.urandom(5).hex()}"


def _is_valid_id(value: str) -> bool:
    return bool(_ID_RE.match(value))


def _enrich_chat(chat: dict[str, Any]) -> dict[str, Any]:
    """Attach Python SSOT derived session phase and plan-tree DAG state (S2)."""
    messages = chat.get("messages") if isinstance(chat.get("messages"), list) else []
    plan_tree = chat.get("planTree") if isinstance(chat.get("planTree"), dict) else {"nodes": [], "edges": [], "version": 0}
    out = dict(chat)
    out["derivedPhase"] = phase_at3(messages)
    out["derivedPlanStatuses"] = derive_plan_statuses(plan_tree, messages)
    out["derivedPlanOrder"] = topological_order(plan_tree)
    return out


class EventBroker:
    """Thread-safe fan-out broker for SSE event subscribers."""

    def __init__(self, max_queue_size: int = 512) -> None:
        self._lock = threading.Lock()
        self._subscribers: list[queue.Queue[tuple[str, Any] | None]] = []
        self._max_queue_size = max_queue_size

    def subscribe(self) -> queue.Queue[tuple[str, Any] | None]:
        q: queue.Queue[tuple[str, Any] | None] = queue.Queue(maxsize=self._max_queue_size)
        with self._lock:
            self._subscribers.append(q)
        return q

    def unsubscribe(self, q: queue.Queue[tuple[str, Any] | None]) -> None:
        with self._lock:
            try:
                self._subscribers.remove(q)
            except ValueError:
                pass

    def publish(self, event_name: str, payload: Any = None) -> None:
        data = {} if payload is None else payload
        with self._lock:
            targets = list(self._subscribers)
        for q in targets:
            try:
                q.put_nowait((event_name, data))
            except queue.Full:
                # Drop oldest item so slow consumers never stall orchestrator threads.
                try:
                    q.get_nowait()
                except queue.Empty:
                    pass
                try:
                    q.put_nowait((event_name, data))
                except queue.Full:
                    pass

    def close_all(self) -> None:
        with self._lock:
            targets = list(self._subscribers)
        for q in targets:
            try:
                q.put_nowait(None)
            except queue.Full:
                pass


class _ApiError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


class _BoundHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, server_address: tuple[str, int], handler_cls: type[BaseHTTPRequestHandler], owner: LearnHarnessServer) -> None:
        self.owner = owner
        super().__init__(server_address, handler_cls)


class _RequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # Suppress default stderr HTTP access noise in desktop/test runs.
        return

    @property
    def srv(self) -> LearnHarnessServer:
        return self.server.owner  # type: ignore[attr-defined]

    def _send_json(self, status: int, payload: Any) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _send_bytes(self, status: int, content_type: str, data: bytes, cache_control: str | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if cache_control:
            self.send_header("Cache-Control", cache_control)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _read_json_body(self) -> dict[str, Any]:
        self._body_drained = True
        raw_len = self.headers.get("Content-Length")
        if raw_len is None or raw_len == "":
            return {}
        try:
            length = int(raw_len)
        except ValueError as exc:
            raise _ApiError(HTTPStatus.BAD_REQUEST, "Invalid Content-Length header") from exc
        if length < 0:
            raise _ApiError(HTTPStatus.BAD_REQUEST, "Negative Content-Length")
        if length > _MAX_BODY_BYTES:
            raise _ApiError(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Request body too large")
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            raise _ApiError(HTTPStatus.BAD_REQUEST, "Invalid JSON body") from exc
        if not isinstance(parsed, dict):
            raise _ApiError(HTTPStatus.BAD_REQUEST, "JSON body must be an object")
        return parsed

    def _drain_unread_body(self) -> None:
        if getattr(self, "_body_drained", False):
            return
        self._body_drained = True
        raw_len = self.headers.get("Content-Length")
        if not raw_len:
            return
        try:
            length = int(raw_len)
        except ValueError:
            return
        if 0 < length <= _MAX_BODY_BYTES:
            try:
                self.rfile.read(length)
            except Exception:
                pass

    @staticmethod
    def _validate_id(raw_id: str, label: str = "id") -> str:
        val = unquote(raw_id)
        if not _is_valid_id(val):
            raise _ApiError(HTTPStatus.BAD_REQUEST, f"Invalid {label}")
        return val

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_HEAD(self) -> None:
        self._dispatch("HEAD")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PUT(self) -> None:
        self._dispatch("PUT")

    def do_PATCH(self) -> None:
        self._dispatch("PATCH")

    def do_DELETE(self) -> None:
        self._dispatch("DELETE")

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Allow", "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _dispatch(self, method: str) -> None:
        self._body_drained = False
        parsed = urlparse(self.path)
        path = parsed.path or "/"

        if method == "GET" and path == "/api/events":
            self._handle_sse()
            return

        if path == "/api" or path.startswith("/api/"):
            try:
                if method in ("POST", "PUT", "PATCH", "DELETE"):
                    origin = (self.headers.get("Origin") or "").strip()
                    if origin:
                        parsed_origin = urlparse(origin)
                        if parsed_origin.hostname not in ("127.0.0.1", "localhost"):
                            raise _ApiError(HTTPStatus.FORBIDDEN, "Cross-origin mutation rejected")
                query_params = parse_qs(parsed.query)
                self._handle_api(method, path, query_params)
            except _ApiError as exc:
                self._drain_unread_body()
                self._send_json(int(exc.status), {"error": exc.message})
            except Exception:
                self._drain_unread_body()
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Internal server error"})
            finally:
                self._drain_unread_body()
            return

        if method in ("GET", "HEAD"):
            self._handle_static(path)
            return

        self._send_json(HTTPStatus.METHOD_NOT_ALLOWED, {"error": "Method not allowed"})

    def _handle_sse(self) -> None:
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        q = self.srv.broker.subscribe()
        try:
            # Flush initial comment so clients immediately enter open state.
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()

            while not self.srv.is_shutting_down():
                try:
                    item = q.get(timeout=_SSE_HEARTBEAT_SECONDS)
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
                    continue

                if item is None:
                    break
                event_name, data = item
                msg = f"event: {event_name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n".encode("utf-8")
                self.wfile.write(msg)
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            return
        finally:
            self.srv.broker.unsubscribe(q)

    def _handle_static(self, url_path: str) -> None:
        static_dir = self.srv.static_dir
        if static_dir is None:
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Frontend build directory not configured"})
            return

        index_file = static_dir / "index.html"
        rel_str = unquote(url_path).lstrip("/")
        target = (static_dir / rel_str).resolve() if rel_str else index_file

        # Reject path traversal outside static_dir.
        if not target.is_relative_to(static_dir):
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Forbidden"})
            return

        is_asset = rel_str.startswith("assets/")
        if not target.is_file():
            if is_asset:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Asset not found"})
                return
            target = index_file
            if not target.is_file():
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Frontend build not found"})
                return

        ext = target.suffix.lower()
        ctype = _MIME_OVERRIDES.get(ext) or mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        cache = "no-cache" if target == index_file else ("public, max-age=31536000, immutable" if is_asset else "no-cache")
        try:
            data = target.read_bytes()
        except OSError as exc:
            self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})
            return
        self._send_bytes(HTTPStatus.OK, ctype, data, cache_control=cache)

    def _handle_api(self, method: str, path: str, query_params: dict[str, list[str]] | None = None) -> None:
        qparams = query_params or {}
        srv = self.srv
        storage = srv.storage
        orch = srv.orchestrator
        segs = [s for s in path.split("/") if s]  # ["api", ...]

        # ── Health & Bootstrap ────────────────────────────────────────────────
        if segs == ["api", "health"] and method == "GET":
            self._send_json(HTTPStatus.OK, srv.health_payload())
            return

        if segs == ["api", "bootstrap"] and method == "GET":
            self._send_json(HTTPStatus.OK, srv.bootstrap_payload())
            return

        # ── Chats ─────────────────────────────────────────────────────────────
        if segs == ["api", "chats"]:
            if method == "GET":
                self._send_json(HTTPStatus.OK, {"chats": [_enrich_chat(c) for c in storage.list_chats()]})
                return
            if method == "POST":
                body = self._read_json_body()
                topic = body.get("topic")
                if not isinstance(topic, str) or not topic.strip():
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "topic is required")
                clean_topic = topic.strip()

                resolved = storage.get_resolved_settings()
                strong_slot = (resolved.get("models") or {}).get("strong") or {}
                default_model = ((strong_slot.get("model") or {}).get("id")) or "gemini-4-neon-high"
                default_effort = strong_slot.get("thinkingLevel") or "medium"

                model_id = str(body.get("modelId") or "").strip() or str(default_model)
                raw_effort = str(body.get("effort") or "").strip()
                effort = raw_effort if raw_effort in THINKING_LEVELS else str(default_effort)

                repo_path = str(body.get("repoPath") or "").strip()
                if not repo_path:
                    repo_path = str(((resolved.get("agent") or {}).get("codegraph") or {}).get("defaultRepo") or "").strip()

                cg_ctx = body.get("codegraphContext")
                if cg_ctx is not None and not isinstance(cg_ctx, str):
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "codegraphContext must be a string")

                cid = _new_chat_id()
                now = _now_iso()
                chat: dict[str, Any] = {
                    "id": cid,
                    "title": clean_topic[:54],
                    "folder": str(body.get("folder") or "").strip()[:64],
                    "kind": "teach",
                    "createdAt": now,
                    "updatedAt": now,
                    "agyConversationId": None,
                    "repoPath": repo_path,
                    "settings": {
                        "model": {"provider": "antigravity-cli", "id": model_id},
                        "thinkingLevel": effort,
                    },
                    "usage": {"inputTokens": 0, "outputTokens": 0},
                    "planTree": {"nodes": [], "edges": [], "version": 0},
                    "messages": [],
                }
                storage.save_chat(chat)
                srv.start_chat_turn(cid, user_text=clean_topic, codegraph_context=cg_ctx)
                srv.broker.publish("chat_updated", {"chatId": cid})
                self._send_json(HTTPStatus.CREATED, {"chat": _enrich_chat(chat), "isRunning": True})
                return

        if len(segs) == 3 and segs[:2] == ["api", "chats"]:
            chat_id = self._validate_id(segs[2], "chat_id")
            if method == "GET":
                chat = storage.get_chat(chat_id)
                if not chat:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")
                self._send_json(HTTPStatus.OK, {"chat": _enrich_chat(chat), "isRunning": orch.is_turn_running(chat_id)})
                return

            if method == "PATCH":
                body = self._read_json_body()
                chat = storage.get_chat(chat_id)
                if not chat:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")

                if "title" in body:
                    t = body["title"]
                    if not isinstance(t, str) or not t.strip():
                        raise _ApiError(HTTPStatus.BAD_REQUEST, "title must be a non-empty string")
                    chat["title"] = t.strip()[:80]

                if "folder" in body:
                    fld = body["folder"]
                    if fld is None:
                        chat["folder"] = ""
                    elif isinstance(fld, str):
                        chat["folder"] = fld.strip()[:64]
                    else:
                        raise _ApiError(HTTPStatus.BAD_REQUEST, "folder must be a string or null")

                if "modelId" in body or "effort" in body:
                    cur_settings = chat.get("settings") if isinstance(chat.get("settings"), dict) else {}
                    cur_model = cur_settings.get("model") if isinstance(cur_settings.get("model"), dict) else {}
                    model_id = str(cur_model.get("id") or "gemini-4-neon-high")
                    effort = str(cur_settings.get("thinkingLevel") or "medium")
                    if "modelId" in body:
                        mid = body["modelId"]
                        if not isinstance(mid, str) or not mid.strip():
                            raise _ApiError(HTTPStatus.BAD_REQUEST, "modelId must be a non-empty string")
                        model_id = mid.strip()
                    if "effort" in body:
                        eff = body["effort"]
                        if not isinstance(eff, str) or eff not in THINKING_LEVELS:
                            raise _ApiError(HTTPStatus.BAD_REQUEST, "Invalid thinking effort level")
                        effort = eff
                    chat["settings"] = {
                        "model": {"provider": "antigravity-cli", "id": model_id},
                        "thinkingLevel": effort,
                    }

                if "repoPath" in body:
                    rp = body["repoPath"]
                    if not isinstance(rp, str):
                        raise _ApiError(HTTPStatus.BAD_REQUEST, "repoPath must be a string")
                    chat["repoPath"] = rp.strip()

                chat["updatedAt"] = _now_iso()
                storage.save_chat(chat)
                srv.broker.publish("chat_updated", {"chatId": chat_id})
                self._send_json(HTTPStatus.OK, {"chat": _enrich_chat(chat)})
                return

            if method == "DELETE":
                if not storage.delete_chat(chat_id):
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")
                agy_client.evict_worker(f"chat:{chat_id}")
                agy_client.evict_worker(f"side:{chat_id}")
                srv.clear_turn_history(chat_id)
                srv.broker.publish("chat_updated", {"chatId": chat_id, "deleted": True})
                self._send_json(HTTPStatus.OK, {"ok": True})
                return

        if len(segs) == 4 and segs[:2] == ["api", "chats"]:
            chat_id = self._validate_id(segs[2], "chat_id")
            action = segs[3]

            if action == "messages" and method == "POST":
                body = self._read_json_body()
                text = body.get("text")
                if not isinstance(text, str) or not text.strip():
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "text is required")
                cg_ctx = body.get("codegraphContext")
                if cg_ctx is not None and not isinstance(cg_ctx, str):
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "codegraphContext must be a string")
                if not storage.get_chat(chat_id):
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")
                if orch.is_turn_running(chat_id):
                    raise _ApiError(HTTPStatus.CONFLICT, "A turn is already running in this session.")
                srv.start_chat_turn(chat_id, user_text=text.strip(), codegraph_context=cg_ctx)
                self._send_json(HTTPStatus.OK, {"ok": True})
                return

            if action == "answer" and method == "POST":
                body = self._read_json_body()
                tool_call_id = body.get("toolCallId")
                verdict = body.get("verdict")
                if not isinstance(tool_call_id, str) or not tool_call_id.strip():
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "toolCallId is required")
                if not isinstance(verdict, dict):
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "verdict must be an object")
                chat = storage.get_chat(chat_id)
                if not chat:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")
                if orch.is_turn_running(chat_id):
                    raise _ApiError(HTTPStatus.CONFLICT, "A turn is already running in this session.")

                matched = False
                effective_verdict: dict[str, Any] = dict(verdict)
                for msg in chat.get("messages", []):
                    for part in msg.get("parts", []):
                        if part.get("toolCallId") == tool_call_id:
                            inp = part.get("input")
                            if (
                                part.get("type") == "tool-quiz"
                                and isinstance(inp, dict)
                                and inp.get("options")
                                and inp.get("correctAnswer") is not None
                            ):
                                raw_sel = verdict.get("selected")
                                sel_list = [str(v) for v in raw_sel] if isinstance(raw_sel, list) else []
                                dont_know = bool(verdict.get("dontKnow") or verdict.get("verdict") == "dont_know")
                                conf_raw = verdict.get("confidence", 50)
                                conf = float(conf_raw) if isinstance(conf_raw, (int, float)) and not isinstance(conf_raw, bool) else 50.0
                                thinking_txt = str(verdict.get("thinking") or "")
                                effective_verdict = grade_quiz(
                                    inp,
                                    sel_list,
                                    dont_know=dont_know,
                                    confidence=conf,
                                    thinking=thinking_txt,
                                )
                            part["state"] = "output-available"
                            part["output"] = effective_verdict
                            matched = True
                if not matched:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Tool call not found")

                chat["updatedAt"] = _now_iso()
                storage.save_chat(chat)

                orch.record_quiz_verdict_signal(chat_id, effective_verdict, tool_call_id)
                chat = storage.get_chat(chat_id) or chat

                summary = (
                    f"Learner answered toolCallId={tool_call_id}: "
                    f"verdict={effective_verdict.get('verdict', 'answered')}, "
                    f"selected={effective_verdict.get('selected')}, "
                    f"confidence={effective_verdict.get('confidence', '')}%, "
                    f"thinking=\"{effective_verdict.get('thinking', '')}\""
                )
                srv.start_chat_turn(chat_id, user_text=None, turn_input=summary)
                srv.broker.publish("chat_updated", {"chatId": chat_id})
                self._send_json(HTTPStatus.OK, {"chat": _enrich_chat(chat), "isRunning": True})
                return

            if action == "retry" and method == "POST":
                chat = storage.get_chat(chat_id)
                if not chat:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")
                if orch.is_turn_running(chat_id):
                    raise _ApiError(HTTPStatus.CONFLICT, "A turn is already running in this session.")
                srv.retry_chat_turn(chat)
                self._send_json(HTTPStatus.OK, {"ok": True})
                return

            if action == "abort" and method == "POST":
                if not storage.get_chat(chat_id):
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")
                orch.abort_turn(chat_id)
                self._send_json(HTTPStatus.OK, {"ok": True})
                return

            if action == "extract" and method == "POST":
                chat = storage.get_chat(chat_id)
                if not chat:
                    raise _ApiError(HTTPStatus.NOT_FOUND, "Session not found")
                job_id = orch.trigger_chat_extraction(chat_id, str(chat.get("title", chat_id)))
                self._send_json(HTTPStatus.OK, {"jobId": job_id})
                return

        # ── Graph ─────────────────────────────────────────────────────────────
        if segs == ["api", "graph"] and method == "GET":
            folder_q = (qparams.get("folder") or [""])[0].strip()
            self._send_json(HTTPStatus.OK, srv.graph_payload(folder_filter=folder_q))
            return

        if segs == ["api", "graph", "positions"] and method == "PUT":
            body = self._read_json_body()
            raw_pos = body.get("positions")
            if not isinstance(raw_pos, dict):
                raise _ApiError(HTTPStatus.BAD_REQUEST, "positions must be an object")
            clean_pos: dict[str, dict[str, float]] = {}
            for k, v in raw_pos.items():
                if not isinstance(v, dict):
                    raise _ApiError(HTTPStatus.BAD_REQUEST, f"Invalid position entry for {k}")
                x = v.get("x")
                y = v.get("y")
                if not isinstance(x, (int, float)) or not isinstance(y, (int, float)) or isinstance(x, bool) or isinstance(y, bool):
                    raise _ApiError(HTTPStatus.BAD_REQUEST, f"Invalid coordinates for {k}")
                clean_pos[str(k)] = {"x": float(x), "y": float(y)}
            storage.save_positions(clean_pos)
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        if segs == ["api", "graph", "relayout"] and method == "POST":
            positions = orch.relayout_graph()
            view = derive_view(storage.get_nodes(), storage.get_chains(), storage.source_titles_map())
            self._send_json(HTTPStatus.OK, {"positions": positions, "view": view})
            return

        if len(segs) == 4 and segs[:3] == ["api", "graph", "targets"] and method == "DELETE":
            target_id = self._validate_id(segs[3], "target_id")
            storage.delete_graph_target(target_id)
            srv.broker.publish("graph_updated", {})
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        if segs == ["api", "graph", "import"] and method == "POST":
            body = self._read_json_body()
            title = body.get("title")
            text = body.get("text")
            if not isinstance(title, str) or not title.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "title is required")
            if not isinstance(text, str) or not text.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "text is required")
            raw_kind = body.get("kind")
            kind = raw_kind if raw_kind in ("notes-import", "codegraph-import") else "notes-import"
            sid = make_source_id_for_path(f"{kind}::{title.strip()}")
            job_id = orch.import_text_into_graph(sid, title.strip(), text, kind=kind)
            self._send_json(HTTPStatus.OK, {"jobId": job_id})
            return

        # ── Practice ──────────────────────────────────────────────────────────
        if segs == ["api", "practice"] and method == "GET":
            self._send_json(HTTPStatus.OK, {"practiceSets": storage.list_practice_sets()})
            return

        if segs == ["api", "practice", "generate"] and method == "POST":
            body = self._read_json_body()
            title = body.get("title")
            props = body.get("propositions")
            if not isinstance(title, str) or not title.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "title is required")
            if not isinstance(props, list) or not props or not all(isinstance(p, dict) for p in props):
                raise _ApiError(HTTPStatus.BAD_REQUEST, "propositions must be a non-empty array of objects")

            def _on_practice_done(pset: dict[str, Any] | None, err: str) -> None:
                if pset is not None:
                    srv.broker.publish("practice_updated", {"practiceSet": pset})
                else:
                    srv.broker.publish("practice_updated", {"error": err or "Practice generator failed"})

            job_id = orch.generate_practice_set(title.strip(), props, on_done=_on_practice_done)
            self._send_json(HTTPStatus.OK, {"jobId": job_id})
            return

        if len(segs) == 4 and segs[:2] == ["api", "practice"] and segs[3] == "grade" and method == "POST":
            set_id = self._validate_id(segs[2], "set_id")
            if not storage.get_practice_set(set_id):
                raise _ApiError(HTTPStatus.NOT_FOUND, "Practice set not found")
            body = self._read_json_body()
            problem_id = body.get("problemId")
            answer = body.get("answer")
            if not isinstance(problem_id, str) or not problem_id.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "problemId is required")
            if not isinstance(answer, str) or not answer.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "answer is required")

            done_ev = threading.Event()
            outcome: dict[str, Any] = {}

            def _on_grade(pset: dict[str, Any] | None, err: str) -> None:
                outcome["pset"] = pset
                outcome["error"] = err
                done_ev.set()

            orch.grade_practice_answer(set_id, problem_id.strip(), answer, on_done=_on_grade)
            if not done_ev.wait(timeout=_GRADE_TIMEOUT_SECONDS):
                raise _ApiError(HTTPStatus.GATEWAY_TIMEOUT, "Practice grading timed out")
            if outcome.get("pset") is None:
                raise _ApiError(HTTPStatus.INTERNAL_SERVER_ERROR, str(outcome.get("error") or "Grading failed"))
            srv.broker.publish("practice_updated", {"practiceSet": outcome["pset"]})
            self._send_json(HTTPStatus.OK, {"practiceSet": outcome["pset"]})
            return

        # ── CodeGraph ─────────────────────────────────────────────────────────
        if segs == ["api", "codegraph", "status"] and method == "POST":
            body = self._read_json_body()
            repo_path = body.get("repoPath")
            if not isinstance(repo_path, str) or not repo_path.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "repoPath is required")
            self._send_json(HTTPStatus.OK, codegraph_bridge.get_status(repo_path.strip()))
            return

        if segs == ["api", "codegraph", "sync"] and method == "POST":
            body = self._read_json_body()
            repo_path = body.get("repoPath")
            if not isinstance(repo_path, str) or not repo_path.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "repoPath is required")
            res = codegraph_bridge.sync_index(repo_path.strip())
            self._send_json(HTTPStatus.OK, _codegraph_res_dict(res))
            return

        if segs == ["api", "codegraph", "explore"] and method == "POST":
            body = self._read_json_body()
            repo_path = body.get("repoPath")
            query = body.get("query")
            mode = body.get("mode", "explore")
            if not isinstance(repo_path, str) or not repo_path.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "repoPath is required")
            if not isinstance(query, str) or not query.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "query is required")
            if mode == "query":
                res = codegraph_bridge.query_symbols(repo_path.strip(), query.strip())
            else:
                res = codegraph_bridge.explore(repo_path.strip(), query.strip())
            self._send_json(HTTPStatus.OK, _codegraph_res_dict(res))
            return

        # ── Settings & AGY ────────────────────────────────────────────────────
        if segs == ["api", "settings"]:
            if method == "GET":
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "settings": storage.get_resolved_settings(),
                        "renderSettings": storage.get_render_settings(),
                    },
                )
                return
            if method == "PUT":
                body = self._read_json_body()
                if "settings" in body:
                    if not isinstance(body["settings"], dict):
                        raise _ApiError(HTTPStatus.BAD_REQUEST, "settings must be an object")
                    saved_settings = storage.save_settings(body["settings"])
                else:
                    saved_settings = storage.get_resolved_settings()

                if "renderSettings" in body:
                    if not isinstance(body["renderSettings"], dict):
                        raise _ApiError(HTTPStatus.BAD_REQUEST, "renderSettings must be an object")
                    saved_render = storage.save_render_settings(body["renderSettings"])
                else:
                    saved_render = storage.get_render_settings()

                self._send_json(
                    HTTPStatus.OK,
                    {"settings": saved_settings, "renderSettings": saved_render},
                )
                return

        if segs == ["api", "agy", "refresh"] and method == "POST":
            self._send_json(HTTPStatus.OK, srv.refresh_agy_state())
            return

        # ── Jobs ──────────────────────────────────────────────────────────────
        if segs == ["api", "jobs"] and method == "GET":
            self._send_json(HTTPStatus.OK, {"jobs": orch.list_jobs()})
            return

        if len(segs) == 4 and segs[:2] == ["api", "jobs"] and segs[3] == "abort" and method == "POST":
            job_id = self._validate_id(segs[2], "job_id")
            orch.abort_job(job_id)
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        # ── Native Desktop Pickers ────────────────────────────────────────────
        if segs == ["api", "pick-folder"] and method == "POST":
            self._send_json(HTTPStatus.OK, srv.pick_folder())
            return

        if segs == ["api", "pick-file"] and method == "POST":
            self._send_json(HTTPStatus.OK, srv.pick_file())
            return


        # ── Side Conversations + Cite (v0.6.0 / v0.7.0) ───────────────────────
        if len(segs) == 4 and segs[:2] == ["api", "chats"] and segs[3] == "side" and method == "POST":
            chat_id = self._validate_id(segs[2], "chat_id")
            body = self._read_json_body()
            question = body.get("question")
            cited = str(body.get("citedText") or "")
            if not isinstance(question, str) or not question.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "question is required")
            try:
                entry = orch.run_side_turn(chat_id, question=question, cited_text=cited)
            except ValueError as exc:
                raise _ApiError(HTTPStatus.NOT_FOUND, str(exc)) from exc
            updated_chat = storage.get_chat(chat_id)
            self._send_json(HTTPStatus.OK, {"entry": entry, "chat": _enrich_chat(updated_chat) if updated_chat else None})
            return

        # ── Flashcards Core Plugin (FSRS-6, zero LLM calls on review) ─────────
        if segs == ["api", "flashcards"]:
            if method == "GET":
                cards = storage.list_flashcards()
                enriched = [
                    {**c, "isDue": is_card_due(c), "intervalPreviews": preview_intervals(c)}
                    for c in cards
                ]
                self._send_json(HTTPStatus.OK, {"cards": enriched})
                return
            if method == "POST":
                body = self._read_json_body()
                front = body.get("front")
                back = body.get("back")
                if not isinstance(front, str) or not front.strip() or not isinstance(back, str) or not back.strip():
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "front and back are required")
                card = create_flashcard(
                    front=front,
                    back=back,
                    source_node_id=str(body.get("sourceNodeId") or "").strip() or None,
                    deck=str(body.get("deck") or "General"),
                    tags=body.get("tags") if isinstance(body.get("tags"), list) else None,
                )
                storage.upsert_flashcard(card)
                srv.broker.publish("flashcards_updated", {"added": 1})
                self._send_json(
                    HTTPStatus.CREATED,
                    {"card": {**card, "isDue": True, "intervalPreviews": preview_intervals(card)}},
                )
                return

        if segs == ["api", "flashcards", "generate"] and method == "POST":
            body = self._read_json_body()
            limit = int(body.get("limit") or 12)
            added = orch.generate_flashcards_from_graph(limit=max(1, min(50, limit)))
            cards = storage.list_flashcards()
            enriched = [
                {**c, "isDue": is_card_due(c), "intervalPreviews": preview_intervals(c)}
                for c in cards
            ]
            self._send_json(HTTPStatus.OK, {"added": len(added), "cards": enriched})
            return

        if len(segs) == 4 and segs[:2] == ["api", "flashcards"] and segs[3] == "review" and method == "POST":
            card_id = self._validate_id(segs[2], "card_id")
            card = storage.get_flashcard(card_id)
            if not card:
                raise _ApiError(HTTPStatus.NOT_FOUND, "Flashcard not found")
            body = self._read_json_body()
            rating = body.get("rating")
            if not isinstance(rating, int) or rating not in (1, 2, 3, 4):
                raise _ApiError(HTTPStatus.BAD_REQUEST, "rating must be 1, 2, 3, or 4")
            prev_snapshot = {k: deepcopy(card[k]) for k in ("state", "stability", "difficulty", "elapsedDays", "scheduledDays", "reps", "lapses", "due", "lastReview") if k in card}
            updated = schedule_fsrs6(card, rating)
            updated["prevReviewSnapshot"] = prev_snapshot
            storage.upsert_flashcard(updated)
            orch.record_flashcard_review_signal(rating, card.get("sourceNodeId"))
            srv.broker.publish("flashcards_updated", {"reviewed": card_id})
            self._send_json(
                HTTPStatus.OK,
                {"card": {**updated, "isDue": is_card_due(updated), "intervalPreviews": preview_intervals(updated)}},
            )
            return

        if len(segs) == 4 and segs[:2] == ["api", "flashcards"] and segs[3] == "undo" and method == "POST":
            card_id = self._validate_id(segs[2], "card_id")
            card = storage.get_flashcard(card_id)
            if not card:
                raise _ApiError(HTTPStatus.NOT_FOUND, "Flashcard not found")
            snap = card.get("prevReviewSnapshot")
            if not isinstance(snap, dict) or not snap:
                raise _ApiError(HTTPStatus.BAD_REQUEST, "No previous review state to undo")
            restored = dict(card)
            restored.update(deepcopy(snap))
            restored.pop("prevReviewSnapshot", None)
            storage.upsert_flashcard(restored)
            srv.broker.publish("flashcards_updated", {"undone": card_id})
            self._send_json(
                HTTPStatus.OK,
                {"card": {**restored, "isDue": is_card_due(restored), "intervalPreviews": preview_intervals(restored)}},
            )
            return

        if len(segs) == 3 and segs[:2] == ["api", "flashcards"] and method == "PATCH":
            card_id = self._validate_id(segs[2], "card_id")
            card = storage.get_flashcard(card_id)
            if not card:
                raise _ApiError(HTTPStatus.NOT_FOUND, "Flashcard not found")
            body = self._read_json_body()
            updated = dict(card)
            if isinstance(body.get("front"), str) and body["front"].strip():
                updated["front"] = body["front"].strip()[:2000]
            if isinstance(body.get("back"), str) and body["back"].strip():
                updated["back"] = body["back"].strip()[:4000]
            if isinstance(body.get("sourceTitle"), str):
                updated["sourceTitle"] = body["sourceTitle"].strip()[:120]
            storage.upsert_flashcard(updated)
            srv.broker.publish("flashcards_updated", {"updated": card_id})
            self._send_json(
                HTTPStatus.OK,
                {"card": {**updated, "isDue": is_card_due(updated), "intervalPreviews": preview_intervals(updated)}},
            )
            return

        if len(segs) == 3 and segs[:2] == ["api", "flashcards"] and method == "DELETE":
            card_id = self._validate_id(segs[2], "card_id")
            if not storage.delete_flashcard(card_id):
                raise _ApiError(HTTPStatus.NOT_FOUND, "Flashcard not found")
            srv.broker.publish("flashcards_updated", {"deleted": card_id})
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        # ── Editable Per-Agent System Prompts (v0.7.0) ────────────────────────
        if segs == ["api", "prompts"]:
            if method == "GET":
                resolved_cfg = storage.get_resolved_settings()
                overrides = resolved_cfg.get("prompts") or {}
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "defaults": DEFAULT_PROMPTS,
                        "overrides": overrides,
                        "resolved": resolve_prompts(overrides),
                    },
                )
                return
            if method == "PUT":
                body = self._read_json_body()
                raw_prompts = body.get("prompts")
                if not isinstance(raw_prompts, dict):
                    raise _ApiError(HTTPStatus.BAD_REQUEST, "prompts object is required")
                clean_overrides = sanitize_prompt_overrides(raw_prompts)
                cur = storage.read_raw_settings() or {"version": 1}
                merged_overrides = dict(cur.get("prompts") or {})
                for k, v in clean_overrides.items():
                    if v is None:
                        merged_overrides.pop(k, None)
                    else:
                        merged_overrides[k] = v
                cur["prompts"] = merged_overrides
                storage.save_settings(cur)
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "defaults": DEFAULT_PROMPTS,
                        "overrides": merged_overrides,
                        "resolved": resolve_prompts(merged_overrides),
                    },
                )
                return

        if segs == ["api", "prompts", "reset"] and method == "POST":
            cur = storage.read_raw_settings() or {"version": 1}
            cur["prompts"] = {}
            storage.save_settings(cur)
            self._send_json(
                HTTPStatus.OK,
                {"defaults": DEFAULT_PROMPTS, "overrides": {}, "resolved": dict(DEFAULT_PROMPTS)},
            )
            return

        # ── PDF / Batch File Extraction & Obsidian Markdown Export ────────────
        if segs == ["api", "notes", "extract-file"] and method == "POST":
            body = self._read_json_body()
            raw_path = body.get("path")
            if not isinstance(raw_path, str) or not raw_path.strip():
                raise _ApiError(HTTPStatus.BAD_REQUEST, "path is required")
            target_path = Path(raw_path.strip())
            files = collect_extractable_files(target_path)
            if not files:
                raise _ApiError(HTTPStatus.BAD_REQUEST, "No supported .pdf/.md/.txt files found")
            extracted: list[dict[str, Any]] = []
            for fp in files:
                try:
                    info = extract_text_from_file(fp)
                    extracted.append({
                        "name": info["name"],
                        "path": info["path"],
                        "kind": info["kind"],
                        "pages": info["pages"],
                        "chars": len(info["text"]),
                    })
                    if body.get("importToGraph", True) and info["text"]:
                        orch.import_text_into_graph(source_id=make_source_id_for_path(info["path"]), title=info["name"], text=info["text"], kind="notes-import")
                except Exception as exc:
                    extracted.append({"name": fp.name, "path": str(fp), "error": str(exc)})
            self._send_json(HTTPStatus.OK, {"files": extracted, "count": len(extracted)})
            return

        if segs == ["api", "graph", "export-markdown"] and method == "GET":
            nodes = storage.get_nodes()
            chains = storage.get_chains()
            titles = storage.source_titles_map()
            bundle = export_graph_to_markdown(nodes, chains, titles)
            self._send_json(HTTPStatus.OK, bundle)
            return

        if segs == ["api", "folders"] and method == "GET":
            self._send_json(HTTPStatus.OK, {"folders": storage.list_folders()})
            return

        # ── Adaptive Learner Profile ──────────────────────────────────────────
        if segs == ["api", "learner-profile"]:
            if method == "GET":
                self._send_json(HTTPStatus.OK, {"profile": storage.get_learner_profile()})
                return
            if method == "PATCH":
                body = self._read_json_body()
                try:
                    updated_profile, updated_chat = orch.update_learner_profile(body)
                except KeyError as exc:
                    raise _ApiError(HTTPStatus.NOT_FOUND, str(exc)) from exc
                except ValueError as exc:
                    raise _ApiError(HTTPStatus.BAD_REQUEST, str(exc)) from exc
                payload: dict[str, Any] = {"profile": updated_profile}
                if updated_chat is not None:
                    payload["chat"] = _enrich_chat(updated_chat)
                self._send_json(HTTPStatus.OK, payload)
                return

        if segs == ["api", "learner-profile", "reset"] and method == "POST":
            reset_prof = storage.reset_learner_profile()
            srv.broker.publish("learner_profile_updated", {"profile": reset_prof})
            self._send_json(HTTPStatus.OK, {"profile": reset_prof})
            return

        raise _ApiError(HTTPStatus.NOT_FOUND, "Endpoint not found")


def _codegraph_res_dict(res: codegraph_bridge.CodeGraphResult) -> dict[str, Any]:
    return {
        "ok": res.ok,
        "mode": res.mode,
        "repoPath": res.repo_path,
        "query": res.query,
        "output": res.output,
        "filesReferenced": res.files_referenced,
        "error": res.error,
    }


class LearnHarnessServer:
    """Thread-safe local HTTP + SSE server wrapping AppStorage and LearningOrchestrator."""

    def __init__(
        self,
        storage: AppStorage,
        orchestrator: LearningOrchestrator,
        static_dir: Path | None = None,
        host: str = "127.0.0.1",
        port: int = 0,
    ) -> None:
        if host != "127.0.0.1":
            raise ValueError("LearnHarnessServer must bind strictly to loopback 127.0.0.1")

        self.storage = storage
        self.orchestrator = orchestrator
        self.static_dir = Path(static_dir).resolve() if static_dir is not None else None
        self.host = host

        self.broker = EventBroker()
        self._state_lock = threading.Lock()
        self._models: list[dict[str, str]] = list(agy_client.FALLBACK_AGY_MODELS)
        self._usage: list[dict[str, str]] = []
        self._agy_ready = False
        self._last_turn_args: dict[str, tuple[str | None, str | None, str | None]] = {}
        self._webview_window: Any = None
        self._probe_started = False
        self._shutdown_event = threading.Event()
        self._serve_thread: threading.Thread | None = None

        self.orchestrator.subscribe(self._on_orchestrator_event)
        self._httpd = _BoundHTTPServer((self.host, int(port)), _RequestHandler, owner=self)
        self.port: int = int(self._httpd.server_address[1])

    @property
    def base_url(self) -> str:
        return f"http://{self.host}:{self.port}"

    def is_shutting_down(self) -> bool:
        return self._shutdown_event.is_set()

    def register_webview_window(self, window: Any) -> None:
        with self._state_lock:
            self._webview_window = window

    def _on_orchestrator_event(self, event_name: str, payload: Any) -> None:
        if event_name in ("turn_started", "turn_finished", "chat_updated"):
            data = {"chatId": payload} if isinstance(payload, str) else (payload or {})
        elif event_name == "jobs_changed":
            data = {"jobs": self.orchestrator.list_jobs()}
        elif event_name == "learner_profile_updated":
            data = payload if isinstance(payload, dict) else {}
        else:
            data = {} if payload is None else payload
        self.broker.publish(event_name, data)

    def start_agy_probe(self) -> None:
        with self._state_lock:
            if self._probe_started:
                return
            self._probe_started = True
        threading.Thread(target=self.refresh_agy_state, daemon=True).start()

    def refresh_agy_state(self) -> dict[str, Any]:
        models, ok1, _ = agy_client.list_models(timeout=20)
        usage, ok2, _ = agy_client.get_usage(timeout=20)
        ok = bool(ok1 or ok2)
        with self._state_lock:
            self._models = models
            self._usage = usage
            self._agy_ready = ok
        payload = {"models": models, "usage": usage, "ok": ok}
        self.broker.publish("agy_refreshed", payload)
        return payload

    def start(self) -> None:
        """Start serving in a background daemon thread and probe AGY state."""
        if self._serve_thread is not None and self._serve_thread.is_alive():
            return
        self.start_agy_probe()
        self._serve_thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._serve_thread.start()

    def serve_forever(self) -> None:
        """Start background AGY probe and block serving requests until shutdown."""
        self.start_agy_probe()
        self._httpd.serve_forever()

    def shutdown(self) -> None:
        """Stop HTTP server, close persistent workers, and close active SSE streams."""
        self._shutdown_event.set()
        agy_client.shutdown_workers()
        self.broker.close_all()
        try:
            self._httpd.shutdown()
        except Exception:
            pass
        try:
            self._httpd.server_close()
        except Exception:
            pass

    def __enter__(self) -> LearnHarnessServer:
        self.start()
        return self

    def __exit__(self, *_args: Any) -> None:
        self.shutdown()

    def health_payload(self) -> dict[str, Any]:
        return {
            "ok": True,
            "agyBinary": agy_client.find_agy_binary(),
            "codegraphBinary": codegraph_bridge.find_codegraph_binary(),
            "webDistReady": bool(self.static_dir and (self.static_dir / "index.html").is_file()),
        }

    def graph_payload(self, folder_filter: str = "") -> dict[str, Any]:
        nodes = self.storage.get_nodes()
        chains = self.storage.get_chains()
        titles = self.storage.source_titles_map()
        if folder_filter:
            matching_chat_ids = {
                str(c.get("id"))
                for c in self.storage.list_chats()
                if str(c.get("folder") or "").strip().lower() == folder_filter.lower()
            }
            nodes = [
                n for n in nodes
                if any(
                    isinstance(p, dict) and str(p.get("chatId") or "") in matching_chat_ids
                    for p in (n.get("provenance") or [])
                )
            ]
            kept_ids = {str(n.get("id")) for n in nodes}
            chains = [
                ch for ch in chains
                if str(ch.get("conclusion") or "") in kept_ids
                and all(str(pr) in kept_ids for pr in (ch.get("premises") or []))
            ]
        view = derive_view(nodes, chains, titles)
        return {
            "view": view,
            "positions": self.storage.get_positions(),
            "renderSettings": self.storage.get_render_settings(),
            "sourceTitles": titles,
        }

    def bootstrap_payload(self) -> dict[str, Any]:
        chats = self.storage.list_chats()
        graph = self.graph_payload()
        with self._state_lock:
            models = list(self._models)
            usage = list(self._usage)
            agy_ready = self._agy_ready
        running_ids = [str(c["id"]) for c in chats if self.orchestrator.is_turn_running(str(c["id"]))]
        return {
            "chats": [_enrich_chat(c) for c in chats],
            "practiceSets": self.storage.list_practice_sets(),
            "graph": graph,
            "settings": self.storage.get_resolved_settings(),
            "renderSettings": graph["renderSettings"],
            "models": models,
            "usage": usage,
            "jobs": self.orchestrator.list_jobs(),
            "agyReady": agy_ready,
            "runningChatIds": running_ids,
            "folders": self.storage.list_folders(),
            "flashcards": [
                {**c, "isDue": is_card_due(c), "intervalPreviews": preview_intervals(c)}
                for c in self.storage.list_flashcards()
            ],
            "prompts": {
                "defaults": DEFAULT_PROMPTS,
                "overrides": self.storage.get_resolved_settings().get("prompts") or {},
                "resolved": resolve_prompts(self.storage.get_resolved_settings().get("prompts")),
            },
            "learnerProfile": self.storage.get_learner_profile(),
        }

    def clear_turn_history(self, chat_id: str) -> None:
        with self._state_lock:
            self._last_turn_args.pop(chat_id, None)

    def start_chat_turn(
        self,
        chat_id: str,
        user_text: str | None = None,
        codegraph_context: str | None = None,
        turn_input: str | None = None,
    ) -> None:
        with self._state_lock:
            self._last_turn_args[chat_id] = (user_text, turn_input, codegraph_context)

        def _on_delta(chunk: str) -> None:
            self.broker.publish("stream_delta", {"chatId": chat_id, "delta": chunk})

        def _on_done(ok: bool, err: str) -> None:
            if not ok and err and err != "Aborted.":
                self.broker.publish("turn_error", {"chatId": chat_id, "error": err})

        self.orchestrator.run_chat_turn(
            chat_id,
            user_text=user_text,
            codegraph_context=codegraph_context,
            turn_input=turn_input,
            on_delta=_on_delta,
            on_done=_on_done,
        )

    def retry_chat_turn(self, chat: dict[str, Any]) -> None:
        chat_id = str(chat["id"])
        with self._state_lock:
            user_text, turn_input, cg_ctx = self._last_turn_args.get(chat_id, (None, None, None))
        effective_input = turn_input or user_text
        if not effective_input:
            for msg in reversed(chat.get("messages", [])):
                if msg.get("role") == "user":
                    texts = [str(p.get("text", "")).strip() for p in msg.get("parts", []) if p.get("type") == "text"]
                    joined = "\n".join(t for t in texts if t)
                    if joined:
                        effective_input = joined
                        break
        if not effective_input:
            effective_input = "Continue and respond to the latest session state."
        self.start_chat_turn(
            chat_id,
            user_text=None,
            turn_input=effective_input,
            codegraph_context=cg_ctx,
        )

    def pick_folder(self) -> dict[str, Any]:
        with self._state_lock:
            win = self._webview_window
        if win is None:
            return {"unsupported": True}
        try:
            import webview

            dialog_type = getattr(getattr(webview, "FileDialog", None), "FOLDER", getattr(webview, "FOLDER_DIALOG", 20))
            res = win.create_file_dialog(dialog_type)
            if res and len(res) > 0:
                return {"path": str(res[0])}
            return {"path": None, "cancelled": True}
        except Exception as exc:
            return {"error": str(exc)}

    def pick_file(self) -> dict[str, Any]:
        with self._state_lock:
            win = self._webview_window
        if win is None:
            return {"unsupported": True}
        try:
            import webview

            dialog_type = getattr(getattr(webview, "FileDialog", None), "OPEN", getattr(webview, "OPEN_DIALOG", 10))
            res = win.create_file_dialog(
                dialog_type,
                file_types=("Markdown / Text (*.md;*.txt;*.org)", "All files (*.*)"),
            )
            if not res or len(res) == 0:
                return {"path": None, "cancelled": True}
            chosen = Path(str(res[0]))
            payload: dict[str, Any] = {"path": str(chosen), "name": chosen.name}
            if chosen.is_file() and chosen.stat().st_size <= 2 * 1024 * 1024:
                payload["text"] = chosen.read_text(encoding="utf-8", errors="replace")
            return payload
        except Exception as exc:
            return {"error": str(exc)}
