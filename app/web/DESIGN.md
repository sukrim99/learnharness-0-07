# Design System: LearnHarness — Modern Precision Studio (`app/web/DESIGN.md`)

Authoritative semantic design system for the LearnHarness desktop workbench (**React 19 + TypeScript 5.7 + Vite 6 + Tailwind CSS v4 + KaTeX**, hosted in PyWebView EdgeChromium). Synthesizes **Stitch semantic design language**, **Stitch Taste anti-generic discipline**, **Impeccable Operate/Read craft**, and the verified domain invariants in [MECHANICS.md](../MECHANICS.md), [mechanics.json](../mechanics.json), [settings.py](../core/settings.py), and [flashcards.py](../core/flashcards.py).

> **Hard Domain Invariants (Non-Negotiable):**
> - Preserve all Python SSOT numeric bounds and ladders: `PROSE_FONT_MIN = 12`, `PROSE_FONT_MAX = 24` (default `16px`), `headingWeight` clamped `[100, 900]` (default `900`), `extractionChunkTokens` default `4096` (floor `500`), `compaction.thresholdTokens` default `150000` (floor `32000`), and `brailleCycleMs = 800ms` (10 frames × `80ms`).
> - Preserve `CLUSTER_PALETTE` (6 deterministic birth-session hues), `DEFAULT_REGION_TUNING` (`dilation=20`, `blur=40`, `bitmap=256`, `edgeAlpha=0.2`, `enabled=true`), render ladders, and Tarjan SCC force-directed physics (`LINK_DISTANCE=40`, `arg_*` `0.5×`, `CHARGE_STRENGTH=-240`, `ANCHOR_RETENTION=0.85`).
> - Preserve strictly sequential `Probe → Plan → Teach` session phases, `toolCallId`-seeded quiz shuffling (`"I don't know"`, `0%..100%` confidence, `"YOUR THINKING"` rationale), pure-Python FSRS-6 ratings (`1 Again`, `2 Hard`, `3 Good`, `4 Easy`; 0 LLM calls on review), and all **11 built-in dark and light themes**.

---

## 1. Visual Theme & Atmosphere

LearnHarness embodies a **Modern Precision Studio** — the quiet, tactile craft of Linear, Raycast, and Obsidian tailored for deep conceptual study. The default atmosphere pairs deep, cool-neutral graphite surfaces (`#0c0d0f` through `#22252c`) with razor-thin translucent hairlines and a single warm studio amber focal accent (`#e8b84b`). Nothing competes with the learner's thinking: tool chrome recedes into crisp geometry while ideas, graphs, equations, and reasoning prompts take center stage.

- **Mode Hybrid (`Operate` + `Read`):**
  - **Operate surfaces** (Sidebar, Knowledge Graph topbar, Node Search, Chains Table, Settings, Command Palette) prioritize scannability, predictable spatial zones, keyboard speed, and tight vertical rhythm.
  - **Read surfaces** (Classroom explanations, KaTeX math blocks, Quiz prompts, Practice reasoning cards, Flashcard faces) open into calm editorial breathing room with configurable line measure (`60ch`, `68ch`, `78ch`).
- **Studio Taste Dials:** Density `6/10` (focused instrument workspace), Variance `4/10` (disciplined structural grid with generous negative space around reading streams), Motion `4/10` (purposeful, damped CSS state transitions with zero decorative theatrics).
- **Universal Theme Harmony:** Every surface, hairline, glass overlay, Canvas layer, and SVG diagram resolves through semantic CSS custom properties so the Modern Precision Studio hierarchy remains equally crisp across all **11 built-in dark and light themes**.

---

## 2. Brand Mark & Visual Philosophy

### "The Adaptive Harness / Directed Insight Prism"

LearnHarness replaces generic network glyphs with a bespoke emblem representing how the application turns raw curiosity into durable structured understanding:

- **Outer Frame (The Harness):** A sculpted, clean-stroked precision hexagon (`strokeLinecap="round"`, `strokeLinejoin="round"`) symbolizing the local-first study harness and disciplined learning boundary.
- **Inner Constellation (Directed Insight):** An ascending 3-node directed acyclic graph nested inside the prism:
  1. **Foundation Node (lower-left):** Diagnostic probe and prior mental models (muted neutral stroke/fill).
  2. **Synthesis Node (lower-right / mid-bridge):** Structured plan edges and cross-linked propositions (primary ink stroke).
  3. **Mastery Apex Node (upper-center):** Illuminated in **Warm Studio Amber (`#e8b84b`)**, marking verified comprehension and long-term retention.
