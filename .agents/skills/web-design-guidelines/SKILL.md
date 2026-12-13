---
name: web-design-guidelines
description: "Audit and enforce LearnHarness web UI design, layout, and WCAG 2.2 AA accessibility rules against app/web/DESIGN.md and Vercel Web Interface Guidelines. Use when reviewing or styling Tailwind v4 components, dark editorial #141414 surfaces, KaTeX math readability, keyboard navigation, focus-visible rings, ARIA live regions, or contrast ratios, or when emitting terse file:line UI audit findings. Do NOT use for React state/hook refactoring (use react-best-practices) or backend Python work."
compatibility: "Windows 11, React 19, Tailwind CSS v4, KaTeX, Chrome DevTools MCP (lh-chrome-devtools)"
metadata:
  version: "1.0.0"
  origin: "adapted"
  source: "https://github.com/vercel-labs/agent-skills"
---

# Web Design & Accessibility Guidelines — LearnHarness

Audits and guides UI implementation in `app/web/src/` against `app/web/DESIGN.md`, `app/MECHANICS.md`, and WCAG 2.2 AA.

## When to Use

- Auditing React 19 + Tailwind CSS v4 components (`app/web/src/components/`) for contrast, focus management, keyboard navigation, ARIA semantics, or motion safety.
- Styling new or updated views (`GraphWorkspace`, `SessionWorkspace`, `PracticeWorkspace`, `FlashcardsWorkspace`, `SettingsModal`, `CodeGraphModal`).
- Reviewing UI diffs to produce terse `file:line` accessibility and craft findings.

## When NOT to Use

- Fixing React re-render waterfalls, `useEffect` dependencies, or hook architecture (use `react-best-practices`).
- Modifying Python API routes (`app/server/api.py`) or frozen legacy Tkinter views (`app/ui/`).
- Running end-to-end backend test suites without UI changes (use `verification-before-completion`).

## Step-by-Step Procedure

1. **Enforce Palette & Surface Hierarchy (`app/web/DESIGN.md`, `app/web/src/index.css`)**
   - Anchor primary canvas on `--lh-surface-1` (`#141414`), sidebars/wells on `--lh-surface-0` (`#0f0f10`), cards/dialogs on `--lh-surface-2` (`#1b1b1d`), and hover/popovers on `--lh-surface-3` (`#242427`).
   - Use `1px` hairline dividers (`rgba(255, 255, 255, 0.08)` or `#2b2b2b`), `#e6e6e6` foreground, `#8d8d8d` muted text, `#5bb98c` success, `#e06c75` danger, and reserve `#e8b84b` (amber) strictly for `:focus-visible`, active `Probe/Plan/Teach` step, `current` DAG node, and focal selection.
   - Maintain `CLUSTER_PALETTE` 6 muted hues (`#7b5ea7`, `#3e8e7e`, `#8c8a3b`, `#5068a9`, `#9e5a6f`, `#a6754b`) for birth-session halos and cluster pills.

2. **Enforce Typography, Measure & Iconography**
   - Constrain reading streams (`ProseMarkdown.tsx`, `QuizCard.tsx`, `PracticeWorkspace.tsx`) to `65–74ch` (`68ch` target) with `--lh-prose-size` (`16px`, clamped `[12, 24]`), `--lh-prose-leading` (`1.5`), and `--lh-heading-weight` (`900`, clamped `[100, 900]`).
   - Apply `sessionNameSerif` (`Georgia, "Newsreader", serif`) only to Classroom Session header titles/H1s when enabled.
   - Enforce `font-variant-numeric: tabular-nums` on token counters, confidence sliders (`0%..100%`), quota tables, and timers.
   - Use `lucide-react` SVG icons (`14px`/`16px`/`18px`, `strokeWidth={1.75}`); never use Unicode emoji icons.

3. **Enforce Contrast, Hit Targets & Focus (`WCAG 2.2 AA`)**
   - Verify text contrast `>= 4.5:1` (`#8d8d8d` on `#242427` is `4.66:1`; do not dim muted text further on `surface-3`) and UI graphics `>= 3.0:1`.
   - Enforce minimum `24x24px` clickable hit targets (`SC 2.5.8`) on every icon button, delete trigger, chip dismiss, and stepper node.
   - Keep `:focus-visible { outline: 2px solid #e8b84b; outline-offset: 2px; }` active on every interactive element; never apply `outline: none` without a visible amber replacement.

