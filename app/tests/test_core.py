"""Comprehensive unit tests for LearnHarness domain core, Antigravity CLI parser, and CodeGraph bridge."""

from __future__ import annotations

from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from core.graph import (
    birth_session_partition,
    cascade_delete,
    derive_view,
    merge_findings,
    simplify_chains,
)
from core.layout import inference_depths, settle_layout
from core.phases import phase_at3, phase_timeline
from core.plan_tree import PlanTreeError, create_tree, derive_plan_statuses
from core.question_core import grade_quiz, quiz_input_problems, seeded_shuffle
from core.settings import (
    COMPACTION_THRESHOLD_FLOOR,
    EXTRACTION_CHUNK_TOKENS_FLOOR,
    NODE_SIZE_LADDER,
    resolve_settings,
    sanitize_render_settings,
    sanitize_user_settings,
    snap_to_ladder,
)
from engine import agy_client
from engine.agy_client import parse_models_output, parse_stream_json_line, parse_tool_blocks, parse_usage_output
from engine.codegraph_bridge import explore, find_codegraph_binary, query_symbols
from engine.orchestrator import LearningOrchestrator
from store.fs_store import AppStorage
from core.session_filters import matches_session_filter
from core.layout import compute_label_placements
from ui.theme import latex_to_unicode, truncate_text


class TestSettings(unittest.TestCase):
    def test_sanitize_clamps_and_preserves_unknown(self) -> None:
        raw = {
            "version": 1,
            "futureFeature": {"enabled": True},
            "graph": {"extractionChunkTokens": 120},
            "compaction": {"thresholdTokens": 5000},
            "appearance": {"proseFontSize": 99},
        }
        clean = sanitize_user_settings(raw)
        assert clean is not None
        self.assertEqual(clean["futureFeature"], {"enabled": True})
        self.assertEqual(clean["graph"]["extractionChunkTokens"], EXTRACTION_CHUNK_TOKENS_FLOOR)
        self.assertEqual(clean["compaction"]["thresholdTokens"], COMPACTION_THRESHOLD_FLOOR)
        self.assertEqual(clean["appearance"]["proseFontSize"], 24)

    def test_resolve_and_ladder_snap(self) -> None:
        self.assertEqual(snap_to_ladder(2.2, NODE_SIZE_LADDER), 2.0)
        rs = sanitize_render_settings({"sizeUnits": "world", "nodeSize": 3.1})
        self.assertEqual(rs["nodeSize"], 3.0)
        resolved = resolve_settings(None)
        self.assertEqual(resolved["graph"]["extractionChunkTokens"], 4096)


class TestPlanTreeAndPhases(unittest.TestCase):
    def test_dag_validation(self) -> None:
        tree = create_tree(
            [{"id": "a", "title": "A"}, {"id": "b", "title": "B"}],
            [{"from": "a", "to": "b"}],
        )
        self.assertEqual(len(tree["nodes"]), 2)
        with self.assertRaises(PlanTreeError):
            create_tree(
                [{"id": "a", "title": "A"}, {"id": "b", "title": "B"}],
                [{"from": "a", "to": "b"}, {"from": "b", "to": "a"}],
            )
        with self.assertRaises(PlanTreeError):
            create_tree([{"id": "a", "title": "A"}], [{"from": "a", "to": "a"}])

    def test_phases_and_plan_statuses(self) -> None:
        msgs = [
            {"id": "m0", "role": "user", "parts": [{"type": "text", "text": "hi"}]},
            {
                "id": "m1",
                "role": "assistant",
                "parts": [{"type": "tool-probe_done", "state": "output-available", "output": {"ok": True}}],
            },
            {
                "id": "m2",
                "role": "assistant",
                "parts": [{"type": "tool-quiz", "state": "input-available", "input": {"nodeId": "a"}}],
            },
        ]
        self.assertEqual(phase_at3(msgs), "teach")
        self.assertEqual(phase_timeline(msgs), ["probe", "plan", "teach"])
        tree = create_tree(
            [{"id": "a", "title": "A"}, {"id": "b", "title": "B"}, {"id": "c", "title": "C"}],
            [{"from": "a", "to": "b"}, {"from": "b", "to": "c"}],
        )
        st = derive_plan_statuses(tree, msgs)
        self.assertEqual(st["a"], "current")
        self.assertEqual(st["b"], "next")
        self.assertEqual(st["c"], "upcoming")