- **Pedagogical Fidelity:** The ascending 3-node DAG directly encodes `Probe → Plan DAG → Teach → Knowledge Graph → Retain`.
- **Implementation Contract:**
  - Rendered via `BrandMark.tsx` (in `app/web/src/components/`) as an inline scalable SVG tuned for optical sharpness from `16px` (collapsed sidebar rail / favicon) to `40px` (empty states). Uses `currentColor` for the harness frame and `var(--color-amber)` for the apex node so it adapts automatically across all 11 dark and light themes.
  - Mirrored as an inline SVG data-URI favicon in `app/web/index.html`.

---

## 3. Color Palette & Semantic Roles

### 3.1 Modern Precision Studio Palette (Default `dark-editorial`)

Every color carries a descriptive role and exact token value. No pure black (`#000000`) is used anywhere; depth steps cleanly across four calibrated graphite tiers plus one restrained amber focal accent (saturation `< 80%`).

| Descriptive Name | Token | Hex / Value | Functional Role |
|---|---|---|---|
| **Obsidian Well** | `--color-surface-0` | `#0c0d0f` | Collapsible studio sidebar, recessed code blocks, deep input troughs, right DAG rail |
| **Graphite Canvas** | `--color-surface-1` | `#111215` | Primary viewport plane, Knowledge Graph canvas base, unboxed reading stream |
| **Elevated Slate** | `--color-surface-2` | `#181a1f` | Interactive cards, QuizCard, Practice cards, Flashcard stage, Node Inspector drawer, `<dialog>` surfaces |
| **Hover Carbon** | `--color-surface-3` | `#22252c` | Hover elevation tier, active sidebar selection, table headers, popovers, dropdown highlights |
| **Control Pill** | `--color-accent` | `#2a2e37` | Active segmented-control pill, secondary button hover/fill, compact tag chips |
| **Frosted Glass** | `--lh-glass` | `color-mix(in srgb, var(--color-surface-1) 82%, transparent)` | Floating graph topbar, sticky headers, bottom floating command composer (`backdrop-filter: blur(12px)`) |
| **Hairline Veil** | `--color-border-hairline` | `rgba(255, 255, 255, 0.08)` | Default `1px` structural dividers, card boundaries, table rules |
| **Border Subtle** | `--color-border-subtle` | `#262932` | Opaque fallback hairlines on non-composited surfaces and scrollbar thumbs |
| **Border Strong** | `--color-border-strong` | `#3a3f4b` | Form input strokes, `<dialog>` frames, high-definition interactive borders |
| **Crisp Chalk** | `--color-fg` | `#eceef2` | Primary ink for headings, body prose, icons, and high-contrast inverse CTA buttons |
| **Muted Pewter** | `--color-fg-muted` | `#949aa6` | Secondary metadata, timestamps, shortcut labels, placeholders, inactive controls |
| **Warm Studio Amber** | `--color-amber` | `#e8b84b` | Singular focal accent: `:focus-visible` ring, BrandMark apex, active `Probe/Plan/Teach` phase, `current` DAG node, active search match |
| **Signal Emerald** | `--color-success` | `#5bb98c` | `done` DAG nodes, verified quiz answers, healthy `agy`/CodeGraph badges, FSRS-6 `Good` |
| **Signal Rose** | `--color-danger` | `#e06c75` | Misconception/incorrect quiz verdicts, inline errors, cascade delete confirm, FSRS-6 `Again` |

### 3.2 Birth-Session Cluster Halo Palette (`CLUSTER_PALETTE`)

Propositions partition by earliest `provenance[0].chatId` and cycle deterministically across 6 muted RGB hues defined in `app/web/src/lib/domain.ts`:

| Index | Descriptive Name | RGB | Hex | Usage |
|---|---|---|---|---|
| `0` | Muted Violet | `rgb(123, 94, 167)` | `#7b5ea7` | Canvas halo (`edgeAlpha: 0.2`), cluster filter pill & inspector badge |
| `1` | Muted Teal | `rgb(62, 142, 126)` | `#3e8e7e` | Canvas halo, cluster pill |
| `2` | Muted Olive | `rgb(140, 138, 59)` | `#8c8a3b` | Canvas halo, cluster pill |
| `3` | Muted Indigo | `rgb(80, 104, 169)` | `#5068a9` | Canvas halo, cluster pill |
| `4` | Muted Rose | `rgb(158, 90, 111)` | `#9e5a6f` | Canvas halo, cluster pill |
| `5` | Muted Copper | `rgb(166, 117, 75)` | `#a6754b` | Canvas halo, cluster pill |

