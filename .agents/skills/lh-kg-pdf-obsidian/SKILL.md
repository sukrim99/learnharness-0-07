---
name: lh-kg-pdf-obsidian
description: "Manage LearnHarness Knowledge Graph (n_12hex nodes, arg_12hex chains, simplify_chains, Tarjan SCC layout, cascade_delete), PDF or notes batch ingestion, Obsidian wikilink and MOC export, and KG integrity audits."
compatibility: "Windows 11, PowerShell 5.1, Python 3.12 (app/.venv), optional lh-pdf-docling and lh-obsidian-vault MCPs"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness Knowledge Graph, PDF Ingestion & Obsidian Export

Maintains the proposition/chain ledger (`app/core/graph.py`, `layout.py`, `pdf_obsidian.py`, `fs_store.py`) and related import/export flows.

## Pick Your Workflow Area

- **Graph ledger & layout (`graph.py`, `layout.py`):** Maintain `n_<12hex>` propositions, `arg_<12hex>` chains, `chain_key()` deduplication, transitive `simplify_chains()`, `cascade_delete()`, Tarjan SCC `inference_depths()`, and force-directed `settle_layout()` (`LINK_DISTANCE=40.0`, `CHARGE_STRENGTH=-240.0`, `ANCHOR_RETENTION=0.85`).
- **Pre-filtered extraction (`orchestrator.py`):** Keep `_find_similar_nodes()` gating Stage 2 `Auditor` LLM calls (`T5`) and `compute_message_fingerprint()` preventing duplicate extraction across `coverage.jsonl`.
- **PDF & batch notes ingestion (`pdf_obsidian.py`, `api.py`):** Enforce `MAX_EXTRACT_BYTES` (`25 MiB`), `max_pages = 120`, and `max_files = 60` via `POST /api/notes/extract-file` -> `orch.import_text_into_graph(...)` (`T10`). Use `lh-pdf-docling` MCP to benchmark table-heavy PDFs while keeping built-in `pypdf` offline support intact.
- **Obsidian Markdown export:** Preserve YAML frontmatter, `[[wikilinks]]`, `_safe_slug`, and `_MOC_LearnHarness.md` in `export_graph_to_markdown()`; use `lh-obsidian-vault` MCP read-only when checking against a real vault unless writes are requested.

## Guardrails

- Inspect `lh-codegraph:codegraph_explore` on `graph.py` / `fs_store.py` before refactoring ledger rewrites.
- Always route deletes through `cascade_delete()` + `AppStorage` so `chains.jsonl` never retains dangling `n_*` endpoints.
- Never mutate `app/data/graph/` in tests; isolate via `tempfile.TemporaryDirectory()`.

## Quick Verify & Composes With

- Run `.\app\.venv\Scripts\python.exe .agents\plugins\learnharness-ops\scripts\check_kg_integrity.py --help` then run `check_kg_integrity.py` against `app/data/graph/`.
- Run `.\scripts\eval_learning_pipeline.ps1` and `.\scripts\verify_all.ps1`.
- Composes with `lh-pedagogy-prompt-lab`, `lh-docs-sync`, and `lh-codebase-study-mode`.