class TestQuestionCore(unittest.TestCase):
    def test_seeded_shuffle_and_grade(self) -> None:
        items = [{"label": "A", "value": "a"}, {"label": "B", "value": "b"}, {"label": "C", "value": "c"}]
        s1 = seeded_shuffle(items, "call_123")
        s2 = seeded_shuffle(items, "call_123")
        self.assertEqual(s1, s2)

        quiz = {
            "question": "Pick B",
            "options": items,
            "correctAnswer": "b",
        }
        self.assertEqual(quiz_input_problems(quiz), [])
        res_ok = grade_quiz(quiz, ["b"], confidence=80, thinking="Because B")
        self.assertTrue(res_ok["correct"])
        self.assertEqual(res_ok["verdict"], "correct")
        res_dk = grade_quiz(quiz, [], dont_know=True, confidence=10)
        self.assertEqual(res_dk["verdict"], "dont_know")


class TestGraphAndLayout(unittest.TestCase):
    def test_simplify_chains_and_cascade_delete(self) -> None:
        chains = [
            {"id": "arg_1", "premises": ["n_a", "n_b"], "conclusion": "n_x", "createdAt": "2026-01-01"},
            {"id": "arg_2", "premises": ["n_x", "n_c"], "conclusion": "n_y", "createdAt": "2026-01-02"},
            {"id": "arg_3", "premises": ["n_a", "n_b", "n_c"], "conclusion": "n_y", "createdAt": "2026-01-03"},
        ]
        kept, dropped = simplify_chains(chains)
        self.assertEqual(dropped, 1)
        self.assertEqual([c["id"] for c in kept], ["arg_1", "arg_2"])

        nodes = [
            {"id": "n_a", "name": "A", "statement": "A", "provenance": [{"chatId": "c1", "messageId": "m1"}]},
            {"id": "n_b", "name": "B", "statement": "B", "provenance": [{"chatId": "c1", "messageId": "m1"}]},
            {"id": "n_x", "name": "X", "statement": "X", "provenance": [{"chatId": "c1", "messageId": "m1"}]},
        ]
        kn, kc = cascade_delete("n_a", nodes, [chains[0]])
        self.assertEqual(len(kn), 2)
        self.assertEqual(kc, [])

    def test_merge_derive_and_layout(self) -> None:
        merged = merge_findings(
            source_id="chat_1",
            findings={
                "propositions": [
                    {"id": "p1", "name": "One", "statement": "Fact one"},
                    {"id": "p2", "name": "Two", "statement": "Fact two"},
                ],
                "chains": [{"premises": ["p1"], "conclusion": "p2"}],
            },
            verdicts={"links": []},
            existing_nodes_list=[],
            existing_chains_list=[],
            folded_at="2026-12-05T00:00:00Z",
        )
        self.assertEqual(len(merged["nodes"]), 2)
        self.assertEqual(len(merged["chains"]), 1)
        view = derive_view(merged["nodes"], merged["chains"], {"chat_1": "Session 1"})
        clusters = birth_session_partition(merged["nodes"], {"chat_1": "Session 1"})
        self.assertEqual(len(clusters), 1)
        pos = settle_layout(view["nodes"], view["edges"], view["clusters"], iterations=60)
        self.assertEqual(len(pos), 2)

        depths = inference_depths(
            [{"id": "a"}, {"id": "b"}, {"id": "c"}],
            [{"from": "a", "to": "b"}, {"from": "b", "to": "a"}, {"from": "b", "to": "c"}],
        )
        self.assertEqual(depths["a"], depths["b"])
        self.assertEqual(depths["c"], depths["b"] + 1)