### 3.3 11-Theme Token Parity (Including Canvas Graph & SVG DAG)

All **11 built-in presets** declared in `app/core/settings.py` override `--color-surface-0..3`, `--color-accent`, `--color-border-*`, `--color-fg`, `--color-fg-muted`, and `--color-amber` via `[data-theme="..."]` in `app/web/src/index.css`:

- **Dark Presets (6):** `dark-editorial` (default Modern Precision Studio), `catppuccin-mocha`, `rose-pine`, `gruvbox-dark`, `nord-night`, `tokyo-night`.
- **Light Presets (5):** `light-ivory`, `catppuccin-latte`, `rose-pine-dawn`, `gruvbox-light`, `pastel-paper`.
- **Theme-Aware Canvas & SVG Rule:** `GraphWorkspace` (HTML5 `<canvas>`) and `PlanTreeSvg` (SVG DAG) MUST read resolved CSS custom properties (`getComputedStyle(document.documentElement)`) on mount and whenever `data-theme` changes. Architectural dot-grids, node strokes, edge lines, label ink, selection rings, and DAG states dynamically invert and re-calibrate for light presets — zero hardcoded dark hex literals inside canvas draw loops or SVG fills.

### 3.4 Browser Surface Rules & Tailwind v4 `@theme`

- `::selection`: Warm Studio Amber veil at `28%` opacity over Crisp Chalk ink.
- `caret-color`: `var(--color-amber)`.
- Scrollbars: `6px` thin, transparent track, `--color-border-subtle` rounded thumb stepping to `--color-border-strong` on hover.
- Inline prose links: `text-underline-offset: 3px`, muted ink underline transitioning cleanly to `--color-amber` on hover.

---

## 4. Typography Rules (Self-Hosted Offline Stack)

All font families ship as **self-hosted WOFF2 files** bundled in `app/web/` (`@font-face` / local font imports) so PyWebView and frozen Windows executables render crisp typography completely offline with zero external CDN latency.

### 4.1 Curated Font Families

- **UI & Prose Sans — `IBM Plex Sans`:** Crisp, engineered neo-grotesque sans-serif (`app/web/public/fonts/ibm-plex-sans-latin*.woff2`) with high legibility, balanced apertures, and technical precision at `12px–16px`. Explicitly replaces generic `Inter` and overused defaults across all UI chrome and default prose. Fallback stack: `"IBM Plex Sans", "Segoe UI Variable Text", system-ui, sans-serif`.
- **Technical Monospace — `JetBrains Mono`:** High-x-height monospace with clean punctuation and mandatory `font-variant-numeric: tabular-nums`. Used strictly for fenced code, inline code, `<kbd>` hints, node/chain IDs (`n_*`, `arg_*`), model/effort tags, confidence readouts, token gauges, and match counters.
- **Editorial Serif — `Newsreader` (Regular + Italic):** Contemporary optical-size book serif. Applied exclusively to Classroom Session titles when `sessionNameSerif=true` and optionally to long-form prose when the user picks **Editorial Serif** in Appearance settings. Never used for dashboard chrome, controls, or tables.

### 4.2 User-Configurable Reading Mechanics

- **Prose Font Size (`--lh-prose-size`):** Default `16px`, strictly clamped `[12, 24]` (`PROSE_FONT_MIN`..`PROSE_FONT_MAX`).
- **Prose Line-Height (`--lh-prose-leading`):** `1.65`–`1.68` in reading streams (`1.5` floor in mechanics spec).
- **Heading Weight (`--lh-heading-weight`):** Default `900`, strictly clamped `[100, 900]` in `100`-step increments.
- **Reading Width (`transcriptWidth`):** `narrow` (`60ch`), `standard` (`68ch`, default), `wide` (`78ch`).

### 4.3 Fixed Operate/Read Type Scale

