# LearnHarness Web UI — Design System & Architecture (`app/web/DESIGN.md`)

Authoritative specification for the LearnHarness modern **React + Vite + Tailwind CSS v4** desktop workbench. Synthesizes **Impeccable Operate/Read** discipline, **Linear hairline precision**, and the domain constants in [MECHANICS.md](../MECHANICS.md) / [mechanics.json](../mechanics.json).

> **Hard Invariants:**
> - Read-only respect for `app/MECHANICS.md` & `app/mechanics.json` numeric bounds, ladders, and phase/DAG/graph contracts.
> - **Operate + Read Hybrid:** Tool chrome disappears into dense task execution (`Operate`), while session explanations and practice prompts maintain calm editorial legibility (`Read`, `65–74ch`).
> - **Icons:** `lucide-react` SVG icons only (`14px` / `16px` / `18px`, `strokeWidth={1.75}`). Zero Unicode emoji icons.

---

## 1. Product Aesthetic & Color Tokens

Dark technical editorial craft anchored on `#141414` canvas, restrained neutral elevation, `1px` hairline borders (`rgba(255, 255, 255, 0.08)`), and warm amber (`#e8b84b`) reserved strictly for active focus, active selection, and primary focal highlights.

### 1.1 Surface Layering & Semantic Tokens

| Role | Token | Value | Usage |
|---|---|---|---|
| **Surface 0** | `--lh-surface-0` | `#0f0f10` | Collapsible left sidebar, recessed code/input wells |
| **Surface 1 (Canvas)** | `--lh-surface-1` | `#141414` | Primary app background, Knowledge Graph canvas, reading stream |
| **Surface 2 (Card)** | `--lh-surface-2` | `#1b1b1d` | Cards, quiz blocks, settings panels, inspector sections (aligned with `#1c1c1c`) |
| **Surface 3 (Elevated)** | `--lh-surface-3` | `#242427` | Hover surfaces, active sidebar row, popovers, table header/hover |
| **Interactive Accent** | `--lh-accent` | `#2a2a2a` | Secondary button fill, segmented control active pill, subtle chip fill |
| **Glass Overlay** | `--lh-glass` | `rgba(24, 24, 27, 0.82)` | Floating topbar, sticky session header, bottom graph composer (`backdrop-filter: blur(12px)`) |
| **Hairline Border** | `--lh-border-hairline` | `rgba(255, 255, 255, 0.08)` | Default structural dividers, card edges, table rules (`1px solid`) |
| **Border Subtle** | `--lh-border-subtle` | `#2b2b2b` | Fallback opaque hairline on canvas/non-composited surfaces |
| **Border Strong** | `--lh-border-strong` | `#434343` | Form inputs, active non-focus borders, `<dialog>` outer edge |
| **Foreground** | `--lh-fg` | `#e6e6e6` | Primary text, headings, primary inverse button fill |
| **Muted Foreground** | `--lh-fg-muted` | `#8d8d8d` | Metadata, secondary labels, timestamps, placeholders |
| **Active / Focus (Amber)** | `--lh-amber` | `#e8b84b` | `:focus-visible` ring, active `Probe/Plan/Teach` step, `current` DAG node, primary highlight |
| **Success / Done (Emerald)** | `--lh-success` | `#5bb98c` | `done` DAG node, correct quiz option, CLI healthy badge |
| **Danger / Error (Rose)** | `--lh-danger` | `#e06c75` | Incorrect quiz option, inline error banner, delete confirmation confirm action |

### 1.2 Birth-Session Cluster Halo Palette (`CLUSTER_PALETTE`)

Propositions are partitioned by earliest `provenance[0].chatId` and cycled deterministically across the 6 muted RGB hues from `app/ui/theme.py`:

