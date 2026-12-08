"""Wave 4 tests: Python SSOT (S2) derived session fields, server quiz grading, and 3 learner personas."""

from __future__ import annotations

import http.client
import json
from pathlib import Path
import sys
import tempfile
import time
import unittest
from unittest import mock
from urllib.request import Request, urlopen

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from core.learner_profile import (
    apply_quiz_verdict_signal,
    apply_text_signal,
    default_global_profile,
    default_session_learner_state,
    render_adaptation_brief,
)
from engine import agy_client
from engine.orchestrator import LearningOrchestrator
from server.api import LearnHarnessServer
from store.fs_store import AppStorage


class TestWave4SsotAndPersonas(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        root = Path(self._tmp.name)
        self.storage = AppStorage(data_dir=root / "data", seed_if_empty=False)
        self.orchestrator = LearningOrchestrator(self.storage)

        p_models = mock.patch(
            "engine.agy_client.list_models",
            return_value=([{"id": "gemini-4-neon-high", "label": "Gemini 4 Neon (High)"}], True, ""),
        )
        p_usage = mock.patch("engine.agy_client.get_usage", return_value=([], True, ""))
        p_models.start()
        p_usage.start()
        self.addCleanup(p_models.stop)
        self.addCleanup(p_usage.stop)

        self.server = LearnHarnessServer(
            storage=self.storage,
            orchestrator=self.orchestrator,
            static_dir=None,
            host="127.0.0.1",
            port=0,
        )
        self.server.start()
        self.addCleanup(self.server.shutdown)

    def _json(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
        url = f"{self.server.base_url}{path}"
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        req = Request(url, data=data, headers=headers, method=method)
        with urlopen(req, timeout=5.0) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_s2_enriched_derived_fields_and_authoritative_quiz_grading(self) -> None:
        chat = {
            "id": "chat_s2_test",
            "title": "Eigenvalue Check",
            "folder": "",
            "kind": "teach",
            "createdAt": "2026-01-01T00:00:00Z",
            "updatedAt": "2026-01-01T00:00:00Z",
            "agyConversationId": "conv_s2",
            "planTree": {
                "version": 1,
                "nodes": [
                    {"id": "def-eig", "title": "Definition"},
                    {"id": "char-poly", "title": "Characteristic Polynomial"},
                ],
                "edges": [{"from": "def-eig", "to": "char-poly"}],
            },
            "messages": [
                {"id": "m1", "role": "user", "parts": [{"type": "text", "text": "Teach eigenvalues"}]},
                {
                    "id": "m2",
                    "role": "assistant",
                    "parts": [
                        {"type": "tool-probe_done", "toolCallId": "p1", "state": "output-available", "output": {"ok": True}},
                        {
                            "type": "tool-quiz",
                            "toolCallId": "q_s2",
                            "state": "input-available",
                            "input": {
                                "nodeId": "def-eig",
                                "question": "What does Av = kv mean?",
                                "options": [
                                    {"label": "Scaling only", "value": "scale"},
                                    {"label": "Rotation by 90 deg", "value": "rot"},
                                ],
                                "correctAnswer": "scale",
                            },
                        },
                    ],
                },
            ],
        }
        self.storage.save_chat(chat)

        st, boot = self._json("GET", "/api/bootstrap")
        self.assertEqual(st, 200)
        enriched = next(c for c in boot["chats"] if c["id"] == "chat_s2_test")
        self.assertEqual(enriched["derivedPhase"], "teach")
        self.assertEqual(enriched["derivedPlanOrder"], ["def-eig", "char-poly"])
        self.assertEqual(enriched["derivedPlanStatuses"]["def-eig"], "current")
        self.assertEqual(enriched["derivedPlanStatuses"]["char-poly"], "next")

        # Client sends tampered verdict="correct" despite wrong selected=["rot"]; server SSOT grades it incorrect.
        with mock.patch(
            "engine.agy_client.run_prompt_stream",
            return_value=agy_client.AgyTurnResult(ok=True, response="Let's check again.", conversation_id="conv_s2"),
        ):
            st, ans = self._json(
                "POST",
                "/api/chats/chat_s2_test/answer",
                {
                    "toolCallId": "q_s2",
                    "verdict": {"verdict": "correct", "selected": ["rot"], "confidence": 85, "thinking": "Guess"},
                },
            )
            self.assertEqual(st, 200)
            out = ans["chat"]["messages"][1]["parts"][1]["output"]
            self.assertEqual(out["verdict"], "incorrect")
            self.assertFalse(out["correct"])
            self.assertEqual(ans["chat"]["learnerState"]["highConfWrongCount"], 1)

            deadline = time.monotonic() + 2.0
            while time.monotonic() < deadline:
                _, got = self._json("GET", "/api/chats/chat_s2_test")
                if not got["isRunning"]:
                    break
                time.sleep(0.02)

        # Regression test: POST reset with `{}` body must drain unread request body on HTTP/1.1 keep-alive
        conn = http.client.HTTPConnection(self.server.host, self.server.port, timeout=5)
        try:
            conn.request("POST", "/api/learner-profile/reset", body="{}", headers={"Content-Type": "application/json"})
            r1 = conn.getresponse()
            r1.read()
            self.assertEqual(r1.status, 200)
            conn.request("GET", "/api/learner-profile")
            r2 = conn.getresponse()
            r2.read()
            self.assertEqual(r2.status, 200)
        finally:
            conn.close()

    def test_three_deterministic_learner_personas(self) -> None:
        # Persona 1: Beginner struggling (2x dont_know)
        p1 = default_global_profile()
        s1 = default_session_learner_state()
        for _ in range(2):
            p1, s1 = apply_quiz_verdict_signal(p1, s1, {"verdict": "dont_know", "dontKnow": True, "confidence": 0, "thinking": ""})
        self.assertEqual(s1["momentum"], "struggling")
        self.assertLess(p1["dimensions"]["masteryLevel"], 0.45)

        # Persona 2: Overconfident misconception (incorrect @ 85%)
        p2 = default_global_profile()
        s2 = default_session_learner_state()
        p2, s2 = apply_quiz_verdict_signal(
            p2,
            s2,
            {"verdict": "incorrect", "dontKnow": False, "confidence": 85, "thinking": "Always positive"},
            question="Determinant sign",
            node_id="det-sign",
        )
        self.assertEqual(s2["highConfWrongCount"], 1)
        self.assertEqual(p2["dimensions"]["feedbackStyle"], "socratic")
        self.assertGreaterEqual(len(p2["misconceptions"]), 1)

        # Persona 3: Fast technical codebase learner (ID + explicit requests)
        p3 = default_global_profile()
        s3 = default_session_learner_state()
        p3, s3 = apply_text_signal(p3, s3, "Aku mau belajar lebih cepat dan lebih teknis, kasih contoh kode aja")
        brief, fp = render_adaptation_brief(p3, s3)
        self.assertEqual(p3["dimensions"]["pacing"], "fast")
        self.assertGreater(p3["dimensions"]["jargonDensity"], 0.65)
        self.assertIn("[LEARNER ADAPTATION BRIEF]", brief)
        self.assertEqual(len(fp), 12)


if __name__ == "__main__":
    unittest.main()
