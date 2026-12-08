---
name: lh-ui-verify
description: "Verify LearnHarness React 19 UI live in lh-chrome-devtools (DOM snapshots, screenshots, KaTeX math, QuizCard, Learning & Tone controls, SSE streaming, 0 console or network errors) or capture legacy Tkinter screenshots."
compatibility: "Windows 11, PowerShell 5.1, Node 20+, React 19, Python 3.12 (app/.venv), lh-chrome-devtools"
metadata:
  version: "2.0.0"
  origin: "custom"
---

# LearnHarness UI Verification

Validates built UI bundles and live browser interactions against an isolated temporary `LH_DATA_DIR` so user sessions in `app/data/` stay untouched.

## Pick Your Verification Depth

- **Fast build sanity:** Run `npm run build` (`tsc -b && vite build`) inside `app/web/` whenever React/TS files change (always required before `--serve-only` verification so `app/web/dist` isn't stale).
- **Targeted flow QA (`lh-chrome-devtools`):** Launch `.\app\.venv\Scripts\python.exe app/main.py --serve-only --port 18421` with `$env:LH_DATA_DIR` set to a temp folder, open `http://127.0.0.1:18421/` with `new_page`, inspect landmarks with `take_snapshot`, exercise the changed flow (e.g., `Learning & Tone` tab presets/reset, Active Tone popover, `QuizCard`, `GraphWorkspace`), and check `list_console_messages` + `list_network_requests` for 0 HTTP `>= 400` failures (especially after keep-alive `POST` requests with `{}` bodies).
- **Visual/layout check:** Call `take_screenshot` to confirm dark editorial `#141414` surfaces, readable KaTeX typography, `68ch` measure, and no clipping or raw ```` ```lh-tool ```` leakage (`UX2`).
- **Legacy Tkinter fallback (`S1`, only if `app/ui/` changed):** Run `.\app\.venv\Scripts\python.exe app/main.py --screenshot <out.png> --view graph --frames 120` cleanly without stealing window focus.

## Cleanup Discipline

Always close temporary Chrome pages, terminate the background `--serve-only` / Vite task via `manage_task`, and delete your temp `LH_DATA_DIR` folder before wrapping up.

## Composes With

- `web-design-guidelines` and `impeccable` (visual & WCAG 2.2 AA review), `react-best-practices` (re-render refactoring), and `verification-before-completion`.