| Index | Hue Name | RGB | Hex | Region / Badge Tint Usage |
|---|---|---|---|---|
| `0` | Muted Violet | `rgb(123, 94, 167)` | `#7b5ea7` | Canvas halo (`edgeAlpha: 0.2`), `14%` bg / `35%` border pill |
| `1` | Muted Teal | `rgb(62, 142, 126)` | `#3e8e7e` | Canvas halo, cluster pill |
| `2` | Muted Olive | `rgb(140, 138, 59)` | `#8c8a3b` | Canvas halo, cluster pill |
| `3` | Muted Indigo | `rgb(80, 104, 169)` | `#5068a9` | Canvas halo, cluster pill |
| `4` | Muted Rose | `rgb(158, 90, 111)` | `#9e5a6f` | Canvas halo, cluster pill |
| `5` | Muted Copper | `rgb(166, 117, 75)` | `#a6754b` | Canvas halo, cluster pill |

### 1.3 Tailwind v4 `@theme` Mapping (`src/index.css`)

```css
@import "tailwindcss";

@theme {
  --color-surface-0: #0f0f10;
  --color-surface-1: #141414;
  --color-surface-2: #1b1b1d;
  --color-surface-3: #242427;
  --color-accent: #2a2a2a;
  --color-border-hairline: rgba(255, 255, 255, 0.08);
  --color-border-strong: #434343;
  --color-fg: #e6e6e6;
  --color-fg-muted: #8d8d8d;
  --color-amber: #e8b84b;
  --color-success: #5bb98c;
  --color-danger: #e06c75;

  --font-sans: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
  --font-serif: "Newsreader", Georgia, Cambria, serif;
  --font-mono: "JetBrains Mono", "Cascadia Mono", Consolas, monospace;
}
```

### 1.4 Browser Surface Rules

Theme native browser surfaces from the palette:
- `::selection { background: rgba(232, 184, 75, 0.28); color: #e6e6e6; }`
- `caret-color: #e8b84b;`
- Scrollbars: `6px` thin, transparent track, `#2b2b2b` thumb (`#434343` on hover).
- Links inside prose: `text-underline-offset: 3px; text-decoration-color: rgba(230, 230, 230, 0.35);`.

---

## 2. Typography, Scale & Measure

Fixed `rem`/`px` scale (tight `1.125–1.2` Operate step ratio; no fluid `clamp()` display headings).

### 2.1 Font Stacks & Dynamic Settings

- **UI & Prose Sans:** `Inter, "Segoe UI", system-ui, sans-serif`
- **Session Serif (`sessionNameSerif: true`):** `Georgia, "Newsreader", serif` — applied exclusively to Classroom Session header titles and session H1 headings when enabled; reverts to `--font-sans` when `false`.
- **Technical Monospace:** `"JetBrains Mono", "Cascadia Mono", Consolas, monospace` — used strictly for code blocks, keyboard shortcuts (`Ctrl+K`), IDs (`n_*`, `arg_*`), model/effort tags, and `tabular-nums` counters.
- **User-Configurable Mechanics:**
  - `--lh-prose-size`: default `16px` (clamped `[12, 24]`).
  - `--lh-prose-leading`: `1.5` (range `1.5–1.6` for long-form blocks).
  - `--lh-heading-weight`: default `900` (clamped `[100, 900]`).

### 2.2 Fixed Type Scale

| Role | Size | Weight | Line-Height | Tracking | Font |
|---|---|---|---|---|---|
| **Session Title** | `18px` (`1.125rem`) | `700` | `1.25` | `-0.015em` | Serif (if enabled) / Sans |
| **Prose H1** | `calc(var(--lh-prose-size) * 1.375)` (`22px` @16) | `var(--lh-heading-weight)` (`700–900`) | `1.25` | `-0.02em` | Sans |
| **Prose H2** | `calc(var(--lh-prose-size) * 1.1875)` (`19px` @16) | `700` | `1.3` | `-0.01em` | Sans |
| **Prose Body** | `var(--lh-prose-size)` (`16px`) | `400` | `1.55` | `0` | Sans |
| **UI Body / Control** | `13px` (`0.8125rem`) | `500` | `1.4` | `0` | Sans |
| **UI Secondary / Table** | `12px` (`0.75rem`) | `400–500` | `1.4` | `0` | Sans |
| **Mono Badge / Kbd / ID** | `11.5px` (`0.72rem`) | `500` | `1.3` | `0` | Mono (`tabular-nums`) |

