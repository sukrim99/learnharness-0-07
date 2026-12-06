"""Regression & feature tests for v0.7.1 audit improvements (T1, T3-T10, UX1, UX3, UX8, UX10, S3)."""

from __future__ import annotations

import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib import request

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from core.prompts import detect_language_and_tone_brief
from core.settings import resolve_settings, sanitize_user_settings
from engine import agy_client
from engine.orchestrator import LearningOrchestrator
from server.api import LearnHarnessServer
from store.fs_store import AppStorage


def _http_json(url: str, method: str = "GET", body: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if body is not None else {}
    req = request.Request(url, data=data, headers=headers, method=method)
    with request.urlopen(req, timeout=10) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


class TestAuditV071Improvements(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.storage = AppStorage(data_dir=self.root / "data", seed_if_empty=False)
        self.orch = LearningOrchestrator(self.storage)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def test_t8_settings_persists_prompts_plugins_autoextract_and_tonestyle(self) -> None:
        raw = {
            "general": {"toneStyle": "casual"},
            "graph": {"autoExtract": False},
            "plugins": {"drawingPad": False},
            "prompts": {"prober": "Custom concise prober"},
        }
        clean = sanitize_user_settings(raw)
        assert clean is not None
        self.assertEqual(clean["prompts"]["prober"], "Custom concise prober")
        self.assertFalse(clean["plugins"]["drawingPad"])
        self.assertFalse(clean["graph"]["autoExtract"])
        self.assertEqual(clean["general"]["toneStyle"], "casual")

        resolved = resolve_settings(raw)
        self.assertEqual(resolved["prompts"]["prober"], "Custom concise prober")
        self.assertFalse(resolved["plugins"]["drawingPad"])
        self.assertFalse(resolved["graph"]["autoExtract"])
        self.assertEqual(resolved["general"]["toneStyle"], "casual")

    def test_t1_t3_t4_ux1_auto_handoff_after_probe_done_and_isolated_cwd(self) -> None:
        chat = {
            "id": "chat_ux1",
            "title": "Statistika Dasar",
            "createdAt": "2026-12-06T00:00:00Z",
            "updatedAt": "2026-12-06T00:00:00Z",
            "messages": [],
            "planTree": {"nodes": [], "edges": [], "version": 0},
            "usage": {"inputTokens": 0, "outputTokens": 0},
        }
        self.storage.save_chat(chat)

        calls: list[dict] = []

        def fake_run(prompt, model="m", effort="e", conversation_id=None, cwd=None, **kwargs):
            calls.append({"prompt": prompt, "model": model, "effort": effort, "conv": conversation_id, "cwd": cwd})
            if len(calls) == 1:
                return agy_client.AgyTurnResult(
                    ok=True,
                    conversation_id="conv_1",
                    response='Oke, mulai ya.\n```lh-tool\n{"tool":"probe_done","goal":"Paham mean","strands":[{"name":"Mean","floor":"nol","ceiling":"dasar"}]}\n```',
                    usage={"input_tokens": 1200, "output_tokens": 150, "cache_read_tokens": 300},
                )
            return agy_client.AgyTurnResult(
                ok=True,
                conversation_id="conv_1",
                response='Ini peta belajarnya.\n```lh-tool\n{"tool":"plan_init","nodes":[{"id":"n1","title":"Konsep Mean"}],"edges":[]}\n```',
                usage={"input_tokens": 1400, "output_tokens": 220},
            )

        done_ev = threading.Event()
        with patch.object(agy_client, "run_prompt_stream", side_effect=fake_run):
            self.orch.run_chat_turn("chat_ux1", user_text="aku mau belajar statistika dasar dong", on_done=lambda ok, err: done_ev.set())
            self.assertTrue(done_ev.wait(timeout=5))

        # UX1: 2 hops executed automatically (probe_done -> immediate Teacher plan_init)
        self.assertEqual(len(calls), 2)
        # T1: non-repo session uses isolated empty cwd
        self.assertEqual(calls[0]["cwd"], agy_client.isolated_empty_cwd())
        # T3: hop 0 (probe) used cheap slot, hop 1 (plan/teach) used strong slot
        self.assertEqual(calls[0]["model"], "gemini-4-carbon-low")
        self.assertEqual(calls[1]["model"], "gemini-4-neon-high")
        # T4: hop 1 used delta prompt (no TRANSCRIPT SO FAR re-dump)
        self.assertNotIn("TRANSCRIPT SO FAR:", calls[1]["prompt"])

        updated = self.storage.get_chat("chat_ux1")
        assert updated is not None
        self.assertEqual(len(updated["planTree"]["nodes"]), 1)
        # T7: separated contextTokens & cacheReadTokens recorded
        self.assertEqual(updated["usage"]["contextTokens"], 1400)
        self.assertEqual(updated["usage"]["cacheReadTokens"], 300)

    def test_t6_auto_compaction_resets_conversation_when_threshold_exceeded(self) -> None:
        self.storage.save_settings({"compaction": {"thresholdTokens": 32_000}})
        chat = {
            "id": "chat_cmp",
            "title": "Long Session",
            "createdAt": "2026-12-06T00:00:00Z",
            "updatedAt": "2026-12-06T00:00:00Z",
            "agyConversationId": "old_conv_123",
            "messages": [],
            "planTree": {"nodes": [], "edges": [], "version": 0},
            "usage": {"inputTokens": 40_000, "outputTokens": 2000, "contextTokens": 35_000},
        }
        self.storage.save_chat(chat)

        seen_conv_ids: list[str | None] = []

        def fake_run(prompt, conversation_id=None, **kwargs):
            seen_conv_ids.append(conversation_id)
            return agy_client.AgyTurnResult(ok=True, conversation_id="fresh_conv_999", response="Fresh context.", usage={"input_tokens": 2000, "output_tokens": 100})

        done_ev = threading.Event()
        with patch.object(agy_client, "run_prompt_stream", side_effect=fake_run):
            self.orch.run_chat_turn("chat_cmp", user_text="lanjut", on_done=lambda ok, err: done_ev.set())
            self.assertTrue(done_ev.wait(timeout=5))

        self.assertEqual(seen_conv_ids[0], None)
        updated = self.storage.get_chat("chat_cmp")
        assert updated is not None
        self.assertEqual(updated["agyConversationId"], "fresh_conv_999")
        self.assertEqual(updated["compactionCount"], 1)

    def test_t9_and_t5_extractor_uses_custom_prompt_and_skips_auditor_when_no_similar_nodes(self) -> None:
        self.storage.save_settings({"prompts": {"extractor": "CUSTOM_EXTRACTOR_HEADER"}})
        prompts_seen: list[str] = []

        def fake_run(prompt, **kwargs):
            prompts_seen.append(prompt)
            return agy_client.AgyTurnResult(
                ok=True,
                response='{"propositions":[{"id":"p1","name":"Quantum Tunneling","statement":"Particles pass barriers."}],"chains":[]}',
                usage={"input_tokens": 500, "output_tokens": 100},
            )

        with patch.object(agy_client, "run_prompt_stream", side_effect=fake_run):
            self.orch._extract_text_into_graph("src_1", "Quantum tunneling note", [], threading.Event())

        self.assertEqual(len(prompts_seen), 1)  # Stage 2 Auditor skipped (0 similar nodes)
        self.assertIn("CUSTOM_EXTRACTOR_HEADER", prompts_seen[0])

    def test_t10_extract_file_endpoint_and_ux8_flashcards_edit_undo(self) -> None:
        note_path = self.root / "sample.md"
        note_path.write_text("# Linear Algebra\n\nEigenvectors stay on their span.", encoding="utf-8")

        static_dir = self.root / "dist"
        static_dir.mkdir(parents=True, exist_ok=True)
        (static_dir / "index.html").write_text("<html></html>", encoding="utf-8")

        srv = LearnHarnessServer(self.storage, self.orch, static_dir=static_dir, port=0)
        srv.start()
        try:
            # T10: /api/notes/extract-file calls import_text_into_graph cleanly (no AttributeError)
            with patch.object(self.orch, "import_text_into_graph", return_value="job_test") as mock_imp:
                code, res = _http_json(
                    f"{srv.base_url}/api/notes/extract-file",
                    method="POST",
                    body={"path": str(note_path), "importToGraph": True},
                )
                self.assertEqual(code, 200)
                self.assertEqual(res["count"], 1)
                mock_imp.assert_called_once()

            # UX8: create -> edit -> review -> undo flashcard
            _, created = _http_json(
                f"{srv.base_url}/api/flashcards",
                method="POST",
                body={"front": "What is PCA?", "back": "Dimensionality reduction", "deck": "ML"},
            )
            cid = created["card"]["id"]
            orig_reps = created["card"]["reps"]

            _, edited = _http_json(
                f"{srv.base_url}/api/flashcards/{cid}",
                method="PATCH",
                body={"front": "What is PCA (edited)?"},
            )
            self.assertEqual(edited["card"]["front"], "What is PCA (edited)?")

            _, reviewed = _http_json(
                f"{srv.base_url}/api/flashcards/{cid}/review",
                method="POST",
                body={"rating": 3},
            )
            self.assertEqual(reviewed["card"]["reps"], orig_reps + 1)

            _, undone = _http_json(
                f"{srv.base_url}/api/flashcards/{cid}/undo",
                method="POST",
                body={},
            )
            self.assertEqual(undone["card"]["reps"], orig_reps)
        finally:
            srv.shutdown()

    def test_ux10_language_and_tone_detector_zero_llm(self) -> None:
        brief_id = detect_language_and_tone_brief(
            [{"role": "user", "parts": [{"type": "text", "text": "aku mau belajar regresi dong, gimana cara kerjanya?"}]}],
            tone_style="auto",
        )
        self.assertIn("Indonesian", brief_id)
        self.assertIn("santai", brief_id)

    def test_s3_storage_cache_returns_isolated_copies(self) -> None:
        self.storage.save_chat({"id": "c1", "title": "Original", "updatedAt": "2026-12-06T00:00:00Z"})
        c_a = self.storage.get_chat("c1")
        assert c_a is not None
        c_a["title"] = "MutatedInMemory"
        c_b = self.storage.get_chat("c1")
        assert c_b is not None
        self.assertEqual(c_b["title"], "Original")


if __name__ == "__main__":
    unittest.main()
