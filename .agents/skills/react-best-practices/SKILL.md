---
name: react-best-practices
description: "Optimize and refactor LearnHarness React 19, TypeScript 5.7, Vite 6, and Tailwind v4 UI components using 8 prioritized performance categories (async waterfalls, bundle size, SSE fetching, re-renders, Canvas/DOM rendering, Set/Map lookups, derived state, and component composition). Use when refactoring GraphWorkspace, SessionWorkspace, SettingsModal, App.tsx, QuizCard, or ProseMarkdown, or fixing React streaming/re-render bugs. Do NOT use for visual color/contrast/a11y audits (use web-design-guidelines) or Python backend edits."
compatibility: "Windows 11, Node 20+, Vite 6, React 19, TypeScript 5.7, Tailwind CSS v4"
metadata:
  version: "1.0.0"
  origin: "adapted"
  source: "https://github.com/vercel-labs/agent-skills"
---

# React Best Practices — LearnHarness Web UI

Prioritized React 19 performance and refactoring rules adapted for `app/web/src/`. Apply high-impact fixes (waterfalls, bundle size, re-renders) before micro-optimizations.

## When to Use

- Refactoring monolithic UI components (`app/web/src/App.tsx`, `GraphWorkspace.tsx`, `SettingsModal.tsx`, `SessionWorkspace.tsx`).
- Eliminating unnecessary re-renders during live SSE streaming or Canvas graph interactions (`UI1`, `K4`).
- Fixing `useEffect` dependency bugs, state waterfalls, or raw tool-fence leakage during streaming (`UX2`, `UX4`, `S5`).
- Replacing heavy client domain duplication (`app/web/src/lib/domain.ts`) with derived backend state (`S2`).

## When NOT to Use

- Auditing WCAG 2.2 AA contrast, focus rings, ARIA semantics, or `app/web/DESIGN.md` tokens (use `web-design-guidelines`).
- Running live browser verification or Tkinter fallback screenshots (use `lh-ui-verify`).
- Editing Python HTTP/SSE endpoints or domain engines under `app/server/` or `app/core/`.

## Step-by-Step Procedure

1. **Eliminate Async Waterfalls (`app/web/src/App.tsx`, `app/web/src/lib/api.ts`)**
   - Batch independent initial fetches inside `loadBootstrap` via `api.bootstrap()` or `Promise.all(...)` instead of sequential `await` chains.
   - Start non-dependent async calls before awaiting user/UI transitions, and avoid re-fetching full bootstrap payloads when an SSE delta suffices.

2. **Optimize Bundle Size (`app/web/vite.config.ts`, `app/web/src/App.tsx`)**
   - Lazy-load heavy optional modals (`DrawingPadModal.tsx`, `CodeGraphModal.tsx`, `SettingsModal.tsx`) with `React.lazy` + `Suspense` so initial `GraphWorkspace` paint stays fast.
   - Import icons directly from `lucide-react` (`strokeWidth={1.75}`) and keep KaTeX (`remark-math` + `rehype-katex`) isolated in `ProseMarkdown.tsx` (`K6`).

3. **Consolidate Client Fetching & SSE Resync (`S5`)**
   - Maintain a single `EventSource("/api/events")` subscription in a dedicated hook (`useSessionStream`) with exponential reconnect backoff and automatic state resync on reconnect.
   - Never open duplicate `EventSource` connections inside child workspaces.

4. **Prevent Re-Render Cascades (`UI1`, `UX4`)**
   - Isolate high-frequency `streamingMap` / `turnStageMap` updates from static message history (`memo` on settled message items and `QuizCard`).
   - Extract cohesive hooks (`useAppBootstrap`, `useSessionStream`, `useGraphCanvas`) out of `App.tsx` (28 `useState` calls) and split `SettingsModal.tsx` into tab subcomponents (`EngineTab`, `ModelsTab`, `CodeGraphTab`, `GraphTab`, `AppearanceTab`, `PromptsTab`) without adding Redux/Zustand.
   - Always specify complete dependency arrays on `useEffect` keyboard listeners (e.g., `[1]`–`[9]` shortcuts in `QuizCard.tsx` and `Space`/`1`–`4` in `FlashcardsWorkspace.tsx`).

