"""Tests for Wave 2 adaptive learner profile (AT1, AT2, AT6), --effort normalization, T2 warm worker pool, and API."""

from __future__ import annotations

import json
from pathlib import Path
import queue
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest import mock
from urllib import error as urlerror, request

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from core.flashcards import create_flashcard
from core.learner_profile import (
    MAX_PROFILE_CONFIDENCE,
    apply_flashcard_review_signal,
    apply_practice_grade_signal,
    apply_quiz_verdict_signal,
    apply_text_signal,
    default_global_profile,
    default_session_learner_state,
    extract_text_signals,
    sanitize_global_profile,
)
from engine import agy_client
from engine.orchestrator import LearningOrchestrator
from server.api import LearnHarnessServer
from store.fs_store import AppStorage


class _FakeInteractiveStdin:
    def __init__(self, on_write) -> None:
        self._on_write = on_write
        self.closed = False
        self.written: list[str] = []

    def write(self, data: str) -> int:
        if self.closed:
            raise ValueError("I/O operation on closed file")
        self.written.append(data)
        self._on_write(data)
        return len(data)

    def flush(self) -> None:
        return None

    def close(self) -> None:
        self.closed = True


class _FakeQueuePipe:
    def __init__(self) -> None:
        self._q: queue.Queue[str] = queue.Queue()
        self.closed = False

    def push(self, line: str) -> None:
        self._q.put(line)

    def readline(self) -> str:
        if self.closed and self._q.empty():
            return ""
        return self._q.get()

    def __iter__(self):
        return self

    def __next__(self) -> str:
        line = self.readline()
        if not line:
            raise StopIteration
        return line

    def close(self) -> None:
        if not self.closed:
            self.closed = True
            self._q.put("")


class _FakeWarmProc:
    def __init__(self, responder) -> None:
        self.stdout = _FakeQueuePipe()
        self.stderr = _FakeQueuePipe()
        self._returncode: int | None = None
        self.terminated = False
        self.killed = False
        self._responder = responder
        self.stdin = _FakeInteractiveStdin(self._handle_stdin)

    def _handle_stdin(self, raw: str) -> None:
        for line in raw.splitlines():
            if not line.strip():
                continue
            msg = json.loads(line)
            for out_line in self._responder(msg):
                self.stdout.push(out_line)

    def poll(self) -> int | None:
        return self._returncode

    def terminate(self) -> None:
        self.terminated = True
        self._returncode = 0
        self.stdout.close()
        self.stderr.close()

    def kill(self) -> None:
        self.killed = True
        self._returncode = -9
        self.stdout.close()
        self.stderr.close()

    def wait(self, timeout: float | None = None) -> int:
        del timeout
        if self._returncode is None:
            self._returncode = 0
        return self._returncode


