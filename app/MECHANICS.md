# LearnHarness 0.4.0 — Mechanics & Design Constants

Derived from the extracted `LearnHarness-0.4.0-x64-setup.exe` standalone bundle (`resources/server/standalone/`). All values below cite the exact source files read from the original application, plus the local Antigravity CLI (`agy`) and CodeGraph (`codegraph`) engine contracts.

## 1. Visual Palette & Typography (`app/globals.css`, `src/core/settings.ts`)

| Token | Value | Source |
|---|---|---|
| `background` | `#141414` | `app/globals.css` (`:root` / `.dark`) |
| `card` / `popover` / `secondary` | `#1c1c1c` | `app/globals.css` |
| `accent` | `#2a2a2a` | `app/globals.css` |
| `border` / `input` | `#434343` | `app/globals.css` |
| `foreground` | `#e6e6e6` | `app/globals.css` |
| `mutedForeground` | `#8d8d8d` | `app/globals.css` |
| `proseFontSize` | `16` px (range `12..24`) | `app/globals.css`, `src/core/settings.ts` (`FACTORY_SETTINGS`) |
| `proseLeading` | `1.5` | `app/globals.css` (`--lh-prose-leading`) |
| `headingWeight` | `900` | `app/globals.css`, `src/core/settings.ts` (`FACTORY_SETTINGS`) |
| `sessionNameSerif` | `true` | `src/core/settings.ts` (`FACTORY_SETTINGS`) |
| `brailleCycleMs` | `800` ms (10 frames × 80 ms) | `app/globals.css` (`@keyframes braille-frame`) |

## 2. Settings & Token Budgets (`src/core/settings.ts`)

- `CURRENT_SETTINGS_VERSION = 1`
- `MODEL_SLOTS = ["strong", "cheap", "vision"]` (`prober`/`teacher` → `strong`; `researcher`/`demoBuilder`/`extractor`/`auditor` → `cheap`; `visualMaker`/`pdfReader` → `vision`)
- `THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"]`
- `DEFAULT_THINKING_ORDER = ["medium", "low", "high", "minimal", "xhigh", "max"]`
- `extractionChunkTokens`: factory default `4096`, floor `500` (`EXTRACTION_CHUNK_TOKENS_FLOOR`)
- `compaction.thresholdTokens`: factory default `150000`, floor `32000` (`COMPACTION_THRESHOLD_FLOOR`)
- `proseFontSize`: clamped to `[12, 24]`
- `mdRendering.headingWeight`: clamped to `[100, 900]`

## 3. Graph Render Settings & Ladders (`src/core/render-settings.ts`)

- `sizeUnits = "world"`
- Defaults (`DEFAULT_RENDER_SETTINGS`):
  - `nodeSize = 2` (ladder `[0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12]`)
  - `edgeWidth = 1` (ladder `[0.1, 0.2, 0.4, 0.6, 0.8, 1, 1.5, 2, 3, 4, 6]`)
  - `arrowLength = 2` (ladder `[0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12]`)
  - `labelZoom = 0.5` (display `1×` = `labelZoom / 0.5`; ladder `[0.125, 0.175, 0.25, 0.35, 0.45, 0.5, 0.75, 1, 1.5, 2, 3]`)
  - `labelSize = 3` (ladder `[0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16]`)
  - `clusterLabels = true`
  - `clusterLabelSize = 14` (ladder `[7, 8, 9, 10, 12, 14, 16, 18, 20, 24, 28]`)
- Region defaults (`DEFAULT_REGION_TUNING`):
  - `dilation = 20` (ladder `[4, 5, 7.5, 10, 15, 20, 30, 40, 60, 80, 120]`)
  - `blur = 40` (ladder `[10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120]`)
  - `bitmap = 256` (options `[128, 192, 256, 384, 512]`)
  - `edgeAlpha = 0.2` (ladder `[0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 0.8, 1]`)
  - `enabled = true`

## 4. Force-Directed Layout Physics (`src/core/layout.ts`, `src/core/render-settings.ts`)

- `LINK_DISTANCE = 40` (edges touching `arg_` implication nodes use `0.5 * linkDistance` = `20`)
- `CHARGE_STRENGTH = -240` (range `[-480, -120]`)
- `ANCHOR_RETENTION = 0.85` (position-space blend for previously positioned nodes)
- `BOOTSTRAP_GRAVITY = 0.2`, `INCREMENTAL_GRAVITY = 0.12` (range `[0.03, 0.48]`)
- `CLUSTER_PULL_STRENGTH = 0.15` (range `[0.0225, 1]`, `0` = off)
- `velocityDecay = 0.4` (range `[0.18, 0.9]`)
- `depthMode = "off"` (`"off" | "vertical" | "radial"`), `depthStrength = 0.8`, `depthSpacing = 60`, `depthBaseRadius = 220`
- Inference depths use iterative Tarjan SCC condensation + longest path over directed edges.

## 5. Session Phases, Plan Tree & Quizzes (`src/core/phases.ts`, `src/core/plan-tree.ts`, `src/core/question-core.ts`)

- **Phases** (`probe` → `plan` → `teach`, strictly sequential):
  - `probe → plan` when a `tool-probe_done` part concludes (`state == "output-available"` and `output.ok != false`).
  - `plan → teach` at the first `tool-quiz` or `tool-explain` call carrying a non-empty `input.nodeId`.
- **Plan Tree**: DAG of `{id, title}` nodes and `{from, to}` directed edges (`from` understood before `to`). Validated for non-empty unique ids, valid endpoints, no self-loops, no duplicate edges, and no cycles. Statuses (`done` / `current` / `next` / `upcoming`) are derived from `nodeId`-tagged quiz/explain parts.
- **Quizzes**: Single- or multi-select options deterministically shuffled via `toolCallId`-seeded PRNG, plus `"I don't know"`, a `0%..100%` confidence slider, and a `"YOUR THINKING"` rationale field. Teacher-phase quizzes start collapsed behind `"Check your understanding"`.

## 6. Knowledge Graph & Chain Rules (`src/core/graph.ts`, `components/graph-canvas.ts`)

- Node IDs: `n_<12hex>`; Chain/implication IDs: `arg_<12hex>` (unpickable geometric junctions).
- Chain dedupe key: `sorted(premises).join("+") + ">" + conclusion`.
- `simplifyChains`: greedy in `(len(premises), createdAt)` per conclusion; drops chains whose premise set strictly contains a kept chain's premises or is covered by a kept chain's premises plus transitive ancestry.
- Cascade delete: deleting `n_*` removes the node and all referencing chains; deleting `arg_*` removes only that chain.
- Birth-session clusters: propositions partitioned by earliest `provenance[0].chatId`.

## 7. Local AI & CodeGraph Engine Contracts

- **AI Engine (`antigravity-cli`)**: Spawns local `agy.EXE` (`agy models`, `agy usage`, and `agy --output-format stream-json --model <model> --effort <effort> --disable-slash-commands --print=<prompt>`), streaming NDJSON events (`init`, `step_update`, `result`) and parsing ` ```lh-tool ` action blocks.
- **CodeGraph Engine (`codegraph-cli`)**: Invokes local `codegraph` CLI (`codegraph status --no-color`, `codegraph query --no-color <search>`, `codegraph explore --no-color <query>`, `codegraph init`) with a read-only file-scan fallback when a target folder lacks `.codegraph/`.
