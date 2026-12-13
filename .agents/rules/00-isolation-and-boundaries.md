---
trigger: always_on
description: "Enforce strict workspace isolation, read-only artifact boundaries, and memory exclusion inside LearnHarness."
---

# Isolation and Workspace Boundaries

- Treat `D:\CODE-REPO\learn-harnes-0-07` (`GEMINI.md` + `.agents/`) as the sole source of rules, skills, custom agents, hooks, and project MCP config.
- Ignore parent workspace rules/skills (`D:\CODE-REPO\GEMINI.md`) and global `~/.gemini/config/` skills or rules.
- Never write, edit, or delete files outside `D:\CODE-REPO\learn-harnes-0-07`, except Obsidian Markdown notes (`*.md`) inside `H:\Drive Saya\UT\Kuliah UT\Dev-apps\learn_harnes`.
- Never modify immutable Craft Anything artifacts: `craft.json`, `feed.json`, `usage.json`, `build-activity.log`, `capture/`, `checks/`, `inbox/`, `investigation.cany/`, `pinned/`, and `reference/`.
- Never delete or corrupt live user data in `app/data/`; tests and read-only audit scripts must use `tempfile.TemporaryDirectory()` or `seed_if_empty=False`.
- Exclude `ai-memory` and `claude-mem` from LearnHarness workflows; keep local MCP servers prefixed with `lh-`.