| Role | Size | Weight | Line-Height | Tracking | Font |
|---|---|---|---|---|---|
| **Session Title** | `18px` (`1.125rem`) | `600–700` | `1.25` | `-0.015em` | `Newsreader` (if serif on) / `IBM Plex Sans` |
| **Prose H1** | `calc(var(--lh-prose-size) * 1.375)` | `var(--lh-heading-weight)` | `1.25` | `-0.02em` | Active Prose Font |
| **Prose H2** | `calc(var(--lh-prose-size) * 1.1875)` | `700` | `1.3` | `-0.01em` | Active Prose Font |
| **Prose Body** | `var(--lh-prose-size)` (`16px`) | `400` | `1.65` | `0.004em` | Active Prose Font |
| **UI Control / Nav** | `13px` (`0.8125rem`) | `500` | `1.4` | `0` | `IBM Plex Sans` |
| **UI Secondary / Table** | `12px` (`0.75rem`) | `400–500` | `1.4` | `0` | `IBM Plex Sans` |
| **Mono ID / Kbd / Metric** | `11.5px` (`0.72rem`) | `500` | `1.3` | `0` | `JetBrains Mono` (`tabular-nums`) |

---

## 5. Layout & Workspace Architecture

The desktop shell fills `100dvh` (`h-dvh`, `overflow: hidden` at root) with independent smooth scroll containers per workspace pane.

- **Spacing Rhythm (`4px` base):** `4px` micro-gaps, `8px` related control pairs, `12px–16px` card padding, `20px–24px` section separation. Prose headings maintain greater top margin than bottom margin to bind headings visually to their following paragraph.
- **Geometry & Shape Language:**
  - *Slightly softened corners* (`4px`): `<kbd>` badges, inline code chips, compact checkboxes.
  - *Gently rounded corners* (`6px`): buttons, form inputs, sidebar navigation rows, dropdown items, segmented pills.
  - *Softly rounded corners* (`8px`): QuizCard, Practice cards, Flashcard faces, inspector cards, DAG nodes.
  - *Generously rounded corners* (`12px`): floating glass topbar, bottom command composer, `<dialog>` modals.
  - *Pill-shaped* (`9999px`): status dots, cluster filter pills, phase stepper indicators.
- **Elevation Philosophy:** Flat hairline-first layering (`1px solid var(--color-border-hairline)`). Soft diffused shadow (`0 12px 32px rgba(0, 0, 0, 0.42)`) is reserved exclusively for floating glass toolbars, search dropdown popovers, slide-in drawers, and top-layer `<dialog>` modals.

```text
+-----------------------+----------------------------------------------------------+
| Studio Sidebar        | Active Workspace (flex-1, min-w-0)                       |
| 268px / 56px rail     |  1. Knowledge Graph Home (3-Zone Topbar + Node Search,   |
| surface-0 #0c0d0f     |     Theme-Aware Canvas, Inspector Drawer, Chains Table)  |
| - BrandMark + Toggle  |  2. Classroom Session (3-Step Stepper, Editorial Stream, |
| - + New Session CTA   |     QuizCard, PlanTreeSvg, Side Conversation Panel)      |
| - Ctrl+K Search Bar   |  3. Practice Strengthening (Mastery Bar + Reasoning)     |
| - Primary Vertical Nav|  4. Flashcards FSRS-6 (Review Stage + 4-Button Dock)     |
| - Session Filter/List |                                                          |
| - Background Agents   | Top-Layer Native <dialog> Overlays:                      |
| - AGY Status + Gear   |  - Command Palette | 2-Pane Settings | CodeGraph | Pad   |
+-----------------------+----------------------------------------------------------+
```

### 5.1 Collapsible Studio Sidebar (`268px` expanded / `56px` collapsed rail)

- **Header:** `<BrandMark />` emblem + `LearnHarness` wordmark + collapse toggle (`PanelLeftClose` / `PanelLeftOpen`, `Ctrl+B`). In `56px` rail mode, centers `<BrandMark />` and icon-only controls with crisp tooltips and `aria-label` attributes.
- **Primary Actions:**
  - Full-width `+ New Session` primary button (`34px` height, Crisp Chalk fill with Obsidian ink or crisp hairline-accented studio button).
  - Compact `Ctrl+K` quick-search bar (`Search or jump…` + monospace `<kbd>Ctrl K</kbd>` pill) opening Command Palette.