- **Reading Measure:** Classroom prose stream, KaTeX display blocks, Quiz cards, and Practice cards are constrained to `max-width: 68ch` (`65–74ch` range). Data tables (Chains Table, Settings Quota) expand to container width.
- **Tabular Numerals:** Enforce `font-variant-numeric: tabular-nums` on token counts (`4,096 / 150,000`), confidence sliders (`0%..100%`), quota percentages, node counts, and timers.

---

## 3. Spacing, Radius & Elevation

- **Spacing Scale (`4px` base):** `4px` (`1`), `8px` (`2`), `12px` (`3`), `16px` (`4`), `20px` (`5`), `24px` (`6`), `32px` (`8`). Tightly group related controls (`4–8px`), separate sections (`16–24px`), and maintain more margin above prose headings (`24px`) than below (`8px`).
- **Radius Scale:**
  - `4px` (`rounded-sm`): keyboard shortcut badges, inline code, checkboxes, table pills.
  - `6px` (`rounded-md`): buttons, inputs, sidebar rows, dropdown items, segmented control pills.
  - `8px` (`rounded-lg`): cards, quiz containers, DAG nodes, settings sections.
  - `12px` (`rounded-xl`): floating glass bars, composer pill, `<dialog>` overlays.
  - `9999px` (`rounded-full`): phase stepper dots, status indicators.
- **Elevation:** Flat hairline-first hierarchy (`1px solid var(--lh-border-hairline)`). Only floating glass overlays, `<dialog>`, and slide-in inspector drawers add soft drop shadow (`0 12px 32px rgba(0, 0, 0, 0.55)`). Zero neon glow halos or neobrutalist offset shadows.

---

## 4. Layout & Navigation Architecture

Desktop shell uses a fixed `100vh` viewport (`overflow: hidden` at shell root, independent scroll containers per pane).

```text
+--------------------+-------------------------------------------------------+
| Sidebar (272px)    | Active Workspace (flex-1, min-w-0)                    |
| surface-0 #0f0f10  |  - Knowledge Graph Home (Canvas / Chains Table)       |
| - Brand + Collapse |  - Classroom Session (Stream 68ch + Collapsible DAG)  |
| - Primary Actions  |  - Practice Strengthening (Domain Bar + Cards)        |
| - Ctrl+K Trigger   |                                                       |
| - Search + Filter  |  Overlays via native <dialog>:                        |
| - Session List     |  - Command Palette (Ctrl+K)                           |
| - Agents Dock      |  - CodeGraph Explorer                                 |
+--------------------+  - Settings (5 Tabs)                                  |
```

### 4.1 Collapsible Left Sidebar (`272px` expanded / `48px` collapsed rail)

- **Header:** Minimal Lucide SVG brand mark (`Network` or geometric `LearnHarness` glyph) + title + collapse toggle (`PanelLeftClose` / `PanelLeftOpen`, shortcut `Ctrl+B`).
- **Primary Actions:**
  - `+ New Session` (full-width hairline button, `height: 32px`)
  - `Ctrl+K` Command Palette trigger button showing `Search or jump…` + `<kbd>Ctrl K</kbd>` pill.
  - Workspace nav row: `Knowledge Graph`, `Practice`, `CodeGraph`, `Settings` (clear active state: `surface-3` fill + `border-hairline` + `#e6e6e6` label).
- **Session Filter & Search:**
  - Compact search input (`height: 30px`, Lucide `Search` icon, instant filter).
  - 3-way segmented filter: `All | Teaching | Practice` (`surface-1` track, `accent` active pill).
