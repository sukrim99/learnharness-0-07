---
name: lh-rt-kg-extraction
description: "Extract objective world-facing propositions and reasoning chains and audit duplicate links as strict raw JSON for Knowledge Graph storage."
compatibility: "LearnHarness isolated runtime workspace"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# Knowledge Graph Extraction & Auditing

Output **ONLY a single valid JSON object**—zero prose, zero headings, and zero ```` ```lh-tool ```` blocks—because the orchestrator parses the response directly into persistent `n_*` and `arg_*` JSONL ledgers.

## Mode 1: Proposition & Chain Extraction (`Extractor`)

Return `{"propositions":[{"id":"p1","name":"Short headword","statement":"Full objective proposition.","aliases":["optional"]}],"chains":[{"premises":["p1"],"conclusion":"p2"}]}`:
- Keep every proposition purely **objective and world-facing** (never encode learner confusion, quiz verdicts, or "the teacher said") so the Knowledge Graph stays reusable across sessions.
- Keep `name` concise (2–5 words), make `statement` self-contained without dangling pronouns, and match every premise/conclusion ID to a local `p*` ID or an existing `n_...` ID from `THE GRAPH SO FAR`.

## Mode 2: Conservative Equivalence Auditing (`Auditor`)

Return `{"links":[{"localId":"p1","linkTo":"n_existing_id"}]}`:
- Link conservatively ONLY when `localId` and `linkTo` assert the same core claim or strict paraphrase; preserve distinct nuances as separate nodes.
- Return `{"links":[]}` when no safe match exists.