class TestWave2AdaptiveAndWorker(unittest.TestCase):
    def tearDown(self) -> None:
        agy_client.shutdown_workers()

    # ── AT1: Profile schema, confidence clamping, and atomic storage ──────────

    def test_at1_profile_defaults_clamping_and_storage_atomic(self) -> None:
        fresh = default_global_profile()
        self.assertEqual(fresh["version"], 1)
        self.assertTrue(fresh["autoAdapt"])
        self.assertLessEqual(fresh["confidenceScore"], MAX_PROFILE_CONFIDENCE)

        clamped = sanitize_global_profile({"confidenceScore": 0.99, "dimensions": {"formality": 9.0}})
        self.assertEqual(clamped["confidenceScore"], MAX_PROFILE_CONFIDENCE)
        self.assertEqual(clamped["dimensions"]["formality"], 1.0)

        with tempfile.TemporaryDirectory() as tmp:
            store = AppStorage(data_dir=Path(tmp) / "data", seed_if_empty=False)
            # Missing file -> safe default
            p0 = store.get_learner_profile()
            self.assertEqual(p0["confidenceScore"], 0.2)

            # Corrupt file -> safe default without crash
            store.learner_profile_file.write_text("{corrupt-json", encoding="utf-8")
            p_corrupt = store.get_learner_profile()
            self.assertEqual(p_corrupt["version"], 1)

            # Save + clamp + UTC updatedAt + reload
            saved = store.save_learner_profile({"confidenceScore": 0.99, "sessionsObserved": 4, "updatedAt": ""})
            self.assertEqual(saved["confidenceScore"], 0.92)
            self.assertEqual(saved["sessionsObserved"], 4)
            self.assertTrue(saved["updatedAt"].endswith("Z"))
            reloaded = store.get_learner_profile()
            self.assertEqual(reloaded["sessionsObserved"], 4)

            reset = store.reset_learner_profile()
            self.assertEqual(reset["sessionsObserved"], 0)
            self.assertEqual(store.get_learner_profile()["sessionsObserved"], 0)

    # ── AT2: Zero-LLM signals, overrides, quiz verdicts, practice & flashcards ─

    def test_at2_linguistic_overrides_quiz_practice_and_flashcard_signals(self) -> None:
        sig_casual = extract_text_signals("aku mau belajar nih dong, jelaskan lebih sederhana ya")
        self.assertEqual(sig_casual["language"], "id")
        self.assertIsNotNone(sig_casual["formalityTarget"])
        self.assertLess(sig_casual["formalityTarget"], 0.4)
        self.assertTrue(sig_casual["hasExplicitOverride"])
        self.assertEqual(sig_casual["explicitOverrides"]["learningStyle"], "intuitive-analogy")

        sig_formal = extract_text_signals("Mohon jelaskan lebih teknis dan formal sebagaimana terdapat pada teorema")
        self.assertEqual(sig_formal["language"], "id")
        self.assertEqual(sig_formal["explicitOverrides"]["jargonDensity"], 0.82)
        self.assertEqual(sig_formal["explicitOverrides"]["formality"], 0.82)

        for phrase, key, val in [
            ("tolong lebih cepat lanjut", "pacing", "fast"),
            ("buat lebih ringkas saja", "verbosity", "concise"),
        ]:
            sig = extract_text_signals(phrase)
            self.assertEqual(sig["explicitOverrides"][key], val)

        prof = default_global_profile()
        sess = default_session_learner_state()

        # 2x dont_know -> struggling momentum
        prof, sess = apply_quiz_verdict_signal(prof, sess, {"verdict": "dont_know", "dontKnow": True})
        prof, sess = apply_quiz_verdict_signal(prof, sess, {"verdict": "dont_know", "dontKnow": True})
        self.assertEqual(sess["dontKnowStreak"], 2)
        self.assertEqual(sess["momentum"], "struggling")

        # High-confidence wrong (>= 75%) -> misconception + socratic feedbackStyle
        prof, sess = apply_quiz_verdict_signal(
            prof,
            sess,
            {"verdict": "incorrect", "confidence": 85, "thinking": "I thought matrix multiplication commutes"},
            question="Does AB = BA?",
            node_id="n_matmul",
        )
        self.assertEqual(prof["dimensions"]["feedbackStyle"], "socratic")
        self.assertTrue(any(m["topic"] == "n_matmul" for m in prof["misconceptions"]))

        # 2x high-confidence correct (>= 80%) -> flowing -> accelerating
        prof, sess = apply_quiz_verdict_signal(prof, sess, {"verdict": "correct", "confidence": 90})
        self.assertEqual(sess["momentum"], "flowing")
        prof, sess = apply_quiz_verdict_signal(prof, sess, {"verdict": "correct", "confidence": 95})
        self.assertEqual(sess["momentum"], "accelerating")

        # Practice grade signal
        before_mastery = prof["dimensions"]["masteryLevel"]
        prof = apply_practice_grade_signal(prof, 10, 10, topic="Linear Algebra")
        self.assertGreater(prof["dimensions"]["masteryLevel"], before_mastery)

        # Flashcard rating 1 adds weakNodeId; rating 3/4 removes it
        prof = apply_flashcard_review_signal(prof, 1, source_node_id="n_eig")
        self.assertIn("n_eig", prof["weakNodeIds"])
        prof = apply_flashcard_review_signal(prof, 3, source_node_id="n_eig")
        self.assertNotIn("n_eig", prof["weakNodeIds"])

    # ── AT6: Delta-only brief injection in run_chat_turn ──────────────────────

    def test_at6_delta_brief_injection_on_change_only(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = AppStorage(data_dir=Path(tmp) / "data", seed_if_empty=False)
            store.save_settings({"version": 1, "graph": {"enabled": False, "autoExtract": False}})
            store.save_chat({
                "id": "chat_at6",
                "title": "Eigenvalues",
                "createdAt": "2026-12-07T00:00:00Z",
                "updatedAt": "2026-12-07T00:00:00Z",
                "messages": [],
                "planTree": {"nodes": [], "edges": [], "version": 0},
                "usage": {"inputTokens": 0, "outputTokens": 0},
            })
            orch = LearningOrchestrator(store)
            prompts_seen: list[str] = []
            worker_keys_seen: list[str | None] = []
            outcomes: list[tuple[bool, str]] = []

            def fake_run(prompt, **kwargs):
                prompts_seen.append(prompt)
                worker_keys_seen.append(kwargs.get("worker_key"))
                resp = "Okay, let's explore eigenvalues."
                if len(prompts_seen) == 3:
                    resp = 'Concise note.\n```lh-tool\n{"tool":"learner_signal","learningStyle":"example-first"}\n```'
                return agy_client.AgyTurnResult(
                    ok=True,
                    conversation_id="conv_at6",
                    response=resp,
                    usage={"input_tokens": 100, "output_tokens": 20},
                )

            with mock.patch.object(agy_client, "run_prompt_stream", side_effect=fake_run):
                # Turn 1: full prompt -> includes brief
                ev1 = threading.Event()
                orch.run_chat_turn(
                    "chat_at6",
                    user_text="explain eigenvalues",
                    on_done=lambda ok, err: (outcomes.append((ok, err)), ev1.set()),
                )
                self.assertTrue(ev1.wait(timeout=10), f"Turn 1 timed out; outcomes={outcomes}")

                # Turn 2: same state/language/phase -> delta prompt omits [LEARNER ADAPTATION BRIEF]
                ev2 = threading.Event()
                orch.run_chat_turn(
                    "chat_at6",
                    user_text="continue please",
                    on_done=lambda ok, err: (outcomes.append((ok, err)), ev2.set()),
                )
                self.assertTrue(ev2.wait(timeout=10), f"Turn 2 timed out; outcomes={outcomes}")

                # Apply preset override -> fingerprint changes
                orch.update_learner_profile({"chatId": "chat_at6", "preset": "concise"})

                # Turn 3: changed brief -> delta prompt re-injects [LEARNER ADAPTATION BRIEF]
                ev3 = threading.Event()
                orch.run_chat_turn(
                    "chat_at6",
                    user_text="next example",
                    on_done=lambda ok, err: (outcomes.append((ok, err)), ev3.set()),
                )
                self.assertTrue(ev3.wait(timeout=10), f"Turn 3 timed out; outcomes={outcomes}")

            self.assertEqual(len(prompts_seen), 3)
            self.assertEqual(worker_keys_seen, ["chat:chat_at6", "chat:chat_at6", "chat:chat_at6"])
            self.assertIn("[LEARNER ADAPTATION BRIEF]", prompts_seen[0])
            self.assertNotIn("TRANSCRIPT SO FAR:", prompts_seen[1])
            self.assertNotIn("[LEARNER ADAPTATION BRIEF]", prompts_seen[1])
            self.assertNotIn("TRANSCRIPT SO FAR:", prompts_seen[2])
            self.assertIn("[LEARNER ADAPTATION BRIEF]", prompts_seen[2])
            self.assertIn("Len:concise", prompts_seen[2])

            # Silent learner_signal tool should not appear as a rendered part in messages
            chat_saved = store.get_chat("chat_at6")
            assert chat_saved is not None
            part_types = [p.get("type") for m in chat_saved["messages"] for p in m.get("parts", [])]
            self.assertNotIn("tool-learner_signal", part_types)
            self.assertEqual(store.get_learner_profile()["dimensions"]["learningStyle"], "example-first")

    # ── Effort normalization & T2 persistent warm worker pool ────────────────

    def test_normalize_cli_effort_never_emits_minimal(self) -> None:
        self.assertEqual(agy_client._normalize_cli_effort("off"), "low")
        self.assertEqual(agy_client._normalize_cli_effort("minimal"), "low")
        self.assertEqual(agy_client._normalize_cli_effort("LOW"), "low")
        self.assertEqual(agy_client._normalize_cli_effort("high"), "high")
        self.assertEqual(agy_client._normalize_cli_effort("bogus"), "medium")

        real_popen = subprocess.Popen
        seen_cmds: list[list[str]] = []

        def fake_popen(cmd, **kwargs):
            if not cmd or cmd[0] != "fake-agy" or "--model" not in cmd:
                return real_popen(cmd, **kwargs)
            seen_cmds.append(list(cmd))
            proc = _FakeWarmProc(lambda _m: [])
            proc.stdout.push(json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "ok"}}) + "\n")
            proc.stdout.close()
            return proc

        with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"), mock.patch(
            "engine.agy_client.subprocess.Popen", side_effect=fake_popen
        ):
            res = agy_client.run_prompt_stream("hi", model="gemini-4-neon", effort="minimal")
        self.assertTrue(res.ok)
        idx = seen_cmds[0].index("--effort")
        self.assertEqual(seen_cmds[0][idx + 1], "low")

    def test_t2_persistent_worker_reuses_process_evicts_and_falls_back(self) -> None:
        real_popen = subprocess.Popen
        spawned_procs: list[_FakeWarmProc] = []
        spawned_cmds: list[list[str]] = []
        turn_counter = 0

        def fake_popen(cmd, **kwargs):
            if not cmd or cmd[0] != "fake-agy" or "--model" not in cmd:
                return real_popen(cmd, **kwargs)
            spawned_cmds.append(list(cmd))
            if "--input-format" in cmd:
                def respond(msg):
                    nonlocal turn_counter
                    turn_counter += 1
                    content = msg["message"]["content"]
                    return [
                        json.dumps({"event": "init", "conversation_id": "conv_warm"}) + "\n",
                        json.dumps({"event": "step_update", "step_update": {"step_type": "agent_response", "text_delta": f"reply:{content}"}}) + "\n",
                        json.dumps({"event": "result", "result": {"status": "SUCCESS", "conversation_id": "conv_warm", "response": f"reply:{content}"}}) + "\n",
                    ]

                proc = _FakeWarmProc(respond)
                spawned_procs.append(proc)
                return proc

            # One-shot fallback mock
            proc = _FakeWarmProc(lambda _m: [])
            proc.stdout.push(json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "oneshot-ok"}}) + "\n")
            proc.stdout.close()
            spawned_procs.append(proc)
            return proc

        with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"), mock.patch(
            "engine.agy_client.subprocess.Popen", side_effect=fake_popen
        ):
            r1 = agy_client.run_prompt_stream("hello-1", model="gemini-4-neon", worker_key="chat:warm1", effort="minimal")
            r2 = agy_client.run_prompt_stream(
                "hello-2", model="gemini-4-neon", worker_key="chat:warm1", conversation_id="conv_warm", effort="minimal"
            )

            self.assertTrue(r1.ok)
            self.assertTrue(r2.ok)
            self.assertEqual(r1.response, "reply:hello-1")
            self.assertEqual(r2.response, "reply:hello-2")
            # Reused the exact same warm process!
            self.assertEqual(len(spawned_procs), 1)
            self.assertEqual(len(spawned_procs[0].stdin.written), 2)
            self.assertIn("--input-format", spawned_cmds[0])
            self.assertEqual(spawned_cmds[0][spawned_cmds[0].index("--effort") + 1], "low")

            # Eviction closes the warm process cleanly
            agy_client.evict_worker("chat:warm1")
            self.assertTrue(spawned_procs[0].terminated)
            self.assertTrue(spawned_procs[0].stdin.closed)

        # Worker failure with zero committed output transparently falls back to one-shot --print=
        fallback_cmds: list[list[str]] = []

        def fake_popen_fail_warm(cmd, **kwargs):
            if not cmd or cmd[0] != "fake-agy" or "--model" not in cmd:
                return real_popen(cmd, **kwargs)
            fallback_cmds.append(list(cmd))
            if "--input-format" in cmd:
                proc = _FakeWarmProc(lambda _m: [])
                proc.stdout.close()  # EOF immediately without result
                return proc
            proc = _FakeWarmProc(lambda _m: [])
            proc.stdout.push(json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "fallback-oneshot"}}) + "\n")
            proc.stdout.close()
            return proc

        with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"), mock.patch(
            "engine.agy_client.subprocess.Popen", side_effect=fake_popen_fail_warm
        ):
            r_fb = agy_client.run_prompt_stream("recover me", worker_key="chat:fail1")

        self.assertTrue(r_fb.ok)
        self.assertEqual(r_fb.response, "fallback-oneshot")
        self.assertEqual(len(fallback_cmds), 2)
        self.assertIn("--input-format", fallback_cmds[0])
        self.assertTrue(any(arg.startswith("--print=") for arg in fallback_cmds[1]))

    # ── API endpoints & Origin guard ──────────────────────────────────────────

    def test_api_learner_profile_endpoints_and_origin_guard(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            store = AppStorage(data_dir=root / "data", seed_if_empty=False)
            store.save_settings({"version": 1, "graph": {"enabled": False, "autoExtract": False}})
            store.save_chat({
                "id": "chat_api1",
                "title": "Calculus",
                "createdAt": "2026-12-07T00:00:00Z",
                "updatedAt": "2026-12-07T00:00:00Z",
                "messages": [
                    {
                        "id": "m1",
                        "role": "assistant",
                        "createdAt": "10:00",
                        "parts": [
                            {
                                "type": "tool-quiz",
                                "toolCallId": "q_call_1",
                                "state": "input-available",
                                "input": {"nodeId": "n_limit", "question": "What is a limit?"},
                            }
                        ],
                    }
                ],
                "planTree": {"nodes": [], "edges": [], "version": 0},
            })
            card = create_flashcard(front="Q", back="A", source_node_id="n_limit")
            store.upsert_flashcard(card)

            orch = LearningOrchestrator(store)
            srv = LearnHarnessServer(store, orch, host="127.0.0.1", port=0)
            with mock.patch.object(srv, "start_agy_probe", return_value=None):
                srv.start()
            try:
                def req_json(method: str, path: str, body=None, headers=None):
                    hdrs = {"Content-Type": "application/json"}
                    if headers:
                        hdrs.update(headers)
                    data = json.dumps(body).encode("utf-8") if body is not None else None
                    r = request.Request(f"{srv.base_url}{path}", data=data, headers=hdrs, method=method)
                    try:
                        with request.urlopen(r, timeout=5) as resp:
                            return resp.status, json.loads(resp.read().decode("utf-8"))
                    except urlerror.HTTPError as err:
                        return err.code, json.loads(err.read().decode("utf-8"))

                st_boot, boot = req_json("GET", "/api/bootstrap")
                self.assertEqual(st_boot, 200)
                self.assertIn("learnerProfile", boot)

                st_get, got = req_json("GET", "/api/learner-profile")
                self.assertEqual(st_get, 200)
                self.assertEqual(got["profile"]["version"], 1)

                # PATCH with preset + chatId updates both global & chat.learnerState
                st_patch1, patched1 = req_json(
                    "PATCH",
                    "/api/learner-profile",
                    {"chatId": "chat_api1", "preset": "casual"},
                )
                self.assertEqual(st_patch1, 200)
                self.assertEqual(patched1["profile"]["dimensions"]["formality"], 0.2)
                self.assertEqual(patched1["chat"]["learnerState"]["sessionOverrides"]["formality"], 0.2)

                # PATCH with microFeedback
                st_patch2, patched2 = req_json(
                    "PATCH",
                    "/api/learner-profile",
                    {"chatId": "chat_api1", "microFeedback": "too_long"},
                )
                self.assertEqual(st_patch2, 200)
                self.assertEqual(patched2["profile"]["dimensions"]["verbosity"], "concise")
                self.assertEqual(patched2["chat"]["learnerState"]["lastMicroFeedback"], "too_long")

                # Answer endpoint updates chat.learnerState before starting follow-up turn
                with mock.patch("engine.agy_client.run_prompt_stream", return_value=agy_client.AgyTurnResult(ok=True, response="Nice")):
                    st_ans, ans_res = req_json(
                        "POST",
                        "/api/chats/chat_api1/answer",
                        {
                            "toolCallId": "q_call_1",
                            "verdict": {"verdict": "incorrect", "confidence": 85, "thinking": "Confused"},
                        },
                    )
                    self.assertEqual(st_ans, 200)
                    self.assertEqual(ans_res["chat"]["learnerState"]["highConfWrongCount"], 1)
                    # Wait for background turn to complete cleanly before exiting patch/tmpdir
                    for _ in range(100):
                        if not orch.is_turn_running("chat_api1"):
                            break
                        threading.Event().wait(0.05)

                # Flashcard review rating=1 updates weakNodeIds
                st_rev, _ = req_json("POST", f"/api/flashcards/{card['id']}/review", {"rating": 1})
                self.assertEqual(st_rev, 200)
                self.assertIn("n_limit", store.get_learner_profile()["weakNodeIds"])

                # Cross-origin mutation rejected with 403
                st_evil, _ = req_json(
                    "PATCH",
                    "/api/learner-profile",
                    {"preset": "formal"},
                    headers={"Origin": "http://evil.example"},
                )
                self.assertEqual(st_evil, 403)

                # Reset endpoint restores defaults
                st_rst, rst = req_json("POST", "/api/learner-profile/reset", {})
                self.assertEqual(st_rst, 200)
                self.assertEqual(rst["profile"]["weakNodeIds"], [])
                self.assertEqual(rst["profile"]["signalsCount"], 0)

            # Delete chat evicts main & side workers
                with mock.patch("engine.agy_client.evict_worker") as mock_evict:
                    st_del, _ = req_json("DELETE", "/api/chats/chat_api1")
                    self.assertEqual(st_del, 200)
                    mock_evict.assert_any_call("chat:chat_api1")
                    mock_evict.assert_any_call("side:chat_api1")
            finally:
                srv.shutdown()

    def test_fallback_models_include_hydrogen_ladder_and_orchestrators(self) -> None:
        ids = {m["id"] for m in agy_client.FALLBACK_AGY_MODELS}
        for expected in (
            "gemini-4-neon-xhigh",
            "gemini-4-hydrogen-low",
            "gemini-4-hydrogen-medium",
            "gemini-4-hydrogen-high",
            "gemini-4-hydrogen-xhigh",
            "gemini-pro-orchestrator-neon",
            "gemini-pro-orchestrator",
            "gemini-pro-orchestrator-argon",
            "claude-sonnet-5-5-low",
            "claude-opus-5-5-medium",
            "claude-opus-5-5-low",
        ):
            self.assertIn(expected, ids)

    def test_model_effort_resolution_and_unsupported_effort_retry(self) -> None:
        real_popen = subprocess.Popen
        seen_cmds: list[list[str]] = []

        def fake_popen(cmd, **kwargs):
            if not cmd or cmd[0] != "fake-agy" or "--model" not in cmd:
                return real_popen(cmd, **kwargs)
            seen_cmds.append(list(cmd))
            proc = _FakeWarmProc(lambda _m: [])
            if "custom-unknown-model" in cmd and "--effort" in cmd:
                proc.stderr.push('error: --effort is not supported for model "custom-unknown-model"\n')
                proc.stderr.close()
                proc._returncode = 2
                proc.stdout.close()
                return proc
            proc.stdout.push(json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "ok"}}) + "\n")
            proc.stdout.close()
            return proc

        with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"), mock.patch(
            "engine.agy_client.subprocess.Popen", side_effect=fake_popen
        ):
            for model_id, req_effort, expected_effort in (
                ("gemini-4-hydrogen-high", "medium", "high"),
                ("gemini-4-hydrogen-medium", "high", "medium"),
                ("gemini-4-hydrogen-low", "high", "low"),
            ):
                seen_cmds.clear()
                res = agy_client.run_prompt_stream("hi", model=model_id, effort=req_effort)
                self.assertTrue(res.ok)
                self.assertIn("--effort", seen_cmds[0])
                self.assertEqual(seen_cmds[0][seen_cmds[0].index("--effort") + 1], expected_effort)

            # Orchestrator omits --effort
            seen_cmds.clear()
            res_orch = agy_client.run_prompt_stream("hi", model="gemini-pro-orchestrator-neon", effort="low")
            self.assertTrue(res_orch.ok)
            self.assertNotIn("--effort", seen_cmds[0])

            # Unknown model returning "--effort is not supported" retries without --effort
            seen_cmds.clear()
            res_retry = agy_client.run_prompt_stream("hi", model="custom-unknown-model", effort="high")
            self.assertTrue(res_retry.ok)
            self.assertEqual(len(seen_cmds), 2)
            self.assertIn("--effort", seen_cmds[0])
            self.assertNotIn("--effort", seen_cmds[1])

    def test_win_subprocess_kwargs_hides_console_on_all_subprocesses(self) -> None:
        from engine import codegraph_bridge

        for mod in (agy_client, codegraph_bridge):
            with mock.patch.object(mod.sys, "platform", "win32"):
                kw = mod._win_subprocess_kwargs()
                self.assertEqual(kw["creationflags"], subprocess.CREATE_NO_WINDOW)
                si = kw["startupinfo"]
                self.assertTrue(si.dwFlags & subprocess.STARTF_USESHOWWINDOW)
                self.assertEqual(si.wShowWindow, subprocess.SW_HIDE)

        real_run = subprocess.run
        real_popen = subprocess.Popen
        seen_run_kwargs: list[dict] = []
        seen_popen_kwargs: list[dict] = []

        def fake_run(cmd, **kwargs):
            if not cmd or cmd[0] != "fake-agy":
                return real_run(cmd, **kwargs)
            seen_run_kwargs.append(kwargs)
            return subprocess.CompletedProcess(cmd, 0, stdout="gemini-4-neon-high\tGemini 4 Neon (High)\n", stderr="")

        def fake_run_usage(cmd, **kwargs):
            if not cmd or cmd[0] != "fake-agy":
                return real_run(cmd, **kwargs)
            seen_run_kwargs.append(kwargs)
            return subprocess.CompletedProcess(cmd, 0, stdout="Gemini\tWeekly\t90%\t\n", stderr="")

        def fake_popen(cmd, **kwargs):
            if not cmd or cmd[0] != "fake-agy":
                return real_popen(cmd, **kwargs)
            seen_popen_kwargs.append(kwargs)
            proc = _FakeWarmProc(
                lambda _m: [json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "ok"}}) + "\n"]
            )
            if "--input-format" not in cmd:
                proc.stdout.push(json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "ok"}}) + "\n")
                proc.stdout.close()
            return proc

        with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"):
            with mock.patch("engine.agy_client.subprocess.run", side_effect=fake_run):
                agy_client.list_models()
            with mock.patch("engine.agy_client.subprocess.run", side_effect=fake_run_usage):
                agy_client.get_usage()
            with mock.patch("engine.agy_client.subprocess.Popen", side_effect=fake_popen):
                agy_client.run_prompt_stream("hi", model="gemini-4-neon", effort="low")
                agy_client.run_prompt_stream("hi", model="gemini-4-neon", effort="low", worker_key="chat:win_kw")
                agy_client.evict_worker("chat:win_kw")

        self.assertEqual(len(seen_run_kwargs), 2)
        for kw in seen_run_kwargs:
            self.assertEqual(kw.get("stdin"), subprocess.DEVNULL)
            if sys.platform == "win32":
                self.assertEqual(kw.get("creationflags"), subprocess.CREATE_NO_WINDOW)
                self.assertIsNotNone(kw.get("startupinfo"))

        self.assertEqual(len(seen_popen_kwargs), 2)
        self.assertEqual(seen_popen_kwargs[0].get("stdin"), subprocess.DEVNULL)
        self.assertEqual(seen_popen_kwargs[1].get("stdin"), subprocess.PIPE)
        if sys.platform == "win32":
            for kw in seen_popen_kwargs:
                self.assertEqual(kw.get("creationflags"), subprocess.CREATE_NO_WINDOW)
                self.assertIsNotNone(kw.get("startupinfo"))


if __name__ == "__main__":
    unittest.main()