- **Session List:**
  - Single-line truncated title (`13px`) + subtle phase/mode dot or mono tag (`Probe` / `Plan` / `Teach` / `Practice`).
  - Hover reveals `Pencil` (inline rename input, `Enter` saves / `Escape` cancels) and `Trash2` (triggers inline non-blocking confirm: `Delete?` + `Check` / `X`).
- **Background Agents Dock (pinned bottom, `border-t border-hairline`):**
  - Compact collapsible status drawer showing active background tasks (`Extractor`, `Auditor`, `Prober`, `CodeGraph Scan`).
  - Uses deterministic `800ms` (10-frame × `80ms`) braille progress indicator in text status or crisp SVG spinner (`Loader2`, paused on `prefers-reduced-motion`) + task label + cancel/inspect trigger when applicable. Collapses to a single `28px` status line when idle.

### 4.2 Workspace 1: Knowledge Graph Home

- **Full-Bleed 60fps Canvas (`surface-1 #141414`):**
  - DPR-aware HTML5 `<canvas>` with pan/zoom (`wheel` zoom around cursor, drag pan, click node to select).
  - Renders birth-session blurred halo regions (`CLUSTER_PALETTE`, `DEFAULT_REGION_TUNING`: `dilation=20`, `blur=40`, `bitmap=256`, `edgeAlpha=0.2`), directed edges (`edgeWidth=1`, `arrowLength=2`), `arg_*` unpickable junction dots (`0.5 * LINK_DISTANCE`), `n_*` nodes (`nodeSize=2`), and zoom-gated labels (`labelZoom=0.5`, `labelSize=3`, `clusterLabelSize=14`).
- **Floating Glass Topbar (`top: 12px`, `left: 12px`, `right: 12px`, `height: 44px`, `glass`):**
  - Left: Segmented mode switch `Graph | Chains` + live graph counts (`42 nodes · 18 chains` in `tabular-nums`).
  - Right: `Fit View` (`Maximize2`), `Re-settle Layout` (`RefreshCw`), `Depth Mode` cycle (`Off | Vertical | Radial`), and `Quick Render` popover button.
- **Slide-In Node Inspector Drawer (`width: 360px`, right-anchored, `surface-2`, `border-l border-hairline`):**
  - Opens on node click (`Escape` or `X` closes).
  - Displays node ID (`n_*` mono copyable), birth-session cluster badge, proposition statement, provenance source links (clickable to jump to origin session), incoming premises & outgoing conclusions (`arg_*` chains), and action footer: `Explore in Session` (primary), `Practice Node` (secondary), and `Delete Node` (inline `Delete? ✓ ✕` cascade confirm).
- **Bottom Floating Command Composer (`bottom: 16px`, centered `max-width: 680px`, `glass`, `rounded-xl`):**
  - Single-row expanding textarea (`Start a new learning session or ask about a concept…`), attached CodeGraph repo pill (if set), active `strong` model/effort chip, and `Send` button (`Enter` submits, `Shift+Enter` newline).
- **Chains Table Mode (`Graph | Chains` toggle):**
  - Full-pane dense Operate table (`surface-1` rows, `surface-2` sticky header) listing `arg_*` implication chains: `Premises`, `→`, `Conclusion`, `Cluster`, `Created`, and inline `Delete? ✓ ✕` action (removes only `arg_*`, keeping `n_*` intact).

### 4.3 Workspace 2: Classroom Session

- **Sticky Glass Header (`height: 52px`, `glass`, `border-b border-hairline`):**
  - Left: Session title (serif when `sessionNameSerif=true`, click to inline-rename) + attached repo pill (if CodeGraph active).
  - Center: **3-Step Phase Stepper** `1. Probe › 2. Plan › 3. Teach`
    - Completed phase: `#5bb98c` check + muted label.
    - Active phase: `#e8b84b` indicator + `#e6e6e6` label.
    - Future phase: `#8d8d8d` label.
    - Strictly sequential (`probe → plan` on `tool-probe_done`; `plan → teach` on first `tool-quiz`/`tool-explain` with `nodeId`).
  - Right: Model/effort pill + session token meter (`tabular-nums`, e.g., `18.4k / 150k`) + `Plan DAG` panel toggle (`GitBranch`).