4. **Enforce Dialog, Keyboard & Screen-Reader Semantics**
   - Use native `<dialog>` (`NativeDialog.tsx`, `showModal()`) for `CommandPalette.tsx` (`Ctrl+K`), `CodeGraphModal.tsx`, and `SettingsModal.tsx` (`role="tablist"` / `role="tab"`, `ArrowUp`/`ArrowDown`/`Enter`, `Escape`).
   - Support `Ctrl+B` sidebar toggle, `[1]`–`[9]` active `QuizCard` shortcuts (only when focus is outside inputs/textareas), and `Space` / `1`–`4` in `FlashcardsWorkspace.tsx` (`UX8`).
   - Provide descriptive `aria-label` on icon-only buttons, `aria-expanded` on disclosures, and `aria-live="polite"` announcements for streaming completion and grading feedback.

5. **Enforce Design Refusals & Motion Budget**
   - Reject one-sided colored border strips on rounded cards, nested cards inside cards, eyebrow labels above headings, and `window.confirm()` dialogs (use `InlineConfirmDelete.tsx`).
   - Limit transitions to `150ms–200ms cubic-bezier(0.2, 0, 0, 1)` and ensure `@media (prefers-reduced-motion: reduce)` disables shimmer/drift animations.

6. **Report Audit Findings in Terse `file:line` Format**
   - Group findings by workspace (`Global`, `GraphWorkspace`, `SessionWorkspace`, `SettingsModal`, etc.) using `app/web/src/...:<line> — <rule>: <issue> -> <fix>`.

## Input / Output Contract

| Token / Rule (`app/web/DESIGN.md`) | Exact Value / Constraint | Verified Contrast / Scope |
|---|---|---|
| `--lh-surface-0` / `--lh-surface-1` | `#0f0f10` / `#141414` | Sidebar/wells vs primary canvas |
| `--lh-surface-2` / `--lh-surface-3` | `#1b1b1d` / `#242427` | Cards/dialogs vs hover/popovers |
| `--lh-fg` / `--lh-fg-muted` | `#e6e6e6` / `#8d8d8d` | `14.76:1` AAA / `4.66:1` AA on surface-3 |
| `--lh-amber` / `--lh-success` / `--lh-danger` | `#e8b84b` / `#5bb98c` / `#e06c75` | `:focus-visible` & active step / done / error |
| Reading measure & prose size | `65–74ch` (`68ch`), `16px` `[12, 24]` | `ProseMarkdown`, `QuizCard`, `PracticeWorkspace` |
| Minimum tap target (`SC 2.5.8`) | `24x24px` (`28–36px` controls) | Icon buttons, delete triggers, chips, tabs |

- **Inputs:** Component paths under `app/web/src/` or a live dev URL (`http://127.0.0.1:5173` / `18421`).
- **Outputs:** Either terse `file:line` audit findings or compliant TSX/CSS edits adhering to `app/web/DESIGN.md` and `app/MECHANICS.md`.

## Edge Cases & Gotchas

- KaTeX display formulas (`$$...$$`) inside `ProseMarkdown.tsx` can overflow narrow mobile/split panes; wrap long equations with `overflow-x: auto` without breaking `68ch` prose measure.
- `app/MECHANICS.md` / `app/mechanics.json` store canonical palette and typography bounds; never drift hardcoded CSS values out of sync (`lh-docs-sync`).
- Always skip input/textarea/contentEditable targets when handling global single-key shortcuts (`[1]`–`[9]`, `Space`).

## Verification Gate

1. Build frontend cleanly: `npm run build` in `app/web/` (`tsc -b && vite build`).
2. Check mechanics sync if design constants changed (`check_mechanics_sync.py --help` first).
3. Inspect live contrast, focus ring, `<dialog>` focus trap, and `0` console errors via `lh-chrome-devtools` (`lh-ui-verify`).
