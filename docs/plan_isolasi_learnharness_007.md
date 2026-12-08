# Rencana Lengkap Isolasi & Ekosistem Mandiri: `D:\CODE-REPO\learn-harnes-0-07`

- **Target Workspace:** `D:\CODE-REPO\learn-harnes-0-07` (LearnHarness v0.7.0 — Local Antigravity CLI + CodeGraph Rebuild)
- **Lingkungan Host:** Windows 11 + PowerShell + Antigravity CLI (`agy`) / Antigravity IDE + GitHub (`origin/main`)
- **Prinsip Pengadaan (Search-First, Adopt-Before-Build):** Semua kebutuhan **MCP, Plugin, Skill, Agent, dan Rules** dicari dan diaudit terlebih dahulu dari ekosistem *open-source* terverifikasi di internet. Komponen yang sudah ada dan matang **diadopsi/diadaptasi lokal** ke dalam `.agents/`. Hanya komponen spesifik-domain LearnHarness yang belum tersedia di internet yang **dibuat kustom** mengikuti standar kualitas resmi (`agentskills.io` + Google Antigravity 2.0+).
- **Cakupan Dua Pilar Seimbang:**
  1. **Pilar Engineering, Maintenance, Patch & Release** (Python backend, React 19/Vite/Tailwind v4, PyWebView/Tkinter, token tuning `agy`, QA, dependency patch, PyInstaller `.exe`).
  2. **Pilar Pembelajaran & Pedagogi Inti Aplikasi** (`Probe -> Plan DAG -> Teach -> Side Chat + Cite -> Knowledge Graph -> PDF/Obsidian -> Practice Grader -> FSRS-6 Flashcards -> Codebase Study Mode -> Cross-Session Adaptive Learner Profile`).

## 1. Hasil Riset Ekosistem Internet: Katalog Adopsi vs Buat Kustom

Berikut hasil pencarian sumber primer (GitHub, npm, PyPI, `agentskills.io`, dan Google Antigravity Docs) untuk menentukan mana yang **langsung diadopsi/diadaptasi** dan mana yang **harus dibuat kustom**:

### A. MCP Servers (Terverifikasi di Internet -> Dilokalisasi dengan Prefix `lh-*`)