class TestAgyAndCodeGraph(unittest.TestCase):
    def test_agy_parsers(self) -> None:
        models = parse_models_output("Fetching available models...\ngemini-4-neon-high\tGemini 4 Neon (High)\n")
        self.assertEqual(models[0]["id"], "gemini-4-neon-high")
        usage = parse_usage_output("Gemini Models\tWeekly Limit Remaining\t58%\t2026-12-08T12:52:21Z\n")
        self.assertEqual(usage[0]["remaining"], "58%")
        ev = parse_stream_json_line('{"event":"result","result":{"status":"SUCCESS","response":"hello"}}')
        self.assertIsNotNone(ev)
        prose, calls = parse_tool_blocks('Hello world.\n```lh-tool\n{"tool":"codegraph_explore","query":"layout"}\n```')
        self.assertEqual(prose, "Hello world.")
        self.assertEqual(calls[0]["tool"], "codegraph_explore")

    def test_codegraph_explore_and_fallback(self) -> None:
        repo_root = str(APP_DIR.parent)
        res = explore(repo_root, "settle_layout")
        self.assertTrue(res.ok)
        self.assertIn("settle_layout", res.output)
        qres = query_symbols(repo_root, "merge_findings")
        self.assertTrue(qres.ok)

    def test_storage_seed_isolation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = AppStorage(data_dir=Path(tmp), seed_if_empty=True)
            self.assertGreaterEqual(len(store.get_nodes()), 10)
            self.assertGreaterEqual(len(store.list_chats()), 1)