- **Vertical Workspace Navigation:** Clean icon + label stack for `Knowledge Graph`, `Practice`, `Flashcards` (showing live `tabular-nums` due badge when `> 0`), `CodeGraph`, and `Drawing Pad`. Active item receives Hover Carbon (`surface-3`) fill, Hairline Veil border, Crisp Chalk label, and a subtle Warm Studio Amber icon highlight.
- **Session Search, Filter & List:** Instant search input (`30px` height), 3-way segmented filter (`All | Teaching | Practice`), and scrollable single-line session rows showing phase/awaiting-answer indicator dot, hover inline rename (`Pencil`, `Enter`/`Escape`), and inline non-blocking delete (`Trash2` → `Delete? ✓ ✕`).
- **Background Agents Dock:** Collapsible section pinned above the footer listing active/queued jobs (`Extractor`, `Auditor`, `Prober`, `CodeGraph Scan`) with `800ms` deterministic progress feedback and abort action. Collapses to a single quiet `28px` status strip when idle.
- **Footer:** Live `agy` engine status pill (Signal Emerald dot when ready, Warm Studio Amber/Rose when unavailable) paired with the `Settings` trigger button.

### 5.2 Knowledge Graph Workspace & Redesigned Node Search

- **3-Zone Floating Glass Topbar (`top: 12px`, `left: 12px`, `right: 12px`, `min-height: 46px`, Frosted Glass, generously rounded corners):**
  - **Left Zone:** Segmented mode toggle `Graph | Chains` + live graph counts (`42 nodes · 18 chains` in `tabular-nums`).
  - **Center Zone — Interactive `GraphNodeSearch` Combobox:** Dedicated, keyboard-first node discovery bar (`/` shortcut focuses input; `Escape` clears/blurs):
    - Crisp `Search` icon, query input (`Search nodes, statements, IDs…`), and `/` key hint badge when unfocused.
    - **Live Match Dropdown:** Floating Elevated Slate popover (`max-height: 320px`) displaying ranked matching propositions with birth-session cluster dot, node title, truncated statement snippet, and monospace `n_*` ID.
    - **Cluster Filter Pills:** Optional one-click cluster scope chips inside/beneath the search popover using `CLUSTER_PALETTE` tints to filter by origin session.
    - **Match Navigation & Pan-to-Node Focus:** When a query matches 1+ nodes, inline `tabular-nums` counter (`2 / 7`) plus `Prev` / `Next` chevron buttons (`Enter` / `Shift+Enter` or `↑`/`↓`) smoothly pan and center the camera onto the focused node, open or sync selection, and illuminate the target with a Warm Studio Amber focus ring.
    - **Explicit Removal:** The redundant `CodeGraph` button formerly placed adjacent to node search is permanently removed from the Graph topbar — CodeGraph stays accessible from the Studio Sidebar, Command Palette (`Ctrl+K`), and session composer.
  - **Right Zone:** Focused utility actions — `Import Notes`, `Export .md` (Obsidian vault export), and a compact live `agy` health status dot. Secondary viewport tools (`Fit View`, Zoom `-`/`+`, `Re-settle Layout`, `Quick Render` popover) sit neatly in a quiet floating canvas control cluster (bottom-left or compact top-right rail) without crowding Node Search.
- **Theme-Aware HiDPI Canvas:** DPR-scaled `<canvas>` over Graphite Canvas (or active theme `surface-1`) featuring a subtle architectural dot-grid (`24px` world/screen pitch at low opacity), birth-session blurred halo regions (`DEFAULT_REGION_TUNING`), directed edges (`edgeWidth=1`, `arrowLength=2`), unpickable `arg_*` junctions, 4-anchor label collision avoidance, and dimmed non-matching nodes when a search filter is active so matches pop immediately.
- **Elevated Bottom Floating Command Composer:** Centered frosted-glass bar (`bottom: 16px`, `max-width: 680px`, generously rounded) with auto-growing topic input, attached repo badge (removable), active `strong` model/effort chip, and `Send` button (`Enter` submits, `Shift+Enter` newline).
- **Precision Node Inspector Drawer (`360px` right-anchored, Elevated Slate, `border-l` Hairline Veil):** Opens on node click or search selection (`Escape` closes). Presents a copyable monospace `n_*` ID chip, birth-session cluster badge, full proposition statement, clickable provenance session links, incoming premises and outgoing conclusions (`arg_*`), and a structured action footer (`Explore in Session`, `Practice Node`, and inline `Delete? ✓ ✕` cascade confirm).
- **Upgraded Chains Table (`Graph | Chains`):** Full-pane dense Operate table with sticky Elevated Slate headers, crisp row hover lift, structured `Premises → Conclusion` cells, birth-session cluster pills, timestamps (`tabular-nums`), and inline delete (removes only the `arg_*` chain, preserving `n_*` nodes).

### 5.3 Classroom Session Workspace