| Nama Lokal (`lh-*`) | Sumber Terverifikasi di Internet | Perintah / Paket | Kategori & Peran di `learn-harnes-0-07` | Keputusan |
|---|---|---|---|---|
| **`lh-chrome-devtools`** | [Chrome DevTools MCP (Google)](https://github.com/mcp/chromedevtools/chrome-devtools-mcp) | `npx -y chrome-devtools-mcp` | **Dev + UX Belajar:** Inspeksi live React 19, KaTeX, `QuizCard`, console error, screenshot, dan network SSE `/api/events`. | **Adopsi Lokal** (fallback: `chrome-devtools` global) |
| **`lh-context7`** | [Context7 MCP (Upstash)](https://www.devtoolsdaily.com/directory/mcp-servers/context7/) | `npx -y @upstash/context7-mcp` | **Dev + Materi:** Dokumentasi resmi terbaru React 19, Vite 6, Tailwind v4, PyWebView, PyInstaller, KaTeX, pypdf. | **Adopsi Lokal** |
| **`lh-pdf-docling`** | [Docling MCP (IBM / LF AI & Data)](https://github.com/docling-project/docling-mcp) | `uvx --from docling-mcp docling-mcp-server` | **Pembelajaran:** Ekstraksi presisi PDF/DOCX/LaTeX/tabel/rumus untuk menguji & meningkatkan ingestion Knowledge Graph (`pdf_obsidian.py`). | **Adopsi Lokal** (atau adaptasi dari `dockling`/`pdfcraft` global di mesin) |
| **`lh-obsidian-vault`** | [trsdn/obsidian-mcp](https://github.com/trsdn/obsidian-mcp) (alt: [nbaradar/obsidian-mcp-server](https://github.com/nbaradar/obsidian-mcp-server)) | `uvx --from trsdn-obsidian-mcp obsidian-mcp` (`OBSIDIAN_VAULT_PATH` + `OBSIDIAN_READ_ONLY=1`) | **Pembelajaran:** Verifikasi lokal hasil ekspor Knowledge Graph LearnHarness ke format Obsidian (`[[wikilinks]]`, frontmatter, struktur folder) tanpa plugin REST. | **Adopsi Lokal** (dikunci ke folder uji/export lokal repo) |
| **`lh-fetch-docs`** | [Official MCP Fetch Server (Anthropic)](https://github.com/modelcontextprotocol/servers/tree/main/src/fetch) | `uvx mcp-server-fetch` (atau `pip install mcp-server-fetch`) | **Pembelajaran:** Mengambil dokumentasi kurikulum, paper, dan spesifikasi algoritma FSRS-6 dalam format Markdown bersih. | **Adopsi Lokal** |
| **`lh-codegraph`** | Binary `codegraph` lokal (sudah terindeks di `.codegraph/`); referensi alt: [DeusData/codebase-memory-mcp](https://github.com/DeusData/codebase-memory-mcp) | Adaptasi command `codegraph` lokal dari mesin | **Dev + Belajar:** Navigasi simbol Python/TS untuk maintenance **sekaligus** mendukung & menguji *Codebase Study Mode*. | **Adaptasi Lokal** (dikunci ke `D:\CODE-REPO\learn-harnes-0-07`) |
| **`lh-filesystem`** *(opsional)* | [Official MCP Filesystem Server](https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem) | `npx -y @modelcontextprotocol/server-filesystem D:\CODE-REPO\learn-harnes-0-07` | **Isolasi:** Akses baca/tulis file yang disandbox ketat hanya di dalam root proyek. | **Adopsi Opsional** |
| **Referensi Benchmark KG Belajar** | [zcsabbagh/knowledge-graph-mcp](https://github.com/zcsabbagh/knowledge-graph-mcp) | `git clone` / inspeksi skema FastMCP | **Pembelajaran (Referensi):** Pola *multi-dimensional mastery tracking*, *misconception tracking*, dan *spaced repetition* untuk merancang *Cross-Session Adaptive Learner Profile*. | **Referensi / Opsional Uji** |
| **`graphify` / `github`** | Server global yang sudah terpasang di mesin | Global fallback | **Ops / Makro:** Graf makro dokumentasi atau manajemen issue/PR GitHub. | **Global Fallback Terkontrol** |
| **`ai-memory` / `claude-mem`** | Plugin/MCP memori lintas-proyek global | — | Berisi memori non-LearnHarness yang mencemari isolasi proyek. | **Dikecualikan / Override** |

### B. Skills, Agent Packs & Plugins (Adopsi/Adaptasi dari Internet vs Buat Kustom)

| Kebutuhan di `learn-harnes-0-07` | Sumber Open-Source Terverifikasi di Internet | Keputusan |
|---|---|---|
| **Pola Workspace `.agents/`, Guard Hook `PreToolUse` & Plugin Bundle** | [vudovn/ag-kit](https://github.com/vudovn/ag-kit) & [affaan-m/ECC (Antigravity Guide)](https://github.com/affaan-m/ECC/blob/main/docs/ANTIGRAVITY-GUIDE.md) | **Adaptasi Pola & Struktur** (tanpa menarik 20+ agent/300+ skill yang tidak relevan agar konteks tetap ringan) |
| **Engineering Core (TDD, Systematic Debugging, Verification, Plans)** | [obra/superpowers](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fobra%2Fsuperpowers) (dukungan native Antigravity) & [rmyndharis/antigravity-skills](https://github.com/rmyndharis/antigravity-skills) | **Adopsi / Cherry-Pick Lokal** ke `.agents/skills/` (disesuaikan ke `app\.venv` & `unittest`) |
| **React 19 Performance, Web A11y, Component Refactor & Docs Writing** | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) (`react-best-practices`, `web-design-guidelines`, `composition-patterns`, `writing-guidelines`) | **Adopsi / Cherry-Pick Lokal** ke `.agents/skills/` (sangat cocok untuk refactor `GraphWorkspace.tsx` & `SettingsModal.tsx`) |
| **Active-Recall Tutor, Source-Cited Slides/PDF & Mistake Log Lintas Sesi** | [ZeKaiNie/universal-examprep-skill](https://github.com/ZeKaiNie/universal-examprep-skill) (`npx skills add ZeKaiNie/universal-examprep-skill`) & [24kchengYe/human-skill-tree](https://github.com/24kchengYe/human-skill-tree) | **Adopsi & Adaptasi Lokal** sebagai fondasi pedagogi & benchmark untuk `lh-learner-profile-engine` dan `lh-practice-fsrs-tuning` |
| **Domain Spesifik LearnHarness** (5 prompt `lh-tool`, `agy_client.py` token `T1`–`T10`, `MECHANICS.md` sync, FSRS-6 21 bobot, JSONL Knowledge Graph `n_*`/`arg_*`, PyInstaller `.exe`, 9 agent `lh-*`, 6 rule proyek, plugin `learnharness-ops`) | *Tidak ada di internet (spesifik arsitektur internal LearnHarness v0.7.0)* | **Buat Kustom Berkualitas Tinggi** mengikuti standar resmi Bagian 3 |

## 2. Arsitektur Isolasi 3 Lapis (Strict Project Isolation)

1. **Lapis 1 — Isolasi Workspace & Precedence Contract (`.agents/` + `GEMINI.md` + `.geminiignore`):**
   - Pastikan `D:\CODE-REPO\learn-harnes-0-07\.git` adalah root Git mandiri agar traversal `.agents/skills/` ke parent berhenti di sini.
   - Deklarasi **Strict Isolation Contract** di baris teratas `GEMINI.md` dan `.agents/rules/00-isolation-and-boundaries.md` (`trigger: always_on`): abaikan parent `D:\CODE-REPO\GEMINI.md`, `D:\CODE-REPO\.agent\`, serta global `~/.gemini/config/skills/` & `~/.gemini/config/rules/`.
   - Semua 9 custom agent di `.agents/agents/*.md` wajib menyetel `inheritCustomizations: false` (isolasi total dari skill/rule global) dan `inheritMcp: true` (akses terkontrol ke MCP `lh-*` + fallback resmi).
   - `.geminiignore` mengecualikan `app/.venv/`, `app/web/node_modules/`, `app/web/dist/`, `dist/`, `build/`, dan artefak read-only Craft Anything (`capture/`, `checks/`, `inbox/`, `investigation.cany/`).
   - `.agents/hooks.json` (`PreToolUse`) memblokir penulisan ke luar `D:\CODE-REPO\learn-harnes-0-07`, artefak read-only Craft Anything, dan penghapusan destruktif `app/data/`.
2. **Lapis 2 — MCP & Plugin Local-First (`lh-*`) + Global Fallback Terkontrol:**
   - Semua MCP lokal di `.agents/mcp_config.json` wajib berprefix `lh-` karena di Antigravity nama server yang sama dengan server global yang sedang berjalan akan ditahan oleh server global.
   - Plugin lokal `.agents/plugins/learnharness-ops/` membungkus skrip validasi/audit dengan `${PLUGIN_ROOT}` dan divalidasi memakai `agy plugin validate --strict`.
3. **Lapis 3 — Isolasi Runtime Aplikasi & Dev Launcher:**
   - `scripts/dev_session.ps1` untuk sesi development/agy terisolasi.
   - Panduan isolasi `cwd` pada `app/engine/agy_client.py` (`T1`) agar sesi belajar pengguna di aplikasi tidak mewarisi `GEMINI.md` proyek development.

## 3. Standar Kualitas Penulisan untuk Komponen Kustom (`agentskills.io` + Antigravity 2.0+)

Setiap komponen yang **tidak ditemukan di internet** dan dibuat kustom **wajib** memenuhi standar berikut (sumber: [Agent Skills Specification](https://agentskills.io/specification) & [Google Antigravity Docs](https://www.google.com/search?q=https%3A%2F%2Fantigravity.google%2Fdocs%2Fskills%2F)):

### A. Standar `SKILL.md` (`.agents/skills/<skill-name>/SKILL.md`)
- **YAML Frontmatter Wajib:**
  - `name`: 1–64 karakter, hanya `a-z`, `0-9`, `-`, tidak diawali/diakhiri `-`, tanpa `--` beruntun, dan **persis sama dengan nama folder induk**.
  - `description`: 1–1024 karakter, menyebutkan **apa fungsinya**, **kapan dipakai (keyword pemicu)**, dan **kapan tidak dipakai** agar tidak tumpang tindih dengan skill lain.
  - Opsional: `license`, `compatibility` (maks 500 char, mis. Windows 11/PowerShell/Python 3.12), `metadata` (`author`, `version`, `origin: custom|adapted`).
- **Struktur Body (Progressive Disclosure):**
  - Panjang `SKILL.md` maksimal **500 baris** (< 5.000 token); detail panjang/skema dipindah ke `references/` dan skrip ke `scripts/`.
  - Wajib memuat 6 bagian: `## When to Use`, `## When NOT to Use`, `## Step-by-Step Procedure`, `## Input / Output Contract`, `## Edge Cases & Gotchas`, dan `## Verification Gate`.
  - Skrip pendamping diperlakukan sebagai *black-box* (instruksikan agent menjalankan `--help` dulu sebelum membaca seluruh kode).

### B. Standar Rules (`.agents/rules/*.md`)
- **YAML Frontmatter Wajib:** `trigger: always_on` atau `trigger: glob` disertai `globs: [...]` (rule tanpa `trigger:` tidak akan dimuat oleh Antigravity 2.0+).
- Isi singkat, imperatif, terukur, tanpa narasi bertele-tele, dan langsung merujuk path/invariant nyata di `learn-harnes-0-07`.

### C. Standar Custom Agents (`.agents/agents/*.md`)
- **YAML Frontmatter Wajib:** `name`, `description`, `inheritCustomizations: false`, `inheritMcp: true`, dan `skills: [...]` (hanya mereferensikan skill yang ada di `.agents/skills/`).
- Body wajib memuat: `## Role & Mission`, `## Strict Boundaries`, `## Operating Protocol`, `## Handoff Contract`, dan `## Done-Bar`.

### D. Standar Plugin Lokal (`.agents/plugins/learnharness-ops/`)
- Wajib memiliki `plugin.json` sesuai skema Antigravity, menggunakan `${PLUGIN_ROOT}` / `${PLUGIN_DATA}` (nol hardcoded path mesin lain), dan lulus `agy plugin validate --strict`.

## 4. Peta Lengkap Struktur Target di `D:\CODE-REPO\learn-harnes-0-07`

```text
D:\CODE-REPO\learn-harnes-0-07\
├── GEMINI.md                                            # Kontrak isolasi, peta 2 pilar, katalog adopsi vs kustom & done-bar
├── .geminiignore                                        # Filter konteks file berat & artefak read-only
├── .agents/
│   ├── mcp_config.json                                  # 6 MCP lokal terverifikasi (lh-codegraph, lh-chrome-devtools, lh-context7, lh-pdf-docling, lh-obsidian-vault, lh-fetch-docs)
│   ├── hooks.json                                       # PreToolUse (isolation/artifact guard), PostToolUse, Stop
│   ├── rules/                                           # 6 Rules kustom (semua punya trigger:)
│   │   ├── 00-isolation-and-boundaries.md               # always_on
│   │   ├── 01-python-backend.md                         # glob: app/**/*.py
│   │   ├── 02-react-frontend.md                         # glob: app/web/**/*
│   │   ├── 03-mechanics-and-pedagogy.md                 # glob: app/core/**, MECHANICS*
│   │   ├── 04-verification-and-git.md                   # always_on
│   │   └── 05-learning-and-pedagogy-quality.md          # glob: prompts.py, orchestrator.py, flashcards.py, graph.py, docs/01*
│   ├── agents/                                          # 9 Specialist Agents (semua inheritCustomizations: false)
│   │   ├── lh-orchestrator.md                           # [Core] Koordinator lintas Engineering & Pembelajaran
│   │   ├── lh-backend-engine.md                         # [Eng] Python backend, agy_client, orchestrator, fs_store
│   │   ├── lh-frontend-ui.md                            # [Eng] React 19, Vite, Tailwind v4, SSE, PyWebView UX
│   │   ├── lh-qa-verifier.md                            # [Eng] Test suite, security audit, a11y, Chrome DevTools verify
│   │   ├── lh-release-maintainer.md                     # [Eng] Patch dependensi, PyInstaller .exe, docs & git release
│   │   ├── lh-pedagogy-architect.md                     # [Learn] 5 prompt runtime, DAG kurikulum, adaptive tone & learner profile
│   │   ├── lh-knowledge-curator.md                      # [Learn] Knowledge Graph (n_*, arg_*), PDF ingestion & Obsidian export
│   │   ├── lh-assessment-coach.md                       # [Learn] QuizCard calibration, Practice Grader & FSRS-6 retention
│   │   └── lh-learning-evaluator.md                     # [Learn] Pedagogical QA, simulasi persona & audit sesi nyata
│   ├── skills/                                          # Campuran Adopsi Terkurasi + Kustom Standar agentskills.io
│   │   ├── [ADOPSI/ADAPTASI DARI INTERNET]:
│   │   │   ├── react-best-practices/SKILL.md            # Adaptasi dari vercel-labs/agent-skills
│   │   │   ├── web-design-guidelines/SKILL.md           # Adaptasi dari vercel-labs/agent-skills
│   │   │   ├── systematic-debugging/SKILL.md            # Adaptasi dari obra/superpowers
│   │   │   ├── verification-before-completion/SKILL.md  # Adaptasi dari obra/superpowers
│   │   │   └── exam-prep-active-recall/SKILL.md         # Adaptasi dari ZeKaiNie/universal-examprep-skill
│   │   └── [KUSTOM SPESIFIK LEARNHARNESS]:
│   │       ├── lh-dev-bootstrap/SKILL.md
│   │       ├── lh-patch-cycle/SKILL.md
│   │       ├── lh-agy-token-tuning/SKILL.md
│   │       ├── lh-ui-verify/SKILL.md
│   │       ├── lh-build-release/SKILL.md
│   │       ├── lh-maintenance-audit/SKILL.md
│   │       ├── lh-docs-sync/SKILL.md
│   │       ├── lh-pedagogy-prompt-lab/SKILL.md
│   │       ├── lh-learner-profile-engine/SKILL.md
│   │       ├── lh-kg-pdf-obsidian/SKILL.md
│   │       ├── lh-practice-fsrs-tuning/SKILL.md
│   │       ├── lh-codebase-study-mode/SKILL.md
│   │       └── lh-session-replay-audit/SKILL.md
│   └── plugins/
│       └── learnharness-ops/
│           ├── plugin.json                              # Manifest plugin lokal mandiri
│           ├── README.md
│           └── scripts/
│               ├── guard_isolation.py                   # Hook PreToolUse guard
│               ├── check_mechanics_sync.py              # Cek sync MECHANICS.md <-> mechanics.json <-> settings.py
│               ├── validate_prompts_contract.py         # Cek kontrak JSON lh-tool & aturan 5 prompt belajar
│               ├── check_kg_integrity.py                # Cek integritas Knowledge Graph & format Obsidian
│               └── audit_learning_sessions.py           # Audit metrik sesi belajar nyata (probe, confidence, token, FSRS)
└── scripts/
    ├── verify_all.ps1                                   # Gate engineering (compileall + unittest + npm run build + mechanics)
    ├── eval_learning_pipeline.ps1                       # Gate pembelajaran (prompts + KG + session audit + test pedagogi)
    ├── audit_isolation.ps1                              # Validasi isolasi, standar agentskills.io, frontmatter, JSON & plugin
    ├── maintenance_patch.ps1                            # Cek outdated/audit Python & npm, backup app/data, refresh .codegraph
    └── dev_session.ps1                                  # Launcher dev (--serve-only + Vite), desktop PyWebView, atau agy
```

## 5. Rencana Implementasi Bertahap (6 Fase)

| Fase | Aktivitas Utama | Kriteria Lulus (Verification Gate) |
|---|---|---|
| **Fase 1: Audit Mesin & Riset Verifikasi Paket** | Cek Git root, binary (`agy`, `app\.venv\Scripts\python.exe`, `node`, `npm`, `uvx`, `codegraph`), audit read-only MCP/plugin global (`~/.gemini/`), serta verifikasi ketersediaan paket MCP & repo skill open-source dari katalog Bagian 1. | Inventaris lengkap paket lokal vs internet terverifikasi; tidak ada asumsi paket fiktif. |
| **Fase 2: Fondasi Isolasi Workspace** | Buat `.geminiignore`, perbarui `GEMINI.md` (kontrak isolasi + peta 2 pilar + tabel asal-usul komponen), buat 6 rule di `.agents/rules/` lengkap dengan `trigger:`. | Semua 6 rule punya `trigger:` valid; 0 referensi ke `D:\CODE-REPO\.agent`. |
| **Fase 3: Adopsi Skill Internet + Pembuatan Agent & Skill Kustom** | Ambil/adaptasi 5 skill open-source terkurasi (`vercel-labs/agent-skills`, `obra/superpowers`, `ZeKaiNie/universal-examprep-skill`) ke `.agents/skills/`, lalu tulis 13 skill kustom & 9 agent `lh-*` mengikuti standar ketat `agentskills.io` + Antigravity 2.0+. | Semua `SKILL.md` lolos cek nama=folder, frontmatter, `< 500` baris, 6 section wajib; semua agent punya `inheritCustomizations: false`. |
| **Fase 4: MCP Lokal (`lh-*`), Hooks & Plugin Mandiri** | Konfigurasi `.agents/mcp_config.json` dengan 6 server `lh-*` berbasis paket resmi yang terverifikasi, pasang `.agents/hooks.json`, dan bangun plugin `.agents/plugins/learnharness-ops/` beserta 5 skrip Python. | Semua JSON valid; `agy plugin validate --strict` lulus; `guard_isolation.py` lulus uji allow & deny. |
| **Fase 5: Skrip Verifikasi, Evaluasi Belajar & Maintenance** | Buat 5 skrip PowerShell di `scripts/` termasuk pemeriksaan standar `agentskills.io` di dalam `audit_isolation.ps1`. | `audit_isolation.ps1`, `verify_all.ps1`, dan `eval_learning_pipeline.ps1` keluar dengan exit code `0`. |
| **Fase 6: Validasi End-to-End & Laporan Inventaris** | Jalankan seluruh gate, tampilkan ringkasan pemisahan komponen **Adopsi Internet vs Kustom**, status MCP lokal vs global fallback, dan `git status --short` tanpa auto-push sebelum review. | 0 error di seluruh gate; proyek siap dipakai mengeksekusi backlog `T1`–`T10`, `UX1`–`UX9`, dan *Cross-Session Adaptive Learner Profile*. |
