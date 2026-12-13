---
trigger: glob
globs: "app/core/**/*, app/MECHANICS.md, app/mechanics.json"
description: "Mechanics sync, DAG/phase/graph domain rules, and architectural keepers K1-K6."
---

# Mechanics & Core Domain Contracts

- Keep `app/MECHANICS.md`, `app/mechanics.json`, and `app/core/settings.py` synchronized whenever palette tokens, typography bounds, render ladders, or physics constants change; verify via `check_mechanics_sync.py`.
- Preserve strictly sequential session phases (`probe` -> `plan` -> `teach`) and acyclic `plan_init` DAG validation (unique non-empty ids, valid endpoints, no self-loops, no duplicate edges, no cycles).
- Preserve Knowledge Graph IDs (`n_<12hex>` propositions, `arg_<12hex>` chains), chain dedupe key `sorted(premises).join("+") + ">" + conclusion`, `simplify_chains`, cascade delete, and Tarjan SCC inference depth.
- Respect architectural keepers `K1`–`K6`: local loopback + atomic JSON/JSONL, PyWebView + React 19 stack, pure-Python FSRS-6, Canvas graph renderer, Side Chat + CodeGraph fallback scan, and `ProseMarkdown`.
