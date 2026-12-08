---
trigger: glob
globs: "app/web/**/*"
description: "React 19 + TypeScript + Tailwind v4 frontend invariants: streaming safety, accessibility, and Python SSOT alignment."
---

# React Frontend Invariants

- Stack is React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, and KaTeX (`remark-math` + `rehype-katex`), styled per `app/web/DESIGN.md`.
- Strip both open and closed ` ```lh-tool ... ``` ` blocks from live streaming previews in `SessionWorkspace` / `App.tsx` so raw JSON and `correctAnswer` never leak (`UX2`).
- Keep `QuizCard` confidence disabled/zeroed when `"I don't know"` is active, and specify full dependency arrays on keyboard shortcut `useEffect` hooks (`UX4`).
- Prefer backend Python (`app/core/`) as single source of truth for derived phase/plan/quiz states (`S2`) and preserve `K4` Canvas Graph + `K6` `ProseMarkdown` renderers.
- Verify UI edits with `npm run build` inside `app/web/` and live DOM/SSE/console checks via `lh-chrome-devtools` (`0` console/network errors).
