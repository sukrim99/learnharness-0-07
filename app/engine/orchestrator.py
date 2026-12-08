"""Session turn execution, CodeGraph auto-exploration loop, extraction pipeline, and practice pipeline."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import json
import os
import threading
import time
from typing import Any, Callable

from core.graph import (
    compute_message_fingerprint,
    derive_view,
    merge_findings,
    uncovered_teacher_batches,
)
from core.layout import settle_layout
from core.phases import phase_at3
from core.plan_tree import PlanTreeError, create_tree
from core.flashcards import build_cards_from_nodes
from core.learner_profile import (
    apply_abort_signal,
    apply_flashcard_review_signal,
    apply_learner_signal_tool,
    apply_micro_feedback,
    apply_practice_grade_signal,
    apply_quick_preset,
    apply_quiz_verdict_signal,
    apply_text_signal,
    format_tone_badge_label,
    patch_profile,
    render_adaptation_brief,
    sanitize_session_state,
)
from core.prompts import resolve_prompts
from core.question_core import quiz_input_problems
from engine import agy_client, codegraph_bridge
from store.fs_store import AppStorage


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _now_hhmm() -> str:
    return datetime.now().strftime("%H:%M")


def _new_id(prefix: str) -> str:
    return f"{prefix}_{os.urandom(5).hex()}"


PROBER_INSTRUCTIONS = """You are the Prober in LearnHarness.
Your job is two measurements before teaching begins:
1. Clarify the learner's concrete goal (`ask_user_question`).
2. Locate what they already know vs where gaps sit (`quiz` — one question at a time, no `nodeId` field yet).
When the goal is clear and key strands are bracketed, call `probe_done`.

To invoke a tool, emit a fenced block with language `lh-tool` containing valid JSON:
```lh-tool
{"tool":"ask_user_question","question":"...","options":[{"label":"...","value":"...","description":"..."}]}
```
or
```lh-tool
{"tool":"quiz","question":"...","options":[{"label":"...","value":"..."}],"correctAnswer":"...","explanation":"..."}
```
or to finish probing:
```lh-tool
{"tool":"probe_done","goal":"...","strands":[{"name":"...","floor":"...","ceiling":"..."}]}
```
If a codebase repository is attached and you need to inspect its symbols or call paths, emit:
```lh-tool
{"tool":"codegraph_explore","query":"symbol or question"}
```
Emit at most ONE interactive question (`ask_user_question` or `quiz`) per turn."""


TEACHER_INSTRUCTIONS = """You are the Teacher in LearnHarness.
Methodology:
- Principle I: Establish unconditional, caveat-free core truths first before building derived steps.
- Principle II: Motivate every step ("how could the learner have discovered this?").
- Author a clear DAG lesson roadmap via `plan_init` if none exists yet, then teach step-by-step and verify understanding using `quiz` calls tagged with `nodeId`.