- **Centered Reading Stream (`flex-1`, `overflow-y-auto`, centered `max-width: 68ch`, `padding: 24px 20px 120px`):**
  - User turns: subtle `surface-2` pill/block aligned with editorial rhythm.
  - Assistant turns: unboxed prose on `surface-1` for effortless reading, KaTeX inline (`$...$`) and display (`$$...$$`) math, fenced code blocks in `surface-0` with language badge + `Copy` button.
  - Tool call chips (`lh-tool`): compact `surface-2` single-line expandable disclosure (`CodeGraph explore`, `probe_done`, `plan_tree`, `explain`) showing status icon (`Check`, `Loader2`, `AlertCircle`).
  - **Interactive Quiz Card (`surface-2`, `border border-hairline`, `rounded-lg`, `padding: 16px`):**
    - In `teach` phase, starts collapsed behind a clean `Check your understanding` disclosure bar (`ChevronRight` + prompt preview).
    - Expanded anatomy: question prompt -> deterministically shuffled single/multi-select options (`toolCallId`-seeded PRNG) + explicit `"I don't know"` option -> `0%..100%` confidence range slider with live `tabular-nums` readout -> `"YOUR THINKING"` monospace label + rationale textarea -> `Submit Answer` primary button.
    - Post-submit state: locks selection, highlights correct (`#5bb98c` tint `rgba(91,185,140,0.12)` + border) / incorrect (`#e06c75` tint `rgba(224,108,117,0.12)` + border), and renders grounded feedback.
- **Sticky Bottom Composer (`max-width: 68ch` centered inside stream footer):**
  - Auto-growing input, `Stop` button while streaming (`agy` NDJSON), `Attach Repo` / `CodeGraph` shortcut, and `Ctrl+Enter` / `Enter` send.
- **Collapsible Right SVG DAG Plan Tree (`width: 300px`, `surface-0`, `border-l border-hairline`):**
  - Interactive SVG directed acyclic graph (`{id, title}`, `{from, to}`):
    - `done`: `#5bb98c` border & check icon, `rgba(91,185,140,0.10)` fill.
    - `current`: `#e8b84b` border & dot, `rgba(232,184,75,0.12)` fill.
    - `next`: `rgba(255,255,255,0.28)` hairline border, `#e6e6e6` label (ready to teach).
    - `upcoming`: `border-hairline`, `#8d8d8d` label.
  - Clicking a DAG node scrolls the stream to its anchored `tool-explain` / `tool-quiz` turn or inserts a prompt reference.

### 4.4 Workspace 3: Practice Strengthening

- **Top Domain & Saved-Set Bar (`height: 52px`, `surface-0`/`glass`, `border-b border-hairline`):**
  - Cluster / domain selector (`<select>` or popover with node counts), saved practice-set chips, `Generate Practice` button, and live mastery summary (`4 / 6 reviewed` in `tabular-nums`).
- **Practice Stream (`max-width: 70ch` centered):**
  - **Open-Ended Reasoning Card (`surface-2`, `border border-hairline`, `rounded-lg`, `padding: 20px`):**
    - Source cluster pill + referenced node link (`n_*`).
    - Reasoning prompt prose (`16px`, `1.55` leading).
    - Response `<textarea>` (`surface-0`, `min-height: 112px`) + `Grade Response` / `Mark Reviewed` action row.
    - Collapsible `Show Hint` (`Lightbulb` icon) and `Model Solution` (`Eye` icon) disclosures — smoothly revealed inline, never hiding inside modals.
    - AI/self-grade feedback block (`#5bb98c` strong understanding, `#e8b84b` partial gap, `#e06c75` misconception) with `Retry` / `Open in Session` follow-up.

### 4.5 Native `<dialog>` Overlays

All three overlays use native HTML `<dialog>` (`showModal()`) for guaranteed top-layer stacking, native `Escape` dismissal, focus trapping, and `::backdrop { background: rgba(0, 0, 0, 0.65); backdrop-filter: blur(4px); }`.