5. **Preserve Canvas & Markdown Rendering Performance (`K4`, `K6`)**
   - Keep `GraphWorkspace.tsx` on HiDPI `<canvas>` (`devicePixelRatio`) with 4-anchor collision-avoidant label placement (`rectsOverlap` + `placedLabels`); do not swap in D3/Cytoscape unless active nodes exceed thousands.
   - Apply `content-visibility: auto` on off-screen settled transcript blocks in `SessionWorkspace.tsx`, and keep `ProseMarkdown.tsx` pure (`ReactMarkdown` + `remark-gfm` + `remark-math` + `rehype-katex`).

6. **Use `Set`/`Map` for O(1) Lookups**
   - Index `n_*` propositions, `arg_*` chains, `sourceTitles`, and `selected` node sets with `Map`/`Set` inside `useMemo` instead of repeated `.find()` / `.includes()` inside render loops.

7. **Use Lazy State Init & Derived State (`S2`)**
   - Compute `phaseAt3`, `dueCards`, and `decks` via `useMemo` rather than mirroring them in `useState` + `useEffect`.
   - Use `useState(() => ...)` for expensive initializers, and prefer backend-computed DAG/quiz/phase fields (`S2`) over duplicating Python rules in `app/web/src/lib/domain.ts`.

8. **Keep Streaming Tool Extraction Safe (`UX2`)**
   - Pass raw streaming buffers through `stripStreamingToolFences()` (`App.tsx`) before rendering `ProseMarkdown` so neither unclosed nor closed ` ```lh-tool ` blocks leak `correctAnswer` JSON.

## Input / Output Contract

| Component (`app/web/src/`) | Current Burden (`UI1`/`K4`/`K6`) | Target Refactoring Rule |
|---|---|---|
| `App.tsx` | 28 `useState` hooks + SSE | Extract `useAppBootstrap` & `useSessionStream` (`S5`) |
| `GraphWorkspace.tsx` | 1,383 lines + Canvas labels | Keep HiDPI `<canvas>` & `rectsOverlap` (`K4`); extract hooks |
| `SettingsModal.tsx` | 1,017 lines monolith | Split per tab (`Engine`, `Models`, `CodeGraph`, `Graph`, `Appearance`, `Prompts`) |
| `SessionWorkspace.tsx` | High-frequency stream text | Isolate `streamingText` from settled messages; `stripStreamingToolFences` |
| `QuizCard.tsx` | `[1]`–`[9]` keyboard listener | Full `useEffect` deps (`UX4`); `seededShuffle` by `toolCallId` |
| `ProseMarkdown.tsx` | GFM + KaTeX + Copy code | Preserve pure renderer (`K6`); no unnecessary wrapper state |

- **Inputs:** Target component path(s) in `app/web/src/` and the performance, refactor, or state bug goal.
- **Outputs:** Surgical TypeScript/React diffs preserving `types/api.ts` contracts, `DESIGN.md` tokens, and `K4`/`K6` invariants, followed by clean `tsc -b && vite build` output.

## Edge Cases & Gotchas

- `QuizCard.tsx` shuffles quiz options deterministically via `seededShuffle(opts, toolCallId)` — never call `Math.random()` during render.
- When `prefers-reduced-motion: reduce` is active, `GraphWorkspace.tsx` must settle layout without ambient drift.
- Never replace `NativeDialog.tsx` (`<dialog>.showModal()`) with custom portal traps that break native `Escape` or focus restoration.
- Never call `window.confirm()`; preserve `InlineConfirmDelete.tsx` for destructive row/node actions.

## Verification Gate

1. Run TypeScript + Vite production build inside `app/web/`:
   - `npm run build` (`tsc -b && vite build` must exit `0` with `0` TS errors).
2. If backend/domain contracts were touched, run:
   - `.\scripts\verify_all.ps1` (check `--help` / `-?` first).
3. Visually verify rendered DOM, console (`0` errors), and SSE behavior via `lh-ui-verify` (`lh-chrome-devtools`).
