"""Unit tests for Wave 1 runtime workspace isolation and dedicated agent routing."""

from __future__ import annotations

import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest import mock

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from core.settings import resolve_settings, sanitize_user_settings
from engine import agy_client
from engine.orchestrator import LearningOrchestrator
from store.fs_store import AppStorage


class _FakeProc:
    def __init__(self, stdout_lines: list[str], stderr_lines: list[str], returncode: int) -> None:
        self.stdout = io.StringIO("".join(stdout_lines))
        self.stderr = io.StringIO("".join(stderr_lines))
        self._rc = returncode

    def poll(self) -> int | None:
        return self._rc

    def wait(self, timeout: float | None = None) -> int:
        return self._rc

    def terminate(self) -> None:
        pass

    def kill(self) -> None:
        pass


class RuntimeAgentsTests(unittest.TestCase):
    def test_settings_learning_tools_sanitize_and_resolve(self) -> None:
        defaults = resolve_settings(None)
        self.assertEqual(
            defaults["agent"]["learningTools"],
            {"docsLookup": True, "obsidianReadOnly": False, "obsidianVaultPath": ""},
        )

        clean = sanitize_user_settings({
            "version": 1,
            "agent": {
                "learningTools": {
                    "docsLookup": "not-a-bool",
                    "obsidianReadOnly": True,
                    "obsidianVaultPath": "  D:\\Notes\\Vault  ",
                    "extraUnknown": 123,
                }
            },
        })
        assert clean is not None
        self.assertEqual(
            clean["agent"]["learningTools"],
            {"obsidianReadOnly": True, "obsidianVaultPath": "D:\\Notes\\Vault"},
        )

        resolved = resolve_settings({
            "agent": {
                "learningTools": {
                    "docsLookup": False,
                    "obsidianReadOnly": True,
                    "obsidianVaultPath": "  D:\\Obsidian\\Study  ",
                }
            }
        })
        self.assertEqual(
            resolved["agent"]["learningTools"],
            {"docsLookup": False, "obsidianReadOnly": True, "obsidianVaultPath": "D:\\Obsidian\\Study"},
        )

    def test_prepare_runtime_workspace_creates_git_syncs_files_and_toggles_mcp(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            fake_home = root / "home"
            fake_bundled = root / "bundled" / ".agents"
            ws_dir = root / "ws"

            # Global customizations that should be excluded (except lh-rt-* / lh-app-*)
            (fake_home / ".gemini" / "config" / "plugins" / "dev-plugin").mkdir(parents=True)
            (fake_home / ".gemini" / "config" / "plugins" / "lh-app-ignored").mkdir(parents=True)
            (fake_home / ".gemini" / "config" / "skills" / "skill-a").mkdir(parents=True)
            (fake_home / ".agents" / "skills" / "skill-b").mkdir(parents=True)
            (fake_home / ".agents" / "skills" / "lh-rt-helper").mkdir(parents=True)
            (fake_home / ".gemini" / "config" / "agents").mkdir(parents=True)
            (fake_home / ".gemini" / "config" / "agents" / "dev-agent.md").write_text("# dev", encoding="utf-8")
            (fake_home / ".gemini" / "config" / "agents" / "lh-app-prober.md").write_text("# rt", encoding="utf-8")

            # Bundled runtime agents & skills
            (fake_bundled / "agents").mkdir(parents=True)
            (fake_bundled / "skills" / "lh-study").mkdir(parents=True)
            (fake_bundled / "skills" / "lh-study" / "SKILL.md").write_text("study skill", encoding="utf-8")
            (fake_bundled / "agents" / "lh-app-prober.md").write_text("---\nname: lh-app-prober\n---\nProber", encoding="utf-8")
            (fake_bundled / "agents" / "lh-app-teacher.md").write_text(
                "---\n"
                "name: lh-app-teacher\n"
                "inheritMcp: false\n"
                "mcpServers:\n"
                "  - name: placeholder\n"
                "    command: echo\n"
                "tools:\n"
                "  - read_file\n"
                "---\n"
                "Teacher body\n",
                encoding="utf-8",
            )

            # Stale files in target workspace should be replaced
            (ws_dir / ".agents" / "agents").mkdir(parents=True)
            (ws_dir / ".agents" / "agents" / "stale-agent.md").write_text("stale", encoding="utf-8")
            (ws_dir / ".agents" / "skills" / "stale-skill").mkdir(parents=True)
            (ws_dir / ".agents" / "skills" / "stale-skill" / "SKILL.md").write_text("stale", encoding="utf-8")

            with mock.patch("pathlib.Path.home", return_value=fake_home), mock.patch.object(
                agy_client, "_bundled_runtime_agents_dir", return_value=fake_bundled
            ):
                # 1. Default learning_tools=None -> docsLookup=True, obsidianReadOnly=False
                out_path = agy_client.prepare_runtime_workspace(learning_tools=None, base_dir=ws_dir)
                self.assertEqual(out_path, ws_dir)
                self.assertTrue((ws_dir / ".git").is_dir())
                self.assertEqual(
                    (ws_dir / ".git" / "HEAD").read_text(encoding="utf-8"),
                    "ref: refs/heads/main\n",
                )
                self.assertFalse((ws_dir / ".agents" / "agents" / "stale-agent.md").exists())
                self.assertFalse((ws_dir / ".agents" / "skills" / "stale-skill").exists())
                self.assertTrue((ws_dir / ".agents" / "agents" / "lh-app-prober.md").is_file())
                self.assertTrue((ws_dir / ".agents" / "skills" / "lh-study" / "SKILL.md").is_file())

                self.assertEqual(
                    json.loads((ws_dir / ".agents" / "plugins.json").read_text(encoding="utf-8")),
                    {"exclude": ["dev-plugin"]},
                )
                self.assertEqual(
                    json.loads((ws_dir / ".agents" / "skills.json").read_text(encoding="utf-8")),
                    {"exclude": ["skill-a", "skill-b"]},
                )
                self.assertEqual(
                    json.loads((ws_dir / ".agents" / "agents.json").read_text(encoding="utf-8")),
                    {"exclude": ["dev-agent"]},
                )

                teacher_default = (ws_dir / ".agents" / "agents" / "lh-app-teacher.md").read_text(encoding="utf-8")
                self.assertIn("mcpServers:", teacher_default)
                self.assertIn("lh-context7", teacher_default)
                self.assertIn("lh-fetch-docs", teacher_default)
                self.assertNotIn("lh-obsidian-vault", teacher_default)
                self.assertNotIn("placeholder", teacher_default)

                # 2. docsLookup=False, obsidianReadOnly=True with vault path
                agy_client.prepare_runtime_workspace(
                    learning_tools={"docsLookup": False, "obsidianReadOnly": True, "obsidianVaultPath": r"D:\Vault\Study"},
                    base_dir=ws_dir,
                )
                teacher_obs = (ws_dir / ".agents" / "agents" / "lh-app-teacher.md").read_text(encoding="utf-8")
                self.assertIn("mcpServers:", teacher_obs)
                self.assertNotIn("lh-context7", teacher_obs)
                self.assertNotIn("lh-fetch-docs", teacher_obs)
                self.assertIn("lh-obsidian-vault", teacher_obs)
                self.assertIn("OBSIDIAN_VAULT_PATH", teacher_obs)
                self.assertIn("OBSIDIAN_READ_ONLY", teacher_obs)
                self.assertIn("D:\\\\Vault\\\\Study", teacher_obs)

                # 3. Both disabled -> 0 MCPs (mcpServers removed)
                agy_client.prepare_runtime_workspace(
                    learning_tools={"docsLookup": False, "obsidianReadOnly": False, "obsidianVaultPath": r"D:\Vault\Study"},
                    base_dir=ws_dir,
                )
                teacher_none = (ws_dir / ".agents" / "agents" / "lh-app-teacher.md").read_text(encoding="utf-8")
                self.assertNotIn("mcpServers:", teacher_none)
                self.assertIn("tools:", teacher_none)
                self.assertIn("Teacher body", teacher_none)

    def test_run_prompt_stream_passes_agent_and_falls_back_on_unsupported(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cwd_dir = Path(tmp)
            (cwd_dir / ".agents" / "agents").mkdir(parents=True)
            (cwd_dir / ".agents" / "agents" / "lh-app-teacher.md").write_text("# teacher", encoding="utf-8")

            seen_cmds: list[list[str]] = []

            def fake_popen_fallback(cmd, **kwargs):
                seen_cmds.append(list(cmd))
                if "--agent" in cmd:
                    return _FakeProc([], ["error: unknown flag: --agent\n"], returncode=2)
                return _FakeProc(
                    [
                        json.dumps({"event": "init", "conversation_id": "conv_fb"}) + "\n",
                        json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": "Fallback ok", "conversation_id": "conv_fb"}}) + "\n",
                    ],
                    [],
                    returncode=0,
                )

            with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"), mock.patch(
                "engine.agy_client.subprocess.Popen", side_effect=fake_popen_fallback
            ):
                res = agy_client.run_prompt_stream(
                    "hello",
                    cwd=str(cwd_dir),
                    agent="lh-app-teacher",
                )

            self.assertTrue(res.ok)
            self.assertEqual(res.response, "Fallback ok")
            self.assertEqual(len(seen_cmds), 2)
            self.assertIn("--agent", seen_cmds[0])
            self.assertIn("lh-app-teacher", seen_cmds[0])
            self.assertNotIn("--agent", seen_cmds[1])

            # When agent file does not exist in cwd, --agent is omitted
            seen_cmds.clear()
            with mock.patch("engine.agy_client.find_agy_binary", return_value="fake-agy"), mock.patch(
                "engine.agy_client.subprocess.Popen", side_effect=fake_popen_fallback
            ):
                res2 = agy_client.run_prompt_stream("hello", cwd=str(cwd_dir), agent="missing-agent")
            self.assertTrue(res2.ok)
            self.assertEqual(len(seen_cmds), 1)
            self.assertNotIn("--agent", seen_cmds[0])

    def test_orchestrator_routes_agents_and_uses_runtime_cwd_even_with_repo_path(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            store = AppStorage(data_dir=root / "data", seed_if_empty=False)
            repo_dir = root / "studied_repo"
            repo_dir.mkdir(parents=True)
            (repo_dir / "GEMINI.md").write_text("Repo leak test", encoding="utf-8")
            ws_dir = root / "runtime_ws"
            ws_dir.mkdir(parents=True)

            store.save_settings({
                "version": 1,
                "agent": {
                    "codegraph": {"enabled": True, "defaultRepo": str(repo_dir)},
                    "learningTools": {"docsLookup": False, "obsidianReadOnly": True, "obsidianVaultPath": str(root / "vault")},
                },
            })
            store.save_chat({
                "id": "chat_rt",
                "title": "Codebase Study",
                "createdAt": "2026-12-07T00:00:00Z",
                "updatedAt": "2026-12-07T00:00:00Z",
                "repoPath": str(repo_dir),
                "messages": [],
                "planTree": {"nodes": [], "edges": [], "version": 0},
            })
            # Seed a similar node so Auditor stage runs during extraction
            store.append_graph_delta(
                [
                    {
                        "id": "n_exist1",
                        "name": "Vector Space",
                        "statement": "A vector space supports linear combinations.",
                        "provenance": [{"chatId": "other"}],
                    }
                ],
                [],
                [],
            )

            orch = LearningOrchestrator(store)
            calls: list[dict[str, object]] = []
            lt_seen: list[object] = []

            def fake_iso_cwd(learning_tools=None):
                lt_seen.append(learning_tools)
                return str(ws_dir)

            def fake_run(prompt, **kwargs):
                calls.append({
                    "prompt": prompt,
                    "cwd": kwargs.get("cwd"),
                    "agent": kwargs.get("agent"),
                    "conv": kwargs.get("conversation_id"),
                    "worker_key": kwargs.get("worker_key"),
                })
                agent = kwargs.get("agent")
                if agent == "lh-app-prober":
                    return agy_client.AgyTurnResult(
                        ok=True,
                        conversation_id="conv_main",
                        response='```lh-tool\n{"tool":"probe_done","goal":"Understand repo","strands":[{"name":"Core","floor":"0","ceiling":"1"}]}\n```',
                    )
                if agent == "lh-app-teacher":
                    return agy_client.AgyTurnResult(
                        ok=True,
                        conversation_id="conv_main",
                        response='```lh-tool\n{"tool":"plan_init","nodes":[{"id":"n1","title":"Intro"}],"edges":[]}\n```',
                    )
                if agent == "lh-app-kg-worker":
                    if "EXISTING GRAPH NODES:" in prompt:
                        return agy_client.AgyTurnResult(ok=True, response='{"links":[]}')
                    return agy_client.AgyTurnResult(
                        ok=True,
                        response='{"propositions":[{"id":"p1","name":"Vector Space Axiom","statement":"A vector space has scalar multiplication."}],"chains":[]}',
                    )
                if agent == "lh-app-coach":
                    if "Grade the learner" in prompt:
                        return agy_client.AgyTurnResult(
                            ok=True,
                            response='{"score":9,"maxScore":10,"justification":"Good","modelSolution":"Model"}',
                        )
                    if "Create 3 open-ended" in prompt:
                        return agy_client.AgyTurnResult(
                            ok=True,
                            response='{"problems":[{"id":"q1","prompt":"Explain?","hint":"Think"}]}',
                        )
                    return agy_client.AgyTurnResult(ok=True, conversation_id="conv_side", response="Side reply.")
                return agy_client.AgyTurnResult(ok=True, response="{}")

            with mock.patch.object(agy_client, "isolated_empty_cwd", side_effect=fake_iso_cwd), mock.patch.object(
                agy_client, "run_prompt_stream", side_effect=fake_run
            ):
                done_chat = threading.Event()
                orch.run_chat_turn("chat_rt", user_text="Study this repo", on_done=lambda *_a: done_chat.set())
                self.assertTrue(done_chat.wait(timeout=5))

                orch._extract_text_into_graph("src_rt", "Vector space notes", [], threading.Event())

                pset_box: list[dict | None] = []
                done_gen = threading.Event()
                orch.generate_practice_set(
                    "Practice 1",
                    [{"name": "Vector Space", "statement": "Supports linear combinations."}],
                    on_done=lambda ps, _err: (pset_box.append(ps), done_gen.set()),
                )
                self.assertTrue(done_gen.wait(timeout=5))
                assert pset_box and pset_box[0] is not None

                done_grade = threading.Event()
                orch.grade_practice_answer(pset_box[0]["id"], "q1", "My answer", on_done=lambda *_a: done_grade.set())
                self.assertTrue(done_grade.wait(timeout=5))

                side_entry = orch.run_side_turn("chat_rt", "Quick question?")
                self.assertTrue(side_entry["ok"])

            # Verify every agy call used runtime_ws (never repo_dir) and expected dedicated agent
            self.assertEqual([c["agent"] for c in calls], [
                "lh-app-prober",
                "lh-app-teacher",
                "lh-app-kg-worker",
                "lh-app-kg-worker",
                "lh-app-coach",
                "lh-app-coach",
                "lh-app-coach",
            ])
            self.assertEqual([c["worker_key"] for c in calls], [
                "chat:chat_rt",
                "chat:chat_rt",
                "bg:kg",
                "bg:kg",
                "bg:coach",
                "bg:coach",
                "side:chat_rt",
            ])
            for c in calls:
                self.assertEqual(c["cwd"], str(ws_dir))
                self.assertNotEqual(c["cwd"], str(repo_dir))
            self.assertTrue(all(
                lt == {"docsLookup": False, "obsidianReadOnly": True, "obsidianVaultPath": str(root / "vault")}
                for lt in lt_seen
            ))


if __name__ == "__main__":
    unittest.main()
