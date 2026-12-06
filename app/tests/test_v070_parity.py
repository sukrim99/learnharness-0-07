"""End-to-end verification tests for LearnHarness v0.7.0 parity + security hardening (preserving local agy)."""

from __future__ import annotations

import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock
from urllib import error as urlerror
from urllib import request as urlrequest

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from core.flashcards import create_flashcard, preview_intervals, schedule_fsrs6
from core.pdf_obsidian import collect_extractable_files, export_graph_to_markdown, extract_text_from_file
from core.prompts import DEFAULT_PROMPTS, resolve_prompts
from core.session_filters import matches_session_filter
from engine.agy_client import AgyTurnResult
from engine.orchestrator import LearningOrchestrator
from server.api import LearnHarnessServer
from store.fs_store import AppStorage


class TestV070ParityAndSecurity(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.data_dir = Path(self._tmp.name)
        self.storage = AppStorage(data_dir=self.data_dir, seed_if_empty=True)
        self.orchestrator = LearningOrchestrator(self.storage)
        self.server = LearnHarnessServer(self.storage, self.orchestrator, host="127.0.0.1", port=0)
        self.server.start()
        self.base = self.server.base_url

    def tearDown(self) -> None:
        self.server.shutdown()
        self._tmp.cleanup()

    def _req(
        self,
        method: str,
        path: str,
        body: dict | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        hdrs = {"Content-Type": "application/json"} if data is not None else {}
        if headers:
            hdrs.update(headers)
        req = urlrequest.Request(f"{self.base}{path}", data=data, headers=hdrs, method=method)
        try:
            with urlrequest.urlopen(req, timeout=10) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urlerror.HTTPError as exc:
            return exc.code, json.loads(exc.read().decode("utf-8"))

    def test_fsrs6_scheduling_and_api_review_flow(self) -> None:
        card = create_flashcard("What is an eigenvalue?", "Scalar lambda such that Av = lambda v", deck="Linear Algebra")
        previews = preview_intervals(card)
        self.assertEqual(set(previews.keys()), {1, 2, 3, 4})

        after_good = schedule_fsrs6(card, 3)
        self.assertEqual(after_good["state"], "review")
        self.assertGreaterEqual(after_good["intervalDays"], 1)
        self.assertEqual(after_good["reps"], 1)

        # API generate from seeded graph + review
        st, gen = self._req("POST", "/api/flashcards/generate", {"limit": 5})
        self.assertEqual(st, 200)
        self.assertGreater(gen["added"], 0)
        cid = gen["cards"][0]["id"]

        st2, rev = self._req("POST", f"/api/flashcards/{cid}/review", {"rating": 3})
        self.assertEqual(st2, 200)
        self.assertEqual(rev["card"]["reps"], 1)

    def test_editable_prompts_api_and_reset(self) -> None:
        st, initial = self._req("GET", "/api/prompts")
        self.assertEqual(st, 200)
        self.assertIn("prober", initial["defaults"])

        custom_teacher = "Custom Socratic Teacher using everyday analogies."
        st2, updated = self._req("PUT", "/api/prompts", {"prompts": {"teacher": custom_teacher}})
        self.assertEqual(st2, 200)
        self.assertEqual(updated["resolved"]["teacher"], custom_teacher)
        self.assertEqual(resolve_prompts(updated["overrides"])["teacher"], custom_teacher)

        st3, reset = self._req("POST", "/api/prompts/reset", {})
        self.assertEqual(st3, 200)
        self.assertEqual(reset["resolved"]["teacher"], DEFAULT_PROMPTS["teacher"])

    def test_shared_folders_and_folder_filtered_graph(self) -> None:
        chats = self.storage.list_chats()
        cid = chats[0]["id"]
        st, patched = self._req("PATCH", f"/api/chats/{cid}", {"folder": "UT Sains Data"})
        self.assertEqual(st, 200)
        self.assertEqual(patched["chat"]["folder"], "UT Sains Data")
        self.assertTrue(matches_session_filter(patched["chat"], "all", "", "UT Sains Data"))
        self.assertFalse(matches_session_filter(patched["chat"], "all", "", "Other Folder"))

        st2, f_res = self._req("GET", "/api/folders")
        self.assertEqual(st2, 200)
        self.assertIn("UT Sains Data", f_res["folders"])

        st3, g_res = self._req("GET", "/api/graph?folder=UT%20Sains%20Data")
        self.assertEqual(st3, 200)
        self.assertIn("view", g_res)

    def test_side_conversation_uses_local_agy_without_mutating_phase(self) -> None:
        chats = self.storage.list_chats()
        cid = chats[0]["id"]
        before_msg_count = len(chats[0].get("messages") or [])

        fake_res = AgyTurnResult(ok=True, response="Short side clarification about $Av = \\lambda v$.")
        with mock.patch("engine.agy_client.run_prompt_stream", return_value=fake_res) as mocked:
            st, res = self._req(
                "POST",
                f"/api/chats/{cid}/side",
                {"question": "Why must v be nonzero?", "citedText": "Av = lambda v"},
            )
            self.assertEqual(st, 200)
            self.assertTrue(mocked.called)
            self.assertIn("Short side clarification", res["entry"]["answer"])
            self.assertEqual(len(res["chat"]["messages"]), before_msg_count)
            self.assertEqual(len(res["chat"]["sideThreads"]), 1)

    def test_batch_extract_skips_dotdirs_and_obsidian_export(self) -> None:
        with tempfile.TemporaryDirectory() as vault:
            vp = Path(vault)
            (vp / ".obsidian").mkdir()
            (vp / ".obsidian" / "workspace.md").write_text("ignore me", encoding="utf-8")
            (vp / ".git").mkdir()
            (vp / ".git" / "notes.md").write_text("ignore me", encoding="utf-8")
            (vp / "kalkulus.md").write_text("# Turunan\nLimit selisih bagi.", encoding="utf-8")

            found = collect_extractable_files(vp)
            names = [p.name for p in found]
            self.assertEqual(names, ["kalkulus.md"])
            info = extract_text_from_file(found[0])
            self.assertEqual(info["kind"], "text")
            self.assertIn("Turunan", info["text"])

        st, exp = self._req("GET", "/api/graph/export-markdown")
        self.assertEqual(st, 200)
        self.assertIn("_MOC_LearnHarness.md", exp["files"])
        self.assertIn("[[", exp["moc"])

    def test_cross_origin_mutation_rejected(self) -> None:
        st, res = self._req(
            "POST",
            "/api/prompts/reset",
            {},
            headers={"Origin": "https://evil.example.com"},
        )
        self.assertEqual(st, 403)
        self.assertIn("Cross-origin", res["error"])


if __name__ == "__main__":
    unittest.main()