Tool call syntax — emit valid JSON inside ```lh-tool fences:
1. Initialize/update DAG plan tree:
```lh-tool
{"tool":"plan_init","nodes":[{"id":"slug-1","title":"Short title"}],"edges":[{"from":"slug-1","to":"slug-2"}]}
```
2. Pose a node-tagged check question (at most 1 per turn):
```lh-tool
{"tool":"quiz","nodeId":"slug-1","kind":"PREDICTION","question":"...","options":[{"label":"...","value":"..."}],"correctAnswer":"...","explanation":"..."}
```
3. Explore attached codebase via CodeGraph (when a repo path is provided):
```lh-tool
{"tool":"codegraph_explore","query":"function or concept"}
```
Write crisp, well-structured explanations with `$...$` inline math and `$$...$$` display math where helpful."""


EXTRACTOR_SYSTEM = """Extract objective, true propositions and reasoning chains from the provided teaching/notes source.
Output ONLY a single JSON object (no markdown prose outside JSON):
{
  "propositions": [
    {"id": "p1", "name": "Short headword", "statement": "Full objective proposition.", "aliases": ["optional phrasing"]}
  ],
  "chains": [
    {"premises": ["p1"], "conclusion": "p2"}
  ]
}
Rules:
- Every proposition is an objective world-facing claim (no learner state or "the teacher said").
- Every premise/conclusion id must match a proposition id in `propositions` or an existing `n_...` node id from THE GRAPH SO FAR.
- Keep `name` concise (2-5 words)."""


AUDITOR_SYSTEM = """Compare the newly extracted propositions against the existing knowledge graph nodes.
Output ONLY a single JSON object:
{"links": [{"localId": "p1", "linkTo": "n_existing_id"}]}
Merge paraphrases/equivalences conservatively; omit propositions that should become new nodes."""


@dataclass
class JobRecord:
    id: str
    kind: str  # "extraction" | "notes-import" | "codegraph-import" | "practice"
    title: str
    status: str = "running"  # "queued" | "running" | "done" | "error" | "aborted"
    detail: str = ""
    started_at: float = field(default_factory=time.time)
    cancel_event: threading.Event = field(default_factory=threading.Event)


class LearningOrchestrator:
    """Coordinates live sessions, CodeGraph tool hops, background extraction, and practice sets."""

    def __init__(self, storage: AppStorage) -> None:
        self.storage = storage
        self._jobs_lock = threading.Lock()
        self._jobs: dict[str, JobRecord] = {}
        self._active_turns: dict[str, threading.Event] = {}
        self._on_change_callbacks: list[Callable[[str, Any], None]] = []

    def subscribe(self, cb: Callable[[str, Any], None]) -> None:
        self._on_change_callbacks.append(cb)

    def _emit(self, event_name: str, payload: Any = None) -> None:
        for cb in list(self._on_change_callbacks):
            try:
                cb(event_name, payload)
            except Exception:
                pass

    def list_jobs(self) -> list[dict[str, Any]]:
        with self._jobs_lock:
            now = time.time()
            out = []
            for j in self._jobs.values():
                out.append({
                    "id": j.id,
                    "kind": j.kind,
                    "title": j.title,
                    "status": j.status,
                    "detail": j.detail,
                    "elapsed": int(max(0, now - j.started_at)),
                })
            return out

    def abort_job(self, job_id: str) -> None:
        with self._jobs_lock:
            job = self._jobs.get(job_id)
            if job and job.status in ("queued", "running"):
                job.cancel_event.set()
                job.status = "aborted"
                job.detail = "Aborted"
        self._emit("jobs_changed", None)

    def is_turn_running(self, chat_id: str) -> bool:
        return chat_id in self._active_turns

    def abort_turn(self, chat_id: str) -> None:
        ev = self._active_turns.get(chat_id)
        if ev:
            ev.set()

    # ─── Adaptive Learner Profile Signals ─────────────────────────────────────

    def record_quiz_verdict_signal(
        self,
        chat_id: str,
        verdict: dict[str, Any],
        tool_call_id: str = "",
    ) -> dict[str, Any]:
        """Update global and per-session learner profile from a quiz answer verdict."""
        chat = self.storage.get_chat(chat_id)
        profile = self.storage.get_learner_profile()
        if not chat:
            updated_profile, _ = apply_quiz_verdict_signal(profile, {}, verdict)
            saved_profile = self.storage.save_learner_profile(updated_profile)
            self._emit("learner_profile_updated", {"profile": saved_profile})
            return saved_profile

        session_state = sanitize_session_state(chat.get("learnerState"))
        question = ""
        node_id = ""
        if tool_call_id:
            for msg in chat.get("messages", []):
                for part in msg.get("parts", []):
                    if part.get("toolCallId") == tool_call_id:
                        inp = part.get("input") or {}
                        if isinstance(inp, dict):
                            question = str(inp.get("question") or "")
                            node_id = str(inp.get("nodeId") or "")
                        break

        updated_profile, updated_state = apply_quiz_verdict_signal(
            profile, session_state, verdict, question=question, node_id=node_id
        )
        cfg = self.storage.get_resolved_settings()
        tone_style = str((cfg.get("general") or {}).get("toneStyle") or "auto")
        updated_state["detectedLabel"] = format_tone_badge_label(
            updated_profile, updated_state, tone_style=tone_style
        )
        chat["learnerState"] = updated_state
        chat["updatedAt"] = _now_iso()
        self.storage.save_chat(chat)
        saved_profile = self.storage.save_learner_profile(updated_profile)
        self._emit("learner_profile_updated", {"profile": saved_profile, "chatId": chat_id})
        return saved_profile

    def record_flashcard_review_signal(
        self,
        rating: int,
        source_node_id: str | None = None,
    ) -> dict[str, Any]:
        """Update global learner profile from a flashcard FSRS-6 review rating."""
        profile = self.storage.get_learner_profile()
        updated = apply_flashcard_review_signal(profile, rating, source_node_id=source_node_id)
        saved = self.storage.save_learner_profile(updated)
        self._emit("learner_profile_updated", {"profile": saved})
        return saved

    def update_learner_profile(
        self,
        patch: dict[str, Any],
    ) -> tuple[dict[str, Any], dict[str, Any] | None]:
        """Apply user-initiated profile edits, quick presets, or micro-feedback."""
        data = patch if isinstance(patch, dict) else {}
        raw_chat_id = data.get("chatId")
        chat_id = raw_chat_id.strip() if isinstance(raw_chat_id, str) and raw_chat_id.strip() else None
        chat = self.storage.get_chat(chat_id) if chat_id else None
        if chat_id and chat is None:
            raise KeyError("Session not found")

        profile = self.storage.get_learner_profile()
        session_state = sanitize_session_state(chat.get("learnerState")) if chat is not None else None

        profile = patch_profile(profile, data)

        preset = data.get("preset")
        if isinstance(preset, str) and preset.strip():
            profile, session_state = apply_quick_preset(profile, session_state, preset.strip())

        micro_fb = data.get("microFeedback")
        if isinstance(micro_fb, str) and micro_fb.strip():
            if session_state is None:
                session_state = sanitize_session_state(None)
            profile, session_state = apply_micro_feedback(profile, session_state, micro_fb.strip())

        cfg = self.storage.get_resolved_settings()
        tone_style = str((cfg.get("general") or {}).get("toneStyle") or "auto")
        saved_profile = self.storage.save_learner_profile(profile)

        if chat is not None and session_state is not None:
            session_state["detectedLabel"] = format_tone_badge_label(
                saved_profile, session_state, tone_style=tone_style
            )
            chat["learnerState"] = session_state
            chat["updatedAt"] = _now_iso()
            self.storage.save_chat(chat)
            self._emit("chat_updated", chat_id)

        self._emit(
            "learner_profile_updated",
            {"profile": saved_profile, **({"chatId": chat_id} if chat is not None else {})},
        )
        return saved_profile, chat

    def _resolve_slot(self, slot: str) -> tuple[str, str]:
        cfg = self.storage.get_resolved_settings()
        slot_cfg = cfg.get("models", {}).get(slot, {})
        model_id = (slot_cfg.get("model") or {}).get("id") or "gemini-4-neon-high"
        effort = slot_cfg.get("thinkingLevel") or "medium"
        if effort == "off":
            effort = "minimal"
        return str(model_id), str(effort)

    def _runtime_cwd(self, cfg: dict[str, Any] | None = None) -> str:
        resolved = cfg if cfg is not None else self.storage.get_resolved_settings()
        learning_tools = (resolved.get("agent") or {}).get("learningTools") or {}
        return agy_client.isolated_empty_cwd(learning_tools=learning_tools)

    @staticmethod
    def _count_consecutive_dont_know(messages: list[dict[str, Any]]) -> int:
        streak = 0
        for msg in reversed(messages):
            for part in reversed(msg.get("parts", [])):
                if part.get("type") == "tool-quiz" and part.get("state") == "output-available":
                    out = part.get("output") or {}
                    if out.get("verdict") == "dont_know":
                        streak += 1
                    else:
                        return streak
        return streak

    @staticmethod
    def _record_usage(chat: dict[str, Any], raw_usage: dict[str, Any], *, is_background: bool = False) -> None:
        usage = chat.setdefault("usage", {"inputTokens": 0, "outputTokens": 0})
        inp = int(raw_usage.get("input_tokens", 0) or 0)
        out = int(raw_usage.get("output_tokens", 0) or 0)
        cache_read = int(raw_usage.get("cache_read_tokens", 0) or 0)
        thinking = int(raw_usage.get("thinking_tokens", 0) or 0)
        if is_background:
            usage["backgroundTokens"] = int(usage.get("backgroundTokens", 0)) + inp + out
        else:
            usage["inputTokens"] = int(usage.get("inputTokens", 0)) + inp
            usage["outputTokens"] = int(usage.get("outputTokens", 0)) + out
            if inp > 0:
                usage["contextTokens"] = inp
            if cache_read > 0:
                usage["cacheReadTokens"] = int(usage.get("cacheReadTokens", 0)) + cache_read
            if thinking > 0:
                usage["thinkingTokens"] = int(usage.get("thinkingTokens", 0)) + thinking

    @staticmethod
    def _find_similar_nodes(propositions: list[dict[str, Any]], existing_nodes: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Pre-filter existing graph nodes in Python so Stage 2 Auditor LLM call is skipped when no plausible duplicates exist."""
        def _tokens(text: str) -> set[str]:
            return {w for w in "".join(ch if ch.isalnum() else " " for ch in text.lower()).split() if len(w) >= 3}

        prop_tokens = [_tokens(f"{p.get('name', '')} {p.get('statement', '')}") for p in propositions]
        candidates: list[dict[str, Any]] = []
        for node in existing_nodes:
            ntoks = _tokens(f"{node.get('name', '')} {node.get('statement', '')}")
            if not ntoks:
                continue
            for ptoks in prop_tokens:
                if not ptoks:
                    continue
                overlap = len(ntoks & ptoks)
                if overlap >= 2 or (overlap >= 1 and overlap / min(len(ntoks), len(ptoks)) >= 0.5):
                    candidates.append({"id": node["id"], "name": node["name"]})
                    break
        return candidates[:40]

    def _prune_jobs(self, max_finished: int = 25) -> None:
        """Keep all active jobs plus at most `max_finished` newest completed/errored jobs."""
        with self._jobs_lock:
            active = {jid: j for jid, j in self._jobs.items() if j.status in ("queued", "running")}
            finished = sorted(
                ((jid, j) for jid, j in self._jobs.items() if j.status not in ("queued", "running")),
                key=lambda item: item[1].started_at,
                reverse=True,
            )[:max_finished]
            self._jobs = {**active, **dict(finished)}

    @staticmethod
    def _chunk_text_for_extraction(text: str, chunk_tokens: int) -> list[str]:
        """Split text along paragraph boundaries up to ~`chunk_tokens * 4` chars per chunk."""
        max_chars = min(16_000, max(2_000, int(chunk_tokens) * 4))
        cleaned = text.strip()
        if not cleaned:
            return []
        if len(cleaned) <= max_chars:
            return [cleaned]

        chunks: list[str] = []
        current_parts: list[str] = []
        current_len = 0

        for para in cleaned.split("\n\n"):
            p = para.strip()
            if not p:
                continue
            if len(p) > max_chars:
                if current_parts:
                    chunks.append("\n\n".join(current_parts))
                    current_parts = []
                    current_len = 0
                for start in range(0, len(p), max_chars):
                    chunks.append(p[start : start + max_chars])
                continue
            add_len = len(p) + (2 if current_parts else 0)
            if current_parts and current_len + add_len > max_chars:
                chunks.append("\n\n".join(current_parts))
                current_parts = [p]
                current_len = len(p)
            else:
                current_parts.append(p)
                current_len += add_len

        if current_parts:
            chunks.append("\n\n".join(current_parts))
        return chunks

    @staticmethod
    def _is_stale_conversation_error(error_text: str) -> bool:
        low = error_text.lower()
        return any(tok in low for tok in ("conversation", "session", "not found", "unknown", "expired"))

    @staticmethod
    def _build_full_prompt(
        sys_prompt: str,
        chat: dict[str, Any],
        phase: str,
        plan_json: str,
        repo_path: str,
        extra_cg: str,
        transcript: str,
        turn_input: str | None = None,
    ) -> str:
        prompt_sections = [
            sys_prompt,
            f"SESSION TITLE: {chat.get('title', '')}",
            f"CURRENT PHASE: {phase}",
            f"CURRENT PLAN TREE: {plan_json}",
        ]
        if repo_path:
            prompt_sections.append(f"ATTACHED CODEBASE REPO: {repo_path}")
        if extra_cg:
            prompt_sections.append(f"CODEGRAPH EXPLORATION RESULT:\n{extra_cg[:4500]}")
        prompt_sections.append(f"TRANSCRIPT SO FAR:\n{transcript}")
        if turn_input and turn_input.strip():
            prompt_sections.append(f"LATEST LEARNER INPUT:\n{turn_input.strip()}")
        prompt_sections.append("Respond to the learner now.")
        return "\n\n".join(prompt_sections)

    @staticmethod
    def _build_delta_prompt(
        phase: str,
        latest_input: str,
        plan_json: str | None,
        repo_path: str,
        extra_cg: str,
        phase_sys_prompt: str | None = None,
        tone_brief: str | None = None,
    ) -> str:
        sections = [f"[Phase: {phase}]"]
        if phase_sys_prompt:
            sections.append(f"ROLE TRANSITION INSTRUCTIONS:\n{phase_sys_prompt}")
        if tone_brief:
            sections.append(tone_brief)
        if plan_json is not None:
            sections.append(f"UPDATED PLAN TREE: {plan_json}")
        if repo_path and extra_cg:
            sections.append(f"ATTACHED CODEBASE REPO: {repo_path}")
        if extra_cg:
            sections.append(f"CODEGRAPH EXPLORATION RESULT:\n{extra_cg[:4500]}")
        if latest_input.strip():
            sections.append(f"Learner:\n{latest_input.strip()}")
        sections.append("Respond to the learner now (keep using ```lh-tool fences when invoking tools).")
        return "\n\n".join(sections)
    @staticmethod
    def _render_transcript_for_prompt(chat: dict[str, Any], max_chars: int = 9000) -> str:
        lines: list[str] = []
        for msg in chat.get("messages", [])[-16:]:
            role = "Learner" if msg.get("role") == "user" else "Teacher"
            parts_txt: list[str] = []
            for part in msg.get("parts", []):
                ptype = part.get("type")
                if ptype == "text" and part.get("text"):
                    parts_txt.append(str(part["text"]))
                elif ptype == "tool-codegraph":
                    inp = part.get("input") or {}
                    out = part.get("output") or {}
                    parts_txt.append(
                        f"[CodeGraph explore `{inp.get('query', '')}`]\n{str(out.get('output', ''))[:1500]}"
                    )
                elif ptype in ("tool-quiz", "tool-ask_user_question"):
                    inp = part.get("input") or {}
                    q = inp.get("question", "")
                    if part.get("state") == "output-available":
                        out = part.get("output") or {}
                        parts_txt.append(
                            f"[{ptype} `{q}` -> verdict={out.get('verdict', out.get('selected'))}, "
                            f"confidence={out.get('confidence', '')}%, thinking={out.get('thinking', '')}]"
                        )
                    else:
                        parts_txt.append(f"[{ptype} pending: {q}]")
            if parts_txt:
                lines.append(f"{role}: " + "\n".join(parts_txt))
        joined = "\n\n".join(lines)
        if len(joined) > max_chars:
            joined = "...[earlier turns omitted]\n\n" + joined[-max_chars:]
        return joined

    def run_chat_turn(
        self,
        chat_id: str,
        user_text: str | None = None,
        codegraph_context: str | None = None,
        on_delta: Callable[[str], None] | None = None,
        on_done: Callable[[bool, str], None] | None = None,
        turn_input: str | None = None,
    ) -> None:
        """Start a streaming session turn asynchronously in a daemon thread."""
        if chat_id in self._active_turns:
            if on_done:
                on_done(False, "A turn is already running in this session.")
            return

        cancel_ev = threading.Event()
        self._active_turns[chat_id] = cancel_ev
        self._emit("turn_started", chat_id)

        def _worker() -> None:
            try:
                chat = self.storage.get_chat(chat_id)
                if not chat:
                    if on_done:
                        on_done(False, "Session not found.")
                    return

                profile = self.storage.get_learner_profile()
                session_state = sanitize_session_state(chat.get("learnerState"))
                if not chat.get("learnerProfileCounted"):
                    chat["learnerProfileCounted"] = True
                    profile["sessionsObserved"] = int(profile.get("sessionsObserved", 0)) + 1

                clean_user_text = user_text.strip() if user_text is not None else ""
                if clean_user_text:
                    profile, session_state = apply_text_signal(profile, session_state, clean_user_text)
                    chat["learnerState"] = session_state
                    user_msg = {
                        "id": _new_id("m"),
                        "role": "user",
                        "createdAt": _now_hhmm(),
                        "parts": [{"type": "text", "text": clean_user_text}],
                    }
                    chat.setdefault("messages", []).append(user_msg)
                    chat["updatedAt"] = _now_iso()
                    self.storage.save_chat(chat)
                    self._emit("chat_updated", chat_id)

                cfg = self.storage.get_resolved_settings()
                sess_cfg = chat.get("settings") or {}
                strong_m, strong_e = self._resolve_slot("strong")
                cheap_m, cheap_e = self._resolve_slot("cheap")
                explicit_model = (sess_cfg.get("model") or {}).get("id")
                explicit_effort = sess_cfg.get("thinkingLevel")

                cg_cfg = (cfg.get("agent") or {}).get("codegraph") or {}
                cg_enabled = bool(cg_cfg.get("enabled", True))
                tone_style = str((cfg.get("general") or {}).get("toneStyle") or "auto")

                repo_path = ""
                if cg_enabled:
                    repo_path = str(chat.get("repoPath") or "").strip()
                    if not repo_path:
                        repo_path = str(cg_cfg.get("defaultRepo") or "").strip()
                runtime_cwd = self._runtime_cwd(cfg)

                # T6: Auto-compaction when contextTokens exceeds compaction.thresholdTokens
                compaction_threshold = int((cfg.get("compaction") or {}).get("thresholdTokens", 150_000))
                current_ctx = int((chat.get("usage") or {}).get("contextTokens", 0))
                conv_id = chat.get("agyConversationId")
                force_full_prompt = False
                if conv_id and current_ctx >= compaction_threshold:
                    self._emit("turn_status", {"chatId": chat_id, "stage": "compacting"})
                    conv_id = None
                    chat["agyConversationId"] = None
                    chat["compactionCount"] = int(chat.get("compactionCount", 0)) + 1
                    force_full_prompt = True
                    agy_client.evict_worker(f"chat:{chat_id}")

                assistant_parts: list[dict[str, Any]] = []
                extra_cg = (codegraph_context or "") if cg_enabled else ""
                latest_delta_input = (turn_input or clean_user_text).strip()
                probe_handoff_triggered = False

                for hop in range(3):
                    if cancel_ev.is_set():
                        break
                    # Reflect in-flight probe_done immediately when auto-handing off
                    virtual_messages = chat.get("messages", []) + (
                        [{"role": "assistant", "parts": assistant_parts}] if assistant_parts else []
                    )
                    phase = phase_at3(virtual_messages)
                    eff_prompts = resolve_prompts(cfg.get("prompts"))
                    sys_prompt = eff_prompts["prober"] if phase == "probe" else eff_prompts["teacher"]

                    # T3: Phase-based model/effort routing when session has no explicit override
                    if phase == "probe":
                        model_id = explicit_model or cheap_m
                        effort = explicit_effort or cheap_e
                    else:
                        model_id = explicit_model or strong_m
                        effort = explicit_effort or strong_e
                    if effort == "off":
                        effort = "minimal"

                    # UX6: Emit stage status
                    stage_name = "probing" if phase == "probe" else ("planning" if phase == "plan" else "teaching")
                    self._emit("turn_status", {"chatId": chat_id, "stage": stage_name})

                    # UX3: Guardrail hint if learner hit 2+ consecutive dont_know
                    if phase == "probe" and self._count_consecutive_dont_know(virtual_messages) >= 2:
                        sys_prompt = (
                            sys_prompt
                            + "\nIMPORTANT: The learner already selected 'I don't know' 2+ times. "
                            "Stop probing immediately and emit `probe_done` anchored at beginner foundations."
                        )

                    plan_tree = chat.get("planTree") or {"nodes": [], "edges": [], "version": 0}
                    plan_ver = int(plan_tree.get("version", 0))
                    plan_json = json.dumps(plan_tree, ensure_ascii=False)
                    last_phase = chat.get("agyLastPhase")
                    last_plan_ver = int(chat.get("agyLastPlanVersion", -1))

                    brief_text, brief_fp = render_adaptation_brief(
                        profile,
                        session_state,
                        tone_style=tone_style,
                        messages=virtual_messages,
                    )

                    # T4 + AT6: Use delta prompt whenever conv_id is active; inject brief only on transition/change
                    can_use_delta = bool(conv_id) and not force_full_prompt and (bool(latest_delta_input) or hop > 0)
                    if can_use_delta:
                        phase_changed = last_phase != phase
                        brief_changed = brief_fp != session_state.get("lastBriefFingerprint")
                        full_prompt = self._build_delta_prompt(
                            phase=phase,
                            latest_input=latest_delta_input,
                            plan_json=plan_json if (plan_ver != last_plan_ver or phase_changed) else None,
                            repo_path=repo_path,
                            extra_cg=extra_cg,
                            phase_sys_prompt=sys_prompt if phase_changed else None,
                            tone_brief=brief_text if (phase_changed or brief_changed) else None,
                        )
                    else:
                        transcript = self._render_transcript_for_prompt(chat)
                        full_prompt = self._build_full_prompt(
                            sys_prompt=f"{sys_prompt}\n\n{brief_text}",
                            chat=chat,
                            phase=phase,
                            plan_json=plan_json,
                            repo_path=repo_path,
                            extra_cg=extra_cg,
                            transcript=transcript,
                            turn_input=turn_input if (turn_input and not clean_user_text) else None,
                        )
                    session_state["lastBriefFingerprint"] = brief_fp
                    session_state["detectedLabel"] = format_tone_badge_label(
                        profile, session_state, tone_style=tone_style
                    )

                    agent_name = "lh-app-prober" if phase == "probe" else "lh-app-teacher"
                    res = agy_client.run_prompt_stream(
                        prompt=full_prompt,
                        model=model_id,
                        effort=effort,
                        conversation_id=conv_id,
                        cwd=runtime_cwd,
                        on_delta=on_delta,
                        cancel_event=cancel_ev,
                        agent=agent_name,
                        worker_key=f"chat:{chat_id}",
                    )

                    # One-time fallback if a persisted conversation ID became stale/unknown
                    if not res.ok and not res.aborted and conv_id and self._is_stale_conversation_error(res.error):
                        agy_client.evict_worker(f"chat:{chat_id}")
                        conv_id = None
                        chat["agyConversationId"] = None
                        force_full_prompt = True
                        transcript = self._render_transcript_for_prompt(chat)
                        retry_prompt = self._build_full_prompt(
                            sys_prompt=f"{sys_prompt}\n\n{brief_text}",
                            chat=chat,
                            phase=phase,
                            plan_json=plan_json,
                            repo_path=repo_path,
                            extra_cg=extra_cg,
                            transcript=transcript,
                            turn_input=turn_input if (turn_input and not clean_user_text) else None,
                        )
                        res = agy_client.run_prompt_stream(
                            prompt=retry_prompt,
                            model=model_id,
                            effort=effort,
                            conversation_id=None,
                            cwd=runtime_cwd,
                            on_delta=on_delta,
                            cancel_event=cancel_ev,
                            agent=agent_name,
                            worker_key=f"chat:{chat_id}",
                        )

                    if res.conversation_id:
                        conv_id = res.conversation_id
                        chat["agyConversationId"] = conv_id

                    self._record_usage(chat, res.usage, is_background=False)

                    if not res.ok:
                        if res.aborted:
                            profile, session_state = apply_abort_signal(profile, session_state)
                            session_state["detectedLabel"] = format_tone_badge_label(
                                profile, session_state, tone_style=tone_style
                            )
                            chat["learnerState"] = session_state
                            saved_prof = self.storage.save_learner_profile(profile)
                            self.storage.save_chat(chat)
                            self._emit("learner_profile_updated", {"profile": saved_prof, "chatId": chat_id})
                            if on_done:
                                on_done(False, "Aborted.")
                        else:
                            chat["learnerState"] = session_state
                            saved_prof = self.storage.save_learner_profile(profile)
                            self.storage.save_chat(chat)
                            self._emit("learner_profile_updated", {"profile": saved_prof, "chatId": chat_id})
                            if on_done:
                                on_done(False, res.error or "Engine failed.")
                        return

                    chat["agyLastPhase"] = phase
                    chat["agyLastPlanVersion"] = plan_ver

                    clean_prose, tool_calls = agy_client.parse_tool_blocks(res.response)
                    if clean_prose:
                        assistant_parts.append({"type": "text", "text": clean_prose})

                    need_hop = False
                    cg_snippets: list[str] = []
                    for tc in tool_calls:
                        tname = tc.get("tool")
                        if tname == "codegraph_explore" and cg_enabled and repo_path and hop < 2:
                            self._emit("turn_status", {"chatId": chat_id, "stage": "codegraph"})
                            q = str(tc.get("query", "")).strip() or chat.get("title", "")
                            cg_res = codegraph_bridge.explore(repo_path, q)
                            snippet = codegraph_bridge.extract_code_context_snippet(cg_res)
                            assistant_parts.append({
                                "type": "tool-codegraph",
                                "toolCallId": _new_id("cg"),
                                "state": "output-available",
                                "input": {"query": q, "repoPath": repo_path},
                                "output": {
                                    "mode": cg_res.mode,
                                    "output": snippet,
                                    "files": cg_res.files_referenced,
                                },
                            })
                            cg_snippets.append(f"[Query: {q}]\n{snippet}")
                            latest_delta_input = f"CodeGraph exploration for `{q}` completed."
                            need_hop = True
                        elif tname == "plan_init":
                            try:
                                tree = create_tree(
                                    tc.get("nodes", []),
                                    tc.get("edges", []),
                                    version=int((chat.get("planTree") or {}).get("version", 0)) + 1,
                                )
                                chat["planTree"] = tree
                                assistant_parts.append({
                                    "type": "tool-plan_init",
                                    "toolCallId": _new_id("plan"),
                                    "state": "output-available",
                                    "input": tc,
                                    "output": {"ok": True, "nodeCount": len(tree["nodes"])},
                                })
                            except PlanTreeError as exc:
                                assistant_parts.append({
                                    "type": "tool-plan_init",
                                    "toolCallId": _new_id("plan"),
                                    "state": "output-available",
                                    "input": tc,
                                    "output": {"ok": False, "error": str(exc)},
                                })
                        elif tname == "probe_done":
                            assistant_parts.append({
                                "type": "tool-probe_done",
                                "toolCallId": _new_id("probe"),
                                "state": "output-available",
                                "input": tc,
                                "output": {"ok": True},
                            })
                            # UX1: Auto-handoff immediately to Teacher so plan_init + step 1 runs without dead-end
                            if not probe_handoff_triggered and hop < 2:
                                probe_handoff_triggered = True
                                latest_delta_input = (
                                    "Probing just concluded (`probe_done`). Immediately author the DAG lesson roadmap via `plan_init` "
                                    "and begin teaching the first foundational node."
                                )
                                need_hop = True
                        elif tname in ("quiz", "ask_user_question"):
                            if tname == "quiz":
                                probs = quiz_input_problems(tc)
                                if probs:
                                    continue
                            assistant_parts.append({
                                "type": f"tool-{tname}",
                                "toolCallId": _new_id("call"),
                                "state": "input-available",
                                "input": tc,
                            })
                        elif tname == "learner_signal":
                            profile, session_state = apply_learner_signal_tool(profile, session_state, tc)

                    if cg_snippets:
                        extra_cg = "\n\n---\n\n".join(cg_snippets)
                    else:
                        extra_cg = ""

                    if not need_hop:
                        break

                session_state["detectedLabel"] = format_tone_badge_label(
                    profile, session_state, tone_style=tone_style
                )
                chat["learnerState"] = session_state
                if assistant_parts:
                    chat.setdefault("messages", []).append({
                        "id": _new_id("m"),
                        "role": "assistant",
                        "createdAt": _now_hhmm(),
                        "parts": assistant_parts,
                    })
                chat["updatedAt"] = _now_iso()
                self.storage.save_chat(chat)
                saved_profile = self.storage.save_learner_profile(profile)

                self._emit("chat_updated", chat_id)
                self._emit("learner_profile_updated", {"profile": saved_profile, "chatId": chat_id})
                self._maybe_trigger_extraction(chat_id)
                if on_done:
                    on_done(True, "")
            finally:
                self._active_turns.pop(chat_id, None)
                self._emit("turn_finished", chat_id)

        threading.Thread(target=_worker, daemon=True).start()

    def _maybe_trigger_extraction(self, chat_id: str) -> None:
        cfg = self.storage.get_resolved_settings()
        graph_cfg = cfg.get("graph", {})
        if not graph_cfg.get("enabled", True) or not graph_cfg.get("autoExtract", True):
            return
        chat = self.storage.get_chat(chat_id)
        if not chat:
            return
        chunk_tokens = int(cfg["graph"].get("extractionChunkTokens", 4096))
        batches = uncovered_teacher_batches(chat_id, chat.get("messages", []), self.storage.get_coverage(), chunk_tokens)
        if not batches:
            return
        self.trigger_chat_extraction(chat_id, chat.get("title", chat_id), batches)

    def trigger_chat_extraction(
        self,
        chat_id: str,
        title: str,
        batches: list[list[dict[str, Any]]] | None = None,
    ) -> str:
        """Run the 3-stage extraction pipeline (extractor -> auditor -> merger) in background."""
        job = JobRecord(id=_new_id("job"), kind="extraction", title=title)
        with self._jobs_lock:
            self._jobs[job.id] = job
        self._prune_jobs()
        self._emit("jobs_changed", None)

        def _run() -> None:
            try:
                chat = self.storage.get_chat(chat_id)
                use_batches = batches
                if use_batches is None and chat:
                    use_batches = uncovered_teacher_batches(chat_id, chat.get("messages", []), self.storage.get_coverage(), 1)
                if not use_batches:
                    job.status = "done"
                    job.detail = "Up to date"
                    self._emit("jobs_changed", None)
                    return

                for idx, batch in enumerate(use_batches, start=1):
                    if job.cancel_event.is_set():
                        job.status = "aborted"
                        break
                    job.detail = f"Extracting {idx}/{len(use_batches)}"
                    self._emit("jobs_changed", None)
                    source_text = "\n\n".join(f"[{b['messageId']}]\n{b['text']}" for b in batch)
                    cov = [
                        {"chatId": chat_id, "messageId": b["messageId"], "fingerprint": b["fingerprint"]}
                        for b in batch
                    ]
                    self._extract_text_into_graph(
                        source_id=chat_id,
                        source_text=source_text,
                        coverage_entries=cov,
                        cancel_event=job.cancel_event,
                    )
                if job.status == "running":
                    job.status = "done"
                    job.detail = "Merged"
            except Exception as exc:
                job.status = "error"
                job.detail = str(exc)[:80]
            finally:
                self._prune_jobs()
                self._emit("graph_updated", None)
                self._emit("jobs_changed", None)

        threading.Thread(target=_run, daemon=True).start()
        return job.id

    def import_text_into_graph(
        self,
        source_id: str,
        title: str,
        text: str,
        kind: str = "notes-import",
    ) -> str:
        """Import raw notes or CodeGraph exploration output into the Knowledge Graph."""
        self.storage.save_source(source_id, {"id": source_id, "title": title, "updatedAt": _now_iso()})
        job = JobRecord(id=_new_id("job"), kind=kind, title=title)
        with self._jobs_lock:
            self._jobs[job.id] = job
        self._prune_jobs()
        self._emit("jobs_changed", None)

        def _run() -> None:
            try:
                cfg = self.storage.get_resolved_settings()
                chunk_tokens = int((cfg.get("graph") or {}).get("extractionChunkTokens", 4096))
                chunks = self._chunk_text_for_extraction(text, chunk_tokens)
                if not chunks:
                    job.status = "done"
                    job.detail = "Empty source"
                    return
                for idx, chunk in enumerate(chunks, start=1):
                    if job.cancel_event.is_set():
                        job.status = "aborted"
                        job.detail = "Aborted"
                        break
                    job.detail = (
                        f"Extracting {idx}/{len(chunks)}" if len(chunks) > 1 else "Extracting propositions"
                    )
                    self._emit("jobs_changed", None)
                    self._extract_text_into_graph(
                        source_id=source_id,
                        source_text=chunk,
                        coverage_entries=[],
                        cancel_event=job.cancel_event,
                    )
                if job.status == "running":
                    job.status = "done"
                    job.detail = "Imported"
            except Exception as exc:
                job.status = "error"
                job.detail = str(exc)[:80]
            finally:
                self._prune_jobs()
                self._emit("graph_updated", None)
                self._emit("jobs_changed", None)

        threading.Thread(target=_run, daemon=True).start()
        return job.id

    @staticmethod
    def _extract_json_obj(raw: str) -> dict[str, Any]:
        s = raw.strip()
        if s.startswith("```"):
            lines = s.splitlines()
            if len(lines) >= 3:
                s = "\n".join(lines[1:-1]).strip()
        start = s.find("{")
        end = s.rfind("}")
        if start != -1 and end > start:
            return json.loads(s[start : end + 1])
        return json.loads(s)

    def _extract_text_into_graph(
        self,
        source_id: str,
        source_text: str,
        coverage_entries: list[dict[str, Any]],
        cancel_event: threading.Event,
    ) -> None:
        cfg = self.storage.get_resolved_settings()
        eff_prompts = resolve_prompts(cfg.get("prompts"))
        model_id, effort = self._resolve_slot("cheap")
        runtime_cwd = self._runtime_cwd(cfg)
        existing_nodes = self.storage.get_nodes()
        same_source_nodes = [
            {"id": n["id"], "name": n["name"]}
            for n in existing_nodes
            if any(p.get("chatId") == source_id for p in n.get("provenance", []))
        ]

        ext_prompt = (
            f"{eff_prompts['extractor']}\n\n"
            f"THE GRAPH SO FAR FOR THIS SOURCE:\n{json.dumps(same_source_nodes[:40], ensure_ascii=False)}\n\n"
            f"SOURCE TEXT:\n{source_text}"
        )
        res1 = agy_client.run_prompt_stream(
            ext_prompt,
            model=model_id,
            effort=effort,
            cwd=runtime_cwd,
            cancel_event=cancel_event,
            agent="lh-app-kg-worker",
            worker_key="bg:kg",
        )
        chat_for_bg = self.storage.get_chat(source_id)
        if chat_for_bg:
            self._record_usage(chat_for_bg, res1.usage, is_background=True)
        if not res1.ok:
            if chat_for_bg:
                self.storage.save_chat(chat_for_bg)
            raise RuntimeError(res1.error or "Extractor failed")
        findings = self._extract_json_obj(res1.response)
        if not isinstance(findings.get("propositions"), list):
            findings["propositions"] = []
        if not isinstance(findings.get("chains"), list):
            findings["chains"] = []

        # Stage 2: Pre-filtered Auditor check (skip LLM call completely if no plausible duplicate candidates exist)
        verdicts: dict[str, Any] = {"links": []}
        if existing_nodes and findings["propositions"]:
            candidates = self._find_similar_nodes(findings["propositions"], existing_nodes)
            if candidates:
                aud_prompt = (
                    f"{eff_prompts['auditor']}\n\n"
                    f"EXISTING GRAPH NODES:\n{json.dumps(candidates, ensure_ascii=False)}\n\n"
                    f"NEW PROPOSITIONS:\n{json.dumps(findings['propositions'], ensure_ascii=False)}"
                )
                res2 = agy_client.run_prompt_stream(
                    aud_prompt,
                    model=model_id,
                    effort=effort,
                    cwd=runtime_cwd,
                    cancel_event=cancel_event,
                    agent="lh-app-kg-worker",
                    worker_key="bg:kg",
                )
                if chat_for_bg:
                    self._record_usage(chat_for_bg, res2.usage, is_background=True)
                if res2.ok:
                    try:
                        verdicts = self._extract_json_obj(res2.response)
                    except Exception:
                        verdicts = {"links": []}
        if chat_for_bg:
            self.storage.save_chat(chat_for_bg)

        # Stage 3: Deterministic merge + simplify + incremental layout settle
        existing_chains = self.storage.get_chains()
        merged = merge_findings(
            source_id=source_id,
            findings=findings,
            verdicts=verdicts,
            existing_nodes_list=existing_nodes,
            existing_chains_list=existing_chains,
            folded_at=_now_iso(),
        )
        self.storage.append_graph_delta(merged["newNodeLines"], merged["chains"], coverage_entries)

        view = derive_view(merged["nodes"], merged["chains"], self.storage.source_titles_map())
        render_cfg = self.storage.get_render_settings()
        new_pos = settle_layout(
            view["nodes"],
            view["edges"],
            view["clusters"],
            existing_positions=self.storage.get_positions(),
            physics=render_cfg.get("physics"),
            iterations=100,
        )
        self.storage.save_positions(new_pos)

    # ─── Practice Pipeline ────────────────────────────────────────────────────

    def generate_practice_set(
        self,
        title: str,
        propositions: list[dict[str, Any]],
        on_done: Callable[[dict[str, Any] | None, str], None],
    ) -> str:
        job = JobRecord(id=_new_id("job"), kind="practice", title=title)
        with self._jobs_lock:
            self._jobs[job.id] = job
        self._prune_jobs()
        self._emit("jobs_changed", None)

        def _run() -> None:
            try:
                cfg = self.storage.get_resolved_settings()
                tone_style = str((cfg.get("general") or {}).get("toneStyle") or "auto")
                brief_text, _ = render_adaptation_brief(
                    self.storage.get_learner_profile(), None, tone_style=tone_style
                )
                model_id, effort = self._resolve_slot("strong")
                prop_summary = json.dumps(
                    [{"name": p["name"], "statement": p["statement"]} for p in propositions[:12]],
                    ensure_ascii=False,
                )
                prompt = (
                    f"{brief_text}\n\n"
                    "Create 3 open-ended reasoning practice problems testing deep understanding of these propositions.\n"
                    "Return ONLY JSON: {\"problems\": [{\"id\": \"q1\", \"prompt\": \"...\", \"hint\": \"...\"}]}\n\n"
                    f"PROPOSITIONS:\n{prop_summary}"
                )
                runtime_cwd = self._runtime_cwd(cfg)
                res = agy_client.run_prompt_stream(
                    prompt,
                    model=model_id,
                    effort=effort,
                    cwd=runtime_cwd,
                    cancel_event=job.cancel_event,
                    agent="lh-app-coach",
                    worker_key="bg:coach",
                )
                if not res.ok:
                    raise RuntimeError(res.error or "Practice generator failed")
                parsed = self._extract_json_obj(res.response)
                problems = parsed.get("problems", [])
                if not problems:
                    raise RuntimeError("No practice problems returned.")
                pset = {
                    "id": _new_id("pset"),
                    "title": title,
                    "createdAt": _now_iso(),
                    "propositions": propositions[:12],
                    "problems": [
                        {
                            "id": str(pr.get("id", f"q{i+1}")),
                            "prompt": str(pr.get("prompt", "")),
                            "hint": str(pr.get("hint", "")),
                            "answer": "",
                            "grade": None,
                        }
                        for i, pr in enumerate(problems)
                    ],
                }
                self.storage.save_practice_set(pset)
                job.status = "done"
                job.detail = f"{len(pset['problems'])} problems"
                on_done(pset, "")
            except Exception as exc:
                job.status = "error"
                job.detail = str(exc)[:80]
                on_done(None, str(exc))
            finally:
                self._prune_jobs()
                self._emit("jobs_changed", None)

        threading.Thread(target=_run, daemon=True).start()
        return job.id

    def relayout_graph(self) -> dict[str, dict[str, float]]:
        """Recompute Knowledge Graph positions from scratch and persist them."""
        nodes = self.storage.get_nodes()
        chains = self.storage.get_chains()
        view = derive_view(nodes, chains, self.storage.source_titles_map())
        render_cfg = self.storage.get_render_settings()
        new_pos = settle_layout(
            view["nodes"],
            view["edges"],
            view["clusters"],
            existing_positions=None,
            physics=render_cfg.get("physics"),
            iterations=160,
        )
        self.storage.save_positions(new_pos)
        self._emit("graph_updated", None)
        return new_pos

    def grade_practice_answer(
        self,
        pset_id: str,
        problem_id: str,
        answer_text: str,
        on_done: Callable[[dict[str, Any] | None, str], None],
    ) -> None:
        job = JobRecord(id=_new_id("job"), kind="practice", title=f"Grade {problem_id}")
        with self._jobs_lock:
            self._jobs[job.id] = job
        self._prune_jobs()
        self._emit("jobs_changed", None)

        def _run() -> None:
            try:
                pset = self.storage.get_practice_set(pset_id)
                if not pset:
                    job.status = "error"
                    job.detail = "Set missing"
                    on_done(None, "Problem set not found.")
                    return
                target = next((p for p in pset.get("problems", []) if p["id"] == problem_id), None)
                if not target:
                    job.status = "error"
                    job.detail = "Problem missing"
                    on_done(None, "Problem not found.")
                    return

                cfg = self.storage.get_resolved_settings()
                tone_style = str((cfg.get("general") or {}).get("toneStyle") or "auto")
                brief_text, _ = render_adaptation_brief(
                    self.storage.get_learner_profile(), None, tone_style=tone_style
                )
                model_id, effort = self._resolve_slot("cheap")
                prompt = (
                    f"{brief_text}\n\n"
                    "Grade the learner's reasoning answer (strengthening feedback, 0 to 10).\n"
                    "Return ONLY JSON: {\"score\": 8, \"maxScore\": 10, \"justification\": \"...\", \"modelSolution\": \"...\"}\n\n"
                    f"PROBLEM:\n{target['prompt']}\n\nLEARNER ANSWER:\n{answer_text}"
                )
                runtime_cwd = self._runtime_cwd(cfg)
                res = agy_client.run_prompt_stream(
                    prompt,
                    model=model_id,
                    effort=effort,
                    cwd=runtime_cwd,
                    cancel_event=job.cancel_event,
                    agent="lh-app-coach",
                    worker_key="bg:coach",
                )
                if not res.ok:
                    raise RuntimeError(res.error or "Grading failed")
                grade = self._extract_json_obj(res.response)
                score_val = int(grade.get("score", 0))
                max_score_val = int(grade.get("maxScore", 10))
                target["answer"] = answer_text
                target["grade"] = {
                    "score": score_val,
                    "maxScore": max_score_val,
                    "justification": str(grade.get("justification", "")),
                    "modelSolution": str(grade.get("modelSolution", "")),
                }
                self.storage.save_practice_set(pset)
                updated_profile = apply_practice_grade_signal(
                    self.storage.get_learner_profile(),
                    score_val,
                    max_score_val,
                    topic=str(pset.get("title", "")),
                )
                saved_profile = self.storage.save_learner_profile(updated_profile)
                self._emit("learner_profile_updated", {"profile": saved_profile})
                job.status = "done"
                job.detail = f"Graded {target['grade']['score']}/{target['grade']['maxScore']}"
                on_done(pset, "")
            except Exception as exc:
                job.status = "error"
                job.detail = str(exc)[:80]
                on_done(None, str(exc))
            finally:
                self._prune_jobs()
                self._emit("jobs_changed", None)

        threading.Thread(target=_run, daemon=True).start()



    def run_side_turn(
        self,
        chat_id: str,
        question: str,
        cited_text: str = "",
    ) -> dict[str, Any]:
        """Run a focused Side Conversation exchange via local agy without advancing main phase/plan."""
        chat = self.storage.get_chat(chat_id)
        if not chat:
            raise ValueError("Session not found.")
        clean_q = question.strip()
        if not clean_q:
            raise ValueError("Question is required.")

        cfg = self.storage.get_resolved_settings()
        eff_prompts = resolve_prompts(cfg.get("prompts"))
        model_id, effort = self._resolve_slot("cheap")
        tone_style = str((cfg.get("general") or {}).get("toneStyle") or "auto")

        profile = self.storage.get_learner_profile()
        session_state = sanitize_session_state(chat.get("learnerState"))
        profile, session_state = apply_text_signal(profile, session_state, clean_q, is_side_chat=True)
        brief_text, brief_fp = render_adaptation_brief(
            profile, session_state, tone_style=tone_style, messages=chat.get("messages", [])
        )
        side_conv_id = chat.get("agySideConversationId")

        parts: list[str] = []
        if not side_conv_id:
            parts.append(eff_prompts["side"])
            parts.append(brief_text)
            parts.append(f"MAIN SESSION TITLE: {chat.get('title', '')}")
            transcript_tail = self._render_transcript_for_prompt(chat, max_chars=2400)
            if transcript_tail:
                parts.append("RECENT MAIN CONTEXT:\n" + transcript_tail)
        elif brief_fp != session_state.get("lastBriefFingerprint"):
            parts.append(brief_text)
        session_state["lastBriefFingerprint"] = brief_fp
        session_state["detectedLabel"] = format_tone_badge_label(
            profile, session_state, tone_style=tone_style
        )

        if cited_text.strip():
            parts.append("CITED EXCERPT:\n> " + cited_text.strip()[:1800])
        parts.append("SIDE QUESTION:\n" + clean_q)
        prompt = "\n\n".join(parts)

        runtime_cwd = self._runtime_cwd(cfg)
        res = agy_client.run_prompt_stream(
            prompt=prompt,
            model=model_id,
            effort=effort,
            conversation_id=side_conv_id,
            cwd=runtime_cwd,
            timeout_seconds=90,
            agent="lh-app-coach",
            worker_key=f"side:{chat_id}",
        )
        if res.conversation_id:
            chat["agySideConversationId"] = res.conversation_id
        self._record_usage(chat, res.usage, is_background=True)
        answer = res.response.strip() if res.ok and res.response.strip() else (res.error or "No response from local agy.")
        entry = {
            "id": _new_id("side"),
            "createdAt": _now_iso(),
            "citedText": cited_text.strip()[:1800],
            "question": clean_q,
            "answer": answer,
            "ok": bool(res.ok),
        }
        chat.setdefault("sideThreads", []).append(entry)
        chat["learnerState"] = session_state
        chat["updatedAt"] = _now_iso()
        self.storage.save_chat(chat)
        saved_profile = self.storage.save_learner_profile(profile)
        self._emit("chat_updated", chat_id)
        self._emit("learner_profile_updated", {"profile": saved_profile, "chatId": chat_id})
        return entry

    def generate_flashcards_from_graph(self, limit: int = 12) -> list[dict[str, Any]]:
        """Generate starter FSRS-6 flashcards for uncovered Knowledge Graph propositions."""
        nodes = self.storage.get_nodes()
        existing = self.storage.list_flashcards()
        titles = self.storage.source_titles_map()
        new_cards = build_cards_from_nodes(nodes, existing, source_titles=titles, limit=limit)
        if new_cards:
            self.storage.save_flashcards(existing + new_cards)
            self._emit("flashcards_updated", {"added": len(new_cards)})
        return new_cards


def make_source_id_for_path(path_str: str) -> str:
    return "src_" + hashlib.sha256(path_str.encode("utf-8")).hexdigest()[:12]