- **Sticky Glass Header (`52px`, Frosted Glass, hairline bottom rule):**
  - Left: Session title (`Newsreader` when `sessionNameSerif=true`, click to inline-rename) + attached CodeGraph repo pill (if active).
  - Center: **Connected 3-Step Phase Stepper** (`1. Probe` — `2. Plan` — `3. Teach`) linked by thin progress connector lines. Completed stages show Signal Emerald check; active stage highlights in Warm Studio Amber with Crisp Chalk label; upcoming stages remain Muted Pewter. Strictly sequential (`probe → plan` on `tool-probe_done`; `plan → teach` on first `tool-quiz`/`tool-explain` with `nodeId`).
  - Right: Model/effort selector pill, `Plan DAG` drawer toggle (`GitBranch`), and `Side Chat` panel toggle (`MessageSquarePlus`).
- **Editorial Reading Stream:** Centered column respecting user `transcriptWidth` (`60ch`/`68ch`/`78ch`). User turns sit in restrained Elevated Slate blocks; assistant explanations flow unboxed directly on Graphite Canvas for calm long-form study, supporting KaTeX inline/display math, Obsidian Well fenced code blocks with language tag and one-click `Copy`, and compact expandable `lh-tool` status disclosures.
- **Upgraded `QuizCard`:** Softly rounded Elevated Slate container (`1px` Hairline Veil). In `teach` phase, starts collapsed behind a `"Check your understanding"` bar. Expanded anatomy: prompt prose → `toolCallId`-shuffled single/multi-select options with `[1]`–`[9]` keyboard badges + explicit `"I don't know"` option (disables and zeroes confidence slider) → `0%..100%` amber confidence slider (`tabular-nums`) → `"YOUR THINKING"` monospace label + Obsidian Well rationale textarea → `Submit Answer` CTA. Post-submit locks selection and displays Signal Emerald (correct) or Signal Rose (misconception) grounded feedback.
- **Sticky Bottom Composer:** Centered to match stream measure, integrating:
  - **Context Usage Gauge:** Compact visual bar + `tabular-nums` token readout (`18.4k / 150k`) warning in Warm Studio Amber as compaction approaches.
  - **Tone Preset Popover:** Quick adaptive style selector (`Auto`, `Casual`, `Neutral`, `Concise`, `Technical` + one-tap micro-feedback chips) without leaving the classroom.
  - Repo attach / Drawing Pad shortcuts, streaming stage indicator (`probing`, `planning`, `teaching`, `codegraph`, `compacting`), and `Stop` abort button.
- **Collapsible Right Drawers (`300px–340px`, Obsidian Well, `border-l` Hairline Veil):**
  - **Theme-Aware `PlanTreeSvg`:** Interactive SVG DAG using resolved CSS theme variables (`done` Signal Emerald, `current` Warm Studio Amber, `next` strong hairline + Crisp Chalk, `upcoming` Hairline Veil + Muted Pewter). Clicking a node jumps to its anchored turn.
  - **Side Conversation Panel:** Dedicated side-thread drawer allowing learners to ask cited tangent questions (`citedText` quote chip) without derailing the main curriculum DAG.

### 5.4 Practice Strengthening Workspace

- **Mastery Progress Header (`54px`, Frosted Glass, hairline bottom rule):** Domain/cluster selector with node counts, saved practice-set chips, `Generate Practice` button, and a live mastery progress bar (`4 / 6 reviewed` in `tabular-nums`).
- **Elevated Reasoning Cards (`max-width: 70ch` centered):** Softly rounded Elevated Slate cards with cluster pill + clickable `n_*` node reference, editorial reasoning prompt, Obsidian Well `<textarea>` (`min-height: 112px`), `Grade Response` / `Mark Reviewed` actions, inline collapsible `Show Hint` and `Model Solution` disclosures, and semantic verdict callouts (Signal Emerald strong understanding, Warm Studio Amber partial gap, Signal Rose misconception).

### 5.5 Flashcards FSRS-6 Workspace

- **Studio Review Stage:** Top deck selector, live due-card counter (`tabular-nums`), `Generate from Graph` + `+ New Card` triggers, and single-click `Undo` button for the last rating.
- **Centered Review Card (`max-width: 64ch`):** Elevated Slate stage with generous internal padding, deck badge, Markdown/KaTeX front prompt, and smooth reveal of the answer face (`Space` key or `Show Answer` button) plus inline edit/delete controls.
- **4-Button FSRS-6 Rating Dock:** Appears after reveal with explicit keyboard keycap hints (`1`–`4`) and zero LLM latency:
  - `1 Again` (Signal Rose accent border/tint)
  - `2 Hard` (Warm Studio Amber accent border/tint)
  - `3 Good` (Signal Emerald accent border/tint)
  - `4 Easy` (Crisp Chalk / strong border)