class TestImprovements(unittest.TestCase):
    def test_storage_rename_and_delete_cleans_coverage(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = AppStorage(data_dir=Path(tmp), seed_if_empty=False)
            store.save_chat({
                "id": "chat_1",
                "title": "Old Title",
                "kind": "teach",
                "createdAt": "2026-12-05T00:00:00Z",
                "updatedAt": "2026-12-05T00:00:00Z",
                "messages": [],
            })
            store.append_graph_delta(
                [],
                [],
                coverage_entries=[
                    {"chatId": "chat_1", "messageId": "m1", "fingerprint": "abc"},
                    {"chatId": "chat_2", "messageId": "m2", "fingerprint": "def"},
                ],
            )
            self.assertTrue(store.rename_chat("chat_1", "New Title"))
            renamed = store.get_chat("chat_1")
            assert renamed is not None
            self.assertEqual(renamed["title"], "New Title")

            self.assertTrue(store.delete_chat("chat_1"))
            self.assertIsNone(store.get_chat("chat_1"))
            cov = store.get_coverage()
            self.assertEqual(len(cov), 1)
            self.assertEqual(cov[0]["chatId"], "chat_2")

    def test_orchestrator_delta_prompt_and_hidden_answer(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = AppStorage(data_dir=Path(tmp), seed_if_empty=False)
            store.save_settings({
                "version": 1,
                "agent": {"codegraph": {"enabled": False, "defaultRepo": tmp}},
                "graph": {"enabled": False},
            })
            chat = {
                "id": "chat_delta",
                "title": "Eigenvalues",
                "kind": "teach",
                "createdAt": "2026-12-05T00:00:00Z",
                "updatedAt": "2026-12-05T00:00:00Z",
                "agyConversationId": None,
                "repoPath": tmp,
                "settings": {"model": {"provider": "antigravity-cli", "id": "gemini-4-neon-high"}, "thinkingLevel": "medium"},
                "usage": {"inputTokens": 0, "outputTokens": 0},
                "planTree": {"nodes": [], "edges": [], "version": 0},
                "messages": [],
            }
            store.save_chat(chat)
            orch = LearningOrchestrator(store)
            seen_prompts: list[str] = []

            def fake_stream(prompt: str, **kwargs):
                seen_prompts.append(prompt)
                return agy_client.AgyTurnResult(
                    ok=True,
                    response='Great question.\n```lh-tool\n{"tool":"codegraph_explore","query":"main"}\n```',
                    conversation_id="agy-conv-1",
                )

            with mock.patch("engine.agy_client.run_prompt_stream", side_effect=fake_stream):
                with mock.patch("engine.codegraph_bridge.explore") as cg_mock:
                    ev1 = threading.Event()
                    orch.run_chat_turn("chat_delta", user_text="Teach me eigenvalues", on_done=lambda *_a: ev1.set())
                    self.assertTrue(ev1.wait(5.0))
                    cg_mock.assert_not_called()

                    ev2 = threading.Event()
                    orch.run_chat_turn(
                        "chat_delta",
                        user_text=None,
                        turn_input="Learner answered toolCallId=c1: verdict=correct",
                        on_done=lambda *_a: ev2.set(),
                    )
                    self.assertTrue(ev2.wait(5.0))

            self.assertEqual(len(seen_prompts), 2)
            self.assertIn("TRANSCRIPT SO FAR:", seen_prompts[0])
            self.assertNotIn("TRANSCRIPT SO FAR:", seen_prompts[1])
            self.assertIn("Learner answered toolCallId=c1", seen_prompts[1])

            saved = store.get_chat("chat_delta")
            assert saved is not None
            user_texts = [
                p.get("text", "")
                for m in saved["messages"]
                if m.get("role") == "user"
                for p in m.get("parts", [])
            ]
            self.assertEqual(user_texts, ["Teach me eigenvalues"])

    def test_agy_timeout_enforced_without_cancel_event(self) -> None:
        real_popen = subprocess.Popen

        def fake_popen(cmd, **kwargs):
            return real_popen(
                [sys.executable, "-u", "-c", "import time; time.sleep(10)"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
            )

        with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"):
            with mock.patch("engine.agy_client.subprocess.Popen", side_effect=fake_popen):
                t0 = time.monotonic()
                res = agy_client.run_prompt_stream("hello", cancel_event=None, timeout_seconds=1)
                elapsed = time.monotonic() - t0
        self.assertFalse(res.ok)
        self.assertIn("timed out", res.error.lower())
        self.assertLess(elapsed, 5.0)

    def test_import_text_chunking(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = AppStorage(data_dir=Path(tmp), seed_if_empty=False)
            store.save_settings({"version": 1, "graph": {"enabled": True, "extractionChunkTokens": 600}})
            orch = LearningOrchestrator(store)
            big_para = " ".join(["Proposition about vector spaces and linear independence."] * 25)
            long_text = "\n\n".join([big_para for _ in range(10)])  # >13,000 chars

            calls: list[str] = []

            def fake_stream(prompt: str, **kwargs):
                calls.append(prompt)
                return agy_client.AgyTurnResult(ok=True, response='{"propositions":[],"chains":[]}')

            with mock.patch("engine.agy_client.run_prompt_stream", side_effect=fake_stream):
                jid = orch.import_text_into_graph("src_big", "Big Notes", long_text)
                deadline = time.monotonic() + 5.0
                while time.monotonic() < deadline:
                    jobs = {j["id"]: j for j in orch.list_jobs()}
                    if jobs.get(jid, {}).get("status") != "running":
                        break
                    time.sleep(0.05)

            self.assertGreaterEqual(len(calls), 3)

    def test_latex_superscripts_and_truncate(self) -> None:
        self.assertEqual(latex_to_unicode("x^2 + n^{k+1}"), "x² + nᵏ⁺¹")
        self.assertEqual(truncate_text("Expected Value & Estimators", 15), "Expected Value…")
        self.assertEqual(truncate_text("Short", 15), "Short")

    def test_label_collision_avoidance(self) -> None:
        items = [
            {"id": "a", "sx": 100.0, "sy": 100.0, "label": "Alpha Node", "node_r": 4.0, "priority": 5.0, "force": False},
            {"id": "b", "sx": 102.0, "sy": 102.0, "label": "Beta Node", "node_r": 4.0, "priority": 3.0, "force": False},
            {"id": "c", "sx": 101.0, "sy": 101.0, "label": "Hovered Node", "node_r": 4.0, "priority": 1.0, "force": True},
        ]
        placed = compute_label_placements(items)
        placed_ids = {p["id"] for p in placed}
        self.assertIn("c", placed_ids)
        # Check non-forced placed labels don't overlap each other
        non_forced = [p for p in placed if not p["force"]]
        if len(non_forced) >= 2:
            b0, b1 = non_forced[0]["box"], non_forced[1]["box"]
            self.assertTrue(b0[2] <= b1[0] or b1[2] <= b0[0] or b0[3] <= b1[1] or b1[3] <= b0[1])

    def test_sidebar_filter_matching(self) -> None:
        self.assertTrue(matches_session_filter("teach", "TEACHING"))
        self.assertFalse(matches_session_filter("teach", "PRACTICE"))
        self.assertTrue(matches_session_filter("practice", "PRACTICE"))
        self.assertTrue(matches_session_filter("teach", "ALL"))


if __name__ == "__main__":
    unittest.main()
