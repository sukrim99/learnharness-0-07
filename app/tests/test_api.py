"""API and static-serving tests for LearnHarnessServer (isolated temp storage, mocked AGY CLI)."""

from __future__ import annotations

import http.client
import json
from pathlib import Path
import sys
import tempfile
import time
import unittest
from unittest import mock
from urllib.error import HTTPError
from urllib.request import Request, urlopen

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from core.settings import COMPACTION_THRESHOLD_FLOOR, EXTRACTION_CHUNK_TOKENS_FLOOR
from engine import agy_client
from engine.orchestrator import LearningOrchestrator
from server.api import LearnHarnessServer
from store.fs_store import AppStorage


class TestLearnHarnessServerAPI(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        root = Path(self._tmp.name)

        self.data_dir = root / "data"
        self.static_dir = root / "dist"
        (self.static_dir / "assets").mkdir(parents=True, exist_ok=True)
        (self.static_dir / "index.html").write_text("<!doctype html><html><body>LearnHarness UI</body></html>", encoding="utf-8")
        (self.static_dir / "assets" / "main.js").write_text("console.log('lh');", encoding="utf-8")

        self.repo_dir = root / "sample_repo"
        self.repo_dir.mkdir(parents=True, exist_ok=True)
        (self.repo_dir / "helper.py").write_text("def compute_eigenvalues(m):\n    return m\n", encoding="utf-8")

        self.storage = AppStorage(data_dir=self.data_dir, seed_if_empty=True)
        self.orchestrator = LearningOrchestrator(self.storage)

        p_models = mock.patch(
            "engine.agy_client.list_models",
            return_value=([{"id": "gemini-4-neon-high", "label": "Gemini 4 Neon (High)"}], True, ""),
        )
        p_usage = mock.patch(
            "engine.agy_client.get_usage",
            return_value=([{"pool": "Gemini", "window": "Weekly", "remaining": "80%", "resetAt": ""}], True, ""),
        )
        p_models.start()
        p_usage.start()
        self.addCleanup(p_models.stop)
        self.addCleanup(p_usage.stop)

        self.server = LearnHarnessServer(
            storage=self.storage,
            orchestrator=self.orchestrator,
            static_dir=self.static_dir,
            host="127.0.0.1",
            port=0,
        )
        self.server.start()
        self.addCleanup(self.server.shutdown)

    def _request(
        self,
        method: str,
        path: str,
        body: dict | None = None,
    ) -> tuple[int, dict[str, str], bytes]:
        url = f"{self.server.base_url}{path}"
        data = None
        headers: dict[str, str] = {}
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = Request(url, data=data, headers=headers, method=method)
        try:
            with urlopen(req, timeout=5.0) as resp:
                return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read()
        except HTTPError as err:
            return err.code, {k.lower(): v for k, v in err.headers.items()}, err.read()

    def _json(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
        status, _hdrs, raw = self._request(method, path, body=body)
        return status, json.loads(raw.decode("utf-8"))

    def test_loopback_enforcement(self) -> None:
        with self.assertRaises(ValueError):
            LearnHarnessServer(self.storage, self.orchestrator, host="0.0.0.0", port=0)

    def test_health_and_bootstrap(self) -> None:
        st, health = self._json("GET", "/api/health")
        self.assertEqual(st, 200)
        self.assertTrue(health["ok"])
        self.assertTrue(health["webDistReady"])
        self.assertIn("agyBinary", health)
        self.assertIn("codegraphBinary", health)

        # Wait briefly for background agy probe to populate cached state
        deadline = time.monotonic() + 2.0
        boot = {}
        while time.monotonic() < deadline:
            st, boot = self._json("GET", "/api/bootstrap")
            self.assertEqual(st, 200)
            if boot.get("agyReady"):
                break
            time.sleep(0.02)

        for key in ("chats", "practiceSets", "graph", "settings", "renderSettings", "models", "usage", "jobs", "agyReady", "runningChatIds"):
            self.assertIn(key, boot)
        self.assertTrue(boot["agyReady"])
        self.assertGreaterEqual(len(boot["chats"]), 1)

    def test_chats_crud_and_invalid_ids(self) -> None:
        def fake_stream(prompt: str, on_delta=None, **kwargs):
            if on_delta:
                on_delta("Hello ")
                on_delta("learner.")
            return agy_client.AgyTurnResult(
                ok=True,
                response="Hello learner.",
                conversation_id="conv_1",
                usage={"input_tokens": 10, "output_tokens": 5},
            )

        with mock.patch("engine.agy_client.run_prompt_stream", side_effect=fake_stream):
            events_seen: list[tuple[str, dict, bool]] = []
            orig_publish = self.server.broker.publish

            def spy_publish(event_name: str, data: dict) -> None:
                if event_name == "chat_updated":
                    cid_evt = data.get("chatId")
                    running = self.orchestrator.is_turn_running(cid_evt) if cid_evt else False
                    events_seen.append((event_name, data, running))
                orig_publish(event_name, data)

            with mock.patch.object(self.server.broker, "publish", side_effect=spy_publish):
                st, created = self._json("POST", "/api/chats", {"topic": "Linear Independence", "effort": "high"})
            self.assertEqual(st, 201)
            self.assertTrue(created.get("isRunning"))
            chat = created["chat"]
            cid = chat["id"]
            self.assertEqual(chat["title"], "Linear Independence")
            self.assertTrue(any(ev[1].get("chatId") == cid and ev[2] is True for ev in events_seen))

            # Wait for background turn to finish
            deadline = time.monotonic() + 3.0
            while time.monotonic() < deadline:
                st, got = self._json("GET", f"/api/chats/{cid}")
                self.assertEqual(st, 200)
                if not got["isRunning"] and len(got["chat"]["messages"]) >= 2:
                    break
                time.sleep(0.02)

            self.assertGreaterEqual(len(got["chat"]["messages"]), 2)

            # PATCH chat
            st, patched = self._json(
                "PATCH",
                f"/api/chats/{cid}",
                {"title": "Vector Subspaces", "modelId": "gemini-4-carbon-low", "effort": "low", "repoPath": str(self.repo_dir)},
            )
            self.assertEqual(st, 200)
            self.assertEqual(patched["chat"]["title"], "Vector Subspaces")
            self.assertEqual(patched["chat"]["settings"]["model"]["id"], "gemini-4-carbon-low")
            self.assertEqual(patched["chat"]["settings"]["thinkingLevel"], "low")
            self.assertEqual(patched["chat"]["repoPath"], str(self.repo_dir))

            # DELETE chat
            st, deleted = self._json("DELETE", f"/api/chats/{cid}")
            self.assertEqual(st, 200)
            self.assertTrue(deleted["ok"])

            st, _ = self._json("GET", f"/api/chats/{cid}")
            self.assertEqual(st, 404)

        # Invalid IDs rejected with 400
        for bad in ("bad$id", "a" * 65):
            st, _ = self._json("GET", f"/api/chats/{bad}")
            self.assertEqual(st, 400)
        st, _ = self._json("DELETE", "/api/graph/targets/bad!target")
        self.assertEqual(st, 400)
        st, _ = self._json("POST", "/api/jobs/bad$job/abort", {})
        self.assertEqual(st, 400)
        st, _ = self._json("POST", "/api/practice/bad$set/grade", {"problemId": "q1", "answer": "x"})
        self.assertEqual(st, 400)

    def test_answer_updates_tool_part_without_raw_user_bubble(self) -> None:
        chat = {
            "id": "chat_quiz1",
            "title": "Quiz Session",
            "kind": "teach",
            "createdAt": "2026-12-05T00:00:00Z",
            "updatedAt": "2026-12-05T00:00:00Z",
            "agyConversationId": "conv_existing",
            "agyLastPhase": "teach",
            "agyLastPlanVersion": 0,
            "repoPath": "",
            "settings": {"model": {"provider": "antigravity-cli", "id": "gemini-4-neon-high"}, "thinkingLevel": "medium"},
            "usage": {"inputTokens": 0, "outputTokens": 0},
            "planTree": {"nodes": [], "edges": [], "version": 0},
            "messages": [
                {"id": "m0", "role": "user", "createdAt": "10:00", "parts": [{"type": "text", "text": "Teach me"}]},
                {
                    "id": "m1",
                    "role": "assistant",
                    "createdAt": "10:00",
                    "parts": [
                        {"type": "probe_done", "text": ""},
                        {
                            "type": "tool-quiz",
                            "toolCallId": "call_q1",
                            "state": "input-available",
                            "input": {
                                "question": "2+2?",
                                "options": [{"label": "4", "value": "4"}],
                                "correctAnswer": "4",
                            },
                        },
                    ],
                },
            ],
        }
        self.storage.save_chat(chat)

        seen_prompts: list[str] = []

        def fake_stream(prompt: str, **kwargs):
            seen_prompts.append(prompt)
            return agy_client.AgyTurnResult(ok=True, response="Well reasoned!", conversation_id="conv_existing")

        with mock.patch("engine.agy_client.run_prompt_stream", side_effect=fake_stream):
            events_seen: list[tuple[str, dict, bool]] = []
            orig_publish = self.server.broker.publish

            def spy_publish(event_name: str, data: dict) -> None:
                if event_name == "chat_updated":
                    cid_evt = data.get("chatId")
                    running = self.orchestrator.is_turn_running(cid_evt) if cid_evt else False
                    events_seen.append((event_name, data, running))
                orig_publish(event_name, data)

            with mock.patch.object(self.server.broker, "publish", side_effect=spy_publish):
                st, resp = self._json(
                    "POST",
                    "/api/chats/chat_quiz1/answer",
                    {
                        "toolCallId": "call_q1",
                        "verdict": {"verdict": "correct", "selected": ["4"], "confidence": 90, "thinking": "Basic sum"},
                    },
                )
            self.assertEqual(st, 200)
            self.assertTrue(resp.get("isRunning"))
            self.assertTrue(any(ev[1].get("chatId") == "chat_quiz1" and ev[2] is True for ev in events_seen))
            # Tool part immediately saved as output-available
            quiz_part = resp["chat"]["messages"][1]["parts"][1]
            self.assertEqual(quiz_part["state"], "output-available")
            self.assertEqual(quiz_part["output"]["verdict"], "correct")

            deadline = time.monotonic() + 3.0
            while time.monotonic() < deadline:
                st, got = self._json("GET", "/api/chats/chat_quiz1")
                if not got["isRunning"] and len(got["chat"]["messages"]) == 3:
                    break
                time.sleep(0.02)

        saved = self.storage.get_chat("chat_quiz1")
        assert saved is not None
        user_msgs = [m for m in saved["messages"] if m.get("role") == "user"]
        self.assertEqual(len(user_msgs), 1)
        self.assertEqual(len(seen_prompts), 1)
        self.assertIn("toolCallId=call_q1", seen_prompts[0])

    def test_graph_positions_relayout_and_settings_clamps(self) -> None:
        st, graph = self._json("GET", "/api/graph")
        self.assertEqual(st, 200)
        self.assertIn("view", graph)
        self.assertIn("positions", graph)
        self.assertIn("renderSettings", graph)

        st, pos_res = self._json("PUT", "/api/graph/positions", {"positions": {"n_test": {"x": 12.5, "y": -4.0}}})
        self.assertEqual(st, 200)
        self.assertTrue(pos_res["ok"])
        self.assertEqual(self.storage.get_positions()["n_test"], {"x": 12.5, "y": -4.0})

        st, rel = self._json("POST", "/api/graph/relayout", {})
        self.assertEqual(st, 200)
        self.assertIn("positions", rel)
        self.assertIn("view", rel)

        st, saved_cfg = self._json(
            "PUT",
            "/api/settings",
            {
                "settings": {
                    "version": 1,
                    "graph": {"extractionChunkTokens": 100},
                    "compaction": {"thresholdTokens": 1000},
                    "appearance": {"proseFontSize": 99},
                },
                "renderSettings": {"sizeUnits": "world", "nodeSize": 2.2},
            },
        )
        self.assertEqual(st, 200)
        self.assertEqual(saved_cfg["settings"]["graph"]["extractionChunkTokens"], EXTRACTION_CHUNK_TOKENS_FLOOR)
        self.assertEqual(saved_cfg["settings"]["compaction"]["thresholdTokens"], COMPACTION_THRESHOLD_FLOOR)
        self.assertEqual(saved_cfg["settings"]["appearance"]["proseFontSize"], 24)
        self.assertEqual(saved_cfg["renderSettings"]["nodeSize"], 2.0)

    def test_codegraph_status_and_explore_fallback(self) -> None:
        st, status = self._json("POST", "/api/codegraph/status", {"repoPath": str(self.repo_dir)})
        self.assertEqual(st, 200)
        self.assertTrue(status["ok"])
        self.assertFalse(status["indexed"])

        st, exp = self._json(
            "POST",
            "/api/codegraph/explore",
            {"repoPath": str(self.repo_dir), "query": "compute_eigenvalues", "mode": "explore"},
        )
        self.assertEqual(st, 200)
        self.assertTrue(exp["ok"])
        self.assertEqual(exp["mode"], "fallback-scan")
        self.assertIn("compute_eigenvalues", exp["output"])
        self.assertIn("helper.py", exp["filesReferenced"])

    def test_practice_generate_and_grade(self) -> None:
        def fake_stream(prompt: str, **kwargs):
            if "Create 3 open-ended" in prompt:
                return agy_client.AgyTurnResult(
                    ok=True,
                    response='{"problems":[{"id":"q1","prompt":"Explain eigenvalues.","hint":"Ax=λx"}]}',
                )
            return agy_client.AgyTurnResult(
                ok=True,
                response='{"score":9,"maxScore":10,"justification":"Clear proof.","modelSolution":"Av = λv"}',
            )

        with mock.patch("engine.agy_client.run_prompt_stream", side_effect=fake_stream):
            st, gen = self._json(
                "POST",
                "/api/practice/generate",
                {"title": "Linear Algebra", "propositions": [{"name": "Eigenvalue", "statement": "Av = λv"}]},
            )
            self.assertEqual(st, 200)
            self.assertIn("jobId", gen)

            deadline = time.monotonic() + 3.0
            sets = []
            while time.monotonic() < deadline:
                st, plist = self._json("GET", "/api/practice")
                self.assertEqual(st, 200)
                sets = plist["practiceSets"]
                if sets:
                    break
                time.sleep(0.02)
            self.assertEqual(len(sets), 1)
            set_id = sets[0]["id"]

            st, graded = self._json(
                "POST",
                f"/api/practice/{set_id}/grade",
                {"problemId": "q1", "answer": "An eigenvector is scaled by λ."},
            )
            self.assertEqual(st, 200)
            self.assertEqual(graded["practiceSet"]["problems"][0]["grade"]["score"], 9)

    def test_static_serving_and_spa_fallback(self) -> None:
        st, hdrs, body = self._request("GET", "/")
        self.assertEqual(st, 200)
        self.assertIn("LearnHarness UI", body.decode("utf-8"))
        self.assertEqual(hdrs.get("cache-control"), "no-cache")

        st, hdrs, body = self._request("GET", "/assets/main.js")
        self.assertEqual(st, 200)
        self.assertIn("immutable", hdrs.get("cache-control", ""))
        self.assertIn("console.log", body.decode("utf-8"))

        # Missing asset returns 404, non-asset route falls back to index.html
        st, _hdrs, _ = self._request("GET", "/assets/missing.js")
        self.assertEqual(st, 404)

        st, _hdrs, body = self._request("GET", "/session/chat_123")
        self.assertEqual(st, 200)
        self.assertIn("LearnHarness UI", body.decode("utf-8"))

        # Unknown /api path returns 404 JSON, never HTML
        st, err = self._json("GET", "/api/does-not-exist")
        self.assertEqual(st, 404)
        self.assertIn("error", err)

        # Native picker falls back cleanly when headless
        st, pick = self._json("POST", "/api/pick-folder", {})
        self.assertEqual(st, 200)
        self.assertTrue(pick.get("unsupported"))

    def test_sse_events_receives_graph_updated(self) -> None:
        conn = http.client.HTTPConnection("127.0.0.1", self.server.port, timeout=5.0)
        self.addCleanup(conn.close)
        conn.request("GET", "/api/events")
        resp = conn.getresponse()
        self.assertEqual(resp.status, 200)
        self.assertIn("text/event-stream", resp.getheader("Content-Type", ""))

        # Trigger graph_updated event via relayout endpoint
        st, _ = self._json("POST", "/api/graph/relayout", {})
        self.assertEqual(st, 200)

        seen_lines: list[str] = []
        deadline = time.monotonic() + 3.0
        found_event = False
        while time.monotonic() < deadline:
            raw = resp.fp.readline()
            if not raw:
                break
            line = raw.decode("utf-8", errors="replace").strip()
            seen_lines.append(line)
            if line == "event: graph_updated":
                found_event = True
                break
        self.assertTrue(found_event, f"Did not receive graph_updated SSE event; saw: {seen_lines}")


if __name__ == "__main__":
    unittest.main()