### 5.6 Native `<dialog>` Overlays

All overlays mount via native HTML `<dialog>` (`showModal()`) for guaranteed top-layer stacking, focus trapping, native `Escape` dismissal, and `::backdrop { background: rgba(0, 0, 0, 0.62); backdrop-filter: blur(4px); }`.

1. **Command Palette (`Ctrl+K`):** Raycast-grade launcher (`min(600px, 92vw)`, Elevated Slate, generously rounded) with instant search input, grouped results (`Actions`, `Sessions`, `Knowledge Nodes`, `Workspaces`), active row highlight in Hover Carbon, and bottom keyboard legend (`↑↓ Navigate`, `↵ Open`, `Esc Close`).
2. **2-Pane Settings Modal (`min(820px, 94vw)`, `min(660px, 88vh)`):** Master-detail architecture replacing cramped horizontal tab scrolling:
   - **Left Navigation Rail (`204px`, Obsidian Well, `border-r` Hairline Veil):** Vertical `role="tablist"` with crisp `lucide-react` icons and labels for all 7 sections: `Engine & Quota`, `Model Slots`, `Learning & Tone`, `CodeGraph`, `Knowledge Graph`, `Appearance`, and `Prompts`.
   - **Right Content Pane (`flex-1`, Elevated Slate, scrollable):** Clean grouped setting sections, instant-save confirmation badge (`Saving…` / `Saved`), and live theme/typography preview in `Appearance`.
3. **CodeGraph Explorer (`min(880px, 94vw)`, `min(680px, 88vh)`):** Repo path bar + CLI/fallback status badge, symbol/question query input, `40% / 60%` split symbol list and Obsidian Well line-numbered source viewer, and `Attach Repo to Active Session` CTA.
4. **Drawing Pad (`min(920px, 94vw)`, `min(680px, 88vh)`):** Clean studio sketchpad modal with stroke tools, color presets, undo/clear controls, and export/attach support for visual derivations.

---

## 6. Component States, Motion, Accessibility & Anti-Patterns

### 6.1 Complete 8-State Interaction Matrix

| State | Visual & Behavioral Rule |
|---|---|
| **Default** | Primary CTA: Crisp Chalk (`#eceef2`) fill with Obsidian Well ink (or Warm Studio Amber fill for focal confirmation). Secondary: Elevated Slate + `1px` Hairline Veil. Ghost: transparent + Muted Pewter ink. |
| **Hover** | Steps up one surface tier (`surface-2 → surface-3`, ghost → subtle translucent wash), ink brightens to Crisp Chalk. No scale bounce or outer glow. |
| **Active (Pressed)** | Subtle tactile press (`translateY(0.5px)` or `scale(0.99)`), darkened fill, `100ms`. |
| **Focus-Visible** | `:focus-visible { outline: 2px solid var(--color-amber); outline-offset: 2px; }` on every interactive element (buttons, inputs, sliders, tabs, DAG nodes, combobox options). |
| **Disabled** | `opacity: 0.45; cursor: not-allowed; pointer-events: none;`. |
| **Loading** | Layout-matched skeleton shimmer (`surface-2 → surface-3` sweep) for lists, inspector, and CodeGraph results; inline `Loader2` inside triggering buttons. Never block an entire pane with a fullscreen spinner. |
| **Error** | Inline dismissible banner (`10%` Signal Rose tint, `1px` `40%` Signal Rose full border, `AlertCircle` icon) with concrete cause, `Retry` button, and `X` dismiss. |
| **Empty** | Composed, actionable empty state directly on canvas (BrandMark or minimal Lucide icon + crisp 1-line guidance + direct CTA). |

- **Inline Non-Blocking Delete:** Clicking `Trash2` swaps inline to `Delete?` + `Check` (Signal Rose hover) + `X` (cancel). Clicking outside or pressing `Escape` cancels. **Never invoke `window.confirm()`.**

### 6.2 Verified Accessibility (WCAG 2.2 AA / AAA)

All primary `dark-editorial` pairings are verified against WCAG 2.2 luminance contrast (`>= 4.5:1` normal text, `>= 3.0:1` UI graphics):