1. **Command Palette (`Ctrl+K`):**
   - `width: min(580px, 92vw)`, `surface-2`, `rounded-xl`, `border-strong`.
   - Instant filter input at top + grouped keyboard-navigable results (`Actions`, `Sessions`, `Knowledge Nodes`, `Workspaces`) + footer key hints (`↑↓ Navigate`, `↵ Open`, `Esc Close`).
2. **CodeGraph Explorer (`width: min(880px, 94vw)`, `height: min(680px, 88vh)`):**
   - Header: target folder path input + `Browse` + status pill (`CodeGraph CLI active` in `#5bb98c` or `Read-only fallback scan` in `#e8b84b`).
   - Query bar: symbol/question input + `Explore` button.
   - Split body (`40% / 60%`): left list of matched symbols/files; right line-numbered monospace source & call-path preview (`surface-0`).
   - Footer: `Attach Repo to Active Session` primary action.
3. **Settings (`width: min(740px, 94vw)`, `height: min(640px, 88vh)`):**
   - Left or top **5-tab bar** (`role="tablist"`):
     1. **Engine & Quota:** `agy` binary status, quota pools table (`tabular-nums`), `Refresh Models & Quota` button.
     2. **Model Slots:** `strong` (Prober/Teacher), `cheap` (Extractor/Auditor/Grader), `vision` (Visual/PDF) model + `thinkingLevel` (`off..max`).
     3. **CodeGraph:** Enable toggle + `defaultRepo` path + `Init / Check Status`.
     4. **Knowledge Graph:** Extraction toggle, `extractionChunkTokens` (`>= 500`), `compaction.thresholdTokens` (`>= 32000`), and ladder `<select>` controls (`nodeSize`, `edgeWidth`, `arrowLength`, `labelZoom`, `regionBlur`, `regionEdgeAlpha`).
     5. **Appearance:** `sessionNameSerif` toggle, `proseFontSize` (`12..24px`), `headingWeight` (`100..900`) with live 2-line prose preview.
   - Sticky footer: validation inline note (if clamped) + `Cancel` + `Save Settings`.

---

## 5. Component States & Interaction Rules

Every interactive control must implement all 8 states consistently across workspaces:

| State | Visual & Behavioral Rule |
|---|---|
| **Default** | Primary CTA: `#e6e6e6` bg / `#141414` text (or `#e8b84b` bg / `#141414` text for high-priority focal confirm). Secondary: `surface-2` bg + `1px solid border-hairline`. Ghost: transparent + `#8d8d8d`. |
| **Hover** | Background steps up one neutral tier (`surface-2 -> surface-3`, ghost -> `rgba(255,255,255,0.06)`), text shifts to `#e6e6e6`, primary `#e6e6e6 -> #ffffff`. No scale bounce. |
| **Active (Pressed)** | Subtle `translateY(0.5px)` or darkened fill (`surface-3 -> accent`), `100ms`. |
| **Focus-Visible** | `:focus-visible { outline: 2px solid #e8b84b; outline-offset: 2px; }` on every button, link, input, slider, tab, and DAG node. Never suppress outline without amber ring. |
| **Disabled** | `opacity: 0.45; cursor: not-allowed; pointer-events: none;`. |
| **Loading** | Layout-matched **skeleton shimmer** (`surface-2` -> `surface-3` gradient sweep) for lists, inspector, and CodeGraph results; inline `Loader2` icon inside triggering buttons (`Save`, `Refresh`). Never block an entire pane with a centered spinner. |
| **Error** | Inline dismissible banner (`rgba(224,108,117,0.10)` bg, `1px solid rgba(224,108,117,0.40)` full border, `#e06c75` `AlertCircle` icon) stating the specific cause + `Retry` button + `X` dismiss. |
| **Empty** | Actionable teaching empty state on `surface-1` (no decorative illustration): concise 1-line explanation + direct CTA (`Start your first session`, `Select a cluster to practice`, `No matching chains`). |

