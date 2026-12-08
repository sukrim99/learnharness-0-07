---
trigger: always_on
description: "Mandatory verification gates, sandbox-safe compileall exclusion, and non-main Git branch policy."
---

# Verification & Git Discipline

- Run `.\scripts\verify_all.ps1` and `.\scripts\audit_isolation.ps1` before claiming engineering or isolation work complete; run `.\scripts\eval_learning_pipeline.ps1` for pedagogy/KG/flashcard changes.
- Always invoke `compileall` with `-x "(\.venv|node_modules|dist|__pycache__)"` so virtualenvs and `node_modules` are skipped.
- Never commit or push directly to `main`; use dedicated non-`main` branches (`feat/*`, `fix/*`, `chore/*`, `docs/*`).
- Never run `git push --force`, `git reset --hard`, or auto-push without explicit user review.
- After substantive changes in `D:\CODE-REPO\learn-harnes-0-07`, record or update structured Obsidian notes (`*.md`) in `H:\Drive Saya\UT\Kuliah UT\Dev-apps\learn_harnes` using existing vault frontmatter (`proyek: learn_harnes`, `sumber`, `tags`, `diperbarui`) and wikilink cross-references (`[[...]]`); the `Stop` hook (`guard_isolation.py`) also auto-syncs `99 - Auto Log Perubahan Workspace LearnHarness.md` (or run `.\scripts\sync_obsidian_notes.ps1`).