| Foreground | Background | Ratio | Level |
|---|---|---|---|
| Crisp Chalk (`#eceef2`) | Obsidian Well (`#0c0d0f`) | `16.74:1` | AAA |
| Crisp Chalk (`#eceef2`) | Graphite Canvas (`#111215`) | `16.12:1` | AAA |
| Crisp Chalk (`#eceef2`) | Elevated Slate (`#181a1f`) | `14.99:1` | AAA |
| Crisp Chalk (`#eceef2`) | Hover Carbon (`#22252c`) | `13.21:1` | AAA |
| Muted Pewter (`#949aa6`) | Obsidian Well (`#0c0d0f`) | `6.88:1` | AA |
| Muted Pewter (`#949aa6`) | Graphite Canvas (`#111215`) | `6.63:1` | AA |
| Muted Pewter (`#949aa6`) | Elevated Slate (`#181a1f`) | `6.16:1` | AA |
| Muted Pewter (`#949aa6`) | Hover Carbon (`#22252c`) | `5.43:1` | AA |
| Warm Studio Amber (`#e8b84b`) | Graphite Canvas (`#111215`) / Slate (`#181a1f`) | `10.16:1` / `9.44:1` | AAA |
| Obsidian Well (`#0c0d0f`) | Warm Studio Amber (`#e8b84b`) | `10.54:1` | AAA |
| Signal Emerald (`#5bb98c`) | Graphite Canvas (`#111215`) / Slate (`#181a1f`) | `7.82:1` / `7.26:1` | AAA |
| Signal Rose (`#e06c75`) | Graphite Canvas (`#111215`) / Slate (`#181a1f`) | `5.86:1` / `5.45:1` | AA |

- **Hit Targets (SC 2.5.8):** Minimum `24×24px` clickable target on all icon buttons, close controls, and chip dismisses (`32px–36px` standard buttons/inputs; `28px` compact icon controls).
- **Keyboard Map:** `Ctrl+K` Command Palette, `Ctrl+B` Studio Sidebar toggle, `/` focus `GraphNodeSearch`, `Escape` dismiss modal/drawer/inline confirm, `[1]`–`[9]` QuizCard options, `Space` + `1`–`4` Flashcards FSRS-6 review, `ArrowUp`/`ArrowDown` + `Enter` combobox/palette/settings navigation.
- **Screen Readers:** `aria-live="polite"` announcements for streaming completion, background extraction, quiz grading, and search match counts; explicit `aria-label` on all icon-only controls; `role="combobox"` / `aria-expanded` / `aria-activedescendant` on `GraphNodeSearch`.

### 6.3 Hardware-Accelerated Motion Budget

- **Timing & Properties:** `150ms–200ms cubic-bezier(0.2, 0, 0, 1)` animating strictly `transform`, `opacity`, `background-color`, `border-color`, and `color`. Never animate layout-thrashing properties (`top`, `left`, `width`, `height`).
- **No Page-Load Choreography:** Workspaces open immediately into the task without theatrical staggered card entrances.
- **Reduced Motion (`prefers-reduced-motion: reduce`):** Collapses animations and transitions to `0.01ms`, halts skeleton shimmer sweeps, and snaps canvas camera pan-to-node jumps instantaneously.

### 6.4 Explicit Anti-Patterns (Strictly Banned)

- **No Unicode emojis anywhere** in UI chrome, buttons, labels, or empty states (`lucide-react` SVGs at `strokeWidth={1.75}` and `<BrandMark />` only).
- **No `Inter` font** and **no generic browser-default serif stacks** (`Times New Roman`, `Georgia`, `Garamond`) — use the self-hosted `IBM Plex Sans`, `JetBrains Mono`, and `Newsreader` stack.
- **No pure black (`#000000`)** backgrounds — anchor dark mode on Obsidian Well (`#0c0d0f`) and Graphite Canvas (`#111215`).
- **No neon / AI purple-blue outer glow halos** or gradient text headers.
- **No one-sided colored accent border strips** (`border-l-4`) on rounded cards — use complete `1px` hairline borders, soft surface tints, or leading icons/pills.
- **No nested cards inside cards** — separate internal groups with `1px` Hairline Veil dividers or Obsidian Well recessed troughs.
- **No decorative eyebrow labels above headings** (`KNOWLEDGE GRAPH` above a heading) — let headings, steppers, and semantic controls speak directly.
- **No fabricated placeholder metrics, fake round statistics, `LABEL // YEAR` chrome, or AI copywriting clichés** ("Elevate", "Seamless", "Unleash", "Next-Gen").
- **No hardcoded dark hex values inside Canvas or SVG renderers** that break the 5 built-in light themes.