### 5.1 Inline Non-Blocking Delete & Craft Refusals

- **Inline Delete Confirmation:** Clicking delete (`Trash2`) on a session row, node inspector, or chain row replaces the trash icon inline with `Delete?` + `Check` (`#e06c75` hover fill) and `X` (`#8d8d8d` cancel). Clicking outside or pressing `Escape` cancels automatically. **Never call `window.confirm()`.**
- **Design Refusals (Strict):**
  - No one-sided colored border strips on rounded cards (use full `1px` borders, subtle background tints, or leading icons/pills).
  - No nested cards inside cards; separate sub-groups with `1px` horizontal hairlines or `surface-0` recessed code/input wells.
  - No eyebrow labels above headings (`SESSION PROBE` above heading); let the heading and stepper speak.

---

## 6. Accessibility (WCAG 2.2 AA) & Motion

### 6.1 Verified Contrast Ratios

All primary surface/foreground pairings exceed WCAG 2.2 AA (`>= 4.5:1` normal text, `>= 3.0:1` large text / UI graphics):

| Foreground | Background | Ratio | Pass Level |
|---|---|---|---|
| `#e6e6e6` (FG) | `#0f0f10` (Surface 0) | `15.35:1` | AAA |
| `#e6e6e6` (FG) | `#141414` (Surface 1) | `14.76:1` | AAA |
| `#e6e6e6` (FG) | `#1b1b1d` (Surface 2) | `13.78:1` | AAA |
| `#e6e6e6` (FG) | `#242427` (Surface 3) | `12.40:1` | AAA |
| `#8d8d8d` (Muted) | `#0f0f10` (Surface 0) | `5.77:1` | AA |
| `#8d8d8d` (Muted) | `#141414` (Surface 1) | `5.55:1` | AA |
| `#8d8d8d` (Muted) | `#1b1b1d` (Surface 2) | `5.18:1` | AA |
| `#8d8d8d` (Muted) | `#242427` (Surface 3) | `4.66:1` | AA |
| `#e8b84b` (Amber) | `#141414` / `#1b1b1d` | `9.99:1` / `9.33:1` | AAA |
| `#141414` (On Amber) | `#e8b84b` (Amber) | `9.99:1` | AAA |
| `#5bb98c` (Success) | `#141414` / `#1b1b1d` | `7.69:1` / `7.18:1` | AAA |
| `#e06c75` (Danger) | `#141414` / `#1b1b1d` | `5.76:1` / `5.38:1` | AA |

### 6.2 Hit Targets, Keyboard & ARIA

- **Hit Targets (SC 2.5.8):** Minimum `24×24px` clickable target on every icon button, delete trigger, chip dismiss, and stepper item (`32px–36px` standard height for buttons/inputs; `28px` compact icon buttons with padding).
- **Keyboard Navigation:**
  - `Ctrl+K`: Open Command Palette `<dialog>`.
  - `Ctrl+B`: Toggle left sidebar.
  - `Escape`: Close active `<dialog>`, close Inspector Drawer, or cancel inline rename/delete.
  - `ArrowUp` / `ArrowDown` + `Enter`: Navigate Command Palette items and Settings tabs (`role="tablist"` / `role="tab"`).
- **Screen Reader Semantics:** Live `aria-live="polite"` region for streaming completion, background extraction completion, and quiz grading feedback; descriptive `aria-label` on all icon-only controls.

### 6.3 Motion Budget

- **Timing:** `150ms–200ms cubic-bezier(0.2, 0, 0, 1)` strictly for state transitions (`background-color`, `border-color`, `color`, `opacity`, and `transform` on Inspector Drawer / collapsible disclosures).
- **No Page-Load Choreography:** Workspaces render directly into the task without staggered card entrances.
- **Reduced Motion:**
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
  ```
  When `prefers-reduced-motion: reduce` matches, also disable skeleton shimmer animation and settle graph layout instantaneously without ambient micro-drift.
