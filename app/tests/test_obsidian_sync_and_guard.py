"""Tests for narrow Obsidian vault access in guard_isolation and workspace auto-sync."""

from __future__ import annotations

import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
SCRIPTS_DIR = REPO_ROOT / ".agents" / "plugins" / "learnharness-ops" / "scripts"


def _load_script_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, str(path))
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


guard_isolation = _load_script_module("guard_isolation", SCRIPTS_DIR / "guard_isolation.py")
sync_obsidian_changelog = _load_script_module(
    "sync_obsidian_changelog", SCRIPTS_DIR / "sync_obsidian_changelog.py"
)


class TestObsidianSyncAndGuard(unittest.TestCase):
    def test_guard_allows_sanctioned_obsidian_md_and_blocks_others(self) -> None:
        vault = r"H:\Drive Saya\UT\Kuliah UT\Dev-apps\learn_harnes"
        for tool in ("write_file", "edit_file"):
            res_top = guard_isolation._evaluate_pre_tool(
                {"toolCall": {"name": tool, "args": {"Path": f"{vault}\\00 - Test.md"}}},
                REPO_ROOT,
            )
            self.assertEqual(res_top["decision"], "allow")

            res_nested = guard_isolation._evaluate_pre_tool(
                {"toolCall": {"name": tool, "args": {"Path": f"{vault}\\sub\\Nested.MD"}}},
                REPO_ROOT,
            )
            self.assertEqual(res_nested["decision"], "allow")

        # Non-.md inside the vault folder is still denied
        res_exe = guard_isolation._evaluate_pre_tool(
            {"toolCall": {"name": "write_file", "args": {"Path": f"{vault}\\payload.ps1"}}},
            REPO_ROOT,
        )
        self.assertEqual(res_exe["decision"], "deny")

        # Sibling vault folder / traversal is denied
        res_sibling = guard_isolation._evaluate_pre_tool(
            {"toolCall": {"name": "write_file", "args": {"Path": f"{vault}\\..\\Ugil_notch\\leak.md"}}},
            REPO_ROOT,
        )
        self.assertEqual(res_sibling["decision"], "deny")

        # Arbitrary external path is denied
        res_global = guard_isolation._evaluate_pre_tool(
            {"toolCall": {"name": "write_file", "args": {"Path": r"C:\Users\darma\.gemini\GEMINI.md"}}},
            REPO_ROOT,
        )
        self.assertEqual(res_global["decision"], "deny")

        # Immutable Craft Anything file inside repo_root remains denied
        res_craft = guard_isolation._evaluate_pre_tool(
            {"toolCall": {"name": "write_file", "args": {"Path": str(REPO_ROOT / "craft.json")}}},
            REPO_ROOT,
        )
        self.assertEqual(res_craft["decision"], "deny")

    def test_sync_workspace_changelog_creates_obsidian_note_and_is_idempotent(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            fake_repo = root / "repo"
            fake_vault = root / "vault"
            fake_repo.mkdir(parents=True)
            fake_vault.mkdir(parents=True)

            subprocess.run(["git", "init"], cwd=fake_repo, check=True, capture_output=True)
            subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=fake_repo, check=True)
            subprocess.run(["git", "config", "user.name", "Tester"], cwd=fake_repo, check=True)
            (fake_repo / "app" / "engine").mkdir(parents=True)
            (fake_repo / "app" / "engine" / "sample.py").write_text("x = 1\n", encoding="utf-8")
            subprocess.run(["git", "add", "."], cwd=fake_repo, check=True)
            subprocess.run(["git", "commit", "-m", "init"], cwd=fake_repo, check=True, capture_output=True)

            # Create an unstaged change in repo and existing notes in vault
            (fake_repo / "app" / "engine" / "sample.py").write_text("x = 2\n", encoding="utf-8")
            (fake_vault / "bugs_and_problem_patch_01.md").write_text("# Bug\n", encoding="utf-8")
            (fake_vault / "00 - Peta Utama LearnHarness.md").write_text("# Map\n", encoding="utf-8")

            state_file = root / "state.json"
            first = sync_obsidian_changelog.sync_workspace_changelog(
                fake_repo, vault_dir=fake_vault, state_file=state_file
            )
            self.assertTrue(first["updated"])
            self.assertEqual(first["changedCount"], 1)

            log_file = fake_vault / sync_obsidian_changelog.AUTO_LOG_FILENAME
            self.assertTrue(log_file.is_file())
            content = log_file.read_text(encoding="utf-8")
            self.assertIn("proyek: learn_harnes", content)
            self.assertIn("[[00 - Peta Utama LearnHarness]]", content)
            self.assertIn("[[bugs_and_problem_patch_01]]", content)
            self.assertIn("`app/engine/sample.py`", content)

            # Immediate repeat without repo edits is a no-op
            second = sync_obsidian_changelog.sync_workspace_changelog(
                fake_repo, vault_dir=fake_vault, state_file=state_file
            )
            self.assertFalse(second["updated"])
            self.assertEqual(second["reason"], "no_changes")


if __name__ == "__main__":
    unittest.main()
